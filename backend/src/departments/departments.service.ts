import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateDepartmentDto,
  UpdateDepartmentDto,
  deriveDefaultDepartmentCode,
} from './dto/department.dto';

export async function ensureDepartmentForLocationInTx(
  tx: any,
  organizationId: string,
  location: { id: string; name: string },
): Promise<{ id: string; code: string; name: string }> {
  const existingByLoc = await tx.department.findFirst({
    where: { organizationId, locationId: location.id },
    select: { id: true, code: true, name: true },
  });
  if (existingByLoc) {
    return existingByLoc;
  }

  const existingDepts = await tx.department.findMany({
    where: { organizationId },
    select: { id: true, code: true, name: true, locationId: true },
  });

  const usedCodes = new Set(
    existingDepts.map((d: any) => String(d.code || '').toUpperCase()),
  );
  const usedNames = new Set(
    existingDepts.map((d: any) => String(d.name || '').trim().toLowerCase()),
  );

  // Adopt unlinked matching-name department if it has no locationId yet
  const unlinkedSameName = existingDepts.find(
    (d: any) =>
      !d.locationId &&
      String(d.name || '').trim().toLowerCase() ===
        String(location.name || '').trim().toLowerCase(),
  );
  if (unlinkedSameName) {
    return tx.department.update({
      where: { id: unlinkedSameName.id },
      data: { locationId: location.id, isActive: true },
      select: { id: true, code: true, name: true },
    });
  }

  const baseCode = deriveDefaultDepartmentCode(location.name);
  let candidateCode = baseCode;
  if (usedCodes.has(candidateCode)) {
    const trailingDigits = String(location.name || '').match(/(\d+)$/)?.[1];
    const prefix3 = baseCode.slice(0, 3);
    if (trailingDigits && !usedCodes.has(`${prefix3}${trailingDigits.slice(-1)}`)) {
      candidateCode = `${prefix3}${trailingDigits.slice(-1)}`;
    } else {
      const suffixes = '23456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      let found = '';
      for (const ch of suffixes) {
        const next = `${prefix3}${ch}`;
        if (!usedCodes.has(next)) {
          found = next;
          break;
        }
      }
      candidateCode = found || `${baseCode.slice(0, 2)}${Date.now().toString(36).slice(-2).toUpperCase()}`;
    }
  }

  let candidateName = String(location.name || '').trim() || candidateCode;
  if (usedNames.has(candidateName.toLowerCase())) {
    candidateName = `${candidateName} (${candidateCode})`;
  }

  try {
    return await tx.department.create({
      data: {
        name: candidateName,
        code: candidateCode,
        locationId: location.id,
        isMaintenance: false,
        isActive: true,
        organizationId,
      },
      select: { id: true, code: true, name: true },
    });
  } catch {
    const retry = await tx.department.findFirst({
      where: { organizationId, locationId: location.id },
      select: { id: true, code: true, name: true },
    });
    if (retry) return retry;
    throw new BadRequestException('Failed to resolve department for selected location.');
  }
}

@Injectable()
export class DepartmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(organizationId: string, includeInactive = false) {
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    return this.prisma.department.findMany({
      where: {
        organizationId,
        ...(includeInactive ? {} : { isActive: true }),
      },
      include: {
        _count: {
          select: {
            requests: { where: { deletedAt: null } },
          },
        },
      },
      orderBy: [{ name: 'asc' }],
    });
  }

  async findPublicByOrganization(organizationId: string) {
    if (!organizationId) {
      throw new BadRequestException('Organization ID is required.');
    }

    const org = await this.prisma.organization.findFirst({
      where: { id: organizationId, deletedAt: null },
      select: { id: true },
    });
    if (!org) {
      throw new NotFoundException('Organization not found.');
    }

    const locations = await this.prisma.location.findMany({
      where: {
        organizationId,
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        parentId: true,
        type: true,
      },
      orderBy: [{ name: 'asc' }],
    });

    return locations.map((loc) => ({
      id: loc.id,
      name: loc.name,
      parentId: loc.parentId,
      type: loc.type,
      code: deriveDefaultDepartmentCode(loc.name),
    }));
  }

  private async ensureUniqueNameAndCode(
    organizationId: string,
    name: string,
    code: string,
    excludeId?: string,
  ) {
    const duplicate = await this.prisma.department.findFirst({
      where: {
        organizationId,
        ...(excludeId ? { id: { not: excludeId } } : {}),
        OR: [
          { name: { equals: name, mode: 'insensitive' } },
          { code: { equals: code, mode: 'insensitive' } },
        ],
      },
      select: { id: true, name: true, code: true },
    });

    if (!duplicate) return;

    if (duplicate.code.toUpperCase() === code.toUpperCase()) {
      throw new ConflictException(
        `Department code "${code}" is already in use by "${duplicate.name}". Please choose a unique 2–4 character code.`,
      );
    }

    throw new ConflictException(
      `A department named "${duplicate.name}" already exists in this organization.`,
    );
  }

  async create(organizationId: string, dto: CreateDepartmentDto) {
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    const name = String(dto.name || '').trim();
    if (!name) {
      throw new BadRequestException('Department name is required.');
    }

    const code = (
      dto.code ? dto.code.trim() : deriveDefaultDepartmentCode(name)
    ).toUpperCase();

    if (!/^[A-Z0-9]{2,4}$/.test(code)) {
      throw new BadRequestException(
        'Department code must be 2 to 4 uppercase letters or digits.',
      );
    }

    await this.ensureUniqueNameAndCode(organizationId, name, code);

    return this.prisma.department.create({
      data: {
        name,
        code,
        description: dto.description?.trim() || null,
        isMaintenance: Boolean(dto.isMaintenance),
        isActive: dto.isActive ?? true,
        organizationId,
      },
      include: {
        _count: {
          select: {
            requests: { where: { deletedAt: null } },
          },
        },
      },
    });
  }

  async update(id: string, organizationId: string, dto: UpdateDepartmentDto) {
    const existing = await this.prisma.department.findFirst({
      where: { id, organizationId },
    });

    if (!existing) {
      throw new NotFoundException('Department not found.');
    }

    const nextName =
      dto.name !== undefined ? String(dto.name).trim() : existing.name;
    if (!nextName) {
      throw new BadRequestException('Department name cannot be empty.');
    }

    const nextCode =
      dto.code !== undefined
        ? String(dto.code).trim().toUpperCase()
        : existing.code;
    if (!/^[A-Z0-9]{2,4}$/.test(nextCode)) {
      throw new BadRequestException(
        'Department code must be 2 to 4 uppercase letters or digits.',
      );
    }

    await this.ensureUniqueNameAndCode(organizationId, nextName, nextCode, id);

    return this.prisma.department.update({
      where: { id },
      data: {
        name: nextName,
        code: nextCode,
        ...(dto.description !== undefined && {
          description: dto.description?.trim() || null,
        }),
        ...(dto.isMaintenance !== undefined && {
          isMaintenance: Boolean(dto.isMaintenance),
        }),
        ...(dto.isActive !== undefined && { isActive: Boolean(dto.isActive) }),
      },
      include: {
        _count: {
          select: {
            requests: { where: { deletedAt: null } },
          },
        },
      },
    });
  }

  async remove(id: string, organizationId: string) {
    const department = await this.prisma.department.findFirst({
      where: { id, organizationId },
      include: {
        _count: {
          select: {
            requests: true,
          },
        },
      },
    });

    if (!department) {
      throw new NotFoundException('Department not found.');
    }

    const { requests } = department._count;
    if (requests > 0) {
      throw new BadRequestException(
        'Cannot delete a department linked to existing requests. Deactivate it instead so request numbers are never reused.',
      );
    }

    await this.prisma.department.delete({ where: { id } });
    return { message: 'Department deleted successfully.' };
  }
}

