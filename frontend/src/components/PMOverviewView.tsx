import React, { useState, useMemo } from 'react';
import { 
    Calendar as CalendarIcon, 
    CheckCircle2, 
    AlertTriangle, 
    Zap, 
    ChevronLeft, 
    ChevronRight,
    User,
    ArrowUpRight,
    ExternalLink
} from 'lucide-react';
import {
    format,
    isPast,
    isToday,
    isWithinInterval,
    startOfDay,
    endOfDay,
    startOfWeek,
    endOfWeek,
    startOfMonth,
    endOfMonth,
    startOfQuarter,
    endOfQuarter,
    startOfYear,
    endOfYear,
    differenceInCalendarDays
} from 'date-fns';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { EXACT_FREQUENCY_COLORS, getTechColor } from './PMCalendarView';
import { pmCadenceCountBetween, pmFrequencyCode } from '../lib/pmRecurrence';
import { extractAssetDeferralGroups } from '../utils/pmDeferralUtils';

type OverviewPeriod = 'day' | 'week' | 'month' | 'quarter' | 'year';

// Capacity parameters based on 24 working days / month (1/day, 6/week, 72/quarter, 288/year)
const WORKING_DAYS_BY_PERIOD: Record<OverviewPeriod, number> = {
    day: 1,
    week: 6,
    month: 24,
    quarter: 72,
    year: 288,
};
const SHIFT_HOURS_PER_DAY = 8.0;

const isWOCompleted = (w: any): boolean => {
    const st = String(w?.status || '').trim().toUpperCase();
    return st === 'COMPLETED' || st === 'COMPLETE' || st === 'CLOSED';
};

const isWOClosedOrSkipped = (w: any): boolean => {
    const st = String(w?.status || '').trim().toUpperCase();
    return isWOCompleted(w) || st === 'CANCELLED' || st === 'CANCELED' || st === 'SKIPPED';
};

const getScheduleDuration = (s: any): number => {
    if (s?.durationHours !== undefined && s?.durationHours !== null && !isNaN(Number(s.durationHours))) {
        return Math.max(0, Number(s.durationHours));
    }
    return 0.5;
};

/** Roles whose people carry out maintenance work (same list as the server's workload). */
const doesMaintenanceWork = (u: any): boolean =>
    ['TECHNICIAN', 'LIMITED TECHNICIAN', 'MAINTENANCE LEADS'].includes(
        String(u?.roleName || u?.role?.name || u?.role || '').trim().toUpperCase().replace(/_/g, ' ')
    );

const getScheduleOccurrencesInPeriod = (
    s: any,
    period: OverviewPeriod,
    periodStart: Date,
    periodEnd: Date
): number => {
    if (s?.isPaused || s?.status === 'PAUSED' || s?.status === 'INACTIVE') return 0;
    void period;
    return pmCadenceCountBetween(s, periodStart, periodEnd);
};

interface PMOverviewViewProps {
    schedules: any[];
    users: any[];
    assets: any[];
    locations: any[];
    workOrders?: any[];
    currentMonth?: Date;
    onNavigateToCalendar?: (targetDate?: Date, scheduleId?: string) => void;
    onNavigateToMaster?: () => void;
    onSelectSchedule?: (schedule: any) => void;
}

export const PMOverviewView: React.FC<PMOverviewViewProps> = ({
    schedules,
    users,
    assets,
    locations,
    workOrders = [],
    currentMonth = new Date(),
    onNavigateToCalendar,
    onNavigateToMaster,
    onSelectSchedule
}) => {
    const queryClient = useQueryClient();
    const [period, setPeriod] = useState<OverviewPeriod>('month');
    const [displayDate, setDisplayDate] = useState<Date>(currentMonth);
    const [resumingAssetId, setResumingAssetId] = useState<string | null>(null);
    const [techPage, setTechPage] = useState(1);
    const [techPageSize, setTechPageSize] = useState(10);

    const { deferredAssets, resumedAssets } = useMemo(
        () => extractAssetDeferralGroups(assets, schedules),
        [assets, schedules]
    );

    const handleResumeAssetPMs = async (assetId: string, assetName: string) => {
        setResumingAssetId(assetId);
        try {
            const { data } = await api.post(`/preventive-maintenance/asset/${assetId}/resume`, {
                resetDueDateFromToday: true,
            });
            queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
            queryClient.invalidateQueries({ queryKey: ['assets'] });
            toast.success(`Resumed ${data?.resumedCount || ''} PM schedule(s) for "${assetName}"!`);
        } catch (err: any) {
            toast.error(err?.response?.data?.message || 'Failed to resume PM schedules');
        } finally {
            setResumingAssetId(null);
        }
    };

    const { periodStart, periodEnd, periodMaxHours } = useMemo(() => {
        const start =
            period === 'day'
                ? startOfDay(displayDate)
                : period === 'week'
                    ? startOfWeek(displayDate, { weekStartsOn: 1 })
                    : period === 'quarter'
                        ? startOfQuarter(displayDate)
                        : period === 'year'
                            ? startOfYear(displayDate)
                            : startOfMonth(displayDate);
        const end =
            period === 'day'
                ? endOfDay(displayDate)
                : period === 'week'
                    ? endOfWeek(displayDate, { weekStartsOn: 1 })
                    : period === 'quarter'
                        ? endOfQuarter(displayDate)
                        : period === 'year'
                            ? endOfYear(displayDate)
                            : endOfMonth(displayDate);
        return {
            periodStart: start,
            periodEnd: end,
            periodMaxHours: WORKING_DAYS_BY_PERIOD[period] * SHIFT_HOURS_PER_DAY,
        };
    }, [period, displayDate]);

    // Only PM-related work orders (exclude reactive/breakdown/request WOs)
    const pmWorkOrders = useMemo(() => {
        const scheduleIds = new Set((schedules || []).map((s: any) => s.id).filter(Boolean));
        return (workOrders || []).filter(
            (w: any) =>
                Boolean(w.pmScheduleId) ||
                Boolean(w.isRepeating) ||
                Boolean(w.pmSchedule?.id && scheduleIds.has(w.pmSchedule.id))
        );
    }, [workOrders, schedules]);

    const periodPMWorkOrders = useMemo(() => {
        return pmWorkOrders.filter((w: any) => {
            const rawDate = w.dueDate || w.scheduledStartDate || w.createdAt;
            if (!rawDate) return true;
            const d = new Date(rawDate);
            return isWithinInterval(d, { start: periodStart, end: periodEnd });
        });
    }, [pmWorkOrders, periodStart, periodEnd]);

    // Dynamically calculate KPIs and stats from real backend PM schedules and PM Work Orders
    const stats = useMemo(() => {
        const activeSchedules = (schedules || []).filter(
            (s: any) => !s.isPaused && s.status !== 'PAUSED' && s.status !== 'INACTIVE'
        );
        const total = activeSchedules.length;
        const hasPMWorkOrders = pmWorkOrders.length > 0;
        const scopedWOs = hasPMWorkOrders ? periodPMWorkOrders : [];

        const totalWOs = hasPMWorkOrders ? scopedWOs.length : total;
        const completedWOs = hasPMWorkOrders
            ? scopedWOs.filter(isWOCompleted).length
            : activeSchedules.filter((s: any) => s.status === 'COMPLETED').length;

        const overdueWOs = hasPMWorkOrders
            ? pmWorkOrders.filter((w: any) => {
                if (!w.dueDate || isWOClosedOrSkipped(w)) return false;
                const d = new Date(w.dueDate);
                return isPast(d) && !isToday(d);
            }).length
            : activeSchedules.filter((s: any) => {
                if (s.status === 'COMPLETED') return false;
                if (s.status === 'OVERDUE') return true;
                if (s.nextDueDate && isPast(new Date(s.nextDueDate)) && !isToday(new Date(s.nextDueDate))) return true;
                return false;
            }).length;

        const unassigned = hasPMWorkOrders
            ? scopedWOs.filter((w: any) => !w.assignedToId && !w.assignedTeamId).length
            : activeSchedules.filter((s: any) => !s.assignedToId && !s.assignedTeamId).length;

        const assignedTechIds = new Set(
            activeSchedules.map((s: any) => s.assignedToId).filter(Boolean)
        );
        // Technicians = people in maintenance roles, plus anyone who already has PMs assigned.
        const assignableUsers = (users || []).filter(doesMaintenanceWork);
        const assignableUserIds = new Set([
            ...assignableUsers.map((u: any) => u.userOrgId || u.id).filter(Boolean),
            ...assignedTechIds,
        ]);
        const totalTechnicians = assignableUserIds.size;

        const plannedHours = activeSchedules.reduce((acc: number, s: any) => {
            const occurrences = getScheduleOccurrencesInPeriod(s, period, periodStart, periodEnd);
            return acc + getScheduleDuration(s) * occurrences;
        }, 0);
        const completionRate = totalWOs > 0 ? Math.round((completedWOs / totalWOs) * 100) : 0;

        return {
            workOrders: totalWOs,
            pmTasks: total,
            completionRate,
            completedWorkOrders: completedWOs,
            overdueCount: overdueWOs,
            unassignedCount: unassigned,
            techniciansAssigned: assignedTechIds.size,
            totalTechnicians,
            plannedWorkHours: Number(plannedHours.toFixed(1)),
            bundlingSavedHours: Number((total * 0.15).toFixed(1))
        };
    }, [schedules, users, pmWorkOrders, periodPMWorkOrders, period, periodStart, periodEnd]);

    // Dynamically calculate technicians workload and task distribution from backend
    const techniciansData = useMemo(() => {
        const userList = (users && users.length > 0) ? users : [];
        const hasPMWorkOrders = pmWorkOrders.length > 0;
        const activeSchedules = (schedules || []).filter(
            (s: any) => !s.isPaused && s.status !== 'PAUSED' && s.status !== 'INACTIVE'
        );

        const matchedScheduleIds = new Set<string>();
        const matchedScopedWOIds = new Set<string>();
        const matchedAllWOIds = new Set<string>();

        const techList: any[] = userList.map((u: any) => {
            const userOrgId = u.userOrgId || u.id;
            const name = u.name || `${u.firstName || ''} ${u.lastName || ''}`.trim() || 'Technician';
            const initials = name.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase() || 'T';

            const userSchedules = activeSchedules.filter((s: any) => {
                const match =
                    s.assignedToId === userOrgId ||
                    s.assignedToId === u.id ||
                    s.assignedTo?.id === userOrgId ||
                    s.assignedTo?.userId === u.id ||
                    s.assignedTo?.user?.name === name ||
                    s.assignedTo?.name === name;
                if (match && s.id) matchedScheduleIds.add(s.id);
                return match;
            });

            const userScopedWOs = periodPMWorkOrders.filter((wo: any) => {
                const match =
                    wo.assignedToId === userOrgId ||
                    wo.assignedToId === u.id ||
                    wo.assignedToId === u.userId ||
                    wo.assignedTo?.id === userOrgId ||
                    wo.assignedTo?.userId === u.id ||
                    wo.assignedTo?.user?.name === name ||
                    wo.assignedTo?.name === name;
                if (match && wo.id) matchedScopedWOIds.add(wo.id);
                return match;
            });

            const userAllPMWOs = pmWorkOrders.filter((wo: any) => {
                const match =
                    wo.assignedToId === userOrgId ||
                    wo.assignedToId === u.id ||
                    wo.assignedToId === u.userId ||
                    wo.assignedTo?.id === userOrgId ||
                    wo.assignedTo?.userId === u.id ||
                    wo.assignedTo?.user?.name === name ||
                    wo.assignedTo?.name === name;
                if (match && wo.id) matchedAllWOIds.add(wo.id);
                return match;
            });

            const frequencies = { D: 0, W: 0, M: 0, Q: 0, H: 0, Y: 0 };
            let totalHours = 0;

            userSchedules.forEach((s: any) => {
                const code = pmFrequencyCode(s);
                if (code) frequencies[code] += 1;

                const occurrences = getScheduleOccurrencesInPeriod(s, period, periodStart, periodEnd);
                totalHours += getScheduleDuration(s) * occurrences;
            });

            // Calculate done and overdue accurately from PM work orders (with mapped status support)
            const done = hasPMWorkOrders
                ? userScopedWOs.filter(isWOCompleted).length
                : userSchedules.filter((s: any) => s.status === 'COMPLETED').length;
            const overdueWOs = userAllPMWOs.filter((w: any) => {
                if (!w.dueDate || isWOClosedOrSkipped(w)) return false;
                const d = new Date(w.dueDate);
                return isPast(d) && !isToday(d);
            }).length;
            const overduePMs = userSchedules.filter((s: any) =>
                s.status !== 'COMPLETED' &&
                (s.status === 'OVERDUE' || (s.nextDueDate && isPast(new Date(s.nextDueDate)) && !isToday(new Date(s.nextDueDate))))
            ).length;
            const overdue = hasPMWorkOrders ? overdueWOs : overduePMs;

            const role = u.roleName || u.role?.name || u.jobTitle;
            const dept = u.department;
            const specialties = role && dept ? `${role} · ${dept}` : (role || dept || 'Maintenance');

            // Requesters, department managers etc. only appear when work is assigned to them.
            const keep = doesMaintenanceWork(u) || userSchedules.length > 0 || userAllPMWOs.length > 0 || userScopedWOs.length > 0;

            return {
                keep,
                id: userOrgId,
                name,
                initials,
                color: getTechColor(initials, name),
                specialties,
                frequencies,
                pmTasks: userSchedules.length,
                workOrders: hasPMWorkOrders ? userScopedWOs.length : userSchedules.length,
                done,
                overdue,
                hours: Number(totalHours.toFixed(1)),
                utilization: Math.round((totalHours / periodMaxHours) * 100),
                maxHours: periodMaxHours
            };
        });

        for (let i = techList.length - 1; i >= 0; i--) {
            if (!techList[i].keep) techList.splice(i, 1);
        }

        const unassignedSchedules = activeSchedules.filter((s: any) => !s.id || !matchedScheduleIds.has(s.id));
        const unassignedScopedWOs = periodPMWorkOrders.filter((w: any) => !w.id || !matchedScopedWOIds.has(w.id));
        const unassignedOverdue = hasPMWorkOrders
            ? pmWorkOrders.filter((w: any) => (!w.id || !matchedAllWOIds.has(w.id)) && w.dueDate && !isWOClosedOrSkipped(w) && isPast(new Date(w.dueDate)) && !isToday(new Date(w.dueDate))).length
            : unassignedSchedules.filter((s: any) => s.status !== 'COMPLETED' && (s.status === 'OVERDUE' || (s.nextDueDate && isPast(new Date(s.nextDueDate)) && !isToday(new Date(s.nextDueDate))))).length;

        if (unassignedSchedules.length > 0 || unassignedScopedWOs.length > 0 || unassignedOverdue > 0) {
            let uHours = 0;
            const uFreq = { D: 0, W: 0, M: 0, Q: 0, H: 0, Y: 0 };
            unassignedSchedules.forEach((s: any) => {
                const occurrences = getScheduleOccurrencesInPeriod(s, period, periodStart, periodEnd);
                uHours += getScheduleDuration(s) * occurrences;
                const code = pmFrequencyCode(s);
                if (code) uFreq[code] += 1;
            });
            techList.push({
                id: 'unassigned',
                name: 'Unassigned',
                initials: '—',
                color: '#94a3b8',
                specialties: 'Job cards with no technician allocated',
                frequencies: uFreq,
                pmTasks: unassignedSchedules.length,
                workOrders: hasPMWorkOrders ? unassignedScopedWOs.length : unassignedSchedules.length,
                done: hasPMWorkOrders ? unassignedScopedWOs.filter(isWOCompleted).length : 0,
                overdue: unassignedOverdue,
                hours: Number(uHours.toFixed(1)),
                utilization: 0,
                maxHours: periodMaxHours
            });
        }

        return techList;
    }, [users, schedules, pmWorkOrders, periodPMWorkOrders, period, periodStart, periodEnd, periodMaxHours]);

    // Frequency distribution dynamically aggregated from schedules
    const frequencyDistribution = useMemo(() => {
        let dTasks = 0, dHours = 0;
        let wTasks = 0, wHours = 0;
        let mTasks = 0, mHours = 0;
        let qTasks = 0, qHours = 0;
        let hTasks = 0, hHours = 0;
        let yTasks = 0, yHours = 0;

        const activeSchedules = (schedules || []).filter(
            (s: any) => !s.isPaused && s.status !== 'PAUSED' && s.status !== 'INACTIVE'
        );
        activeSchedules.forEach((s: any) => {
            const code = pmFrequencyCode(s);
            const hrs = getScheduleDuration(s) * getScheduleOccurrencesInPeriod(s, period, periodStart, periodEnd);

            if (code === 'D') { dTasks++; dHours += hrs; }
            else if (code === 'W') { wTasks++; wHours += hrs; }
            else if (code === 'M') { mTasks++; mHours += hrs; }
            else if (code === 'Q') { qTasks++; qHours += hrs; }
            else if (code === 'H') { hTasks++; hHours += hrs; }
            else if (code === 'Y') { yTasks++; yHours += hrs; }
        });

        const totalTasks = Math.max(1, activeSchedules.length);

        return [
            { name: 'Daily', code: 'D', tasks: dTasks, hours: Number(dHours.toFixed(1)), color: EXACT_FREQUENCY_COLORS.Daily.hex, percent: Math.round((dTasks / totalTasks) * 100) },
            { name: 'Weekly', code: 'W', tasks: wTasks, hours: Number(wHours.toFixed(1)), color: EXACT_FREQUENCY_COLORS.Weekly.hex, percent: Math.round((wTasks / totalTasks) * 100) },
            { name: 'Monthly', code: 'M', tasks: mTasks, hours: Number(mHours.toFixed(1)), color: EXACT_FREQUENCY_COLORS.Monthly.hex, percent: Math.round((mTasks / totalTasks) * 100) },
            { name: 'Quarterly', code: 'Q', tasks: qTasks, hours: Number(qHours.toFixed(1)), color: EXACT_FREQUENCY_COLORS.Quarterly.hex, percent: Math.round((qTasks / totalTasks) * 100) },
            { name: 'Half-yearly', code: 'H', tasks: hTasks, hours: Number(hHours.toFixed(1)), color: EXACT_FREQUENCY_COLORS['Half-yearly'].hex, percent: Math.round((hTasks / totalTasks) * 100) },
            { name: 'Yearly', code: 'Y', tasks: yTasks, hours: Number(yHours.toFixed(1)), color: EXACT_FREQUENCY_COLORS.Yearly.hex, percent: Math.round((yTasks / totalTasks) * 100) }
        ];
    }, [schedules, period, periodStart, periodEnd]);

    // Real overdue alerts from active schedules
    const overdueAlerts = useMemo(() => {
        const alerts: any[] = [];
        (schedules || []).forEach((s: any) => {
            if (s.isPaused || s.status === 'PAUSED' || s.status === 'INACTIVE' || s.status === 'COMPLETED') return;
            const dueDate = s.nextDueDate ? new Date(s.nextDueDate) : null;
            const isDueOver = s.status === 'OVERDUE' || (dueDate && isPast(dueDate) && !isToday(dueDate));
            if (isDueOver) {
                const freqCode = pmFrequencyCode(s) || 'M';
                const overdueDays = dueDate ? Math.max(1, differenceInCalendarDays(new Date(), dueDate)) : 1;
                alerts.push({
                    id: s.id,
                    assetCode: s.asset?.barCode || s.asset?.model || 'AST',
                    frequency: freqCode,
                    overdueDays,
                    dateStr: dueDate ? format(dueDate, 'EEE, d MMM') : 'Overdue',
                    targetDate: dueDate || new Date()
                });
            }
        });
        return alerts;
    }, [schedules]);

    // Live bundling, auto-merge, and capacity alerts
    const { bundledVisitsCount, mergedTasksCount } = useMemo(() => {
        const visitCounts = new Map<string, number>();
        let merged = 0;

        (schedules || []).forEach((s: any) => {
            if (s.isPaused || s.status === 'PAUSED' || s.status === 'INACTIVE') return;
            if (s.mergedIntoId || s.isMerged || (Array.isArray(s.mergedScheduleIds) && s.mergedScheduleIds.length > 0)) {
                merged += 1;
            }
            if (s.assetId && s.nextDueDate) {
                const dayKey = `${s.assetId}:${format(new Date(s.nextDueDate), 'yyyy-MM-dd')}`;
                visitCounts.set(dayKey, (visitCounts.get(dayKey) || 0) + 1);
            }
        });

        let bundled = 0;
        visitCounts.forEach((count) => {
            if (count >= 2) bundled += 1;
        });

        return { bundledVisitsCount: bundled, mergedTasksCount: merged };
    }, [schedules]);

    const overCapacityTechs = useMemo(
        () => techniciansData.filter((t) => t.id !== 'unassigned' && t.utilization > 100),
        [techniciansData]
    );

    return (
        <div className="flex-1 overflow-y-auto custom-scrollbar px-3 py-2 sm:px-3.5 sm:py-2 space-y-2 bg-background">
            {/* Top Control Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1.5 border-b border-border/40">
                <div className="flex items-center gap-2">
                    <h2 className="text-base sm:text-lg font-semibold text-foreground tracking-tight">Overview</h2>
                    <span className="text-xs sm:text-sm font-semibold text-muted-foreground">
                        {period === 'day'
                            ? format(displayDate, 'EEE, d MMM yyyy')
                            : period === 'year'
                                ? format(displayDate, 'yyyy')
                                : format(displayDate, 'MMMM yyyy')}
                    </span>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto">
                    {/* Period Switcher (Day / Week / Month / Quarter / Year) */}
                    <div className="flex items-center bg-muted/60 p-0.5 rounded-xl border border-border">
                        {(['day', 'week', 'month', 'quarter', 'year'] as const).map((p) => (
                            <button
                                key={p}
                                type="button"
                                onClick={() => setPeriod(p)}
                                className={cn(
                                    "px-2.5 py-0.5 rounded-lg text-xs font-bold capitalize transition-all cursor-pointer",
                                    period === p 
                                        ? "bg-card text-foreground shadow-xs font-semibold" 
                                        : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                {p}
                            </button>
                        ))}
                    </div>

                    {/* Date Picker Button */}
                    <button
                        type="button"
                        onClick={() => setDisplayDate(new Date())}
                        className="p-1 border border-border rounded-lg text-muted-foreground hover:text-foreground hover:bg-card transition-all cursor-pointer shadow-2xs"
                        title="Jump to current date"
                    >
                        <CalendarIcon className="w-3.5 h-3.5" />
                    </button>

                    {/* Today Button */}
                    <button
                        type="button"
                        onClick={() => setDisplayDate(new Date())}
                        className="px-2.5 py-1 border border-border rounded-lg text-xs font-semibold hover:bg-card transition-all cursor-pointer shadow-2xs text-foreground"
                    >
                        Today
                    </button>
                </div>
            </div>

            {/* Machine Back Active & Deferred Machines Banners */}
            {(resumedAssets.length > 0 || deferredAssets.length > 0) && (
                <div className="space-y-1.5">
                    {resumedAssets.map((item) => (
                        <div
                            key={`resumed-${item.assetId}`}
                            className="p-3.5 rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
                        >
                            <div className="flex items-start sm:items-center gap-3 min-w-0">
                                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-4 ring-emerald-500/20 shrink-0 mt-1 sm:mt-0" />
                                <div className="min-w-0">
                                    <div className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                                        Machine Back Active: {item.assetName} ({item.assetCode})
                                    </div>
                                    <div className="text-xs text-emerald-800/80 dark:text-emerald-300/80 font-medium">
                                        {item.durationDetail} · {item.pausedScheduleCount} paused PM schedule(s) ready to resume.
                                    </div>
                                </div>
                            </div>
                            <button
                                type="button"
                                disabled={resumingAssetId === item.assetId}
                                onClick={() => handleResumeAssetPMs(item.assetId, item.assetName)}
                                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all cursor-pointer shrink-0 shadow-xs disabled:opacity-50"
                            >
                                {resumingAssetId === item.assetId ? 'Resuming...' : 'Resume PMs from Today'}
                            </button>
                        </div>
                    ))}

                    {deferredAssets.length > 0 && (
                        <div className="px-2.5 py-1 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 flex flex-wrap items-center gap-1.5">
                            <span className="text-[10.5px] font-semibold text-amber-800 dark:text-amber-300 mr-0.5">
                                Deferred Machines ({deferredAssets.length}):
                            </span>
                            {deferredAssets.map((item) => (
                                <span
                                    key={`def-${item.assetId}`}
                                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-card border border-amber-300/80 dark:border-amber-800 text-[11px] font-semibold text-foreground shadow-2xs"
                                    title={item.reason ? `Reason: ${item.reason}` : item.durationDetail}
                                >
                                    <span className="font-bold">{item.assetName}</span>
                                    <span className="px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-800 dark:text-amber-200 text-[11px] font-semibold">
                                        {item.badgeLabel}
                                    </span>
                                    <span className="text-[11px] text-muted-foreground">
                                        · {item.durationDetail}
                                    </span>
                                </span>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* 1. Top KPI Summary Cards Row */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
                {/* 1. Job Cards */}
                <div className="px-3 py-2 rounded-xl border border-border bg-card shadow-2xs flex flex-col justify-between">
                    <div className="text-lg sm:text-xl font-semibold text-foreground tracking-tight leading-tight">
                        {stats.workOrders}
                    </div>
                    <div className="text-[11px] font-semibold text-muted-foreground mt-0.5">
                        Job cards ({stats.pmTasks} PM tasks)
                    </div>
                </div>

                {/* 2. Completed */}
                <div className="px-3 py-2 rounded-xl border border-border bg-card shadow-2xs flex flex-col justify-between">
                    <div className="text-lg sm:text-xl font-semibold text-emerald-600 dark:text-emerald-400 tracking-tight leading-tight">
                        {stats.completionRate}%
                    </div>
                    <div className="text-[11px] font-semibold text-muted-foreground mt-0.5">
                        Completed ({stats.completedWorkOrders}/{stats.workOrders})
                    </div>
                </div>

                {/* 3. Overdue */}
                <div className="px-3 py-2 rounded-xl border border-border bg-card shadow-2xs flex flex-col justify-between">
                    <div className="text-lg sm:text-xl font-semibold text-rose-600 dark:text-rose-400 tracking-tight leading-tight">
                        {stats.overdueCount}
                    </div>
                    <div className="text-[11px] font-semibold text-muted-foreground mt-0.5">
                        Overdue
                    </div>
                </div>

                {/* 4. Unassigned */}
                <div className="px-3 py-2 rounded-xl border border-border bg-card shadow-2xs flex flex-col justify-between">
                    <div className="text-lg sm:text-xl font-semibold text-foreground tracking-tight leading-tight">
                        {stats.unassignedCount}
                    </div>
                    <div className="text-[11px] font-semibold text-muted-foreground mt-0.5">
                        Unassigned
                    </div>
                </div>

                {/* 5. Technicians assigned */}
                <div className="px-3 py-2 rounded-xl border border-border bg-card shadow-2xs flex flex-col justify-between">
                    <div className="text-lg sm:text-xl font-semibold text-foreground tracking-tight leading-tight">
                        {stats.techniciansAssigned} <span className="text-sm text-muted-foreground font-semibold">/ {stats.totalTechnicians}</span>
                    </div>
                    <div className="text-[11px] font-semibold text-muted-foreground mt-0.5">
                        Technicians assigned
                    </div>
                </div>

                {/* 6. Planned Work & Bundling */}
                <div className="px-3 py-2 rounded-xl border border-border bg-card shadow-2xs flex flex-col justify-between">
                    <div className="text-lg sm:text-xl font-semibold text-foreground tracking-tight leading-tight">
                        {stats.plannedWorkHours}h
                    </div>
                    <div className="text-[11px] font-semibold text-muted-foreground mt-0.5 truncate" title={`Planned work · across ${stats.pmTasks} schedules`}>
                        Planned work · {stats.pmTasks} schedules
                    </div>
                </div>
            </div>

            {/* 2. Middle Section: Technician Workload Table */}
            <div className="rounded-xl border border-border bg-card shadow-2xs overflow-hidden">
                <div className="px-3.5 py-2 border-b border-border/80 flex items-center justify-between">
                    <div>
                        <h3 className="text-sm sm:text-base font-semibold text-foreground inline">Technician workload</h3>
                        <span className="text-xs text-muted-foreground font-normal ml-2">
                            how many PM tasks each technician received, by frequency
                        </span>
                    </div>
                </div>

                <div className="overflow-x-auto custom-scrollbar">
                    <table className="w-full text-left border-collapse min-w-[900px]">
                        <thead>
                            <tr className="border-b border-border/60 bg-muted/20 text-[11.5px] font-semibold text-muted-foreground">
                                <th className="py-3 px-4 sm:px-6 w-60">TECHNICIAN</th>
                                <th className="py-3 px-2 text-center w-10">
                                    <span className="inline-flex w-4 h-4 rounded-[4px] bg-[#507fe6] text-white items-center justify-center text-[11px] font-semibold">D</span>
                                </th>
                                <th className="py-3 px-2 text-center w-10">
                                    <span className="inline-flex w-4 h-4 rounded-[4px] bg-[#539b5c] text-white items-center justify-center text-[11px] font-semibold">W</span>
                                </th>
                                <th className="py-3 px-2 text-center w-10">
                                    <span className="inline-flex w-4 h-4 rounded-[4px] bg-[#dd903a] text-white items-center justify-center text-[11px] font-semibold">M</span>
                                </th>
                                <th className="py-3 px-2 text-center w-10">
                                    <span className="inline-flex w-4 h-4 rounded-[4px] bg-[#8460ee] text-white items-center justify-center text-[11px] font-semibold">Q</span>
                                </th>
                                <th className="py-3 px-2 text-center w-10">
                                    <span className="inline-flex w-4 h-4 rounded-[4px] bg-[#54a1a2] text-white items-center justify-center text-[11px] font-semibold">H</span>
                                </th>
                                <th className="py-3 px-2 text-center w-10">
                                    <span className="inline-flex w-4 h-4 rounded-[4px] bg-[#ce5352] text-white items-center justify-center text-[11px] font-semibold">Y</span>
                                </th>
                                <th className="py-3 px-3 text-center">PM TASKS</th>
                                <th className="py-3 px-3 text-center">JOB CARDS</th>
                                <th className="py-3 px-3 text-center">DONE</th>
                                <th className="py-3 px-3 text-center text-rose-500">OVERDUE</th>
                                <th className="py-3 px-3 text-right">HOURS ({period.toUpperCase()})</th>
                                <th className="py-3 px-4 sm:px-6 text-left w-44">UTILISATION</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/40 text-xs">
                            {techniciansData
                                .slice(
                                    (Math.min(techPage, Math.max(1, Math.ceil(techniciansData.length / techPageSize))) - 1) * techPageSize,
                                    Math.min(techPage, Math.max(1, Math.ceil(techniciansData.length / techPageSize))) * techPageSize
                                )
                                .map((tech) => (
                                <tr key={tech.id} className="hover:bg-muted/15 transition-colors group">
                                    {/* Technician Info */}
                                    <td className="py-3 px-4 sm:px-6">
                                        <div className="flex items-center gap-3">
                                            {tech.id === 'unassigned' ? (
                                                <div className="w-6 h-6 rounded-full border-2 border-dashed border-muted-foreground/40 text-muted-foreground flex items-center justify-center text-[11px] shrink-0">
                                                    <User className="w-3.5 h-3.5" />
                                                </div>
                                            ) : (
                                                <div 
                                                    className="w-6 h-6 rounded-full text-white font-semibold text-[11px] flex items-center justify-center shrink-0 shadow-2xs"
                                                    style={{ backgroundColor: tech.color }}
                                                >
                                                    {tech.initials}
                                                </div>
                                            )}
                                            <div className="min-w-0">
                                                <div className="font-semibold text-foreground truncate">{tech.name}</div>
                                                <div className="text-xs text-muted-foreground truncate">{tech.specialties}</div>
                                            </div>
                                        </div>
                                    </td>

                                    {/* Frequency Count Pills (D, W, M, Q, H, Y) */}
                                    <td className="py-3 px-2 text-center">
                                        {tech.frequencies.D > 0 ? (
                                            <span className="inline-flex w-5 h-5 rounded-[5px] bg-[#507fe6] text-white items-center justify-center text-[11px] font-semibold shadow-2xs">
                                                {tech.frequencies.D}
                                            </span>
                                        ) : (
                                            <span className="text-slate-400 dark:text-slate-600 font-medium">0</span>
                                        )}
                                    </td>
                                    <td className="py-3 px-2 text-center">
                                        {tech.frequencies.W > 0 ? (
                                            <span className="inline-flex w-5 h-5 rounded-[5px] bg-[#539b5c] text-white items-center justify-center text-[11px] font-semibold shadow-2xs">
                                                {tech.frequencies.W}
                                            </span>
                                        ) : (
                                            <span className="text-slate-400 dark:text-slate-600 font-medium">0</span>
                                        )}
                                    </td>
                                    <td className="py-3 px-2 text-center">
                                        {tech.frequencies.M > 0 ? (
                                            <span className="inline-flex w-5 h-5 rounded-[5px] bg-[#dd903a] text-white items-center justify-center text-[11px] font-semibold shadow-2xs">
                                                {tech.frequencies.M}
                                            </span>
                                        ) : (
                                            <span className="text-slate-400 dark:text-slate-600 font-medium">0</span>
                                        )}
                                    </td>
                                    <td className="py-3 px-2 text-center">
                                        {tech.frequencies.Q > 0 ? (
                                            <span className="inline-flex w-5 h-5 rounded-[5px] bg-[#8460ee] text-white items-center justify-center text-[11px] font-semibold shadow-2xs">
                                                {tech.frequencies.Q}
                                            </span>
                                        ) : (
                                            <span className="text-slate-400 dark:text-slate-600 font-medium">0</span>
                                        )}
                                    </td>
                                    <td className="py-3 px-2 text-center">
                                        {tech.frequencies.H > 0 ? (
                                            <span className="inline-flex w-5 h-5 rounded-[5px] bg-[#54a1a2] text-white items-center justify-center text-[11px] font-semibold shadow-2xs">
                                                {tech.frequencies.H}
                                            </span>
                                        ) : (
                                            <span className="text-slate-400 dark:text-slate-600 font-medium">0</span>
                                        )}
                                    </td>
                                    <td className="py-3 px-2 text-center">
                                        {tech.frequencies.Y > 0 ? (
                                            <span className="inline-flex w-5 h-5 rounded-[5px] bg-[#ce5352] text-white items-center justify-center text-[11px] font-semibold shadow-2xs">
                                                {tech.frequencies.Y}
                                            </span>
                                        ) : (
                                            <span className="text-slate-400 dark:text-slate-600 font-medium">0</span>
                                        )}
                                    </td>

                                    {/* Summary Numbers */}
                                    <td className="py-3 px-3 text-center font-semibold text-foreground">{tech.pmTasks}</td>
                                    <td className="py-3 px-3 text-center font-semibold text-foreground/90">{tech.workOrders}</td>
                                    <td className="py-3 px-3 text-center font-semibold text-foreground/90">{tech.done}</td>
                                    <td className="py-3 px-3 text-center font-semibold text-rose-600 dark:text-rose-400">
                                        {tech.overdue > 0 ? tech.overdue : <span className="text-slate-400 dark:text-slate-600 font-normal">0</span>}
                                    </td>
                                    <td className="py-3 px-3 text-right font-bold text-foreground">{tech.hours.toFixed(1)}h</td>

                                    {/* Utilisation Bar */}
                                    <td className="py-3 px-4 sm:px-6">
                                        {tech.id === 'unassigned' ? (
                                            <span className="text-muted-foreground">—</span>
                                        ) : (
                                            <div className="space-y-1">
                                                <div className="text-xs font-medium text-muted-foreground">
                                                    {tech.utilization}% of {tech.maxHours.toFixed(1)}h
                                                </div>
                                                <div className="w-full max-w-[130px] h-1.5 bg-muted rounded-full overflow-hidden">
                                                    <div 
                                                        className={cn(
                                                            "h-full rounded-full transition-all duration-300",
                                                            tech.utilization > 100 ? "bg-rose-500" : tech.utilization > 80 ? "bg-amber-500" : "bg-emerald-500"
                                                        )}
                                                        style={{ width: `${Math.min(100, tech.utilization)}%` }}
                                                    />
                                                </div>
                                            </div>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {techniciansData.length > 5 && (() => {
                    const totalRows = techniciansData.length;
                    const totalPages = Math.max(1, Math.ceil(totalRows / techPageSize));
                    const currentPage = Math.min(techPage, totalPages);
                    const startIdx = (currentPage - 1) * techPageSize + 1;
                    const endIdx = Math.min(totalRows, currentPage * techPageSize);

                    // Build compact page number list (up to 5 visible buttons with ellipsis)
                    const pageNumbers: (number | 'ellipsis')[] = [];
                    if (totalPages <= 5) {
                        for (let p = 1; p <= totalPages; p++) pageNumbers.push(p);
                    } else {
                        pageNumbers.push(1);
                        if (currentPage > 3) pageNumbers.push('ellipsis');
                        const startP = Math.max(2, currentPage - 1);
                        const endP = Math.min(totalPages - 1, currentPage + 1);
                        for (let p = startP; p <= endP; p++) pageNumbers.push(p);
                        if (currentPage < totalPages - 2) pageNumbers.push('ellipsis');
                        pageNumbers.push(totalPages);
                    }

                    return (
                        <div className="px-4 py-2.5 border-t border-border/60 bg-muted/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                            <div className="flex items-center gap-3 text-muted-foreground">
                                <span>
                                    Showing <span className="font-bold text-foreground">{startIdx}–{endIdx}</span> of{' '}
                                    <span className="font-bold text-foreground">{totalRows}</span>
                                </span>
                                <label className="inline-flex items-center gap-1.5">
                                    <span>Rows:</span>
                                    <select
                                        value={techPageSize}
                                        onChange={(e) => {
                                            setTechPageSize(Number(e.target.value));
                                            setTechPage(1);
                                        }}
                                        aria-label="Technicians per page"
                                        className="h-7 px-2 rounded-md border border-border bg-card text-xs font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer"
                                    >
                                        {[5, 10, 20, 50].map((size) => (
                                            <option key={size} value={size}>{size}</option>
                                        ))}
                                    </select>
                                </label>
                            </div>

                            {totalPages > 1 && (
                                <div className="flex items-center gap-1">
                                    <button
                                        type="button"
                                        onClick={() => setTechPage(Math.max(1, currentPage - 1))}
                                        disabled={currentPage <= 1}
                                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-border bg-card text-xs font-semibold text-foreground hover:bg-muted/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                    >
                                        <ChevronLeft className="w-3.5 h-3.5" />
                                        <span>Prev</span>
                                    </button>
                                    {pageNumbers.map((p, idx) =>
                                        p === 'ellipsis' ? (
                                            <span key={`el-${idx}`} className="px-1.5 text-muted-foreground select-none">…</span>
                                        ) : (
                                            <button
                                                key={p}
                                                type="button"
                                                onClick={() => setTechPage(p)}
                                                className={cn(
                                                    "min-w-[28px] h-7 px-2 rounded-md text-xs font-bold transition-colors cursor-pointer",
                                                    p === currentPage
                                                        ? "bg-primary text-white shadow-2xs"
                                                        : "border border-border bg-card text-foreground hover:bg-muted/60"
                                                )}
                                            >
                                                {p}
                                            </button>
                                        )
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setTechPage(Math.min(totalPages, currentPage + 1))}
                                        disabled={currentPage >= totalPages}
                                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-border bg-card text-xs font-semibold text-foreground hover:bg-muted/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                    >
                                        <span>Next</span>
                                        <ChevronRight className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            )}
                        </div>
                    );
                })()}
            </div>

            {/* 3. Bottom Row: By Frequency & Alerts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
                {/* 3A. By Frequency Distribution */}
                <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-2xs flex flex-col justify-between space-y-4">
                    <div>
                        <h3 className="text-sm sm:text-base font-semibold text-foreground">By frequency</h3>
                        <div className="mt-4 space-y-3.5">
                            {frequencyDistribution.map((item) => (
                                <div key={item.name} className="flex items-center gap-3">
                                    <span className="w-20 text-xs font-bold text-foreground shrink-0">{item.name}</span>
                                    <div className="flex-1 h-3 bg-muted/40 rounded-full overflow-hidden">
                                        <div 
                                            className="h-full rounded-full transition-all duration-300"
                                            style={{ 
                                                width: `${item.percent}%`,
                                                backgroundColor: item.color 
                                            }}
                                        />
                                    </div>
                                    <span className="w-28 text-right text-xs font-semibold text-muted-foreground shrink-0">
                                        {item.tasks} tasks · {item.hours.toFixed(1)}h
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* 3B. Live Operational Alerts */}
                <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-2xs flex flex-col justify-between space-y-4">
                    <div>
                        <h3 className="text-sm sm:text-base font-semibold text-foreground">Alerts</h3>
                        
                        <div className="mt-4 space-y-2.5">
                            {/* Capacity Check Item */}
                            {overCapacityTechs.length === 0 ? (
                                <div className="flex items-center gap-2.5 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                    <CheckCircle2 className="w-4 h-4 shrink-0 stroke-[2.5]" />
                                    <span>No technician is over capacity in this period.</span>
                                </div>
                            ) : (
                                <div className="flex items-center gap-2.5 py-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                                    <AlertTriangle className="w-4 h-4 shrink-0 stroke-[2.5]" />
                                    <span>
                                        {overCapacityTechs.length} technician(s) over capacity in this period ({overCapacityTechs.map((t) => t.name).join(', ')}).
                                    </span>
                                </div>
                            )}

                            {/* Overdue Items List */}
                            {overdueAlerts.map((alert) => (
                                <div 
                                    key={alert.id}
                                    className="flex items-center justify-between gap-3 py-1.5 px-3 rounded-xl bg-muted/20 hover:bg-muted/40 transition-colors border border-border/40"
                                >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <span className="w-1.5 h-4 rounded-full bg-rose-500 shrink-0" />
                                        <span className="text-xs font-bold text-foreground truncate">
                                            Overdue: <span className="font-semibold text-rose-600 dark:text-rose-400">{alert.assetCode}</span>{' '}
                                            <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[11px] font-semibold ml-1">{alert.frequency} +{alert.overdueDays}d</span>{' '}
                                            · {alert.dateStr}
                                        </span>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (onNavigateToCalendar) {
                                                onNavigateToCalendar(alert.targetDate, alert.id);
                                            }
                                        }}
                                        className="px-2.5 py-1 rounded-lg border border-border bg-card hover:bg-muted text-foreground text-xs font-bold transition-all cursor-pointer shadow-2xs shrink-0 flex items-center gap-1"
                                    >
                                        <span>Open</span>
                                        <ArrowUpRight className="w-3 h-3 text-muted-foreground" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

