import { Activity, CircleCheck, ShieldAlert, TrendingUp, Layers, MapPin, Wrench } from 'lucide-react';
import { ResponsiveContainer, BarChart, XAxis, YAxis, Tooltip, Bar, AreaChart, Area, CartesianGrid } from 'recharts';
import { cn } from '../../../lib/utils';
import { Widget } from './Widget';
import type { AnalyticsData } from '../types';

export const AssetDowntime = ({ data }: { data: AnalyticsData }) => {
    const { assetDowntime } = data || {};
    const {
        status,
        topAssets,
        locationUtilization,
        categoryUtilization,
        utilizationOverTime,
    } = assetDowntime || {
        status: { utilization: "100.0", operational: 0, nonOperational: 0 },
        topAssets: [],
        locationUtilization: [],
        categoryUtilization: [],
        utilizationOverTime: [],
        downtimeHistory: []
    };

    const operationalCount = Number(status?.operational || 0);
    const nonOperationalCount = Number(status?.nonOperational || 0);
    const totalFleet = operationalCount + nonOperationalCount;
    const fleetOnlinePct = totalFleet > 0 ? Math.round((operationalCount / totalFleet) * 100) : 100;

    const hasTrendData = (utilizationOverTime || []).length > 0;

    return (
        <div className="space-y-10 pb-16">
            {/* 1. Fleet Availability & Health Overview */}
            <div className="space-y-4">
                <div className="flex items-center gap-2 pl-1">
                    <Activity className="w-4 h-4 text-emerald-500" />
                    <h3 className="text-[12px] font-bold text-muted-foreground uppercase tracking-widest">Fleet Availability & Health</h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-card rounded-xl border border-border p-5 shadow-sm hover:shadow-md transition-all">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">Availability</span>
                            <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 border border-emerald-100 dark:border-emerald-900/40">
                                <Activity className="w-4 h-4" />
                            </div>
                        </div>
                        <div className="text-3xl font-black text-emerald-600">
                            {status?.utilization || "100.0"}%
                        </div>
                        <span className="text-xs text-slate-400 block mt-1">Fleet operational uptime</span>
                    </div>

                    <div className="bg-card rounded-xl border border-border p-5 shadow-sm hover:shadow-md transition-all">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">Operational</span>
                            <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 border border-emerald-100 dark:border-emerald-900/40">
                                <CircleCheck className="w-4 h-4" />
                            </div>
                        </div>
                        <div className="text-3xl font-black text-slate-800 dark:text-slate-100">
                            {operationalCount}
                        </div>
                        <span className="text-xs text-slate-400 block mt-1">{fleetOnlinePct}% of assets online</span>
                    </div>

                    <div className="bg-card rounded-xl border border-border p-5 shadow-sm hover:shadow-md transition-all">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">Offline / Down</span>
                            <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 border border-rose-100 dark:border-rose-900/40">
                                <ShieldAlert className="w-4 h-4" />
                            </div>
                        </div>
                        <div className="text-3xl font-black text-rose-600">
                            {nonOperationalCount}
                        </div>
                        <span className="text-xs text-slate-400 block mt-1">Requiring maintenance</span>
                    </div>

                    <div className="bg-card rounded-xl border border-border p-5 shadow-sm hover:shadow-md transition-all">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">Monitored Fleet</span>
                            <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 border border-indigo-100 dark:border-indigo-900/40">
                                <Layers className="w-4 h-4" />
                            </div>
                        </div>
                        <div className="text-3xl font-black text-slate-800 dark:text-slate-100">
                            {totalFleet}
                        </div>
                        <span className="text-xs text-slate-400 block mt-1">Tracked physical equipment</span>
                    </div>
                </div>
            </div>

            {/* 2. 7-Day Fleet Availability Trend */}
            <div className="bg-card rounded-xl border border-border p-6 shadow-sm">
                <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-emerald-500" />
                        <div>
                            <h4 className="text-[13px] font-bold text-slate-800 dark:text-slate-100">7-Day Fleet Availability Trend</h4>
                            <p className="text-[11px] text-slate-400 font-medium">Daily operational uptime percentage across all assets</p>
                        </div>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 border border-emerald-100 dark:border-emerald-900/40">
                        Trailing 7 Days
                    </span>
                </div>
                <div className="h-[220px] w-full">
                    {hasTrendData ? (
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={utilizationOverTime || []} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="utilGradient" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.2}/>
                                        <stop offset="95%" stopColor="#10B981" stopOpacity={0}/>
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                                <YAxis
                                    axisLine={false}
                                    tickLine={false}
                                    tick={{ fontSize: 11, fill: '#94A3B8' }}
                                    tickFormatter={(v) => `${v}%`}
                                    domain={[0, 100]}
                                />
                                <Tooltip
                                    formatter={(v: any) => [`${v}%`, 'Availability']}
                                    contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                                />
                                <Area type="monotone" dataKey="value" stroke="#10B981" strokeWidth={2.5} fillOpacity={1} fill="url(#utilGradient)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    ) : (
                        <div className="flex flex-col items-center justify-center h-full py-8 text-center text-slate-400">
                            <TrendingUp className="w-8 h-8 stroke-1 text-slate-300 mb-2" />
                            <p className="text-sm font-semibold text-slate-600">No Historical Availability Data</p>
                            <span className="text-xs text-slate-400 max-w-xs mt-1">
                                Daily fleet uptime trends will populate as equipment operating days accumulate.
                            </span>
                        </div>
                    )}
                </div>
            </div>

            {/* 3. Assets With Most Downtime Table */}
            <div className="space-y-4">
                <div className="flex items-center justify-between pl-1">
                    <div className="flex items-center gap-2">
                        <Wrench className="w-4 h-4 text-indigo-500" />
                        <h3 className="text-[12px] font-bold text-muted-foreground uppercase tracking-widest">Assets With Most Downtime</h3>
                    </div>
                    <span className="text-xs text-slate-400 font-medium">Ranked by accumulated downtime</span>
                </div>
                <div className="bg-card rounded-xl border border-border overflow-hidden shadow-sm">
                    <table className="w-full text-left">
                        <thead className="text-white/90 bg-primary">
                            <tr className="border-b border-primary/20">
                                {['Asset Name', 'Location', 'Operational Status', 'Downtime (Hours)', 'Downtime Events', 'Availability %'].map((h, i) => (
                                    <th key={i} className="px-6 py-4 text-[11px] font-black text-white/90 uppercase tracking-widest">{h}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {topAssets && topAssets.length > 0 ? (
                                topAssets.map((asset: any, i: number) => {
                                    const utilNum = Number(asset.utilization || 100);
                                    return (
                                        <tr key={i} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors">
                                            <td className="px-6 py-4 text-[13px] font-bold text-foreground/90">{asset.name}</td>
                                            <td className="px-6 py-4 text-[13px] text-muted-foreground">{asset.location || 'Unassigned'}</td>
                                            <td className="px-6 py-4">
                                                <div className={cn(
                                                    "inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest border",
                                                    asset.status === 'OPERATIONAL'
                                                        ? "bg-emerald-50 text-emerald-600 border-emerald-200/50 dark:bg-emerald-950/30 dark:border-emerald-800"
                                                        : asset.status === 'MAINTENANCE'
                                                        ? "bg-amber-50 text-amber-600 border-amber-200/50 dark:bg-amber-950/30 dark:border-amber-800"
                                                        : "bg-rose-50 text-rose-600 border-rose-200/50 dark:bg-rose-950/30 dark:border-rose-800"
                                                )}>
                                                    {asset.status}
                                                </div>
                                            </td>
                                            <td className="px-6 py-4 text-[13px] font-semibold text-slate-700 dark:text-slate-300">{asset.downtimeHours}h</td>
                                            <td className="px-6 py-4 text-[13px] font-medium text-slate-600 dark:text-slate-400">{asset.events}</td>
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-2">
                                                    <span className={cn(
                                                        "text-[13px] font-bold",
                                                        utilNum >= 95 ? "text-emerald-600" : utilNum >= 85 ? "text-amber-600" : "text-rose-600"
                                                    )}>
                                                        {asset.utilization}%
                                                    </span>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td colSpan={6} className="px-6 py-12 text-center text-slate-400">
                                        <div className="flex flex-col items-center justify-center">
                                            <Activity className="w-8 h-8 text-slate-300 mb-2 stroke-1" />
                                            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">No Asset Downtime Recorded</p>
                                            <span className="text-[11px] text-slate-400 mt-0.5">
                                                All active assets have operated at full availability during this period.
                                            </span>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* 4. Geographic & Category Utilization Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <Widget title="Utilization % by Location" data={locationUtilization}>
                    <div className="h-[250px] w-full">
                        {locationUtilization && locationUtilization.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={locationUtilization} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                                    <XAxis type="number" domain={[0, 100]} hide />
                                    <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fontSize: 11, fontWeight: 700, fill: '#64748B' }} width={140} />
                                    <Tooltip
                                        formatter={(val: any) => [`${val}%`, 'Utilization']}
                                        contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                                    />
                                    <Bar dataKey="value" fill="#60A5FA" radius={[0, 4, 4, 0]} barSize={22} />
                                </BarChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="flex flex-col items-center justify-center h-full text-center text-slate-400 py-8">
                                <MapPin className="w-8 h-8 text-slate-300 mb-2 stroke-1" />
                                <p className="text-xs font-semibold text-slate-600">No Location Records</p>
                                <span className="text-[11px] text-slate-400 mt-1 max-w-xs">Assign locations to assets to visualize geographic equipment availability.</span>
                            </div>
                        )}
                    </div>
                </Widget>

                <Widget title="Utilization % by Category" data={categoryUtilization}>
                    <div className="h-[250px] w-full">
                        {categoryUtilization && categoryUtilization.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={categoryUtilization} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                                    <XAxis type="number" domain={[0, 100]} hide />
                                    <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fontSize: 11, fontWeight: 700, fill: '#64748B' }} width={140} />
                                    <Tooltip
                                        formatter={(val: any) => [`${val}%`, 'Utilization']}
                                        contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                                    />
                                    <Bar dataKey="value" fill="#34D399" radius={[0, 4, 4, 0]} barSize={22} />
                                </BarChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="flex flex-col items-center justify-center h-full text-center text-slate-400 py-8">
                                <Layers className="w-8 h-8 text-slate-300 mb-2 stroke-1" />
                                <p className="text-xs font-semibold text-slate-600">No Category Records</p>
                                <span className="text-[11px] text-slate-400 mt-1 max-w-xs">Assign categories to assets to visualize asset family availability.</span>
                            </div>
                        )}
                    </div>
                </Widget>
            </div>
        </div>
    );
};
