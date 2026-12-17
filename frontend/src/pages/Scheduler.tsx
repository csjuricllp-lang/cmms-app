import { useState, useMemo } from 'react';
import { 
    RotateCcw,
    AlertTriangle,
    X
} from 'lucide-react';
import { useWorkOrders, useInfiniteWorkOrders } from '../hooks/useWorkOrders';
import { useUsers } from '../hooks/useUsers';
import { useTeams } from '../hooks/useTeams';
import { useLocations, useAssets, useSavedViews } from '../hooks/useData';
import { useShifts } from '../hooks/useShifts';

import { 
    DndContext, 
    DragOverlay, 
    PointerSensor,
    useSensor,
    useSensors
} from '@dnd-kit/core';
import type { DragEndEvent, DragStartEvent, UniqueIdentifier } from '@dnd-kit/core';
import { SchedulerHeader } from '../components/scheduler/SchedulerHeader';
import { UnscheduledSection } from '../components/scheduler/UnscheduledSection';
import { TeamScheduleSection } from '../components/scheduler/TeamScheduleSection';
import { ConfigureTagsModal, type TagConfig } from '../components/scheduler/ConfigureTagsModal';
import { WorkOrderDetailModal } from '../components/WorkOrderDetailModal';
import { type WorkOrderSync } from '../lib/db';
import { toast } from 'react-hot-toast';
import { cn } from '../lib/utils';
import { ScheduleRisksModal } from '../components/ScheduleRisksModal';
import { ScheduleSettingsModal } from '../components/ScheduleSettingsModal';
import { SchedulerFilterModal } from '../components/scheduler/SchedulerFilterModal';
import { Filter } from 'lucide-react';
import { EditWorkOrderModal } from '../components/EditWorkOrderModal';
import { SavedViewsModal } from '../components/SavedViewsModal';
import { SmartScheduleModal } from '../components/SmartScheduleModal';
import { 
    startOfDay,
    endOfDay,
    startOfWeek,
    endOfWeek,
    startOfMonth,
    endOfMonth,
    addHours, 
    addMinutes,
    addDays,
    addWeeks,
    addMonths,
    format,
} from 'date-fns';
import { api } from '../lib/api';
import { useQuery } from '@tanstack/react-query';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { MobileScheduler } from './MobileScheduler';
import { MobileWorkOrderDetail } from './MobileWorkOrderDetail';


export const Scheduler = () => {
    const [currentDate, setCurrentDate] = useState(new Date());
    const isMobile = useMediaQuery('(max-width: 767px)');

    // 1. Core Data
    const { data: users, isLoading: userLoading } = useUsers();
    const [selectedWo, setSelectedWo] = useState<WorkOrderSync | null>(null);
    const [editingWo, setEditingWo] = useState<WorkOrderSync | null>(null);
    const [draggedWoId, setDraggedWoId] = useState<UniqueIdentifier | null>(null);
    const [isHidden, setIsHidden] = useState(false);
    const [activeView, setActiveView] = useState('Week');
    const [showSmartScheduleModal, setShowSmartScheduleModal] = useState(false);
    
    // Filter States
    const [showUnifiedFilters, setShowUnifiedFilters] = useState(false);
    
    // Tag Config
    const [tagConfig, setTagConfig] = useState<TagConfig[]>(() => {
        const saved = localStorage.getItem('cmms-scheduler-tag-config');
        if (saved) {
            try { return JSON.parse(saved); } catch (e) { /* ignore */ }
        }
        return [
            { id: 'status', label: 'Status', visible: true },
            { id: 'asset', label: 'Asset', visible: true },
            { id: 'location', label: 'Location', visible: true },
            { id: 'category', label: 'Category', visible: true },
        ];
    });
    const [showTagsModal, setShowTagsModal] = useState(false);
    const [showAlerts, setShowAlerts] = useState(false);
    const [showRisksModal, setShowRisksModal] = useState(false);
    const [showSettingsModal, setShowSettingsModal] = useState(false);
    const [showViewDropdown, setShowViewDropdown] = useState(false);

    // Saved Views
    const { data: savedViews = [], createView, deleteView } = useSavedViews('SCHEDULER');
    const [isSavedViewsOpen, setIsSavedViewsOpen] = useState(false);
    
    // Timeline & Capacity Config
    const [scheduleConfig, setScheduleConfig] = useState(() => {
        const saved = localStorage.getItem('cmms-scheduler-config');
        if (saved) {
            try { return JSON.parse(saved); } catch (e) { /* ignore */ }
        }
        return {
            visibleUnits: 8,
            timeGranularity: '1h',
            defaultDailyHours: 8,
            startTime: 8,
            endTime: 17,
            workDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
        };
    });

    const timelineStartHour = scheduleConfig.startTime;
    const timelineEndHour = scheduleConfig.endTime;
    const [roleFilter, setRoleFilter] = useState('');
    const [teamFilter, setTeamFilter] = useState('');
    const [locationFilter, setLocationFilter] = useState('');
    const [shiftFilter, setShiftFilter] = useState('');
    const [userFilter, setUserFilter] = useState('');
    const [includeDeactivated, setIncludeDeactivated] = useState(false);
    const [sortField, setSortField] = useState<'firstName' | 'lastName'>('firstName');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
    
    // UI Local state for filters before "Apply"
    const [localRole, setLocalRole] = useState('');
    const [localTeam, setLocalTeam] = useState('');
    const [localLocation, setLocalLocation] = useState('');

    // New Work Order Filter States for Scheduler
    const [woSortField, setWoSortField] = useState<string>('Priority');
    const [woPriorityFilter, setWoPriorityFilter] = useState<string>('');
    const [woAssigneeFilter, setWoAssigneeFilter] = useState<string>('');
    const [woCategoryFilter, setWoCategoryFilter] = useState<string>('');
    const [woAssetFilter, setWoAssetFilter] = useState<string>('');
    const [woLocationFilter, setWoLocationFilter] = useState<string>('');
    const [woStatusFilter, setWoStatusFilter] = useState<string>('');
    const [woDueDateFilter, setWoDueDateFilter] = useState<string>('');
    const [woTeamFilter, setWoTeamFilter] = useState<string>('');
    const [missingFieldsModalOpen, setMissingFieldsModalOpen] = useState(false);
    const [missingFieldsWo, setMissingFieldsWo] = useState<WorkOrderSync | null>(null);
    const [missingFieldsList, setMissingFieldsList] = useState<string[]>([]);
    const [pendingDropInfo, setPendingDropInfo] = useState<{woId: string, assigneeId: string, startDate: string, wo?: WorkOrderSync} | null>(null);
    const [quickConfirmDrop, setQuickConfirmDrop] = useState<{
        wo: WorkOrderSync;
        assigneeId: string;
        dateStr: string;
        timeStr: string;
        estimatedHours: string;
    } | null>(null);

    const categories = ['Damage', 'Electrical', 'Inspection', 'Meter Reading', 'None', 'Preventative', 'Project', 'Safety', 'Upgrade'];


    // ─── Helpers ────────────────────────────────────────────────────────────────

    /**
     * Converts the human-readable due-date dropdown value into ISO date range
     * params that the backend understands.
     */
    const dueDateToRange = (filter: string): { dueDateStart?: string; dueDateEnd?: string } => {
        const today = new Date();
        if (filter === 'Today') {
            return { dueDateStart: startOfDay(today).toISOString(), dueDateEnd: endOfDay(today).toISOString() };
        }
        if (filter === 'This Week') {
            return { dueDateStart: today.toISOString(), dueDateEnd: addDays(today, 7).toISOString() };
        }
        if (filter === 'This Month') {
            return { dueDateStart: startOfMonth(today).toISOString(), dueDateEnd: endOfMonth(today).toISOString() };
        }
        if (filter === 'Overdue') {
            return { dueDateEnd: startOfDay(today).toISOString() };
        }
        // 'Not Set' is handled client-side after fetch
        return {};
    };

    /**
     * Maps the UI sort label to the Prisma field name used by the backend.
     */
    const sortFieldToBackend = (field: string): { sortBy?: string; sortOrder?: string } => {
        if (field === 'Due Date')      return { sortBy: 'dueDate',        sortOrder: 'asc' };
        if (field === 'Duration')      return { sortBy: 'estimatedHours', sortOrder: 'desc' };
        if (field === 'Work Order Number') return { sortBy: 'workOrderNo',    sortOrder: 'desc' };
        // 'Priority' — backend alphabetic sort isn't ideal; let backend default and sort client-side
        return {};
    };

    // ─── Timeline date range (for scheduled WOs query) ──────────────────────────
    const timelineRange = useMemo(() => {
        if (activeView === 'Day') {
            return { startDateStart: startOfDay(currentDate).toISOString(), startDateEnd: endOfDay(currentDate).toISOString() };
        }
        if (activeView === 'Week') {
            return { startDateStart: startOfWeek(currentDate).toISOString(), startDateEnd: endOfWeek(currentDate).toISOString() };
        }
        // Month
        return { startDateStart: startOfMonth(currentDate).toISOString(), startDateEnd: endOfMonth(currentDate).toISOString() };
    }, [currentDate, activeView]);

    // ─── Query 1: Unscheduled WOs — all active filters sent to backend ───────────
    const dueDateRange = useMemo(() => dueDateToRange(woDueDateFilter), [woDueDateFilter]);
    const backendSort  = useMemo(() => sortFieldToBackend(woSortField), [woSortField]);

    const {
        updateAssignment,
        bulkUnassign,
        smartSchedule,
        refetchWorkOrders: refetchScheduledOnly,
    } = useWorkOrders({ enabled: false });

    const infiniteUnscheduled = useInfiniteWorkOrders({
        isScheduled:    'false',
        priority:       woPriorityFilter  || undefined,
        status:         woStatusFilter    || 'OPEN,IN_PROGRESS,ON_HOLD,PENDING_APPROVAL',
        assignedToId:   woAssigneeFilter  || undefined,
        category:       woCategoryFilter  || undefined,
        assetId:        woAssetFilter     || undefined,
        locationId:     woLocationFilter  || undefined,
        assignedTeamId: woTeamFilter      || undefined,
        ...dueDateRange,
        ...backendSort,
        limit: 50,
    });

    const rawUnscheduled = useMemo(() => infiniteUnscheduled.data?.pages?.flatMap(p => p?.items || []) || [], [infiniteUnscheduled.data]);
    const unscheduledLoading = infiniteUnscheduled.isLoading;

    // For 'Not Set' due-date filter (no dueDate field) — handled client-side
    // since the backend can't easily express "dueDate IS NULL" via the range params
    const unscheduledWOs = useMemo(() => {
        let items = [...(rawUnscheduled || [])];
        if (woDueDateFilter === 'Not Set') {
            items = items.filter(wo => !wo.dueDate);
        }
        if (woDueDateFilter === 'Overdue') {
            // additionally exclude already-completed ones
            items = items.filter(wo => wo.status !== 'COMPLETED' && wo.status !== 'Complete');
        }
        // Priority sort is done client-side since DB alphabetical sort isn't ideal
        if (woSortField === 'Priority') {
            const rank = (p?: string) => p === 'Critical' || p === 'CRITICAL' ? 4 : p === 'High' || p === 'HIGH' ? 3 : p === 'Medium' || p === 'MEDIUM' ? 2 : 1;
            items.sort((a, b) => rank(b.priority) - rank(a.priority));
        }
        return items;
    }, [rawUnscheduled, woDueDateFilter, woSortField]);

    const visibleUsers = useMemo(() => {
        const safeUsers = Array.isArray(users) ? users : (users as any)?.items || [];
        return safeUsers.filter((u: any) => {
            if (!includeDeactivated && (u.isActive === false || u.status === 'Inactive')) {
                return false;
            }
            const roleUpper = String(u.roleName || u.role?.name || '').toUpperCase();
            if (!roleFilter && roleUpper === 'REQUESTER') {
                return false;
            }
            const matchRole = !roleFilter || u.roleName?.includes(roleFilter);
            const matchLocation = !locationFilter || (u.assignedLocationIds && u.assignedLocationIds.includes(locationFilter));
            const matchTeam = !teamFilter || (u.teams && u.teams.some((t: any) => t.teamId === teamFilter));
            const matchShift = !shiftFilter || u.shift?.id === shiftFilter;
            const matchUser = !userFilter || (u.userOrgId || u.id) === userFilter;
            return matchRole && matchLocation && matchTeam && matchShift && matchUser;
        });
    }, [users, includeDeactivated, roleFilter, locationFilter, teamFilter, shiftFilter, userFilter]);

    const visibleUserIds = useMemo(() => (visibleUsers || []).map((u: any) => u.userOrgId || u.id), [visibleUsers]);

    // Only filter by assignedToId if an active user/role/location/team/shift filter was selected.
    // When no technician filters are set, omit assignedToId so we do not flood the URL query string with 100+ UUIDs (HTTP 414/431 DoS).
    const isTechFilterActive = Boolean(roleFilter || locationFilter || teamFilter || shiftFilter || userFilter);
    const assignedToIdParam = isTechFilterActive
        ? (visibleUserIds.length > 0 ? visibleUserIds.join(',') : 'NONE')
        : undefined;

    // ─── Query 2: Scheduled WOs — only those within the current view's date window ─
    const {
        workOrders: scheduledWOs,
        isLoading: scheduledLoading,
        refetchWorkOrders: refetchScheduled,
    } = useWorkOrders({
        isScheduled: 'true',
        ...timelineRange,
        assignedToId: assignedToIdParam,
        limit: 1000,
    });

    const refetchWorkOrders = () => {
        infiniteUnscheduled.refetch();
        refetchScheduledOnly();
    };

    const woLoading = unscheduledLoading || scheduledLoading;
    const workOrders = useMemo(() => [...(rawUnscheduled || []), ...(scheduledWOs || [])], [rawUnscheduled, scheduledWOs]);

    const [detailInitialTab, setDetailInitialTab] = useState('Overview');
    const [autoOpenLinkModal, setAutoOpenLinkModal] = useState(false);
    const [autoOpenEditModal, setAutoOpenEditModal] = useState(false);

    // Register global link opener for DraggableCard
    (window as any).openWoLinks = (wo: WorkOrderSync) => {
        setSelectedWo(wo);
        setDetailInitialTab('Links');
        setAutoOpenLinkModal(true);
    };

    const { data: locations } = useLocations();
    const { data: assets } = useAssets();
    const { data: teams } = useTeams();
    const { shifts } = useShifts();

    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: {
                distance: 8,
            },
        })
    );


    const startOfOfDayCached = (d: Date) => startOfDay(d);

    const timeSlots = useMemo(() => {
        if (activeView === 'Day') {
            const stepMinutes = scheduleConfig.timeGranularity === '15m' ? 15 : scheduleConfig.timeGranularity === '30m' ? 30 : 60;
            const totalHours = timelineEndHour - timelineStartHour + 1;
            const effectiveHours = totalHours > 0 ? totalHours : 10;
            const totalSlots = Math.floor((effectiveHours * 60) / stepMinutes);
            const base = addHours(startOfDay(currentDate), timelineStartHour);
            return Array.from({ length: totalSlots }, (_, i) => addMinutes(base, i * stepMinutes));
        }
        if (activeView === 'Week') {
            const start = addDays(currentDate, -currentDate.getDay()); // Sunday
            return Array.from({ length: 7 }, (_, i) => addDays(startOfOfDayCached(start), i));
        }
        // Month: simplified to 30 days or actual month days
        const start = startOfDay(new Date(currentDate.getFullYear(), currentDate.getMonth(), 1));
        const daysInMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate();
        return Array.from({ length: daysInMonth }, (_, i) => addDays(start, i));
    }, [currentDate, activeView, timelineStartHour, timelineEndHour]);

    const handleDragStart = (event: DragStartEvent) => {
        setDraggedWoId(event.active.id);
    };

    const handleDragEnd = (event: DragEndEvent) => {
        setDraggedWoId(null);
        if (!event.over) return;

        const wo = event.active.data.current?.wo as WorkOrderSync;
        const targetUserId = event.over.data.current?.userId;
        const targetTime = event.over.data.current?.time;

        if (wo && targetUserId && targetTime) {
            const safeTargetDate = targetTime instanceof Date ? targetTime : new Date(targetTime);
            if (isNaN(safeTargetDate.getTime())) return;

            // In Week/Month view, default to 09:00 instead of 00:00 midnight
            if (activeView !== 'Day') {
                safeTargetDate.setHours(9, 0, 0, 0);
            }
            const startDateIso = safeTargetDate.toISOString();

            // Guard: Enforce location/asset before scheduling
            const missing = [];
            if (!wo.locationId) missing.push('Location');
            if (!wo.assetId) missing.push('Asset');
            if (!wo.category) missing.push('Category');
            if (!wo.dueDate) missing.push('Due Date');

            if (missing.length > 0) {
                setMissingFieldsWo(wo);
                setMissingFieldsList(missing);
                setPendingDropInfo({
                    woId: wo.id,
                    assigneeId: targetUserId,
                    startDate: startDateIso,
                    wo,
                });
                setMissingFieldsModalOpen(true);
                return;
            }

            setQuickConfirmDrop({
                wo,
                assigneeId: targetUserId,
                dateStr: format(safeTargetDate, 'yyyy-MM-dd'),
                timeStr: format(safeTargetDate, 'HH:mm'),
                estimatedHours: String(wo.estimatedHours || 1),
            });
        }
    };

    const handlePrevDay = () => {
        if (activeView === 'Week') setCurrentDate(addWeeks(currentDate, -1));
        else if (activeView === 'Month') setCurrentDate(addMonths(currentDate, -1));
        else setCurrentDate(addDays(currentDate, -1));
    };
    const handleNextDay = () => {
        if (activeView === 'Week') setCurrentDate(addWeeks(currentDate, 1));
        else if (activeView === 'Month') setCurrentDate(addMonths(currentDate, 1));
        else setCurrentDate(addDays(currentDate, 1));
    };
    const handleToday = () => setCurrentDate(new Date());

    const handleSmartSchedule = () => {
        setShowSmartScheduleModal(true);
    };

    const handleRemoveFromSchedule = (id: string) => {
        updateAssignment.mutate({
            id,
            assigneeId: null,
            startDate: null
        });
    };

    const handleRemoveAllOverdue = (ids: string[]) => {
        bulkUnassign.mutate(ids, {
            onSuccess: () => {
                setShowRisksModal(false);
            }
        });
    };

    const hasActiveFilters = useMemo(() => {
        return !!(
            woPriorityFilter ||
            woAssigneeFilter ||
            woCategoryFilter ||
            woAssetFilter ||
            woLocationFilter ||
            woStatusFilter ||
            woDueDateFilter ||
            woTeamFilter ||
            woSortField !== 'Priority' ||
            locationFilter ||
            teamFilter ||
            roleFilter ||
            shiftFilter
        );
    }, [
        woPriorityFilter,
        woAssigneeFilter,
        woCategoryFilter,
        woAssetFilter,
        woLocationFilter,
        woStatusFilter,
        woDueDateFilter,
        woTeamFilter,
        woSortField,
        locationFilter,
        teamFilter,
        roleFilter,
        shiftFilter
    ]);

    const handleSaveCurrentView = (name: string) => {
        createView.mutate({
            name,
            entityType: 'SCHEDULER',
            config: {
                woSortField,
                woPriorityFilter,
                woAssigneeFilter,
                woCategoryFilter,
                woAssetFilter,
                woLocationFilter,
                woStatusFilter,
                woDueDateFilter,
                woTeamFilter
            }
        }, {
            onSuccess: () => {
                toast.success(`View "${name}" saved successfully!`);
            },
            onError: (err: any) => {
                toast.error(err.response?.data?.message || 'Failed to save view');
            }
        });
    };

    const handleApplySavedView = (config: any) => {
        if (config.woSortField) setWoSortField(config.woSortField);
        if (config.hasOwnProperty('woPriorityFilter')) setWoPriorityFilter(config.woPriorityFilter);
        if (config.hasOwnProperty('woAssigneeFilter')) setWoAssigneeFilter(config.woAssigneeFilter);
        if (config.hasOwnProperty('woCategoryFilter')) setWoCategoryFilter(config.woCategoryFilter);
        if (config.hasOwnProperty('woAssetFilter')) setWoAssetFilter(config.woAssetFilter);
        if (config.hasOwnProperty('woLocationFilter')) setWoLocationFilter(config.woLocationFilter);
        if (config.hasOwnProperty('woStatusFilter')) setWoStatusFilter(config.woStatusFilter);
        if (config.hasOwnProperty('woDueDateFilter')) setWoDueDateFilter(config.woDueDateFilter);
        if (config.hasOwnProperty('woTeamFilter')) setWoTeamFilter(config.woTeamFilter);
        toast.success('Saved view applied!');
    };

    const handleDeleteSavedView = (id: string) => {
        deleteView.mutate(id, {
            onSuccess: () => {
                toast.success('Saved view deleted.');
            }
        });
    };

    // Sync scheduler config & tag config from backend settings
    useQuery({
        queryKey: ['scheduler-backend-settings'],
        queryFn: async () => {
            const res = await api.get('/settings');
            const list = Array.isArray(res.data) ? res.data : [];
            const cfg = list.find((s: any) => s.key === 'scheduler.config')?.value;
            if (cfg) {
                try {
                    const parsed = JSON.parse(cfg);
                    setScheduleConfig(parsed);
                    localStorage.setItem('cmms-scheduler-config', cfg);
                } catch { /* ignore */ }
            }
            const tCfg = list.find((s: any) => s.key === 'scheduler.tagConfig')?.value;
            if (tCfg) {
                try {
                    const parsed = JSON.parse(tCfg);
                    if (Array.isArray(parsed)) {
                        setTagConfig(parsed);
                        localStorage.setItem('cmms-scheduler-tag-config', tCfg);
                    }
                } catch { /* ignore */ }
            }
            return list;
        },
        staleTime: 60000,
    });

    // Render App Shell instantly without blocking for data
    if (isMobile) {
        return (
            <>
                <MobileScheduler
                    currentDate={currentDate}
                    setCurrentDate={setCurrentDate}
                    users={visibleUsers || []}
                    workOrders={workOrders}
                    isLoading={woLoading}
                    updateAssignment={updateAssignment}
                    smartSchedule={smartSchedule}
                    refetchWorkOrders={refetchWorkOrders}
                    setSelectedWo={setSelectedWo}
                    setEditingWo={setEditingWo}
                />
                {selectedWo && (
                    <WorkOrderDetailModal
                        isOpen={!!selectedWo}
                        onClose={() => { setSelectedWo(null); setDetailInitialTab('Overview'); setAutoOpenLinkModal(false); setAutoOpenEditModal(false); }}
                        workOrder={selectedWo}
                        initialTab={detailInitialTab}
                        autoOpenLinkModal={autoOpenLinkModal}
                        autoOpenEditModal={autoOpenEditModal}
                    />
                )}
                {editingWo && (
                    <EditWorkOrderModal
                        isOpen={!!editingWo}
                        onClose={() => setEditingWo(null)}
                        workOrder={editingWo}
                    />
                )}
            </>
        );
    }

    return (
        <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
            <div className="flex flex-col h-full bg-background overflow-hidden w-full">
                {/* Header */}
                <SchedulerHeader 
                    onReload={() => {
                        refetchWorkOrders();
                        toast.success('Scheduler refreshed');
                    }}
                    onSmartSchedule={handleSmartSchedule}
                    isOptimizing={smartSchedule.isPending}
                    onOpenSavedViews={() => setIsSavedViewsOpen(true)}
                    onOpenFilters={() => setShowUnifiedFilters(true)}
                    hasActiveFilters={hasActiveFilters}
                />

                <div className="flex-1 overflow-y-auto custom-scrollbar p-3 sm:p-4 space-y-4">
                    {/* Unscheduled Section */}
                    <UnscheduledSection 
                        unscheduledWOs={unscheduledWOs}
                        woSortField={woSortField}
                        setWoSortField={setWoSortField}
                        woPriorityFilter={woPriorityFilter}
                        setWoPriorityFilter={setWoPriorityFilter}
                        woAssigneeFilter={woAssigneeFilter}
                        setWoAssigneeFilter={setWoAssigneeFilter}
                        fetchNextPage={() => infiniteUnscheduled.fetchNextPage()}
                        hasNextPage={!!infiniteUnscheduled.hasNextPage}
                        isFetchingNextPage={infiniteUnscheduled.isFetchingNextPage}
                        woCategoryFilter={woCategoryFilter}
                        setWoCategoryFilter={setWoCategoryFilter}
                        woAssetFilter={woAssetFilter}
                        setWoAssetFilter={setWoAssetFilter}
                        woLocationFilter={woLocationFilter}
                        setWoLocationFilter={setWoLocationFilter}
                        woStatusFilter={woStatusFilter}
                        setWoStatusFilter={setWoStatusFilter}
                        woDueDateFilter={woDueDateFilter}
                        setWoDueDateFilter={setWoDueDateFilter}
                        woTeamFilter={woTeamFilter}
                        setWoTeamFilter={setWoTeamFilter}
                        assets={assets || []}
                        categories={categories}
                        locations={locations || []}
                        teams={teams || []}
                        users={users || []}
                        tagConfig={tagConfig}
                        onOpenTagsModal={() => setShowTagsModal(true)}
                        isHidden={isHidden}
                        setIsHidden={setIsHidden}
                        onRefetch={() => {
                            refetchWorkOrders();
                            toast.success('Synchronizing tactical backlog...');
                        }}
                        onSelectWo={setSelectedWo}
                        onEditWo={setEditingWo}
                    />

                    {/* Team Schedule Section */}
                    <TeamScheduleSection 
                        currentDate={currentDate}
                        handlePrevDay={handlePrevDay}
                        handleNextDay={handleNextDay}
                        handleToday={handleToday}
                        scheduledWOs={scheduledWOs}
                        showAlerts={showAlerts}
                        setShowAlerts={setShowAlerts}
                        setSelectedWo={setSelectedWo}
                        setShowRisksModal={setShowRisksModal}
                        sortField={sortField}
                        setSortField={setSortField}
                        sortOrder={sortOrder}
                        setSortOrder={setSortOrder}
                        shiftFilter={shiftFilter}
                        setShiftFilter={setShiftFilter}
                        shifts={shifts}
                        localLocation={localLocation}
                        setLocalLocation={setLocalLocation}
                        localTeam={localTeam}
                        setLocalTeam={setLocalTeam}
                        localRole={localRole}
                        setLocalRole={setLocalRole}
                        locations={locations || []}
                        teams={teams || []}
                        setLocationFilter={setLocationFilter}
                        setTeamFilter={setTeamFilter}
                        setRoleFilter={setRoleFilter}
                        setShowSettingsModal={setShowSettingsModal}
                        activeView={activeView}
                        setActiveView={setActiveView}
                        showViewDropdown={showViewDropdown}
                        setShowViewDropdown={setShowViewDropdown}
                        timeSlots={timeSlots}
                        users={visibleUsers || []}
                        includeDeactivated={includeDeactivated}
                        roleFilter={roleFilter}
                        locationFilter={locationFilter}
                        teamFilter={teamFilter}
                        userFilter={userFilter}
                        setUserFilter={setUserFilter}
                        scheduleConfig={scheduleConfig}
                        setEditingWo={setEditingWo}
                        tagConfig={tagConfig}
                    />

                </div>

                {/* Detail Modal */}
                {selectedWo && (
                    <WorkOrderDetailModal 
                        isOpen={!!selectedWo} 
                        onClose={() => { setSelectedWo(null); setDetailInitialTab('Overview'); setAutoOpenLinkModal(false); setAutoOpenEditModal(false); }} 
                        workOrder={selectedWo!} 
                        initialTab={detailInitialTab}
                        autoOpenLinkModal={autoOpenLinkModal}
                        autoOpenEditModal={autoOpenEditModal}
                    />
                )}

                {/* Settings Modal */}
                <ScheduleSettingsModal
                    isOpen={showSettingsModal}
                    onClose={() => setShowSettingsModal(false)}
                    currentSettings={scheduleConfig}
                    onSave={(newSettings) => {
                        setScheduleConfig(newSettings);
                        const json = JSON.stringify(newSettings);
                        localStorage.setItem('cmms-scheduler-config', json);
                        api.post('/settings', { key: 'scheduler.config', value: json }).catch(() => {});
                        setShowSettingsModal(false);
                        toast.success('Operational configuration updated.');
                    }}
                />

                {/* Risks Modal */}
                <ScheduleRisksModal 
                    isOpen={showRisksModal} 
                    onClose={() => setShowRisksModal(false)} 
                    workOrders={workOrders || []}
                    onRemoveFromSchedule={handleRemoveFromSchedule}
                    onRemoveAll={handleRemoveAllOverdue}
                />

                {/* Edit Modal */}
                {editingWo && (
                    <EditWorkOrderModal 
                        isOpen={!!editingWo}
                        onClose={() => setEditingWo(null)}
                        workOrder={editingWo!}
                    />
                )}

                {/* Configure Tags Modal */}
                <ConfigureTagsModal 
                    isOpen={showTagsModal}
                    onClose={() => setShowTagsModal(false)}
                    tagConfig={tagConfig}
                    onSave={(newConfig) => {
                        setTagConfig(newConfig);
                        const json = JSON.stringify(newConfig);
                        localStorage.setItem('cmms-scheduler-tag-config', json);
                        api.post('/settings', { key: 'scheduler.tagConfig', value: json }).catch(() => {});
                        setShowTagsModal(false);
                    }}
                />

                {/* Saved Views Modal */}
                <SavedViewsModal 
                    isOpen={isSavedViewsOpen}
                    onClose={() => setIsSavedViewsOpen(false)}
                    savedViews={savedViews}
                    onApply={handleApplySavedView}
                    onDelete={handleDeleteSavedView}
                    onSaveCurrent={handleSaveCurrentView}
                    hasActiveFilters={hasActiveFilters}
                />

                <SchedulerFilterModal
                    isOpen={showUnifiedFilters}
                    onClose={() => setShowUnifiedFilters(false)}
                    filters={{
                        woLocationFilter,
                        woTeamFilter,
                        woAssigneeFilter,
                        woStatusFilter,
                        woPriorityFilter,
                        woCategoryFilter,
                        woAssetFilter,
                        woDueDateFilter,
                        locationFilter,
                        teamFilter,
                        roleFilter,
                        shiftFilter,
                        includeDeactivated
                    }}
                    onApply={(newFilters) => {
                        setWoLocationFilter(newFilters.woLocationFilter);
                        setWoTeamFilter(newFilters.woTeamFilter);
                        setWoAssigneeFilter(newFilters.woAssigneeFilter);
                        setWoStatusFilter(newFilters.woStatusFilter);
                        setWoPriorityFilter(newFilters.woPriorityFilter);
                        setWoCategoryFilter(newFilters.woCategoryFilter);
                        setWoAssetFilter(newFilters.woAssetFilter);
                        setWoDueDateFilter(newFilters.woDueDateFilter);
                        setLocationFilter(newFilters.locationFilter);
                        setTeamFilter(newFilters.teamFilter);
                        setRoleFilter(newFilters.roleFilter);
                        setShiftFilter(newFilters.shiftFilter);
                        setIncludeDeactivated(Boolean(newFilters.includeDeactivated));
                    }}
                    locations={locations || []}
                    teams={teams || []}
                    users={users || []}
                    categories={categories}
                    assets={assets || []}
                />

                {/* Missing Fields Modal */}
                {missingFieldsModalOpen && missingFieldsWo && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
                        <div className="bg-card w-full max-w-md rounded-[32px] p-8 shadow-2xl border border-border relative animate-in fade-in zoom-in duration-200">
                            <button 
                                onClick={() => setMissingFieldsModalOpen(false)}
                                className="absolute top-6 right-6 p-2 bg-muted/50 hover:bg-slate-200 text-slate-400 hover:text-slate-600 rounded-full transition-all"
                            >
                                <X className="w-5 h-5" />
                            </button>
                            <div className="w-16 h-16 rounded-2xl bg-orange-100 flex items-center justify-center mb-6">
                                <AlertTriangle className="w-8 h-8 text-orange-600" />
                            </div>
                            <h2 className="text-[24px] font-black italic uppercase tracking-tight text-slate-800 mb-2">Missing Fields</h2>
                            <p className="text-muted-foreground text-[15px] font-medium leading-relaxed mb-6">
                                This work order is missing the following recommended fields:
                            </p>
                            
                            <div className="space-y-3 mb-8">
                                {missingFieldsList.map(field => (
                                    <label key={field} className="flex items-center gap-3 p-3 rounded-xl border border-border hover:bg-muted/30 cursor-pointer transition-colors">
                                        <input type="checkbox" defaultChecked className="w-5 h-5 rounded border-gray-300 text-primary focus:ring-primary" />
                                        <span className="font-bold text-slate-700">{field}</span>
                                    </label>
                                ))}
                            </div>

                            <div className="flex flex-col gap-3 w-full">
                                <button
                                    onClick={() => {
                                        setMissingFieldsModalOpen(false);
                                        setAutoOpenEditModal(true);
                                        setSelectedWo(missingFieldsWo);
                                    }}
                                    className="w-full py-4 bg-primary hover:bg-blue-700 text-white rounded-2xl font-bold uppercase tracking-tight transition-all shadow-lg shadow-primary/20"
                                >
                                    Add Selected Fields
                                </button>
                                <button
                                    onClick={() => {
                                        setMissingFieldsModalOpen(false);
                                        if (pendingDropInfo) {
                                            const d = new Date(pendingDropInfo.startDate);
                                            setQuickConfirmDrop({
                                                wo: pendingDropInfo.wo || missingFieldsWo!,
                                                assigneeId: pendingDropInfo.assigneeId,
                                                dateStr: format(d, 'yyyy-MM-dd'),
                                                timeStr: format(d, 'HH:mm'),
                                                estimatedHours: String((pendingDropInfo.wo || missingFieldsWo)?.estimatedHours || 1),
                                            });
                                        }
                                    }}
                                    className="w-full py-4 bg-slate-100 hover:bg-slate-200 text-slate-500 rounded-2xl font-bold uppercase tracking-tight transition-all"
                                >
                                    Ignore & Schedule Anyway
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Smart Schedule Modal */}
                <SmartScheduleModal 
                    isOpen={showSmartScheduleModal}
                    onClose={() => setShowSmartScheduleModal(false)}
                    currentDate={currentDate}
                />

                {/* Quick Time-Confirm Modal on Drop */}
                {quickConfirmDrop && (() => {
                    const combinedStart = new Date(`${quickConfirmDrop.dateStr}T${quickConfirmDrop.timeStr}:00`);
                    const estHrs = Math.max(0.25, Number(quickConfirmDrop.estimatedHours) || 1);
                    const startMs = combinedStart.getTime();
                    const endMs = startMs + estHrs * 3600 * 1000;
                    const conflictingWos = !isNaN(startMs)
                        ? (scheduledWOs || []).filter((w: any) => {
                            if (w.id === quickConfirmDrop.wo.id) return false;
                            if (w.assignedToId !== quickConfirmDrop.assigneeId) return false;
                            if (!w.startDate) return false;
                            const wStart = new Date(w.startDate).getTime();
                            if (isNaN(wStart)) return false;
                            const wEnd = wStart + Math.max(0.25, Number(w.estimatedHours) || 1) * 3600 * 1000;
                            return startMs < wEnd && endMs > wStart;
                        })
                        : [];

                    return (
                    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
                        <form
                            onSubmit={async (e) => {
                                e.preventDefault();
                                if (isNaN(combinedStart.getTime())) {
                                    toast.error('Please enter a valid date and time');
                                    return;
                                }
                                updateAssignment.mutate({
                                    id: quickConfirmDrop.wo.id,
                                    assigneeId: quickConfirmDrop.assigneeId,
                                    startDate: combinedStart.toISOString(),
                                });
                                if (estHrs !== Number(quickConfirmDrop.wo.estimatedHours || 1)) {
                                    await api.patch(`/work-orders/${quickConfirmDrop.wo.id}`, {
                                        estimatedHours: estHrs,
                                    }).catch(() => {});
                                    refetchWorkOrders();
                                }
                                setQuickConfirmDrop(null);
                            }}
                            className="bg-card w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-border space-y-5"
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <h3 className="text-[16px] font-black text-foreground">Confirm Schedule Time</h3>
                                    <p className="text-[12px] text-muted-foreground truncate mt-0.5">
                                        {quickConfirmDrop.wo.title}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setQuickConfirmDrop(null)}
                                    className="p-1.5 rounded-full hover:bg-muted text-muted-foreground cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            {conflictingWos.length > 0 && (
                                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-[12px] flex items-start gap-2.5">
                                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                                    <div className="space-y-0.5">
                                        <p className="font-bold">Double-Booking Warning</p>
                                        <p className="text-[11px] text-amber-800">
                                            Technician already has {conflictingWos.length} overlapping job{conflictingWos.length > 1 ? 's' : ''}:{' '}
                                            {conflictingWos.map((cw: any) => `#${cw.workOrderNo || cw.woNumber || ''} ${cw.title} (${format(new Date(cw.startDate), 'h:mm a')})`).join(', ')}
                                        </p>
                                    </div>
                                </div>
                            )}

                            <div className="space-y-3">
                                <div>
                                    <label className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
                                        Date
                                    </label>
                                    <input
                                        type="date"
                                        required
                                        value={quickConfirmDrop.dateStr}
                                        onChange={(e) => setQuickConfirmDrop({ ...quickConfirmDrop, dateStr: e.target.value })}
                                        className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground outline-none focus:border-primary"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
                                            Start Time
                                        </label>
                                        <input
                                            type="time"
                                            required
                                            value={quickConfirmDrop.timeStr}
                                            onChange={(e) => setQuickConfirmDrop({ ...quickConfirmDrop, timeStr: e.target.value })}
                                            className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground outline-none focus:border-primary"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
                                            Duration (hrs)
                                        </label>
                                        <input
                                            type="number"
                                            step="0.25"
                                            min="0.25"
                                            required
                                            value={quickConfirmDrop.estimatedHours}
                                            onChange={(e) => setQuickConfirmDrop({ ...quickConfirmDrop, estimatedHours: e.target.value })}
                                            className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground outline-none focus:border-primary"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={() => setQuickConfirmDrop(null)}
                                    className="px-4 py-2 rounded-xl bg-muted text-muted-foreground text-[12px] font-bold hover:bg-muted/80 cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="px-5 py-2 rounded-xl bg-primary text-white text-[12px] font-bold hover:bg-primary/90 shadow-sm cursor-pointer"
                                >
                                    Confirm &amp; Schedule
                                </button>
                            </div>
                        </form>
                    </div>
                    );
                })()}

                {/* Drag Overlay for smooth UI */}
                <DragOverlay>
                    {draggedWoId ? (
                        <div className="bg-card border-2 border-primary/30 rounded-2xl p-5 shadow-2xl scale-105 opacity-90 w-64">
                            <div className="text-[14px] font-black text-slate-800">
                                {workOrders?.find((w: WorkOrderSync) => w.id === String(draggedWoId).replace(/^scheduled-/, ''))?.title || "Moving..."}
                            </div>
                        </div>
                    ) : null}
                </DragOverlay>
            </div>
        </DndContext>
    );
};
