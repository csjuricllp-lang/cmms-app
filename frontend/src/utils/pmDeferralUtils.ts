import { differenceInCalendarDays, format } from 'date-fns';

export interface AssetDeferralSummary {
    assetId: string;
    assetName: string;
    assetCode: string;
    status: string;
    isDeferred: boolean;
    awaitingPmReview: boolean;
    mode: 'FIXED' | 'INDEFINITE';
    badgeLabel: string;
    durationDetail: string;
    deferredUntilStr: string | null;
    reason: string | null;
    pausedScheduleCount: number;
    totalScheduleCount: number;
    lastDeferredDays: number;
}

export function formatDeferralDuration(days: number): string {
    const safeDays = Math.max(0, days);
    const weeks = Math.floor(safeDays / 7);
    const months = Math.floor(safeDays / 30);
    if (months >= 1) {
        return `${months} month${months > 1 ? 's' : ''} (${safeDays}d)`;
    }
    if (weeks >= 1) {
        return `${weeks} week${weeks > 1 ? 's' : ''} (${safeDays}d)`;
    }
    return `${safeDays} day${safeDays === 1 ? '' : 's'}`;
}

export function getAssetDeferralInfo(
    asset: any,
    assetSchedules: any[] = [],
): AssetDeferralSummary | null {
    if (!asset) return null;

    const specs =
        asset.specifications &&
        typeof asset.specifications === 'object' &&
        !Array.isArray(asset.specifications)
            ? asset.specifications
            : {};

    const deferral = specs.pmDeferral || {};
    const status = (asset.status || 'OPERATIONAL').toUpperCase();
    const isNonOperational = ['DOWN', 'MAINTENANCE', 'STANDBY', 'EMERGENCY_STOP'].includes(status);
    const isDeferred = Boolean(deferral.isDeferred) || isNonOperational;
    const awaitingPmReview = Boolean(deferral.awaitingPmReview) && status === 'OPERATIONAL';

    const pausedSchedules = assetSchedules.filter((s) => s.status === 'PAUSED');
    if (!isDeferred && !(awaitingPmReview && pausedSchedules.length > 0)) {
        return null;
    }

    const now = new Date();
    const deferredAt = deferral.deferredAt
        ? new Date(deferral.deferredAt)
        : asset.downtimeStartedAt
          ? new Date(asset.downtimeStartedAt)
          : new Date(asset.updatedAt || now);

    const elapsedDays = Math.max(0, differenceInCalendarDays(now, deferredAt));
    const lastDeferredDays =
        typeof deferral.lastDeferredDays === 'number' ? deferral.lastDeferredDays : elapsedDays;

    const deferredUntilDate = deferral.deferredUntil ? new Date(deferral.deferredUntil) : null;
    const deferredUntilStr =
        deferredUntilDate && !isNaN(deferredUntilDate.getTime())
            ? format(deferredUntilDate, 'd MMM yyyy')
            : null;

    let badgeLabel = '';
    let durationDetail = '';

    if (isDeferred) {
        if (deferral.mode === 'FIXED' && deferral.value && deferral.unit) {
            const unitShort =
                deferral.unit === 'MONTHS' ? 'm' : deferral.unit === 'WEEKS' ? 'w' : 'd';
            badgeLabel = `Deferred · ${deferral.value}${unitShort}`;
            durationDetail = deferredUntilStr
                ? `${deferral.value} ${deferral.unit.toLowerCase()} (until ${deferredUntilStr})`
                : `${deferral.value} ${deferral.unit.toLowerCase()}`;
        } else {
            const weeks = Math.floor(elapsedDays / 7);
            badgeLabel =
                weeks >= 1
                    ? `Deferred · ${weeks}w so far`
                    : `Deferred · ${elapsedDays}d so far`;
            durationDetail = `Until Active (${formatDeferralDuration(elapsedDays)} elapsed)`;
        }
    } else if (awaitingPmReview) {
        badgeLabel = `Back Active`;
        durationDetail = `Was deferred for ${formatDeferralDuration(lastDeferredDays)}`;
    }

    return {
        assetId: asset.id,
        assetName: asset.name || 'Machine',
        assetCode: asset.barCode || asset.model || 'AST',
        status,
        isDeferred,
        awaitingPmReview,
        mode: deferral.mode === 'FIXED' ? 'FIXED' : 'INDEFINITE',
        badgeLabel,
        durationDetail,
        deferredUntilStr,
        reason: deferral.reason || null,
        pausedScheduleCount: pausedSchedules.length,
        totalScheduleCount: assetSchedules.length,
        lastDeferredDays,
    };
}

export function extractAssetDeferralGroups(assets: any[], schedules: any[]) {
    const schedulesByAsset = new Map<string, any[]>();
    (schedules || []).forEach((s) => {
        if (!s.assetId) return;
        const list = schedulesByAsset.get(s.assetId) || [];
        list.push(s);
        schedulesByAsset.set(s.assetId, list);
    });

    const deferredAssets: AssetDeferralSummary[] = [];
    const resumedAssets: AssetDeferralSummary[] = [];

    (assets || []).forEach((asset) => {
        const assetScheds = schedulesByAsset.get(asset.id) || [];
        if (assetScheds.length === 0) return;
        const info = getAssetDeferralInfo(asset, assetScheds);
        if (!info) return;
        if (info.isDeferred) deferredAssets.push(info);
        else if (info.awaitingPmReview && info.pausedScheduleCount > 0) resumedAssets.push(info);
    });

    return { deferredAssets, resumedAssets };
}
