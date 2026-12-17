import React, { useState, useEffect } from 'react';
import { 
    X, 
    Loader2, 
    Plus, 
    Globe, 
    GitBranch, 
    Trash2, 
    Sparkles, 
    ChevronDown, 
    ChevronUp, 
    Building2, 
    CornerDownRight, 
    Users, 
    Briefcase, 
    FileText, 
    MapPin, 
    Layers,
    CheckCircle2,
    Unlink
} from 'lucide-react';
import { 
    useCreateLocation, 
    useUpdateLocation, 
    useCreateLocationHierarchy, 
    useLocations, 
    useUsers, 
    useTeams, 
    useVendors, 
    useCustomers 
} from '../hooks/useData';
import { toast } from 'react-hot-toast';
import { api } from '../lib/api';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { cn } from '../lib/utils';
import { isValidChildType, nextTypeBelow, typesAllowedUnder } from '../constants/locationTypes';

// Fix Leaflet's default icon path issues
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

function LocationMarker({ position, setPosition }: { position: [number, number] | null, setPosition: (pos: [number, number]) => void }) {
    useMapEvents({
        click(e) {
            setPosition([e.latlng.lat, e.latlng.lng]);
        },
    });

    return position === null ? null : (
        <Marker position={position}></Marker>
    );
}

const SectionHeader = ({ title }: { title: string }) => (
    <div className="mb-6">
        <h3 className="text-[16px] font-bold text-foreground border-b border-slate-100 pb-2">{title}</h3>
    </div>
);

const Label = ({ children, required, className }: { children: React.ReactNode, required?: boolean, className?: string }) => (
    <label className={cn("block text-[13px] font-semibold text-foreground/90 mb-1.5", className)}>
        {children} {required && <span className="text-red-500">*</span>}
    </label>
);

const Input = (props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <input
        {...props}
        className="w-full h-10 px-3 bg-card border border-border rounded-md text-[14px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all placeholder:text-slate-400"
    />
);

const Select = (props: React.SelectHTMLAttributes<HTMLSelectElement>) => (
    <select
        {...props}
        className="w-full h-10 px-3 bg-card border border-border rounded-md text-[14px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all appearance-none"
    />
);

interface HierarchyTierItem {
    id: string;
    name: string;
    type: string;
    description: string;
    address: string;
    includeMap: boolean;
    latitude: string;
    longitude: string;
    timezone: string;
    status: 'OPERATIONAL' | 'DOWN' | 'MAINTENANCE' | 'STANDBY';
    priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    workerIds: string[];
    teamIds: string[];
    vendorIds: string[];
    customerId: string;
    isExpanded?: boolean;
    activeSubTab?: 'coordinates' | 'personnel' | 'vendors' | 'notes';
}

const createEmptyChildTier = (type: string = 'BUILDING', name: string = ''): HierarchyTierItem => ({
    id: `tier-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    name,
    type,
    description: '',
    address: '',
    includeMap: false,
    latitude: '',
    longitude: '',
    timezone: 'Asia/Kolkata',
    status: 'OPERATIONAL',
    priority: 'MEDIUM',
    workerIds: [],
    teamIds: [],
    vendorIds: [],
    customerId: '',
    isExpanded: false,
    activeSubTab: 'coordinates'
});

const getTierConfiguredCount = (tier: HierarchyTierItem) => {
    let count = 0;
    if (tier.address?.trim()) count++;
    if (tier.includeMap && (tier.latitude || tier.longitude)) count++;
    if (tier.timezone && tier.timezone !== 'Asia/Kolkata') count++;
    if (tier.workerIds && tier.workerIds.length > 0) count++;
    if (tier.teamIds && tier.teamIds.length > 0) count++;
    if (tier.vendorIds && tier.vendorIds.length > 0) count++;
    if (tier.customerId) count++;
    if (tier.description?.trim()) count++;
    return count;
};

interface CreateLocationModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialParentId?: string;
    location?: any;
}

export const CreateLocationModal: React.FC<CreateLocationModalProps> = ({ isOpen, onClose, initialParentId, location }) => {
    const [formData, setFormData] = useState({
        name: '',
        address: '',
        parentId: initialParentId || '',
        type: initialParentId ? 'AREA' : 'SITE',
        description: '',
        workerIds: [] as string[],
        teamIds: [] as string[],
        vendorIds: [] as string[],
        customerId: '',
        timezone: 'Asia/Kolkata',
        latitude: '',
        longitude: '',
        includeMap: false,
        childLocationIds: [] as string[]
    });

    // Inline Child Tiers state inside Single Location mode
    const [isAddingChildTiers, setIsAddingChildTiers] = useState(false);
    const [singleChildTiers, setSingleChildTiers] = useState<HierarchyTierItem[]>([
        createEmptyChildTier('BUILDING'),
        createEmptyChildTier('FLOOR')
    ]);
    const [singleChildPathInput, setSingleChildPathInput] = useState('');

    const handleParseSingleChildPath = () => {
        if (!singleChildPathInput.trim()) return;
        const parts = singleChildPathInput
            .split(/[/\\>|]/)
            .map(s => s.trim())
            .filter(Boolean);
        if (parts.length === 0) return;

        const DEFAULT_TYPES = ['BUILDING', 'FLOOR', 'AREA', 'ROOM', 'EQUIPMENT_GROUP'];
        const newTiers: HierarchyTierItem[] = parts.map((name, idx) => ({
            ...createEmptyChildTier(DEFAULT_TYPES[Math.min(idx, DEFAULT_TYPES.length - 1)] || 'ROOM', name)
        }));
        setSingleChildTiers(newTiers);
        setSingleChildPathInput('');
        toast.success(`Loaded ${parts.length} tier levels into branch`);
    };

    const updateChildTier = (index: number, patch: Partial<HierarchyTierItem>) => {
        setSingleChildTiers(prev => {
            const next = [...prev];
            next[index] = { ...next[index], ...patch };
            return next;
        });
    };

    // Handle initialParentId updates when modal re-opens
    // Rows from the list / tree views do not carry children, workers, teams,
    // vendors or customers. Editing from them used to save empty lists, which
    // detached every child location and removed every assignment. Always load
    // the full record before the form can be saved.
    const [isLoadingDetails, setIsLoadingDetails] = useState(false);
    const [fullLocation, setFullLocation] = useState<any>(null);
    useEffect(() => {
        if (!isOpen || !location?.id) {
            setFullLocation(null);
            return;
        }
        let cancelled = false;
        setIsLoadingDetails(true);
        setFullLocation(null);
        api.get(`/locations/${location.id}`)
            .then(res => { if (!cancelled) setFullLocation(res.data); })
            .catch(() => {
                if (!cancelled) {
                    toast.error('Could not load the location details');
                    onClose();
                }
            })
            .finally(() => { if (!cancelled) setIsLoadingDetails(false); });
        return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, location?.id]);

    useEffect(() => {
        if (isOpen) {
            if (location) {
                if (!fullLocation) return;
                const location_ = fullLocation;
                const hasCoords = location_.latitude !== null && location_.latitude !== undefined;
                setFormData({
                    name: location_.name || '',
                    address: location_.address || '',
                    parentId: location_.parentId || '',
                    type: location_.type || 'SITE',
                    description: location_.description || '',
                    workerIds: location_.workers ? location_.workers.map((w: any) => w.user?.id || w.userId || w.id) : [],
                    teamIds: location_.teams ? location_.teams.map((t: any) => t.id) : [],
                    vendorIds: location_.vendors ? location_.vendors.map((v: any) => v.id) : [],
                    customerId: location_.customers && location_.customers.length > 0 ? location_.customers[0].id : '',
                    timezone: location_.timezone || 'Asia/Kolkata',
                    latitude: hasCoords ? String(location_.latitude) : '',
                    longitude: hasCoords ? String(location_.longitude) : '',
                    includeMap: hasCoords,
                    childLocationIds: location_.children ? location_.children.map((c: any) => c.id) : []
                });
            } else {
                setFormData({
                    name: '',
                    address: '',
                    parentId: initialParentId || '',
                    type: initialParentId ? 'AREA' : 'SITE',
                    description: '',
                    workerIds: [],
                    teamIds: [],
                    vendorIds: [],
                    customerId: '',
                    timezone: 'Asia/Kolkata',
                    latitude: '',
                    longitude: '',
                    includeMap: false,
                    childLocationIds: []
                });
                setIsAddingChildTiers(false);
                setSingleChildTiers([
                    createEmptyChildTier('BUILDING'),
                    createEmptyChildTier('FLOOR')
                ]);
                setSingleChildPathInput('');
            }
        }
    }, [isOpen, initialParentId, location, fullLocation]);

    const [isSubmitting, setIsSubmitting] = useState(false);
    const createLocation = useCreateLocation();
    const updateLocation = useUpdateLocation();
    const createHierarchy = useCreateLocationHierarchy();
    const { data: parentLocations } = useLocations();
    const { data: workers } = useUsers();
    const { data: teams } = useTeams();
    const { data: vendors } = useVendors();
    const { data: customers } = useCustomers();

    // Types follow the tree: a location sits below its parent, and each new
    // level below the one before it. A choice that no longer fits (after the
    // parent changes) moves to the first type allowed there.
    const parentType: string | undefined = formData.parentId
        ? (parentLocations || []).find((l: any) => l.id === formData.parentId)?.type
        : undefined;
    const ownType = formData.parentId ? formData.type : 'SITE';
    useEffect(() => {
        if (!isOpen || !formData.parentId || !parentType) return;
        if (!isValidChildType(parentType, formData.type)) {
            setFormData(prev => ({ ...prev, type: nextTypeBelow(parentType) }));
        }
    }, [isOpen, formData.parentId, formData.type, parentType]);
    useEffect(() => {
        if (!isOpen) return;
        let above = ownType;
        let changed = false;
        const fixed = singleChildTiers.map(t => {
            const type = isValidChildType(above, t.type) ? t.type : nextTypeBelow(above);
            if (type !== t.type) changed = true;
            above = type;
            return type === t.type ? t : { ...t, type };
        });
        if (changed) setSingleChildTiers(fixed);
    }, [isOpen, ownType, singleChildTiers]);

    const availableChildLocations = (parentLocations || []).filter((l: any) => {
        if (location?.id && l.id === location.id) return false;
        if (formData.parentId && l.id === formData.parentId) return false;
        if (formData.childLocationIds.includes(l.id)) return false;
        return true;
    });

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (location?.id && (isLoadingDetails || !fullLocation)) {
            toast.error('Still loading the location details, please wait');
            return;
        }
        if (!formData.name.trim()) {
            toast.error('Location name is required');
            return;
        }
        
        setIsSubmitting(true);
        try {
            const isEditing = Boolean(location?.id);
            const validChildTiers = (!isEditing && isAddingChildTiers) 
                ? singleChildTiers.filter(t => t.name && t.name.trim().length > 0) 
                : [];

            const latNum = formData.includeMap && formData.latitude ? parseFloat(formData.latitude) : undefined;
            const lngNum = formData.includeMap && formData.longitude ? parseFloat(formData.longitude) : undefined;

            const payload: any = {
                name: formData.name.trim(),
                address: formData.address ? formData.address.trim() : (isEditing ? null : undefined),
                parentId: formData.parentId ? formData.parentId.trim() : (isEditing ? null : undefined),
                type: formData.parentId ? formData.type : 'SITE',
                description: formData.description ? formData.description.trim() : (isEditing ? null : undefined),
                workerIds: formData.workerIds,
                teamIds: formData.teamIds,
                vendorIds: formData.vendorIds,
                customerId: formData.customerId ? formData.customerId : (isEditing ? null : undefined),
                timezone: formData.timezone,
                latitude: formData.includeMap ? latNum : (isEditing ? null : undefined),
                longitude: formData.includeMap ? lngNum : (isEditing ? null : undefined),
                childLocationIds: formData.childLocationIds
            };

            if (location?.id) {
                await updateLocation.mutateAsync({ id: location.id, data: payload });
                // Reparent child locations if updated
                if (formData.childLocationIds.length > 0) {
                    await Promise.all(
                        formData.childLocationIds.map(childId =>
                            updateLocation.mutateAsync({ id: childId, data: { parentId: location.id } })
                        )
                    );
                }
                toast.success('Location updated successfully');
            } else if (validChildTiers.length > 0) {
                // Multi-tier hierarchy branch creation using formData as Level 1
                const hierarchyPayload = {
                    rootParentId: formData.parentId ? formData.parentId.trim() : undefined,
                    tiers: [
                        {
                            name: formData.name.trim(),
                            type: formData.parentId ? formData.type : 'SITE',
                            description: formData.description ? formData.description.trim() : undefined,
                            address: formData.address ? formData.address.trim() : undefined,
                            latitude: formData.includeMap && formData.latitude ? parseFloat(formData.latitude) : undefined,
                            longitude: formData.includeMap && formData.longitude ? parseFloat(formData.longitude) : undefined,
                            timezone: formData.timezone,
                            status: 'OPERATIONAL',
                            priority: 'MEDIUM',
                            workerIds: formData.workerIds.length > 0 ? formData.workerIds : undefined,
                            teamIds: formData.teamIds.length > 0 ? formData.teamIds : undefined,
                            vendorIds: formData.vendorIds.length > 0 ? formData.vendorIds : undefined,
                            customerId: formData.customerId || undefined
                        },
                        ...validChildTiers.map(t => ({
                            name: t.name.trim(),
                            type: t.type || 'BUILDING',
                            description: t.description?.trim() || undefined,
                            address: t.address ? t.address.trim() : undefined,
                            latitude: t.includeMap && t.latitude ? parseFloat(t.latitude) : undefined,
                            longitude: t.includeMap && t.longitude ? parseFloat(t.longitude) : undefined,
                            timezone: t.timezone || undefined,
                            status: t.status || 'OPERATIONAL',
                            priority: t.priority || 'MEDIUM',
                            workerIds: t.workerIds && t.workerIds.length > 0 ? t.workerIds : undefined,
                            teamIds: t.teamIds && t.teamIds.length > 0 ? t.teamIds : undefined,
                            vendorIds: t.vendorIds && t.vendorIds.length > 0 ? t.vendorIds : undefined,
                            customerId: t.customerId || undefined
                        }))
                    ],
                    address: formData.address ? formData.address.trim() : undefined,
                    latitude: formData.includeMap && formData.latitude ? parseFloat(formData.latitude) : undefined,
                    longitude: formData.includeMap && formData.longitude ? parseFloat(formData.longitude) : undefined,
                    timezone: formData.timezone,
                    workerIds: formData.workerIds.length > 0 ? formData.workerIds : undefined,
                    teamIds: formData.teamIds.length > 0 ? formData.teamIds : undefined,
                    vendorIds: formData.vendorIds.length > 0 ? formData.vendorIds : undefined,
                    customerId: formData.customerId || undefined
                };

                const created = await createHierarchy.mutateAsync(hierarchyPayload);

                // If any existing child locations were selected, reparent them under the newly created root location
                if (formData.childLocationIds.length > 0 && created && created[0]?.id) {
                    await Promise.all(
                        formData.childLocationIds.map(childId =>
                            updateLocation.mutateAsync({ id: childId, data: { parentId: created[0].id } })
                        )
                    );
                }

                toast.success(`Created "${formData.name.trim()}" with ${validChildTiers.length} sub-location(s)`);
            } else {
                const newLoc = await createLocation.mutateAsync(payload);
                if (formData.childLocationIds.length > 0 && newLoc?.id) {
                    await Promise.all(
                        formData.childLocationIds.map(childId =>
                            updateLocation.mutateAsync({ id: childId, data: { parentId: newLoc.id } })
                        )
                    );
                }
                toast.success('Location created successfully');
            }
            onClose();
        } catch (error: any) {
            const serverMsg = error?.response?.data?.message;
            const fallbackMsg = location?.id ? 'Failed to update location' : 'Failed to create location';
            toast.error(typeof serverMsg === 'string' ? serverMsg : fallbackMsg);
            console.error('Location submit error:', error?.response?.data || error);
        } finally {
            setIsSubmitting(false);
        }
    };

    const COMMON_TIMEZONES = [
        { value: 'UTC', label: 'Coordinated Universal Time (UTC)' },
        { value: 'America/New_York', label: 'America - New York (EST/EDT)' },
        { value: 'America/Chicago', label: 'America - Chicago (CST/CDT)' },
        { value: 'America/Denver', label: 'America - Denver (MST/MDT)' },
        { value: 'America/Los_Angeles', label: 'America - Los Angeles (PST/PDT)' },
        { value: 'America/Sao_Paulo', label: 'America - Sao Paulo (BRT)' },
        { value: 'Europe/London', label: 'Europe - London (GMT/BST)' },
        { value: 'Europe/Paris', label: 'Europe - Paris (CET/CEST)' },
        { value: 'Europe/Moscow', label: 'Europe - Moscow (MSK)' },
        { value: 'Africa/Johannesburg', label: 'Africa - Johannesburg (SAST)' },
        { value: 'Africa/Cairo', label: 'Africa - Cairo (EET)' },
        { value: 'Asia/Kolkata', label: 'Asia - Kolkata (IST)' },
        { value: 'Asia/Dubai', label: 'Asia - Dubai (GST)' },
        { value: 'Asia/Singapore', label: 'Asia - Singapore (SGT)' },
        { value: 'Asia/Tokyo', label: 'Asia - Tokyo (JST)' },
        { value: 'Australia/Sydney', label: 'Australia - Sydney (AEST/AEDT)' },
        { value: 'Pacific/Auckland', label: 'Pacific - Auckland (NZST/NZDT)' }
    ];

    return (
        <div className="fixed inset-0 z-[100] bg-card flex flex-col animate-in slide-in-from-right duration-300">
            {/* Top Bar */}
            <header className="h-14 border-b border-slate-100 flex items-center justify-between px-4 shrink-0">
                <div className="flex items-center gap-4">
                    <button onClick={onClose} className="p-2 hover:bg-muted/50 rounded-lg transition-colors cursor-pointer">
                        <X className="w-5 h-5 text-slate-400" />
                    </button>
                    <h2 className="text-[15px] font-bold text-foreground">{location ? 'Edit Location' : 'Create Location'}</h2>
                </div>
                <div className="flex items-center gap-3">
                    <button 
                        onClick={onClose}
                        className="h-9 px-4 text-[13px] font-semibold text-slate-600 hover:text-foreground cursor-pointer"
                    >
                        Cancel
                    </button>
                    <button 
                        onClick={handleSubmit}
                        disabled={isSubmitting || createLocation.isPending || updateLocation.isPending || createHierarchy.isPending}
                        className="px-6 py-2.5 bg-primary text-white text-[13px] font-black rounded-xl shadow-xl shadow-primary/20 hover:bg-primary/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer"
                    >
                        {(isSubmitting || createLocation.isPending || updateLocation.isPending || createHierarchy.isPending) && (
                            <Loader2 className="w-4 h-4 animate-spin" />
                        )}
                        {isSubmitting || createLocation.isPending || updateLocation.isPending || createHierarchy.isPending
                            ? 'Saving...'
                            : location?.id
                            ? 'Save Changes'
                            : isAddingChildTiers && singleChildTiers.filter(t => t.name.trim()).length > 0
                            ? `Create ${1 + singleChildTiers.filter(t => t.name.trim()).length} Locations in 1 Click`
                            : 'Create Location'}
                    </button>
                </div>
            </header>
 
            {/* Scrollable Form Body */}
            <div className="flex-1 overflow-y-auto bg-slate-50/30 py-12 px-4 scroll-smooth">
                <div className="max-w-[720px] mx-auto space-y-12">
                    
                    {/* Location Information */}
                    <section>
                        <SectionHeader title="Location Information" />
                        <div className="space-y-6">
                            <div>
                                <Label required>Name</Label>
                                <Input 
                                    value={formData.name}
                                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                                />
                            </div>
                            <div>
                                <Label>Address</Label>
                                <div className="space-y-4">
                                    <Input 
                                        placeholder="Enter a location"
                                        value={formData.address}
                                        onChange={e => setFormData({ ...formData, address: e.target.value })}
                                    />
                                    <div className="flex items-center gap-2">
                                        <input 
                                            type="checkbox" 
                                            id="includeMap"
                                            checked={formData.includeMap}
                                            onChange={e => setFormData({ ...formData, includeMap: e.target.checked })}
                                            className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary cursor-pointer"
                                        />
                                        <label htmlFor="includeMap" className="text-[13px] text-slate-600 cursor-pointer">Include Map Coordinates</label>
                                    </div>
                                    {formData.includeMap && (
                                        <div className="space-y-4">
                                            <div className="grid grid-cols-2 gap-4">
                                                <div>
                                                    <Label>Latitude</Label>
                                                    <Input 
                                                        type="number"
                                                        step="any"
                                                        placeholder="e.g. 40.7128"
                                                        value={formData.latitude}
                                                        onChange={e => setFormData({ ...formData, latitude: e.target.value })}
                                                    />
                                                </div>
                                                <div>
                                                    <Label>Longitude</Label>
                                                    <Input 
                                                        type="number"
                                                        step="any"
                                                        placeholder="e.g. -74.0060"
                                                        value={formData.longitude}
                                                        onChange={e => setFormData({ ...formData, longitude: e.target.value })}
                                                    />
                                                </div>
                                            </div>
                                            <div className="relative aspect-[16/9] bg-slate-100 rounded-lg overflow-hidden border border-border group z-0">
                                                <MapContainer 
                                                    center={formData.latitude && formData.longitude ? [parseFloat(formData.latitude), parseFloat(formData.longitude)] : [40.7128, -74.0060]} 
                                                    zoom={13} 
                                                    style={{ height: '100%', width: '100%' }}
                                                >
                                                    <TileLayer
                                                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                                                    />
                                                    <LocationMarker 
                                                        position={formData.latitude && formData.longitude ? [parseFloat(formData.latitude), parseFloat(formData.longitude)] : null} 
                                                        setPosition={([lat, lng]) => {
                                                            setFormData(prev => ({ ...prev, latitude: lat.toString(), longitude: lng.toString() }));
                                                        }} 
                                                    />
                                                </MapContainer>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <Label className="mb-0">Select Parent Location</Label>
                                    {formData.parentId && (
                                        <button
                                            type="button"
                                            onClick={() => setFormData(prev => ({ ...prev, parentId: '' }))}
                                            className="text-[11px] font-bold text-amber-600 hover:text-amber-700 hover:underline flex items-center gap-1 cursor-pointer"
                                            title="Unassign from parent and make it a top-level location"
                                        >
                                            <Unlink className="w-3 h-3" /> Unassign from Parent
                                        </button>
                                    )}
                                </div>
                                <Select 
                                    value={formData.parentId}
                                    onChange={e => setFormData({ ...formData, parentId: e.target.value })}
                                >
                                    <option value="">None (Top-Level / Unassigned)</option>
                                    {(parentLocations || [])
                                        .filter(l => !location?.id || l.id !== location.id)
                                        .map(l => (
                                            <option key={l.id} value={l.id}>{l.name}</option>
                                        ))}
                                </Select>
                            </div>
                            <div>
                                <Label>Location Type</Label>
                                <Select
                                    value={ownType}
                                    disabled={!formData.parentId}
                                    onChange={e => setFormData({ ...formData, type: e.target.value })}
                                >
                                    {formData.parentId
                                        ? typesAllowedUnder(parentType).map(t => (
                                            <option key={t.value} value={t.value}>{t.label}</option>
                                        ))
                                        : <option value="SITE">Site (top level)</option>}
                                </Select>
                                <p className="mt-1 text-[11px] text-muted-foreground">
                                    {formData.parentId
                                        ? 'Only types below the parent location are offered.'
                                        : 'A top-level location is a Site. Choose a parent to pick another type.'}
                                </p>
                            </div>

                            {/* Assign Child Locations (Sub-Locations) */}
                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <Label>Assign Child Locations (Sub-Locations)</Label>
                                    {formData.childLocationIds.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setFormData(prev => ({ ...prev, childLocationIds: [] }))}
                                            className="text-[11px] font-semibold text-rose-500 hover:underline cursor-pointer"
                                        >
                                            Clear All ({formData.childLocationIds.length})
                                        </button>
                                    )}
                                </div>

                                <Select
                                    value=""
                                    onChange={e => {
                                        const selectedId = e.target.value;
                                        if (selectedId && !formData.childLocationIds.includes(selectedId)) {
                                            setFormData(prev => ({
                                                ...prev,
                                                childLocationIds: [...prev.childLocationIds, selectedId]
                                            }));
                                        }
                                    }}
                                >
                                    <option value="">+ Select child location from dropdown...</option>
                                    {availableChildLocations.map((l: any) => {
                                        const currentParentName = l.parent?.name || (l.parentId ? parentLocations?.find((p: any) => p.id === l.parentId)?.name : null);
                                        return (
                                            <option key={l.id} value={l.id}>
                                                {l.name} {currentParentName ? `(currently under: ${currentParentName})` : '(top-level)'}
                                            </option>
                                        );
                                    })}
                                </Select>

                                {formData.childLocationIds.length > 0 ? (
                                    <div className="mt-2.5 flex flex-wrap gap-1.5 p-2.5 bg-slate-50 dark:bg-muted/30 border border-border/60 rounded-lg">
                                        {formData.childLocationIds.map(childId => {
                                            const childLoc = parentLocations?.find((l: any) => l.id === childId);
                                            return (
                                                <span
                                                    key={childId}
                                                    className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 bg-white dark:bg-card border border-border text-foreground text-[12px] font-medium rounded-md shadow-xs"
                                                >
                                                    <span className="truncate max-w-[220px]">{childLoc?.name || childId}</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => setFormData(prev => ({
                                                            ...prev,
                                                            childLocationIds: prev.childLocationIds.filter(id => id !== childId)
                                                        }))}
                                                        className="p-0.5 hover:bg-slate-100 dark:hover:bg-muted text-slate-400 hover:text-red-500 rounded transition-colors cursor-pointer"
                                                        title="Remove child location"
                                                    >
                                                        <X className="w-3.5 h-3.5" />
                                                    </button>
                                                </span>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <p className="text-[11px] text-muted-foreground mt-1.5">
                                        Select existing facilities, buildings, floors, or rooms to nest beneath this location in the hierarchy.
                                    </p>
                                )}
                            </div>

                            <div>
                                <Label>Location Timezone</Label>
                                <Select 
                                    value={formData.timezone}
                                    onChange={e => setFormData({ ...formData, timezone: e.target.value })}
                                >
                                    {COMMON_TIMEZONES.map(tz => (
                                        <option key={tz.value} value={tz.value}>{tz.label}</option>
                                    ))}
                                </Select>
                            </div>
                        </div>
                    </section>

                    {/* Assigned To */}
                    <section>
                        <SectionHeader title="Assigned To" />
                        <div className="space-y-6">
                            <div>
                                <Label>Workers</Label>
                                <Select 
                                    value={formData.workerIds[0] || ''}
                                    onChange={e => setFormData({ ...formData, workerIds: e.target.value ? [e.target.value] : [] })}
                                >
                                    <option value="">Select workers</option>
                                    {workers?.map(w => (
                                        <option key={w.id} value={w.id}>{w.name}</option>
                                    ))}
                                </Select>
                            </div>
                            <div>
                                <Label>Team</Label>
                                <Select 
                                    value={formData.teamIds[0] || ''}
                                    onChange={e => setFormData({ ...formData, teamIds: e.target.value ? [e.target.value] : [] })}
                                >
                                    <option value="">Select teams</option>
                                    {teams?.map(t => (
                                        <option key={t.id} value={t.id}>{t.name}</option>
                                    ))}
                                </Select>
                            </div>
                        </div>
                    </section>

                    {/* More Information */}
                    <section>
                        <SectionHeader title="More Information" />
                        <div className="space-y-6">
                            <div>
                                <Label>Vendors</Label>
                                <Select 
                                    value={formData.vendorIds[0] || ''}
                                    onChange={e => setFormData({ ...formData, vendorIds: e.target.value ? [e.target.value] : [] })}
                                >
                                    <option value="">Select vendors</option>
                                    {vendors?.map(v => (
                                        <option key={v.id} value={v.id}>{v.name}</option>
                                    ))}
                                </Select>
                            </div>
                            <div>
                                <Label>Customers</Label>
                                <Select 
                                    value={formData.customerId}
                                    onChange={e => setFormData({ ...formData, customerId: e.target.value })}
                                >
                                    <option value="">Select customers</option>
                                    {customers?.map(c => (
                                        <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                </Select>
                            </div>
                        </div>
                    </section>

                    {/* Sub-Locations / Multi-Tier Branch (At Very Bottom) */}
                    {!location?.id && (
                        <section className="pb-12 space-y-6">
                            {/* Card matching the second uploaded image */}
                            <div className="p-5 sm:p-6 bg-[#FFF5F5] dark:bg-rose-950/20 border border-[#F3C5C5] dark:border-rose-900/40 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
                                <div className="flex items-start gap-3.5">
                                    <div className="w-11 h-11 rounded-xl bg-[#FADBD8] dark:bg-rose-900/40 text-[#C8374D] dark:text-rose-300 flex items-center justify-center shrink-0 mt-0.5">
                                        <GitBranch className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2.5 flex-wrap">
                                            <h4 className="text-[15px] font-bold text-foreground">
                                                Add Child Tiers / Multi-Level Branch
                                            </h4>
                                            <span className="text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full bg-[#FCE8E6] text-[#C8374D] dark:bg-rose-950 dark:text-rose-300 border border-[#F5B7B1] dark:border-rose-800">
                                                OPTIONAL MULTI-TIER
                                            </span>
                                        </div>
                                        <p className="text-[12px] text-muted-foreground mt-1 leading-relaxed">
                                            Automatically create and link sub-buildings, rooms, or bays beneath this location in 1 click.
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setIsAddingChildTiers(prev => !prev);
                                        if (!isAddingChildTiers && singleChildTiers.length === 0) {
                                            setSingleChildTiers([
                                                createEmptyChildTier('BUILDING'),
                                                createEmptyChildTier('FLOOR')
                                            ]);
                                        }
                                    }}
                                    className={cn(
                                        "px-5 py-2.5 rounded-xl text-[13px] font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-md shrink-0 active:scale-95",
                                        isAddingChildTiers
                                            ? "bg-slate-800 hover:bg-slate-700 text-white"
                                            : "bg-[#C8374D] hover:bg-[#b02d41] text-white"
                                    )}
                                >
                                    {isAddingChildTiers ? (
                                        <>
                                            <ChevronUp className="w-4 h-4" />
                                            <span>Hide Child Tiers</span>
                                        </>
                                    ) : (
                                        <>
                                            <Plus className="w-4 h-4" />
                                            <span>+ Add Child Tiers</span>
                                        </>
                                    )}
                                </button>
                            </div>

                            {/* Multi-Tier Equipment/Location Branch from Asset Modal (Rendered Underneath) */}
                            {isAddingChildTiers && (
                                <div className="space-y-8 animate-in fade-in duration-200 pt-2">
                                    {/* Facility Breakdown Structure (FBS) Banner */}
                                    <div className="p-4 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent border border-primary/20 rounded-2xl flex items-start gap-3.5 shadow-xs">
                                        <div className="p-2 bg-primary/10 text-primary rounded-xl shrink-0 mt-0.5">
                                            <Sparkles className="w-5 h-5" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2">
                                                <h4 className="text-[14px] font-bold text-foreground">Facility Breakdown Structure (FBS)</h4>
                                                <span className="text-[10px] uppercase font-black tracking-wider px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/25">
                                                    MULTI-TIER LINKING
                                                </span>
                                            </div>
                                            <p className="text-[12px] text-muted-foreground mt-1 leading-relaxed">
                                                Create an entire facility branch in a single click: <strong>Site / Facility → Building → Floor → Area / Zone → Room</strong>. All location levels are atomically linked and inherit timezone and parent boundaries.
                                            </p>
                                        </div>
                                    </div>

                                    {/* Fast Path Paste (Optional) */}
                                    <div className="p-3.5 bg-card border border-border rounded-xl space-y-2">
                                        <label className="block text-[12px] font-bold text-foreground/90">
                                            ⚡ Fast Path Paste (Optional)
                                        </label>
                                        <div className="flex gap-2">
                                            <input
                                                className="flex-1 h-10 px-3.5 bg-muted/30 border border-border rounded-lg text-[13px] font-medium outline-none focus:border-primary focus:bg-card transition-all placeholder:text-muted-foreground"
                                                placeholder="e.g. Building A / Floor 2 / Department B / Room 101"
                                                value={singleChildPathInput}
                                                onChange={e => setSingleChildPathInput(e.target.value)}
                                                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleParseSingleChildPath(); } }}
                                            />
                                            <button
                                                type="button"
                                                onClick={handleParseSingleChildPath}
                                                className="px-4 h-10 bg-primary/10 hover:bg-primary/20 text-primary text-[12px] font-bold rounded-lg border border-primary/25 transition-colors shrink-0 cursor-pointer"
                                            >
                                                Auto-Fill Tiers
                                            </button>
                                        </div>
                                        <span className="text-[11px] text-muted-foreground">
                                            Separate facility breakdown levels with <code className="px-1.5 py-0.5 bg-muted rounded text-[11px] font-mono">/</code> or <code className="px-1.5 py-0.5 bg-muted rounded text-[11px] font-mono">&gt;</code> to populate the chain automatically.
                                        </span>
                                    </div>

                                    {/* Hierarchy Root Starting Point */}
                                    <div>
                                        <Label required>Hierarchy Root Starting Point</Label>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-1.5 mb-3">
                                            <button
                                                type="button"
                                                onClick={() => setFormData(prev => ({ ...prev, parentId: '' }))}
                                                className={cn(
                                                    "p-3.5 rounded-xl border text-left transition-all cursor-pointer",
                                                    !formData.parentId
                                                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                                                        : "border-border bg-card hover:bg-muted/30"
                                                )}
                                            >
                                                <div className="font-bold text-[13px] text-foreground flex items-center gap-2">
                                                    <Building2 className="w-4 h-4 text-primary" />
                                                    Brand New Primary Location / Site
                                                </div>
                                                <div className="text-[11px] text-muted-foreground mt-1">
                                                    Level 1 will be created as a top-level primary facility node
                                                </div>
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (!formData.parentId && parentLocations && parentLocations.length > 0) {
                                                        setFormData(prev => ({ ...prev, parentId: parentLocations[0].id }));
                                                    }
                                                }}
                                                className={cn(
                                                    "p-3.5 rounded-xl border text-left transition-all cursor-pointer",
                                                    Boolean(formData.parentId)
                                                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                                                        : "border-border bg-card hover:bg-muted/30"
                                                )}
                                            >
                                                <div className="font-bold text-[13px] text-foreground flex items-center gap-2">
                                                    <CornerDownRight className="w-4 h-4 text-primary" />
                                                    Inside Existing Parent Location
                                                </div>
                                                <div className="text-[11px] text-muted-foreground mt-1">
                                                    Attach this sub-branch directly under an existing campus or site
                                                </div>
                                            </button>
                                        </div>

                                        {Boolean(formData.parentId) && (
                                            <div className="p-3.5 bg-muted/40 border border-border rounded-xl space-y-2 animate-in fade-in duration-150">
                                                <Label required>Select Existing Parent Location</Label>
                                                <select
                                                    value={formData.parentId}
                                                    onChange={e => setFormData(prev => ({ ...prev, parentId: e.target.value }))}
                                                    className="w-full h-10 px-3 bg-card border border-border rounded-lg text-[13px] font-semibold text-foreground focus:outline-none focus:border-primary"
                                                >
                                                    <option value="">Choose existing parent location...</option>
                                                    {(parentLocations || [])
                                                        .filter(l => !location?.id || l.id !== location.id)
                                                        .map(l => (
                                                            <option key={l.id} value={l.id}>
                                                                {l.name} {l.parent ? `(Sub of ${l.parent.name})` : '(Top-Level Site)'}
                                                            </option>
                                                        ))}
                                                </select>
                                            </div>
                                        )}
                                    </div>

                                    {/* Cascading Branch Location Levels */}
                                    <div>
                                        <div className="flex items-center justify-between mb-2">
                                            <Label required>Branch Location Levels</Label>
                                            <span className="text-[11px] text-muted-foreground font-medium">
                                                Chains top-to-bottom: Parent → Child → Sub-Child
                                            </span>
                                        </div>

                                        <div className="space-y-4">
                                            {/* Level 1: Root Location node representing the primary location configured above */}
                                            <div className="relative pl-7 before:absolute before:left-3 before:top-4 before:bottom-0 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
                                                <div className="absolute left-0 top-3 w-6 h-6 rounded-full text-white text-[11px] font-black flex items-center justify-center shadow-md bg-primary">
                                                    1
                                                </div>

                                                <div className="p-4 bg-card border border-border rounded-xl shadow-xs space-y-3.5">
                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <div className="flex items-center gap-2">
                                                            <span className="text-[13px] font-bold text-foreground flex items-center gap-1.5">
                                                                Level 1: System / Root Location
                                                            </span>
                                                            <span className="text-[10px] text-rose-600 dark:text-rose-400 font-semibold bg-rose-50 dark:bg-rose-950/50 px-2 py-0.5 rounded-full border border-rose-200 dark:border-rose-800">
                                                                Root Node
                                                            </span>
                                                        </div>

                                                        <div className="flex items-center gap-1.5">
                                                            <span className="text-[11px] text-muted-foreground font-medium bg-muted/60 px-2.5 py-1 rounded-md border border-border">
                                                                Configured in Form Above
                                                            </span>
                                                        </div>
                                                    </div>

                                                    {/* Core Name */}
                                                    <div>
                                                        <input
                                                            className={cn(
                                                                "w-full h-10 px-3.5 bg-muted/30 border rounded-lg text-[13px] font-medium outline-none transition-all placeholder:text-muted-foreground",
                                                                !formData.name.trim() 
                                                                    ? "border-amber-300 focus:border-primary focus:bg-card" 
                                                                    : "border-border focus:border-primary focus:bg-card"
                                                            )}
                                                            placeholder="e.g. Main Production Campus"
                                                            value={formData.name}
                                                            onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
                                                            required
                                                        />
                                                        {!formData.name.trim() && (
                                                            <p className="text-[10px] text-amber-600 dark:text-amber-400 font-medium mt-1">
                                                                Name required for this location tier node
                                                            </p>
                                                        )}
                                                    </div>

                                                    {/* Core Type & Address */}
                                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                                        <div>
                                                            <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                                                Location Type
                                                            </label>
                                                            <select
                                                                value={ownType}
                                                                disabled={!formData.parentId}
                                                                onChange={e => setFormData(prev => ({ ...prev, type: e.target.value }))}
                                                                className="w-full h-8 px-2 bg-muted/40 border border-border rounded-md text-[12px] font-medium text-foreground focus:outline-none focus:border-primary cursor-pointer disabled:cursor-not-allowed disabled:opacity-70"
                                                            >
                                                                {formData.parentId
                                                                    ? typesAllowedUnder(parentType).map(t => (
                                                                        <option key={t.value} value={t.value}>{t.label}</option>
                                                                    ))
                                                                    : <option value="SITE">Site (top level)</option>}
                                                            </select>
                                                        </div>

                                                        <div>
                                                            <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                                                Address (Optional)
                                                            </label>
                                                            <input
                                                                className="w-full h-8 px-2.5 bg-muted/40 border border-border rounded-md text-[12px] font-medium outline-none focus:border-primary focus:bg-card transition-all placeholder:text-muted-foreground/60"
                                                                placeholder="e.g. 100 Industrial Parkway"
                                                                value={formData.address}
                                                                onChange={e => setFormData(prev => ({ ...prev, address: e.target.value }))}
                                                            />
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Sub-Location Levels (Level 2, Level 3...) */}
                                            {singleChildTiers.map((tier, idx) => {
                                                const levelNum = idx + 2;
                                                const tierTitle = 
                                                    levelNum === 2 ? "Level 2: Sub-Location / Building" :
                                                    levelNum === 3 ? "Level 3: Sub-Location / Floor" :
                                                    levelNum === 4 ? "Level 4: Sub-Location / Room" :
                                                    `Level ${levelNum}: Sub-Location`;

                                                const defaultPlaceholder = 
                                                    levelNum === 2 ? "e.g. Building A - Production Wing" :
                                                    levelNum === 3 ? "e.g. 2nd Floor Assembly Cleanroom" :
                                                    levelNum === 4 ? "e.g. CNC Bay 104" :
                                                    `e.g. Sub-Location Level ${levelNum}`;

                                                const configuredCount = getTierConfiguredCount(tier);
                                                const activeTab = tier.activeSubTab || 'coordinates';

                                                return (
                                                    <div
                                                        key={tier.id || idx}
                                                        className="relative pl-7 before:absolute before:left-3 before:top-4 before:bottom-0 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800 last:before:hidden"
                                                    >
                                                        {/* Step Pill */}
                                                        <div className={cn(
                                                            "absolute left-0 top-3 w-6 h-6 rounded-full text-white text-[11px] font-black flex items-center justify-center shadow-md",
                                                            levelNum === 2 ? "bg-blue-600" : levelNum === 3 ? "bg-amber-600" : levelNum === 4 ? "bg-purple-600" : "bg-emerald-600"
                                                        )}>
                                                            {levelNum}
                                                        </div>

                                                        <div className="p-4 bg-card border border-border rounded-xl shadow-xs space-y-3.5 transition-all">
                                                            {/* Header row: Title + Priority + Status + Configure All Fields + Delete */}
                                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                                <div className="flex items-center gap-2">
                                                                    <span className="text-[13px] font-bold text-foreground flex items-center gap-1.5">
                                                                        {tierTitle}
                                                                    </span>
                                                                    <span className="text-[10px] text-muted-foreground font-medium bg-muted px-1.5 py-0.5 rounded">
                                                                        Child of Level {levelNum - 1}
                                                                    </span>
                                                                </div>

                                                                <div className="flex items-center gap-1.5">
                                                                    {/* Priority Selector */}
                                                                    <select
                                                                        value={tier.priority || 'MEDIUM'}
                                                                        onChange={e => updateChildTier(idx, { priority: e.target.value as any })}
                                                                        className="h-7 px-2 bg-muted/60 border border-border rounded-md text-[11px] font-bold text-foreground focus:outline-none cursor-pointer"
                                                                        title="Location Priority"
                                                                    >
                                                                        <option value="CRITICAL">🔴 Critical</option>
                                                                        <option value="HIGH">🟠 High</option>
                                                                        <option value="MEDIUM">🟡 Medium</option>
                                                                        <option value="LOW">🔵 Low</option>
                                                                    </select>

                                                                    {/* Status Selector */}
                                                                    <select
                                                                        value={tier.status || 'OPERATIONAL'}
                                                                        onChange={e => updateChildTier(idx, { status: e.target.value as any })}
                                                                        className="h-7 px-2 bg-muted/60 border border-border rounded-md text-[11px] font-bold text-foreground focus:outline-none cursor-pointer"
                                                                        title="Location Status"
                                                                    >
                                                                        <option value="OPERATIONAL">Operational</option>
                                                                        <option value="DOWN">Down</option>
                                                                        <option value="MAINTENANCE">Maintenance</option>
                                                                        <option value="STANDBY">Standby</option>
                                                                    </select>

                                                                    {/* Expand / Collapse Full Details Button */}
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => updateChildTier(idx, { isExpanded: !tier.isExpanded })}
                                                                        className={cn(
                                                                            "h-7 px-2.5 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer border",
                                                                            tier.isExpanded 
                                                                                ? "bg-primary text-white border-primary" 
                                                                                : "bg-muted/70 hover:bg-muted text-foreground border-border"
                                                                        )}
                                                                        title={tier.isExpanded ? "Collapse advanced configuration" : "Configure all location fields for this level"}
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
                                                                                    <span className="ml-1 px-1.5 py-0.2 rounded-full bg-primary/20 text-primary text-[10px] font-black">
                                                                                        {configuredCount}
                                                                                    </span>
                                                                                )}
                                                                            </>
                                                                        )}
                                                                    </button>

                                                                    {singleChildTiers.length > 1 && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => {
                                                                                setSingleChildTiers(singleChildTiers.filter((_, i) => i !== idx));
                                                                            }}
                                                                            className="p-1 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-500 rounded transition-colors cursor-pointer"
                                                                            title="Remove this level"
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
                                                                    onChange={e => updateChildTier(idx, { name: e.target.value })}
                                                                    required
                                                                />
                                                                {!tier.name.trim() && (
                                                                    <p className="text-[10px] text-amber-600 dark:text-amber-400 font-medium mt-1">
                                                                        Name required for this location tier node
                                                                    </p>
                                                                )}
                                                            </div>

                                                            {/* Core Row: Type & Address */}
                                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                                                <div>
                                                                    <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                                                        Location Type
                                                                    </label>
                                                                    <select
                                                                        value={tier.type}
                                                                        onChange={e => updateChildTier(idx, { type: e.target.value })}
                                                                        className="w-full h-8 px-2 bg-muted/40 border border-border rounded-md text-[12px] font-medium text-foreground focus:outline-none focus:border-primary cursor-pointer"
                                                                    >
                                                                        {typesAllowedUnder(idx === 0 ? ownType : singleChildTiers[idx - 1].type).map(t => (
                                                                            <option key={t.value} value={t.value}>{t.label}</option>
                                                                        ))}
                                                                    </select>
                                                                </div>

                                                                <div>
                                                                    <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                                                        Address (Optional)
                                                                    </label>
                                                                    <input
                                                                        className="w-full h-8 px-2.5 bg-muted/40 border border-border rounded-md text-[12px] font-medium outline-none focus:border-primary focus:bg-card transition-all placeholder:text-muted-foreground/60"
                                                                        placeholder="e.g. Wing B, North Side"
                                                                        value={tier.address}
                                                                        onChange={e => updateChildTier(idx, { address: e.target.value })}
                                                                    />
                                                                </div>
                                                            </div>

                                                            {/* Mini Summary Chips when collapsed */}
                                                            {!tier.isExpanded && configuredCount > 0 && (
                                                                <div className="flex flex-wrap gap-1.5 pt-1">
                                                                    {tier.includeMap && (
                                                                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                                                                            <MapPin className="w-3 h-3" /> Map Coordinates Set
                                                                        </span>
                                                                    )}
                                                                    {tier.workerIds.length > 0 && (
                                                                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 border border-purple-200 dark:border-purple-800 flex items-center gap-1">
                                                                            <Users className="w-3 h-3" /> Worker Assigned
                                                                        </span>
                                                                    )}
                                                                    {tier.teamIds.length > 0 && (
                                                                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800 flex items-center gap-1">
                                                                            <Users className="w-3 h-3" /> Team Assigned
                                                                        </span>
                                                                    )}
                                                                    {tier.vendorIds.length > 0 && (
                                                                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center gap-1">
                                                                            <Briefcase className="w-3 h-3" /> Vendor Assigned
                                                                        </span>
                                                                    )}
                                                                    {tier.customerId && (
                                                                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300 border border-sky-200 dark:border-sky-800 flex items-center gap-1">
                                                                            <Building2 className="w-3 h-3" /> Customer Assigned
                                                                        </span>
                                                                    )}
                                                                    {tier.description && (
                                                                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center gap-1">
                                                                            <FileText className="w-3 h-3" /> Notes Added
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            )}

                                                            {/* Expanded Sub-Tabs Configuration */}
                                                            {tier.isExpanded && (
                                                                <div className="mt-3 pt-3 border-t border-border/80 space-y-3.5 animate-in fade-in duration-150">
                                                                    {/* Sub-Tab Navigation Pills */}
                                                                    <div className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-border/60 scrollbar-none text-[11px] font-semibold">
                                                                        {[
                                                                            { id: 'coordinates', label: 'Coordinates & Timezone', icon: Globe },
                                                                            { id: 'personnel', label: 'Personnel & Team', icon: Users, badge: (tier.workerIds.length + tier.teamIds.length) || undefined },
                                                                            { id: 'vendors', label: 'Vendors & Customers', icon: Briefcase, badge: (tier.vendorIds.length + (tier.customerId ? 1 : 0)) || undefined },
                                                                            { id: 'notes', label: 'Notes & Description', icon: FileText, badge: tier.description ? '1' : undefined }
                                                                        ].map(tab => {
                                                                            const Icon = tab.icon;
                                                                            const isActive = activeTab === tab.id;
                                                                            return (
                                                                                <button
                                                                                    key={tab.id}
                                                                                    type="button"
                                                                                    onClick={() => updateChildTier(idx, { activeSubTab: tab.id as any })}
                                                                                    className={cn(
                                                                                        "px-3 py-1.5 rounded-lg flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer",
                                                                                        isActive 
                                                                                            ? "bg-primary text-white shadow-xs font-bold" 
                                                                                            : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                                                                                    )}
                                                                                >
                                                                                    <Icon className="w-3.5 h-3.5" />
                                                                                    <span>{tab.label}</span>
                                                                                    {tab.badge && (
                                                                                        <span className={cn(
                                                                                            "ml-0.5 px-1.5 py-0.2 rounded-full text-[9px] font-black",
                                                                                            isActive ? "bg-white/25 text-white" : "bg-primary/10 text-primary"
                                                                                        )}>
                                                                                            {tab.badge}
                                                                                        </span>
                                                                                    )}
                                                                                </button>
                                                                            );
                                                                        })}
                                                                    </div>

                                                                    {/* Tab 1: Coordinates & Timezone */}
                                                                    {activeTab === 'coordinates' && (
                                                                        <div className="space-y-3 pt-1">
                                                                            <div className="flex items-center gap-2">
                                                                                <input 
                                                                                    type="checkbox" 
                                                                                    id={`tier-map-${idx}`}
                                                                                    checked={tier.includeMap}
                                                                                    onChange={e => updateChildTier(idx, { includeMap: e.target.checked })}
                                                                                    className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary cursor-pointer"
                                                                                />
                                                                                <label htmlFor={`tier-map-${idx}`} className="text-[12px] font-semibold text-foreground cursor-pointer">
                                                                                    Include GPS Coordinates for this Sub-Location
                                                                                </label>
                                                                            </div>

                                                                            {tier.includeMap && (
                                                                                <div className="grid grid-cols-2 gap-3 pt-1 animate-in fade-in duration-150">
                                                                                    <div>
                                                                                        <label className="block text-[10px] font-bold text-muted-foreground uppercase mb-1">
                                                                                            Latitude
                                                                                        </label>
                                                                                        <input 
                                                                                            type="number"
                                                                                            step="any"
                                                                                            placeholder="e.g. 40.7128"
                                                                                            value={tier.latitude}
                                                                                            onChange={e => updateChildTier(idx, { latitude: e.target.value })}
                                                                                            className="w-full h-8 px-2.5 bg-muted/30 border border-border rounded-md text-[12px] font-mono outline-none focus:border-primary"
                                                                                        />
                                                                                    </div>
                                                                                    <div>
                                                                                        <label className="block text-[10px] font-bold text-muted-foreground uppercase mb-1">
                                                                                            Longitude
                                                                                        </label>
                                                                                        <input 
                                                                                            type="number"
                                                                                            step="any"
                                                                                            placeholder="e.g. -74.0060"
                                                                                            value={tier.longitude}
                                                                                            onChange={e => updateChildTier(idx, { longitude: e.target.value })}
                                                                                            className="w-full h-8 px-2.5 bg-muted/30 border border-border rounded-md text-[12px] font-mono outline-none focus:border-primary"
                                                                                        />
                                                                                    </div>
                                                                                </div>
                                                                            )}

                                                                            <div>
                                                                                <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                                                                    Sub-Location Timezone
                                                                                </label>
                                                                                <select 
                                                                                    value={tier.timezone}
                                                                                    onChange={e => updateChildTier(idx, { timezone: e.target.value })}
                                                                                    className="w-full h-8 px-2 bg-muted/40 border border-border rounded-md text-[12px] font-medium text-foreground focus:outline-none focus:border-primary cursor-pointer"
                                                                                >
                                                                                    {COMMON_TIMEZONES.map(tz => (
                                                                                        <option key={tz.value} value={tz.value}>{tz.label}</option>
                                                                                    ))}
                                                                                </select>
                                                                            </div>
                                                                        </div>
                                                                    )}

                                                                    {/* Tab 2: Personnel & Team */}
                                                                    {activeTab === 'personnel' && (
                                                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                                                                            <div>
                                                                                <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                                                                    Assigned Workers
                                                                                </label>
                                                                                <select 
                                                                                    value={tier.workerIds[0] || ''}
                                                                                    onChange={e => updateChildTier(idx, { workerIds: e.target.value ? [e.target.value] : [] })}
                                                                                    className="w-full h-8 px-2 bg-muted/40 border border-border rounded-md text-[12px] font-medium text-foreground focus:outline-none focus:border-primary cursor-pointer"
                                                                                >
                                                                                    <option value="">Inherit from parent (or select worker)</option>
                                                                                    {workers?.map(w => (
                                                                                        <option key={w.id} value={w.id}>{w.name}</option>
                                                                                    ))}
                                                                                </select>
                                                                            </div>

                                                                            <div>
                                                                                <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                                                                    Assigned Team
                                                                                </label>
                                                                                <select 
                                                                                    value={tier.teamIds[0] || ''}
                                                                                    onChange={e => updateChildTier(idx, { teamIds: e.target.value ? [e.target.value] : [] })}
                                                                                    className="w-full h-8 px-2 bg-muted/40 border border-border rounded-md text-[12px] font-medium text-foreground focus:outline-none focus:border-primary cursor-pointer"
                                                                                >
                                                                                    <option value="">Inherit from parent (or select team)</option>
                                                                                    {teams?.map(t => (
                                                                                        <option key={t.id} value={t.id}>{t.name}</option>
                                                                                    ))}
                                                                                </select>
                                                                            </div>
                                                                        </div>
                                                                    )}

                                                                    {/* Tab 3: Vendors & Customers */}
                                                                    {activeTab === 'vendors' && (
                                                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                                                                            <div>
                                                                                <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                                                                    Servicing Vendor
                                                                                </label>
                                                                                <select 
                                                                                    value={tier.vendorIds[0] || ''}
                                                                                    onChange={e => updateChildTier(idx, { vendorIds: e.target.value ? [e.target.value] : [] })}
                                                                                    className="w-full h-8 px-2 bg-muted/40 border border-border rounded-md text-[12px] font-medium text-foreground focus:outline-none focus:border-primary cursor-pointer"
                                                                                >
                                                                                    <option value="">Inherit from parent (or select vendor)</option>
                                                                                    {vendors?.map(v => (
                                                                                        <option key={v.id} value={v.id}>{v.name}</option>
                                                                                    ))}
                                                                                </select>
                                                                            </div>

                                                                            <div>
                                                                                <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                                                                    Associated Customer
                                                                                </label>
                                                                                <select 
                                                                                    value={tier.customerId || ''}
                                                                                    onChange={e => updateChildTier(idx, { customerId: e.target.value })}
                                                                                    className="w-full h-8 px-2 bg-muted/40 border border-border rounded-md text-[12px] font-medium text-foreground focus:outline-none focus:border-primary cursor-pointer"
                                                                                >
                                                                                    <option value="">Inherit from parent (or select customer)</option>
                                                                                    {customers?.map(c => (
                                                                                        <option key={c.id} value={c.id}>{c.name}</option>
                                                                                    ))}
                                                                                </select>
                                                                            </div>
                                                                        </div>
                                                                    )}

                                                                    {/* Tab 4: Notes & Description */}
                                                                    {activeTab === 'notes' && (
                                                                        <div className="space-y-2 pt-1">
                                                                            <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                                                                Description & Access Notes
                                                                            </label>
                                                                            <textarea
                                                                                rows={2}
                                                                                placeholder="Key card access required, safety guidelines, cleanroom protocols..."
                                                                                value={tier.description}
                                                                                onChange={e => updateChildTier(idx, { description: e.target.value })}
                                                                                className="w-full px-3 py-2 bg-muted/30 border border-border rounded-lg text-[12px] font-medium outline-none focus:border-primary transition-all placeholder:text-muted-foreground/60 resize-none"
                                                                            />
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>

                                        {/* Add Sub-Location Level Button */}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const last = singleChildTiers[singleChildTiers.length - 1];
                                                const nextType = nextTypeBelow(last ? last.type : ownType);
                                                setSingleChildTiers([
                                                    ...singleChildTiers,
                                                    createEmptyChildTier(nextType)
                                                ]);
                                            }}
                                            className="w-full mt-4 py-2.5 border border-dashed border-primary/40 hover:border-primary text-primary rounded-xl text-[12px] font-bold flex items-center justify-center gap-2 transition-all cursor-pointer bg-primary/[0.03] hover:bg-primary/5 active:scale-[0.99]"
                                        >
                                            <Plus className="w-4 h-4" />
                                            + Add Sub-Location Level (Level {singleChildTiers.length + 2})
                                        </button>

                                        {/* Live Hierarchy Preview in Dark Terminal Style */}
                                        <div className="mt-4 p-4 bg-slate-900 text-slate-100 rounded-xl space-y-2 shadow-inner border border-slate-800">
                                            <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                                                <div className="flex items-center gap-1.5">
                                                    <Layers className="w-3.5 h-3.5 text-primary" />
                                                    <span>Live Hierarchy Preview</span>
                                                </div>
                                                <span className="bg-slate-800 text-slate-300 px-2 py-0.5 rounded text-[10px]">
                                                    {1 + singleChildTiers.filter(t => t.name.trim()).length} Tier Level{1 + singleChildTiers.filter(t => t.name.trim()).length !== 1 ? 's' : ''} Linked
                                                </span>
                                            </div>
                                            <div className="space-y-1.5 font-mono text-[12px] pt-1">
                                                <div className="text-rose-400 font-semibold flex items-center gap-1.5">
                                                    <span>🏛️ {formData.name.trim() || '<Root Location Name>'}</span>
                                                    <span className="text-[10px] text-rose-500 font-sans uppercase">({formData.parentId ? formData.type : 'SITE'}) - Level 1</span>
                                                </div>
                                                {singleChildTiers.map((tier, idx) => {
                                                    const indent = idx + 1;
                                                    const prefix = '└── '.padStart(indent * 4, ' ');
                                                    const icon = tier.type === 'BUILDING' ? '🏢' : tier.type === 'FLOOR' ? '📍' : tier.type === 'ROOM' ? '🚪' : '⚙️';
                                                    return (
                                                        <div key={idx} className="flex items-center gap-1.5 text-slate-200">
                                                            <span className="text-slate-600 whitespace-pre">{prefix}</span>
                                                            <span>{icon} {tier.name.trim() || `<Level ${idx + 2} Name>`}</span>
                                                            <span className="text-[10px] text-slate-400 font-sans uppercase">({tier.type})</span>
                                                            <span className="text-[10px] text-slate-500 font-sans">[{tier.status}]</span>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </section>
                    )}

                </div>
            </div>
        </div>
    );
};
