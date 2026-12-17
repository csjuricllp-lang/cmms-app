import { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { toast } from 'react-hot-toast';
import { 
    SlidersHorizontal, Plus, Search, Trash2, Globe, ExternalLink, 
    UploadCloud, CheckCircle2, AlertCircle, Check, X, 
    ChevronRight, Copy, Sparkles, Building2, MapPin, Box, 
    FileText, Zap, Shield, MoreHorizontal, ArrowLeft,
    CheckSquare, HelpCircle, Tag, Layout, Pin, PinOff, RotateCcw, MoveHorizontal
} from 'lucide-react';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { useCategoriesByType, useAssets, useLocations } from '../hooks/useData';
import { AddCategoryModal } from './AddCategoryModal';
import { CreateWorkflowModal } from './CreateWorkflowModal';
import { useWorkflows } from '../hooks/useWorkflows';
import {
    DEFAULT_REQUEST_PROGRESS_OPTIONS,
    type RequestProgressOption,
} from '../lib/requestProgress';

type FieldOption = 'Optional' | 'Hidden' | 'Required';

export interface TableColumnSetting {
    id: string;
    label: string;
    isCustom?: boolean;
    isVisible?: boolean;
    description?: string;
}

interface FieldSetting {
    create: FieldOption;
    approve: FieldOption;
}

interface FormTaskItem {
    id: string;
    label: string;
    type: string; // 'task' | 'number' | 'text' | 'checklist' | 'choice'
    isRequired: boolean;
}

interface RequestPortalItem {
    id: string;
    name: string;
    customUrl: string;
    type: string; // 'general' | 'location' | 'asset'
    assetId?: string;
    assetName?: string;
    locationId?: string;
    locationName?: string;
    options?: {
        attachments: { enabled: boolean; required: boolean };
        location: { enabled: boolean; required: boolean };
        asset: { enabled: boolean; required: boolean };
    };
    customFields?: any[];
    createdAt?: string;
}

const FIELD_DEFINITIONS = [
    { id: 'asset', label: 'Asset', desc: 'Equipment or machinery needing repair (Placeholder: "Select machine")' },
    { id: 'condition', label: 'Condition', desc: 'Options from A.5.3 (Breakdown, Unsafe, Degraded, Intermittent, Running OK)' },
    { id: 'title', label: 'Problem', desc: 'One line, e.g. Hydraulic oil leaking near injection unit' },
    { id: 'description', label: 'Details of the Problem', desc: 'When did it start? What did you notice? Anything already tried?' },
    { id: 'images', label: 'Photos', desc: 'Take a photo or upload. Photos up to 10 MB each, video up to 150 MB.' },
    { id: 'files', label: 'Documents', desc: 'Upload or drop files' },
    { id: 'relatedRequest', label: 'Related Request', desc: 'Has this happened before? Pick the earlier request.' },
    { id: 'department', label: 'Department', desc: 'Taken from requester login (automatic read-only: "Department: Moulding"). The request number depends on it.' },
    { id: 'priority', label: 'Priority', desc: 'Set by Admin at allocation (A.4.7). Removed from requester creation.' },
    { id: 'dueDate', label: 'Due Date', desc: 'Target completion date for the work' },
    { id: 'category', label: 'Category', desc: 'Classification (e.g. Electrical, Plumbing, HVAC)' },
    { id: 'location', label: 'Assigned Location', desc: 'Facility, building, or room location' },
    { id: 'worker', label: 'Primary Worker', desc: 'Designated lead technician assigned' },
    { id: 'team', label: 'Assigned Team', desc: 'Specialized maintenance crew' },
    { id: 'additional', label: 'Additional Workers', desc: 'Secondary technicians assisting' },
    { id: 'start', label: 'Start Date', desc: 'Scheduled start date & time' },
    { id: 'duration', label: 'Estimated Duration', desc: 'Expected hours required to resolve' },
    { id: 'checklists', label: 'Checklists', desc: 'Standard operating procedure or safety steps' },
    { id: 'signature', label: 'Signature', desc: 'Sign-off verification on completion' },
];

const DEFAULT_FIELD_SETTINGS: Record<string, FieldSetting> = {
    title: { create: 'Required', approve: 'Required' },
    description: { create: 'Optional', approve: 'Optional' },
    priority: { create: 'Optional', approve: 'Optional' },
    condition: { create: 'Required', approve: 'Optional' },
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
    signature: { create: 'Hidden', approve: 'Optional' },
};

const ALL_BASE_COLUMNS = [
    { id: 'title', label: 'Request' },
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
];

interface RequestsSettingsWorkspaceProps {
    onBack?: () => void;
    initialTab?: 'fields' | 'columns' | 'progress' | 'tasks' | 'portals' | 'categories' | 'automation';
}

export const RequestsSettingsWorkspace = ({ onBack, initialTab = 'fields' }: RequestsSettingsWorkspaceProps) => {
    const queryClient = useQueryClient();
    const [activeTab, setActiveTab] = useState<'fields' | 'columns' | 'progress' | 'tasks' | 'portals' | 'categories' | 'automation'>(initialTab);

    useEffect(() => {
        if (initialTab) {
            setActiveTab(initialTab);
        }
    }, [initialTab]);

    // Tenant info
    const getTenantCompany = () => {
        try {
            const orgStr = localStorage.getItem('organization');
            if (orgStr) {
                const org = JSON.parse(orgStr);
                if (org && org.name) return org.name;
            }
            const userStr = localStorage.getItem('user');
            if (userStr) {
                const user = JSON.parse(userStr);
                if (user && user.organizations && user.organizations.length > 0) {
                    return user.organizations[0].name;
                }
            }
        } catch (e) {
            console.error("Error reading tenant organization", e);
        }
        return 'Juric';
    };
    const companyName = getTenantCompany();

    // Fetch settings from API
    const { data: settingsData, isLoading } = useQuery({
        queryKey: ['request-settings'],
        queryFn: async () => {
            const { data } = await api.get('/requests/settings');
            return data;
        }
    });

    // Local states
    const [fieldSettings, setFieldSettings] = useState<Record<string, FieldSetting>>(DEFAULT_FIELD_SETTINGS);
    const [formTasks, setFormTasks] = useState<FormTaskItem[]>([]);
    const [requestPortals, setRequestPortals] = useState<RequestPortalItem[]>([]);
    const [progressOptions, setProgressOptions] = useState<RequestProgressOption[]>(DEFAULT_REQUEST_PROGRESS_OPTIONS);
    const [autoCloseDays, setAutoCloseDays] = useState<number>(7);
    const [customTableHeads, setCustomTableHeads] = useState<TableColumnSetting[]>(() => {
        try {
            const saved = localStorage.getItem('requests_custom_table_columns');
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed)) {
                    return parsed.filter((c: any) => c.id !== 'col_department' && c.id !== 'col_description' && c.id !== 'department' && c.id !== 'description');
                }
            }
        } catch {}
        return [];
    });
    const [tableFreezeCount, setTableFreezeCount] = useState<number>(() => {
        try {
            const saved = localStorage.getItem('requests_table_freeze_count');
            if (saved !== null) {
                const parsed = parseInt(saved, 10);
                if (!isNaN(parsed) && parsed >= 0) return Math.max(0, Math.min(20, parsed));
            }
        } catch {}
        return 3;
    });
    const [newHeadName, setNewHeadName] = useState('');
    const [portalSearchTerm, setPortalSearchTerm] = useState('');
    const [isBrandingModalOpen, setIsBrandingModalOpen] = useState(false);
    const [isCreatePortalModalOpen, setIsCreatePortalModalOpen] = useState(false);
    const [isCreateWorkflowModalOpen, setIsCreateWorkflowModalOpen] = useState(false);

    // Categories
    const { data: woCategories = [], createCategory, updateCategory, deleteCategory } = useCategoriesByType('WORK_ORDER');
    const [isAddCategoryModalOpen, setIsAddCategoryModalOpen] = useState(false);
    const [editingCategory, setEditingCategory] = useState<any | null>(null);
    const [openCategoryMenuId, setOpenCategoryMenuId] = useState<string | null>(null);

    // Workflows
    const { workflows = [], deleteWorkflow, updateWorkflow } = useWorkflows();

    // Assets & Locations for Scoped Portals
    const { data: assets = [] } = useAssets();
    const { data: locations = [] } = useLocations();

    // Portal Form state
    const [portalFormData, setPortalFormData] = useState({
        name: '',
        customUrl: '',
        type: 'general',
        assetId: '',
        assetName: '',
        locationId: '',
        locationName: '',
        options: {
            attachments: { enabled: true, required: false },
            location: { enabled: true, required: false },
            asset: { enabled: true, required: false }
        }
    });

    // Populate state from API
    useEffect(() => {
        if (settingsData) {
            if (settingsData.fieldSettings) {
                const raw = settingsData.fieldSettings;
                const normalized: Record<string, FieldSetting> = { ...DEFAULT_FIELD_SETTINGS };
                if (Array.isArray(raw)) {
                    raw.forEach((item: any) => {
                        if (item && item.id) {
                            normalized[item.id] = {
                                create: item.duringCreate || item.create || 'Optional',
                                approve: item.duringApproval || item.approve || 'Optional'
                            };
                        }
                    });
                } else if (typeof raw === 'object') {
                    Object.keys(raw).forEach((k) => {
                        if (raw[k]) {
                            normalized[k] = {
                                create: raw[k].create || 'Optional',
                                approve: raw[k].approve || 'Optional'
                            };
                        }
                    });
                }
                normalized.asset = {
                    ...(normalized.asset || {}),
                    create: 'Required',
                    approve: normalized.asset?.approve || 'Optional',
                };
                setFieldSettings(normalized);
            }
            if (settingsData.formTasks && Array.isArray(settingsData.formTasks)) {
                setFormTasks(settingsData.formTasks);
            }
            if (settingsData.requestPortals && Array.isArray(settingsData.requestPortals)) {
                setRequestPortals(settingsData.requestPortals);
            }
            if (settingsData.progressOptions && Array.isArray(settingsData.progressOptions) && settingsData.progressOptions.length > 0) {
                setProgressOptions(settingsData.progressOptions);
            }
            if (settingsData.tableColumns && Array.isArray(settingsData.tableColumns)) {
                setCustomTableHeads(settingsData.tableColumns.filter((c: any) => c.id !== 'col_department' && c.id !== 'col_description' && c.id !== 'department' && c.id !== 'description'));
            }
            if (typeof settingsData.tableFreezeCount === 'number') {
                setTableFreezeCount(settingsData.tableFreezeCount);
            }
            if (typeof settingsData.autoCloseDays === 'number') {
                setAutoCloseDays(settingsData.autoCloseDays);
            }
        }
    }, [settingsData]);

    // Mutation to persist
    const updateSettingsMutation = useMutation({
        mutationFn: async (payload: { fieldSettings?: any; formTasks?: any; requestPortals?: any; progressOptions?: RequestProgressOption[]; tableColumns?: any[]; tableFreezeCount?: number; autoCloseDays?: number }) => {
            const { data } = await api.patch('/requests/settings', payload);
            return data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['request-settings'] });
            queryClient.invalidateQueries({ queryKey: ['requestSettings'] });
            queryClient.invalidateQueries({ queryKey: ['request-progress-options'] });
            toast.success('Request configuration saved successfully');
        },
        onError: (err: any) => {
            toast.error(err?.response?.data?.message || 'Failed to save configuration');
        }
    });

    const handleDeleteQuestion = (taskId: string) => {
        const updated = formTasks.filter(t => t.id !== taskId);
        setFormTasks(updated);
        updateSettingsMutation.mutate({
            fieldSettings,
            formTasks: updated,
            requestPortals,
            progressOptions,
            tableColumns: customTableHeads,
        });
    };

    const handleFieldChange = (fieldId: string, stage: 'create' | 'approve', value: FieldOption) => {
        setFieldSettings(prev => ({
            ...prev,
            [fieldId]: {
                ...prev[fieldId],
                [stage]: value
            }
        }));
    };

    const handleSaveAll = () => {
        updateSettingsMutation.mutate({
            fieldSettings,
            formTasks,
            requestPortals,
            progressOptions,
            tableColumns: customTableHeads,
            tableFreezeCount,
        });
        try {
            localStorage.setItem('requests_custom_table_columns', JSON.stringify(customTableHeads));
            localStorage.setItem('requests_table_freeze_count', String(tableFreezeCount));
        } catch {}
    };

    const handleSaveFreezeCount = (newCount: number) => {
        const count = Math.max(0, Math.min(20, newCount));
        setTableFreezeCount(count);
        try {
            localStorage.setItem('requests_table_freeze_count', String(count));
        } catch {}
        updateSettingsMutation.mutate({
            fieldSettings,
            formTasks,
            requestPortals,
            progressOptions,
            tableColumns: customTableHeads,
            tableFreezeCount: count,
        });
        toast.success(`Table freeze set to ${count} ${count === 1 ? 'column' : 'columns'}`);
    };

    const handleResetFreezeCount = () => {
        handleSaveFreezeCount(3);
    };

    const handleAddCustomHead = (name: string) => {
        const trimmed = name.trim();
        if (!trimmed) return;

        const formattedLabel = trimmed.replace(/\b\w/g, l => l.toUpperCase());
        const id = `col_${trimmed.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;

        if (customTableHeads.some(h => h.label.toLowerCase() === trimmed.toLowerCase())) {
            toast.error(`Table head "${formattedLabel}" already exists`);
            return;
        }

        const updated = [
            ...customTableHeads,
            { id, label: formattedLabel, isCustom: true, isVisible: true, description: `Custom table head: ${formattedLabel}` }
        ];
        setCustomTableHeads(updated);
        try {
            localStorage.setItem('requests_custom_table_columns', JSON.stringify(updated));
        } catch {}
        updateSettingsMutation.mutate({
            fieldSettings,
            formTasks,
            requestPortals,
            progressOptions,
            tableColumns: updated,
        });
        setNewHeadName('');
        toast.success(`Table head "${formattedLabel}" created and saved`);
    };

    const handleDeleteCustomHead = (headId: string) => {
        const updated = customTableHeads.filter(h => h.id !== headId);
        setCustomTableHeads(updated);
        try {
            localStorage.setItem('requests_custom_table_columns', JSON.stringify(updated));
        } catch {}
        updateSettingsMutation.mutate({
            fieldSettings,
            formTasks,
            requestPortals,
            progressOptions,
            tableColumns: updated,
        });
        toast.success('Table head removed');
    };

    const handleCreatePortal = () => {
        if (!portalFormData.name.trim() || !portalFormData.customUrl.trim()) {
            toast.error('Portal Name and Custom URL are required');
            return;
        }

        if (portalFormData.type === 'location' && !portalFormData.locationId) {
            toast.error('Please select a target location for this portal');
            return;
        }

        if (portalFormData.type === 'asset' && !portalFormData.assetId) {
            toast.error('Please select a target machine / asset for this portal');
            return;
        }

        const formattedUrl = portalFormData.customUrl.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-').replace(/-+/g, '-');
        if (requestPortals.some(p => p.customUrl === formattedUrl)) {
            toast.error('A portal with this custom URL already exists');
            return;
        }

        const newPortal: RequestPortalItem = {
            id: Math.random().toString(36).substring(2, 9),
            name: portalFormData.name.trim(),
            customUrl: formattedUrl,
            type: portalFormData.type,
            assetId: portalFormData.type === 'asset' ? portalFormData.assetId : undefined,
            assetName: portalFormData.type === 'asset' ? portalFormData.assetName : undefined,
            locationId: portalFormData.type === 'location' ? portalFormData.locationId : undefined,
            locationName: portalFormData.type === 'location' ? portalFormData.locationName : undefined,
            options: portalFormData.options,
            createdAt: new Date().toISOString()
        };

        const updatedPortals = [...requestPortals, newPortal];
        setRequestPortals(updatedPortals);
        updateSettingsMutation.mutate({
            fieldSettings,
            formTasks,
            requestPortals: updatedPortals
        });
        setIsCreatePortalModalOpen(false);
        setPortalFormData({
            name: '',
            customUrl: '',
            type: 'general',
            assetId: '',
            assetName: '',
            locationId: '',
            locationName: '',
            options: {
                attachments: { enabled: true, required: false },
                location: { enabled: true, required: false },
                asset: { enabled: true, required: false }
            }
        });
    };

    const handleDeletePortal = (portalId: string) => {
        if (window.confirm('Are you sure you want to delete this Request Portal?')) {
            const updated = requestPortals.filter(p => p.id !== portalId);
            setRequestPortals(updated);
            updateSettingsMutation.mutate({
                fieldSettings,
                formTasks,
                requestPortals: updated
            });
        }
    };

    const handleCopyPortalLink = (customUrl: string) => {
        const fullUrl = `${window.location.origin}/portal/${customUrl}`;
        navigator.clipboard.writeText(fullUrl);
        toast.success('Portal URL copied to clipboard');
    };

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center py-24 space-y-4">
                <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
                <p className="text-sm text-muted-foreground font-medium">Loading Request Configuration...</p>
            </div>
        );
    }

    return (
        <div className="space-y-8 pb-16 animate-in fade-in duration-500">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-border">
                <div className="space-y-1">
                    <div className="flex items-center gap-3">
                        {onBack && (
                            <button 
                                onClick={onBack}
                                className="p-2 hover:bg-muted text-muted-foreground hover:text-foreground rounded-xl transition-all"
                                title="Back to Request Board"
                            >
                                <ArrowLeft className="w-5 h-5" />
                            </button>
                        )}
                        <h1 className="text-2xl md:text-3xl font-black text-foreground tracking-tight">Configuration - Request Board</h1>
                        <span className="px-2.5 py-0.5 text-xs font-bold bg-primary/10 text-primary rounded-full">Governance</span>
                    </div>
                    <p className="text-sm text-muted-foreground font-medium">
                        Configure dynamic intake forms, public guest portals, custom questions, and triage approval rules.
                    </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                    {onBack && (
                        <button 
                            onClick={onBack}
                            className="px-5 py-2.5 bg-card border border-border text-foreground hover:bg-muted text-sm font-bold rounded-xl transition-all shadow-sm"
                        >
                            Back to Request Board
                        </button>
                    )}
                    <button 
                        onClick={handleSaveAll}
                        disabled={updateSettingsMutation.isPending}
                        className="px-7 py-2.5 bg-primary text-white text-sm font-black rounded-xl shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all disabled:opacity-50 flex items-center gap-2"
                    >
                        {updateSettingsMutation.isPending ? (
                            <>
                                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                Saving...
                            </>
                        ) : (
                            <>
                                <Check className="w-4 h-4" />
                                Save Changes
                            </>
                        )}
                    </button>
                </div>
            </div>

            {/* Tab Navigation */}
            <div className="border-b border-border">
                <div className="flex items-center gap-8 overflow-x-auto scrollbar-hide">
                    {[
                        { id: 'fields', label: 'Form Fields & Logic', icon: SlidersHorizontal },
                        { id: 'columns', label: 'Table Heads & Columns', count: customTableHeads.length, icon: Layout },
                        { id: 'progress', label: 'Progress Options', count: progressOptions.filter(p => p.isActive).length, icon: CheckCircle2 },
                        { id: 'tasks', label: 'Custom Questions', count: formTasks.length, icon: CheckSquare },
                        { id: 'portals', label: 'Public Portals', count: requestPortals.length, icon: Globe },
                        { id: 'categories', label: 'Categories', count: woCategories.length, icon: Tag },
                        { id: 'automation', label: 'Triage Workflows', count: workflows.length, icon: Zap }
                    ].map((tab) => {
                        const Icon = tab.icon;
                        const isActive = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id as any)}
                                className={cn(
                                    "pb-4 text-sm font-bold transition-all relative whitespace-nowrap flex items-center gap-2",
                                    isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                <Icon className="w-4 h-4" />
                                {tab.label}
                                {tab.count !== undefined && tab.count > 0 && (
                                    <span className={cn(
                                        "px-2 py-0.5 text-xs font-black rounded-full",
                                        isActive ? "bg-primary text-white" : "bg-muted text-muted-foreground"
                                    )}>
                                        {tab.count}
                                    </span>
                                )}
                                {isActive && (
                                    <motion.div layoutId="req-config-tab" className="absolute bottom-0 left-0 right-0 h-[3px] bg-primary rounded-full" />
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* TAB 1: FORM FIELDS */}
            {activeTab === 'fields' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="bg-primary/5 border border-primary/15 rounded-2xl p-5 flex items-start gap-4">
                        <div className="p-2 bg-primary/10 rounded-xl text-primary shrink-0 mt-0.5">
                            <SlidersHorizontal className="w-5 h-5" />
                        </div>
                        <div className="space-y-1">
                            <h3 className="text-sm font-bold text-foreground">Dual-Stage Form Rules</h3>
                            <p className="text-xs text-muted-foreground leading-relaxed">
                                Control which properties appear when a user submits a request (<strong>During Create</strong>) vs when a maintenance dispatcher reviews, enriches, and approves it into a Work Order (<strong>During Approval</strong>).
                            </p>
                        </div>
                    </div>

                    <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
                        <div className="p-6 border-b border-border flex items-center justify-between">
                            <div>
                                <h3 className="text-lg font-black text-foreground">Request Properties & Visibility</h3>
                                <p className="text-xs text-muted-foreground mt-0.5">Toggle visibility and requirement policies for each standard field.</p>
                            </div>
                            <span className="text-xs font-bold text-muted-foreground bg-muted px-3 py-1.5 rounded-lg">
                                {FIELD_DEFINITIONS.length} Fields Configured
                            </span>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-border bg-muted/40">
                                        <th className="py-4 px-6 text-xs font-black text-muted-foreground uppercase tracking-wider w-1/2">
                                            Field Property
                                        </th>
                                        <th className="py-4 px-6 text-xs font-black text-muted-foreground uppercase tracking-wider text-center w-1/4">
                                            During Create (Requester)
                                        </th>
                                        <th className="py-4 px-6 text-xs font-black text-muted-foreground uppercase tracking-wider text-center w-1/4">
                                            During Approval (Triage)
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {FIELD_DEFINITIONS.map((field) => {
                                        const createVal = fieldSettings[field.id]?.create || 'Hidden';
                                        const approveVal = fieldSettings[field.id]?.approve || 'Hidden';
                                        return (
                                            <tr key={field.id} className="hover:bg-muted/30 transition-colors group">
                                                <td className="py-4 px-6">
                                                    <div className="font-bold text-sm text-foreground">{field.label}</div>
                                                    <div className="text-xs text-muted-foreground font-medium mt-0.5">{field.desc}</div>
                                                </td>
                                                <td className="py-4 px-6 text-center">
                                                    {field.id === 'department' ? (
                                                        <span className="inline-flex items-center px-3 py-1.5 rounded-xl text-xs font-bold bg-muted text-muted-foreground border border-border">
                                                            Automatic
                                                        </span>
                                                    ) : field.id === 'priority' ? (
                                                        <span className="inline-flex items-center px-3 py-1.5 rounded-xl text-xs font-bold bg-muted/70 text-muted-foreground border border-border">
                                                            Removed
                                                        </span>
                                                    ) : (field.id === 'asset' || field.id === 'condition' || field.id === 'title') ? (
                                                        <span className="inline-flex items-center px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-50 text-amber-800 border border-amber-300 dark:bg-amber-950/40 dark:text-amber-300">
                                                            Required *
                                                        </span>
                                                    ) : (
                                                        <select
                                                            value={createVal}
                                                            onChange={(e) => handleFieldChange(field.id, 'create', e.target.value as FieldOption)}
                                                            className={cn(
                                                                "w-36 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20",
                                                                createVal === 'Required' ? "border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300" :
                                                                createVal === 'Optional' ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300" :
                                                                "border-border bg-card text-muted-foreground"
                                                            )}
                                                        >
                                                            <option value="Required">Required *</option>
                                                            <option value="Optional">Optional</option>
                                                            <option value="Hidden">Hidden</option>
                                                        </select>
                                                    )}
                                                </td>
                                                <td className="py-4 px-6 text-center">
                                                    <select
                                                        value={approveVal}
                                                        onChange={(e) => handleFieldChange(field.id, 'approve', e.target.value as FieldOption)}
                                                        className={cn(
                                                            "w-36 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20",
                                                            approveVal === 'Required' ? "border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300" :
                                                            approveVal === 'Optional' ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300" :
                                                            "border-border bg-card text-muted-foreground"
                                                        )}
                                                    >
                                                        <option value="Required">Required *</option>
                                                        <option value="Optional">Optional</option>
                                                        <option value="Hidden">Hidden</option>
                                                    </select>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB: TABLE HEADS & COLUMNS (ADMIN GOVERNANCE) */}
            {activeTab === 'columns' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="bg-primary/5 border border-primary/15 rounded-2xl p-5 flex items-start gap-4">
                        <div className="p-2 bg-primary/10 rounded-xl text-primary shrink-0 mt-0.5">
                            <Layout className="w-5 h-5" />
                        </div>
                        <div className="space-y-1">
                            <h3 className="text-sm font-bold text-foreground">Registry Table Heads & Columns Governance</h3>
                            <p className="text-xs text-muted-foreground leading-relaxed">
                                Define the table header columns displayed on the main Requests registry. Administrators can add new custom column heads (e.g. <strong>Department</strong>, <strong>Description</strong>, <strong>Vendor</strong>, <strong>Warranty</strong>, <strong>Notes</strong>), configure their visibility, and manage how many columns stay frozen on the left while users scroll horizontally.
                            </p>
                        </div>
                    </div>

                    {/* Table Column Freezing Card (Admin Freezing Governance) */}
                    <div className="bg-card rounded-2xl border border-border p-6 shadow-sm space-y-5">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                            <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                    <div className="p-1.5 bg-primary/10 rounded-lg text-primary">
                                        <Pin className="w-4 h-4" />
                                    </div>
                                    <h3 className="text-sm font-black uppercase tracking-wider text-foreground">
                                        Table Column Freezing & Sticky Headers
                                    </h3>
                                    <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider bg-sky-500/10 text-sky-700 dark:text-sky-300 rounded-md border border-sky-500/20">
                                        Admin Controlled
                                    </span>
                                </div>
                                <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
                                    Control how many table head columns and data cells remain locked to the left side while users scroll horizontally. Pinned columns stay in fixed position, while the rest scroll beneath. Default is 3 columns (<strong>Request</strong>, <strong>Image</strong>, <strong>Asset</strong>).
                                </p>
                            </div>

                            {/* Stepper & Counter */}
                            <div className="flex items-center gap-3 bg-muted/40 border border-border p-2 rounded-2xl shrink-0">
                                <button
                                    type="button"
                                    onClick={() => handleSaveFreezeCount(tableFreezeCount - 1)}
                                    disabled={tableFreezeCount <= 0 || updateSettingsMutation.isPending}
                                    title="Freeze one fewer column"
                                    aria-label="Freeze one fewer column"
                                    className="w-8 h-8 rounded-xl bg-card border border-border/80 flex items-center justify-center text-foreground hover:bg-muted font-bold text-base disabled:opacity-30 disabled:cursor-not-allowed shadow-sm transition-all cursor-pointer"
                                >
                                    -
                                </button>
                                <div className="text-center px-2">
                                    <div className="text-lg font-black text-primary leading-none" data-testid="freeze-count-display">
                                        {tableFreezeCount}
                                    </div>
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mt-0.5">
                                        {tableFreezeCount === 1 ? 'Column' : 'Columns'}
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => handleSaveFreezeCount(tableFreezeCount + 1)}
                                    disabled={tableFreezeCount >= (ALL_BASE_COLUMNS.length + customTableHeads.length) || updateSettingsMutation.isPending}
                                    title="Freeze one more column"
                                    aria-label="Freeze one more column"
                                    className="w-8 h-8 rounded-xl bg-card border border-border/80 flex items-center justify-center text-foreground hover:bg-muted font-bold text-base disabled:opacity-30 disabled:cursor-not-allowed shadow-sm transition-all cursor-pointer"
                                >
                                    +
                                </button>
                            </div>
                        </div>

                        {/* Presets */}
                        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border/40">
                            <span className="text-[11px] font-bold text-muted-foreground mr-1">Quick Presets:</span>
                            {[
                                { count: 0, label: 'No Freezing (0)' },
                                { count: 1, label: 'Request Only (1)' },
                                { count: 2, label: 'Request + Image (2)' },
                                { count: 3, label: 'Default: Request, Image, Asset (3)' },
                                { count: 4, label: 'First 4 Columns' },
                                { count: 5, label: 'First 5 Columns' },
                            ].map((preset) => {
                                const isSelected = tableFreezeCount === preset.count;
                                return (
                                    <button
                                        key={preset.count}
                                        type="button"
                                        onClick={() => handleSaveFreezeCount(preset.count)}
                                        disabled={updateSettingsMutation.isPending}
                                        className={cn(
                                            "px-3 py-1.5 text-xs font-bold rounded-xl border transition-all cursor-pointer flex items-center gap-1.5",
                                            isSelected 
                                                ? "bg-primary text-white border-primary shadow-sm"
                                                : "bg-background hover:bg-primary/5 hover:text-primary hover:border-primary/30 text-foreground border-border"
                                        )}
                                    >
                                        {isSelected && <Pin className="w-3 h-3" />}
                                        {preset.label}
                                    </button>
                                );
                            })}
                            {tableFreezeCount !== 3 && (
                                <button
                                    type="button"
                                    onClick={handleResetFreezeCount}
                                    disabled={updateSettingsMutation.isPending}
                                    className="ml-auto text-xs font-bold text-muted-foreground hover:text-primary flex items-center gap-1 cursor-pointer transition-colors"
                                    title="Reset freezing to system default (3 columns)"
                                >
                                    <RotateCcw className="w-3 h-3" />
                                    Reset to Default (3)
                                </button>
                            )}
                        </div>

                        {/* Interactive Visual Column Strip */}
                        <div className="space-y-2 pt-2">
                            <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
                                <span>Interactive Column Map (Click any column to set freeze boundary):</span>
                                <span className="text-[11px]">
                                    <strong className="text-primary">{tableFreezeCount}</strong> frozen • <strong className="text-foreground">{Math.max(0, (ALL_BASE_COLUMNS.length + customTableHeads.length) - tableFreezeCount)}</strong> scrollable
                                </span>
                            </div>

                            <div className="flex items-stretch gap-2 overflow-x-auto pb-2 custom-scrollbar pt-1">
                                {/* Leading Checkbox Pill (Always frozen) */}
                                <div className="px-3 py-2 rounded-xl border border-primary/40 bg-primary/10 text-primary flex flex-col items-center justify-center shrink-0 min-w-[70px] select-none">
                                    <span className="text-[9px] font-black uppercase tracking-wider opacity-70">Fixed</span>
                                    <span className="text-xs font-black">☑ Select</span>
                                    <span className="text-[9px] font-bold text-primary/80 mt-0.5">Always</span>
                                </div>

                                {[...ALL_BASE_COLUMNS, ...customTableHeads.map(h => ({ id: h.id, label: h.label, isCustom: true }))].map((col, idx) => {
                                    const isFrozen = idx < tableFreezeCount;
                                    const isLastFrozen = isFrozen && idx === tableFreezeCount - 1;
                                    return (
                                        <div key={col.id} className="flex items-center shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => handleSaveFreezeCount(idx + 1)}
                                                title={`Click to freeze up to ${col.label}`}
                                                className={cn(
                                                    "px-3.5 py-2 rounded-xl border text-left flex flex-col justify-between min-w-[110px] max-w-[130px] transition-all cursor-pointer group select-none shadow-sm relative",
                                                    isFrozen 
                                                        ? "bg-primary/10 border-primary text-primary" 
                                                        : "bg-muted/30 border-border/80 text-foreground/80 hover:bg-muted/70 hover:border-border"
                                                )}
                                            >
                                                <div className="flex items-center justify-between gap-1 w-full">
                                                    <span className={cn(
                                                        "text-[9px] font-black uppercase tracking-wider",
                                                        isFrozen ? "text-primary" : "text-muted-foreground"
                                                    )}>
                                                        #{idx + 1}
                                                    </span>
                                                    {isFrozen ? (
                                                        <Pin className="w-3 h-3 text-primary shrink-0" />
                                                    ) : (
                                                        <MoveHorizontal className="w-3 h-3 text-muted-foreground/60 group-hover:text-foreground shrink-0" />
                                                    )}
                                                </div>
                                                <div className="text-xs font-bold truncate mt-1">
                                                    {col.label}
                                                </div>
                                                <div className="mt-1">
                                                    <span className={cn(
                                                        "text-[8px] font-black uppercase tracking-widest px-1 py-0.5 rounded",
                                                        isFrozen 
                                                            ? "bg-primary text-white" 
                                                            : "bg-muted text-muted-foreground"
                                                    )}>
                                                        {isFrozen ? "Frozen" : "Scrollable"}
                                                    </span>
                                                </div>
                                            </button>

                                            {/* Freeze boundary vertical divider */}
                                            {isLastFrozen && (
                                                <div className="mx-2 flex flex-col items-center justify-center shrink-0 h-full py-1 text-center" title="Freeze Divider: Columns to the right scroll horizontally">
                                                    <div className="w-0.5 h-full bg-gradient-to-b from-primary/80 via-primary to-primary/80 rounded-full" />
                                                    <span className="text-[8px] font-black uppercase tracking-tighter text-primary px-1 py-0.5 bg-primary/10 rounded my-0.5 whitespace-nowrap">
                                                        Divider
                                                    </span>
                                                    <div className="w-0.5 h-full bg-gradient-to-b from-primary/80 via-primary to-primary/80 rounded-full" />
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* Add Table Head Card */}
                    <div className="bg-card rounded-2xl border border-border p-6 shadow-sm space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <h3 className="text-sm font-black uppercase tracking-wider text-foreground">Add New Table Head</h3>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                    Create a new column header for the requests table. It will automatically be made available to view in the requests registry.
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-3 pt-1">
                            <div className="relative flex-1">
                                <input
                                    type="text"
                                    value={newHeadName}
                                    onChange={(e) => setNewHeadName(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            handleAddCustomHead(newHeadName);
                                        }
                                    }}
                                    placeholder="Enter table head name (e.g., Department, Vendor, Floor, Warranty)..."
                                    className="w-full px-4 py-2.5 bg-muted/40 border border-border rounded-xl text-sm font-medium focus:bg-card focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all placeholder:text-muted-foreground/60"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={() => handleAddCustomHead(newHeadName)}
                                disabled={!newHeadName.trim()}
                                className="px-6 py-2.5 bg-primary text-white text-xs font-bold rounded-xl shadow-md hover:bg-primary/90 transition-all disabled:opacity-50 flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                            >
                                <Plus className="w-4 h-4" />
                                Add Table Head
                            </button>
                        </div>

                        {/* Quick suggestions */}
                        <div className="pt-2">
                            <span className="text-[11px] font-bold text-muted-foreground mr-2">Popular table heads:</span>
                            <div className="inline-flex flex-wrap gap-1.5 mt-1 sm:mt-0">
                                {[
                                    'Department',
                                    'Description',
                                    'Request #',
                                    'Vendor',
                                    'Floor',
                                    'Warranty',
                                    'Notes',
                                    'Manufacturer'
                                ].map((suggestion) => {
                                    const alreadyExists = customTableHeads.some(
                                        h => h.label.toLowerCase() === suggestion.toLowerCase()
                                    );
                                    return (
                                        <button
                                            key={suggestion}
                                            type="button"
                                            onClick={() => {
                                                if (alreadyExists) {
                                                    toast.error(`"${suggestion}" is already added`);
                                                } else {
                                                    handleAddCustomHead(suggestion);
                                                }
                                            }}
                                            className={cn(
                                                "px-2.5 py-1 text-xs font-semibold rounded-lg border transition-all",
                                                alreadyExists
                                                    ? "bg-muted text-muted-foreground/50 border-border cursor-not-allowed"
                                                    : "bg-background hover:bg-primary/5 hover:text-primary hover:border-primary/30 text-foreground border-border cursor-pointer"
                                            )}
                                        >
                                            + {suggestion}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* Configured Table Heads List */}
                    <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
                        <div className="p-5 border-b border-border flex items-center justify-between">
                            <div>
                                <h3 className="text-sm font-black uppercase tracking-wider text-foreground">Custom Table Heads ({customTableHeads.length})</h3>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                    Table heads created by administrators. These columns appear in the main Requests registry and can be toggled via the Columns filter.
                                </p>
                            </div>
                        </div>

                        {customTableHeads.length === 0 ? (
                            <div className="p-8 text-center text-muted-foreground text-sm">
                                No custom table heads configured yet. Use the form above to add your first custom column header.
                            </div>
                        ) : (
                            <div className="divide-y divide-border">
                                {customTableHeads.map((head) => (
                                    <div key={head.id} className="p-4 sm:px-6 flex items-center justify-between gap-4 hover:bg-muted/30 transition-colors">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary font-black text-xs shrink-0">
                                                <Layout className="w-4 h-4" />
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-sm font-bold text-foreground truncate">{head.label}</span>
                                                    <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-md border border-emerald-500/20">
                                                        Custom Head
                                                    </span>
                                                </div>
                                                <p className="text-xs text-muted-foreground truncate mt-0.5">
                                                    {head.description || `Column key: ${head.id}`}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteCustomHead(head.id)}
                                                className="p-2 text-muted-foreground hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-all"
                                                title={`Remove "${head.label}" table head`}
                                                aria-label={`Delete ${head.label} table head`}
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Standard System Table Heads */}
                    <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
                        <div className="p-5 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <h3 className="text-sm font-black uppercase tracking-wider text-foreground">Standard System Table Heads ({ALL_BASE_COLUMNS.length})</h3>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                    Core fields built into the CMMS Requests table. These cannot be deleted, but users can toggle their visibility and order via the table columns menu.
                                </p>
                            </div>
                            <div className="text-xs font-bold text-muted-foreground bg-muted/50 px-3 py-1.5 rounded-xl border border-border shrink-0">
                                Total Table Columns: <span className="text-primary font-black">{ALL_BASE_COLUMNS.length + customTableHeads.length}</span>
                            </div>
                        </div>
                        <div className="p-5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                            {[
                                { name: 'Request', desc: 'Title, code, thumbnail', id: 'title' },
                                { name: 'Image', desc: 'Thumbnail preview', id: 'image' },
                                { name: 'Asset', desc: 'Target asset & tag', id: 'asset' },
                                { name: 'Condition', desc: 'Operational state badge', id: 'condition', linkTab: 'fields', linkText: 'Form rules' },
                                { name: 'Stage', desc: 'Workflow lifecycle', id: 'status' },
                                { name: 'Progress', desc: 'Work order execution', id: 'woStatus', linkTab: 'progress', linkText: 'Configure options' },
                                { name: 'Priority', desc: 'Urgency tier', id: 'priority' },
                                { name: 'Assigned To', desc: 'Primary worker', id: 'assignedTo' },
                                { name: 'Raised By', desc: 'Requester contact', id: 'submittedBy' },
                                { name: 'Raised On', desc: 'Submission timestamp', id: 'submittedDate' },
                                { name: 'Category', desc: 'Classification badge', id: 'category' },
                                { name: 'Work Order', desc: 'Converted WO link', id: 'workOrder' },
                                { name: 'Additional Workers', desc: 'Supporting staff', id: 'additionalWorkers' },
                                { name: 'Team', desc: 'Assigned crew', id: 'team' },
                                { name: 'Location', desc: 'Physical site/zone', id: 'location' },
                                { name: 'Tasks', desc: 'Checklist count', id: 'tasks', linkTab: 'tasks', linkText: 'Questions' },
                                { name: 'Department', desc: 'Requesting department name/code', id: 'department', linkTab: 'fields', linkText: 'Form rules' },
                                { name: 'Related Request', desc: 'Reference to prior request', id: 'relatedRequest' },
                                { name: 'Description', desc: 'Detailed issue breakdown notes', id: 'description', linkTab: 'fields', linkText: 'Form rules' }
                            ].map((std, idx) => {
                                const isFrozen = idx < tableFreezeCount;
                                return (
                                    <div key={std.name} className="p-3 bg-muted/40 rounded-xl border border-border/60 flex flex-col justify-between gap-1.5 hover:border-primary/40 transition-colors">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-bold text-foreground truncate">{std.name}</span>
                                            <span className={cn(
                                                "text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded border shrink-0",
                                                isFrozen 
                                                    ? "bg-primary/10 text-primary border-primary/30" 
                                                    : "bg-muted text-muted-foreground border-border"
                                            )}>
                                                {isFrozen ? 'Frozen' : 'Scrollable'}
                                            </span>
                                        </div>
                                        <span className="text-[10px] text-muted-foreground truncate">{std.desc}</span>
                                        {std.linkTab && (
                                            <button
                                                type="button"
                                                onClick={() => setActiveTab(std.linkTab as any)}
                                                className="text-[10px] font-bold text-primary hover:underline text-left mt-0.5 flex items-center gap-1 cursor-pointer"
                                            >
                                                {std.linkText} &rarr;
                                            </button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}

            {/* TAB: PROGRESS OPTIONS (A.5.2) */}
            {activeTab === 'progress' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                            <h2 className="text-lg font-black text-foreground">Work Order & Request Progress Values</h2>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                Tailor the dropdown options technicians select after receiving a work order. Deactivated values stay on older records without appearing in new dropdowns.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                setProgressOptions(prev => [
                                    ...prev,
                                    {
                                        id: `prog-${Date.now().toString(36)}`,
                                        label: '',
                                        description: '',
                                        isActive: true,
                                    }
                                ]);
                            }}
                            className="px-5 py-2.5 bg-primary text-white text-xs font-bold rounded-xl shadow-md hover:bg-primary/90 transition-all flex items-center gap-2 shrink-0"
                        >
                            <Plus className="w-4 h-4" />
                            Add Progress Value
                        </button>
                    </div>

                    <div className="bg-card rounded-3xl border border-border shadow-sm overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-border bg-muted/30">
                                        <th className="py-3.5 px-5 text-xs font-black uppercase tracking-wider text-muted-foreground w-[28%]">Progress Label</th>
                                        <th className="py-3.5 px-5 text-xs font-black uppercase tracking-wider text-muted-foreground w-[52%]">Meaning</th>
                                        <th className="py-3.5 px-5 text-xs font-black uppercase tracking-wider text-muted-foreground text-right w-[20%]">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border/50">
                                    {progressOptions.map((opt, idx) => (
                                        <tr key={opt.id || idx} className={cn("transition-colors", !opt.isActive && "opacity-60 bg-muted/20")}>
                                            <td className="py-3 px-5">
                                                <input
                                                    type="text"
                                                    value={opt.label}
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        setProgressOptions(prev => prev.map((item, i) => i === idx ? { ...item, label: val } : item));
                                                    }}
                                                    placeholder="e.g. Waiting for Calibration"
                                                    className="w-full px-3 py-2 bg-background border border-border rounded-xl text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                                                />
                                            </td>
                                            <td className="py-3 px-5">
                                                <input
                                                    type="text"
                                                    value={opt.description}
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        setProgressOptions(prev => prev.map((item, i) => i === idx ? { ...item, description: val } : item));
                                                    }}
                                                    placeholder="Explain when technicians should choose this progress..."
                                                    className="w-full px-3 py-2 bg-background border border-border rounded-xl text-sm text-foreground/90 focus:outline-none focus:ring-2 focus:ring-primary/20"
                                                />
                                            </td>
                                            <td className="py-3 px-5 text-right">
                                                <button
                                                    type="button"
                                                    data-hover-tooltip={opt.isActive ? 'Click to deactivate' : 'Click to activate'}
                                                    onClick={() => {
                                                        setProgressOptions(prev => prev.map((item, i) => i === idx ? { ...item, isActive: !item.isActive } : item));
                                                    }}
                                                    className={cn(
                                                        "px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer",
                                                        opt.isActive
                                                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                                            : "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200"
                                                    )}
                                                >
                                                    {opt.isActive ? 'Active' : 'Deactivated'}
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 2: CUSTOM QUESTIONS / FORM TASKS */}
            {activeTab === 'tasks' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="text-lg font-black text-foreground">Intake Questionnaire & Tasks</h2>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                Add customized questions that appear on the request creation form. Answers will be attached to the resulting work order.
                            </p>
                        </div>
                        <button
                            onClick={() => {
                                setFormTasks(prev => [
                                    ...prev,
                                    {
                                        id: Math.random().toString(36).substring(2, 9),
                                        label: '',
                                        type: 'text',
                                        isRequired: false
                                    }
                                ]);
                            }}
                            className="px-5 py-2.5 bg-primary text-white text-xs font-bold rounded-xl shadow-md hover:bg-primary/90 transition-all flex items-center gap-2"
                        >
                            <Plus className="w-4 h-4" />
                            Add Question
                        </button>
                    </div>

                    {formTasks.length === 0 ? (
                        <div className="bg-card border-2 border-dashed border-border rounded-3xl p-12 text-center space-y-4">
                            <div className="w-14 h-14 bg-primary/10 text-primary rounded-2xl flex items-center justify-center mx-auto">
                                <CheckSquare className="w-7 h-7" />
                            </div>
                            <div className="space-y-1">
                                <h3 className="text-base font-bold text-foreground">No custom questions added yet</h3>
                                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                                    Capture specific frontline insights (e.g., machine symptoms, error codes, temperature readings) during request intake.
                                </p>
                            </div>
                            <button
                                onClick={() => {
                                    setFormTasks(prev => [
                                        ...prev,
                                        { id: Math.random().toString(36).substring(2, 9), label: '', type: 'text', isRequired: false }
                                    ]);
                                }}
                                className="px-5 py-2 bg-primary/10 text-primary hover:bg-primary/20 text-xs font-bold rounded-xl transition-all"
                            >
                                + Add First Question
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {formTasks.map((task, index) => (
                                <div key={task.id} className="bg-card rounded-2xl border border-border p-6 shadow-sm space-y-4">
                                    <div className="flex items-center justify-between gap-4">
                                        <span className="text-xs font-black uppercase text-primary tracking-wider bg-primary/10 px-2.5 py-1 rounded-md">
                                            Question #{index + 1}
                                        </span>
                                        <button
                                            onClick={() => handleDeleteQuestion(task.id)}
                                            className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl transition-all"
                                            title="Remove Question"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                        <div className="space-y-1.5 md:col-span-2">
                                            <label className="text-xs font-bold text-foreground">Question Label / Prompt</label>
                                            <input
                                                value={task.label}
                                                onChange={(e) => setFormTasks(prev => prev.map(t => t.id === task.id ? { ...t, label: e.target.value } : t))}
                                                placeholder="e.g. Is the equipment actively leaking or smoking?"
                                                className="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-sm font-medium text-foreground focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="text-xs font-bold text-foreground">Input Type</label>
                                            <select
                                                value={task.type}
                                                onChange={(e) => setFormTasks(prev => prev.map(t => t.id === task.id ? { ...t, type: e.target.value } : t))}
                                                className="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-sm font-medium text-foreground focus:ring-2 focus:ring-primary/20 outline-none transition-all cursor-pointer"
                                            >
                                                <option value="text">Text Response</option>
                                                <option value="number">Numeric Input</option>
                                                <option value="checklist">Checklist Item</option>
                                                <option value="choice">Multiple Choice</option>
                                                <option value="task">Operational Task</option>
                                            </select>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between pt-2 border-t border-border/50">
                                        <label className="flex items-center gap-2.5 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={task.isRequired}
                                                onChange={(e) => setFormTasks(prev => prev.map(t => t.id === task.id ? { ...t, isRequired: e.target.checked } : t))}
                                                className="w-4 h-4 rounded border-border text-primary focus:ring-primary"
                                            />
                                            <span className="text-xs font-bold text-foreground">Mandatory (Requester cannot submit without answering)</span>
                                        </label>
                                    </div>
                                </div>
                            ))}

                            {formTasks.length > 0 && (
                                <div className="flex justify-end pt-2">
                                    <button
                                        onClick={handleSaveAll}
                                        disabled={updateSettingsMutation.isPending}
                                        className="px-6 py-2.5 bg-primary text-white text-xs font-bold rounded-xl shadow-md hover:bg-primary/90 transition-all flex items-center gap-2 disabled:opacity-50"
                                    >
                                        <Check className="w-4 h-4" />
                                        {updateSettingsMutation.isPending ? 'Saving...' : 'Save Changes'}
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* TAB 3: PUBLIC REQUEST PORTALS */}
            {activeTab === 'portals' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="space-y-1">
                            <h2 className="text-lg font-black text-foreground">External & Public Request Portals</h2>
                            <p className="text-xs text-muted-foreground">
                                Allow non-licensed guests, machine operators, or tenants to submit requests via dedicated public URLs.
                            </p>
                        </div>

                        <div className="flex items-center gap-3">
                            <div className="relative">
                                <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    value={portalSearchTerm}
                                    onChange={(e) => setPortalSearchTerm(e.target.value)}
                                    placeholder="Search portals..."
                                    className="pl-9 pr-4 py-2 bg-background border border-border rounded-xl text-xs font-medium w-48 focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                                />
                            </div>
                            <button
                                onClick={() => setIsBrandingModalOpen(true)}
                                className="px-4 py-2 bg-card border border-border text-foreground hover:bg-muted text-xs font-bold rounded-xl transition-all shadow-sm flex items-center gap-1.5"
                            >
                                <Sparkles className="w-3.5 h-3.5 text-primary" />
                                Branding
                            </button>
                            <button
                                onClick={() => setIsCreatePortalModalOpen(true)}
                                className="px-5 py-2 bg-primary text-white text-xs font-bold rounded-xl shadow-md hover:bg-primary/90 transition-all flex items-center gap-2"
                            >
                                <Plus className="w-4 h-4" />
                                Create Portal
                            </button>
                        </div>
                    </div>

                    {requestPortals.filter(p => 
                        p.name?.toLowerCase().includes(portalSearchTerm.toLowerCase()) || 
                        p.customUrl?.toLowerCase().includes(portalSearchTerm.toLowerCase())
                    ).length === 0 ? (
                        <div className="bg-card border-2 border-dashed border-border rounded-3xl p-12 text-center space-y-4">
                            <div className="w-14 h-14 bg-primary/10 text-primary rounded-2xl flex items-center justify-center mx-auto">
                                <Globe className="w-7 h-7" />
                            </div>
                            <div className="space-y-1">
                                <h3 className="text-base font-bold text-foreground">No Request Portals Configured</h3>
                                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                                    Create public-facing portals so employees, building tenants, or line operators can report issues without logging in.
                                </p>
                            </div>
                            <button
                                onClick={() => setIsCreatePortalModalOpen(true)}
                                className="px-5 py-2 bg-primary text-white text-xs font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-all"
                            >
                                + Create First Portal
                            </button>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-4">
                            {requestPortals.filter(p => 
                                p.name?.toLowerCase().includes(portalSearchTerm.toLowerCase()) || 
                                p.customUrl?.toLowerCase().includes(portalSearchTerm.toLowerCase())
                            ).map((portal) => (
                                <div key={portal.id} className="bg-card border border-border rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-primary/40 transition-all">
                                    <div className="flex items-center gap-4">
                                        <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                            <Globe className="w-6 h-6" />
                                        </div>
                                        <div className="space-y-1">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <h4 className="text-base font-black text-foreground">{portal.name}</h4>
                                                <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                                                    {portal.type || 'General'} Portal
                                                </span>
                                                {portal.type === 'asset' && portal.assetName && (
                                                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-primary/10 text-primary flex items-center gap-1 border border-primary/20">
                                                        <Box className="w-3 h-3" />
                                                        {portal.assetName}
                                                    </span>
                                                )}
                                                {portal.type === 'location' && portal.locationName && (
                                                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center gap-1 border border-emerald-500/20">
                                                        <MapPin className="w-3 h-3" />
                                                        {portal.locationName}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium">
                                                <span>Custom Slug:</span>
                                                <a
                                                    href={`/portal/${portal.customUrl}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-primary hover:underline font-bold flex items-center gap-1"
                                                >
                                                    /portal/{portal.customUrl}
                                                    <ExternalLink className="w-3 h-3" />
                                                </a>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2 shrink-0">
                                        <button
                                            onClick={() => handleCopyPortalLink(portal.customUrl)}
                                            className="px-3.5 py-2 bg-card border border-border hover:bg-muted text-foreground text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shadow-sm"
                                        >
                                            <Copy className="w-3.5 h-3.5 text-muted-foreground" />
                                            Copy Link
                                        </button>
                                        <button
                                            onClick={() => handleDeletePortal(portal.id)}
                                            className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl transition-all"
                                            title="Delete Portal"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            ))}

                            {formTasks.length > 0 && (
                                <div className="flex justify-end pt-2">
                                    <button
                                        onClick={handleSaveAll}
                                        disabled={updateSettingsMutation.isPending}
                                        className="px-6 py-2.5 bg-primary text-white text-xs font-bold rounded-xl shadow-md hover:bg-primary/90 transition-all flex items-center gap-2 disabled:opacity-50"
                                    >
                                        <Check className="w-4 h-4" />
                                        {updateSettingsMutation.isPending ? 'Saving...' : 'Save Changes'}
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* TAB 4: CATEGORIES */}
            {activeTab === 'categories' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="text-lg font-black text-foreground">Request & Work Order Categories</h2>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                Classify maintenance requests into categories to streamline triage and reporting.
                            </p>
                        </div>
                        <button
                            onClick={() => {
                                setEditingCategory(null);
                                setIsAddCategoryModalOpen(true);
                            }}
                            className="px-5 py-2.5 bg-primary text-white text-xs font-bold rounded-xl shadow-md hover:bg-primary/90 transition-all flex items-center gap-2"
                        >
                            <Plus className="w-4 h-4" />
                            Add Category
                        </button>
                    </div>

                    <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-border bg-muted/40">
                                    <th className="py-4 px-6 text-xs font-black text-muted-foreground uppercase tracking-wider">
                                        Category Name
                                    </th>
                                    <th className="py-4 px-6 text-xs font-black text-muted-foreground uppercase tracking-wider text-right">
                                        Actions
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                <tr className="hover:bg-muted/20 transition-colors">
                                    <td className="py-4 px-6 font-bold text-sm text-foreground">
                                        None / Uncategorized <span className="text-xs text-muted-foreground font-normal ml-2">(Default)</span>
                                    </td>
                                    <td className="py-4 px-6 text-right">
                                        <span className="text-xs text-muted-foreground italic">System Built-in</span>
                                    </td>
                                </tr>
                                {(woCategories || []).map((cat: any) => (
                                    <tr key={cat.id} className="hover:bg-muted/20 transition-colors group">
                                        <td className="py-4 px-6 font-bold text-sm text-foreground">
                                            {cat.name}
                                        </td>
                                        <td className="py-4 px-6 text-right">
                                            <div className="flex items-center justify-end gap-2">
                                                <button
                                                    onClick={() => {
                                                        setEditingCategory(cat);
                                                        setIsAddCategoryModalOpen(true);
                                                    }}
                                                    className="px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary/10 rounded-lg transition-all"
                                                >
                                                    Edit
                                                </button>
                                                <button
                                                    onClick={() => {
                                                        if (window.confirm(`Delete category "${cat.name}"?`)) {
                                                            deleteCategory.mutate(cat.id);
                                                        }
                                                    }}
                                                    className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-all"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* TAB 5: AUTOMATION WORKFLOWS */}
            {activeTab === 'automation' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    {/* Auto-Close Resolved Requests Policy Card */}
                    <div className="bg-card border border-border rounded-2xl p-5 shadow-sm space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                    <Clock className="w-4 h-4 text-emerald-600" />
                                    <h3 className="text-sm font-bold text-foreground">Auto-close Resolved Requests</h3>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    If the requester does not respond after a request is marked Resolved, the system automatically marks it as <span className="font-semibold text-foreground">Closed (Auto-closed)</span> so jobs do not stay open indefinitely.
                                </p>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0">
                                <label className="text-xs font-bold text-muted-foreground whitespace-nowrap">
                                    Close after:
                                </label>
                                <input
                                    type="number"
                                    min={1}
                                    max={365}
                                    value={autoCloseDays}
                                    onChange={(e) => setAutoCloseDays(Math.max(1, Math.min(365, parseInt(e.target.value, 10) || 7)))}
                                    className="w-16 px-2.5 py-1.5 bg-background border border-border rounded-xl text-xs font-bold text-center focus:outline-none focus:border-primary"
                                />
                                <span className="text-xs font-bold text-foreground">days</span>
                                <button
                                    type="button"
                                    onClick={() => updateSettingsMutation.mutate({ autoCloseDays })}
                                    disabled={updateSettingsMutation.isPending}
                                    className="px-4 py-1.5 bg-primary text-white text-xs font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-all disabled:opacity-50 cursor-pointer"
                                >
                                    {updateSettingsMutation.isPending ? 'Saving...' : 'Save'}
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="text-lg font-black text-foreground">Triage & Routing Automations</h2>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                Set up automated routing rules (e.g. auto-assigning plumbing requests to Team Mechanical).
                            </p>
                        </div>
                        <button
                            onClick={() => setIsCreateWorkflowModalOpen(true)}
                            className="px-5 py-2.5 bg-primary text-white text-xs font-bold rounded-xl shadow-md hover:bg-primary/90 transition-all flex items-center gap-2"
                        >
                            <Plus className="w-4 h-4" />
                            Create Rule
                        </button>
                    </div>

                    {workflows.length === 0 ? (
                        <div className="bg-card border-2 border-dashed border-border rounded-3xl p-12 text-center space-y-4">
                            <div className="w-14 h-14 bg-primary/10 text-primary rounded-2xl flex items-center justify-center mx-auto">
                                <Zap className="w-7 h-7" />
                            </div>
                            <div className="space-y-1">
                                <h3 className="text-base font-bold text-foreground">No Automated Rules Configured</h3>
                                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                                    Automate routine dispatch tasks by automatically assigning priority, teams, or technicians based on incoming request properties.
                                </p>
                            </div>
                            <button
                                onClick={() => setIsCreateWorkflowModalOpen(true)}
                                className="px-5 py-2 bg-primary text-white text-xs font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-all"
                            >
                                + Create First Rule
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {workflows.map((rule: any) => (
                                <div key={rule.id} className="bg-card border border-border rounded-2xl p-5 flex items-center justify-between shadow-sm hover:border-primary/30 transition-all">
                                    <div className="flex items-center gap-4">
                                        <div className={cn(
                                            "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
                                            rule.isActive ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                                        )}>
                                            <Zap className="w-5 h-5" />
                                        </div>
                                        <div className="space-y-0.5">
                                            <h4 className="text-sm font-bold text-foreground">{rule.name}</h4>
                                            <p className="text-xs text-muted-foreground font-medium">Trigger: {rule.trigger || 'On Request Created'}</p>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-4">
                                        <button
                                            onClick={() => updateWorkflow.mutate({ id: rule.id, isActive: !rule.isActive })}
                                            className={cn(
                                                "w-12 h-6 rounded-full relative transition-all duration-300",
                                                rule.isActive ? "bg-primary" : "bg-muted"
                                            )}
                                        >
                                            <div className={cn(
                                                "absolute top-1 w-4 h-4 bg-white rounded-full transition-all duration-300 shadow-sm",
                                                rule.isActive ? "left-7" : "left-1"
                                            )} />
                                        </button>
                                        <button
                                            onClick={() => deleteWorkflow.mutate(rule.id)}
                                            className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl transition-all"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            ))}

                            {formTasks.length > 0 && (
                                <div className="flex justify-end pt-2">
                                    <button
                                        onClick={handleSaveAll}
                                        disabled={updateSettingsMutation.isPending}
                                        className="px-6 py-2.5 bg-primary text-white text-xs font-bold rounded-xl shadow-md hover:bg-primary/90 transition-all flex items-center gap-2 disabled:opacity-50"
                                    >
                                        <Check className="w-4 h-4" />
                                        {updateSettingsMutation.isPending ? 'Saving...' : 'Save Changes'}
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* CREATE PORTAL MODAL */}
            <AnimatePresence>
                {isCreatePortalModalOpen && (
                    <div className="fixed inset-0 z-[220] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
                            onClick={() => setIsCreatePortalModalOpen(false)}
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            className="relative w-full max-w-xl bg-card rounded-3xl shadow-2xl border border-border overflow-hidden z-10 flex flex-col"
                        >
                            <div className="p-6 border-b border-border flex items-center justify-between">
                                <h3 className="text-lg font-black text-foreground">Create New Request Portal</h3>
                                <button onClick={() => setIsCreatePortalModalOpen(false)} className="p-1.5 hover:bg-muted rounded-full transition-colors">
                                    <X className="w-5 h-5 text-muted-foreground" />
                                </button>
                            </div>

                            <div className="p-6 space-y-5">
                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-foreground">Portal Name</label>
                                    <input
                                        value={portalFormData.name}
                                        onChange={(e) => setPortalFormData({ ...portalFormData, name: e.target.value })}
                                        placeholder="e.g. Building B Tenant Portal"
                                        className="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-sm font-medium text-foreground focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-foreground">Custom URL Slug</label>
                                    <div className="flex items-center rounded-xl border border-border bg-background overflow-hidden focus-within:ring-2 focus-within:ring-primary/20">
                                        <span className="px-3 text-xs text-muted-foreground font-medium bg-muted/50 py-2.5 border-r border-border shrink-0">
                                            /portal/
                                        </span>
                                        <input
                                            value={portalFormData.customUrl}
                                            onChange={(e) => setPortalFormData({ ...portalFormData, customUrl: e.target.value })}
                                            placeholder="building-b"
                                            className="w-full bg-transparent px-3 py-2.5 text-sm font-medium text-foreground outline-none"
                                        />
                                    </div>
                                </div>

                                 <div className="space-y-2">
                                    <label className="text-xs font-bold text-foreground">Portal Scope</label>
                                    <div className="grid grid-cols-3 gap-3">
                                        {[
                                            { id: 'general', label: 'General', icon: Globe },
                                            { id: 'location', label: 'Location', icon: MapPin },
                                            { id: 'asset', label: 'Asset', icon: Box }
                                        ].map((item) => (
                                            <button
                                                key={item.id}
                                                type="button"
                                                onClick={() => {
                                                    setPortalFormData({ 
                                                        ...portalFormData, 
                                                        type: item.id,
                                                        assetId: item.id === 'asset' ? portalFormData.assetId : '',
                                                        assetName: item.id === 'asset' ? portalFormData.assetName : '',
                                                        locationId: item.id === 'location' ? portalFormData.locationId : '',
                                                        locationName: item.id === 'location' ? portalFormData.locationName : '',
                                                    });
                                                }}
                                                className={cn(
                                                    "p-3 rounded-xl border text-center transition-all flex flex-col items-center gap-1.5",
                                                    portalFormData.type === item.id
                                                        ? "border-primary bg-primary/10 text-primary font-bold shadow-sm"
                                                        : "border-border text-muted-foreground hover:bg-muted"
                                                )}
                                            >
                                                <item.icon className="w-4 h-4" />
                                                <span className="text-xs">{item.label}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* CONDITIONAL SCOPE SELECTORS */}
                                {portalFormData.type === 'location' && (
                                    <div className="space-y-2 animate-in fade-in duration-200 bg-muted/40 p-4 rounded-2xl border border-border">
                                        <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                                            <MapPin className="w-3.5 h-3.5 text-primary" />
                                            Target Facility / Location <span className="text-rose-500">*</span>
                                        </label>
                                        <select
                                            value={portalFormData.locationId}
                                            onChange={(e) => {
                                                const loc = (locations || []).find((l: any) => l.id === e.target.value);
                                                setPortalFormData({
                                                    ...portalFormData,
                                                    locationId: e.target.value,
                                                    locationName: loc?.name || '',
                                                    name: portalFormData.name || (loc ? `${loc.name} Maintenance Portal` : portalFormData.name),
                                                    customUrl: portalFormData.customUrl || (loc ? loc.name.toLowerCase().replace(/[^a-z0-9]/g, '-') : portalFormData.customUrl)
                                                });
                                            }}
                                            className="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-sm font-medium text-foreground focus:ring-2 focus:ring-primary/20 outline-none transition-all cursor-pointer"
                                        >
                                            <option value="">-- Choose a Location / Building --</option>
                                            {(locations || []).map((loc: any) => (
                                                <option key={loc.id} value={loc.id}>{loc.name}</option>
                                            ))}
                                        </select>
                                        <p className="text-[11px] text-muted-foreground">Any requests reported through this portal will automatically be assigned to this location.</p>
                                    </div>
                                )}

                                {portalFormData.type === 'asset' && (
                                    <div className="space-y-2 animate-in fade-in duration-200 bg-muted/40 p-4 rounded-2xl border border-border">
                                        <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                                            <Box className="w-3.5 h-3.5 text-primary" />
                                            Target Machine / Asset <span className="text-rose-500">*</span>
                                        </label>
                                        <select
                                            value={portalFormData.assetId}
                                            onChange={(e) => {
                                                const ast = (assets || []).find((a: any) => a.id === e.target.value);
                                                setPortalFormData({
                                                    ...portalFormData,
                                                    assetId: e.target.value,
                                                    assetName: ast?.name || '',
                                                    name: portalFormData.name || (ast ? `${ast.name} Breakdown Portal` : portalFormData.name),
                                                    customUrl: portalFormData.customUrl || (ast ? ast.name.toLowerCase().replace(/[^a-z0-9]/g, '-') : portalFormData.customUrl)
                                                });
                                            }}
                                            className="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-sm font-medium text-foreground focus:ring-2 focus:ring-primary/20 outline-none transition-all cursor-pointer"
                                        >
                                            <option value="">-- Choose a Machine / Equipment --</option>
                                            {(assets || []).map((ast: any) => (
                                                <option key={ast.id} value={ast.id}>
                                                    {ast.name} {ast.model ? `(${ast.model})` : ''} {ast.serialNumber ? `• SN: ${ast.serialNumber}` : ''}
                                                </option>
                                            ))}
                                        </select>
                                        <p className="text-[11px] text-muted-foreground">Requests submitted through this portal will automatically be attached to this equipment.</p>
                                    </div>
                                )}
                            </div>

                            <div className="p-6 border-t border-border bg-muted/20 flex items-center justify-end gap-3">
                                <button
                                    onClick={() => setIsCreatePortalModalOpen(false)}
                                    className="px-5 py-2.5 text-xs font-bold text-muted-foreground hover:text-foreground transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleCreatePortal}
                                    className="px-6 py-2.5 bg-primary text-white text-xs font-black rounded-xl shadow-md hover:bg-primary/90 transition-all"
                                >
                                    Create Portal
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* BRANDING MODAL */}
            <AnimatePresence>
                {isBrandingModalOpen && (
                    <div className="fixed inset-0 z-[220] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
                            onClick={() => setIsBrandingModalOpen(false)}
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            className="relative w-full max-w-lg bg-card rounded-3xl shadow-2xl border border-border overflow-hidden z-10 flex flex-col"
                        >
                            <div className="p-6 border-b border-border flex items-center justify-between">
                                <h3 className="text-lg font-black text-foreground">Portal Branding</h3>
                                <button onClick={() => setIsBrandingModalOpen(false)} className="p-1.5 hover:bg-muted rounded-full transition-colors">
                                    <X className="w-5 h-5 text-muted-foreground" />
                                </button>
                            </div>

                            <div className="p-6 space-y-6 text-center">
                                <div className="space-y-1">
                                    <h4 className="text-base font-bold text-foreground">Custom Logo & Accent</h4>
                                    <p className="text-xs text-muted-foreground">Upload your organization logo to display on public request portals.</p>
                                </div>

                                <div className="border-2 border-dashed border-border rounded-2xl p-8 hover:border-primary/50 transition-all cursor-pointer group bg-muted/10">
                                    <UploadCloud className="w-8 h-8 text-muted-foreground group-hover:text-primary mx-auto transition-colors" />
                                    <p className="text-xs font-bold text-foreground mt-2">Click to upload company logo</p>
                                    <p className="text-[11px] text-muted-foreground mt-0.5">PNG, JPG, or SVG up to 2MB</p>
                                </div>

                                <div className="p-3 bg-muted/40 rounded-xl flex items-center justify-between text-xs font-medium">
                                    <span className="text-muted-foreground">Current Organization:</span>
                                    <span className="font-bold text-foreground">{companyName}</span>
                                </div>
                            </div>

                            <div className="p-6 border-t border-border bg-muted/20 flex items-center justify-end">
                                <button
                                    onClick={() => {
                                        toast.success('Branding preferences updated');
                                        setIsBrandingModalOpen(false);
                                    }}
                                    className="px-6 py-2.5 bg-primary text-white text-xs font-black rounded-xl shadow-md hover:bg-primary/90 transition-all"
                                >
                                    Close & Save
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* ADD / EDIT CATEGORY MODAL */}
            <AddCategoryModal
                isOpen={isAddCategoryModalOpen}
                onClose={() => setIsAddCategoryModalOpen(false)}
                onCreate={(data) => {
                    if (editingCategory) {
                        updateCategory.mutate({ id: editingCategory.id, data });
                    } else {
                        createCategory.mutate({ ...data, type: 'WORK_ORDER' });
                    }
                    setIsAddCategoryModalOpen(false);
                    setEditingCategory(null);
                }}
                categories={woCategories}
                editingCategory={editingCategory}
            />

            {/* CREATE WORKFLOW MODAL */}
            <CreateWorkflowModal
                isOpen={isCreateWorkflowModalOpen}
                onClose={() => setIsCreateWorkflowModalOpen(false)}
            />
        </div>
    );
};
