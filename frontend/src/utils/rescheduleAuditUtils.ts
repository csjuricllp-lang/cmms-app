export interface RescheduleAuditRecord {
    id: string; // scheduleId or workOrderId
    calendarItemId?: string;
    workOrderNo?: string;
    title?: string;
    previousDueDate?: string;
    newDueDate: string;
    changedAt: string;
    changedBy: string;
    reason: string;
    notes?: string;
}

const STORAGE_KEY = 'cmms_pm_reschedule_audits';

export function getRescheduleAudits(id?: string | null, linkedWo?: any): RescheduleAuditRecord[] {
    const results: RescheduleAuditRecord[] = [];

    // 1. Check linked WorkOrder customFields (from database)
    if (linkedWo?.customFields?.dueDateHistory && Array.isArray(linkedWo.customFields.dueDateHistory)) {
        linkedWo.customFields.dueDateHistory.forEach((h: any) => {
            results.push({
                id: linkedWo.id,
                workOrderNo: linkedWo.workOrderNo || linkedWo.title,
                title: linkedWo.title,
                previousDueDate: h.previousDueDate,
                newDueDate: h.newDueDate,
                changedAt: h.changedAt || new Date().toISOString(),
                changedBy: h.changedBy || 'Administrator',
                reason: h.reason || linkedWo.customFields?.dueDateChangeReason || 'Rescheduled',
                notes: h.notes
            });
        });
    } else if (linkedWo?.customFields?.dueDateChangeReason || linkedWo?.dueDateChangeReason) {
        results.push({
            id: linkedWo.id,
            workOrderNo: linkedWo.workOrderNo,
            title: linkedWo.title,
            previousDueDate: linkedWo.customFields?.originalDueDate || linkedWo.dueDate,
            newDueDate: linkedWo.dueDate,
            changedAt: linkedWo.updatedAt || new Date().toISOString(),
            changedBy: 'Administrator',
            reason: linkedWo.customFields?.dueDateChangeReason || linkedWo.dueDateChangeReason || 'Rescheduled'
        });
    }

    // 2. Check local client persistent audit store
    if (id) {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const map = JSON.parse(raw);
                const cleanId = String(id).split('__')[0];
                const list = map[cleanId] || map[id] || [];
                if (Array.isArray(list)) {
                    list.forEach((rec: RescheduleAuditRecord) => {
                        // Avoid duplicates if same changedAt
                        if (!results.some(r => r.changedAt === rec.changedAt && r.reason === rec.reason)) {
                            results.push(rec);
                        }
                    });
                }
            }
        } catch { }
    }

    return results;
}

export function saveRescheduleAudit(record: RescheduleAuditRecord): void {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        const map = raw ? JSON.parse(raw) : {};
        const cleanId = String(record.id).split('__')[0];

        const list = Array.isArray(map[cleanId]) ? map[cleanId] : [];
        list.push(record);
        map[cleanId] = list;

        if (record.calendarItemId) {
            map[record.calendarItemId] = list;
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    } catch (e) {
        console.warn('Failed to save reschedule audit record:', e);
    }
}

export function isItemRescheduled(id?: string | null, customFields?: any, linkedWo?: any): boolean {
    if (!id && !linkedWo) return false;
    const audits = getRescheduleAudits(id, linkedWo);
    if (audits.length > 0) return true;
    if (customFields?.dueDateChangeReason || customFields?.dueDateHistory?.length > 0) return true;
    return false;
}

