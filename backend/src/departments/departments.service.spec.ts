import { BadRequestException, ConflictException } from '@nestjs/common';
import { DepartmentsService } from './departments.service';
import { deriveDefaultDepartmentCode } from './dto/department.dto';

describe('DepartmentsService', () => {
  let service: DepartmentsService;
  const mockPrisma: any = {
    department: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    organization: {
      findFirst: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new DepartmentsService(mockPrisma);
  });

  it('derives default 2-4 uppercase alphanumeric code from name', () => {
    expect(deriveDefaultDepartmentCode('Production')).toBe('PROD');
    expect(deriveDefaultDepartmentCode('Quality Control')).toBe('QUAL');
    expect(deriveDefaultDepartmentCode('Stores')).toBe('STOR');
    expect(deriveDefaultDepartmentCode('IT')).toBe('IT');
    expect(deriveDefaultDepartmentCode('R & D')).toBe('RD');
  });

  it('creates department with auto-derived default code when code is omitted', async () => {
    mockPrisma.department.findFirst.mockResolvedValue(null);
    mockPrisma.department.create.mockImplementation(({ data }: any) =>
      Promise.resolve({ id: 'dept-1', nextSerial: 1, ...data }),
    );

    const created = await service.create('org-1', { name: 'Production' });
    expect(created.code).toBe('PROD');
  });

  it('allows manual 2-4 char code override to resolve name prefix collisions (QCTL / QASS)', async () => {
    mockPrisma.department.findFirst.mockResolvedValue(null);
    mockPrisma.department.create.mockImplementation(({ data }: any) =>
      Promise.resolve({ id: 'dept-2', nextSerial: 1, ...data }),
    );

    const created = await service.create('org-1', {
      name: 'Quality Control',
      code: 'qctl',
    });
    expect(created.code).toBe('QCTL');
  });

  it('rejects duplicate department code in the same organization', async () => {
    mockPrisma.department.findFirst.mockResolvedValue({
      id: 'dept-1',
      name: 'Quality Control',
      code: 'QUAL',
    });

    await expect(
      service.create('org-1', { name: 'Quality Assurance', code: 'QUAL' }),
    ).rejects.toThrow(ConflictException);
  });

  it('blocks deleting a department with existing requests so serial numbers are never reused', async () => {
    mockPrisma.department.findFirst.mockResolvedValue({
      id: 'dept-1',
      _count: { requests: 2 },
    });

    await expect(service.remove('dept-1', 'org-1')).rejects.toThrow(
      BadRequestException,
    );
    expect(mockPrisma.department.delete).not.toHaveBeenCalled();
  });

  it('derives codes from plant child location names', () => {
    expect(deriveDefaultDepartmentCode('Forming_Dept')).toBe('FORM');
    expect(deriveDefaultDepartmentCode('Moulding_Dept')).toBe('MOUL');
    expect(deriveDefaultDepartmentCode('Assebly_Dept')).toBe('ASSE');
    expect(deriveDefaultDepartmentCode('NPD_Quality_Dept')).toBe('NPDQ');
  });
});

