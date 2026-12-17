/**
 * Helpers shared by the provider (vendor) list and detail pages.
 */

export type ComplianceKind = 'licenses' | 'insurances' | 'certifications';

export interface ComplianceDoc {
    id: string;
    // licence
    type?: string;
    number?: string;
    // insurance
    carrier?: string;
    amount?: string;
    // certification
    name?: string;
    authority?: string;
    expiry?: string;
}

export const COMPLIANCE_KINDS: { key: ComplianceKind; label: string; singular: string }[] = [
    { key: 'licenses', label: 'Licences', singular: 'licence' },
    { key: 'insurances', label: 'Insurance', singular: 'insurance policy' },
    { key: 'certifications', label: 'Certifications', singular: 'certification' },
];

/** A document counts as "expiring" this many days before its expiry date. */
export const EXPIRING_SOON_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export const docsOf = (vendor: any, kind: ComplianceKind): ComplianceDoc[] =>
    Array.isArray(vendor?.[kind]) ? vendor[kind] : [];

export const allDocs = (vendor: any): ComplianceDoc[] =>
    COMPLIANCE_KINDS.flatMap(k => docsOf(vendor, k.key));

export type ExpiryState = 'expired' | 'expiring' | 'valid' | 'no-date';

export const expiryState = (expiry: string | undefined, now: number): ExpiryState => {
    if (!expiry) return 'no-date';
    const t = new Date(expiry).getTime();
    if (isNaN(t)) return 'no-date';
    // Expiry dates are whole days: valid through the end of that day.
    if (t + DAY_MS <= now) return 'expired';
    if (t - now <= EXPIRING_SOON_DAYS * DAY_MS) return 'expiring';
    return 'valid';
};

export const complianceSummary = (vendor: any, now: number) => {
    const docs = allDocs(vendor);
    let expired = 0;
    let expiring = 0;
    for (const d of docs) {
        const st = expiryState(d.expiry, now);
        if (st === 'expired') expired++;
        else if (st === 'expiring') expiring++;
    }
    return { total: docs.length, expired, expiring };
};

export const docTitle = (kind: ComplianceKind, d: ComplianceDoc) =>
    kind === 'licenses' ? d.type || 'Licence' : kind === 'insurances' ? d.carrier || 'Insurance' : d.name || 'Certification';

export const docSubtitle = (kind: ComplianceKind, d: ComplianceDoc) =>
    kind === 'licenses'
        ? (d.number ? `No. ${d.number}` : '')
        : kind === 'insurances'
            ? (d.amount ? `Cover ${d.amount}` : '')
            : (d.authority ? `Issued by ${d.authority}` : '');

export const PROVIDER_TYPES = ['Vendor', 'Contractor', 'Supplier'];

export const initials = (name: string) => {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    return (parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2)).toUpperCase();
};

export const newDocId = () =>
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
