import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class FeatureFlagsAdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getSystemFlags() {
    // 1. Get all global flags
    const globalFlags = await this.prisma.globalFeatureFlag.findMany({
      orderBy: { createdAt: 'desc' },
    });

    // 2. Count overrides for each flag
    const overrideCounts = await this.prisma.featureFlag.groupBy({
      by: ['key'],
      _count: {
        organizationId: true,
      },
      where: {
        enabled: true,
      },
    });

    const overrideMap = new Map(
      overrideCounts.map((c) => [c.key, c._count.organizationId]),
    );

    return globalFlags.map((flag) => ({
      id: flag.key,
      name: flag.name,
      description: flag.description,
      status: flag.status,
      overrides: overrideMap.get(flag.key) || 0,
    }));
  }

  async updateGlobalStatus(key: string, status: string) {
    const flag = await this.prisma.globalFeatureFlag.findUnique({
      where: { key },
    });
    if (!flag) throw new NotFoundException('Feature flag not found');

    return this.prisma.globalFeatureFlag.update({
      where: { key },
      data: { status },
    });
  }

  async getOverrides(key: string) {
    const overrides = await this.prisma.featureFlag.findMany({
      where: { key, enabled: true },
      include: {
        organization: {
          select: { id: true, name: true },
        },
      },
    });

    return overrides.map((o) => ({
      id: o.organization.id,
      name: o.organization.name,
    }));
  }

  async addOverride(key: string, organizationId: string) {
    return this.prisma.featureFlag.upsert({
      where: {
        organizationId_key: {
          organizationId,
          key,
        },
      },
      create: {
        organizationId,
        key,
        enabled: true,
      },
      update: {
        enabled: true,
      },
    });
  }

  async removeOverride(key: string, organizationId: string) {
    return this.prisma.featureFlag.delete({
      where: {
        organizationId_key: {
          organizationId,
          key,
        },
      },
    });
  }

  // Seed default flags if they don't exist
  async seedDefaultFlags() {
    const defaultFlags = [
      {
        key: 'BETA_AI_ASSISTANT',
        name: 'AI Diagnostic Assistant',
        description: 'Enable the AI assistant for troubleshooting work orders.',
        status: 'OFF',
      },
      {
        key: 'BETA_NEW_ROUTING',
        name: 'V2 Assignment Routing',
        description: 'New routing algorithm for automatically assigning tasks.',
        status: 'PARTIAL',
      },
      {
        key: 'BETA_MOBILE_OFFLINE',
        name: 'Advanced Offline Mode',
        description: 'Allows full offline cache sync for mobile apps.',
        status: 'ON',
      },
      {
        key: 'EXPERIMENTAL_ANALYTICS',
        name: 'Real-time Analytics Engine',
        description: 'Test the new WebSockets based analytics dashboard.',
        status: 'OFF',
      },
    ];

    for (const flag of defaultFlags) {
      await this.prisma.globalFeatureFlag.upsert({
        where: { key: flag.key },
        create: flag,
        update: {},
      });
    }
  }
}
