import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
  HttpException,
  HttpStatus,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { HandoverUserDto } from './dto/handover-user.dto';
import { TenancyContext } from '../common/tenancy.context';
import {
  ADMIN_MEMBER_WHERE,
  canBeAdmin,
  canBeExternal,
  canBeVerifier,
  isAdminMember,
} from '../auth/constants/app-roles';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';

@Injectable()
export class UsersService {
  constructor(
    private prisma: PrismaService,
    @Optional() private mailService?: MailService,
  ) { }

  async create(createUserDto: CreateUserDto) {
    const existingUser = await this.prisma.user.findUnique({
      where: { email: createUserDto.email },
    });

    if (existingUser) {
      throw new ConflictException('Email already in use');
    }

    const hashedPassword = await bcrypt.hash(createUserDto.password, 10);

    const user = await this.prisma.user.create({
      data: {
        ...createUserDto,
        password: hashedPassword,
      },
    });

    const { password: _, ...result } = user;
    return result;
  }

  async findAll(status?: string) {
    const organizationId = TenancyContext.organizationId;
    const whereClause: any = {
      organizationId,
      deletedAt: null,
      user: { deletedAt: null },
    };

    if (status === 'active') {
      whereClause.user.isActive = true;
    } else if (status === 'inactive') {
      whereClause.user.isActive = false;
    }

    // Pay rates only for people who manage staff.
    const seesRates = TenancyContext.hasPermission('users.manage');
    const userOrgs = await this.prisma.userOrganization.findMany({
      omit: { hourlyRate: !seesRates, companyRate: !seesRates },
      where: whereClause,
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            phone: true,
            jobTitle: true,
            department: true,
            isActive: true,
            createdAt: true,
            lastLoginAt: true,
          },
        },
        role: {
          select: {
            name: true,
          },
        },
        organization: {
          select: {
            name: true,
          },
        },
        shift: true,
        memberDepartment: { select: { name: true } },
        locationRefs: {
          where: { deletedAt: null },
          select: {
            id: true,
            name: true,
          },
        },
        _count: {
          select: {
            workOrders: {
              where: {
                status: { in: ['OPEN', 'IN_PROGRESS', 'ON_HOLD'] } as any,
                deletedAt: null,
              },
            },
            pmSchedules: {
              where: {
                deletedAt: null,
              },
            },
          },
        },
      } as any,
    });

    const userOrgIds = userOrgs.map((uo: any) => uo.id);

    // Batch query for all completed work orders across all users in this org (1 query instead of N queries)
    const allCompletedWOs = await this.prisma.workOrder.findMany({
      where: {
        organizationId,
        assignedToId: { in: userOrgIds },
        status: 'COMPLETED',
      },
      select: {
        assignedToId: true,
        completedAt: true,
        dueDate: true,
      },
    });

    // Group completed WOs by assignedToId
    const wosByUser = new Map<
      string,
      Array<{ completedAt: Date | null; dueDate: Date | null }>
    >();
    for (const wo of allCompletedWOs) {
      if (!wo.assignedToId) continue;
      const userWos = wosByUser.get(wo.assignedToId) || [];
      userWos.push(wo);
      wosByUser.set(wo.assignedToId, userWos);
    }

    return userOrgs.map((uo: any) => {
      const completedWOs = wosByUser.get(uo.id) || [];

      const compliantCount = completedWOs.filter(
        (wo: any) =>
          !wo.dueDate ||
          (wo.completedAt && new Date(wo.completedAt) <= new Date(wo.dueDate)),
      ).length;

      const complianceRate =
        completedWOs.length > 0
          ? Math.round((compliantCount / completedWOs.length) * 100)
          : 100;

      return {
        ...uo.user,
        department: uo.user.department || null,
        userOrgId: uo.id,
        roleId: uo.roleId,
        roleName: uo.role?.name || 'Technician',
        accountType: uo.role?.name || 'User',
        status: uo.user.isActive ? 'Active' : 'Inactive',
        companyName: uo.organization?.name || '',
        categories: uo.categories || [],
        hourlyRate: uo.hourlyRate,
        companyRate: uo.companyRate,
        isExternal: uo.isExternal ?? false,
        isAdmin: uo.isAdmin ?? false,
        departmentId: uo.departmentId || null,
        departmentName: uo.memberDepartment?.name || null,
        verifierClasses: uo.verifierClasses || [],
        skills: uo.skills || [],
        shift: uo.shift,
        activeWoCount: uo._count?.workOrders || 0,
        pmCount: uo._count?.pmSchedules || 0,
        compliance: complianceRate,
        assignedLocationIds: uo.locationRefs?.map((l: any) => l.id) || [],
        locationRefs: uo.locationRefs || [],
      };
    });
  }

  async findOne(id: string) {
    const organizationId = TenancyContext.organizationId;

    // Tenant-scoped lookup: verify the user belongs to the current organization.
    // We fetch via UserOrganization so we only expose data for this tenant.
    const seesRates = TenancyContext.hasPermission('users.manage');
    const membership = await this.prisma.userOrganization.findUnique({
      where: { userId_organizationId: { userId: id, organizationId } },
      omit: { hourlyRate: !seesRates, companyRate: !seesRates },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            firstName: true,
            lastName: true,
            phone: true,
            jobTitle: true,
            department: true,
            avatarUrl: true,
            isActive: true,
            lastLoginAt: true,
            createdAt: true,
          },
        },
        role: { include: { permissions: true } },
        teams: { include: { team: true } },
        organization: { select: { name: true } },
        shift: true,
        memberDepartment: { select: { name: true } },
        customPermissions: true,
        locationRefs: {
          where: { deletedAt: null },
          select: { id: true, name: true },
        },
      },
    });

    if (!membership || membership.deletedAt) {
      // Return same error message as before to avoid user-enumeration
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    // Return a flat, org-scoped profile (does NOT expose other orgs the user belongs to)
    return {
      ...membership.user,
      userOrgId: membership.id,
      roleId: membership.roleId,
      roleName: membership.role?.name,
      accountType: membership.role?.name || 'User',
      status: membership.user?.isActive ? 'Active' : 'Inactive',
      companyName: membership.organization?.name || '',
      categories: membership.categories || [],
      hourlyRate: membership.hourlyRate,
      companyRate: membership.companyRate,
      isExternal: membership.isExternal ?? false,
      isAdmin: membership.isAdmin ?? false,
      departmentId: membership.departmentId || null,
      departmentName: membership.memberDepartment?.name || null,
      verifierClasses: membership.verifierClasses || [],
      skills: membership.skills || [],
      shiftId: membership.shiftId,
      shift: membership.shift,
      customPermissions: membership.customPermissions,
      assignedLocationIds: membership.locationRefs?.map((l) => l.id) || [],
      locationRefs: membership.locationRefs || [],
      organizations: [{ organizationId, role: membership.role?.name }], // scoped to current org only
    };
  }

  async findWithOrganization(userId: string, organizationId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        isActive: true,
        deletedAt: true,
        tokenVersion: true,
        lockedUntil: true,
        systemRole: true,
        organizations: {
          where: { organizationId, deletedAt: null },
          include: {
            organization: true,
            role: {
              include: { permissions: true },
            },
            teams: {
              include: { team: true },
            },
            customPermissions: true,
            locationRefs: {
              where: { deletedAt: null },
              select: { id: true },
            },
          },
        },
      },
    });

    if (!user) return null;
    const userOrg = user.organizations[0];
    if (!userOrg) return null;

    return {
      ...user,
      userOrg,
    };
  }

  async findByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email },
      include: {
        organizations: {
          include: {
            organization: true,
            role: {
              include: { permissions: true },
            },
            teams: {
              include: { team: true },
            },
          },
        },
      },
    });
  }

  /**
   * Concurrency-safe seat limit validator with row-level locking.
   */
  async checkSeatLimit(organizationId: string, tx?: any) {
    const db = tx || this.prisma;
    const [sub] = await db.$queryRaw<
      Array<{ maxUsers: number | null }>
    >`
      SELECT "maxUsers" 
      FROM "OrganizationSubscription" 
      WHERE "organizationId" = ${organizationId}::text 
      FOR UPDATE
    `.catch(() => [null]);

    if (sub?.maxUsers) {
      const activeCount = await db.userOrganization.count({
        where: {
          organizationId,
          deletedAt: null,
          user: { isActive: true, deletedAt: null },
        },
      });

      const pendingCount = await db.invitation.count({
        where: {
          organizationId,
          status: 'PENDING',
          expiresAt: { gt: new Date() },
        },
      });

      if (activeCount + pendingCount >= sub.maxUsers) {
        throw new HttpException(
          `Usage limit reached: Your organization plan allows a maximum of ${sub.maxUsers} seats. Upgrade your subscription to add or reactivate more team members.`,
          HttpStatus.PAYMENT_REQUIRED,
        );
      }
    }
  }

  async update(id: string, updateUserDto: UpdateUserDto) {
    const organizationId = TenancyContext.organizationId;

    // Verify the target user is a member of the current organization before allowing edits.
    const membership = await this.prisma.userOrganization.findFirst({
      where: { userId: id, organizationId, deletedAt: null },
      include: { role: true, user: true },
    });
    if (!membership) {
      throw new NotFoundException(`User with ID ${id} not found in this organization.`);
    }

    const {
      name,
      phone,
      jobTitle,
      roleId,
      categories,
      skills,
      shiftId,
      hourlyRate,
      companyRate,
      isExternal,
      isAdmin,
      verifierClasses,
      departmentId,
      isActive,
      deactivationReason,
    } = updateUserDto;

    const countActiveAdmins = async () => {
      return this.prisma.userOrganization.count({
        where: {
          organizationId,
          deletedAt: null,
          user: { isActive: true, deletedAt: null },
          ...ADMIN_MEMBER_WHERE,
        },
      });
    };
    const wasAdmin = isAdminMember(membership.role?.name, membership.isAdmin);

    // 1. Resolve the role this update leaves the member with
    let nextRole: { name: string } | null = membership.role;
    if (roleId && roleId !== membership.roleId) {
      if (id === TenancyContext.userId) {
        throw new BadRequestException(
          'Administrators cannot change their own role to prevent accidental lockout.',
        );
      }
      nextRole = await this.prisma.role.findFirst({
        where: { id: roleId, organizationId },
      });
      if (!nextRole) {
        throw new BadRequestException('Specified role not found in this organization.');
      }
    }
    const nextRoleName = nextRole?.name;

    // 1b. Flags only apply to certain roles; moving to another role clears them
    if (isExternal && !canBeExternal(nextRoleName)) {
      throw new BadRequestException(
        'Only technicians can be marked as external contractors.',
      );
    }
    if (isAdmin && !canBeAdmin(nextRoleName)) {
      throw new BadRequestException(
        'Only Management and Maintenance Managers can have the Admin flag.',
      );
    }
    const nextIsExternal =
      canBeExternal(nextRoleName) &&
      Boolean(isExternal ?? membership.isExternal);
    if (
      verifierClasses?.length &&
      !canBeVerifier(nextRoleName, nextIsExternal)
    ) {
      throw new BadRequestException('Only in-house technicians can be verifiers.');
    }
    const nextIsAdmin =
      canBeAdmin(nextRoleName) && Boolean(isAdmin ?? membership.isAdmin);
    const nextVerifierClasses = canBeVerifier(nextRoleName, nextIsExternal)
      ? (verifierClasses ?? membership.verifierClasses ?? [])
      : [];

    // 1c. Never lose the last administrator, and never remove your own access
    if (wasAdmin && !isAdminMember(nextRoleName, nextIsAdmin)) {
      if (id === TenancyContext.userId) {
        throw new BadRequestException(
          'You cannot remove your own administrator access.',
        );
      }
      if ((await countActiveAdmins()) <= 1) {
        throw new BadRequestException(
          'Cannot change the role of the last active administrator.',
        );
      }
    }

    if (departmentId) {
      const department = await this.prisma.department.findFirst({
        where: { id: departmentId, organizationId },
        select: { id: true },
      });
      if (!department) {
        throw new BadRequestException('Department not found in this organization.');
      }
    }

    // 2. User Profile Updates (name, phone, jobTitle)
    const userUpdateData: any = {};
    if (name !== undefined) userUpdateData.name = name;
    if (phone !== undefined) userUpdateData.phone = phone;
    if (jobTitle !== undefined) userUpdateData.jobTitle = jobTitle;

    // 3. Deactivation / Reactivation Handling
    if (isActive === false && membership.user?.isActive !== false) {
      if (id === TenancyContext.userId) {
        throw new BadRequestException('You cannot deactivate your own account.');
      }

      if (wasAdmin) {
        const activeAdminsCount = await countActiveAdmins();
        if (activeAdminsCount <= 1) {
          throw new BadRequestException(
            'Cannot deactivate the last active administrator.',
          );
        }
      }

      userUpdateData.isActive = false;
      userUpdateData.deactivatedById = TenancyContext.userId;
      userUpdateData.deactivatedAt = new Date();
      userUpdateData.deactivationReason = deactivationReason || null;
      userUpdateData.tokenVersion = { increment: 1 }; // Revoke in-flight JWTs immediately

      await this.prisma.refreshToken.deleteMany({ where: { userId: id } });

      if (membership.user?.email) {
        await this.prisma.invitation.updateMany({
          where: { organizationId, email: membership.user.email, status: 'PENDING' },
          data: { status: 'REVOKED', revokedAt: new Date() },
        });
      }
    } else if (isActive === true && membership.user?.isActive === false) {
      await this.checkSeatLimit(organizationId);

      userUpdateData.isActive = true;
      userUpdateData.deactivatedById = null;
      userUpdateData.deactivatedAt = null;
      userUpdateData.deactivationReason = null;
    }

    if (Object.keys(userUpdateData).length > 0) {
      await this.prisma.user.update({
        where: { id },
        data: userUpdateData,
      });
    }

    // 4. Update Organization Membership Details (roleId, categories, skills, shiftId, rates)
    const orgUpdateData: any = {};
    if (roleId !== undefined) orgUpdateData.roleId = roleId;
    if (categories !== undefined) orgUpdateData.categories = categories;
    if (skills !== undefined) orgUpdateData.skills = skills;
    if (shiftId !== undefined) orgUpdateData.shiftId = shiftId;
    if (departmentId !== undefined) orgUpdateData.departmentId = departmentId || null;
    if (hourlyRate !== undefined) orgUpdateData.hourlyRate = Number(hourlyRate);
    if (companyRate !== undefined) orgUpdateData.companyRate = Number(companyRate);
    if (nextIsExternal !== Boolean(membership.isExternal)) {
      orgUpdateData.isExternal = nextIsExternal;
    }
    if (nextIsAdmin !== Boolean(membership.isAdmin)) {
      orgUpdateData.isAdmin = nextIsAdmin;
    }
    if (nextVerifierClasses.join() !== (membership.verifierClasses || []).join()) {
      orgUpdateData.verifierClasses = nextVerifierClasses;
    }

    if (Object.keys(orgUpdateData).length > 0) {
      await this.prisma.userOrganization.update({
        where: { id: membership.id },
        data: orgUpdateData,
      });
    }

    return this.findOne(id);
  }

  async remove(id: string) {
    const organizationId = TenancyContext.organizationId;

    if (id === TenancyContext.userId) {
      throw new BadRequestException('You cannot delete your own account.');
    }

    const membership = await this.prisma.userOrganization.findFirst({
      where: {
        userId: id,
        organizationId,
        deletedAt: null,
      },
      include: { role: true, user: true },
    });

    if (!membership) {
      throw new NotFoundException(`User with ID ${id} not found in this organization.`);
    }

    if (isAdminMember(membership.role?.name, membership.isAdmin)) {
      const activeAdminsCount = await this.prisma.userOrganization.count({
        where: {
          organizationId,
          deletedAt: null,
          user: { isActive: true, deletedAt: null },
          ...ADMIN_MEMBER_WHERE,
        },
      });
      if (activeAdminsCount <= 1) {
        throw new BadRequestException(
          'Cannot delete the last active administrator.',
        );
      }
    }

    // Safeguard: Check active work orders, PM schedules, and pending approvals
    const [openWorkOrdersCount, activePmCount, pendingApprovalsCount] =
      await Promise.all([
        this.prisma.workOrder.count({
          where: {
            organizationId,
            assignedToId: membership.id,
            status: { in: ['OPEN', 'IN_PROGRESS', 'ON_HOLD'] },
          },
        }),
        this.prisma.pMSchedule.count({
          where: {
            organizationId,
            assignedToId: membership.id,
            isActive: true,
            deletedAt: null,
          },
        }),
        this.prisma.approvalRecord.count({
          where: {
            userId: membership.id,
            status: 'PENDING',
          },
        }),
      ]);

    if (
      openWorkOrdersCount > 0 ||
      activePmCount > 0 ||
      pendingApprovalsCount > 0
    ) {
      throw new ConflictException({
        message:
          'Cannot remove user: active work orders or preventive schedules are currently assigned to this member. Please reassign their active tasks first.',
        blockingEntities: {
          openWorkOrders: openWorkOrdersCount,
          activePMSchedules: activePmCount,
          pendingApprovals: pendingApprovalsCount,
        },
      });
    }

    // Soft-delete UserOrganization membership cleanly (NEVER alters global User identity/email)
    await this.prisma.userOrganization.update({
      where: { id: membership.id },
      data: { deletedAt: new Date() },
    });

    // Invalidate sessions for this user
    await this.prisma.refreshToken.deleteMany({ where: { userId: id } });
    await this.prisma.user.update({
      where: { id },
      data: { tokenVersion: { increment: 1 } },
    });

    // Revoke any pending invitations for this email in this organization
    if (membership.user?.email) {
      await this.prisma.invitation.updateMany({
        where: { organizationId, email: membership.user.email, status: 'PENDING' },
        data: { status: 'REVOKED', revokedAt: new Date() },
      });
    }

    return { message: 'User organization membership removed successfully' };
  }

  async bulkRemove(ids: string[]) {
    const results = { successful: 0, failed: 0, errors: [] as any[] };
    for (const id of ids) {
      try {
        await this.remove(id);
        results.successful++;
      } catch (error: any) {
        results.failed++;
        results.errors.push({ id, message: error.message });
      }
    }
    return results;
  }

  /**
   * Managed Location-Based Access Control (LBAC).
   * Restricts the user's visibility to specific locations.
   * Strictly enforces tenant boundary validation to prevent cross-tenant assignment.
   */
  async updateLocationAccess(
    userId: string,
    organizationId: string,
    locationIds: string[],
  ) {
    if (!Array.isArray(locationIds)) {
      throw new BadRequestException('locationIds must be an array of location IDs.');
    }

    // 1. Verify user belongs to the current organization
    const membership = await this.prisma.userOrganization.findUnique({
      where: {
        userId_organizationId: {
          userId,
          organizationId,
        },
      },
    });

    if (!membership) {
      throw new NotFoundException(
        `User with ID ${userId} not found in this organization.`,
      );
    }

    // 2. If empty array, clear assigned locations
    if (locationIds.length === 0) {
      return this.prisma.userOrganization.update({
        where: {
          userId_organizationId: {
            userId,
            organizationId,
          },
        },
        data: { locationRefs: { set: [] } },
      });
    }

    // 3. Deduplicate location IDs
    const uniqueLocationIds = Array.from(new Set(locationIds));

    // Only assign active, non-deleted locations strictly belonging to this organization
    const validLocations = await this.prisma.location.findMany({
      where: {
        id: { in: uniqueLocationIds },
        organizationId,
        deletedAt: null,
      },
      select: { id: true },
    });

    return this.prisma.userOrganization.update({
      where: {
        userId_organizationId: {
          userId,
          organizationId,
        },
      },
      data: {
        locationRefs: {
          set: validLocations.map((l) => ({ id: l.id })),
        },
      },
      include: {
        locationRefs: {
          where: { deletedAt: null },
          select: { id: true, name: true },
        },
      },
    });
  }

  async getOperationalSummary(userId: string) {
    const organizationId = TenancyContext.organizationId;
    const membership = await this.prisma.userOrganization.findFirst({
      where: { userId, organizationId, deletedAt: null },
      include: {
        role: true,
        user: true,
        teams: { include: { team: true } },
      },
    });

    if (!membership) {
      throw new NotFoundException(`User with ID ${userId} not found in this organization.`);
    }

    const [
      openWorkOrders,
      activePMSchedules,
      pendingApprovals,
      pendingRequests,
      managedAssetsCount,
      managedPartsCount,
    ] = await Promise.all([
      this.prisma.workOrder.findMany({
        where: {
          organizationId,
          assignedToId: membership.id,
          status: { in: ['OPEN', 'IN_PROGRESS', 'ON_HOLD'] },
        },
        select: {
          id: true,
          title: true,
          priority: true,
          status: true,
          createdAt: true,
        },
      }),
      this.prisma.pMSchedule.findMany({
        where: {
          organizationId,
          assignedToId: membership.id,
          isActive: true,
          deletedAt: null,
        },
        select: {
          id: true,
          name: true,
          woTitle: true,
          frequencyType: true,
        },
      }),
      this.prisma.approvalRecord.count({
        where: {
          userId: membership.id,
          status: 'PENDING',
        },
      }),
      this.prisma.maintenanceRequest.findMany({
        where: {
          organizationId,
          requesterId: membership.id,
          status: { in: ['TO_ACKNOWLEDGE', 'TO_ALLOCATE'] },
        },
        select: {
          id: true,
          title: true,
          priority: true,
          createdAt: true,
        },
      }),
      this.prisma.asset.count({
        where: {
          organizationId,
          assignedToId: membership.id,
          deletedAt: null,
        },
      }),
      this.prisma.part.count({
        where: {
          organizationId,
          assignedToId: membership.id,
          deletedAt: null,
        },
      }),
    ]);

    const isOwner = (membership.role?.name || '').toUpperCase() === 'OWNER';

    return {
      user: {
        id: membership.user?.id,
        name: membership.user?.name,
        email: membership.user?.email,
        roleName: membership.role?.name,
        isActive: membership.user?.isActive,
      },
      counts: {
        openWorkOrders: openWorkOrders.length,
        activePMSchedules: activePMSchedules.length,
        pendingApprovals,
        pendingRequests: pendingRequests.length,
        managedAssets: managedAssetsCount,
        managedParts: managedPartsCount,
        teamsCount: membership.teams?.length || 0,
        totalActiveTasks:
          openWorkOrders.length +
          activePMSchedules.length +
          pendingApprovals +
          pendingRequests.length,
      },
      isOwner,
      openWorkOrders,
      activePMSchedules,
      pendingRequests,
      teams: membership.teams?.map((t) => t.team) || [],
    };
  }

  async handover(fromUserId: string, dto: HandoverUserDto) {
    const organizationId = TenancyContext.organizationId;
    const {
      targetUserId,
      inviteEmail,
      inviteName,
      inviteRoleId,
      transferOwnerRole,
      deactivate = true,
      deactivationReason,
    } = dto;

    const fromMembership = await this.prisma.userOrganization.findFirst({
      where: { userId: fromUserId, organizationId, deletedAt: null },
      include: { role: true, user: true, teams: true, organization: true },
    });

    if (!fromMembership) {
      throw new NotFoundException(`User with ID ${fromUserId} not found in this organization.`);
    }

    const cleanEmail = inviteEmail?.trim().toLowerCase();
    if (cleanEmail && fromMembership.user?.email && cleanEmail === fromMembership.user.email.toLowerCase()) {
      throw new BadRequestException("Cannot invite replacement user with the outgoing member's email address.");
    }

    if (targetUserId && targetUserId === fromUserId) {
      throw new BadRequestException('Target successor cannot be the same as the outgoing user.');
    }

    const isFromOwner = (fromMembership.role?.name || '').toUpperCase() === 'OWNER';

    // Resolve target role ID
    let targetRoleId = inviteRoleId || fromMembership.roleId;
    let ownerRole: any = null;

    if (transferOwnerRole || (isFromOwner && !inviteRoleId)) {
      ownerRole = await this.prisma.role.findFirst({
        where: {
          organizationId,
          name: { in: ['OWNER', 'Owner'] },
        },
      });

      if (!ownerRole) {
        ownerRole = await this.prisma.role.findFirst({
          where: { name: { in: ['OWNER', 'Owner', 'ADMIN', 'Admin'] } },
        });
      }

      if (transferOwnerRole && ownerRole) {
        targetRoleId = ownerRole.id;
      }
    }

    if (transferOwnerRole && !ownerRole) {
      throw new NotFoundException('Organization Owner role not found.');
    }

    let invitationRecord: any = null;

    const result = await this.prisma.$transaction(async (tx) => {
      let targetMembership: any = null;

      // --- Scenario 1: Invite New Replacement via Email ---
      if (cleanEmail) {
        const cleanName = inviteName?.trim() || null;

        // 1. Find or create pre-created User (inactive with no password until invite accepted)
        let successorUser = await tx.user.findUnique({
          where: { email: cleanEmail },
        });

        if (!successorUser) {
          successorUser = await tx.user.create({
            data: {
              email: cleanEmail,
              name: cleanName || cleanEmail.split('@')[0],
              password: null,
              isActive: false,
            },
          });
        } else if (cleanName) {
          successorUser = await tx.user.update({
            where: { id: successorUser.id },
            data: { name: cleanName },
          });
        }

        // 2. Find or create/resurrect UserOrganization membership
        const existingMembership = await tx.userOrganization.findFirst({
          where: {
            userId: successorUser.id,
            organizationId,
          },
        });

        if (existingMembership) {
          targetMembership = await tx.userOrganization.update({
            where: { id: existingMembership.id },
            data: {
              deletedAt: null,
              roleId: targetRoleId,
            },
            include: { role: true, user: true },
          });
        } else {
          targetMembership = await tx.userOrganization.create({
            data: {
              userId: successorUser.id,
              organizationId,
              roleId: targetRoleId,
              notificationSettings: {
                email: true,
                on_assignment: true,
              },
            },
            include: { role: true, user: true },
          });
        }

        // 3. Create or refresh Invitation token
        const token = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48-Hour TTL

        const existingInvite = await tx.invitation.findFirst({
          where: {
            organizationId,
            email: cleanEmail,
            status: 'PENDING',
          },
        });

        if (existingInvite) {
          invitationRecord = await tx.invitation.update({
            where: { id: existingInvite.id },
            data: {
              token,
              expiresAt,
              lastSentAt: new Date(),
              name: cleanName || existingInvite.name,
              roleId: targetRoleId,
              deliveryStatus: 'SENT',
            },
            include: { organization: true },
          });
        } else {
          invitationRecord = await tx.invitation.create({
            data: {
              email: cleanEmail,
              name: cleanName,
              roleId: targetRoleId,
              organizationId,
              invitedById: TenancyContext.userId || fromUserId,
              token,
              expiresAt,
              status: 'PENDING',
              lastSentAt: new Date(),
              deliveryStatus: 'SENT',
              teams: {
                connect: fromMembership.teams?.map((t: any) => ({ id: t.teamId })) || [],
              },
            },
            include: { organization: true },
          });
        }
      }
      // --- Scenario 2: Select Existing Team Member ---
      else if (targetUserId) {
        targetMembership = await tx.userOrganization.findFirst({
          where: { userId: targetUserId, organizationId, deletedAt: null },
          include: { role: true, user: true },
        });

        if (!targetMembership) {
          throw new NotFoundException(`Target successor user with ID ${targetUserId} not found.`);
        }

        if (!targetMembership.user?.isActive) {
          throw new BadRequestException('Target successor user must be active.');
        }

        if (transferOwnerRole && ownerRole) {
          await tx.userOrganization.update({
            where: { id: targetMembership.id },
            data: { roleId: ownerRole.id },
          });
        }
      }

      let reassignedWO = 0;
      let reassignedPM = 0;
      let reassignedApprovals = 0;
      let reassignedRequests = 0;
      let reassignedAssets = 0;
      let reassignedParts = 0;

      if (targetMembership) {
        // 1. Reassign Open Work Orders
        const woRes = await tx.workOrder.updateMany({
          where: {
            organizationId,
            assignedToId: fromMembership.id,
            status: { in: ['OPEN', 'IN_PROGRESS', 'ON_HOLD'] },
          },
          data: { assignedToId: targetMembership.id },
        });
        reassignedWO = woRes.count;

        // 2. Reassign Active PM Schedules
        const pmRes = await tx.pMSchedule.updateMany({
          where: {
            organizationId,
            assignedToId: fromMembership.id,
            deletedAt: null,
          },
          data: { assignedToId: targetMembership.id },
        });
        reassignedPM = pmRes.count;

        // 3. Reassign Pending Approvals
        const appRes = await tx.approvalRecord.updateMany({
          where: {
            organizationId,
            userId: fromMembership.id,
            status: 'PENDING',
          },
          data: { userId: targetMembership.id },
        });
        reassignedApprovals = appRes.count;

        // Snapshot original submitter information onto pending requests before transferring requesterId
        if (fromMembership.user?.name) {
          await tx.maintenanceRequest.updateMany({
            where: {
              organizationId,
              requesterId: fromMembership.id,
              guestName: null,
            },
            data: {
              guestName: fromMembership.user.name,
              guestEmail: fromMembership.user.email,
            },
          });
        }

        // 4. Reassign open Requests
        const reqRes = await tx.maintenanceRequest.updateMany({
          where: {
            organizationId,
            requesterId: fromMembership.id,
            status: {
              in: [
                'TO_ACKNOWLEDGE',
                'TO_ALLOCATE',
                'ALLOCATED',
                'UNDER_OBSERVATION',
                'PARTIALLY_CLOSED',
                'RESOLVED',
              ],
            },
          },
          data: { requesterId: targetMembership.id },
        });
        reassignedRequests = reqRes.count;

        // 5. Reassign Asset Custodianship
        const assetRes = await tx.asset.updateMany({
          where: {
            organizationId,
            assignedToId: fromMembership.id,
            deletedAt: null,
          },
          data: { assignedToId: targetMembership.id },
        });
        reassignedAssets = assetRes.count;

        // 6. Reassign Managed Parts
        const partRes = await tx.part.updateMany({
          where: {
            organizationId,
            assignedToId: fromMembership.id,
            deletedAt: null,
          },
          data: { assignedToId: targetMembership.id },
        });
        reassignedParts = partRes.count;

        // 7. Enroll Target Successor into fromUser's Teams
        if (fromMembership.teams && fromMembership.teams.length > 0) {
          for (const teamRel of fromMembership.teams) {
            const exists = await tx.usersOnTeams.findUnique({
              where: {
                userOrgId_teamId: {
                  userOrgId: targetMembership.id,
                  teamId: teamRel.teamId,
                },
              },
            });
            if (!exists) {
              await tx.usersOnTeams.create({
                data: {
                  userOrgId: targetMembership.id,
                  teamId: teamRel.teamId,
                },
              });
            }
          }
        }
      }

      // 8. Deactivate Departing User if requested (Frees license seat immediately)
      if (deactivate) {
        await tx.user.update({
          where: { id: fromUserId },
          data: {
            isActive: false,
            deactivatedAt: new Date(),
            deactivatedById: TenancyContext.userId || fromUserId,
            deactivationReason:
              deactivationReason ||
              (isFromOwner && transferOwnerRole
                ? 'Owner Succession & Account Handover'
                : 'Personnel Handover & Succession'),
            tokenVersion: { increment: 1 },
          },
        });

        await tx.refreshToken.deleteMany({
          where: { userId: fromUserId },
        });

        if (fromMembership.user?.email) {
          await tx.invitation.updateMany({
            where: {
              organizationId,
              email: fromMembership.user.email,
              status: 'PENDING',
            },
            data: { status: 'REVOKED', revokedAt: new Date() },
          });
        }
      }

      return {
        success: true,
        fromUser: {
          id: fromUserId,
          name: fromMembership.user?.name,
          email: fromMembership.user?.email,
          deactivated: deactivate,
        },
        targetUser: targetMembership
          ? {
            id: targetMembership.userId,
            name: targetMembership.user?.name,
            email: targetMembership.user?.email,
            isInvited: !!cleanEmail,
            roleName: targetMembership.role?.name,
            receivedOwnership: !!transferOwnerRole,
          }
          : null,
        reassigned: {
          openWorkOrders: reassignedWO,
          activePMSchedules: reassignedPM,
          pendingApprovals: reassignedApprovals,
          pendingRequests: reassignedRequests,
          managedAssets: reassignedAssets,
          managedParts: reassignedParts,
        },
      };
    });

    // 9. Send invitation email asynchronously (non-blocking)
    if (invitationRecord) {
      try {
        await this.mailService?.sendInvitationEmail(
          invitationRecord.email,
          invitationRecord.token,
          fromMembership.organization?.name || 'Your Organization',
        );
      } catch (err: any) {
        await this.prisma.invitation.update({
          where: { id: invitationRecord.id },
          data: { deliveryStatus: 'FAILED' },
        }).catch(() => { });
      }
    }

    return {
      ...result,
      invitation: invitationRecord
        ? {
          id: invitationRecord.id,
          token: invitationRecord.token,
          email: invitationRecord.email,
          expiresAt: invitationRecord.expiresAt,
        }
        : null,
    };
  }
}

