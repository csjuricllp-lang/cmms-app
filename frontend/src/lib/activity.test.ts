import { describe, it, expect } from 'vitest';
import { describeActivity } from './activity';

describe('describeActivity', () => {
    it('turns a create into a sentence with the record name', () => {
        expect(describeActivity({ action: 'CREATE', model: 'Location', newData: { name: 'Forming_Dept' } }))
            .toEqual({ action: 'added a location', subject: 'Forming_Dept' });
    });

    it('reads upserts on settings as an update, without the database word', () => {
        expect(describeActivity({ action: 'UPSERT', model: 'Setting' }).action).toBe('updated settings');
    });

    it('uses "an" before vowels and plurals for bulk changes', () => {
        expect(describeActivity({ action: 'UPDATE', model: 'Asset', newData: { name: 'Press 1' } }).action).toBe('updated an asset');
        expect(describeActivity({ action: 'UPDATEMANY', model: 'WorkOrder' })).toEqual({ action: 'updated work orders', subject: null });
    });

    it('describes sign-ins and named events', () => {
        expect(describeActivity({ action: 'USER_LOGIN_SUCCESS', model: 'User' }).action).toBe('signed in');
        expect(describeActivity({ action: 'WORK_ORDER_STATUS_CHANGED', model: 'WorkOrder', newData: { title: 'Fix pump' } }))
            .toEqual({ action: 'changed a work order status', subject: 'Fix pump' });
    });

    it('falls back to plain words for unknown actions and models', () => {
        expect(describeActivity({ action: 'ARCHIVE', model: 'SparePartKit' }).action).toBe('archive spare part kit');
    });
});
