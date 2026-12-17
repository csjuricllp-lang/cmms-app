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
            <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md" onClick={onClose} />
            
            <div className="relative w-full max-w-2xl bg-card rounded-[40px] shadow-[0_32px_120px_rgba(0,0,0,0.5)] border border-white/20 overflow-hidden animate-in fade-in zoom-in-95 duration-500">
                {/* Header Section */}
                <div className="bg-slate-900 px-10 py-10 text-white relative">
                    <button 
                        onClick={onClose}
                        className="absolute top-8 right-8 p-2 text-white/40 hover:text-white transition-colors"
                    >
                        <X className="w-6 h-6" />
                    </button>
                    
                    <div className="flex items-center gap-4 mb-4">
                        <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center">
                            <CircleCheck className="w-7 h-7 text-emerald-400" />
                        </div>
                        <div className="px-4 py-1.5 rounded-full bg-white/10 border border-white/10 text-[10px] font-black uppercase tracking-[0.2em]">
                            Mission Completion Protocol
                        </div>
                    </div>

                    <h2 className="text-[32px] font-black italic tracking-tight uppercase leading-none mb-2">
                        Close Work Order
                    </h2>
                    <p className="text-white/40 text-[14px] font-bold italic truncate max-w-[80%]">
                        Target: {workOrderTitle}
                    </p>

                    {/* Progress Bar */}
                    <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-white/5">
                        <div 
                            className="h-full bg-emerald-500 transition-all duration-700 ease-out"
                            style={{ width: `${(step / (signatureRequired ? 3 : 2)) * 100}%` }}
                        />
                    </div>
                </div>

                {/* Body Section */}
                <div className="p-10">
                    {step === 1 && (
                        <div className="space-y-8 animate-in slide-in-from-right-8 duration-500">
                            <div className="flex items-center gap-4 pb-2">
                                <MessageSquare className="w-6 h-6 text-primary" />
                                <h3 className="text-[20px] font-black italic uppercase">Resolution Logistics</h3>
                            </div>
                            
                            <div className="space-y-4">
                                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest italic ml-2">What was the final outcome?</label>
                                <textarea
                                    value={resolutionNotes}
                                    onChange={(e) => setResolutionNotes(e.target.value)}
                                    placeholder="Describe the solution, parts replaced, and any remaining observations..."
                                    className="w-full min-h-[140px] p-6 bg-muted/50 border border-slate-100 rounded-[28px] text-[15px] font-bold focus:outline-none focus:ring-4 focus:ring-primary/10 focus:bg-card transition-all custom-scrollbar"
                                />
                            </div>

                            <div className="p-4 rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/20 space-y-3">
                                <label className="flex items-center gap-2.5 text-xs font-bold text-foreground cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        checked={raiseDefectRequest}
                                        onChange={(e) => setRaiseDefectRequest(e.target.checked)}
                                        className="rounded border-border text-amber-600 focus:ring-amber-500 cursor-pointer"
                                    />
                                    <span>Defect found during check — also raise a Maintenance Request</span>
                                </label>
                                {raiseDefectRequest && (
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                                        <input
                                            type="text"
                                            value={defectTitle}
                                            onChange={(e) => setDefectTitle(e.target.value)}
                                            placeholder={`Defect found during ${workOrderTitle}`}
                                            className="sm:col-span-2 px-3 py-2 rounded-xl border border-border bg-card text-xs font-semibold text-foreground outline-none focus:border-amber-500"
                                        />
                                        <select
                                            value={defectPriority}
                                            onChange={(e) => setDefectPriority(e.target.value as any)}
                                            className="px-3 py-2 rounded-xl border border-border bg-card text-xs font-semibold text-foreground outline-none cursor-pointer"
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
                                className="w-full py-6 bg-slate-900 hover:bg-black text-white rounded-[24px] text-[15px] font-black uppercase tracking-widest italic flex items-center justify-center gap-3 transition-all active:scale-95 disabled:opacity-20 shadow-xl"
                            >
                                Identify Root Cause
                                <ArrowRight className="w-5 h-5" />
                            </button>
                        </div>
                    )}

                    {step === 2 && (
                        <div className="space-y-8 animate-in slide-in-from-right-8 duration-500">
                            <div className="flex items-center gap-4 pb-2">
                                <AlertTriangle className="w-6 h-6 text-amber-500" />
                                <h3 className="text-[20px] font-black italic uppercase">Root Cause Analysis</h3>
                            </div>

                            <div className="grid grid-cols-1 gap-4">
                                {(!failureCodes.data || failureCodes.data.length === 0) ? (
                                    <div className="p-6 text-center text-slate-400 font-bold bg-muted/50 rounded-2xl border border-slate-100">
                                        No failure codes configured. You may proceed to the next step.
                                    </div>
                                ) : (
                                    failureCodes.data.map((item) => (
                                        <button
                                            key={item.id}
                                            onClick={() => setSelectedRca(item.id)}
                                            className={cn(
                                                "flex items-center justify-between p-6 rounded-[24px] border transition-all text-left group",
                                                selectedRca === item.id 
                                                    ? "bg-primary/5 border-primary shadow-lg shadow-primary/10" 
                                                    : "bg-card border-slate-100 hover:border-slate-300"
                                            )}
                                        >
                                            <div className="flex items-center gap-5">
                                                <div className={cn(
                                                    "w-12 h-12 rounded-2xl flex items-center justify-center transition-all",
                                                    selectedRca === item.id ? "bg-primary text-white" : "bg-muted/50 text-slate-400"
                                                )}>
                                                    <ShieldCheck className="w-6 h-6" />
                                                </div>
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="px-2 py-0.5 bg-muted text-slate-600 text-[10px] font-black uppercase tracking-widest rounded">{item.code}</span>
                                                        <p className={cn("text-[15px] font-black italic uppercase", selectedRca === item.id ? "text-primary" : "text-foreground/90")}>{item.name}</p>
                                                    </div>
                                                    <p className="text-[11px] font-bold text-slate-400 italic opacity-60 uppercase tracking-tight mt-1">{item.description}</p>
                                                </div>
                                            </div>
                                        </button>
                                    ))
                                )}
                            </div>

                            <div className="flex gap-4">
                                <button 
                                    onClick={() => setStep(1)}
                                    className="px-8 py-6 bg-muted/50 hover:bg-muted text-slate-600 rounded-[24px] text-[15px] font-black uppercase tracking-widest italic transition-all"
                                >
                                    Back
                                </button>
                                {signatureRequired ? (
                                    <button 
                                        onClick={() => setStep(3)}
                                        disabled={failureCodes.data && failureCodes.data.length > 0 ? !selectedRca : false}
                                        className="flex-1 py-6 bg-slate-900 hover:bg-black text-white rounded-[24px] text-[15px] font-black uppercase tracking-widest italic flex items-center justify-center gap-3 transition-all active:scale-95 disabled:opacity-20 shadow-xl"
                                    >
                                        Final Certification
                                        <ClipboardCheck className="w-5 h-5" />
                                    </button>
                                ) : (
                                    <button 
                                        onClick={handleFinish}
                                        disabled={failureCodes.data && failureCodes.data.length > 0 ? !selectedRca : false}
                                        className="flex-1 py-6 bg-emerald-500 hover:bg-emerald-600 text-white rounded-[24px] text-[15px] font-black uppercase tracking-widest italic flex items-center justify-center gap-3 transition-all active:scale-95 disabled:opacity-20 shadow-xl shadow-emerald-500/20"
                                    >
                                        Finalize Mission
                                        <CircleCheck className="w-5 h-5" />
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    {signatureRequired && step === 3 && (
                        <div className="space-y-4 animate-in slide-in-from-right-8 duration-500">
                            <div className="flex flex-col items-center text-center space-y-3 py-2">
                                <div className="w-16 h-16 rounded-[24px] bg-emerald-500 shadow-[0_10px_20px_rgba(16,185,129,0.3)] flex items-center justify-center text-white mb-2">
                                    <ShieldCheck className="w-8 h-8" />
                                </div>
                                <h3 className="text-[24px] font-black italic uppercase tracking-tight leading-none">
                                    Technician Sign-Off {!signatureRequired && <span className="text-[14px] text-slate-400 font-bold ml-2">(Optional)</span>}
                                </h3>
                                <p className="text-slate-400 font-bold italic text-[13px] max-w-sm">
                                    {signatureRequired 
                                        ? "A digital signature is required before completing this work order." 
                                        : "By clicking complete, you certify that all safety protocols were followed and the equipment is restored to optimal status."}
                                </p>
                            </div>

                            {!signature ? (
                                <button
                                    onClick={() => setIsPadOpen(true)}
                                    className="w-full p-6 rounded-[24px] border-2 border-dashed border-border bg-muted/50 hover:bg-muted hover:border-primary/40 transition-all flex flex-col items-center gap-3 group cursor-pointer"
                                >
                                    <div className="w-12 h-12 rounded-xl bg-card flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform">
                                        <PenTool className="w-6 h-6 text-slate-400 group-hover:text-primary transition-colors" />
                                    </div>
                                    <span className="text-[12px] font-black italic uppercase tracking-[0.1em] text-slate-400 group-hover:text-slate-600 transition-colors">
                                        Capture Official Signature {signatureRequired ? '(Required)' : '(Optional)'}
                                    </span>
                                </button>
                            ) : (
                                <div className="space-y-3 animate-in zoom-in-95 duration-500">
                                    <div className="relative h-[160px] bg-slate-900 rounded-[24px] overflow-hidden border-2 border-emerald-500/20 shadow-xl group">
                                        <img src={signature} alt="Signature" className="w-full h-full object-contain p-4" />
                                        <button 
                                            onClick={() => setSignature(null)}
                                            className="absolute top-3 right-3 p-1.5 bg-black/40 hover:bg-black/60 rounded-full text-white backdrop-blur-md transition-all opacity-0 group-hover:opacity-100"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                        <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/60 to-transparent flex items-center justify-between">
                                            <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest italic">Authenticity Verified</span>
                                            <ShieldCheck className="w-4 h-4 text-emerald-400" />
                                        </div>
                                    </div>
                                    <p className="text-center text-[10px] font-bold text-slate-400 uppercase italic opacity-60">Verified {new Date().toLocaleTimeString()}</p>
                                </div>
                            )}

                            <div className="flex gap-4">
                                <button 
                                    onClick={() => setStep(2)}
                                    className="px-6 py-4 bg-muted/50 hover:bg-muted text-slate-600 rounded-[20px] text-[14px] font-black uppercase tracking-widest italic transition-all"
                                >
                                    Back
                                </button>
                                <button 
                                    onClick={handleFinish}
                                    disabled={signatureRequired ? !signature : false}
                                    className="flex-1 py-4 bg-emerald-500 hover:bg-emerald-600 text-white rounded-[20px] text-[14px] font-black uppercase tracking-widest italic flex items-center justify-center gap-3 transition-all active:scale-95 disabled:opacity-20 shadow-xl shadow-emerald-500/20"
                                >
                                    Finalize Mission
                                    <CircleCheck className="w-5 h-5" />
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
