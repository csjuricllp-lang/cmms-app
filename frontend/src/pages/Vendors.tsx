import { useMemo, useState } from 'react';
import { LayoutGrid, List, Mail, Phone, Plus, Search, Star, Trash2, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { VendorModal } from '../components/VendorModal';
import { ConfirmationModal } from '../components/ConfirmationModal';
import { Badge } from '../components/DetailPage';
import { TONES, th, td, primaryButton } from '../lib/detailPage';
import { complianceSummary, initials } from '../lib/vendors';
import { useUserRole } from '../hooks/useUserRole';
import { cn } from '../lib/utils';
import toast from 'react-hot-toast';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { MobileVendors } from './MobileVendors';

type Show = 'all' | 'favorites' | 'open' | 'compliance';
type Sort = 'name' | 'newest' | 'open';
type View = 'list' | 'grid';

const VIEW_KEY = 'providers-view';
const readView = (): View => {
    try {
        return localStorage.getItem(VIEW_KEY) === 'grid' ? 'grid' : 'list';
    } catch {
        return 'list';
    }
};

const DocumentsBadge = ({ docs }: { docs: { total: number; expired: number; expiring: number } }) =>
    docs.expired > 0 ? <Badge className={TONES.bad}>{docs.expired} expired</Badge>
        : docs.expiring > 0 ? <Badge className={TONES.warn}>{docs.expiring} expiring</Badge>
            : docs.total > 0 ? <Badge className={TONES.good}>Valid</Badge>
                : <span className="text-muted-foreground">None</span>;

// Table cells: tighter side padding than the shared style so every column fits without sideways scrolling.
const cellTh = cn(th, 'px-3');
const cellTd = cn(td, 'px-3');

const selectClass = 'h-8 px-2 text-[13px] bg-card border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-primary';

export const VendorsPage = () => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { hasPermission } = useUserRole();
    const canCreate = hasPermission('vendors.create');
    const canUpdate = hasPermission('vendors.update');
    const canDelete = hasPermission('vendors.delete');
    const [now] = useState(() => Date.now());

    const [search, setSearch] = useState('');
    const [typeFilter, setTypeFilter] = useState('ALL');
    const [show, setShow] = useState<Show>('all');
    const [sortBy, setSortBy] = useState<Sort>('name');
    const [view, setViewState] = useState<View>(readView);
    const setView = (next: View) => {
        setViewState(next);
        try {
            localStorage.setItem(VIEW_KEY, next);
        } catch {
            // Storage blocked: the choice still applies for this visit.
        }
    };
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [selectedVendorIds, setSelectedVendorIds] = useState<string[]>([]);
    const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);

    const { data: vendors = [], isLoading, isError } = useQuery<any[]>({
        queryKey: ['vendors'],
        queryFn: async () => {
            const response = await api.get('/vendors');
            return Array.isArray(response.data) ? response.data : response.data.items || [];
        },
    });

    const bulkDeleteMutation = useMutation({
        mutationFn: async (ids: string[]) => api.post('/vendors/bulk-delete', { ids }),
        onSuccess: (_res, ids) => {
            toast.success(`${ids.length} provider${ids.length === 1 ? '' : 's'} deleted`);
            queryClient.invalidateQueries({ queryKey: ['vendors'] });
            setSelectedVendorIds([]);
            setIsBulkDeleteModalOpen(false);
        },
        onError: (err: any) => toast.error(err?.response?.data?.message || 'Failed to delete providers'),
    });

    const favoriteMutation = useMutation({
        mutationFn: async ({ id, isFavorite }: { id: string; isFavorite: boolean }) => api.patch(`/vendors/${id}`, { isFavorite }),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['vendors'] }),
        onError: () => toast.error('Failed to update favourite'),
    });

    const types = useMemo(
        () => Array.from(new Set(vendors.map((v: any) => v.type).filter(Boolean))).sort() as string[],
        [vendors]
    );

    const term = search.trim().toLowerCase();
    const filteredVendors = vendors
        .filter((v: any) => {
            if (term) {
                const haystack = [
                    v.name, v.contactName, v.email, v.phone, v.address, v.type,
                    ...(v.specialties || []), ...(v.services || []),
                ].filter(Boolean).join(' ').toLowerCase();
                if (!haystack.includes(term)) return false;
            }
            if (typeFilter !== 'ALL' && (v.type || '') !== typeFilter) return false;
            if (show === 'favorites' && !v.isFavorite) return false;
            if (show === 'open' && !v.openWorkOrdersCount) return false;
            if (show === 'compliance') {
                const c = complianceSummary(v, now);
                if (!c.expired && !c.expiring) return false;
            }
            return true;
        })
        .sort((a: any, b: any) => {
            if (sortBy === 'newest') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
            if (sortBy === 'open') return (b.openWorkOrdersCount || 0) - (a.openWorkOrdersCount || 0) || a.name.localeCompare(b.name);
            return String(a.name).localeCompare(String(b.name));
        });

    const allSelected = filteredVendors.length > 0 && filteredVendors.every((v: any) => selectedVendorIds.includes(v.id));
    const toggleVendor = (id: string) =>
        setSelectedVendorIds(prev => (prev.includes(id) ? prev.filter(r => r !== id) : [...prev, id]));
    const toggleAllVendors = () =>
        setSelectedVendorIds(allSelected ? [] : filteredVendors.map((v: any) => v.id));

    const showGrid = view === 'grid' && !isLoading && !isError && filteredVendors.length > 0;

    const isFiltered = Boolean(term) || typeFilter !== 'ALL' || show !== 'all';
    const clearFilters = () => {
        setSearch('');
        setTypeFilter('ALL');
        setShow('all');
    };

    const isMobile = useMediaQuery('(max-width: 768px)');
    if (isMobile) {
        return (
            <>
                <MobileVendors
                    vendors={vendors}
                    isLoading={isLoading}
                    onSelectVendor={(vendor) => navigate(`/vendors/${vendor.id}`)}
                    onOpenCreateModal={() => setIsCreateModalOpen(true)}
                    onFavoriteToggle={(id, isFavorite) => favoriteMutation.mutate({ id, isFavorite })}
                    onContactVendor={(vendor) => navigate(`/vendors/${vendor.id}`)}
                />
                {isCreateModalOpen && (
                    <VendorModal onClose={() => setIsCreateModalOpen(false)} onSaved={(v) => v?.id && navigate(`/vendors/${v.id}`)} />
                )}
            </>
        );
    }

    return (
        <div className="flex flex-col h-full bg-background">
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-6 h-12 bg-card border-b border-border shrink-0">
                <div className="flex items-baseline gap-2">
                    <h1 className="text-[16px] font-semibold text-foreground">Providers</h1>
                    {!isLoading && <span className="text-[13px] text-muted-foreground">{vendors.length}</span>}
                </div>
                {canCreate && (
                    <button type="button" onClick={() => setIsCreateModalOpen(true)} className={cn(primaryButton, 'flex items-center gap-1.5')}>
                        <Plus className="w-3.5 h-3.5" />
                        Create Provider
                    </button>
                )}
            </div>

            {/* Toolbar */}
            <div className="flex items-center gap-2 flex-wrap px-6 py-3 bg-card border-b border-border shrink-0">
                <div className="relative w-[280px] max-w-full">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search name, contact, trade, service..."
                        className="w-full h-8 pl-8 pr-7 text-[13px] bg-card border border-border rounded-md focus:outline-none focus:ring-1 focus:ring-primary text-foreground"
                    />
                    {search && (
                        <button onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" title="Clear search">
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
                <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={selectClass} title="Type">
                    <option value="ALL">All types</option>
                    {types.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
                <select value={show} onChange={(e) => setShow(e.target.value as Show)} className={selectClass} title="Show">
                    <option value="all">All providers</option>
                    <option value="favorites">Favourites</option>
                    <option value="open">With open job cards</option>
                    <option value="compliance">Documents expired or expiring</option>
                </select>
                {isFiltered && (
                    <button onClick={clearFilters} className="h-8 px-2 text-[12px] font-medium text-primary hover:underline">Clear filters</button>
                )}
                <div className="ml-auto flex items-center gap-2">
                    <label className="text-[12px] text-muted-foreground">Sort</label>
                    <select value={sortBy} onChange={(e) => setSortBy(e.target.value as Sort)} className={selectClass}>
                        <option value="name">Name (A–Z)</option>
                        <option value="newest">Newest first</option>
                        <option value="open">Most open job cards</option>
                    </select>
                    <div className="flex items-center h-8 border border-border rounded-md overflow-hidden" role="group" aria-label="View">
                        {([['list', List, 'List view'], ['grid', LayoutGrid, 'Grid view']] as const).map(([value, Icon, label]) => (
                            <button
                                key={value}
                                type="button"
                                onClick={() => setView(value)}
                                aria-pressed={view === value}
                                title={label}
                                aria-label={label}
                                className={cn(
                                    'h-full px-2 flex items-center justify-center',
                                    value === 'grid' && 'border-l border-border',
                                    view === value ? 'bg-primary/10 text-primary' : 'bg-card text-muted-foreground hover:text-foreground hover:bg-muted/50'
                                )}
                            >
                                <Icon className="w-4 h-4" />
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Providers */}
            <div className="flex-1 overflow-auto p-6">
                {showGrid ? (
                    <>
                        {canDelete && (
                            <label className="inline-flex items-center gap-2 mb-3 text-[13px] text-muted-foreground cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    data-testid="toggle-all-button"
                                    checked={allSelected}
                                    onChange={toggleAllVendors}
                                    className="w-4 h-4 rounded border-border accent-primary cursor-pointer"
                                />
                                {allSelected ? 'Deselect all' : `Select all ${filteredVendors.length}`}
                            </label>
                        )}
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4" data-testid="providers-grid">
                            {filteredVendors.map((vendor: any) => {
                                const isSelected = selectedVendorIds.includes(vendor.id);
                                const tags = [...(vendor.specialties || []), ...(vendor.services || [])];
                                const open = vendor.openWorkOrdersCount || 0;
                                return (
                                    <div
                                        key={vendor.id}
                                        onClick={() => navigate(`/vendors/${vendor.id}`)}
                                        className={cn(
                                            'group bg-card rounded-xl border p-4 flex flex-col gap-3 cursor-pointer transition-all hover:border-primary/40 hover:shadow-sm',
                                            isSelected ? 'border-primary/60 bg-primary/5' : 'border-border'
                                        )}
                                    >
                                        <div className="flex items-start gap-3">
                                            {canDelete && (
                                                <input
                                                    type="checkbox"
                                                    data-testid={`select-vendor-checkbox-${vendor.id}`}
                                                    checked={isSelected}
                                                    onClick={(e) => e.stopPropagation()}
                                                    onChange={() => toggleVendor(vendor.id)}
                                                    className="mt-3 w-4 h-4 rounded border-border accent-primary cursor-pointer shrink-0"
                                                    aria-label={`Select ${vendor.name}`}
                                                />
                                            )}
                                            <span className="w-10 h-10 rounded-md bg-primary/10 text-primary flex items-center justify-center text-[12px] font-semibold shrink-0">
                                                {initials(vendor.name)}
                                            </span>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-[14px] font-semibold text-foreground group-hover:text-primary truncate" title={vendor.name}>{vendor.name}</p>
                                                <p className="text-[12px] text-muted-foreground truncate">{vendor.contactName || 'No contact person'}</p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    if (canUpdate) favoriteMutation.mutate({ id: vendor.id, isFavorite: !vendor.isFavorite });
                                                }}
                                                disabled={!canUpdate}
                                                className={cn('-mr-1.5 -mt-1 p-1.5 rounded-md hover:bg-muted shrink-0', vendor.isFavorite ? 'text-amber-500' : 'text-muted-foreground/50 hover:text-muted-foreground')}
                                                title={vendor.isFavorite ? 'Remove from favourites' : 'Add to favourites'}
                                            >
                                                <Star className={cn('w-4 h-4', vendor.isFavorite && 'fill-current')} />
                                            </button>
                                        </div>

                                        <div className="flex flex-wrap gap-1.5">
                                            {vendor.type && <Badge>{vendor.type}</Badge>}
                                            <Badge className={vendor.verificationStatus === 'Verified' ? TONES.good : TONES.plain}>
                                                {vendor.verificationStatus === 'Verified' ? 'Verified' : 'Not verified'}
                                            </Badge>
                                        </div>

                                        <div className="space-y-1 text-[13px] min-w-0">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <Phone className="w-3.5 h-3.5 text-primary/70 shrink-0" />
                                                {vendor.phone
                                                    ? <a href={`tel:${vendor.phone}`} onClick={(e) => e.stopPropagation()} className="text-foreground hover:text-primary truncate">{vendor.phone}</a>
                                                    : <span className="text-muted-foreground">No phone</span>}
                                            </div>
                                            <div className="flex items-center gap-2 min-w-0">
                                                <Mail className="w-3.5 h-3.5 text-primary/70 shrink-0" />
                                                {vendor.email
                                                    ? <a href={`mailto:${vendor.email}`} onClick={(e) => e.stopPropagation()} className="text-foreground hover:text-primary truncate" title={vendor.email}>{vendor.email}</a>
                                                    : <span className="text-muted-foreground">No email</span>}
                                            </div>
                                        </div>

                                        <p className="text-[12px] text-muted-foreground line-clamp-2 min-h-[2rem]" title={tags.join(', ')}>
                                            {tags.length ? tags.join(', ') : 'No trades or services listed'}
                                        </p>

                                        <div className="mt-auto pt-3 border-t border-border flex items-center justify-between gap-2 text-[12px]">
                                            <span className="text-muted-foreground whitespace-nowrap">
                                                Open job cards{' '}
                                                <span className={cn('tabular-nums', open > 0 ? 'font-semibold text-primary' : '')}>{open}</span>
                                            </span>
                                            <span className="flex items-center gap-1.5 text-muted-foreground whitespace-nowrap">
                                                Documents <DocumentsBadge docs={complianceSummary(vendor, now)} />
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </>
                ) : (
                <div className="bg-card rounded-xl border border-border overflow-hidden">
                    {isLoading ? (
                        <p className="px-5 py-10 text-center text-[13px] text-muted-foreground">Loading providers...</p>
                    ) : isError ? (
                        <p className="px-5 py-10 text-center text-[13px] text-rose-600">Couldn't load providers. Refresh the page to try again.</p>
                    ) : vendors.length === 0 ? (
                        <div className="px-5 py-12 text-center">
                            <p className="text-[14px] font-semibold text-foreground">No providers yet</p>
                            <p className="text-[13px] text-muted-foreground mt-1">Add the contractors and suppliers you work with, so you can assign them job cards and purchase orders.</p>
                            {canCreate && (
                                <button onClick={() => setIsCreateModalOpen(true)} className={cn(primaryButton, 'mt-4 inline-flex items-center gap-1.5')}>
                                    <Plus className="w-3.5 h-3.5" />
                                    Create Provider
                                </button>
                            )}
                        </div>
                    ) : filteredVendors.length === 0 ? (
                        <div className="px-5 py-12 text-center">
                            <p className="text-[13px] text-muted-foreground">No providers match these filters.</p>
                            <button onClick={clearFilters} className="mt-2 text-[13px] font-medium text-primary hover:underline">Clear filters</button>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead>
                                    <tr className="border-b border-border">
                                        {canDelete && (
                                            <th className="pl-5 pr-1 py-2 w-8 text-left">
                                                <input
                                                    type="checkbox"
                                                    data-testid="toggle-all-button"
                                                    checked={allSelected}
                                                    onChange={toggleAllVendors}
                                                    className="w-4 h-4 rounded border-border accent-primary cursor-pointer"
                                                    title={allSelected ? 'Deselect all' : 'Select all'}
                                                />
                                            </th>
                                        )}
                                        <th className={cellTh}>Provider</th>
                                        <th className={cn(cellTh, 'hidden lg:table-cell')}>Type</th>
                                        <th className={cn(cellTh, 'hidden xl:table-cell')}>Phone</th>
                                        <th className={cn(cellTh, 'hidden xl:table-cell')}>Email</th>
                                        <th className={cn(cellTh, 'hidden min-[1600px]:table-cell')}>Trades / services</th>
                                        <th className={cn(cellTh, 'text-right whitespace-normal w-[84px]')}>Open job cards</th>
                                        <th className={cellTh}>Documents</th>
                                        <th className="w-9" />
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {filteredVendors.map((vendor: any) => {
                                        const isSelected = selectedVendorIds.includes(vendor.id);
                                        const tags = [...(vendor.specialties || []), ...(vendor.services || [])];
                                        const docs = complianceSummary(vendor, now);
                                        return (
                                            <tr
                                                key={vendor.id}
                                                onClick={() => navigate(`/vendors/${vendor.id}`)}
                                                className={cn('group cursor-pointer hover:bg-muted/30', isSelected && 'bg-primary/5')}
                                            >
                                                {canDelete && (
                                                    <td className="pl-5 pr-1 py-2.5" onClick={(e) => e.stopPropagation()}>
                                                        <input
                                                            type="checkbox"
                                                            data-testid={`select-vendor-checkbox-${vendor.id}`}
                                                            checked={isSelected}
                                                            onChange={() => toggleVendor(vendor.id)}
                                                            className="w-4 h-4 rounded border-border accent-primary cursor-pointer"
                                                            aria-label={`Select ${vendor.name}`}
                                                        />
                                                    </td>
                                                )}
                                                <td className={cellTd}>
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        <span className="w-8 h-8 rounded-md bg-primary/10 text-primary flex items-center justify-center text-[11px] font-semibold shrink-0">
                                                            {initials(vendor.name)}
                                                        </span>
                                                        <div className="min-w-0">
                                                            <p className="font-medium text-foreground group-hover:text-primary truncate max-w-[190px] xl:max-w-[220px]" title={vendor.name}>{vendor.name}</p>
                                                            {vendor.contactName && <p className="text-[12px] text-muted-foreground truncate max-w-[190px] xl:max-w-[220px]">{vendor.contactName}</p>}
                                                            {/* Narrow screens: the type and phone columns are hidden, so show them here */}
                                                            {(vendor.type || vendor.phone) && (
                                                                <p className="xl:hidden text-[12px] text-muted-foreground truncate max-w-[190px] xl:max-w-[220px]">
                                                                    <span className="lg:hidden">{vendor.type}{vendor.type && vendor.phone ? ' · ' : ''}</span>{vendor.phone}
                                                                </p>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className={cn(cellTd, 'hidden lg:table-cell')}>{vendor.type ? <Badge>{vendor.type}</Badge> : <span className="text-muted-foreground">—</span>}</td>
                                                <td className={cn(cellTd, 'whitespace-nowrap hidden xl:table-cell')}>
                                                    {vendor.phone
                                                        ? <a href={`tel:${vendor.phone}`} onClick={(e) => e.stopPropagation()} className="hover:text-primary">{vendor.phone}</a>
                                                        : <span className="text-muted-foreground">—</span>}
                                                </td>
                                                <td className={cn(cellTd, 'hidden xl:table-cell')}>
                                                    {vendor.email
                                                        ? <a href={`mailto:${vendor.email}`} onClick={(e) => e.stopPropagation()} className="hover:text-primary truncate block max-w-[200px]" title={vendor.email}>{vendor.email}</a>
                                                        : <span className="text-muted-foreground">—</span>}
                                                </td>
                                                <td className={cn(cellTd, 'hidden min-[1600px]:table-cell')}>
                                                    {tags.length ? (
                                                        <span className="text-muted-foreground truncate block max-w-[170px]" title={tags.join(', ')}>{tags.join(', ')}</span>
                                                    ) : <span className="text-muted-foreground">—</span>}
                                                </td>
                                                <td className={cn(cellTd, 'text-right tabular-nums', vendor.openWorkOrdersCount > 0 ? 'font-semibold text-primary' : 'text-muted-foreground')}>
                                                    {vendor.openWorkOrdersCount || 0}
                                                </td>
                                                <td className={cellTd}>
                                                    <DocumentsBadge docs={docs} />
                                                </td>
                                                <td className="pl-1 pr-3 text-right" onClick={(e) => e.stopPropagation()}>
                                                    <button
                                                        onClick={() => canUpdate && favoriteMutation.mutate({ id: vendor.id, isFavorite: !vendor.isFavorite })}
                                                        disabled={!canUpdate}
                                                        className={cn('p-1.5 rounded-md hover:bg-muted', vendor.isFavorite ? 'text-amber-500' : 'text-muted-foreground/50 hover:text-muted-foreground')}
                                                        title={vendor.isFavorite ? 'Remove from favourites' : 'Add to favourites'}
                                                    >
                                                        <Star className={cn('w-4 h-4', vendor.isFavorite && 'fill-current')} />
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
                )}
            </div>

            {/* Selection bar */}
            {selectedVendorIds.length > 0 && (
                <div
                    data-testid="bulk-actions-dock"
                    className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[200] flex items-center gap-3 pl-4 pr-2 py-2 bg-card border border-border rounded-lg shadow-lg"
                >
                    <span className="text-[13px] font-medium text-foreground">{selectedVendorIds.length} selected</span>
                    <button
                        type="button"
                        data-testid="dock-delete-button"
                        onClick={() => setIsBulkDeleteModalOpen(true)}
                        className="h-8 px-3 flex items-center gap-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[13px] font-medium"
                    >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete selected
                    </button>
                    <button type="button" onClick={() => setSelectedVendorIds([])} className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted" title="Clear selection">
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            <ConfirmationModal
                isOpen={isBulkDeleteModalOpen}
                onClose={() => setIsBulkDeleteModalOpen(false)}
                onConfirm={() => bulkDeleteMutation.mutate(selectedVendorIds)}
                title="Delete Providers"
                message={`Delete ${selectedVendorIds.length} selected provider${selectedVendorIds.length === 1 ? '' : 's'}? They are removed from lists. Job cards and purchase orders that already name them keep their history.`}
                confirmText={bulkDeleteMutation.isPending ? 'Deleting...' : 'Delete'}
                cancelText="Cancel"
                variant="danger"
                isLoading={bulkDeleteMutation.isPending}
            />

            {isCreateModalOpen && (
                <VendorModal onClose={() => setIsCreateModalOpen(false)} onSaved={(v) => v?.id && navigate(`/vendors/${v.id}`)} />
            )}
        </div>
    );
};
