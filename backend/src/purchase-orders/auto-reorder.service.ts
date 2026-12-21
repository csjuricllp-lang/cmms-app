import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { PurchaseOrdersService } from './purchase-orders.service';
import { TenancyContext } from '../common/tenancy.context';
import { CronHealthService } from '../super-admin/services/cron-health.service';

const JOB_KEY = 'auto-reorder';

@Injectable()
export class AutoReorderService {
  private readonly logger = new Logger(AutoReorderService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly poService: PurchaseOrdersService,
    private readonly cronHealth: CronHealthService,
  ) {
    this.cronHealth.register(
      JOB_KEY,
      'Parts Auto-Reorder',
      'Daily at midnight',
      () => this.handleAutoReorder(),
    );
  }

  // Run at midnight every day
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async handleAutoReorder() {
    this.cronHealth.markRunning(JOB_KEY);
    this.logger.log('Starting Auto-Reorder Scan...');

    try {
      // Process parts in memory-bounded chunks of 250 to prevent Node.js heap exhaustion at 5,000 tenants
      const CHUNK_SIZE = 250;
      let skip = 0;
      let hasMore = true;
      const partsToReorder: any[] = [];

      while (hasMore) {
        const chunk = await this.prisma.part.findMany({
          where: {
            autoReorderEnabled: true,
            partVendors: { some: {} },
            deletedAt: null,
            // Only companies that use purchase orders (an empty module list means all modules are on)
            organization: {
              deletedAt: null,
              OR: [{ modules: { isEmpty: true } }, { modules: { has: 'procurement' } }],
            },
          },
          include: {
            partVendors: { include: { Vendor: true } },
          },
          take: CHUNK_SIZE,
          skip: skip,
        });

        if (chunk.length === 0) {
          hasMore = false;
          break;
        }

        const reorderChunk = chunk.filter((p) => p.quantity <= p.minQuantity);
        partsToReorder.push(...reorderChunk);

        skip += CHUNK_SIZE;
        if (chunk.length < CHUNK_SIZE) {
          hasMore = false;
        }
      }

      this.logger.log(
        `Found ${partsToReorder.length} parts eligible for auto-reorder.`,
      );

      if (partsToReorder.length === 0) {
        this.cronHealth.markSuccess(JOB_KEY);
        return;
      }

      // Batch check active purchase orders in a single SQL query instead of N+1 individual queries
      const partIds = partsToReorder.map((p) => p.id);
      const activePoItems = await this.prisma.purchaseOrderItem.findMany({
        where: {
          partId: { in: partIds },
          purchaseOrder: {
            status: { notIn: ['RECEIVED', 'DENIED', 'COMPLETED'] },
            deletedAt: null,
          },
        },
        select: {
          partId: true,
        },
      });
      const partsWithActivePo = new Set(activePoItems.map((item) => item.partId));

      // Group parts by organization and vendor to consolidate POs
      const groupedOrders = new Map<string, typeof partsToReorder>();

      for (const part of partsToReorder) {
        if (partsWithActivePo.has(part.id)) {
          this.logger.debug(
            `Skipping part ${part.name} - already has an active PO pending.`,
          );
          continue;
        }

        // Group by Org + Vendor
        const vendorId = (part as any).partVendors?.[0]?.vendorId;
        if (!vendorId) continue;
        const key = `${part.organizationId}_${vendorId}`;
        if (!groupedOrders.has(key)) {
          groupedOrders.set(key, []);
        }
        groupedOrders.get(key)!.push(part);
      }

      // Generate the Purchase Orders
      for (const [key, parts] of groupedOrders.entries()) {
        if (parts.length === 0) continue;

        const organizationId = parts[0].organizationId;
        const vendorId = (parts[0] as any).partVendors?.[0]?.vendorId;

        // Temporarily set Tenancy Context for the POService
        await TenancyContext.runAsync(
          {
            organizationId: organizationId,
            userId: 'SYSTEM',
            userOrgId: 'SYSTEM',
            role: 'ADMIN',
            teamIds: [],
            locationIds: [],
            permissions: ['ALL'],
          },
          async () => {
            try {
              const items = parts.map((part) => {
                // Calculate how many to order to reach max quantity, default to 1 if no max
                const orderQty =
                  part.maxQuantity && part.maxQuantity > part.quantity
                    ? part.maxQuantity - part.quantity
                    : Math.max(1, part.minQuantity - part.quantity + 1);

                return {
                  partId: part.id,
                  description: `Auto-restock for ${part.name} (${part.partNumber || 'N/A'})`,
                  quantity: orderQty,
                  unitCost: part.cost ? Number(part.cost) : 0,
                };
              });

              await this.poService.create({
                title: `Automatic Restock - ${new Date().toLocaleDateString()}`,
                notes:
                  'This Purchase Order was automatically generated by the system based on low inventory thresholds.',
                vendorId: vendorId!,
                items: items,
              });

              this.logger.log(
                `Created auto-reorder PO for vendor ${vendorId} in org ${organizationId}`,
              );
            } catch (error: any) {
              this.logger.error(
                `Failed to create auto-reorder PO for key ${key}: ${error.message}`,
              );
            }
          },
        );
      }

      this.logger.log('Auto-Reorder Scan Complete.');
      this.cronHealth.markSuccess(JOB_KEY);
    } catch (err: any) {
      this.cronHealth.markFailed(JOB_KEY, err?.message || 'Unknown error');
      this.logger.error('Auto-Reorder job failed', err);
    }
  }
}
