import React from 'react';
import { 
    ResponsiveContainer, 
    BarChart, 
    CartesianGrid, 
    XAxis, 
    YAxis, 
    Tooltip, 
    Bar, 
    PieChart, 
    Pie, 
    Cell, 
    Legend 
} from 'recharts';
import { Widget } from './Widget';
import { 
    Clock, 
    Users, 
    ShieldCheck, 
    Tag, 
    Calendar, 
    Layers, 
    MapPin,
    CheckCircle2
} from 'lucide-react';
import type { AnalyticsData } from '../types';

export const JuricAdoption = ({ data }: { data: AnalyticsData }) => {
    const adoptionMetricsSafe = data?.adoptionMetrics || {};
    
    const health = adoptionMetricsSafe.health || {
        completionPercentage: "0.0",
        onTimePercentage: "0.0",
        onTimeOriginalPercentage: "0.0",
        pieCharts: {
            hasCategory: { yes: 0, no: 0 },
            hasDueDate: { yes: 0, no: 0 },
            hasAsset: { yes: 0, no: 0 },
            hasLocation: { yes: 0, no: 0 }
        }
    };
    
    const pieCharts = health.pieCharts || {
        hasCategory: { yes: 0, no: 0 },
        hasDueDate: { yes: 0, no: 0 },
        hasAsset: { yes: 0, no: 0 },
        hasLocation: { yes: 0, no: 0 }
    };
    
    health.pieCharts = pieCharts;
    health.pieCharts.hasCategory = pieCharts.hasCategory || { yes: 0, no: 0 };
    health.pieCharts.hasDueDate = pieCharts.hasDueDate || { yes: 0, no: 0 };
    health.pieCharts.hasAsset = pieCharts.hasAsset || { yes: 0, no: 0 };
    health.pieCharts.hasLocation = pieCharts.hasLocation || { yes: 0, no: 0 };

    const pmHealth = adoptionMetricsSafe.pmHealth || {
        reactiveVsRecurring: { reactive: 0, recurring: 0 },
        assetCoverage: { covered: 0, notCovered: 0 }
    };
    
    pmHealth.reactiveVsRecurring = pmHealth.reactiveVsRecurring || { reactive: 0, recurring: 0 };
    pmHealth.assetCoverage = pmHealth.assetCoverage || { covered: 0, notCovered: 0 };

    const userAdoption = adoptionMetricsSafe.userAdoption || {
        activeUsersLast7Days: 0,
        requestVolume: []
    };
    
    userAdoption.requestVolume = userAdoption.requestVolume || [];

    const timeReport = adoptionMetricsSafe.timeReport || {
        percentWithTime: "0.0",
        workerTable: []
    };
    
    timeReport.workerTable = timeReport.workerTable || [];

    // Helper to render health donut cards with centered percentage & counts
    const renderDonutCard = (title: string, icon: React.ReactNode, yes: number, no: number) => {
        const total = (yes || 0) + (no || 0);
        const pct = total > 0 ? Math.round((yes / total) * 100) : 0;
        const donutData = total > 0 
            ? [
                { name: 'Compliant', value: yes, fill: '#10B981' }, 
                { name: 'Missing', value: no, fill: '#CBD5E1' }
              ]
            : [
                { name: 'No Data', value: 1, fill: '#F1F5F9' }
              ];

        return (
            <div className="bg-card rounded-xl border border-border p-5 shadow-sm flex flex-col items-center justify-between h-[230px] hover:shadow-md transition-all">
                <div className="flex items-center gap-1.5 text-center">
                    {icon}
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{title}</span>
                </div>
                
                <div className="relative w-[130px] h-[130px] flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                            <Pie 
                                data={donutData} 
                                innerRadius={44} 
                                outerRadius={58} 
                                paddingAngle={total > 0 && yes > 0 && no > 0 ? 3 : 0} 
                                dataKey="value"
                                startAngle={90}
                                endAngle={-270}
                                isAnimationActive={true}
                            >
                                {donutData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={entry.fill} />
                                ))}
                            </Pie>
                            <Tooltip 
                                formatter={(value: any, name: any) => [
                                    total > 0 ? `${value} WOs` : '0', 
                                    name
                                ]}
                                contentStyle={{ borderRadius: '8px', fontSize: '12px', border: '1px solid #E2E8F0' }}
                            />
                        </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                        <span className="text-[22px] font-semibold text-slate-800 dark:text-slate-100 tracking-tight leading-none">{pct}%</span>
                        <span className="text-[11px] font-bold text-slate-400 mt-1">Compliant</span>
                    </div>
                </div>

                <div className="flex items-center justify-center gap-4 text-[11px] font-semibold">
                    <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <span className="w-2 h-2 rounded-full bg-[#10B981]"></span>
                        {yes} Yes
                    </span>
                    <span className="flex items-center gap-1 text-slate-400 dark:text-slate-500">
                        <span className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-600"></span>
                        {no} No
                    </span>
                </div>
            </div>
        );
    };

    // PM Health Calculations
    const recurringCount = pmHealth.reactiveVsRecurring?.recurring || 0;
    const reactiveCount = pmHealth.reactiveVsRecurring?.reactive || 0;
    const totalPMWOs = recurringCount + reactiveCount;
    const recurringPct = totalPMWOs > 0 ? Math.round((recurringCount / totalPMWOs) * 100) : 0;
    const reactiveVsRecurringData = [
        { name: 'Recurring (PM)', value: recurringCount, fill: '#3B82F6' },
        { name: 'Reactive', value: reactiveCount, fill: '#F43F5E' },
    ];

    const coveredAssets = pmHealth.assetCoverage?.covered || 0;
    const notCoveredAssets = pmHealth.assetCoverage?.notCovered || 0;
    const totalAssets = coveredAssets + notCoveredAssets;
    const coveragePct = totalAssets > 0 ? Math.round((coveredAssets / totalAssets) * 100) : 0;
    const assetCoverageData = [
        { name: 'Covered by PM', value: coveredAssets, fill: '#10B981' },
        { name: 'Not Covered', value: notCoveredAssets, fill: '#94A3B8' },
    ];

    const monthlyTrendData = data?.teamPerformance?.monthlyTrend || [];

    return (
        <div className="space-y-10 pb-20 font-inter">
            {/* Header */}
            <div className="space-y-8">
                <h2 className="text-[42px] font-medium text-foreground tracking-tight">Juric Adoption Metrics</h2>
            </div>

            <div className="h-px bg-muted" />

            {/* Section 1: Work Order Health */}
            <div className="space-y-6">
                <h3 className="text-[14px] font-bold text-muted-foreground text-center">Work Order Health</h3>
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                    <div className="lg:col-span-1 space-y-6">
                        <div className="bg-card rounded-xl border border-border p-8 flex flex-col items-center justify-center text-center shadow-sm h-[200px] hover:shadow-md transition-all">
                            <span className="text-[42px] font-bold tracking-tight text-slate-800 dark:text-slate-100 mb-1">{health.completionPercentage}%</span>
                            <span className="text-[11px] font-bold text-slate-400">Completion Percentage</span>
                        </div>
                        <div className="bg-card rounded-xl border border-border p-8 flex flex-col items-center justify-center text-center shadow-sm h-[200px] hover:shadow-md transition-all">
                            <span className="text-[42px] font-bold tracking-tight text-slate-800 dark:text-slate-100 mb-1">{health.onTimePercentage}%</span>
                            <span className="text-[11px] font-bold text-slate-400">On-Time Percentage</span>
                            <span className="text-[12px] font-medium text-muted-foreground mt-2">
                                Against first date: {(health as any).onTimeOriginalPercentage ?? health.onTimePercentage}%
                            </span>
                        </div>
                    </div>
                    <div className="lg:col-span-3 space-y-6">
                        <Widget title="Work Orders Created vs Completed by Month" className="h-[200px]" data={monthlyTrendData}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={monthlyTrendData}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94A3B8' }} />
                                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94A3B8' }} />
                                    <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '12px', border: '1px solid #E2E8F0' }} />
                                    <Legend verticalAlign="top" align="right" height={26} iconType="circle" wrapperStyle={{ fontSize: '11px' }} />
                                    <Bar dataKey="created" name="Created" fill="#60A5FA" radius={[4, 4, 0, 0]} barSize={32} />
                                    <Bar dataKey="completed" name="Completed" fill="#F43F5E" radius={[4, 4, 0, 0]} barSize={32} />
                                </BarChart>
                            </ResponsiveContainer>
                        </Widget>
                        <Widget title="Work Orders Completed vs Task List by Month" className="h-[200px]" data={monthlyTrendData}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={monthlyTrendData}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94A3B8' }} />
                                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94A3B8' }} />
                                    <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '12px', border: '1px solid #E2E8F0' }} />
                                    <Legend verticalAlign="top" align="right" height={26} iconType="circle" wrapperStyle={{ fontSize: '11px' }} />
                                    <Bar dataKey="completed" name="Completed" fill="#3B82F6" radius={[4, 4, 0, 0]} barSize={32} />
                                    <Bar dataKey="withTaskList" name="With Task List" fill="#10B981" radius={[4, 4, 0, 0]} barSize={32} />
                                </BarChart>
                            </ResponsiveContainer>
                        </Widget>
                    </div>
                </div>

                {/* Donut Charts */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
                    {renderDonutCard('Work Orders with a Category', <Tag className="w-3.5 h-3.5 text-slate-400" />, health.pieCharts.hasCategory.yes, health.pieCharts.hasCategory.no)}
                    {renderDonutCard('Work Orders with a Due Date', <Calendar className="w-3.5 h-3.5 text-slate-400" />, health.pieCharts.hasDueDate.yes, health.pieCharts.hasDueDate.no)}
                    {renderDonutCard('Work Orders with an Asset', <Layers className="w-3.5 h-3.5 text-slate-400" />, health.pieCharts.hasAsset.yes, health.pieCharts.hasAsset.no)}
                    {renderDonutCard('Work Orders with a Location', <MapPin className="w-3.5 h-3.5 text-slate-400" />, health.pieCharts.hasLocation.yes, health.pieCharts.hasLocation.no)}
                </div>
            </div>

            {/* Section 2: PM Health */}
            <div className="space-y-6">
                <h3 className="text-[14px] font-bold text-muted-foreground text-center">PM Health</h3>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    <Widget title="Reactive vs Recurring Work Orders" className="h-[320px]" data={reactiveVsRecurringData}>
                        {totalPMWOs === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center text-slate-400 text-[13px] gap-2">
                                <Clock className="w-8 h-8 opacity-30 text-primary" />
                                <span>No work orders recorded in this period</span>
                            </div>
                        ) : (
                            <div className="h-full w-full flex flex-col justify-between">
                                <div className="relative h-[200px] w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <PieChart>
                                            <Pie 
                                                data={reactiveVsRecurringData} 
                                                innerRadius={55} 
                                                outerRadius={75} 
                                                paddingAngle={recurringCount > 0 && reactiveCount > 0 ? 4 : 0} 
                                                dataKey="value"
                                            >
                                                {reactiveVsRecurringData.map((entry, index) => (
                                    <Cell key={`pm-cell-${index}`} fill={entry.fill} />
                                ))}
                                            </Pie>
                                            <Tooltip 
                                                formatter={(value: any, name: any) => [`${value} Work Orders`, name]}
                                                contentStyle={{ borderRadius: '8px', fontSize: '12px', border: '1px solid #E2E8F0' }}
                                            />
                                            <Legend verticalAlign="bottom" height={36} iconType="circle" />
                                        </PieChart>
                                    </ResponsiveContainer>
                                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none pb-8">
                                        <span className="text-[20px] font-semibold text-slate-800 dark:text-slate-100 tracking-tight leading-none">{recurringPct}%</span>
                                        <span className="text-[11px] font-bold text-slate-400 mt-0.5">Recurring</span>
                                    </div>
                                </div>
                                <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-slate-850 rounded-lg text-[12px] font-medium text-slate-600 dark:text-slate-300 border border-slate-100 dark:border-slate-800">
                                    <span>Total: <strong className="text-slate-800 dark:text-slate-100">{totalPMWOs} WOs</strong></span>
                                    <span>Recurring: <strong className="text-blue-600 dark:text-blue-400">{recurringCount}</strong> | Reactive: <strong className="text-rose-600 dark:text-rose-400">{reactiveCount}</strong></span>
                                </div>
                            </div>
                        )}
                    </Widget>

                    <Widget title="PM Asset Coverage" className="h-[320px]" data={assetCoverageData}>
                        {totalAssets === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center text-slate-400 text-[13px] gap-2">
                                <ShieldCheck className="w-8 h-8 opacity-30 text-primary" />
                                <span>No assets configured in this organization</span>
                            </div>
                        ) : (
                            <div className="h-full w-full flex flex-col justify-between">
                                <div className="relative h-[200px] w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <PieChart>
                                            <Pie 
                                                data={assetCoverageData} 
                                                innerRadius={55} 
                                                outerRadius={75} 
                                                paddingAngle={coveredAssets > 0 && notCoveredAssets > 0 ? 4 : 0} 
                                                dataKey="value"
                                            >
                                                {assetCoverageData.map((entry, index) => (
                                    <Cell key={`cov-cell-${index}`} fill={entry.fill} />
                                ))}
                                            </Pie>
                                            <Tooltip 
                                                formatter={(value: any, name: any) => [`${value} Assets`, name]}
                                                contentStyle={{ borderRadius: '8px', fontSize: '12px', border: '1px solid #E2E8F0' }}
                                            />
                                            <Legend verticalAlign="bottom" height={36} iconType="circle" />
                                        </PieChart>
                                    </ResponsiveContainer>
                                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none pb-8">
                                        <span className="text-[20px] font-semibold text-slate-800 dark:text-slate-100 tracking-tight leading-none">{coveragePct}%</span>
                                        <span className="text-[11px] font-bold text-slate-400 mt-0.5">Covered</span>
                                    </div>
                                </div>
                                <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-slate-850 rounded-lg text-[12px] font-medium text-slate-600 dark:text-slate-300 border border-slate-100 dark:border-slate-800">
                                    <span>Total Assets: <strong className="text-slate-800 dark:text-slate-100">{totalAssets}</strong></span>
                                    <span>Protected with PM: <strong className="text-emerald-600 dark:text-emerald-400">{coveredAssets}</strong></span>
                                </div>
                            </div>
                        )}
                    </Widget>
                </div>
            </div>

            {/* Section 3: User Adoption Health */}
            <div className="space-y-6">
                <h3 className="text-[14px] font-bold text-muted-foreground text-center">User Adoption Health</h3>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    <Widget title="Users Active within 7 Days" className="h-[280px]">
                        <div className="h-full flex flex-col justify-between py-2">
                            <div className="flex items-center justify-between">
                                <div>
                                    <div className="flex items-baseline gap-2">
                                        <span className="text-[48px] font-bold text-slate-800 dark:text-slate-100 tracking-tight leading-none">
                                            {userAdoption.activeUsersLast7Days}
                                        </span>
                                        <span className="text-[14px] font-bold text-slate-500 dark:text-slate-400">Active Users</span>
                                    </div>
                                    <p className="text-[12px] text-slate-400 mt-1">Platform engagement in the past week</p>
                                </div>
                                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-2xl border border-emerald-100 dark:border-emerald-900/40 flex items-center gap-2">
                                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                    <span className="text-[12px] font-bold text-emerald-700 dark:text-emerald-400">Team Activity</span>
                                </div>
                            </div>
                            <div className="p-4 bg-slate-50/80 dark:bg-slate-800/40 rounded-xl border border-slate-100 dark:border-slate-800 space-y-2">
                                <div className="flex items-center gap-2 text-[12px] font-semibold text-slate-700 dark:text-slate-300">
                                    <Users className="w-4 h-4 text-primary" />
                                    <span>Adoption Overview</span>
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                                    Reflects technicians, managers, and requesters who logged in, created or updated work orders, or recorded time entries within the last 7 days.
                                </p>
                            </div>
                        </div>
                    </Widget>

                    <Widget title="Number of Requests Submitted" className="h-[280px]" data={userAdoption.requestVolume}>
                        <div className="h-[200px] w-full mt-2">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={userAdoption.requestVolume} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} allowDecimals={false} />
                                    <Tooltip 
                                        formatter={(value: any) => [`${value} Requests`, 'Volume']}
                                        contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }}
                                    />
                                    <Bar dataKey="value" fill="#3B82F6" radius={[6, 6, 0, 0]} barSize={36} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </Widget>
                </div>
            </div>

            {/* Section 4: Time by Worker Report */}
            <div className="space-y-6">
                <h3 className="text-[14px] font-bold text-muted-foreground text-center">Time by Worker Report</h3>
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
                    <div className="lg:col-span-1 flex flex-col items-center justify-center bg-card rounded-xl border border-border p-8 shadow-sm h-[300px] hover:shadow-md transition-all">
                        <span className="text-[42px] font-bold text-slate-800 dark:text-slate-100 mb-1">{timeReport.percentWithTime}%</span>
                        <span className="text-[11px] font-bold text-slate-400 text-center">Percent of Work Orders with Time Logged</span>
                    </div>
                    <div className="lg:col-span-3 bg-card rounded-xl border border-border shadow-sm overflow-hidden h-[300px]">
                        <table className="w-full text-left">
                            <thead className="text-white/90 bg-primary">
                                <tr className="border-b border-primary/20">
                                    {['Full Name', 'Last Logged Date', 'Time Recorded', 'Work Order Count'].map((h, i) => (
                                        <th key={i} className="px-6 py-4 text-[11px] font-semibold text-white/90 uppercase tracking-wide">{h}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {(timeReport.workerTable || []).map((worker: any, i: number) => {
                                    const formattedTime = typeof worker.totalTime === 'number' 
                                        ? worker.totalTime.toFixed(2) 
                                        : Number(worker.totalTime || 0).toFixed(2);
                                    return (
                                        <tr key={i} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors">
                                            <td className="px-6 py-4 text-[13px] font-bold text-foreground/90">{worker.name}</td>
                                            <td className="px-6 py-4 text-[13px] text-muted-foreground">{worker.lastLogged}</td>
                                            <td className="px-6 py-4 text-[13px] font-mono font-bold text-primary">{formattedTime} hrs</td>
                                            <td className="px-6 py-4 text-[13px] font-medium text-slate-600 dark:text-slate-400">{worker.woCount}</td>
                                        </tr>
                                    );
                                })}
                                {timeReport.workerTable.length === 0 && (
                                    <tr>
                                        <td colSpan={4} className="px-6 py-16 text-center text-slate-400 italic text-[13px]">
                                            <CheckCircle2 className="w-8 h-8 opacity-25 text-primary mx-auto mb-2" />
                                            No time logs recorded in this period
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
};
