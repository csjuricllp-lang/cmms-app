import { formatRequestCode } from './requestNumber';

/**
 * Returns the canonical Job Number for a Work Order / Job Card.
 * Heading format: MOUL/0003 (from request), MOUL/PM/0001 (PM), or MOUL/0001 (Manual).
 */
export const formatJobCardCode = (
    order: any,
    departments: any[] = [],
    locations: any[] = []
): string => {
    if (!order) return 'JOB/0001';

    // 1. Linked maintenance request number (e.g. MOUL/0003)
    if (order.request?.requestNumber) {
        return order.request.requestNumber;
    }
    if (order.requestNumber) {
        return order.requestNumber;
    }
    if (order.request || order.requestId) {
        const code = formatRequestCode(order.request, order.requestId);
        if (code && code !== 'REQ') return code;
    }

    // 2. Resolve department code from asset or location or assignedTeam
    let deptCode = order.asset?.department?.code || order.asset?.departmentCode || '';
    if (!deptCode && order.asset?.departmentId && departments.length > 0) {
        const d = departments.find((dept: any) => dept.id === order.asset.departmentId);
        if (d?.code) deptCode = d.code;
    }
    if (!deptCode) {
        const assetLocId = order.asset?.locationId || order.locationId;
        if (assetLocId) {
            const d = departments.find((dept: any) => !dept.isMaintenance && dept.locationId === assetLocId);
            if (d?.code) {
                deptCode = d.code;
            } else if (locations.length > 0) {
                const loc = locations.find((l: any) => l.id === assetLocId);
                if (loc?.name) {
                    const matchedDept = departments.find((dept: any) =>
                        !dept.isMaintenance && (
                            dept.name?.toLowerCase() === loc.name?.toLowerCase() ||
                            loc.name?.toLowerCase().includes(dept.name?.toLowerCase()) ||
                            dept.name?.toLowerCase().includes(loc.name?.toLowerCase())
                        )
                    );
                    if (matchedDept?.code) deptCode = matchedDept.code;
                }
            }
        }
    }
    if (!deptCode && order.locationName) {
        const matchedDept = departments.find((dept: any) =>
            !dept.isMaintenance && (
                dept.name?.toLowerCase() === order.locationName?.toLowerCase() ||
                order.locationName?.toLowerCase().includes(dept.name?.toLowerCase())
            )
        );
        if (matchedDept?.code) deptCode = matchedDept.code;
    }
    if (!deptCode && order.asset?.location?.name) {
        const matchedDept = departments.find((dept: any) =>
            !dept.isMaintenance && (
                dept.name?.toLowerCase() === order.asset.location.name?.toLowerCase() ||
                order.asset.location.name?.toLowerCase().includes(dept.name?.toLowerCase())
            )
        );
        if (matchedDept?.code) deptCode = matchedDept.code;
    }
    if (!deptCode && (order.assignedTeam?.name || order.department)) {
        const teamName = order.assignedTeam?.name || order.department || '';
        deptCode = teamName.substring(0, 4).toUpperCase();
    }

    const num = order.workOrderNo || order.woNumber || (order.id ? parseInt(String(order.id).replace(/\D/g, '').slice(-4) || '1', 10) : 1);
    const padded = String(num).padStart(4, '0');

    const isPM = Boolean(
        order?.isRepeating ||
        order?.pmScheduleId ||
        order?.pmSchedule ||
        order?.maintenanceType === 'PREVENTATIVE' ||
        order?.maintenanceType === 'PREVENTIVE' ||
        order?.type === 'PREVENTATIVE' ||
        order?.type === 'PREVENTIVE' ||
        order?.category === 'PREVENTATIVE' ||
        order?.category === 'PREVENTIVE'
    );

    // 3. PM Job
    if (isPM) {
        return deptCode ? `${deptCode}/PM/${padded}` : `PM/${padded}`;
    }

    // 4. Request / Manual Job
    return deptCode ? `${deptCode}/${padded}` : `JOB/${padded}`;
};

