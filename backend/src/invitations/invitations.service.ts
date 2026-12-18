import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ConflictException,
  NotFoundException,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { InviteUserDto } from './dto/invite-user.dto';
import { canBeAdmin, canBeExternal } from '../auth/constants/app-roles';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';

@Injectable()
export class InvitationsService {
  private readonly logger = new Logger(InvitationsService.name);

  constructor(
    private prisma: PrismaService,
    private mailService: MailService,
  ) {}

  /**
   * Concurrency-safe seat limit validator with row-level locking.
   */
  async checkSeatLimit(orgId: string, tx?: any) {
    const db = tx || this.prisma;
    const [subscription] = await db.$queryRaw<
      Array<{ maxUsers: number | null }>
    >`
      SELECT "maxUsers" 
      FROM "OrganizationSubscription" 
      WHERE "organizationId" = ${orgId}::text 
      FOR UPDATE
    `.catch(() => [null]);

    if (subscription?.maxUsers) {
      const activeCount = await db.userOrganization.count({
        where: {
          organizationId: orgId,
          deletedAt: null,
          user: { isActive: true, deletedAt: null },
        },
      });

      const pendingCount = await db.invitation.count({
        where: {
          organizationId: orgId,
          status: 'PENDING',
          expiresAt: { gt: new Date() },
        },
      });

      if (activeCount + pendingCount >= subscription.maxUsers) {
        throw new HttpException(
          `Usage limit reached: Your plan allows a maximum of ${subscription.maxUsers} users. Please upgrade your plan before inviting or reactivating more team members.`,
          HttpStatus.PAYMENT_REQUIRED,
        );
      }
    }
  }

  async invite(inviteDto: InviteUserDto, inviterId: string, orgId: string) {
    const {
      email,
      name,
      phone,
      jobTitle,
      roleId,
      teamIds,
      hourlyRate,
      companyRate,
      skills,
      isExternal = false,
      isAdmin = false,
    } = inviteDto;

    // Database work only inside the transaction. Sending the email used to happen in
    // here too; a slow or blocked SMTP server outlasted Prisma's 5s transaction
    // timeout, rolled the invitation back and returned a 500.
    const result: any = await this.prisma.$transaction(async (tx: any) => {
      // 1. Verify seat limit with lock
      await this.checkSeatLimit(orgId, tx);

      // 1b. Verify role belongs to this organization
      const validRole = await tx.role.findFirst({
        where: { id: roleId, organizationId: orgId },
        select: { id: true, name: true },
      });
      if (!validRole) {
        throw new BadRequestException('Selected role does not belong to this organization.');
      }
      if (isExternal && !canBeExternal(validRole.name)) {
        throw new BadRequestException(
          'Only technicians can be marked as external contractors.',
        );
      }

      if (isAdmin && !canBeAdmin(validRole.name)) {
        throw new BadRequestException(
          'Only Management and Maintenance Managers can have the Admin flag.',
        );
      }

      // 2. Check if user is already an active member of this organization
      const existingMembership = await tx.userOrganization.findFirst({
        where: {
          organizationId: orgId,
          user: { email },
        },
        include: { user: true },
      });

      if (existingMembership) {
        if (existingMembership.deletedAt || existingMembership.user?.deletedAt) {
          // Member was previously soft-deleted. Resurrect their membership cleanly.
          await tx.userOrganization.update({
            where: { id: existingMembership.id },
            data: {
              deletedAt: null,
              ...(roleId && { roleId }),
              isExternal,
              isAdmin,
              verifierClasses: [],
              ...(hourlyRate !== undefined && { hourlyRate: Number(hourlyRate) }),
              ...(companyRate !== undefined && { companyRate: Number(companyRate) }),
              ...(skills && { skills }),
            },
          });

          if (existingMembership.user?.deletedAt) {
            await tx.user.update({
              where: { id: existingMembership.userId },
              data: {
                isActive: true,
                deletedAt: null,
                deactivatedAt: null,
                deactivatedById: null,
                deactivationReason: null,
              },
            });
          }

          return {
            message:
              'This user was previously removed. Their membership has been successfully restored.',
          };
        }

        throw new ConflictException(
          'User is already an active member of this organization',
        );
      }

      // 3. Check for existing PENDING invitation for this email in this organization
      const existingInvite = await tx.invitation.findFirst({
        where: {
          organizationId: orgId,
          email,
          status: 'PENDING',
        },
      });

      const token = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48-Hour TTL

      let invitation: any;

      if (existingInvite) {
        // Rotate token and refresh expiration on existing pending invitation
        invitation = await tx.invitation.update({
          where: { id: existingInvite.id },
          data: {
            token,
            expiresAt,
            lastSentAt: new Date(),
            name: name || existingInvite.name,
            phone: phone || existingInvite.phone,
            jobTitle: jobTitle || existingInvite.jobTitle,
            roleId: roleId || existingInvite.roleId,
            isExternal,
            isAdmin,
            hourlyRate: hourlyRate !== undefined ? hourlyRate : existingInvite.hourlyRate,
            companyRate: companyRate !== undefined ? companyRate : existingInvite.companyRate,
            skills: skills || existingInvite.skills,
            deliveryStatus: 'SENT',
          },
          include: { organization: true },
        });
      } else {
        // Create new Invitation
        invitation = await tx.invitation.create({
          data: {
            email,
            name,
            phone,
            jobTitle,
            roleId,
            isExternal,
            isAdmin,
            organizationId: orgId,
            invitedById: inviterId,
            token,
            expiresAt,
            status: 'PENDING',
            lastSentAt: new Date(),
            deliveryStatus: 'SENT',
            teams: { connect: teamIds?.map((id) => ({ id })) || [] },
            hourlyRate,
            companyRate,
            skills: skills || [],
          },
          include: { organization: true },
        });
      }

      return {
        message: 'Invitation processed successfully',
        token,
        invitationId: invitation.id,
        expiresAt: invitation.expiresAt,
        orgName: invitation.organization.name,
      };
    });

    // Restored membership: nothing to email.
    if (!result.token) return result;

    // 4. Send the email in the background once the invitation is saved, so the
    // response (and the copy-link option) never waits on SMTP.
    const { orgName, ...response } = result;
    this.mailService
      .sendInvitationEmail(email, result.token, orgName)
      .catch(async (error) => {
        this.logger.error(
          `Failed to send invitation email to ${email}: ${error.message}`,
        );
        await this.prisma.invitation
          .update({
            where: { id: result.invitationId },
            data: { deliveryStatus: 'FAILED' },
          })
          .catch(() => {});
      });

    return response;
  }

  async resend(id: string, orgId: string) {
    const invitation = await this.prisma.invitation.findFirst({
      where: { id, organizationId: orgId },
      include: { organization: true },
    });

    if (!invitation) {
      throw new NotFoundException('Invitation not found.');
    }

    if (invitation.status === 'ACCEPTED') {
      throw new BadRequestException('Invitation has already been accepted.');
    }

    // Verify seat limits before renewing expired invites
    await this.checkSeatLimit(orgId);

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000); // Reset 48 hours

    const updated = await this.prisma.invitation.update({
      where: { id: invitation.id },
      data: {
        token,
        expiresAt,
        status: 'PENDING',
        lastSentAt: new Date(),
        deliveryStatus: 'SENT',
      },
    });

    // Send in the background so a slow SMTP server never holds up the response.
    this.mailService
      .sendInvitationEmail(invitation.email, token, invitation.organization.name)
      .catch(async (error) => {
        this.logger.error(
          `Failed to send resent invitation email to ${invitation.email}: ${error.message}`,
        );
        await this.prisma.invitation
          .update({
            where: { id: invitation.id },
            data: { deliveryStatus: 'FAILED' },
          })
          .catch(() => {});
      });

    return {
      message: 'Invitation resent successfully. Expiration clock reset to 48 hours.',
      invitation: updated,
    };
  }

  async findAll(orgId: string) {
    const invites = await this.prisma.invitation.findMany({
      where: {
        organizationId: orgId,
        status: { notIn: ['ACCEPTED', 'REVOKED'] },
      },
      include: {
        role: { select: { id: true, name: true } },
        invitedBy: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const now = new Date();
    return invites.map((inv) => {
      let currentStatus = inv.status;
      if (inv.status === 'PENDING' && inv.expiresAt < now) {
        currentStatus = 'EXPIRED';
      }
      return {
        ...inv,
        status: currentStatus,
        isExpired: inv.expiresAt < now,
      };
    });
  }

  async revoke(id: string, orgId: string) {
    const invitation = await this.prisma.invitation.findFirst({
      where: { id, organizationId: orgId },
    });

    if (!invitation) {
      throw new NotFoundException('Invitation not found.');
    }

    if (invitation.status === 'ACCEPTED') {
      throw new BadRequestException('Cannot revoke an already accepted invitation.');
    }

    await this.prisma.invitation.update({
      where: { id },
      data: {
        status: 'REVOKED',
        revokedAt: new Date(),
      },
    });

    return { message: 'Invitation revoked successfully.' };
  }

  async accept(acceptDto: AcceptInvitationDto) {
    const { token, password, name } = acceptDto;

    // 1. Validate Invitation token and expiration
    const invitation = await this.prisma.invitation.findUnique({
      where: { token },
      include: { organization: true, role: true, teams: true },
    });

    if (!invitation || invitation.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired invitation token');
    }

    if (invitation.status === 'ACCEPTED') {
      throw new BadRequestException('This invitation has already been accepted.');
    }

    if (invitation.status === 'REVOKED') {
      throw new BadRequestException('This invitation has been revoked by the organization administrator.');
    }

    // 2. Atomic Transaction: Check seat limit with row lock & activate membership
    return this.prisma.$transaction(async (tx: any) => {
      await this.checkSeatLimit(invitation.organizationId, tx);

      // 3. Find or Create User
      let user = await tx.user.findUnique({
        where: { email: invitation.email },
      });

      if (!user) {
        const hashedPassword = await bcrypt.hash(password, 10);
        user = await tx.user.create({
          data: {
            email: invitation.email,
            password: hashedPassword,
            name: name || invitation.name || invitation.email.split('@')[0],
            phone: invitation.phone,
            jobTitle: invitation.jobTitle,
            isActive: true,
          },
        });
      } else {
        if (!user.password) {
          // Replacement user pre-created for task succession: set initial password
          const hashedPassword = await bcrypt.hash(password, 10);
          user = await tx.user.update({
            where: { id: user.id },
            data: {
              password: hashedPassword,
              name: name || user.name || invitation.name,
              isActive: true,
            },
          });
        } else if (
          !password ||
          !(await bcrypt.compare(password, user.password))
        ) {
          throw new UnauthorizedException(
            'Incorrect password for existing account. Please provide your existing password to accept the invitation.',
          );
        }
      }

      // 4. Link or Resurrect UserOrganization
      const existingMembership = await tx.userOrganization.findFirst({
        where: {
          userId: user.id,
          organizationId: invitation.organizationId,
        },
      });

      let membership: any;

      if (existingMembership) {
        membership = await tx.userOrganization.update({
          where: { id: existingMembership.id },
          data: {
            deletedAt: null,
            roleId: invitation.roleId,
            isExternal: invitation.isExternal,
            isAdmin: invitation.isAdmin,
            hourlyRate: invitation.hourlyRate,
            companyRate: invitation.companyRate,
            skills: invitation.skills,
          },
        });
      } else {
        membership = await tx.userOrganization.create({
          data: {
            userId: user.id,
            organizationId: invitation.organizationId,
            roleId: invitation.roleId,
            isExternal: invitation.isExternal,
            isAdmin: invitation.isAdmin,
            hourlyRate: invitation.hourlyRate,
            companyRate: invitation.companyRate,
            skills: invitation.skills,
            notificationSettings: {
              email: true,
              on_assignment: true,
            },
          },
        });
      }

      // 5. Team Joins
      if (invitation.teams && invitation.teams.length > 0) {
        await tx.usersOnTeams.deleteMany({
          where: { userOrgId: membership.id },
        });

        await tx.usersOnTeams.createMany({
          data: invitation.teams.map((team: any) => ({
            userOrgId: membership.id,
            teamId: team.id,
          })),
        });
      }

      // 6. Mark Invitation ACCEPTED (retaining full audit trail)
      await tx.invitation.update({
        where: { id: invitation.id },
        data: {
          status: 'ACCEPTED',
          acceptedAt: new Date(),
        },
      });

      return {
        message: 'Account activated and organization joined successfully',
        organizationId: invitation.organizationId,
      };
    });
  }

  async getInvitation(token: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { token },
      select: {
        email: true,
        name: true,
        role: { select: { id: true, name: true } },
        organization: { select: { name: true } },
        expiresAt: true,
        status: true,
      },
    });

    if (!invitation || invitation.expiresAt < new Date() || invitation.status !== 'PENDING') {
      throw new BadRequestException('Invalid or expired invitation token');
    }

    let resolvedName = invitation.name;
    if (!resolvedName) {
      const existingUser = await this.prisma.user.findUnique({
        where: { email: invitation.email },
        select: { name: true },
      });
      if (existingUser?.name && !existingUser.name.includes('@')) {
        resolvedName = existingUser.name;
      }
    }

    return {
      ...invitation,
      name: resolvedName || '',
    };
  }
}
