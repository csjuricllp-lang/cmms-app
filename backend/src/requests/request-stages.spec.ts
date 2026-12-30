import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { RequestsService } from './requests.service';
import { TenancyContext } from '../common/tenancy.context';

describe('RequestsService A.5.1 Stage Lifecycle', () => {
  let service: RequestsService;
  let mockPrisma: any;
  let storedRequest: any;

  beforeEach(() => {
    const stageHistoryRows: any[] = [];
    storedRequest = {
      id: 'req-1',
      organizationId: 'org-1',
      title: 'Press leak',
      status: 'TO_ACKNOWLEDGE',
      requesterId: 'uo-req',
      workOrderId: null,
      acknowledgedAt: null,
      allocatedAt: null,
      underObservationAt: null,
      partiallyClosedAt: null,
      closedAt: null,
      cancelledAt: null,
      cancellationReason: null,
      deletedAt: null,
    };

    mockPrisma = {
      maintenanceRequest: {
        findFirst: jest.fn(async () => ({
          ...storedRequest,
          stageHistory: [...stageHistoryRows],
        })),
        findUnique: jest.fn(async () => ({
          ...storedRequest,
          stageHistory: [...stageHistoryRows],
        })),
        updateMany: jest.fn(async ({ data }: any) => {
          Object.assign(storedRequest, data);
          return { count: 1 };
        }),
        update: jest.fn(async ({ data }: any) => {
          Object.assign(storedRequest, data);
          return {
            ...storedRequest,
            stageHistory: [...stageHistoryRows],
          };
        }),
        create: jest.fn(async ({ data }: any) => ({
          id: 'req-new-1',
          ...data,
        })),
      },
      userOrganization: {
        findUnique: jest.fn(async () => ({
          id: 'uo-admin',
          userId: 'user-1',
          user: { id: 'user-1', name: 'Alice Admin', email: 'alice@example.com' },
        })),
      },
      user: {
        findUnique: jest.fn(async () => ({
          id: 'user-1',
          name: 'Alice Admin',
          email: 'alice@example.com',
        })),
      },
      requestStageHistory: {
        create: jest.fn(async ({ data }: any) => {
          const row = { id: `hist-${stageHistoryRows.length + 1}`, ...data };
          stageHistoryRows.push(row);
          return row;
        }),
      },
      auditLog: {
        create: jest.fn(async () => ({})),
      },
      asset: {
        findFirst: jest.fn(async () => ({
          id: 'asset-1',
          name: 'Main Pump',
          locationId: 'loc-1',
        })),
      },
      location: {
        findFirst: jest.fn(async () => ({
          id: 'loc-1',
          name: 'Main Factory',
        })),
      },
      department: {
        findFirst: jest.fn(async () => ({
          id: 'dept-genr',
          name: 'General',
          code: 'GENR',
          isMaintenance: false,
          isActive: true,
          nextSerial: 2,
        })),
        update: jest.fn(async () => ({})),
      },
      $queryRaw: jest.fn(async () => [{ id: 'dept-genr', code: 'GENR', assignedSerial: 1 }]),
      $transaction: jest.fn(async (cb: any) => cb(mockPrisma)),
    };

    service = new RequestsService(mockPrisma, {
      notifyRequesterStatusChange: jest.fn(),
    } as any);

    jest.spyOn(TenancyContext, 'organizationId', 'get').mockReturnValue('org-1');
    jest.spyOn(TenancyContext, 'userId', 'get').mockReturnValue('user-1');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Dept Lead acceptance', () => {
    const lead = { role: 'Dept Leads', userOrgId: 'uo-lead' };

    beforeEach(() => {
      storedRequest.status = 'RESOLVED';
      storedRequest.workOrderId = 'wo-1'; // allocated requests have a job card
      storedRequest.departmentId = 'dept-a';
      // The lead is linked to dept-a only
      mockPrisma.userOrganization.findFirst = jest.fn(async ({ where }: any) =>
        where.id === 'uo-lead' && where.departmentId === 'dept-a' ? { id: 'uo-lead' } : null,
      );
    });

    it('accepts a resolved request raised by someone else in their department', async () => {
      const res = await service.transitionStage('req-1', { stage: 'CLOSED' }, lead);
      expect(res.status).toBe('CLOSED');
    });

    it('can send it back with a remark', async () => {
      const res = await service.transitionStage('req-1', { stage: 'ALLOCATED', reason: 'Still leaking' }, lead);
      expect(res.status).toBe('ALLOCATED');
    });

    it('cannot accept for another department, or before it is resolved', async () => {
      storedRequest.departmentId = 'dept-b';
      await expect(service.transitionStage('req-1', { stage: 'CLOSED' }, lead)).rejects.toThrow(ForbiddenException);
      storedRequest.departmentId = 'dept-a';
      storedRequest.status = 'ALLOCATED';
      storedRequest.workOrderId = 'wo-1'; // allocated requests have a job card
      await expect(service.transitionStage('req-1', { stage: 'CLOSED' }, lead)).rejects.toThrow(BadRequestException);
    });

    it('does not extend to other roles in the same department', async () => {
      await expect(
        service.transitionStage('req-1', { stage: 'CLOSED' }, { role: 'Equipment Leads', userOrgId: 'uo-lead' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  it('acknowledges To Acknowledge -> To Allocate when called by Admin', async () => {
    const res = await service.transitionStage(
      'req-1',
      { stage: 'TO_ALLOCATE' },
      { role: 'ADMIN', userOrgId: 'uo-admin' },
    );
    expect(res.status).toBe('TO_ALLOCATE');
    expect(res.acknowledgedAt).toBeInstanceOf(Date);
    expect(mockPrisma.requestStageHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          requestId: 'req-1',
          organizationId: 'org-1',
          fromStage: 'TO_ACKNOWLEDGE',
          toStage: 'TO_ALLOCATE',
          changedById: 'uo-admin',
          changedByName: 'Alice Admin',
          changedAt: expect.any(Date),
        }),
      }),
    );
  });

  it('allows Technician or Admin to move Allocated -> Under Observation, but blocks Requester', async () => {
    storedRequest.status = 'ALLOCATED';
    storedRequest.workOrderId = 'wo-1'; // allocated requests have a job card

    await expect(
      service.transitionStage(
        'req-1',
        { stage: 'UNDER_OBSERVATION' },
        { role: 'REQUESTER', userOrgId: 'uo-req' },
      ),
    ).rejects.toThrow(ForbiddenException);

    const res = await service.transitionStage(
      'req-1',
      { stage: 'UNDER_OBSERVATION' },
      { role: 'TECHNICIAN', userOrgId: 'uo-tech' },
    );
    expect(res.status).toBe('UNDER_OBSERVATION');
    expect(res.underObservationAt).toBeInstanceOf(Date);
    expect(mockPrisma.requestStageHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          fromStage: 'ALLOCATED',
          toStage: 'UNDER_OBSERVATION',
          changedAt: expect.any(Date),
        }),
      }),
    );
  });

  it('allows Admin to move Under Observation -> Partly Resolved -> Resolved, but blocks Admin from closing directly', async () => {
    storedRequest.status = 'UNDER_OBSERVATION';
    storedRequest.workOrderId = 'wo-1'; // allocated requests have a job card
    storedRequest.requesterId = 'uo-req';

    const partial = await service.transitionStage(
      'req-1',
      { stage: 'PARTIALLY_CLOSED', reason: 'Spares awaited' },
      { role: 'MAINTENANCE MANAGER', userOrgId: 'admin-1' },
    );
    expect(partial.status).toBe('PARTIALLY_CLOSED');
    expect(partial.partiallyClosedAt).toBeInstanceOf(Date);

    // Admin attempts to close directly -> must be rejected because Closed belongs strictly to the Requester
    await expect(
      service.transitionStage(
        'req-1',
        { stage: 'CLOSED' },
        { role: 'ADMIN', userOrgId: 'admin-1' },
      ),
    ).rejects.toThrow('Closed belongs strictly to the Requester');
  });

  it('allows Admin to move request to RESOLVED', async () => {
    storedRequest.status = 'UNDER_OBSERVATION';
    storedRequest.workOrderId = 'wo-1'; // allocated requests have a job card

    const resolved = await service.transitionStage(
      'req-1',
      { stage: 'RESOLVED' },
      { role: 'ADMIN' },
    );
    expect(resolved.status).toBe('RESOLVED');
    expect(resolved.resolvedAt).toBeInstanceOf(Date);
    expect(mockPrisma.requestStageHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          fromStage: 'UNDER_OBSERVATION',
          toStage: 'RESOLVED',
          changedAt: expect.any(Date),
        }),
      }),
    );
  });

  it('allows Requester to Accept a RESOLVED request to CLOSED (final close)', async () => {
    storedRequest.status = 'RESOLVED';
    storedRequest.workOrderId = 'wo-1'; // allocated requests have a job card
    storedRequest.requesterId = 'uo-req';

    const closed = await service.transitionStage(
      'req-1',
      { stage: 'CLOSED' },
      { role: 'REQUESTER', userOrgId: 'uo-req' },
    );
    expect(closed.status).toBe('CLOSED');
    expect(closed.closedAt).toBeInstanceOf(Date);
    expect(mockPrisma.requestStageHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          fromStage: 'RESOLVED',
          toStage: 'CLOSED',
          reason: 'Accepted by Requester (Final close)',
          changedAt: expect.any(Date),
        }),
      }),
    );
  });

  it('at RESOLVED requires a remark when Requester is Not Satisfied and moves back to ALLOCATED', async () => {
    storedRequest.status = 'RESOLVED';
    storedRequest.workOrderId = 'wo-1'; // allocated requests have a job card
    storedRequest.requesterId = 'uo-req';

    // Fails without remark
    await expect(
      service.transitionStage(
        'req-1',
        { stage: 'ALLOCATED', reason: '   ' },
        { role: 'REQUESTER', userOrgId: 'uo-req' },
      ),
    ).rejects.toThrow(BadRequestException);

    // Succeeds with mandatory remark
    const returned = await service.transitionStage(
      'req-1',
      { stage: 'ALLOCATED', reason: 'Pump still makes strange vibration noise' },
      { role: 'REQUESTER', userOrgId: 'uo-req' },
    );
    expect(returned.status).toBe('ALLOCATED');
    expect(mockPrisma.requestStageHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          fromStage: 'RESOLVED',
          toStage: 'ALLOCATED',
          reason: 'Not Satisfied: Pump still makes strange vibration noise',
          changedAt: expect.any(Date),
        }),
      }),
    );
  });

  it('auto-closes overdue RESOLVED requests after configured days (e.g. 7 days)', async () => {
    mockPrisma.setting = {
      findUnique: jest.fn().mockResolvedValue({ value: JSON.stringify(7) }),
    };
    mockPrisma.maintenanceRequest.findMany = jest.fn().mockResolvedValue([
      { id: 'req-overdue', resolvedAt: new Date(Date.now() - 8 * 86400000) },
    ]);
    mockPrisma.maintenanceRequest.update = jest.fn().mockResolvedValue({ id: 'req-overdue', status: 'CLOSED' });

    await service.autoCloseOverdueResolvedRequests('org-1');

    expect(mockPrisma.maintenanceRequest.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'req-overdue' },
        data: expect.objectContaining({
          status: 'CLOSED',
          closedAt: expect.any(Date),
        }),
      }),
    );
    expect(mockPrisma.requestStageHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          fromStage: 'RESOLVED',
          toStage: 'CLOSED',
          changedByName: 'System (Auto-closed)',
          reason: expect.stringContaining('Auto-closed after 7 days'),
        }),
      }),
    );
  });

  it('blocks work stages until the request is allocated (no job card yet)', async () => {
    storedRequest.status = 'TO_ALLOCATE';
    storedRequest.acknowledgedAt = new Date();
    for (const stage of ['UNDER_OBSERVATION', 'PARTIALLY_CLOSED', 'RESOLVED', 'ALLOCATED']) {
      await expect(
        service.transitionStage('req-1', { stage }, { role: 'MAINTENANCE MANAGER', userOrgId: 'admin-1' }),
      ).rejects.toThrow(BadRequestException);
    }
    expect(storedRequest.status).toBe('TO_ALLOCATE');
  });

  it('will not allocate without a technician', async () => {
    storedRequest.status = 'TO_ALLOCATE';
    await expect(service.approve('req-1', {} as any, 'admin-1')).rejects.toThrow(
      'Choose a technician before allocating this request.',
    );
  });

  it('requires a reason to Cancel and allows Requester or Admin', async () => {
    await expect(
      service.transitionStage(
        'req-1',
        { stage: 'CANCELLED', reason: '   ' },
        { role: 'REQUESTER', userOrgId: 'uo-req' },
      ),
    ).rejects.toThrow(BadRequestException);

    const cancelled = await service.transitionStage(
      'req-1',
      { stage: 'CANCELLED', reason: 'Issue resolved on restart' },
      { role: 'REQUESTER', userOrgId: 'uo-req' },
    );
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.cancelledAt).toBeInstanceOf(Date);
    expect(cancelled.cancellationReason).toBe('Issue resolved on restart');
    expect(mockPrisma.requestStageHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          toStage: 'CANCELLED',
          reason: 'Issue resolved on restart',
          changedAt: expect.any(Date),
        }),
      }),
    );
  });

  it('strictly forbids reopening a CLOSED request (repeat fault requires raising new request)', async () => {
    storedRequest.status = 'CLOSED';

    // Requester attempting to reopen
    await expect(
      service.transitionStage(
        'req-1',
        { stage: 'ALLOCATED' },
        { role: 'REQUESTER', userOrgId: 'uo-req' },
      ),
    ).rejects.toThrow('A closed request is finalized and can never be reopened');

    // Admin attempting to reopen
    await expect(
      service.transitionStage(
        'req-1',
        { stage: 'TO_ALLOCATE' },
        { role: 'ADMIN' },
      ),
    ).rejects.toThrow('A closed request is finalized and can never be reopened');
  });

  it('links related request number on create to trace repeat fault history', async () => {
    mockPrisma.maintenanceRequest.findFirst = jest.fn().mockImplementation((args: any) => {
      if (args?.where?.requestNumber) {
        return Promise.resolve({ id: 'req-past-1', requestNumber: 'REQ-GENR-2026-00001' });
      }
      return Promise.resolve(null);
    });

    const newReq = await service.create(
      {
        title: 'Pump leaking again (repeat fault)',
        assetId: 'asset-1',
        condition: 'BREAKDOWN',
        relatedRequestNumber: 'REQ-GENR-2026-00001',
      } as any,
      'uo-req',
      'org-1',
    );

    expect(mockPrisma.maintenanceRequest.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          title: 'Pump leaking again (repeat fault)',
          relatedRequestId: 'req-past-1',
          relatedRequestNumber: 'REQ-GENR-2026-00001',
        }),
      }),
    );
  });
});

function resHistoryCount(mockPrisma: any): number {
  return mockPrisma.requestStageHistory.create.mock.calls.length;
}

