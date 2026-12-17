import { useState, useRef, useEffect, useMemo } from 'react';
import { Plus, Info, ChevronDown, Trash, Loader2, Upload, FileText, CheckCircle2, Image as ImageIcon, ExternalLink, Paperclip } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import toast from 'react-hot-toast';
import { useVendors, useTeams, useLocations, useCustomers, useUsers, useParts, useCategoriesByType } from '../hooks/useData';
import { useUserRole } from '../hooks/useUserRole';
import { SavedFilesPickerModal, type SavedDocument } from './SavedFilesPickerModal';
import { getAssetImageUrl } from '../lib/media';
import { ImageViewerModal } from './ImageViewerModal';
import { AddCategoryModal } from './AddCategoryModal';
import { useAssetSettings } from '../hooks/useAssetSettings';

interface CreatePartModalProps {
    isOpen: boolean;
    onClose: () => void;
    part?: any;
}

export const CreatePartModal = ({ isOpen, onClose, part }: CreatePartModalProps) => {
    const queryClient = useQueryClient();
    const { isAdmin, isOwner } = useUserRole();
    const [expandedSections, setExpandedSections] = useState<string[]>(['Part Details', 'Inventory Lines']);
    
    const toggleSection = (section: string) => {
        setExpandedSections(prev => 
            prev.includes(section) 
                ? prev.filter(s => s !== section)
                : [...prev, section]
        );
    };
    
    const { data: vendorsRes } = useVendors();
    const { data: teamsRes } = useTeams();
    const { data: locationsRes } = useLocations();
    const { data: customersRes } = useCustomers();
    const { data: usersRes } = useUsers();

    const vendors = Array.isArray(vendorsRes) ? vendorsRes : (vendorsRes?.items || []);
    const teams = Array.isArray(teamsRes) ? teamsRes : (teamsRes?.items || []);
    const locations = Array.isArray(locationsRes) ? locationsRes : (locationsRes?.items || []);
    const customers = Array.isArray(customersRes) ? customersRes : (customersRes?.items || []);
    const users = Array.isArray(usersRes) ? usersRes : (usersRes?.items || []);

    const { data: partCategories = [], createCategory } = useCategoriesByType('PART');
    const { data: partsData } = useParts();
    const allParts = Array.isArray(partsData) ? partsData : (partsData?.items || []);
    const { fields: customFieldsQuery } = useAssetSettings('PART');
    const customFields = customFieldsQuery?.data || [];
    const [isAddCategoryModalOpen, setIsAddCategoryModalOpen] = useState(false);

    const allCategories = useMemo(() => {
        const map = new Map<string, { id?: string; name: string }>();
        partCategories.forEach((cat: any) => {
            if (cat.name) map.set(cat.name.toLowerCase(), { id: cat.id, name: cat.name });
        });
        allParts.forEach((p: any) => {
            const cat = p.category?.trim();
            if (cat && !map.has(cat.toLowerCase())) {
                map.set(cat.toLowerCase(), { id: p.categoryId, name: cat });
            }
        });
        return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
    }, [allParts, partCategories]);

    const [attachments, setAttachments] = useState<Array<{
        id?: string;
        filename: string;
        url: string;
        mimeType?: string;
        size?: number;
    }>>(() => {
        if (part?.attachments && Array.isArray(part.attachments)) {
            return part.attachments.map((a: any) => ({
                id: a.id,
                filename: a.filename || a.name || 'document',
                url: a.url,
                mimeType: a.mimeType,
                size: a.size
            }));
        }
        if (part?.imageUrl) {
            return [{
                filename: 'Part Image',
                url: part.imageUrl,
                mimeType: 'image/jpeg',
                size: 0
            }];
        }
        return [];
    });
    const [isUploading, setIsUploading] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [isSavedFilesModalOpen, setIsSavedFilesModalOpen] = useState(false);
    const [viewerImage, setViewerImage] = useState<{ url: string; title: string; subtitle?: string } | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [formData, setFormData] = useState({
        name: part?.name || '',
        partNumber: part?.partNumber || '',
        description: part?.description || '',
        category: part?.category || part?.categoryRef?.name || '',
        categoryId: part?.categoryId || '',
        tags: part?.tags || '',
        manufacturer: part?.manufacturer || '',
        isNonStock: false,
        isCritical: part?.criticality === 'CRITICAL',
        autoReorderEnabled: part?.autoReorderEnabled || false,
        vendorId: part?.vendorId || '',
        customerId: part?.customerId || '',
        teamId: part?.teamId || '',
        assignedToId: part?.assignedToId || '',
        notes: '',
        additionalInfo: '',
        customFields: (part?.customFields as Record<string, any>) || {},
        inventoryLines: part?.inventoryLines?.length > 0 ? part.inventoryLines.map((line: any) => ({
            id: line.id,
            locationId: line.locationId || '',
            area: line.binLocation || line.area || '',
            minQty: line.minQuantity ?? line.minQty ?? 5,
            maxQty: line.maxQuantity ?? line.maxQty ?? 100,
            quantity: line.quantity ?? line.availableQty ?? 0,
            cost: line.cost || 0,
            barcode: line.barcode || ''
        })) : [
            { locationId: part?.locationId || '', area: part?.binLocation || '', minQty: part?.minQuantity || 5, maxQty: part?.maxQuantity || 100, quantity: part?.quantity || 0, cost: part?.cost || 0, barcode: part?.barcode || '' }
        ]
    });

    useEffect(() => {
        if (isOpen) {
            setFormData({
                name: part?.name || '',
                partNumber: part?.partNumber || '',
                description: part?.description || '',
                category: part?.category || part?.categoryRef?.name || '',
                categoryId: part?.categoryId || '',
                tags: part?.tags || '',
                manufacturer: part?.manufacturer || '',
                isNonStock: false,
                isCritical: part?.criticality === 'CRITICAL',
                autoReorderEnabled: part?.autoReorderEnabled || false,
                vendorId: part?.vendorId || '',
                customerId: part?.customerId || '',
                teamId: part?.teamId || '',
                assignedToId: part?.assignedToId || '',
                notes: '',
                additionalInfo: '',
                customFields: (part?.customFields as Record<string, any>) || {},
                inventoryLines: part?.inventoryLines?.length > 0 ? part.inventoryLines.map((line: any) => ({
                    id: line.id,
                    locationId: line.locationId || '',
                    area: line.binLocation || line.area || '',
                    minQty: line.minQuantity ?? line.minQty ?? 5,
                    maxQty: line.maxQuantity ?? line.maxQty ?? 100,
                    quantity: line.quantity ?? line.availableQty ?? 0,
                    cost: line.cost || 0,
                    barcode: line.barcode || ''
                })) : [
                    { locationId: part?.locationId || '', area: part?.binLocation || '', minQty: part?.minQuantity || 5, maxQty: part?.maxQuantity || 100, quantity: part?.quantity || 0, cost: part?.cost || 0, barcode: part?.barcode || '' }
                ]
            });

            if (part?.attachments && Array.isArray(part.attachments)) {
                setAttachments(part.attachments.map((a: any) => ({
                    id: a.id,
                    filename: a.filename || a.name || 'document',
                    url: a.url,
                    mimeType: a.mimeType,
                    size: a.size
                })));
            } else if (part?.imageUrl) {
                setAttachments([{
                    filename: 'Part Image',
                    url: part.imageUrl,
                    mimeType: 'image/jpeg',
                    size: 0
                }]);
            } else {
                setAttachments([]);
            }
        }
    }, [isOpen, part]);

    const addInventoryLine = () => {
        setFormData({
            ...formData,
            inventoryLines: [
                ...formData.inventoryLines,
                { locationId: '', area: '', minQty: 5, maxQty: 100, quantity: 0, cost: 0, barcode: '' }
            ]
        });
    };

    const removeInventoryLine = (index: number) => {
        if (formData.inventoryLines.length <= 1) {
            toast.error('At least one inventory line is required');
            return;
        }
        setFormData({
            ...formData,
            inventoryLines: formData.inventoryLines.filter((_, i) => i !== index)
        });
    };

    const updateInventoryLine = (index: number, field: string, value: any) => {
        const newLines = [...formData.inventoryLines];
        (newLines[index] as any)[field] = value;
        setFormData({ ...formData, inventoryLines: newLines });
    };

    const handleFileUpload = async (files: FileList | File[]) => {
        const fileList = Array.from(files);
        if (fileList.length === 0) return;

        setIsUploading(true);
        const toastId = toast.loading(`Uploading ${fileList.length > 1 ? `${fileList.length} files...` : 'file...'}`);

        try {
            const uploadedItems: Array<{ filename: string; url: string; mimeType: string; size: number }> = [];

            for (const file of fileList) {
                const uploadFormData = new FormData();
                uploadFormData.append('file', file);
                uploadFormData.append('folder', 'parts');

                const res = await api.post('/files/upload', uploadFormData, {
                    headers: { 'Content-Type': 'multipart/form-data' }
                });

                const fileUrl = res.data?.url || res.data?.path || (typeof res.data === 'string' ? res.data : '');
                if (fileUrl) {
                    uploadedItems.push({
                        filename: res.data?.originalName || res.data?.originalname || res.data?.filename || file.name,
                        url: fileUrl,
                        mimeType: res.data?.mimeType || res.data?.mimetype || file.type || 'application/octet-stream',
                        size: res.data?.size || file.size
                    });
                }
            }

            setAttachments(prev => [...prev, ...uploadedItems]);
            toast.success(`Uploaded successfully`, { id: toastId });
        } catch (err: any) {
            console.error('File upload failed:', err);
            toast.error(err.response?.data?.message || 'Failed to upload file', { id: toastId });
        } finally {
            setIsUploading(false);
        }
    };

    const handleSelectSavedFiles = (selectedDocs: SavedDocument[]) => {
        const newAttachments = selectedDocs.map(doc => ({
            filename: doc.filename,
            url: doc.url,
            mimeType: doc.mimeType,
            size: doc.size
        }));
        setAttachments(prev => {
            const existingUrls = new Set(prev.map(a => a.url));
            const filteredNew = newAttachments.filter(a => !existingUrls.has(a.url));
            return [...prev, ...filteredNew];
        });
        toast.success(`Attached ${selectedDocs.length} file(s) from saved repository`);
    };

    const removeAttachment = (index: number) => {
        setAttachments(prev => prev.filter((_, i) => i !== index));
    };

    const createMutation = useMutation({
        mutationFn: async (data: any) => {
            const firstLine = data.inventoryLines[0] || {};
            const totalQty = data.inventoryLines?.reduce((sum: number, l: any) => sum + (Number(l.quantity) || 0), 0);
            
            let currentTags: string[] = [];
            if (Array.isArray(data.tags)) {
                currentTags = [...data.tags];
            } else if (typeof data.tags === 'string' && data.tags.trim()) {
                currentTags = data.tags.split(',').map((t: string) => t.trim()).filter(Boolean);
            }
            if (data.isNonStock) {
                if (!currentTags.includes('non-stock')) currentTags.push('non-stock');
            } else {
                currentTags = currentTags.filter((t: string) => t.toLowerCase() !== 'non-stock');
            }

            const payload = {
                name: data.name,
                partNumber: data.partNumber,
                description: data.description,
                category: data.category,
                categoryId: data.categoryId || undefined,
                tags: currentTags.join(', '),
                criticality: data.isCritical ? 'CRITICAL' : 'MEDIUM',
                autoReorderEnabled: data.autoReorderEnabled,
                quantity: totalQty !== undefined ? totalQty : Number(firstLine.quantity) || 0,
                minQuantity: data.isNonStock ? 0 : (Number(firstLine.minQty) || 0),
                maxQuantity: Number(firstLine.maxQty) || 100,
                cost: Number(firstLine.cost) || 0,
                binLocation: firstLine.area || undefined,
                barcode: firstLine.barcode || undefined,
                locationId: firstLine.locationId || undefined,
                vendorId: data.vendorId || undefined,
                customerId: data.customerId || undefined,
                teamId: data.teamId || undefined,
                assignedToId: data.assignedToId || undefined,
                manufacturer: data.manufacturer || undefined,
                customFields: data.customFields || {},
                attachments,
                inventoryLines: data.inventoryLines.map((line: any) => ({
                    id: line.id,
                    locationId: line.locationId || undefined,
                    area: line.area || undefined,
                    minQty: data.isNonStock ? 0 : (Number(line.minQty) || 0),
                    maxQty: line.maxQty ? Number(line.maxQty) : undefined,
                    quantity: Number(line.quantity) || 0,
                    cost: Number(line.cost) || 0,
                    barcode: line.barcode || undefined
                }))
            };

            if (part?.id) {
                return api.patch(`/parts/${part.id}`, payload);
            }
            return api.post('/parts', payload);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['parts'] });
            toast.success(part?.id ? 'Part Updated Successfully' : 'Part Created Successfully');
            onClose();
        },
        onError: (error: any) => {
            const message = error.response?.data?.message || `Failed to ${part?.id ? 'update' : 'create'} part`;
            toast.error(message);
        }
    });

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] bg-[#F8F9FA] flex flex-col">
            {/* Minimal Header */}
            <div className="h-14 bg-card border-b border-border px-6 flex items-center justify-between shrink-0">
               <div className="flex items-center gap-4">
                  <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 transition-colors">
                     <ChevronDown className="w-5 h-5 rotate-90" />
                  </button>
                  <h2 className="text-[13px] font-bold text-foreground">{part ? 'Edit Part' : 'New Part'}</h2>
               </div>
               <div className="flex items-center gap-3">
                   <button onClick={onClose} type="button" className="h-8 px-4 border border-slate-300 rounded text-xs font-semibold text-foreground/90 hover:bg-muted/50 transition-colors">Cancel</button>
                   <button onClick={() => createMutation.mutate(formData)} disabled={createMutation.isPending} className="h-8 px-4 bg-primary rounded text-xs font-semibold text-white hover:bg-primary transition-colors tracking-wide">{createMutation.isPending ? 'SAVING...' : (part ? 'Save Changes' : 'Create Part')}</button>
               </div>
            </div>

            {/* Scrolling Form View */}
            <div className="flex-1 overflow-y-auto custom-scrollbar w-full">
                <div className="max-w-[760px] mx-auto py-8">
                    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); createMutation.mutate(formData); }}>
                        
                        {/* Part Details Card (Always Expanded) */}
                        <div className="bg-card rounded-xl shadow-[0_2px_8px_-4px_rgba(0,0,0,0.05)] border border-border p-6 space-y-6">
                            <h3 className="text-sm font-bold text-foreground">Part Details</h3>
                            
                            <div className="grid grid-cols-2 gap-x-6 gap-y-5">
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-bold text-slate-600">Part Name <span className="text-red-500">*</span></label>
                                    <input required type="text" value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})} className="w-full h-9 px-3 border border-slate-300 rounded text-xs text-foreground focus:outline-none focus:border-primary/80" />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-bold text-slate-600">Part Number <span className="text-red-500">*</span></label>
                                    <input required type="text" value={formData.partNumber} onChange={(e) => setFormData({...formData, partNumber: e.target.value})} className="w-full h-9 px-3 border border-slate-300 rounded text-xs text-foreground focus:outline-none focus:border-primary/80" />
                                </div>
                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between">
                                        <label className="text-[11px] font-bold text-slate-600">Category</label>
                                        <button
                                            type="button"
                                            onClick={() => setIsAddCategoryModalOpen(true)}
                                            className="text-[10px] font-bold text-primary hover:text-primary/90 flex items-center gap-0.5 transition-colors"
                                        >
                                            <Plus className="w-3 h-3" />
                                            <span>New Category</span>
                                        </button>
                                    </div>
                                    <div className="relative">
                                        <select
                                            value={formData.categoryId || formData.category || ''}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                if (val === '__NEW__') {
                                                    setIsAddCategoryModalOpen(true);
                                                    return;
                                                }
                                                const found = allCategories.find((c) => c.id === val || c.name === val);
                                                if (found) {
                                                    setFormData({ ...formData, categoryId: found.id || '', category: found.name });
                                                } else {
                                                    setFormData({ ...formData, categoryId: '', category: val });
                                                }
                                            }}
                                            className="w-full h-9 px-3 border border-slate-300 rounded text-xs text-foreground focus:outline-none focus:border-primary/80 appearance-none bg-card cursor-pointer pr-8"
                                        >
                                            <option value="">Select Category</option>
                                            {allCategories.map((cat, i) => (
                                                <option key={cat.id || i} value={cat.id || cat.name}>{cat.name}</option>
                                            ))}
                                            <option value="__NEW__">+ Add New Category...</option>
                                        </select>
                                        <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    </div>
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-bold text-slate-600">Tags</label>
                                    <div className="relative">
                                        <select value={formData.tags} onChange={(e) => setFormData({...formData, tags: e.target.value})} className="w-full h-9 px-3 border border-slate-300 rounded text-xs text-foreground focus:outline-none focus:border-primary/80 appearance-none bg-card cursor-pointer">
                                            <option value="">Select Categories</option>
                                        </select>
                                        <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    </div>
                                </div>
                                <div className="space-y-1.5 col-span-2">
                                    <label className="text-[11px] font-bold text-slate-600">Description</label>
                                    <textarea rows={3} value={formData.description} onChange={(e) => setFormData({...formData, description: e.target.value})} className="w-full p-3 border border-slate-300 rounded text-xs text-foreground focus:outline-none focus:border-primary/80 resize-none" />
                                </div>
                                
                                <div className="col-span-2 mt-2 space-y-3">
                                    <div 
                                        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                                        onDragLeave={(e) => { e.preventDefault(); setIsDragging(false); }}
                                        onDrop={(e) => {
                                            e.preventDefault();
                                            setIsDragging(false);
                                            if (e.dataTransfer.files) handleFileUpload(e.dataTransfer.files);
                                        }}
                                        className={cn(
                                            "w-full py-5 border-2 border-dashed rounded-lg flex items-center justify-center gap-3 transition-all",
                                            isDragging ? "border-primary bg-primary/10 scale-[1.005]" : "border-slate-300 bg-background hover:bg-slate-50/50"
                                        )}
                                    >
                                        <button 
                                            type="button" 
                                            onClick={() => fileInputRef.current?.click()} 
                                            disabled={isUploading}
                                            className="h-8 px-4 bg-card border border-border rounded text-[11px] font-bold text-foreground/90 shadow-xs hover:bg-muted/60 transition-colors flex items-center gap-1.5"
                                        >
                                            {isUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" /> : <Upload className="w-3.5 h-3.5 text-slate-500" />}
                                            Upload
                                        </button>
                                        <span className="text-[11px] text-slate-400 font-medium">or Drop Image / Documents</span>
                                        <input 
                                            ref={fileInputRef}
                                            type="file" 
                                            multiple 
                                            accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"
                                            onChange={(e) => {
                                                if (e.target.files && e.target.files.length > 0) {
                                                    handleFileUpload(e.target.files);
                                                    e.target.value = '';
                                                }
                                            }}
                                            className="hidden" 
                                        />
                                    </div>
                                    
                                    <div className="flex items-center justify-between">
                                        <button 
                                            type="button" 
                                            onClick={() => setIsSavedFilesModalOpen(true)}
                                            className="text-[12px] font-semibold text-primary hover:underline flex items-center gap-1.5"
                                        >
                                            <Paperclip className="w-3.5 h-3.5" />
                                            Add from Saved Files
                                        </button>
                                        {attachments.length > 0 && (
                                            <span className="text-xs font-semibold text-slate-500">
                                                {attachments.length} {attachments.length === 1 ? 'file attached' : 'files attached'}
                                            </span>
                                        )}
                                    </div>

                                    {/* Attachments preview list */}
                                    {attachments.length > 0 && (
                                        <div className="space-y-2 pt-1">
                                            {attachments.map((file, idx) => {
                                                const isImg = file.mimeType?.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(file.url || file.filename);
                                                return (
                                                    <div 
                                                        key={idx}
                                                        className="flex items-center justify-between p-2.5 bg-card border border-slate-200 rounded-lg shadow-2xs hover:border-slate-300 transition-colors"
                                                    >
                                                        <div className="flex items-center gap-3 overflow-hidden">
                                                            {isImg ? (
                                                                <div 
                                                                    onClick={() => setViewerImage({ url: getAssetImageUrl(file.url)!, title: file.filename })}
                                                                    className="w-10 h-10 rounded-md border border-slate-200 overflow-hidden shrink-0 cursor-pointer hover:ring-2 hover:ring-primary/40 transition-all bg-slate-100 flex items-center justify-center relative group/thumb"
                                                                    title="Click to view full image"
                                                                >
                                                                    <img 
                                                                        src={getAssetImageUrl(file.url)!} 
                                                                        alt={file.filename} 
                                                                        className="w-full h-full object-cover group-hover/thumb:scale-110 transition-transform"
                                                                    />
                                                                    <div className="absolute inset-0 bg-black/25 opacity-0 group-hover/thumb:opacity-100 flex items-center justify-center transition-opacity">
                                                                        <ExternalLink className="w-3.5 h-3.5 text-white" />
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <div className="w-10 h-10 rounded-md bg-blue-50 border border-blue-100 flex items-center justify-center text-primary shrink-0">
                                                                    <FileText className="w-5 h-5" />
                                                                </div>
                                                            )}
                                                            <div className="flex flex-col min-w-0">
                                                                <span className="text-xs font-bold text-foreground truncate max-w-[320px]">{file.filename}</span>
                                                                <span className="text-[10px] text-muted-foreground uppercase font-semibold">
                                                                    {file.size ? `${(file.size / 1024).toFixed(1)} KB` : 'Ready'} {isImg ? '· Image' : '· Document'}
                                                                </span>
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-2 shrink-0">
                                                            <a 
                                                                href={getAssetImageUrl(file.url)!} 
                                                                target="_blank" 
                                                                rel="noreferrer"
                                                                className="px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-primary transition-colors flex items-center gap-1 border border-slate-200 rounded hover:bg-slate-50"
                                                            >
                                                                <ExternalLink className="w-3 h-3" />
                                                                View
                                                            </a>
                                                            <button 
                                                                type="button" 
                                                                onClick={() => removeAttachment(idx)}
                                                                className="p-1 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors"
                                                                title="Remove file"
                                                            >
                                                                <Trash className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                                <div className="col-span-2 space-y-4 mt-6">
                                    <label className="flex items-start gap-4 cursor-pointer group">
                                        <div className={cn("mt-0 w-8 h-4.5 rounded-full relative transition-colors duration-200 ease-in-out shrink-0", formData.isNonStock ? "bg-primary" : "bg-slate-300")}>
                                            <div className={cn("w-3.5 h-3.5 bg-card rounded-full absolute top-0.5 transition-transform duration-200 shadow-sm", formData.isNonStock ? "translate-x-[14px]" : "translate-x-0.5")} />
                                        </div>
                                        <div>
                                            <p className="text-[12px] font-bold text-slate-800 leading-tight">This is a non-stock part</p>
                                            <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">Non-stock parts are not regularly kept in inventory and are often purchased on-demand. These parts won't trigger low or out-of-stock alerts.</p>
                                        </div>
                                        <input 
                                            type="checkbox" 
                                            className="hidden" 
                                            checked={formData.isNonStock} 
                                            onChange={() => {
                                                const next = !formData.isNonStock;
                                                setFormData({
                                                    ...formData,
                                                    isNonStock: next,
                                                    inventoryLines: formData.inventoryLines.map(l => ({
                                                        ...l,
                                                        minQty: next ? 0 : (l.minQty === 0 ? 5 : l.minQty)
                                                    }))
                                                });
                                            }} 
                                        />
                                    </label>
                                    
                                    <label className="flex items-start gap-4 cursor-pointer group">
                                        <div className={cn("mt-0 w-8 h-4.5 rounded-full relative transition-colors duration-200 ease-in-out shrink-0", formData.isCritical ? "bg-primary" : "bg-slate-300")}>
                                            <div className={cn("w-3.5 h-3.5 bg-card rounded-full absolute top-0.5 transition-transform duration-200 shadow-sm", formData.isCritical ? "translate-x-[14px]" : "translate-x-0.5")} />
                                        </div>
                                        <div>
                                            <p className="text-[12px] font-bold text-slate-800 leading-tight">This is a critical part</p>
                                            <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">Critical parts are essential for operations and require immediate attention when low or out-of-stock to prevent downtime or disruptions.</p>
                                        </div>
                                        <input type="checkbox" className="hidden" checked={formData.isCritical} onChange={() => setFormData({...formData, isCritical: !formData.isCritical})} />
                                    </label>

                                    {(isAdmin || isOwner) && (
                                        <label className="flex items-start gap-4 cursor-pointer group">
                                            <div className={cn("mt-0 w-8 h-4.5 rounded-full relative transition-colors duration-200 ease-in-out shrink-0", formData.autoReorderEnabled ? "bg-primary" : "bg-slate-300")}>
                                                <div className={cn("w-3.5 h-3.5 bg-card rounded-full absolute top-0.5 transition-transform duration-200 shadow-sm", formData.autoReorderEnabled ? "translate-x-[14px]" : "translate-x-0.5")} />
                                            </div>
                                            <div>
                                                <p className="text-[12px] font-bold text-slate-800 leading-tight">Enable Automatic Purchase Orders</p>
                                                <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">If enabled, a Purchase Order will automatically be generated overnight when this part's stock drops below its minimum quantity.</p>
                                            </div>
                                            <input type="checkbox" className="hidden" checked={formData.autoReorderEnabled} onChange={() => setFormData({...formData, autoReorderEnabled: !formData.autoReorderEnabled})} />
                                        </label>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Custom Fields Card (from Parts Settings) */}
                        {customFields.length > 0 && (
                            <div className="bg-card rounded-xl shadow-[0_2px_8px_-4px_rgba(0,0,0,0.05)] border border-border p-6 space-y-4">
                                <div>
                                    <h3 className="text-sm font-bold text-foreground">Custom Fields</h3>
                                    <p className="text-[11px] text-muted-foreground mt-0.5">Custom specifications configured in Parts & Inventory Settings.</p>
                                </div>
                                <div className="grid grid-cols-2 gap-x-6 gap-y-4">
                                    {customFields.map((field: any) => (
                                        <div key={field.id} className={field.type === 'Multi-Line Text' ? "col-span-2 space-y-1.5" : "space-y-1.5"}>
                                            <label className="text-[11px] font-bold text-slate-600">{field.label}</label>
                                            {field.type === 'Multi-Line Text' ? (
                                                <textarea
                                                    rows={3}
                                                    value={formData.customFields?.[field.label] || ''}
                                                    onChange={(e) => setFormData(prev => ({
                                                        ...prev,
                                                        customFields: { ...prev.customFields, [field.label]: e.target.value }
                                                    }))}
                                                    placeholder={`Enter ${field.label}...`}
                                                    className="w-full p-2.5 border border-slate-300 rounded text-xs text-foreground focus:outline-none focus:border-primary/80 resize-none shadow-2xs"
                                                />
                                            ) : field.type === 'Dropdown' && field.options?.length > 0 ? (
                                                <div className="relative">
                                                    <select
                                                        value={formData.customFields?.[field.label] || ''}
                                                        onChange={(e) => setFormData(prev => ({
                                                            ...prev,
                                                            customFields: { ...prev.customFields, [field.label]: e.target.value }
                                                        }))}
                                                        className="w-full h-9 px-3 border border-slate-300 rounded text-xs text-foreground focus:outline-none focus:border-primary/80 appearance-none bg-card cursor-pointer pr-8 shadow-2xs"
                                                    >
                                                        <option value="">Select {field.label}...</option>
                                                        {field.options.map((opt: string) => (
                                                            <option key={opt} value={opt}>{opt}</option>
                                                        ))}
                                                    </select>
                                                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                                </div>
                                            ) : field.type === 'Date' ? (
                                                <input
                                                    type="date"
                                                    value={formData.customFields?.[field.label] || ''}
                                                    onChange={(e) => setFormData(prev => ({
                                                        ...prev,
                                                        customFields: { ...prev.customFields, [field.label]: e.target.value }
                                                    }))}
                                                    className="w-full h-9 px-3 border border-slate-300 rounded text-xs text-foreground focus:outline-none focus:border-primary/80 shadow-2xs"
                                                />
                                            ) : field.type === 'Number' || field.type === 'Currency' ? (
                                                <input
                                                    type="number"
                                                    step={field.precision ? String(Math.pow(10, -field.precision)) : 'any'}
                                                    value={formData.customFields?.[field.label] || ''}
                                                    onChange={(e) => setFormData(prev => ({
                                                        ...prev,
                                                        customFields: { ...prev.customFields, [field.label]: e.target.value }
                                                    }))}
                                                    placeholder={field.type === 'Currency' ? '0.00' : '0'}
                                                    className="w-full h-9 px-3 border border-slate-300 rounded text-xs text-foreground focus:outline-none focus:border-primary/80 shadow-2xs"
                                                />
                                            ) : (
                                                <input
                                                    type="text"
                                                    value={formData.customFields?.[field.label] || ''}
                                                    onChange={(e) => setFormData(prev => ({
                                                        ...prev,
                                                        customFields: { ...prev.customFields, [field.label]: e.target.value }
                                                    }))}
                                                    placeholder={`Enter ${field.label}...`}
                                                    className="w-full h-9 px-3 border border-slate-300 rounded text-xs text-foreground focus:outline-none focus:border-primary/80 shadow-2xs"
                                                />
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Inventory Lines Card */}
                        <div className="bg-card rounded-xl shadow-[0_2px_8px_-4px_rgba(0,0,0,0.05)] border border-border overflow-hidden">
                            <div 
                                className="flex items-center justify-between p-6 cursor-pointer hover:bg-muted/50 transition-colors"
                                onClick={() => toggleSection('Inventory Lines')}
                            >
                                <div className="flex items-center gap-2">
                                    <h3 className="text-sm font-bold text-foreground">Inventory Lines</h3>
                                    <Info className="w-3.5 h-3.5 text-slate-400" />
                                </div>
                                <div className="flex items-center gap-4">
                                    <span className="text-[11px] font-semibold text-primary hover:underline flex items-center gap-1">Show Inventory Settings <ChevronDown className="w-3 h-3 -rotate-90"/></span>
                                    <ChevronDown className={cn("w-4 h-4 text-slate-400 transition-transform", expandedSections.includes('Inventory Lines') ? "rotate-180" : "")} />
                                </div>
                            </div>
                            
                            {expandedSections.includes('Inventory Lines') && (
                                <div className="px-6 pb-6 pt-2">
                                    <div className="border border-border rounded overflow-x-auto">
                                        <table className="w-full text-left bg-card">
                                            <thead>
                                                <tr className="border-b border-border bg-background">
                                                    <th className="py-3 px-4 text-[10px] font-bold text-slate-600">Location</th>
                                                    <th className="py-3 px-4 text-[10px] font-bold text-slate-600">Area</th>
                                                    <th className="py-3 px-4 text-[10px] font-bold text-slate-600 text-center">Min QTY</th>
                                                    <th className="py-3 px-4 text-[10px] font-bold text-slate-600 text-center">Max QTY</th>
                                                    <th className="py-3 px-4 text-[10px] font-bold text-slate-600 text-center">Avail QTY</th>
                                                    <th className="py-3 px-4 text-[10px] font-bold text-slate-600 text-center">Cost</th>
                                                    <th className="py-3 px-4 text-[10px] font-bold text-slate-600">Barcode</th>
                                                    <th className="py-3 px-3"></th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {formData.inventoryLines.map((line: any, idx: number) => (
                                                    <tr key={idx} className="border-b border-slate-100 last:border-0 hover:bg-muted/50 transition-colors">
                                                        <td className="p-3">
                                                            <div className="relative">
                                                                <select value={line.locationId} onChange={(e) => updateInventoryLine(idx, 'locationId', e.target.value)} className="w-full h-8 px-2 border border-border rounded text-[11px] text-foreground focus:outline-none focus:border-primary/80 appearance-none bg-card font-medium cursor-pointer">
                                                                    <option value="">Select...</option>
                                                                    {locations?.map(loc => (
                                                                        <option key={loc.id} value={loc.id}>{loc.name}</option>
                                                                    ))}
                                                                </select>
                                                                <ChevronDown className="w-3 h-3 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                                                            </div>
                                                        </td>
                                                        <td className="p-3">
                                                            <input type="text" value={line.area} onChange={(e) => updateInventoryLine(idx, 'area', e.target.value)} className="w-20 h-8 px-2 border border-border rounded text-[11px] focus:outline-none focus:border-primary/80 bg-card" />
                                                        </td>
                                                        <td className="p-3 text-center">
                                                            <input type="number" value={line.minQty} onChange={(e) => updateInventoryLine(idx, 'minQty', Number(e.target.value))} className="w-14 h-8 px-2 text-center border border-border rounded text-[11px] focus:outline-none focus:border-primary/80 bg-card" />
                                                        </td>
                                                        <td className="p-3 text-center">
                                                            <input type="number" value={line.maxQty} onChange={(e) => updateInventoryLine(idx, 'maxQty', Number(e.target.value))} className="w-14 h-8 px-2 text-center border border-border rounded text-[11px] focus:outline-none focus:border-primary/80 bg-card" />
                                                        </td>
                                                        <td className="p-3 text-center">
                                                            <input type="number" value={line.quantity} onChange={(e) => updateInventoryLine(idx, 'quantity', Number(e.target.value))} className="w-14 h-8 px-2 text-center border border-border rounded text-[11px] focus:outline-none focus:border-primary/80 bg-card text-primary font-bold" />
                                                        </td>
                                                        <td className="p-3 text-center">
                                                            <input type="number" value={line.cost} onChange={(e) => updateInventoryLine(idx, 'cost', Number(e.target.value))} className="w-16 h-8 px-2 text-center border border-border rounded text-[11px] focus:outline-none focus:border-primary/80 bg-card" />
                                                        </td>
                                                        <td className="p-3">
                                                            <input type="text" value={line.barcode} onChange={(e) => updateInventoryLine(idx, 'barcode', e.target.value)} className="w-24 h-8 px-2 border border-border rounded text-[11px] focus:outline-none focus:border-primary/80 bg-card" />
                                                        </td>
                                                        <td className="p-3 pr-4 text-right">
                                                            <button 
                                                                type="button" 
                                                                onClick={() => removeInventoryLine(idx)}
                                                                className="text-red-400 hover:text-red-600 transition-colors p-1 rounded hover:bg-red-50"
                                                                title="Delete Line"
                                                            >
                                                                <Trash className="w-4 h-4" />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                    <button type="button" onClick={addInventoryLine} className="mt-4 h-7 px-3 border border-slate-300 rounded text-[11px] font-semibold text-foreground/90 shadow-sm hover:bg-muted/50 flex items-center gap-1.5 transition-colors">
                                        <Plus className="w-3 h-3 text-[#E87B35]" />
                                        Add Inventory Line
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Vendors & Customers Card */}
                        <div className="bg-card rounded-xl shadow-[0_2px_8px_-4px_rgba(0,0,0,0.05)] border border-border overflow-hidden">
                            <div 
                                className="flex items-center justify-between p-6 cursor-pointer hover:bg-muted/50 transition-colors"
                                onClick={() => toggleSection('Vendors and Customers')}
                            >
                                <h3 className="text-sm font-bold text-foreground">Vendors and Customers</h3>
                                <ChevronDown className={cn("w-4 h-4 text-slate-400 transition-transform", expandedSections.includes('Vendors and Customers') ? "rotate-180" : "")} />
                            </div>
                            
                            {expandedSections.includes('Vendors and Customers') && (
                                <div className="px-6 pb-6 pt-2 grid grid-cols-2 gap-6">
                                    <div className="space-y-1.5">
                                        <label className="text-[11px] font-bold text-slate-600">Vendors</label>
                                        <div className="relative">
                                            <select value={formData.vendorId} onChange={(e) => setFormData({...formData, vendorId: e.target.value})} className="w-full h-9 px-3 border border-slate-300 rounded text-xs text-foreground focus:outline-none focus:border-primary/80 appearance-none bg-card cursor-pointer">
                                                <option value="">Select Vendor</option>
                                                {vendors?.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
                                            </select>
                                            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        </div>
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-[11px] font-bold text-slate-600">Customers</label>
                                        <div className="relative">
                                            <select value={formData.customerId} onChange={(e) => setFormData({...formData, customerId: e.target.value})} className="w-full h-9 px-3 border border-slate-300 rounded text-xs text-foreground focus:outline-none focus:border-primary/80 appearance-none bg-card cursor-pointer">
                                                <option value="">Select Customer</option>
                                                {customers?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                            </select>
                                            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* People and Teams Card */}
                        <div className="bg-card rounded-xl shadow-[0_2px_8px_-4px_rgba(0,0,0,0.05)] border border-border overflow-hidden">
                            <div 
                                className="flex items-center justify-between p-6 cursor-pointer hover:bg-muted/50 transition-colors"
                                onClick={() => toggleSection('People and Teams')}
                            >
                                <h3 className="text-sm font-bold text-foreground">People and Teams</h3>
                                <ChevronDown className={cn("w-4 h-4 text-slate-400 transition-transform", expandedSections.includes('People and Teams') ? "rotate-180" : "")} />
                            </div>
                            
                            {expandedSections.includes('People and Teams') && (
                                <div className="px-6 pb-6 pt-2 grid grid-cols-2 gap-6">
                                    <div className="space-y-1.5">
                                        <label className="text-[11px] font-bold text-slate-600">People</label>
                                        <div className="relative">
                                            <select value={formData.assignedToId} onChange={(e) => setFormData({...formData, assignedToId: e.target.value})} className="w-full h-9 px-3 border border-slate-300 rounded text-xs text-foreground focus:outline-none focus:border-primary/80 appearance-none bg-card cursor-pointer">
                                                <option value="">Select Person</option>
                                                {users?.map(u => <option key={u.id} value={u.userOrgId}>{u.name}</option>)}
                                            </select>
                                            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        </div>
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-[11px] font-bold text-slate-600">Teams</label>
                                        <div className="relative">
                                            <select value={formData.teamId} onChange={(e) => setFormData({...formData, teamId: e.target.value})} className="w-full h-9 px-3 border border-slate-300 rounded text-xs text-foreground focus:outline-none focus:border-primary/80 appearance-none bg-card cursor-pointer">
                                                <option value="">Select Team</option>
                                                {teams?.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                                            </select>
                                            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Additional Information Card */}
                        <div className="bg-card rounded-xl shadow-[0_2px_8px_-4px_rgba(0,0,0,0.05)] border border-border overflow-hidden">
                            <div 
                                className="flex items-center justify-between p-6 cursor-pointer hover:bg-muted/50 transition-colors"
                                onClick={() => toggleSection('Additional Information')}
                            >
                                <h3 className="text-sm font-bold text-foreground">Additional Information</h3>
                                <ChevronDown className={cn("w-4 h-4 text-slate-400 transition-transform", expandedSections.includes('Additional Information') ? "rotate-180" : "")} />
                            </div>
                            
                            {expandedSections.includes('Additional Information') && (
                                <div className="px-6 pb-6 pt-2">
                                    <div className="space-y-1.5">
                                        <label className="text-[11px] font-bold text-slate-600">Notes</label>
                                        <textarea rows={4} value={formData.notes} onChange={(e) => setFormData({...formData, notes: e.target.value})} className="w-full p-3 border border-slate-300 rounded text-xs text-foreground focus:outline-none focus:border-primary/80 resize-none placeholder:text-slate-300" placeholder="Enter technical notes..."/>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="h-20" /> {/* Scroll Spacer */}
                    </form>
                </div>
            </div>

            {/* Saved Files Picker Modal */}
            <SavedFilesPickerModal 
                isOpen={isSavedFilesModalOpen}
                onClose={() => setIsSavedFilesModalOpen(false)}
                onSelect={handleSelectSavedFiles}
                title="Select Repository Documents & Blueprints"
            />

            {/* Lightbox Modal */}
            <ImageViewerModal 
                isOpen={!!viewerImage}
                onClose={() => setViewerImage(null)}
                imageUrl={viewerImage?.url || ''}
                title={viewerImage?.title || 'Part Image'}
                subtitle={viewerImage?.subtitle}
            />

            {isAddCategoryModalOpen && (
                <AddCategoryModal
                    isOpen={isAddCategoryModalOpen}
                    onClose={() => setIsAddCategoryModalOpen(false)}
                    categories={partCategories}
                    onCreate={(data) => {
                        createCategory.mutate(data, {
                            onSuccess: (res: any) => {
                                const newCat = res?.data;
                                if (newCat) {
                                    setFormData(prev => ({
                                        ...prev,
                                        categoryId: newCat.id,
                                        category: newCat.name
                                    }));
                                }
                                setIsAddCategoryModalOpen(false);
                                toast.success(`Category "${data.name}" added`);
                            }
                        });
                    }}
                />
            )}
        </div>
    );
};
