export interface RequestProgressOption {
    id: string;
    label: string;
    description: string;
    isActive: boolean;
}

export const DEFAULT_REQUEST_PROGRESS_OPTIONS: RequestProgressOption[] = [
    {
        id: 'yet-to-attend',
        label: 'Yet to Attend',
        description: 'Allocated, technician has not started.',
        isActive: true,
    },
    {
        id: 'diagnosing',
        label: 'Diagnosing',
        description: 'Attended, root cause not yet found.',
        isActive: true,
    },
    {
        id: 'spares-awaited',
        label: 'Spares Awaited',
        description: 'Spares needed; ordered or being ordered.',
        isActive: true,
    },
    {
        id: 'awaiting-vendor',
        label: 'Awaiting Vendor',
        description: 'Waiting for an outside vendor or the machine maker (OEM).',
        isActive: true,
    },
    {
        id: 'awaiting-machine-release',
        label: 'Awaiting Machine Release',
        description: 'Production cannot stop the machine yet.',
        isActive: true,
    },
    {
        id: 'technician-on-leave',
        label: 'Technician on Leave',
        description: 'Assigned technician is absent.',
        isActive: true,
    },
    {
        id: 'technician-on-other-job',
        label: 'Technician on Other Job',
        description: 'Assigned technician is busy with higher-priority work.',
        isActive: true,
    },
    {
        id: 'repair-in-progress',
        label: 'Repair in Progress',
        description: 'Work is being carried out.',
        isActive: true,
    },
    {
        id: 'repair-done-testing',
        label: 'Repair Done – Testing',
        description: 'Work finished, being tested before handing back.',
        isActive: true,
    },
];

export const getProgressBadgeClass = (progress?: string | null): string => {
    const normalized = String(progress || '').trim().toLowerCase();
    if (!normalized || normalized === 'yet to attend') {
        return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700';
    }
    if (normalized === 'diagnosing') {
        return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800';
    }
    if (normalized.includes('spares') || normalized.includes('vendor') || normalized.includes('release')) {
        return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
    }
    if (normalized.includes('leave') || normalized.includes('other job')) {
        return 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800';
    }
    if (normalized.includes('in progress')) {
        return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800';
    }
    if (normalized.includes('testing') || normalized.includes('done')) {
        return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
    }
    return 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800';
};

export const findProgressOptionMeta = (
    progress?: string | null,
    options?: RequestProgressOption[],
): RequestProgressOption | undefined => {
    const target = String(progress || '').trim().toLowerCase();
    if (!target) return undefined;
    const list = options && options.length > 0 ? options : DEFAULT_REQUEST_PROGRESS_OPTIONS;
    return (
        list.find((o) => o.label.toLowerCase() === target) ||
        DEFAULT_REQUEST_PROGRESS_OPTIONS.find((o) => o.label.toLowerCase() === target)
    );
};

/**
 * Progress applies only while a request is in Allocated (or legacy Approved)
 * or Partly Resolved (Partially Closed) stage. In all other stages the Progress column shows "—".
 */
export const isProgressVisibleForStage = (status?: string | null): boolean =>
    ['ALLOCATED', 'APPROVED', 'PARTIALLY_CLOSED', 'PARTLY_RESOLVED'].includes(
        String(status || '').trim().toUpperCase(),
    );


