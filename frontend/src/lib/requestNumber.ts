/**
 * Formats a Maintenance Request identifier, preferring the persisted DEPT/0001
 * requestNumber and falling back to REQ-<shortId> only for legacy unnumbered records.
 */
export const formatRequestCode = (
    request?: { id?: string | null; requestNumber?: string | null; serial?: number | null; department?: { code?: string | null } | null } | null,
    fallbackId?: string | null
): string => {
    if (request?.requestNumber) {
        return request.requestNumber;
    }
    if (typeof request?.serial === 'number' && request.serial > 0) {
        const deptCode = request.department?.code || 'GENR';
        return `${deptCode}/${String(request.serial).padStart(4, '0')}`;
    }
    const id = request?.id || fallbackId;
    if (!id) return 'REQ';
    return `REQ-${String(id).split('-')[0].toUpperCase()}`;
};

/**
 * Returns the formatted continuous serial (minimum 4 digits; e.g. 0001 -> 9999 -> 10000).
 */
export const formatRequestSerial = (serial?: number | null): string => {
    if (typeof serial !== 'number' || isNaN(serial) || serial <= 0) return '';
    return String(serial).padStart(4, '0');
};

/**
 * Safely extracts the stored numeric serial from a request object for accurate numeric sorting.
 */
export const getRequestNumericSerial = (request?: { serial?: number | null; requestNumber?: string | null; id?: string | null } | null): number => {
    if (!request) return 0;
    if (typeof request.serial === 'number' && !isNaN(request.serial) && request.serial > 0) {
        return request.serial;
    }
    if (request.requestNumber) {
        const parts = String(request.requestNumber).split('/');
        const parsed = parseInt(parts[parts.length - 1], 10);
        if (!isNaN(parsed) && parsed > 0) return parsed;
    }
    return 0;
};

/**
 * Derives the default 2–4 character uppercase department code from a department name.
 */
export const deriveDefaultDepartmentCode = (name: string): string => {
    return String(name || '')
        .replace(/[^a-zA-Z0-9]/g, '')
        .toUpperCase()
        .slice(0, 4);
};

