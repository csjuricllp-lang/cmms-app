import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TenancyContext } from '../common/tenancy.context';

@Injectable()
export class FeatureFlagService {
  constructor(private prisma: PrismaService) {}

  /**
   * Check if a feature is enabled for the current organization
   * 1. Check GlobalFeatureFlag table (If ON, it's enabled for everyone)
   * 2. Check FeatureFlag table for explicit tenant overrides (Beta testing)
   * 3. Fallback to organization.featureFlags (Legacy/JSON field)
   */
  async isEnabled(key: string, organizationId?: string): Promise<boolean> {
    const orgId = organizationId || TenancyContext.organizationId;

    // 1. Check Global Status
    const globalFlag = await this.prisma.globalFeatureFlag.findUnique({
      where: { key },
    });

    // If it's globally turned ON, everyone gets it immediately.
    if (globalFlag?.status === 'ON') {
      return true;
    }

    if (!orgId) return false;

    // 2. Check explicit Tenant Override
    const tenantOverride = await this.prisma.featureFlag.findUnique({
      where: {
        organizationId_key: {
          organizationId: orgId,
          key,
        },
      },
    });

    // If an explicit override exists, respect it (true or false)
    if (tenantOverride !== null) {
      return tenantOverride.enabled;
    }

    // 3. Fallback to Legacy JSON
    const organization = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { featureFlags: true },
    });

    if (
      organization?.featureFlags &&
      typeof organization.featureFlags === 'object'
    ) {
      const flags = organization.featureFlags as Record<string, any>;
      return !!flags[key];
    }

    return false;
  }

  async updateFlag(key: string, enabled: boolean, organizationId?: string) {
    const orgId = organizationId || TenancyContext.organizationId;
    if (!orgId)
      throw new InternalServerErrorException('Organization ID missing.');

    return this.prisma.featureFlag.upsert({
      where: {
        organizationId_key: {
          organizationId: orgId,
          key,
        },
      },
      update: { enabled },
      create: {
        organizationId: orgId,
        key,
        enabled,
      },
    });
  }
}
