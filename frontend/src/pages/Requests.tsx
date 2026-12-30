import { isModuleEnabled } from '../lib/modules';
import { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { 
    Send, Plus, Search, 
    Camera, AlertCircle, Activity, Flag,
    ArrowUpDown, SlidersHorizontal, ChevronDown, ChevronUp, RotateCcw, Check,
    GripVertical, Layout, Settings, MoreHorizontal, Pin,
    Zap, Users, Box, Package, Inbox, ClipboardList, FileText, Gauge, Tag, Code, Fingerprint, Webhook, Globe, UploadCloud, MapPin, Trash2, ChevronRight,
    Calendar, Clock, Paperclip, CheckCircle2, Download, X,
    Lock, Link2, XCircle
} from 'lucide-react';
import { 
    useRequests,
    useRequest, 
    useLocations, 
    useAssets, 
    useUsers, 
    useRequestSettings,
    useTeams,
    useChecklists,
    useCategories,
    useCategoriesByType,
    useRequestProgressOptions,
    useDepartments
} from '../hooks/useData';
import {
    DEFAULT_REQUEST_PROGRESS_OPTIONS,
    findProgressOptionMeta,
    getProgressBadgeClass,
    isProgressVisibleForStage,
    type RequestProgressOption,
} from '../lib/requestProgress';
import {
    getRequestConditionMeta,
    getPriorityPreFillFromCondition,
    REQUEST_CONDITION_OPTIONS,
} from '../lib/requestCondition';
import { ConditionBadge, ConditionSelect } from '../components/ConditionBadge';
import type { Asset, Location, User } from '../types';
import { CreateWorkflowModal } from '../components/CreateWorkflowModal';
import { useWorkflows } from '../hooks/useWorkflows';
import { toast } from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../lib/utils';
import { RolesWorkspace } from '../components/RolesWorkspace';
import { AssetSettingsWorkspace } from '../components/AssetSettingsWorkspace';
import { PartsSettingsWorkspace } from '../components/PartsSettingsWorkspace';
import { WorkOrderSettingsWorkspace } from '../components/WorkOrderSettingsWorkspace';
import { PurchaseOrderSettingsWorkspace } from '../components/PurchaseOrderSettingsWorkspace';
import { MeterSettingsWorkspace } from '../components/MeterSettingsWorkspace';
import { TagSettingsWorkspace } from '../components/TagSettingsWorkspace';
import { AuthSettingsWorkspace } from '../components/AuthSettingsWorkspace';
import { WebhookSettingsWorkspace } from '../components/WebhookSettingsWorkspace';
import { PriorityBadge } from '../components/PriorityBadge';
import { AddCategoryModal } from '../components/AddCategoryModal';
import { RequestsSettingsWorkspace } from '../components/RequestsSettingsWorkspace';
import { ImageViewerModal } from '../components/ImageViewerModal';
import { RequestAssetPreviewDrawer } from '../components/RequestAssetPreviewDrawer';
import { RequestStatusModal, REQUEST_STATUS_META } from '../components/RequestStatusModal';
import { StageSelect } from '../components/StageSelect';
import { WaitingStageDialog } from '../components/WaitingStageDialog';

import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { MobileRequests } from './MobileRequests';
import { canAcceptForDepartment, seesOnlyOwnRequests } from '../constants/roles';
import { formatRequestCode, formatRequestSerial, getRequestNumericSerial, deriveDefaultDepartmentCode } from '../lib/requestNumber';

const TOOLBAR_BUTTON =
    'flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border bg-card text-xs font-semibold text-foreground/80 hover:bg-muted hover:text-foreground transition-colors whitespace-nowrap';

export const RequestsPage = () => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();

    const userStr = localStorage.getItem('user');
    const user = userStr ? JSON.parse(userStr) : null;
    
    const getTenantCompany = () => {
        try {
            const orgStr = localStorage.getItem('organization');
            if (orgStr) {
                const org = JSON.parse(orgStr);
                if (org && org.name) return org.name;
            }
            if (user && user.organizations && user.organizations.length > 0) {
                return user.organizations[0].name;
            }
        } catch (e) {
            console.error("Error reading tenant organization", e);
        }
        return 'Juric';
    };
    const companyName = getTenantCompany();

    const currentUserRole = useMemo(() => {
        const token = localStorage.getItem('token');
        if (token) {
            try {
                const payload = JSON.parse(atob(token.split('.')[1]));
                if (payload.role) return payload.role.toUpperCase();
            } catch (e) {}
        }
        const u = user;
        return (u?.roleName || u?.role || u?.organizations?.[0]?.roleName || (typeof u?.organizations?.[0]?.role === 'string' ? u.organizations[0].role : u?.organizations?.[0]?.role?.name) || '').toUpperCase();
    }, [user]);

    const isRequester = seesOnlyOwnRequests(currentUserRole);
    const isTechnicianRole = ['TECHNICIAN', 'LIMITED TECHNICIAN', 'LIMITED_TECHNICIAN'].includes(currentUserRole);
    const isRestrictedRole = ['TECHNICIAN', 'LIMITED TECHNICIAN', 'LIMITED_TECHNICIAN', 'REQUESTER', 'CUSTOMER DEPARTMENT MANAGER', 'CUSTOMER_DEPARTMENT_MANAGER', 'EQUIPMENT LEADS', 'DEPT LEADS', 'MANAGEMENT'].includes(currentUserRole);
    const isOwnerOrAdmin = ['OWNER', 'ADMIN', 'ADMINISTRATOR', 'MANAGER', 'MAINTENANCE MANAGER', 'MAINTENANCE_MANAGER', 'LIMITED ADMINISTRATOR', 'LIMITED_ADMINISTRATOR', 'MAINTENANCE LEADS'].includes(currentUserRole);
    const isMaintenanceLead = currentUserRole === 'MAINTENANCE LEADS';
    const canRaiseRequests = currentUserRole !== 'MANAGEMENT';
    const canDeleteRequests = !['MAINTENANCE LEADS', 'MANAGEMENT', 'DEPT LEADS', 'EQUIPMENT LEADS'].includes(currentUserRole);
    const currentRequesterId = isRequester ? (user?.userOrgId || user?.organizations?.[0]?.id) : undefined;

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

    const [searchTerm, setSearchTerm] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState(searchTerm);
    useEffect(() => {
        const handler = setTimeout(() => setDebouncedSearch(searchTerm), 500);
        return () => clearTimeout(handler);
    }, [searchTerm]);

    const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
    const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
    const [selectedAssigneeIds, setSelectedAssigneeIds] = useState<string[]>([]);
    const [sortBy, setSortBy] = useState('createdAt');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
    const [filterLocationId, setFilterLocationId] = useState('All');
    const [lifecycleScope, setLifecycleScope] = useState<'OPEN' | 'CLOSED' | 'ALL'>('OPEN');
    const [selectedConditions, setSelectedConditions] = useState<string[]>([]);
    const [selectedPriorities, setSelectedPriorities] = useState<string[]>([]);
    const [filterDepartmentId, setFilterDepartmentId] = useState<string>('All');
    const [filterProgress, setFilterProgress] = useState<string>('All');
    const [filterCategory, setFilterCategory] = useState<string>('All');
    const [filterTeam, setFilterTeam] = useState<string>('All');
    const [columnFilterValues, setColumnFilterValues] = useState<Record<string, string>>({});
    const [isColumnFilterPickerOpen, setIsColumnFilterPickerOpen] = useState(false);
    const [filterColumnSearch, setFilterColumnSearch] = useState('');
    const [isConditionFilterOpen, setIsConditionFilterOpen] = useState(false);
    const [isPriorityFilterOpen, setIsPriorityFilterOpen] = useState(false);
    const [filterPeriodFrom, setFilterPeriodFrom] = useState('');
    const [filterPeriodTo, setFilterPeriodTo] = useState('');
    const [isPeriodFilterOpen, setIsPeriodFilterOpen] = useState(false);
    const MAX_VISIBLE_FILTERS = 5;
    const [visibleFilterColumns, setVisibleFilterColumns] = useState<string[]>(() => {
        try {
            const saved = localStorage.getItem('requests_visible_filter_columns');
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed.slice(0, MAX_VISIBLE_FILTERS);
            }
        } catch {}
        return ['asset', 'condition', 'status', 'priority', 'assignedTo'];
    });

    const { data: requestsData, isLoading } = useRequests({
        search: debouncedSearch,
        status: selectedStatuses.join(','),
        condition: selectedConditions.join(','),
        priority: selectedPriorities.join(','),
        assetId: selectedAssetIds.join(','),
        assigneeId: selectedAssigneeIds.join(','),
        locationId: filterLocationId !== 'All' ? filterLocationId : undefined,
        departmentId: filterDepartmentId !== 'All' ? filterDepartmentId : undefined,
        requesterId: currentRequesterId,
        sortBy,
        sortOrder,
        limit: 200,
        scope: 'ALL'
    });

    const { data: requestSettings } = useRequestSettings();
    const { data: configuredProgressOptions = [] } = useRequestProgressOptions();
    const progressOptions: RequestProgressOption[] = useMemo(() => {
        return Array.isArray(configuredProgressOptions) && configuredProgressOptions.length > 0
            ? configuredProgressOptions
            : DEFAULT_REQUEST_PROGRESS_OPTIONS;
    }, [configuredProgressOptions]);

    const updateWorkOrderProgress = useMutation({
        mutationFn: async ({ workOrderId, progress }: { workOrderId: string; progress: string }) => {
            const response = await api.patch(`/work-orders/${workOrderId}/progress`, { progress });
            return response.data;
        },
        onSuccess: (_data, variables) => {
            queryClient.invalidateQueries({ queryKey: ['requests'] });
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            toast.success(`Progress updated to ${variables.progress}`);
        },
        onError: (err: any) => {
            const errorMsg = err?.response?.data?.message || 'Failed to update progress';
            toast.error(typeof errorMsg === 'string' ? errorMsg : 'Failed to update progress');
        }
    });

    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
    const [isFiltersModalOpen, setIsFiltersModalOpen] = useState(false);
    const [isAddFieldOpen, setIsAddFieldOpen] = useState(false);
    const [activeFilters, setActiveFilters] = useState<{ field: string; value: any }[]>([]);
    const [selectedRequestIds, setSelectedRequestIds] = useState<string[]>([]);
    const [viewerImage, setViewerImage] = useState<{ url: string; title: string; subtitle?: string } | null>(null);
    const [hoveredThumbnail, setHoveredThumbnail] = useState<{
        url: string;
        title: string;
        subtitle?: string;
        rect: { top: number; bottom: number; left: number; right: number };
    } | null>(null);
    const [previewAsset, setPreviewAsset] = useState<{ id: string; summary?: any } | null>(null);
    const [statusPreviewRequest, setStatusPreviewRequest] = useState<any | null>(null);

    useEffect(() => {
        if (!hoveredThumbnail) return;
        const hidePreview = () => setHoveredThumbnail(null);
        window.addEventListener('scroll', hidePreview, true);
        return () => window.removeEventListener('scroll', hidePreview, true);
    }, [hoveredThumbnail]);

    // Detail Modal Form States
    const [detailTitle, setDetailTitle] = useState('');
    const [detailDescription, setDetailDescription] = useState('');
    const [detailPriority, setDetailPriority] = useState('NONE');
    const [detailCondition, setDetailCondition] = useState('');
    const [detailConditionRemark, setDetailConditionRemark] = useState('');
    const [detailStage, setDetailStage] = useState('');
    const [detailStartDate, setDetailStartDate] = useState('');
    const [detailStartTime, setDetailStartTime] = useState('');
    const [detailDueDate, setDetailDueDate] = useState('');
    const [detailDueTime, setDetailDueTime] = useState('');
    const [detailCategory, setDetailCategory] = useState('');
    const [detailLocationId, setDetailLocationId] = useState('');
    const [detailAssetId, setDetailAssetId] = useState('');
    const [detailPrimaryWorkerId, setDetailPrimaryWorkerId] = useState('');
    const [detailAdditionalWorkerId, setDetailAdditionalWorkerId] = useState('');
    const [detailTeamId, setDetailTeamId] = useState('');
    const [detailChecklistId, setDetailChecklistId] = useState('');
    const [detailEstimatedDuration, setDetailEstimatedDuration] = useState('');
    const [detailSignatureRequired, setDetailSignatureRequired] = useState(false);
    const [detailImageUrl, setDetailImageUrl] = useState('');
    const [detailDocumentUrl, setDetailDocumentUrl] = useState('');
    const [detailImageFile, setDetailImageFile] = useState<File | null>(null);
    const [detailDocumentFile, setDetailDocumentFile] = useState<File | null>(null);
    const [detailFileName, setDetailFileName] = useState('');
    const [chatMessage, setChatMessage] = useState('');
    const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
    const [selectedDocumentFile, setSelectedDocumentFile] = useState<File | null>(null);
    const [requestComments, setRequestComments] = useState<Record<string, Array<{ id: string; text: string; sender: string; timestamp: Date }>>>({});
    const [isCancelling, setIsCancelling] = useState(false);
    const [cancelReasonInput, setCancelReasonInput] = useState('');
    const [isDissatisfied, setIsDissatisfied] = useState(false);
    const [dissatisfiedReasonInput, setDissatisfiedReasonInput] = useState('');

    const DEFAULT_FILTER_OPTIONS = [
        { id: 'title', label: 'Problem' },
        { id: 'asset', label: 'Asset' },
        { id: 'condition', label: 'Condition' },
        { id: 'status', label: 'Stage' },
        { id: 'woStatus', label: 'Progress' },
        { id: 'priority', label: 'Priority' },
        { id: 'assignedTo', label: 'Assigned To' },
        { id: 'submittedBy', label: 'Submitted By' },
        { id: 'submittedDate', label: 'Raised On' },
        { id: 'period', label: 'Period' },
        { id: 'category', label: 'Category' },
        { id: 'workOrder', label: 'Work Order' },
        { id: 'additionalWorkers', label: 'Additional Workers' },
        { id: 'team', label: 'Team' },
        { id: 'location', label: 'Location' },
        { id: 'department', label: 'Department' },
        { id: 'tasks', label: 'Tasks' },
        { id: 'description', label: 'Description' },
        { id: 'requestNumber', label: 'Request #' }
    ];

    const [customFilterOptions, setCustomFilterOptions] = useState<Array<{ id: string; label: string }>>(() => {
        try {
            const saved = localStorage.getItem('requests_custom_filter_fields');
            return saved ? JSON.parse(saved) : [];
        } catch {
            return [];
        }
    });

    const filterOptions = useMemo(() => {
        const combined = [...DEFAULT_FILTER_OPTIONS];
        for (const opt of customFilterOptions) {
            if (!combined.some(c => c.label.toLowerCase() === opt.label.toLowerCase())) {
                combined.push(opt);
            }
        }
        return combined;
    }, [customFilterOptions]);

    const [filterFieldSearch, setFilterFieldSearch] = useState('');
    const [quickNewFilterField, setQuickNewFilterField] = useState('');

    const handleAddFilterField = (fieldName: string) => {
        const trimmed = fieldName.trim();
        if (!trimmed) return;

        const existing = filterOptions.find(o => o.label.toLowerCase() === trimmed.toLowerCase());
        const fieldLabel = existing ? existing.label : trimmed;

        if (!existing) {
            const newOption = {
                id: `custom_${Date.now()}_${trimmed.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
                label: trimmed
            };
            const updated = [...customFilterOptions, newOption];
            setCustomFilterOptions(updated);
            try {
                localStorage.setItem('requests_custom_filter_fields', JSON.stringify(updated));
            } catch (e) {
                console.error('Failed to save custom filter field to localStorage', e);
            }
        }

        if (!activeFilters.some(f => f.field.toLowerCase() === fieldLabel.toLowerCase())) {
            const isPeriodField = ['raised on', 'submitted date', 'period'].includes(fieldLabel.toLowerCase().trim());
            setActiveFilters(prev => [
                ...prev,
                {
                    field: fieldLabel,
                    value: isPeriodField ? { from: filterPeriodFrom, to: filterPeriodTo } : ''
                }
            ]);
        }

        setFilterFieldSearch('');
        setQuickNewFilterField('');
        setIsAddFieldOpen(false);
    };

    const handleDeleteCustomField = (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        const updated = customFilterOptions.filter(o => o.id !== id);
        setCustomFilterOptions(updated);
        try {
            localStorage.setItem('requests_custom_filter_fields', JSON.stringify(updated));
        } catch (err) {
            console.error(err);
        }
    };

    const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
    const [searchParams, setSearchParams] = useSearchParams();

    useEffect(() => {
        const reqId = searchParams.get('id');
        if (reqId) {
            setSelectedRequestId(reqId);
            setIsDetailModalOpen(true);
        }
    }, [searchParams]);

    const [isStatusFilterOpen, setIsStatusFilterOpen] = useState(false);
    const [isAssetFilterOpen, setIsAssetFilterOpen] = useState(false);
    const [assetSearchTerm, setAssetSearchTerm] = useState('');
    const [isAssigneeFilterOpen, setIsAssigneeFilterOpen] = useState(false);
    const [assigneeSearchTerm, setAssigneeSearchTerm] = useState('');
    const [isSortOpen, setIsSortOpen] = useState(false);
    
    // Portal & Branding States
    const [view, setView] = useState<'registry' | 'settings'>('registry');

    useEffect(() => {
        document.title = view === 'registry' 
            ? (isRequester ? 'My Requests | CMMS Juric' : 'Request Board | CMMS Juric')
            : 'Request Settings | CMMS Juric';
    }, [view, isRequester]);

    useEffect(() => {
        if ((isRestrictedRole || isMaintenanceLead) && view === 'settings') {
            setView('registry');
        }
    }, [isRestrictedRole, isMaintenanceLead, view]);
    const [isBrandingModalOpen, setIsBrandingModalOpen] = useState(false);
    const [isCreatePortalModalOpen, setIsCreatePortalModalOpen] = useState(false);
    const [isCreateWorkflowModalOpen, setIsCreateWorkflowModalOpen] = useState(false);
    const [isMoreActionsOpen, setIsMoreActionsOpen] = useState(false);

    // Categories Settings States
    const [isAddCategoryModalOpen, setIsAddCategoryModalOpen] = useState(false);
    const [editingCategory, setEditingCategory] = useState<any | null>(null);
    const [openMenuId, setOpenMenuId] = useState<string | null>(null);
    
    // Picker & Selection States
    const [isLocationPickerOpen, setIsLocationPickerOpen] = useState(false);
    const [tempSelectedLocationIds, setTempSelectedLocationIds] = useState<string[]>([]);
    const [includeSubLocations, setIncludeSubLocations] = useState(false);
    const [isAssetPickerOpen, setIsAssetPickerOpen] = useState(false);
    const [tempSelectedAssetIds, setTempSelectedAssetIds] = useState<string[]>([]);

    // Data Hooks
    const { data: locations = [] } = useLocations();
    const { data: assets = [] } = useAssets();
    const { data: departments = [] } = useDepartments();
    const departmentLocationOptions = useMemo(() => {
        const list = Array.isArray(locations) ? [...locations] : [];
        const parentIds = new Set(list.map((l: any) => l.parentId).filter(Boolean));
        return list
            .filter((l: any) => {
                const nameLower = String(l.name || '').toLowerCase().trim();
                return nameLower !== 'maintenance' && !nameLower.includes('maintenance department');
            })
            .sort((a: any, b: any) => {
                const aIsLeaf = !parentIds.has(a.id) && Boolean(a.parentId);
                const bIsLeaf = !parentIds.has(b.id) && Boolean(b.parentId);
                if (aIsLeaf !== bIsLeaf) return aIsLeaf ? -1 : 1;
                return String(a.name || '').localeCompare(String(b.name || ''));
            });
    }, [locations]);

    const requesterDepartmentName = useMemo(() => {
        if (user?.department && typeof user.department === 'string' && user.department.trim()) {
            return user.department.trim();
        }
        if (user?.departmentName) {
            return user.departmentName;
        }
        const userLoc = user?.locations?.[0] || user?.organizations?.[0]?.locations?.[0];
        if (userLoc?.name) {
            return userLoc.name;
        }
        const firstDept = (departmentLocationOptions || [])[0];
        return firstDept?.name || 'Moulding';
    }, [user, departmentLocationOptions]);

    const requesterDepartmentLocationId = useMemo(() => {
        const found = (departmentLocationOptions || []).find((loc: any) => {
            const locName = String(loc.name || '').toLowerCase();
            const targetName = requesterDepartmentName.toLowerCase();
            return locName === targetName || locName.includes(targetName) || targetName.includes(locName);
        });
        return found?.id || (departmentLocationOptions?.[0]?.id || '');
    }, [departmentLocationOptions, requesterDepartmentName]);
    const { data: categories = [] } = useCategories(undefined, { enabled: !isRestrictedRole });
    const { data: teams = [] } = useTeams({ enabled: !isRestrictedRole });
    const { data: checklists = [] } = useChecklists({ enabled: !isRestrictedRole });
    const { data: woCategories = [], createCategory, updateCategory, deleteCategory } = useCategoriesByType('WORK_ORDER', { enabled: !isRestrictedRole });

    // Selection Helpers
    const toggleTempLocation = (id: string) => {
        setTempSelectedLocationIds(prev => 
            prev.includes(id) ? prev.filter(lid => lid !== id) : [...prev, id]
        );
    };

    const toggleTempAsset = (id: string) => {
        setTempSelectedAssetIds(prev => 
            prev.includes(id) ? prev.filter(aid => aid !== id) : [...prev, id]
        );
    };
    const [portalFormData, setPortalFormData] = useState({
        name: '',
        customUrl: '',
        type: 'general', // general, location, asset
        options: {
            attachments: { enabled: true, required: false },
            location: { enabled: true, required: false },
            asset: { enabled: true, required: false }
        },
        customFields: [] as any[]
    });
    const [settingsTab, setSettingsTab] = useState<'internal' | 'legacy' | 'public' | 'automation' | 'purchaseorder' | 'categories' | 'meter' | 'tag'>('internal');
    const [activeSettingsSection, setActiveSettingsSection] = useState('Request Board');
    const [requestsSettingsTab, setRequestsSettingsTab] = useState<'fields' | 'columns' | 'progress' | 'tasks' | 'portals' | 'categories' | 'automation'>('fields');
    const [showMobileSettingsMenu, setShowMobileSettingsMenu] = useState(true);
    const [language, setLanguage] = useState('English (US)');
    const [dateFormat, setDateFormat] = useState('MM/DD/YY');
    const [currency, setCurrency] = useState('USD ($) — US Dollar');
    const [timezone, setTimezone] = useState('Asia/Calcutta +05:30 IST');
    const [isColumnsOpen, setIsColumnsOpen] = useState(false);
    const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>({
        image: true,
        asset: true,
        condition: true,
        status: true,
        woStatus: true,
        priority: true,
        assignedTo: true,
        submittedBy: true,
        submittedDate: true,
        category: true,
        workOrder: true,
        additionalWorkers: true,
        team: true,
        location: true,
        tasks: true,
        department: true,
        description: true,
    });

    const customColumns = useMemo<Array<{ id: string; label: string }>>(() => {
        let raw: any[] = [];
        if (requestSettings?.tableColumns && Array.isArray(requestSettings.tableColumns)) {
            raw = requestSettings.tableColumns;
        } else {
            try {
                const saved = localStorage.getItem('requests_custom_table_columns');
                if (saved) raw = JSON.parse(saved);
            } catch {}
        }
        return (Array.isArray(raw) ? raw : []).filter(
            (c: any) => c.id !== 'col_department' && c.id !== 'col_description' && c.id !== 'department' && c.id !== 'description'
        );
    }, [requestSettings?.tableColumns]);

    const DEFAULT_COLUMN_DEFINITIONS = useMemo<Array<{ id: string; label: string; locked?: boolean; isCustom?: boolean }>>(() => [
        { id: 'title', label: 'Request', locked: true },
        { id: 'image', label: 'Image' },
        { id: 'asset', label: 'Asset' },
        { id: 'condition', label: 'Condition' },
        { id: 'status', label: 'Stage' },
        { id: 'woStatus', label: 'Progress' },
        { id: 'priority', label: 'Priority' },
        { id: 'assignedTo', label: 'Assigned To' },
        { id: 'submittedBy', label: 'Raised By' },
        { id: 'submittedDate', label: 'Raised On' },
        { id: 'category', label: 'Category' },
        { id: 'workOrder', label: 'Work Order' },
        { id: 'additionalWorkers', label: 'Additional Workers' },
        { id: 'team', label: 'Team' },
        { id: 'location', label: 'Location' },
        { id: 'tasks', label: 'Tasks' },
        { id: 'department', label: 'Department' },
        { id: 'relatedRequest', label: 'Related Request' },
        { id: 'description', label: 'Description' },
    ], []);

    const allAvailableColumns = useMemo(() => {
        return [
            ...DEFAULT_COLUMN_DEFINITIONS,
            ...customColumns.map(c => ({ id: c.id, label: c.label, isCustom: true }))
        ];
    }, [DEFAULT_COLUMN_DEFINITIONS, customColumns]);

    const filterableColumns = useMemo(() => {
        return allAvailableColumns
            .filter(c => c.id !== 'image')
            .map(c => {
                if (c.id === 'submittedDate') {
                    return { ...c, label: 'Raised On (Period)' };
                }
                return c;
            });
    }, [allAvailableColumns]);

    const handleClearColumnFilter = (colId: string) => {
        if (colId === 'asset') setSelectedAssetIds([]);
        else if (colId === 'status') setSelectedStatuses([]);
        else if (colId === 'condition') setSelectedConditions([]);
        else if (colId === 'priority') setSelectedPriorities([]);
        else if (colId === 'assignedTo') setSelectedAssigneeIds([]);
        else if (colId === 'location') setFilterLocationId('All');
        else if (colId === 'department') setFilterDepartmentId('All');
        else if (colId === 'woStatus') setFilterProgress('All');
        else if (colId === 'category') setFilterCategory('All');
        else if (colId === 'team') setFilterTeam('All');
        else if (colId === 'submittedDate' || colId === 'period') {
            setFilterPeriodFrom('');
            setFilterPeriodTo('');
        }
        else {
            setColumnFilterValues(prev => {
                const next = { ...prev };
                delete next[colId];
                return next;
            });
        }
    };

    const handleToggleFilterColumn = (colId: string) => {
        const currentlyVisible = visibleFilterColumns.includes(colId);
        if (!currentlyVisible && visibleFilterColumns.length >= MAX_VISIBLE_FILTERS) {
            toast.error(`Maximum ${MAX_VISIBLE_FILTERS} filters can be shown at once. Close an active filter first.`);
            return;
        }
        setVisibleFilterColumns(prev => {
            const next = currentlyVisible ? prev.filter(id => id !== colId) : [...prev, colId].slice(0, MAX_VISIBLE_FILTERS);
            try {
                localStorage.setItem('requests_visible_filter_columns', JSON.stringify(next));
            } catch {}
            return next;
        });
        if (currentlyVisible) {
            handleClearColumnFilter(colId);
        }
    };

    const [columnOrder, setColumnOrder] = useState<Array<{ id: string; label: string; locked?: boolean; isCustom?: boolean }>>(() => {
        try {
            const saved = localStorage.getItem('requests_column_order');
            if (saved) {
                const savedIds: string[] = JSON.parse(saved);
                if (Array.isArray(savedIds) && savedIds.length > 0) {
                    const map = new Map(allAvailableColumns.map(c => [c.id, c]));
                    const ordered: Array<{ id: string; label: string; locked?: boolean; isCustom?: boolean }> = [];
                    for (const id of savedIds) {
                        if (map.has(id)) {
                            ordered.push(map.get(id)!);
                            map.delete(id);
                        }
                    }
                    for (const remaining of map.values()) {
                        ordered.push(remaining);
                    }
                    const titleIdx = ordered.findIndex(c => c.id === 'title');
                    if (titleIdx > 0) {
                        const [t] = ordered.splice(titleIdx, 1);
                        ordered.unshift(t);
                    }
                    return ordered;
                }
            }
        } catch {}
        return allAvailableColumns;
    });

    useEffect(() => {
        setColumnOrder(prevOrder => {
            const map = new Map(allAvailableColumns.map(c => [c.id, c]));
            const nextOrder: typeof prevOrder = [];
            for (const col of prevOrder) {
                if (map.has(col.id)) {
                    nextOrder.push(map.get(col.id)!);
                    map.delete(col.id);
                }
            }
            for (const remaining of map.values()) {
                nextOrder.push(remaining);
            }
            const titleIdx = nextOrder.findIndex(c => c.id === 'title');
            if (titleIdx > 0) {
                const [t] = nextOrder.splice(titleIdx, 1);
                nextOrder.unshift(t);
            }
            return nextOrder;
        });
    }, [allAvailableColumns]);

    const activeVisibleColumns = useMemo(() => {
        return columnOrder.filter(c => visibleColumns[c.id] !== false);
    }, [columnOrder, visibleColumns]);

    const [tableFreezeCount, setTableFreezeCount] = useState<number>(() => {
        if (typeof requestSettings?.tableFreezeCount === 'number') {
            return requestSettings.tableFreezeCount;
        }
        try {
            const saved = localStorage.getItem('requests_table_freeze_count');
            if (saved !== null) {
                const parsed = parseInt(saved, 10);
                if (!isNaN(parsed) && parsed >= 0) return Math.max(0, Math.min(20, parsed));
            }
        } catch {}
        return 3;
    });

    useEffect(() => {
        if (typeof requestSettings?.tableFreezeCount === 'number') {
            setTableFreezeCount(requestSettings.tableFreezeCount);
        }
    }, [requestSettings?.tableFreezeCount]);

    const COLUMN_WIDTHS: Record<string, number> = useMemo(() => ({
        title: 190,
        image: 60,
        asset: 160,
        condition: 132,
        status: 146,
        woStatus: 110,
        priority: 116,
        assignedTo: 160,
        submittedBy: 160,
        submittedDate: 150,
        category: 150,
        workOrder: 130,
        additionalWorkers: 160,
        team: 150,
        location: 150,
        tasks: 90,
        department: 150,
        description: 190,
    }), []);

    const getColWidth = (id: string) => COLUMN_WIDTHS[id] || 160;

    const getColLeftOffset = (targetIdx: number) => {
        let offset = 48; // Checkbox column
        for (let i = 0; i < targetIdx; i++) {
            const col = activeVisibleColumns[i];
            if (col) {
                offset += getColWidth(col.id);
            }
        }
        return offset;
    };

    const handleUpdateFreezeCount = (newCount: number) => {
        const count = Math.max(0, Math.min(activeVisibleColumns.length, newCount));
        setTableFreezeCount(count);
        try {
            localStorage.setItem('requests_table_freeze_count', String(count));
        } catch {}
        if (isOwnerOrAdmin) {
            updateSettings.mutate({
                fieldSettings,
                formTasks,
                requestPortals,
                tableFreezeCount: count,
            });
        }
        toast.success(`Frozen first ${count} ${count === 1 ? 'column' : 'columns'}`);
    };

    const [draggedColumnId, setDraggedColumnId] = useState<string | null>(null);
    const [dragOverColumnId, setDragOverColumnId] = useState<string | null>(null);
    const [dropPosition, setDropPosition] = useState<'above' | 'below' | null>(null);

    const handleReorderColumn = (sourceId: string, targetId: string, position: 'above' | 'below') => {
        if (sourceId === targetId) return;

        setColumnOrder((prevOrder) => {
            const newOrder = [...prevOrder];
            const sourceIndex = newOrder.findIndex(c => c.id === sourceId);
            if (sourceIndex === -1) return prevOrder;

            const [removed] = newOrder.splice(sourceIndex, 1);
            let targetIndex = newOrder.findIndex(c => c.id === targetId);
            if (targetIndex === -1) return prevOrder;

            if (position === 'below') {
                targetIndex += 1;
            }

            const finalIndex = Math.max(1, targetIndex);
            newOrder.splice(finalIndex, 0, removed);

            try {
                localStorage.setItem('requests_column_order', JSON.stringify(newOrder.map(c => c.id)));
            } catch (e) {
                console.error('Failed to save column order', e);
            }

            return newOrder;
        });
    };

    const handleMoveColumn = (colId: string, direction: 'up' | 'down') => {
        setColumnOrder((prevOrder) => {
            const index = prevOrder.findIndex(c => c.id === colId);
            if (index === -1) return prevOrder;

            const targetIndex = direction === 'up' ? index - 1 : index + 1;
            if (targetIndex < 1 || targetIndex >= prevOrder.length) return prevOrder;

            const newOrder = [...prevOrder];
            const [moved] = newOrder.splice(index, 1);
            newOrder.splice(targetIndex, 0, moved);

            try {
                localStorage.setItem('requests_column_order', JSON.stringify(newOrder.map(c => c.id)));
            } catch {}

            return newOrder;
        });
    };

    const handleResetColumnOrder = () => {
        try {
            localStorage.removeItem('requests_column_order');
        } catch {}
        const defaultList = [
            ...DEFAULT_COLUMN_DEFINITIONS,
            ...customColumns.map(c => ({ id: c.id, label: c.label, isCustom: true }))
        ];
        setColumnOrder(defaultList);
        toast.success('Column order reset to default');
    };

    const renderCustomCell = (request: any, col: { id: string; label: string }) => {
        const labelLower = col.label.toLowerCase().trim();
        if (labelLower === 'department') {
            const dept = request.department?.name || request.department?.code;
            return dept || <span className="text-gray-400">-</span>;
        }
        if (labelLower === 'description') {
            return request.description ? (
                <span className="truncate max-w-[200px] inline-block" title={request.description}>
                    {request.description}
                </span>
            ) : <span className="text-gray-400">-</span>;
        }
        if (labelLower === 'request #' || labelLower === 'request number' || labelLower === 'id') {
            return (
                <span className="font-semibold text-primary">
                    {request.requestNumber || formatRequestCode(request)}
                </span>
            );
        }
        if (labelLower === 'created at' || labelLower === 'submitted on') {
            return request.createdAt ? new Date(request.createdAt).toLocaleDateString() : <span className="text-gray-400">-</span>;
        }

        const camel = col.label.replace(/(?:^\w|[A-Z]|\b\w)/g, (word: string, index: number) => index === 0 ? word.toLowerCase() : word.toUpperCase()).replace(/\s+/g, '');
        const val = request[camel] ?? request[col.id] ?? request[col.label];
        if (val !== undefined && val !== null && typeof val !== 'object') {
            return String(val);
        }
        return <span className="text-gray-400">-</span>;
    };

    const renderTableHeader = (col: { id: string; label: string; locked?: boolean; isCustom?: boolean }, colIdx: number) => {
        const isHeaderDragged = draggedColumnId === col.id;
        const isHeaderDragOver = dragOverColumnId === col.id;

        const dragProps = !col.locked ? {
            draggable: true,
            onDragStart: (e: React.DragEvent) => {
                if (e.dataTransfer) {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', col.id);
                }
                setDraggedColumnId(col.id);
            },
            onDragOver: (e: React.DragEvent) => {
                e.preventDefault();
                if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
                if (col.locked || col.id === draggedColumnId) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const isLeft = rect.width > 0 ? e.clientX < rect.left + rect.width / 2 : true;
                setDragOverColumnId(col.id);
                setDropPosition(isLeft ? 'above' : 'below');
            },
            onDragLeave: () => {
                if (dragOverColumnId === col.id) {
                    setDragOverColumnId(null);
                    setDropPosition(null);
                }
            },
            onDrop: (e: React.DragEvent) => {
                e.preventDefault();
                const sourceId = e.dataTransfer?.getData('text/plain') || draggedColumnId;
                const rect = e.currentTarget.getBoundingClientRect();
                const isLeft = rect.width > 0 ? e.clientX < rect.left + rect.width / 2 : true;
                const effectivePosition = dropPosition || (isLeft ? 'above' : 'below');
                if (sourceId && sourceId !== col.id && !col.locked) {
                    handleReorderColumn(sourceId, col.id, effectivePosition);
                }
                setDraggedColumnId(null);
                setDragOverColumnId(null);
                setDropPosition(null);
            },
            onDragEnd: () => {
                setDraggedColumnId(null);
                setDragOverColumnId(null);
                setDropPosition(null);
            }
        } : {};

        const dragClasses = cn(
            !col.locked && "cursor-grab active:cursor-grabbing",
            isHeaderDragged && "opacity-40",
            isHeaderDragOver && dropPosition === 'above' && "border-l-4 border-l-amber-300",
            isHeaderDragOver && dropPosition === 'below' && "border-r-4 border-r-amber-300"
        );

        const isFrozen = colIdx < tableFreezeCount;
        const isLastFrozen = isFrozen && (colIdx === tableFreezeCount - 1 || colIdx === activeVisibleColumns.length - 1);
        const leftOffset = isFrozen ? getColLeftOffset(colIdx) : undefined;
        const leftClass = isFrozen ? (
            leftOffset === 48 ? "left-12" :
            leftOffset === 238 ? "left-[238px]" :
            leftOffset === 298 ? "left-[298px]" :
            `left-[${leftOffset}px]`
        ) : undefined;

        const frozenHeaderClasses = isFrozen ? cn(
            "sticky top-0 z-30 bg-primary",
            leftClass,
            isLastFrozen && "shadow-[2px_0_4px_-1px_rgba(0,0,0,0.15)] border-r border-primary-foreground/20"
        ) : "bg-primary";

        const thStickyStyle: React.CSSProperties = isFrozen && leftOffset !== undefined ? {
            left: `${leftOffset}px`
        } : {};

        if (col.id === 'title') {
            return (
                <th
                    key={col.id}
                    style={thStickyStyle}
                    className={cn(
                        "w-[190px] min-w-[190px] max-w-[190px] px-3 py-2.5 border-b border-primary/20 text-[11px] font-semibold text-white/90 whitespace-nowrap",
                        frozenHeaderClasses,
                        dragClasses
                    )}
                    {...dragProps}
                >
                    Request
                </th>
            );
        }

        if (col.id === 'image') {
            return (
                <th
                    key={col.id}
                    style={thStickyStyle}
                    className={cn(
                        "w-[60px] min-w-[60px] max-w-[60px] px-3 py-2.5 border-b border-primary/20 text-[11px] font-semibold text-white/90 whitespace-nowrap text-center",
                        frozenHeaderClasses,
                        dragClasses
                    )}
                    {...dragProps}
                >
                    Image
                </th>
            );
        }

        if (col.id === 'asset') {
            return (
                <th
                    key={col.id}
                    style={thStickyStyle}
                    className={cn(
                        "w-[160px] min-w-[160px] max-w-[160px] px-3 py-2.5 border-b border-primary/20 text-[11px] font-semibold text-white/90 whitespace-nowrap",
                        frozenHeaderClasses,
                        dragClasses
                    )}
                    {...dragProps}
                >
                    Asset
                </th>
            );
        }

        if (col.id === 'requestNumber') {
            return (
                <th
                    key={col.id}
                    style={thStickyStyle}
                    onClick={() => {
                        if (sortBy === 'requestNumber') {
                            setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
                        } else {
                            setSortBy('requestNumber');
                            setSortOrder('desc');
                        }
                    }}
                    className={cn(
                        "px-3 py-2.5 border-b border-primary/20 text-[11px] font-semibold text-white/90 whitespace-nowrap cursor-pointer hover:bg-white/10 transition-colors select-none",
                        frozenHeaderClasses,
                        dragClasses
                    )}
                    title="Click to sort by continuous numeric serial"
                    {...dragProps}
                >
                    <div className="flex items-center gap-1.5">
                        <span>{col.label}</span>
                        {sortBy === 'requestNumber' && (
                            <span className="text-[11px] text-white/80">{sortOrder === 'asc' ? '▲' : '▼'}</span>
                        )}
                    </div>
                </th>
            );
        }

        return (
            <th
                key={col.id}
                style={thStickyStyle}
                className={cn(
                    "px-3 py-2.5 border-b border-primary/20 text-[11px] font-semibold text-white/90 whitespace-nowrap",
                    ['workOrder', 'tasks', 'condition', 'status', 'priority'].includes(col.id) && "text-center",
                    col.id === 'tasks' && "w-[90px] min-w-[90px] max-w-[90px]",
                    frozenHeaderClasses,
                    dragClasses
                )}
                {...dragProps}
            >
                {col.label}
            </th>
        );
    };

    const renderTableCell = (col: { id: string; label: string; locked?: boolean; isCustom?: boolean }, request: any, colIdx: number) => {
        const isFrozen = colIdx < tableFreezeCount;
        const isLastFrozen = isFrozen && (colIdx === tableFreezeCount - 1 || colIdx === activeVisibleColumns.length - 1);
        const leftOffset = isFrozen ? getColLeftOffset(colIdx) : undefined;
        const leftClass = isFrozen ? (
            leftOffset === 48 ? "left-12" :
            leftOffset === 238 ? "left-[238px]" :
            leftOffset === 298 ? "left-[298px]" :
            `left-[${leftOffset}px]`
        ) : undefined;

        const cellStickyClasses = isFrozen ? cn(
            "sticky z-10 bg-card group-hover:bg-muted transition-colors",
            leftClass,
            isLastFrozen && "shadow-[2px_0_4px_-1px_rgba(0,0,0,0.06)] border-r border-border/50"
        ) : "";

        const cellStickyStyle: React.CSSProperties = isFrozen && leftOffset !== undefined ? {
            left: `${leftOffset}px`
        } : {};

        switch (col.id) {
            case 'title':
                return (
                    <td
                        key={col.id}
                        style={cellStickyStyle}
                        className={cn(
                            "w-[190px] min-w-[190px] max-w-[190px] px-3 py-2.5 transition-colors",
                            cellStickyClasses
                        )}
                    >
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                setSelectedRequestId(request.id);
                                setIsDetailModalOpen(true);
                            }}
                            aria-label="View request details"
                            className="w-full max-w-[166px] overflow-hidden text-left block group/title cursor-pointer focus:outline-none"
                        >
                            <span className="font-mono text-xs font-semibold text-foreground group-hover/title:text-primary transition-colors tracking-tight block truncate max-w-[166px]">
                                {formatRequestCode(request)}
                            </span>
                            <span className="text-[13px] text-muted-foreground group-hover/title:text-primary group-hover/title:underline transition-colors block truncate max-w-[166px]">
                                {request.title || (request as any).problem}
                            </span>
                        </button>
                    </td>
                );

            case 'image':
                return (
                    <td
                        key={col.id}
                        style={cellStickyStyle}
                        className={cn(
                            "w-[60px] min-w-[60px] max-w-[60px] px-3 py-2.5 transition-colors",
                            cellStickyClasses
                        )}
                    >
                        {request.imageUrl ? (
                            <button
                                type="button"
                                onMouseEnter={(e) => {
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    setHoveredThumbnail({
                                        url: getFileUrl(request.imageUrl),
                                        title: `${formatRequestCode(request)} — ${request.title || 'Request Image'}`,
                                        subtitle: [request.asset?.name, request.location?.name].filter(Boolean).join(' • ') || undefined,
                                        rect: {
                                            top: rect.top,
                                            bottom: rect.bottom,
                                            left: rect.left,
                                            right: rect.right,
                                        },
                                    });
                                }}
                                onMouseLeave={() => setHoveredThumbnail(null)}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setHoveredThumbnail(null);
                                    setViewerImage({
                                        url: getFileUrl(request.imageUrl),
                                        title: `${formatRequestCode(request)} — ${request.title || 'Request Image'}`,
                                        subtitle: [request.asset?.name, request.location?.name].filter(Boolean).join(' • ') || undefined,
                                    });
                                }}
                                title="Hover to preview • Click to view full size"
                                aria-label={`View image for ${request.title || formatRequestCode(request)}`}
                                className="relative w-8 h-8 rounded overflow-hidden bg-muted group/img cursor-pointer hover:ring-2 hover:ring-primary/50 transition-all block focus:outline-none focus:ring-2 focus:ring-primary/50"
                            >
                                <img 
                                    src={getFileUrl(request.imageUrl)} 
                                    alt={request.title || 'Request Image'} 
                                    className="w-full h-full object-cover group-hover/img:scale-110 transition-transform" 
                                    onError={(e) => {
                                        e.currentTarget.style.display = 'none';
                                        const fallback = e.currentTarget.parentElement?.querySelector('.fallback-box');
                                        if (fallback) {
                                            fallback.classList.remove('hidden');
                                            fallback.classList.add('flex');
                                        }
                                    }}
                                />
                                <div className="fallback-box hidden w-full h-full items-center justify-center text-gray-400">
                                    <Camera className="w-3.5 h-3.5" />
                                </div>
                            </button>
                        ) : (
                            <div className="w-8 h-8 rounded border border-gray-100 bg-muted/50 flex items-center justify-center text-gray-300 shrink-0">
                                <Camera className="w-3.5 h-3.5" />
                            </div>
                        )}
                    </td>
                );

            case 'asset':
                return (
                    <td
                        key={col.id}
                        style={cellStickyStyle}
                        className={cn(
                            "w-[160px] min-w-[160px] max-w-[160px] px-3 py-2.5 transition-colors",
                            cellStickyClasses
                        )}
                    >
                        {request.asset?.id || request.assetId ? (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    const targetAssetId = request.asset?.id || request.assetId;
                                    const cachedAsset = (assets || []).find((a: any) => a.id === targetAssetId);
                                    setPreviewAsset({
                                        id: targetAssetId,
                                        summary: cachedAsset || request.asset,
                                    });
                                }}
                                title={`Preview asset: ${request.asset?.name || 'Asset'}`}
                                data-hover-tooltip={`Asset: ${request.asset?.name || 'Asset'}${request.asset?.categoryRef?.name ? ` • Category: ${request.asset.categoryRef.name}` : ''} (Click to preview details)`}
                                className="max-w-[136px] inline-flex items-center gap-1.5 text-[13px] text-foreground/85 hover:text-primary font-medium group/asset cursor-pointer text-left focus:outline-none"
                            >
                                <Box className="w-3.5 h-3.5 text-primary/70 group-hover/asset:text-primary shrink-0 transition-colors" />
                                <span className="truncate group-hover/asset:underline">
                                    {request.asset?.name || 'View Asset'}
                                </span>
                            </button>
                        ) : (
                            <div className="max-w-[136px] truncate text-[13px] text-muted-foreground/70 font-medium">
                                None
                            </div>
                        )}
                    </td>
                );

            case 'condition':
                return (
                    <td key={col.id} style={cellStickyStyle} className={cn("px-3 py-2.5 text-center", cellStickyClasses)}>
                        {request.condition ? (
                            <ConditionBadge condition={request.condition} withHoverTooltip className="w-[116px]" />
                        ) : (
                            <span className="text-sm text-gray-400">—</span>
                        )}
                    </td>
                );

            case 'status':
                return (
                    <td key={col.id} style={cellStickyStyle} className={cn("px-3 py-2.5 text-center", cellStickyClasses)}>
                        {(() => {
                            const normalizedStage = String(request.status || 'TO_ACKNOWLEDGE').toUpperCase();
                            const meta = REQUEST_STATUS_META[normalizedStage] || REQUEST_STATUS_META.TO_ACKNOWLEDGE;
                            const stageHoverText = [
                                meta.description,
                                meta.movedBy ? `Moved here by: ${meta.movedBy}` : '',
                                request.cancellationReason ? `Reason: ${request.cancellationReason}` : '',
                            ]
                                .filter(Boolean)
                                .join(' • ');
                            return (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setStatusPreviewRequest(request);
                                    }}
                                    data-hover-tooltip={stageHoverText}
                                    className={cn(
                                        "w-[132px] h-6 inline-flex items-center justify-center text-center px-2 rounded-md text-[11px] font-bold border cursor-pointer hover:ring-2 hover:ring-primary/30 transition-all focus:outline-none focus:ring-2 focus:ring-primary/40 whitespace-nowrap",
                                        meta.badgeClass
                                    )}
                                >
                                    {meta.label || request.status}
                                </button>
                            );
                        })()}
                    </td>
                );

            case 'woStatus':
                return (
                    <td key={col.id} style={cellStickyStyle} className={cn("px-3 py-2.5 text-[13px] text-gray-600", cellStickyClasses)}>
                        {isProgressVisibleForStage(request.status) && request.workOrder ? (
                            (() => {
                                const progressLabel = request.workOrder.progress || 'Yet to Attend';
                                const progressMeta = findProgressOptionMeta(progressLabel, progressOptions);
                                return (
                                    <span
                                        data-hover-tooltip={progressMeta?.description || `Work Order status: ${request.workOrder.status || 'OPEN'}`}
                                        className="text-[11px] font-bold text-foreground/90 whitespace-nowrap inline-block"
                                    >
                                        {progressLabel}
                                    </span>
                                );
                            })()
                        ) : (
                            <span
                                data-hover-tooltip="Progress applies only while Stage is Allocated or Partly Resolved"
                                className="text-muted-foreground/70 font-medium"
                            >
                                —
                            </span>
                        )}
                    </td>
                );

            case 'priority':
                return (
                    <td key={col.id} style={cellStickyStyle} className={cn("px-3 py-2.5 text-center", cellStickyClasses)}>
                        <PriorityBadge priority={request.priority || 'NONE'} className="w-[96px]" />
                    </td>
                );

            case 'assignedTo':
                return (
                    <td key={col.id} style={cellStickyStyle} className={cn("px-3 py-2.5", cellStickyClasses)}>
                        {request.workOrder?.assignedTo?.user?.name ? (
                            <div className="flex items-center gap-2">
                                <div className="w-6 h-6 rounded-full bg-primary/10 border border-primary/10 flex items-center justify-center text-[11px] font-bold text-primary/90 shrink-0">
                                    {request.workOrder.assignedTo.user.name.charAt(0)}
                                </div>
                                <span className="text-sm font-medium text-foreground/90 truncate max-w-[120px]">
                                    {request.workOrder.assignedTo.user.name}
                                </span>
                            </div>
                        ) : <span className="text-gray-400">-</span>}
                    </td>
                );

            case 'submittedBy':
                return (
                    <td key={col.id} style={cellStickyStyle} className={cn("px-3 py-2.5", cellStickyClasses)}>
                        {request.guestName && request.requester?.user?.name && request.guestName.toLowerCase().trim() !== request.requester.user.name.toLowerCase().trim() ? (
                            <div className="flex flex-col min-w-0" title={`Original Submitter: ${request.guestName}\nCurrent In-Charge: ${request.requester.user.name}`}>
                                <span className="text-sm font-semibold text-gray-900 truncate max-w-[140px]">
                                    {request.guestName}
                                </span>
                                <span className="text-[11px] font-medium text-indigo-600 truncate max-w-[140px] flex items-center gap-1">
                                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0 inline-block"></span>
                                    Transferred to {request.requester.user.name}
                                </span>
                            </div>
                        ) : (
                            <span className="text-sm text-gray-600 truncate max-w-[120px] inline-block">
                                {request.guestName || request.requester?.user?.name || <span className="text-gray-400">-</span>}
                            </span>
                        )}
                    </td>
                );

            case 'submittedDate':
                return (
                    <td key={col.id} style={cellStickyStyle} className={cn("px-3 py-2.5 text-[13px] font-medium text-gray-600 whitespace-nowrap", cellStickyClasses)}>
                        {new Intl.DateTimeFormat('en-US', { month: '2-digit', day: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(request.createdAt))}
                    </td>
                );

            case 'category':
                return (
                    <td key={col.id} style={cellStickyStyle} className={cn("px-3 py-2.5", cellStickyClasses)}>
                        <span className="text-sm text-gray-600 truncate max-w-[160px] inline-block">
                            {request.asset?.categoryRef?.name || <span className="text-gray-400">-</span>}
                        </span>
                    </td>
                );

            case 'workOrder':
                return (
                    <td key={col.id} style={cellStickyStyle} className={cn("px-3 py-2.5 text-center", cellStickyClasses)}>
                        {request.workOrder?.id ? (
                            <button className="text-sm font-semibold text-primary hover:text-indigo-800 hover:underline">
                                {formatRequestCode(request)}
                            </button>
                        ) : <span className="text-gray-400">-</span>}
                    </td>
                );

            case 'additionalWorkers':
                return (
                    <td key={col.id} style={cellStickyStyle} className={cn("px-3 py-2.5", cellStickyClasses)}>
                        {request.workOrder?.technicians?.length > 1 ? (
                            <div className="flex items-center">
                                <div className="flex -space-x-1.5">
                                    {request.workOrder.technicians.slice(1, 4).map((tech: any, i: number) => (
                                        <div key={i} className="w-6 h-6 rounded-full bg-muted border-2 border-white flex items-center justify-center text-[11px] font-bold text-slate-600" title={tech.user?.user?.name}>
                                            {tech.user?.user?.name?.charAt(0)}
                                        </div>
                                    ))}
                                </div>
                                {request.workOrder.technicians.length > 4 && (
                                    <span className="text-xs font-bold text-gray-400 ml-2">+{request.workOrder.technicians.length - 4}</span>
                                )}
                            </div>
                        ) : <span className="text-gray-400">-</span>}
                    </td>
                );

            case 'team':
                return (
                    <td key={col.id} style={cellStickyStyle} className={cn("px-3 py-2.5 text-[13px] text-gray-600", cellStickyClasses)}>
                        <span className="truncate max-w-[160px] inline-block">
                            {request.workOrder?.assignedTeam?.name || <span className="text-gray-400">-</span>}
                        </span>
                    </td>
                );

            case 'location':
                return (
                    <td key={col.id} style={cellStickyStyle} className={cn("px-3 py-2.5", cellStickyClasses)}>
                        {request.location?.name ? (
                            <span 
                                data-hover-tooltip={`Location: ${request.location.name}${request.location.address ? ` • Address: ${request.location.address}` : ''}`}
                                className="text-sm text-gray-600 hover:text-primary transition-colors truncate max-w-[160px] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                                <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span className="truncate">{request.location.name}</span>
                            </span>
                        ) : (
                            <span className="text-gray-400">-</span>
                        )}
                    </td>
                );

            case 'tasks':
                return (
                    <td key={col.id} style={cellStickyStyle} className={cn("px-3 py-2.5 text-center", cellStickyClasses)}>
                        {request.workOrder?.checklist?.items?.length ? (
                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-muted text-xs font-bold text-foreground/90 border border-border">
                                {request.workOrder.checklist.items.length}
                            </span>
                        ) : <span className="text-gray-400">-</span>}
                    </td>
                );

            case 'department':
            case 'col_department':
                return (
                    <td key={col.id} style={cellStickyStyle} className={cn("px-3 py-2.5 text-[13px] text-gray-600", cellStickyClasses)}>
                        <span className="truncate max-w-[160px] inline-block font-medium">
                            {request.department?.name || request.department?.code || <span className="text-gray-400">-</span>}
                        </span>
                    </td>
                );

            case 'description':
            case 'col_description':
                return (
                    <td key={col.id} style={cellStickyStyle} className={cn("px-3 py-2.5 text-[13px] text-gray-600", cellStickyClasses)}>
                        {request.description ? (
                            <span className="truncate max-w-[200px] inline-block font-medium" title={request.description}>
                                {request.description}
                            </span>
                        ) : <span className="text-gray-400">-</span>}
                    </td>
                );

            case 'relatedRequest':
            case 'relatedRequestNumber':
            case 'col_relatedRequest': {
                const relNum = request.relatedRequestNumber || request.relatedRequest?.requestNumber;
                return (
                    <td key={col.id} style={cellStickyStyle} className={cn("px-3 py-2.5 text-[13px]", cellStickyClasses)}>
                        {relNum ? (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    if (request.relatedRequestId || request.relatedRequest?.id) {
                                        setSelectedRequestId(request.relatedRequestId || request.relatedRequest?.id);
                                        setIsDetailModalOpen(true);
                                    }
                                }}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-900/50 border border-amber-300 dark:border-amber-700/60 text-xs font-semibold transition-colors cursor-pointer"
                                title="Click to view related past request"
                            >
                                <Link2 className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                                <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400">Repeat:</span>
                                <span>{relNum}</span>
                            </button>
                        ) : (
                            <span className="text-gray-400">—</span>
                        )}
                    </td>
                );
            }

            default:
                return (
                    <td key={col.id} style={cellStickyStyle} className={cn("px-3 py-2.5 text-[13px] text-gray-600", cellStickyClasses)}>
                        <span className="truncate max-w-[160px] inline-block font-medium">
                            {renderCustomCell(request, col)}
                        </span>
                    </td>
                );
        }
    };

    const { workflows, deleteWorkflow, updateWorkflow } = useWorkflows();

    // Form State
    const [formData, setFormData] = useState({
        title: '',
        problem: '',
        description: '',
        locationId: '',
        assetId: '',
        departmentId: '',
        priority: 'MEDIUM',
        condition: '',
        departmentLocationId: '',
        relatedRequestNumber: '',
        relatedRequestId: '',
    });

    // Automatically resolve department from selected asset in Create Request modal
    const selectedCreateAsset = useMemo(() => {
        if (!formData.assetId) return null;
        return (assets || []).find((a: any) => a.id === formData.assetId) || null;
    }, [formData.assetId, assets]);

    const selectedAssetDepartment = useMemo(() => {
        if (!selectedCreateAsset) return null;
        const nonMaintDepts = (departments || []).filter((d: any) => !d.isMaintenance && d.isActive !== false);

        // 1. Direct locationId link on Department
        if (selectedCreateAsset.locationId) {
            const byLocId = nonMaintDepts.find((d: any) => d.locationId === selectedCreateAsset.locationId);
            if (byLocId) return byLocId;
        }

        // 2. Match by asset's location name or code
        const locName = String(selectedCreateAsset.location?.name || '').trim().toLowerCase();
        if (locName) {
            const byName = nonMaintDepts.find((d: any) => {
                const dName = String(d.name || '').trim().toLowerCase();
                const dCode = String(d.code || '').trim().toLowerCase();
                return dName === locName || dCode === locName || locName.includes(dName) || dName.includes(locName);
            });
            if (byName) return byName;
        }

        // 3. Match against location hierarchy (parent location department if asset is in a sub-location)
        if (selectedCreateAsset.locationId) {
            const locObj = (locations || []).find((l: any) => l.id === selectedCreateAsset.locationId);
            if (locObj?.parentId) {
                const parentDept = nonMaintDepts.find((d: any) => d.locationId === locObj.parentId);
                if (parentDept) return parentDept;
                const parentLoc = (locations || []).find((l: any) => l.id === locObj.parentId);
                if (parentLoc?.name) {
                    const pName = String(parentLoc.name).trim().toLowerCase();
                    const byParentName = nonMaintDepts.find((d: any) => {
                        const dName = String(d.name || '').trim().toLowerCase();
                        return dName === pName || pName.includes(dName);
                    });
                    if (byParentName) return byParentName;
                }
            }
        }

        return null;
    }, [selectedCreateAsset, departments, locations]);

    const displayedDepartmentName = useMemo(() => {
        if (!selectedCreateAsset) return '';
        if (selectedAssetDepartment?.name) {
            return selectedAssetDepartment.name;
        }
        if (selectedCreateAsset?.location?.name) {
            return selectedCreateAsset.location.name;
        }
        if (selectedCreateAsset?.locationId) {
            const locObj = (locations || []).find((l: any) => l.id === selectedCreateAsset.locationId);
            if (locObj?.name) return locObj.name;
        }
        return '';
    }, [selectedAssetDepartment, selectedCreateAsset, locations]);

    const resolvedDepartmentId = useMemo(() => {
        if (!selectedCreateAsset) return '';
        if (selectedAssetDepartment?.id) {
            return selectedAssetDepartment.id;
        }
        if (formData.departmentId) {
            return formData.departmentId;
        }
        return '';
    }, [selectedCreateAsset, selectedAssetDepartment, formData.departmentId]);

    const handleDeletePortal = (portalId: string) => {
        if (window.confirm('Are you sure you want to delete this Request Portal?')) {
            const updatedPortals = requestPortals.filter(p => p.id !== portalId);
            setRequestPortals(updatedPortals);
            updateSettings.mutate({ fieldSettings, formTasks, requestPortals: updatedPortals });
        }
    };

    const handleCreatePortal = () => {
        if (!portalFormData.name.trim() || !portalFormData.customUrl.trim()) {
            toast.error('Portal Name and Custom URL are required');
            return;
        }

        const formattedUrl = portalFormData.customUrl.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-').replace(/-+/g, '-');
        const newPortal = {
            id: Math.random().toString(36).substring(2, 9),
            name: portalFormData.name.trim(),
            customUrl: formattedUrl,
            type: portalFormData.type,
            options: portalFormData.options,
            customFields: portalFormData.customFields,
            createdAt: new Date().toISOString()
        };

        if (requestPortals.some(p => p.customUrl === newPortal.customUrl)) {
            toast.error('A portal with this custom URL already exists');
            return;
        }

        const updatedPortals = [...requestPortals, newPortal];
        setRequestPortals(updatedPortals);
        updateSettings.mutate({ fieldSettings, formTasks, requestPortals: updatedPortals }, {
            onSuccess: () => {
                setIsCreatePortalModalOpen(false);
                setPortalFormData({
                    name: '',
                    customUrl: '',
                    type: 'general',
                    options: {
                        attachments: { enabled: true, required: false },
                        location: { enabled: true, required: false },
                        asset: { enabled: true, required: false }
                    },
                    customFields: []
                });
                toast.success('Request portal created successfully');
            }
        });
    };
    const [taskResponses, setTaskResponses] = useState<Record<string, any>>({});

    const toggleTaskResponse = (taskId: string) => {
        setTaskResponses(prev => ({
            ...prev,
            [taskId]: !prev[taskId]
        }));
    };
    const [selectedImage, setSelectedImage] = useState<File | null>(null);
    const [selectedDocument, setSelectedDocument] = useState<File | null>(null);

    const [fieldSettings, setFieldSettings] = useState<Record<string, { create: string, approve: string }>>({
        title: { create: 'Required', approve: 'Required' },
        description: { create: 'Optional', approve: 'Optional' },
        priority: { create: 'Optional', approve: 'Optional' },
        condition: { create: 'Optional', approve: 'Optional' },
        department: { create: 'Optional', approve: 'Optional' },
        images: { create: 'Optional', approve: 'Optional' },
        dueDate: { create: 'Hidden', approve: 'Optional' },
        category: { create: 'Hidden', approve: 'Optional' },
        location: { create: 'Hidden', approve: 'Optional' },
        asset: { create: 'Required', approve: 'Optional' },
        worker: { create: 'Hidden', approve: 'Optional' },
        team: { create: 'Hidden', approve: 'Optional' },
        files: { create: 'Optional', approve: 'Optional' },
        additional: { create: 'Hidden', approve: 'Optional' },
        start: { create: 'Hidden', approve: 'Optional' },
        duration: { create: 'Hidden', approve: 'Optional' },
        checklists: { create: 'Hidden', approve: 'Optional' },
        signature: { create: 'Hidden', approve: 'Optional' }
    });
    const [formTasks, setFormTasks] = useState<Array<{ 
        id: string, 
        label: string, 
        type: string, 
        isRequired: boolean 
    }>>([]);

    const missingRequiredFields = useMemo(() => {
        const missing: string[] = [];
        if (!formData.assetId) missing.push('Machine');
        if (!formData.condition) missing.push('Condition');
        if (!formData.title?.trim() && !formData.problem?.trim()) missing.push('Problem');
        if (formTasks.some(t => t.isRequired && (taskResponses[t.id] === undefined || taskResponses[t.id] === null || taskResponses[t.id] === false || taskResponses[t.id] === ''))) {
            missing.push('Checklist tasks');
        }
        return missing;
    }, [formData.assetId, formData.condition, formData.title, formTasks, taskResponses]);
    

    const requests = Array.isArray(requestsData) ? requestsData : (requestsData as any)?.items || [];
    const totalRequests = (requestsData as any)?.total || requests.length;

    const assetPreviousRequests = useMemo(() => {
        if (!formData.assetId || !requests) return [];
        return (requests as any[]).filter((r: any) =>
            (r.assetId === formData.assetId || r.asset?.id === formData.assetId) &&
            Boolean(r.requestNumber)
        );
    }, [formData.assetId, requests]);

    const PriorityWeights: Record<string, number> = {
        HIGH: 3,
        MEDIUM: 2,
        LOW: 1,
        CRITICAL: 4,
        NONE: 0
    };

    const ConditionWeights: Record<string, number> = {
        BREAKDOWN: 5,
        UNSAFE: 4,
        DEGRADED: 3,
        INTERMITTENT: 2,
        RUNNING_OK: 1
    };

    const StageWeights: Record<string, number> = {
        TO_ACKNOWLEDGE: 8,
        PENDING: 8,
        TO_ALLOCATE: 7,
        ALLOCATED: 6,
        APPROVED: 6,
        UNDER_OBSERVATION: 5,
        PARTIALLY_CLOSED: 4,
        PARTLY_RESOLVED: 4,
        RESOLVED: 3,
        CLOSED: 2,
        CANCELLED: 1,
        REJECTED: 1
    };

    const sortedRequests = useMemo(() => {
        let result = [...requests];
        
        // Lifecycle Scope: Open (default) / Closed / All
        // Open strictly shows everything except Closed and Cancelled (and legacy Rejected)
        if (lifecycleScope === 'OPEN') {
            result = result.filter((r: any) => {
                const st = String(r.status || '').toUpperCase();
                return st !== 'CLOSED' && st !== 'CANCELLED' && st !== 'REJECTED';
            });
        } else if (lifecycleScope === 'CLOSED') {
            result = result.filter((r: any) => {
                const st = String(r.status || '').toUpperCase();
                return st === 'CLOSED' || st === 'CANCELLED' || st === 'REJECTED';
            });
        }
        // ALL shows everything

        // Period Filter on Raised On: From – To (picked from calendar)
        if (filterPeriodFrom || filterPeriodTo) {
            result = result.filter((r: any) => {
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

        // Condition Filter
        if (selectedConditions.length > 0) {
            result = result.filter((r: any) => {
                const cond = String(r.condition || '').toUpperCase();
                return selectedConditions.includes(cond);
            });
        }

        // Priority Filter
        if (selectedPriorities.length > 0) {
            result = result.filter((r: any) => {
                const prio = String(r.priority || 'NONE').toUpperCase();
                return selectedPriorities.includes(prio);
            });
        }

        // Department Filter
        if (filterDepartmentId !== 'All') {
            result = result.filter((r: any) => 
                r.departmentId === filterDepartmentId || 
                r.department?.id === filterDepartmentId || 
                r.locationId === filterDepartmentId
            );
        }

        // Progress Filter
        if (filterProgress !== 'All') {
            result = result.filter((r: any) => {
                const prog = String(r.workOrder?.progress || r.workOrder?.status || '').toUpperCase();
                return prog === filterProgress.toUpperCase();
            });
        }

        // Category Filter
        if (filterCategory !== 'All') {
            result = result.filter((r: any) => 
                r.asset?.categoryId === filterCategory || 
                r.asset?.categoryRef?.id === filterCategory || 
                (r.asset?.categoryRef?.name || '').toLowerCase() === filterCategory.toLowerCase()
            );
        }

        // Team Filter
        if (filterTeam !== 'All') {
            result = result.filter((r: any) => 
                r.workOrder?.assignedTeamId === filterTeam || 
                r.workOrder?.assignedTeam?.id === filterTeam || 
                (r.workOrder?.assignedTeam?.name || '').toLowerCase() === filterTeam.toLowerCase()
            );
        }

        // Specific Column Filter Values from Column List
        for (const [colId, valRaw] of Object.entries(columnFilterValues)) {
            if (!valRaw || !valRaw.trim()) continue;
            const val = valRaw.toLowerCase().trim();
            result = result.filter((r: any) => {
                switch (colId) {
                    case 'title':
                        return (r.title || '').toLowerCase().includes(val) || formatRequestCode(r).toLowerCase().includes(val);
                    case 'submittedBy':
                        return `${r.guestName || ''} ${r.requester?.user?.name || ''} ${r.requester?.user?.email || ''}`.toLowerCase().includes(val);
                    case 'submittedDate': {
                        const dateStr = r.createdAt ? new Intl.DateTimeFormat('en-US', { month: '2-digit', day: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(r.createdAt)) : '';
                        return dateStr.toLowerCase().includes(val) || String(r.createdAt || '').toLowerCase().includes(val);
                    }
                    case 'workOrder':
                        return (r.workOrder?.workOrderNo || r.workOrder?.id || '').toLowerCase().includes(val);
                    case 'additionalWorkers':
                        return (r.workOrder?.technicians || []).some((w: any) => (w.user?.user?.name || '').toLowerCase().includes(val));
                    case 'tasks':
                        return String(r.workOrder?.checklist?.items?.length || 0).includes(val);
                    case 'relatedRequest':
                    case 'relatedRequestNumber':
                        return (r.relatedRequestNumber || r.relatedRequest?.requestNumber || '').toLowerCase().includes(val);
                    case 'description':
                        return (r.description || '').toLowerCase().includes(val);
                    default: {
                        if (r[colId] !== undefined && r[colId] !== null) {
                            return String(r[colId]).toLowerCase().includes(val);
                        }
                        return JSON.stringify(r).toLowerCase().includes(val);
                    }
                }
            });
        }
        
        // Advanced Filters
        if (activeFilters.length > 0) {
            result = result.filter((r: any) => {
                return activeFilters.every(f => {
                    if (!f.value || !f.value.trim()) return true;
                    const val = f.value.toLowerCase().trim();
                    const field = (f.field || '').toLowerCase().trim();
                    switch (field) {
                        case 'title': return (r.title || '').toLowerCase().includes(val) || formatRequestCode(r).toLowerCase().includes(val);
                        case 'asset': return (r.asset?.name || '').toLowerCase().includes(val);
                        case 'condition': {
                            const condMeta = getRequestConditionMeta(r.condition);
                            return (r.condition || '').toLowerCase().includes(val) || (condMeta?.label || '').toLowerCase().includes(val);
                        }
                        case 'stage':
                        case 'status': {
                            const metaLabel = REQUEST_STATUS_META[String(r.status || '').toUpperCase()]?.label || '';
                            return (r.status || '').toLowerCase().includes(val) || metaLabel.toLowerCase().includes(val);
                        }
                        case 'progress':
                        case 'wo status':
                        case 'work order status': {
                            const prog = r.workOrder?.progress || r.workOrder?.status || '';
                            return prog.toLowerCase().includes(val);
                        }
                        case 'category': return (r.asset?.categoryRef?.name || '').toLowerCase().includes(val);
                        case 'submitted by':
                        case 'raised by': return `${r.guestName || ''} ${r.requester?.user?.name || ''} ${r.requester?.user?.email || ''}`.toLowerCase().includes(val);
                        case 'period':
                        case 'period (raised on)':
                        case 'raised on':
                        case 'submitted date':
                        case 'created at': {
                            if (typeof f.value === 'object' && f.value !== null) {
                                const { from, to } = f.value;
                                if (!from && !to) return true;
                                if (!r.createdAt) return false;
                                const d = new Date(r.createdAt);
                                if (isNaN(d.getTime())) return false;
                                if (from) {
                                    const start = new Date(`${from}T00:00:00`);
                                    if (d < start) return false;
                                }
                                if (to) {
                                    const end = new Date(`${to}T23:59:59.999`);
                                    if (d > end) return false;
                                }
                                return true;
                            }
                            const dateStr = r.createdAt ? new Intl.DateTimeFormat('en-US', { month: '2-digit', day: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(r.createdAt)) : '';
                            return dateStr.toLowerCase().includes(val) || String(r.createdAt || '').toLowerCase().includes(val);
                        }
                        case 'priority': return (r.priority || '').toLowerCase().includes(val);
                        case 'assigned to': return (r.workOrder?.assignedTo?.user?.name || '').toLowerCase().includes(val);
                        case 'team': return (r.workOrder?.assignedTeam?.name || '').toLowerCase().includes(val);
                        case 'location': return (r.location?.name || '').toLowerCase().includes(val);
                        case 'additional workers': return (r.workOrder?.technicians || []).some((w: any) => (w.user?.user?.name || '').toLowerCase().includes(val));
                        case 'work order': return (r.workOrder?.workOrderNo || r.workOrder?.id || '').toLowerCase().includes(val);
                        case 'tasks': {
                            const count = String(r.workOrder?.checklist?.items?.length || 0);
                            return count.includes(val);
                        }
                        case 'department': return (r.department?.name || r.department?.code || '').toLowerCase().includes(val);
                        case 'related request':
                        case 'related request #':
                        case 'related request number':
                        case 'relatedrequest': return (r.relatedRequestNumber || r.relatedRequest?.requestNumber || '').toLowerCase().includes(val);
                        case 'description': return (r.description || '').toLowerCase().includes(val);
                        case 'request #':
                        case 'request number':
                        case 'id': return (r.requestNumber || r.id || '').toLowerCase().includes(val) || formatRequestCode(r).toLowerCase().includes(val);
                        default: {
                            const keyCamel = f.field.replace(/(?:^\w|[A-Z]|\b\w)/g, (word: string, index: number) => index === 0 ? word.toLowerCase() : word.toUpperCase()).replace(/\s+/g, '');
                            if (r[keyCamel] !== undefined && r[keyCamel] !== null) {
                                return String(r[keyCamel]).toLowerCase().includes(val);
                            }
                            if (r[f.field] !== undefined && r[f.field] !== null) {
                                return String(r[f.field]).toLowerCase().includes(val);
                            }
                            return JSON.stringify(r).toLowerCase().includes(val);
                        }
                    }
                });
            });
        }

        if (sortBy === 'priority') {
            result.sort((a, b) => {
                const weightA = PriorityWeights[a.priority?.toUpperCase() || 'NONE'] ?? 0;
                const weightB = PriorityWeights[b.priority?.toUpperCase() || 'NONE'] ?? 0;
                return sortOrder === 'desc' ? weightB - weightA : weightA - weightB;
            });
        } else if (sortBy === 'condition') {
            result.sort((a, b) => {
                const weightA = ConditionWeights[a.condition?.toUpperCase() || ''] ?? 0;
                const weightB = ConditionWeights[b.condition?.toUpperCase() || ''] ?? 0;
                return sortOrder === 'desc' ? weightB - weightA : weightA - weightB;
            });
        } else if (sortBy === 'status' || sortBy === 'stage') {
            result.sort((a, b) => {
                const weightA = StageWeights[a.status?.toUpperCase() || ''] ?? 0;
                const weightB = StageWeights[b.status?.toUpperCase() || ''] ?? 0;
                return sortOrder === 'desc' ? weightB - weightA : weightA - weightB;
            });
        } else if (sortBy === 'asset') {
            result.sort((a, b) => {
                const comp = (a.asset?.name || '').localeCompare(b.asset?.name || '');
                return sortOrder === 'desc' ? -comp : comp;
            });
        } else if (sortBy === 'category') {
            result.sort((a, b) => {
                const comp = (a.asset?.categoryRef?.name || a.category || '').localeCompare(b.asset?.categoryRef?.name || b.category || '');
                return sortOrder === 'desc' ? -comp : comp;
            });
        } else if (sortBy === 'requestNumber' || sortBy === 'serial' || sortBy === 'id') {
            result.sort((a, b) => {
                const numA = getRequestNumericSerial(a);
                const numB = getRequestNumericSerial(b);
                if (numA !== numB) {
                    return sortOrder === 'desc' ? numB - numA : numA - numB;
                }
                const comp = String(a.requestNumber || a.id || '').localeCompare(String(b.requestNumber || b.id || ''));
                return sortOrder === 'desc' ? -comp : comp;
            });
        } else if (sortBy === 'createdAt') {
            result.sort((a, b) => {
                const dateA = new Date(a.createdAt).getTime() || 0;
                const dateB = new Date(b.createdAt).getTime() || 0;
                return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
            });
        }
        
        return result;
    }, [
        requests,
        sortBy,
        sortOrder,
        activeFilters,
        lifecycleScope,
        selectedConditions,
        selectedPriorities,
        filterDepartmentId,
        filterProgress,
        filterCategory,
        filterTeam,
        columnFilterValues,
        filterPeriodFrom,
        filterPeriodTo,
    ]);

    const { openCount, closedCount, totalCount } = useMemo(() => {
        const isTerminal = (status?: string) => ['CLOSED', 'CANCELLED', 'REJECTED'].includes(String(status || '').toUpperCase());
        let open = 0;
        let closed = 0;
        for (const r of requests) {
            if (isTerminal(r.status)) {
                closed++;
            } else {
                open++;
            }
        }
        return {
            openCount: open,
            closedCount: closed,
            totalCount: requests.length
        };
    }, [requests]);

    const handleResetAllFilters = () => {
        setSelectedStatuses([]);
        setSelectedAssetIds([]);
        setSelectedConditions([]);
        setSelectedPriorities([]);
        setSelectedAssigneeIds([]);
        setFilterLocationId('All');
        setFilterDepartmentId('All');
        setFilterProgress('All');
        setFilterCategory('All');
        setFilterTeam('All');
        setFilterPeriodFrom('');
        setFilterPeriodTo('');
        setSearchTerm('');
        setActiveFilters([]);
        setColumnFilterValues({});
        setSortBy('createdAt');
        setSortOrder('desc');
    };

    const { data: usersData } = useUsers();
    const users = (Array.isArray(usersData) ? usersData : (usersData as any)?.items || []) as User[];



    const [requestPortals, setRequestPortals] = useState<any[]>([]);
    const [portalSearchTerm, setPortalSearchTerm] = useState('');

    useEffect(() => {
        if (requestSettings?.fieldSettings) {
            setFieldSettings({
                ...requestSettings.fieldSettings,
                asset: {
                    ...(requestSettings.fieldSettings.asset || {}),
                    create: 'Required',
                    approve: requestSettings.fieldSettings.asset?.approve || 'Optional',
                },
                condition: {
                    ...(requestSettings.fieldSettings.condition || {}),
                    create: 'Required',
                    approve: requestSettings.fieldSettings.condition?.approve || 'Optional',
                },
            });
        }
        if (requestSettings?.formTasks) setFormTasks(requestSettings.formTasks);
        if (requestSettings?.requestPortals) setRequestPortals(requestSettings.requestPortals);
    }, [requestSettings]);

    const { data: dbSettings } = useQuery({
        queryKey: ['settings'],
        queryFn: async () => {
            const response = await api.get('/settings');
            return response.data;
        }
    });

    useEffect(() => {
        if (dbSettings && Array.isArray(dbSettings)) {
            const lang = dbSettings.find((s: any) => s.key === 'general.language')?.value;
            if (lang) setLanguage(lang);
            const df = dbSettings.find((s: any) => s.key === 'general.dateFormat')?.value;
            if (df) setDateFormat(df);
            const curr = dbSettings.find((s: any) => s.key === 'general.currency')?.value;
            if (curr) setCurrency(curr);
            const tz = dbSettings.find((s: any) => s.key === 'general.timezone')?.value;
            if (tz) setTimezone(tz);
        }
    }, [dbSettings]);

    const updateGeneralSettings = useMutation({
        mutationFn: async (settingsToSave: { key: string; value: string }[]) => {
            return Promise.all(
                settingsToSave.map(s => api.post('/settings', s))
            );
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['settings'] });
            toast.success('General Settings updated successfully');
            setView('registry');
        },
        onError: () => {
            toast.error('Failed to update General Settings');
        }
    });

    const updateSettings = useMutation({
        mutationFn: async (vars: any) => {
            const response = await api.patch('/requests/settings', vars);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['request-settings'] });
            toast.success('Configuration Synchronized with Registry');
            setView('registry');
        }
    });

    const createRequest = useMutation({
        mutationFn: async (vars: any) => {
            const data = new FormData();
            const resolvedProblem = vars.title || vars.problem || '';
            data.append('title', resolvedProblem);
            data.append('problem', resolvedProblem);
            
            // Append task/question responses to description
            let finalDescription = vars.description || '';
            if (formTasks.length > 0) {
                finalDescription += '\n\n-- Additional Form Questions & Responses --\n';
                formTasks.forEach(t => {
                    const ans = taskResponses[t.id];
                    const isBool = typeof ans === 'boolean';
                    const displayAns = isBool ? (ans ? 'Yes / Completed' : 'No') : (ans ? String(ans) : 'Not answered');
                    finalDescription += `${t.label}: ${displayAns}\n`;
                });
            }
            
            data.append('description', finalDescription);
            const effectiveDeptId = vars.departmentId || resolvedDepartmentId;
            if (effectiveDeptId) data.append('departmentId', effectiveDeptId);
            const resolvedDeptLocId = vars.departmentLocationId || selectedAssetDepartment?.locationId || requesterDepartmentLocationId;
            const resolvedLocId = vars.locationId || selectedCreateAsset?.locationId || requesterDepartmentLocationId;
            if (resolvedLocId) data.append('locationId', resolvedLocId);
            if (vars.assetId) data.append('assetId', vars.assetId);
            if (vars.priority) data.append('priority', vars.priority);
            if (vars.condition) data.append('condition', vars.condition);
            if (resolvedDeptLocId) data.append('departmentLocationId', resolvedDeptLocId);
            if (vars.relatedRequestNumber) data.append('relatedRequestNumber', vars.relatedRequestNumber);
            if (vars.relatedRequestId) data.append('relatedRequestId', vars.relatedRequestId);
            if (selectedImageFile) data.append('image', selectedImageFile);
            if (selectedDocumentFile) data.append('document', selectedDocumentFile);

            const response = await api.post('/requests', data, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['requests'] });
            setIsCreateModalOpen(false);
            setFormData({ title: '', problem: '', description: '', locationId: '', assetId: '', priority: 'MEDIUM', condition: '', departmentLocationId: '', relatedRequestNumber: '', relatedRequestId: '' });
            setSelectedImageFile(null);
            setSelectedDocumentFile(null);
            toast.success('Signal Transmitted to Engineering');
        },
        onError: (err: any) => {
            const errorMsg = err.response?.data?.message || err.message || 'Transmission Failed';
            toast.error(typeof errorMsg === 'string' ? errorMsg : Array.isArray(errorMsg) ? errorMsg.join(', ') : 'Transmission Failed');
        }
    });

    const acknowledgeRequest = useMutation({
        mutationFn: async (id: string) => {
            const response = await api.post(`/requests/${id}/acknowledge`);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['requests'] });
            toast.success('Request acknowledged — moved to To Allocate');
        },
        onError: (err: any) => {
            const errorMsg = err.response?.data?.message || err.message || 'Acknowledge Failed';
            toast.error(typeof errorMsg === 'string' ? errorMsg : 'Acknowledge Failed');
        }
    });

    const approveRequest = useMutation({
        mutationFn: async ({ id, ...data }: any) => {
            const response = await api.post(`/requests/${id}/approve`, data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['requests'] });
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            handleCloseDetailModal();
            toast.success('Request Allocated: Work Order Created');
        },
        onError: (err: any) => {
            const errorMsg = err.response?.data?.message || err.message || 'Allocation Failed';
            toast.error(typeof errorMsg === 'string' ? errorMsg : Array.isArray(errorMsg) ? errorMsg.join(', ') : 'Allocation Failed');
        }
    });

    const transitionStageRaw = useMutation({
        mutationFn: async ({ id, stage, reason, expectedDate }: { id: string; stage: string; reason?: string; expectedDate?: string }) => {
            const response = await api.patch(`/requests/${id}/stage`, { stage, reason, ...(expectedDate ? { expectedDate } : {}) });
            return response.data;
        },
        onSuccess: (_, variables) => {
            queryClient.invalidateQueries({ queryKey: ['requests'] });
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            setIsCancelling(false);
            setCancelReasonInput('');
            setIsDissatisfied(false);
            setDissatisfiedReasonInput('');
            const label = REQUEST_STATUS_META[variables.stage]?.label || variables.stage;
            toast.success(`Stage updated to ${label}`);
            if (variables.stage === 'CLOSED' || variables.stage === 'CANCELLED') {
                handleCloseDetailModal();
            }
        },
        onError: (err: any) => {
            const errorMsg = err.response?.data?.message || err.message || 'Failed to update stage';
            toast.error(typeof errorMsg === 'string' ? errorMsg : Array.isArray(errorMsg) ? errorMsg.join(', ') : 'Failed to update stage');
        }
    });

    // Partly Resolved = the job is waiting: ask why (and the new expected date) first.
    const [waitingAsk, setWaitingAsk] = useState<{ vars: any; opts?: any } | null>(null);
    const transitionStage = {
        ...transitionStageRaw,
        mutate: (vars: { id: string; stage: string; reason?: string; expectedDate?: string }, opts?: any) => {
            if (vars.stage === 'PARTIALLY_CLOSED' && !vars.reason) {
                setWaitingAsk({ vars, opts });
                return;
            }
            transitionStageRaw.mutate(vars, opts);
        },
    } as typeof transitionStageRaw;
    const waitingDialog = (
        <WaitingStageDialog
            open={!!waitingAsk}
            busy={transitionStageRaw.isPending}
            currentDueDate={(() => {
                const r = waitingAsk ? requests.find((x: any) => x.id === waitingAsk.vars.id) : null;
                return r?.workOrder?.dueDate || r?.dueDate || null;
            })()}
            onCancel={() => setWaitingAsk(null)}
            onConfirm={(reason, expectedDate) => {
                if (!waitingAsk) return;
                transitionStageRaw.mutate({ ...waitingAsk.vars, reason, expectedDate }, waitingAsk.opts);
                setWaitingAsk(null);
            }}
        />
    );

    const rejectRequest = useMutation({
        mutationFn: async (arg: string | { id: string; reason?: string }) => {
            const id = typeof arg === 'string' ? arg : arg.id;
            const reason = typeof arg === 'string' ? undefined : arg.reason;
            const response = await api.post(`/requests/${id}/reject`, reason ? { reason } : {});
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['requests'] });
            setIsCancelling(false);
            setCancelReasonInput('');
            setIsDissatisfied(false);
            setDissatisfiedReasonInput('');
            handleCloseDetailModal();
            toast.success('Request cancelled with record kept');
        },
        onError: (err: any) => {
            const errorMsg = err.response?.data?.message || err.message || 'Failed to cancel request';
            toast.error(typeof errorMsg === 'string' ? errorMsg : 'Failed to cancel request');
        }
    });

    const handleCloseDetailModal = () => {
        setIsDetailModalOpen(false);
        setIsCancelling(false);
        setCancelReasonInput('');
        setIsDissatisfied(false);
        setDissatisfiedReasonInput('');
        if (searchParams.get('id')) {
            const newParams = new URLSearchParams(searchParams);
            newParams.delete('id');
            setSearchParams(newParams);
        }
    };

    const updateRequest = useMutation({
        mutationFn: async ({ id, ...data }: any) => {
            const response = await api.patch(`/requests/${id}`, data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['requests'] });
            handleCloseDetailModal();
            toast.success('Request updated successfully');
        },
        onError: () => toast.error('Failed to update request')
    });

    const deleteRequest = useMutation({
        mutationFn: async (id: string) => {
            const response = await api.delete(`/requests/${id}`);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['requests'] });
            setSelectedRequestIds(prev => prev.filter(reqId => reqId !== selectedRequestId));
            handleCloseDetailModal();
            toast.success('Request deleted successfully');
        },
        onError: (err: any) => {
            const errorMsg = err.response?.data?.message || err.message || 'Failed to delete request';
            toast.error(typeof errorMsg === 'string' ? errorMsg : 'Failed to delete request');
        }
    });

    const bulkDeleteRequests = useMutation({
        mutationFn: async (ids: string[]) => {
            const response = await api.post('/requests/bulk-delete', { ids });
            return response.data;
        },
        onSuccess: (data: any) => {
            queryClient.invalidateQueries({ queryKey: ['requests'] });
            setSelectedRequestIds([]);
            toast.success(data?.message || 'Selected requests deleted successfully');
        },
        onError: (err: any) => {
            const errorMsg = err.response?.data?.message || err.message || 'Failed to delete selected requests';
            toast.error(typeof errorMsg === 'string' ? errorMsg : 'Failed to delete selected requests');
        }
    });

    const handleDeleteSingle = (id: string, title?: string, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        if (window.confirm(`Are you sure you want to delete request "${title || id}"? This action cannot be undone.`)) {
            deleteRequest.mutate(id);
        }
    };

    const handleSelectAll = () => {
        if (sortedRequests.length === 0) return;
        if (selectedRequestIds.length === sortedRequests.length) {
            setSelectedRequestIds([]);
        } else {
            setSelectedRequestIds(sortedRequests.map((r: any) => r.id));
        }
    };

    const handleToggleSelect = (id: string, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        setSelectedRequestIds(prev => 
            prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
        );
    };

    const handleBulkDelete = () => {
        if (selectedRequestIds.length === 0) return;
        if (window.confirm(`Are you sure you want to delete the ${selectedRequestIds.length} selected request(s)? This action cannot be undone.`)) {
            bulkDeleteRequests.mutate(selectedRequestIds);
        }
    };

    const handleExportCSV = () => {
        if (!requests || !requests.length) return;
        const headers = ['Request #', 'Title', 'Description', 'Condition', 'Stage', 'Progress', 'Priority', 'Location', 'Asset', 'Raised On'];
        const csvContent = [
            headers.join(','),
            ...(requests || []).map((req: any) => [
                `"${formatRequestCode(req)}"`,
                `"${(req.title || '').replace(/"/g, '""')}"`,
                `"${(req.description || '').replace(/"/g, '""')}"`,
                `"${getRequestConditionMeta(req.condition)?.label || ''}"`,
                `"${REQUEST_STATUS_META[String(req.status || 'TO_ACKNOWLEDGE').toUpperCase()]?.label || req.status}"`,
                `"${isProgressVisibleForStage(req.status) && req.workOrder ? (req.workOrder.progress || 'Yet to Attend') : '—'}"`,
                `"${req.priority || 'NONE'}"`,
                `"${req.location?.name || 'N/A'}"`,
                `"${req.asset?.name || 'N/A'}"`,
                `"${req.createdAt ? new Date(req.createdAt).toLocaleDateString() : 'N/A'}"`
            ].join(','))
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `CMMS_Requests_${new Date().toISOString().split('T')[0]}.csv`;
        link.click();
    };

    const { data: directSelectedRequest } = useRequest(selectedRequestId || undefined);

    const selectedRequest = useMemo(() => {
        return requests.find((r: any) => r.id === selectedRequestId) || directSelectedRequest;
    }, [requests, selectedRequestId, directSelectedRequest]);
    const normalizedDetailStatus = String(selectedRequest?.status || 'TO_ACKNOWLEDGE').toUpperCase();
    const isFinalizedStage = ['CLOSED', 'CANCELLED', 'REJECTED'].includes(normalizedDetailStatus);
    const isEditableStage = ['TO_ACKNOWLEDGE', 'TO_ALLOCATE', 'PENDING'].includes(normalizedDetailStatus);
    const isReadOnly = isRestrictedRole || !isOwnerOrAdmin || !isEditableStage;
    const currentUserId = user?.id || (() => {
        try {
            const token = localStorage.getItem('token');
            if (token) {
                const payload = JSON.parse(atob(token.split('.')[1]));
                return payload.sub || payload.userId || payload.id;
            }
        } catch (e) {}
        return null;
    })();

    const currentUserOrgId = user?.userOrgId || user?.organizations?.[0]?.id || (() => {
        try {
            const token = localStorage.getItem('token');
            if (token) {
                const payload = JSON.parse(atob(token.split('.')[1]));
                return payload.userOrgId;
            }
        } catch (e) {}
        return null;
    })();

    const currentUserEmail = (user?.email || (() => {
        try {
            const token = localStorage.getItem('token');
            if (token) {
                const payload = JSON.parse(atob(token.split('.')[1]));
                return payload.email;
            }
        } catch (e) {}
        return '';
    })()).toLowerCase();

    const isCurrentRequesterOfRequest = useMemo(() => {
        if (!selectedRequest) return false;
        const matchesUserOrgId = Boolean(
            currentUserOrgId && (
                selectedRequest.requesterId === currentUserOrgId ||
                selectedRequest.requester?.id === currentUserOrgId
            )
        );
        const matchesUserId = Boolean(
            currentUserId && (
                selectedRequest.requester?.userId === currentUserId ||
                selectedRequest.requester?.user?.id === currentUserId
            )
        );
        const matchesEmail = Boolean(
            currentUserEmail && selectedRequest.requester?.user?.email &&
            selectedRequest.requester.user.email.toLowerCase() === currentUserEmail
        );
        return matchesUserOrgId || matchesUserId || matchesEmail;
    }, [selectedRequest, currentUserOrgId, currentUserId, currentUserEmail]);

    // The requester accepts finished work; so does the Dept Lead of the request's department
    const canAcceptSelectedRequest = useMemo(() => {
        if (isCurrentRequesterOfRequest) return true;
        const me = (Array.isArray(users) ? users : []).find((u: any) =>
            (currentUserOrgId && u.userOrgId === currentUserOrgId) || (currentUserId && u.id === currentUserId));
        return canAcceptForDepartment(me?.roleName, me?.departmentId, selectedRequest?.departmentId);
    }, [isCurrentRequesterOfRequest, users, currentUserOrgId, currentUserId, selectedRequest]);

    // Same rule as above, for any request (used by the stage popup opened from the list)
    const canAcceptRequest = (req: any): boolean => {
        if (!req) return false;
        const isRequester = Boolean(
            (currentUserOrgId && (req.requesterId === currentUserOrgId || req.requester?.id === currentUserOrgId)) ||
            (currentUserId && (req.requester?.userId === currentUserId || req.requester?.user?.id === currentUserId)) ||
            (currentUserEmail && req.requester?.user?.email && req.requester.user.email.toLowerCase() === currentUserEmail)
        );
        if (isRequester) return true;
        const me = (Array.isArray(users) ? users : []).find((u: any) =>
            (currentUserOrgId && u.userOrgId === currentUserOrgId) || (currentUserId && u.id === currentUserId));
        return canAcceptForDepartment(me?.roleName, me?.departmentId, req.departmentId);
    };

    const getInitials = (name: string) => {
        if (!name) return '?';
        return name
            .split(' ')
            .map(n => n.charAt(0))
            .join('')
            .toUpperCase()
            .slice(0, 2);
    };

    const calculateTargetDueBy = (priority: string) => {
        const d = new Date();
        const p = String(priority || '').toUpperCase();
        if (p === 'HIGH' || p === 'CRITICAL') {
            // High = same day (today by 23:59)
            d.setHours(23, 59, 0, 0);
        } else if (p === 'MEDIUM') {
            // Medium = 2 days
            d.setDate(d.getDate() + 2);
        } else if (p === 'LOW') {
            // Low = 7 days
            d.setDate(d.getDate() + 7);
        } else {
            d.setDate(d.getDate() + 2);
        }
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const hours = String(d.getHours()).padStart(2, '0');
        const minutes = String(d.getMinutes()).padStart(2, '0');
        return {
            date: `${year}-${month}-${day}`,
            time: `${hours}:${minutes}`
        };
    };

    useEffect(() => {
        if (selectedRequest) {
            setDetailTitle(selectedRequest.title || '');
            setDetailDescription(selectedRequest.description || '');
            
            // Priority confirmed by Admin during allocation; system pre-fills from Condition: Breakdown or Unsafe -> High
            const conditionPreFill = getPriorityPreFillFromCondition(selectedRequest.condition);
            const initialPriority = (conditionPreFill && (!selectedRequest.priority || selectedRequest.priority === 'NONE' || selectedRequest.priority === 'MEDIUM'))
                ? conditionPreFill
                : (selectedRequest.priority || conditionPreFill || 'NONE');
            setDetailPriority(initialPriority);
            setDetailCondition(selectedRequest.condition || '');
            setDetailConditionRemark(selectedRequest.conditionRemark || '');
            setDetailStage(selectedRequest.status || 'TO_ACKNOWLEDGE');
            
            // Format dates
            const getLocalDateString = (isoStr: string) => {
                if (!isoStr) return '';
                const d = new Date(isoStr);
                if (isNaN(d.getTime())) return isoStr.split('T')[0] || '';
                const year = d.getFullYear();
                const month = String(d.getMonth() + 1).padStart(2, '0');
                const day = String(d.getDate()).padStart(2, '0');
                return `${year}-${month}-${day}`;
            };

            const getLocalTimeString = (isoStr: string) => {
                if (!isoStr) return '';
                const d = new Date(isoStr);
                if (isNaN(d.getTime())) return isoStr.split('T')[1]?.slice(0, 5) || '';
                const hours = String(d.getHours()).padStart(2, '0');
                const minutes = String(d.getMinutes()).padStart(2, '0');
                return `${hours}:${minutes}`;
            };

            const startStr = selectedRequest.startDate || '';
            setDetailStartDate(getLocalDateString(startStr));
            setDetailStartTime(getLocalTimeString(startStr));

            const dueStr = selectedRequest.dueDate || selectedRequest.workOrder?.dueDate || '';
            if (!dueStr) {
                // D.4: Breakdown (from a request) - Pre-fill Due By target from Priority at allocation
                // High = same day, Medium = 2 days, Low = 7 days. The Admin can change it.
                const targetDue = calculateTargetDueBy(initialPriority);
                setDetailDueDate(targetDue.date);
                setDetailDueTime(targetDue.time);
            } else {
                setDetailDueDate(getLocalDateString(dueStr));
                setDetailDueTime(getLocalTimeString(dueStr));
            }

            setDetailCategory(selectedRequest.asset?.categoryRef?.name || '');
            setDetailLocationId(selectedRequest.locationId || '');
            setDetailAssetId(selectedRequest.assetId || '');
            setDetailPrimaryWorkerId(selectedRequest.workOrder?.assignedToId || '');
            setDetailAdditionalWorkerId(selectedRequest.workOrder?.technicians?.[1]?.user?.userOrgId || '');
            setDetailTeamId(selectedRequest.workOrder?.assignedTeamId || '');
            setDetailChecklistId(selectedRequest.workOrder?.checklistId || '');
            setDetailEstimatedDuration(selectedRequest.estimatedDuration || '');
            setDetailSignatureRequired(selectedRequest.signatureRequired || false);
            setDetailImageUrl(selectedRequest.imageUrl || '');
            setDetailDocumentUrl(selectedRequest.documentUrl || '');
            setDetailFileName(selectedRequest.documentUrl ? selectedRequest.documentUrl.split('/').pop() || '' : '');

            // Populate system comments if approved/created and comments not already populated
            const reqId = selectedRequest.id;
            const senderName = selectedRequest.guestName || selectedRequest.requester?.user?.name || user?.name || 'Requester';
            const creationTime = selectedRequest.createdAt ? new Date(selectedRequest.createdAt) : new Date();

            setRequestComments(prev => {
                const currentComments = prev[reqId] || [];
                const hasCreated = currentComments.some(c => c.id === `created-${reqId}`);
                const hasApproved = currentComments.some(c => c.id === `approved-${reqId}`);
                
                let updatedComments = [...currentComments];
                
                if (!hasCreated) {
                    updatedComments.unshift({
                        id: `created-${reqId}`,
                        text: `Request Created: ${selectedRequest.title}`,
                        sender: senderName,
                        timestamp: creationTime
                    });
                }
                
                if (['ALLOCATED', 'APPROVED'].includes(String(selectedRequest.status || '').toUpperCase()) && !hasApproved) {
                    const createdIndex = updatedComments.findIndex(c => c.id === `created-${reqId}`);
                    const approvedComment = {
                        id: `approved-${reqId}`,
                        text: `Request Allocated: ${selectedRequest.title}`,
                        sender: senderName,
                        timestamp: creationTime
                    };
                    if (createdIndex !== -1) {
                        updatedComments.splice(createdIndex + 1, 0, approvedComment);
                    } else {
                        updatedComments.push(approvedComment);
                    }
                }
                
                if (JSON.stringify(currentComments) === JSON.stringify(updatedComments)) {
                    return prev;
                }
                
                return {
                    ...prev,
                    [reqId]: updatedComments
                };
            });
        }
    }, [selectedRequest]);

    const getMergedISOString = (dateStr: string, timeStr: string) => {
        if (!dateStr) return undefined;
        const d = new Date(`${dateStr}T${timeStr || '00:00'}:00`);
        return !isNaN(d.getTime()) ? d.toISOString() : undefined;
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
    const isMobile = useMediaQuery('(max-width: 767px)');

    if (isMobile && view === 'registry') {
        return (
            <>
            {waitingDialog}
            <MobileRequests
                requests={requests}
                locations={locations}
                assets={assets}
                categories={categories}
                users={users}
                teams={teams}
                checklists={checklists}
                isLoading={isLoading}
                createRequest={createRequest}
                approveRequest={approveRequest}
                acknowledgeRequest={acknowledgeRequest}
                transitionStage={transitionStage}
                rejectRequest={rejectRequest}
                isRequester={isRequester}
                isOwnerOrAdmin={isOwnerOrAdmin}
                isTechnicianRole={isTechnicianRole}
                isRestrictedRole={isRestrictedRole}
                canRaiseRequests={canRaiseRequests}
                canDeleteRequests={canDeleteRequests}
                updateRequest={updateRequest}
                deleteRequest={deleteRequest}
                bulkDeleteRequests={bulkDeleteRequests}
                fieldSettings={fieldSettings}
                formTasks={formTasks}
                taskResponses={taskResponses}
                toggleTaskResponse={toggleTaskResponse}
                selectedImageFile={selectedImageFile}
                setSelectedImageFile={setSelectedImageFile}
                requestComments={requestComments}
                setRequestComments={setRequestComments}
                setView={(v) => {
                    setView(v);
                    if (v === 'settings') {
                        setShowMobileSettingsMenu(true);
                    }
                }}
                visibleColumns={visibleColumns}
                setVisibleColumns={setVisibleColumns}
                onExportCSV={handleExportCSV}
                progressOptions={progressOptions}
                updateWorkOrderProgress={updateWorkOrderProgress}
            />
            </>
        );
    }

    return (
        <div className="flex flex-col h-full min-h-0 bg-transparent">
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-4 xl:px-5 pt-4 pb-3 shrink-0">
                <div className="flex items-center gap-3">
                     <h1 className="text-base font-semibold text-foreground">
                        {view === 'registry' ? (isRequester ? 'My Requests' : 'Request Board') : 'Configuration - Request Board'}
                     </h1>
                </div>
                <div className="flex items-center gap-2">
                    {canRaiseRequests && (
                        <button 
                            data-testid="raise-request-button"
                            onClick={() => setIsCreateModalOpen(true)}
                            className="h-9 px-3.5 bg-primary hover:brightness-110 text-primary-foreground rounded-lg text-sm font-semibold flex items-center gap-1.5 transition whitespace-nowrap"
                        >
                            <Plus className="w-4 h-4" />
                            Raise a Request
                        </button>
                    )}
                </div>
            </div>

            {view === 'registry' ? (
                <div className="flex-1 min-h-0 flex flex-col mx-4 xl:mx-5 mb-4 rounded-xl border border-border bg-card shadow-sm">
                    {/* Toolbar Row 1 */}
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2 border-b border-border shrink-0">
                        <div className="flex items-center gap-4">
                            <div className="text-xs font-medium text-foreground/90 tracking-tight whitespace-nowrap shrink-0">
                                <span className="font-semibold text-primary mr-1">{sortedRequests.length}</span> Result{sortedRequests.length !== 1 && 's'}
                            </div>

                            {/* Open / Closed / All Segmented Scope Toggle */}
                            <div 
                                role="tablist"
                                aria-label="Request lifecycle scope"
                                className="inline-flex items-center p-0.5 bg-muted/80 rounded-xl border border-border/70 text-xs font-semibold shadow-inner"
                            >
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={lifecycleScope === 'OPEN'}
                                    onClick={() => setLifecycleScope('OPEN')}
                                    className={cn(
                                        "px-3 py-1 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer",
                                        lifecycleScope === 'OPEN'
                                            ? "bg-primary text-white shadow-sm font-bold"
                                            : "text-muted-foreground hover:text-foreground hover:bg-muted"
                                    )}
                                    title="Show open requests only (excludes Closed and Cancelled)"
                                >
                                    <span>Open</span>
                                    <span className={cn(
                                        "px-1.5 py-0.2 rounded-full text-[11px] font-bold",
                                        lifecycleScope === 'OPEN' ? "bg-white/25 text-white" : "bg-muted-foreground/15 text-muted-foreground"
                                    )}>
                                        {openCount}
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={lifecycleScope === 'CLOSED'}
                                    onClick={() => setLifecycleScope('CLOSED')}
                                    className={cn(
                                        "px-3 py-1 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer",
                                        lifecycleScope === 'CLOSED'
                                            ? "bg-primary text-white shadow-sm font-bold"
                                            : "text-muted-foreground hover:text-foreground hover:bg-muted"
                                    )}
                                    title="Show closed and cancelled history"
                                >
                                    <span>Closed</span>
                                    <span className={cn(
                                        "px-1.5 py-0.2 rounded-full text-[11px] font-bold",
                                        lifecycleScope === 'CLOSED' ? "bg-white/25 text-white" : "bg-muted-foreground/15 text-muted-foreground"
                                    )}>
                                        {closedCount}
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={lifecycleScope === 'ALL'}
                                    onClick={() => setLifecycleScope('ALL')}
                                    className={cn(
                                        "px-3 py-1 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer",
                                        lifecycleScope === 'ALL'
                                            ? "bg-primary text-white shadow-sm font-bold"
                                            : "text-muted-foreground hover:text-foreground hover:bg-muted"
                                    )}
                                    title="Pull all history across all stages"
                                >
                                    <span>All</span>
                                    <span className={cn(
                                        "px-1.5 py-0.2 rounded-full text-[11px] font-bold",
                                        lifecycleScope === 'ALL' ? "bg-white/25 text-white" : "bg-muted-foreground/15 text-muted-foreground"
                                    )}>
                                        {totalCount}
                                    </span>
                                </button>
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative">
                                <button 
                                    onClick={() => setIsSortOpen(!isSortOpen)}
                                    className={TOOLBAR_BUTTON}
                                >
                                    <ArrowUpDown className="w-3.5 h-3.5 text-muted-foreground" />
                                    <span>Sort: {getSortLabel()}</span>
                                </button>

                                {isSortOpen && (
                                    <div className="fixed inset-0 z-[60]" onClick={() => setIsSortOpen(false)} />
                                )}
                                <AnimatePresence>
                                    {isSortOpen && (
                                        <motion.div 
                                            key="sort-dropdown"
                                            initial={{ opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: 10 }}
                                            className="absolute top-full right-0 mt-2 w-56 bg-card rounded-2xl shadow-2xl border border-gray-100 z-[70] py-2 overflow-hidden"
                                        >
                                                <div className="px-4 py-2 text-[12px] font-bold text-gray-400">Sort by</div>
                                                {[
                                                    { id: 'requestNumber', label: 'Request No.' },
                                                    { id: 'asset', label: 'Asset' },
                                                    { id: 'createdAt', label: 'Raised On' },
                                                    { id: 'category', label: 'Category' },
                                                    { id: 'priority', label: 'Priority' },
                                                    { id: 'condition', label: 'Condition' },
                                                    { id: 'status', label: 'Stage' },
                                                ].map((option) => (
                                                    <button 
                                                        key={option.id}
                                                        onClick={() => { setSortBy(option.id); setIsSortOpen(false); }}
                                                        className="w-full flex items-center justify-between px-4 py-2 text-[14px] text-foreground/90 hover:bg-muted/50 transition-colors"
                                                    >
                                                        {option.label}
                                                        {sortBy === option.id && <Check className="w-4 h-4 text-primary" />}
                                                    </button>
                                                ))}
                                                <div className="my-2 border-t border-gray-100" />
                                                <div className="px-4 py-2 text-[12px] font-bold text-gray-400">Order</div>
                                                {(() => {
                                                    const orderOpts = getOrderOptions();
                                                    return (
                                                        <>
                                                            <button 
                                                                onClick={() => { setSortOrder(orderOpts.topOrder); setIsSortOpen(false); }}
                                                                className="w-full flex items-center justify-between px-4 py-2 text-[14px] text-foreground/90 hover:bg-muted/50 transition-colors"
                                                            >
                                                                {orderOpts.topLabel}
                                                                {sortOrder === orderOpts.topOrder && <Check className="w-4 h-4 text-primary" />}
                                                            </button>
                                                            <button 
                                                                onClick={() => { setSortOrder(orderOpts.bottomOrder); setIsSortOpen(false); }}
                                                                className="w-full flex items-center justify-between px-4 py-2 text-[14px] text-foreground/90 hover:bg-muted/50 transition-colors"
                                                            >
                                                                {orderOpts.bottomLabel}
                                                                {sortOrder === orderOpts.bottomOrder && <Check className="w-4 h-4 text-primary" />}
                                                            </button>
                                                        </>
                                                    );
                                                })()}
                                            </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>

                            <button 
                                onClick={() => setIsFiltersModalOpen(true)}
                                className={TOOLBAR_BUTTON}
                            >
                                <SlidersHorizontal className="w-3.5 h-3.5 text-muted-foreground" />
                                <span>Filters</span>
                            </button>

                            <div className="relative">
                                <button 
                                    onClick={() => setIsColumnsOpen(!isColumnsOpen)}
                                    className={TOOLBAR_BUTTON}
                                >
                                    <Layout className="w-3.5 h-3.5 text-muted-foreground" />
                                    <span>Columns</span>
                                </button>

                                {isColumnsOpen && (
                                    <div className="fixed inset-0 z-[60]" onClick={() => setIsColumnsOpen(false)} />
                                )}
                                <AnimatePresence>
                                    {isColumnsOpen && (
                                        <motion.div 
                                            key="columns-dropdown"
                                            initial={{ opacity: 0, scale: 0.95, x: 20 }}
                                            animate={{ opacity: 1, scale: 1, x: 0 }}
                                            exit={{ opacity: 0, scale: 0.95, x: 20 }}
                                            className="absolute top-full right-0 mt-2 w-72 bg-card rounded-2xl shadow-2xl border border-border z-[70] py-2 overflow-hidden"
                                        >
                                                <div className="px-4 py-2 border-b border-border/60 flex items-center justify-between">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="text-xs font-semibold text-foreground">Table Columns</span>
                                                        <span className="text-[11px] text-muted-foreground font-bold">({columnOrder.filter(c => visibleColumns[c.id] !== false).length}/{columnOrder.length})</span>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={handleResetColumnOrder}
                                                        title="Reset column order to default"
                                                        className="text-[11px] font-bold text-primary hover:text-primary/80 transition-colors flex items-center gap-1 cursor-pointer"
                                                    >
                                                        <RotateCcw className="w-3 h-3" />
                                                        Reset Order
                                                    </button>
                                                </div>

                                                {/* Admin Column Freezing Quick Stepper */}
                                                <div className="px-3.5 py-2 bg-primary/5 border-b border-border/40 flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-1.5 min-w-0">
                                                        <Pin className="w-3.5 h-3.5 text-primary shrink-0" />
                                                        <div className="min-w-0">
                                                            <span className="text-xs font-bold text-foreground block truncate">Freeze on Scroll</span>
                                                            <span className="text-[11px] text-muted-foreground block truncate">
                                                                {tableFreezeCount === 0 
                                                                    ? 'No columns frozen' 
                                                                    : `First ${tableFreezeCount} ${tableFreezeCount === 1 ? 'column' : 'columns'} locked`} (Default: 3)
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-1.5 shrink-0">
                                                        {tableFreezeCount !== 3 && isOwnerOrAdmin && (
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    handleUpdateFreezeCount(3);
                                                                }}
                                                                title="Reset freeze to default (first 3 columns)"
                                                                className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
                                                            >
                                                                Reset to 3
                                                            </button>
                                                        )}
                                                        <div className="flex items-center gap-1 bg-background border border-border/80 rounded-lg p-0.5 shadow-sm">
                                                            <button
                                                                type="button"
                                                                disabled={tableFreezeCount <= 0 || !isOwnerOrAdmin}
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    handleUpdateFreezeCount(tableFreezeCount - 1);
                                                                }}
                                                                title={!isOwnerOrAdmin ? "Admin permission required to adjust freeze" : "Freeze one fewer column"}
                                                                aria-label="Freeze one fewer column"
                                                                className="w-5 h-5 flex items-center justify-center rounded text-xs font-bold text-foreground/80 hover:bg-muted disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                                            >
                                                                -
                                                            </button>
                                                            <span className="text-xs font-semibold text-primary px-1 min-w-[20px] text-center" title={`${tableFreezeCount} columns locked to the left`}>
                                                                {tableFreezeCount}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                disabled={tableFreezeCount >= activeVisibleColumns.length || !isOwnerOrAdmin}
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    handleUpdateFreezeCount(tableFreezeCount + 1);
                                                                }}
                                                                title={!isOwnerOrAdmin ? "Admin permission required to adjust freeze" : "Freeze one more column"}
                                                                aria-label="Freeze one more column"
                                                                className="w-5 h-5 flex items-center justify-center rounded text-xs font-bold text-foreground/80 hover:bg-muted disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                                            >
                                                                +
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="max-h-[450px] overflow-y-auto custom-scrollbar divide-y divide-border/20">
                                                    {columnOrder.map((col, colIdx) => (
                                                        <div 
                                                            key={col.id}
                                                            draggable={!col.locked}
                                                            onDragStart={(e) => {
                                                                if (col.locked) return;
                                                                if (e.dataTransfer) {
                                                                    e.dataTransfer.effectAllowed = 'move';
                                                                    e.dataTransfer.setData('text/plain', col.id);
                                                                }
                                                                setDraggedColumnId(col.id);
                                                            }}
                                                            onDragOver={(e) => {
                                                                e.preventDefault();
                                                                if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
                                                                if (col.locked || col.id === draggedColumnId) return;
                                                                const rect = e.currentTarget.getBoundingClientRect();
                                                                const isAbove = rect.height > 0 ? e.clientY < (rect.top + rect.height / 2) : true;
                                                                setDragOverColumnId(col.id);
                                                                setDropPosition(isAbove ? 'above' : 'below');
                                                            }}
                                                            onDragLeave={(e) => {
                                                                if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                                                                if (dragOverColumnId === col.id) {
                                                                    setDragOverColumnId(null);
                                                                    setDropPosition(null);
                                                                }
                                                            }}
                                                            onDrop={(e) => {
                                                                e.preventDefault();
                                                                const sourceId = e.dataTransfer?.getData('text/plain') || draggedColumnId;
                                                                const rect = e.currentTarget.getBoundingClientRect();
                                                                const isAbove = rect.height > 0 ? e.clientY < (rect.top + rect.height / 2) : true;
                                                                const effectivePosition = dropPosition || (isAbove ? 'above' : 'below');
                                                                if (sourceId && sourceId !== col.id && !col.locked) {
                                                                    handleReorderColumn(sourceId, col.id, effectivePosition);
                                                                }
                                                                setDraggedColumnId(null);
                                                                setDragOverColumnId(null);
                                                                setDropPosition(null);
                                                            }}
                                                            onDragEnd={() => {
                                                                setDraggedColumnId(null);
                                                                setDragOverColumnId(null);
                                                                setDropPosition(null);
                                                            }}
                                                            className={cn(
                                                                "flex items-center gap-2.5 px-3.5 py-2 hover:bg-muted/50 transition-all group relative select-none",
                                                                col.locked ? "opacity-50 grayscale cursor-not-allowed" : "cursor-grab active:cursor-grabbing",
                                                                draggedColumnId === col.id && "opacity-30 bg-primary/10 border-dashed border-2 border-primary/40 rounded-lg",
                                                                dragOverColumnId === col.id && dropPosition === 'above' && "border-t-2 border-t-primary bg-primary/5",
                                                                dragOverColumnId === col.id && dropPosition === 'below' && "border-b-2 border-b-primary bg-primary/5"
                                                            )}
                                                        >
                                                            <div 
                                                                className={cn(
                                                                    "p-0.5 rounded transition-colors shrink-0",
                                                                    col.locked ? "text-gray-300" : "text-muted-foreground group-hover:text-primary cursor-grab active:cursor-grabbing"
                                                                )}
                                                                title={col.locked ? "Locked column" : "Drag to reorder column"}
                                                            >
                                                                <GripVertical className="w-4 h-4" />
                                                            </div>
                                                            <input 
                                                                type="checkbox"
                                                                disabled={col.locked}
                                                                checked={col.locked || (visibleColumns[col.id] !== undefined ? !!visibleColumns[col.id] : true)}
                                                                onChange={() => {
                                                                    if (col.locked) return;
                                                                    const current = visibleColumns[col.id] !== undefined ? visibleColumns[col.id] : true;
                                                                    setVisibleColumns({ ...visibleColumns, [col.id]: !current });
                                                                }}
                                                                className={cn(
                                                                    "w-4 h-4 rounded border-gray-200 text-primary focus:ring-0 shrink-0",
                                                                    col.locked ? "cursor-not-allowed opacity-60" : "cursor-pointer"
                                                                )}
                                                            />
                                                            <span className="text-[14px] font-medium text-foreground/90 flex-1 truncate">{col.label}</span>
                                                            {colIdx < tableFreezeCount && (
                                                                <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-300 bg-sky-500/10 px-1 py-0.5 rounded border border-sky-500/20 shrink-0 flex items-center gap-0.5" title="Pinned to left while scrolling">
                                                                    <Pin className="w-2.5 h-2.5" />
                                                                    Frozen
                                                                </span>
                                                            )}
                                                            {col.isCustom && (
                                                                <span className="text-[11px] font-semibold text-emerald-600 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20 shrink-0">
                                                                    Custom
                                                                </span>
                                                            )}
                                                            {!col.locked && (
                                                                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                                                    <button
                                                                        type="button"
                                                                        disabled={colIdx <= 1}
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            handleMoveColumn(col.id, 'up');
                                                                        }}
                                                                        title="Move column up"
                                                                        className="p-1 text-muted-foreground hover:text-primary hover:bg-muted rounded disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed"
                                                                    >
                                                                        <ChevronUp className="w-3.5 h-3.5" />
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        disabled={colIdx >= columnOrder.length - 1}
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            handleMoveColumn(col.id, 'down');
                                                                        }}
                                                                        title="Move column down"
                                                                        className="p-1 text-muted-foreground hover:text-primary hover:bg-muted rounded disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed"
                                                                    >
                                                                        <ChevronDown className="w-3.5 h-3.5" />
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>

                                                <div className="px-4 py-2 border-t border-border/50 bg-muted/20 text-[11px] text-muted-foreground flex items-center justify-between gap-1.5">
                                                    <div className="flex items-center gap-1.5 min-w-0">
                                                        <GripVertical className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                                        <span className="truncate">Drag and move to change column position</span>
                                                    </div>
                                                    <div className="flex items-center gap-2 shrink-0">
                                                        <button
                                                            type="button"
                                                            onClick={handleResetColumnOrder}
                                                            title="Reset column order to default"
                                                            className="text-[11px] font-bold text-primary hover:underline flex items-center gap-1 cursor-pointer"
                                                        >
                                                            <RotateCcw className="w-2.5 h-2.5" />
                                                            Reset Order
                                                        </button>
                                                        {isOwnerOrAdmin && !isMaintenanceLead && (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setIsColumnsOpen(false);
                                                                    setRequestsSettingsTab('columns');
                                                                    setView('settings');
                                                                    setActiveSettingsSection('Requests');
                                                                }}
                                                                className="text-[11px] font-bold text-muted-foreground hover:text-foreground hover:underline cursor-pointer"
                                                                title="Open Admin Settings to configure columns & freeze"
                                                            >
                                                                Configure
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>
                            <div className="relative group">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                <input 
                                    type="text"
                                    placeholder="Search request no., machine, issue..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="pl-8 pr-3 h-8 bg-card border border-border rounded-lg text-xs text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary/40 outline-none transition-all w-56 sm:w-64"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Filter Bar */}
                    <div className="flex items-center gap-1.5 px-3 py-2 border-b border-border shrink-0 flex-wrap">
                        {/* + Add Filter button (Column List picker) */}
                        <div className="relative">
                            <button
                                type="button"
                                onClick={() => setIsColumnFilterPickerOpen(!isColumnFilterPickerOpen)}
                                className="flex items-center gap-1 px-2.5 py-1 h-7 rounded-md text-[11px] font-bold bg-primary/10 text-primary hover:bg-primary/20 transition-all border border-primary/20 shadow-sm cursor-pointer whitespace-nowrap"
                                title="Pick filters from column list"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add Filter</span>
                                <ChevronDown className={cn("w-3 h-3 transition-transform duration-200", isColumnFilterPickerOpen && "rotate-180")} />
                            </button>

                            {isColumnFilterPickerOpen && (
                                <div className="fixed inset-0 z-[60]" onClick={() => setIsColumnFilterPickerOpen(false)} />
                            )}
                            <AnimatePresence>
                                {isColumnFilterPickerOpen && (
                                    <motion.div
                                        key="column-filter-picker-dropdown"
                                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                        className="absolute top-full left-0 mt-2 w-72 bg-card rounded-2xl shadow-2xl border border-border z-[70] py-2 overflow-hidden"
                                    >
                                            <div className="px-3.5 py-2 border-b border-border/60 flex items-center justify-between">
                                                <span className="text-[11px] font-semibold text-muted-foreground">Filter by Column</span>
                                                <span className="text-[11px] font-bold text-muted-foreground">{visibleFilterColumns.length}/{MAX_VISIBLE_FILTERS} active</span>
                                            </div>
                                            <div className="p-2 border-b border-border/40">
                                                <div className="flex items-center gap-2 px-2.5 py-1.5 bg-muted/50 rounded-xl border border-border">
                                                    <Search className="w-3.5 h-3.5 text-muted-foreground" />
                                                    <input
                                                        type="text"
                                                        placeholder="Search columns..."
                                                        value={filterColumnSearch}
                                                        onChange={(e) => setFilterColumnSearch(e.target.value)}
                                                        className="w-full bg-transparent text-xs font-medium outline-none placeholder:text-muted-foreground/60"
                                                    />
                                                </div>
                                            </div>
                                            <div className="max-h-64 overflow-y-auto custom-scrollbar p-1.5 space-y-0.5">
                                                {filterableColumns
                                                    .filter(col => !filterColumnSearch.trim() || col.label.toLowerCase().includes(filterColumnSearch.trim().toLowerCase()))
                                                    .map(col => {
                                                        const isShown = visibleFilterColumns.includes(col.id);
                                                        const isDisabled = !isShown && visibleFilterColumns.length >= MAX_VISIBLE_FILTERS;
                                                        return (
                                                            <label
                                                                key={col.id}
                                                                title={isDisabled ? `Close one of the ${MAX_VISIBLE_FILTERS} shown filters first` : undefined}
                                                                className={cn(
                                                                    "flex items-center justify-between px-3 py-2 rounded-xl transition-colors text-xs font-semibold text-foreground/90 group",
                                                                    isDisabled ? "opacity-45 cursor-not-allowed" : "hover:bg-muted/60 cursor-pointer"
                                                                )}
                                                            >
                                                                <div className="flex items-center gap-2.5 truncate">
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={isShown}
                                                                        disabled={isDisabled}
                                                                        onChange={() => handleToggleFilterColumn(col.id)}
                                                                        className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer disabled:cursor-not-allowed"
                                                                    />
                                                                    <span className="truncate">{col.label}</span>
                                                                </div>
                                                                {col.isCustom && (
                                                                    <span className="text-[11px] font-semibold text-emerald-600 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20 shrink-0">
                                                                        Custom
                                                                    </span>
                                                                )}
                                                            </label>
                                                        );
                                                    })}
                                            </div>
                                        </motion.div>
                                )}
                            </AnimatePresence>
                        </div>

                        {/* Asset Filter */}
                        {visibleFilterColumns.includes('asset') && (
                            <div className="relative flex items-center">
                                <button 
                                    onClick={() => setIsAssetFilterOpen(!isAssetFilterOpen)}
                                    className={cn(
                                        "flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 h-7 rounded-l-lg text-[11px] font-bold transition-all border border-r-0 cursor-pointer whitespace-nowrap",
                                        selectedAssetIds.length > 0 ? "bg-primary/10 border-primary/50 text-primary" : "bg-card border-border text-foreground/80 hover:bg-muted"
                                    )}
                                >
                                    <motion.div className="flex items-center gap-2">
                                        <div className="w-4 h-4 rounded-full border border-border flex items-center justify-center">
                                            <Box className="w-2.5 h-2.5 text-muted-foreground" />
                                        </div>
                                        Asset
                                    </motion.div>
                                    {selectedAssetIds.length > 0 && (
                                        <span className="ml-1 px-1.5 py-0.5 bg-primary text-white text-[11px] rounded-full">
                                            {selectedAssetIds.length}
                                        </span>
                                    )}
                                    <ChevronDown className="w-3.5 h-3.5 opacity-50" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelectedAssetIds([]);
                                        setVisibleFilterColumns(prev => prev.filter(id => id !== 'asset'));
                                    }}
                                    className={cn(
                                        "px-1.5 py-1 h-7 rounded-r-lg text-[11px] font-bold transition-all border border-l-0 cursor-pointer flex items-center justify-center hover:bg-muted",
                                        selectedAssetIds.length > 0 ? "bg-primary/10 border-primary/50 text-primary" : "bg-card border-border text-foreground/80 hover:bg-muted"
                                    )}
                                    title="Remove Asset filter"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>

                                {isAssetFilterOpen && (
                                    <div className="fixed inset-0 z-[60]" onClick={() => setIsAssetFilterOpen(false)} />
                                )}
                                <AnimatePresence>
                                    {isAssetFilterOpen && (
                                        <motion.div 
                                            key="asset-filter-dropdown"
                                            initial={{ opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: 10 }}
                                            className="absolute top-full left-0 mt-2 w-80 bg-card rounded-2xl shadow-2xl border border-gray-100 z-[70] overflow-hidden"
                                        >
                                                <div className="p-4 border-b border-gray-50 flex items-center justify-between">
                                                    <span className="text-[14px] font-semibold text-slate-800 tracking-tight">Select Assets</span>
                                                    <button onClick={() => setIsAssetFilterOpen(false)} className="text-slate-400 hover:text-slate-600">
                                                        <Plus className="w-4 h-4 rotate-45" />
                                                    </button>
                                                </div>
                                                <div className="p-3">
                                                    <div className="relative mb-3">
                                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                                        <input 
                                                            autoFocus
                                                            type="text"
                                                            placeholder="Search assets"
                                                            value={assetSearchTerm}
                                                            onChange={(e) => setAssetSearchTerm(e.target.value)}
                                                            className="w-full pl-9 pr-4 py-2 bg-muted/50 border border-border rounded-xl text-sm focus:bg-card focus:border-primary/80 outline-none transition-all"
                                                        />
                                                    </div>
                                                    <div className="max-h-64 overflow-y-auto custom-scrollbar space-y-1">
                                                        {(assets || []).filter((a: any) => (a?.name || '').toLowerCase().includes((assetSearchTerm || '').toLowerCase())).map((asset: any, aIdx: number) => (
                                                            <label key={asset?.id || `asset-filter-${aIdx}`} className="flex items-center gap-3 px-3 py-2 hover:bg-muted/50 rounded-xl cursor-pointer group transition-colors">
                                                                <input 
                                                                    type="checkbox"
                                                                    checked={selectedAssetIds.includes(asset.id)}
                                                                    onChange={(e) => {
                                                                        if (e.target.checked) {
                                                                            setSelectedAssetIds([...selectedAssetIds, asset.id]);
                                                                        } else {
                                                                            setSelectedAssetIds(selectedAssetIds.filter(id => id !== asset.id));
                                                                        }
                                                                    }}
                                                                    className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                                                                />
                                                                <span className="text-[13px] font-medium text-foreground/90 group-hover:text-primary truncate">{asset.name}</span>
                                                            </label>
                                                        ))}
                                                    </div>
                                                </div>
                                                <div className="p-3 bg-muted/50 flex items-center justify-between">
                                                    <button 
                                                        onClick={() => {
                                                            setSelectedAssetIds([]);
                                                            setAssetSearchTerm('');
                                                        }}
                                                        className="text-[13px] font-bold text-gray-400 hover:text-gray-600 ml-2 cursor-pointer"
                                                    >
                                                        Clear
                                                    </button>
                                                    <div className="flex gap-2">
                                                        <button 
                                                            onClick={() => setIsAssetFilterOpen(false)}
                                                            className="px-4 py-1.5 text-[13px] font-bold text-gray-600 hover:bg-card rounded-lg transition-colors cursor-pointer"
                                                        >
                                                            Cancel
                                                        </button>
                                                        <button 
                                                            onClick={() => setIsAssetFilterOpen(false)}
                                                            className="px-4 py-1.5 bg-primary text-white text-[13px] font-semibold rounded-lg shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all cursor-pointer"
                                                        >
                                                            Save
                                                        </button>
                                                    </div>
                                                </div>
                                            </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>
                        )}

                        {/* Condition Filter */}
                        {visibleFilterColumns.includes('condition') && (
                            <div className="relative flex items-center">
                                <button 
                                    type="button"
                                    onClick={() => setIsConditionFilterOpen(!isConditionFilterOpen)}
                                    className={cn(
                                        "flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 h-7 rounded-l-lg text-[11px] font-bold transition-all border border-r-0 cursor-pointer whitespace-nowrap",
                                        selectedConditions.length > 0 ? "bg-primary/10 border-primary/50 text-primary" : "bg-card border-border text-foreground/80 hover:bg-muted"
                                    )}
                                >
                                    <motion.div className="flex items-center gap-2">
                                        <div className="w-4 h-4 rounded-full border border-border flex items-center justify-center">
                                            <Flag className="w-2.5 h-2.5 text-muted-foreground" />
                                        </div>
                                        Condition
                                    </motion.div>
                                    {selectedConditions.length > 0 && (
                                        <span className="ml-1 px-1.5 py-0.5 bg-primary text-white text-[11px] rounded-full">
                                            {selectedConditions.length}
                                        </span>
                                    )}
                                    <ChevronDown className="w-3.5 h-3.5 opacity-50" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelectedConditions([]);
                                        setVisibleFilterColumns(prev => prev.filter(id => id !== 'condition'));
                                    }}
                                    className={cn(
                                        "px-1.5 py-1 h-7 rounded-r-lg text-[11px] font-bold transition-all border border-l-0 cursor-pointer flex items-center justify-center hover:bg-muted",
                                        selectedConditions.length > 0 ? "bg-primary/10 border-primary/50 text-primary" : "bg-card border-border text-foreground/80 hover:bg-muted"
                                    )}
                                    title="Remove Condition filter"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>

                                {isConditionFilterOpen && (
                                    <div className="fixed inset-0 z-[60]" onClick={() => setIsConditionFilterOpen(false)} />
                                )}
                                <AnimatePresence>
                                    {isConditionFilterOpen && (
                                        <motion.div 
                                            key="condition-filter-dropdown"
                                            initial={{ opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: 10 }}
                                            className="absolute top-full left-0 mt-2 w-64 bg-card rounded-2xl shadow-2xl border border-gray-100 z-[70] overflow-hidden"
                                        >
                                                <div className="p-4 border-b border-gray-50 flex items-center justify-between">
                                                    <span className="text-[14px] font-semibold text-slate-800 tracking-tight">Filter Condition</span>
                                                    <button onClick={() => setIsConditionFilterOpen(false)} className="text-slate-400 hover:text-slate-600">
                                                        <Plus className="w-4 h-4 rotate-45" />
                                                    </button>
                                                </div>
                                                <div className="p-3 space-y-1">
                                                    {REQUEST_CONDITION_OPTIONS.map((opt) => (
                                                        <label key={opt.value} className="flex items-center gap-3 px-3 py-2 hover:bg-muted/50 rounded-xl cursor-pointer group transition-colors">
                                                            <input 
                                                                type="checkbox"
                                                                checked={selectedConditions.includes(opt.value)}
                                                                onChange={(e) => {
                                                                    if (e.target.checked) {
                                                                        setSelectedConditions([...selectedConditions, opt.value]);
                                                                    } else {
                                                                        setSelectedConditions(selectedConditions.filter(c => c !== opt.value));
                                                                    }
                                                                }}
                                                                className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                                                            />
                                                            <ConditionBadge condition={opt.value} size="xs" />
                                                        </label>
                                                    ))}
                                                </div>
                                                <div className="p-3 bg-muted/50 flex items-center justify-end gap-2 border-t border-gray-100">
                                                    <button 
                                                        onClick={() => {
                                                            setSelectedConditions([]);
                                                            setIsConditionFilterOpen(false);
                                                        }}
                                                        className="px-4 py-1.5 text-[13px] font-bold text-gray-600 hover:bg-gray-200 rounded-lg transition-colors cursor-pointer"
                                                    >
                                                        Clear All
                                                    </button>
                                                    <button 
                                                        onClick={() => setIsConditionFilterOpen(false)}
                                                        className="px-4 py-1.5 bg-primary text-white text-[13px] font-semibold rounded-lg shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all cursor-pointer"
                                                    >
                                                        Apply
                                                    </button>
                                                </div>
                                            </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>
                        )}

                        {/* Stage Filter */}
                        {visibleFilterColumns.includes('status') && (
                            <div className="relative flex items-center">
                                <button 
                                    onClick={() => setIsStatusFilterOpen(!isStatusFilterOpen)}
                                    className={cn(
                                        "flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 h-7 rounded-l-lg text-[11px] font-bold transition-all border border-r-0 cursor-pointer whitespace-nowrap",
                                        selectedStatuses.length > 0 ? "bg-primary/10 border-primary/50 text-primary" : "bg-card border-border text-foreground/80 hover:bg-muted"
                                    )}
                                >
                                    <motion.div className="flex items-center gap-2">
                                        <div className="w-4 h-4 rounded-full border border-border flex items-center justify-center">
                                            <Activity className="w-2.5 h-2.5 text-muted-foreground" />
                                        </div>
                                        Stage
                                    </motion.div>
                                    {selectedStatuses.length > 0 && (
                                        <span className="ml-1 px-1.5 py-0.5 bg-primary text-white text-[11px] rounded-full">
                                            {selectedStatuses.length}
                                        </span>
                                    )}
                                    <ChevronDown className="w-3.5 h-3.5 opacity-50" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelectedStatuses([]);
                                        setVisibleFilterColumns(prev => prev.filter(id => id !== 'status'));
                                    }}
                                    className={cn(
                                        "px-1.5 py-1 h-7 rounded-r-lg text-[11px] font-bold transition-all border border-l-0 cursor-pointer flex items-center justify-center hover:bg-muted",
                                        selectedStatuses.length > 0 ? "bg-primary/10 border-primary/50 text-primary" : "bg-card border-border text-foreground/80 hover:bg-muted"
                                    )}
                                    title="Remove Stage filter"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>

                                {isStatusFilterOpen && (
                                    <div className="fixed inset-0 z-[60]" onClick={() => setIsStatusFilterOpen(false)} />
                                )}
                                <AnimatePresence>
                                    {isStatusFilterOpen && (
                                        <motion.div 
                                            key="status-filter-dropdown"
                                            initial={{ opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: 10 }}
                                            className="absolute top-full left-0 mt-2 w-64 bg-card rounded-2xl shadow-2xl border border-gray-100 z-[70] overflow-hidden"
                                        >
                                                <div className="p-4 border-b border-gray-50 flex items-center justify-between">
                                                    <span className="text-[14px] font-semibold text-slate-800 tracking-tight">Filter Stage</span>
                                                    <button onClick={() => setIsStatusFilterOpen(false)} className="text-slate-400 hover:text-slate-600">
                                                        <Plus className="w-4 h-4 rotate-45" />
                                                    </button>
                                                </div>
                                                <div className="p-3 space-y-1">
                                                    {['TO_ACKNOWLEDGE', 'TO_ALLOCATE', 'ALLOCATED', 'UNDER_OBSERVATION', 'PARTIALLY_CLOSED', 'RESOLVED', 'CLOSED', 'CANCELLED'].map((status) => (
                                                        <label key={status} className="flex items-center gap-3 px-3 py-2 hover:bg-muted/50 rounded-xl cursor-pointer group transition-colors">
                                                            <input 
                                                                type="checkbox"
                                                                checked={selectedStatuses.includes(status)}
                                                                onChange={(e) => {
                                                                    if (e.target.checked) {
                                                                        setSelectedStatuses([...selectedStatuses, status]);
                                                                    } else {
                                                                        setSelectedStatuses(selectedStatuses.filter(s => s !== status));
                                                                    }
                                                                }}
                                                                className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                                                            />
                                                            <span className="text-[13px] font-medium text-foreground/90 group-hover:text-primary tracking-wide">
                                                                {REQUEST_STATUS_META[status]?.label || status}
                                                            </span>
                                                        </label>
                                                    ))}
                                                </div>
                                                <div className="p-3 bg-muted/50 flex items-center justify-end gap-2 border-t border-gray-100">
                                                    <button 
                                                        onClick={() => {
                                                            setSelectedStatuses([]);
                                                            setIsStatusFilterOpen(false);
                                                        }}
                                                        className="px-4 py-1.5 text-[13px] font-bold text-gray-600 hover:bg-gray-200 rounded-lg transition-colors cursor-pointer"
                                                    >
                                                        Clear All
                                                    </button>
                                                    <button 
                                                        onClick={() => setIsStatusFilterOpen(false)}
                                                        className="px-4 py-1.5 bg-primary text-white text-[13px] font-semibold rounded-lg shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all cursor-pointer"
                                                    >
                                                        Apply
                                                    </button>
                                                </div>
                                            </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>
                        )}

                        {/* Priority Filter */}
                        {visibleFilterColumns.includes('priority') && (
                            <div className="relative flex items-center">
                                <button 
                                    type="button"
                                    onClick={() => setIsPriorityFilterOpen(!isPriorityFilterOpen)}
                                    className={cn(
                                        "flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 h-7 rounded-l-lg text-[11px] font-bold transition-all border border-r-0 cursor-pointer whitespace-nowrap",
                                        selectedPriorities.length > 0 ? "bg-primary/10 border-primary/50 text-primary" : "bg-card border-border text-foreground/80 hover:bg-muted"
                                    )}
                                >
                                    <motion.div className="flex items-center gap-2">
                                        <div className="w-4 h-4 rounded-full border border-border flex items-center justify-center">
                                            <AlertCircle className="w-2.5 h-2.5 text-muted-foreground" />
                                        </div>
                                        Priority
                                    </motion.div>
                                    {selectedPriorities.length > 0 && (
                                        <span className="ml-1 px-1.5 py-0.5 bg-primary text-white text-[11px] rounded-full">
                                            {selectedPriorities.length}
                                        </span>
                                    )}
                                    <ChevronDown className="w-3.5 h-3.5 opacity-50" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelectedPriorities([]);
                                        setVisibleFilterColumns(prev => prev.filter(id => id !== 'priority'));
                                    }}
                                    className={cn(
                                        "px-1.5 py-1 h-7 rounded-r-lg text-[11px] font-bold transition-all border border-l-0 cursor-pointer flex items-center justify-center hover:bg-muted",
                                        selectedPriorities.length > 0 ? "bg-primary/10 border-primary/50 text-primary" : "bg-card border-border text-foreground/80 hover:bg-muted"
                                    )}
                                    title="Remove Priority filter"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>

                                {isPriorityFilterOpen && (
                                    <div className="fixed inset-0 z-[60]" onClick={() => setIsPriorityFilterOpen(false)} />
                                )}
                                <AnimatePresence>
                                    {isPriorityFilterOpen && (
                                        <motion.div 
                                            key="priority-filter-dropdown"
                                            initial={{ opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: 10 }}
                                            className="absolute top-full left-0 mt-2 w-64 bg-card rounded-2xl shadow-2xl border border-gray-100 z-[70] overflow-hidden"
                                        >
                                                <div className="p-4 border-b border-gray-50 flex items-center justify-between">
                                                    <span className="text-[14px] font-semibold text-slate-800 tracking-tight">Filter Priority</span>
                                                    <button onClick={() => setIsPriorityFilterOpen(false)} className="text-slate-400 hover:text-slate-600">
                                                        <Plus className="w-4 h-4 rotate-45" />
                                                    </button>
                                                </div>
                                                <div className="p-3 space-y-1">
                                                    {['HIGH', 'MEDIUM', 'LOW'].map((prio) => (
                                                        <label key={prio} className="flex items-center gap-3 px-3 py-2 hover:bg-muted/50 rounded-xl cursor-pointer group transition-colors">
                                                            <input 
                                                                type="checkbox"
                                                                checked={selectedPriorities.includes(prio)}
                                                                onChange={(e) => {
                                                                    if (e.target.checked) {
                                                                        setSelectedPriorities([...selectedPriorities, prio]);
                                                                    } else {
                                                                        setSelectedPriorities(selectedPriorities.filter(p => p !== prio));
                                                                    }
                                                                }}
                                                                className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                                                            />
                                                            <span className={cn(
                                                                "px-2 py-0.5 rounded text-xs font-bold",
                                                                prio === 'HIGH' && "bg-rose-100 text-rose-800 border border-rose-300",
                                                                prio === 'MEDIUM' && "bg-amber-100 text-amber-800 border border-amber-300",
                                                                prio === 'LOW' && "bg-slate-100 text-slate-700 border border-slate-300",
                                                                prio === 'NONE' && "bg-gray-100 text-gray-700 border border-gray-300"
                                                            )}>
                                                                {prio}
                                                            </span>
                                                        </label>
                                                    ))}
                                                </div>
                                                <div className="p-3 bg-muted/50 flex items-center justify-end gap-2 border-t border-gray-100">
                                                    <button 
                                                        onClick={() => {
                                                            setSelectedPriorities([]);
                                                            setIsPriorityFilterOpen(false);
                                                        }}
                                                        className="px-4 py-1.5 text-[13px] font-bold text-gray-600 hover:bg-gray-200 rounded-lg transition-colors cursor-pointer"
                                                    >
                                                        Clear All
                                                    </button>
                                                    <button 
                                                        onClick={() => setIsPriorityFilterOpen(false)}
                                                        className="px-4 py-1.5 bg-primary text-white text-[13px] font-semibold rounded-lg shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all cursor-pointer"
                                                    >
                                                        Apply
                                                    </button>
                                                </div>
                                            </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>
                        )}

                        {/* Assigned To Filter */}
                        {visibleFilterColumns.includes('assignedTo') && (
                            <div className="relative flex items-center">
                                <button 
                                    onClick={() => setIsAssigneeFilterOpen(!isAssigneeFilterOpen)}
                                    className={cn(
                                        "flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 h-7 rounded-l-lg text-[11px] font-bold transition-all border border-r-0 cursor-pointer whitespace-nowrap",
                                        selectedAssigneeIds.length > 0 ? "bg-primary/10 border-primary/50 text-primary" : "bg-card border-border text-foreground/80 hover:bg-muted"
                                    )}
                                >
                                    <motion.div className="flex items-center gap-2">
                                        <div className="w-4 h-4 rounded-full border border-border flex items-center justify-center">
                                            <Users className="w-2.5 h-2.5 text-muted-foreground" />
                                        </div>
                                        Assigned To
                                    </motion.div>
                                    {selectedAssigneeIds.length > 0 && (
                                        <span className="ml-1 px-1.5 py-0.5 bg-primary text-white text-[11px] rounded-full">
                                            {selectedAssigneeIds.length}
                                        </span>
                                    )}
                                    <ChevronDown className="w-3.5 h-3.5 opacity-50" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelectedAssigneeIds([]);
                                        setVisibleFilterColumns(prev => prev.filter(id => id !== 'assignedTo'));
                                    }}
                                    className={cn(
                                        "px-1.5 py-1 h-7 rounded-r-lg text-[11px] font-bold transition-all border border-l-0 cursor-pointer flex items-center justify-center hover:bg-muted",
                                        selectedAssigneeIds.length > 0 ? "bg-primary/10 border-primary/50 text-primary" : "bg-card border-border text-foreground/80 hover:bg-muted"
                                    )}
                                    title="Remove Assigned To filter"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>

                                {isAssigneeFilterOpen && (
                                    <div className="fixed inset-0 z-[60]" onClick={() => setIsAssigneeFilterOpen(false)} />
                                )}
                                <AnimatePresence>
                                    {isAssigneeFilterOpen && (
                                        <motion.div 
                                            key="assignee-filter-dropdown"
                                            initial={{ opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: 10 }}
                                            className="absolute top-full left-0 mt-2 w-80 bg-card rounded-2xl shadow-2xl border border-gray-100 z-[70] overflow-hidden"
                                        >
                                                <div className="p-4 border-b border-gray-50 flex items-center justify-between">
                                                    <span className="text-[14px] font-semibold text-slate-800 tracking-tight">Assigned To</span>
                                                    <button onClick={() => setIsAssigneeFilterOpen(false)} className="text-slate-400 hover:text-slate-600">
                                                        <Plus className="w-4 h-4 rotate-45" />
                                                    </button>
                                                </div>
                                                <div className="p-3">
                                                    <div className="relative mb-3">
                                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                                        <input 
                                                            autoFocus
                                                            type="text"
                                                            placeholder="Search"
                                                            value={assigneeSearchTerm}
                                                            onChange={(e) => setAssigneeSearchTerm(e.target.value)}
                                                            className="w-full pl-9 pr-4 py-2 bg-muted/50 border border-border rounded-xl text-sm focus:bg-card focus:border-primary/80 outline-none transition-all"
                                                        />
                                                    </div>
                                                    <div className="max-h-64 overflow-y-auto custom-scrollbar space-y-1">
                                                        {/* Unassigned Option */}
                                                        <label className="flex items-center gap-3 px-3 py-2 hover:bg-muted/50 rounded-xl cursor-pointer group transition-colors">
                                                            <input 
                                                                type="checkbox"
                                                                checked={selectedAssigneeIds.includes('unassigned')}
                                                                onChange={(e) => {
                                                                    if (e.target.checked) {
                                                                        setSelectedAssigneeIds([...selectedAssigneeIds, 'unassigned']);
                                                                    } else {
                                                                        setSelectedAssigneeIds(selectedAssigneeIds.filter(id => id !== 'unassigned'));
                                                                    }
                                                                }}
                                                                className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                                                            />
                                                            <span className="text-[13px] font-medium text-foreground/90 group-hover:text-primary">Unassigned</span>
                                                        </label>

                                                        {(users || []).filter((u: any) => (u?.name || '').toLowerCase().includes((assigneeSearchTerm || '').toLowerCase())).map((user: any, uIdx: number) => (
                                                            <label key={user?.userOrgId || user?.id || `user-filter-${uIdx}`} className="flex items-center gap-3 px-3 py-2 hover:bg-muted/50 rounded-xl cursor-pointer group transition-colors">
                                                                <input 
                                                                    type="checkbox"
                                                                    checked={selectedAssigneeIds.includes(user.userOrgId)}
                                                                    onChange={(e) => {
                                                                        if (e.target.checked) {
                                                                            setSelectedAssigneeIds([...selectedAssigneeIds, user.userOrgId]);
                                                                        } else {
                                                                            setSelectedAssigneeIds(selectedAssigneeIds.filter(id => id !== user.userOrgId));
                                                                        }
                                                                    }}
                                                                    className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                                                                />
                                                                <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center text-[11px] font-bold text-muted-foreground border border-border">
                                                                    {(user?.name || '').split(' ').filter(Boolean).map((n: string) => n[0]).join('').slice(0, 2)}
                                                                </div>
                                                                <span className="text-[13px] font-medium text-foreground/90 group-hover:text-primary truncate">{user.name}</span>
                                                            </label>
                                                        ))}
                                                    </div>
                                                </div>
                                                <div className="p-4 bg-muted/50 flex items-center justify-between border-t border-gray-100">
                                                    <span className="text-[13px] text-muted-foreground font-medium">{selectedAssigneeIds.length} selected</span>
                                                    <div className="flex gap-2">
                                                        <button 
                                                            onClick={() => setIsAssigneeFilterOpen(false)}
                                                            className="px-5 py-2 text-[14px] font-bold text-gray-600 bg-card border border-gray-300 rounded-xl hover:bg-muted/50 transition-all shadow-sm cursor-pointer"
                                                        >
                                                            Cancel
                                                        </button>
                                                        <button 
                                                            onClick={() => setIsAssigneeFilterOpen(false)}
                                                            className="px-6 py-2 bg-primary text-white text-[14px] font-semibold rounded-xl shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all cursor-pointer"
                                                        >
                                                            Save
                                                        </button>
                                                    </div>
                                                </div>
                                            </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>
                        )}

                        {/* Location Filter */}
                        {visibleFilterColumns.includes('location') && (
                            <div className="relative flex items-center">
                                <MapPin className="absolute left-3 w-3.5 h-3.5 text-emerald-600 pointer-events-none" />
                                <select 
                                    value={filterLocationId}
                                    onChange={(e) => setFilterLocationId(e.target.value)}
                                    className={cn(
                                        "pl-7 pr-6 py-1 h-7 rounded-l-lg text-[11px] font-bold outline-none shadow-sm transition-colors cursor-pointer appearance-none border border-r-0",
                                        filterLocationId !== 'All' ? "bg-primary/10 border-primary/50 text-primary" : "bg-card border-border text-foreground/80 hover:bg-muted"
                                    )}
                                >
                                    <option value="All">Location</option>
                                    {(locations || []).map((l: any, idx: number) => (
                                        <option key={l.id ? `loc-opt-${l.id}` : `loc-opt-${idx}`} value={l.id}>{l.name}</option>
                                    ))}
                                </select>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFilterLocationId('All');
                                        setVisibleFilterColumns(prev => prev.filter(id => id !== 'location'));
                                    }}
                                    className={cn(
                                        "px-1.5 py-1 h-7 rounded-r-lg text-[11px] font-bold transition-all border border-l-0 cursor-pointer flex items-center justify-center hover:bg-muted",
                                        filterLocationId !== 'All' ? "bg-primary/10 border-primary/50 text-primary" : "bg-card border-border text-foreground/80 hover:bg-muted"
                                    )}
                                    title="Remove Location filter"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        )}

                        {/* Department Filter */}
                        {visibleFilterColumns.includes('department') && (
                            <div className="relative flex items-center">
                                <select 
                                    value={filterDepartmentId}
                                    onChange={(e) => setFilterDepartmentId(e.target.value)}
                                    className={cn(
                                        "px-2.5 py-1 h-7 rounded-l-lg text-[11px] font-bold outline-none shadow-sm transition-colors cursor-pointer appearance-none border border-r-0",
                                        filterDepartmentId !== 'All' ? "bg-primary/10 border-primary/50 text-primary" : "bg-card border-border text-foreground/80 hover:bg-muted hover:bg-indigo-500/20"
                                    )}
                                >
                                    <option value="All">Department</option>
                                    {(departmentLocationOptions || []).map((d: any, idx: number) => (
                                        <option key={d.id ? `dept-opt-${d.id}` : `dept-opt-${idx}`} value={d.id}>{d.name}</option>
                                    ))}
                                </select>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFilterDepartmentId('All');
                                        setVisibleFilterColumns(prev => prev.filter(id => id !== 'department'));
                                    }}
                                    className={cn(
                                        "px-1.5 py-1 h-7 rounded-r-lg text-[11px] font-bold transition-all border border-l-0 cursor-pointer flex items-center justify-center hover:bg-muted",
                                        filterDepartmentId !== 'All' ? "bg-primary/10 border-primary/50 text-primary" : "bg-card border-border text-foreground/80 hover:bg-muted"
                                    )}
                                    title="Remove Department filter"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        )}

                        {/* Progress Filter */}
                        {visibleFilterColumns.includes('woStatus') && (
                            <div className="relative flex items-center">
                                <select 
                                    value={filterProgress}
                                    onChange={(e) => setFilterProgress(e.target.value)}
                                    className={cn(
                                        "px-2.5 py-1 h-7 rounded-l-lg text-[11px] font-bold outline-none shadow-sm transition-colors cursor-pointer appearance-none border border-r-0",
                                        filterProgress !== 'All' ? "bg-primary/10 border-primary/50 text-primary" : "bg-card border-border text-foreground/80 hover:bg-muted hover:bg-teal-500/20"
                                    )}
                                >
                                    <option value="All">Progress</option>
                                    {(progressOptions || []).map((po: any) => (
                                        <option key={po.id || po.label} value={po.label}>{po.label}</option>
                                    ))}
                                </select>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFilterProgress('All');
                                        setVisibleFilterColumns(prev => prev.filter(id => id !== 'woStatus'));
                                    }}
                                    className={cn(
                                        "px-1.5 py-1 h-7 rounded-r-lg text-[11px] font-bold transition-all border border-l-0 cursor-pointer flex items-center justify-center hover:bg-muted",
                                        filterProgress !== 'All' ? "bg-primary/10 border-primary/50 text-primary" : "bg-card border-border text-foreground/80 hover:bg-muted"
                                    )}
                                    title="Remove Progress filter"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        )}

                        {/* Category Filter */}
                        {visibleFilterColumns.includes('category') && (
                            <div className="relative flex items-center">
                                <select 
                                    value={filterCategory}
                                    onChange={(e) => setFilterCategory(e.target.value)}
                                    className={cn(
                                        "px-2.5 py-1 h-7 rounded-l-lg text-[11px] font-bold outline-none shadow-sm transition-colors cursor-pointer appearance-none border border-r-0",
                                        filterCategory !== 'All' ? "bg-primary/10 border-primary/50 text-primary" : "bg-card border-border text-foreground/80 hover:bg-muted hover:bg-cyan-500/20"
                                    )}
                                >
                                    <option value="All">Category</option>
                                    {((woCategories?.length ? woCategories : categories) || []).map((c: any, idx: number) => (
                                        <option key={c.id || `cat-${idx}`} value={c.name || c.id}>{c.name}</option>
                                    ))}
                                </select>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFilterCategory('All');
                                        setVisibleFilterColumns(prev => prev.filter(id => id !== 'category'));
                                    }}
                                    className={cn(
                                        "px-1.5 py-1 h-7 rounded-r-lg text-[11px] font-bold transition-all border border-l-0 cursor-pointer flex items-center justify-center hover:bg-muted",
                                        filterCategory !== 'All' ? "bg-primary/10 border-primary/50 text-primary" : "bg-card border-border text-foreground/80 hover:bg-muted"
                                    )}
                                    title="Remove Category filter"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        )}

                        {/* Team Filter */}
                        {visibleFilterColumns.includes('team') && (
                            <div className="relative flex items-center">
                                <select 
                                    value={filterTeam}
                                    onChange={(e) => setFilterTeam(e.target.value)}
                                    className={cn(
                                        "px-2.5 py-1 h-7 rounded-l-lg text-[11px] font-bold outline-none shadow-sm transition-colors cursor-pointer appearance-none border border-r-0",
                                        filterTeam !== 'All' ? "bg-primary/10 border-primary/50 text-primary" : "bg-card border-border text-foreground/80 hover:bg-muted hover:bg-fuchsia-500/20"
                                    )}
                                >
                                    <option value="All">Team</option>
                                    {(teams || []).map((t: any, idx: number) => (
                                        <option key={t.id || `team-${idx}`} value={t.name || t.id}>{t.name}</option>
                                    ))}
                                </select>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFilterTeam('All');
                                        setVisibleFilterColumns(prev => prev.filter(id => id !== 'team'));
                                    }}
                                    className={cn(
                                        "px-1.5 py-1 h-7 rounded-r-lg text-[11px] font-bold transition-all border border-l-0 cursor-pointer flex items-center justify-center hover:bg-muted",
                                        filterTeam !== 'All' ? "bg-primary/10 border-primary/50 text-primary" : "bg-card border-border text-foreground/80 hover:bg-muted"
                                    )}
                                    title="Remove Team filter"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        )}

                        {/* Period / Raised On Calendar Filter */}
                        {(visibleFilterColumns.includes('submittedDate') || visibleFilterColumns.includes('period')) && (
                            <div className="relative flex items-center">
                                <button 
                                    type="button"
                                    onClick={() => setIsPeriodFilterOpen(!isPeriodFilterOpen)}
                                    className={cn(
                                        "flex items-center gap-1.5 pl-3 pr-2 py-1.5 rounded-l-lg text-sm font-medium transition-all border border-r-0 cursor-pointer",
                                        (filterPeriodFrom || filterPeriodTo) 
                                            ? "bg-primary/10 border-primary/50 text-primary" 
                                            : "bg-card border-border text-foreground/80 hover:bg-muted dark:text-emerald-400 hover:bg-emerald-500/20"
                                    )}
                                    title="Filter by Period (Raised On)"
                                >
                                    <div className="w-4 h-4 rounded-full border border-border flex items-center justify-center">
                                        <Calendar className="w-2.5 h-2.5 text-muted-foreground" />
                                    </div>
                                    <span>
                                        {filterPeriodFrom || filterPeriodTo
                                            ? `${filterPeriodFrom || 'Start'} → ${filterPeriodTo || 'Now'}`
                                            : 'Period'}
                                    </span>
                                    <ChevronDown className={cn("w-3.5 h-3.5 opacity-60 transition-transform duration-200", isPeriodFilterOpen && "rotate-180")} />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFilterPeriodFrom('');
                                        setFilterPeriodTo('');
                                        setVisibleFilterColumns(prev => prev.filter(id => id !== 'submittedDate' && id !== 'period'));
                                    }}
                                    className={cn(
                                        "px-1.5 py-1 h-7 rounded-r-lg text-[11px] font-bold transition-all border border-l-0 cursor-pointer flex items-center justify-center hover:bg-muted",
                                        (filterPeriodFrom || filterPeriodTo) 
                                            ? "bg-primary/10 border-primary/50 text-primary" 
                                            : "bg-card border-border text-foreground/80 hover:bg-muted dark:text-emerald-400"
                                    )}
                                    title="Clear & remove Period filter"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>

                                {isPeriodFilterOpen && (
                                    <div className="fixed inset-0 z-[60]" onClick={() => setIsPeriodFilterOpen(false)} />
                                )}
                                <AnimatePresence>
                                    {isPeriodFilterOpen && (
                                        <motion.div
                                            key="period-filter-dropdown"
                                            initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                            animate={{ opacity: 1, y: 0, scale: 1 }}
                                            exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                            className="absolute top-full left-0 mt-2 w-72 bg-card rounded-2xl shadow-2xl border border-border z-[70] p-4 space-y-3 font-outfit"
                                        >
                                                <div className="flex items-center justify-between pb-2 border-b border-border/60">
                                                    <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                                                        <Calendar className="w-4 h-4 text-primary" />
                                                        <span>Period (Raised On)</span>
                                                    </div>
                                                    {(filterPeriodFrom || filterPeriodTo) && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setFilterPeriodFrom('');
                                                                setFilterPeriodTo('');
                                                            }}
                                                            className="text-[11px] font-bold text-rose-500 hover:text-rose-600 transition-colors cursor-pointer"
                                                        >
                                                            Clear
                                                        </button>
                                                    )}
                                                </div>

                                                {/* Quick Presets */}
                                                <div className="grid grid-cols-2 gap-1.5">
                                                    {[
                                                        { label: 'Today', getRange: () => {
                                                            const today = new Date().toISOString().split('T')[0];
                                                            return { from: today, to: today };
                                                        }},
                                                        { label: 'Last 7 Days', getRange: () => {
                                                            const to = new Date().toISOString().split('T')[0];
                                                            const from = new Date(Date.now() - 7 * 86400000).toISOString().split('T')[0];
                                                            return { from, to };
                                                        }},
                                                        { label: 'This Month', getRange: () => {
                                                            const now = new Date();
                                                            const from = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
                                                            const to = new Date().toISOString().split('T')[0];
                                                            return { from, to };
                                                        }},
                                                        { label: 'Last 30 Days', getRange: () => {
                                                            const to = new Date().toISOString().split('T')[0];
                                                            const from = new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0];
                                                            return { from, to };
                                                        }},
                                                    ].map((preset) => (
                                                        <button
                                                            key={preset.label}
                                                            type="button"
                                                            onClick={() => {
                                                                const r = preset.getRange();
                                                                setFilterPeriodFrom(r.from);
                                                                setFilterPeriodTo(r.to);
                                                            }}
                                                            className="px-2 py-1 text-[11px] font-bold rounded-lg bg-muted/60 hover:bg-primary/10 hover:text-primary transition-colors text-muted-foreground text-center cursor-pointer"
                                                        >
                                                            {preset.label}
                                                        </button>
                                                    ))}
                                                </div>

                                                {/* Calendar Date Pickers: From – To */}
                                                <div className="space-y-2 pt-1">
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                                                            From
                                                        </label>
                                                        <input
                                                            type="date"
                                                            aria-label="Filter period from date"
                                                            value={filterPeriodFrom}
                                                            onChange={(e) => setFilterPeriodFrom(e.target.value)}
                                                            className="w-full h-9 px-2.5 bg-muted/40 border border-border rounded-xl text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary/20 focus:border-primary"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                                                            To
                                                        </label>
                                                        <input
                                                            type="date"
                                                            aria-label="Filter period to date"
                                                            value={filterPeriodTo}
                                                            onChange={(e) => setFilterPeriodTo(e.target.value)}
                                                            className="w-full h-9 px-2.5 bg-muted/40 border border-border rounded-xl text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary/20 focus:border-primary"
                                                        />
                                                    </div>
                                                </div>

                                                {/* Footer */}
                                                <div className="pt-2 border-t border-border/50 flex items-center justify-end">
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsPeriodFilterOpen(false)}
                                                        className="px-3.5 py-1.5 bg-primary text-white text-xs font-bold rounded-xl hover:bg-primary/90 transition-all shadow-sm cursor-pointer"
                                                    >
                                                        Done
                                                    </button>
                                                </div>
                                            </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>
                        )}

                        {/* Dynamic filter pills for all other table columns */}
                        {visibleFilterColumns
                            .filter(colId => !['asset', 'condition', 'status', 'priority', 'assignedTo', 'location', 'department', 'woStatus', 'category', 'team', 'submittedDate', 'period'].includes(colId))
                            .map(colId => {
                                const colDef = filterableColumns.find(c => c.id === colId);
                                const label = colDef?.label || colId;
                                const val = columnFilterValues[colId] || '';
                                return (
                                    <div key={colId} className="relative flex items-center bg-muted/60 border border-border rounded-md text-xs pl-2.5 pr-1 py-1 gap-1.5 shadow-sm">
                                        <span className="font-bold text-foreground/80">{label}:</span>
                                        <input
                                            type="text"
                                            value={val}
                                            onChange={(e) => setColumnFilterValues(prev => ({ ...prev, [colId]: e.target.value }))}
                                            placeholder={`Filter ${label}...`}
                                            className="bg-transparent text-xs outline-none w-28 placeholder:text-muted-foreground/50 font-medium"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => {
                                                handleClearColumnFilter(colId);
                                                setVisibleFilterColumns(prev => prev.filter(id => id !== colId));
                                            }}
                                            className="text-muted-foreground hover:text-rose-500 p-0.5 rounded cursor-pointer transition-colors"
                                            title={`Remove ${label} filter`}
                                        >
                                            <X className="w-3 h-3" />
                                        </button>
                                    </div>
                                );
                            })}

                        <button 
                            onClick={handleResetAllFilters}
                            className="text-xs text-primary font-semibold hover:underline ml-2 cursor-pointer"
                        >
                            Reset Filters
                        </button>
                        <button className="text-xs text-foreground/80 font-semibold hover:text-foreground ml-auto">Save View</button>
                    </div>

                    {/* Floating Bulk Action Bar */}
                    <AnimatePresence>
                        {selectedRequestIds.length > 0 && (
                            <motion.div
                                key="floating-bulk-bar"
                                initial={{ y: 20, opacity: 0 }}
                                animate={{ y: 0, opacity: 1 }}
                                exit={{ y: 20, opacity: 0 }}
                                className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-4 border border-slate-700/60 font-outfit"
                            >
                                <div className="flex items-center gap-2">
                                    <span className="w-6 h-6 rounded-full bg-primary text-white text-xs font-semibold flex items-center justify-center">
                                        {selectedRequestIds.length}
                                    </span>
                                    <span className="text-sm font-bold">Request{selectedRequestIds.length !== 1 ? 's' : ''} Selected</span>
                                </div>
                                <div className="h-4 w-px bg-slate-700" />
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setSelectedRequestIds([])}
                                        className="px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
                                    >
                                        Deselect All
                                    </button>
                                    {canDeleteRequests && (
                                        <button
                                            type="button"
                                            onClick={handleBulkDelete}
                                            disabled={bulkDeleteRequests.isPending}
                                            className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 shadow-lg shadow-rose-900/30 active:scale-95 disabled:opacity-50"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                            {bulkDeleteRequests.isPending ? 'Deleting...' : 'Delete Selected'}
                                        </button>
                                    )}
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Table Area */}
                    <div className="flex-1 min-h-0 overflow-auto custom-scrollbar rounded-b-xl">
                        <table className="w-full text-left border-collapse min-w-max">
                            <thead className="bg-primary sticky top-0 z-30">
                                <tr>
                                    {/* Intersection cell: sticky both top AND left — must be z-40 to beat both scroll planes */}
                                    <th key="col-header-select-all" className="px-3 py-2.5 border-b border-primary/20 w-12 min-w-[48px] max-w-[48px] text-center sticky left-0 top-0 z-40 bg-primary">
                                        <input 
                                            type="checkbox" 
                                            checked={sortedRequests.length > 0 && selectedRequestIds.length === sortedRequests.length}
                                            onChange={handleSelectAll}
                                            className="rounded border-white/50 text-primary focus:ring-white/50 cursor-pointer" 
                                        />
                                    </th>
                                    {activeVisibleColumns.map((col, colIdx) => renderTableHeader(col, colIdx))}
                                    <th key="col-header-actions" className="px-3 py-2.5 border-b border-primary/20 pr-4"></th>
                                </tr>
                            </thead>

                            <tbody className="divide-y divide-gray-100 bg-card">
                                {isLoading || sortedRequests.length === 0 ? null : (
                                    sortedRequests.map((request: any, reqIdx: number) => (
                                        <tr 
                                            key={request?.id || `req-${reqIdx}`} 
                                            onClick={() => { 
                                                setSelectedRequestId(request.id); 
                                                setIsDetailModalOpen(true); 
                                            }}
                                            className="hover:bg-muted/50 transition-colors group cursor-pointer"
                                        >
                                            {/* Checkbox — sticky left-0, opaque bg so scrolled content never shows through */}
                                            <td key="col-cell-select" className="w-12 min-w-[48px] max-w-[48px] px-3 py-2.5 text-center sticky left-0 z-10 bg-card group-hover:bg-muted transition-colors after:absolute after:inset-y-0 after:right-0 after:w-px after:bg-muted">
                                                <input 
                                                    type="checkbox" 
                                                    checked={selectedRequestIds.includes(request.id)}
                                                    onChange={(e) => handleToggleSelect(request.id, e)}
                                                    onClick={(e) => e.stopPropagation()}
                                                    className="rounded border-gray-300 text-primary focus:ring-primary cursor-pointer" 
                                                />
                                            </td>
                                            {activeVisibleColumns.map((col, colIdx) => renderTableCell(col, request, colIdx))}
                                            <td key="col-cell-actions" className="px-3 py-2.5 text-right">
                                                <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                                    {isOwnerOrAdmin && ['TO_ACKNOWLEDGE', 'PENDING'].includes(String(request.status || '').toUpperCase()) && (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                acknowledgeRequest.mutate(request.id);
                                                            }}
                                                            disabled={acknowledgeRequest.isPending}
                                                            className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 rounded-md text-xs font-bold transition-colors border border-sky-200/50 whitespace-nowrap"
                                                        >
                                                            Acknowledge
                                                        </button>
                                                    )}
                                                    {isOwnerOrAdmin && ['TO_ACKNOWLEDGE', 'TO_ALLOCATE', 'PENDING'].includes(String(request.status || '').toUpperCase()) && (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => { e.stopPropagation(); setSelectedRequestId(request.id); setIsDetailModalOpen(true); }}
                                                            className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-md text-xs font-bold transition-colors border border-emerald-200/50 whitespace-nowrap"
                                                        >
                                                            Allocate
                                                        </button>
                                                    )}
                                                    {canDeleteRequests && (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => handleDeleteSingle(request.id, request.title, e)}
                                                            disabled={deleteRequest.isPending}
                                                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                                            title="Delete Request"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                        {/* Outside the wide table and pinned left, so it stays centred in view */}
                        {(isLoading || sortedRequests.length === 0) && (
                            <div className="sticky left-0 w-full py-16 flex flex-col items-center justify-center gap-2 text-center text-muted-foreground">
                                {isLoading ? (
                                    <>
                                        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                                        <p className="text-sm">Loading requests...</p>
                                    </>
                                ) : (
                                    <>
                                        <Inbox className="w-8 h-8 opacity-40" />
                                        <p className="text-sm font-semibold text-foreground">0 Results Returned</p>
                                        <p className="text-xs">Adjust your filters to see more requests.</p>
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            ) : (
                <div className="fixed inset-0 z-[200] bg-card flex flex-col md:flex-row w-full h-full overflow-hidden animate-in fade-in">
                    {/* Settings Sidebar */}
                    {(!isMobile || showMobileSettingsMenu) && (
                        <div className="w-full md:w-[280px] border-b md:border-b-0 md:border-r border-gray-100 flex flex-col shrink-0 bg-card h-full overflow-y-auto">
                            <div className="p-8 flex items-center justify-between">
                                <h2 className="text-[18px] font-semibold text-slate-800 tracking-tight">Organization</h2>
                                {isMobile && (
                                    <button 
                                        onClick={() => setView('registry')}
                                        className="p-2 hover:bg-transparent rounded-full"
                                    >
                                        <Plus className="w-6 h-6 rotate-45 text-slate-400" />
                                    </button>
                                )}
                            </div>

                            <div className="flex-1 px-4 pb-8 space-y-8">
                                {/* Organization Section */}
                                <div className="space-y-1">
                                    {[
                                        { name: 'General', icon: Settings },
                                        { name: 'Automation', icon: Zap },
                                        { name: 'User Roles', icon: Users }
                                    ].map((item) => (
                                        <button 
                                            key={item.name} 
                                            onClick={() => {
                                                setActiveSettingsSection(item.name);
                                                if (isMobile) {
                                                    setShowMobileSettingsMenu(false);
                                                }
                                            }}
                                            className={cn(
                                                "w-full flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all group",
                                                activeSettingsSection === item.name ? "bg-primary/10/50 text-primary" : "text-muted-foreground hover:bg-transparent"
                                            )}
                                        >
                                            <item.icon className={cn("w-4 h-4", activeSettingsSection === item.name ? "text-primary" : "text-slate-400 group-hover:text-primary")} />
                                            <span className="text-[14px] font-bold">{item.name}</span>
                                        </button>
                                    ))}
                                </div>

                                {/* Modules Section */}
                                <div className="space-y-1">
                                    <h3 className="px-4 text-[11px] font-semibold text-slate-400 mb-3">Modules</h3>
                                    {[
                                        { name: 'Assets', icon: Box },
                                        { name: 'Parts & Inventory', icon: Package },
                                        { name: 'Request Board', icon: Inbox },
                                        { name: 'Work Orders', icon: ClipboardList },
                                        ...(isModuleEnabled('procurement') ? [{ name: 'Purchase Orders', icon: FileText }] : []),
                                        { name: 'Meters', icon: Gauge },
                                        { name: 'Tags', icon: Tag }
                                    ].map((item) => (
                                        <button 
                                            key={item.name} 
                                            onClick={() => {
                                                setActiveSettingsSection(item.name);
                                                if (isMobile) {
                                                    setShowMobileSettingsMenu(false);
                                                }
                                            }}
                                            className={cn(
                                                "w-full flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all group",
                                                activeSettingsSection === item.name ? "bg-primary/10/50 text-primary" : "text-muted-foreground hover:bg-transparent"
                                            )}
                                        >
                                            <item.icon className={cn("w-4 h-4", activeSettingsSection === item.name ? "text-primary" : "text-slate-400 group-hover:text-primary")} />
                                            <span className="text-[14px] font-bold">{item.name}</span>
                                        </button>
                                    ))}
                                </div>

                                {/* Advanced Section */}
                                <div className="space-y-1">
                                    <h3 className="px-4 text-[11px] font-semibold text-slate-400 mb-3">Advanced</h3>
                                    {[
                                        { name: 'API', icon: Code },
                                        { name: 'Authentication', icon: Fingerprint },
                                        { name: 'Webhooks', icon: Webhook }
                                    ].map((item) => (
                                        <button 
                                            key={item.name} 
                                            onClick={() => {
                                                setActiveSettingsSection(item.name);
                                                if (isMobile) {
                                                    setShowMobileSettingsMenu(false);
                                                }
                                            }}
                                            className={cn(
                                                "w-full flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all group",
                                                activeSettingsSection === item.name ? "bg-primary/10/50 text-primary" : "text-muted-foreground hover:bg-transparent"
                                            )}
                                        >
                                            <item.icon className={cn("w-4 h-4", activeSettingsSection === item.name ? "text-primary" : "text-slate-400 group-hover:text-primary")} />
                                            <span className="text-[14px] font-bold">{item.name}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {(!isMobile || !showMobileSettingsMenu) && (
                        <div className="flex-1 bg-card overflow-hidden h-full flex flex-col">
                            {isMobile && (
                                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-card sticky top-0 z-20 shrink-0">
                                    <button 
                                        onClick={() => setShowMobileSettingsMenu(true)}
                                        className="flex items-center gap-2 text-primary font-bold text-sm"
                                    >
                                        ← Settings Menu
                                    </button>
                                    <button 
                                        onClick={() => setView('registry')}
                                        className="p-1 text-slate-400 hover:text-slate-600"
                                    >
                                        <Plus className="w-5 h-5 rotate-45" />
                                    </button>
                                </div>
                            )}
                            <div className="flex-1 overflow-y-auto">
                                <div className="max-w-5xl mx-auto p-6 md:p-12 pt-8 md:pt-12 space-y-8">
                            {!['Automation', 'User Roles', 'Assets', 'Parts & Inventory', 'Work Orders', 'Purchase Orders', 'Meters', 'Tags', 'Authentication', 'Webhooks', 'Requests', 'Request Board'].includes(activeSettingsSection) && (
                                <div className="flex items-start justify-between">
                                    <div className="space-y-2">
                                        <h1 className="text-[36px] font-bold text-slate-800 tracking-tight">{activeSettingsSection} Settings</h1>
                                        <p className="text-[16px] text-slate-400 font-medium">Configure your organizational standards and frontline tools.</p>
                                    </div>
                                    <div className="flex items-center gap-4">
                                        <button 
                                            onClick={() => setView('registry')}
                                            className="px-6 py-2.5 bg-card border border-border text-slate-600 text-[13px] font-bold rounded-xl hover:bg-transparent transition-all shadow-sm"
                                        >
                                            Back to Registry
                                        </button>
                                        <button 
                                            onClick={() => {
                                                if (activeSettingsSection === 'General') {
                                                    updateGeneralSettings.mutate([
                                                        { key: 'general.language', value: language },
                                                        { key: 'general.dateFormat', value: dateFormat },
                                                        { key: 'general.currency', value: currency },
                                                        { key: 'general.timezone', value: timezone }
                                                    ]);
                                                } else {
                                                    updateSettings.mutate({ fieldSettings, formTasks });
                                                }
                                            }}
                                            disabled={updateSettings.isPending || updateGeneralSettings.isPending}
                                            className="px-8 py-2.5 bg-primary text-white text-[13px] font-semibold rounded-xl shadow-xl shadow-primary/20 hover:bg-primary/90 hover:shadow-primary/20 transition-all disabled:opacity-50"
                                        >
                                            {updateSettings.isPending || updateGeneralSettings.isPending ? 'Syncing...' : 'Save Changes'}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {activeSettingsSection === 'Purchase Orders' && (
                                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                                    <div className="flex items-start justify-between mb-8">
                                        <div className="space-y-2">
                                            <h1 className="text-[36px] font-bold text-slate-800 tracking-tight">Purchase Orders</h1>
                                            <p className="text-[16px] text-slate-400 font-medium">Configure your organizational standards for procurement and supply chain.</p>
                                        </div>
                                        <div className="flex items-center gap-4">
                                            <button 
                                                onClick={() => setView('registry')}
                                                className="px-6 py-2.5 bg-card border border-border text-slate-600 text-[13px] font-bold rounded-xl hover:bg-transparent transition-all shadow-sm"
                                            >
                                                Back to Registry
                                            </button>
                                        </div>
                                    </div>
                                    <PurchaseOrderSettingsWorkspace />
                                </div>
                            )}
                            
                            {activeSettingsSection === 'General' && (
                                <div className="space-y-12 animate-in fade-in slide-in-from-bottom-4 duration-500">
                                    <section className="grid grid-cols-1 md:grid-cols-3 gap-12 border-b border-gray-50 pb-16">
                                        <div className="space-y-2">
                                            <h3 className="text-[18px] font-semibold text-slate-800 tracking-tight">Language & Region</h3>
                                        </div>
                                        <div className="md:col-span-2 bg-card rounded-[32px] border border-gray-100 shadow-[0_8px_30px_rgb(0,0,0,0.02)] p-10 space-y-8">
                                            <div className="grid grid-cols-2 gap-8">
                                                <div className="space-y-3">
                                                    <label className="text-[12px] font-semibold text-slate-400 ml-1">Language</label>
                                                    <select 
                                                        value={language}
                                                        onChange={(e) => setLanguage(e.target.value)}
                                                        className="w-full bg-transparent hover:bg-card border-none rounded-2xl px-6 py-4 text-[14px] font-bold text-slate-600 transition-all appearance-none cursor-pointer relative bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%236B7280%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E')] bg-[length:0.7rem_auto] bg-[right_20px_center] bg-no-repeat shadow-sm"
                                                    >
                                                        <option value="English (US)">English (US)</option>
                                                        <option value="English (UK)">English (UK)</option>
                                                        <option value="Spanish">Spanish</option>
                                                        <option value="French">French</option>
                                                    </select>
                                                </div>
                                                <div className="space-y-3">
                                                    <label className="text-[12px] font-semibold text-slate-400 ml-1">Date Format</label>
                                                    <select 
                                                        value={dateFormat}
                                                        onChange={(e) => setDateFormat(e.target.value)}
                                                        className="w-full bg-transparent hover:bg-card border-none rounded-2xl px-6 py-4 text-[14px] font-bold text-slate-600 transition-all appearance-none cursor-pointer relative bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%236B7280%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E')] bg-[length:0.7rem_auto] bg-[right_20px_center] bg-no-repeat shadow-sm"
                                                    >
                                                        <option value="MM/DD/YY">MM/DD/YY</option>
                                                        <option value="DD/MM/YY">DD/MM/YY</option>
                                                        <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                                                    </select>
                                                </div>
                                            </div>
                                            <div className="space-y-3">
                                                <label className="text-[12px] font-semibold text-slate-400 ml-1">Currency</label>
                                                <select 
                                                    value={currency}
                                                    onChange={(e) => setCurrency(e.target.value)}
                                                    className="w-full bg-transparent hover:bg-card border-none rounded-2xl px-6 py-4 text-[14px] font-bold text-slate-600 transition-all appearance-none cursor-pointer relative bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%236B7280%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E')] bg-[length:0.7rem_auto] bg-[right_20px_center] bg-no-repeat shadow-sm"
                                                >
                                                    <option value="USD ($) — US Dollar">USD ($) — US Dollar</option>
                                                    <option value="INR (₹) — Indian Rupee">INR (₹) — Indian Rupee</option>
                                                    <option value="EUR (€) — Euro">EUR (€) — Euro</option>
                                                    <option value="GBP (£) — British Pound">GBP (£) — British Pound</option>
                                                </select>
                                            </div>
                                            <div className="space-y-3">
                                                <label className="text-[12px] font-semibold text-slate-400 ml-1">Time Zone</label>
                                                <select 
                                                    value={timezone}
                                                    onChange={(e) => setTimezone(e.target.value)}
                                                    className="w-full bg-transparent hover:bg-card border-none rounded-2xl px-6 py-4 text-[14px] font-bold text-slate-600 transition-all appearance-none cursor-pointer relative bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%236B7280%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E')] bg-[length:0.7rem_auto] bg-[right_20px_center] bg-no-repeat shadow-sm"
                                                >
                                                    <option value="Asia/Calcutta +05:30 IST">Asia/Calcutta +05:30 IST</option>
                                                    <option value="America/New_York -05:00 EST">America/New_York -05:00 EST</option>
                                                    <option value="Europe/London +00:00 GMT">Europe/London +00:00 GMT</option>
                                                </select>
                                            </div>
                                        </div>
                                    </section>
                                </div>
                            )}

                            {activeSettingsSection === 'Automation' && (
                                <div className="space-y-12 animate-in fade-in slide-in-from-bottom-4 duration-500">
                                    <div className="flex items-start justify-between">
                                        <div className="space-y-4 max-w-4xl">
                                            <h2 className="text-[28px] font-bold text-slate-800 tracking-tight">Automated Workflows</h2>
                                            <p className="text-[15px] text-muted-foreground font-medium leading-relaxed">
                                                Create custom workflows as easy as If, And, Then. Save time and easily assign your work orders automatically through workflows to customize {companyName} for the way your team operates. 
                                                Check out our <span className="text-primary hover:underline cursor-pointer font-bold">Workflows Library</span> to see how others in your industry are using automated workflows.
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-4">
                                            <button 
                                                onClick={() => setView('registry')}
                                                className="px-6 py-2.5 bg-card border border-border text-slate-600 text-[13px] font-bold rounded-xl hover:bg-transparent transition-all shadow-sm"
                                            >
                                                Back to Registry
                                            </button>
                                            <button 
                                                onClick={() => setIsCreateWorkflowModalOpen(true)}
                                                className="px-8 py-2.5 bg-primary text-white text-[13px] font-semibold rounded-xl shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all"
                                            >
                                                Create
                                            </button>
                                        </div>
                                    </div>

                                    {workflows.length === 0 ? (
                                        <div className="bg-card rounded-[40px] border border-gray-100 shadow-[0_8px_40px_rgb(0,0,0,0.02)] flex flex-col items-center justify-center py-40 px-12 text-center space-y-8">
                                            <div className="w-24 h-24 bg-transparent rounded-3xl flex items-center justify-center">
                                                <div className="w-16 h-16 bg-card rounded-2xl shadow-sm flex items-center justify-center">
                                                    <Zap className="w-8 h-8 text-primary/80" />
                                                </div>
                                            </div>
                                            <div className="space-y-3 max-w-sm">
                                                <h3 className="text-[20px] font-semibold text-slate-800">No Automated Workflows</h3>
                                                <p className="text-[14px] text-slate-400 font-medium leading-relaxed">
                                                    Your automated workflows will appear here once you create them.
                                                </p>
                                            </div>
                                            <button 
                                                onClick={() => setIsCreateWorkflowModalOpen(true)}
                                                className="px-8 py-3 bg-primary text-white text-[14px] font-semibold rounded-xl shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all"
                                            >
                                                Create Automated Workflow
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-1 gap-6">
                                            {(workflows || []).map(rule => (
                                                <div key={rule.id} className="bg-card border border-gray-100 rounded-3xl p-8 flex items-center justify-between shadow-[0_4px_20px_rgba(0,0,0,0.02)] hover:border-primary/10 transition-all group">
                                                    <div className="flex items-center gap-6">
                                                        <div className="w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center">
                                                            <Zap className="w-6 h-6 text-primary/80" />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <h3 className="text-[16px] font-semibold text-slate-800">{rule.name}</h3>
                                                            <div className="flex items-center gap-2 text-[13px] font-medium text-slate-400">
                                                                <span>If {rule.trigger.replace(/_/g, ' ')}</span>
                                                                <span className="w-1 h-1 bg-slate-200 rounded-full" />
                                                                <span className="text-primary/80">Then execute automation</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-6">
                                                        <button 
                                                            onClick={() => updateWorkflow.mutate({ id: rule.id, isActive: !rule.isActive })}
                                                            className={cn(
                                                                "w-12 h-6 rounded-full relative transition-all duration-300",
                                                                rule.isActive ? "bg-primary" : "bg-slate-200"
                                                            )}
                                                        >
                                                            <div className={cn(
                                                                "absolute top-1 w-4 h-4 bg-card rounded-full transition-all duration-300",
                                                                rule.isActive ? "left-7" : "left-1"
                                                            )} />
                                                        </button>
                                                        <button 
                                                            onClick={() => deleteWorkflow.mutate(rule.id)}
                                                            className="p-3 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all"
                                                        >
                                                            <Trash2 className="w-5 h-5" />
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            {activeSettingsSection === 'User Roles' && (
                                <RolesWorkspace />
                            )}

                            {activeSettingsSection === 'Assets' && (
                                <AssetSettingsWorkspace />
                            )}

                            {activeSettingsSection === 'Parts & Inventory' && (
                                <PartsSettingsWorkspace />
                            )}

                            {activeSettingsSection === 'Work Orders' && (
                                <WorkOrderSettingsWorkspace />
                            )}

                            {activeSettingsSection === 'Meters' && (
                                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                                    <div className="flex items-start justify-between mb-8">
                                        <div className="space-y-2">
                                            <h1 className="text-[36px] font-bold text-slate-800 tracking-tight">Meters</h1>
                                            <p className="text-[16px] text-slate-400 font-medium">Manage your meter categories and tracking standards.</p>
                                        </div>
                                        <button 
                                            onClick={() => setView('registry')}
                                            className="px-6 py-2.5 bg-card border border-border text-slate-600 text-[13px] font-bold rounded-xl hover:bg-transparent transition-all shadow-sm"
                                        >
                                            Back to Registry
                                        </button>
                                    </div>
                                    <MeterSettingsWorkspace />
                                </div>
                            )}

                            {activeSettingsSection === 'Tags' && (
                                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                                    <div className="flex items-start justify-between mb-8">
                                        <div className="space-y-2">
                                            <h1 className="text-[36px] font-bold text-slate-800 tracking-tight">Tags</h1>
                                            <p className="text-[16px] text-slate-400 font-medium">Manage global organizational tags for various models.</p>
                                        </div>
                                        <button 
                                            onClick={() => setView('registry')}
                                            className="px-6 py-2.5 bg-card border border-border text-slate-600 text-[13px] font-bold rounded-xl hover:bg-transparent transition-all shadow-sm"
                                        >
                                            Back to Registry
                                        </button>
                                    </div>
                                    <TagSettingsWorkspace />
                                </div>
                            )}

                            {activeSettingsSection === 'Authentication' && (
                                <AuthSettingsWorkspace />
                            )}

                            {activeSettingsSection === 'Webhooks' && (
                                <div className="max-w-5xl">
                                    <WebhookSettingsWorkspace />
                                </div>
                            )}

                            {(activeSettingsSection === 'Requests' || activeSettingsSection === 'Request Board') && (
                                <RequestsSettingsWorkspace 
                                    initialTab={requestsSettingsTab}
                                    onBack={() => setView('registry')} 
                                />
                            )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Location Picker Modal */}
            <AnimatePresence>
                {isLocationPickerOpen && (
                    <div key="location-picker-modal-root" className="fixed inset-0 z-[230] flex items-center justify-center p-6">
                        <motion.div 
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-[#050505]/20 backdrop-blur-[2px]" 
                            onClick={() => setIsLocationPickerOpen(false)} 
                        />
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            className="relative w-full max-w-[500px] bg-card rounded-[32px] shadow-2xl overflow-hidden shadow-primary/20"
                        >
                            <div className="p-6 border-b border-gray-50 flex items-center justify-between">
                                <h2 className="text-[18px] font-semibold text-slate-800">Select Locations</h2>
                                <button onClick={() => setIsLocationPickerOpen(false)} className="p-2 hover:bg-muted/50 rounded-full transition-colors">
                                    <Plus className="w-5 h-5 rotate-45 text-gray-400 hover:text-gray-600" />
                                </button>
                            </div>

                            <div className="p-6 space-y-6">
                                <div className="relative">
                                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                    <input 
                                        placeholder="Search"
                                        className="w-full pl-11 pr-4 py-2.5 bg-transparent border border-slate-100 rounded-xl text-[14px] font-medium focus:bg-card focus:ring-2 focus:ring-primary/20 transition-all"
                                    />
                                </div>

                                <div className="flex items-center justify-between px-1">
                                    <span className="text-[14px] font-bold text-foreground/90">Include sub-locations in selection</span>
                                    <button 
                                        onClick={() => setIncludeSubLocations(!includeSubLocations)}
                                        className={cn(
                                            "w-11 h-5 rounded-full relative transition-all duration-300",
                                            includeSubLocations ? "bg-primary" : "bg-slate-200"
                                        )}
                                    >
                                        <div className={cn(
                                            "absolute top-0.5 w-4 h-4 bg-card rounded-full transition-all duration-300 shadow-sm",
                                            includeSubLocations ? "right-0.5" : "left-0.5"
                                        )} />
                                    </button>
                                </div>

                                <div className="max-h-[300px] overflow-y-auto custom-scrollbar space-y-1">
                                    {(locations || []).filter((l: Location) => !l.parentId).map((loc: Location) => (
                                        <div key={loc.id} className="group flex items-center justify-between p-3 hover:bg-transparent rounded-2xl transition-all cursor-pointer">
                                            <div className="flex items-center gap-3">
                                                <ChevronRight className="w-4 h-4 text-slate-400" />
                                                <input 
                                                    type="checkbox"
                                                    checked={tempSelectedLocationIds.includes(loc.id)}
                                                    onChange={() => toggleTempLocation(loc.id)}
                                                    className="w-5 h-5 rounded-md border-border text-primary focus:ring-primary/20"
                                                />
                                                <span className="text-[15px] font-bold text-foreground/90">{loc.name}</span>
                                            </div>
                                            <span className="text-[12px] font-bold text-slate-400">1 sub-location</span>
                                        </div>
                                    ))}
                                    {locations.length === 0 && (
                                        <div className="py-12 text-center space-y-2">
                                            <MapPin className="w-8 h-8 text-slate-200 mx-auto" />
                                            <p className="text-[13px] text-slate-400 font-medium">No locations found</p>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="p-6 bg-transparent/50 border-t border-gray-50 flex items-center justify-between">
                                <span className="text-[14px] font-bold text-muted-foreground">{tempSelectedLocationIds.length} selected</span>
                                <div className="flex items-center gap-3">
                                    <button 
                                        onClick={() => setIsLocationPickerOpen(false)}
                                        className="px-6 py-2.5 bg-card border border-border text-slate-600 text-[14px] font-bold rounded-xl hover:bg-transparent transition-all shadow-sm"
                                    >
                                        Cancel
                                    </button>
                                    <button 
                                        onClick={() => setIsLocationPickerOpen(false)}
                                        className="px-8 py-2.5 bg-primary text-white text-[14px] font-semibold rounded-xl shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all"
                                    >
                                        Save
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
            <AnimatePresence>
                {isCreatePortalModalOpen && (
                    <div key="create-portal-modal-root" className="fixed inset-0 z-[220] flex items-center justify-center p-6">
                        <motion.div 
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-[#050505]/60 backdrop-blur-xl" 
                            onClick={() => setIsCreatePortalModalOpen(false)} 
                        />
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            className="relative w-full max-w-[800px] h-[90vh] bg-card rounded-[40px] shadow-2xl overflow-hidden flex flex-col"
                        >
                            <div className="p-8 border-b border-gray-100 flex items-center justify-between shrink-0">
                                <h2 className="text-[20px] font-semibold text-slate-800 tracking-tight">Create New Portal</h2>
                                <button onClick={() => setIsCreatePortalModalOpen(false)} className="p-2 hover:bg-muted rounded-full transition-colors">
                                    <Plus className="w-6 h-6 rotate-45 text-gray-400 hover:text-gray-600" />
                                </button>
                            </div>

                            <div className="flex-1 overflow-y-auto p-12 space-y-12">
                                {/* Section 1: Details */}
                                <section className="space-y-6">
                                    <h3 className="text-[18px] font-semibold text-slate-800 tracking-tight">Request Portal Details</h3>
                                    <div className="space-y-4">
                                        <div className="space-y-2">
                                            <label className="text-[13px] font-bold text-muted-foreground ml-1">Portal Name</label>
                                            <input 
                                                value={portalFormData.name}
                                                onChange={(e) => setPortalFormData({ ...portalFormData, name: e.target.value })}
                                                placeholder="Portal Name"
                                                className="w-full bg-transparent border border-border rounded-xl px-4 py-3.5 text-[15px] font-medium text-foreground/90 focus:bg-card focus:ring-2 focus:ring-primary/20 transition-all placeholder:text-slate-400"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-[13px] font-bold text-muted-foreground ml-1">Custom Url</label>
                                            <div className="relative">
                                                <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-[14px] font-medium pointer-events-none">
                                                    https://request-portal.{companyName.toLowerCase().replace(/\s+/g, '')}.com/
                                                </div>
                                                <input 
                                                    value={portalFormData.customUrl}
                                                    onChange={(e) => setPortalFormData({ ...portalFormData, customUrl: e.target.value })}
                                                    className="w-full bg-transparent border border-border rounded-xl pl-[280px] pr-4 py-3.5 text-[15px] font-medium text-foreground/90 focus:bg-card focus:ring-2 focus:ring-primary/20 transition-all"
                                                    placeholder="Custom Url"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </section>

                                {/* Section 2: Areas & Assets */}
                                <section className="space-y-6">
                                    <div className="space-y-1">
                                        <h3 className="text-[18px] font-semibold text-slate-800 tracking-tight">Areas & Assets</h3>
                                        <p className="text-[14px] text-slate-400 font-medium">Specify the locations or assets for this portal.</p>
                                    </div>
                                    <div className="grid grid-cols-3 gap-4">
                                        {[
                                            { 
                                                id: 'general', 
                                                label: 'General Portal', 
                                                desc: 'Allow requests for all locations & assets', 
                                                icon: Globe,
                                                baseClasses: "border-pink-200 bg-pink-50/50 hover:bg-pink-100/50 hover:border-pink-300",
                                                activeClasses: "border-pink-500 bg-pink-50 ring-4 ring-pink-500/20",
                                                iconBase: "text-pink-400 group-hover:text-pink-500",
                                                iconActive: "text-pink-600",
                                                textBase: "text-pink-800/70 group-hover:text-pink-800",
                                                textActive: "text-pink-900"
                                            },
                                            { 
                                                id: 'location', 
                                                label: 'Location Portal', 
                                                desc: 'Limit requests to specific location(s)', 
                                                icon: MapPin,
                                                baseClasses: "border-indigo-200 bg-indigo-50/50 hover:bg-indigo-100/50 hover:border-indigo-300",
                                                activeClasses: "border-indigo-500 bg-indigo-50 ring-4 ring-indigo-500/20",
                                                iconBase: "text-indigo-400 group-hover:text-indigo-500",
                                                iconActive: "text-indigo-600",
                                                textBase: "text-indigo-800/70 group-hover:text-indigo-800",
                                                textActive: "text-indigo-900"
                                            },
                                            { 
                                                id: 'asset', 
                                                label: 'Asset Portal', 
                                                desc: 'Limit requests to specific asset(s)', 
                                                icon: Box,
                                                baseClasses: "border-teal-200 bg-teal-50/50 hover:bg-teal-100/50 hover:border-teal-300",
                                                activeClasses: "border-teal-500 bg-teal-50 ring-4 ring-teal-500/20",
                                                iconBase: "text-teal-400 group-hover:text-teal-500",
                                                iconActive: "text-teal-600",
                                                textBase: "text-teal-800/70 group-hover:text-teal-800",
                                                textActive: "text-teal-900"
                                            }
                                        ].map((item) => (
                                            <div key={item.id} className="relative">
                                                <button 
                                                    onClick={() => setPortalFormData({ ...portalFormData, type: item.id })}
                                                    className={cn(
                                                        "w-full flex flex-col items-center text-center p-6 rounded-[32px] border-2 transition-all space-y-4 group min-h-[180px]",
                                                        portalFormData.type === item.id ? item.activeClasses : item.baseClasses
                                                    )}
                                                >
                                                    <div className="w-12 h-12 rounded-2xl bg-white shadow-sm flex items-center justify-center transition-all">
                                                        <item.icon className={cn("w-6 h-6 transition-colors", portalFormData.type === item.id ? item.iconActive : item.iconBase)} />
                                                    </div>
                                                    <div className="space-y-1">
                                                        <h4 className={cn("text-[15px] font-semibold transition-colors", portalFormData.type === item.id ? item.textActive : item.textBase)}>{item.label}</h4>
                                                        <p className="text-[12px] text-slate-500 font-medium leading-tight">{item.desc}</p>
                                                    </div>
                                                </button>

                                                {portalFormData.type === item.id && (item.id === 'location' || item.id === 'asset') && (
                                                    <div className="px-4 pb-4 animate-in fade-in slide-in-from-top-2 duration-300">
                                                        <button 
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                if (item.id === 'location') setIsLocationPickerOpen(true);
                                                                if (item.id === 'asset') setIsAssetPickerOpen(true);
                                                            }}
                                                            className="w-full h-10 bg-card border border-border rounded-xl px-4 flex items-center justify-between text-[14px] font-medium text-muted-foreground hover:border-indigo-300 transition-all shadow-sm"
                                                        >
                                                            <span className="truncate">
                                                                {item.id === 'location' 
                                                                    ? (tempSelectedLocationIds.length === 0 ? 'Select Locations' : `${tempSelectedLocationIds.length} locations selected`)
                                                                    : (tempSelectedAssetIds.length === 0 ? 'Select Assets' : `${tempSelectedAssetIds.length} assets selected`)
                                                                }
                                                            </span>
                                                            <ChevronDown className="w-4 h-4" />
                                                        </button>

                                                        {/* Asset Dropdown Picker (Absolute within relative parent) */}
                                                        {item.id === 'asset' && isAssetPickerOpen && (
                                                            <>
                                                                <div className="fixed inset-0 z-[140]" onClick={() => setIsAssetPickerOpen(false)} />
                                                                <motion.div 
                                                                    initial={{ opacity: 0, y: 10 }}
                                                                    animate={{ opacity: 1, y: 0 }}
                                                                    className="absolute top-full left-0 right-0 mt-2 bg-card rounded-2xl shadow-2xl border border-slate-100 z-[150] p-4 space-y-4"
                                                                >
                                                                    <div className="relative">
                                                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                                                        <input 
                                                                            placeholder="Search"
                                                                            className="w-full pl-9 pr-4 py-2 bg-transparent border border-slate-100 rounded-lg text-[13px] font-medium focus:bg-card transition-all"
                                                                        />
                                                                    </div>
                                                                    <div className="max-h-[200px] overflow-y-auto custom-scrollbar space-y-1">
                                                                        {(assets || []).map((asset: Asset) => (
                                                                            <button 
                                                                                key={asset.id}
                                                                                onClick={() => toggleTempAsset(asset.id)}
                                                                                className="w-full flex items-center gap-3 p-2 hover:bg-transparent rounded-lg transition-all text-left"
                                                                            >
                                                                                <input 
                                                                                    type="checkbox"
                                                                                    checked={tempSelectedAssetIds.includes(asset.id)}
                                                                                    onChange={() => {}}
                                                                                    className="w-4 h-4 rounded border-border text-primary pointer-events-none"
                                                                                />
                                                                                <span className="text-[13px] font-bold text-foreground/90 truncate">{asset.name}</span>
                                                                            </button>
                                                                        ))}
                                                                        {assets.length === 0 && (
                                                                            <p className="text-[12px] text-slate-400 text-center py-4 font-medium">No assets found</p>
                                                                        )}
                                                                    </div>
                                                                </motion.div>
                                                            </>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </section>

                                {/* Section 3: Request Options */}
                                <section className="space-y-6">
                                    <div className="space-y-1">
                                        <h3 className="text-[18px] font-semibold text-slate-800 tracking-tight">Request Options</h3>
                                        <p className="text-[14px] text-slate-400 font-medium">Enable or disable optional fields.</p>
                                    </div>
                                    <div className="space-y-3">
                                        {[
                                            { id: 'attachments', label: 'Attachments', desc: 'Let users upload up to 5 photos or files.' },
                                            { id: 'location', label: 'Location', desc: 'Let users specify the exact location.' },
                                            { id: 'asset', label: 'Asset', desc: 'Let users specify an asset.' }
                                        ].map((option) => (
                                            <div key={option.id} className="group flex items-center gap-4 p-5 bg-card rounded-3xl border border-slate-100 hover:border-primary/10 transition-all hover:shadow-sm">
                                                <input 
                                                    type="checkbox"
                                                    checked={portalFormData.options[option.id as keyof typeof portalFormData.options].enabled}
                                                    onChange={(e) => setPortalFormData({
                                                        ...portalFormData,
                                                        options: {
                                                            ...portalFormData.options,
                                                            [option.id]: { 
                                                                ...portalFormData.options[option.id as keyof typeof portalFormData.options], 
                                                                enabled: e.target.checked 
                                                            }
                                                        }
                                                    })}
                                                    className="w-6 h-6 rounded-lg border-border text-primary focus:ring-primary/20"
                                                />
                                                <div className="flex-1">
                                                    <h4 className="text-[15px] font-semibold text-foreground/90">{option.label}</h4>
                                                    <p className="text-[13px] text-slate-400 font-medium">{option.desc}</p>
                                                </div>
                                                <div className="flex items-center gap-3 pr-2">
                                                    <span className="text-[13px] font-bold text-slate-400">Required</span>
                                                    <button 
                                                        onClick={() => setPortalFormData({
                                                            ...portalFormData,
                                                            options: {
                                                                ...portalFormData.options,
                                                                [option.id]: { 
                                                                    ...portalFormData.options[option.id as keyof typeof portalFormData.options], 
                                                                    required: !portalFormData.options[option.id as keyof typeof portalFormData.options].required 
                                                                }
                                                            }
                                                        })}
                                                        className={cn(
                                                            "w-12 h-6 rounded-full relative transition-all duration-300",
                                                            portalFormData.options[option.id as keyof typeof portalFormData.options].required 
                                                                ? "bg-primary" 
                                                                : "bg-slate-200"
                                                        )}
                                                    >
                                                        <div className={cn(
                                                            "absolute top-1 w-4 h-4 bg-card rounded-full transition-all duration-300 shadow-sm",
                                                            portalFormData.options[option.id as keyof typeof portalFormData.options].required ? "right-1" : "left-1"
                                                        )} />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </section>

                                {/* Section 4: Custom Fields */}
                                <section className="space-y-6">
                                    <div className="space-y-1">
                                        <h3 className="text-[18px] font-semibold text-slate-800 tracking-tight">Custom Fields</h3>
                                        <p className="text-[14px] text-slate-400 font-medium">Add extra fields to collect specific details when someone submits a request.</p>
                                    </div>
                                    <div className="space-y-4">
                                        {(portalFormData.customFields || []).map((field, index) => (
                                            <div key={index} className="p-8 bg-card rounded-3xl border border-slate-100 shadow-sm space-y-6 relative group">
                                                <div className="grid grid-cols-2 gap-8">
                                                    <div className="space-y-2">
                                                        <label className="text-[13px] font-bold text-muted-foreground ml-1">Field Type</label>
                                                        <select 
                                                            value={field.type}
                                                            onChange={(e) => {
                                                                const newFields = [...portalFormData.customFields];
                                                                newFields[index].type = e.target.value;
                                                                setPortalFormData({ ...portalFormData, customFields: newFields });
                                                            }}
                                                            className="w-full bg-transparent border border-border rounded-xl px-4 py-3.5 text-[15px] font-medium text-foreground/90 focus:bg-card focus:ring-2 focus:ring-primary/20 transition-all appearance-none cursor-pointer relative bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%236B7280%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E')] bg-[length:0.7rem_auto] bg-[right_15px_center] bg-no-repeat"
                                                        >
                                                            <option value="text">Text</option>
                                                            <option value="number">Number</option>
                                                            <option value="checklist">Checklist</option>
                                                            <option value="choice">Multiple Choice</option>
                                                        </select>
                                                    </div>
                                                    <div className="space-y-2">
                                                        <label className="text-[13px] font-bold text-muted-foreground ml-1">Label</label>
                                                        <input 
                                                            value={field.label}
                                                            onChange={(e) => {
                                                                const newFields = [...portalFormData.customFields];
                                                                newFields[index].label = e.target.value;
                                                                setPortalFormData({ ...portalFormData, customFields: newFields });
                                                            }}
                                                            placeholder="Enter field name"
                                                            className="w-full bg-transparent border border-border rounded-xl px-4 py-3.5 text-[15px] font-medium text-foreground/90 focus:bg-card focus:ring-2 focus:ring-primary/20 transition-all"
                                                        />
                                                    </div>
                                                </div>
                                                <div className="flex items-center justify-between">
                                                    <div className="space-y-2">
                                                        <label className="text-[13px] font-bold text-muted-foreground ml-1 block">Required</label>
                                                        <button 
                                                            onClick={() => {
                                                                const newFields = [...portalFormData.customFields];
                                                                newFields[index].required = !newFields[index].required;
                                                                setPortalFormData({ ...portalFormData, customFields: newFields });
                                                            }}
                                                            className={cn(
                                                                "w-12 h-6 rounded-full relative transition-all duration-300",
                                                                field.required ? "bg-primary" : "bg-slate-200"
                                                            )}
                                                        >
                                                            <div className={cn(
                                                                "absolute top-1 w-4 h-4 bg-card rounded-full transition-all duration-300 shadow-sm",
                                                                field.required ? "right-1" : "left-1"
                                                            )} />
                                                        </button>
                                                    </div>
                                                    <button 
                                                        onClick={() => {
                                                            const newFields = (portalFormData.customFields || []).filter((_, i) => i !== index);
                                                            setPortalFormData({ ...portalFormData, customFields: newFields });
                                                        }}
                                                        className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition-all"
                                                    >
                                                        <Trash2 className="w-5 h-5" />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                    <button 
                                        onClick={() => setPortalFormData({
                                            ...portalFormData,
                                            customFields: [...portalFormData.customFields, { type: 'text', label: '', required: false }]
                                        })}
                                        className="flex items-center gap-2 px-6 py-3 bg-card border border-border text-primary text-[14px] font-bold rounded-2xl hover:bg-transparent transition-all shadow-sm"
                                    >
                                        <Plus className="w-4 h-4" />
                                        Add Custom Field
                                    </button>
                                </section>
                            </div>

                            <div className="p-8 bg-transparent/50 border-t border-gray-100 flex items-center justify-end gap-4 shrink-0">
                                <button 
                                    onClick={() => setIsCreatePortalModalOpen(false)}
                                    className="px-8 py-3 bg-card border border-border text-slate-600 text-[14px] font-bold rounded-2xl hover:bg-transparent transition-all shadow-sm"
                                >
                                    Cancel
                                </button>
                                <button 
                                    onClick={handleCreatePortal}
                                    className="px-10 py-3 bg-primary text-white text-[14px] font-semibold rounded-2xl shadow-xl shadow-primary/20 hover:bg-primary/90 transition-all"
                                >
                                    Create Request Portal
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
            <AnimatePresence>
                {isBrandingModalOpen && (
                    <div key="branding-modal-root" className="fixed inset-0 z-[210] flex items-center justify-center p-6">
                        <motion.div 
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-[#050505]/60 backdrop-blur-xl" 
                            onClick={() => setIsBrandingModalOpen(false)} 
                        />
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            className="relative w-full max-w-[800px] bg-card rounded-[40px] shadow-2xl overflow-hidden"
                        >
                            <div className="p-8 border-b border-gray-100 flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <h2 className="text-[20px] font-semibold text-slate-800 tracking-tight">Upload Logo</h2>
                                    <span className="text-[14px] text-slate-400 font-bold">Step 1 of 2</span>
                                </div>
                                <button onClick={() => setIsBrandingModalOpen(false)} className="p-2 hover:bg-muted rounded-full transition-colors">
                                    <Plus className="w-6 h-6 rotate-45 text-gray-400 hover:text-gray-600" />
                                </button>
                            </div>

                            <div className="p-20 space-y-12">
                                <div className="text-center space-y-3">
                                    <h3 className="text-[32px] font-bold text-slate-800 tracking-tight leading-tight">Upload your company logo</h3>
                                    <p className="text-[16px] text-slate-400 font-medium">We'll automatically extract your brand colors from the logo</p>
                                </div>

                                <div className="border-2 border-dashed border-border rounded-[32px] p-24 text-center space-y-6 hover:border-primary/80 hover:bg-transparent transition-all cursor-pointer group">
                                    <div className="w-16 h-16 bg-transparent rounded-2xl flex items-center justify-center mx-auto group-hover:scale-110 transition-transform">
                                        <UploadCloud className="w-8 h-8 text-slate-300 group-hover:text-primary/80 transition-colors" />
                                    </div>
                                    <div className="space-y-1">
                                        <h4 className="text-[18px] font-semibold text-slate-600 group-hover:text-slate-800 transition-colors">Drop your logo here, or click to browse</h4>
                                        <p className="text-[14px] text-slate-400 font-medium">PNG, JPG, or SVG · Max 2MB</p>
                                    </div>
                                </div>
                            </div>

                            <div className="p-8 bg-transparent/50 border-t border-gray-100 flex items-center justify-end">
                                <button 
                                    onClick={() => setIsBrandingModalOpen(false)}
                                    className="px-8 py-3 bg-card border border-border text-slate-600 text-[14px] font-bold rounded-2xl hover:bg-transparent transition-all shadow-sm"
                                >
                                    Cancel
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
            <AnimatePresence>
                {isCreateModalOpen && (
                    <div key="create-request-modal-root" className="fixed inset-0 z-[200] flex items-center justify-center p-6">
                        <motion.div 
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-[#050505]/60 backdrop-blur-xl" 
                            onClick={() => setIsCreateModalOpen(false)} 
                        />
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            className="relative w-full max-w-[800px] bg-card rounded-2xl shadow-2xl overflow-hidden z-10 flex flex-col"
                        >
                            {/* Header */}
                            <div className="px-8 py-5 border-b border-gray-100 flex items-center justify-between">
                                <h2 className="text-[20px] font-semibold text-foreground leading-tight">Raise a Request</h2>
                                <button 
                                    onClick={() => setIsCreateModalOpen(false)} 
                                    className="p-2 hover:bg-muted rounded-full transition-colors group"
                                >
                                    <Plus className="w-6 h-6 rotate-45 text-gray-400 group-hover:text-gray-600 transition-colors" />
                                </button>
                            </div>

                            {/* Scrollable Form Body */}
                            <div className="px-8 py-6 space-y-6 max-h-[75vh] overflow-y-auto custom-scrollbar">
                                <div className="space-y-6">
                                    {/* 1. Asset */}
                                    <div className="space-y-1.5">
                                        <label htmlFor="create-request-asset" className="text-[13px] font-medium text-foreground/90">
                                            Asset <span className="text-red-500 ml-0.5">*</span>
                                        </label>
                                        <div className="relative">
                                            <select 
                                                id="create-request-asset"
                                                required
                                                value={formData.assetId}
                                                onChange={(e) => {
                                                    const newAssetId = e.target.value;
                                                    const matched = assets.find((a: any) => a.id === newAssetId);
                                                    let autoDeptId = '';
                                                    if (matched) {
                                                        if (matched.locationId) {
                                                            const d = (departments || []).find((dept: any) => !dept.isMaintenance && dept.locationId === matched.locationId);
                                                            if (d) autoDeptId = d.id;
                                                        }
                                                        if (!autoDeptId && matched.location?.name) {
                                                            const locLower = String(matched.location.name).trim().toLowerCase();
                                                            const d = (departments || []).find((dept: any) => !dept.isMaintenance && (
                                                                String(dept.name).trim().toLowerCase() === locLower ||
                                                                String(dept.code).trim().toLowerCase() === locLower
                                                            ));
                                                            if (d) autoDeptId = d.id;
                                                        }
                                                    }
                                                    setFormData(prev => ({ 
                                                        ...prev, 
                                                        assetId: newAssetId,
                                                        locationId: matched?.locationId || '',
                                                        departmentId: autoDeptId,
                                                    }));
                                                }}
                                                className={cn(
                                                    "w-full h-10 bg-card border rounded-md px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:border-primary/80 focus:ring-primary/20 transition-all appearance-none cursor-pointer shadow-sm relative pr-10 font-medium",
                                                    !formData.assetId ? "border-amber-300 dark:border-amber-700/60" : "border-gray-300"
                                                )}
                                            >
                                                <option value="">Select machine</option>
                                                {assets.map((asset: any) => (
                                                    <option key={asset.id} value={asset.id}>{asset.name}</option>
                                                ))}
                                            </select>
                                            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                                <ChevronDown className="w-4 h-4" />
                                            </div>
                                        </div>
                                    </div>

                                    {/* 2. Condition */}
                                    <div className="space-y-1.5">
                                        <label htmlFor="create-request-condition" className="text-[13px] font-medium text-foreground/90">
                                            Condition <span className="text-red-500 ml-0.5">*</span>
                                        </label>
                                        <ConditionSelect 
                                            id="create-request-condition"
                                            value={formData.condition}
                                            onChange={(val) => {
                                                const preFill = getPriorityPreFillFromCondition(val);
                                                setFormData(prev => ({
                                                    ...prev,
                                                    condition: val,
                                                    ...(preFill ? { priority: preFill } : {})
                                                }));
                                            }}
                                            placeholder="Select Condition"
                                        />
                                    </div>

                                    {/* 3. Problem */}
                                    <div className="space-y-1.5">
                                        <label htmlFor="create-request-title" className="text-[13px] font-medium text-foreground/90">
                                            Problem <span className="text-red-500 ml-0.5">*</span>
                                        </label>
                                        <input 
                                            id="create-request-title"
                                            value={formData.problem || formData.title}
                                            onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value, problem: e.target.value }))}
                                            placeholder="One line, e.g. Hydraulic oil leaking near injection unit"
                                            className={cn(
                                                "w-full h-10 bg-card border rounded-md px-3 text-sm text-foreground focus:outline-none focus:ring-2 transition-all placeholder:text-gray-400 shadow-sm",
                                                (!formData.title?.trim() && !formData.problem?.trim()) ? "border-amber-300 dark:border-amber-700/60" : "border-gray-300 focus:border-primary/80 focus:ring-primary/20"
                                            )}
                                        />
                                        <p className="text-[12px] text-muted-foreground mt-1">One line, e.g. Hydraulic oil leaking near injection unit</p>
                                    </div>

                                    {/* 4. Details of the Problem */}
                                    <div className="space-y-1.5">
                                        <label htmlFor="create-request-description" className="text-[13px] font-medium text-foreground/90 flex items-center justify-between">
                                            <span>Details of the Problem</span>
                                            <span className="text-xs font-normal text-muted-foreground">(Optional)</span>
                                        </label>
                                        <textarea 
                                            id="create-request-description"
                                            value={formData.description}
                                            onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                                            placeholder="When did it start? What did you notice? Anything already tried?"
                                            rows={4}
                                            className="w-full bg-card border border-gray-300 rounded-md px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all placeholder:text-gray-400 shadow-sm resize-none"
                                        />
                                        <p className="text-[12px] text-muted-foreground mt-1">When did it start? What did you notice? Anything already tried?</p>
                                    </div>

                                    {/* Checklist Tasks */}
                                    {formTasks.length > 0 && (
                                        <div className="space-y-3 pt-2">
                                            <label className="text-[13px] font-medium text-foreground/90">Form Checklist Items</label>
                                            <div className="space-y-2">
                                                {formTasks.map((task) => (
                                                    <div key={task.id} className="flex items-center gap-2 p-2 rounded border border-gray-200">
                                                        <input 
                                                            type="checkbox" 
                                                            checked={!!taskResponses[task.id]}
                                                            onChange={() => setTaskResponses(prev => ({ ...prev, [task.id]: !prev[task.id] }))}
                                                            className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary"
                                                        />
                                                        <span className="text-xs font-medium text-foreground/90">{task.label}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* 5. Photos */}
                                    <div className="space-y-1.5">
                                        <label className="text-[13px] font-medium text-foreground/90 flex items-center justify-between">
                                            <span>Photos</span>
                                            <span className="text-xs font-normal text-muted-foreground">(Optional)</span>
                                        </label>
                                        <div className="border border-dashed border-gray-300 rounded-lg p-5 bg-card relative group transition-all hover:border-primary/80">
                                            <input 
                                                type="file"
                                                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                                onChange={(e) => setSelectedImageFile(e.target.files?.[0] || null)}
                                                accept="image/*,video/*"
                                            />
                                            <div className="flex items-center gap-3">
                                                <button type="button" className="px-4 py-1.5 bg-card border border-gray-300 rounded-md text-[13px] font-medium text-foreground/90 hover:bg-muted/50 transition-colors shadow-sm whitespace-nowrap z-0">
                                                    Upload
                                                </button>
                                                <span className="text-[13px] text-gray-400 font-medium">
                                                    {selectedImageFile ? selectedImageFile.name : "Take a photo or upload"}
                                                </span>
                                            </div>
                                            <div className="text-[11px] text-gray-400 mt-2 font-medium">
                                                Take a photo or upload. Photos up to 10 MB each, video up to 150 MB.
                                            </div>
                                        </div>
                                    </div>

                                    {/* 6. Documents */}
                                    <div className="space-y-1.5">
                                        <label className="text-[13px] font-medium text-foreground/90 flex items-center justify-between">
                                            <span>Documents</span>
                                            <span className="text-xs font-normal text-muted-foreground">(Optional)</span>
                                        </label>
                                        <div className="border border-dashed border-gray-300 rounded-lg p-5 bg-card relative group transition-all hover:border-primary/80">
                                            <input 
                                                type="file"
                                                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                                onChange={(e) => setSelectedDocumentFile(e.target.files?.[0] || null)}
                                                accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt"
                                            />
                                            <div className="flex items-center gap-3">
                                                <button type="button" className="px-4 py-1.5 bg-card border border-gray-300 rounded-md text-[13px] font-medium text-foreground/90 hover:bg-muted/50 transition-colors shadow-sm whitespace-nowrap z-0">
                                                    Upload
                                                </button>
                                                <span className="text-[13px] text-gray-400 font-medium">
                                                    {selectedDocumentFile ? selectedDocumentFile.name : "Upload or drop files"}
                                                </span>
                                            </div>
                                            <div className="text-[11px] text-gray-400 mt-2 font-medium">
                                                Upload or drop files
                                            </div>
                                        </div>
                                    </div>

                                    {/* 7. Related Request */}
                                    <div className="space-y-1.5">
                                        <div className="flex items-center justify-between">
                                            <label className="text-[13px] font-medium text-foreground/90 flex items-center gap-1.5">
                                                <Link2 className="w-3.5 h-3.5 text-amber-500" />
                                                <span>Related Request</span>
                                                <span className="text-xs font-normal text-muted-foreground">(Optional)</span>
                                            </label>
                                            <span className="text-xs text-muted-foreground">Previous fault #</span>
                                        </div>
                                        <div className="space-y-2">
                                            {assetPreviousRequests.length > 0 && (
                                                <select
                                                    value={assetPreviousRequests.some((r) => r.requestNumber === formData.relatedRequestNumber) ? formData.relatedRequestNumber : ""}
                                                    onChange={(e) => {
                                                        const pickedNum = e.target.value;
                                                        const matched = assetPreviousRequests.find((r) => r.requestNumber === pickedNum);
                                                        setFormData(prev => ({
                                                            ...prev,
                                                            relatedRequestNumber: pickedNum,
                                                            relatedRequestId: matched?.id || ""
                                                        }));
                                                    }}
                                                    className="w-full h-9 bg-amber-50/60 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-700/60 rounded-md px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-amber-500/20 cursor-pointer"
                                                >
                                                    <option value="">Has this happened before? Pick the earlier request.</option>
                                                    {assetPreviousRequests.map((r) => (
                                                        <option key={r.id} value={r.requestNumber}>
                                                            {r.requestNumber} — {r.title} ({r.status})
                                                        </option>
                                                    ))}
                                                </select>
                                            )}
                                            <input
                                                id="create-request-related"
                                                type="text"
                                                placeholder="Has this happened before? Pick the earlier request."
                                                value={formData.relatedRequestNumber || ""}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    setFormData(prev => ({
                                                        ...prev,
                                                        relatedRequestNumber: val,
                                                        relatedRequestId: prev.relatedRequestNumber === val ? prev.relatedRequestId : ""
                                                    }));
                                                }}
                                                className="w-full h-10 bg-card border border-gray-300 rounded-md px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 shadow-sm"
                                            />
                                        </div>
                                        <p className="text-[11px] text-muted-foreground">
                                            Has this happened before? Pick the earlier request.
                                        </p>
                                    </div>

                                    {/* 8. Department - only shown when an asset is selected */}
                                    {selectedCreateAsset && (
                                        <div className="space-y-1.5 animate-in fade-in duration-200">
                                            <label className="text-[13px] font-medium text-foreground/90">Department</label>
                                            <div 
                                                data-testid="requester-department-display"
                                                className="w-full h-10 bg-muted/40 border border-gray-300 rounded-md px-3 flex items-center text-sm font-medium text-foreground shadow-sm"
                                            >
                                                Department: {displayedDepartmentName || 'Not assigned'}
                                            </div>
                                            <p className="text-[11px] text-muted-foreground">
                                                Automatically selected from the chosen asset. The request number depends on it.
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Footer */}
                            <div className="px-8 py-5 bg-gray-50/50 border-t border-gray-100 flex items-center justify-between">
                                <button 
                                    onClick={() => setIsCreateModalOpen(false)} 
                                    className="px-5 py-2.5 bg-card border border-gray-300 text-foreground/90 text-[13px] font-medium rounded-md hover:bg-muted/50 transition-colors shadow-sm"
                                >
                                    Cancel
                                </button>
                                <div className="flex items-center gap-3">
                                    {missingRequiredFields.length > 0 && (
                                        <span className="text-xs text-amber-600 font-bold hidden sm:inline">
                                            * Fill in: {missingRequiredFields.join(", ")}
                                        </span>
                                    )}
                                    <button 
                                        disabled={createRequest.isPending || missingRequiredFields.length > 0}
                                        onClick={() => createRequest.mutate(formData)}
                                        className="px-6 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-md text-[13px] font-medium transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        {createRequest.isPending ? "Submitting..." : "Submit"}
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
            {/* Unified Request Detail & Approval Modal */}
            <AnimatePresence>
                {isDetailModalOpen && selectedRequest && (
                    <div key="request-detail-modal-root" className="fixed inset-0 z-[200] flex items-center justify-center p-6 animate-in fade-in duration-300">
                        <motion.div 
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={handleCloseDetailModal}
                            className="absolute inset-0 bg-slate-900/60 backdrop-blur-xl"
                        />
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.98, y: 15 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.98, y: 15 }}
                            className="relative w-full max-w-[1100px] h-[90vh] max-h-[850px] bg-card rounded-2xl shadow-2xl overflow-hidden z-10 flex flex-col font-outfit"
                        >
                            {/* Modal Header */}
                            <div className="px-8 py-5 border-b border-gray-100 flex items-center justify-between shrink-0 bg-card">
                                <div className="flex items-center gap-3">
                                    {!isReadOnly && (
                                        <span className="px-3 py-1 bg-primary/10 text-primary/90 text-xs font-semibold rounded-md">
                                            {formatRequestCode(selectedRequest)}
                                        </span>
                                    )}
                                    <h2 className="text-[20px] font-semibold text-foreground leading-tight">
                                        {isReadOnly ? `Request ${formatRequestCode(selectedRequest)}` : 'Request Details'}
                                    </h2>
                                </div>
                                <div className="flex items-center gap-3">
                                    {/* PDF Options */}
                                    <div className="relative">
                                        <select 
                                            className="bg-muted/50 border border-border rounded-lg px-4 py-2 text-xs font-bold text-gray-600 outline-none appearance-none pr-8 cursor-pointer hover:bg-muted transition-colors"
                                            defaultValue="pdf"
                                        >
                                            <option value="pdf">PDF Options</option>
                                            <option value="export">Export PDF</option>
                                            <option value="print">Print Request</option>
                                        </select>
                                        <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                            <ChevronDown className="w-4 h-4" />
                                        </div>
                                    </div>
                                    <button 
                                        onClick={handleCloseDetailModal} 
                                        className="p-2 hover:bg-muted rounded-full transition-colors group"
                                    >
                                        <Plus className="w-6 h-6 rotate-45 text-gray-400 group-hover:text-gray-600 transition-colors" />
                                    </button>
                                </div>
                            </div>

                            {/* Split Pane Body */}
                            <div className="flex-1 flex overflow-hidden min-h-0">
                                
                                {/* Left Pane (Scrollable, 60% Width) */}
                                <div className="w-[60%] border-r border-gray-100 overflow-y-auto p-8 space-y-6 custom-scrollbar">
                                    {/* Cancellation / Rejection banner */}
                                    {(normalizedDetailStatus === 'CANCELLED' || normalizedDetailStatus === 'REJECTED') && (
                                        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl space-y-1">
                                            <div className="flex items-center gap-2">
                                                <XCircle className="w-5 h-5 text-red-500 stroke-[3px] shrink-0" />
                                                <span className="text-sm font-bold text-red-800 dark:text-red-300">
                                                    Request Cancelled
                                                </span>
                                            </div>
                                            <p className="text-xs text-red-700 dark:text-red-300/90 pl-7">
                                                Reason: {selectedRequest.cancellationReason || 'No cancellation reason recorded.'}
                                            </p>
                                        </div>
                                    )}

                                    {/* Closed banner */}
                                    {normalizedDetailStatus === 'CLOSED' && (
                                        <div className="p-4 bg-emerald-500/10 border border-[#15803D]/40 rounded-xl space-y-3">
                                            <div className="flex items-center gap-2">
                                                <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0" />
                                                <span className="text-sm font-bold text-[#15803D]">
                                                    Request Closed (Final Close)
                                                </span>
                                            </div>
                                            <p className="text-xs text-[#15803D]/90 dark:text-emerald-300">
                                                A closed request is finalized and never reopened. If the fault returns on this equipment, raise a new request referencing this request number.
                                            </p>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const reqNum = formatRequestCode(selectedRequest);
                                                    setFormData({
                                                        title: selectedRequest?.title ? `Repeat: ${selectedRequest.title}` : '',
                                                        description: `Repeat fault on asset following request ${reqNum}.`,
                                                        priority: selectedRequest?.priority || 'NONE',
                                                        condition: selectedRequest?.condition || 'BREAKDOWN',
                                                        locationId: selectedRequest?.locationId || selectedRequest?.location?.id || '',
                                                        assetId: selectedRequest?.assetId || selectedRequest?.asset?.id || '',
                                                        relatedRequestNumber: reqNum,
                                                        relatedRequestId: selectedRequest?.id || '',
                                                        departmentLocationId: '',
                                                    });
                                                    setIsDetailModalOpen(false);
                                                    setIsCreateModalOpen(true);
                                                }}
                                                className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold rounded-lg transition-all shadow-sm flex items-center gap-2"
                                            >
                                                <RotateCcw className="w-4 h-4" />
                                                <span>Raise Repeat Request</span>
                                            </button>
                                        </div>
                                    )}

                                    {/* Under Observation banner */}
                                    {normalizedDetailStatus === 'UNDER_OBSERVATION' && (
                                        <div className="p-4 bg-purple-500/10 border border-purple-500/30 rounded-xl flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-3">
                                                <Activity className="w-5 h-5 text-purple-600 animate-pulse shrink-0" />
                                                <div className="space-y-0.5">
                                                    <span className="text-sm font-bold text-purple-900 dark:text-purple-200 block">
                                                        Stage: Under Observation — Repaired and running
                                                    </span>
                                                    <span className="text-xs font-semibold text-purple-700/90 dark:text-purple-300/90 block">
                                                        Phase 1: Watched by team. Admin moves to Resolved by hand when observation is complete; no automated timer.
                                                    </span>
                                                </div>
                                            </div>
                                            {isOwnerOrAdmin && transitionStage && (
                                                <button
                                                    type="button"
                                                    onClick={() => selectedRequestId && transitionStage.mutate({ id: selectedRequestId, stage: 'RESOLVED' })}
                                                    disabled={transitionStage.isPending}
                                                    className="px-4 py-2 bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-bold rounded-lg transition-all shrink-0 active:scale-95 disabled:opacity-50"
                                                >
                                                    Mark as Resolved
                                                </button>
                                            )}
                                        </div>
                                    )}

                                    {/* Work Order progress dropdown */}
                                    {selectedRequest.workOrder?.id && normalizedDetailStatus !== 'CANCELLED' && normalizedDetailStatus !== 'REJECTED' && (
                                        <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-3">
                                                <Check className="w-5 h-5 text-emerald-500 stroke-[3px] shrink-0" />
                                                <div className="space-y-0.5">
                                                    <span className="text-sm font-bold text-emerald-800 dark:text-emerald-300 block">
                                                        Stage: {REQUEST_STATUS_META[normalizedDetailStatus]?.label || selectedRequest.status} — Job card <span className="underline">{formatRequestCode(selectedRequest)}</span>
                                                    </span>
                                                    <span className="text-xs font-semibold text-emerald-700/90 dark:text-emerald-300/90 block">
                                                        Progress: {isProgressVisibleForStage(normalizedDetailStatus) ? (selectedRequest.workOrder.progress || 'Yet to Attend') : '—'}
                                                    </span>
                                                </div>
                                            </div>
                                            {(isOwnerOrAdmin || isTechnicianRole) && isProgressVisibleForStage(normalizedDetailStatus) && updateWorkOrderProgress && (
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
                                                    className="px-3 py-1.5 bg-card border border-emerald-300 dark:border-emerald-700 rounded-lg text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
                                                >
                                                    {['Yet to Attend', 'Repair in Progress', 'Spares Awaited', 'Repair Done – Testing'].map(p => (
                                                        <option key={p} value={p}>{p}</option>
                                                    ))}
                                                </select>
                                            )}
                                        </div>
                                    )}

                                    
                                    {isReadOnly && (
                                        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3 animate-in fade-in duration-300">
                                            <div className="w-5 h-5 rounded-full bg-emerald-500 flex items-center justify-center text-white shrink-0">
                                                <Check className="w-3.5 h-3.5 stroke-[3.5]" />
                                            </div>
                                            <span className="text-[14px] font-medium text-emerald-800">
                                                This request was approved and turned into job card <span className="text-primary font-bold">{formatRequestCode(selectedRequest)}</span>
                                            </span>
                                        </div>
                                    )}
                                    
                                    {/* Problem */}
                                    {fieldSettings.title?.approve !== 'Hidden' && (
                                    <div className="space-y-1.5">
                                        <label htmlFor="detail-request-problem" className="text-[13px] font-bold text-foreground/90 flex items-center">
                                            Problem {fieldSettings.title?.approve === 'Required' && <span className="text-red-500 ml-1">*</span>}
                                        </label>
                                        <input 
                                            id="detail-request-problem"
                                            value={detailTitle}
                                            onChange={(e) => setDetailTitle(e.target.value)}
                                            placeholder="One line, e.g. Hydraulic oil leaking near injection unit"
                                            disabled={isReadOnly}
                                            className="w-full h-10 bg-card border border-gray-300 rounded-md px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all shadow-sm font-medium disabled:bg-muted/50 disabled:text-muted-foreground disabled:border-border"
                                        />
                                    </div>
                                    )}

                                    {/* Details of the Problem */}
                                    {fieldSettings.description?.approve !== 'Hidden' && (
                                    <div className="space-y-1.5">
                                        <label htmlFor="detail-request-description" className="text-[13px] font-bold text-foreground/90 flex items-center justify-between">
                                            <span>Details of the Problem {fieldSettings.description?.approve === 'Required' && <span className="text-red-500 ml-1">*</span>}</span>
                                            {fieldSettings.description?.approve !== 'Required' && <span className="text-xs font-normal text-muted-foreground">(Optional)</span>}
                                        </label>
                                        <textarea 
                                            id="detail-request-description"
                                            value={detailDescription}
                                            onChange={(e) => setDetailDescription(e.target.value)}
                                            placeholder="When did it start? What did you notice? Anything already tried?"
                                            rows={4}
                                            disabled={isReadOnly}
                                            className="w-full bg-card border border-gray-300 rounded-md px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all shadow-sm resize-none font-medium disabled:bg-muted/50 disabled:text-muted-foreground disabled:border-border"
                                        />
                                    </div>
                                    )}

                                    {/* Priority Select */}
                                    {fieldSettings.priority?.approve !== 'Hidden' && (
                                    <div className="space-y-1.5">
                                        <label className="text-[13px] font-bold text-foreground/90">
                                            Priority {fieldSettings.priority?.approve === 'Required' && <span className="text-red-500 ml-1">*</span>}
                                        </label>
                                        <div className="relative">
                                            <select 
                                                value={detailPriority}
                                                onChange={(e) => {
                                                    const newP = e.target.value;
                                                    setDetailPriority(newP);
                                                    if (!selectedRequest?.workOrder?.dueDate) {
                                                        const target = calculateTargetDueBy(newP);
                                                        setDetailDueDate(target.date);
                                                        setDetailDueTime(target.time);
                                                    }
                                                }}
                                                disabled={isReadOnly}
                                                className="w-full h-10 bg-card border border-gray-300 rounded-md px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all appearance-none cursor-pointer shadow-sm pr-10 font-medium disabled:bg-muted/50 disabled:text-muted-foreground disabled:border-border"
                                            >
                                                <option value="NONE">None</option>
                                                <option value="LOW">Low</option>
                                                <option value="MEDIUM">Medium</option>
                                                <option value="HIGH">High</option>
                                                <option value="CRITICAL">Critical</option>
                                            </select>
                                            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                                <ChevronDown className="w-4 h-4" />
                                            </div>
                                        </div>
                                    </div>
                                    )}

                                    {/* Image Upload Dropzone */}
                                    {fieldSettings.images?.approve !== 'Hidden' && (
                                    <div className="space-y-1.5">
                                        <label className="text-[13px] font-bold text-foreground/90">
                                            Image {fieldSettings.images?.approve === 'Required' && <span className="text-red-500 ml-1">*</span>}
                                        </label>
                                        {detailImageUrl ? (
                                            <div className="relative border border-border rounded-lg p-3 bg-muted/50 flex items-center justify-between group">
                                                <div className="flex items-center gap-3">
                                                    <img 
                                                        src={detailImageUrl.startsWith('/files') ? `http://localhost:3001${detailImageUrl}` : detailImageUrl} 
                                                        alt="Request Thumbnail" 
                                                        className="w-12 h-12 object-cover rounded-md border border-border bg-card" 
                                                    />
                                                    <div>
                                                        <p className="text-xs font-bold text-foreground/90">Attached Image</p>
                                                        <button 
                                                            onClick={() => setDetailImageUrl('')}
                                                            className="text-[11px] text-red-500 hover:underline font-bold"
                                                        >
                                                            Remove Image
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className={cn(
                                                "border border-dashed border-gray-300 rounded-lg p-5 bg-card relative group transition-all hover:border-primary/80",
                                                isReadOnly && "bg-muted/50 border-border pointer-events-none"
                                            )}>
                                                {!isReadOnly && (
                                                    <input 
                                                        type="file"
                                                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                                        onChange={(e) => {
                                                            const file = e.target.files?.[0];
                                                            if (file) {
                                                                setDetailFileName(file.name);
                                                                setDetailImageUrl(URL.createObjectURL(file));
                                                            }
                                                        }}
                                                        accept="image/*"
                                                    />
                                                )}
                                                <div className="flex items-center gap-3">
                                                    <button type="button" disabled={isReadOnly} className="px-4 py-1.5 bg-card border border-gray-300 rounded-md text-[13px] font-medium text-foreground/90 hover:bg-muted/50 transition-colors shadow-sm whitespace-nowrap z-0 disabled:bg-muted/50 disabled:text-gray-400 disabled:border-border">
                                                        Upload Image
                                                    </button>
                                                    <span className="text-[13px] text-gray-400 font-medium">
                                                        {detailFileName ? detailFileName : 'or Drop Image Here'}
                                                    </span>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                    )}

                                    {/* Start Date & Due Date pickers */}
                                    {(fieldSettings.start?.approve !== 'Hidden' || fieldSettings.dueDate?.approve !== 'Hidden') && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        {fieldSettings.start?.approve !== 'Hidden' && (
                                        <div className="space-y-1.5">
                                            <label className="text-[13px] font-bold text-foreground/90">
                                                Start Date {fieldSettings.start?.approve === 'Required' && <span className="text-red-500 ml-1">*</span>}
                                            </label>
                                            <div className="flex gap-2">
                                                <div className="relative flex-1">
                                                    <input 
                                                        type="date"
                                                        value={detailStartDate}
                                                        onChange={(e) => setDetailStartDate(e.target.value)}
                                                        disabled={isReadOnly}
                                                        className="w-full h-10 bg-card border border-gray-300 rounded-md px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all font-medium disabled:bg-muted/50 disabled:text-muted-foreground disabled:border-border"
                                                    />
                                                </div>
                                                <div className="relative w-32 shrink-0">
                                                    <input 
                                                        type="time"
                                                        value={detailStartTime}
                                                        onChange={(e) => setDetailStartTime(e.target.value)}
                                                        disabled={isReadOnly}
                                                        className="w-full h-10 bg-card border border-gray-300 rounded-md px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all font-medium disabled:bg-muted/50 disabled:text-muted-foreground disabled:border-border"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                        )}

                                        {fieldSettings.dueDate?.approve !== 'Hidden' && (
                                        <div className="space-y-1.5">
                                            <label className="text-[13px] font-bold text-foreground/90">
                                                Due Date {fieldSettings.dueDate?.approve === 'Required' && <span className="text-red-500 ml-1">*</span>}
                                            </label>
                                            <div className="flex gap-2">
                                                <div className="relative flex-1">
                                                    <input 
                                                        type="date"
                                                        value={detailDueDate}
                                                        onChange={(e) => setDetailDueDate(e.target.value)}
                                                        disabled={isReadOnly}
                                                        className="w-full h-10 bg-card border border-gray-300 rounded-md px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all font-medium disabled:bg-muted/50 disabled:text-muted-foreground disabled:border-border"
                                                    />
                                                </div>
                                                <div className="relative w-32 shrink-0">
                                                    <input 
                                                        type="time"
                                                        value={detailDueTime}
                                                        onChange={(e) => setDetailDueTime(e.target.value)}
                                                        disabled={isReadOnly}
                                                        className="w-full h-10 bg-card border border-gray-300 rounded-md px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all font-medium disabled:bg-muted/50 disabled:text-muted-foreground disabled:border-border"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                        )}
                                    </div>
                                    )}

                                    {/* Category Select */}
                                    {fieldSettings.category?.approve !== 'Hidden' && (
                                    <div className="space-y-1.5">
                                        <label className="text-[13px] font-bold text-foreground/90">
                                            Category {fieldSettings.category?.approve === 'Required' && <span className="text-red-500 ml-1">*</span>}
                                        </label>
                                        <div className="relative">
                                            <select 
                                                value={detailCategory}
                                                onChange={(e) => setDetailCategory(e.target.value)}
                                                disabled={isReadOnly}
                                                className="w-full h-10 bg-card border border-gray-300 rounded-md px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all appearance-none cursor-pointer shadow-sm pr-10 font-medium disabled:bg-muted/50 disabled:text-muted-foreground disabled:border-border"
                                            >
                                                <option value="">Select Category...</option>
                                                {categories.map((cat: any) => (
                                                    <option key={cat.id} value={cat.name}>{cat.name}</option>
                                                ))}
                                            </select>
                                            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                                <ChevronDown className="w-4 h-4" />
                                            </div>
                                        </div>
                                    </div>
                                    )}

                                    {/* Operational Location */}
                                    {fieldSettings.location?.approve !== 'Hidden' && (
                                    <div className="space-y-1.5">
                                        <label className="text-[13px] font-bold text-foreground/90">
                                            Location {fieldSettings.location?.approve === 'Required' && <span className="text-red-500 ml-1">*</span>}
                                        </label>
                                        <div className="relative">
                                            <select 
                                                value={detailLocationId}
                                                onChange={(e) => setDetailLocationId(e.target.value)}
                                                disabled={isReadOnly}
                                                className="w-full h-10 bg-card border border-gray-300 rounded-md px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all appearance-none cursor-pointer shadow-sm pr-10 font-medium disabled:bg-muted/50 disabled:text-muted-foreground disabled:border-border"
                                            >
                                                <option value="">Select Location...</option>
                                                {locations.map((loc: any) => (
                                                    <option key={loc.id} value={loc.id}>{loc.name}</option>
                                                ))}
                                            </select>
                                            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                                <ChevronDown className="w-4 h-4" />
                                            </div>
                                        </div>
                                    </div>
                                    )}

                                    {/* Asset */}
                                    {fieldSettings.asset?.approve !== 'Hidden' && (
                                    <div className="space-y-1.5">
                                        <label className="text-[13px] font-bold text-foreground/90">
                                            Asset {fieldSettings.asset?.approve === 'Required' && <span className="text-red-500 ml-1">*</span>}
                                        </label>
                                        <div className="relative">
                                            <select 
                                                value={detailAssetId}
                                                onChange={(e) => setDetailAssetId(e.target.value)}
                                                disabled={isReadOnly}
                                                className="w-full h-10 bg-card border border-gray-300 rounded-md px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all appearance-none cursor-pointer shadow-sm pr-10 font-medium disabled:bg-muted/50 disabled:text-muted-foreground disabled:border-border"
                                            >
                                                <option value="">Select Asset...</option>
                                                {assets.map((asset: any) => (
                                                    <option key={asset.id} value={asset.id}>{asset.name}</option>
                                                ))}
                                            </select>
                                            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                                <ChevronDown className="w-4 h-4" />
                                            </div>
                                        </div>
                                    </div>
                                    )}

                                    {/* Primary Worker */}
                                    {fieldSettings.worker?.approve !== 'Hidden' && (
                                    <div className="space-y-1.5">
                                        <label className="text-[13px] font-bold text-foreground/90">
                                            Primary Worker {fieldSettings.worker?.approve === 'Required' && <span className="text-red-500 ml-1">*</span>}
                                        </label>
                                        <div className="relative flex gap-3 items-center">
                                            {detailPrimaryWorkerId ? (
                                                <div className="w-9 h-9 rounded-full bg-primary/10 border border-primary/10 flex items-center justify-center text-xs font-bold text-primary/90 shrink-0">
                                                    {users.find(u => u.userOrgId === detailPrimaryWorkerId)?.name?.charAt(0) || 'U'}
                                                </div>
                                            ) : (
                                                <div className="w-9 h-9 rounded-full bg-muted/50 border border-border flex items-center justify-center text-xs font-bold text-gray-400 shrink-0">
                                                    ?
                                                </div>
                                            )}
                                            <div className="relative flex-1">
                                                <select 
                                                    value={detailPrimaryWorkerId}
                                                    onChange={(e) => setDetailPrimaryWorkerId(e.target.value)}
                                                    disabled={isReadOnly}
                                                    className="w-full h-10 bg-card border border-gray-300 rounded-md px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all appearance-none cursor-pointer shadow-sm pr-10 font-medium disabled:bg-muted/50 disabled:text-muted-foreground disabled:border-border"
                                                >
                                                    <option value="">Select Primary Worker...</option>
                                                    {users.map((u: any) => (
                                                        <option key={u.userOrgId} value={u.userOrgId}>{u.name} — {u.roleName}</option>
                                                    ))}
                                                </select>
                                                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                                    <ChevronDown className="w-4 h-4" />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                    )}

                                    {/* Additional Workers */}
                                    {fieldSettings.additional?.approve !== 'Hidden' && (
                                    <div className="space-y-1.5">
                                        <label className="text-[13px] font-bold text-foreground/90">
                                            Additional Workers {fieldSettings.additional?.approve === 'Required' && <span className="text-red-500 ml-1">*</span>}
                                        </label>
                                        <div className="relative">
                                            <select 
                                                value={detailAdditionalWorkerId}
                                                onChange={(e) => setDetailAdditionalWorkerId(e.target.value)}
                                                disabled={isReadOnly}
                                                className="w-full h-10 bg-card border border-gray-300 rounded-md px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all appearance-none cursor-pointer shadow-sm pr-10 font-medium disabled:bg-muted/50 disabled:text-muted-foreground disabled:border-border"
                                            >
                                                <option value="">Select Additional Workers...</option>
                                                {users.map((u: any) => (
                                                    <option key={u.userOrgId} value={u.userOrgId}>{u.name} — {u.roleName}</option>
                                                ))}
                                            </select>
                                            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                                <ChevronDown className="w-4 h-4" />
                                            </div>
                                        </div>
                                    </div>
                                    )}

                                    {/* Team */}
                                    {fieldSettings.team?.approve !== 'Hidden' && (
                                    <div className="space-y-1.5">
                                        <label className="text-[13px] font-bold text-foreground/90">
                                            Team {fieldSettings.team?.approve === 'Required' && <span className="text-red-500 ml-1">*</span>}
                                        </label>
                                        <div className="relative">
                                            <select 
                                                value={detailTeamId}
                                                onChange={(e) => setDetailTeamId(e.target.value)}
                                                disabled={isReadOnly}
                                                className="w-full h-10 bg-card border border-gray-300 rounded-md px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all appearance-none cursor-pointer shadow-sm pr-10 font-medium disabled:bg-muted/50 disabled:text-muted-foreground disabled:border-border"
                                            >
                                                <option value="">Select Team...</option>
                                                {teams.map((t: any) => (
                                                    <option key={t.id} value={t.id}>{t.name}</option>
                                                ))}
                                            </select>
                                            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                                <ChevronDown className="w-4 h-4" />
                                            </div>
                                        </div>
                                    </div>
                                    )}

                                    {/* Checklists */}
                                    {fieldSettings.checklists?.approve !== 'Hidden' && (
                                    <div className="space-y-1.5">
                                        <label className="text-[13px] font-bold text-foreground/90">
                                            Checklists {fieldSettings.checklists?.approve === 'Required' && <span className="text-red-500 ml-1">*</span>}
                                        </label>
                                        <div className="relative">
                                            <select 
                                                value={detailChecklistId}
                                                onChange={(e) => setDetailChecklistId(e.target.value)}
                                                disabled={isReadOnly}
                                                className="w-full h-10 bg-card border border-gray-300 rounded-md px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all appearance-none cursor-pointer shadow-sm pr-10 font-medium disabled:bg-muted/50 disabled:text-muted-foreground disabled:border-border"
                                            >
                                                <option value="">Select Checklist...</option>
                                                {checklists.map((chk: any) => (
                                                    <option key={chk.id} value={chk.id}>{chk.title}</option>
                                                ))}
                                            </select>
                                            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                                <ChevronDown className="w-4 h-4" />
                                            </div>
                                        </div>
                                    </div>
                                    )}

                                    {/* Estimated Duration */}
                                    {fieldSettings.duration?.approve !== 'Hidden' && (
                                    <div className="space-y-1.5">
                                        <label className="text-[13px] font-bold text-foreground/90">
                                            Estimated Duration (Hours) {fieldSettings.duration?.approve === 'Required' && <span className="text-red-500 ml-1">*</span>}
                                        </label>
                                        <input 
                                            value={detailEstimatedDuration}
                                            onChange={(e) => setDetailEstimatedDuration(e.target.value)}
                                            placeholder="e.g. 2.5"
                                            disabled={isReadOnly}
                                            className="w-full h-10 bg-card border border-gray-300 rounded-md px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all shadow-sm font-medium disabled:bg-muted/50 disabled:text-muted-foreground disabled:border-border"
                                        />
                                    </div>
                                    )}

                                    {/* Signature Required */}
                                    {fieldSettings.signature?.approve !== 'Hidden' && (
                                    <div className="flex items-center gap-3 pt-2">
                                        <input 
                                            type="checkbox" 
                                            id="detailSignatureRequired"
                                            checked={detailSignatureRequired}
                                            onChange={(e) => setDetailSignatureRequired(e.target.checked)}
                                            disabled={isReadOnly}
                                            className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer disabled:bg-muted/50 disabled:border-border" 
                                        />
                                        <label htmlFor="detailSignatureRequired" className="text-sm font-bold text-foreground/90 cursor-pointer select-none">
                                            Signature Required upon Completion {fieldSettings.signature?.approve === 'Required' && <span className="text-red-500 ml-1">*</span>}
                                        </label>
                                    </div>
                                    )}

                                    {/* Files dropzone */}
                                    {fieldSettings.files?.approve !== 'Hidden' && (
                                    <div className="space-y-1.5 pt-4">
                                        <label className="text-[13px] font-bold text-foreground/90">
                                            Files {fieldSettings.files?.approve === 'Required' && <span className="text-red-500 ml-1">*</span>}
                                        </label>
                                        <div className={cn(
                                            "border border-dashed border-gray-300 rounded-lg p-5 bg-card relative group transition-all hover:border-primary/80",
                                            isReadOnly && "bg-muted/50 border-border pointer-events-none"
                                        )}>
                                            {!isReadOnly && (
                                                <input 
                                                    type="file"
                                                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                                    onChange={(e) => {
                                                        const file = e.target.files?.[0];
                                                        if (file) {
                                                            toast.success(`Attached file: ${file.name}`);
                                                        }
                                                    }}
                                                />
                                            )}
                                            <div className="flex items-center gap-3">
                                                <button type="button" disabled={isReadOnly} className="px-4 py-1.5 bg-card border border-gray-300 rounded-md text-[13px] font-medium text-foreground/90 hover:bg-muted/50 transition-colors shadow-sm whitespace-nowrap z-0 disabled:bg-muted/50 disabled:text-gray-400 disabled:border-border">
                                                    Upload Files
                                                </button>
                                                <span className="text-[13px] text-gray-400 font-medium">
                                                    or Drop Files Here
                                                </span>
                                            </div>
                                        </div>
                                        {!isReadOnly && (
                                            <div className="pt-2 text-right">
                                                <button 
                                                    type="button" 
                                                    onClick={() => toast.success('Saved Files pipeline ready!')}
                                                    className="text-xs font-bold text-primary hover:underline hover:text-indigo-800"
                                                >
                                                    Add from Saved Files
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                    )}
                                </div>

                                {/* Right Pane (Sticky Sidebar, 40% Width) */}
                                <div className="w-[40%] flex flex-col bg-transparent min-h-0">
                                    {/* Sidebar Header */}
                                    <div className="px-6 py-4 border-b border-gray-200/60 bg-card">
                                        <h3 className="text-sm font-semibold text-foreground/90">
                                            Internal Updates
                                        </h3>
                                    </div>

                                    {/* Message Log */}
                                    <div className="flex-1 overflow-y-auto p-6 space-y-4 min-h-0 custom-scrollbar">
                                        {(!requestComments[selectedRequestId || ''] || requestComments[selectedRequestId || ''].length === 0) ? (
                                            <div className="h-full flex flex-col items-center justify-center text-center p-6">
                                                <div className="w-12 h-12 rounded-full bg-slate-200/50 flex items-center justify-center mb-3">
                                                    <Send className="w-5 h-5 text-slate-400 rotate-45 -translate-y-0.5" />
                                                </div>
                                                <p className="text-xs font-bold text-muted-foreground">
                                                    No internal updates yet
                                                </p>
                                                <p className="text-[11px] text-slate-400 mt-1 max-w-[200px]">
                                                    Write a message below to start the thread.
                                                </p>
                                            </div>
                                        ) : (
                                            requestComments[selectedRequestId || ''].map((comment) => (
                                                <div key={comment.id} className="bg-card border border-gray-200/60 rounded-xl p-4 shadow-sm space-y-3 animate-in fade-in slide-in-from-bottom duration-350">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-8 h-8 rounded-full bg-primary/10 border border-primary/10 flex items-center justify-center text-xs font-bold text-primary/90 shrink-0">
                                                            {getInitials(comment.sender)}
                                                        </div>
                                                        <div className="flex-1 flex items-center justify-between">
                                                            <span className="text-xs font-bold text-foreground/90 lowercase">{comment.sender}</span>
                                                            <span className="text-[11px] text-gray-400 font-bold">
                                                                {new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(comment.timestamp))}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <div className="bg-muted/50 border border-gray-100 rounded-2xl px-4 py-2.5 text-xs text-foreground/90 font-bold whitespace-pre-wrap">
                                                        {comment.text}
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                    </div>

                                    {/* Sidebar Bottom Input Card */}
                                    <div className="p-4 bg-card border-t border-gray-100 shrink-0">
                                        <div className="bg-transparent border border-border rounded-xl p-3 flex flex-col gap-2">
                                            <textarea 
                                                value={chatMessage}
                                                onChange={(e) => setChatMessage(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter' && !e.shiftKey) {
                                                        e.preventDefault();
                                                        handleSendComment();
                                                    }
                                                }}
                                                placeholder="Write a message..."
                                                rows={2}
                                                className="w-full bg-transparent border-none p-0 text-xs text-foreground/90 focus:ring-0 placeholder:text-slate-400 font-medium resize-none"
                                            />
                                            <div className="flex items-center justify-between pt-1 border-t border-gray-200/60">
                                                <button 
                                                    type="button"
                                                    onClick={() => toast.success('Attachment option ready')}
                                                    className="p-1.5 hover:bg-slate-200/60 text-slate-400 hover:text-slate-600 rounded-lg transition-colors"
                                                >
                                                    <Paperclip className="w-4 h-4" />
                                                </button>
                                                <button 
                                                    onClick={handleSendComment}
                                                    disabled={!chatMessage.trim()}
                                                    className="p-1.5 bg-primary hover:bg-primary/90 text-white rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md"
                                                >
                                                    <Send className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Modal Footer */}
                            {!isFinalizedStage && (isOwnerOrAdmin || isTechnicianRole || !isRestrictedRole || isRequester || canAcceptSelectedRequest) && (
                                <div className="px-8 py-4 bg-card border-t border-gray-100 flex flex-col gap-3 shrink-0">
                                    {isDissatisfied ? (
                                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 bg-amber-50/80 border border-amber-300 dark:bg-amber-950/30 dark:border-amber-800 rounded-xl p-3">
                                            <input
                                                type="text"
                                                value={dissatisfiedReasonInput}
                                                onChange={(e) => setDissatisfiedReasonInput(e.target.value)}
                                                placeholder="Describe what is still open or unsatisfactory (mandatory remark)..."
                                                className="flex-1 px-3 py-2 bg-white dark:bg-card border border-amber-300 dark:border-amber-700 rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                                            />
                                            <div className="flex items-center gap-2 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setIsDissatisfied(false);
                                                        setDissatisfiedReasonInput('');
                                                    }}
                                                    className="px-4 py-2 bg-card border border-gray-300 text-foreground/80 rounded-lg text-xs font-bold hover:bg-muted/50"
                                                >
                                                    Back
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (selectedRequestId && dissatisfiedReasonInput.trim()) {
                                                            transitionStage.mutate({
                                                                id: selectedRequestId,
                                                                stage: 'ALLOCATED',
                                                                reason: dissatisfiedReasonInput.trim()
                                                            });
                                                        }
                                                    }}
                                                    disabled={!dissatisfiedReasonInput.trim() || transitionStage.isPending}
                                                    className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg transition-all shadow-sm disabled:opacity-50"
                                                >
                                                    {transitionStage.isPending ? 'Submitting...' : 'Return to Allocated'}
                                                </button>
                                            </div>
                                        </div>
                                    ) : isCancelling ? (
                                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 bg-rose-50/70 border border-rose-200 rounded-xl p-3">
                                            <input
                                                type="text"
                                                value={cancelReasonInput}
                                                onChange={(e) => setCancelReasonInput(e.target.value)}
                                                placeholder="Enter cancellation reason (required)..."
                                                className="flex-1 px-3 py-2 bg-white border border-rose-200 rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-rose-500/30"
                                            />
                                            <div className="flex items-center gap-2 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setIsCancelling(false);
                                                        setCancelReasonInput('');
                                                    }}
                                                    className="px-4 py-2 bg-card border border-gray-300 text-foreground/80 rounded-lg text-xs font-bold hover:bg-muted/50"
                                                >
                                                    Back
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (selectedRequestId && cancelReasonInput.trim()) {
                                                            transitionStage.mutate({
                                                                id: selectedRequestId,
                                                                stage: 'CANCELLED',
                                                                reason: cancelReasonInput.trim()
                                                            });
                                                        }
                                                    }}
                                                    disabled={!cancelReasonInput.trim() || transitionStage.isPending}
                                                    className="px-5 py-2 bg-slate-600 hover:bg-slate-700 text-white text-xs font-bold rounded-lg transition-all shadow-sm disabled:opacity-50"
                                                >
                                                    {transitionStage.isPending ? 'Cancelling...' : 'Confirm Cancel'}
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <div className="flex items-center gap-2">
                                                {(isOwnerOrAdmin || (!isTechnicianRole && (currentUserRole !== 'DEPT LEADS' || isCurrentRequesterOfRequest))) && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsCancelling(true)}
                                                        className="px-4 py-2.5 bg-slate-600 hover:bg-slate-700 text-white text-xs font-bold rounded-lg transition-all shadow-md active:scale-95"
                                                    >
                                                        Cancel Request
                                                    </button>
                                                )}
                                                {isOwnerOrAdmin && canDeleteRequests && (
                                                    <button
                                                        type="button"
                                                        onClick={() => selectedRequestId && handleDeleteSingle(selectedRequestId, detailTitle || selectedRequest?.title)}
                                                        disabled={deleteRequest.isPending}
                                                        className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 shadow-sm active:scale-95 disabled:opacity-50"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                        Delete Request
                                                    </button>
                                                )}
                                            </div>

                                            <div className="flex flex-wrap items-center gap-2.5">
                                                {/* Requester Accept -> Closed (final close) */}
                                                {canAcceptSelectedRequest && normalizedDetailStatus === 'RESOLVED' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => selectedRequestId && transitionStage.mutate({ id: selectedRequestId, stage: 'CLOSED' })}
                                                        disabled={transitionStage.isPending}
                                                        className="px-5 py-2.5 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold rounded-lg transition-all shadow-md active:scale-95 flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                                                    >
                                                        <CheckCircle2 className="w-4 h-4" />
                                                        {transitionStage.isPending ? 'Closing...' : 'Accept & Close'}
                                                    </button>
                                                )}

                                                {/* Requester Not Satisfied -> back to Allocated (remark mandatory) */}
                                                {canAcceptSelectedRequest && normalizedDetailStatus === 'RESOLVED' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsDissatisfied(true)}
                                                        disabled={transitionStage.isPending}
                                                        className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800 text-xs font-bold rounded-lg transition-all shadow-sm active:scale-95 disabled:opacity-50 cursor-pointer"
                                                    >
                                                        Not Satisfied
                                                    </button>
                                                )}

                                                {/* Non-requester notice when request is Resolved */}
                                                {!canAcceptSelectedRequest && normalizedDetailStatus === 'RESOLVED' && (
                                                    <div className="flex items-center gap-2 px-3 py-2 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-lg text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                                                        <Clock className="w-3.5 h-3.5" />
                                                        <span>Resolved — Awaiting Requester Acceptance (or 7-day auto-close)</span>
                                                    </div>
                                                )}

                                                {/* Admin Quick Action: Mark as Resolved (light green) */}
                                                {isOwnerOrAdmin && ['ALLOCATED', 'UNDER_OBSERVATION', 'PARTIALLY_CLOSED'].includes(normalizedDetailStatus) && (
                                                    <button
                                                        type="button"
                                                        onClick={() => selectedRequestId && transitionStage.mutate({ id: selectedRequestId, stage: 'RESOLVED' })}
                                                        disabled={transitionStage.isPending}
                                                        className="px-5 py-2.5 bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-bold rounded-lg transition-all shadow-md active:scale-95 disabled:opacity-50 cursor-pointer"
                                                    >
                                                        Mark as Resolved
                                                    </button>
                                                )}

                                                {/* Admin Return to Allocated (if fault recurs during observation) */}
                                                {isOwnerOrAdmin && normalizedDetailStatus === 'UNDER_OBSERVATION' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => selectedRequestId && transitionStage.mutate({ id: selectedRequestId, stage: 'ALLOCATED' })}
                                                        disabled={transitionStage.isPending}
                                                        className="px-4 py-2.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs font-bold rounded-lg transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
                                                        title="If fault returns during observation, return to Allocated"
                                                    >
                                                        Return to Allocated
                                                    </button>
                                                )}

                                                {/* Admin Stage Dropdown Selector */}
                                                {isOwnerOrAdmin && normalizedDetailStatus !== 'CLOSED' && (
                                                    <div className="flex items-center gap-2 mr-1">
                                                        <span className="text-xs font-bold text-muted-foreground">
                                                            Stage:
                                                        </span>
                                                        <StageSelect
                                                            value={detailStage || selectedRequest?.status}
                                                            disabled={transitionStage.isPending}
                                                            allowClosedOption={canAcceptSelectedRequest}
                                                            hasJobCard={Boolean(selectedRequest?.workOrderId)}
                                                            onChange={(newStage) => {
                                                                setDetailStage(newStage);
                                                                if (selectedRequestId) {
                                                                    transitionStage.mutate({ id: selectedRequestId, stage: newStage });
                                                                }
                                                            }}
                                                        />
                                                    </div>
                                                )}
                                                {normalizedDetailStatus === 'CLOSED' && (
                                                    <div className="flex items-center gap-1.5 px-3 py-2 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-lg text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                                                        <Lock className="w-3.5 h-3.5" />
                                                        <span>Closed (Final Close)</span>
                                                    </div>
                                                )}

                                                {/* Save Changes */}
                                                {isOwnerOrAdmin && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            if (selectedRequestId) {
                                                                updateRequest.mutate({
                                                                    id: selectedRequestId,
                                                                    title: detailTitle,
                                                                    description: detailDescription,
                                                                    priority: detailPriority,
                                                                    condition: detailCondition || null,
                                                                    conditionRemark: detailConditionRemark || null,
                                                                    locationId: detailLocationId || null,
                                                                    assetId: detailAssetId || null
                                                                });
                                                            }
                                                        }}
                                                        disabled={updateRequest.isPending || !detailTitle.trim()}
                                                        className="px-5 py-2.5 bg-card border border-gray-300 text-foreground/90 hover:bg-muted/50 text-xs font-bold rounded-lg transition-all shadow-sm active:scale-95 disabled:opacity-50"
                                                    >
                                                        Save Changes
                                                    </button>
                                                )}

                                                {/* Allocate & Dispatch */}
                                                {isOwnerOrAdmin && (['TO_ACKNOWLEDGE', 'TO_ALLOCATE', 'PENDING'].includes(normalizedDetailStatus) || !selectedRequest.workOrderId) && !detailPrimaryWorkerId && (
                                                    <span className="text-[12px] text-muted-foreground">Choose a technician to allocate</span>
                                                )}
                                                {isOwnerOrAdmin && (['TO_ACKNOWLEDGE', 'TO_ALLOCATE', 'PENDING'].includes(normalizedDetailStatus) || !selectedRequest.workOrderId) && (
                                                    <button
                                                        type="button"
                                                        onClick={async () => {
                                                            if (selectedRequestId) {
                                                                try {
                                                                    await api.patch(`/requests/${selectedRequestId}`, {
                                                                        title: detailTitle,
                                                                        description: detailDescription,
                                                                        priority: detailPriority,
                                                                        condition: detailCondition || null,
                                                                        conditionRemark: detailConditionRemark || null,
                                                                        locationId: detailLocationId || null,
                                                                        assetId: detailAssetId || null
                                                                    });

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
                                                                    });
                                                                } catch (err: any) {
                                                                    const errorMsg = err.response?.data?.message || err.message || 'Failed to pre-save request edits prior to allocation';
                                                                    toast.error(typeof errorMsg === 'string' ? errorMsg : Array.isArray(errorMsg) ? errorMsg.join(', ') : 'Failed to pre-save request edits prior to allocation');
                                                                }
                                                            }
                                                        }}
                                                        disabled={approveRequest.isPending || !detailTitle.trim() || !detailPrimaryWorkerId}
                                                        title={!detailPrimaryWorkerId ? 'Choose a technician first' : undefined}
                                                        className="px-6 py-2.5 bg-primary hover:bg-primary/90 text-white text-xs font-bold rounded-lg transition-all shadow-md hover:shadow-primary/20 active:scale-95 disabled:opacity-50"
                                                    >
                                                        {approveRequest.isPending ? 'Allocating...' : 'Allocate & Dispatch'}
                                                    </button>
                                                )}

                                                {/* Technician / Admin Quick Action */}
                                                {(isTechnicianRole || isOwnerOrAdmin) && ['ALLOCATED', 'APPROVED', 'PARTIALLY_CLOSED'].includes(normalizedDetailStatus) && (
                                                    <button
                                                        type="button"
                                                        onClick={() => selectedRequestId && transitionStage.mutate({ id: selectedRequestId, stage: 'UNDER_OBSERVATION' })}
                                                        disabled={transitionStage.isPending}
                                                        className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-lg transition-all shadow-sm active:scale-95 disabled:opacity-50 cursor-pointer"
                                                    >
                                                        Mark Under Observation
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
            {/* Advanced Filters Modal */}
            <AnimatePresence>
                {isFiltersModalOpen && (
                    <div key="advanced-filters-modal-root" className="fixed inset-0 z-[200] flex items-center justify-center p-6">
                        <motion.div 
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-[#050505]/40 backdrop-blur-sm" 
                            onClick={() => setIsFiltersModalOpen(false)} 
                        />
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            className="relative w-full max-w-[540px] bg-card rounded-3xl shadow-2xl border border-border/50 overflow-visible"
                        >
                            <div className="p-6 border-b border-border/40 flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <h3 className="text-[18px] font-bold text-foreground">Filters</h3>
                                    {activeFilters.length > 0 && (
                                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                                            {activeFilters.length} active
                                        </span>
                                    )}
                                </div>
                                <div className="flex items-center gap-2">
                                    {activeFilters.length > 0 && (
                                        <button 
                                            type="button"
                                            onClick={() => {
                                                setActiveFilters([]);
                                                setFilterPeriodFrom('');
                                                setFilterPeriodTo('');
                                            }} 
                                            className="text-xs font-bold text-muted-foreground hover:text-rose-600 transition-colors px-2 py-1"
                                        >
                                            Clear All
                                        </button>
                                    )}
                                    <button 
                                        type="button"
                                        onClick={() => setIsFiltersModalOpen(false)} 
                                        className="p-2 hover:bg-muted rounded-full transition-colors text-muted-foreground hover:text-foreground"
                                        aria-label="Close filters"
                                    >
                                        <X className="w-5 h-5" />
                                    </button>
                                </div>
                            </div>
                            
                            <div className="p-6 overflow-y-auto max-h-[420px] space-y-4">
                                {activeFilters.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center text-center py-6 space-y-2">
                                        <div className="w-10 h-10 rounded-2xl bg-muted/70 flex items-center justify-center text-muted-foreground mb-1">
                                            <SlidersHorizontal className="w-5 h-5" />
                                        </div>
                                        <h4 className="text-[15px] font-bold text-foreground">No filters added yet.</h4>
                                        <p className="text-[13px] text-muted-foreground">Choose from table fields or create new custom filter options below.</p>
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        {(activeFilters || []).map((filter, index) => {
                                            const isPeriodField = ['raised on', 'submitted date', 'period', 'created at'].includes((filter.field || '').toLowerCase().trim());
                                            const periodFrom = typeof filter.value === 'object' && filter.value !== null ? (filter.value.from || '') : filterPeriodFrom;
                                            const periodTo = typeof filter.value === 'object' && filter.value !== null ? (filter.value.to || '') : filterPeriodTo;
                                            return (
                                                <div key={index} className="flex items-center gap-4 p-4 bg-muted/20 rounded-2xl border border-border/80 group transition-all hover:border-primary/40 focus-within:border-primary/60 focus-within:bg-card">
                                                    <div className="flex-1">
                                                        <span className="text-[11px] font-semibold text-muted-foreground block mb-1">
                                                            {filter.field} {isPeriodField && '(From – To Calendar)'}
                                                        </span>
                                                        {isPeriodField ? (
                                                            <div className="flex items-center gap-2 pt-1">
                                                                <div className="flex-1">
                                                                    <span className="text-[11px] font-bold text-muted-foreground block mb-0.5">From</span>
                                                                    <input 
                                                                        type="date"
                                                                        aria-label="Filter period from"
                                                                        value={periodFrom}
                                                                        onChange={(e) => {
                                                                            const val = e.target.value;
                                                                            setFilterPeriodFrom(val);
                                                                            const newFilters = [...activeFilters];
                                                                            newFilters[index].value = { from: val, to: periodTo };
                                                                            setActiveFilters(newFilters);
                                                                        }}
                                                                        className="w-full bg-card border border-border rounded-xl px-2.5 py-1.5 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary/20 focus:border-primary"
                                                                    />
                                                                </div>
                                                                <span className="text-muted-foreground font-bold text-xs mt-3">to</span>
                                                                <div className="flex-1">
                                                                    <span className="text-[11px] font-bold text-muted-foreground block mb-0.5">To</span>
                                                                    <input 
                                                                        type="date"
                                                                        aria-label="Filter period to"
                                                                        value={periodTo}
                                                                        onChange={(e) => {
                                                                            const val = e.target.value;
                                                                            setFilterPeriodTo(val);
                                                                            const newFilters = [...activeFilters];
                                                                            newFilters[index].value = { from: periodFrom, to: val };
                                                                            setActiveFilters(newFilters);
                                                                        }}
                                                                        className="w-full bg-card border border-border rounded-xl px-2.5 py-1.5 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary/20 focus:border-primary"
                                                                    />
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <input 
                                                                type="text"
                                                                value={typeof filter.value === 'string' ? filter.value : ''}
                                                                onChange={(e) => {
                                                                    const newFilters = [...activeFilters];
                                                                    newFilters[index].value = e.target.value;
                                                                    setActiveFilters(newFilters);
                                                                }}
                                                                placeholder={`Filter by ${filter.field}...`}
                                                                className="w-full bg-transparent border-none p-0 text-[14px] font-bold text-foreground focus:ring-0 placeholder:text-muted-foreground/50"
                                                            />
                                                        )}
                                                    </div>
                                                    <button 
                                                        type="button"
                                                        onClick={() => {
                                                            if (isPeriodField) {
                                                                setFilterPeriodFrom('');
                                                                setFilterPeriodTo('');
                                                            }
                                                            setActiveFilters((activeFilters || []).filter((_, i) => i !== index));
                                                        }}
                                                        className="p-2 text-muted-foreground hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all opacity-0 group-hover:opacity-100"
                                                        title="Remove filter"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}

                                {/* Dedicated field to create new filter options right here in the modal */}
                                <div className="pt-2">
                                    <div className="flex items-center gap-2 bg-muted/40 border border-border/80 rounded-2xl p-1.5 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/20 transition-all">
                                        <div className="flex-1 flex items-center gap-2 px-2.5">
                                            <Plus className="w-4 h-4 text-muted-foreground shrink-0" />
                                            <input
                                                type="text"
                                                value={quickNewFilterField}
                                                onChange={(e) => setQuickNewFilterField(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') {
                                                        e.preventDefault();
                                                        handleAddFilterField(quickNewFilterField);
                                                    }
                                                }}
                                                placeholder="Create new filter option (e.g. table field or custom)..."
                                                className="w-full bg-transparent border-none p-0 text-[13px] font-semibold text-foreground focus:outline-none placeholder:text-muted-foreground/60"
                                            />
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => handleAddFilterField(quickNewFilterField)}
                                            disabled={!quickNewFilterField.trim()}
                                            className="px-3.5 py-1.5 bg-primary text-white text-[12px] font-bold rounded-xl hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm shrink-0"
                                        >
                                            Add Field
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div className="p-6 bg-card border-t border-border/40 flex items-center justify-between rounded-b-3xl">
                                <div className="relative">
                                    <button 
                                        type="button"
                                        onClick={() => setIsAddFieldOpen(!isAddFieldOpen)}
                                        className="flex items-center gap-2 px-3.5 py-2 text-primary hover:bg-primary/10 rounded-xl transition-all font-bold text-[14px]"
                                    >
                                        <Plus className="w-4 h-4" />
                                        <span>Add Filter</span>
                                        <ChevronDown className={cn("w-4 h-4 transition-transform duration-200", isAddFieldOpen && "rotate-180")} />
                                    </button>

                                    {isAddFieldOpen && (
                                        <div className="fixed inset-0 z-10" onClick={() => setIsAddFieldOpen(false)} />
                                    )}
                                    <AnimatePresence>
                                        {isAddFieldOpen && (
                                            <motion.div 
                                                key="add-field-dropdown"
                                                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                                className="absolute bottom-full left-0 mb-2 w-72 bg-card rounded-2xl shadow-2xl border border-border z-20 py-2 overflow-hidden"
                                            >
                                                    <div className="px-4 py-2 border-b border-border/50 flex items-center justify-between">
                                                        <span className="text-[11px] font-semibold text-muted-foreground">Select or Add Field</span>
                                                        <span className="text-[11px] font-bold text-muted-foreground">{filterOptions.length} available</span>
                                                    </div>

                                                    {/* Search and create input */}
                                                    <div className="p-2 border-b border-border/40 bg-muted/20">
                                                        <div className="flex items-center gap-1.5 bg-card border border-border/80 rounded-xl px-2.5 py-1.5 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/20">
                                                            <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                                            <input 
                                                                type="text"
                                                                value={filterFieldSearch}
                                                                onChange={(e) => setFilterFieldSearch(e.target.value)}
                                                                onKeyDown={(e) => {
                                                                    if (e.key === 'Enter') {
                                                                        e.preventDefault();
                                                                        handleAddFilterField(filterFieldSearch);
                                                                    }
                                                                }}
                                                                placeholder="Search or add new field..."
                                                                autoFocus
                                                                className="w-full bg-transparent border-none p-0 text-xs font-semibold text-foreground focus:outline-none placeholder:text-muted-foreground/60"
                                                            />
                                                            {filterFieldSearch.trim() && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleAddFilterField(filterFieldSearch)}
                                                                    className="px-2 py-0.5 rounded-lg bg-primary text-white text-[11px] font-bold hover:bg-primary/90 flex items-center gap-1 shrink-0 shadow-sm"
                                                                >
                                                                    <Plus className="w-3 h-3" />
                                                                    Add
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {/* Prompt to create new field if what is typed doesn't match an existing field */}
                                                    {filterFieldSearch.trim() && !filterOptions.some(o => o.label.toLowerCase() === filterFieldSearch.trim().toLowerCase()) && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleAddFilterField(filterFieldSearch)}
                                                            className="w-full px-4 py-2.5 text-left text-[12px] font-bold text-primary bg-primary/5 hover:bg-primary/10 transition-colors flex items-center justify-between border-b border-primary/10"
                                                        >
                                                            <span className="flex items-center gap-1.5 truncate">
                                                                <Plus className="w-3.5 h-3.5 shrink-0" />
                                                                <span>Create &quot;{filterFieldSearch.trim()}&quot;</span>
                                                            </span>
                                                            <span className="text-[11px] font-semibold text-primary/70">New Field</span>
                                                        </button>
                                                    )}

                                                    {/* Scrollable list of fields */}
                                                    <div className="max-h-[300px] overflow-y-auto custom-scrollbar divide-y divide-border/20">
                                                        {filterOptions
                                                            .filter(opt => !filterFieldSearch.trim() || opt.label.toLowerCase().includes(filterFieldSearch.trim().toLowerCase()))
                                                            .map((option) => {
                                                                const isAlreadyActive = activeFilters.some(f => f.field.toLowerCase() === option.label.toLowerCase());
                                                                const isCustom = customFilterOptions.some(c => c.id === option.id);
                                                                return (
                                                                    <div
                                                                        key={option.id}
                                                                        className={cn(
                                                                            "w-full px-4 py-2 text-left text-[13px] font-bold transition-colors flex items-center justify-between group",
                                                                            isAlreadyActive 
                                                                                ? "text-muted-foreground/60 bg-muted/20" 
                                                                                : "text-foreground/80 hover:bg-primary/5 hover:text-primary cursor-pointer"
                                                                        )}
                                                                        onClick={() => {
                                                                            if (!isAlreadyActive) {
                                                                                setActiveFilters([...activeFilters, { field: option.label, value: '' }]);
                                                                            }
                                                                            setFilterFieldSearch('');
                                                                            setIsAddFieldOpen(false);
                                                                        }}
                                                                    >
                                                                        <span className="truncate">{option.label}</span>
                                                                        <div className="flex items-center gap-1.5 shrink-0">
                                                                            {isAlreadyActive ? (
                                                                                <span className="text-[11px] font-bold text-muted-foreground bg-muted px-1.5 py-0.5 rounded">Active</span>
                                                                            ) : (
                                                                                <Plus className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity text-primary" />
                                                                            )}
                                                                            {isCustom && (
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={(e) => handleDeleteCustomField(option.id, e)}
                                                                                    className="p-1 text-muted-foreground hover:text-rose-500 rounded transition-colors opacity-0 group-hover:opacity-100"
                                                                                    title="Delete custom field"
                                                                                >
                                                                                    <Trash2 className="w-3 h-3" />
                                                                                </button>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })}
                                                    </div>
                                                </motion.div>
                                        )}
                                    </AnimatePresence>
                                </div>
                                <div className="flex gap-3">
                                    <button 
                                        type="button"
                                        onClick={() => setIsFiltersModalOpen(false)}
                                        className="px-6 py-2 border border-border text-foreground/90 font-bold text-[14px] rounded-xl hover:bg-muted/50 transition-all"
                                    >
                                        Cancel
                                    </button>
                                    <button 
                                        type="button"
                                        onClick={() => setIsFiltersModalOpen(false)}
                                        className="px-6 py-2 bg-primary text-white font-semibold text-[14px] rounded-xl shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all"
                                    >
                                        Apply
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            <CreateWorkflowModal 
                isOpen={isCreateWorkflowModalOpen}
                onClose={() => setIsCreateWorkflowModalOpen(false)}
            />

            <AddCategoryModal 
                isOpen={isAddCategoryModalOpen}
                onClose={() => setIsAddCategoryModalOpen(false)}
                onCreate={(data) => {
                    if (editingCategory) {
                        updateCategory.mutate({ id: editingCategory.id, name: data.name });
                    } else {
                        createCategory.mutate(data.name);
                    }
                }}
                categories={woCategories}
                editingCategory={editingCategory}
            />

            {hoveredThumbnail && (() => {
                const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1280;
                const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;
                const cardW = 266;
                const cardH = 310;
                const fitsRight = hoveredThumbnail.rect.right + 12 + cardW <= viewportW - 12;
                const left = fitsRight
                    ? hoveredThumbnail.rect.right + 12
                    : Math.max(12, hoveredThumbnail.rect.left - cardW - 12);
                const top = Math.min(
                    Math.max(12, hoveredThumbnail.rect.top - 40),
                    Math.max(12, viewportH - cardH - 12),
                );
                return (
                    <div
                        data-testid="request-image-hover-preview"
                        role="tooltip"
                        style={{ top, left }}
                        className="fixed z-[9999] pointer-events-none w-[266px] rounded-2xl bg-card border border-border shadow-2xl p-2 animate-in fade-in zoom-in-95 duration-150"
                    >
                        <div className="w-[250px] h-[250px] rounded-xl overflow-hidden bg-muted/40 flex items-center justify-center">
                            <img
                                src={hoveredThumbnail.url}
                                alt={hoveredThumbnail.title}
                                className="w-[250px] h-[250px] object-contain"
                            />
                        </div>
                        <div className="px-1 pt-2 pb-0.5">
                            <p className="text-xs font-semibold text-foreground truncate">
                                {hoveredThumbnail.title}
                            </p>
                            {hoveredThumbnail.subtitle && (
                                <p className="text-[11px] text-muted-foreground truncate">
                                    {hoveredThumbnail.subtitle}
                                </p>
                            )}
                        </div>
                    </div>
                );
            })()}

            <ImageViewerModal
                isOpen={!!viewerImage}
                onClose={() => setViewerImage(null)}
                imageUrl={viewerImage?.url || null}
                title={viewerImage?.title || 'Request Image'}
                subtitle={viewerImage?.subtitle}
            />

            <RequestAssetPreviewDrawer
                isOpen={!!previewAsset}
                assetId={previewAsset?.id || null}
                initialAsset={previewAsset?.summary || null}
                onClose={() => setPreviewAsset(null)}
                onOpenFullPage={(assetId) => {
                    setPreviewAsset(null);
                    navigate(`/assets/${assetId}`);
                }}
                onPreviewImage={(img) => setViewerImage(img)}
            />

            {waitingDialog}
            <RequestStatusModal
                isOpen={!!statusPreviewRequest}
                request={statusPreviewRequest}
                onClose={() => setStatusPreviewRequest(null)}
                allowClosedOption={canAcceptRequest(statusPreviewRequest)}
                onStageChange={isOwnerOrAdmin ? (newStage) => {
                    if (statusPreviewRequest?.id) {
                        transitionStage.mutate({ id: statusPreviewRequest.id, stage: newStage });
                        setStatusPreviewRequest((prev: any) => prev ? { ...prev, status: newStage } : null);
                    }
                } : undefined}
            />
        </div>
    );
};




