import React, { useState, useMemo } from 'react';
import {
    Calendar,
    Clock,
    Wrench,
    AlertCircle,
    CheckCircle2,
    ArrowRight,
    Users,
    Share2,
    CalendarClock,
    ChevronLeft,
    ChevronRight,
    Filter,
    ShieldAlert,
    Check,
    FileSpreadsheet,
    Database,
    Zap,
    RotateCcw
} from 'lucide-react';
import {
    startOfWeek,
    endOfWeek,
    addWeeks,
    subWeeks,
    format,
    isSameWeek,
    isBefore,
    isPast,
    parseISO
} from 'date-fns';
import { cn } from '../lib/utils';
import { pmUpcomingBetween } from '../lib/pmRecurrence';
import { api } from '../lib/api';
import type { PMSchedule, Asset, User, WorkOrder } from '../types';
import { RescheduleJobCardModal } from './RescheduleJobCardModal';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';

interface PMRollingScheduleViewProps {
    schedules: PMSchedule[];
    assets: Asset[];
    users: User[];
    workOrders?: any[];
    onSelectSchedule?: (schedule: any) => void;
    onNavigateToCalendar?: () => void;
    onNavigateToMaster?: () => void;
}

export const PMRollingScheduleView: React.FC<PMRollingScheduleViewProps> = ({
    schedules = [],
    assets = [],
    users = [],
    workOrders = [],
    onSelectSchedule,
}) => {
    const queryClient = useQueryClient();

    // Current base execution date ("WE ARE HERE")
    const [baseDate, setBaseDate] = useState<Date>(() => new Date());
    // Horizon window length in weeks (Default 12 weeks to match Jan-Feb-Mar rolling schedule in sheet)
    const [weeksCount] = useState<number>(12);
    // Lookahead advance offset (Default 3 weeks to match orange circle in sheet)
    const [lookaheadWeeks, setLookaheadWeeks] = useState<number>(3);
    // Filters
    const [assetFilter, setAssetFilter] = useState<string>('ALL');

    // Modal states
    const [rescheduleTargetOrder, setRescheduleTargetOrder] = useState<any>(null);
    const [isRescheduleModalOpen, setIsRescheduleModalOpen] = useState(false);

    // Drag & Drop states
    const [draggedScheduleCell, setDraggedScheduleCell] = useState<{
        schedule: PMSchedule;
        fromWeekIndex: number;
        linkedWo?: any;
    } | null>(null);
    const [dragOverCell, setDragOverCell] = useState<{
        scheduleId: string;
        weekIndex: number;
    } | null>(null);
    const [movingScheduleId, setMovingScheduleId] = useState<string | null>(null);

    // -------------------------------------------------------------------------
    // Week Columns Generation (W1 to W12 across JAN, FEB, MAR)
    // -------------------------------------------------------------------------
    const currentWeekStart = useMemo(() => startOfWeek(baseDate, { weekStartsOn: 1 }), [baseDate]);
    const schedulingWeekStart = useMemo(() => addWeeks(currentWeekStart, lookaheadWeeks), [currentWeekStart, lookaheadWeeks]);

    const weekColumns = useMemo(() => {
        const weeks = [];
        for (let i = 0; i < weeksCount; i++) {
            const wStart = addWeeks(currentWeekStart, i);
            const wEnd = endOfWeek(wStart, { weekStartsOn: 1 });
            const isExecutionWeek = i === 0; // "WE ARE HERE" (W1)
            const isSchedulingWeek = i === lookaheadWeeks; // "SCHEDULING" (+3 Weeks)
            weeks.push({
                index: i + 1,
                label: `W${i + 1}`,
                month: format(wStart, 'MMM').toUpperCase(),
                dateRange: `${format(wStart, 'MMM d')} – ${format(wEnd, 'd')}`,
                startDate: wStart,
                endDate: wEnd,
                isExecutionWeek,
                isSchedulingWeek
            });
        }
        return weeks;
    }, [currentWeekStart, weeksCount, lookaheadWeeks]);

    // Group columns by Month for the top banner (JAN, FEB, MAR)
    const monthGroups = useMemo(() => {
        const groups: { month: string; span: number }[] = [];
        weekColumns.forEach(w => {
            const last = groups[groups.length - 1];
            if (last && last.month === w.month) {
                last.span += 1;
            } else {
                groups.push({ month: w.month, span: 1 });
            }
        });
        return groups;
    }, [weekColumns]);

    // -------------------------------------------------------------------------
    // Live Database Schedules with Recurrence Projection
    // -------------------------------------------------------------------------
    const activeLiveSchedules = useMemo(() => {
        return (schedules || []).filter(s => s.status === 'ACTIVE' || s.isActive);
    }, [schedules]);

    const liveAssetRows = useMemo(() => {
        const assetMap = new Map<string, { asset: Asset | null; items: PMSchedule[] }>();

        activeLiveSchedules.forEach(schedule => {
            const aId = schedule.assetId || 'unassigned-asset';
            const matchedAsset = assets.find(a => a.id === aId) || (schedule.asset as any) || null;
            if (assetFilter !== 'ALL' && aId !== assetFilter) return;

            const existing = assetMap.get(aId);
            if (existing) {
                existing.items.push(schedule);
            } else {
                assetMap.set(aId, {
                    asset: matchedAsset,
                    items: [schedule]
                });
            }
        });

        return Array.from(assetMap.values());
    }, [activeLiveSchedules, assets, assetFilter]);

    const getScheduleFrequencyInfo = (schedule: any) => {
        const fType = String(schedule.frequencyType || schedule.frequency || 'MONTHS').toUpperCase();
        const fVal = Math.max(1, Number(schedule.frequencyValue || 1));

        if (fType === 'DAYS' || fType === 'DAILY') {
            return { kind: 'DAILY' as const, label: fVal > 1 ? `Every ${fVal} Days` : 'Daily', intervalWeeks: 1 };
        }
        if (fType === 'WEEKS' || fType === 'WEEKLY') {
            if (fVal === 2) return { kind: 'BIWEEKLY' as const, label: 'Bi-Weekly', intervalWeeks: 2 };
            return { kind: 'WEEKLY' as const, label: fVal > 1 ? `Every ${fVal} Weeks` : 'Weekly', intervalWeeks: fVal };
        }
        if (fType === 'YEARS' || fType === 'YEARLY' || fType === 'ANNUAL') {
            return { kind: 'YEARLY' as const, label: fVal > 1 ? `Every ${fVal} Years` : 'Yearly', intervalWeeks: 52 };
        }
        if (fType === 'METER') {
            return { kind: 'METER' as const, label: 'Meter-Based', intervalWeeks: 0 };
        }
        if (fType === 'HYBRID') {
            return { kind: 'HYBRID' as const, label: 'Hybrid', intervalWeeks: 4 };
        }
        if (fVal === 3) return { kind: 'QUARTERLY' as const, label: 'Quarterly', intervalWeeks: 13 };
        if (fVal === 6) return { kind: 'HALFYEARLY' as const, label: 'Half-Yearly', intervalWeeks: 26 };
        if (fVal === 12) return { kind: 'YEARLY' as const, label: 'Yearly', intervalWeeks: 52 };
        return {
            kind: 'MONTHLY' as const,
            label: fVal > 1 ? `Every ${fVal} Months` : 'Monthly',
            intervalWeeks: fVal * 4,
        };
    };

    // Recurrence projection logic for live schedules across W1..W12
    const getLiveCellStatus = (schedule: PMSchedule, week: typeof weekColumns[0]) => {
        const due = schedule.nextDueDate ? new Date(schedule.nextDueDate) : null;
        const end = (schedule as any).endDate ? new Date((schedule as any).endDate) : null;

        // If schedule has an endDate and this week starts after endDate, do not project occurrences
        if (end && !isNaN(end.getTime()) && week.startDate > end) {
            return null;
        }
        
        // Check if schedule is overdue (Missed Red X)
        const isOverdue =
            due &&
            isBefore(due, currentWeekStart) &&
            schedule.status !== 'COMPLETED' &&
            (!end || due <= end);

        // Check if linked Work Order has reschedule reason
        const linkedWo = workOrders.find(
            w => w.pmScheduleId === schedule.id || w.id === (schedule as any).workOrderId
        );
        const isRescheduled = Boolean(
            (schedule as any).rescheduledFrom ||
            (linkedWo?.customFields?.dueDateChangeReason) ||
            (linkedWo?.dueDateChangeReason)
        );

        // If overdue, place the Red X in Week 1 (or current base week)
        if (isOverdue && week.index === 1) {
            return {
                type: 'missed' as const,
                label: 'X',
                subtitle: 'Missed',
                isMissed: true,
                schedule,
                linkedWo,
                due,
                note: `Overdue since ${format(due, 'MMM d')}! Click to reschedule & reissue job card.`
            };
        }

        // Real occurrences (same rule as the server) that fall in this week
        const weekOccurrences = pmUpcomingBetween(schedule, week.startDate, week.endDate);
        const shouldAppear = weekOccurrences.length > 0;

        if (!shouldAppear) return null;

        if (isRescheduled) {
            return {
                type: 'revised' as const,
                label: 'X',
                subtitle: 'Revised',
                isRescheduled: true,
                schedule,
                linkedWo,
                due: weekOccurrences[0] || due || week.startDate,
                note: 'Revised Job Card issued for rescheduled PM'
            };
        }

        return {
            type: 'scheduled' as const,
            label: 'X',
            subtitle: 'Sched',
            schedule,
            linkedWo,
            due: weekOccurrences[0] || due || week.startDate,
            note: `Scheduled for ${format(weekOccurrences[0] || week.startDate, 'MMM d')}`
        };
    };

    // -------------------------------------------------------------------------
    // Handle Reschedule & Bundling Modals
    // -------------------------------------------------------------------------
    const handleCellReschedule = (targetData: any) => {
        const schedule = targetData.schedule;
        const fallbackWo = targetData.linkedWo || {
            id: schedule?.id || 'live-pm-reschedule',
            isPMSchedule: true,
            pmScheduleId: schedule?.id,
            workOrderNo: targetData.jobCardNo || (schedule?.woTitle || schedule?.name ? `WO-${(schedule.woTitle || schedule.name).slice(0, 10).toUpperCase()}` : 'WO-PM-REVISED'),
            title: targetData.title || schedule?.woTitle || schedule?.name || 'Preventive Maintenance Task',
            dueDate: targetData.due || new Date(),
            asset: schedule?.asset || (schedule?.assetId ? assets.find(a => a.id === schedule.assetId) : null) || { name: 'General Fleet Equipment' }
        };
        setRescheduleTargetOrder(fallbackWo);
        setIsRescheduleModalOpen(true);
    };

    const handleDropOnWeek = async (schedule: PMSchedule, targetWeek: typeof weekColumns[0]) => {
        if (!draggedScheduleCell) return;
        const { schedule: draggedSched, fromWeekIndex, linkedWo } = draggedScheduleCell;
        setDragOverCell(null);
        setDraggedScheduleCell(null);

        if (draggedSched.id !== schedule.id || fromWeekIndex === targetWeek.index) {
            return;
        }

        const end = (schedule as any).endDate ? new Date((schedule as any).endDate) : null;
        if (end && !isNaN(end.getTime()) && targetWeek.startDate > end) {
            toast.error('Cannot move PM past its configured End Date.');
            return;
        }

        const targetDate = new Date(targetWeek.startDate);
        targetDate.setHours(9, 0, 0, 0);
        const reason = `Rescheduled via Rolling Lookahead Drag & Drop to ${targetWeek.label} (${targetWeek.dateRange})`;

        try {
            setMovingScheduleId(schedule.id);
            await api.patch(`/preventive-maintenance/${schedule.id}`, {
                nextDueDate: targetDate.toISOString(),
                dueDateChangeReason: reason,
            });

            if (linkedWo?.id && linkedWo.status === 'OPEN') {
                await api.patch(`/work-orders/${linkedWo.id}`, {
                    dueDate: targetDate.toISOString(),
                    dueDateChangeReason: reason,
                }).catch(() => {});
            }

            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['pm-schedules'] }),
                queryClient.invalidateQueries({ queryKey: ['work-orders'] }),
            ]);
            toast.success(`Moved "${schedule.woTitle || schedule.name}" to ${targetWeek.label} (${targetWeek.dateRange})`);
        } catch (err: any) {
            toast.error(err?.response?.data?.message || 'Failed to reschedule PM');
        } finally {
            setMovingScheduleId(null);
        }
    };

    return (
        <div className="flex-1 min-h-0 bg-transparent flex flex-col overflow-hidden">
            {/* ------------------------------------------------------------- */}
            {/* Header: Controls, Perspective Switcher & Scenario Toggle */}
            {/* ------------------------------------------------------------- */}
            <div className="py-2 px-3 sm:px-4 bg-card border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0 shadow-2xs">
                        <CalendarClock className="w-4 h-4" />
                    </div>
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        <h2 className="text-sm font-black text-foreground tracking-tight whitespace-nowrap">
                            Rolling Lookahead Schedule
                        </h2>
                        <span className="px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase bg-primary/10 text-primary border border-primary/20 shrink-0">
                            12W Matrix · 3W Horizon
                        </span>
                    </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {/* Asset Filter */}
                    <select
                        value={assetFilter}
                        onChange={(e) => setAssetFilter(e.target.value)}
                        className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-card text-foreground border border-border outline-none focus:border-primary cursor-pointer"
                        title="Filter Rolling Schedule by Machine / Asset"
                    >
                        <option value="ALL">All Equipment</option>
                        {assets.map((a: any) => (
                            <option key={a.id} value={a.id}>
                                {a.name}
                            </option>
                        ))}
                    </select>

                    {/* Live Database Status Indicator */}
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-black bg-primary/10 text-primary border border-primary/20 shadow-2xs">
                        <Database className="w-3.5 h-3.5" />
                        <span>Live Database PMs ({activeLiveSchedules.length})</span>
                    </div>

                    {/* Week Navigation */}
                    <div className="flex items-center gap-0.5 bg-muted/40 p-0.5 rounded-lg border border-border">
                        <button
                            type="button"
                            onClick={() => setBaseDate(prev => subWeeks(prev, 1))}
                            className="p-1 hover:bg-card rounded text-muted-foreground hover:text-foreground transition-all cursor-pointer"
                            title="Step Back 1 Week"
                        >
                            <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                            type="button"
                            onClick={() => setBaseDate(new Date())}
                            className="px-2 py-0.5 text-[10px] font-black text-foreground hover:bg-card rounded transition-all cursor-pointer"
                        >
                            Today
                        </button>
                        <button
                            type="button"
                            onClick={() => setBaseDate(prev => addWeeks(prev, 1))}
                            className="p-1 hover:bg-card rounded text-muted-foreground hover:text-foreground transition-all cursor-pointer"
                            title="Advance 1 Week"
                        >
                            <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                    </div>
                </div>
            </div>

            {/* ------------------------------------------------------------- */}
            {/* Horizon Status Bar: "WE ARE HERE" & "SCHEDULING" Indicators */}
            {/* ------------------------------------------------------------- */}
            <div className="px-3 sm:px-4 py-1.5 bg-muted/20 border-b border-border/80 flex items-center justify-between text-xs gap-3 shrink-0 overflow-x-auto no-scrollbar">
                <div className="flex items-center gap-4 sm:gap-6 shrink-0">
                    {/* Blue Circle: WE ARE HERE (Week 1 Active Execution) */}
                    <div className="flex items-center gap-1.5">
                        <div className="relative flex items-center justify-center">
                            <span className="w-2.5 h-2.5 rounded-full bg-blue-500 ring-2 ring-blue-500/30 animate-pulse shrink-0" />
                            <span className="absolute w-1 h-1 rounded-full bg-white" />
                        </div>
                        <span className="font-black text-foreground uppercase tracking-wider text-[10px]">
                            WE ARE HERE:
                        </span>
                        <span className="font-black text-blue-600 dark:text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded text-[10px] border border-blue-500/30">
                            W1 ({format(currentWeekStart, 'MMM d')} – {format(endOfWeek(currentWeekStart, { weekStartsOn: 1 }), 'MMM d')})
                        </span>
                        <span className="text-[10px] text-muted-foreground font-semibold hidden md:inline">(Live Execution)</span>
                    </div>

                    {/* Orange Circle: SCHEDULING (+3 Weeks Lookahead Staging) */}
                    <div className="flex items-center gap-1.5">
                        <div className="relative flex items-center justify-center">
                            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-amber-500/30 shrink-0" />
                            <span className="absolute w-1 h-1 rounded-full bg-white" />
                        </div>
                        <span className="font-black text-foreground uppercase tracking-wider text-[10px]">
                            SCHEDULING (+{lookaheadWeeks}W):
                        </span>
                        <span className="font-black text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded text-[10px] border border-amber-500/30">
                            W{1 + lookaheadWeeks} ({format(schedulingWeekStart, 'MMM d')} – {format(endOfWeek(schedulingWeekStart, { weekStartsOn: 1 }), 'MMM d')})
                        </span>
                        <span className="text-[10px] text-muted-foreground font-semibold hidden md:inline">(Advance Staging &amp; Spares)</span>
                    </div>
                </div>
            </div>

            {/* ------------------------------------------------------------- */}
            {/* Rolling Schedule Matrix (Matching Spreadsheet Layout) */}
            {/* ------------------------------------------------------------- */}
            <div className="flex-1 min-h-0 overflow-auto custom-scrollbar bg-card">
                <table className="w-full text-left text-xs border-collapse">
                    {/* Top Month Header Row (JAN, FEB, MAR) */}
                    <thead className="sticky top-0 z-30 bg-card shadow-xs">
                        <tr className="border-b border-border bg-card text-[10px] font-black uppercase text-foreground">
                            <th className="py-1 px-2.5 sticky left-0 z-40 bg-card border-r border-b border-border shadow-xs min-w-[260px]">
                                ROLLING PM SCHEDULE
                            </th>
                            {monthGroups.map((g, idx) => (
                                <th
                                    key={idx}
                                    colSpan={g.span}
                                    className="py-1 px-2 text-center border-r border-b border-border font-black tracking-widest bg-muted/60 text-primary text-[10px]"
                                >
                                    {g.month}
                                </th>
                            ))}
                        </tr>

                        {/* Weekly Columns (W1, W2, ..., W12) */}
                        <tr className="border-b border-border text-[9px] font-black uppercase text-muted-foreground bg-card">
                            <th className="py-1 px-2.5 sticky left-0 z-40 bg-card border-r border-b border-border shadow-xs">
                                Equipment &amp; PM Activities
                            </th>
                            {weekColumns.map(w => (
                                <th
                                    key={w.index}
                                    className={cn(
                                        "py-1 px-1 text-center min-w-[100px] border-r border-b border-border/60 transition-colors bg-card",
                                        w.isExecutionWeek && "bg-blue-500/15 text-blue-600 dark:text-blue-400 font-black ring-1 ring-inset ring-blue-500/30",
                                        w.isSchedulingWeek && "bg-amber-500/15 text-amber-600 dark:text-amber-400 font-black ring-1 ring-inset ring-amber-500/30"
                                    )}
                                >
                                    <div className="flex flex-col items-center gap-0">
                                        <div className="flex items-center gap-1">
                                            <span className="text-[11px] font-black">{w.label}</span>
                                            {w.isExecutionWeek && (
                                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 ring-2 ring-blue-500/30" title="WE ARE HERE (Active Execution Week)" />
                                            )}
                                            {w.isSchedulingWeek && (
                                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 ring-2 ring-amber-500/30" title="SCHEDULING (3-Week Advance Lookahead)" />
                                            )}
                                        </div>
                                        <span className="text-[8.5px] font-semibold text-muted-foreground lowercase">
                                            {w.dateRange}
                                        </span>
                                    </div>
                                </th>
                            ))}
                        </tr>
                    </thead>

                    {/* Matrix Rows: Assets & Activities (100% Live Database) */}
                    <tbody className="divide-y divide-border/40 font-medium">
                        {liveAssetRows.length === 0 ? (
                            <tr>
                                <td colSpan={weekColumns.length + 1} className="py-12 text-center text-muted-foreground italic">
                                    <div className="flex flex-col items-center justify-center gap-2">
                                        <Database className="w-8 h-8 text-muted-foreground/50" />
                                        <p className="text-xs font-bold text-foreground">No active PM schedules found in database.</p>
                                    </div>
                                </td>
                            </tr>
                        ) : (
                                liveAssetRows.map(({ asset, items }) => (
                                    <React.Fragment key={asset?.id || 'unassigned'}>
                                        <tr className="bg-muted/30 font-black text-xs text-foreground">
                                            <td
                                                colSpan={weekColumns.length + 1}
                                                className="py-1 px-2.5 sticky left-0 z-20 bg-muted/80 backdrop-blur-xs border-r border-border"
                                            >
                                                <div className="flex items-center justify-between">
                                                    <div className="flex items-center gap-2">
                                                        <Wrench className="w-3.5 h-3.5 text-primary shrink-0" />
                                                        <span className="font-black text-xs">{asset?.name || 'General Equipment Fleet'}</span>
                                                        {asset?.assetNumber && (
                                                            <span className="text-[9px] font-mono text-muted-foreground bg-card px-1.5 py-0.2 rounded border border-border">
                                                                {asset.assetNumber}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <span className="text-[10px] font-bold text-muted-foreground">
                                                        {items.length} Active Protocols
                                                    </span>
                                                </div>
                                            </td>
                                        </tr>

                                        {items.map((schedule, actIdx) => (
                                            <tr key={schedule.id} className="hover:bg-muted/15 transition-colors group">
                                                <td className="py-1 px-2.5 sticky left-0 z-20 bg-card group-hover:bg-muted/30 transition-colors border-r border-border">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <div className="min-w-0">
                                                            <span className="text-xs font-bold text-foreground block truncate">
                                                                {schedule.woTitle || schedule.name}
                                                            </span>
                                                            <span className="text-[9px] text-muted-foreground uppercase">
                                                                {getScheduleFrequencyInfo(schedule).label} · {schedule.durationHours ? `${Number(schedule.durationHours).toFixed(1)}h` : (schedule.estTime || '1h')}
                                                            </span>
                                                        </div>
                                                        <span className="text-[9px] font-mono text-muted-foreground shrink-0">
                                                            #{actIdx + 1}
                                                        </span>
                                                    </div>
                                                </td>

                                                {weekColumns.map(week => {
                                                    const cell = getLiveCellStatus(schedule, week);
                                                    const isValidDropRow = draggedScheduleCell?.schedule.id === schedule.id && draggedScheduleCell?.fromWeekIndex !== week.index;
                                                    const isHoveredDrop = dragOverCell?.scheduleId === schedule.id && dragOverCell?.weekIndex === week.index;

                                                    return (
                                                        <td
                                                            key={week.index}
                                                            onDragOver={(e) => {
                                                                if (!isValidDropRow) return;
                                                                e.preventDefault();
                                                                e.dataTransfer.dropEffect = 'move';
                                                                if (!isHoveredDrop) {
                                                                    setDragOverCell({ scheduleId: schedule.id, weekIndex: week.index });
                                                                }
                                                            }}
                                                            onDragLeave={() => {
                                                                if (isHoveredDrop) setDragOverCell(null);
                                                            }}
                                                            onDrop={(e) => {
                                                                if (!isValidDropRow) return;
                                                                e.preventDefault();
                                                                handleDropOnWeek(schedule, week);
                                                            }}
                                                            className={cn(
                                                                "py-1 px-1 text-center border-r border-border/40 relative align-middle transition-colors",
                                                                week.isExecutionWeek && "bg-blue-500/5",
                                                                week.isSchedulingWeek && "bg-amber-500/5",
                                                                isValidDropRow && "bg-primary/5",
                                                                isHoveredDrop && "bg-primary/20 ring-2 ring-inset ring-primary"
                                                            )}
                                                        >
                                                            {cell ? (
                                                                <div className={cn("flex flex-col items-center justify-center", movingScheduleId === schedule.id && "opacity-50 pointer-events-none")}>
                                                                    {cell.isMissed ? (
                                                                        <div
                                                                            draggable={true}
                                                                            onDragStart={(e) => {
                                                                                e.dataTransfer.effectAllowed = 'move';
                                                                                e.dataTransfer.setData('text/plain', schedule.id);
                                                                                setDraggedScheduleCell({ schedule, fromWeekIndex: week.index, linkedWo: cell.linkedWo });
                                                                            }}
                                                                            onDragEnd={() => {
                                                                                setDraggedScheduleCell(null);
                                                                                setDragOverCell(null);
                                                                            }}
                                                                            onClick={() => handleCellReschedule(cell)}
                                                                            className="w-full py-0.5 px-1 rounded-md bg-rose-500/20 border border-rose-500/50 text-rose-600 dark:text-rose-400 font-black flex items-center justify-center gap-1 cursor-grab active:cursor-grabbing hover:bg-rose-500/30 transition-all shadow-xs"
                                                                            title={`${cell.note} (Or drag onto another week)`}
                                                                        >
                                                                            <span className="text-xs font-black">❌</span>
                                                                            <span className="text-[9px] uppercase font-black">Missed</span>
                                                                        </div>
                                                                    ) : cell.isRescheduled ? (
                                                                        <div
                                                                            draggable={true}
                                                                            onDragStart={(e) => {
                                                                                e.dataTransfer.effectAllowed = 'move';
                                                                                e.dataTransfer.setData('text/plain', schedule.id);
                                                                                setDraggedScheduleCell({ schedule, fromWeekIndex: week.index, linkedWo: cell.linkedWo });
                                                                            }}
                                                                            onDragEnd={() => {
                                                                                setDraggedScheduleCell(null);
                                                                                setDragOverCell(null);
                                                                            }}
                                                                            onClick={() => onSelectSchedule && onSelectSchedule(schedule)}
                                                                            className="w-full py-0.5 px-1 rounded-md bg-amber-500/20 border border-amber-500/50 text-amber-700 dark:text-amber-300 font-black flex items-center justify-center gap-1 cursor-grab active:cursor-grabbing hover:bg-amber-500/30 transition-all shadow-xs"
                                                                            title={`${cell.note} (Drag to another week to reschedule)`}
                                                                        >
                                                                            <ArrowRight className="w-3 h-3 text-amber-500 shrink-0" />
                                                                            <span className="text-xs font-black">X</span>
                                                                            <span className="text-[9px] uppercase font-black">Revised</span>
                                                                        </div>
                                                                    ) : (
                                                                        <div
                                                                            draggable={true}
                                                                            onDragStart={(e) => {
                                                                                e.dataTransfer.effectAllowed = 'move';
                                                                                e.dataTransfer.setData('text/plain', schedule.id);
                                                                                setDraggedScheduleCell({ schedule, fromWeekIndex: week.index, linkedWo: cell.linkedWo });
                                                                            }}
                                                                            onDragEnd={() => {
                                                                                setDraggedScheduleCell(null);
                                                                                setDragOverCell(null);
                                                                            }}
                                                                            onClick={() => onSelectSchedule && onSelectSchedule(schedule)}
                                                                            className="w-full py-0.5 px-1 rounded-md bg-emerald-500/15 border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 font-black flex items-center justify-center gap-1 cursor-grab active:cursor-grabbing hover:bg-emerald-500/25 transition-all shadow-xs"
                                                                            title={`${cell.note} (Drag to another week to reschedule)`}
                                                                        >
                                                                            <span className="text-xs font-black">X</span>
                                                                            <span className="text-[9px] uppercase font-bold">Sched</span>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            ) : (
                                                                <span className={cn("text-[10px] font-mono", isHoveredDrop ? "text-primary font-black" : "text-muted-foreground/30")}>
                                                                    {isHoveredDrop ? 'Drop' : '—'}
                                                                </span>
                                                            )}
                                                        </td>
                                                    );
                                                })}
                                            </tr>
                                        ))}
                                    </React.Fragment>
                                ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* ------------------------------------------------------------- */}
            {/* Bottom Footer: Opportunity Bundling & SMRP Compliance Summary */}
            {/* ------------------------------------------------------------- */}
            <div className="py-1.5 px-3 bg-card border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs shrink-0">
                <div className="flex items-center gap-3 sm:gap-4 flex-wrap text-[11px]">
                    <div className="flex items-center gap-1.5 text-muted-foreground font-semibold">
                        <span className="w-3 h-3 rounded bg-emerald-500/20 border border-emerald-500/50 text-emerald-600 flex items-center justify-center text-[9px] font-black">X</span>
                        <span>Green X = Scheduled Checkpoint</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-muted-foreground font-semibold">
                        <span className="w-3 h-3 rounded bg-rose-500/20 border border-rose-500/50 text-rose-600 flex items-center justify-center text-[9px] font-black">❌</span>
                        <span>Red X = Missed PM (Click to Reschedule)</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-muted-foreground font-semibold">
                        <span className="w-3 h-3 rounded bg-amber-500/20 border border-amber-500/50 text-amber-600 flex items-center justify-center text-[9px] font-black">➜</span>
                        <span>Revised X = Revised Schedule</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-primary font-semibold">
                        <span>Drag &amp; Drop any pill onto another week to reschedule</span>
                    </div>
                </div>
            </div>

            {/* ------------------------------------------------------------- */}
            {/* Modal: Reschedule */}
            {/* ------------------------------------------------------------- */}
            {rescheduleTargetOrder && (
                <RescheduleJobCardModal
                    isOpen={isRescheduleModalOpen}
                    onClose={() => {
                        setIsRescheduleModalOpen(false);
                        setRescheduleTargetOrder(null);
                    }}
                    workOrder={rescheduleTargetOrder}
                    onSuccess={() => {
                        queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
                        queryClient.invalidateQueries({ queryKey: ['work-orders'] });
                        toast.success('PM successfully rescheduled to new target week with revised job card.');
                    }}
                />
            )}
        </div>
    );
};
