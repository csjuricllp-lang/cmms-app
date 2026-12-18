import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateMeterDto } from './dto/create-meter.dto';
import { UpdateMeterDto } from './dto/update-meter.dto';
import { PreventiveMaintenanceService } from '../preventive-maintenance/preventive-maintenance.service';
import { TenancyContext } from '../common/tenancy.context';

@Injectable()
export class MetersService {
  constructor(
    private prisma: PrismaService,
    private preventiveMaintenanceService: PreventiveMaintenanceService,
  ) {}

  /** Checks linked records belong to this company; returns the membership id for the worker. */
  private async resolveLinks(dto: {
    assetId?: string;
    categoryId?: string | null;
    assignedToId?: string | null;
  }): Promise<string | null | undefined> {
    const organizationId = TenancyContext.organizationId || '';
    if (dto.assetId) {
      const asset = await this.prisma.asset.findFirst({
        where: { id: dto.assetId, organizationId, deletedAt: null },
        select: { id: true },
      });
      if (!asset) throw new BadRequestException('The selected asset was not found.');
    }
    if (dto.categoryId) {
      const category = await this.prisma.category.findFirst({
        where: { id: dto.categoryId, organizationId },
        select: { id: true },
      });
      if (!category) throw new BadRequestException('The selected category was not found.');
    }
    if (dto.assignedToId === undefined) return undefined;
    if (!dto.assignedToId) return null;
    // The form may send either the membership id or the user id
    const member = await this.prisma.userOrganization.findFirst({
      where: {
        organizationId,
        OR: [{ id: dto.assignedToId }, { userId: dto.assignedToId }],
      },
      select: { id: true },
    });
    if (!member) throw new BadRequestException('The selected worker was not found.');
    return member.id;
  }

  async create(createMeterDto: CreateMeterDto) {
    const data = { ...createMeterDto };
    // organizationId always comes from the signed-in company, never the form
    const { assignedToId, locationId, categoryId, imageUrl, organizationId: _ignored, ...restDto } = data;

    const actualAssignedToId =
      (await this.resolveLinks({ assetId: restDto.assetId, categoryId, assignedToId: assignedToId || undefined })) ||
      undefined;

    // Auto-inherit location from asset if not explicitly provided
    let resolvedLocationId = locationId || undefined;
    if (!resolvedLocationId && restDto.assetId) {
      const linkedAsset = await this.prisma.asset.findUnique({
        where: { id: restDto.assetId },
        select: { locationId: true },
      });
      if (linkedAsset?.locationId) {
        resolvedLocationId = linkedAsset.locationId;
      }
    }

    return this.prisma.meter.create({
      data: {
        ...restDto,
        locationId: resolvedLocationId,
        categoryId: categoryId || undefined,
        imageUrl: imageUrl || undefined,
        assignedToId: actualAssignedToId,
        organizationId: TenancyContext.organizationId || '',
      },
      include: {
        asset: { include: { location: true } },
        location: true,
        category: true,
        assignedTo: { include: { user: true } },
      },
    });
  }

  async findAll(archived = false) {
    const organizationId = TenancyContext.organizationId;
    return this.prisma.meter.findMany({
      where: {
        organizationId,
        deletedAt: archived ? { not: null } : null,
      },
      include: {
        asset: { include: { location: true } },
        location: true,
        category: true,
        assignedTo: { include: { user: true } },
      },
    });
  }

  async findOne(id: string, includeArchived = false) {
    const organizationId = TenancyContext.organizationId;
    const meter = await this.prisma.meter.findFirst({
      where: {
        id,
        organizationId,
        showArchived: includeArchived ? true : undefined,
      } as any,
      include: {
        asset: { include: { location: true } },
        location: true,
        category: true,
        assignedTo: { include: { user: true } },
        readings: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!meter) {
      throw new NotFoundException(`Meter with ID ${id} not found`);
    }

    if (meter.readings && meter.readings.length > 0) {
      const userOrgIds = meter.readings
        .map((r) => r.recordedById)
        .filter(Boolean) as string[];
      const userOrgs =
        userOrgIds.length > 0
          ? await this.prisma.userOrganization.findMany({
              where: { id: { in: userOrgIds } },
              include: { user: true },
            })
          : [];
      const userOrgMap = new Map(userOrgs.map((uo) => [uo.id, uo]));
      (meter as any).readings = meter.readings.map((r) => {
        const uo = r.recordedById ? userOrgMap.get(r.recordedById) : null;
        return {
          ...r,
          user: uo
            ? {
                name: uo.user.name,
                email: uo.user.email,
              }
            : { name: 'System User' },
        };
      });
    }

    return meter;
  }

  async update(id: string, updateMeterDto: UpdateMeterDto) {
    await this.findOne(id);
    // organizationId and the reading total can't be changed through an edit
    const { assignedToId, organizationId: _ignored, currentValue: _cv, ...rest } =
      updateMeterDto as any;

    const actualAssignedToId = await this.resolveLinks({
      assetId: rest.assetId,
      categoryId: rest.categoryId,
      assignedToId,
    });
    if (rest.categoryId === '') rest.categoryId = null;
    if (rest.locationId === '') rest.locationId = null;

    return this.prisma.meter.update({
      where: { id },
      data: {
        ...rest,
        assignedToId: actualAssignedToId,
      } as any,
      include: {
        asset: { include: { location: true } },
        location: true,
        category: true,
        assignedTo: { include: { user: true } },
      },
    });
  }

  async remove(id: string) {
    const meter = await this.findOne(id, true);

    if (meter.deletedAt !== null) {
      // Sequential deleteMany/updateMany calls: inside a batch $transaction the
      // tenancy/soft-delete extension runs its own queries outside the
      // transaction and the request hangs. forceHardDelete makes the meter row
      // really go (a plain delete would only soft-delete it again).
      await this.prisma.pMSchedule.updateMany({
        where: { meterId: id },
        data: { meterId: null },
      });
      await this.prisma.meterReading.deleteMany({
        where: { meterId: id },
      });
      await this.prisma.meter.deleteMany({
        where: { id, showArchived: true, forceHardDelete: true } as any,
      });
      return { message: 'Meter permanently deleted successfully' };
    } else {
      await this.prisma.$transaction([
        this.prisma.pMSchedule.updateMany({
          where: { meterId: id },
          data: { meterId: null },
        }),
        this.prisma.meter.update({
          where: { id },
          data: { deletedAt: new Date() },
        }),
      ]);
      return { message: 'Meter archived successfully' };
    }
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

  async getReadings(meterId: string) {
    await this.findOne(meterId);
    const readings = await this.prisma.meterReading.findMany({
      where: { meterId },
      orderBy: { createdAt: 'desc' },
    });

    // Fetch user details for each reading if recordedById is set
    const userOrgIds = readings
      .map((r) => r.recordedById)
      .filter(Boolean) as string[];
    const userOrgs =
      userOrgIds.length > 0
        ? await this.prisma.userOrganization.findMany({
            where: { id: { in: userOrgIds } },
            include: { user: true },
          })
        : [];

    const userOrgMap = new Map(userOrgs.map((uo) => [uo.id, uo]));

    return readings.map((r) => {
      const uo = r.recordedById ? userOrgMap.get(r.recordedById) : null;
      return {
        ...r,
        user: uo
          ? {
              name: uo.user.name,
              email: uo.user.email,
            }
          : { name: 'System User' },
      };
    });
  }

  async addReading(createMeterReadingDto: any, userOrgId?: string) {
    const meter = await this.findOne(createMeterReadingDto.meterId);

    const value = Number(createMeterReadingDto.value);
    if (
      createMeterReadingDto.value === null ||
      createMeterReadingDto.value === '' ||
      !Number.isFinite(value) ||
      Math.abs(value) > 1e12
    ) {
      throw new BadRequestException('Enter a valid number for the reading.');
    }
    createMeterReadingDto.value = value;

    // A lower reading is usually a typo on running-hour or distance meters, but
    // gauges (pressure, level, temperature) do go down, and "falls below"
    // triggers depend on it. Lower readings need an explicit confirmation.
    const hasReadings = (meter.readings?.length ?? 0) > 0;
    if (
      hasReadings &&
      meter.currentValue !== null &&
      value < Number(meter.currentValue) &&
      !createMeterReadingDto.allowDecrease
    ) {
      throw new BadRequestException(
        `New reading (${value}) is lower than the current reading (${meter.currentValue}). Confirm to save a lower reading.`,
      );
    }

    const organizationId = TenancyContext.organizationId || meter.organizationId;

    const reading = await this.prisma.meterReading.create({
      data: {
        value: createMeterReadingDto.value,
        meterId: createMeterReadingDto.meterId,
        recordedById: userOrgId || null,
        notes: createMeterReadingDto.notes || null,
        organizationId,
      },
    });

    // --- Preventive Maintenance Trigger Check ---
    // Meter PMs on this meter whose trigger the new reading reaches
    // ("falls below" triggers fire when the reading drops to the limit).
    const meterPMs = await this.prisma.pMSchedule.findMany({
      where: {
        meterId: createMeterReadingDto.meterId,
        organizationId,
        deletedAt: null,
        isActive: true,
        status: 'ACTIVE',
        frequencyType: { in: ['METER', 'HYBRID'] },
        nextMeterReading: { not: null },
      },
    });
    const newValue = Number(createMeterReadingDto.value);
    const triggeredPMs = meterPMs.filter((s) => {
      const limit = Number(s.nextMeterReading);
      return String(s.meterTriggerType || '').includes('FALLS_BELOW')
        ? newValue <= limit
        : newValue >= limit;
    });

    // Update current value on the meter record
    await this.prisma.meter.update({
      where: { id: createMeterReadingDto.meterId },
      data: { currentValue: createMeterReadingDto.value },
    });

    // Actually generate the Work Orders synchronously since BullMQ is disabled
    if (triggeredPMs.length > 0) {
      // Execute in background so it doesn't delay the API response
      TenancyContext.runAsync(
        {
          organizationId: TenancyContext.organizationId || '',
          userId: 'SYSTEM',
          userOrgId: 'SYSTEM',
          role: 'SYSTEM',
          teamIds: [],
          locationIds: [],
          permissions: [],
        },
        () => this.preventiveMaintenanceService.processMeterSchedules(),
      ).catch((e) => console.error('Error processing PM schedules', e));
    }

    return { ...reading, triggeredPMs };
  }

  async deleteReading(meterId: string, readingId: string) {
    const reading = await this.prisma.meterReading.findFirst({
      where: { id: readingId, meterId },
    });
    if (!reading) {
      throw new NotFoundException(`Meter reading ${readingId} not found`);
    }

    await this.prisma.meterReading.delete({
      where: { id: readingId },
    });

    // Re-sync meter's currentValue to the most recent remaining reading (if any)
    const latest = await this.prisma.meterReading.findFirst({
      where: { meterId },
      orderBy: { createdAt: 'desc' },
    });

    await this.prisma.meter.update({
      where: { id: meterId },
      data: { currentValue: latest ? latest.value : 0 },
    });

    return { success: true };
  }

  async bulkDeleteReadings(meterId: string, readingIds: string[]) {
    await this.prisma.meterReading.deleteMany({
      where: {
        meterId,
        id: { in: readingIds },
      },
    });

    // Re-sync meter's currentValue to the most recent remaining reading (if any)
    const latest = await this.prisma.meterReading.findFirst({
      where: { meterId },
      orderBy: { createdAt: 'desc' },
    });

    await this.prisma.meter.update({
      where: { id: meterId },
      data: { currentValue: latest ? latest.value : 0 },
    });

    return { success: true, count: readingIds.length };
  }
}
