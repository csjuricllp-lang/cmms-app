import React, { useMemo } from 'react';
import { 
    Info, 
    PieChart as PieIcon,
    Activity,
    Wrench,
    Clock,
    AlertTriangle,
    RotateCcw,
    ShieldAlert,
    TrendingDown,
    TrendingUp,
    ShieldCheck
} from 'lucide-react';
import { 
    ResponsiveContainer, 
    AreaChart, 
    Area, 
    XAxis, 
    YAxis, 
    CartesianGrid, 
    Tooltip,
    PieChart, 
    Pie, 
    Cell,
    Legend
} from 'recharts';
import { Widget } from './Widget';
import type { AnalyticsData } from '../types';

const RCA_COLORS = ['#6366F1', '#F43F5E', '#10B981', '#F59E0B', '#8B5CF6', '#06B6D4', '#EC4899'];

export const Reliability: React.FC<{ data: AnalyticsData }> = ({ data }) => {
    const { reliability, assetDowntime, overview } = data || {};
    
    // Mappings
    const uptimeTrend = useMemo(() => assetDowntime?.utilizationOverTime || [], [assetDowntime]);
    const rcaData = useMemo(() => (reliability?.rca || []).filter((r: any) => r && r.value > 0), [reliability]);
    const mwtTrend = useMemo(() => reliability?.mwtTrend || [], [reliability]);
    const mttrTrend = useMemo(() => reliability?.mttrTrend || [], [reliability]);

    // Metrics
    const availability = reliability?.availability ?? 100;
    const mttr = Number(reliability?.mttr || 0);
    const mwt = Number(reliability?.mwt || 0);
    const mttf = Number(reliability?.mttf || 0);
    const mtbf = Number(reliability?.mtbf || 0);

    const mttrChangeHours = reliability?.mttrChangeHours ?? 0;
    const mttrChangePercentage = reliability?.mttrChangePercentage ?? 0;
    const pmComplianceRate = overview?.pmComplianceRate ?? 100;

    // Dynamic Insight Generation
    const insightMessage = useMemo(() => {
        if (mttrChangeHours < 0) {
            return `Mean Time to Repair has improved by ${Math.abs(mttrChangeHours)}h (${Math.abs(mttrChangePercentage)}%) compared to the prior period. Efficient diagnostics and parts availability are driving faster recovery.`;
        } else if (mttrChangeHours > 0) {
            return `Mean Time to Repair increased by ${mttrChangeHours}h (+${mttrChangePercentage}%) compared to the prior period. Review troubleshooting workflows and spare parts staging to minimize resolution turnaround.`;
        }
        return `Equipment reliability is steady at ${mttr.toFixed(1)}h MTTR. Maintaining consistent preventive maintenance routines keeps recovery rapid and dependable.`;
    }, [mttrChangeHours, mttrChangePercentage, mttr]);

    return (
        <div className="space-y-10 pb-20">
            {/* Macro Stats Grid (5 Cards) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6">
                {/* 1. Uptime Reliability */}
                <div className="bg-card rounded-3xl border border-border p-6 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
                    <div className="flex items-center justify-between">
                        <span className="text-[12px] font-black uppercase tracking-wider text-muted-foreground">Uptime Reliability</span>
                        <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900/40 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                            <Activity className="w-5 h-5" />
                        </div>
                    </div>
                    <div className="mt-4 flex items-baseline gap-1">
                        <span className="text-3xl md:text-4xl xl:text-5xl font-black text-foreground tracking-tight">{availability}</span>
                        <span className="text-lg font-bold text-muted-foreground">%</span>
                    </div>
                    <div className="mt-4 flex items-center gap-2 text-[11px] font-semibold text-muted-foreground">
                        <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" />
                        <span>Aggregate asset fleet availability</span>
                    </div>
                </div>

                {/* 2. Mean Time to Repair (MTTR) */}
                <div className="bg-card rounded-3xl border border-border p-6 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
                    <div className="flex items-center justify-between">
                        <span className="text-[12px] font-black uppercase tracking-wider text-muted-foreground">MTTR (Repair)</span>
                        <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/40 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                            <Wrench className="w-5 h-5" />
                        </div>
                    </div>
                    <div className="mt-4 flex items-baseline gap-1">
                        <span className="text-3xl md:text-4xl xl:text-5xl font-black text-foreground tracking-tight">{mttr.toFixed(1)}</span>
                        <span className="text-lg font-bold text-muted-foreground">h</span>
                    </div>
                    <div className="mt-4 flex items-center gap-2 text-[11px] font-semibold text-muted-foreground">
                        <span className="inline-block w-2 h-2 rounded-full bg-indigo-500" />
                        <span>Average repair turnaround</span>
                    </div>
                </div>

                {/* 3. Mean Waiting Time (MWT) */}
                <div className="bg-card rounded-3xl border border-border p-6 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
                    <div className="flex items-center justify-between">
                        <span className="text-[12px] font-black uppercase tracking-wider text-muted-foreground">MWT (Response)</span>
                        <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-100 dark:border-amber-900/40 flex items-center justify-center text-amber-600 dark:text-amber-400">
                            <Clock className="w-5 h-5" />
                        </div>
                    </div>
                    <div className="mt-4 flex items-baseline gap-1">
                        <span className="text-3xl md:text-4xl xl:text-5xl font-black text-foreground tracking-tight">{mwt.toFixed(1)}</span>
                        <span className="text-lg font-bold text-muted-foreground">h</span>
                    </div>
                    <div className="mt-4 flex items-center gap-2 text-[11px] font-semibold text-muted-foreground">
                        <span className="inline-block w-2 h-2 rounded-full bg-amber-500" />
                        <span>Dispatch delay to task start</span>
                    </div>
                </div>

                {/* 4. Mean Time To Failure (MTTF) */}
                <div className="bg-card rounded-3xl border border-border p-6 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
                    <div className="flex items-center justify-between">
                        <span className="text-[12px] font-black uppercase tracking-wider text-muted-foreground">MTTF (Failure)</span>
                        <div className="w-10 h-10 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-100 dark:border-purple-900/40 flex items-center justify-center text-purple-600 dark:text-purple-400">
                            <ShieldAlert className="w-5 h-5" />
                        </div>
                    </div>
                    <div className="mt-4 flex items-baseline gap-1">
                        <span className="text-3xl md:text-4xl xl:text-5xl font-black text-foreground tracking-tight">{mttf.toFixed(1)}</span>
                        <span className="text-lg font-bold text-muted-foreground">h</span>
                    </div>
                    <div className="mt-4 flex items-center gap-2 text-[11px] font-semibold text-muted-foreground">
                        <span className="inline-block w-2 h-2 rounded-full bg-purple-500" />
                        <span>Expected operational lifespan</span>
                    </div>
                </div>

                {/* 5. Mean Time Between Failures (MTBF) */}
                <div className="bg-card rounded-3xl border border-border p-6 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
                    <div className="flex items-center justify-between">
                        <span className="text-[12px] font-black uppercase tracking-wider text-muted-foreground">MTBF (Cycle)</span>
                        <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/40 flex items-center justify-center text-blue-600 dark:text-blue-400">
                            <RotateCcw className="w-5 h-5" />
                        </div>
                    </div>
                    <div className="mt-4 flex items-baseline gap-1">
                        <span className="text-3xl md:text-4xl xl:text-5xl font-black text-foreground tracking-tight">{mtbf.toFixed(1)}</span>
                        <span className="text-lg font-bold text-muted-foreground">h</span>
                    </div>
                    <div className="mt-4 flex items-center gap-2 text-[11px] font-semibold text-muted-foreground">
                        <span className="inline-block w-2 h-2 rounded-full bg-blue-500" />
                        <span>MTTF + MTTR full cycle</span>
                    </div>
                </div>
            </div>

            {/* Row 1: Available Uptime % vs Root Cause Analysis */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Aggregate % Available */}
                <Widget title="Aggregate % Available" icon={Info} data={uptimeTrend} className="h-[460px]">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={uptimeTrend} margin={{ top: 20, right: 30, left: 10, bottom: 20 }}>
                            <defs>
                                <linearGradient id="colorUptime" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#6366F1" stopOpacity={0.2}/>
                                    <stop offset="95%" stopColor="#6366F1" stopOpacity={0}/>
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border) / 0.4)" />
                            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                            <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} unit="%" />
                            <Tooltip 
                                contentStyle={{ 
                                    borderRadius: '16px', 
                                    border: '1px solid hsl(var(--border))', 
                                    backgroundColor: 'hsl(var(--card))',
                                    boxShadow: '0 20px 40px rgba(0,0,0,0.12)' 
                                }} 
                                formatter={(val: any) => [`${val}%`, 'Uptime Availability']}
                            />
                            <Area 
                                type="monotone" 
                                dataKey="value" 
                                stroke="#6366F1" 
                                strokeWidth={3}
                                fillOpacity={1} 
                                fill="url(#colorUptime)" 
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </Widget>

                {/* Root Cause Analysis (RCA) */}
                <Widget title="Root Cause Analysis (RCA)" icon={PieIcon} data={rcaData} className="h-[460px]">
                    {rcaData.length > 0 ? (
                        <div className="h-full flex items-center justify-center">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={rcaData}
                                        innerRadius={80}
                                        outerRadius={135}
                                        paddingAngle={4}
                                        dataKey="value"
                                    >
                                        {rcaData.map((_entry: any, index: number) => (
                                            <Cell key={`cell-${index}`} fill={RCA_COLORS[index % RCA_COLORS.length]} />
                                        ))}
                                    </Pie>
                                    <Tooltip 
                                        contentStyle={{ 
                                            borderRadius: '16px', 
                                            border: '1px solid hsl(var(--border))', 
                                            backgroundColor: 'hsl(var(--card))',
                                            boxShadow: '0 20px 40px rgba(0,0,0,0.12)' 
                                        }} 
                                        formatter={(val: any) => [`${val} Failures`, 'Count']}
                                    />
                                    <Legend layout="vertical" align="right" verticalAlign="middle" iconType="circle" />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                    ) : (
                        <div className="h-full flex flex-col items-center justify-center text-muted-foreground gap-3">
                            <div className="w-14 h-14 rounded-2xl bg-muted/30 flex items-center justify-center border border-border">
                                <PieIcon className="w-7 h-7 text-muted-foreground/40" />
                            </div>
                            <p className="text-xs font-bold uppercase tracking-wider">No Root Causes Recorded Yet</p>
                            <span className="text-[11px] text-muted-foreground/60 text-center max-w-xs">
                                Populate root cause or failure code on completed work orders to view automated RCA breakdowns
                            </span>
                        </div>
                    )}
                </Widget>
            </div>

            {/* Row 2: Dynamic Reliability Insights Banner */}
            <div className="p-8 md:p-10 bg-gradient-to-r from-primary to-indigo-700 rounded-3xl shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6 overflow-hidden relative text-white">
                <div className="absolute top-0 right-0 w-80 h-80 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/3 blur-3xl pointer-events-none" />
                <div className="space-y-2 relative z-10 max-w-2xl">
                    <div className="flex items-center gap-2">
                        <ShieldCheck className="w-5 h-5 text-emerald-300" />
                        <h3 className="text-xl md:text-2xl font-black uppercase tracking-tight">Reliability Insights</h3>
                    </div>
                    <p className="text-white/80 text-sm font-medium leading-relaxed">{insightMessage}</p>
                </div>
                <div className="flex items-center gap-8 relative z-10 w-full md:w-auto justify-between md:justify-end border-t md:border-t-0 border-white/10 pt-4 md:pt-0">
                    <div className="text-left md:text-center">
                        <p className="text-white/70 text-[10px] font-black uppercase tracking-widest mb-1">MTTR Trend</p>
                        <div className="flex items-center gap-1.5">
                            {mttrChangeHours <= 0 ? (
                                <TrendingDown className="w-5 h-5 text-emerald-300" />
                            ) : (
                                <TrendingUp className="w-5 h-5 text-amber-300" />
                            )}
                            <p className="text-2xl md:text-3xl font-black tracking-tight">
                                {mttrChangeHours > 0 ? `+${mttrChangeHours}h` : `${mttrChangeHours}h`}
                            </p>
                        </div>
                    </div>
                    <div className="text-right md:text-center">
                        <p className="text-white/70 text-[10px] font-black uppercase tracking-widest mb-1">PM Compliance</p>
                        <p className="text-2xl md:text-3xl font-black tracking-tight text-emerald-300">
                            {pmComplianceRate}%
                        </p>
                    </div>
                </div>
            </div>

            {/* Row 3: 6-Month Trajectory Trends (MTTR Trend & MWT Trend) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Mean Time to Repair Trend (6 Months) */}
                <Widget title="Mean Time to Repair Trend (6 Months)" icon={Wrench} data={mttrTrend} className="h-[460px]">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={mttrTrend} margin={{ top: 20, right: 30, left: 10, bottom: 20 }}>
                            <defs>
                                <linearGradient id="colorMttrTrend" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#6366F1" stopOpacity={0.2}/>
                                    <stop offset="95%" stopColor="#6366F1" stopOpacity={0}/>
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border) / 0.4)" />
                            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} unit="h" />
                            <Tooltip 
                                contentStyle={{ 
                                    borderRadius: '16px', 
                                    border: '1px solid hsl(var(--border))', 
                                    backgroundColor: 'hsl(var(--card))',
                                    boxShadow: '0 20px 40px rgba(0,0,0,0.12)' 
                                }} 
                                formatter={(val: any) => [`${val} hrs`, 'Mean Time to Repair']}
                            />
                            <Area 
                                type="monotone" 
                                dataKey="value" 
                                name="MTTR"
                                stroke="#6366F1" 
                                strokeWidth={3}
                                fillOpacity={1} 
                                fill="url(#colorMttrTrend)" 
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </Widget>

                {/* Mean Waiting Time Trend (6 Months) */}
                <Widget title="Mean Waiting Time Trend (6 Months)" icon={Clock} data={mwtTrend} className="h-[460px]">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={mwtTrend} margin={{ top: 20, right: 30, left: 10, bottom: 20 }}>
                            <defs>
                                <linearGradient id="colorMwt" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.2}/>
                                    <stop offset="95%" stopColor="#10B981" stopOpacity={0}/>
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border) / 0.4)" />
                            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} unit="h" />
                            <Tooltip 
                                contentStyle={{ 
                                    borderRadius: '16px', 
                                    border: '1px solid hsl(var(--border))', 
                                    backgroundColor: 'hsl(var(--card))',
                                    boxShadow: '0 20px 40px rgba(0,0,0,0.12)' 
                                }} 
                                formatter={(val: any) => [`${val} hrs`, 'Mean Waiting Time']}
                            />
                            <Area 
                                type="monotone" 
                                dataKey="value" 
                                name="MWT"
                                stroke="#10B981" 
                                strokeWidth={3}
                                fillOpacity={1} 
                                fill="url(#colorMwt)" 
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </Widget>
            </div>
        </div>
    );
};
