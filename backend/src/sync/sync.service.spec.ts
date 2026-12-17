import { GoneException } from '@nestjs/common';
import { SyncController } from './sync.controller';
import { SyncService } from './sync.service';
import { TenancyContext } from '../common/tenancy.context';
import { SyncActor, getSyncRefusal, pickSyncFields } from './sync-policy';

const actor = (permissions: string[]): SyncActor => ({
  userOrgId: 'uo1',
  organizationId: 'org-1',
  can: (p) => permissions.includes(p),
});

describe('offline sync', () => {
  it('no longer accepts pushed changes it would not apply', () => {
    expect(() => new SyncController({} as any).push()).toThrow(GoneException);
  });

  describe('pull', () => {
    let prisma: any;
    const pull = (permissions: string[]) =>
      TenancyContext.runAsync(
        {
          organizationId: 'org-1',
          userId: 'u1',
          userOrgId: 'uo1',
          role: 'Technician',
          teamIds: [],
          locationIds: [],
          permissions,
        },
        () => new SyncService(prisma).pull(new Date(0), 'device'),
      );

    beforeEach(() => {
      prisma = {
        changeLog: {
          findMany: jest
            .fn()
            .mockResolvedValue([{ entityId: 'mine' }, { entityId: 'hidden' }]),
        },
        workOrder: { findMany: jest.fn().mockResolvedValue([{ id: 'mine' }]) },
        syncState: { upsert: jest.fn() },
      };
    });

    it('returns only work orders the user can see', async () => {
      const changes = await pull(['work-orders.read']);
      expect(changes.map((c) => c.entityId)).toEqual(['mine']);
      const { where } = prisma.workOrder.findMany.mock.calls[0][0];
      expect(where.organizationId).toBe('org-1');
      expect(where.OR).toContainEqual({ assignedToId: 'uo1' });
    });

    it('returns nothing without work order access', async () => {
      expect(await pull([])).toEqual([]);
    });
  });

  describe('policy for previously stored items', () => {
    it.each(['User', 'Role', 'part', 'constructor'])('refuses %s', (entity) => {
      expect(
        getSyncRefusal(entity, 'UPDATE', { ...actor([]), can: () => true }),
      ).toBeTruthy();
    });

    it('refuses deletes and missing permissions', () => {
      expect(
        getSyncRefusal('WorkOrder', 'DELETE', { ...actor([]), can: () => true }),
      ).toBeTruthy();
      expect(
        getSyncRefusal('WorkOrder', 'UPDATE', actor(['work-orders.read'])),
      ).toBeTruthy();
      expect(
        getSyncRefusal('WorkOrder', 'UPDATE', actor(['work-orders.update'])),
      ).toBeNull();
    });

    it('drops protected, nested and closing fields', () => {
      const payload = {
        status: 'CLOSED',
        progress: 'Done',
        title: 'New',
        organizationId: 'org-2',
        files: { create: [] },
        totalCost: 1,
      };
      expect(pickSyncFields('UPDATE', payload, actor([]))).toEqual({
        progress: 'Done',
      });
    });
  });
});
