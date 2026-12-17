import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    ShieldAlert, Lock, Tag, Zap, CheckCircle2,
    ArrowRight, ArrowLeft, X
} from 'lucide-react';

export interface LOTOChecklistStep {
    id: string;
    title: string;
    description?: string;
}

export interface LOTOCompletedStep {
    id: string;
    title: string;
    checked: boolean;
}

interface LOTOWizardProps {
    isOpen: boolean;
    onClose: () => void;
    onComplete: (data: {
        lockVerified: boolean;
        tagVerified: boolean;
        energyVerified: boolean;
        safetyNote?: string;
        completedSteps?: LOTOCompletedStep[];
    }) => void;
    workOrderTitle: string;
    lockoutProcedure?: string;
    checklistSteps?: LOTOChecklistStep[];
    initialData?: {
        lockVerified?: boolean;
        tagVerified?: boolean;
        energyVerified?: boolean;
        safetyNote?: string;
        completedSteps?: LOTOCompletedStep[];
    };
    isAlreadyVerified?: boolean;
}

const DEFAULT_LOTO_STEPS: LOTOChecklistStep[] = [
    {
        id: 'default-lock',
        title: 'Physical Lock-Out',
        description: 'Have all energy isolating devices (breakers, valves, switches) been placed in the OFF/SAFE position and locked?'
    },
    {
        id: 'default-tag',
        title: 'Safety Tagging',
        description: 'Have standardized DANGER / DO NOT OPERATE tags been attached to all lock-out points with technician ID?'
    },
    {
        id: 'default-energy',
        title: 'Zero Energy Verification',
        description: 'Have all residual energies (pneumatic, hydraulic, thermal) been bled and verified zero?'
    }
];

const STEP_STYLES = [
    { icon: Lock, color: 'text-red-500', bg: 'bg-red-50' },
    { icon: Tag, color: 'text-amber-500', bg: 'bg-amber-50' },
    { icon: Zap, color: 'text-rose-600', bg: 'bg-rose-50' },
];

export const LOTOWizard: React.FC<LOTOWizardProps> = ({
    isOpen,
    onClose,
    onComplete,
    workOrderTitle,
    lockoutProcedure,
    checklistSteps,
    initialData,
    isAlreadyVerified
}) => {
    const steps = useMemo(() => {
        if (Array.isArray(checklistSteps) && checklistSteps.length > 0) {
            return checklistSteps;
        }
        return DEFAULT_LOTO_STEPS;
    }, [checklistSteps]);

    const [step, setStep] = useState(1);
    const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});
    const [safetyNote, setSafetyNote] = useState('');

    useEffect(() => {
        if (isOpen) {
            setStep(1);
            const nextMap: Record<string, boolean> = {};
            const allInitiallyDone = Boolean(
                isAlreadyVerified ||
                (initialData?.lockVerified && initialData?.tagVerified && initialData?.energyVerified)
            );
            steps.forEach((s) => {
                const matchedPrev = initialData?.completedSteps?.find(c => c.id === s.id);
                nextMap[s.id] = matchedPrev ? Boolean(matchedPrev.checked) : allInitiallyDone;
            });
            setCheckedMap(nextMap);
            setSafetyNote(initialData?.safetyNote || '');
        }
    }, [isOpen, isAlreadyVerified, initialData, steps]);

    if (!isOpen) return null;

    const safeStepIndex = Math.min(Math.max(step - 1, 0), steps.length - 1);
    const currentStep = steps[safeStepIndex];
    const style = STEP_STYLES[safeStepIndex % STEP_STYLES.length];
    const StepIcon = style.icon;
    const isCurrentChecked = Boolean(checkedMap[currentStep.id]);
    const allStepsChecked = steps.length > 0 && steps.every(s => Boolean(checkedMap[s.id]));

    const handleNext = () => {
        if (step < steps.length) {
            setStep(step + 1);
        } else if (allStepsChecked) {
            onComplete({
                lockVerified: true,
                tagVerified: true,
                energyVerified: true,
                safetyNote: safetyNote.trim() || undefined,
                completedSteps: steps.map(s => ({
                    id: s.id,
                    title: s.title,
                    checked: Boolean(checkedMap[s.id]),
                })),
            });
        }
    };

    const toggleVerification = () => {
        setCheckedMap(prev => ({
            ...prev,
            [currentStep.id]: !prev[currentStep.id]
        }));
    };

    return (
        <div className="fixed inset-0 z-[350] flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-xl" onClick={onClose} />

            <div className="relative w-full max-w-xl bg-card rounded-[48px] shadow-[0_32px_120px_rgba(0,0,0,0.5)] overflow-hidden">
                {/* Progress Bar */}
                <div className="flex h-2">
                    {steps.map((s, idx) => (
                        <div
                            key={s.id}
                            className={`flex-1 transition-all duration-500 ${
                                checkedMap[s.id]
                                    ? 'bg-emerald-500'
                                    : idx + 1 <= step
                                    ? 'bg-red-600'
                                    : 'bg-muted'
                            }`}
                        />
                    ))}
                </div>

                <div className="px-10 py-10">
                    <header className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-4 min-w-0">
                            <div className="w-12 h-12 rounded-2xl bg-red-600 flex items-center justify-center shadow-lg shadow-red-200 shrink-0">
                                <ShieldAlert className="w-7 h-7 text-white" />
                            </div>
                            <div className="min-w-0">
                                <h2 className="text-[22px] font-black italic text-foreground tracking-tight leading-none uppercase">
                                    LOTO SAFETY AUDIT ({step}/{steps.length})
                                </h2>
                                <p className="text-[12px] text-slate-400 font-bold uppercase tracking-widest mt-1 italic truncate">
                                    MANDATORY PROTOCOL: {workOrderTitle}
                                </p>
                            </div>
                        </div>
                        <button onClick={onClose} className="p-2 hover:bg-muted/50 rounded-full text-slate-300 shrink-0">
                            <X className="w-6 h-6" />
                        </button>
                    </header>

                    {lockoutProcedure && (
                        <div className="mb-6 p-3.5 rounded-2xl bg-amber-50 border border-amber-200/80 text-[12px] text-amber-900 font-medium">
                            <span className="font-bold uppercase tracking-wider text-amber-700 mr-1.5">Isolation Note:</span>
                            {lockoutProcedure}
                        </div>
                    )}

                    <AnimatePresence mode="wait">
                        <motion.div
                            key={currentStep.id}
                            initial={{ opacity: 0, x: 20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -20 }}
                            className="space-y-8"
                        >
                            <div className="flex items-start gap-6">
                                <div className={`w-16 h-16 rounded-[24px] ${style.bg} flex items-center justify-center shrink-0`}>
                                    <StepIcon className={`w-8 h-8 ${style.color}`} />
                                </div>
                                <div className="space-y-2">
                                    <h3 className="text-[24px] font-black italic text-foreground tracking-tighter uppercase leading-tight">
                                        {currentStep.title}
                                    </h3>
                                    {currentStep.description && (
                                        <p className="text-[15px] text-muted-foreground font-medium leading-relaxed">
                                            {currentStep.description}
                                        </p>
                                    )}
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={toggleVerification}
                                className={`w-full p-8 rounded-[32px] border-4 transition-all flex flex-col items-center gap-4 group cursor-pointer ${
                                    isCurrentChecked
                                        ? 'bg-emerald-50 border-emerald-500/30'
                                        : 'bg-muted/30 border-border hover:border-border'
                                }`}
                            >
                                <div
                                    className={`w-12 h-12 rounded-full flex items-center justify-center transition-all ${
                                        isCurrentChecked
                                            ? 'bg-emerald-500 text-white scale-110 shadow-lg shadow-emerald-200'
                                            : 'bg-card text-slate-200 group-hover:text-slate-300 border border-border'
                                    }`}
                                >
                                    <CheckCircle2 className="w-7 h-7" />
                                </div>
                                <span
                                    className={`text-[13px] font-black uppercase tracking-[0.2em] italic ${
                                        isCurrentChecked ? 'text-emerald-700' : 'text-slate-400'
                                    }`}
                                >
                                    {isCurrentChecked ? 'STEP VERIFIED & TICKED DONE' : 'CLICK TO TICK STEP AS DONE'}
                                </span>
                            </button>

                            {step === steps.length && (
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">
                                        Lock # / Safety Confirmation Note
                                    </label>
                                    <input
                                        type="text"
                                        value={safetyNote}
                                        onChange={(e) => setSafetyNote(e.target.value)}
                                        placeholder="e.g. Power disconnected & tagged – Lock #12 applied"
                                        className="w-full px-4 py-3 bg-muted/40 border border-border rounded-2xl text-[13px] font-medium text-foreground placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-400"
                                    />
                                </div>
                            )}
                        </motion.div>
                    </AnimatePresence>

                    <footer className="mt-10 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2">
                            {step > 1 && (
                                <button
                                    type="button"
                                    onClick={() => setStep(step - 1)}
                                    className="px-4 py-3 rounded-2xl bg-muted text-slate-600 text-[12px] font-black uppercase tracking-wider hover:bg-muted/80 flex items-center gap-1.5 cursor-pointer"
                                >
                                    <ArrowLeft className="w-4 h-4" />
                                    Back
                                </button>
                            )}
                            <div className="flex items-center gap-1.5 ml-1">
                                {steps.map((s, idx) => (
                                    <button
                                        key={s.id}
                                        type="button"
                                        onClick={() => setStep(idx + 1)}
                                        title={s.title}
                                        className={`h-2 rounded-full transition-all cursor-pointer ${
                                            checkedMap[s.id]
                                                ? 'w-5 bg-emerald-500'
                                                : idx + 1 === step
                                                ? 'w-6 bg-red-600'
                                                : 'w-2 bg-slate-200'
                                        }`}
                                    />
                                ))}
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={handleNext}
                            disabled={step === steps.length ? !allStepsChecked : !isCurrentChecked}
                            className={`px-8 py-4 rounded-2xl text-[13px] font-black uppercase tracking-widest italic flex items-center gap-3 transition-all ${
                                (step === steps.length ? allStepsChecked : isCurrentChecked)
                                    ? 'bg-red-600 text-white shadow-xl shadow-red-200 hover:bg-red-700 cursor-pointer'
                                    : 'bg-muted text-slate-300 cursor-not-allowed'
                            }`}
                        >
                            <span>{step === steps.length ? 'Complete Audit' : 'Next Step'}</span>
                            <ArrowRight className="w-4 h-4" />
                        </button>
                    </footer>
                </div>
            </div>
        </div>
    );
};
