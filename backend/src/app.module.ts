import { BillingModule } from './billing/billing.module';
import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { UploadLimitMiddleware } from './common/middlewares/upload-limit.middleware';
import { SuperAdminModule } from './super-admin/super-admin.module';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_INTERCEPTOR, APP_GUARD, APP_FILTER } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import { MaintenanceGuard } from './common/guards/maintenance.guard';
import { TenancyInterceptor } from './common/tenancy.interceptor';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { LocationsModule } from './locations/locations.module';
import { SettingsModule } from './settings/settings.module';
import { FilesModule } from './files/files.module';
import { AssetsModule } from './assets/assets.module';
import { MetersModule } from './meters/meters.module';
import { VendorsModule } from './vendors/vendors.module';
import { CustomersModule } from './customers/customers.module';
import { PartsModule } from './parts/parts.module';
import { PurchaseOrdersModule } from './purchase-orders/purchase-orders.module';
import { ChecklistsModule } from './checklists/checklists.module';
import { WorkOrdersModule } from './work-orders/work-orders.module';
import { WorkOrderTemplatesModule } from './work-order-templates/work-order-templates.module';
import { RequestsModule } from './requests/requests.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { DocumentsModule } from './documents/documents.module';
import { DataMigrationModule } from './data-migration/data-migration.module';
import { TeamsModule } from './teams/teams.module';
import { InvitationsModule } from './invitations/invitations.module';
import { MailModule } from './mail/mail.module';
import { AuditLogsModule } from './audit-logs/audit-logs.module';
import { NotificationsModule } from './notifications/notifications.module';
import { SupportTicketsModule } from './support-tickets/support-tickets.module';
import { SLAModule } from './sla/sla.module';
import { EventsModule } from './events/events.module';
import { QueuesModule } from './queues/queues.module';
import { FeatureFlagModule } from './feature-flags/feature-flag.module';
import { InventoryModule } from './inventory/inventory.module';
import { WorkflowModule } from './workflow/workflow.module';
import { ReportingModule } from './reporting/reporting.module';
import { ApiModule } from './api/api.module';
import { WebhookModule } from './webhooks/webhook.module';
import { SyncModule } from './sync/sync.module';
import { PreventiveMaintenanceModule } from './preventive-maintenance/preventive-maintenance.module';
import { CategoriesModule } from './categories/categories.module';
import { SavedViewsModule } from './saved-views/saved-views.module';
import { CustomStatusesModule } from './custom-statuses/custom-statuses.module';
import { ImportModule } from './import/import.module';
import { SearchModule } from './search/search.module';
import { SystemLogsModule } from './system-logs/system-logs.module';
import { CommonModule } from './common/common.module';
import { ShiftsModule } from './shifts/shifts.module';
import { SsoModule } from './sso/sso.module';
import { ApprovalChainsModule } from './approval-chains/approval-chains.module';
import { PermitsModule } from './permits/permits.module';
import { ScheduledReportsModule } from './scheduled-reports/scheduled-reports.module';
import { TagsModule } from './tags/tags.module';
import { DepartmentsModule } from './departments/departments.module';
import { ThrottlerModule } from '@nestjs/throttler';

import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { PermissionsGuard } from './auth/guards/permissions.guard';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        ttl: parseInt(process.env.THROTTLER_TTL || '60000', 10),
        limit: parseInt(process.env.THROTTLER_LIMIT || '1000', 10),
      },
    ]),
    PrismaModule,
    SuperAdminModule,
    UsersModule,
    AuthModule,
    LocationsModule,
    SettingsModule,
    FilesModule,
    AssetsModule,
    MetersModule,
    VendorsModule,
    CustomersModule,
    PartsModule,
    PurchaseOrdersModule,
    ChecklistsModule,
    WorkOrdersModule,
    WorkOrderTemplatesModule,
    RequestsModule,
    AnalyticsModule,
    DocumentsModule,
    DataMigrationModule,
    TeamsModule,
    InvitationsModule,
    MailModule,
    AuditLogsModule,
    NotificationsModule,
    SupportTicketsModule,
    SLAModule,
    EventsModule,
    QueuesModule,
    FeatureFlagModule,
    InventoryModule,
    WorkflowModule,
    ReportingModule,
    ApiModule,
    WebhookModule,
    SyncModule,
    PreventiveMaintenanceModule,
    CategoriesModule,
    SavedViewsModule,
    CustomStatusesModule,
    ImportModule,
    SearchModule,
    SystemLogsModule,
    CommonModule,
    ShiftsModule,
    ApprovalChainsModule,
    SsoModule,
    PermitsModule,
    ScheduledReportsModule,
    TagsModule,
    DepartmentsModule,
    BillingModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_INTERCEPTOR,
      useClass: TenancyInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      // After JwtAuthGuard so it knows who is calling (platform admins bypass).
      provide: APP_GUARD,
      useClass: MaintenanceGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionsGuard,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(UploadLimitMiddleware).forRoutes('*');
  }
}
