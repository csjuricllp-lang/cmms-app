import React, { useState, useMemo } from 'react';
import {
    Calendar,
    Clock,
    Users,
    Activity,
    Download,
    Printer,
    Wrench,
    ArrowRight,
    Calculator
} from 'lucide-react';
import { cn } from '../lib/utils';
import type { PMSchedule, Asset, User, Team, Category } from '../types';
import { PM_FREQUENCY_LABEL, pmCalendarRule, pmFrequencyCode } from '../lib/pmRecurrence';

interface PMPlanViewProps {
    schedules: PMSchedule[];
    assets: Asset[];
    users: User[];
    teams?: Team[];
    categories?: Category[];
    onNavigateToMaster: () => void;
    onNavigateToCalendar: () => void;
}

export const PMPlanView: React.FC<PMPlanViewProps> = ({
    schedules = [],
    assets = [],
    users = [],
    teams = [],
    categories = [],
    onNavigateToMaster,
    onNavigateToCalendar
}) => {
    // -------------------------------------------------------------
    // Working Days Parameters (Defaults: 24 days/month, 12 months = 288 days/year)
    // -------------------------------------------------------------
    const [workingDaysPerMonth, setWorkingDaysPerMonth] = useState<number>(24);
    const [monthsPerYear, setMonthsPerYear] = useState<number>(12);

    // Interactive Custom Machine Simulator Row
    const [customMachineCount, setCustomMachineCount] = useState<number>(assets.length > 0 ? assets.length : 29);

    // Single-Machine Estimator Activities & Duration Inputs
    const [machineEstimatorActivities, setMachineEstimatorActivities] = useState<{ [freq: string]: number }>({
        Daily: 1,
        Weekly: 2,
        Monthly: 2,
        Quarterly: 1,
        'Half-yearly': 1,
        Yearly: 1
    });

    const [machineEstimatorHours, setMachineEstimatorHours] = useState<{ [freq: string]: number }>({
        Daily: 0.2,        // 12 mins (per workbook rule: D & W = 0.2h)
        Weekly: 0.2,       // 12 mins
        Monthly: 1.0,      // 1 hour
        Quarterly: 1.0,    // 1 hour
        'Half-yearly': 2.0, // 2 hours
        Yearly: 3.0        // 3 hours
    });

    const workingDaysPerYear = useMemo(() => {
        const safeDays = Math.max(1, workingDaysPerMonth || 24);
        const safeMonths = Math.max(1, monthsPerYear || 12);
        return safeDays * safeMonths;
    }, [workingDaysPerMonth, monthsPerYear]);

    // Active PMs from Live Database
    const activeSchedules = useMemo(() => {
        return (schedules || []).filter(s => s.status === 'ACTIVE' || s.isActive !== false);
    }, [schedules]);

    // Helpers to extract accurate Frequency, Duration, and Responsibility from live database PM records
    const getScheduleFrequency = (s: PMSchedule): 'Daily' | 'Weekly' | 'Monthly' | 'Quarterly' | 'Half-yearly' | 'Yearly' => {
        // 1. Direct frequencyType & frequencyValue from database
        const code = pmFrequencyCode(s);
        if (code) return PM_FREQUENCY_LABEL[code];

        // 2. Fallback to Plant Code convention: e.g. 1_PMT_D_1, 2_PMT_W_1, 5_PMT_W_1
        const nameCode = (s.name || s.woTitle || '').match(/PM[THU]?_([DWMQHY])/i);
        if (nameCode) {
            const c = nameCode[1].toUpperCase();
            if (c === 'D') return 'Daily';
            if (c === 'W') return 'Weekly';
            if (c === 'M') return 'Monthly';
            if (c === 'Q') return 'Quarterly';
            if (c === 'H') return 'Half-yearly';
            if (c === 'Y') return 'Yearly';
        }

        // 3. Fallback to descriptive text matching
        const text = ((s as any).frequency || s.description || s.woDescription || '').toLowerCase();
        if (text.includes('daily') || text.includes('cadence: daily') || text.includes('frequency: daily')) return 'Daily';
        if (text.includes('weekly') || text.includes('cadence: weekly')) return 'Weekly';
        if (text.includes('quarter') || text.includes('cadence: quarterly')) return 'Quarterly';
        if (text.includes('half-year') || text.includes('semi-annual') || text.includes('half yearly')) return 'Half-yearly';
        if (text.includes('yearly') || text.includes('annual')) return 'Yearly';
        return 'Monthly';
    };

    const getScheduleDurationHours = (s: PMSchedule): number => {
        if (s.durationHours !== undefined && s.durationHours !== null && !isNaN(Number(s.durationHours))) {
            return Math.max(0.05, Number(s.durationHours));
        }
        const fullText = (s.description || '') + ' ' + (s.woDescription || '') + ' ' + ((s as any).estTime || '');
        const matchH = fullText.match(/EST\.?\s*TIME[^:]*:\s*(\d+(?:\.\d+)?)\s*h/i) || fullText.match(/(\d+(?:\.\d+)?)\s*h(?:our|r)?s?/i);
        if (matchH) return parseFloat(matchH[1]);
        const matchM = fullText.match(/EST\.?\s*TIME[^:]*:\s*(\d+)\s*m/i) || fullText.match(/(\d+)\s*m(?:in|inute)?s?/i);
        if (matchM) return parseInt(matchM[1], 10) / 60;

        const freq = getScheduleFrequency(s);
        if (freq === 'Daily' || freq === 'Weekly') return 0.2; // 12 mins standard
        if (freq === 'Monthly' || freq === 'Quarterly') return 1.0;
        if (freq === 'Half-yearly') return 2.0;
        if (freq === 'Yearly') return 3.0;
        return 1.0;
    };

    const getScheduleWho = (s: PMSchedule): 'OPERATOR' | 'MAINT' | 'EXTERNAL' => {
        const fullText = (s.description || '') + ' ' + (s.woDescription || '');
        const matchWho = fullText.match(/WHO:\s*([A-Za-z]+)/i);
        if (matchWho) {
            const w = matchWho[1].toUpperCase();
            if (w === 'OPERATOR' || w === 'OWNER') return 'OPERATOR';
            if (w === 'EXTERNAL' || w === 'VENDOR' || w === 'EXTERIOR') return 'EXTERNAL';
            return 'MAINT';
        }
        const teamName = ((s as any).team?.name || (s as any).assignedTeam || '').toLowerCase();
        if (teamName.includes('operator') || teamName.includes('autonomous')) return 'OPERATOR';
        if (teamName.includes('vendor') || teamName.includes('contractor') || teamName.includes('exterior')) return 'EXTERNAL';

        const freq = getScheduleFrequency(s);
        if (freq === 'Daily' && !s.assignedToId) return 'OPERATOR';
        return 'MAINT';
    };

    // -------------------------------------------------------------
    // Live Plan from Active PMs in the CMMS
    // -------------------------------------------------------------
    const liveDepartmentMetrics = useMemo(() => {
        let opActivities = 0;
        let opHours = 0;

        let maintActivities = 0;
        let maintHours = 0;

        let extActivities = 0;
        let extHours = 0;

        activeSchedules.forEach(schedule => {
            const durationHours = getScheduleDurationHours(schedule);
            const freq = getScheduleFrequency(schedule);

            // Frequency Multiplier per Year
            let annualMultiplier = 12; // default monthly
            if (freq === 'Daily') {
                annualMultiplier = workingDaysPerYear;
            } else if (freq === 'Weekly') {
                annualMultiplier = 52;
            } else if (freq === 'Monthly') {
                annualMultiplier = 12;
            } else if (freq === 'Quarterly') {
                annualMultiplier = 4;
            } else if (freq === 'Half-yearly') {
                annualMultiplier = 2;
            } else if (freq === 'Yearly') {
                annualMultiplier = 1;
            }
            // Repeats per year follow the real interval ("every 2 weeks" = 26, not 52).
            const rule = pmCalendarRule(schedule);
            if (rule) {
                if (rule.unit === 'DAYS') annualMultiplier = workingDaysPerYear / rule.value;
                else if (rule.unit === 'WEEKS') annualMultiplier = 52 / rule.value;
                else if (rule.unit === 'MONTHS') annualMultiplier = 12 / rule.value;
                else annualMultiplier = 1 / rule.value;
            }

            const who = getScheduleWho(schedule);
            if (who === 'OPERATOR') {
                opActivities += annualMultiplier;
                opHours += annualMultiplier * durationHours;
            } else if (who === 'EXTERNAL') {
                extActivities += annualMultiplier;
                extHours += annualMultiplier * durationHours;
            } else {
                maintActivities += annualMultiplier;
                maintHours += annualMultiplier * durationHours;
            }
        });

        const opJobsPerDay = workingDaysPerYear > 0 ? (opActivities / workingDaysPerYear) : 0;
        const opHoursPerDay = workingDaysPerYear > 0 ? (opHours / workingDaysPerYear) : 0;

        const maintJobsPerDay = workingDaysPerYear > 0 ? (maintActivities / workingDaysPerYear) : 0;
        const maintHoursPerDay = workingDaysPerYear > 0 ? (maintHours / workingDaysPerYear) : 0;

        const extJobsPerDay = workingDaysPerYear > 0 ? (extActivities / workingDaysPerYear) : 0;
        const extHoursPerDay = workingDaysPerYear > 0 ? (extHours / workingDaysPerYear) : 0;

        const totalActivities = opActivities + maintActivities + extActivities;
        const totalHours = opHours + maintHours + extHours;
        const totalJobsPerDay = workingDaysPerYear > 0 ? (totalActivities / workingDaysPerYear) : 0;
        const totalHoursPerDay = workingDaysPerYear > 0 ? (totalHours / workingDaysPerYear) : 0;

        // Technician Headcount = Maintenance Hours Per Day / 8.0 hr work shift
        const maintFTE = maintHoursPerDay / 8.0;

        return {
            operator: {
                activities: opActivities,
                hours: Math.round(opHours),
                jobsPerDay: opJobsPerDay.toFixed(2),
                hoursPerDay: opHoursPerDay.toFixed(1)
            },
            maint: {
                activities: maintActivities,
                hours: Math.round(maintHours),
                jobsPerDay: maintJobsPerDay.toFixed(2),
                hoursPerDay: maintHoursPerDay.toFixed(1)
            },
            exterior: {
                activities: extActivities,
                hours: Math.round(extHours),
                jobsPerDay: extJobsPerDay.toFixed(2),
                hoursPerDay: extHoursPerDay.toFixed(1)
            },
            total: {
                activities: totalActivities,
                hours: Math.round(totalHours),
                jobsPerDay: totalJobsPerDay.toFixed(2),
                hoursPerDay: totalHoursPerDay.toFixed(1)
            },
            maintFTE: maintFTE.toFixed(2),
            operatorHoursPerDay: opHoursPerDay.toFixed(1)
        };
    }, [activeSchedules, workingDaysPerYear]);

    // -------------------------------------------------------------
    // Section 3: Frequency Distribution Sizing
    // -------------------------------------------------------------
    const frequencyDistribution = useMemo(() => {
        const counts = {
            Daily: 0,
            Weekly: 0,
            Monthly: 0,
            Quarterly: 0,
            'Half-yearly': 0,
            Yearly: 0
        };

        activeSchedules.forEach(s => {
            const freq = getScheduleFrequency(s);
            counts[freq]++;
        });

        const total = activeSchedules.length || 1;

        return [
            { label: 'Daily', count: counts.Daily, pct: Math.round((counts.Daily / total) * 100), color: '#507fe6', bg: 'bg-[#507fe6]' },
            { label: 'Weekly', count: counts.Weekly, pct: Math.round((counts.Weekly / total) * 100), color: '#539b5c', bg: 'bg-[#539b5c]' },
            { label: 'Monthly', count: counts.Monthly, pct: Math.round((counts.Monthly / total) * 100), color: '#dd903a', bg: 'bg-[#dd903a]' },
            { label: 'Quarterly', count: counts.Quarterly, pct: Math.round((counts.Quarterly / total) * 100), color: '#8460ee', bg: 'bg-[#8460ee]' },
            { label: 'Half-yearly', count: counts['Half-yearly'], pct: Math.round((counts['Half-yearly'] / total) * 100), color: '#54a1a2', bg: 'bg-[#54a1a2]' },
            { label: 'Yearly', count: counts.Yearly, pct: Math.round((counts.Yearly / total) * 100), color: '#ce5352', bg: 'bg-[#ce5352]' }
        ];
    }, [activeSchedules]);

    // -------------------------------------------------------------
    // Single-Machine Estimations
    // -------------------------------------------------------------
    const singleMachineEstimations = useMemo(() => {
        const rates = [
            { freq: 'Daily', mult: workingDaysPerYear, defaultH: 0.2 },
            { freq: 'Weekly', mult: 52, defaultH: 0.2 },
            { freq: 'Monthly', mult: 12, defaultH: 1.0 },
            { freq: 'Quarterly', mult: 4, defaultH: 1.0 },
            { freq: 'Half-yearly', mult: 2, defaultH: 2.0 },
            { freq: 'Yearly', mult: 1, defaultH: 3.0 }
        ];

        let totalAnnualHours = 0;

        const rows = rates.map(r => {
            const userActivities = machineEstimatorActivities[r.freq] ?? 1;
            const userHours = machineEstimatorHours[r.freq] ?? r.defaultH;
            const perYearActivities = userActivities * r.mult;
            const hoursPerYear = parseFloat((perYearActivities * userHours).toFixed(1));
            totalAnnualHours += hoursPerYear;

            return {
                freq: r.freq,
                activities: userActivities,
                hoursPerActivity: userHours,
                perYearActivities,
                hoursPerYear
            };
        });

        return { rows, totalAnnualHours: parseFloat(totalAnnualHours.toFixed(1)) };
    }, [workingDaysPerYear, machineEstimatorActivities, machineEstimatorHours]);

    // -------------------------------------------------------------
    // Fleet-Wide Sizing & Capacity Calculations
    // -------------------------------------------------------------
    const fleetEstimations = useMemo(() => {
        const machineCount = Math.max(1, customMachineCount || 1);

        let totalOperatorFleetHours = 0;
        let totalMaintFleetHours = 0;
        let totalFleetActivities = 0;

        const rows = singleMachineEstimations.rows.map(r => {
            const isOperator = r.freq === 'Daily' || r.freq === 'Weekly';
            const fleetAnnualActivities = r.perYearActivities * machineCount;
            const fleetAnnualHours = parseFloat((r.hoursPerYear * machineCount).toFixed(1));

            totalFleetActivities += fleetAnnualActivities;
            if (isOperator) {
                totalOperatorFleetHours += fleetAnnualHours;
            } else {
                totalMaintFleetHours += fleetAnnualHours;
            }

            return {
                ...r,
                isOperator,
                fleetAnnualActivities,
                fleetAnnualHours
            };
        });

        const totalFleetHours = parseFloat((totalOperatorFleetHours + totalMaintFleetHours).toFixed(1));
        const totalJobsPerDay = workingDaysPerYear > 0 ? (totalFleetActivities / workingDaysPerYear) : 0;
        const totalHoursPerDay = workingDaysPerYear > 0 ? (totalFleetHours / workingDaysPerYear) : 0;
        const maintHoursPerDay = workingDaysPerYear > 0 ? (totalMaintFleetHours / workingDaysPerYear) : 0;
        const operatorHoursPerDay = workingDaysPerYear > 0 ? (totalOperatorFleetHours / workingDaysPerYear) : 0;
        const maintFTE = maintHoursPerDay / 8.0;

        return {
            machineCount,
            rows,
            totalFleetActivities,
            totalFleetHours,
            totalOperatorFleetHours: parseFloat(totalOperatorFleetHours.toFixed(1)),
            totalMaintFleetHours: parseFloat(totalMaintFleetHours.toFixed(1)),
            totalJobsPerDay: totalJobsPerDay.toFixed(2),
            totalHoursPerDay: totalHoursPerDay.toFixed(1),
            maintHoursPerDay: maintHoursPerDay.toFixed(1),
            operatorHoursPerDay: operatorHoursPerDay.toFixed(1),
            maintFTE: maintFTE.toFixed(2)
        };
    }, [singleMachineEstimations, customMachineCount, workingDaysPerYear]);

    // Handle CSV Export
    const handleExportCSV = () => {
        let csv = 'SECTION 1: LIVE PLAN FROM ACTIVE PMS\n';
        csv += 'DEPARTMENT,PM ACTIVITIES/YEAR,HOURS/YEAR,JOBS/PER WORKING DAY,HOURS/PER WORKING DAY\n';
        csv += `User Department,${liveDepartmentMetrics.operator.activities},${liveDepartmentMetrics.operator.hours},${liveDepartmentMetrics.operator.jobsPerDay},${liveDepartmentMetrics.operator.hoursPerDay}\n`;
        csv += `Maintenance,${liveDepartmentMetrics.maint.activities},${liveDepartmentMetrics.maint.hours},${liveDepartmentMetrics.maint.jobsPerDay},${liveDepartmentMetrics.maint.hoursPerDay}\n`;
        csv += `External,${liveDepartmentMetrics.exterior.activities},${liveDepartmentMetrics.exterior.hours},${liveDepartmentMetrics.exterior.jobsPerDay},${liveDepartmentMetrics.exterior.hoursPerDay}\n`;
        csv += `TOTAL,${liveDepartmentMetrics.total.activities},${liveDepartmentMetrics.total.hours},${liveDepartmentMetrics.total.jobsPerDay},${liveDepartmentMetrics.total.hoursPerDay}\n`;

        csv += '\nSECTION 2: ANNUAL ESTIMATIONS FOR ONE MACHINE & FLEET\n';
        csv += 'FREQUENCY,ACTIVITIES/MACHINE,HOURS/CHECK,PER 1 YEAR,HOURS/YEAR,FLEET JOBS/YR,FLEET HRS/YR\n';
        fleetEstimations.rows.forEach(r => {
            csv += `${r.freq},${r.activities},${r.hoursPerActivity},${r.perYearActivities},${r.hoursPerYear},${r.fleetAnnualActivities},${r.fleetAnnualHours}\n`;
        });
        csv += `TOTAL,,,${singleMachineEstimations.rows.reduce((sum, r) => sum + r.perYearActivities, 0)},${singleMachineEstimations.totalAnnualHours},${fleetEstimations.totalFleetActivities},${fleetEstimations.totalFleetHours}\n`;

        csv += '\nSECTION 3: ACTIVE PMS FREQUENCY DISTRIBUTION\n';
        csv += 'FREQUENCY,ACTIVE PMS,PERCENTAGE\n';
        frequencyDistribution.forEach(f => {
            csv += `${f.label},${f.count},${f.pct}%\n`;
        });

        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `PM_Workload_Capacity_Plan_${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="flex-1 min-h-0 bg-transparent flex flex-col overflow-y-auto custom-scrollbar p-2 sm:p-3 space-y-2.5">
            {/* ------------------------------------------------------------- */}
            {/* Top Header Card & Parameters */}
            {/* ------------------------------------------------------------- */}
            <div className="bg-card border border-border rounded-xl px-3.5 py-2.5 shadow-xs shrink-0">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-2 border-b border-border/60">
                    <div>
                        <div className="flex items-center gap-2">
                            <h2 className="text-base font-black text-foreground tracking-tight">
                                Plan — workload & capacity
                            </h2>
                            <span className="px-2 py-0.5 rounded-full text-[10.5px] font-black bg-primary/10 text-primary border border-primary/20">
                                {activeSchedules.length} Active Protocols
                            </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5 max-w-4xl leading-snug">
                            <span className="font-semibold text-foreground">What "daily activities" means:</span> work activities ×
                            <span className="font-bold text-foreground mx-1">{workingDaysPerMonth} working days</span> ×
                            <span className="font-bold text-foreground mx-1">{monthsPerYear} months</span> =
                            <span className="font-bold text-primary mx-1">{workingDaysPerYear}</span>.
                            It is the average number of PM jobs per working day; 0.8 = one job every 2nd working day; 0.1 = one job every 10 working days; 2.8 = two to three per day; M/W = 10% the operator who runs the machine / month. Q, half-year, yearly = MAINT maintenance team.
                        </p>
                    </div>

                    {/* Top Right Controls & Working Days Parameter Badges */}
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <div className="flex items-center gap-1.5 bg-muted/40 px-2.5 py-1 rounded-lg border border-border/60">
                            <span className="text-[11px] font-bold text-muted-foreground">Working days / month:</span>
                            <input
                                type="number"
                                min={1}
                                max={31}
                                value={workingDaysPerMonth}
                                onChange={e => setWorkingDaysPerMonth(Math.max(1, parseInt(e.target.value, 10) || 24))}
                                className="w-11 px-1 py-0.5 bg-card border border-border rounded text-xs font-black text-foreground text-center focus:outline-none focus:ring-1 focus:ring-primary"
                            />
                        </div>

                        <div className="flex items-center gap-1.5 bg-muted/40 px-2.5 py-1 rounded-lg border border-border/60">
                            <span className="text-[11px] font-bold text-muted-foreground">Months:</span>
                            <input
                                type="number"
                                min={1}
                                max={12}
                                value={monthsPerYear}
                                onChange={e => setMonthsPerYear(Math.max(1, parseInt(e.target.value, 10) || 12))}
                                className="w-10 px-1 py-0.5 bg-card border border-border rounded text-xs font-black text-foreground text-center focus:outline-none focus:ring-1 focus:ring-primary"
                            />
                        </div>

                        <button
                            type="button"
                            onClick={handleExportCSV}
                            className="flex items-center gap-1.5 px-2.5 py-1 bg-card hover:bg-muted border border-border rounded-lg text-xs font-bold text-foreground transition-all cursor-pointer shadow-2xs"
                            title="Export PM Workload Plan to CSV"
                        >
                            <Download className="w-3.5 h-3.5 text-muted-foreground" />
                            <span>Export CSV</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="flex items-center gap-1.5 px-2.5 py-1 bg-card hover:bg-muted border border-border rounded-lg text-xs font-bold text-foreground transition-all cursor-pointer shadow-2xs"
                            title="Print Workload Plan"
                        >
                            <Printer className="w-3.5 h-3.5 text-muted-foreground" />
                            <span>Print</span>
                        </button>
                    </div>
                </div>

                {/* Sub-bar Quick Links */}
                <div className="flex items-center justify-between pt-1.5 text-[11px] font-bold text-muted-foreground">
                    <div className="flex items-center gap-4">
                        <span>Plant Capacity Basis: <strong className="text-foreground">{workingDaysPerYear} Working Days / Year</strong></span>
                        <span className="hidden sm:inline text-border">•</span>
                        <span className="hidden sm:inline">Active Assets: <strong className="text-foreground">{assets.length || 29} machines</strong></span>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            onClick={onNavigateToMaster}
                            className="hover:text-primary transition-colors flex items-center gap-1 cursor-pointer"
                        >
                            <span>Master Register</span>
                            <ArrowRight className="w-3 h-3" />
                        </button>
                        <span className="text-border">•</span>
                        <button
                            onClick={onNavigateToCalendar}
                            className="hover:text-primary transition-colors flex items-center gap-1 cursor-pointer"
                        >
                            <span>Dispatch Calendar</span>
                            <ArrowRight className="w-3 h-3" />
                        </button>
                    </div>
                </div>
            </div>

            {/* ------------------------------------------------------------- */}
            {/* Section 1: Checklist Sizing & Plant Workload Calculator (Unified Organization Inputs) */}
            {/* ------------------------------------------------------------- */}
            <div className="bg-card border border-border rounded-xl px-3.5 py-2.5 shadow-xs shrink-0 space-y-2.5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pb-2 border-b border-border/60">
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="w-5 h-5 rounded-md bg-primary/10 text-primary flex items-center justify-center font-black text-[11px]">1</span>
                            <h3 className="text-sm font-black text-foreground flex items-center gap-2">
                                <span>Checklist sizing (DONT SMASH) — SCHEDULES are checklist items, not separate messages!</span>
                            </h3>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                            Ensure routine tasks are consolidated into comprehensive checklist protocols rather than fragmented schedules.
                        </p>
                    </div>

                    {/* Plant Fleet Size Controller */}
                    <div className="flex items-center gap-2 bg-muted/40 py-1 px-2.5 rounded-lg border border-border shrink-0">
                        <Calculator className="w-3.5 h-3.5 text-primary shrink-0" />
                        <span className="text-[11.5px] font-bold text-foreground">Machines in your plant:</span>
                        <input
                            type="number"
                            min={1}
                            max={500}
                            value={customMachineCount}
                            onChange={e => setCustomMachineCount(Math.max(1, parseInt(e.target.value, 10) || 1))}
                            className="w-14 px-1.5 py-0.5 bg-card border border-border rounded text-xs font-black text-primary text-center focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs"
                            title="Total number of operating machines in your plant"
                        />
                        {assets.length > 0 && customMachineCount !== assets.length && (
                            <button
                                type="button"
                                onClick={() => setCustomMachineCount(assets.length)}
                                className="text-[10px] font-bold text-primary hover:underline cursor-pointer"
                                title="Reset to your registered asset count"
                            >
                                Reset ({assets.length})
                            </button>
                        )}
                    </div>
                </div>

                {/* 4 Big Executive Answer KPI Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    <div className="bg-muted/30 border border-border/70 rounded-xl px-3 py-2 flex flex-col justify-between">
                        <div className="flex items-center justify-between text-muted-foreground">
                            <span className="text-[10.5px] font-bold uppercase tracking-wider">Annual Fleet Workload</span>
                            <Clock className="w-3.5 h-3.5 text-primary" />
                        </div>
                        <div className="mt-1">
                            <div className="text-lg font-black text-foreground tracking-tight leading-tight">
                                {fleetEstimations.totalFleetHours} <span className="text-xs font-bold text-muted-foreground">hrs / year</span>
                            </div>
                            <div className="text-[10px] font-semibold text-muted-foreground mt-0.5 flex items-center gap-2">
                                <span>{fleetEstimations.totalOperatorFleetHours}h Operator</span>
                                <span>•</span>
                                <span>{fleetEstimations.totalMaintFleetHours}h Tech</span>
                            </div>
                        </div>
                    </div>

                    <div className="bg-muted/30 border border-border/70 rounded-xl px-3 py-2 flex flex-col justify-between">
                        <div className="flex items-center justify-between text-muted-foreground">
                            <span className="text-[10.5px] font-bold uppercase tracking-wider">Daily Work Orders</span>
                            <Calendar className="w-3.5 h-3.5 text-sky-500" />
                        </div>
                        <div className="mt-1">
                            <div className="text-lg font-black text-foreground tracking-tight leading-tight">
                                {fleetEstimations.totalJobsPerDay} <span className="text-xs font-bold text-muted-foreground">jobs / day</span>
                            </div>
                            <div className="text-[10px] font-semibold text-muted-foreground mt-0.5">
                                Across {workingDaysPerYear} working days
                            </div>
                        </div>
                    </div>

                    <div className="bg-muted/30 border border-border/70 rounded-xl px-3 py-2 flex flex-col justify-between">
                        <div className="flex items-center justify-between text-muted-foreground">
                            <span className="text-[10.5px] font-bold uppercase tracking-wider">Technician Daily Load</span>
                            <Wrench className="w-3.5 h-3.5 text-emerald-500" />
                        </div>
                        <div className="mt-1">
                            <div className="text-lg font-black text-foreground tracking-tight leading-tight">
                                {fleetEstimations.maintHoursPerDay} <span className="text-xs font-bold text-muted-foreground">hrs / day</span>
                            </div>
                            <div className="text-[10px] font-semibold text-muted-foreground mt-0.5">
                                Monthly, Q, H &amp; Y overhauls
                            </div>
                        </div>
                    </div>

                    <div className="bg-muted/30 border border-border/70 rounded-xl px-3 py-2 flex flex-col justify-between">
                        <div className="flex items-center justify-between text-muted-foreground">
                            <span className="text-[10.5px] font-bold uppercase tracking-wider">Recommended Staffing</span>
                            <Users className="w-3.5 h-3.5 text-amber-500" />
                        </div>
                        <div className="mt-1">
                            <div className="text-lg font-black text-foreground tracking-tight leading-tight flex items-baseline gap-1.5">
                                <span>{fleetEstimations.maintFTE}</span>
                                <span className="text-xs font-bold text-muted-foreground">Technicians</span>
                            </div>
                            <div className="mt-0.5">
                                <span className={cn(
                                    "px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider",
                                    parseFloat(fleetEstimations.maintFTE) > 1.0
                                        ? "bg-amber-500/15 text-amber-600 border border-amber-500/30"
                                        : "bg-emerald-500/15 text-emerald-600 border border-emerald-500/30"
                                )}>
                                    {parseFloat(fleetEstimations.maintFTE) > 1.0 ? 'Requires 2+ Techs' : '1 Tech is Plenty'}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Split Grid: Left = Protocol Distribution, Right = Machine & Fleet Estimator Table */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-0">
                    {/* Left Column: Frequency Distribution Chart */}
                    <div className="lg:col-span-4 space-y-2.5 bg-muted/20 p-2.5 rounded-xl border border-border/60">
                        <div className="flex items-center justify-between pb-1 border-b border-border/40">
                            <span className="text-xs font-black text-foreground">
                                Active PMs by frequency ({activeSchedules.length} Total)
                            </span>
                            <span className="text-[11px] font-bold text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/30">Live Database</span>
                        </div>

                        <div className="space-y-3">
                            {frequencyDistribution.map(f => (
                                <div key={f.label} className="space-y-1">
                                    <div className="flex items-center justify-between text-xs">
                                        <div className="flex items-center gap-2">
                                            <span
                                                className="w-2.5 h-2.5 rounded-xs shrink-0"
                                                style={{ backgroundColor: f.color }}
                                            />
                                            <span className="font-bold text-foreground">{f.label}</span>
                                        </div>
                                        <div className="flex items-center gap-1.5 text-[11px] font-black text-muted-foreground">
                                            <span>{f.count}</span>
                                            <span>({f.pct}%)</span>
                                        </div>
                                    </div>

                                    {/* Horizontal Progress Bar */}
                                    <div className="h-1.5 w-full bg-muted/60 rounded-full overflow-hidden">
                                        <div
                                            className="h-full rounded-full transition-all duration-500"
                                            style={{
                                                width: `${Math.max(f.pct, f.count > 0 ? 4 : 0)}%`,
                                                backgroundColor: f.color
                                            }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Right Column: Routine Maintenance Configuration Table */}
                    <div className="lg:col-span-8 space-y-3">
                        <div className="flex items-center justify-between pb-1 border-b border-border/40">
                            <div>
                                <span className="text-xs font-black text-foreground">Annual estimations for one machine</span>
                                <span className="text-[11px] text-muted-foreground ml-2">(and scaled to your {fleetEstimations.machineCount} machines)</span>
                            </div>
                            <span className="text-[11px] font-bold text-primary">Editable Routine Checks</span>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs border-collapse">
                                <thead>
                                    <tr className="border-b border-border text-[10px] font-black uppercase text-muted-foreground bg-muted/30">
                                        <th className="py-2 px-2.5">Frequency</th>
                                        <th className="py-2 px-2 text-center">activities</th>
                                        <th className="py-2 px-2 text-center">hrs / check</th>
                                        <th className="py-2 px-2 text-right">/ 1 year</th>
                                        <th className="py-2 px-2 text-right font-black text-foreground">HOURS/YEAR</th>
                                        <th className="py-2 px-2 text-right font-bold text-primary bg-primary/5">FLEET JOBS/YR</th>
                                        <th className="py-2 px-2 text-right font-black text-primary bg-primary/5">FLEET HRS/YR</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border/40 font-medium">
                                    {fleetEstimations.rows.map(r => (
                                        <tr key={r.freq} className="hover:bg-muted/20 transition-colors">
                                            <td className="py-2 px-2.5 font-bold text-foreground">
                                                <div className="flex items-center gap-1.5">
                                                    <span>{r.freq}</span>
                                                    <span className={cn(
                                                        "text-[9px] font-bold px-1 rounded",
                                                        r.isOperator ? "bg-sky-500/10 text-sky-600" : "bg-emerald-500/10 text-emerald-600"
                                                    )}>
                                                        {r.isOperator ? 'Opr' : 'Tech'}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="py-2 px-2 text-center">
                                                <input
                                                    type="number"
                                                    min={0}
                                                    max={20}
                                                    value={r.activities}
                                                    onChange={e => {
                                                        const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                                                        setMachineEstimatorActivities(prev => ({
                                                            ...prev,
                                                            [r.freq]: val
                                                        }));
                                                    }}
                                                    className="w-12 px-1.5 py-0.5 bg-muted/50 border border-border rounded-md text-xs font-black text-center focus:outline-none focus:ring-1 focus:ring-primary"
                                                    title="Number of tasks for this frequency per machine"
                                                />
                                            </td>
                                            <td className="py-2 px-2 text-center">
                                                <div className="inline-flex items-center gap-1">
                                                    <input
                                                        type="number"
                                                        step="0.05"
                                                        min={0}
                                                        max={24}
                                                        value={r.hoursPerActivity}
                                                        onChange={e => {
                                                            const val = Math.max(0, parseFloat(e.target.value) || 0);
                                                            setMachineEstimatorHours(prev => ({
                                                                ...prev,
                                                                [r.freq]: val
                                                            }));
                                                        }}
                                                        className="w-14 px-1.5 py-0.5 bg-muted/50 border border-border rounded-md text-xs font-black text-center focus:outline-none focus:ring-1 focus:ring-primary text-primary"
                                                        title="Duration in hours for one inspection check"
                                                    />
                                                    <span className="text-[10px] text-muted-foreground font-bold">h</span>
                                                </div>
                                            </td>
                                            <td className="py-2 px-2 text-right font-semibold text-muted-foreground">{r.perYearActivities}</td>
                                            <td className="py-2 px-2 text-right font-black text-foreground">{r.hoursPerYear} h</td>
                                            <td className="py-2 px-2 text-right font-bold text-primary bg-primary/5">{r.fleetAnnualActivities}</td>
                                            <td className="py-2 px-2 text-right font-black text-primary bg-primary/5">{r.fleetAnnualHours} h</td>
                                        </tr>
                                    ))}
                                    <tr className="bg-muted/40 font-black border-t-2 border-border text-xs">
                                        <td className="py-2 px-2.5 text-foreground" colSpan={3}>Total</td>
                                        <td className="py-2 px-2 text-right text-muted-foreground">
                                            {singleMachineEstimations.rows.reduce((sum, r) => sum + r.perYearActivities, 0)}
                                        </td>
                                        <td className="py-2 px-2 text-right text-foreground font-black">
                                            {singleMachineEstimations.totalAnnualHours} hrs
                                        </td>
                                        <td className="py-2 px-2 text-right text-primary font-black bg-primary/10">
                                            {fleetEstimations.totalFleetActivities}
                                        </td>
                                        <td className="py-2 px-2 text-right text-primary font-black bg-primary/10">
                                            {fleetEstimations.totalFleetHours} hrs
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>

            {/* ------------------------------------------------------------- */}
            {/* Section 2: Live Plan from Active PMs in your Facility */}
            {/* ------------------------------------------------------------- */}
            <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs shrink-0">
                <div className="px-4 sm:px-6 py-3 border-b border-border bg-muted/20 flex items-center justify-between">
                    <div>
                        <h3 className="text-sm font-black text-foreground">
                            Live plan from your {activeSchedules.length} active PMs
                        </h3>
                        <p className="text-[11px] text-muted-foreground">
                            Actual real-time workload distributed across plant departments and maintenance technicians.
                        </p>
                    </div>

                    <span className="text-[11px] font-bold text-emerald-600 bg-emerald-500/10 px-2.5 py-1 rounded-xl border border-emerald-500/30 flex items-center gap-1">
                        <Activity className="w-3 h-3" /> Live Synced
                    </span>
                </div>

                <div className="overflow-x-auto custom-scrollbar">
                    <table className="w-full text-left text-xs border-collapse">
                        <thead>
                            <tr className="bg-muted/40 border-b border-border text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                                <th className="px-4 py-2.5">DEPARTMENT</th>
                                <th className="px-4 py-2.5 text-right">PM ACTIVITIES / YEAR</th>
                                <th className="px-4 py-2.5 text-right">HOURS / YEAR</th>
                                <th className="px-4 py-2.5 text-right">JOBS / PER WORKING DAY</th>
                                <th className="px-4 py-2.5 text-right">HOURS / PER WORKING DAY</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60 font-semibold">
                            {/* Operator Row */}
                            <tr className="hover:bg-muted/30 transition-colors">
                                <td className="px-4 py-3 font-bold text-foreground flex items-center gap-2">
                                    <span className="px-2 py-0.5 rounded-md text-[11px] font-black bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30">
                                        User Department
                                    </span>
                                    <span className="text-[11px] text-muted-foreground font-normal hidden sm:inline">(Autonomous inspection &amp; lubrication)</span>
                                </td>
                                <td className="px-4 py-3 text-right text-foreground font-bold">{liveDepartmentMetrics.operator.activities}</td>
                                <td className="px-4 py-3 text-right text-foreground font-bold">{liveDepartmentMetrics.operator.hours} h</td>
                                <td className="px-4 py-3 text-right text-sky-600 dark:text-sky-400 font-black">{liveDepartmentMetrics.operator.jobsPerDay}</td>
                                <td className="px-4 py-3 text-right text-foreground font-bold">{liveDepartmentMetrics.operator.hoursPerDay} h</td>
                            </tr>

                            {/* MAINT Row */}
                            <tr className="hover:bg-muted/30 transition-colors">
                                <td className="px-4 py-3 font-bold text-foreground flex items-center gap-2">
                                    <span className="px-2 py-0.5 rounded-md text-[11px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                                        Maintenance
                                    </span>
                                    <span className="text-[11px] text-muted-foreground font-normal hidden sm:inline">(Technical maintenance &amp; periodic overhauls)</span>
                                </td>
                                <td className="px-4 py-3 text-right text-foreground font-bold">{liveDepartmentMetrics.maint.activities}</td>
                                <td className="px-4 py-3 text-right text-foreground font-bold">{liveDepartmentMetrics.maint.hours} h</td>
                                <td className="px-4 py-3 text-right text-emerald-600 dark:text-emerald-400 font-black">{liveDepartmentMetrics.maint.jobsPerDay}</td>
                                <td className="px-4 py-3 text-right text-foreground font-bold">{liveDepartmentMetrics.maint.hoursPerDay} h</td>
                            </tr>

                            {/* EXTERIOR Row */}
                            <tr className="hover:bg-muted/30 transition-colors">
                                <td className="px-4 py-3 font-bold text-foreground flex items-center gap-2">
                                    <span className="px-2 py-0.5 rounded-md text-[11px] font-black bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                                        External
                                    </span>
                                    <span className="text-[11px] text-muted-foreground font-normal hidden sm:inline">(Third-party vendors &amp; certified contractors)</span>
                                </td>
                                <td className="px-4 py-3 text-right text-foreground font-bold">{liveDepartmentMetrics.exterior.activities}</td>
                                <td className="px-4 py-3 text-right text-foreground font-bold">{liveDepartmentMetrics.exterior.hours} h</td>
                                <td className="px-4 py-3 text-right text-amber-600 dark:text-amber-400 font-black">{liveDepartmentMetrics.exterior.jobsPerDay}</td>
                                <td className="px-4 py-3 text-right text-foreground font-bold">{liveDepartmentMetrics.exterior.hoursPerDay} h</td>
                            </tr>

                            {/* TOTAL (Plant-wide) Row */}
                            <tr className="bg-muted/40 border-t-2 border-border/80 font-black text-sm">
                                <td className="px-4 py-3 text-foreground flex items-center gap-2">
                                    <span className="px-2 py-0.5 rounded-md text-[11px] font-black bg-primary text-primary-foreground shadow-2xs">
                                        TOTAL
                                    </span>
                                    <span className="text-xs font-bold text-foreground">Plant-wide PM Workload</span>
                                </td>
                                <td className="px-4 py-3 text-right font-black text-foreground">{liveDepartmentMetrics.total.activities}</td>
                                <td className="px-4 py-3 text-right font-black text-foreground">{liveDepartmentMetrics.total.hours} h</td>
                                <td className="px-4 py-3 text-right font-black text-primary">{liveDepartmentMetrics.total.jobsPerDay}</td>
                                <td className="px-4 py-3 text-right font-black text-foreground">{liveDepartmentMetrics.total.hoursPerDay} h</td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                {/* Maintenance Team Capacity Summary Line */}
                <div className="px-4 sm:px-6 py-3 bg-muted/40 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                        <Wrench className="w-4 h-4 text-primary shrink-0" />
                        <span className="font-medium text-foreground">
                            Maintenance team load = <strong className="text-primary font-black text-sm">{liveDepartmentMetrics.maintFTE} technicians</strong> (at 8 h/day for PM alone) on the basis: Operators carry <strong className="text-foreground">{liveDepartmentMetrics.operatorHoursPerDay} h/day</strong> of easier PM across the plant.
                        </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-bold text-muted-foreground">Team status:</span>
                        <span className={cn(
                            "px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider",
                            parseFloat(liveDepartmentMetrics.maintFTE) > 1.0
                                ? "bg-amber-500/15 text-amber-600 border border-amber-500/30"
                                : "bg-emerald-500/15 text-emerald-600 border border-emerald-500/30"
                        )}>
                            {parseFloat(liveDepartmentMetrics.maintFTE) > 1.0 ? 'Over 1 Tech Load' : 'Balanced Capacity'}
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
};

