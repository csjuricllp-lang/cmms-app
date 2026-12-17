import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateVendorDto, UpdateVendorDto } from './dto/vendor.dto';
import { Vendor } from '@prisma/client';
import { TenancyContext } from '../common/tenancy.context';

/** Job card statuses that still need work from the provider. */
const OPEN_WORK_ORDER_STATUSES = [
  'OPEN',
  'IN_PROGRESS',
  'ON_HOLD',
  'PENDING_APPROVAL',
] as const;

/** Purchase order statuses that never turned into spend. */
const NON_SPEND_PO_STATUSES = ['DRAFT', 'DENIED', 'CANCELLED'] as const;

/** Blank strings from forms mean "clear this field", not "store an empty string". */
const blankToNull = <T extends Record<string, any>>(dto: T): T => {
  const out: Record<string, any> = { ...dto };
  for (const key of Object.keys(out)) {
    if (typeof out[key] === 'string' && out[key].trim() === '') out[key] = null;
  }
  return out as T;
};

@Injectable()
export class VendorsService {
  constructor(private prisma: PrismaService) {}

  private get organizationId() {
    return TenancyContext.organizationId || '';
  }

  async create(createVendorDto: CreateVendorDto): Promise<Vendor> {
    const data = blankToNull(createVendorDto);
    return this.prisma.vendor.create({
      data: {
        ...data,
        name: createVendorDto.name.trim(),
        organizationId: this.organizationId,
      },
    });
  }

  /**
   * List view: provider fields plus counts only (no nested job card rows),
   * so the page stays light however much history a provider has.
   */
  async findAll() {
    const organizationId = this.organizationId;
    const vendors = await this.prisma.vendor.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: {
            workOrders: { where: { deletedAt: null } },
            purchaseOrders: { where: { deletedAt: null } },
            partVendors: true,
            locations: { where: { deletedAt: null } },
            files: true,
          },
        },
      },
    });

    const openRows = await this.prisma.workOrder.findMany({
      where: {
        organizationId,
        deletedAt: null,
        vendorId: { in: vendors.map((v) => v.id) },
        status: { in: OPEN_WORK_ORDER_STATUSES as any },
      },
      select: { vendorId: true },
    });
    const openByVendor = new Map<string, number>();
    for (const row of openRows) {
      if (row.vendorId) {
        openByVendor.set(row.vendorId, (openByVendor.get(row.vendorId) || 0) + 1);
      }
    }

    return vendors.map((v) => ({
      ...v,
      openWorkOrdersCount: openByVendor.get(v.id) || 0,
    }));
  }

  /** Detail view: everything the provider page shows, in one request. */
  async findOne(id: string) {
    const organizationId = this.organizationId;
    const vendor = await this.prisma.vendor.findFirst({
      where: { id, organizationId, deletedAt: null },
      include: {
        files: { orderBy: { createdAt: 'desc' } },
        locations: {
          where: { deletedAt: null },
          select: { id: true, name: true, address: true, type: true },
          orderBy: { name: 'asc' },
        },
        workOrders: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 100,
          select: {
            id: true,
            workOrderNo: true,
            title: true,
            status: true,
            priority: true,
            dueDate: true,
            completedAt: true,
            createdAt: true,
            asset: { select: { id: true, name: true } },
            location: { select: { id: true, name: true } },
          },
        },
        purchaseOrders: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 50,
          select: {
            id: true,
            number: true,
            title: true,
            status: true,
            totalCost: true,
            expectedDeliveryDate: true,
            createdAt: true,
          },
        },
        partVendors: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            vendorPartNumber: true,
            cost: true,
            leadTimeDays: true,
            isPreferred: true,
            Part: {
              select: {
                id: true,
                name: true,
                partNumber: true,
                quantity: true,
                deletedAt: true,
              },
            },
          },
        },
      },
    });
    if (!vendor) {
      throw new NotFoundException(`Provider with ID ${id} not found`);
    }

    const [totalWorkOrders, openWorkOrders, spend] = await Promise.all([
      this.prisma.workOrder.count({
        where: { organizationId, vendorId: id, deletedAt: null },
      }),
      this.prisma.workOrder.count({
        where: {
          organizationId,
          vendorId: id,
          deletedAt: null,
          status: { in: OPEN_WORK_ORDER_STATUSES as any },
        },
      }),
      this.prisma.purchaseOrder.aggregate({
        where: {
          organizationId,
          vendorId: id,
          deletedAt: null,
          status: { notIn: NON_SPEND_PO_STATUSES as any },
        },
        _sum: { totalCost: true },
        _count: { _all: true },
      }),
    ]);

    return {
      ...vendor,
      // Parts that were deleted stay linked in the database; hide them here.
      partVendors: vendor.partVendors
        .filter((pv) => pv.Part && !pv.Part.deletedAt)
        .map(({ Part, ...pv }) => ({ ...pv, part: Part })),
      stats: {
        totalWorkOrders,
        openWorkOrders,
        purchaseOrderCount: spend._count._all,
        purchaseOrderSpend: Number(spend._sum.totalCost || 0),
      },
    };
  }

  async update(id: string, updateVendorDto: UpdateVendorDto) {
    await this.ensureExists(id);
    const data = blankToNull(updateVendorDto);
    if (data.name === null) {
      throw new BadRequestException('Provider name is required');
    }
    await this.prisma.vendor.update({ where: { id }, data });
    return this.findOne(id);
  }

  /** Replace the set of locations this provider serves. */
  async setLocations(id: string, locationIds: string[]) {
    await this.ensureExists(id);
    const ids = Array.from(new Set(locationIds));
    if (ids.length > 0) {
      const owned = await this.prisma.location.count({
        where: { id: { in: ids }, organizationId: this.organizationId, deletedAt: null },
      });
      if (owned !== ids.length) {
        throw new BadRequestException('One or more locations were not found');
      }
    }
    await this.prisma.vendor.update({
      where: { id },
      data: { locations: { set: ids.map((locationId) => ({ id: locationId })) } },
    });
    return this.findOne(id);
  }

  async remove(id: string) {
    await this.ensureExists(id);
    await this.prisma.vendor.updateMany({
      where: { id, organizationId: this.organizationId },
      data: { deletedAt: new Date() },
    });
    return { message: 'Provider deleted' };
  }

  async bulkRemove(ids: string[]) {
    const result = await this.prisma.vendor.updateMany({
      where: { id: { in: ids }, organizationId: this.organizationId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    return {
      message: `${result.count} provider(s) deleted`,
      deleted: result.count,
      failed: ids.length - result.count,
    };
  }

  async addFile(vendorId: string, fileInfo: any) {
    await this.ensureExists(vendorId);
    return this.prisma.vendorFile.create({
      data: {
        vendorId,
        filename: fileInfo.originalname,
        url: fileInfo.path,
        mimeType: fileInfo.mimetype,
        size: fileInfo.size,
        uploadedById: TenancyContext.userOrgId || 'SYSTEM',
        organizationId: this.organizationId,
      },
    });
  }

  async removeFile(fileId: string) {
    const result = await this.prisma.vendorFile.deleteMany({
      where: { id: fileId, organizationId: this.organizationId },
    });
    if (result.count === 0) throw new NotFoundException('File not found');
    return { message: 'File deleted' };
  }

  async getContact(id: string) {
    const vendor = await this.prisma.vendor.findFirst({
      where: { id, organizationId: this.organizationId, deletedAt: null },
      select: { id: true, name: true, email: true },
    });
    if (!vendor) throw new NotFoundException(`Provider with ID ${id} not found`);
    return vendor;
  }

  private async ensureExists(id: string) {
    const found = await this.prisma.vendor.findFirst({
      where: { id, organizationId: this.organizationId, deletedAt: null },
      select: { id: true },
    });
    if (!found) throw new NotFoundException(`Provider with ID ${id} not found`);
  }
}
