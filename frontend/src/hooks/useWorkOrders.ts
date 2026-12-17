import { useQuery, useMutation, useQueryClient, useInfiniteQuery, keepPreviousData } from '@tanstack/react-query';
import { api } from '../lib/api';
import { db, type WorkOrderSync } from '../lib/db';
import { createOrQueueWorkOrder, isConnectionError, sendOrQueueChange, uploadOrQueueFile } from '../lib/offlineQueue';
import toast from 'react-hot-toast';
import { mapWorkOrder } from '../utils/workOrderMapper';
import axios from 'axios';


export const useWorkOrders = (params?: { 
    page?: number; 
    limit?: number; 
    search?: string; 
    status?: string; 
    priority?: string;
    assetId?: string;
    locationId?: string;
    assignedToId?: string;
    assignedTeamId?: string;
    isBookmarked?: boolean;
    isRepeating?: boolean;
    pmScheduleId?: string;
    sortBy?: string;
    sortOrder?: string;
    dueDateStart?: string;
    dueDateEnd?: string;
    isScheduled?: string;
    startDateStart?: string;
    startDateEnd?: string;
    category?: string;
    createdAtStart?: string;
    createdAtEnd?: string;
    updatedAtStart?: string;
    updatedAtEnd?: string;
    completedAtStart?: string;
    completedAtEnd?: string;
    createdById?: string;
    closedById?: string;
    requestedById?: string;
    hasParts?: string;
    hasFiles?: string;
    archived?: string;
    jobType?: string;
    progress?: string;
    enabled?: boolean;
}) => {
    const queryClient = useQueryClient();

    // Strip undefined values and internal query options so React Query caching keys match perfectly
    const cleanParams = params ? Object.fromEntries(Object.entries(params).filter(([k, v]) => v !== undefined && k !== 'enabled')) : undefined;

    // Determine if we are doing a paginated server query or a full-sync fetch
    const isPaginated = !!(
        params?.page || params?.limit || params?.search ||
        params?.status || params?.priority || params?.assignedToId ||
        params?.assignedTeamId || params?.assetId || params?.locationId ||
        params?.isBookmarked || params?.isRepeating || params?.pmScheduleId ||
        params?.sortBy || params?.sortOrder ||
        params?.dueDateStart || params?.dueDateEnd ||
        params?.isScheduled || params?.startDateStart ||
        params?.startDateEnd || params?.category
    );

    const isQueryEnabled = params?.enabled !== undefined ? params.enabled : true;


    // 1. FETCH & SYNC: Get from API, save to Local DB, return Data + Meta
    const { data, isLoading, refetch } = useQuery<{ items: WorkOrderSync[]; meta?: any }>({
        queryKey: ['work-orders', cleanParams],
        placeholderData: keepPreviousData,
        enabled: isQueryEnabled,
        networkMode: 'always', // falls back to the local copy when offline
        queryFn: async () => {
            try {
                // Try to get fresh data from server
                let fetchParams: any = { ...params };
                delete fetchParams.enabled;
                if (!isPaginated) {
                    fetchParams.limit = 1000;
                }
                const response = await api.get('/work-orders', { params: fetchParams });
                
                let remoteData: any[] = [];
                let meta = undefined;

                if (response.data && Array.isArray(response.data)) {
                    remoteData = response.data;
                } else if (response.data && Array.isArray(response.data.items)) {
                    remoteData = response.data.items;
                    meta = response.data.meta;
                }

                const mappedData: WorkOrderSync[] = remoteData.map(mapWorkOrder);

                // In paginated mode, we just return the items for this page, we don't bulkPut (to avoid partial hydration state)
                if (isPaginated) {
                    return { items: mappedData, meta };
                }
                
                // Hydrate Local DB (non-blocking chunked sync)
                if (!isPaginated) {
                    // Chunk the writes to avoid blocking the main thread
                    const chunkSize = 100;
                    const dirtyItems = await db.workOrders.where('isDirty').equals(1).toArray();
                    const dirtyMap = new Map(dirtyItems.map(d => [d.id, d]));
                    for (let i = 0; i < mappedData.length; i += chunkSize) {
                        const chunk = mappedData.slice(i, i + chunkSize).map(item => dirtyMap.has(item.id) ? { ...item, ...dirtyMap.get(item.id) } : item);
                        await db.workOrders.bulkPut(chunk);
                        // Brief pause to allow UI to breathe
                        await new Promise(resolve => setTimeout(resolve, 0));
                    }
                }

                return { items: mappedData };
            } catch (error: any) {
                // If the error is a request cancellation (e.g. from rapid typing), do not trigger offline fallback.
                if (axios.isCancel(error)) {
                    throw error;
                }
                
                // Do not fallback to offline cache if the user is explicitly unauthorized/forbidden
                if (error.response?.status === 401 || error.response?.status === 403) {
                    throw error;
                }

                // Offline fallback
                console.warn("Offline: Fetching Work Orders from local storage", error);
                const localData = await db.workOrders.toArray();
                let mappedLocalData = localData.map(mapWorkOrder);

                // Apply search filter offline (same logic as backend search)
                if (params?.search) {
                    const searchLower = params.search.toLowerCase();
                    const cleanSearch = params.search.trim();
                    const matchNumber = cleanSearch.replace(/^(WO|wo|#|-)+/, '');

                    mappedLocalData = mappedLocalData.filter(wo => {
                        const matchesTitle = wo.title?.toLowerCase().includes(searchLower);
                        const matchesDesc = wo.description?.toLowerCase().includes(searchLower);
                        const matchesCategory = wo.category?.toLowerCase().includes(searchLower);
                        const matchesAsset = (wo.assetName || wo.asset?.name || wo.asset?.serialNumber || wo.asset?.model || wo.asset?.barCode)?.toLowerCase().includes(searchLower);
                        const matchesLocation = (wo.locationName || wo.location?.name || wo.location?.address)?.toLowerCase().includes(searchLower);
                        const matchesAssignee = (wo.assignee || wo.assignedTo?.name || wo.assignedTo?.email)?.toLowerCase().includes(searchLower);
                        const matchesTeam = wo.assignedTeam?.name?.toLowerCase().includes(searchLower);
                        const matchesPriority = wo.priority?.toLowerCase().includes(searchLower);
                        const matchesStatus = (wo.status?.toLowerCase().includes(searchLower) || wo.customStatus?.label?.toLowerCase().includes(searchLower));
                        const matchesProgress = wo.progress?.toLowerCase().includes(searchLower);
                        const matchesNotes = (wo.resolutionNotes || wo.closeoutNotes || wo.deferredComments)?.toLowerCase().includes(searchLower);
                        const matchesRequest = (wo.request?.requestNumber || wo.request?.title)?.toLowerCase().includes(searchLower);
                        const matchesVendor = (wo.vendor?.name || wo.vendor?.companyName)?.toLowerCase().includes(searchLower);
                        
                        let matchesNumber = false;
                        if (matchNumber && !isNaN(Number(matchNumber))) {
                            matchesNumber = String(wo.woNumber) === matchNumber || String(wo.workOrderNo) === matchNumber;
                        }

                        return matchesTitle || matchesDesc || matchesCategory || matchesAsset || matchesLocation || matchesAssignee || matchesTeam || matchesPriority || matchesStatus || matchesProgress || matchesNotes || matchesRequest || matchesVendor || matchesNumber;
                    });
                }

                // Apply status filter offline
                if (params?.status) {
                    const statuses = params.status.split(',').map(s => {
                        if (s === 'OPEN') return 'Open';
                        if (s === 'IN_PROGRESS') return 'In Progress';
                        if (s === 'ON_HOLD') return 'On Hold';
                        if (s === 'DEFERRED') return 'Deferred';
                        if (s === 'COMPLETED') return 'Complete';
                        if (s === 'PENDING_APPROVAL') return 'PENDING_APPROVAL';
                        return s;
                    });
                    if (statuses.includes('On Hold') && !statuses.includes('Deferred')) {
                        statuses.push('Deferred');
                    }
                    mappedLocalData = mappedLocalData.filter(wo => statuses.includes(wo.status));
                }

                // Apply priority filter offline
                if (params?.priority) {
                    const priorities = params.priority.split(',').map(p => p.toLowerCase());
                    mappedLocalData = mappedLocalData.filter(wo => wo.priority && priorities.includes(wo.priority.toLowerCase()));
                }

                // Apply asset filter offline
                if (params?.assetId) {
                    const assetIds = params.assetId.split(',');
                    mappedLocalData = mappedLocalData.filter(wo => wo.assetId && assetIds.includes(wo.assetId));
                }

                // Apply location filter offline
                if (params?.locationId) {
                    const locationIds = params.locationId.split(',');
                    mappedLocalData = mappedLocalData.filter(wo => wo.locationId && locationIds.includes(wo.locationId));
                }

                // Apply assigned worker filter offline
                if (params?.assignedToId) {
                    const ids = params.assignedToId.split(',');
                    mappedLocalData = mappedLocalData.filter(wo => {
                        if (ids.includes('unassigned') && !wo.assignedToId) return true;
                        return wo.assignedToId && ids.includes(wo.assignedToId);
                    });
                }

                // Apply bookmarked only filter offline
                if (params?.isBookmarked) {
                    mappedLocalData = mappedLocalData.filter(wo => !!wo.isBookmarked);
                }

                // Apply repeating only filter offline
                if (params?.isRepeating) {
                    mappedLocalData = mappedLocalData.filter(wo => !!wo.isRepeating);
                }

                // Apply date range filter offline
                if (params?.dueDateStart || params?.dueDateEnd) {
                    mappedLocalData = mappedLocalData.filter(wo => {
                        if (!wo.dueDate) return false;
                        const date = new Date(wo.dueDate);
                        if (params.dueDateStart) {
                            if (date < new Date(params.dueDateStart)) return false;
                        }
                        if (params.dueDateEnd) {
                            if (date > new Date(params.dueDateEnd)) return false;
                        }
                        return true;
                    });
                }

                // Apply assignedTeamId filter offline
                if (params?.assignedTeamId) {
                    mappedLocalData = mappedLocalData.filter(wo => wo.assignedTeamId === params.assignedTeamId);
                }

                // Apply isScheduled filter offline
                if (params?.isScheduled === 'true') {
                    mappedLocalData = mappedLocalData.filter(wo => !!wo.startDate && !!wo.assignedToId);
                } else if (params?.isScheduled === 'false') {
                    mappedLocalData = mappedLocalData.filter(wo => !wo.startDate || !wo.assignedToId);
                }

                // Apply startDate range filter offline (for timeline view)
                if (params?.startDateStart || params?.startDateEnd) {
                    mappedLocalData = mappedLocalData.filter(wo => {
                        if (!wo.startDate) return false;
                        const date = new Date(wo.startDate);
                        if (params.startDateStart && date < new Date(params.startDateStart)) return false;
                        if (params.startDateEnd && date > new Date(params.startDateEnd)) return false;
                        return true;
                    });
                }

                // Apply category filter offline
                if (params?.category) {
                    const cat = params.category.toLowerCase();
                    mappedLocalData = mappedLocalData.filter(wo => wo.category?.toLowerCase() === cat);
                }

                // Apply sorting offline
                if (params?.sortBy) {
                    const field = params.sortBy;
                    const isDesc = params.sortOrder !== 'asc';
                    mappedLocalData.sort((a: any, b: any) => {
                        let valA = a[field];
                        let valB = b[field];

                        if (field === 'woNumber') {
                            valA = Number(valA) || 0;
                            valB = Number(valB) || 0;
                        }

                        if (valA === undefined || valA === null) return isDesc ? 1 : -1;
                        if (valB === undefined || valB === null) return isDesc ? -1 : 1;

                        if (valA < valB) return isDesc ? 1 : -1;
                        if (valA > valB) return isDesc ? -1 : 1;
                        return 0;
                    });
                }

                return { items: mappedLocalData };
            }
        },
    });

    const workOrders = data?.items || [];
    const meta = data?.meta;

    // 2. UPDATE: Optimistic local update + queue for sync
    const updateStatus = useMutation({
        // Run without a connection too: React Query would otherwise hold it in memory only.
        networkMode: 'always',
        mutationFn: async ({ id, status, resolutionNotes, rcaCode, rootCauseCode, onHoldReason, signatureUrl }: { id: string; status: string; resolutionNotes?: string; rcaCode?: string; rootCauseCode?: string; onHoldReason?: string; signatureUrl?: string }) => {
            const updates: any = { status };
            if (resolutionNotes) updates.resolutionNotes = resolutionNotes;
            if (rcaCode || rootCauseCode) updates.rootCauseCode = rcaCode || rootCauseCode;
            if (onHoldReason) updates.onHoldReason = onHoldReason;
            if (signatureUrl) updates.signatureUrl = signatureUrl;

            return sendOrQueueChange({ workOrderId: id, method: 'patch', body: updates, local: updates });
        },
        onMutate: async (variables) => {
            await queryClient.cancelQueries({ queryKey: ['work-orders'] });
            // Optimistically update the cache for instant UI feedback
            queryClient.setQueriesData({ queryKey: ['work-orders'] }, (oldData: any) => {
                if (!oldData) return oldData;
                if (oldData.items) {
                    return {
                        ...oldData,
                        items: oldData.items.map((wo: any) => wo.id === variables.id ? { ...wo, status: variables.status } : wo)
                    };
                }
                if (oldData.id === variables.id) return { ...oldData, status: variables.status };
                return oldData;
            });
        },
        onSuccess: (_data, variables) => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['requests'] });
            if (variables?.id) {
                queryClient.invalidateQueries({ queryKey: ['work-orders', variables.id] });
            }
        },
        onError: (error: any) => {
            const message = error.response?.data?.message || 'Failed to update status';
            toast.error(message);
        }
    });

    const updateProgress = useMutation({
        networkMode: 'always',
        mutationFn: async ({ id, progress }: { id: string; progress: string }) => {
            return sendOrQueueChange({
                workOrderId: id, method: 'patch', path: '/progress', body: { progress }, local: { progress },
            });
        },
        onSuccess: (data, variables) => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['requests'] });
            if (variables?.id) {
                queryClient.invalidateQueries({ queryKey: ['work-orders', variables.id] });
            }
            if (!data?.offline) toast.success(`Progress updated to ${variables.progress}`);
        },
        onError: (error: any) => {
            const message = error.response?.data?.message || 'Failed to update progress';
            toast.error(message);
        }
    });

    // 3. CREATE: Optimistic local add + queue for sync
    const createWorkOrder = useMutation({
        networkMode: 'always',
        mutationFn: (newWo: any) => createOrQueueWorkOrder(newWo),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
        },
        onError: (err: any) => {
            const msg = err?.response?.data?.message || 'Failed to update schedule or assignment';
            toast.error(msg);
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
        },
    });

    // 4. ASSIGN & SCHEDULE: Update worker and date
    const updateAssignment = useMutation({
        networkMode: 'always',
        mutationFn: async ({ id, assigneeId, startDate }: { id: string; assigneeId?: string | null; startDate?: string | null }) => {
            const updates: any = {};
            if (assigneeId !== undefined) updates.assignedToId = assigneeId;
            if (startDate !== undefined) updates.startDate = startDate;

            return sendOrQueueChange({ workOrderId: id, method: 'patch', body: updates, local: updates });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
        },
        onError: (err: any) => {
            const msg = err?.response?.data?.message || 'Failed to update schedule or assignment';
            toast.error(msg);
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
        },
    });

    const completeLOTO = useMutation({
        networkMode: 'always',
        mutationFn: async ({ workOrderId, data }: { workOrderId: string; data: any }) => {
            return sendOrQueueChange({
                workOrderId, method: 'post', path: '/loto', body: data,
                local: { lotoAudit: data, lotoVerified: true },
            });
        },
        onSuccess: (result, variables) => {
            queryClient.setQueryData(['work-orders', variables.workOrderId], (old: any) =>
                old ? { ...old, lotoVerified: true, lotoAudit: variables.data } : old
            );
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['work-orders', variables.workOrderId] });
            if (!result?.offline) toast.success('LOTO Safety Verification Complete: Equipment Locked Out');
        },
        onError: (err: any) => {
            toast.error(err.response?.data?.message || 'Failed to complete LOTO audit');
        }
    });

    const startTimer = useMutation({
        mutationFn: async (id: string) => {
            const response = await api.post(`/work-orders/${id}/timer/start`);
            return response.data;
        },
        onSuccess: async (_, id) => {
            // Await the specific WO query invalidation to ensure UI doesn't re-enable before data is fresh
            await queryClient.invalidateQueries({ queryKey: ['work-orders', id] });
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            toast.success('Timer started');
        },
        onError: () => {
            toast.error('Failed to start timer');
        }
    });

    const pauseTimer = useMutation({
        mutationFn: async (id: string) => {
            const response = await api.post(`/work-orders/${id}/timer/pause`);
            return response.data;
        },
        onSuccess: async (_, id) => {
            await queryClient.invalidateQueries({ queryKey: ['work-orders', id] });
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            toast.success('Timer paused');
        },
        onError: () => {
            toast.error('Failed to pause timer');
        }
    });

    const addTimeLog = useMutation({
        mutationFn: async ({ workOrderId, data }: { workOrderId: string; data: any }) => {
            const response = await api.post(`/work-orders/${workOrderId}/time-logs`, data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            toast.success('Labor hours logged successfully');
        },
    });

    const addExpense = useMutation({
        mutationFn: async ({ workOrderId, data }: { workOrderId: string; data: any }) => {
            const response = await api.post(`/work-orders/${workOrderId}/expenses`, data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            toast.success('Additional cost logged successfully');
        },
    });

    const approveWorkOrder = useMutation({
        mutationFn: async ({ workOrderId, status, notes }: { workOrderId: string; status: 'APPROVED' | 'REJECTED'; notes?: string }) => {
            const response = await api.post(`/work-orders/${workOrderId}/approve`, { status, notes });
            return response.data;
        },
        onMutate: async ({ workOrderId, status }) => {
            const newStatus = status === 'APPROVED' ? 'OPEN' : 'CANCELLED';
            await queryClient.cancelQueries({ queryKey: ['work-orders'] });
            queryClient.setQueriesData({ queryKey: ['work-orders'] }, (oldData: any) => {
                if (!oldData) return oldData;
                if (oldData.items) {
                    return {
                        ...oldData,
                        items: oldData.items.map((wo: any) => wo.id === workOrderId ? { ...wo, status: newStatus } : wo)
                    };
                }
                if (oldData.id === workOrderId) return { ...oldData, status: newStatus };
                return oldData;
            });
        },
        onSuccess: (_, { workOrderId }) => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['work-orders', workOrderId] });
            toast.success('Approval status updated successfully');
        },
        onError: () => {
            toast.error('Failed to update approval status');
        }
    });

    const reviewWorkOrder = useMutation({
        mutationFn: async ({ workOrderId, status, notes }: { workOrderId: string; status: 'CLOSED' | 'IN_PROGRESS'; notes?: string }) => {
            const response = await api.post(`/work-orders/${workOrderId}/review`, { status, notes });
            return response.data;
        },
        onMutate: async ({ workOrderId, status }) => {
            await queryClient.cancelQueries({ queryKey: ['work-orders'] });
            queryClient.setQueriesData({ queryKey: ['work-orders'] }, (oldData: any) => {
                if (!oldData) return oldData;
                if (oldData.items) {
                    return {
                        ...oldData,
                        items: oldData.items.map((wo: any) => wo.id === workOrderId ? { ...wo, status } : wo)
                    };
                }
                if (oldData.id === workOrderId) return { ...oldData, status };
                return oldData;
            });
        },
        onSuccess: (_, { workOrderId, status }) => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['work-orders', workOrderId] });
            if (status === 'CLOSED') {
                toast.success('Work order successfully reviewed and closed');
            } else {
                toast.success('Work order returned to technician');
            }
        },
        onError: (error: any) => {
            const message = error.response?.data?.message || 'Failed to review work order';
            toast.error(message);
        }
    });

    const consumePart = useMutation({
        mutationFn: async ({ workOrderId, partId, quantity }: { workOrderId: string; partId: string; quantity: number }) => {
            const response = await api.post(`/work-orders/${workOrderId}/parts`, { partId, quantity });
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['parts'] });
            queryClient.invalidateQueries({ queryKey: ['inventory'] });
        }
    });

    const consumeParts = useMutation({
        mutationFn: async ({ workOrderId, parts }: { workOrderId: string; parts: { partId: string; quantity: number }[] }) => {
            const response = await api.post(`/work-orders/${workOrderId}/batch-parts`, { parts });
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['parts'] });
        },
    });

    const rejectPlannedPart = useMutation({
        mutationFn: async ({ workOrderId, plannedPartId }: { workOrderId: string; plannedPartId: string }) => {
            const response = await api.patch(`/work-orders/${workOrderId}/planned-parts/${plannedPartId}/reject`);
            return response.data;
        },
        onSuccess: (_, { workOrderId }) => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['work-orders', workOrderId] });
            queryClient.invalidateQueries({ queryKey: ['parts'] });
        }
    });

    const deletePlannedPart = useMutation({
        mutationFn: async ({ workOrderId, plannedPartId }: { workOrderId: string; plannedPartId: string }) => {
            const response = await api.delete(`/work-orders/${workOrderId}/planned-parts/${plannedPartId}`);
            return response.data;
        },
        onSuccess: (_, { workOrderId }) => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['work-orders', workOrderId] });
            queryClient.invalidateQueries({ queryKey: ['parts'] });
        }
    });

    const addComment = useMutation({
        mutationFn: async ({ workOrderId, text }: { workOrderId: string; text: string }) => {
            const response = await api.post(`/work-orders/${workOrderId}/comments`, { text });
            return response.data;
        },
        onSuccess: (_, { workOrderId }) => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['work-orders', workOrderId] });
        }
    });

    const addChecklistResponse = useMutation({
        mutationFn: async ({ 
            workOrderId, 
            checklistItemId, 
            passed, 
            responseValue,
            notes,
            photoUrl,
            url
        }: { 
            workOrderId: string; 
            checklistItemId: string; 
            passed: boolean; 
            responseValue: string;
            notes?: string;
            photoUrl?: string;
            url?: string;
        }) => {
            const response = await api.post(`/work-orders/${workOrderId}/checklist-responses`, { 
                checklistItemId, 
                passed, 
                responseValue,
                notes,
                photoUrl,
                url
            });
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
        }
    });

    const bulkUpdate = useMutation({
        mutationFn: async (updates: { id: string; assignedToId?: string; startDate?: string }[]) => {
            const promise = api.post('/work-orders/bulk-update', updates);
            toast.promise(promise, {
                loading: 'Applying schedule changes...',
                success: 'Schedule synchronized successfully!',
                error: 'Bulk update failed.'
            });
            const response = await promise;
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
        }
    });

    const bulkUnassign = useMutation({
        mutationFn: async (workOrderIds: string[]) => {
            const promise = api.post('/work-orders/bulk-unassign', { workOrderIds });
            toast.promise(promise, {
                loading: 'Removing assignments...',
                success: 'Assignments removed successfully!',
                error: 'Failed to remove assignments.'
            });
            const response = await promise;
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
        }
    });

    const smartSchedule = useMutation({
        mutationFn: async (payload: string | {
            date?: string;
            startDate?: string;
            endDate?: string;
            shiftId?: string;
            technicianIds?: string[];
            workOrderIds?: string[];
        }) => {
            const body = typeof payload === 'string' ? { date: payload } : payload;
            const promise = api.post('/work-orders/smart-schedule', body);
            toast.promise(promise, {
                loading: 'Optimizing workload distribution...',
                success: (res: any) => {
                    const count = res.data?.length || 0;
                    return count > 0 
                        ? `Optimized ${count} assignments successfully!` 
                        : 'Schedule is already optimized.';
                },
                error: 'Optimization failed.'
            });
            const response = await promise;
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
        }
    });

    const uploadFile = useMutation({
        networkMode: 'always',
        mutationFn: ({ id, file }: { id: string; file: File }) => uploadOrQueueFile({ workOrderId: id }, file),
        onSuccess: (_, { id }) => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['work-orders', id] });
        }
    });

    const removeFile = useMutation({
        mutationFn: async ({ id, fileId }: { id: string; fileId: string }) => {
            await api.delete(`/work-orders/${id}/files/${fileId}`);
        },
        onSuccess: (_, { id }) => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['work-orders', id] });
        }
    });

    const share = useMutation({
        mutationFn: async (id: string) => {
            return api.post(`/work-orders/${id}/share`);
        },
        onSuccess: (_, id) => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['work-orders', id] });
        }
    });

    const deferWorkOrder = useMutation({
        mutationFn: async ({ id, data }: { id: string; data: any }) => {
            const response = await api.post(`/work-orders/${id}/defer`, data);
            return response.data;
        },
        onSuccess: (_, { id }) => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['work-orders', id] });
            toast.success('Work order deferred');
        },
        onError: (error: any) => {
            toast.error(error.response?.data?.message || 'Failed to defer work order');
        }
    });

    const resumeWorkOrder = useMutation({
        mutationFn: async (id: string) => {
            const response = await api.post(`/work-orders/${id}/resume`);
            return response.data;
        },
        onSuccess: (_, id) => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['work-orders', id] });
            toast.success('Work order resumed');
        },
        onError: (error: any) => {
            toast.error(error.response?.data?.message || 'Failed to resume work order');
        }
    });

    const unshare = useMutation({
        mutationFn: async (id: string) => {
            return api.delete(`/work-orders/${id}/share`);
        },
        onSuccess: (_, id) => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['work-orders', id] });
        }
    });

    const addLink = useMutation({
        mutationFn: async ({ sourceId, targetId, type }: { sourceId: string; targetId: string; type: string }) => {
            return api.post(`/work-orders/${sourceId}/links`, { targetId, type });
        },
        onSuccess: (_, { sourceId, targetId }) => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['work-orders', sourceId] });
            queryClient.invalidateQueries({ queryKey: ['work-orders', targetId] });
        }
    });

    const removeLink = useMutation({
        mutationFn: async (linkId: string) => {
            return api.delete(`/work-orders/links/${linkId}`);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
        }
    });
    
    // 5. BOOKMARK: Persistent toggle
    const toggleBookmark = useMutation({
        mutationFn: async ({ id, isBookmarked }: { id: string; isBookmarked: boolean }) => {
            const response = await api.patch(`/work-orders/${id}`, { isBookmarked });
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
        }
    });

    // 6. GENERIC UPDATE: For Edit Modal
    const updateWorkOrder = useMutation({
        mutationFn: async ({ id, data }: { id: string; data: any }) => {
            const response = await api.patch(`/work-orders/${id}`, data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['work-orders', null] }); // Clear details cache
        }
    });

    // 7. DUPLICATE WORK ORDER
    const duplicateWorkOrder = useMutation({
        mutationFn: async (id: string) => {
            const response = await api.post(`/work-orders/${id}/duplicate`);
            return response.data;
        },
        onSuccess: (newWo) => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            toast.success(`Work Order duplicated (#${newWo.workOrderNo})`);
        },
        onError: (err: any) => {
            toast.error(err.response?.data?.message || 'Failed to duplicate work order');
        }
    });

    // 8. ARCHIVE WORK ORDER
    const archiveWorkOrder = useMutation({
        mutationFn: async (id: string) => {
            const response = await api.post(`/work-orders/${id}/archive`);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            toast.success('Work order archived successfully');
        },
        onError: (err: any) => {
            toast.error(err.response?.data?.message || 'Failed to archive work order');
        }
    });

    // 8b. RESTORE WORK ORDER
    const restoreWorkOrder = useMutation({
        mutationFn: async (id: string) => {
            const response = await api.post(`/work-orders/${id}/restore`);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            toast.success('Work order restored successfully');
        },
        onError: (err: any) => {
            toast.error(err.response?.data?.message || 'Failed to restore work order');
        }
    });

    // 9. DELETE WORK ORDER
    const deleteWorkOrder = useMutation({
        mutationFn: async (id: string) => {
            const response = await api.delete(`/work-orders/${id}`);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['infinite-work-orders'] });
            toast.success('Work order deleted successfully');
        },
        onError: (err: any) => {
            toast.error(err.response?.data?.message || 'Failed to delete work order');
        }
    });

    // 10. CONVERT TO TEMPLATE
    const convertToTemplate = useMutation({
        mutationFn: async (id: string) => {
            const response = await api.post(`/work-orders/${id}/convert-to-template`);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-order-templates'] });
            toast.success('Converted to Work Order Template successfully');
        },
        onError: (err: any) => {
            toast.error(err.response?.data?.message || 'Failed to convert to template');
        }
    });

    // 11. CONVERT TO PM
    const convertToPM = useMutation({
        mutationFn: async (id: string) => {
            const response = await api.post(`/work-orders/${id}/convert-to-pm`);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
            toast.success('Converted to PM Schedule successfully');
        },
        onError: (err: any) => {
            toast.error(err.response?.data?.message || 'Failed to convert to PM');
        }
    });

    // 12. GENERATE INVOICE
    const generateInvoice = useMutation({
        mutationFn: async (id: string) => {
            const response = await api.post(`/work-orders/${id}/invoice`);
            return response.data;
        },
        onError: (err: any) => {
            toast.error(err.response?.data?.message || 'Failed to generate invoice');
        }
    });

    return {
        workOrders,
        meta,
        isLoading,
        updateStatus,
        updateProgress,
        createWorkOrder,
        updateWorkOrder,
        updateAssignment,
        completeLOTO,
        addTimeLog,
        startTimer,
        pauseTimer,
        addExpense,
        approveWorkOrder,
        reviewWorkOrder,
        consumePart,
        consumeParts,
        rejectPlannedPart,
        deletePlannedPart,
        addComment,
        addChecklistResponse,
        bulkUpdate,
        bulkUnassign,
        smartSchedule,
        uploadFile,
        removeFile,
        share,
        unshare,
        addLink,
        removeLink,
        toggleBookmark,
        deferWorkOrder,
        resumeWorkOrder,
        duplicateWorkOrder,
        archiveWorkOrder,
        restoreWorkOrder,
        deleteWorkOrder,
        convertToTemplate,
        convertToPM,
        generateInvoice,
        refetchWorkOrders: refetch
    };
};

export const useWorkOrderDetail = (id: string | null) => {

    return useQuery({
        queryKey: ['work-orders', id],
        queryFn: async () => {
            if (!id) return null;
            const local = await db.workOrders.get(id);
            if (local?.isNew) return mapWorkOrder(local); // created offline, not on the server yet
            try {
                const response = await api.get(`/work-orders/${id}`);
                const mapped = mapWorkOrder(response.data);
                // Sync to local DB, unless it holds changes that are still to be sent
                if (!local?.isDirty) await db.workOrders.put(mapped);
                return mapped as WorkOrderSync;
            } catch (error) {
                if (local && isConnectionError(error)) return mapWorkOrder(local);
                throw error;
            }
        },
        networkMode: 'always',
        enabled: !!id
    });
};

export const usePublicWorkOrder = (token?: string) => {
    return useQuery({
        queryKey: ['public-work-order', token],
        queryFn: async () => {
            if (!token) return null;
            const response = await api.get(`/work-orders/public/${token}`);
            return response.data;
        },
        enabled: !!token,
        retry: false
    });
};

export const useSharedWorkOrders = () => {
    return useQuery<WorkOrderSync[]>({
        queryKey: ['shared-work-orders'],
        queryFn: async () => {
            const response = await api.get('/work-orders?isShared=true');
            const items = response.data.items || [];
            // We don't map these strictly for now as they are public views, but keeping it consistent
            return items;
        }
    });
};

export const useInfiniteWorkOrders = (params?: { 
    limit?: number; 
    search?: string; 
    status?: string; 
    priority?: string;
    assetId?: string;
    locationId?: string;
    assignedToId?: string;
    assignedTeamId?: string;
    isBookmarked?: boolean;
    isRepeating?: boolean;
    pmScheduleId?: string;
    sortBy?: string;
    sortOrder?: string;
    dueDateStart?: string;
    dueDateEnd?: string;
    isScheduled?: string;
    startDateStart?: string;
    startDateEnd?: string;
    category?: string;
}) => {
    return useInfiniteQuery({
        queryKey: ['infinite-work-orders', params],
        initialPageParam: 1,
        queryFn: async ({ pageParam = 1 }) => {
            const response = await api.get('/work-orders', { 
                params: { ...params, page: pageParam, limit: params?.limit || 20 } 
            });
            // Map the data using mapWorkOrder
            if (response.data && Array.isArray(response.data.items)) {
                response.data.items = response.data.items.map(mapWorkOrder);
            }
            return response.data; // { items: [...], meta: { ... } }
        },
        getNextPageParam: (lastPage) => {
            if (lastPage.meta?.page < lastPage.meta?.totalPages) {
                return lastPage.meta.page + 1;
            }
            return undefined;
        }
    });
};
