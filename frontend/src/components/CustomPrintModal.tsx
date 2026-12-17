import React, { useState } from 'react';
import { X, Printer, CheckSquare, Square, SlidersHorizontal, Check } from 'lucide-react';

export interface CustomPrintSections {
    overview: boolean;
    tasks: boolean;
    parts: boolean;
    labor: boolean;
    costs: boolean;
    signatures: boolean;
    activity: boolean;
}

interface CustomPrintModalProps {
    isOpen: boolean;
    onClose: () => void;
    workOrderNo: number | string;
    onPrint: (sections: CustomPrintSections) => void;
}

export const CustomPrintModal: React.FC<CustomPrintModalProps> = ({
    isOpen,
    onClose,
    workOrderNo,
    onPrint,
}) => {
    const [sections, setSections] = useState<CustomPrintSections>({
        overview: true,
        tasks: true,
        parts: true,
        labor: true,
        costs: true,
        signatures: true,
        activity: false,
    });

    if (!isOpen) return null;

    const toggleSection = (key: keyof CustomPrintSections) => {
        setSections(prev => ({ ...prev, [key]: !prev[key] }));
    };

    const toggleAll = (select: boolean) => {
        setSections({
            overview: select,
            tasks: select,
            parts: select,
            labor: select,
            costs: select,
            signatures: select,
            activity: select,
        });
    };

    const sectionItems: Array<{ key: keyof CustomPrintSections; label: string; desc: string }> = [
        { key: 'overview', label: 'Work Order Details & Asset Info', desc: 'Title, priority, status, assigned technician, dates, asset, and location' },
        { key: 'tasks', label: 'Checklist & Inspection Tasks', desc: 'All checklist items, required inputs, and technician responses' },
        { key: 'parts', label: 'Parts & Materials', desc: 'Planned and consumed parts with quantities and unit costs' },
        { key: 'labor', label: 'Labor Hours & Time Logs', desc: 'Technician logged hours, categories, hourly rates, and labor totals' },
        { key: 'costs', label: 'Additional Expenses & Costs', desc: 'Direct job card costs, third-party expenses, and misc costs' },
        { key: 'signatures', label: 'Signatures & Approvals', desc: 'Manager sign-offs, FDA compliance timestamps, and technician signatures' },
        { key: 'activity', label: 'Activity & Audit Log History', desc: 'Full timeline of status changes, notes, and lifecycle events' },
    ];

    return (
        <div className="fixed inset-0 z-[600] flex items-center justify-center p-4 md:p-6 animate-in fade-in duration-200">
            <div className="absolute inset-0 bg-background/30 backdrop-blur-sm" onClick={onClose} />
            <div className="relative w-full max-w-lg bg-card rounded-3xl shadow-2xl border border-border flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="px-6 py-5 border-b border-border flex items-center justify-between bg-muted/30">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-primary/10 rounded-2xl text-primary">
                            <SlidersHorizontal className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="text-[17px] font-black text-foreground tracking-tight">Custom Print PDF</h3>
                            <p className="text-[12px] font-medium text-muted-foreground">Select sections to include for WO #{workOrderNo}</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 hover:bg-muted/50 rounded-xl text-muted-foreground hover:text-foreground transition-all"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 space-y-4 max-h-[60vh] overflow-y-auto">
                    <div className="flex items-center justify-between pb-2 border-b border-border">
                        <span className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">Document Sections</span>
                        <div className="flex gap-2">
                            <button
                                onClick={() => toggleAll(true)}
                                className="text-[11px] font-bold text-primary hover:underline"
                            >
                                Select All
                            </button>
                            <span className="text-muted-foreground text-[11px]">|</span>
                            <button
                                onClick={() => toggleAll(false)}
                                className="text-[11px] font-bold text-muted-foreground hover:underline"
                            >
                                Clear All
                            </button>
                        </div>
                    </div>

                    <div className="space-y-2.5">
                        {sectionItems.map(({ key, label, desc }) => {
                            const isChecked = sections[key];
                            return (
                                <div
                                    key={key}
                                    onClick={() => toggleSection(key)}
                                    className={`flex items-start gap-3.5 p-3.5 rounded-2xl border transition-all cursor-pointer ${
                                        isChecked 
                                            ? 'bg-primary/5 border-primary/30 shadow-sm' 
                                            : 'bg-card border-border hover:bg-muted/30'
                                    }`}
                                >
                                    <div className={`mt-0.5 w-5 h-5 rounded-lg flex items-center justify-center transition-colors ${
                                        isChecked ? 'bg-primary text-primary-foreground' : 'border border-muted-foreground/40 bg-card'
                                    }`}>
                                        {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                    </div>
                                    <div className="flex-1">
                                        <p className="text-[13px] font-bold text-foreground leading-snug">{label}</p>
                                        <p className="text-[11px] text-muted-foreground font-medium mt-0.5 leading-snug">{desc}</p>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-4 border-t border-border flex items-center justify-end gap-3 bg-muted/20">
                    <button
                        onClick={onClose}
                        className="px-4 py-2.5 rounded-xl border border-border text-[13px] font-bold text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-all"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={() => {
                            onPrint(sections);
                            onClose();
                        }}
                        className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-[13px] font-black transition-all shadow-md shadow-primary/20"
                    >
                        <Printer className="w-4 h-4" />
                        <span>Print Custom PDF</span>
                    </button>
                </div>
            </div>
        </div>
    );
};
