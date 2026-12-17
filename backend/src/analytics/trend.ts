/**
 * Formats the change between this period and the previous one for the dashboard.
 *
 * - `isPercentageDiff`: both values are already percentages (compliance rates),
 *   so the change is shown in points: 92 vs 88 -> "+4.0%".
 * - Otherwise the change is relative: 12 vs 10 -> "+20.0%".
 * - With no previous value there is nothing to compare against, so it returns
 *   null rather than a misleading "+100%".
 */
export const calculateTrendString = (
  curr: number,
  prev: number,
  isPercentageDiff = false,
): string | null => {
  if (isPercentageDiff) {
    const diff = curr - prev;
    if (diff === 0) return '0%';
    return (diff > 0 ? '+' : '') + diff.toFixed(1) + '%';
  }
  if (prev === 0) {
    return curr > 0 ? null : '0%';
  }
  const pct = ((curr - prev) / prev) * 100;
  if (pct === 0) return '0%';
  return (pct > 0 ? '+' : '') + pct.toFixed(1) + '%';
};
