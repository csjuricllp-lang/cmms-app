import axios from 'axios';
import toast from 'react-hot-toast';
import { api } from './api';
import { db, type MediaSync, type SyncQueue } from './db';
import { mapWorkOrder } from '../utils/workOrderMapper';

/**
 * Offline work order changes. Each action taken without a connection is stored
 * and later sent to the same endpoint it would have used online, so permissions
 * and work order rules apply exactly as usual.
 */

export const OFFLINE_QUEUE_EVENT = 'offline-queue-changed';
const MAX_SERVER_ERRORS = 5;

export interface OfflineIssue {
    kind: 'change' | 'file';
    id: number | string;
    label: string;
    error: string;
    canRetry: boolean;
}

const notifyChanged = () => window.dispatchEvent(new Event(OFFLINE_QUEUE_EVENT));

/** User + organization of the current session. Devices may be shared. */
export const getQueueOwner = (): string | null => {
    try {
        const part = (localStorage.getItem('token') || '').split('.')[1];
        const payload = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
        return payload.sub ? `${payload.sub}:${payload.organizationId || ''}` : null;
    } catch {
        return null;
    }
};

const isMine = (item: { owner?: string }, owner: string) => !item.owner || item.owner === owner;

/** True only when the server never answered, not when it refused. */
export const isConnectionError = (error: unknown): boolean =>
    axios.isAxiosError(error) && !error.response && !axios.isCancel(error);

const changesFor = (workOrderId: string, owner: string) =>
    db.syncQueue.filter(c => c.workOrderId === workOrderId && isMine(c, owner)).toArray();

/** Later actions must wait behind unsent ones on the same work order. */
const mustWait = async (workOrderId: string, owner: string | null) => {
    if (!owner) return false;
    const changes = await changesFor(workOrderId, owner);
    return changes.some(c => !c.error || c.action === 'CREATE');
};

interface WorkOrderChange {
    workOrderId: string;
    method: 'post' | 'patch';
    path?: string;
    body: any;
    /** Fields to show locally until the server copy is loaded again. */
    local: Record<string, any>;
}

/** Sends a change, or stores it when there is no connection. Refusals are thrown. */
export const sendOrQueueChange = async ({ workOrderId, method, path = '', body, local }: WorkOrderChange) => {
    const owner = getQueueOwner();
    if (!(await mustWait(workOrderId, owner))) {
        try {
            const response = await api[method](`/work-orders/${workOrderId}${path}`, body);
            await db.workOrders.update(workOrderId, local);
            return response.data;
        } catch (error) {
            if (!owner || !isConnectionError(error)) throw error;
        }
    }

    await db.transaction('rw', db.workOrders, db.syncQueue, async () => {
        const wo = await db.workOrders.get(workOrderId);
        await db.syncQueue.add({
            action: 'UPDATE', owner: owner!, workOrderId, method, path, body,
            label: wo?.title || 'Work order', timestamp: Date.now(),
        });
        await db.workOrders.update(workOrderId, { ...local, isDirty: 1 });
    });
    toast('Saved on this device. It will be sent when you are back online.');
    notifyChanged();
    return { id: workOrderId, ...local, offline: true };
};

/** Creates a work order, or stores it with a temporary id when there is no connection. */
export const createOrQueueWorkOrder = async (newWo: any) => {
    // The key lets the server recognise a repeat if its first answer was lost.
    const body = { ...newWo, idempotencyKey: newWo.idempotencyKey || crypto.randomUUID() };
    const owner = getQueueOwner();
    try {
        const response = await api.post('/work-orders', body);
        const created = { ...mapWorkOrder(response.data), isDirty: 0, isNew: 0 };
        await db.workOrders.put(created);
        return created;
    } catch (error) {
        if (!owner || !isConnectionError(error)) throw error;
    }

    const now = new Date().toISOString();
    const draft = {
        ...body, id: crypto.randomUUID(), woNumber: 'PENDING', status: 'OPEN',
        createdAt: now, updatedAt: now, isDirty: 1, isNew: 1,
    };
    await db.transaction('rw', db.workOrders, db.syncQueue, async () => {
        await db.workOrders.add(draft);
        await db.syncQueue.add({
            action: 'CREATE', owner, workOrderId: draft.id, method: 'post', path: '', body,
            label: body.title || 'New work order', timestamp: Date.now(),
        });
    });
    notifyChanged();
    return { ...draft, offline: true };
};

const mediaUrl = (item: Pick<MediaSync, 'workOrderId' | 'pmScheduleId'>) =>
    item.workOrderId
        ? `/work-orders/${item.workOrderId}/files`
        : `/preventive-maintenance/${item.pmScheduleId}/attachments`;

const postFile = (item: Pick<MediaSync, 'workOrderId' | 'pmScheduleId' | 'file' | 'fileName'>) => {
    const formData = new FormData();
    formData.append('file', item.file, item.fileName);
    return api.post(mediaUrl(item), formData, { headers: { 'Content-Type': 'multipart/form-data' } });
};

/** Uploads a file, or stores it when there is no connection. Refusals are thrown. */
export const uploadOrQueueFile = async (target: { workOrderId?: string; pmScheduleId?: string }, file: File) => {
    const owner = getQueueOwner();
    if (!target.workOrderId || !(await mustWait(target.workOrderId, owner))) {
        try {
            const response = await postFile({ ...target, file, fileName: file.name });
            return response.data;
        } catch (error) {
            if (!owner || !isConnectionError(error)) throw error;
        }
    }
    await db.mediaQueue.add({
        ...target, id: crypto.randomUUID(), owner: owner!, file,
        fileName: file.name, fileType: file.type, timestamp: Date.now(),
    });
    toast.success('File saved on this device. It will be sent when you are back online.');
    notifyChanged();
    return { offline: true };
};

const clearDirtyIfDone = async (workOrderId: string) => {
    const left = await db.syncQueue.filter(c => c.workOrderId === workOrderId).count();
    if (left === 0) await db.workOrders.update(workOrderId, { isDirty: 0, isNew: 0 });
};

/** Older app versions only marked work orders as changed, without recording the action. */
const adoptLegacyChanges = async (owner: string) =>
    db.transaction('rw', db.workOrders, db.syncQueue, async () => {
        const queued = new Set((await db.syncQueue.toArray()).map(c => c.workOrderId));
        const dirty = await db.workOrders.where('isDirty').equals(1).toArray();
        for (const wo of dirty.filter(w => !queued.has(w.id))) {
            const base = { owner, workOrderId: wo.id, path: '', label: wo.title || 'Work order', timestamp: Date.now() };
            if (wo.isNew) {
                // eslint-disable-next-line @typescript-eslint/no-unused-vars
                const { id, woNumber, status, createdAt, updatedAt, isDirty, isNew, ...rest } = wo as any;
                await db.syncQueue.add({
                    ...base, action: 'CREATE', method: 'post',
                    body: { ...rest, idempotencyKey: rest.idempotencyKey || id },
                });
            } else {
                await db.syncQueue.add({
                    ...base, action: 'UPDATE', method: 'patch', body: null,
                    error: 'An earlier change may not have been saved. Please check this work order and redo it if needed.',
                });
                await db.workOrders.update(wo.id, { isDirty: 0 });
            }
        }
    });

const sendChange = async (change: SyncQueue) => {
    if (change.action !== 'CREATE') {
        await api[change.method](`/work-orders/${change.workOrderId}${change.path}`, change.body);
        await db.transaction('rw', db.workOrders, db.syncQueue, async () => {
            await db.syncQueue.delete(change.id!);
            await clearDirtyIfDone(change.workOrderId);
        });
        return;
    }

    const { data } = await api.post('/work-orders', change.body);
    const tempId = change.workOrderId;
    await db.transaction('rw', db.workOrders, db.syncQueue, db.mediaQueue, async () => {
        await db.syncQueue.delete(change.id!);
        // Point everything done offline on this work order at its real id.
        const followUps = await db.syncQueue
            .filter(c => c.workOrderId === tempId)
            .modify({ workOrderId: data.id });
        await db.mediaQueue.where('workOrderId').equals(tempId).modify({ workOrderId: data.id });
        await db.workOrders.delete(tempId);
        await db.workOrders.put({ ...mapWorkOrder(data), isDirty: followUps > 0 ? 1 : 0, isNew: 0 });
    });
};

const describeError = (error: any): string => {
    const message = error.response?.data?.message;
    return (Array.isArray(message) ? message.join(', ') : message) || 'The server did not accept this change.';
};

const replay = async (owner: string) => {
    await adoptLegacyChanges(owner);

    // Oldest first, files included: a photo must go before the completion that locks the order.
    const items: { kind: 'change' | 'file'; id: any; timestamp: number }[] = [];
    await db.syncQueue.each(c => {
        if (isMine(c, owner) && !c.error) items.push({ kind: 'change', id: c.id, timestamp: c.timestamp });
    });
    await db.mediaQueue.each(m => {
        if (isMine(m, owner) && !m.error) items.push({ kind: 'file', id: m.id, timestamp: m.timestamp });
    });
    items.sort((a, b) => a.timestamp - b.timestamp);

    let sent = 0;
    for (const { kind, id } of items) {
        if (getQueueOwner() !== owner) break; // logged out or switched user meanwhile

        // Read again: an earlier item may have changed or removed this one.
        const change = kind === 'change' ? await db.syncQueue.get(id) : undefined;
        const media = kind === 'file' ? await db.mediaQueue.get(id) : undefined;
        const item = change || media;
        if (!item) continue;

        if (item.workOrderId && change?.action !== 'CREATE') {
            const siblings = await changesFor(item.workOrderId, owner);
            if (siblings.some(c => c.action === 'CREATE')) continue; // its work order does not exist yet
        }

        try {
            if (change) {
                await sendChange(change);
            } else {
                await postFile(media!);
                await db.mediaQueue.delete(id);
            }
            sent++;
        } catch (error: any) {
            const status = error.response?.status;
            if (!error.response && !axios.isAxiosError(error)) throw error;
            const attempts = (item.attempts || 0) + (status >= 500 ? 1 : 0);
            const temporary = !status || [401, 408, 429].includes(status) || (status >= 500 && attempts < MAX_SERVER_ERRORS);
            const update = temporary ? { attempts } : { attempts, error: describeError(error) };
            if (change) await db.syncQueue.update(id, update);
            else await db.mediaQueue.update(id, update);
            if (temporary) return { sent, retryLater: true };
        }
    }
    return { sent, retryLater: false };
};

/** Sends everything waiting for the current user. Only one tab does this at a time. */
export const replayOfflineQueue = async (): Promise<{ sent: number; retryLater: boolean }> => {
    const owner = getQueueOwner();
    const nothing = { sent: 0, retryLater: false };
    if (!owner) return nothing;
    if (!navigator.locks) return replay(owner);
    return navigator.locks.request('offline-queue', { ifAvailable: true }, async lock =>
        lock ? replay(owner) : nothing,
    );
};

export const getOfflineQueueState = async () => {
    const owner = getQueueOwner();
    const state = { changes: 0, files: 0, issues: [] as OfflineIssue[] };
    if (!owner) return state;

    const queued = new Set<string>();
    await db.syncQueue.each(c => {
        queued.add(c.workOrderId);
        if (!isMine(c, owner)) return;
        if (c.error) state.issues.push({ kind: 'change', id: c.id!, label: c.label, error: c.error, canRetry: c.body !== null });
        else state.changes++;
    });
    await db.mediaQueue.each(m => {
        if (!isMine(m, owner)) return;
        if (m.error) state.issues.push({ kind: 'file', id: m.id, label: m.fileName, error: m.error, canRetry: true });
        else state.files++;
    });
    await db.workOrders.where('isDirty').equals(1).each(wo => {
        if (!queued.has(wo.id)) state.changes++;
    });
    return state;
};

export const retryOfflineIssue = async (issue: OfflineIssue) => {
    const reset = { error: undefined, attempts: 0 };
    if (issue.kind === 'change') await db.syncQueue.update(issue.id as number, reset);
    else await db.mediaQueue.update(issue.id as string, reset);
    notifyChanged();
};

/** Drops a refused item. Dropping a new work order also drops what was added to it. */
export const discardOfflineIssue = async (issue: OfflineIssue) => {
    await db.transaction('rw', db.workOrders, db.syncQueue, db.mediaQueue, async () => {
        if (issue.kind === 'file') {
            await db.mediaQueue.delete(issue.id as string);
            return;
        }
        const change = await db.syncQueue.get(issue.id as number);
        if (!change) return;
        await db.syncQueue.delete(change.id!);
        if (change.action === 'CREATE') {
            await db.syncQueue.filter(c => c.workOrderId === change.workOrderId).delete();
            await db.mediaQueue.where('workOrderId').equals(change.workOrderId).delete();
            await db.workOrders.delete(change.workOrderId);
        } else {
            await clearDirtyIfDone(change.workOrderId);
        }
    });
    notifyChanged();
};
