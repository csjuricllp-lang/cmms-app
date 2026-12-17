import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from '../../auth/auth.service';

@Injectable()
export class ImpersonationService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private authService: AuthService,
  ) {}

  async startImpersonation(
    systemAdminId: string,
    targetOrganizationId: string,
    reason?: string,
    ipAddress?: string,
    isTester: boolean = false,
    targetUserId?: string,
  ) {
    if (!reason && !isTester) {
      throw new BadRequestException(
        'Reason is required for impersonation unless you are a Tester.',
      );
    }

    const finalReason = reason || (isTester ? 'Standing QA Tester Access' : '');

    const org = await this.prisma.organization.findUnique({
      where: { id: targetOrganizationId },
    });

    if (!org) {
      throw new NotFoundException('Organization not found');
    }

    let token: string;
    let targetUserResponse: any = null;
    let refreshToken: string | null = null;
    let session;

    if (targetUserId) {
      // 1. Fetch full target user + membership
      const user = await this.prisma.user.findUnique({
        where: { id: targetUserId },
        include: {
          organizations: {
            where: { organizationId: targetOrganizationId },
            include: {
              organization: true,
              role: { include: { permissions: true } },
              customPermissions: true,
            },
          },
        },
      });

      if (!user || user.organizations.length === 0) {
        throw new NotFoundException(
          'Target user or their organization membership not found',
        );
      }

      // Validated user, now create session
      session = await this.prisma.impersonationSession.create({
        data: {
          systemAdminUserId: systemAdminId,
          targetOrganizationId,
          reason: finalReason,
          ipAddress,
        },
      });

      const membership = user.organizations[0];

      // 2. Generate secure impersonation JWT via AuthService
      const tokens = this.authService.generateImpersonationToken(
        user,
        membership,
      );

      // Inject session ID and impersonator ID into the token payload
      const decodedPayload = this.jwtService.decode(tokens.accessToken);
      const { exp, iat, nbf, ...rest } = decodedPayload;
      const newTokenPayload = {
        ...rest,
        sessionId: session.id,
        impersonatedBy: systemAdminId,
      };

      // We sign a new token with the added claims, preserving the expiry
      token = this.jwtService.sign(newTokenPayload, {
        expiresIn: (process.env.JWT_ACCESS_EXPIRY || '15m') as any,
      });

      // Decode, inject, and re-sign the refresh token as well
      const decodedRefresh = this.jwtService.decode(tokens.refreshToken);
      const { exp: rExp, iat: rIat, nbf: rNbf, ...rRest } = decodedRefresh;
      const newRefreshPayload = {
        ...rRest,
        sessionId: session.id,
        impersonatedBy: systemAdminId,
      };
      refreshToken = this.jwtService.sign(newRefreshPayload, {
        expiresIn: (process.env.JWT_REFRESH_EXPIRY || '7d') as any,
      });

      // Persist the refresh token to the DB so it can actually be refreshed
      const bcrypt = require('bcryptjs');
      const refreshExpiryDays = parseInt(
        process.env.JWT_REFRESH_EXPIRY_DAYS || '7',
        10,
      );
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + refreshExpiryDays);

      await this.prisma.refreshToken.create({
        data: {
          token: await bcrypt.hash(refreshToken, 10),
          userId: targetUserId,
          expiresAt,
          ipAddress: ipAddress || '127.0.0.1',
        },
      });

      targetUserResponse = {
        id: user.id,
        email: user.email,
        name: user.name,
      };

      // Persist the specific Impersonation Audit Log securely
      await this.prisma.systemAuditLog.create({
        data: {
          organizationId: 'SYSTEM',
          actionType: 'IMPERSONATION_STARTED',
          actorId: systemAdminId,
          targetEntity: 'USER',
          targetId: targetUserId,
          ipAddress: ipAddress || '127.0.0.1',
          snapshot: {
            targetEmail: user.email,
            targetOrganization: membership.organization.name,
            reason: finalReason,
          },
        },
      });
    } else {
      // Org level impersonation without specific user
      session = await this.prisma.impersonationSession.create({
        data: {
          systemAdminUserId: systemAdminId,
          targetOrganizationId,
          reason: finalReason,
          ipAddress,
        },
      });

      token = this.jwtService.sign({
        sub: systemAdminId,
        email: 'impersonator@system', // Or fetch system admin's email if needed
        organizationId: targetOrganizationId,
        isImpersonation: true,
        sessionId: session.id,
        impersonatedBy: systemAdminId,
      });

      // Org-level sessions don't have a specific user to attach a refresh token to,
      // so we don't issue one. They must re-impersonate every 15 minutes.
      refreshToken = null;

      await this.prisma.systemAuditLog.create({
        data: {
          organizationId: 'SYSTEM',
          actionType: 'ORG_IMPERSONATION_STARTED',
          actorId: systemAdminId,
          targetEntity: 'ORGANIZATION',
          targetId: targetOrganizationId,
          ipAddress: ipAddress || '127.0.0.1',
          snapshot: { targetOrganization: org.name, reason: finalReason },
        },
      });
    }

    return {
      session,
      token,
      access_token: token,
      refresh_token: refreshToken,
      targetUser: targetUserResponse,
      message: 'Impersonation session started.',
    };
  }

  async endImpersonation(sessionId: string) {
    return this.prisma.impersonationSession.update({
      where: { id: sessionId },
      data: { endedAt: new Date() },
    });
  }
}
