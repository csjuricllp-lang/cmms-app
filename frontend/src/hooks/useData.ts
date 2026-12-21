import { isModuleEnabled } from '../lib/modules';
import { useQuery, useMutation, useQueryClient, useInfiniteQuery, keepPreviousData } from '@tanstack/react-query';
import { api } from '../lib/api';
import { uploadOrQueueFile } from '../lib/offlineQueue';
import toast from 'react-hot-toast';
import type { Location, Asset, Team, Department, User, Vendor, Customer, Checklist, PurchaseOrder, Part, Category, PMSchedule, Meter, MeterReading, AuditLog, Request } from '../types';

const getUserRole = () => {
    const userJson = localStorage.getItem('user');
    if (!userJson) return '';
    try {
        const user = JSON.parse(userJson);
        let userRole = (user?.roleName || '').toUpperCase();
        if (!userRole && user?.organizations?.[0]?.role) {
            userRole = user.organizations[0].role.toUpperCase();
        }
        return userRole;
    } catch {
        return '';
    }
};

const getUserOrgId = () => {
    const userJson = localStorage.getItem('user');
    if (!userJson) return undefined;
    try {
        const user = JSON.parse(userJson);
        return user?.userOrgId || undefined;
    } catch {
        return undefined;
    }
};

export const useDashboardStats = () => {
    const role = getUserRole();
    const userOrgId = getUserOrgId();
    const isManager = ['OWNER', 'ADMINISTRATOR', 'MANAGER', 'ADMIN', 'MISSION SPECIALIST', 'MAINTENANCE MANAGER', 'MANAGEMENT'].includes(role);

    return useQuery({
        queryKey: ['dashboard-stats', isManager, userOrgId],
        queryFn: async () => {
            const params: any = {
                timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
            };
            if (!isManager && userOrgId) {
                params.worker = userOrgId;
            }
            // Lightweight endpoint: only what the Dashboard shows (the full report is /analytics/dashboard)
            const response = await api.get('/analytics/dashboard-summary', { params });
            return response.data;
        },
        refetchInterval: 60000,
        refetchIntervalInBackground: false,
        enabled: !!role
    });
};

export const useAuditLogs = (params?: { 
    search?: string;
    model?: string;
    userId?: string;
    action?: string;
    startDate?: string;
    endDate?: string;
    limit?: number;
}) => {
    const role = getUserRole();
    const isManager = ['OWNER', 'ADMINISTRATOR', 'MANAGER', 'ADMIN', 'MISSION SPECIALIST', 'MAINTENANCE MANAGER'].includes(role);

    return useInfiniteQuery({
        queryKey: ['audit-logs', params],
        queryFn: async ({ pageParam = 1 }) => {
            const response = await api.get('/audit-logs', { 
                params: { ...params, page: pageParam, limit: params?.limit || 20 } 
            });
            return response.data;
        },
        getNextPageParam: (lastPage) => {
            if (lastPage.meta.page < lastPage.meta.totalPages) {
                return lastPage.meta.page + 1;
            }
            return undefined;
        },
        enabled: isManager,
        refetchInterval: 15000,
    });
};

export const useEntityAuditLogs = (model: string, id: string | undefined) => {
    return useQuery<AuditLog[]>({
        queryKey: ['entity-audit-logs', model, id],
        queryFn: async () => {
            if (!id) return [];
            const response = await api.get(`/audit-logs/entity`, {
                params: { model, id }
            });
            return response.data;
        },
        enabled: !!id
    });
};

export const useRequests = (params?: { 
    search?: string,
    status?: string,
    priority?: string,
    condition?: string,
    scope?: 'OPEN' | 'CLOSED' | 'ALL',
    assetId?: string,
    assigneeId?: string,
    locationId?: string,
    requesterId?: string,
    sortBy?: string,
    sortOrder?: string,
    limit?: number
}) => {
    return useQuery<Request[]>({
        queryKey: ['requests', params],
        queryFn: async () => {
            const response = await api.get('/requests', { params });
            return response.data;
        }
    });
};

export const useRequest = (id?: string) => {
    return useQuery<Request>({
        queryKey: ['request', id],
        queryFn: async () => {
            if (!id) return null;
            const response = await api.get(`/requests/${id}`);
            return response.data;
        },
        enabled: !!id
    });
};

export const useRequestSettings = () => {
    const queryClient = useQueryClient();
    const query = useQuery({
        queryKey: ['request-settings'],
        queryFn: async () => {
            const response = await api.get('/requests/settings');
            return response.data;
        }
    });

    const updateSettings = useMutation({
        mutationFn: async (data: any) => {
            const response = await api.patch('/requests/settings', data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['request-settings'] });
        }
    });

    return {
        ...query,
        updateSettings
    };
};

export const useRequestProgressOptions = () => {
    return useQuery({
        queryKey: ['request-progress-options'],
        queryFn: async () => {
            const response = await api.get('/requests/progress-options');
            return Array.isArray(response.data) ? response.data : [];
        },
        staleTime: 60 * 1000,
    });
};

export const useDepartments = (options?: { includeInactive?: boolean; enabled?: boolean }) => {
    const queryClient = useQueryClient();
    const includeInactive = options?.includeInactive ?? false;

    const query = useQuery<Department[]>({
        queryKey: ['departments', includeInactive],
        queryFn: async () => {
            const response = await api.get('/departments', {
                params: includeInactive ? { includeInactive: 'true' } : undefined,
            });
            return Array.isArray(response.data) ? response.data : [];
        },
        enabled: options?.enabled ?? true,
    });

    const createDepartment = useMutation({
        mutationFn: async (data: {
            name: string;
            code?: string;
            description?: string;
            isMaintenance?: boolean;
        }) => {
            const response = await api.post('/departments', data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['departments'] });
        },
    });

    const updateDepartment = useMutation({
        mutationFn: async ({
            id,
            ...data
        }: {
            id: string;
            name?: string;
            code?: string;
            description?: string;
            isMaintenance?: boolean;
            isActive?: boolean;
        }) => {
            const response = await api.patch(`/departments/${id}`, data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['departments'] });
            queryClient.invalidateQueries({ queryKey: ['users'] });
            queryClient.invalidateQueries({ queryKey: ['requests'] });
        },
    });

    const deleteDepartment = useMutation({
        mutationFn: async (id: string) => {
            const response = await api.delete(`/departments/${id}`);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['departments'] });
        },
    });

    return { ...query, createDepartment, updateDepartment, deleteDepartment };
};

export const useTags = () => {
    const queryClient = useQueryClient();
    const query = useQuery<any[]>({
        queryKey: ['org-tags'],
        queryFn: async () => {
            const response = await api.get('/tags');
            return response.data;
        }
    });

    const createTag = useMutation({
        mutationFn: async (data: { name: string, model: string }) => {
            return await api.post('/tags', data);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['org-tags'] });
        }
    });

    const updateTag = useMutation({
        mutationFn: async ({ id, name, model }: { id: string, name: string, model: string }) => {
            return await api.post(`/tags/${id}`, { name, model }); 
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['org-tags'] });
        }
    });

    const deleteTag = useMutation({
        mutationFn: async (id: string) => {
            return await api.delete(`/tags/${id}`);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['org-tags'] });
        }
    });

    return {
        ...query,
        tags: query.data,
        createTag,
        updateTag,
        deleteTag
    };
};

export const useWebhooks = () => {
    const queryClient = useQueryClient();
    const query = useQuery<any[]>({
        queryKey: ['webhooks'],
        queryFn: async () => {
            const response = await api.get('/webhooks');
            return response.data;
        }
    });

    const createWebhook = useMutation({
        mutationFn: async (data: any) => {
            return await api.post('/webhooks', data);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['webhooks'] });
        }
    });

    const deleteWebhook = useMutation({
        mutationFn: async (id: string) => {
            return await api.delete(`/webhooks/${id}`);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['webhooks'] });
        }
    });

    const createMultipleWebhooks = useMutation({
        mutationFn: async (webhookData: { title: string, url: string, selectedEvents: string[], isActive: boolean }) => {
            const promises = webhookData.selectedEvents.map(event => 
                api.post('/webhooks', {
                    name: webhookData.title,
                    url: webhookData.url,
                    event,
                    isActive: webhookData.isActive
                })
            );
            return Promise.all(promises);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['webhooks'] });
        }
    });

    return {
        ...query,
        webhooks: query.data,
        createWebhook,
        deleteWebhook,
        createMultipleWebhooks
    };
};

export const useCategoriesByType = (type: string, options?: { enabled?: boolean }) => {
    const queryClient = useQueryClient();
    const query = useQuery<any[]>({
        queryKey: ['categories', type],
        queryFn: async () => {
            const response = await api.get('/categories', { params: { type } });
            return response.data;
        },
        enabled: options?.enabled !== false
    });

    const createCategory = useMutation({
        mutationFn: async (data: string | { name: string; parentId?: string }) => {
            const payload = typeof data === 'string' ? { name: data, type } : { ...data, type };
            return await api.post('/categories', payload);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['categories', type] });
            queryClient.invalidateQueries({ queryKey: ['categories'] });
        }
    });

    const updateCategory = useMutation({
        mutationFn: async ({ id, name, parentId }: { id: string; name: string; parentId?: string }) => {
            return await api.patch(`/categories/${id}`, { name, parentId }); 
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['categories', type] });
            queryClient.invalidateQueries({ queryKey: ['categories'] });
        }
    });

    const deleteCategory = useMutation({
        mutationFn: async (id: string) => {
            return await api.delete(`/categories/${id}`);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['categories', type] });
            queryClient.invalidateQueries({ queryKey: ['categories'] });
        }
    });

    return {
        ...query,
        categories: query.data,
        createCategory,
        updateCategory,
        deleteCategory
    };
};

export const useAnalytics = (params?: any) => {
    const tzParams = {
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        ...params
    };
    return useQuery({
        queryKey: ['analytics-dashboard', tzParams],
        queryFn: async () => {
            const response = await api.get('/analytics/dashboard', {
                params: tzParams,
                paramsSerializer: (p: any) => {
                    const searchParams = new URLSearchParams();
                    Object.entries(p).forEach(([key, value]) => {
                        if (Array.isArray(value)) {
                            // Send arrays as repeated keys: locations=a&locations=b
                            value.forEach((v: any) => {
                                if (v !== undefined && v !== null && v !== '') {
                                    searchParams.append(key, String(v));
                                }
                            });
                        } else if (value !== undefined && value !== null && value !== '') {
                            searchParams.append(key, String(value));
                        }
                    });
                    return searchParams.toString();
                }
            });
            return response.data.data;
        },
        refetchInterval: 5 * 60 * 1000,  // auto-refresh every 5 minutes
        staleTime: 4 * 60 * 1000,        // consider data stale after 4 minutes
        refetchIntervalInBackground: false, // pause when tab is not active
    });
};

export const useLocations = (params?: { 
    search?: string, 
    sortBy?: string,
    sortOrder?: 'asc' | 'desc',
    workerIds?: string[],
    teamIds?: string[],
    statuses?: string[],
    priorities?: string[],
    types?: string[],
    customerId?: string,
    vendorIds?: string[]
}) => {
    return useQuery<Location[]>({
        queryKey: ['locations', params],
        queryFn: async () => {
            const response = await api.get('/locations', { 
                params,
                paramsSerializer: (p) => {
                    // Custom serializer to handle array params in query string (workerIds[]=1&workerIds[]=2)
                    const searchParams = new URLSearchParams();
                    Object.entries(p).forEach(([key, value]) => {
                        if (Array.isArray(value)) {
                            value.forEach(v => searchParams.append(`${key}[]`, v));
                        } else if (value !== undefined && value !== null) {
                            searchParams.append(key, value as string);
                        }
                    });
                    return searchParams.toString();
                }
            });
            // if we hit paginated route by accident (which we shouldn't here), handle it
            return Array.isArray(response.data) ? response.data : response.data.items || [];
        }
    });
};

export const usePaginatedLocations = (params?: { 
    search?: string, 
    sortBy?: string,
    sortOrder?: 'asc' | 'desc',
    workerIds?: string[],
    teamIds?: string[],
    statuses?: string[],
    priorities?: string[],
    types?: string[],
    customerId?: string,
    vendorIds?: string[],
    page?: number,
    limit?: number
}) => {
    return useQuery<{ items: Location[], meta: any }>({
        queryKey: ['locations-paginated', params],
        queryFn: async () => {
            const response = await api.get('/locations', { 
                params,
                paramsSerializer: (p) => {
                    const searchParams = new URLSearchParams();
                    Object.entries(p).forEach(([key, value]) => {
                        if (Array.isArray(value)) {
                            value.forEach(v => searchParams.append(`${key}[]`, v));
                        } else if (value !== undefined && value !== null) {
                            searchParams.append(key, value as string);
                        }
                    });
                    return searchParams.toString();
                }
            });
            if (Array.isArray(response.data)) {
                 return { items: response.data, meta: { currentPage: 1, totalPages: 1, totalItems: response.data.length, itemsPerPage: response.data.length } };
            }
            return response.data;
        }
    });
};

export const useInfiniteLocations = (filters?: any) => {
    const queryClient = useQueryClient();
    return useInfiniteQuery({
        queryKey: ['locations', 'infinite', filters],
        placeholderData: keepPreviousData,
        queryFn: async ({ pageParam = 1 }) => {
            const response = await api.get('/locations', {
                params: {
                    ...filters,
                    page: pageParam,
                    limit: filters?.limit || 50,
                },
                paramsSerializer: (p) => {
                    const searchParams = new URLSearchParams();
                    Object.entries(p).forEach(([key, value]) => {
                        if (Array.isArray(value)) {
                            value.forEach(v => searchParams.append(`${key}[]`, v));
                        } else if (value !== undefined && value !== null) {
                            searchParams.append(key, value as string);
                        }
                    });
                    return searchParams.toString();
                }
            });
            return response.data;
        },
        getNextPageParam: (lastPage) => {
            if (lastPage.meta && lastPage.meta.currentPage < lastPage.meta.totalPages) {
                return lastPage.meta.currentPage + 1;
            }
            return undefined;
        },
        initialPageParam: 1,
        initialData: () => {
            const genericData = queryClient.getQueryData<any[]>(['locations']);
            if (genericData) {
                return {
                    pages: [{ items: genericData, meta: { currentPage: 1, totalPages: 1, total: genericData.length } }],
                    pageParams: [1]
                };
            }
            return undefined;
        }
    });
};

export const useLocationDetail = (id: string | undefined) => {
    return useQuery<Location>({
        queryKey: ['location', id],
        queryFn: async () => {
            if (!id) throw new Error('ID is required');
            const response = await api.get(`/locations/${id}`);
            return response.data;
        },
        enabled: !!id
    });
};

export const useLocationBreadcrumbs = (id: string | undefined) => {
    return useQuery<{ id: string, name: string }[]>({
        queryKey: ['location-breadcrumbs', id],
        queryFn: async () => {
            if (!id) throw new Error('ID is required');
            const response = await api.get(`/locations/${id}/breadcrumbs`);
            return response.data;
        },
        enabled: !!id
    });
};

export const useAssets = () => {
    return useQuery<Asset[]>({
        queryKey: ['assets'],
        queryFn: async () => {
            const response = await api.get('/assets');
            // Support both direct array and paginated response { items, meta }
            return Array.isArray(response.data) ? response.data : (response.data?.items || []);
        }
    });
};

export const useAsset = (id: string | undefined) => {
    return useQuery<Asset>({
        queryKey: ['asset', id],
        queryFn: async () => {
            if (!id) throw new Error('Asset ID is required');
            const response = await api.get(`/assets/${id}`);
            return response.data;
        },
        enabled: !!id,
    });
};

export const useInfiniteAssets = (filters?: any) => {
    const queryClient = useQueryClient();
    return useInfiniteQuery({
        queryKey: ['assets', 'infinite', filters],
        placeholderData: keepPreviousData,
        queryFn: async ({ pageParam = 1 }) => {
            const response = await api.get('/assets', {
                params: {
                    page: pageParam,
                    limit: filters?.limit || 50,
                    search: filters?.search,
                    status: filters?.status,
                    locationId: filters?.locationId,
                    categoryId: filters?.categoryId
                }
            });
            return response.data;
        },
        getNextPageParam: (lastPage) => {
            const current = lastPage?.meta?.currentPage ?? lastPage?.meta?.page;
            const total = lastPage?.meta?.totalPages;
            if (current && total && current < total) {
                return current + 1;
            }
            return undefined;
        },
        initialPageParam: 1,
        initialData: () => {
            const genericData = queryClient.getQueryData<any[]>(['assets']);
            if (genericData) {
                return {
                    pages: [{ items: genericData, meta: { currentPage: 1, page: 1, totalPages: 1, total: genericData.length } }],
                    pageParams: [1]
                };
            }
            return undefined;
        }
    });
};

export const useAssetMutations = () => {
    const queryClient = useQueryClient();

    const invalidateAssetQueries = (id?: string) => {
        queryClient.invalidateQueries({ queryKey: ['assets'] });
        queryClient.invalidateQueries({ queryKey: ['asset-tree'] });
        // Hierarchy trees are derived from the root asset's payload, so refresh every cached asset detail
        queryClient.invalidateQueries({ queryKey: ['asset'] });
        if (id) {
            queryClient.invalidateQueries({ queryKey: ['asset', id] });
        }
        queryClient.invalidateQueries({ queryKey: ['locations'] });
        queryClient.invalidateQueries({ queryKey: ['dashboard'] });
        queryClient.invalidateQueries({ queryKey: ['metrics'] });
    };

    const createAsset = useMutation({
        mutationFn: async (data: any) => {
            const response = await api.post('/assets', data);
            return response.data;
        },
        onSuccess: (data) => {
            invalidateAssetQueries(data?.id);
        },
    });

    const updateAsset = useMutation({
        mutationFn: async ({ id, data }: { id: string; data: any }) => {
            const response = await api.patch(`/assets/${id}`, data);
            return response.data;
        },
        onSuccess: (_data, variables) => {
            invalidateAssetQueries(variables?.id);
        },
    });

    const deleteAsset = useMutation({
        mutationFn: async (id: string) => {
            const response = await api.delete(`/assets/${id}`);
            return response.data;
        },
        onSuccess: (_data, id) => {
            invalidateAssetQueries(id);
        },
    });

    const bulkDelete = useMutation({
        mutationFn: async (ids: string[]) => {
            const response = await api.post('/assets/bulk-delete', { ids });
            return response.data;
        },
        onSuccess: () => {
            invalidateAssetQueries();
        },
    });

    const archiveAsset = useMutation({
        mutationFn: async (id: string) => {
            const response = await api.post(`/assets/${id}/archive`);
            return response.data;
        },
        onSuccess: (_data, id) => {
            invalidateAssetQueries(id);
        },
    });

    const bulkArchive = useMutation({
        mutationFn: async (ids: string[]) => {
            const response = await api.post('/assets/bulk-archive', { ids });
            return response.data;
        },
        onSuccess: () => {
            invalidateAssetQueries();
        },
    });

    const restoreAsset = useMutation({
        mutationFn: async (id: string) => {
            const response = await api.post(`/assets/${id}/restore`);
            return response.data;
        },
        onSuccess: (_data, id) => {
            invalidateAssetQueries(id);
        },
    });

    const bulkRestore = useMutation({
        mutationFn: async (payload: { ids?: string[]; restoreAll?: boolean }) => {
            const response = await api.post('/assets/bulk-restore', payload);
            return response.data;
        },
        onSuccess: () => {
            invalidateAssetQueries();
        },
    });

    const createHierarchy = useMutation({
        mutationFn: async (data: {
            rootParentAssetId?: string;
            locationId?: string;
            assignedToId?: string;
            teamId?: string;
            vendorId?: string;
            customerId?: string;
            tiers: {
                name: string;
                category?: string;
                categoryId?: string;
                criticality?: string;
                status?: string;
                model?: string;
                brand?: string;
                serialNumber?: string;
                description?: string;
                assignedToId?: string;
                teamId?: string;
                vendorId?: string;
                customerId?: string;
            }[];
        }) => {
            const response = await api.post('/assets/hierarchy', data);
            return response.data;
        },
        onSuccess: () => {
            invalidateAssetQueries();
        },
    });

    const updateAssetParent = useMutation({
        mutationFn: async ({ id, parentAssetId }: { id: string; parentAssetId: string | null }) => {
            const response = await api.patch(`/assets/${id}/parent`, { parentAssetId });
            return response.data;
        },
        onSuccess: (_data, variables) => {
            invalidateAssetQueries(variables?.id);
        },
    });

    return {
        createAsset,
        createHierarchy,
        updateAsset,
        updateAssetParent,
        deleteAsset,
        bulkDelete,
        archiveAsset,
        bulkArchive,
        restoreAsset,
        bulkRestore,
    };
};

export const useAssetTree = (params?: {
    rootAssetId?: string;
    status?: string;
    search?: string;
    locationId?: string;
    criticality?: string;
}) => {
    return useQuery<{
        trees: any[];
        allRoots: Array<{ id: string; name: string; totalDescendants: number }>;
        stats: {
            totalAssets: number;
            matchingAssets: number;
            rootCount: number;
            subAssembliesCount: number;
            componentsCount: number;
            maxDepth: number;
            statusBreakdown: Record<string, number>;
        };
    }>({
        queryKey: ['asset-tree', params],
        queryFn: async () => {
            const queryParams: any = {};
            if (params?.rootAssetId && params.rootAssetId !== 'ALL') {
                queryParams.rootAssetId = params.rootAssetId;
            }
            if (params?.status && params.status !== 'ALL') {
                queryParams.status = params.status;
            }
            if (params?.search && params.search.trim()) {
                queryParams.search = params.search.trim();
            }
            if (params?.locationId && params.locationId !== 'ALL') {
                queryParams.locationId = params.locationId;
            }
            if (params?.criticality && params.criticality !== 'ALL') {
                queryParams.criticality = params.criticality;
            }
            const response = await api.get('/assets/tree', {
                params: queryParams,
            });
            return response.data;
        },
    });
};

export const useCreateAssetHierarchy = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (data: {
            rootParentAssetId?: string;
            locationId?: string;
            assignedToId?: string;
            teamId?: string;
            vendorId?: string;
            customerId?: string;
            tiers: {
                name: string;
                category?: string;
                categoryId?: string;
                criticality?: string;
                status?: string;
                model?: string;
                brand?: string;
                serialNumber?: string;
                description?: string;
                assignedToId?: string;
                teamId?: string;
                vendorId?: string;
                customerId?: string;
            }[];
        }) => {
            const response = await api.post('/assets/hierarchy', data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['assets'] });
            queryClient.invalidateQueries({ queryKey: ['locations'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard'] });
            queryClient.invalidateQueries({ queryKey: ['metrics'] });
        }
    });
};

export const useTeams = (options?: { enabled?: boolean }) => {
    return useQuery<Team[]>({
        queryKey: ['teams'],
        queryFn: async () => {
            const response = await api.get('/teams');
            return Array.isArray(response.data) ? response.data : response.data.items || [];
        },
        enabled: options?.enabled !== false
    });
};

export const useUsers = (params?: { status?: 'all' | 'active' | 'inactive' }) => {
    const queryClient = useQueryClient();
    const query = useQuery<User[]>({
        queryKey: ['users', params],
        queryFn: async () => {
            const queryParams: Record<string, any> = {};
            if (params?.status && params.status !== 'all') {
                queryParams.status = params.status;
            }
            // By default, if no params provided, we only want active
            if (!params) {
                queryParams.status = 'active';
            }
            
            const response = await api.get('/users', { params: queryParams });
            return Array.isArray(response.data) ? response.data : response.data.items || [];
        }
    });

    const bulkDeleteUser = useMutation({
        mutationFn: async (ids: string[]) => {
            const response = await api.post('/users/bulk-delete', { ids });
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['users'] });
            toast.success('Users deleted successfully');
        },
        onError: (error: any) => {
            toast.error(error.response?.data?.message || 'Failed to delete users');
        }
    });

    return { ...query, bulkDeleteUser };
};


export const useVendors = () => {
    return useQuery<Vendor[]>({
        queryKey: ['vendors'],
        queryFn: async () => {
            const response = await api.get('/vendors');
            return Array.isArray(response.data) ? response.data : response.data.items || [];
        }
    });
};

export const useBulkDeleteVendors = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (ids: string[]) => {
            const response = await api.post('/vendors/bulk-delete', { ids });
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['vendors'] });
            toast.success('Providers deleted successfully');
        },
        onError: (error: any) => {
            toast.error(error.response?.data?.message || 'Failed to delete providers');
        }
    });
};


export const useCustomers = () => {
    return useQuery<Customer[]>({
        queryKey: ['customers'],
        queryFn: async () => {
            const response = await api.get('/customers');
            return Array.isArray(response.data) ? response.data : response.data.items || [];
        }
    });
};

export const useBulkDeleteCustomers = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (ids: string[]) => {
            const response = await api.post('/customers/bulk-delete', { ids });
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['customers'] });
            toast.success('Customers deleted successfully');
        },
        onError: (error: any) => {
            toast.error(error.response?.data?.message || 'Failed to delete customers');
        }
    });
};

export const useCreatePurchaseOrder = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (data: any) => {
            const response = await api.post('/purchase-orders', data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
            queryClient.invalidateQueries({ queryKey: ['parts'] }); // Because PO might restock
        }
    });
};

export const useCreateLocation = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (newLocation: Partial<Location>) => {
            const response = await api.post('/locations', newLocation);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['locations'] });
            queryClient.invalidateQueries({ queryKey: ['locations-paginated'] });
        }
    });
};

export const useCreateLocationHierarchy = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (data: {
            rootParentId?: string;
            tiers: {
                name: string;
                type?: string;
                description?: string;
                address?: string;
                latitude?: number;
                longitude?: number;
                timezone?: string;
                workerIds?: string[];
                teamIds?: string[];
                vendorIds?: string[];
                customerId?: string;
            }[];
            address?: string;
            latitude?: number;
            longitude?: number;
            timezone?: string;
            workerIds?: string[];
            teamIds?: string[];
            vendorIds?: string[];
            customerId?: string;
        }) => {
            const response = await api.post('/locations/hierarchy', data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['locations'] });
            queryClient.invalidateQueries({ queryKey: ['locations-paginated'] });
        }
    });
};

export const useUpdateLocation = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ id, data }: { id: string, data: Partial<Location> }) => {
            const response = await api.patch(`/locations/${id}`, data);
            return response.data;
        },
        onSuccess: (_, variables) => {
            queryClient.invalidateQueries({ queryKey: ['locations'] });
            queryClient.invalidateQueries({ queryKey: ['locations-paginated'] });
            if (variables?.id) {
                queryClient.invalidateQueries({ queryKey: ['location', variables.id] });
                queryClient.invalidateQueries({ queryKey: ['location-breadcrumbs', variables.id] });
                queryClient.invalidateQueries({ queryKey: ['location-metrics', variables.id] });
            }
        }
    });
};

export const useDeleteLocation = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (id: string) => {
            const response = await api.delete(`/locations/${id}`);
            return response.data;
        },
        onSuccess: (_, id) => {
            queryClient.invalidateQueries({ queryKey: ['locations'] });
            queryClient.invalidateQueries({ queryKey: ['locations-paginated'] });
            if (id) {
                queryClient.invalidateQueries({ queryKey: ['location', id] });
            }
            toast.success('Location deleted successfully');
        },
        onError: (error: any) => {
            toast.error(error.response?.data?.message || 'Failed to delete location');
        }
    });
};

export const useBulkDeleteLocation = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (ids: string[]) => {
            const response = await api.post('/locations/bulk-delete', { ids });
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['locations'] });
            queryClient.invalidateQueries({ queryKey: ['locations-paginated'] });
            toast.success('Locations deleted successfully');
        },
        onError: (error: any) => {
            toast.error(error.response?.data?.message || 'Failed to delete locations');
        }
    });
};

export const useChecklists = (options?: { enabled?: boolean }) => {
    return useQuery<Checklist[]>({
        queryKey: ['checklists'],
        queryFn: async () => {
            const response = await api.get('/checklists');
            return Array.isArray(response.data) ? response.data : response.data.items || [];
        },
        enabled: options?.enabled !== false
    });
};

export const useBulkDeleteChecklists = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (ids: string[]) => {
            const response = await api.post('/checklists/bulk-delete', { ids });
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['checklists'] });
            toast.success('Checklists deleted successfully');
        },
        onError: (error: any) => {
            toast.error(error.response?.data?.message || 'Failed to delete checklists');
        }
    });
};


export const usePurchaseOrders = (params?: { search?: string; tags?: string; status?: string }) => {
    const role = getUserRole();
    const isManager = ['OWNER', 'ADMINISTRATOR', 'MANAGER', 'ADMIN', 'MISSION SPECIALIST', 'MAINTENANCE MANAGER', 'MANAGEMENT'].includes(role);

    return useQuery<PurchaseOrder[]>({
        queryKey: ['purchase-orders', params],
        queryFn: async () => {
            const queryParams = new URLSearchParams();
            if (params?.search) queryParams.append('search', params.search);
            if (params?.tags) queryParams.append('tags', params.tags);
            if (params?.status) queryParams.append('status', params.status);
            const response = await api.get(`/purchase-orders?${queryParams.toString()}`);
            return Array.isArray(response.data) ? response.data : response.data.items || [];
        },
        enabled: isManager && isModuleEnabled('procurement')
    });
};

export const useLinkPoToWorkOrder = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ poId, workOrderId }: { poId: string; workOrderId: string }) => {
            const response = await api.patch(`/purchase-orders/${poId}`, { workOrderId });
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
        }
    });
};

export const useBulkDeletePurchaseOrders = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (ids: string[]) => {
            const response = await api.post('/purchase-orders/bulk-delete', { ids });
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
            toast.success('Purchase orders deleted successfully');
        },
        onError: (error: any) => {
            toast.error(error.response?.data?.message || 'Failed to delete purchase orders');
        }
    });
};

export const useParts = (params?: { 
    search?: string, 
    status?: string, 
    locationId?: string, 
    categoryId?: string,
    criticality?: string,
    excludeIncoming?: string,
    tags?: string,
    sortBy?: string, 
    sortOrder?: string,
    limit?: number 
}) => {
    const queryClient = useQueryClient();
    return useQuery<Part[]>({
        queryKey: ['parts', params],
        placeholderData: keepPreviousData,
        queryFn: async () => {
            const response = await api.get('/parts', { params });
            const data = response.data;
            return Array.isArray(data) ? data : data.items || [];
        },
        initialData: () => {
            const genericData = queryClient.getQueryData<Part[]>(['parts']);
            if (genericData) return genericData;
            return undefined;
        }
    });
};

export const useBulkDeletePart = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (ids: string[]) => {
            const response = await api.post('/parts/bulk-delete', { ids });
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['parts'] });
            toast.success('Parts deleted successfully');
        },
        onError: (error: any) => {
            toast.error(error.response?.data?.message || 'Failed to delete parts');
        }
    });
};

export const useCategories = (type?: 'ASSET' | 'WORK_ORDER' | 'PART' | 'INVENTORY', options?: { enabled?: boolean }) => {
    return useQuery<Category[]>({
        queryKey: ['categories', type],
        queryFn: async () => {
            const response = await api.get('/categories');
            const categories = Array.isArray(response.data) ? response.data : response.data.items || [];
            if (type) {
                return categories.filter((c: Category) => c.type === type);
            }
            return categories;
        },
        enabled: options?.enabled !== false
    });
};

export const usePreventiveMaintenance = () => {
    const queryClient = useQueryClient();

    const { data: schedules, isLoading } = useQuery<PMSchedule[]>({
        queryKey: ['pm-schedules'],
        queryFn: async () => {
            const response = await api.get('/preventive-maintenance');
            return response.data;
        },
    });

    const createPM = useMutation({
        mutationFn: async (data: Partial<PMSchedule>) => {
            const response = await api.post('/preventive-maintenance', data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
        },
    });

    const bulkCreatePM = useMutation({
        mutationFn: async (data: any[]) => {
            const response = await api.post('/preventive-maintenance/bulk', data);
            return response.data;
        },
        onSuccess: (data: any) => {
            queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
            if (data?.errorCount && data.errorCount > 0) {
                toast.success(`Imported ${data.createdCount} of ${data.totalRows} schedules (${data.errorCount} failed)`);
            } else {
                toast.success(`Successfully imported ${data?.createdCount ?? ''} PM schedule(s)`);
            }
        },
        onError: (error: any) => {
            const errData = error.response?.data;
            toast.error(errData?.message || 'Failed to import PM schedules');
        }
    });

    const bulkDelete = useMutation({
        mutationFn: async (ids: string[]) => {
            const response = await api.post('/preventive-maintenance/bulk-delete', { ids });
            return response.data;
        },
        onMutate: async (ids) => {
            await queryClient.cancelQueries({ queryKey: ['pm-schedules'] });
            
            // Optimistically update all infinite queries
            queryClient.setQueriesData({ queryKey: ['pm-schedules', 'infinite'] }, (old: any) => {
                if (!old) return old;
                return {
                    ...old,
                    pages: old.pages.map((page: any) => ({
                        ...page,
                        items: page.items.filter((item: any) => !ids.includes(item.id)),
                        total: Math.max(0, page.total - ids.length)
                    }))
                };
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
            toast.success('Deleted schedules successfully');
        },
        onError: (error: any) => {
            toast.error(error.response?.data?.message || 'Failed to delete schedules');
        }
    });

    const updatePM = useMutation({
        mutationFn: async ({ id, ...data }: Partial<PMSchedule> & { id: string }) => {
            const response = await api.patch(`/preventive-maintenance/${id}`, data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
        },
    });

    const deletePM = useMutation({
        mutationFn: async (id: string) => {
            await api.delete(`/preventive-maintenance/${id}`);
        },
        onMutate: async (id) => {
            await queryClient.cancelQueries({ queryKey: ['pm-schedules'] });
            
            queryClient.setQueriesData({ queryKey: ['pm-schedules', 'infinite'] }, (old: any) => {
                if (!old) return old;
                return {
                    ...old,
                    pages: old.pages.map((page: any) => ({
                        ...page,
                        items: page.items.filter((item: any) => item.id !== id),
                        total: Math.max(0, page.total - 1)
                    }))
                };
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
        },
    });

    const uploadAttachment = useMutation({
        networkMode: 'always',
        mutationFn: ({ id, file }: { id: string; file: File }) => uploadOrQueueFile({ pmScheduleId: id }, file),
        onSuccess: (_, { id }) => {
            queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
            queryClient.invalidateQueries({ queryKey: ['pm-schedule', id] });
        },
    });

    const removeAttachment = useMutation({
        mutationFn: async ({ id, fileId }: { id: string; fileId: string }) => {
            await api.delete(`/preventive-maintenance/${id}/attachments/${fileId}`);
        },
        onSuccess: (_, { id }) => {
            queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
            queryClient.invalidateQueries({ queryKey: ['pm-schedule', id] });
        },
    });

    const mergePM = useMutation({
        mutationFn: async (data: { scheduleIds: string[]; targetDate: string; assignedToId?: string; bundleNote?: string }) => {
            const response = await api.post('/preventive-maintenance/merge', data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
        },
    });

    const revertMerge = useMutation({
        mutationFn: async (items: { id: string; nextDueDate: string | null; assignedToId?: string | null }[]) => {
            const response = await api.post('/preventive-maintenance/revert-merge', { items });
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
        },
    });

    return {
        schedules,
        isLoading,
        createPM,
        bulkCreatePM,
        updatePM,
        deletePM,
        bulkDelete,
        uploadAttachment,
        removeAttachment,
        mergePM,
        revertMerge,
    };
};

export const useInfinitePreventiveMaintenance = (params?: any) => {
    return useInfiniteQuery({
        queryKey: ['pm-schedules', 'infinite', params],
        queryFn: async ({ pageParam = 1 }) => {
            const response = await api.get('/preventive-maintenance', {
                params: { ...params, page: pageParam, limit: params?.limit || 50 }
            });
            return response.data;
        },
        initialPageParam: 1,
        getNextPageParam: (lastPage) => {
            if (lastPage.page < lastPage.totalPages) {
                return lastPage.page + 1;
            }
            return undefined;
        },
        placeholderData: keepPreviousData,
    });
};

export const usePreventiveMaintenanceDetail = (id: string | undefined) => {
    return useQuery<PMSchedule>({
        queryKey: ['pm-schedule', id],
        queryFn: async () => {
            if (!id) throw new Error('ID is required');
            const response = await api.get(`/preventive-maintenance/${id}`);
            return response.data;
        },
        enabled: !!id
    });
};

export const useAssetMetrics = (id?: string) => {
    return useQuery({
        queryKey: ['asset-metrics', id],
        queryFn: async () => {
            if (!id) return null;
            const response = await api.get(`/assets/${id}/metrics`);
            return response.data;
        },
        enabled: !!id
    });
};

export const useMeters = (params?: { assetId?: string, sortBy?: string, sortOrder?: string, search?: string, archived?: boolean }) => {
    return useQuery<Meter[]>({
        queryKey: ['meters', params],
        queryFn: async () => {
            const { data } = await api.get('/meters', { 
                params 
            });
            return data;
        },
        enabled: true
    });
};

export const useBulkDeleteMeter = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (ids: string[]) => {
            const response = await api.post('/meters/bulk-delete', { ids });
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['meters'] });
            toast.success('Meters deleted successfully');
        },
        onError: (error: any) => {
            toast.error(error.response?.data?.message || 'Failed to delete meters');
        }
    });
};

export const useMeterReadings = (meterId?: string) => {
    return useQuery<MeterReading[]>({
        queryKey: ['meter-readings', meterId],
        queryFn: async () => {
            if (!meterId) return [];
            const { data } = await api.get(`/meters/${meterId}/readings`);
            return data;
        },
        enabled: !!meterId
    });
};

export const useAddMeterReading = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ meterId, value }: { meterId: string, value: number }) => {
            const response = await api.post(`/meters/${meterId}/readings`, { value });
            return response.data;
        },
        onSuccess: (_, variables) => {
            queryClient.invalidateQueries({ queryKey: ['meter-readings', variables.meterId] });
            queryClient.invalidateQueries({ queryKey: ['meters'] });
            toast.success('Reading added successfully');
        }
    });
};

export const useGlobalSearch = (query: string) => {
    return useQuery({
        queryKey: ['global-search', query],
        queryFn: async () => {
            const { data } = await api.get('/search', { params: { q: query, limit: 5 } });
            return data as {
                workOrders: any[];
                assets: any[];
                parts: any[];
                locations: any[];
                people: any[];
            };
        },
        enabled: query.trim().length >= 2,
        staleTime: 10_000,
        placeholderData: { workOrders: [], assets: [], parts: [], locations: [], people: [] },
    });
};


export const useSavedViews = (entityType: string) => {
    const queryClient = useQueryClient();
    const query = useQuery<any[]>({
        queryKey: ['saved-views', entityType],
        queryFn: async () => {
            const response = await api.get('/saved-views', { params: { entityType } });
            return response.data;
        }
    });


    const createView = useMutation({
        mutationFn: async (data: { name: string, entityType: string, config: any }) => {
            const response = await api.post('/saved-views', data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['saved-views', entityType] });
            toast.success('View saved successfully');
        },
        onError: (err: any) => {
            toast.error(err.response?.data?.message || 'Failed to save view');
        }
    });

    const deleteView = useMutation({
        mutationFn: async (id: string) => {
            await api.delete(`/saved-views/${id}`);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['saved-views', entityType] });
            toast.success('View deleted');
        }
    });

    return {
        ...query,
        views: query.data || [],
        createView,
        deleteView
    };
};

export const useShifts = () => {
    const queryClient = useQueryClient();
    const query = useQuery<any[]>({
        queryKey: ['shifts'],
        queryFn: async () => {
            try {
                const response = await api.get('/shifts');
                return response.data;
            } catch (err: any) {
                if (err?.response?.status === 403) {
                    return [];
                }
                throw err;
            }
        },
        retry: (failureCount, error: any) => {
            if (error?.response?.status === 403) return false;
            return failureCount < 2;
        },
    });

    const createShift = useMutation({
        mutationFn: async (data: { name: string, startTime: string, endTime: string, workDays: number[], color?: string, userIds?: string[] }) => {
            const response = await api.post('/shifts', data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['shifts'] });
            queryClient.invalidateQueries({ queryKey: ['users'] });
        }
    });

    const updateShift = useMutation({
        mutationFn: async ({ id, ...data }: { id: string, name?: string, startTime?: string, endTime?: string, workDays?: number[], color?: string, userIds?: string[] }) => {
            const response = await api.patch(`/shifts/${id}`, data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['shifts'] });
            queryClient.invalidateQueries({ queryKey: ['users'] });
        }
    });

    const deleteShift = useMutation({
        mutationFn: async (id: string) => {
            const response = await api.delete(`/shifts/${id}`);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['shifts'] });
            queryClient.invalidateQueries({ queryKey: ['users'] });
        }
    });

    return {
        ...query,
        shifts: query.data || [],
        createShift,
        updateShift,
        deleteShift
    };
};

export const useApprovalChains = () => {
    const queryClient = useQueryClient();
    const query = useQuery<any[]>({
        queryKey: ['approval-chains'],
        queryFn: async () => {
            const response = await api.get('/approval-chains');
            return response.data;
        }
    });

    const createApprovalChain = useMutation({
        mutationFn: async (data: { name: string, description?: string, module: 'WORK_ORDER' | 'PURCHASE_ORDER', triggerAmount?: number, steps: { role: string, order: number }[] }) => {
            const response = await api.post('/approval-chains', data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['approval-chains'] });
        }
    });

    const updateApprovalChain = useMutation({
        mutationFn: async ({ id, ...data }: { id: string, name?: string, description?: string, module?: 'WORK_ORDER' | 'PURCHASE_ORDER', triggerAmount?: number, steps?: { role: string, order: number }[] }) => {
            const response = await api.patch(`/approval-chains/${id}`, data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['approval-chains'] });
        }
    });

    const deleteApprovalChain = useMutation({
        mutationFn: async (id: string) => {
            const response = await api.delete(`/approval-chains/${id}`);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['approval-chains'] });
        }
    });

    return {
        ...query,
        chains: query.data || [],
        createApprovalChain,
        updateApprovalChain,
        deleteApprovalChain
    };
};

export const useApiKeys = () => {
    const queryClient = useQueryClient();
    const query = useQuery<any[]>({
        queryKey: ['api-keys'],
        queryFn: async () => {
            const response = await api.get('/api-keys');
            return response.data;
        }
    });

    const createApiKey = useMutation({
        mutationFn: async (data: { name: string, scopes: string[] }) => {
            const response = await api.post('/api-keys', data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['api-keys'] });
        }
    });

    const revokeApiKey = useMutation({
        mutationFn: async (id: string) => {
            const response = await api.delete(`/api-keys/${id}`);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['api-keys'] });
        }
    });

    return {
        ...query,
        keys: query.data || [],
        createApiKey,
        revokeApiKey
    };
};

// ─── Work Order Templates ───────────────────────────────────────────────────

export const useWorkOrderTemplates = () => {
    return useQuery<any[]>({
        queryKey: ['work-order-templates'],
        queryFn: async () => {
            const { data } = await api.get('/work-order-templates');
            return Array.isArray(data) ? data : [];
        },
    });
};

export const useCreateWorkOrderTemplate = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (payload: any) => {
            const { data } = await api.post('/work-order-templates', payload);
            return data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-order-templates'] });
            toast.success('Template saved successfully');
        },
        onError: (err: any) => {
            toast.error(err.response?.data?.message || 'Failed to save template');
        },
    });
};

export const useDeleteWorkOrderTemplate = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (id: string) => {
            const { data } = await api.delete(`/work-order-templates/${id}`);
            return data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-order-templates'] });
            toast.success('Template deleted');
        },
        onError: (err: any) => {
            toast.error(err.response?.data?.message || 'Failed to delete template');
        },
    });
};
