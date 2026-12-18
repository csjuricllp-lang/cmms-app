import { useState } from 'react';
import { X, ArrowLeft, MoreHorizontal, Trash2, ExternalLink, Plus, BarChart3 } from 'lucide-react';
import { useQueryClient, useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { api } from '../lib/api';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip as ChartTooltip, CartesianGrid } from 'recharts';
import { EditMeterModal } from './EditMeterModal';
import { CreateMeterTriggerModal } from './CreateMeterTriggerModal';
import { Badge, Card, DetailRow, Empty, NotSet, StatTile, Tabs } from './DetailPage';
import { TONES, th, td, outlineButton, primaryButton } from '../lib/detailPage';
import { cn } from '../lib/utils';

interface MeterInspectorProps {
    meter: any;
    onClose: () => void;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const formatDate = (value: any, pattern = 'MMM d, yyyy') => {
    if (!value) return '';
    const d = new Date(value);
    return isNaN(d.getTime()) ? '' : format(d, pattern);
};

const formatNumber = (value: any) => {
    const n = Number(value);
    return isNaN(n) ? String(value ?? '') : n.toLocaleString(undefined, { maximumFractionDigits: 2 });
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const errorMessage = (err: unknown, fallback: string) =>
    (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

/** Turns a PM schedule's meter trigger into plain words, e.g. "Every 500 Hours" or "Falls below 10 Litres (once)". */
const describeTrigger = (pm: any, unit: string) => {
    const type = String(pm.meterTriggerType || 'INTERVAL').toUpperCase();
    const value = `${formatNumber(pm.meterInterval ?? 0)} ${unit}`;
    const once = type.includes('ONE_TIME') || type.includes('ONETIME') || type === 'THRESHOLD';
    let text: string;
    if (type.startsWith('FALLS_BELOW')) text = `Falls below ${value}`;
    else if (type.startsWith('EXCEEDS')) text = `Goes above ${value}`;
    else if (type.startsWith('REACHES') || type === 'THRESHOLD') text = `Reaches ${value}`;
    else text = `Every ${value}`;
    return once ? `${text} (once)` : text;
};

export const MeterInspector = ({ meter, onClose }: MeterInspectorProps) => {
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const [now] = useState(() => Date.now());
    const [activeTab, setActiveTab] = useState<'details' | 'history'>('details');
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isCreateTriggerOpen, setIsCreateTriggerOpen] = useState(false);
    const [isArchiving, setIsArchiving] = useState(false);
    const [isHeaderMenuOpen, setIsHeaderMenuOpen] = useState(false);
    const [selectedReadingIds, setSelectedReadingIds] = useState<string[]>([]);

    // Add reading dialog
    const [isAddingReading, setIsAddingReading] = useState(false);
    const [newReadingValue, setNewReadingValue] = useState<number | ''>('');
    const [readingMode, setReadingMode] = useState<'TOTAL' | 'ADDED'>('TOTAL');
    const [readingNote, setReadingNote] = useState('');
    // Gauges (pressure, level, temperature) can go down; counters shouldn't, so a lower value needs a tick
    const [confirmLower, setConfirmLower] = useState(false);

    const { data: fullMeter, isLoading } = useQuery({
        queryKey: ['meters', meter.id],
        queryFn: async () => (await api.get(`/meters/${meter.id}`)).data,
        enabled: !isArchiving,
    });

    // Meter triggers are PM schedules linked to this meter
    const { data: schedules } = useQuery<any>({
        queryKey: ['pm-schedules'],
        queryFn: async () => (await api.get('/preventive-maintenance')).data,
    });

    const m = fullMeter || meter;
    const unit: string = m.unit || 'units';
    const readings: any[] = m.readings || [];
    const lastReading = readings[0];
    const previousReading = readings[1];
    const scheduleList: any[] = Array.isArray(schedules) ? schedules : (schedules?.items || schedules?.data || []);
    const triggers = scheduleList.filter((s: any) => s.meterId === meter.id && !s.deletedAt);
    const isArchived = Boolean(m.deletedAt);

    // Readings are expected every `frequency` days, counted from the last reading
    // (or from when the meter was created if it has never been read).
    const frequencyDays = Number(m.frequency) || 0;
    const readFrom = lastReading?.createdAt || m.createdAt;
    const nextDue = frequencyDays > 0 && readFrom ? new Date(readFrom).getTime() + frequencyDays * DAY_MS : null;
    const daysOverdue = nextDue && nextDue < now ? Math.floor((now - nextDue) / DAY_MS) : 0;
    const isOverdue = Boolean(nextDue && nextDue < now);
    const overLimit = m.threshold != null && lastReading && Number(m.currentValue ?? 0) > Number(m.threshold);

    const location = m.location || m.asset?.location;
    const locationId = m.locationId || m.location?.id || m.asset?.locationId || m.asset?.location?.id;
    const assigneeName: string | undefined = m.assignedTo?.user?.name;

    const refreshMeter = () => {
        queryClient.invalidateQueries({ queryKey: ['meters'] });
        queryClient.invalidateQueries({ queryKey: ['meters', meter.id] });
    };

    const goTo = (path: string) => {
        onClose();
        navigate(path);
    };

    const deleteMutation = useMutation({
        mutationFn: async () => api.delete(`/meters/${meter.id}`),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['meters'] });
            toast.success(isArchived ? 'Meter deleted' : 'Meter archived');
            onClose();
        },
        onError: () => {
            setIsArchiving(false);
            toast.error(isArchived ? 'Failed to delete meter' : 'Failed to archive meter');
        },
    });

    const handleDelete = () => {
        const confirmMsg = isArchived
            ? 'Permanently delete this meter? This cannot be undone.'
            : 'Archive this meter? Its reading history is kept, but it is hidden from lists and its triggers stop.';
        if (window.confirm(confirmMsg)) {
            setIsArchiving(true);
            deleteMutation.mutate();
        }
    };

    const addReadingMutation = useMutation({
        mutationFn: async (payload: { value: number; notes?: string; allowDecrease?: boolean }) => api.post(`/meters/${meter.id}/readings`, payload),
        onSuccess: (response: any) => {
            refreshMeter();
            queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
            toast.success('Reading saved');
            const fired = response?.data?.triggeredPMs || [];
            if (fired.length > 0) {
                toast.success(`Job card being created for: ${fired.map((pm: any) => pm.name).join(', ')}`, { duration: 6000 });
            }
            setIsAddingReading(false);
            setNewReadingValue('');
            setReadingNote('');
            setConfirmLower(false);
        },
        onError: (err) => toast.error(errorMessage(err, 'Failed to save reading')),
    });

    const deleteReadingMutation = useMutation({
        mutationFn: async (readingId: string) => api.delete(`/meters/${meter.id}/readings/${readingId}`),
        onSuccess: (_res, readingId) => {
            refreshMeter();
            setSelectedReadingIds(prev => prev.filter(id => id !== readingId));
            toast.success('Reading deleted');
        },
        onError: (err) => toast.error(errorMessage(err, 'Failed to delete reading')),
    });

    const bulkDeleteReadingsMutation = useMutation({
        mutationFn: async (ids: string[]) => api.post(`/meters/${meter.id}/readings/bulk-delete`, { ids }),
        onSuccess: () => {
            refreshMeter();
            setSelectedReadingIds([]);
            toast.success('Readings deleted');
        },
        onError: (err) => toast.error(errorMessage(err, 'Failed to delete readings')),
    });

    const deleteTriggerMutation = useMutation({
        mutationFn: async (triggerId: string) => api.delete(`/preventive-maintenance/${triggerId}`),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
            toast.success('Trigger deleted');
        },
        onError: (err) => toast.error(errorMessage(err, 'Failed to delete trigger')),
    });

    const currentValue = Number(m.currentValue ?? 0);
    const enteredValue = newReadingValue === '' ? null : Number(newReadingValue);
    const newTotal = enteredValue === null ? null : readingMode === 'ADDED' ? currentValue + enteredValue : enteredValue;
    const readingTooLow = Boolean(lastReading) && newTotal !== null && newTotal < currentValue;

    const handleLogReading = () => {
        if (newTotal === null) {
            toast.error('Enter a reading value');
            return;
        }
        addReadingMutation.mutate({ value: newTotal, notes: readingNote.trim() || undefined, allowDecrease: readingTooLow && confirmLower });
    };

    const chartData = [...readings]
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
        .map((r) => ({ label: formatDate(r.createdAt, 'MMM d'), value: Number(r.value), at: r.createdAt }));
    const hasNotes = readings.some((r) => r.notes);
    const allSelected = readings.length > 0 && selectedReadingIds.length === readings.length;

    const recordedBy = (r: any) => {
        const name = r.user?.name;
        return name && !(name === 'System User' && !r.user?.email) ? name : null;
    };

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 z-[1000] flex items-center justify-center p-4 md:p-8"
        >
            <motion.div
                initial={{ opacity: 0, scale: 0.99 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.99 }}
                className="w-full max-w-[1280px] h-[90vh] bg-background rounded-xl shadow-xl border border-border overflow-hidden flex flex-col"
            >
                {/* Header */}
                <div className="bg-card px-6 pt-4 border-b border-border shrink-0">
                    <div className="flex items-start justify-between gap-4 flex-wrap">
                        <div className="flex items-start gap-3 min-w-0">
                            <button onClick={onClose} className="mt-0.5 p-1.5 -ml-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted" title="Back">
                                <ArrowLeft className="w-4 h-4" />
                            </button>
                            <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <h2 className="text-[20px] font-semibold text-foreground">{m.name}</h2>
                                    {isArchived && <Badge className={TONES.plain}>Archived</Badge>}
                                    {!isArchived && isOverdue && <Badge className={TONES.warn}>Reading overdue</Badge>}
                                    {!isArchived && overLimit && <Badge className={TONES.bad}>Above limit</Badge>}
                                </div>
                                <p className="text-[13px] text-muted-foreground mt-0.5">
                                    {[m.asset?.name, location?.name].filter(Boolean).join(' · ') || 'Not linked to an asset'}
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2">
                            <button onClick={() => setIsEditModalOpen(true)} className={outlineButton}>
                                Edit
                            </button>
                            <button
                                onClick={handleDelete}
                                disabled={deleteMutation.isPending}
                                className="px-4 py-1.5 bg-rose-600 text-white rounded-md text-[13px] font-medium hover:bg-rose-700 disabled:opacity-50"
                            >
                                {deleteMutation.isPending
                                    ? (isArchived ? 'Deleting...' : 'Archiving...')
                                    : (isArchived ? 'Delete permanently' : 'Archive')}
                            </button>
                            {!isArchived && (
                                <button onClick={() => setIsAddingReading(true)} className={primaryButton}>
                                    Add reading
                                </button>
                            )}
                            <div className="relative">
                                <button
                                    onClick={() => setIsHeaderMenuOpen(prev => !prev)}
                                    className="p-1.5 rounded-md border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/50"
                                    title="More"
                                >
                                    <MoreHorizontal className="w-4 h-4" />
                                </button>
                                {isHeaderMenuOpen && (
                                    <>
                                        <div className="fixed inset-0 z-30" onClick={() => setIsHeaderMenuOpen(false)} />
                                        <div className="absolute right-0 top-full mt-1 w-52 bg-card border border-border shadow-lg rounded-lg z-40 py-1 text-[13px]">
                                            {!isArchived && (
                                                <button
                                                    onClick={() => { setIsHeaderMenuOpen(false); setIsCreateTriggerOpen(true); }}
                                                    className="w-full px-3 py-2 text-left hover:bg-muted/50 text-foreground"
                                                >
                                                    Add job card trigger
                                                </button>
                                            )}
                                            {m.asset && (
                                                <button
                                                    onClick={() => { setIsHeaderMenuOpen(false); goTo(`/assets/${m.assetId || m.asset.id}`); }}
                                                    className="w-full px-3 py-2 text-left hover:bg-muted/50 text-foreground"
                                                >
                                                    Open asset
                                                </button>
                                            )}
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="mt-4">
                        <Tabs
                            tabs={[
                                { id: 'details', label: 'Details' },
                                { id: 'history', label: `Reading history (${readings.length})` },
                            ]}
                            active={activeTab}
                            onChange={setActiveTab}
                        />
                    </div>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
                    {activeTab === 'details' ? (
                        <div className="space-y-5">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <StatTile
                                    label="Current reading"
                                    value={lastReading ? `${formatNumber(m.currentValue)} ${unit}` : '—'}
                                    note={lastReading ? `Read ${formatDate(lastReading.createdAt)}` : 'No readings yet'}
                                />
                                <StatTile
                                    label="Next reading due"
                                    value={nextDue ? formatDate(nextDue, 'MMM d') : '—'}
                                    note={nextDue
                                        ? (isOverdue ? (daysOverdue > 0 ? `${plural(daysOverdue, 'day')} overdue` : 'Due today') : `Every ${plural(frequencyDays, 'day')}`)
                                        : 'No reading frequency set'}
                                    alert={isOverdue}
                                />
                                <StatTile
                                    label="Change since previous reading"
                                    value={previousReading ? `+${formatNumber(Number(lastReading.value) - Number(previousReading.value))} ${unit}` : '—'}
                                    note={previousReading ? `From ${formatNumber(previousReading.value)} ${unit} on ${formatDate(previousReading.createdAt)}` : 'Needs two readings'}
                                />
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5 items-start">
                                <div className="space-y-5 min-w-0">
                                    <Card
                                        title="Job card triggers"
                                        count={triggers.length}
                                        action={!isArchived && (
                                            <button onClick={() => setIsCreateTriggerOpen(true)} className={cn(primaryButton, 'flex items-center gap-1.5')}>
                                                <Plus className="w-3.5 h-3.5" />
                                                Add trigger
                                            </button>
                                        )}
                                    >
                                        {triggers.length === 0 ? (
                                            <Empty>
                                                No triggers yet. Add one to create a job card automatically when this meter reaches a value.
                                            </Empty>
                                        ) : (
                                            <div className="overflow-x-auto">
                                                <table className="w-full">
                                                    <thead>
                                                        <tr className="border-b border-border">
                                                            <th className={th}>Trigger</th>
                                                            <th className={th}>When</th>
                                                            <th className={th}>Next at</th>
                                                            <th className={th}>Last job card</th>
                                                            <th className={th}>Status</th>
                                                            <th className="w-10" />
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-border">
                                                        {triggers.map((pm: any) => {
                                                            const active = pm.isActive !== false && (pm.status || 'ACTIVE') === 'ACTIVE';
                                                            return (
                                                                <tr key={pm.id} className="hover:bg-muted/30">
                                                                    <td className={td}>
                                                                        <button onClick={() => goTo(`/pm/${pm.id}`)} className="font-medium text-foreground hover:text-primary text-left">
                                                                            {pm.name}
                                                                        </button>
                                                                    </td>
                                                                    <td className={cn(td, 'text-muted-foreground whitespace-nowrap')}>{describeTrigger(pm, unit)}</td>
                                                                    <td className={cn(td, 'whitespace-nowrap')}>
                                                                        {pm.nextMeterReading != null ? `${formatNumber(pm.nextMeterReading)} ${unit}` : <NotSet>—</NotSet>}
                                                                    </td>
                                                                    <td className={cn(td, 'whitespace-nowrap')}>
                                                                        {pm.lastGenerated ? formatDate(pm.lastGenerated) : <NotSet>Never</NotSet>}
                                                                    </td>
                                                                    <td className={td}>
                                                                        <Badge className={active ? TONES.good : TONES.plain}>{active ? 'Active' : 'Stopped'}</Badge>
                                                                    </td>
                                                                    <td className="px-3 text-right">
                                                                        <button
                                                                            onClick={() => {
                                                                                if (window.confirm(`Delete the trigger "${pm.name}"? This deletes its PM schedule too.`)) {
                                                                                    deleteTriggerMutation.mutate(pm.id);
                                                                                }
                                                                            }}
                                                                            className="p-1.5 rounded-md text-muted-foreground hover:text-rose-600 hover:bg-rose-50"
                                                                            title="Delete trigger"
                                                                        >
                                                                            <Trash2 className="w-3.5 h-3.5" />
                                                                        </button>
                                                                    </td>
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </Card>

                                    <Card
                                        title="Recent readings"
                                        action={readings.length > 5 && (
                                            <button onClick={() => setActiveTab('history')} className="text-[12px] font-medium text-primary hover:underline">
                                                View all
                                            </button>
                                        )}
                                    >
                                        {readings.length === 0 ? (
                                            <Empty>{isLoading ? 'Loading readings...' : 'No readings yet. Use “Add reading” to log the first one.'}</Empty>
                                        ) : (
                                            <ul className="divide-y divide-border">
                                                {readings.slice(0, 5).map((r) => (
                                                    <li key={r.id} className="px-5 py-2.5 flex items-center justify-between gap-4 text-[13px]">
                                                        <span className="font-medium text-foreground">{formatNumber(r.value)} {unit}</span>
                                                        <span className="text-muted-foreground text-right">
                                                            {formatDate(r.createdAt, 'MMM d, yyyy h:mm a')}
                                                            {recordedBy(r) && <> · {recordedBy(r)}</>}
                                                        </span>
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </Card>
                                </div>

                                <div className="space-y-5">
                                    <Card title="Details">
                                        <dl className="px-5 py-1 divide-y divide-border">
                                            <DetailRow label="Unit">{unit}</DetailRow>
                                            <DetailRow label="Read every">{frequencyDays > 0 ? plural(frequencyDays, 'day') : <NotSet />}</DetailRow>
                                            {m.threshold != null && <DetailRow label="Alert limit">{formatNumber(m.threshold)} {unit}</DetailRow>}
                                            <DetailRow label="Category">{m.category?.name || <NotSet />}</DetailRow>
                                            <DetailRow label="Created">{formatDate(m.createdAt)}</DetailRow>
                                        </dl>
                                    </Card>

                                    <Card title="Linked to">
                                        <dl className="px-5 py-1 divide-y divide-border">
                                            <DetailRow label="Asset">
                                                {m.asset ? (
                                                    <button onClick={() => goTo(`/assets/${m.assetId || m.asset.id}`)} className="inline-flex items-center gap-1 text-primary hover:underline text-right">
                                                        {m.asset.name}
                                                        <ExternalLink className="w-3 h-3 shrink-0" />
                                                    </button>
                                                ) : <NotSet />}
                                            </DetailRow>
                                            <DetailRow label="Location">
                                                {location && locationId ? (
                                                    <button onClick={() => goTo(`/locations/${locationId}`)} className="inline-flex items-center gap-1 text-primary hover:underline text-right">
                                                        {location.name}
                                                        <ExternalLink className="w-3 h-3 shrink-0" />
                                                    </button>
                                                ) : <NotSet />}
                                            </DetailRow>
                                            <DetailRow label="Assigned to">
                                                {assigneeName ? (
                                                    <span className="inline-flex items-center gap-2">
                                                        <span className="w-6 h-6 rounded-full bg-muted text-foreground flex items-center justify-center text-[11px] font-semibold">
                                                            {assigneeName[0]}
                                                        </span>
                                                        {assigneeName}
                                                    </span>
                                                ) : <NotSet>Unassigned</NotSet>}
                                            </DetailRow>
                                        </dl>
                                    </Card>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-5">
                            <Card title={`Readings over time (${unit})`}>
                                {chartData.length > 1 ? (
                                    <div className="h-[280px] w-full px-3 py-4">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border, #E2E8F0)" />
                                                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} minTickGap={24} />
                                                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} domain={['auto', 'auto']} width={56} />
                                                <ChartTooltip
                                                    cursor={{ stroke: '#E2E8F0', strokeWidth: 1 }}
                                                    content={({ active, payload }: any) =>
                                                        active && payload?.length ? (
                                                            <div className="bg-card border border-border shadow-md rounded-md px-3 py-2 text-[12px]">
                                                                <p className="text-muted-foreground">{formatDate(payload[0].payload.at, 'MMM d, yyyy h:mm a')}</p>
                                                                <p className="font-semibold text-foreground">{formatNumber(payload[0].payload.value)} {unit}</p>
                                                            </div>
                                                        ) : null
                                                    }
                                                />
                                                <Line type="linear" dataKey="value" stroke="#2563eb" strokeWidth={1.5} dot={{ r: 3, fill: '#2563eb', strokeWidth: 0 }} activeDot={{ r: 5 }} />
                                            </LineChart>
                                        </ResponsiveContainer>
                                    </div>
                                ) : (
                                    <div className="py-10 flex flex-col items-center text-center">
                                        <BarChart3 className="w-6 h-6 text-muted-foreground mb-2" />
                                        <p className="text-[13px] text-muted-foreground">The chart appears once there are at least two readings.</p>
                                    </div>
                                )}
                            </Card>

                            <Card
                                title="All readings"
                                count={readings.length}
                                action={selectedReadingIds.length > 0 && (
                                    <button
                                        onClick={() => {
                                            if (window.confirm(`Delete ${plural(selectedReadingIds.length, 'reading')}?`)) {
                                                bulkDeleteReadingsMutation.mutate(selectedReadingIds);
                                            }
                                        }}
                                        disabled={bulkDeleteReadingsMutation.isPending}
                                        className="h-7 px-2.5 flex items-center gap-1 rounded-md border border-rose-200 text-[12px] font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        Delete selected ({selectedReadingIds.length})
                                    </button>
                                )}
                            >
                                {isLoading ? (
                                    <Empty>Loading readings...</Empty>
                                ) : readings.length === 0 ? (
                                    <Empty>No readings yet. Use “Add reading” to log the first one.</Empty>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full">
                                            <thead>
                                                <tr className="border-b border-border">
                                                    <th className="pl-5 pr-2 py-2 w-8 text-left">
                                                        <input
                                                            type="checkbox"
                                                            checked={allSelected}
                                                            onChange={() => setSelectedReadingIds(allSelected ? [] : readings.map((r) => r.id))}
                                                            className="w-4 h-4 rounded border-border accent-primary cursor-pointer"
                                                            title="Select all"
                                                        />
                                                    </th>
                                                    <th className={th}>Reading</th>
                                                    <th className={th}>Date</th>
                                                    <th className={th}>Recorded by</th>
                                                    {hasNotes && <th className={th}>Note</th>}
                                                    <th className="w-10" />
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-border">
                                                {readings.map((r) => {
                                                    const isSelected = selectedReadingIds.includes(r.id);
                                                    return (
                                                        <tr key={r.id} className={cn('hover:bg-muted/30', isSelected && 'bg-primary/5')}>
                                                            <td className="pl-5 pr-2 py-2.5">
                                                                <input
                                                                    type="checkbox"
                                                                    checked={isSelected}
                                                                    onChange={() => setSelectedReadingIds(prev => prev.includes(r.id) ? prev.filter(id => id !== r.id) : [...prev, r.id])}
                                                                    className="w-4 h-4 rounded border-border accent-primary cursor-pointer"
                                                                />
                                                            </td>
                                                            <td className={cn(td, 'font-medium whitespace-nowrap')}>{formatNumber(r.value)} {unit}</td>
                                                            <td className={cn(td, 'whitespace-nowrap')}>{formatDate(r.createdAt, 'MMM d, yyyy h:mm a')}</td>
                                                            <td className={td}>{recordedBy(r) || <NotSet>Not recorded</NotSet>}</td>
                                                            {hasNotes && <td className={cn(td, 'text-muted-foreground')}>{r.notes || ''}</td>}
                                                            <td className="px-3 text-right">
                                                                <button
                                                                    onClick={() => {
                                                                        if (window.confirm(`Delete the reading of ${formatNumber(r.value)} ${unit}?`)) {
                                                                            deleteReadingMutation.mutate(r.id);
                                                                        }
                                                                    }}
                                                                    className="p-1.5 rounded-md text-muted-foreground hover:text-rose-600 hover:bg-rose-50"
                                                                    title="Delete reading"
                                                                >
                                                                    <Trash2 className="w-3.5 h-3.5" />
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </Card>
                        </div>
                    )}
                </div>
            </motion.div>

            <AnimatePresence>
                {isEditModalOpen && (
                    <EditMeterModal isOpen={isEditModalOpen} onClose={() => setIsEditModalOpen(false)} meter={m} />
                )}
            </AnimatePresence>

            <AnimatePresence>
                {isCreateTriggerOpen && (
                    <CreateMeterTriggerModal
                        isOpen={isCreateTriggerOpen}
                        onClose={() => {
                            setIsCreateTriggerOpen(false);
                            queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
                        }}
                        meter={m}
                    />
                )}
            </AnimatePresence>

            {/* Add reading dialog */}
            <AnimatePresence>
                {isAddingReading && (
                    <div className="fixed inset-0 bg-black/40 z-[2000] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0, scale: 0.98 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.98 }}
                            className="bg-card rounded-xl border border-border shadow-xl w-full max-w-[420px]"
                        >
                            <div className="px-5 py-4 border-b border-border flex items-start justify-between gap-3">
                                <div>
                                    <h4 className="text-[16px] font-semibold text-foreground">Add reading</h4>
                                    <p className="text-[13px] text-muted-foreground mt-0.5">
                                        Current: {lastReading ? `${formatNumber(currentValue)} ${unit}` : 'no readings yet'}
                                    </p>
                                </div>
                                <button onClick={() => setIsAddingReading(false)} className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted" title="Close">
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <div className="px-5 py-4 space-y-4">
                                <div className="flex items-center p-0.5 bg-muted rounded-md">
                                    {(['TOTAL', 'ADDED'] as const).map((mode) => (
                                        <button
                                            key={mode}
                                            onClick={() => setReadingMode(mode)}
                                            className={cn(
                                                'flex-1 py-1.5 text-[12px] font-medium rounded',
                                                readingMode === mode ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'
                                            )}
                                        >
                                            {mode === 'TOTAL' ? 'Meter shows' : 'Amount added'}
                                        </button>
                                    ))}
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-[12px] font-medium text-muted-foreground block">
                                        {readingMode === 'TOTAL' ? `Value on the meter (${unit})` : `Amount since last reading (${unit})`}
                                    </label>
                                    <input
                                        type="number"
                                        value={newReadingValue}
                                        onChange={(e) => setNewReadingValue(e.target.value === '' ? '' : Number(e.target.value))}
                                        onKeyDown={(e) => { if (e.key === 'Enter' && (!readingTooLow || confirmLower)) handleLogReading(); }}
                                        className="w-full h-9 px-3 bg-card border border-border rounded-md text-[13px] text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                                        placeholder="0"
                                        autoFocus
                                    />
                                    {readingMode === 'ADDED' && newTotal !== null && (
                                        <p className="text-[12px] text-muted-foreground">New total: {formatNumber(newTotal)} {unit}</p>
                                    )}
                                    {readingTooLow && (
                                        <label className="flex items-start gap-2 text-[12px] text-amber-700 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={confirmLower}
                                                onChange={(e) => setConfirmLower(e.target.checked)}
                                                className="mt-0.5 w-3.5 h-3.5 accent-amber-600"
                                            />
                                            <span>This is lower than the current {formatNumber(currentValue)} {unit}. Tick to confirm it's correct (for example a pressure or level gauge that has dropped).</span>
                                        </label>
                                    )}
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-[12px] font-medium text-muted-foreground block">Note (optional)</label>
                                    <input
                                        type="text"
                                        value={readingNote}
                                        onChange={(e) => setReadingNote(e.target.value)}
                                        className="w-full h-9 px-3 bg-card border border-border rounded-md text-[13px] text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                                        placeholder="e.g. read after shift change"
                                    />
                                </div>
                            </div>

                            <div className="px-5 py-3 border-t border-border flex items-center justify-end gap-2">
                                <button onClick={() => setIsAddingReading(false)} className={outlineButton}>
                                    Cancel
                                </button>
                                <button
                                    onClick={handleLogReading}
                                    disabled={addReadingMutation.isPending || newTotal === null || (readingTooLow && !confirmLower)}
                                    className={cn(primaryButton, 'disabled:opacity-50')}
                                >
                                    {addReadingMutation.isPending ? 'Saving...' : 'Save reading'}
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </motion.div>
    );
};
