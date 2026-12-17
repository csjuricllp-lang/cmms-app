import React, { useState, useEffect, useMemo } from 'react';
import { X, Check, FileText, Image, Video, FileSpreadsheet, Calendar, HardDrive, User, Tags } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../lib/utils';

export interface FileFilterState {
    fileTypes: string[];   // 'document' | 'spreadsheet' | 'image' | 'video' | 'other'
    tags: string[];
    sizeRange: string;     // 'all' | 'under1mb' | '1to10mb' | '10to50mb' | 'over50mb'
    dateRange: string;     // 'all' | 'today' | '7days' | '30days' | '90days'
    uploadedBy: string[];  // user names
}

export const DEFAULT_FILE_FILTERS: FileFilterState = {
    fileTypes: [],
    tags: [],
    sizeRange: 'all',
    dateRange: 'all',
    uploadedBy: [],
};

interface FileFiltersModalProps {
    isOpen: boolean;
    onClose: () => void;
    filters: FileFilterState;
    onApply: (filters: FileFilterState) => void;
    availableTags?: string[];
    availableUploaders?: string[];
}

export const FileFiltersModal: React.FC<FileFiltersModalProps> = ({
    isOpen,
    onClose,
    filters,
    onApply,
    availableTags = [],
    availableUploaders = [],
}) => {
    const [draft, setDraft] = useState<FileFilterState>(filters);

    useEffect(() => {
        if (isOpen) {
            setDraft(filters);
        }
    }, [isOpen, filters]);

    const activeCount = useMemo(() => {
        let count = 0;
        if (draft.fileTypes.length > 0) count += draft.fileTypes.length;
        if (draft.tags.length > 0) count += draft.tags.length;
        if (draft.sizeRange !== 'all') count += 1;
        if (draft.dateRange !== 'all') count += 1;
        if (draft.uploadedBy.length > 0) count += draft.uploadedBy.length;
        return count;
    }, [draft]);

    const toggleFileType = (type: string) => {
        setDraft(prev => ({
            ...prev,
            fileTypes: prev.fileTypes.includes(type)
                ? prev.fileTypes.filter(t => t !== type)
                : [...prev.fileTypes, type]
        }));
    };

    const toggleTag = (tag: string) => {
        setDraft(prev => ({
            ...prev,
            tags: prev.tags.includes(tag)
                ? prev.tags.filter(t => t !== tag)
                : [...prev.tags, tag]
        }));
    };

    const toggleUploader = (name: string) => {
        setDraft(prev => ({
            ...prev,
            uploadedBy: prev.uploadedBy.includes(name)
                ? prev.uploadedBy.filter(u => u !== name)
                : [...prev.uploadedBy, name]
        }));
    };

    const handleClearAll = () => {
        setDraft(DEFAULT_FILE_FILTERS);
    };

    const handleApply = () => {
        onApply(draft);
        onClose();
    };

    if (!isOpen) return null;

    const fileTypeOptions = [
        { id: 'document', label: 'Documents / PDFs', icon: FileText, color: 'text-rose-600' },
        { id: 'spreadsheet', label: 'Spreadsheets (Excel/CSV)', icon: FileSpreadsheet, color: 'text-emerald-600' },
        { id: 'image', label: 'Images (PNG/JPG)', icon: Image, color: 'text-blue-600' },
        { id: 'video', label: 'Videos (MP4/MOV)', icon: Video, color: 'text-purple-600' },
    ];

    const sizeOptions = [
        { id: 'all', label: 'All Sizes' },
        { id: 'under1mb', label: '< 1 MB' },
        { id: '1to10mb', label: '1 MB – 10 MB' },
        { id: '10to50mb', label: '10 MB – 50 MB' },
        { id: 'over50mb', label: '> 50 MB' },
    ];

    const dateOptions = [
        { id: 'all', label: 'All Time' },
        { id: 'today', label: 'Today' },
        { id: '7days', label: 'Last 7 Days' },
        { id: '30days', label: 'Last 30 Days' },
        { id: '90days', label: 'Last 90 Days' },
    ];

    return (
        <AnimatePresence>
            <div className="fixed inset-0 z-[1200] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
                <div className="fixed inset-0" onClick={onClose} />
                <motion.div
                    initial={{ opacity: 0, scale: 0.95, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 10 }}
                    className="relative bg-card w-full max-w-[560px] rounded-2xl shadow-2xl flex flex-col border border-slate-200/80 overflow-hidden max-h-[85vh] z-10"
                >
                    {/* Header */}
                    <div className="px-6 py-4.5 flex items-center justify-between border-b border-slate-100 bg-white">
                        <div className="flex items-center gap-2.5">
                            <h2 className="text-[17px] font-black text-slate-800 tracking-tight">Filter Files</h2>
                            {activeCount > 0 && (
                                <span className="text-[11px] font-black bg-primary/10 text-primary px-2.5 py-0.5 rounded-full border border-primary/20">
                                    {activeCount} active
                                </span>
                            )}
                        </div>
                        <button
                            onClick={onClose}
                            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {/* Scrollable Body */}
                    <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6 custom-scrollbar bg-slate-50/40">
                        {/* 1. File Type */}
                        <div>
                            <div className="flex items-center gap-2 mb-3">
                                <FileText className="w-4 h-4 text-slate-500" />
                                <h3 className="text-[13px] font-bold text-slate-700 uppercase tracking-wider">File Type</h3>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {fileTypeOptions.map(opt => {
                                    const Icon = opt.icon;
                                    const isSelected = draft.fileTypes.includes(opt.id);
                                    return (
                                        <button
                                            key={opt.id}
                                            type="button"
                                            onClick={() => toggleFileType(opt.id)}
                                            className={cn(
                                                "flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer",
                                                isSelected
                                                    ? "bg-primary/5 border-primary text-slate-800 font-semibold shadow-2xs"
                                                    : "bg-white border-slate-200/80 text-slate-600 hover:border-slate-300"
                                            )}
                                        >
                                            <div className={cn(
                                                "w-4 h-4 rounded border flex items-center justify-center transition-all",
                                                isSelected ? "bg-primary border-primary" : "border-slate-300 bg-white"
                                            )}>
                                                {isSelected && <Check className="w-3 h-3 text-white stroke-[3.5]" />}
                                            </div>
                                            <Icon className={cn("w-4 h-4", opt.color)} />
                                            <span className="text-[13px]">{opt.label}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* 2. Tags */}
                        {availableTags.length > 0 && (
                            <div>
                                <div className="flex items-center gap-2 mb-3">
                                    <Tags className="w-4 h-4 text-slate-500" />
                                    <h3 className="text-[13px] font-bold text-slate-700 uppercase tracking-wider">Tags</h3>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {availableTags.map(tag => {
                                        const isSelected = draft.tags.includes(tag);
                                        return (
                                            <button
                                                key={tag}
                                                type="button"
                                                onClick={() => toggleTag(tag)}
                                                className={cn(
                                                    "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-semibold transition-all cursor-pointer",
                                                    isSelected
                                                        ? "bg-primary text-white border-primary shadow-xs"
                                                        : "bg-white border-slate-200/80 text-slate-600 hover:border-slate-300"
                                                )}
                                            >
                                                {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                                <span>{tag}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* 3. File Size Range */}
                        <div>
                            <div className="flex items-center gap-2 mb-3">
                                <HardDrive className="w-4 h-4 text-slate-500" />
                                <h3 className="text-[13px] font-bold text-slate-700 uppercase tracking-wider">File Size</h3>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {sizeOptions.map(opt => {
                                    const isSelected = draft.sizeRange === opt.id;
                                    return (
                                        <button
                                            key={opt.id}
                                            type="button"
                                            onClick={() => setDraft(prev => ({ ...prev, sizeRange: opt.id }))}
                                            className={cn(
                                                "px-3 py-1.5 rounded-lg border text-[12px] font-semibold transition-all cursor-pointer",
                                                isSelected
                                                    ? "bg-slate-800 text-white border-slate-800 shadow-xs"
                                                    : "bg-white border-slate-200/80 text-slate-600 hover:border-slate-300"
                                            )}
                                        >
                                            {opt.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* 4. Upload Date */}
                        <div>
                            <div className="flex items-center gap-2 mb-3">
                                <Calendar className="w-4 h-4 text-slate-500" />
                                <h3 className="text-[13px] font-bold text-slate-700 uppercase tracking-wider">Upload Date</h3>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {dateOptions.map(opt => {
                                    const isSelected = draft.dateRange === opt.id;
                                    return (
                                        <button
                                            key={opt.id}
                                            type="button"
                                            onClick={() => setDraft(prev => ({ ...prev, dateRange: opt.id }))}
                                            className={cn(
                                                "px-3 py-1.5 rounded-lg border text-[12px] font-semibold transition-all cursor-pointer",
                                                isSelected
                                                    ? "bg-slate-800 text-white border-slate-800 shadow-xs"
                                                    : "bg-white border-slate-200/80 text-slate-600 hover:border-slate-300"
                                            )}
                                        >
                                            {opt.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* 5. Uploaded By */}
                        {availableUploaders.length > 0 && (
                            <div>
                                <div className="flex items-center gap-2 mb-3">
                                    <User className="w-4 h-4 text-slate-500" />
                                    <h3 className="text-[13px] font-bold text-slate-700 uppercase tracking-wider">Uploaded By</h3>
                                </div>
                                <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto">
                                    {availableUploaders.map(uploader => {
                                        const isSelected = draft.uploadedBy.includes(uploader);
                                        return (
                                            <button
                                                key={uploader}
                                                type="button"
                                                onClick={() => toggleUploader(uploader)}
                                                className={cn(
                                                    "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-semibold transition-all cursor-pointer",
                                                    isSelected
                                                        ? "bg-primary text-white border-primary shadow-xs"
                                                        : "bg-white border-slate-200/80 text-slate-600 hover:border-slate-300"
                                                )}
                                            >
                                                {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                                <span>{uploader}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Footer */}
                    <div className="px-6 py-4 border-t border-slate-100 bg-white flex items-center justify-between">
                        <button
                            type="button"
                            onClick={handleClearAll}
                            disabled={activeCount === 0}
                            className={cn(
                                "text-[13px] font-semibold transition-colors cursor-pointer",
                                activeCount > 0 ? "text-rose-600 hover:text-rose-700" : "text-slate-300 cursor-not-allowed"
                            )}
                        >
                            Reset All
                        </button>
                        <div className="flex items-center gap-3">
                            <button
                                type="button"
                                onClick={onClose}
                                className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleApply}
                                className="px-5 py-2 bg-primary hover:bg-primary/90 text-white rounded-xl text-[13px] font-bold transition-all shadow-xs cursor-pointer active:scale-95"
                            >
                                Apply Filters {activeCount > 0 && `(${activeCount})`}
                            </button>
                        </div>
                    </div>
                </motion.div>
            </div>
        </AnimatePresence>
    );
};

