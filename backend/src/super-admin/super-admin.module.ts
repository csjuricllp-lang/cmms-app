import { Module, Global } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { PlatformAnalyticsController } from './controllers/platform-analytics.controller';
import { OrganizationsAdminController } from './controllers/organizations-admin.controller';
import { UsersAdminController } from './controllers/users-admin.controller';
import { ImpersonationController } from './controllers/impersonation.controller';
import { SubscriptionAdminController } from './controllers/subscription-admin.controller';
import { BillingAdminController } from './controllers/billing-admin.controller';
import { UsageAdminController } from './controllers/usage-admin.controller';
import { QueuesAdminController } from './controllers/queues-admin.controller';
import { SsoAdminController } from './controllers/sso-admin.controller';
import { BroadcastsAdminController } from './controllers/broadcasts-admin.controller';

import { FeatureFlagsAdminController } from './controllers/feature-flags-admin.controller';
import { SystemConfigurationController } from './controllers/system-configuration.controller';
import { SystemLogsAdminController } from './controllers/system-logs-admin.controller';
import { SecurityAdminController } from './controllers/security-admin.controller';
import { DataAdminController } from './controllers/data-admin.controller';
import { SupportAdminController } from './controllers/support-admin.controller';
import { InternalToolsController } from './controllers/internal-tools.controller';

import { PlatformAnalyticsService } from './services/platform-analytics.service';
import { OrganizationsAdminService } from './services/organizations-admin.service';
import { UsersAdminService } from './services/users-admin.service';
import { ImpersonationService } from './services/impersonation.service';
import { SubscriptionAdminService } from './services/subscription-admin.service';
import { BillingAdminService } from './services/billing-admin.service';
import { UsageAdminService } from './services/usage-admin.service';
import { QueuesAdminService } from './services/queues-admin.service';
import { SsoAdminService } from './services/sso-admin.service';
import { BroadcastsAdminService } from './services/broadcasts-admin.service';
import { FeatureFlagsAdminService } from './services/feature-flags-admin.service';
import { SystemConfigurationService } from './services/system-configuration.service';
import { SecurityAdminService } from './services/security-admin.service';
import { DataAdminService } from './services/data-admin.service';
import { SupportAdminService } from './services/support-admin.service';
import { InternalToolsService } from './services/internal-tools.service';
import { CronHealthModule } from '../cron-health/cron-health.module';
import { NotificationsModule } from '../notifications/notifications.module';

import { AuthModule } from '../auth/auth.module';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';

@Global()
@Module({
  imports: [
    PrismaModule,
    CronHealthModule,
    AuthModule,
    NotificationsModule,
    AuditLogsModule,
  ],
  controllers: [
    PlatformAnalyticsController,
    OrganizationsAdminController,
    UsersAdminController,
    ImpersonationController,
    SubscriptionAdminController,
    BillingAdminController,
    UsageAdminController,
    QueuesAdminController,
    SsoAdminController,
    BroadcastsAdminController,
    FeatureFlagsAdminController,
    SystemConfigurationController,
    SystemLogsAdminController,
    SecurityAdminController,
    DataAdminController,
    SupportAdminController,
    InternalToolsController,
  ],
  providers: [
    PlatformAnalyticsService,
    OrganizationsAdminService,
    UsersAdminService,
    ImpersonationService,
    SubscriptionAdminService,
    BillingAdminService,
    UsageAdminService,
    QueuesAdminService,
    SsoAdminService,
    BroadcastsAdminService,
    FeatureFlagsAdminService,
    SystemConfigurationService,
    SecurityAdminService,
    DataAdminService,
    SupportAdminService,
    InternalToolsService,
  ],
  exports: [BillingAdminService, SubscriptionAdminService],
})
export class SuperAdminModule {}
