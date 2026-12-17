import React, { useRef } from 'react';
import { 
    Camera, Barcode, DollarSign, Users, Package, Paperclip, 
    ShieldCheck, Clock, Trash2, ChevronDown, ChevronUp, Lock, 
    Globe, Upload, FileText, MapPin, Briefcase, Building2,
    Minus, Plus, ExternalLink
} from 'lucide-react';
import { cn } from '../lib/utils';
import { getAssetImageUrl } from '../lib/media';
import type { AssetHierarchyTierItem } from './CreateAssetModal';

interface SingleChildTierCardProps {
    tier: AssetHierarchyTierItem;
    idx: number;
    totalCount: number;
    primaryLocationName: string;
    locations: any[];
    users: any[];
    teams: any[];
    vendorsData: any[];
    customersData: any[];
    allCategories: any[];
    onUpdate: (updates: Partial<AssetHierarchyTierItem>) => void;
    onDelete: () => void;
    onUploadImage: (file: File) => void;
    onUploadReceipt: (file: File) => void;
    onUploadWarranty: (file: File) => void;
    onUploadFiles: (files: FileList | File[]) => void;
    onRemoveFile: (fileIdx: number) => void;
    onOpenPartsPicker: () => void;
    onOpenFilesPicker: () => void;
    onRemovePart: (partId: string) => void;
    onUpdatePartQty: (partId: string, delta: number) => void;
    onGenerateBarcode: () => void;
}

export const SingleChildTierCard: React.FC<SingleChildTierCardProps> = ({
    tier,
    idx,
    totalCount,
    primaryLocationName,
    locations,
    users,
    teams,
    vendorsData,
    customersData,
    allCategories,
    onUpdate,
    onDelete,
    onUploadImage,
    onUploadReceipt,
    onUploadWarranty,
    onUploadFiles,
    onRemoveFile,
    onOpenPartsPicker,
    onOpenFilesPicker,
    onRemovePart,
    onUpdatePartQty,
    onGenerateBarcode,
}) => {
    const levelNum = idx + 2;
    const tierTitle = 
        levelNum === 2 ? "Level 2: Child Asset (Sub-Assembly)" :
        levelNum === 3 ? "Level 3: Child Asset (Component)" :
        levelNum === 4 ? "Level 4: Child Asset (Sub-Component)" :
        `Level ${levelNum}: Child Asset`;

    const defaultPlaceholder = 
        levelNum === 2 ? "e.g. Electric Motor (Child Asset)" :
        levelNum === 3 ? "e.g. Cooling Fan (Child Asset)" :
        levelNum === 4 ? "e.g. Air Filter (Child Asset)" :
        `e.g. Child Asset Level ${levelNum}`;

    const filesInputRef = useRef<HTMLInputElement>(null);
    const activeTab = tier.activeSubTab || 'identity';

    const getTierConfiguredCount = () => {
        let count = 0;
        if (tier.brand) count++;
        if (tier.imageUrl) count++;
        if (tier.barCode) count++;
        if (tier.area) count++;
        if (tier.purchasePrice !== '') count++;
        if (tier.purchaseReceiptUrl) count++;
        if (tier.assignedToId) count++;
        if (tier.additionalWorkerIds && tier.additionalWorkerIds.length > 0) count += tier.additionalWorkerIds.length;
        if (tier.teamId) count++;
        if (tier.vendorId) count++;
        if (tier.customerId) count++;
        if (tier.warrantyExpiry) count++;
        if (tier.warrantyFileUrl) count++;
        if (tier.contactName) count++;
        if (tier.notes) count++;
        if (tier.parts && tier.parts.length > 0) count += tier.parts.length;
        if (tier.attachments && tier.attachments.length > 0) count += tier.attachments.length;
        return count;
    };

    const configuredCount = getTierConfiguredCount();
    const isLockedToParent = tier.lockLocationToParent !== false;

    return (
        <div className="relative pl-7 before:absolute before:left-3 before:top-4 before:bottom-0 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800 last:before:hidden">
            {/* Step Pill */}
            <div className={cn(
                "absolute left-0 top-3 w-6 h-6 rounded-full text-white text-[11px] font-semibold flex items-center justify-center shadow-md",
                levelNum === 2 ? "bg-blue-600" : levelNum === 3 ? "bg-amber-600" : levelNum === 4 ? "bg-purple-600" : "bg-emerald-600"
            )}>
                {levelNum}
            </div>

            <div className="p-4 bg-card border border-border rounded-xl shadow-xs space-y-3.5 transition-all">
                {/* Header row: Title + Parent Relation + Criticality + Status + Configure All Fields + Delete */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[13px] font-bold text-foreground flex items-center gap-1.5">
                            {tierTitle}
                        </span>

                        {/* Parent Machine / Tier Relationship Selector */}
                        <select
                            value={tier.parentTierIndex !== undefined ? tier.parentTierIndex : 0}
                            onChange={e => onUpdate({ parentTierIndex: Number(e.target.value) })}
                            className="h-6 px-2 bg-muted/80 hover:bg-muted border border-border/80 rounded text-[10.5px] font-semibold text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                            title="Direct parent asset in the machinery hierarchy"
                        >
                            <option value={0}>Child Asset of Level 1 (Primary Machine)</option>
                            {idx > 0 && (
                                <option value={idx}>Child Asset of Level {idx + 1}</option>
                            )}
                        </select>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                        {/* Criticality Selector */}
                        <select
                            value={tier.criticality}
                            onChange={e => onUpdate({ criticality: e.target.value as any })}
                            className="h-7 px-2 bg-muted/60 border border-border rounded-md text-[11px] font-bold text-foreground focus:outline-none cursor-pointer"
                            title="Equipment Criticality"
                        >
                            <option value="CRITICAL">🔴 Critical</option>
                            <option value="HIGH">🟠 High</option>
                            <option value="MEDIUM">🟡 Medium</option>
                            <option value="LOW">🔵 Low</option>
                        </select>

                        {/* Status Selector */}
                        <select
                            value={tier.status}
                            onChange={e => onUpdate({ status: e.target.value as any })}
                            className="h-7 px-2 bg-muted/60 border border-border rounded-md text-[11px] font-bold text-foreground focus:outline-none cursor-pointer"
                            title="Equipment Status"
                        >
                            <option value="OPERATIONAL">Operational</option>
                            <option value="DOWN">Down</option>
                            <option value="MAINTENANCE">Maintenance</option>
                            <option value="STANDBY">Standby</option>
                        </select>

                        {/* Expand / Collapse Full Details Button */}
                        <button
                            type="button"
                            onClick={() => onUpdate({ isExpanded: !tier.isExpanded })}
                            className={cn(
                                "h-7 px-2.5 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer border",
                                tier.isExpanded 
                                    ? "bg-primary text-white border-primary" 
                                    : "bg-muted/70 hover:bg-muted text-foreground border-border"
                            )}
                            title={tier.isExpanded ? "Collapse advanced configuration" : "Configure all single-asset fields for this child asset"}
                        >
                            {tier.isExpanded ? (
                                <>
                                    <ChevronUp className="w-3.5 h-3.5" />
                                    <span>Collapse</span>
                                </>
                            ) : (
                                <>
                                    <ChevronDown className="w-3.5 h-3.5" />
                                    <span>Configure All Fields</span>
                                    {configuredCount > 0 && (
                                        <span className="ml-1 px-1.5 py-0.2 rounded-full bg-primary/20 text-primary text-[11px] font-semibold">
                                            {configuredCount}
                                        </span>
                                    )}
                                </>
                            )}
                        </button>

                        {totalCount > 1 && (
                            <button
                                type="button"
                                onClick={onDelete}
                                className="p-1 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-500 rounded transition-colors cursor-pointer"
                                title="Remove this child asset"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>
                </div>

                {/* Core Row: Name (Required) */}
                <div>
                    <input
                        className={cn(
                            "w-full h-10 px-3.5 bg-muted/30 border rounded-lg text-[13px] font-medium outline-none transition-all placeholder:text-muted-foreground",
                            !tier.name.trim() 
                                ? "border-amber-300 focus:border-primary focus:bg-card" 
                                : "border-border focus:border-primary focus:bg-card"
                        )}
                        placeholder={defaultPlaceholder}
                        value={tier.name}
                        onChange={e => onUpdate({ name: e.target.value })}
                        required
                    />
                    {!tier.name.trim() && (
                        <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium mt-1">
                            Name required for this child asset
                        </p>
                    )}
                </div>

                {/* Core Row: Category, Model, Serial Number */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    <div>
                        <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                            Segment / Category
                        </label>
                        <select
                            value={tier.category}
                            onChange={e => onUpdate({ category: e.target.value })}
                            className="w-full h-8 px-2 bg-muted/40 border border-border rounded-md text-[12px] font-medium text-foreground focus:outline-none focus:border-primary cursor-pointer"
                        >
                            <option value="">Select Segment / Category</option>
                            <optgroup label="System Standard Segments (S1–S6)">
                                {allCategories.filter(c => c.isSegment && !c.isCustom).map(c => (
                                    <option key={c.id || c.name} value={c.name}>
                                        {c.name}
                                    </option>
                                ))}
                            </optgroup>
                            {allCategories.some(c => c.isSegment && c.isCustom) && (
                                <optgroup label="Customized Segments">
                                    {allCategories.filter(c => c.isSegment && c.isCustom).map(c => (
                                        <option key={c.id || c.name} value={c.name}>
                                            {c.name}
                                        </option>
                                    ))}
                                </optgroup>
                            )}
                            {allCategories.some(c => !c.isSegment) && (
                                <optgroup label="Legacy Category">
                                    {allCategories.filter(c => !c.isSegment).map(c => (
                                        <option key={c.id || c.name} value={c.name}>
                                            {c.name}
                                        </option>
                                    ))}
                                </optgroup>
                            )}
                        </select>
                    </div>

                    <div>
                        <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                            Model (Optional)
                        </label>
                        <input
                            className="w-full h-8 px-2.5 bg-muted/40 border border-border rounded-md text-[12px] font-medium outline-none focus:border-primary focus:bg-card transition-all placeholder:text-muted-foreground/60"
                            placeholder="e.g. Siemens 1LE1"
                            value={tier.model}
                            onChange={e => onUpdate({ model: e.target.value })}
                        />
                    </div>

                    <div>
                        <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                            Serial No. (Optional)
                        </label>
                        <input
                            className="w-full h-8 px-2.5 bg-muted/40 border border-border rounded-md text-[12px] font-medium outline-none focus:border-primary focus:bg-card transition-all placeholder:text-muted-foreground/60"
                            placeholder="e.g. MOT-84920"
                            value={tier.serialNumber}
                            onChange={e => onUpdate({ serialNumber: e.target.value })}
                        />
                    </div>
                </div>

                {/* Co-located vs Independent Room Control Bar */}
                <div className="p-3 bg-muted/30 border border-border/80 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[12px]">
                    <div className="flex items-center gap-2">
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={isLockedToParent}
                                onChange={e => {
                                    const checked = e.target.checked;
                                    onUpdate({
                                        lockLocationToParent: checked,
                                        locationId: checked ? '' : tier.locationId
                                    });
                                }}
                                className="w-4 h-4 rounded text-primary focus:ring-primary accent-primary cursor-pointer"
                            />
                            <span className={cn(
                                "text-[12px] font-bold flex items-center gap-1.5",
                                isLockedToParent ? "text-primary" : "text-muted-foreground"
                            )}>
                                <Lock className="w-3.5 h-3.5" />
                                Same room as parent machine
                            </span>
                        </label>

                        {isLockedToParent ? (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                                Co-located with Parent
                            </span>
                        ) : (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800 flex items-center gap-1">
                                <Globe className="w-3 h-3" />
                                Independent Room
                            </span>
                        )}
                    </div>

                    {isLockedToParent ? (
                        <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                            <span>Room: <strong className="text-foreground">{primaryLocationName}</strong> (Auto-Synced)</span>
                        </div>
                    ) : (
                        <div className="flex items-center gap-2 w-full sm:w-auto">
                            <label className="text-[11px] font-semibold text-muted-foreground shrink-0">
                                Pick Room:
                            </label>
                            <select
                                value={tier.locationId || ''}
                                onChange={e => onUpdate({ locationId: e.target.value })}
                                className="flex-1 sm:w-56 h-8 px-2 bg-card border border-border rounded-md text-[11.5px] font-semibold text-foreground focus:outline-none focus:border-primary cursor-pointer truncate"
                            >
                                <option value="">Choose room / sub-location...</option>
                                {locations.map(loc => (
                                    <option key={loc.id} value={loc.id}>
                                        {loc.name} {loc.hierarchyPath ? `(${loc.hierarchyPath})` : ''}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}
                </div>

                {/* Collapsed Chips */}
                {!tier.isExpanded && configuredCount > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                        {tier.imageUrl && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                                <Camera className="w-3 h-3" /> Image attached
                            </span>
                        )}
                        {tier.barCode && (
                            <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center gap-1">
                                <Barcode className="w-3 h-3" /> {tier.barCode}
                            </span>
                        )}
                        {tier.purchasePrice !== '' && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800 flex items-center gap-1">
                                <DollarSign className="w-3 h-3" /> ${Number(tier.purchasePrice).toLocaleString()}
                            </span>
                        )}
                        {tier.assignedToId && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 border border-purple-200 dark:border-purple-800 flex items-center gap-1">
                                <Users className="w-3 h-3" /> {users.find(u => u.userOrgId === tier.assignedToId || u.id === tier.assignedToId)?.name || 'Assigned'}
                            </span>
                        )}
                        {tier.parts.length > 0 && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center gap-1">
                                <Package className="w-3 h-3" /> {tier.parts.length} Spare Part{tier.parts.length !== 1 ? 's' : ''}
                            </span>
                        )}
                        {tier.attachments.length > 0 && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300 border border-sky-200 dark:border-sky-800 flex items-center gap-1">
                                <Paperclip className="w-3 h-3" /> {tier.attachments.length} Document{tier.attachments.length !== 1 ? 's' : ''}
                            </span>
                        )}
                        {tier.warrantyFileUrl && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300 border border-teal-200 dark:border-teal-800 flex items-center gap-1">
                                <ShieldCheck className="w-3 h-3" /> Warranty Attached
                            </span>
                        )}
                    </div>
                )}

                {/* Expanded Full Configuration Tabs */}
                {tier.isExpanded && (
                    <div className="mt-3 pt-3 border-t border-border/80 space-y-3.5 animate-in fade-in duration-150">
                        {/* Sub-Tab Navigation Pills */}
                        <div className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-border/60 scrollbar-none text-[11px] font-semibold">
                            {[
                                { id: 'identity', label: 'Identity & Image', icon: Camera },
                                { id: 'depreciation', label: 'Depreciation', icon: DollarSign },
                                { id: 'personnel', label: 'Personnel & Contacts', icon: Users },
                                { id: 'warranty', label: 'Warranty & Commercial', icon: ShieldCheck },
                                { 
                                    id: 'parts', 
                                    label: 'Parts (BOM)', 
                                    icon: Package, 
                                    badge: tier.parts.length > 0 ? tier.parts.length : undefined 
                                },
                                { 
                                    id: 'files', 
                                    label: 'Files & Blueprints', 
                                    icon: Paperclip, 
                                    badge: tier.attachments.length > 0 ? tier.attachments.length : undefined 
                                },
                                { id: 'operations', label: 'Operations & Settings', icon: Clock },
                            ].map(tab => {
                                const IconComp = tab.icon;
                                const isActive = activeTab === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => onUpdate({ activeSubTab: tab.id as any })}
                                        className={cn(
                                            "px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 shrink-0 transition-all cursor-pointer",
                                            isActive
                                                ? "bg-primary text-white shadow-xs font-bold"
                                                : "bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground"
                                        )}
                                    >
                                        <IconComp className="w-3.5 h-3.5" />
                                        <span>{tab.label}</span>
                                        {tab.badge !== undefined && (
                                            <span className={cn(
                                                "px-1.5 py-0.2 rounded-full text-[11px] font-semibold",
                                                isActive ? "bg-white/20 text-white" : "bg-primary/10 text-primary"
                                            )}>
                                                {tab.badge}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Sub-Tab 1: Identity & Image */}
                        {activeTab === 'identity' && (
                            <div className="space-y-3 pt-1">
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                    <div>
                                        <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                            Manufacturer / Brand
                                        </label>
                                        <input
                                            className="w-full h-8 px-2.5 bg-card border border-border rounded-md text-[12px] font-medium outline-none focus:border-primary"
                                            placeholder="e.g. Siemens, ABB, Fanuc"
                                            value={tier.brand}
                                            onChange={e => onUpdate({ brand: e.target.value })}
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                            Physical Area / Sub-Bay
                                        </label>
                                        <input
                                            className="w-full h-8 px-2.5 bg-card border border-border rounded-md text-[12px] font-medium outline-none focus:border-primary"
                                            placeholder="e.g. Bay 2, Cabinet A"
                                            value={tier.area}
                                            onChange={e => onUpdate({ area: e.target.value })}
                                        />
                                    </div>

                                    <div>
                                        <div className="flex items-center justify-between mb-1">
                                            <label className="text-[11px] font-semibold text-foreground/80">
                                                Barcode
                                            </label>
                                            <div className="flex gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => onUpdate({ barCode: '' })}
                                                    className="text-[11px] text-muted-foreground hover:text-foreground underline cursor-pointer"
                                                >
                                                    Clear
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={onGenerateBarcode}
                                                    className="text-[11px] text-primary font-semibold hover:underline cursor-pointer"
                                                >
                                                    Generate
                                                </button>
                                            </div>
                                        </div>
                                        <div className="relative">
                                            <Barcode className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                                            <input
                                                className="w-full h-8 pl-8 pr-2.5 bg-card border border-border rounded-md text-[12px] font-mono outline-none focus:border-primary"
                                                placeholder="SCAN OR TYPE"
                                                value={tier.barCode}
                                                onChange={e => onUpdate({ barCode: e.target.value })}
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                        Description & Functional Role
                                    </label>
                                    <textarea
                                        rows={2}
                                        className="w-full p-2.5 bg-card border border-border rounded-md text-[12px] font-medium outline-none focus:border-primary resize-none placeholder:text-muted-foreground/60"
                                        placeholder="Operational specifications, sub-assembly function or engineering notes..."
                                        value={tier.description}
                                        onChange={e => onUpdate({ description: e.target.value })}
                                    />
                                </div>

                                {/* Tier Main Image */}
                                <div>
                                    <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                        Child Asset Photo / Blueprint
                                    </label>
                                    <input
                                        type="file"
                                        id={`child-tier-img-input-${idx}`}
                                        className="hidden"
                                        accept="image/*"
                                        onChange={e => {
                                            const f = e.target.files?.[0];
                                            if (f) onUploadImage(f);
                                            e.target.value = '';
                                        }}
                                    />
                                    {tier.imageUrl ? (
                                        <div className="relative h-28 rounded-lg border border-border overflow-hidden group bg-slate-900/5">
                                            <img
                                                src={getAssetImageUrl(tier.imageUrl) || tier.imageUrl}
                                                alt={tier.name || 'Child Asset'}
                                                className="w-full h-full object-cover"
                                            />
                                            <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                                                <label
                                                    htmlFor={`child-tier-img-input-${idx}`}
                                                    className="px-3 py-1 bg-white text-slate-800 rounded-md text-[11px] font-bold cursor-pointer hover:bg-slate-100 transition-colors"
                                                >
                                                    Change
                                                </label>
                                                <button
                                                    type="button"
                                                    onClick={() => onUpdate({ imageUrl: '' })}
                                                    className="px-3 py-1 bg-red-600 text-white rounded-md text-[11px] font-bold cursor-pointer hover:bg-red-700 transition-colors"
                                                >
                                                    Remove
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <label
                                            htmlFor={`child-tier-img-input-${idx}`}
                                            className="h-20 border-2 border-dashed border-border hover:border-primary/50 hover:bg-muted/40 rounded-lg flex flex-col items-center justify-center gap-1 cursor-pointer transition-all"
                                        >
                                            <Camera className="w-5 h-5 text-muted-foreground" />
                                            <span className="text-[11px] text-muted-foreground font-medium">Click to upload photo or blueprint</span>
                                        </label>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Sub-Tab 2: Depreciation */}
                        {activeTab === 'depreciation' && (
                            <div className="space-y-3 pt-1">
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
                                    <div>
                                        <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                            Purchase Price ($)
                                        </label>
                                        <div className="relative">
                                            <DollarSign className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                                            <input
                                                type="number"
                                                min="0"
                                                step="any"
                                                className="w-full h-8 pl-8 pr-2.5 bg-card border border-border rounded-md text-[12px] font-medium outline-none focus:border-primary"
                                                placeholder="0.00"
                                                value={tier.purchasePrice}
                                                onChange={e => onUpdate({ purchasePrice: e.target.value === '' ? '' : Number(e.target.value) })}
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                            Purchase Date
                                        </label>
                                        <input
                                            type="date"
                                            className="w-full h-8 px-2.5 bg-card border border-border rounded-md text-[12px] font-medium outline-none focus:border-primary"
                                            value={tier.purchaseDate}
                                            onChange={e => onUpdate({ purchaseDate: e.target.value })}
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                            Residual Value ($)
                                        </label>
                                        <div className="relative">
                                            <DollarSign className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                                            <input
                                                type="number"
                                                min="0"
                                                step="any"
                                                className="w-full h-8 pl-8 pr-2.5 bg-card border border-border rounded-md text-[12px] font-medium outline-none focus:border-primary"
                                                placeholder="0.00"
                                                value={tier.residualValue}
                                                onChange={e => onUpdate({ residualValue: e.target.value === '' ? '' : Number(e.target.value) })}
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                            Useful Life (Years)
                                        </label>
                                        <input
                                            type="number"
                                            min="1"
                                            max="100"
                                            className="w-full h-8 px-2.5 bg-card border border-border rounded-md text-[12px] font-medium outline-none focus:border-primary"
                                            placeholder="e.g. 5"
                                            value={tier.usefulLife}
                                            onChange={e => onUpdate({ usefulLife: e.target.value === '' ? '' : Number(e.target.value) })}
                                        />
                                    </div>
                                </div>

                                {/* Purchase Receipt Upload */}
                                <div>
                                    <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                        Purchase Receipt
                                    </label>
                                    <input
                                        type="file"
                                        id={`child-receipt-input-${idx}`}
                                        className="hidden"
                                        accept=".pdf,.png,.jpg,.jpeg"
                                        onChange={e => {
                                            const f = e.target.files?.[0];
                                            if (f) onUploadReceipt(f);
                                            e.target.value = '';
                                        }}
                                    />
                                    {tier.purchaseReceiptUrl ? (
                                        <div className="flex items-center justify-between p-2.5 bg-card border border-border rounded-lg text-[12px]">
                                            <div className="flex items-center gap-2 truncate">
                                                <FileText className="w-4 h-4 text-primary shrink-0" />
                                                <span className="font-semibold text-foreground truncate">
                                                    {tier.purchaseReceiptName || 'Purchase Receipt Document'}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-1.5 shrink-0">
                                                <a
                                                    href={tier.purchaseReceiptUrl}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="p-1 hover:bg-muted text-primary rounded"
                                                    title="View Receipt"
                                                >
                                                    <ExternalLink className="w-3.5 h-3.5" />
                                                </a>
                                                <button
                                                    type="button"
                                                    onClick={() => onUpdate({ purchaseReceiptUrl: '', purchaseReceiptName: '' })}
                                                    className="p-1 hover:bg-rose-50 text-rose-500 rounded"
                                                    title="Remove Receipt"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <label
                                            htmlFor={`child-receipt-input-${idx}`}
                                            className="h-10 border border-dashed border-border hover:border-primary/50 hover:bg-muted/30 rounded-lg flex items-center justify-center gap-2 cursor-pointer transition-all text-[11px] text-muted-foreground font-semibold"
                                        >
                                            <Upload className="w-3.5 h-3.5" />
                                            <span>Attach Purchase Receipt / Invoice</span>
                                        </label>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Sub-Tab 3: Personnel & Contacts */}
                        {activeTab === 'personnel' && (
                            <div className="space-y-3 pt-1">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                    <div>
                                        <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                            Assigned Custodian (Worker)
                                        </label>
                                        <select
                                            value={tier.assignedToId}
                                            onChange={e => onUpdate({ assignedToId: e.target.value })}
                                            className="w-full h-8 px-2 bg-card border border-border rounded-md text-[12px] font-medium text-foreground focus:outline-none focus:border-primary cursor-pointer truncate"
                                        >
                                            <option value="">None (Unassigned)</option>
                                            {users.map(u => (
                                                <option key={u.id} value={u.userOrgId || u.id}>
                                                    {u.name} ({u.email})
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                            Responsible Team
                                        </label>
                                        <select
                                            value={tier.teamId}
                                            onChange={e => onUpdate({ teamId: e.target.value })}
                                            className="w-full h-8 px-2 bg-card border border-border rounded-md text-[12px] font-medium text-foreground focus:outline-none focus:border-primary cursor-pointer truncate"
                                        >
                                            <option value="">None (No Team)</option>
                                            {teams.map(t => (
                                                <option key={t.id} value={t.id}>
                                                    {t.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                {/* Emergency Contact Fields */}
                                <div>
                                    <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                        Child Asset Emergency Contact (Optional)
                                    </label>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                                        <input
                                            className="h-8 px-2.5 bg-card border border-border rounded-md text-[12px] font-medium outline-none focus:border-primary"
                                            placeholder="Contact Name"
                                            value={tier.contactName}
                                            onChange={e => onUpdate({ contactName: e.target.value })}
                                        />
                                        <input
                                            className="h-8 px-2.5 bg-card border border-border rounded-md text-[12px] font-medium outline-none focus:border-primary"
                                            placeholder="Phone Number"
                                            value={tier.contactPhone}
                                            onChange={e => onUpdate({ contactPhone: e.target.value })}
                                        />
                                        <input
                                            className="h-8 px-2.5 bg-card border border-border rounded-md text-[12px] font-medium outline-none focus:border-primary"
                                            placeholder="Role / Title"
                                            value={tier.contactRole}
                                            onChange={e => onUpdate({ contactRole: e.target.value })}
                                        />
                                        <input
                                            className="h-8 px-2.5 bg-card border border-border rounded-md text-[12px] font-medium outline-none focus:border-primary"
                                            placeholder="Email Address"
                                            value={tier.contactEmail}
                                            onChange={e => onUpdate({ contactEmail: e.target.value })}
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Sub-Tab 4: Warranty & Commercial */}
                        {activeTab === 'warranty' && (
                            <div className="space-y-3 pt-1">
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
                                    <div>
                                        <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                            Vendor / Supplier
                                        </label>
                                        <select
                                            value={tier.vendorId}
                                            onChange={e => onUpdate({ vendorId: e.target.value })}
                                            className="w-full h-8 px-2 bg-card border border-border rounded-md text-[12px] font-medium text-foreground focus:outline-none focus:border-primary cursor-pointer truncate"
                                        >
                                            <option value="">None (Internal)</option>
                                            {vendorsData.map(v => (
                                                <option key={v.id} value={v.id}>
                                                    {v.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                            Customer (Tenant)
                                        </label>
                                        <select
                                            value={tier.customerId}
                                            onChange={e => onUpdate({ customerId: e.target.value })}
                                            className="w-full h-8 px-2 bg-card border border-border rounded-md text-[12px] font-medium text-foreground focus:outline-none focus:border-primary cursor-pointer truncate"
                                        >
                                            <option value="">None</option>
                                            {customersData.map(c => (
                                                <option key={c.id} value={c.id}>
                                                    {c.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                            In-Service Date
                                        </label>
                                        <input
                                            type="date"
                                            className="w-full h-8 px-2.5 bg-card border border-border rounded-md text-[12px] font-medium outline-none focus:border-primary"
                                            value={tier.placedInServiceDate}
                                            onChange={e => onUpdate({ placedInServiceDate: e.target.value })}
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                            Warranty Expiry
                                        </label>
                                        <input
                                            type="date"
                                            className="w-full h-8 px-2.5 bg-card border border-border rounded-md text-[12px] font-medium outline-none focus:border-primary"
                                            value={tier.warrantyExpiry}
                                            onChange={e => onUpdate({ warrantyExpiry: e.target.value })}
                                        />
                                    </div>
                                </div>

                                {/* Warranty Upload */}
                                <div>
                                    <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                        Warranty Certificate
                                    </label>
                                    <input
                                        type="file"
                                        id={`child-warranty-input-${idx}`}
                                        className="hidden"
                                        accept=".pdf,.png,.jpg,.jpeg"
                                        onChange={e => {
                                            const f = e.target.files?.[0];
                                            if (f) onUploadWarranty(f);
                                            e.target.value = '';
                                        }}
                                    />
                                    {tier.warrantyFileUrl ? (
                                        <div className="flex items-center justify-between p-2.5 bg-card border border-border rounded-lg text-[12px]">
                                            <div className="flex items-center gap-2 truncate">
                                                <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" />
                                                <span className="font-semibold text-foreground truncate">
                                                    {tier.warrantyFileName || 'Warranty Certificate'}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-1.5 shrink-0">
                                                <a
                                                    href={tier.warrantyFileUrl}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="p-1 hover:bg-muted text-teal-600 rounded"
                                                    title="View Warranty"
                                                >
                                                    <ExternalLink className="w-3.5 h-3.5" />
                                                </a>
                                                <button
                                                    type="button"
                                                    onClick={() => onUpdate({ warrantyFileUrl: '', warrantyFileName: '' })}
                                                    className="p-1 hover:bg-rose-50 text-rose-500 rounded"
                                                    title="Remove Warranty"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <label
                                            htmlFor={`child-warranty-input-${idx}`}
                                            className="h-10 border border-dashed border-border hover:border-primary/50 hover:bg-muted/30 rounded-lg flex items-center justify-center gap-2 cursor-pointer transition-all text-[11px] text-muted-foreground font-semibold"
                                        >
                                            <Upload className="w-3.5 h-3.5" />
                                            <span>Attach Warranty Agreement or Certificate</span>
                                        </label>
                                    )}
                                </div>

                                <div>
                                    <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                        Commercial Notes & Terms
                                    </label>
                                    <textarea
                                        rows={2}
                                        className="w-full p-2 bg-card border border-border rounded-md text-[12px] font-medium outline-none focus:border-primary resize-none placeholder:text-muted-foreground/60"
                                        placeholder="Service contract details, SLA obligations or vendor contacts..."
                                        value={tier.notes}
                                        onChange={e => onUpdate({ notes: e.target.value })}
                                    />
                                </div>
                            </div>
                        )}

                        {/* Sub-Tab 5: Parts (BOM) */}
                        {activeTab === 'parts' && (
                            <div className="space-y-3 pt-1">
                                <div className="flex items-center justify-between">
                                    <span className="text-[12px] font-bold text-foreground">
                                        Bill of Materials (BOM) for {tierTitle}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={onOpenPartsPicker}
                                        className="px-2.5 py-1 bg-primary text-white text-[11px] font-bold rounded-lg hover:bg-primary/90 transition-colors flex items-center gap-1.5 cursor-pointer"
                                    >
                                        <Plus className="w-3 h-3" />
                                        Select Spare Parts
                                    </button>
                                </div>

                                {tier.parts.length === 0 ? (
                                    <div className="p-4 border border-dashed border-border rounded-xl text-center space-y-1 bg-muted/20">
                                        <Package className="w-5 h-5 text-muted-foreground mx-auto" />
                                        <p className="text-[11px] text-muted-foreground font-medium">No spare parts attached to this component yet.</p>
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {tier.parts.map(part => (
                                            <div
                                                key={part.partId}
                                                className="flex items-center justify-between p-2.5 bg-card border border-border rounded-lg text-[12px]"
                                            >
                                                <div className="min-w-0">
                                                    <p className="font-semibold text-foreground truncate">{part.name}</p>
                                                    <p className="text-[11px] text-muted-foreground font-mono">
                                                        {part.partNumber ? `PN: ${part.partNumber} • ` : ''}In Stock: {part.inStock ?? 0}
                                                    </p>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <div className="flex items-center border border-border rounded-md bg-muted/30">
                                                        <button
                                                            type="button"
                                                            onClick={() => onUpdatePartQty(part.partId, -1)}
                                                            className="p-1 hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                                                        >
                                                            <Minus className="w-3 h-3" />
                                                        </button>
                                                        <span className="px-2 font-mono font-bold text-[11px]">
                                                            {part.quantityNeeded || 1}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() => onUpdatePartQty(part.partId, 1)}
                                                            className="p-1 hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                                                        >
                                                            <Plus className="w-3 h-3" />
                                                        </button>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => onRemovePart(part.partId)}
                                                        className="p-1 hover:bg-rose-50 text-rose-500 rounded cursor-pointer"
                                                        title="Remove part"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Sub-Tab 6: Files & Blueprints */}
                        {activeTab === 'files' && (
                            <div className="space-y-3 pt-1">
                                <div className="flex items-center justify-between">
                                    <span className="text-[12px] font-bold text-foreground">
                                        Manuals, Schematics & Blueprints
                                    </span>
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={onOpenFilesPicker}
                                            className="px-2.5 py-1 bg-muted hover:bg-muted/80 text-foreground border border-border text-[11px] font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                                        >
                                            <Paperclip className="w-3 h-3" />
                                            Saved Files
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => filesInputRef.current?.click()}
                                            className="px-2.5 py-1 bg-primary text-white text-[11px] font-bold rounded-lg hover:bg-primary/90 transition-colors flex items-center gap-1 cursor-pointer"
                                        >
                                            <Upload className="w-3 h-3" />
                                            Upload Files
                                        </button>
                                        <input
                                            type="file"
                                            ref={filesInputRef}
                                            multiple
                                            className="hidden"
                                            onChange={e => {
                                                if (e.target.files) onUploadFiles(e.target.files);
                                                e.target.value = '';
                                            }}
                                        />
                                    </div>
                                </div>

                                {tier.attachments.length === 0 ? (
                                    <div className="p-4 border border-dashed border-border rounded-xl text-center space-y-1 bg-muted/20">
                                        <FileText className="w-5 h-5 text-muted-foreground mx-auto" />
                                        <p className="text-[11px] text-muted-foreground font-medium">No files attached to this component yet.</p>
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {tier.attachments.map((file, fileIdx) => (
                                            <div
                                                key={file.url || fileIdx}
                                                className="flex items-center justify-between p-2.5 bg-card border border-border rounded-lg text-[12px]"
                                            >
                                                <div className="flex items-center gap-2 truncate">
                                                    <FileText className="w-4 h-4 text-primary shrink-0" />
                                                    <div className="truncate">
                                                        <p className="font-semibold text-foreground truncate">{file.filename}</p>
                                                        {file.isSavedDoc && (
                                                            <span className="text-[9.5px] font-bold text-primary">Saved Doc</span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-1.5 shrink-0">
                                                    <a
                                                        href={file.url}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="p-1 hover:bg-muted text-primary rounded"
                                                        title="Open File"
                                                    >
                                                        <ExternalLink className="w-3.5 h-3.5" />
                                                    </a>
                                                    <button
                                                        type="button"
                                                        onClick={() => onRemoveFile(fileIdx)}
                                                        className="p-1 hover:bg-rose-50 text-rose-500 rounded cursor-pointer"
                                                        title="Remove File"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Sub-Tab 7: Operations & Settings */}
                        {activeTab === 'operations' && (
                            <div className="space-y-3 pt-1">
                                <label className="flex items-center gap-2.5 p-3 rounded-lg border border-border bg-muted/20 cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        checked={tier.isMobile}
                                        onChange={e => onUpdate({ isMobile: e.target.checked })}
                                        className="w-4 h-4 rounded text-primary focus:ring-primary accent-primary"
                                    />
                                    <div>
                                        <p className="text-[12px] font-bold text-foreground">Track Check In / Out</p>
                                        <p className="text-[10.5px] text-muted-foreground">Enable barcode scanner check-ins for mobile component checkout.</p>
                                    </div>
                                </label>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};
