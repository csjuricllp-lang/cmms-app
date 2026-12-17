import React, { useState } from 'react';
import { X, CircleCheck, AlertTriangle, ShieldCheck, MessageSquare, ClipboardCheck, ArrowRight, PenTool } from 'lucide-react';
import { cn } from '../lib/utils';
import { SignaturePad } from './SignaturePad';

import { useFailureCodes } from '../hooks/useFailureCodes';

interface Props {
    isOpen: boolean;
    onClose: () => void;
    onComplete: (data: {
        resolutionNotes: string;
        rcaCode: string;
        signature?: string;
        raiseRequest?: { title: string; priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' };
    }) => void;
    workOrderTitle: string;
    signatureRequired?: boolean;
}

export const CompletionWizard: React.FC<Props> = ({ 
    isOpen, 
    onClose, 
    onComplete, 
    workOrderTitle,
    signatureRequired = false 
}) => {
    const { failureCodes } = useFailureCodes();
    const [step, setStep] = useState(1);
    const [resolutionNotes, setResolutionNotes] = useState('');
    const [selectedRca, setSelectedRca] = useState('');
    const [signature, setSignature] = useState<string | null>(null);
    const [isPadOpen, setIsPadOpen] = useState(false);
    const [raiseDefectRequest, setRaiseDefectRequest] = useState(false);
    const [defectTitle, setDefectTitle] = useState('');
    const [defectPriority, setDefectPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('HIGH');

    if (!isOpen) return null;

    const handleFinish = () => {
        if (!resolutionNotes) return;
        if (signatureRequired && !signature) return;
        if (failureCodes.data && failureCodes.data.length > 0 && !selectedRca) return;
        onComplete({
            resolutionNotes,
            rcaCode: selectedRca,
            signature: signature || undefined,
            ...(raiseDefectRequest
                ? {
                      raiseRequest: {
                          title: defectTitle.trim() || `Defect found during ${workOrderTitle}`,
                          priority: defectPriority,
                      },
                  }
                : {}),
        });
    };

    return (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px]" onClick={onClose} />
            
            <div className="relative w-full max-w-xl bg-card rounded-xl shadow-xl border border-border overflow-hidden animate-in fade-in zoom-in-[0.98] duration-200">
                {/* Header Section */}
                <div className="px-6 py-4 border-b border-border relative">
                    <button 
                        onClick={onClose}
                        className="absolute top-3.5 right-4 p-2 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                        aria-label="Close"
                        title="Close"
                    >
                        <X className="w-5 h-5" />
                    </button>
                    <div className="flex items-center gap-3 pr-10">
                        <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 flex items-center justify-center shrink-0">
                            <CircleCheck className="w-5 h-5 text-emerald-600" />
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-[17px] font-semibold text-foreground leading-tight">
                                Complete job
                            </h2>
                            <p className="text-[13px] text-muted-foreground truncate">
                                {workOrderTitle} · Step {step} of {signatureRequired ? 3 : 2}
                            </p>
                        </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-transparent">
                        <div 
                            className="h-full bg-emerald-500 transition-all duration-700 ease-out"
                            style={{ width: `${(step / (signatureRequired ? 3 : 2)) * 100}%` }}
                        />
                    </div>
                </div>

                {/* Body Section */}
                <div className="p-6">
                    {step === 1 && (
                        <div className="space-y-5 animate-in fade-in duration-200">
                            <div className="flex items-center gap-2">
                                <MessageSquare className="w-4 h-4 text-primary" />
                                <h3 className="text-[15px] font-semibold text-foreground">What was done</h3>
                            </div>
                            
                            <div className="space-y-1.5">
                                <label className="text-[13px] text-muted-foreground">Work done and result</label>
                                <textarea
                                    value={resolutionNotes}
                                    onChange={(e) => setResolutionNotes(e.target.value)}
                                    placeholder="What was fixed, parts replaced, anything still to watch…"
                                    className="w-full min-h-[120px] px-3.5 py-3 bg-card border border-border rounded-lg text-[14px] text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors custom-scrollbar"
                                />
                            </div>

                            <div className="p-3.5 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/20 space-y-3">
                                <label className="flex items-center gap-2.5 text-[13px] font-medium text-foreground cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        checked={raiseDefectRequest}
                                        onChange={(e) => setRaiseDefectRequest(e.target.checked)}
                                        className="rounded border-border text-amber-600 focus:ring-amber-500 cursor-pointer"
                                    />
                                    <span>Found another fault? Also raise a request for it</span>
                                </label>
                                {raiseDefectRequest && (
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                                        <input
                                            type="text"
                                            value={defectTitle}
                                            onChange={(e) => setDefectTitle(e.target.value)}
                                            placeholder={`Defect found during ${workOrderTitle}`}
                                            className="sm:col-span-2 px-3 py-2 rounded-lg border border-border bg-card text-[13px] text-foreground outline-none focus:border-amber-500"
                                        />
                                        <select
                                            value={defectPriority}
                                            onChange={(e) => setDefectPriority(e.target.value as any)}
                                            className="px-3 py-2 rounded-lg border border-border bg-card text-[13px] text-foreground outline-none cursor-pointer"
                                        >
                                            <option value="MEDIUM">Medium</option>
                                            <option value="HIGH">High</option>
                                            <option value="CRITICAL">Critical</option>
                                        </select>
                                    </div>
                                )}
                            </div>

                            <button 
                                onClick={() => resolutionNotes && setStep(2)}
                                disabled={!resolutionNotes}
                                className="w-full h-10 bg-slate-900 hover:bg-black text-white rounded-lg text-[14px] font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-30"
                            >
                                Next: root cause
                                <ArrowRight className="w-4 h-4" />
                            </button>
                        </div>
                    )}

                    {step === 2 && (
                        <div className="space-y-5 animate-in fade-in duration-200">
                            <div className="flex items-center gap-2">
                                <AlertTriangle className="w-4 h-4 text-amber-500" />
                                <h3 className="text-[15px] font-semibold text-foreground">Root cause</h3>
                            </div>

                            <div className="grid grid-cols-1 gap-2 max-h-[45vh] overflow-y-auto custom-scrollbar">
                                {(!failureCodes.data || failureCodes.data.length === 0) ? (
                                    <div className="p-4 text-center text-[13px] text-muted-foreground bg-muted/40 rounded-lg border border-border">
                                        No failure codes set up yet. You can finish without one.
                                    </div>
                                ) : (
                                    failureCodes.data.map((item) => (
                                        <button
                                            key={item.id}
                                            onClick={() => setSelectedRca(item.id)}
                                            className={cn(
                                                "flex items-center justify-between px-4 py-3 rounded-lg border transition-colors text-left group",
                                                selectedRca === item.id 
                                                    ? "bg-primary/5 border-primary" 
                                                    : "bg-card border-border hover:border-primary/40"
                                            )}
                                        >
                                            <div className="flex items-center gap-3">
                                                <div className={cn(
                                                    "w-8 h-8 rounded-md flex items-center justify-center shrink-0",
                                                    selectedRca === item.id ? "bg-primary text-white" : "bg-muted text-muted-foreground"
                                                )}>
                                                    <ShieldCheck className="w-4 h-4" />
                                                </div>
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="px-1.5 py-0.5 bg-muted text-muted-foreground text-[11px] font-medium rounded">{item.code}</span>
                                                        <p className={cn("text-[14px] font-medium", selectedRca === item.id ? "text-primary" : "text-foreground")}>{item.name}</p>
                                                    </div>
                                                    <p className="text-[12px] text-muted-foreground mt-0.5">{item.description}</p>
                                                </div>
                                            </div>
                                        </button>
                                    ))
                                )}
                            </div>

                            <div className="flex gap-2">
                                <button 
                                    onClick={() => setStep(1)}
                                    className="h-10 px-5 bg-muted/50 hover:bg-muted text-foreground rounded-lg text-[14px] font-medium transition-colors"
                                >
                                    Back
                                </button>
                                {signatureRequired ? (
                                    <button 
                                        onClick={() => setStep(3)}
                                        disabled={failureCodes.data && failureCodes.data.length > 0 ? !selectedRca : false}
                                        className="flex-1 h-10 bg-slate-900 hover:bg-black text-white rounded-lg text-[14px] font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-30"
                                    >
                                        Next: sign off
                                        <ClipboardCheck className="w-4 h-4" />
                                    </button>
                                ) : (
                                    <button 
                                        onClick={handleFinish}
                                        disabled={failureCodes.data && failureCodes.data.length > 0 ? !selectedRca : false}
                                        className="flex-1 h-10 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-[14px] font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-30"
                                    >
                                        Complete job
                                        <CircleCheck className="w-4 h-4" />
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    {signatureRequired && step === 3 && (
                        <div className="space-y-4 animate-in fade-in duration-200">
                            <div className="flex flex-col items-center text-center space-y-1.5 py-1">
                                <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 flex items-center justify-center text-emerald-600 mb-1">
                                    <ShieldCheck className="w-5 h-5" />
                                </div>
                                <h3 className="text-[15px] font-semibold text-foreground">
                                    Technician sign-off {!signatureRequired && <span className="text-[13px] text-muted-foreground font-normal ml-1">(optional)</span>}
                                </h3>
                                <p className="text-muted-foreground text-[13px] max-w-sm">
                                    {signatureRequired 
                                        ? "Please sign before completing this job." 
                                        : "By completing, you confirm safety steps were followed and the equipment is back in working order."}
                                </p>
                            </div>

                            {!signature ? (
                                <button
                                    onClick={() => setIsPadOpen(true)}
                                    className="w-full p-5 rounded-lg border border-dashed border-border bg-muted/40 hover:bg-muted hover:border-primary/40 transition-colors flex flex-col items-center gap-2 group cursor-pointer"
                                >
                                    <div className="w-9 h-9 rounded-lg bg-card border border-border flex items-center justify-center">
                                        <PenTool className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
                                    </div>
                                    <span className="text-[13px] font-medium text-muted-foreground group-hover:text-foreground transition-colors">
                                        Tap to sign {signatureRequired ? '(Required)' : '(Optional)'}
                                    </span>
                                </button>
                            ) : (
                                <div className="space-y-3 animate-in zoom-in-95 duration-500">
                                    <div className="relative h-[160px] bg-slate-900 rounded-lg overflow-hidden border border-emerald-500/30 group">
                                        <img src={signature} alt="Signature" className="w-full h-full object-contain p-4" />
                                        <button 
                                            onClick={() => setSignature(null)}
                                            className="absolute top-3 right-3 p-1.5 bg-black/40 hover:bg-black/60 rounded-full text-white backdrop-blur-md transition-all opacity-0 group-hover:opacity-100"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                        <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/60 to-transparent flex items-center justify-between">
                                            <span className="text-[12px] font-medium text-emerald-400">Signed</span>
                                            <ShieldCheck className="w-4 h-4 text-emerald-400" />
                                        </div>
                                    </div>
                                    <p className="text-center text-[12px] text-muted-foreground">Signed at {new Date().toLocaleTimeString()}</p>
                                </div>
                            )}

                            <div className="flex gap-2">
                                <button 
                                    onClick={() => setStep(2)}
                                    className="h-10 px-5 bg-muted/50 hover:bg-muted text-foreground rounded-lg text-[14px] font-medium transition-colors"
                                >
                                    Back
                                </button>
                                <button 
                                    onClick={handleFinish}
                                    disabled={signatureRequired ? !signature : false}
                                    className="flex-1 h-10 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-[14px] font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-30"
                                >
                                    Complete job
                                    <CircleCheck className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {isPadOpen && (
                <SignaturePad 
                    onSave={(sig) => {
                        setSignature(sig);
                        setIsPadOpen(false);
                    }}
                    onCancel={() => setIsPadOpen(false)}
                />
            )}
        </div>
    );
};
