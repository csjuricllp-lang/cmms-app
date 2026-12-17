import {
  BadRequestException,
  ConflictException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { TenancyContext } from '../common/tenancy.context';

describe('UsersService - Security, RBAC, Orphan Safeguards & Concurrency Tests', () => {
  let service: UsersService;
  let mockPrisma: any;

  const ORG_A_ID = 'org-tenant-alpha-111';
  const CURRENT_ADMIN_USER_ID = 'usr-admin-current';
  const TARGET_USER_ID = 'usr-target-member';
  const TARGET_USER_ORG_ID = 'userorg-target-99';

  beforeEach(() => {
    mockPrisma = {
      $transaction: jest.fn(async (cb) => cb(mockPrisma)),
      $queryRaw: jest.fn(),
      userOrganization: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
        create: jest.fn().mockImplementation((args) => Promise.resolve({ id: 'userorg-invited-99', ...args.data, user: { name: 'Invited Tech' }, role: { name: 'Technician' } })),
      },
      user: {
        findUnique: jest.fn(),
        update: jest.fn(),
        create: jest.fn().mockImplementation((args) => Promise.resolve({ id: 'usr-invited-123', ...args.data })),
      },
      role: {
        findFirst: jest.fn(),
      },
      location: {
        findMany: jest.fn(),
      },
      workOrder: {
        count: jest.fn(),
        findMany: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      pMSchedule: {
        count: jest.fn(),
        findMany: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      approvalRecord: {
        count: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      maintenanceRequest: {
        count: jest.fn(),
        findMany: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      asset: {
        count: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      part: {
        count: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      usersOnTeams: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      refreshToken: {
        deleteMany: jest.fn(),
      },
      invitation: {
        count: jest.fn(),
        updateMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn().mockImplementation((args) => Promise.resolve({ id: 'inv-new-id', token: 'mock-token-xyz', expiresAt: new Date(), ...args.data, organization: { name: 'Juric Corp' } })),
        update: jest.fn().mockImplementation((args) => Promise.resolve({ id: 'inv-updated-id', token: 'mock-token-xyz', expiresAt: new Date(), ...args.data, organization: { name: 'Juric Corp' } })),
      },
    };

    const mockMailService = {
      sendInvitationEmail: jest.fn().mockResolvedValue(undefined),
    };

    service = new UsersService(mockPrisma as any, mockMailService as any);

    // Mock TenancyContext in AsyncLocalStorage
    jest.spyOn(TenancyContext, 'organizationId', 'get').mockReturnValue(ORG_A_ID);
    jest.spyOn(TenancyContext, 'userId', 'get').mockReturnValue(CURRENT_ADMIN_USER_ID);

    jest.clearAllMocks();
  });

  describe('updateLocationAccess - Cross-Tenant Security Boundary Enforcement', () => {
    it('should successfully assign locations when all location IDs belong to the authorized organization', async () => {
      const loc1 = 'loc-alpha-main-plant';
      const loc2 = 'loc-alpha-warehouse';

      mockPrisma.userOrganization.findUnique.mockResolvedValue({
        id: 'userorg-1',
        userId: TARGET_USER_ID,
        organizationId: ORG_A_ID,
      });

      mockPrisma.location.findMany.mockResolvedValue([
        { id: loc1 },
        { id: loc2 },
      ]);

      mockPrisma.userOrganization.update.mockResolvedValue({
        id: 'userorg-1',
        locationRefs: [{ id: loc1 }, { id: loc2 }],
      });

      const result = await service.updateLocationAccess(
        TARGET_USER_ID,
        ORG_A_ID,
        [loc1, loc2],
      );

      expect(mockPrisma.location.findMany).toHaveBeenCalledWith({
        where: {
          id: { in: [loc1, loc2] },
          organizationId: ORG_A_ID,
          deletedAt: null,
        },
        select: { id: true },
      });

      expect(mockPrisma.userOrganization.update).toHaveBeenCalled();
      expect(result).toBeDefined();
    });

    it('should REJECT cross-tenant location assignment when an attacker passes a location belonging to another organization', async () => {
      const alphaLoc = 'loc-alpha-plant';
      const bravoLocCrossTenant = 'loc-bravo-confidential-vault';

      mockPrisma.userOrganization.findUnique.mockResolvedValue({
        id: 'userorg-1',
        userId: TARGET_USER_ID,
        organizationId: ORG_A_ID,
      });

      // DB lookup for tenant A returns only the alpha location
      mockPrisma.location.findMany.mockResolvedValue([{ id: alphaLoc }]);

      await expect(
        service.updateLocationAccess(TARGET_USER_ID, ORG_A_ID, [
          alphaLoc,
          bravoLocCrossTenant,
        ]),
      ).rejects.toThrow(BadRequestException);

      expect(mockPrisma.userOrganization.update).not.toHaveBeenCalled();
    });
  });

  describe('update - Self-Demotion & Role Transition Protections', () => {
    it('should PREVENT administrators from editing their own role (Lockout Protection)', async () => {
      // Current logged in admin is attempting to edit their own role
      mockPrisma.userOrganization.findFirst.mockResolvedValue({
        id: 'userorg-admin',
        userId: CURRENT_ADMIN_USER_ID,
        organizationId: ORG_A_ID,
        roleId: 'role-admin-1',
        role: { name: 'Administrator' },
      });

      await expect(
        service.update(CURRENT_ADMIN_USER_ID, {
          roleId: 'role-technician-demote',
        }),
      ).rejects.toThrow(/Administrators cannot change their own role/);

      expect(mockPrisma.userOrganization.update).not.toHaveBeenCalled();
    });

    it('should PREVENT demoting the last active administrator of an organization', async () => {
      mockPrisma.userOrganization.findFirst.mockResolvedValue({
        id: TARGET_USER_ORG_ID,
        userId: TARGET_USER_ID,
        organizationId: ORG_A_ID,
        roleId: 'role-admin-1',
        role: { name: 'Administrator' },
      });

      mockPrisma.role.findFirst.mockResolvedValue({
        id: 'role-tech-2',
        name: 'Technician',
      });

      // Mock only 1 active admin exists in org
      mockPrisma.userOrganization.count.mockResolvedValue(1);

      await expect(
        service.update(TARGET_USER_ID, {
          roleId: 'role-tech-2',
        }),
      ).rejects.toThrow(/last active administrator/);

      expect(mockPrisma.userOrganization.update).not.toHaveBeenCalled();
    });
  });

  describe('update - Concurrency-Safe Seat Limits on Reactivation', () => {
    it('should REJECT reactivating a user when paid seat limits are exhausted', async () => {
      mockPrisma.userOrganization.findFirst.mockResolvedValue({
        id: TARGET_USER_ORG_ID,
        userId: TARGET_USER_ID,
        organizationId: ORG_A_ID,
        user: { isActive: false },
        role: { name: 'Technician' },
      });

      // Subscription allows 5 seats, 5 are active
      mockPrisma.$queryRaw.mockResolvedValue([{ maxUsers: 5 }]);
      mockPrisma.userOrganization.count.mockResolvedValue(5);
      mockPrisma.invitation.count.mockResolvedValue(0);

      await expect(
        service.update(TARGET_USER_ID, {
          isActive: true,
        }),
      ).rejects.toThrow(HttpException);

      expect(mockPrisma.user.update).not.toHaveBeenCalled();
    });

    it('should increment tokenVersion and revoke refresh tokens upon deactivation', async () => {
      mockPrisma.userOrganization.findFirst.mockResolvedValue({
        id: TARGET_USER_ORG_ID,
        userId: TARGET_USER_ID,
        organizationId: ORG_A_ID,
        user: { isActive: true, email: 'deactivated@example.com' },
        role: { name: 'Technician' },
      });

      jest.spyOn(service, 'findOne').mockResolvedValue({ id: TARGET_USER_ID } as any);

      await service.update(TARGET_USER_ID, {
        isActive: false,
        deactivationReason: 'Employee resigned',
      });

      expect(mockPrisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: TARGET_USER_ID },
          data: expect.objectContaining({
            isActive: false,
            deactivationReason: 'Employee resigned',
            tokenVersion: { increment: 1 },
          }),
        }),
      );

      expect(mockPrisma.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: { userId: TARGET_USER_ID },
      });
    });
  });

  describe('remove - Operational Integrity & Orphan Prevention', () => {
    it('should BLOCK removal with 409 Conflict if technician has active open work orders assigned', async () => {
      mockPrisma.userOrganization.findFirst.mockResolvedValue({
        id: TARGET_USER_ORG_ID,
        userId: TARGET_USER_ID,
        organizationId: ORG_A_ID,
        role: { name: 'Technician' },
      });

      // User has 3 open work orders
      mockPrisma.workOrder.count.mockResolvedValue(3);
      mockPrisma.pMSchedule.count.mockResolvedValue(0);
      mockPrisma.approvalRecord.count.mockResolvedValue(0);

      await expect(service.remove(TARGET_USER_ID)).rejects.toThrow(
        ConflictException,
      );

      expect(mockPrisma.userOrganization.update).not.toHaveBeenCalled();
    });

    it('should BLOCK removal with 409 Conflict if user has active PM schedules assigned', async () => {
      mockPrisma.userOrganization.findFirst.mockResolvedValue({
        id: TARGET_USER_ORG_ID,
        userId: TARGET_USER_ID,
        organizationId: ORG_A_ID,
        role: { name: 'Technician' },
      });

      mockPrisma.workOrder.count.mockResolvedValue(0);
      mockPrisma.pMSchedule.count.mockResolvedValue(2); // 2 active schedules
      mockPrisma.approvalRecord.count.mockResolvedValue(0);

      await expect(service.remove(TARGET_USER_ID)).rejects.toThrow(
        ConflictException,
      );

      expect(mockPrisma.userOrganization.update).not.toHaveBeenCalled();
    });

    it('should safely soft-delete UserOrganization without scrambling or mutating global User identity when clean', async () => {
      mockPrisma.userOrganization.findFirst.mockResolvedValue({
        id: TARGET_USER_ORG_ID,
        userId: TARGET_USER_ID,
        organizationId: ORG_A_ID,
        role: { name: 'Technician' },
        user: { email: 'shared.user@multitenant.com' },
      });

      // 0 blocking assignments
      mockPrisma.workOrder.count.mockResolvedValue(0);
      mockPrisma.pMSchedule.count.mockResolvedValue(0);
      mockPrisma.approvalRecord.count.mockResolvedValue(0);

      const res = await service.remove(TARGET_USER_ID);

      expect(res.message).toContain('membership removed successfully');

      // Proves UserOrganization was soft deleted
      expect(mockPrisma.userOrganization.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: TARGET_USER_ORG_ID },
          data: expect.objectContaining({
            deletedAt: expect.any(Date),
          }),
        }),
      );

      // Proves global User identity / email was NEVER scrambled!
      expect(mockPrisma.user.update).not.toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: expect.stringContaining('_deleted_'),
          }),
        }),
      );
    });
  });

  describe('handover & getOperationalSummary - Option A Succession Tests', () => {
    const SUCCESSOR_USER_ID = 'usr-successor-new';
    const SUCCESSOR_ORG_ID = 'userorg-successor-88';
    const OWNER_ROLE_ID = 'role-owner-uuid';

    it('should aggregate operational summary across work orders, PMs, and requests', async () => {
      mockPrisma.userOrganization.findFirst.mockResolvedValue({
        id: TARGET_USER_ORG_ID,
        userId: TARGET_USER_ID,
        user: { id: TARGET_USER_ID, name: 'Alice', email: 'alice@test.com', isActive: true },
        role: { name: 'OWNER' },
        teams: [{ team: { id: 'team-1', name: 'Electrical' } }],
      });

      mockPrisma.workOrder.findMany.mockResolvedValue([
        { id: 'wo-1', title: 'Fix Motor', priority: 'HIGH', status: 'OPEN', createdAt: new Date() },
      ]);
      mockPrisma.pMSchedule.findMany.mockResolvedValue([
        { id: 'pm-1', title: 'Weekly Oil Check', frequency: 'WEEKLY' },
      ]);
      mockPrisma.approvalRecord.count.mockResolvedValue(1);
      mockPrisma.maintenanceRequest.findMany.mockResolvedValue([
        { id: 'req-1', title: 'HVAC Leaking', priority: 'MEDIUM', createdAt: new Date() },
      ]);
      mockPrisma.asset.count.mockResolvedValue(2);
      mockPrisma.part.count.mockResolvedValue(5);

      const summary = await service.getOperationalSummary(TARGET_USER_ID);

      expect(summary.isOwner).toBe(true);
      expect(summary.counts.openWorkOrders).toBe(1);
      expect(summary.counts.activePMSchedules).toBe(1);
      expect(summary.counts.pendingApprovals).toBe(1);
      expect(summary.counts.pendingRequests).toBe(1);
      expect(summary.counts.managedAssets).toBe(2);
      expect(summary.counts.totalActiveTasks).toBe(4);
      expect(summary.teams.length).toBe(1);
    });

    it('should successfully reassign tasks, promote successor to OWNER, and deactivate outgoing owner', async () => {
      // Outgoing owner
      mockPrisma.userOrganization.findFirst
        .mockResolvedValueOnce({
          id: TARGET_USER_ORG_ID,
          userId: TARGET_USER_ID,
          role: { name: 'OWNER' },
          user: { name: 'Old Owner', email: 'old.owner@juric.com' },
          teams: [{ teamId: 'team-1' }],
        })
        // Target successor
        .mockResolvedValueOnce({
          id: SUCCESSOR_ORG_ID,
          userId: SUCCESSOR_USER_ID,
          role: { name: 'Technician' },
          user: { name: 'New Owner', isActive: true },
        });

      mockPrisma.role.findFirst.mockResolvedValue({
        id: OWNER_ROLE_ID,
        name: 'OWNER',
      });

      mockPrisma.usersOnTeams.findUnique.mockResolvedValue(null);

      const res = await service.handover(TARGET_USER_ID, {
        targetUserId: SUCCESSOR_USER_ID,
        transferOwnerRole: true,
        deactivate: true,
        deactivationReason: 'Owner Succession & Retirement',
      });

      expect(res.success).toBe(true);
      expect(res.targetUser?.receivedOwnership).toBe(true);
      expect(res.fromUser.deactivated).toBe(true);

      // Verify work orders reassigned
      expect(mockPrisma.workOrder.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ assignedToId: TARGET_USER_ORG_ID }),
          data: { assignedToId: SUCCESSOR_ORG_ID },
        }),
      );

      // Verify requests reassigned (for requesters & managers)
      expect(mockPrisma.maintenanceRequest.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ requesterId: TARGET_USER_ORG_ID }),
          data: { requesterId: SUCCESSOR_ORG_ID },
        }),
      );

      // Verify successor promoted to OWNER role
      expect(mockPrisma.userOrganization.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: SUCCESSOR_ORG_ID },
          data: { roleId: OWNER_ROLE_ID },
        }),
      );

      // Verify outgoing owner deactivated
      expect(mockPrisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: TARGET_USER_ID },
          data: expect.objectContaining({
            isActive: false,
            deactivationReason: 'Owner Succession & Retirement',
          }),
        }),
      );
    });

    it('should successfully handover tasks to an invited replacement user across any role, issue invitation, and dispatch mail', async () => {
      const DEPARTING_TECH_ID = 'usr-departing-tech';
      const DEPARTING_TECH_ORG_ID = 'userorg-departing-tech-44';
      const INVITE_EMAIL = 'replacement.tech@juric.com';
      const TECH_ROLE_ID = 'role-tech-77';

      mockPrisma.userOrganization.findFirst.mockResolvedValueOnce({
        id: DEPARTING_TECH_ORG_ID,
        userId: DEPARTING_TECH_ID,
        roleId: TECH_ROLE_ID,
        role: { name: 'Technician' },
        user: { name: 'Outgoing Tech', email: 'outgoing.tech@juric.com' },
        teams: [{ teamId: 'team-mechanical' }],
        organization: { name: 'Juric Facilities' },
      });

      // Replacement user doesn't exist yet
      mockPrisma.user.findUnique.mockResolvedValue(null);
      // Replacement userorg doesn't exist yet
      mockPrisma.userOrganization.findFirst.mockResolvedValueOnce(null);

      mockPrisma.usersOnTeams.findUnique.mockResolvedValue(null);

      const res = await service.handover(DEPARTING_TECH_ID, {
        inviteEmail: INVITE_EMAIL,
        inviteName: 'Bob Replacement',
        inviteRoleId: TECH_ROLE_ID,
        deactivate: true,
        deactivationReason: 'Staff turnover replacement',
      });

      expect(res.success).toBe(true);
      expect(res.targetUser?.isInvited).toBe(true);
      expect(res.invitation).toBeDefined();
      expect(res.invitation?.token).toHaveLength(64);
      expect(res.fromUser.deactivated).toBe(true);

      // Verify task reassignment to newly created user organization
      expect(mockPrisma.workOrder.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ assignedToId: DEPARTING_TECH_ORG_ID }),
          data: { assignedToId: 'userorg-invited-99' },
        }),
      );

      // Verify invitation created
      expect(mockPrisma.invitation.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: INVITE_EMAIL,
            roleId: TECH_ROLE_ID,
            status: 'PENDING',
          }),
        }),
      );
    });
  });
});
