import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AlertCircle, ChevronLeft, ChevronRight, Download, FileText, QrCode, Search, Trash2, X } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { format } from 'date-fns';
import { AssetHierarchyTree } from '../components/AssetHierarchyTree';
import { AssetQRCodeModal } from '../components/AssetQRCodeModal';
import { CreateAssetModal } from '../components/CreateAssetModal';
import { CreateWorkOrderModal } from '../components/CreateWorkOrderModal';
import { PriorityBadge } from '../components/PriorityBadge';
import { StatusBadge, Badge, Card, Empty, LinkButton, AddButton, DetailRow, NotSet, StatTile, Tabs } from '../components/DetailPage';
import { upper, humanize, isOpenJob, th, td, outlineButton, primaryButton } from '../lib/detailPage';
import { useAsset, useMeters, useMeterReadings, useAddMeterReading, useParts } from '../hooks/useData';
import { useWorkOrders } from '../hooks/useWorkOrders';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useUserRole } from '../hooks/useUserRole';
import { getAssetSegmentMeta } from '../constants/assetSegments';
import { useCurrency } from '../lib/currency';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { MobileAssetDetail } from './MobileAssetDetail';

type TabId = 'overview' | 'job-cards' | 'parts' | 'files' | 'meters' | 'hierarchy';
type JobFilter = 'open' | 'finished' | 'all';

/** How many rows the overview shows before pointing to the full tab. */
const OVERVIEW_ROWS = 6;

const CRITICALITY_TONE: Record<string, string> = {
    CRITICAL: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
    HIGH: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
};

const formatDate = (value: any, pattern = 'MMM d, yyyy') => {
    if (!value) return '';
    const d = new Date(value);
    return isNaN(d.getTime()) ? '' : format(d, pattern);
};

const formatDuration = (minutes: number) => {
    if (!minutes) return '0 h';
    if (minutes < 60) return `${minutes} min`;
    const hours = minutes / 60;
    return hours < 48 ? `${hours.toFixed(1).replace(/\.0$/, '')} h` : `${Math.round(hours / 24)} days`;
};

const fileHref = (url?: string) => {
    if (!url) return '';
    if (/^(https?:|blob:|data:)/.test(url)) return url;
    const base = (api.defaults.baseURL || '').replace(/\/+$/, '');
    return `${base}${url.startsWith('/') ? url : `/${url}`}`;
};

const formatBytes = (bytes?: number) => {
    if (!bytes || bytes <= 0) return '';
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), sizes.length - 1);
    return `${parseFloat((bytes / Math.pow(1024, i)).toFixed(1))} ${sizes[i]}`;
};

export const AssetDetailPage = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const isMobile = useMediaQuery('(max-width: 767px)');
    const { canManageData } = useUserRole();
    const { formatCurrency } = useCurrency();
    const queryClient = useQueryClient();
    const [now] = useState(() => Date.now());

    const [activeTab, setActiveTab] = useState<TabId>('overview');
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isCreateJobOpen, setIsCreateJobOpen] = useState(false);
    const [isQrOpen, setIsQrOpen] = useState(false);
    const [isLinkPartOpen, setIsLinkPartOpen] = useState(false);
    const [partSearch, setPartSearch] = useState('');
    const [jobSearch, setJobSearch] = useState('');
    const [jobFilter, setJobFilter] = useState<JobFilter>('open');
    const [selectedMeterId, setSelectedMeterId] = useState<string | null>(null);
    const [newReading, setNewReading] = useState('');
    const [isDragging, setIsDragging] = useState(false);

    // One request for this asset (with its parent, sub-assets, parts, files, PM schedules and history).
    const { data: assetData, isLoading } = useAsset(id);
    const asset: any = assetData;
    const { workOrders = [] } = useWorkOrders({ assetId: id, limit: 500 });
    const { data: meters = [] } = useMeters({ assetId: id });
    const selectedMeter = meters.find(m => m.id === selectedMeterId) || meters[0];
    const { data: readings = [], isLoading: isReadingsLoading } = useMeterReadings(selectedMeter?.id);
    const addReading = useAddMeterReading();
    const { data: partsData } = useParts();

    const refresh = () => {
        queryClient.invalidateQueries({ queryKey: ['asset', id] });
        queryClient.invalidateQueries({ queryKey: ['assets'] });
    };
    const onError = (fallback: string) => (err: any) => toast.error(err?.response?.data?.message || fallback);

    const uploadFile = useMutation({
        mutationFn: async (file: File) => {
            const formData = new FormData();
            formData.append('file', file);
            return (await api.post(`/assets/${id}/attachments`, formData, { headers: { 'Content-Type': 'multipart/form-data' } })).data;
        },
        onSuccess: () => { refresh(); toast.success('File uploaded'); },
        onError: onError('Failed to upload file'),
    });
    const deleteFile = useMutation({
        mutationFn: async (fileId: string) => api.delete(`/assets/${id}/attachments/${fileId}`),
        onSuccess: () => { refresh(); toast.success('File removed'); },
        onError: onError('Failed to delete file'),
    });
    const linkPart = useMutation({
        mutationFn: async (partId: string) => api.post(`/parts/${partId}/assets`, { assetId: id }),
        onSuccess: () => { refresh(); toast.success('Part linked'); },
        onError: onError('Failed to link part'),
    });
    const unlinkPart = useMutation({
        mutationFn: async (linkId: string) => api.delete(`/parts/assets/${linkId}`),
        onSuccess: () => { refresh(); toast.success('Part unlinked'); },
        onError: onError('Failed to unlink part'),
    });
    const updatePartQty = useMutation({
        mutationFn: async ({ linkId, quantityNeeded }: { linkId: string; quantityNeeded: number }) =>
            api.patch(`/parts/assets/${linkId}`, { quantityNeeded }),
        onSuccess: refresh,
        onError: onError('Failed to update quantity'),
    });

    const isOverdue = (wo: any) => isOpenJob(wo.status) && Boolean(wo.dueDate) && new Date(wo.dueDate).getTime() < now;
    const openJobs = workOrders.filter(wo => isOpenJob(wo.status));
    const overdueJobs = openJobs.filter(isOverdue);
    const jobQuery = jobSearch.trim().toLowerCase();
    const shownJobs = workOrders.filter(wo => {
        if (jobFilter === 'open' && !isOpenJob(wo.status)) return false;
        if (jobFilter === 'finished' && isOpenJob(wo.status)) return false;
        return !jobQuery || wo.title?.toLowerCase().includes(jobQuery) || String(wo.woNumber || '').includes(jobQuery);
    });

    const allParts: any[] = Array.isArray(partsData) ? partsData : (partsData as any)?.items || [];
    const spareParts: any[] = asset?.spareParts || [];
    const linkableParts = allParts
        .filter(p => !spareParts.some(sp => (sp.partId || sp.part?.id) === p.id))
        .filter(p => !partSearch || `${p.name} ${p.partNumber || ''}`.toLowerCase().includes(partSearch.toLowerCase()));
    const lowStockParts = spareParts.filter(sp => Number(sp.part?.quantity || 0) <= Number(sp.part?.minQuantity || 0));

    const handleAddReading = () => {
        if (!selectedMeter || newReading === '') return;
        addReading.mutate({ meterId: selectedMeter.id, value: Number(newReading) }, {
            onSuccess: () => {
                queryClient.invalidateQueries({ queryKey: ['meter-readings', selectedMeter.id] });
                setNewReading('');
            },
        });
    };

    if (isMobile && id) return <MobileAssetDetail id={id} />;

    if (isLoading) {
        return (
            <div className="h-full flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
            </div>
        );
    }

    if (!asset) {
        return (
            <div className="h-full flex flex-col items-center justify-center gap-3">
                <AlertCircle className="w-10 h-10 text-muted-foreground/50" />
                <p className="text-[14px] text-muted-foreground">Asset not found</p>
                <button onClick={() => navigate('/assets')} className="text-[13px] font-medium text-primary hover:underline">Back to assets</button>
            </div>
        );
    }

    const segMeta = getAssetSegmentMeta(asset.category || asset.specifications?.segment || asset.specifications?.segmentClassification);
    const children: any[] = asset.children || [];
    const files: any[] = asset.attachments || [];
    const pmSchedules: any[] = asset.pmSchedules || [];
    const history: any[] = asset.statusHistory || [];
    const financials = asset.financials || {};
    const locationPath: string = asset.location?.hierarchyPath || asset.location?.name || '';
    const custodian = asset.custodian?.user;

    const tabs: { id: TabId; label: string }[] = [
        { id: 'overview', label: 'Overview' },
        { id: 'job-cards', label: `Job Cards (${workOrders.length})` },
        { id: 'parts', label: `Parts (${spareParts.length})` },
        { id: 'files', label: `Files (${files.length})` },
        { id: 'meters', label: `Meters (${meters.length})` },
        { id: 'hierarchy', label: 'Hierarchy' },
    ];

    const jobTable = (rows: any[]) => (
        <div className="overflow-x-auto">
            <table className="w-full border-collapse">
                <thead>
                    <tr className="border-b border-border">
                        <th className={th}>Job #</th>
                        <th className={th}>Title</th>
                        <th className={th}>Status</th>
                        <th className={th}>Priority</th>
                        <th className={th}>Assigned to</th>
                        <th className={cn(th, 'text-right')}>Due</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-border">
                    {rows.map(wo => (
                        <tr key={wo.id} onClick={() => navigate(`/work-orders?id=${wo.id}`)} className="hover:bg-muted/30 cursor-pointer">
                            <td className={cn(td, 'font-medium text-primary whitespace-nowrap')}>#{wo.woNumber || wo.id.slice(0, 8)}</td>
                            <td className={cn(td, 'text-foreground')}>{wo.title}</td>
                            <td className={td}><StatusBadge status={wo.status} /></td>
                            <td className={td}>{wo.priority ? <PriorityBadge priority={wo.priority} size="xs" /> : <NotSet>-</NotSet>}</td>
                            <td className={cn(td, 'text-muted-foreground')}>{wo.assignee && wo.assignee !== 'Unassigned' ? wo.assignee : '-'}</td>
                            <td className={cn(td, 'text-right whitespace-nowrap', isOverdue(wo) ? 'text-rose-600 font-medium' : 'text-muted-foreground')}>
                                {formatDate(wo.dueDate) || '-'}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );

    // Purchase and value rows: only what has been recorded.
    const valueRows: [string, React.ReactNode][] = ([
        ['Purchase price', asset.purchasePrice != null && asset.purchasePrice !== '' ? formatCurrency(asset.purchasePrice) : ''],
        ['Purchase date', formatDate(asset.purchaseDate)],
        ['In service since', formatDate(asset.placedInServiceDate)],
        ['Useful life', asset.purchasePrice && asset.usefulLifeYears ? `${asset.usefulLifeYears} years` : ''],
        ['Residual value', asset.residualValue != null && asset.residualValue !== '' ? formatCurrency(asset.residualValue) : ''],
        ['Current book value', asset.purchasePrice && asset.placedInServiceDate ? formatCurrency(financials.currentBookValue) : ''],
        ['Replacement cost', asset.replacementCost != null && asset.replacementCost !== '' ? formatCurrency(asset.replacementCost) : ''],
        ['Warranty until', asset.warrantyExpiry
            ? <span className={new Date(asset.warrantyExpiry).getTime() < now ? 'text-rose-600' : ''}>
                {formatDate(asset.warrantyExpiry)}{new Date(asset.warrantyExpiry).getTime() < now && ' (expired)'}
              </span>
            : ''],
    ] as [string, React.ReactNode][]).filter(([, v]) => v !== '' && v != null);

    return (
        <div className="h-full flex flex-col bg-card">
            {/* Header: name, state, where it is, and the actions for this asset */}
            <div className="border-b border-border px-6 pt-5">
                <div className="flex items-start justify-between gap-4 mb-4">
                    <div className="flex items-start gap-3 min-w-0">
                        <button
                            onClick={() => navigate('/assets')}
                            className="p-1.5 mt-0.5 hover:bg-muted rounded-md text-muted-foreground hover:text-foreground"
                            title="Back to assets"
                        >
                            <ChevronLeft className="w-5 h-5" />
                        </button>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h1 className="text-xl font-semibold text-foreground truncate">{asset.name}</h1>
                                <StatusBadge status={asset.status || 'OPERATIONAL'} />
                                {asset.criticality && (
                                    <Badge className={CRITICALITY_TONE[upper(asset.criticality)]}>{humanize(asset.criticality)} criticality</Badge>
                                )}
                                {segMeta && (
                                    <Badge className={segMeta.badgeColor}>{segMeta.code} · {segMeta.name}</Badge>
                                )}
                            </div>
                            <div className="flex items-center gap-1 text-[13px] text-muted-foreground mt-1 flex-wrap">
                                {asset.location ? (
                                    <button onClick={() => navigate(`/locations/${asset.location.id}`)} className="hover:text-primary">
                                        {locationPath.split(' > ').join(' › ')}
                                    </button>
                                ) : (
                                    <span>No location</span>
                                )}
                                {asset.parent && (
                                    <>
                                        <span className="mx-1">·</span>
                                        <span>Part of</span>
                                        <button onClick={() => navigate(`/assets/${asset.parent.id}`)} className="text-primary hover:underline">
                                            {asset.parent.name}
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <button onClick={() => setIsQrOpen(true)} className={cn(outlineButton, 'flex items-center gap-1.5')} title="Show and print the QR label">
                            <QrCode className="w-4 h-4" />
                            QR label
                        </button>
                        {canManageData && (
                            <button onClick={() => setIsEditModalOpen(true)} className={outlineButton}>Edit</button>
                        )}
                        <button onClick={() => setIsCreateJobOpen(true)} className={primaryButton}>Create Job Card</button>
                    </div>
                </div>
                <Tabs tabs={tabs} active={activeTab} onChange={setActiveTab} />
            </div>

            <div className="flex-1 overflow-auto p-6 bg-muted/20">
                {activeTab === 'overview' && (
                    <div className="space-y-5">
                        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                            <StatTile
                                label="Open job cards"
                                value={openJobs.length}
                                note={overdueJobs.length > 0 ? `${overdueJobs.length} overdue` : 'None overdue'}
                                alert={overdueJobs.length > 0}
                                onClick={() => { setJobFilter('open'); setActiveTab('job-cards'); }}
                            />
                            <StatTile
                                label="Total downtime"
                                value={formatDuration(Number(asset.totalDowntimeMinutes || 0))}
                                note={asset.downtimeStartedAt ? `Down since ${formatDate(asset.downtimeStartedAt, 'MMM d, h:mm a')}` : 'Running now'}
                                alert={Boolean(asset.downtimeStartedAt)}
                            />
                            <StatTile
                                label="PM schedules"
                                value={pmSchedules.length}
                                note={pmSchedules.length === 0 ? 'No preventive maintenance' : 'Preventive maintenance plans'}
                                onClick={() => document.getElementById('asset-pm')?.scrollIntoView({ behavior: 'smooth' })}
                            />
                            <StatTile
                                label="Spare parts"
                                value={spareParts.length}
                                note={lowStockParts.length > 0 ? `${lowStockParts.length} low on stock` : spareParts.length ? 'All in stock' : 'None linked'}
                                alert={lowStockParts.length > 0}
                                onClick={() => setActiveTab('parts')}
                            />
                        </div>

                        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
                            <div className="xl:col-span-2 space-y-5 min-w-0">
                                <Card
                                    title="Open job cards"
                                    count={openJobs.length}
                                    action={workOrders.length > 0 && <LinkButton onClick={() => { setJobFilter('all'); setActiveTab('job-cards'); }}>View all</LinkButton>}
                                >
                                    {openJobs.length > 0 ? jobTable(openJobs.slice(0, OVERVIEW_ROWS)) : <Empty>No open job cards for this asset.</Empty>}
                                </Card>

                                <Card id="asset-pm" title="Preventive maintenance" count={pmSchedules.length}>
                                    {pmSchedules.length > 0 ? (
                                        <ul className="divide-y divide-border">
                                            {pmSchedules.map(pm => (
                                                <li key={pm.id}>
                                                    <button onClick={() => navigate(`/pm/${pm.id}`)} className="w-full flex items-center justify-between gap-4 px-5 py-2.5 hover:bg-muted/30 text-left">
                                                        <span className="text-[13px] text-foreground truncate">{pm.name}</span>
                                                        <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                                                    </button>
                                                </li>
                                            ))}
                                        </ul>
                                    ) : (
                                        <Empty>No preventive maintenance is scheduled for this asset.</Empty>
                                    )}
                                </Card>

                                <Card title="Status history" count={history.length}>
                                    {history.length > 0 ? (
                                        <ul className="divide-y divide-border">
                                            {history.map(h => (
                                                <li key={h.id} className="flex items-start justify-between gap-4 px-5 py-2.5">
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-1.5 flex-wrap">
                                                            {h.fromStatus && <><StatusBadge status={h.fromStatus} /><ChevronRight className="w-3.5 h-3.5 text-muted-foreground" /></>}
                                                            <StatusBadge status={h.toStatus} />
                                                        </div>
                                                        {h.reason && <p className="text-[12px] text-muted-foreground mt-1">{h.reason}</p>}
                                                    </div>
                                                    <span className="text-[12px] text-muted-foreground whitespace-nowrap">{formatDate(h.createdAt, 'MMM d, yyyy h:mm a')}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    ) : (
                                        <Empty>No status changes recorded.</Empty>
                                    )}
                                </Card>
                            </div>

                            <div className="space-y-5 min-w-0">
                                <Card title="Details">
                                    <dl className="px-5 py-2 divide-y divide-border">
                                        <DetailRow label="Segment">{segMeta ? segMeta.fullName : asset.category || <NotSet />}</DetailRow>
                                        <DetailRow label="Brand">{asset.brand || <NotSet />}</DetailRow>
                                        <DetailRow label="Model">{asset.model || <NotSet />}</DetailRow>
                                        <DetailRow label="Serial number">{asset.serialNumber || <NotSet />}</DetailRow>
                                        <DetailRow label="Barcode">{asset.barCode || <NotSet />}</DetailRow>
                                        <DetailRow label="Location">
                                            {asset.location
                                                ? <button onClick={() => navigate(`/locations/${asset.location.id}`)} className="text-primary hover:underline">{asset.location.name}</button>
                                                : <NotSet />}
                                        </DetailRow>
                                        <DetailRow label="Part of">
                                            {asset.parent
                                                ? <button onClick={() => navigate(`/assets/${asset.parent.id}`)} className="text-primary hover:underline">{asset.parent.name}</button>
                                                : <NotSet>Top-level asset</NotSet>}
                                        </DetailRow>
                                        <DetailRow label="Responsible">{custodian?.name || <NotSet>Nobody assigned</NotSet>}</DetailRow>
                                        <DetailRow label="Lockout (LOTO)">{asset.requiresLOTO ? 'Required' : 'Not required'}</DetailRow>
                                        <DetailRow label="Added">{formatDate(asset.createdAt) || <NotSet />}</DetailRow>
                                    </dl>
                                    {(asset.description || (asset.requiresLOTO && asset.lockoutProcedure)) && (
                                        <div className="px-5 py-3 border-t border-border space-y-3">
                                            {asset.description && (
                                                <div>
                                                    <p className="text-[12px] text-muted-foreground mb-1">Description</p>
                                                    <p className="text-[13px] text-foreground whitespace-pre-line">{asset.description}</p>
                                                </div>
                                            )}
                                            {asset.requiresLOTO && asset.lockoutProcedure && (
                                                <div>
                                                    <p className="text-[12px] text-muted-foreground mb-1">Lockout procedure</p>
                                                    <p className="text-[13px] text-foreground whitespace-pre-line">{asset.lockoutProcedure}</p>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </Card>

                                <Card title="Sub-assets" count={children.length}>
                                    {children.length > 0 ? (
                                        <ul className="divide-y divide-border">
                                            {children.map(child => (
                                                <li key={child.id}>
                                                    <button onClick={() => navigate(`/assets/${child.id}`)} className="w-full flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-muted/30 text-left">
                                                        <span className="text-[13px] text-foreground truncate">{child.name}</span>
                                                        <StatusBadge status={child.status} />
                                                    </button>
                                                </li>
                                            ))}
                                        </ul>
                                    ) : (
                                        <Empty>No sub-assets.</Empty>
                                    )}
                                </Card>

                                <Card title="Purchase and value">
                                    {valueRows.length > 0 ? (
                                        <dl className="px-5 py-2 divide-y divide-border">
                                            {valueRows.map(([label, value]) => <DetailRow key={label} label={label}>{value}</DetailRow>)}
                                        </dl>
                                    ) : (
                                        <Empty>No purchase details recorded.{canManageData && ' Add them with Edit.'}</Empty>
                                    )}
                                </Card>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'job-cards' && (
                    <Card
                        title="Job cards"
                        count={shownJobs.length}
                        action={
                            <div className="flex items-center gap-2">
                                <div className="flex items-center rounded-md border border-border overflow-hidden">
                                    {(['open', 'finished', 'all'] as JobFilter[]).map(f => (
                                        <button
                                            key={f}
                                            onClick={() => setJobFilter(f)}
                                            className={cn('h-7 px-2.5 text-[12px] font-medium', jobFilter === f ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted/50')}
                                        >
                                            {humanize(f)}
                                        </button>
                                    ))}
                                </div>
                                <div className="relative">
                                    <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                                    <input
                                        value={jobSearch}
                                        onChange={e => setJobSearch(e.target.value)}
                                        placeholder="Search title or number"
                                        className="h-7 w-48 pl-7 pr-2 rounded-md border border-border bg-card text-[12px] outline-none focus:border-primary/50"
                                    />
                                </div>
                            </div>
                        }
                    >
                        {shownJobs.length > 0 ? jobTable(shownJobs) : (
                            <Empty>{workOrders.length === 0 ? 'No job cards for this asset yet.' : 'No job cards match.'}</Empty>
                        )}
                    </Card>
                )}

                {activeTab === 'parts' && (
                    <Card
                        title="Spare parts for this asset"
                        count={spareParts.length}
                        action={canManageData && <AddButton onClick={() => { setPartSearch(''); setIsLinkPartOpen(true); }}>Link part</AddButton>}
                    >
                        {spareParts.length > 0 ? (
                            <div className="overflow-x-auto">
                                <table className="w-full border-collapse">
                                    <thead>
                                        <tr className="border-b border-border">
                                            <th className={th}>Part</th>
                                            <th className={th}>Part number</th>
                                            <th className={cn(th, 'text-right')}>In stock</th>
                                            <th className={th}>Needed per job</th>
                                            <th className={th}>Stored at</th>
                                            <th className={cn(th, 'text-right')}>Unit cost</th>
                                            {canManageData && <th className={th} />}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border">
                                        {spareParts.map(sp => {
                                            const part = sp.part || {};
                                            const qty = Number(part.quantity || 0);
                                            const low = qty <= Number(part.minQuantity || 0);
                                            const needed = Number(sp.quantityNeeded || 1);
                                            return (
                                                <tr key={sp.id || part.id}>
                                                    <td className={cn(td, 'font-medium')}>
                                                        <button onClick={() => navigate(`/inventory?id=${part.id}`)} className="text-foreground hover:text-primary text-left">{part.name}</button>
                                                    </td>
                                                    <td className={cn(td, 'text-muted-foreground')}>{part.partNumber || '-'}</td>
                                                    <td className={cn(td, 'text-right', low ? 'text-rose-600 font-medium' : 'text-foreground')}>
                                                        {qty}{low && ' (low)'}
                                                    </td>
                                                    <td className={td}>
                                                        {canManageData ? (
                                                            <div className="inline-flex items-center rounded-md border border-border">
                                                                <button
                                                                    disabled={updatePartQty.isPending || needed <= 1}
                                                                    onClick={() => updatePartQty.mutate({ linkId: sp.id, quantityNeeded: needed - 1 })}
                                                                    className="w-7 h-7 text-foreground hover:bg-muted/50 disabled:opacity-30"
                                                                    title="Fewer"
                                                                >-</button>
                                                                <span className="w-8 text-center">{needed}</span>
                                                                <button
                                                                    disabled={updatePartQty.isPending}
                                                                    onClick={() => updatePartQty.mutate({ linkId: sp.id, quantityNeeded: needed + 1 })}
                                                                    className="w-7 h-7 text-foreground hover:bg-muted/50 disabled:opacity-30"
                                                                    title="More"
                                                                >+</button>
                                                            </div>
                                                        ) : needed}
                                                    </td>
                                                    <td className={cn(td, 'text-muted-foreground')}>{part.binLocation || part.location?.name || '-'}</td>
                                                    <td className={cn(td, 'text-right text-foreground')}>{formatCurrency(part.cost)}</td>
                                                    {canManageData && (
                                                        <td className={cn(td, 'text-right')}>
                                                            <button
                                                                onClick={() => window.confirm(`Unlink "${part.name}" from ${asset.name}?`) && unlinkPart.mutate(sp.id)}
                                                                className="p-1.5 text-muted-foreground hover:text-rose-600 hover:bg-rose-50 rounded-md"
                                                                title="Unlink part"
                                                            >
                                                                <Trash2 className="w-4 h-4" />
                                                            </button>
                                                        </td>
                                                    )}
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <Empty>No spare parts linked. Link the parts this asset uses so they can be planned for its job cards.</Empty>
                        )}
                    </Card>
                )}

                {activeTab === 'files' && (
                    <Card title="Files" count={files.length}>
                        <div className="p-5 space-y-4">
                            <div
                                onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                                onDragLeave={() => setIsDragging(false)}
                                onDrop={e => {
                                    e.preventDefault();
                                    setIsDragging(false);
                                    const file = e.dataTransfer.files?.[0];
                                    if (file) uploadFile.mutate(file);
                                }}
                                className={cn('border border-dashed rounded-lg px-6 py-6 flex flex-col items-center gap-2 text-center', isDragging ? 'border-primary bg-primary/5' : 'border-border')}
                            >
                                <input
                                    type="file"
                                    id="asset-file-input"
                                    className="hidden"
                                    onChange={e => {
                                        const file = e.target.files?.[0];
                                        if (file) uploadFile.mutate(file);
                                        e.target.value = '';
                                    }}
                                />
                                <button
                                    onClick={() => document.getElementById('asset-file-input')?.click()}
                                    disabled={uploadFile.isPending}
                                    className={outlineButton}
                                >
                                    {uploadFile.isPending ? 'Uploading...' : 'Upload file'}
                                </button>
                                <p className="text-[12px] text-muted-foreground">or drop a manual, drawing or photo here.</p>
                            </div>

                            {files.length > 0 ? (
                                <ul className="divide-y divide-border border border-border rounded-lg">
                                    {files.map(file => (
                                        <li key={file.id} className="flex items-center gap-3 px-4 py-2.5">
                                            <div className="w-9 h-9 rounded-md bg-muted border border-border flex items-center justify-center shrink-0">
                                                <FileText className="w-4 h-4 text-muted-foreground" />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-[13px] font-medium text-foreground truncate" title={file.filename}>{file.filename}</p>
                                                <p className="text-[12px] text-muted-foreground">
                                                    {[formatBytes(file.size), formatDate(file.createdAt)].filter(Boolean).join(' · ')}
                                                </p>
                                            </div>
                                            <a href={fileHref(file.url)} target="_blank" rel="noreferrer" download className="p-1.5 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-md" title="Download">
                                                <Download className="w-4 h-4" />
                                            </a>
                                            {canManageData && (
                                                <button
                                                    onClick={() => window.confirm(`Delete "${file.filename}"?`) && deleteFile.mutate(file.id)}
                                                    disabled={deleteFile.isPending}
                                                    className="p-1.5 text-muted-foreground hover:text-rose-600 hover:bg-rose-50 rounded-md"
                                                    title="Delete"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="text-center text-[13px] text-muted-foreground py-4">No files uploaded yet.</p>
                            )}
                        </div>
                    </Card>
                )}

                {activeTab === 'meters' && (
                    meters.length === 0 ? (
                        <Card title="Meters">
                            <Empty>
                                No meters on this asset. Add one in{' '}
                                <button onClick={() => navigate('/meters')} className="text-primary hover:underline">Meters</button>
                                {' '}to track hours, pressure or other readings.
                            </Empty>
                        </Card>
                    ) : (
                        <Card
                            title="Meter readings"
                            action={
                                <select
                                    value={selectedMeter?.id || ''}
                                    onChange={e => setSelectedMeterId(e.target.value)}
                                    className="h-7 px-2 rounded-md border border-border bg-card text-[12px] text-foreground"
                                >
                                    {meters.map(m => <option key={m.id} value={m.id}>{m.name}{m.unit ? ` (${m.unit})` : ''}</option>)}
                                </select>
                            }
                        >
                            <div className="flex flex-wrap items-end justify-between gap-4 px-5 py-4 border-b border-border">
                                <div>
                                    <p className="text-[12px] text-muted-foreground">Latest reading</p>
                                    <p className="text-2xl font-semibold text-foreground">
                                        {readings[0] ? readings[0].value : '-'} <span className="text-[13px] font-normal text-muted-foreground">{selectedMeter?.unit}</span>
                                    </p>
                                    {selectedMeter?.threshold != null && (
                                        <p className="text-[12px] text-muted-foreground">Alert above {selectedMeter.threshold} {selectedMeter.unit}</p>
                                    )}
                                </div>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="number"
                                        value={newReading}
                                        onChange={e => setNewReading(e.target.value)}
                                        onKeyDown={e => e.key === 'Enter' && handleAddReading()}
                                        placeholder={`New reading${selectedMeter?.unit ? ` (${selectedMeter.unit})` : ''}`}
                                        className="h-8 w-44 px-2.5 rounded-md border border-border bg-card text-[13px] outline-none focus:border-primary/50"
                                    />
                                    <button onClick={handleAddReading} disabled={newReading === '' || addReading.isPending} className={cn(primaryButton, 'disabled:opacity-50')}>
                                        {addReading.isPending ? 'Saving...' : 'Add reading'}
                                    </button>
                                </div>
                            </div>
                            {isReadingsLoading ? (
                                <Empty>Loading readings...</Empty>
                            ) : readings.length > 0 ? (
                                <div className="overflow-x-auto">
                                    <table className="w-full border-collapse">
                                        <thead>
                                            <tr className="border-b border-border">
                                                <th className={th}>Reading</th>
                                                <th className={th}>Recorded</th>
                                                <th className={th}>By</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border">
                                            {readings.map((r: any) => (
                                                <tr key={r.id}>
                                                    <td className={cn(td, 'font-medium text-foreground')}>{r.value} <span className="font-normal text-muted-foreground">{selectedMeter?.unit}</span></td>
                                                    <td className={cn(td, 'text-muted-foreground')}>{formatDate(r.createdAt, 'MMM d, yyyy h:mm a')}</td>
                                                    <td className={cn(td, 'text-muted-foreground')}>{r.user?.name || '-'}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                <Empty>No readings recorded for this meter yet.</Empty>
                            )}
                        </Card>
                    )
                )}

                {activeTab === 'hierarchy' && (
                    <div className="min-h-[600px]">
                        <AssetHierarchyTree
                            initialRootAssetId={asset.parentAssetId ? undefined : asset.id}
                            onSelectAsset={selectedId => navigate(`/assets/${selectedId}`)}
                        />
                    </div>
                )}
            </div>

            <CreateAssetModal
                isOpen={isEditModalOpen}
                onClose={() => { setIsEditModalOpen(false); refresh(); }}
                asset={asset}
            />
            <CreateWorkOrderModal
                isOpen={isCreateJobOpen}
                onClose={() => setIsCreateJobOpen(false)}
                defaultAssetId={id}
                defaultLocationId={asset.locationId}
            />
            <AssetQRCodeModal isOpen={isQrOpen} onClose={() => setIsQrOpen(false)} asset={asset} />

            {isLinkPartOpen && (
                <div className="fixed inset-0 bg-slate-900/40 z-[2000] flex items-center justify-center p-4" onClick={() => setIsLinkPartOpen(false)}>
                    <div onClick={e => e.stopPropagation()} className="bg-card rounded-xl border border-border shadow-xl w-full max-w-[480px] flex flex-col max-h-[80vh]">
                        <div className="flex items-center justify-between px-5 py-3 border-b border-border">
                            <h2 className="text-[15px] font-semibold text-foreground">Link a spare part</h2>
                            <button onClick={() => setIsLinkPartOpen(false)} className="p-1 text-muted-foreground hover:text-foreground rounded-md">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="px-5 py-3 border-b border-border">
                            <input
                                autoFocus
                                value={partSearch}
                                onChange={e => setPartSearch(e.target.value)}
                                placeholder="Search parts by name or number"
                                className="w-full h-8 px-2.5 rounded-md border border-border bg-card text-[13px] outline-none focus:border-primary/50"
                            />
                        </div>
                        <ul className="flex-1 overflow-y-auto divide-y divide-border">
                            {linkableParts.length === 0 ? (
                                <li><Empty>{allParts.length === 0 ? 'There are no parts in inventory yet.' : 'No more parts to link.'}</Empty></li>
                            ) : linkableParts.map(part => (
                                <li key={part.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                                    <div className="min-w-0">
                                        <p className="text-[13px] font-medium text-foreground truncate">{part.name}</p>
                                        <p className="text-[12px] text-muted-foreground">{part.partNumber || 'No part number'} · {Number(part.quantity || 0)} in stock</p>
                                    </div>
                                    <button
                                        onClick={() => { linkPart.mutate(part.id); setIsLinkPartOpen(false); }}
                                        className={cn(outlineButton, 'py-1 text-[12px]')}
                                    >
                                        Link
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            )}
        </div>
    );
};
