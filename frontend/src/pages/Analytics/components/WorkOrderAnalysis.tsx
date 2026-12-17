import React, { useMemo } from 'react';
import { 
    Info, 
    ClipboardList, 
    CheckCircle2, 
    ShieldCheck, 
    Clock, 
    Layers,
    Users,
    Activity,
    DollarSign,
    PieChart as PieChartIcon
} from 'lucide-react';
import { 
    ResponsiveContainer, 
    PieChart, 
    Pie, 
    Cell, 
    Tooltip, 
    Legend, 
    BarChart, 
    CartesianGrid, 
    XAxis, 
    YAxis, 
    Bar, 
    Line,
    ComposedChart
} from 'recharts';
import { Widget } from './Widget';
import { CHART_COLORS } from '../dashboards';
import type { AnalyticsData } from '../types';

const PRIORITY_COLORS: Record<string, string> = {
    CRITICAL: '#EF4444',
    URGENT: '#F97316',
    HIGH: '#F59E0B',
    MEDIUM: '#6366F1',
    LOW: '#3B82F6',
    NONE: '#94A3B8'
};

const getCurrencySymbol = (currency?: string) => {
    switch ((currency || 'USD').toUpperCase()) {
        case 'EUR': return '€';
        case 'GBP': return '£';
        case 'CAD': return 'CA$';
        case 'AUD': return 'A$';
        case 'INR': return '₹';
        case 'JPY': return '¥';
        default: return '$';
    }
};

export const WorkOrderAnalysis: React.FC<{ data: AnalyticsData }> = ({ data }) => {
    const { statusReport, teamPerformance, costMaintenance, complianceMetrics, workOrderAnalysis } = data || {};
    
    // Summary
    const summary = useMemo(() => {
        if (workOrderAnalysis?.summary) return workOrderAnalysis.summary;
        const total = statusReport?.summary?.total || 0;
        const completed = statusReport?.summary?.completed || 0;
        const compliant = statusReport?.summary?.compliant || 0;
        const nonCompliant = Math.max(0, completed - compliant);
        const complianceRate = completed > 0 ? Number(((compliant / completed) * 100).toFixed(1)) : 0;
        const avgCycleTimeDays = statusReport?.summary?.avgCycleTimeDays || 0;
        return { total, completed, compliant, nonCompliant, complianceRate, avgCycleTimeDays };
    }, [workOrderAnalysis, statusReport]);

    // Data breakouts
    const workByAssignee = useMemo(() => {
        const list = workOrderAnalysis?.byAssignee || statusReport?.workByAssignee || statusReport?.workRemaining || [];
        return (list || []).map((item: any) => ({
            name: item.name || 'Unassigned',
            count: Number(item.count || 0),
            completed: Number(item.completed || 0),
            open: Number(item.open || item.count || 0)
        }));
    }, [workOrderAnalysis, statusReport]);

    const priorityMix = useMemo(() => {
        const list = workOrderAnalysis?.byPriority || statusReport?.byPriority || complianceMetrics?.byPriority || [];
        return (list || []).filter((p: any) => p && p.value > 0);
    }, [workOrderAnalysis, statusReport, complianceMetrics]);

    const categoryMix = useMemo(() => {
        const list = workOrderAnalysis?.byCategory || statusReport?.byCategory || [];
        return (list || []).filter((c: any) => c && c.value > 0);
    }, [workOrderAnalysis, statusReport]);

    const monthlyTrend = useMemo(() => {
        return workOrderAnalysis?.completionTrend || teamPerformance?.monthlyTrend || [];
    }, [workOrderAnalysis, teamPerformance]);

    const compliancePieData = useMemo(() => {
        const completed = summary.completed || 0;
        const compliant = summary.compliant || 0;
        const nonCompliant = summary.nonCompliant ?? Math.max(0, completed - compliant);

        if (completed === 0) return [];
        const items = [];
        if (compliant > 0) items.push({ name: 'Compliant', value: compliant, fill: '#10B981' });
        if (nonCompliant > 0) items.push({ name: 'Non-Compliant', value: nonCompliant, fill: '#F43F5E' });
        return items;
    }, [summary]);

    // Financials
    const currency = costMaintenance?.currency || workOrderAnalysis?.financials?.currency || 'USD';
    const currencySymbol = getCurrencySymbol(currency);
    const totalCost = costMaintenance?.stats?.total ?? workOrderAnalysis?.financials?.totalCost ?? 0;
    const avgCost = costMaintenance?.avgCosts?.all ?? workOrderAnalysis?.financials?.avgCost ?? 0;

    return (
        <div className="space-y-10 pb-20">
            {/* Top KPI Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {/* Total Work Orders */}
                <div className="bg-card rounded-3xl border border-border p-6 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
                    <div className="flex items-center justify-between">
                        <span className="text-[12px] font-black uppercase tracking-wider text-muted-foreground">Total Work Orders</span>
                        <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/40 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                            <ClipboardList className="w-5 h-5" />
                        </div>
                    </div>
                    <div className="mt-4 flex items-baseline gap-2">
                        <span className="text-4xl md:text-5xl font-black text-foreground tracking-tight">{summary.total}</span>
                    </div>
                    <div className="mt-4 flex items-center gap-2 text-[11px] font-semibold text-muted-foreground">
                        <span className="inline-block w-2 h-2 rounded-full bg-amber-500" />
                        <span>{Math.max(0, summary.total - summary.completed)} Active Backlog</span>
                        <span className="text-muted-foreground/40">•</span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold">{summary.completed} Closed</span>
                    </div>
                </div>

                {/* Completed Count */}
                <div className="bg-card rounded-3xl border border-border p-6 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
                    <div className="flex items-center justify-between">
                        <span className="text-[12px] font-black uppercase tracking-wider text-muted-foreground">Completed</span>
                        <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900/40 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="w-5 h-5" />
                        </div>
                    </div>
                    <div className="mt-4 flex items-baseline gap-2">
                        <span className="text-4xl md:text-5xl font-black text-foreground tracking-tight">{summary.completed}</span>
                    </div>
                    <div className="mt-4 flex items-center gap-2 text-[11px] font-semibold text-muted-foreground">
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                            {summary.total > 0 ? ((summary.completed / summary.total) * 100).toFixed(0) : 0}%
                        </span>
                        <span>of total volume resolved</span>
                    </div>
                </div>

                {/* Compliance Rate */}
                <div className="bg-card rounded-3xl border border-border p-6 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
                    <div className="flex items-center justify-between">
                        <span className="text-[12px] font-black uppercase tracking-wider text-muted-foreground">Compliance Rate</span>
                        <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/40 flex items-center justify-center text-blue-600 dark:text-blue-400">
                            <ShieldCheck className="w-5 h-5" />
                        </div>
                    </div>
                    <div className="mt-4 flex items-baseline gap-2">
                        <span className="text-4xl md:text-5xl font-black text-foreground tracking-tight">{summary.complianceRate}%</span>
                    </div>
                    <div className="mt-4 flex items-center gap-2 text-[11px] font-semibold text-muted-foreground">
                        <span className="text-blue-600 dark:text-blue-400 font-bold">{summary.compliant} / {summary.completed}</span>
                        <span>completed on time</span>
                    </div>
                </div>

                {/* Average Cycle Time */}
                <div className="bg-card rounded-3xl border border-border p-6 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
                    <div className="flex items-center justify-between">
                        <span className="text-[12px] font-black uppercase tracking-wider text-muted-foreground">Average Cycle Time</span>
                        <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-100 dark:border-amber-900/40 flex items-center justify-center text-amber-600 dark:text-amber-400">
                            <Clock className="w-5 h-5" />
                        </div>
                    </div>
                    <div className="mt-4 flex items-baseline gap-2">
                        <span className="text-4xl md:text-5xl font-black text-foreground tracking-tight">{summary.avgCycleTimeDays}</span>
                        <span className="text-lg font-bold text-muted-foreground">days</span>
                    </div>
                    <div className="mt-4 flex items-center gap-2 text-[11px] font-semibold text-muted-foreground">
                        <Activity className="w-3.5 h-3.5 text-amber-500" />
                        <span>Creation to resolution turnaround</span>
                    </div>
                </div>
            </div>

            {/* Main Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* 1. Grouped by Assigned To */}
                <Widget title="Grouped by Assigned To" icon={Users} data={workByAssignee} className="h-[460px]">
                    {workByAssignee.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-muted-foreground gap-3">
                            <Users className="w-10 h-10 opacity-30" />
                            <p className="text-xs font-bold uppercase tracking-wider">No Work Order Assignments in Scope</p>
                        </div>
                    ) : (
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={workByAssignee} margin={{ top: 20, right: 30, left: 10, bottom: 25 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border) / 0.4)" />
                                <XAxis 
                                    dataKey="name" 
                                    axisLine={false} 
                                    tickLine={false} 
                                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                                    interval={0}
                                    angle={-15}
                                    textAnchor="end"
                                />
                                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                                <Tooltip 
                                    contentStyle={{ 
                                        borderRadius: '16px', 
                                        border: '1px solid hsl(var(--border))', 
                                        backgroundColor: 'hsl(var(--card))',
                                        boxShadow: '0 20px 40px rgba(0,0,0,0.12)' 
                                    }} 
                                    formatter={(val: any, name: any) => [`${val} Work Orders`, name === 'count' ? 'Total Assigned' : name]}
                                />
                                <Legend verticalAlign="top" align="right" wrapperStyle={{ paddingBottom: '10px' }} />
                                <Bar dataKey="count" name="Total Assigned" fill="#6366F1" radius={[6, 6, 0, 0]} barSize={42} />
                            </BarChart>
                        </ResponsiveContainer>
                    )}
                </Widget>

                {/* 2. Grouped by Compliance */}
                <Widget title="Grouped by Compliance" icon={ShieldCheck} data={compliancePieData} className="h-[460px]">
                    {summary.completed === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-muted-foreground gap-3">
                            <ShieldCheck className="w-10 h-10 opacity-30" />
                            <p className="text-xs font-bold uppercase tracking-wider">No Completed Work Orders to Assess</p>
                            <span className="text-[11px] text-muted-foreground/60">Compliance rate evaluates completed orders against their due dates</span>
                        </div>
                    ) : (
                        <div className="h-full flex items-center justify-center relative">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie 
                                        data={compliancePieData} 
                                        innerRadius={100} 
                                        outerRadius={145} 
                                        paddingAngle={5} 
                                        dataKey="value"
                                    >
                                        {compliancePieData.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={entry.fill} />
                                        ))}
                                    </Pie>
                                    <Tooltip 
                                        contentStyle={{ 
                                            borderRadius: '16px', 
                                            border: '1px solid hsl(var(--border))', 
                                            backgroundColor: 'hsl(var(--card))',
                                            boxShadow: '0 20px 40px rgba(0,0,0,0.12)' 
                                        }} 
                                        formatter={(val: any) => [`${val} (${summary.completed > 0 ? ((Number(val) / summary.completed) * 100).toFixed(1) : 0}%)`, 'Work Orders']}
                                    />
                                    <Legend layout="vertical" align="right" verticalAlign="middle" iconType="circle" />
                                </PieChart>
                            </ResponsiveContainer>
                            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none pr-28">
                                <span className="text-3xl font-black text-foreground">{summary.complianceRate}%</span>
                                <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Compliant</span>
                            </div>
                        </div>
                    )}
                </Widget>

                {/* 3. Grouped by Priority */}
                <Widget title="Grouped by Priority" icon={Layers} data={priorityMix} className="h-[460px]">
                    {priorityMix.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-muted-foreground gap-3">
                            <Layers className="w-10 h-10 opacity-30" />
                            <p className="text-xs font-bold uppercase tracking-wider">No Work Orders In Scope</p>
                        </div>
                    ) : (
                        <div className="h-full flex items-center justify-center">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie 
                                        data={priorityMix} 
                                        innerRadius={95} 
                                        outerRadius={140} 
                                        paddingAngle={4} 
                                        dataKey="value"
                                    >
                                        {(priorityMix || []).map((entry: any, index: number) => {
                                            const color = PRIORITY_COLORS[entry.name?.toUpperCase()] || CHART_COLORS[index % CHART_COLORS.length];
                                            return <Cell key={`cell-${index}`} fill={color} />;
                                        })}
                                    </Pie>
                                    <Tooltip 
                                        contentStyle={{ 
                                            borderRadius: '16px', 
                                            border: '1px solid hsl(var(--border))', 
                                            backgroundColor: 'hsl(var(--card))',
                                            boxShadow: '0 20px 40px rgba(0,0,0,0.12)' 
                                        }} 
                                        formatter={(val: any) => [`${val} Work Orders`, 'Count']}
                                    />
                                    <Legend layout="vertical" align="right" verticalAlign="middle" iconType="circle" />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                    )}
                </Widget>

                {/* 4. Grouped by Category */}
                <Widget title="Grouped by Category" icon={PieChartIcon} data={categoryMix} className="h-[460px]">
                    {categoryMix.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-muted-foreground gap-3">
                            <PieChartIcon className="w-10 h-10 opacity-30" />
                            <p className="text-xs font-bold uppercase tracking-wider">No Categorized Work Orders In Scope</p>
                        </div>
                    ) : (
                        <div className="h-full flex items-center justify-center">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie 
                                        data={categoryMix} 
                                        innerRadius={95} 
                                        outerRadius={140} 
                                        paddingAngle={4} 
                                        dataKey="value"
                                    >
                                        {(categoryMix || []).map((_: any, index: number) => (
                                            <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                                        ))}
                                    </Pie>
                                    <Tooltip 
                                        contentStyle={{ 
                                            borderRadius: '16px', 
                                            border: '1px solid hsl(var(--border))', 
                                            backgroundColor: 'hsl(var(--card))',
                                            boxShadow: '0 20px 40px rgba(0,0,0,0.12)' 
                                        }} 
                                        formatter={(val: any) => [`${val} Work Orders`, 'Volume']}
                                    />
                                    <Legend layout="vertical" align="right" verticalAlign="middle" iconType="circle" />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                    )}
                </Widget>

                {/* 5. Completion Comparison */}
                <Widget title="Completion Comparison" icon={Info} data={monthlyTrend} className="h-[460px]">
                    <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={monthlyTrend} margin={{ top: 20, right: 30, left: 10, bottom: 20 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border) / 0.4)" />
                            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                            <Tooltip 
                                contentStyle={{ 
                                    borderRadius: '16px', 
                                    border: '1px solid hsl(var(--border))', 
                                    backgroundColor: 'hsl(var(--card))',
                                    boxShadow: '0 20px 40px rgba(0,0,0,0.12)' 
                                }} 
                            />
                            <Legend align="center" verticalAlign="bottom" wrapperStyle={{ paddingTop: '15px' }} />
                            <Bar dataKey="created" name="Created Work Orders" fill="#6366F1" radius={[4, 4, 0, 0]} barSize={34} />
                            <Bar dataKey="completed" name="Completed Work Orders" fill="#10B981" radius={[4, 4, 0, 0]} barSize={34} />
                            <Line type="monotone" dataKey="completed" name="Completion Velocity" stroke="#10B981" strokeWidth={3} dot={{ r: 4, fill: '#10B981' }} />
                        </ComposedChart>
                    </ResponsiveContainer>
                </Widget>

                {/* 6. Labor Hour Trends */}
                <Widget title="Labor Hour Trends" icon={Clock} data={monthlyTrend} className="h-[460px]">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={monthlyTrend} margin={{ top: 20, right: 30, left: 10, bottom: 20 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border) / 0.4)" />
                            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                            <Tooltip 
                                contentStyle={{ 
                                    borderRadius: '16px', 
                                    border: '1px solid hsl(var(--border))', 
                                    backgroundColor: 'hsl(var(--card))',
                                    boxShadow: '0 20px 40px rgba(0,0,0,0.12)' 
                                }} 
                                formatter={(val: any, name: any) => [`${val} hrs`, name]}
                            />
                            <Legend align="center" verticalAlign="bottom" wrapperStyle={{ paddingTop: '15px' }} />
                            <Bar dataKey="actualHours" name="Actual Hours Spent" fill="#F59E0B" radius={[4, 4, 0, 0]} barSize={34} />
                            <Bar dataKey="estimatedHours" name="Estimated Hours" fill="#6366F1" radius={[4, 4, 0, 0]} barSize={34} />
                        </BarChart>
                    </ResponsiveContainer>
                </Widget>
            </div>

            {/* Financial Summary Footer */}
            <div className="bg-card rounded-3xl border border-border p-8 shadow-sm">
                <div className="flex items-center gap-3 mb-6">
                    <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                        <DollarSign className="w-4 h-4" />
                    </div>
                    <div>
                        <h4 className="text-sm font-black uppercase tracking-wider text-foreground">Financial Overview</h4>
                        <p className="text-[11px] text-muted-foreground">Aggregated direct maintenance expenditure across all work orders in filter scope</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 divide-y md:divide-y-0 md:divide-x divide-border">
                    <div className="flex flex-col pr-0 md:pr-8">
                        <span className="text-[11px] font-black text-muted-foreground uppercase tracking-widest mb-1">Total Maintenance Cost</span>
                        <div className="flex items-baseline gap-1">
                            <span className="text-3xl md:text-4xl font-black text-foreground tracking-tight">
                                {currencySymbol}{totalCost.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                            </span>
                            <span className="text-xs font-bold text-muted-foreground ml-2">({currency})</span>
                        </div>
                        <span className="text-[11px] text-muted-foreground mt-2">Combined labor, parts, and external contractor fees</span>
                    </div>

                    <div className="flex flex-col pt-6 md:pt-0 pl-0 md:pl-8">
                        <span className="text-[11px] font-black text-muted-foreground uppercase tracking-widest mb-1">Average Cost Per Work Order</span>
                        <div className="flex items-baseline gap-1">
                            <span className="text-3xl md:text-4xl font-black text-foreground tracking-tight">
                                {currencySymbol}{avgCost.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                            </span>
                            <span className="text-xs font-bold text-muted-foreground ml-2">({currency})</span>
                        </div>
                        <span className="text-[11px] text-muted-foreground mt-2">Cost effectiveness per closed work order ticket</span>
                    </div>
                </div>
            </div>
        </div>
    );
};
