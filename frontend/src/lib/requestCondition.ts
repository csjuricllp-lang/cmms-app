export type RequestConditionKey =
    | 'BREAKDOWN'
    | 'UNSAFE'
    | 'DEGRADED'
    | 'INTERMITTENT'
    | 'RUNNING_OK';

export interface RequestConditionOption {
    value: RequestConditionKey;
    label: string;
    meaning: string;
    badgeClass: string;
    dotClass: string;
    flagClass: string;
}

export const REQUEST_CONDITION_OPTIONS: RequestConditionOption[] = [
    {
        value: 'BREAKDOWN',
        label: 'Breakdown',
        meaning: 'Machine fully down. No production.',
        badgeClass:
            'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
        dotClass: 'bg-rose-500',
        flagClass: 'text-rose-600 fill-rose-600 dark:text-rose-400 dark:fill-rose-400',
    },
    {
        value: 'UNSAFE',
        label: 'Unsafe',
        meaning: 'Running, but there is a safety risk.',
        badgeClass:
            'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
        dotClass: 'bg-rose-500',
        flagClass: 'text-rose-600 fill-rose-600 dark:text-rose-400 dark:fill-rose-400',
    },
    {
        value: 'DEGRADED',
        label: 'Degraded',
        meaning: 'Running in a compromised way — reduced speed, quality or output.',
        badgeClass:
            'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
        dotClass: 'bg-amber-500',
        flagClass: 'text-amber-500 fill-amber-500 dark:text-amber-400 dark:fill-amber-400',
    },
    {
        value: 'INTERMITTENT',
        label: 'Intermittent',
        meaning: 'Fault comes and goes.',
        badgeClass:
            'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
        dotClass: 'bg-amber-500',
        flagClass: 'text-amber-500 fill-amber-500 dark:text-amber-400 dark:fill-amber-400',
    },
    {
        value: 'RUNNING_OK',
        label: 'Running OK',
        meaning: 'No production loss — improvement or minor issue.',
        badgeClass:
            'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
        dotClass: 'bg-emerald-500',
        flagClass: 'text-emerald-600 fill-emerald-600 dark:text-emerald-400 dark:fill-emerald-400',
    },
];

export const getRequestConditionMeta = (
    condition?: string | null,
): RequestConditionOption | undefined => {
    if (!condition) return undefined;
    const normalized = String(condition)
        .trim()
        .toUpperCase()
        .replace(/[\s-]+/g, '_');
    return REQUEST_CONDITION_OPTIONS.find((opt) => opt.value === normalized);
};

/**
 * Pre-fills priority from Condition according to Section 7:
 * Breakdown or Unsafe -> High.
 * All other conditions are untouched.
 */
export const getPriorityPreFillFromCondition = (
    condition?: string | null,
): 'HIGH' | undefined => {
    if (!condition) return undefined;
    const normalized = String(condition)
        .trim()
        .toUpperCase()
        .replace(/[\s-]+/g, '_');
    if (normalized === 'BREAKDOWN' || normalized === 'UNSAFE') {
        return 'HIGH';
    }
    return undefined;
};

