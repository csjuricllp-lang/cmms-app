/**
 * Stage and Badge definitions conforming to .13 Badges and colours & A.5.1 Stage.
 *
 * Rules from SCREENS — CMMS JURIC (Page 5):
 * - All badges have uniform height (28px / h-7).
 * - Within the Stage column all badges have uniform width (155px / w-[155px]).
 * - Solid badges:
 *     - To Acknowledge: Solid blue (Admin must act)
 *     - To Allocate: Solid blue (Admin must act)
 *     - Resolved: Solid light green (Maintenance considers job done)
 *     - Closed: Solid dark green (Accepted by requester / final close)
 *     - Cancelled: Solid grey (Withdrawn with reason, record kept - NOT red)
 * - Outlined badges:
 *     - Allocated: Outline blue
 *     - Under Observation: Outline purple
 *     - Partly Resolved: Outline teal
 */

export interface StageStatusMeta {
    label: string;
    description: string;
    movedBy?: string;
    canGoTo?: string[];
    badgeClass: string;
    dotClass: string;
    isSolid: boolean;
}

export const ORDERED_STAGE_KEYS = [
    'TO_ACKNOWLEDGE',
    'TO_ALLOCATE',
    'ALLOCATED',
    'UNDER_OBSERVATION',
    'PARTIALLY_CLOSED',
    'RESOLVED',
    'CLOSED',
    'CANCELLED',
] as const;

export type OrderedStageKey = typeof ORDERED_STAGE_KEYS[number];

export const STAGE_META: Record<OrderedStageKey | 'PARTLY_RESOLVED', StageStatusMeta> = {
    TO_ACKNOWLEDGE: {
        label: 'To Acknowledge',
        description: 'Request raised. Maintenance has not yet confirmed receipt. (The workshop has the car but has not looked at it.)',
        movedBy: 'System, on Create Request',
        canGoTo: ['TO_ALLOCATE', 'CANCELLED'],
        badgeClass: 'bg-[#2563EB] text-white border border-[#2563EB] dark:bg-[#1D4ED8] dark:border-[#1D4ED8]',
        dotClass: 'bg-[#2563EB]',
        isSolid: true,
    },
    TO_ALLOCATE: {
        label: 'To Allocate',
        description: 'Receipt confirmed. Admin is understanding the problem to decide who should handle it.',
        movedBy: 'Admin',
        canGoTo: ['ALLOCATED', 'CANCELLED'],
        badgeClass: 'bg-[#2563EB] text-white border border-[#2563EB] dark:bg-[#1D4ED8] dark:border-[#1D4ED8]',
        dotClass: 'bg-[#2563EB]',
        isSolid: true,
    },
    ALLOCATED: {
        label: 'Allocated',
        description: 'Assigned to a technician. Detail of the work is in Progress.',
        movedBy: 'Admin',
        canGoTo: ['UNDER_OBSERVATION', 'PARTIALLY_CLOSED'],
        badgeClass: 'bg-white dark:bg-card text-[#2563EB] border-2 border-[#2563EB] dark:text-blue-400 dark:border-blue-400',
        dotClass: 'bg-[#2563EB]',
        isSolid: false,
    },
    UNDER_OBSERVATION: {
        label: 'Under Observation',
        description: 'Repaired and running, watched for the set period.',
        movedBy: 'Technician / Admin',
        canGoTo: ['RESOLVED', 'ALLOCATED'],
        badgeClass: 'bg-white dark:bg-card text-[#7C3AED] border-2 border-[#7C3AED] dark:text-purple-400 dark:border-purple-400',
        dotClass: 'bg-[#7C3AED]',
        isSolid: false,
    },
    PARTIALLY_CLOSED: {
        label: 'Partly Resolved',
        description: 'Machine running but part of the problem still open, e.g. waiting for spares. (Was "Partially Closed" — renamed because Closed now belongs to the requester.)',
        movedBy: 'Admin',
        canGoTo: ['ALLOCATED', 'RESOLVED'],
        badgeClass: 'bg-white dark:bg-card text-[#0D9488] border-2 border-[#0D9488] dark:text-teal-400 dark:border-teal-400',
        dotClass: 'bg-[#0D9488]',
        isSolid: false,
    },
    PARTLY_RESOLVED: {
        label: 'Partly Resolved',
        description: 'Machine running but part of the problem still open, e.g. waiting for spares. (Was "Partially Closed" — renamed because Closed now belongs to the requester.)',
        movedBy: 'Admin',
        canGoTo: ['ALLOCATED', 'RESOLVED'],
        badgeClass: 'bg-white dark:bg-card text-[#0D9488] border-2 border-[#0D9488] dark:text-teal-400 dark:border-teal-400',
        dotClass: 'bg-[#0D9488]',
        isSolid: false,
    },
    RESOLVED: {
        label: 'Resolved',
        description: 'Maintenance considers the job done; waiting for the requester.',
        movedBy: 'Admin',
        canGoTo: ['CLOSED', 'ALLOCATED'],
        badgeClass: 'bg-[#22C55E] text-white border border-[#22C55E] dark:bg-[#16A34A] dark:border-[#16A34A]',
        dotClass: 'bg-[#22C55E]',
        isSolid: true,
    },
    CLOSED: {
        label: 'Closed',
        description: 'Accepted by the requester (or auto-closed). Final.',
        movedBy: 'Requester / System',
        canGoTo: [],
        badgeClass: 'bg-[#15803D] text-white border border-[#15803D] dark:bg-[#166534] dark:border-[#166534]',
        dotClass: 'bg-[#15803D]',
        isSolid: true,
    },
    CANCELLED: {
        label: 'Cancelled',
        description: 'Withdrawn, with reason. Record kept.',
        movedBy: 'Requester / Admin',
        canGoTo: [],
        badgeClass: 'bg-[#64748B] text-white border border-[#64748B] dark:bg-[#475569] dark:border-[#475569]',
        dotClass: 'bg-[#64748B]',
        isSolid: true,
    },
};

export const REQUEST_STATUS_META: Record<string, StageStatusMeta> = {
    ...STAGE_META,
    PENDING: STAGE_META.TO_ACKNOWLEDGE,
    APPROVED: STAGE_META.ALLOCATED,
    REJECTED: STAGE_META.CANCELLED,
};

export const normalizeStageKey = (rawStage?: string | null): string => {
    const key = String(rawStage || 'TO_ACKNOWLEDGE').trim().toUpperCase();
    if (key === 'PARTLY_RESOLVED') return 'PARTIALLY_CLOSED';
    if (key === 'PENDING') return 'TO_ACKNOWLEDGE';
    if (key === 'APPROVED') return 'ALLOCATED';
    if (key === 'REJECTED') return 'CANCELLED';
    return key;
};

