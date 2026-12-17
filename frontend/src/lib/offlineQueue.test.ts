import 'fake-indexeddb/auto';
import { AxiosError } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./api', () => ({ api: { post: vi.fn(), patch: vi.fn() } }));
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

import { api } from './api';
import { db } from './db';
import {
    createOrQueueWorkOrder, discardOfflineIssue, getOfflineQueueState, replayOfflineQueue,
    retryOfflineIssue, sendOrQueueChange, uploadOrQueueFile,
} from './offlineQueue';

const post = vi.mocked(api.post);
const patch = vi.mocked(api.patch);
const offline = () => new AxiosError('Network Error', 'ERR_NETWORK');
const refused = (status: number, message: string) =>
    new AxiosError('refused', 'ERR', undefined, undefined, { status, data: { message } } as any);
const login = (sub: string) =>
    localStorage.setItem('token', `x.${btoa(JSON.stringify({ sub, organizationId: 'org' }))}.x`);
const goOffline = () => {
    post.mockRejectedValue(offline());
    patch.mockRejectedValue(offline());
};
const goOnline = () => {
    post.mockReset().mockImplementation(async (url: string) => ({ data: url === '/work-orders' ? { id: 'real', title: 'Pump', status: 'OPEN' } : {} }));
    patch.mockReset().mockResolvedValue({ data: {} });
};
const setStatus = (id: string, status: string) =>
    sendOrQueueChange({ workOrderId: id, method: 'patch', body: { status }, local: { status } });
const photo = () => new File(['x'], 'photo.jpg', { type: 'image/jpeg' });
const tick = () => new Promise(r => setTimeout(r, 3));

// jsdom files do not survive fake-indexeddb's cloning; browsers store them fine.
vi.stubGlobal('FormData', class { append() {} });

beforeEach(async () => {
    await Promise.all([db.workOrders.clear(), db.syncQueue.clear(), db.mediaQueue.clear()]);
    await db.workOrders.put({ id: 'wo1', title: 'Motor', status: 'Open', isDirty: 0, isNew: 0 } as any);
    login('alice');
    goOnline();
});

describe('offline queue', () => {
    it('stores a change without a connection and sends only that change later', async () => {
        goOffline();
        await setStatus('wo1', 'IN_PROGRESS');
        expect(await db.workOrders.get('wo1')).toMatchObject({ status: 'IN_PROGRESS', isDirty: 1 });

        goOnline();
        expect(await replayOfflineQueue()).toEqual({ sent: 1, retryLater: false });
        expect(patch).toHaveBeenCalledExactlyOnceWith('/work-orders/wo1', { status: 'IN_PROGRESS' });
        expect((await db.workOrders.get('wo1'))?.isDirty).toBe(0);
    });

    it('does not store a change the server refused', async () => {
        patch.mockRejectedValue(refused(403, 'No'));
        await expect(setStatus('wo1', 'COMPLETED')).rejects.toThrow();
        expect(await db.syncQueue.count()).toBe(0);
        expect((await db.workOrders.get('wo1'))?.status).toBe('Open');
    });

    it('moves follow-up changes and photos to the real id of an offline work order, in order', async () => {
        goOffline();
        const draft = await createOrQueueWorkOrder({ title: 'Pump' });
        await tick();
        await uploadOrQueueFile({ workOrderId: draft.id }, photo());
        await tick();
        await setStatus(draft.id, 'COMPLETED');

        goOnline();
        const calls: string[] = [];
        post.mockImplementation(async (url: string) => { calls.push(url); return { data: { id: 'real', title: 'Pump', status: 'OPEN' } }; });
        patch.mockImplementation(async (url: string) => { calls.push(url); return { data: {} }; });
        await replayOfflineQueue();
        expect(calls).toEqual(['/work-orders', '/work-orders/real/files', '/work-orders/real']);
        expect(await db.workOrders.get(draft.id)).toBeUndefined();
        expect(await getOfflineQueueState()).toEqual({ changes: 0, files: 0, issues: [] });
    });

    it('reuses the same idempotency key when a create is repeated', async () => {
        goOffline();
        await createOrQueueWorkOrder({ title: 'Pump' });
        await replayOfflineQueue();
        const keys = post.mock.calls.map(c => (c[1] as any).idempotencyKey);
        expect(keys).toHaveLength(2);
        expect(keys[0]).toBeTruthy();
        expect(keys[0]).toBe(keys[1]);
    });

    it('keeps a refused change as an issue until it is retried or discarded', async () => {
        goOffline();
        await setStatus('wo1', 'COMPLETED');
        goOnline();
        patch.mockRejectedValue(refused(400, 'Signature required'));
        await replayOfflineQueue();
        await replayOfflineQueue();
        expect(patch).toHaveBeenCalledTimes(1);

        let { issues } = await getOfflineQueueState();
        expect(issues[0]).toMatchObject({ label: 'Motor', error: 'Signature required' });
        await retryOfflineIssue(issues[0]);
        expect((await getOfflineQueueState()).changes).toBe(1);

        await replayOfflineQueue();
        ({ issues } = await getOfflineQueueState());
        await discardOfflineIssue(issues[0]);
        expect(await db.syncQueue.count()).toBe(0);
        expect((await db.workOrders.get('wo1'))?.isDirty).toBe(0);
    });

    it('never sends one user\'s changes as another user', async () => {
        goOffline();
        await setStatus('wo1', 'IN_PROGRESS');
        goOnline();
        login('bob');
        expect((await replayOfflineQueue()).sent).toBe(0);
        expect((await getOfflineQueueState()).changes).toBe(0);
        login('alice');
        expect((await replayOfflineQueue()).sent).toBe(1);
    });

    it('keeps everything when the connection drops again or the server has a short outage', async () => {
        goOffline();
        await setStatus('wo1', 'IN_PROGRESS');
        expect(await replayOfflineQueue()).toEqual({ sent: 0, retryLater: true });
        patch.mockRejectedValue(refused(503, 'Down'));
        expect(await replayOfflineQueue()).toEqual({ sent: 0, retryLater: true });
        expect((await getOfflineQueueState()).changes).toBe(1);
    });

    it('queues a new change behind unsent ones so an old value cannot overwrite it', async () => {
        goOffline();
        await setStatus('wo1', 'IN_PROGRESS');
        goOnline();
        await setStatus('wo1', 'ON_HOLD');
        expect(patch).not.toHaveBeenCalled();
        await replayOfflineQueue();
        expect(patch.mock.calls.map(c => (c[1] as any).status)).toEqual(['IN_PROGRESS', 'ON_HOLD']);
    });

    it('picks up changes left by the previous app version', async () => {
        await db.workOrders.bulkPut([
            { id: 'wo1', title: 'Motor', status: 'COMPLETED', isDirty: 1, isNew: 0 },
            { id: 'tmp', title: 'Pump', status: 'OPEN', woNumber: 'PENDING', idempotencyKey: 'k', isDirty: 1, isNew: 1 },
        ] as any);
        await replayOfflineQueue();
        expect(post).toHaveBeenCalledExactlyOnceWith('/work-orders', { title: 'Pump', idempotencyKey: 'k' });
        expect(patch).not.toHaveBeenCalled();
        expect((await getOfflineQueueState()).issues).toMatchObject([{ label: 'Motor', canRetry: false }]);
    });
});
