import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
    Wrench, ChevronDown, Search, Check, AlertTriangle, X
} from 'lucide-react';
import { cn } from '../lib/utils';
import { TOOL_STATUS_META, type SpecialToolItem } from '../hooks/useSpecialTools';

interface SpecialToolsDropdownProps {
    tools: SpecialToolItem[];
    selectedToolIds: string[];
    onChange: (nextIds: string[]) => void;
    linkedToolIds?: string[];
    label?: string;
    placeholder?: string;
    emptyCatalogMessage?: string;
    disabled?: boolean;
}

export const SpecialToolsDropdown: React.FC<SpecialToolsDropdownProps> = ({
    tools,
    selectedToolIds,
    onChange,
    linkedToolIds = [],
    label = 'Required Special Tools',
    placeholder = 'Select required tools...',
    emptyCatalogMessage = 'No special tools configured yet. Add or upload tools in Settings → Work Orders → Special Tools (or upload on the Machine).',
    disabled = false,
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [machineOnly, setMachineOnly] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleOutside = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setIsOpen(false);
            }
        };
        if (isOpen) {
            document.addEventListener('mousedown', handleOutside);
        }
        return () => document.removeEventListener('mousedown', handleOutside);
    }, [isOpen]);

    const linkedSet = useMemo(() => new Set(linkedToolIds), [linkedToolIds]);
    const selectedSet = useMemo(() => new Set(selectedToolIds), [selectedToolIds]);

    const selectedTools = useMemo(
        () => tools.filter(t => selectedSet.has(t.id)),
        [tools, selectedSet]
    );

    const unavailableSelected = useMemo(
        () => selectedTools.filter(t => TOOL_STATUS_META[t.status]?.isUnavailable),
        [selectedTools]
    );

    const filteredTools = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return tools.filter(t => {
            if (machineOnly && linkedSet.size > 0 && !linkedSet.has(t.id)) {
                return false;
            }
            if (!q) return true;
            const statusLabel = TOOL_STATUS_META[t.status]?.label?.toLowerCase() || '';
            return (
                t.name.toLowerCase().includes(q) ||
                (t.code && t.code.toLowerCase().includes(q)) ||
                (t.category && t.category.toLowerCase().includes(q)) ||
                statusLabel.includes(q)
            );
        });
    }, [tools, searchQuery, machineOnly, linkedSet]);

    const machineTools = useMemo(
        () => filteredTools.filter(t => linkedSet.has(t.id)),
        [filteredTools, linkedSet]
    );

    const otherTools = useMemo(
        () => filteredTools.filter(t => !linkedSet.has(t.id)),
        [filteredTools, linkedSet]
    );

    const toggleTool = (toolId: string) => {
        if (selectedSet.has(toolId)) {
            onChange(selectedToolIds.filter(id => id !== toolId));
        } else {
            onChange([...selectedToolIds, toolId]);
        }
    };

    const renderToolRow = (tool: SpecialToolItem) => {
        const isChecked = selectedSet.has(tool.id);
        const statusMeta = TOOL_STATUS_META[tool.status] || TOOL_STATUS_META.AVAILABLE;

        return (
            <label
                key={tool.id}
                onClick={(e) => {
                    e.preventDefault();
                    toggleTool(tool.id);
                }}
                className={cn(
                    'flex items-start gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-colors select-none',
                    isChecked ? 'bg-primary/5 hover:bg-primary/10' : 'hover:bg-slate-50'
                )}
            >
                <span
                    className={cn(
                        'mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors',
                        isChecked
                            ? 'bg-primary border-primary text-white'
                            : 'bg-white border-slate-300'
                    )}
                >
                    {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                </span>
                <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-slate-800 truncate">
                            {tool.name}
                            {tool.code && (
                                <span className="ml-1.5 text-[11px] font-bold text-slate-400">
                                    #{tool.code}
                                </span>
                            )}
                        </span>
                        <span
                            className={cn(
                                'px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0',
                                statusMeta.badgeClass
                            )}
                        >
                            {statusMeta.label}
                        </span>
                    </div>
                    {(tool.category || tool.checkedOutBy || tool.calibrationDueDate) && (
                        <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-slate-400">
                            {tool.category && <span>{tool.category}</span>}
                            {tool.status === 'CHECKED_OUT' && tool.checkedOutBy && (
                                <span className="text-amber-600 font-medium">
                                    • Borrowed by {tool.checkedOutBy}
                                </span>
                            )}
                            {tool.calibrationDueDate && (
                                <span>• Cal. Due: {tool.calibrationDueDate}</span>
                            )}
                        </div>
                    )}
                </div>
            </label>
        );
    };

    return (
        <div ref={containerRef} className="relative space-y-2">
            {label && (
                <div className="flex items-center justify-between">
                    <label className="text-[12px] font-bold text-slate-700 flex items-center gap-1.5">
                        <Wrench className="w-3.5 h-3.5 text-slate-500" />
                        {label}
                    </label>
                    {selectedTools.length > 0 && (
                        <span className="text-[11px] font-bold text-primary">
                            {selectedTools.length} selected
                        </span>
                    )}
                </div>
            )}

            <button
                type="button"
                disabled={disabled}
                onClick={() => setIsOpen(prev => !prev)}
                className={cn(
                    'w-full flex items-center justify-between gap-2 px-3.5 py-2.5 bg-card border rounded-xl text-left transition-all cursor-pointer',
                    isOpen ? 'border-primary ring-2 ring-primary/15' : 'border-border hover:border-slate-300',
                    disabled && 'opacity-50 cursor-not-allowed'
                )}
            >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                    <Wrench className="w-4 h-4 text-slate-400 shrink-0" />
                    {selectedTools.length === 0 ? (
                        <span className="text-[13px] text-slate-400 truncate">{placeholder}</span>
                    ) : (
                        <span className="text-[13px] font-semibold text-slate-800 truncate">
                            {selectedTools.map(t => t.name).join(', ')}
                        </span>
                    )}
                </div>
                <ChevronDown
                    className={cn(
                        'w-4 h-4 text-slate-400 shrink-0 transition-transform',
                        isOpen && 'rotate-180'
                    )}
                />
            </button>

            {selectedTools.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                    {selectedTools.map(tool => {
                        const statusMeta = TOOL_STATUS_META[tool.status] || TOOL_STATUS_META.AVAILABLE;
                        return (
                            <span
                                key={tool.id}
                                className={cn(
                                    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border',
                                    statusMeta.isUnavailable
                                        ? statusMeta.badgeClass
                                        : 'bg-slate-100 text-slate-700 border-slate-200'
                                )}
                            >
                                {statusMeta.isUnavailable && <AlertTriangle className="w-3 h-3 shrink-0" />}
                                <span>
                                    {tool.name}
                                    {tool.code ? ` (#${tool.code})` : ''}
                                </span>
                                {!disabled && (
                                    <button
                                        type="button"
                                        onClick={() => toggleTool(tool.id)}
                                        className="hover:text-rose-600 cursor-pointer"
                                        title="Remove tool"
                                    >
                                        <X className="w-3 h-3" />
                                    </button>
                                )}
                            </span>
                        );
                    })}
                </div>
            )}

            {unavailableSelected.length > 0 && (
                <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 font-medium">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                        Availability warning:{' '}
                        {unavailableSelected
                            .map(t => `${t.name} (${TOOL_STATUS_META[t.status].label})`)
                            .join(', ')}
                        . Verify tool availability before dispatching technician.
                    </span>
                </div>
            )}

            {isOpen && (
                <div className="absolute left-0 right-0 z-[120] mt-1 bg-card border border-border rounded-2xl shadow-2xl overflow-hidden">
                    <div className="p-2.5 border-b border-border/70 space-y-2 bg-slate-50/70">
                        <div className="relative">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search tools by keyword, tag #, or status..."
                                autoFocus
                                className="w-full pl-8 pr-3 py-2 text-[12px] bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-primary"
                            />
                        </div>

                        {linkedToolIds.length > 0 && (
                            <div className="flex items-center justify-between text-[11px]">
                                <span className="text-slate-500 font-medium">
                                    {linkedToolIds.length} tool{linkedToolIds.length > 1 ? 's' : ''} linked to this machine
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setMachineOnly(prev => !prev)}
                                    className="font-bold text-primary hover:underline cursor-pointer"
                                >
                                    {machineOnly ? 'Show All Catalog Tools' : 'Machine Tools Only'}
                                </button>
                            </div>
                        )}
                    </div>

                    <div className="max-h-64 overflow-y-auto p-1.5 space-y-1">
                        {tools.length === 0 ? (
                            <p className="p-4 text-center text-[12px] text-slate-400">
                                {emptyCatalogMessage}
                            </p>
                        ) : filteredTools.length === 0 ? (
                            <p className="p-4 text-center text-[12px] text-slate-400">
                                No tools match "{searchQuery}"
                            </p>
                        ) : (
                            <>
                                {machineTools.length > 0 && (
                                    <div className="space-y-0.5">
                                        <div className="px-3 py-1 text-[10px] font-black uppercase tracking-wider text-primary">
                                            Recommended for This Machine
                                        </div>
                                        {machineTools.map(renderToolRow)}
                                    </div>
                                )}

                                {otherTools.length > 0 && (
                                    <div className="space-y-0.5">
                                        {machineTools.length > 0 && (
                                            <div className="px-3 pt-2 pb-1 text-[10px] font-black uppercase tracking-wider text-slate-400 border-t border-slate-100 mt-1">
                                                All Other Catalog Tools
                                            </div>
                                        )}
                                        {otherTools.map(renderToolRow)}
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};
