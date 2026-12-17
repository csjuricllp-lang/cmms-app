import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
    X,
    GitMerge,
    Calendar,
    User as UserIcon,
    Check,
    Wrench,
    AlertTriangle,
    ShieldAlert,
    Clock,
    Sparkles,
    CheckCircle2,
    Activity,
    Info,
    AlertCircle
} from 'lucide-react';
import { format, isSameDay } from 'date-fns';
import { cn } from '../lib/utils';
import type { PMSchedule } from '../types';

interface MergePMModalProps {
    isOpen: boolean;
    onClose: () => void;
    schedules: PMSchedule[];
    users: any[];
    workOrders?: any[];
    preSelectedIds?: string[];
    onConfirmMerge: (data: {
        scheduleIds: string[];
        targetDate: string;
        assignedToId?: string;
        bundleNote?: string;
    }) => Promise<any>;
}

// Helper to determine required skill/trade for a PM schedule
export const getScheduleRequiredSkill = (schedule: PMSchedule): string => {
    if (schedule.category?.name) return schedule.category.name;
    if (schedule.asset?.categoryRef?.name) return schedule.asset.categoryRef.name;

    const titleLower = `${schedule.woTitle || ''} ${schedule.name || ''} ${schedule.description || ''}`.toLowerCase();
    if (/\b(electr|panel|wire|circuit|voltage)\b/i.test(titleLower) || titleLower.includes('electrical')) {
        return 'Electrical';
    }
    if (/\b(hydraul|pneumat|fluid)\b/i.test(titleLower) || /\boil\b/i.test(titleLower) || titleLower.includes('hydraulic')) {
        return 'Hydraulics';
    }
    if (/\b(weld|torch)\b/i.test(titleLower) || titleLower.includes('welding')) {
        return 'Welding';
    }
    if (/\b(motor|bearing|roller|belt|lathe|screw|gear|spindle|shaft|compressor)\b/i.test(titleLower)) {
        return 'Mechanical';
    }
    if (/\b(filter|clean|walk-around|inspection)\b/i.test(titleLower) || titleLower.includes('walk-around') || titleLower.includes('inspection')) {
        return 'Inspection';
    }
    return 'Mechanical';
};

// Helper to get all skills for a technician
export const getTechnicianSkills = (tech: any): string[] => {
    const list: string[] = [];
    if (Array.isArray(tech.skills) && tech.skills.length > 0) {
        list.push(...tech.skills);
    }
    if (Array.isArray(tech.categories) && tech.categories.length > 0) {
        list.push(...tech.categories);
    }
    if (tech.specialties && typeof tech.specialties === 'string') {
        list.push(...tech.specialties.split(/[·,]/).map((s: string) => s.trim()).filter(Boolean));
    }
    if (tech.department) {
        list.push(tech.department);
    }
    if (tech.roleName) {
        list.push(tech.roleName);
    }
    if (tech.jobTitle) {
        list.push(tech.jobTitle);
    }

    // Default basic trade if completely empty
    if (list.length === 0) {
        list.push('Mechanical', 'Maintenance');
    }
    return Array.from(new Set(list));
};

// Helper: check if a PM schedule occurs on a given date (supporting recurring DAYS, WEEKS, MONTHS, YEARS with leap/month-end handling)
export const isScheduleActiveOnDay = (s: PMSchedule, targetDay: Date): boolean => {
    if (!s.nextDueDate) return false;
    if (s.status && s.status !== 'ACTIVE') return false;
    const dueDate = new Date(s.nextDueDate);
    if (isNaN(dueDate.getTime())) return false;

    // Normalize both to calendar dates at local midnight to prevent timezone/DST rounding discrepancies
    const normDue = new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate());
    const normDay = new Date(targetDay.getFullYear(), targetDay.getMonth(), targetDay.getDate());
    if (normDue.getTime() === normDay.getTime()) return true;

    const freq = (s.frequencyType || 'MONTHS').toUpperCase();
    const val = Math.max(1, Number(s.frequencyValue) || 1);

    if (freq === 'DAYS') {
        const diffDays = Math.round((normDay.getTime() - normDue.getTime()) / (1000 * 3600 * 24));
        return Math.abs(diffDays) % val === 0;
    }
    if (freq === 'WEEKS') {
        if (normDay.getDay() !== normDue.getDay()) return false;
        const diffWeeks = Math.round((normDay.getTime() - normDue.getTime()) / (1000 * 3600 * 24 * 7));
        return Math.abs(diffWeeks) % val === 0;
    }
    if (freq === 'MONTHS') {
        const dueDayOfMonth = normDue.getDate();
        const targetDayOfMonth = normDay.getDate();
        const lastDayOfTargetMonth = new Date(normDay.getFullYear(), normDay.getMonth() + 1, 0).getDate();
        const isDayMatch = targetDayOfMonth === dueDayOfMonth || (dueDayOfMonth > lastDayOfTargetMonth && targetDayOfMonth === lastDayOfTargetMonth);
        if (!isDayMatch) return false;

        const monthDiff = (normDay.getFullYear() - normDue.getFullYear()) * 12 + (normDay.getMonth() - normDue.getMonth());
        return Math.abs(monthDiff) % val === 0;
    }
    if (freq === 'YEARS') {
        return normDay.getDate() === normDue.getDate() && normDay.getMonth() === normDue.getMonth();
    }
    return false;
};

// Helper: resolve technician working hours from assigned Shift or standard 8.0h default
export const getShiftHours = (tech: any): number => {
    if (!tech) return 8.0;
    if (typeof tech.shiftLimit === 'number' && tech.shiftLimit > 0) return tech.shiftLimit;
    if (tech.shift?.startTime && tech.shift?.endTime) {
        const [sh, sm] = tech.shift.startTime.split(':').map(Number);
        const [eh, em] = tech.shift.endTime.split(':').map(Number);
        let dur = (eh * 60 + (em || 0) - (sh * 60 + (sm || 0))) / 60;
        if (dur < 0) dur += 24;
        if (dur > 0 && dur <= 24) return Number(dur.toFixed(1));
    }
    return 8.0;
};

// Helper: match an entity (PM schedule or Work Order) to a technician user object
export const doesTechnicianMatch = (entityAssignedToId: string | undefined, entityAssignedTo: any, u: any): boolean => {
    const uId = u.userOrgId || u.id;
    const userId = u.id || u.userId;
    const name = (u.name || `${u.firstName || ''} ${u.lastName || ''}`).trim();

    return (
        entityAssignedToId === uId ||
        entityAssignedToId === userId ||
        entityAssignedTo?.id === uId ||
        entityAssignedTo?.id === userId ||
        entityAssignedTo?.userId === userId ||
        entityAssignedTo?.userId === uId ||
        (!!name && (entityAssignedTo?.user?.name === name || entityAssignedTo?.name === name))
    );
};

export const MergePMModal: React.FC<MergePMModalProps> = ({
    isOpen,
    onClose,
    schedules = [],
    users = [],
    workOrders = [],
    preSelectedIds = [],
    onConfirmMerge
}) => {
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [targetDate, setTargetDate] = useState<string>('');
    const [assignedToId, setAssignedToId] = useState<string>('');
    const [bundleNote, setBundleNote] = useState<string>('');
    const [supervisorOverride, setSupervisorOverride] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Group active schedules by Asset to find smart merge opportunities
    const mergeOpportunities = useMemo(() => {
        const byAsset: Record<string, { asset: any; items: PMSchedule[] }> = {};
        schedules.forEach((s) => {
            const assetKey = s.assetId || s.asset?.id || 'unassigned-asset';
            if (!byAsset[assetKey]) {
                byAsset[assetKey] = {
                    asset: s.asset || { name: 'General Equipment', barCode: 'AST' },
                    items: []
                };
            }
            byAsset[assetKey].items.push(s);
        });

        // Opportunities are assets that have 2 or more PM schedules
        return Object.values(byAsset).filter((group) => group.items.length >= 2);
    }, [schedules]);

    // Initialize state when modal opens
    React.useEffect(() => {
        if (!isOpen) return;
        setSupervisorOverride(false);

        if (preSelectedIds && preSelectedIds.length >= 2) {
            setSelectedIds(preSelectedIds);
            const firstSelected = schedules.find((s) => s.id === preSelectedIds[0]);
            if (firstSelected?.nextDueDate) {
                setTargetDate(new Date(firstSelected.nextDueDate).toISOString().slice(0, 10));
            } else {
                setTargetDate(new Date().toISOString().slice(0, 10));
            }
            setAssignedToId(firstSelected?.assignedToId || '');
        } else if (mergeOpportunities.length > 0) {
            // Default to the first asset opportunity
            const defaultGroup = mergeOpportunities[0];
            const defaultIds = defaultGroup.items.slice(0, 2).map((s) => s.id);
            setSelectedIds(defaultIds);
            const first = defaultGroup.items[0];
            if (first?.nextDueDate) {
                setTargetDate(new Date(first.nextDueDate).toISOString().slice(0, 10));
            } else {
                setTargetDate(new Date().toISOString().slice(0, 10));
            }
            setAssignedToId(first?.assignedToId || '');
        } else {
            setSelectedIds([]);
            setTargetDate(new Date().toISOString().slice(0, 10));
            setAssignedToId('');
        }
    }, [isOpen, preSelectedIds, schedules, mergeOpportunities]);

    // 1. Calculate Selected Tasks Duration & Required Skills
    const selectedSchedules = useMemo(
        () => schedules.filter((s) => selectedIds.includes(s.id)),
        [schedules, selectedIds]
    );

    const mergedTasksTotalHours = useMemo(
        () => selectedSchedules.reduce((acc, s) => acc + (Number(s.durationHours) || 0.5), 0),
        [selectedSchedules]
    );

    const requiredSkillsMap = useMemo(() => {
        const map = new Map<string, string>();
        selectedSchedules.forEach((s) => {
            map.set(s.id, getScheduleRequiredSkill(s));
        });
        return map;
    }, [selectedSchedules]);

    // 2. Normalized Target Date Object (at noon local time to avoid UTC shift)
    const targetDateObj = useMemo(() => {
        if (!targetDate) return new Date();
        const parts = targetDate.split('-').map(Number);
        if (parts.length === 3) {
            return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
        }
        const d = new Date(targetDate);
        return isNaN(d.getTime()) ? new Date() : d;
    }, [targetDate]);

    // Calculate both daily shift load and active backlog for all technicians
    const techWorkloadAnalytics = useMemo(() => {
        const dailyLoadMap = new Map<string, number>();
        const backlogMap = new Map<
            string,
            { activeCount: number; activeHours: number; overdueCount: number; pmCount: number; pmHours: number }
        >();

        users.forEach((u) => {
            const uId = u.userOrgId || u.id;
            let dayHours = 0;
            let activeWOCount = 0;
            let activeWOHours = 0;
            let overdueWOCount = 0;
            let assignedPMCount = 0;
            let assignedPMHours = 0;

            // Existing PM schedules
            (schedules || []).forEach((s) => {
                const matches = doesTechnicianMatch(s.assignedToId, s.assignedTo, u);
                if (!matches) return;

                assignedPMCount += 1;
                const dur = Number(s.durationHours) || 0.5;
                assignedPMHours += dur;

                // Day workload (exclude the ones currently being merged into this visit)
                if (!selectedIds.includes(s.id)) {
                    if (isScheduleActiveOnDay(s, targetDateObj)) {
                        dayHours += dur;
                    }
                }
            });

            // Existing Work Orders
            (workOrders || []).forEach((wo) => {
                const matches = doesTechnicianMatch(wo.assignedToId, wo.assignedTo, u);
                if (!matches) return;

                const isWorkActive = wo.status !== 'COMPLETED' && wo.status !== 'CLOSED';
                const est = Number(wo.estimatedHours) || 1.0;

                if (isWorkActive) {
                    activeWOCount += 1;
                    activeWOHours += est;
                    if (wo.dueDate && new Date(wo.dueDate).getTime() < Date.now()) {
                        overdueWOCount += 1;
                    }
                }

                if (isWorkActive && wo.dueDate) {
                    const d = new Date(wo.dueDate);
                    if (!isNaN(d.getTime()) && isSameDay(d, targetDateObj)) {
                        dayHours += est;
                    }
                }
            });

            dailyLoadMap.set(uId, Number(dayHours.toFixed(1)));
            backlogMap.set(uId, {
                activeCount: activeWOCount,
                activeHours: Number(activeWOHours.toFixed(1)),
                overdueCount: overdueWOCount,
                pmCount: assignedPMCount,
                pmHours: Number(assignedPMHours.toFixed(1))
            });
        });

        return { dailyLoadMap, backlogMap };
    }, [users, schedules, workOrders, selectedIds, targetDateObj]);

    const techDailyWorkloadMap = techWorkloadAnalytics.dailyLoadMap;
    const techBacklogMap = techWorkloadAnalytics.backlogMap;

    // Currently selected technician details
    const selectedTech = useMemo(() => {
        if (!assignedToId) return null;
        return users.find((u) => (u.userOrgId || u.id) === assignedToId) || null;
    }, [users, assignedToId]);

    // Selected technician existing load & projected load
    const existingTechLoad = useMemo(() => {
        if (!assignedToId) return 0;
        return techDailyWorkloadMap.get(assignedToId) || 0;
    }, [techDailyWorkloadMap, assignedToId]);

    const selectedTechBacklog = useMemo(() => {
        if (!assignedToId) return { activeCount: 0, activeHours: 0, overdueCount: 0, pmCount: 0, pmHours: 0 };
        return techBacklogMap.get(assignedToId) || { activeCount: 0, activeHours: 0, overdueCount: 0, pmCount: 0, pmHours: 0 };
    }, [techBacklogMap, assignedToId]);

    const projectedTechLoad = Number((existingTechLoad + mergedTasksTotalHours).toFixed(1));
    const dailyShiftLimit = selectedTech ? getShiftHours(selectedTech) : 8.0;
    const isOverloadWarning = projectedTechLoad > dailyShiftLimit;
    const overloadAmount = Number((projectedTechLoad - dailyShiftLimit).toFixed(1));
    const utilizationPercent = Math.min(150, Math.round((projectedTechLoad / dailyShiftLimit) * 100));

    // 3. Skill & Qualification Validation Analysis
    const qualificationCheck = useMemo(() => {
        if (!selectedTech || selectedSchedules.length === 0) {
            return { isQualified: true, missingSkills: [], matchedSkills: [] };
        }

        const techSkills = getTechnicianSkills(selectedTech).map((s) => s.toLowerCase());
        const missing: { scheduleId: string; taskName: string; requiredSkill: string }[] = [];
        const matched: string[] = [];

        selectedSchedules.forEach((s) => {
            const reqSkill = requiredSkillsMap.get(s.id) || 'Mechanical';
            const reqLower = reqSkill.toLowerCase();

            // Check if technician skills cover this required trade
            const hasMatch = techSkills.some(
                (ts) => ts.includes(reqLower) || reqLower.includes(ts) || ts.includes('maintenance') || ts.includes('manager')
            );

            if (hasMatch) {
                if (!matched.includes(reqSkill)) matched.push(reqSkill);
            } else {
                missing.push({
                    scheduleId: s.id,
                    taskName: s.name,
                    requiredSkill: reqSkill
                });
            }
        });

        return {
            isQualified: missing.length === 0,
            missingSkills: missing,
            matchedSkills: matched
        };
    }, [selectedTech, selectedSchedules, requiredSkillsMap]);

    if (!isOpen) return null;

    const toggleSchedule = (id: string) => {
        setSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
        );
    };

    const handleSelectOpportunity = (group: { asset: any; items: PMSchedule[] }) => {
        const ids = group.items.map((s) => s.id);
        setSelectedIds(ids);
        const first = group.items[0];
        if (first?.nextDueDate) {
            setTargetDate(new Date(first.nextDueDate).toISOString().slice(0, 10));
        }
        if (first?.assignedToId) {
            setAssignedToId(first.assignedToId);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (selectedIds.length < 2) return;
        if (!targetDate) return;

        // If there's an overload or qualification warning, ensure supervisor acknowledges
        if ((isOverloadWarning || !qualificationCheck.isQualified) && !supervisorOverride) {
            setSupervisorOverride(true);
            return;
        }

        try {
            setIsSubmitting(true);
            await onConfirmMerge({
                scheduleIds: selectedIds,
                targetDate,
                assignedToId: assignedToId || undefined,
                bundleNote: bundleNote || undefined
            });
            onClose();
        } catch (error) {
            console.error('Failed to merge schedules:', error);
        } finally {
            setIsSubmitting(false);
        }
    };

    return createPortal(
        <div className="fixed inset-0 z-[1000005] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
            <div className="bg-card w-full max-w-2xl rounded-2xl border border-border shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
                {/* Header */}
                <div className="p-5 border-b border-border/80 flex items-center justify-between bg-muted/20">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 shadow-2xs">
                            <GitMerge className="w-5 h-5 stroke-[2.5]" />
                        </div>
                        <div>
                            <h3 className="text-base sm:text-lg font-black text-foreground flex items-center gap-2">
                                Merge Assistant & Co-located Bundling
                                <span className="text-[10px] uppercase font-black px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    Capacity Guard Active
                                </span>
                            </h3>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                Group same-machine PM inspections onto a single visit with trade & shift safety verification.
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        type="button"
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Form Content */}
                <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto custom-scrollbar p-5 sm:p-6 space-y-5">
                    {/* 1. Smart Suggestions (if available) */}
                    {mergeOpportunities.length > 0 && (
                        <div className="space-y-2">
                            <label className="text-xs font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                                Recommended Merge Opportunities by Machine
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {mergeOpportunities.slice(0, 4).map((group, idx) => {
                                    const isCurrent = group.items.every((it) => selectedIds.includes(it.id));
                                    return (
                                        <div
                                            key={group.asset?.id || idx}
                                            onClick={() => handleSelectOpportunity(group)}
                                            className={cn(
                                                "p-3 rounded-xl border text-xs transition-all cursor-pointer flex flex-col justify-between",
                                                isCurrent
                                                    ? "border-primary bg-primary/5 shadow-2xs ring-1 ring-primary/20"
                                                    : "border-border hover:border-border/80 hover:bg-muted/40"
                                            )}
                                        >
                                            <div className="flex items-center justify-between font-bold text-foreground">
                                                <span className="truncate">{group.asset?.name || 'Machine'}</span>
                                                <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0 ml-1">
                                                    {group.items.length} tasks
                                                </span>
                                            </div>
                                            <div className="text-[11px] text-muted-foreground mt-1 truncate">
                                                {group.items.map((i) => i.name).join(' · ')}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* 2. Select PM Schedules with Skill Requirements */}
                    <div className="space-y-2">
                        <label className="text-xs font-black uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                            <span>Select Tasks to Merge ({selectedIds.length} selected)</span>
                            {selectedIds.length < 2 && (
                                <span className="text-rose-500 font-bold text-[11px] normal-case">
                                    Select at least 2 tasks
                                </span>
                            )}
                        </label>

                        <div className="border border-border/80 rounded-xl divide-y divide-border/40 max-h-52 overflow-y-auto custom-scrollbar bg-card">
                            {schedules.map((s) => {
                                const isSelected = selectedIds.includes(s.id);
                                const dueDateStr = s.nextDueDate
                                    ? format(new Date(s.nextDueDate), 'd MMM yyyy')
                                    : 'No date';
                                const techName = s.assignedTo?.user?.name || s.assignedTo?.name || 'Unassigned';
                                const requiredSkill = requiredSkillsMap.get(s.id) || 'Mechanical';

                                return (
                                    <div
                                        key={s.id}
                                        onClick={() => toggleSchedule(s.id)}
                                        className={cn(
                                            "p-3 flex items-center gap-3 transition-colors cursor-pointer text-xs",
                                            isSelected ? "bg-primary/5" : "hover:bg-muted/30"
                                        )}
                                    >
                                        <div
                                            className={cn(
                                                "w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors",
                                                isSelected ? "bg-primary border-primary text-white" : "border-slate-300 dark:border-slate-700 bg-card"
                                            )}
                                        >
                                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                                        </div>

                                        <div className="flex-1 min-w-0">
                                            <div className="font-bold text-foreground flex items-center gap-2 truncate">
                                                <span className="truncate">{s.name}</span>
                                                <span className="text-[9.5px] font-black uppercase px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0 border border-border/60">
                                                    {requiredSkill}
                                                </span>
                                            </div>
                                            <div className="text-[11px] text-muted-foreground flex items-center gap-2 mt-0.5 truncate">
                                                <span>{s.asset?.name || 'Asset'}</span>
                                                <span>•</span>
                                                <span>Due: {dueDateStr}</span>
                                                <span>•</span>
                                                <span>{Number(s.durationHours || 0.5)}h</span>
                                            </div>
                                        </div>

                                        <div className="text-[11px] font-semibold text-muted-foreground shrink-0">
                                            {techName}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* 3. Combined Schedule Date & Technician Selection */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                        {/* Target Date */}
                        <div className="space-y-1.5">
                            <label className="text-xs font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                <Calendar className="w-3.5 h-3.5 text-primary" />
                                Target Visit Date *
                            </label>
                            <input
                                type="date"
                                required
                                value={targetDate}
                                onChange={(e) => setTargetDate(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-border bg-card text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                            />
                        </div>

                        {/* Assigned Technician with Live Daily Workload Badges */}
                        <div className="space-y-1.5">
                            <label className="text-xs font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                <UserIcon className="w-3.5 h-3.5 text-primary" />
                                Assigned Technician
                            </label>
                            <select
                                value={assignedToId}
                                onChange={(e) => setAssignedToId(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-border bg-card text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer"
                            >
                                <option value="">Select a technician</option>
                                {users.map((u) => {
                                    const uId = u.userOrgId || u.id;
                                    const name = u.name || `${u.firstName || ''} ${u.lastName || ''}`.trim() || 'Technician';
                                    const existingLoad = techDailyWorkloadMap.get(uId) || 0;
                                    const backlog = techBacklogMap.get(uId) || { activeCount: 0, activeHours: 0, overdueCount: 0, pmCount: 0, pmHours: 0 };
                                    const shiftHours = getShiftHours(u);
                                    const freeHours = Math.max(0, Number((shiftHours - existingLoad).toFixed(1)));
                                    const projected = Number((existingLoad + mergedTasksTotalHours).toFixed(1));
                                    const isOver = projected > shiftHours;

                                    return (
                                        <option key={uId} value={uId}>
                                            {name} · {existingLoad > 0 ? `${existingLoad}h booked (${freeHours.toFixed(1)}h free)` : `0h booked (${shiftHours.toFixed(1)}h free)`} · {backlog.activeCount} active job card{backlog.activeCount === 1 ? '' : 's'}{backlog.overdueCount > 0 ? ` (${backlog.overdueCount} overdue)` : ''}
                                        </option>
                                    );
                                })}
                            </select>
                        </div>
                    </div>

                    {/* 4. Live Shift Workload Meter & Overload Guard */}
                    {selectedTech && (
                        <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-2.5">
                            <div className="flex items-center justify-between text-xs">
                                <div className="flex items-center gap-2">
                                    <Activity className="w-4 h-4 text-primary" />
                                    <span className="font-bold text-foreground">
                                        {selectedTech.name}'s Daily Capacity on {format(targetDateObj, 'EEE, d MMM yyyy')}:
                                    </span>
                                </div>
                                <span className={cn(
                                    "font-black text-xs px-2 py-0.5 rounded-full border",
                                    isOverloadWarning
                                        ? "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:border-rose-800"
                                        : projectedTechLoad >= 6.5
                                        ? "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:border-amber-800"
                                        : "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-800"
                                )}>
                                    {projectedTechLoad}h / {dailyShiftLimit.toFixed(1)}h ({utilizationPercent}%)
                                </span>
                            </div>

                            {/* Capacity Visual Progress Bar */}
                            <div className="w-full h-2.5 bg-muted rounded-full overflow-hidden flex">
                                {/* Existing booked hours */}
                                <div
                                    className="bg-primary/70 h-full transition-all"
                                    style={{ width: `${Math.min(100, Math.round((existingTechLoad / dailyShiftLimit) * 100))}%` }}
                                    title={`Existing booked: ${existingTechLoad}h`}
                                />
                                {/* Merged tasks additional hours */}
                                <div
                                    className={cn(
                                        "h-full transition-all",
                                        isOverloadWarning ? "bg-rose-500 animate-pulse" : "bg-emerald-500"
                                    )}
                                    style={{ width: `${Math.min(100 - Math.min(100, Math.round((existingTechLoad / dailyShiftLimit) * 100)), Math.round((mergedTasksTotalHours / dailyShiftLimit) * 100))}%` }}
                                    title={`Merged addition: +${mergedTasksTotalHours.toFixed(1)}h`}
                                />
                            </div>

                            <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-0.5">
                                <span>Existing: <strong>{existingTechLoad}h</strong></span>
                                <span>Merged tasks: <strong>+{mergedTasksTotalHours.toFixed(1)}h</strong></span>
                                <span>
                                    {isOverloadWarning ? (
                                        <span className="text-rose-600 font-bold">Over limit by +{overloadAmount}h</span>
                                    ) : (
                                        <span className="text-emerald-600 font-bold">Remaining free: {(dailyShiftLimit - projectedTechLoad).toFixed(1)}h</span>
                                    )}
                                </span>
                            </div>

                            {/* Operational Profile & Backlog Summary */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-border/40 text-[11px]">
                                <div className="bg-card/70 p-2 rounded-lg border border-border/60">
                                    <span className="text-muted-foreground block text-[10px] uppercase font-bold">Role & Dept</span>
                                    <span className="font-bold text-foreground truncate block">
                                        {selectedTech.roleName || selectedTech.jobTitle || selectedTech.department || 'Maintenance'}
                                    </span>
                                </div>
                                <div className="bg-card/70 p-2 rounded-lg border border-border/60">
                                    <span className="text-muted-foreground block text-[10px] uppercase font-bold">Active Backlog</span>
                                    <span className="font-bold text-foreground block">
                                        {selectedTechBacklog.activeCount} open Job Cards
                                        {selectedTechBacklog.overdueCount > 0 && (
                                            <span className="text-rose-600 font-bold ml-1">({selectedTechBacklog.overdueCount} late)</span>
                                        )}
                                    </span>
                                </div>
                                <div className="bg-card/70 p-2 rounded-lg border border-border/60">
                                    <span className="text-muted-foreground block text-[10px] uppercase font-bold">Assigned PMs</span>
                                    <span className="font-bold text-foreground block">
                                        {selectedTechBacklog.pmCount} schedules ({selectedTechBacklog.pmHours}h)
                                    </span>
                                </div>
                                <div className="bg-card/70 p-2 rounded-lg border border-border/60">
                                    <span className="text-muted-foreground block text-[10px] uppercase font-bold">Visit Day Free</span>
                                    <span className="font-bold text-emerald-600 block">
                                        {Math.max(0, 8.0 - projectedTechLoad).toFixed(1)}h remaining
                                    </span>
                                </div>
                            </div>

                            {/* Overload Alert Banner */}
                            {isOverloadWarning && (
                                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-300 text-xs flex items-start gap-2.5 mt-2 animate-in fade-in">
                                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                                    <div>
                                        <span className="font-bold block">Technician Overload Warning</span>
                                        <span className="text-[11px] block mt-0.5">
                                            Adding these tasks will bring {selectedTech.name} to <strong>{projectedTechLoad}h</strong>, exceeding their standard 8-hour shift capacity. Consider picking an alternate date or assigning a technician with free hours.
                                        </span>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* 5. Skill & Qualification Verification Card */}
                    {selectedTech && selectedSchedules.length > 0 && (
                        <div className={cn(
                            "p-3.5 rounded-xl border text-xs flex items-start gap-2.5 transition-all",
                            qualificationCheck.isQualified
                                ? "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-300"
                                : "bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-300"
                        )}>
                            {qualificationCheck.isQualified ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                            ) : (
                                <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                            )}
                            <div className="flex-1">
                                {qualificationCheck.isQualified ? (
                                    <>
                                        <span className="font-bold block">
                                            ✓ Trade Qualified: {selectedTech.name} matches required skills
                                        </span>
                                        <span className="text-[11px] opacity-90 block mt-0.5">
                                            Technician has verified qualifications for: {qualificationCheck.matchedSkills.join(', ') || 'All inspection protocols'}.
                                        </span>
                                    </>
                                ) : (
                                    <>
                                        <span className="font-bold block">
                                            ⚠️ Qualification Warning: Trade/Certification Mismatch
                                        </span>
                                        <span className="text-[11px] opacity-90 block mt-0.5">
                                            {selectedTech.name} has no recorded certification for: {qualificationCheck.missingSkills.map((m) => `"${m.taskName}" (${m.requiredSkill})`).join(', ')}.
                                        </span>
                                    </>
                                )}
                            </div>
                        </div>
                    )}

                    {/* 6. Supervisor Override Checkbox if warnings exist */}
                    {(isOverloadWarning || !qualificationCheck.isQualified) && (
                        <div className="p-3 rounded-xl border border-border bg-card flex items-start gap-3">
                            <input
                                type="checkbox"
                                id="supervisorOverride"
                                checked={supervisorOverride}
                                onChange={(e) => setSupervisorOverride(e.target.checked)}
                                className="mt-0.5 w-4 h-4 rounded text-primary focus:ring-primary cursor-pointer"
                            />
                            <label htmlFor="supervisorOverride" className="text-xs text-foreground cursor-pointer select-none">
                                <span className="font-bold block">Supervisor Override Authorization</span>
                                <span className="text-[11px] text-muted-foreground block mt-0.5">
                                    I acknowledge the workload/qualification notice and authorize scheduling these tasks together.
                                </span>
                            </label>
                        </div>
                    )}
                </form>

                {/* Footer */}
                <div className="p-4 sm:p-5 border-t border-border/80 flex items-center justify-between bg-muted/10">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 rounded-xl text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                    >
                        Cancel
                    </button>

                    <button
                        type="button"
                        onClick={handleSubmit}
                        disabled={selectedIds.length < 2 || !targetDate || isSubmitting || ((isOverloadWarning || !qualificationCheck.isQualified) && !supervisorOverride)}
                        className={cn(
                            "flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider text-white shadow-md transition-all cursor-pointer",
                            selectedIds.length >= 2 && targetDate && !isSubmitting && (!isOverloadWarning && qualificationCheck.isQualified || supervisorOverride)
                                ? "bg-primary shadow-primary/25 hover:opacity-95 active:scale-95"
                                : "bg-slate-300 dark:bg-slate-800 text-slate-500 cursor-not-allowed opacity-60"
                        )}
                    >
                        <GitMerge className="w-4 h-4" />
                        <span>
                            {isSubmitting ? 'Merging...' : `Confirm Merge (${selectedIds.length} tasks)`}
                        </span>
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
};
