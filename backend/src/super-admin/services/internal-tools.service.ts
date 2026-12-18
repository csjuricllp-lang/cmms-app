import {
  BadRequestException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { CronHealthService } from './cron-health.service';
import { QueuesAdminService } from './queues-admin.service';
import { PrismaService } from '../../prisma/prisma.service';
import { faker } from '@faker-js/faker';
import { TenancyContext } from '../../common/tenancy.context';
import { AuditLogsService } from '../../audit-logs/audit-logs.service';

@Injectable()
export class InternalToolsService {
  constructor(
    private prisma: PrismaService,
    private auditLogsService: AuditLogsService,
    private cronHealth: CronHealthService,
    private queuesAdmin: QueuesAdminService,
  ) {}

  /**
   * Fake records only ever go into sandbox companies: ones created from the
   * Control Center, or with no members other than test accounts. A paying
   * customer's data is never touched.
   */
  private async assertSandbox(org: any) {
    if ((org.featureFlags as any)?.sandbox === true) return;
    const realMembers = await this.prisma.userOrganization.count({
      where: {
        organizationId: org.id,
        deletedAt: null,
        user: { isTester: false, NOT: { email: { endsWith: '@test.local' } } },
      },
    });
    if (realMembers > 0) {
      throw new BadRequestException(
        `"${org.name}" is a real company with ${realMembers} member(s). Test data can only be added to sandbox companies.`,
      );
    }
  }

  async seedData(organizationId: string, count: number, type: string) {
    try {
      const org = await this.prisma.organization.findUnique({
        where: { id: organizationId },
      });
      if (!org) throw new NotFoundException('Organization not found');
      await this.assertSandbox(org);

      const results = { count: 0, type };

      const store = {
        organizationId: organizationId,
        userId: TenancyContext.userId || 'SYSTEM_API',
        userOrgId: 'SYSTEM_API',
        role: 'OWNER',
        teamIds: [],
        locationIds: [],
        permissions: ['ALL'],
      };

      await TenancyContext.runAsync(store, async () => {
        switch (type) {
          case 'users':
            await this.seedUsers(organizationId, count);
            results.count = count;
            break;
          case 'assets':
            await this.seedAssets(organizationId, count);
            results.count = count;
            break;
          case 'work-orders':
            await this.seedWorkOrders(organizationId, count);
            results.count = count;
            break;
          case 'locations':
            await this.seedLocations(organizationId, count);
            results.count = count;
            break;
          case 'parts':
            await this.seedParts(organizationId, count);
            results.count = count;
            break;
          case 'vendors':
            await this.seedVendors(organizationId, count);
            results.count = count;
            break;
          case 'customers':
            await this.seedCustomers(organizationId, count);
            results.count = count;
            break;
          case 'pm-schedules':
            await this.seedPMSchedules(organizationId, count);
            results.count = count;
            break;
          case 'meters':
            await this.seedMeters(organizationId, count);
            results.count = count;
            break;
          default:
            throw new BadRequestException(`Unknown data type "${type}".`);
        }

        await this.auditLogsService.create(
          'InternalTool',
          organizationId,
          'SEED_DATA',
          { type, count, success: true },
        );
      });

      return {
        success: true,
        message: `Successfully seeded ${results.count} ${results.type}`,
        data: results,
      };
    } catch (error: any) {
      if (error instanceof HttpException) throw error;
      throw new InternalServerErrorException(error.message);
    }
  }

  private async seedUsers(organizationId: string, count: number) {
    let defaultRole = await this.prisma.role.findFirst({
      where: { name: 'Technician', organizationId },
    });
    if (!defaultRole) {
      defaultRole = await this.prisma.role.findFirst({
        where: { organizationId },
      });
    }

    const data = Array.from({ length: count }).map(() => {
      const firstName = faker.person.firstName();
      const lastName = faker.person.lastName();
      return {
        name: `${firstName} ${lastName} [TEST]`,
        firstName,
        lastName,
        email: faker.internet
          .email({ firstName, lastName, provider: 'test.local' })
          .toLowerCase(),
        password: 'seeded-no-login',
        isActive: true,
      };
    });

    for (const userData of data) {
      const user = await this.prisma.user.create({ data: userData });
      if (defaultRole) {
        await this.prisma.userOrganization.create({
          data: {
            userId: user.id,
            organizationId,
            roleId: defaultRole.id,
          },
        });
      }
    }
  }

  private async seedAssets(organizationId: string, count: number) {
    let location = await this.prisma.location.findFirst({
      where: { organizationId },
    });
    if (!location) {
      location = await this.prisma.location.create({
        data: { name: 'Main Location [TEST]', organizationId },
      });
    }

    const data = Array.from({ length: count }).map(() => ({
      name: `${faker.commerce.productName()} [TEST]`,
      description: faker.commerce.productDescription(),
      model: faker.vehicle.model(),
      serialNumber: faker.string.alphanumeric(10).toUpperCase(),
      brand: faker.company.name(),
      status: faker.helpers.arrayElement([
        'OPERATIONAL',
        'MAINTENANCE',
        'DOWN',
      ] as const),
      organizationId,
      locationId: location.id,
      category: faker.commerce.department(),
      purchaseDate: faker.date.past({ years: 5 }),
    }));

    await this.prisma.asset.createMany({ data });
  }

  private async seedWorkOrders(organizationId: string, count: number) {
    const assets = await this.prisma.asset.findMany({
      where: { organizationId },
      take: 100,
    });
    const users = await this.prisma.userOrganization.findMany({
      where: { organizationId },
      take: 100,
    });

    if (assets.length === 0)
      throw new Error('Create assets first to seed work orders');

    const data = Array.from({ length: count }).map(() => {
      const asset = faker.helpers.arrayElement(assets);
      const user = users.length > 0 ? faker.helpers.arrayElement(users) : null;

      return {
        title: `${faker.hacker.verb()} ${faker.hacker.noun()} [TEST]`,
        description: faker.lorem.paragraph(),
        status: faker.helpers.arrayElement([
          'OPEN',
          'IN_PROGRESS',
          'ON_HOLD',
          'COMPLETED',
        ] as const),
        priority: faker.helpers.arrayElement([
          'LOW',
          'MEDIUM',
          'HIGH',
          'CRITICAL',
        ] as const),
        organizationId,
        assetId: asset.id,
        assignedToId: user ? user.userId : null,
        dueDate: faker.date.soon({ days: 30 }),
      };
    });

    await this.prisma.workOrder.createMany({ data });
  }

  private async seedLocations(organizationId: string, count: number) {
    const data = Array.from({ length: count }).map(() => ({
      name: `${faker.location.buildingNumber()} ${faker.location.street()} [TEST]`,
      description: faker.lorem.sentence(),
      address: faker.location.streetAddress(),
      type: faker.helpers.arrayElement([
        'SITE',
        'BUILDING',
        'FLOOR',
        'ROOM',
        'AREA',
      ] as const),
      organizationId,
    }));
    await this.prisma.location.createMany({ data });
  }

  private async seedParts(organizationId: string, count: number) {
    let location = await this.prisma.location.findFirst({
      where: { organizationId },
    });
    if (!location) {
      location = await this.prisma.location.create({
        data: { name: 'Main Storage [TEST]', organizationId },
      });
    }

    const data = Array.from({ length: count }).map(() => ({
      name: `${faker.commerce.productMaterial()} ${faker.commerce.product()} [TEST]`,
      description: faker.commerce.productDescription(),
      partNumber: faker.string.alphanumeric(8).toUpperCase(),
      category: faker.commerce.department(),
      manufacturer: faker.company.name(),
      quantity: faker.number.int({ min: 10, max: 100 }),
      minQuantity: faker.number.int({ min: 2, max: 10 }),
      cost: faker.number.float({ min: 5, max: 500, fractionDigits: 2 }),
      locationId: location.id,
      organizationId,
    }));
    await this.prisma.part.createMany({ data });
  }

  private async seedVendors(organizationId: string, count: number) {
    const data = Array.from({ length: count }).map(() => ({
      name: `${faker.company.name()} [TEST]`,
      email: faker.internet.email(),
      phone: faker.phone.number(),
      address: faker.location.streetAddress(),
      website: faker.internet.url(),
      contactName: faker.person.fullName(),
      organizationId,
    }));
    await this.prisma.vendor.createMany({ data });
  }

  private async seedCustomers(organizationId: string, count: number) {
    const data = Array.from({ length: count }).map(() => ({
      name: `${faker.company.name()} [TEST]`,
      email: faker.internet.email(),
      phone: faker.phone.number(),
      address: faker.location.streetAddress(),
      organizationId,
    }));
    await this.prisma.customer.createMany({ data });
  }

  private async seedPMSchedules(organizationId: string, count: number) {
    const assets = await this.prisma.asset.findMany({
      where: { organizationId },
      take: 50,
    });
    if (assets.length === 0)
      throw new Error('Create assets first to seed PM Schedules');

    const data = Array.from({ length: count }).map(() => {
      const asset = faker.helpers.arrayElement(assets);
      return {
        name: `Inspect ${asset.name} [TEST]`,
        description: faker.lorem.sentence(),
        assetId: asset.id,
        organizationId,
        advanceNoticeDays: faker.number.int({ min: 1, max: 14 }),
        isActive: true,
      };
    });
    await this.prisma.pMSchedule.createMany({ data });
  }

  private async seedMeters(organizationId: string, count: number) {
    const assets = await this.prisma.asset.findMany({
      where: { organizationId },
      take: 50,
    });
    if (assets.length === 0)
      throw new Error('Create assets first to seed Meters');

    const data = Array.from({ length: count }).map(() => {
      const asset = faker.helpers.arrayElement(assets);
      return {
        name:
          faker.helpers.arrayElement([
            'Run Hours',
            'Odometer',
            'Cycle Count',
            'Temperature',
            'Pressure',
          ]) + ' [TEST]',
        unit: faker.helpers.arrayElement(['hrs', 'mi', 'cycles', '°C', 'PSI']),
        assetId: asset.id,
        organizationId,
        currentValue: faker.number.float({
          min: 0,
          max: 10000,
          fractionDigits: 1,
        }),
      };
    });
    await this.prisma.meter.createMany({ data });
  }

  /** Clears failed jobs from every background queue (there is no separate cache). */
  async clearCache(target: string) {
    if (target !== 'queues') {
      throw new BadRequestException(`Unknown target "${target}".`);
    }
    const statuses: any[] = await this.queuesAdmin.getQueuesStatus();
    let queuesCleared = 0;
    for (const q of statuses) {
      if (q?.error) continue;
      try {
        await this.queuesAdmin.clearFailed(q.name);
        queuesCleared++;
      } catch {
        // a queue that is not connected is skipped
      }
    }
    return {
      success: true,
      message: `Cleared failed jobs in ${queuesCleared} queue${queuesCleared === 1 ? '' : 's'}`,
    };
  }

  async triggerCron(jobName: string) {
    const result = await this.cronHealth.runNow(jobName);
    if (!result) {
      throw new NotFoundException(`No job called "${jobName}" can be run on demand.`);
    }
    if (!result.ok) {
      throw new InternalServerErrorException(
        `Job "${jobName}" failed: ${result.error || 'unknown error'}`,
      );
    }
    return {
      success: true,
      message: `Job "${result.status?.label || jobName}" finished`,
      status: result.status,
    };
  }
}
