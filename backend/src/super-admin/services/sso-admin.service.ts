import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Prisma } from '@prisma/client';

@Injectable()
export class SsoAdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getSsoConfig(organizationId: string) {
    return this.prisma.ssoConfig.findUnique({
      where: { organizationId },
    });
  }

  async upsertSsoConfig(
    organizationId: string,
    data: {
      provider: string;
      isEnabled: boolean;
      entryPoint: string;
      issuer: string;
      cert: string;
      attributeMapping?: any;
    },
  ) {
    // Ensure the organization exists
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
    });

    if (!org) {
      throw new NotFoundException(
        `Organization with ID ${organizationId} not found`,
      );
    }

    return this.prisma.ssoConfig.upsert({
      where: { organizationId },
      update: {
        provider: data.provider,
        isEnabled: data.isEnabled,
        entryPoint: data.entryPoint,
        issuer: data.issuer,
        cert: data.cert,
        attributeMapping: data.attributeMapping || Prisma.JsonNull,
      },
      create: {
        organizationId,
        provider: data.provider,
        isEnabled: data.isEnabled,
        entryPoint: data.entryPoint,
        issuer: data.issuer,
        cert: data.cert,
        attributeMapping: data.attributeMapping || Prisma.JsonNull,
      },
    });
  }

  async deleteSsoConfig(organizationId: string) {
    try {
      await this.prisma.ssoConfig.delete({
        where: { organizationId },
      });
      return { success: true };
    } catch (e) {
      // If it doesn't exist, we don't need to throw an error on delete
      return { success: true };
    }
  }
}
