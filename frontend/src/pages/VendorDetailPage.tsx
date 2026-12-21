import { isModuleEnabled } from '../lib/modules';
import { useMemo, useRef, useState } from 'react';
import { ArrowLeft, Download, ExternalLink, Loader2, Mail, MoreHorizontal, Plus, Search, Send, Star, Trash2, Upload, X } from 'lucide-react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { api } from '../lib/api';
import { VendorModal } from '../components/VendorModal';
import { ConfirmationModal } from '../components/ConfirmationModal';
import { Badge, Card, DetailRow, Empty, NotSet, StatTile, StatusBadge, Tabs } from '../components/DetailPage';
import { TONES, humanize, isOpenJob, th, td, outlineButton, primaryButton } from '../lib/detailPage';
import {
    COMPLIANCE_KINDS, type ComplianceDoc, type ComplianceKind,
    complianceSummary, docSubtitle, docTitle, docsOf, expiryState, newDocId,
} from '../lib/vendors';
import { getAssetImageUrl } from '../lib/media';
import { useCurrency } from '../lib/currency';
import { useUserRole } from '../hooks/useUserRole';
import { useLocations } from '../hooks/useData';
import { cn } from '../lib/utils';

type Tab = 'overview' | 'jobs' | 'orders' | 'parts' | 'files' | 'compliance';

const formatDate = (value: any, pattern = 'MMM d, yyyy') => {
    if (!value) return '';
    const d = new Date(value);
    return isNaN(d.getTime()) ? '' : format(d, pattern);
};

const errorMessage = (err: unknown, fallback: string) => {
    const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
    return (Array.isArray(msg) ? msg[0] : msg) || fallback;
};

const websiteHref = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);

const PO_TONE: Record<string, string> = {
    RECEIVED: TONES.good, COMPLETED: TONES.good, APPROVED: TONES.info, ORDERED: TONES.info,
    PENDING_APPROVAL: TONES.warn, DENIED: TONES.bad, CANCELLED: TONES.plain, DRAFT: TONES.plain,
};

const EXPIRY_BADGE = {
    expired: { tone: TONES.bad, label: 'Expired' },
    expiring: { tone: TONES.warn, label: 'Expiring soon' },
    valid: { tone: TONES.good, label: 'Valid' },
    'no-date': { tone: TONES.plain, label: 'No expiry date' },
} as const;

const inputClass = 'w-full h-8 px-2.5 bg-card border border-border rounded-md text-[13px] text-foreground focus:outline-none focus:ring-1 focus:ring-primary';

export const VendorDetailPage = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { formatCurrency } = useCurrency();
    const { hasPermission } = useUserRole();
    const canUpdate = hasPermission('vendors.update');
    const canDelete = hasPermission('vendors.delete');
    const [now] = useState(() => Date.now());

    const [tab, setTab] = useState<Tab>('overview');
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [isContactOpen, setIsContactOpen] = useState(false);
    const [isLocationsOpen, setIsLocationsOpen] = useState(false);
    const [jobFilter, setJobFilter] = useState<'open' | 'done' | 'all'>('open');
    const fileInputRef = useRef<HTMLInputElement>(null);

    const { data: vendor, isLoading, error } = useQuery<any>({
        queryKey: ['vendor', id],
        queryFn: async () => (await api.get(`/vendors/${id}`)).data,
        enabled: !!id,
    });

    const refresh = () => {
        queryClient.invalidateQueries({ queryKey: ['vendor', id] });
        queryClient.invalidateQueries({ queryKey: ['vendors'] });
    };

    const updateMutation = useMutation({
        mutationFn: async (payload: Record<string, unknown>) => api.patch(`/vendors/${id}`, payload),
        onSuccess: () => refresh(),
        onError: (err) => toast.error(errorMessage(err, 'Failed to update provider')),
    });

    const deleteMutation = useMutation({
        mutationFn: async () => api.delete(`/vendors/${id}`),
        onSuccess: () => {
            toast.success('Provider deleted');
            queryClient.invalidateQueries({ queryKey: ['vendors'] });
            navigate('/vendors');
        },
        onError: (err) => toast.error(errorMessage(err, 'Failed to delete provider')),
    });

    const uploadFileMutation = useMutation({
        mutationFn: async (file: File) => {
            const formData = new FormData();
            formData.append('file', file);
            return api.post(`/vendors/${id}/files`, formData, { headers: { 'Content-Type': 'multipart/form-data' } });
        },
        onSuccess: () => {
            refresh();
            toast.success('File uploaded');
        },
        onError: (err) => toast.error(errorMessage(err, 'Failed to upload file')),
    });

    const deleteFileMutation = useMutation({
        mutationFn: async (fileId: string) => api.delete(`/vendors/files/${fileId}`),
        onSuccess: () => {
            refresh();
            toast.success('File deleted');
        },
        onError: (err) => toast.error(errorMessage(err, 'Failed to delete file')),
    });

    const workOrders: any[] = useMemo(() => vendor?.workOrders || [], [vendor]);
    const openJobs = workOrders.filter(w => isOpenJob(w.status));
    const shownJobs = jobFilter === 'open' ? openJobs : jobFilter === 'done' ? workOrders.filter(w => !isOpenJob(w.status)) : workOrders;

    if (isLoading) {
        return <div className="flex h-full items-center justify-center text-[13px] text-muted-foreground">Loading provider...</div>;
    }

    if (error || !vendor) {
        return (
            <div className="flex h-full flex-col items-center justify-center text-center p-6">
                <p className="text-[15px] font-semibold text-foreground">Provider not found</p>
                <p className="text-[13px] text-muted-foreground mt-1">It may have been deleted, or you don't have access to it.</p>
                <button onClick={() => navigate('/vendors')} className={cn(outlineButton, 'mt-4')}>Back to providers</button>
            </div>
        );
    }

    const stats = vendor.stats || {};
    const orders: any[] = vendor.purchaseOrders || [];
    const parts: any[] = vendor.partVendors || [];
    const files: any[] = vendor.files || [];
    const locations: any[] = vendor.locations || [];
    const compliance = complianceSummary(vendor, now);
    const tags = { trades: vendor.specialties || [], services: vendor.services || [] };
    const overdue = (w: any) => isOpenJob(w.status) && w.dueDate && new Date(w.dueDate).getTime() < now;

    const saveDocs = (kind: ComplianceKind, docs: ComplianceDoc[], message: string) =>
        updateMutation.mutate({ [kind]: docs }, { onSuccess: () => toast.success(message) });

    const jobsTable = (rows: any[]) => (
        <div className="overflow-x-auto">
            <table className="w-full">
                <thead>
                    <tr className="border-b border-border">
                        <th className={th}>Job #</th>
                        <th className={th}>Title</th>
                        <th className={th}>Status</th>
                        <th className={th}>Asset / location</th>
                        <th className={th}>Due</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-border">
                    {rows.map(w => (
                        <tr key={w.id} onClick={() => navigate(`/work-orders/${w.id}`)} className="cursor-pointer hover:bg-muted/30">
                            <td className={cn(td, 'font-medium text-primary whitespace-nowrap')}>#{w.workOrderNo ?? w.id.slice(0, 8)}</td>
                            <td className={cn(td, 'max-w-[320px]')}><span className="block truncate" title={w.title}>{w.title}</span></td>
                            <td className={td}><StatusBadge status={w.status} /></td>
                            <td className={cn(td, 'text-muted-foreground')}>{w.asset?.name || w.location?.name || '—'}</td>
                            <td className={cn(td, 'whitespace-nowrap', overdue(w) ? 'text-rose-600 font-medium' : 'text-muted-foreground')}>
                                {w.completedAt ? `Done ${formatDate(w.completedAt)}` : w.dueDate ? `${formatDate(w.dueDate)}${overdue(w) ? ' (overdue)' : ''}` : '—'}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );

    const ordersTable = (rows: any[]) => (
        <div className="overflow-x-auto">
            <table className="w-full">
                <thead>
                    <tr className="border-b border-border">
                        <th className={th}>PO #</th>
                        <th className={th}>Title</th>
                        <th className={th}>Status</th>
                        <th className={cn(th, 'text-right')}>Total</th>
                        <th className={th}>Created</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-border">
                    {rows.map(po => (
                        <tr key={po.id} onClick={() => navigate(`/po?id=${po.id}`)} className="cursor-pointer hover:bg-muted/30">
                            <td className={cn(td, 'font-medium text-primary whitespace-nowrap')}>{po.number}</td>
                            <td className={cn(td, 'text-muted-foreground')}>{po.title || '—'}</td>
                            <td className={td}><Badge className={PO_TONE[po.status] || TONES.plain}>{humanize(po.status)}</Badge></td>
                            <td className={cn(td, 'text-right tabular-nums')}>{formatCurrency(po.totalCost)}</td>
                            <td className={cn(td, 'text-muted-foreground whitespace-nowrap')}>{formatDate(po.createdAt)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );

    const tabs: { id: Tab; label: string }[] = [
        { id: 'overview', label: 'Overview' },
        { id: 'jobs', label: `Job Cards (${stats.totalWorkOrders ?? workOrders.length})` },
        ...(isModuleEnabled('procurement') ? [{ id: 'orders' as Tab, label: `Purchase orders (${stats.purchaseOrderCount ?? orders.length})` }] : []),
        { id: 'parts', label: `Parts (${parts.length})` },
        { id: 'files', label: `Files (${files.length})` },
        { id: 'compliance', label: `Compliance (${compliance.total})` },
    ];

    return (
        <div className="flex flex-col h-full bg-background">
            {/* Header */}
            <div className="bg-card border-b border-border px-6 pt-4 shrink-0">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                    <div className="flex items-start gap-3 min-w-0">
                        <button onClick={() => navigate('/vendors')} className="mt-0.5 p-1.5 -ml-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted" title="Back to providers">
                            <ArrowLeft className="w-4 h-4" />
                        </button>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h1 className="text-[20px] font-semibold text-foreground break-words">{vendor.name}</h1>
                                {vendor.type && <Badge>{vendor.type}</Badge>}
                                <Badge className={vendor.verificationStatus === 'Verified' ? TONES.good : TONES.plain}>
                                    {vendor.verificationStatus === 'Verified' ? 'Verified' : 'Not verified'}
                                </Badge>
                                <button
                                    onClick={() => canUpdate && updateMutation.mutate({ isFavorite: !vendor.isFavorite })}
                                    disabled={!canUpdate}
                                    className={cn('p-1 rounded-md hover:bg-muted', vendor.isFavorite ? 'text-amber-500' : 'text-muted-foreground/60 hover:text-muted-foreground')}
                                    title={vendor.isFavorite ? 'Remove from favourites' : 'Add to favourites'}
                                >
                                    <Star className={cn('w-4 h-4', vendor.isFavorite && 'fill-current')} />
                                </button>
                            </div>
                            <p className="text-[13px] text-muted-foreground mt-0.5">
                                {[vendor.contactName, vendor.phone, vendor.email].filter(Boolean).join(' · ') || 'No contact details yet'}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        {canUpdate && <button onClick={() => setIsEditOpen(true)} className={outlineButton}>Edit</button>}
                        <button
                            onClick={() => setIsContactOpen(true)}
                            disabled={!vendor.email}
                            className={cn(primaryButton, 'flex items-center gap-1.5 disabled:opacity-50')}
                            title={vendor.email ? `Email ${vendor.email}` : 'Add an email address to send messages'}
                        >
                            <Mail className="w-3.5 h-3.5" />
                            Send email
                        </button>
                        {(canUpdate || canDelete) && (
                            <div className="relative">
                                <button onClick={() => setIsMenuOpen(v => !v)} className="p-1.5 rounded-md border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/50" title="More">
                                    <MoreHorizontal className="w-4 h-4" />
                                </button>
                                {isMenuOpen && (
                                    <>
                                        <div className="fixed inset-0 z-30" onClick={() => setIsMenuOpen(false)} />
                                        <div className="absolute right-0 top-full mt-1 w-52 bg-card border border-border shadow-lg rounded-lg z-40 py-1 text-[13px]">
                                            {canUpdate && (
                                                <button
                                                    onClick={() => {
                                                        setIsMenuOpen(false);
                                                        const verified = vendor.verificationStatus === 'Verified';
                                                        updateMutation.mutate(
                                                            { verificationStatus: verified ? 'Unverified' : 'Verified' },
                                                            { onSuccess: () => toast.success(verified ? 'Marked as not verified' : 'Marked as verified') }
                                                        );
                                                    }}
                                                    className="w-full px-3 py-2 text-left hover:bg-muted/50 text-foreground"
                                                >
                                                    {vendor.verificationStatus === 'Verified' ? 'Mark as not verified' : 'Mark as verified'}
                                                </button>
                                            )}
                                            {canUpdate && (
                                                <button onClick={() => { setIsMenuOpen(false); setIsLocationsOpen(true); }} className="w-full px-3 py-2 text-left hover:bg-muted/50 text-foreground">
                                                    Choose locations served
                                                </button>
                                            )}
                                            {canDelete && (
                                                <>
                                                    <div className="my-1 border-t border-border" />
                                                    <button onClick={() => { setIsMenuOpen(false); setShowDeleteConfirm(true); }} className="w-full px-3 py-2 text-left hover:bg-rose-50 text-rose-600">
                                                        Delete provider
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                </div>
                <div className="mt-4">
                    <Tabs tabs={tabs} active={tab} onChange={setTab} />
                </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6">
                {tab === 'overview' && (
                    <div className="space-y-5">
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                            <StatTile
                                label="Open job cards"
                                value={stats.openWorkOrders ?? openJobs.length}
                                note={`${stats.totalWorkOrders ?? workOrders.length} in total`}
                                onClick={() => setTab('jobs')}
                            />
                            {isModuleEnabled('procurement') && (
                            <StatTile
                                label="Purchase order spend"
                                value={formatCurrency(stats.purchaseOrderSpend || 0)}
                                note={`${stats.purchaseOrderCount || 0} order${stats.purchaseOrderCount === 1 ? '' : 's'} (excl. drafts, denied, cancelled)`}
                                onClick={() => setTab('orders')}
                            />
                            )}
                            <StatTile label="Parts supplied" value={parts.length} note={parts.length ? `${parts.filter(p => p.isPreferred).length} as preferred supplier` : 'None linked'} onClick={() => setTab('parts')} />
                            <StatTile
                                label="Compliance documents"
                                value={compliance.total}
                                note={compliance.expired ? `${compliance.expired} expired` : compliance.expiring ? `${compliance.expiring} expiring within 30 days` : compliance.total ? 'All valid' : 'None recorded'}
                                alert={compliance.expired > 0 || compliance.expiring > 0}
                                onClick={() => setTab('compliance')}
                            />
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-5 items-start">
                            <div className="space-y-5 min-w-0">
                                <Card
                                    title="Open job cards"
                                    count={openJobs.length}
                                    action={workOrders.length > 0 && <button onClick={() => setTab('jobs')} className="text-[12px] font-medium text-primary hover:underline">View all</button>}
                                >
                                    {openJobs.length ? jobsTable(openJobs.slice(0, 8)) : (
                                        <Empty>No open job cards. Assign this provider on a job card to see it here.</Empty>
                                    )}
                                </Card>

                                {isModuleEnabled('procurement') && (
                                <Card
                                    title="Recent purchase orders"
                                    count={orders.length}
                                    action={orders.length > 5 && <button onClick={() => setTab('orders')} className="text-[12px] font-medium text-primary hover:underline">View all</button>}
                                >
                                    {orders.length ? ordersTable(orders.slice(0, 5)) : <Empty>No purchase orders with this provider yet.</Empty>}
                                </Card>
                                )}
                            </div>

                            <div className="space-y-5">
                                <Card title="Contact">
                                    <dl className="px-5 py-1 divide-y divide-border">
                                        <DetailRow label="Contact person">{vendor.contactName || <NotSet />}</DetailRow>
                                        <DetailRow label="Phone">{vendor.phone ? <a href={`tel:${vendor.phone}`} className="text-primary hover:underline">{vendor.phone}</a> : <NotSet />}</DetailRow>
                                        <DetailRow label="Email">{vendor.email ? <a href={`mailto:${vendor.email}`} className="text-primary hover:underline break-all">{vendor.email}</a> : <NotSet />}</DetailRow>
                                        <DetailRow label="Website">
                                            {vendor.website ? (
                                                <a href={websiteHref(vendor.website)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline break-all">
                                                    {vendor.website.replace(/^https?:\/\//i, '').replace(/\/$/, '')}
                                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                                </a>
                                            ) : <NotSet />}
                                        </DetailRow>
                                        <DetailRow label="Address">{vendor.address || <NotSet />}</DetailRow>
                                    </dl>
                                    {vendor.description && <p className="px-5 pb-4 pt-1 text-[13px] text-muted-foreground border-t border-border">{vendor.description}</p>}
                                </Card>

                                <Card title="Terms">
                                    <dl className="px-5 py-1 divide-y divide-border">
                                        <DetailRow label="Hourly rate">{vendor.hourlyRate != null ? `${formatCurrency(vendor.hourlyRate)} / hour` : <NotSet />}</DetailRow>
                                        <DetailRow label="Responds within">{vendor.slaResponseHours != null ? `${vendor.slaResponseHours} hours` : <NotSet />}</DetailRow>
                                        <DetailRow label="Fixes within">{vendor.slaResolutionHours != null ? `${vendor.slaResolutionHours} hours` : <NotSet />}</DetailRow>
                                        <DetailRow label="Added">{formatDate(vendor.createdAt)}</DetailRow>
                                    </dl>
                                </Card>

                                <Card title="Trades and services">
                                    <div className="px-5 py-3 space-y-3">
                                        {(['trades', 'services'] as const).map(key => (
                                            <div key={key}>
                                                <p className="text-[12px] text-muted-foreground mb-1.5">{key === 'trades' ? 'Trades' : 'Services'}</p>
                                                {tags[key].length ? (
                                                    <div className="flex flex-wrap gap-1.5">{tags[key].map((t: string) => <Badge key={t}>{t}</Badge>)}</div>
                                                ) : <p className="text-[13px] text-muted-foreground">None listed{canUpdate && ' — add them with Edit'}</p>}
                                            </div>
                                        ))}
                                    </div>
                                </Card>

                                <Card
                                    title="Locations served"
                                    count={locations.length}
                                    action={canUpdate && <button onClick={() => setIsLocationsOpen(true)} className="text-[12px] font-medium text-primary hover:underline">Change</button>}
                                >
                                    {locations.length ? (
                                        <ul className="divide-y divide-border">
                                            {locations.map(l => (
                                                <li key={l.id}>
                                                    <button onClick={() => navigate(`/locations/${l.id}`)} className="w-full px-5 py-2.5 text-left hover:bg-muted/30">
                                                        <p className="text-[13px] font-medium text-foreground">{l.name}</p>
                                                        {l.address && <p className="text-[12px] text-muted-foreground truncate">{l.address}</p>}
                                                    </button>
                                                </li>
                                            ))}
                                        </ul>
                                    ) : <Empty>Not linked to any location.</Empty>}
                                </Card>
                            </div>
                        </div>
                    </div>
                )}

                {tab === 'jobs' && (
                    <Card
                        title="Job cards"
                        action={
                            <div className="flex items-center rounded-md border border-border text-[12px] font-medium">
                                {([['open', `Open (${openJobs.length})`], ['done', 'Finished'], ['all', 'All']] as const).map(([key, label]) => (
                                    <button key={key} onClick={() => setJobFilter(key)} className={cn('px-2.5 h-7', jobFilter === key ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground')}>
                                        {label}
                                    </button>
                                ))}
                            </div>
                        }
                    >
                        {shownJobs.length ? jobsTable(shownJobs) : <Empty>{jobFilter === 'open' ? 'No open job cards.' : 'No job cards here.'}</Empty>}
                        {(stats.totalWorkOrders || 0) > workOrders.length && (
                            <p className="px-5 py-2.5 text-[12px] text-muted-foreground border-t border-border">Showing the latest {workOrders.length} of {stats.totalWorkOrders}.</p>
                        )}
                    </Card>
                )}

                {tab === 'orders' && (
                    <Card title="Purchase orders" count={orders.length}>
                        {orders.length ? ordersTable(orders) : <Empty>No purchase orders with this provider yet. Create one from Purchase Orders.</Empty>}
                    </Card>
                )}

                {tab === 'parts' && (
                    <Card title="Parts supplied" count={parts.length}>
                        {parts.length ? (
                            <div className="overflow-x-auto">
                                <table className="w-full">
                                    <thead>
                                        <tr className="border-b border-border">
                                            <th className={th}>Part</th>
                                            <th className={th}>Their part #</th>
                                            <th className={cn(th, 'text-right')}>Price</th>
                                            <th className={cn(th, 'text-right')}>Lead time</th>
                                            <th className={cn(th, 'text-right')}>In stock</th>
                                            <th className={th} />
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border">
                                        {parts.map(pv => (
                                            <tr key={pv.id} onClick={() => navigate(`/inventory?id=${pv.part.id}`)} className="cursor-pointer hover:bg-muted/30">
                                                <td className={td}>
                                                    <p className="font-medium text-foreground">{pv.part.name}</p>
                                                    {pv.part.partNumber && <p className="text-[12px] text-muted-foreground">{pv.part.partNumber}</p>}
                                                </td>
                                                <td className={cn(td, 'text-muted-foreground')}>{pv.vendorPartNumber || '—'}</td>
                                                <td className={cn(td, 'text-right tabular-nums')}>{pv.cost != null ? formatCurrency(pv.cost) : '—'}</td>
                                                <td className={cn(td, 'text-right whitespace-nowrap')}>{pv.leadTimeDays != null ? `${pv.leadTimeDays} days` : '—'}</td>
                                                <td className={cn(td, 'text-right tabular-nums')}>{pv.part.quantity ?? '—'}</td>
                                                <td className={td}>{pv.isPreferred && <Badge className={TONES.good}>Preferred</Badge>}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : <Empty>No parts linked. Link this provider as a supplier on a part in Parts &amp; Inventory.</Empty>}
                    </Card>
                )}

                {tab === 'files' && (
                    <Card
                        title="Files"
                        count={files.length}
                        action={canUpdate && (
                            <>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    className="hidden"
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) uploadFileMutation.mutate(file);
                                        e.target.value = '';
                                    }}
                                />
                                <button
                                    onClick={() => fileInputRef.current?.click()}
                                    disabled={uploadFileMutation.isPending}
                                    className="h-7 px-2.5 flex items-center gap-1 rounded-md border border-border text-[12px] font-medium text-foreground hover:bg-muted/50 disabled:opacity-50"
                                >
                                    {uploadFileMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                                    Upload
                                </button>
                            </>
                        )}
                    >
                        {files.length ? (
                            <ul className="divide-y divide-border">
                                {files.map(f => (
                                    <li key={f.id} className="px-5 py-2.5 flex items-center justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="text-[13px] font-medium text-foreground truncate">{f.filename}</p>
                                            <p className="text-[12px] text-muted-foreground">
                                                {f.size ? `${(f.size / 1024).toFixed(f.size < 102400 ? 1 : 0)} KB · ` : ''}{formatDate(f.createdAt)}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                            <a href={getAssetImageUrl(f.url)} target="_blank" rel="noreferrer" className="p-1.5 rounded-md text-muted-foreground hover:text-primary hover:bg-primary/10" title="Open">
                                                <Download className="w-3.5 h-3.5" />
                                            </a>
                                            {canUpdate && (
                                                <button
                                                    onClick={() => window.confirm(`Delete "${f.filename}"?`) && deleteFileMutation.mutate(f.id)}
                                                    className="p-1.5 rounded-md text-muted-foreground hover:text-rose-600 hover:bg-rose-50"
                                                    title="Delete file"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        ) : <Empty>No files yet. Upload contracts, price lists or scanned certificates here.</Empty>}
                    </Card>
                )}

                {tab === 'compliance' && (
                    <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
                        {COMPLIANCE_KINDS.map(kind => (
                            <ComplianceCard
                                key={kind.key}
                                kind={kind.key}
                                label={kind.label}
                                docs={docsOf(vendor, kind.key)}
                                now={now}
                                canEdit={canUpdate}
                                saving={updateMutation.isPending}
                                onAdd={(doc) => saveDocs(kind.key, [...docsOf(vendor, kind.key), doc], `${kind.label} updated`)}
                                onRemove={(docId) => saveDocs(kind.key, docsOf(vendor, kind.key).filter(d => d.id !== docId), `${kind.label} updated`)}
                            />
                        ))}
                    </div>
                )}
            </div>

            {isEditOpen && <VendorModal vendor={vendor} onClose={() => setIsEditOpen(false)} />}
            {isContactOpen && <ContactDialog vendor={vendor} onClose={() => setIsContactOpen(false)} />}
            {isLocationsOpen && (
                <LocationsDialog
                    vendorId={vendor.id}
                    current={locations.map(l => l.id)}
                    onClose={() => setIsLocationsOpen(false)}
                    onSaved={() => { refresh(); setIsLocationsOpen(false); }}
                />
            )}

            <ConfirmationModal
                isOpen={showDeleteConfirm}
                title="Delete provider"
                message={`Delete ${vendor.name}? It is removed from lists. Job cards and purchase orders that already name this provider keep their history.`}
                confirmText={deleteMutation.isPending ? 'Deleting...' : 'Delete'}
                variant="danger"
                isLoading={deleteMutation.isPending}
                onConfirm={() => deleteMutation.mutate()}
                onClose={() => setShowDeleteConfirm(false)}
            />
        </div>
    );
};

// ------------------------------------------------------------------
// Compliance documents (licences, insurance, certifications)
// ------------------------------------------------------------------
const FIELDS: Record<ComplianceKind, { key: keyof ComplianceDoc; label: string; required?: boolean; placeholder?: string }[]> = {
    licenses: [
        { key: 'type', label: 'Licence', required: true, placeholder: 'e.g. Electrical contractor' },
        { key: 'number', label: 'Number', placeholder: 'Licence number' },
    ],
    insurances: [
        { key: 'carrier', label: 'Insurer', required: true, placeholder: 'Insurance company' },
        { key: 'amount', label: 'Cover', placeholder: 'e.g. 50,00,000' },
    ],
    certifications: [
        { key: 'name', label: 'Certification', required: true, placeholder: 'e.g. ISO 9001' },
        { key: 'authority', label: 'Issued by', placeholder: 'Issuing body' },
    ],
};

const ComplianceCard = ({ kind, label, docs, now, canEdit, saving, onAdd, onRemove }: {
    kind: ComplianceKind;
    label: string;
    docs: ComplianceDoc[];
    now: number;
    canEdit: boolean;
    saving: boolean;
    onAdd: (doc: ComplianceDoc) => void;
    onRemove: (id: string) => void;
}) => {
    const [adding, setAdding] = useState(false);
    const [draft, setDraft] = useState<Record<string, string>>({});
    const fields = FIELDS[kind];
    const valid = fields.every(f => !f.required || (draft[f.key] || '').trim());
    const sorted = [...docs].sort((a, b) => String(a.expiry || '9999').localeCompare(String(b.expiry || '9999')));

    const submit = () => {
        if (!valid) return;
        const doc: ComplianceDoc = { id: newDocId() };
        for (const f of fields) (doc as any)[f.key] = (draft[f.key] || '').trim();
        doc.expiry = draft.expiry || '';
        onAdd(doc);
        setDraft({});
        setAdding(false);
    };

    return (
        <Card
            title={label}
            count={docs.length}
            action={canEdit && !adding && (
                <button onClick={() => setAdding(true)} className="h-7 px-2.5 flex items-center gap-1 rounded-md border border-border text-[12px] font-medium text-foreground hover:bg-muted/50">
                    <Plus className="w-3.5 h-3.5" />
                    Add
                </button>
            )}
        >
            {adding && (
                <div className="px-5 py-3 space-y-2 border-b border-border bg-muted/20">
                    {fields.map(f => (
                        <div key={f.key} className="space-y-1">
                            <label className="text-[12px] font-medium text-muted-foreground">{f.label}{f.required && <span className="text-rose-600"> *</span>}</label>
                            <input value={draft[f.key] || ''} onChange={(e) => setDraft(d => ({ ...d, [f.key]: e.target.value }))} placeholder={f.placeholder} className={inputClass} />
                        </div>
                    ))}
                    <div className="space-y-1">
                        <label className="text-[12px] font-medium text-muted-foreground">Expires</label>
                        <input type="date" value={draft.expiry || ''} onChange={(e) => setDraft(d => ({ ...d, expiry: e.target.value }))} className={inputClass} />
                    </div>
                    <div className="flex justify-end gap-2 pt-1">
                        <button onClick={() => { setAdding(false); setDraft({}); }} className={outlineButton}>Cancel</button>
                        <button onClick={submit} disabled={!valid || saving} className={cn(primaryButton, 'disabled:opacity-50')}>Save</button>
                    </div>
                </div>
            )}
            {sorted.length ? (
                <ul className="divide-y divide-border">
                    {sorted.map(d => {
                        const st = EXPIRY_BADGE[expiryState(d.expiry, now)];
                        const sub = docSubtitle(kind, d);
                        return (
                            <li key={d.id} className="px-5 py-2.5 flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="text-[13px] font-medium text-foreground break-words">{docTitle(kind, d)}</p>
                                    <p className="text-[12px] text-muted-foreground">
                                        {[sub, d.expiry ? `Expires ${formatDate(d.expiry)}` : ''].filter(Boolean).join(' · ')}
                                    </p>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                    <Badge className={st.tone}>{st.label}</Badge>
                                    {canEdit && (
                                        <button
                                            onClick={() => window.confirm(`Remove "${docTitle(kind, d)}"?`) && onRemove(d.id)}
                                            className="p-1.5 rounded-md text-muted-foreground hover:text-rose-600 hover:bg-rose-50"
                                            title="Remove"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            ) : !adding && <Empty>None recorded.</Empty>}
        </Card>
    );
};

// ------------------------------------------------------------------
// Send email
// ------------------------------------------------------------------
const ContactDialog = ({ vendor, onClose }: { vendor: any; onClose: () => void }) => {
    const [subject, setSubject] = useState('');
    const [message, setMessage] = useState('');
    const send = useMutation({
        mutationFn: async () => (await api.post(`/vendors/${vendor.id}/contact`, { subject: subject.trim(), message: message.trim() })).data,
        onSuccess: (res: any) => {
            if (res?.delivered === false) {
                toast.error('Email is not set up on the server, so the message was not sent.', { duration: 6000 });
                return;
            }
            toast.success(`Email sent to ${res?.to || vendor.email}`);
            onClose();
        },
        onError: (err) => toast.error(errorMessage(err, 'Failed to send email')),
    });
    const canSend = subject.trim() && message.trim() && !send.isPending;

    return (
        <div className="fixed inset-0 z-[1000] bg-black/40 flex items-center justify-center p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <form onSubmit={(e) => { e.preventDefault(); if (canSend) send.mutate(); }} className="bg-card rounded-xl border border-border shadow-xl w-full max-w-lg">
                <div className="px-5 py-4 border-b border-border flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <h2 className="text-[16px] font-semibold text-foreground">Email {vendor.name}</h2>
                        <p className="text-[13px] text-muted-foreground mt-0.5 truncate">To {vendor.contactName ? `${vendor.contactName} <${vendor.email}>` : vendor.email}. Replies come to your email.</p>
                    </div>
                    <button type="button" onClick={onClose} className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted" title="Close">
                        <X className="w-4 h-4" />
                    </button>
                </div>
                <div className="px-5 py-4 space-y-3">
                    <div className="space-y-1">
                        <label className="text-[12px] font-medium text-muted-foreground">Subject</label>
                        <input autoFocus value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} className={cn(inputClass, 'h-9')} />
                    </div>
                    <div className="space-y-1">
                        <label className="text-[12px] font-medium text-muted-foreground">Message</label>
                        <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={7} maxLength={5000} className={cn(inputClass, 'h-auto py-2 resize-none')} />
                    </div>
                </div>
                <div className="px-5 py-3 border-t border-border flex justify-end gap-2">
                    <button type="button" onClick={onClose} className={outlineButton}>Cancel</button>
                    <button type="submit" disabled={!canSend} className={cn(primaryButton, 'flex items-center gap-1.5 disabled:opacity-50')}>
                        {send.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                        Send
                    </button>
                </div>
            </form>
        </div>
    );
};

// ------------------------------------------------------------------
// Locations served
// ------------------------------------------------------------------
const LocationsDialog = ({ vendorId, current, onClose, onSaved }: {
    vendorId: string;
    current: string[];
    onClose: () => void;
    onSaved: () => void;
}) => {
    const { data: allLocations = [], isLoading } = useLocations();
    const [selected, setSelected] = useState<string[]>(current);
    const [query, setQuery] = useState('');
    const save = useMutation({
        mutationFn: async () => api.put(`/vendors/${vendorId}/locations`, { locationIds: selected }),
        onSuccess: () => {
            toast.success('Locations updated');
            onSaved();
        },
        onError: (err) => toast.error(errorMessage(err, 'Failed to update locations')),
    });
    const shown = (allLocations as any[]).filter(l => !query.trim() || String(l.name).toLowerCase().includes(query.trim().toLowerCase()));
    const toggle = (id: string) => setSelected(s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]));

    return (
        <div className="fixed inset-0 z-[1000] bg-black/40 flex items-center justify-center p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="bg-card rounded-xl border border-border shadow-xl w-full max-w-md max-h-[85vh] flex flex-col">
                <div className="px-5 py-4 border-b border-border flex items-start justify-between gap-3">
                    <div>
                        <h2 className="text-[16px] font-semibold text-foreground">Locations served</h2>
                        <p className="text-[13px] text-muted-foreground mt-0.5">{selected.length} selected</p>
                    </div>
                    <button onClick={onClose} className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted" title="Close">
                        <X className="w-4 h-4" />
                    </button>
                </div>
                <div className="px-5 pt-3">
                    <div className="relative">
                        <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search locations..." className={cn(inputClass, 'pl-8')} />
                    </div>
                </div>
                <div className="flex-1 overflow-y-auto px-5 py-2">
                    {isLoading ? <p className="py-6 text-center text-[13px] text-muted-foreground">Loading locations...</p>
                        : shown.length === 0 ? <p className="py-6 text-center text-[13px] text-muted-foreground">No locations found.</p>
                            : shown.map(l => (
                                <label key={l.id} className="flex items-center gap-2.5 py-2 cursor-pointer">
                                    <input type="checkbox" checked={selected.includes(l.id)} onChange={() => toggle(l.id)} className="w-4 h-4 accent-primary" />
                                    <span className="text-[13px] text-foreground">{l.name}</span>
                                </label>
                            ))}
                </div>
                <div className="px-5 py-3 border-t border-border flex justify-end gap-2">
                    <button onClick={onClose} className={outlineButton}>Cancel</button>
                    <button onClick={() => save.mutate()} disabled={save.isPending} className={cn(primaryButton, 'disabled:opacity-50')}>
                        {save.isPending ? 'Saving...' : 'Save'}
                    </button>
                </div>
            </div>
        </div>
    );
};
