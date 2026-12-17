import React, { useState, useMemo } from 'react';
import {
    Search,
    SlidersHorizontal,
    Tags,
    LayoutTemplate,
    ArrowDownUp,
    PanelLeft,
    X,
    ChevronDown,
    FileText,
    MoreVertical,
    Download,
    Trash2,
    Image,
    Video,
    FileSpreadsheet,
    LayoutList,
    LayoutGrid,
    Check,
    ExternalLink,
    Eye,
    Music,
    FileCode,
    ZoomIn,
    ZoomOut,
    RotateCw,
    RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../lib/utils';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ConfirmationModal } from '../components/ConfirmationModal';
import { toast } from 'react-hot-toast';

export const getFileUrl = (rawUrl?: string) => {
    if (!rawUrl) return '';
    let url = rawUrl;
    if (url.startsWith('/files/') && !url.startsWith('/files/serve/')) {
        url = url.replace('/files/', '/files/serve/');
    }
    const token = localStorage.getItem('token') || '';
    const base = api.defaults.baseURL || '';
    const separator = url.includes('?') ? '&' : '?';
    const withToken = token ? `${url}${separator}token=${encodeURIComponent(token)}` : url;
    if (withToken.startsWith('http://') || withToken.startsWith('https://')) {
        return withToken;
    }
    return `${base.replace(/\/+$/, '')}/${withToken.replace(/^\/+/, '')}`;
};

export const formatFileSize = (bytes?: number) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
};

export const getFileIcon = (mimeType?: string, filename?: string) => {
    const ext = filename?.split('.').pop()?.toLowerCase();
    if (mimeType?.startsWith('image/') || ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'bmp', 'svg'].includes(ext || '')) {
        return <Image className="w-5 h-5 text-indigo-500" />;
    }
    if (mimeType?.startsWith('video/') || ['mp4', 'webm', 'mov', 'avi', 'mkv'].includes(ext || '')) {
        return <Video className="w-5 h-5 text-rose-500" />;
    }
    if (mimeType?.includes('sheet') || mimeType?.includes('excel') || ['csv', 'xlsx', 'xls'].includes(ext || '')) {
        return <FileSpreadsheet className="w-5 h-5 text-emerald-600" />;
    }
    if (mimeType?.includes('pdf') || ext === 'pdf') {
        return <FileText className="w-5 h-5 text-red-500" />;
    }
    if (mimeType?.startsWith('audio/') || ['mp3', 'wav', 'ogg'].includes(ext || '')) {
        return <Music className="w-5 h-5 text-purple-500" />;
    }
    if (['json', 'js', 'ts', 'tsx', 'html', 'css', 'py'].includes(ext || '')) {
        return <FileCode className="w-5 h-5 text-amber-500" />;
    }
    return <FileText className="w-5 h-5 text-primary" />;
};

export const FilesPage = () => {
    const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedTagFilter, setSelectedTagFilter] = useState('ALL');
    const [sortBy, setSortBy] = useState('Date (Newest)');
    const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
    const [isTagMenuOpen, setIsTagMenuOpen] = useState(false);

    // Modal states
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [uploadTag, setUploadTag] = useState('');
    const [isUploading, setIsUploading] = useState(false);

    // Multiselection state
    const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
    const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);

    // Preview and single delete state
    const [previewDoc, setPreviewDoc] = useState<any | null>(null);
    const [deleteDoc, setDeleteDoc] = useState<any | null>(null);

    // Image viewer zoom & rotation
    const [imageScale, setImageScale] = useState(1);
    const [imageRotation, setImageRotation] = useState(0);

    const queryClient = useQueryClient();

    // Fetch documents
    const { data: documentsData, isLoading } = useQuery({
        queryKey: ['documents'],
        queryFn: async () => {
            const res = await api.get('/documents');
            return Array.isArray(res.data) ? res.data : (res.data as any)?.items || [];
        }
    });

    const documents = Array.isArray(documentsData) ? documentsData : [];

    // Upload & Create Document
    const uploadMutation = useMutation({
        mutationFn: async (file: File) => {
            const formData = new FormData();
            formData.append('file', file);
            const uploadRes = await api.post('/files/upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            
            const docRes = await api.post('/documents', {
                filename: file.name,
                url: uploadRes.data.url,
                mimeType: file.type || 'application/octet-stream',
                size: file.size,
                tags: uploadTag ? [uploadTag] : []
            });
            return docRes.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['documents'] });
            setIsAddModalOpen(false);
            setUploadTag('');
            setSelectedFile(null);
            setIsUploading(false);
            toast.success('File uploaded successfully');
        },
        onError: (err: any) => {
            console.error('Failed to upload file:', err);
            setIsUploading(false);
            toast.error(err?.response?.data?.message || 'Failed to upload file');
        }
    });

    // Single Delete Mutation
    const deleteMutation = useMutation({
        mutationFn: async (id: string) => {
            await api.delete(`/documents/${id}`);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['documents'] });
            setDeleteDoc(null);
            setSelectedDocIds(prev => prev.filter(id => id !== deleteDoc?.id));
            toast.success('File deleted successfully');
        },
        onError: (err: any) => {
            console.error('Failed to delete file:', err);
            toast.error(err?.response?.data?.message || 'Failed to delete file');
        }
    });

    // Bulk Delete Mutation
    const bulkDeleteMutation = useMutation({
        mutationFn: async (ids: string[]) => {
            const res = await api.post('/documents/bulk-delete', { ids });
            return res.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['documents'] });
            setSelectedDocIds([]);
            setIsBulkDeleteModalOpen(false);
            toast.success('Files deleted successfully');
        },
        onError: (err: any) => {
            console.error('Failed to bulk delete files:', err);
            toast.error(err?.response?.data?.message || 'Failed to delete files');
        }
    });

    // Multiselect helpers
    const toggleDoc = (id: string) => {
        setSelectedDocIds(prev => 
            prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
        );
    };

    const toggleAllDocs = () => {
        if (selectedDocIds.length === filteredDocuments.length && filteredDocuments.length > 0) {
            setSelectedDocIds([]);
        } else {
            setSelectedDocIds(filteredDocuments.map((d: any) => d.id));
        }
    };

    const handleBulkDelete = async () => {
        if (selectedDocIds.length === 0) return;
        try {
            await bulkDeleteMutation.mutateAsync(selectedDocIds);
        } catch (error) {
            console.error('Failed to bulk delete files:', error);
        }
    };

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const MAX_SIZE = 200 * 1024 * 1024;
            if (file.size > MAX_SIZE) {
                toast.error('File exceeds maximum size of 200MB');
                e.target.value = '';
                return;
            }
            setSelectedFile(file);
        }
        e.target.value = '';
    };

    const handleSaveFile = () => {
        if (!selectedFile) {
            toast.error('Please select a file to upload');
            return;
        }
        setIsUploading(true);
        uploadMutation.mutate(selectedFile);
    };

    // Filter and sort documents
    const filteredDocuments = useMemo(() => {
        return documents.filter((doc: any) => {
            const matchesSearch = !searchTerm || 
                (doc.filename || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                (doc.tags || []).some((t: string) => t.toLowerCase().includes(searchTerm.toLowerCase()));
            
            const matchesTag = selectedTagFilter === 'ALL' || 
                (doc.tags || []).includes(selectedTagFilter);

            return matchesSearch && matchesTag;
        }).sort((a: any, b: any) => {
            if (sortBy === 'Date (Newest)') {
                return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
            }
            if (sortBy === 'Date (Oldest)') {
                return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
            }
            if (sortBy === 'Name (A-Z)') {
                return (a.filename || '').localeCompare(b.filename || '');
            }
            if (sortBy === 'Name (Z-A)') {
                return (b.filename || '').localeCompare(a.filename || '');
            }
            if (sortBy === 'Size (Largest)') {
                return (b.size || 0) - (a.size || 0);
            }
            if (sortBy === 'Size (Smallest)') {
                return (a.size || 0) - (b.size || 0);
            }
            return 0;
        });
    }, [documents, searchTerm, selectedTagFilter, sortBy]);

    const availableTags = ['Manual', 'Blueprint', 'SOP', 'Invoice', 'Warranty', 'Contract', 'Safety', 'Other'];

    const handleOpenPreview = (doc: any) => {
        setImageScale(1);
        setImageRotation(0);
        setPreviewDoc(doc);
    };

    return (
        <div className="flex flex-col h-full bg-transparent font-outfit">
            {/* Header */}
            <div className="bg-card border-b border-slate-200/60 px-4 md:px-6 flex items-center justify-between h-12 shrink-0">
                <div className="flex items-center h-full">
                    <button className="text-slate-400 hover:text-slate-600 mr-3 transition-colors">
                        <PanelLeft className="w-4 h-4" />
                    </button>
                    <div className="h-5 w-px bg-slate-200 mr-3" />
                    <h1 className="text-[18px] font-semibold text-primary tracking-tight mr-6 whitespace-nowrap">File Management</h1>
                    
                    <div className="flex items-center h-full">
                        <div className="h-full flex items-center px-3 border-b-2 border-primary text-[13px] font-bold text-primary cursor-pointer whitespace-nowrap">
                            Files
                        </div>
                    </div>
                </div>

                <div>
                    <button 
                        onClick={() => setIsAddModalOpen(true)}
                        className="h-8 px-3 bg-primary hover:bg-primary/90 text-white rounded-lg text-xs font-bold transition-colors shadow-xs cursor-pointer active:scale-95 whitespace-nowrap"
                    >
                        Add Files
                    </button>
                </div>
            </div>

            {/* Toolbar 1: Result count, selection pill, view toggle, sort, search */}
            <div className="bg-card border-b border-slate-200/60 px-4 md:px-6 py-2 flex items-center justify-between flex-wrap gap-3 shrink-0">
                <div className="flex items-center gap-3">
                    <span className="text-[13px] font-bold text-slate-700">
                        {filteredDocuments.length} Result{filteredDocuments.length !== 1 ? 's' : ''} Returned
                    </span>
                    {selectedDocIds.length > 0 && (
                        <div className="flex items-center gap-2 px-3 py-1 bg-primary/10 rounded-lg border border-primary/20">
                            <span className="text-[13px] font-bold text-primary">
                                {selectedDocIds.length} selected
                            </span>
                            <button
                                type="button"
                                onClick={() => setSelectedDocIds([])}
                                className="text-[12px] text-muted-foreground hover:text-foreground underline cursor-pointer"
                            >
                                Clear
                            </button>
                            <button
                                type="button"
                                data-testid="bulk-delete-btn"
                                onClick={() => setIsBulkDeleteModalOpen(true)}
                                className="flex items-center gap-1.5 px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[12px] font-bold transition-all shadow-xs cursor-pointer ml-1 active:scale-95"
                                title="Delete selected files"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete Selected ({selectedDocIds.length})
                            </button>
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-4 sm:gap-6">
                    {/* View mode toggle */}
                    <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200/60">
                        <button
                            type="button"
                            onClick={() => setViewMode('table')}
                            title="Table View"
                            className={cn(
                                "p-1.5 rounded-md text-[12px] font-medium transition-all flex items-center gap-1 cursor-pointer",
                                viewMode === 'table' ? "bg-white text-slate-800 shadow-xs font-bold" : "text-slate-500 hover:text-slate-800"
                            )}
                        >
                            <LayoutList className="w-4 h-4" />
                            <span className="hidden md:inline">Table</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('grid')}
                            title="Grid View"
                            className={cn(
                                "p-1.5 rounded-md text-[12px] font-medium transition-all flex items-center gap-1 cursor-pointer",
                                viewMode === 'grid' ? "bg-white text-slate-800 shadow-xs font-bold" : "text-slate-500 hover:text-slate-800"
                            )}
                        >
                            <LayoutGrid className="w-4 h-4" />
                            <span className="hidden md:inline">Cards</span>
                        </button>
                    </div>

                    <div className="h-4 w-px bg-slate-200" />

                    {/* Sort selector */}
                    <div className="relative">
                        <button 
                            onClick={() => setIsSortMenuOpen(!isSortMenuOpen)}
                            className="flex items-center gap-2 text-[13px] font-medium text-slate-700 hover:text-slate-900 transition-colors"
                        >
                            <ArrowDownUp className="w-4 h-4" />
                            <span>Sort: <strong className="font-semibold text-slate-900">{sortBy}</strong></span>
                        </button>

                        <AnimatePresence>
                            {isSortMenuOpen && (
                                <>
                                    <div className="fixed inset-0 z-40" onClick={() => setIsSortMenuOpen(false)} />
                                    <motion.div
                                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                        className="absolute right-0 top-full mt-2 w-52 bg-white rounded-xl shadow-xl border border-slate-100 z-50 p-1.5 overflow-hidden"
                                    >
                                        {['Date (Newest)', 'Date (Oldest)', 'Name (A-Z)', 'Name (Z-A)', 'Size (Largest)', 'Size (Smallest)'].map(opt => (
                                            <button
                                                key={opt}
                                                onClick={() => {
                                                    setSortBy(opt);
                                                    setIsSortMenuOpen(false);
                                                }}
                                                className={cn(
                                                    "w-full flex items-center justify-between px-3 py-2 text-[13px] rounded-lg transition-colors font-medium",
                                                    sortBy === opt ? "bg-primary/10 text-primary" : "text-slate-600 hover:bg-slate-50"
                                                )}
                                            >
                                                {opt}
                                                {sortBy === opt && <Check className="w-4 h-4 text-primary" />}
                                            </button>
                                        ))}
                                    </motion.div>
                                </>
                            )}
                        </AnimatePresence>
                    </div>

                    {/* Search */}
                    <div className="relative">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                        <input 
                            type="text" 
                            placeholder="Search files..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-56 h-8 pl-8 pr-3 bg-muted/50 border border-slate-200/80 rounded-lg text-xs text-slate-700 outline-none focus:bg-white focus:ring-2 focus:ring-primary/20 transition-all placeholder:text-slate-400"
                        />
                    </div>
                </div>
            </div>

            {/* Toolbar 2: Tag filters and reset */}
            <div className="px-4 md:px-6 py-2 flex items-center justify-between bg-transparent flex-wrap gap-3 shrink-0">
                <div className="flex items-center gap-3">
                    <div className="relative">
                        <button 
                            onClick={() => setIsTagMenuOpen(!isTagMenuOpen)}
                            className="flex items-center gap-1.5 h-7 px-3 bg-white border border-slate-200/80 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs"
                        >
                            <Tags className="w-3.5 h-3.5 text-slate-500" />
                            <span>Tag: <strong>{selectedTagFilter}</strong></span>
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400 ml-0.5" />
                        </button>

                        <AnimatePresence>
                            {isTagMenuOpen && (
                                <>
                                    <div className="fixed inset-0 z-40" onClick={() => setIsTagMenuOpen(false)} />
                                    <motion.div
                                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                        className="absolute left-0 top-full mt-2 w-48 bg-white rounded-xl shadow-xl border border-slate-100 z-50 p-1.5 overflow-hidden"
                                    >
                                        {['ALL', ...availableTags].map(tag => (
                                            <button
                                                key={tag}
                                                onClick={() => {
                                                    setSelectedTagFilter(tag);
                                                    setIsTagMenuOpen(false);
                                                }}
                                                className={cn(
                                                    "w-full flex items-center justify-between px-3 py-2 text-[13px] rounded-lg transition-colors font-medium",
                                                    selectedTagFilter === tag ? "bg-primary/10 text-primary" : "text-slate-600 hover:bg-slate-50"
                                                )}
                                            >
                                                {tag}
                                                {selectedTagFilter === tag && <Check className="w-4 h-4 text-primary" />}
                                            </button>
                                        ))}
                                    </motion.div>
                                </>
                            )}
                        </AnimatePresence>
                    </div>

                    {(searchTerm || selectedTagFilter !== 'ALL' || sortBy !== 'Date (Newest)') && (
                        <button 
                            onClick={() => {
                                setSearchTerm('');
                                setSelectedTagFilter('ALL');
                                setSortBy('Date (Newest)');
                                setSelectedDocIds([]);
                                toast.success('Filters reset');
                            }}
                            className="text-[13px] font-bold text-primary hover:text-primary/90 ml-2 transition-colors cursor-pointer"
                        >
                            Reset Filters
                        </button>
                    )}
                </div>
            </div>

            {/* Main Content Area */}
            <div className="px-6 pb-24 flex-1 bg-transparent overflow-y-auto pt-2">
                {isLoading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        {Array(4).fill(0).map((_, i) => (
                            <div key={i} className="h-44 bg-card rounded-2xl border border-slate-200/80 animate-pulse" />
                        ))}
                    </div>
                ) : documents.length === 0 ? (
                    <div className="bg-white border border-slate-200/70 rounded-2xl p-12 text-center max-w-xl mx-auto mt-12 shadow-sm">
                        <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center text-primary mx-auto mb-4">
                            <FileText className="w-8 h-8" />
                        </div>
                        <h2 className="text-[20px] font-bold text-slate-800 mb-2">No Files Uploaded</h2>
                        <p className="text-[14px] text-slate-500 mb-6 max-w-md mx-auto">
                            Upload documents, manuals, diagrams, blueprints, and receipts to attach them directly to your maintenance workflows.
                        </p>
                        
                        <button 
                            onClick={() => setIsAddModalOpen(true)}
                            className="px-6 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-xl text-[14px] font-bold transition-all shadow-sm active:scale-95 cursor-pointer"
                        >
                            Upload First File
                        </button>
                    </div>
                ) : filteredDocuments.length === 0 ? (
                    <div className="bg-white border border-slate-200/70 rounded-2xl p-12 text-center max-w-md mx-auto mt-12 shadow-sm">
                        <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                        <h3 className="text-[16px] font-bold text-slate-800 mb-1">No Matching Files</h3>
                        <p className="text-[13px] text-slate-500 mb-4">No documents match your search or active filter criteria.</p>
                        <button
                            onClick={() => {
                                setSearchTerm('');
                                setSelectedTagFilter('ALL');
                            }}
                            className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[13px] font-medium transition-colors cursor-pointer"
                        >
                            Clear Search
                        </button>
                    </div>
                ) : viewMode === 'table' ? (
                    /* Table View */
                    <div className="bg-card rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full border-collapse text-left">
                                <thead className="bg-primary text-white">
                                    <tr>
                                        <th className="px-3 py-2.5 w-10 text-center">
                                            <div className="flex items-center justify-center">
                                                <div 
                                                    data-testid="select-all-files-checkbox"
                                                    onClick={toggleAllDocs}
                                                    className={cn(
                                                        "w-4 h-4 rounded border flex items-center justify-center cursor-pointer transition-colors relative",
                                                        selectedDocIds.length === filteredDocuments.length && filteredDocuments.length > 0 
                                                            ? "bg-white text-primary border-white shadow-sm" 
                                                            : selectedDocIds.length > 0
                                                            ? "bg-white/30 border-white text-white"
                                                            : "border-white/50 bg-white/10 hover:border-white"
                                                    )}
                                                    title={selectedDocIds.length === filteredDocuments.length && filteredDocuments.length > 0 ? "Deselect all" : "Select all"}
                                                >
                                                    {selectedDocIds.length === filteredDocuments.length && filteredDocuments.length > 0 && (
                                                        <Check className="w-3 h-3 stroke-[3]" />
                                                    )}
                                                    {selectedDocIds.length > 0 && selectedDocIds.length < filteredDocuments.length && (
                                                        <div className="w-2 h-0.5 bg-white rounded-full" />
                                                    )}
                                                </div>
                                            </div>
                                        </th>
                                        <th className="px-3 py-2.5 text-[11px] font-black text-white uppercase tracking-wider min-w-[200px]">
                                            File Name
                                        </th>
                                        <th className="px-3 py-2.5 text-[11px] font-black text-white uppercase tracking-wider min-w-[110px]">
                                            Tags
                                        </th>
                                        <th className="px-3 py-2.5 text-[11px] font-black text-white uppercase tracking-wider min-w-[90px]">
                                            Size
                                        </th>
                                        <th className="px-3 py-2.5 text-[11px] font-black text-white uppercase tracking-wider min-w-[90px]">
                                            Type
                                        </th>
                                        <th className="px-3 py-2.5 text-[11px] font-black text-white uppercase tracking-wider min-w-[120px]">
                                            Uploaded On
                                        </th>
                                        <th className="px-3 py-2.5 text-[11px] font-black text-white uppercase tracking-wider text-right min-w-[110px]">
                                            Actions
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 bg-white">
                                    {filteredDocuments.map((doc: any) => {
                                        const ext = doc.filename?.split('.').pop()?.toUpperCase() || 'FILE';
                                        return (
                                            <tr
                                                key={doc.id}
                                                data-testid={`file-row-${doc.id}`}
                                                onClick={() => handleOpenPreview(doc)}
                                                className={cn(
                                                    "hover:bg-slate-50/80 transition-colors group cursor-pointer",
                                                    selectedDocIds.includes(doc.id) && "bg-primary/5"
                                                )}
                                            >
                                                <td className="px-3 py-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                                                    <div className="flex items-center justify-center">
                                                        <div
                                                            data-testid={`select-file-checkbox-${doc.id}`}
                                                            onClick={() => toggleDoc(doc.id)}
                                                            className={cn(
                                                                "w-4 h-4 rounded border flex items-center justify-center cursor-pointer transition-colors",
                                                                selectedDocIds.includes(doc.id)
                                                                    ? "bg-primary border-primary text-white"
                                                                    : "border-slate-300 hover:border-primary/80 bg-white"
                                                            )}
                                                            title={selectedDocIds.includes(doc.id) ? "Deselect" : "Select"}
                                                        >
                                                            {selectedDocIds.includes(doc.id) && (
                                                                <Check className="w-3 h-3 stroke-[3]" />
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>

                                                <td className="px-3 py-2.5">
                                                    <div className="flex items-center gap-2.5">
                                                        <div className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                                                            {getFileIcon(doc.mimeType, doc.filename)}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <span
                                                                className="font-bold text-[13px] text-slate-800 hover:text-primary transition-colors truncate block group-hover:underline cursor-pointer"
                                                                title={doc.filename}
                                                            >
                                                                {doc.filename}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </td>

                                                <td className="px-3 py-2.5">
                                                    {doc.tags && doc.tags.length > 0 ? (
                                                        <div className="flex items-center gap-1.5 flex-wrap">
                                                            {doc.tags.map((t: string, idx: number) => (
                                                                <span
                                                                    key={idx}
                                                                    className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-primary/10 text-primary border border-primary/20"
                                                                >
                                                                    {t}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    ) : (
                                                        <span className="text-[12px] text-slate-400 italic">No tags</span>
                                                    )}
                                                </td>

                                                <td className="px-3 py-2.5 text-[13px] font-medium text-slate-600 whitespace-nowrap">
                                                    {formatFileSize(doc.size)}
                                                </td>

                                                <td className="px-3 py-2.5 whitespace-nowrap">
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-700 uppercase">
                                                        {ext}
                                                    </span>
                                                </td>

                                                <td className="px-3 py-2.5 text-[13px] text-slate-600 whitespace-nowrap">
                                                    {doc.createdAt ? new Date(doc.createdAt).toLocaleDateString('en-US', {
                                                        month: 'short',
                                                        day: 'numeric',
                                                        year: 'numeric'
                                                    }) : '—'}
                                                </td>

                                                <td className="px-3 py-2.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                                    <div className="flex items-center justify-end gap-2">
                                                        <button
                                                            data-testid={`preview-file-btn-${doc.id}`}
                                                            onClick={() => handleOpenPreview(doc)}
                                                            title="Preview File"
                                                            className="p-1.5 text-slate-400 hover:text-primary hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                                        >
                                                            <Eye className="w-4 h-4" />
                                                        </button>
                                                        <a
                                                            href={getFileUrl(doc.url)}
                                                            download
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            title="Download File"
                                                            className="p-1.5 text-slate-400 hover:text-primary hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                                        >
                                                            <Download className="w-4 h-4" />
                                                        </a>
                                                        <button
                                                            onClick={() => setDeleteDoc(doc)}
                                                            title="Delete File"
                                                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                ) : (
                    /* Grid / Card View */
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                        {filteredDocuments.map((doc: any) => (
                            <div 
                                key={doc.id} 
                                data-testid={`file-card-${doc.id}`}
                                onClick={() => handleOpenPreview(doc)}
                                className={cn(
                                    "bg-white border rounded-2xl p-5 shadow-xs hover:shadow-md transition-all group flex flex-col cursor-pointer",
                                    selectedDocIds.includes(doc.id) ? "border-primary ring-2 ring-primary/20 bg-primary/[0.02]" : "border-slate-200/80 hover:border-slate-300"
                                )}
                            >
                                <div className="flex items-start justify-between mb-4">
                                    <div className="flex items-center gap-3">
                                        <div 
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                toggleDoc(doc.id);
                                            }}
                                            className={cn(
                                                "w-4 h-4 rounded border flex items-center justify-center cursor-pointer transition-colors shrink-0",
                                                selectedDocIds.includes(doc.id) ? "bg-primary border-primary text-white" : "border-slate-300 hover:border-primary/80 bg-white"
                                            )}
                                        >
                                            {selectedDocIds.includes(doc.id) && <Check className="w-3 h-3 stroke-[3]" />}
                                        </div>
                                        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                                            {getFileIcon(doc.mimeType, doc.filename)}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                        <button
                                            onClick={() => handleOpenPreview(doc)}
                                            title="Preview File"
                                            className="p-1.5 text-slate-400 hover:text-primary hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                                        >
                                            <Eye className="w-4 h-4" />
                                        </button>
                                        <button
                                            onClick={() => setDeleteDoc(doc)}
                                            title="Delete File"
                                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                                <h3 className="font-bold text-[14px] text-slate-800 truncate" title={doc.filename}>
                                    {doc.filename}
                                </h3>
                                <p className="text-[12px] text-slate-500 mt-1">
                                    {formatFileSize(doc.size)} &middot; {doc.createdAt ? new Date(doc.createdAt).toLocaleDateString() : '—'}
                                </p>

                                <div className="mt-auto pt-4 flex items-center justify-between border-t border-slate-100" onClick={(e) => e.stopPropagation()}>
                                    <span className="text-[12px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                                        {doc.tags?.length > 0 ? doc.tags[0] : 'Document'}
                                    </span>
                                    <a
                                        href={getFileUrl(doc.url)}
                                        download
                                        target="_blank"
                                        rel="noreferrer"
                                        title="Download File"
                                        className="text-slate-400 hover:text-primary transition-colors p-1 cursor-pointer"
                                    >
                                        <Download className="w-4 h-4" />
                                    </a>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Floating Bulk Actions Dock */}
            <AnimatePresence>
                {selectedDocIds.length > 0 && (
                    <motion.div 
                        data-testid="bulk-actions-dock"
                        initial={{ opacity: 0, y: 50, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 50, scale: 0.95 }}
                        className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[200] flex items-center gap-4 px-6 py-3.5 bg-slate-900/95 backdrop-blur-md rounded-2xl shadow-2xl border border-white/10 text-white"
                    >
                        <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-primary animate-pulse" />
                            <span className="text-[13px] font-black tracking-wide">
                                {selectedDocIds.length} FILE{selectedDocIds.length > 1 ? 'S' : ''} SELECTED
                            </span>
                        </div>

                        <div className="w-px h-6 bg-white/10" />

                        <div className="flex items-center gap-3">
                            <button 
                                type="button"
                                data-testid="dock-delete-button"
                                onClick={() => setIsBulkDeleteModalOpen(true)}
                                className="flex items-center gap-2 px-5 py-2.5 bg-rose-500 hover:bg-rose-600 rounded-xl text-[12px] font-black uppercase tracking-widest text-white shadow-lg shadow-rose-500/20 active:scale-95 transition-all cursor-pointer"
                            >
                                <Trash2 className="w-4 h-4" />
                                Delete Selected
                            </button>
                        </div>

                        <div className="w-px h-6 bg-white/10" />

                        <button 
                            type="button"
                            onClick={() => setSelectedDocIds([])}
                            className="p-2 hover:bg-white/10 rounded-xl transition-all text-white/40 hover:text-white cursor-pointer"
                            title="Clear Selection"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Bulk Delete Confirmation Modal */}
            <ConfirmationModal
                isOpen={isBulkDeleteModalOpen}
                onClose={() => setIsBulkDeleteModalOpen(false)}
                onConfirm={handleBulkDelete}
                title="Delete Files"
                message={`Are you sure you want to permanently delete ${selectedDocIds.length} selected file${selectedDocIds.length > 1 ? 's' : ''}? This action cannot be undone.`}
                confirmText={bulkDeleteMutation.isPending ? "Deleting..." : "Delete"}
                cancelText="Cancel"
                variant="danger"
                isLoading={bulkDeleteMutation.isPending}
            />

            {/* Single Delete Confirmation Modal */}
            {deleteDoc && (
                <ConfirmationModal
                    isOpen={!!deleteDoc}
                    onClose={() => setDeleteDoc(null)}
                    onConfirm={() => deleteMutation.mutate(deleteDoc.id)}
                    title="Delete File"
                    message={`Are you sure you want to permanently delete "${deleteDoc.filename}"? This action cannot be undone.`}
                    confirmText={deleteMutation.isPending ? "Deleting..." : "Delete"}
                    cancelText="Cancel"
                    variant="danger"
                    isLoading={deleteMutation.isPending}
                />
            )}

            {/* Interactive File Preview Modal */}
            <AnimatePresence>
                {previewDoc && (
                    <div 
                        data-testid="file-preview-modal"
                        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200"
                    >
                        <div 
                            className="fixed inset-0" 
                            onClick={() => setPreviewDoc(null)} 
                        />
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.95, y: 15 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 15 }}
                            className="relative z-10 w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col font-outfit"
                        >
                            {/* Modal Header */}
                            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                                        {getFileIcon(previewDoc.mimeType, previewDoc.filename)}
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-[16px] font-bold text-slate-900 truncate" title={previewDoc.filename}>
                                            {previewDoc.filename}
                                        </h3>
                                        <p className="text-[12px] text-slate-500">
                                            {formatFileSize(previewDoc.size)} &middot; {previewDoc.createdAt ? new Date(previewDoc.createdAt).toLocaleDateString() : '—'}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    {previewDoc.mimeType?.startsWith('image/') && (
                                        <div className="flex items-center gap-1 mr-2 border-r border-slate-200 pr-2">
                                            <button
                                                onClick={() => setImageScale(s => Math.min(s + 0.25, 3))}
                                                className="p-1.5 hover:bg-slate-200 rounded-lg text-slate-600 transition-colors"
                                                title="Zoom in"
                                            >
                                                <ZoomIn className="w-4 h-4" />
                                            </button>
                                            <button
                                                onClick={() => setImageScale(s => Math.max(s - 0.25, 0.5))}
                                                className="p-1.5 hover:bg-slate-200 rounded-lg text-slate-600 transition-colors"
                                                title="Zoom out"
                                            >
                                                <ZoomOut className="w-4 h-4" />
                                            </button>
                                            <button
                                                onClick={() => setImageRotation(r => (r + 90) % 360)}
                                                className="p-1.5 hover:bg-slate-200 rounded-lg text-slate-600 transition-colors"
                                                title="Rotate"
                                            >
                                                <RotateCw className="w-4 h-4" />
                                            </button>
                                            <button
                                                onClick={() => { setImageScale(1); setImageRotation(0); }}
                                                className="p-1.5 hover:bg-slate-200 rounded-lg text-slate-600 transition-colors"
                                                title="Reset view"
                                            >
                                                <RefreshCw className="w-4 h-4" />
                                            </button>
                                        </div>
                                    )}
                                    <a
                                        href={getFileUrl(previewDoc.url)}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 text-[13px] font-semibold transition-colors"
                                        title="Open file in a new tab"
                                    >
                                        <ExternalLink className="w-4 h-4" />
                                        <span>Open</span>
                                    </a>
                                    <a
                                        href={getFileUrl(previewDoc.url)}
                                        download
                                        target="_blank"
                                        rel="noreferrer"
                                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary/90 text-white text-[13px] font-semibold transition-colors shadow-xs"
                                        title="Download file"
                                    >
                                        <Download className="w-4 h-4" />
                                        <span>Download</span>
                                    </a>
                                    <button
                                        onClick={() => setPreviewDoc(null)}
                                        className="p-2 hover:bg-slate-200/80 rounded-xl text-slate-400 hover:text-slate-600 transition-colors ml-1 cursor-pointer"
                                    >
                                        <X className="w-5 h-5" />
                                    </button>
                                </div>
                            </div>

                            {/* Modal Content Preview */}
                            <div className="flex-1 overflow-auto p-6 flex items-center justify-center bg-slate-900/5 min-h-[360px]">
                                {previewDoc.mimeType?.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|avif|bmp)$/i.test(previewDoc.filename) ? (
                                    <div className="overflow-auto max-h-[65vh] max-w-full flex items-center justify-center">
                                        <img 
                                            src={getFileUrl(previewDoc.url)} 
                                            alt={previewDoc.filename} 
                                            style={{
                                                transform: `scale(${imageScale}) rotate(${imageRotation}deg)`,
                                                transition: 'transform 0.15s ease'
                                            }}
                                            className="max-h-[65vh] max-w-full rounded-xl object-contain shadow-md"
                                        />
                                    </div>
                                ) : previewDoc.mimeType === 'application/pdf' || /\.pdf$/i.test(previewDoc.filename) ? (
                                    <iframe 
                                        src={getFileUrl(previewDoc.url)} 
                                        title={previewDoc.filename}
                                        className="w-full h-[65vh] rounded-xl border border-slate-200 bg-white"
                                    />
                                ) : previewDoc.mimeType?.startsWith('video/') || /\.(mp4|webm|ogg|mov)$/i.test(previewDoc.filename) ? (
                                    <video 
                                        src={getFileUrl(previewDoc.url)} 
                                        controls 
                                        className="max-h-[65vh] max-w-full rounded-xl shadow-md"
                                    />
                                ) : previewDoc.mimeType?.startsWith('audio/') || /\.(mp3|wav|ogg)$/i.test(previewDoc.filename) ? (
                                    <div className="w-full max-w-md p-8 bg-white rounded-2xl border border-slate-200 text-center space-y-4">
                                        <div className="w-16 h-16 rounded-full bg-primary/10 text-primary mx-auto flex items-center justify-center">
                                            <FileText className="w-8 h-8" />
                                        </div>
                                        <p className="font-bold text-slate-800">{previewDoc.filename}</p>
                                        <audio src={getFileUrl(previewDoc.url)} controls className="w-full" />
                                    </div>
                                ) : (
                                    <div className="text-center p-8 bg-white rounded-2xl border border-slate-200 max-w-md w-full shadow-sm">
                                        <div className="w-20 h-20 rounded-2xl bg-slate-100 mx-auto flex items-center justify-center text-slate-500 mb-4">
                                            {getFileIcon(previewDoc.mimeType, previewDoc.filename)}
                                        </div>
                                        <h4 className="font-bold text-[16px] text-slate-800 mb-1">{previewDoc.filename}</h4>
                                        <p className="text-[13px] text-slate-500 mb-4">
                                            {formatFileSize(previewDoc.size)} &middot; {previewDoc.mimeType || 'Document'}
                                        </p>
                                        <div className="flex items-center justify-center gap-3">
                                            <a
                                                href={getFileUrl(previewDoc.url)}
                                                download
                                                target="_blank"
                                                rel="noreferrer"
                                                className="px-5 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-xl text-[13px] font-bold shadow-sm transition-all"
                                            >
                                                Download to View
                                            </a>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Add Files Modal */}
            {isAddModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-[500px] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                        <div className="flex items-center justify-between p-6 pb-4">
                            <h2 className="text-[22px] font-bold text-slate-800">Add Files</h2>
                            <button 
                                onClick={() => setIsAddModalOpen(false)}
                                className="text-slate-500 hover:text-slate-700 transition-colors cursor-pointer"
                            >
                                <X className="w-6 h-6" />
                            </button>
                        </div>
                        
                        <div className="px-6 py-2 space-y-6">
                            <div className="space-y-2">
                                <label className="text-[14px] text-slate-700 font-medium">Files</label>
                                <div className="w-full border border-dashed border-slate-300 rounded-lg bg-white p-8 flex flex-col items-center justify-center gap-3 hover:bg-slate-50 transition-colors relative">
                                    <input 
                                        type="file" 
                                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                        onChange={handleFileUpload}
                                        disabled={isUploading}
                                    />
                                    {selectedFile ? (
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                                                <FileText className="w-5 h-5" />
                                            </div>
                                            <div className="text-left">
                                                <p className="text-[14px] font-semibold text-slate-800 truncate max-w-[280px]">
                                                    {selectedFile.name}
                                                </p>
                                                <p className="text-[12px] text-slate-500">
                                                    {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                                                </p>
                                            </div>
                                        </div>
                                    ) : (
                                        <>
                                            <button className="px-4 py-1.5 bg-white border border-slate-300 rounded text-[14px] font-medium text-slate-700 shadow-sm pointer-events-none">
                                                {isUploading ? 'Uploading...' : 'Choose File'}
                                            </button>
                                            <span className="text-[14px] text-slate-500 pointer-events-none">or Drop File Here</span>
                                        </>
                                    )}
                                </div>
                                <p className="text-[13px] text-slate-500 pt-1">Max: 200MB &middot; Images, PDFs, Videos, Documents</p>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[14px] text-slate-700 font-medium">Tags</label>
                                <div className="relative">
                                    <select 
                                        className="w-full h-10 px-3 py-2 bg-white border border-slate-300 rounded-lg text-[14px] text-slate-700 outline-none focus:border-primary focus:ring-1 focus:ring-primary appearance-none cursor-pointer"
                                        value={uploadTag}
                                        onChange={(e) => setUploadTag(e.target.value)}
                                    >
                                        <option value="">Select a tag...</option>
                                        {availableTags.map(t => (
                                            <option key={t} value={t}>{t}</option>
                                        ))}
                                    </select>
                                    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-600 pointer-events-none" />
                                </div>
                            </div>
                        </div>

                        <div className="px-6 py-6 flex items-center justify-between mt-4 border-t border-slate-100">
                            <button 
                                onClick={() => {
                                    setIsAddModalOpen(false);
                                    setSelectedFile(null);
                                }}
                                disabled={isUploading}
                                className="px-6 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-[14px] font-medium transition-colors cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button 
                                onClick={handleSaveFile}
                                disabled={!selectedFile || isUploading}
                                className={cn(
                                    "px-6 py-2 bg-primary text-white rounded-lg text-[14px] font-medium transition-all shadow-xs cursor-pointer",
                                    (!selectedFile || isUploading) ? "opacity-50 cursor-not-allowed" : "hover:bg-primary/90 active:scale-95"
                                )}
                            >
                                {isUploading ? 'Uploading...' : 'Save File'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
