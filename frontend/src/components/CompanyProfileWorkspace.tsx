import React, { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
    Building2, Globe, Clock, MapPin, 
    Upload, Trash2, Check,
    Loader2, Save, FileText, Phone, Mail
} from 'lucide-react';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import toast from 'react-hot-toast';

interface CompanyProfileData {
    organizationId?: string;
    name?: string;
    legalName?: string;
    displayName?: string;
    logoUrl?: string;
    industry?: string;
    website?: string;
    taxId?: string;
    defaultCurrency?: string;
    timezone?: string;
    dateFormat?: string;
    billingAddress?: string;
    billingAddressLine2?: string;
    billingCity?: string;
    billingState?: string;
    billingZip?: string;
    billingCountry?: string;
    billingPhone?: string;
    billingEmail?: string;
    operatingHours?: string;
}

const INDUSTRIES = [
    'Manufacturing & Industrial',
    'Facilities & Property Management',
    'Healthcare, Hospitals & Biotech',
    'Food & Beverage Processing',
    'Energy, Utilities & Mining',
    'Warehousing, Supply Chain & Logistics',
    'Hospitality, Hotels & Restaurants',
    'Fleet, Transportation & Aviation',
    'Education & Municipalities',
    'Commercial Services'
];

const CURRENCIES = [
    { code: 'USD', symbol: '$', name: 'US Dollar' },
    { code: 'EUR', symbol: '€', name: 'Euro' },
    { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
    { code: 'GBP', symbol: '£', name: 'British Pound' },
    { code: 'CAD', symbol: '$', name: 'Canadian Dollar' },
    { code: 'AUD', symbol: '$', name: 'Australian Dollar' },
    { code: 'JPY', symbol: '¥', name: 'Japanese Yen' },
    { code: 'AED', symbol: 'د.إ', name: 'UAE Dirham' },
];

const TIMEZONES = [
    { value: 'America/New_York', label: '(UTC-05:00) Eastern Time (US & Canada)' },
    { value: 'America/Chicago', label: '(UTC-06:00) Central Time (US & Canada)' },
    { value: 'America/Denver', label: '(UTC-07:00) Mountain Time (US & Canada)' },
    { value: 'America/Los_Angeles', label: '(UTC-08:00) Pacific Time (US & Canada)' },
    { value: 'Europe/London', label: '(UTC+00:00) London, Edinburgh, Dublin' },
    { value: 'Europe/Berlin', label: '(UTC+01:00) Berlin, Paris, Rome, Madrid' },
    { value: 'Asia/Dubai', label: '(UTC+04:00) Dubai, Abu Dhabi, Muscat' },
    { value: 'Asia/Kolkata', label: '(UTC+05:30) Chennai, Kolkata, Mumbai, New Delhi' },
    { value: 'Asia/Singapore', label: '(UTC+08:00) Singapore, Kuala Lumpur' },
    { value: 'Asia/Tokyo', label: '(UTC+09:00) Tokyo, Osaka, Sapporo' },
    { value: 'Australia/Sydney', label: '(UTC+10:00) Sydney, Melbourne, Canberra' },
    { value: 'UTC', label: '(UTC+00:00) Coordinated Universal Time (UTC)' },
];

const DATE_FORMATS = [
    { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY (e.g. 11/02/2026)' },
    { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY (e.g. 02/11/2026)' },
    { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD (e.g. 2026-11-02)' },
];

export const CompanyProfileWorkspace: React.FC = () => {
    const queryClient = useQueryClient();
    const logoInputRef = useRef<HTMLInputElement>(null);
    const [isUploadingLogo, setIsUploadingLogo] = useState(false);

    const [form, setForm] = useState<CompanyProfileData>({
        legalName: '',
        displayName: '',
        logoUrl: '',
        industry: 'Manufacturing & Industrial',
        website: '',
        taxId: '',
        defaultCurrency: 'USD',
        timezone: 'UTC',
        dateFormat: 'MM/DD/YYYY',
        billingAddress: '',
        billingAddressLine2: '',
        billingCity: '',
        billingState: '',
        billingZip: '',
        billingCountry: '',
        billingPhone: '',
        billingEmail: '',
        operatingHours: 'Mon - Fri: 8:00 AM - 5:00 PM',
    });

    const { data: profileData, isLoading } = useQuery<CompanyProfileData>({
        queryKey: ['company-profile'],
        queryFn: async () => {
            const response = await api.get('/settings/company/profile');
            return response.data;
        },
    });

    useEffect(() => {
        if (profileData) {
            setForm({
                legalName: profileData.legalName || profileData.name || '',
                displayName: profileData.displayName || profileData.name || '',
                logoUrl: profileData.logoUrl || '',
                industry: profileData.industry || 'Manufacturing & Industrial',
                website: profileData.website || '',
                taxId: profileData.taxId || '',
                defaultCurrency: profileData.defaultCurrency || 'USD',
                timezone: profileData.timezone || 'UTC',
                dateFormat: profileData.dateFormat || 'MM/DD/YYYY',
                billingAddress: profileData.billingAddress || '',
                billingAddressLine2: profileData.billingAddressLine2 || '',
                billingCity: profileData.billingCity || '',
                billingState: profileData.billingState || '',
                billingZip: profileData.billingZip || '',
                billingCountry: profileData.billingCountry || '',
                billingPhone: profileData.billingPhone || '',
                billingEmail: profileData.billingEmail || '',
                operatingHours: profileData.operatingHours || 'Mon - Fri: 8:00 AM - 5:00 PM',
            });
        }
    }, [profileData]);

    const saveMutation = useMutation({
        mutationFn: async (payload: CompanyProfileData) => {
            const response = await api.patch('/settings/company/profile', payload);
            return response.data;
        },
        onSuccess: (updated) => {
            toast.success('Company profile updated successfully');
            queryClient.invalidateQueries({ queryKey: ['company-profile'] });
            queryClient.invalidateQueries({ queryKey: ['settings'] });

            // Sync localStorage organization name so navbar / POs immediately refresh
            try {
                const orgStr = localStorage.getItem('organization');
                const org = orgStr ? JSON.parse(orgStr) : {};
                org.name = updated.displayName || updated.legalName || updated.name;
                org.defaultCurrency = updated.defaultCurrency;
                localStorage.setItem('organization', JSON.stringify(org));

                const userStr = localStorage.getItem('user');
                if (userStr) {
                    const user = JSON.parse(userStr);
                    if (user.organizations && user.organizations.length > 0) {
                        user.organizations[0].name = org.name;
                        localStorage.setItem('user', JSON.stringify(user));
                    }
                }
            } catch (err) {
                console.error('Error synchronizing local company profile', err);
            }
        },
        onError: (err: any) => {
            toast.error(err.response?.data?.message || 'Failed to update company profile');
        }
    });

    const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsUploadingLogo(true);
        try {
            const uploadData = new FormData();
            uploadData.append('file', file);
            const res = await api.post('/files/upload', uploadData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });

            const uploadedUrl = res.data?.url || res.data?.path;
            if (uploadedUrl) {
                setForm(prev => ({ ...prev, logoUrl: uploadedUrl }));
                toast.success('Logo uploaded! Click Save to apply changes.');
            }
        } catch (err) {
            toast.error('Failed to upload logo image');
        } finally {
            setIsUploadingLogo(false);
            e.target.value = '';
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        saveMutation.mutate(form);
    };

    if (isLoading) {
        return (
            <div className="py-20 flex flex-col items-center justify-center space-y-4">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
                <p className="text-[14px] text-muted-foreground font-medium">Loading company profile...</p>
            </div>
        );
    }

    const companyInitial = (form.displayName || form.legalName || 'J')[0].toUpperCase();

    return (
        <form onSubmit={handleSubmit} className="space-y-10 animate-in fade-in duration-300 pb-16">
            {/* Top Workspace Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border">
                <div>
                    <h2 className="text-[20px] font-semibold text-foreground tracking-tight flex items-center gap-2.5">
                        <Building2 className="w-6 h-6 text-primary" />
                        Company Profile
                    </h2>
                    <p className="text-[13px] text-muted-foreground mt-1 font-medium">
                        Configure your organization branding, default operational currency, time zones, and billing address.
                    </p>
                </div>
                <button
                    type="submit"
                    disabled={saveMutation.isPending}
                    className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-primary text-white rounded-xl text-[13px] font-bold shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all active:scale-95 disabled:opacity-50 shrink-0"
                >
                    {saveMutation.isPending ? (
                        <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Saving...</span>
                        </>
                    ) : (
                        <>
                            <Save className="w-4 h-4" />
                            <span>Save Profile</span>
                        </>
                    )}
                </button>
            </div>

            {/* Section 1: Entity & Branding */}
            <section className="bg-card border border-border rounded-2xl p-8 space-y-6 shadow-xs">
                <div className="border-b border-border/60 pb-3 flex items-center justify-between">
                    <div>
                        <h3 className="text-[15px] font-bold text-foreground">Organization & Branding</h3>
                        <p className="text-[12px] text-muted-foreground mt-0.5">Your primary legal company identity displayed on work orders and reports.</p>
                    </div>
                </div>

                <div className="flex flex-col md:flex-row gap-8 items-start">
                    {/* Logo Box */}
                    <div className="flex flex-col items-center gap-3 shrink-0">
                        <div className="w-28 h-28 rounded-2xl border-2 border-dashed border-border flex items-center justify-center overflow-hidden bg-muted/30 relative group">
                            {form.logoUrl ? (
                                <img src={form.logoUrl} alt="Company Logo" className="w-full h-full object-contain p-2" />
                            ) : (
                                <div className="w-16 h-16 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold text-2xl">
                                    {companyInitial}
                                </div>
                            )}
                            {isUploadingLogo && (
                                <div className="absolute inset-0 bg-background/80 flex items-center justify-center">
                                    <Loader2 className="w-6 h-6 animate-spin text-primary" />
                                </div>
                            )}
                        </div>
                        <input
                            type="file"
                            ref={logoInputRef}
                            className="hidden"
                            accept="image/*"
                            onChange={handleLogoUpload}
                        />
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => logoInputRef.current?.click()}
                                disabled={isUploadingLogo}
                                className="px-3 py-1.5 text-[11px] font-bold border border-border rounded-lg bg-background hover:bg-muted text-foreground transition-colors flex items-center gap-1.5"
                            >
                                <Upload className="w-3.5 h-3.5" />
                                <span>Upload Logo</span>
                            </button>
                            {form.logoUrl && (
                                <button
                                    type="button"
                                    onClick={() => setForm(prev => ({ ...prev, logoUrl: '' }))}
                                    className="p-1.5 text-muted-foreground hover:text-red-500 rounded-lg transition-colors"
                                    title="Remove Logo"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Fields */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 flex-1 w-full">
                        <div className="space-y-1.5">
                            <label className="text-[12px] font-bold text-foreground">Legal Company Name <span className="text-red-500">*</span></label>
                            <input
                                type="text"
                                required
                                value={form.legalName}
                                onChange={(e) => setForm({ ...form, legalName: e.target.value })}
                                placeholder="e.g. Juric Industrial Solutions LLC"
                                className="w-full px-4 py-2.5 bg-muted/30 border border-border rounded-xl text-[14px] text-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-[12px] font-bold text-foreground">Trade / Display Name</label>
                            <input
                                type="text"
                                value={form.displayName}
                                onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                                placeholder="e.g. Juric Maintenance"
                                className="w-full px-4 py-2.5 bg-muted/30 border border-border rounded-xl text-[14px] text-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-[12px] font-bold text-foreground">Industry / Operational Domain</label>
                            <select
                                value={form.industry}
                                onChange={(e) => setForm({ ...form, industry: e.target.value })}
                                className="w-full px-4 py-2.5 bg-muted/30 border border-border rounded-xl text-[14px] text-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all"
                            >
                                {INDUSTRIES.map(ind => (
                                    <option key={ind} value={ind}>{ind}</option>
                                ))}
                            </select>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-[12px] font-bold text-foreground">Corporate Website</label>
                            <div className="relative flex items-center">
                                <Globe className="w-4 h-4 text-muted-foreground absolute left-3.5 pointer-events-none" />
                                <input
                                    type="text"
                                    value={form.website}
                                    onChange={(e) => setForm({ ...form, website: e.target.value })}
                                    placeholder="https://example.com"
                                    className="w-full pl-10 pr-4 py-2.5 bg-muted/30 border border-border rounded-xl text-[14px] text-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all"
                                />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-[12px] font-bold text-foreground">Tax ID / VAT / GSTIN Number</label>
                            <input
                                type="text"
                                value={form.taxId}
                                onChange={(e) => setForm({ ...form, taxId: e.target.value })}
                                placeholder="e.g. US-XX-XXXXXXX or GSTIN"
                                className="w-full px-4 py-2.5 bg-muted/30 border border-border rounded-xl text-[14px] text-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all"
                            />
                        </div>
                    </div>
                </div>
            </section>

            {/* Section 2: Localization, Currency & Timezone */}
            <section className="bg-card border border-border rounded-2xl p-8 space-y-6 shadow-xs">
                <div className="border-b border-border/60 pb-3">
                    <h3 className="text-[15px] font-bold text-foreground flex items-center gap-2">
                        <Clock className="w-4 h-4 text-primary" />
                        Localization & Regional Standards
                    </h3>
                    <p className="text-[12px] text-muted-foreground mt-0.5">Control how costs, financial totals, and timestamps appear across all maintenance work orders.</p>
                </div>

                <div className="space-y-6">
                    {/* Currency Selection */}
                    <div className="space-y-2.5">
                        <label className="text-[12px] font-bold text-foreground">Default Financial Currency</label>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {CURRENCIES.map((cur) => {
                                const isSelected = form.defaultCurrency === cur.code;
                                return (
                                    <button
                                        type="button"
                                        key={cur.code}
                                        onClick={() => setForm({ ...form, defaultCurrency: cur.code })}
                                        className={cn(
                                            "flex items-center gap-3 p-3 rounded-xl border transition-all text-left",
                                            isSelected 
                                                ? "border-primary bg-primary/10 shadow-xs ring-1 ring-primary/40" 
                                                : "border-border hover:border-border/80 bg-muted/20 hover:bg-muted/40"
                                        )}
                                    >
                                        <div className={cn(
                                            "w-8 h-8 rounded-lg flex items-center justify-center font-semibold text-sm",
                                            isSelected ? "bg-primary text-white" : "bg-muted text-foreground"
                                        )}>
                                            {cur.symbol}
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-[13px] font-bold text-foreground leading-tight">{cur.code}</p>
                                            <p className="text-[11px] text-muted-foreground truncate">{cur.name}</p>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
                        {/* Timezone */}
                        <div className="space-y-1.5">
                            <label className="text-[12px] font-bold text-foreground">Operating Timezone</label>
                            <select
                                value={form.timezone}
                                onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                                className="w-full px-4 py-2.5 bg-muted/30 border border-border rounded-xl text-[14px] text-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all"
                            >
                                {TIMEZONES.map(tz => (
                                    <option key={tz.value} value={tz.value}>{tz.label}</option>
                                ))}
                            </select>
                            <p className="text-[11px] text-muted-foreground">Used for scheduling Preventive Maintenance triggers and shift rotations.</p>
                        </div>

                        {/* Date Format */}
                        <div className="space-y-1.5">
                            <label className="text-[12px] font-bold text-foreground">Date Display Format</label>
                            <select
                                value={form.dateFormat}
                                onChange={(e) => setForm({ ...form, dateFormat: e.target.value })}
                                className="w-full px-4 py-2.5 bg-muted/30 border border-border rounded-xl text-[14px] text-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all"
                            >
                                {DATE_FORMATS.map(df => (
                                    <option key={df.value} value={df.value}>{df.label}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>
            </section>

            {/* Section 3: Official Procurement & Billing Address */}
            <section className="bg-card border border-border rounded-2xl p-8 space-y-6 shadow-xs">
                <div className="border-b border-border/60 pb-3 flex items-start justify-between">
                    <div>
                        <h3 className="text-[15px] font-bold text-foreground flex items-center gap-2">
                            <MapPin className="w-4 h-4 text-primary" />
                            Official Procurement & Billing Address
                        </h3>
                        <p className="text-[12px] text-muted-foreground mt-0.5">
                            Automatically populates Purchase Orders when selecting "Use Address from Company Profile".
                        </p>
                    </div>
                    <span className="text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                        PO Linked
                    </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="space-y-1.5 md:col-span-2">
                        <label className="text-[12px] font-bold text-foreground">Street Address Line 1</label>
                        <input
                            type="text"
                            value={form.billingAddress}
                            onChange={(e) => setForm({ ...form, billingAddress: e.target.value })}
                            placeholder="e.g. 100 Industrial Parkway, Suite 400"
                            className="w-full px-4 py-2.5 bg-muted/30 border border-border rounded-xl text-[14px] text-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all"
                        />
                    </div>

                    <div className="space-y-1.5 md:col-span-2">
                        <label className="text-[12px] font-bold text-foreground">Street Address Line 2 (Optional)</label>
                        <input
                            type="text"
                            value={form.billingAddressLine2}
                            onChange={(e) => setForm({ ...form, billingAddressLine2: e.target.value })}
                            placeholder="e.g. Building B, Dock 12"
                            className="w-full px-4 py-2.5 bg-muted/30 border border-border rounded-xl text-[14px] text-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-[12px] font-bold text-foreground">City</label>
                        <input
                            type="text"
                            value={form.billingCity}
                            onChange={(e) => setForm({ ...form, billingCity: e.target.value })}
                            placeholder="e.g. Chicago"
                            className="w-full px-4 py-2.5 bg-muted/30 border border-border rounded-xl text-[14px] text-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-[12px] font-bold text-foreground">State / Province</label>
                        <input
                            type="text"
                            value={form.billingState}
                            onChange={(e) => setForm({ ...form, billingState: e.target.value })}
                            placeholder="e.g. IL"
                            className="w-full px-4 py-2.5 bg-muted/30 border border-border rounded-xl text-[14px] text-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-[12px] font-bold text-foreground">Postal / ZIP Code</label>
                        <input
                            type="text"
                            value={form.billingZip}
                            onChange={(e) => setForm({ ...form, billingZip: e.target.value })}
                            placeholder="e.g. 60601"
                            className="w-full px-4 py-2.5 bg-muted/30 border border-border rounded-xl text-[14px] text-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-[12px] font-bold text-foreground">Country</label>
                        <input
                            type="text"
                            value={form.billingCountry}
                            onChange={(e) => setForm({ ...form, billingCountry: e.target.value })}
                            placeholder="e.g. United States"
                            className="w-full px-4 py-2.5 bg-muted/30 border border-border rounded-xl text-[14px] text-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-[12px] font-bold text-foreground">Procurement / Billing Phone</label>
                        <div className="relative flex items-center">
                            <Phone className="w-4 h-4 text-muted-foreground absolute left-3.5 pointer-events-none" />
                            <input
                                type="text"
                                value={form.billingPhone}
                                onChange={(e) => setForm({ ...form, billingPhone: e.target.value })}
                                placeholder="+1 (555) 019-2834"
                                className="w-full pl-10 pr-4 py-2.5 bg-muted/30 border border-border rounded-xl text-[14px] text-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all"
                            />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-[12px] font-bold text-foreground">Accounts Payable Email</label>
                        <div className="relative flex items-center">
                            <Mail className="w-4 h-4 text-muted-foreground absolute left-3.5 pointer-events-none" />
                            <input
                                type="email"
                                value={form.billingEmail}
                                onChange={(e) => setForm({ ...form, billingEmail: e.target.value })}
                                placeholder="ap@company.com"
                                className="w-full pl-10 pr-4 py-2.5 bg-muted/30 border border-border rounded-xl text-[14px] text-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all"
                            />
                        </div>
                    </div>
                </div>
            </section>

            {/* Section 4: Operations & Working Hours */}
            <section className="bg-card border border-border rounded-2xl p-8 space-y-6 shadow-xs">
                <div className="border-b border-border/60 pb-3">
                    <h3 className="text-[15px] font-bold text-foreground flex items-center gap-2">
                        <FileText className="w-4 h-4 text-primary" />
                        Operating Schedule & Facility Hours
                    </h3>
                    <p className="text-[12px] text-muted-foreground mt-0.5">Defines standard operating hours for technician scheduling and SLA response calculations.</p>
                </div>

                <div className="space-y-1.5">
                    <label className="text-[12px] font-bold text-foreground">Weekly Operating Hours</label>
                    <input
                        type="text"
                        value={form.operatingHours}
                        onChange={(e) => setForm({ ...form, operatingHours: e.target.value })}
                        placeholder="e.g. Mon - Fri: 8:00 AM - 5:00 PM (or 24/7 Operations)"
                        className="w-full px-4 py-2.5 bg-muted/30 border border-border rounded-xl text-[14px] text-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all"
                    />
                </div>
            </section>
        </form>
    );
};
