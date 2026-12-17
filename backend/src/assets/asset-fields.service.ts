import { Injectable, ConflictException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AssetFieldsService {
  constructor(private prisma: PrismaService) {}

  async findAll(organizationId: string, entityType: string = 'ASSET') {
    return this.prisma.assetField.findMany({
      where: {
        OR: [{ organizationId }, { isSystem: true }],
        entityType,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(organizationId: string, data: any) {
    if (!data.label || typeof data.label !== 'string' || !data.label.trim()) {
      throw new BadRequestException('Field label is required.');
    }

    const cleanLabel = data.label.trim();
    const entityType = data.entityType || 'ASSET';

    const existing = await this.prisma.assetField.findFirst({
      where: {
        label: cleanLabel,
        entityType,
        organizationId,
      },
    });

    if (existing) {
      throw new ConflictException(`A custom field named "${cleanLabel}" already exists.`);
    }

    // Clean precision so it never passes NaN or negative values
    const precision =
      typeof data.precision === 'number' && !isNaN(data.precision)
        ? Math.max(0, Math.min(6, data.precision))
        : null;

    // Filter valid non-empty options for dropdown fields
    const options = Array.isArray(data.options)
      ? data.options.filter((o: any) => typeof o === 'string' && o.trim().length > 0)
      : [];

    return this.prisma.assetField.create({
      data: {
        label: cleanLabel,
        type: data.type || 'Single Line Text',
        entityType,
        options,
        precision,
        isSystem: Boolean(data.isSystem),
        organizationId,
      },
    });
  }

  async remove(id: string, organizationId: string) {
    return this.prisma.assetField.deleteMany({
      where: { id, organizationId },
    });
  }
}
