import { useState, useEffect, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import { 
    X, ChevronDown, Check, Search, 
    Users, ShieldCheck, 
    FileText, 
    Barcode, UserPlus, Briefcase, 
    Package, Camera, Download, Link, Plus,
    Upload, ExternalLink, Trash2, Clock, Minus, Loader2,
    GitBranch, Sparkles, Cpu, Layers, CornerDownRight, ChevronUp, AlertCircle, Wrench, Building2,
    DollarSign, Calendar, Paperclip, Phone, Mail, User, CheckCircle2, ChevronRight, Lock, Globe, MapPin
} from 'lucide-react';
import { cn } from '../lib/utils';
import { useLocations, useUsers, useTeams, useCategories, useAssets, useVendors, useCustomers, useCreateAssetHierarchy } from '../hooks/useData';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { AssetSelectionModal } from './AssetSelectionModal';
import { useAssetSettings } from '../hooks/useAssetSettings';
import { SavedFilesPickerModal, type SavedDocument } from './SavedFilesPickerModal';
import { AssetPartPickerModal, type SelectedPartItem } from './AssetPartPickerModal';
import { SingleChildTierCard } from './SingleChildTierCard';
import { getAssetImageUrl } from '../lib/media';
import { ASSET_SEGMENTS, getAssetSegmentMeta } from '../constants/assetSegments';
import { useAssetSegments } from '../hooks/useAssetSegments';
import { useSpecialTools, parseSpecialToolsFile } from '../hooks/useSpecialTools';
import { SpecialToolsDropdown } from './SpecialToolsDropdown';
import toast from 'react-hot-toast';

export interface AssetHierarchyTierItem {
    id: string;
    name: string;
    category: string;
    criticality: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    status: 'OPERATIONAL' | 'DOWN' | 'MAINTENANCE' | 'STANDBY' | 'DECOMMISSIONED' | 'DISPOSED';
    model: string;
    brand: string;
    serialNumber: string;
    description: string;
    barCode: string;
    area: string;
    imageUrl: string;

    // Financial & Depreciation
    purchasePrice: number | '';
    purchaseDate: string;
    residualValue: number | '';
    usefulLife: number | '';
    purchaseReceiptUrl: string;
    purchaseReceiptName: string;

    // Assignments & Personnel
    assignedToId: string;
    additionalWorkerIds: string[];
    teamId: string;
    contactName: string;
    contactPhone: string;
    contactRole: string;
    contactEmail: string;

    // Commercial, Warranty & Notes
    vendorId: string;
    customerId: string;
    placedInServiceDate: string;
    warrantyExpiry: string;
    warrantyFileUrl: string;
    warrantyFileName: string;
    notes: string;

    locationId?: string;
    lockLocationToParent?: boolean;
    parentTierIndex?: number;

    // Operational
    isMobile: boolean;
    operatingHours: string[];
    customFieldValues: Record<string, string>;

    // Parts (BOM) & Attached Files
    parts: SelectedPartItem[];
    attachments: Array<{ id?: string; filename: string; url: string; mimeType?: string; size?: number; isSavedDoc?: boolean }>;

    // UI state
    isExpanded?: boolean;
    activeSubTab?: 'identity' | 'depreciation' | 'personnel' | 'warranty' | 'parts' | 'files' | 'operations';
}

export const createCleanTier = (defaultCategory = ''): AssetHierarchyTierItem => ({
    id: `tier-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
    name: '',
    category: defaultCategory,
    criticality: 'MEDIUM',
    status: 'OPERATIONAL',
    model: '',
    brand: '',
    serialNumber: '',
    description: '',
    barCode: '',
    area: '',
    imageUrl: '',
    locationId: '',
    lockLocationToParent: true,
    parentTierIndex: 0,
    purchasePrice: '',
    purchaseDate: '',
    residualValue: '',
    usefulLife: '',
    purchaseReceiptUrl: '',
    purchaseReceiptName: '',
    assignedToId: '',
    additionalWorkerIds: [],
    teamId: '',
    contactName: '',
    contactPhone: '',
    contactRole: '',
    contactEmail: '',
    vendorId: '',
    customerId: '',
    placedInServiceDate: '',
    warrantyExpiry: '',
    warrantyFileUrl: '',
    warrantyFileName: '',
    notes: '',
    isMobile: false,
    operatingHours: [],
    customFieldValues: {},
    parts: [],
    attachments: [],
    isExpanded: false,
    activeSubTab: 'identity',
});

const DEFAULT_OPERATING_SCHEDULES = [
    { id: 'sched-24-7', name: '24/7 Continuous Operation', description: 'Full runtime, 168 hours/week (3 continuous shifts)' },
    { id: 'sched-standard-8x5', name: 'Standard Business Hours (8x5)', description: 'Monday – Friday, 8:00 AM – 5:00 PM (40 hrs/wk)' },
    { id: 'sched-double-16x5', name: 'Two-Shift Operation (16x5)', description: 'Monday – Friday, 6:00 AM – 10:00 PM (80 hrs/wk)' },
    { id: 'sched-three-24x5', name: 'Three-Shift 24/5 Operation', description: 'Monday – Friday, 24 Hours/day (120 hrs/wk)' },
    { id: 'sched-24-6', name: 'Manufacturing 24/6 Operation', description: 'Monday – Saturday, 24 Hours/day (144 hrs/wk)' },
    { id: 'sched-weekend', name: 'Weekend Coverage Only', description: 'Saturday & Sunday, 8:00 AM – 8:00 PM (24 hrs/wk)' },
    { id: 'sched-light-com', name: 'Commercial Operating Window', description: 'Monday – Saturday, 9:00 AM – 6:00 PM (54 hrs/wk)' },
];

const SectionHeader = ({ title, subtitle }: { title: string; subtitle?: string }) => (
    <div className="space-y-1 pb-3 border-b border-border/70">
        <h3 className="text-[17px] font-bold text-slate-800 tracking-tight">{title}</h3>
        {subtitle && <p className="text-[13px] text-slate-500 font-normal">{subtitle}</p>}
    </div>
);

const Label = ({ children, required }: { children: React.ReactNode; required?: boolean }) => (
    <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">
        {children} {required && <span className="text-red-500">*</span>}
    </label>
);

interface CreateAssetModalProps {
    isOpen: boolean;
    onClose: () => void;
    defaultLocationId?: string | null;
    asset?: any | null;
    initialParentAssetId?: string | null;
    initialParentAssetName?: string | null;
}

export const CreateAssetModal: React.FC<CreateAssetModalProps> = ({ 
    isOpen, 
    onClose, 
    defaultLocationId, 
    asset,
    initialParentAssetId,
    initialParentAssetName
}) => {
    const queryClient = useQueryClient();
    const createHierarchy = useCreateAssetHierarchy();
    const { data: locationsRes } = useLocations();
    const { data: usersRes } = useUsers();
    const { data: teamsRes } = useTeams();
    const { data: categoryRes } = useCategories('ASSET');
    const { data: assetsRes } = useAssets();
    const { data: vendorsRes } = useVendors();
    const { data: customersRes } = useCustomers();

    const locations = Array.isArray(locationsRes) ? locationsRes : (locationsRes?.items || []);
    const users = Array.isArray(usersRes) ? usersRes : (usersRes?.items || []);
    const teams = Array.isArray(teamsRes) ? teamsRes : (teamsRes?.items || []);
    const categoryData = Array.isArray(categoryRes) ? categoryRes : (categoryRes?.items || []);
    const assets = Array.isArray(assetsRes) ? assetsRes : (assetsRes?.items || []);
    const vendorsData = Array.isArray(vendorsRes) ? vendorsRes : (vendorsRes?.items || []);
    const customersData = Array.isArray(customersRes) ? customersRes : (customersRes?.items || []);

    // Child assets under single asset form (rendered at the bottom of the page)
    const [isAddingChildTiers, setIsAddingChildTiers] = useState(false);
    const [singleChildTiers, setSingleChildTiers] = useState<AssetHierarchyTierItem[]>([
        createCleanTier(),
        createCleanTier()
    ]);
    const [singleChildPathInput, setSingleChildPathInput] = useState('');
    const [targetSingleChildTierForParts, setTargetSingleChildTierForParts] = useState<number | null>(null);
    const [targetSingleChildTierForFiles, setTargetSingleChildTierForFiles] = useState<number | null>(null);

    // Machine Segments Hook (Standard S1–S6 + Custom from Settings)
    const { segments, customSegments, getSegmentMeta: getSegMeta } = useAssetSegments();

    // 1. Asset Information
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [model, setModel] = useState('');
    const [manufacturer, setManufacturer] = useState('');
    const [serialNumber, setSerialNumber] = useState('');
    const [category, setCategory] = useState('');
    const [categorySearch, setCategorySearch] = useState('');
    const [area, setArea] = useState('');
    const [selectedLocationId, setSelectedLocationId] = useState<string | null>(defaultLocationId || null);

    const allCategories = useMemo(() => {
        const list: any[] = [];
        
        // Machine Segments (Standard S1–S6 and Customized segments configured in Settings)
        segments.forEach(seg => {
            list.push({
                id: seg.id || `seg-${seg.code.toLowerCase()}`,
                name: seg.fullName,
                code: seg.code,
                isSegment: true,
                isCustom: !!seg.isCustom,
                badgeColor: seg.badgeColor,
                description: seg.description
            });
        });

        // Retain existing category if currently set on asset and not in segments
        if (category && !list.some(existing => existing.name.toLowerCase() === category.toLowerCase())) {
            list.push({
                id: `existing-${category}`,
                name: category,
                code: 'OTHER',
                isSegment: false,
                isCustom: false,
                description: 'Existing / Legacy Classification'
            });
        }

        return list;
    }, [segments, category]);

    const filteredCategories = useMemo(() => {
        if (!categorySearch.trim()) return allCategories;
        const q = categorySearch.toLowerCase().trim();
        return allCategories.filter(c => c.name.toLowerCase().includes(q));
    }, [allCategories, categorySearch]);

    const updateAsset = useMutation({
        mutationFn: async ({ id, data }: { id: string, data: any }) => {
            return api.patch(`/assets/${id}`, data);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['assets'] });
            if (asset?.id) {
                queryClient.invalidateQueries({ queryKey: ['asset', asset.id] });
            }
            queryClient.invalidateQueries({ queryKey: ['locations'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard'] });
            queryClient.invalidateQueries({ queryKey: ['metrics'] });
            toast.success('Asset updated successfully');
            onClose();
            resetForm();
        },
        onError: (error: any) => {
            console.error('Failed to update asset:', error);
            toast.error(error.response?.data?.message || 'Verification Error. Check required fields.');
        }
    });

    useEffect(() => {
        if (isOpen) {
            if (asset) {
                setName(asset.name || '');
                setDescription(asset.description || '');
                setModel(asset.model || '');
                setManufacturer(asset.brand || '');
                setSerialNumber(asset.serialNumber || '');
                setCategory(asset.category || '');
                setArea(asset.specifications?.area || '');
                setPurchaseReceiptUrl(asset.specifications?.purchaseReceiptUrl || '');
                setPurchaseReceiptName(asset.specifications?.purchaseReceiptName || '');
                setSelectedLocationId(asset.locationId || null);
                setBarcode(asset.barCode || '');
                setImageUrl(asset.imageUrl || '');
                setPurchasePrice(asset.purchasePrice ? Number(asset.purchasePrice) : '');
                setPurchaseDate(asset.purchaseDate ? asset.purchaseDate.split('T')[0] : '');
                setResidualValue(asset.residualValue ? Number(asset.residualValue) : '');
                setUsefulLife(asset.usefulLifeYears ? Number(asset.usefulLifeYears) : '');
                setAssignedToId(asset.assignedToId || null);
                setAdditionalWorkerIds(asset.additionalWorkerIds || []);
                setTeamId(asset.teamId || null);
                setVendorId(asset.vendorId || '');
                setCustomerId(asset.customerId || '');
                setPlacedInServiceDate(asset.placedInServiceDate ? asset.placedInServiceDate.split('T')[0] : '');
                setWarrantyExpiry(asset.warrantyExpiry ? asset.warrantyExpiry.split('T')[0] : '');
                setNotes(asset.notes || '');
                setParentAssetId(asset.parentAssetId || null);
                setLockLocationToParent((asset.specifications as any)?.lockLocationToParent !== false);
                setTrackCheckInOut(asset.isMobile || false);
                const loadedHours = asset.specifications?.operatingHours;
                setOperatingHours(
                    Array.isArray(loadedHours)
                        ? loadedHours
                        : (typeof loadedHours === 'string' && loadedHours ? [loadedHours] : [])
                );
                setContactName(asset.specifications?.contactName || '');
                setContactPhone(asset.specifications?.contactPhone || '');
                setContactRole(asset.specifications?.contactRole || '');
                setContactEmail(asset.specifications?.contactEmail || '');
                
                const customVals: Record<string, string> = {};
                customFields.forEach((field: any) => {
                    if (asset.specifications?.[field.name]) {
                        customVals[field.name] = asset.specifications[field.name];
                    }
                });
                setCustomFieldValues(customVals);
                setWarrantyFileUrl(asset.specifications?.warrantyFileUrl || '');
                setWarrantyFileName(asset.specifications?.warrantyFileName || '');
                setRequiresLOTO(Boolean((asset as any).requiresLOTO));
                setLockoutProcedure((asset as any).lockoutProcedure || '');
                const loadedLoto = Array.isArray((asset.specifications as any)?.lotoChecklist)
                    ? (asset.specifications as any).lotoChecklist
                    : [];
                setLotoChecklist(loadedLoto);
                setLinkedToolIds(
                    Array.isArray((asset.specifications as any)?.linkedToolIds)
                        ? (asset.specifications as any).linkedToolIds
                        : []
                );
                if (asset.spareParts && Array.isArray(asset.spareParts)) {
                    setSelectedParts(asset.spareParts.map((sp: any) => ({
                        partId: sp.part?.id || sp.partId,
                        name: sp.part?.name || 'Unknown Part',
                        partNumber: sp.part?.partNumber || '',
                        category: sp.part?.category || 'General',
                        inStock: sp.part?.quantity ?? 0,
                        quantityNeeded: sp.quantityNeeded || 1,
                    })));
                } else {
                    setSelectedParts([]);
                }
                if (asset.attachments && Array.isArray(asset.attachments)) {
                    setAttachedFiles(asset.attachments.map((att: any) => ({
                        id: att.id,
                        filename: att.filename,
                        url: att.url,
                        mimeType: att.mimeType,
                        size: att.size,
                    })));
                } else {
                    setAttachedFiles([]);
                }
            } else {
                resetForm();
                if (initialParentAssetId) {
                    setParentAssetId(initialParentAssetId);
                    const foundParent = (assets as any[])?.find(a => a.id === initialParentAssetId);
                    if (foundParent?.locationId) {
                        setSelectedLocationId(foundParent.locationId);
                    }
                }
            }
        }
    }, [isOpen, asset, defaultLocationId, initialParentAssetId]);
    const [barcode, setBarcode] = useState('');
    const [imageUrl, setImageUrl] = useState('');

    // 2. Depreciation
    const [purchasePrice, setPurchasePrice] = useState<number | ''>('');
    const [purchaseDate, setPurchaseDate] = useState('');
    const [residualValue, setResidualValue] = useState<number | ''>('');
    const [usefulLife, setUsefulLife] = useState<number | ''>('');
    const [purchaseReceiptUrl, setPurchaseReceiptUrl] = useState('');
    const [purchaseReceiptName, setPurchaseReceiptName] = useState('');
    const [isUploadingReceipt, setIsUploadingReceipt] = useState(false);

    // 3. Assignment & Optional Contact
    const [assignedToId, setAssignedToId] = useState<string | null>(null);
    const [additionalWorkerIds, setAdditionalWorkerIds] = useState<string[]>([]);
    const [teamId, setTeamId] = useState<string | null>(null);
    const [contactName, setContactName] = useState('');
    const [contactPhone, setContactPhone] = useState('');
    const [contactRole, setContactRole] = useState('');
    const [contactEmail, setContactEmail] = useState('');

    // 4. More Information
    const [vendorId, setVendorId] = useState('');
    const [customerId, setCustomerId] = useState('');
    const [placedInServiceDate, setPlacedInServiceDate] = useState('');
    const [warrantyExpiry, setWarrantyExpiry] = useState('');
    const [notes, setNotes] = useState('');

    // Warranty File State
    const warrantyFileInputRef = useRef<HTMLInputElement>(null);
    const [warrantyFileUrl, setWarrantyFileUrl] = useState('');
    const [warrantyFileName, setWarrantyFileName] = useState('');
    const [isUploadingWarranty, setIsUploadingWarranty] = useState(false);

    // Parts (BOM) State
    const [selectedParts, setSelectedParts] = useState<SelectedPartItem[]>([]);
    const [isPartPickerOpen, setIsPartPickerOpen] = useState(false);

    // Files (Technical Documentation) State
    const fileUploadInputRef = useRef<HTMLInputElement>(null);
    const [attachedFiles, setAttachedFiles] = useState<Array<{ id?: string; filename: string; url: string; mimeType?: string; size?: number; isSavedDoc?: boolean }>>([]);
    const [isSavedFilesModalOpen, setIsSavedFilesModalOpen] = useState(false);
    const [isUploadingFiles, setIsUploadingFiles] = useState(false);
    const [isDraggingFiles, setIsDraggingFiles] = useState(false);

    // Custom Fields (from Asset Settings)
    const { fields: customFieldsQuery, schedules: schedulesQuery } = useAssetSettings('ASSET');
    const customFields = customFieldsQuery.data || [];
    const dbSchedules = schedulesQuery.data || [];
    const [customFieldValues, setCustomFieldValues] = useState<Record<string, string>>({});

    // Right Sidebar States
    const [parentAssetId, setParentAssetId] = useState<string | null>(null);
    const [lockLocationToParent, setLockLocationToParent] = useState<boolean>(true);

    const activeParentObj = useMemo(() => {
        if (!parentAssetId) return null;
        return (assets as any[])?.find(a => a.id === parentAssetId) 
            || (asset?.id === parentAssetId ? asset : null) 
            || (asset?.parent?.id === parentAssetId ? (asset.parent as any) : null);
    }, [parentAssetId, assets, asset]);

    const activeParentName = activeParentObj?.name 
        || (parentAssetId === initialParentAssetId ? initialParentAssetName : null) 
        || 'Selected Parent Asset';
    const [operatingHours, setOperatingHours] = useState<string[]>([]);
    const [scheduleSearch, setScheduleSearch] = useState('');
    const [customScheduleInput, setCustomScheduleInput] = useState('');
    const [trackCheckInOut, setTrackCheckInOut] = useState(false);

    // LOTO Safety & Machine Checklist State
    const [requiresLOTO, setRequiresLOTO] = useState(false);
    // Show "required" hints only after the first save attempt, not on an empty new form
    const [triedSubmit, setTriedSubmit] = useState(false);
    const [lockoutProcedure, setLockoutProcedure] = useState('');
    const [lotoChecklist, setLotoChecklist] = useState<Array<{ id: string; title: string; description?: string }>>([]);
    const [newLotoStepTitle, setNewLotoStepTitle] = useState('');
    const [newLotoStepDesc, setNewLotoStepDesc] = useState('');
    const lotoFileInputRef = useRef<HTMLInputElement>(null);

    // Special Tools linked to this machine
    const { tools: masterSpecialTools, upsertTools: upsertMasterSpecialTools } = useSpecialTools();
    const [linkedToolIds, setLinkedToolIds] = useState<string[]>([]);
    const machineToolsFileRef = useRef<HTMLInputElement>(null);

    // UI State
    const [isAssetModalOpen, setIsAssetModalOpen] = useState(false);
    const [dropdowns, setDropdowns] = useState<Record<string, boolean>>({
        location: false, assignee: false, team: false, workers: false, category: false, parent: false, operatingHours: false
    });
    const [locationSearch, setLocationSearch] = useState('');

    const availableSchedules = useMemo(() => {
        const list = [...DEFAULT_OPERATING_SCHEDULES];
        if (Array.isArray(dbSchedules)) {
            dbSchedules.forEach((ds: any) => {
                if (ds && ds.name && !list.some(s => s.name.toLowerCase() === ds.name.toLowerCase())) {
                    list.push({
                        id: ds.id || ds.name,
                        name: ds.name,
                        description: typeof ds.config === 'object' && ds.config?.description ? ds.config.description : 'Custom organizational schedule'
                    });
                }
            });
        }
        operatingHours.forEach(oh => {
            if (oh && !list.some(s => s.name === oh)) {
                list.push({
                    id: `custom-${oh}`,
                    name: oh,
                    description: 'Custom asset schedule window'
                });
            }
        });
        return list;
    }, [dbSchedules, operatingHours]);

    const filteredSchedules = useMemo(() => {
        if (!scheduleSearch.trim()) return availableSchedules;
        const q = scheduleSearch.toLowerCase();
        return availableSchedules.filter(s => 
            s.name.toLowerCase().includes(q) || 
            (s.description && s.description.toLowerCase().includes(q))
        );
    }, [availableSchedules, scheduleSearch]);

    const toggleSchedule = (schedName: string) => {
        setOperatingHours(prev => 
            prev.includes(schedName) 
                ? prev.filter(s => s !== schedName) 
                : [...prev, schedName]
        );
    };

    const handleAddCustomSchedule = (nameToAdd?: string) => {
        const target = (nameToAdd || customScheduleInput).trim();
        if (!target) return;
        if (!operatingHours.includes(target)) {
            setOperatingHours(prev => [...prev, target]);
        }
        setCustomScheduleInput('');
        setScheduleSearch('');
    };

    const createAsset = useMutation({
        mutationFn: async (data: any) => {
            return api.post('/assets', data);
        },
        onSuccess: (data: any) => {
            queryClient.invalidateQueries({ queryKey: ['assets'] });
            if (data?.data?.id || data?.id) {
                queryClient.invalidateQueries({ queryKey: ['asset', data?.data?.id || data?.id] });
            }
            queryClient.invalidateQueries({ queryKey: ['locations'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard'] });
            queryClient.invalidateQueries({ queryKey: ['metrics'] });
            toast.success('Asset synchronized with registry');
            onClose();
            resetForm();
        },
        onError: (error: any) => {
            console.error('Failed to create asset:', error);
            toast.error(error.response?.data?.message || 'Verification Error. Check required fields.');
        }
    });
    
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleAddLotoStep = () => {
        const title = newLotoStepTitle.trim();
        if (!title) return;
        setLotoChecklist(prev => [
            ...prev,
            {
                id: `loto-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                title,
                description: newLotoStepDesc.trim() || undefined,
            },
        ]);
        setNewLotoStepTitle('');
        setNewLotoStepDesc('');
        setRequiresLOTO(true);
    };

    const handleRemoveLotoStep = (id: string) => {
        setLotoChecklist(prev => prev.filter(step => step.id !== id));
    };

    const handleLotoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const ext = file.name.split('.').pop()?.toLowerCase() || '';
            const parsed: Array<{ id: string; title: string; description?: string }> = [];

            if (ext === 'txt') {
                const text = await file.text();
                text.split(/\r?\n/).forEach((line, idx) => {
                    const clean = line.trim();
                    if (!clean) return;
                    const [titlePart, descPart] = clean.split('|').map(s => s.trim());
                    if (idx === 0 && /^(step|title|task|checklist|name|no|#)$/i.test(titlePart)) return;
                    if (titlePart) {
                        parsed.push({
                            id: `loto-${Date.now()}-${idx}`,
                            title: titlePart,
                            description: descPart || undefined,
                        });
                    }
                });
            } else {
                const buffer = await file.arrayBuffer();
                const wb = XLSX.read(buffer, { type: 'array' });
                const firstSheet = wb.SheetNames[0];
                if (firstSheet) {
                    const rows = XLSX.utils.sheet_to_json<any[]>(wb.Sheets[firstSheet], { header: 1 });
                    rows.forEach((row, idx) => {
                        if (!Array.isArray(row)) return;
                        const cells = row.map(c => (c !== null && c !== undefined ? String(c).trim() : '')).filter(Boolean);
                        if (cells.length === 0) return;
                        const first = cells[0];
                        if (idx === 0 && /^(step|title|task|checklist|name|no|#)$/i.test(first)) return;
                        // If first column is just a step number like "1", use second column as title
                        const isIndexCol = /^\d+\.?$/.test(first) && cells.length >= 2;
                        const title = isIndexCol ? cells[1] : first;
                        const description = isIndexCol ? cells[2] : cells[1];
                        if (title) {
                            parsed.push({
                                id: `loto-${Date.now()}-${idx}`,
                                title,
                                description: description || undefined,
                            });
                        }
                    });
                }
            }

            if (parsed.length === 0) {
                toast.error('No checklist steps found in the uploaded file.');
            } else {
                setLotoChecklist(prev => [...prev, ...parsed]);
                setRequiresLOTO(true);
                toast.success(`Imported ${parsed.length} LOTO checklist step${parsed.length > 1 ? 's' : ''}`);
            }
        } catch (err) {
            console.error('Failed to parse LOTO checklist file:', err);
            toast.error('Could not parse LOTO checklist file. Use CSV, TXT, or Excel (.xlsx).');
        } finally {
            e.target.value = '';
        }
    };

    const resetForm = () => {
        setName(''); setDescription(''); setModel(''); setManufacturer(''); setSerialNumber(''); setCategory(''); setCategorySearch('');
        setSelectedLocationId(defaultLocationId || null); setBarcode(''); setPurchasePrice(''); setPurchaseDate('');
        setResidualValue(''); setUsefulLife(''); setPurchaseReceiptUrl(''); setPurchaseReceiptName('');
        setAssignedToId(null); setAdditionalWorkerIds([]);
        setTeamId(null); setVendorId(''); setCustomerId(''); setPlacedInServiceDate(''); setWarrantyExpiry(''); setNotes('');
        setImageUrl(''); setParentAssetId(initialParentAssetId || null); setLockLocationToParent(true); setOperatingHours([]); setScheduleSearch(''); setCustomScheduleInput(''); setTrackCheckInOut(false);
        setCustomFieldValues({});
        setContactName(''); setContactPhone(''); setContactRole(''); setContactEmail('');
        setWarrantyFileUrl(''); setWarrantyFileName('');
        setRequiresLOTO(false); setLockoutProcedure(''); setLotoChecklist([]); setNewLotoStepTitle(''); setNewLotoStepDesc('');
        setLinkedToolIds([]);
        setSelectedParts([]);
        setAttachedFiles([]);
        setIsAddingChildTiers(false);
        setSingleChildTiers([
            createCleanTier(allCategories[0]?.name || ''),
            createCleanTier(allCategories[0]?.name || '')
        ]);
        setSingleChildPathInput('');
        setTargetSingleChildTierForParts(null);
        setTargetSingleChildTierForFiles(null);
    };

    const handleParseSingleChildPath = () => {
        if (!singleChildPathInput.trim()) return;
        const parts = singleChildPathInput
            .split(/[/\\>|]/)
            .map(s => s.trim())
            .filter(Boolean);
        if (parts.length === 0) return;

        const defaultCat = category || allCategories[0]?.name || '';
        const newTiers: AssetHierarchyTierItem[] = parts.map((partName) => {
            const t = createCleanTier(defaultCat);
            t.name = partName;
            return t;
        });

        setSingleChildTiers(newTiers);
        setSingleChildPathInput('');
        toast.success(`Generated ${parts.length} equipment child levels from path!`);
    };

    const updateSingleChildTier = (tierIdx: number, updates: Partial<AssetHierarchyTierItem>) => {
        setSingleChildTiers(prev => {
            const updated = [...prev];
            if (updated[tierIdx]) {
                updated[tierIdx] = { ...updated[tierIdx], ...updates };
            }
            return updated;
        });
    };

    const generateSingleChildBarcode = (tierIdx: number) => {
        const gen = Math.random().toString(36).substring(2, 12).toUpperCase();
        setSingleChildTiers(prev => {
            const updated = [...prev];
            if (updated[tierIdx]) {
                updated[tierIdx].barCode = gen;
            }
            return updated;
        });
    };

    const handleSingleChildImageUpload = async (tierIdx: number, file: File) => {
        const toastId = toast.loading(`Uploading image for Level ${tierIdx + 2}...`);
        try {
            const formData = new FormData();
            formData.append('file', file);
            const res = await api.post('/files/upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            const path = res.data?.path || res.data?.url || res.data;
            setSingleChildTiers(prev => {
                const updated = [...prev];
                if (updated[tierIdx]) {
                    updated[tierIdx].imageUrl = path;
                }
                return updated;
            });
            toast.success('Asset image uploaded', { id: toastId });
        } catch (err: any) {
            console.error(err);
            toast.error(err.response?.data?.message || 'Failed to upload image', { id: toastId });
        }
    };

    const handleSingleChildReceiptUpload = async (tierIdx: number, file: File) => {
        const toastId = toast.loading(`Uploading receipt for Level ${tierIdx + 2}...`);
        try {
            const formData = new FormData();
            formData.append('file', file);
            const res = await api.post('/files/upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            const path = res.data?.path || res.data?.url || res.data;
            setSingleChildTiers(prev => {
                const updated = [...prev];
                if (updated[tierIdx]) {
                    updated[tierIdx].purchaseReceiptUrl = path;
                    updated[tierIdx].purchaseReceiptName = file.name;
                }
                return updated;
            });
            toast.success('Purchase receipt attached', { id: toastId });
        } catch (err: any) {
            console.error(err);
            toast.error(err.response?.data?.message || 'Failed to upload receipt', { id: toastId });
        }
    };

    const handleSingleChildWarrantyUpload = async (tierIdx: number, file: File) => {
        const toastId = toast.loading(`Uploading warranty for Level ${tierIdx + 2}...`);
        try {
            const formData = new FormData();
            formData.append('file', file);
            const res = await api.post('/files/upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            const path = res.data?.path || res.data?.url || res.data;
            setSingleChildTiers(prev => {
                const updated = [...prev];
                if (updated[tierIdx]) {
                    updated[tierIdx].warrantyFileUrl = path;
                    updated[tierIdx].warrantyFileName = file.name;
                }
                return updated;
            });
            toast.success('Warranty document attached', { id: toastId });
        } catch (err: any) {
            console.error(err);
            toast.error(err.response?.data?.message || 'Failed to upload warranty', { id: toastId });
        }
    };

    const handleSingleChildFileUpload = async (tierIdx: number, files: FileList | File[]) => {
        const list = Array.from(files);
        if (list.length === 0) return;
        const toastId = toast.loading(`Uploading ${list.length} file(s) for Level ${tierIdx + 2}...`);
        try {
            const uploaded: Array<{ filename: string; url: string; mimeType: string; size: number }> = [];
            for (const f of list) {
                const formData = new FormData();
                formData.append('file', f);
                const res = await api.post('/files/upload', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' }
                });
                const path = res.data?.path || res.data?.url || res.data;
                uploaded.push({
                    filename: f.name,
                    url: path,
                    mimeType: f.type || 'application/octet-stream',
                    size: f.size
                });
            }
            setSingleChildTiers(prev => {
                const updated = [...prev];
                if (updated[tierIdx]) {
                    updated[tierIdx].attachments = [...updated[tierIdx].attachments, ...uploaded];
                }
                return updated;
            });
            toast.success(`Attached ${uploaded.length} file(s)`, { id: toastId });
        } catch (err: any) {
            console.error(err);
            toast.error(err.response?.data?.message || 'Failed to upload files', { id: toastId });
        }
    };

    const handleRemoveSingleChildFile = (tierIdx: number, fileIdx: number) => {
        setSingleChildTiers(prev => {
            const updated = [...prev];
            if (updated[tierIdx]) {
                updated[tierIdx].attachments = updated[tierIdx].attachments.filter((_, i) => i !== fileIdx);
            }
            return updated;
        });
    };

    const handleRemoveSingleChildPart = (tierIdx: number, partId: string) => {
        setSingleChildTiers(prev => {
            const updated = [...prev];
            const targetTier = updated[tierIdx];
            if (targetTier) {
                targetTier.parts = targetTier.parts.filter(p => p.partId !== partId);
            }
            return updated;
        });
    };

    const handleAdjustSingleChildPartQty = (tierIdx: number, partId: string, delta: number) => {
        setSingleChildTiers(prev => {
            const updated = [...prev];
            const targetTier = updated[tierIdx];
            if (targetTier) {
                targetTier.parts = targetTier.parts.map(p => {
                    if (p.partId === partId) {
                        return { ...p, quantityNeeded: Math.max(1, p.quantityNeeded + delta) };
                    }
                    return p;
                });
            }
            return updated;
        });
    };



    const toggleDropdown = (key: string) => {
        setDropdowns(prev => ({ ...prev, [key]: !prev[key] }));
    };

    const generateBarcode = () => {
        const gen = Math.random().toString(36).substring(2, 12).toUpperCase();
        setBarcode(gen);
    };

    const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const toastId = toast.loading(`Uploading ${file.name}...`);
        setIsUploadingReceipt(true);
        try {
            const formData = new FormData();
            formData.append('file', file);
            const res = await api.post('/files/upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            const path = res.data?.path || res.data?.url || res.data;
            setPurchaseReceiptUrl(path);
            setPurchaseReceiptName(file.name);
            toast.success('Purchase receipt uploaded successfully', { id: toastId });
        } catch (err: any) {
            console.error('Receipt upload failed:', err);
            toast.error(err.response?.data?.message || 'Failed to upload purchase receipt', { id: toastId });
        } finally {
            setIsUploadingReceipt(false);
            e.target.value = '';
        }
    };

    const handleWarrantyUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const toastId = toast.loading(`Uploading warranty document ${file.name}...`);
        setIsUploadingWarranty(true);
        try {
            const formData = new FormData();
            formData.append('file', file);
            const res = await api.post('/files/upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            const path = res.data?.path || res.data?.url || res.data;
            setWarrantyFileUrl(path);
            setWarrantyFileName(file.name);
            toast.success('Warranty document attached successfully', { id: toastId });
        } catch (err: any) {
            console.error('Warranty upload failed:', err);
            toast.error(err.response?.data?.message || 'Failed to upload warranty document', { id: toastId });
        } finally {
            setIsUploadingWarranty(false);
            e.target.value = '';
        }
    };

    const handleRemoveWarranty = () => {
        setWarrantyFileUrl('');
        setWarrantyFileName('');
    };

    const handlePartsConfirmed = (newParts: SelectedPartItem[]) => {
        if (targetSingleChildTierForParts !== null) {
            setSingleChildTiers(prev => {
                const updated = [...prev];
                const targetTier = updated[targetSingleChildTierForParts];
                if (targetTier) {
                    const existingMap = new Map(targetTier.parts.map(p => [p.partId, p]));
                    newParts.forEach(np => {
                        if (existingMap.has(np.partId)) {
                            const curr = existingMap.get(np.partId)!;
                            existingMap.set(np.partId, { ...curr, quantityNeeded: np.quantityNeeded });
                        } else {
                            existingMap.set(np.partId, np);
                        }
                    });
                    targetTier.parts = Array.from(existingMap.values());
                }
                return updated;
            });
            toast.success(`Updated BOM for Level ${targetSingleChildTierForParts + 2} with ${newParts.length} part(s)`);
            setTargetSingleChildTierForParts(null);
            return;
        }

        setSelectedParts(prev => {
            const existingMap = new Map(prev.map(p => [p.partId, p]));
            newParts.forEach(np => {
                if (existingMap.has(np.partId)) {
                    const curr = existingMap.get(np.partId)!;
                    existingMap.set(np.partId, { ...curr, quantityNeeded: np.quantityNeeded });
                } else {
                    existingMap.set(np.partId, np);
                }
            });
            return Array.from(existingMap.values());
        });
        toast.success(`Updated BOM with ${newParts.length} part(s)`);
    };

    const handleRemovePart = (partId: string) => {
        setSelectedParts(prev => prev.filter(p => p.partId !== partId));
    };

    const handleUpdatePartQty = (partId: string, delta: number) => {
        setSelectedParts(prev => prev.map(p => {
            if (p.partId === partId) {
                return { ...p, quantityNeeded: Math.max(1, p.quantityNeeded + delta) };
            }
            return p;
        }));
    };

    const uploadFileList = async (files: FileList | File[]) => {
        const filesToUpload = Array.from(files);
        if (filesToUpload.length === 0) return;

        setIsUploadingFiles(true);
        const toastId = toast.loading(`Uploading ${filesToUpload.length} file(s)...`);

        const newAttachments: Array<{ filename: string; url: string; mimeType: string; size: number }> = [];

        try {
            for (const file of filesToUpload) {
                const formData = new FormData();
                formData.append('file', file);
                const res = await api.post('/files/upload', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' }
                });
                const path = res.data?.path || res.data?.url || res.data;
                newAttachments.push({
                    filename: file.name,
                    url: path,
                    mimeType: file.type || 'application/octet-stream',
                    size: file.size,
                });
            }

            setAttachedFiles(prev => [...prev, ...newAttachments]);
            toast.success(`Successfully uploaded ${newAttachments.length} file(s)`, { id: toastId });
        } catch (err: any) {
            console.error('File upload failed:', err);
            toast.error(err.response?.data?.message || 'Failed to upload one or more files', { id: toastId });
        } finally {
            setIsUploadingFiles(false);
        }
    };

    const handleFilesUploadInput = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            uploadFileList(e.target.files);
            e.target.value = '';
        }
    };

    const handleFilesDrop = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDraggingFiles(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            uploadFileList(e.dataTransfer.files);
        }
    };

    const handleSavedFilesConfirmed = (docs: SavedDocument[]) => {
        if (targetSingleChildTierForFiles !== null) {
            setSingleChildTiers(prev => {
                const updated = [...prev];
                const targetTier = updated[targetSingleChildTierForFiles];
                if (targetTier) {
                    const existingUrls = new Set(targetTier.attachments.map(f => f.url));
                    const toAdd = docs
                        .filter(d => !existingUrls.has(d.url))
                        .map(d => ({
                            filename: d.filename,
                            url: d.url,
                            mimeType: d.mimeType || 'application/octet-stream',
                            size: d.size || 0,
                            isSavedDoc: true,
                        }));
                    targetTier.attachments = [...targetTier.attachments, ...toAdd];
                }
                return updated;
            });
            toast.success(`Attached ${docs.length} saved document(s) to Level ${targetSingleChildTierForFiles + 2}`);
            setTargetSingleChildTierForFiles(null);
            return;
        }

        setAttachedFiles(prev => {
            const existingUrls = new Set(prev.map(f => f.url));
            const toAdd = docs
                .filter(d => !existingUrls.has(d.url))
                .map(d => ({
                    filename: d.filename,
                    url: d.url,
                    mimeType: d.mimeType || 'application/octet-stream',
                    size: d.size || 0,
                    isSavedDoc: true,
                }));
            return [...prev, ...toAdd];
        });
        toast.success(`Attached ${docs.length} saved document(s)`);
    };

    const handleRemoveAttachedFile = (index: number) => {
        setAttachedFiles(prev => prev.filter((_, i) => i !== index));
    };

    const formatFileSize = (bytes?: number) => {
        if (!bytes) return '';
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    };

    const handleSubmit = async () => {
        setTriedSubmit(true);
        if (!name) {
            toast.error('Asset Name is required');
            return;
        }
        if (!selectedLocationId) {
            toast.error('Location is required. Please select a Location from the right sidebar.');
            return;
        }

        const validChildTiers = (!asset && isAddingChildTiers)
            ? singleChildTiers.filter(t => t.name && t.name.trim().length > 0)
            : [];
        
        setIsSubmitting(true);

        const finalAttachments = attachedFiles.map(f => ({
            filename: f.filename,
            url: f.url,
            mimeType: f.mimeType,
            size: f.size,
        }));
        if (warrantyFileUrl && warrantyFileName && !finalAttachments.some(a => a.url === warrantyFileUrl)) {
            finalAttachments.push({
                filename: warrantyFileName,
                url: warrantyFileUrl,
                mimeType: 'application/pdf',
                size: 0,
            });
        }

        const parentMachine = parentAssetId 
            ? ((assets as any[])?.find(a => a.id === parentAssetId) || (asset?.parent?.id === parentAssetId ? asset.parent : null)) 
            : null;
        const effectiveLocationId = (parentAssetId && lockLocationToParent && parentMachine?.locationId)
            ? parentMachine.locationId
            : (selectedLocationId || undefined);

        const segMeta = getAssetSegmentMeta(category);

        if (validChildTiers.length > 0) {
            try {
                const level1Tier = {
                    name: name.trim(),
                    description: description.trim() || undefined,
                    category: category.trim() || undefined,
                    criticality: 'MEDIUM' as const,
                    status: 'OPERATIONAL' as const,
                    model: model.trim() || undefined,
                    brand: manufacturer.trim() || undefined,
                    serialNumber: serialNumber.trim() || undefined,
                    barCode: barcode.trim() || undefined,
                    imageUrl: imageUrl || undefined,
                    purchasePrice: purchasePrice !== '' && !isNaN(Number(purchasePrice)) ? Number(purchasePrice) : undefined,
                    purchaseDate: purchaseDate ? new Date(purchaseDate).toISOString() : undefined,
                    residualValue: residualValue !== '' && !isNaN(Number(residualValue)) ? Number(residualValue) : undefined,
                    usefulLifeYears: usefulLife !== '' && !isNaN(Number(usefulLife)) ? Number(usefulLife) : undefined,
                    locationId: effectiveLocationId,
                    assignedToId: assignedToId || undefined,
                    teamId: teamId || undefined,
                    additionalWorkerIds: additionalWorkerIds.length > 0 ? additionalWorkerIds : undefined,
                    vendorId: vendorId || undefined,
                    customerId: customerId || undefined,
                    placedInServiceDate: placedInServiceDate ? new Date(placedInServiceDate).toISOString() : undefined,
                    warrantyExpiry: warrantyExpiry ? new Date(warrantyExpiry).toISOString() : undefined,
                    notes: notes.trim() || undefined,
                    isMobile: trackCheckInOut,
                    requiresLOTO,
                    lockoutProcedure: lockoutProcedure.trim() || undefined,
                    specifications: {
                        segment: segMeta?.code || (asset?.specifications?.segment) || undefined,
                        segmentClassification: segMeta?.fullName || (asset?.specifications?.segmentClassification) || undefined,
                        lockLocationToParent: Boolean(parentAssetId && lockLocationToParent),
                        area: area.trim() || undefined,
                        purchaseReceiptUrl: purchaseReceiptUrl || undefined,
                        purchaseReceiptName: purchaseReceiptName || undefined,
                        warrantyFileUrl: warrantyFileUrl || undefined,
                        warrantyFileName: warrantyFileName || undefined,
                        operatingHours: operatingHours.length > 0 ? operatingHours : undefined,
                        contactName: contactName.trim() || undefined,
                        contactPhone: contactPhone.trim() || undefined,
                        contactRole: contactRole.trim() || undefined,
                        contactEmail: contactEmail.trim() || undefined,
                        lotoChecklist: lotoChecklist.length > 0 ? lotoChecklist : undefined,
                        linkedToolIds: linkedToolIds.length > 0 ? linkedToolIds : undefined,
                        ...customFieldValues,
                    },
                    parts: selectedParts.map(p => ({
                        partId: p.partId,
                        quantityNeeded: p.quantityNeeded || 1,
                    })),
                    attachments: finalAttachments,
                };

                const childTierPayloads = validChildTiers.map(t => {
                    const tierSegMeta = getAssetSegmentMeta(t.category);
                    const tierAttachments = [...t.attachments];
                    if (t.warrantyFileUrl && t.warrantyFileName && !tierAttachments.some(a => a.url === t.warrantyFileUrl)) {
                        tierAttachments.push({
                            filename: t.warrantyFileName,
                            url: t.warrantyFileUrl,
                            mimeType: 'application/pdf',
                            size: 0,
                        });
                    }
                    const isLockedToParent = t.lockLocationToParent !== false;
                    const tierLocationId = isLockedToParent
                        ? (effectiveLocationId || selectedLocationId || undefined)
                        : (t.locationId || effectiveLocationId || selectedLocationId || undefined);

                    const pIndex = t.parentTierIndex !== undefined ? t.parentTierIndex : 0;

                    return {
                        name: t.name.trim(),
                        description: t.description?.trim() || undefined,
                        category: t.category?.trim() || undefined,
                        criticality: t.criticality || 'MEDIUM',
                        status: t.status || 'OPERATIONAL',
                        model: t.model?.trim() || undefined,
                        brand: t.brand?.trim() || undefined,
                        serialNumber: t.serialNumber?.trim() || undefined,
                        barCode: t.barCode?.trim() || undefined,
                        imageUrl: t.imageUrl || undefined,
                        purchasePrice: t.purchasePrice !== '' && !isNaN(Number(t.purchasePrice)) ? Number(t.purchasePrice) : undefined,
                        purchaseDate: t.purchaseDate ? new Date(t.purchaseDate).toISOString() : undefined,
                        residualValue: t.residualValue !== '' && !isNaN(Number(t.residualValue)) ? Number(t.residualValue) : undefined,
                        usefulLifeYears: t.usefulLife !== '' && !isNaN(Number(t.usefulLife)) ? Number(t.usefulLife) : undefined,
                        locationId: tierLocationId,
                        parentTierIndex: pIndex,
                        assignedToId: t.assignedToId || assignedToId || undefined,
                        teamId: t.teamId || teamId || undefined,
                        additionalWorkerIds: t.additionalWorkerIds && t.additionalWorkerIds.length > 0 ? t.additionalWorkerIds : undefined,
                        vendorId: t.vendorId || vendorId || undefined,
                        customerId: t.customerId || customerId || undefined,
                        placedInServiceDate: t.placedInServiceDate ? new Date(t.placedInServiceDate).toISOString() : undefined,
                        warrantyExpiry: t.warrantyExpiry ? new Date(t.warrantyExpiry).toISOString() : undefined,
                        notes: t.notes?.trim() || undefined,
                        isMobile: t.isMobile,
                        specifications: {
                            segment: tierSegMeta?.code || undefined,
                            segmentClassification: tierSegMeta?.fullName || undefined,
                            lockLocationToParent: isLockedToParent,
                            area: t.area?.trim() || undefined,
                            purchaseReceiptUrl: t.purchaseReceiptUrl || undefined,
                            purchaseReceiptName: t.purchaseReceiptName || undefined,
                            warrantyFileUrl: t.warrantyFileUrl || undefined,
                            warrantyFileName: t.warrantyFileName || undefined,
                            operatingHours: t.operatingHours && t.operatingHours.length > 0 ? t.operatingHours : undefined,
                            contactName: t.contactName?.trim() || undefined,
                            contactPhone: t.contactPhone?.trim() || undefined,
                            contactRole: t.contactRole?.trim() || undefined,
                            contactEmail: t.contactEmail?.trim() || undefined,
                            ...t.customFieldValues,
                        },
                        parts: t.parts.map(p => ({
                            partId: p.partId,
                            quantityNeeded: p.quantityNeeded || 1,
                        })),
                        attachments: tierAttachments.map(f => ({
                            filename: f.filename,
                            url: f.url,
                            mimeType: f.mimeType,
                            size: f.size,
                        })),
                    };
                });

                const hierarchyPayload = {
                    rootParentAssetId: parentAssetId || undefined,
                    locationId: effectiveLocationId,
                    assignedToId: assignedToId || undefined,
                    teamId: teamId || undefined,
                    vendorId: vendorId || undefined,
                    customerId: customerId || undefined,
                    tiers: [level1Tier, ...childTierPayloads],
                };

                const created = await createHierarchy.mutateAsync(hierarchyPayload);
                toast.success(`Successfully created ${created.length} equipment assets in hierarchy branch!`);
                queryClient.invalidateQueries({ queryKey: ['assets'] });
                queryClient.invalidateQueries({ queryKey: ['locations'] });
                queryClient.invalidateQueries({ queryKey: ['dashboard'] });
                queryClient.invalidateQueries({ queryKey: ['metrics'] });
                onClose();
                resetForm();
            } catch (err: any) {
                const msg = err?.response?.data?.message || 'Failed to create asset hierarchy';
                toast.error(msg);
                console.error('Failed to create asset hierarchy:', err);
            } finally {
                setIsSubmitting(false);
            }
            return;
        }

        const payload = {
            name, 
            description, 
            model, 
            brand: manufacturer, 
            serialNumber, 
            category,
            locationId: effectiveLocationId,
            barCode: barcode,
            imageUrl: imageUrl || undefined,
            purchasePrice: Number(purchasePrice) || undefined,
            purchaseDate: purchaseDate ? new Date(purchaseDate).toISOString() : undefined,
            residualValue: Number(residualValue) || undefined,
            usefulLifeYears: Number(usefulLife) || undefined,
            assignedToId: assignedToId || undefined,
            teamId: teamId || undefined,
            additionalWorkerIds,
            placedInServiceDate: placedInServiceDate ? new Date(placedInServiceDate).toISOString() : undefined,
            warrantyExpiry: warrantyExpiry ? new Date(warrantyExpiry).toISOString() : undefined,
            notes,
            requiresLOTO,
            lockoutProcedure: lockoutProcedure.trim() || undefined,
            specifications: { 
                area, 
                segment: segMeta?.code || (asset?.specifications?.segment) || undefined,
                segmentClassification: segMeta?.fullName || (asset?.specifications?.segmentClassification) || undefined,
                lockLocationToParent: Boolean(parentAssetId && lockLocationToParent),
                purchaseReceiptUrl: purchaseReceiptUrl || undefined,
                purchaseReceiptName: purchaseReceiptName || undefined,
                warrantyFileUrl: warrantyFileUrl || undefined,
                warrantyFileName: warrantyFileName || undefined,
                operatingHours: operatingHours.length > 0 ? operatingHours : undefined,
                contactName: contactName.trim() || undefined,
                contactPhone: contactPhone.trim() || undefined,
                contactRole: contactRole.trim() || undefined,
                contactEmail: contactEmail.trim() || undefined,
                lotoChecklist: lotoChecklist.length > 0 ? lotoChecklist : undefined,
                linkedToolIds: linkedToolIds.length > 0 ? linkedToolIds : undefined,
                ...customFieldValues 
            },
            parts: selectedParts.map(p => ({
                partId: p.partId,
                quantityNeeded: p.quantityNeeded || 1,
            })),
            attachments: finalAttachments,
            vendorId: vendorId || undefined,
            customerId: customerId || undefined,
            parentAssetId: parentAssetId || undefined,
            lockLocationToParent: Boolean(parentAssetId && lockLocationToParent),
            isMobile: trackCheckInOut
        };

        if (asset) {
            updateAsset.mutate({ id: asset.id, data: payload }, { onSettled: () => setIsSubmitting(false) });
        } else {
            createAsset.mutate(payload, { onSettled: () => setIsSubmitting(false) });
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[1000] bg-card flex flex-col animate-in fade-in duration-300">
            {/* Immersive Header */}
            <header className="h-16 border-b border-border flex items-center justify-between px-6 md:px-10 bg-card sticky top-0 z-[100]">
                <div className="flex items-center gap-3 md:gap-4">
                    <button onClick={onClose} className="p-2 hover:bg-muted rounded-xl transition-all text-slate-500 hover:text-slate-800 cursor-pointer">
                        <X className="w-5 h-5" />
                    </button>
                    <div>
                        <div className="flex items-center gap-2">
                            <h1 className="text-[17px] md:text-[19px] font-bold text-slate-800 tracking-tight">
                                {asset ? 'Edit Asset' : parentAssetId ? 'Add Sub-Asset' : 'Create Asset'}
                            </h1>
                            {parentAssetId && !asset && (
                                <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-primary/10 text-primary border border-primary/20">
                                    <Layers className="w-3 h-3" />
                                    Parent: {activeParentName}
                                </span>
                            )}
                        </div>
                        {parentAssetId && !asset && (
                            <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                                Adding child asset under <strong className="text-slate-800">{activeParentName}</strong>
                            </p>
                        )}
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <button onClick={onClose} className="px-5 py-2 text-[13px] font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer">
                        Cancel
                    </button>
                    <button 
                        onClick={handleSubmit}
                        disabled={isSubmitting || createAsset.isPending || updateAsset.isPending || createHierarchy.isPending}
                        className="px-6 py-2.5 bg-primary text-white text-[13px] font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer flex items-center gap-2"
                    >
                        {(isSubmitting || createAsset.isPending || updateAsset.isPending || createHierarchy.isPending) && (
                            <Loader2 className="w-4 h-4 animate-spin" />
                        )}
                        {isSubmitting || createAsset.isPending || updateAsset.isPending || createHierarchy.isPending
                            ? 'Saving...'
                            : asset
                            ? 'Save Changes'
                            : isAddingChildTiers && singleChildTiers.filter(t => t.name.trim()).length > 0
                            ? `Create ${singleChildTiers.filter(t => t.name.trim()).length + 1} Assets in 1 Click`
                            : 'Create Asset'}
                    </button>
                </div>
            </header>

            <div className="flex-1 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden bg-slate-50/20">
                {/* Main Content Area */}
                <main className="flex-1 overflow-y-visible md:overflow-y-auto bg-card px-6 py-8 md:px-16 md:py-10">
                    <div className="max-w-[760px] mx-auto space-y-10">

                        {/* Section: Asset Information */}
                                <section className="space-y-6">
                            <SectionHeader 
                                title="Asset Information" 
                                subtitle="Name, make and identity details." 
                            />

                            <div className="space-y-6">
                                <div>
                                    <Label required>Name</Label>
                                    <input 
                                        type="text" 
                                        value={name} 
                                        onChange={(e) => setName(e.target.value)}
                                        className={cn(
                                            "w-full h-11 bg-card border rounded-xl px-4 text-[14px] font-medium text-slate-800 outline-none transition-all placeholder:text-slate-400 focus:ring-2 focus:ring-primary/20",
                                            triedSubmit && !name ? "border-rose-200 focus:border-rose-400" : "border-border focus:border-primary"
                                        )}
                                        placeholder="e.g. Centrifugal Pump CP-01"
                                    />
                                    {triedSubmit && !name && <p className="text-[12px] font-medium text-rose-500 mt-1">Name is required</p>}
                                </div>

                                <div>
                                    <div className="flex items-center justify-between">
                                        <Label>Description</Label>
                                        <span className="text-[11px] font-medium text-slate-400">{description.length}/1000</span>
                                    </div>
                                    <textarea 
                                        value={description}
                                        onChange={(e) => setDescription(e.target.value)}
                                        className="w-full min-h-[100px] bg-card border border-border rounded-xl p-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 resize-none shadow-2xs"
                                        placeholder="What it does, where it sits, anything useful to know…"
                                    />
                                </div>

                                <div className={cn("grid grid-cols-1 md:grid-cols-2 gap-5 relative", dropdowns.category ? "z-50" : "z-10")}>
                                    <div>
                                        <Label>Model</Label>
                                        <input 
                                            type="text" 
                                            value={model} 
                                            onChange={(e) => setModel(e.target.value)} 
                                            className="w-full h-11 bg-card border border-border rounded-xl px-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 shadow-2xs" 
                                            placeholder="e.g. 50TCQ-024"
                                        />
                                    </div>
                                    <div>
                                        <Label>Manufacturer</Label>
                                        <input 
                                            type="text" 
                                            value={manufacturer} 
                                            onChange={(e) => setManufacturer(e.target.value)} 
                                            className="w-full h-11 bg-card border border-border rounded-xl px-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 shadow-2xs" 
                                            placeholder="e.g. Carrier, Siemens"
                                        />
                                    </div>
                                    <div>
                                        <Label>Serial Number</Label>
                                        <input 
                                            type="text" 
                                            value={serialNumber} 
                                            onChange={(e) => setSerialNumber(e.target.value)} 
                                            className="w-full h-11 bg-card border border-border rounded-xl px-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 shadow-2xs" 
                                            placeholder="e.g. SN-8837192"
                                        />
                                    </div>
                                    <div className={cn("relative", dropdowns.category ? "z-50" : "z-10")}>
                                        <div className="flex items-center justify-between mb-1.5">
                                            <Label>Segment / Category</Label>
                                            <span className="text-[11px] font-semibold text-muted-foreground">Select S1–S6 or custom</span>
                                        </div>

                                        <div className="relative">
                                            <button 
                                                type="button"
                                                onClick={() => toggleDropdown('category')} 
                                                className="w-full h-11 bg-card border border-border rounded-xl px-4 flex items-center justify-between text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all shadow-2xs cursor-pointer hover:border-slate-400"
                                            >
                                                <div className="flex items-center gap-2 truncate">
                                                    {(() => {
                                                        const segMeta = getSegMeta(category) || getAssetSegmentMeta(category);
                                                        if (segMeta) {
                                                            return (
                                                                <span className={cn("px-2 py-0.5 rounded text-[11px] font-semibold border shrink-0", segMeta.badgeColor)}>
                                                                    {segMeta.code}
                                                                </span>
                                                            );
                                                        }
                                                        return null;
                                                    })()}
                                                    <span className={!category ? "text-slate-400 font-normal" : "text-slate-800 font-medium truncate"}>
                                                        {category || "Select Category"}
                                                    </span>
                                                </div>
                                                <ChevronDown className={cn("w-4 h-4 text-slate-400 transition-transform duration-200 shrink-0", dropdowns.category && "rotate-180")} />
                                            </button>
                                            
                                            {dropdowns.category && (
                                                <>
                                                    <div 
                                                        className="fixed inset-0 z-[90]" 
                                                        onClick={() => toggleDropdown('category')} 
                                                    />
                                                    <div className="absolute top-[calc(100%+6px)] left-0 right-0 bg-card rounded-xl border border-slate-200 shadow-2xl z-[100] max-h-[340px] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                                                        {/* Search bar inside dropdown */}
                                                        <div className="p-2 border-b border-border bg-slate-50/70">
                                                            <div className="relative">
                                                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                                                                <input 
                                                                    type="text"
                                                                    value={categorySearch}
                                                                    onChange={(e) => setCategorySearch(e.target.value)}
                                                                    placeholder="Search or type custom category..."
                                                                    className="w-full pl-8.5 pr-3 py-1.5 bg-card border border-border rounded-lg text-[13px] font-medium text-slate-800 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                                                    onClick={(e) => e.stopPropagation()}
                                                                    autoFocus
                                                                />
                                                            </div>
                                                        </div>

                                                        {/* Category items list */}
                                                        <div className="overflow-y-auto max-h-[260px] py-1 custom-scrollbar">
                                                            {category && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setCategory('');
                                                                        setCategorySearch('');
                                                                        toggleDropdown('category');
                                                                    }}
                                                                    className="w-full text-left px-4 py-2 hover:bg-slate-50 text-[12px] font-semibold text-rose-500 transition-colors flex items-center justify-between cursor-pointer border-b border-slate-100"
                                                                >
                                                                    <span>Clear selection</span>
                                                                    <X className="w-3.5 h-3.5" />
                                                                </button>
                                                            )}

                                                            {/* Group 1: System Standard Segments (S1 to S6) */}
                                                            {filteredCategories.filter(c => c.isSegment && !c.isCustom).length > 0 && (
                                                                <div>
                                                                    <div className="px-3 py-1.5 bg-muted/60 text-[11px] font-semibold text-muted-foreground border-b border-border/40 flex items-center justify-between">
                                                                        <span>System Standard Segments (S1–S6)</span>
                                                                        <span className="text-[11px] font-semibold opacity-70">Industrial Classification</span>
                                                                    </div>
                                                                    {filteredCategories.filter(c => c.isSegment && !c.isCustom).map((c: any) => {
                                                                        const seg = getSegMeta(c.name) || getAssetSegmentMeta(c.name);
                                                                        const isSelected = category === c.name || (seg && category.startsWith(seg.code + ':'));
                                                                        return (
                                                                            <button 
                                                                                key={c.id || c.name} 
                                                                                type="button"
                                                                                onClick={() => { 
                                                                                    setCategory(c.name); 
                                                                                    setCategorySearch('');
                                                                                    toggleDropdown('category'); 
                                                                                }} 
                                                                                className={cn(
                                                                                    "w-full text-left px-3.5 py-2 hover:bg-slate-50 text-[13px] transition-all flex items-start justify-between group cursor-pointer gap-2 border-b border-slate-100/60",
                                                                                    isSelected ? "bg-primary/5 text-primary font-bold" : "text-slate-700"
                                                                                )}
                                                                            >
                                                                                <div className="flex items-start gap-2.5 min-w-0">
                                                                                    {seg ? (
                                                                                        <span className={cn("px-2 py-0.5 rounded text-[10.5px] font-semibold border shrink-0 mt-0.5 shadow-2xs", seg.badgeColor)}>
                                                                                            {seg.code}
                                                                                        </span>
                                                                                    ) : null}
                                                                                    <div className="flex flex-col min-w-0">
                                                                                        <span className="truncate font-semibold text-slate-800 leading-snug">{c.name}</span>
                                                                                        {c.description && (
                                                                                            <span className="text-[11px] text-muted-foreground truncate leading-normal">
                                                                                                {c.description}
                                                                                            </span>
                                                                                        )}
                                                                                    </div>
                                                                                </div>
                                                                                {isSelected && <Check className="w-4 h-4 text-primary shrink-0 mt-1" />}
                                                                            </button>
                                                                        );
                                                                    })}
                                                                </div>
                                                            )}

                                                            {/* Group 2: Customized Segments (Configured in Settings) */}
                                                            {filteredCategories.filter(c => c.isSegment && c.isCustom).length > 0 && (
                                                                <div>
                                                                    <div className="px-3 py-1.5 bg-muted/60 text-[11px] font-semibold text-muted-foreground border-b border-border/40 flex items-center justify-between mt-1">
                                                                        <span>Customized Segments</span>
                                                                        <span className="text-[11px] font-semibold text-primary">From Settings</span>
                                                                    </div>
                                                                    {filteredCategories.filter(c => c.isSegment && c.isCustom).map((c: any) => {
                                                                        const seg = getSegMeta(c.name) || getAssetSegmentMeta(c.name);
                                                                        const isSelected = category === c.name || (seg && category.startsWith(seg.code + ':'));
                                                                        return (
                                                                            <button 
                                                                                key={c.id || c.name} 
                                                                                type="button"
                                                                                onClick={() => { 
                                                                                    setCategory(c.name); 
                                                                                    setCategorySearch('');
                                                                                    toggleDropdown('category'); 
                                                                                }} 
                                                                                className={cn(
                                                                                    "w-full text-left px-3.5 py-2 hover:bg-slate-50 text-[13px] transition-all flex items-start justify-between group cursor-pointer gap-2 border-b border-slate-100/60",
                                                                                    isSelected ? "bg-primary/5 text-primary font-bold" : "text-slate-700"
                                                                                )}
                                                                            >
                                                                                <div className="flex items-start gap-2.5 min-w-0">
                                                                                    <span className={cn("px-2 py-0.5 rounded text-[10.5px] font-semibold border shrink-0 mt-0.5 shadow-2xs", c.badgeColor || seg?.badgeColor)}>
                                                                                        {c.code}
                                                                                    </span>
                                                                                    <div className="flex flex-col min-w-0">
                                                                                        <span className="truncate font-semibold text-slate-800 leading-snug">{c.name}</span>
                                                                                        {c.description && (
                                                                                            <span className="text-[11px] text-muted-foreground truncate leading-normal">
                                                                                                {c.description}
                                                                                            </span>
                                                                                        )}
                                                                                    </div>
                                                                                </div>
                                                                                {isSelected && <Check className="w-4 h-4 text-primary shrink-0 mt-1" />}
                                                                            </button>
                                                                        );
                                                                    })}
                                                                </div>
                                                            )}

                                                            {/* Group 3: Legacy / Uncategorized (Only if existing asset has another value) */}
                                                            {filteredCategories.filter(c => !c.isSegment).length > 0 && (
                                                                <div>
                                                                    <div className="px-3 py-1.5 bg-muted/60 text-[11px] font-semibold text-muted-foreground border-b border-border/40 mt-1">
                                                                        Existing / Legacy Category
                                                                    </div>
                                                                    {filteredCategories.filter(c => !c.isSegment).map((c: any) => {
                                                                        const isSelected = category === c.name;
                                                                        return (
                                                                            <button 
                                                                                key={c.id || c.name} 
                                                                                type="button"
                                                                                onClick={() => { 
                                                                                    setCategory(c.name); 
                                                                                    setCategorySearch('');
                                                                                    toggleDropdown('category'); 
                                                                                }} 
                                                                                className={cn(
                                                                                    "w-full text-left px-3.5 py-2 hover:bg-slate-50 text-[13px] font-medium transition-all flex items-center justify-between group cursor-pointer",
                                                                                    isSelected ? "bg-primary/5 text-primary font-bold" : "text-slate-700"
                                                                                )}
                                                                            >
                                                                                <span className="truncate">{c.name}</span>
                                                                                {isSelected && <Check className="w-4 h-4 text-primary shrink-0" />}
                                                                            </button>
                                                                        );
                                                                    })}
                                                                </div>
                                                            )}

                                                            {categorySearch.trim() && !filteredCategories.some(c => c.name.toLowerCase() === categorySearch.trim().toLowerCase()) && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setCategory(categorySearch.trim());
                                                                        setCategorySearch('');
                                                                        toggleDropdown('category');
                                                                    }}
                                                                    className="w-full text-left px-4 py-2.5 bg-primary/5 hover:bg-primary/10 text-primary text-[13px] font-semibold flex items-center gap-2 transition-colors cursor-pointer border-t border-slate-100"
                                                                >
                                                                    <Plus className="w-4 h-4" />
                                                                    <span>Use "{categorySearch.trim()}"</span>
                                                                </button>
                                                            )}
                                                        </div>

                                                        {/* Bottom footer linking to Settings to configure machine segments */}
                                                        <div className="p-2.5 border-t border-border bg-slate-50/95 flex items-center justify-between text-xs">
                                                            <span className="text-slate-500 font-medium">Custom machine segments</span>
                                                            <a 
                                                                href="/settings?tab=assets" 
                                                                target="_blank" 
                                                                rel="noopener noreferrer" 
                                                                className="inline-flex items-center gap-1 font-bold text-primary hover:text-primary/80 transition-colors"
                                                            >
                                                                <span>Configure in Settings</span>
                                                                <ExternalLink className="w-3.5 h-3.5" />
                                                            </a>
                                                        </div>
                                                    </div>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-[1fr,200px] gap-5">
                                    <div>
                                        <div className="flex items-center justify-between">
                                            <Label>Barcode</Label>
                                            <div className="flex gap-3">
                                                <button type="button" onClick={() => setBarcode('')} className="text-[11px] font-medium text-slate-500 hover:text-slate-700 underline cursor-pointer">Clear</button>
                                                <button type="button" onClick={generateBarcode} className="text-[11px] font-semibold text-primary hover:underline cursor-pointer">Generate Random</button>
                                            </div>
                                        </div>
                                        <div className="relative">
                                            <Barcode className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-slate-400" />
                                            <input 
                                                type="text" 
                                                value={barcode} 
                                                onChange={(e) => setBarcode(e.target.value)} 
                                                className="w-full h-11 bg-card border border-border rounded-xl pl-11 pr-4 text-[14px] font-mono font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 shadow-2xs" 
                                                placeholder="SCAN OR TYPE BARCODE" 
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <Label>Area</Label>
                                        <input 
                                            type="text" 
                                            value={area} 
                                            onChange={(e) => setArea(e.target.value)} 
                                            className="w-full h-11 bg-card border border-border rounded-xl px-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 shadow-2xs" 
                                            placeholder="e.g. Roof Section B"
                                        />
                                    </div>
                                </div>
                            </div>
                        </section>

                        {/* Section: Image */}
                        <section className="space-y-4">
                            <SectionHeader 
                                title="Main Image" 
                                subtitle="A clear photo helps technicians find it." 
                            />

                            <input 
                                type="file" 
                                id="asset-image-raw" 
                                className="hidden" 
                                onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                        const toastId = toast.loading('Uploading asset image...');
                                        try {
                                            const formData = new FormData();
                                            formData.append('file', file);
                                            const response = await api.post('/files/upload', formData, {
                                                headers: { 'Content-Type': 'multipart/form-data' }
                                            });
                                            setImageUrl(response.data.path);
                                            toast.success('Image uploaded successfully', { id: toastId });
                                        } catch (err: any) {
                                            console.error(err);
                                            toast.error(err.response?.data?.message || 'Failed to upload image', { id: toastId });
                                        }
                                    }
                                }}
                            />
                            <label 
                                htmlFor="asset-image-raw"
                                className="w-full h-[220px] border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50 flex flex-col items-center justify-center group hover:bg-card hover:border-primary/50 transition-all cursor-pointer overflow-hidden relative shadow-2xs"
                            >
                                {imageUrl ? (
                                    <img src={imageUrl} className="absolute inset-0 w-full h-full object-cover" />
                                ) : (
                                    <>
                                        <Camera className="w-10 h-10 text-slate-400 group-hover:text-primary transition-all mb-3" />
                                        <p className="text-[13px] font-medium text-slate-600">
                                            <span className="text-primary font-semibold">Browse blueprints</span> or drop image files here
                                        </p>
                                    </>
                                )}
                            </label>
                        </section>

                        {/* Section: Depreciation */}
                        <section className="space-y-6">
                            <SectionHeader 
                                title="Depreciation" 
                                subtitle="Purchase cost, dates and warranty." 
                            />

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                <div>
                                    <Label>Purchase Price</Label>
                                    <div className="relative">
                                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-semibold text-[14px]">$</span>
                                        <input 
                                            type="number" 
                                            value={purchasePrice} 
                                            onChange={(e) => setPurchasePrice(e.target.value === '' ? '' : Number(e.target.value))} 
                                            className="w-full h-11 bg-card border border-border rounded-xl pl-8 pr-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 shadow-2xs" 
                                            placeholder="0.00"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <Label>Purchase Date</Label>
                                    <input 
                                        type="date" 
                                        value={purchaseDate} 
                                        onChange={(e) => setPurchaseDate(e.target.value)} 
                                        className="w-full h-11 bg-card border border-border rounded-xl px-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all shadow-2xs" 
                                    />
                                </div>
                                <div>
                                    <Label>Residual Value</Label>
                                    <div className="relative">
                                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-semibold text-[14px]">$</span>
                                        <input 
                                            type="number" 
                                            value={residualValue} 
                                            onChange={(e) => setResidualValue(e.target.value === '' ? '' : Number(e.target.value))} 
                                            className="w-full h-11 bg-card border border-border rounded-xl pl-8 pr-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 shadow-2xs" 
                                            placeholder="0.00"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <Label>Useful Life</Label>
                                    <div className="grid grid-cols-[1fr,90px] gap-2 h-11">
                                        <input 
                                            type="number" 
                                            value={usefulLife} 
                                            onChange={(e) => setUsefulLife(e.target.value === '' ? '' : Number(e.target.value))} 
                                            className="h-full bg-card border border-border rounded-xl px-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all shadow-2xs" 
                                            placeholder="0"
                                        />
                                        <div className="h-full bg-slate-50 border border-border rounded-xl flex items-center justify-center text-[12px] font-semibold text-slate-600">Years</div>
                                    </div>
                                </div>
                            </div>
                            
                            <input 
                                type="file"
                                id="purchase-receipt-file-input"
                                className="hidden"
                                accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv"
                                onChange={handleReceiptUpload}
                            />

                            {!purchaseReceiptUrl ? (
                                <label 
                                    htmlFor="purchase-receipt-file-input"
                                    className="inline-flex items-center gap-2 text-[13px] font-semibold text-primary hover:text-primary/80 transition-all cursor-pointer select-none group"
                                >
                                    <Upload className="w-4 h-4 transition-transform group-hover:-translate-y-0.5" /> 
                                    <span>{isUploadingReceipt ? 'Uploading purchase receipt...' : 'Upload purchase receipt'}</span>
                                </label>
                            ) : (
                                <div className="flex items-center justify-between p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl shadow-2xs">
                                    <div className="flex items-center gap-3 overflow-hidden">
                                        <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                            <FileText className="w-4 h-4" />
                                        </div>
                                        <div className="overflow-hidden">
                                            <p className="text-[13px] font-bold text-slate-800 truncate" title={purchaseReceiptName || 'Purchase Receipt'}>
                                                {purchaseReceiptName || 'Purchase Receipt'}
                                            </p>
                                            <p className="text-[11px] font-medium text-emerald-600 flex items-center gap-1">
                                                <Check className="w-3 h-3" /> Receipt attached
                                            </p>
                                        </div>
                                    </div>
                                    
                                    <div className="flex items-center gap-1.5 shrink-0 ml-3">
                                        <a 
                                            href={purchaseReceiptUrl} 
                                            target="_blank" 
                                            rel="noopener noreferrer"
                                            className="p-2 hover:bg-slate-200/70 rounded-lg text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                                            title="View receipt"
                                        >
                                            <ExternalLink className="w-4 h-4" />
                                        </a>
                                        <label
                                            htmlFor="purchase-receipt-file-input"
                                            className="p-2 hover:bg-slate-200/70 rounded-lg text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                                            title="Replace receipt"
                                        >
                                            <Upload className="w-4 h-4" />
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setPurchaseReceiptUrl('');
                                                setPurchaseReceiptName('');
                                                toast.success('Purchase receipt removed');
                                            }}
                                            className="p-2 hover:bg-rose-100/70 rounded-lg text-rose-500 hover:text-rose-700 transition-colors cursor-pointer"
                                            title="Remove receipt"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            )}
                        </section>

                        {/* Section: Assigned To */}
                        <section className="space-y-6">
                            <SectionHeader 
                                title="Assigned To" 
                                subtitle="People and teams who look after this asset." 
                            />

                            <div className="space-y-5">
                                <div className="relative">
                                    <Label>Worker (Owner)</Label>
                                    <button 
                                        type="button"
                                        onClick={() => toggleDropdown('assignee')} 
                                        className="w-full h-11 bg-card border border-border rounded-xl px-4 flex items-center justify-between text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all shadow-2xs cursor-pointer hover:border-slate-400"
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="w-6 h-6 rounded-lg bg-primary/10 flex items-center justify-center">
                                                <Users className="w-3.5 h-3.5 text-primary" />
                                            </div>
                                            <span className={!assignedToId ? "text-slate-400 font-normal" : "text-slate-800"}>
                                                {users.find(u => u.userOrgId === assignedToId)?.name || "Select Technician"}
                                            </span>
                                        </div>
                                        <ChevronDown className="w-4 h-4 text-slate-400" />
                                    </button>
                                    {dropdowns.assignee && (
                                        <div className="absolute top-[calc(100%+6px)] left-0 right-0 py-2 bg-card rounded-xl border border-slate-200 shadow-xl z-[70] max-h-[300px] overflow-y-auto">
                                            <button 
                                                type="button"
                                                onClick={() => { setAssignedToId(null); toggleDropdown('assignee'); }} 
                                                className="w-full text-left px-4 py-2 hover:bg-slate-50 text-[13px] font-medium text-slate-500 transition-all cursor-pointer"
                                            >
                                                Unassigned
                                            </button>
                                            {users.map(u => (
                                                <button 
                                                    key={u.userOrgId} 
                                                    type="button"
                                                    onClick={() => { setAssignedToId(u.userOrgId); toggleDropdown('assignee'); }} 
                                                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 flex items-center justify-between transition-all font-medium text-[13px] text-slate-700 cursor-pointer"
                                                >
                                                    {u.name}
                                                    {assignedToId === u.userOrgId && <Check className="w-4 h-4 text-primary" />}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="relative">
                                    <Label>Additional Workers</Label>
                                    <button 
                                        type="button"
                                        onClick={() => toggleDropdown('workers')} 
                                        className="w-full h-11 bg-card border border-border rounded-xl px-4 flex items-center justify-between text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all shadow-2xs cursor-pointer hover:border-slate-400"
                                    >
                                        <span className={additionalWorkerIds.length === 0 ? "text-slate-400 font-normal" : "text-slate-800 font-semibold"}>
                                            {additionalWorkerIds.length > 0 ? `${additionalWorkerIds.length} Workers Chosen` : "Select Workers"}
                                        </span>
                                        <UserPlus className="w-4 h-4 text-slate-400" />
                                    </button>
                                    {dropdowns.workers && (
                                        <div className="absolute top-[calc(100%+6px)] left-0 right-0 py-3 bg-card rounded-xl border border-slate-200 shadow-xl z-[60] max-h-[350px] overflow-y-auto px-3 space-y-1">
                                            {users.map(u => (
                                                <div 
                                                    key={u.userOrgId} 
                                                    onClick={() => setAdditionalWorkerIds(prev => prev.includes(u.userOrgId) ? prev.filter(i => i !== u.userOrgId) : [...prev, u.userOrgId])}
                                                    className={cn(
                                                        "w-full px-3 py-2 rounded-lg transition-all cursor-pointer flex items-center justify-between font-medium text-[13px]",
                                                        additionalWorkerIds.includes(u.userOrgId) ? "bg-primary/10 text-primary font-semibold" : "hover:bg-slate-50 text-slate-700"
                                                    )}
                                                >
                                                    {u.name}
                                                    {additionalWorkerIds.includes(u.userOrgId) && <Check className="w-4 h-4" />}
                                                </div>
                                            ))}
                                            <div className="sticky bottom-0 bg-card pt-2 pb-1 border-t border-slate-100">
                                                <button 
                                                    type="button"
                                                    onClick={() => toggleDropdown('workers')} 
                                                    className="w-full py-2 bg-primary text-white rounded-lg font-semibold text-[13px] shadow-sm hover:bg-primary/90 transition-all cursor-pointer"
                                                >
                                                    Done
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <div className="relative">
                                    <Label>Teams</Label>
                                    <button 
                                        type="button"
                                        onClick={() => toggleDropdown('team')} 
                                        className="w-full h-11 bg-card border border-border rounded-xl px-4 flex items-center justify-between text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all shadow-2xs cursor-pointer hover:border-slate-400"
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="w-6 h-6 rounded-lg bg-primary/10 flex items-center justify-center">
                                                <Briefcase className="w-3.5 h-3.5 text-primary" />
                                            </div>
                                            <span className={!teamId ? "text-slate-400 font-normal" : "text-slate-800"}>
                                                {teams.find(t => t.id === teamId)?.name || "Select Team"}
                                            </span>
                                        </div>
                                        <ChevronDown className="w-4 h-4 text-slate-400" />
                                    </button>
                                    {dropdowns.team && (
                                        <div className="absolute top-[calc(100%+6px)] left-0 right-0 py-2 bg-card rounded-xl border border-slate-200 shadow-xl z-[50]">
                                            {teams.map(t => (
                                                <button 
                                                    key={t.id} 
                                                    type="button"
                                                    onClick={() => { setTeamId(t.id); toggleDropdown('team'); }} 
                                                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 flex items-center justify-between transition-all font-medium text-[13px] text-slate-700 cursor-pointer"
                                                >
                                                    {t.name}
                                                    {teamId === t.id && <Check className="w-4 h-4 text-primary" />}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Sub-Section: Optional On-Site Contact Person */}
                            <div className="pt-4 border-t border-slate-100 space-y-4">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <h5 className="text-[13px] font-bold text-slate-800">On-Site Contact Person</h5>
                                        <p className="text-[12px] text-slate-500 font-normal">Optional emergency or designated technician contact for this asset.</p>
                                    </div>
                                    <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">Optional</span>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <Label>Contact Name</Label>
                                        <input 
                                            type="text"
                                            placeholder="e.g. John Doe, Plant Supervisor" 
                                            value={contactName} 
                                            onChange={(e) => setContactName(e.target.value)} 
                                            className="w-full h-11 bg-card border border-border rounded-xl px-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 shadow-2xs"
                                        />
                                    </div>
                                    <div>
                                        <Label>Contact Phone / Extension</Label>
                                        <input 
                                            type="text"
                                            placeholder="e.g. +1 555-0192 or Ext. 402" 
                                            value={contactPhone} 
                                            onChange={(e) => setContactPhone(e.target.value)} 
                                            className="w-full h-11 bg-card border border-border rounded-xl px-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 shadow-2xs"
                                        />
                                    </div>
                                    <div>
                                        <Label>Role / Title</Label>
                                        <input 
                                            type="text"
                                            placeholder="e.g. Shift Lead, Machine Operator" 
                                            value={contactRole} 
                                            onChange={(e) => setContactRole(e.target.value)} 
                                            className="w-full h-11 bg-card border border-border rounded-xl px-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 shadow-2xs"
                                        />
                                    </div>
                                    <div>
                                        <Label>Contact Email</Label>
                                        <input 
                                            type="email"
                                            placeholder="e.g. contact@factory.com" 
                                            value={contactEmail} 
                                            onChange={(e) => setContactEmail(e.target.value)} 
                                            className="w-full h-11 bg-card border border-border rounded-xl px-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 shadow-2xs"
                                        />
                                    </div>
                                </div>
                            </div>
                        </section>

                        {/* Section: More Information */}
                        <section className="space-y-6">
                            <SectionHeader 
                                title="More Information" 
                                subtitle="Extra details, vendor and customer." 
                            />

                            <div className="space-y-5">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div>
                                        <Label>Vendors</Label>
                                        <select 
                                            value={vendorId} 
                                            onChange={(e) => setVendorId(e.target.value)} 
                                            className="w-full h-11 bg-card border border-border rounded-xl px-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all appearance-none cursor-pointer shadow-2xs"
                                        >
                                            <option value="">Select vendors</option>
                                            {vendorsData.map(v => (
                                                <option key={v.id} value={v.id}>{v.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <Label>Customers</Label>
                                        <select 
                                            value={customerId} 
                                            onChange={(e) => setCustomerId(e.target.value)} 
                                            className="w-full h-11 bg-card border border-border rounded-xl px-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all appearance-none cursor-pointer shadow-2xs"
                                        >
                                            <option value="">Select customers</option>
                                            {customersData.map(c => (
                                                <option key={c.id} value={c.id}>{c.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div>
                                        <Label>Placed in Service Date</Label>
                                        <input 
                                            type="date" 
                                            value={placedInServiceDate} 
                                            onChange={(e) => setPlacedInServiceDate(e.target.value)} 
                                            className="w-full h-11 bg-card border border-border rounded-xl px-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all shadow-2xs" 
                                        />
                                    </div>
                                    <div>
                                        <Label>Warranty Expiration Date</Label>
                                        <input 
                                            type="date" 
                                            value={warrantyExpiry} 
                                            onChange={(e) => setWarrantyExpiry(e.target.value)} 
                                            className="w-full h-11 bg-card border border-border rounded-xl px-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all shadow-2xs" 
                                        />
                                    </div>
                                </div>

                                {/* Dynamic Custom Fields from Asset Settings */}
                                {customFields.length > 0 && (
                                    <div className="space-y-4 pt-3 border-t border-border/60">
                                        <div>
                                            <h4 className="text-[14px] font-bold text-slate-800">Custom Fields</h4>
                                            <p className="text-[12px] text-slate-500 font-normal">Fields configured in Asset Settings.</p>
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                            {customFields.map((field: any) => (
                                                <div key={field.id}>
                                                    <Label>{field.label}</Label>
                                                    {field.type === 'Multi-Line Text' ? (
                                                        <textarea
                                                            value={customFieldValues[field.label] || ''}
                                                            onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.label]: e.target.value }))}
                                                            rows={3}
                                                            className="w-full bg-card border border-border rounded-xl p-3 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none placeholder:text-slate-400 shadow-2xs"
                                                            placeholder={`Enter ${field.label}...`}
                                                        />
                                                    ) : field.type === 'Dropdown' && field.options?.length > 0 ? (
                                                        <select
                                                            value={customFieldValues[field.label] || ''}
                                                            onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.label]: e.target.value }))}
                                                            className="w-full h-11 bg-card border border-border rounded-xl px-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary appearance-none cursor-pointer shadow-2xs"
                                                        >
                                                            <option value="">Select {field.label}...</option>
                                                            {field.options.map((opt: string) => (
                                                                <option key={opt} value={opt}>{opt}</option>
                                                            ))}
                                                        </select>
                                                    ) : field.type === 'Date' ? (
                                                        <input
                                                            type="date"
                                                            value={customFieldValues[field.label] || ''}
                                                            onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.label]: e.target.value }))}
                                                            className="w-full h-11 bg-card border border-border rounded-xl px-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary shadow-2xs"
                                                        />
                                                    ) : field.type === 'Number' || field.type === 'Currency' ? (
                                                        <input
                                                            type="number"
                                                            value={customFieldValues[field.label] || ''}
                                                            onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.label]: e.target.value }))}
                                                            className="w-full h-11 bg-card border border-border rounded-xl px-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary shadow-2xs placeholder:text-slate-400"
                                                            placeholder={field.type === 'Currency' ? '0.00' : '0'}
                                                        />
                                                    ) : (
                                                        <input
                                                            type="text"
                                                            value={customFieldValues[field.label] || ''}
                                                            onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.label]: e.target.value }))}
                                                            className="w-full h-11 bg-card border border-border rounded-xl px-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary shadow-2xs placeholder:text-slate-400"
                                                            placeholder={`Enter ${field.label}...`}
                                                        />
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                <div>
                                    <Label>Add Internal Documentation</Label>
                                    <textarea 
                                        value={notes} 
                                        onChange={(e) => setNotes(e.target.value)} 
                                        rows={4} 
                                        className="w-full bg-card border border-border rounded-xl p-4 text-[14px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none placeholder:text-slate-400 shadow-2xs" 
                                        placeholder="Any other details…" 
                                    />
                                </div>

                                <input
                                    type="file"
                                    ref={warrantyFileInputRef}
                                    className="hidden"
                                    onChange={handleWarrantyUpload}
                                    accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp"
                                />

                                {warrantyFileUrl ? (
                                    <div className="flex items-center justify-between p-3.5 bg-emerald-50/60 border border-emerald-200/80 rounded-xl transition-all">
                                        <div className="flex items-center gap-3 min-w-0 flex-1 pr-3">
                                            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                                                <ShieldCheck className="w-4 h-4" />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-[11px] font-bold text-emerald-700">Warranty Document</span>
                                                    <span className="text-[11px] bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded font-medium">Active</span>
                                                </div>
                                                <p className="text-[13px] font-semibold text-slate-800 truncate mt-0.5">
                                                    {warrantyFileName || 'Warranty File Attached'}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                            <a
                                                href={getAssetImageUrl(warrantyFileUrl) || warrantyFileUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="p-1.5 text-slate-500 hover:text-primary hover:bg-white rounded-lg transition-colors cursor-pointer"
                                                title="View Document"
                                            >
                                                <ExternalLink className="w-4 h-4" />
                                            </a>
                                            <button
                                                type="button"
                                                onClick={() => warrantyFileInputRef.current?.click()}
                                                className="px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 hover:bg-white rounded-lg border border-slate-200 transition-colors cursor-pointer"
                                            >
                                                Replace
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleRemoveWarranty}
                                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                                title="Remove Warranty Document"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <button 
                                        type="button"
                                        onClick={() => warrantyFileInputRef.current?.click()} 
                                        disabled={isUploadingWarranty}
                                        className="flex items-center gap-2 text-[13px] font-medium text-primary hover:underline transition-all cursor-pointer disabled:opacity-50"
                                    >
                                        {isUploadingWarranty ? (
                                            <>
                                                <Loader2 className="w-4 h-4 animate-spin text-primary" /> Uploading warranty file...
                                            </>
                                        ) : (
                                            <>
                                                <ShieldCheck className="w-4 h-4 text-primary" /> Add warranty file
                                            </>
                                        )}
                                    </button>
                                )}
                            </div>
                        </section>

                        {/* Section: Parts */}
                        <section className="space-y-4">
                            <div className="flex items-center justify-between border-b border-border/70 pb-3">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-[17px] font-bold text-slate-800 tracking-tight">Parts</h3>
                                        {selectedParts.length > 0 && (
                                            <span className="text-[11px] font-bold bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                                                {selectedParts.length} linked
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-[13px] text-slate-500 font-normal">BOM associations for technical maintenance.</p>
                                </div>
                                <button 
                                    type="button" 
                                    onClick={() => setIsPartPickerOpen(true)} 
                                    className="h-9 px-4 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg text-[12px] font-semibold text-slate-700 transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    {selectedParts.length > 0 ? 'Add More Parts' : 'Add Parts'}
                                </button>
                            </div>

                            {selectedParts.length === 0 ? (
                                <div 
                                    onClick={() => setIsPartPickerOpen(true)}
                                    className="p-12 flex flex-col items-center justify-center text-center space-y-3 bg-slate-50/50 rounded-2xl border-2 border-dashed border-slate-200 hover:border-primary/40 hover:bg-slate-50 transition-all cursor-pointer group"
                                >
                                    <Package className="w-8 h-8 text-slate-300 group-hover:text-primary transition-colors" />
                                    <div>
                                        <p className="text-[13px] font-medium text-slate-600">No parts added yet</p>
                                        <p className="text-[11px] font-semibold text-primary mt-0.5">Click to search and attach spare parts</p>
                                    </div>
                                </div>
                            ) : (
                                <div className="border border-border rounded-2xl overflow-hidden bg-card shadow-2xs">
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-[13px]">
                                            <thead className="bg-slate-50 border-b border-border text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                                                <tr>
                                                    <th className="px-4 py-3">Part Details</th>
                                                    <th className="px-4 py-3">Part #</th>
                                                    <th className="px-4 py-3">Stock</th>
                                                    <th className="px-4 py-3 text-center">Qty Needed</th>
                                                    <th className="px-4 py-3 text-right">Action</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-border">
                                                {selectedParts.map((part) => (
                                                    <tr key={part.partId} className="hover:bg-slate-50/60 transition-colors">
                                                        <td className="px-4 py-3">
                                                            <div className="font-semibold text-slate-800">{part.name}</div>
                                                            {part.category && (
                                                                <span className="text-[11px] text-slate-400 font-normal">{part.category}</span>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3 font-medium text-slate-600">
                                                            {part.partNumber || '-'}
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <span className={cn(
                                                                "text-[11px] font-bold px-2 py-0.5 rounded",
                                                                (part.inStock || 0) > 0 
                                                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200" 
                                                                    : "bg-rose-50 text-rose-700 border border-rose-200"
                                                            )}>
                                                                {(part.inStock || 0) > 0 ? `${part.inStock} in stock` : 'Out of stock'}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <div className="flex items-center justify-center gap-1">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleUpdatePartQty(part.partId, -1)}
                                                                    className="w-6 h-6 rounded border border-border bg-card flex items-center justify-center text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                                                                >
                                                                    <Minus className="w-3 h-3" />
                                                                </button>
                                                                <span className="w-8 text-center font-bold text-slate-800 text-[12px]">
                                                                    {part.quantityNeeded}
                                                                </span>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleUpdatePartQty(part.partId, 1)}
                                                                    className="w-6 h-6 rounded border border-border bg-card flex items-center justify-center text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                                                                >
                                                                    <Plus className="w-3 h-3" />
                                                                </button>
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-3 text-right">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleRemovePart(part.partId)}
                                                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                                                title="Unlink part"
                                                            >
                                                                <Trash2 className="w-4 h-4" />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}
                        </section>

                        {/* Section: Files */}
                        <section className="space-y-4 pb-12">
                            <div className="flex items-center justify-between border-b border-border/70 pb-3">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-[17px] font-bold text-slate-800 tracking-tight">Files</h3>
                                        {attachedFiles.length > 0 && (
                                            <span className="text-[11px] font-bold bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                                                {attachedFiles.length} file{attachedFiles.length !== 1 ? 's' : ''}
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-[13px] text-slate-500 font-normal">External technical documentation and blueprints.</p>
                                </div>
                            </div>

                            <input
                                type="file"
                                ref={fileUploadInputRef}
                                multiple
                                className="hidden"
                                onChange={handleFilesUploadInput}
                            />

                            {/* Attached Files List */}
                            {attachedFiles.length > 0 && (
                                <div className="space-y-2">
                                    <h5 className="text-[12px] font-bold text-slate-700">Attached Documents ({attachedFiles.length})</h5>
                                    <div className="grid grid-cols-1 gap-2">
                                        {attachedFiles.map((file, idx) => {
                                            const fileUrl = getAssetImageUrl(file.url) || file.url;
                                            return (
                                                <div 
                                                    key={`${file.url}-${idx}`}
                                                    className="flex items-center justify-between p-3 bg-card border border-border rounded-xl hover:border-slate-300 transition-all shadow-2xs"
                                                >
                                                    <div className="flex items-center gap-3 min-w-0 flex-1 pr-3">
                                                        <div className="w-8 h-8 rounded-lg bg-blue-50 text-primary flex items-center justify-center shrink-0">
                                                            <FileText className="w-4 h-4" />
                                                        </div>
                                                        <div className="min-w-0 flex-1">
                                                            <p className="text-[13px] font-semibold text-slate-800 truncate">{file.filename}</p>
                                                            <div className="flex items-center gap-2 mt-0.5">
                                                                {file.size ? (
                                                                    <span className="text-[11px] font-medium text-slate-400">
                                                                        {formatFileSize(file.size)}
                                                                    </span>
                                                                ) : null}
                                                                {file.isSavedDoc && (
                                                                    <span className="text-[11px] font-medium px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded">
                                                                        From Saved Files
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-1.5 shrink-0">
                                                        <a
                                                            href={fileUrl}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="p-1.5 text-slate-500 hover:text-primary hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                                            title="View / Download"
                                                        >
                                                            <ExternalLink className="w-4 h-4" />
                                                        </a>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRemoveAttachedFile(idx)}
                                                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                                            title="Remove file"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* Drop & Action Boxes */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div 
                                    onClick={() => fileUploadInputRef.current?.click()} 
                                    onDragOver={(e) => { e.preventDefault(); setIsDraggingFiles(true); }}
                                    onDragLeave={() => setIsDraggingFiles(false)}
                                    onDrop={handleFilesDrop}
                                    className={cn(
                                        "border-2 border-dashed rounded-2xl p-6 flex flex-col items-center justify-center gap-2 transition-all cursor-pointer select-none",
                                        isDraggingFiles 
                                            ? "border-primary bg-primary/5" 
                                            : "border-slate-200 hover:border-primary/40 hover:bg-slate-50"
                                    )}
                                >
                                    {isUploadingFiles ? (
                                        <Loader2 className="w-7 h-7 text-primary animate-spin" />
                                    ) : (
                                        <FileText className="w-7 h-7 text-slate-400" />
                                    )}
                                    <p className="text-[13px] font-medium text-slate-600">
                                        <span className="text-primary font-semibold">Upload</span> or drop files
                                    </p>
                                    <p className="text-[11px] text-slate-400 font-normal">PDF, DOC, XLS, PNG, JPG up to 10MB</p>
                                </div>

                                <div 
                                    onClick={() => setIsSavedFilesModalOpen(true)} 
                                    className="border-2 border-dashed border-slate-200 rounded-2xl p-6 flex flex-col items-center justify-center gap-2 hover:border-primary/40 hover:bg-slate-50 transition-all cursor-pointer select-none"
                                >
                                    <Link className="w-7 h-7 text-slate-400" />
                                    <p className="text-[13px] font-medium text-slate-600">Add from Saved Files</p>
                                    <p className="text-[11px] text-slate-400 font-normal">Select blueprints from company repository</p>
                                </div>
                            </div>
                        </section>

                        {/* Section: LOTO Safety & Machine Checklist */}
                        <section className="space-y-4 pt-4 border-t border-border/60">
                            <div className="flex items-center justify-between gap-4 bg-rose-50/60 border border-rose-200/80 rounded-2xl p-4">
                                <div className="flex items-start gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                                        <Lock className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <h4 className="text-[14px] font-bold text-slate-900">LOTO Safety & Checklist</h4>
                                        <p className="text-[12px] text-slate-500">
                                            Upload or define a machine-specific Lock-Out Tag-Out safety checklist. When enabled, technicians must tick every step before starting or updating work.
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={requiresLOTO}
                                    onClick={() => setRequiresLOTO(v => !v)}
                                    className={cn(
                                        "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out",
                                        requiresLOTO ? "bg-rose-600" : "bg-slate-200"
                                    )}
                                >
                                    <span
                                        className={cn(
                                            "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out",
                                            requiresLOTO ? "translate-x-5" : "translate-x-0"
                                        )}
                                    />
                                </button>
                            </div>

                            {(requiresLOTO || lotoChecklist.length > 0) && (
                                <div className="space-y-4 bg-card border border-border rounded-2xl p-4">
                                    <div>
                                        <label className="block text-[12px] font-bold text-slate-700 mb-1.5">
                                            Lockout Procedure / Isolation Notes
                                        </label>
                                        <textarea
                                            value={lockoutProcedure}
                                            onChange={(e) => setLockoutProcedure(e.target.value)}
                                            rows={2}
                                            placeholder="e.g. Isolate main 415V breaker Panel-B, bleed hydraulic accumulator to 0 PSI, apply personal padlock."
                                            className="w-full px-3 py-2 text-[13px] bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-400"
                                        />
                                    </div>

                                    <div className="flex items-center justify-between gap-3">
                                        <div>
                                            <h5 className="text-[12px] font-bold text-slate-700">
                                                Machine LOTO Checklist ({lotoChecklist.length})
                                            </h5>
                                            <p className="text-[11px] text-slate-400">
                                                Upload CSV, TXT, or Excel (.xlsx) with columns: Step Title, Instructions
                                            </p>
                                        </div>
                                        <div>
                                            <input
                                                type="file"
                                                ref={lotoFileInputRef}
                                                accept=".csv,.txt,.xlsx,.xls"
                                                className="hidden"
                                                onChange={handleLotoFileUpload}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => lotoFileInputRef.current?.click()}
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-[12px] font-semibold transition-colors cursor-pointer"
                                            >
                                                <Upload className="w-3.5 h-3.5" />
                                                Upload LOTO Checklist
                                            </button>
                                        </div>
                                    </div>

                                    {lotoChecklist.length > 0 && (
                                        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                                            {lotoChecklist.map((step, idx) => (
                                                <div
                                                    key={step.id}
                                                    className="flex items-start justify-between gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80"
                                                >
                                                    <div className="flex items-start gap-2.5 min-w-0">
                                                        <span className="w-5 h-5 rounded-full bg-rose-100 text-rose-700 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                                                            {idx + 1}
                                                        </span>
                                                        <div className="min-w-0">
                                                            <p className="text-[13px] font-semibold text-slate-800">{step.title}</p>
                                                            {step.description && (
                                                                <p className="text-[11px] text-slate-500 mt-0.5">{step.description}</p>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveLotoStep(step.id)}
                                                        className="p-1 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer shrink-0"
                                                        title="Remove step"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-slate-100">
                                        <input
                                            type="text"
                                            value={newLotoStepTitle}
                                            onChange={(e) => setNewLotoStepTitle(e.target.value)}
                                            placeholder="Step title (e.g. Shut off main isolator)"
                                            className="sm:col-span-5 px-3 py-2 text-[12px] bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-rose-400"
                                        />
                                        <input
                                            type="text"
                                            value={newLotoStepDesc}
                                            onChange={(e) => setNewLotoStepDesc(e.target.value)}
                                            placeholder="Verification instruction (optional)"
                                            className="sm:col-span-5 px-3 py-2 text-[12px] bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-rose-400"
                                        />
                                        <button
                                            type="button"
                                            onClick={handleAddLotoStep}
                                            disabled={!newLotoStepTitle.trim()}
                                            className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-slate-900 text-white text-[12px] font-semibold hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                                        >
                                            <Plus className="w-3.5 h-3.5" />
                                            Add
                                        </button>
                                    </div>
                                </div>
                            )}
                        </section>

                        {/* Section: Special Tools Required for This Machine */}
                        <section className="space-y-4 pt-4 border-t border-border/60">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="flex items-start gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-blue-50 text-primary flex items-center justify-center shrink-0">
                                        <Wrench className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <h4 className="text-[14px] font-bold text-slate-900">Special Tools for This Machine</h4>
                                        <p className="text-[12px] text-slate-500">
                                            Link calibrated or special tools from the Master Catalog, or upload a tool list to auto-add and link them.
                                        </p>
                                    </div>
                                </div>
                                <div>
                                    <input
                                        type="file"
                                        ref={machineToolsFileRef}
                                        accept=".csv,.txt,.xlsx,.xls"
                                        className="hidden"
                                        onChange={async (e) => {
                                            const file = e.target.files?.[0];
                                            if (!file) return;
                                            try {
                                                const parsed = await parseSpecialToolsFile(file);
                                                if (parsed.length === 0) {
                                                    toast.error('No tools found in uploaded file.');
                                                } else {
                                                    const upserted = await upsertMasterSpecialTools(parsed);
                                                    const newIds = upserted.map(t => t.id);
                                                    setLinkedToolIds(prev => Array.from(new Set([...prev, ...newIds])));
                                                    toast.success(`Imported & linked ${upserted.length} tool${upserted.length > 1 ? 's' : ''} to this machine`);
                                                }
                                            } catch {
                                                toast.error('Failed to parse tools file. Use CSV, TXT, or Excel (.xlsx).');
                                            } finally {
                                                e.target.value = '';
                                            }
                                        }}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => machineToolsFileRef.current?.click()}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-blue-200 bg-blue-50 text-primary hover:bg-blue-100 text-[12px] font-semibold transition-colors cursor-pointer shrink-0"
                                    >
                                        <Upload className="w-3.5 h-3.5" />
                                        Upload Machine Tools
                                    </button>
                                </div>
                            </div>

                            <div className="bg-card border border-border rounded-2xl p-4">
                                <SpecialToolsDropdown
                                    tools={masterSpecialTools}
                                    selectedToolIds={linkedToolIds}
                                    onChange={setLinkedToolIds}
                                    label="Linked Special Tools"
                                    placeholder="Search & tick special tools used on this machine..."
                                />
                            </div>
                        </section>

                        {/* Section: Child Assets embedded at bottom of asset page */}
                        {!asset && (
                            <section className="pb-12 space-y-6 pt-4 border-t border-border/60">
                                {/* Trigger Card */}
                                <div className="p-5 sm:p-6 bg-[#FFF5F5] dark:bg-rose-950/20 border border-[#F3C5C5] dark:border-rose-900/40 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
                                    <div className="flex items-start gap-3.5">
                                        <div className="w-11 h-11 rounded-xl bg-[#FADBD8] dark:bg-rose-900/40 text-[#C8374D] dark:text-rose-300 flex items-center justify-center shrink-0 mt-0.5">
                                            <GitBranch className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-2.5 flex-wrap">
                                                <h4 className="text-[15px] font-bold text-foreground">
                                                    Add Child Assets
                                                </h4>
                                                <span className="text-[11px] font-semibold px-3 py-1 rounded-full bg-[#FCE8E6] text-[#C8374D] dark:bg-rose-950 dark:text-rose-300 border border-[#F5B7B1] dark:border-rose-800">
                                                    OPTIONAL CHILD ASSETS
                                                </span>
                                            </div>
                                            <p className="text-[12px] text-muted-foreground mt-1 leading-relaxed">
                                                Automatically create and link child assets (motors, pumps, fans, sub-assemblies) beneath this parent asset in 1 click.
                                            </p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsAddingChildTiers(prev => !prev);
                                            if (!isAddingChildTiers && singleChildTiers.length === 0) {
                                                setSingleChildTiers([
                                                    createCleanTier(category || allCategories[0]?.name || ''),
                                                    createCleanTier(category || allCategories[0]?.name || '')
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
                                                <span>Hide Child Assets</span>
                                            </>
                                        ) : (
                                            <>
                                                <Plus className="w-4 h-4" />
                                                <span>Add Child Assets</span>
                                            </>
                                        )}
                                    </button>
                                </div>

                                {/* Multi-Tier Branch Rendered Underneath Form */}
                                {isAddingChildTiers && (
                                    <div className="space-y-8 animate-in fade-in duration-200 pt-2">
                                        {/* Equipment Breakdown Structure (EBS) Banner */}
                                        <div className="p-4 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent border border-primary/20 rounded-2xl flex items-start gap-3.5 shadow-xs">
                                            <div className="p-2 bg-primary/10 text-primary rounded-xl shrink-0 mt-0.5">
                                                <Sparkles className="w-5 h-5" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <h4 className="text-[14px] font-bold text-foreground">Equipment Breakdown Structure (EBS)</h4>
                                                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/25">
                                                        CHILD ASSET LINKING
                                                    </span>
                                                </div>
                                                <p className="text-[12px] text-muted-foreground mt-1 leading-relaxed">
                                                    Create an entire machinery branch in a single click: <strong>Primary Machine (Level 1) → Child Asset (Level 2) → Sub-Component (Level 3)</strong>. All child assets are atomically created and linked beneath this parent machine.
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
                                                    placeholder="e.g. Electric Motor / Cooling Fan / Air Filter"
                                                    value={singleChildPathInput}
                                                    onChange={e => setSingleChildPathInput(e.target.value)}
                                                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleParseSingleChildPath(); } }}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={handleParseSingleChildPath}
                                                    className="px-4 h-10 bg-primary/10 hover:bg-primary/20 text-primary text-[12px] font-bold rounded-lg border border-primary/25 transition-colors shrink-0 cursor-pointer"
                                                >
                                                    Auto-Fill Child Assets
                                                </button>
                                            </div>
                                            <span className="text-[11px] text-muted-foreground">
                                                Separate equipment breakdown levels with <code className="px-1.5 py-0.5 bg-muted rounded text-[11px] font-mono">/</code> or <code className="px-1.5 py-0.5 bg-muted rounded text-[11px] font-mono">&gt;</code> to populate child assets automatically.
                                            </span>
                                        </div>

                                        {/* Cascading Branch Equipment Levels */}
                                        <div>
                                            <div className="flex items-center justify-between mb-2">
                                                <Label required>Child Assets & Hierarchy Levels</Label>
                                                <span className="text-[11px] text-muted-foreground font-medium">
                                                    Chains top-to-bottom: Primary Machine → Child Asset → Sub-Component
                                                </span>
                                            </div>

                                            <div className="space-y-4">
                                                {/* Level 1: Primary Machine Node configured above */}
                                                <div className="relative pl-7 before:absolute before:left-3 before:top-4 before:bottom-0 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
                                                    <div className="absolute left-0 top-3 w-6 h-6 rounded-full text-white text-[11px] font-semibold flex items-center justify-center shadow-md bg-primary">
                                                        1
                                                    </div>

                                                    <div className="p-4 bg-card border border-border rounded-xl shadow-xs space-y-3.5">
                                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                                            <div className="flex items-center gap-2">
                                                                <span className="text-[13px] font-bold text-foreground flex items-center gap-1.5">
                                                                    Level 1: System / Primary Machine (Parent Asset)
                                                                </span>
                                                                <span className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold bg-rose-50 dark:bg-rose-950/50 px-2 py-0.5 rounded-full border border-rose-200 dark:border-rose-800">
                                                                    Parent Machine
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
                                                                    !name.trim() 
                                                                        ? "border-amber-300 focus:border-primary focus:bg-card" 
                                                                        : "border-border focus:border-primary focus:bg-card"
                                                                )}
                                                                placeholder="e.g. Air Compressor 01"
                                                                value={name}
                                                                onChange={e => setName(e.target.value)}
                                                                required
                                                            />
                                                            {!name.trim() && (
                                                                <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium mt-1">
                                                                    Enter the main asset name above first
                                                                </p>
                                                            )}
                                                        </div>

                                                        {/* Category & Model */}
                                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                                            <div>
                                                                <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                                                    Category
                                                                </label>
                                                                <select
                                                                    value={category}
                                                                    onChange={e => setCategory(e.target.value)}
                                                                    className="w-full h-8 px-2 bg-muted/40 border border-border rounded-md text-[12px] font-medium text-foreground focus:outline-none focus:border-primary cursor-pointer"
                                                                >
                                                                    <option value="">Choose category...</option>
                                                                    {allCategories.map(c => (
                                                                        <option key={c.id || c.name} value={c.name}>{c.name}</option>
                                                                    ))}
                                                                </select>
                                                            </div>

                                                            <div>
                                                                <label className="block text-[11px] font-semibold text-foreground/80 mb-1">
                                                                    Model (Optional)
                                                                </label>
                                                                <input
                                                                    className="w-full h-8 px-2.5 bg-muted/40 border border-border rounded-md text-[12px] font-medium outline-none focus:border-primary focus:bg-card transition-all placeholder:text-muted-foreground/60"
                                                                    placeholder="e.g. Atlas Copco GA 37"
                                                                    value={model}
                                                                    onChange={e => setModel(e.target.value)}
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Sub-Assembly & Component Levels (Level 2, 3...) */}
                                                {singleChildTiers.map((tier, idx) => (
                                                    <SingleChildTierCard
                                                        key={tier.id || idx}
                                                        tier={tier}
                                                        idx={idx}
                                                        totalCount={singleChildTiers.length}
                                                        primaryLocationName={locations.find(l => l.id === selectedLocationId)?.name || 'Sidebar Room'}
                                                        locations={locations}
                                                        users={users}
                                                        teams={teams}
                                                        vendorsData={vendorsData}
                                                        customersData={customersData}
                                                        allCategories={allCategories}
                                                        onUpdate={(updates) => updateSingleChildTier(idx, updates)}
                                                        onDelete={() => setSingleChildTiers(prev => prev.filter((_, i) => i !== idx))}
                                                        onUploadImage={(f) => handleSingleChildImageUpload(idx, f)}
                                                        onUploadReceipt={(f) => handleSingleChildReceiptUpload(idx, f)}
                                                        onUploadWarranty={(f) => handleSingleChildWarrantyUpload(idx, f)}
                                                        onUploadFiles={(files) => handleSingleChildFileUpload(idx, files)}
                                                        onRemoveFile={(fileIdx) => handleRemoveSingleChildFile(idx, fileIdx)}
                                                        onOpenPartsPicker={() => {
                                                            setTargetSingleChildTierForParts(idx);
                                                            setIsPartPickerOpen(true);
                                                        }}
                                                        onOpenFilesPicker={() => {
                                                            setTargetSingleChildTierForFiles(idx);
                                                            setIsSavedFilesModalOpen(true);
                                                        }}
                                                        onRemovePart={(partId) => handleRemoveSingleChildPart(idx, partId)}
                                                        onUpdatePartQty={(partId, delta) => handleAdjustSingleChildPartQty(idx, partId, delta)}
                                                        onGenerateBarcode={() => generateSingleChildBarcode(idx)}
                                                    />
                                                ))}
                                            </div>

                                            {/* Add Sub-Tier / Component Button */}
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSingleChildTiers([
                                                        ...singleChildTiers,
                                                        createCleanTier(category || allCategories[0]?.name || '')
                                                    ]);
                                                }}
                                                className="w-full mt-4 py-2.5 border border-dashed border-primary/40 hover:border-primary text-primary rounded-xl text-[12px] font-bold flex items-center justify-center gap-2 transition-all cursor-pointer bg-primary/[0.03] hover:bg-primary/5 active:scale-[0.99]"
                                            >
                                                <Plus className="w-4 h-4" />
                                                <span>Add Child Asset (Level {singleChildTiers.length + 2})</span>
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </section>
                        )}
                    </div>
                </main>

                {/* Right Sidebar: Structure And Settings */}
                <aside className="w-full md:w-[340px] border-t md:border-t-0 md:border-l border-border bg-slate-50/40 flex flex-col p-6 md:p-8 overflow-y-visible md:overflow-y-auto h-auto md:h-full space-y-8">
                    <div className="space-y-1">
                        <h4 className="text-[15px] font-bold text-slate-900 tracking-tight">Structure and Settings</h4>
                        <p className="text-[12px] text-slate-500 font-normal leading-relaxed">Where the asset sits and how it runs.</p>
                    </div>

                    {/* Sub-Section: Asset Hierarchy */}
                    <div className="space-y-4 pt-6 border-t border-slate-200">
                        <div>
                            <h5 className="text-[13px] font-bold text-slate-800">Asset Hierarchy</h5>
                            <p className="text-[12px] text-slate-500 font-normal mt-0.5">Organize assets top-down to map organizational relationships.</p>
                        </div>
                        <div className="space-y-3">
                                {parentAssetId ? (
                                    (() => {
                                        const parentLocation = activeParentObj?.locationId ? locations.find(l => l.id === activeParentObj.locationId) : null;
                                        return (
                                            <div className="p-3.5 rounded-xl border border-primary/30 bg-primary/5 space-y-3 shadow-2xs">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <span className="text-[11px] font-semibold text-primary flex items-center gap-1">
                                                            <Layers className="w-3 h-3" />
                                                            Parent Machine
                                                        </span>
                                                        <p className="text-[13px] font-bold text-slate-900 truncate mt-0.5">
                                                            {activeParentName}
                                                        </p>
                                                        {parentLocation && (
                                                            <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                                                                <MapPin className="w-3 h-3 text-primary shrink-0" />
                                                                <span>Room: <strong className="text-slate-800">{parentLocation.name}</strong></span>
                                                            </p>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-1 shrink-0">
                                                        <button
                                                            type="button"
                                                            onClick={() => setIsAssetModalOpen(true)}
                                                            className="px-2 py-1 text-[11px] font-semibold text-primary hover:bg-primary/10 rounded-lg transition-colors cursor-pointer"
                                                        >
                                                            Change
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setParentAssetId(null)}
                                                            className="p-1 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                                                            title="Remove Parent (Make Top-Level Asset)"
                                                        >
                                                            <X className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                </div>

                                                {/* Lock Location to Parent Checkbox / Toggle */}
                                                <div className="pt-2 border-t border-primary/20">
                                                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                                                        <input
                                                            type="checkbox"
                                                            checked={lockLocationToParent}
                                                            onChange={(e) => {
                                                                const checked = e.target.checked;
                                                                setLockLocationToParent(checked);
                                                                if (checked && parent?.locationId) {
                                                                    setSelectedLocationId(parent.locationId);
                                                                }
                                                            }}
                                                            className="w-4 h-4 mt-0.5 rounded text-primary focus:ring-primary cursor-pointer accent-primary shrink-0"
                                                        />
                                                        <div className="text-[11px] leading-tight space-y-0.5">
                                                            <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                                                <span>{lockLocationToParent ? '🔒 Same room as parent machine (Locked)' : '🌐 Independent room (Remote child asset)'}</span>
                                                            </div>
                                                            <p className="text-slate-500 text-[10.5px] leading-normal">
                                                                {lockLocationToParent 
                                                                    ? "Co-located part (e.g. Electric Motor, Cooling Fan). Must stay in parent's room and cannot be moved away."
                                                                    : "Distributed part (e.g. Remote Control Panel in Electrical Room). Can sit in a different room independently."}
                                                            </p>
                                                        </div>
                                                    </label>
                                                </div>
                                            </div>
                                        );
                                    })()
                                ) : (
                                    <button 
                                        type="button"
                                        onClick={() => setIsAssetModalOpen(true)} 
                                        className="w-full flex items-center justify-center py-2.5 px-4 bg-card border border-dashed border-border hover:border-primary/60 rounded-xl text-[13px] font-medium text-slate-700 hover:text-primary transition-all shadow-2xs cursor-pointer gap-2"
                                    >
                                        <Layers className="w-4 h-4 text-muted-foreground" />
                                        <span>Set Parent Asset (Optional)...</span>
                                    </button>
                                )}
                                
                                <AssetSelectionModal 
                                    isOpen={isAssetModalOpen}
                                    onClose={() => setIsAssetModalOpen(false)}
                                    assets={assets}
                                    selectedAssetId={parentAssetId}
                                    onConfirm={(selected) => {
                                        setParentAssetId(selected.id);
                                        if (lockLocationToParent && selected.locationId) {
                                            setSelectedLocationId(selected.locationId);
                                        }
                                        setIsAssetModalOpen(false);
                                    }}
                                />

                                {isAddingChildTiers && singleChildTiers.filter(t => t.name.trim()).length > 0 && (
                                    <div className="p-3 bg-[#FFF5F5] dark:bg-rose-950/20 border border-[#F3C5C5] dark:border-rose-900/40 rounded-xl space-y-1 text-[12px] animate-in fade-in duration-150">
                                        <div className="font-bold text-[#C8374D] dark:text-rose-300 flex items-center gap-1.5">
                                            <GitBranch className="w-3.5 h-3.5" />
                                            <span>Child Assets ({singleChildTiers.filter(t => t.name.trim()).length})</span>
                                        </div>
                                        <p className="text-muted-foreground text-[11px] leading-relaxed">
                                            Child assets configured below will be atomically linked under this asset.
                                        </p>
                                    </div>
                                )}
                            </div>
                    </div>

                    {/* Sub-Section: Location */}
                    <div className="space-y-4 pt-6 border-t border-slate-200">
                        <div className="flex items-center justify-between">
                            <div>
                                <h5 className="text-[13px] font-bold text-slate-800">Location <span className="text-red-500">*</span></h5>
                                <p className={cn("text-[12px] font-normal mt-0.5", triedSubmit && !selectedLocationId ? "text-rose-500" : "text-slate-500")}>
                                    {triedSubmit && !selectedLocationId ? 'Pick a location to save this asset.' : 'Where this asset is installed.'}
                                </p>
                            </div>
                            {parentAssetId && lockLocationToParent && (
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 flex items-center gap-1">
                                    <Lock className="w-2.5 h-2.5" />
                                    Locked to Parent
                                </span>
                            )}
                        </div>

                        {parentAssetId && lockLocationToParent ? (
                            <div className="p-3 bg-primary/5 border border-primary/20 rounded-xl flex items-center justify-between text-[12px]">
                                <div className="flex items-center gap-2 text-slate-900 font-semibold min-w-0">
                                    <Lock className="w-4 h-4 text-primary shrink-0" />
                                    <span className="truncate">
                                        {(() => {
                                            const parent = activeParentObj;
                                            const targetLocId = parent?.locationId || selectedLocationId;
                                            const found = locations.find(l => l.id === targetLocId);
                                            return found ? (found.hierarchyPath ? `${found.name} (${found.hierarchyPath})` : found.name) : "Parent Room";
                                        })()}
                                    </span>
                                </div>
                                <span className="text-[11px] text-slate-500 font-medium italic shrink-0">
                                    (Same as Parent)
                                </span>
                            </div>
                        ) : (
                            <div className="relative">
                                <button 
                                    type="button"
                                    onClick={() => toggleDropdown('location')} 
                                    className="w-full h-10 bg-card border border-border rounded-xl px-4 flex items-center justify-between text-[13px] font-medium text-slate-700 hover:border-slate-400 transition-all shadow-2xs cursor-pointer"
                                >
                                    <span className={!selectedLocationId ? "text-slate-400 font-normal" : "text-slate-800 truncate pr-2"}>
                                        {(() => {
                                            const found = locations.find(l => l.id === selectedLocationId);
                                            if (!found) return "Set Location...";
                                            return found.hierarchyPath ? `${found.name} (${found.hierarchyPath})` : found.name;
                                        })()}
                                    </span>
                                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                                </button>
                            {dropdowns.location && (
                                <div className="absolute top-[calc(100%+6px)] left-0 right-0 py-2 bg-card rounded-xl border border-slate-200 shadow-xl z-[80] overflow-hidden flex flex-col">
                                    <div className="p-2.5 bg-slate-50 border-b border-slate-200">
                                        <div className="relative">
                                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                                            <input 
                                                className="w-full pl-8 pr-3 py-1.5 bg-card border border-border rounded-lg text-[12px] font-medium outline-none focus:border-primary" 
                                                placeholder="Filter by room, factory, building..." 
                                                value={locationSearch} 
                                                onChange={(e) => setLocationSearch(e.target.value)} 
                                                autoFocus 
                                            />
                                        </div>
                                    </div>
                                    <div className="max-h-[220px] overflow-y-auto">
                                        <button 
                                            type="button"
                                            onClick={() => { setSelectedLocationId(null); toggleDropdown('location'); }} 
                                            className="w-full text-left px-4 py-2 hover:bg-slate-50 text-[12px] font-medium text-slate-500 italic cursor-pointer"
                                        >
                                            Global / Mobile
                                        </button>
                                        {locations.filter(l => 
                                            l.name.toLowerCase().includes(locationSearch.toLowerCase()) ||
                                            (l.hierarchyPath && l.hierarchyPath.toLowerCase().includes(locationSearch.toLowerCase()))
                                        ).map(l => (
                                            <button 
                                                key={l.id} 
                                                type="button"
                                                onClick={() => { setSelectedLocationId(l.id); toggleDropdown('location'); }} 
                                                className="w-full text-left px-4 py-2 hover:bg-slate-50 text-[12px] font-medium text-slate-700 transition-all flex items-center justify-between cursor-pointer border-b border-slate-50 last:border-0"
                                            >
                                                <div className="flex flex-col min-w-0 pr-2">
                                                    <span className="font-semibold text-slate-800 truncate">{l.name}</span>
                                                    {l.hierarchyPath && (
                                                        <span className="text-[11px] text-muted-foreground truncate">{l.hierarchyPath}</span>
                                                    )}
                                                </div>
                                                {selectedLocationId === l.id && <Check className="w-4 h-4 text-primary shrink-0" />}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                    {/* Sub-Section: Operating Hours */}
                    <div className="space-y-3 pt-6 border-t border-slate-200">
                        <div>
                            <h5 className="text-[13px] font-bold text-slate-800">Operating Hours</h5>
                            <p className="text-[12px] text-slate-500 font-normal mt-0.5">Asset-specific operational availability windows.</p>
                        </div>
                        <div className="relative">
                            <button 
                                id="operating-hours-dropdown-btn"
                                type="button"
                                onClick={() => toggleDropdown('operatingHours')}
                                className={cn(
                                    "w-full min-h-[42px] bg-card border rounded-xl flex items-center justify-between px-3.5 py-2 text-[13px] font-medium transition-all shadow-2xs cursor-pointer select-none",
                                    dropdowns.operatingHours ? "border-primary ring-2 ring-primary/20" : "border-border hover:border-slate-400",
                                    operatingHours.length > 0 ? "text-slate-800" : "text-slate-500"
                                )}
                            >
                                <div className="flex items-center gap-2 truncate">
                                    <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                                    <span className="truncate">
                                        {operatingHours.length === 0 && "Select Schedules..."}
                                        {operatingHours.length === 1 && operatingHours[0]}
                                        {operatingHours.length > 1 && `${operatingHours.length} Schedules Selected`}
                                    </span>
                                </div>
                                <ChevronDown className={cn("w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200", dropdowns.operatingHours && "rotate-180")} />
                            </button>

                            {/* Dropdown Popover */}
                            {dropdowns.operatingHours && (
                                <>
                                    {/* Backdrop to dismiss when clicking outside */}
                                    <div 
                                        className="fixed inset-0 z-[110]" 
                                        onClick={() => setDropdowns(prev => ({ ...prev, operatingHours: false }))} 
                                    />
                                    <div className="absolute top-[calc(100%+6px)] left-0 right-0 py-2 bg-card rounded-xl border border-slate-200 shadow-2xl z-[120] overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
                                        {/* Search Filter Header */}
                                        <div className="p-2.5 bg-slate-50 border-b border-slate-200 space-y-2">
                                            <div className="relative">
                                                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                                                <input 
                                                    className="w-full pl-8 pr-7 py-1.5 bg-card border border-border rounded-lg text-[12px] font-medium outline-none focus:border-primary placeholder:text-slate-400" 
                                                    placeholder="Filter schedules..." 
                                                    value={scheduleSearch} 
                                                    onChange={(e) => setScheduleSearch(e.target.value)} 
                                                    autoFocus 
                                                />
                                                {scheduleSearch && (
                                                    <button 
                                                        type="button" 
                                                        onClick={() => setScheduleSearch('')} 
                                                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                                                    >
                                                        <X className="w-3.5 h-3.5" />
                                                    </button>
                                                )}
                                            </div>
                                            <div className="flex items-center justify-between text-[11px] text-slate-500 px-0.5">
                                                <span>{operatingHours.length} selected</span>
                                                {operatingHours.length > 0 && (
                                                    <button 
                                                        type="button"
                                                        onClick={() => setOperatingHours([])}
                                                        className="text-primary hover:underline font-semibold cursor-pointer"
                                                    >
                                                        Clear all
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        {/* Schedule Options List */}
                                        <div className="max-h-[220px] overflow-y-auto p-1.5 space-y-1">
                                            {filteredSchedules.map(s => {
                                                const isSelected = operatingHours.includes(s.name);
                                                return (
                                                    <button 
                                                        key={s.id} 
                                                        type="button"
                                                        onClick={() => toggleSchedule(s.name)} 
                                                        className={cn(
                                                            "w-full text-left px-3 py-2 rounded-lg text-[12px] transition-all flex items-start justify-between gap-2 cursor-pointer border",
                                                            isSelected 
                                                                ? "bg-primary/10 border-primary/30 text-primary font-semibold" 
                                                                : "border-transparent hover:bg-slate-50 text-slate-700"
                                                        )}
                                                    >
                                                        <div className="flex flex-col flex-1 min-w-0 pr-1">
                                                            <span className="font-semibold text-slate-800 text-[12px] leading-tight truncate">
                                                                {s.name}
                                                            </span>
                                                            {s.description && (
                                                                <span className="text-[11px] text-slate-500 font-normal leading-tight mt-0.5">
                                                                    {s.description}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className={cn(
                                                            "w-4 h-4 rounded border flex items-center justify-center shrink-0 mt-0.5 transition-colors",
                                                            isSelected ? "bg-primary border-primary text-white" : "border-slate-300 bg-white"
                                                        )}>
                                                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                                                        </div>
                                                    </button>
                                                );
                                            })}

                                            {/* Fallback if search has no results: allow creating custom directly */}
                                            {filteredSchedules.length === 0 && (
                                                <div className="p-3 text-center space-y-2">
                                                    <p className="text-[12px] text-slate-500">No matching schedules found.</p>
                                                    {scheduleSearch.trim() && (
                                                        <button 
                                                            type="button"
                                                            onClick={() => handleAddCustomSchedule(scheduleSearch.trim())}
                                                            className="w-full py-1.5 px-2 bg-primary/10 hover:bg-primary/20 text-primary text-[11px] font-semibold rounded-lg transition-colors cursor-pointer"
                                                        >
                                                            Add "{scheduleSearch.trim()}" as custom schedule
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        {/* Custom Schedule Creation Input */}
                                        <div className="p-2 bg-slate-50 border-t border-slate-200">
                                            <div className="flex items-center gap-1.5">
                                                <input 
                                                    className="flex-1 px-2.5 py-1.5 bg-card border border-border rounded-lg text-[11px] outline-none focus:border-primary placeholder:text-slate-400"
                                                    placeholder="Custom window (e.g. 6am-2pm Mon-Thu)..."
                                                    value={customScheduleInput}
                                                    onChange={(e) => setCustomScheduleInput(e.target.value)}
                                                    onKeyDown={(e) => {
                                                        if (e.key === 'Enter') {
                                                            e.preventDefault();
                                                            handleAddCustomSchedule();
                                                        }
                                                    }}
                                                />
                                                <button 
                                                    type="button"
                                                    onClick={() => handleAddCustomSchedule()}
                                                    disabled={!customScheduleInput.trim()}
                                                    className="px-2.5 py-1.5 bg-primary text-white text-[11px] font-semibold rounded-lg hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-all shrink-0 cursor-pointer"
                                                >
                                                    Add
                                                </button>
                                            </div>
                                        </div>

                                        {/* Done Button */}
                                        <div className="p-2 border-t border-slate-100 bg-card">
                                            <button 
                                                type="button"
                                                onClick={() => setDropdowns(prev => ({ ...prev, operatingHours: false }))} 
                                                className="w-full py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold text-[12px] shadow-sm transition-all cursor-pointer"
                                            >
                                                Done
                                            </button>
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>

                        {/* Selected Schedules Badges / Tags */}
                        {operatingHours.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                                {operatingHours.map(sched => (
                                    <span 
                                        key={sched} 
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-primary/10 text-primary border border-primary/20 animate-in fade-in duration-150"
                                    >
                                        <Clock className="w-3 h-3 shrink-0" />
                                        <span className="truncate max-w-[200px]">{sched}</span>
                                        <button 
                                            type="button"
                                            onClick={() => toggleSchedule(sched)}
                                            className="hover:text-primary/70 hover:bg-primary/20 rounded-full p-0.5 transition-colors cursor-pointer"
                                            title="Remove"
                                        >
                                            <X className="w-3 h-3" />
                                        </button>
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Sub-Section: Check In/Out */}
                    <div className="space-y-4 pt-6 border-t border-slate-200">
                        <div>
                            <h5 className="text-[13px] font-bold text-slate-800">Check In/Out</h5>
                        </div>
                        <label className="flex items-center gap-3 cursor-pointer group select-none">
                            <div 
                                onClick={() => setTrackCheckInOut(!trackCheckInOut)}
                                className={cn(
                                    "w-11 h-6 rounded-full relative transition-all duration-300",
                                    trackCheckInOut ? "bg-primary" : "bg-slate-300"
                                )}
                            >
                                <div className={cn(
                                    "absolute top-1 w-4 h-4 bg-white rounded-full transition-all duration-300 shadow-sm",
                                    trackCheckInOut ? "left-6" : "left-1"
                                )} />
                            </div>
                            <span className="text-[13px] font-semibold text-slate-700 group-hover:text-slate-900 transition-colors">
                                Track Check Ins/Outs
                            </span>
                        </label>
                    </div>
                </aside>
            </div>

            {/* Modal: Saved Files Picker */}
            <SavedFilesPickerModal
                isOpen={isSavedFilesModalOpen}
                onClose={() => {
                    setIsSavedFilesModalOpen(false);
                    setTargetSingleChildTierForFiles(null);
                }}
                onSelect={handleSavedFilesConfirmed}
                alreadySelectedUrls={
                    targetSingleChildTierForFiles !== null && singleChildTiers[targetSingleChildTierForFiles]
                        ? singleChildTiers[targetSingleChildTierForFiles].attachments.map(f => f.url)
                        : attachedFiles.map(f => f.url)
                }
            />

            {/* Modal: Part Picker (BOM) */}
            <AssetPartPickerModal
                isOpen={isPartPickerOpen}
                onClose={() => {
                    setIsPartPickerOpen(false);
                    setTargetSingleChildTierForParts(null);
                }}
                onConfirm={handlePartsConfirmed}
                alreadySelectedPartIds={
                    targetSingleChildTierForParts !== null && singleChildTiers[targetSingleChildTierForParts]
                        ? singleChildTiers[targetSingleChildTierForParts].parts.map(p => p.partId)
                        : selectedParts.map(p => p.partId)
                }
            />
        </div>
    );
};
