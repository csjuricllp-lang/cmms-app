import { Info, CheckCircle2, AlertCircle, Clock } from 'lucide-react';
import { 
    ResponsiveContainer, 
    PieChart, 
    Pie, 
    Cell, 
    Tooltip, 
    AreaChart, 
    CartesianGrid, 
    XAxis, 
    YAxis, 
    Area, 
    Legend 
} from 'recharts';
import { Widget } from './Widget';
import type { AnalyticsData } from '../types';

const PRIORITY_COLORS: Record<string, string> = {
    CRITICAL: '#E11D48',
    HIGH: '#F43F5E',
    MEDIUM: '#F59E0B',
    LOW: '#10B981',
    NONE: '#94A3B8',
};

export const MaintenanceCompliance = ({ data }: { data: AnalyticsData }) => {
    const compliance = data?.complianceMetrics || {
        summary: { total: 0, compliant: 0, nonCompliant: 0, rate: "0.0" },
        byPriority: [],
        scheduleCompliance: 0,
        monthlyTrend: [],
        hoursToPlanning: { estimated: 0, actual: 0 }
    };

    const summarySafe = compliance.summary || { total: 0, compliant: 0, nonCompliant: 0, rate: "0.0" };
    const hoursToPlanningSafe = compliance.hoursToPlanning || { estimated: 0, actual: 0 };
    const byPrioritySafe = compliance.byPriority || [];
    const monthlyTrendSafe = compliance.monthlyTrend || [];

    const scheduleComplianceRate = typeof compliance.scheduleCompliance === 'number' 
        ? compliance.scheduleCompliance 
        : parseFloat(summarySafe.rate || "0");

    const rateNum = parseFloat(summarySafe.rate || "0");
    const rateColor = rateNum >= 80 ? '#10B981' : rateNum >= 50 ? '#F59E0B' : '#6366F1';

    return (
        <div className="space-y-10 pb-20 font-inter">
            {/* Header */}
            <div className="space-y-8">
                <h2 className="text-[42px] font-medium text-foreground tracking-tight">Maintenance Compliance</h2>
            </div>

            <div className="h-px bg-muted" />
            <p className="text-center text-[12px] font-medium text-muted-foreground italic">
                What does our compliance look like for completed work orders?
            </p>

            {/* Big Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {[
                    { label: 'Count', value: summarySafe.total ?? 0, highlight: 'default' },
                    { label: 'Compliant Count', value: summarySafe.compliant ?? 0, info: true, highlight: 'emerald' },
                    { label: 'Non-Compliant Count', value: summarySafe.nonCompliant ?? 0, highlight: 'rose' },
                ].map((stat, i) => (
                    <div 
                        key={i} 
                        className="bg-card rounded-3xl border border-border p-10 flex flex-col items-center justify-center text-center shadow-sm relative overflow-hidden group hover:shadow-md transition-all"
                    >
                        <div className="flex items-center gap-2 mb-2">
                            <span className="text-[12px] font-black text-slate-400 uppercase tracking-[0.2em]">{stat.label}</span>
                            {stat.info && <Info className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600" />}
                        </div>
                        <span className={`text-[64px] font-black tracking-tighter leading-none ${
                            stat.highlight === 'emerald' && stat.value > 0 ? 'text-emerald-600 dark:text-emerald-400' :
                            stat.highlight === 'rose' && stat.value > 0 ? 'text-rose-500 dark:text-rose-400' :
                            'text-slate-800 dark:text-slate-100'
                        }`}>
                            {stat.value}
                        </span>
                    </div>
                ))}
            </div>

            {/* Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 space-y-6">
                    {/* By Priority */}
                    <Widget title="By Priority" className="h-[400px]" data={byPrioritySafe}>
                        <div className="h-full flex items-center justify-center relative">
                            {byPrioritySafe.length > 0 ? (
                                <div className="h-full w-full relative">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <PieChart>
                                            <Pie 
                                                data={byPrioritySafe} 
                                                innerRadius={70} 
                                                outerRadius={110} 
                                                paddingAngle={4} 
                                                dataKey="value"
                                            >
                                                {byPrioritySafe.map((entry: any, index: number) => {
                                                    const key = String(entry.name || '').toUpperCase();
                                                    const fill = PRIORITY_COLORS[key] || '#6366F1';
                                                    return <Cell key={`cell-${index}`} fill={fill} />;
                                                })}
                                            </Pie>
                                            <Tooltip 
                                                formatter={(value: any, name: any) => [`${value} Work Orders`, `Priority: ${name}`]}
                                                contentStyle={{ 
                                                    backgroundColor: 'var(--card, #fff)', 
                                                    borderColor: 'var(--border, #E2E8F0)', 
                                                    borderRadius: '8px', 
                                                    fontSize: '12px' 
                                                }}
                                            />
                                            <Legend verticalAlign="bottom" height={36} iconType="circle" />
                                        </PieChart>
                                    </ResponsiveContainer>
                                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none pb-9">
                                        <span className="text-[26px] font-black text-slate-800 dark:text-slate-100 tracking-tight leading-none">
                                            {summarySafe.total}
                                        </span>
                                        <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mt-0.5">Total WOs</span>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex flex-col items-center gap-3 text-slate-300 dark:text-slate-600">
                                    <div className="w-12 h-12 rounded-full border-2 border-dashed border-border flex items-center justify-center">
                                        <Info className="w-6 h-6 text-slate-400 dark:text-slate-500" />
                                    </div>
                                    <span className="text-[12px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">No completed work orders</span>
                                </div>
                            )}
                        </div>
                    </Widget>

                    {/* Monthly Compliance */}
                    <Widget title="Monthly Compliance" className="h-[300px]" data={monthlyTrendSafe}>
                        <div className="h-[220px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={monthlyTrendSafe} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="colorRate" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#10B981" stopOpacity={0.25}/>
                                            <stop offset="95%" stopColor="#10B981" stopOpacity={0}/>
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" className="stroke-slate-100 dark:stroke-slate-800/60" />
                                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} domain={[0, 100]} />
                                    <Tooltip 
                                        formatter={(value: any) => [`${value}%`, 'Compliance Rate']}
                                        contentStyle={{ 
                                            backgroundColor: 'var(--card, #fff)', 
                                            borderColor: 'var(--border, #E2E8F0)', 
                                            borderRadius: '8px', 
                                            fontSize: '12px' 
                                        }}
                                    />
                                    <Area type="monotone" dataKey="rate" stroke="#10B981" strokeWidth={3} fillOpacity={1} fill="url(#colorRate)" />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </Widget>
                </div>

                <div className="lg:col-span-5 space-y-6">
                    {/* Compliance Rate */}
                    <Widget title="Compliance Rate" className="h-[250px]">
                        <div className="h-full flex items-center justify-center relative">
                            <div className="relative w-36 h-36 flex items-center justify-center rounded-full border-[12px] border-slate-100 dark:border-slate-800 shadow-inner">
                                <div className="text-center">
                                    <span className="text-[32px] font-black text-slate-800 dark:text-slate-100 tracking-tight leading-none">{summarySafe.rate ?? "0.0"}%</span>
                                    <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mt-1">Rate</p>
                                </div>
                                <svg className="absolute -inset-[12px] w-[168px] h-[168px] -rotate-90">
                                    <circle 
                                        cx="84" 
                                        cy="84" 
                                        r="72" 
                                        fill="none" 
                                        stroke={rateColor} 
                                        strokeWidth="12" 
                                        strokeDasharray={`${(parseFloat(summarySafe.rate || "0") / 100) * 452.39} 452.39`} 
                                        strokeLinecap="round" 
                                        className="transition-all duration-1000" 
                                    />
                                </svg>
                            </div>
                        </div>
                    </Widget>

                    {/* Schedule Compliance */}
                    <Widget title="Schedule Compliance" subtitle="Reflects work orders completed on or before due date" className="h-[250px]">
                        <div className="h-full flex flex-col items-center justify-center text-center">
                            <div className="relative w-44 h-24 overflow-hidden flex items-end justify-center">
                                <div className="w-44 h-44 rounded-full border-[14px] border-slate-100 dark:border-slate-800 absolute top-0" />
                                <div 
                                    className="w-44 h-44 rounded-full border-[14px] border-emerald-500 absolute top-0 origin-center transition-transform duration-1000" 
                                    style={{ 
                                        clipPath: 'polygon(50% 50%, 0 0, 100% 0)',
                                        transform: `rotate(${-90 + (Math.min(100, scheduleComplianceRate) / 100) * 180}deg)`
                                    }} 
                                />
                                <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-4 h-4 bg-slate-700 dark:bg-slate-300 rounded-full border-2 border-white dark:border-slate-900 shadow-sm" />
                            </div>
                            <span className="text-[28px] font-black text-slate-800 dark:text-slate-100 mt-3">{Math.round(scheduleComplianceRate)}%</span>
                            <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest italic">Schedule Compliance</span>
                        </div>
                    </Widget>

                    {/* Actual Hours vs Planned */}
                    <Widget title="Actual Hours vs Planned" className="h-[200px]">
                        <div className="h-full grid grid-cols-2">
                            <div className="flex flex-col items-center justify-center border-r border-slate-100 dark:border-slate-800 px-3">
                                <span className="text-[34px] font-black text-slate-800 dark:text-slate-100 tracking-tighter">
                                    {Number(hoursToPlanningSafe.estimated ?? 0).toFixed(1)}
                                </span>
                                <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest text-center mt-1">Estimated Hours</span>
                            </div>
                            <div className="flex flex-col items-center justify-center px-3">
                                <span className="text-[34px] font-black text-emerald-600 dark:text-emerald-400 tracking-tighter">
                                    {Number(hoursToPlanningSafe.actual ?? 0).toFixed(2)}
                                </span>
                                <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest text-center mt-1">Total Time Spent (hrs)</span>
                            </div>
                        </div>
                    </Widget>
                </div>
            </div>
        </div>
    );
};

