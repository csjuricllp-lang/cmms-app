import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAssetDto } from './dto/create-asset.dto';
import { CreateAssetHierarchyDto } from './dto/create-asset-hierarchy.dto';
import { UpdateAssetDto } from './dto/update-asset.dto';
import { TenancyContext } from '../common/tenancy.context';
import { AssetQueryDto } from './dto/asset-query.dto';
import { NotificationsGateway } from '../notifications/notifications.gateway';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  AppEvents,
  AssetDownPayload,
  AssetOperationalPayload,
  MeterReadingLoggedPayload,
} from '../events/app-events';
import { Prisma, Asset, AssetStatus, Criticality } from '@prisma/client';
import { extname } from 'path';
import * as xlsx from 'xlsx';

const ASSET_INCLUDES = {
  location: { select: { id: true, name: true, type: true, parentId: true } },
  _count: { select: { workOrders: true, attachments: true, spareParts: true, children: true } },
  custodian: {
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          jobTitle: true,
          avatarUrl: true,
        },
      },
    },
  },
  team: { select: { id: true, name: true } },
  vendor: { select: { id: true, name: true } },
  customer: { select: { id: true, name: true } },
  parent: { select: { id: true, name: true, status: true } },
} as const;

export type AssetWithRelations = Prisma.AssetGetPayload<{
  include: typeof ASSET_INCLUDES;
}>;

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/heic',
  'image/heif',
  'image/bmp',
  'image/tiff',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'application/zip',
  'application/x-zip-compressed',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'audio/mpeg',
  'audio/webm',
  'audio/ogg',
  'audio/wav',
]);

const DANGEROUS_EXTENSIONS = new Set([
  '.exe',
  '.bat',
  '.cmd',
  '.sh',
  '.php',
  '.phtml',
  '.py',
  '.js',
  '.vbs',
  '.ps1',
  '.msi',
  '.dll',
  '.com',
  '.scr',
  '.jar',
  '.svg',
]);

@Injectable()
export class AssetsService {
  constructor(
    private prisma: PrismaService,
    private notificationsGateway: NotificationsGateway,
    private eventEmitter: EventEmitter2,
  ) {}

  /**
   * Applies Row-Level RBAC scoping based on user assigned locations.
   */
  private applyRBAC(where: any) {
    if (!TenancyContext.hasPermission('ALL')) {
      const locationIds = TenancyContext.locationIds || [];
      if (locationIds.length > 0) {
        if (typeof where.locationId === 'string') {
          if (!locationIds.includes(where.locationId)) {
            where.locationId = '__DENIED_UNAUTHORIZED_LOCATION__';
          }
        } else if (
          where.locationId &&
          typeof where.locationId === 'object' &&
          Array.isArray(where.locationId.in)
        ) {
          const allowed = where.locationId.in.filter((id: string) =>
            locationIds.includes(id),
          );
          where.locationId = {
            in:
              allowed.length > 0
                ? allowed
                : ['__DENIED_UNAUTHORIZED_LOCATION__'],
          };
        } else {
          where.locationId = { in: locationIds };
        }
      }
    }
  }

  /**
   * Validates cross-table relations to guarantee they strictly belong to tenant.
   */
  private async validateCrossTableRelations(
    organizationId: string,
    relations: {
      locationId?: string | null;
      vendorId?: string | null;
      customerId?: string | null;
      categoryId?: string | null;
      teamId?: string | null;
    },
  ) {
    if (relations.locationId) {
      const loc = await this.prisma.location.findFirst({
        where: { id: relations.locationId, organizationId, deletedAt: null },
        select: { id: true },
      });
      if (!loc) {
        throw new BadRequestException(
          `Location ${relations.locationId} does not exist or has been deleted.`,
        );
      }
      if (!TenancyContext.hasPermission('ALL')) {
        const allowedLocations = TenancyContext.locationIds || [];
        if (
          allowedLocations.length > 0 &&
          !allowedLocations.includes(relations.locationId)
        ) {
          throw new ForbiddenException(
            'You do not have permission to manage assets in this location.',
          );
        }
      }
    }

    if (relations.vendorId) {
      const vendor = await this.prisma.vendor.findFirst({
        where: { id: relations.vendorId, organizationId },
        select: { id: true },
      });
      if (!vendor) {
        throw new BadRequestException(
          `Vendor ${relations.vendorId} does not exist in your organization.`,
        );
      }
    }

    if (relations.customerId) {
      const customer = await this.prisma.customer.findFirst({
        where: { id: relations.customerId, organizationId },
        select: { id: true },
      });
      if (!customer) {
        throw new BadRequestException(
          `Customer ${relations.customerId} does not exist in your organization.`,
        );
      }
    }

    if (relations.categoryId) {
      const category = await this.prisma.category.findFirst({
        where: { id: relations.categoryId, organizationId },
        select: { id: true },
      });
      if (!category) {
        throw new BadRequestException(
          `Category ${relations.categoryId} does not exist in your organization.`,
        );
      }
    }

    if (relations.teamId) {
      const team = await this.prisma.team.findFirst({
        where: { id: relations.teamId, organizationId, deletedAt: null },
        select: { id: true },
      });
      if (!team) {
        throw new BadRequestException(
          `Team ${relations.teamId} does not exist in your organization.`,
        );
      }
    }
  }

  /**
   * Traverses parent hierarchy to prevent self-parenting and circular dependencies.
   */
  private async validateParentHierarchy(
    targetAssetId: string | null,
    proposedParentId: string | null | undefined,
    organizationId: string,
  ) {
    if (!proposedParentId) return;

    if (targetAssetId && proposedParentId === targetAssetId) {
      throw new BadRequestException('An asset cannot be its own parent.');
    }

    const parent = await this.prisma.asset.findFirst({
      where: { id: proposedParentId, organizationId, deletedAt: null },
      select: { id: true, parentAssetId: true },
    });

    if (!parent) {
      throw new BadRequestException(
        `Parent asset ${proposedParentId} not found or has been deleted.`,
      );
    }

    let currId: string | null = parent.parentAssetId;
    const visited = new Set<string>();
    if (targetAssetId) visited.add(targetAssetId);
    visited.add(proposedParentId);

    while (currId && visited.size < 25) {
      if (visited.has(currId)) {
        throw new BadRequestException(
          'Circular asset parent relationship detected in hierarchy.',
        );
      }
      visited.add(currId);

      const nextParent = await this.prisma.asset.findFirst({
        where: { id: currId, organizationId, deletedAt: null },
        select: { parentAssetId: true },
      });

      currId = nextParent?.parentAssetId || null;
    }
  }

  /**
   * Neutralizes CSV Formula Injection (CWE-1236).
   */
  private sanitizeCsvCell(value: any): any {
    if (value === null || value === undefined) return '';
    const str = String(value).trim();
    if (/^[=+\-@\t\r]/.test(str)) {
      return `'${str}`;
    }
    return str;
  }

  async create(createAssetDto: CreateAssetDto): Promise<Asset> {
    const organizationId = TenancyContext.organizationId || '';
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    // --- Usage Limit Guard ---
    const subscription = await this.prisma.organizationSubscription.findUnique({
      where: { organizationId },
    });
    if (subscription?.maxAssets) {
      const count = await this.prisma.asset.count({
        where: { organizationId, deletedAt: null },
      });
      if (count >= subscription.maxAssets) {
        throw new HttpException(
          `Usage limit reached: Your plan allows a maximum of ${subscription.maxAssets} assets. Please upgrade your plan.`,
          HttpStatus.PAYMENT_REQUIRED,
        );
      }
    }

    const trimmedName = String(createAssetDto.name || '').trim();
    if (!trimmedName) {
      throw new BadRequestException('Asset name cannot be empty or whitespace.');
    }

    // Cross-table relation and RBAC checks
    await this.validateCrossTableRelations(organizationId, {
      locationId: createAssetDto.locationId,
      vendorId: createAssetDto.vendorId,
      customerId: createAssetDto.customerId,
      categoryId: createAssetDto.categoryId,
      teamId: createAssetDto.teamId,
    });

    const { additionalWorkerIds, assignedToId, parts, attachments, ...restDto } = createAssetDto;

    const effectiveParentAssetId = (restDto as any).parentId !== undefined 
      ? (restDto as any).parentId 
      : restDto.parentAssetId;

    delete (restDto as any).parentId;

    if (effectiveParentAssetId !== undefined) {
      restDto.parentAssetId = effectiveParentAssetId || null;
    }

    if ((restDto as any).lockLocationToParent !== undefined) {
      restDto.specifications = {
        ...((restDto.specifications as any) || {}),
        lockLocationToParent: Boolean((restDto as any).lockLocationToParent),
      };
      delete (restDto as any).lockLocationToParent;
    }

    if (restDto.parentAssetId) {
      await this.validateParentHierarchy(
        null,
        restDto.parentAssetId,
        organizationId,
      );

      const parentAsset = await this.prisma.asset.findFirst({
        where: { id: restDto.parentAssetId, organizationId, deletedAt: null },
        select: { id: true, name: true, locationId: true },
      });

      const isLocked = (restDto.specifications as any)?.lockLocationToParent !== false;
      if (parentAsset && isLocked) {
        if (!restDto.locationId && parentAsset.locationId) {
          restDto.locationId = parentAsset.locationId;
        } else if (restDto.locationId && parentAsset.locationId && restDto.locationId !== parentAsset.locationId) {
          throw new BadRequestException(
            `Child asset is set to be locked to parent machine "${parentAsset.name}". Location must match the parent machine's room.`,
          );
        }
      }
    }

    const safeBarcode =
      restDto.barCode && restDto.barCode.trim() !== ''
        ? restDto.barCode.trim().slice(0, 255)
        : null;
    const safeQrCode =
      restDto.qrCode && restDto.qrCode.trim() !== ''
        ? restDto.qrCode.trim().slice(0, 255)
        : null;

    let userOrgIds: string[] = [];
    if (additionalWorkerIds && additionalWorkerIds.length > 0) {
      const userOrgs = await this.prisma.userOrganization.findMany({
        where: {
          organizationId,
          userId: { in: additionalWorkerIds },
        },
        select: { id: true },
      });
      userOrgIds = userOrgs.map((uo) => uo.id);
    }

    let actualAssignedToId: string | undefined = undefined;
    if (assignedToId) {
      const assignedUserOrg = await this.prisma.userOrganization.findFirst({
        where: { organizationId, userId: assignedToId },
        select: { id: true },
      });
      if (assignedUserOrg) {
        actualAssignedToId = assignedUserOrg.id;
      } else {
        // Check if assignedToId is already userOrganization.id
        const directUserOrg = await this.prisma.userOrganization.findFirst({
          where: { organizationId, id: assignedToId },
          select: { id: true },
        });
        if (directUserOrg) actualAssignedToId = directUserOrg.id;
      }
    }

    try {
      const createdAsset = await this.prisma.asset.create({
        data: {
          ...restDto,
          name: trimmedName.slice(0, 255),
          description: restDto.description
            ? String(restDto.description).slice(0, 2000)
            : null,
          barCode: safeBarcode,
          qrCode: safeQrCode,
          organizationId,
          version: 1,
          assignedToId: actualAssignedToId,
          UserOrganization_AssetAdditionalWorkers:
            userOrgIds.length > 0
              ? { connect: userOrgIds.map((id) => ({ id })) }
              : undefined,
        } as any,
        include: { location: true },
      });

      if (parts && Array.isArray(parts) && parts.length > 0) {
        for (const p of parts) {
          if (p.partId) {
            try {
              await this.prisma.assetPart.create({
                data: {
                  assetId: createdAsset.id,
                  partId: p.partId,
                  quantityNeeded: Math.max(1, Number(p.quantityNeeded) || 1),
                  organizationId,
                },
              });
            } catch (err) {
              console.error('Failed to link part to new asset:', err);
            }
          }
        }
      }

      if (attachments && Array.isArray(attachments) && attachments.length > 0) {
        for (const att of attachments) {
          if (att.url && att.filename) {
            try {
              await this.prisma.assetFile.create({
                data: {
                  assetId: createdAsset.id,
                  organizationId,
                  filename: String(att.filename).slice(0, 255),
                  url: att.url,
                  mimeType: att.mimeType || 'application/octet-stream',
                  size: Math.max(0, Number(att.size) || 0),
                  uploadedById: TenancyContext.userOrgId || 'system',
                },
              });
            } catch (err) {
              console.error('Failed to attach file to new asset:', err);
            }
          }
        }
      }

      return createdAsset;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const targets = error.meta?.target as string[];
        if (targets && targets.includes('barCode')) {
          throw new BadRequestException(
            'An asset with this barcode already exists in your organization.',
          );
        }
        if (targets && targets.includes('qrCode')) {
          throw new BadRequestException(
            'An asset with this QR code already exists in your organization.',
          );
        }
        throw new BadRequestException('A unique constraint was violated.');
      }
      throw error;
    }
  }

  async createHierarchy(createAssetHierarchyDto: CreateAssetHierarchyDto) {
    const organizationId = TenancyContext.organizationId || '';
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    const {
      rootParentAssetId,
      tiers,
      locationId,
      assignedToId,
      teamId,
      vendorId,
      customerId,
    } = createAssetHierarchyDto;

    if (!tiers || tiers.length === 0) {
      throw new BadRequestException('At least one asset tier must be provided.');
    }

    // --- Usage Limit Guard ---
    const subscription = await this.prisma.organizationSubscription.findUnique({
      where: { organizationId },
    });
    if (subscription?.maxAssets) {
      const currentCount = await this.prisma.asset.count({
        where: { organizationId, deletedAt: null },
      });
      if (currentCount + tiers.length > subscription.maxAssets) {
        throw new HttpException(
          `Usage limit reached: Adding ${tiers.length} assets would exceed your plan limit of ${subscription.maxAssets} assets. Please upgrade your plan.`,
          HttpStatus.PAYMENT_REQUIRED,
        );
      }
    }

    // Cross-table relation and RBAC checks for shared attributes
    await this.validateCrossTableRelations(organizationId, {
      locationId: locationId || undefined,
      vendorId: vendorId || undefined,
      customerId: customerId || undefined,
      teamId: teamId || undefined,
    });

    // Validate root parent if provided and fetch its location
    let rootParentAssetLocationId: string | null = null;
    let rootParentAssetName: string | null = null;
    if (rootParentAssetId && rootParentAssetId.trim() !== '') {
      await this.validateParentHierarchy(null, rootParentAssetId, organizationId);
      const rootParent = await this.prisma.asset.findFirst({
        where: { id: rootParentAssetId, organizationId, deletedAt: null },
        select: { id: true, name: true, locationId: true },
      });
      if (rootParent) {
        rootParentAssetLocationId = rootParent.locationId;
        rootParentAssetName = rootParent.name;
      }
    }

    // Validate all individual tier relation overrides
    for (const tier of tiers) {
      if (tier.teamId || tier.vendorId || tier.customerId || tier.categoryId) {
        await this.validateCrossTableRelations(organizationId, {
          teamId: tier.teamId,
          vendorId: tier.vendorId,
          customerId: tier.customerId,
          categoryId: tier.categoryId,
        });
      }
    }

    // Pre-resolve UserOrganization IDs for assignedToId and additionalWorkerIds across root and tiers
    const allAssignedIds = Array.from(
      new Set(
        [assignedToId, ...tiers.map((t) => t.assignedToId)].filter(Boolean) as string[],
      ),
    );
    const userOrgMap = new Map<string, string>();
    if (allAssignedIds.length > 0) {
      const userOrgs = await this.prisma.userOrganization.findMany({
        where: {
          organizationId,
          OR: [
            { userId: { in: allAssignedIds } },
            { id: { in: allAssignedIds } },
          ],
        },
        select: { id: true, userId: true },
      });
      for (const uo of userOrgs) {
        userOrgMap.set(uo.userId, uo.id);
        userOrgMap.set(uo.id, uo.id);
      }
    }

    const allWorkerIds = Array.from(
      new Set(
        tiers.flatMap((t) => t.additionalWorkerIds || []).filter(Boolean) as string[],
      ),
    );
    const workerOrgMap = new Map<string, string>();
    if (allWorkerIds.length > 0) {
      const workerUserOrgs = await this.prisma.userOrganization.findMany({
        where: {
          organizationId,
          userId: { in: allWorkerIds },
        },
        select: { id: true, userId: true },
      });
      for (const w of workerUserOrgs) {
        workerOrgMap.set(w.userId, w.id);
        workerOrgMap.set(w.id, w.id);
      }
    }

    const createdAssets = await this.prisma.$transaction(async (tx) => {
      let currentParentId: string | null =
        rootParentAssetId && rootParentAssetId.trim() !== ''
          ? rootParentAssetId.trim()
          : null;
      const results: any[] = [];

      for (let i = 0; i < tiers.length; i++) {
        const tier = tiers[i];
        const trimmedName = String(tier.name || '').trim();
        if (!trimmedName) {
          throw new BadRequestException(`Level ${i + 1} asset name cannot be empty.`);
        }

        const safeBarcode =
          tier.barCode && tier.barCode.trim() !== ''
            ? tier.barCode.trim().slice(0, 255)
            : null;
        const safeQrCode =
          tier.qrCode && tier.qrCode.trim() !== ''
            ? tier.qrCode.trim().slice(0, 255)
            : null;

        const effectiveAssignedId = tier.assignedToId
          ? userOrgMap.get(tier.assignedToId) || null
          : assignedToId
          ? userOrgMap.get(assignedToId) || null
          : null;

        const tierWorkerIds = (tier.additionalWorkerIds || [])
          .map((wid) => workerOrgMap.get(wid))
          .filter(Boolean) as string[];

        const effectiveTeamId = tier.teamId || teamId || null;
        const effectiveVendorId = tier.vendorId || vendorId || null;
        const effectiveCustomerId = tier.customerId || customerId || null;
        const parentTierAsset =
          tier.parentTierIndex !== undefined &&
          tier.parentTierIndex >= 0 &&
          tier.parentTierIndex < results.length
            ? results[tier.parentTierIndex]
            : null;

        const effectiveParentId = parentTierAsset ? parentTierAsset.id : currentParentId;
        const parentLocationId = parentTierAsset ? parentTierAsset.locationId : rootParentAssetLocationId;

        const isLockedToParent =
          (tier.specifications as any)?.lockLocationToParent !== false &&
          Boolean(effectiveParentId);

        let effectiveLocationId = tier.locationId || locationId || null;
        if (isLockedToParent && parentLocationId) {
          effectiveLocationId = parentLocationId;
        }

        const created = await tx.asset.create({
          data: {
            name: trimmedName.slice(0, 255),
            description: tier.description
              ? String(tier.description).slice(0, 2000)
              : null,
            category: tier.category ? String(tier.category).slice(0, 255) : null,
            categoryId: tier.categoryId || null,
            criticality: (tier.criticality as Criticality) || Criticality.MEDIUM,
            status: (tier.status as AssetStatus) || AssetStatus.OPERATIONAL,
            model: tier.model ? String(tier.model).slice(0, 255) : null,
            brand: tier.brand ? String(tier.brand).slice(0, 255) : null,
            serialNumber: tier.serialNumber
              ? String(tier.serialNumber).slice(0, 255)
              : null,
            barCode: safeBarcode,
            qrCode: safeQrCode,
            imageUrl: tier.imageUrl ? String(tier.imageUrl).slice(0, 1000) : null,
            purchasePrice:
              tier.purchasePrice !== undefined && tier.purchasePrice !== null && !isNaN(Number(tier.purchasePrice))
                ? Number(tier.purchasePrice)
                : null,
            replacementCost:
              tier.replacementCost !== undefined && tier.replacementCost !== null && !isNaN(Number(tier.replacementCost))
                ? Number(tier.replacementCost)
                : null,
            residualValue:
              tier.residualValue !== undefined && tier.residualValue !== null && !isNaN(Number(tier.residualValue))
                ? Number(tier.residualValue)
                : null,
            usefulLifeYears:
              tier.usefulLifeYears !== undefined && tier.usefulLifeYears !== null && !isNaN(Number(tier.usefulLifeYears))
                ? Math.round(Number(tier.usefulLifeYears))
                : null,
            purchaseDate: tier.purchaseDate ? new Date(tier.purchaseDate) : null,
            warrantyExpiry: tier.warrantyExpiry ? new Date(tier.warrantyExpiry) : null,
            placedInServiceDate: tier.placedInServiceDate ? new Date(tier.placedInServiceDate) : null,
            locationId: effectiveLocationId,
            parentAssetId: effectiveParentId,
            assignedToId: effectiveAssignedId,
            teamId: effectiveTeamId,
            vendorId: effectiveVendorId,
            customerId: effectiveCustomerId,
            isMobile: Boolean(tier.isMobile),
            notes: tier.notes ? String(tier.notes).slice(0, 2000) : null,
            specifications: {
              ...((createAssetHierarchyDto.specifications as any) || {}),
              ...((tier.specifications as any) || {}),
              ...(effectiveParentId ? { lockLocationToParent: isLockedToParent } : {}),
            },
            tags: tier.tags || [],
            organizationId,
            version: 1,
            UserOrganization_AssetAdditionalWorkers:
              tierWorkerIds.length > 0
                ? { connect: tierWorkerIds.map((id) => ({ id })) }
                : undefined,
          } as any,
          include: {
            parent: { select: { id: true, name: true, status: true } },
            location: { select: { id: true, name: true } },
            custodian: {
              include: {
                user: {
                  select: { id: true, name: true, email: true },
                },
              },
            },
            team: { select: { id: true, name: true } },
          },
        });

        // Link spare parts if specified for this tier
        if (tier.parts && Array.isArray(tier.parts) && tier.parts.length > 0) {
          for (const p of tier.parts) {
            if (p.partId) {
              try {
                await tx.assetPart.create({
                  data: {
                    assetId: created.id,
                    partId: p.partId,
                    quantityNeeded: Math.max(1, Number(p.quantityNeeded) || 1),
                    organizationId,
                  },
                });
              } catch (err) {
                console.error('Failed to link part to tier asset:', err);
              }
            }
          }
        }

        // Attach technical files if specified for this tier
        if (tier.attachments && Array.isArray(tier.attachments) && tier.attachments.length > 0) {
          for (const att of tier.attachments) {
            if (att.url && att.filename) {
              try {
                await tx.assetFile.create({
                  data: {
                    assetId: created.id,
                    organizationId,
                    filename: String(att.filename).slice(0, 255),
                    url: att.url,
                    mimeType: att.mimeType || 'application/octet-stream',
                    size: Math.max(0, Number(att.size) || 0),
                    uploadedById: TenancyContext.userOrgId || 'system',
                  },
                });
              } catch (err) {
                console.error('Failed to attach file to tier asset:', err);
              }
            }
          }
        }

        results.push(created);
        currentParentId = created.id;
      }

      return results;
    });

    return createdAssets;
  }

  private async enrichAssetsWithLocationHierarchy(
    assets: any[],
    organizationId: string,
  ): Promise<any[]> {
    if (!assets || assets.length === 0 || !organizationId) return assets;

    const locIds = assets
      .map((a) => a.locationId || a.location?.id)
      .filter((id): id is string => Boolean(id));

    if (locIds.length === 0) return assets;

    const allOrgLocations = await this.prisma.location.findMany({
      where: { organizationId, deletedAt: null },
      select: { id: true, name: true, type: true, parentId: true },
    });

    const nodeMap = new Map<
      string,
      { id: string; name: string; type: string; parentId: string | null }
    >();
    for (const loc of allOrgLocations) {
      nodeMap.set(loc.id, loc);
    }

    const getAncestors = (id: string) => {
      const ancestors: { id: string; name: string; type: string }[] = [];
      let cur = nodeMap.get(id);
      const visited = new Set<string>();
      while (
        cur &&
        cur.parentId &&
        nodeMap.has(cur.parentId) &&
        !visited.has(cur.parentId) &&
        visited.size < 25
      ) {
        visited.add(cur.parentId);
        const p = nodeMap.get(cur.parentId)!;
        ancestors.unshift({ id: p.id, name: p.name, type: p.type });
        cur = p;
      }
      return ancestors;
    };

    return assets.map((asset) => {
      const specs = (asset.specifications as Record<string, any>) || {};
      const contactName = specs.contactName || asset.custodian?.user?.name || null;
      const contactPhone = specs.contactPhone || asset.custodian?.user?.phone || null;
      const contactEmail = specs.contactEmail || asset.custodian?.user?.email || null;
      const contactRole = specs.contactRole || asset.custodian?.user?.jobTitle || (asset.custodian ? 'Assigned Custodian' : null);

      const contact = (contactName || contactPhone || contactEmail)
        ? {
            name: contactName,
            phone: contactPhone,
            email: contactEmail,
            role: contactRole,
            isCustom: Boolean(specs.contactName || specs.contactPhone || specs.contactEmail),
            isAssignedUser: Boolean(!specs.contactName && asset.custodian?.user),
          }
        : null;

      const locId = asset.locationId || asset.location?.id;
      if (!locId || !nodeMap.has(locId)) {
        return {
          ...asset,
          contact,
        };
      }
      const currentLoc = nodeMap.get(locId)!;
      const ancestors = getAncestors(locId);
      const hierarchyPath = [...ancestors.map((a) => a.name), currentLoc.name].join(' > ');
      const site = ancestors.find((a) => a.type === 'SITE') || (ancestors.length > 0 ? ancestors[0] : null);

      return {
        ...asset,
        contact,
        location: {
          ...(asset.location || {}),
          id: currentLoc.id,
          name: currentLoc.name,
          type: currentLoc.type,
          hierarchyPath,
          ancestors,
          siteName: site ? site.name : (ancestors.length === 0 ? currentLoc.name : undefined),
          siteId: site ? site.id : undefined,
        },
      };
    });
  }

  private async enrichAssetsWithHierarchy(
    assets: any[],
    organizationId: string,
  ): Promise<any[]> {
    if (!assets || assets.length === 0 || !organizationId) return assets;

    const allOrgAssets = await this.prisma.asset.findMany({
      where: { organizationId, deletedAt: null },
      select: {
        id: true,
        name: true,
        status: true,
        criticality: true,
        parentAssetId: true,
      },
    });

    const nodeMap = new Map<
      string,
      {
        id: string;
        name: string;
        status: string;
        criticality: string;
        parentAssetId: string | null;
      }
    >();
    const childrenMap = new Map<string, any[]>();
    for (const a of allOrgAssets) {
      nodeMap.set(a.id, a as any);
      if (a.parentAssetId) {
        const list = childrenMap.get(a.parentAssetId) || [];
        list.push(a);
        childrenMap.set(a.parentAssetId, list);
      }
    }

    return assets.map((asset) => {
      const ancestors: {
        id: string;
        name: string;
        status: string;
        criticality: string;
        level: number;
      }[] = [];
      let cur = asset.parentAssetId ? nodeMap.get(asset.parentAssetId) : null;
      const visited = new Set<string>([asset.id]);

      while (cur && !visited.has(cur.id) && visited.size < 25) {
        visited.add(cur.id);
        ancestors.unshift({
          id: cur.id,
          name: cur.name,
          status: cur.status,
          criticality: cur.criticality,
          level: 0,
        });
        cur = cur.parentAssetId ? nodeMap.get(cur.parentAssetId) : null;
      }

      ancestors.forEach((anc, idx) => {
        anc.level = idx + 1;
      });

      const hierarchyDepth = ancestors.length;
      const hierarchyLevelName =
        hierarchyDepth === 0
          ? 'Root Equipment'
          : hierarchyDepth === 1
          ? 'Sub-Assembly'
          : hierarchyDepth === 2
          ? 'Component'
          : 'Sub-Component';

      const rootAsset =
        ancestors.length > 0
          ? ancestors[0]
          : hierarchyDepth === 0
          ? { id: asset.id, name: asset.name }
          : null;
      const hierarchyPath = [...ancestors.map((a) => a.name), asset.name].join(
        ' > ',
      );

      // Build complete family tree from the top root equipment downwards
      const rootId = ancestors.length > 0 ? ancestors[0].id : asset.id;
      const rootNode = nodeMap.get(rootId) || asset;

      const fullFamilyTree: Array<{
        id: string;
        name: string;
        status: string;
        criticality: string;
        depth: number;
        levelName: string;
        parentId: string | null;
        hasChildren: boolean;
        isCurrent: boolean;
      }> = [];

      const visitedTreeIds = new Set<string>();

      const traverseFamily = (node: any, depth: number, parentId: string | null) => {
        if (!node || visitedTreeIds.has(node.id)) return;
        visitedTreeIds.add(node.id);

        const childList = childrenMap.get(node.id) || [];
        const levelName =
          depth === 0
            ? 'Root Equipment'
            : depth === 1
            ? 'Sub-Assembly'
            : depth === 2
            ? 'Component'
            : 'Sub-Component';

        fullFamilyTree.push({
          id: node.id,
          name: node.name,
          status: node.status,
          criticality: node.criticality,
          depth,
          levelName,
          parentId,
          hasChildren: childList.length > 0,
          isCurrent: node.id === asset.id,
        });

        for (const child of childList) {
          traverseFamily(child, depth + 1, node.id);
        }
      };

      traverseFamily(rootNode, 0, null);

      return {
        ...asset,
        ancestors,
        hierarchyDepth,
        hierarchyLevelName,
        rootAsset,
        hierarchyPath,
        fullFamilyTree,
      };
    });
  }

  async findAll(query?: AssetQueryDto) {
    const organizationId = TenancyContext.organizationId || '';
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    const {
      page,
      limit,
      search,
      status,
      criticality,
      locationId,
      categoryId,
      parentAssetId,
      vendorId,
      customerId,
      assignedToId,
      teamId,
    } = query || {};

    const isArchivedFilter = status === 'ARCHIVED';
    const where: any = {
      organizationId,
      ...(isArchivedFilter
        ? { deletedAt: { not: null }, showArchived: true }
        : { deletedAt: null }),
    };

    const searchConditions: any[] = [];
    if (status && status !== 'ARCHIVED') {
      if (status === 'Hide Archived') {
        searchConditions.push({
          status: { notIn: ['DECOMMISSIONED', 'DISPOSED'] },
        });
      } else {
        searchConditions.push({ status: status as any });
      }
    }
    if (criticality) {
      searchConditions.push({ criticality: criticality as any });
    }
    if (locationId) {
      searchConditions.push({ locationId });
    }
    if (categoryId) {
      searchConditions.push({
        OR: [
          { categoryId: categoryId },
          { category: { equals: categoryId, mode: 'insensitive' } },
        ],
      });
    }
    if (parentAssetId) {
      searchConditions.push({ parentAssetId });
    }
    if (vendorId) {
      searchConditions.push({ vendorId });
    }
    if (customerId) {
      searchConditions.push({ customerId });
    }
    if (teamId) {
      searchConditions.push({ teamId });
    }
    if (assignedToId) {
      searchConditions.push({
        OR: [
          { assignedToId },
          { custodian: { userId: assignedToId } },
        ],
      });
    }

    if (search && search.trim()) {
      const term = search.trim().slice(0, 100);
      searchConditions.push({
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { description: { contains: term, mode: 'insensitive' } },
          { serialNumber: { contains: term, mode: 'insensitive' } },
          { qrCode: { contains: term, mode: 'insensitive' } },
          { barCode: { contains: term, mode: 'insensitive' } },
        ],
      });
    }

    if (searchConditions.length > 0) {
      where.AND = searchConditions;
    }

    // Apply RBAC row-level scoping
    this.applyRBAC(where);

    const boundedLimit = Math.min(Math.max(1, Number(limit) || 20), 200);

    // Non-paginated requests: cap at 200 to prevent DoS memory blowout
    if (!page && !limit && !search && !status && !criticality) {
      const rawItems = await this.prisma.asset.findMany({
        where,
        include: ASSET_INCLUDES as any,
        orderBy: { name: 'asc' },
        take: 200,
      });
      const enrichedWithLoc = await this.enrichAssetsWithLocationHierarchy(
        rawItems,
        organizationId,
      );
      const enrichedItems = await this.enrichAssetsWithHierarchy(
        enrichedWithLoc,
        organizationId,
      );
      return enrichedItems.map((asset) => ({
        ...asset,
        financials: this.calculateDepreciation(asset),
      }));
    }

    const currentPage = Math.max(1, Number(page) || 1);
    const skip = (currentPage - 1) * boundedLimit;

    const [items, total] = await Promise.all([
      this.prisma.asset.findMany({
        where,
        include: ASSET_INCLUDES as any,
        orderBy: { name: 'asc' },
        skip,
        take: boundedLimit,
      }),
      this.prisma.asset.count({ where }),
    ]);

    const enrichedWithLoc = await this.enrichAssetsWithLocationHierarchy(
      items,
      organizationId,
    );
    const enrichedItems = await this.enrichAssetsWithHierarchy(
      enrichedWithLoc,
      organizationId,
    );

    const itemsWithFinancials = enrichedItems.map((asset) => ({
      ...asset,
      financials: this.calculateDepreciation(asset),
    }));

    return {
      items: itemsWithFinancials,
      meta: {
        total,
        page: currentPage,
        currentPage,
        limit: boundedLimit,
        totalPages: Math.ceil(total / boundedLimit),
      },
    };
  }

  async findOne(id: string): Promise<AssetWithRelations> {
    const organizationId = TenancyContext.organizationId || '';
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    const asset = await this.prisma.asset.findFirst({
      where: { id, organizationId, showArchived: true } as any,
      include: {
        location: true,
        meters: { where: { deletedAt: null } },
        attachments: { orderBy: { createdAt: 'desc' } },
        parent: { select: { id: true, name: true, status: true } },
        children: {
          where: { deletedAt: null },
          select: { id: true, name: true, status: true, criticality: true },
        },
        custodian: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                jobTitle: true,
                avatarUrl: true,
              },
            },
          },
        },
        pmSchedules: {
          where: { deletedAt: null },
          select: { id: true, name: true },
        },
        spareParts: {
          include: {
            part: {
              select: {
                id: true,
                name: true,
                partNumber: true,
                quantity: true,
                category: true,
                cost: true,
                binLocation: true,
                location: { select: { id: true, name: true } },
                minQuantity: true,
              },
            },
          },
        },
        statusHistory: {
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
        workOrders: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
      },
    });

    if (!asset) {
      throw new NotFoundException(`Asset with ID ${id} not found`);
    }

    // RBAC check
    if (!TenancyContext.hasPermission('ALL')) {
      const locationIds = TenancyContext.locationIds || [];
      if (locationIds.length > 0 && asset.locationId && !locationIds.includes(asset.locationId)) {
        throw new ForbiddenException(
          'You do not have access to view this asset in its location.',
        );
      }
    }

    const [withLoc] = await this.enrichAssetsWithLocationHierarchy(
      [asset],
      organizationId,
    );
    const [enriched] = await this.enrichAssetsWithHierarchy(
      [withLoc],
      organizationId,
    );
    (enriched as any).financials = this.calculateDepreciation(enriched);
    return enriched as any;
  }

  async findByCode(code: string): Promise<Asset> {
    const organizationId = TenancyContext.organizationId || '';
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    const trimmedCode = String(code || '').trim();
    if (!trimmedCode) {
      throw new BadRequestException('Asset code cannot be empty.');
    }

    const asset = await this.prisma.asset.findFirst({
      where: {
        organizationId,
        deletedAt: null,
        OR: [{ qrCode: trimmedCode }, { barCode: trimmedCode }],
      },
      include: { location: true },
    });

    if (!asset) {
      throw new NotFoundException(`No asset found with code: ${trimmedCode}`);
    }

    // RBAC check
    if (!TenancyContext.hasPermission('ALL')) {
      const locationIds = TenancyContext.locationIds || [];
      if (locationIds.length > 0 && asset.locationId && !locationIds.includes(asset.locationId)) {
        throw new ForbiddenException(
          'You do not have permission to access this asset.',
        );
      }
    }

    return asset;
  }

  async update(id: string, updateAssetDto: UpdateAssetDto): Promise<Asset> {
    const existing = await this.findOne(id);
    const userOrgId = TenancyContext.userOrgId;
    const organizationId = TenancyContext.organizationId || '';

    // Optimistic concurrency check
    if (
      updateAssetDto.version !== undefined &&
      existing.version !== updateAssetDto.version
    ) {
      throw new ConflictException(
        `Asset has been modified by another user. Please refresh and try again. (v${existing.version} vs v${updateAssetDto.version})`,
      );
    }

    const {
      statusChangeReason,
      additionalWorkerIds,
      assignedToId,
      version,
      parts,
      attachments,
      deferralMode,
      deferralValue,
      deferralUnit,
      deferredUntil,
      ...rest
    } = updateAssetDto;

    const effectiveParentAssetId = (rest as any).parentId !== undefined 
      ? (rest as any).parentId 
      : rest.parentAssetId;

    delete (rest as any).parentId;

    if (effectiveParentAssetId !== undefined) {
      rest.parentAssetId = effectiveParentAssetId || null;
    }

    if (rest.name !== undefined) {
      const trimmedName = String(rest.name).trim();
      if (!trimmedName) {
        throw new BadRequestException('Asset name cannot be empty or whitespace.');
      }
      rest.name = trimmedName.slice(0, 255);
    }

    if (rest.description !== undefined && rest.description !== null) {
      rest.description = String(rest.description).slice(0, 2000);
    }

    // Cross-table validation on provided IDs
    await this.validateCrossTableRelations(organizationId, {
      locationId: rest.locationId,
      vendorId: rest.vendorId,
      customerId: rest.customerId,
      categoryId: rest.categoryId,
      teamId: rest.teamId,
    });

    // When an asset is attached to a NEW parent without an explicit lock choice,
    // default to "same room as parent" (physically co-located).
    if (
      (rest as any).lockLocationToParent === undefined &&
      rest.parentAssetId &&
      rest.parentAssetId !== existing.parentAssetId
    ) {
      (rest as any).lockLocationToParent = true;
    }

    // Handle lockLocationToParent update into specifications
    if ((rest as any).parentId !== undefined) {
      if (rest.parentAssetId === undefined) {
        rest.parentAssetId = (rest as any).parentId;
      }
      delete (rest as any).parentId;
    }

    if ((rest as any).lockLocationToParent !== undefined) {
      rest.specifications = {
        ...((existing.specifications as any) || {}),
        ...((rest as any).specifications || {}),
        lockLocationToParent: Boolean((rest as any).lockLocationToParent),
      };
      delete (rest as any).lockLocationToParent;
    }

    // Verify parent location lock if locationId is being modified directly
    const targetParentId = rest.parentAssetId !== undefined ? rest.parentAssetId : existing.parentAssetId;
    const isLockedToParent = rest.specifications?.lockLocationToParent !== undefined
      ? rest.specifications.lockLocationToParent
      : ((existing.specifications as any)?.lockLocationToParent ?? true);

    if (targetParentId && isLockedToParent) {
      const parentAsset = await this.prisma.asset.findUnique({
        where: { id: targetParentId },
        select: { id: true, name: true, locationId: true }
      });
      if (parentAsset) {
        if (rest.locationId !== undefined && rest.locationId !== null && parentAsset.locationId && rest.locationId !== parentAsset.locationId) {
          throw new BadRequestException(
            `Cannot move "${existing.name}". It is physically locked to parent machine "${parentAsset.name}". Unlock location or move the parent machine instead.`
          );
        }
        if (rest.locationId === undefined && parentAsset.locationId && (existing.parentAssetId !== targetParentId || rest.specifications?.lockLocationToParent === true)) {
          rest.locationId = parentAsset.locationId;
        }
      }
    }

    // If parent machine moves to a new location, cascade update to all co-located locked child assets (recursively down the branch)
    if (rest.locationId !== undefined && rest.locationId !== existing.locationId) {
      let currentParentIds = [id];
      const allLockedDescendantIds: string[] = [];

      while (currentParentIds.length > 0) {
        const children = await this.prisma.asset.findMany({
          where: {
            parentAssetId: { in: currentParentIds },
            organizationId,
            deletedAt: null,
          },
          select: { id: true, specifications: true },
        });

        const lockedChildren = children.filter(
          (c) => (c.specifications as any)?.lockLocationToParent !== false,
        );

        const lockedIds = lockedChildren.map((c) => c.id);
        if (lockedIds.length > 0) {
          allLockedDescendantIds.push(...lockedIds);
        }
        currentParentIds = lockedIds; // Continue down to next tier
      }

      if (allLockedDescendantIds.length > 0) {
        await this.prisma.asset.updateMany({
          where: { id: { in: allLockedDescendantIds } },
          data: { locationId: rest.locationId },
        });
      }
    }

    const proposedParentId = rest.parentAssetId;
    if (proposedParentId !== undefined && proposedParentId !== null && proposedParentId !== '') {
      await this.validateParentHierarchy(id, proposedParentId, organizationId);
    }

    const safeBarcode =
      rest.barCode !== undefined
        ? rest.barCode && rest.barCode.trim() !== ''
          ? rest.barCode.trim().slice(0, 255)
          : null
        : undefined;

    const safeQrCode =
      rest.qrCode !== undefined
        ? rest.qrCode && rest.qrCode.trim() !== ''
          ? rest.qrCode.trim().slice(0, 255)
          : null
        : undefined;

    let userOrgIds: string[] | undefined = undefined;
    if (additionalWorkerIds !== undefined) {
      const userOrgs = await this.prisma.userOrganization.findMany({
        where: {
          organizationId,
          userId: { in: additionalWorkerIds },
        },
        select: { id: true },
      });
      userOrgIds = userOrgs.map((uo) => uo.id);
    }

    let actualAssignedToId: string | null | undefined =
      assignedToId === null ? null : undefined;
    if (assignedToId) {
      const assignedUserOrg = await this.prisma.userOrganization.findFirst({
        where: { organizationId, userId: assignedToId },
        select: { id: true },
      });
      if (assignedUserOrg) {
        actualAssignedToId = assignedUserOrg.id;
      } else {
        const directUserOrg = await this.prisma.userOrganization.findFirst({
          where: { organizationId, id: assignedToId },
          select: { id: true },
        });
        if (directUserOrg) actualAssignedToId = directUserOrg.id;
      }
    }

    const data: any = {
      ...rest,
      version: { increment: 1 },
      ...(safeBarcode !== undefined && { barCode: safeBarcode }),
      ...(safeQrCode !== undefined && { qrCode: safeQrCode }),
      ...(actualAssignedToId !== undefined && {
        assignedToId: actualAssignedToId,
      }),
      ...(userOrgIds !== undefined && {
        UserOrganization_AssetAdditionalWorkers: {
          set: userOrgIds.map((wId) => ({ id: wId })),
        },
      }),
    };

    if (updateAssetDto.status && updateAssetDto.status !== existing.status) {
      const fromStatus = existing.status;
      const toStatus = updateAssetDto.status;

      await this.prisma.assetStatusHistory.create({
        data: {
          organizationId,
          assetId: id,
          fromStatus,
          toStatus: toStatus as any,
          changedById: userOrgId || 'system',
          reason: statusChangeReason
            ? String(statusChangeReason).slice(0, 1000)
            : null,
        },
      });

      if (toStatus === 'DOWN' && fromStatus !== 'DOWN') {
        data.downtimeStartedAt = new Date();
        this.notificationsGateway.notifyAssetDown({
          id,
          name: existing.name,
          location: (existing as any).location?.name,
          timestamp: new Date(),
          organizationId: existing.organizationId || organizationId,
        });

        const downPayload: AssetDownPayload = {
          id,
          name: existing.name,
          status: toStatus,
          organizationId,
        };
        this.eventEmitter.emit(AppEvents.ASSET_DOWN, downPayload);
      }

      if (
        fromStatus === 'DOWN' &&
        toStatus !== 'DOWN' &&
        existing.downtimeStartedAt
      ) {
        const downtimeMs = Math.max(
          0,
          Date.now() - new Date(existing.downtimeStartedAt).getTime(),
        );
        const downtimeMinutes = Math.floor(downtimeMs / 60000);
        data.totalDowntimeMinutes =
          (existing.totalDowntimeMinutes || 0) + downtimeMinutes;
        data.downtimeStartedAt = null;
      }

      const existingSpecs =
        existing.specifications &&
        typeof existing.specifications === 'object' &&
        !Array.isArray(existing.specifications)
          ? ({ ...(existing.specifications as Record<string, any>) })
          : {};

      const isDeferredStatus = [
        'DOWN',
        'MAINTENANCE',
        'STANDBY',
        'EMERGENCY_STOP',
      ].includes(toStatus);

      if (isDeferredStatus) {
        const nowDate = new Date();
        let computedUntil: string | null = null;
        if (deferredUntil) {
          const parsed = new Date(deferredUntil);
          if (!isNaN(parsed.getTime())) computedUntil = parsed.toISOString();
        } else if (
          deferralMode === 'FIXED' &&
          deferralValue &&
          deferralValue > 0 &&
          deferralUnit
        ) {
          const target = new Date(nowDate);
          if (deferralUnit === 'DAYS') {
            target.setDate(target.getDate() + deferralValue);
          } else if (deferralUnit === 'WEEKS') {
            target.setDate(target.getDate() + deferralValue * 7);
          } else if (deferralUnit === 'MONTHS') {
            target.setMonth(target.getMonth() + deferralValue);
          }
          computedUntil = target.toISOString();
        }

        existingSpecs.pmDeferral = {
          isDeferred: true,
          mode: deferralMode || (computedUntil ? 'FIXED' : 'INDEFINITE'),
          value: deferralValue || null,
          unit: deferralUnit || null,
          deferredAt: nowDate.toISOString(),
          deferredUntil: computedUntil,
          reason: statusChangeReason || null,
          previousStatus: fromStatus,
          deferredStatus: toStatus,
          awaitingPmReview: false,
        };
        data.specifications = existingSpecs;

        // Pause active PM schedules on this asset while deferred
        await this.prisma.pMSchedule.updateMany({
          where: {
            assetId: id,
            organizationId,
            deletedAt: null,
            status: 'ACTIVE',
          },
          data: { status: 'PAUSED' },
        });
      } else if (toStatus === 'OPERATIONAL' && fromStatus !== 'OPERATIONAL') {
        const prevDeferral = existingSpecs.pmDeferral || {};
        const deferredStart = prevDeferral.deferredAt
          ? new Date(prevDeferral.deferredAt)
          : existing.downtimeStartedAt
            ? new Date(existing.downtimeStartedAt)
            : new Date(existing.updatedAt);

        const deferredDays = Math.max(
          0,
          Math.floor((Date.now() - deferredStart.getTime()) / (1000 * 60 * 60 * 24)),
        );

        existingSpecs.pmDeferral = {
          ...prevDeferral,
          isDeferred: false,
          resumedAt: new Date().toISOString(),
          lastDeferredDays: deferredDays,
          awaitingPmReview: true,
        };
        data.specifications = existingSpecs;

        const operationalPayload: AssetOperationalPayload = {
          id,
          name: existing.name,
          organizationId,
          fromStatus,
          deferredDays,
          reason: statusChangeReason,
        };
        this.eventEmitter.emit(AppEvents.ASSET_OPERATIONAL, operationalPayload);
      }
    }

    try {
      const updatedAsset = await this.prisma.asset.update({
        where: { id, organizationId },
        data,
      });

      if (parts !== undefined && Array.isArray(parts)) {
        try {
          const targetPartIds = parts.map((p) => p.partId).filter(Boolean);
          await this.prisma.assetPart.deleteMany({
            where: {
              assetId: id,
              organizationId,
              partId: { notIn: targetPartIds },
            },
          });
          for (const p of parts) {
            if (p.partId) {
              await this.prisma.assetPart.upsert({
                where: {
                  assetId_partId: { assetId: id, partId: p.partId },
                },
                create: {
                  assetId: id,
                  partId: p.partId,
                  quantityNeeded: Math.max(1, Number(p.quantityNeeded) || 1),
                  organizationId,
                },
                update: {
                  quantityNeeded: Math.max(1, Number(p.quantityNeeded) || 1),
                },
              });
            }
          }
        } catch (err) {
          console.error('Failed to sync parts on asset update:', err);
        }
      }

      if (attachments !== undefined && Array.isArray(attachments)) {
        try {
          for (const att of attachments) {
            if (att.url && att.filename) {
              const existingFile = await this.prisma.assetFile.findFirst({
                where: { assetId: id, url: att.url, organizationId },
              });
              if (!existingFile) {
                await this.prisma.assetFile.create({
                  data: {
                    assetId: id,
                    organizationId,
                    filename: String(att.filename).slice(0, 255),
                    url: att.url,
                    mimeType: att.mimeType || 'application/octet-stream',
                    size: Math.max(0, Number(att.size) || 0),
                    uploadedById: userOrgId || 'system',
                  },
                });
              }
            }
          }
        } catch (err) {
          console.error('Failed to sync attachments on asset update:', err);
        }
      }

      return updatedAsset;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const targets = error.meta?.target as string[];
        if (targets && targets.includes('barCode')) {
          throw new BadRequestException(
            'An asset with this barcode already exists in your organization.',
          );
        }
        if (targets && targets.includes('qrCode')) {
          throw new BadRequestException(
            'An asset with this QR code already exists in your organization.',
          );
        }
        throw new BadRequestException('A unique constraint was violated.');
      }
      throw error;
    }
  }

  /**
   * Discovers all descendant asset IDs via recursive CTE with depth ceiling.
   */
  private async getDescendantAssetIds(
    rootAssetIds: string[],
    organizationId: string,
  ): Promise<string[]> {
    if (!rootAssetIds.length) return [];

    const result: any[] = await this.prisma.$queryRaw`
      WITH RECURSIVE AssetHierarchy AS (
        SELECT id, 1 as depth FROM "Asset"
        WHERE id = ANY(${rootAssetIds}::text[]) 
          AND "organizationId" = ${organizationId}
        UNION ALL
        SELECT a.id, ah.depth + 1 FROM "Asset" a
        INNER JOIN AssetHierarchy ah ON a."parentAssetId" = ah.id
        WHERE a."organizationId" = ${organizationId}
          AND ah.depth < 20
      )
      SELECT id FROM AssetHierarchy;
    `;

    return result.map((r) => r.id);
  }

  async archive(id: string) {
    await this.findOne(id); // Validates existence, tenant scoping & RBAC
    const organizationId = TenancyContext.organizationId || '';

    const descendantIds = await this.getDescendantAssetIds([id], organizationId);
    const targetIds = descendantIds.length > 0 ? descendantIds : [id];
    const now = new Date();

    // Cascading soft-delete across all dependent entities
    await this.prisma.asset.updateMany({
      where: { id: { in: targetIds }, organizationId, deletedAt: null },
      data: { deletedAt: now, status: 'DECOMMISSIONED' },
    });

    await this.prisma.workOrder.updateMany({
      where: {
        assetId: { in: targetIds },
        organizationId,
        deletedAt: null,
      },
      data: { status: 'CANCELLED', deletedAt: now },
    });

    await this.prisma.pMSchedule.updateMany({
      where: {
        assetId: { in: targetIds },
        organizationId,
        deletedAt: null,
      },
      data: { isActive: false, deletedAt: now },
    });

    await this.prisma.maintenanceRequest.updateMany({
      where: {
        assetId: { in: targetIds },
        organizationId,
        deletedAt: null,
      },
      data: { status: 'CANCELLED', deletedAt: now },
    });

    return {
      message: `Asset archived successfully`,
    };
  }

  async bulkArchive(ids: string[]) {
    const organizationId = TenancyContext.organizationId || '';
    if (!ids || ids.length === 0) return { message: 'No assets selected' };

    // Verify all IDs belong to tenant & check RBAC
    const assets = await this.prisma.asset.findMany({
      where: { id: { in: ids }, organizationId, deletedAt: null },
      select: { id: true, locationId: true },
    });

    if (!TenancyContext.hasPermission('ALL')) {
      const allowedLocations = TenancyContext.locationIds || [];
      if (allowedLocations.length > 0) {
        const forbidden = assets.some(
          (a) => a.locationId && !allowedLocations.includes(a.locationId),
        );
        if (forbidden) {
          throw new ForbiddenException(
            'Some selected assets are in locations you do not have permission to archive.',
          );
        }
      }
    }

    const validIds = assets.map((a) => a.id);
    const descendantIds = await this.getDescendantAssetIds(
      validIds,
      organizationId,
    );
    const targetIds = Array.from(new Set([...validIds, ...descendantIds]));
    const now = new Date();

    await this.prisma.asset.updateMany({
      where: { id: { in: targetIds }, organizationId, deletedAt: null },
      data: { deletedAt: now, status: 'DECOMMISSIONED' },
    });

    await this.prisma.workOrder.updateMany({
      where: {
        assetId: { in: targetIds },
        organizationId,
        deletedAt: null,
      },
      data: { status: 'CANCELLED', deletedAt: now },
    });

    await this.prisma.pMSchedule.updateMany({
      where: {
        assetId: { in: targetIds },
        organizationId,
        deletedAt: null,
      },
      data: { isActive: false, deletedAt: now },
    });

    await this.prisma.maintenanceRequest.updateMany({
      where: {
        assetId: { in: targetIds },
        organizationId,
        deletedAt: null,
      },
      data: { status: 'CANCELLED', deletedAt: now },
    });

    return {
      message: `${targetIds.length} assets archived successfully`,
    };
  }

  async hardDelete(id: string) {
    const res = await this.bulkHardDelete([id]);
    return {
      message: res.message || 'Asset permanently deleted from system.',
    };
  }

  async bulkHardDelete(ids: string[]) {
    const organizationId = TenancyContext.organizationId || '';
    if (!ids || ids.length === 0) return { message: 'No assets selected', count: 0 };

    const assets = await this.prisma.asset.findMany({
      where: { id: { in: ids }, organizationId, showArchived: true } as any,
      select: { id: true, locationId: true, name: true },
    });

    if (!assets.length) {
      return { message: 'No matching assets found to delete.', count: 0 };
    }

    if (!TenancyContext.hasPermission('ALL')) {
      const allowedLocations = TenancyContext.locationIds || [];
      if (allowedLocations.length > 0) {
        const forbidden = assets.some(
          (a) => a.locationId && !allowedLocations.includes(a.locationId),
        );
        if (forbidden) {
          throw new ForbiddenException(
            'Some selected assets are in locations you do not have permission to delete.',
          );
        }
      }
    }

    const validIds = assets.map((a) => a.id);
    const descendantIds = await this.getDescendantAssetIds(
      validIds,
      organizationId,
    );
    const targetIds = Array.from(new Set([...validIds, ...descendantIds]));

    // 1. Unlink child assets
    await this.prisma.asset.updateMany({
      where: { parentAssetId: { in: targetIds }, organizationId, showArchived: true } as any,
      data: { parentAssetId: null },
    });

    // 2. Dissociate Work Orders and Maintenance Requests
    await this.prisma.workOrder.updateMany({
      where: { assetId: { in: targetIds }, organizationId, showArchived: true } as any,
      data: { assetId: null },
    });

    await this.prisma.maintenanceRequest.updateMany({
      where: { assetId: { in: targetIds }, organizationId, showArchived: true } as any,
      data: { assetId: null },
    });

    // 3. Delete Meters & their readings
    const meters = await this.prisma.meter.findMany({
      where: { assetId: { in: targetIds }, organizationId, showArchived: true } as any,
      select: { id: true },
    });
    if (meters.length > 0) {
      const meterIds = meters.map((m) => m.id);
      await this.prisma.meterReading.deleteMany({
        where: { meterId: { in: meterIds } },
      });
      await this.prisma.meter.deleteMany({
        where: { id: { in: meterIds }, organizationId, forceHardDelete: true } as any,
      });
    }

    // 4. Delete PMSchedules, Permits, CalibrationRecords, DowntimeEvents
    await this.prisma.pMSchedule.deleteMany({
      where: { assetId: { in: targetIds }, organizationId, forceHardDelete: true } as any,
    });

    await this.prisma.permit.deleteMany({
      where: { assetId: { in: targetIds }, organizationId, forceHardDelete: true } as any,
    });

    await this.prisma.calibrationRecord.deleteMany({
      where: { assetId: { in: targetIds } },
    });

    await this.prisma.downtimeEvent.deleteMany({
      where: { assetId: { in: targetIds } },
    });

    // 5. Delete Attachments, SpareParts, StatusHistory
    await this.prisma.assetFile.deleteMany({
      where: { assetId: { in: targetIds } },
    });

    await this.prisma.assetPart.deleteMany({
      where: { assetId: { in: targetIds } },
    });

    await this.prisma.assetStatusHistory.deleteMany({
      where: { assetId: { in: targetIds } },
    });

    // 6. PERMANENTLY PURGE FROM DATABASE USING forceHardDelete: true
    const deleteResult = await this.prisma.asset.deleteMany({
      where: { id: { in: targetIds }, organizationId, forceHardDelete: true } as any,
    });

    return {
      message: `Successfully permanently deleted ${deleteResult.count} assets.`,
      count: deleteResult.count,
    };
  }

  async remove(id: string) {
    return this.hardDelete(id);
  }

  async bulkRemove(ids: string[]) {
    return this.bulkHardDelete(ids);
  }

  async restore(id: string) {
    const organizationId = TenancyContext.organizationId || '';
    const asset = await this.prisma.asset.findFirst({
      where: { id, organizationId, showArchived: true } as any,
    });
    if (!asset) {
      throw new NotFoundException('Asset not found or access denied.');
    }
    return this.prisma.asset.update({
      where: { id },
      data: { deletedAt: null, status: 'OPERATIONAL' },
    });
  }

  async bulkRestore(ids?: string[], restoreAll: boolean = false) {
    const organizationId = TenancyContext.organizationId || '';
    const where: any = {
      organizationId,
      showArchived: true,
      deletedAt: { not: null },
    };
    if (!restoreAll && ids && ids.length > 0) {
      where.id = { in: ids };
    }
    const result = await this.prisma.asset.updateMany({
      where,
      data: { deletedAt: null, status: 'OPERATIONAL' },
    });
    return {
      message: `Successfully restored ${result.count} assets from archive.`,
      restoredCount: result.count,
    };
  }

  async addAttachment(assetId: string, file: Express.Multer.File) {
    if (!file || !file.originalname) {
      throw new BadRequestException('Attachment file is missing or invalid.');
    }

    const ext = extname(file.originalname).toLowerCase();
    if (DANGEROUS_EXTENSIONS.has(ext)) {
      throw new BadRequestException(
        `File extension '${ext}' is blacklisted for security reasons.`,
      );
    }

    if (file.mimetype && !ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException(
        `MIME type '${file.mimetype}' is not permitted.`,
      );
    }

    await this.findOne(assetId); // Validates existence, tenant scoping & RBAC
    const userOrgId = TenancyContext.userOrgId;
    const organizationId = TenancyContext.organizationId || '';

    return this.prisma.assetFile.create({
      data: {
        organizationId,
        assetId,
        filename: file.originalname.slice(0, 255),
        url: file.filename
          ? `/files/serve/${file.filename}`
          : `/files/${Date.now()}-${file.originalname}`,
        mimeType: file.mimetype || 'application/octet-stream',
        size: Math.max(0, Number(file.size) || 0),
        uploadedById: userOrgId || 'system',
      },
    });
  }

  async removeAttachment(assetId: string, fileId: string) {
    await this.findOne(assetId); // Validates existence, tenant scoping & RBAC
    const organizationId = TenancyContext.organizationId || '';

    const file = await this.prisma.assetFile.findFirst({
      where: { id: fileId, assetId, organizationId },
    });

    if (!file) {
      throw new NotFoundException('Attachment not found on this asset');
    }

    await this.prisma.assetFile.deleteMany({
      where: { id: fileId, assetId, organizationId },
    });
    return { message: 'Attachment removed successfully' };
  }

  async getStatusHistory(assetId: string) {
    await this.findOne(assetId); // Validates existence, tenant scoping & RBAC
    const organizationId = TenancyContext.organizationId || '';

    return this.prisma.assetStatusHistory.findMany({
      where: { assetId, organizationId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async getReliabilityMetrics(assetId: string) {
    const asset = await this.findOne(assetId); // Validates existence, tenant scoping & RBAC
    const organizationId = TenancyContext.organizationId || '';

    const history = await this.prisma.assetStatusHistory.findMany({
      where: { assetId, organizationId },
      orderBy: { createdAt: 'asc' },
    });

    let totalDowntimeMs = 0;
    let breakdownCount = 0;
    let lastDownStart: Date | null = null;

    const firstStatusDate = history[0]?.createdAt || asset.createdAt;

    history.forEach((event) => {
      if (event.toStatus === 'DOWN') {
        breakdownCount++;
        lastDownStart = new Date(event.createdAt);
      } else if (event.toStatus === 'OPERATIONAL' && lastDownStart) {
        const delta = Math.max(
          0,
          new Date(event.createdAt).getTime() - lastDownStart.getTime(),
        );
        totalDowntimeMs += delta;
        lastDownStart = null;
      }
    });

    if (asset.status === 'DOWN' && asset.downtimeStartedAt) {
      const ongoingDelta = Math.max(
        0,
        Date.now() - new Date(asset.downtimeStartedAt).getTime(),
      );
      totalDowntimeMs += ongoingDelta;
    }

    const totalOperationalTimeMs = Math.max(
      0,
      Date.now() - (firstStatusDate?.getTime() || Date.now()),
    );

    const effectiveDowntimeMs = Math.min(
      totalDowntimeMs,
      totalOperationalTimeMs > 0 ? totalOperationalTimeMs : totalDowntimeMs,
    );

    const mttrHours =
      breakdownCount > 0
        ? effectiveDowntimeMs / (1000 * 60 * 60) / breakdownCount
        : 0;
    const mttfHours =
      breakdownCount > 0 && totalOperationalTimeMs > effectiveDowntimeMs
        ? (totalOperationalTimeMs - effectiveDowntimeMs) /
          (1000 * 60 * 60) /
          breakdownCount
        : 0;

    const mtbfHours = mttfHours + mttrHours;

    const uptimePercentage =
      totalOperationalTimeMs > 0
        ? Math.min(
            100,
            Math.max(
              0,
              ((totalOperationalTimeMs - effectiveDowntimeMs) /
                totalOperationalTimeMs) *
                100,
            ),
          )
        : 100;

    return {
      mttr: Number(mttrHours.toFixed(2)),
      mttf: Number(mttfHours.toFixed(2)),
      mtbf: Number(mtbfHours.toFixed(2)),
      uptime: Number(uptimePercentage.toFixed(1)),
      breakdowns: breakdownCount,
      totalDowntimeMinutes: Math.floor(effectiveDowntimeMs / 60000),
    };
  }

  async logMeterReading(
    assetId: string,
    meterId: string,
    value: number,
    notes?: string,
  ) {
    if (typeof value !== 'number' || isNaN(value) || !isFinite(value)) {
      throw new BadRequestException('Meter reading value must be a valid number.');
    }

    await this.findOne(assetId); // Validates existence, tenant scoping & RBAC
    const organizationId = TenancyContext.organizationId || '';
    const userOrgId = TenancyContext.userOrgId;

    const meter = await this.prisma.meter.findFirst({
      where: { id: meterId, assetId, organizationId, deletedAt: null },
    });

    if (!meter) {
      throw new NotFoundException(
        `Meter ${meterId} not found on asset ${assetId}`,
      );
    }

    const reading = await this.prisma.meterReading.create({
      data: {
        meterId,
        value,
        recordedById: userOrgId || 'system',
        notes: notes ? String(notes).slice(0, 1000) : null,
        organizationId,
      },
    });

    await this.prisma.meter.update({
      where: { id: meterId, organizationId },
      data: { currentValue: value },
    });

    const meterPayload: MeterReadingLoggedPayload = {
      assetId,
      meterId,
      value,
      organizationId,
    };
    this.eventEmitter.emit(AppEvents.METER_READING_LOGGED, meterPayload);

    return reading;
  }

  private calculateDepreciation(asset: any) {
    if (
      !asset.purchasePrice ||
      !asset.placedInServiceDate ||
      !asset.usefulLifeYears ||
      Number(asset.usefulLifeYears) <= 0
    ) {
      return {
        currentBookValue: asset.purchasePrice ? Number(asset.purchasePrice) : 0,
        depreciationToDate: 0,
        annualRate: 0,
      };
    }

    const purchasePrice = Math.max(0, Number(asset.purchasePrice));
    const residualValue = Math.min(
      purchasePrice,
      Math.max(0, Number(asset.residualValue || 0)),
    );
    const usefulLifeYears = Math.max(1, Number(asset.usefulLifeYears));
    const inServiceDate = new Date(asset.placedInServiceDate);
    const ageMs = Math.max(0, Date.now() - inServiceDate.getTime());
    const ageYears = ageMs / (1000 * 60 * 60 * 24 * 365.25);

    if (asset.depreciationMethod === 'STRAIGHT_LINE' || !asset.depreciationMethod) {
      const depreciableAmount = Math.max(0, purchasePrice - residualValue);
      const annualDepreciation = depreciableAmount / usefulLifeYears;
      const totalDepreciation = Math.min(
        annualDepreciation * ageYears,
        depreciableAmount,
      );

      return {
        currentBookValue: Number(
          (purchasePrice - totalDepreciation).toFixed(2),
        ),
        depreciationToDate: Number(totalDepreciation.toFixed(2)),
        annualRate: Number(annualDepreciation.toFixed(2)),
      };
    }

    return {
      currentBookValue: purchasePrice,
      depreciationToDate: 0,
      annualRate: 0,
    };
  }

  async importCsv(file: Express.Multer.File) {
    const orgId = TenancyContext.organizationId;
    if (!orgId) {
      throw new BadRequestException('Organization context is missing.');
    }
    if (!file || !file.buffer) {
      throw new BadRequestException('CSV file buffer is missing.');
    }

    let workbook: xlsx.WorkBook;
    try {
      workbook = xlsx.read(file.buffer, { type: 'buffer' });
    } catch {
      throw new BadRequestException('Invalid or unreadable CSV/Excel format.');
    }

    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      throw new BadRequestException('No sheets found in uploaded workbook.');
    }

    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) {
      throw new BadRequestException('Workbook sheet is empty or corrupt.');
    }

    const data: any[] = xlsx.utils.sheet_to_json(sheet);
    if (!Array.isArray(data) || data.length === 0) {
      throw new BadRequestException('The uploaded file is empty.');
    }

    if (data.length > 500) {
      throw new BadRequestException(
        'File exceeds maximum limit of 500 rows per import.',
      );
    }

    // Usage Limit Guard check
    const subscription = await this.prisma.organizationSubscription.findUnique({
      where: { organizationId: orgId },
    });

    // Fetch tenant locations for name matching
    const tenantLocations = await this.prisma.location.findMany({
      where: { organizationId: orgId, deletedAt: null },
      select: { id: true, name: true },
    });

    const locationMapByName = new Map<string, string>();
    tenantLocations.forEach((loc) => {
      locationMapByName.set(loc.name.toLowerCase().trim(), loc.id);
    });
    const defaultLocationId = tenantLocations[0]?.id;

    // Fetch all tenant assets (active and soft-deleted) to allow smart upsert,
    // unarchiving, and avoid unique constraint crashes on (barCode, organizationId)
    const existingAssets = await this.prisma.asset.findMany({
      where: { organizationId: orgId, showArchived: true } as any,
      select: {
        id: true,
        name: true,
        barCode: true,
        qrCode: true,
        deletedAt: true,
      },
    });

    const assetById = new Map<string, (typeof existingAssets)[0]>();
    const assetByBarcode = new Map<string, (typeof existingAssets)[0]>();
    const assetByQrcode = new Map<string, (typeof existingAssets)[0]>();

    for (const a of existingAssets) {
      assetById.set(a.id, a);
      if (a.barCode) {
        assetByBarcode.set(a.barCode.trim().toLowerCase(), a);
      }
      if (a.qrCode) {
        assetByQrcode.set(a.qrCode.trim().toLowerCase(), a);
      }
    }

    const cleanCode = (val: any): string | null => {
      if (val === undefined || val === null) return null;
      const s = String(val).trim();
      if (!s) return null;
      const lower = s.toLowerCase();
      if (
        [
          'na',
          'n/a',
          'none',
          'null',
          '-',
          '--',
          'undefined',
          'nil',
          'empty',
        ].includes(lower)
      ) {
        return null;
      }
      return s;
    };

    const validStatuses = new Set([
      'OPERATIONAL',
      'DOWN',
      'MAINTENANCE',
      'STANDBY',
      'DECOMMISSIONED',
      'DISPOSED',
    ]);
    const validCriticalities = new Set(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);

    const seenBarcodesInBatch = new Map<string, number>();
    const seenQrcodesInBatch = new Map<string, number>();
    let createdCount = 0;
    let updatedCount = 0;
    const errors: { row: number; reason: string }[] = [];

    // Helper to extract value using flexible, case-insensitive, punctuation-insensitive matching
    const extractCell = (row: Record<string, any>, targetKeys: string[]): any => {
      // 1. Direct match
      for (const k of targetKeys) {
        if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== '') {
          return row[k];
        }
      }
      // 2. Normalized match (remove spaces, underscores, hyphens, lowercase)
      const cleanTargetSet = new Set(
        targetKeys.map((k) => k.toLowerCase().replace(/[\s_\-\.]/g, '')),
      );
      for (const [colName, val] of Object.entries(row)) {
        if (val === undefined || val === null || String(val).trim() === '') continue;
        const cleanCol = colName.toLowerCase().replace(/[\s_\-\.]/g, '').trim();
        if (cleanTargetSet.has(cleanCol)) {
          return val;
        }
      }
      return undefined;
    };

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      if (!row || typeof row !== 'object') continue;

      // Check if row is completely empty
      const isCompletelyEmpty = Object.values(row).every(
        (v) => v === undefined || v === null || String(v).trim() === '',
      );
      if (isCompletelyEmpty) {
        continue;
      }

      const rawName = extractCell(row, [
        'Asset Name',
        'name',
        'Name',
        'NAME',
        'asset_name',
        'assetName',
        'AssetName',
        'Asset',
        'asset',
        'Equipment',
        'equipment',
        'Equipment Name',
        'equipment_name',
        'Machine',
        'machine',
        'Machine Name',
        'machine_name',
        'Title',
        'title',
        'Item',
        'Item Name',
      ]);

      if (!rawName || String(rawName).trim().length === 0) {
        const detectedHeaders = Object.keys(row).join(', ');
        errors.push({
          row: i + 2, // 1-indexed Excel row (header is row 1)
          reason: `Missing Asset Name. Detected column headers in this row: [${detectedHeaders}].`,
        });
        continue;
      }

      const trimmedName = String(rawName).trim().slice(0, 255);

      try {
        // Location resolution
        const rawLoc = extractCell(row, [
          'Location Name',
          'location',
          'Location',
          'LOCATION',
          'locationId',
          'LocationId',
          'location_name',
          'facility',
          'Facility',
          'Site',
          'site',
          'Area',
          'area',
          'Room',
          'room',
        ]);

        let resolvedLocationId: string | undefined = undefined;
        if (rawLoc) {
          const locStr = String(rawLoc).trim();
          if (tenantLocations.some((l) => l.id === locStr)) {
            resolvedLocationId = locStr;
          } else if (locationMapByName.has(locStr.toLowerCase())) {
            resolvedLocationId = locationMapByName.get(locStr.toLowerCase());
          }
        }

        if (!resolvedLocationId) {
          resolvedLocationId = defaultLocationId;
        }

        if (!resolvedLocationId) {
          throw new Error('No valid location available in organization.');
        }

        const rawStatusVal = extractCell(row, [
          'Status',
          'status',
          'STATUS',
          'Asset Status',
          'asset_status',
          'State',
          'state',
          'Condition',
          'condition',
        ]);
        const rawStatus = String(rawStatusVal || 'OPERATIONAL').trim().toUpperCase();
        const status = validStatuses.has(rawStatus)
          ? (rawStatus as AssetStatus)
          : AssetStatus.OPERATIONAL;

        const rawCritVal = extractCell(row, [
          'Criticality',
          'criticality',
          'CRITICALITY',
          'Priority',
          'priority',
          'PRIORITY',
          'Tier',
          'tier',
        ]);
        const rawCrit = String(rawCritVal || 'MEDIUM').trim().toUpperCase();
        const criticality = validCriticalities.has(rawCrit)
          ? (rawCrit as Criticality)
          : Criticality.MEDIUM;

        const rawBrand = extractCell(row, [
          'Brand',
          'brand',
          'BRAND',
          'Manufacturer',
          'manufacturer',
          'Make',
          'make',
          'Vendor',
          'vendor',
        ]);
        const rawModel = extractCell(row, [
          'Model',
          'model',
          'MODEL',
          'Model Number',
          'model_number',
          'Model No',
          'model_no',
        ]);
        const rawSerial = extractCell(row, [
          'Serial Number',
          'serialNumber',
          'SerialNumber',
          'serial_number',
          'SERIAL',
          'Serial',
          'serial',
          'SN',
          'sn',
        ]);
        const rawCategory = extractCell(row, [
          'Category',
          'category',
          'CATEGORY',
          'Category Name',
          'category_name',
          'Type',
          'type',
          'Asset Type',
          'asset_type',
          'Group',
          'group',
        ]);
        const rawBarcodeVal = extractCell(row, [
          'Barcode',
          'barCode',
          'barcode',
          'BARCODE',
          'Bar Code',
          'bar_code',
        ]);
        const cleanBarcode = cleanCode(rawBarcodeVal);

        const rawQrcodeVal = extractCell(row, [
          'QRCode',
          'qrCode',
          'qrcode',
          'QRCODE',
          'QR Code',
          'qr_code',
        ]);
        const cleanQrcode = cleanCode(rawQrcodeVal);

        const rawDesc = extractCell(row, [
          'Description',
          'description',
          'DESCRIPTION',
          'Notes',
          'notes',
          'NOTES',
          'Details',
          'details',
          'Comments',
          'comments',
        ]);

        const rawPrice = extractCell(row, [
          'Purchase Price',
          'purchasePrice',
          'PurchasePrice',
          'purchase_price',
          'Price',
          'price',
          'Cost',
          'cost',
          'Value',
          'value',
          'Amount',
          'amount',
        ]);
        let purchasePrice: number | undefined = undefined;
        if (rawPrice !== undefined && rawPrice !== null && rawPrice !== '') {
          const p = Number(rawPrice);
          if (!isNaN(p) && isFinite(p) && p >= 0) purchasePrice = p;
        }

        const rawId = extractCell(row, [
          'ID',
          'id',
          'Id',
          'Asset ID',
          'asset_id',
          'assetId',
          'AssetId',
        ]);
        const cleanId = rawId ? String(rawId).trim() : null;

        // Smart asset matching: ID -> Barcode -> QRCode
        let matchedAsset: (typeof existingAssets)[0] | undefined = undefined;
        if (cleanId && assetById.has(cleanId)) {
          matchedAsset = assetById.get(cleanId);
        } else if (cleanBarcode && assetByBarcode.has(cleanBarcode.toLowerCase())) {
          matchedAsset = assetByBarcode.get(cleanBarcode.toLowerCase());
        } else if (cleanQrcode && assetByQrcode.has(cleanQrcode.toLowerCase())) {
          matchedAsset = assetByQrcode.get(cleanQrcode.toLowerCase());
        }

        // Validate uniqueness within file and against active assets
        if (cleanBarcode) {
          const barcodeLower = cleanBarcode.toLowerCase();
          const prevRow = seenBarcodesInBatch.get(barcodeLower);
          if (prevRow !== undefined && prevRow !== i + 2) {
            throw new Error(
              `Duplicate barcode "${cleanBarcode}" appears multiple times in file (row ${prevRow} and row ${i + 2}).`,
            );
          }
          seenBarcodesInBatch.set(barcodeLower, i + 2);

          const existingConflict = assetByBarcode.get(barcodeLower);
          if (
            existingConflict &&
            (!matchedAsset || existingConflict.id !== matchedAsset.id)
          ) {
            throw new Error(
              `Barcode "${cleanBarcode}" is already in use by asset "${existingConflict.name}".`,
            );
          }
        }

        if (cleanQrcode) {
          const qrLower = cleanQrcode.toLowerCase();
          const prevQrRow = seenQrcodesInBatch.get(qrLower);
          if (prevQrRow !== undefined && prevQrRow !== i + 2) {
            throw new Error(
              `Duplicate QR code "${cleanQrcode}" appears multiple times in file (row ${prevQrRow} and row ${i + 2}).`,
            );
          }
          seenQrcodesInBatch.set(qrLower, i + 2);

          const existingQrConflict = assetByQrcode.get(qrLower);
          if (
            existingQrConflict &&
            (!matchedAsset || existingQrConflict.id !== matchedAsset.id)
          ) {
            throw new Error(
              `QR Code "${cleanQrcode}" is already in use by asset "${existingQrConflict.name}".`,
            );
          }
        }

        if (matchedAsset) {
          await this.prisma.asset.update({
            where: { id: matchedAsset.id },
            data: {
              deletedAt: null, // Restore / unarchive asset if it was soft-deleted
              name: this.sanitizeCsvCell(trimmedName),
              status,
              criticality,
              locationId: resolvedLocationId,
              description: rawDesc
                ? this.sanitizeCsvCell(rawDesc).slice(0, 1000)
                : undefined,
              brand: rawBrand ? this.sanitizeCsvCell(rawBrand).slice(0, 255) : undefined,
              model: rawModel ? this.sanitizeCsvCell(rawModel).slice(0, 255) : undefined,
              serialNumber: rawSerial
                ? this.sanitizeCsvCell(rawSerial).slice(0, 255)
                : undefined,
              category: rawCategory
                ? this.sanitizeCsvCell(rawCategory).slice(0, 255)
                : undefined,
              barCode: cleanBarcode
                ? this.sanitizeCsvCell(cleanBarcode).slice(0, 255)
                : undefined,
              qrCode: cleanQrcode
                ? this.sanitizeCsvCell(cleanQrcode).slice(0, 255)
                : undefined,
              purchasePrice: purchasePrice !== undefined ? purchasePrice : undefined,
              version: { increment: 1 },
            },
          });

          if (cleanBarcode) {
            assetByBarcode.set(cleanBarcode.toLowerCase(), matchedAsset);
          }
          if (cleanQrcode) {
            assetByQrcode.set(cleanQrcode.toLowerCase(), matchedAsset);
          }
          updatedCount++;
        } else {
          // If creating a brand new asset, check subscription limit
          if (subscription?.maxAssets) {
            const currentTotal =
              existingAssets.filter((a) => !a.deletedAt).length + createdCount;
            if (currentTotal >= subscription.maxAssets) {
              throw new HttpException(
                `Import exceeds subscription limit: Plan allows max ${subscription.maxAssets} assets (current: ${currentTotal}).`,
                HttpStatus.PAYMENT_REQUIRED,
              );
            }
          }

          const created = await this.prisma.asset.create({
            data: {
              organizationId: orgId,
              name: this.sanitizeCsvCell(trimmedName),
              status,
              criticality,
              locationId: resolvedLocationId,
              description: rawDesc
                ? this.sanitizeCsvCell(rawDesc).slice(0, 1000)
                : null,
              brand: rawBrand ? this.sanitizeCsvCell(rawBrand).slice(0, 255) : null,
              model: rawModel ? this.sanitizeCsvCell(rawModel).slice(0, 255) : null,
              serialNumber: rawSerial
                ? this.sanitizeCsvCell(rawSerial).slice(0, 255)
                : null,
              category: rawCategory
                ? this.sanitizeCsvCell(rawCategory).slice(0, 255)
                : null,
              barCode: cleanBarcode
                ? this.sanitizeCsvCell(cleanBarcode).slice(0, 255)
                : null,
              qrCode: cleanQrcode
                ? this.sanitizeCsvCell(cleanQrcode).slice(0, 255)
                : null,
              purchasePrice,
              version: 1,
            } as any,
          });

          assetById.set(created.id, created);
          if (created.barCode) {
            assetByBarcode.set(created.barCode.trim().toLowerCase(), created);
          }
          if (created.qrCode) {
            assetByQrcode.set(created.qrCode.trim().toLowerCase(), created);
          }
          createdCount++;
        }
      } catch (err: any) {
        errors.push({
          row: i + 2, // 1-indexed Excel row
          reason: err.message || 'Row import error',
        });
      }
    }

    const totalProcessed = createdCount + updatedCount;

    if (totalProcessed === 0) {
      if (errors.length > 0) {
        throw new BadRequestException(
          `No assets could be imported (${errors.length} invalid rows). First issue at row ${errors[0].row}: ${errors[0].reason}`,
        );
      } else {
        throw new BadRequestException(
          'No valid asset rows found in the uploaded file. Please make sure your spreadsheet contains data under an "Asset Name" or "Name" column.',
        );
      }
    }

    const message =
      updatedCount > 0
        ? `Successfully processed ${totalProcessed} assets (${createdCount} created, ${updatedCount} updated).`
        : `Successfully imported ${createdCount} assets.`;

    return {
      message,
      assetsCreated: totalProcessed,
      createdCount,
      updatedCount,
      importedCount: totalProcessed,
      failedCount: errors.length,
      errors: errors.slice(0, 25),
    };
  }

  async exportCsv() {
    const orgId = TenancyContext.organizationId;
    if (!orgId) {
      throw new BadRequestException('Organization context is missing.');
    }

    const where: any = { organizationId: orgId, deletedAt: null };
    this.applyRBAC(where);

    const assets = await this.prisma.asset.findMany({
      where,
      include: {
        location: { select: { name: true } },
      },
      take: 2500,
      orderBy: { createdAt: 'desc' },
    });

    const data = assets.map((a) => ({
      ID: a.id,
      Name: this.sanitizeCsvCell(a.name),
      Status: a.status,
      Criticality: a.criticality,
      Location: this.sanitizeCsvCell(a.location?.name || a.locationId),
      Brand: this.sanitizeCsvCell(a.brand || ''),
      Model: this.sanitizeCsvCell(a.model || ''),
      SerialNumber: this.sanitizeCsvCell(a.serialNumber || ''),
      Barcode: this.sanitizeCsvCell(a.barCode || ''),
      QRCode: this.sanitizeCsvCell(a.qrCode || ''),
      Category: this.sanitizeCsvCell(a.category || ''),
      PurchasePrice:
        a.purchasePrice !== null && a.purchasePrice !== undefined
          ? Number(a.purchasePrice)
          : '',
      CreatedAt: a.createdAt,
    }));

    const worksheet = xlsx.utils.json_to_sheet(data);
    const workbook = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(workbook, worksheet, 'Assets');
    return xlsx.write(workbook, { type: 'buffer', bookType: 'csv' });
  }

  /**
   * Retrieves the comprehensive organizational hierarchy tree for all assets or a specific root subtree,
   * supporting server-side filtering by status, search term, location, and criticality.
   */
  async getHierarchyTree(query?: {
    rootAssetId?: string;
    status?: string;
    search?: string;
    locationId?: string;
    criticality?: string;
  }) {
    const organizationId = TenancyContext.organizationId || '';
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    const { rootAssetId, status, search, locationId, criticality } = query || {};

    const where: any = {
      organizationId,
      deletedAt: null,
    };
    this.applyRBAC(where);

    const assets = await this.prisma.asset.findMany({
      where,
      select: {
        id: true,
        name: true,
        description: true,
        status: true,
        criticality: true,
        brand: true,
        model: true,
        serialNumber: true,
        category: true,
        imageUrl: true,
        parentAssetId: true,
        locationId: true,
        location: {
          select: {
            id: true,
            name: true,
          },
        },
        custodian: {
          select: {
            user: {
              select: {
                id: true,
                name: true,
                avatarUrl: true,
              },
            },
          },
        },
        _count: {
          select: {
            workOrders: {
              where: {
                status: { notIn: ['COMPLETED', 'CANCELLED'] },
              },
            },
            children: {
              where: {
                deletedAt: null,
              },
            },
            meters: true,
            attachments: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    const assetMap = new Map<string, any>();
    const childrenMap = new Map<string, string[]>();

    for (const asset of assets) {
      assetMap.set(asset.id, {
        id: asset.id,
        name: asset.name,
        description: asset.description,
        status: asset.status,
        criticality: asset.criticality,
        brand: asset.brand,
        model: asset.model,
        serialNumber: asset.serialNumber,
        category: asset.category,
        imageUrl: asset.imageUrl,
        parentAssetId: asset.parentAssetId,
        locationId: asset.locationId,
        location: asset.location,
        custodian: asset.custodian?.user || null,
        openWorkOrdersCount: asset._count.workOrders,
        directChildrenCount: asset._count.children,
        metersCount: asset._count.meters,
        attachmentsCount: asset._count.attachments,
        children: [],
        depth: 0,
        levelName: 'Root Equipment',
        totalDescendants: 0,
        isDirectMatch: true,
        hasMatchingDescendant: false,
      });

      if (asset.parentAssetId) {
        const list = childrenMap.get(asset.parentAssetId) || [];
        list.push(asset.id);
        childrenMap.set(asset.parentAssetId, list);
      }
    }

    // 1. Calculate complete unconditional allRoots metadata so frontend dropdown always has all roots
    const countAllDescendants = (id: string, visited = new Set<string>()): number => {
      if (visited.has(id)) return 0;
      visited.add(id);
      const cIds = childrenMap.get(id) || [];
      let count = cIds.length;
      for (const cId of cIds) {
        count += countAllDescendants(cId, visited);
      }
      return count;
    };

    const allRoots: Array<{ id: string; name: string; totalDescendants: number }> = [];
    for (const asset of assets) {
      if (!asset.parentAssetId || !assetMap.has(asset.parentAssetId)) {
        allRoots.push({
          id: asset.id,
          name: asset.name,
          totalDescendants: countAllDescendants(asset.id),
        });
      }
    }

    // 2. Filter evaluation function
    const hasFilter = Boolean(
      (status && status !== 'ALL') ||
      (search && search.trim()) ||
      (locationId && locationId !== 'ALL') ||
      (criticality && criticality !== 'ALL')
    );

    const doesNodeDirectlyMatch = (node: any): boolean => {
      if (status && status !== 'ALL') {
        if (node.status !== status) return false;
      }
      if (criticality && criticality !== 'ALL') {
        if (node.criticality !== criticality) return false;
      }
      if (locationId && locationId !== 'ALL') {
        if (node.location?.id !== locationId && node.locationId !== locationId) return false;
      }
      if (search && search.trim()) {
        const term = search.trim().toLowerCase();
        const matchesName = node.name?.toLowerCase().includes(term);
        const matchesModel = node.model?.toLowerCase().includes(term);
        const matchesSerial = node.serialNumber?.toLowerCase().includes(term);
        const matchesLoc = node.location?.name?.toLowerCase().includes(term);
        const matchesDesc = node.description?.toLowerCase().includes(term);
        if (!matchesName && !matchesModel && !matchesSerial && !matchesLoc && !matchesDesc) return false;
      }
      return true;
    };

    // 3. Recursive tree builder with branch pruning
    const buildSubtree = (
      nodeId: string,
      depth = 0,
      ancestorSet = new Set<string>(),
    ): any => {
      const node = assetMap.get(nodeId);
      if (!node) return null;
      if (ancestorSet.has(nodeId) || depth > 25) {
        return { ...node, depth, levelName: 'Component', children: [] };
      }

      const nextAncestors = new Set(ancestorSet);
      nextAncestors.add(nodeId);

      const levelName =
        depth === 0
          ? 'Root Equipment'
          : depth === 1
          ? 'Sub-Assembly'
          : depth === 2
          ? 'Component'
          : 'Sub-Component';

      const childIds = childrenMap.get(nodeId) || [];
      const childrenNodes: any[] = [];
      let totalDescendants = 0;
      let hasMatchingDescendant = false;

      for (const childId of childIds) {
        const childTree = buildSubtree(childId, depth + 1, nextAncestors);
        if (childTree) {
          childrenNodes.push(childTree);
          totalDescendants += (childTree.totalDescendants || 0) + 1;
          if (childTree.isDirectMatch || childTree.hasMatchingDescendant) {
            hasMatchingDescendant = true;
          }
        }
      }

      const isDirectMatch = doesNodeDirectlyMatch(node);

      // If filtering is active, only retain this node if it matches directly OR has a matching descendant
      if (hasFilter && !isDirectMatch && !hasMatchingDescendant) {
        return null;
      }

      return {
        ...node,
        depth,
        levelName,
        children: childrenNodes,
        totalDescendants,
        isDirectMatch,
        hasMatchingDescendant,
      };
    };

    // 4. Build root nodes
    const rootNodes: any[] = [];
    if (rootAssetId && rootAssetId !== 'ALL' && assetMap.has(rootAssetId)) {
      const tree = buildSubtree(rootAssetId, 0);
      if (tree) rootNodes.push(tree);
    } else {
      for (const asset of assets) {
        if (!asset.parentAssetId || !assetMap.has(asset.parentAssetId)) {
          const tree = buildSubtree(asset.id, 0);
          if (tree) rootNodes.push(tree);
        }
      }
    }

    let maxDepth = 0;
    let matchingAssetsCount = 0;
    const computeStats = (node: any) => {
      if (node.depth > maxDepth) maxDepth = node.depth;
      if (node.isDirectMatch) matchingAssetsCount++;
      for (const child of node.children || []) {
        computeStats(child);
      }
    };
    rootNodes.forEach(computeStats);

    const stats = {
      totalAssets: assets.length,
      matchingAssets: hasFilter ? matchingAssetsCount : assets.length,
      rootCount: allRoots.length,
      subAssembliesCount: assets.filter(
        (a) => a.parentAssetId && !assetMap.get(a.parentAssetId)?.parentAssetId,
      ).length,
      componentsCount: assets.filter(
        (a) => a.parentAssetId && assetMap.get(a.parentAssetId)?.parentAssetId,
      ).length,
      maxDepth,
      statusBreakdown: {
        OPERATIONAL: assets.filter((a) => a.status === 'OPERATIONAL').length,
        DOWN: assets.filter((a) => a.status === 'DOWN').length,
        MAINTENANCE: assets.filter((a) => a.status === 'MAINTENANCE').length,
        STANDBY: assets.filter((a) => a.status === 'STANDBY').length,
        DECOMMISSIONED: assets.filter((a) => a.status === 'DECOMMISSIONED').length,
      },
    };

    return {
      trees: rootNodes,
      allRoots,
      stats,
    };
  }

  /**
   * Reassigns an asset's parent in the hierarchy tree with circular dependency check.
   */
  async updateParent(id: string, proposedParentId: string | null) {
    const organizationId = TenancyContext.organizationId || '';
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    const existing = await this.prisma.asset.findFirst({
      where: { id, organizationId, deletedAt: null },
      include: { location: true },
    });

    if (!existing) {
      throw new NotFoundException(`Asset not found.`);
    }

    const cleanParentId =
      proposedParentId === '' || proposedParentId === undefined
        ? null
        : proposedParentId;

    if (cleanParentId) {
      await this.validateParentHierarchy(id, cleanParentId, organizationId);
    }

    let newLocationId = existing.locationId;
    if (cleanParentId && !existing.locationId) {
      const parent = await this.prisma.asset.findUnique({
        where: { id: cleanParentId },
        select: { id: true, locationId: true },
      });
      if (parent?.locationId) {
        newLocationId = parent.locationId;
      }
    }

    const updated = await this.prisma.asset.update({
      where: { id },
      data: {
        parentAssetId: cleanParentId,
        locationId: newLocationId,
        version: { increment: 1 },
      },
      include: ASSET_INCLUDES as any,
    });

    const userId = TenancyContext.userId;
    if (userId) {
      await this.prisma.auditLog
        .create({
          data: {
            organizationId,
            userId,
            action: 'UPDATE',
            model: 'Asset',
            entityId: id,
            oldData: { parentAssetId: existing.parentAssetId },
            newData: { parentAssetId: cleanParentId },
          },
        })
        .catch((err) => console.error('Hierarchy audit log failed:', err));
    }

    return updated;
  }
}
