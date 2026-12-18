import { resolveMemberAccess } from './constants/app-roles';
import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  NotImplementedException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import * as qrcode from 'qrcode';
import { authenticator } from 'otplib';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import * as bcrypt from 'bcrypt';

import { PrismaService } from '../prisma/prisma.service';
import { OnboardingService } from './onboarding.service';
import { randomUUID } from 'crypto';
import { MailService } from '../mail/mail.service';
import {
  assertOrganizationAccessible,
  organizationAccessError,
} from './org-access';

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
    private prisma: PrismaService,
    private onboardingService: OnboardingService,
    private mailService: MailService,
  ) {}

  /** Wrong passwords allowed before the account is locked for LOCKOUT_MINUTES. */
  private static readonly MAX_FAILED_LOGINS = 5;
  private static readonly LOCKOUT_MINUTES = 15;

  private async recordFailedLogin(user: any, ip: string, userAgent?: string) {
    const attempts = (user.failedLoginAttempts || 0) + 1;
    const lock = attempts >= AuthService.MAX_FAILED_LOGINS;
    await this.prisma.user
      .update({
        where: { id: user.id },
        data: lock
          ? {
              failedLoginAttempts: 0,
              lockedUntil: new Date(
                Date.now() + AuthService.LOCKOUT_MINUTES * 60 * 1000,
              ),
            }
          : { failedLoginAttempts: attempts },
      })
      .catch(() => {});
    await this.prisma.systemAuditLog
      .create({
        data: {
          organizationId: 'SYSTEM',
          actionType: lock ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED',
          targetEntity: 'USER',
          targetId: user.id,
          actorId: user.id,
          ipAddress: ip,
          userAgent: userAgent || null,
          snapshot: { attempts },
        },
      })
      .catch(() => {});
    return lock;
  }

  private async shouldEnforceBilling(): Promise<boolean> {
    const config = await this.prisma.platformConfiguration.findUnique({
      where: { id: 'global' },
      select: { enforceSubscriptionBilling: true },
    });
    return config?.enforceSubscriptionBilling ?? true;
  }

  async login(loginDto: LoginDto, ip: string, userAgent?: string) {
    // --- 1. Validate Credentials ---
    const user: any = await this.usersService.findByEmail(loginDto.email);

    if (user?.lockedUntil && new Date(user.lockedUntil) > new Date()) {
      const minutes = Math.max(
        1,
        Math.ceil((new Date(user.lockedUntil).getTime() - Date.now()) / 60000),
      );
      throw new UnauthorizedException(
        `Too many wrong passwords. This account is locked for ${minutes} more minute${minutes === 1 ? '' : 's'}.`,
      );
    }

    if (!user || !(await bcrypt.compare(loginDto.password, user.password))) {
      if (user) {
        const locked = await this.recordFailedLogin(user, ip, userAgent);
        if (locked) {
          throw new UnauthorizedException(
            `Too many wrong passwords. This account is locked for ${AuthService.LOCKOUT_MINUTES} minutes.`,
          );
        }
      }
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (user.failedLoginAttempts || user.lockedUntil) {
      await this.prisma.user
        .update({
          where: { id: user.id },
          data: { failedLoginAttempts: 0, lockedUntil: null },
        })
        .catch(() => {});
    }

    // Memberships the user was removed from do not count.
    user.organizations = (user.organizations || []).filter(
      (m: any) => !m.deletedAt,
    );
    const enforceBilling = await this.shouldEnforceBilling();

    // --- 2. Tenant Discovery (SaaS Multi-Tenant logic) ---
    let organizationId = loginDto.organizationId;

    // If user didn't provide Org ID, discover it from their memberships
    if (!organizationId) {
      if (!user.organizations || user.organizations.length === 0) {
        throw new UnauthorizedException(
          'Your account is not linked to any active CMMS organization.',
        );
      }
      // Smart select: skip the system/global org, and prefer a company the
      // user can actually use (not suspended, closed or expired).
      const SYSTEM_ORG_ID = '00000000-0000-0000-0000-000000000000';
      const usable = (o: any) =>
        !organizationAccessError(o.organization, {
          systemRole: user.systemRole,
          enforceBilling,
          membershipEndsAt: o.subscriptionEndsAt,
        });
      const realOrg =
        user.organizations.find(
          (o: any) => o.organizationId !== SYSTEM_ORG_ID && usable(o),
        ) ||
        user.organizations.find(
          (o: any) => o.organizationId !== SYSTEM_ORG_ID,
        );
      organizationId = realOrg
        ? realOrg.organizationId
        : user.organizations[0].organizationId;
    }

    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      include: { settings: true },
    });

    if (!organization) {
      await this.auditFailure(
        'TENANT_NOT_FOUND',
        organizationId as string,
        user.id,
        ip,
        userAgent,
      );
      throw new UnauthorizedException('CMMS Organization ID not recognized.');
    }

    const now = new Date();

    // --- 4. Membership Check ---
    const membership = user.organizations.find(
      (org: any) => org.organizationId === organization.id,
    );

    if (!membership) {
      await this.auditFailure(
        'MEMBERSHIP_NOT_FOUND',
        organization.id,
        user.id,
        ip,
        userAgent,
      );
      throw new UnauthorizedException(
        'You do not have permission to access this organization.',
      );
    }

    assertOrganizationAccessible(organization, {
      systemRole: user.systemRole,
      enforceBilling,
      membershipEndsAt: membership.subscriptionEndsAt,
    });

    if (!user.isActive) {
      // Flowchart: Show Appropriate Message (locked etc.) + Audit Log
      await this.auditFailure(
        'ACCOUNT_LOCKED',
        organization.id,
        user.id,
        ip,
        userAgent,
      );
      throw new UnauthorizedException('User account is locked/inactive.');
    }

    // --- 5. 2FA Check (Only enforced if user explicitly enabled 2FA) ---
    if (user.twoFactorEnabled && user.twoFactorSecret) {
      const tempToken = this.jwtService.sign(
        {
          sub: user.id,
          organizationId: organization.id,
          purpose: '2fa_login',
        },
        { expiresIn: '5m' },
      );
      return {
        requires2FA: true,
        tempToken,
      };
    }

    // --- 6. Success: Create secure session / Issue Tokens ---
    return this.createLoginSession(user, membership, organization, ip, userAgent);
  }

  async verifyLogin2FA(
    tempToken: string,
    code: string,
    ip: string,
    userAgent?: string,
  ) {
    let payload: any;
    try {
      payload = this.jwtService.verify(tempToken);
    } catch {
      throw new UnauthorizedException('2FA verification session expired. Please log in again.');
    }

    if (payload.purpose !== '2fa_login' || !payload.sub) {
      throw new UnauthorizedException('Invalid 2FA session token.');
    }

    const user: any = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        organizations: {
          include: {
            organization: { include: { settings: true } },
            role: { include: { permissions: true } },

          },
        },
      },
    });

    if (!user || !user.twoFactorEnabled || !user.twoFactorSecret) {
      throw new UnauthorizedException('2FA is not active on this account or user not found.');
    }

    const isValid = authenticator.verify({
      token: code,
      secret: user.twoFactorSecret,
    });

    if (!isValid) {
      throw new UnauthorizedException('Invalid 2FA code. Please check your authenticator app.');
    }

    const organizationId = payload.organizationId;
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      include: { settings: true },
    });

    if (!organization) {
      throw new UnauthorizedException('CMMS Organization not found.');
    }

    const activeOrgMembership = user.organizations.find(
      (org: any) => org.organizationId === organization.id && !org.deletedAt,
    );
    if (!activeOrgMembership) {
      throw new UnauthorizedException(
        'You do not have permission to access this organization.',
      );
    }
    assertOrganizationAccessible(organization, {
      systemRole: user.systemRole,
      enforceBilling: await this.shouldEnforceBilling(),
      membershipEndsAt: activeOrgMembership.subscriptionEndsAt,
    });

    return this.createLoginSession(user, activeOrgMembership, organization, ip, userAgent);
  }

  private async createLoginSession(
    user: any,
    activeOrgMembership: any,
    organization: any,
    ip: string,
    userAgent?: string,
  ) {
    const payload = this.createTokenPayload(user, activeOrgMembership);

    const accessExpiry = (process.env.JWT_ACCESS_EXPIRY || '7d') as any;
    const refreshExpiry = (process.env.JWT_REFRESH_EXPIRY || '7d') as any;
    const refreshExpiryDays = parseInt(
      process.env.JWT_REFRESH_EXPIRY_DAYS || '7',
      10,
    );

    const tokenId = crypto.randomUUID();
    const accessToken = this.jwtService.sign(payload, {
      expiresIn: accessExpiry,
    });
    const refreshToken = this.jwtService.sign(
      { sub: user.id, jti: tokenId, organizationId: organization.id },
      { expiresIn: refreshExpiry },
    );

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + refreshExpiryDays);

    await this.prisma.refreshToken.create({
      data: {
        id: tokenId,
        token: await bcrypt.hash(refreshToken, 10),
        userId: user.id,
        expiresAt,
      },
    });

    // --- Write Successful Login Audit Log ---
    await this.prisma.auditLog.create({
      data: {
        action: 'USER_LOGIN_SUCCESS',
        model: 'User',
        entityId: user.id,
        userId: user.id,
        organizationId: (organization as any).id,
        ipAddress: ip,
        userAgent: userAgent || null,
      },
    });

    // Update login stats on User record
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        lastLoginAt: new Date(),
        lastLoginIp: ip,
      },
    });

    // --- Return tokens & user context ---
    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        roleName: activeOrgMembership.role?.name,
        systemRole: user.systemRole,
        permissions: payload.permissions,
        organizations: user.organizations.map((org: any) => ({
          id: org.organization.id,
          name: org.organization.name,
          role: org.role?.name,
          hourlyRate:
            org.organizationId === activeOrgMembership.organizationId
              ? org.hourlyRate
              : null,
          skills: org.skills,
          settings: org.notificationSettings,
        })),
      },
      organizationConfig: {
        name: organization.name,
        modules: organization.modules || [],
        plan: organization.plan,
        settings: organization.settings.reduce((acc: any, s: any) => {
          acc[s.key] = s.value;
          return acc;
        }, {}),
      },
    };
  }

  private async auditFailure(
    action: string,
    orgId: string,
    userId: string | null,
    ip: string,
    userAgent?: string,
  ) {
    await this.prisma.auditLog
      .create({
        data: {
          action,
          model: 'Auth',
          entityId: orgId,
          userId: userId,
          organizationId: orgId,
          ipAddress: ip,
          userAgent: userAgent || null,
        },
      })
      .catch(() => {}); // Safety: don't crash the login for an audit-write failure
  }

  private createTokenPayload(user: any, membership: any) {
    // --- 1. Fetch User Role Privileges ---
    const rolePermissions = (membership.role?.permissions || []).map(
      (p: any) => p.key,
    );

    // --- 2. Merge User-Specific Overrides ---
    const userOverrides = membership.customPermissions || [];

    // Combine base role + overrides
    let effectivePermissions = Array.from(
      new Set([...rolePermissions, ...userOverrides]),
    );

    const roleName = (membership.role?.name || '').toUpperCase();
    if (roleName === 'REQUESTER') {
      const essential = ['requests.create', 'requests.read', 'assets.read', 'locations.read', 'dashboard.access'];
      for (const p of essential) {
        if (!effectivePermissions.includes(p)) {
          effectivePermissions.push(p);
        }
      }
    }

    // --- 3. Apply Tenant Feature Flags ---
    // If an organization has certain modules disabled (via featureFlags), we strip those permissions here
    const flags = membership.organization?.featureFlags || {};
    if (flags.disableInventory) {
      effectivePermissions = effectivePermissions.filter(
        (p) => !p.includes('PART') && !p.includes('INVENTORY'),
      );
    }
    if (flags.disableAssets) {
      effectivePermissions = effectivePermissions.filter(
        (p) => !p.includes('ASSET'),
      );
    }

    // --- 4. Apply the member's Admin / Verifier / External flags ---
    const access = resolveMemberAccess(
      roleName,
      membership,
      effectivePermissions as string[],
    );
    effectivePermissions = access.permissions;

    const teamIds = membership.teams?.map((t: any) => t.teamId) || [];
    const locationIds = membership.assignedLocationIds || [];

    return {
      email: user.email,
      sub: user.id,
      userOrgId: membership.id,
      organizationId: membership.organizationId,
      tokenVersion: user.tokenVersion || 0,
      role: membership.role?.name,
      systemRole: user.systemRole,
      permissions: effectivePermissions,
      verifierClasses: access.verifierClasses,
      teamIds,
      locationIds,
      isImpersonation: false,
    };
  }

  // --- NEW: Expose token generation for Impersonation (Super Admin Only) ---
  public generateImpersonationToken(user: any, membership: any) {
    const payload = this.createTokenPayload(user, membership);
    payload.isImpersonation = true;

    const accessExpiry = (process.env.JWT_ACCESS_EXPIRY || '7d') as any;
    const refreshExpiry = (process.env.JWT_REFRESH_EXPIRY || '7d') as any;

    const accessToken = this.jwtService.sign(payload, {
      expiresIn: accessExpiry,
    });
    const refreshToken = this.jwtService.sign(
      {
        sub: user.id,
        organizationId: membership.organizationId,
        isImpersonation: true,
      },
      { expiresIn: refreshExpiry },
    );

    return { accessToken, refreshToken, payload };
  }

  async switchOrganization(
    userId: string,
    targetOrgId: string,
    oldRefreshToken?: string,
  ) {
    const user: any = await this.usersService.findOne(userId);
    const membership = user.organizations.find(
      (org: any) => org.organizationId === targetOrgId && !org.deletedAt,
    );

    if (!membership) {
      throw new UnauthorizedException(
        'User does not belong to this organization.',
      );
    }

    const now = new Date();
    const enforceBilling = await this.shouldEnforceBilling();

    // Validate target organization subscription
    if (
      enforceBilling &&
      membership.organization.subscriptionEndsAt &&
      membership.organization.subscriptionEndsAt < now
    ) {
      throw new UnauthorizedException(
        'Target tenant subscription has expired.',
      );
    }

    // Validate user subscription in target organization
    if (
      enforceBilling &&
      membership.subscriptionEndsAt &&
      membership.subscriptionEndsAt < now
    ) {
      throw new UnauthorizedException(
        'Your individual user subscription in this tenant has expired.',
      );
    }

    if (!user.isActive) {
      throw new UnauthorizedException('User account is suspended.');
    }

    assertOrganizationAccessible(membership.organization, {
      systemRole: user.systemRole,
    });

    // Revoke previous refresh token on organization switch if provided
    if (oldRefreshToken) {
      try {
        const oldPayload = this.jwtService.verify(oldRefreshToken);
        if (oldPayload.jti) {
          await this.prisma.refreshToken
            .delete({
              where: { id: oldPayload.jti },
            })
            .catch(() => {});
        }
      } catch (e) {
        // Ignore stale/invalid token errors on rotation
      }
    }

    const payload = this.createTokenPayload(user, membership);
    const accessExpiry = (process.env.JWT_ACCESS_EXPIRY || '7d') as any;
    const refreshExpiry = (process.env.JWT_REFRESH_EXPIRY || '7d') as any;
    const refreshExpiryDays = parseInt(
      process.env.JWT_REFRESH_EXPIRY_DAYS || '7',
      10,
    );

    const tokenId = randomUUID();
    const accessToken = this.jwtService.sign(payload, {
      expiresIn: accessExpiry,
    });
    const refreshToken = this.jwtService.sign(
      { sub: user.id, jti: tokenId, organizationId: membership.organizationId },
      { expiresIn: refreshExpiry },
    );

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + refreshExpiryDays);

    await this.prisma.refreshToken.create({
      data: {
        id: tokenId,
        token: await bcrypt.hash(refreshToken, 10),
        userId: user.id,
        expiresAt,
      },
    });

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
    };
  }

  async refresh(oldRefreshToken: string) {
    try {
      const payload = this.jwtService.verify(oldRefreshToken);
      const userId = payload.sub;
      const tokenId = payload.jti;
      const refreshOrganizationId: string | undefined = payload.organizationId;

      const user: any = await (this.usersService as any).findOne(userId);
      if (!user || !user.isActive) {
        throw new UnauthorizedException();
      }

      const now = new Date();

      // Async cleanup of expired tokens (non-blocking)
      this.prisma.refreshToken
        .deleteMany({
          where: { userId: user.id, expiresAt: { lte: now } },
        })
        .catch(() => {});

      let isValid = false;
      const targetTokenId = tokenId;

      if (tokenId) {
        // M1 FIX: O(1) direct lookup by tokenId jti
        const storedToken = await this.prisma.refreshToken.findUnique({
          where: { id: tokenId },
        });

        if (
          storedToken &&
          storedToken.userId === user.id &&
          storedToken.expiresAt > now &&
          (await bcrypt.compare(oldRefreshToken, storedToken.token))
        ) {
          isValid = true;
          await this.prisma.refreshToken.delete({
            where: { id: storedToken.id },
          });
        }
      } else {
        // Fallback for legacy tokens issued before jti fix
        const storedTokens = await this.prisma.refreshToken.findMany({
          where: { userId: user.id },
        });
        for (const t of storedTokens) {
          if (
            t.expiresAt > now &&
            (await bcrypt.compare(oldRefreshToken, t.token))
          ) {
            isValid = true;
            await this.prisma.refreshToken.delete({ where: { id: t.id } });
            break;
          }
        }
      }

      if (!isValid) throw new UnauthorizedException();

      // Restore the organization context from the refresh token payload.
      // Falls back to first org for tokens issued before this fix was deployed.
      const liveMemberships = (user.organizations || []).filter(
        (o: any) => !o.deletedAt,
      );
      const membership = refreshOrganizationId
        ? (liveMemberships.find(
            (o: any) => o.organizationId === refreshOrganizationId,
          ) ?? liveMemberships[0])
        : liveMemberships[0];

      if (!membership) {
        throw new UnauthorizedException(
          'User is not assigned to any organization.',
        );
      }

      const enforceBilling = await this.shouldEnforceBilling();

      if (
        enforceBilling &&
        membership.organization.subscriptionEndsAt &&
        membership.organization.subscriptionEndsAt < now
      ) {
        throw new UnauthorizedException('Tenant subscription has expired.');
      }

      // Validate individual user subscription
      if (
        enforceBilling &&
        membership.subscriptionEndsAt &&
        membership.subscriptionEndsAt < now
      ) {
        throw new UnauthorizedException('Your user subscription has expired.');
      }

      // Suspended or closed companies cannot refresh their way back in
      // (impersonated sessions are the platform admin looking in).
      if (!payload.sessionId) {
        const orgBlock = organizationAccessError(membership.organization, {
          systemRole: user.systemRole,
        });
        if (orgBlock) throw new UnauthorizedException(orgBlock);
      }

      // Check impersonation status if present
      if (payload.sessionId) {
        const impersonationSession =
          await this.prisma.impersonationSession.findUnique({
            where: { id: payload.sessionId },
          });
        if (!impersonationSession || impersonationSession.endedAt) {
          throw new UnauthorizedException('Impersonation session has ended.');
        }
      }

      const newPayload = this.createTokenPayload(user, membership) as any;
      if (payload.isImpersonation) {
        newPayload.isImpersonation = true;
        newPayload.sessionId = payload.sessionId;
        newPayload.impersonatedBy = payload.impersonatedBy;
      }

      const accessExpiry = (process.env.JWT_ACCESS_EXPIRY || '7d') as any;
      const refreshExpiry = (process.env.JWT_REFRESH_EXPIRY || '7d') as any;
      const refreshExpiryDays = parseInt(
        process.env.JWT_REFRESH_EXPIRY_DAYS || '7',
        10,
      );

      const accessToken = this.jwtService.sign(newPayload, {
        expiresIn: accessExpiry,
      });

      const newRefreshPayload: any = {
        sub: user.id,
        organizationId: membership.organizationId,
      };
      if (payload.isImpersonation) {
        newRefreshPayload.isImpersonation = true;
        newRefreshPayload.sessionId = payload.sessionId;
        newRefreshPayload.impersonatedBy = payload.impersonatedBy;
      }

      const newRefreshToken = this.jwtService.sign(newRefreshPayload, {
        expiresIn: refreshExpiry,
      });

      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + refreshExpiryDays);

      await this.prisma.refreshToken.create({
        data: {
          token: await bcrypt.hash(newRefreshToken, 10),
          userId: user.id,
          expiresAt,
        },
      });

      return {
        access_token: accessToken,
        refresh_token: newRefreshToken,
      };
    } catch (e) {
      // Keep a specific reason (e.g. company suspended) so the login page can show it.
      if (
        e instanceof UnauthorizedException &&
        e.message &&
        e.message !== 'Unauthorized'
      ) {
        throw e;
      }
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  async generateTokensForUser(user: any) {
    // Fetch full user with organizations/memberships to generate payload
    const dbUser = await this.prisma.user.findUnique({
      where: { id: user.id },
      include: {
        organizations: {
          include: {
            organization: true,
            role: {
              include: {
                permissions: true,
              },
            },
          },
        },
      },
    });

    if (!dbUser || dbUser.organizations.length === 0) {
      throw new UnauthorizedException(
        'User is not linked to any organization.',
      );
    }

    const membership = dbUser.organizations[0];
    const payload = this.createTokenPayload(dbUser, membership);

    const accessExpiry = (process.env.JWT_ACCESS_EXPIRY || '7d') as any;
    const refreshExpiry = (process.env.JWT_REFRESH_EXPIRY || '7d') as any;
    const refreshExpiryDays = parseInt(
      process.env.JWT_REFRESH_EXPIRY_DAYS || '7',
      10,
    );

    const accessToken = this.jwtService.sign(payload, {
      expiresIn: accessExpiry,
    });
    const refreshToken = this.jwtService.sign(
      { sub: dbUser.id },
      { expiresIn: refreshExpiry },
    );

    const expiresAt = new Date();
    const hash = await bcrypt.hash(refreshToken, 10);
    expiresAt.setDate(expiresAt.getDate() + refreshExpiryDays);

    await this.prisma.refreshToken.create({
      data: {
        token: hash,
        userId: dbUser.id,
        expiresAt,
      },
    });

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
    };
  }

  async logout(userId: string, refreshToken?: string) {
    if (refreshToken) {
      try {
        const payload = this.jwtService.verify(refreshToken);
        if (payload.jti) {
          // M2 FIX: Revoke only the current device's session token
          await this.prisma.refreshToken
            .delete({
              where: { id: payload.jti },
            })
            .catch(() => {});
          return;
        }
      } catch (e) {
        // Token verification error; fall back to revoking active tokens
      }
    }

    // Revoke all tokens for the user if no specific session token provided
    await this.prisma.refreshToken.deleteMany({
      where: { userId },
    });
  }

  async register(data: RegisterDto) {
    // The platform admin can close sign-up of new companies in the Control Center.
    const platform = await this.prisma.platformConfiguration.findUnique({
      where: { id: 'global' },
      select: { allowPublicRegistration: true },
    });
    if (platform && platform.allowPublicRegistration === false) {
      throw new ForbiddenException(
        'New company sign-ups are closed. Please contact us to get an account.',
      );
    }

    const existingUser = await this.usersService.findByEmail(data.email);
    if (existingUser)
      throw new ConflictException(
        'Identity already registered in CMMS network.',
      );

    const enforceBilling = await this.shouldEnforceBilling();
    const assignedPlan = enforceBilling ? 'FREE' : 'ENTERPRISE';

    return this.prisma.$transaction(
      async (tx: any) => {
        // 1. Create Organization (Tenant)
        const organization = await tx.organization.create({
          data: {
            name: data.companyName,
            teamSize: data.teamSize,
            plan: assignedPlan,
            subscriptionEndsAt: enforceBilling
              ? null
              : new Date(new Date().setFullYear(new Date().getFullYear() + 10)),
          },
        });

        // 2. Create Default 'OWNER' Role for this tenant
        const ownerRole = await tx.role.create({
          data: {
            name: 'OWNER',
            description: 'Full Administrative Authority',
            isSystem: true,
            organizationId: organization.id,
          },
        });

        // 3. Initialize Industrial Defaults (SAAS Provisioning)
        await this.onboardingService.initializeOrganization(
          organization.id,
          tx,
        );

        // 4. Create User Account
        const hashedPassword = await bcrypt.hash(data.password, 10);
        const user = await tx.user.create({
          data: {
            email: data.email,
            password: hashedPassword,
            firstName: data.firstName,
            lastName: data.lastName,
            name: `${data.firstName} ${data.lastName}`,
            phone: data.phone,
            isActive: true,
          },
        });

        // 4. Link User to Organization
        const membership = await tx.userOrganization.create({
          data: {
            userId: user.id,
            organizationId: organization.id,
            roleId: ownerRole.id,
          },
          include: {
            organization: true,
            role: {
              include: {
                permissions: true,
              },
            },
          },
        });

        // 5. Audit Log Entry
        await tx.auditLog.create({
          data: {
            action: 'USER_REGISTERED',
            model: 'User',
            entityId: user.id,
            userId: user.id,
            organizationId: organization.id,
          },
        });

        // 6. Generate Session Tokens
        const payload = this.createTokenPayload(user, membership);
        const accessToken = this.jwtService.sign(payload, {
          expiresIn: (process.env.JWT_ACCESS_EXPIRY || '7d') as any,
        });

        return {
          accessToken,
          user: {
            id: user.id,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            name: user.name,
            roleName: 'OWNER',
          },
          organization: {
            id: organization.id,
            name: organization.name,
        modules: organization.modules || [],
          },
        };
      },
      { timeout: 30000 },
    );
  }

  async registerOpen(data: import('./dto/register.dto').OpenRegisterDto) {
    const existingUser = await this.usersService.findByEmail(data.email);
    if (existingUser)
      throw new ConflictException(
        'Identity already registered in CMMS network.',
      );

    return this.prisma.$transaction(
      async (tx: any) => {
        // 1. Verify Organization Exists
        const organization = await tx.organization.findUnique({
          where: { id: data.organizationId },
        });
        if (!organization) {
          throw new UnauthorizedException('Organization not found.');
        }
        assertOrganizationAccessible(organization);

        // 2. Find Requested Role
        const role = await tx.role.findFirst({
          where: {
            organizationId: organization.id,
            name: {
              equals: data.roleName,
              mode: 'insensitive',
            },
          },
        });

        if (!role) {
          throw new UnauthorizedException(
            `Role '${data.roleName}' not found in this organization.`,
          );
        }

        // 3. Create User Account
        const hashedPassword = await bcrypt.hash(data.password, 10);
        const user = await tx.user.create({
          data: {
            email: data.email,
            password: hashedPassword,
            firstName: data.firstName,
            lastName: data.lastName,
            name: `${data.firstName} ${data.lastName}`,
            phone: data.phone,
            isActive: true,
          },
        });

        // 4. Link User to Organization
        const membership = await tx.userOrganization.create({
          data: {
            userId: user.id,
            organizationId: organization.id,
            roleId: role.id,
          },
          include: {
            organization: true,
            role: {
              include: {
                permissions: true,
              },
            },
          },
        });

        // 5. Audit Log Entry
        await tx.auditLog.create({
          data: {
            action: 'USER_REGISTERED_OPEN',
            model: 'User',
            entityId: user.id,
            userId: user.id,
            organizationId: organization.id,
          },
        });

        // 6. Generate Session Tokens
        const payload = this.createTokenPayload(user, membership);
        const accessToken = this.jwtService.sign(payload, {
          expiresIn: (process.env.JWT_ACCESS_EXPIRY || '7d') as any,
        });

        return {
          accessToken,
          user: {
            id: user.id,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            name: user.name,
            roleName: role.name,
          },
          organization: {
            id: organization.id,
            name: organization.name,
        modules: organization.modules || [],
          },
        };
      },
      { timeout: 30000 },
    );
  }

  async forgotPassword(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      // Don't leak that the user doesn't exist
      return null;
    }

    const resetToken = randomUUID();
    const resetExpires = new Date();
    resetExpires.setHours(resetExpires.getHours() + 1); // 1 hour from now

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        resetPasswordToken: resetToken,
        resetPasswordExpires: resetExpires,
      },
    });

    // The public endpoint discards this; the support desk uses the link when email is down.
    return this.mailService.sendPasswordResetEmail(user.email, resetToken);
  }

  async resetPassword(token: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({
      where: { resetPasswordToken: token },
    });

    if (!user) {
      throw new UnauthorizedException(
        'Invalid or expired password reset token.',
      );
    }

    if (!user.resetPasswordExpires || user.resetPasswordExpires < new Date()) {
      throw new UnauthorizedException(
        'Invalid or expired password reset token.',
      );
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        resetPasswordToken: null,
        resetPasswordExpires: null,
      },
    });
  }

  async generate2FASecret(userId: string, email: string) {
    const secret = authenticator.generateSecret();
    const otpauthUrl = authenticator.keyuri(email, 'CMMS-App', secret);

    await this.prisma.user.update({
      where: { id: userId },
      data: { twoFactorSecret: secret },
    });

    const qrCodeDataUrl = await qrcode.toDataURL(otpauthUrl);
    return {
      secret,
      qrCodeDataUrl,
    };
  }

  async verify2FAAndEnable(userId: string, token: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.twoFactorSecret) {
      throw new BadRequestException('2FA setup not initialized.');
    }

    const isValid = authenticator.verify({
      token,
      secret: user.twoFactorSecret,
    });

    if (!isValid) {
      throw new UnauthorizedException('Invalid 2FA code.');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { twoFactorEnabled: true },
    });

    return { success: true, message: '2FA setup successful.' };
  }

  async disable2FA(userId: string, token: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.twoFactorEnabled || !user.twoFactorSecret) {
      throw new BadRequestException('2FA is not enabled for this user.');
    }

    const isValid = authenticator.verify({
      token,
      secret: user.twoFactorSecret,
    });

    if (!isValid) {
      throw new BadRequestException('Invalid authentication code.');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        twoFactorEnabled: false,
        twoFactorSecret: null,
      },
    });

    return { success: true, message: '2FA disabled successfully.' };
  }

  async findById(userId: string, organizationId?: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: organizationId
        ? {
            organizations: {
              where: { organizationId, deletedAt: null },
              select: {
                id: true,
                organizationId: true,
                role: { select: { name: true } },
              },
            },
          }
        : undefined,
    });
    if (!user) return null;
    const activeMembership = (user as any).organizations?.[0];
    return {
      ...user,
      ...(activeMembership && {
        roleName: activeMembership.role?.name || undefined,
      }),
    };
  }

  async getOrganizationDetails(orgId?: string) {
    if (!orgId) return null;
    return this.prisma.organization.findUnique({
      where: { id: orgId },
      select: {
        id: true,
        name: true,
        plan: true,
        status: true,
        modules: true,
        defaultCurrency: true,
      },
    });
  }
}
