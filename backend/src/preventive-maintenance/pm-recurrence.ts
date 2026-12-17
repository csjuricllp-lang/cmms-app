import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  getDaysInMonth,
} from 'date-fns';
import { fromZonedTime, toZonedTime } from 'date-fns-tz';

/**
 * One place for every PM date rule, so the minute-by-minute generator, "create now",
 * "mark missed" and "resume" all move a schedule forward the same way.
 *
 * Dates are stored in UTC. All calendar math (adding a month, keeping 9:00 AM,
 * "last day of the month") happens on the asset location's wall clock.
 */

export const DEFAULT_PM_TIMEZONE = 'Asia/Kolkata';
/** Time used when a PM has no "due time" set (same default as the PM form). */
export const DEFAULT_PM_TIME = '08:00 AM';

export type CalendarUnit = 'DAYS' | 'WEEKS' | 'MONTHS' | 'YEARS';
export const CALENDAR_UNITS: CalendarUnit[] = ['DAYS', 'WEEKS', 'MONTHS', 'YEARS'];

export interface CalendarRule {
  unit: CalendarUnit;
  value: number;
}

export interface RecurrenceSchedule {
  frequencyType?: string | null;
  frequencyValue?: number | null;
  hybridTimeUnit?: string | null;
  dueDateTime?: string | null;
  anchorDay?: number | null;
  asset?: { location?: { timezone?: string | null } | null } | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function scheduleTimezone(schedule: RecurrenceSchedule): string {
  return schedule.asset?.location?.timezone || DEFAULT_PM_TIMEZONE;
}

/** The calendar part of a schedule, or null when it only runs on a meter. */
export function calendarRule(schedule: RecurrenceSchedule): CalendarRule | null {
  const type = String(schedule.frequencyType || '').toUpperCase();
  const value = Math.max(1, Math.floor(Number(schedule.frequencyValue) || 1));
  if ((CALENDAR_UNITS as string[]).includes(type)) {
    return { unit: type as CalendarUnit, value };
  }
  if (type === 'HYBRID') {
    const unit = String(schedule.hybridTimeUnit || 'MONTHS').toUpperCase();
    return {
      unit: (CALENDAR_UNITS as string[]).includes(unit) ? (unit as CalendarUnit) : 'MONTHS',
      value,
    };
  }
  return null;
}

/** Shortest possible length of one cycle, in days (a month counts as 28). */
export function minPeriodDays(rule: CalendarRule): number {
  switch (rule.unit) {
    case 'DAYS':
      return rule.value;
    case 'WEEKS':
      return rule.value * 7;
    case 'MONTHS':
      return rule.value * 28;
    case 'YEARS':
      return rule.value * 365;
  }
}

/**
 * Advance notice can never reach the occurrence after the next one, otherwise a
 * daily PM with "7 days ahead" would try to create a week of work orders at once.
 */
export function effectiveAdvanceDays(
  advanceNoticeDays: number | null | undefined,
  rule: CalendarRule | null,
): number {
  const requested = Math.max(0, Math.floor(Number(advanceNoticeDays) || 0));
  if (!rule) return requested;
  return Math.min(requested, Math.max(0, minPeriodDays(rule) - 1));
}

export function parseTimeOfDay(timeStr?: string | null): { hours: number; minutes: number } | null {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const match = timeStr.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!match) return null;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const ampm = match[3] ? match[3].toUpperCase() : null;
  if (ampm === 'PM' && hours < 12) hours += 12;
  if (ampm === 'AM' && hours === 12) hours = 0;
  if (hours > 23 || minutes > 59) return null;
  return { hours, minutes };
}

/** The calendar day (in the location's timezone) of a stored date. */
export function localDateKey(date: Date | string, timezone: string): string {
  const z = toZonedTime(new Date(date), timezone);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${z.getFullYear()}-${pad(z.getMonth() + 1)}-${pad(z.getDate())}`;
}

/**
 * Reads the date the user picked. The PM form sends a plain calendar day
 * ("2026-12-10" or "2026-12-10T00:00:00.000Z"): that is taken as that day
 * in the location, not as midnight UTC. Any other instant is read in the location.
 */
export function pickedDateKey(input: string | Date, timezone: string): string | null {
  if (typeof input === 'string') {
    const m = input.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:T00:00(?::00(?:\.0+)?)?(?:Z|[+-]00:?00)?)?$/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  }
  const d = new Date(input);
  if (isNaN(d.getTime())) return null;
  return localDateKey(d, timezone);
}

/** Wall-clock day + time in the location, as a UTC instant. */
export function atLocalTime(dateKey: string, timeStr: string | null | undefined, timezone: string): Date {
  const [y, mo, d] = dateKey.split('-').map(Number);
  const t = parseTimeOfDay(timeStr) || parseTimeOfDay(DEFAULT_PM_TIME)!;
  const wall = new Date(y, mo - 1, d, t.hours, t.minutes, 0, 0);
  return fromZonedTime(wall, timezone);
}

/** Day of the month to keep for monthly/yearly PMs (so 31st stays "last day"). */
export function anchorDayOf(date: Date, timezone: string): number {
  return toZonedTime(date, timezone).getDate();
}

/**
 * The occurrence after `from`, kept on the same wall-clock time.
 * Monthly and yearly PMs keep their day of the month: a PM due on the 31st is due
 * on Feb 28 and then back on Mar 31 (not Mar 28 and every 28th after).
 */
export function nextOccurrence(
  from: Date,
  rule: CalendarRule,
  timezone: string,
  dueDateTime?: string | null,
  anchorDay?: number | null,
): Date {
  const local = toZonedTime(from, timezone);
  let next: Date;
  switch (rule.unit) {
    case 'DAYS':
      next = addDays(local, rule.value);
      break;
    case 'WEEKS':
      next = addWeeks(local, rule.value);
      break;
    case 'MONTHS':
      next = addMonths(local, rule.value);
      break;
    case 'YEARS':
      next = addYears(local, rule.value);
      break;
  }

  if ((rule.unit === 'MONTHS' || rule.unit === 'YEARS') && anchorDay) {
    const wasLastDay = local.getDate() === getDaysInMonth(local);
    if (wasLastDay && anchorDay > local.getDate()) {
      next.setDate(Math.min(anchorDay, getDaysInMonth(next)));
    }
  }

  const time = parseTimeOfDay(dueDateTime);
  if (time) next.setHours(time.hours, time.minutes, 0, 0);
  return fromZonedTime(next, timezone);
}

/**
 * Walks forward from `due` and returns the latest occurrence that is not after
 * `now` (the one to work on) and how many earlier ones were passed over.
 * If `due` is still in the future it is returned unchanged.
 */
export function latestDueOccurrence(
  due: Date,
  now: Date,
  rule: CalendarRule,
  timezone: string,
  dueDateTime?: string | null,
  anchorDay?: number | null,
): { occurrence: Date; skipped: number } {
  let occurrence = new Date(due);
  let skipped = 0;
  for (let guard = 0; guard < 5000; guard++) {
    const next = nextOccurrence(occurrence, rule, timezone, dueDateTime, anchorDay);
    if (next.getTime() > now.getTime() || next.getTime() <= occurrence.getTime()) break;
    occurrence = next;
    skipped++;
  }
  return { occurrence, skipped };
}

/** First occurrence after `after`, counting how many were stepped over. */
export function firstOccurrenceAfter(
  due: Date,
  after: Date,
  rule: CalendarRule,
  timezone: string,
  dueDateTime?: string | null,
  anchorDay?: number | null,
): { occurrence: Date; skipped: number } {
  let occurrence = new Date(due);
  let skipped = 0;
  for (let guard = 0; guard < 5000 && occurrence.getTime() <= after.getTime(); guard++) {
    const next = nextOccurrence(occurrence, rule, timezone, dueDateTime, anchorDay);
    if (next.getTime() <= occurrence.getTime()) break;
    occurrence = next;
    skipped++;
  }
  return { occurrence, skipped };
}

/** Moves a work order's due date forward to the assignee's next working day. */
export function onWorkingDay(due: Date, timezone: string, workDays?: number[] | null): Date {
  if (!Array.isArray(workDays) || workDays.length === 0) return due;
  const local = toZonedTime(due, timezone);
  for (let i = 0; i < 7 && !workDays.includes(local.getDay()); i++) {
    local.setDate(local.getDate() + 1);
  }
  return fromZonedTime(local, timezone);
}

/** Whether a month (1-12) falls inside a seasonal window (which may wrap the year end). */
export function inSeason(month: number, startMonth?: number | null, endMonth?: number | null): boolean {
  if (!startMonth || !endMonth) return true;
  return startMonth <= endMonth
    ? month >= startMonth && month <= endMonth
    : month >= startMonth || month <= endMonth;
}

export function localMonth(date: Date, timezone: string): number {
  return toZonedTime(date, timezone).getMonth() + 1;
}

export function addDaysMs(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}
