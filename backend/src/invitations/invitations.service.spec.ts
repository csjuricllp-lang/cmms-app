import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InvitationsService } from './invitations.service';

describe('InvitationsService - Comprehensive Lifecycle, Auth, Replay & Concurrency Tests', () => {
  let service: InvitationsService;
  let mockPrisma: any;
  let mockMailService: any;

  const ORG_ID = 'org-alpha-123';
  const INVITER_ID = 'usr-admin-999';
  const INVITE_EMAIL = 'technician@example.com';
  const ROLE_ID = 'role-tech-555';

  beforeEach(() => {
    mockPrisma = {
      $transaction: jest.fn(async (cb) => cb(mockPrisma)),
      $queryRaw: jest.fn(),
      organizationSubscription: {
        findUnique: jest.fn(),
      },
      role: {
        findFirst: jest.fn().mockResolvedValue({ id: 'role-1', name: 'Technician' }),
      },
      userOrganization: {
        count: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      invitation: {
        count: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      usersOnTeams: {
        deleteMany: jest.fn(),
        createMany: jest.fn(),
      },
    };

    mockMailService = {
      sendInvitationEmail: jest.fn().mockResolvedValue(true),
    };

    service = new InvitationsService(mockPrisma as any, mockMailService as any);
    jest.clearAllMocks();
  });

  describe('1. Invitation Lifecycle & 48-Hour TTL', () => {
    it('should create an invitation with exactly 48-hour expiration TTL and send email', async () => {
      mockPrisma.$queryRaw.mockResolvedValue([{ maxUsers: 10 }]);
      mockPrisma.userOrganization.count.mockResolvedValue(2);
      mockPrisma.invitation.count.mockResolvedValue(1);
      mockPrisma.userOrganization.findFirst.mockResolvedValue(null);
      mockPrisma.invitation.findFirst.mockResolvedValue(null);

      const before = Date.now();
      mockPrisma.invitation.create.mockImplementation(({ data }) => ({
        id: 'inv-123',
        ...data,
        organization: { name: 'Alpha Org' },
      }));

      const result = await service.invite(
        {
          email: INVITE_EMAIL,
          roleId: ROLE_ID,
          name: 'Bob Tech',
        },
        INVITER_ID,
        ORG_ID,
      );

      const after = Date.now();
      expect(result.token).toBeDefined();
      expect(result.expiresAt).toBeDefined();

      const ttlMs = new Date(result.expiresAt).getTime() - before;
      const expected48hMs = 48 * 60 * 60 * 1000;
      // Allow 5 second threshold for execution time
      expect(ttlMs).toBeGreaterThanOrEqual(expected48hMs - 5000);
      expect(ttlMs).toBeLessThanOrEqual(expected48hMs + 5000);

      expect(mockMailService.sendInvitationEmail).toHaveBeenCalledWith(
        INVITE_EMAIL,
        result.token,
        'Alpha Org',
      );
    });

    it('should refresh and rotate token on duplicate pending invitations instead of accumulating duplicates', async () => {
      mockPrisma.$queryRaw.mockResolvedValue([{ maxUsers: 10 }]);
      mockPrisma.userOrganization.count.mockResolvedValue(2);
      mockPrisma.invitation.count.mockResolvedValue(1);
      mockPrisma.userOrganization.findFirst.mockResolvedValue(null);

      const existingPending = {
        id: 'inv-existing-1',
        email: INVITE_EMAIL,
        status: 'PENDING',
        token: 'old-token-abc',
        roleId: ROLE_ID,
      };
      mockPrisma.invitation.findFirst.mockResolvedValue(existingPending);
      mockPrisma.invitation.update.mockResolvedValue({
        ...existingPending,
        token: 'new-token-xyz',
        expiresAt: new Date(Date.now() + 48 * 3600 * 1000),
        organization: { name: 'Alpha Org' },
      });

      const result = await service.invite(
        {
          email: INVITE_EMAIL,
          roleId: ROLE_ID,
        },
        INVITER_ID,
        ORG_ID,
      );

      // Verify update was called instead of create
      expect(mockPrisma.invitation.update).toHaveBeenCalled();
      expect(mockPrisma.invitation.create).not.toHaveBeenCalled();
      expect(mockMailService.sendInvitationEmail).toHaveBeenCalled();
    });
  });

  describe('2. Resend Operation & Token Rotation', () => {
    it('should reset expiration to 48 hours and rotate token on resend', async () => {
      mockPrisma.$queryRaw.mockResolvedValue([{ maxUsers: 10 }]);
      mockPrisma.userOrganization.count.mockResolvedValue(2);
      mockPrisma.invitation.count.mockResolvedValue(0);

      const expiredInvite = {
        id: 'inv-expired-1',
        email: INVITE_EMAIL,
        organizationId: ORG_ID,
        status: 'PENDING',
        expiresAt: new Date(Date.now() - 1000), // expired
        organization: { name: 'Alpha Org' },
      };

      mockPrisma.invitation.findFirst.mockResolvedValue(expiredInvite);
      mockPrisma.invitation.update.mockImplementation(({ data }) => ({
        ...expiredInvite,
        ...data,
      }));

      const res = await service.resend('inv-expired-1', ORG_ID);

      expect(res.message).toContain('Expiration clock reset to 48 hours');
      expect(mockPrisma.invitation.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'inv-expired-1' },
          data: expect.objectContaining({
            status: 'PENDING',
          }),
        }),
      );
      expect(mockMailService.sendInvitationEmail).toHaveBeenCalled();
    });

    it('should REJECT resending an already accepted invitation', async () => {
      const acceptedInvite = {
        id: 'inv-accepted-1',
        email: INVITE_EMAIL,
        organizationId: ORG_ID,
        status: 'ACCEPTED',
      };

      mockPrisma.invitation.findFirst.mockResolvedValue(acceptedInvite);

      await expect(service.resend('inv-accepted-1', ORG_ID)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('3. Replay Protection & Invitation Acceptance Validation', () => {
    it('should REJECT invitation acceptance if invitation has already been accepted (Replay Protection)', async () => {
      mockPrisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-replay-1',
        token: 'token-replay-123',
        status: 'ACCEPTED',
        expiresAt: new Date(Date.now() + 86400000),
      });

      await expect(
        service.accept({
          token: 'token-replay-123',
          password: 'Password123!',
          name: 'Tech User',
        }),
      ).rejects.toThrow(/already been accepted/);
    });

    it('should REJECT invitation acceptance if invitation was revoked by administrator', async () => {
      mockPrisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-revoked-1',
        token: 'token-revoked-123',
        status: 'REVOKED',
        expiresAt: new Date(Date.now() + 86400000),
      });

      await expect(
        service.accept({
          token: 'token-revoked-123',
          password: 'Password123!',
          name: 'Tech User',
        }),
      ).rejects.toThrow(/has been revoked/);
    });

    it('should REJECT invitation acceptance if token has expired after 48 hours', async () => {
      mockPrisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-expired-1',
        token: 'token-expired-123',
        status: 'PENDING',
        expiresAt: new Date(Date.now() - 3600000), // Expired 1 hour ago
      });

      await expect(
        service.accept({
          token: 'token-expired-123',
          password: 'Password123!',
          name: 'Tech User',
        }),
      ).rejects.toThrow(/expired invitation token/);
    });
  });

  describe('4. Concurrency-Safe Seat Limit Enforcement', () => {
    it('should REJECT invitation when active seats + pending invites reach subscription maxUsers', async () => {
      // Mock subscription allowance = 3 seats
      mockPrisma.$queryRaw.mockResolvedValue([{ maxUsers: 3 }]);
      mockPrisma.userOrganization.count.mockResolvedValue(2); // 2 active
      mockPrisma.invitation.count.mockResolvedValue(1); // 1 pending -> Total 3 (limit reached!)

      await expect(
        service.invite(
          {
            email: 'over_quota@example.com',
            roleId: ROLE_ID,
          },
          INVITER_ID,
          ORG_ID,
        ),
      ).rejects.toThrow(HttpException);

      expect(mockPrisma.invitation.create).not.toHaveBeenCalled();
    });

    it('should REJECT invitation acceptance if seat quota was exhausted by another concurrent user', async () => {
      mockPrisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-concurrent-1',
        token: 'token-concurrent-123',
        organizationId: ORG_ID,
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 86400000),
        roleId: ROLE_ID,
      });

      // Simultaneous request consumed final seat:
      mockPrisma.$queryRaw.mockResolvedValue([{ maxUsers: 5 }]);
      mockPrisma.userOrganization.count.mockResolvedValue(5); // Now fully occupied!
      mockPrisma.invitation.count.mockResolvedValue(0);

      await expect(
        service.accept({
          token: 'token-concurrent-123',
          password: 'Password123!',
          name: 'Concurrent User',
        }),
      ).rejects.toThrow(HttpException);
    });
  });

  describe('5. Membership Resurrection for Rejoining Employees', () => {
    it('should resurrect soft-deleted UserOrganization membership instead of violating unique constraint', async () => {
      mockPrisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-resurrect-1',
        token: 'token-resurrect-123',
        email: 'rejoining@example.com',
        organizationId: ORG_ID,
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 86400000),
        roleId: ROLE_ID,
      });

      mockPrisma.$queryRaw.mockResolvedValue([{ maxUsers: 10 }]);
      mockPrisma.userOrganization.count.mockResolvedValue(2);
      mockPrisma.invitation.count.mockResolvedValue(0);

      const existingUser = {
        id: 'usr-rejoining-1',
        email: 'rejoining@example.com',
        password: '$2b$10$HASHEDPASSWORD...', // valid hash
      };
      mockPrisma.user.findUnique.mockResolvedValue(existingUser);

      // Existing soft-deleted membership from previous employment
      const softDeletedMembership = {
        id: 'userorg-old-99',
        userId: 'usr-rejoining-1',
        organizationId: ORG_ID,
        deletedAt: new Date('2026-01-01'),
      };
      mockPrisma.userOrganization.findFirst.mockResolvedValue(
        softDeletedMembership,
      );

      // Mock bcrypt password match
      jest.spyOn(require('bcrypt'), 'compare').mockResolvedValue(true as never);

      mockPrisma.userOrganization.update.mockResolvedValue({
        ...softDeletedMembership,
        deletedAt: null,
      });

      const res = await service.accept({
        token: 'token-resurrect-123',
        password: 'ValidPassword123!',
        name: 'Rejoining Worker',
      });

      expect(res.message).toContain('Account activated');
      // Proves resurrection pattern: update deletedAt = null called instead of create
      expect(mockPrisma.userOrganization.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'userorg-old-99' },
          data: expect.objectContaining({
            deletedAt: null,
            roleId: ROLE_ID,
          }),
        }),
      );
      expect(mockPrisma.userOrganization.create).not.toHaveBeenCalled();

      // Proves audit record retained: Invitation marked ACCEPTED instead of deleted
      expect(mockPrisma.invitation.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'inv-resurrect-1' },
          data: expect.objectContaining({
            status: 'ACCEPTED',
          }),
        }),
      );
    });
  });
});
