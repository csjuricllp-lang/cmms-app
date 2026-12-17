import { useState } from 'react';
import { X, Loader2 } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import toast from 'react-hot-toast';
import { cn } from '../lib/utils';
import { outlineButton, primaryButton } from '../lib/detailPage';
import { PROVIDER_TYPES } from '../lib/vendors';
import { useCurrency } from '../lib/currency';

interface VendorModalProps {
    onClose: () => void;
    vendor?: any;
    onSaved?: (vendor: any) => void;
}

const inputClass = 'w-full h-9 px-3 bg-card border border-border rounded-md text-[13px] text-foreground focus:outline-none focus:ring-1 focus:ring-primary placeholder:text-muted-foreground/60';
const labelClass = 'text-[12px] font-medium text-muted-foreground';

const listToText = (v: unknown) => (Array.isArray(v) ? v.join(', ') : '');
const textToList = (v: string) => v.split(',').map(s => s.trim()).filter(Boolean);
const numOrNull = (v: string) => (v.trim() === '' ? null : Number(v));

export const VendorModal = ({ onClose, vendor, onSaved }: VendorModalProps) => {
    const queryClient = useQueryClient();
    const { symbol } = useCurrency();
    const isEdit = Boolean(vendor?.id);
    const [form, setForm] = useState({
        name: vendor?.name || '',
        type: vendor?.type || '',
        contactName: vendor?.contactName || '',
        email: vendor?.email || '',
        phone: vendor?.phone || '',
        website: vendor?.website || '',
        address: vendor?.address || '',
        description: vendor?.description || '',
        specialties: listToText(vendor?.specialties),
        services: listToText(vendor?.services),
        hourlyRate: vendor?.hourlyRate != null ? String(vendor.hourlyRate) : '',
        slaResponseHours: vendor?.slaResponseHours != null ? String(vendor.slaResponseHours) : '',
        slaResolutionHours: vendor?.slaResolutionHours != null ? String(vendor.slaResolutionHours) : '',
        serviceRadius: vendor?.serviceRadius != null ? String(vendor.serviceRadius) : '',
        verificationStatus: vendor?.verificationStatus || 'Unverified',
    });
    const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
        setForm(prev => ({ ...prev, [key]: e.target.value }));

    const emailInvalid = form.email.trim() !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());
    const numberFields = ['hourlyRate', 'slaResponseHours', 'slaResolutionHours', 'serviceRadius'] as const;
    const badNumber = numberFields.find(k => form[k].trim() !== '' && (isNaN(Number(form[k])) || Number(form[k]) < 0));

    const saveMutation = useMutation({
        mutationFn: async () => {
            // Blank text is sent as '' so the server clears the field.
            const payload: Record<string, unknown> = {
                name: form.name.trim(),
                type: form.type,
                contactName: form.contactName.trim(),
                email: form.email.trim(),
                phone: form.phone.trim(),
                website: form.website.trim(),
                address: form.address.trim(),
                description: form.description.trim(),
                specialties: textToList(form.specialties),
                services: textToList(form.services),
                hourlyRate: numOrNull(form.hourlyRate),
                slaResponseHours: form.slaResponseHours.trim() === '' ? null : Math.round(Number(form.slaResponseHours)),
                slaResolutionHours: form.slaResolutionHours.trim() === '' ? null : Math.round(Number(form.slaResolutionHours)),
                verificationStatus: form.verificationStatus,
            };
            if (form.serviceRadius.trim() !== '') payload.serviceRadius = Math.round(Number(form.serviceRadius));
            if (!isEdit) {
                // Nothing to clear on a new record.
                for (const key of Object.keys(payload)) if (payload[key] === '' || payload[key] === null) delete payload[key];
            }
            const res = isEdit ? await api.patch(`/vendors/${vendor.id}`, payload) : await api.post('/vendors', payload);
            return res.data;
        },
        onSuccess: (saved) => {
            toast.success(isEdit ? 'Provider updated' : 'Provider added');
            queryClient.invalidateQueries({ queryKey: ['vendors'] });
            if (isEdit) queryClient.invalidateQueries({ queryKey: ['vendor', vendor.id] });
            onSaved?.(saved);
            onClose();
        },
        onError: (error: any) => {
            const msg = error?.response?.data?.message || error.message || 'Failed to save provider';
            toast.error(Array.isArray(msg) ? msg[0] : msg);
        },
    });

    const canSave = form.name.trim() !== '' && !emailInvalid && !badNumber && !saveMutation.isPending;

    return (
        <div className="fixed inset-0 z-[1000] bg-black/40 flex items-center justify-center p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <form
                onSubmit={(e) => { e.preventDefault(); if (canSave) saveMutation.mutate(); }}
                className="bg-card rounded-xl border border-border shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col"
            >
                <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3">
                    <h2 className="text-[16px] font-semibold text-foreground">{isEdit ? 'Edit provider' : 'Add provider'}</h2>
                    <button type="button" onClick={onClose} className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted" title="Close">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
                    <section className="space-y-3">
                        <h3 className="text-[13px] font-semibold text-foreground">Company</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="sm:col-span-2 space-y-1">
                                <label className={labelClass}>Name <span className="text-rose-600">*</span></label>
                                <input autoFocus value={form.name} onChange={set('name')} className={inputClass} placeholder="Company name" maxLength={200} />
                            </div>
                            <div className="space-y-1">
                                <label className={labelClass}>Type</label>
                                <select value={form.type} onChange={set('type')} className={inputClass}>
                                    <option value="">Not set</option>
                                    {PROVIDER_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                                    {form.type && !PROVIDER_TYPES.includes(form.type) && <option value={form.type}>{form.type}</option>}
                                </select>
                            </div>
                            <div className="space-y-1">
                                <label className={labelClass}>Verification</label>
                                <select value={form.verificationStatus} onChange={set('verificationStatus')} className={inputClass}>
                                    <option value="Unverified">Unverified</option>
                                    <option value="Verified">Verified</option>
                                </select>
                            </div>
                            <div className="sm:col-span-2 space-y-1">
                                <label className={labelClass}>About</label>
                                <textarea value={form.description} onChange={set('description')} rows={2} className={cn(inputClass, 'h-auto py-2 resize-none')} placeholder="What they do for you" />
                            </div>
                        </div>
                    </section>

                    <section className="space-y-3">
                        <h3 className="text-[13px] font-semibold text-foreground">Contact</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <label className={labelClass}>Contact person</label>
                                <input value={form.contactName} onChange={set('contactName')} className={inputClass} />
                            </div>
                            <div className="space-y-1">
                                <label className={labelClass}>Phone</label>
                                <input value={form.phone} onChange={set('phone')} className={inputClass} type="tel" />
                            </div>
                            <div className="space-y-1">
                                <label className={labelClass}>Email</label>
                                <input value={form.email} onChange={set('email')} className={cn(inputClass, emailInvalid && 'border-rose-400')} type="email" />
                                {emailInvalid && <p className="text-[12px] text-rose-600">Enter a valid email address.</p>}
                            </div>
                            <div className="space-y-1">
                                <label className={labelClass}>Website</label>
                                <input value={form.website} onChange={set('website')} className={inputClass} placeholder="https://" />
                            </div>
                            <div className="sm:col-span-2 space-y-1">
                                <label className={labelClass}>Address</label>
                                <input value={form.address} onChange={set('address')} className={inputClass} />
                            </div>
                        </div>
                    </section>

                    <section className="space-y-3">
                        <h3 className="text-[13px] font-semibold text-foreground">Work and terms</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <label className={labelClass}>Trades</label>
                                <input value={form.specialties} onChange={set('specialties')} className={inputClass} placeholder="e.g. HVAC, Electrical" />
                                <p className="text-[11px] text-muted-foreground">Separate with commas</p>
                            </div>
                            <div className="space-y-1">
                                <label className={labelClass}>Services</label>
                                <input value={form.services} onChange={set('services')} className={inputClass} placeholder="e.g. AC repair, Rewiring" />
                                <p className="text-[11px] text-muted-foreground">Separate with commas</p>
                            </div>
                            <div className="space-y-1">
                                <label className={labelClass}>Hourly rate ({symbol})</label>
                                <input value={form.hourlyRate} onChange={set('hourlyRate')} className={inputClass} inputMode="decimal" />
                            </div>
                            <div className="space-y-1">
                                <label className={labelClass}>Service radius (miles)</label>
                                <input value={form.serviceRadius} onChange={set('serviceRadius')} className={inputClass} inputMode="numeric" />
                            </div>
                            <div className="space-y-1">
                                <label className={labelClass}>Responds within (hours)</label>
                                <input value={form.slaResponseHours} onChange={set('slaResponseHours')} className={inputClass} inputMode="numeric" />
                            </div>
                            <div className="space-y-1">
                                <label className={labelClass}>Fixes within (hours)</label>
                                <input value={form.slaResolutionHours} onChange={set('slaResolutionHours')} className={inputClass} inputMode="numeric" />
                            </div>
                        </div>
                        {badNumber && <p className="text-[12px] text-rose-600">Rates, hours and radius must be numbers of 0 or more.</p>}
                    </section>
                </div>

                <div className="px-5 py-3 border-t border-border flex items-center justify-end gap-2">
                    <button type="button" onClick={onClose} className={outlineButton}>Cancel</button>
                    <button type="submit" disabled={!canSave} className={cn(primaryButton, 'flex items-center gap-1.5 disabled:opacity-50')}>
                        {saveMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        {isEdit ? 'Save changes' : 'Add provider'}
                    </button>
                </div>
            </form>
        </div>
    );
};
