import { motion } from 'framer-motion';
import { CircleCheck, RefreshCcw, MapPin, Users, User, Clock, AlertTriangle, Layers, CheckCircle2 } from 'lucide-react';
import { ResponsiveContainer, BarChart, CartesianGrid, XAxis, YAxis, Tooltip, Bar, PieChart, Pie, Cell } from 'recharts';
import { Widget, StatBox } from './Widget';
import type { AnalyticsData } from '../types';

export const TeamPerformance = ({ data }: { data: AnalyticsData }) => {
    const { teamPerformance } = data || {};
    const { monthlyTrend, topTechnicians, topLocations, typeMix, backlog } = teamPerformance || {
        monthlyTrend: [],
        topTechnicians: [],
        topLocations: [],
        typeMix: [],
        backlog: {
            priority: { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, NONE: 0 },
            type: { PREVENTIVE: 0, REACTIVE: 0, OTHER: 0 },
            deferred: 0,
            total: 0
        }
    };

    const totalCreated = data?.overview?.totalWorkOrders || 0;
    const totalCompleted = data?.statusReport?.summary?.completed || 0;
    const completionRate = totalCreated > 0
        ? ((totalCompleted / totalCreated) * 100).toFixed(1)
        : totalCompleted > 0 ? '100.0' : '0.0';

    const displayTechnicians = topTechnicians || [];
    const displayLocations = topLocations || [];

    const totalMixValue = (typeMix || []).reduce((acc: number, item: any) => acc + (Number(item.value) || 0), 0);
    const hasMixData = totalMixValue > 0;

    const maxTechCount = Math.max(...displayTechnicians.map((t: any) => t.count || 0), 1);
    const maxLocCount = Math.max(...displayLocations.map((l: any) => l.count || 0), 1);

    const backlogTotal = backlog?.total || 0;
    const criticalCount = backlog?.priority?.CRITICAL || 0;
    const highCount = backlog?.priority?.HIGH || 0;
    const mediumCount = backlog?.priority?.MEDIUM || 0;
    const lowCount = backlog?.priority?.LOW || 0;
    const noneCount = backlog?.priority?.NONE || 0;
    const deferredCount = backlog?.deferred || 0;
    const urgentCount = criticalCount + highCount;

    const criticalPct = backlogTotal > 0 ? Math.round((criticalCount / backlogTotal) * 100) : 0;
    const highPct = backlogTotal > 0 ? Math.round((highCount / backlogTotal) * 100) : 0;
    const mediumPct = backlogTotal > 0 ? Math.round((mediumCount / backlogTotal) * 100) : 0;
    const lowPct = backlogTotal > 0 ? Math.round((lowCount / backlogTotal) * 100) : 0;

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Widget 1: Work Order Completion Rate & Velocity */}
            <Widget title="Work Order Completion Rate" data={monthlyTrend}>
                <div className="flex flex-col h-full">
                    <div className="flex items-center gap-2 mb-4">
                        <CircleCheck className="w-4 h-4 text-emerald-500" />
                        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">Execution Velocity</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                        <StatBox title="Created" value={totalCreated} color="indigo" />
                        <StatBox title="Completed" value={totalCompleted} color="emerald" />
                        <StatBox title="Completion Rate" value={`${completionRate}%`} color="blue" />
                    </div>
                    <div className="h-[210px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={monthlyTrend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" opacity={0.6} />
                                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                                <YAxis hide domain={[0, 'auto']} />
                                <Tooltip
                                    cursor={{ fill: 'rgba(241, 245, 249, 0.6)' }}
                                    contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                                />
                                <Bar dataKey="created" name="Created" fill="#6366F1" radius={[4, 4, 0, 0]} barSize={20} />
                                <Bar dataKey="completed" name="Completed" fill="#10B981" radius={[4, 4, 0, 0]} barSize={20} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                    <div className="flex items-center justify-center gap-6 mt-2 pt-2 border-t border-slate-100 text-xs text-slate-500 font-medium">
                        <div className="flex items-center gap-2">
                            <span className="w-3 h-3 rounded-sm inline-block" style={{ backgroundColor: '#6366F1' }} />
                            <span>Created</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="w-3 h-3 rounded-sm inline-block" style={{ backgroundColor: '#10B981' }} />
                            <span>Completed</span>
                        </div>
                    </div>
                </div>
            </Widget>

            {/* Widget 2: Preventive vs. Reactive Mix */}
            <Widget title="Preventive vs. Reactive Mix" data={typeMix}>
                <div className="flex flex-col h-full">
                    <div className="flex items-center gap-2 mb-4">
                        <RefreshCcw className="w-4 h-4 text-primary/80" />
                        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">Maintenance Balance</span>
                    </div>
                    {hasMixData ? (
                        <>
                            <div className="h-[200px] w-full relative">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={typeMix}
                                            innerRadius={55}
                                            outerRadius={75}
                                            paddingAngle={4}
                                            dataKey="value"
                                        >
                                            {(typeMix || []).map((entry: any, index: number) => (
                                                <Cell key={`cell-${index}`} fill={entry.color} />
                                            ))}
                                        </Pie>
                                        <Tooltip
                                            contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                                        />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-4 mt-2 pt-2 border-t border-slate-100">
                                {(typeMix || []).map((entry: any, idx: number) => {
                                    const pct = totalMixValue > 0 ? Math.round((entry.value / totalMixValue) * 100) : 0;
                                    return (
                                        <div key={idx} className="flex items-center gap-1.5 text-xs text-slate-600 font-medium">
                                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
                                            <span>{entry.name}: <strong className="text-slate-800">{entry.value}</strong> ({pct}%)</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </>
                    ) : (
                        <div className="flex flex-col items-center justify-center flex-1 py-12 text-center text-slate-400">
                            <RefreshCcw className="w-8 h-8 stroke-1 text-slate-300 mb-2 animate-pulse" />
                            <p className="text-sm font-semibold text-slate-600">No Maintenance Records</p>
                            <span className="text-xs text-slate-400 max-w-xs mt-1">
                                Create work orders with Preventive or Reactive types to visualize your operational balance.
                            </span>
                        </div>
                    )}
                </div>
            </Widget>

            {/* Widget 3: Operational Backlog & Workload Health (Spanning 2 Columns) */}
            <div className="lg:col-span-2">
                <Widget title="Operational Backlog & Workload Health">
                    <div className="flex flex-col space-y-6">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <Clock className="w-4 h-4 text-indigo-500" />
                                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">Active Outstanding Work Orders</span>
                            </div>
                            {urgentCount > 0 && (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-600 border border-rose-200">
                                    <AlertTriangle className="w-3.5 h-3.5" />
                                    {urgentCount} Critical / High Priority
                                </span>
                            )}
                        </div>

                        {/* Top Summary Cards */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                            <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-100 dark:border-slate-800">
                                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Total Backlog</span>
                                <span className="text-2xl font-black text-slate-800 dark:text-slate-100">{backlogTotal}</span>
                                <span className="text-xs text-slate-400 block mt-0.5">Tickets awaiting closure</span>
                            </div>
                            <div className="bg-rose-50/50 dark:bg-rose-950/20 p-4 rounded-xl border border-rose-100 dark:border-rose-900/40">
                                <span className="text-[11px] font-bold text-rose-600 uppercase tracking-wider block mb-1">High & Critical</span>
                                <span className="text-2xl font-black text-rose-700 dark:text-rose-400">{urgentCount}</span>
                                <span className="text-xs text-rose-500/80 block mt-0.5">{backlogTotal > 0 ? Math.round((urgentCount / backlogTotal) * 100) : 0}% of active workload</span>
                            </div>
                            <div className="bg-amber-50/50 dark:bg-amber-950/20 p-4 rounded-xl border border-amber-100 dark:border-amber-900/40">
                                <span className="text-[11px] font-bold text-amber-600 uppercase tracking-wider block mb-1">Deferred Work</span>
                                <span className="text-2xl font-black text-amber-700 dark:text-amber-400">{deferredCount}</span>
                                <span className="text-xs text-amber-500/80 block mt-0.5">Scheduled for later dates</span>
                            </div>
                            <div className="bg-indigo-50/50 dark:bg-indigo-950/20 p-4 rounded-xl border border-indigo-100 dark:border-indigo-900/40">
                                <span className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider block mb-1">Preventive PMs</span>
                                <span className="text-2xl font-black text-indigo-700 dark:text-indigo-400">{backlog?.type?.PREVENTIVE || 0}</span>
                                <span className="text-xs text-indigo-500/80 block mt-0.5">Scheduled inspections</span>
                            </div>
                        </div>

                        {/* Priority Breakdown Stacked Bar */}
                        <div>
                            <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
                                <span>Urgency Breakdown</span>
                                <span>{backlogTotal} Total Open Tickets</span>
                            </div>
                            {backlogTotal > 0 ? (
                                <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 flex overflow-hidden">
                                    {criticalCount > 0 && (
                                        <div
                                            style={{ width: `${(criticalCount / backlogTotal) * 100}%` }}
                                            className="bg-red-500 h-full transition-all"
                                            title={`Critical: ${criticalCount} (${criticalPct}%)`}
                                        />
                                    )}
                                    {highCount > 0 && (
                                        <div
                                            style={{ width: `${(highCount / backlogTotal) * 100}%` }}
                                            className="bg-amber-500 h-full transition-all"
                                            title={`High: ${highCount} (${highPct}%)`}
                                        />
                                    )}
                                    {mediumCount > 0 && (
                                        <div
                                            style={{ width: `${(mediumCount / backlogTotal) * 100}%` }}
                                            className="bg-blue-500 h-full transition-all"
                                            title={`Medium: ${mediumCount} (${mediumPct}%)`}
                                        />
                                    )}
                                    {lowCount > 0 && (
                                        <div
                                            style={{ width: `${(lowCount / backlogTotal) * 100}%` }}
                                            className="bg-emerald-500 h-full transition-all"
                                            title={`Low: ${lowCount} (${lowPct}%)`}
                                        />
                                    )}
                                    {noneCount > 0 && (
                                        <div
                                            style={{ width: `${(noneCount / backlogTotal) * 100}%` }}
                                            className="bg-slate-400 h-full transition-all"
                                            title={`None: ${noneCount}`}
                                        />
                                    )}
                                </div>
                            ) : (
                                <div className="h-3 w-full rounded-full bg-emerald-100 dark:bg-emerald-950/40 flex items-center justify-center text-[10px] text-emerald-600 font-bold">
                                    Zero backlog — All work orders completed!
                                </div>
                            )}

                            {/* Priority Legend Cards */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
                                <div className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
                                    <span className="w-3 h-3 rounded-full bg-red-500 flex-shrink-0" />
                                    <div>
                                        <p className="text-[11px] font-bold text-slate-500">Critical</p>
                                        <p className="text-sm font-black text-slate-800 dark:text-slate-100">
                                            {criticalCount} <span className="text-[11px] font-normal text-slate-400">({criticalPct}%)</span>
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
                                    <span className="w-3 h-3 rounded-full bg-amber-500 flex-shrink-0" />
                                    <div>
                                        <p className="text-[11px] font-bold text-slate-500">High</p>
                                        <p className="text-sm font-black text-slate-800 dark:text-slate-100">
                                            {highCount} <span className="text-[11px] font-normal text-slate-400">({highPct}%)</span>
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
                                    <span className="w-3 h-3 rounded-full bg-blue-500 flex-shrink-0" />
                                    <div>
                                        <p className="text-[11px] font-bold text-slate-500">Medium</p>
                                        <p className="text-sm font-black text-slate-800 dark:text-slate-100">
                                            {mediumCount} <span className="text-[11px] font-normal text-slate-400">({mediumPct}%)</span>
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
                                    <span className="w-3 h-3 rounded-full bg-emerald-500 flex-shrink-0" />
                                    <div>
                                        <p className="text-[11px] font-bold text-slate-500">Low</p>
                                        <p className="text-sm font-black text-slate-800 dark:text-slate-100">
                                            {lowCount} <span className="text-[11px] font-normal text-slate-400">({lowPct}%)</span>
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </Widget>
            </div>

            {/* Widget 4: Top Technicians & Teams */}
            <Widget title="Completed Work Orders - Top Technicians & Teams" data={displayTechnicians}>
                {displayTechnicians.length > 0 ? (
                    <div className="space-y-4">
                        {displayTechnicians.map((tech: any, i: number) => {
                            const isTeam = tech.isTeam || (tech.name && tech.name.startsWith('Team:'));
                            return (
                                <div key={i} className="flex items-center justify-between group">
                                    <div className="flex items-center gap-3">
                                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold border ${
                                            isTeam 
                                                ? 'bg-indigo-50 text-indigo-600 border-indigo-200' 
                                                : 'bg-muted text-muted-foreground border-border'
                                        }`}>
                                            {isTeam ? <Users className="w-3.5 h-3.5" /> : (tech.avatar || 'U')}
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-[14px] font-medium text-foreground/90">{tech.name}</span>
                                            {isTeam && <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-500">Assigned Team</span>}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-4 flex-1 max-w-[200px] ml-4">
                                        <div className="h-2 flex-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                            <motion.div
                                                initial={{ width: 0 }}
                                                animate={{ width: `${(tech.count / maxTechCount) * 100}%` }}
                                                className={`h-full rounded-full ${isTeam ? 'bg-indigo-500' : 'bg-emerald-500'}`}
                                            />
                                        </div>
                                        <span className="text-[13px] font-bold text-muted-foreground w-8 text-right">{tech.count}</span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center py-12 text-center text-slate-400">
                        <Users className="w-8 h-8 stroke-1 text-slate-300 mb-2" />
                        <p className="text-sm font-semibold text-slate-600">No Completions Yet</p>
                        <span className="text-xs text-slate-400 max-w-xs mt-1">
                            Completed work orders assigned to technicians or teams will appear here.
                        </span>
                    </div>
                )}
            </Widget>

            {/* Widget 5: Top Locations */}
            <Widget title="Completed Work Orders - Top Locations" data={displayLocations}>
                {displayLocations.length > 0 ? (
                    <div className="space-y-4">
                        {displayLocations.map((loc: any, i: number) => (
                            <div key={i} className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-full bg-amber-50 dark:bg-amber-950/30 flex items-center justify-center border border-amber-200 dark:border-amber-900/50">
                                        <MapPin className="w-4 h-4 text-amber-500" />
                                    </div>
                                    <span className="text-[14px] font-medium text-foreground/90 truncate max-w-[180px]">{loc.name}</span>
                                </div>
                                <div className="flex items-center gap-4 flex-1 max-w-[200px] ml-4">
                                    <div className="h-2 flex-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                        <motion.div
                                            initial={{ width: 0 }}
                                            animate={{ width: `${(loc.count / maxLocCount) * 100}%` }}
                                            className="h-full bg-amber-500 rounded-full"
                                        />
                                    </div>
                                    <span className="text-[13px] font-bold text-muted-foreground w-8 text-right">{loc.count}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center py-12 text-center text-slate-400">
                        <MapPin className="w-8 h-8 stroke-1 text-slate-300 mb-2" />
                        <p className="text-sm font-semibold text-slate-600">No Location Records</p>
                        <span className="text-xs text-slate-400 max-w-xs mt-1">
                            Work orders completed with assigned locations will populate this leaderboard.
                        </span>
                    </div>
                )}
            </Widget>
        </div>
    );
};
