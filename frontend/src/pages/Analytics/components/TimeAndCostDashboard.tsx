import { Info } from 'lucide-react';
import { 
    ResponsiveContainer, 
    AreaChart, 
    CartesianGrid, 
    XAxis, 
    YAxis, 
    Tooltip, 
    Legend, 
    Area, 
    BarChart, 
    Bar 
} from 'recharts';
import { Widget } from './Widget';
import type { AnalyticsData } from '../types';

export const TimeAndCostDashboard = ({ data }: { data: AnalyticsData }) => {
    const { timeAndCost } = data || {};
    const { summary, workerTime, costTrends, hoursPerAsset } = timeAndCost || {
        summary: { hoursWorked: 0, partCost: 0, laborCost: 0, additionalCost: 0, totalCost: 0 },
        workerTime: [],
        costTrends: [],
        hoursPerAsset: []
    };

    const summarySafe = summary || { hoursWorked: 0, partCost: 0, laborCost: 0, additionalCost: 0, totalCost: 0 };
    const workerTimeSafe = workerTime || [];
    const costTrendsSafe = costTrends || [];
    const hoursPerAssetSafe = hoursPerAsset || [];

    const hoursWorkedFormatted = Number(summarySafe.hoursWorked ?? 0).toFixed(2);

    return (
        <div className="space-y-12 pb-20 font-inter">

            <p className="text-center text-[13px] font-medium text-muted-foreground italic py-2">
                How are we spending our time and money?
            </p>

            <div className="bg-[#FEFCE8] border border-amber-100 p-4 rounded-xl flex items-center gap-3">
                <div className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                <p className="text-[11px] font-bold text-amber-900 leading-relaxed">
                    <span className="font-black">Aug 31, 2023 Update:</span> The "Worker Time" tile reflects the total time logged by each worker across completed work orders, replacing the previous tile which grouped all labor under the primary assignee.
                </p>
            </div>

            {/* KPI Row */}
            <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
                <div className="grid grid-cols-2 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-border">
                    {[
                        { label: 'Hours Worked', value: hoursWorkedFormatted, prefix: '' },
                        { label: 'Part Cost', value: Number(summarySafe.partCost ?? 0).toFixed(2), prefix: '$' },
                        { label: 'Labor Cost', value: Number(summarySafe.laborCost ?? 0).toFixed(2), prefix: '$' },
                        { label: 'Additional Cost', value: Number(summarySafe.additionalCost ?? 0).toFixed(2), prefix: '$' },
                        { label: 'Total Cost', value: Number(summarySafe.totalCost ?? 0).toFixed(2), prefix: '$' },
                    ].map((stat, i) => (
                        <div key={i} className="p-8 flex flex-col items-center justify-center text-center group hover:bg-transparent transition-colors">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">{stat.label}</span>
                            <span className="text-[32px] font-black text-slate-800 tracking-tighter">
                                {stat.prefix}{stat.value}
                            </span>
                        </div>
                    ))}
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Worker Time Table */}
                <Widget title="Worker Time" className="h-[500px]" data={workerTimeSafe}>
                    <div className="overflow-auto h-full">
                        <table className="w-full text-left">
                            <thead className="text-white/90 bg-primary sticky top-0 z-10">
                                <tr className="border-b border-primary/20">
                                    {['Worker Full Name', 'Work Orders', 'Total Time Logged (Hrs)', 'Total Labor Cost'].map((h, i) => (
                                        <th key={i} className="px-4 py-3 text-[11px] font-black text-white/90 uppercase tracking-widest">{h}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {workerTimeSafe.length > 0 ? (
                                    (workerTimeSafe || []).map((row: any, i: number) => (
                                        <tr key={i} className="hover:bg-slate-50/50 transition-colors">
                                            <td className="px-4 py-4 text-[13px] font-bold text-foreground/90">{row.name}</td>
                                            <td className="px-4 py-4 text-[13px] text-muted-foreground">{row.workOrders}</td>
                                            <td className="px-4 py-4 text-[13px] font-bold text-slate-800">{row.time} hrs</td>
                                            <td className="px-4 py-4 text-[13px] font-black text-emerald-600">${row.cost}</td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={4} className="py-20 text-center">
                                            <div className="flex flex-col items-center gap-4 text-slate-300">
                                                <Info className="w-8 h-8 opacity-20" />
                                                <span className="text-[12px] font-bold uppercase tracking-widest text-slate-400">No worker hours recorded</span>
                                            </div>
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </Widget>

                {/* Cost Trends Chart */}
                <Widget title="Cost Trends" className="h-[500px]" data={costTrendsSafe}>
                    <div className="h-full flex flex-col">
                        <div className="flex-1 w-full mt-4">
                            {costTrendsSafe.length > 0 ? (
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={costTrendsSafe} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                                        <Tooltip 
                                            formatter={(value: any, name: any) => [`$${Number(value).toFixed(2)}`, name]}
                                            contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                                        />
                                        <Legend verticalAlign="bottom" height={36} iconType="circle" />
                                        <Area type="monotone" dataKey="parts" name="Parts Cost" stackId="1" stroke="#6366F1" fill="#6366F1" fillOpacity={0.6} />
                                        <Area type="monotone" dataKey="additional" name="Additional Cost" stackId="1" stroke="#10B981" fill="#10B981" fillOpacity={0.6} />
                                        <Area type="monotone" dataKey="labor" name="Labor Cost" stackId="1" stroke="#F59E0B" fill="#F59E0B" fillOpacity={0.6} />
                                    </AreaChart>
                                </ResponsiveContainer>
                            ) : (
                                <div className="h-full flex flex-col items-center justify-center gap-6">
                                    <div className="text-center">
                                        <span className="text-[11px] font-black text-slate-400 uppercase tracking-widest">No cost data found for this period</span>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </Widget>
            </div>

            {/* Hours per Asset */}
            <Widget 
                title="Hours per Asset" 
                subtitle="Labor hours invested per equipment asset" 
                className="min-h-[380px]" 
                data={hoursPerAssetSafe}
            >
                <div className="h-[280px] w-full pt-4">
                    {hoursPerAssetSafe.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={hoursPerAssetSafe} margin={{ top: 10, right: 30, left: 10, bottom: 20 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                                <XAxis 
                                    dataKey="name" 
                                    axisLine={false} 
                                    tickLine={false} 
                                    tick={{ fontSize: 12, fill: '#475569', fontWeight: 600 }} 
                                />
                                <YAxis 
                                    axisLine={false} 
                                    tickLine={false} 
                                    tick={{ fontSize: 11, fill: '#94A3B8' }} 
                                    unit="h"
                                />
                                <Tooltip 
                                    formatter={(val: any) => [`${Number(val).toFixed(2)} hrs`, 'Hours Spent']}
                                    labelFormatter={(label) => `Asset: ${label}`}
                                    contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                                />
                                <Bar 
                                    dataKey="value" 
                                    name="Hours" 
                                    fill="#10B981" 
                                    radius={[6, 6, 0, 0]} 
                                    maxBarSize={60} 
                                />
                            </BarChart>
                        </ResponsiveContainer>
                    ) : (
                        <div className="h-full flex flex-col items-center justify-center text-center gap-3 text-slate-300">
                            <Info className="w-8 h-8 opacity-40 text-slate-400" />
                            <span className="text-[12px] font-bold uppercase tracking-widest text-slate-400">
                                No asset hours recorded in this period
                            </span>
                        </div>
                    )}
                </div>
            </Widget>
        </div>
    );
};
