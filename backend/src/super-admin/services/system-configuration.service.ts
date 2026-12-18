import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { clearBillingCache } from '../../auth/org-access';
import { clearMaintenanceCache } from '../../common/guards/maintenance.guard';

@Injectable()
export class SystemConfigurationService {
  private readonly logger = new Logger(SystemConfigurationService.name);

  constructor(private prisma: PrismaService) {}

  async getConfiguration() {
    let config = await this.prisma.platformConfiguration.findUnique({
      where: { id: 'global' },
    });

    if (!config) {
      config = await this.prisma.platformConfiguration.create({
        data: { id: 'global' },
      });
    }

    return config;
  }

  async updateConfiguration(data: {
    maintenanceMode?: boolean;
    maintenanceMessage?: string;
    allowPublicRegistration?: boolean;
    maxUploadSizeMb?: number;
    sessionTimeoutHours?: number;
    enforceSubscriptionBilling?: boolean;
  }) {
    this.logger.warn(`Platform configuration updated: ${JSON.stringify(data)}`);
    const saved = await this.prisma.platformConfiguration.upsert({
      where: { id: 'global' },
      update: data,
      create: { id: 'global', ...data },
    });
    clearBillingCache();
    clearMaintenanceCache();
    return saved;
  }
}
