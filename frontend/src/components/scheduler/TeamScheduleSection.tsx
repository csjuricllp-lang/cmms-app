import { useEffect, useRef, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Calendar, AlertCircle, Eye, ArrowUpDown, Settings, ChevronDown, Check, ArrowUp, ArrowDown, Users2, Plus } from 'lucide-react';
import { format, parseISO, isSameDay, startOfHour } from 'date-fns';
import { cn } from '../../lib/utils';
import { DroppableSlot } from './DroppableSlot';
import { TimelineCard } from './TimelineCard';
import { type WorkOrderSync } from '../../lib/db';
import { type User } from '../../hooks/useUsers';
import { type TagConfig } from './ConfigureTagsModal';
import { type Shift } from '../../hooks/useShifts';

const safeParseDate = (dateVal: any): Date | null => {
    if (!dateVal) return null;
    try {
        const d = typeof dateVal === 'string' ? parseISO(dateVal) : new Date(dateVal);
        return isNaN(d.getTime()) ? null : d;
    } catch {
        return null;
    }
};

interface TeamScheduleSectionProps {
    currentDate: Date;
    handlePrevDay: () => void;
    handleNextDay: () => void;
    handleToday: () => void;
    scheduledWOs: WorkOrderSync[];
    showAlerts: boolean;
    setShowAlerts: (show: boolean) => void;
    setSelectedWo: (wo: WorkOrderSync) => void;
    setShowRisksModal: (show: boolean) => void;
    showScheduleFilters: boolean;
    setShowScheduleFilters: (show: boolean) => void;
    sortField: 'firstName' | 'lastName';
    setSortField: (field: 'firstName' | 'lastName') => void;
    sortOrder: 'asc' | 'desc';
    setSortOrder: (order: 'asc' | 'desc') => void;
    shiftFilter: string;
    setShiftFilter: (shift: string) => void;
    shifts: Shift[];
    localLocation: string;
    setLocalLocation: (l: string) => void;
    localTeam: string;
    setLocalTeam: (t: string) => void;
    localRole: string;
    setLocalRole: (r: string) => void;
    locations: any[];
    teams: any[];
    setLocationFilter: (l: string) => void;
    setTeamFilter: (t: string) => void;
    setRoleFilter: (r: string) => void;
    setShowSettingsModal: (show: boolean) => void;
    activeView: string;
    setActiveView: (view: string) => void;
    showViewDropdown: boolean;
    setShowViewDropdown: (show: boolean) => void;
    timeSlots: Date[];
    users: User[];
    roleFilter: string;
    locationFilter: string;
    teamFilter: string;
    userFilter: string;
    setUserFilter: (id: string) => void;
    scheduleConfig: any;
    setEditingWo: (wo: WorkOrderSync) => void;
    tagConfig: TagConfig[];
    includeDeactivated?: boolean;
}

export const TeamScheduleSection = ({
    currentDate,
    handlePrevDay,
    handleNextDay,
    handleToday,
    scheduledWOs,
    showAlerts,
    setShowAlerts,
    setSelectedWo,
    setShowRisksModal,
    showScheduleFilters,
    setShowScheduleFilters,
    sortField,
    setSortField,
    sortOrder,
    setSortOrder,
    shiftFilter,
    setShiftFilter,
    shifts,
    localLocation,
    setLocalLocation,
    localTeam,
    setLocalTeam,
    localRole,
    setLocalRole,
    locations,
    teams,
    setLocationFilter,
    setTeamFilter,
    setRoleFilter,
    setShowSettingsModal,
    activeView,
    setActiveView,
    showViewDropdown,
    setShowViewDropdown,
    timeSlots,
    users,
    roleFilter,
    locationFilter,
    teamFilter,
    userFilter,
    setUserFilter,
    scheduleConfig,
    setEditingWo,
    tagConfig,
    includeDeactivated = false
}: TeamScheduleSectionProps) => {
    const alertsRef = useRef<HTMLDivElement>(null);
    const viewDropdownRef = useRef<HTMLDivElement>(null);

    const locationsMap = useMemo(() => {
        return new Map((locations || []).map((loc: any) => [loc.id, loc.name]));
    }, [locations]);

    useEffect(() => {
        function handleClickOutside(event: MouseEvent | TouchEvent) {
            if (alertsRef.current && !alertsRef.current.contains(event.target as Node)) {
                setShowAlerts(false);
            }
        }
        if (showAlerts) {
            document.addEventListener('mousedown', handleClickOutside);
            document.addEventListener('touchstart', handleClickOutside);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('touchstart', handleClickOutside);
        };
    }, [showAlerts, setShowAlerts]);

    // Old filtersRef useEffect was removed

    useEffect(() => {
        function handleClickOutside(event: MouseEvent | TouchEvent) {
            if (viewDropdownRef.current && !viewDropdownRef.current.contains(event.target as Node)) {
                setShowViewDropdown(false);
            }
        }
        if (showViewDropdown) {
            document.addEventListener('mousedown', handleClickOutside);
            document.addEventListener('touchstart', handleClickOutside);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('touchstart', handleClickOutside);
        };
    }, [showViewDropdown, setShowViewDropdown]);

    return (
        <section className="space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                <h2 className="text-[16px] font-bold text-[#1E293B] whitespace-nowrap shrink-0">Team Schedule</h2>
                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex bg-sky-50/50 border border-sky-100 rounded-xl p-0.5 shadow-sm">
                        <button onClick={handleToday} className="px-2.5 py-1 hover:bg-sky-100/50 rounded-lg text-xs font-bold text-sky-700 transition-colors active:bg-sky-100">Today</button>
                        <div className="flex items-center px-2 gap-1.5 border-l border-sky-200/50 ml-0.5">
                            <button onClick={handlePrevDay} className="p-1 text-sky-500 hover:text-sky-700 transition-colors active:scale-125"><ChevronLeft className="w-3.5 h-3.5" /></button>
                            <div className="flex items-center gap-1.5 text-xs font-bold text-sky-800 min-w-[135px] justify-center whitespace-nowrap">
                                <Calendar className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                                {format(currentDate, 'EEE, MMM dd, yyyy')}
                            </div>
                            <button onClick={handleNextDay} className="p-1 text-sky-500 hover:text-sky-700 transition-colors active:scale-125"><ChevronRight className="w-3.5 h-3.5" /></button>
                        </div>
                    </div>
                    <div className="flex items-center gap-1.5 relative">
                        <div ref={alertsRef} className="relative">
                            <button
                                onClick={() => setShowAlerts(!showAlerts)}
                                className={cn(
                                    "p-1.5 bg-rose-50/50 border border-rose-200 rounded-xl text-rose-600 hover:bg-rose-100 hover:text-rose-700 transition-all relative shadow-sm active:scale-95",
                                    showAlerts && "text-rose-700 border-rose-300 bg-rose-100"
                                )}
                            >
                                <AlertCircle className="w-4 h-4" />
                                {(() => {
                                    const urgentCount = (scheduledWOs || []).filter((w: any) =>
                                        ['HIGH', 'CRITICAL'].includes(String(w.priority || '').toUpperCase())
                                    ).length;
                                    return urgentCount > 0 ? (
                                        <span className="absolute -top-1 -right-1 w-5 h-5 bg-rose-500 text-white text-[10px] font-black rounded-full flex items-center justify-center border-2 border-[#F8FAFC]">
                                            {urgentCount}
                                        </span>
                                    ) : null;
                                })()}
                            </button>

                            {showAlerts && (
                                <div className="absolute top-full right-0 mt-2 w-80 bg-card border border-gray-100 rounded-2xl shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in slide-in-from-top-2 duration-200">
                                    <div className="px-4 py-3 bg-rose-50 border-b border-rose-100 flex items-center justify-between">
                                        <span className="text-[12px] font-black text-rose-600 uppercase tracking-widest">Critical Missions</span>
                                        <button
                                            onClick={() => {
                                                setShowRisksModal(true);
                                                setShowAlerts(false);
                                            }}
                                            className="text-[10px] font-black text-rose-500 hover:text-rose-700 underline underline-offset-4 uppercase transition-colors"
                                        >
                                            Scale Assessment
                                        </button>
                                    </div>
                                    <div className="max-h-80 overflow-y-auto p-2 space-y-1">
                                        {(() => {
                                            const urgentWos = (scheduledWOs || []).filter((w: any) =>
                                                ['HIGH', 'CRITICAL'].includes(String(w.priority || '').toUpperCase())
                                            );
                                            if (urgentWos.length === 0) {
                                                return <div className="p-8 text-center text-slate-400 font-bold text-[13px] italic">No critical missions detected.</div>;
                                            }
                                            return urgentWos.map((wo: any) => (
                                                <button
                                                    key={wo.id}
                                                    onClick={() => {
                                                        setSelectedWo(wo);
                                                        setShowAlerts(false);
                                                    }}
                                                    className="w-full text-left p-3 hover:bg-muted/50 rounded-xl transition-all group flex items-start gap-3"
                                                >
                                                    <div className="w-2 h-2 mt-1.5 rounded-full bg-rose-500 animate-pulse ring-4 ring-rose-500/10" />
                                                    <div className="flex-1">
                                                        <div className="text-[13px] font-black text-foreground/90 leading-none mb-1 group-hover:text-primary transition-colors">
                                                            #{wo.workOrderNo || wo.woNumber?.padStart(3, '0') || 'WO'}: {wo.title}
                                                        </div>
                                                        <div className="text-[11px] font-bold text-slate-400 capitalize">
                                                            {wo.asset?.name || wo.assetName || 'Primary System'} • {wo.startDate ? format(parseISO(wo.startDate), 'h:mm a') : ''}
                                                        </div>
                                                    </div>
                                                    <Eye className="w-4 h-4 text-slate-300 group-hover:text-primary transition-colors mt-1" />
                                                </button>
                                            ));
                                        })()}
                                    </div>
                                </div>
                            )}
                        </div>
                        {/* Settings Button - Cyan */}
                        <div className="relative">
                            <button
                                onClick={() => setShowSettingsModal(true)}
                                className={cn("p-1.5 bg-cyan-50/50 border border-cyan-200 rounded-xl text-cyan-600 hover:bg-cyan-100/50 hover:text-cyan-700 transition-colors shadow-sm active:scale-95")}
                            >
                                <Settings className="w-4 h-4" />
                            </button>
                        </div>
                    </div>

                    {/* ── Inline User + Shift + Sort controls ── */}
                    <div className="flex items-center gap-1.5">
                        {/* User Filter */}
                        <UserFilterDropdown
                            users={users}
                            userFilter={userFilter}
                            setUserFilter={setUserFilter}
                            includeDeactivated={includeDeactivated}
                        />
                        {/* Shift Filter */}
                        <ShiftDropdown
                            shifts={shifts}
                            shiftFilter={shiftFilter}
                            setShiftFilter={setShiftFilter}
                        />
                        {/* Sort by */}
                        <SortDropdown
                            sortField={sortField}
                            setSortField={setSortField}
                            sortOrder={sortOrder}
                            setSortOrder={setSortOrder}
                        />
                    </div>
                    {/* View Duration Dropdown - Fuchsia */}
                    <div ref={viewDropdownRef} className="relative group/view">
                        <button
                            onClick={() => setShowViewDropdown(!showViewDropdown)}
                            className={cn(
                                "flex items-center gap-1.5 px-2.5 py-1.5 bg-fuchsia-50/50 border rounded-xl text-xs font-bold shadow-sm transition-all active:scale-95 whitespace-nowrap",
                                showViewDropdown
                                    ? "border-fuchsia-300 text-fuchsia-700 bg-fuchsia-100/50"
                                    : "border-fuchsia-100 text-fuchsia-600 hover:border-fuchsia-200 hover:bg-fuchsia-50"
                            )}
                        >
                            <Calendar className="w-3.5 h-3.5 text-fuchsia-500" />
                            {activeView}
                            <ChevronDown className={cn("w-3.5 h-3.5 transition-transform duration-200", showViewDropdown && "rotate-180", showViewDropdown ? "text-fuchsia-600" : "text-fuchsia-400")} />
                        </button>

                        {showViewDropdown && (
                            <div className="absolute top-full right-0 mt-2 w-48 bg-card border border-gray-100 rounded-2xl shadow-2xl z-[70] overflow-hidden animate-in fade-in zoom-in slide-in-from-top-2 duration-200 p-2">
                                {['Day', 'Week', 'Month'].map(view => (
                                    <button
                                        key={view}
                                        onClick={() => {
                                            setActiveView(view);
                                            setShowViewDropdown(false);
                                        }}
                                        className={cn(
                                            "w-full flex items-center justify-between px-4 py-3 rounded-xl text-[15px] font-bold transition-all",
                                            activeView === view ? "bg-muted/50 text-foreground" : "text-muted-foreground hover:bg-muted/50 hover:text-slate-800"
                                        )}
                                    >
                                        <span className="flex items-center gap-3">
                                            {activeView === view ? <Check className="w-4 h-4 text-foreground" /> : <div className="w-4" />}
                                            {view}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <div className="bg-card border border-gray-100 rounded-[20px] shadow-sm overflow-hidden flex flex-col">
                <div className="flex-1 overflow-x-auto custom-scrollbar-h">
                    <div className="min-w-full">
                        <div className="flex border-b border-border/60 scheduler-sidebar-bg">
                            <div className="sticky left-0 w-[220px] shrink-0 px-3 py-2.5 flex items-center gap-2 border-r border-border z-30 scheduler-sidebar-bg scheduler-sidebar-shadow">
                                <Users2 className="w-3.5 h-3.5 text-muted-foreground" />
                                <span className="text-xs font-bold text-foreground/80">Team Members</span>
                            </div>
                            <div className="flex-1 flex relative">
                                {(timeSlots || []).map(time => {
                                    const stepMinutes = scheduleConfig?.timeGranularity === '15m' ? 15 : scheduleConfig?.timeGranularity === '30m' ? 30 : 60;
                                    const nowMs = Date.now();
                                    const isCurrentSlot =
                                        (activeView === 'Day' &&
                                            isSameDay(currentDate, new Date()) &&
                                            nowMs >= time.getTime() &&
                                            nowMs < time.getTime() + stepMinutes * 60 * 1000) ||
                                        (activeView !== 'Day' && isSameDay(time, new Date()));
                                    return (
                                        <div key={time.toISOString()} className={cn(
                                            "flex-1 min-w-[95px] py-2.5 text-[11px] font-bold flex items-center justify-center border-r border-border/40 last:border-0 transition-colors whitespace-nowrap",
                                            isCurrentSlot ? "text-primary bg-primary/5 shadow-[inset_0_-2px_0_rgba(37,99,235,1)]" : "text-muted-foreground"
                                        )}>
                                            {activeView === 'Day'
                                                ? format(time, 'h:mm a').toUpperCase()
                                                : format(time, 'EEE d MMM')}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {(users || [])
                            .filter((u: any) => {
                                if (!includeDeactivated && (u.isActive === false || u.status === 'Inactive')) {
                                    return false;
                                }
                                const matchRole = !roleFilter || u.roleName?.includes(roleFilter);
                                const matchLocation = !locationFilter || (u.assignedLocationIds && u.assignedLocationIds.includes(locationFilter));
                                const matchTeam = !teamFilter || (u.teams && u.teams.some((t: any) => t.teamId === teamFilter));
                                return matchRole && matchLocation && matchTeam;
                            })
                            .sort((a: any, b: any) => {
                                const firstA = a.firstName || (a.name || '').split(' ')[0] || '';
                                const firstB = b.firstName || (b.name || '').split(' ')[0] || '';
                                const lastA = a.lastName || (a.name || '').split(' ').slice(-1)[0] || '';
                                const lastB = b.lastName || (b.name || '').split(' ').slice(-1)[0] || '';

                                let cmp = 0;
                                if (sortField === 'firstName') {
                                    cmp = firstA.localeCompare(firstB);
                                } else {
                                    cmp = lastA.localeCompare(lastB);
                                }
                                return sortOrder === 'desc' ? -cmp : cmp;
                            })
                            .map((user: User, uIdx: number) => {
                                const maxConcurrentWosForUser = Math.max(
                                    1,
                                    ...(timeSlots || []).map(time => {
                                        return (scheduledWOs || []).filter((wo: WorkOrderSync) => {
                                            if (wo.assignedToId !== user.userOrgId) return false;
                                            const woDate = safeParseDate(wo.startDate);
                                            if (!woDate) return false;
                                            if (activeView === 'Day') {
                                                const stepMinutes = scheduleConfig?.timeGranularity === '15m' ? 15 : scheduleConfig?.timeGranularity === '30m' ? 30 : 60;
                                                const slotStart = time.getTime();
                                                const slotEnd = slotStart + stepMinutes * 60 * 1000;
                                                return woDate.getTime() >= slotStart && woDate.getTime() < slotEnd;
                                            }
                                            return isSameDay(woDate, time);
                                        }).length;
                                    })
                                );
                                const userRowMinHeight = Math.max(64, maxConcurrentWosForUser * 48 + 10);

                                return (
                                    <div
                                        key={user.userOrgId || user.id || `user-${uIdx}`}
                                        className="flex border-b border-gray-50 last:border-0 group"
                                        style={{ minHeight: `${userRowMinHeight}px` }}
                                    >
                                        <div className="sticky left-0 w-[220px] shrink-0 px-3 py-2.5 border-r border-border flex items-center justify-between gap-2 transition-colors z-20 scheduler-sidebar-bg scheduler-sidebar-bg-hover scheduler-sidebar-shadow">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <div className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-xs font-bold bg-[#EFF6FF] text-[#2563EB] border border-blue-100/80 shadow-sm uppercase">
                                                    {(user.name?.trim() || '?')[0]?.toUpperCase() || '?'}
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5 mb-0.5">
                                                        <div className="text-[13px] font-bold text-slate-800 tracking-tight leading-none truncate">{user.name || 'Unnamed Technician'}</div>
                                                        {(user.isActive === false || user.status === 'Inactive') && (
                                                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-50 text-rose-600 border border-rose-200 leading-none shrink-0">
                                                                Inactive
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="text-[11px] font-medium text-muted-foreground leading-none truncate">{user.roleName || 'Technician'}</div>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                {(() => {
                                                    const techWos = (scheduledWOs || []).filter((w: any) => {
                                                        if (w.assignedToId !== user.userOrgId) return false;
                                                        const d = safeParseDate(w.startDate);
                                                        if (!d) return false;
                                                        if (activeView === 'Day') return isSameDay(d, currentDate);
                                                        return true; // Week & Month queries are already scoped to the active window
                                                    });
                                                    const techHours = Number(
                                                        techWos.reduce((acc: number, w: any) => acc + (Number(w.estimatedHours) || 1), 0).toFixed(1)
                                                    );

                                                    let dailyMaxHours = scheduleConfig?.defaultDailyHours || 8;
                                                    if (user.shift && user.shift.startTime && user.shift.endTime) {
                                                        const startH = parseInt(user.shift.startTime.split(':')[0]) || 9;
                                                        const endH = parseInt(user.shift.endTime.split(':')[0]) || 17;
                                                        dailyMaxHours = Math.max(1, endH >= startH ? endH - startH : 24 - startH + endH);
                                                    }

                                                    const workDays = Array.isArray(user.shift?.workDays) ? user.shift.workDays : [1, 2, 3, 4, 5];
                                                    const isDayOff = activeView === 'Day' && user.shift && !workDays.includes(currentDate.getDay());
                                                    const maxHours =
                                                        activeView === 'Day'
                                                            ? (isDayOff ? 0 : dailyMaxHours)
                                                            : activeView === 'Week'
                                                                ? dailyMaxHours * Math.max(1, workDays.length)
                                                                : dailyMaxHours * Math.max(1, workDays.length) * 4;

                                                    const isOverCapacity = techHours > maxHours;

                                                    return (
                                                        <>
                                                            <span className={cn(
                                                                "text-xs font-bold whitespace-nowrap shrink-0",
                                                                isOverCapacity ? "text-red-600" : "text-amber-600"
                                                            )}>
                                                                {techHours}h / {maxHours}h
                                                            </span>
                                                            <div className={cn(
                                                                "w-[16px] h-[16px] rounded-full border-2 bg-card shrink-0",
                                                                isOverCapacity ? "border-red-500" : "border-slate-300"
                                                            )} />
                                                        </>
                                                    );
                                                })()}
                                            </div>
                                        </div>
                                        <div
                                            className="flex-1 flex relative"
                                            style={{ minHeight: `${userRowMinHeight}px` }}
                                        >
                                            {(timeSlots || []).map(time => {
                                                const slotId = `${user.userOrgId}-${time.toISOString()}`;

                                                let isOffHour = false;
                                                if (user.shift) {
                                                    const dayOfWeek = time.getDay();
                                                    const workDays = Array.isArray(user.shift.workDays) ? user.shift.workDays : [1, 2, 3, 4, 5];
                                                    if (!workDays.includes(dayOfWeek)) {
                                                        isOffHour = true;
                                                    } else if (activeView === 'Day') {
                                                        const hour = time.getHours();
                                                        const startHour = parseInt(user.shift.startTime.split(':')[0]) || 9;
                                                        const endHour = parseInt(user.shift.endTime.split(':')[0]) || 17;

                                                        if (startHour <= endHour) {
                                                            // Normal daytime shift (e.g. 08:00 - 17:00)
                                                            if (hour < startHour || hour >= endHour) {
                                                                isOffHour = true;
                                                            }
                                                        } else {
                                                            // Night shift wrapping midnight (e.g. 22:00 - 06:00)
                                                            // Off-hours are strictly between the end of the shift and the start of the next
                                                            if (hour >= endHour && hour < startHour) {
                                                                isOffHour = true;
                                                            }
                                                        }
                                                    }
                                                }

                                                const wosInSlot = (scheduledWOs || []).filter((wo: WorkOrderSync) => {
                                                    if (wo.assignedToId !== user.userOrgId) return false;
                                                    const woDate = safeParseDate(wo.startDate);
                                                    if (!woDate) return false;
                                                    if (activeView === 'Day') {
                                                        const stepMinutes = scheduleConfig?.timeGranularity === '15m' ? 15 : scheduleConfig?.timeGranularity === '30m' ? 30 : 60;
                                                        const slotStart = time.getTime();
                                                        const slotEnd = slotStart + stepMinutes * 60 * 1000;
                                                        return woDate.getTime() >= slotStart && woDate.getTime() < slotEnd;
                                                    }
                                                    return isSameDay(woDate, time);
                                                });

                                                return (
                                                    <DroppableSlot key={slotId} slotId={slotId} userId={user.userOrgId} time={time} isOffHour={isOffHour}>
                                                        {(wosInSlot || []).map((wo: WorkOrderSync, idx: number) => (
                                                            <TimelineCard
                                                                key={`wo-${wo.id || 'temp'}-${idx}`}
                                                                wo={wo}
                                                                onClick={() => setSelectedWo(wo)}
                                                                onEdit={() => setEditingWo(wo)}
                                                                tagConfig={tagConfig}
                                                                hasConflict={wosInSlot.length > 1}
                                                                activeView={activeView}
                                                                slotIndex={idx}
                                                                slotTotal={wosInSlot.length}
                                                                locationName={(wo as any).locationName || (wo as any).location?.name || locationsMap.get(wo.locationId)}
                                                                stepMinutes={scheduleConfig?.timeGranularity === '15m' ? 15 : scheduleConfig?.timeGranularity === '30m' ? 30 : 60}
                                                            />
                                                        ))}
                                                    </DroppableSlot>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })}
                    </div>
                </div>
            </div>
        </section>
    );
};

// ─── Shift Dropdown ───────────────────────────────────────────────────────────
function ShiftDropdown({ shifts, shiftFilter, setShiftFilter }: {
    shifts: Shift[];
    shiftFilter: string;
    setShiftFilter: (id: string) => void;
}) {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    const navigate = useNavigate();

    useEffect(() => {
        const handler = (e: MouseEvent | TouchEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
        };
        if (open) {
            document.addEventListener('mousedown', handler);
            document.addEventListener('touchstart', handler);
        }
        return () => {
            document.removeEventListener('mousedown', handler);
            document.removeEventListener('touchstart', handler);
        };
    }, [open]);

    const activeShift = (shifts || []).find(s => s.id === shiftFilter);

    return (
        <div ref={ref} className="relative">
            <button
                onClick={() => setOpen(!open)}
                className={cn(
                    "flex items-center gap-1.5 px-2.5 py-1.5 bg-purple-50/50 border rounded-xl text-xs font-bold shadow-sm transition-all active:scale-95 whitespace-nowrap",
                    shiftFilter || open
                        ? "border-purple-300 text-purple-700 bg-purple-100/50"
                        : "border-purple-100 text-purple-600 hover:border-purple-200 hover:bg-purple-50"
                )}
            >
                <span>Shift: {activeShift?.name || 'All'}</span>
                <ChevronDown className={cn("w-3.5 h-3.5 transition-transform duration-200", open && "rotate-180", shiftFilter || open ? "text-purple-600" : "text-purple-400")} />
            </button>
            {open && (
                <div className="absolute top-full left-0 mt-2 min-w-[200px] bg-card border border-gray-100 rounded-2xl shadow-2xl z-[70] overflow-hidden animate-in fade-in zoom-in slide-in-from-top-2 duration-200 p-2">
                    {(shifts || []).length === 0 ? (
                        <div className="flex flex-col items-center gap-3 px-4 py-5">
                            <p className="text-[13px] font-bold text-muted-foreground text-center">No shifts configured</p>
                            <button
                                onClick={() => { setOpen(false); navigate('/shifts'); }}
                                className="w-full px-4 py-2.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-xl text-[14px] font-black transition-all active:scale-95"
                            >
                                Set up shifts
                            </button>
                        </div>
                    ) : (
                        <>
                            <button
                                onClick={() => { setShiftFilter(''); setOpen(false); }}
                                className={cn(
                                    "w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-[14px] font-bold transition-all",
                                    !shiftFilter ? "bg-muted/50 text-primary" : "text-muted-foreground hover:bg-muted/50 hover:text-slate-800"
                                )}
                            >
                                {!shiftFilter ? <Check className="w-4 h-4 text-primary" /> : <div className="w-4" />}
                                All Shifts
                            </button>
                            {(shifts || []).map(shift => (
                                <button
                                    key={shift.id}
                                    onClick={() => { setShiftFilter(shift.id); setOpen(false); }}
                                    className={cn(
                                        "w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-[14px] font-bold transition-all",
                                        shiftFilter === shift.id ? "bg-muted/50 text-primary" : "text-muted-foreground hover:bg-muted/50 hover:text-slate-800"
                                    )}
                                >
                                    {shiftFilter === shift.id ? <Check className="w-4 h-4 text-primary" /> : <div className="w-4" />}
                                    <span
                                        className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                                        style={{ backgroundColor: shift.color || '#6366f1' }}
                                    />
                                    {shift.name}
                                </button>
                            ))}
                            <div className="h-px bg-slate-100 my-1 mx-2" />
                            <button
                                onClick={() => { setOpen(false); navigate('/shifts'); }}
                                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-bold text-primary hover:bg-primary/5 transition-all"
                            >
                                <Plus className="w-4 h-4" />
                                Manage Shifts
                            </button>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

// --- Sort Dropdown ------------------------------------------------------------
function SortDropdown({ sortField, setSortField, sortOrder, setSortOrder }: {
    sortField: 'firstName' | 'lastName';
    setSortField: (f: 'firstName' | 'lastName') => void;
    sortOrder: 'asc' | 'desc';
    setSortOrder: (o: 'asc' | 'desc') => void;
}) {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const handler = (e: MouseEvent | TouchEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
        };
        if (open) {
            document.addEventListener('mousedown', handler);
            document.addEventListener('touchstart', handler);
        }
        return () => {
            document.removeEventListener('mousedown', handler);
            document.removeEventListener('touchstart', handler);
        };
    }, [open]);

    const label = sortField === 'firstName' ? 'First name' : 'Last name';
    const OrderIcon = sortOrder === 'asc' ? ArrowUp : ArrowDown;

    return (
        <div ref={ref} className="relative">
            <button
                onClick={() => setOpen(!open)}
                className={cn(
                    "flex items-center gap-1.5 px-2.5 py-1.5 bg-emerald-50/50 border rounded-xl text-xs font-bold shadow-sm transition-all active:scale-95 whitespace-nowrap",
                    open
                        ? "border-emerald-300 text-emerald-700 bg-emerald-100/50"
                        : "border-emerald-100 text-emerald-600 hover:border-emerald-200 hover:bg-emerald-50"
                )}
            >
                <span>Sort by: {label}</span>
                <OrderIcon className="w-3.5 h-3.5 text-emerald-500" />
            </button>
            {open && (
                <div className="absolute top-full right-0 mt-2 w-52 bg-card border border-gray-100 rounded-2xl shadow-2xl z-[70] overflow-hidden animate-in fade-in zoom-in slide-in-from-top-2 duration-200 p-2">
                    {(['firstName', 'lastName'] as const).map(field => {
                        const isActive = sortField === field;
                        const fieldLabel = field === 'firstName' ? 'First name' : 'Last name';
                        return (
                            <button
                                key={field}
                                onClick={() => {
                                    if (isActive) {
                                        setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                                    } else {
                                        setSortField(field);
                                        setSortOrder('asc');
                                    }
                                    setOpen(false);
                                }}
                                className={cn(
                                    "w-full flex items-center justify-between px-4 py-3 rounded-xl text-[14px] font-bold transition-all",
                                    isActive ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted/50 hover:text-slate-800"
                                )}
                            >
                                <span>{isActive ? `${fieldLabel}: ${sortOrder === 'asc' ? 'A\u2013Z' : 'Z\u2013A'}` : fieldLabel}</span>
                                {isActive
                                    ? (sortOrder === 'asc' ? <ArrowUp className="w-4 h-4" /> : <ArrowDown className="w-4 h-4" />)
                                    : <div className="w-4" />}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

// --- User Filter Dropdown -----------------------------------------------------
function UserFilterDropdown({ users, userFilter, setUserFilter, includeDeactivated }: {
    users: User[];
    userFilter: string;
    setUserFilter: (id: string) => void;
    includeDeactivated?: boolean;
}) {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const ref = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        const handler = (e: MouseEvent | TouchEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
        };
        if (open) {
            document.addEventListener('mousedown', handler);
            document.addEventListener('touchstart', handler);
            setTimeout(() => inputRef.current?.focus(), 50);
        } else {
            setSearch('');
        }
        return () => {
            document.removeEventListener('mousedown', handler);
            document.removeEventListener('touchstart', handler);
        };
    }, [open]);

    const activeUser = (users || []).find((u: any) => (u.userOrgId || u.id) === userFilter);
    const getDisplayName = (u: any) => {
        if (!u) return 'Unknown';
        if (u.firstName || u.lastName) return `${u.firstName || ''} ${u.lastName || ''}`.trim() || 'Unknown';
        return u.name || 'Unknown';
    };
    const activeLabel = activeUser ? getDisplayName(activeUser) : 'All';

    const filtered = (users || []).filter((u: any) => {
        if (!includeDeactivated && (u.isActive === false || u.status === 'Inactive')) {
            return false;
        }
        const name = (u.firstName || u.lastName)
            ? `${u.firstName || ''} ${u.lastName || ''}`.toLowerCase()
            : (u.name || '').toLowerCase();
        return !search || name.includes(search.toLowerCase());
    });

    const getInitial = (u: any) => {
        const first = u?.firstName || (u?.name || '').split(' ')[0] || '';
        return first.charAt(0).toUpperCase() || '?';
    };

    const getFullName = (u: any) => getDisplayName(u);

    return (
        <div ref={ref} className="relative">
            <button
                onClick={() => setOpen(!open)}
                className={cn(
                    "flex items-center gap-1.5 px-2.5 py-1.5 bg-indigo-50/50 border rounded-xl text-xs font-bold shadow-sm transition-all active:scale-95 whitespace-nowrap",
                    userFilter || open
                        ? "border-indigo-300 text-indigo-700 bg-indigo-100/50"
                        : "border-indigo-100 text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50"
                )}
            >
                <Users2 className="w-3.5 h-3.5 text-indigo-500" />
                <span>{activeLabel}</span>
                <ChevronDown className={cn("w-3.5 h-3.5 transition-transform duration-200", open && "rotate-180", userFilter || open ? "text-indigo-600" : "text-indigo-400")} />
            </button>
            {open && (
                <div className="absolute top-full left-0 mt-2 w-[260px] bg-card border border-gray-100 rounded-2xl shadow-2xl z-[70] overflow-hidden animate-in fade-in zoom-in slide-in-from-top-2 duration-200">
                    {/* Search bar */}
                    <div className="p-3 border-b border-gray-100">
                        <div className="flex items-center gap-2 px-3 py-2 bg-muted/50 rounded-xl">
                            <svg className="w-4 h-4 text-slate-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
                            </svg>
                            <input
                                ref={inputRef}
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                placeholder="Search"
                                className="flex-1 bg-transparent text-[13px] font-bold text-foreground outline-none placeholder:text-slate-400"
                            />
                        </div>
                    </div>
                    {/* List */}
                    <div className="max-h-64 overflow-y-auto p-2">
                        {/* All option */}
                        {!search && (
                            <button
                                onClick={() => { setUserFilter(''); setOpen(false); }}
                                className={cn(
                                    "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[14px] font-bold transition-all",
                                    !userFilter ? "bg-muted/50 text-primary" : "text-muted-foreground hover:bg-muted/50 hover:text-slate-800"
                                )}
                            >
                                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                                    <Users2 className="w-4 h-4 text-primary" />
                                </div>
                                All
                            </button>
                        )}
                        {(filtered || []).length === 0 ? (
                            <p className="text-center text-[12px] font-bold text-slate-400 py-4">No members found</p>
                        ) : (
                            (filtered || []).map((u: any) => {
                                const uid = u.userOrgId || u.id;
                                const initial = getInitial(u);
                                const name = getFullName(u);
                                const isActive = userFilter === uid;
                                // Generate a stable color from the first letter
                                const colors = ['#6366f1', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#3b82f6', '#f97316'];
                                const colorIndex = (initial.charCodeAt(0) || 0) % colors.length;
                                const bg = colors[colorIndex];
                                return (
                                    <button
                                        key={uid}
                                        onClick={() => { setUserFilter(uid); setOpen(false); }}
                                        className={cn(
                                            "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[14px] font-bold transition-all",
                                            isActive ? "bg-muted/50 text-primary" : "text-foreground hover:bg-muted/50"
                                        )}
                                    >
                                        <div
                                            className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-white text-[13px] font-black"
                                            style={{ backgroundColor: bg + '33', color: bg }}
                                        >
                                            {initial}
                                        </div>
                                        <div className="flex-1 text-left flex items-center justify-between">
                                            <span>{name}</span>
                                            {(u.isActive === false || u.status === 'Inactive') && (
                                                <span className="text-[10px] font-bold text-rose-500 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-100">
                                                    Inactive
                                                </span>
                                            )}
                                        </div>
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
