import { useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    ChevronLeft,
    ChevronRight,
    FileText,
    AlertCircle,
    MoreHorizontal,
    Trash2,
    Download,
    Pencil,
    Unlink,
    Box,
    Layers,
} from 'lucide-react';
import { useLocationDetail, useLocationBreadcrumbs, useDeleteLocation, useUpdateLocation } from '../hooks/useData';
import { cn } from '../lib/utils';
import { format } from 'date-fns';
import { PriorityBadge } from '../components/PriorityBadge';
import { useQueryClient, useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { api } from '../lib/api';
import { CreateLocationModal } from '../components/CreateLocationModal';
import { CreateAssetModal } from '../components/CreateAssetModal';
import { CreateWorkOrderModal } from '../components/CreateWorkOrderModal';
import { useUserRole } from '../hooks/useUserRole';
import { locationTypeLabel } from '../constants/locationTypes';
import { useCurrency } from '../lib/currency';
import { StatusBadge, Badge, Card, Empty, LinkButton, AddButton, DetailRow, NotSet, StatTile, Tabs } from '../components/DetailPage';
import { upper, humanize, isOpenJob, th, td, outlineButton, primaryButton } from '../lib/detailPage';
import React from 'react';

type TabId = 'overview' | 'work-orders' | 'assets' | 'files' | 'parts';

/** Asset statuses that mean the machine is not running. */
const DOWN_ASSET_STATUSES = ['DOWN', 'MAINTENANCE', 'EMERGENCY_STOP'];
/** How many rows the overview shows before pointing to the full tab. */
const OVERVIEW_ROWS = 6;

export const LocationDetailPage = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { canManageData } = useUserRole();
    const { formatCurrency } = useCurrency();
    const [now] = useState(() => Date.now());
    const [activeTab, setActiveTab] = useState<TabId>('overview');
    const [isDragging, setIsDragging] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isCreateAssetModalOpen, setIsCreateAssetModalOpen] = useState(false);
    const [isCreateWorkOrderModalOpen, setIsCreateWorkOrderModalOpen] = useState(false);
    const [isCreateSubLocationModalOpen, setIsCreateSubLocationModalOpen] = useState(false);
    const [isActionMenuOpen, setIsActionMenuOpen] = useState(false);
    const queryClient = useQueryClient();
    const deleteLocation = useDeleteLocation();
    const updateLocation = useUpdateLocation();

    const { data: location, isLoading } = useLocationDetail(id);
    const { data: breadcrumbs } = useLocationBreadcrumbs(id);
    const { data: metrics } = useQuery({
        queryKey: ['location-metrics', id],
        queryFn: async () => (await api.get(`/locations/${id}/metrics`)).data,
        enabled: !!id,
    });

    const handleDeleteLocation = async () => {
        if (!id) return;
        const assetCount = location?.assets?.length ?? 0;
        const childCount = location?.children?.length ?? 0;
        let msg = 'Are you sure you want to delete this location?';
        if (assetCount > 0 || childCount > 0) {
            msg += `\n\nThis location has ${assetCount} asset(s) and ${childCount} sub-location(s). Deleting it will affect them and their job cards.`;
        }
        if (window.confirm(msg)) {
            try {
                await deleteLocation.mutateAsync(id);
                navigate('/locations');
            } catch {
                // the hook already shows the error
            }
        }
    };

    const handleUnassignLocation = async () => {
        if (!id || !location) return;
        const parentName = location.parent?.name || 'parent';
        if (window.confirm(`Remove "${location.name}" from "${parentName}"? It will become a top-level location.`)) {
            try {
                await updateLocation.mutateAsync({ id, data: { parentId: null } });
                toast.success(`"${location.name}" is no longer under "${parentName}"`);
                queryClient.invalidateQueries({ queryKey: ['locations'] });
                queryClient.invalidateQueries({ queryKey: ['location', id] });
                queryClient.invalidateQueries({ queryKey: ['location-breadcrumbs', id] });
            } catch (err: any) {
                toast.error(err?.response?.data?.message || 'Failed to remove from parent');
            }
        }
    };

    const uploadFileMutation = useMutation({
        mutationFn: async (file: File) => {
            if (file.size > 20 * 1024 * 1024) {
                throw new Error('File exceeds maximum allowed size of 20MB');
            }
            const formData = new FormData();
            formData.append('file', file);
            const response = await api.post(`/locations/${id}/files`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['location', id] });
            toast.success('File uploaded');
        },
        onError: (err: any) => {
            toast.error(err.response?.data?.message || err.message || 'Failed to upload file');
        },
    });

    const deleteFileMutation = useMutation({
        mutationFn: async (fileId: string) => {
            await api.delete(`/locations/${id}/files/${fileId}`);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['location', id] });
            toast.success('File removed');
        },
        onError: (err: any) => {
            toast.error(err.response?.data?.message || 'Failed to delete file');
        },
    });

    const getFileUrl = (url?: string) => {
        if (!url) return '';
        if (/^(https?:|blob:|data:)/.test(url)) return url;
        const base = (api.defaults.baseURL || '').replace(/\/+$/, '');
        return `${base}${url.startsWith('/') ? url : `/${url}`}`;
    };

    const formatBytes = (bytes: number) => {
        if (!bytes || isNaN(bytes) || bytes <= 0) return '0 B';
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), sizes.length - 1);
        return `${parseFloat((bytes / Math.pow(1024, i)).toFixed(1))} ${sizes[i]}`;
    };

    const formatDate = (dateVal: any, formatStr = 'MMM d, yyyy') => {
        if (!dateVal) return '-';
        const d = new Date(dateVal);
        return isNaN(d.getTime()) ? '-' : format(d, formatStr);
    };

    // Everything at this location and inside its sub-locations.
    const directAssets = location?.assets || [];
    const allAssets: any[] = location?.allAssets?.length ? location.allAssets : directAssets;
    const directWorkOrders = location?.workOrders || [];
    const allWorkOrders: any[] = location?.allWorkOrders?.length ? location.allWorkOrders : directWorkOrders;
    const openWorkOrders = allWorkOrders.filter(wo => isOpenJob(wo.status));
    const totalWorkOrders: number = (location as any)?.workOrderCounts?.total ?? allWorkOrders.length;
    const isOverdue = (wo: any) => Boolean(wo.dueDate) && new Date(wo.dueDate).getTime() < now;
    const overdueCount = openWorkOrders.filter(isOverdue).length;
    const downAssets = allAssets.filter(a => DOWN_ASSET_STATUSES.includes(upper(a.status)));
    const children: any[] = location?.children || [];
    const subLocationCount: number = metrics?.descendantLocationCount ?? children.length;
    const files: any[] = location?.files || [];
    const parts: any[] = location?.parts || [];
    const elsewhere = (item: any) => item.location && item.location.id !== location?.id ? item.location : null;

    // Where this location sits: its parents, itself and the locations directly inside it.
    const hierarchy = useMemo(() => {
        if (!location) return [];
        const ancestors: any[] = (location as any).ancestors || [];
        return [
            ...ancestors.map((a, depth) => ({ id: a.id, name: a.name, type: a.type, depth, isCurrent: false })),
            { id: location.id, name: location.name, type: location.type, depth: ancestors.length, isCurrent: true },
            ...(location.children || []).map((c: any) => ({ id: c.id, name: c.name, type: c.type, depth: ancestors.length + 1, isCurrent: false })),
        ];
    }, [location]);

    const workerNames: string[] = (location?.workers || []).map((w: any) => w.user?.name || w.name || w.user?.email).filter(Boolean);
    const teamNames: string[] = (location?.teams || []).map((t: any) => t.name).filter(Boolean);
    const vendorNames: string[] = (location?.vendors || []).map((v: any) => v.name).filter(Boolean);

    if (isLoading) {
        return (
            <div className="h-full flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
            </div>
        );
    }

    if (!location) {
        return (
            <div className="h-full flex flex-col items-center justify-center gap-3">
                <AlertCircle className="w-10 h-10 text-muted-foreground/50" />
                <p className="text-[14px] text-muted-foreground">Location not found</p>
                <button onClick={() => navigate('/locations')} className="text-[13px] font-medium text-primary hover:underline">
                    Back to locations
                </button>
            </div>
        );
    }

    const tabs: { id: TabId; label: string }[] = [
        { id: 'overview', label: 'Overview' },
        { id: 'work-orders', label: `Job Cards (${totalWorkOrders})` },
        { id: 'assets', label: `Assets (${allAssets.length})` },
        { id: 'files', label: `Files (${files.length})` },
        { id: 'parts', label: `Parts (${parts.length})` },
    ];

    const stats = [
        {
            label: 'Assets',
            value: metrics?.totalAssets ?? allAssets.length,
            note: allAssets.length === 0 ? 'None added yet' : downAssets.length > 0 ? `${downAssets.length} down or in maintenance` : 'All running',
            alert: downAssets.length > 0,
            onClick: () => setActiveTab('assets'),
        },
        {
            label: 'Open job cards',
            value: metrics?.openWorkOrders ?? openWorkOrders.length,
            note: overdueCount > 0 ? `${overdueCount} overdue` : 'None overdue',
            alert: overdueCount > 0,
            onClick: () => setActiveTab('work-orders'),
        },
        {
            label: 'Sub-locations',
            value: subLocationCount,
            note: `${children.length} directly inside`,
            alert: false,
            onClick: () => document.getElementById('sub-locations')?.scrollIntoView({ behavior: 'smooth' }),
        },
        {
            label: 'Files',
            value: files.length,
            note: files.length === 0 ? 'None uploaded' : 'Drawings and documents',
            alert: false,
            onClick: () => setActiveTab('files'),
        },
    ];

    const workOrderTable = (rows: any[]) => {
        const showLocation = rows.some(elsewhere);
        return (
            <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                    <thead>
                        <tr className="border-b border-border">
                            <th className={th}>Job #</th>
                            <th className={th}>Title</th>
                            {showLocation && <th className={th}>Location</th>}
                            <th className={th}>Status</th>
                            <th className={th}>Priority</th>
                            <th className={cn(th, 'text-right')}>Due</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                        {rows.map(wo => {
                            const late = isOpenJob(wo.status) && isOverdue(wo);
                            return (
                                <tr key={wo.id} onClick={() => navigate(`/work-orders?id=${wo.id}`)} className="hover:bg-muted/30 cursor-pointer">
                                    <td className={cn(td, 'font-medium text-primary whitespace-nowrap')}>#{wo.workOrderNo || wo.woNumber || wo.id.slice(0, 8)}</td>
                                    <td className={cn(td, 'text-foreground')}>{wo.title}</td>
                                    {showLocation && <td className={cn(td, 'text-muted-foreground')}>{elsewhere(wo)?.name || location.name}</td>}
                                    <td className={td}><StatusBadge status={wo.status} /></td>
                                    <td className={td}>{wo.priority ? <PriorityBadge priority={wo.priority} size="xs" /> : <span className="text-muted-foreground">-</span>}</td>
                                    <td className={cn(td, 'text-right whitespace-nowrap', late ? 'text-rose-600 font-medium' : 'text-muted-foreground')}>
                                        {formatDate(wo.dueDate)}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        );
    };

    const assetTable = (rows: any[]) => (
        <div className="overflow-x-auto">
            <table className="w-full border-collapse">
                <thead>
                    <tr className="border-b border-border">
                        <th className={th}>Asset</th>
                        <th className={th}>Status</th>
                        <th className={th}>Criticality</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-border">
                    {rows.map(asset => (
                        <tr key={asset.id} onClick={() => navigate(`/assets/${asset.id}`)} className="hover:bg-muted/30 cursor-pointer">
                            <td className={td}>
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-8 h-8 rounded-md bg-muted border border-border flex items-center justify-center overflow-hidden shrink-0">
                                        {asset.imageUrl
                                            ? <img src={asset.imageUrl} alt="" className="w-full h-full object-cover" />
                                            : <Box className="w-4 h-4 text-muted-foreground" />}
                                    </div>
                                    <div className="min-w-0">
                                        <p className="font-medium text-foreground truncate">{asset.name}</p>
                                        {elsewhere(asset) && <p className="text-[12px] text-muted-foreground truncate">in {elsewhere(asset).name}</p>}
                                    </div>
                                </div>
                            </td>
                            <td className={td}><StatusBadge status={asset.status || 'OPERATIONAL'} /></td>
                            <td className={cn(td, 'text-muted-foreground')}>{humanize(asset.criticality) || '-'}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );

    const nameList = (names: string[]) =>
        names.length > 0 ? names.join(', ') : <NotSet>None</NotSet>;

    return (
        <div className="h-full flex flex-col bg-card">
            {/* Header: name, where it is, and every action for this location */}
            <div className="border-b border-border px-6 pt-5">
                <div className="flex items-start justify-between gap-4 mb-4">
                    <div className="flex items-start gap-3 min-w-0">
                        <button
                            onClick={() => navigate('/locations')}
                            className="p-1.5 mt-0.5 hover:bg-muted rounded-md text-muted-foreground hover:text-foreground"
                            title="Back to locations"
                        >
                            <ChevronLeft className="w-5 h-5" />
                        </button>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h1 className="text-xl font-semibold text-foreground truncate">{location.name}</h1>
                                <Badge>{locationTypeLabel(location.type)}</Badge>
                                <StatusBadge status={location.status || 'OPERATIONAL'} />
                            </div>
                            {Array.isArray(breadcrumbs) && breadcrumbs.length > 1 && (
                                <nav className="flex items-center gap-1 text-[13px] text-muted-foreground mt-1 flex-wrap">
                                    {breadcrumbs.map((crumb: any, index: number) => (
                                        <React.Fragment key={crumb.id}>
                                            {index < breadcrumbs.length - 1 ? (
                                                <button onClick={() => navigate(`/locations/${crumb.id}`)} className="hover:text-primary">
                                                    {crumb.name}
                                                </button>
                                            ) : (
                                                <span className="text-foreground">{crumb.name}</span>
                                            )}
                                            {index < breadcrumbs.length - 1 && <ChevronRight className="w-3.5 h-3.5" />}
                                        </React.Fragment>
                                    ))}
                                </nav>
                            )}
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        {canManageData && (
                            <button
                                onClick={() => setIsEditModalOpen(true)}
                                className={outlineButton}
                            >
                                Edit
                            </button>
                        )}
                        <button
                            onClick={() => setIsCreateWorkOrderModalOpen(true)}
                            className={primaryButton}
                        >
                            Create Job Card
                        </button>
                        {canManageData && (
                            <div className="relative">
                                <button
                                    onClick={() => setIsActionMenuOpen(prev => !prev)}
                                    className="p-2 text-muted-foreground hover:text-foreground rounded-md hover:bg-muted"
                                    title="More actions"
                                >
                                    <MoreHorizontal className="w-5 h-5" />
                                </button>
                                {isActionMenuOpen && (
                                    <>
                                        <div className="fixed inset-0 z-40" onClick={() => setIsActionMenuOpen(false)} />
                                        <div className="absolute right-0 top-full mt-1 w-52 bg-card border border-border rounded-lg shadow-lg py-1 z-50">
                                            {[
                                                { label: 'Add asset', icon: Box, onClick: () => setIsCreateAssetModalOpen(true) },
                                                { label: 'Add sub-location', icon: Layers, onClick: () => setIsCreateSubLocationModalOpen(true) },
                                                { label: 'Edit location', icon: Pencil, onClick: () => setIsEditModalOpen(true) },
                                                ...(location.parentId ? [{ label: 'Remove from parent', icon: Unlink, onClick: handleUnassignLocation }] : []),
                                            ].map(item => (
                                                <button
                                                    key={item.label}
                                                    onClick={() => { setIsActionMenuOpen(false); item.onClick(); }}
                                                    className="w-full text-left px-3 py-2 text-[13px] text-foreground hover:bg-muted/50 flex items-center gap-2"
                                                >
                                                    <item.icon className="w-4 h-4 text-muted-foreground" />
                                                    {item.label}
                                                </button>
                                            ))}
                                            <div className="my-1 border-t border-border" />
                                            <button
                                                onClick={() => { setIsActionMenuOpen(false); handleDeleteLocation(); }}
                                                className="w-full text-left px-3 py-2 text-[13px] text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                                Delete location
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                <Tabs tabs={tabs} active={activeTab} onChange={setActiveTab} />
            </div>

            <div className="flex-1 overflow-auto p-6 bg-muted/20">
                {activeTab === 'overview' && (
                    <div className="space-y-5">
                        {/* Key numbers: everything here and in its sub-locations */}
                        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                            {stats.map(s => <StatTile key={s.label} {...s} />)}
                        </div>

                        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
                            <div className="xl:col-span-2 space-y-5 min-w-0">
                                <Card
                                    title="Open job cards"
                                    count={openWorkOrders.length}
                                    action={totalWorkOrders > 0 && <LinkButton onClick={() => setActiveTab('work-orders')}>View all</LinkButton>}
                                >
                                    {openWorkOrders.length > 0
                                        ? workOrderTable(openWorkOrders.slice(0, OVERVIEW_ROWS))
                                        : <Empty>No open job cards here or in its sub-locations.</Empty>}
                                </Card>

                                <section id="sub-locations">
                                    <Card
                                        title="Sub-locations"
                                        count={children.length}
                                        action={canManageData && <AddButton onClick={() => setIsCreateSubLocationModalOpen(true)}>Add</AddButton>}
                                    >
                                        {children.length > 0 ? (
                                            <ul className="divide-y divide-border">
                                                {children.map((child: any) => (
                                                    <li key={child.id}>
                                                        <button
                                                            onClick={() => navigate(`/locations/${child.id}`)}
                                                            className="w-full flex items-center justify-between gap-4 px-5 py-2.5 hover:bg-muted/30 text-left"
                                                        >
                                                            <div className="min-w-0">
                                                                <p className="text-[13px] font-medium text-foreground truncate">{child.name}</p>
                                                                <p className="text-[12px] text-muted-foreground">
                                                                    {locationTypeLabel(child.type)}
                                                                    {typeof child._count?.assets === 'number' && ` · ${child._count.assets} asset${child._count.assets === 1 ? '' : 's'}`}
                                                                    {Boolean(child._count?.children) && ` · ${child._count.children} sub-location${child._count.children === 1 ? '' : 's'}`}
                                                                </p>
                                                            </div>
                                                            <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                                                        </button>
                                                    </li>
                                                ))}
                                            </ul>
                                        ) : (
                                            <Empty>No sub-locations inside {location.name}.</Empty>
                                        )}
                                    </Card>
                                </section>

                                <Card
                                    title="Assets"
                                    count={allAssets.length}
                                    action={
                                        <div className="flex items-center gap-3">
                                            {allAssets.length > OVERVIEW_ROWS && <LinkButton onClick={() => setActiveTab('assets')}>View all</LinkButton>}
                                            {canManageData && <AddButton onClick={() => setIsCreateAssetModalOpen(true)}>Add</AddButton>}
                                        </div>
                                    }
                                >
                                    {allAssets.length > 0
                                        ? assetTable(allAssets.slice(0, OVERVIEW_ROWS))
                                        : <Empty>No assets at {location.name} yet.</Empty>}
                                </Card>
                            </div>

                            <div className="space-y-5 min-w-0">
                                <Card title="Details">
                                    <dl className="px-5 py-2 divide-y divide-border">
                                        <DetailRow label="Type">{locationTypeLabel(location.type)}</DetailRow>
                                        <DetailRow label="Status"><StatusBadge status={location.status || 'OPERATIONAL'} /></DetailRow>
                                        <DetailRow label="Priority">
                                            {location.priority ? <PriorityBadge priority={location.priority} size="xs" /> : <NotSet />}
                                        </DetailRow>
                                        <DetailRow label="Inside">
                                            {location.parent
                                                ? <button onClick={() => navigate(`/locations/${location.parent!.id}`)} className="text-primary hover:underline">{location.parent.name}</button>
                                                : <NotSet>Top level</NotSet>}
                                        </DetailRow>
                                        <DetailRow label="Address">{location.address || <NotSet />}</DetailRow>
                                        {location.latitude != null && location.longitude != null && (
                                            <DetailRow label="Coordinates">{Number(location.latitude).toFixed(5)}, {Number(location.longitude).toFixed(5)}</DetailRow>
                                        )}
                                        {location.timezone && <DetailRow label="Time zone">{location.timezone}</DetailRow>}
                                        <DetailRow label="Created">{formatDate(location.createdAt)}</DetailRow>
                                        <DetailRow label="Last updated">{formatDate(location.updatedAt)}</DetailRow>
                                    </dl>
                                    {location.description && (
                                        <div className="px-5 py-3 border-t border-border">
                                            <p className="text-[12px] text-muted-foreground mb-1">Description</p>
                                            <p className="text-[13px] text-foreground whitespace-pre-line">{location.description}</p>
                                        </div>
                                    )}
                                </Card>

                                <Card title="Hierarchy">
                                    <ul className="px-3 py-2">
                                        {hierarchy.map(node => (
                                            <li key={node.id} style={{ paddingLeft: `${node.depth * 16}px` }}>
                                                <button
                                                    onClick={() => !node.isCurrent && navigate(`/locations/${node.id}`)}
                                                    disabled={node.isCurrent}
                                                    className={cn(
                                                        'w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-left',
                                                        node.isCurrent ? 'bg-primary/10' : 'hover:bg-muted/50'
                                                    )}
                                                >
                                                    <span className={cn('text-[13px] truncate', node.isCurrent ? 'font-semibold text-foreground' : 'text-foreground')}>
                                                        {node.name}
                                                    </span>
                                                    <span className="text-[11px] text-muted-foreground shrink-0">{locationTypeLabel(node.type)}</span>
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                </Card>

                                <Card title="People">
                                    <dl className="px-5 py-2 divide-y divide-border">
                                        <DetailRow label="Workers">{nameList(workerNames)}</DetailRow>
                                        <DetailRow label="Teams">{nameList(teamNames)}</DetailRow>
                                        <DetailRow label="Vendors">{nameList(vendorNames)}</DetailRow>
                                    </dl>
                                </Card>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'work-orders' && (
                    <Card title="Job cards" count={totalWorkOrders}>
                        {allWorkOrders.length > 0 ? (
                            <>
                                {workOrderTable(allWorkOrders)}
                                {totalWorkOrders > allWorkOrders.length && (
                                    <p className="px-5 py-3 border-t border-border text-[12px] text-muted-foreground">
                                        Showing every open job card and the {allWorkOrders.length - openWorkOrders.length} most recent finished ones.
                                    </p>
                                )}
                            </>
                        ) : (
                            <Empty>No job cards here or in its sub-locations.</Empty>
                        )}
                    </Card>
                )}

                {activeTab === 'assets' && (
                    <Card
                        title="Assets"
                        count={allAssets.length}
                        action={canManageData && <AddButton onClick={() => setIsCreateAssetModalOpen(true)}>Add asset</AddButton>}
                    >
                        {allAssets.length > 0 ? assetTable(allAssets) : <Empty>No assets at {location.name} yet.</Empty>}
                    </Card>
                )}

                {activeTab === 'files' && (
                    <Card title="Files" count={files.length}>
                        <div className="p-5 space-y-4">
                            <div
                                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                                onDragLeave={() => setIsDragging(false)}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    setIsDragging(false);
                                    const file = e.dataTransfer.files?.[0];
                                    if (file) uploadFileMutation.mutate(file);
                                }}
                                className={cn(
                                    'border border-dashed rounded-lg px-6 py-6 flex flex-col items-center gap-2 text-center',
                                    isDragging ? 'border-primary bg-primary/5' : 'border-border'
                                )}
                            >
                                <input
                                    type="file"
                                    id="location-file-input"
                                    className="hidden"
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) uploadFileMutation.mutate(file);
                                        e.target.value = '';
                                    }}
                                />
                                <button
                                    onClick={() => document.getElementById('location-file-input')?.click()}
                                    disabled={uploadFileMutation.isPending}
                                    className="px-4 py-1.5 bg-card border border-border rounded-md text-[13px] font-medium text-foreground hover:bg-muted/50"
                                >
                                    {uploadFileMutation.isPending ? 'Uploading...' : 'Upload file'}
                                </button>
                                <p className="text-[12px] text-muted-foreground">or drop a file here. Up to 20 MB.</p>
                            </div>

                            {files.length > 0 ? (
                                <ul className="divide-y divide-border border border-border rounded-lg">
                                    {files.map((file: any) => {
                                        const fileUrl = getFileUrl(file.url);
                                        const isImage = file.mimeType?.startsWith('image/');
                                        return (
                                            <li key={file.id} className="flex items-center gap-3 px-4 py-2.5">
                                                <div className="w-9 h-9 rounded-md bg-muted border border-border flex items-center justify-center overflow-hidden shrink-0">
                                                    {isImage ? <img src={fileUrl} alt="" className="w-full h-full object-cover" /> : <FileText className="w-4 h-4 text-muted-foreground" />}
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <p className="text-[13px] font-medium text-foreground truncate" title={file.filename}>{file.filename}</p>
                                                    <p className="text-[12px] text-muted-foreground">{formatBytes(file.size)} · {formatDate(file.createdAt)}</p>
                                                </div>
                                                <a
                                                    href={fileUrl}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    download
                                                    className="p-1.5 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-md"
                                                    title="Download"
                                                >
                                                    <Download className="w-4 h-4" />
                                                </a>
                                                {canManageData && (
                                                    <button
                                                        onClick={() => window.confirm(`Delete "${file.filename}"?`) && deleteFileMutation.mutate(file.id)}
                                                        disabled={deleteFileMutation.isPending}
                                                        className="p-1.5 text-muted-foreground hover:text-rose-600 hover:bg-rose-50 rounded-md"
                                                        title="Delete"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ul>
                            ) : (
                                <p className="text-center text-[13px] text-muted-foreground py-4">No files uploaded yet.</p>
                            )}
                        </div>
                    </Card>
                )}

                {activeTab === 'parts' && (
                    <Card title="Spare parts stored here" count={parts.length}>
                        {parts.length > 0 ? (
                            <div className="overflow-x-auto">
                                <table className="w-full border-collapse">
                                    <thead>
                                        <tr className="border-b border-border">
                                            <th className={th}>Part</th>
                                            <th className={th}>Part number</th>
                                            <th className={cn(th, 'text-right')}>Quantity</th>
                                            <th className={cn(th, 'text-right')}>Unit cost</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border">
                                        {parts.map((part: any) => (
                                            <tr key={part.id} onClick={() => navigate(`/inventory?id=${part.id}`)} className="hover:bg-muted/30 cursor-pointer">
                                                <td className={cn(td, 'font-medium text-foreground')}>{part.name}</td>
                                                <td className={cn(td, 'text-muted-foreground')}>{part.partNumber || '-'}</td>
                                                <td className={cn(td, 'text-right text-foreground')}>{part.quantity ?? 0}</td>
                                                <td className={cn(td, 'text-right text-foreground')}>{formatCurrency(part.cost)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <Empty>No spare parts are stored at this location.</Empty>
                        )}
                    </Card>
                )}
            </div>

            <CreateLocationModal
                isOpen={isEditModalOpen}
                onClose={() => {
                    setIsEditModalOpen(false);
                    queryClient.invalidateQueries({ queryKey: ['location', id] });
                    queryClient.invalidateQueries({ queryKey: ['locations'] });
                    queryClient.invalidateQueries({ queryKey: ['locations-paginated'] });
                    queryClient.invalidateQueries({ queryKey: ['location-breadcrumbs', id] });
                    queryClient.invalidateQueries({ queryKey: ['location-metrics', id] });
                }}
                location={location}
            />
            <CreateAssetModal
                isOpen={isCreateAssetModalOpen}
                onClose={() => {
                    setIsCreateAssetModalOpen(false);
                    queryClient.invalidateQueries({ queryKey: ['location', id] });
                    queryClient.invalidateQueries({ queryKey: ['location-metrics', id] });
                }}
                defaultLocationId={id}
            />
            <CreateWorkOrderModal
                isOpen={isCreateWorkOrderModalOpen}
                onClose={() => {
                    setIsCreateWorkOrderModalOpen(false);
                    queryClient.invalidateQueries({ queryKey: ['location', id] });
                    queryClient.invalidateQueries({ queryKey: ['location-metrics', id] });
                }}
                defaultLocationId={id}
            />
            <CreateLocationModal
                isOpen={isCreateSubLocationModalOpen}
                onClose={() => {
                    setIsCreateSubLocationModalOpen(false);
                    queryClient.invalidateQueries({ queryKey: ['location', id] });
                    queryClient.invalidateQueries({ queryKey: ['locations'] });
                    queryClient.invalidateQueries({ queryKey: ['locations-paginated'] });
                    queryClient.invalidateQueries({ queryKey: ['location-breadcrumbs', id] });
                    queryClient.invalidateQueries({ queryKey: ['location-metrics', id] });
                }}
                initialParentId={id}
            />
        </div>
    );
};
