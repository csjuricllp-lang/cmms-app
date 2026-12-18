import { resolveMemberAccess } from './constants/app-roles';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { UsersService } from '../users/users.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  organizationAccessError,
  shouldEnforceBillingCached,
} from './org-access';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private usersService: UsersService,
    private prisma: PrismaService,
  ) {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error(
        'JWT_SECRET environment variable is not set. Refusing to start.',
      );
    }
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        ExtractJwt.fromUrlQueryParameter('token'),
        (req: any) => req?.cookies?.token || req?.cookies?.jwt || req?.cookies?.accessToken || null,
      ]),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  async validate(payload: any) {
    if (payload.isImpersonation) {
      const session = await this.prisma.impersonationSession.findUnique({
        where: { id: payload.sessionId },
      });

      if (!session || session.endedAt) {
        throw new UnauthorizedException(
          'Impersonation session has ended or is invalid.',
        );
      }
      // Only the platform admin who started the session may use it, and only
      // while they still hold a system role.
      const adminId = payload.impersonatedBy || payload.sub;
      const admin = await this.prisma.user.findUnique({
        where: { id: adminId },
        select: { systemRole: true, isActive: true, deletedAt: true },
      });
      if (
        session.systemAdminUserId !== adminId ||
        !admin ||
        admin.systemRole === 'NONE' ||
        !admin.isActive ||
        admin.deletedAt
      ) {
        throw new UnauthorizedException('Impersonation session is not valid.');
      }
    }

    // Company-level session (the admin themselves, looking into a company).
    // A user-level session (sub = the user) falls through and resolves that
    // user's real role and permissions below.
    if (payload.isImpersonation && (!payload.impersonatedBy || payload.impersonatedBy === payload.sub)) {
      return {
        id: payload.sub,
        userId: payload.sub,
        email: payload.email || 'impersonator@system',
        userOrgId: 'impersonation-dummy-org-id',
        role: 'OWNER',
        permissions: ['ALL'],
        teamIds: [],
        organizationId: payload.organizationId,
        locationIds: [],
        isImpersonation: true,
      };
    }

    const result = await this.usersService.findWithOrganization(
      payload.sub,
      payload.organizationId,
    );
    if (!result) {
      throw new UnauthorizedException(
        'User not found or does not belong to organization.',
      );
    }

    const user = result;
    const userOrg = result.userOrg;

    // A user-level impersonation token stops working the moment its session ends.
    if (payload.sessionId) {
      const session = await this.prisma.impersonationSession.findUnique({
        where: { id: payload.sessionId },
        select: { endedAt: true },
      });
      if (!session || session.endedAt) {
        throw new UnauthorizedException('Impersonation session has ended.');
      }
    }

    if (user.tokenVersion !== payload.tokenVersion) {
      throw new UnauthorizedException('Session has been revoked.');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedException('Account is locked.');
    }

    if (!user.isActive || user.deletedAt) {
      throw new UnauthorizedException('User account is deactivated or deleted');
    }

    // Suspended, closed or expired companies are cut off on the next request.
    // Impersonated sessions are the platform admin looking in, so they pass.
    if (!payload.sessionId) {
      const orgBlock = organizationAccessError(userOrg.organization, {
        systemRole: user.systemRole,
        enforceBilling: await shouldEnforceBillingCached(this.prisma),
        membershipEndsAt: (userOrg as any).subscriptionEndsAt,
      });
      if (orgBlock) throw new UnauthorizedException(orgBlock);
    }

    const rolePermissions =
      userOrg.role?.permissions?.map((p: any) => p.key || p) || [];
    const customPermissions = userOrg.customPermissions || [];
    const roleName = (userOrg.role?.name || '').toUpperCase();
    const access = resolveMemberAccess(
      roleName,
      userOrg,
      Array.from(new Set([...rolePermissions, ...customPermissions])),
    );
    const permissions: any[] = access.permissions;

    // Ensure Owner and Super Admin roles always have ALL permissions
    if (
      result.systemRole === 'SUPER_ADMIN' ||
      roleName === 'OWNER' ||
      roleName === 'ADMIN' ||
      roleName === 'ADMINISTRATOR' ||
      roleName === 'SUPER_ADMIN' ||
      roleName === 'SYSTEM_ADMIN' ||
      roleName === 'SYSTEM_ADMIN_ROLE'
    ) {
      if (!permissions.includes('ALL')) {
        permissions.push('ALL');
      }
    }

    // Default system role permission mappings if DB role permissions are unseeded or empty
    if (permissions.length === 0) {
      if (
        roleName === 'MAINTENANCE MANAGER' && userOrg.isAdmin
      ) {
        permissions.push('ALL');
      } else if (roleName === 'CUSTOMER DEPARTMENT MANAGER') {
        permissions.push(
          'requests.create',
          'requests.read',
          'assets.read',
          'locations.read',
          'dashboard.access',
        );
      } else if (roleName === 'MANAGER') {
        permissions.push(
          'assets.read',
          'assets.create',
          'assets.update',
          'locations.read',
          'locations.create',
          'locations.update',
          'work-orders.read',
          'work-orders.create',
          'work-orders.update',
          'pm.read',
          'pm.create',
          'pm.update',
          'parts.read',
          'parts.create',
          'parts.update',
          'po.read',
          'po.create',
          'po.update',
          'vendors.read',
          'vendors.create',
          'customers.read',
          'customers.create',
          'checklists.read',
          'checklists.create',
          'requests.read',
          'requests.create',
          'analytics.view',
        );
      } else if (
        roleName === 'TECHNICIAN' ||
        roleName === 'LIMITED TECHNICIAN'
      ) {
        permissions.push(
          'assets.read',
          'locations.read',
          'work-orders.read',
          'work-orders.create',
          'work-orders.update',
          'pm.read',
          'parts.read',
          'checklists.read',
          'requests.read',
          'requests.create',
        );
      } else if (roleName === 'REQUESTER') {
        permissions.push(
          'requests.create',
          'requests.read',
          'assets.read',
          'locations.read',
          'dashboard.access',
        );
      }
    }

    if (roleName === 'REQUESTER') {
      const essential = ['requests.create', 'requests.read', 'assets.read', 'locations.read', 'dashboard.access'];
      for (const p of essential) {
        if (!permissions.includes(p)) {
          permissions.push(p);
        }
      }
    }

    return {
      id: result.id,
      userId: result.id,
      email: result.email,
      name: result.name,
      userOrgId: userOrg.id,
      role: userOrg.role?.name,
      permissions: permissions,
      assignedOnly: access.assignedOnly,
      verifierClasses: access.verifierClasses,
      systemRole: result.systemRole,
      teamIds: userOrg.teams?.map((t) => t.teamId) || [],
      organizationId: userOrg.organizationId,
      locationIds: (userOrg as any).locationRefs?.map((l: any) => l.id) || [],
      tenancyAccess: this.tenancyAccess(userOrg),
      ...(payload.isImpersonation
        ? { isImpersonation: true, impersonatedBy: payload.impersonatedBy }
        : {}),
    };
  }

  /**
   * The role and access the TenancyInterceptor applies, computed with its exact
   * rules from the membership this request just loaded, so the interceptor does
   * not have to read the same rows from the database again.
   */
  private tenancyAccess(userOrg: any) {
    const role = userOrg.role?.name;
    if (!role) return undefined;
    const rolePerms = userOrg.role?.permissions?.map((p: any) => p.key) || [];
    const customPerms = userOrg.customPermissions?.map((p: any) => p.key) || [];
    const access = resolveMemberAccess(role, userOrg, [
      ...new Set<string>([...rolePerms, ...customPerms]),
    ]);
    return { role, ...access };
  }
}
