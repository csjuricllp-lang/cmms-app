import {
  atLocalTime,
  calendarRule,
  effectiveAdvanceDays,
  firstOccurrenceAfter,
  inSeason,
  latestDueOccurrence,
  localDateKey,
  nextOccurrence,
  onWorkingDay,
  pickedDateKey,
} from './pm-recurrence';

const TZ = 'Asia/Kolkata';
const at = (day: string, time = '09:00 AM') => atLocalTime(day, time, TZ);
const key = (d: Date) => localDateKey(d, TZ);
const wall = (d: Date) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);

/** Dates of the first n occurrences, starting at `start`. */
function series(
  start: Date,
  schedule: { frequencyType: string; frequencyValue: number; hybridTimeUnit?: string },
  n: number,
  anchorDay?: number,
) {
  const rule = calendarRule(schedule)!;
  const out = [key(start)];
  let d = start;
  for (let i = 1; i < n; i++) {
    d = nextOccurrence(d, rule, TZ, '09:00 AM', anchorDay);
    out.push(key(d));
  }
  return out;
}

describe('PM recurrence', () => {
  describe('every frequency on the PM form', () => {
    const start = at('2026-12-09');

    it('Daily (D)', () => {
      expect(series(start, { frequencyType: 'DAYS', frequencyValue: 1 }, 4)).toEqual([
        '2026-12-09',
        '2026-12-10',
        '2026-12-11',
        '2026-12-12',
      ]);
    });

    it('Every 3 days', () => {
      expect(series(start, { frequencyType: 'DAYS', frequencyValue: 3 }, 3)).toEqual([
        '2026-12-09',
        '2026-12-12',
        '2026-12-15',
      ]);
    });

    it('Weekly (W) keeps the weekday', () => {
      expect(series(start, { frequencyType: 'WEEKS', frequencyValue: 1 }, 4)).toEqual([
        '2026-12-09',
        '2026-12-16',
        '2026-12-23',
        '2026-12-30',
      ]);
    });

    it('Every 2 weeks', () => {
      expect(series(start, { frequencyType: 'WEEKS', frequencyValue: 2 }, 3)).toEqual([
        '2026-12-09',
        '2026-12-23',
        '2027-01-06',
      ]);
    });

    it('Monthly (M) crosses the year end', () => {
      expect(series(start, { frequencyType: 'MONTHS', frequencyValue: 1 }, 4)).toEqual([
        '2026-12-09',
        '2027-01-09',
        '2027-02-09',
        '2027-03-09',
      ]);
    });

    it('Quarterly (Q) = every 3 months', () => {
      expect(series(start, { frequencyType: 'MONTHS', frequencyValue: 3 }, 5)).toEqual([
        '2026-12-09',
        '2027-03-09',
        '2027-06-09',
        '2027-09-09',
        '2027-12-09',
      ]);
    });

    it('Half-yearly (H) = every 6 months', () => {
      expect(series(start, { frequencyType: 'MONTHS', frequencyValue: 6 }, 3)).toEqual([
        '2026-12-09',
        '2027-06-09',
        '2027-12-09',
      ]);
    });

    it('Yearly (Y)', () => {
      expect(series(start, { frequencyType: 'YEARS', frequencyValue: 1 }, 3)).toEqual([
        '2026-12-09',
        '2027-12-09',
        '2028-12-09',
      ]);
    });

    it('Every 2 years', () => {
      expect(series(start, { frequencyType: 'YEARS', frequencyValue: 2 }, 2)).toEqual([
        '2026-12-09',
        '2028-12-09',
      ]);
    });

    it('Hybrid uses its own calendar unit (was stuck before)', () => {
      expect(
        series(start, { frequencyType: 'HYBRID', frequencyValue: 2, hybridTimeUnit: 'WEEKS' }, 2),
      ).toEqual(['2026-12-09', '2026-12-23']);
      expect(series(start, { frequencyType: 'HYBRID', frequencyValue: 3 }, 2)).toEqual([
        '2026-12-09',
        '2027-03-09',
      ]);
    });

    it('Meter-only PMs have no calendar rule', () => {
      expect(calendarRule({ frequencyType: 'METER', frequencyValue: 1 })).toBeNull();
    });
  });

  it('keeps the due time on the location clock', () => {
    const rule = calendarRule({ frequencyType: 'MONTHS', frequencyValue: 1 })!;
    const d = nextOccurrence(at('2026-12-09', '02:55 AM'), rule, TZ, '02:55 AM');
    expect(wall(d)).toBe('09/01/2027, 02:55');
  });

  it('a PM on the 31st goes to the last day of short months and back to the 31st', () => {
    expect(
      series(at('2027-01-31'), { frequencyType: 'MONTHS', frequencyValue: 1 }, 5, 31),
    ).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
  });

  it('a yearly PM on 29 Feb returns to 29 Feb in leap years', () => {
    expect(
      series(at('2028-02-29'), { frequencyType: 'YEARS', frequencyValue: 4 }, 2, 29),
    ).toEqual(['2028-02-29', '2032-02-29']);
  });

  it('advance notice never reaches the occurrence after the next', () => {
    const daily = calendarRule({ frequencyType: 'DAYS', frequencyValue: 1 });
    const weekly = calendarRule({ frequencyType: 'WEEKS', frequencyValue: 1 });
    const monthly = calendarRule({ frequencyType: 'MONTHS', frequencyValue: 1 });
    expect(effectiveAdvanceDays(7, daily)).toBe(0);
    expect(effectiveAdvanceDays(7, weekly)).toBe(6);
    expect(effectiveAdvanceDays(7, monthly)).toBe(7);
    expect(effectiveAdvanceDays(-3, monthly)).toBe(0);
  });

  it('catches up a PM that fell behind to the latest due occurrence', () => {
    const rule = calendarRule({ frequencyType: 'WEEKS', frequencyValue: 1 })!;
    const now = at('2026-12-09', '10:00 AM');
    const res = latestDueOccurrence(at('2026-11-11'), now, rule, TZ, '09:00 AM');
    expect(key(res.occurrence)).toBe('2026-12-09');
    expect(res.skipped).toBe(4);

    const after = firstOccurrenceAfter(at('2026-11-11'), now, rule, TZ, '09:00 AM');
    expect(key(after.occurrence)).toBe('2026-12-16');
    expect(after.skipped).toBe(5);
  });

  it('reads the picked date as that day in the location, not UTC midnight', () => {
    expect(pickedDateKey('2026-12-10', TZ)).toBe('2026-12-10');
    expect(pickedDateKey('2026-12-10T00:00:00.000Z', TZ)).toBe('2026-12-10');
    // 21:25 UTC on the 9th is 02:55 on the 10th in India.
    expect(pickedDateKey('2026-12-09T21:25:00.000Z', TZ)).toBe('2026-12-10');
    expect(wall(at('2026-12-10', '08:00 PM'))).toBe('10/12/2026, 20:00');
  });

  it("moves a work order to the assignee's next working day", () => {
    // 2026-12-12 is a Saturday; Mon-Fri shift.
    const due = at('2026-12-12');
    expect(key(onWorkingDay(due, TZ, [1, 2, 3, 4, 5]))).toBe('2026-12-14');
    expect(key(onWorkingDay(due, TZ, []))).toBe('2026-12-12');
  });

  it('seasonal windows, including ones that wrap the year end', () => {
    expect(inSeason(6, 4, 9)).toBe(true);
    expect(inSeason(11, 4, 9)).toBe(false);
    expect(inSeason(1, 11, 2)).toBe(true);
    expect(inSeason(6, 11, 2)).toBe(false);
  });
});
