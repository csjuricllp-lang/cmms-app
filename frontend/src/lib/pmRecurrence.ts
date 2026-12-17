import { addDays, addMonths, addWeeks, addYears, getDaysInMonth } from 'date-fns';

/**
 * PM recurrence rules for the PM tabs (Overview, Calendar, Rolling Schedule,
 * Master List). They match the server's generator in
 * backend/src/preventive-maintenance/pm-recurrence.ts, so what a tab shows
 * is when work orders are actually raised.
 */

export type PmUnit = 'DAYS' | 'WEEKS' | 'MONTHS' | 'YEARS';
export type PmFrequencyCode = 'D' | 'W' | 'M' | 'Q' | 'H' | 'Y';

export interface PmRule {
    unit: PmUnit;
    value: number;
}

const UNITS: PmUnit[] = ['DAYS', 'WEEKS', 'MONTHS', 'YEARS'];

/** Calendar part of a schedule; null for meter-only PMs. */
export function pmCalendarRule(s: any): PmRule | null {
    const type = String(s?.frequencyType || '').toUpperCase();
    const value = Math.max(1, Math.floor(Number(s?.frequencyValue) || 1));
    if ((UNITS as string[]).includes(type)) return { unit: type as PmUnit, value };
    if (type === 'HYBRID') {
        const unit = String(s?.hybridTimeUnit || 'MONTHS').toUpperCase();
        return { unit: (UNITS as string[]).includes(unit) ? (unit as PmUnit) : 'MONTHS', value };
    }
    return null;
}

/** D / W / M / Q / H / Y bucket of a schedule (null for meter-only). */
export function pmFrequencyCode(s: any): PmFrequencyCode | null {
    const rule = pmCalendarRule(s);
    if (!rule) return null;
    if (rule.unit === 'DAYS') return 'D';
    if (rule.unit === 'WEEKS') return 'W';
    if (rule.unit === 'YEARS') return 'Y';
    if (rule.value === 12) return 'Y';
    if (rule.value === 6) return 'H';
    if (rule.value === 3) return 'Q';
    return 'M';
}

export const PM_FREQUENCY_LABEL: Record<PmFrequencyCode, 'Daily' | 'Weekly' | 'Monthly' | 'Quarterly' | 'Half-yearly' | 'Yearly'> = {
    D: 'Daily',
    W: 'Weekly',
    M: 'Monthly',
    Q: 'Quarterly',
    H: 'Half-yearly',
    Y: 'Yearly',
};

/** Human text such as "Every 2 weeks" or "Quarterly". */
export function pmFrequencyText(s: any): string {
    const type = String(s?.frequencyType || '').toUpperCase();
    if (type === 'METER') return 'Meter-based';
    const rule = pmCalendarRule(s);
    if (!rule) return '—';
    const code = pmFrequencyCode(s)!;
    const single = rule.value === 1 || (rule.unit === 'MONTHS' && [3, 6, 12].includes(rule.value));
    const base = single
        ? PM_FREQUENCY_LABEL[code]
        : `Every ${rule.value} ${rule.unit.toLowerCase()}`;
    return type === 'HYBRID' ? `${base} or meter` : base;
}

function step(d: Date, rule: PmRule, anchorDay: number | null | undefined, dir: 1 | -1): Date {
    const n = rule.value * dir;
    let next: Date;
    switch (rule.unit) {
        case 'DAYS': next = addDays(d, n); break;
        case 'WEEKS': next = addWeeks(d, n); break;
        case 'MONTHS': next = addMonths(d, n); break;
        case 'YEARS': next = addYears(d, n); break;
    }
    if ((rule.unit === 'MONTHS' || rule.unit === 'YEARS') && anchorDay && d.getDate() === getDaysInMonth(d) && anchorDay > d.getDate()) {
        next.setDate(Math.min(anchorDay, getDaysInMonth(next)));
    }
    return next;
}

/** The occurrence after `d` (same rule the server uses). */
export function nextPmOccurrence(d: Date, rule: PmRule, anchorDay?: number | null): Date {
    return step(d, rule, anchorDay, 1);
}

/**
 * Upcoming occurrences of a schedule that fall in [start, end]: from its next
 * due date onwards, stopping at its end date. (Earlier ones already have work orders.)
 * `firstDue` replaces the next due date, e.g. after a drag on the calendar.
 */
export function pmUpcomingBetween(s: any, start: Date, end: Date, firstDue?: Date | null, limit = 400): Date[] {
    const scheduled = s?.nextDueDate ? new Date(s.nextDueDate) : null;
    const first = firstDue || scheduled;
    if (!first || isNaN(first.getTime())) return [];
    const rule = pmCalendarRule(s);
    const endDate = s?.endDate ? new Date(s.endDate) : null;
    const ended = (d: Date) => Boolean(endDate && !isNaN(endDate.getTime()) && d > endDate);
    const out: Date[] = [];
    if (first >= start && first <= end && !ended(first)) out.push(first);
    if (!rule || !scheduled || isNaN(scheduled.getTime())) return out;

    // Later occurrences keep the schedule's own rhythm, even if the first was dragged.
    let d = nextPmOccurrence(scheduled, rule, s?.anchorDay);
    for (let i = 0; i < 5000 && d <= first; i++) d = nextPmOccurrence(d, rule, s?.anchorDay);
    for (let i = 0; i < 5000 && out.length < limit && d <= end && !ended(d); i++) {
        if (d >= start) out.push(d);
        d = nextPmOccurrence(d, rule, s?.anchorDay);
    }
    return out;
}

/**
 * How many times the PM's cadence falls in [start, end] (whole period, past part
 * included): used for planned hours per day/week/month/quarter/year.
 */
export function pmCadenceCountBetween(s: any, start: Date, end: Date): number {
    const anchor = s?.nextDueDate ? new Date(s.nextDueDate) : null;
    const rule = pmCalendarRule(s);
    if (!anchor || isNaN(anchor.getTime())) return 0;
    if (!rule) return anchor >= start && anchor <= end ? 1 : 0;
    let d = anchor;
    for (let i = 0; i < 5000 && d >= start; i++) d = step(d, rule, s?.anchorDay, -1);
    const endDate = s?.endDate ? new Date(s.endDate) : null;
    let count = 0;
    for (let i = 0; i < 5000 && d <= end; i++) {
        if (endDate && !isNaN(endDate.getTime()) && d > endDate) break;
        if (d >= start) count++;
        d = step(d, rule, s?.anchorDay, 1);
    }
    return count;
}
