import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLocationDto } from './dto/create-location.dto';
import { UpdateLocationDto } from './dto/update-location.dto';
import { CreateHierarchyDto } from './dto/create-hierarchy.dto';
import { TenancyContext } from '../common/tenancy.context';
import * as xlsx from 'xlsx';
import {
  childTypeError,
  computeTypeFixes,
  isValidChildType,
  levelName,
  nameKey,
  nextTypeBelow,
  parseLocationType,
  pathOf,
  planImport,
  subtreeIds,
  treeOrder,
  typeLabel,
  TreeNode,
} from './location-rules';

/** Work order statuses that still need work (everything not finished or cancelled). */
const OPEN_WO_STATUSES = ['OPEN', 'IN_PROGRESS', 'ON_HOLD', 'PENDING_APPROVAL'] as const;
/** Finished work orders sent with a location's detail; open ones are always sent. */
const RECENT_FINISHED_WO_LIMIT = 50;

// Prisma's _count does not go through the soft-delete extension, so every
// relation has to exclude deleted rows explicitly or deleted child locations,
// assets, teams etc. are counted (e.g. "5 units" for a building with 3 live
// departments).
const LIVE_RELATION_COUNTS = {
  children: { where: { deletedAt: null } },
  assets: { where: { deletedAt: null } },
  workers: { where: { deletedAt: null } },
  teams: { where: { deletedAt: null } },
  vendors: { where: { deletedAt: null } },
  customers: { where: { deletedAt: null } },
} as const;

@Injectable()
export class LocationsService {
  constructor(private prisma: PrismaService) {}

  private async logAudit(
    action: string,
    entityId: string,
    previousData: any,
    newData: any,
  ) {
    const userId = TenancyContext.userId;
    const organizationId = TenancyContext.organizationId;
    if (!userId || !organizationId) return;

    await this.prisma.auditLog.create({
      data: {
        organizationId,
        userId,
        action,
        model: 'Location',
        entityId,
        oldData: previousData
          ? JSON.parse(JSON.stringify(previousData))
          : undefined,
        newData: newData ? JSON.parse(JSON.stringify(newData)) : undefined,
      },
    });
  }

  /** Every live location of the organization, as a light tree. */
  private loadTree(organizationId: string, client: any = this.prisma): Promise<TreeNode[]> {
    return client.location.findMany({
      where: { organizationId, deletedAt: null },
      select: { id: true, name: true, parentId: true, type: true },
    });
  }

  /** Rejects a name already used by another location under the same parent. */
  private async assertUniqueName(
    organizationId: string,
    parentId: string | null,
    name: string,
    excludeIds: string[] = [],
  ) {
    const siblings = await this.prisma.location.findMany({
      where: { organizationId, deletedAt: null, parentId: parentId || null },
      select: { id: true, name: true },
    });
    const clash = siblings.find((s) => !excludeIds.includes(s.id) && nameKey(s.name) === nameKey(name));
    if (clash) {
      let where = 'at the top level';
      if (parentId) {
        const parent = await this.prisma.location.findFirst({ where: { id: parentId }, select: { name: true } });
        where = `under "${parent?.name ?? 'this parent'}"`;
      }
      throw new ConflictException(`A location named "${clash.name}" already exists ${where}.`);
    }
  }

  /** Locations being moved under one parent must not share a name with each other. */
  private assertDistinctNames(names: string[]) {
    const seen = new Map<string, string>();
    for (const n of names) {
      const key = nameKey(n);
      if (seen.has(key)) {
        throw new ConflictException(`Two locations named "${n}" cannot be placed under the same parent.`);
      }
      seen.set(key, n);
    }
  }

  /**
   * Gives every location that is not below its parent's type the first type
   * allowed there. Runs after moves, so a moved branch keeps a valid order.
   */
  private async applyTypeFixes(organizationId: string, client: any = this.prisma) {
    const fixes = computeTypeFixes(await this.loadTree(organizationId, client));
    const byType = new Map<string, string[]>();
    for (const f of fixes) byType.set(f.type, [...(byType.get(f.type) || []), f.id]);
    for (const [type, ids] of byType) {
      await client.location.updateMany({
        where: { id: { in: ids }, organizationId },
        data: { type, version: { increment: 1 } },
      });
    }
    return fixes.length;
  }

  /** The location row itself, after the tenant and access checks. */
  private async findAccessible(id: string) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }
    const where: any = { id, organizationId, deletedAt: null };
    this.applyRBAC(where);
    const location = await this.prisma.location.findFirst({ where });
    if (!location) {
      throw new NotFoundException(`Location with ID ${id} not found or access denied`);
    }
    return location;
  }

  private applyRBAC(where: any) {
    if (!TenancyContext.hasPermission('ALL')) {
      const locationIds = TenancyContext.locationIds || [];
      if (locationIds.length > 0) {
        if (typeof where.id === 'string') {
          if (!locationIds.includes(where.id)) {
            // Target ID is not among authorized locations - deny access
            where.id = '__DENIED_UNAUTHORIZED_LOCATION__';
          }
        } else if (where.id && typeof where.id === 'object' && Array.isArray(where.id.in)) {
          const allowed = where.id.in.filter((id: string) => locationIds.includes(id));
          where.id = { in: allowed.length > 0 ? allowed : ['__DENIED_UNAUTHORIZED_LOCATION__'] };
        } else {
          where.id = { in: locationIds };
        }
      }
    }
  }

  /**
   * Prevents circular hierarchy references and verifies parent ownership.
   */
  private async validateParentHierarchy(
    locationId: string | null,
    parentId: string | null | undefined,
    organizationId: string,
  ): Promise<{ id: string; name: string; type: string; parentId: string | null } | null> {
    if (!parentId || parentId.trim() === '') return null;

    // Self-parenting check
    if (locationId && parentId === locationId) {
      throw new BadRequestException('A location cannot be its own parent.');
    }

    // Verify parent exists and belongs to the same tenant with RBAC validation
    const parentWhere: any = { id: parentId, organizationId, deletedAt: null };
    this.applyRBAC(parentWhere);
    const parent = await this.prisma.location.findFirst({
      where: parentWhere,
      select: { id: true, name: true, type: true, parentId: true },
    });
    if (!parent) {
      throw new BadRequestException(
        'Invalid parent location for this organization.',
      );
    }

    // Circular dependency detection: traverse upwards to ensure locationId is not an ancestor of parentId
    if (locationId) {
      let currentParentId: string | null = parent.parentId;
      const visited = new Set<string>([parentId]);

      while (currentParentId && visited.size < 25) {
        if (currentParentId === locationId) {
          throw new BadRequestException(
            'Circular dependency detected: a location cannot be a child of its own descendant.',
          );
        }
        if (visited.has(currentParentId)) break;
        visited.add(currentParentId);

        const nextParent = await this.prisma.location.findFirst({
          where: { id: currentParentId, organizationId, deletedAt: null },
          select: { parentId: true },
        });
        currentParentId = nextParent?.parentId || null;
      }
    }
    return parent;
  }

  /**
   * Verifies cross-table relations belong strictly to this tenant.
   */
  private async validateCrossTableRelations(
    organizationId: string,
    teamIds?: string[],
    vendorIds?: string[],
    customerId?: string | null,
  ) {
    if (teamIds && teamIds.length > 0) {
      const count = await this.prisma.team.count({
        where: { id: { in: teamIds }, organizationId, deletedAt: null },
      });
      if (count !== teamIds.length) {
        throw new BadRequestException(
          'One or more teams do not belong to this organization.',
        );
      }
    }

    if (vendorIds && vendorIds.length > 0) {
      const count = await this.prisma.vendor.count({
        where: { id: { in: vendorIds }, organizationId, deletedAt: null },
      });
      if (count !== vendorIds.length) {
        throw new BadRequestException(
          'One or more vendors do not belong to this organization.',
        );
      }
    }

    if (customerId && customerId.trim() !== '') {
      const customer = await this.prisma.customer.findFirst({
        where: { id: customerId, organizationId, deletedAt: null },
        select: { id: true },
      });
      if (!customer) {
        throw new BadRequestException(
          'Invalid customer for this organization.',
        );
      }
    }
  }

  private validateCoordinates(lat?: number | null, lng?: number | null) {
    if (lat !== undefined && lat !== null) {
      if (isNaN(lat) || !isFinite(lat) || lat < -90 || lat > 90) {
        throw new BadRequestException(
          'Latitude must be a valid number between -90 and 90.',
        );
      }
    }
    if (lng !== undefined && lng !== null) {
      if (isNaN(lng) || !isFinite(lng) || lng < -180 || lng > 180) {
        throw new BadRequestException(
          'Longitude must be a valid number between -180 and 180.',
        );
      }
    }
  }

  async create(createLocationDto: CreateLocationDto) {
    const { workerIds, teamIds, vendorIds, customerId, parentId, childLocationIds, ...rest } =
      createLocationDto;
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    // Boundary & Mathematical validation
    this.validateCoordinates(createLocationDto.latitude, createLocationDto.longitude);

    // Relational integrity & IDOR checks
    const parent = await this.validateParentHierarchy(null, parentId, organizationId);
    await this.validateCrossTableRelations(organizationId, teamIds, vendorIds, customerId);

    // A child sits below its parent's type; without a type it takes the first one allowed.
    const type = rest.type ? parseLocationType(rest.type) : nextTypeBelow(parent?.type);
    if (!type) throw new BadRequestException(`Location type "${rest.type}" is not valid.`);
    if (parent && !isValidChildType(parent.type, type)) {
      throw new BadRequestException(childTypeError(String(rest.name || '').trim(), type, parent.name, parent.type));
    }

    // Map User IDs to UserOrganization IDs securely scoped by organization
    let userOrgIds: string[] = [];
    if (workerIds && workerIds.length > 0) {
      const userOrgs = await this.prisma.userOrganization.findMany({
        where: {
          organizationId,
          userId: { in: workerIds },
        },
        select: { id: true },
      });
      userOrgIds = userOrgs.map((uo) => uo.id);
    }

    const trimmedName = String(rest.name || '').trim();
    if (!trimmedName) {
      throw new BadRequestException('Location name cannot be empty or whitespace.');
    }
    await this.assertUniqueName(organizationId, parent?.id ?? null, trimmedName);

    const childMoves = (childLocationIds || []).filter((cid) => cid);
    if (childMoves.length > 0) {
      const moving = await this.prisma.location.findMany({
        where: { id: { in: childMoves }, organizationId, deletedAt: null },
        select: { name: true },
      });
      this.assertDistinctNames(moving.map((m) => m.name));
    }

    const created = await this.prisma.location.create({
      data: {
        ...rest,
        type,
        name: trimmedName.slice(0, 255),
        description: rest.description ? String(rest.description).slice(0, 2000) : null,
        address: rest.address ? String(rest.address).slice(0, 500) : null,
        organizationId,
        parentId: parentId || undefined,
        workers:
          userOrgIds.length > 0
            ? { connect: userOrgIds.map((id) => ({ id })) }
            : undefined,
        teams:
          teamIds && teamIds.length > 0
            ? { connect: teamIds.map((id) => ({ id })) }
            : undefined,
        vendors:
          vendorIds && vendorIds.length > 0
            ? { connect: vendorIds.map((id) => ({ id })) }
            : undefined,
        customers: customerId ? { connect: { id: customerId } } : undefined,
      } as any,
      include: { parent: true },
    });

    if (childLocationIds && childLocationIds.length > 0) {
      const validChildIds = childLocationIds.filter((cid) => cid && cid !== created.id);
      if (parentId) {
        const ancestors = await this.getAncestorIds(parentId, organizationId);
        ancestors.add(parentId);
        if (validChildIds.some((cid) => ancestors.has(cid))) {
          // Roll back the location we just created so nothing is half-saved.
          await this.prisma.location.update({ where: { id: created.id }, data: { deletedAt: new Date() } });
          throw new BadRequestException(
            'A parent (or higher) location cannot also be added as a child location.',
          );
        }
      }
      if (validChildIds.length > 0) {
        await this.prisma.location.updateMany({
          where: {
            id: { in: validChildIds },
            organizationId,
            deletedAt: null,
          },
          data: { parentId: created.id },
        });
        await this.applyTypeFixes(organizationId);
      }
    }

    await this.logAudit('CREATE', created.id, null, created);
    return created;
  }

  async createHierarchy(createHierarchyDto: CreateHierarchyDto) {
    const { rootParentId, tiers, address, latitude, longitude, timezone, workerIds, teamIds, vendorIds, customerId } =
      createHierarchyDto;
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    if (!tiers || tiers.length === 0) {
      throw new BadRequestException('At least one location tier must be provided.');
    }

    // Validate root parent if provided
    const rootParent =
      rootParentId && rootParentId.trim() !== ''
        ? await this.validateParentHierarchy(null, rootParentId, organizationId)
        : null;

    // Each level sits below the one before it; a level without a type takes the first one allowed.
    const tierTypes: string[] = [];
    let previous: { name: string; type: string } | null = rootParent;
    for (let i = 0; i < tiers.length; i++) {
      const tierName = String(tiers[i].name || '').trim();
      const given = tiers[i].type ? parseLocationType(tiers[i].type) : undefined;
      if (tiers[i].type && !given) {
        throw new BadRequestException(`Level ${i + 1}: location type "${tiers[i].type}" is not valid.`);
      }
      const tierType = given || nextTypeBelow(previous?.type);
      if (previous && !isValidChildType(previous.type, tierType)) {
        throw new BadRequestException(`Level ${i + 1}: ${childTypeError(tierName, tierType, previous.name, previous.type)}`);
      }
      tierTypes.push(tierType);
      previous = { name: tierName, type: tierType };
    }
    if (tiers[0]?.name) {
      await this.assertUniqueName(organizationId, rootParent?.id ?? null, String(tiers[0].name).trim());
    }

    // Aggregate all relation IDs across root and all individual tiers for IDOR validation
    const allTeamIds = Array.from(new Set([
      ...(teamIds || []),
      ...tiers.flatMap(t => t.teamIds || [])
    ])).filter(Boolean);

    const allVendorIds = Array.from(new Set([
      ...(vendorIds || []),
      ...tiers.flatMap(t => t.vendorIds || [])
    ])).filter(Boolean);

    await this.validateCrossTableRelations(
      organizationId,
      allTeamIds.length > 0 ? allTeamIds : undefined,
      allVendorIds.length > 0 ? allVendorIds : undefined,
      undefined
    );

    // Validate all customer IDs across root and individual tiers
    const allCustomerIds = Array.from(new Set([
      ...(customerId ? [customerId] : []),
      ...tiers.map(t => t.customerId).filter(Boolean) as string[]
    ])).filter(Boolean);

    if (allCustomerIds.length > 0) {
      const count = await this.prisma.customer.count({
        where: { id: { in: allCustomerIds }, organizationId, deletedAt: null },
      });
      if (count !== allCustomerIds.length) {
        throw new BadRequestException(
          'One or more customers do not belong to this organization.',
        );
      }
    }

    // Map all User IDs across root and all tiers to UserOrganization IDs securely
    const allWorkerIds = Array.from(new Set([
      ...(workerIds || []),
      ...tiers.flatMap(t => t.workerIds || [])
    ])).filter(Boolean);

    const userOrgMap = new Map<string, string>();
    if (allWorkerIds.length > 0) {
      const userOrgs = await this.prisma.userOrganization.findMany({
        where: {
          organizationId,
          OR: [
            { userId: { in: allWorkerIds } },
            { id: { in: allWorkerIds } },
          ],
        },
        select: { id: true, userId: true },
      });
      for (const uo of userOrgs) {
        userOrgMap.set(uo.userId, uo.id);
        userOrgMap.set(uo.id, uo.id);
      }
    }

    const createdLocations = await this.prisma.$transaction(async (tx) => {
      let currentParentId: string | null =
        rootParentId && rootParentId.trim() !== '' ? rootParentId.trim() : null;
      const results: any[] = [];

      for (let i = 0; i < tiers.length; i++) {
        const tier = tiers[i];
        const trimmedName = String(tier.name || '').trim();
        if (!trimmedName) {
          throw new BadRequestException(`Level ${i + 1} location name cannot be empty.`);
        }

        const safeType = tierTypes[i] as any;

        // Tier-specific assignments (fallback to root shared assignments for level 0 if tier didn't specify)
        const tierWorkerIds = tier.workerIds && tier.workerIds.length > 0 ? tier.workerIds : (i === 0 ? workerIds : []);
        const tierUserOrgIds = (tierWorkerIds || [])
          .map((uid) => userOrgMap.get(uid))
          .filter(Boolean) as string[];

        const tierTeamIds = (tier.teamIds && tier.teamIds.length > 0 ? tier.teamIds : (i === 0 ? teamIds : []))
          ?.filter((id) => id && String(id).trim() !== '');
        const tierVendorIds = (tier.vendorIds && tier.vendorIds.length > 0 ? tier.vendorIds : (i === 0 ? vendorIds : []))
          ?.filter((id) => id && String(id).trim() !== '');
        const rawCustId = tier.customerId || (i === 0 ? customerId : undefined);
        const tierCustomerId = rawCustId && String(rawCustId).trim() !== '' ? String(rawCustId).trim() : undefined;

        // Validate tier coordinates (fallback to root coordinates for level 0)
        const tierLat = tier.latitude !== undefined && tier.latitude !== null
          ? tier.latitude
          : (i === 0 && latitude !== undefined && latitude !== null ? latitude : null);
        const tierLng = tier.longitude !== undefined && tier.longitude !== null
          ? tier.longitude
          : (i === 0 && longitude !== undefined && longitude !== null ? longitude : null);

        this.validateCoordinates(tierLat, tierLng);

        // Tier-specific address fallback: if tier has address, use it; otherwise for root tier (i === 0), use root address
        const tierAddress = tier.address && tier.address.trim() !== ''
          ? String(tier.address).trim().slice(0, 500)
          : (i === 0 && address && address.trim() !== '' ? String(address).trim().slice(0, 500) : null);

        const tierTimezone = tier.timezone || (i === 0 ? timezone : undefined) || timezone || 'Asia/Kolkata';

        const created = await tx.location.create({
          data: {
            name: trimmedName.slice(0, 255),
            type: safeType,
            description: tier.description ? String(tier.description).slice(0, 2000) : null,
            address: tierAddress,
            latitude: tierLat !== null && tierLat !== undefined ? Number(tierLat) : null,
            longitude: tierLng !== null && tierLng !== undefined ? Number(tierLng) : null,
            timezone: tierTimezone,
            status: tier.status || 'OPERATIONAL',
            priority: tier.priority || 'MEDIUM',
            imageUrl: tier.imageUrl ? String(tier.imageUrl).slice(0, 500) : null,
            parentId: currentParentId,
            organizationId,
            workers:
              tierUserOrgIds.length > 0
                ? { connect: tierUserOrgIds.map((id) => ({ id })) }
                : undefined,
            teams:
              tierTeamIds && tierTeamIds.length > 0
                ? { connect: tierTeamIds.map((id) => ({ id })) }
                : undefined,
            vendors:
              tierVendorIds && tierVendorIds.length > 0
                ? { connect: tierVendorIds.map((id) => ({ id })) }
                : undefined,
            customers: tierCustomerId ? { connect: { id: tierCustomerId } } : undefined,
          } as any,
          include: { parent: true },
        });

        results.push(created);
        currentParentId = created.id;
      }

      return results;
    });

    for (const loc of createdLocations) {
      await this.logAudit('CREATE', loc.id, null, loc);
    }

    return createdLocations;
  }

  private async enrichLocationsWithHierarchy(items: any[], organizationId: string) {
    if (!items || items.length === 0) return items;

    const allOrgLocations = await this.prisma.location.findMany({
      where: { organizationId, deletedAt: null },
      select: { id: true, name: true, parentId: true },
    });

    const nodeMap = new Map<string, { id: string; name: string; parentId: string | null; children: string[] }>();
    for (const loc of allOrgLocations) {
      nodeMap.set(loc.id, { id: loc.id, name: loc.name, parentId: loc.parentId, children: [] });
    }
    for (const loc of allOrgLocations) {
      if (loc.parentId && nodeMap.has(loc.parentId)) {
        nodeMap.get(loc.parentId)!.children.push(loc.id);
      }
    }

    const getAncestors = (id: string) => {
      const ancestors: { id: string; name: string }[] = [];
      let cur = nodeMap.get(id);
      const visited = new Set<string>();
      while (cur && cur.parentId && nodeMap.has(cur.parentId) && !visited.has(cur.parentId)) {
        visited.add(cur.parentId);
        const p = nodeMap.get(cur.parentId)!;
        ancestors.unshift({ id: p.id, name: p.name });
        cur = p;
      }
      return ancestors;
    };

    const countDescendants = (id: string) => {
      let count = 0;
      const queue = [...(nodeMap.get(id)?.children || [])];
      const visited = new Set<string>(queue);
      while (queue.length > 0) {
        const childId = queue.shift()!;
        count++;
        const grandChildren = nodeMap.get(childId)?.children || [];
        for (const gc of grandChildren) {
          if (!visited.has(gc)) {
            visited.add(gc);
            queue.push(gc);
          }
        }
      }
      return count;
    };

    return items.map((loc) => {
      const ancestors = getAncestors(loc.id);
      const level = ancestors.length + 1;
      const hierarchyPath = ancestors.map((a) => a.name).join(' > ');
      const totalChildrenCount = countDescendants(loc.id);
      const directChildrenCount = nodeMap.get(loc.id)?.children.length ?? loc._count?.children ?? 0;

      return {
        ...loc,
        level,
        ancestors,
        hierarchyPath,
        directChildrenCount,
        totalChildrenCount,
      };
    });
  }

  async findAll(params?: {
    search?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
    workerIds?: string[];
    teamIds?: string[];
    statuses?: string[];
    priorities?: string[];
    types?: string[];
    customerId?: string;
    vendorIds?: string[];
    page?: number;
    limit?: number;
  }) {
    const {
      search,
      sortBy,
      sortOrder = 'desc',
      workerIds,
      teamIds,
      statuses,
      priorities,
      types,
      customerId,
      vendorIds,
      page,
      limit,
    } = params || {};
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }
    const safeSortOrder: 'asc' | 'desc' = sortOrder === 'asc' ? 'asc' : 'desc';
    const andConditions: any[] = [{ organizationId }, { deletedAt: null }];

    if (search && search.trim()) {
      // Bound search query length to 100 characters to prevent CPU exhaustion
      const term = search.trim().slice(0, 100);
      andConditions.push({
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { address: { contains: term, mode: 'insensitive' } },
          { description: { contains: term, mode: 'insensitive' } },
        ],
      });
    }

    if (workerIds?.length) {
      // "unassigned" = locations with no live workers assigned.
      const ids = workerIds.filter((w) => w !== 'unassigned');
      const or: any[] = [];
      if (ids.length) or.push({ workers: { some: { userId: { in: ids }, deletedAt: null } } });
      if (ids.length !== workerIds.length) or.push({ workers: { none: { deletedAt: null } } });
      andConditions.push(or.length === 1 ? or[0] : { OR: or });
    }

    if (teamIds?.length) {
      andConditions.push({
        teams: { some: { id: { in: teamIds } } },
      });
    }

    if (statuses?.length) {
      const statusList = Array.isArray(statuses) ? statuses : [statuses];
      andConditions.push({ status: { in: statusList } });
    }

    if (priorities?.length) {
      const priorityList = Array.isArray(priorities) ? priorities : [priorities];
      andConditions.push({ priority: { in: priorityList } });
    }

    if (types?.length) {
      const typeList = Array.isArray(types) ? types : [types];
      andConditions.push({ type: { in: typeList } });
    }

    if (customerId) {
      andConditions.push({ customers: { some: { id: customerId } } });
    }

    if (vendorIds?.length) {
      andConditions.push({ vendors: { some: { id: { in: vendorIds } } } });
    }

    const where: any = { AND: andConditions };
    this.applyRBAC(where);

    let orderBy: any = { name: safeSortOrder };
    if (sortBy === 'Date Created') {
      orderBy = { createdAt: safeSortOrder };
    } else if (sortBy === 'Address') {
      orderBy = { address: safeSortOrder };
    } else if (sortBy === 'No. of Children') {
      // Sorted in memory below on live children; _count would include deleted ones.
      orderBy = { name: 'asc' };
    } else if (sortBy === 'Name') {
      orderBy = { name: safeSortOrder };
    }

    const boundedLimit = Math.min(Math.max(1, Number(limit) || 50), 200);

    if (sortBy === 'No. of Children') {
      return this.findAllSortedByChildren(where, organizationId, safeSortOrder, page ? Number(page) : undefined, page && limit ? boundedLimit : undefined);
    }

    if (page && limit) {
      const skip = Math.max(0, (Number(page) - 1) * boundedLimit);
      const [items, totalItems] = await Promise.all([
        this.prisma.location.findMany({
          where,
          include: {
            parent: { select: { id: true, name: true } },
            _count: { select: LIVE_RELATION_COUNTS },
          },
          orderBy,
          skip,
          take: boundedLimit,
        }),
        this.prisma.location.count({ where }),
      ]);

      return {
        items: await this.enrichLocationsWithHierarchy(items, organizationId),
        meta: {
          totalItems,
          itemsPerPage: boundedLimit,
          totalPages: Math.ceil(totalItems / boundedLimit),
          currentPage: Number(page),
        },
      };
    }

    // DoS Bounding: Enforce ceiling even on non-paginated queries
    const items = await this.prisma.location.findMany({
      where,
      include: {
        parent: { select: { id: true, name: true } },
        _count: { select: LIVE_RELATION_COUNTS },
      },
      orderBy,
      take: 200,
    });

    return {
      items: await this.enrichLocationsWithHierarchy(items, organizationId),
      meta: {
        totalItems: items.length,
        itemsPerPage: items.length,
        totalPages: 1,
        currentPage: 1,
      },
    };
  }

  private async findAllSortedByChildren(
    where: any,
    organizationId: string,
    order: 'asc' | 'desc',
    page?: number,
    limit?: number,
  ) {
    const [matching, live] = await Promise.all([
      this.prisma.location.findMany({ where, select: { id: true, name: true }, take: 2500 }),
      this.prisma.location.findMany({
        where: { organizationId, deletedAt: null, parentId: { not: null } },
        select: { parentId: true },
      }),
    ]);
    const childCount = new Map<string, number>();
    for (const l of live) childCount.set(l.parentId!, (childCount.get(l.parentId!) || 0) + 1);
    matching.sort((a, b) => {
      const diff = (childCount.get(a.id) || 0) - (childCount.get(b.id) || 0);
      return (order === 'asc' ? diff : -diff) || a.name.localeCompare(b.name);
    });
    const totalItems = matching.length;
    const take = limit || Math.min(totalItems, 200);
    const currentPage = page && page > 0 ? page : 1;
    const pageIds = matching.slice((currentPage - 1) * take, currentPage * take).map((m) => m.id);
    const rows = await this.prisma.location.findMany({
      where: { id: { in: pageIds } },
      include: {
        parent: { select: { id: true, name: true } },
        _count: { select: LIVE_RELATION_COUNTS },
      },
    });
    const byId = new Map(rows.map((r) => [r.id, r]));
    const items = pageIds.map((id) => byId.get(id)).filter(Boolean);
    return {
      items: await this.enrichLocationsWithHierarchy(items as any[], organizationId),
      meta: {
        totalItems,
        itemsPerPage: take,
        totalPages: Math.max(1, Math.ceil(totalItems / Math.max(1, take))),
        currentPage,
      },
    };
  }

  /** Ids of every ancestor of a location (parent, grandparent, ...). */
  private async getAncestorIds(locationId: string, organizationId: string): Promise<Set<string>> {
    const ancestors = new Set<string>();
    let current = await this.prisma.location.findFirst({
      where: { id: locationId, organizationId, deletedAt: null },
      select: { parentId: true },
    });
    while (current?.parentId && !ancestors.has(current.parentId) && ancestors.size < 50) {
      ancestors.add(current.parentId);
      current = await this.prisma.location.findFirst({
        where: { id: current.parentId, organizationId, deletedAt: null },
        select: { parentId: true },
      });
    }
    return ancestors;
  }

  /**
   * Child locations being moved under `newParentId` must not be that location
   * or one of its ancestors, otherwise the hierarchy becomes a loop.
   */
  private async validateChildLocations(
    newParentId: string,
    childLocationIds: string[],
    organizationId: string,
    ancestorIds?: Set<string>,
  ) {
    const ancestors = ancestorIds ?? (await this.getAncestorIds(newParentId, organizationId));
    const bad = childLocationIds.filter((cid) => cid === newParentId || ancestors.has(cid));
    if (bad.length > 0) {
      throw new BadRequestException(
        'A parent (or higher) location cannot also be added as a child location.',
      );
    }
  }

  async getBreadcrumbs(id: string) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    const breadcrumbs: { id: string; name: string }[] = [];
    let currentId: string | null = id;
    const visited = new Set<string>();

    // Initial check
    const initialLoc = await this.findAccessible(id).catch(() => null);
    if (!initialLoc) throw new ForbiddenException();

    // Loop with cycle break & depth ceiling to prevent infinite hang
    while (currentId && visited.size < 25) {
      if (visited.has(currentId)) break;
      visited.add(currentId);

      const loc = await this.prisma.location.findFirst({
        where: { id: currentId, organizationId, deletedAt: null },
        select: { id: true, name: true, parentId: true },
      });

      if (!loc) break;

      breadcrumbs.unshift({ id: loc.id, name: loc.name });
      currentId = loc.parentId;
    }

    return breadcrumbs;
  }

  async getRollupMetrics(id: string) {
    const orgId = TenancyContext.organizationId;
    if (!orgId) {
      throw new BadRequestException('Organization context is missing.');
    }

    // RBAC and existence check
    await this.findAccessible(id);

    // Recursive CTE with strict tenant isolation and recursion depth ceiling
    const hierarchyQuery: any[] = await this.prisma.$queryRaw`
      WITH RECURSIVE LocationHierarchy AS (
        SELECT id, 1 as depth FROM "Location" 
        WHERE id = ${id} AND "organizationId" = ${orgId} AND "deletedAt" IS NULL
        UNION ALL
        SELECT l.id, lh.depth + 1 FROM "Location" l
        INNER JOIN LocationHierarchy lh ON l."parentId" = lh.id
        WHERE l."deletedAt" IS NULL 
          AND l."organizationId" = ${orgId}
          AND lh.depth < 20
      )
      SELECT id FROM LocationHierarchy;
    `;

    const locationIds = hierarchyQuery.map((row) => row.id);

    if (locationIds.length === 0) {
      return { totalAssets: 0, totalWorkOrders: 0, openWorkOrders: 0 };
    }

    const [totalAssets, totalWorkOrders, openWorkOrders] = await Promise.all([
      this.prisma.asset.count({
        where: {
          locationId: { in: locationIds },
          organizationId: orgId,
          deletedAt: null,
        },
      }),
      this.prisma.workOrder.count({
        where: {
          locationId: { in: locationIds },
          organizationId: orgId,
          deletedAt: null,
        },
      }),
      this.prisma.workOrder.count({
        where: {
          locationId: { in: locationIds },
          organizationId: orgId,
          status: { in: [...OPEN_WO_STATUSES] },
          deletedAt: null,
        },
      }),
    ]);

    return {
      totalAssets,
      totalWorkOrders,
      openWorkOrders,
      descendantLocationCount: Math.max(0, locationIds.length - 1),
    };
  }

  async findOne(id: string) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    const where: any = { id, organizationId, deletedAt: null };
    this.applyRBAC(where);

    const location = await this.prisma.location.findFirst({
      where,
      include: {
        parent: { select: { id: true, name: true } },
        children: {
          where: { deletedAt: null },
          select: { id: true, name: true, type: true },
        },
        assets: {
          where: { deletedAt: null },
          select: {
            id: true,
            name: true,
            status: true,
            criticality: true,
            imageUrl: true,
          },
        },
        workers: {
          where: { deletedAt: null },
          select: { id: true, user: { select: { id: true, name: true } } },
        },
        teams: {
          where: { deletedAt: null },
          select: { id: true, name: true },
        },
        vendors: {
          where: { deletedAt: null },
          select: { id: true, name: true },
        },
        customers: {
          where: { deletedAt: null },
          select: { id: true, name: true },
        },
        workOrders: {
          where: { deletedAt: null },
          select: {
            id: true,
            title: true,
            status: true,
            priority: true,
            dueDate: true,
            workOrderNo: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        },
        files: { orderBy: { createdAt: 'desc' } },
        parts: {
          where: { deletedAt: null },
          select: {
            id: true,
            name: true,
            partNumber: true,
            quantity: true,
            cost: true,
            status: true,
          },
        },
      },
    });
    if (!location) {
      throw new NotFoundException(
        `Location with ID ${id} not found or access denied`,
      );
    }

    // One read of the organization's tree serves the descendants, child
    // counts, ancestors and family tree below (no query per child).
    const allOrgLocations = await this.loadTree(organizationId);
    const descendantIds = subtreeIds(allOrgLocations, id);

    const woSelect = {
      id: true,
      title: true,
      status: true,
      priority: true,
      dueDate: true,
      workOrderNo: true,
      locationId: true,
      location: { select: { id: true, name: true } },
    } as const;
    const woWhere = { locationId: { in: descendantIds }, organizationId, deletedAt: null };

    // Every open work order, plus the most recent finished ones; totals come separately.
    const [allAssets, openWorkOrders, recentFinished, totalWorkOrders, assetsPerLocation] = await Promise.all([
      this.prisma.asset.findMany({
        where: { locationId: { in: descendantIds }, organizationId, deletedAt: null },
        select: {
          id: true,
          name: true,
          status: true,
          criticality: true,
          imageUrl: true,
          locationId: true,
          location: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.workOrder.findMany({
        where: { ...woWhere, status: { in: [...OPEN_WO_STATUSES] } },
        select: woSelect,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.workOrder.findMany({
        where: { ...woWhere, status: { notIn: [...OPEN_WO_STATUSES] } },
        select: woSelect,
        orderBy: { createdAt: 'desc' },
        take: RECENT_FINISHED_WO_LIMIT,
      }),
      this.prisma.workOrder.count({ where: woWhere }),
      this.prisma.asset.groupBy({
        by: ['locationId'],
        where: { locationId: { in: descendantIds }, organizationId, deletedAt: null },
        _count: { _all: true },
      }),
    ]);
    const allWorkOrders = [...openWorkOrders, ...recentFinished];

    const assetCountByLocation = new Map<string, number>();
    for (const row of assetsPerLocation as any[]) {
      if (row.locationId) assetCountByLocation.set(row.locationId, row._count._all);
    }

    const nodeMap = new Map<string, TreeNode>();
    const childrenMap = new Map<string, TreeNode[]>();
    for (const l of allOrgLocations) {
      nodeMap.set(l.id, l);
      if (l.parentId) {
        const list = childrenMap.get(l.parentId) || [];
        list.push(l);
        childrenMap.set(l.parentId, list);
      }
    }

    // Children with the number of machines in their whole branch and their direct sub-locations
    const childrenWithCounts = (location.children || []).map((child) => ({
      ...child,
      _count: {
        assets: subtreeIds(allOrgLocations, child.id).reduce((sum, cid) => sum + (assetCountByLocation.get(cid) || 0), 0),
        children: (childrenMap.get(child.id) || []).length,
      },
    }));

    // Build ancestors from parent up to root
    const ancestors: { id: string; name: string; type: string }[] = [];
    let cur = location.parentId ? nodeMap.get(location.parentId) : null;
    const visited = new Set<string>([location.id]);
    while (cur && !visited.has(cur.id) && visited.size < 25) {
      visited.add(cur.id);
      ancestors.unshift({ id: cur.id, name: cur.name, type: cur.type });
      cur = cur.parentId ? nodeMap.get(cur.parentId) : null;
    }

    const hierarchyDepth = ancestors.length;
    const rootId = ancestors.length > 0 ? ancestors[0].id : location.id;
    const rootNode = nodeMap.get(rootId) || location;

    // Traverse downwards from the root location to build complete fullFamilyTree
    const fullFamilyTree: Array<{
      id: string;
      name: string;
      type: string;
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
      fullFamilyTree.push({
        id: node.id,
        name: node.name,
        type: node.type,
        depth,
        levelName: levelName(node.type, depth),
        parentId,
        hasChildren: childList.length > 0,
        isCurrent: node.id === location.id,
      });

      for (const child of childList) {
        traverseFamily(child, depth + 1, node.id);
      }
    };

    traverseFamily(rootNode, 0, null);

    const hierarchyPath = [...ancestors.map((a) => a.name), location.name].join(' > ');

    return {
      ...location,
      typeLabel: typeLabel(location.type),
      children: childrenWithCounts,
      allAssets,
      allWorkOrders,
      workOrderCounts: { total: totalWorkOrders, open: openWorkOrders.length },
      ancestors,
      hierarchyDepth,
      hierarchyPath,
      fullFamilyTree,
    };
  }

  async addFile(locationId: string, file: Express.Multer.File) {
    if (!file || !file.filename || !file.originalname) {
      throw new BadRequestException('File is missing or invalid.');
    }
    await this.findAccessible(locationId); // Enforces RBAC & tenant scoping
    const userOrgId = TenancyContext.userOrgId;
    const organizationId = TenancyContext.organizationId;

    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    return this.prisma.locationFile.create({
      data: {
        locationId,
        filename: file.originalname.slice(0, 255),
        url: `/files/serve/${file.filename}`,
        mimeType: file.mimetype || 'application/octet-stream',
        size: Math.max(0, Number(file.size) || 0),
        uploadedById: userOrgId || TenancyContext.userId || 'system',
        organizationId,
      },
    });
  }

  async removeFile(locationId: string, fileId: string) {
    await this.findAccessible(locationId); // Enforces RBAC & tenant scoping
    const organizationId = TenancyContext.organizationId;

    const file = await this.prisma.locationFile.findFirst({
      where: { id: fileId, locationId, organizationId },
    });

    if (!file) {
      throw new NotFoundException('File not found on this location');
    }

    await this.prisma.locationFile.deleteMany({
      where: { id: fileId, locationId, organizationId },
    });
    return { message: 'File removed successfully' };
  }

  async update(id: string, updateLocationDto: UpdateLocationDto) {
    const existing = await this.findAccessible(id); // Enforces RBAC & tenant scoping
    const orgId = TenancyContext.organizationId;
    if (!orgId) {
      throw new BadRequestException('Organization context is missing.');
    }

    if (updateLocationDto.version !== undefined) {
      if (existing.version !== updateLocationDto.version) {
        throw new ConflictException(
          `Location has been modified by someone else. Please refresh and try again. (v${existing.version} vs v${updateLocationDto.version})`,
        );
      }
    }

    // Boundary & Mathematical validation
    this.validateCoordinates(updateLocationDto.latitude, updateLocationDto.longitude);

    // Hierarchy cycle & IDOR check
    const parentChanges = updateLocationDto.parentId !== undefined;
    const parent = parentChanges
      ? await this.validateParentHierarchy(id, updateLocationDto.parentId, orgId)
      : existing.parentId
        ? await this.prisma.location.findFirst({
            where: { id: existing.parentId, organizationId: orgId, deletedAt: null },
            select: { id: true, name: true, type: true, parentId: true },
          })
        : null;

    // A type chosen here must sit below the parent. A location only moved,
    // with its type unchanged, is adjusted after the save (with its branch).
    let newType: string | undefined;
    if (updateLocationDto.type !== undefined && updateLocationDto.type !== existing.type) {
      newType = parseLocationType(updateLocationDto.type);
      if (!newType) throw new BadRequestException(`Location type "${updateLocationDto.type}" is not valid.`);
      if (parent && !isValidChildType(parent.type, newType)) {
        throw new BadRequestException(
          childTypeError(String(updateLocationDto.name ?? existing.name).trim(), newType, parent.name, parent.type),
        );
      }
    }

    const finalName = updateLocationDto.name !== undefined ? String(updateLocationDto.name).trim() : existing.name;
    if (parentChanges || nameKey(finalName) !== nameKey(existing.name)) {
      await this.assertUniqueName(orgId, parent?.id ?? null, finalName, [id]);
    }
    if (updateLocationDto.childLocationIds && updateLocationDto.childLocationIds.length > 0) {
      const finalChildren = await this.prisma.location.findMany({
        where: { id: { in: updateLocationDto.childLocationIds }, organizationId: orgId, deletedAt: null },
        select: { name: true },
      });
      this.assertDistinctNames(finalChildren.map((c) => c.name));
    }
    if (updateLocationDto.childLocationIds && updateLocationDto.childLocationIds.length > 0) {
      const ancestors = await this.getAncestorIds(id, orgId);
      const newParent = updateLocationDto.parentId;
      if (newParent && newParent.trim() !== '') {
        // The location is about to move: check against its new ancestors too.
        ancestors.add(newParent.trim());
        for (const a of await this.getAncestorIds(newParent.trim(), orgId)) ancestors.add(a);
      }
      await this.validateChildLocations(id, updateLocationDto.childLocationIds, orgId, ancestors);
    }

    // Cross-table IDOR check
    await this.validateCrossTableRelations(
      orgId,
      updateLocationDto.teamIds,
      updateLocationDto.vendorIds,
      updateLocationDto.customerId,
    );

    const { workerIds, teamIds, vendorIds, customerId, parentId, childLocationIds, ...rest } =
      updateLocationDto;

    if (rest.name !== undefined) {
      const trimmedName = String(rest.name).trim();
      if (!trimmedName) {
        throw new BadRequestException('Location name cannot be empty or whitespace.');
      }
    }

    let userOrgIds: string[] = [];
    if (workerIds && workerIds.length > 0) {
      const userOrgs = await this.prisma.userOrganization.findMany({
        where: {
          organizationId: orgId,
          userId: { in: workerIds },
        },
        select: { id: true },
      });
      userOrgIds = userOrgs.map((uo) => uo.id);
    }

    const updated = await this.prisma.location.update({
      where: { id, organizationId: orgId },
      data: {
        ...rest,
        type: newType ?? undefined,
        ...(rest.name !== undefined && { name: String(rest.name).trim().slice(0, 255) }),
        ...(rest.description !== undefined && {
          description: rest.description ? String(rest.description).slice(0, 2000) : null,
        }),
        ...(rest.address !== undefined && {
          address: rest.address ? String(rest.address).slice(0, 500) : null,
        }),
        version: { increment: 1 },
        parentId:
          parentId !== undefined
            ? parentId && parentId.trim() !== ''
              ? parentId.trim()
              : null
            : undefined,
        workers:
          workerIds !== undefined
            ? { set: userOrgIds.map((id) => ({ id })) }
            : undefined,
        teams:
          teamIds !== undefined
            ? { set: teamIds.map((id) => ({ id })) }
            : undefined,
        vendors:
          vendorIds !== undefined
            ? { set: vendorIds.map((id) => ({ id })) }
            : undefined,
        customers:
          customerId !== undefined
            ? customerId
              ? { set: [{ id: customerId }] }
              : { set: [] }
            : undefined,
      } as any,
      include: { parent: true },
    });

    if (childLocationIds !== undefined) {
      await this.prisma.location.updateMany({
        where: {
          parentId: id,
          organizationId: orgId,
          deletedAt: null,
          id: { notIn: childLocationIds },
        },
        data: { parentId: null },
      });

      const validChildIds = childLocationIds.filter((cid) => cid && cid !== id);
      if (validChildIds.length > 0) {
        await this.prisma.location.updateMany({
          where: {
            id: { in: validChildIds },
            organizationId: orgId,
            deletedAt: null,
          },
          data: { parentId: id },
        });
      }
    }

    // Moved branches and changed types: keep every location below its parent's type.
    if (parentChanges || newType || childLocationIds !== undefined) {
      await this.applyTypeFixes(orgId);
    }

    await this.logAudit('UPDATE', updated.id, existing, updated);
    const fresh = await this.prisma.location.findFirst({ where: { id }, include: { parent: true } });
    return fresh ?? updated;
  }

  async remove(id: string) {
    const existing = await this.findAccessible(id); // Enforces RBAC & tenant scoping
    const orgId = TenancyContext.organizationId;
    if (!orgId) {
      throw new BadRequestException('Organization context is missing.');
    }

    // Cascading soft deletes with strict tenant isolation and recursion depth ceiling
    const hierarchyQuery: any[] = await this.prisma.$queryRaw`
      WITH RECURSIVE LocationHierarchy AS (
        SELECT id, 1 as depth FROM "Location" 
        WHERE id = ${id} AND "organizationId" = ${orgId} AND "deletedAt" IS NULL
        UNION ALL
        SELECT l.id, lh.depth + 1 FROM "Location" l
        INNER JOIN LocationHierarchy lh ON l."parentId" = lh.id
        WHERE l."deletedAt" IS NULL 
          AND l."organizationId" = ${orgId}
          AND lh.depth < 20
      )
      SELECT id FROM LocationHierarchy;
    `;
    const descendantIds = hierarchyQuery.map((row) => row.id);

    const now = new Date();

    // Cascading soft delete with strict tenant scoping on every entity
    await this.prisma.location.updateMany({
      where: { id: { in: descendantIds }, organizationId: orgId },
      data: { deletedAt: now },
    });

    await this.prisma.asset.updateMany({
      where: {
        locationId: { in: descendantIds },
        organizationId: orgId,
        deletedAt: null,
      },
      data: { deletedAt: now },
    });

    // Open jobs are cancelled; finished jobs keep their COMPLETED / CLOSED
    // status so maintenance history stays accurate.
    await this.prisma.workOrder.updateMany({
      where: {
        locationId: { in: descendantIds },
        organizationId: orgId,
        deletedAt: null,
        status: { notIn: ['COMPLETED', 'CLOSED', 'CANCELLED'] },
      },
      data: { status: 'CANCELLED', deletedAt: now },
    });
    await this.prisma.workOrder.updateMany({
      where: {
        locationId: { in: descendantIds },
        organizationId: orgId,
        deletedAt: null,
      },
      data: { deletedAt: now },
    });

    await this.prisma.pMSchedule.updateMany({
      where: {
        locationId: { in: descendantIds },
        organizationId: orgId,
        deletedAt: null,
      },
      data: { isActive: false, deletedAt: now },
    });

    await this.prisma.maintenanceRequest.updateMany({
      where: {
        locationId: { in: descendantIds },
        organizationId: orgId,
        deletedAt: null,
        status: { notIn: ['RESOLVED', 'CLOSED', 'CANCELLED'] },
      },
      data: { status: 'CANCELLED', deletedAt: now },
    });
    await this.prisma.maintenanceRequest.updateMany({
      where: {
        locationId: { in: descendantIds },
        organizationId: orgId,
        deletedAt: null,
      },
      data: { deletedAt: now },
    });

    await this.prisma.meter.updateMany({
      where: {
        locationId: { in: descendantIds },
        organizationId: orgId,
        deletedAt: null,
      },
      data: { deletedAt: now },
    });

    await this.prisma.permit.updateMany({
      where: {
        locationId: { in: descendantIds },
        organizationId: orgId,
        deletedAt: null,
      },
      data: { status: 'CLOSED', deletedAt: now },
    });

    await this.logAudit('DELETE', id, existing, null);
    return { message: 'Location and its dependents deleted successfully' };
  }

  async bulkRemove(ids: string[]) {
    if (!Array.isArray(ids) || ids.length === 0) {
      return { successful: 0, failed: 0, errors: [] };
    }
    // Filter non-string items and limit batch size to 100 to prevent CPU exhaustion
    const safeIds = ids
      .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      .slice(0, 100);
    const results = { successful: 0, failed: 0, errors: [] as any[] };
    for (const id of safeIds) {
      try {
        await this.remove(id);
        results.successful++;
      } catch (error: any) {
        results.failed++;
        results.errors.push({ id, message: error.message });
      }
    }
    return results;
  }

  /**
   * Imports locations from CSV or Excel. Every row is checked first; if any
   * row has a problem nothing is saved and all problems are listed, so a file
   * is never half imported. Rows with an ID update that location (an edited
   * export), rows without one create a new location.
   */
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
      throw new BadRequestException('Invalid or unreadable CSV/Excel file format.');
    }

    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      throw new BadRequestException('No sheets found in the uploaded workbook.');
    }

    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!sheet) {
      throw new BadRequestException('Workbook sheet is empty or corrupt.');
    }
    const data: Record<string, unknown>[] = xlsx.utils.sheet_to_json(sheet, { raw: false, defval: '' });

    if (!Array.isArray(data) || data.length === 0) {
      throw new BadRequestException('The uploaded CSV file is empty.');
    }

    // Denial of Service guard: Cap import to 500 rows per upload
    if (data.length > 500) {
      throw new BadRequestException('File exceeds maximum limit of 500 rows per import.');
    }

    const existing = await this.loadTree(orgId);
    const plan = planImport(data, existing);

    if (plan.errors.length > 0) {
      return {
        message: `Nothing was imported: ${plan.errors.length} row(s) need fixing first. Row ${plan.errors[0].row}: ${plan.errors[0].reason}`,
        importedCount: 0,
        updatedCount: 0,
        failedCount: plan.errors.length,
        errors: plan.errors.slice(0, 50),
      };
    }
    if (plan.actions.length === 0) {
      throw new BadRequestException('The file has no rows with a location name.');
    }

    const before = new Map(
      (
        await this.prisma.location.findMany({
          where: { id: { in: plan.actions.filter((a) => a.kind === 'update').map((a: any) => a.id) }, organizationId: orgId },
        })
      ).map((l) => [l.id, l]),
    );

    const saved = await this.prisma.$transaction(async (tx) => {
      const rowIds = new Map<number, string>();
      const results: { kind: 'create' | 'update'; record: any }[] = [];
      const parentIdOf = (ref: any) => (ref === null ? null : 'id' in ref ? ref.id : rowIds.get(ref.row) ?? null);

      for (const action of plan.actions) {
        if (action.kind === 'create') {
          const record = await tx.location.create({
            data: { ...action.fields, organizationId: orgId, parentId: parentIdOf(action.parent) } as any,
          });
          rowIds.set(action.row, record.id);
          results.push({ kind: 'create', record });
        } else {
          const record = await tx.location.update({
            where: { id: action.id, organizationId: orgId },
            data: {
              ...action.fields,
              ...(action.parent !== undefined && { parentId: parentIdOf(action.parent) }),
              version: { increment: 1 },
            } as any,
          });
          results.push({ kind: 'update', record });
        }
      }
      // Rows that moved a location can leave its other sub-locations above their new parent's type.
      await this.applyTypeFixes(orgId, tx);
      return results;
    });

    for (const r of saved) {
      await this.logAudit(r.kind === 'create' ? 'CREATE' : 'UPDATE', r.record.id, before.get(r.record.id) ?? null, r.record);
    }

    const created = saved.filter((r) => r.kind === 'create').length;
    const updated = saved.length - created;
    return {
      message: `Imported ${created} new location(s) and updated ${updated}.`,
      importedCount: created,
      updatedCount: updated,
      failedCount: 0,
    };
  }

  /**
   * Neutralizes CSV Formula Injection (CWE-1236).
   * Prepends a single quote if string starts with formula triggers (=, +, -, @, \t, \r).
   */
  private sanitizeCsvCell(value: any): any {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    if (/^[=+\-@\t\r]/.test(trimmed)) {
      return `'${value}`;
    }
    return value;
  }

  async exportCsv() {
    const orgId = TenancyContext.organizationId;
    if (!orgId) {
      throw new BadRequestException('Organization context is missing.');
    }

    const where: any = { organizationId: orgId, deletedAt: null };
    this.applyRBAC(where);

    // Bounded export to prevent memory blowout
    const locations = await this.prisma.location.findMany({
      where,
      take: 2500,
      orderBy: { createdAt: 'desc' },
    });
    const tree = new Map((await this.loadTree(orgId)).map((n) => [n.id, n]));

    // Parents come before their children, so the file can be imported back as it is.
    const data = treeOrder(locations).map((l) => ({
      ID: l.id,
      Name: this.sanitizeCsvCell(l.name),
      Type: l.type,
      'Parent Path': l.parentId && tree.has(l.parentId) ? this.sanitizeCsvCell(pathOf(tree, l.parentId)) : '',
      'Parent ID': l.parentId || '',
      Status: l.status,
      Priority: l.priority || '',
      Timezone: l.timezone || '',
      Address: this.sanitizeCsvCell(l.address || ''),
      Description: this.sanitizeCsvCell(l.description || ''),
      Latitude: l.latitude !== null && l.latitude !== undefined ? l.latitude : '',
      Longitude: l.longitude !== null && l.longitude !== undefined ? l.longitude : '',
      'Created At': l.createdAt,
    }));

    const worksheet = xlsx.utils.json_to_sheet(data);
    const workbook = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(workbook, worksheet, 'Locations');
    return xlsx.write(workbook, { type: 'buffer', bookType: 'csv' });
  }
}
