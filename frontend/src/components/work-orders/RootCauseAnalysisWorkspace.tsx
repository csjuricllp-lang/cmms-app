import React, { useState, useEffect } from 'react';
import { 
    AlertTriangle, 
    CheckCircle2, 
    ShieldCheck, 
    Save, 
    Sparkles, 
    HelpCircle, 
    ArrowDown, 
    History,
    RefreshCw,
    Check,
    FileText
} from 'lucide-react';
import { useFailureCodes } from '../../hooks/useFailureCodes';
import { api } from '../../lib/api';
import toast from 'react-hot-toast';
import { useQueryClient } from '@tanstack/react-query';

interface RootCauseAnalysisWorkspaceProps {
    order: any;
    onUpdate?: () => void;
    canEdit?: boolean;
}

export const RootCauseAnalysisWorkspace: React.FC<RootCauseAnalysisWorkspaceProps> = ({
    order,
    onUpdate,
    canEdit = true
}) => {
    const queryClient = useQueryClient();
    const { failureCodes } = useFailureCodes();

    const existingRca = order?.customFields?.rootCauseAnalysis || {};

    const [problemStatement, setProblemStatement] = useState(
        existingRca.problemStatement || order?.description || ''
    );
    const [why1, setWhy1] = useState(existingRca.why1 || '');
    const [why2, setWhy2] = useState(existingRca.why2 || '');
    const [why3, setWhy3] = useState(existingRca.why3 || '');
    const [why4, setWhy4] = useState(existingRca.why4 || '');
    const [why5, setWhy5] = useState(existingRca.why5 || '');
    const [rootCauseSummary, setRootCauseSummary] = useState(existingRca.rootCauseSummary || '');
    const [correctiveAction, setCorrectiveAction] = useState(
        existingRca.correctiveAction || order?.resolutionNotes || ''
    );
    const [preventiveAction, setPreventiveAction] = useState(existingRca.preventiveAction || '');
    const [selectedCodeId, setSelectedCodeId] = useState(
        order?.rootCauseCode || existingRca.failureCode || ''
    );
    const [preventiveOwner, setPreventiveOwner] = useState(existingRca.preventiveOwner || '');
    const [preventiveTargetDate, setPreventiveTargetDate] = useState(existingRca.preventiveTargetDate || '');
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        const rca = order?.customFields?.rootCauseAnalysis || {};
        setProblemStatement(rca.problemStatement || order?.description || '');
        setWhy1(rca.why1 || '');
        setWhy2(rca.why2 || '');
        setWhy3(rca.why3 || '');
        setWhy4(rca.why4 || '');
        setWhy5(rca.why5 || '');
        setRootCauseSummary(rca.rootCauseSummary || '');
        setCorrectiveAction(rca.correctiveAction || order?.resolutionNotes || '');
        setPreventiveAction(rca.preventiveAction || '');
        setSelectedCodeId(order?.rootCauseCode || rca.failureCode || '');
        setPreventiveOwner(rca.preventiveOwner || '');
        setPreventiveTargetDate(rca.preventiveTargetDate || '');
    }, [order]);

    const handleSave = async () => {
        if (!canEdit) return;
        setIsSaving(true);
        try {
            const updatedRca = {
                problemStatement: problemStatement.trim(),
                why1: why1.trim(),
                why2: why2.trim(),
                why3: why3.trim(),
                why4: why4.trim(),
                why5: why5.trim(),
                rootCauseSummary: rootCauseSummary.trim() || why5.trim() || why4.trim(),
                correctiveAction: correctiveAction.trim(),
                preventiveAction: preventiveAction.trim(),
                preventiveOwner: preventiveOwner.trim(),
                preventiveTargetDate: preventiveTargetDate,
                failureCode: selectedCodeId,
                updatedAt: new Date().toISOString(),
            };

            const existingCustom = (order?.customFields as Record<string, any>) || {};
            const payload: any = {
                customFields: {
                    ...existingCustom,
                    rootCauseAnalysis: updatedRca,
                },
            };

            if (selectedCodeId) {
                payload.rootCauseCode = selectedCodeId;
            }

            await api.patch(`/work-orders/${order.id}`, payload);
            toast.success('Root Cause Analysis saved successfully');
            queryClient.invalidateQueries({ queryKey: ['workOrders'] });
            queryClient.invalidateQueries({ queryKey: ['workOrder', order.id] });
            if (onUpdate) onUpdate();
        } catch (error: any) {
            toast.error(error.response?.data?.message || 'Failed to save Root Cause Analysis');
        } finally {
            setIsSaving(false);
        }
    };

    const whySteps = [
        { num: 1, label: 'Why 1: Direct Symptom', placeholder: 'Why did the machine or equipment stop operating?', value: why1, setter: setWhy1 },
        { num: 2, label: 'Why 2: Physical Cause', placeholder: 'Why did that specific component / part fail?', value: why2, setter: setWhy2 },
        { num: 3, label: 'Why 3: Operating Condition', placeholder: 'Why was that abnormal stress, wear, or condition present?', value: why3, setter: setWhy3 },
        { num: 4, label: 'Why 4: Maintenance / Inspection Cause', placeholder: 'Why was this not detected during standard inspections or PM?', value: why4, setter: setWhy4 },
        { num: 5, label: 'Why 5: Latent Root Cause (Systemic)', placeholder: 'What standard, training, procedure, or design allowed this?', value: why5, setter: setWhy5 },
    ];

    const isComplete = Boolean(problemStatement && (why1 || why5) && correctiveAction && preventiveAction);

    return (
        <div className="space-y-8 animate-in fade-in duration-300">
            {/* Header / Intro Banner */}
            <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border border-amber-500/20 rounded-2xl p-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-start gap-4">
                        <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center shrink-0 text-amber-700 dark:text-amber-400">
                            <AlertTriangle className="w-6 h-6" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="text-[18px] font-black tracking-tight text-slate-900 dark:text-slate-100">
                                    Root Cause Analysis (Why-Why Analysis)
                                </h3>
                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                                    TPM & ISO 9001
                                </span>
                                {isComplete && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                                        <Check className="w-3 h-3" /> RCA Complete
                                    </span>
                                )}
                            </div>
                            <p className="text-[12px] text-slate-500 dark:text-slate-400 font-medium mt-1">
                                Problem → Why-Why analysis → Corrective action → Preventive action. Builds the plant's repeat-failure knowledge base.
                            </p>
                        </div>
                    </div>

                    {canEdit && (
                        <button
                            type="button"
                            onClick={handleSave}
                            disabled={isSaving}
                            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-primary hover:bg-primary/95 text-primary-foreground font-black text-xs uppercase tracking-wider rounded-xl shadow-md transition-all active:scale-95 disabled:opacity-50 shrink-0"
                        >
                            <Save className="w-4 h-4" />
                            {isSaving ? 'Saving...' : 'Save RCA'}
                        </button>
                    )}
                </div>
            </div>

            {/* Section 1: Problem Definition */}
            <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-border/60 pb-3">
                    <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-lg bg-primary/10 text-primary flex items-center justify-center text-xs font-black">
                            1
                        </span>
                        <h4 className="text-[14px] font-black uppercase tracking-wider text-foreground">
                            Problem Statement (Phenomenon)
                        </h4>
                    </div>
                    {order?.asset?.name && (
                        <span className="text-[11px] font-bold text-muted-foreground">
                            Asset: <strong className="text-foreground">{order.asset.name}</strong>
                            {order.location?.name ? ` • ${order.location.name}` : ''}
                        </span>
                    )}
                </div>

                <div className="space-y-2">
                    <label className="text-[11px] font-black text-muted-foreground uppercase tracking-wider">
                        Describe the observed failure symptom / breakdown condition:
                    </label>
                    <textarea
                        rows={3}
                        value={problemStatement}
                        onChange={(e) => setProblemStatement(e.target.value)}
                        disabled={!canEdit}
                        placeholder="E.g., Hydraulic clamping cylinder pressure dropped below 60 bar causing automatic press shutdown..."
                        className="w-full text-sm bg-background border border-input rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all disabled:opacity-60"
                    />
                </div>

                {/* Standard Failure Code Selector */}
                <div className="pt-2">
                    <label className="text-[11px] font-black text-muted-foreground uppercase tracking-wider block mb-1.5">
                        Standard Failure / Root Cause Classification:
                    </label>
                    <select
                        value={selectedCodeId}
                        onChange={(e) => setSelectedCodeId(e.target.value)}
                        disabled={!canEdit}
                        className="w-full md:w-80 h-10 bg-background border border-input rounded-xl px-3 text-xs font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:opacity-60"
                    >
                        <option value="">-- Select Root Cause Classification --</option>
                        {(failureCodes.data || []).map((code) => (
                            <option key={code.id} value={code.code || code.id}>
                                [{code.code}] {code.name}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {/* Section 2: Why-Why Analysis Chain (5 Whys) */}
            <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-border/60 pb-3">
                    <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-lg bg-primary/10 text-primary flex items-center justify-center text-xs font-black">
                            2
                        </span>
                        <h4 className="text-[14px] font-black uppercase tracking-wider text-foreground">
                            Why-Why Analysis (5-Why Drill-down)
                        </h4>
                    </div>
                    <span className="text-[11px] font-medium text-muted-foreground italic">
                        Drill down step-by-step from direct symptom to root cause
                    </span>
                </div>

                <div className="space-y-4 pt-2">
                    {whySteps.map((step, idx) => (
                        <div key={step.num} className="relative">
                            <div className="flex items-start gap-3">
                                <div className="flex flex-col items-center">
                                    <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-xs font-black text-slate-700 dark:text-slate-300 shrink-0">
                                        W{step.num}
                                    </div>
                                    {idx < whySteps.length - 1 && (
                                        <div className="w-0.5 h-6 bg-slate-200 dark:bg-slate-700 my-1" />
                                    )}
                                </div>
                                <div className="flex-1 space-y-1">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[11px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                                            {step.label}
                                        </span>
                                    </div>
                                    <input
                                        type="text"
                                        value={step.value}
                                        onChange={(e) => step.setter(e.target.value)}
                                        disabled={!canEdit}
                                        placeholder={step.placeholder}
                                        className="w-full text-xs font-medium bg-background border border-input rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all disabled:opacity-60"
                                    />
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

                <div className="pt-2 border-t border-border/60">
                    <label className="text-[11px] font-black text-muted-foreground uppercase tracking-wider block mb-1">
                        Final Root Cause Conclusion:
                    </label>
                    <input
                        type="text"
                        value={rootCauseSummary}
                        onChange={(e) => setRootCauseSummary(e.target.value)}
                        disabled={!canEdit}
                        placeholder="Concise root cause summary (e.g., Seal degradation due to contaminated hydraulic oil and lack of filtration check)"
                        className="w-full text-xs font-bold bg-background border border-input rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all disabled:opacity-60"
                    />
                </div>
            </div>

            {/* Section 3: Action Plan (CAPA) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Corrective Action */}
                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-3">
                    <div className="flex items-center gap-2 border-b border-border/60 pb-3">
                        <span className="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-xs font-black">
                            3
                        </span>
                        <div>
                            <h4 className="text-[13px] font-black uppercase tracking-wider text-foreground">
                                Corrective Action (Immediate)
                            </h4>
                            <p className="text-[10px] text-muted-foreground font-medium">
                                Action taken to fix symptom & restore operation
                            </p>
                        </div>
                    </div>
                    <textarea
                        rows={4}
                        value={correctiveAction}
                        onChange={(e) => setCorrectiveAction(e.target.value)}
                        disabled={!canEdit}
                        placeholder="E.g., Replaced blown piston seal with new Viton seal from stores; bled air and tested clamping pressure to 120 bar."
                        className="w-full text-xs font-medium bg-background border border-input rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all disabled:opacity-60"
                    />
                </div>

                {/* Preventive Action */}
                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-3">
                    <div className="flex items-center gap-2 border-b border-border/60 pb-3">
                        <span className="w-6 h-6 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center text-xs font-black">
                            4
                        </span>
                        <div>
                            <h4 className="text-[13px] font-black uppercase tracking-wider text-foreground">
                                Preventive Action (CAPA / Long-Term)
                            </h4>
                            <p className="text-[10px] text-muted-foreground font-medium">
                                Systemic action to eliminate root cause permanently
                            </p>
                        </div>
                    </div>
                    <textarea
                        rows={4}
                        value={preventiveAction}
                        onChange={(e) => setPreventiveAction(e.target.value)}
                        disabled={!canEdit}
                        placeholder="E.g., Added oil contamination particulate test to monthly PM schedule; updated SOP for pre-shift filter differential pressure checks."
                        className="w-full text-xs font-medium bg-background border border-input rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all disabled:opacity-60"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                            <label className="text-[10px] font-black text-muted-foreground uppercase tracking-wider block mb-1">
                                Assigned Owner:
                            </label>
                            <input
                                type="text"
                                value={preventiveOwner}
                                onChange={(e) => setPreventiveOwner(e.target.value)}
                                disabled={!canEdit}
                                placeholder="E.g., Maintenance Eng."
                                className="w-full text-xs bg-background border border-input rounded-xl px-3 py-2 disabled:opacity-60"
                            />
                        </div>
                        <div>
                            <label className="text-[10px] font-black text-muted-foreground uppercase tracking-wider block mb-1">
                                Target Date:
                            </label>
                            <input
                                type="date"
                                value={preventiveTargetDate}
                                onChange={(e) => setPreventiveTargetDate(e.target.value)}
                                disabled={!canEdit}
                                className="w-full text-xs bg-background border border-input rounded-xl px-3 py-2 disabled:opacity-60"
                            />
                        </div>
                    </div>
                </div>
            </div>

            {/* Bottom Save Action */}
            {canEdit && (
                <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={isSaving}
                        className="inline-flex items-center gap-2 px-6 py-3 bg-primary hover:bg-primary/95 text-primary-foreground font-black text-xs uppercase tracking-wider rounded-xl shadow-lg transition-all active:scale-95 disabled:opacity-50"
                    >
                        <Save className="w-4 h-4" />
                        {isSaving ? 'Saving...' : 'Save Root Cause Analysis'}
                    </button>
                </div>
            )}
        </div>
    );
};

