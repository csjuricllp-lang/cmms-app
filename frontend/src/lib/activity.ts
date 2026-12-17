// Turns a raw audit-log row into a plain sentence for activity feeds,
// e.g. "added a location" + "Forming_Dept" instead of "Create · Location".

const MODEL_LABELS: Record<string, string> = {
    WorkOrder: 'work order',
    WorkOrderStatusHistory: 'work order status',
    WorkOrderTimeLog: 'time entry',
    WorkOrderFile: 'work order file',
    WorkOrderChecklistResponse: 'checklist answer',
    MaintenanceRequest: 'request',
    RequestStageHistory: 'request stage',
    PMSchedule: 'PM schedule',
    PMScheduleFile: 'PM schedule file',
    Location: 'location',
    Asset: 'asset',
    Part: 'part',
    Meter: 'meter',
    MeterReading: 'meter reading',
    Permit: 'permit',
    Vendor: 'provider',
    PurchaseOrder: 'purchase order',
    Customer: 'customer',
    Checklist: 'checklist',
    Team: 'team',
    User: 'user',
    UserOrganization: 'team member',
    Organization: 'organisation settings',
    Setting: 'settings',
    Notification: 'notification',
    SyncQueue: 'offline change',
};

// Actions that already describe the whole event.
const EVENT_SENTENCES: Record<string, string> = {
    USER_LOGIN_SUCCESS: 'signed in',
    USER_LOGIN_FAILED: 'failed to sign in',
    USER_LOGOUT: 'signed out',
    WORK_ORDER_CREATED: 'created a work order',
    WORK_ORDER_STATUS_CHANGED: 'changed a work order status',
    PROGRESS_UPDATE: 'posted a work order update',
    STAGE_CHANGE: 'moved a request to a new stage',
};

const VERBS: Record<string, string> = {
    CREATE: 'added',
    CREATEMANY: 'added',
    UPDATE: 'updated',
    UPDATEMANY: 'updated',
    UPSERT: 'updated',
    DELETE: 'deleted',
    DELETEMANY: 'deleted',
    RESTORE: 'restored',
};

const words = (value: string) =>
    value
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/[_-]+/g, ' ')
        .trim()
        .toLowerCase();

const article = (noun: string) => (/^[aeiou]/i.test(noun) && !/^user/i.test(noun) ? 'an' : 'a');

/** The record's own name, when the logged data has one. */
const subjectOf = (log: any): string | null => {
    for (const data of [log?.newData, log?.oldData]) {
        if (!data || typeof data !== 'object') continue;
        const name = data.name ?? data.title ?? data.workOrderNo ?? data.number;
        if (typeof name === 'string' && name.trim()) return name.trim();
        if (typeof name === 'number') return String(name);
    }
    return null;
};

export interface ActivityText {
    /** What happened, without the person's name, e.g. "added a location". */
    action: string;
    /** The record it happened to, when known, e.g. "Forming_Dept". */
    subject: string | null;
}

export function describeActivity(log: any): ActivityText {
    const action = String(log?.action || '').toUpperCase();
    const model = String(log?.model || '');
    const noun = MODEL_LABELS[model] ?? (model ? words(model) : 'record');
    const plural = action.endsWith('MANY');

    if (EVENT_SENTENCES[action]) return { action: EVENT_SENTENCES[action], subject: subjectOf(log) };

    const verb = VERBS[action];
    if (verb) {
        // Settings and organisation settings read better without an article.
        const object = noun.endsWith('settings') ? noun : plural ? `${noun}s` : `${article(noun)} ${noun}`;
        return { action: `${verb} ${object}`, subject: plural ? null : subjectOf(log) };
    }

    // Unknown action: show it in plain words rather than as a code.
    return { action: `${words(action) || 'changed'} ${noun}`.trim(), subject: subjectOf(log) };
}
