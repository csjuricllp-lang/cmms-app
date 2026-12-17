import { canAcceptForDepartment } from '../constants/roles';
import React, { useState, useMemo, useEffect } from 'react';
import {
    Search, Plus, MapPin, Box, Paperclip, Send, X, Check, XCircle, AlertCircle, MessageSquare, SlidersHorizontal, ChevronDown, ArrowUpDown, Users, Download, FileText, Trash2,
    Lock, Link2, RotateCcw, CheckCircle2, Clock
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../lib/utils';
import { formatRequestCode } from '../lib/requestNumber';
import { format } from 'date-fns';
import { PriorityBadge } from '../components/PriorityBadge';
import { ImageViewerModal } from '../components/ImageViewerModal';
import { RequestStatusModal, REQUEST_STATUS_META } from '../components/RequestStatusModal';
import {
    getProgressBadgeClass,
    isProgressVisibleForStage,
    DEFAULT_REQUEST_PROGRESS_OPTIONS,
    type RequestProgressOption,
} from '../lib/requestProgress';
import { ConditionBadge, ConditionSelect } from '../components/ConditionBadge';
import { getPriorityPreFillFromCondition } from '../lib/requestCondition';
import { StageSelect } from '../components/StageSelect';
import { toast } from 'react-hot-toast';
import { api } from '../lib/api';
import type { Asset, Location, User } from '../types';

interface MobileRequestsProps {
    requests: any[];
    locations: Location[];
    assets: Asset[];
    categories: any[];
    users: User[];
    teams: any[];
    checklists: any[];
    isLoading: boolean;
    createRequest: any;
    approveRequest: any;
    acknowledgeRequest?: any;
    transitionStage?: any;
    rejectRequest: any;
    updateRequest: any;
    deleteRequest?: any;
    bulkDeleteRequests?: any;
    isOwnerOrAdmin?: boolean;
    isRequester?: boolean;
    isTechnicianRole?: boolean;
    isRestrictedRole?: boolean;
    canRaiseRequests?: boolean;
    canDeleteRequests?: boolean;
    fieldSettings: any;
    formTasks: any[];
    taskResponses: Record<string, boolean>;
    toggleTaskResponse: (id: string) => void;
    selectedFile: File | null;
    setSelectedFile: (file: File | null) => void;
    requestComments: Record<string, any[]>;
    setRequestComments: React.Dispatch<React.SetStateAction<Record<string, any[]>>>;
    setView: (view: 'registry' | 'settings') => void;
    visibleColumns: any;
    setVisibleColumns: any;
    onExportCSV: () => void;
    progressOptions?: RequestProgressOption[];
    updateWorkOrderProgress?: any;
}

export const MobileRequests: React.FC<MobileRequestsProps> = ({
    requests,
    locations,
    assets,
    categories = [],
    users,
    teams,
    checklists,
    isLoading,
    createRequest,
    approveRequest,
    acknowledgeRequest,
    transitionStage,
    rejectRequest,
    updateRequest,
    deleteRequest,
    bulkDeleteRequests,
    isOwnerOrAdmin = true,
    isRequester = false,
    isTechnicianRole = false,
    isRestrictedRole = false,
    canRaiseRequests = true,
    canDeleteRequests = true,
    fieldSettings = {},
    formTasks = [],
    taskResponses,
    toggleTaskResponse,
    selectedFile,
    setSelectedFile,
    requestComments,
    setRequestComments,
    setView,
    visibleColumns,
    setVisibleColumns,
    onExportCSV,
    progressOptions = DEFAULT_REQUEST_PROGRESS_OPTIONS,
    updateWorkOrderProgress,
}) => {
    // Actions menu and Multi-select states
    const [isMoreActionsOpen, setIsMoreActionsOpen] = useState(false);
    const [isColumnsOpen, setIsColumnsOpen] = useState(false);
    const [isMultiSelectMode, setIsMultiSelectMode] = useState(false);
    const [selectedRequestIds, setSelectedRequestIds] = useState<string[]>([]);
    const [statusPreviewRequest, setStatusPreviewRequest] = useState<any | null>(null);
    const [isCancelling, setIsCancelling] = useState(false);
    const [cancelReasonInput, setCancelReasonInput] = useState('');
    const [isDissatisfied, setIsDissatisfied] = useState(false);
    const [dissatisfiedReasonInput, setDissatisfiedReasonInput] = useState('');

    // Tab filtering state
    const [lifecycleScope, setLifecycleScope] = useState<'OPEN' | 'CLOSED' | 'ALL'>('OPEN');
    const [activeTab, setActiveTab] = useState<'ALL' | 'TO_ACKNOWLEDGE' | 'TO_ALLOCATE' | 'ALLOCATED' | 'UNDER_OBSERVATION' | 'PARTIALLY_CLOSED' | 'RESOLVED' | 'CLOSED' | 'CANCELLED'>('ALL');
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedPriorityFilter, setSelectedPriorityFilter] = useState<string>('ALL');
    const [selectedLocationFilter, setSelectedLocationFilter] = useState<string>('ALL');
    const [selectedAssigneeIds, setSelectedAssigneeIds] = useState<string[]>([]);
    const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
    const [filterPeriodFrom, setFilterPeriodFrom] = useState('');
    const [filterPeriodTo, setFilterPeriodTo] = useState('');
    const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);
    const [isLocationFilterOpen, setIsLocationFilterOpen] = useState(false);
    // Sort state
    const [sortBy, setSortBy] = useState('createdAt');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
    const [isSortOpen, setIsSortOpen] = useState(false);

    const getFileUrl = (url?: string | null) => {
        if (!url) return '';
        let cleanUrl = url;
        if (cleanUrl.startsWith('/files/') && !cleanUrl.startsWith('/files/serve/')) {
            cleanUrl = cleanUrl.replace('/files/', '/files/serve/');
        }
        const token = localStorage.getItem('token') || '';
        const base = api.defaults.baseURL ? api.defaults.baseURL.replace(/\/+$/, '') : 'http://localhost:3001';
        const separator = cleanUrl.includes('?') ? '&' : '?';
        return cleanUrl.startsWith('http')
            ? `${cleanUrl}${token ? `${cleanUrl.includes('?') ? '&' : '?'}token=${token}` : ''}`
            : `${base}${cleanUrl}${token ? `${separator}token=${token}` : ''}`;
    };

    // UI Drawer states
    const [isCreateDrawerOpen, setIsCreateDrawerOpen] = useState(false);
    const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
    const [isDetailDrawerOpen, setIsDetailDrawerOpen] = useState(false);
    const [detailSubTab, setDetailSubTab] = useState<'overview' | 'comments'>('overview');
    const [viewerImage, setViewerImage] = useState<{ url: string; title: string; subtitle?: string } | null>(null);

    // Create Request Form State
    const [createForm, setCreateForm] = useState({
        title: '',
        problem: '',
        description: '',
        priority: 'MEDIUM',
        condition: '',
        locationId: '',
        assetId: '',
        relatedRequestNumber: '',
        relatedRequestId: '',
    });

    // Detail Form State (for editing / approval options)
    const [detailTitle, setDetailTitle] = useState('');
    const [detailDescription, setDetailDescription] = useState('');
    const [detailPriority, setDetailPriority] = useState('NONE');
    const [detailCondition, setDetailCondition] = useState('');
    const [detailConditionRemark, setDetailConditionRemark] = useState('');
    const [detailLocationId, setDetailLocationId] = useState('');
    const [detailAssetId, setDetailAssetId] = useState('');
    const [detailPrimaryWorkerId, setDetailPrimaryWorkerId] = useState('');
    const [detailTeamId, setDetailTeamId] = useState('');
    const [detailChecklistId, setDetailChecklistId] = useState('');
    const [detailEstimatedDuration, setDetailEstimatedDuration] = useState('');
    const [detailSignatureRequired, setDetailSignatureRequired] = useState(false);
    const [detailImageUrl, setDetailImageUrl] = useState('');
    const [detailCategory, setDetailCategory] = useState('');
    const [detailStartDate, setDetailStartDate] = useState('');
    const [detailStartTime, setDetailStartTime] = useState('');
    const [detailDueDate, setDetailDueDate] = useState('');
    const [detailDueTime, setDetailDueTime] = useState('');
    const [chatMessage, setChatMessage] = useState('');
    const [uploadingImage, setUploadingImage] = useState(false);

    const selectedRequest = useMemo(() => {
        return requests.find(r => r.id === selectedRequestId);
    }, [requests, selectedRequestId]);

    const userStr = typeof window !== 'undefined' ? localStorage.getItem('user') : null;
    const mobileUser = userStr ? JSON.parse(userStr) : null;
    const mobileUserId = mobileUser?.id || (() => {
        try {
            const token = localStorage.getItem('token');
            if (token) {
                const payload = JSON.parse(atob(token.split('.')[1]));
                return payload.sub || payload.userId || payload.id;
            }
        } catch (e) {}
        return null;
    })();
    const mobileUserOrgId = mobileUser?.userOrgId || mobileUser?.organizations?.[0]?.id || (() => {
        try {
            const token = localStorage.getItem('token');
            if (token) {
                const payload = JSON.parse(atob(token.split('.')[1]));
                return payload.userOrgId;
            }
        } catch (e) {}
        return null;
    })();
    const mobileUserEmail = (mobileUser?.email || (() => {
        try {
            const token = localStorage.getItem('token');
            if (token) {
                const payload = JSON.parse(atob(token.split('.')[1]));
                return payload.email;
            }
        } catch (e) {}
        return '';
    })()).toLowerCase();

    const isMobileRequesterOfRequest = useMemo(() => {
        if (!selectedRequest) return false;
        const matchesUserOrgId = Boolean(
            mobileUserOrgId && (
                selectedRequest.requesterId === mobileUserOrgId ||
                selectedRequest.requester?.id === mobileUserOrgId
            )
        );
        const matchesUserId = Boolean(
            mobileUserId && (
                selectedRequest.requester?.userId === mobileUserId ||
                selectedRequest.requester?.user?.id === mobileUserId
            )
        );
        const matchesEmail = Boolean(
            mobileUserEmail && selectedRequest.requester?.user?.email &&
            selectedRequest.requester.user.email.toLowerCase() === mobileUserEmail
        );
        return matchesUserOrgId || matchesUserId || matchesEmail;
    }, [selectedRequest, mobileUserOrgId, mobileUserId, mobileUserEmail]);

    const me = (Array.isArray(users) ? users : []).find((u: any) =>
        (mobileUserOrgId && u.userOrgId === mobileUserOrgId) || (mobileUserId && u.id === mobileUserId));
    const isDeptLead = me?.roleName === 'Dept Leads';
    // The requester accepts finished work; so does the Dept Lead of the request's department
    const canAcceptSelectedRequest = isMobileRequesterOfRequest ||
        canAcceptForDepartment(me?.roleName, me?.departmentId, selectedRequest?.departmentId);

    const requesterDepartmentName = useMemo(() => {
        if (mobileUser?.department && typeof mobileUser.department === 'string' && mobileUser.department.trim()) {
            return mobileUser.department.trim();
        }
        if (mobileUser?.departmentName) {
            return mobileUser.departmentName;
        }
        const userLoc = mobileUser?.locations?.[0] || mobileUser?.organizations?.[0]?.locations?.[0];
        if (userLoc?.name) {
            return userLoc.name;
        }
        return 'Moulding';
    }, [mobileUser]);

    const missingCreateFields = useMemo(() => {
        const missing: string[] = [];
        if (!createForm.assetId) missing.push('Machine');
        if (!createForm.condition) missing.push('Condition');
        if (!createForm.title?.trim() && !createForm.problem?.trim()) missing.push('Problem');
        return missing;
    }, [createForm.assetId, createForm.condition, createForm.title]);

    const normalizedStage = String(selectedRequest?.status || 'TO_ACKNOWLEDGE').toUpperCase();
    const isFinalizedStage = ['CLOSED', 'CANCELLED', 'REJECTED'].includes(normalizedStage);
    const isReadOnly = isRestrictedRole || !isOwnerOrAdmin || !['TO_ACKNOWLEDGE', 'TO_ALLOCATE', 'PENDING'].includes(normalizedStage);

    useEffect(() => {
        setIsCancelling(false);
        setCancelReasonInput('');
        setIsDissatisfied(false);
        setDissatisfiedReasonInput('');
    }, [selectedRequestId]);

    // Populate detail form state when selecting a request
    useEffect(() => {
        if (selectedRequest) {
            setDetailTitle(selectedRequest.title || '');
            setDetailDescription(selectedRequest.description || '');
            
            // Priority is confirmed by Admin during allocation. System pre-fills from Condition: Breakdown or Unsafe -> High
            const conditionPreFill = getPriorityPreFillFromCondition(selectedRequest.condition);
            const initialPriority = (conditionPreFill && (!selectedRequest.priority || selectedRequest.priority === 'NONE' || selectedRequest.priority === 'MEDIUM'))
                ? conditionPreFill
                : (selectedRequest.priority || conditionPreFill || 'NONE');
            setDetailPriority(initialPriority);
            setDetailCondition(selectedRequest.condition || '');
            setDetailConditionRemark(selectedRequest.conditionRemark || '');

            const startStr = selectedRequest.startDate || '';
            setDetailStartDate(startStr ? startStr.split('T')[0] : '');
            setDetailStartTime(startStr ? startStr.split('T')[1]?.slice(0, 5) : '');

            const dueStr = selectedRequest.dueDate || selectedRequest.workOrder?.dueDate || '';
            setDetailDueDate(dueStr ? dueStr.split('T')[0] : '');
            setDetailDueTime(dueStr ? dueStr.split('T')[1]?.slice(0, 5) : '');

            setDetailLocationId(selectedRequest.locationId || '');
            setDetailAssetId(selectedRequest.assetId || '');
            setDetailPrimaryWorkerId(selectedRequest.workOrder?.assignedToId || '');
            setDetailTeamId(selectedRequest.workOrder?.assignedTeamId || '');
            setDetailChecklistId(selectedRequest.workOrder?.checklistId || '');
            setDetailEstimatedDuration(selectedRequest.estimatedDuration || '');
            setDetailSignatureRequired(selectedRequest.signatureRequired || false);
            setDetailImageUrl(selectedRequest.imageUrl || '');
            setDetailCategory(selectedRequest.category || '');
            setChatMessage('');
        }
    }, [selectedRequest]);

    // Helpers
    const getInitials = (name: string) => {
        if (!name) return '?';
        return name.split(' ').map(n => n.charAt(0)).join('').toUpperCase().slice(0, 2);
    };

    const getMergedISOString = (dateStr: string, timeStr: string) => {
        if (!dateStr) return undefined;
        const d = new Date(`${dateStr}T${timeStr || '00:00'}:00`);
        return !isNaN(d.getTime()) ? d.toISOString() : undefined;
    };

    const PRIORITY_WEIGHTS: Record<string, number> = { HIGH: 3, MEDIUM: 2, LOW: 1, CRITICAL: 4, NONE: 0 };
    const CONDITION_WEIGHTS: Record<string, number> = { BREAKDOWN: 5, UNSAFE: 4, DEGRADED: 3, INTERMITTENT: 2, RUNNING_OK: 1 };
    const STAGE_WEIGHTS: Record<string, number> = {
        TO_ACKNOWLEDGE: 8, PENDING: 8, TO_ALLOCATE: 7, ALLOCATED: 6, APPROVED: 6,
        UNDER_OBSERVATION: 5, PARTIALLY_CLOSED: 4, PARTLY_RESOLVED: 4, RESOLVED: 3, CLOSED: 2, CANCELLED: 1, REJECTED: 1
    };

    const getSortLabel = () => {
        switch (sortBy) {
            case 'requestNumber':
            case 'serial': return 'Request No.';
            case 'asset': return 'Asset';
            case 'category': return 'Category';
            case 'priority': return 'Priority';
            case 'condition': return 'Condition';
            case 'status':
            case 'stage': return 'Stage';
            case 'createdAt':
            default: return 'Raised On';
        }
    };

    const getOrderOptions = () => {
        if (sortBy === 'createdAt') {
            return {
                topOrder: 'desc' as const,
                topLabel: 'Newest first',
                bottomOrder: 'asc' as const,
                bottomLabel: 'Oldest first'
            };
        }
        if (sortBy === 'priority' || sortBy === 'condition' || sortBy === 'status' || sortBy === 'stage') {
            return {
                topOrder: 'desc' as const,
                topLabel: 'Most urgent first',
                bottomOrder: 'asc' as const,
                bottomLabel: 'Least urgent first'
            };
        }
        return {
            topOrder: 'asc' as const,
            topLabel: 'A → Z',
            bottomOrder: 'desc' as const,
            bottomLabel: 'Z → A'
        };
    };

    // Filter requests
    const filteredRequests = useMemo(() => {
        let list = [...requests];

        // Lifecycle Scope: Open (default) / Closed / All
        if (lifecycleScope === 'OPEN') {
            list = list.filter(r => {
                const st = (r.status || 'TO_ACKNOWLEDGE').toUpperCase();
                return st !== 'CLOSED' && st !== 'CANCELLED' && st !== 'REJECTED';
            });
        } else if (lifecycleScope === 'CLOSED') {
            list = list.filter(r => {
                const st = (r.status || '').toUpperCase();
                return st === 'CLOSED' || st === 'CANCELLED' || st === 'REJECTED';
            });
        }

        // Tab Status Filter
        if (activeTab !== 'ALL') {
            list = list.filter(r => {
                const st = (r.status || 'TO_ACKNOWLEDGE').toUpperCase();
                if (activeTab === 'TO_ACKNOWLEDGE') return st === 'TO_ACKNOWLEDGE' || st === 'PENDING';
                if (activeTab === 'ALLOCATED') return st === 'ALLOCATED' || st === 'APPROVED';
                if (activeTab === 'CANCELLED') return st === 'CANCELLED' || st === 'REJECTED';
                return st === activeTab;
            });
        }

        // Priority Filter
        if (selectedPriorityFilter !== 'ALL') {
            list = list.filter(r => (r.priority || 'NONE').toUpperCase() === selectedPriorityFilter);
        }

        // Location Filter
        if (selectedLocationFilter !== 'ALL') {
            list = list.filter(r => r.locationId === selectedLocationFilter);
        }

        // Assignee Filter
        if (selectedAssigneeIds.length > 0) {
            list = list.filter(r => {
                const woAssigneeId = r.workOrder?.assignedToId || r.workOrder?.assignedTo?.userOrgId;
                return woAssigneeId && selectedAssigneeIds.includes(woAssigneeId);
            });
        }

        // Asset Filter
        if (selectedAssetIds.length > 0) {
            list = list.filter(r => r.assetId && selectedAssetIds.includes(r.assetId));
        }

        // Period Filter on Raised On: From – To (picked from calendar)
        if (filterPeriodFrom || filterPeriodTo) {
            list = list.filter(r => {
                if (!r.createdAt) return false;
                const d = new Date(r.createdAt);
                if (isNaN(d.getTime())) return false;
                if (filterPeriodFrom) {
                    const start = new Date(`${filterPeriodFrom}T00:00:00`);
                    if (d < start) return false;
                }
                if (filterPeriodTo) {
                    const end = new Date(`${filterPeriodTo}T23:59:59.999`);
                    if (d > end) return false;
                }
                return true;
            });
        }

        // Search Term Filter
        if (searchTerm.trim()) {
            const query = searchTerm.toLowerCase();
            list = list.filter(r =>
                (r.requestNumber || '').toLowerCase().includes(query) ||
                (r.relatedRequestNumber || '').toLowerCase().includes(query) ||
                (r.title || '').toLowerCase().includes(query) ||
                (r.description || '').toLowerCase().includes(query) ||
                (r.asset?.name || '').toLowerCase().includes(query) ||
                (r.location?.name || '').toLowerCase().includes(query) ||
                (r.requester?.user?.name || r.guestName || '').toLowerCase().includes(query) ||
                (r.workOrder?.assignedTo?.user?.name || r.workOrder?.assignedTeam?.name || '').toLowerCase().includes(query)
            );
        }

        // Sort
        list.sort((a, b) => {
            let valA: any, valB: any;
            switch (sortBy) {
                case 'requestNumber':
                case 'serial': {
                    const numA = typeof a.serial === 'number' ? a.serial : (parseInt(String(a.requestNumber || '').split('/')[1], 10) || 0);
                    const numB = typeof b.serial === 'number' ? b.serial : (parseInt(String(b.requestNumber || '').split('/')[1], 10) || 0);
                    if (numA !== numB) return sortOrder === 'asc' ? numA - numB : numB - numA;
                    valA = (a.requestNumber || a.id || '').toLowerCase();
                    valB = (b.requestNumber || b.id || '').toLowerCase();
                    return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
                }
                case 'title':
                    valA = (a.title || '').toLowerCase();
                    valB = (b.title || '').toLowerCase();
                    return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
                case 'asset':
                    valA = (a.asset?.name || '').toLowerCase();
                    valB = (b.asset?.name || '').toLowerCase();
                    return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
                case 'category':
                    valA = (a.category || '').toLowerCase();
                    valB = (b.category || '').toLowerCase();
                    return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
                case 'priority':
                    valA = PRIORITY_WEIGHTS[(a.priority || 'NONE').toUpperCase()] ?? 0;
                    valB = PRIORITY_WEIGHTS[(b.priority || 'NONE').toUpperCase()] ?? 0;
                    return sortOrder === 'desc' ? valB - valA : valA - valB;
                case 'condition':
                    valA = CONDITION_WEIGHTS[(a.condition || '').toUpperCase()] ?? 0;
                    valB = CONDITION_WEIGHTS[(b.condition || '').toUpperCase()] ?? 0;
                    return sortOrder === 'desc' ? valB - valA : valA - valB;
                case 'status':
                case 'stage':
                    valA = STAGE_WEIGHTS[(a.status || '').toUpperCase()] ?? 0;
                    valB = STAGE_WEIGHTS[(b.status || '').toUpperCase()] ?? 0;
                    return sortOrder === 'desc' ? valB - valA : valA - valB;
                default: // createdAt
                    valA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
                    valB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
                    return sortOrder === 'desc' ? valB - valA : valA - valB;
            }
        });

        return list;
    }, [requests, lifecycleScope, activeTab, searchTerm, selectedPriorityFilter, selectedLocationFilter, selectedAssigneeIds, selectedAssetIds, filterPeriodFrom, filterPeriodTo, sortBy, sortOrder]);

    // Handlers
    const handleCreateRequest = () => {
        if (missingCreateFields.length > 0) {
            toast.error(`Fill in: ${missingCreateFields.join(', ')}`);
            return;
        }

        createRequest.mutate(createForm, {
            onSuccess: () => {
                setIsCreateDrawerOpen(false);
                setCreateForm({
                    title: '',
                    description: '',
                    priority: 'MEDIUM',
                    condition: '',
                    locationId: '',
                    assetId: '',
                    relatedRequestNumber: '',
                    relatedRequestId: '',
                });
                setSelectedFile(null);
            }
        });
    };

    const handleSendComment = () => {
        if (!chatMessage.trim() || !selectedRequestId) return;

        const newComment = {
            id: Math.random().toString(36).substr(2, 9),
            text: chatMessage.trim(),
            sender: 'You',
            timestamp: new Date()
        };

        setRequestComments(prev => ({
            ...prev,
            [selectedRequestId]: [...(prev[selectedRequestId] || []), newComment]
        }));
        setChatMessage('');
    };

    const handleSaveRequestOnly = () => {
        if (!selectedRequestId) return;
        updateRequest.mutate({
            id: selectedRequestId,
            title: detailTitle,
            description: detailDescription,
            priority: detailPriority,
            condition: detailCondition || null,
            conditionRemark: detailConditionRemark || null,
            locationId: detailLocationId || null,
            assetId: detailAssetId || null
        }, {
            onSuccess: () => {
                setIsDetailDrawerOpen(false);
            }
        });
    };

    const handleApproveRequest = async () => {
        if (!selectedRequestId) return;

        // Validation checks for Required fields during Approval
        if (fieldSettings.title?.approve === 'Required' && !detailTitle.trim()) {
            toast.error('Problem is required');
            return;
        }
        if (fieldSettings.description?.approve === 'Required' && !detailDescription.trim()) {
            toast.error('Description is required');
            return;
        }
        if (fieldSettings.priority?.approve === 'Required' && (!detailPriority || detailPriority === 'NONE')) {
            toast.error('Priority is required');
            return;
        }
        if (fieldSettings.location?.approve === 'Required' && !detailLocationId) {
            toast.error('Location is required');
            return;
        }
        if (fieldSettings.asset?.approve === 'Required' && !detailAssetId) {
            toast.error('Asset is required');
            return;
        }
        if (fieldSettings.category?.approve === 'Required' && !detailCategory) {
            toast.error('Category is required');
            return;
        }
        if (fieldSettings.worker?.approve === 'Required' && !detailPrimaryWorkerId) {
            toast.error('Primary Worker is required');
            return;
        }
        if (fieldSettings.team?.approve === 'Required' && !detailTeamId) {
            toast.error('Team assignment is required');
            return;
        }
        if (fieldSettings.checklists?.approve === 'Required' && !detailChecklistId) {
            toast.error('Checklist is required');
            return;
        }
        if (fieldSettings.start?.approve === 'Required' && !detailStartDate) {
            toast.error('Start Date is required');
            return;
        }
        if (fieldSettings.dueDate?.approve === 'Required' && !detailDueDate) {
            toast.error('Due Date is required');
            return;
        }
        if (fieldSettings.duration?.approve === 'Required' && !detailEstimatedDuration) {
            toast.error('Estimated Duration is required');
            return;
        }

        try {
            // 1. Pre-save request edits prior to approval
            await api.patch(`/requests/${selectedRequestId}`, {
                title: detailTitle,
                description: detailDescription,
                priority: detailPriority,
                condition: detailCondition || null,
                conditionRemark: detailConditionRemark || null,
                locationId: detailLocationId || null,
                assetId: detailAssetId || null
            });

            // 2. Dispatch approval mutation with configuration
            approveRequest.mutate({
                id: selectedRequestId,
                assignedToId: detailPrimaryWorkerId || null,
                priority: detailPriority,
                dueDate: getMergedISOString(detailDueDate, detailDueTime),
                startDate: getMergedISOString(detailStartDate, detailStartTime),
                assignedTeamId: detailTeamId || null,
                checklistId: detailChecklistId || null,
                estimatedHours: detailEstimatedDuration || null,
                signatureRequired: detailSignatureRequired
            }, {
                onSuccess: () => {
                    setIsDetailDrawerOpen(false);
                }
            });
        } catch (err) {
            toast.error('Failed to save request changes before approval');
        }
    };

    const handleRejectRequest = () => {
        if (!selectedRequestId) return;
        rejectRequest.mutate(selectedRequestId, {
            onSuccess: () => {
                setIsDetailDrawerOpen(false);
            }
        });
    };

    const toggleRequestSelection = (id: string) => {
        setSelectedRequestIds(prev =>
            prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
        );
    };

    const handleBulkApprove = async () => {
        if (selectedRequestIds.length === 0) return;
        const loadingToast = toast.loading(`Approving ${selectedRequestIds.length} requests...`);
        try {
            for (const id of selectedRequestIds) {
                await approveRequest.mutateAsync({ id });
            }
            toast.dismiss(loadingToast);
            toast.success(`Successfully approved ${selectedRequestIds.length} requests`);
            setSelectedRequestIds([]);
            setIsMultiSelectMode(false);
        } catch (error) {
            toast.dismiss(loadingToast);
            toast.error('Failed to approve one or more requests');
        }
    };

    const handleBulkReject = async () => {
        if (selectedRequestIds.length === 0) return;
        const loadingToast = toast.loading(`Rejecting ${selectedRequestIds.length} requests...`);
        try {
            for (const id of selectedRequestIds) {
                await rejectRequest.mutateAsync(id);
            }
            toast.dismiss(loadingToast);
            toast.success(`Successfully rejected ${selectedRequestIds.length} requests`);
            setSelectedRequestIds([]);
            setIsMultiSelectMode(false);
        } catch (error) {
            toast.dismiss(loadingToast);
            toast.error('Failed to reject one or more requests');
        }
    };

    const handleDeleteSingle = (id: string, title?: string) => {
        if (window.confirm(`Are you sure you want to delete request "${title || id}"? This action cannot be undone.`)) {
            if (deleteRequest) {
                deleteRequest.mutate(id, {
                    onSuccess: () => {
                        setIsDetailDrawerOpen(false);
                    }
                });
            }
        }
    };

    const handleBulkDelete = () => {
        if (selectedRequestIds.length === 0) return;
        if (window.confirm(`Are you sure you want to delete the ${selectedRequestIds.length} selected request(s)? This action cannot be undone.`)) {
            if (bulkDeleteRequests) {
                bulkDeleteRequests.mutate(selectedRequestIds, {
                    onSuccess: () => {
                        setSelectedRequestIds([]);
                        setIsMultiSelectMode(false);
                    }
                });
            }
        }
    };

    const getStatusStyle = (status: string) => {
        const key = String(status || 'TO_ACKNOWLEDGE').toUpperCase();
        return REQUEST_STATUS_META[key]?.badgeClass || REQUEST_STATUS_META.TO_ACKNOWLEDGE.badgeClass;
    };

    return (
        <div className="min-h-screen bg-background text-foreground pb-24 font-outfit">
            {/* Header & Search */}
            <div className="sticky top-0 z-40 bg-background/85 backdrop-blur-md px-4 py-3 border-b border-white/5 space-y-3">
                <div className="flex items-center justify-between">
                    <h1 className="text-xl font-black italic uppercase tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-foreground to-foreground/70">
                        {isRequester ? 'My Requests' : 'Request Board'}
                    </h1>
                    <div className="flex items-center gap-2">
                        {isMultiSelectMode ? (
                            <button
                                onClick={() => {
                                    setIsMultiSelectMode(false);
                                    setSelectedRequestIds([]);
                                }}
                                className="px-3 py-1.5 bg-muted dark:bg-slate-800 text-foreground/90 dark:text-slate-300 rounded-full text-[11px] font-black uppercase tracking-wider transition-all"
                            >
                                Cancel
                            </button>
                        ) : (
                            <button
                                onClick={() => setIsMultiSelectMode(true)}
                                className="px-3 py-1.5 bg-primary/10 dark:bg-indigo-950/40 text-primary/90 dark:text-indigo-400 border border-primary/20/50 dark:border-indigo-900/50 rounded-full text-[11px] font-black uppercase tracking-wider transition-all"
                            >
                                Select
                            </button>
                        )}
                        <button
                            onClick={() => setIsCreateDrawerOpen(true)}
                            className="flex items-center gap-1 px-3 py-1.5 bg-primary hover:bg-primary/90 text-white rounded-full text-[11px] font-black uppercase tracking-wider shadow-[0_4px_12px_rgba(79,70,229,0.3)] active:scale-95 transition-all"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            Create
                        </button>
                        <div className="relative">
                            <button
                                onClick={() => setIsMoreActionsOpen(!isMoreActionsOpen)}
                                className="p-2.5 bg-card border border-border rounded-full text-muted-foreground hover:text-foreground transition-all shrink-0 active:scale-95 flex items-center justify-center"
                            >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                            </button>
                            <AnimatePresence>
                                {isMoreActionsOpen && (
                                    <>
                                        <div className="fixed inset-0 z-50" onClick={() => setIsMoreActionsOpen(false)} />
                                        <motion.div
                                            initial={{ opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: 10 }}
                                            className="absolute right-0 mt-2 w-48 bg-card dark:bg-slate-900 rounded-2xl shadow-xl border border-border z-[60] py-1 overflow-hidden"
                                        >
                                            <button
                                                onClick={() => {
                                                    setIsMoreActionsOpen(false);
                                                    setView('settings');
                                                }}
                                                className="w-full text-left px-4 py-3 text-xs font-black uppercase tracking-wider text-foreground/90 dark:text-slate-300 hover:bg-transparent dark:hover:bg-slate-800 flex items-center gap-2 border-b border-border/50"
                                            >
                                                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 rotate-90" />
                                                Edit Form
                                            </button>
                                            <button
                                                onClick={() => {
                                                    setIsMoreActionsOpen(false);
                                                    setIsColumnsOpen(true);
                                                }}
                                                className="w-full text-left px-4 py-3 text-xs font-black uppercase tracking-wider text-foreground/90 dark:text-slate-300 hover:bg-transparent dark:hover:bg-slate-800 flex items-center gap-2 border-b border-border/50"
                                            >
                                                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                                                Columns
                                            </button>
                                            <button
                                                onClick={() => {
                                                    setIsMoreActionsOpen(false);
                                                    onExportCSV();
                                                }}
                                                className="w-full text-left px-4 py-3 text-xs font-black uppercase tracking-wider text-foreground/90 dark:text-slate-300 hover:bg-transparent dark:hover:bg-slate-800 flex items-center gap-2"
                                            >
                                                <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 rotate-90" />
                                                Export CSV
                                            </button>
                                        </motion.div>
                                    </>
                                )}
                            </AnimatePresence>
                        </div>
                    </div>
                </div>

                {/* Search + Sort + Filter row */}
                <div className="flex gap-2 items-center">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Search by request no., machine, problem or name"
                            className="w-full h-11 pl-10 pr-9 bg-muted border border-border rounded-xl text-[14px] text-foreground focus:outline-none focus:bg-background focus:border-primary/40 transition-all placeholder:text-muted-foreground/60"
                        />
                        {searchTerm && (
                            <button onClick={() => setSearchTerm('')} className="absolute right-3 top-1/2 -translate-y-1/2">
                                <X className="w-3.5 h-3.5 text-muted-foreground" />
                            </button>
                        )}
                    </div>

                    {/* Sort button */}
                    <div className="relative shrink-0">
                        <button
                            onClick={() => setIsSortOpen(!isSortOpen)}
                            className="h-11 flex items-center gap-1.5 px-3 bg-card border border-border rounded-xl text-xs font-bold text-muted-foreground active:scale-95 transition-all"
                        >
                            <ArrowUpDown className="w-3.5 h-3.5" />
                            <span className="hidden xs:block">{getSortLabel()}</span>
                        </button>
                        <AnimatePresence>
                            {isSortOpen && (
                                <>
                                    <div className="fixed inset-0 z-[100]" onClick={() => setIsSortOpen(false)} />
                                    <motion.div
                                        initial={{ opacity: 0, y: 8, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 8, scale: 0.95 }}
                                        className="absolute top-full right-0 mt-1 w-52 bg-card border border-border rounded-2xl shadow-2xl z-[110] py-1.5 overflow-hidden"
                                    >
                                        <div className="px-4 py-1.5 text-[10px] font-black text-muted-foreground uppercase tracking-wider">Sort by</div>
                                        {[
                                            { id: 'requestNumber', label: 'Request No.' },
                                            { id: 'asset', label: 'Asset' },
                                            { id: 'createdAt', label: 'Raised On' },
                                            { id: 'category', label: 'Category' },
                                            { id: 'priority', label: 'Priority' },
                                            { id: 'condition', label: 'Condition' },
                                            { id: 'status', label: 'Stage' },
                                        ].map(opt => (
                                            <button
                                                key={opt.id}
                                                onClick={() => { setSortBy(opt.id); setIsSortOpen(false); }}
                                                className={cn(
                                                    "w-full flex items-center justify-between px-4 py-2.5 text-[13px] font-bold transition-colors text-left",
                                                    sortBy === opt.id ? "text-primary bg-primary/10/10" : "text-foreground hover:bg-muted"
                                                )}
                                            >
                                                {opt.label}
                                                {sortBy === opt.id && <Check className="w-3.5 h-3.5 text-primary" />}
                                            </button>
                                        ))}
                                        <div className="h-px bg-border mx-3 my-1" />
                                        <div className="px-4 py-1.5 text-[10px] font-black text-muted-foreground uppercase tracking-wider">Order</div>
                                        {(() => {
                                            const orderOpts = getOrderOptions();
                                            return (
                                                <>
                                                    <button
                                                        onClick={() => { setSortOrder(orderOpts.topOrder); setIsSortOpen(false); }}
                                                        className={cn(
                                                            "w-full flex items-center justify-between px-4 py-2.5 text-[13px] font-bold transition-colors text-left",
                                                            sortOrder === orderOpts.topOrder ? "text-primary bg-primary/10/10" : "text-foreground hover:bg-muted"
                                                        )}
                                                    >
                                                        {orderOpts.topLabel}
                                                        {sortOrder === orderOpts.topOrder && <Check className="w-3.5 h-3.5 text-primary" />}
                                                    </button>
                                                    <button
                                                        onClick={() => { setSortOrder(orderOpts.bottomOrder); setIsSortOpen(false); }}
                                                        className={cn(
                                                            "w-full flex items-center justify-between px-4 py-2.5 text-[13px] font-bold transition-colors text-left",
                                                            sortOrder === orderOpts.bottomOrder ? "text-primary bg-primary/10/10" : "text-foreground hover:bg-muted"
                                                        )}
                                                    >
                                                        {orderOpts.bottomLabel}
                                                        {sortOrder === orderOpts.bottomOrder && <Check className="w-3.5 h-3.5 text-primary" />}
                                                    </button>
                                                </>
                                            );
                                        })()}
                                    </motion.div>
                                </>
                            )}
                        </AnimatePresence>
                    </div>

                    {/* Filter button */}
                    <button
                        onClick={() => setIsFilterDrawerOpen(true)}
                        className={cn(
                            "h-11 w-11 border rounded-xl flex items-center justify-center transition-all bg-card active:scale-95 shrink-0 relative",
                            (selectedPriorityFilter !== 'ALL' || selectedLocationFilter !== 'ALL' || selectedAssigneeIds.length > 0 || selectedAssetIds.length > 0 || filterPeriodFrom || filterPeriodTo)
                                ? "border-primary text-primary bg-primary/10/10"
                                : "border-border text-muted-foreground hover:text-foreground"
                        )}
                        title="Filter Requests"
                    >
                        <SlidersHorizontal className="w-4 h-4" />
                        {(selectedPriorityFilter !== 'ALL' || selectedLocationFilter !== 'ALL' || selectedAssigneeIds.length > 0 || selectedAssetIds.length > 0 || filterPeriodFrom || filterPeriodTo) && (
                            <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] bg-primary text-white text-[8px] font-black rounded-full flex items-center justify-center px-0.5">
                                {[selectedPriorityFilter !== 'ALL' ? 1 : 0, selectedLocationFilter !== 'ALL' ? 1 : 0, selectedAssigneeIds.length > 0 ? 1 : 0, selectedAssetIds.length > 0 ? 1 : 0, (filterPeriodFrom || filterPeriodTo) ? 1 : 0].reduce((a, b) => a + b, 0)}
                            </span>
                        )}
                    </button>
                </div>

                {/* Scope segmented control: Open / Closed / All */}
                <div className="flex items-center justify-between gap-2">
                    <div 
                        role="tablist"
                        aria-label="Request lifecycle scope"
                        className="inline-flex items-center p-0.5 bg-muted rounded-xl border border-border text-xs font-semibold"
                    >
                        {(['OPEN', 'CLOSED', 'ALL'] as const).map(sc => (
                            <button
                                key={sc}
                                type="button"
                                role="tab"
                                aria-selected={lifecycleScope === sc}
                                onClick={() => setLifecycleScope(sc)}
                                className={cn(
                                    "px-3 py-1 rounded-lg transition-all text-xs font-bold",
                                    lifecycleScope === sc
                                        ? "bg-primary text-white shadow-sm"
                                        : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                {sc === 'OPEN' ? 'Open' : sc === 'CLOSED' ? 'Closed' : 'All'}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Sub-navigation Status Tabs + Result count */}
                <div className="flex items-center gap-2">
                    <div className="flex gap-1 overflow-x-auto no-scrollbar flex-1">
                        {(['ALL', 'TO_ACKNOWLEDGE', 'TO_ALLOCATE', 'ALLOCATED', 'UNDER_OBSERVATION', 'PARTIALLY_CLOSED', 'RESOLVED', 'CLOSED', 'CANCELLED'] as const).map(tab => (
                            <button
                                key={tab}
                                onClick={() => setActiveTab(tab)}
                                className={cn(
                                    "px-4 py-1.5 rounded-full text-xs font-bold transition-all border shrink-0 whitespace-nowrap",
                                    activeTab === tab
                                        ? "bg-primary border-primary text-white shadow-sm"
                                        : "bg-muted border-border text-muted-foreground hover:bg-card"
                                )}
                            >
                                {tab === 'ALL' ? 'All' : (REQUEST_STATUS_META[tab]?.label || tab)}
                            </button>
                        ))}
                    </div>
                    <span className="text-[11px] font-black text-muted-foreground shrink-0">
                        <span className="text-foreground">{filteredRequests.length}</span> Result{filteredRequests.length !== 1 ? 's' : ''}
                    </span>
                </div>
            </div>

            {/* Request List */}
            <div className="px-4 py-4">
                {isLoading ? (
                    <div className="flex flex-col items-center justify-center py-20 gap-3">
                        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
                        <span className="text-[12px] font-bold text-muted-foreground uppercase tracking-widest">Loading Requests...</span>
                    </div>
                ) : filteredRequests.length > 0 ? (
                    <div className="space-y-3 animate-in fade-in duration-300">

                        {filteredRequests.map(req => {
                            const reqIdShort = req.id.replace(/-/g, '').toUpperCase().slice(0, 8);
                            const requesterName = req.guestName || req.requester?.user?.name || 'Anonymous';
                            const isTransferred = Boolean(req.guestName && req.requester?.user?.name && req.guestName.toLowerCase().trim() !== req.requester.user.name.toLowerCase().trim());
                            const woStatus = req.workOrder?.status;
                            const woProgress =
                                isProgressVisibleForStage(req.status) && req.workOrder
                                    ? (req.workOrder.progress || 'Yet to Attend')
                                    : null;
                            const category = req.category || req.workOrder?.category || null;
                            const isSelected = selectedRequestIds.includes(req.id);
                            return (
                                <motion.div
                                    key={req.id}
                                    onClick={() => {
                                        if (isMultiSelectMode) {
                                            toggleRequestSelection(req.id);
                                        } else {
                                            setSelectedRequestId(req.id);
                                            setDetailSubTab('overview');
                                            setIsDetailDrawerOpen(true);
                                        }
                                    }}
                                    className={cn(
                                        "bg-card rounded-2xl border transition-all cursor-pointer overflow-hidden flex",
                                        isSelected ? "border-primary bg-primary/10/5 dark:bg-indigo-950/10 shadow-md" : "border-border shadow-[0_2px_8px_rgba(0,0,0,0.04)]",
                                        isMultiSelectMode ? "active:scale-[0.99]" : "active:scale-[0.98]"
                                    )}
                                >
                                    {/* Checkbox for selection */}
                                    {isMultiSelectMode && (
                                        <div className="pl-4 pr-1 shrink-0 flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
                                            <input
                                                type="checkbox"
                                                checked={isSelected}
                                                onChange={() => toggleRequestSelection(req.id)}
                                                className="w-5 h-5 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                                            />
                                        </div>
                                    )}

                                    <div className="flex-1 min-w-0">
                                        {/* Card top: ID + Status + WO Status */}
                                        <div className="flex items-center justify-between px-4 pt-3 pb-2 border-b border-border/50">
                                            <span className="text-[10px] font-black font-mono text-muted-foreground uppercase tracking-widest">
                                                {formatRequestCode(req)}
                                            </span>
                                            <div className="flex items-center gap-1.5">
                                                {/* Request status badge */}
                                                {visibleColumns.status && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setStatusPreviewRequest(req);
                                                        }}
                                                        className={cn(
                                                            "text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-md border shrink-0 whitespace-nowrap",
                                                            getStatusStyle(req.status)
                                                        )}
                                                    >
                                                        {REQUEST_STATUS_META[String(req.status || 'TO_ACKNOWLEDGE').toUpperCase()]?.label || req.status || 'To Acknowledge'}
                                                    </button>
                                                )}
                                                {/* WO Progress badge */}
                                                {visibleColumns.woStatus && (
                                                    <>
                                                        {woProgress ? (
                                                            <span className="text-[10px] font-bold uppercase tracking-wider text-foreground/90 shrink-0 whitespace-nowrap">
                                                                {woProgress}
                                                            </span>
                                                        ) : (
                                                            <span className="text-[10px] font-medium text-muted-foreground/60 shrink-0">
                                                                —
                                                            </span>
                                                        )}
                                                    </>
                                                )}
                                            </div>
                                        </div>

                                        {/* Card body */}
                                        <div className="px-4 py-3 flex gap-3 items-start">
                                            {/* Image placeholder / tap-to-view thumbnail */}
                                            {visibleColumns.image && (
                                                <div className="w-10 h-10 rounded-lg bg-muted border border-border flex items-center justify-center shrink-0 mt-0.5 overflow-hidden">
                                                    {req.imageUrl ? (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setViewerImage({
                                                                    url: getFileUrl(req.imageUrl),
                                                                    title: `${formatRequestCode(req)} — ${req.title || 'Request Image'}`,
                                                                    subtitle: [req.asset?.name, req.location?.name].filter(Boolean).join(' • ') || undefined,
                                                                });
                                                            }}
                                                            aria-label={`View image for ${req.title || formatRequestCode(req)}`}
                                                            className="w-full h-full block focus:outline-none focus:ring-2 focus:ring-primary/50 rounded-lg cursor-pointer active:scale-95 transition-transform"
                                                        >
                                                            <img
                                                                src={getFileUrl(req.imageUrl)}
                                                                alt={req.title || 'Request Image'}
                                                                className="w-full h-full object-cover rounded-lg"
                                                                onError={(e) => {
                                                                    (e.target as HTMLElement).style.display = 'none';
                                                                }}
                                                            />
                                                        </button>
                                                    ) : (
                                                        <svg className="w-5 h-5 text-muted-foreground/40" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                                        </svg>
                                                    )}
                                                </div>
                                            )}

                                            <div className="min-w-0 flex-1 space-y-1">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <h3 className="text-[14px] font-black leading-tight text-foreground">
                                                        {req.title || (req as any).problem}
                                                    </h3>
                                                    <ConditionBadge condition={req.condition} size="xs" />
                                                </div>
                                                {req.description && (
                                                    <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed">
                                                        {req.description}
                                                    </p>
                                                )}
                                                {visibleColumns.submittedBy && (
                                                    <div className="text-[11px] text-muted-foreground/80">
                                                        <p>Submitted by: <span className="font-semibold text-foreground/80">{requesterName}</span></p>
                                                        {isTransferred && (
                                                            <p className="text-[10px] text-indigo-600 font-medium">
                                                                Transferred to {req.requester?.user?.name}
                                                            </p>
                                                        )}
                                                    </div>
                                                )}
                                            </div>

                                            {visibleColumns.priority && req.priority && req.priority !== 'NONE' && (
                                                <PriorityBadge priority={req.priority} />
                                            )}
                                        </div>

                                        {/* Card footer: asset, date, category */}
                                        <div className="px-4 py-2.5 border-t border-border/50 bg-muted/30 flex items-center justify-between gap-2 flex-wrap">
                                            <div className="flex flex-wrap items-center gap-3 min-w-0">
                                                {/* Asset */}
                                                {visibleColumns.asset && (
                                                    <div className="flex items-center gap-1 min-w-0">
                                                        <Box className="w-3 h-3 text-muted-foreground/60 shrink-0" />
                                                        <span className="text-[11px] font-semibold text-muted-foreground truncate max-w-[120px]">
                                                            {req.asset?.name || <span className="italic opacity-50">No asset</span>}
                                                        </span>
                                                    </div>
                                                )}
                                                {/* Location */}
                                                {visibleColumns.location && (
                                                    <div className="flex items-center gap-1 min-w-0">
                                                        <MapPin className="w-3 h-3 text-muted-foreground/60 shrink-0" />
                                                        <span className="text-[11px] font-semibold text-muted-foreground truncate max-w-[120px]">
                                                            {req.location?.name || <span className="italic opacity-50">No location</span>}
                                                        </span>
                                                    </div>
                                                )}
                                                {/* Team */}
                                                {visibleColumns.team && req.workOrder?.assignedTeam?.name && (
                                                    <div className="flex items-center gap-1 min-w-0">
                                                        <Users className="w-3 h-3 text-muted-foreground/60 shrink-0" />
                                                        <span className="text-[11px] font-semibold text-muted-foreground truncate max-w-[120px]">
                                                            {req.workOrder.assignedTeam.name}
                                                        </span>
                                                    </div>
                                                )}
                                            </div>

                                            <div className="flex items-center gap-2 shrink-0">
                                                {/* Category */}
                                                {visibleColumns.category && category && (
                                                    <span className="text-[10px] font-bold text-muted-foreground/70 bg-muted border border-border px-1.5 py-0.5 rounded">
                                                        {category}
                                                    </span>
                                                )}
                                                {/* Submitted date */}
                                                {visibleColumns.submittedDate && req.createdAt && (
                                                    <span className="text-[10px] font-medium text-muted-foreground/70">
                                                        {format(new Date(req.createdAt), 'MM/dd/yy, h:mm a')}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </motion.div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center py-20 gap-3 border-2 border-dashed border-border rounded-3xl">
                        <AlertCircle className="w-8 h-8 text-muted-foreground opacity-30" />
                        <span className="text-[12px] font-black text-muted-foreground uppercase tracking-widest">No matching requests</span>
                    </div>
                )}
            </div>

            {/* Columns Customizer Drawer */}
            <AnimatePresence>
                {isColumnsOpen && (
                    <>
                        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[150]" onClick={() => setIsColumnsOpen(false)} />
                        <motion.div
                            initial={{ y: "100%" }}
                            animate={{ y: 0 }}
                            exit={{ y: "100%" }}
                            className="fixed inset-x-0 bottom-0 max-h-[85vh] bg-card dark:bg-slate-900 rounded-t-3xl shadow-2xl z-[160] overflow-hidden flex flex-col"
                        >
                            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-card dark:bg-slate-900 sticky top-0 shrink-0">
                                <div className="flex items-center gap-2">
                                    <SlidersHorizontal className="w-5 h-5 text-primary" />
                                    <span className="text-[16px] font-black text-slate-800 dark:text-slate-200 uppercase tracking-tight">Toggle Columns</span>
                                </div>
                                <button onClick={() => setIsColumnsOpen(false)} className="p-2 hover:bg-transparent dark:hover:bg-slate-800 rounded-full transition-colors">
                                    <X className="w-5 h-5 text-slate-400" />
                                </button>
                            </div>
                            <div className="p-6 overflow-y-auto space-y-4 max-h-[50vh] bg-card dark:bg-slate-900">
                                {[
                                    { id: 'image', label: 'Image' },
                                    { id: 'asset', label: 'Asset' },
                                    { id: 'status', label: 'Stage' },
                                    { id: 'woStatus', label: 'Progress' },
                                    { id: 'submittedDate', label: 'Raised On' },
                                    { id: 'category', label: 'Category' },
                                    { id: 'submittedBy', label: 'Raised By' },
                                    { id: 'priority', label: 'Priority' },
                                    { id: 'team', label: 'Team' },
                                    { id: 'location', label: 'Location' }
                                ].map((col) => (
                                    <label key={col.id} className="flex items-center justify-between p-3.5 hover:bg-transparent dark:hover:bg-slate-800 rounded-2xl cursor-pointer group transition-colors border border-slate-100 dark:border-slate-800">
                                        <span className="text-[14px] font-semibold text-foreground/90 dark:text-slate-300 group-hover:text-primary">{col.label}</span>
                                        <input
                                            type="checkbox"
                                            checked={!!(visibleColumns as any)[col.id]}
                                            onChange={() => setVisibleColumns({ ...visibleColumns, [col.id]: !(visibleColumns as any)[col.id] })}
                                            className="w-5 h-5 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                                        />
                                    </label>
                                ))}
                            </div>
                            <div className="p-5 bg-transparent dark:bg-slate-800 flex items-center justify-end border-t border-slate-100 dark:border-slate-700 shrink-0">
                                <button
                                    onClick={() => setIsColumnsOpen(false)}
                                    className="w-full py-3 bg-primary text-white font-black text-[15px] rounded-2xl shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all text-center"
                                >
                                    Done
                                </button>
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>

            {/* Bulk Action Bar */}
            <AnimatePresence>
                {isMultiSelectMode && selectedRequestIds.length > 0 && (
                    <motion.div
                        initial={{ y: 100, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: 100, opacity: 0 }}
                        className="fixed bottom-6 inset-x-4 z-50 bg-slate-900 dark:bg-background text-white p-4 rounded-3xl shadow-2xl flex items-center justify-between gap-4"
                    >
                        <div className="flex flex-col pl-2">
                            <span className="text-xs font-bold text-slate-400">Selection</span>
                            <span className="text-[15px] font-black">{selectedRequestIds.length} Selected</span>
                        </div>
                        <div className="flex gap-2">
                            <button
                                onClick={handleBulkDelete}
                                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 shadow-md active:scale-95"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete
                            </button>
                            <button
                                onClick={handleBulkReject}
                                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all"
                            >
                                Reject
                            </button>
                            <button
                                onClick={handleBulkApprove}
                                className="px-4 py-2 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-[0_4px_12px_rgba(79,70,229,0.3)]"
                            >
                                Approve
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Details Drawer */}
            <AnimatePresence>
                {isDetailDrawerOpen && selectedRequest && (
                    <div className="fixed inset-0 z-[100] flex flex-col justify-end bg-black/60 backdrop-blur-sm">
                        <motion.div
                            initial={{ y: '100%' }}
                            animate={{ y: 0 }}
                            exit={{ y: '100%' }}
                            transition={{ type: 'spring', damping: 25, stiffness: 220 }}
                            className="w-full max-h-[90vh] bg-background border-t border-border rounded-t-[28px] flex flex-col overflow-hidden shadow-2xl"
                        >
                            {/* Drawer Drag handle / Header */}
                            <div className="relative shrink-0 px-4 py-3 border-b border-border bg-card flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-black uppercase bg-muted border border-border px-2.5 py-0.5 rounded-md text-muted-foreground">
                                        {formatRequestCode(selectedRequest)}
                                    </span>
                                    <span className={cn(
                                        "text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded border shrink-0",
                                        getStatusStyle(selectedRequest.status)
                                    )}>
                                        {REQUEST_STATUS_META[normalizeStageKey(selectedRequest.status)]?.label || 'To Acknowledge'}
                                    </span>
                                </div>
                                <div className="flex items-center gap-1">
                                    {canDeleteRequests && (<button
                                        type="button"
                                        onClick={() => selectedRequest && handleDeleteSingle(selectedRequest.id, selectedRequest.title)}
                                        className="p-1.5 hover:bg-rose-500/10 rounded-full text-muted-foreground hover:text-rose-500 transition-colors"
                                        title="Delete Request"
                                    >
                                        <Trash2 className="w-5 h-5" />
                                    </button>)}
                                    <button
                                        onClick={() => setIsDetailDrawerOpen(false)}
                                        className="p-1.5 hover:bg-muted rounded-full text-muted-foreground transition-colors"
                                    >
                                        <X className="w-5 h-5" />
                                    </button>
                                </div>
                            </div>

                            {/* Inner Tab bar (Overview / Comments) */}
                            <div className="flex border-b border-border bg-card shrink-0">
                                <button
                                    onClick={() => setDetailSubTab('overview')}
                                    className={cn(
                                        "flex-1 py-3 text-xs font-bold text-center border-b-2 transition-all",
                                        detailSubTab === 'overview'
                                            ? "border-primary text-primary"
                                            : "border-transparent text-muted-foreground"
                                    )}
                                >
                                    Overview
                                </button>
                                <button
                                    onClick={() => setDetailSubTab('comments')}
                                    className={cn(
                                        "flex-1 py-3 text-xs font-bold text-center border-b-2 transition-all flex items-center justify-center gap-1.5",
                                        detailSubTab === 'comments'
                                            ? "border-primary text-primary"
                                            : "border-transparent text-muted-foreground"
                                    )}
                                >
                                    Discussion
                                    {(requestComments[selectedRequest.id] || []).length > 0 && (
                                        <span className="px-1.5 py-0.25 bg-primary text-white text-[9px] rounded-full font-black">
                                            {(requestComments[selectedRequest.id] || []).length}
                                        </span>
                                    )}
                                </button>
                            </div>

                            {/* Drawer Content Area */}
                            <div className="flex-1 overflow-y-auto p-4 space-y-5 min-h-0 custom-scrollbar">
                                {detailSubTab === 'overview' ? (
                                    <>
                                    {(normalizedStage === 'CANCELLED' || normalizedStage === 'REJECTED') && (
                                            <div className="p-3.5 bg-red-500/10 border border-red-500/20 rounded-xl space-y-1">
                                                <div className="flex items-center gap-2">
                                                    <XCircle className="w-5 h-5 text-red-500 stroke-[3px] shrink-0" />
                                                    <span className="text-xs font-bold text-red-800 dark:text-red-300">
                                                        Request Cancelled
                                                    </span>
                                                </div>
                                                <p className="text-xs text-red-700 dark:text-red-300/90 pl-7">
                                                    Reason: {selectedRequest.cancellationReason || 'No cancellation reason recorded.'}
                                                </p>
                                            </div>
                                        )}

                                        {normalizedStage === 'CLOSED' && (
                                            <div className="p-3.5 bg-emerald-500/10 border border-[#15803D]/40 rounded-xl space-y-2">
                                                <div className="flex items-center gap-2">
                                                    <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0" />
                                                    <span className="text-xs font-bold text-[#15803D]">
                                                        Request Closed (Final Close)
                                                    </span>
                                                </div>
                                                <p className="text-xs text-[#15803D]/90 dark:text-emerald-300">
                                                    A closed request is finalized and never reopened. If the fault returns on this equipment, raise a new request referencing this request number.
                                                </p>
                                            </div>
                                        )}

                                        {(selectedRequest.relatedRequestNumber || selectedRequest.relatedRequest) && (
                                            <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl space-y-1">
                                                <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300 flex items-center gap-1">
                                                    <Link2 className="w-3.5 h-3.5" />
                                                    <span>Repeat Fault — Related Request</span>
                                                </span>
                                                <p className="text-xs font-bold text-foreground">
                                                    {selectedRequest.relatedRequestNumber || selectedRequest.relatedRequest?.requestNumber}
                                                    {selectedRequest.relatedRequest?.title ? ` — ${selectedRequest.relatedRequest.title}` : ''}
                                                    {selectedRequest.relatedRequest?.status ? ` (${selectedRequest.relatedRequest.status})` : ''}
                                                </p>
                                            </div>
                                        )}

                                        {Array.isArray(selectedRequest.repeatingRequests) && selectedRequest.repeatingRequests.length > 0 && (
                                            <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl space-y-1.5">
                                                <span className="text-[10px] font-black uppercase tracking-wider text-rose-700 dark:text-rose-300 flex items-center gap-1">
                                                    <RotateCcw className="w-3 h-3" />
                                                    <span>Subsequent Repeat Failures ({selectedRequest.repeatingRequests.length})</span>
                                                </span>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {selectedRequest.repeatingRequests.map((rep: any) => (
                                                        <span key={rep.id} className="px-2 py-0.5 bg-card border border-rose-300 rounded text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                                                            {rep.requestNumber || rep.id} ({rep.status})
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {normalizedStage === 'TO_ALLOCATE' && (
                                            <div className="p-3.5 bg-sky-500/10 border border-sky-500/20 rounded-xl flex items-center gap-2.5">
                                                <Check className="w-5 h-5 text-sky-500 stroke-[3px] shrink-0" />
                                                <span className="text-xs font-bold text-sky-800 dark:text-sky-300">
                                                    Stage: To Allocate — Receipt confirmed. Ready for allocation.
                                                </span>
                                            </div>
                                        )}

                                        {normalizedStage === 'UNDER_OBSERVATION' && (
                                            <div className="p-3.5 bg-purple-500/10 border border-purple-500/20 rounded-xl flex items-center justify-between gap-2.5">
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <div className="w-2.5 h-2.5 rounded-full bg-purple-600 animate-pulse shrink-0" />
                                                    <div className="space-y-0.5 min-w-0">
                                                        <span className="text-xs font-bold text-purple-900 dark:text-purple-200 block truncate">
                                                            Stage: Under Observation — Repaired and running
                                                        </span>
                                                        <span className="text-[11px] font-semibold text-purple-700/90 dark:text-purple-300/90 block">
                                                            Watched by team; Admin moves to Resolved by hand when ready.
                                                        </span>
                                                    </div>
                                                </div>
                                                {isOwnerOrAdmin && transitionStage && (
                                                    <button
                                                        type="button"
                                                        onClick={() => selectedRequestId && transitionStage.mutate({ id: selectedRequestId, stage: 'RESOLVED' })}
                                                        disabled={transitionStage.isPending}
                                                        className="px-3 py-1.5 bg-[#22C55E] hover:bg-[#16A34A] text-white text-[11px] font-black uppercase tracking-wider rounded-lg transition-all shrink-0 active:scale-95 disabled:opacity-50"
                                                    >
                                                        Resolve
                                                    </button>
                                                )}
                                            </div>
                                        )}

                                        {selectedRequest.workOrder?.id && normalizedStage !== 'CANCELLED' && normalizedStage !== 'REJECTED' && (
                                            <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-center justify-between gap-2.5">
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <Check className="w-5 h-5 text-emerald-500 stroke-[3px] shrink-0" />
                                                    <div className="space-y-0.5 min-w-0">
                                                        <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 block truncate">
                                                            Stage: {REQUEST_STATUS_META[normalizedStage]?.label || selectedRequest.status} — Work Order <span className="underline">#{selectedRequest.workOrder?.id?.split('-')[0].toUpperCase()}</span>
                                                        </span>
                                                        <span className="text-[11px] font-semibold text-emerald-700/90 dark:text-emerald-300/90 block">
                                                            Progress: {isProgressVisibleForStage(normalizedStage) ? (selectedRequest.workOrder.progress || 'Yet to Attend') : '—'}
                                                        </span>
                                                    </div>
                                                </div>
                                                {(isOwnerOrAdmin || isTechnicianRole) && isProgressVisibleForStage(normalizedStage) && updateWorkOrderProgress && (
                                                    <select
                                                        aria-label="Request Work Order Progress"
                                                        value={selectedRequest.workOrder.progress || 'Yet to Attend'}
                                                        disabled={updateWorkOrderProgress.isPending}
                                                        onChange={(e) => {
                                                            updateWorkOrderProgress.mutate({
                                                                workOrderId: selectedRequest.workOrder.id,
                                                                progress: e.target.value,
                                                            });
                                                        }}
                                                        className={cn(
                                                            "px-2.5 py-1 rounded-lg border text-xs font-bold focus:outline-none focus:ring-2 focus:ring-primary/30 cursor-pointer shrink-0",
                                                            getProgressBadgeClass(selectedRequest.workOrder.progress || 'Yet to Attend')
                                                        )}
                                                    >
                                                        {progressOptions
                                                            .filter((o) => o.isActive !== false || o.label === (selectedRequest.workOrder.progress || 'Yet to Attend'))
                                                            .map((opt) => (
                                                                <option key={opt.id || opt.label} value={opt.label}>
                                                                    {opt.label}{opt.isActive === false ? ' (Deactivated)' : ''}
                                                                </option>
                                                            ))}
                                                    </select>
                                                )}
                                            </div>
                                        )}

                                        {/* Basic Fields */}
                                        <div className="space-y-4">
                                            {fieldSettings.title?.approve !== 'Hidden' && (
                                                <div className="space-y-1">
                                                    <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                                        Problem {fieldSettings.title?.approve === 'Required' && <span className="text-rose-500">*</span>}
                                                    </label>
                                                    <input
                                                        value={detailTitle}
                                                        onChange={(e) => setDetailTitle(e.target.value)}
                                                        placeholder="One line, e.g. Hydraulic oil leaking near injection unit"
                                                        disabled={isReadOnly}
                                                        className="w-full h-11 bg-card border border-border rounded-xl px-3 text-sm focus:outline-none focus:border-primary transition-all font-semibold disabled:opacity-75 disabled:bg-muted"
                                                    />
                                                </div>
                                            )}

                                            {fieldSettings.description?.approve !== 'Hidden' && (
                                                <div className="space-y-1">
                                                    <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                                        Details of the Problem {fieldSettings.description?.approve === 'Required' && <span className="text-rose-500">*</span>}
                                                    </label>
                                                    <textarea
                                                        value={detailDescription}
                                                        onChange={(e) => setDetailDescription(e.target.value)}
                                                        placeholder="When did it start? What did you notice? Anything already tried?"
                                                        disabled={isReadOnly}
                                                        rows={3}
                                                        className="w-full bg-card border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-primary transition-all font-medium disabled:opacity-75 disabled:bg-muted resize-none"
                                                    />
                                                </div>
                                            )}

                                            {fieldSettings.priority?.approve !== 'Hidden' && (
                                                <div className="space-y-1">
                                                    <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                                        Priority {fieldSettings.priority?.approve === 'Required' && <span className="text-rose-500">*</span>}
                                                    </label>
                                                    <select
                                                        value={detailPriority}
                                                        onChange={(e) => setDetailPriority(e.target.value)}
                                                        disabled={isReadOnly}
                                                        className="w-full h-11 bg-card border border-border rounded-xl px-3 text-sm focus:outline-none focus:border-primary transition-all font-semibold disabled:opacity-75 disabled:bg-muted"
                                                    >
                                                        <option value="HIGH">High</option>
                                                        <option value="MEDIUM">Medium</option>
                                                        <option value="LOW">Low</option>
                                                    </select>
                                                </div>
                                            )}

                                            <div className="space-y-1.5">
                                                <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                                    Condition
                                                </label>
                                                <ConditionSelect
                                                    value={detailCondition}
                                                    onChange={(val) => {
                                                        setDetailCondition(val);
                                                        const preFill = getPriorityPreFillFromCondition(val);
                                                        if (preFill) {
                                                            setDetailPriority(preFill);
                                                        }
                                                    }}
                                                    disabled={isReadOnly}
                                                    placeholder="Not specified"
                                                />
                                                {/* Admin Condition Correction Remark Input */}
                                                {isOwnerOrAdmin && detailCondition !== (selectedRequest?.condition || '') && (
                                                    <div className="space-y-1 p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 animate-in fade-in duration-150">
                                                        <label className="text-[11px] font-bold text-amber-900 dark:text-amber-300 block">
                                                            Remark for Condition Correction *
                                                        </label>
                                                        <textarea
                                                            value={detailConditionRemark}
                                                            onChange={(e) => setDetailConditionRemark(e.target.value)}
                                                            placeholder="Explain why condition is corrected..."
                                                            rows={2}
                                                            disabled={isReadOnly}
                                                            className="w-full text-xs rounded-lg border border-amber-300 dark:border-amber-700 bg-card p-2 text-foreground focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                                                        />
                                                    </div>
                                                )}
                                                {/* Prior Saved Remark Banner */}
                                                {selectedRequest?.conditionRemark && detailCondition === (selectedRequest?.condition || '') && (
                                                    <div className="p-2.5 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl text-xs space-y-0.5">
                                                        <div className="flex items-center justify-between text-[11px] font-bold text-amber-900 dark:text-amber-300">
                                                            <span>Admin Correction Remark:</span>
                                                            {selectedRequest.conditionCorrectedAt && (
                                                                <span className="text-[10px] font-normal text-amber-700 dark:text-amber-400">
                                                                    {new Date(selectedRequest.conditionCorrectedAt).toLocaleDateString()}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="text-amber-800 dark:text-amber-200 text-[11px] italic">
                                                            "{selectedRequest.conditionRemark}"
                                                        </p>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                        {/* Image Upload */}
                                        {fieldSettings.images?.approve !== 'Hidden' && (
                                            <div className="space-y-1">
                                                <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                                    Image {fieldSettings.images?.approve === 'Required' && <span className="text-rose-500">*</span>}
                                                </label>
                                                {detailImageUrl ? (
                                                    <div className="relative border border-border rounded-xl overflow-hidden bg-card group">
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setViewerImage({
                                                                    url: getFileUrl(detailImageUrl),
                                                                    title: `${formatRequestCode(selectedRequest)} — ${detailTitle || 'Request Image'}`,
                                                                    subtitle: [selectedRequest?.asset?.name, selectedRequest?.location?.name].filter(Boolean).join(' • ') || undefined,
                                                                });
                                                            }}
                                                            className="block w-full text-left cursor-pointer"
                                                        >
                                                            <img
                                                                src={getFileUrl(detailImageUrl)}
                                                                alt="Request Attachment"
                                                                className="w-full max-h-48 object-cover hover:opacity-95 transition-opacity"
                                                            />
                                                        </button>
                                                        <div className="p-2.5 bg-muted/40 border-t border-border flex items-center justify-between">
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setViewerImage({
                                                                        url: getFileUrl(detailImageUrl),
                                                                        title: `${formatRequestCode(selectedRequest)} — ${detailTitle || 'Request Image'}`,
                                                                        subtitle: [selectedRequest?.asset?.name, selectedRequest?.location?.name].filter(Boolean).join(' • ') || undefined,
                                                                    });
                                                                }}
                                                                className="text-[11px] text-primary hover:underline font-bold flex items-center gap-1"
                                                            >
                                                                View Full Size
                                                            </button>
                                                            {!isReadOnly && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setDetailImageUrl('')}
                                                                    className="text-[11px] text-rose-500 hover:underline font-bold"
                                                                >
                                                                    Remove
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <label className={cn(
                                                        "flex flex-col items-center justify-center w-full h-24 border-2 border-dashed border-border rounded-xl cursor-pointer transition-all",
                                                        isReadOnly ? "opacity-50 cursor-not-allowed" : "hover:border-primary/80 hover:bg-primary/10/5 active:scale-98"
                                                    )}>
                                                        <input
                                                            type="file"
                                                            accept="image/*"
                                                            disabled={isReadOnly || uploadingImage}
                                                            className="hidden"
                                                            onChange={async (e) => {
                                                                const file = e.target.files?.[0];
                                                                if (!file || !selectedRequestId) return;
                                                                setUploadingImage(true);
                                                                try {
                                                                    const formData = new FormData();
                                                                    formData.append('file', file);
                                                                    const res = await api.patch(`/requests/${selectedRequestId}`, { imageFile: file });
                                                                    setDetailImageUrl(res.data?.imageUrl || URL.createObjectURL(file));
                                                                    toast.success('Image uploaded');
                                                                } catch {
                                                                    // Fallback: show preview locally
                                                                    setDetailImageUrl(URL.createObjectURL(file));
                                                                } finally {
                                                                    setUploadingImage(false);
                                                                }
                                                            }}
                                                        />
                                                        {uploadingImage ? (
                                                            <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                                                        ) : (
                                                            <>
                                                                <Paperclip className="w-5 h-5 text-muted-foreground/50 mb-1" />
                                                                <span className="text-[11px] font-bold text-muted-foreground">Upload Image</span>
                                                                <span className="text-[9px] text-muted-foreground/50">or drop image here</span>
                                                            </>
                                                        )}
                                                    </label>
                                                )}
                                            </div>
                                        )}

                                        {/* File Attachment */}
                                        {fieldSettings.files?.approve !== 'Hidden' && (
                                            <div className="space-y-1">
                                                <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                                    Files {fieldSettings.files?.approve === 'Required' && <span className="text-rose-500">*</span>}
                                                </label>
                                                <input
                                                    type="file"
                                                    disabled={isReadOnly}
                                                    className="w-full h-11 bg-card border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-primary transition-all font-semibold"
                                                    onChange={(e) => {
                                                        const file = e.target.files?.[0];
                                                        if (file) toast.success(`Attached: ${file.name}`);
                                                    }}
                                                />
                                            </div>
                                        )}

                                        {/* Select Options (Location, Asset, Category, Dates) */}
                                        <div className="space-y-4 border-t border-border/40 pt-4">
                                            {fieldSettings.start?.approve !== 'Hidden' && (
                                                <div className="space-y-1">
                                                    <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                                        Start Date {fieldSettings.start?.approve === 'Required' && <span className="text-rose-500">*</span>}
                                                    </label>
                                                    <div className="grid grid-cols-2 gap-2">
                                                        <input
                                                            type="date"
                                                            value={detailStartDate}
                                                            onChange={(e) => setDetailStartDate(e.target.value)}
                                                            disabled={isReadOnly}
                                                            className="w-full h-11 bg-card border border-border rounded-xl px-3 text-xs focus:outline-none focus:border-primary transition-all font-semibold disabled:opacity-75 disabled:bg-muted"
                                                        />
                                                        <input
                                                            type="time"
                                                            value={detailStartTime}
                                                            onChange={(e) => setDetailStartTime(e.target.value)}
                                                            disabled={isReadOnly}
                                                            className="w-full h-11 bg-card border border-border rounded-xl px-3 text-xs focus:outline-none focus:border-primary transition-all font-semibold disabled:opacity-75 disabled:bg-muted"
                                                        />
                                                    </div>
                                                </div>
                                            )}

                                            {fieldSettings.dueDate?.approve !== 'Hidden' && (
                                                <div className="space-y-1">
                                                    <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                                        Due Date {fieldSettings.dueDate?.approve === 'Required' && <span className="text-rose-500">*</span>}
                                                    </label>
                                                    <div className="grid grid-cols-2 gap-2">
                                                        <input
                                                            type="date"
                                                            value={detailDueDate}
                                                            onChange={(e) => setDetailDueDate(e.target.value)}
                                                            disabled={isReadOnly}
                                                            className="w-full h-11 bg-card border border-border rounded-xl px-3 text-xs focus:outline-none focus:border-primary transition-all font-semibold disabled:opacity-75 disabled:bg-muted"
                                                        />
                                                        <input
                                                            type="time"
                                                            value={detailDueTime}
                                                            onChange={(e) => setDetailDueTime(e.target.value)}
                                                            disabled={isReadOnly}
                                                            className="w-full h-11 bg-card border border-border rounded-xl px-3 text-xs focus:outline-none focus:border-primary transition-all font-semibold disabled:opacity-75 disabled:bg-muted"
                                                        />
                                                    </div>
                                                </div>
                                            )}

                                            {fieldSettings.category?.approve !== 'Hidden' && (
                                                <div className="space-y-1">
                                                    <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                                        Category {fieldSettings.category?.approve === 'Required' && <span className="text-rose-500">*</span>}
                                                    </label>
                                                    <select
                                                        value={detailCategory}
                                                        onChange={(e) => setDetailCategory(e.target.value)}
                                                        disabled={isReadOnly}
                                                        className="w-full h-11 bg-card border border-border rounded-xl px-3 text-sm focus:outline-none focus:border-primary transition-all font-semibold disabled:opacity-75 disabled:bg-muted"
                                                    >
                                                        <option value="">Select Category...</option>
                                                        {(categories || []).map((cat: any) => (
                                                            <option key={cat.id || cat.name} value={cat.name || cat.id}>{cat.name}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                            )}

                                            {fieldSettings.location?.approve !== 'Hidden' && (
                                                <div className="space-y-1">
                                                    <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                                        Location {fieldSettings.location?.approve === 'Required' && <span className="text-rose-500">*</span>}
                                                    </label>
                                                    <select
                                                        value={detailLocationId}
                                                        onChange={(e) => setDetailLocationId(e.target.value)}
                                                        disabled={isReadOnly}
                                                        className="w-full h-11 bg-card border border-border rounded-xl px-3 text-sm focus:outline-none focus:border-primary transition-all font-semibold disabled:opacity-75 disabled:bg-muted"
                                                    >
                                                        <option value="">Select Location...</option>
                                                        {(locations || []).map(loc => (
                                                            <option key={loc.id} value={loc.id}>{loc.name}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                            )}

                                            {fieldSettings.asset?.approve !== 'Hidden' && (
                                                <div className="space-y-1">
                                                    <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                                        Asset {fieldSettings.asset?.approve === 'Required' && <span className="text-rose-500">*</span>}
                                                    </label>
                                                    <select
                                                        value={detailAssetId}
                                                        onChange={(e) => setDetailAssetId(e.target.value)}
                                                        disabled={isReadOnly}
                                                        className="w-full h-11 bg-card border border-border rounded-xl px-3 text-sm focus:outline-none focus:border-primary transition-all font-semibold disabled:opacity-75 disabled:bg-muted"
                                                    >
                                                        <option value="">Select Asset...</option>
                                                        {(assets || []).map(asset => (
                                                            <option key={asset.id} value={asset.id}>{asset.name}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                            )}
                                        </div>

                                        {/* Approval Options Section (Only when status is PENDING) */}
                                        {!isReadOnly && (
                                            <div className="bg-card border border-border rounded-2xl p-4 space-y-4 mt-6">
                                                <h4 className="text-xs font-black uppercase tracking-wider text-primary/80 border-b border-border pb-2">
                                                    Dispatch & Approval Configuration
                                                </h4>

                                                {fieldSettings.worker?.approve !== 'Hidden' && (
                                                    <div className="space-y-1">
                                                        <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                                            Assign Worker (Primary) {fieldSettings.worker?.approve === 'Required' && <span className="text-rose-500">*</span>}
                                                        </label>
                                                        <select
                                                            value={detailPrimaryWorkerId}
                                                            onChange={(e) => setDetailPrimaryWorkerId(e.target.value)}
                                                            className="w-full h-11 bg-background border border-border rounded-xl px-3 text-sm focus:outline-none focus:border-primary transition-all font-semibold"
                                                        >
                                                            <option value="">Select Worker...</option>
                                                            {(users || []).map(u => (
                                                                <option key={u.userOrgId || u.id} value={u.userOrgId || u.id}>{u.name} — {u.roleName}</option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                )}

                                                {fieldSettings.team?.approve !== 'Hidden' && (
                                                    <div className="space-y-1">
                                                        <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                                            Assign Team {fieldSettings.team?.approve === 'Required' && <span className="text-rose-500">*</span>}
                                                        </label>
                                                        <select
                                                            value={detailTeamId}
                                                            onChange={(e) => setDetailTeamId(e.target.value)}
                                                            className="w-full h-11 bg-background border border-border rounded-xl px-3 text-sm focus:outline-none focus:border-primary transition-all font-semibold"
                                                        >
                                                            <option value="">Select Team...</option>
                                                            {(teams || []).map(t => (
                                                                <option key={t.id} value={t.id}>{t.name}</option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                )}

                                                {fieldSettings.checklists?.approve !== 'Hidden' && (
                                                    <div className="space-y-1">
                                                        <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                                            Checklist {fieldSettings.checklists?.approve === 'Required' && <span className="text-rose-500">*</span>}
                                                        </label>
                                                        <select
                                                            value={detailChecklistId}
                                                            onChange={(e) => setDetailChecklistId(e.target.value)}
                                                            className="w-full h-11 bg-background border border-border rounded-xl px-3 text-sm focus:outline-none focus:border-primary transition-all font-semibold"
                                                        >
                                                            <option value="">Select Checklist...</option>
                                                            {(checklists || []).map(chk => (
                                                                <option key={chk.id} value={chk.id}>{chk.title}</option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                )}

                                                {fieldSettings.duration?.approve !== 'Hidden' && (
                                                    <div className="space-y-1">
                                                        <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                                            Est. Duration (Hours) {fieldSettings.duration?.approve === 'Required' && <span className="text-rose-500">*</span>}
                                                        </label>
                                                        <input
                                                            value={detailEstimatedDuration}
                                                            onChange={(e) => setDetailEstimatedDuration(e.target.value)}
                                                            placeholder="e.g. 2.5"
                                                            className="w-full h-11 bg-background border border-border rounded-xl px-3 text-sm focus:outline-none focus:border-primary transition-all font-semibold"
                                                        />
                                                    </div>
                                                )}

                                                {fieldSettings.signature?.approve !== 'Hidden' && (
                                                    <div className="flex items-center gap-3 py-1">
                                                        <input
                                                            type="checkbox"
                                                            id="mobDetailSig"
                                                            checked={detailSignatureRequired}
                                                            onChange={(e) => setDetailSignatureRequired(e.target.checked)}
                                                            className="w-4 h-4 rounded border-border text-primary focus:ring-primary cursor-pointer"
                                                        />
                                                        <label htmlFor="mobDetailSig" className="text-xs font-bold text-foreground cursor-pointer select-none">
                                                            Signature Required upon Completion {fieldSettings.signature?.approve === 'Required' && <span className="text-rose-500 ml-0.5">*</span>}
                                                        </label>
                                                    </div>
                                                )}

                                                {selectedRequest?.documentUrl && (
                                                    <div className="p-3 bg-muted/40 border border-border rounded-xl flex items-center justify-between gap-3 mt-2">
                                                        <div className="flex items-center gap-3 overflow-hidden min-w-0 pr-2">
                                                            <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0 text-primary">
                                                                <FileText className="w-5 h-5" />
                                                            </div>
                                                            <div className="min-w-0">
                                                                <p className="text-xs font-bold text-foreground truncate" title={selectedRequest.documentUrl.split('/').pop()}>
                                                                    {selectedRequest.documentUrl.split('/').pop()?.replace(/^\d+-\d+-?/, '') || 'Attached Document'}
                                                                </p>
                                                                <p className="text-[10px] text-muted-foreground font-semibold">Document Attachment</p>
                                                            </div>
                                                        </div>
                                                        <a
                                                            href={getFileUrl(selectedRequest.documentUrl)}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            download
                                                            className="flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary text-xs font-bold rounded-lg transition-colors flex-shrink-0"
                                                        >
                                                            <Download className="w-3.5 h-3.5" />
                                                            Download
                                                        </a>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </>
                                ) : (
                                    /* Comments Discussion List */
                                    <div className="flex flex-col h-[50vh] min-h-[300px]">
                                        <div className="flex-1 overflow-y-auto space-y-4 pr-1 pb-4 custom-scrollbar">
                                            {(!requestComments[selectedRequest.id] || requestComments[selectedRequest.id].length === 0) ? (
                                                <div className="h-full flex flex-col items-center justify-center text-center p-6 gap-2">
                                                    <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
                                                        <MessageSquare className="w-5 h-5 text-muted-foreground" />
                                                    </div>
                                                    <p className="text-xs font-bold text-muted-foreground">No updates yet</p>
                                                    <p className="text-[10px] text-muted-foreground/60 max-w-[200px]">
                                                        Post a message to append information to this request thread.
                                                    </p>
                                                </div>
                                            ) : (
                                                (requestComments[selectedRequest?.id || ''] || []).map(comment => (
                                                    <div key={comment.id} className="bg-card border border-border rounded-2xl p-3 shadow-sm space-y-2 animate-in fade-in slide-in-from-bottom duration-300">
                                                        <div className="flex items-center justify-between">
                                                            <div className="flex items-center gap-2">
                                                                <div className="w-6 h-6 rounded-full bg-primary/10 dark:bg-indigo-950 border border-primary/10 dark:border-indigo-900 flex items-center justify-center text-[10px] font-bold text-primary/90 dark:text-indigo-300 uppercase shrink-0">
                                                                    {getInitials(comment.sender)}
                                                                </div>
                                                                <span className="text-[11px] font-bold text-foreground lowercase">{comment.sender}</span>
                                                            </div>
                                                            <span className="text-[9px] text-muted-foreground font-bold">
                                                                {new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(comment.timestamp))}
                                                            </span>
                                                        </div>
                                                        <p className="bg-muted/40 border border-border/30 rounded-xl px-3 py-2 text-xs text-foreground font-semibold whitespace-pre-wrap">
                                                            {comment.text}
                                                        </p>
                                                    </div>
                                                ))
                                            )}
                                        </div>

                                        {/* Comment Input */}
                                        <div className="border-t border-border pt-3 flex gap-2 shrink-0 bg-background">
                                            <input
                                                value={chatMessage}
                                                onChange={(e) => setChatMessage(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') handleSendComment();
                                                }}
                                                placeholder="Write a note..."
                                                className="flex-1 h-11 bg-card border border-border rounded-xl px-3 text-xs focus:outline-none focus:border-primary transition-all font-semibold"
                                            />
                                            <button
                                                onClick={handleSendComment}
                                                disabled={!chatMessage.trim()}
                                                className="w-11 h-11 bg-primary hover:bg-primary/90 text-white rounded-xl flex items-center justify-center transition-all disabled:opacity-50"
                                            >
                                                <Send className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Action Buttons Footer (Overview only) */}
                            {detailSubTab === 'overview' && !isFinalizedStage && (
                                <div className="p-4 border-t border-border bg-card flex flex-col gap-2 shrink-0">
                                    {isDissatisfied ? (
                                        <div className="space-y-2 bg-amber-500/10 border border-amber-500/30 p-3 rounded-xl">
                                            <input
                                                type="text"
                                                value={dissatisfiedReasonInput}
                                                onChange={(e) => setDissatisfiedReasonInput(e.target.value)}
                                                placeholder="Describe what is unsatisfactory (mandatory remark)..."
                                                className="w-full h-10 bg-background border border-border rounded-xl px-3 text-xs font-semibold focus:outline-none focus:border-amber-500"
                                            />
                                            <div className="flex gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setIsDissatisfied(false);
                                                        setDissatisfiedReasonInput('');
                                                    }}
                                                    className="flex-1 py-2.5 bg-muted border border-border text-foreground text-xs font-black uppercase tracking-wider rounded-xl"
                                                >
                                                    Back
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (selectedRequestId && dissatisfiedReasonInput.trim() && transitionStage) {
                                                            transitionStage.mutate({
                                                                id: selectedRequestId,
                                                                stage: 'ALLOCATED',
                                                                reason: dissatisfiedReasonInput.trim()
                                                            }, {
                                                                onSuccess: () => {
                                                                    setIsDissatisfied(false);
                                                                    setDissatisfiedReasonInput('');
                                                                }
                                                            });
                                                        }
                                                    }}
                                                    disabled={!dissatisfiedReasonInput.trim() || transitionStage?.isPending}
                                                    className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-wider rounded-xl disabled:opacity-50"
                                                >
                                                    {transitionStage?.isPending ? 'Submitting...' : 'Return to Allocated'}
                                                </button>
                                            </div>
                                        </div>
                                    ) : isCancelling ? (
                                        <div className="space-y-2 bg-rose-500/10 border border-rose-500/20 p-3 rounded-xl">
                                            <input
                                                type="text"
                                                value={cancelReasonInput}
                                                onChange={(e) => setCancelReasonInput(e.target.value)}
                                                placeholder="Enter cancellation reason (required)..."
                                                className="w-full h-10 bg-background border border-border rounded-xl px-3 text-xs font-semibold focus:outline-none focus:border-primary"
                                            />
                                            <div className="flex gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setIsCancelling(false);
                                                        setCancelReasonInput('');
                                                    }}
                                                    className="flex-1 py-2.5 bg-muted border border-border text-foreground text-xs font-black uppercase tracking-wider rounded-xl"
                                                >
                                                    Back
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (selectedRequestId && cancelReasonInput.trim() && transitionStage) {
                                                            transitionStage.mutate({
                                                                id: selectedRequestId,
                                                                stage: 'CANCELLED',
                                                                reason: cancelReasonInput.trim()
                                                            }, {
                                                                onSuccess: () => setIsDetailDrawerOpen(false)
                                                            });
                                                        }
                                                    }}
                                                    disabled={!cancelReasonInput.trim() || transitionStage?.isPending}
                                                    className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-black uppercase tracking-wider rounded-xl disabled:opacity-50"
                                                >
                                                    {transitionStage?.isPending ? 'Cancelling...' : 'Confirm Cancel'}
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <>
                                            {/* Requester Accept -> Closed (final close) */}
                                            {canAcceptSelectedRequest && normalizedStage === 'RESOLVED' && transitionStage && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (selectedRequestId) {
                                                            transitionStage.mutate({ id: selectedRequestId, stage: 'CLOSED' }, {
                                                                onSuccess: () => setIsDetailDrawerOpen(false)
                                                            });
                                                        }
                                                    }}
                                                    disabled={transitionStage?.isPending}
                                                    className="w-full py-3 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-md active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50"
                                                >
                                                    <CheckCircle2 className="w-4 h-4" />
                                                    {transitionStage?.isPending ? 'Closing...' : 'Accept & Close'}
                                                </button>
                                            )}

                                            {/* Requester Not Satisfied -> back to Allocated */}
                                            {canAcceptSelectedRequest && normalizedStage === 'RESOLVED' && transitionStage && (
                                                <button
                                                    type="button"
                                                    onClick={() => setIsDissatisfied(true)}
                                                    disabled={transitionStage?.isPending}
                                                    className="w-full py-2.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 border border-rose-500/30 text-xs font-black uppercase tracking-wider rounded-xl transition-all active:scale-95 disabled:opacity-50"
                                                >
                                                    Not Satisfied
                                                </button>
                                            )}

                                            {/* Non-requester notice when request is Resolved */}
                                            {!canAcceptSelectedRequest && normalizedStage === 'RESOLVED' && (
                                                <div className="w-full flex items-center justify-center gap-2 p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-xl text-emerald-800 dark:text-emerald-300 text-xs font-black uppercase tracking-wider text-center">
                                                    <Clock className="w-4 h-4 shrink-0" />
                                                    <span>Resolved — Awaiting Requester Acceptance (or 7-day auto-close)</span>
                                                </div>
                                            )}

                                            {/* Admin Quick Action: Mark as Resolved */}
                                            {isOwnerOrAdmin && ['ALLOCATED', 'UNDER_OBSERVATION', 'PARTIALLY_CLOSED'].includes(normalizedStage) && transitionStage && (
                                                <button
                                                    type="button"
                                                    onClick={() => selectedRequestId && transitionStage.mutate({ id: selectedRequestId, stage: 'RESOLVED' })}
                                                    disabled={transitionStage?.isPending}
                                                    className="w-full py-2.5 bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-md active:scale-95 disabled:opacity-50"
                                                >
                                                    Mark as Resolved
                                                </button>
                                            )}

                                            {/* Admin Return to Allocated if problem recurs during observation */}
                                            {isOwnerOrAdmin && normalizedStage === 'UNDER_OBSERVATION' && transitionStage && (
                                                <button
                                                    type="button"
                                                    onClick={() => selectedRequestId && transitionStage.mutate({ id: selectedRequestId, stage: 'ALLOCATED' })}
                                                    disabled={transitionStage?.isPending}
                                                    className="w-full py-2.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 border border-amber-500/30 text-xs font-black uppercase tracking-wider rounded-xl transition-all active:scale-95 disabled:opacity-50"
                                                >
                                                    Return to Allocated
                                                </button>
                                            )}

                                            <div className="flex gap-2">
                                                {isOwnerOrAdmin && canDeleteRequests && (
                                                    <button
                                                        type="button"
                                                        onClick={() => selectedRequest && handleDeleteSingle(selectedRequest.id, selectedRequest.title)}
                                                        className="px-3.5 py-2.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/30 text-xs font-black uppercase tracking-wider rounded-xl transition-all flex items-center justify-center gap-1.5 active:scale-95"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                        Delete
                                                    </button>
                                                )}
                                                {(isOwnerOrAdmin || (!isTechnicianRole && (!isDeptLead || isMobileRequesterOfRequest))) && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsCancelling(true)}
                                                        className="flex-1 py-2.5 bg-slate-600 hover:bg-slate-700 text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-md active:scale-95"
                                                    >
                                                        Cancel Request
                                                    </button>
                                                )}
                                                {isOwnerOrAdmin && ['TO_ACKNOWLEDGE', 'TO_ALLOCATE', 'PENDING'].includes(normalizedStage) && (
                                                    <button
                                                        type="button"
                                                        onClick={handleSaveRequestOnly}
                                                        disabled={updateRequest.isPending || !detailTitle.trim()}
                                                        className="flex-1 py-2.5 bg-muted border border-border text-foreground hover:bg-card text-xs font-black uppercase tracking-wider rounded-xl transition-all active:scale-95 disabled:opacity-50"
                                                    >
                                                        Save Details
                                                    </button>
                                                )}
                                            </div>

                                            {isOwnerOrAdmin && ['TO_ACKNOWLEDGE', 'PENDING'].includes(normalizedStage) && acknowledgeRequest && (
                                                <button
                                                    type="button"
                                                    onClick={() => selectedRequestId && acknowledgeRequest.mutate(selectedRequestId)}
                                                    disabled={acknowledgeRequest.isPending}
                                                    className="w-full py-2.5 bg-sky-600 hover:bg-sky-700 text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-sm active:scale-95 disabled:opacity-50"
                                                >
                                                    {acknowledgeRequest.isPending ? 'Acknowledging...' : 'Acknowledge'}
                                                </button>
                                            )}

                                            {isOwnerOrAdmin && ['TO_ACKNOWLEDGE', 'TO_ALLOCATE', 'PENDING'].includes(normalizedStage) && (
                                                <button
                                                    type="button"
                                                    onClick={handleApproveRequest}
                                                    disabled={approveRequest.isPending || !detailTitle.trim()}
                                                    className="w-full py-3 bg-primary hover:bg-primary/90 text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-md hover:shadow-primary/20 active:scale-95 disabled:opacity-50"
                                                >
                                                    {approveRequest.isPending ? 'Allocating...' : 'Allocate & Dispatch'}
                                                </button>
                                            )}

                                            {/* Admin Stage Dropdown Selector */}
                                            {isOwnerOrAdmin && transitionStage && (
                                                <div className="w-full space-y-1.5 pt-1">
                                                    <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block">
                                                        Change Stage Status
                                                    </label>
                                                    <StageSelect
                                                        variant="form-field"
                                                        value={selectedRequest?.status}
                                                        allowClosedOption={canAcceptSelectedRequest}
                                                        onChange={(newStage) => {
                                                            if (selectedRequestId) {
                                                                transitionStage.mutate({ id: selectedRequestId, stage: newStage });
                                                            }
                                                        }}
                                                        disabled={transitionStage.isPending}
                                                    />
                                                </div>
                                            )}

                                            {/* Technician / Admin Quick Action */}
                                            {(isTechnicianRole || isOwnerOrAdmin) && ['ALLOCATED', 'APPROVED', 'PARTIALLY_CLOSED'].includes(normalizedStage) && transitionStage && (
                                                <button
                                                    type="button"
                                                    onClick={() => selectedRequestId && transitionStage.mutate({ id: selectedRequestId, stage: 'UNDER_OBSERVATION' })}
                                                    disabled={transitionStage.isPending}
                                                    className="w-full py-3 bg-purple-600 hover:bg-purple-700 text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all active:scale-95 disabled:opacity-50"
                                                >
                                                    Mark Under Observation
                                                </button>
                                            )}
                                        </>
                                    )}
                                </div>
                            )}

                            {detailSubTab === 'overview' && normalizedStage === 'CLOSED' && (
                                <div className="p-4 border-t border-border bg-card flex flex-col gap-2 shrink-0">
                                    <div className="p-3 bg-emerald-500/10 border border-[#15803D]/40 rounded-xl space-y-1">
                                        <div className="flex items-center justify-between gap-1.5 text-[#15803D] text-xs font-black uppercase tracking-wider">
                                            <div className="flex items-center gap-1.5">
                                                <Lock className="w-3.5 h-3.5" />
                                                <span>Closed (Final Close)</span>
                                            </div>
                                            {Boolean(
                                                selectedRequest?.stageHistory?.some(
                                                    (item: any) => String(item.toStage || '').toUpperCase() === 'CLOSED' &&
                                                        (item.reason?.includes('Auto-closed') || item.changedByName?.includes('Auto-closed'))
                                                )
                                            ) && (
                                                <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 text-[10px] font-black uppercase tracking-wider border border-emerald-300 dark:border-emerald-700">
                                                    Auto-closed
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[11px] text-muted-foreground">
                                            A closed request is finalized and never reopened. If the fault returns, raise a new request referencing this request.
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const reqNum = selectedRequest?.requestNumber || formatRequestCode(selectedRequest);
                                            setCreateForm({
                                                title: `Repeat: ${selectedRequest?.title || ''}`,
                                                description: `Repeat fault on asset following request ${reqNum}.`,
                                                priority: selectedRequest?.priority || 'NONE',
                                                condition: selectedRequest?.condition || 'BREAKDOWN',
                                                locationId: selectedRequest?.locationId || selectedRequest?.location?.id || '',
                                                assetId: selectedRequest?.assetId || selectedRequest?.asset?.id || '',
                                                relatedRequestNumber: reqNum,
                                                relatedRequestId: selectedRequest?.id || '',
                                            });
                                            setSelectedRequestId(null);
                                            setIsCreateDrawerOpen(true);
                                        }}
                                        className="w-full py-3 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-md active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                                    >
                                        <RotateCcw className="w-4 h-4" />
                                        <span>Raise Repeat Request</span>
                                    </button>
                                </div>
                            )}
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Create Drawer */}
            <AnimatePresence>
                {isCreateDrawerOpen && (
                    <div className="fixed inset-0 z-[100] flex flex-col justify-end bg-black/60 backdrop-blur-sm">
                        <motion.div
                            initial={{ y: '100%' }}
                            animate={{ y: 0 }}
                            exit={{ y: '100%' }}
                            transition={{ type: 'spring', damping: 25, stiffness: 220 }}
                            className="w-full max-h-[85vh] bg-background border-t border-border rounded-t-[28px] flex flex-col overflow-hidden shadow-2xl"
                        >
                            {/* Drawer Header */}
                            <div className="px-4 py-4 border-b border-border bg-card flex items-center justify-between shrink-0">
                                <h2 className="text-[17px] font-black uppercase tracking-wider text-foreground">Raise a Request</h2>
                                <button
                                    onClick={() => setIsCreateDrawerOpen(false)}
                                    className="p-1.5 hover:bg-muted rounded-full text-muted-foreground transition-colors"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            {/* Scrollable Form Body */}
                            <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0 custom-scrollbar">
                                {/* 1. Asset */}
                                <div className="space-y-1">
                                    <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                        Asset <span className="text-rose-500">*</span>
                                    </label>
                                    <select
                                        required
                                        value={createForm.assetId}
                                        onChange={(e) => {
                                            const newAssetId = e.target.value;
                                            const matched = (assets || []).find((a: any) => a.id === newAssetId);
                                            setCreateForm(prev => ({
                                                ...prev,
                                                assetId: newAssetId,
                                                locationId: matched?.locationId || prev.locationId
                                            }));
                                        }}
                                        className="w-full h-11 bg-card border border-border rounded-xl px-3 text-sm focus:outline-none focus:border-primary transition-all font-semibold"
                                    >
                                        <option value="">Select machine</option>
                                        {(assets || []).map(asset => (
                                            <option key={asset.id} value={asset.id}>{asset.name}</option>
                                        ))}
                                    </select>
                                </div>

                                {/* 2. Condition */}
                                <div className="space-y-1">
                                    <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                        Condition <span className="text-rose-500">*</span>
                                    </label>
                                    <ConditionSelect
                                        value={createForm.condition}
                                        onChange={(val) => {
                                            const preFill = getPriorityPreFillFromCondition(val);
                                            setCreateForm(prev => ({
                                                ...prev,
                                                condition: val,
                                                ...(preFill ? { priority: preFill } : {})
                                            }));
                                        }}
                                        placeholder="Select Condition"
                                    />
                                </div>

                                {/* 3. Problem */}
                                <div className="space-y-1">
                                    <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                        Problem <span className="text-rose-500">*</span>
                                    </label>
                                    <input
                                        value={createForm.problem || createForm.title}
                                        onChange={(e) => setCreateForm({ ...createForm, title: e.target.value, problem: e.target.value })}
                                        placeholder="One line, e.g. Hydraulic oil leaking near injection unit"
                                        className="w-full h-11 bg-card border border-border rounded-xl px-3 text-sm focus:outline-none focus:border-primary transition-all font-semibold"
                                    />
                                    <p className="text-[10px] text-muted-foreground">
                                        One line, e.g. Hydraulic oil leaking near injection unit
                                    </p>
                                </div>

                                {/* 4. Details of the Problem */}
                                <div className="space-y-1">
                                    <div className="flex items-center justify-between">
                                        <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                            Details of the Problem
                                        </label>
                                        <span className="text-[10px] text-muted-foreground">(Optional)</span>
                                    </div>
                                    <textarea
                                        value={createForm.description}
                                        onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                                        placeholder="When did it start? What did you notice? Anything already tried?"
                                        rows={3}
                                        className="w-full bg-card border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-primary transition-all font-medium resize-none"
                                    />
                                    <p className="text-[10px] text-muted-foreground">
                                        When did it start? What did you notice? Anything already tried?
                                    </p>
                                </div>

                                {/* Custom Form Tasks */}
                                {formTasks.length > 0 && (
                                    <div className="space-y-2.5 pt-2">
                                        <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">Form Checklist Items</label>
                                        <div className="space-y-2">
                                            {(formTasks || []).map(task => (
                                                <div key={task.id} className="flex items-center gap-3 p-3 bg-card rounded-xl border border-border">
                                                    <input
                                                        type="checkbox"
                                                        checked={!!taskResponses[task.id]}
                                                        onChange={() => toggleTaskResponse(task.id)}
                                                        className="w-4 h-4 rounded border-border text-primary focus:ring-primary"
                                                    />
                                                    <span className="text-xs font-bold text-foreground">{task.label}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* 5. Photos */}
                                <div className="space-y-1.5 pt-1">
                                    <div className="flex items-center justify-between">
                                        <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                            Photos
                                        </label>
                                        <span className="text-[10px] text-muted-foreground">(Optional)</span>
                                    </div>
                                    <div className="border border-dashed border-border rounded-xl p-4 bg-card relative flex flex-col items-center justify-center hover:border-primary/80 transition-all">
                                        <input
                                            type="file"
                                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                            onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                                            accept="image/*,video/*"
                                        />
                                        <Paperclip className="w-5 h-5 text-muted-foreground mb-1" />
                                        <span className="text-xs font-bold text-muted-foreground text-center">
                                            {selectedFile ? selectedFile.name : 'Take a photo or upload'}
                                        </span>
                                        <span className="text-[10px] text-muted-foreground text-center mt-1">
                                            Photos up to 10 MB each, video up to 150 MB.
                                        </span>
                                    </div>
                                </div>

                                {/* 6. Documents */}
                                <div className="space-y-1.5 pt-1">
                                    <div className="flex items-center justify-between">
                                        <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                            Documents
                                        </label>
                                        <span className="text-[10px] text-muted-foreground">(Optional)</span>
                                    </div>
                                    <div className="border border-dashed border-border rounded-xl p-4 bg-card relative flex flex-col items-center justify-center hover:border-primary/80 transition-all">
                                        <input
                                            type="file"
                                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                            onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                                            accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt"
                                        />
                                        <Paperclip className="w-5 h-5 text-muted-foreground mb-1" />
                                        <span className="text-xs font-bold text-muted-foreground text-center">
                                            {selectedFile ? selectedFile.name : 'Upload or drop files'}
                                        </span>
                                    </div>
                                </div>

                                {/* 7. Related Request */}
                                <div className="space-y-1">
                                    <div className="flex items-center justify-between">
                                        <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider flex items-center gap-1">
                                            <Link2 className="w-3.5 h-3.5 text-amber-500" />
                                            <span>Related Request</span>
                                            <span className="font-normal lowercase text-[10px]">(optional)</span>
                                        </label>
                                        <span className="text-[10px] text-muted-foreground">Previous fault #</span>
                                    </div>
                                    <input
                                        type="text"
                                        placeholder="Has this happened before? Pick the earlier request."
                                        value={createForm.relatedRequestNumber || ''}
                                        onChange={(e) => setCreateForm({ ...createForm, relatedRequestNumber: e.target.value })}
                                        className="w-full h-11 bg-card border border-border rounded-xl px-3 text-sm focus:outline-none focus:border-primary transition-all font-semibold"
                                    />
                                    <p className="text-[10px] text-muted-foreground">
                                        Has this happened before? Pick the earlier request.
                                    </p>
                                </div>

                                {/* 8. Department */}
                                <div className="space-y-1">
                                    <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">
                                        Department
                                    </label>
                                    <div className="w-full h-11 bg-muted/40 border border-border rounded-xl px-3 flex items-center text-sm font-semibold text-foreground">
                                        Department: {requesterDepartmentName}
                                    </div>
                                    <p className="text-[10px] text-muted-foreground">
                                        Taken from your login. The request number depends on it.
                                    </p>
                                </div>
                            </div>

                            {/* Create Footer */}
                            <div className="p-4 border-t border-border bg-card flex flex-col gap-2 shrink-0">
                                {missingCreateFields.length > 0 && (
                                    <div className="text-xs text-amber-600 font-bold px-1">
                                        * Fill in: {missingCreateFields.join(', ')}
                                    </div>
                                )}
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => setIsCreateDrawerOpen(false)}
                                        className="flex-1 py-3 bg-muted border border-border text-foreground hover:bg-card text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-sm"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        onClick={handleCreateRequest}
                                        disabled={createRequest.isPending || missingCreateFields.length > 0}
                                        className="flex-1 py-3 bg-primary hover:bg-primary/90 text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-md disabled:opacity-50"
                                    >
                                        {createRequest.isPending ? 'Submitting...' : 'Submit'}
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Filters Drawer */}
            <AnimatePresence>
                {isFilterDrawerOpen && (
                    <div className="fixed inset-0 z-[100] flex flex-col justify-end bg-black/60 backdrop-blur-sm">
                        <motion.div
                            initial={{ y: '100%' }}
                            animate={{ y: 0 }}
                            exit={{ y: '100%' }}
                            transition={{ type: 'spring', damping: 25, stiffness: 220 }}
                            className="w-full max-h-[80vh] bg-background border-t border-border rounded-t-[28px] flex flex-col overflow-hidden shadow-2xl"
                        >
                            {/* Drawer Header */}
                            <div className="px-4 py-4 border-b border-border bg-card flex items-center justify-between shrink-0">
                                <h2 className="text-[17px] font-black uppercase tracking-wider text-foreground flex items-center gap-2">
                                    <SlidersHorizontal className="w-5 h-5 text-indigo-650" />
                                    Filter Registry
                                </h2>
                                <button
                                    onClick={() => setIsFilterDrawerOpen(false)}
                                    className="p-1.5 hover:bg-muted rounded-full text-muted-foreground transition-colors"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            {/* Scrollable Filters Body */}
                            <div className="flex-1 overflow-y-auto p-5 space-y-5 min-h-0 custom-scrollbar">
                                {/* Period (Raised On) */}
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider flex items-center gap-1.5">
                                            <Calendar className="w-3.5 h-3.5 text-primary" />
                                            <span>Period (Raised On)</span>
                                        </label>
                                        {(filterPeriodFrom || filterPeriodTo) && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setFilterPeriodFrom('');
                                                    setFilterPeriodTo('');
                                                }}
                                                className="text-[11px] font-bold text-rose-500 hover:text-rose-600 transition-colors"
                                            >
                                                Clear
                                            </button>
                                        )}
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">From</span>
                                            <input
                                                type="date"
                                                aria-label="Filter period from date"
                                                value={filterPeriodFrom}
                                                onChange={(e) => setFilterPeriodFrom(e.target.value)}
                                                className="w-full h-11 bg-card border border-border rounded-xl px-3 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary/20 focus:border-primary"
                                            />
                                        </div>
                                        <div>
                                            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">To</span>
                                            <input
                                                type="date"
                                                aria-label="Filter period to date"
                                                value={filterPeriodTo}
                                                onChange={(e) => setFilterPeriodTo(e.target.value)}
                                                className="w-full h-11 bg-card border border-border rounded-xl px-3 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary/20 focus:border-primary"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Priority */}
                                <div className="space-y-2">
                                    <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">Priority</label>
                                    <div className="grid grid-cols-4 gap-2">
                                        {['ALL', 'HIGH', 'MEDIUM', 'LOW'].map((prio) => (
                                            <button
                                                key={prio}
                                                type="button"
                                                onClick={() => setSelectedPriorityFilter(prio)}
                                                className={cn(
                                                    "py-2.5 rounded-xl text-xs font-black uppercase border transition-all active:scale-95",
                                                    selectedPriorityFilter === prio
                                                        ? "bg-primary border-primary text-white shadow-md shadow-primary/20"
                                                        : "bg-card border-border text-muted-foreground hover:text-foreground"
                                                )}
                                            >
                                                {prio.toLowerCase()}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* Location */}
                                <div className="space-y-1.5 relative">
                                    <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider block">Operational Location</label>
                                    <button
                                        type="button"
                                        onClick={() => setIsLocationFilterOpen(!isLocationFilterOpen)}
                                        className="w-full h-11 bg-card border border-border rounded-xl px-4 flex items-center justify-between text-sm font-semibold hover:border-indigo-650 transition-all cursor-pointer text-foreground"
                                    >
                                        <span className="truncate">
                                            {selectedLocationFilter === 'ALL'
                                                ? 'All Locations'
                                                : locations.find(l => l.id === selectedLocationFilter)?.name || 'All Locations'}
                                        </span>
                                        <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
                                    </button>

                                    {isLocationFilterOpen && (
                                        <div className="mt-1 border border-border rounded-2xl bg-card overflow-hidden max-h-48 overflow-y-auto custom-scrollbar shadow-lg animate-in fade-in slide-in-from-top-1 z-30">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedLocationFilter('ALL');
                                                    setIsLocationFilterOpen(false);
                                                }}
                                                className={cn(
                                                    "w-full text-left px-4 py-3 text-xs font-bold transition-colors border-b border-border/30 last:border-0",
                                                    selectedLocationFilter === 'ALL' ? "bg-primary/10/20 text-primary font-black" : "text-muted-foreground hover:bg-muted/10 hover:text-foreground"
                                                )}
                                            >
                                                All Locations
                                            </button>
                                            {(locations || []).map(loc => (
                                                <button
                                                    key={loc.id}
                                                    type="button"
                                                    onClick={() => {
                                                        setSelectedLocationFilter(loc.id);
                                                        setIsLocationFilterOpen(false);
                                                    }}
                                                    className={cn(
                                                        "w-full text-left px-4 py-3 text-xs font-bold transition-colors border-b border-border/30 last:border-0",
                                                        selectedLocationFilter === loc.id ? "bg-primary/10/20 text-primary font-black" : "text-muted-foreground hover:bg-muted/10 hover:text-foreground"
                                                    )}
                                                >
                                                    {loc.name}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Assigned To */}
                                <div className="space-y-2">
                                    <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">Assigned To</label>
                                    <div className="space-y-1 max-h-40 overflow-y-auto custom-scrollbar">
                                        {(users || []).map((u: any) => {
                                            const uid = u.userOrgId || u.id;
                                            const isSelected = selectedAssigneeIds.includes(uid);
                                            return (
                                                <button
                                                    key={uid}
                                                    onClick={() => setSelectedAssigneeIds(prev => isSelected ? prev.filter(x => x !== uid) : [...prev, uid])}
                                                    className={cn(
                                                        "w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-[12px] font-bold transition-all text-left",
                                                        isSelected ? "bg-primary/10 border-primary/30 text-primary" : "bg-card border-border text-foreground"
                                                    )}
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <div className="w-6 h-6 rounded-full bg-muted flex items-center justify-center text-[10px] font-black text-muted-foreground shrink-0">
                                                            {(u.name || '?')[0].toUpperCase()}
                                                        </div>
                                                        <span className="truncate">{u.name || 'Unknown'}</span>
                                                    </div>
                                                    {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                                                </button>
                                            );
                                        })}
                                        {users.length === 0 && (
                                            <p className="text-xs text-muted-foreground text-center py-3">No users available</p>
                                        )}
                                    </div>
                                </div>

                                {/* Asset */}
                                <div className="space-y-2">
                                    <label className="text-[11px] font-black uppercase text-muted-foreground tracking-wider">Asset</label>
                                    <div className="space-y-1 max-h-40 overflow-y-auto custom-scrollbar">
                                        {(assets || []).map((a: any) => {
                                            const isSelected = selectedAssetIds.includes(a.id);
                                            return (
                                                <button
                                                    key={a.id}
                                                    onClick={() => setSelectedAssetIds(prev => isSelected ? prev.filter(x => x !== a.id) : [...prev, a.id])}
                                                    className={cn(
                                                        "w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-[12px] font-bold transition-all text-left",
                                                        isSelected ? "bg-primary/10 border-primary/30 text-primary" : "bg-card border-border text-foreground"
                                                    )}
                                                >
                                                    <span className="truncate">{a.name}</span>
                                                    {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                                                </button>
                                            );
                                        })}
                                        {assets.length === 0 && (
                                            <p className="text-xs text-muted-foreground text-center py-3">No assets available</p>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Filters Footer */}
                            <div className="p-4 border-t border-border bg-card flex gap-3 shrink-0">
                                <button
                                    onClick={() => {
                                        setSelectedPriorityFilter('ALL');
                                        setSelectedLocationFilter('ALL');
                                        setSelectedAssigneeIds([]);
                                        setSelectedAssetIds([]);
                                        setFilterPeriodFrom('');
                                        setFilterPeriodTo('');
                                        setIsFilterDrawerOpen(false);
                                        toast.success('Filters cleared');
                                    }}
                                    className="flex-1 py-3 bg-muted border border-border text-foreground hover:bg-card text-xs font-black uppercase tracking-wider rounded-xl transition-all active:scale-95"
                                >
                                    Reset All
                                </button>
                                <button
                                    onClick={() => setIsFilterDrawerOpen(false)}
                                    className="flex-1 py-3 bg-primary hover:bg-primary/90 text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-md active:scale-95"
                                >
                                    Apply Filters
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Floating Action Button for Create Request */}
            {canRaiseRequests && (
                <button
                    onClick={() => setIsCreateDrawerOpen(true)}
                    className="fixed bottom-20 right-4 w-12 h-12 bg-primary text-white rounded-full flex items-center justify-center shadow-lg shadow-primary/20 hover:scale-105 active:scale-95 transition-all z-40"
                >
                    <Plus className="w-6 h-6" />
                </button>
            )}

            <ImageViewerModal
                isOpen={!!viewerImage}
                onClose={() => setViewerImage(null)}
                imageUrl={viewerImage?.url || null}
                title={viewerImage?.title || 'Request Image'}
                subtitle={viewerImage?.subtitle}
            />

            <RequestStatusModal
                isOpen={!!statusPreviewRequest}
                onClose={() => setStatusPreviewRequest(null)}
                request={statusPreviewRequest}
                onStageChange={isOwnerOrAdmin && transitionStage ? (newStage) => {
                    if (statusPreviewRequest?.id) {
                        transitionStage.mutate({ id: statusPreviewRequest.id, stage: newStage });
                        setStatusPreviewRequest((prev: any) => prev ? { ...prev, status: newStage } : null);
                    }
                } : undefined}
            />
        </div>
    );
};
