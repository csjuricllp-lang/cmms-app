import { 
    Info,
    ChevronDown,
    Clock,
    AlertTriangle,
    CheckCircle2,
    Calendar,
    Wrench,
    Users
} from 'lucide-react';
import { 
    XAxis, 
    YAxis, 
    CartesianGrid, 
    Tooltip, 
    ResponsiveContainer, 
    ComposedChart,
    Bar,
    Line
} from 'recharts';
import type { AnalyticsData } from '../types';

export const WOAging = ({ data }: { data: AnalyticsData }) => {
    const woAgingData = data?.woAging || {
        count: 0,
        avgAge: 0,
        oldestWorkOrder: null,
        agingBuckets: [],
        assignedWorkers: [],
        assets: []
    };

    const count = Number(woAgingData?.count ?? 0);
    const avgAgeVal = Number(woAgingData?.avgAge ?? 0);
    const oldestWO = woAgingData?.oldestWorkOrder;
    const assignedWorkers = Array.isArray(woAgingData?.assignedWorkers) ? woAgingData.assignedWorkers : [];
    const assetsList = Array.isArray(woAgingData?.assets) ? woAgingData.assets : [];
    
    // Default fallback buckets if not yet loaded from backend
    const defaultBuckets = [
        { range: '0-7 Days', category: 'Fresh', count: 0, percentage: 0 },
        { range: '8-30 Days', category: 'Aging', count: 0, percentage: 0 },
        { range: '31-90 Days', category: 'Delayed', count: 0, percentage: 0 },
        { range: '90+ Days', category: 'Critical', count: 0, percentage: 0 }
    ];
    const agingBuckets = (Array.isArray(woAgingData?.agingBuckets) && woAgingData.agingBuckets.length > 0)
        ? woAgingData.agingBuckets 
        : defaultBuckets;

    const maxWorkerCount = Math.max(...assignedWorkers.map((w: any) => Number(w.count) || 0), 1);
    const maxWorkerAge = Math.max(...assignedWorkers.map((w: any) => Number(w.avgAge) || 0), 1);

    const bucketColorMap: Record<string, { border: string; bg: string; text: string; badge: string }> = {
        'Fresh': { border: 'border-emerald-200', bg: 'bg-emerald-50/50', text: 'text-emerald-700', badge: 'bg-emerald-100 text-emerald-800' },
        'Aging': { border: 'border-blue-200', bg: 'bg-blue-50/50', text: 'text-blue-700', badge: 'bg-blue-100 text-blue-800' },
        'Delayed': { border: 'border-amber-200', bg: 'bg-amber-50/50', text: 'text-amber-700', badge: 'bg-amber-100 text-amber-800' },
        'Critical': { border: 'border-rose-200', bg: 'bg-rose-50/50', text: 'text-rose-700', badge: 'bg-rose-100 text-rose-800' }
    };

    return (
        <div className="space-y-8 animate-in fade-in duration-700 font-inter pb-20">
            {/* Page Header */}
            <div className="text-center py-2">
                <h3 className="text-[13px] font-medium text-muted-foreground italic flex items-center justify-center gap-1.5">
                    <Clock className="w-4 h-4 text-primary" />
                    How are our incomplete work orders aging across the facility?
                </h3>
            </div>

            {/* Aging Distribution Brackets */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {agingBuckets.map((bucket: any, idx: number) => {
                    const style = bucketColorMap[bucket.category] || bucketColorMap['Aging'];
                    return (
                        <div 
                            key={idx} 
                            className={`rounded-2xl border p-4 flex flex-col justify-between transition-all hover:shadow-sm ${style.border} ${style.bg}`}
                        >
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] font-bold text-slate-600 tracking-tight">{bucket.range}</span>
                                <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${style.badge}`}>
                                    {bucket.category}
                                </span>
                            </div>
                            <div className="mt-3 flex items-baseline justify-between">
                                <span className={`text-[28px] font-black tracking-tight ${style.text}`}>
                                    {bucket.count ?? 0}
                                </span>
                                <span className="text-[12px] font-bold text-slate-500">
                                    {Number(bucket.percentage ?? 0).toFixed(1)}%
                                </span>
                            </div>
                            {/* Visual mini bar */}
                            <div className="w-full bg-slate-200/60 rounded-full h-1.5 mt-2 overflow-hidden">
                                <div 
                                    className={`h-full rounded-full transition-all duration-700 ${
                                        bucket.category === 'Fresh' ? 'bg-emerald-500' :
                                        bucket.category === 'Aging' ? 'bg-blue-500' :
                                        bucket.category === 'Delayed' ? 'bg-amber-500' : 'bg-rose-500'
                                    }`}
                                    style={{ width: `${Math.min(100, Math.max(0, Number(bucket.percentage) || 0))}%` }}
                                />
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Top Grid: Count & Assigned Worker */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Incomplete Work Orders Summary */}
                <div className="bg-card rounded-[24px] border border-border shadow-sm overflow-hidden flex flex-col min-h-[400px]">
                    <div className="px-8 py-5 border-b border-border flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <h4 className="text-[15px] font-black text-slate-800 uppercase italic tracking-tight">Incomplete Work Orders</h4>
                            <Info className="w-4 h-4 text-slate-300" />
                        </div>
                        <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">
                            Live Backlog
                        </span>
                    </div>

                    <div className="flex-1 flex flex-col justify-center p-8 md:p-12">
                        <div className="flex items-center justify-around text-center gap-4">
                            <div className="flex flex-col gap-2">
                                <span className="text-[56px] md:text-[64px] font-black text-slate-800 leading-none">
                                    {count}
                                </span>
                                <span className="text-[12px] font-bold text-slate-400 uppercase tracking-widest">Incomplete Count</span>
                            </div>
                            <div className="w-px h-20 bg-slate-100 hidden sm:block" />
                            <div className="flex flex-col gap-2">
                                <span className="text-[56px] md:text-[64px] font-black text-slate-800 leading-none">
                                    {avgAgeVal.toFixed(1)}
                                    <span className="text-[24px] font-bold text-slate-400 ml-1">d</span>
                                </span>
                                <span className="text-[12px] font-bold text-slate-400 uppercase tracking-widest">Average Age</span>
                            </div>
                        </div>

                        {/* Oldest Work Order Callout */}
                        {oldestWO ? (
                            <div className="mt-8 rounded-xl bg-slate-50 border border-slate-100 p-4 flex items-center justify-between gap-4">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                                        <AlertTriangle className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Oldest Open Work Order</div>
                                        <div className="text-[13px] font-bold text-slate-700 truncate">
                                            #{oldestWO.workOrderNo} — {oldestWO.title || 'Untitled'}
                                        </div>
                                    </div>
                                </div>
                                <div className="text-right shrink-0">
                                    <div className="text-[16px] font-black text-amber-600">{oldestWO.ageDays}d</div>
                                    <div className="text-[10px] font-bold text-slate-400 uppercase">Age</div>
                                </div>
                            </div>
                        ) : count === 0 ? (
                            <div className="mt-8 rounded-xl bg-emerald-50 border border-emerald-100 p-4 flex items-center gap-3 text-emerald-800">
                                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                                <span className="text-[12px] font-semibold">Zero open work orders! All backlog has been resolved.</span>
                            </div>
                        ) : null}
                    </div>
                </div>

                {/* Assigned Worker Table */}
                <div className="bg-card rounded-[24px] border border-border shadow-sm overflow-hidden flex flex-col min-h-[400px]">
                    <div className="px-8 py-5 border-b border-border flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <h4 className="text-[15px] font-black text-slate-800 uppercase italic tracking-tight">Assigned Worker</h4>
                            <Users className="w-4 h-4 text-slate-400" />
                        </div>
                        <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">
                            {assignedWorkers.length} {assignedWorkers.length === 1 ? 'Worker' : 'Workers'}
                        </span>
                    </div>
                    <div className="flex-1 overflow-x-auto">
                        <table className="w-full">
                            <thead className="text-white/90 bg-primary">
                                <tr className="border-b border-primary/20">
                                    <th className="px-8 py-3.5 text-left text-[10px] font-black text-white/90 uppercase tracking-widest italic">Assigned To</th>
                                    <th className="px-8 py-3.5 text-left text-[10px] font-black text-white/90 uppercase tracking-widest italic">Incomplete WOs</th>
                                    <th className="px-8 py-3.5 text-left text-[10px] font-black text-white/90 uppercase tracking-widest italic">Average Age</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {assignedWorkers.length > 0 ? (
                                    assignedWorkers.map((worker: any, i: number) => {
                                        const wCount = Number(worker.count ?? 0);
                                        const wAvgAge = Number(worker.avgAge ?? 0);

                                        // Accurately map width: 0 when count is 0, minimum 8% when > 0
                                        const countWidth = wCount > 0 
                                            ? Math.max(8, Math.min(100, Math.round((wCount / maxWorkerCount) * 100))) 
                                            : 0;
                                        const ageWidth = wAvgAge > 0 
                                            ? Math.max(8, Math.min(100, Math.round((wAvgAge / maxWorkerAge) * 100))) 
                                            : 0;

                                        return (
                                            <tr key={i} className="group hover:bg-slate-50/50 transition-colors">
                                                <td className="px-8 py-5 text-[13px] font-bold text-slate-700">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-6 h-6 rounded-full bg-slate-100 flex items-center justify-center text-[10px] font-black text-slate-500">
                                                            {i + 1}
                                                        </div>
                                                        <span className="truncate max-w-[160px]">{worker.name || 'Unassigned'}</span>
                                                    </div>
                                                </td>
                                                <td className="px-8 py-5">
                                                    <div className="flex items-center gap-4">
                                                        <div className="flex-1 h-2.5 bg-blue-100/70 rounded-full overflow-hidden min-w-[80px]">
                                                            <div 
                                                                className="h-full bg-blue-500 rounded-full transition-all duration-700" 
                                                                style={{ width: `${countWidth}%` }} 
                                                            />
                                                        </div>
                                                        <span className="text-[13px] font-black text-slate-800 w-6 text-right">{wCount}</span>
                                                    </div>
                                                </td>
                                                <td className="px-8 py-5">
                                                    <div className="flex items-center gap-4">
                                                        <div className="flex-1 h-2.5 bg-amber-100/70 rounded-full overflow-hidden min-w-[80px]">
                                                            <div 
                                                                className="h-full bg-amber-500 rounded-full transition-all duration-700" 
                                                                style={{ width: `${ageWidth}%` }} 
                                                            />
                                                        </div>
                                                        <span className="text-[13px] font-black text-slate-800 w-12 text-right">{wAvgAge.toFixed(1)}d</span>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                ) : (
                                    <tr>
                                        <td colSpan={3} className="py-20 text-center">
                                            <div className="flex flex-col items-center gap-3 text-slate-300">
                                                <Info className="w-8 h-8 opacity-25" />
                                                <span className="text-[12px] font-bold uppercase tracking-widest text-slate-400">
                                                    No assigned workers with open work orders
                                                </span>
                                            </div>
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* Bottom Chart: Assets */}
            <div className="bg-card rounded-[24px] border border-border shadow-sm overflow-hidden min-h-[500px] flex flex-col">
                <div className="px-8 py-5 border-b border-border flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <h4 className="text-[15px] font-black text-slate-800 uppercase italic tracking-tight">Aging by Equipment Asset</h4>
                        <Wrench className="w-4 h-4 text-slate-400" />
                    </div>
                    <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">
                        {assetsList.length} {assetsList.length === 1 ? 'Asset' : 'Assets'}
                    </span>
                </div>
                <div className="flex-1 p-8 md:p-12 pt-6">
                    {assetsList.length > 0 ? (
                        <div className="h-[380px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <ComposedChart data={assetsList} margin={{ top: 20, right: 30, left: 10, bottom: 20 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                                    <XAxis 
                                        dataKey="name" 
                                        axisLine={false} 
                                        tickLine={false} 
                                        tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }}
                                        tickFormatter={(name: string) => name && name.length > 25 ? `${name.substring(0, 22)}...` : (name || '')}
                                    />
                                    <YAxis 
                                        yAxisId="left"
                                        axisLine={false} 
                                        tickLine={false} 
                                        tick={{ fill: '#3B82F6', fontSize: 11, fontWeight: 600 }}
                                        allowDecimals={false}
                                    />
                                    <YAxis 
                                        yAxisId="right"
                                        orientation="right"
                                        axisLine={false} 
                                        tickLine={false} 
                                        tick={{ fill: '#F59E0B', fontSize: 11, fontWeight: 600 }}
                                        unit="d"
                                    />
                                    <Tooltip 
                                        formatter={(val: any, name: string) => [
                                            name === 'Incomplete Work Orders' ? `${val ?? 0} WOs` : `${Number(val || 0).toFixed(1)} days`,
                                            name
                                        ]}
                                        labelFormatter={(label) => `Equipment: ${label}`}
                                        contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                                    />
                                    <Bar 
                                        yAxisId="left"
                                        dataKey="count" 
                                        fill="#3B82F6" 
                                        maxBarSize={50}
                                        radius={[6, 6, 0, 0]}
                                        name="Incomplete Work Orders"
                                    />
                                    <Line 
                                        yAxisId="right"
                                        type="linear" 
                                        dataKey="avgAge" 
                                        stroke="#F59E0B" 
                                        strokeWidth={3}
                                        dot={{ fill: '#F59E0B', strokeWidth: 2, r: 5, stroke: '#FFFFFF' }}
                                        name="Average Age"
                                    />
                                </ComposedChart>
                            </ResponsiveContainer>
                        </div>
                    ) : (
                        <div className="h-[380px] flex flex-col items-center justify-center text-center gap-3 text-slate-300">
                            <Info className="w-10 h-10 opacity-25 text-slate-400" />
                            <span className="text-[12px] font-bold uppercase tracking-widest text-slate-400">
                                No active equipment work orders in this period
                            </span>
                        </div>
                    )}
                    <div className="flex justify-center gap-8 mt-6">
                        <div className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded-full bg-blue-500" />
                            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-widest">Incomplete Work Orders</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded-full bg-amber-500" />
                            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-widest">Average Age (Days)</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
