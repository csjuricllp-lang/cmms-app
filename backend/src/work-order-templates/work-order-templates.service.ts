import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TenancyContext } from '../common/tenancy.context';

@Injectable()
export class WorkOrderTemplatesService {
  constructor(private prisma: PrismaService) {}

  async findAll() {
    const organizationId = TenancyContext.organizationId;
    return this.prisma.workOrderTemplate.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const organizationId = TenancyContext.organizationId;
    const template = await this.prisma.workOrderTemplate.findFirst({
      where: { id, organizationId, deletedAt: null },
    });
    if (!template) throw new NotFoundException('Work order template not found');
    return template;
  }

  async create(dto: any) {
    const organizationId = TenancyContext.organizationId || '';
    const createdById = TenancyContext.userOrgId;
    return this.prisma.workOrderTemplate.create({
      data: {
        name: dto.name,
        description: dto.description,
        category: dto.category,
        priority: dto.priority ?? 'Medium',
        estimatedHours: dto.estimatedHours,
        tasks: dto.tasks ?? [],
        parts: dto.parts ?? [],
        checklistId: dto.checklistId || null,
        signatureRequired: dto.signatureRequired ?? false,
        requiresLOTO: dto.requiresLOTO ?? false,
        assetId: dto.assetId || null,
        locationId: dto.locationId || null,
        assignedToId: dto.assignedToId || null,
        assignedTeamId: dto.assignedTeamId || null,
        organizationId,
        createdById: createdById || null,
      },
    });
  }

  async update(id: string, dto: any) {
    await this.findOne(id);
    return this.prisma.workOrderTemplate.update({
      where: { id },
      data: dto,
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.workOrderTemplate.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return { message: 'Template deleted successfully' };
  }
}
