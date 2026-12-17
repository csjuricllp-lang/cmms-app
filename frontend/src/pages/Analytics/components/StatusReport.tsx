import { Info } from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend, ComposedChart, CartesianGrid, XAxis, YAxis, Bar, Line } from 'recharts';
import { Widget } from './Widget';
import { CHART_COLORS } from '../dashboards';
import type { AnalyticsData } from '../types';

const STATUS_COLORS: Record<string, string> = {
    OPEN: '#3B82F6',        // Blue
    IN_PROGRESS: '#6366F1', // Indigo
    ON_HOLD: '#F59E0B',     // Amber
    COMPLETED: '#10B981',   // Emerald
    CLOSED: '#059669',      // Deep Emerald
    CANCELLED: '#EF4444',   // Rose
};

export const StatusReport = ({ data }: { data: AnalyticsData }) => {
    const { statusReport } = data || {};
    const { summary, workOrderStatus, workRemaining, totals } = statusReport || {
        summary: { total: 0, completed: 0, compliant: 0, avgCycleTimeDays: 0 },
        workOrderStatus: [],
        workRemaining: [],
        totals: { estimatedHours: 0, actualHours: 0 }
    };

    const summarySafe = summary || { total: 0, completed: 0, compliant: 0, avgCycleTimeDays: 0 };
    const totalsSafe = totals || { estimatedHours: 0, actualHours: 0 };
    const workOrderStatusSafe = workOrderStatus || [];
    const workRemainingSafe = workRemaining || [];

    const actualHoursFormatted = Number(totalsSafe.actualHours ?? 0) > 0 && Number(totalsSafe.actualHours ?? 0) < 0.1
        ? Number(totalsSafe.actualHours ?? 0).toFixed(2)
        : Number(totalsSafe.actualHours ?? 0).toFixed(1);

    const avgCycleFormatted = Number(summarySafe.avgCycleTimeDays ?? 0) > 0 && Number(summarySafe.avgCycleTimeDays ?? 0) < 0.1
        ? Number(summarySafe.avgCycleTimeDays ?? 0).toFixed(2)
        : Number(summarySafe.avgCycleTimeDays ?? 0).toFixed(1);

    return (
        <div className="space-y-12 pb-20 font-inter">
            {/* KPIs */}
            <div className="space-y-4">
                <div className="flex items-center gap-2">
                    <h3 className="text-[18px] font-black text-slate-800 tracking-tight italic uppercase">By the numbers</h3>
                    <Info className="w-4 h-4 text-slate-300" />
                </div>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-6">
                    {[
                        { label: 'Count', value: summarySafe.total ?? 0 },
                        { label: 'Complete Count', value: summarySafe.completed ?? 0 },
                        { label: 'Compliant Count', value: summarySafe.compliant ?? 0 },
                        { label: 'Deferred', value: data?.backlog?.deferred ?? 0, icon: '⏸' },
                        { label: 'Average Cycle Time (days)', value: avgCycleFormatted, icon: 'ø' },
                    ].map((stat, i) => (
                        <div key={i} className="bg-card rounded-2xl border border-border p-8 flex flex-col items-center justify-center text-center shadow-sm hover:shadow-md transition-shadow">
                            <div className="flex flex-col items-center gap-1">
                                <span className="text-[44px] font-black text-slate-800 tracking-tighter flex items-center gap-2">
                                    {stat.icon && <span className="text-[28px] text-slate-300 font-normal">{stat.icon}</span>}
                                    {stat.value}
                                </span>
                                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.15em]">{stat.label}</span>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Middle Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Work Order Status Donut */}
                <Widget title="Work Order Status" data={workOrderStatusSafe} className="h-[400px]">
                    <div className="h-full flex items-center justify-center relative">
                        {workOrderStatusSafe.length > 0 ? (
                            <div className="h-full w-full relative">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie 
                                            data={workOrderStatusSafe} 
                                            innerRadius={80} 
                                            outerRadius={120} 
                                            paddingAngle={3} 
                                            dataKey="value"
                                        >
                                            {(workOrderStatusSafe || []).map((entry: any, index: number) => {
                                                const key = String(entry.name || '').toUpperCase();
                                                const fill = STATUS_COLORS[key] || CHART_COLORS[index % CHART_COLORS.length];
                                                return <Cell key={`cell-${index}`} fill={fill} />;
                                            })}
                                        </Pie>
                                        <Tooltip 
                                            formatter={(value: any, name: any) => [`${value} Work Orders`, `Status: ${name}`]}
                                            contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                                        />
                                        <Legend 
                                            verticalAlign="bottom" 
                                            height={36} 
                                            iconType="circle"
                                            formatter={(value: any, entry: any) => {
                                                const { payload } = entry;
                                                const total = summarySafe.total || 1;
                                                const percent = ((payload.value / total) * 100).toFixed(1);
                                                return <span className="text-[12px] font-bold text-slate-700 ml-1 mr-3">{value} ({percent}%)</span>;
                                            }}
                                        />
                                    </PieChart>
                                </ResponsiveContainer>
                                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none pb-9">
                                    <span className="text-[28px] font-black text-slate-800 tracking-tight leading-none">
                                        {summarySafe.total}
                                    </span>
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">Total WOs</span>
                                </div>
                            </div>
                        ) : (
                            <div className="flex flex-col items-center gap-2 text-slate-400">
                                <span className="text-[12px] font-bold uppercase tracking-widest">No work orders recorded</span>
                            </div>
                        )}
                    </div>
                </Widget>

                {/* Work Remaining by Worker */}
                <Widget 
                    title="Work Remaining" 
                    subtitle="Incomplete Work Orders (Amber) vs Estimated Hours (Indigo)"
                    data={workRemainingSafe} 
                    className="h-[400px]"
                >
                    <div className="h-full w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <ComposedChart data={workRemainingSafe} margin={{ top: 20, right: 30, left: 10, bottom: 20 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                                <XAxis 
                                    dataKey="name" 
                                    axisLine={false} 
                                    tickLine={false} 
                                    tick={{ fontSize: 12, fill: '#475569', fontWeight: 600 }} 
                                />
                                <YAxis 
                                    yAxisId="left" 
                                    orientation="left" 
                                    axisLine={false} 
                                    tickLine={false} 
                                    tick={{ fontSize: 11, fill: '#D97706' }} 
                                    allowDecimals={false}
                                />
                                <YAxis 
                                    yAxisId="right" 
                                    orientation="right" 
                                    axisLine={false} 
                                    tickLine={false} 
                                    tick={{ fontSize: 11, fill: '#6366F1' }} 
                                />
                                <Tooltip 
                                    formatter={(val: any, name: string) => [
                                        name === 'count' ? `${val} WOs` : `${Number(val).toFixed(1)} hrs`,
                                        name === 'count' ? 'Incomplete Work Orders' : 'Estimated Hours'
                                    ]}
                                    labelFormatter={(label) => `Technician: ${label}`}
                                    contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                                />
                                <Bar 
                                    yAxisId="left" 
                                    dataKey="count" 
                                    name="count"
                                    fill="#F59E0B" 
                                    radius={[6, 6, 0, 0]} 
                                    maxBarSize={60} 
                                />
                                <Line 
                                    yAxisId="right" 
                                    type="monotone" 
                                    dataKey="estimatedHours" 
                                    name="estimatedHours"
                                    stroke="#6366F1" 
                                    strokeWidth={3} 
                                    dot={{ r: 5, fill: '#6366F1', strokeWidth: 2, stroke: '#FFFFFF' }} 
                                />
                            </ComposedChart>
                        </ResponsiveContainer>
                    </div>
                </Widget>
            </div>

            {/* Bottom Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="bg-card rounded-2xl border border-border p-10 flex flex-col items-center justify-center text-center shadow-sm">
                    <span className="text-[56px] font-black text-slate-800 tracking-tighter leading-none">
                        {Number(totalsSafe.estimatedHours ?? 0).toFixed(1)}
                    </span>
                    <span className="text-[12px] font-bold text-slate-400 uppercase tracking-widest mt-3">Estimated Hours</span>
                </div>
                <div className="bg-card rounded-2xl border border-border p-10 flex flex-col items-center justify-center text-center shadow-sm">
                    <span className="text-[56px] font-black text-emerald-600 tracking-tighter leading-none">
                        {actualHoursFormatted}
                    </span>
                    <span className="text-[12px] font-bold text-slate-400 uppercase tracking-widest mt-3">Total Time Spent (hours)</span>
                </div>
            </div>
        </div>
    );
};
