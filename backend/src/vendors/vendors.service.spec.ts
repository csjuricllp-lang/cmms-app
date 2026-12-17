import { BadRequestException, NotFoundException } from '@nestjs/common';
import { VendorsService } from './vendors.service';
import { TenancyContext } from '../common/tenancy.context';

const ORG = 'org-1';
const store = {
  organizationId: ORG,
  userId: 'u1',
  userOrgId: 'uo1',
  role: 'OWNER',
  teamIds: [],
  locationIds: [],
  permissions: [],
} as any;
const inOrg = <T>(fn: () => Promise<T>) => TenancyContext.run(store, fn);

const makePrisma = () => ({
  vendor: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
  workOrder: { findMany: jest.fn(), count: jest.fn() },
  purchaseOrder: { aggregate: jest.fn() },
  location: { count: jest.fn() },
  vendorFile: { create: jest.fn(), deleteMany: jest.fn() },
});

describe('VendorsService', () => {
  let prisma: ReturnType<typeof makePrisma>;
  let service: VendorsService;

  beforeEach(() => {
    prisma = makePrisma();
    service = new VendorsService(prisma as any);
  });

  it('lists providers with their open job card counts', async () => {
    prisma.vendor.findMany.mockResolvedValue([
      { id: 'v1', name: 'A' },
      { id: 'v2', name: 'B' },
    ]);
    prisma.workOrder.findMany.mockResolvedValue([{ vendorId: 'v1' }, { vendorId: 'v1' }, { vendorId: 'v1' }]);

    const list = await inOrg(() => service.findAll());

    expect(list).toEqual([
      { id: 'v1', name: 'A', openWorkOrdersCount: 3 },
      { id: 'v2', name: 'B', openWorkOrdersCount: 0 },
    ]);
    expect(prisma.vendor.findMany.mock.calls[0][0].where).toEqual({ organizationId: ORG, deletedAt: null });
  });

  it('stores blank form fields as null when creating', async () => {
    prisma.vendor.create.mockResolvedValue({ id: 'v1' });
    await inOrg(() => service.create({ name: ' Acme ', email: '', phone: '  ' } as any));
    expect(prisma.vendor.create).toHaveBeenCalledWith({
      data: { name: 'Acme', email: null, phone: null, organizationId: ORG },
    });
  });

  it('refuses to clear the provider name', async () => {
    prisma.vendor.findFirst.mockResolvedValue({ id: 'v1' });
    await expect(inOrg(() => service.update('v1', { name: '' } as any))).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.vendor.update).not.toHaveBeenCalled();
  });

  it('rejects locations from another organization', async () => {
    prisma.vendor.findFirst.mockResolvedValue({ id: 'v1' });
    prisma.location.count.mockResolvedValue(1);
    await expect(inOrg(() => service.setLocations('v1', ['l1', 'l2']))).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.vendor.update).not.toHaveBeenCalled();
  });

  it('only soft-deletes providers in the current organization', async () => {
    prisma.vendor.updateMany.mockResolvedValue({ count: 1 });
    const result = await inOrg(() => service.bulkRemove(['v1', 'v-other']));
    expect(prisma.vendor.updateMany.mock.calls[0][0].where).toEqual({
      id: { in: ['v1', 'v-other'] },
      organizationId: ORG,
      deletedAt: null,
    });
    expect(result).toMatchObject({ deleted: 1, failed: 1 });
  });

  it('reports a missing file instead of pretending it was deleted', async () => {
    prisma.vendorFile.deleteMany.mockResolvedValue({ count: 0 });
    await expect(inOrg(() => service.removeFile('f1'))).rejects.toBeInstanceOf(NotFoundException);
  });
});
