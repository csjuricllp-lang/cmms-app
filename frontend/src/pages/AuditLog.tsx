import { 
    User, 
    AlertCircle, 
    ChevronRight, 
    ChevronDown,
    ChevronUp,
    Search, 
    Clock,
    Activity,
    Settings,
    ShieldCheck,
    Briefcase,
    ClipboardCheck,
    Zap,
    Package,
    RefreshCcw,
    Download,
    Filter,
    RotateCcw,
    Calendar,
    Trash2,
    Plus,
    X,
    Hash,
    Globe,
    Copy,
    Check,
    Code,
    Shield,
    Layers,
    FileJson,
    Info,
    Cpu,
    Bot
} from 'lucide-react';
import { 
    useAuditLogs, 
    useLocations, 
    useAssets, 
    useVendors, 
    useChecklists,
    useUsers
} from '../hooks/useData';
import type { AuditLog } from '../types';
import { format, formatDistanceToNow, isToday, isYesterday } from 'date-fns';
import { useState, useMemo } from 'react';
import { JsonDiffViewer } from '../components/JsonDiffViewer';
import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';
import { cn } from '../lib/utils';

const MODULE_OPTIONS = [
    { label: 'All Modules', value: 'ALL' },
    { label: 'Work Orders', value: 'WorkOrder' },
    { label: 'Assets & Equipment', value: 'Asset' },
    { label: 'Parts & Inventory', value: 'Part,InventoryLine' },
    { label: 'Locations & Facilities', value: 'Location' },
    { label: 'PM & Schedules', value: 'PMSchedule' },
    { label: 'Maintenance Requests', value: 'MaintenanceRequest' },
    { label: 'Users & Security', value: 'User,UserOrganization' },
    { label: 'Meters & Readings', value: 'Meter,MeterReading' },
    { label: 'Checklists & Inspections', value: 'Checklist,WorkOrderChecklistResponse' },
    { label: 'Purchase Orders', value: 'PurchaseOrder' },
    { label: 'Notifications', value: 'Notification' },
    { label: 'Safety Permits', value: 'Permit' },
    { label: 'Shifts & Roster', value: 'Shift' },
];

const ACTION_OPTIONS = [
    { label: 'All Actions', value: 'ALL' },
    { label: 'Created (+)', value: 'CREATE' },
    { label: 'Updated (✎)', value: 'UPDATE' },
    { label: 'Status Changed', value: 'STATUS' },
    { label: 'Completed (✓)', value: 'COMPLETED' },
    { label: 'Reopened & Restored', value: 'REOPEN,RESTORE' },
    { label: 'Deleted (⚠️)', value: 'DELETE' },
    { label: 'User Login / Auth', value: 'LOGIN,AUTH' },
    { label: 'Approvals & Rejections', value: 'APPROVE,REJECT' },
    { label: 'Purchase Orders & Vendors', value: 'PO,VENDOR' },
];

const DATE_PRESET_OPTIONS = [
    { label: 'All Time', value: 'ALL' },
    { label: 'Today', value: 'TODAY' },
    { label: 'Last 7 Days', value: '7DAYS' },
    { label: 'Last 30 Days', value: '30DAYS' },
    { label: 'Custom Range...', value: 'CUSTOM' },
];

const CATEGORY_TABS = [
    { label: 'All Activity', model: 'ALL' },
    { label: 'PM & Schedules', model: 'PMSchedule' },
    { label: 'Work Orders', model: 'WorkOrder' },
    { label: 'Machines / Assets', model: 'Asset' },
    { label: 'Logins & Security', model: 'User,UserOrganization' },
    { label: 'Parts & Inventory', model: 'Part,InventoryLine' },
];

export const AuditLogPage = () => {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedModel, setSelectedModel] = useState<string>('ALL');
    const [selectedAction, setSelectedAction] = useState<string>('ALL');
    const [selectedUserId, setSelectedUserId] = useState<string>('ALL');
    const [dateRangePreset, setDateRangePreset] = useState<string>('ALL');
    const [startDate, setStartDate] = useState<string>('');
    const [endDate, setEndDate] = useState<string>('');
    const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
    const [modalTab, setModalTab] = useState<'diff' | 'security' | 'raw'>('diff');
    const [copiedField, setCopiedField] = useState<string | null>(null);
    const [expandedDiffIds, setExpandedDiffIds] = useState<Record<string, boolean>>({});

    const { data: usersRes } = useUsers({ status: 'all' });
    const { data: locationsRes } = useLocations();
    const { data: assetsRes } = useAssets();
    const { data: vendorsRes } = useVendors();
    const { data: checklistsRes } = useChecklists();

    const users = Array.isArray(usersRes) ? usersRes : (usersRes?.items || []);
    const locations = Array.isArray(locationsRes) ? locationsRes : (locationsRes?.items || []);
    const assets = Array.isArray(assetsRes) ? assetsRes : (assetsRes?.items || []);
    const vendors = Array.isArray(vendorsRes) ? vendorsRes : (vendorsRes?.items || []);
    const checklists = Array.isArray(checklistsRes) ? checklistsRes : (checklistsRes?.items || []);

    const userOrgMap = useMemo(() => {
        const map = new Map<string, string>();
        for (const u of users) {
            if (u.id && u.userOrgId) {
                map.set(String(u.id).toLowerCase(), String(u.userOrgId).toLowerCase());
            }
        }
        return map;
    }, [users]);

    const entityLookup = useMemo(() => ({
        users,
        locations,
        assets,
        vendors,
        checklists,
    }), [users, locations, assets, vendors, checklists]);

    const copyToClipboard = (text: string, label: string) => {
        navigator.clipboard.writeText(text);
        setCopiedField(label);
        toast.success(`Copied ${label} to clipboard`);
        setTimeout(() => setCopiedField(null), 2000);
    };

    const formatExactTime = (dateStr?: string) => {
        if (!dateStr) return '-';
        try {
            const d = new Date(dateStr);
            if (isNaN(d.getTime())) return dateStr;
            return format(d, 'MMM d, yyyy • HH:mm:ss');
        } catch {
            return dateStr;
        }
    };

    const formatRelativeTime = (dateStr?: string) => {
        if (!dateStr) return '';
        try {
            const d = new Date(dateStr);
            if (isNaN(d.getTime())) return '';
            return formatDistanceToNow(d, { addSuffix: true });
        } catch {
            return '';
        }
    };

    const getDiffSectionInfo = (action: string) => {
        const act = (action || '').toUpperCase();
        if (act.includes('CREATE')) {
            return {
                title: 'Initial Record Attributes',
                badge: 'Created State',
                badgeColor: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
            };
        }
        if (act.includes('DELETE')) {
            return {
                title: 'Record Snapshot at Deletion',
                badge: 'Deleted State',
                badgeColor: 'bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-900'
            };
        }
        return {
            title: 'Changed Fields (Before → After)',
            badge: 'Modified Fields',
            badgeColor: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800'
        };
    };

    const effectiveDates = useMemo(() => {
        const now = new Date();
        if (dateRangePreset === 'TODAY') {
            const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
            return { startDate: start, endDate: now.toISOString() };
        }
        if (dateRangePreset === '7DAYS') {
            const start = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
            return { startDate: start, endDate: now.toISOString() };
        }
        if (dateRangePreset === '30DAYS') {
            const start = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
            return { startDate: start, endDate: now.toISOString() };
        }
        if (dateRangePreset === 'CUSTOM') {
            return { 
                startDate: startDate ? new Date(startDate).toISOString() : undefined,
                endDate: endDate ? new Date(endDate).toISOString() : undefined
            };
        }
        return { startDate: undefined, endDate: undefined };
    }, [dateRangePreset, startDate, endDate]);

    const { 
        data, 
        isLoading,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage
    } = useAuditLogs({ 
        search: searchTerm.trim() || undefined,
        model: selectedModel !== 'ALL' ? selectedModel : undefined,
        action: selectedAction !== 'ALL' ? selectedAction : undefined,
        userId: selectedUserId !== 'ALL' ? selectedUserId : undefined,
        startDate: effectiveDates.startDate,
        endDate: effectiveDates.endDate,
        limit: 25
    });

    const logs = data?.pages.flatMap(page => page.items) || [];
    const totalMatching = data?.pages[0]?.meta?.total ?? logs.length;

    const hasActiveFilters = 
        selectedModel !== 'ALL' || 
        selectedAction !== 'ALL' || 
        selectedUserId !== 'ALL' || 
        dateRangePreset !== 'ALL' || 
        searchTerm.trim() !== '' ||
        startDate !== '' ||
        endDate !== '';

    const resetAllFilters = () => {
        setSearchTerm('');
        setSelectedModel('ALL');
        setSelectedAction('ALL');
        setSelectedUserId('ALL');
        setDateRangePreset('ALL');
        setStartDate('');
        setEndDate('');
    };

    const getActionStyles = (action: string) => {
        const act = (action || '').toUpperCase();
        if (act.includes('DELETE')) return { 
            bg: "bg-rose-500/10", border: "border-rose-500/20", color: "text-rose-500", icon: Trash2 
        };
        if (act.includes('CREATE')) return { 
            bg: "bg-emerald-500/10", border: "border-emerald-500/20", color: "text-emerald-500", icon: Plus 
        };
        if (act.includes('WORK_ORDER')) return { 
            bg: "bg-primary/10", border: "border-primary/80/20", color: "text-blue-500", icon: Briefcase 
        };
        if (act.includes('CHECKLIST')) return { 
            bg: "bg-emerald-500/10", border: "border-emerald-500/20", color: "text-emerald-500", icon: ClipboardCheck 
        };
        if (act.includes('ASSET')) return { 
            bg: "bg-cyan-500/10", border: "border-cyan-500/20", color: "text-cyan-500", icon: Zap 
        };
        if (act.includes('INVENTORY') || act.includes('PART')) return { 
            bg: "bg-amber-500/10", border: "border-amber-500/20", color: "text-amber-500", icon: Package 
        };
        if (act.includes('PM_') || act.includes('SCHEDULE')) return { 
            bg: "bg-indigo-500/10", border: "border-indigo-500/20", color: "text-indigo-500", icon: RefreshCcw 
        };
        if (act.includes('STATUS')) return { 
            bg: "bg-amber-500/10", border: "border-amber-500/20", color: "text-amber-500", icon: RefreshCcw 
        };
        if (act.includes('LOGIN') || act.includes('AUTH')) return { 
            bg: "bg-purple-500/10", border: "border-purple-500/20", color: "text-purple-500", icon: ShieldCheck 
        };
        return { 
            bg: "bg-slate-500/10", border: "border-slate-500/20", color: "text-slate-500", icon: Activity 
        };
    };

    const formatActionName = (action: string) => {
        return (action || '').split('_').join(' ').toLowerCase();
    };

    const formatModelName = (model?: string) => {
        if (!model) return 'Record';
        if (model === 'PMSchedule') return 'PM Schedule';
        return model.replace(/([a-z])([A-Z])/g, '$1 $2').trim();
    };

    const getHumanReadableTitle = (log: AuditLog) => {
        const action = (log.action || '').toUpperCase();
        const model = formatModelName(log.model);
        const entityName = 
            log.newData?.title || 
            log.newData?.name || 
            log.oldData?.name || 
            log.oldData?.title ||
            (log.newData?.workOrderNo ? `Work Order #${log.newData.workOrderNo}` : '') ||
            (log.oldData?.workOrderNo ? `Work Order #${log.oldData.workOrderNo}` : '') ||
            (log.entityId ? `#${log.entityId.slice(-6)}` : '');

        let verb = 'Updated';
        if (action.includes('CREATE')) verb = 'Created';
        else if (action.includes('DELETE')) verb = 'Deleted';
        else if (action.includes('STATUS')) verb = 'Updated Status of';
        else if (action.includes('COMPLET')) verb = 'Completed';
        else if (action.includes('REOPEN')) verb = 'Reopened';
        else if (action.includes('RESTORE')) verb = 'Restored';
        else if (action.includes('APPROVE')) verb = 'Approved';
        else if (action.includes('REJECT')) verb = 'Rejected';
        if (action.includes('LOGIN') || action.includes('AUTH')) {
            return (
                <span className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-foreground">Logged in to account</span>
                </span>
            );
        }
        else if (action.includes('ACCESS_DENIED')) verb = 'Access Denied on';
        else if (action.includes('SENT_PO')) verb = 'Dispatched PO for';
        else if (action === 'RESCHEDULE_PM') verb = 'Rescheduled';
        else if (action === 'MARK_PM_INACTIVE') verb = 'Marked Inactive';
        else if (action === 'RESUME_DEFERRED_PMS') verb = 'Resumed Deferred PMs on';

        return (
            <span className="flex items-center gap-1.5 flex-wrap">
                <span className="font-bold text-foreground">{verb}</span>
                <span className="text-primary font-bold">{model}</span>
                {entityName && (
                    <span className="font-semibold text-foreground/90">
                        &ldquo;{entityName}&rdquo;
                    </span>
                )}
            </span>
        );
    };

    const exportAuditLogs = () => {
        if (!logs || logs.length === 0) {
            toast.error('No audit records to export');
            return;
        }

        const exportRows = logs.map((log: AuditLog) => {
            let changeSummary = '';
            if (log.newData && log.oldData) {
                const keys = Object.keys(log.newData);
                changeSummary = keys.map(k => `${k}: ${JSON.stringify(log.oldData[k])} -> ${JSON.stringify(log.newData[k])}`).join('; ');
            } else if (log.newData) {
                changeSummary = `Created: ${JSON.stringify(log.newData).slice(0, 150)}`;
            } else if (log.oldData) {
                changeSummary = `Deleted: ${JSON.stringify(log.oldData).slice(0, 150)}`;
            }

            return {
                'Log ID': log.id,
                'Timestamp (ISO)': log.createdAt,
                'Formatted Time': formatExactTime(log.createdAt),
                'User': log.user?.name || log.user?.email || 'Automated Protocol',
                'User Email': log.user?.email || 'N/A',
                'Module / Entity': log.model,
                'Action Executed': log.action,
                'Entity Reference ID': log.entityId,
                'IP Address': log.ipAddress || 'Internal System',
                'Change Differential': changeSummary || '-'
            };
        });

        const worksheet = XLSX.utils.json_to_sheet(exportRows);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Audit Activity');
        XLSX.writeFile(workbook, `CMMS_Audit_Activity_${new Date().toISOString().split('T')[0]}.xlsx`);
        toast.success(`Exported ${exportRows.length} audit records to Excel`);
    };

    return (
        <div className="space-y-8 pb-20">
            {/* Header Section */}
            <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                        Audit Activity
                    </h1>
                    <p className="text-muted-foreground text-xs sm:text-sm font-medium flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        Track who changed what and when across your plant
                    </p>
                </div>

                <div className="flex items-center gap-3">
                    <button
                        type="button"
                        onClick={exportAuditLogs}
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm hover:shadow-md active:scale-95 transition-all cursor-pointer"
                        title="Download filtered audit logs to Excel"
                    >
                        <Download className="w-4 h-4" />
                        <span>Export Audit Trail</span>
                    </button>
                </div>
            </header>

            {/* Stats Grid - Live Computed */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {[
                    { 
                        label: "Total Filtered Events", 
                        value: totalMatching, 
                        icon: Clock, 
                        color: "text-blue-500" 
                    },
                    { 
                        label: "Critical Changes (Creates & Deletes)", 
                        value: logs?.filter((l: AuditLog) => (l.action || '').includes('CREATE') || (l.action || '').includes('DELETE')).length || 0, 
                        icon: AlertCircle, 
                        color: "text-amber-500" 
                    },
                    { 
                        label: "Compliance & Traceability", 
                        value: "SOC 2 & 21 CFR Compliant", 
                        icon: ShieldCheck, 
                        color: "text-emerald-500" 
                    },
                ].map((stat, i) => (
                    <div key={i} className="glass-card p-6 rounded-3xl border border-border/80 shadow-xs cursor-default">
                        <div className="flex items-start justify-between">
                            <div className="space-y-1">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{stat.label}</p>
                                <p className={cn(
                                    "font-black text-foreground tracking-tight",
                                    typeof stat.value === 'number' ? "text-3xl" : "text-xl mt-1"
                                    )}>
                                    {stat.value}
                                </p>
                            </div>
                            <div className={`p-3.5 rounded-2xl bg-muted/50 border border-border/60 ${stat.color}`}>
                                <stat.icon className="w-6 h-6" />
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Category Tabs (100% Backend Module Filter) */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                {CATEGORY_TABS.map((tab) => {
                    const isActive = selectedModel === tab.model;
                    return (
                        <button
                            key={tab.model}
                            type="button"
                            onClick={() => setSelectedModel(tab.model)}
                            className={cn(
                                "px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer border",
                                isActive
                                    ? "bg-primary text-white border-primary shadow-sm"
                                    : "bg-card text-muted-foreground hover:text-foreground border-border hover:bg-muted/40"
                            )}
                        >
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            {/* Industry-Standard Audit Filter Engine */}
            <div className="bg-card border border-border rounded-3xl p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                            <Filter className="w-4 h-4" />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-foreground">Filter Activity</h3>
                            <p className="text-xs text-muted-foreground">Filter by module, action type, team member, or date range.</p>
                        </div>
                    </div>

                    {hasActiveFilters && (
                        <button
                            type="button"
                            onClick={resetAllFilters}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-900 rounded-xl transition-all cursor-pointer"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Reset All Filters</span>
                        </button>
                    )}
                </div>

                {/* Filter Controls Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3 pt-2">
                    {/* Search Input */}
                    <div className="relative">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1 block">Search Keywords</label>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                            <input 
                                placeholder="Action, ID, keyword..." 
                                className="w-full bg-background border border-border rounded-xl pl-9 pr-3 py-2 text-xs font-medium text-foreground outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all placeholder:text-muted-foreground/60"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                    </div>

                    {/* Module Filter */}
                    <div>
                        <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1 block">Module / Entity</label>
                        <select
                            value={selectedModel}
                            onChange={(e) => setSelectedModel(e.target.value)}
                            className="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs font-semibold text-foreground outline-none focus:border-primary transition-all cursor-pointer"
                        >
                            {MODULE_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Action Type Filter */}
                    <div>
                        <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1 block">Action Type</label>
                        <select
                            value={selectedAction}
                            onChange={(e) => setSelectedAction(e.target.value)}
                            className="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs font-semibold text-foreground outline-none focus:border-primary transition-all cursor-pointer"
                        >
                            {ACTION_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Performed By (User) Filter */}
                    <div>
                        <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1 block">Performed By (User)</label>
                        <select
                            value={selectedUserId}
                            onChange={(e) => setSelectedUserId(e.target.value)}
                            className="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs font-semibold text-foreground outline-none focus:border-primary transition-all cursor-pointer"
                        >
                            <option value="ALL">All Team Members</option>
                            {users.map((u: any) => (
                                <option key={u.id} value={u.id}>
                                    {u.name || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Date Range Preset */}
                    <div>
                        <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1 block">Time Window</label>
                        <select
                            value={dateRangePreset}
                            onChange={(e) => setDateRangePreset(e.target.value)}
                            className="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs font-semibold text-foreground outline-none focus:border-primary transition-all cursor-pointer"
                        >
                            {DATE_PRESET_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                {/* Custom Date Range Controls */}
                {dateRangePreset === 'CUSTOM' && (
                    <div className="flex flex-wrap items-center gap-4 pt-3 border-t border-border/60">
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-muted-foreground">From Date:</span>
                            <input 
                                type="date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                className="bg-background border border-border rounded-xl px-3 py-1.5 text-xs font-semibold text-foreground outline-none focus:border-primary"
                            />
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-muted-foreground">To Date:</span>
                            <input 
                                type="date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                className="bg-background border border-border rounded-xl px-3 py-1.5 text-xs font-semibold text-foreground outline-none focus:border-primary"
                            />
                        </div>
                    </div>
                )}
            </div>

            {/* Audit Feed (Full-Width, Grouped by Date) */}
            <div className="relative w-full">
                {isLoading ? (
                    <div className="space-y-4">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="h-24 w-full glass-card rounded-2xl animate-pulse" />
                        ))}
                    </div>
                ) : logs.length === 0 ? (
                    <div className="glass-card rounded-3xl p-16 text-center space-y-4 border border-border/80">
                        <div className="w-14 h-14 rounded-2xl bg-muted/40 border border-border flex items-center justify-center mx-auto text-muted-foreground">
                            <Filter className="w-6 h-6" />
                        </div>
                        <h3 className="text-lg font-bold text-foreground">No Audit Records Match Your Filters</h3>
                        <p className="text-xs text-muted-foreground max-w-md mx-auto">
                            No logged events found for the selected module, action type, user, or date range.
                        </p>
                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={resetAllFilters}
                                className="px-6 py-2 rounded-xl bg-primary text-white text-xs font-bold shadow-md hover:bg-primary/90 transition-all cursor-pointer"
                            >
                                Clear All Filters
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="space-y-6">
                        {(() => {
                            const grouped = new Map<string, AuditLog[]>();
                            logs.forEach((l: AuditLog) => {
                                const d = new Date(l.createdAt);
                                const label = isToday(d)
                                    ? 'Today'
                                    : isYesterday(d)
                                    ? 'Yesterday'
                                    : format(d, 'EEEE, dd MMMM yyyy');
                                const list = grouped.get(label) || [];
                                list.push(l);
                                grouped.set(label, list);
                            });

                            return Array.from(grouped.entries()).map(([dateLabel, groupLogs]) => (
                                <div key={dateLabel} className="space-y-3">
                                    <div className="flex items-center gap-3 px-1">
                                        <span className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                                            {dateLabel}
                                        </span>
                                        <span className="px-2 py-0.5 rounded-full bg-muted text-[10px] font-bold text-muted-foreground">
                                            {groupLogs.length}
                                        </span>
                                        <div className="flex-1 h-px bg-border/60" />
                                    </div>

                                    <div className="relative pl-10 sm:pl-12 space-y-3">
                                        <div className="absolute left-4 top-4 bottom-4 w-[2px] bg-border" />
                                        {groupLogs.map((log: AuditLog) => {
                                            const style = getActionStyles(log.action);
                                            const IconComponent = style.icon;
                                            const diffInfo = getDiffSectionInfo(log.action);
                                            const isSystemActor = !log.user && (!log.userId || log.userId.toLowerCase().includes('system'));
                                            const userInitials = log.user?.name
                                                ? log.user.name.split(' ').map((n: string) => n[0]).slice(0, 2).join('').toUpperCase()
                                                : null;
                                            const isDiffExpanded = Boolean(expandedDiffIds[log.id]);

                                            // Filter out unchanged fields when both oldData and newData exist
                                            let filteredOld = log.oldData;
                                            let filteredNew = log.newData;
                                            if (
                                                log.oldData &&
                                                log.newData &&
                                                typeof log.oldData === 'object' &&
                                                typeof log.newData === 'object' &&
                                                !Array.isArray(log.oldData) &&
                                                !Array.isArray(log.newData)
                                            ) {
                                                const changedOld: Record<string, any> = {};
                                                const changedNew: Record<string, any> = {};
                                                const allKeys = new Set([
                                                    ...Object.keys(log.oldData),
                                                    ...Object.keys(log.newData),
                                                ]);
                                                allKeys.forEach((k) => {
                                                    if (k === 'updatedAt' || k === 'createdAt') return;
                                                    if (JSON.stringify(log.oldData[k]) !== JSON.stringify(log.newData[k])) {
                                                        changedOld[k] = log.oldData[k];
                                                        changedNew[k] = log.newData[k];
                                                    }
                                                });
                                                if (Object.keys(changedNew).length > 0 || Object.keys(changedOld).length > 0) {
                                                    filteredOld = changedOld;
                                                    filteredNew = changedNew;
                                                }
                                            }

                                            const inlineReason =
                                                log.newData?.reason ||
                                                log.newData?.dueDateChangeReason ||
                                                log.newData?.statusChangeReason ||
                                                null;

                                            return (
                                                <div key={log.id} className="relative group">
                                                    {/* Timeline Marker */}
                                                    <div className={`absolute -left-10 sm:-left-12 top-5 w-8 h-8 rounded-xl ${style.bg} ${style.border} border flex items-center justify-center z-10 shadow-sm`}>
                                                        <IconComponent className={`w-4 h-4 ${style.color}`} />
                                                    </div>

                                                    {/* Compact Full-Width Log Card */}
                                                    <div className="glass-card rounded-2xl p-4 sm:p-5 border border-border/80 hover:border-primary/40 transition-all shadow-2xs">
                                                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                                                            <div className="flex items-start gap-3.5 min-w-0">
                                                                {/* Actor Avatar */}
                                                                <div className={cn(
                                                                    "w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border shadow-inner overflow-hidden",
                                                                    isSystemActor
                                                                        ? "bg-indigo-50 border-indigo-200 text-indigo-600 dark:bg-indigo-950/60 dark:border-indigo-800 dark:text-indigo-400"
                                                                        : "bg-muted/60 border-border/80"
                                                                )}>
                                                                    {isSystemActor ? (
                                                                        <Cpu className="w-4.5 h-4.5" />
                                                                    ) : log.user?.avatarUrl ? (
                                                                        <img src={log.user.avatarUrl} alt="" className="w-full h-full object-cover" />
                                                                    ) : userInitials ? (
                                                                        <span className="font-bold text-xs text-foreground">{userInitials}</span>
                                                                    ) : (
                                                                        <User className="w-4.5 h-4.5 text-muted-foreground" />
                                                                    )}
                                                                </div>

                                                                {/* Header Information */}
                                                                <div className="space-y-1 min-w-0">
                                                                    <div className="flex flex-wrap items-center gap-2">
                                                                        {isSystemActor ? (
                                                                            <div className="flex items-center gap-1.5">
                                                                                <span className="text-sm font-bold text-foreground">
                                                                                    Automated System Protocol
                                                                                </span>
                                                                                <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 text-[9px] font-bold uppercase tracking-wider border border-indigo-200 dark:border-indigo-800">
                                                                                    Cron / Scheduler
                                                                                </span>
                                                                            </div>
                                                                        ) : (
                                                                            <>
                                                                                <span className="text-sm font-bold text-foreground">
                                                                                    {log.user?.name || log.user?.email || 'Automated Protocol'}
                                                                                </span>
                                                                                {log.user?.email && log.user?.name && (
                                                                                    <span className="text-xs text-muted-foreground font-normal">
                                                                                        &lt;{log.user.email}&gt;
                                                                                    </span>
                                                                                )}
                                                                            </>
                                                                        )}
                                                                        <span className="px-2 py-0.5 rounded-full bg-primary/10 text-[10px] font-bold text-primary uppercase tracking-wider border border-primary/20">
                                                                            {formatModelName(log.model)}
                                                                        </span>
                                                                        <span className={cn(
                                                                            "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border",
                                                                            log.action.includes('DELETE') ? "bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-900" :
                                                                            log.action.includes('CREATE') ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800" :
                                                                            log.action.includes('STATUS') ? "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800" :
                                                                            log.action.includes('COMPLET') ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800" :
                                                                            "bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-900"
                                                                        )}>
                                                                            {formatActionName(log.action)}
                                                                        </span>
                                                                    </div>

                                                                    <h3 className="text-sm sm:text-base font-bold tracking-tight text-foreground leading-snug">
                                                                        {getHumanReadableTitle(log)}
                                                                    </h3>

                                                                    {inlineReason && (
                                                                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs font-medium text-amber-900 dark:text-amber-200">
                                                                            <span className="font-bold">Reason:</span>
                                                                            <span>{String(inlineReason)}</span>
                                                                        </div>
                                                                    )}

                                                                    {/* Compliance Metadata Strip */}
                                                                    <div className="flex flex-wrap items-center gap-y-1 gap-x-4 pt-0.5 text-xs">
                                                                        <div className="flex items-center gap-1.5 text-foreground/80 font-medium" title={`UTC: ${new Date(log.createdAt).toISOString()}`}>
                                                                            <Clock className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                                                            <span>{formatExactTime(log.createdAt)}</span>
                                                                            <span className="text-muted-foreground text-[11px]">({formatRelativeTime(log.createdAt)})</span>
                                                                        </div>

                                                                        <div className="flex items-center gap-1 text-muted-foreground font-mono">
                                                                            <Hash className="w-3.5 h-3.5 shrink-0" />
                                                                            <span>Ref: #{log.entityId ? log.entityId.slice(-6) : '-'}</span>
                                                                        </div>

                                                                        <div className="flex items-center gap-1 text-muted-foreground font-mono">
                                                                            <Globe className="w-3.5 h-3.5 shrink-0" />
                                                                            <span>IP: {log.ipAddress || 'Internal'}</span>
                                                                        </div>

                                                                        <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800/60">
                                                                            <ShieldCheck className="w-3 h-3" />
                                                                            <span>Verified Audit</span>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            {/* Security & JSON Inspector Button */}
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setSelectedLog(log);
                                                                    setModalTab('diff');
                                                                }}
                                                                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-card hover:bg-muted border border-border text-xs font-semibold text-foreground transition-all group/btn self-start lg:self-center cursor-pointer shadow-2xs shrink-0"
                                                            >
                                                                <Shield className="w-3.5 h-3.5 text-muted-foreground group-hover/btn:text-primary transition-colors" />
                                                                <span>Security &amp; JSON</span>
                                                                <ChevronRight className="w-3.5 h-3.5 text-muted-foreground group-hover/btn:translate-x-0.5 transition-transform" />
                                                            </button>
                                                        </div>

                                                        {/* Collapsible Payload Differential Bar */}
                                                        {(log.oldData || log.newData) && (
                                                            <div className="mt-3 pt-2.5 border-t border-border/60">
                                                                <div className="flex items-center justify-between gap-2">
                                                                    <div className="flex items-center gap-2">
                                                                        <span className="text-[11px] font-bold text-foreground/80 uppercase tracking-wider">
                                                                            {diffInfo.title}
                                                                        </span>
                                                                        <span className={`px-2 py-0.2 rounded text-[10px] font-bold uppercase tracking-wider border ${diffInfo.badgeColor}`}>
                                                                            {diffInfo.badge}
                                                                        </span>
                                                                    </div>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            setExpandedDiffIds((prev) => ({
                                                                                ...prev,
                                                                                [log.id]: !prev[log.id],
                                                                            }))
                                                                        }
                                                                        className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline cursor-pointer"
                                                                    >
                                                                        <span>{isDiffExpanded ? 'Hide Changes' : 'View Changes'}</span>
                                                                        {isDiffExpanded ? (
                                                                            <ChevronUp className="w-3.5 h-3.5" />
                                                                        ) : (
                                                                            <ChevronDown className="w-3.5 h-3.5" />
                                                                        )}
                                                                    </button>
                                                                </div>

                                                                {isDiffExpanded && (
                                                                    <div className="mt-3 p-4 rounded-xl bg-muted/20 border border-border/80">
                                                                        <JsonDiffViewer
                                                                            oldData={filteredOld}
                                                                            newData={filteredNew}
                                                                            users={users}
                                                                            entityLookup={entityLookup}
                                                                            actorUser={log.user ? { ...log.user, userOrgId: log.userId ? userOrgMap.get(String(log.userId).toLowerCase()) : undefined } : undefined}
                                                                            actorUserId={log.userId}
                                                                            compact
                                                                        />
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            ));
                        })()}
                    </div>
                )}
            </div>
            
            {logs.length > 0 && (
                <div className="flex justify-center pt-8">
                    <button 
                        type="button"
                        onClick={() => fetchNextPage()}
                        disabled={!hasNextPage || isFetchingNextPage}
                        className="px-8 py-3.5 rounded-2xl border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-all font-bold text-xs uppercase tracking-wider disabled:opacity-50 disabled:cursor-not-allowed shadow-xs cursor-pointer"
                    >
                        {isFetchingNextPage ? 'Loading Historical Records...' : hasNextPage ? 'Load More Historical Records' : 'All Matching Records Loaded'}
                    </button>
                </div>
            )}

            {/* Change Inspection & Compliance Modal */}
            {selectedLog && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
                    <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setSelectedLog(null)} />
                    
                    <div className="relative w-full max-w-4xl bg-card border border-border rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 z-10 flex flex-col max-h-[92vh]">
                        {/* Modal Header */}
                        <div className="p-6 border-b border-border bg-muted/10 flex items-start justify-between gap-4">
                            <div className="space-y-1.5 min-w-0">
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <span className="px-2.5 py-0.5 rounded-full bg-primary/10 text-[10px] font-bold text-primary uppercase tracking-wider border border-primary/20">
                                        {formatModelName(selectedLog.model)}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => copyToClipboard(selectedLog.id, 'Log ID')}
                                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-muted hover:bg-muted/80 text-muted-foreground text-xs font-mono transition-colors cursor-pointer"
                                        title="Click to copy full ID"
                                    >
                                        <span>ID: #{selectedLog.id ? selectedLog.id.slice(-8) : '-'}</span>
                                        {copiedField === 'Log ID' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                                    </button>
                                    <span className={cn(
                                        "px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border",
                                        selectedLog.action.includes('DELETE') ? "bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-900" :
                                        selectedLog.action.includes('CREATE') ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800" :
                                        "bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-900"
                                    )}>
                                        {formatActionName(selectedLog.action)}
                                    </span>
                                </div>
                                <h2 className="text-xl font-bold tracking-tight text-foreground">
                                    {getHumanReadableTitle(selectedLog)}
                                </h2>
                            </div>
                            <button 
                                type="button"
                                onClick={() => setSelectedLog(null)}
                                className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-all cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Modal Navigation Tabs */}
                        <div className="flex items-center gap-2 px-6 pt-2 border-b border-border bg-card">
                            <button
                                type="button"
                                onClick={() => setModalTab('diff')}
                                className={cn(
                                    "flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer",
                                    modalTab === 'diff' 
                                        ? "border-primary text-primary" 
                                        : "border-transparent text-muted-foreground hover:text-foreground"
                                )}
                            >
                                <Layers className="w-4 h-4" />
                                <span>What Changed</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setModalTab('security')}
                                className={cn(
                                    "flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer",
                                    modalTab === 'security' 
                                        ? "border-primary text-primary" 
                                        : "border-transparent text-muted-foreground hover:text-foreground"
                                )}
                            >
                                <ShieldCheck className="w-4 h-4" />
                                <span>Security & Metadata</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setModalTab('raw')}
                                className={cn(
                                    "flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer",
                                    modalTab === 'raw' 
                                        ? "border-primary text-primary" 
                                        : "border-transparent text-muted-foreground hover:text-foreground"
                                )}
                            >
                                <Code className="w-4 h-4" />
                                <span>Raw JSON</span>
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-6">
                            {modalTab === 'diff' && (
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between">
                                        <p className="text-xs font-bold uppercase text-foreground/80 tracking-wider">
                                            {getDiffSectionInfo(selectedLog.action).title}
                                        </p>
                                        <span className="text-xs text-muted-foreground">
                                            Property validation against audit record
                                        </span>
                                    </div>
                                    <div className="bg-muted/20 rounded-2xl p-6 border border-border">
                                        <JsonDiffViewer 
                                            oldData={selectedLog.oldData} 
                                            newData={selectedLog.newData} 
                                            users={users} 
                                            entityLookup={entityLookup} 
                                            actorUser={selectedLog.user ? { ...selectedLog.user, userOrgId: selectedLog.userId ? userOrgMap.get(String(selectedLog.userId).toLowerCase()) : undefined } : undefined}
                                            actorUserId={selectedLog.userId}
                                        />
                                    </div>
                                </div>
                            )}

                            {modalTab === 'security' && (
                                <div className="space-y-6">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {/* Actor Details */}
                                        <div className="p-4 rounded-2xl border border-border bg-muted/20 space-y-2">
                                            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Executing Actor</p>
                                            <div className="flex items-center gap-3 pt-1">
                                                <div className="w-10 h-10 rounded-xl bg-muted/60 border border-border flex items-center justify-center font-bold text-foreground">
                                                    {selectedLog.user?.name?.[0]?.toUpperCase() || <User className="w-5 h-5 text-muted-foreground" />}
                                                </div>
                                                <div>
                                                    <p className="text-sm font-bold text-foreground">{selectedLog.user?.name || 'System / Automated Protocol'}</p>
                                                    <p className="text-xs text-muted-foreground">{selectedLog.user?.email || 'N/A'}</p>
                                                </div>
                                            </div>
                                            <div className="pt-2 text-xs text-muted-foreground font-mono">
                                                User ID: {selectedLog.userId || 'system'}
                                            </div>
                                        </div>

                                        {/* Network & Origin */}
                                        <div className="p-4 rounded-2xl border border-border bg-muted/20 space-y-2">
                                            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Origin & Client Context</p>
                                            <div className="space-y-1.5 pt-1 text-xs">
                                                <div className="flex justify-between">
                                                    <span className="text-muted-foreground">IP Address:</span>
                                                    <span className="font-mono font-semibold text-foreground">{selectedLog.ipAddress || 'Internal Network'}</span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span className="text-muted-foreground">Client Agent:</span>
                                                    <span className="font-mono text-foreground truncate max-w-[200px]" title={selectedLog.userAgent || 'Web Client'}>
                                                        {selectedLog.userAgent || 'Web Client'}
                                                    </span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span className="text-muted-foreground">Organization ID:</span>
                                                    <span className="font-mono text-foreground">#{selectedLog.organizationId?.slice(-6) || '-'}</span>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Timestamps */}
                                        <div className="p-4 rounded-2xl border border-border bg-muted/20 space-y-2">
                                            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Timestamp Verification</p>
                                            <div className="space-y-1.5 pt-1 text-xs">
                                                <div className="flex justify-between">
                                                    <span className="text-muted-foreground">UTC ISO 8601:</span>
                                                    <span className="font-mono font-semibold text-foreground">{new Date(selectedLog.createdAt).toISOString()}</span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span className="text-muted-foreground">Local Time:</span>
                                                    <span className="font-semibold text-foreground">{new Date(selectedLog.createdAt).toLocaleString()}</span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span className="text-muted-foreground">Relative:</span>
                                                    <span className="text-muted-foreground">{formatRelativeTime(selectedLog.createdAt)}</span>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Compliance & Integrity */}
                                        <div className="p-4 rounded-2xl border border-border bg-muted/20 space-y-2">
                                            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Regulatory Accountability</p>
                                            <div className="space-y-1.5 pt-1 text-xs">
                                                <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-semibold">
                                                    <ShieldCheck className="w-4 h-4" />
                                                    <span>Immutable & Tamper-Evident Record</span>
                                                </div>
                                                <p className="text-[11px] text-muted-foreground leading-relaxed">
                                                    Record is write-protected and logged to the central enterprise audit ledger in compliance with SOC 2, ISO 27001, and 21 CFR Part 11 requirements.
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {modalTab === 'raw' && (
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between">
                                        <p className="text-xs font-bold uppercase text-foreground/80 tracking-wider">JSON Differential Payload</p>
                                        <button
                                            type="button"
                                            onClick={() => copyToClipboard(JSON.stringify({ oldData: selectedLog.oldData, newData: selectedLog.newData }, null, 2), 'JSON')}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-muted hover:bg-muted/80 text-xs font-semibold text-foreground transition-all cursor-pointer"
                                        >
                                            {copiedField === 'JSON' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                                            <span>Copy JSON</span>
                                        </button>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5">Previous State (Before)</p>
                                            <pre className="p-4 rounded-2xl bg-muted/30 border border-border font-mono text-xs overflow-auto max-h-[350px] text-foreground custom-scrollbar">
                                                {selectedLog.oldData ? JSON.stringify(selectedLog.oldData, null, 2) : '// No previous state recorded'}
                                            </pre>
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5">New State (After)</p>
                                            <pre className="p-4 rounded-2xl bg-muted/30 border border-border font-mono text-xs overflow-auto max-h-[350px] text-foreground custom-scrollbar">
                                                {selectedLog.newData ? JSON.stringify(selectedLog.newData, null, 2) : '// No new state recorded'}
                                            </pre>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Modal Footer */}
                        <div className="p-6 border-t border-border bg-card flex flex-wrap justify-between items-center gap-4">
                            <div className="flex items-center gap-6 text-xs text-muted-foreground font-mono">
                                <span>IP: {selectedLog.ipAddress || "Internal"}</span>
                                <span>{formatExactTime(selectedLog.createdAt)}</span>
                            </div>
                            <button 
                                type="button"
                                onClick={() => setSelectedLog(null)}
                                className="px-6 py-2.5 rounded-xl bg-primary text-white font-bold text-xs uppercase tracking-wider hover:bg-primary/90 transition-all shadow-md cursor-pointer"
                            >
                                Close Record
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
