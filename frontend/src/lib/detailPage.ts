/** Shared helpers and class names for record detail pages (see components/DetailPage). */

export const upper = (v: unknown) => String(v || '').trim().toUpperCase().replace(/\s+/g, '_');

/** "IN_PROGRESS" or "In Progress" -> "In progress". */
export const humanize = (v: unknown) => {
    const s = String(v || '').replace(/_/g, ' ').toLowerCase();
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
};

/** Job card statuses that still need doing (the server's list, plus the mapped "Deferred"). */
export const OPEN_JOB_STATUSES = ['OPEN', 'IN_PROGRESS', 'ON_HOLD', 'DEFERRED', 'PENDING_APPROVAL'];
export const isOpenJob = (status: unknown) => OPEN_JOB_STATUSES.includes(upper(status));

export const TONES = {
    good: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
    bad: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
    warn: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
    info: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
    plain: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

export const statusTone = (status: unknown) => {
    const s = upper(status);
    if (['OPERATIONAL', 'COMPLETE', 'COMPLETED', 'CLOSED'].includes(s)) return TONES.good;
    if (['DOWN', 'EMERGENCY_STOP'].includes(s)) return TONES.bad;
    if (['MAINTENANCE', 'IN_PROGRESS', 'ON_HOLD', 'DEFERRED', 'PENDING_APPROVAL'].includes(s)) return TONES.warn;
    if (s === 'OPEN') return TONES.info;
    return TONES.plain;
};

export const th = 'px-5 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground whitespace-nowrap';
export const td = 'px-5 py-2.5 text-[13px]';
export const outlineButton = 'px-4 py-1.5 bg-card border border-border rounded-md text-[13px] font-medium text-foreground hover:bg-muted/50';
export const primaryButton = 'px-4 py-1.5 bg-primary text-white rounded-md text-[13px] font-medium hover:bg-primary/95';
