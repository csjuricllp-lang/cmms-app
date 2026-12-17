import { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import {
    Search,
    Plus,
    ArrowUpDown,
    Columns,
    Check,
    Trash2,
    MoreVertical,
    Flag,
    Activity,
    ChevronLeft,
    ChevronRight,
    SlidersHorizontal,
    ChevronDown,
    Star,
    X as XIcon,
    Calendar,
    Clock,
    TrendingUp,
    MapPin,
    Users,
    List,
    Wrench,
    RotateCcw,
    Settings,
    Download,
    Upload,
    ClipboardList,
    Pin,
    GripVertical,
    ArrowUp,
    ArrowDown,
    Crown,
    UserPlus,
    UserCheck,
    Filter,
    Palette,
    Sparkles
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { CreatePMModal } from '../components/CreatePMModal';
import { PMCalendarView, resolveAssetSegment } from '../components/PMCalendarView';
import { PMOverviewView } from '../components/PMOverviewView';
import { PMPlanView } from '../components/PMPlanView';
import { PMRollingScheduleView } from '../components/PMRollingScheduleView';
import { PriorityBadge } from '../components/PriorityBadge';
import { useAssetSegments } from '../hooks/useAssetSegments';
import {
    useUsers,
    useLocations,
    usePreventiveMaintenance,
    useInfinitePreventiveMaintenance,
    useAssets,
    useTeams,
    useSavedViews,
    useCategories
} from '../hooks/useData';
import type { PMSchedule } from '../types';
import { pmFrequencyCode, pmFrequencyText } from '../lib/pmRecurrence';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'react-hot-toast';
import { EmptyState } from '../components/EmptyState';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { MobilePreventiveMaintenance } from './MobilePreventiveMaintenance';
import { ImportPMModal } from '../components/ImportPMModal';
import { useWorkOrders } from '../hooks/useWorkOrders';
import { downloadPMTemplate, exportPMSchedules } from '../utils/pm-export-utils';

export interface TableHeadFilter {
    columnId: string;
    values?: string[];
    value?: string;
    searchValue?: string;
}

// --- HELPER COMPONENTS ---

interface FilterDropdownProps {
    label: string;
    icon: any;
    children: React.ReactNode;
    isOpen: boolean;
    onToggle: () => void;
    badgeValue?: number;
    color?: string;
    onApply?: () => void;
    onCancel?: () => void;
}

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

const FilterDropdown = ({ label, icon: Icon, children, isOpen, onToggle, badgeValue, color = "primary", onApply, onCancel }: FilterDropdownProps) => (
    <div className="relative">
        <button
            onClick={onToggle}
            className={cn(
                "flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-black transition-all active:scale-95 whitespace-nowrap border h-10",
                getThemeClasses(color, !!(isOpen || badgeValue))
            )}
        >
            <Icon className={cn("w-4 h-4", (isOpen || badgeValue) ? "text-primary" : "text-slate-400")} />
            {label}
            {badgeValue ? (
                <span className="flex items-center justify-center min-w-[18px] h-[18px] bg-primary text-white text-[10px] font-black rounded-full px-1 shadow-sm">
                    {badgeValue}
                </span>
            ) : <ChevronDown className={cn("w-3.5 h-3.5 transition-transform duration-200", isOpen && "rotate-180")} />}
        </button>

        <AnimatePresence>
            {isOpen && (
                <>
                    <div className="fixed inset-0 z-[110]" onClick={onCancel || onToggle} />
                    <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.95 }}
                        transition={{ duration: 0.15, ease: "easeOut" }}
                        className="absolute top-full left-0 mt-2 w-64 bg-card dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl shadow-2xl ring-1 ring-black/5 z-[120] overflow-hidden"
                    >
                        <div className="p-1 max-h-[300px] overflow-y-auto custom-scrollbar">
                            {children}
                        </div>
                        {(onApply || onCancel) && (
                            <div className="flex items-center justify-end gap-2 p-2 bg-transparent border-t border-slate-100">
                                {onCancel && (
                                    <button onClick={onCancel} className="px-3 py-1.5 text-[11px] font-black uppercase text-muted-foreground hover:text-foreground/90">
                                        Cancel
                                    </button>
                                )}
                                {onApply && (
                                    <button onClick={onApply} className="px-4 py-1.5 bg-primary text-white text-[11px] font-black uppercase rounded-lg shadow-lg shadow-primary/20 hover:shadow-primary/30 transition-shadow">
                                        Apply
                                    </button>
                                )}
                            </div>
                        )}
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    </div>
);


export const PreventiveMaintenancePage = () => {
    const navigate = useNavigate();
    const isMobile = useMediaQuery('(max-width: 767px)');
    const { bulkDelete, deletePM, mergePM, revertMerge } = usePreventiveMaintenance();
    const { data: usersData } = useUsers();
    const { data: locationsData } = useLocations();

    const users = (Array.isArray(usersData) ? usersData : (usersData as any)?.items || []) as any[];
    const locations = (Array.isArray(locationsData) ? locationsData : (locationsData as any)?.items || []) as any[];

    const { data: assetsData } = useAssets();
    const { data: teamsData } = useTeams();
    const { data: categoriesData } = useCategories();
    const { segments: assetSegmentsList } = useAssetSegments();
    const assets = (Array.isArray(assetsData) ? assetsData : (assetsData as any)?.items || []) as any[];
    const teams = (Array.isArray(teamsData) ? teamsData : (teamsData as any)?.items || []) as any[];
    const categories = (Array.isArray(categoriesData) ? categoriesData : (categoriesData as any)?.items || []) as any[];
    const { workOrders = [] } = useWorkOrders({ limit: 500 });

    const [searchQuery, setSearchQuery] = useState('');
    const [selectedRows, setSelectedRows] = useState<string[]>([]);
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [editingSchedule, setEditingSchedule] = useState<PMSchedule | null>(null);

    // Filter States
    const [selectedPriorities, setSelectedPriorities] = useState<string[]>([]);
    const [selectedLocationIds, setSelectedLocationIds] = useState<string[]>([]);
    const [selectedAssigneeIds, setSelectedAssigneeIds] = useState<string[]>([]);
    const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
    const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
    const [selectedSegment, setSelectedSegment] = useState<string>('');
    const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);

    // Dropdown open states
    const [isPriorityDropdownOpen, setIsPriorityDropdownOpen] = useState(false);
    const [isLocationDropdownOpen, setIsLocationDropdownOpen] = useState(false);
    const [isAssigneeDropdownOpen, setIsAssigneeDropdownOpen] = useState(false);
    const [isAssetDropdownOpen, setIsAssetDropdownOpen] = useState(false);
    const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
    const [isTeamDropdownOpen, setIsTeamDropdownOpen] = useState(false);
    const [isExportDropdownOpen, setIsExportDropdownOpen] = useState(false);
    const [isExporting, setIsExporting] = useState(false);

    // Popover for Eligible Personnel roster in table list
    const [personnelPopover, setPersonnelPopover] = useState<{
        id: string;
        schedule: any;
        rect: DOMRect;
        teamName: string | null;
        techs: { id: string; name: string; isLead?: boolean }[];
    } | null>(null);

    const [isAssigningLead, setIsAssigningLead] = useState(false);
    const [isSelectingNewLead, setIsSelectingNewLead] = useState(false);
    const [leadSearchQuery, setLeadSearchQuery] = useState('');
    const queryClient = useQueryClient();

    useEffect(() => {
        if (!personnelPopover) return;
        const handleDismiss = (e: Event) => {
            if (e.target instanceof Element && e.target.closest('[data-personnel-popover="true"]')) {
                return;
            }
            setPersonnelPopover(null);
            setIsSelectingNewLead(false);
            setLeadSearchQuery('');
        };
        window.addEventListener('scroll', handleDismiss, true);
        window.addEventListener('resize', handleDismiss);
        return () => {
            window.removeEventListener('scroll', handleDismiss, true);
            window.removeEventListener('resize', handleDismiss);
        };
    }, [personnelPopover]);

    const candidateUsers = useMemo(() => {
        if (!users || !Array.isArray(users)) return [];
        const query = leadSearchQuery.trim().toLowerCase();
        return users.filter((u: any) => {
            const name = (u.name || '').toLowerCase();
            const role = (u.roleName || '').toLowerCase();
            const matchesQuery = !query || name.includes(query) || role.includes(query);
            const currentLead = personnelPopover?.techs.find(t => t.isLead);
            const isCurrentLead = currentLead && (currentLead.id === (u.userOrgId || u.id) || currentLead.name === u.name);
            return matchesQuery && !isCurrentLead;
        });
    }, [users, leadSearchQuery, personnelPopover]);

    const handleAssignLead = async (schedule: any, targetTech: { id: string; name: string }) => {
        if (!schedule || !targetTech) return;

        // Resolve current lead
        const currentLeadUser = (users || []).find((u: any) =>
            u.id === schedule.assignedToId ||
            u.userOrgId === schedule.assignedToId ||
            u.name === schedule.assignedTo?.user?.name ||
            u.name === schedule.assignedTo?.name
        );
        const currentLeadId = schedule.assignedToId || currentLeadUser?.userOrgId || currentLeadUser?.id;

        // Resolve new lead
        const targetUser = (users || []).find((u: any) =>
            u.id === targetTech.id ||
            u.userOrgId === targetTech.id ||
            u.name === targetTech.name
        );
        const newLeadUserOrgId = targetUser?.userOrgId || targetUser?.id || targetTech.id;

        if (currentLeadId && currentLeadId === newLeadUserOrgId) {
            toast.info(`${targetTech.name} is already the Lead`);
            return;
        }

        // Existing additional workers
        const existingWorkerIds: string[] = Array.isArray(schedule.additionalWorkers)
            ? schedule.additionalWorkers.map((w: any) => {
                const rawId = typeof w === 'string' ? w : (w?.userOrgId || w?.id || w?.userId);
                const matched = (users || []).find((u: any) => u.id === rawId || u.userOrgId === rawId);
                return matched?.userOrgId || matched?.id || rawId;
            }).filter(Boolean)
            : [];

        // When promoting targetTech to Lead, previous lead becomes a certified additional worker
        const updatedWorkerIds = [
            ...(currentLeadId && currentLeadId !== newLeadUserOrgId ? [currentLeadId] : []),
            ...existingWorkerIds.filter(id => id !== newLeadUserOrgId && id !== currentLeadId)
        ];

        setIsAssigningLead(true);
        const toastId = toast.loading(`Promoting ${targetTech.name} to Lead...`);
        try {
            await api.patch(`/preventive-maintenance/${schedule.id}`, {
                assignedToId: newLeadUserOrgId,
                additionalWorkers: updatedWorkerIds
            });

            toast.success(`👑 ${targetTech.name} is now the Lead!`, { id: toastId, icon: '👑' });

            // Optimistically update active popover
            if (personnelPopover && personnelPopover.id === schedule.id) {
                const updatedTechs = [
                    { id: newLeadUserOrgId, name: targetTech.name, isLead: true },
                    ...personnelPopover.techs
                        .filter(t => t.id !== newLeadUserOrgId && t.name !== targetTech.name)
                        .map(t => ({ ...t, isLead: false }))
                ];

                if (currentLeadUser && !updatedTechs.some(t => t.id === (currentLeadUser.userOrgId || currentLeadUser.id) || t.name === currentLeadUser.name)) {
                    updatedTechs.push({
                        id: currentLeadUser.userOrgId || currentLeadUser.id,
                        name: currentLeadUser.name,
                        isLead: false
                    });
                }

                const updatedSchedule = {
                    ...schedule,
                    assignedToId: newLeadUserOrgId,
                    assignedTo: targetUser ? { id: newLeadUserOrgId, user: { name: targetUser.name }, name: targetUser.name } : { id: newLeadUserOrgId, user: { name: targetTech.name }, name: targetTech.name },
                    additionalWorkers: updatedWorkerIds.map(wid => {
                        const u = (users || []).find(x => x.id === wid || x.userOrgId === wid);
                        return { id: wid, userOrgId: wid, name: u?.name || 'Technician', user: { name: u?.name || 'Technician' } };
                    })
                };

                setPersonnelPopover({
                    ...personnelPopover,
                    schedule: updatedSchedule,
                    techs: updatedTechs
                });
            }

            setIsSelectingNewLead(false);
            setLeadSearchQuery('');
            queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
        } catch (err: any) {
            console.error('Failed to assign lead:', err);
            toast.error(err.response?.data?.message || 'Failed to assign lead', { id: toastId });
        } finally {
            setIsAssigningLead(false);
        }
    };

    // Sort states — map UI labels to backend field names
    const sortOptions = ['Name', 'Priority', 'Date Created', 'Next Due Date'];
    const sortFieldMap: Record<string, string> = {
        'Name': 'name',
        'Priority': 'priority',
        'Date Created': 'createdAt',
        'Next Due Date': 'nextDueDate',
    };
    const [sortBy, setSortBy] = useState('Date Created');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

    const {
        data: infiniteData,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isLoading
    } = useInfinitePreventiveMaintenance({
        priority: selectedPriorities.length > 0 ? selectedPriorities.join(',') : undefined,
        locationId: selectedLocationIds.length > 0 ? selectedLocationIds.join(',') : undefined,
        assignedToId: selectedAssigneeIds.length > 0 ? selectedAssigneeIds.join(',') : undefined,
        assetId: selectedAssetIds.length > 0 ? selectedAssetIds.join(',') : undefined,
        categoryId: selectedCategoryIds.length > 0 ? selectedCategoryIds.join(',') : undefined,
        sortBy: sortFieldMap[sortBy] || 'createdAt',
        sortOrder,
        limit: 250,
    });

    const schedules = useMemo(() => infiniteData?.pages.flatMap(p => p.items) || [], [infiniteData]);
    const [isSortDropdownOpen, setIsSortDropdownOpen] = useState(false);
    const sortButtonRef = useRef<HTMLButtonElement>(null);
    const [sortDropdownPos, setSortDropdownPos] = useState<{ top: number; right: number } | null>(null);

    const updateSortDropdownPos = () => {
        if (sortButtonRef.current) {
            const rect = sortButtonRef.current.getBoundingClientRect();
            setSortDropdownPos({
                top: rect.bottom + 6,
                right: Math.max(12, window.innerWidth - rect.right),
            });
        }
    };

    const handleToggleSortDropdown = () => {
        if (!isSortDropdownOpen) {
            updateSortDropdownPos();
            setIsSortDropdownOpen(true);
        } else {
            setIsSortDropdownOpen(false);
        }
    };

    useEffect(() => {
        if (!isSortDropdownOpen) return;
        const handleRecalc = () => updateSortDropdownPos();
        window.addEventListener('resize', handleRecalc);
        window.addEventListener('scroll', handleRecalc, true);
        return () => {
            window.removeEventListener('resize', handleRecalc);
            window.removeEventListener('scroll', handleRecalc, true);
        };
    }, [isSortDropdownOpen]);

    // View Mode: 'overview' (Overview Dashboard) vs 'calendar' (Dispatch Calendar) vs 'master' / 'list' (Master PM Register Table) vs 'plan' (Workload & Capacity Plan) vs 'rolling' (3-Week Rolling Lookahead)
    type PMViewMode = 'overview' | 'calendar' | 'master' | 'list' | 'plan' | 'rolling';
    const [searchParams, setSearchParams] = useSearchParams();
    const validViewModes: PMViewMode[] = ['overview', 'calendar', 'master', 'list', 'plan', 'rolling'];
    const viewParam = searchParams.get('view') as PMViewMode | null;
    const viewMode: PMViewMode = viewParam && validViewModes.includes(viewParam) ? viewParam : 'overview';
    const [calendarTargetDate, setCalendarTargetDate] = useState<Date | undefined>(undefined);
    const [calendarTargetScheduleId, setCalendarTargetScheduleId] = useState<string | undefined>(undefined);
    const [showStatsBar, setShowStatsBar] = useState(false);

    const handleSetViewMode = (mode: PMViewMode) => {
        setSearchParams(
            (prev) => {
                const next = new URLSearchParams(prev);
                next.set('view', mode);
                return next;
            },
            { replace: true }
        );
    };

    // Full PM Column Configuration with labels and pixel widths for sticky offsets
    const ALL_PM_COLUMNS_CONFIG: { id: string; label: string; minWidth: number; align?: 'left' | 'center' | 'right' }[] = [
        { id: 'SL NO', label: 'SL NO', minWidth: 56, align: 'center' },
        { id: 'PM NO', label: 'PM NO', minWidth: 180, align: 'left' },
        { id: 'ASSET NO', label: 'ASSET NO', minWidth: 110, align: 'left' },
        { id: 'ASSET DESCRIPTION', label: 'ASSET DESCRIPTION', minWidth: 220, align: 'left' },
        { id: 'FREQUENCY', label: 'FREQUENCY', minWidth: 130, align: 'left' },
        { id: 'LAST PERFORMED', label: 'LAST PERFORMED', minWidth: 140, align: 'left' },
        { id: 'PROPOSED PM DATE', label: 'PROPOSED PM DATE', minWidth: 180, align: 'left' },
        { id: 'LAST PERSONNEL', label: 'LAST PERSONNEL', minWidth: 140, align: 'left' },
        { id: 'EST. TIME', label: 'EST. TIME', minWidth: 100, align: 'center' },
        { id: 'ELIGIBLE TEAM', label: 'ELIGIBLE TEAM', minWidth: 160, align: 'left' },
        { id: 'ELIGIBLE PERSONNEL', label: 'ELIGIBLE PERSONNEL', minWidth: 200, align: 'left' },
        { id: 'WHO', label: 'WHO', minWidth: 90, align: 'center' },
        { id: 'ASSET OWNED BY', label: 'ASSET OWNED BY', minWidth: 160, align: 'left' },
        { id: 'SEGMENT', label: 'SEGMENT', minWidth: 220, align: 'left' },
        { id: 'COMPLEXITY', label: 'COMPLEXITY', minWidth: 110, align: 'center' },
        { id: 'CRITICALITY', label: 'CRITICALITY', minWidth: 150, align: 'left' },
        { id: 'USAGE FREQUENCY', label: 'USAGE FREQUENCY', minWidth: 150, align: 'left' },
        { id: 'PLANNED SPARES', label: 'PLANNED SPARES', minWidth: 180, align: 'left' },
        { id: 'PLANNED CONSUMABLES', label: 'PLANNED CONSUMABLES', minWidth: 160, align: 'left' },
        { id: 'CHECKLIST', label: 'CHECKLIST', minWidth: 170, align: 'left' },
        { id: 'Category', label: 'Category', minWidth: 130, align: 'left' },
        { id: 'Priority', label: 'Priority', minWidth: 100, align: 'center' },
        { id: 'Paused', label: 'Paused', minWidth: 80, align: 'center' },
        { id: 'Date Created', label: 'Date Created', minWidth: 130, align: 'left' },
        { id: 'ID', label: 'ID', minWidth: 100, align: 'left' },
    ];
    const ALL_PM_COLUMNS = ALL_PM_COLUMNS_CONFIG.map(c => c.id);

    // Full 24-Color Rainbow Spectrum Palette (matching radial spectrum color wheel)
    const SPECTRUM_RAINBOW_COLORS = [
        { name: 'Rose Red', hex: '#E11D48' },
        { name: 'Red', hex: '#EF4444' },
        { name: 'Crimson', hex: '#DC2626' },
        { name: 'Coral', hex: '#F97316' },
        { name: 'Orange', hex: '#FB923C' },
        { name: 'Warm Amber', hex: '#F59E0B' },
        { name: 'Amber Gold', hex: '#D97706' },
        { name: 'Sun Yellow', hex: '#EAB308' },
        { name: 'Yellow', hex: '#FACC15' },
        { name: 'Lime', hex: '#84CC16' },
        { name: 'Olive Green', hex: '#65A30D' },
        { name: 'Grass Green', hex: '#22C55E' },
        { name: 'Emerald', hex: '#10B981' },
        { name: 'Teal', hex: '#14B8A6' },
        { name: 'Dark Teal', hex: '#0D9488' },
        { name: 'Cyan', hex: '#06B6D4' },
        { name: 'Sky Blue', hex: '#0EA5E9' },
        { name: 'Royal Blue', hex: '#3B82F6' },
        { name: 'Cobalt', hex: '#2563EB' },
        { name: 'Indigo', hex: '#6366F1' },
        { name: 'Violet', hex: '#8B5CF6' },
        { name: 'Purple', hex: '#A855F7' },
        { name: 'Fuchsia', hex: '#D946EF' },
        { name: 'Hot Pink', hex: '#EC4899' },
    ];

    // Color theme mapping for each table head filter button/pill
    const COLUMN_COLOR_THEMES: Record<string, {
        pillBg: string;
        pillBorder: string;
        pillText: string;
        pillHover: string;
        accent: string;
        activeBg: string;
        activeText: string;
        dot: string;
        dotHex: string;
    }> = {
        'FREQUENCY': {
            pillBg: 'bg-violet-50 dark:bg-violet-950/40',
            pillBorder: 'border-violet-300 dark:border-violet-700/60',
            pillText: 'text-violet-800 dark:text-violet-200',
            pillHover: 'hover:bg-violet-100 dark:hover:bg-violet-900/50',
            accent: 'text-violet-700 dark:text-violet-300',
            activeBg: 'bg-violet-600 text-white',
            activeText: 'text-violet-700 dark:text-violet-300',
            dot: 'bg-violet-500',
            dotHex: '#8B5CF6',
        },
        'SEGMENT': {
            pillBg: 'bg-blue-50 dark:bg-blue-950/40',
            pillBorder: 'border-blue-300 dark:border-blue-700/60',
            pillText: 'text-blue-800 dark:text-blue-200',
            pillHover: 'hover:bg-blue-100 dark:hover:bg-blue-900/50',
            accent: 'text-blue-700 dark:text-blue-300',
            activeBg: 'bg-blue-600 text-white',
            activeText: 'text-blue-700 dark:text-blue-300',
            dot: 'bg-blue-500',
            dotHex: '#3B82F6',
        },
        'Priority': {
            pillBg: 'bg-amber-50 dark:bg-amber-950/40',
            pillBorder: 'border-amber-300 dark:border-amber-700/60',
            pillText: 'text-amber-800 dark:text-amber-200',
            pillHover: 'hover:bg-amber-100 dark:hover:bg-amber-900/50',
            accent: 'text-amber-700 dark:text-amber-300',
            activeBg: 'bg-amber-500 text-white',
            activeText: 'text-amber-800 dark:text-amber-200',
            dot: 'bg-amber-500',
            dotHex: '#F59E0B',
        },
        'ELIGIBLE PERSONNEL': {
            pillBg: 'bg-emerald-50 dark:bg-emerald-950/40',
            pillBorder: 'border-emerald-300 dark:border-emerald-700/60',
            pillText: 'text-emerald-800 dark:text-emerald-200',
            pillHover: 'hover:bg-emerald-100 dark:hover:bg-emerald-900/50',
            accent: 'text-emerald-700 dark:text-emerald-300',
            activeBg: 'bg-emerald-600 text-white',
            activeText: 'text-emerald-700 dark:text-emerald-300',
            dot: 'bg-emerald-500',
            dotHex: '#10B981',
        },
        'ELIGIBLE TEAM': {
            pillBg: 'bg-teal-50 dark:bg-teal-950/40',
            pillBorder: 'border-teal-300 dark:border-teal-700/60',
            pillText: 'text-teal-800 dark:text-teal-200',
            pillHover: 'hover:bg-teal-100 dark:hover:bg-teal-900/50',
            accent: 'text-teal-700 dark:text-teal-300',
            activeBg: 'bg-teal-600 text-white',
            activeText: 'text-teal-700 dark:text-teal-300',
            dot: 'bg-teal-500',
            dotHex: '#14B8A6',
        },
        'WHO': {
            pillBg: 'bg-sky-50 dark:bg-sky-950/40',
            pillBorder: 'border-sky-300 dark:border-sky-700/60',
            pillText: 'text-sky-800 dark:text-sky-200',
            pillHover: 'hover:bg-sky-100 dark:hover:bg-sky-900/50',
            accent: 'text-sky-700 dark:text-sky-300',
            activeBg: 'bg-sky-600 text-white',
            activeText: 'text-sky-700 dark:text-sky-300',
            dot: 'bg-sky-500',
            dotHex: '#0EA5E9',
        },
        'CRITICALITY': {
            pillBg: 'bg-rose-50 dark:bg-rose-950/40',
            pillBorder: 'border-rose-300 dark:border-rose-700/60',
            pillText: 'text-rose-800 dark:text-rose-200',
            pillHover: 'hover:bg-rose-100 dark:hover:bg-rose-900/50',
            accent: 'text-rose-700 dark:text-rose-300',
            activeBg: 'bg-rose-600 text-white',
            activeText: 'text-rose-700 dark:text-rose-300',
            dot: 'bg-rose-500',
            dotHex: '#F43F5E',
        },
        'COMPLEXITY': {
            pillBg: 'bg-orange-50 dark:bg-orange-950/40',
            pillBorder: 'border-orange-300 dark:border-orange-700/60',
            pillText: 'text-orange-800 dark:text-orange-200',
            pillHover: 'hover:bg-orange-100 dark:hover:bg-orange-900/50',
            accent: 'text-orange-700 dark:text-orange-300',
            activeBg: 'bg-orange-600 text-white',
            activeText: 'text-orange-700 dark:text-orange-300',
            dot: 'bg-orange-500',
            dotHex: '#F97316',
        },
        'ASSET NO': {
            pillBg: 'bg-slate-100 dark:bg-slate-800/80',
            pillBorder: 'border-slate-300 dark:border-slate-600',
            pillText: 'text-slate-800 dark:text-slate-200',
            pillHover: 'hover:bg-slate-200/80 dark:hover:bg-slate-700/60',
            accent: 'text-slate-700 dark:text-slate-300',
            activeBg: 'bg-slate-700 text-white',
            activeText: 'text-slate-800 dark:text-slate-200',
            dot: 'bg-slate-500',
            dotHex: '#64748B',
        },
        'ASSET DESCRIPTION': {
            pillBg: 'bg-indigo-50 dark:bg-indigo-950/40',
            pillBorder: 'border-indigo-300 dark:border-indigo-700/60',
            pillText: 'text-indigo-800 dark:text-indigo-200',
            pillHover: 'hover:bg-indigo-100 dark:hover:bg-indigo-900/50',
            accent: 'text-indigo-700 dark:text-indigo-300',
            activeBg: 'bg-indigo-600 text-white',
            activeText: 'text-indigo-700 dark:text-indigo-300',
            dot: 'bg-indigo-500',
            dotHex: '#6366F1',
        },
        'PM NO': {
            pillBg: 'bg-fuchsia-50 dark:bg-fuchsia-950/40',
            pillBorder: 'border-fuchsia-300 dark:border-fuchsia-700/60',
            pillText: 'text-fuchsia-800 dark:text-fuchsia-200',
            pillHover: 'hover:bg-fuchsia-100 dark:hover:bg-fuchsia-900/50',
            accent: 'text-fuchsia-700 dark:text-fuchsia-300',
            activeBg: 'bg-fuchsia-600 text-white',
            activeText: 'text-fuchsia-700 dark:text-fuchsia-300',
            dot: 'bg-fuchsia-500',
            dotHex: '#D946EF',
        },
        'PROPOSED PM DATE': {
            pillBg: 'bg-cyan-50 dark:bg-cyan-950/40',
            pillBorder: 'border-cyan-300 dark:border-cyan-700/60',
            pillText: 'text-cyan-800 dark:text-cyan-200',
            pillHover: 'hover:bg-cyan-100 dark:hover:bg-cyan-900/50',
            accent: 'text-cyan-700 dark:text-cyan-300',
            activeBg: 'bg-cyan-600 text-white',
            activeText: 'text-cyan-700 dark:text-cyan-300',
            dot: 'bg-cyan-500',
            dotHex: '#06B6D4',
        },
        'LAST PERFORMED': {
            pillBg: 'bg-emerald-50/70 dark:bg-emerald-950/30',
            pillBorder: 'border-emerald-300/80 dark:border-emerald-700/50',
            pillText: 'text-emerald-800 dark:text-emerald-200',
            pillHover: 'hover:bg-emerald-100/70 dark:hover:bg-emerald-900/40',
            accent: 'text-emerald-700 dark:text-emerald-300',
            activeBg: 'bg-emerald-600 text-white',
            activeText: 'text-emerald-700 dark:text-emerald-300',
            dot: 'bg-emerald-500',
            dotHex: '#059669',
        },
        'LAST PERSONNEL': {
            pillBg: 'bg-lime-50 dark:bg-lime-950/40',
            pillBorder: 'border-lime-300 dark:border-lime-700/60',
            pillText: 'text-lime-800 dark:text-lime-200',
            pillHover: 'hover:bg-lime-100 dark:hover:bg-lime-900/50',
            accent: 'text-lime-700 dark:text-lime-300',
            activeBg: 'bg-lime-600 text-white',
            activeText: 'text-lime-800 dark:text-lime-200',
            dot: 'bg-lime-500',
            dotHex: '#84CC16',
        },
        'EST. TIME': {
            pillBg: 'bg-pink-50 dark:bg-pink-950/40',
            pillBorder: 'border-pink-300 dark:border-pink-700/60',
            pillText: 'text-pink-800 dark:text-pink-200',
            pillHover: 'hover:bg-pink-100 dark:hover:bg-pink-900/50',
            accent: 'text-pink-700 dark:text-pink-300',
            activeBg: 'bg-pink-600 text-white',
            activeText: 'text-pink-700 dark:text-pink-300',
            dot: 'bg-pink-500',
            dotHex: '#EC4899',
        },
        'ASSET OWNED BY': {
            pillBg: 'bg-purple-50 dark:bg-purple-950/40',
            pillBorder: 'border-purple-300 dark:border-purple-700/60',
            pillText: 'text-purple-800 dark:text-purple-200',
            pillHover: 'hover:bg-purple-100 dark:hover:bg-purple-900/50',
            accent: 'text-purple-700 dark:text-purple-300',
            activeBg: 'bg-purple-600 text-white',
            activeText: 'text-purple-700 dark:text-purple-300',
            dot: 'bg-purple-500',
            dotHex: '#A855F7',
        },
        'PLANNED SPARES': {
            pillBg: 'bg-amber-50/80 dark:bg-amber-950/30',
            pillBorder: 'border-amber-300 dark:border-amber-700/50',
            pillText: 'text-amber-800 dark:text-amber-200',
            pillHover: 'hover:bg-amber-100/70 dark:hover:bg-amber-900/40',
            accent: 'text-amber-700 dark:text-amber-300',
            activeBg: 'bg-amber-600 text-white',
            activeText: 'text-amber-800 dark:text-amber-200',
            dot: 'bg-amber-500',
            dotHex: '#D97706',
        },
        'PLANNED CONSUMABLES': {
            pillBg: 'bg-yellow-50 dark:bg-yellow-950/40',
            pillBorder: 'border-yellow-300 dark:border-yellow-700/60',
            pillText: 'text-yellow-800 dark:text-yellow-200',
            pillHover: 'hover:bg-yellow-100 dark:hover:bg-yellow-900/50',
            accent: 'text-yellow-700 dark:text-yellow-300',
            activeBg: 'bg-yellow-600 text-white',
            activeText: 'text-yellow-800 dark:text-yellow-200',
            dot: 'bg-yellow-500',
            dotHex: '#EAB308',
        },
        'CHECKLIST': {
            pillBg: 'bg-purple-50 dark:bg-purple-950/40',
            pillBorder: 'border-purple-300 dark:border-purple-700/60',
            pillText: 'text-purple-800 dark:text-purple-200',
            pillHover: 'hover:bg-purple-100 dark:hover:bg-purple-900/50',
            accent: 'text-purple-700 dark:text-purple-300',
            activeBg: 'bg-purple-600 text-white',
            activeText: 'text-purple-700 dark:text-purple-300',
            dot: 'bg-purple-500',
            dotHex: '#9333EA',
        },
        'Category': {
            pillBg: 'bg-blue-50/80 dark:bg-blue-950/30',
            pillBorder: 'border-blue-300/80 dark:border-blue-700/50',
            pillText: 'text-blue-800 dark:text-blue-200',
            pillHover: 'hover:bg-blue-100/70 dark:hover:bg-blue-900/40',
            accent: 'text-blue-700 dark:text-blue-300',
            activeBg: 'bg-blue-600 text-white',
            activeText: 'text-blue-700 dark:text-blue-300',
            dot: 'bg-blue-500',
            dotHex: '#2563EB',
        },
        'Paused': {
            pillBg: 'bg-rose-50/80 dark:bg-rose-950/30',
            pillBorder: 'border-rose-300/80 dark:border-rose-700/50',
            pillText: 'text-rose-800 dark:text-rose-200',
            pillHover: 'hover:bg-rose-100/70 dark:hover:bg-rose-900/40',
            accent: 'text-rose-700 dark:text-rose-300',
            activeBg: 'bg-rose-600 text-white',
            activeText: 'text-rose-700 dark:text-rose-300',
            dot: 'bg-rose-500',
            dotHex: '#E11D48',
        },
        'USAGE FREQUENCY': {
            pillBg: 'bg-teal-50 dark:bg-teal-950/40',
            pillBorder: 'border-teal-300 dark:border-teal-700/60',
            pillText: 'text-teal-800 dark:text-teal-200',
            pillHover: 'hover:bg-teal-100 dark:hover:bg-teal-900/50',
            accent: 'text-teal-700 dark:text-teal-300',
            activeBg: 'bg-teal-600 text-white',
            activeText: 'text-teal-700 dark:text-teal-300',
            dot: 'bg-teal-500',
            dotHex: '#0D9488',
        },
        'Date Created': {
            pillBg: 'bg-slate-100 dark:bg-slate-800/80',
            pillBorder: 'border-slate-300 dark:border-slate-600',
            pillText: 'text-slate-800 dark:text-slate-200',
            pillHover: 'hover:bg-slate-200/80 dark:hover:bg-slate-700/60',
            accent: 'text-slate-700 dark:text-slate-300',
            activeBg: 'bg-slate-700 text-white',
            activeText: 'text-slate-700 dark:text-slate-300',
            dot: 'bg-slate-500',
            dotHex: '#475569',
        },
        'SL NO': {
            pillBg: 'bg-zinc-100 dark:bg-zinc-800/80',
            pillBorder: 'border-zinc-300 dark:border-zinc-600',
            pillText: 'text-zinc-800 dark:text-zinc-200',
            pillHover: 'hover:bg-zinc-200/80 dark:hover:bg-zinc-700/60',
            accent: 'text-zinc-700 dark:text-zinc-300',
            activeBg: 'bg-zinc-700 text-white',
            activeText: 'text-zinc-800 dark:text-zinc-200',
            dot: 'bg-zinc-500',
            dotHex: '#71717A',
        },
        'ID': {
            pillBg: 'bg-stone-100 dark:bg-stone-800/80',
            pillBorder: 'border-stone-300 dark:border-stone-600',
            pillText: 'text-stone-800 dark:text-stone-200',
            pillHover: 'hover:bg-stone-200/80 dark:hover:bg-stone-700/60',
            accent: 'text-stone-700 dark:text-stone-300',
            activeBg: 'bg-stone-700 text-white',
            activeText: 'text-stone-800 dark:text-stone-200',
            dot: 'bg-stone-500',
            dotHex: '#78716C',
        },
    };

    const getColumnColorTheme = (colId: string) => {
        return COLUMN_COLOR_THEMES[colId] || {
            pillBg: 'bg-primary/10 dark:bg-primary/20',
            pillBorder: 'border-primary/30 dark:border-primary/40',
            pillText: 'text-primary dark:text-primary',
            pillHover: 'hover:bg-primary/15 dark:hover:bg-primary/25',
            accent: 'text-primary dark:text-primary',
            activeBg: 'bg-primary text-white',
            activeText: 'text-primary dark:text-primary',
            dot: 'bg-primary',
            dotHex: '#3B82F6',
        };
    };

    // Custom table head color configuration state (persisted in localStorage)
    const [customColumnColors, setCustomColumnColors] = useState<Record<string, string>>(() => {
        try {
            const saved = localStorage.getItem('cmms_pm_custom_column_colors');
            if (saved) return JSON.parse(saved);
        } catch {}
        return {};
    });

    useEffect(() => {
        try {
            localStorage.setItem('cmms_pm_custom_column_colors', JSON.stringify(customColumnColors));
        } catch {}
    }, [customColumnColors]);

    const getResolvedColorTheme = (colId: string) => {
        const customHex = customColumnColors[colId];
        if (customHex) {
            return {
                hex: customHex,
                isCustom: true,
                pillBg: '',
                pillBorder: '',
                pillText: '',
                pillHover: 'hover:opacity-90',
                accent: '',
                activeBg: '',
                activeText: '',
                dot: '',
                dotHex: customHex,
                style: {
                    pill: {
                        backgroundColor: `${customHex}15`,
                        borderColor: `${customHex}55`,
                        color: customHex,
                    },
                    accent: {
                        color: customHex,
                    },
                    text: {
                        color: customHex,
                    },
                    dot: {
                        backgroundColor: customHex,
                    },
                    active: {
                        backgroundColor: customHex,
                        color: '#ffffff',
                    },
                    activeBadge: {
                        backgroundColor: `${customHex}20`,
                        borderColor: `${customHex}50`,
                        color: customHex,
                    }
                }
            };
        }
        const def = getColumnColorTheme(colId);
        return {
            hex: def.dotHex || '#3B82F6',
            isCustom: false,
            pillBg: def.pillBg,
            pillBorder: def.pillBorder,
            pillText: def.pillText,
            pillHover: def.pillHover,
            accent: def.accent,
            activeBg: def.activeBg,
            activeText: def.activeText,
            dot: def.dot,
            dotHex: def.dotHex || '#3B82F6',
            style: null as any
        };
    };

    const [isColorSettingsOpen, setIsColorSettingsOpen] = useState(false);
    const [colorSettingsSelectedCols, setColorSettingsSelectedCols] = useState<string[]>([]);
    const [colorSettingsSearch, setColorSettingsSearch] = useState('');
    const [customHexInput, setCustomHexInput] = useState('#8B5CF6');

    const handleApplyColorToSelected = (hex: string) => {
        const targetCols = colorSettingsSelectedCols.length > 0 ? colorSettingsSelectedCols : ALL_PM_COLUMNS;
        const updated = { ...customColumnColors };
        targetCols.forEach(colId => {
            updated[colId] = hex;
        });
        setCustomColumnColors(updated);
        toast.success(`Applied ${hex} to ${targetCols.length} table ${targetCols.length === 1 ? 'head' : 'heads'}`);
    };

    const handleApplySpectrumToAll = () => {
        const updated = { ...customColumnColors };
        ALL_PM_COLUMNS.forEach((colId, idx) => {
            const colorObj = SPECTRUM_RAINBOW_COLORS[idx % SPECTRUM_RAINBOW_COLORS.length];
            updated[colId] = colorObj.hex;
        });
        setCustomColumnColors(updated);
        toast.success('Applied full 24-color rainbow spectrum across all table heads!');
    };

    const handleSetSingleColumnColor = (colId: string, hex: string) => {
        setCustomColumnColors(prev => ({
            ...prev,
            [colId]: hex
        }));
    };

    const handleResetSingleColumnColor = (colId: string) => {
        setCustomColumnColors(prev => {
            const copy = { ...prev };
            delete copy[colId];
            return copy;
        });
    };

    const handleResetColumnColors = () => {
        setCustomColumnColors({});
        toast.success('Reset all column colors to default themes');
    };

    const handleToggleSelectColumnForColor = (colId: string) => {
        setColorSettingsSelectedCols(prev =>
            prev.includes(colId) ? prev.filter(c => c !== colId) : [...prev, colId]
        );
    };

    const handleSelectAllColumnsForColor = (colIds: string[]) => {
        setColorSettingsSelectedCols(colIds);
    };

    const handleDeselectAllColumnsForColor = () => {
        setColorSettingsSelectedCols([]);
    };

    const DEFAULT_VISIBLE_COLUMNS = [
        'SL NO',
        'PM NO',
        'ASSET NO',
        'ASSET DESCRIPTION',
        'FREQUENCY',
        'LAST PERFORMED',
        'PROPOSED PM DATE',
        'LAST PERSONNEL',
        'EST. TIME',
        'ELIGIBLE TEAM',
        'ELIGIBLE PERSONNEL',
        'WHO',
        'ASSET OWNED BY',
        'SEGMENT',
        'COMPLEXITY',
        'CRITICALITY',
        'USAGE FREQUENCY',
        'PLANNED SPARES',
        'PLANNED CONSUMABLES',
        'CHECKLIST'
    ];

    const [visibleColumns, setVisibleColumns] = useState<string[]>(() => {
        try {
            const saved = localStorage.getItem('cmms_pm_visible_cols');
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    return parsed.filter((c: string) => ALL_PM_COLUMNS.includes(c));
                }
            }
        } catch { }
        return DEFAULT_VISIBLE_COLUMNS;
    });

    const [columnOrder, setColumnOrder] = useState<string[]>(() => {
        try {
            const saved = localStorage.getItem('cmms_pm_column_order');
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    const validCols = parsed.filter((c: string) => ALL_PM_COLUMNS.includes(c));
                    const missing = ALL_PM_COLUMNS.filter(c => !validCols.includes(c));
                    return [...validCols, ...missing];
                }
            }
        } catch {}
        return ALL_PM_COLUMNS;
    });

    const [tableFreezeCount, setTableFreezeCount] = useState<number>(() => {
        try {
            const saved = localStorage.getItem('cmms_pm_table_freeze_count');
            if (saved !== null) {
                const val = parseInt(saved, 10);
                if (!isNaN(val) && val >= 0) return val;
            }
        } catch {}
        return 2; // Default: freeze first 2 visible columns (SL NO & PM NO)
    });

    const [isColumnsDropdownOpen, setIsColumnsDropdownOpen] = useState(false);
    const columnsButtonRef = useRef<HTMLButtonElement>(null);
    const [columnsDropdownPos, setColumnsDropdownPos] = useState<{ top: number; right: number } | null>(null);

    const updateColumnsDropdownPos = () => {
        if (columnsButtonRef.current) {
            const rect = columnsButtonRef.current.getBoundingClientRect();
            setColumnsDropdownPos({
                top: rect.bottom + 6,
                right: Math.max(12, window.innerWidth - rect.right),
            });
        }
    };

    const handleToggleColumnsDropdown = () => {
        if (!isColumnsDropdownOpen) {
            updateColumnsDropdownPos();
            setIsColumnsDropdownOpen(true);
        } else {
            setIsColumnsDropdownOpen(false);
        }
    };

    useEffect(() => {
        if (!isColumnsDropdownOpen) return;
        const handleRecalc = () => updateColumnsDropdownPos();
        window.addEventListener('resize', handleRecalc);
        window.addEventListener('scroll', handleRecalc, true);
        return () => {
            window.removeEventListener('resize', handleRecalc);
            window.removeEventListener('scroll', handleRecalc, true);
        };
    }, [isColumnsDropdownOpen]);
    const [columnSearch, setColumnSearch] = useState('');
    const [draggedColumnId, setDraggedColumnId] = useState<string | null>(null);
    const [dragOverColumnId, setDragOverColumnId] = useState<string | null>(null);
    const [dropPosition, setDropPosition] = useState<'above' | 'below' | null>(null);
    const [tableHeaderDraggedColId, setTableHeaderDraggedColId] = useState<string | null>(null);
    const [tableHeaderDragOverColId, setTableHeaderDragOverColId] = useState<string | null>(null);

    const activeVisibleColumns = useMemo(() => {
        return columnOrder.filter(id => visibleColumns.includes(id));
    }, [columnOrder, visibleColumns]);

    const stickyOffsets = useMemo(() => {
        const offsets: Record<string, { isSticky: boolean; left: number; isLastFrozen: boolean; width: number }> = {};
        let currentLeft = 56; // Width of select-all checkbox column
        for (let i = 0; i < activeVisibleColumns.length; i++) {
            const colId = activeVisibleColumns[i];
            const isSticky = i < tableFreezeCount;
            const isLastFrozen = i === tableFreezeCount - 1;
            const colDef = ALL_PM_COLUMNS_CONFIG.find(c => c.id === colId);
            const width = colDef?.minWidth || 140;
            offsets[colId] = { isSticky, left: currentLeft, isLastFrozen, width };
            if (isSticky) {
                currentLeft += width;
            }
        }
        return offsets;
    }, [activeVisibleColumns, tableFreezeCount]);

    const toggleColumn = (col: string) => {
        setVisibleColumns(prev => {
            const next = prev.includes(col) ? prev.filter(c => c !== col) : [...prev, col];
            try { localStorage.setItem('cmms_pm_visible_cols', JSON.stringify(next)); } catch { }
            return next;
        });
    };

    const handleToggleAllColumns = (selectAll: boolean) => {
        const next = selectAll ? [...ALL_PM_COLUMNS] : ['SL NO', 'PM NO'];
        setVisibleColumns(next);
        try { localStorage.setItem('cmms_pm_visible_cols', JSON.stringify(next)); } catch { }
    };

    const handleReorderColumn = (sourceId: string, targetId: string, position: 'above' | 'below') => {
        setColumnOrder(prev => {
            const next = [...prev];
            const sourceIdx = next.indexOf(sourceId);
            if (sourceIdx === -1) return prev;
            next.splice(sourceIdx, 1);
            const targetIdx = next.indexOf(targetId);
            if (targetIdx === -1) {
                next.push(sourceId);
            } else {
                const insertIdx = position === 'below' ? targetIdx + 1 : targetIdx;
                next.splice(insertIdx, 0, sourceId);
            }
            try { localStorage.setItem('cmms_pm_column_order', JSON.stringify(next)); } catch { }
            return next;
        });
    };

    const handleMoveColumn = (colId: string, direction: 'up' | 'down') => {
        setColumnOrder(prev => {
            const idx = prev.indexOf(colId);
            if (idx === -1) return prev;
            const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
            if (targetIdx < 0 || targetIdx >= prev.length) return prev;
            const next = [...prev];
            next[idx] = next[targetIdx];
            next[targetIdx] = colId;
            try { localStorage.setItem('cmms_pm_column_order', JSON.stringify(next)); } catch { }
            return next;
        });
    };

    const handleUpdateFreezeCount = (newCount: number) => {
        const count = Math.max(0, Math.min(newCount, activeVisibleColumns.length));
        setTableFreezeCount(count);
        try { localStorage.setItem('cmms_pm_table_freeze_count', String(count)); } catch { }
        toast.success(`Frozen first ${count} ${count === 1 ? 'column' : 'columns'}`);
    };

    const handleResetColumns = () => {
        setColumnOrder(ALL_PM_COLUMNS);
        setVisibleColumns(DEFAULT_VISIBLE_COLUMNS);
        setTableFreezeCount(2);
        try {
            localStorage.removeItem('cmms_pm_column_order');
            localStorage.setItem('cmms_pm_visible_cols', JSON.stringify(DEFAULT_VISIBLE_COLUMNS));
            localStorage.setItem('cmms_pm_table_freeze_count', '2');
        } catch { }
        toast.success('Columns order, visibility & freeze count reset to default');
    };

    // --- TABLE HEAD FILTER BUILDER STATE ---
    const DEFAULT_TABLE_HEAD_FILTERS: TableHeadFilter[] = [
        { columnId: 'SEGMENT', values: [], searchValue: '' },
        { columnId: 'Priority', values: [], searchValue: '' },
        { columnId: 'ELIGIBLE PERSONNEL', values: [], searchValue: '' },
    ];

    const [tableHeadFilters, setTableHeadFilters] = useState<TableHeadFilter[]>(() => {
        try {
            const saved = sessionStorage.getItem('cmms_pm_tablehead_filters');
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    return parsed.map((f: any) => ({
                        columnId: f.columnId,
                        values: Array.isArray(f.values) ? f.values : (f.value ? [f.value] : []),
                        searchValue: f.searchValue || ''
                    }));
                }
            }
        } catch { }
        return DEFAULT_TABLE_HEAD_FILTERS;
    });
    const [isAddFilterOpen, setIsAddFilterOpen] = useState(false);
    const [addFilterSearch, setAddFilterSearch] = useState('');
    const addFilterBtnRef = useRef<HTMLButtonElement>(null);
    const [addFilterPos, setAddFilterPos] = useState<{ top: number; left: number } | null>(null);

    // Active Column Dropdown Filter State
    const [activeDropdownColId, setActiveDropdownColId] = useState<string | null>(null);
    const [activeDropdownPos, setActiveDropdownPos] = useState<{ top: number; left: number } | null>(null);
    const [activeDropdownSearch, setActiveDropdownSearch] = useState('');
    const activeDropdownAnchorRef = useRef<HTMLElement | null>(null);

    useEffect(() => {
        try { sessionStorage.setItem('cmms_pm_tablehead_filters', JSON.stringify(tableHeadFilters)); } catch { }
    }, [tableHeadFilters]);

    // Horizontal scrolling state for dynamic filter buttons track
    const filterTrackRef = useRef<HTMLDivElement>(null);
    const [hasFilterTrackOverflow, setHasFilterTrackOverflow] = useState(false);
    const [canScrollFilterLeft, setCanScrollFilterLeft] = useState(false);
    const [canScrollFilterRight, setCanScrollFilterRight] = useState(false);

    const checkFilterTrackScroll = () => {
        const el = filterTrackRef.current;
        if (!el) return;
        const overflow = el.scrollWidth > el.clientWidth + 4;
        setHasFilterTrackOverflow(overflow);
        const hasLeft = el.scrollLeft > 6;
        const hasRight = el.scrollLeft < el.scrollWidth - el.clientWidth - 6;
        setCanScrollFilterLeft(hasLeft);
        setCanScrollFilterRight(hasRight);
    };

    const handleScrollFilterTrack = (direction: 'left' | 'right') => {
        const el = filterTrackRef.current;
        if (!el) return;
        const scrollAmount = 260;
        el.scrollBy({
            left: direction === 'left' ? -scrollAmount : scrollAmount,
            behavior: 'smooth'
        });
    };

    useEffect(() => {
        const el = filterTrackRef.current;
        if (!el) return;
        checkFilterTrackScroll();
        const timer1 = setTimeout(checkFilterTrackScroll, 50);
        const timer2 = setTimeout(checkFilterTrackScroll, 200);

        let ro: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined') {
            ro = new ResizeObserver(() => checkFilterTrackScroll());
            ro.observe(el);
        }

        el.addEventListener('scroll', checkFilterTrackScroll, { passive: true });
        window.addEventListener('resize', checkFilterTrackScroll);
        return () => {
            clearTimeout(timer1);
            clearTimeout(timer2);
            if (ro) ro.disconnect();
            el.removeEventListener('scroll', checkFilterTrackScroll);
            window.removeEventListener('resize', checkFilterTrackScroll);
        };
    }, [tableHeadFilters]);

    const updateAddFilterPos = () => {
        if (addFilterBtnRef.current) {
            const rect = addFilterBtnRef.current.getBoundingClientRect();
            setAddFilterPos({
                top: rect.bottom + 6,
                left: Math.max(12, Math.min(window.innerWidth - 300, rect.left)),
            });
        }
    };

    const handleToggleAddFilter = () => {
        if (!isAddFilterOpen) {
            updateAddFilterPos();
            setIsAddFilterOpen(true);
            setActiveDropdownColId(null);
        } else {
            setIsAddFilterOpen(false);
        }
    };

    const openFilterDropdown = (columnId: string, anchorEl?: HTMLElement | null) => {
        if (anchorEl) {
            activeDropdownAnchorRef.current = anchorEl;
            const rect = anchorEl.getBoundingClientRect();
            setActiveDropdownPos({
                top: rect.bottom + 6,
                left: Math.max(12, Math.min(window.innerWidth - 300, rect.left)),
            });
        }
        setActiveDropdownColId(columnId);
        setActiveDropdownSearch('');
        setIsAddFilterOpen(false);
    };

    useEffect(() => {
        if (!activeDropdownColId) return;
        const handleRecalc = () => {
            if (activeDropdownAnchorRef.current) {
                const rect = activeDropdownAnchorRef.current.getBoundingClientRect();
                setActiveDropdownPos({
                    top: rect.bottom + 6,
                    left: Math.max(12, Math.min(window.innerWidth - 300, rect.left)),
                });
            }
        };
        window.addEventListener('resize', handleRecalc);
        window.addEventListener('scroll', handleRecalc, true);
        return () => {
            window.removeEventListener('resize', handleRecalc);
            window.removeEventListener('scroll', handleRecalc, true);
        };
    }, [activeDropdownColId]);

    useEffect(() => {
        if (!isAddFilterOpen) return;
        const handleRecalc = () => updateAddFilterPos();
        window.addEventListener('resize', handleRecalc);
        window.addEventListener('scroll', handleRecalc, true);
        return () => {
            window.removeEventListener('resize', handleRecalc);
            window.removeEventListener('scroll', handleRecalc, true);
        };
    }, [isAddFilterOpen]);

    const handleAddTableHeadFilter = (columnId: string, anchorEl?: HTMLElement | null) => {
        if (!tableHeadFilters.some(f => f.columnId === columnId)) {
            setTableHeadFilters(prev => [...prev, { columnId, values: [], searchValue: '' }]);
            setTimeout(() => {
                if (filterTrackRef.current) {
                    filterTrackRef.current.scrollTo({
                        left: filterTrackRef.current.scrollWidth,
                        behavior: 'smooth'
                    });
                }
            }, 80);
        }
        setIsAddFilterOpen(false);
        setAddFilterSearch('');
        if (anchorEl) {
            setTimeout(() => {
                openFilterDropdown(columnId, anchorEl);
            }, 30);
        }
    };

    const handleRemoveTableHeadFilter = (columnId: string) => {
        setTableHeadFilters(prev => prev.filter(f => f.columnId !== columnId));
        if (activeDropdownColId === columnId) {
            setActiveDropdownColId(null);
        }
    };

    const handleToggleColumnOptionValue = (columnId: string, value: string) => {
        setTableHeadFilters(prev => {
            const existing = prev.find(f => f.columnId === columnId);
            if (!existing) {
                return [...prev, { columnId, values: [value], searchValue: '' }];
            }
            const currentVals = existing.values || (existing.value ? [existing.value] : []);
            const newVals = currentVals.includes(value)
                ? currentVals.filter(v => v !== value)
                : [...currentVals, value];
            return prev.map(f => f.columnId === columnId ? { ...f, values: newVals } : f);
        });
    };

    const handleSelectAllColumnOptions = (columnId: string, allValues: string[]) => {
        setTableHeadFilters(prev => {
            const existing = prev.find(f => f.columnId === columnId);
            if (!existing) {
                return [...prev, { columnId, values: allValues, searchValue: '' }];
            }
            return prev.map(f => f.columnId === columnId ? { ...f, values: allValues } : f);
        });
    };

    const handleClearColumnFilterValues = (columnId: string) => {
        setTableHeadFilters(prev => {
            return prev.map(f => f.columnId === columnId ? { ...f, values: [], searchValue: '' } : f);
        });
        setActiveDropdownSearch('');
    };

    const handleClearAllTableHeadFilters = () => {
        setTableHeadFilters(prev => prev.map(f => ({ ...f, values: [], searchValue: '' })));
        setSearchQuery('');
        setActiveDropdownColId(null);
        toast.success('All filter selections cleared');
    };

    // --- PLANT PM HELPERS ---
    const getPmNumber = (row: any, idx: number) => {
        const pmNoMatch = (row.description || '').match(/PM NO:\s*([^|\n]+)/i);
        const rawCode = pmNoMatch 
            ? pmNoMatch[1].trim() 
            : (row.name && (row.name.includes('_PMT_') || row.name.includes('_PMU_') || row.name.includes('_PRT_') || row.name.match(/^\d+_/))) 
            ? row.name.trim() 
            : null;

        if (rawCode) {
            // If already formatted with sequence number (e.g. 1_PMT_D_1, 2_PMT_W_1), preserve authoritative code
            if (/^\d+_/.test(rawCode)) {
                return rawCode;
            }
            const seq = idx + 1;
            if (/^[A-Z]+_[A-Z]+_\d+$/.test(rawCode)) {
                return `${seq}_${rawCode}`;
            }
            return rawCode;
        }

        const slNoMatch = (row.name || '').match(/^(\d+)_/);
        const seq = slNoMatch ? parseInt(slNoMatch[1], 10) : idx + 1;

        const isMeter = row.frequencyType === 'METER';
        const type = isMeter ? 'PMU' : 'PMT';
        const freqCode = pmFrequencyCode(row) || 'M';

        const durationOrHours = isMeter ? (row.meterInterval || 250) : (row.durationHours || 1);
        return `${seq}_${type}_${freqCode}_${durationOrHours}`;
    };

    const getAssetNo = (row: any) => {
        const match = (row.description || '').match(/ASSET NO:\s*([^|\n]+)/i);
        if (match) return match[1].trim();
        return row.asset?.barCode || row.asset?.model || row.asset?.serialNumber || (row.asset?.name ? row.asset.name.substring(0, 5).toUpperCase() : 'ACC-0001');
    };

    const getAssetDescription = (row: any) => {
        const match = (row.description || '').match(/ASSET DESCRIPTION:\s*([^|\n]+)/i);
        if (match) return match[1].trim();
        return row.asset?.name || row.woTitle || 'Asset 01 – Injection Moulding Machine';
    };

    const getAssetOwnedBy = (row: any) => {
        const ownerMatch = (row.description || '').match(/Asset Owned By:\s*([^|\n]+)/i);
        if (ownerMatch) return ownerMatch[1].trim();
        return row.assetOwnedBy || row.asset?.custodian?.user?.name || row.asset?.location?.name || 'Moulding Dept';
    };

    const getSegment = (row: any) => {
        const segMatch = (row.description || '').match(/Segment:\s*([^|\n]+)/i);
        if (segMatch) return segMatch[1].trim();
        const seg = resolveAssetSegment(row.asset, row);
        return `${seg.code}: ${seg.name}`;
    };

    const formatEstimatedTime = (hours?: number | null) => {
        if (!hours || hours <= 0) return '15m';
        const num = Number(hours);
        if (num < 1) return `${Math.round(num * 60)}m`;
        const whole = Math.floor(num);
        const mins = Math.round((num - whole) * 60);
        return mins > 0 ? `${whole}h ${mins}m` : `${whole}h`;
    };

    const renderFrequencyBadge = (row: any) => {
        const type = (row.frequencyType || 'MONTHS').toUpperCase();
        // "Every 2 weeks" etc. instead of a plain "Weekly" when the interval isn't 1.
        const label = pmFrequencyText(row);
        const baseClasses = "w-[110px] h-7 inline-flex items-center justify-center gap-1.5 rounded-full text-xs font-bold border shrink-0";
        if (type === 'DAYS') {
            return (
                <span className={baseClasses} style={{ backgroundColor: '#507fe614', color: '#305fc6', borderColor: '#507fe640' }}>
                    <span className="w-3.5 h-3.5 rounded-[4px] text-white flex items-center justify-center text-[9px] font-black shrink-0" style={{ backgroundColor: '#507fe6' }}>D</span>
                    <span className="truncate" title={label}>{label}</span>
                </span>
            );
        }
        if (type === 'WEEKS') {
            return (
                <span className={baseClasses} style={{ backgroundColor: '#539b5c14', color: '#2d6b35', borderColor: '#539b5c40' }}>
                    <span className="w-3.5 h-3.5 rounded-[4px] text-white flex items-center justify-center text-[9px] font-black shrink-0" style={{ backgroundColor: '#539b5c' }}>W</span>
                    <span className="truncate" title={label}>{label}</span>
                </span>
            );
        }
        if (type === 'MONTHS') {
            const val = Number(row.frequencyValue || 1);
            if (val === 3) {
                return (
                    <span className={baseClasses} style={{ backgroundColor: '#8460ee14', color: '#6440ce', borderColor: '#8460ee40' }}>
                        <span className="w-3.5 h-3.5 rounded-[4px] text-white flex items-center justify-center text-[9px] font-black shrink-0" style={{ backgroundColor: '#8460ee' }}>Q</span>
                        <span className="truncate" title={label}>{label}</span>
                    </span>
                );
            }
            if (val === 6) {
                return (
                    <span className={baseClasses} style={{ backgroundColor: '#54a1a214', color: '#2e7577', borderColor: '#54a1a240' }}>
                        <span className="w-3.5 h-3.5 rounded-[4px] text-white flex items-center justify-center text-[9px] font-black shrink-0" style={{ backgroundColor: '#54a1a2' }}>H</span>
                        <span className="truncate" title={label}>{label}</span>
                    </span>
                );
            }
            return (
                <span className={baseClasses} style={{ backgroundColor: '#dd903a14', color: '#b26815', borderColor: '#dd903a40' }}>
                    <span className="w-3.5 h-3.5 rounded-[4px] text-white flex items-center justify-center text-[9px] font-black shrink-0" style={{ backgroundColor: '#dd903a' }}>M</span>
                    <span className="truncate" title={label}>{label}</span>
                </span>
            );
        }
        if (type === 'YEARS') {
            return (
                <span className={baseClasses} style={{ backgroundColor: '#ce535214', color: '#a83433', borderColor: '#ce535240' }}>
                    <span className="w-3.5 h-3.5 rounded-[4px] text-white flex items-center justify-center text-[9px] font-black shrink-0" style={{ backgroundColor: '#ce5352' }}>Y</span>
                    <span className="truncate" title={label}>{label}</span>
                </span>
            );
        }
        if (type === 'METER') {
            return (
                <span className={`${baseClasses} bg-cyan-50 text-cyan-700 border-cyan-200`}>
                    <span className="w-3.5 h-3.5 rounded-[4px] bg-cyan-500 text-white flex items-center justify-center text-[9px] font-black shrink-0">⏱️</span>
                    <span>Meter</span>
                </span>
            );
        }
        return (
            <span className={`${baseClasses} bg-purple-50 text-purple-700 border-purple-200`}>
                <span className="w-3.5 h-3.5 rounded-[4px] bg-purple-500 text-white flex items-center justify-center text-[9px] font-black shrink-0">🔄</span>
                <span>Hybrid</span>
            </span>
        );
    };

    const renderWhoBadge = (row: any) => {
        const whoMatch = (row.description || '').match(/WHO:\s*([A-Za-z]+)/i);
        const whoVal = (whoMatch ? whoMatch[1] : (row.who || row.team?.name || 'MAINT')).toUpperCase();
        if (whoVal.includes('OWNER') || whoVal.includes('OPERATOR')) {
            return <span className="px-2 py-0.5 rounded text-[10px] font-black tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase">OPERATOR</span>;
        }
        if (whoVal.includes('EXTERNAL') || whoVal.includes('EXTERIOR') || whoVal.includes('VENDOR')) {
            return <span className="px-2 py-0.5 rounded text-[10px] font-black tracking-wider bg-purple-50 text-purple-700 border border-purple-200 uppercase">EXTERNAL</span>;
        }
        return <span className="px-2 py-0.5 rounded text-[10px] font-black tracking-wider bg-blue-50 text-blue-700 border border-blue-200 uppercase">MAINT</span>;
    };

    const renderComplexityBadge = (row: any) => {
        const compMatch = (row.description || '').match(/Complexity:\s*([A-Za-z]+)/i);
        const compVal = compMatch ? compMatch[1] : (row.complexity || (Number(row.durationHours || 1) > 2 ? 'High' : Number(row.durationHours || 1) >= 1 ? 'Medium' : 'Low'));
        const lower = (compVal || '').toLowerCase();
        if (lower === 'high') {
            return <span className="px-2 py-0.5 rounded text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">High</span>;
        }
        if (lower === 'medium') {
            return <span className="px-2 py-0.5 rounded text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">Medium</span>;
        }
        return <span className="px-2 py-0.5 rounded text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">Low</span>;
    };

    const renderCriticalityBadge = (row: any) => {
        const critMatch = (row.description || '').match(/Criticality:\s*([A-Za-z])/i);
        const crit = (critMatch ? critMatch[1] : (row.criticality || row.asset?.criticality || row.priority || 'MEDIUM')).toUpperCase();
        if (crit === 'A' || crit === 'HIGH' || crit === 'CRITICAL') {
            return <span className="px-2 py-0.5 rounded text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">A - high impact</span>;
        }
        if (crit === 'B' || crit === 'MEDIUM') {
            return <span className="px-2 py-0.5 rounded text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">B - medium impact</span>;
        }
        return <span className="px-2 py-0.5 rounded text-xs font-bold bg-slate-50 text-slate-700 border border-slate-200">C - low impact</span>;
    };

    const renderProposedDate = (row: any) => {
        if (!row.nextDueDate) return <span className="text-muted-foreground">-</span>;
        const d = new Date(row.nextDueDate);
        const isOverdue = d.getTime() < Date.now();
        const dateStr = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
        if (isOverdue) {
            return (
                <span className="text-xs font-bold text-rose-600 flex items-center gap-1.5">
                    {dateStr}
                    <span className="text-[10px] font-black uppercase text-rose-600 bg-rose-50 px-1 py-0.5 rounded border border-rose-200">⚠ overdue</span>
                </span>
            );
        }
        return <span className="text-xs font-bold text-foreground/90">{dateStr}</span>;
    };

    const renderLastPerformed = (row: any) => {
        const match = (row.description || '').match(/Last Performed:\s*([^|\n]+)/i);
        const dateVal = match ? match[1].trim() : (row.lastPerformed || row.lastGenerated || row.createdAt);
        if (!dateVal) return <span className="text-muted-foreground">-</span>;
        const d = new Date(dateVal);
        if (isNaN(d.getTime())) return <span className="text-xs font-semibold text-foreground/80">{dateVal}</span>;
        return <span className="text-xs font-semibold text-foreground/80">{d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>;
    };

    const getLastPersonnel = (row: any) => {
        const match = (row.description || '').match(/Last Personnel:\s*([^|\n]+)/i);
        if (match) return match[1].trim();
        return row.lastPersonnel || row.assignedTo?.user?.name || row.assignedTo?.name || 'David';
    };

    const getEligibleTeam = (row: any) => {
        if (row.team?.name) return row.team.name;
        if (row.teamId) {
            const found = (teams || []).find((t: any) => t.id === row.teamId);
            if (found?.name) return found.name;
        }
        return null;
    };

    const getEligiblePersonnel = (row: any) => {
        const result: { id: string; name: string; isLead?: boolean }[] = [];

        // 1. Primary Assignee / Lead Tech
        const leadUser = (users || []).find((u: any) => u.id === row.assignedToId || u.userOrgId === row.assignedToId);
        const leadName = row.assignedTo?.user?.name || row.assignedTo?.name || leadUser?.name;
        if (leadName) {
            result.push({
                id: row.assignedToId || 'lead',
                name: leadName,
                isLead: true
            });
        }

        // 2. Additional Qualified Certified Technicians
        if (Array.isArray(row.additionalWorkers)) {
            row.additionalWorkers.forEach((w: any) => {
                const wId = typeof w === 'string' ? w : (w?.id || w?.userOrgId || w?.userId);
                if (result.some(r => r.id === wId)) return;
                const matchedUser = (users || []).find((u: any) => u.id === wId || u.userOrgId === wId);
                const name = w?.user?.name || w?.name || matchedUser?.name;
                if (name) {
                    result.push({ id: wId, name, isLead: false });
                }
            });
        }

        return result;
    };

    const getPlannedSpares = (row: any) => {
        const spares = (row.plannedParts || [])
            .map((p: any) => p.part?.name || p.part?.partNumber)
            .filter(Boolean);
        if (spares.length > 0) return spares.join(', ');
        return '-';
    };

    const getPlannedConsumables = (row: any) => {
        return row.plannedConsumables || '-';
    };

    const getRowColumnValue = (row: any, colId: string, idx: number): string => {
        switch (colId) {
            case 'SL NO': {
                const pmNo = getPmNumber(row, idx);
                const slMatch = (pmNo || row.name || '').match(/^(\d+)_/);
                return slMatch ? slMatch[1] : String(idx + 1);
            }
            case 'PM NO':
                return getPmNumber(row, idx) || row.pmNumber || row.name || '';
            case 'ASSET NO':
                return getAssetNo(row) || '';
            case 'ASSET DESCRIPTION':
                return getAssetDescription(row) || '';
            case 'FREQUENCY': {
                return pmFrequencyText(row);
            }
            case 'LAST PERFORMED': {
                const match = (row.description || '').match(/Last Performed:\s*([^|\n]+)/i);
                const dateVal = match ? match[1].trim() : (row.lastPerformed || row.lastGenerated || row.createdAt);
                if (!dateVal) return '-';
                const d = new Date(dateVal);
                if (isNaN(d.getTime())) return String(dateVal);
                return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
            }
            case 'PROPOSED PM DATE': {
                if (!row.nextDueDate) return '-';
                const d = new Date(row.nextDueDate);
                const isOverdue = d.getTime() < Date.now();
                const dateStr = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
                return isOverdue ? `${dateStr} overdue` : dateStr;
            }
            case 'LAST PERSONNEL':
                return getLastPersonnel(row) || '';
            case 'EST. TIME':
                return formatEstimatedTime(row.durationHours);
            case 'ELIGIBLE TEAM':
                return getEligibleTeam(row) || '';
            case 'ELIGIBLE PERSONNEL': {
                const techs = getEligiblePersonnel(row);
                return techs.map(t => `${t.name} ${t.isLead ? 'Lead' : ''}`).join(' ');
            }
            case 'WHO': {
                const whoMatch = (row.description || '').match(/WHO:\s*([A-Za-z]+)/i);
                return (whoMatch ? whoMatch[1] : (row.who || row.team?.name || 'MAINT')).toUpperCase();
            }
            case 'ASSET OWNED BY':
                return getAssetOwnedBy(row) || '';
            case 'SEGMENT':
                return getSegment(row) || '';
            case 'COMPLEXITY': {
                const compMatch = (row.description || '').match(/Complexity:\s*([A-Za-z]+)/i);
                return compMatch ? compMatch[1] : (row.complexity || (Number(row.durationHours || 1) > 2 ? 'High' : Number(row.durationHours || 1) >= 1 ? 'Medium' : 'Low'));
            }
            case 'CRITICALITY': {
                const critMatch = (row.description || '').match(/Criticality:\s*([A-Za-z])/i);
                const crit = (critMatch ? critMatch[1] : (row.criticality || row.asset?.criticality || row.priority || 'MEDIUM')).toUpperCase();
                if (crit === 'A' || crit === 'HIGH' || crit === 'CRITICAL') return 'A - high impact';
                if (crit === 'B' || crit === 'MEDIUM') return 'B - medium impact';
                return 'C - low impact';
            }
            case 'USAGE FREQUENCY': {
                const isMeter = row.frequencyType === 'METER' || row.frequencyType === 'HYBRID';
                const usageMatch = (row.description || '').match(/Usage Frequency:\s*([^|\n]+)/i);
                return isMeter ? `Every ${row.meterInterval || 250} ${row.meter?.unit || 'hrs'}` : (usageMatch ? usageMatch[1].trim() : '-');
            }
            case 'PLANNED SPARES':
                return getPlannedSpares(row);
            case 'PLANNED CONSUMABLES':
                return getPlannedConsumables(row);
            case 'CHECKLIST':
                return row.checklist?.title || '-';
            case 'Category':
                return row.category?.name || row.asset?.category?.name || '-';
            case 'Priority':
                return row.priority || '-';
            case 'Paused':
                return row.status === 'PAUSED' ? 'Paused' : 'Active';
            case 'Date Created':
                return row.createdAt ? new Date(row.createdAt).toLocaleDateString('en-GB') : '-';
            case 'ID':
                return row.id || '';
            default:
                return '';
        }
    };

    const getColumnDistinctOptions = (colId: string): { label: string; value: string; count?: number }[] => {
        const countsMap = new Map<string, number>();

        // 1. Gather counts from current schedules
        (schedules || []).forEach((row: any, idx: number) => {
            if (colId === 'ELIGIBLE PERSONNEL') {
                const techs = getEligiblePersonnel(row);
                techs.forEach(t => {
                    if (t.name) {
                        countsMap.set(t.name, (countsMap.get(t.name) || 0) + 1);
                    }
                });
            } else if (colId === 'PLANNED SPARES') {
                const spares = (row.plannedParts || []).map((p: any) => p.part?.name || p.part?.partNumber).filter(Boolean);
                spares.forEach((sp: string) => {
                    countsMap.set(sp, (countsMap.get(sp) || 0) + 1);
                });
            } else {
                const val = getRowColumnValue(row, colId, idx);
                if (val && val !== '-' && val.trim() !== '') {
                    countsMap.set(val, (countsMap.get(val) || 0) + 1);
                }
            }
        });

        // 2. Standard choices for categories/enums
        let standardChoices: string[] = [];
        if (colId === 'FREQUENCY') {
            standardChoices = ['Daily', 'Weekly', 'Monthly', 'Quarterly', 'Half-yearly', 'Yearly', 'Meter', 'Hybrid'];
        } else if (colId === 'WHO') {
            standardChoices = ['MAINT', 'OPERATOR', 'EXTERNAL'];
        } else if (colId === 'COMPLEXITY') {
            standardChoices = ['High', 'Medium', 'Low'];
        } else if (colId === 'CRITICALITY') {
            standardChoices = ['A - high impact', 'B - medium impact', 'C - low impact'];
        } else if (colId === 'Priority') {
            standardChoices = ['Critical', 'HIGH', 'MEDIUM', 'LOW', 'NONE'];
        } else if (colId === 'Paused') {
            standardChoices = ['Active', 'Paused'];
        } else if (colId === 'SEGMENT') {
            standardChoices = assetSegmentsList.map(s => `${s.code}: ${s.name}`);
        } else if (colId === 'ELIGIBLE TEAM') {
            standardChoices = (teams || []).map((t: any) => t.name).filter(Boolean);
        } else if (colId === 'Category') {
            standardChoices = (categories || []).map((c: any) => c.name).filter(Boolean);
        } else if (colId === 'ELIGIBLE PERSONNEL') {
            standardChoices = (users || []).map((u: any) => u.name).filter(Boolean);
        }

        const allKeys = Array.from(new Set([...standardChoices, ...Array.from(countsMap.keys())]));

        return allKeys
            .map(key => ({
                label: key,
                value: key,
                count: countsMap.get(key) || 0,
            }))
            .filter(item => {
                if (!activeDropdownSearch.trim()) return true;
                return item.label.toLowerCase().includes(activeDropdownSearch.toLowerCase());
            })
            .sort((a, b) => {
                if (standardChoices.length > 0) {
                    const aIdx = standardChoices.indexOf(a.value);
                    const bIdx = standardChoices.indexOf(b.value);
                    if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
                    if (aIdx !== -1) return -1;
                    if (bIdx !== -1) return 1;
                }
                if ((b.count || 0) !== (a.count || 0)) {
                    return (b.count || 0) - (a.count || 0);
                }
                return a.label.localeCompare(b.label);
            });
    };


    // --- STATS LOGIC ---
    const activeSchedules = useMemo(() => (schedules || []).filter((s: PMSchedule) => s.status === 'ACTIVE'), [schedules]);

    const statsData = useMemo(() => {
        // Nearest Trigger
        const nextTriggerDates = activeSchedules
            .map((s: PMSchedule) => s.nextDueDate ? new Date(s.nextDueDate).getTime() : 0)
            .filter((d: number) => d > 0)
            .sort((a: number, b: number) => a - b);

        let nearestTriggerStr = '--';
        let nearestTriggerCount = 0;
        if (nextTriggerDates.length > 0) {
            const nearestTime = nextTriggerDates[0];
            nearestTriggerStr = new Date(nearestTime).toLocaleDateString('en-US');
            nearestTriggerCount = activeSchedules.filter((s: PMSchedule) => {
                if (!s.nextDueDate) return false;
                return new Date(s.nextDueDate).toLocaleDateString('en-US') === nearestTriggerStr;
            }).length;
        }

        // Average Frequency
        let totalDays = 0;
        let frequencyCount = 0;
        const typeFreq: Record<string, number> = {};

        activeSchedules.forEach((s: PMSchedule) => {
            if (!s.frequencyValue || !s.frequencyType) return;
            const val = s.frequencyValue;
            const type = s.frequencyType.toUpperCase();
            frequencyCount++;

            typeFreq[type] = (typeFreq[type] || 0) + 1;

            if (type === 'DAYS') totalDays += val;
            else if (type === 'WEEKS') totalDays += val * 7;
            else if (type === 'MONTHS') totalDays += val * 30;
            else if (type === 'YEARS') totalDays += val * 365;
        });

        let avgFreqStr = '--';
        let avgFreqDesc = '--';
        if (frequencyCount > 0) {
            const avgDays = totalDays / frequencyCount;
            if (avgDays < 7) {
                avgFreqStr = `~${Math.round(avgDays)} days`;
            } else if (avgDays < 30) {
                avgFreqStr = `~${Math.round(avgDays / 7)} wks`;
            } else if (avgDays < 365) {
                avgFreqStr = `~${Math.round(avgDays / 30)} mos`;
            } else {
                avgFreqStr = `~${Math.round(avgDays / 365)} yrs`;
            }

            const typeNames: Record<string, string> = { DAYS: 'Daily', WEEKS: 'Weekly', MONTHS: 'Monthly', YEARS: 'Yearly' };
            const sortedTypes = Object.entries(typeFreq).sort((a, b) => b[1] - a[1]);
            if (sortedTypes.length > 0) {
                avgFreqDesc = sortedTypes.slice(0, 2).map(([type]) => typeNames[type] || type).join(' + ');
            }
        }

        return { nearestTriggerStr, nearestTriggerCount, avgFreqStr, avgFreqDesc };
    }, [activeSchedules]);
    // --- END STATS LOGIC ---

    // Dynamic Filtering: Global search query + Live dynamic table head filters
    const filteredSchedules = useMemo(() => {
        return (schedules || []).filter((row: any, idx: number) => {
            // Global search query
            if (searchQuery.trim()) {
                const q = searchQuery.trim().toLowerCase();
                const pmNo = (getPmNumber(row, idx) || row.pmNumber || row.name || '').toLowerCase();
                const assetDesc = getAssetDescription(row).toLowerCase();
                const assetNo = getAssetNo(row).toLowerCase();
                const techNames = getEligiblePersonnel(row).map(p => p.name.toLowerCase()).join(' ');
                if (!pmNo.includes(q) && !assetDesc.includes(q) && !assetNo.includes(q) && !techNames.includes(q)) {
                    return false;
                }
            }

            // Active Table Head Filters
            for (const filter of tableHeadFilters) {
                const selectedVals = filter.values || (filter.value ? [filter.value] : []);
                const searchVal = (filter.searchValue || '').trim().toLowerCase();

                // If no dropdown option selected and no text searched for this column, skip
                if (selectedVals.length === 0 && !searchVal) continue;

                const cellVal = getRowColumnValue(row, filter.columnId, idx).toLowerCase();

                // 1. Dropdown options match (must match at least one selected dropdown value)
                if (selectedVals.length > 0) {
                    const matchesAny = selectedVals.some(v => {
                        const vLower = v.toLowerCase();
                        if (filter.columnId === 'ELIGIBLE PERSONNEL') {
                            const techs = getEligiblePersonnel(row);
                            return techs.some(t => t.name.toLowerCase() === vLower || t.name.toLowerCase().includes(vLower));
                        }
                        if (filter.columnId === 'PLANNED SPARES') {
                            const spares = (row.plannedParts || []).map((p: any) => p.part?.name || p.part?.partNumber).filter(Boolean);
                            return spares.some((s: string) => s.toLowerCase() === vLower || s.toLowerCase().includes(vLower));
                        }
                        return cellVal.includes(vLower);
                    });
                    if (!matchesAny) return false;
                }

                // 2. Custom search text match inside dropdown
                if (searchVal) {
                    if (!cellVal.includes(searchVal)) return false;
                }
            }

            // Backwards compatibility if segment selected
            if (selectedSegment) {
                const seg = resolveAssetSegment(row.asset, row);
                if (seg?.code !== selectedSegment) return false;
            }

            return true;
        });
    }, [schedules, searchQuery, tableHeadFilters, selectedSegment]);

    const toggleRow = (id: string) => {
        setSelectedRows(prev => prev.includes(id) ? prev.filter(r => r !== id) : [...prev, id]);
    };

    const toggleAll = () => {
        if (selectedRows.length === filteredSchedules.length && filteredSchedules.length > 0) {
            setSelectedRows([]);
        } else {
            setSelectedRows(filteredSchedules.map(s => s.id));
        }
    };

    const handleDeleteSelected = async () => {
        if (selectedRows.length === 0) return;
        if (!window.confirm(`Are you sure you want to PERMANENTLY de-commission these ${selectedRows.length} protocols?`)) return;

        try {
            await bulkDelete.mutateAsync(selectedRows);
            setSelectedRows([]);
            toast.success(`${selectedRows.length} protocols removed from mission control.`);
        } catch (error) {
            toast.error("Failed to execute batch deletion protocol.");
        }
    };

    const renderHeader = () => (
        <div className="border-b border-border bg-card z-[60] shrink-0">
            {/* Compact Single-Row Header on Desktop (wraps cleanly only on small screens) */}
            <div className="min-h-[42px] px-3 sm:px-4 py-1 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2.5 min-w-0 flex-wrap sm:flex-nowrap">
                    <div className="flex items-center gap-2 shrink-0">
                        <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center text-white shadow-xs shadow-primary/25">
                            <Wrench className="w-3.5 h-3.5" />
                        </div>
                        <span className="text-[14px] font-black tracking-tight text-foreground whitespace-nowrap">PM MANAGEMENT</span>
                    </div>

                    <div className="h-4 w-px bg-border/70 hidden sm:block shrink-0" />

                    <nav className="flex items-center gap-0.5 overflow-x-auto no-scrollbar min-w-0">
                        {[
                            { id: 'overview', label: 'Overview' },
                            { id: 'calendar', label: 'Calendar' },
                            { id: 'rolling', label: 'Rolling Schedule', badge: '12W' },
                            { id: 'master', label: 'Master List' },
                            { id: 'plan', label: 'Workload & Capacity' },
                        ].map(tab => {
                            const isActive =
                                (tab.id === 'overview' && viewMode === 'overview') ||
                                (tab.id === 'calendar' && viewMode === 'calendar') ||
                                (tab.id === 'master' && (viewMode === 'master' || viewMode === 'list')) ||
                                (tab.id === 'plan' && viewMode === 'plan') ||
                                (tab.id === 'rolling' && viewMode === 'rolling');
                            return (
                                <button
                                    key={tab.id}
                                    onClick={() => {
                                        if (tab.id === 'calendar') handleSetViewMode('calendar');
                                        else if (tab.id === 'overview') handleSetViewMode('overview');
                                        else if (tab.id === 'plan') handleSetViewMode('plan');
                                        else if (tab.id === 'master') handleSetViewMode('master');
                                        else if (tab.id === 'rolling') handleSetViewMode('rolling');
                                    }}
                                    className={cn(
                                        "px-2.5 py-1 rounded-lg text-[12px] font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1",
                                        isActive
                                            ? "bg-primary/10 text-primary font-black shadow-2xs"
                                            : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                                    )}
                                >
                                    <span>{tab.label}</span>
                                    {tab.badge && (
                                        <span className="px-1 py-0.2 rounded-full text-[9px] font-black uppercase bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                                            {tab.badge}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </nav>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                    <button
                        onClick={() => navigate('/settings')}
                        className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-all cursor-pointer shrink-0"
                        title="Settings"
                    >
                        <Settings className="w-4 h-4" />
                    </button>

                    <button
                        onClick={() => setIsImportModalOpen(true)}
                        className="flex items-center gap-1.5 bg-card hover:bg-muted text-foreground border border-border px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all active:scale-95 cursor-pointer shrink-0 shadow-2xs"
                        title="Import PM schedules from Excel or CSV"
                    >
                        <Upload className="w-3.5 h-3.5 text-primary" />
                        <span className="whitespace-nowrap">Import</span>
                    </button>

                    <button
                        onClick={() => { setEditingSchedule(null); setIsCreateModalOpen(true); }}
                        className="flex items-center gap-1 bg-primary hover:opacity-95 text-white px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider shadow-sm shadow-primary/25 transition-all active:scale-95 cursor-pointer shrink-0"
                    >
                        <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span className="whitespace-nowrap">New PM</span>
                    </button>

                    <div className="relative">
                        <button
                            onClick={() => setIsExportDropdownOpen(!isExportDropdownOpen)}
                            className="p-1.5 bg-primary/10 text-primary hover:bg-primary/20 rounded-lg transition-all active:scale-95"
                        >
                            <MoreVertical className="w-4 h-4" />
                        </button>

                        <AnimatePresence>
                            {isExportDropdownOpen && (
                                <>
                                    <div className="fixed inset-0 z-[110]" onClick={() => setIsExportDropdownOpen(false)} />
                                    <motion.div
                                        initial={{ opacity: 0, y: 8, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 8, scale: 0.95 }}
                                        transition={{ duration: 0.15, ease: "easeOut" }}
                                        className="absolute top-full right-0 mt-2 w-72 bg-card border border-border rounded-2xl shadow-2xl z-[120] overflow-hidden py-2"
                                    >
                                        <button
                                            onClick={() => { setIsExportDropdownOpen(false); setIsImportModalOpen(true); }}
                                            className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-muted transition-colors text-foreground group"
                                        >
                                            <Upload className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
                                            <div>
                                                <div className="text-[13px] font-bold">Import/Export</div>
                                                <div className="text-[11px] text-muted-foreground font-medium">Bulk import PMs from a file</div>
                                            </div>
                                        </button>
                                        <button
                                            disabled={isExporting}
                                            onClick={async () => {
                                                setIsExportDropdownOpen(false);
                                                setIsExporting(true);
                                                try {
                                                    // Fetch ALL records from the server with current active filters — no pagination limit
                                                    const { data } = await api.get('/preventive-maintenance', {
                                                        params: {
                                                            search: searchQuery || undefined,
                                                            priority: selectedPriorities.length > 0 ? selectedPriorities.join(',') : undefined,
                                                            locationId: selectedLocationIds.length > 0 ? selectedLocationIds.join(',') : undefined,
                                                            assignedToId: selectedAssigneeIds.length > 0 ? selectedAssigneeIds.join(',') : undefined,
                                                            assetId: selectedAssetIds.length > 0 ? selectedAssetIds.join(',') : undefined,
                                                            categoryId: selectedCategoryIds.length > 0 ? selectedCategoryIds.join(',') : undefined,
                                                            sortBy: sortFieldMap[sortBy] || 'createdAt',
                                                            sortOrder,
                                                            // No page/limit = returns all records
                                                        }
                                                    });
                                                    const allSchedules = Array.isArray(data) ? data : (data.items || []);
                                                    exportPMSchedules(allSchedules, assets, users, categories, locations);
                                                    toast.success(`Exported ${allSchedules.length} PM schedules`);
                                                } catch (err) {
                                                    toast.error('Export failed. Please try again.');
                                                } finally {
                                                    setIsExporting(false);
                                                }
                                            }}
                                            className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-muted transition-colors text-foreground group disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            <Download className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
                                            <div>
                                                <div className="text-[13px] font-bold">{isExporting ? 'Exporting...' : 'Export Schedules'}</div>
                                                <div className="text-[11px] text-muted-foreground font-medium">Downloads all records (respects active filters)</div>
                                            </div>
                                        </button>
                                        <button
                                            onClick={() => { setIsExportDropdownOpen(false); downloadPMTemplate(); }}
                                            className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-muted transition-colors text-foreground group"
                                        >
                                            <Download className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
                                            <div>
                                                <div className="text-[13px] font-bold">Export Templates</div>
                                                <div className="text-[11px] text-muted-foreground font-medium">Download empty template for import</div>
                                            </div>
                                        </button>
                                    </motion.div>
                                </>
                            )}
                        </AnimatePresence>
                    </div>
                </div>
            </div>
        </div>
    );

    const renderFilterBar = () => (
        <div className="bg-card border-b border-border z-[50] shrink-0">
            {/* Row 1: Search + Filters on left, View/Sort Controls on right */}
            <div className="min-h-[38px] px-4 sm:px-5 py-1 flex flex-wrap items-center justify-between gap-2">
                {/* 1. Left Fixed Anchor: Search + Main Filters Button + Clear all */}
                <div className="flex items-center gap-2 shrink-0">
                    {/* Search Input */}
                    <div className="relative flex items-center shrink-0">
                        <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 pointer-events-none" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search PMs, assets..."
                            className="h-8 pl-8 pr-7 bg-muted/40 hover:bg-muted/60 focus:bg-card border border-border rounded-xl text-xs font-semibold text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary w-44 sm:w-56 transition-all"
                        />
                        {searchQuery && (
                            <button
                                onClick={() => setSearchQuery('')}
                                className="absolute right-2 text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                                <XIcon className="w-3 h-3" />
                            </button>
                        )}
                    </div>

                    {/* Main Filters Button */}
                    <div className="relative shrink-0">
                        <button
                            ref={addFilterBtnRef}
                            type="button"
                            onClick={handleToggleAddFilter}
                            className={cn(
                                "h-8 flex items-center gap-1.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 shadow-2xs border",
                                isAddFilterOpen || tableHeadFilters.some(f => (f.values && f.values.length > 0) || f.searchValue)
                                    ? "bg-primary text-white border-primary shadow-xs"
                                    : "bg-card hover:bg-muted text-foreground border-border hover:border-border/80"
                            )}
                            title="Filter by any table head (add/remove column filters)"
                        >
                            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                            <span>Filters</span>
                            {tableHeadFilters.length > 0 && (
                                <span className={cn(
                                    "px-1.5 py-0.2 rounded-full text-[10px] font-black ml-0.5",
                                    isAddFilterOpen || tableHeadFilters.some(f => (f.values && f.values.length > 0) || f.searchValue)
                                        ? "bg-white/25 text-white"
                                        : "bg-muted text-foreground"
                                )}>
                                    {tableHeadFilters.length}
                                </span>
                            )}
                        </button>
                    </div>

                    {/* Clear all filters button */}
                    {(tableHeadFilters.some(f => (f.values && f.values.length > 0) || f.searchValue) || searchQuery) && (
                        <button
                            type="button"
                            onClick={handleClearAllTableHeadFilters}
                            className="h-8 flex items-center gap-1 px-2.5 text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl transition-all cursor-pointer shrink-0"
                            title="Clear all active filter selections"
                        >
                            <XIcon className="w-3 h-3" />
                            <span>Clear all</span>
                        </button>
                    )}
                </div>

                {/* Right side: Results Count + Toggle Stats + Columns + Sort */}
                <div className="flex items-center gap-2 shrink-0 ml-auto">
                    {/* Results Count Badge */}
                    <div className="px-2.5 py-1 bg-muted/60 rounded-lg text-xs font-bold text-muted-foreground shrink-0 hidden sm:inline-flex items-center gap-1">
                        <strong className="font-black text-foreground">{filteredSchedules.length}</strong> Results
                    </div>

                    {/* Stats Toggle Button */}
                    <button
                        onClick={() => setShowStatsBar(prev => !prev)}
                        className={cn(
                            "h-8 flex items-center gap-1.5 px-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer shrink-0",
                            showStatsBar
                                ? "bg-primary/10 border-primary/30 text-primary font-black"
                                : "bg-card border-border text-muted-foreground hover:text-foreground hover:bg-muted"
                        )}
                        title="Toggle summary KPI stats"
                    >
                        <Activity className="w-3.5 h-3.5" />
                        <span className="hidden md:inline">Stats</span>
                        <ChevronDown className={cn("w-3 h-3 transition-transform duration-200", showStatsBar && "rotate-180")} />
                    </button>

                    {/* Color Configuration Button */}
                    <button
                        type="button"
                        onClick={() => setIsColorSettingsOpen(true)}
                        className={cn(
                            "h-8 flex items-center gap-1.5 px-2.5 rounded-xl border border-border text-xs font-bold transition-all cursor-pointer shrink-0 shadow-2xs",
                            isColorSettingsOpen
                                ? "bg-pink-500 text-white border-pink-500"
                                : "bg-card text-foreground hover:bg-muted"
                        )}
                        title="Configure table head and filter colors with color codes"
                    >
                        <Palette className="w-3.5 h-3.5 text-pink-500 shrink-0" />
                        <span className="hidden md:inline">Colors</span>
                    </button>

                    {/* Columns Selector Dropdown */}
                    <div className="relative">
                        <button
                            ref={columnsButtonRef}
                            onClick={handleToggleColumnsDropdown}
                            className={cn(
                                "h-8 flex items-center gap-1.5 px-2.5 rounded-xl text-xs font-bold transition-all border border-border cursor-pointer shrink-0 shadow-2xs",
                                isColumnsDropdownOpen ? "bg-primary text-white border-primary" : "bg-card text-foreground hover:bg-muted"
                            )}
                            title="Configure table columns, order, and freeze"
                        >
                            <Columns className="w-3.5 h-3.5" />
                            <span className="hidden md:inline">Columns</span> ({activeVisibleColumns.length})
                        </button>

                        {isColumnsDropdownOpen && typeof document !== 'undefined' && createPortal(
                            <>
                                <div className="fixed inset-0 z-[99998]" onClick={() => setIsColumnsDropdownOpen(false)} />
                                <div
                                    style={{
                                        position: 'fixed',
                                        top: `${columnsDropdownPos?.top ?? 100}px`,
                                        right: `${columnsDropdownPos?.right ?? 24}px`,
                                        zIndex: 99999,
                                    }}
                                    className="w-80 max-h-[520px] overflow-hidden bg-card rounded-2xl shadow-2xl border border-border flex flex-col animate-in fade-in zoom-in-95 duration-150 select-none"
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    {/* Header: Title + Color Config Link + Reset Defaults */}
                                    <div className="p-3 border-b border-border/60 bg-muted/30 flex items-center justify-between">
                                        <div>
                                            <h4 className="text-xs font-black text-foreground uppercase tracking-wider">Customize Columns</h4>
                                            <p className="text-[10px] text-muted-foreground">Reorder, toggle & freeze on scroll</p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setIsColumnsDropdownOpen(false);
                                                    setIsColorSettingsOpen(true);
                                                }}
                                                className="text-[11px] font-bold text-pink-500 hover:text-pink-600 hover:underline cursor-pointer flex items-center gap-1"
                                                title="Configure table head colors and codes"
                                            >
                                                <Palette className="w-3 h-3" />
                                                Colors
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleResetColumns}
                                                className="text-[11px] font-bold text-primary hover:underline cursor-pointer flex items-center gap-1"
                                                title="Reset order, visibility, and freeze count to configured default"
                                            >
                                                <RotateCcw className="w-3 h-3" />
                                                Reset
                                            </button>
                                        </div>
                                    </div>

                                    {/* Column Freezing Quick Stepper */}
                                    <div className="px-3.5 py-2.5 bg-primary/5 border-b border-border/40 flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <Pin className="w-3.5 h-3.5 text-primary shrink-0" />
                                            <div className="min-w-0">
                                                <span className="text-xs font-bold text-foreground block truncate">Freeze on Scroll</span>
                                                <span className="text-[10px] text-muted-foreground block truncate">
                                                    {tableFreezeCount === 0
                                                        ? 'No columns frozen'
                                                        : `First ${tableFreezeCount} ${tableFreezeCount === 1 ? 'column' : 'columns'} locked on left`}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1 bg-background border border-border/80 rounded-lg p-0.5 shadow-xs shrink-0">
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

                                    {/* Search Input & Select All / Deselect All */}
                                    <div className="p-2.5 border-b border-border/40 space-y-2 bg-muted/15">
                                        <div className="flex items-center gap-2 px-2.5 py-1.5 bg-card rounded-xl border border-border">
                                            <Search className="w-3.5 h-3.5 text-muted-foreground" />
                                            <input
                                                type="text"
                                                placeholder="Search columns..."
                                                value={columnSearch}
                                                onChange={(e) => setColumnSearch(e.target.value)}
                                                className="w-full bg-transparent text-xs font-medium outline-none placeholder:text-muted-foreground/60"
                                            />
                                            {columnSearch && (
                                                <button onClick={() => setColumnSearch('')} className="text-muted-foreground hover:text-foreground">
                                                    <XIcon className="w-3 h-3" />
                                                </button>
                                            )}
                                        </div>
                                        <div className="flex items-center justify-between text-[11px] px-1 font-semibold text-muted-foreground">
                                            <span>{activeVisibleColumns.length} of {ALL_PM_COLUMNS.length} visible</span>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => handleToggleAllColumns(true)}
                                                    className="hover:text-primary transition-colors cursor-pointer"
                                                >
                                                    Select all
                                                </button>
                                                <span>·</span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleToggleAllColumns(false)}
                                                    className="hover:text-primary transition-colors cursor-pointer"
                                                >
                                                    Deselect all
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Draggable & Checkbox Column List */}
                                    <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-border/20 p-1">
                                        {columnOrder
                                            .filter(id => {
                                                const colDef = ALL_PM_COLUMNS_CONFIG.find(c => c.id === id);
                                                return !columnSearch.trim() || (colDef?.label || id).toLowerCase().includes(columnSearch.trim().toLowerCase());
                                            })
                                            .map((colId) => {
                                                const colDef = ALL_PM_COLUMNS_CONFIG.find(c => c.id === colId);
                                                const isVisible = visibleColumns.includes(colId);
                                                const visibleIndex = activeVisibleColumns.indexOf(colId);
                                                const isFrozen = isVisible && visibleIndex !== -1 && visibleIndex < tableFreezeCount;
                                                const fullIndex = columnOrder.indexOf(colId);

                                                return (
                                                    <div
                                                        key={colId}
                                                        draggable
                                                        onDragStart={(e) => {
                                                            e.dataTransfer?.setData('text/plain', colId);
                                                            setDraggedColumnId(colId);
                                                        }}
                                                        onDragOver={(e) => {
                                                            e.preventDefault();
                                                            if (colId === draggedColumnId) return;
                                                            const rect = e.currentTarget.getBoundingClientRect();
                                                            const isAbove = rect.height > 0 ? e.clientY < (rect.top + rect.height / 2) : true;
                                                            setDragOverColumnId(colId);
                                                            setDropPosition(isAbove ? 'above' : 'below');
                                                        }}
                                                        onDragLeave={(e) => {
                                                            if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                                                            if (dragOverColumnId === colId) {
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
                                                            if (sourceId && sourceId !== colId) {
                                                                handleReorderColumn(sourceId, colId, effectivePosition);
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
                                                            "flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-muted/60 transition-all select-none cursor-grab active:cursor-grabbing text-xs font-semibold text-foreground/90",
                                                            draggedColumnId === colId && "opacity-30 bg-primary/10 border-dashed border border-primary/40",
                                                            dragOverColumnId === colId && dropPosition === 'above' && "border-t-2 border-t-primary bg-primary/5",
                                                            dragOverColumnId === colId && dropPosition === 'below' && "border-b-2 border-b-primary bg-primary/5"
                                                        )}
                                                    >
                                                        <div className="p-0.5 text-muted-foreground hover:text-primary shrink-0" title="Drag to reorder">
                                                            <GripVertical className="w-3.5 h-3.5" />
                                                        </div>
                                                        <input
                                                            type="checkbox"
                                                            checked={isVisible}
                                                            onChange={() => toggleColumn(colId)}
                                                            className="w-4 h-4 rounded border-border text-primary focus:ring-0 cursor-pointer shrink-0"
                                                        />
                                                        <span className="flex-1 truncate">{colDef?.label || colId}</span>
                                                        {isFrozen && (
                                                            <span className="text-[9px] font-black uppercase tracking-wider text-sky-700 dark:text-sky-300 bg-sky-500/10 px-1.5 py-0.5 rounded border border-sky-500/20 shrink-0 flex items-center gap-0.5">
                                                                <Pin className="w-2.5 h-2.5" />
                                                                Frozen
                                                            </span>
                                                        )}
                                                        {/* Up & Down arrow buttons */}
                                                        <div className="flex items-center gap-0.5 shrink-0">
                                                            <button
                                                                type="button"
                                                                disabled={fullIndex <= 0}
                                                                onClick={(e) => { e.stopPropagation(); handleMoveColumn(colId, 'up'); }}
                                                                className="p-1 hover:bg-muted rounded text-muted-foreground hover:text-foreground disabled:opacity-20 cursor-pointer"
                                                                title="Move up"
                                                            >
                                                                <ArrowUp className="w-3 h-3" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={fullIndex >= columnOrder.length - 1}
                                                                onClick={(e) => { e.stopPropagation(); handleMoveColumn(colId, 'down'); }}
                                                                className="p-1 hover:bg-muted rounded text-muted-foreground hover:text-foreground disabled:opacity-20 cursor-pointer"
                                                                title="Move down"
                                                            >
                                                                <ArrowDown className="w-3 h-3" />
                                                            </button>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                    </div>

                                    {/* Footer with Done Button */}
                                    <div className="p-2.5 border-t border-border/60 bg-muted/30 flex items-center justify-between gap-2">
                                        <button
                                            type="button"
                                            onClick={handleResetColumns}
                                            className="px-2.5 py-1.5 rounded-xl border border-border bg-card hover:bg-muted text-foreground/80 text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                                        >
                                            <RotateCcw className="w-3 h-3" />
                                            Reset
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setIsColumnsDropdownOpen(false);
                                                toast.success('Column layout & freeze settings saved');
                                            }}
                                            className="flex-1 flex items-center justify-center gap-1 py-1.5 px-3 rounded-xl bg-primary text-white text-[11px] font-bold hover:bg-primary/90 transition-all shadow-xs cursor-pointer"
                                        >
                                            <Check className="w-3.5 h-3.5" />
                                            Done
                                        </button>
                                    </div>
                                </div>
                            </>,
                            document.body
                        )}
                    </div>

                    {/* Sort Dropdown */}
                    <div className="relative">
                        <button
                            ref={sortButtonRef}
                            onClick={handleToggleSortDropdown}
                            className={cn(
                                "h-8 flex items-center gap-1.5 px-2.5 rounded-xl border border-border text-xs font-bold transition-all shrink-0 cursor-pointer",
                                isSortDropdownOpen ? "bg-primary/10 text-primary border-primary/30" : "bg-card text-foreground hover:bg-muted"
                            )}
                        >
                            <ArrowUpDown className="w-3.5 h-3.5 text-muted-foreground" />
                            <span className="hidden lg:inline text-muted-foreground font-normal">Sort:</span>
                            <span className="truncate max-w-[85px]">{sortBy}</span>
                            <span className="text-[10px] text-muted-foreground">{sortOrder === 'asc' ? '↑' : '↓'}</span>
                        </button>

                        {isSortDropdownOpen && typeof document !== 'undefined' && createPortal(
                            <>
                                <div className="fixed inset-0 z-[99998]" onClick={() => setIsSortDropdownOpen(false)} />
                                <div
                                    style={{
                                        position: 'fixed',
                                        top: `${sortDropdownPos?.top ?? 100}px`,
                                        right: `${sortDropdownPos?.right ?? 24}px`,
                                        zIndex: 99999,
                                    }}
                                    className="w-52 bg-card rounded-2xl shadow-xl border border-border p-2 space-y-1 animate-in fade-in zoom-in-95 duration-150 select-none"
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    <div className="flex items-center justify-between px-2 py-1 text-[10px] font-black text-muted-foreground uppercase">
                                        <span>Sort By</span>
                                        <button
                                            onClick={() => setSortOrder(o => o === 'asc' ? 'desc' : 'asc')}
                                            className="text-primary hover:underline font-bold cursor-pointer"
                                        >
                                            {sortOrder === 'asc' ? '↑ Asc' : '↓ Desc'}
                                        </button>
                                    </div>
                                    {sortOptions.map(opt => (
                                        <button
                                            key={opt}
                                            onClick={() => { setSortBy(opt); setIsSortDropdownOpen(false); }}
                                            className={cn("w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-semibold text-left transition-colors cursor-pointer", sortBy === opt ? "bg-primary/10 text-primary font-bold" : "hover:bg-muted text-foreground")}
                                        >
                                            <span>{opt}</span>
                                            {sortBy === opt && <Check className="w-3.5 h-3.5 text-primary" />}
                                        </button>
                                    ))}
                                </div>
                            </>,
                            document.body
                        )}
                    </div>
                </div>
            </div>

            {/* Row 2: Dedicated Full-Width Active Filter Pills Bar (never squeezed) */}
            {tableHeadFilters.length > 0 && (
                <div className="px-4 sm:px-5 py-0.5 border-t border-border/50 bg-muted/15 flex items-center gap-1.5">
                    {hasFilterTrackOverflow && (
                        <button
                            type="button"
                            disabled={!canScrollFilterLeft}
                            onClick={() => handleScrollFilterTrack('left')}
                            className={cn(
                                "h-7 w-6 flex items-center justify-center rounded-lg border text-xs transition-all shrink-0",
                                canScrollFilterLeft
                                    ? "bg-card hover:bg-muted text-foreground cursor-pointer shadow-xs border-border hover:border-primary/50"
                                    : "opacity-25 text-muted-foreground border-transparent cursor-not-allowed"
                            )}
                            title={canScrollFilterLeft ? "Scroll filters left" : "Scrolled to start"}
                        >
                            <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                    )}
                    <div
                        ref={filterTrackRef}
                        onWheel={(e) => {
                            if (filterTrackRef.current) {
                                if (e.deltaY !== 0) filterTrackRef.current.scrollLeft += e.deltaY;
                                else if (e.deltaX !== 0) filterTrackRef.current.scrollLeft += e.deltaX;
                            }
                        }}
                        className="flex flex-wrap items-center gap-2 min-w-0 flex-1 pm-filter-track"
                    >
                        {tableHeadFilters.map(filter => {
                            const colDef = ALL_PM_COLUMNS_CONFIG.find(c => c.id === filter.columnId);
                            const colLabel = colDef?.label || filter.columnId;
                            const selectedVals = filter.values || (filter.value ? [filter.value] : []);
                            const isDropdownOpen = activeDropdownColId === filter.columnId;
                            const colorTheme = getResolvedColorTheme(filter.columnId);

                            let displaySummary = 'Select option...';
                            if (selectedVals.length === 1) displaySummary = selectedVals[0];
                            else if (selectedVals.length > 1) displaySummary = `${selectedVals.length} selected`;
                            else if (filter.searchValue) displaySummary = `"${filter.searchValue}"`;

                            const hasFilterValue = selectedVals.length > 0 || Boolean(filter.searchValue);

                            return (
                                <div
                                    key={filter.columnId}
                                    style={colorTheme.isCustom ? colorTheme.style?.pill : undefined}
                                    className={cn(
                                        "h-7 flex items-center rounded-lg text-[11px] font-semibold shrink-0 transition-all shadow-2xs border",
                                        !colorTheme.isCustom && colorTheme.pillBg,
                                        !colorTheme.isCustom && colorTheme.pillBorder,
                                        hasFilterValue ? "shadow-xs ring-1 ring-black/5" : "opacity-90"
                                    )}
                                >
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            if (isDropdownOpen) setActiveDropdownColId(null);
                                            else openFilterDropdown(filter.columnId, e.currentTarget);
                                        }}
                                        className={cn(
                                            "h-full flex items-center gap-1.5 pl-2.5 pr-1.5 cursor-pointer rounded-l-xl transition-colors",
                                            !colorTheme.isCustom && colorTheme.pillHover
                                        )}
                                        title={`Configure dropdown filter for ${colLabel}`}
                                    >
                                        <span
                                            style={colorTheme.isCustom ? colorTheme.style?.dot : undefined}
                                            className={cn("w-2 h-2 rounded-full shrink-0 shadow-2xs", !colorTheme.isCustom && colorTheme.dot)}
                                        />
                                        <span
                                            style={colorTheme.isCustom ? colorTheme.style?.accent : undefined}
                                            className={cn("font-extrabold uppercase text-[10px] tracking-wider shrink-0 select-none", !colorTheme.isCustom && colorTheme.accent)}
                                        >
                                            {colLabel}:
                                        </span>
                                        <span
                                            style={colorTheme.isCustom && hasFilterValue ? colorTheme.style?.text : undefined}
                                            className={cn(
                                                "text-xs font-bold max-w-[160px] truncate",
                                                hasFilterValue ? (!colorTheme.isCustom ? colorTheme.pillText : "") : "text-muted-foreground italic"
                                            )}
                                        >
                                            {displaySummary}
                                        </span>
                                        <ChevronDown
                                            style={colorTheme.isCustom ? colorTheme.style?.accent : undefined}
                                            className={cn("w-3 h-3 transition-transform duration-150 shrink-0", !colorTheme.isCustom && colorTheme.accent, isDropdownOpen && "rotate-180")}
                                        />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleRemoveTableHeadFilter(filter.columnId)}
                                        title={`Remove ${colLabel} filter`}
                                        style={colorTheme.isCustom ? colorTheme.style?.text : undefined}
                                        className={cn(
                                            "h-full px-1.5 flex items-center justify-center rounded-r-xl transition-colors cursor-pointer shrink-0 border-l border-current/15",
                                            !colorTheme.isCustom && colorTheme.pillText,
                                            "hover:bg-rose-500 hover:text-white"
                                        )}
                                    >
                                        <XIcon className="w-3 h-3" />
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                    {hasFilterTrackOverflow && (
                        <button
                            type="button"
                            disabled={!canScrollFilterRight}
                            onClick={() => handleScrollFilterTrack('right')}
                            className={cn(
                                "h-7 w-6 flex items-center justify-center rounded-lg border text-xs transition-all shrink-0",
                                canScrollFilterRight
                                    ? "bg-card hover:bg-muted text-foreground cursor-pointer shadow-xs border-border hover:border-primary/50"
                                    : "opacity-25 text-muted-foreground border-transparent cursor-not-allowed"
                            )}
                            title={canScrollFilterRight ? "Scroll filters right" : "Scrolled to end"}
                        >
                            <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
            )}

            {/* Add Table Head Filter Popover (Portaled to document.body) */}
            {isAddFilterOpen && typeof document !== 'undefined' && createPortal(
                <>
                    <div
                        className="fixed inset-0 z-[99998] bg-transparent"
                        onClick={() => setIsAddFilterOpen(false)}
                    />
                    <div
                        style={{
                            position: 'fixed',
                            top: `${addFilterPos?.top ?? 100}px`,
                            left: `${addFilterPos?.left ?? 24}px`,
                        }}
                        className="z-[99999] w-72 max-h-96 bg-card border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
                    >
                        <div className="p-3 border-b border-border bg-muted/30">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-xs font-black text-foreground uppercase tracking-wider flex items-center gap-1.5">
                                    <SlidersHorizontal className="w-3.5 h-3.5 text-primary" />
                                    Filter Table Heads
                                </span>
                                <span className="text-[10px] font-bold text-muted-foreground">
                                    {ALL_PM_COLUMNS_CONFIG.length} columns
                                </span>
                            </div>
                            <div className="relative flex items-center">
                                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 pointer-events-none" />
                                <input
                                    type="text"
                                    value={addFilterSearch}
                                    onChange={(e) => setAddFilterSearch(e.target.value)}
                                    placeholder="Search column to filter..."
                                    autoFocus
                                    className="w-full h-7 pl-8 pr-2 bg-card border border-border rounded-lg text-xs font-medium text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                                />
                            </div>
                        </div>

                        <div className="overflow-y-auto max-h-64 p-1.5 custom-scrollbar divide-y divide-border/20">
                            {ALL_PM_COLUMNS_CONFIG
                                .filter(c => !addFilterSearch.trim() || c.label.toLowerCase().includes(addFilterSearch.toLowerCase()) || c.id.toLowerCase().includes(addFilterSearch.toLowerCase()))
                                .map(col => {
                                    const isFiltered = tableHeadFilters.some(f => f.columnId === col.id);
                                    const itemTheme = getResolvedColorTheme(col.id);
                                    return (
                                        <button
                                            key={col.id}
                                            type="button"
                                            onClick={(e) => {
                                                if (isFiltered) {
                                                    handleRemoveTableHeadFilter(col.id);
                                                } else {
                                                    handleAddTableHeadFilter(col.id, e.currentTarget);
                                                }
                                            }}
                                            style={isFiltered && itemTheme.isCustom ? itemTheme.style?.pill : undefined}
                                            className={cn(
                                                "w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs transition-colors cursor-pointer",
                                                isFiltered
                                                    ? (!itemTheme.isCustom ? cn(itemTheme.pillBg, itemTheme.pillText, "font-black") : "font-black border")
                                                    : "hover:bg-muted text-foreground/90 font-medium"
                                            )}
                                        >
                                            <div className="flex items-center gap-2 truncate">
                                                <span
                                                    style={itemTheme.isCustom ? itemTheme.style?.dot : undefined}
                                                    className={cn("w-2 h-2 rounded-full shrink-0", !itemTheme.isCustom && itemTheme.dot)}
                                                />
                                                <span className="truncate">{col.label}</span>
                                            </div>
                                            {isFiltered ? (
                                                <span
                                                    style={itemTheme.isCustom ? itemTheme.style?.activeBadge : undefined}
                                                    className={cn("text-[10px] font-black uppercase px-1.5 py-0.5 rounded border shrink-0", !itemTheme.isCustom && itemTheme.pillBg, !itemTheme.isCustom && itemTheme.pillBorder, !itemTheme.isCustom && itemTheme.pillText)}
                                                >
                                                    Active ✓
                                                </span>
                                            ) : (
                                                <span className="text-[10px] font-bold text-muted-foreground hover:text-foreground shrink-0">
                                                    + Add
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                        </div>

                        {/* Footer */}
                        <div className="p-2 border-t border-border bg-muted/20 flex items-center justify-between">
                            <button
                                type="button"
                                onClick={() => {
                                    setTableHeadFilters(DEFAULT_TABLE_HEAD_FILTERS);
                                    setIsAddFilterOpen(false);
                                    toast.success('Reset to default filters');
                                }}
                                className="text-[11px] font-bold text-primary hover:underline cursor-pointer flex items-center gap-1"
                            >
                                <RotateCcw className="w-3 h-3" />
                                <span>Default Filters</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setIsAddFilterOpen(false)}
                                className="px-3 py-1 bg-primary text-white text-xs font-bold rounded-lg hover:bg-primary/90 transition-colors cursor-pointer"
                            >
                                Done
                            </button>
                        </div>
                    </div>
                </>,
                document.body
            )}

            {/* Column Options Dropdown Popover (Portaled to document.body) */}
            {activeDropdownColId && activeDropdownPos && typeof document !== 'undefined' && createPortal(
                (() => {
                    const colDef = ALL_PM_COLUMNS_CONFIG.find(c => c.id === activeDropdownColId);
                    const colLabel = colDef?.label || activeDropdownColId;
                    const filterConfig = tableHeadFilters.find(f => f.columnId === activeDropdownColId);
                    const selectedVals = filterConfig?.values || (filterConfig?.value ? [filterConfig.value] : []);
                    const distinctOptions = getColumnDistinctOptions(activeDropdownColId);
                    const allVisibleValues = distinctOptions.map(o => o.value);
                    const colorTheme = getResolvedColorTheme(activeDropdownColId);

                    return (
                        <>
                            <div
                                className="fixed inset-0 z-[99998] bg-transparent"
                                onClick={() => setActiveDropdownColId(null)}
                            />
                            <div
                                style={{
                                    position: 'fixed',
                                    top: `${activeDropdownPos.top}px`,
                                    left: `${activeDropdownPos.left}px`,
                                }}
                                className="z-[99999] w-72 max-h-[420px] bg-card border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150 select-none"
                            >
                                {/* Header */}
                                <div className="p-3 border-b border-border bg-muted/30">
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5 truncate">
                                            <span
                                                style={colorTheme.isCustom ? colorTheme.style?.dot : undefined}
                                                className={cn("w-2.5 h-2.5 rounded-full shrink-0 shadow-2xs", !colorTheme.isCustom && colorTheme.dot)}
                                            />
                                            <span
                                                style={colorTheme.isCustom ? colorTheme.style?.accent : undefined}
                                                className={cn("truncate", !colorTheme.isCustom && colorTheme.accent)}
                                            >
                                                {colLabel}
                                            </span>
                                        </span>
                                        {selectedVals.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => handleClearColumnFilterValues(activeDropdownColId)}
                                                className="text-[11px] font-bold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer shrink-0"
                                            >
                                                Clear ({selectedVals.length})
                                            </button>
                                        )}
                                    </div>

                                    {/* Search Options Input */}
                                    <div className="relative flex items-center">
                                        <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 pointer-events-none" />
                                        <input
                                            type="text"
                                            value={activeDropdownSearch}
                                            onChange={(e) => setActiveDropdownSearch(e.target.value)}
                                            placeholder={`Search ${colLabel}...`}
                                            autoFocus
                                            className="w-full h-7 pl-8 pr-7 bg-card border border-border rounded-lg text-xs font-medium text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                                        />
                                        {activeDropdownSearch && (
                                            <button
                                                onClick={() => setActiveDropdownSearch('')}
                                                className="absolute right-2 text-muted-foreground hover:text-foreground cursor-pointer"
                                            >
                                                <XIcon className="w-3 h-3" />
                                            </button>
                                        )}
                                    </div>

                                    {/* Quick Selection Shortcuts */}
                                    <div className="flex items-center justify-between text-[11px] text-muted-foreground mt-2 px-0.5">
                                        <button
                                            type="button"
                                            onClick={() => handleSelectAllColumnOptions(activeDropdownColId, allVisibleValues)}
                                            className="font-bold hover:text-primary transition-colors cursor-pointer"
                                        >
                                            Select all visible
                                        </button>
                                        <span>·</span>
                                        <button
                                            type="button"
                                            onClick={() => handleClearColumnFilterValues(activeDropdownColId)}
                                            className="font-bold hover:text-primary transition-colors cursor-pointer"
                                        >
                                            Deselect all
                                        </button>
                                    </div>
                                </div>

                                {/* List of Checkbox Options */}
                                <div className="overflow-y-auto max-h-60 p-1.5 custom-scrollbar divide-y divide-border/20">
                                    {distinctOptions.length === 0 ? (
                                        <div className="py-6 px-3 text-center">
                                            <p className="text-xs text-muted-foreground mb-2">No matching options</p>
                                            {activeDropdownSearch.trim() && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        handleToggleColumnOptionValue(activeDropdownColId, activeDropdownSearch.trim());
                                                        setActiveDropdownSearch('');
                                                    }}
                                                    style={colorTheme.isCustom ? colorTheme.style?.pill : undefined}
                                                    className={cn("inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors", !colorTheme.isCustom && colorTheme.pillBg, !colorTheme.isCustom && colorTheme.pillText, !colorTheme.isCustom && colorTheme.pillHover)}
                                                >
                                                    + Filter by "{activeDropdownSearch.trim()}"
                                                </button>
                                            )}
                                        </div>
                                    ) : (
                                        distinctOptions.map(opt => {
                                            const isChecked = selectedVals.includes(opt.value);
                                            return (
                                                <button
                                                    key={opt.value}
                                                    type="button"
                                                    onClick={() => handleToggleColumnOptionValue(activeDropdownColId, opt.value)}
                                                    style={isChecked && colorTheme.isCustom ? colorTheme.style?.pill : undefined}
                                                    className={cn(
                                                        "w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs transition-colors cursor-pointer",
                                                        isChecked
                                                            ? (!colorTheme.isCustom ? cn(colorTheme.pillBg, colorTheme.pillText, "font-black") : "font-black border")
                                                            : "hover:bg-muted text-foreground/90 font-medium"
                                                    )}
                                                >
                                                    <div
                                                        style={isChecked && colorTheme.isCustom ? colorTheme.style?.active : undefined}
                                                        className={cn(
                                                            "w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors",
                                                            isChecked ? (!colorTheme.isCustom ? cn(colorTheme.activeBg, "border-transparent") : "border-transparent") : "border-border bg-card"
                                                        )}
                                                    >
                                                        {isChecked && <Check className="w-3 h-3 text-white stroke-[3px]" />}
                                                    </div>
                                                    <span className="truncate flex-1 font-semibold">{opt.label}</span>
                                                    {opt.count !== undefined && (
                                                        <span
                                                            style={isChecked && colorTheme.isCustom ? colorTheme.style?.activeBadge : undefined}
                                                            className={cn(
                                                                "text-[10px] font-mono px-1.5 py-0.5 rounded-full shrink-0",
                                                                isChecked ? (!colorTheme.isCustom ? cn(colorTheme.pillBg, colorTheme.pillBorder, colorTheme.pillText, "border font-black") : "border font-black") : "bg-muted text-muted-foreground"
                                                            )}
                                                        >
                                                            {opt.count}
                                                        </span>
                                                    )}
                                                </button>
                                            );
                                        })
                                    )}
                                </div>

                                {/* Footer */}
                                <div className="p-2 border-t border-border bg-muted/20 flex items-center justify-between">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            handleRemoveTableHeadFilter(activeDropdownColId);
                                            setActiveDropdownColId(null);
                                        }}
                                        className="text-[11px] font-bold text-rose-600 hover:text-rose-700 hover:underline flex items-center gap-1 cursor-pointer"
                                    >
                                        <Trash2 className="w-3 h-3" />
                                        <span>Remove filter</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setActiveDropdownColId(null)}
                                        style={colorTheme.isCustom ? colorTheme.style?.active : undefined}
                                        className={cn("px-3.5 py-1 text-white rounded-lg text-xs font-bold shadow-xs hover:opacity-95 transition-opacity cursor-pointer", !colorTheme.isCustom && colorTheme.activeBg)}
                                    >
                                        Done
                                    </button>
                                </div>
                            </div>
                        </>
                    );
                })(),
                document.body
            )}

            {/* Color Configuration Modal (Portaled to document.body) */}
            {isColorSettingsOpen && typeof document !== 'undefined' && createPortal(
                <div className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200 select-none">
                    <div
                        className="w-full max-w-4xl max-h-[92vh] bg-card rounded-3xl border border-border shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div className="px-5 py-4 border-b border-border bg-muted/30 flex items-center justify-between gap-4 shrink-0">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-pink-500 via-rose-500 to-violet-600 flex items-center justify-center text-white shadow-md shadow-pink-500/25 shrink-0">
                                    <Palette className="w-5 h-5" />
                                </div>
                                <div className="min-w-0">
                                    <h3 className="text-sm sm:text-base font-black text-foreground truncate flex items-center gap-2">
                                        <span>Table Head Color Configuration</span>
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-pink-500/10 text-pink-600 dark:text-pink-400 border border-pink-500/20">
                                            {ALL_PM_COLUMNS.length} Columns
                                        </span>
                                    </h3>
                                    <p className="text-[11px] text-muted-foreground truncate">
                                        Customize color themes & hex color codes for table headers, filter buttons, and dropdown indicators
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsColorSettingsOpen(false)}
                                className="w-8 h-8 rounded-xl border border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                title="Close color settings"
                            >
                                <XIcon className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Quick 1-Click Actions Banner */}
                        <div className="px-5 py-3 bg-muted/15 border-b border-border flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                            <div className="flex items-center gap-2 flex-1 min-w-[260px]">
                                <button
                                    type="button"
                                    onClick={handleApplySpectrumToAll}
                                    className="flex-1 flex items-center justify-center gap-2 py-2 px-3.5 rounded-xl bg-gradient-to-r from-rose-500 via-amber-500 via-emerald-500 via-sky-500 to-purple-600 hover:opacity-95 text-white text-xs font-black shadow-sm transition-all active:scale-[0.99] cursor-pointer"
                                    title="Map the complete 24-color radial spectrum wheel across all 25 table heads"
                                >
                                    <Sparkles className="w-3.5 h-3.5" />
                                    <span>🌈 Apply Rainbow Spectrum (Full 24-Color Wheel)</span>
                                </button>
                            </div>
                            <button
                                type="button"
                                onClick={handleResetColumnColors}
                                className="flex items-center gap-1.5 py-2 px-3 rounded-xl border border-border bg-card hover:bg-muted text-xs font-bold text-muted-foreground hover:text-foreground transition-all cursor-pointer shrink-0"
                                title="Reset all custom color overrides to default column themes"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Reset All to Defaults</span>
                            </button>
                        </div>

                        {/* Middle Content Section (Scrollable) */}
                        <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-5">
                            {/* Spectrum Palette Section (Matching Reference Image) */}
                            <div className="p-4 rounded-2xl bg-muted/20 border border-border space-y-3">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="flex items-center gap-2">
                                        <div className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-red-500 via-green-500 to-blue-500" />
                                        <h4 className="text-xs font-black text-foreground uppercase tracking-wider">
                                            Rainbow Spectrum Palette (Color Codes)
                                        </h4>
                                    </div>
                                    <span className="text-[11px] text-muted-foreground">
                                        Click any swatch to apply to {colorSettingsSelectedCols.length > 0 ? `${colorSettingsSelectedCols.length} selected table heads` : 'selected table heads'}
                                    </span>
                                </div>

                                {/* 24 Rainbow Spectrum Color Swatches Grid */}
                                <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-12 gap-1.5">
                                    {SPECTRUM_RAINBOW_COLORS.map((color) => {
                                        const isAppliedToAny = colorSettingsSelectedCols.length > 0
                                            ? colorSettingsSelectedCols.some(col => (customColumnColors[col] || getResolvedColorTheme(col).hex).toLowerCase() === color.hex.toLowerCase())
                                            : Object.values(customColumnColors).some(hex => hex.toLowerCase() === color.hex.toLowerCase());

                                        return (
                                            <button
                                                key={color.hex}
                                                type="button"
                                                onClick={() => {
                                                    setCustomHexInput(color.hex);
                                                    handleApplyColorToSelected(color.hex);
                                                }}
                                                style={{ backgroundColor: color.hex }}
                                                className={cn(
                                                    "group relative h-11 rounded-xl p-1 flex flex-col justify-between items-center transition-all cursor-pointer shadow-2xs hover:scale-105 active:scale-95 border",
                                                    isAppliedToAny ? "ring-2 ring-foreground ring-offset-2 ring-offset-card border-white/60" : "border-black/10 hover:shadow-md"
                                                )}
                                                title={`${color.name} (${color.hex}) - Click to apply to selected table heads`}
                                            >
                                                <div className="w-full flex items-center justify-center">
                                                    {isAppliedToAny && <Check className="w-3 h-3 text-white drop-shadow stroke-[3px]" />}
                                                </div>
                                                <span className="text-[8px] font-mono font-black text-white/95 drop-shadow-[0_1px_1px_rgba(0,0,0,0.8)] truncate max-w-full leading-none">
                                                    {color.hex}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* Custom Color Code Input & Batch Apply */}
                                <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-border/40">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-bold text-foreground">Custom Color Code:</span>
                                        <div className="relative flex items-center gap-1.5 bg-card border border-border rounded-xl p-1 shadow-2xs">
                                            <input
                                                type="color"
                                                value={customHexInput}
                                                onChange={(e) => setCustomHexInput(e.target.value)}
                                                className="w-7 h-7 rounded-lg border border-border cursor-pointer p-0.5 bg-card"
                                                title="Pick custom hex color"
                                            />
                                            <input
                                                type="text"
                                                value={customHexInput}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    if (val.startsWith('#') && val.length <= 7) {
                                                        setCustomHexInput(val);
                                                    }
                                                }}
                                                placeholder="#HEX"
                                                className="w-20 font-mono text-xs font-black text-foreground bg-transparent outline-none uppercase px-1"
                                            />
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => handleApplyColorToSelected(customHexInput)}
                                        style={{ backgroundColor: customHexInput }}
                                        className="px-4 py-1.5 rounded-xl text-white text-xs font-black shadow-xs hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer flex items-center gap-1.5"
                                    >
                                        <Check className="w-3.5 h-3.5" />
                                        <span>Apply {customHexInput} to Selected ({colorSettingsSelectedCols.length || 'All'})</span>
                                    </button>
                                </div>
                            </div>

                            {/* Table Heads Multi-Selection & Individual Overrides */}
                            <div className="space-y-3">
                                {/* Bar: Search + Multi-Select All / Deselect All */}
                                <div className="flex flex-wrap items-center justify-between gap-2.5">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-black text-foreground uppercase tracking-wider">
                                            Configure Columns ({ALL_PM_COLUMNS.length})
                                        </span>
                                        {colorSettingsSelectedCols.length > 0 && (
                                            <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-black border border-primary/20">
                                                {colorSettingsSelectedCols.length} selected
                                            </span>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-3">
                                        <div className="relative flex items-center">
                                            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 pointer-events-none" />
                                            <input
                                                type="text"
                                                value={colorSettingsSearch}
                                                onChange={(e) => setColorSettingsSearch(e.target.value)}
                                                placeholder="Filter columns..."
                                                className="w-44 h-7 pl-8 pr-2 bg-card border border-border rounded-xl text-xs font-medium text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                                            />
                                            {colorSettingsSearch && (
                                                <button
                                                    onClick={() => setColorSettingsSearch('')}
                                                    className="absolute right-2 text-muted-foreground hover:text-foreground cursor-pointer"
                                                >
                                                    <XIcon className="w-3 h-3" />
                                                </button>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const filteredCols = ALL_PM_COLUMNS.filter(id => {
                                                        const colDef = ALL_PM_COLUMNS_CONFIG.find(c => c.id === id);
                                                        return !colorSettingsSearch.trim() || (colDef?.label || id).toLowerCase().includes(colorSettingsSearch.toLowerCase());
                                                    });
                                                    handleSelectAllColumnsForColor(filteredCols);
                                                }}
                                                className="hover:text-primary transition-colors cursor-pointer"
                                            >
                                                Select all
                                            </button>
                                            <span>·</span>
                                            <button
                                                type="button"
                                                onClick={handleDeselectAllColumnsForColor}
                                                className="hover:text-primary transition-colors cursor-pointer"
                                            >
                                                Deselect all
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                {/* Column List */}
                                <div className="border border-border rounded-2xl overflow-hidden divide-y divide-border/30 bg-card">
                                    <div className="px-3.5 py-2 bg-muted/40 text-[10px] font-black text-muted-foreground uppercase tracking-wider flex items-center gap-3">
                                        <span className="w-6 text-center">Select</span>
                                        <span className="w-44">Table Head</span>
                                        <span className="flex-1">Live Filter Preview</span>
                                        <span className="w-48 text-right">Color Code & Picker</span>
                                    </div>

                                    <div className="max-h-[300px] overflow-y-auto custom-scrollbar divide-y divide-border/20">
                                        {ALL_PM_COLUMNS
                                            .filter(colId => {
                                                const colDef = ALL_PM_COLUMNS_CONFIG.find(c => c.id === colId);
                                                return !colorSettingsSearch.trim() || (colDef?.label || colId).toLowerCase().includes(colorSettingsSearch.toLowerCase());
                                            })
                                            .map((colId) => {
                                                const colDef = ALL_PM_COLUMNS_CONFIG.find(c => c.id === colId);
                                                const colLabel = colDef?.label || colId;
                                                const isSelected = colorSettingsSelectedCols.includes(colId);
                                                const resolvedTheme = getResolvedColorTheme(colId);
                                                const hasCustomColor = Boolean(customColumnColors[colId]);

                                                return (
                                                    <div
                                                        key={colId}
                                                        className={cn(
                                                            "px-3.5 py-2.5 flex items-center gap-3 transition-colors",
                                                            isSelected ? "bg-primary/5" : "hover:bg-muted/30"
                                                        )}
                                                    >
                                                        {/* Checkbox */}
                                                        <div className="w-6 flex items-center justify-center shrink-0">
                                                            <input
                                                                type="checkbox"
                                                                checked={isSelected}
                                                                onChange={() => handleToggleSelectColumnForColor(colId)}
                                                                className="w-4 h-4 rounded border-border text-primary focus:ring-0 cursor-pointer"
                                                            />
                                                        </div>

                                                        {/* Table Head Name */}
                                                        <div className="w-44 min-w-0 shrink-0">
                                                            <div className="flex items-center gap-1.5 truncate">
                                                                <span
                                                                    style={{ backgroundColor: resolvedTheme.hex }}
                                                                    className="w-2.5 h-2.5 rounded-full shrink-0 shadow-2xs"
                                                                />
                                                                <span className="text-xs font-bold text-foreground truncate" title={colLabel}>
                                                                    {colLabel}
                                                                </span>
                                                            </div>
                                                            <span className="text-[10px] text-muted-foreground font-mono block">
                                                                {resolvedTheme.hex} {hasCustomColor ? '• custom' : '• default'}
                                                            </span>
                                                        </div>

                                                        {/* Live Filter Pill Preview */}
                                                        <div className="flex-1 min-w-0 flex items-center">
                                                            <div
                                                                style={resolvedTheme.isCustom ? resolvedTheme.style?.pill : undefined}
                                                                className={cn(
                                                                    "h-7 flex items-center gap-1.5 px-2.5 rounded-xl text-xs font-semibold border shadow-2xs max-w-full truncate",
                                                                    !resolvedTheme.isCustom && resolvedTheme.pillBg,
                                                                    !resolvedTheme.isCustom && resolvedTheme.pillBorder,
                                                                )}
                                                            >
                                                                <span
                                                                    style={resolvedTheme.isCustom ? resolvedTheme.style?.dot : undefined}
                                                                    className={cn("w-2 h-2 rounded-full shrink-0 shadow-2xs", !resolvedTheme.isCustom && resolvedTheme.dot)}
                                                                />
                                                                <span
                                                                    style={resolvedTheme.isCustom ? resolvedTheme.style?.accent : undefined}
                                                                    className={cn("font-black uppercase text-[10px] tracking-wider shrink-0", !resolvedTheme.isCustom && resolvedTheme.accent)}
                                                                >
                                                                    {colLabel}:
                                                                </span>
                                                                <span
                                                                    style={resolvedTheme.isCustom ? resolvedTheme.style?.text : undefined}
                                                                    className={cn("text-[11px] font-bold truncate", !resolvedTheme.isCustom ? resolvedTheme.pillText : "")}
                                                                >
                                                                    Filter Option
                                                                </span>
                                                            </div>
                                                        </div>

                                                        {/* Color Code & Native Picker */}
                                                        <div className="w-48 flex items-center justify-end gap-1.5 shrink-0">
                                                            <input
                                                                type="color"
                                                                value={resolvedTheme.hex}
                                                                onChange={(e) => handleSetSingleColumnColor(colId, e.target.value)}
                                                                className="w-7 h-7 rounded-lg border border-border cursor-pointer p-0.5 bg-card shrink-0"
                                                                title={`Choose color for ${colLabel}`}
                                                            />
                                                            <input
                                                                type="text"
                                                                value={customColumnColors[colId] || resolvedTheme.hex}
                                                                onChange={(e) => {
                                                                    const val = e.target.value;
                                                                    if (val.startsWith('#') && val.length <= 7) {
                                                                        handleSetSingleColumnColor(colId, val);
                                                                    }
                                                                }}
                                                                placeholder="#HEX"
                                                                className="w-20 h-7 text-center font-mono text-[11px] font-black bg-muted/40 border border-border rounded-lg text-foreground focus:outline-none focus:ring-1 focus:ring-primary uppercase"
                                                            />
                                                            {hasCustomColor && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleResetSingleColumnColor(colId)}
                                                                    className="p-1 hover:bg-muted text-muted-foreground hover:text-rose-500 rounded-lg cursor-pointer transition-colors"
                                                                    title="Reset to default theme"
                                                                >
                                                                    <RotateCcw className="w-3.5 h-3.5" />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="px-5 py-3 border-t border-border bg-muted/30 flex items-center justify-between gap-3 shrink-0">
                            <div className="text-xs text-muted-foreground">
                                <strong className="text-foreground font-black">{Object.keys(customColumnColors).length}</strong> custom colors configured
                                {colorSettingsSelectedCols.length > 0 && ` · ${colorSettingsSelectedCols.length} table heads selected`}
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setIsColorSettingsOpen(false)}
                                    className="px-4 py-2 rounded-xl border border-border bg-card hover:bg-muted text-foreground text-xs font-bold transition-all cursor-pointer"
                                >
                                    Close
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setIsColorSettingsOpen(false);
                                        toast.success('Table head color configuration saved');
                                    }}
                                    className="px-5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white text-xs font-black shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                                >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Done & Apply</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );

    const renderStatsBar = () => {
        if (!showStatsBar) return null;
        return (
            <div className="px-4 sm:px-6 py-1.5 flex items-center gap-3 bg-muted/20 border-b border-border z-30 shrink-0 overflow-x-auto no-scrollbar">
                {/* Card 1: Total Schedules */}
                <div className="bg-rose-50 dark:bg-rose-950/20 rounded-lg px-3 py-1 border border-rose-200 dark:border-rose-900/40 flex items-center gap-2 shrink-0">
                    <Calendar className="w-3.5 h-3.5 text-rose-500" />
                    <span className="text-[10px] font-bold text-rose-500 uppercase tracking-wider">Total:</span>
                    <span className="text-xs font-black text-rose-600 dark:text-rose-400">{schedules?.length || 0}</span>
                    <span className="text-[10px] text-rose-400 font-medium">tracked</span>
                </div>

                {/* Card 2: Active */}
                <div className="bg-emerald-50 dark:bg-emerald-950/20 rounded-lg px-3 py-1 border border-emerald-200 dark:border-emerald-900/40 flex items-center gap-2 shrink-0">
                    <Activity className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider">Active:</span>
                    <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">{activeSchedules.length}</span>
                    <span className="text-[10px] text-emerald-500 font-medium">all running</span>
                </div>

                {/* Card 3: Next Trigger */}
                <div className="bg-blue-50 dark:bg-blue-950/20 rounded-lg px-3 py-1 border border-blue-200 dark:border-blue-900/40 flex items-center gap-2 shrink-0">
                    <Clock className="w-3.5 h-3.5 text-blue-600" />
                    <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">Next Trigger:</span>
                    <span className="text-xs font-black text-blue-600 dark:text-blue-400">{statsData.nearestTriggerStr}</span>
                    <span className="text-[10px] text-blue-400 font-medium">({statsData.nearestTriggerCount} due)</span>
                </div>
            </div>
        );
    };



    if (isMobile) {
        return (
            <>
                <MobilePreventiveMaintenance
                    schedules={schedules || []}
                    filteredSchedules={filteredSchedules}
                    isLoading={isLoading}
                    searchQuery={searchQuery}
                    setSearchQuery={setSearchQuery}
                    setIsCreateModalOpen={setIsCreateModalOpen}
                    setEditingSchedule={setEditingSchedule}
                    locations={locations}
                    users={users}
                    selectedPriorities={selectedPriorities}
                    setSelectedPriorities={setSelectedPriorities}
                    selectedLocationIds={selectedLocationIds}
                    setSelectedLocationIds={setSelectedLocationIds}
                    selectedAssigneeIds={selectedAssigneeIds}
                    setSelectedAssigneeIds={setSelectedAssigneeIds}
                    selectedAssetIds={selectedAssetIds}
                    setSelectedAssetIds={setSelectedAssetIds}
                    selectedCategoryIds={selectedCategoryIds}
                    setSelectedCategoryIds={setSelectedCategoryIds}
                    selectedTeamIds={selectedTeamIds}
                    setSelectedTeamIds={setSelectedTeamIds}
                    assets={assets}
                    teams={teams}
                    categories={categories}
                    sortBy={sortBy}
                    setSortBy={setSortBy}
                    deletePM={deletePM}
                />
            <CreatePMModal isOpen={isCreateModalOpen} onClose={() => { setIsCreateModalOpen(false); setEditingSchedule(null); }} schedule={editingSchedule || undefined} />
            </>
        );
    }

    return (
        <div className="h-full flex flex-col bg-transparent">
            {renderHeader()}
            {(viewMode === 'master' || viewMode === 'list') && (
                <>
                    {renderStatsBar()}
                    {renderFilterBar()}
                </>
            )}

            <div className="flex-1 min-h-0 bg-transparent overflow-hidden flex flex-col p-1 sm:p-1.5">
                <div className="flex-1 min-h-0 bg-card rounded-2xl shadow-sm border border-border flex flex-col overflow-hidden">
                    {isLoading ? (
                        <div className="h-full flex flex-col items-center justify-center gap-4">
                            <div className="w-12 h-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
                            <span className="text-[11px] font-black uppercase tracking-widest text-slate-400 animate-pulse">Syncing Mission Protocols...</span>
                        </div>
                    ) : viewMode === 'overview' ? (
                        <PMOverviewView
                            schedules={schedules}
                            users={users}
                            assets={assets}
                            locations={locations}
                            workOrders={workOrders}
                            onNavigateToCalendar={(targetDate, scheduleId) => {
                                if (targetDate) {
                                    setCalendarTargetDate(targetDate);
                                }
                                setCalendarTargetScheduleId(scheduleId);
                                handleSetViewMode('calendar');
                            }}
                            onNavigateToMaster={() => handleSetViewMode('master')}
                            onSelectSchedule={(row) => {
                                setEditingSchedule(row);
                                setIsCreateModalOpen(true);
                            }}
                        />
                    ) : viewMode === 'calendar' ? (
                        <PMCalendarView
                            schedules={schedules}
                            users={users}
                            assets={assets}
                            locations={locations}
                            teams={teams}
                            categories={categories}
                            workOrders={workOrders}
                            initialDate={calendarTargetDate}
                            initialScheduleId={calendarTargetScheduleId}
                            onConsumeInitialSchedule={() => setCalendarTargetScheduleId(undefined)}
                            onSelectSchedule={(row) => { setEditingSchedule(row); setIsCreateModalOpen(true); }}
                            onCreatePM={(date) => { setEditingSchedule(null); setIsCreateModalOpen(true); }}
                            onImportPM={() => setIsImportModalOpen(true)}
                            onSwitchToList={() => handleSetViewMode('master')}
                            onSwitchToOverview={() => handleSetViewMode('overview')}
                        />
                    ) : viewMode === 'plan' ? (
                        <PMPlanView
                            schedules={schedules}
                            assets={assets}
                            users={users}
                            teams={teams}
                            categories={categories}
                            onNavigateToMaster={() => handleSetViewMode('master')}
                            onNavigateToCalendar={() => handleSetViewMode('calendar')}
                        />
                    ) : viewMode === 'rolling' ? (
                        <PMRollingScheduleView
                            schedules={schedules}
                            assets={assets}
                            users={users}
                            workOrders={workOrders}
                            onSelectSchedule={(row) => {
                                setEditingSchedule(row);
                                setIsCreateModalOpen(true);
                            }}
                            onNavigateToCalendar={() => handleSetViewMode('calendar')}
                            onNavigateToMaster={() => handleSetViewMode('master')}
                        />
                    ) : filteredSchedules.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center gap-4">
                            <EmptyState
                                variant="pm"
                                title="Zero Protocols Found"
                                description="Adjust your frequency filters or import an existing PM schedule workbook from Excel/CSV"
                                size="lg"
                            />
                            <div className="flex items-center gap-3">
                                <button
                                    onClick={() => setIsImportModalOpen(true)}
                                    className="flex items-center gap-2 px-4 py-2 bg-card hover:bg-muted text-foreground border border-border rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
                                >
                                    <Upload className="w-4 h-4 text-primary" />
                                    <span>Import PM from Excel</span>
                                </button>
                                <button
                                    onClick={() => { setEditingSchedule(null); setIsCreateModalOpen(true); }}
                                    className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl text-xs font-bold shadow-sm hover:opacity-95 transition-all cursor-pointer"
                                >
                                    <Plus className="w-4 h-4" />
                                    <span>Create Protocol</span>
                                </button>
                            </div>
                        </div>
                    ) : (
                        <>
                            {/* Dynamic Header & Cell Renderers supporting Reordering & Sticky Freezing */}
                            {(() => {
                                const renderHeaderCell = (colId: string) => {
                                    const colDef = ALL_PM_COLUMNS_CONFIG.find(c => c.id === colId);
                                    const stickyInfo = stickyOffsets[colId];
                                    const isSticky = stickyInfo?.isSticky;
                                    const isLastFrozen = stickyInfo?.isLastFrozen;
                                    const leftPx = stickyInfo?.left || 0;
                                    const minWidth = colDef?.minWidth || 140;
                                    const align = colDef?.align || 'left';

                                    return (
                                        <th
                                            key={colId}
                                            draggable
                                            onDragStart={(e) => {
                                                e.dataTransfer.setData('text/plain', colId);
                                                setTableHeaderDraggedColId(colId);
                                            }}
                                            onDragOver={(e) => {
                                                e.preventDefault();
                                                if (tableHeaderDraggedColId && tableHeaderDraggedColId !== colId) {
                                                    setTableHeaderDragOverColId(colId);
                                                }
                                            }}
                                            onDragLeave={() => {
                                                if (tableHeaderDragOverColId === colId) {
                                                    setTableHeaderDragOverColId(null);
                                                }
                                            }}
                                            onDrop={(e) => {
                                                e.preventDefault();
                                                const sourceId = e.dataTransfer.getData('text/plain') || tableHeaderDraggedColId;
                                                if (sourceId && sourceId !== colId) {
                                                    handleReorderColumn(sourceId, colId, 'above');
                                                }
                                                setTableHeaderDraggedColId(null);
                                                setTableHeaderDragOverColId(null);
                                            }}
                                            onDragEnd={() => {
                                                setTableHeaderDraggedColId(null);
                                                setTableHeaderDragOverColId(null);
                                            }}
                                            style={{
                                                minWidth: `${minWidth}px`,
                                                width: `${minWidth}px`,
                                                ...(isSticky ? { left: `${leftPx}px` } : {})
                                            }}
                                            className={cn(
                                                "px-4 py-2 sticky top-0 bg-primary border-b border-primary/20 transition-all select-none cursor-grab active:cursor-grabbing",
                                                isSticky ? "z-[40]" : "z-12",
                                                isLastFrozen && "border-r-2 border-white/40 shadow-[4px_0_12px_-2px_rgba(0,0,0,0.25)]",
                                                align === 'center' ? "text-center" : "text-left",
                                                tableHeaderDragOverColId === colId && "bg-primary-hover ring-2 ring-white/60"
                                            )}
                                            title="Drag to reorder column"
                                        >
                                            <div className={cn("flex items-center gap-1.5", align === 'center' && "justify-center")}>
                                                <span className="text-[13px] font-bold text-white/90">{colDef?.label || colId}</span>
                                                {isSticky && (
                                                    <Pin className="w-2.5 h-2.5 text-white/70 shrink-0" title="Frozen column" />
                                                )}
                                                {(() => {
                                                    const filterConfig = tableHeadFilters.find(f => f.columnId === colId);
                                                    const selectedVals = filterConfig?.values || (filterConfig?.value ? [filterConfig.value] : []);
                                                    const hasActiveFilter = selectedVals.length > 0 || Boolean(filterConfig?.searchValue);
                                                    const isThisColDropdownOpen = activeDropdownColId === colId;

                                                    return (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                if (isThisColDropdownOpen) {
                                                                    setActiveDropdownColId(null);
                                                                } else {
                                                                    if (!filterConfig) {
                                                                        handleAddTableHeadFilter(colId, e.currentTarget);
                                                                    } else {
                                                                        openFilterDropdown(colId, e.currentTarget);
                                                                    }
                                                                }
                                                            }}
                                                            title={hasActiveFilter ? `Filter active on ${colDef?.label || colId} (${selectedVals.length} selected)` : `Filter by ${colDef?.label || colId}`}
                                                            className={cn(
                                                                "p-1 rounded transition-all cursor-pointer shrink-0 ml-0.5 flex items-center gap-1",
                                                                hasActiveFilter
                                                                    ? "bg-white text-slate-900 shadow-xs ring-2 ring-white/80 font-black"
                                                                    : isThisColDropdownOpen
                                                                    ? "bg-white/30 text-white"
                                                                    : "text-white/60 hover:text-white hover:bg-white/20"
                                                            )}
                                                        >
                                                            <Filter className="w-2.5 h-2.5" />
                                                        </button>
                                                    );
                                                })()}
                                            </div>
                                        </th>
                                    );
                                };

                                const renderDataCell = (colId: string, row: any, idx: number, helpers: any) => {
                                    const colDef = ALL_PM_COLUMNS_CONFIG.find(c => c.id === colId);
                                    const stickyInfo = stickyOffsets[colId];
                                    const isSticky = stickyInfo?.isSticky;
                                    const isLastFrozen = stickyInfo?.isLastFrozen;
                                    const leftPx = stickyInfo?.left || 0;
                                    const minWidth = colDef?.minWidth || 140;

                                    const baseStyle = {
                                        minWidth: `${minWidth}px`,
                                        ...(isSticky ? { left: `${leftPx}px` } : {})
                                    };

                                    const stickyClasses = cn(
                                        isSticky ? "sticky z-[30] bg-card group-hover:bg-muted/40 border-r border-slate-100 dark:border-slate-800 transition-colors" : "",
                                        isLastFrozen && "border-r-2 border-border/80 shadow-[4px_0_12px_-2px_rgba(0,0,0,0.08)]"
                                    );

                                    switch (colId) {
                                        case 'SL NO':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={`Serial Index: #${helpers.slIndex}`}
                                                    className={cn("w-[56px] min-w-[56px] max-w-[56px] px-2 py-2.5 text-center cursor-pointer", stickyClasses)}
                                                >
                                                    <span className="text-[13px] font-bold text-muted-foreground">{helpers.slIndex}</span>
                                                </td>
                                            );
                                        case 'PM NO':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={`PM Code: ${helpers.pmNo}\nAsset: ${helpers.assetDesc} (${helpers.assetNo})\nFrequency: ${row.frequencyType || 'MONTHS'}\nEstimated Time: ${helpers.estTime}`}
                                                    className={cn("w-[180px] min-w-[180px] max-w-[220px] px-5 py-2.5 cursor-pointer", stickyClasses)}
                                                >
                                                    <span className="text-[13px] font-black text-foreground group-hover:text-primary transition-colors block truncate font-mono">
                                                        {helpers.pmNo}
                                                    </span>
                                                </td>
                                            );
                                        case 'ASSET NO':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={`Asset Code: ${helpers.assetNo}\nDescription: ${helpers.assetDesc}`}
                                                    className={cn("px-5 py-2.5 cursor-pointer", stickyClasses)}
                                                >
                                                    <span className="text-[13px] font-extrabold text-foreground font-mono bg-muted/60 px-2 py-0.5 rounded">
                                                        {helpers.assetNo}
                                                    </span>
                                                </td>
                                            );
                                        case 'ASSET DESCRIPTION':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={`Asset: ${helpers.assetDesc}\nSegment: ${helpers.segment}\nOwner: ${helpers.ownedBy}`}
                                                    className={cn("px-6 py-2.5 cursor-pointer", stickyClasses)}
                                                >
                                                    <span className="text-[13px] font-semibold text-foreground/90 block truncate max-w-[220px]">
                                                        {helpers.assetDesc}
                                                    </span>
                                                </td>
                                            );
                                        case 'FREQUENCY':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={`Schedule Cadence: ${row.frequencyType || 'Monthly'}\nInterval Value: Every ${row.frequencyValue || 1}`}
                                                    className={cn("px-5 py-2.5 cursor-pointer", stickyClasses)}
                                                >
                                                    {renderFrequencyBadge(row)}
                                                </td>
                                            );
                                        case 'LAST PERFORMED':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip="Previous execution date for this PM schedule"
                                                    className={cn("px-5 py-2.5 cursor-pointer", stickyClasses)}
                                                >
                                                    {renderLastPerformed(row)}
                                                </td>
                                            );
                                        case 'PROPOSED PM DATE':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={`Proposed Next Due Date\n${row.nextDueDate ? new Date(row.nextDueDate).toLocaleDateString('en-GB') : 'Not scheduled'}`}
                                                    className={cn("px-5 py-2.5 cursor-pointer", stickyClasses)}
                                                >
                                                    {renderProposedDate(row)}
                                                </td>
                                            );
                                        case 'LAST PERSONNEL':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={`Last Personnel: ${getLastPersonnel(row)}`}
                                                    className={cn("px-5 py-2.5 cursor-pointer", stickyClasses)}
                                                >
                                                    <span className="text-[13px] font-medium text-foreground/90 block truncate max-w-[140px]">
                                                        {getLastPersonnel(row)}
                                                    </span>
                                                </td>
                                            );
                                        case 'EST. TIME':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={`Estimated Execution Time: ${helpers.estTime}\nDecimal: ${row.durationHours || 0.3} hrs`}
                                                    className={cn("px-4 py-2.5 text-center cursor-pointer", stickyClasses)}
                                                >
                                                    <span className="text-[13px] font-bold text-foreground bg-muted/60 px-2.5 py-1 rounded-md">
                                                        {helpers.estTime}
                                                    </span>
                                                </td>
                                            );
                                        case 'ELIGIBLE TEAM':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={`Eligible Maintenance Team:\n${helpers.eligibleTeam || 'Unassigned'}`}
                                                    data-tooltip-badge="Eligible Team"
                                                    className={cn("px-5 py-2.5 cursor-pointer", stickyClasses)}
                                                >
                                                    {helpers.eligibleTeam ? (
                                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-primary/10 text-primary border border-primary/20">
                                                            <Users className="w-3 h-3 text-primary shrink-0" />
                                                            <span className="truncate max-w-[140px]">{helpers.eligibleTeam}</span>
                                                        </span>
                                                    ) : (
                                                        <span className="text-[12px] font-semibold text-muted-foreground italic">Unassigned</span>
                                                    )}
                                                </td>
                                            );
                                        case 'ELIGIBLE PERSONNEL':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={
                                                        helpers.eligibleTechs.length > 0
                                                            ? `Qualified Personnel (${helpers.eligibleTechs.length}):\n${helpers.eligibleTechs.map((w: any) => w.isLead ? `👑 ${w.name} (Lead)` : `🔧 ${w.name} (Certified)`).join('\n')}`
                                                            : 'No eligible personnel assigned'
                                                    }
                                                    data-tooltip-badge="Eligible Personnel"
                                                    className={cn("px-5 py-2.5 cursor-pointer", stickyClasses)}
                                                >
                                                    {helpers.eligibleTechs.length > 0 ? (
                                                        <div className="flex items-center gap-1.5 whitespace-nowrap min-w-0">
                                                            {/* Primary Lead chip - clickable to view/change */}
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    const btnRect = e.currentTarget.getBoundingClientRect();
                                                                    if (personnelPopover?.id === row.id) {
                                                                        setPersonnelPopover(null);
                                                                    } else {
                                                                        setPersonnelPopover({
                                                                            id: row.id,
                                                                            schedule: row,
                                                                            rect: btnRect,
                                                                            teamName: helpers.eligibleTeam,
                                                                            techs: helpers.eligibleTechs
                                                                        });
                                                                    }
                                                                }}
                                                                className={cn(
                                                                    "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border shrink-0 transition-all cursor-pointer hover:shadow-xs",
                                                                    helpers.eligibleTechs[0].isLead
                                                                        ? "bg-sky-50 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800 hover:border-sky-400"
                                                                        : "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:border-emerald-400"
                                                                )}
                                                                title="Click to view qualified personnel or change Lead"
                                                            >
                                                                <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
                                                                <span className="truncate max-w-[100px]">{helpers.eligibleTechs[0].name}</span>
                                                                {helpers.eligibleTechs[0].isLead && (
                                                                    <span className="text-[9px] opacity-80 font-black uppercase tracking-wider ml-0.5">
                                                                        Lead
                                                                    </span>
                                                                )}
                                                            </button>

                                                            {helpers.eligibleTechs.length > 1 && (
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        const btnRect = e.currentTarget.getBoundingClientRect();
                                                                        if (personnelPopover?.id === row.id) {
                                                                            setPersonnelPopover(null);
                                                                        } else {
                                                                            setPersonnelPopover({
                                                                                id: row.id,
                                                                                schedule: row,
                                                                                rect: btnRect,
                                                                                teamName: helpers.eligibleTeam,
                                                                                techs: helpers.eligibleTechs
                                                                            });
                                                                        }
                                                                    }}
                                                                    className={cn(
                                                                        "inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer shrink-0 shadow-2xs",
                                                                        personnelPopover?.id === row.id
                                                                            ? "bg-primary text-white border-primary shadow-xs"
                                                                            : "bg-muted/70 hover:bg-muted text-foreground/80 border-border hover:border-border/80"
                                                                    )}
                                                                    title="View qualified technicians and assign Lead"
                                                                >
                                                                    <span>+{helpers.eligibleTechs.length - 1} Tech{helpers.eligibleTechs.length > 2 ? 's' : ''}</span>
                                                                    <ChevronDown className={cn("w-3 h-3 transition-transform duration-150", personnelPopover?.id === row.id && "rotate-180")} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <span className="text-[12px] font-semibold text-muted-foreground italic">Unassigned</span>
                                                    )}
                                                </td>
                                            );
                                        case 'WHO':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={`Execution Responsibility:\n${row.team?.name || 'MAINT'}`}
                                                    className={cn("px-4 py-2.5 text-center cursor-pointer", stickyClasses)}
                                                >
                                                    {renderWhoBadge(row)}
                                                </td>
                                            );
                                        case 'ASSET OWNED BY':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={`Asset Custodian / Operating Department:\n${helpers.ownedBy}`}
                                                    className={cn("px-5 py-2.5 cursor-pointer", stickyClasses)}
                                                >
                                                    <span className="text-[13px] font-medium text-muted-foreground block truncate max-w-[160px]">
                                                        {helpers.ownedBy}
                                                    </span>
                                                </td>
                                            );
                                        case 'SEGMENT':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={`Asset Segment / Line:\n${helpers.segment}`}
                                                    className={cn("px-6 py-2.5 cursor-pointer", stickyClasses)}
                                                >
                                                    <span className="text-[13px] font-medium text-foreground/80 block truncate max-w-[220px]">
                                                        {helpers.segment}
                                                    </span>
                                                </td>
                                            );
                                        case 'COMPLEXITY':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip="Skill Difficulty & Complexity Rating"
                                                    className={cn("px-4 py-2.5 text-center cursor-pointer", stickyClasses)}
                                                >
                                                    {renderComplexityBadge(row)}
                                                </td>
                                            );
                                        case 'CRITICALITY':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip="Plant Impact Criticality Tier (A = High, B = Medium, C = Low)"
                                                    className={cn("px-5 py-2.5 cursor-pointer", stickyClasses)}
                                                >
                                                    {renderCriticalityBadge(row)}
                                                </td>
                                            );
                                        case 'USAGE FREQUENCY':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={`Usage-based Meter Interval: ${helpers.usageFreq}`}
                                                    className={cn("px-5 py-2.5 cursor-pointer", stickyClasses)}
                                                >
                                                    <span className="text-[13px] font-medium text-foreground/80">
                                                        {helpers.usageFreq}
                                                    </span>
                                                </td>
                                            );
                                        case 'PLANNED SPARES':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={`Planned Replacement Spares:\n${helpers.spares}`}
                                                    className={cn("px-6 py-2.5 cursor-pointer", stickyClasses)}
                                                >
                                                    <span className="text-[13px] font-medium text-muted-foreground block truncate max-w-[180px]">
                                                        {helpers.spares}
                                                    </span>
                                                </td>
                                            );
                                        case 'PLANNED CONSUMABLES':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={`Planned Consumables:\n${helpers.consumables}`}
                                                    className={cn("px-5 py-2.5 cursor-pointer", stickyClasses)}
                                                >
                                                    <span className="text-[13px] font-medium text-muted-foreground block truncate max-w-[160px]">
                                                        {helpers.consumables}
                                                    </span>
                                                </td>
                                            );
                                        case 'CHECKLIST':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={`Protocol Checklist: ${row.checklist?.title || 'No checklist attached'}`}
                                                    className={cn("px-6 py-2.5 cursor-pointer", stickyClasses)}
                                                >
                                                    {row.checklist?.title ? (
                                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] font-bold bg-primary/10 text-primary border border-primary/20 max-w-[180px] truncate">
                                                            <ClipboardList className="w-3.5 h-3.5 shrink-0" />
                                                            <span className="truncate">{row.checklist.title}</span>
                                                        </span>
                                                    ) : (
                                                        <span className="text-[13px] text-muted-foreground/50 font-mono">-</span>
                                                    )}
                                                </td>
                                            );
                                        case 'Category':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={`Category: ${row.category?.name || '-'}`}
                                                    className={cn("px-5 py-2.5 cursor-pointer", stickyClasses)}
                                                >
                                                    <span className="text-[13px] font-medium text-foreground/90">
                                                        {row.category?.name || '-'}
                                                    </span>
                                                </td>
                                            );
                                        case 'Priority':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={`Priority: ${row.priority || 'MEDIUM'}`}
                                                    className={cn("px-4 py-2.5 text-center cursor-pointer", stickyClasses)}
                                                >
                                                    {row.priority ? (
                                                        <PriorityBadge priority={row.priority} />
                                                    ) : (
                                                        <span className="text-[13px] font-medium text-slate-400">-</span>
                                                    )}
                                                </td>
                                            );
                                        case 'Paused':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={`Status: ${row.status}`}
                                                    className={cn("px-4 py-2.5 text-center cursor-pointer", stickyClasses)}
                                                >
                                                    {row.status === 'PAUSED' ? (
                                                        <span className="text-[13px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded">Yes</span>
                                                    ) : (
                                                        <span className="text-[13px] font-medium text-slate-400">-</span>
                                                    )}
                                                </td>
                                            );
                                        case 'Date Created':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={`Created At: ${row.createdAt ? new Date(row.createdAt).toLocaleString() : '-'}`}
                                                    className={cn("px-5 py-2.5 cursor-pointer", stickyClasses)}
                                                >
                                                    <span className="text-[13px] font-medium text-foreground/80">
                                                        {row.createdAt ? new Date(row.createdAt).toLocaleDateString('en-GB') : '-'}
                                                    </span>
                                                </td>
                                            );
                                        case 'ID':
                                            return (
                                                <td
                                                    key={colId}
                                                    style={baseStyle}
                                                    data-hover-tooltip={`Internal UUID: ${row.id}`}
                                                    className={cn("px-5 py-2.5 cursor-pointer", stickyClasses)}
                                                >
                                                    <span className="text-[13px] font-mono text-muted-foreground">{row.id.substring(0, 8)}</span>
                                                </td>
                                            );
                                        default:
                                            return null;
                                    }
                                };

                                return (
                                    <div className="flex-1 overflow-x-auto overflow-y-auto custom-scrollbar">
                                        <table className="w-full text-left border-separate border-spacing-0 min-w-max">
                                            <thead>
                                                <tr className="bg-primary border-b border-primary/20">
                                                    <th className="w-[56px] min-w-[56px] max-w-[56px] px-4 py-2.5 sticky top-0 left-0 z-[40] bg-primary border-b border-r border-primary/20 rounded-tl-[24px]">
                                                        <div
                                                            onClick={toggleAll}
                                                            data-hover-tooltip="Toggle select all PM job cards"
                                                            className={cn(
                                                                "w-4 h-4 rounded border flex items-center justify-center transition-all cursor-pointer",
                                                                selectedRows.length === filteredSchedules.length && filteredSchedules.length > 0 ? "bg-primary border-primary" : "border-slate-300 bg-card"
                                                            )}
                                                        >
                                                            {selectedRows.length === filteredSchedules.length && filteredSchedules.length > 0 && <Check className="w-3 h-3 text-white stroke-[3px]" />}
                                                        </div>
                                                    </th>

                                                    {activeVisibleColumns.map(colId => renderHeaderCell(colId))}

                                                    <th className="w-12 px-6 py-2.5 sticky top-0 bg-primary z-12 border-b border-primary/20 rounded-tr-[24px]" />
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                {filteredSchedules.map((row, idx) => {
                                                    const pmNo = getPmNumber(row, idx);
                                                    const assetNo = getAssetNo(row);
                                                    const assetDesc = getAssetDescription(row);
                                                    const ownedBy = getAssetOwnedBy(row);
                                                    const segment = getSegment(row);
                                                    const estTime = formatEstimatedTime(row.durationHours);
                                                    const eligibleTechs = getEligiblePersonnel(row);
                                                    const eligibleTeam = getEligibleTeam(row);
                                                    const spares = getPlannedSpares(row);
                                                    const consumables = getPlannedConsumables(row);
                                                    const isMeter = row.frequencyType === 'METER' || row.frequencyType === 'HYBRID';
                                                    const usageMatch = (row.description || '').match(/Usage Frequency:\s*([^|\n]+)/i);
                                                    const usageFreq = isMeter ? `Every ${row.meterInterval || 250} ${row.meter?.unit || 'hrs'}` : (usageMatch ? usageMatch[1].trim() : '-');
                                                    const slMatch = (pmNo || row.name || '').match(/^(\d+)_/);
                                                    const slIndex = slMatch ? slMatch[1] : (idx + 1);

                                                    const rowHelpers = {
                                                        pmNo,
                                                        assetNo,
                                                        assetDesc,
                                                        ownedBy,
                                                        segment,
                                                        estTime,
                                                        eligibleTechs,
                                                        eligibleTeam,
                                                        spares,
                                                        consumables,
                                                        usageFreq,
                                                        slIndex
                                                    };

                                                    return (
                                                        <tr
                                                            key={row.id}
                                                            className={cn(
                                                                "group hover:bg-muted/40 transition-colors cursor-pointer",
                                                                selectedRows.includes(row.id) && "bg-primary/[0.04]"
                                                            )}
                                                            onClick={() => navigate(`/pm/${row.id}`)}
                                                        >
                                                            {/* Checkbox */}
                                                            <td
                                                                onClick={(e) => { e.stopPropagation(); toggleRow(row.id); }}
                                                                data-hover-tooltip="Select this PM schedule row"
                                                                className="w-[56px] min-w-[56px] max-w-[56px] px-4 py-2.5 sticky left-0 z-[30] bg-card group-hover:bg-muted/40 border-r border-slate-100 dark:border-slate-800 transition-colors cursor-pointer"
                                                            >
                                                                <div
                                                                    className={cn(
                                                                        "w-4 h-4 rounded border flex items-center justify-center transition-all",
                                                                        selectedRows.includes(row.id) ? "bg-primary border-primary" : "border-slate-300 bg-card group-hover:border-slate-400"
                                                                    )}
                                                                >
                                                                    {selectedRows.includes(row.id) && <Check className="w-3 h-3 text-white stroke-[3px]" />}
                                                                </div>
                                                            </td>

                                                            {activeVisibleColumns.map(colId => renderDataCell(colId, row, idx, rowHelpers))}

                                                            {/* Action */}
                                                            <td className="px-6 py-2.5 text-right">
                                                                <button
                                                                    onClick={(e) => { e.stopPropagation(); setEditingSchedule(row); setIsCreateModalOpen(true); }}
                                                                    data-hover-tooltip="Edit PM Job Card"
                                                                    className="p-1.5 hover:bg-muted rounded-md transition-colors text-slate-400 hover:text-foreground/90 cursor-pointer"
                                                                >
                                                                    <MoreHorizontal className="w-4 h-4" />
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                );
                            })()}

                            {/* Table Footnote matching Image 4 */}
                            <div className="px-6 py-2.5 border-t border-border/60 bg-muted/10 text-[11px] text-muted-foreground font-medium italic">
                                Proposed date = last performed + frequency (workbook rule). Never-performed PMs use their first scheduled date.
                            </div>

                            {hasNextPage && (
                                <div className="py-8 flex justify-center">
                                    <button
                                        onClick={() => fetchNextPage()}
                                        disabled={isFetchingNextPage}
                                        className="px-6 py-2.5 bg-card border border-border rounded-xl text-[13px] font-black text-slate-600 hover:border-primary hover:text-primary transition-all disabled:opacity-50 shadow-sm cursor-pointer"
                                    >
                                        {isFetchingNextPage ? 'Loading more...' : 'Load More Protocols'}
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* Interactive Eligible Personnel Floating Card */}
            {personnelPopover && typeof document !== 'undefined' && createPortal(
                <>
                    <div
                        className="fixed inset-0 z-[99998]"
                        onClick={(e) => {
                            e.stopPropagation();
                            setPersonnelPopover(null);
                            setIsSelectingNewLead(false);
                            setLeadSearchQuery('');
                        }}
                    />
                    <div
                        data-personnel-popover="true"
                        style={{
                            position: 'fixed',
                            top: `${personnelPopover.rect.bottom + 6}px`,
                            left: `${Math.min(window.innerWidth - 330, Math.max(12, personnelPopover.rect.left))}px`,
                            zIndex: 99999
                        }}
                        className="w-80 bg-card border border-border rounded-2xl shadow-2xl p-3.5 text-left cursor-default select-none animate-in fade-in zoom-in-95 duration-150 backdrop-blur-md bg-card/95"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between pb-2 mb-2 border-b border-border/60">
                            <div className="flex items-center gap-1.5">
                                <Users className="w-4 h-4 text-primary" />
                                <span className="text-xs font-black text-foreground">Qualified Personnel</span>
                            </div>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-primary/10 text-primary border border-primary/20">
                                {personnelPopover.techs.length} assigned
                            </span>
                        </div>

                        {personnelPopover.teamName && (
                            <div className="text-[11px] font-semibold text-muted-foreground mb-2 px-1 flex items-center justify-between">
                                <span>Maintenance Team</span>
                                <span className="font-bold text-foreground bg-muted/60 px-2 py-0.5 rounded-md">
                                    {personnelPopover.teamName}
                                </span>
                            </div>
                        )}

                        <div className="text-[10px] text-muted-foreground mb-2 px-1">
                            Click <strong className="text-primary font-bold">"Set Lead"</strong> to promote an eligible technician to Lead position (replaces current lead).
                        </div>

                        {/* List of currently assigned technicians */}
                        <div className="space-y-1.5 max-h-56 overflow-y-auto custom-scrollbar pr-1">
                            {personnelPopover.techs.map((tech, tIdx) => {
                                const initials = tech.name
                                    .split(' ')
                                    .map((n: string) => n[0])
                                    .filter(Boolean)
                                    .slice(0, 2)
                                    .join('')
                                    .toUpperCase() || 'T';

                                return (
                                    <div
                                        key={tech.id || tIdx}
                                        className={cn(
                                            "flex items-center justify-between p-2 rounded-xl text-xs border transition-colors",
                                            tech.isLead
                                                ? "bg-sky-50/80 dark:bg-sky-950/40 border-sky-300 dark:border-sky-800/80 shadow-2xs"
                                                : "bg-muted/30 hover:bg-muted/60 border-border/40"
                                        )}
                                    >
                                        <div className="flex items-center gap-2 min-w-0">
                                            <div
                                                className={cn(
                                                    "w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 shadow-2xs",
                                                    tech.isLead
                                                        ? "bg-sky-600 text-white"
                                                        : "bg-emerald-600 text-white"
                                                )}
                                            >
                                                {initials}
                                            </div>
                                            <div className="min-w-0">
                                                <span className="font-bold text-foreground truncate text-[12px] block">
                                                    {tech.name}
                                                </span>
                                                {tech.isLead && (
                                                    <span className="text-[10px] text-sky-600 dark:text-sky-400 font-bold flex items-center gap-0.5">
                                                        <Crown className="w-2.5 h-2.5" /> Primary Lead
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-1.5 shrink-0">
                                            {tech.isLead ? (
                                                <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300 border border-sky-300/60 flex items-center gap-1">
                                                    <Crown className="w-2.5 h-2.5" />
                                                    Lead
                                                </span>
                                            ) : (
                                                <>
                                                    <span className="text-[9px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded-md border border-emerald-200/40">
                                                        Certified
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleAssignLead(personnelPopover.schedule, tech);
                                                        }}
                                                        disabled={isAssigningLead}
                                                        title={`Promote ${tech.name} to Lead (current lead becomes certified technician)`}
                                                        className="px-2 py-0.5 rounded-md text-[10px] font-black bg-primary/10 hover:bg-primary text-primary hover:text-white border border-primary/20 hover:border-primary transition-all cursor-pointer flex items-center gap-1 shadow-2xs hover:shadow-xs active:scale-95 disabled:opacity-50"
                                                    >
                                                        <Crown className="w-2.5 h-2.5" />
                                                        Set Lead
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Assign / Replace Lead with any other eligible person */}
                        <div className="pt-2 mt-2 border-t border-border/60">
                            {!isSelectingNewLead ? (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setIsSelectingNewLead(true);
                                    }}
                                    className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-xl text-xs font-bold bg-muted/40 hover:bg-muted text-foreground/80 hover:text-foreground border border-dashed border-border hover:border-primary/50 transition-all cursor-pointer"
                                >
                                    <UserPlus className="w-3.5 h-3.5 text-primary" />
                                    <span>Choose other person as Lead...</span>
                                </button>
                            ) : (
                                <div className="space-y-2 animate-in fade-in duration-150" onClick={(e) => e.stopPropagation()}>
                                    <div className="flex items-center justify-between">
                                        <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Select New Lead</span>
                                        <button
                                            type="button"
                                            onClick={() => { setIsSelectingNewLead(false); setLeadSearchQuery(''); }}
                                            className="text-[11px] text-muted-foreground hover:text-foreground font-semibold cursor-pointer"
                                        >
                                            Cancel
                                        </button>
                                    </div>
                                    <div className="relative">
                                        <Search className="w-3 h-3 text-muted-foreground absolute left-2 top-2" />
                                        <input
                                            type="text"
                                            value={leadSearchQuery}
                                            onChange={(e) => setLeadSearchQuery(e.target.value)}
                                            placeholder="Search technician by name..."
                                            autoFocus
                                            className="w-full pl-6 pr-2 py-1 text-xs bg-muted/30 border border-border rounded-lg outline-none focus:border-primary placeholder:text-muted-foreground/60 font-medium"
                                        />
                                    </div>
                                    <div className="max-h-36 overflow-y-auto custom-scrollbar divide-y divide-border/20 border border-border/40 rounded-lg bg-card pr-1">
                                        {candidateUsers.length === 0 ? (
                                            <div className="p-2 text-center text-[11px] text-muted-foreground italic">
                                                No matching technicians found
                                            </div>
                                        ) : (
                                            candidateUsers.map((candidate: any) => (
                                                <button
                                                    key={candidate.userOrgId || candidate.id}
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleAssignLead(personnelPopover.schedule, {
                                                            id: candidate.userOrgId || candidate.id,
                                                            name: candidate.name
                                                        });
                                                    }}
                                                    className="w-full flex items-center justify-between p-2 text-left hover:bg-primary/10 transition-colors group/candidate cursor-pointer"
                                                >
                                                    <div className="flex items-center gap-1.5 min-w-0">
                                                        <div className="w-5 h-5 rounded-full bg-primary/10 text-primary flex items-center justify-center text-[9px] font-black shrink-0">
                                                            {(candidate.name || 'U')[0]}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <span className="text-xs font-bold text-foreground group-hover/candidate:text-primary truncate block">
                                                                {candidate.name}
                                                            </span>
                                                            {candidate.roleName && (
                                                                <span className="text-[10px] text-muted-foreground block truncate">
                                                                    {candidate.roleName}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <span className="text-[10px] font-black text-primary uppercase px-1.5 py-0.5 rounded bg-primary/10 border border-primary/20 shrink-0">
                                                        Set Lead
                                                    </span>
                                                </button>
                                            ))
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </>,
                document.body
            )}

            <CreatePMModal isOpen={isCreateModalOpen} onClose={() => { setIsCreateModalOpen(false); setEditingSchedule(null); }} schedule={editingSchedule || undefined} />
            <ImportPMModal isOpen={isImportModalOpen} onClose={() => setIsImportModalOpen(false)} />
        </div>
    );
};

const MoreHorizontal = ({ className }: { className?: string }) => (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 12h.01M12 12h.01M19 12h.01M6 12a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0z" /></svg>
);

export default PreventiveMaintenancePage;
