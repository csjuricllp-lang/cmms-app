import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    X, Box, MapPin, Tag, Barcode, Cpu, User,
    ExternalLink, Loader2, ShieldAlert, Wrench, Gauge
} from 'lucide-react';
import { useAsset } from '../hooks/useData';
import { getAssetImageUrl } from '../lib/media';
import { cn } from '../lib/utils';
import { STATUS_DEFINITIONS } from './AssetStatusDropdown';

export interface RequestAssetPreviewDrawerProps {
    isOpen: boolean;
    assetId: string | null;
    initialAsset?: any | null;
    onClose: () => void;
    onOpenFullPage?: (assetId: string) => void;
    onPreviewImage?: (img: { url: string; title: string; subtitle?: string }) => void;
}

/**
 * Slide-over drawer for previewing an asset directly from the Requests table.
 */
export const RequestAssetPreviewDrawer: React.FC<RequestAssetPreviewDrawerProps> = ({
    isOpen,
    assetId,
    initialAsset,
    onClose,
    onOpenFullPage,
    onPreviewImage,
}) => {
    const { data: fetchedAsset, isLoading } = useAsset(isOpen && assetId ? assetId : undefined);

    // Guard against mocked arrays in unit tests while preferring fresh detail data.
    const resolvedFetched =
        fetchedAsset && typeof fetchedAsset === 'object' && !Array.isArray(fetchedAsset)
            ? fetchedAsset
            : null;
    const asset: any = resolvedFetched || initialAsset || null;

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    const normalizedStatus = String(asset?.status || 'OPERATIONAL').toUpperCase();
    const statusDef = STATUS_DEFINITIONS.find(s => s.value === normalizedStatus) || {
        value: normalizedStatus,
        label: normalizedStatus,
        dotColor: 'bg-slate-400',
        badgeClass: 'bg-muted text-foreground border-border',
    };

    const imageUrl = getAssetImageUrl(asset?.imageUrl);
    const categoryName = asset?.category || asset?.categoryRef?.name || 'Uncategorized';
    const locationLabel = asset?.location?.hierarchyPath || asset?.location?.name || 'Unassigned';
    const custodianName = asset?.custodian?.user?.name || asset?.assignedTo?.user?.name || 'Unassigned';

    const detailRows = [
        { label: 'Category', value: categoryName, icon: Tag },
        { label: 'Location', value: locationLabel, icon: MapPin },
        { label: 'Model', value: asset?.model || '—', icon: Cpu },
        { label: 'Brand / Make', value: asset?.brand || '—', icon: Box },
        { label: 'Serial Number', value: asset?.serialNumber || '—', icon: Barcode },
        { label: 'Barcode', value: asset?.barCode || '—', icon: Barcode },
        { label: 'Custodian', value: custodianName, icon: User },
    ];

    return (
        <AnimatePresence>
            {isOpen && assetId && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="asset-preview-drawer-title"
                    className="fixed inset-0 z-[220]"
                >
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
                    />
                    <motion.aside
                        initial={{ x: '100%' }}
                        animate={{ x: 0 }}
                        exit={{ x: '100%' }}
                        transition={{ type: 'spring', damping: 28, stiffness: 260 }}
                        className="fixed top-0 right-0 h-full w-full max-w-md bg-card border-l border-border shadow-2xl z-10 flex flex-col overflow-hidden"
                    >
                        {/* Header */}
                        <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-muted/20 shrink-0">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                                    <Box className="w-5 h-5" />
                                </div>
                                <div className="min-w-0">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-primary block">
                                        Asset Preview
                                    </span>
                                    <h3
                                        id="asset-preview-drawer-title"
                                        className="text-base font-bold text-foreground truncate"
                                    >
                                        {asset?.name || 'Loading asset...'}
                                    </h3>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={onClose}
                                aria-label="Close asset preview"
                                className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Body */}
                        <div className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar">
                            {isLoading && !asset ? (
                                <div className="py-16 flex flex-col items-center justify-center gap-3 text-muted-foreground">
                                    <Loader2 className="w-6 h-6 animate-spin text-primary" />
                                    <span className="text-xs font-semibold">Loading asset details...</span>
                                </div>
                            ) : !asset ? (
                                <div className="py-16 text-center text-sm text-muted-foreground">
                                    Asset details could not be loaded.
                                </div>
                            ) : (
                                <>
                                    {/* Asset Photo */}
                                    {imageUrl && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                onPreviewImage?.({
                                                    url: imageUrl,
                                                    title: asset.name,
                                                    subtitle: locationLabel,
                                                })
                                            }
                                            className="w-full h-44 rounded-xl overflow-hidden border border-border bg-muted/40 relative group cursor-pointer block"
                                            title="Click to inspect full image"
                                        >
                                            <img
                                                src={imageUrl}
                                                alt={asset.name}
                                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                            />
                                            {onPreviewImage && (
                                                <span className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-md bg-black/65 text-white text-[11px] font-bold opacity-0 group-hover:opacity-100 transition-opacity">
                                                    View Image
                                                </span>
                                            )}
                                        </button>
                                    )}

                                    {/* Status & Criticality */}
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="p-3.5 rounded-xl bg-muted/30 border border-border">
                                            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1.5">
                                                Status
                                            </span>
                                            <span
                                                className={cn(
                                                    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold border',
                                                    statusDef.badgeClass
                                                )}
                                            >
                                                <span className={cn('w-2 h-2 rounded-full', statusDef.dotColor)} />
                                                {statusDef.label}
                                            </span>
                                        </div>
                                        <div className="p-3.5 rounded-xl bg-muted/30 border border-border">
                                            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1.5">
                                                Criticality
                                            </span>
                                            <span className="text-xs font-bold text-foreground uppercase">
                                                {asset.criticality || 'MEDIUM'}
                                            </span>
                                        </div>
                                    </div>

                                    {asset.requiresLOTO && (
                                        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 flex items-center gap-2.5 text-xs font-bold text-rose-700 dark:text-rose-300">
                                            <ShieldAlert className="w-4 h-4 shrink-0" />
                                            <span>Lockout / Tagout (LOTO) Required</span>
                                        </div>
                                    )}

                                    {/* Specifications */}
                                    <div className="rounded-xl bg-muted/20 border border-border divide-y divide-border/60">
                                        {detailRows.map(({ label, value, icon: Icon }) => (
                                            <div key={label} className="px-4 py-2.5 flex items-center justify-between gap-4 text-xs">
                                                <span className="text-muted-foreground font-medium flex items-center gap-1.5 shrink-0">
                                                    <Icon className="w-3.5 h-3.5 text-muted-foreground/80" />
                                                    {label}
                                                </span>
                                                <span className="font-semibold text-foreground text-right truncate" title={String(value)}>
                                                    {value}
                                                </span>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Description */}
                                    {asset.description && (
                                        <div className="p-4 rounded-xl bg-muted/20 border border-border space-y-1">
                                            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                                                Description
                                            </span>
                                            <p className="text-xs text-foreground/90 leading-relaxed whitespace-pre-wrap">
                                                {asset.description}
                                            </p>
                                        </div>
                                    )}

                                    {/* Linked Counts */}
                                    {(Array.isArray(asset.workOrders) || Array.isArray(asset.meters)) && (
                                        <div className="grid grid-cols-2 gap-3 text-xs">
                                            <div className="p-3 rounded-xl bg-muted/20 border border-border flex items-center gap-2.5">
                                                <Wrench className="w-4 h-4 text-primary shrink-0" />
                                                <div>
                                                    <span className="text-[10px] text-muted-foreground font-bold uppercase block">
                                                        Recent WOs
                                                    </span>
                                                    <span className="font-bold text-foreground">
                                                        {asset.workOrders?.length ?? 0}
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="p-3 rounded-xl bg-muted/20 border border-border flex items-center gap-2.5">
                                                <Gauge className="w-4 h-4 text-primary shrink-0" />
                                                <div>
                                                    <span className="text-[10px] text-muted-foreground font-bold uppercase block">
                                                        Meters
                                                    </span>
                                                    <span className="font-bold text-foreground">
                                                        {asset.meters?.length ?? 0}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        {/* Footer */}
                        <div className="px-6 py-3.5 border-t border-border bg-muted/20 flex items-center justify-between gap-3 shrink-0">
                            <button
                                type="button"
                                onClick={onClose}
                                className="px-4 py-2 rounded-lg border border-border bg-card hover:bg-muted text-xs font-bold text-foreground transition-colors cursor-pointer"
                            >
                                Close
                            </button>
                            {onOpenFullPage && assetId && (
                                <button
                                    type="button"
                                    onClick={() => onOpenFullPage(assetId)}
                                    className="px-4 py-2 rounded-lg bg-primary hover:bg-primary/90 text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
                                >
                                    <span>Open Asset Page</span>
                                    <ExternalLink className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    </motion.aside>
                </div>
            )}
        </AnimatePresence>
    );
};

