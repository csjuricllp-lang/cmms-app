import React, { useState, useRef, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { ShieldAlert, Send, Camera, CircleCheck, AlertCircle, Paperclip, X, FileText, Loader2, Box, MapPin } from 'lucide-react';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { ConditionSelect } from '../components/ConditionBadge';

export const PublicRequestPortal: React.FC = () => {
    const { orgId, slug } = useParams();
    const [portalData, setPortalData] = useState<any>(null);
    const [resolvedOrgId, setResolvedOrgId] = useState<string>(orgId || '');
    const [portalLoading, setPortalLoading] = useState(false);
    const [portalNotFound, setPortalNotFound] = useState(false);

    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [condition, setCondition] = useState('');
    const [assetId, setAssetId] = useState('');
    const [departmentLocationId, setDepartmentLocationId] = useState('');
    const [departments, setDepartments] = useState<Array<{ id: string; name: string; code: string; parentId?: string | null }>>([]);
    const [questionResponses, setQuestionResponses] = useState<Record<string, any>>({});
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const [documentFile, setDocumentFile] = useState<File | null>(null);
    const [submitted, setSubmitted] = useState(false);
    const [submittedRequestNumber, setSubmittedRequestNumber] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const imageInputRef = useRef<HTMLInputElement>(null);
    const documentInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (slug) {
            setPortalLoading(true);
            setPortalNotFound(false);
            api.get(`/requests/portal-config/${slug}`)
                .then((res) => {
                    if (res.data) {
                        setPortalData(res.data);
                        if (res.data.organizationId) {
                            setResolvedOrgId(res.data.organizationId);
                        }
                        if (res.data.assetId) {
                            setAssetId(res.data.assetId);
                        }
                    }
                })
                .catch((err) => {
                    console.warn('Could not load portal configuration for slug:', slug, err);
                    setPortalNotFound(true);
                })
                .finally(() => {
                    setPortalLoading(false);
                });
        }
    }, [slug]);

    useEffect(() => {
        const targetOrg = resolvedOrgId || orgId;
        if (!targetOrg) return;
        api.get(`/departments/public/${targetOrg}`)
            .then((res) => {
                if (Array.isArray(res.data)) {
                    setDepartments(res.data);
                }
            })
            .catch(() => {
                setDepartments([]);
            });
    }, [resolvedOrgId, orgId]);

    const missingRequiredQuestions = (portalData?.formTasks || []).filter((task: any) => {
        if (!task.isRequired) return false;
        const val = questionResponses[task.id];
        if (task.type === 'checklist' || task.type === 'task') return !val;
        return val === undefined || val === null || String(val).trim() === '';
    });

    const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            setImageFile(file);
            setImagePreview(URL.createObjectURL(file));
        }
    };

    const handleDocumentChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            setDocumentFile(file);
        }
    };

    const removeImage = () => {
        setImageFile(null);
        if (imagePreview) {
            URL.revokeObjectURL(imagePreview);
            setImagePreview(null);
        }
        if (imageInputRef.current) imageInputRef.current.value = '';
    };

    const removeDocument = () => {
        setDocumentFile(null);
        if (documentInputRef.current) documentInputRef.current.value = '';
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        const targetOrgId = resolvedOrgId || orgId;
        if (!targetOrgId) {
            setError('Missing organization context. Please ensure you accessed this portal with a valid link.');
            setLoading(false);
            return;
        }

        if (!condition) {
            setError('Condition is mandatory when raising a request.');
            setLoading(false);
            return;
        }

        if (missingRequiredQuestions.length > 0) {
            setError(`Please answer all ${missingRequiredQuestions.length} required intake question(s).`);
            setLoading(false);
            return;
        }

        // Format description with answered custom questions
        let finalDescription = description.trim();
        if (portalData?.formTasks && portalData.formTasks.length > 0) {
            const answeredTasks = portalData.formTasks.filter((t: any) => {
                const val = questionResponses[t.id];
                return val !== undefined && val !== null && String(val).trim() !== '';
            });
            if (answeredTasks.length > 0) {
                finalDescription += '\n\n--- Intake Questions & Responses ---\n';
                answeredTasks.forEach((t: any) => {
                    const ans = questionResponses[t.id];
                    finalDescription += `• ${t.label}: ${typeof ans === 'boolean' ? (ans ? 'Yes' : 'No') : ans}\n`;
                });
            }
        }

        const finalAssetId = portalData?.assetId || assetId || undefined;
        const finalLocationId = portalData?.locationId || undefined;

        try {
            let response;
            if (imageFile || documentFile) {
                const formData = new FormData();
                formData.append('title', title);
                formData.append('description', finalDescription);
                if (finalAssetId) formData.append('assetId', finalAssetId);
                if (finalLocationId) formData.append('locationId', finalLocationId);
                if (departmentLocationId) formData.append('departmentLocationId', departmentLocationId);
                if (condition) formData.append('condition', condition);
                formData.append('organizationId', targetOrgId);
                if (imageFile) formData.append('image', imageFile);
                if (documentFile) formData.append('document', documentFile);

                response = await api.post('/public-portal/requests', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' }
                });
            } else {
                response = await api.post('/public-portal/requests', {
                    title,
                    description: finalDescription,
                    condition: condition || undefined,
                    assetId: finalAssetId,
                    locationId: finalLocationId,
                    departmentLocationId: departmentLocationId || undefined,
                    organizationId: targetOrgId
                });
            }

            setSubmittedRequestNumber(response?.data?.requestNumber || null);
            setSubmitted(true);
        } catch (err: any) {
            setError(err.response?.data?.message || err.message || 'Submission failed.');
        } finally {
            setLoading(false);
        }
    };

    if (submitted) {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center p-6 bg-[radial-gradient(circle_at_top,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-black">
                <div className="max-w-md w-full bg-white/5 backdrop-blur-2xl border border-white/10 rounded-[48px] p-12 text-center animate-in zoom-in-95 duration-500">
                    <div className="w-24 h-24 rounded-[40px] bg-emerald-500 shadow-[0_20px_50px_rgba(16,185,129,0.4)] flex items-center justify-center text-white mx-auto mb-10 scale-110">
                        <CircleCheck className="w-12 h-12" />
                    </div>
                    <h2 className="text-3xl font-black italic uppercase tracking-tight text-white mb-4">Report Received!</h2>
                    {submittedRequestNumber && (
                        <div className="inline-block px-4 py-1.5 mb-4 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-sm font-black uppercase tracking-wider">
                            {submittedRequestNumber}
                        </div>
                    )}
                    <p className="text-slate-400 font-bold italic mb-10">Our maintenance team has been notified. We will stabilize the asset shortly.</p>
                    <button 
                        onClick={() => { 
                            setSubmitted(false);
                            setSubmittedRequestNumber(null);
                            setTitle(''); 
                            setDescription(''); 
                            setCondition('');
                            setAssetId('');
                            setDepartmentLocationId('');
                            removeImage();
                            removeDocument();
                        }}
                        className="w-full py-6 bg-card text-slate-950 rounded-3xl text-[15px] font-black uppercase tracking-widest italic hover:scale-105 transition-all shadow-xl shadow-white/10"
                    >
                        Submit Another Report
                    </button>
                </div>
            </div>
        );
    }

    if (portalLoading) {
        return (
            <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 bg-[radial-gradient(circle_at_top,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-black text-white space-y-4">
                <Loader2 className="w-10 h-10 text-primary animate-spin" />
                <p className="text-sm font-bold text-slate-400">Loading Maintenance Portal...</p>
            </div>
        );
    }

    if (portalNotFound) {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center p-6 bg-[radial-gradient(circle_at_top,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-black">
                <div className="max-w-md w-full bg-white/5 backdrop-blur-2xl border border-white/10 rounded-[48px] p-12 text-center">
                    <div className="w-20 h-20 rounded-[32px] bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto mb-6 border border-rose-500/30">
                        <AlertCircle className="w-10 h-10" />
                    </div>
                    <h2 className="text-2xl font-black italic uppercase tracking-tight text-white mb-2">Portal Not Found</h2>
                    <p className="text-slate-400 font-medium text-sm mb-6">The requested maintenance portal link is either invalid, inactive, or has been updated.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-background flex items-center justify-center p-4 bg-[radial-gradient(circle_at_top,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-black">
            <div className="max-w-xl w-full">
                {/* Branding / Header */}
                <div className="text-center mb-10 space-y-4">
                    <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/20 border border-primary/40 text-[10px] font-black text-primary uppercase tracking-[0.2em] italic mb-2">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        {portalData?.name || 'Maintenance Support Portal'}
                    </div>
                    <h1 className="text-[42px] font-black italic uppercase tracking-tighter text-white leading-none">
                        Report <span className="text-primary italic">{portalData?.type === 'asset' ? 'Breakdown' : 'Issue'}</span>
                    </h1>
                    <p className="text-muted-foreground font-bold italic uppercase text-[12px] tracking-[0.1em] opacity-60">
                        {portalData?.type === 'asset' 
                            ? 'Equipment breakdown reporting for floor operators & technicians.' 
                            : 'Help us keep the operation running at peak performance.'}
                    </p>
                </div>

                {/* Form Card */}
                <form onSubmit={handleSubmit} className="bg-white/5 backdrop-blur-2xl border border-white/10 rounded-[48px] p-10 space-y-8 shadow-2xl overflow-hidden relative group">
                    {/* Decorative Elements */}
                    <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 blur-3xl -mr-16 -mt-16 pointer-events-none" />
                    
                    {error && (
                        <div className="p-5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-[13px] font-bold flex items-center gap-3 italic animate-in slide-in-from-top-4">
                            <AlertCircle className="w-5 h-5 flex-shrink-0" />
                            {error}
                        </div>
                    )}

                    <div className="space-y-6">
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-muted-foreground uppercase tracking-widest italic ml-4">What's the problem? (Subject)</label>
                            <input
                                required
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder="e.g. Broken conveyer belt, Leak in pipe B"
                                className="w-full h-16 px-8 bg-white/5 border border-white/5 rounded-3xl text-white font-bold placeholder:text-white/20 focus:outline-none focus:ring-4 focus:ring-primary/20 focus:border-primary/40 focus:bg-white/10 transition-all"
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-muted-foreground uppercase tracking-widest italic ml-4">Description & Location</label>
                            <textarea
                                required
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Provide as much detail as possible to help our technicians..."
                                className="w-full min-h-[140px] p-8 bg-white/5 border border-white/5 rounded-[32px] text-white font-bold placeholder:text-white/20 focus:outline-none focus:ring-4 focus:ring-primary/20 focus:border-primary/40 focus:bg-white/10 transition-all custom-scrollbar overflow-hidden"
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-muted-foreground uppercase tracking-widest italic ml-4">
                                Condition <span className="text-red-500">*</span>
                            </label>
                            <ConditionSelect
                                variant="dark"
                                value={condition}
                                onChange={setCondition}
                                placeholder="Select Condition (Required)"
                            />
                        </div>

                        {/* Department (Location) Selector */}
                        {departments.length > 0 && (
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-muted-foreground uppercase tracking-widest italic ml-4">Department (Optional)</label>
                                <select
                                    value={departmentLocationId}
                                    onChange={(e) => setDepartmentLocationId(e.target.value)}
                                    className="w-full h-16 px-8 bg-white/5 border border-white/5 rounded-3xl text-white font-bold focus:outline-none focus:ring-4 focus:ring-primary/20 focus:border-primary/40 focus:bg-white/10 transition-all"
                                >
                                    <option value="" className="bg-slate-900 text-white">General / Unspecified (GENR)</option>
                                    {departments.map((dept) => (
                                        <option key={dept.id} value={dept.id} className="bg-slate-900 text-white">
                                            {dept.name} ({dept.code})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {/* Scoped Asset / Machine Banner */}
                        {portalData?.type === 'asset' && portalData?.assetName ? (
                            <div className="p-4 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-primary/20 text-primary flex items-center justify-center">
                                        <Box className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-black uppercase tracking-wider text-primary">Target Equipment / Machine</p>
                                        <p className="text-sm font-bold text-white">{portalData.assetName}</p>
                                    </div>
                                </div>
                                <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                                    Pre-linked
                                </span>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-muted-foreground uppercase tracking-widest italic ml-4">Asset Identification (Optional)</label>
                                <input
                                    value={assetId}
                                    onChange={(e) => setAssetId(e.target.value)}
                                    placeholder="Asset Serial or Name (if known)"
                                    className="w-full h-16 px-8 bg-white/5 border border-white/5 rounded-3xl text-white font-bold placeholder:text-white/20 focus:outline-none focus:ring-4 focus:ring-primary/20 focus:border-primary/40 focus:bg-white/10 transition-all"
                                />
                            </div>
                        )}

                        {/* Scoped Location Banner */}
                        {portalData?.type === 'location' && portalData?.locationName && (
                            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                                        <MapPin className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-black uppercase tracking-wider text-emerald-400">Target Facility / Location</p>
                                        <p className="text-sm font-bold text-white">{portalData.locationName}</p>
                                    </div>
                                </div>
                                <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                                    Pre-linked
                                </span>
                            </div>
                        )}

                        {/* Dynamic Custom Questions */}
                        {portalData?.formTasks && portalData.formTasks.length > 0 && (
                            <div className="space-y-4 pt-2">
                                <div className="flex items-center justify-between">
                                    <label className="text-[10px] font-black text-muted-foreground uppercase tracking-widest italic ml-4">
                                        Intake Questions & Diagnostics
                                    </label>
                                    <span className="text-[10px] font-bold text-slate-400">
                                        {portalData.formTasks.filter((t: any) => t.isRequired).length} Required
                                    </span>
                                </div>
                                <div className="space-y-3">
                                    {portalData.formTasks.map((task: any, index: number) => {
                                        const value = questionResponses[task.id];
                                        return (
                                            <div key={task.id || index} className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                                                        {task.label}
                                                        {task.isRequired && <span className="text-rose-400 font-black">*</span>}
                                                    </span>
                                                    <span className={cn(
                                                        "text-[10px] font-bold px-2 py-0.5 rounded-full",
                                                        task.isRequired ? "bg-rose-500/20 text-rose-300" : "bg-white/10 text-slate-400"
                                                    )}>
                                                        {task.isRequired ? 'Mandatory' : 'Optional'}
                                                    </span>
                                                </div>

                                                {task.type === 'checklist' || task.type === 'task' ? (
                                                    <label className="flex items-center gap-3 pt-1 cursor-pointer">
                                                        <input 
                                                            type="checkbox"
                                                            checked={Boolean(value)}
                                                            onChange={(e) => setQuestionResponses(prev => ({ ...prev, [task.id]: e.target.checked }))}
                                                            className="w-5 h-5 rounded border-white/20 bg-black/40 text-primary focus:ring-primary"
                                                        />
                                                        <span className="text-xs text-slate-300 font-medium">Yes / Completed</span>
                                                    </label>
                                                ) : task.type === 'number' ? (
                                                    <input 
                                                        type="number"
                                                        value={value ?? ''}
                                                        onChange={(e) => setQuestionResponses(prev => ({ ...prev, [task.id]: e.target.value }))}
                                                        placeholder="Enter numeric reading..."
                                                        className="w-full h-12 px-4 bg-black/40 border border-white/10 rounded-xl text-white text-xs font-medium focus:ring-2 focus:ring-primary/40 outline-none"
                                                    />
                                                ) : (
                                                    <input 
                                                        type="text"
                                                        value={value ?? ''}
                                                        onChange={(e) => setQuestionResponses(prev => ({ ...prev, [task.id]: e.target.value }))}
                                                        placeholder="Enter answer..."
                                                        className="w-full h-12 px-4 bg-black/40 border border-white/10 rounded-xl text-white text-xs font-medium focus:ring-2 focus:ring-primary/40 outline-none"
                                                    />
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* File Preview Cards */}
                        {(imagePreview || documentFile) && (
                            <div className="space-y-3 pt-2">
                                {imagePreview && (
                                    <div className="relative p-3 bg-white/5 border border-white/10 rounded-2xl flex items-center justify-between gap-3">
                                        <div className="flex items-center gap-3 overflow-hidden">
                                            <img 
                                                src={imagePreview} 
                                                alt="Upload Preview" 
                                                className="w-14 h-14 rounded-xl object-cover border border-white/10 flex-shrink-0" 
                                            />
                                            <div className="min-w-0">
                                                <p className="text-xs font-bold text-white truncate">{imageFile?.name || 'Attached Photo'}</p>
                                                <p className="text-[10px] text-slate-400 font-semibold">{((imageFile?.size || 0) / 1024).toFixed(1)} KB · Photo attached</p>
                                            </div>
                                        </div>
                                        <button 
                                            type="button" 
                                            onClick={removeImage}
                                            className="w-8 h-8 rounded-full bg-white/10 hover:bg-rose-500/20 hover:text-rose-400 text-slate-400 flex items-center justify-center transition-colors flex-shrink-0"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                )}

                                {documentFile && (
                                    <div className="relative p-3 bg-white/5 border border-white/10 rounded-2xl flex items-center justify-between gap-3">
                                        <div className="flex items-center gap-3 overflow-hidden">
                                            <div className="w-12 h-12 rounded-xl bg-primary/20 text-primary flex items-center justify-center flex-shrink-0 border border-primary/30">
                                                <FileText className="w-6 h-6" />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-xs font-bold text-white truncate">{documentFile.name}</p>
                                                <p className="text-[10px] text-slate-400 font-semibold">{((documentFile.size || 0) / 1024).toFixed(1)} KB · Document attached</p>
                                            </div>
                                        </div>
                                        <button 
                                            type="button" 
                                            onClick={removeDocument}
                                            className="w-8 h-8 rounded-full bg-white/10 hover:bg-rose-500/20 hover:text-rose-400 text-slate-400 flex items-center justify-center transition-colors flex-shrink-0"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Hidden File Inputs */}
                    <input 
                        type="file" 
                        ref={imageInputRef} 
                        onChange={handleImageChange} 
                        accept="image/*" 
                        className="hidden" 
                    />
                    <input 
                        type="file" 
                        ref={documentInputRef} 
                        onChange={handleDocumentChange} 
                        accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt" 
                        className="hidden" 
                    />

                    {/* Validation Notice */}
                    {missingRequiredQuestions.length > 0 && (
                        <p className="text-xs font-bold text-amber-400/90 text-center animate-pulse">
                            * Please answer all {missingRequiredQuestions.length} required intake question(s) before transmitting
                        </p>
                    )}
                    {!condition && (
                        <p className="text-xs font-bold text-amber-400/90 text-center animate-pulse">
                            * Please select a Condition before transmitting
                        </p>
                    )}

                    <div className="flex gap-4 pt-2">
                        <button
                            type="button"
                            title="Attach Photo"
                            onClick={() => imageInputRef.current?.click()}
                            className="w-20 h-20 bg-slate-900 rounded-3xl border border-white/5 flex items-center justify-center text-muted-foreground hover:text-white hover:bg-slate-800 transition-all group/btn shadow-xl shadow-black/20"
                        >
                            <Camera className="w-7 h-7 group-hover/btn:scale-110 transition-transform" />
                        </button>

                        <button
                            type="button"
                            title="Attach Document"
                            onClick={() => documentInputRef.current?.click()}
                            className="w-20 h-20 bg-slate-900 rounded-3xl border border-white/5 flex items-center justify-center text-muted-foreground hover:text-white hover:bg-slate-800 transition-all group/btn shadow-xl shadow-black/20"
                        >
                            <Paperclip className="w-7 h-7 group-hover/btn:scale-110 transition-transform" />
                        </button>

                        <button
                            type="submit"
                            disabled={loading || !condition || missingRequiredQuestions.length > 0}
                            className="flex-1 h-20 bg-primary hover:bg-primary-hover text-white rounded-3xl text-[16px] font-black uppercase tracking-widest italic flex items-center justify-center gap-4 transition-all shadow-[0_15px_40px_var(--primary-glow)] disabled:opacity-50 disabled:grayscale active:scale-95"
                        >
                            {loading ? (
                                <div className="w-6 h-6 border-4 border-white/30 border-t-white rounded-full animate-spin" />
                            ) : (
                                <>
                                    Transmit Report
                                    <Send className="w-6 h-6" />
                                </>
                            )}
                        </button>
                    </div>
                </form>

                <p className="mt-10 text-center text-foreground/90 text-[10px] font-black uppercase tracking-widest opacity-40">
                    Proprietary Maintenance Network &copy; 2026 Juric CMMS SaaS
                </p>
            </div>
        </div>
    );
};
