import { useState, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams, useNavigate, useParams } from 'react-router-dom';
import {
    Search,
    Plus,
    ChevronDown,
    ArrowUpDown,
    ArrowUp,
    ArrowDown,
    Columns,
    RefreshCcw,
    Calendar,
    ClipboardList,
    Check,
    X,
    X as XIcon,
    Trash2,
    Printer,
    Share2,
    List,
    LayoutGrid,
    Users,
    MapPin,
    MoreVertical,
    Box,
    Link2,
    ChevronLeft,
    ChevronRight,
    Workflow,
    Download,
    Upload,
    TrendingUp,
    Star,
    MoreHorizontal,
    Clock,
    Timer,
    UserCircle,
    SlidersHorizontal,
    Flag,
    Activity,
    CalendarClock,
    ShieldAlert,
    ShieldCheck,
    Archive,
    Layout,
    Pin,
    GripVertical,
    RotateCcw,
    Layers,
    Shield,
    Tag
} from 'lucide-react';
import { 
    DndContext, 
    useDraggable, 
    useDroppable, 
    PointerSensor, 
    useSensor, 
    useSensors,
    closestCorners,
    type DragEndEvent
} from '@dnd-kit/core';
import { useWorkOrders } from '../hooks/useWorkOrders';
import { useWorkOrderSettings } from '../hooks/useWorkOrderSettings';
import { useFailureCodes } from '../hooks/useFailureCodes';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import { useUserRole } from '../hooks/useUserRole';
import { api } from '../lib/api';
import { useUsers, useLocations, useSavedViews, useAssets, useDepartments, useTeams, useCategories } from '../hooks/useData';
import { DEFAULT_REQUEST_PROGRESS_OPTIONS, getProgressBadgeClass } from '../lib/requestProgress';
import * as XLSX from 'xlsx';
import { type WorkOrderSync } from '../lib/db';
import { cn, toLocalDateKey } from '../lib/utils';
import { formatRequestCode } from '../lib/requestNumber';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'react-hot-toast';
import { DebouncedSearchInput } from '../components/DebouncedSearchInput';
import { QRScannerModal } from '../components/QRScannerModal';
import { useThemeStore } from '../store/useThemeStore';
import { CreateWorkOrderModal } from '../components/CreateWorkOrderModal';
import { AdvancedFiltersModal } from '../components/AdvancedFiltersModal';
import { WorkOrderFiltersModal } from '../components/WorkOrderFiltersModal';
import { WorkOrderDetailModal } from '../components/WorkOrderDetailModal';
import AddTimeModal from '../components/AddTimeModal';
import { EmptyState } from '../components/EmptyState';
import { ConfirmationModal } from '../components/ConfirmationModal';
import { RescheduleJobCardModal } from '../components/RescheduleJobCardModal';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { MobileWorkOrders } from './MobileWorkOrders';

// --- TYPES ---
interface FilterDropdownProps {
    label: string;
    icon: React.ElementType;
    isOpen: boolean;
    onToggle: () => void;
    children: React.ReactNode;
    badgeValue?: number;
    color?: string;
    onApply?: () => void;
    onCancel?: () => void;
    onClear?: () => void;
}

// --- HELPER COMPONENTS ---

const getThemeClasses = (color: string, isActive: boolean) => {
    switch (color) {
        case 'amber':
            return isActive 
                ? "bg-amber-500/15 border-amber-500/30 text-amber-600 hover:bg-amber-500/25 shadow-[0_0_15px_rgba(245,158,11,0.15)]"
                : "bg-amber-500/5 border-amber-500/10 text-amber-600/70 hover:bg-amber-500/10";
        case 'emerald':
            return isActive 
                ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-600 hover:bg-emerald-500/25 shadow-[0_0_15px_rgba(16,185,129,0.15)]"
                : "bg-emerald-500/5 border-emerald-500/10 text-emerald-600/70 hover:bg-emerald-500/10";
        case 'cyan':
            return isActive 
                ? "bg-cyan-500/15 border-cyan-500/30 text-cyan-600 hover:bg-cyan-500/25 shadow-[0_0_15px_rgba(6,182,212,0.15)]"
                : "bg-cyan-500/5 border-cyan-500/10 text-cyan-600/70 hover:bg-cyan-500/10";
        case 'rose':
            return isActive 
                ? "bg-rose-500/15 border-rose-500/30 text-rose-600 hover:bg-rose-500/25 shadow-[0_0_15px_rgba(244,63,94,0.15)]"
                : "bg-rose-500/5 border-rose-500/10 text-rose-600/70 hover:bg-rose-500/10";
        case 'indigo':
            return isActive 
                ? "bg-primary/80/15 border-primary/80/30 text-primary hover:bg-primary/80/25 shadow-[0_0_15px_rgba(99,102,241,0.15)]"
                : "bg-primary/80/5 border-primary/80/10 text-primary/70 hover:bg-primary/80/10";
        case 'violet':
            return isActive 
                ? "bg-primary/80/15 border-violet-500/30 text-primary hover:bg-primary/80/25 shadow-[0_0_15px_rgba(139,92,246,0.15)]"
                : "bg-primary/80/5 border-violet-500/10 text-primary/70 hover:bg-primary/80/10";
        case 'pink':
            return isActive 
                ? "bg-pink-500/15 border-pink-500/30 text-pink-600 hover:bg-pink-500/25 shadow-[0_0_15px_rgba(236,72,153,0.15)]"
                : "bg-pink-500/5 border-pink-500/10 text-pink-600/70 hover:bg-pink-500/10";
        case 'primary':
        default:
            return isActive 
                ? "bg-primary/15 border-primary/30 text-primary hover:bg-primary/25 shadow-[0_0_15px_hsla(var(--primary-raw)/0.15)]"
                : "bg-primary/5 border-primary/10 text-primary/70 hover:bg-primary/10";
    }
};

const FilterDropdown = ({ label, icon: Icon, isOpen, onToggle, children, badgeValue, color = "primary", onApply, onCancel, onClear }: FilterDropdownProps) => {
    const buttonRef = useRef<HTMLButtonElement>(null);
    const [coords, setCoords] = useState({ top: 0, left: 0 });

    useEffect(() => {
        if (isOpen && buttonRef.current) {
            const rect = buttonRef.current.getBoundingClientRect();
            let left = rect.left;
            const dropdownWidth = 256; // w-64 is 256px
            if (left + dropdownWidth > window.innerWidth) {
                left = window.innerWidth - dropdownWidth - 16;
            }
            if (left < 16) {
                left = 16;
            }
            setCoords({
                top: rect.bottom,
                left: left
            });
        }
    }, [isOpen]);

    return (
        <div className="relative pointer-events-auto">
            <button
                ref={buttonRef}
                onClick={onToggle}
                className={cn(
                    "flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-black transition-all border shrink-0",
                    getThemeClasses(color, !!(badgeValue && badgeValue > 0))
                )}
            >
                <Icon className="w-4 h-4 opacity-50" />
                <span className="whitespace-nowrap">{label}{badgeValue && badgeValue > 0 ? ` (${badgeValue})` : ''}</span>
                <ChevronDown className={cn("w-4 h-4 opacity-50 transition-transform", isOpen && "rotate-180")} />
            </button>

            {isOpen && createPortal(
                <>
                    <div className="fixed inset-0 z-[110]" onClick={onToggle} />
                    <div 
                        className="fixed w-64 popover-solid rounded-2xl z-[120] overflow-hidden shadow-2xl animate-in fade-in slide-in-from-top-2 duration-200"
                        style={{
                            top: `${coords.top + 8}px`,
                            left: `${coords.left}px`,
                        }}
                    >
                        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-50 bg-card">
                            <span className="text-[15px] font-black text-foreground">{label}</span>
                            <button onClick={onToggle} className="p-1.5 hover:bg-muted rounded-lg transition-colors text-slate-400">
                                <XIcon className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="bg-card">
                            {children}
                        </div>
                        <div className="flex items-center justify-between px-4 py-3 bg-card border-t border-slate-100">
                            <div>
                                {onClear && (
                                    <button 
                                        onClick={onClear}
                                        className="text-[13px] font-bold text-slate-400 hover:text-slate-600 transition-colors"
                                    >
                                        Clear
                                    </button>
                                )}
                            </div>
                            <div className="flex items-center gap-2">
                                <button 
                                    onClick={onCancel}
                                    className="px-3.5 py-1.5 border border-border bg-card hover:bg-transparent text-[12px] font-bold text-foreground/90 rounded-lg transition-colors"
                                >
                                    Cancel
                                </button>
                                <button 
                                    onClick={onApply}
                                    className="px-4 py-1.5 bg-primary hover:bg-primary/90 text-white text-[12px] font-black rounded-lg shadow-sm transition-all active:scale-95"
                                >
                                    Save
                                </button>
                            </div>
                        </div>
                    </div>
                </>,
                document.body
            )}
        </div>
    );
};

const KanbanCard = ({ order, jobNumber, onClick, onAddTime }: { order: WorkOrderSync, jobNumber: string, onClick: () => void, onAddTime: () => void }) => {
    const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
        id: order.id,
    });

    const style = transform ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
        zIndex: 100,
    } : undefined;

    const checklistItems = order.checklist?.items || [];
    const completedCount = checklistItems.filter((i: any) => i.isCompleted).length;
    const totalCount = checklistItems.length;

    const isFinished = ['Complete', 'COMPLETED', 'COMPLETE', 'Closed', 'CLOSED', 'Cancelled', 'CANCELLED'].includes(String(order.status));
    const isOverdue = !isFinished && !!order.dueDate && new Date(order.dueDate).getTime() < Date.now();
    const location: any = (order as any).location;
    const locationLabel = (typeof location === 'object' && location?.name) || order.locationName;

    return (
        <motion.div
            ref={setNodeRef}
            style={style}
            {...listeners}
            {...attributes}
            layoutId={order.id}
            className={cn(
                "group relative bg-card rounded-lg border p-3 shadow-sm hover:shadow-md transition-shadow cursor-grab active:cursor-grabbing",
                isOverdue || order.isEscalated ? "border-rose-300 dark:border-rose-800" : "border-border hover:border-primary/40",
                isDragging && "opacity-60 shadow-lg z-[200]"
            )}
            onClick={onClick}
        >
            <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-muted-foreground tabular-nums truncate">{jobNumber}</span>
                <button
                    onClick={(e) => { e.stopPropagation(); onAddTime(); }}
                    onPointerDown={(e) => e.stopPropagation()}
                    className="w-7 h-7 -mr-1 inline-flex items-center justify-center rounded-md text-muted-foreground hover:bg-primary/10 hover:text-primary transition-colors shrink-0"
                    title="Add Time"
                >
                    <Clock className="w-4 h-4" />
                </button>
            </div>

            <h3 className="mt-0.5 text-[13px] font-semibold text-foreground leading-snug line-clamp-2 group-hover:text-primary transition-colors">
                {order.title}
            </h3>

            <div className="mt-2 flex flex-wrap items-center gap-1">
                <span className={cn(
                    "px-1.5 h-5 inline-flex items-center rounded text-[11px] font-semibold",
                    order.priority === 'High' || order.priority === 'Critical' ? "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" :
                    order.priority === 'Medium' ? "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" :
                    order.priority === 'Low' ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" : "bg-muted text-foreground/80"
                )}>
                    {order.priority || 'Normal'}
                </span>
                {order.isEscalated ? (
                    <span className="px-1.5 h-5 inline-flex items-center rounded text-[11px] font-semibold bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300" title="SLA breached">SLA breach</span>
                ) : order.resolutionTimeTarget ? (
                    <span className="px-1.5 h-5 inline-flex items-center rounded text-[11px] font-semibold bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300" title={`SLA due: ${new Date(order.resolutionTimeTarget).toLocaleString()}`}>
                        SLA {new Date(order.resolutionTimeTarget).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </span>
                ) : null}
                {totalCount > 0 && (
                    <span className={cn(
                        "px-1.5 h-5 inline-flex items-center gap-1 rounded text-[11px] font-semibold",
                        completedCount === totalCount ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" : "bg-primary/10 text-primary"
                    )}>
                        <Check className="w-3 h-3" />{completedCount}/{totalCount}
                    </span>
                )}
                {order.estimatedHours ? (
                    <span className="px-1.5 h-5 inline-flex items-center gap-1 rounded text-[11px] font-semibold bg-muted text-muted-foreground">
                        <Timer className="w-3 h-3" />{order.estimatedHours}h
                    </span>
                ) : null}
            </div>

            <div className="mt-2 space-y-1 text-[12px] text-muted-foreground">
                <div className={cn("flex items-center gap-1.5", isOverdue && "text-rose-600 dark:text-rose-400 font-semibold")}>
                    <Calendar className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                        {order.dueDate ? new Date(order.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'No due date'}
                        {isOverdue && ' · Overdue'}
                    </span>
                    {order.isRepeating && <RefreshCcw className="w-3 h-3 text-emerald-500 shrink-0" />}
                </div>
                {order.assetName && (
                    <div className="flex items-center gap-1.5 min-w-0" title={order.assetName}>
                        <Box className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{order.assetName}</span>
                    </div>
                )}
                {locationLabel && (
                    <div className="flex items-center gap-1.5 min-w-0" title={location?.hierarchyPath || locationLabel}>
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{locationLabel}</span>
                    </div>
                )}
                {((order as any).request?.id || (order as any).requestId) && (
                    <div className="flex items-center gap-1.5 min-w-0 text-primary/90" title="Raised from a maintenance request">
                        <ClipboardList className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">From {formatRequestCode((order as any).request, (order as any).requestId)}</span>
                    </div>
                )}
            </div>
        </motion.div>
    );
};

const KanbanColumn = ({ id, title, accentClass, orders, jobNumberOf, onCardClick, onAddTime }: { id: string, title?: string, accentClass?: string, orders: WorkOrderSync[], jobNumberOf: (o: WorkOrderSync) => string, onCardClick: (o: WorkOrderSync) => void, onAddTime: (id: string) => void }) => {
    const { setNodeRef, isOver } = useDroppable({ id });

    return (
        <div 
            ref={setNodeRef} 
            className={cn(
                "flex flex-col gap-2 min-w-0 transition-colors rounded-lg p-2 border border-border/60 bg-muted/30",
                isOver ? "bg-primary/5 ring-2 ring-primary/20 ring-inset" : "hover:bg-muted/25"
            )}
        >
            {title && (
                <div className="flex items-center justify-between px-1.5 pb-1 border-b border-border/50">
                    <div className="flex items-center gap-1.5">
                        <span className={cn("w-2 h-2 rounded-full shrink-0", accentClass || "bg-slate-400")} />
                        <span className="text-[11px] font-semibold uppercase text-foreground/80">{title}</span>
                    </div>
                    <span className="text-[11px] font-semibold px-1.5 rounded-full bg-muted text-muted-foreground tabular-nums">
                        {orders.length}
                    </span>
                </div>
            )}
            {orders.length > 0 ? (
                <div className="space-y-2">
                    {orders.map(order => (
                        <KanbanCard key={order.id} order={order} jobNumber={jobNumberOf(order)} onClick={() => onCardClick(order)} onAddTime={() => onAddTime(order.id)} />
                    ))}
                </div>
            ) : (
                <div className="min-h-[64px] border border-dashed border-border rounded-lg flex flex-col items-center justify-center p-2">
                    <span className="text-[12px] text-muted-foreground">No job cards</span>
                    <span className="text-[11px] text-muted-foreground/70">Drag cards here</span>
                </div>
            )}
        </div>
    );
};

const mapStatusToBackend = (status: string) => {
    switch (status) {
        case 'Open': return 'OPEN';
        case 'PENDING_APPROVAL': return 'PENDING_APPROVAL';
        case 'In Progress': return 'IN_PROGRESS';
        case 'On Hold': return 'ON_HOLD';
        case 'Deferred': return 'ON_HOLD';
        case 'Complete': return 'COMPLETED';
        default: return status.toUpperCase().replace(' ', '_');
    }
};

const mapStatusToFilter = (status: string) => {
    switch (status) {
        case 'Open': return 'OPEN';
        case 'PENDING_APPROVAL': return 'PENDING_APPROVAL';
        case 'In Progress': return 'IN_PROGRESS';
        case 'On Hold': return 'ON_HOLD';
        case 'Deferred': return 'ON_HOLD';
        case 'Complete': return 'COMPLETED,CLOSED';
        default: return status.toUpperCase().replace(' ', '_');
    }
};

export const BASE_WORK_ORDER_COLUMNS: Array<{ id: string; label: string; locked?: boolean; description?: string }> = [
    { id: 'jobNumber', label: 'Job No.', locked: true, description: 'Unique sequential identifier' },
    { id: 'type', label: 'Type', description: 'Preventive maintenance vs breakdown' },
    { id: 'title', label: 'Job', description: 'Work order title or summary' },
    { id: 'asset', label: 'Asset', description: 'Target machinery or equipment' },
    { id: 'workDone', label: 'Work Done', description: 'Resolution summary or work completed' },
    { id: 'assignedTo', label: 'Assigned To', description: 'Primary technician or worker' },
    { id: 'progress', label: 'Progress', description: 'Lifecycle progress state' },
    { id: 'priority', label: 'Priority', description: 'Urgency tier (None, Low, Medium, High)' },
    { id: 'dueDate', label: 'Due By', description: 'Target completion deadline' },
    { id: 'furtherAction', label: 'Further Action', description: 'Next steps or follow-up recommendations' },
    { id: 'location', label: 'Location', description: 'Facility or physical area' },
    { id: 'team', label: 'Team', description: 'Assigned crew or department' },
    { id: 'category', label: 'Category', description: 'Trade or maintenance classification' },
    { id: 'requestedBy', label: 'Requested By', description: 'Originating person or customer' },
    { id: 'createdAt', label: 'Date Created', description: 'Timestamp when job was created' },
    { id: 'updatedAt', label: 'Last Updated', description: 'Timestamp of latest modification' },
    { id: 'completedAt', label: 'Date Completed', description: 'Timestamp when marked closed' },
    { id: 'estimatedHours', label: 'Labor Est.', description: 'Planned estimated duration' },
    { id: 'vendor', label: 'Vendor', description: 'External service contractor' },
];

export const DEFAULT_FILTER_COLUMNS_FALLBACK = ['asset', 'progress', 'priority', 'location', 'assignedTo'];

export const DEFAULT_VISIBLE_COLUMNS_FALLBACK: Record<string, boolean> = {
    jobNumber: true,
    type: true,
    title: true,
    asset: true,
    workDone: true,
    assignedTo: true,
    progress: true,
    priority: true,
    dueDate: true,
    furtherAction: true,
    location: false,
    team: false,
    category: false,
    requestedBy: false,
    createdAt: false,
    updatedAt: false,
    completedAt: false,
    estimatedHours: false,
    vendor: false,
};

export const WorkOrdersPage = () => {
    const [advancedFilters, setAdvancedFilters] = useState<any>({});
    const isMobile = useMediaQuery('(max-width: 767px)');
    const { role, hasPermission, canCreateWorkOrders, canManageData } = useUserRole();
    const isAdmin = useMemo(() => {
        const r = (role || '').toUpperCase();
        return ['ADMIN', 'ADMINISTRATOR', 'OWNER', 'MANAGER', 'MAINTENANCE MANAGER', 'SUPER_ADMIN'].includes(r) ||
            Boolean(hasPermission?.('work-orders.update')) ||
            Boolean(hasPermission?.('ALL'));
    }, [role, hasPermission]);
    const isManagerOrAdmin = useMemo(() => {
        const r = String(role || '').toUpperCase();
        return ['ADMIN', 'ADMINISTRATOR', 'OWNER', 'MANAGER', 'MAINTENANCE MANAGER', 'MAINTENANCE LEADS', 'SUPER_ADMIN'].includes(r) || canManageData;
    }, [role, canManageData]);
    const [rescheduleTargetOrder, setRescheduleTargetOrder] = useState<any>(null);
    const [isRescheduleModalOpen, setIsRescheduleModalOpen] = useState(false);
    const { settings, updateSetting } = useWorkOrderSettings();

    const MAX_VISIBLE_FILTERS = 5;

    const woDefaultFilterCols = useMemo<string[]>(() => {
        try {
            const val = (settings?.data || []).find((s: any) => s.key === 'wo.default_filter_columns')?.value;
            if (val) {
                const parsed = JSON.parse(val);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed.slice(0, MAX_VISIBLE_FILTERS);
            }
        } catch {}
        try {
            const local = localStorage.getItem('work_orders_default_filter_columns');
            if (local) {
                const parsed = JSON.parse(local);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed.slice(0, MAX_VISIBLE_FILTERS);
            }
        } catch {}
        return DEFAULT_FILTER_COLUMNS_FALLBACK.slice(0, MAX_VISIBLE_FILTERS);
    }, [settings?.data]);

    const woDefaultFreezeCount = useMemo<number>(() => {
        try {
            const val = (settings?.data || []).find((s: any) => s.key === 'wo.default_table_freeze_count')?.value;
            if (val !== undefined && val !== null && val !== '') {
                const parsed = parseInt(val, 10);
                if (!isNaN(parsed) && parsed >= 0) return Math.min(10, parsed);
            }
        } catch {}
        try {
            const local = localStorage.getItem('work_orders_default_table_freeze_count');
            if (local !== null && local !== undefined) {
                const parsed = parseInt(local, 10);
                if (!isNaN(parsed) && parsed >= 0) return Math.min(10, parsed);
            }
        } catch {}
        return 3;
    }, [settings?.data]);

    const woDefaultColumnOrderIds = useMemo<string[]>(() => {
        try {
            const val = (settings?.data || []).find((s: any) => s.key === 'wo.default_column_order')?.value;
            if (val) {
                const parsed = JSON.parse(val);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed;
            }
        } catch {}
        try {
            const local = localStorage.getItem('work_orders_default_column_order');
            if (local) {
                const parsed = JSON.parse(local);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed;
            }
        } catch {}
        return BASE_WORK_ORDER_COLUMNS.map(c => c.id);
    }, [settings?.data]);

    const woDefaultVisibleCols = useMemo<Record<string, boolean>>(() => {
        try {
            const val = (settings?.data || []).find((s: any) => s.key === 'wo.default_visible_columns')?.value;
            if (val) {
                const parsed = JSON.parse(val);
                if (typeof parsed === 'object' && parsed !== null) return parsed;
            }
        } catch {}
        try {
            const local = localStorage.getItem('work_orders_default_visible_columns');
            if (local) {
                const parsed = JSON.parse(local);
                if (typeof parsed === 'object' && parsed !== null) return parsed;
            }
        } catch {}
        return DEFAULT_VISIBLE_COLUMNS_FALLBACK;
    }, [settings?.data]);

    const allowDirectJobCards = useMemo(() => {
        // 1. Check Super Admin module entitlement from organization
        try {
            const orgStr = localStorage.getItem('organization');
            if (orgStr && orgStr !== 'undefined') {
                const orgObj = JSON.parse(orgStr);
                if (Array.isArray(orgObj.modules) && orgObj.modules.length > 0) {
                    if (!orgObj.modules.includes('direct_job_cards')) {
                        return false;
                    }
                }
            }
        } catch (_) {}

        // 2. Check Organization Setting (wo.disableDirectJobCardCreation)
        const isOrgDisabled = (settings?.data || []).find((s: any) => s.key === 'wo.disableDirectJobCardCreation')?.value === 'true';
        if (isOrgDisabled) {
            return false;
        }

        return true;
    }, [settings?.data]);
    const filterScrollRef = useRef<HTMLDivElement>(null);
    const [canScrollLeft, setCanScrollLeft] = useState(false);
    const [canScrollRight, setCanScrollRight] = useState(false);

    const checkScroll = () => {
        if (filterScrollRef.current) {
            const { scrollLeft, scrollWidth, clientWidth } = filterScrollRef.current;
            setCanScrollLeft(scrollLeft > 1);
            setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 1);
        }
    };

    const scrollFilters = (direction: 'left' | 'right') => {
        if (filterScrollRef.current) {
            const scrollAmount = 200;
            filterScrollRef.current.scrollBy({
                left: direction === 'left' ? -scrollAmount : scrollAmount,
                behavior: 'smooth'
            });
        }
    };

    const navigate = useNavigate();
    const { id: paramId } = useParams();
    const queryClient = useQueryClient();
    const [searchParams, setSearchParams] = useSearchParams();
    const [searchQuery, setSearchQuery] = useState('');
    const [isScannerOpen, setIsScannerOpen] = useState(false);

    const handleScan = async (scannedCode: string) => {
        const cleanCode = scannedCode.trim();
        if (!cleanCode) return;

        try {
            const res = await api.get(`/work-orders/${encodeURIComponent(cleanCode)}`);
            if (res.data?.id) {
                toast.success(`Work Order found: ${res.data.title || res.data.id}`);
                const newParams = new URLSearchParams(searchParams);
                newParams.set('id', res.data.id);
                setSearchParams(newParams);
                return;
            }
        } catch {}

        setSearchQuery(cleanCode);
        toast.success(`Filtering by barcode: ${cleanCode}`);
    };

    useEffect(() => {
        setCurrentPage(1);
    }, [searchQuery]);
    const [selectedRows, setSelectedRows] = useState<string[]>([]);
    const [activeStatuses, setActiveStatuses] = useState<string[]>(['Open', 'PENDING_APPROVAL', 'In Progress', 'On Hold']);
    
    const [currentPage, setCurrentPage] = useState(1);
    const [selectedAssigneeIds, setSelectedAssigneeIds] = useState<string[]>([]);
    const [selectedLocationIds, setSelectedLocationIds] = useState<string[]>([]);

    // Priority filter dropdown states
    const [isPriorityDropdownOpen, setIsPriorityDropdownOpen] = useState(false);
    const [selectedPriorities, setSelectedPriorities] = useState<string[]>([]);

    const [showAllReactiveRepeating, setShowAllReactiveRepeating] = useState<'All' | 'Reactive Only' | 'Repeating Only'>('All');

    const [dateFilter, setDateFilter] = useState<string>('Any Day');
    const [isDateDropdownOpen, setIsDateDropdownOpen] = useState(false);
    
    // Staging states for multi-select with Apply/Cancel
    const [stagedPriorities, setStagedPriorities] = useState<string[]>([]);
    const [stagedLocationIds, setStagedLocationIds] = useState<string[]>([]);
    const [expandedLocationIds, setExpandedLocationIds] = useState<string[]>([]);
    const [stagedAssigneeIds, setStagedAssigneeIds] = useState<string[]>([]);
    const [stagedDateFilter, setStagedDateFilter] = useState<string>('Any Day');
    const [isAssetDropdownOpen, setIsAssetDropdownOpen] = useState(false);
    const [assetSearchTerm, setAssetSearchTerm] = useState('');
    const [stagedAssetIds, setStagedAssetIds] = useState<string[]>([]);

    const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
    const [isSingleDeleteModalOpen, setIsSingleDeleteModalOpen] = useState(false);
    const [workOrderToDelete, setWorkOrderToDelete] = useState<string | null>(null);

    const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
    const [selectedTeams, setSelectedTeams] = useState<string[]>([]);
    const [isBookmarkedOnly, setIsBookmarkedOnly] = useState(false);
    const [hideArchived, setHideArchived] = useState(true);

    // Column definitions and configurations
    const DEFAULT_WORK_ORDER_COLUMNS = BASE_WORK_ORDER_COLUMNS;

    const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>(() => {
        try {
            const saved = localStorage.getItem('work_orders_visible_columns');
            if (saved) return JSON.parse(saved);
        } catch {}
        try {
            const defaultSaved = localStorage.getItem('work_orders_default_visible_columns');
            if (defaultSaved) return JSON.parse(defaultSaved);
        } catch {}
        return DEFAULT_VISIBLE_COLUMNS_FALLBACK;
    });

    const [columnOrder, setColumnOrder] = useState<Array<{ id: string; label: string; locked?: boolean; description?: string }>>(() => {
        try {
            const saved = localStorage.getItem('work_orders_column_order') || localStorage.getItem('work_orders_default_column_order');
            if (saved) {
                const savedIds: string[] = JSON.parse(saved);
                if (Array.isArray(savedIds) && savedIds.length > 0) {
                    const map = new Map(BASE_WORK_ORDER_COLUMNS.map(c => [c.id, c]));
                    const ordered: typeof BASE_WORK_ORDER_COLUMNS = [];
                    for (const id of savedIds) {
                        if (map.has(id)) {
                            ordered.push(map.get(id)!);
                            map.delete(id);
                        }
                    }
                    for (const remaining of map.values()) {
                        ordered.push(remaining);
                    }
                    const jobNoIdx = ordered.findIndex(c => c.id === 'jobNumber');
                    if (jobNoIdx > 0) {
                        const [t] = ordered.splice(jobNoIdx, 1);
                        ordered.unshift(t);
                    }
                    return ordered;
                }
            }
        } catch {}
        return BASE_WORK_ORDER_COLUMNS;
    });

    const activeVisibleColumns = useMemo(() => {
        return columnOrder.filter(c => visibleColumns[c.id] !== false);
    }, [columnOrder, visibleColumns]);

    const [tableFreezeCount, setTableFreezeCount] = useState<number>(() => {
        try {
            const saved = localStorage.getItem('work_orders_table_freeze_count');
            if (saved !== null) {
                const parsed = parseInt(saved, 10);
                if (!isNaN(parsed) && parsed >= 0) return Math.max(0, Math.min(10, parsed));
            }
        } catch {}
        try {
            const defaultSaved = localStorage.getItem('work_orders_default_table_freeze_count');
            if (defaultSaved !== null) {
                const parsed = parseInt(defaultSaved, 10);
                if (!isNaN(parsed) && parsed >= 0) return Math.max(0, Math.min(10, parsed));
            }
        } catch {}
        return 3;
    });

    const COLUMN_WIDTHS: Record<string, number> = useMemo(() => ({
        jobNumber: 136,
        type: 116,
        title: 230,
        asset: 170,
        workDone: 220,
        assignedTo: 150,
        progress: 160,
        priority: 92,
        dueDate: 150,
        furtherAction: 180,
        location: 180,
        team: 160,
        category: 150,
        requestedBy: 160,
        createdAt: 150,
        updatedAt: 150,
        completedAt: 150,
        estimatedHours: 130,
        vendor: 160,
    }), []);

    const getColWidth = (id: string) => COLUMN_WIDTHS[id] || 160;

    const getColLeftOffset = (targetIdx: number) => {
        let offset = 32; // Checkbox column is 32px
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
            localStorage.setItem('work_orders_table_freeze_count', String(count));
        } catch {}
        toast.success(`Frozen first ${count} ${count === 1 ? 'column' : 'columns'}`);
    };

    const handleReorderColumn = (sourceId: string, targetId: string, position: 'above' | 'below') => {
        if (sourceId === targetId) return;
        setColumnOrder(prevOrder => {
            const newOrder = [...prevOrder];
            const sourceIndex = newOrder.findIndex(c => c.id === sourceId);
            const targetIndex = newOrder.findIndex(c => c.id === targetId);
            if (sourceIndex === -1 || targetIndex === -1) return prevOrder;
            const [movedCol] = newOrder.splice(sourceIndex, 1);
            let insertIndex = newOrder.findIndex(c => c.id === targetId);
            if (position === 'below') insertIndex++;
            newOrder.splice(insertIndex, 0, movedCol);
            const jobNoIdx = newOrder.findIndex(c => c.id === 'jobNumber');
            if (jobNoIdx > 0) {
                const [t] = newOrder.splice(jobNoIdx, 1);
                newOrder.unshift(t);
            }
            try {
                localStorage.setItem('work_orders_column_order', JSON.stringify(newOrder.map(c => c.id)));
            } catch {}
            return newOrder;
        });
    };

    const handleMoveColumn = (colId: string, direction: 'up' | 'down') => {
        setColumnOrder(prevOrder => {
            const index = prevOrder.findIndex(c => c.id === colId);
            if (index === -1) return prevOrder;
            if (direction === 'up' && index <= 1) return prevOrder; // Keep jobNumber locked at index 0
            if (direction === 'down' && index >= prevOrder.length - 1) return prevOrder;
            const newOrder = [...prevOrder];
            const targetIndex = direction === 'up' ? index - 1 : index + 1;
            const [item] = newOrder.splice(index, 1);
            newOrder.splice(targetIndex, 0, item);
            try {
                localStorage.setItem('work_orders_column_order', JSON.stringify(newOrder.map(c => c.id)));
            } catch {}
            return newOrder;
        });
    };

    const handleResetColumnOrder = () => {
        const map = new Map(BASE_WORK_ORDER_COLUMNS.map(c => [c.id, c]));
        const ordered: typeof BASE_WORK_ORDER_COLUMNS = [];
        for (const id of woDefaultColumnOrderIds) {
            if (map.has(id)) {
                ordered.push(map.get(id)!);
                map.delete(id);
            }
        }
        for (const remaining of map.values()) {
            ordered.push(remaining);
        }
        setColumnOrder(ordered);
        setVisibleColumns(woDefaultVisibleCols);
        setTableFreezeCount(woDefaultFreezeCount);
        try {
            localStorage.removeItem('work_orders_column_order');
            localStorage.removeItem('work_orders_visible_columns');
            localStorage.removeItem('work_orders_table_freeze_count');
        } catch {}
        toast.success('Table layout reset to default');
    };

    const handleSaveDefaultColumnsView = () => {
        try {
            localStorage.setItem('work_orders_default_column_order', JSON.stringify(columnOrder.map(c => c.id)));
            localStorage.setItem('work_orders_default_visible_columns', JSON.stringify(visibleColumns));
            localStorage.setItem('work_orders_default_table_freeze_count', String(tableFreezeCount));
            localStorage.setItem('work_orders_column_order', JSON.stringify(columnOrder.map(c => c.id)));
            localStorage.setItem('work_orders_visible_columns', JSON.stringify(visibleColumns));
            localStorage.setItem('work_orders_table_freeze_count', String(tableFreezeCount));
        } catch {}
        if (isManagerOrAdmin) {
            updateSetting.mutate({
                key: 'wo.default_column_order',
                value: JSON.stringify(columnOrder.map(c => c.id))
            });
            updateSetting.mutate({
                key: 'wo.default_visible_columns',
                value: JSON.stringify(visibleColumns)
            });
            updateSetting.mutate({
                key: 'wo.default_table_freeze_count',
                value: String(tableFreezeCount)
            });
        }
        toast.success('Table layout saved as default view');
    };

    const handleToggleColumnVisibility = (colId: string) => {
        setVisibleColumns(prev => {
            // A column with no saved setting is shown, so the first click must hide it.
            const next = { ...prev, [colId]: prev[colId] === false };
            try {
                localStorage.setItem('work_orders_visible_columns', JSON.stringify(next));
            } catch {}
            return next;
        });
    };

    // Filter by Column picker state matching Requests page (max 5 visible at once)
    const [visibleFilterColumns, setVisibleFilterColumns] = useState<string[]>(() => {
        try {
            const saved = localStorage.getItem('work_orders_visible_filter_columns');
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed.slice(0, MAX_VISIBLE_FILTERS);
            }
        } catch {}
        try {
            const defaultSaved = localStorage.getItem('work_orders_default_filter_columns');
            if (defaultSaved) {
                const parsed = JSON.parse(defaultSaved);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed.slice(0, MAX_VISIBLE_FILTERS);
            }
        } catch {}
        return DEFAULT_FILTER_COLUMNS_FALLBACK.slice(0, MAX_VISIBLE_FILTERS);
    });

    const handleSaveDefaultFilters = () => {
        try {
            localStorage.setItem('work_orders_default_filter_columns', JSON.stringify(visibleFilterColumns));
            localStorage.setItem('work_orders_visible_filter_columns', JSON.stringify(visibleFilterColumns));
        } catch {}
        if (isManagerOrAdmin) {
            updateSetting.mutate({
                key: 'wo.default_filter_columns',
                value: JSON.stringify(visibleFilterColumns)
            });
        }
        toast.success('Default filters saved');
    };

    const handleRestoreDefaultFilters = () => {
        setVisibleFilterColumns(woDefaultFilterCols);
        try {
            localStorage.setItem('work_orders_visible_filter_columns', JSON.stringify(woDefaultFilterCols));
        } catch {}
        toast.success('Filter buttons restored to default');
    };

    const handleSelectAllFilterColumns = () => {
        const topIds = BASE_WORK_ORDER_COLUMNS.map(c => c.id).slice(0, MAX_VISIBLE_FILTERS);
        setVisibleFilterColumns(topIds);
        try {
            localStorage.setItem('work_orders_visible_filter_columns', JSON.stringify(topIds));
        } catch {}
    };

    const handleClearAllFilterColumns = () => {
        setVisibleFilterColumns([]);
        try {
            localStorage.setItem('work_orders_visible_filter_columns', JSON.stringify([]));
        } catch {}
    };

    const [isColumnFilterPickerOpen, setIsColumnFilterPickerOpen] = useState(false);
    const [filterColumnSearch, setFilterColumnSearch] = useState('');
    const [isColumnsOpen, setIsColumnsOpen] = useState(false);
    const columnsButtonRef = useRef<HTMLButtonElement | null>(null);
    const [columnsPopupPos, setColumnsPopupPos] = useState<{ x: number; y: number }>({ x: 24, y: 120 });
    const [isDraggingColumnsPopup, setIsDraggingColumnsPopup] = useState(false);
    const columnsDragOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

    useEffect(() => {
        if (!isDraggingColumnsPopup) return;
        const handleMouseMove = (e: MouseEvent) => {
            const maxX = Math.max(12, window.innerWidth - 332);
            const maxY = Math.max(12, window.innerHeight - 120);
            const nextX = Math.min(maxX, Math.max(12, e.clientX - columnsDragOffsetRef.current.x));
            const nextY = Math.min(maxY, Math.max(12, e.clientY - columnsDragOffsetRef.current.y));
            setColumnsPopupPos({ x: nextX, y: nextY });
        };
        const handleMouseUp = () => {
            setIsDraggingColumnsPopup(false);
        };
        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isDraggingColumnsPopup]);
    const [columnSearch, setColumnSearch] = useState('');
    const [draggedColumnId, setDraggedColumnId] = useState<string | null>(null);
    const [dragOverColumnId, setDragOverColumnId] = useState<string | null>(null);
    const [dropPosition, setDropPosition] = useState<'above' | 'below' | null>(null);

    const [isTypeFilterOpen, setIsTypeFilterOpen] = useState(false);
    const [selectedType, setSelectedType] = useState<'All' | 'PM' | 'BREAKDOWN'>('All');
    const [isTeamFilterOpen, setIsTeamFilterOpen] = useState(false);
    const [stagedTeams, setStagedTeams] = useState<string[]>([]);
    const [isCategoryFilterOpen, setIsCategoryFilterOpen] = useState(false);
    const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
    const [stagedCategories, setStagedCategories] = useState<string[]>([]);
    const [columnFilterValues, setColumnFilterValues] = useState<Record<string, string>>({});
    const [activeTextFilterCol, setActiveTextFilterCol] = useState<string | null>(null);

    const handleClearColumnFilter = (colId: string) => {
        if (colId === 'asset') setSelectedAssetIds([]);
        else if (colId === 'progress') setSelectedProgresses([]);
        else if (colId === 'priority') setSelectedPriorities([]);
        else if (colId === 'location') setSelectedLocationIds([]);
        else if (colId === 'assignedTo') setSelectedAssigneeIds([]);
        else if (colId === 'type') setSelectedType('All');
        else if (colId === 'team') setSelectedTeams([]);
        else if (colId === 'category') setSelectedCategories([]);
        else if (colId === 'dueDate') setDateFilter('Any Day');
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
                localStorage.setItem('work_orders_visible_filter_columns', JSON.stringify(next));
            } catch {}
            return next;
        });
        if (currentlyVisible) {
            handleClearColumnFilter(colId);
        }
    };

    // Sort states
    const sortOptions = [
        'Due By',
        'Job No.',
        'Job',
        'Work Done',
        'Priority',
        'Progress',
        'Asset',
        'Date Created',
        'Last Updated',
        'Date Completed'
    ];
    const [isSortDropdownOpen, setIsSortDropdownOpen] = useState(false);
    const [sortBy, setSortBy] = useState('Due By');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

    const [currentView, setCurrentView] = useState<'Table' | 'Column' | 'Calendar'>('Table');
    const [isViewDropdownOpen, setIsViewDropdownOpen] = useState(false);
    const [isProgressDropdownOpen, setIsProgressDropdownOpen] = useState(false);
    const [selectedProgresses, setSelectedProgresses] = useState<string[]>([]);
    const [stagedProgresses, setStagedProgresses] = useState<string[]>([]);
    const [lifecycleScope, setLifecycleScope] = useState<'OPEN' | 'CLOSED' | 'ALL'>('OPEN');
    const [isStatusDropdownOpen, setIsStatusDropdownOpen] = useState(false);
    const [stagedStatuses, setStagedStatuses] = useState<string[]>(['Open', 'PENDING_APPROVAL', 'In Progress', 'On Hold']);
    const { views: savedViews, createView, deleteView } = useSavedViews('WORK_ORDER');

    const PROGRESS_OPTIONS = [
        'Yet to Attend',
        'Diagnosing',
        'Awaiting Spares',
        'Awaiting Machine Release',
        'Technician on Leave',
        'Technician on Other Job',
        'Repair in Progress',
        'Repair Done – Testing'
    ];

    const getSortByField = (label: string) => {
        switch (label) {
            case 'Due By': return 'dueDate';
            case 'Job No.': return 'woNumber';
            case 'Job': return 'title';
            case 'Work Done': return 'description';
            case 'Date Created': return 'createdAt';
            case 'Last Updated': return 'updatedAt';
            case 'Date Completed': return 'completedAt';
            case 'Priority': return 'priority';
            case 'Progress': return 'progress';
            case 'Status': return 'status';
            case 'WO #': return 'woNumber';
            case 'Work Order Title': return 'title';
            case 'Description': return 'description';
            case 'Due Date': return 'dueDate';
            case 'Start Date': return 'startDate';
            case 'Category': return 'category';
            case 'Asset': return 'assetId';
            default: return 'dueDate';
        }
    };

    // Date Logic Helper
    const getDateParams = () => {
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        
        const todayEnd = new Date();
        todayEnd.setHours(23, 59, 59, 999);
        
        if (dateFilter === 'Today') {
            return { dueDateStart: todayStart.toISOString(), dueDateEnd: todayEnd.toISOString() };
        }
        if (dateFilter === 'Past Due') {
            const yesterdayEnd = new Date(todayStart);
            yesterdayEnd.setMilliseconds(yesterdayEnd.getMilliseconds() - 1);
            return { dueDateEnd: yesterdayEnd.toISOString() };
        }
        if (dateFilter === 'Next 7 Days') {
            const next7DaysEnd = new Date(todayEnd);
            next7DaysEnd.setDate(next7DaysEnd.getDate() + 7);
            return { dueDateStart: todayStart.toISOString(), dueDateEnd: next7DaysEnd.toISOString() };
        }
        return {};
    };

    // Any change of filter or sort starts again from page 1 (otherwise page 2 can come up empty).
    const filterKey = JSON.stringify([
        lifecycleScope, activeStatuses, selectedPriorities, selectedAssigneeIds, selectedLocationIds,
        selectedAssetIds, selectedProgresses, selectedType, selectedTeams, selectedCategories,
        dateFilter, sortBy, sortOrder, isBookmarkedOnly, hideArchived, showAllReactiveRepeating, advancedFilters,
    ]);
    useEffect(() => {
        setCurrentPage(1);
    }, [filterKey]);

    const { workOrders: apiWorkOrders, meta, isLoading } = useWorkOrders({
        page: currentPage,
        limit: (currentView === 'Column' || currentView === 'Calendar') ? 100 : 20,
        search: searchQuery,
        // The Open tab always asks only for open statuses, so closed jobs never take
        // up rows on a page; Closed includes cancelled (as its count does).
        status:
            lifecycleScope === 'CLOSED'
                ? 'COMPLETED,CLOSED,CANCELLED'
                : lifecycleScope === 'ALL'
                    ? undefined
                    : (activeStatuses.length > 0
                        ? Array.from(new Set(activeStatuses.map(mapStatusToFilter))).join(',')
                        : 'OPEN,PENDING_APPROVAL,IN_PROGRESS,ON_HOLD'),
        // Filters done by the server so they cover every page, not just the 20 rows shown.
        jobType: selectedType !== 'All' ? selectedType : undefined,
        progress: selectedProgresses.length > 0 ? selectedProgresses.join(',') : undefined,
        assignedTeamId: selectedTeams.length > 0 ? selectedTeams.join(',') : undefined,
        priority: selectedPriorities.length > 0 ? selectedPriorities.map(p => p.toUpperCase()).join(',') : undefined,
        assignedToId: selectedAssigneeIds.length > 0 ? selectedAssigneeIds.join(',') : undefined,
        locationId: selectedLocationIds.length > 0 ? selectedLocationIds.join(',') : undefined,
        assetId: selectedAssetIds.length > 0 ? selectedAssetIds.join(',') : undefined,
        isBookmarked: isBookmarkedOnly || undefined,
        isRepeating: showAllReactiveRepeating === 'Repeating Only' ? true : undefined,
        sortBy: getSortByField(sortBy),
        sortOrder: sortOrder,
        ...getDateParams(),
        category: selectedCategories.length > 0 ? selectedCategories.join(',') : advancedFilters.category,
        createdAtStart: advancedFilters.createdAtStart,
        createdAtEnd: advancedFilters.createdAtEnd,
        updatedAtStart: advancedFilters.updatedAtStart,
        updatedAtEnd: advancedFilters.updatedAtEnd,
        completedAtStart: advancedFilters.completedAtStart,
        completedAtEnd: advancedFilters.completedAtEnd,
        createdById: advancedFilters.createdBy,
        closedById: advancedFilters.completedBy,
        requestedById: advancedFilters.requestedBy,
        hasParts: advancedFilters.parts !== undefined ? String(advancedFilters.parts) : undefined,
        hasFiles: advancedFilters.files !== undefined ? String(advancedFilters.files) : undefined,
        archived: hideArchived ? 'hide' : 'show',
    });

    useEffect(() => {
        checkScroll();
        const timeoutId = setTimeout(checkScroll, 100);

        window.addEventListener('resize', checkScroll);
        return () => {
            clearTimeout(timeoutId);
            window.removeEventListener('resize', checkScroll);
        };
    }, [
        activeStatuses,
        selectedPriorities,
        selectedLocationIds,
        selectedAssetIds,
        selectedAssigneeIds,
        isBookmarkedOnly,
        dateFilter,
        apiWorkOrders
    ]);

    const { data: usersData } = useUsers();
    const { data: locationsData } = useLocations();
    const { data: assetsData } = useAssets();
    const { data: departmentsData } = useDepartments();
    const { data: teamsData } = useTeams();
    const { data: categoriesData } = useCategories('WORK_ORDER');
    
    // Resilience Guard: Ensure variables are always arrays even if backend fails
    const users = (Array.isArray(usersData) ? usersData : (usersData as unknown as { items?: {id: string, name: string}[] })?.items || []) as {id: string, name: string}[];
    const locations = (Array.isArray(locationsData) ? locationsData : (locationsData as unknown as { items?: {id: string, name: string, parentId?: string}[] })?.items || []) as {id: string, name: string, parentId?: string}[];
    const assets = (Array.isArray(assetsData) ? assetsData : (assetsData as any)?.items || []) as {id: string, name: string}[];
    const departments = (Array.isArray(departmentsData) ? departmentsData : (departmentsData as any)?.items || []) as any[];
    const teams = (Array.isArray(teamsData) ? teamsData : (teamsData as any)?.items || []) as any[];
    const categories = (Array.isArray(categoriesData) ? categoriesData : (categoriesData as any)?.items || []) as any[];

    const isPMOrder = (order: any): boolean => {
        return Boolean(
            order?.isRepeating ||
            order?.pmScheduleId ||
            order?.pmSchedule ||
            // Same rule as the server's jobType filter, so the badge and the
            // Breakdown / PM filter always agree.
            order?.maintenanceType === 'PREVENTIVE'
        );
    };

    const cleanJobTitle = (order: any): string => {
        const raw = order?.request?.title || order?.title || 'Untitled Job';
        return raw.replace(/^\[REQ\]\s*/i, '').trim();
    };

    const getJobNumber = (order: any): string => {
        if (!order) return 'JOB/0001';
        // 1. Linked maintenance request number
        if (order.request?.requestNumber) {
            return order.request.requestNumber;
        }
        if (order.requestNumber) {
            return order.requestNumber;
        }
        if (order.request || order.requestId) {
            const code = formatRequestCode(order.request, order.requestId);
            if (code && code !== 'REQ') return code;
        }

        // 2. Resolve department code from asset or location
        let deptCode = order.asset?.department?.code || order.asset?.departmentCode || '';
        if (!deptCode && order.asset?.departmentId) {
            const d = departments.find((dept: any) => dept.id === order.asset.departmentId);
            if (d?.code) deptCode = d.code;
        }
        if (!deptCode) {
            const assetLocId = order.asset?.locationId || order.locationId;
            if (assetLocId) {
                const d = departments.find((dept: any) => !dept.isMaintenance && dept.locationId === assetLocId);
                if (d?.code) {
                    deptCode = d.code;
                } else {
                    const loc = locations.find((l: any) => l.id === assetLocId);
                    if (loc?.name) {
                        const matchedDept = departments.find((dept: any) =>
                            !dept.isMaintenance && (
                                dept.name?.toLowerCase() === loc.name?.toLowerCase() ||
                                loc.name?.toLowerCase().includes(dept.name?.toLowerCase()) ||
                                dept.name?.toLowerCase().includes(loc.name?.toLowerCase())
                            )
                        );
                        if (matchedDept?.code) deptCode = matchedDept.code;
                    }
                }
            }
        }
        if (!deptCode && order.locationName) {
            const matchedDept = departments.find((dept: any) =>
                !dept.isMaintenance && (
                    dept.name?.toLowerCase() === order.locationName?.toLowerCase() ||
                    order.locationName?.toLowerCase().includes(dept.name?.toLowerCase())
                )
            );
            if (matchedDept?.code) deptCode = matchedDept.code;
        }

        const num = order.workOrderNo || order.woNumber || (order.id ? parseInt(order.id.replace(/\D/g, '').slice(-4) || '1', 10) : 1);
        const padded = String(num).padStart(4, '0');

        // 3. PM Job
        if (isPMOrder(order)) {
            return deptCode ? `${deptCode}/PM/${padded}` : `PM/${padded}`;
        }

        // 4. Request / Manual Job
        return deptCode ? `${deptCode}/${padded}` : `JOB/${padded}`;
    };

    const getWorkDoneText = (order: any): string => {
        if (order?.resolutionNotes && order.resolutionNotes.trim()) {
            return order.resolutionNotes.trim();
        }
        if (order?.workDone && String(order.workDone).trim()) {
            return String(order.workDone).trim();
        }
        if (isPMOrder(order)) {
            return '—';
        }
        return order?.description?.trim() || '—';
    };

    // One cell renderer per column, so the table follows the Columns settings
    // (show/hide, order, frozen columns).
    const formatTableDate = (value?: string | Date | null) => {
        if (!value) return <span className="text-muted-foreground">—</span>;
        const d = new Date(value);
        if (isNaN(d.getTime())) return <span className="text-muted-foreground">—</span>;
        return (
            <span className="whitespace-nowrap tabular-nums text-foreground/90">
                {d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
            </span>
        );
    };

    const textCell = (value?: string | null, lines: 1 | 2 = 1) => {
        const text = value && String(value).trim() ? String(value).trim() : '';
        if (!text) return <span className="text-muted-foreground">—</span>;
        return (
            <span className={cn("block text-foreground/90", lines === 1 ? "truncate" : "line-clamp-2 leading-snug")} title={text}>
                {text}
            </span>
        );
    };

    const renderWorkOrderCell = (colId: string, order: any): ReactNode => {
        const progressLabel = order.progress || (['COMPLETE', 'COMPLETED', 'CLOSED'].includes(String(order.status || '').toUpperCase()) ? 'Repair Done – Testing' : 'Yet to Attend');
        const priority = String(order.priority || 'None').toUpperCase();
        switch (colId) {
            case 'jobNumber':
                return <span className="font-semibold tabular-nums whitespace-nowrap">{getJobNumber(order)}</span>;
            case 'type':
                return isPMOrder(order) ? (
                    <span className="h-6 inline-flex items-center px-2 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800 whitespace-nowrap">
                        PM Job Card
                    </span>
                ) : (
                    <span className="h-6 inline-flex items-center px-2 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800 whitespace-nowrap">
                        Breakdown
                    </span>
                );
            case 'title':
                return (
                    <span className="block font-medium text-foreground group-hover:text-primary transition-colors leading-snug line-clamp-2" title={cleanJobTitle(order)}>
                        {cleanJobTitle(order)}
                    </span>
                );
            case 'asset':
                return (
                    <div className="flex items-center gap-1.5 min-w-0">
                        <Box className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        {textCell(order.asset?.name || order.assetName)}
                    </div>
                );
            case 'workDone':
                return textCell(getWorkDoneText(order) === '—' ? '' : getWorkDoneText(order), 2);
            case 'assignedTo': {
                const name = order.assignee && order.assignee !== 'Unassigned' ? order.assignee : (order.assignedTo?.user?.name || order.assignedTo?.name || '');
                return (
                    <div className="flex items-center gap-2 min-w-0">
                        <div className="w-6 h-6 rounded-full bg-muted flex items-center justify-center text-[10px] font-semibold text-muted-foreground border border-border shrink-0">
                            {(name || '?')[0].toUpperCase()}
                        </div>
                        <span className={cn("truncate", name ? "text-foreground/90" : "text-muted-foreground")}>{name || 'Unassigned'}</span>
                    </div>
                );
            }
            case 'progress':
                return (
                    <span className={cn("max-w-full h-6 inline-flex items-center px-2 rounded-md text-[11px] font-semibold border whitespace-nowrap truncate", getProgressBadgeClass(progressLabel))} title={progressLabel}>
                        {progressLabel}
                    </span>
                );
            case 'priority':
                return (
                    <span className={cn(
                        "h-6 inline-flex items-center px-2 rounded-md text-[11px] font-semibold border whitespace-nowrap",
                        priority === 'HIGH' || priority === 'CRITICAL'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : priority === 'MEDIUM'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-muted text-muted-foreground border-border'
                    )}>
                        {priority === 'NONE' ? 'None' : priority[0] + priority.slice(1).toLowerCase()}
                    </span>
                );
            case 'dueDate':
                return renderDueBy(order);
            case 'furtherAction':
                return textCell(order.furtherAction || order.nextStep || order.deferredComments, 2);
            case 'location':
                return textCell(order.locationName || order.location?.name);
            case 'team':
                return textCell(order.teamName || order.assignedTeam?.name);
            case 'category':
                return textCell(order.category);
            case 'requestedBy':
                return textCell(order.requestedBy && order.requestedBy !== 'SYSTEM' ? order.requestedBy : (order.request?.requesterName || ''));
            case 'createdAt':
                return formatTableDate(order.createdAt);
            case 'updatedAt':
                return formatTableDate(order.updatedAt);
            case 'completedAt':
                return formatTableDate(order.completedAt);
            case 'estimatedHours':
                return order.estimatedHours != null && order.estimatedHours !== ''
                    ? <span className="tabular-nums">{Number(order.estimatedHours)} h</span>
                    : <span className="text-muted-foreground">—</span>;
            case 'vendor':
                return textCell(order.vendor?.name || order.vendorName);
            default:
                return textCell(order[colId]);
        }
    };

    const renderDueBy = (order: any) => {
        if (!order?.dueDate) {
            return (
                <div className="flex items-center gap-1.5 group/due">
                    <span className="text-[12px] text-muted-foreground">--</span>
                    {isAdmin && (
                        <button
                            type="button"
                            title="Set Target Due By (Admin Only)"
                            onClick={(e) => {
                                e.stopPropagation();
                                setRescheduleTargetOrder(order);
                                setIsRescheduleModalOpen(true);
                            }}
                            className="opacity-0 group-hover/due:opacity-100 p-1 hover:bg-primary/10 hover:text-primary text-muted-foreground rounded transition-all"
                        >
                            <CalendarClock className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
            );
        }

        const dueDateObj = new Date(order.dueDate);
        const isClosedOrResolved = ['COMPLETE', 'COMPLETED', 'CLOSED', 'RESOLVED'].includes(String(order.status || '').toUpperCase()) ||
            order.progress === 'Repair Done – Testing';
        const isOverdue = dueDateObj.getTime() < Date.now() && !isClosedOrResolved;

        const dateStr = dueDateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        const timeStr = dueDateObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

        const originalDueDate = order.customFields?.originalDueDate;
        const hasBeenRescheduled = originalDueDate && Math.abs(new Date(originalDueDate).getTime() - dueDateObj.getTime()) > 60000;

        return (
            <div className="flex items-center justify-between gap-1.5 group/due">
                <div className="flex flex-col">
                    <span className={cn(
                        "text-[13px]",
                        isOverdue ? "text-rose-600 dark:text-rose-400 font-black" : "text-slate-800 dark:text-slate-200 font-bold"
                    )}>
                        {dateStr}
                    </span>
                    <span className={cn(
                        "text-[10px] uppercase tracking-widest",
                        isOverdue ? "text-rose-500 font-black" : "text-slate-400 font-bold"
                    )}>
                        {timeStr}
                    </span>
                    {hasBeenRescheduled && (
                        <span
                            className="inline-flex items-center gap-1 text-[9px] font-bold text-amber-700 dark:text-amber-400 bg-amber-500/10 border border-amber-300/40 rounded px-1 py-0.2 mt-0.5 max-w-fit cursor-help"
                            title={`Original Promised: ${new Date(originalDueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}\nReason: ${order.customFields?.dueDateChangeReason || 'Rescheduled'}`}
                        >
                            Promised: {new Date(originalDueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                        </span>
                    )}
                </div>

                {isAdmin && (
                    <button
                        type="button"
                        title="Reschedule Due By (Admin Only)"
                        onClick={(e) => {
                            e.stopPropagation();
                            setRescheduleTargetOrder(order);
                            setIsRescheduleModalOpen(true);
                        }}
                        className="opacity-0 group-hover/due:opacity-100 p-1 hover:bg-primary/10 hover:text-primary text-muted-foreground rounded transition-all shrink-0"
                    >
                        <CalendarClock className="w-3.5 h-3.5" />
                    </button>
                )}
            </div>
        );
    };

    useThemeStore(); // Initialize theme

    // Calendar dynamic state
    const [calendarMode, setCalendarMode] = useState<'Month' | 'Week' | 'Day'>('Month');
    const [calendarDate, setCalendarDate] = useState(new Date()); 
    const [isWorkOrderOptionsOpen, setIsWorkOrderOptionsOpen] = useState(false);
    const [showExportSubmenu, setShowExportSubmenu] = useState(false);
    const [isSavedViewsOpen, setIsSavedViewsOpen] = useState(false);
    // Create Modal State
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [isAdvancedFiltersModalOpen, setIsAdvancedFiltersModalOpen] = useState(false);
    
    // Detail Modal State
    const [selectedWorkOrder, setSelectedWorkOrder] = useState<WorkOrderSync | null>(null);
    const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
    
    // Add Time State
    const [isAddTimeModalOpen, setIsAddTimeModalOpen] = useState(false);
    const [timeLogTargetId, setTimeLogTargetId] = useState<string | null>(null);

    const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);
    
    // Global Keyboard Shortcut for 'n'
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key.toLowerCase() === 'n' && !isCreateModalOpen && allowDirectJobCards && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
                setIsCreateModalOpen(true);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isCreateModalOpen]);

    // Deep-linking: Open work order if ID is in URL or route params
    useEffect(() => {
        const woId = paramId || searchParams.get('id');
        if (woId) {
            const wo = (apiWorkOrders as WorkOrderSync[] || []).find(o => o.id === woId);
            if (wo) {
                setSelectedWorkOrder(wo);
                setIsDetailModalOpen(true);
            } else {
                // If not in current page/list, fetch directly from API so notifications always open the modal
                api.get(`/work-orders/${woId}`)
                    .then(res => {
                        if (res.data) {
                            setSelectedWorkOrder(res.data);
                            setIsDetailModalOpen(true);
                        }
                    })
                    .catch(err => {
                        console.warn("Could not fetch deep-linked work order:", err);
                        // Clean up invalid ID to stop repeating 404 retry loops
                        if (searchParams.get('id')) {
                            const nextParams = new URLSearchParams(searchParams);
                            nextParams.delete('id');
                            setSearchParams(nextParams, { replace: true });
                        }
                        if (paramId) {
                            navigate('/work-orders', { replace: true });
                        }
                    });
            }
        }
    }, [paramId, searchParams, apiWorkOrders]);

    const handleToday = () => setCalendarDate(new Date());
    const handlePrevMonth = () => {
        const d = new Date(calendarDate);
        if (calendarMode === 'Week') {
            d.setDate(d.getDate() - 7);
        } else {
            d.setDate(1); // avoid overflow from the 29th-31st
            d.setMonth(d.getMonth() - 1);
        }
        setCalendarDate(d);
    };
    const handleNextMonth = () => {
        const d = new Date(calendarDate);
        if (calendarMode === 'Week') {
            d.setDate(d.getDate() + 7);
        } else {
            d.setDate(1); // avoid overflow from the 29th-31st
            d.setMonth(d.getMonth() + 1);
        }
        setCalendarDate(d);
    };

    // Helper to get calendar days
    const getCalendarDays = (date: Date) => {
        const year = date.getFullYear();
        const month = date.getMonth();
        const firstDayOfMonth = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const prevMonthDays = new Date(year, month, 0).getDate();

        const days = [];
        // Previous month padding
        for (let i = firstDayOfMonth - 1; i >= 0; i--) {
            days.push({ day: prevMonthDays - i, month: 'prev', fullDate: new Date(year, month - 1, prevMonthDays - i) });
        }
        // Current month
        for (let i = 1; i <= daysInMonth; i++) {
            days.push({ day: i, month: 'current', fullDate: new Date(year, month, i) });
        }
        // Next month padding
        const remaining = 42 - days.length;
        for (let i = 1; i <= remaining; i++) {
            days.push({ day: i, month: 'next', fullDate: new Date(year, month + 1, i) });
        }
        return days;
    };

    const getWeekDays = (date: Date) => {
        const currentDayOfWeek = date.getDay();
        const sunday = new Date(date);
        sunday.setDate(date.getDate() - currentDayOfWeek);
        
        const days = [];
        for (let i = 0; i < 7; i++) {
            const dayDate = new Date(sunday);
            dayDate.setDate(sunday.getDate() + i);
            days.push({
                day: dayDate.getDate(),
                month: dayDate.getMonth() === date.getMonth() ? 'current' : 'outside',
                fullDate: dayDate
            });
        }
        return days;
    };
    const [isEveryoneDropdownOpen, setIsEveryoneDropdownOpen] = useState(false);


    const [isLocationDropdownOpen, setIsLocationDropdownOpen] = useState(false);




    const fetchExportData = async () => {
        try {
            const params = {
                limit: 1000, // Large limit for exports
                search: searchQuery,
                status: (!hideArchived && activeStatuses.length === 4) ? undefined : (activeStatuses.length > 0 ? activeStatuses.map(mapStatusToFilter).join(',') : undefined),
                priority: selectedPriorities.length > 0 ? selectedPriorities.map(p => p.toUpperCase()).join(',') : undefined,
                assignedToId: selectedAssigneeIds.length > 0 ? selectedAssigneeIds.join(',') : undefined,
                locationId: selectedLocationIds.length > 0 ? selectedLocationIds.join(',') : undefined,
                assetId: selectedAssetIds.length > 0 ? selectedAssetIds.join(',') : undefined,
                isBookmarked: isBookmarkedOnly || undefined,
                isRepeating: showAllReactiveRepeating === 'Repeating Only' ? true : undefined,
                sortBy: getSortByField(sortBy),
                sortOrder: sortOrder,
                ...getDateParams()
            };
            const response = await api.get('/work-orders', { params });
            return response.data?.items || [];
        } catch (error) {
            console.error('Error fetching export data:', error);
            return [];
        }
    };

    const handleExportCSV = async () => {
        const dataToExport = await fetchExportData();
        if (!dataToExport.length) return;
        const headers = ['WO #', 'Title', 'Status', 'Priority', 'Location', 'Asset', 'Due Date'];
        const csvContent = [
            headers.join(','),
            ...dataToExport.map((wo: any) => [
                `"${wo.id.slice(0, 8)}"`,
                `"${wo.title}"`,
                `"${wo.status}"`,
                `"${wo.priority || 'NONE'}"`,
                `"${wo.locationName || 'N/A'}"`,
                `"${wo.assetName || 'N/A'}"`,
                `"${wo.dueDate ? new Date(wo.dueDate).toLocaleDateString() : 'N/A'}"`
            ].join(','))
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `CMMS_WorkOrders_${new Date().toISOString().split('T')[0]}.csv`;
        link.click();
        setIsWorkOrderOptionsOpen(false);
    };

    const handleExportPDF = () => {
        window.print(); // Industrial standard for quick PDF generation via browser
        setIsWorkOrderOptionsOpen(false);
    };

    const handleExportExcel = async () => {
        const dataToExport = await fetchExportData();
        if (!dataToExport.length) return;
        
        const data = dataToExport.map((wo: any) => ({
            'WO #': wo.id.slice(0, 8),
            'Title': wo.title,
            'Status': wo.status,
            'Priority': wo.priority || 'NONE',
            'Maintenance Type': wo.isReactive ? 'REACTIVE' : wo.isRepeating ? 'PREVENTIVE' : 'MANUAL',
            'Location': wo.locationName || 'N/A',
            'Asset': wo.assetName || 'N/A',
            'Due Date': wo.dueDate ? new Date(wo.dueDate).toLocaleDateString() : 'N/A',
            'Date Created': wo.createdAt ? new Date(wo.createdAt).toLocaleDateString() : 'N/A',
            'Description': wo.description || ''
        }));

        const worksheet = XLSX.utils.json_to_sheet(data);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Work Orders');
        XLSX.writeFile(workbook, `CMMS_Enterprise_Export_${new Date().toISOString().split('T')[0]}.xlsx`);
        setIsWorkOrderOptionsOpen(false);
    };

    const renderMoreOptions = () => (
        <div className="relative">
            <button
                onClick={() => {
                    setIsWorkOrderOptionsOpen(!isWorkOrderOptionsOpen);
                    setShowExportSubmenu(false); // Reset submenu on toggle
                }}
                className={cn(
                    "p-2.5 solid-panel rounded-xl transition-all shadow-sm hover:shadow-md",
                    isWorkOrderOptionsOpen ? "text-primary ring-2 ring-primary/10" : "text-primary"
                )}
            >
                <MoreVertical className="w-5 h-5" />
            </button>

            {isWorkOrderOptionsOpen && (
                <>
                    <div className="fixed inset-0 z-[110]" onClick={() => setIsWorkOrderOptionsOpen(false)} />
                    <div className="absolute top-full right-0 mt-2 w-64 popover-solid rounded-2xl z-[120] overflow-hidden py-2 animate-in fade-in slide-in-from-top-2 duration-200">
                        {!showExportSubmenu ? (
                            <>
                                <button
                                    className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-muted/50 transition-colors text-foreground/90 text-left"
                                    onClick={() => setShowExportSubmenu(true)}
                                >
                                    <div className="flex items-center gap-3">
                                        <Upload className="w-5 h-5 text-gray-400" />
                                        <span className="text-[16px] font-medium text-foreground">Export Data</span>
                                    </div>
                                    <ChevronRight className="w-4 h-4 text-gray-400" />
                                </button>
                            </>
                        ) : (
                            <>
                                <button
                                    className="w-full flex items-center gap-2 px-4 py-2 hover:bg-muted/50 transition-colors text-muted-foreground border-b border-gray-100 text-left"
                                    onClick={() => setShowExportSubmenu(false)}
                                >
                                    <ChevronLeft className="w-4 h-4 text-gray-400" />
                                    <span className="text-[13px] font-bold">Back to Options</span>
                                </button>
                                <button
                                    className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-muted/50 transition-colors text-foreground/90 text-left"
                                    onClick={() => {
                                        handleExportCSV();
                                        setIsWorkOrderOptionsOpen(false);
                                    }}
                                >
                                    <Upload className="w-5 h-5 text-gray-400" />
                                    <span className="text-[16px] font-medium text-foreground">Export to CSV</span>
                                </button>
                                <button
                                    className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-muted/50 transition-colors text-foreground/90 text-left"
                                    onClick={() => {
                                        handleExportExcel();
                                        setIsWorkOrderOptionsOpen(false);
                                    }}
                                >
                                    <List className="w-5 h-5 text-gray-400" />
                                    <span className="text-[16px] font-medium text-foreground">Export to Excel</span>
                                </button>
                                <button
                                    className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-muted/50 transition-colors text-foreground/90 text-left"
                                    onClick={() => {
                                        handleExportPDF();
                                        setIsWorkOrderOptionsOpen(false);
                                    }}
                                >
                                    <Upload className="w-5 h-5 text-gray-400" />
                                    <span className="text-[16px] font-medium text-foreground">Export to PDF</span>
                                </button>
                            </>
                        )}
                    </div>
                </>
            )}
        </div>
    );

    const renderPageHeader = () => (
        <div className="h-14 flex items-center gap-3 px-4 xl:px-5 bg-card border-b border-border z-[100] shrink-0">
            <div className="flex items-center gap-3 min-w-0">
                <h1 className="text-base font-semibold text-foreground whitespace-nowrap">Job Cards</h1>
                <div className="relative">
                    <button
                        onClick={() => setIsViewDropdownOpen(!isViewDropdownOpen)}
                        className="flex items-center gap-2 h-9 px-3 bg-fuchsia-500/10 hover:bg-fuchsia-500/20 border border-fuchsia-500/20 rounded-lg text-[13px] font-semibold text-fuchsia-600 transition-colors shrink-0"
                    >
                        {currentView === 'Table' && <List className="w-4 h-4 text-muted-foreground" />}
                        {currentView === 'Column' && <LayoutGrid className="w-4 h-4 text-muted-foreground" />}
                        {currentView === 'Calendar' && <Calendar className="w-4 h-4 text-muted-foreground" />}
                        <span>{currentView === 'Table' ? 'Table' : currentView === 'Column' ? 'Column' : 'Calendar'}</span>
                        <ChevronDown className={cn("w-4 h-4 opacity-50 transition-transform", isViewDropdownOpen && "rotate-180")} />
                    </button>

                    {isViewDropdownOpen && (
                        <>
                            <div className="fixed inset-0 z-[110]" onClick={() => setIsViewDropdownOpen(false)} />
                            <div className="absolute top-full left-0 mt-2 w-48 bg-card border border-slate-100 rounded-2xl z-[120] overflow-hidden shadow-2xl animate-in fade-in slide-in-from-top-2 duration-200">
                                <div className="p-1 space-y-0.5">
                                    {[
                                        { id: 'Table', label: 'Table View', icon: List },
                                        { id: 'Column', label: 'Column View', icon: LayoutGrid },
                                        { id: 'Calendar', label: 'Calendar View', icon: Calendar }
                                    ].map(opt => (
                                        <button
                                            key={opt.id}
                                            onClick={() => {
                                                setCurrentView(opt.id as 'Table' | 'Column' | 'Calendar');
                                                setIsViewDropdownOpen(false);
                                            }}
                                            className={cn(
                                                "w-full flex items-center gap-2.5 px-4 py-2.5 hover:bg-transparent transition-colors text-left rounded-xl text-[13px]",
                                                currentView === opt.id ? "text-primary bg-primary/5 font-black" : "text-foreground/90 font-bold"
                                            )}
                                        >
                                            <opt.icon className={cn("w-4 h-4", currentView === opt.id ? "text-primary" : "text-slate-400")} />
                                            <span>{opt.label}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </>
                    )}
                </div>
            </div>

            <div className="flex-1" />

            <div className="flex items-center gap-2">
                {renderSavedViews()}
                <DebouncedSearchInput
                    value={searchQuery}
                    onChange={setSearchQuery}
                    placeholder="Search all job card fields..."
                    className="w-72 lg:w-80"
                    onScanClick={() => setIsScannerOpen(true)}
                />
                
                {canCreateWorkOrders && allowDirectJobCards && (
                    <button 
                        onClick={() => setIsCreateModalOpen(true)}
                        className="flex items-center gap-1.5 h-9 px-4 bg-primary text-white rounded-lg text-[13px] font-semibold hover:bg-primary/90 transition-colors shadow-sm whitespace-nowrap shrink-0"
                    >
                        <Plus className="w-4 h-4" />
                        <span>Job Card</span>
                    </button>
                )}

                {renderMoreOptions()}
            </div>
        </div>
    );


    const renderSavedViews = () => (
        <FilterDropdown 
            label="Saved Views"
            color="indigo" 
            icon={Star} 
            isOpen={isSavedViewsOpen} 
            onToggle={() => setIsSavedViewsOpen(!isSavedViewsOpen)}
            badgeValue={savedViews.length}
        >
            <div className="p-2 max-h-64 overflow-y-auto custom-scrollbar bg-card">
                {savedViews.length === 0 && (
                    <div className="px-4 py-6 text-center">
                        <Star className="w-8 h-8 text-slate-200 mx-auto mb-2" />
                        <p className="text-[11px] font-black text-slate-400 uppercase tracking-widest">No saved views yet</p>
                    </div>
                )}
                {savedViews.map((view: any) => (
                    <div key={view.id} className="group relative">
                        <button
                            onClick={() => {
                                const config = view.config;
                                if (config.activeStatuses) setActiveStatuses(config.activeStatuses);
                                if (config.selectedPriorities) setSelectedPriorities(config.selectedPriorities);
                                if (config.selectedAssigneeIds) setSelectedAssigneeIds(config.selectedAssigneeIds);
                                if (config.selectedLocationIds) setSelectedLocationIds(config.selectedLocationIds);
                                if (config.selectedAssetIds) setSelectedAssetIds(config.selectedAssetIds);
                                if (config.dateFilter) setDateFilter(config.dateFilter);
                                if (config.searchQuery) setSearchQuery(config.searchQuery);
                                if (config.sortBy) setSortBy(config.sortBy);
                                if (config.currentView) setCurrentView(config.currentView);
                                setIsSavedViewsOpen(false);
                                toast.success(`View applied: ${view.name}`);
                            }}
                            className="w-full flex items-center justify-between px-4 py-3 hover:bg-transparent transition-colors text-left rounded-xl pr-10"
                        >
                            <div className="flex flex-col gap-0.5">
                                <span className="text-[14px] font-black text-foreground">{view.name}</span>
                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Created {new Date(view.createdAt).toLocaleDateString()}</span>
                            </div>
                        </button>
                        <button 
                            onClick={(e) => {
                                e.stopPropagation();
                                deleteView.mutate(view.id);
                            }}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-300 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-all"
                        >
                            <Trash2 className="w-4 h-4" />
                        </button>
                    </div>
                ))}
            </div>
        </FilterDropdown>
    );

    // Runs one request per job and reports how many succeeded, so a job the
    // backend rejects (missing checklist, dependency, permissions...) is
    // reported instead of failing the whole batch silently.
    const runBulk = async (ids: string[], run: (id: string) => Promise<unknown>) => {
        const results = await Promise.allSettled(ids.map(run));
        const failedIds: string[] = [];
        const reasons = new Set<string>();
        results.forEach((r, i) => {
            if (r.status === 'rejected') {
                failedIds.push(ids[i]);
                const msg = (r.reason as any)?.response?.data?.message;
                reasons.add(Array.isArray(msg) ? msg.join(', ') : String(msg || (r.reason as any)?.message || 'Request failed'));
            }
        });
        return { okIds: ids.filter(id => !failedIds.includes(id)), failedIds, reasons: [...reasons] };
    };

    const reportBulk = (verb: string, res: { okIds: string[]; failedIds: string[]; reasons: string[] }) => {
        if (res.okIds.length > 0) {
            toast.success(`${res.okIds.length} job card${res.okIds.length === 1 ? '' : 's'} ${verb}`);
        }
        if (res.failedIds.length > 0) {
            toast.error(`${res.failedIds.length} could not be ${verb}: ${res.reasons.slice(0, 2).join('; ')}`, { duration: 6000 });
        }
        // Keep the failed ones selected so the user can deal with them.
        setSelectedRows(res.failedIds);
    };

    const [isBulkCompleteOpen, setIsBulkCompleteOpen] = useState(false);
    const [bulkResolutionNotes, setBulkResolutionNotes] = useState('');
    const [bulkRootCause, setBulkRootCause] = useState('');
    const { failureCodes: bulkFailureCodes } = useFailureCodes();

    const bulkUpdateMutation = useMutation({
        mutationFn: async ({ status, ids, resolutionNotes, rootCauseCode }: { status: string, ids: string[], resolutionNotes?: string, rootCauseCode?: string }) =>
            runBulk(ids, id => api.patch(`/work-orders/${id}`, {
                status,
                // Breakdown (reactive) jobs need a root cause to be completed.
                ...(status === 'COMPLETED' ? { resolutionNotes, rootCauseCode: rootCauseCode || 'MAINTENANCE_COMPLETED' } : {})
            })),
        onSuccess: (res, vars) => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            reportBulk(vars.status === 'COMPLETED' ? 'completed' : 'started', res);
            if (vars.status === 'COMPLETED') {
                setIsBulkCompleteOpen(false);
                setBulkResolutionNotes('');
                setBulkRootCause('');
            }
        },
        onError: (err: any) => toast.error(err?.message || 'Bulk update failed')
    });

    const bulkDeleteMutation = useMutation({
        mutationFn: async (ids: string[]) => {
            const res = await runBulk(ids, id => api.delete(`/work-orders/${id}`));
            return res;
        },
        onError: (err: any) => toast.error(err?.message || 'Bulk delete failed'),
        onSuccess: async (res) => {
            const deletedIds = res.okIds;
            // Optimistically remove all bulk-deleted work orders from the cache instantly
            queryClient.setQueriesData({ queryKey: ['work-orders'] }, (oldData: any) => {
                if (!oldData || !oldData.items) return oldData;
                return {
                    ...oldData,
                    items: oldData.items.filter((wo: any) => !deletedIds.includes(wo.id))
                };
            });
            await queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            reportBulk('deleted', res);
        }
    });

    const renderBulkActions = () => {
        if (selectedRows.length === 0) return null;

        return (
            <motion.div 
                initial={{ y: 100, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 100, opacity: 0 }}
                className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[200] flex items-center gap-3 px-3 py-2 bg-slate-900 text-white rounded-xl shadow-2xl border border-white/10"
            >
                <div className="flex items-center gap-2 pl-1 pr-3 border-r border-white/10">
                    <div className="min-w-6 h-6 px-1.5 rounded-full bg-primary flex items-center justify-center text-[12px] font-semibold tabular-nums">
                        {selectedRows.length}
                    </div>
                    <span className="text-[13px] font-medium text-white/80 whitespace-nowrap">selected</span>
                </div>

                <div className="flex items-center gap-2">
                    <button 
                        onClick={() => bulkUpdateMutation.mutate({ ids: selectedRows, status: 'IN_PROGRESS' })}
                        disabled={bulkUpdateMutation.isPending}
                        className="h-8 flex items-center gap-1.5 px-3 hover:bg-white/10 rounded-lg transition-colors text-[13px] font-semibold disabled:opacity-50"
                    >
                        <Clock className="w-4 h-4 text-amber-400" />
                        Start
                    </button>
                    <button 
                        onClick={() => setIsBulkCompleteOpen(true)}
                        className="h-8 flex items-center gap-1.5 px-3 hover:bg-white/10 rounded-lg transition-colors text-[13px] font-semibold disabled:opacity-50"
                    >
                        <Check className="w-4 h-4 text-emerald-400" />
                        Complete
                    </button>
                    <button 
                        onClick={() => setIsBulkDeleteModalOpen(true)}
                        className="h-8 flex items-center gap-1.5 px-3 bg-rose-500 hover:bg-rose-600 rounded-lg text-[13px] font-semibold text-white transition-colors"
                    >
                        <Trash2 className="w-4 h-4" />
                        Delete
                    </button>
                </div>

                <div className="w-px h-6 bg-white/10" />

                <button 
                    onClick={() => setSelectedRows([])}
                    aria-label="Clear selection"
                    className="w-8 h-8 inline-flex items-center justify-center hover:bg-white/10 rounded-lg transition-colors text-white/50 hover:text-white"
                >
                    <XIcon className="w-5 h-5" />
                </button>
            </motion.div>
        );
    };

    // Filters logic
    const getActiveFiltersCount = () => {
        let count = 0;
        if (lifecycleScope !== 'OPEN') count++;
        if (selectedProgresses.length > 0) count++;
        if (selectedPriorities.length > 0) count++;
        if (selectedLocationIds.length > 0) count++;
        if (selectedAssetIds.length > 0) count++;
        if (selectedAssigneeIds.length > 0) count++;
        if (selectedType !== 'All') count++;
        if (selectedTeams.length > 0) count++;
        if (selectedCategories.length > 0) count++;
        if (Object.keys(columnFilterValues).length > 0) count += Object.keys(columnFilterValues).length;
        if (isBookmarkedOnly) count++;
        if (dateFilter !== 'Any Day') count++;
        return count;
    };

    const getProgressFilterLabel = () => {
        if (selectedProgresses.length === 0) return 'Progress';
        if (selectedProgresses.length === 1) return `Progress: ${selectedProgresses[0]}`;
        return `Progress: ${selectedProgresses[0]} +${selectedProgresses.length - 1}`;
    };

    const handleResetFilters = () => {
        setLifecycleScope('OPEN');
        setSelectedProgresses([]);
        setStagedProgresses([]);
        setSelectedPriorities([]);
        setSelectedLocationIds([]);
        setSelectedAssetIds([]);
        setSelectedAssigneeIds([]);
        setSelectedType('All');
        setSelectedTeams([]);
        setSelectedCategories([]);
        setColumnFilterValues({});
        setIsBookmarkedOnly(false);
        setDateFilter('Any Day');
        setSearchQuery('');
        setCurrentPage(1);
        setVisibleFilterColumns(woDefaultFilterCols);
        try {
            localStorage.setItem('work_orders_visible_filter_columns', JSON.stringify(woDefaultFilterCols));
        } catch {}
        toast.success('All filters reset to default');
    };

    const openCount = useMemo(() => {
        if (meta?.statusCounts) {
            return (
                (meta.statusCounts['OPEN'] || 0) +
                (meta.statusCounts['PENDING_APPROVAL'] || 0) +
                (meta.statusCounts['IN_PROGRESS'] || 0) +
                (meta.statusCounts['ON_HOLD'] || 0) +
                (meta.statusCounts['DEFERRED'] || 0)
            );
        }
        return (apiWorkOrders || []).filter((wo: any) => {
            const s = String(wo.status || '').toUpperCase();
            return !['COMPLETE', 'COMPLETED', 'CLOSED', 'ARCHIVED', 'CANCELLED'].includes(s);
        }).length;
    }, [meta, apiWorkOrders]);

    const closedCount = useMemo(() => {
        if (meta?.statusCounts) {
            return (
                (meta.statusCounts['COMPLETED'] || 0) +
                (meta.statusCounts['CLOSED'] || 0) +
                (meta.statusCounts['CANCELLED'] || 0)
            );
        }
        return (apiWorkOrders || []).filter((wo: any) => {
            const s = String(wo.status || '').toUpperCase();
            return ['COMPLETE', 'COMPLETED', 'CLOSED', 'ARCHIVED', 'CANCELLED'].includes(s);
        }).length;
    }, [meta, apiWorkOrders]);

    const allCount = meta?.statusCounts ? openCount + closedCount : (meta?.total ?? (apiWorkOrders?.length || 0));

    const filteredWorkOrders = useMemo(() => {
        let items = [...(apiWorkOrders || [])] as any[];

        // 1. Open / Closed / All Lifecycle Scope (A.4.10 behavior)
        if (lifecycleScope === 'OPEN') {
            items = items.filter(wo => !['COMPLETE', 'COMPLETED', 'CLOSED', 'ARCHIVED', 'CANCELLED'].includes(String(wo.status || '').toUpperCase()));
        } else if (lifecycleScope === 'CLOSED') {
            items = items.filter(wo => ['COMPLETE', 'COMPLETED', 'CLOSED', 'ARCHIVED', 'CANCELLED'].includes(String(wo.status || '').toUpperCase()));
        }

        // 2-5. Progress, type, category and team are filtered by the server.

        // 6. Generic Text Column Filters
        const filterEntries = Object.entries(columnFilterValues).filter(([_, v]) => v && v.trim());
        if (filterEntries.length > 0) {
            items = items.filter(wo => {
                return filterEntries.every(([colId, filterVal]) => {
                    const query = filterVal.trim().toLowerCase();
                    if (colId === 'jobNumber') return getJobNumber(wo).toLowerCase().includes(query);
                    if (colId === 'title') return cleanJobTitle(wo).toLowerCase().includes(query);
                    if (colId === 'workDone') return getWorkDoneText(wo).toLowerCase().includes(query);
                    if (colId === 'furtherAction') return String((wo as any).furtherAction || (wo as any).nextStep || (wo as any).deferredComments || '').toLowerCase().includes(query);
                    if (colId === 'requestedBy') return String((wo as any).request?.requesterName || (wo as any).requestedBy || '').toLowerCase().includes(query);
                    if (colId === 'vendor') return String((wo as any).vendor?.name || '').toLowerCase().includes(query);
                    if (wo[colId]) return String(wo[colId]).toLowerCase().includes(query);
                    return false;
                });
            });
        }

        // 7. Sorting
        if (sortBy === 'Priority') {
            const weights: Record<string, number> = { 'CRITICAL': 4, 'HIGH': 3, 'MEDIUM': 2, 'LOW': 1, 'NONE': 0 };
            return [...items].sort((a, b) => {
                const weightA = weights[String(a.priority || '').toUpperCase()] || 0;
                const weightB = weights[String(b.priority || '').toUpperCase()] || 0;
                return sortOrder === 'asc' ? weightA - weightB : weightB - weightA;
            });
        }

        if (sortBy === 'Due By') {
            return [...items].sort((a, b) => {
                const dateA = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
                const dateB = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
                return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
            });
        }

        if (sortBy === 'Job No.') {
            return [...items].sort((a, b) => {
                // Same order as the server: by the job's number, not its text prefix.
                const noA = Number(a.workOrderNo) || 0;
                const noB = Number(b.workOrderNo) || 0;
                return sortOrder === 'asc' ? noA - noB : noB - noA;
            });
        }

        if (sortBy === 'Job') {
            return [...items].sort((a, b) => {
                const titleA = cleanJobTitle(a);
                const titleB = cleanJobTitle(b);
                return sortOrder === 'asc' ? titleA.localeCompare(titleB) : titleB.localeCompare(titleA);
            });
        }

        return items;
    }, [apiWorkOrders, lifecycleScope, selectedProgresses, selectedType, selectedCategories, selectedTeams, columnFilterValues, sortBy, sortOrder, departments, locations]);

    const deleteWorkOrder = useMutation({
        mutationFn: async (id: string) => {
            await api.delete(`/work-orders/${id}`);
        },
        onSuccess: async (_, deletedId) => {
            // Optimistically remove the deleted work order from all cached pages instantly
            queryClient.setQueriesData({ queryKey: ['work-orders'] }, (oldData: any) => {
                if (!oldData || !oldData.items) return oldData;
                return {
                    ...oldData,
                    items: oldData.items.filter((wo: any) => wo.id !== deletedId)
                };
            });
            await queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            toast.success('Mission Aborted: Work Order Deleted');
        }
    });

    const shareWorkOrder = useMutation({
        mutationFn: async (id: string) => {
            const response = await api.post(`/work-orders/${id}/share`);
            return response.data;
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['shared-work-orders'] });
            
            const shareUrl = `${window.location.origin}/vendor-portal/${data.shareToken}`;
            navigator.clipboard.writeText(shareUrl);
            
            // Premium feedback alerting the user to the generated link
            toast.success(
                () => (
                    <div className="flex flex-col gap-2">
                        <span className="font-black italic uppercase tracking-tight">Mission Portal Live!</span>
                        <div className="flex items-center gap-2 p-2 bg-white/10 rounded-lg border border-white/10 overflow-hidden text-[10px] font-mono break-all opacity-70">
                            {shareUrl}
                        </div>
                        <span className="text-[9px] font-bold text-white/50 italic capitalize">Link copied to clipboard. Send this to your technician.</span>
                    </div>
                ),
                { duration: 6000, style: { background: '#0f172a', color: '#fff', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.1)' } }
            );
        }
    });

    const updateWorkOrder = useMutation({
        mutationFn: async ({ id, data }: { id: string; data: Partial<WorkOrderSync> }) => {
            const response = await api.patch(`/work-orders/${id}`, data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
        },
        onError: (err: any) => {
            const msg = err.response?.data?.message;
            toast.error((Array.isArray(msg) ? msg.join(', ') : msg) || 'Failed to update the job card');
        }
    });

    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: {
                distance: 8,
            },
        })
    );

    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;
        if (!over) return;

        const orderId = active.id as string;
        const [targetAssignee, targetStatus] = (over.id as string).replace('droppable-', '').split('--');
        
        const order = filteredWorkOrders.find(o => o.id === orderId);
        if (!order) return;

        // Only update if something changed
        if (order.status !== targetStatus || (order.assignee || 'Unassigned') !== targetAssignee) {
            const apiStatus = mapStatusToBackend(targetStatus);

            // Completing needs resolution notes and putting on hold needs a
            // reason, so those moves go through the job card itself.
            if (order.status !== targetStatus && (apiStatus === 'COMPLETED' || apiStatus === 'ON_HOLD')) {
                setSelectedWorkOrder(order);
                setIsDetailModalOpen(true);
                toast(apiStatus === 'COMPLETED'
                    ? 'Add the work done in the job card to complete it'
                    : 'Add a hold reason in the job card to put it on hold');
                return;
            }

            updateWorkOrder.mutate({
                id: orderId,
                data: {
                    status: apiStatus,
                    // Map assignee back if changed
                    assignedToId: targetAssignee === 'Unassigned' ? undefined : (users.find(u => u.name === targetAssignee)?.id || order.assignedToId)
                }
            }, {
                onSuccess: () => toast.success(`${getJobNumber(order)} moved to ${targetStatus === 'PENDING_APPROVAL' ? 'Pending Approval' : targetStatus}`)
            });
        }
    };

    const copyExternalLink = (token: string) => {
        const shareUrl = `${window.location.origin}/vendor-portal/${token}`;
        navigator.clipboard.writeText(shareUrl);
        toast.success('Mission Link Copied to Clipboard!');
    };

    const toggleRow = (id: string) => {
        setSelectedRows(prev =>
            prev.includes(id) ? prev.filter(rowId => rowId !== id) : [...prev, id]
        );
    };

    const toggleAll = () => {
        if (selectedRows.length === (filteredWorkOrders?.length || 0)) {
            setSelectedRows([]);
        } else {
            setSelectedRows(filteredWorkOrders?.map((o: WorkOrderSync) => o.id) || []);
        }
    };

    const renderFilterBar = () => (
        <div className="relative z-[90] bg-card border-b border-border px-4 xl:px-5 py-2 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                {/* + Add Filter button (Column List picker) matching Requests tab */}
                <div className="relative shrink-0">
                    <button
                        type="button"
                        onClick={() => setIsColumnFilterPickerOpen(!isColumnFilterPickerOpen)}
                        className="flex items-center gap-1 px-2.5 rounded-md text-[12px] font-semibold bg-primary/10 text-primary hover:bg-primary/20 transition-all border border-primary/20 shadow-sm cursor-pointer h-8 whitespace-nowrap"
                        title="Pick filters from column list"
                    >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Filter</span>
                        <ChevronDown className={cn("w-3 h-3 transition-transform duration-200", isColumnFilterPickerOpen && "rotate-180")} />
                    </button>

                    {isColumnFilterPickerOpen && (
                        <div className="fixed inset-0 z-[140]" onClick={() => setIsColumnFilterPickerOpen(false)} />
                    )}
                    <AnimatePresence>
                        {isColumnFilterPickerOpen && (
                            <motion.div
                                key="wo-column-filter-picker-dropdown"
                                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                className="absolute top-full left-0 mt-2 w-72 bg-card rounded-2xl shadow-2xl border border-border z-[150] py-2 overflow-hidden ring-1 ring-black/5"
                            >
                                <div className="px-3.5 py-2 border-b border-border/60 flex items-center justify-between">
                                    <span className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">Filter by Column</span>
                                    <span className="text-[10px] font-bold text-muted-foreground">{visibleFilterColumns.length}/{MAX_VISIBLE_FILTERS} active</span>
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
                                    <div className="flex items-center justify-between px-1 pt-2 text-[10px] font-bold text-muted-foreground">
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={handleSelectAllFilterColumns}
                                                className="hover:text-primary transition-colors cursor-pointer"
                                            >
                                                Select All
                                            </button>
                                            <span>•</span>
                                            <button
                                                type="button"
                                                onClick={handleClearAllFilterColumns}
                                                className="hover:text-primary transition-colors cursor-pointer"
                                            >
                                                Clear All
                                            </button>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={handleRestoreDefaultFilters}
                                            title="Restore default filter column set"
                                            className="text-primary hover:text-primary/80 transition-colors flex items-center gap-1 cursor-pointer"
                                        >
                                            <RotateCcw className="w-2.5 h-2.5" />
                                            Reset Default
                                        </button>
                                    </div>
                                </div>
                                <div className="max-h-64 overflow-y-auto custom-scrollbar p-1.5 space-y-0.5">
                                    {DEFAULT_WORK_ORDER_COLUMNS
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
                                                </label>
                                            );
                                        })}
                                </div>
                                <div className="p-2 border-t border-border/60 bg-muted/30 flex items-center justify-between gap-2">
                                    <button
                                        type="button"
                                        onClick={handleSaveDefaultFilters}
                                        className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary/90 transition-all shadow-sm active:scale-95 cursor-pointer"
                                        title="Save current selected filter buttons as your default view"
                                    >
                                        <Check className="w-3.5 h-3.5" />
                                        <span>Save as Default Filters</span>
                                    </button>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>

                {/* Advanced Filters Button */}
                <button
                    onClick={() => setIsAdvancedFiltersModalOpen(true)}
                    className="flex items-center gap-1.5 px-2.5 bg-sky-500/10 border border-sky-500/20 text-sky-600 rounded-md text-[12px] font-semibold hover:bg-sky-500/20 transition-all shrink-0 shadow-sm h-8"
                >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Filters {getActiveFiltersCount() > 0 ? `(${getActiveFiltersCount()})` : ''}</span>
                </button>

                <div className="h-6 w-px bg-slate-200 mx-1 shrink-0" />

                {/* Asset Filter Split Chip */}
                {visibleFilterColumns.includes('asset') && (
                    <div className="relative flex items-center shrink-0">
                        <button
                            type="button"
                            onClick={() => {
                                setIsAssetDropdownOpen(!isAssetDropdownOpen);
                                setStagedAssetIds(selectedAssetIds);
                            }}
                            className={cn(
                                "flex items-center gap-1.5 pl-2.5 pr-1.5 rounded-l-md text-[12px] font-semibold transition-all shadow-sm border border-r-0 cursor-pointer h-8 whitespace-nowrap",
                                selectedAssetIds.length > 0 ? "bg-sky-500/20 border-sky-500 text-sky-800" : "bg-sky-500/10 border-sky-500/20 text-sky-700 hover:bg-sky-500/20"
                            )}
                        >
                            <div className="flex items-center gap-1.5">
                                <Box className="w-3.5 h-3.5 text-sky-600" />
                                <span>Asset</span>
                            </div>
                            {selectedAssetIds.length > 0 && (
                                <span className="ml-1 px-1.5 py-0.5 bg-primary text-white text-[10px] rounded-full font-black">
                                    {selectedAssetIds.length}
                                </span>
                            )}
                            <ChevronDown className={cn("w-3 h-3 opacity-50 transition-transform", isAssetDropdownOpen && "rotate-180")} />
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setSelectedAssetIds([]);
                                setVisibleFilterColumns(prev => prev.filter(id => id !== 'asset'));
                            }}
                            className={cn(
                                "px-1.5 rounded-r-md text-[12px] font-semibold transition-all shadow-sm border border-l-0 cursor-pointer h-8 flex items-center justify-center hover:bg-sky-500/30",
                                selectedAssetIds.length > 0 ? "bg-sky-500/20 border-sky-500 text-sky-800" : "bg-sky-500/10 border-sky-500/20 text-sky-700"
                            )}
                            title="Remove Asset filter"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>

                        {isAssetDropdownOpen && (
                            <div className="fixed inset-0 z-[140]" onClick={() => setIsAssetDropdownOpen(false)} />
                        )}
                        <AnimatePresence>
                            {isAssetDropdownOpen && (
                                <motion.div
                                    key="asset-filter-dropdown"
                                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                    className="absolute top-full left-0 mt-2 w-80 bg-card rounded-2xl shadow-2xl border border-border z-[150] overflow-hidden ring-1 ring-black/5"
                                >
                                    <div className="p-3.5 border-b border-border/60 flex items-center justify-between">
                                        <span className="text-xs font-black uppercase text-foreground">Select Assets</span>
                                        <button onClick={() => setIsAssetDropdownOpen(false)} className="text-muted-foreground hover:text-foreground">
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                    <div className="p-3">
                                        <div className="relative mb-2.5">
                                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                                            <input
                                                autoFocus
                                                type="text"
                                                placeholder="Search assets..."
                                                value={assetSearchTerm}
                                                onChange={(e) => setAssetSearchTerm(e.target.value)}
                                                className="w-full pl-8 pr-3 py-1.5 bg-muted/50 border border-border rounded-xl text-xs outline-none focus:border-primary/80"
                                            />
                                        </div>
                                        <div className="max-h-56 overflow-y-auto custom-scrollbar space-y-0.5">
                                            {(assets || []).filter((a: any) => (a?.name || '').toLowerCase().includes((assetSearchTerm || '').toLowerCase())).map((asset: any) => (
                                                <label key={asset.id} className="flex items-center gap-2.5 px-2.5 py-1.5 hover:bg-muted/50 rounded-xl cursor-pointer group transition-colors text-xs font-semibold text-foreground">
                                                    <input
                                                        type="checkbox"
                                                        checked={stagedAssetIds.includes(asset.id)}
                                                        onChange={(e) => {
                                                            if (e.target.checked) setStagedAssetIds([...stagedAssetIds, asset.id]);
                                                            else setStagedAssetIds(stagedAssetIds.filter(id => id !== asset.id));
                                                        }}
                                                        className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                                                    />
                                                    <span className="truncate">{asset.name}</span>
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="p-2.5 bg-muted/40 border-t border-border/60 flex items-center justify-between">
                                        <button
                                            onClick={() => { setStagedAssetIds([]); setAssetSearchTerm(''); }}
                                            className="text-xs font-bold text-muted-foreground hover:text-foreground"
                                        >
                                            Clear
                                        </button>
                                        <div className="flex gap-2">
                                            <button
                                                onClick={() => setIsAssetDropdownOpen(false)}
                                                className="px-3 py-1 text-xs font-bold text-muted-foreground hover:bg-card rounded-lg"
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                onClick={() => {
                                                    setSelectedAssetIds(stagedAssetIds);
                                                    setIsAssetDropdownOpen(false);
                                                    setCurrentPage(1);
                                                }}
                                                className="px-3 py-1 bg-primary text-white text-xs font-black rounded-lg shadow-sm hover:bg-primary/90"
                                            >
                                                Apply
                                            </button>
                                        </div>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                )}

                {/* Progress Filter Split Chip */}
                {visibleFilterColumns.includes('progress') && (
                    <div className="relative flex items-center shrink-0">
                        <button
                            type="button"
                            onClick={() => {
                                setIsProgressDropdownOpen(!isProgressDropdownOpen);
                                setStagedProgresses(selectedProgresses);
                            }}
                            className={cn(
                                "flex items-center gap-1.5 pl-2.5 pr-1.5 rounded-l-md text-[12px] font-semibold transition-all shadow-sm border border-r-0 cursor-pointer h-8 whitespace-nowrap",
                                selectedProgresses.length > 0 ? "bg-rose-500/20 border-rose-500 text-rose-800" : "bg-rose-500/10 border-rose-500/20 text-rose-700 hover:bg-rose-500/20"
                            )}
                        >
                            <div className="flex items-center gap-1.5">
                                <Activity className="w-3.5 h-3.5 text-rose-600" />
                                <span>Progress</span>
                            </div>
                            {selectedProgresses.length > 0 && (
                                <span className="ml-1 px-1.5 py-0.5 bg-primary text-white text-[10px] rounded-full font-black">
                                    {selectedProgresses.length}
                                </span>
                            )}
                            <ChevronDown className={cn("w-3 h-3 opacity-50 transition-transform", isProgressDropdownOpen && "rotate-180")} />
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setSelectedProgresses([]);
                                setStagedProgresses([]);
                                setVisibleFilterColumns(prev => prev.filter(id => id !== 'progress'));
                            }}
                            className={cn(
                                "px-1.5 rounded-r-md text-[12px] font-semibold transition-all shadow-sm border border-l-0 cursor-pointer h-8 flex items-center justify-center hover:bg-rose-500/30",
                                selectedProgresses.length > 0 ? "bg-rose-500/20 border-rose-500 text-rose-800" : "bg-rose-500/10 border-rose-500/20 text-rose-700"
                            )}
                            title="Remove Progress filter"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>

                        {isProgressDropdownOpen && (
                            <div className="fixed inset-0 z-[140]" onClick={() => setIsProgressDropdownOpen(false)} />
                        )}
                        <AnimatePresence>
                            {isProgressDropdownOpen && (
                                <motion.div
                                    key="progress-filter-dropdown"
                                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                    className="absolute top-full left-0 mt-2 w-72 bg-card rounded-2xl shadow-2xl border border-border z-[150] overflow-hidden ring-1 ring-black/5"
                                >
                                    <div className="p-3.5 border-b border-border/60 flex items-center justify-between">
                                        <span className="text-xs font-black uppercase text-foreground">Filter Progress</span>
                                        <button onClick={() => setIsProgressDropdownOpen(false)} className="text-muted-foreground hover:text-foreground">
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                    <div className="p-2 space-y-0.5 max-h-60 overflow-y-auto custom-scrollbar">
                                        {PROGRESS_OPTIONS.map((opt) => (
                                            <label key={opt} className="flex items-center gap-2.5 px-3 py-2 hover:bg-muted/50 rounded-xl cursor-pointer text-xs font-semibold text-foreground">
                                                <input
                                                    type="checkbox"
                                                    checked={stagedProgresses.includes(opt)}
                                                    onChange={(e) => {
                                                        if (e.target.checked) setStagedProgresses([...stagedProgresses, opt]);
                                                        else setStagedProgresses(stagedProgresses.filter(p => p !== opt));
                                                    }}
                                                    className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                                                />
                                                <span className="truncate">{opt}</span>
                                            </label>
                                        ))}
                                    </div>
                                    <div className="p-2.5 bg-muted/40 border-t border-border/60 flex items-center justify-between">
                                        <button
                                            onClick={() => setStagedProgresses([])}
                                            className="text-xs font-bold text-muted-foreground hover:text-foreground"
                                        >
                                            Clear
                                        </button>
                                        <div className="flex gap-2">
                                            <button
                                                onClick={() => setIsProgressDropdownOpen(false)}
                                                className="px-3 py-1 text-xs font-bold text-muted-foreground hover:bg-card rounded-lg"
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                onClick={() => {
                                                    setSelectedProgresses(stagedProgresses);
                                                    setIsProgressDropdownOpen(false);
                                                    setCurrentPage(1);
                                                }}
                                                className="px-3 py-1 bg-primary text-white text-xs font-black rounded-lg shadow-sm hover:bg-primary/90"
                                            >
                                                Apply
                                            </button>
                                        </div>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                )}

                {/* Priority Filter Split Chip */}
                {visibleFilterColumns.includes('priority') && (
                    <div className="relative flex items-center shrink-0">
                        <button
                            type="button"
                            onClick={() => {
                                setIsPriorityDropdownOpen(!isPriorityDropdownOpen);
                                setStagedPriorities(selectedPriorities);
                            }}
                            className={cn(
                                "flex items-center gap-1.5 pl-2.5 pr-1.5 rounded-l-md text-[12px] font-semibold transition-all shadow-sm border border-r-0 cursor-pointer h-8 whitespace-nowrap",
                                selectedPriorities.length > 0 ? "bg-amber-500/20 border-amber-500 text-amber-800" : "bg-amber-500/10 border-amber-500/20 text-amber-700 hover:bg-amber-500/20"
                            )}
                        >
                            <div className="flex items-center gap-1.5">
                                <Flag className="w-3.5 h-3.5 text-amber-600" />
                                <span>Priority</span>
                            </div>
                            {selectedPriorities.length > 0 && (
                                <span className="ml-1 px-1.5 py-0.5 bg-primary text-white text-[10px] rounded-full font-black">
                                    {selectedPriorities.length}
                                </span>
                            )}
                            <ChevronDown className={cn("w-3 h-3 opacity-50 transition-transform", isPriorityDropdownOpen && "rotate-180")} />
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setSelectedPriorities([]);
                                setStagedPriorities([]);
                                setVisibleFilterColumns(prev => prev.filter(id => id !== 'priority'));
                            }}
                            className={cn(
                                "px-1.5 rounded-r-md text-[12px] font-semibold transition-all shadow-sm border border-l-0 cursor-pointer h-8 flex items-center justify-center hover:bg-amber-500/30",
                                selectedPriorities.length > 0 ? "bg-amber-500/20 border-amber-500 text-amber-800" : "bg-amber-500/10 border-amber-500/20 text-amber-700"
                            )}
                            title="Remove Priority filter"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>

                        {isPriorityDropdownOpen && (
                            <div className="fixed inset-0 z-[140]" onClick={() => setIsPriorityDropdownOpen(false)} />
                        )}
                        <AnimatePresence>
                            {isPriorityDropdownOpen && (
                                <motion.div
                                    key="priority-filter-dropdown"
                                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                    className="absolute top-full left-0 mt-2 w-64 bg-card rounded-2xl shadow-2xl border border-border z-[150] overflow-hidden ring-1 ring-black/5"
                                >
                                    <div className="p-3.5 border-b border-border/60 flex items-center justify-between">
                                        <span className="text-xs font-black uppercase text-foreground">Filter Priority</span>
                                        <button onClick={() => setIsPriorityDropdownOpen(false)} className="text-muted-foreground hover:text-foreground">
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                    <div className="p-2 space-y-0.5">
                                        {[
                                            { label: 'High', value: 'High', color: 'text-rose-500' },
                                            { label: 'Medium', value: 'Medium', color: 'text-amber-500' },
                                            { label: 'Low', value: 'Low', color: 'text-emerald-500' },
                                            { label: 'None', value: 'None', color: 'text-slate-400' }
                                        ].map((p) => (
                                            <label key={p.value} className="flex items-center gap-2.5 px-3 py-2 hover:bg-muted/50 rounded-xl cursor-pointer text-xs font-semibold text-foreground">
                                                <input
                                                    type="checkbox"
                                                    checked={stagedPriorities.includes(p.value)}
                                                    onChange={(e) => {
                                                        if (e.target.checked) setStagedPriorities([...stagedPriorities, p.value]);
                                                        else setStagedPriorities(stagedPriorities.filter(x => x !== p.value));
                                                    }}
                                                    className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                                                />
                                                <Flag className={cn("w-3.5 h-3.5", p.color)} />
                                                <span>{p.label}</span>
                                            </label>
                                        ))}
                                    </div>
                                    <div className="p-2.5 bg-muted/40 border-t border-border/60 flex items-center justify-between">
                                        <button
                                            onClick={() => setStagedPriorities([])}
                                            className="text-xs font-bold text-muted-foreground hover:text-foreground"
                                        >
                                            Clear
                                        </button>
                                        <div className="flex gap-2">
                                            <button
                                                onClick={() => setIsPriorityDropdownOpen(false)}
                                                className="px-3 py-1 text-xs font-bold text-muted-foreground hover:bg-card rounded-lg"
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                onClick={() => {
                                                    setSelectedPriorities(stagedPriorities);
                                                    setIsPriorityDropdownOpen(false);
                                                    setCurrentPage(1);
                                                }}
                                                className="px-3 py-1 bg-primary text-white text-xs font-black rounded-lg shadow-sm hover:bg-primary/90"
                                            >
                                                Apply
                                            </button>
                                        </div>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                )}

                {/* Location Filter Split Chip */}
                {visibleFilterColumns.includes('location') && (
                    <div className="relative flex items-center shrink-0">
                        <button
                            type="button"
                            onClick={() => {
                                setIsLocationDropdownOpen(!isLocationDropdownOpen);
                                setStagedLocationIds(selectedLocationIds);
                            }}
                            className={cn(
                                "flex items-center gap-1.5 pl-2.5 pr-1.5 rounded-l-md text-[12px] font-semibold transition-all shadow-sm border border-r-0 cursor-pointer h-8 whitespace-nowrap",
                                selectedLocationIds.length > 0 ? "bg-teal-500/20 border-teal-500 text-teal-800" : "bg-teal-500/10 border-teal-500/20 text-teal-700 hover:bg-teal-500/20"
                            )}
                        >
                            <div className="flex items-center gap-1.5">
                                <MapPin className="w-3.5 h-3.5 text-teal-600" />
                                <span>Location</span>
                            </div>
                            {selectedLocationIds.length > 0 && (
                                <span className="ml-1 px-1.5 py-0.5 bg-primary text-white text-[10px] rounded-full font-black">
                                    {selectedLocationIds.length}
                                </span>
                            )}
                            <ChevronDown className={cn("w-3 h-3 opacity-50 transition-transform", isLocationDropdownOpen && "rotate-180")} />
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setSelectedLocationIds([]);
                                setStagedLocationIds([]);
                                setVisibleFilterColumns(prev => prev.filter(id => id !== 'location'));
                            }}
                            className={cn(
                                "px-1.5 rounded-r-md text-[12px] font-semibold transition-all shadow-sm border border-l-0 cursor-pointer h-8 flex items-center justify-center hover:bg-teal-500/30",
                                selectedLocationIds.length > 0 ? "bg-teal-500/20 border-teal-500 text-teal-800" : "bg-teal-500/10 border-teal-500/20 text-teal-700"
                            )}
                            title="Remove Location filter"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>

                        {isLocationDropdownOpen && (
                            <div className="fixed inset-0 z-[140]" onClick={() => setIsLocationDropdownOpen(false)} />
                        )}
                        <AnimatePresence>
                            {isLocationDropdownOpen && (
                                <motion.div
                                    key="location-filter-dropdown"
                                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                    className="absolute top-full left-0 mt-2 w-80 bg-card rounded-2xl shadow-2xl border border-border z-[150] overflow-hidden ring-1 ring-black/5"
                                >
                                    <div className="p-3.5 border-b border-border/60 flex items-center justify-between">
                                        <span className="text-xs font-black uppercase text-foreground">Select Locations</span>
                                        <button onClick={() => setIsLocationDropdownOpen(false)} className="text-muted-foreground hover:text-foreground">
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                    <div className="p-3">
                                        <div className="max-h-56 overflow-y-auto custom-scrollbar space-y-0.5">
                                            {(locations || []).map((loc: any) => (
                                                <label key={loc.id} className="flex items-center gap-2.5 px-2.5 py-1.5 hover:bg-muted/50 rounded-xl cursor-pointer text-xs font-semibold text-foreground">
                                                    <input
                                                        type="checkbox"
                                                        checked={stagedLocationIds.includes(loc.id)}
                                                        onChange={(e) => {
                                                            if (e.target.checked) setStagedLocationIds([...stagedLocationIds, loc.id]);
                                                            else setStagedLocationIds(stagedLocationIds.filter(id => id !== loc.id));
                                                        }}
                                                        className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                                                    />
                                                    <span className="truncate">{loc.name}</span>
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="p-2.5 bg-muted/40 border-t border-border/60 flex items-center justify-between">
                                        <button
                                            onClick={() => setStagedLocationIds([])}
                                            className="text-xs font-bold text-muted-foreground hover:text-foreground"
                                        >
                                            Clear
                                        </button>
                                        <div className="flex gap-2">
                                            <button
                                                onClick={() => setIsLocationDropdownOpen(false)}
                                                className="px-3 py-1 text-xs font-bold text-muted-foreground hover:bg-card rounded-lg"
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                onClick={() => {
                                                    setSelectedLocationIds(stagedLocationIds);
                                                    setIsLocationDropdownOpen(false);
                                                    setCurrentPage(1);
                                                }}
                                                className="px-3 py-1 bg-primary text-white text-xs font-black rounded-lg shadow-sm hover:bg-primary/90"
                                            >
                                                Apply
                                            </button>
                                        </div>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                )}

                {/* Assigned To Filter Split Chip */}
                {visibleFilterColumns.includes('assignedTo') && (
                    <div className="relative flex items-center shrink-0">
                        <button
                            type="button"
                            onClick={() => {
                                setIsEveryoneDropdownOpen(!isEveryoneDropdownOpen);
                                setStagedAssigneeIds(selectedAssigneeIds);
                            }}
                            className={cn(
                                "flex items-center gap-1.5 pl-2.5 pr-1.5 rounded-l-md text-[12px] font-semibold transition-all shadow-sm border border-r-0 cursor-pointer h-8 whitespace-nowrap",
                                selectedAssigneeIds.length > 0 ? "bg-emerald-500/20 border-emerald-500 text-emerald-800" : "bg-emerald-500/10 border-emerald-500/20 text-emerald-700 hover:bg-emerald-500/20"
                            )}
                        >
                            <div className="flex items-center gap-1.5">
                                <Users className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Assigned To</span>
                            </div>
                            {selectedAssigneeIds.length > 0 && (
                                <span className="ml-1 px-1.5 py-0.5 bg-primary text-white text-[10px] rounded-full font-black">
                                    {selectedAssigneeIds.length}
                                </span>
                            )}
                            <ChevronDown className={cn("w-3 h-3 opacity-50 transition-transform", isEveryoneDropdownOpen && "rotate-180")} />
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setSelectedAssigneeIds([]);
                                setStagedAssigneeIds([]);
                                setVisibleFilterColumns(prev => prev.filter(id => id !== 'assignedTo'));
                            }}
                            className={cn(
                                "px-1.5 rounded-r-md text-[12px] font-semibold transition-all shadow-sm border border-l-0 cursor-pointer h-8 flex items-center justify-center hover:bg-emerald-500/30",
                                selectedAssigneeIds.length > 0 ? "bg-emerald-500/20 border-emerald-500 text-emerald-800" : "bg-emerald-500/10 border-emerald-500/20 text-emerald-700"
                            )}
                            title="Remove Assigned To filter"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>

                        {isEveryoneDropdownOpen && (
                            <div className="fixed inset-0 z-[140]" onClick={() => setIsEveryoneDropdownOpen(false)} />
                        )}
                        <AnimatePresence>
                            {isEveryoneDropdownOpen && (
                                <motion.div
                                    key="assignee-filter-dropdown"
                                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                    className="absolute top-full left-0 mt-2 w-80 bg-card rounded-2xl shadow-2xl border border-border z-[150] overflow-hidden ring-1 ring-black/5"
                                >
                                    <div className="p-3.5 border-b border-border/60 flex items-center justify-between">
                                        <span className="text-xs font-black uppercase text-foreground">Select Assigned Technician</span>
                                        <button onClick={() => setIsEveryoneDropdownOpen(false)} className="text-muted-foreground hover:text-foreground">
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                    <div className="p-3">
                                        <div className="max-h-56 overflow-y-auto custom-scrollbar space-y-0.5">
                                            {(users || []).map((u: any) => (
                                                <label key={u.id} className="flex items-center gap-2.5 px-2.5 py-1.5 hover:bg-muted/50 rounded-xl cursor-pointer text-xs font-semibold text-foreground">
                                                    <input
                                                        type="checkbox"
                                                        checked={stagedAssigneeIds.includes(u.id)}
                                                        onChange={(e) => {
                                                            if (e.target.checked) setStagedAssigneeIds([...stagedAssigneeIds, u.id]);
                                                            else setStagedAssigneeIds(stagedAssigneeIds.filter(id => id !== u.id));
                                                        }}
                                                        className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                                                    />
                                                    <span className="truncate">{u.name || u.email}</span>
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="p-2.5 bg-muted/40 border-t border-border/60 flex items-center justify-between">
                                        <button
                                            onClick={() => setStagedAssigneeIds([])}
                                            className="text-xs font-bold text-muted-foreground hover:text-foreground"
                                        >
                                            Clear
                                        </button>
                                        <div className="flex gap-2">
                                            <button
                                                onClick={() => setIsEveryoneDropdownOpen(false)}
                                                className="px-3 py-1 text-xs font-bold text-muted-foreground hover:bg-card rounded-lg"
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                onClick={() => {
                                                    setSelectedAssigneeIds(stagedAssigneeIds);
                                                    setIsEveryoneDropdownOpen(false);
                                                    setCurrentPage(1);
                                                }}
                                                className="px-3 py-1 bg-primary text-white text-xs font-black rounded-lg shadow-sm hover:bg-primary/90"
                                            >
                                                Apply
                                            </button>
                                        </div>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                )}

                {/* Type Filter Split Chip */}
                {visibleFilterColumns.includes('type') && (
                    <div className="relative flex items-center shrink-0">
                        <button
                            type="button"
                            onClick={() => setIsTypeFilterOpen(!isTypeFilterOpen)}
                            className={cn(
                                "flex items-center gap-1.5 pl-2.5 pr-1.5 rounded-l-md text-[12px] font-semibold transition-all shadow-sm border border-r-0 cursor-pointer h-8 whitespace-nowrap",
                                selectedType !== 'All' ? "bg-purple-500/20 border-purple-500 text-purple-800" : "bg-purple-500/10 border-purple-500/20 text-purple-700 hover:bg-purple-500/20"
                            )}
                        >
                            <div className="flex items-center gap-1.5">
                                <Layers className="w-3.5 h-3.5 text-purple-600" />
                                <span>Type{selectedType !== 'All' ? `: ${selectedType}` : ''}</span>
                            </div>
                            <ChevronDown className={cn("w-3 h-3 opacity-50 transition-transform", isTypeFilterOpen && "rotate-180")} />
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setSelectedType('All');
                                setVisibleFilterColumns(prev => prev.filter(id => id !== 'type'));
                            }}
                            className={cn(
                                "px-1.5 rounded-r-md text-[12px] font-semibold transition-all shadow-sm border border-l-0 cursor-pointer h-8 flex items-center justify-center hover:bg-purple-500/30",
                                selectedType !== 'All' ? "bg-purple-500/20 border-purple-500 text-purple-800" : "bg-purple-500/10 border-purple-500/20 text-purple-700"
                            )}
                            title="Remove Type filter"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>

                        {isTypeFilterOpen && (
                            <div className="fixed inset-0 z-[140]" onClick={() => setIsTypeFilterOpen(false)} />
                        )}
                        <AnimatePresence>
                            {isTypeFilterOpen && (
                                <motion.div
                                    key="type-filter-dropdown"
                                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                    className="absolute top-full left-0 mt-2 w-56 bg-card rounded-2xl shadow-2xl border border-border z-[150] py-2 overflow-hidden ring-1 ring-black/5"
                                >
                                    <div className="px-3.5 py-1.5 border-b border-border/60 text-[10px] font-black uppercase text-muted-foreground">
                                        Job Card Type
                                    </div>
                                    <div className="p-1 space-y-0.5">
                                        {[
                                            { id: 'All', label: 'All Types' },
                                            { id: 'PM', label: 'Preventive (PM)' },
                                            { id: 'BREAKDOWN', label: 'Breakdown / Reactive' }
                                        ].map((t) => (
                                            <button
                                                key={t.id}
                                                type="button"
                                                onClick={() => {
                                                    setSelectedType(t.id as any);
                                                    setIsTypeFilterOpen(false);
                                                    setCurrentPage(1);
                                                }}
                                                className={cn(
                                                    "w-full text-left px-3 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center justify-between",
                                                    selectedType === t.id ? "bg-primary/10 text-primary font-black" : "text-foreground hover:bg-muted/60"
                                                )}
                                            >
                                                <span>{t.label}</span>
                                                {selectedType === t.id && <Check className="w-4 h-4 text-primary" />}
                                            </button>
                                        ))}
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                )}

                {/* Due Date Filter Split Chip */}
                {visibleFilterColumns.includes('dueDate') && (
                    <div className="relative flex items-center shrink-0">
                        <button
                            type="button"
                            onClick={() => {
                                setIsDateDropdownOpen(!isDateDropdownOpen);
                                setStagedDateFilter(dateFilter);
                            }}
                            className={cn(
                                "flex items-center gap-1.5 pl-2.5 pr-1.5 rounded-l-md text-[12px] font-semibold transition-all shadow-sm border border-r-0 cursor-pointer h-8 whitespace-nowrap",
                                dateFilter !== 'Any Day' ? "bg-indigo-500/20 border-indigo-500 text-indigo-800" : "bg-indigo-500/10 border-indigo-500/20 text-indigo-700 hover:bg-indigo-500/20"
                            )}
                        >
                            <div className="flex items-center gap-1.5">
                                <CalendarClock className="w-3.5 h-3.5 text-indigo-600" />
                                <span>Due: {dateFilter}</span>
                            </div>
                            <ChevronDown className={cn("w-3 h-3 opacity-50 transition-transform", isDateDropdownOpen && "rotate-180")} />
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setDateFilter('Any Day');
                                setStagedDateFilter('Any Day');
                                setVisibleFilterColumns(prev => prev.filter(id => id !== 'dueDate'));
                            }}
                            className={cn(
                                "px-1.5 rounded-r-md text-[12px] font-semibold transition-all shadow-sm border border-l-0 cursor-pointer h-8 flex items-center justify-center hover:bg-indigo-500/30",
                                dateFilter !== 'Any Day' ? "bg-indigo-500/20 border-indigo-500 text-indigo-800" : "bg-indigo-500/10 border-indigo-500/20 text-indigo-700"
                            )}
                            title="Remove Due Date filter"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>

                        {isDateDropdownOpen && (
                            <div className="fixed inset-0 z-[140]" onClick={() => setIsDateDropdownOpen(false)} />
                        )}
                        <AnimatePresence>
                            {isDateDropdownOpen && (
                                <motion.div
                                    key="date-filter-dropdown"
                                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                    className="absolute top-full left-0 mt-2 w-56 bg-card rounded-2xl shadow-2xl border border-border z-[150] py-2 overflow-hidden ring-1 ring-black/5"
                                >
                                    <div className="px-3.5 py-1.5 border-b border-border/60 text-[10px] font-black uppercase text-muted-foreground">
                                        Filter Due By
                                    </div>
                                    <div className="p-1 space-y-0.5">
                                        {['Any Day', 'Today', 'Past Due', 'Next 7 Days'].map((df) => (
                                            <button
                                                key={df}
                                                type="button"
                                                onClick={() => {
                                                    setDateFilter(df);
                                                    setIsDateDropdownOpen(false);
                                                    setCurrentPage(1);
                                                }}
                                                className={cn(
                                                    "w-full text-left px-3 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center justify-between",
                                                    dateFilter === df ? "bg-primary/10 text-primary font-black" : "text-foreground hover:bg-muted/60"
                                                )}
                                            >
                                                <span>{df}</span>
                                                {dateFilter === df && <Check className="w-4 h-4 text-primary" />}
                                            </button>
                                        ))}
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                )}

                {/* Team Filter Split Chip */}
                {visibleFilterColumns.includes('team') && (
                    <div className="relative flex items-center shrink-0">
                        <button
                            type="button"
                            onClick={() => {
                                setIsTeamFilterOpen(!isTeamFilterOpen);
                                setStagedTeams(selectedTeams);
                            }}
                            className={cn(
                                "flex items-center gap-1.5 pl-2.5 pr-1.5 rounded-l-md text-[12px] font-semibold transition-all shadow-sm border border-r-0 cursor-pointer h-8 whitespace-nowrap",
                                selectedTeams.length > 0 ? "bg-blue-500/20 border-blue-500 text-blue-800" : "bg-blue-500/10 border-blue-500/20 text-blue-700 hover:bg-blue-500/20"
                            )}
                        >
                            <div className="flex items-center gap-1.5">
                                <Shield className="w-3.5 h-3.5 text-blue-600" />
                                <span>Team</span>
                            </div>
                            {selectedTeams.length > 0 && (
                                <span className="ml-1 px-1.5 py-0.5 bg-primary text-white text-[10px] rounded-full font-black">
                                    {selectedTeams.length}
                                </span>
                            )}
                            <ChevronDown className={cn("w-3 h-3 opacity-50 transition-transform", isTeamFilterOpen && "rotate-180")} />
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setSelectedTeams([]);
                                setStagedTeams([]);
                                setVisibleFilterColumns(prev => prev.filter(id => id !== 'team'));
                            }}
                            className={cn(
                                "px-1.5 rounded-r-md text-[12px] font-semibold transition-all shadow-sm border border-l-0 cursor-pointer h-8 flex items-center justify-center hover:bg-blue-500/30",
                                selectedTeams.length > 0 ? "bg-blue-500/20 border-blue-500 text-blue-800" : "bg-blue-500/10 border-blue-500/20 text-blue-700"
                            )}
                            title="Remove Team filter"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>

                        {isTeamFilterOpen && (
                            <div className="fixed inset-0 z-[140]" onClick={() => setIsTeamFilterOpen(false)} />
                        )}
                        <AnimatePresence>
                            {isTeamFilterOpen && (
                                <motion.div
                                    key="team-filter-dropdown"
                                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                    className="absolute top-full left-0 mt-2 w-64 bg-card rounded-2xl shadow-2xl border border-border z-[150] overflow-hidden ring-1 ring-black/5"
                                >
                                    <div className="p-3.5 border-b border-border/60 flex items-center justify-between">
                                        <span className="text-xs font-black uppercase text-foreground">Select Teams</span>
                                        <button onClick={() => setIsTeamFilterOpen(false)} className="text-muted-foreground hover:text-foreground">
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                    <div className="p-2 space-y-0.5 max-h-56 overflow-y-auto custom-scrollbar">
                                        {(teams || []).map((tm: any) => (
                                            <label key={tm.id} className="flex items-center gap-2.5 px-3 py-2 hover:bg-muted/50 rounded-xl cursor-pointer text-xs font-semibold text-foreground">
                                                <input
                                                    type="checkbox"
                                                    checked={stagedTeams.includes(tm.name || tm.id)}
                                                    onChange={(e) => {
                                                        const val = tm.name || tm.id;
                                                        if (e.target.checked) setStagedTeams([...stagedTeams, val]);
                                                        else setStagedTeams(stagedTeams.filter(x => x !== val));
                                                    }}
                                                    className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                                                />
                                                <span className="truncate">{tm.name}</span>
                                            </label>
                                        ))}
                                    </div>
                                    <div className="p-2.5 bg-muted/40 border-t border-border/60 flex items-center justify-between">
                                        <button
                                            onClick={() => setStagedTeams([])}
                                            className="text-xs font-bold text-muted-foreground hover:text-foreground"
                                        >
                                            Clear
                                        </button>
                                        <div className="flex gap-2">
                                            <button
                                                onClick={() => setIsTeamFilterOpen(false)}
                                                className="px-3 py-1 text-xs font-bold text-muted-foreground hover:bg-card rounded-lg"
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                onClick={() => {
                                                    setSelectedTeams(stagedTeams);
                                                    setIsTeamFilterOpen(false);
                                                    setCurrentPage(1);
                                                }}
                                                className="px-3 py-1 bg-primary text-white text-xs font-black rounded-lg shadow-sm hover:bg-primary/90"
                                            >
                                                Apply
                                            </button>
                                        </div>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                )}

                {/* Category Filter Split Chip */}
                {visibleFilterColumns.includes('category') && (
                    <div className="relative flex items-center shrink-0">
                        <button
                            type="button"
                            onClick={() => {
                                setIsCategoryFilterOpen(!isCategoryFilterOpen);
                                setStagedCategories(selectedCategories);
                            }}
                            className={cn(
                                "flex items-center gap-1.5 pl-2.5 pr-1.5 rounded-l-md text-[12px] font-semibold transition-all shadow-sm border border-r-0 cursor-pointer h-8 whitespace-nowrap",
                                selectedCategories.length > 0 ? "bg-slate-500/20 border-slate-500 text-slate-800" : "bg-slate-500/10 border-slate-500/20 text-slate-700 hover:bg-slate-500/20"
                            )}
                        >
                            <div className="flex items-center gap-1.5">
                                <Tag className="w-3.5 h-3.5 text-slate-600" />
                                <span>Category</span>
                            </div>
                            {selectedCategories.length > 0 && (
                                <span className="ml-1 px-1.5 py-0.5 bg-primary text-white text-[10px] rounded-full font-black">
                                    {selectedCategories.length}
                                </span>
                            )}
                            <ChevronDown className={cn("w-3 h-3 opacity-50 transition-transform", isCategoryFilterOpen && "rotate-180")} />
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setSelectedCategories([]);
                                setStagedCategories([]);
                                setVisibleFilterColumns(prev => prev.filter(id => id !== 'category'));
                            }}
                            className={cn(
                                "px-1.5 rounded-r-md text-[12px] font-semibold transition-all shadow-sm border border-l-0 cursor-pointer h-8 flex items-center justify-center hover:bg-slate-500/30",
                                selectedCategories.length > 0 ? "bg-slate-500/20 border-slate-500 text-slate-800" : "bg-slate-500/10 border-slate-500/20 text-slate-700"
                            )}
                            title="Remove Category filter"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>

                        {isCategoryFilterOpen && (
                            <div className="fixed inset-0 z-[140]" onClick={() => setIsCategoryFilterOpen(false)} />
                        )}
                        <AnimatePresence>
                            {isCategoryFilterOpen && (
                                <motion.div
                                    key="category-filter-dropdown"
                                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                    className="absolute top-full left-0 mt-2 w-64 bg-card rounded-2xl shadow-2xl border border-border z-[150] overflow-hidden ring-1 ring-black/5"
                                >
                                    <div className="p-3.5 border-b border-border/60 flex items-center justify-between">
                                        <span className="text-xs font-black uppercase text-foreground">Select Categories</span>
                                        <button onClick={() => setIsCategoryFilterOpen(false)} className="text-muted-foreground hover:text-foreground">
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                    <div className="p-2 space-y-0.5 max-h-56 overflow-y-auto custom-scrollbar">
                                        {(categories || []).map((cat: any) => (
                                            <label key={cat.id} className="flex items-center gap-2.5 px-3 py-2 hover:bg-muted/50 rounded-xl cursor-pointer text-xs font-semibold text-foreground">
                                                <input
                                                    type="checkbox"
                                                    checked={stagedCategories.includes(cat.name || cat.id)}
                                                    onChange={(e) => {
                                                        const val = cat.name || cat.id;
                                                        if (e.target.checked) setStagedCategories([...stagedCategories, val]);
                                                        else setStagedCategories(stagedCategories.filter(x => x !== val));
                                                    }}
                                                    className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                                                />
                                                <span className="truncate">{cat.name}</span>
                                            </label>
                                        ))}
                                    </div>
                                    <div className="p-2.5 bg-muted/40 border-t border-border/60 flex items-center justify-between">
                                        <button
                                            onClick={() => setStagedCategories([])}
                                            className="text-xs font-bold text-muted-foreground hover:text-foreground"
                                        >
                                            Clear
                                        </button>
                                        <div className="flex gap-2">
                                            <button
                                                onClick={() => setIsCategoryFilterOpen(false)}
                                                className="px-3 py-1 text-xs font-bold text-muted-foreground hover:bg-card rounded-lg"
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                onClick={() => {
                                                    setSelectedCategories(stagedCategories);
                                                    setIsCategoryFilterOpen(false);
                                                    setCurrentPage(1);
                                                }}
                                                className="px-3 py-1 bg-primary text-white text-xs font-black rounded-lg shadow-sm hover:bg-primary/90"
                                            >
                                                Apply
                                            </button>
                                        </div>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                )}

                {/* Generic / Text Column Split Chips */}
                {visibleFilterColumns
                    .filter(colId => !['asset', 'progress', 'priority', 'location', 'assignedTo', 'type', 'dueDate', 'team', 'category'].includes(colId))
                    .map(colId => {
                        const colDef = DEFAULT_WORK_ORDER_COLUMNS.find(c => c.id === colId);
                        if (!colDef) return null;
                        const val = columnFilterValues[colId] || '';
                        const isOpen = activeTextFilterCol === colId;
                        return (
                            <div key={colId} className="relative flex items-center shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setActiveTextFilterCol(isOpen ? null : colId)}
                                    className={cn(
                                        "flex items-center gap-1.5 pl-2.5 pr-1.5 rounded-l-md text-[12px] font-semibold transition-all shadow-sm border border-r-0 cursor-pointer h-8 whitespace-nowrap",
                                        val.trim() 
                                            ? "bg-slate-500/20 border-slate-500 text-slate-800" 
                                            : "bg-slate-500/10 border-slate-500/20 text-slate-700 hover:bg-slate-500/20"
                                    )}
                                >
                                    <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                                    <span>{colDef.label}</span>
                                    {val.trim() && (
                                        <span className="ml-1 px-1.5 py-0.5 bg-primary text-white text-[10px] rounded-full max-w-[80px] truncate">
                                            {val}
                                        </span>
                                    )}
                                    <ChevronDown className={cn("w-3 h-3 opacity-50 transition-transform", isOpen && "rotate-180")} />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        handleClearColumnFilter(colId);
                                        setVisibleFilterColumns(prev => prev.filter(id => id !== colId));
                                    }}
                                    className={cn(
                                        "px-1.5 rounded-r-md text-[12px] font-semibold transition-all shadow-sm border border-l-0 cursor-pointer h-8 flex items-center justify-center hover:bg-slate-500/30",
                                        val.trim() ? "bg-slate-500/20 border-slate-500 text-slate-800" : "bg-slate-500/10 border-slate-500/20 text-slate-700"
                                    )}
                                    title={`Remove ${colDef.label} filter`}
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                                {isOpen && (
                                    <div className="fixed inset-0 z-[140]" onClick={() => setActiveTextFilterCol(null)} />
                                )}
                                <AnimatePresence>
                                    {isOpen && (
                                        <motion.div
                                            key={`text-filter-${colId}`}
                                            initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                            animate={{ opacity: 1, y: 0, scale: 1 }}
                                            exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                            className="absolute top-full left-0 mt-2 w-72 bg-card rounded-2xl shadow-2xl border border-border z-[150] p-3 overflow-hidden ring-1 ring-black/5"
                                        >
                                            <div className="flex items-center justify-between pb-2 border-b border-border/60 mb-2">
                                                <span className="text-xs font-black uppercase text-foreground">Filter {colDef.label}</span>
                                                <button onClick={() => setActiveTextFilterCol(null)} className="text-muted-foreground hover:text-foreground">
                                                    <X className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                            <input
                                                autoFocus
                                                type="text"
                                                placeholder={`Filter by ${colDef.label.toLowerCase()}...`}
                                                value={val}
                                                onChange={(e) => {
                                                    const next = e.target.value;
                                                    setColumnFilterValues(prev => ({ ...prev, [colId]: next }));
                                                    setCurrentPage(1);
                                                }}
                                                className="w-full px-3 py-1.5 bg-muted/50 border border-border rounded-xl text-xs outline-none focus:border-primary/80"
                                            />
                                            {val && (
                                                <button
                                                    onClick={() => {
                                                        setColumnFilterValues(prev => {
                                                            const n = { ...prev };
                                                            delete n[colId];
                                                            return n;
                                                        });
                                                    }}
                                                    className="mt-2 text-[11px] font-bold text-rose-500 hover:underline"
                                                >
                                                    Clear this filter
                                                </button>
                                            )}
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>
                        );
                    })}

                <div className="h-5 w-px bg-border mx-0.5 shrink-0" />

                {/* Bookmarked Compact Icon Toggle */}
                <button
                    onClick={() => setIsBookmarkedOnly(!isBookmarkedOnly)}
                    className={cn(
                        "w-8 h-8 flex items-center justify-center rounded-md border transition-colors shrink-0 cursor-pointer",
                        isBookmarkedOnly 
                            ? "bg-amber-500/15 border-amber-500/40 text-amber-700" 
                            : "bg-card border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                    )}
                    title={isBookmarkedOnly ? "Showing bookmarked only" : "Filter bookmarked"}
                >
                    <Star className={cn("w-3.5 h-3.5", isBookmarkedOnly ? "text-amber-500 fill-amber-500" : "text-muted-foreground")} />
                </button>

                {/* Archived Compact Icon Toggle */}
                <button
                    onClick={() => setHideArchived(!hideArchived)}
                    className={cn(
                        "w-8 h-8 flex items-center justify-center rounded-md border transition-colors shrink-0 cursor-pointer",
                        !hideArchived 
                            ? "bg-purple-500/15 border-purple-500/40 text-purple-700" 
                            : "bg-card border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                    )}
                    title={hideArchived ? "Show archived work orders" : "Showing archived work orders"}
                >
                    <Archive className={cn("w-3.5 h-3.5", !hideArchived ? "text-purple-600" : "text-muted-foreground")} />
                </button>
            </div>

            {/* Right side: Action links */}
            <div className="flex items-center gap-2.5 shrink-0 pl-1">
                <button 
                    onClick={handleResetFilters}
                    className="text-[12px] font-semibold text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap cursor-pointer"
                >
                    Reset
                </button>
                <button 
                    onClick={() => queryClient.invalidateQueries({ queryKey: ['work-orders'] })}
                    className="p-1 hover:bg-muted rounded-md transition-colors text-muted-foreground hover:text-foreground cursor-pointer"
                    title="Refresh"
                >
                    <RefreshCcw className="w-3.5 h-3.5" />
                </button>
            </div>
        </div>
    );

    // Progress, type, category and team now filter on the server; only the
    // per-column text filters still work on the loaded page.
    const hasClientOnlyFilters = Object.values(columnFilterValues).some(v => v && String(v).trim());

    const handleStatusClick = (statusLabel: string) => {
        if (activeStatuses.length === 1 && activeStatuses[0] === statusLabel) {
            // Reset to default active statuses
            setActiveStatuses(['Open', 'PENDING_APPROVAL', 'In Progress', 'On Hold']);
            setLifecycleScope('OPEN');
        } else {
            setActiveStatuses([statusLabel]);
            setLifecycleScope(statusLabel === 'Complete' ? 'CLOSED' : 'OPEN');
        }
        setCurrentPage(1);
    };

    const renderStatusSummaryBar = () => (
        <div className="grid grid-cols-5 gap-3">
            {[
                { label: 'Open', color: 'bg-rose-500', dbKey: 'OPEN' },
                { label: 'PENDING_APPROVAL', color: 'bg-primary/80', display: 'Pending Approval', dbKey: 'PENDING_APPROVAL' },
                { label: 'In Progress', color: 'bg-emerald-500', dbKey: 'IN_PROGRESS' },
                { label: 'On Hold', color: 'bg-amber-500', dbKey: 'ON_HOLD' },
                { label: 'Complete', color: 'bg-slate-400', dbKey: 'COMPLETED' }
            ].map((stat) => {
                const count = (!hasClientOnlyFilters && meta?.statusCounts)
                    ? (stat.dbKey === 'COMPLETED'
                        ? ((meta.statusCounts['COMPLETED'] || 0) + (meta.statusCounts['CLOSED'] || 0))
                        : stat.dbKey === 'ON_HOLD'
                            ? ((meta.statusCounts['ON_HOLD'] || 0) + (meta.statusCounts['DEFERRED'] || 0))
                            : (meta.statusCounts[stat.dbKey] || 0))
                    : filteredWorkOrders.filter(wo => {
                        const mapped = mapStatusToBackend(wo.status);
                        if (stat.dbKey === 'COMPLETED') return mapped === 'COMPLETED' || mapped === 'CLOSED';
                        if (stat.dbKey === 'ON_HOLD') return mapped === 'ON_HOLD' || mapped === 'DEFERRED';
                        return mapped === stat.dbKey;
                    }).length;
                const isActive = activeStatuses.includes(stat.label);
                return (
                    <button
                        key={stat.label}
                        onClick={() => handleStatusClick(stat.label)}
                        className={cn(
                            "bg-card rounded-lg border px-4 py-3 flex justify-between items-center gap-2 shadow-sm relative overflow-hidden transition-all select-none hover:shadow-md cursor-pointer text-left w-full",
                            isActive
                                ? "border-border ring-2 ring-primary/10 opacity-100"
                                : "border-border opacity-50 hover:opacity-80"
                        )}
                    >
                        <div className={cn("absolute left-0 top-0 bottom-0 w-1", stat.color)} />
                        <span className="text-[13px] font-semibold text-foreground truncate">{stat.display || stat.label}</span>
                        <span className="text-xl font-semibold text-foreground leading-none tabular-nums">{count}</span>
                    </button>
                );
            })}
        </div>
    );

    const totalDisplayCount = (!hasClientOnlyFilters && typeof meta?.total === 'number')
        ? meta.total
        : filteredWorkOrders.length;

    const renderSubHeader = () => (
        <div className="h-12 flex items-center justify-between gap-3 px-4 xl:px-5 bg-card border-b border-border z-40">
            <div className="flex items-center gap-4">
                <span className="text-[13px] font-semibold text-foreground whitespace-nowrap">
                    {totalDisplayCount} <span className="font-normal text-muted-foreground">{totalDisplayCount === 1 ? 'job card' : 'job cards'}</span>
                </span>

                {/* Open / Closed / All Lifecycle Scope Toggle (A.4.10 behavior) */}
                <div 
                    role="tablist"
                    aria-label="Job card lifecycle scope"
                    className="inline-flex items-center p-0.5 bg-muted/80 rounded-lg border border-border/70 text-[13px] font-medium"
                >
                    <button
                        type="button"
                        role="tab"
                        aria-selected={lifecycleScope === 'OPEN'}
                        onClick={() => { setLifecycleScope('OPEN'); setCurrentPage(1); }}
                        className={cn(
                            "h-8 px-3 rounded-md transition-colors flex items-center gap-1.5 cursor-pointer",
                            lifecycleScope === 'OPEN'
                                ? "bg-primary text-white shadow-sm font-semibold"
                                : "text-muted-foreground hover:text-foreground hover:bg-muted"
                        )}
                        title="Show open job cards only (excludes Completed and Closed)"
                    >
                        <span>Open</span>
                        <span className={cn(
                            "px-1.5 rounded-full text-[11px] font-semibold tabular-nums",
                            lifecycleScope === 'OPEN' ? "bg-white/25 text-white" : "bg-muted-foreground/15 text-muted-foreground"
                        )}>
                            {openCount}
                        </span>
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={lifecycleScope === 'CLOSED'}
                        onClick={() => { setLifecycleScope('CLOSED'); setCurrentPage(1); }}
                        className={cn(
                            "h-8 px-3 rounded-md transition-colors flex items-center gap-1.5 cursor-pointer",
                            lifecycleScope === 'CLOSED'
                                ? "bg-primary text-white shadow-sm font-semibold"
                                : "text-muted-foreground hover:text-foreground hover:bg-muted"
                        )}
                        title="Show completed and closed history"
                    >
                        <span>Closed</span>
                        <span className={cn(
                            "px-1.5 rounded-full text-[11px] font-semibold tabular-nums",
                            lifecycleScope === 'CLOSED' ? "bg-white/25 text-white" : "bg-muted-foreground/15 text-muted-foreground"
                        )}>
                            {closedCount}
                        </span>
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={lifecycleScope === 'ALL'}
                        onClick={() => { setLifecycleScope('ALL'); setCurrentPage(1); }}
                        className={cn(
                            "h-8 px-3 rounded-md transition-colors flex items-center gap-1.5 cursor-pointer",
                            lifecycleScope === 'ALL'
                                ? "bg-primary text-white shadow-sm font-semibold"
                                : "text-muted-foreground hover:text-foreground hover:bg-muted"
                        )}
                        title="Pull all history across all stages"
                    >
                        <span>All</span>
                        <span className={cn(
                            "px-1.5 rounded-full text-[11px] font-semibold tabular-nums",
                            lifecycleScope === 'ALL' ? "bg-white/25 text-white" : "bg-muted-foreground/15 text-muted-foreground"
                        )}>
                            {allCount}
                        </span>
                    </button>
                </div>
            </div>
            
            <div className="flex items-center gap-4">
                <div className="flex items-center gap-4">
                    {/* Columns Dropdown Button */}
                    <div className="relative">
                        <button
                            ref={columnsButtonRef}
                            onClick={() => {
                                if (!isColumnsOpen && columnsButtonRef.current) {
                                    const rect = columnsButtonRef.current.getBoundingClientRect();
                                    const popupW = 320;
                                    const estH = 420;
                                    const x = Math.min(Math.max(12, rect.left), Math.max(12, window.innerWidth - popupW - 12));
                                    const y = Math.min(Math.max(12, rect.bottom + 8), Math.max(12, window.innerHeight - estH - 12));
                                    setColumnsPopupPos({ x, y });
                                }
                                setIsColumnsOpen(!isColumnsOpen);
                            }}
                            className="flex items-center gap-2 h-8 px-3 bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 rounded-lg transition-colors font-semibold text-[13px] cursor-pointer border border-rose-500/20"
                            title="Configure table columns, order, and freeze"
                        >
                            <Layout className="w-3.5 h-3.5 text-rose-600" />
                            <span>Columns</span>
                        </button>

                        {typeof document !== 'undefined' && createPortal(
                            <>
                                {isColumnsOpen && (
                                    <div className="fixed inset-0 z-[1190]" onClick={() => setIsColumnsOpen(false)} />
                                )}
                                <AnimatePresence>
                                    {isColumnsOpen && (
                                        <motion.div
                                            key="work-order-columns-dropdown"
                                            initial={{ opacity: 0, scale: 0.96 }}
                                            animate={{ opacity: 1, scale: 1 }}
                                            exit={{ opacity: 0, scale: 0.96 }}
                                            style={{ left: columnsPopupPos.x, top: columnsPopupPos.y }}
                                            className="fixed w-80 max-h-[min(420px,calc(100vh-24px))] flex flex-col bg-card rounded-2xl shadow-2xl border border-border z-[1200] overflow-hidden ring-1 ring-black/10"
                                        >
                                            {/* Draggable Header */}
                                            <div
                                                onMouseDown={(e) => {
                                                    if ((e.target as HTMLElement).closest('button')) return;
                                                    e.preventDefault();
                                                    columnsDragOffsetRef.current = {
                                                        x: e.clientX - columnsPopupPos.x,
                                                        y: e.clientY - columnsPopupPos.y,
                                                    };
                                                    setIsDraggingColumnsPopup(true);
                                                }}
                                                title="Drag to move popup anywhere"
                                                className={cn(
                                                    "px-3.5 py-2.5 border-b border-border/60 bg-muted/40 flex items-center justify-between gap-2 select-none shrink-0",
                                                    isDraggingColumnsPopup ? "cursor-grabbing" : "cursor-grab"
                                                )}
                                            >
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                    <GripVertical className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                                    <span className="text-xs font-black uppercase tracking-wider text-foreground truncate">Table Columns</span>
                                                    <span className="text-[10px] text-muted-foreground font-bold shrink-0">
                                                        ({activeVisibleColumns.length}/{columnOrder.length})
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={handleResetColumnOrder}
                                                        title="Reset column order to default"
                                                        className="text-[11px] font-bold text-primary hover:text-primary/80 transition-colors flex items-center gap-1 cursor-pointer"
                                                    >
                                                        <RotateCcw className="w-3 h-3" />
                                                        Reset
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsColumnsOpen(false)}
                                                        title="Close"
                                                        className="p-0.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                                                    >
                                                        <X className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </div>

                                    {/* Column Freezing Quick Stepper */}
                                    <div className="px-3.5 py-2.5 bg-primary/5 border-b border-border/40 flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-1.5 min-w-0">
                                            <Pin className="w-3.5 h-3.5 text-primary shrink-0" />
                                            <div className="min-w-0">
                                                <span className="text-xs font-bold text-foreground block truncate">Freeze on Scroll</span>
                                                <span className="text-[10px] text-muted-foreground block truncate">
                                                    {tableFreezeCount === 0 
                                                        ? 'No columns frozen' 
                                                        : `First ${tableFreezeCount} ${tableFreezeCount === 1 ? 'column' : 'columns'} locked`} (Default: 3)
                                                </span>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1 bg-background border border-border/80 rounded-lg p-0.5 shadow-sm shrink-0">
                                            <button
                                                type="button"
                                                disabled={tableFreezeCount <= 0}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleUpdateFreezeCount(tableFreezeCount - 1);
                                                }}
                                                title="Freeze one fewer column"
                                                className="w-5 h-5 flex items-center justify-center rounded text-xs font-bold text-foreground/80 hover:bg-muted disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                            >
                                                -
                                            </button>
                                            <span className="text-xs font-black text-primary px-1.5 min-w-[20px] text-center" title={`${tableFreezeCount} columns locked to the left`}>
                                                {tableFreezeCount}
                                            </span>
                                            <button
                                                type="button"
                                                disabled={tableFreezeCount >= activeVisibleColumns.length}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleUpdateFreezeCount(tableFreezeCount + 1);
                                                }}
                                                title="Freeze one more column"
                                                className="w-5 h-5 flex items-center justify-center rounded text-xs font-bold text-foreground/80 hover:bg-muted disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                            >
                                                +
                                            </button>
                                        </div>
                                    </div>

                                    {/* Search columns input */}
                                    <div className="p-2 border-b border-border/40">
                                        <div className="flex items-center gap-2 px-2.5 py-1.5 bg-muted/50 rounded-xl border border-border">
                                            <Search className="w-3.5 h-3.5 text-muted-foreground" />
                                            <input
                                                type="text"
                                                placeholder="Search columns..."
                                                value={columnSearch}
                                                onChange={(e) => setColumnSearch(e.target.value)}
                                                className="w-full bg-transparent text-xs font-medium outline-none placeholder:text-muted-foreground/60"
                                            />
                                        </div>
                                    </div>

                                    {/* Column List with drag/reorder & toggle */}
                                    <div className="max-h-[220px] flex-1 min-h-0 overflow-y-auto custom-scrollbar divide-y divide-border/20">
                                        {columnOrder
                                            .filter(col => !columnSearch.trim() || col.label.toLowerCase().includes(columnSearch.trim().toLowerCase()))
                                            .map((col, colIdx) => (
                                                <div
                                                    key={col.id}
                                                    draggable={!col.locked}
                                                    onDragStart={(e) => {
                                                        if (col.locked) return;
                                                        e.dataTransfer?.setData('text/plain', col.id);
                                                        setDraggedColumnId(col.id);
                                                    }}
                                                    onDragOver={(e) => {
                                                        e.preventDefault();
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
                                                        "flex items-center gap-2.5 px-3.5 py-2 hover:bg-muted/50 transition-all select-none",
                                                        col.locked ? "opacity-60 cursor-not-allowed" : "cursor-grab active:cursor-grabbing",
                                                        draggedColumnId === col.id && "opacity-30 bg-primary/10 border-dashed border-2 border-primary/40 rounded-lg",
                                                        dragOverColumnId === col.id && dropPosition === 'above' && "border-t-2 border-t-primary bg-primary/5",
                                                        dragOverColumnId === col.id && dropPosition === 'below' && "border-b-2 border-b-primary bg-primary/5"
                                                    )}
                                                >
                                                    <div className="p-0.5 text-muted-foreground group-hover:text-primary shrink-0" title={col.locked ? "Locked column" : "Drag to reorder column"}>
                                                        <GripVertical className="w-4 h-4" />
                                                    </div>
                                                    <input
                                                        type="checkbox"
                                                        disabled={col.locked}
                                                        checked={col.locked || (visibleColumns[col.id] !== undefined ? !!visibleColumns[col.id] : true)}
                                                        onChange={() => handleToggleColumnVisibility(col.id)}
                                                        className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-0 shrink-0 cursor-pointer"
                                                    />
                                                    <span
                                                        className={cn("text-[13px] font-medium text-foreground/90 flex-1 truncate", !col.locked && "cursor-pointer")}
                                                        onClick={() => { if (!col.locked) handleToggleColumnVisibility(col.id); }}
                                                    >
                                                        {col.label}
                                                    </span>
                                                    {colIdx < tableFreezeCount && (
                                                        <span className="text-[9px] font-black uppercase tracking-wider text-sky-700 bg-sky-500/10 px-1 py-0.5 rounded border border-sky-500/20 shrink-0 flex items-center gap-0.5">
                                                            <Pin className="w-2.5 h-2.5" />
                                                            Frozen
                                                        </span>
                                                    )}
                                                    {/* Move up / down buttons */}
                                                    {!col.locked && (
                                                        <div className="flex items-center gap-0.5 shrink-0">
                                                            <button
                                                                type="button"
                                                                disabled={colIdx <= 1}
                                                                onClick={(e) => { e.stopPropagation(); handleMoveColumn(col.id, 'up'); }}
                                                                className="p-1 hover:bg-muted rounded text-slate-400 hover:text-foreground disabled:opacity-20 cursor-pointer"
                                                                title="Move column up"
                                                            >
                                                                <ArrowUp className="w-3 h-3" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={colIdx >= columnOrder.length - 1}
                                                                onClick={(e) => { e.stopPropagation(); handleMoveColumn(col.id, 'down'); }}
                                                                className="p-1 hover:bg-muted rounded text-slate-400 hover:text-foreground disabled:opacity-20 cursor-pointer"
                                                                title="Move column down"
                                                            >
                                                                <ArrowDown className="w-3 h-3" />
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                    </div>

                                    {/* Footer actions: Reset & Save as Default View */}
                                    <div className="p-2 border-t border-border/60 bg-muted/30 flex items-center justify-between gap-2">
                                        <button
                                            type="button"
                                            onClick={handleResetColumnOrder}
                                            className="px-2.5 py-1.5 rounded-xl border border-border bg-card hover:bg-muted text-foreground/80 text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer shadow-2xs"
                                            title="Reset order, visibility, and freeze count to configured default"
                                        >
                                            <RotateCcw className="w-3 h-3" />
                                            <span>Reset Defaults</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleSaveDefaultColumnsView}
                                            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-primary text-white text-[11px] font-bold hover:bg-primary/90 transition-all shadow-sm active:scale-95 cursor-pointer"
                                            title="Save current columns, ordering, and freeze count as default"
                                        >
                                            <Check className="w-3.5 h-3.5" />
                                            <span>Save as Default View</span>
                                        </button>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                            </>,
                            document.body
                        )}
                    </div>

                    <div className="h-6 w-px bg-muted mx-1" />

                    <div className="relative flex items-center gap-2">
                        <button
                            onClick={() => setIsSortDropdownOpen(!isSortDropdownOpen)}
                            className={cn(
                                "flex items-center gap-2 text-[13px] font-bold transition-colors hover:text-primary",
                                isSortDropdownOpen ? "text-primary" : "text-gray-600"
                            )}
                        >
                            <ArrowUpDown className="w-4 h-4" />
                            Sort: {sortBy}
                        </button>
                        
                        <button
                            onClick={() => setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc')}
                            className="p-1 rounded-md text-gray-400 hover:text-primary hover:bg-primary/10 transition-colors"
                            title={`Toggle sort order (currently ${sortOrder === 'desc' ? 'Descending' : 'Ascending'})`}
                        >
                            {sortOrder === 'desc' ? <ArrowDown className="w-4 h-4" /> : <ArrowUp className="w-4 h-4" />}
                        </button>

                        {isSortDropdownOpen && (
                            <>
                                <div className="fixed inset-0 z-[110]" onClick={() => setIsSortDropdownOpen(false)} />
                                <div className="absolute top-full left-0 mt-3 w-64 popover-solid rounded-2xl z-[120] overflow-hidden animate-in fade-in zoom-in-95 duration-200 shadow-2xl">
                                    <div className="flex items-center justify-between px-5 py-4 border-b border-gray-50">
                                        <span className="text-[15px] font-bold text-foreground">Sort By</span>
                                        <button onClick={() => setIsSortDropdownOpen(false)} className="p-1.5 hover:bg-muted rounded-lg transition-colors text-slate-400">
                                            <XIcon className="w-4 h-4" />
                                        </button>
                                    </div>
                                    <div className="py-2 px-1 max-h-[320px] overflow-y-auto custom-scrollbar">
                                        {sortOptions.map((option) => (
                                            <button
                                                key={option}
                                                onClick={() => {
                                                    setSortBy(option);
                                                    setIsSortDropdownOpen(false);
                                                }}
                                                className={cn(
                                                    "w-full flex items-center justify-between px-4 py-2.5 hover:bg-transparent transition-colors text-left rounded-xl mx-0",
                                                    sortBy === option ? "text-primary bg-primary/10" : "text-foreground/90"
                                                )}
                                            >
                                                <span className="text-[13px] font-semibold">{option}</span>
                                                {sortBy === option && <Check className="w-4 h-4 text-primary stroke-[3px]" />}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );


    if (isMobile) {
        return <MobileWorkOrders />;
    }

    return (
        <div className="flex h-full bg-transparent overflow-hidden animate-in fade-in duration-500">
            <WorkOrderFiltersModal
                isOpen={isAdvancedFiltersModalOpen}
                onClose={() => setIsAdvancedFiltersModalOpen(false)}
                activeFilters={{
                    ...advancedFilters,
                    hideArchived,
                    activeStatuses,
                    selectedPriorities,
                    selectedLocationIds,
                    selectedAssetIds,
                    selectedAssignees: selectedAssigneeIds,
                    selectedTeams,
                    showAllReactiveRepeating
                }}
                onApply={(filters) => {
                    if (filters.hideArchived !== undefined) setHideArchived(filters.hideArchived);
                    if (filters.activeStatuses) setActiveStatuses(filters.activeStatuses);
                    if (filters.selectedPriorities) setSelectedPriorities(filters.selectedPriorities);
                    if (filters.selectedLocationIds) setSelectedLocationIds(filters.selectedLocationIds);
                    if (filters.selectedAssetIds) setSelectedAssetIds(filters.selectedAssetIds);
                    if (filters.selectedAssignees) setSelectedAssigneeIds(filters.selectedAssignees);
                    if (filters.selectedTeams) setSelectedTeams(filters.selectedTeams);
                    if (filters.maintenanceType) {
                        setShowAllReactiveRepeating(filters.maintenanceType === 'REACTIVE' ? 'Reactive Only' : filters.maintenanceType === 'PREVENTATIVE' ? 'Repeating Only' : 'All');
                    }
                    setAdvancedFilters(filters);
                }}
            />


            {/* --- MAIN PAGE CONTENT --- */}
            <div className="flex-1 flex flex-col h-full overflow-hidden bg-transparent">
                {renderPageHeader()}
                {renderSubHeader()}
                {renderFilterBar()}
                {/* --- MAIN CONTENT --- */}
                {currentView === 'Column' && (
                    <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={handleDragEnd}>
                        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-4 xl:px-5 py-3 space-y-3">
                            {/* 1. Global Status Summary Bar */}
                            {renderStatusSummaryBar()}

                            {/* 2. Assignee Grouped Kanban Boards */}
                            <div className="space-y-3">
                                {(() => {
                                    const kanbanColumns = [
                                        { key: 'Open', label: 'Open', accent: 'bg-rose-500', match: (s: string) => s === 'Open' || s === 'OPEN' },
                                        { key: 'PENDING_APPROVAL', label: 'Pending Approval', accent: 'bg-primary/80', match: (s: string) => s === 'PENDING_APPROVAL' },
                                        { key: 'In Progress', label: 'In Progress', accent: 'bg-emerald-500', match: (s: string) => s === 'In Progress' || s === 'IN_PROGRESS' },
                                        { key: 'On Hold', label: 'On Hold', accent: 'bg-amber-500', match: (s: string) => s === 'On Hold' || s === 'ON_HOLD' || s === 'Deferred' || s === 'DEFERRED' },
                                        { key: 'Complete', label: 'Complete', accent: 'bg-slate-400', match: (s: string) => s === 'Complete' || s === 'COMPLETED' || s === 'COMPLETE' || s === 'Closed' || s === 'CLOSED' },
                                    ];

                                    const groupedByAssignee = filteredWorkOrders.reduce((acc: Record<string, typeof filteredWorkOrders>, wo) => {
                                        const assignee = wo.assignee || 'No Assignee';
                                        if (!acc[assignee]) acc[assignee] = [];
                                        acc[assignee].push(wo);
                                        return acc;
                                    }, {});

                                    return Object.keys(groupedByAssignee).sort().map(assignee => {
                                        const isCollapsed = collapsedGroups.includes(assignee);
                                        const userOrders = groupedByAssignee[assignee];
                                        const rawEstHours = userOrders.reduce((sum: number, wo: any) => sum + (Number(wo.estimatedHours) || Number(wo.durationHours) || Number(wo.pmSchedule?.durationHours) || 0), 0);
                                        const totalEstHours = Number(rawEstHours.toFixed(1));
                                        const initials = assignee === 'No Assignee' ? 'N/A' : (assignee.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase());
                                        const userProfile = users.find(u => u.name === assignee);
                                        
                                        return (
                                            <div key={assignee} className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
                                                {/* Assignee Header */}
                                                <button 
                                                    onClick={() => setCollapsedGroups(prev => 
                                                        isCollapsed ? prev.filter(a => a !== assignee) : [...prev, assignee]
                                                    )}
                                                    className="w-full flex items-center justify-between px-3 py-2 bg-muted/30 hover:bg-muted/60 transition-colors text-left"
                                                >
                                                    <div className="flex items-center gap-3">
                                                        <div className="bg-card border border-border rounded-md p-0.5">
                                                            {isCollapsed ? <ChevronRight className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-600" />}
                                                        </div>
                                                        <div className="relative">
                                                            <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-[11px] font-semibold text-muted-foreground border border-border">
                                                                {initials}
                                                            </div>
                                                            {userProfile && (userProfile as any).jobTitle && (
                                                                <span className="sr-only">{(userProfile as any).jobTitle}</span>
                                                            )}
                                                        </div>
                                                        <div className="flex flex-col">
                                                            <div className="flex items-center gap-2">
                                                                <span className="text-[14px] font-semibold text-foreground">{assignee}</span>
                                                                {userProfile && (userProfile as any).jobTitle && (
                                                                    <span className="text-[11px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">{(userProfile as any).jobTitle}</span>
                                                                )}
                                                            </div>
                                                            <div className="flex items-center gap-2">
                                                                <span className="text-[12px] text-muted-foreground">{userOrders.length} {userOrders.length === 1 ? 'job card' : 'job cards'}</span>
                                                                <div className="h-3 w-px bg-border" />
                                                                <div className="flex items-center gap-1">
                                                                    <Timer className="w-3 h-3 text-muted-foreground" />
                                                                    <span className={cn(
                                                                        "text-[12px] font-semibold",
                                                                        totalEstHours > 40 ? "text-rose-500" : "text-emerald-500"
                                                                    )}>
                                                                        Workload: {totalEstHours}h
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </button>

                                                {!isCollapsed && (
                                                    <div className="p-2.5 grid gap-2.5 items-start bg-card border-t border-border overflow-x-auto custom-scrollbar" style={{ gridTemplateColumns: 'repeat(5, minmax(210px, 1fr))' }}>
                                                        {kanbanColumns.map(col => {
                                                            const columnOrders = userOrders.filter(o => col.match(String(o.status || '')));
                                                            return (
                                                                <KanbanColumn 
                                                                    key={`${assignee}-${col.key}`} 
                                                                    id={`droppable-${assignee}--${col.key}`}
                                                                    title={col.label}
                                                                    accentClass={col.accent}
                                                                    orders={columnOrders}
                                                                    jobNumberOf={getJobNumber}
                                                                    onCardClick={(order) => { setSelectedWorkOrder(order); setIsDetailModalOpen(true); }}
                                                                    onAddTime={(id) => { setTimeLogTargetId(id); setIsAddTimeModalOpen(true); }}
                                                                />
                                                            );
                                                        })}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    });
                                })()}
                            </div>
                        </div>
                    </DndContext>
                )}

                {currentView === 'Table' && (
                    <div className="flex-1 min-h-0 bg-transparent px-4 xl:px-5 py-3 overflow-hidden flex flex-col">
                        <div className="flex-1 min-h-0 bg-card rounded-xl border border-border shadow-sm flex flex-col overflow-hidden">
                            <div className="flex-1 min-h-0 overflow-auto custom-scrollbar">
                            <table className="w-full text-left border-collapse" style={{ minWidth: 32 + activeVisibleColumns.reduce((sum, c) => sum + getColWidth(c.id), 0) + 96 }}>
                                <thead>
                                    <tr>
                                        <th className="w-[32px] min-w-[32px] max-w-[32px] px-2 py-2 sticky top-0 left-0 z-40 bg-primary">
                                            <div
                                                onClick={toggleAll}
                                                className={cn(
                                                    "w-4 h-4 rounded border flex items-center justify-center cursor-pointer transition-all",
                                                    selectedRows.length > 0 && selectedRows.length === filteredWorkOrders.length
                                                        ? "bg-white border-white"
                                                        : "border-white/60 bg-transparent hover:border-white"
                                                )}
                                            >
                                                {selectedRows.length > 0 && selectedRows.length === filteredWorkOrders.length && <Check className="w-3 h-3 text-primary stroke-[3px]" />}
                                            </div>
                                        </th>
                                        {activeVisibleColumns.map((col, idx) => {
                                            const frozen = idx < tableFreezeCount;
                                            return (
                                                <th
                                                    key={col.id}
                                                    style={{ width: getColWidth(col.id), minWidth: getColWidth(col.id), ...(frozen ? { left: getColLeftOffset(idx) } : {}) }}
                                                    className={cn(
                                                        "px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-white whitespace-nowrap sticky top-0 bg-primary",
                                                        frozen ? "z-40" : "z-30",
                                                        frozen && idx === tableFreezeCount - 1 && "border-r border-white/20"
                                                    )}
                                                >
                                                    {col.label}
                                                </th>
                                            );
                                        })}
                                        <th className="w-[96px] min-w-[96px] px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-white text-right sticky top-0 right-0 z-40 bg-primary">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {isLoading ? (
                                        [...Array(6)].map((_, i) => (
                                            <tr key={i} className="animate-pulse">
                                                <td className="px-2 py-3"><div className="w-4 h-4 bg-muted rounded" /></td>
                                                <td colSpan={activeVisibleColumns.length + 1} className="px-3 py-3"><div className="h-3.5 bg-muted rounded w-full" /></td>
                                            </tr>
                                        ))
                                    ) : (
                                        (filteredWorkOrders as WorkOrderSync[]).map((order) => {
                                            const isSelected = selectedRows.includes(order.id);
                                            // Sticky cells need a solid background that follows the row's hover/selected state.
                                            const stickyBg = isSelected ? "bg-[color-mix(in_srgb,var(--color-primary)_5%,var(--color-card))]" : "bg-card group-hover:bg-[color-mix(in_srgb,var(--color-muted)_60%,var(--color-card))]";
                                            return (
                                                <tr
                                                    key={order.id}
                                                    className={cn(
                                                        "group cursor-pointer transition-colors",
                                                        isSelected ? "bg-primary/5" : "hover:bg-muted/60"
                                                    )}
                                                    onClick={() => {
                                                        setSelectedWorkOrder(order);
                                                        setIsDetailModalOpen(true);
                                                    }}
                                                >
                                                    <td
                                                        className={cn("w-[32px] min-w-[32px] max-w-[32px] px-2 py-2 sticky left-0 z-20", stickyBg)}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            toggleRow(order.id);
                                                        }}
                                                    >
                                                        <div className={cn(
                                                            "w-4 h-4 rounded border flex items-center justify-center transition-all",
                                                            isSelected ? "bg-primary border-primary" : "border-border bg-card group-hover:border-primary/50"
                                                        )}>
                                                            {isSelected && <Check className="w-3 h-3 text-white stroke-[3px]" />}
                                                        </div>
                                                    </td>
                                                    {activeVisibleColumns.map((col, idx) => {
                                                        const frozen = idx < tableFreezeCount;
                                                        return (
                                                            <td
                                                                key={col.id}
                                                                style={{ width: getColWidth(col.id), minWidth: getColWidth(col.id), maxWidth: getColWidth(col.id), ...(frozen ? { left: getColLeftOffset(idx) } : {}) }}
                                                                className={cn(
                                                                    "px-3 py-2 align-middle text-[13px] text-foreground",
                                                                    frozen && cn("sticky z-20", stickyBg),
                                                                    frozen && idx === tableFreezeCount - 1 && "border-r border-border"
                                                                )}
                                                            >
                                                                {renderWorkOrderCell(col.id, order)}
                                                            </td>
                                                        );
                                                    })}
                                                    <td className={cn("w-[96px] min-w-[96px] px-3 py-2 sticky right-0 z-10 border-l border-border", stickyBg)}>
                                                        <div className="flex items-center justify-end gap-1">
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setSelectedWorkOrder(order);
                                                                    setIsDetailModalOpen(true);
                                                                    setTimeout(() => window.print(), 350);
                                                                }}
                                                                className="w-7 h-7 rounded-lg bg-sky-500/10 hover:bg-sky-500 text-sky-600 hover:text-white flex items-center justify-center transition-colors border border-sky-500/20"
                                                                title="Print Job Card"
                                                            >
                                                                <Printer className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    shareWorkOrder.mutate(order.id);
                                                                }}
                                                                className="w-7 h-7 rounded-lg bg-primary/10 hover:bg-primary text-primary hover:text-white flex items-center justify-center transition-colors border border-primary/20"
                                                                title="Share Job Card"
                                                            >
                                                                <Share2 className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>

                        {!isLoading && filteredWorkOrders.length === 0 && (
                            <div className="py-6">
                                <EmptyState
                                    variant="search"
                                    title="No work orders match your filters"
                                    description="Try clearing some filters or adjusting your search term to see results."
                                    size="md"
                                />
                            </div>
                        )}
                    </div>
                </div>
            </div>
        )}

                {currentView === 'Calendar' && (
                    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
                        <div className="flex items-center justify-between gap-3 px-4 xl:px-5 py-2.5 border-b border-border bg-card shrink-0">
                            <div className="flex items-center gap-1">
                                <button onClick={handlePrevMonth} aria-label="Previous" className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
                                    <ChevronLeft className="w-4 h-4" />
                                </button>
                                <h2 className="text-base font-semibold text-foreground min-w-[150px] text-center">
                                    {calendarDate.toLocaleString('default', { month: 'long', year: 'numeric' })}
                                </h2>
                                <button onClick={handleNextMonth} aria-label="Next" className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                            </div>
                            <div className="flex items-center gap-2">
                                <button onClick={handleToday} className="h-8 px-3 rounded-lg border border-border bg-card text-[13px] font-semibold text-foreground hover:bg-muted transition-colors">Today</button>
                                <div className="flex h-8 p-0.5 rounded-lg bg-muted">
                                    {(['Month', 'Week'] as const).map(mode => (
                                        <button
                                            key={mode}
                                            onClick={() => setCalendarMode(mode)}
                                            className={cn("px-3 rounded-md text-[12px] font-semibold transition-colors", calendarMode === mode ? "bg-primary text-white shadow-sm" : "text-muted-foreground hover:text-foreground")}
                                        >
                                            {mode}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div className="flex-1 min-h-0 overflow-auto px-4 xl:px-5 py-3 custom-scrollbar">
                            <div className="min-w-[840px] bg-card rounded-xl border border-border overflow-hidden">
                                <div className="grid grid-cols-7 border-b border-border bg-muted/40 sticky top-0 z-10">
                                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                                        <div key={day} className="py-2 text-center text-[11px] font-semibold uppercase text-muted-foreground">{day}</div>
                                    ))}
                                </div>

                                <div className="grid grid-cols-7">
                                    {(calendarMode === 'Week' ? getWeekDays(calendarDate) : getCalendarDays(calendarDate)).map((dayInfo, i) => {
                                        const { day, month, fullDate } = dayInfo;
                                        const isToday = fullDate.toDateString() === new Date().toDateString();
                                        const isOutsideMonth = calendarMode === 'Month' && month !== 'current';
                                        const localDateStr = toLocalDateKey(fullDate);

                                        const dayWorkOrders = filteredWorkOrders.filter(wo => {
                                            const dateObj = wo.dueDate ? new Date(wo.dueDate) : wo.startDate ? new Date(wo.startDate) : null;
                                            return !!dateObj && toLocalDateKey(dateObj) === localDateStr;
                                        });
                                        const visible = calendarMode === 'Week' ? dayWorkOrders : dayWorkOrders.slice(0, 3);
                                        const hidden = dayWorkOrders.length - visible.length;

                                        return (
                                            <div key={i} className={cn(
                                                "border-r border-b border-border p-1.5 flex flex-col gap-1 [&:nth-child(7n)]:border-r-0",
                                                calendarMode === 'Week' ? "min-h-[420px]" : "min-h-[112px]",
                                                isToday && "bg-primary/[0.04]",
                                                isOutsideMonth && "bg-muted/30"
                                            )}>
                                                <span className={cn(
                                                    "self-start w-6 h-6 inline-flex items-center justify-center rounded-full text-[12px] font-semibold tabular-nums",
                                                    isToday ? "bg-primary text-white" : isOutsideMonth ? "text-muted-foreground/50" : "text-foreground"
                                                )}>
                                                    {day}
                                                </span>
                                                {visible.map((wo: WorkOrderSync) => (
                                                    <button
                                                        key={wo.id}
                                                        type="button"
                                                        onClick={() => { setSelectedWorkOrder(wo); setIsDetailModalOpen(true); }}
                                                        title={`${getJobNumber(wo)} · ${wo.title}`}
                                                        className={cn(
                                                            "w-full text-left px-1.5 py-1 rounded-md border-l-2 bg-muted/50 hover:bg-muted transition-colors min-w-0",
                                                            wo.status === 'Complete' || wo.status === 'COMPLETED' ? "border-l-slate-400" :
                                                            wo.status === 'In Progress' || wo.status === 'IN_PROGRESS' ? "border-l-emerald-500" :
                                                            wo.status === 'On Hold' || wo.status === 'ON_HOLD' ? "border-l-amber-500" :
                                                            wo.status === 'PENDING_APPROVAL' ? "border-l-primary" : "border-l-rose-500"
                                                        )}
                                                    >
                                                        <span className="block text-[11px] font-semibold text-muted-foreground tabular-nums truncate">{getJobNumber(wo)}</span>
                                                        <span className="block text-[12px] text-foreground truncate">{wo.title}</span>
                                                    </button>
                                                ))}
                                                {hidden > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => { setCalendarDate(fullDate); setCalendarMode('Week'); }}
                                                        className="text-left px-1.5 text-[11px] font-semibold text-primary hover:underline"
                                                    >
                                                        +{hidden} more
                                                    </button>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Pagination Footer - Optimized for space and persistence (Visible across all views) */}
                {meta && meta.totalPages > 1 && (
                    <div className="flex items-center justify-between px-6 py-2 border-t border-border bg-card shadow-[0_-4px_20px_rgba(0,0,0,0.05)] z-[100] shrink-0">
                        <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                            {(meta.page - 1) * meta.limit + 1}–{Math.min(meta.page * meta.limit, meta.total)} of {meta.total} records
                        </div>
                        <div className="flex items-center gap-2">
                            <button 
                                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                                disabled={meta.page === 1}
                                className="px-3 py-1.5 bg-muted/50 border border-border rounded-xl text-[11px] font-bold uppercase tracking-wider text-foreground hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-95 flex items-center gap-1.5"
                            >
                                <ChevronLeft className="w-3.5 h-3.5" />
                                Prev
                            </button>
                            
                            <div className="flex items-center gap-1">
                                {[...Array(Math.min(5, meta.totalPages))].map((_, i) => {
                                    const pageNum = i + 1;
                                    return (
                                        <button
                                            key={pageNum}
                                            onClick={() => setCurrentPage(pageNum)}
                                            className={cn(
                                                "w-8 h-8 rounded-xl text-xs font-bold transition-all",
                                                meta.page === pageNum ? "bg-primary text-white shadow-sm" : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                                            )}
                                        >
                                            {pageNum}
                                        </button>
                                    );
                                })}
                            </div>
                            <button 
                                onClick={() => setCurrentPage(prev => Math.min(meta.totalPages || 1, prev + 1))}
                                disabled={meta.page === meta.totalPages}
                                className="px-3 py-1.5 bg-muted/50 border border-border rounded-xl text-[11px] font-bold uppercase tracking-wider text-foreground hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-95 flex items-center gap-1.5"
                            >
                                Next
                                <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Work Order Detail Modal */}
            {selectedWorkOrder && (
                <WorkOrderDetailModal 
                    isOpen={isDetailModalOpen} 
                    onClose={() => {
                        setIsDetailModalOpen(false);
                        setSelectedWorkOrder(null);
                        const newParams = new URLSearchParams(searchParams);
                        newParams.delete('id');
                        setSearchParams(newParams);
                        if (paramId) {
                            navigate('/work-orders');
                        }
                    }} 
                    workOrder={selectedWorkOrder} 
                />
            )}
            {/* Create Work Order Modal */}
            <CreateWorkOrderModal 
                isOpen={isCreateModalOpen} 
                onClose={() => setIsCreateModalOpen(false)} 
            />

            {/* Add Time Modal */}
            {timeLogTargetId && (
                <AddTimeModal 
                    isOpen={isAddTimeModalOpen} 
                    onClose={() => {
                        setIsAddTimeModalOpen(false);
                        setTimeLogTargetId(null);
                    }} 
                    workOrderId={timeLogTargetId}
                    defaultWorkerId={selectedAssigneeIds[0]} // Optional: default to first filtered worker
                />
            )}

            <ConfirmationModal
                isOpen={isBulkCompleteOpen}
                onClose={() => setIsBulkCompleteOpen(false)}
                onConfirm={() => {
                    if (!bulkResolutionNotes.trim()) {
                        toast.error('Enter the work done / resolution notes');
                        return;
                    }
                    const codes = bulkFailureCodes.data || [];
                    if (codes.length > 0 && !bulkRootCause) {
                        toast.error('Select the root cause');
                        return;
                    }
                    bulkUpdateMutation.mutate({ ids: selectedRows, status: 'COMPLETED', resolutionNotes: bulkResolutionNotes.trim(), rootCauseCode: bulkRootCause || undefined });
                }}
                title="Complete Job Cards"
                message={`Mark ${selectedRows.length} selected job card${selectedRows.length === 1 ? '' : 's'} as completed. The notes below are saved as the work done on each one.`}
                confirmText="Complete"
                variant="info"
                isLoading={bulkUpdateMutation.isPending}
            >
                <textarea
                    value={bulkResolutionNotes}
                    onChange={(e) => setBulkResolutionNotes(e.target.value)}
                    placeholder="Work done / resolution notes (required)"
                    rows={3}
                    className="w-full mt-3 px-3 py-2 text-[13px] rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
                    autoFocus
                />
                {(bulkFailureCodes.data || []).length > 0 && (
                    <select
                        value={bulkRootCause}
                        onChange={(e) => setBulkRootCause(e.target.value)}
                        className="w-full mt-2 h-9 px-3 text-[13px] rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                    >
                        <option value="">Root cause (required)</option>
                        {(bulkFailureCodes.data || []).map((fc: any) => (
                            <option key={fc.id} value={fc.id}>{fc.code ? `${fc.code} · ` : ''}{fc.name}</option>
                        ))}
                    </select>
                )}
            </ConfirmationModal>

            <ConfirmationModal
                isOpen={isBulkDeleteModalOpen}
                onClose={() => setIsBulkDeleteModalOpen(false)}
                onConfirm={() => {
                    bulkDeleteMutation.mutate(selectedRows);
                    setIsBulkDeleteModalOpen(false);
                }}
                title="Delete Work Orders"
                message={`Are you sure you want to permanently delete ${selectedRows.length} selected work orders? This action cannot be undone.`}
                confirmText="Delete"
                variant="danger"
                isLoading={bulkDeleteMutation.isPending}
            />

            <ConfirmationModal
                isOpen={isSingleDeleteModalOpen}
                onClose={() => {
                    setIsSingleDeleteModalOpen(false);
                    setWorkOrderToDelete(null);
                }}
                onConfirm={() => {
                    if (workOrderToDelete) {
                        deleteWorkOrder.mutate(workOrderToDelete);
                    }
                    setIsSingleDeleteModalOpen(false);
                    setWorkOrderToDelete(null);
                }}
                title="Abort Work Order"
                message="Are you sure you want to ABORT this mission and permanently delete this work order? This action cannot be undone."
                confirmText="Abort Mission"
                variant="danger"
                isLoading={deleteWorkOrder.isPending}
            />

            <QRScannerModal
                isOpen={isScannerOpen}
                onClose={() => setIsScannerOpen(false)}
                onScan={handleScan}
            />

            {rescheduleTargetOrder && (
                <RescheduleJobCardModal
                    isOpen={isRescheduleModalOpen}
                    onClose={() => {
                        setIsRescheduleModalOpen(false);
                        setRescheduleTargetOrder(null);
                    }}
                    workOrder={rescheduleTargetOrder}
                    onSuccess={() => {
                        queryClient.invalidateQueries({ queryKey: ['work-orders'] });
                    }}
                />
            )}

            {renderBulkActions()}
        </div>
    );
};

export default WorkOrdersPage;
