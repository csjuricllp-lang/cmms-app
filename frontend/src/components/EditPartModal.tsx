import { useState, useRef, useMemo } from 'react';
import { X, Info, Loader2, Upload, FileText, ExternalLink, Trash, Paperclip, Plus, ChevronDown } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import toast from 'react-hot-toast';
import { useVendors, useTeams, useCustomers, useUsers, useParts, useCategoriesByType } from '../hooks/useData';
import { cn } from '../lib/utils';
import { SavedFilesPickerModal, type SavedDocument } from './SavedFilesPickerModal';
import { getAssetImageUrl } from '../lib/media';
import { ImageViewerModal } from './ImageViewerModal';
import { useCurrency } from '../lib/currency';
import { AddCategoryModal } from './AddCategoryModal';
import { useAssetSettings } from '../hooks/useAssetSettings';

interface EditPartModalProps {
    isOpen: boolean;
    onClose: () => void;
    part: any;
}

export const EditPartModal = ({ isOpen, onClose, part }: EditPartModalProps) => {
    const queryClient = useQueryClient();
    const { data: vendors } = useVendors();
    const { data: teams } = useTeams();
    const { data: customers } = useCustomers();
    const { data: users } = useUsers();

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
        tags: Array.isArray(part?.tags) ? part.tags.join(', ') : (part?.tags || ''),
        isNonStock: Boolean(part?.tags?.includes('non-stock') || part?.status === 'Non-stock' || (part?.minQuantity === 0 && Number(part?.quantity || 0) === 0)),
        isCritical: part?.criticality === 'CRITICAL',
        assignedToId: part?.assignedToId || '',
        teamId: part?.teamId || '',
        vendorId: part?.vendorId || '',
        customerId: part?.customerId || '',
        barcode: part?.barcode || '',
        cost: part?.cost || 0,
        additionalInfo: part?.additionalInfo || '',
        customFields: (part?.customFields as Record<string, any>) || {},
        minQuantity: part?.minQuantity !== undefined && part?.minQuantity !== null ? part.minQuantity : 0,
        maxQuantity: part?.maxQuantity !== undefined && part?.maxQuantity !== null ? part.maxQuantity : '',
        sameMinQtyForAll: true,
        sameMaxQtyForAll: true,
        sameBarcodeForAll: true,
        sameCostForAll: true,
        useRandomBarcode: false
    });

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

    const editMutation = useMutation({
        mutationFn: async (data: any) => {
            // Manage non-stock tag
            let currentTags: string[] = [];
            if (Array.isArray(part?.tags)) {
                currentTags = [...part.tags];
            } else if (typeof data.tags === 'string' && data.tags.trim()) {
                currentTags = data.tags.split(',').map((t: string) => t.trim()).filter(Boolean);
            }
            if (data.isNonStock) {
                if (!currentTags.includes('non-stock')) currentTags.push('non-stock');
            } else {
                currentTags = currentTags.filter((t: string) => t.toLowerCase() !== 'non-stock');
            }

            const syncAll = Boolean(data.sameMinQtyForAll || data.sameMaxQtyForAll || data.sameCostForAll || data.sameBarcodeForAll);

            return api.patch(`/parts/${part.id}`, {
                name: data.name,
                partNumber: data.partNumber,
                description: data.description,
                category: data.category,
                categoryId: data.categoryId || undefined,
                tags: currentTags.join(', '),
                criticality: data.isCritical ? 'CRITICAL' : 'MEDIUM',
                assignedToId: data.assignedToId || undefined,
                teamId: data.teamId || undefined,
                vendorId: data.vendorId || undefined,
                customerId: data.customerId || undefined,
                barcode: data.barcode,
                cost: Number(data.cost),
                minQuantity: data.isNonStock ? 0 : (Number(data.minQuantity) || 0),
                maxQuantity: data.maxQuantity !== '' && data.maxQuantity !== undefined ? Number(data.maxQuantity) : null,
                additionalInfo: data.additionalInfo,
                customFields: data.customFields || {},
                syncAllLines: syncAll,
                attachments
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['parts'] });
            queryClient.invalidateQueries({ queryKey: ['parts', part.id] });
            toast.success('Part updated successfully');
            onClose();
        },
        onError: (err: any) => {
            toast.error(err.response?.data?.message || 'Failed to update part');
        }
    });

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/20 backdrop-blur-[2px]">
            <div className="w-full h-full bg-card flex flex-col animate-in zoom-in-95 duration-200 shadow-2xl">
                {/* Header */}
                <div className="h-16 border-b border-border px-6 flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-4">
                        <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 transition-colors">
                            <X className="w-5 h-5" />
                        </button>
                        <h2 className="text-lg font-bold text-foreground">Edit Part</h2>
                    </div>
                    <div className="flex items-center gap-3">
                        <button 
                            onClick={onClose}
                            className="h-9 px-4 border border-slate-300 rounded text-sm font-medium text-foreground/90 hover:bg-muted/50 transition-colors"
                        >
                            Cancel
                        </button>
                        <button 
                            onClick={() => editMutation.mutate(formData)}
                            className="h-9 px-4 bg-primary rounded text-sm font-medium text-white hover:bg-primary transition-colors"
                        >
                            Save Changes
                        </button>
                    </div>
                </div>

                {/* Sub Header Tab */}
                <div className="h-12 border-b border-border px-6 flex items-end">
                    <div className="h-full flex items-center border-b-2 border-primary px-1 relative -bottom-[1px]">
                        <span className="text-sm font-bold text-foreground">Details</span>
                    </div>
                </div>

                {/* Main Content Two-Column Layout */}
                <div className="flex-1 flex overflow-hidden">
                    {/* Left Column - Details */}
                    <div className="flex-1 overflow-y-auto custom-scrollbar pt-8 px-24 pb-20">
                        <div className="max-w-2xl mx-auto space-y-12">
                            {/* Details Section */}
                            <section className="space-y-6">
                                <h3 className="text-base font-bold text-foreground">Details</h3>
                                
                                <div className="space-y-2">
                                    <label className="text-xs font-medium text-slate-600">Name <span className="text-red-500">*</span></label>
                                    <input 
                                        type="text" 
                                        value={formData.name}
                                        onChange={(e) => setFormData({...formData, name: e.target.value})}
                                        className="w-full h-10 px-3 border border-slate-300 rounded text-sm text-foreground focus:outline-none focus:border-primary/80"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <label className="text-xs font-medium text-slate-600">Part Number <span className="text-red-500">*</span></label>
                                    <input 
                                        type="text" 
                                        value={formData.partNumber}
                                        onChange={(e) => setFormData({...formData, partNumber: e.target.value})}
                                        className="w-full h-10 px-3 border border-slate-300 rounded text-sm text-foreground focus:outline-none focus:border-primary/80"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <label className="text-xs font-medium text-slate-600">Description</label>
                                    <textarea 
                                        rows={3}
                                        value={formData.description}
                                        onChange={(e) => setFormData({...formData, description: e.target.value})}
                                        className="w-full p-3 border border-slate-300 rounded text-sm text-foreground focus:outline-none focus:border-primary/80 resize-none"
                                    />
                                    <div className="text-[11px] text-muted-foreground">{formData.description.length}/970</div>
                                </div>

                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <label className="text-xs font-medium text-slate-600">Category</label>
                                        <button
                                            type="button"
                                            onClick={() => setIsAddCategoryModalOpen(true)}
                                            className="text-[11px] font-bold text-primary hover:text-primary/90 flex items-center gap-1 transition-colors"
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
                                            className="w-full h-10 px-3 border border-slate-300 rounded text-sm text-foreground focus:outline-none focus:border-primary/80 appearance-none bg-card cursor-pointer pr-8"
                                        >
                                            <option value="">Select Category</option>
                                            {allCategories.map((cat, i) => (
                                                <option key={cat.id || i} value={cat.id || cat.name}>{cat.name}</option>
                                            ))}
                                            <option value="__NEW__">+ Add New Category...</option>
                                        </select>
                                        <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-xs font-medium text-slate-600">Tags</label>
                                    <div className="relative">
                                        <input 
                                            type="text" 
                                            readOnly
                                            className="w-full h-10 px-3 border border-slate-300 rounded text-sm text-foreground focus:outline-none cursor-pointer"
                                        />
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"><path d="m6 9 6 6 6-6"/></svg>
                                    </div>
                                </div>
                            </section>

                            {/* Image Section */}
                            <section className="space-y-4">
                                <div className="flex items-center justify-between">
                                    <h3 className="text-base font-bold text-foreground">Image & Technical Files</h3>
                                    <button 
                                        type="button" 
                                        onClick={() => setIsSavedFilesModalOpen(true)}
                                        className="text-xs font-semibold text-primary hover:underline flex items-center gap-1.5"
                                    >
                                        <Paperclip className="w-3.5 h-3.5" />
                                        Add from Saved Files
                                    </button>
                                </div>

                                <div 
                                    onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                                    onDragLeave={(e) => { e.preventDefault(); setIsDragging(false); }}
                                    onDrop={(e) => {
                                        e.preventDefault();
                                        setIsDragging(false);
                                        if (e.dataTransfer.files) handleFileUpload(e.dataTransfer.files);
                                    }}
                                    className={cn(
                                        "w-full max-w-md border-2 border-dashed rounded-lg flex items-center justify-center p-5 bg-background transition-all",
                                        isDragging ? "border-primary bg-primary/10" : "border-slate-300 hover:bg-slate-50/50"
                                    )}
                                >
                                    <div className="flex items-center gap-3">
                                        <button 
                                            type="button"
                                            onClick={() => fileInputRef.current?.click()}
                                            disabled={isUploading}
                                            className="h-8 px-4 bg-card border border-border rounded text-xs font-semibold text-foreground/90 shadow-sm hover:bg-muted/50 flex items-center gap-1.5"
                                        >
                                            {isUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" /> : <Upload className="w-3.5 h-3.5 text-slate-500" />}
                                            Upload
                                        </button>
                                        <span className="text-xs text-slate-400 font-medium">or Drop Image / Documents</span>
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
                                </div>

                                {/* Attached Files List */}
                                {attachments.length > 0 && (
                                    <div className="space-y-2 max-w-md">
                                        {attachments.map((file, idx) => {
                                            const isImg = file.mimeType?.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(file.url || file.filename);
                                            return (
                                                <div 
                                                    key={idx}
                                                    className="flex items-center justify-between p-2.5 bg-card border border-slate-200 rounded-lg shadow-2xs"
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
                                                            <span className="text-xs font-bold text-foreground truncate max-w-[200px]">{file.filename}</span>
                                                            <span className="text-[10px] text-muted-foreground uppercase font-semibold">
                                                                {file.size ? `${(file.size / 1024).toFixed(1)} KB` : 'Ready'}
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
                            </section>

                            {/* Assigned To Section */}
                            <section className="space-y-6">
                                <h3 className="text-base font-bold text-foreground">Assigned To</h3>
                                
                                <div className="space-y-2">
                                    <label className="text-xs font-medium text-slate-600">Workers</label>
                                    <div className="relative">
                                        <select 
                                            value={formData.assignedToId}
                                            onChange={(e) => setFormData({...formData, assignedToId: e.target.value})}
                                            className="w-full h-10 px-3 border border-slate-300 rounded text-sm text-foreground focus:outline-none focus:border-primary/80 appearance-none bg-card cursor-pointer"
                                        >
                                            <option value="">None specified</option>
                                            {users?.map(u => (
                                                <option key={u.id} value={u.userOrgId}>{u.name}</option>
                                            ))}
                                        </select>
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"><path d="m6 9 6 6 6-6"/></svg>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-xs font-medium text-slate-600">Teams</label>
                                    <div className="relative">
                                        <select 
                                            value={formData.teamId}
                                            onChange={(e) => setFormData({...formData, teamId: e.target.value})}
                                            className="w-full h-10 px-3 border border-slate-300 rounded text-sm text-foreground focus:outline-none focus:border-primary/80 appearance-none bg-card cursor-pointer"
                                        >
                                            <option value="">None specified</option>
                                            {teams?.map(t => (
                                                <option key={t.id} value={t.id}>{t.name}</option>
                                            ))}
                                        </select>
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"><path d="m6 9 6 6 6-6"/></svg>
                                    </div>
                                </div>
                            </section>

                            {/* More Information Section */}
                            <section className="space-y-6">
                                <h3 className="text-base font-bold text-foreground">More Information</h3>
                                
                                <div className="space-y-2">
                                    <label className="text-xs font-medium text-slate-600">Vendors</label>
                                    <div className="relative">
                                        <select 
                                            value={formData.vendorId}
                                            onChange={(e) => setFormData({...formData, vendorId: e.target.value})}
                                            className="w-full h-10 px-3 border border-slate-300 rounded text-sm text-foreground focus:outline-none focus:border-primary/80 appearance-none bg-card cursor-pointer"
                                        >
                                            <option value="">None specified</option>
                                            {vendors?.map(v => (
                                                <option key={v.id} value={v.id}>{v.name}</option>
                                            ))}
                                        </select>
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"><path d="m6 9 6 6 6-6"/></svg>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-xs font-medium text-slate-600">Customers</label>
                                    <div className="relative">
                                        <select 
                                            value={formData.customerId}
                                            onChange={(e) => setFormData({...formData, customerId: e.target.value})}
                                            className="w-full h-10 px-3 border border-slate-300 rounded text-sm text-foreground focus:outline-none focus:border-primary/80 appearance-none bg-card cursor-pointer"
                                        >
                                            <option value="">None specified</option>
                                            {customers?.map(c => (
                                                <option key={c.id} value={c.id}>{c.name}</option>
                                            ))}
                                        </select>
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"><path d="m6 9 6 6 6-6"/></svg>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-xs font-medium text-slate-600">Additional Information</label>
                                    <textarea 
                                        rows={3}
                                        value={formData.additionalInfo}
                                        onChange={(e) => setFormData({...formData, additionalInfo: e.target.value})}
                                        className="w-full p-3 border border-slate-300 rounded text-sm text-foreground focus:outline-none focus:border-primary/80 resize-none bg-card"
                                    />
                                </div>
                            </section>

                            {/* Custom Fields Section (from Parts Settings) */}
                            {customFields.length > 0 && (
                                <section className="space-y-4">
                                    <div>
                                        <h3 className="text-base font-bold text-foreground">Custom Fields</h3>
                                        <p className="text-xs text-muted-foreground mt-0.5">Attributes configured in Parts & Inventory Settings.</p>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {customFields.map((field: any) => (
                                            <div key={field.id} className={field.type === 'Multi-Line Text' ? "md:col-span-2 space-y-2" : "space-y-2"}>
                                                <label className="text-xs font-medium text-slate-600">{field.label}</label>
                                                {field.type === 'Multi-Line Text' ? (
                                                    <textarea
                                                        rows={3}
                                                        value={formData.customFields?.[field.label] || ''}
                                                        onChange={(e) => setFormData(prev => ({
                                                            ...prev,
                                                            customFields: { ...prev.customFields, [field.label]: e.target.value }
                                                        }))}
                                                        placeholder={`Enter ${field.label}...`}
                                                        className="w-full p-3 border border-slate-300 rounded text-sm text-foreground focus:outline-none focus:border-primary/80 resize-none bg-card shadow-2xs"
                                                    />
                                                ) : field.type === 'Dropdown' && field.options?.length > 0 ? (
                                                    <div className="relative">
                                                        <select
                                                            value={formData.customFields?.[field.label] || ''}
                                                            onChange={(e) => setFormData(prev => ({
                                                                ...prev,
                                                                customFields: { ...prev.customFields, [field.label]: e.target.value }
                                                            }))}
                                                            className="w-full h-10 px-3 border border-slate-300 rounded text-sm text-foreground focus:outline-none focus:border-primary/80 appearance-none bg-card cursor-pointer pr-8 shadow-2xs"
                                                        >
                                                            <option value="">Select {field.label}...</option>
                                                            {field.options.map((opt: string) => (
                                                                <option key={opt} value={opt}>{opt}</option>
                                                            ))}
                                                        </select>
                                                        <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                                    </div>
                                                ) : field.type === 'Date' ? (
                                                    <input
                                                        type="date"
                                                        value={formData.customFields?.[field.label] || ''}
                                                        onChange={(e) => setFormData(prev => ({
                                                            ...prev,
                                                            customFields: { ...prev.customFields, [field.label]: e.target.value }
                                                        }))}
                                                        className="w-full h-10 px-3 border border-slate-300 rounded text-sm text-foreground focus:outline-none focus:border-primary/80 shadow-2xs bg-card"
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
                                                        className="w-full h-10 px-3 border border-slate-300 rounded text-sm text-foreground focus:outline-none focus:border-primary/80 shadow-2xs bg-card"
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
                                                        className="w-full h-10 px-3 border border-slate-300 rounded text-sm text-foreground focus:outline-none focus:border-primary/80 shadow-2xs bg-card"
                                                    />
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            )}

                            {/* Files Section */}
                            <section className="space-y-6 pb-20">
                                <h3 className="text-base font-bold text-foreground">Files</h3>
                                
                                <div className="w-full max-w-sm border border-dashed border-slate-300 rounded flex flex-col items-center justify-center py-6 bg-card shrink-0">
                                    <div className="flex items-center gap-3">
                                        <button className="h-8 px-4 bg-card border border-border rounded text-xs font-medium text-foreground/90 shadow-sm hover:bg-muted/50">
                                            Upload
                                        </button>
                                        <span className="text-xs text-slate-400">or Drop Files</span>
                                    </div>
                                </div>
                                
                                <button className="text-sm font-medium text-primary hover:underline">
                                    Add from Saved Files
                                </button>
                            </section>

                        </div>
                    </div>

                    {/* Right Column - Inventory Settings (Sticky/Scroll mapped independently) */}
                    <div className="w-[360px] border-l border-border bg-card overflow-y-auto custom-scrollbar shrink-0 shadow-[-4px_0_15px_-3px_rgba(0,0,0,0.05)]">
                        <div className="p-8 space-y-10">
                            
                            <div>
                                <h3 className="text-lg font-bold text-foreground mb-2">Inventory Settings</h3>
                                <p className="text-[13px] text-slate-600 leading-relaxed max-w-[280px]">
                                    This data is managed per individual inventory line unless specified here.
                                </p>
                            </div>

                            <div className="space-y-4">
                                <span className="inline-block px-2 py-1 bg-primary/10 text-primary text-xs font-bold rounded">
                                    General
                                </span>
                                <div className="space-y-4 pl-1">
                                    <label 
                                        className="flex items-start gap-4 cursor-pointer group select-none"
                                        onClick={() => {
                                            const nextNonStock = !formData.isNonStock;
                                            setFormData(prev => ({
                                                ...prev,
                                                isNonStock: nextNonStock,
                                                minQuantity: nextNonStock ? 0 : (prev.minQuantity === 0 ? 5 : prev.minQuantity)
                                            }));
                                        }}
                                    >
                                        <div className={cn(
                                            "mt-0.5 w-4 h-4 rounded-[3px] border flex items-center justify-center transition-colors",
                                            formData.isNonStock ? "bg-primary border-primary text-white" : "border-slate-300 bg-card group-hover:border-primary/80"
                                        )}>
                                            {formData.isNonStock && <CheckIcon />}
                                        </div>
                                        <div className="flex items-center gap-1.5 flex-1">
                                            <span className="text-[13px] text-foreground/90 font-medium">This is a non-stock part</span>
                                            <Info className="w-3.5 h-3.5 text-slate-400" />
                                        </div>
                                    </label>
                                    <label 
                                        className="flex items-start gap-4 cursor-pointer group select-none"
                                        onClick={() => setFormData(prev => ({ ...prev, isCritical: !prev.isCritical }))}
                                    >
                                        <div className={cn(
                                            "mt-0.5 w-4 h-4 rounded-[3px] border flex items-center justify-center transition-colors",
                                            formData.isCritical ? "bg-primary border-primary text-white" : "border-slate-300 bg-card group-hover:border-primary/80"
                                        )}>
                                            {formData.isCritical && <CheckIcon />}
                                        </div>
                                        <span className="text-[13px] text-foreground/90 font-medium flex-1">This is a critical part</span>
                                    </label>
                                </div>
                            </div>

                            <div className="h-px bg-slate-200" />

                            <div className="space-y-4">
                                <h4 className="text-[13px] font-bold text-foreground">Minimum Qty Threshold</h4>
                                <p className="text-[12px] text-slate-600">Stock is 'low' when below this threshold</p>
                                <label 
                                    className="flex items-start gap-4 cursor-pointer group pt-1 select-none"
                                    onClick={() => setFormData(prev => ({ ...prev, sameMinQtyForAll: !prev.sameMinQtyForAll }))}
                                >
                                    <div className={cn(
                                        "mt-0.5 w-4 h-4 rounded-[3px] border flex items-center justify-center transition-colors",
                                        formData.sameMinQtyForAll ? "bg-primary border-primary text-white" : "border-slate-300 bg-card group-hover:border-primary/80"
                                    )}>
                                        {formData.sameMinQtyForAll && <CheckIcon />}
                                    </div>
                                    <span className="text-[13px] text-foreground/90 font-medium flex-1">Same for all inventory lines</span>
                                </label>
                                <div className="ml-8 w-[calc(100%-32px)]">
                                    <input 
                                        type="number" 
                                        min="0"
                                        disabled={formData.isNonStock}
                                        value={formData.minQuantity}
                                        onChange={(e) => setFormData({...formData, minQuantity: e.target.value})}
                                        placeholder={formData.isNonStock ? "0 (Non-stock item)" : "Enter min threshold (e.g. 5)"}
                                        className={cn(
                                            "w-full h-9 px-3 border border-slate-300 rounded text-sm text-foreground bg-card focus:border-primary/80 focus:outline-none",
                                            formData.isNonStock && "opacity-60 bg-muted/50 cursor-not-allowed"
                                        )}
                                    />
                                </div>
                            </div>

                            <div className="h-px bg-slate-200" />

                            <div className="space-y-4">
                                <h4 className="text-[13px] font-bold text-foreground">Maximum Qty Threshold</h4>
                                <p className="text-[12px] text-slate-600">Reorder quantities will be recommended based on this threshold. Stock exceeding this value will be marked as Excess.</p>
                                <label 
                                    className="flex items-start gap-4 cursor-pointer group pt-1 select-none"
                                    onClick={() => setFormData(prev => ({ ...prev, sameMaxQtyForAll: !prev.sameMaxQtyForAll }))}
                                >
                                    <div className={cn(
                                        "mt-0.5 w-4 h-4 rounded-[3px] border flex items-center justify-center transition-colors",
                                        formData.sameMaxQtyForAll ? "bg-primary border-primary text-white" : "border-slate-300 bg-card group-hover:border-primary/80"
                                    )}>
                                        {formData.sameMaxQtyForAll && <CheckIcon />}
                                    </div>
                                    <span className="text-[13px] text-foreground/90 font-medium flex-1">Same for all inventory lines</span>
                                </label>
                                <div className="ml-8 w-[calc(100%-32px)]">
                                    <input 
                                        type="number" 
                                        min="0"
                                        value={formData.maxQuantity}
                                        onChange={(e) => setFormData({...formData, maxQuantity: e.target.value})}
                                        placeholder="Enter max threshold (e.g. 50)"
                                        className="w-full h-9 px-3 border border-slate-300 rounded text-sm text-foreground bg-card focus:border-primary/80 focus:outline-none"
                                    />
                                </div>
                            </div>

                            <div className="h-px bg-slate-200" />

                            <div className="space-y-4">
                                <h4 className="text-[13px] font-bold text-foreground">Barcode</h4>
                                <div className="space-y-4">
                                    <label 
                                        className="flex items-start gap-4 cursor-pointer group select-none"
                                        onClick={() => {
                                            if (formData.useRandomBarcode) {
                                                setFormData(prev => ({ ...prev, useRandomBarcode: false }));
                                            } else {
                                                const rand = `PRT-${Date.now().toString().slice(-4)}${Math.floor(1000 + Math.random() * 9000)}`;
                                                setFormData(prev => ({ ...prev, barcode: rand, useRandomBarcode: true }));
                                                toast.success(`Generated barcode: ${rand}`);
                                            }
                                        }}
                                    >
                                        <div className={cn(
                                            "mt-0.5 w-4 h-4 rounded-[3px] border flex items-center justify-center transition-colors",
                                            formData.useRandomBarcode ? "bg-primary border-primary text-white" : "border-slate-300 bg-card group-hover:border-primary/80"
                                        )}>
                                            {formData.useRandomBarcode && <CheckIcon />}
                                        </div>
                                        <span className="text-[13px] text-foreground/90 font-medium flex-1">Use randomly-generated barcode(s)</span>
                                    </label>
                                    <label 
                                        className="flex items-start gap-4 cursor-pointer group select-none"
                                        onClick={() => setFormData(prev => ({ ...prev, sameBarcodeForAll: !prev.sameBarcodeForAll }))}
                                    >
                                        <div className={cn(
                                            "mt-0.5 w-4 h-4 rounded-[3px] border flex items-center justify-center transition-colors",
                                            formData.sameBarcodeForAll ? "bg-primary border-primary text-white" : "border-slate-300 bg-card group-hover:border-primary/80"
                                        )}>
                                            {formData.sameBarcodeForAll && <CheckIcon />}
                                        </div>
                                        <span className="text-[13px] text-foreground/90 font-medium flex-1">Same for all inventory lines</span>
                                    </label>
                                    <input 
                                        type="text" 
                                        value={formData.barcode}
                                        onChange={(e) => setFormData({...formData, barcode: e.target.value, useRandomBarcode: false})}
                                        className="w-full h-9 px-3 border border-slate-300 rounded text-sm text-foreground bg-card ml-8 w-[calc(100%-32px)] focus:border-primary/80 focus:outline-none"
                                    />
                                </div>
                            </div>

                            <div className="h-px bg-slate-200" />

                            <div className="space-y-4">
                                <h4 className="text-[13px] font-bold text-foreground">Cost</h4>
                                <div className="space-y-4">
                                    <label 
                                        className="flex items-start gap-4 cursor-pointer group select-none"
                                        onClick={() => setFormData(prev => ({ ...prev, sameCostForAll: !prev.sameCostForAll }))}
                                    >
                                        <div className={cn(
                                            "mt-0.5 w-4 h-4 rounded-[3px] border flex items-center justify-center transition-colors",
                                            formData.sameCostForAll ? "bg-primary border-primary text-white" : "border-slate-300 bg-card group-hover:border-primary/80"
                                        )}>
                                            {formData.sameCostForAll && <CheckIcon />}
                                        </div>
                                        <span className="text-[13px] text-foreground/90 font-medium flex-1">Same for all inventory lines</span>
                                    </label>
                                    <div className="relative ml-8 w-[calc(100%-32px)]">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                                        <input 
                                            type="number" 
                                            value={formData.cost}
                                            onChange={(e) => setFormData({...formData, cost: Number(e.target.value)})}
                                            className="w-full h-9 pl-7 pr-3 border border-slate-300 rounded text-sm text-foreground text-right bg-card focus:border-primary/80 focus:outline-none"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="h-10" />
                        </div>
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
        </div>
    );
};

const CheckIcon = () => (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
);
