import React, { useState, useMemo } from 'react';
import { X, Search, FileText, Check, Plus, Tag } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { cn } from '../lib/utils';

export interface SavedDocument {
    id: string;
    filename: string;
    url: string;
    mimeType?: string;
    size?: number;
    tags?: string[];
    createdAt?: string;
}

interface SavedFilesPickerModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSelect: (selectedDocs: SavedDocument[]) => void;
    alreadySelectedUrls?: string[];
}

export const SavedFilesPickerModal: React.FC<SavedFilesPickerModalProps> = ({
    isOpen,
    onClose,
    onSelect,
    alreadySelectedUrls = []
}) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedTag, setSelectedTag] = useState<string>('all');
    const [selectedDocIds, setSelectedDocIds] = useState<Set<string>>(new Set());

    const { data: documents = [], isLoading } = useQuery<SavedDocument[]>({
        queryKey: ['documents'],
        queryFn: async () => {
            const res = await api.get('/documents');
            return Array.isArray(res.data) ? res.data : [];
        },
        enabled: isOpen,
    });

    const allTags = useMemo(() => {
        const tagsSet = new Set<string>();
        documents.forEach(doc => {
            if (Array.isArray(doc.tags)) {
                doc.tags.forEach(t => t && tagsSet.add(t));
            }
        });
        return Array.from(tagsSet);
    }, [documents]);

    const filteredDocs = useMemo(() => {
        return documents.filter(doc => {
            const matchesSearch = !searchTerm.trim() || 
                doc.filename.toLowerCase().includes(searchTerm.toLowerCase().trim());
            const matchesTag = selectedTag === 'all' || 
                (Array.isArray(doc.tags) && doc.tags.includes(selectedTag));
            return matchesSearch && matchesTag;
        });
    }, [documents, searchTerm, selectedTag]);

    const toggleSelect = (doc: SavedDocument) => {
        setSelectedDocIds(prev => {
            const next = new Set(prev);
            if (next.has(doc.id)) {
                next.delete(doc.id);
            } else {
                next.add(doc.id);
            }
            return next;
        });
    };

    const handleConfirm = () => {
        const chosen = documents.filter(d => selectedDocIds.has(d.id));
        onSelect(chosen);
        setSelectedDocIds(new Set());
        onClose();
    };

    const formatFileSize = (bytes?: number) => {
        if (!bytes) return 'Unknown size';
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
            <div className="bg-card w-full max-w-2xl rounded-2xl border border-border shadow-2xl flex flex-col max-h-[85vh] overflow-hidden">
                {/* Header */}
                <div className="px-6 py-4 border-b border-border flex items-center justify-between">
                    <div>
                        <h3 className="text-[17px] font-bold text-slate-800 tracking-tight">Add from Saved Files</h3>
                        <p className="text-[12px] text-slate-500 font-normal">Select blueprints, schematics, and files from company library.</p>
                    </div>
                    <button 
                        onClick={onClose}
                        className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Filters */}
                <div className="p-4 border-b border-border bg-slate-50/50 space-y-3">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Search documents by name..."
                            className="w-full pl-9 pr-4 py-2 bg-card border border-border rounded-xl text-[13px] font-medium outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary shadow-2xs"
                        />
                    </div>
                    {allTags.length > 0 && (
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[12px]">
                            <button
                                type="button"
                                onClick={() => setSelectedTag('all')}
                                className={cn(
                                    "px-3 py-1 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap",
                                    selectedTag === 'all' 
                                        ? "bg-primary text-white" 
                                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                )}
                            >
                                All Files
                            </button>
                            {allTags.map(tag => (
                                <button
                                    key={tag}
                                    type="button"
                                    onClick={() => setSelectedTag(tag)}
                                    className={cn(
                                        "px-3 py-1 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap flex items-center gap-1",
                                        selectedTag === tag 
                                            ? "bg-primary text-white" 
                                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                    )}
                                >
                                    <Tag className="w-3 h-3" />
                                    {tag}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Document List */}
                <div className="flex-1 overflow-y-auto p-4 space-y-2">
                    {isLoading ? (
                        <div className="py-12 text-center text-slate-400 text-sm font-medium">Loading saved files...</div>
                    ) : filteredDocs.length === 0 ? (
                        <div className="py-12 text-center space-y-2">
                            <FileText className="w-10 h-10 text-slate-300 mx-auto" />
                            <p className="text-[14px] font-bold text-slate-700">No saved documents found</p>
                            <p className="text-[12px] text-slate-400 max-w-sm mx-auto">Upload documents in the Files section or directly upload files to this asset.</p>
                        </div>
                    ) : (
                        filteredDocs.map((doc) => {
                            const isAlready = alreadySelectedUrls.includes(doc.url);
                            const isChecked = selectedDocIds.has(doc.id) || isAlready;

                            return (
                                <div 
                                    key={doc.id}
                                    onClick={() => !isAlready && toggleSelect(doc)}
                                    className={cn(
                                        "flex items-center justify-between p-3.5 rounded-xl border transition-all select-none",
                                        isAlready 
                                            ? "bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed" 
                                            : isChecked 
                                                ? "bg-primary/5 border-primary ring-1 ring-primary/30 cursor-pointer" 
                                                : "bg-card border-border hover:border-slate-300 hover:bg-slate-50/70 cursor-pointer shadow-2xs"
                                    )}
                                >
                                    <div className="flex items-center gap-3 min-w-0 flex-1 pr-3">
                                        <div className={cn(
                                            "w-9 h-9 rounded-lg flex items-center justify-center shrink-0",
                                            isChecked ? "bg-primary/10 text-primary" : "bg-slate-100 text-slate-500"
                                        )}>
                                            <FileText className="w-5 h-5" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-[13px] font-semibold text-slate-800 truncate">{doc.filename}</p>
                                            <div className="flex items-center gap-2 mt-0.5">
                                                <span className="text-[11px] font-medium text-slate-400">{formatFileSize(doc.size)}</span>
                                                {doc.tags && doc.tags.length > 0 && (
                                                    <span className="text-[11px] font-medium px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded">
                                                        {doc.tags.join(', ')}
                                                    </span>
                                                )}
                                                {isAlready && (
                                                    <span className="text-[11px] font-semibold text-emerald-600 ml-auto">Already Attached</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="shrink-0">
                                        <div className={cn(
                                            "w-5 h-5 rounded-md border flex items-center justify-center transition-all",
                                            isChecked 
                                                ? "bg-primary border-primary text-white" 
                                                : "border-slate-300 bg-white"
                                        )}>
                                            {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* Footer */}
                <div className="px-6 py-3.5 border-t border-border bg-slate-50 flex items-center justify-between">
                    <span className="text-[12px] font-medium text-slate-500">
                        {selectedDocIds.size} file{selectedDocIds.size !== 1 ? 's' : ''} selected
                    </span>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 text-[12px] font-semibold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleConfirm}
                            disabled={selectedDocIds.size === 0}
                            className="px-5 py-2 bg-primary text-white text-[12px] font-bold rounded-xl shadow-xs hover:bg-primary/90 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1.5"
                        >
                            <Plus className="w-4 h-4" />
                            Attach Selected Files
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};
