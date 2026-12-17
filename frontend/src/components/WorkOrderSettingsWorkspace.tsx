import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../lib/utils';
import { useAssetSettings } from '../hooks/useAssetSettings';
import { useWorkOrderSettings } from '../hooks/useWorkOrderSettings';
import type { Category, CustomStatus } from '../hooks/useWorkOrderSettings';
import {
    useSpecialTools,
    parseSpecialToolsFile,
    TOOL_STATUS_META,
    type SpecialToolStatus
} from '../hooks/useSpecialTools';
import { useFailureCodes } from '../hooks/useFailureCodes';
import type { FailureCode } from '../hooks/useFailureCodes';
import { CreateAssetFieldModal } from './CreateAssetFieldModal';
import { CreateCustomStatusModal } from './CreateCustomStatusModal';
import { AddCategoryModal } from './AddCategoryModal';
import { AddTimerModal } from './AddTimerModal';
import { toast } from 'react-hot-toast';
import {
    BASE_WORK_ORDER_COLUMNS,
    DEFAULT_FILTER_COLUMNS_FALLBACK,
    DEFAULT_VISIBLE_COLUMNS_FALLBACK
} from '../pages/WorkOrders';
import {
    ChevronDown, AlignLeft,
    Trash2, Plus, AlertCircle, MoreHorizontal,
    Type, List, Calendar, Hash, IndianRupee,
    Layout, Pin, RotateCcw, MoveHorizontal, Check, SlidersHorizontal,
    ArrowUp, ArrowDown, Sparkles, Box, Activity, Flag, MapPin, Users,
    Tag, CalendarClock, Clock, CheckCircle2, ShieldCheck, Eye, EyeOff, X, Search, Lock, Wrench, Upload
} from 'lucide-react';

type TabId = 'General' | 'Configuration' | 'Table & Filters' | 'Statuses' | 'Categories' | 'Color' | 'Timers' | 'Custom Fields' | 'Failure Codes' | 'Special Tools';

export const WorkOrderSettingsWorkspace: React.FC = () => {
    const [activeTab, setActiveTab] = useState<TabId>('General');
    const {
        settings, updateSetting,
        categories, createCategory, updateCategory, deleteCategory,
        statuses, createStatus, deleteStatus,
        timers, createTimer, deleteTimer, updateTimer, provisionDefaultTimers
    } = useWorkOrderSettings();
    const { fields, deleteField } = useAssetSettings('WORK_ORDER');
    const { failureCodes, createFailureCode, updateFailureCode, deleteFailureCode } = useFailureCodes();
    const { tools: specialTools, saveCatalog: saveSpecialToolsCatalog, upsertTools: upsertSpecialTools } = useSpecialTools();

    // Special Tools Catalog local state
    const [toolSearch, setToolSearch] = useState('');
    const [newToolName, setNewToolName] = useState('');
    const [newToolCode, setNewToolCode] = useState('');
    const [newToolCategory, setNewToolCategory] = useState('');
    const [newToolStatus, setNewToolStatus] = useState<SpecialToolStatus>('AVAILABLE');
    const [newToolCalDate, setNewToolCalDate] = useState('');
    const toolFileInputRef = React.useRef<HTMLInputElement>(null);

    // UI Local State
    const [isCreateFieldModalOpen, setIsCreateFieldModalOpen] = useState(false);
    const [isCreateStatusModalOpen, setIsCreateStatusModalOpen] = useState(false);
    const [isAddCategoryModalOpen, setIsAddCategoryModalOpen] = useState(false);
    const [isAddTimerModalOpen, setIsAddTimerModalOpen] = useState(false);
    const [selectedFieldType, setSelectedFieldType] = useState('Single Line Text');
    const [showCreateDropdown, setShowCreateDropdown] = useState(false);
    const [openMenuId, setOpenMenuId] = useState<string | null>(null);
    const [editingCategory, setEditingCategory] = useState<Category | null>(null);
    const [editingTimer, setEditingTimer] = useState<any | null>(null);

    // Table & Filters Defaults Governance State
    const [freezeCount, setFreezeCount] = useState<number>(3);
    const [filterCols, setFilterCols] = useState<string[]>(DEFAULT_FILTER_COLUMNS_FALLBACK);
    const [visibleTableCols, setVisibleTableCols] = useState<Record<string, boolean>>(DEFAULT_VISIBLE_COLUMNS_FALLBACK);
    const [colOrder, setColOrder] = useState<Array<{ id: string; label: string; locked?: boolean; description?: string }>>(BASE_WORK_ORDER_COLUMNS);
    const [filterColSearch, setFilterColSearch] = useState('');
    const [isSavingDefaults, setIsSavingDefaults] = useState(false);

    // Organization Default LOTO Checklist State
    const [orgLotoChecklist, setOrgLotoChecklist] = useState<Array<{ id: string; title: string; description?: string }>>([
        { id: 'default-1', title: 'Physical Lock-Out', description: 'Disconnect main power breaker/valve and attach personal LOTO lock.' },
        { id: 'default-2', title: 'Safety Tagging', description: 'Attach signed Danger / Do Not Operate tag with technician ID.' },
        { id: 'default-3', title: 'Zero Energy Verification', description: 'Bleed residual pneumatic, hydraulic, or thermal energy and verify zero.' },
    ]);
    const [newOrgLotoTitle, setNewOrgLotoTitle] = useState('');
    const [newOrgLotoDesc, setNewOrgLotoDesc] = useState('');

    useEffect(() => {
        if (!settings.data) return;
        try {
            const rawFreeze = settings.data.find((s: any) => s.key === 'wo.default_table_freeze_count')?.value;
            if (rawFreeze !== undefined && rawFreeze !== null && rawFreeze !== '') {
                const parsed = parseInt(rawFreeze, 10);
                if (!isNaN(parsed) && parsed >= 0) setFreezeCount(Math.min(10, parsed));
            }
            const rawFilters = settings.data.find((s: any) => s.key === 'wo.default_filter_columns')?.value;
            if (rawFilters) {
                const parsed = JSON.parse(rawFilters);
                if (Array.isArray(parsed) && parsed.length > 0) setFilterCols(parsed);
            }
            const rawVisible = settings.data.find((s: any) => s.key === 'wo.default_visible_columns')?.value;
            if (rawVisible) {
                const parsed = JSON.parse(rawVisible);
                if (typeof parsed === 'object' && parsed !== null) setVisibleTableCols(parsed);
            }
            const rawOrder = settings.data.find((s: any) => s.key === 'wo.default_column_order')?.value;
            if (rawOrder) {
                const parsed = JSON.parse(rawOrder);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    const map = new Map(BASE_WORK_ORDER_COLUMNS.map(c => [c.id, c]));
                    const ordered: typeof BASE_WORK_ORDER_COLUMNS = [];
                    for (const id of parsed) {
                        if (map.has(id)) {
                            ordered.push(map.get(id)!);
                            map.delete(id);
                        }
                    }
                    for (const rem of map.values()) {
                        ordered.push(rem);
                    }
                    setColOrder(ordered);
                }
            }
            const rawLotoChecklist = settings.data.find((s: any) => s.key === 'wo.lotoChecklist')?.value;
            if (rawLotoChecklist) {
                const parsed = JSON.parse(rawLotoChecklist);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    setOrgLotoChecklist(parsed);
                }
            }
        } catch { }
    }, [settings.data]);

    const handleSaveDefaults = async () => {
        setIsSavingDefaults(true);
        try {
            await Promise.all([
                updateSetting.mutateAsync({ key: 'wo.default_table_freeze_count', value: String(freezeCount) }),
                updateSetting.mutateAsync({ key: 'wo.default_filter_columns', value: JSON.stringify(filterCols) }),
                updateSetting.mutateAsync({ key: 'wo.default_visible_columns', value: JSON.stringify(visibleTableCols) }),
                updateSetting.mutateAsync({ key: 'wo.default_column_order', value: JSON.stringify(colOrder.map(c => c.id)) }),
            ]);
            try {
                localStorage.setItem('work_orders_default_table_freeze_count', String(freezeCount));
                localStorage.setItem('work_orders_default_filter_columns', JSON.stringify(filterCols));
                localStorage.setItem('work_orders_default_visible_columns', JSON.stringify(visibleTableCols));
                localStorage.setItem('work_orders_default_column_order', JSON.stringify(colOrder.map(c => c.id)));
                localStorage.setItem('work_orders_table_freeze_count', String(freezeCount));
                localStorage.setItem('work_orders_visible_filter_columns', JSON.stringify(filterCols));
                localStorage.setItem('work_orders_visible_columns', JSON.stringify(visibleTableCols));
                localStorage.setItem('work_orders_column_order', JSON.stringify(colOrder.map(c => c.id)));
            } catch { }
            toast.success('Work order table and filter defaults saved successfully!');
        } catch {
            toast.error('Failed to save default settings');
        } finally {
            setIsSavingDefaults(false);
        }
    };

    const handleToggleFilterCol = (colId: string) => {
        setFilterCols(prev => prev.includes(colId) ? prev.filter(id => id !== colId) : [...prev, colId]);
    };

    const handleToggleVisibleCol = (colId: string) => {
        setVisibleTableCols(prev => ({
            ...prev,
            [colId]: !prev[colId]
        }));
    };

    const handleMoveCol = (colId: string, direction: 'up' | 'down') => {
        setColOrder(prev => {
            const idx = prev.findIndex(c => c.id === colId);
            if (idx === -1) return prev;
            if (direction === 'up' && idx <= 1) return prev;
            if (direction === 'down' && idx >= prev.length - 1) return prev;
            const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
            const next = [...prev];
            const [item] = next.splice(idx, 1);
            next.splice(targetIdx, 0, item);
            return next;
        });
    };

    const handleResetAllToSystemDefaults = () => {
        setFreezeCount(3);
        setFilterCols(DEFAULT_FILTER_COLUMNS_FALLBACK);
        setVisibleTableCols(DEFAULT_VISIBLE_COLUMNS_FALLBACK);
        setColOrder(BASE_WORK_ORDER_COLUMNS);
        toast.success('Reset to system defaults. Click "Save Defaults" to persist.');
    };

    const getColIcon = (id: string) => {
        switch (id) {
            case 'asset': return <Box className="w-3.5 h-3.5 text-sky-500 shrink-0" />;
            case 'progress': return <Activity className="w-3.5 h-3.5 text-amber-500 shrink-0" />;
            case 'priority': return <Flag className="w-3.5 h-3.5 text-rose-500 shrink-0" />;
            case 'location': return <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0" />;
            case 'assignedTo': return <Users className="w-3.5 h-3.5 text-indigo-500 shrink-0" />;
            case 'type': return <Tag className="w-3.5 h-3.5 text-cyan-500 shrink-0" />;
            case 'dueDate': return <CalendarClock className="w-3.5 h-3.5 text-purple-500 shrink-0" />;
            case 'team': return <Users className="w-3.5 h-3.5 text-teal-500 shrink-0" />;
            case 'category': return <Tag className="w-3.5 h-3.5 text-orange-500 shrink-0" />;
            case 'workDone': return <Clock className="w-3.5 h-3.5 text-blue-500 shrink-0" />;
            case 'estimatedHours': return <Clock className="w-3.5 h-3.5 text-violet-500 shrink-0" />;
            case 'createdAt':
            case 'updatedAt':
            case 'completedAt': return <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
            default: return <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
        }
    };

    const [newCategoryName, setNewCategoryName] = useState('');
    const [newCategoryColor, setNewCategoryColor] = useState('hsl(var(--primary-raw))');
    const [editingCatId, setEditingCatId] = useState<string | null>(null);
    const [editingCatName, setEditingCatName] = useState('');
    const [editingCatColor, setEditingCatColor] = useState('hsl(var(--primary-raw))');

    const [newFailureCode, setNewFailureCode] = useState('');
    const [newFailureName, setNewFailureName] = useState('');
    const [newFailureDescription, setNewFailureDescription] = useState('');
    const [editingFailureId, setEditingFailureId] = useState<string | null>(null);
    const [editingFailureCode, setEditingFailureCode] = useState('');
    const [editingFailureName, setEditingFailureName] = useState('');
    const [editingFailureDescription, setEditingFailureDescription] = useState('');

    const getVal = (key: string) => (settings.data || []).find((s: any) => s.key === `wo.${key}`)?.value === 'true';

    const renderToggle = (key: string, label: string, description: string) => {
        const enabled = getVal(key);
        return (
            <div className="flex items-start gap-8">
                <button
                    onClick={() => updateSetting.mutate({
                        key: `wo.${key}`,
                        value: (!enabled).toString()
                    })}
                    className={cn(
                        "w-14 h-7 rounded-full transition-all flex items-center px-1 shrink-0 mt-1",
                        enabled ? "bg-primary" : "bg-slate-200"
                    )}
                >
                    <motion.div
                        animate={{ x: enabled ? 28 : 0 }}
                        transition={{ type: "spring", stiffness: 500, damping: 30 }}
                        className="w-5 h-5 bg-card rounded-full shadow-lg shadow-black/5"
                    />
                </button>
                <div className="space-y-2">
                    <h3 className="text-[15px] font-bold text-foreground/90">{label}</h3>
                    <p className="text-[14px] text-slate-400 font-medium leading-relaxed max-w-[600px]">
                        {description}
                    </p>
                </div>
            </div>
        );
    };

    const renderFieldConfig = (key: string, label: string) => {
        const fullKey = `wo.conf.${key}`;
        const value = (settings.data || []).find((s: any) => s.key === fullKey)?.value || 'Optional';

        return (
            <div className="space-y-3">
                <label className="text-[14px] font-bold text-slate-600 ml-1">{label}</label>
                <div className="relative group">
                    <select
                        value={value}
                        onChange={(e) => updateSetting.mutate({ key: fullKey, value: e.target.value })}
                        className="w-full bg-muted/50 border border-slate-200/60 rounded-xl px-6 py-3.5 text-[14px] font-bold text-foreground/90 transition-all appearance-none cursor-pointer pr-12 focus:bg-card focus:ring-2 focus:ring-primary/20 focus:border-primary/80 outline-none shadow-sm"
                    >
                        <option value="Optional">Optional</option>
                        <option value="Required">Required</option>
                        <option value="Hidden">Hidden</option>
                    </select>
                    <ChevronDown className="absolute right-5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none group-hover:text-slate-600 transition-colors" />
                </div>
            </div>
        );
    };

    return (
        <div className="space-y-12 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Top Navigation */}
            <div className="border-b border-gray-100">
                <div className="flex items-center gap-8 overflow-x-auto no-scrollbar">
                    {['General', 'Configuration', 'Table & Filters', 'Statuses', 'Categories', 'Color', 'Timers', 'Custom Fields', 'Failure Codes', 'Special Tools'].map((tab) => (
                        <button
                            key={tab}
                            onClick={() => setActiveTab(tab as TabId)}
                            className={cn(
                                "pb-4 text-[14px] font-bold transition-all relative whitespace-nowrap",
                                activeTab === tab ? "text-primary" : "text-gray-400 hover:text-gray-600"
                            )}
                        >
                            {tab}
                            {activeTab === tab && (
                                <motion.div
                                    layoutId="tab-indicator"
                                    className="absolute bottom-0 left-0 right-0 h-[2px] bg-primary"
                                />
                            )}
                        </button>
                    ))}
                </div>
            </div>

            {/* Tab Content */}
            {activeTab === 'General' ? (
                <div className="divide-y divide-gray-100">
                    <div className="flex flex-col lg:flex-row gap-8 lg:gap-20 py-12 border-b border-gray-100">
                        <div className="w-full lg:w-[180px] shrink-0 space-y-4">
                            <h2 className="text-[14px] font-bold text-slate-800 uppercase tracking-widest opacity-50">Overall</h2>
                        </div>
                        <div className="flex-1 space-y-10">
                            <div className="bg-card border border-gray-100 rounded-lg p-10 space-y-10">
                                {renderToggle('autoUpdateTimer', 'Automatically update timer based on WO status changes', "Timer will automatically start once a WO is moved into the 'in progress' status, and will end once the status reaches 'complete'.")}

                                <div className="h-[1px] bg-muted/50 w-full" />

                                {renderToggle(
                                    'disableDirectJobCardCreation',
                                    'Enforce Origin Traceability (Disable Direct + Job Card)',
                                    'When enabled, all Job Cards must originate from an allocated Maintenance Request (Breakdown) or a scheduled PM Plan. The manual "+ Job Card" button is hidden on Job Cards to maintain strict compliance.'
                                )}

                                <div className="h-[1px] bg-muted/50 w-full" />
                                <div className="space-y-4 max-w-[300px]">
                                    <label className="text-[13px] font-bold text-foreground/90 ml-1">Starting Work Order Number</label>
                                    <input
                                        type="number"
                                        value={(settings.data || []).find(s => s.key === 'wo.startNumber')?.value || 1}
                                        onChange={(e) => updateSetting.mutate({ key: 'wo.startNumber', value: e.target.value })}
                                        className="w-full px-5 py-2.5 bg-card border border-border rounded-lg text-[15px] font-bold text-foreground/90 outline-none focus:border-primary transition-all"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-col lg:flex-row gap-8 lg:gap-20 py-12 border-b border-gray-100">
                        <div className="w-full lg:w-[180px] shrink-0 space-y-4">
                            <h2 className="text-[14px] font-bold text-slate-800 uppercase tracking-widest opacity-50 flex items-center gap-2">
                                <Lock className="w-3.5 h-3.5" />
                                LOTO Safety
                            </h2>
                        </div>
                        <div className="flex-1 space-y-8">
                            <div className="bg-card border border-gray-100 rounded-lg p-10 space-y-8">
                                {renderToggle(
                                    'requireLoto',
                                    'Enforce LOTO Safety Checklist Organization-Wide',
                                    'When enabled, all Work Orders require Lock-Out Tag-Out checklist completion before technicians can change status or start work, even if not set on the individual machine.'
                                )}

                                <div className="h-[1px] bg-muted/50 w-full" />

                                <div className="space-y-4">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <div>
                                            <h3 className="text-[15px] font-bold text-foreground/90">Organization Default LOTO Checklist</h3>
                                            <p className="text-[13px] text-slate-400 font-medium">
                                                Used automatically when LOTO is required on a Work Order whose machine does not have its own uploaded LOTO checklist.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                updateSetting.mutate(
                                                    { key: 'wo.lotoChecklist', value: JSON.stringify(orgLotoChecklist) },
                                                    { onSuccess: () => toast.success('Organization LOTO checklist saved') }
                                                );
                                            }}
                                            className="px-4 py-2 rounded-xl bg-rose-600 text-white text-[12px] font-bold hover:bg-rose-700 transition-colors cursor-pointer shrink-0"
                                        >
                                            Save LOTO Checklist
                                        </button>
                                    </div>

                                    <div className="space-y-2">
                                        {orgLotoChecklist.map((step, idx) => (
                                            <div key={step.id} className="flex items-start justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                                                <div className="flex items-start gap-3">
                                                    <span className="w-6 h-6 rounded-full bg-rose-100 text-rose-700 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                                                        {idx + 1}
                                                    </span>
                                                    <div>
                                                        <p className="text-[13px] font-bold text-slate-800">{step.title}</p>
                                                        {step.description && <p className="text-[12px] text-slate-500">{step.description}</p>}
                                                    </div>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const next = orgLotoChecklist.filter(s => s.id !== step.id);
                                                        setOrgLotoChecklist(next);
                                                    }}
                                                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                                                    title="Remove step"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2">
                                        <input
                                            type="text"
                                            value={newOrgLotoTitle}
                                            onChange={(e) => setNewOrgLotoTitle(e.target.value)}
                                            placeholder="New LOTO step title"
                                            className="sm:col-span-5 px-3 py-2 text-[13px] bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-rose-400"
                                        />
                                        <input
                                            type="text"
                                            value={newOrgLotoDesc}
                                            onChange={(e) => setNewOrgLotoDesc(e.target.value)}
                                            placeholder="Verification instructions (optional)"
                                            className="sm:col-span-5 px-3 py-2 text-[13px] bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-rose-400"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (!newOrgLotoTitle.trim()) return;
                                                setOrgLotoChecklist(prev => [
                                                    ...prev,
                                                    {
                                                        id: `org-loto-${Date.now()}`,
                                                        title: newOrgLotoTitle.trim(),
                                                        description: newOrgLotoDesc.trim() || undefined,
                                                    },
                                                ]);
                                                setNewOrgLotoTitle('');
                                                setNewOrgLotoDesc('');
                                            }}
                                            disabled={!newOrgLotoTitle.trim()}
                                            className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-slate-900 text-white text-[12px] font-bold hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                                        >
                                            <Plus className="w-4 h-4" />
                                            Add Step
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            ) : activeTab === 'Configuration' ? (
                <div className="flex flex-col space-y-4">
                    <div className="flex flex-col lg:flex-row gap-8 lg:gap-20 py-12 border-b border-gray-100">
                        <div className="w-full lg:w-[200px] shrink-0 space-y-3">
                            <h2 className="text-[14px] font-bold text-slate-800">Creating a Work Order</h2>
                            <p className="text-[12px] text-slate-400 font-medium leading-relaxed">
                                Configure create work order form from this page. You can mark fields as Optional, Hidden or Required.
                            </p>
                        </div>
                        <div className="flex-1">
                            <div className="bg-card border border-gray-100 rounded-[24px] p-6 md:p-10 shadow-[0_8px_30px_rgb(0,0,0,0.02)]">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-12 gap-y-6 sm:gap-y-10">
                                    {renderFieldConfig('create.description', 'Description')}
                                    {renderFieldConfig('create.priority', 'Priority')}
                                    <div className="col-span-2">
                                        {renderFieldConfig('create.images', 'Images')}
                                    </div>
                                    {renderFieldConfig('create.primaryWorker', 'Primary Worker')}
                                    {renderFieldConfig('create.additionalWorkers', 'Additional Workers')}
                                    {renderFieldConfig('create.assignedTeam', 'Assigned Team')}
                                    {renderFieldConfig('create.assignedAsset', 'Assigned Asset')}
                                    <div className="col-span-2">
                                        {renderFieldConfig('create.assignedLocation', 'Assigned Location')}
                                    </div>
                                    {renderFieldConfig('create.dueDate', 'Due Date')}
                                    {renderFieldConfig('create.category', 'Category')}
                                    {renderFieldConfig('create.purchaseOrders', 'Purchase Orders')}
                                    {renderFieldConfig('create.files', 'Files')}
                                    <div className="col-span-2">
                                        {renderFieldConfig('create.signature', 'Signature')}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-col lg:flex-row gap-8 lg:gap-20 py-12 pb-20">
                        <div className="w-full lg:w-[200px] shrink-0 space-y-3">
                            <h2 className="text-[14px] font-bold text-slate-800">Completing a Work Order</h2>
                            <p className="text-[12px] text-slate-400 font-medium leading-relaxed">
                                Configure complete work order form from this page. You can mark fields as Optional, Hidden or Required.
                            </p>
                        </div>
                        <div className="flex-1">
                            <div className="bg-card border border-gray-100 rounded-[24px] p-6 md:p-10 shadow-[0_8px_30px_rgb(0,0,0,0.02)]">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-12 gap-y-6 sm:gap-y-10">
                                    <div className="col-span-2">
                                        {renderFieldConfig('complete.files', 'Files')}
                                    </div>
                                    {renderFieldConfig('complete.time', 'Time')}
                                    {renderFieldConfig('complete.parts', 'Parts')}
                                    <div className="col-span-2">
                                        {renderFieldConfig('complete.cost', 'Cost')}
                                    </div>
                                    <div className="col-span-2">
                                        {renderFieldConfig('complete.closeoutNotes', 'Closeout Notes')}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            ) : activeTab === 'Table & Filters' ? (
                <div className="space-y-8 animate-in fade-in duration-300">
                    {/* Top Governance Banner */}
                    <div className="bg-primary/5 border border-primary/15 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-4">
                            <div className="p-2.5 bg-primary/10 rounded-xl text-primary shrink-0 mt-0.5">
                                <Layout className="w-5 h-5" />
                            </div>
                            <div className="space-y-1">
                                <h3 className="text-[15px] font-bold text-foreground">Work Order Registry Table Heads & Filters Governance</h3>
                                <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
                                    Configure organization-wide defaults for the Work Orders page. Choose which filter buttons are shown by default on the filter bar, configure horizontal table column freezing, and customize default table columns and order.
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                            <button
                                type="button"
                                onClick={handleResetAllToSystemDefaults}
                                className="px-3.5 py-2 text-xs font-bold rounded-xl border border-border bg-card hover:bg-muted text-foreground/80 transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                                title="Reset to initial factory defaults"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Reset Defaults
                            </button>
                            <button
                                type="button"
                                onClick={handleSaveDefaults}
                                disabled={isSavingDefaults}
                                className="px-5 py-2 text-xs font-bold rounded-xl bg-primary text-white hover:bg-primary/90 transition-all flex items-center gap-2 cursor-pointer shadow-sm active:scale-95 disabled:opacity-50"
                            >
                                <Check className="w-4 h-4" />
                                {isSavingDefaults ? 'Saving Defaults...' : 'Save Defaults'}
                            </button>
                        </div>
                    </div>

                    {/* Section 1: Filter Bar Default Chips Governance */}
                    <div className="bg-card rounded-2xl border border-border p-6 shadow-sm space-y-6">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                            <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                    <div className="p-1.5 bg-sky-500/10 rounded-lg text-sky-600">
                                        <SlidersHorizontal className="w-4 h-4" />
                                    </div>
                                    <h3 className="text-sm font-black uppercase tracking-wider text-foreground">
                                        Default Filter Bar Columns
                                    </h3>
                                    <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider bg-sky-500/10 text-sky-700 dark:text-sky-300 rounded-md border border-sky-500/20">
                                        {filterCols.length} Active
                                    </span>
                                </div>
                                <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
                                    Select which filter buttons are displayed by default on the Work Orders filter bar when users open the page or reset filters. Users can always add more using "+ Add Filter".
                                </p>
                            </div>

                            {/* Preset Buttons */}
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setFilterCols(DEFAULT_FILTER_COLUMNS_FALLBACK)}
                                    className={cn(
                                        "px-3 py-1.5 text-xs font-bold rounded-xl border transition-all cursor-pointer flex items-center gap-1.5",
                                        JSON.stringify(filterCols) === JSON.stringify(DEFAULT_FILTER_COLUMNS_FALLBACK)
                                            ? "bg-primary text-white border-primary shadow-sm"
                                            : "bg-background hover:bg-primary/5 hover:text-primary hover:border-primary/30 text-foreground border-border"
                                    )}
                                >
                                    <Sparkles className="w-3 h-3" />
                                    Recommended (5)
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setFilterCols(['asset', 'progress', 'priority', 'location', 'assignedTo', 'type', 'dueDate', 'team'])}
                                    className="px-3 py-1.5 text-xs font-bold rounded-xl border border-border bg-background hover:bg-muted text-foreground transition-all cursor-pointer"
                                >
                                    Extended (8)
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setFilterCols(BASE_WORK_ORDER_COLUMNS.map(c => c.id))}
                                    className="px-3 py-1.5 text-xs font-bold rounded-xl border border-border bg-background hover:bg-muted text-foreground transition-all cursor-pointer"
                                >
                                    Select All ({BASE_WORK_ORDER_COLUMNS.length})
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setFilterCols([])}
                                    className="px-3 py-1.5 text-xs font-bold rounded-xl border border-border bg-background hover:bg-rose-50 hover:text-rose-600 transition-all cursor-pointer text-muted-foreground"
                                >
                                    Clear All
                                </button>
                            </div>
                        </div>

                        {/* Interactive Filter Bar Live Preview */}
                        <div className="space-y-2 pt-1 border-t border-border/40">
                            <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
                                <span>Filter Bar Live Preview (How it will render for users):</span>
                                <span className="text-[11px] font-bold text-primary">
                                    {filterCols.length} active filter chips
                                </span>
                            </div>
                            <div className="p-3 bg-muted/30 rounded-2xl border border-border/60 overflow-x-auto custom-scrollbar flex items-center gap-2">
                                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold bg-primary/10 text-primary border border-primary/20 shadow-sm shrink-0 whitespace-nowrap h-9">
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Add Filter</span>
                                    <ChevronDown className="w-3 h-3 opacity-60" />
                                </div>
                                <div className="h-6 w-px bg-slate-300 mx-1 shrink-0" />
                                {filterCols.length === 0 ? (
                                    <span className="text-xs italic text-muted-foreground px-2">No filter buttons selected. Only "+ Add Filter" will appear.</span>
                                ) : (
                                    filterCols.map(colId => {
                                        const colDef = BASE_WORK_ORDER_COLUMNS.find(c => c.id === colId);
                                        if (!colDef) return null;
                                        return (
                                            <div key={colId} className="flex items-center shrink-0">
                                                <div className="flex items-center gap-1.5 pl-3 pr-2 py-1.5 rounded-l-md text-xs font-bold bg-sky-500/10 border border-r-0 border-sky-500/20 text-sky-800 h-9 whitespace-nowrap shadow-2xs">
                                                    {getColIcon(colId)}
                                                    <span>{colDef.label}</span>
                                                    <ChevronDown className="w-3 h-3 opacity-50" />
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => handleToggleFilterCol(colId)}
                                                    title={`Remove ${colDef.label} from default filter bar`}
                                                    className="px-2 py-1.5 rounded-r-md text-xs font-bold bg-sky-500/10 border border-l-0 border-sky-500/20 text-sky-700 hover:text-rose-600 hover:bg-rose-50 h-9 transition-colors cursor-pointer shadow-2xs"
                                                >
                                                    <X className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>

                        {/* Search & Checkboxes */}
                        <div className="space-y-3 pt-2">
                            <div className="relative max-w-sm">
                                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                                <input
                                    type="text"
                                    placeholder="Filter column choices..."
                                    value={filterColSearch}
                                    onChange={(e) => setFilterColSearch(e.target.value)}
                                    className="w-full pl-9 pr-4 py-2 bg-muted/40 border border-border rounded-xl text-xs font-medium focus:bg-card focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all placeholder:text-muted-foreground/60"
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {BASE_WORK_ORDER_COLUMNS
                                    .filter(col => !filterColSearch.trim() || col.label.toLowerCase().includes(filterColSearch.trim().toLowerCase()) || (col.description && col.description.toLowerCase().includes(filterColSearch.trim().toLowerCase())))
                                    .map(col => {
                                        const isSelected = filterCols.includes(col.id);
                                        return (
                                            <div
                                                key={col.id}
                                                onClick={() => handleToggleFilterCol(col.id)}
                                                className={cn(
                                                    "p-3.5 rounded-xl border transition-all cursor-pointer select-none flex items-start gap-3 shadow-2xs",
                                                    isSelected
                                                        ? "bg-primary/5 border-primary/60 hover:bg-primary/10"
                                                        : "bg-card border-border/70 hover:bg-muted/40 hover:border-border"
                                                )}
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={isSelected}
                                                    onChange={() => { }} // handled by parent div onClick
                                                    className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer mt-0.5 shrink-0"
                                                />
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center justify-between gap-1">
                                                        <div className="flex items-center gap-1.5 font-bold text-xs text-foreground truncate">
                                                            {getColIcon(col.id)}
                                                            <span className="truncate">{col.label}</span>
                                                        </div>
                                                        <span className={cn(
                                                            "text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded",
                                                            isSelected ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground"
                                                        )}>
                                                            {isSelected ? 'Default' : 'Hidden'}
                                                        </span>
                                                    </div>
                                                    {col.description && (
                                                        <p className="text-[11px] text-muted-foreground/80 mt-1 line-clamp-1">
                                                            {col.description}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                            </div>
                        </div>
                    </div>

                    {/* Section 2: Table Column Freezing & Sticky Headers */}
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
                                    Control how many table head columns and data cells remain locked to the left side while users scroll horizontally. Pinned columns stay in fixed position, while the rest scroll beneath. Default is 3 columns (<strong>Job No.</strong>, <strong>Type</strong>, <strong>Job</strong>).
                                </p>
                            </div>

                            {/* Stepper & Counter */}
                            <div className="flex items-center gap-3 bg-muted/40 border border-border p-2 rounded-2xl shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setFreezeCount(Math.max(0, freezeCount - 1))}
                                    disabled={freezeCount <= 0}
                                    title="Freeze one fewer column"
                                    aria-label="Freeze one fewer column"
                                    className="w-8 h-8 rounded-xl bg-card border border-border/80 flex items-center justify-center text-foreground hover:bg-muted font-bold text-base disabled:opacity-30 disabled:cursor-not-allowed shadow-sm transition-all cursor-pointer"
                                >
                                    -
                                </button>
                                <div className="text-center px-2">
                                    <div className="text-lg font-black text-primary leading-none">
                                        {freezeCount}
                                    </div>
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mt-0.5">
                                        {freezeCount === 1 ? 'Column' : 'Columns'}
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setFreezeCount(Math.min(colOrder.length, freezeCount + 1))}
                                    disabled={freezeCount >= colOrder.length}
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
                                { count: 1, label: 'Job No. Only (1)' },
                                { count: 2, label: 'Job No. + Type (2)' },
                                { count: 3, label: 'Default: First 3 (3)' },
                                { count: 4, label: 'First 4 Columns' },
                                { count: 5, label: 'First 5 Columns' },
                            ].map((preset) => {
                                const isSelected = freezeCount === preset.count;
                                return (
                                    <button
                                        key={preset.count}
                                        type="button"
                                        onClick={() => setFreezeCount(preset.count)}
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
                            {freezeCount !== 3 && (
                                <button
                                    type="button"
                                    onClick={() => setFreezeCount(3)}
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
                                    <strong className="text-primary">{freezeCount}</strong> frozen • <strong className="text-foreground">{Math.max(0, colOrder.length - freezeCount)}</strong> scrollable
                                </span>
                            </div>

                            <div className="flex items-stretch gap-2 overflow-x-auto pb-2 custom-scrollbar pt-1">
                                {/* Leading Checkbox Pill (Always frozen) */}
                                <div className="px-3 py-2 rounded-xl border border-primary/40 bg-primary/10 text-primary flex flex-col items-center justify-center shrink-0 min-w-[70px] select-none">
                                    <span className="text-[9px] font-black uppercase tracking-wider opacity-70">Fixed</span>
                                    <span className="text-xs font-black">☑ Select</span>
                                    <span className="text-[9px] font-bold text-primary/80 mt-0.5">Always</span>
                                </div>

                                {colOrder.map((col, idx) => {
                                    const isFrozen = idx < freezeCount;
                                    const isLastFrozen = isFrozen && idx === freezeCount - 1;
                                    return (
                                        <div key={col.id} className="flex items-center shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => setFreezeCount(idx + 1)}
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

                    {/* Section 3: Default Table Columns Visibility & Ordering */}
                    <div className="bg-card rounded-2xl border border-border p-6 shadow-sm space-y-5">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                            <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                    <div className="p-1.5 bg-indigo-500/10 rounded-lg text-indigo-600">
                                        <Eye className="w-4 h-4" />
                                    </div>
                                    <h3 className="text-sm font-black uppercase tracking-wider text-foreground">
                                        Default Table Columns & Ordering
                                    </h3>
                                    <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 rounded-md border border-indigo-500/20">
                                        {Object.values(visibleTableCols).filter(Boolean).length} Visible
                                    </span>
                                </div>
                                <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
                                    Configure which columns are visible by default in the Work Orders table and adjust their default left-to-right order. Columns marked frozen will remain locked to the left side during horizontal scroll.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setColOrder(BASE_WORK_ORDER_COLUMNS);
                                    setVisibleTableCols(DEFAULT_VISIBLE_COLUMNS_FALLBACK);
                                    toast.success('Restored table columns and order to defaults');
                                }}
                                className="px-3.5 py-1.5 text-xs font-bold rounded-xl border border-border bg-background hover:bg-muted text-foreground transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Reset Order & Visibility
                            </button>
                        </div>

                        <div className="border border-border/80 rounded-2xl overflow-hidden divide-y divide-border/60">
                            {colOrder.map((col, idx) => {
                                const isVisible = col.locked || visibleTableCols[col.id] !== false;
                                const isFrozen = idx < freezeCount;
                                return (
                                    <div
                                        key={col.id}
                                        className={cn(
                                            "flex items-center justify-between px-4 py-3 hover:bg-muted/30 transition-colors gap-3",
                                            !isVisible && "opacity-50 bg-muted/10"
                                        )}
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <span className="text-xs font-black text-muted-foreground w-6 text-right">
                                                #{idx + 1}
                                            </span>
                                            <input
                                                type="checkbox"
                                                disabled={col.locked}
                                                checked={isVisible}
                                                onChange={() => handleToggleVisibleCol(col.id)}
                                                className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer disabled:cursor-not-allowed"
                                            />
                                            <div className="flex items-center gap-2 min-w-0">
                                                {getColIcon(col.id)}
                                                <span className="text-xs font-bold text-foreground truncate">
                                                    {col.label}
                                                </span>
                                                {col.description && (
                                                    <span className="text-[11px] text-muted-foreground/70 hidden md:inline truncate">
                                                        — {col.description}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                            {col.locked && (
                                                <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                                                    Fixed
                                                </span>
                                            )}
                                            {isFrozen && (
                                                <span className="text-[10px] font-black uppercase tracking-wider text-sky-700 bg-sky-500/10 px-2 py-0.5 rounded border border-sky-500/20 flex items-center gap-1">
                                                    <Pin className="w-2.5 h-2.5" />
                                                    Frozen
                                                </span>
                                            )}
                                            {!col.locked && (
                                                <div className="flex items-center gap-1">
                                                    <button
                                                        type="button"
                                                        disabled={idx <= 1}
                                                        onClick={() => handleMoveCol(col.id, 'up')}
                                                        className="p-1 hover:bg-muted rounded text-muted-foreground hover:text-foreground disabled:opacity-20 cursor-pointer"
                                                        title="Move column up"
                                                    >
                                                        <ArrowUp className="w-3.5 h-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={idx >= colOrder.length - 1}
                                                        onClick={() => handleMoveCol(col.id, 'down')}
                                                        className="p-1 hover:bg-muted rounded text-muted-foreground hover:text-foreground disabled:opacity-20 cursor-pointer"
                                                        title="Move column down"
                                                    >
                                                        <ArrowDown className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Bottom Save Action Bar */}
                    <div className="p-4 bg-card rounded-2xl border border-border shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
                        <div className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
                            <ShieldCheck className="w-4 h-4 text-primary" />
                            <span>Defaults configure the initial view for all users across the organization.</span>
                        </div>
                        <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                            <button
                                type="button"
                                onClick={handleResetAllToSystemDefaults}
                                className="px-4 py-2 text-xs font-bold rounded-xl border border-border bg-card hover:bg-muted text-foreground/80 transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Reset Defaults
                            </button>
                            <button
                                type="button"
                                onClick={handleSaveDefaults}
                                disabled={isSavingDefaults}
                                className="px-6 py-2 text-xs font-bold rounded-xl bg-primary text-white hover:bg-primary/90 transition-all flex items-center gap-2 cursor-pointer shadow-sm active:scale-95 disabled:opacity-50"
                            >
                                <Check className="w-4 h-4" />
                                {isSavingDefaults ? 'Saving Defaults...' : 'Save Table & Filter Defaults'}
                            </button>
                        </div>
                    </div>
                </div>
            ) : activeTab === 'Statuses' ? (
                <div className="space-y-6">
                    <div className="flex items-center justify-between">
                        <div className="flex items-baseline gap-2">
                            <span className="text-[18px] font-bold text-slate-800">{4 + (statuses.data?.length || 0)}</span>
                            <span className="text-[14px] text-slate-400 font-medium">statuses</span>
                        </div>
                        <button
                            onClick={() => setIsCreateStatusModalOpen(true)}
                            className="bg-primary/80 hover:bg-primary text-white px-6 py-2.5 rounded-lg text-[14px] font-bold transition-all shadow-lg shadow-primary/20"
                        >
                            Create Custom Status
                        </button>
                    </div>

                    <div className="bg-card border border-gray-100 rounded-xl overflow-hidden shadow-sm">
                        <table className="w-full text-left font-bold">
                            <thead>
                                <tr className="bg-transparent border-b border-gray-100 font-black">
                                    <th className="px-8 py-5 text-[12px] font-bold text-muted-foreground uppercase tracking-wider">Name</th>
                                    <th className="px-8 py-5 text-[12px] font-bold text-muted-foreground uppercase tracking-wider">Type</th>
                                    <th className="px-8 py-5 text-[12px] font-bold text-muted-foreground uppercase tracking-wider">Last Updated</th>
                                    <th className="px-8 py-5 text-[12px] font-bold text-muted-foreground uppercase tracking-wider">Created By</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                                {[
                                    { name: 'Open', type: 'Open', color: '#64748b' },
                                    { name: 'In Progress', type: 'In Progress', color: '#22c55e' },
                                    { name: 'On Hold', type: 'On Hold', color: '#f59e0b' },
                                    { name: 'Complete', type: 'Complete', color: '#3b82f6' },
                                ].map((sys) => (
                                    <tr key={sys.name} className="hover:bg-transparent transition-colors">
                                        <td className="px-8 py-5 text-[14px] font-bold text-foreground/90">{sys.name}</td>
                                        <td className="px-8 py-5">
                                            <span
                                                className="px-3 py-1 rounded-md text-[11px] font-black uppercase tracking-widest whitespace-nowrap"
                                                style={{ backgroundColor: `${sys.color}15`, color: sys.color }}
                                            >
                                                {sys.type}
                                            </span>
                                        </td>
                                        <td className="px-8 py-5 text-[14px] text-slate-400 font-medium">-</td>
                                        <td className="px-8 py-5 text-[14px] text-slate-400 font-medium"></td>
                                    </tr>
                                ))}

                                {statuses.data?.map((status: CustomStatus) => (
                                    <tr key={status.id} className="hover:bg-transparent transition-colors group">
                                        <td className="px-8 py-5 text-[14px] font-bold text-foreground/90">{status.label}</td>
                                        <td className="px-8 py-5">
                                            <span
                                                className="px-3 py-1 rounded-md text-[11px] font-black uppercase tracking-widest whitespace-nowrap"
                                                style={{ backgroundColor: `${status.color}15`, color: status.color }}
                                            >
                                                {status.systemStatus}
                                            </span>
                                        </td>
                                        <td className="px-8 py-5 text-[14px] text-slate-400 font-medium">
                                            Just now
                                        </td>
                                        <td className="px-8 py-5">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[14px] text-slate-400 font-medium">Admin</span>
                                                <button
                                                    onClick={() => deleteStatus.mutate(status.id)}
                                                    className="opacity-0 group-hover:opacity-100 p-2 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all"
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
            ) : activeTab === 'Categories' ? (
                <div className="space-y-6">
                    <div className="flex justify-end">
                        <button
                            onClick={() => {
                                setEditingCategory(null);
                                setIsAddCategoryModalOpen(true);
                            }}
                            className="bg-primary/80 hover:bg-primary text-white px-8 py-2.5 rounded-lg text-[14px] font-bold transition-all"
                        >
                            Add
                        </button>
                    </div>
                    <div className="bg-card border border-gray-100 rounded-xl overflow-visible">
                        <table className="w-full text-left">
                            <thead>
                                <tr className="border-b border-gray-100 bg-transparent">
                                    <th className="px-8 py-6 text-[14px] font-bold text-foreground/90">Name</th>
                                    <th className="px-8 py-6"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                                <tr className="hover:bg-slate-50/30 transition-colors">
                                    <td className="px-8 py-5 text-[14px] font-medium text-slate-600">None</td>
                                    <td className="px-8 py-5 text-right relative">
                                        <button
                                            onClick={() => setOpenMenuId(openMenuId === 'none' ? null : 'none')}
                                            className="p-2 hover:bg-muted rounded-lg transition-colors ml-auto"
                                        >
                                            <MoreHorizontal className="w-5 h-5 text-slate-400" />
                                        </button>
                                    </td>
                                </tr>
                                {categories.data?.map((cat: Category) => (
                                    <tr key={cat.id} className="hover:bg-slate-50/30 transition-colors group">
                                        <td className="px-8 py-5 text-[14px] font-medium text-slate-600">{cat.name}</td>
                                        <td className="px-8 py-5 text-right relative">
                                            <div className="flex items-center justify-end">
                                                <button
                                                    onClick={() => setOpenMenuId(openMenuId === cat.id ? null : cat.id)}
                                                    className="p-2 hover:bg-muted rounded-lg transition-colors"
                                                >
                                                    <MoreHorizontal className="w-5 h-5 text-slate-400" />
                                                </button>

                                                <AnimatePresence>
                                                    {openMenuId === cat.id && (
                                                        <>
                                                            <div className="fixed inset-0 z-30" onClick={() => setOpenMenuId(null)} />
                                                            <motion.div
                                                                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                                                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                                                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                                                                className="absolute right-8 top-12 w-[160px] bg-card border border-slate-100 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.12)] py-2 z-40 overflow-hidden"
                                                            >
                                                                <button
                                                                    onClick={() => {
                                                                        setEditingCategory(cat);
                                                                        setIsAddCategoryModalOpen(true);
                                                                        setOpenMenuId(null);
                                                                    }}
                                                                    className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-muted/50 transition-colors text-[14px] font-bold text-slate-600 group/item"
                                                                >
                                                                    <div className="w-8 h-8 rounded-lg bg-muted/50 flex items-center justify-center group-hover/item:bg-card transition-colors">
                                                                        <AlignLeft className="w-4 h-4 text-slate-400 group-hover/item:text-primary" />
                                                                    </div>
                                                                    Edit
                                                                </button>
                                                                <div className="h-[1px] bg-muted/50 mx-2" />
                                                                <button
                                                                    onClick={() => {
                                                                        if (window.confirm('Delete this category?')) {
                                                                            deleteCategory.mutate(cat.id);
                                                                        }
                                                                        setOpenMenuId(null);
                                                                    }}
                                                                    className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-rose-50 transition-colors text-[14px] font-bold text-rose-600 group/del"
                                                                >
                                                                    <div className="w-8 h-8 rounded-lg bg-rose-50/50 flex items-center justify-center group-hover/del:bg-card transition-colors">
                                                                        <Trash2 className="w-4 h-4 text-rose-400 group-hover/del:text-rose-600" />
                                                                    </div>
                                                                    Delete
                                                                </button>
                                                            </motion.div>
                                                        </>
                                                    )}
                                                </AnimatePresence>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : activeTab === 'Color' ? (
                <div className="space-y-12 pb-20">
                    <div className="flex flex-col lg:flex-row gap-8 lg:gap-20 py-12">
                        <div className="w-full lg:w-[180px] shrink-0 space-y-2">
                            <h2 className="text-[14px] font-bold text-slate-800">Classification</h2>
                            <p className="text-[12px] text-slate-400 leading-relaxed font-medium">Group your work orders by type (Electrical, Plumbing, etc.) for better reporting with visual identifiers.</p>
                        </div>
                        <div className="flex-1 space-y-8">
                            <div className="bg-card border border-gray-100 rounded-[24px] p-8 space-y-8 shadow-sm">
                                <div className="flex items-end gap-4 bg-muted/50 p-6 rounded-2xl border border-slate-100">
                                    <div className="flex-1 space-y-3">
                                        <label className="text-[12px] font-black uppercase tracking-widest text-slate-400 ml-1">Category Name</label>
                                        <input
                                            value={newCategoryName}
                                            onChange={(e) => setNewCategoryName(e.target.value)}
                                            placeholder="e.g. Mechanical"
                                            className="w-full px-5 py-3 bg-card border border-border rounded-xl text-[14px] font-bold text-foreground/90 outline-none focus:border-primary transition-all"
                                        />
                                    </div>
                                    <div className="space-y-3">
                                        <label className="text-[12px] font-black uppercase tracking-widest text-slate-400 ml-1">Color</label>
                                        <div className="flex items-center gap-2 px-3 py-3 bg-card border border-border rounded-xl">
                                            <input
                                                type="color"
                                                value={newCategoryColor}
                                                onChange={(e) => setNewCategoryColor(e.target.value)}
                                                className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-none"
                                            />
                                            <span className="text-[13px] font-bold text-muted-foreground uppercase">{newCategoryColor}</span>
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => {
                                            if (!newCategoryName) return;
                                            createCategory.mutate({ name: newCategoryName, color: newCategoryColor });
                                            setNewCategoryName('');
                                        }}
                                        disabled={createCategory.isPending || !newCategoryName}
                                        className="h-14 px-8 bg-primary text-white rounded-xl shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all font-black uppercase tracking-widest text-[12px] disabled:opacity-50"
                                    >
                                        <Plus className="w-5 h-5" />
                                    </button>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {categories.data?.map((cat: Category) => (
                                        editingCatId === cat.id ? (
                                            <div key={cat.id} className="flex items-center gap-3 p-4 rounded-2xl border-2 border-indigo-300 bg-primary/10/40 shadow-sm">
                                                <label className="relative cursor-pointer shrink-0" title="Click to change color">
                                                    <div
                                                        className="w-9 h-9 rounded-full border-[3px] border-white shadow-lg ring-2 ring-primary"
                                                        style={{ backgroundColor: editingCatColor }}
                                                    />
                                                    <input
                                                        type="color"
                                                        value={editingCatColor}
                                                        onChange={(e) => setEditingCatColor(e.target.value)}
                                                        className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                                                    />
                                                </label>
                                                <input
                                                    autoFocus
                                                    value={editingCatName}
                                                    onChange={(e) => setEditingCatName(e.target.value)}
                                                    onKeyDown={(e) => {
                                                        if (e.key === 'Enter' && editingCatName.trim()) {
                                                            updateCategory.mutate({ id: cat.id, name: editingCatName.trim(), color: editingCatColor });
                                                            setEditingCatId(null);
                                                        }
                                                        if (e.key === 'Escape') setEditingCatId(null);
                                                    }}
                                                    className="flex-1 min-w-0 text-[13px] font-bold text-foreground/90 bg-card border border-border rounded-lg px-3 py-2 outline-none focus:border-primary/80 transition-all"
                                                />
                                                <button
                                                    onClick={() => {
                                                        if (editingCatName.trim()) {
                                                            updateCategory.mutate({ id: cat.id, name: editingCatName.trim(), color: editingCatColor });
                                                        }
                                                        setEditingCatId(null);
                                                    }}
                                                    className="text-[11px] font-black text-white bg-primary hover:bg-primary/90 px-3 py-2 rounded-lg transition-all shrink-0"
                                                >
                                                    Save
                                                </button>
                                                <button
                                                    onClick={() => setEditingCatId(null)}
                                                    className="text-[11px] font-black text-slate-400 hover:text-slate-600 px-2 py-2 rounded-lg transition-all shrink-0"
                                                >
                                                    ✕
                                                </button>
                                            </div>
                                        ) : (
                                            <div key={cat.id} className="flex items-center justify-between p-4 rounded-2xl border border-gray-100 bg-card hover:bg-transparent transition-all shadow-sm">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    {/* Large clickable color swatch */}
                                                    <label className="relative cursor-pointer shrink-0" title="Click to change color">
                                                        <div
                                                            className="w-7 h-7 rounded-full border-2 border-white shadow-md ring-1 ring-slate-200 hover:ring-primary transition-all"
                                                            style={{ backgroundColor: cat.color || 'hsl(var(--primary-raw))' }}
                                                        />
                                                        <input
                                                            type="color"
                                                            value={cat.color || 'hsl(var(--primary-raw))'}
                                                            onChange={(e) => updateCategory.mutate({ id: cat.id, color: e.target.value })}
                                                            className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                                                        />
                                                    </label>
                                                    <span className="text-[14px] font-bold text-foreground/90 truncate">{cat.name}</span>
                                                </div>
                                                <div className="flex items-center gap-1 shrink-0 ml-2">
                                                    <button
                                                        onClick={() => {
                                                            setEditingCatId(cat.id);
                                                            setEditingCatName(cat.name);
                                                            setEditingCatColor(cat.color || 'hsl(var(--primary-raw))');
                                                        }}
                                                        className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-lg transition-all"
                                                        title="Edit name"
                                                    >
                                                        <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" /></svg>
                                                    </button>
                                                    <button
                                                        onClick={() => deleteCategory.mutate(cat.id)}
                                                        className="p-2 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all"
                                                        title="Delete"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        )
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            ) : activeTab === 'Timers' ? (
                <div className="space-y-6">
                    <div className="flex justify-end">
                        <button
                            onClick={() => setIsAddTimerModalOpen(true)}
                            className="bg-primary/80 hover:bg-primary text-white px-8 py-2.5 rounded-lg text-[14px] font-bold transition-all"
                        >
                            Add
                        </button>
                    </div>
                    <div className="bg-card border border-gray-100 rounded-xl overflow-hidden shadow-sm">
                        <table className="w-full text-left">
                            <thead>
                                <tr className="border-b border-gray-100 bg-transparent">
                                    <th className="px-8 py-6 text-[14px] font-bold text-foreground/90">Name</th>
                                    <th className="px-8 py-6 text-[14px] font-bold text-foreground/90">Date Created</th>
                                    <th className="px-8 py-6"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                                {timers.data?.map((timer: any) => (
                                    <tr key={timer.id} className="hover:bg-slate-50/30 transition-colors group">
                                        <td className="px-8 py-5 text-[14px] font-medium text-slate-600">{timer.name}</td>
                                        <td className="px-8 py-5 text-[14px] text-slate-400 font-medium lowercase">
                                            {new Date(timer.createdAt).toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: '2-digit' })}
                                        </td>
                                        <td className="px-8 py-5 text-right relative">
                                            <div className="flex items-center justify-end">
                                                <button
                                                    onClick={() => setOpenMenuId(openMenuId === timer.id ? null : timer.id)}
                                                    className="p-2 hover:bg-muted rounded-lg transition-colors"
                                                >
                                                    <MoreHorizontal className="w-5 h-5 text-slate-400" />
                                                </button>

                                                <AnimatePresence>
                                                    {openMenuId === timer.id && (
                                                        <>
                                                            <div className="fixed inset-0 z-30" onClick={() => setOpenMenuId(null)} />
                                                            <motion.div
                                                                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                                                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                                                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                                                                className="absolute right-8 top-12 w-[160px] bg-card border border-slate-100 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.12)] py-2 z-40 overflow-hidden"
                                                            >
                                                                <button
                                                                    onClick={() => {
                                                                        setEditingTimer(timer);
                                                                        setIsAddTimerModalOpen(true);
                                                                        setOpenMenuId(null);
                                                                    }}
                                                                    className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-muted/50 transition-colors text-[14px] font-bold text-slate-600 group/item text-left"
                                                                >
                                                                    <div className="w-8 h-8 rounded-lg bg-muted/50 flex items-center justify-center group-hover/item:bg-card transition-colors">
                                                                        <AlignLeft className="w-4 h-4 text-slate-400 group-hover/item:text-primary" />
                                                                    </div>
                                                                    Edit
                                                                </button>
                                                                <div className="h-[1px] bg-muted/50 mx-2" />
                                                                <button
                                                                    onClick={() => {
                                                                        if (window.confirm('Delete this timer type?')) {
                                                                            deleteTimer.mutate(timer.id);
                                                                        }
                                                                        setOpenMenuId(null);
                                                                    }}
                                                                    className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-rose-50 transition-colors text-[14px] font-bold text-rose-600 group/del text-left"
                                                                >
                                                                    <div className="w-8 h-8 rounded-lg bg-rose-50/50 flex items-center justify-center group-hover/del:bg-card transition-colors">
                                                                        <Trash2 className="w-4 h-4 text-rose-400 group-hover/del:text-rose-600" />
                                                                    </div>
                                                                    Delete
                                                                </button>
                                                            </motion.div>
                                                        </>
                                                    )}
                                                </AnimatePresence>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                                {(!timers.data || timers.data.length === 0) && (
                                    <tr>
                                        <td colSpan={3} className="px-8 py-32 text-center space-y-6">
                                            <div className="flex flex-col items-center justify-center space-y-4">
                                                <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center border border-slate-100">
                                                    <AlertCircle className="w-8 h-8 text-slate-200" />
                                                </div>
                                                <div className="space-y-1">
                                                    <p className="text-[16px] font-bold text-foreground/90">No timer types defined yet.</p>
                                                    <p className="text-[13px] text-slate-400 font-medium">Initialize your environment with standard industry classifications.</p>
                                                </div>
                                                <button
                                                    onClick={() => provisionDefaultTimers.mutate()}
                                                    disabled={provisionDefaultTimers.isPending}
                                                    className="mt-4 px-6 py-2.5 bg-primary/10 border border-primary/10 text-primary rounded-lg text-[13px] font-black uppercase tracking-widest hover:bg-primary hover:text-white transition-all shadow-sm disabled:opacity-50"
                                                >
                                                    {provisionDefaultTimers.isPending ? 'Provisioning...' : 'Provision Standard Timers'}
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : activeTab === 'Custom Fields' ? (
                <div className="flex-1 space-y-8 pb-20">
                    <div className="flex items-center justify-between mb-8">
                        <div className="text-[14px] text-slate-400 font-medium">
                            {fields.data?.length || 0} result
                        </div>
                        <div className="relative">
                            <button
                                onClick={() => setShowCreateDropdown(!showCreateDropdown)}
                                className="flex items-center gap-4 px-6 py-2.5 bg-primary text-white rounded-lg hover:bg-primary/90 transition-all shadow-md group"
                            >
                                <span className="text-[14px] font-bold">Create Field</span>
                                <ChevronDown className={cn("w-4 h-4 text-white transition-transform duration-300", showCreateDropdown && "rotate-180")} />
                            </button>
                            <AnimatePresence>
                                {showCreateDropdown && (
                                    <>
                                        <div className="fixed inset-0 z-10" onClick={() => setShowCreateDropdown(false)} />
                                        <motion.div
                                            initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                            animate={{ opacity: 1, y: 0, scale: 1 }}
                                            exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                            className="absolute right-0 mt-3 w-64 bg-card border border-gray-100 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.1)] z-30 overflow-hidden py-2"
                                        >
                                            {[
                                                { id: 'Single Line Text', label: 'Single Line Text', icon: Type },
                                                { id: 'Multi-Line Text', label: 'Multi-Line Text', icon: AlignLeft },
                                                { id: 'Dropdown', label: 'Dropdown', icon: List },
                                                { id: 'Date', label: 'Date', icon: Calendar },
                                                { id: 'Number', label: 'Number', icon: Hash },
                                                { id: 'Currency', label: 'Currency', icon: IndianRupee },
                                            ].map((item) => (
                                                <button
                                                    key={item.id}
                                                    onClick={() => {
                                                        setSelectedFieldType(item.id);
                                                        setIsCreateFieldModalOpen(true);
                                                        setShowCreateDropdown(false);
                                                    }}
                                                    className="w-full px-5 py-3.5 flex items-center gap-4 hover:bg-muted/50 transition-colors group text-left"
                                                >
                                                    <div className="w-8 h-8 rounded-lg bg-muted/50 flex items-center justify-center text-slate-400 group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                                                        <item.icon className="w-4 h-4" />
                                                    </div>
                                                    <span className="text-[14px] font-bold text-slate-600 group-hover:text-foreground transition-colors">{item.label}</span>
                                                </button>
                                            ))}
                                        </motion.div>
                                    </>
                                )}
                            </AnimatePresence>
                        </div>
                    </div>

                    {fields.isLoading ? (
                        <div className="py-20 flex flex-col items-center justify-center space-y-4">
                            <div className="w-12 h-12 border-4 border-primary/20 border-t-indigo-600 rounded-full animate-spin" />
                            <p className="text-slate-400 font-bold uppercase tracking-widest text-[11px]">Loading Registry...</p>
                        </div>
                    ) : fields.data?.length === 0 ? (
                        <div className="py-40 flex flex-col items-center justify-center text-center space-y-4">
                            <h3 className="text-[18px] font-bold text-slate-800">You don't have any custom fields yet</h3>
                            <p className="text-[14px] text-slate-400 font-medium">Create a new custom field to get started</p>
                        </div>
                    ) : (
                        <div className="bg-card border border-gray-100 rounded-[2.5rem] overflow-hidden shadow-sm w-full">
                            <table className="w-full text-left">
                                <thead>
                                    <tr className="bg-transparent border-b border-gray-100">
                                        <th className="px-10 py-6 text-[11px] font-black text-slate-400 uppercase tracking-widest">Field Label</th>
                                        <th className="px-10 py-6 text-[11px] font-black text-slate-400 uppercase tracking-widest">Type</th>
                                        <th className="px-10 py-6 text-[11px] font-black text-slate-400 uppercase tracking-widest text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-50">
                                    {fields.data?.map((field: any) => (
                                        <tr key={field.id} className="group hover:bg-slate-50/30 transition-colors">
                                            <td className="px-10 py-6">
                                                <span className="text-[15px] font-bold text-foreground/90">{field.label}</span>
                                            </td>
                                            <td className="px-10 py-6">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-8 h-8 rounded-lg bg-card border border-border flex items-center justify-center text-slate-400">
                                                        {field.type === 'Single Line Text' && <Type className="w-4 h-4" />}
                                                        {field.type === 'Multi-Line Text' && <AlignLeft className="w-4 h-4" />}
                                                        {field.type === 'Dropdown' && <List className="w-4 h-4" />}
                                                        {field.type === 'Date' && <Calendar className="w-4 h-4" />}
                                                        {field.type === 'Number' && <Hash className="w-4 h-4" />}
                                                        {field.type === 'Currency' && <IndianRupee className="w-4 h-4" />}
                                                    </div>
                                                    <span className="text-[13px] font-black text-slate-400 uppercase tracking-wider">{field.type}</span>
                                                </div>
                                            </td>
                                            <td className="px-10 py-6 text-right">
                                                <button
                                                    onClick={() => {
                                                        if (window.confirm('Are you sure you want to delete this field?')) {
                                                            deleteField.mutate(field.id);
                                                        }
                                                    }}
                                                    className="p-2.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all"
                                                >
                                                    <Trash2 className="w-5 h-5" />
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            ) : activeTab === 'Failure Codes' ? (
                <div className="space-y-12 pb-20">
                    <div className="flex flex-col lg:flex-row gap-8 lg:gap-20 py-12">
                        <div className="w-full lg:w-[180px] shrink-0 space-y-2">
                            <h2 className="text-[14px] font-bold text-slate-800">Failure Codes</h2>
                            <p className="text-[12px] text-slate-400 leading-relaxed font-medium">Define standardized failure codes and root causes for technicians to select when completing work orders.</p>
                        </div>
                        <div className="flex-1 space-y-8">
                            <div className="bg-card border border-gray-100 rounded-[24px] p-8 space-y-8 shadow-sm">
                                <div className="flex flex-col gap-4 bg-muted/50 p-6 rounded-2xl border border-slate-100">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                        <div className="space-y-3">
                                            <label className="text-[12px] font-black uppercase tracking-widest text-slate-400 ml-1">Code</label>
                                            <input
                                                value={newFailureCode}
                                                onChange={(e) => setNewFailureCode(e.target.value)}
                                                placeholder="e.g. ELEC-01"
                                                className="w-full px-5 py-3 bg-card border border-border rounded-xl text-[14px] font-bold text-foreground/90 outline-none focus:border-primary transition-all uppercase"
                                            />
                                        </div>
                                        <div className="space-y-3 sm:col-span-2">
                                            <label className="text-[12px] font-black uppercase tracking-widest text-slate-400 ml-1">Name</label>
                                            <input
                                                value={newFailureName}
                                                onChange={(e) => setNewFailureName(e.target.value)}
                                                placeholder="e.g. Electrical Short"
                                                className="w-full px-5 py-3 bg-card border border-border rounded-xl text-[14px] font-bold text-foreground/90 outline-none focus:border-primary transition-all"
                                            />
                                        </div>
                                    </div>
                                    <div className="space-y-3">
                                        <label className="text-[12px] font-black uppercase tracking-widest text-slate-400 ml-1">Description (Optional)</label>
                                        <input
                                            value={newFailureDescription}
                                            onChange={(e) => setNewFailureDescription(e.target.value)}
                                            placeholder="Detailed explanation of the failure code"
                                            className="w-full px-5 py-3 bg-card border border-border rounded-xl text-[14px] font-bold text-foreground/90 outline-none focus:border-primary transition-all"
                                        />
                                    </div>
                                    <div className="flex justify-end">
                                        <button
                                            onClick={() => {
                                                if (!newFailureCode || !newFailureName) return;
                                                createFailureCode.mutate({ code: newFailureCode.toUpperCase(), name: newFailureName, description: newFailureDescription });
                                                setNewFailureCode('');
                                                setNewFailureName('');
                                                setNewFailureDescription('');
                                            }}
                                            disabled={createFailureCode.isPending || !newFailureCode || !newFailureName}
                                            className="h-12 px-8 bg-primary text-white rounded-xl shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all font-black uppercase tracking-widest text-[12px] disabled:opacity-50 flex items-center gap-2"
                                        >
                                            <Plus className="w-4 h-4" /> Add Code
                                        </button>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    {failureCodes.data?.map((code: FailureCode) => (
                                        editingFailureId === code.id ? (
                                            <div key={code.id} className="flex flex-col gap-4 p-4 rounded-2xl border-2 border-indigo-300 bg-primary/10/40 shadow-sm">
                                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                                    <input
                                                        value={editingFailureCode}
                                                        onChange={(e) => setEditingFailureCode(e.target.value)}
                                                        placeholder="Code"
                                                        className="w-full text-[13px] font-bold text-foreground/90 bg-card border border-border rounded-lg px-3 py-2 outline-none focus:border-primary/80 transition-all uppercase"
                                                    />
                                                    <input
                                                        value={editingFailureName}
                                                        onChange={(e) => setEditingFailureName(e.target.value)}
                                                        placeholder="Name"
                                                        className="w-full text-[13px] font-bold text-foreground/90 bg-card border border-border rounded-lg px-3 py-2 outline-none focus:border-primary/80 transition-all sm:col-span-2"
                                                    />
                                                </div>
                                                <div className="flex gap-4 items-center">
                                                    <input
                                                        value={editingFailureDescription}
                                                        onChange={(e) => setEditingFailureDescription(e.target.value)}
                                                        placeholder="Description"
                                                        className="flex-1 min-w-0 text-[13px] font-bold text-foreground/90 bg-card border border-border rounded-lg px-3 py-2 outline-none focus:border-primary/80 transition-all"
                                                    />
                                                    <button
                                                        onClick={() => {
                                                            if (editingFailureCode.trim() && editingFailureName.trim()) {
                                                                updateFailureCode.mutate({ id: code.id, code: editingFailureCode.trim().toUpperCase(), name: editingFailureName.trim(), description: editingFailureDescription.trim() });
                                                            }
                                                            setEditingFailureId(null);
                                                        }}
                                                        className="text-[11px] font-black text-white bg-primary hover:bg-primary/90 px-4 py-2.5 rounded-lg transition-all shrink-0"
                                                    >
                                                        Save
                                                    </button>
                                                    <button
                                                        onClick={() => setEditingFailureId(null)}
                                                        className="text-[11px] font-black text-slate-400 hover:text-slate-600 px-3 py-2.5 rounded-lg transition-all shrink-0 bg-card border border-border"
                                                    >
                                                        Cancel
                                                    </button>
                                                </div>
                                            </div>
                                        ) : (
                                            <div key={code.id} className="flex items-start justify-between p-5 rounded-2xl border border-gray-100 bg-card hover:bg-transparent transition-all shadow-sm">
                                                <div className="flex flex-col gap-1 min-w-0">
                                                    <div className="flex items-center gap-3">
                                                        <span className="px-2.5 py-1 bg-primary/10 text-primary/90 text-[11px] font-black uppercase tracking-widest rounded-md">{code.code}</span>
                                                        <span className="text-[14px] font-bold text-foreground/90">{code.name}</span>
                                                    </div>
                                                    {code.description && <p className="text-[13px] text-slate-400 font-medium">{code.description}</p>}
                                                </div>
                                                <div className="flex items-center gap-1 shrink-0 ml-4">
                                                    <button
                                                        onClick={() => {
                                                            setEditingFailureId(code.id);
                                                            setEditingFailureCode(code.code);
                                                            setEditingFailureName(code.name);
                                                            setEditingFailureDescription(code.description || '');
                                                        }}
                                                        className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-lg transition-all"
                                                        title="Edit code"
                                                    >
                                                        <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" /></svg>
                                                    </button>
                                                    <button
                                                        onClick={() => {
                                                            if (window.confirm('Delete this failure code?')) deleteFailureCode.mutate(code.id);
                                                        }}
                                                        className="p-2 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all"
                                                        title="Delete"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        )
                                    ))}
                                    {(!failureCodes.data || failureCodes.data.length === 0) && (
                                        <div className="flex flex-col items-center justify-center space-y-4 py-12 text-center border-2 border-dashed border-slate-100 rounded-2xl bg-transparent">
                                            <div className="w-12 h-12 rounded-xl bg-card flex items-center justify-center shadow-sm text-slate-300">
                                                <AlertCircle className="w-6 h-6" />
                                            </div>
                                            <div>
                                                <p className="text-[14px] font-bold text-foreground/90">No Failure Codes defined</p>
                                                <p className="text-[12px] text-slate-400 font-medium">Add codes above to standardize root causes.</p>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            ) : activeTab === 'Special Tools' ? (
                <div className="flex flex-col lg:flex-row gap-8 lg:gap-20 py-12 pb-20">
                    <div className="w-full lg:w-[220px] shrink-0 space-y-3">
                        <h2 className="text-[14px] font-bold text-slate-800 flex items-center gap-2">
                            <Wrench className="w-4 h-4 text-primary" />
                            Master Special Tools
                        </h2>
                        <p className="text-[12px] text-slate-400 leading-relaxed font-medium">
                            Maintain one central catalog of special & calibrated tools. Link tools to machines and track live availability (Available, Checked Out, Out for Calibration).
                        </p>
                    </div>
                    <div className="flex-1 space-y-6">
                        <div className="bg-card border border-gray-100 rounded-[24px] p-6 md:p-8 shadow-[0_8px_30px_rgb(0,0,0,0.02)] space-y-6">
                            {/* Header + Bulk Upload */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-100">
                                <div className="relative flex-1 max-w-sm">
                                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                    <input
                                        type="text"
                                        value={toolSearch}
                                        onChange={(e) => setToolSearch(e.target.value)}
                                        placeholder="Search tools by name, tag #, or category..."
                                        className="w-full pl-10 pr-4 py-2.5 text-[13px] bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-primary"
                                    />
                                </div>
                                <div>
                                    <input
                                        ref={toolFileInputRef}
                                        type="file"
                                        accept=".csv,.txt,.xlsx,.xls"
                                        className="hidden"
                                        onChange={async (e) => {
                                            const file = e.target.files?.[0];
                                            if (!file) return;
                                            try {
                                                const parsed = await parseSpecialToolsFile(file);
                                                if (parsed.length === 0) {
                                                    toast.error('No tools found in uploaded file.');
                                                } else {
                                                    await upsertSpecialTools(parsed);
                                                    toast.success(`Imported ${parsed.length} special tool${parsed.length > 1 ? 's' : ''}`);
                                                }
                                            } catch {
                                                toast.error('Failed to parse file. Use CSV, TXT, or Excel (.xlsx).');
                                            } finally {
                                                e.target.value = '';
                                            }
                                        }}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => toolFileInputRef.current?.click()}
                                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary/10 text-primary hover:bg-primary/15 text-[12px] font-bold transition-colors cursor-pointer"
                                    >
                                        <Upload className="w-4 h-4" />
                                        Bulk Upload Tools (CSV / XLSX / TXT)
                                    </button>
                                </div>
                            </div>

                            {/* Add Tool Form */}
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 bg-slate-50/80 p-4 rounded-2xl border border-slate-200/70">
                                <input
                                    type="text"
                                    value={newToolName}
                                    onChange={(e) => setNewToolName(e.target.value)}
                                    placeholder="Tool Name (e.g. Digital Torque Wrench)"
                                    className="sm:col-span-4 px-3 py-2 text-[13px] bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-primary"
                                />
                                <input
                                    type="text"
                                    value={newToolCode}
                                    onChange={(e) => setNewToolCode(e.target.value)}
                                    placeholder="Tag / Serial # (e.g. TW-04)"
                                    className="sm:col-span-2 px-3 py-2 text-[13px] bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-primary"
                                />
                                <input
                                    type="text"
                                    value={newToolCategory}
                                    onChange={(e) => setNewToolCategory(e.target.value)}
                                    placeholder="Category (e.g. Calibration)"
                                    className="sm:col-span-2 px-3 py-2 text-[13px] bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-primary"
                                />
                                <select
                                    value={newToolStatus}
                                    onChange={(e) => setNewToolStatus(e.target.value as SpecialToolStatus)}
                                    className="sm:col-span-2 px-2.5 py-2 text-[12px] font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-primary"
                                >
                                    <option value="AVAILABLE">Available</option>
                                    <option value="CHECKED_OUT">Checked Out</option>
                                    <option value="OUT_FOR_CALIBRATION">Out for Calibration</option>
                                    <option value="DAMAGED">Damaged</option>
                                </select>
                                <button
                                    type="button"
                                    disabled={!newToolName.trim()}
                                    onClick={async () => {
                                        if (!newToolName.trim()) return;
                                        await upsertSpecialTools([{
                                            name: newToolName.trim(),
                                            code: newToolCode.trim() || undefined,
                                            category: newToolCategory.trim() || undefined,
                                            status: newToolStatus,
                                            calibrationDueDate: newToolCalDate || undefined,
                                        }]);
                                        setNewToolName('');
                                        setNewToolCode('');
                                        setNewToolCategory('');
                                        setNewToolStatus('AVAILABLE');
                                        setNewToolCalDate('');
                                        toast.success('Tool added to Master Catalog');
                                    }}
                                    className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 text-white text-[12px] font-bold hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                                >
                                    <Plus className="w-4 h-4" />
                                    Add Tool
                                </button>
                            </div>

                            {/* Tool List */}
                            <div className="space-y-2">
                                {specialTools
                                    .filter(t => {
                                        const q = toolSearch.trim().toLowerCase();
                                        if (!q) return true;
                                        return (
                                            t.name.toLowerCase().includes(q) ||
                                            (t.code && t.code.toLowerCase().includes(q)) ||
                                            (t.category && t.category.toLowerCase().includes(q))
                                        );
                                    })
                                    .map(tool => {
                                        const meta = TOOL_STATUS_META[tool.status] || TOOL_STATUS_META.AVAILABLE;
                                        return (
                                            <div
                                                key={tool.id}
                                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/70"
                                            >
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-[14px] font-bold text-slate-800">{tool.name}</span>
                                                        {tool.code && (
                                                            <span className="px-2 py-0.5 rounded-md bg-slate-200/70 text-[11px] font-bold text-slate-600">
                                                                #{tool.code}
                                                            </span>
                                                        )}
                                                        {tool.category && (
                                                            <span className="text-[11px] text-slate-400 font-medium">
                                                                • {tool.category}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {tool.checkedOutBy && tool.status === 'CHECKED_OUT' && (
                                                        <p className="text-[11px] text-amber-600 font-medium mt-0.5">
                                                            Borrowed by: {tool.checkedOutBy}
                                                        </p>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <select
                                                        value={tool.status}
                                                        onChange={(e) => {
                                                            const nextStatus = e.target.value as SpecialToolStatus;
                                                            const next = specialTools.map(item =>
                                                                item.id === tool.id ? { ...item, status: nextStatus } : item
                                                            );
                                                            saveSpecialToolsCatalog.mutate(next, {
                                                                onSuccess: () => toast.success(`Updated ${tool.name} status`),
                                                            });
                                                        }}
                                                        className={cn(
                                                            'px-3 py-1.5 rounded-xl text-[12px] font-bold border outline-none cursor-pointer',
                                                            meta.badgeClass
                                                        )}
                                                    >
                                                        <option value="AVAILABLE">Available</option>
                                                        <option value="CHECKED_OUT">Checked Out</option>
                                                        <option value="OUT_FOR_CALIBRATION">Out for Calibration</option>
                                                        <option value="DAMAGED">Damaged</option>
                                                    </select>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const next = specialTools.filter(item => item.id !== tool.id);
                                                            saveSpecialToolsCatalog.mutate(next, {
                                                                onSuccess: () => toast.success('Tool removed'),
                                                            });
                                                        }}
                                                        className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                                                        title="Delete tool"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}

                                {specialTools.length === 0 && (
                                    <div className="py-12 text-center space-y-2">
                                        <Wrench className="w-8 h-8 text-slate-300 mx-auto" />
                                        <p className="text-[14px] font-bold text-slate-700">No Special Tools in Master Catalog</p>
                                        <p className="text-[12px] text-slate-400">
                                            Add tools above or bulk upload a CSV/Excel file (columns: Tool Name, Tag #, Category, Status).
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="flex-1 py-32 flex flex-col items-center justify-center text-center space-y-6">
                    <div className="w-20 h-20 rounded-full bg-muted/50 flex items-center justify-center border border-slate-100 animate-pulse">
                        <AlertCircle className="w-10 h-10 text-slate-200" />
                    </div>
                    <div className="space-y-2">
                        <h2 className="text-xl font-bold text-slate-800">{activeTab} Hub</h2>
                        <p className="text-slate-400 max-w-[400px]">CTO Antigravity is currently implementing this maintenance configuration segment.</p>
                    </div>
                </div>
            )}

            <CreateAssetFieldModal
                isOpen={isCreateFieldModalOpen}
                onClose={() => setIsCreateFieldModalOpen(false)}
                fieldType={selectedFieldType}
                entityType="WORK_ORDER"
            />
            <CreateCustomStatusModal
                isOpen={isCreateStatusModalOpen}
                onClose={() => setIsCreateStatusModalOpen(false)}
                onCreate={(data) => createStatus.mutate(data)}
            />
            <AddCategoryModal
                isOpen={isAddCategoryModalOpen}
                onClose={() => setIsAddCategoryModalOpen(false)}
                categories={categories.data || []}
                editingCategory={editingCategory}
                onCreate={(data) => createCategory.mutate(data)}
            />
            <AddTimerModal
                isOpen={isAddTimerModalOpen}
                onClose={() => {
                    setIsAddTimerModalOpen(false);
                    setEditingTimer(null);
                }}
                editingTimer={editingTimer}
                onConfirm={(name, id) => {
                    if (id) {
                        updateTimer.mutate({ id, name });
                    } else {
                        createTimer.mutate(name);
                    }
                }}
            />
        </div>
    );
};
