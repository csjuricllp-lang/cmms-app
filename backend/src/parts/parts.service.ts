import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreatePartDto,
  UpdatePartDto,
  AdjustStockDto,
  AddInventoryLineDto,
  UpdateInventoryLineDto,
} from './dto/part.dto';
import { TenancyContext } from '../common/tenancy.context';
import { PartQueryDto } from './dto/part-query.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { InventoryTransactionType, Prisma, Part } from '@prisma/client';

const PART_INCLUDES = {
  location: true,
  partVendors: { include: { Vendor: true } },
  team: true,
  customer: true,
  assignedTo: { include: { user: true } },
  categoryRef: true,
  attachments: true,
  inventoryLines: { include: { location: true } },
  poItems: {
    include: {
      purchaseOrder: true,
    },
  },
} as const;

export const computePartData = (p: any) => {
  const incomingQty = (p.poItems || []).reduce((acc: number, item: any) => {
    const poStatus = item.purchaseOrder?.status;
    if (poStatus === 'ORDERED' || poStatus === 'APPROVED' || poStatus === 'DRAFT') {
      const unfulfilled = Math.max(
        0,
        Number(item.quantity || 0) - Number(item.fulfilledQuantity || 0),
      );
      return acc + unfulfilled;
    }
    return acc;
  }, 0);

  const firstImage = (p.attachments || []).find((a: any) =>
    a.mimeType?.startsWith('image/') ||
    /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(a.url || a.filename || ''),
  );

  return {
    ...p,
    imageUrl: p.imageUrl || firstImage?.url || null,
    incomingQty,
    onOrderQuantity: incomingQty,
  };
};

export type PartWithRelations = Prisma.PartGetPayload<{
  include: typeof PART_INCLUDES;
}>;

@Injectable()
export class PartsService {
  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
  ) {}

  async create(createPartDto: CreatePartDto): Promise<Part> {
    const organizationId = TenancyContext.organizationId || '';
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    // Normalize tags: backend expects String[], frontend may send "" or "a,b,c"
    const rawTags = (createPartDto as any).tags;
    let tags: string[] = [];
    if (Array.isArray(rawTags)) {
      tags = rawTags.filter((t: string) => t && t.trim() !== '');
    } else if (typeof rawTags === 'string' && rawTags.trim() !== '') {
      tags = rawTags
        .split(',')
        .map((t: string) => t.trim())
        .filter(Boolean);
    }

    const { assignedToId, attachments, inventoryLines, ...restDto } = createPartDto;
    let actualAssignedToId: string | undefined = undefined;

    if (assignedToId) {
      const assignedUserOrg = await this.prisma.userOrganization.findFirst({
        where: { organizationId, userId: assignedToId },
        select: { id: true },
      });
      if (assignedUserOrg) actualAssignedToId = assignedUserOrg.id;
    }

    // Calculate total quantity if inventory lines are provided
    let calculatedQty = restDto.quantity || 0;
    if (inventoryLines && Array.isArray(inventoryLines) && inventoryLines.length > 0) {
      calculatedQty = inventoryLines.reduce((acc, l) => acc + (Number(l.quantity) || 0), 0);
    }

    const createdPart = await this.prisma.part.create({
      data: {
        ...restDto,
        quantity: calculatedQty,
        tags,
        assignedToId: actualAssignedToId,
        organizationId,
      } as any,
    });

    // Create inventory lines if provided
    if (inventoryLines && Array.isArray(inventoryLines) && inventoryLines.length > 0) {
      for (const line of inventoryLines) {
        if (line.locationId || line.area || line.quantity !== undefined) {
          try {
            await this.prisma.inventoryLine.create({
              data: {
                partId: createdPart.id,
                organizationId,
                locationId: line.locationId || null,
                area: line.area || null,
                minQty: line.minQty !== undefined ? Number(line.minQty) : 0,
                maxQty: line.maxQty !== undefined ? Number(line.maxQty) : null,
                availableQty: Number(line.quantity) || 0,
                cost: Number(line.cost) || 0,
                barcode: line.barcode || null,
              },
            });
          } catch (err) {
            console.error('Failed to create inventory line for part:', err);
          }
        }
      }
    }

    // Attach files if provided
    if (attachments && Array.isArray(attachments) && attachments.length > 0) {
      const uploadedById = TenancyContext.userOrgId || 'system';
      for (const att of attachments) {
        if (att.url && att.filename) {
          try {
            await this.prisma.partFile.create({
              data: {
                partId: createdPart.id,
                organizationId,
                filename: String(att.filename).slice(0, 255),
                url: att.url,
                mimeType: att.mimeType || 'application/octet-stream',
                size: Math.max(0, Number(att.size) || 0),
                uploadedById,
              },
            });
          } catch (err) {
            console.error('Failed to attach file to part:', err);
          }
        }
      }
    }

    return this.findOne(createdPart.id);
  }

  async findAll(query?: PartQueryDto) {
    const organizationId = TenancyContext.organizationId;

    const {
      page,
      limit,
      search,
      status,
      criticality,
      locationId,
      categoryId,
      tags,
      excludeIncoming,
    } = query || {};

    const where: Prisma.PartWhereInput = { organizationId };

    if (status) {
      const statusParts = status.split(',').map((s) => s.trim());
      const dbStatuses = statusParts.filter((s) =>
        ['DRAFT', 'PENDING_APPROVAL', 'ACTIVE', 'DISCONTINUED', 'OBSOLETE'].includes(
          s.toUpperCase(),
        ),
      );
      if (dbStatuses.length > 0) {
        where.status = { in: dbStatuses.map((s) => s.toUpperCase()) as any };
      }

      // Handle stock status filters
      const hasInStock = statusParts.some((s) => s.toLowerCase() === 'in stock');
      const hasOutOfStock = statusParts.some((s) => s.toLowerCase() === 'out of stock');
      const hasLowStock = statusParts.some((s) => s.toLowerCase() === 'low stock');

      if (hasOutOfStock && !hasInStock && !hasLowStock) {
        where.quantity = { lte: 0 };
      } else if (hasInStock && !hasOutOfStock) {
        where.quantity = { gt: 0 };
      }
    }

    if (excludeIncoming === 'true') {
      where.poItems = {
        none: {
          purchaseOrder: {
            status: { in: ['ORDERED', 'APPROVED', 'DRAFT'] },
          },
        },
      };
    }

    if (criticality) {
      where.criticality = criticality.includes(',')
        ? { in: criticality.split(',') as any }
        : (criticality as any);
    }
    if (locationId) {
      where.locationId = locationId.includes(',')
        ? { in: locationId.split(',') }
        : locationId;
    }
    if (categoryId) {
      const catList = categoryId.split(',').map((c) => c.trim()).filter(Boolean);
      const catConditions: Prisma.PartWhereInput[] = [
        { categoryId: { in: catList } },
        { category: { in: catList } },
        { categoryRef: { name: { in: catList, mode: 'insensitive' } } },
      ];
      if (Array.isArray(where.AND)) {
        where.AND.push({ OR: catConditions });
      } else if (where.AND) {
        where.AND = [where.AND as Prisma.PartWhereInput, { OR: catConditions }];
      } else {
        where.AND = [{ OR: catConditions }];
      }
    }
    if (tags) {
      const tagList = tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      if (tagList.length > 0) {
        where.tags = { hasSome: tagList };
      }
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { partNumber: { contains: search, mode: 'insensitive' } },
        { barcode: { contains: search, mode: 'insensitive' } },
      ];
    }

    const { sortBy, sortOrder } = query || {};

    let orderBy: any = { name: 'asc' };

    if (sortBy) {
      const order = sortOrder === 'desc' ? 'desc' : 'asc';

      switch (sortBy) {
        case 'date_created':
        case 'date created':
          orderBy = { createdAt: order };
          break;
        case 'allocated_qty':
        case 'allocated qty':
          orderBy = { allocatedQuantity: order };
          break;
        case 'incoming_qty':
        case 'incoming qty':
          orderBy = { quantity: order };
          break;
        case 'barcode':
          orderBy = { barcode: order };
          break;
        case 'category':
          orderBy = { categoryRef: { name: order } };
          break;
        case 'critical':
          orderBy = { criticality: order };
          break;
        default:
          orderBy = { name: order };
          break;
      }
    }

    // --- Backward Compatibility Guard ---
    if (!page && !limit && !search && !status && !sortBy && !excludeIncoming) {
      const parts = await this.prisma.part.findMany({
        where,
        include: PART_INCLUDES as any,
        orderBy,
      });
      return parts.map(computePartData);
    }

    const currentPage = Number(page) || 1;
    const currentLimit = Number(limit) || 100;
    const skip = (currentPage - 1) * currentLimit;

    const [rawItems, total] = await Promise.all([
      this.prisma.part.findMany({
        where,
        include: PART_INCLUDES as any,
        orderBy,
        skip,
        take: currentLimit,
      }),
      this.prisma.part.count({ where }),
    ]);

    const items = rawItems.map(computePartData);

    return {
      items,
      meta: {
        total,
        page: currentPage,
        limit: currentLimit,
        totalPages: Math.ceil(total / currentLimit),
      },
    };
  }

  async findOne(id: string): Promise<PartWithRelations> {
    const organizationId = TenancyContext.organizationId;
    const part = await this.prisma.part.findFirst({
      where: { id, organizationId },
      include: {
        location: true,
        partVendors: { include: { Vendor: true } },
        team: true,
        customer: true,
        assignedTo: { include: { user: true } },
        categoryRef: true,
        attachments: true,
        inventoryLines: {
          include: {
            location: true,
            assetParts: {
              include: {
                asset: {
                  include: { location: true },
                },
              },
            },
            workOrderParts: {
              include: {
                workOrder: {
                  include: {
                    assignedTo: { include: { user: true } },
                  },
                },
              },
            },
          },
        },
        assetParts: {
          include: {
            asset: {
              include: {
                location: true,
              },
            },
          },
        },
        workOrderParts: {
          include: {
            workOrder: {
              include: {
                assignedTo: { include: { user: true } },
              },
            },
          },
        },
        poItems: {
          include: {
            purchaseOrder: true,
          },
        },
      },
    });
    if (!part) {
      throw new NotFoundException(`Part with ID ${id} not found`);
    }
    return part;
  }

  async findByBarcode(barcode: string): Promise<Part> {
    const organizationId = TenancyContext.organizationId;
    const part = await this.prisma.part.findFirst({
      where: { barcode, organizationId },
      include: { location: true },
    });
    if (!part) {
      throw new NotFoundException(`No part found with barcode: ${barcode}`);
    }
    return part;
  }

  async update(id: string, updatePartDto: UpdatePartDto): Promise<Part> {
    const organizationId = TenancyContext.organizationId || '';
    // findOne already verifies org ownership; this clause adds DB-level defense
    await this.findOne(id);
    const { assignedToId, attachments, inventoryLines, ...rest } = updatePartDto;

    let actualAssignedToId: string | null | undefined =
      assignedToId === null ? null : undefined;
    if (assignedToId) {
      const assignedUserOrg = await this.prisma.userOrganization.findFirst({
        where: { organizationId, userId: assignedToId },
        select: { id: true },
      });
      if (assignedUserOrg) actualAssignedToId = assignedUserOrg.id;
    }

    let calculatedQty = rest.quantity;
    if (inventoryLines && Array.isArray(inventoryLines) && inventoryLines.length > 0) {
      calculatedQty = inventoryLines.reduce((acc, l) => acc + (Number(l.quantity) || 0), 0);
    }

    // Normalize tags: backend expects String[], frontend may send "" or "a,b,c" or string[]
    let tagsToUpdate: string[] | undefined = undefined;
    if (rest.tags !== undefined) {
      if (Array.isArray(rest.tags)) {
        tagsToUpdate = rest.tags.filter((t: string) => t && String(t).trim() !== '');
      } else if (typeof rest.tags === 'string') {
        tagsToUpdate = rest.tags
          .split(',')
          .map((t: string) => t.trim())
          .filter(Boolean);
      }
    }

    const { syncAllLines, tags: _rawTags, ...cleanRest } = rest as any;

    await this.prisma.part.update({
      where: { id, organizationId },
      data: {
        ...cleanRest,
        ...(tagsToUpdate !== undefined ? { tags: tagsToUpdate } : {}),
        ...(calculatedQty !== undefined ? { quantity: calculatedQty } : {}),
        assignedToId:
          actualAssignedToId !== undefined ? actualAssignedToId : undefined,
      } as any,
    });

    // If syncAllLines was requested, propagate the master threshold/cost/barcode to all inventory lines
    if (syncAllLines) {
      const syncData: any = {};
      if (cleanRest.minQuantity !== undefined) syncData.minQty = Number(cleanRest.minQuantity) || 0;
      if (cleanRest.maxQuantity !== undefined) syncData.maxQty = cleanRest.maxQuantity !== null ? Number(cleanRest.maxQuantity) : null;
      if (cleanRest.cost !== undefined) syncData.cost = Number(cleanRest.cost) || 0;
      if (cleanRest.barcode !== undefined) syncData.barcode = cleanRest.barcode || null;

      if (Object.keys(syncData).length > 0) {
        await this.prisma.inventoryLine.updateMany({
          where: { partId: id, organizationId },
          data: syncData,
        });
      }
    }

    // Handle inventory lines sync
    if (inventoryLines && Array.isArray(inventoryLines)) {
      for (const line of inventoryLines) {
        if (line.id) {
          await this.prisma.inventoryLine.updateMany({
            where: { id: line.id, partId: id, organizationId },
            data: {
              locationId: line.locationId || null,
              area: line.area || null,
              minQty: line.minQty !== undefined ? Number(line.minQty) : 0,
              maxQty: line.maxQty !== undefined ? Number(line.maxQty) : null,
              availableQty: Number(line.quantity) || 0,
              cost: Number(line.cost) || 0,
              barcode: line.barcode || null,
            },
          });
        } else if (line.locationId || line.area || line.quantity !== undefined) {
          await this.prisma.inventoryLine.create({
            data: {
              partId: id,
              organizationId,
              locationId: line.locationId || null,
              area: line.area || null,
              minQty: line.minQty !== undefined ? Number(line.minQty) : 0,
              maxQty: line.maxQty !== undefined ? Number(line.maxQty) : null,
              availableQty: Number(line.quantity) || 0,
              cost: Number(line.cost) || 0,
              barcode: line.barcode || null,
            },
          });
        }
      }
    }

    // Handle attachments
    if (attachments && Array.isArray(attachments)) {
      const uploadedById = TenancyContext.userOrgId || 'system';
      for (const att of attachments) {
        if (att.url && att.filename) {
          const exists = await this.prisma.partFile.findFirst({
            where: { partId: id, url: att.url, organizationId },
          });
          if (!exists) {
            await this.prisma.partFile.create({
              data: {
                partId: id,
                organizationId,
                filename: String(att.filename).slice(0, 255),
                url: att.url,
                mimeType: att.mimeType || 'application/octet-stream',
                size: Math.max(0, Number(att.size) || 0),
                uploadedById,
              },
            });
          }
        }
      }
    }

    return this.findOne(id);
  }

  async addFile(partId: string, fileInfo: any) {
    const organizationId = TenancyContext.organizationId || '';
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    const part = await this.prisma.part.findFirst({
      where: { id: partId, organizationId },
    });
    if (!part) {
      throw new NotFoundException(`Part with ID ${partId} not found`);
    }

    const uploadedById = TenancyContext.userOrgId || 'system';

    return this.prisma.partFile.create({
      data: {
        partId,
        organizationId,
        filename: fileInfo.originalname || fileInfo.filename || fileInfo.name || 'document',
        url: fileInfo.url || fileInfo.path,
        mimeType: fileInfo.mimeType || fileInfo.mimetype || 'application/octet-stream',
        size: Number(fileInfo.size) || 0,
        uploadedById,
      },
    });
  }

  async removeFile(fileId: string) {
    const organizationId = TenancyContext.organizationId || '';
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    const file = await this.prisma.partFile.findFirst({
      where: { id: fileId, organizationId },
    });
    if (!file) {
      throw new NotFoundException('File not found');
    }

    await this.prisma.partFile.delete({
      where: { id: fileId },
    });

    return { success: true };
  }

  async remove(id: string) {
    const organizationId = TenancyContext.organizationId;
    // findOne already verifies org ownership; this clause adds DB-level defense
    await this.findOne(id);
    await this.prisma.inventoryTransaction.deleteMany({ where: { partId: id, organizationId } }).catch(() => {});
    await this.prisma.workOrderPart.deleteMany({ where: { partId: id, organizationId } }).catch(() => {});
    await this.prisma.purchaseOrderItem.deleteMany({ where: { partId: id, organizationId } }).catch(() => {});
    await this.prisma.part.delete({
      where: { id, organizationId },
    });
    return { message: 'Part deleted successfully' };
  }

  async bulkRemove(ids: string[]) {
    const organizationId = TenancyContext.organizationId;
    const results = { deleted: 0, failed: 0 };
    for (const id of ids) {
      try {
        await this.prisma.inventoryTransaction.deleteMany({ where: { partId: id, organizationId } }).catch(() => {});
        await this.prisma.workOrderPart.deleteMany({ where: { partId: id, organizationId } }).catch(() => {});
        await this.prisma.purchaseOrderItem.deleteMany({ where: { partId: id, organizationId } }).catch(() => {});
        await this.prisma.part.delete({ where: { id, organizationId } });
        results.deleted++;
      } catch (e) {
        results.failed++;
      }
    }
    return {
      message: `${results.deleted} part(s) deleted, ${results.failed} failed.`,
      ...results,
    };
  }

  async getTransactions(partId: string) {
    const organizationId = TenancyContext.organizationId;
    return this.prisma.inventoryTransaction.findMany({
      where: { partId, organizationId },
      include: { user: { include: { user: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async adjustStock(
    partId: string,
    quantity: number,
    type: InventoryTransactionType,
    referenceId?: string,
    notes?: string,
  ) {
    const organizationId = TenancyContext.organizationId || '';
    const delta = Number(quantity);
    if (!Number.isInteger(delta) || delta === 0) {
      throw new BadRequestException('Enter a whole number of units to add or remove.');
    }

    const result = await this.prisma.$transaction(async (tx: any) => {
      const part = await tx.part.findFirst({
        where: { id: partId, organizationId, deletedAt: null },
      });
      if (!part) throw new NotFoundException('Part not found');

      // Single conditional update so two people issuing at once can't go below zero
      const updated = await tx.part.updateMany({
        where: {
          id: partId,
          organizationId,
          ...(delta < 0 ? { quantity: { gte: Math.abs(delta) } } : {}),
        },
        data: { quantity: { increment: delta } },
      });
      if (updated.count === 0) {
        throw new BadRequestException(
          `Not enough stock: ${part.quantity} on hand, tried to remove ${Math.abs(delta)}.`,
        );
      }

      const transaction = await tx.inventoryTransaction.create({
        data: {
          partId,
          quantity: delta,
          type,
          referenceId,
          organizationId,
          userId: TenancyContext.userOrgId || 'SYSTEM',
        },
      });

      // Who/why goes to the audit log (the stock history has no notes column)
      await tx.auditLog.create({
        data: {
          action: `INVENTORY_${type}`,
          model: 'Part',
          entityId: partId,
          userId: TenancyContext.userId || null,
          organizationId,
          oldData: { quantity: part.quantity },
          newData: {
            quantity: part.quantity + delta,
            change: delta,
            ...(notes ? { notes: String(notes).slice(0, 500) } : {}),
          },
        },
      });

      return { transaction, newQuantity: part.quantity + delta, part };
    });

    if (result.newQuantity <= result.part.minQuantity && delta < 0) {
      this.notificationsService.notifyLowStock({ ...result.part, quantity: result.newQuantity });
    }
    return result.transaction;
  }

  async addInventoryLine(partId: string, data: AddInventoryLineDto) {
    const organizationId = TenancyContext.organizationId;
    return this.prisma.inventoryLine.create({
      data: {
        ...data,
        partId,
        organizationId,
      },
    });
  }

  async updateInventoryLine(id: string, data: UpdateInventoryLineDto) {
    const organizationId = TenancyContext.organizationId;
    return this.prisma.inventoryLine.update({
      where: { id, organizationId },
      data,
    });
  }

  async removeInventoryLine(id: string) {
    const organizationId = TenancyContext.organizationId;
    return this.prisma.inventoryLine.delete({
      where: { id, organizationId },
    });
  }

  async linkAsset(
    partId: string,
    assetId: string,
    inventoryLineId?: string,
    quantityNeeded: number = 1,
  ) {
    const organizationId = TenancyContext.organizationId;
    const qty = Math.max(1, Number(quantityNeeded) || 1);

    return this.prisma.assetPart.upsert({
      where: {
        assetId_partId: {
          assetId,
          partId,
        },
      },
      create: {
        partId,
        assetId,
        inventoryLineId,
        quantityNeeded: qty,
        organizationId,
      },
      update: {
        inventoryLineId,
        quantityNeeded: qty,
      },
      include: {
        part: {
          select: {
            id: true,
            name: true,
            partNumber: true,
            quantity: true,
            cost: true,
            binLocation: true,
          },
        },
      },
    });
  }

  async updateAssetLink(id: string, quantityNeeded: number) {
    const organizationId = TenancyContext.organizationId;
    const qty = Math.max(1, Number(quantityNeeded) || 1);

    return this.prisma.assetPart.update({
      where: { id, organizationId },
      data: {
        quantityNeeded: qty,
      },
      include: {
        part: {
          select: {
            id: true,
            name: true,
            partNumber: true,
            quantity: true,
            cost: true,
            binLocation: true,
          },
        },
      },
    });
  }

  async unlinkAsset(id: string) {
    const organizationId = TenancyContext.organizationId;
    return this.prisma.assetPart.delete({
      where: { id, organizationId },
    });
  }

  async autoGroupParts(organizationId: string) {
    // 1. Fetch all active parts in this organization with a non-empty partNumber
    const parts = await this.prisma.part.findMany({
      where: {
        organizationId,
        deletedAt: null,
        NOT: [{ partNumber: null }, { partNumber: '' }],
      },
      orderBy: { createdAt: 'asc' }, // Oldest first
    });

    // 2. Group parts by partNumber
    const groups: Record<string, typeof parts> = {};
    for (const part of parts) {
      const pn = (part.partNumber || '').trim();
      if (!pn) continue;
      if (!groups[pn]) {
        groups[pn] = [];
      }
      groups[pn].push(part);
    }

    let groupsMergedCount = 0;
    let partsConsolidatedCount = 0;

    // 3. For each group with duplicates, merge them
    for (const pn of Object.keys(groups)) {
      const groupParts = groups[pn];
      if (groupParts.length < 2) continue;

      groupsMergedCount++;
      const [primaryPart, ...duplicateParts] = groupParts;

      await this.prisma.$transaction(async (tx) => {
        let totalQtyAccumulated = primaryPart.quantity;
        let totalAllocatedQtyAccumulated = primaryPart.allocatedQuantity;
        let updatedBarcode = primaryPart.barcode;
        let updatedCost = primaryPart.cost;
        let updatedDescription = primaryPart.description;
        let updatedBinLocation = primaryPart.binLocation;

        for (const duplicate of duplicateParts) {
          partsConsolidatedCount++;
          totalQtyAccumulated += duplicate.quantity;
          totalAllocatedQtyAccumulated += duplicate.allocatedQuantity;

          // Merge fields to primary if they are missing
          if (!updatedBarcode && duplicate.barcode) {
            updatedBarcode = duplicate.barcode;
            // Temporarily nullify duplicate barcode in transaction to avoid unique constraint error
            await tx.part.update({
              where: { id: duplicate.id },
              data: { barcode: null },
            });
          }
          if (!updatedCost && duplicate.cost) {
            updatedCost = duplicate.cost;
          }
          if (!updatedDescription && duplicate.description) {
            updatedDescription = duplicate.description;
          }
          if (!updatedBinLocation && duplicate.binLocation) {
            updatedBinLocation = duplicate.binLocation;
          }

          // Move relation links
          await tx.inventoryLine.updateMany({
            where: { partId: duplicate.id },
            data: { partId: primaryPart.id },
          });
          await tx.inventoryTransaction.updateMany({
            where: { partId: duplicate.id },
            data: { partId: primaryPart.id },
          });
          await tx.assetPart.updateMany({
            where: { partId: duplicate.id },
            data: { partId: primaryPart.id },
          });
          await tx.pMSchedulePlannedPart.updateMany({
            where: { partId: duplicate.id },
            data: { partId: primaryPart.id },
          });
          await tx.workOrderPlannedPart.updateMany({
            where: { partId: duplicate.id },
            data: { partId: primaryPart.id },
          });
          await tx.workOrderPart.updateMany({
            where: { partId: duplicate.id },
            data: { partId: primaryPart.id },
          });
          await tx.purchaseOrderItem.updateMany({
            where: { partId: duplicate.id },
            data: { partId: primaryPart.id },
          });
          await tx.partFile.updateMany({
            where: { partId: duplicate.id },
            data: { partId: primaryPart.id },
          });

          // Hard-delete the duplicate part
          await tx.part.delete({
            where: { id: duplicate.id },
          });
        }

        // Update the primary part with accumulated quantity and merged fields
        await tx.part.update({
          where: { id: primaryPart.id },
          data: {
            quantity: totalQtyAccumulated,
            allocatedQuantity: totalAllocatedQtyAccumulated,
            barcode: updatedBarcode,
            cost: updatedCost,
            description: updatedDescription,
            binLocation: updatedBinLocation,
          },
        });
      });
    }

    return {
      success: true,
      groupsMerged: groupsMergedCount,
      partsConsolidated: partsConsolidatedCount,
    };
  }

  async getPurchaseHistory(partId: string, organizationId: string) {
    // Fetch all PurchaseOrderItems for this part that belong to received/completed POs and have been received
    const items = await this.prisma.purchaseOrderItem.findMany({
      where: {
        partId,
        purchaseOrder: {
          organizationId,
          status: { in: ['RECEIVED', 'COMPLETED'] },
        },
        fulfilledQuantity: { gt: 0 },
      },
      include: {
        purchaseOrder: {
          include: {
            vendor: true,
          },
        },
      },
      orderBy: {
        purchaseOrder: {
          createdAt: 'desc',
        },
      },
    });

    // Calculate average cost
    let totalQty = 0;
    let totalSpend = 0;

    const history = items.map((item) => {
      const qty = item.fulfilledQuantity;
      const unitCost = Number(item.unitCost) || 0;
      const total = qty * unitCost;
      totalQty += qty;
      totalSpend += total;

      return {
        id: item.id,
        poId: item.purchaseOrder.id,
        poNumber: item.purchaseOrder.number || 'N/A',
        vendorName: item.purchaseOrder.vendor?.name || 'N/A',
        date: item.purchaseOrder.createdAt,
        quantity: qty,
        unitCost,
        total,
      };
    });

    const averageCost = totalQty > 0 ? totalSpend / totalQty : null;

    return {
      averageCost,
      history,
    };
  }

  async syncAllocatedQuantities(organizationId: string) {
    // 1. Fetch all active parts in this organization
    const parts = await this.prisma.part.findMany({
      where: {
        organizationId,
        deletedAt: null,
      },
      select: {
        id: true,
      },
    });

    // 2. Fetch all WorkOrderPart allocations for incomplete work orders
    const allocations = await this.prisma.workOrderPart.findMany({
      where: {
        part: {
          organizationId,
          deletedAt: null,
        },
        workOrder: {
          deletedAt: null,
          status: {
            notIn: ['COMPLETED', 'CLOSED', 'CANCELLED'],
          },
        },
      },
      select: {
        partId: true,
        quantity: true,
      },
    });

    // 3. Group allocations by partId and sum
    const allocationMap: Record<string, number> = {};
    for (const alloc of allocations) {
      const q = Number(alloc.quantity) || 0;
      allocationMap[alloc.partId] = (allocationMap[alloc.partId] || 0) + q;
    }

    // 4. Update each part with its recalculated allocated quantity in a transaction
    await this.prisma.$transaction(
      parts.map((part) => {
        const allocatedQty = allocationMap[part.id] || 0;
        return this.prisma.part.update({
          where: { id: part.id },
          data: {
            allocatedQuantity: Math.round(allocatedQty),
          },
        });
      }),
    );

    return {
      success: true,
      partsSynced: parts.length,
    };
  }
}
