import { cn } from '../../../lib/utils';
import { ResponsiveContainer, AreaChart, CartesianGrid, XAxis, YAxis, Tooltip, Area, BarChart, Bar } from 'recharts';
import { Receipt, TrendingUp, DollarSign, Package, Clock, Percent, AlertCircle, CheckCircle2, MapPin } from 'lucide-react';
import type { AnalyticsData } from '../types';

const getCurrencySymbol = (currency?: string) => {
    switch ((currency || 'USD').toUpperCase()) {
        case 'EUR': return '€';
        case 'GBP': return '£';
        case 'INR': return '₹';
        case 'JPY': return '¥';
        case 'CAD': case 'AUD': case 'USD': default: return '$';
    }
};

export const CostMaintenance = ({ data }: { data: AnalyticsData }) => {
    const { costMaintenance } = data || {};
    const { stats, weeklyTrend, breakouts, avgCosts, costAsPctOfRav, currency } = (costMaintenance as any) || {
        stats: { labor: 0, parts: 0, other: 0, total: 0 },
        weeklyTrend: [],
        breakouts: { asset: [], category: [], location: [] },
        avgCosts: { reactive: 0, preventive: 0, all: 0 },
        costAsPctOfRav: '0.00',
        currency: 'USD'
    };

    const currencySymbol = getCurrencySymbol(currency);
    const safeStats = stats || { labor: 0, parts: 0, other: 0, total: 0 };
    const totalCost = Number(safeStats.total || 0);

    const laborPct = totalCost > 0 ? Math.round((Number(safeStats.labor || 0) / totalCost) * 100) : 0;
    const partsPct = totalCost > 0 ? Math.round((Number(safeStats.parts || 0) / totalCost) * 100) : 0;
    const otherPct = totalCost > 0 ? Math.round((Number(safeStats.other || 0) / totalCost) * 100) : 0;

    const hasWeeklySpend = (weeklyTrend || []).some((w: any) => (w.cost || 0) > 0);

    const formatCurrency = (val: number) =>
        `${currencySymbol}${Number(val || 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

    return (
        <div className="space-y-8">
            {/* 1. Top Executive Cost Overview Strip */}
            <div className="space-y-4">
                <div className="flex items-center gap-2 pl-1">
                    <DollarSign className="w-4 h-4 text-emerald-500" />
                    <h3 className="text-[12px] font-bold text-muted-foreground uppercase tracking-widest">Financial Overview</h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-card rounded-xl border border-border p-5 shadow-sm hover:shadow-md transition-all">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">Total Spend</span>
                            <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 border border-indigo-100 dark:border-indigo-900/40">
                                <DollarSign className="w-4 h-4" />
                            </div>
                        </div>
                        <div className="text-2xl font-black text-slate-800 dark:text-slate-100">
                            {formatCurrency(totalCost)}
                        </div>
                        <span className="text-xs text-slate-400 block mt-1">Realized maintenance spend</span>
                    </div>

                    <div className="bg-card rounded-xl border border-border p-5 shadow-sm hover:shadow-md transition-all">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">Labor Cost</span>
                            <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 border border-emerald-100 dark:border-emerald-900/40">
                                <Clock className="w-4 h-4" />
                            </div>
                        </div>
                        <div className="text-2xl font-black text-emerald-600">
                            {formatCurrency(safeStats.labor || 0)}
                        </div>
                        <span className="text-xs text-slate-400 block mt-1">{laborPct}% of total expenditure</span>
                    </div>

                    <div className="bg-card rounded-xl border border-border p-5 shadow-sm hover:shadow-md transition-all">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">Parts & Materials</span>
                            <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 border border-blue-100 dark:border-blue-900/40">
                                <Package className="w-4 h-4" />
                            </div>
                        </div>
                        <div className="text-2xl font-black text-blue-600">
                            {formatCurrency(safeStats.parts || 0)}
                        </div>
                        <span className="text-xs text-slate-400 block mt-1">{partsPct}% of total expenditure</span>
                    </div>

                    <div className="bg-card rounded-xl border border-border p-5 shadow-sm hover:shadow-md transition-all">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">% of Asset Value</span>
                            <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 border border-amber-100 dark:border-amber-900/40">
                                <Percent className="w-4 h-4" />
                            </div>
                        </div>
                        <div className="text-2xl font-black text-amber-600">
                            {costAsPctOfRav || '0.00'}%
                        </div>
                        <span className="text-xs text-slate-400 block mt-1">SMRP Benchmark: &lt; 3.0%</span>
                    </div>
                </div>
            </div>

            {/* 2. Operational Cost Efficiency Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-card rounded-xl border border-border p-5 shadow-sm flex items-center justify-between">
                    <div>
                        <span className="text-[11px] font-bold text-rose-500 uppercase tracking-wider block mb-1">Avg Reactive Cost</span>
                        <div className="text-xl font-black text-slate-800 dark:text-slate-100">
                            {formatCurrency(avgCosts?.reactive || 0)}
                        </div>
                        <span className="text-xs text-slate-400">Per reactive work order</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-600 border border-rose-100 dark:border-rose-900/40">
                        <AlertCircle className="w-5 h-5" />
                    </div>
                </div>

                <div className="bg-card rounded-xl border border-border p-5 shadow-sm flex items-center justify-between">
                    <div>
                        <span className="text-[11px] font-bold text-emerald-500 uppercase tracking-wider block mb-1">Avg Preventive Cost</span>
                        <div className="text-xl font-black text-slate-800 dark:text-slate-100">
                            {formatCurrency(avgCosts?.preventive || 0)}
                        </div>
                        <span className="text-xs text-slate-400">Per scheduled PM</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 border border-emerald-100 dark:border-emerald-900/40">
                        <CheckCircle2 className="w-5 h-5" />
                    </div>
                </div>

                <div className="bg-card rounded-xl border border-border p-5 shadow-sm flex items-center justify-between">
                    <div>
                        <span className="text-[11px] font-bold text-amber-500 uppercase tracking-wider block mb-1">Other & Misc Expenses</span>
                        <div className="text-xl font-black text-slate-800 dark:text-slate-100">
                            {formatCurrency(safeStats.other || 0)}
                        </div>
                        <span className="text-xs text-slate-400">{otherPct}% of total expenditure</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 text-amber-600 border border-amber-100 dark:border-amber-900/40">
                        <Receipt className="w-5 h-5" />
                    </div>
                </div>
            </div>

            {/* 3. Trailing 4-Weeks Expenditure Trend */}
            <div className="bg-card rounded-xl border border-border p-6 shadow-sm">
                <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-indigo-500" />
                        <div>
                            <h4 className="text-[13px] font-bold text-slate-800 dark:text-slate-100">Weekly Expenditure Trend</h4>
                            <p className="text-[11px] text-slate-400 font-medium">Trailing 4 Weeks Maintenance Costs</p>
                        </div>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        Historical Trailing Trend
                    </span>
                </div>
                <div className="h-[280px] w-full">
                    {hasWeeklySpend ? (
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={weeklyTrend || []} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="costGradient" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#6366F1" stopOpacity={0.2}/>
                                        <stop offset="95%" stopColor="#6366F1" stopOpacity={0}/>
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                                <YAxis
                                    axisLine={false}
                                    tickLine={false}
                                    tick={{ fontSize: 11, fill: '#94A3B8' }}
                                    tickFormatter={(v) => `${currencySymbol}${v}`}
                                    domain={[0, 'auto']}
                                />
                                <Tooltip
                                    formatter={(v: any) => [`${currencySymbol}${Number(v).toLocaleString()}`, 'Cost']}
                                    contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                                />
                                <Area type="monotone" dataKey="cost" stroke="#6366F1" strokeWidth={3} fillOpacity={1} fill="url(#costGradient)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    ) : (
                        <div className="flex flex-col items-center justify-center h-full py-8 text-center text-slate-400">
                            <TrendingUp className="w-8 h-8 stroke-1 text-slate-300 mb-2" />
                            <p className="text-sm font-semibold text-slate-600">Zero Expenditure in Trailing 4 Weeks</p>
                            <span className="text-xs text-slate-400 max-w-xs mt-1">
                                Work orders with labor, parts, or expense costs will plot expenditures over time here.
                            </span>
                        </div>
                    )}
                </div>
            </div>

            {/* 4. Cost Breakouts (Asset, Category, Location) */}
            <div className="space-y-4">
                <div className="flex items-center gap-2 pl-1">
                    <Receipt className="w-4 h-4 text-primary/80" />
                    <h3 className="text-[12px] font-bold text-muted-foreground uppercase tracking-widest">Cost Breakouts</h3>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {[
                        { title: 'Asset', key: 'asset', icon: Package },
                        { title: 'Work Order Category', key: 'category', icon: Receipt },
                        { title: 'Location', key: 'location', icon: MapPin }
                    ].map(({ title, key, icon: Icon }, i) => {
                        const chartData = (breakouts as any)?.[key] || [];
                        const hasCostData = chartData.length > 0 && chartData.some((d: any) => (d.value || 0) > 0);

                        return (
                            <div key={i} className="bg-card rounded-xl border border-border p-6 shadow-sm min-h-[340px] flex flex-col">
                                <div className="flex items-center justify-between mb-4">
                                    <span className="text-[12px] font-bold text-muted-foreground uppercase tracking-widest">{title}</span>
                                    <Icon className="w-4 h-4 text-slate-400" />
                                </div>
                                <div className="flex-1 w-full flex flex-col justify-center">
                                    {hasCostData ? (
                                        <ResponsiveContainer width="100%" height={240}>
                                            <BarChart data={chartData} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                                                <XAxis type="number" hide />
                                                <YAxis
                                                    dataKey="name"
                                                    type="category"
                                                    axisLine={false}
                                                    tickLine={false}
                                                    tick={{ fontSize: 11, fill: '#64748B' }}
                                                    width={110}
                                                />
                                                <Tooltip
                                                    formatter={(value: any) => [`${currencySymbol}${Number(value).toLocaleString()}`, 'Total Cost']}
                                                    contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                                                />
                                                <Bar dataKey="value" fill="#6366F1" radius={[0, 4, 4, 0]} barSize={18} />
                                            </BarChart>
                                        </ResponsiveContainer>
                                    ) : (
                                        <div className="flex flex-col items-center justify-center py-8 text-center text-slate-400">
                                            <div className="w-10 h-10 rounded-full bg-slate-50 border border-slate-100 flex items-center justify-center mb-2.5">
                                                <Icon className="w-5 h-5 text-slate-400" />
                                            </div>
                                            <p className="text-xs font-semibold text-slate-700">No {title} Expenses</p>
                                            <span className="text-[11px] text-slate-400 max-w-[200px] mt-1 leading-relaxed">
                                                Work orders associated with {title.toLowerCase()} will display cost distributions here once logged.
                                            </span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};
