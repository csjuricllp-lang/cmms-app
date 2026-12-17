import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { TenancyContext } from '../common/tenancy.context';
import { AllowAnyRole } from '../auth/decorators/allow-any-role.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/permissions/permission.enum';
import { ADMIN_PERMISSIONS } from './constants/app-roles';
import { differsFromDefault, getDefaultPermissions, isFullAccessRole } from './constants/role-defaults';

interface RoleInput {
  name?: string;
  description?: string | null;
  externalId?: string | null;
  /** Permission keys, e.g. "work-orders.assign". */
  permissionKeys?: string[];
  /** Older clients send permission row ids; still accepted. */
  permissionIds?: string[];
}

const orgId = () => {
  const id = TenancyContext.organizationId;
  if (!id) throw new BadRequestException('Organization context is missing.');
  return id;
};

/** Adds what Settings needs to show a role: its default list and whether it was changed. */
const present = (role: any) => {
  const keys: string[] = (role.permissions || []).map((p: any) => p.key);
  const defaults = getDefaultPermissions(role.name);
  return {
    ...role,
    defaultPermissions: defaults,
    hasDefault: Boolean(defaults),
    isCustomized: defaults ? differsFromDefault(role.name, keys) : false,
    isFullAccess: isFullAccessRole(role.name),
  };
};

/** Turns permission keys or ids into keys, rejecting unknown ones. */
async function resolveKeys(prisma: PrismaService, input: RoleInput): Promise<string[] | undefined> {
  if (input.permissionKeys === undefined && input.permissionIds === undefined) return undefined;
  const keys = Array.isArray(input.permissionKeys) ? input.permissionKeys.map(String) : [];
  const ids = Array.isArray(input.permissionIds) ? input.permissionIds.map(String) : [];
  const rows = await prisma.permission.findMany({
    where: { OR: [{ key: { in: keys } }, { id: { in: ids } }] },
    select: { key: true, id: true },
  });
  const known = new Set(rows.flatMap((r) => [r.key, r.id]));
  const unknown = [...keys, ...ids].filter((k) => !known.has(k));
  if (unknown.length > 0) {
    throw new BadRequestException(`Unknown permission(s): ${unknown.join(', ')}`);
  }
  return Array.from(new Set(rows.map((r) => r.key)));
}

/**
 * System setup permissions come only from the Admin flag (or a full-access
 * role), so a role edit keeps whatever the role already had for them: it can
 * neither hand them out nor take them away from the admins.
 */
const withAdminKeysKept = (requested: string[], current: string[]) => [
  ...requested.filter((k) => !ADMIN_PERMISSIONS.includes(k)),
  ...current.filter((k) => ADMIN_PERMISSIONS.includes(k)),
];

function cleanText(value: unknown, max: number, label: string) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const text = String(value).trim();
  if (text.length > max) throw new BadRequestException(`${label} must be ${max} characters or less.`);
  return text;
}

async function audit(prisma: PrismaService, action: string, entityId: string, oldData: any, newData: any) {
  const userId = TenancyContext.userId;
  const organizationId = TenancyContext.organizationId;
  if (!userId || !organizationId) return;
  await prisma.auditLog.create({
    data: {
      organizationId,
      userId,
      action,
      model: 'Role',
      entityId,
      oldData: oldData ? JSON.parse(JSON.stringify(oldData)) : undefined,
      newData: newData ? JSON.parse(JSON.stringify(newData)) : undefined,
    },
  });
}

async function loadRole(prisma: PrismaService, id: string) {
  const role = await prisma.role.findFirst({
    where: { id, organizationId: orgId() },
    include: { permissions: { select: { id: true, key: true } }, _count: { select: { userOrganizations: true } } },
  });
  if (!role) throw new NotFoundException('Role not found.');
  return role;
}

@Controller('roles')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class RolesController {
  constructor(private prisma: PrismaService) {}

  @AllowAnyRole()
  @Get()
  async findAll() {
    const roles = await this.prisma.role.findMany({
      where: { organizationId: orgId() },
      include: {
        permissions: true,
        _count: { select: { userOrganizations: true } },
      },
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    });
    return roles.map(present);
  }

  @AllowAnyRole()
  @Get('permissions')
  async findAllPermissions() {
    return this.prisma.permission.findMany({ orderBy: { key: 'asc' } });
  }

  @RequirePermissions(Permission.MANAGE_ROLES)
  @Post()
  async create(@Body() data: RoleInput) {
    const organizationId = orgId();
    const name = cleanText(data.name, 50, 'Name');
    if (!name) throw new BadRequestException('Role name is required.');
    if (getDefaultPermissions(name) || isFullAccessRole(name)) {
      throw new ConflictException(`"${name}" is a built-in role name. Choose another name.`);
    }
    const clash = await this.prisma.role.findFirst({
      where: { organizationId, name: { equals: name, mode: 'insensitive' } },
      select: { id: true },
    });
    if (clash) throw new ConflictException(`A role named "${name}" already exists.`);

    const keys = withAdminKeysKept((await resolveKeys(this.prisma, data)) || [], []);
    const role = await this.prisma.role.create({
      data: {
        name,
        description: cleanText(data.description, 150, 'Description') ?? null,
        externalId: cleanText(data.externalId, 50, 'External ID') || null,
        organizationId,
        permissions: { connect: keys.map((key) => ({ key })) },
      },
      include: { permissions: true, _count: { select: { userOrganizations: true } } },
    });
    await audit(this.prisma, 'CREATE', role.id, null, { name: role.name, permissions: keys });
    return present(role);
  }

  /**
   * Changes a role. Built-in roles keep their name (the app's rules use it),
   * but their description and permissions can be changed; a built-in role
   * whose list then differs from its default shows as Customized.
   */
  @RequirePermissions(Permission.MANAGE_ROLES)
  @Patch(':id')
  async update(@Param('id') id: string, @Body() data: RoleInput) {
    const role = await loadRole(this.prisma, id);
    const currentKeys = role.permissions.map((p) => p.key);
    const builtIn = Boolean(getDefaultPermissions(role.name)) || isFullAccessRole(role.name);

    const name = cleanText(data.name, 50, 'Name');
    if (name !== undefined && name !== role.name) {
      if (builtIn) throw new BadRequestException('Built-in roles cannot be renamed.');
      if (!name) throw new BadRequestException('Role name is required.');
      const clash = await this.prisma.role.findFirst({
        where: { organizationId: role.organizationId, id: { not: id }, name: { equals: name, mode: 'insensitive' } },
        select: { id: true },
      });
      if (clash) throw new ConflictException(`A role named "${name}" already exists.`);
    }

    const requested = await resolveKeys(this.prisma, data);
    if (requested !== undefined && isFullAccessRole(role.name)) {
      throw new BadRequestException(`${role.name} always has full access; its permissions cannot be changed.`);
    }
    const keys = requested !== undefined ? withAdminKeysKept(requested, currentKeys) : undefined;
    const finalKeys = keys ?? currentKeys;

    const updated = await this.prisma.role.update({
      where: { id },
      data: {
        ...(name !== undefined && !builtIn && { name: name as string }),
        ...(data.description !== undefined && { description: cleanText(data.description, 150, 'Description') }),
        ...(data.externalId !== undefined && { externalId: cleanText(data.externalId, 50, 'External ID') || null }),
        ...(keys !== undefined && { permissions: { set: keys.map((key) => ({ key })) } }),
        isCustomized: differsFromDefault(role.name, finalKeys),
      },
      include: { permissions: true, _count: { select: { userOrganizations: true } } },
    });
    await audit(
      this.prisma,
      'UPDATE',
      id,
      { name: role.name, description: role.description, permissions: currentKeys },
      { name: updated.name, description: updated.description, permissions: finalKeys },
    );
    return present(updated);
  }

  /** Puts a built-in role back to its default permissions. */
  @RequirePermissions(Permission.MANAGE_ROLES)
  @Post(':id/reset')
  async resetToDefault(@Param('id') id: string) {
    const role = await loadRole(this.prisma, id);
    const defaults = getDefaultPermissions(role.name);
    if (!defaults) throw new BadRequestException('Only built-in roles have a default to reset to.');
    const currentKeys = role.permissions.map((p) => p.key);
    // System setup keys stay as they are (they come from the Admin flag).
    const keys = withAdminKeysKept(defaults, currentKeys);

    await this.prisma.permission.createMany({
      data: keys.map((key) => ({ key, name: key })),
      skipDuplicates: true,
    });
    const updated = await this.prisma.role.update({
      where: { id },
      data: { permissions: { set: keys.map((key) => ({ key })) }, isCustomized: differsFromDefault(role.name, keys) },
      include: { permissions: true, _count: { select: { userOrganizations: true } } },
    });
    await audit(this.prisma, 'RESET_TO_DEFAULT', id, { permissions: currentKeys }, { permissions: keys });
    return present(updated);
  }

  @RequirePermissions(Permission.MANAGE_ROLES)
  @Delete(':id')
  async remove(@Param('id') id: string) {
    const role = await loadRole(this.prisma, id);
    if (role.isSystem || getDefaultPermissions(role.name) || isFullAccessRole(role.name)) {
      throw new BadRequestException('Built-in roles cannot be deleted.');
    }
    if (role._count.userOrganizations > 0) {
      throw new ConflictException(
        `${role._count.userOrganizations} people still have the role "${role.name}". Move them to another role first.`,
      );
    }
    const pendingInvites = await this.prisma.invitation.count({ where: { roleId: id } });
    if (pendingInvites > 0) {
      throw new ConflictException(`${pendingInvites} invitation(s) use the role "${role.name}". Cancel or change them first.`);
    }
    const steps = await this.prisma.approvalStep.count({ where: { roleId: id } });
    if (steps > 0) {
      throw new ConflictException(`The role "${role.name}" is used in ${steps} approval step(s). Change those steps first.`);
    }
    await this.prisma.role.delete({ where: { id } });
    await audit(this.prisma, 'DELETE', id, { name: role.name, permissions: role.permissions.map((p) => p.key) }, null);
    return { message: `Role "${role.name}" deleted.` };
  }
}
