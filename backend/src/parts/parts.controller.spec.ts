import { Test, TestingModule } from '@nestjs/testing';
import { PartsController } from './parts.controller';
import { PartsService } from './parts.service';
import { FilesService } from '../files/files.service';
import { PrismaService } from '../prisma/prisma.service';
import { getQueueToken } from '@nestjs/bullmq';

describe('PartsController', () => {
  let controller: PartsController;
  let mockPartsService: any;

  beforeEach(async () => {
    mockPartsService = {
      create: jest.fn().mockResolvedValue({ id: 'part-1' }),
      findAll: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue({ id: 'part-1' }),
      findByBarcode: jest.fn().mockResolvedValue({ id: 'part-1' }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [PartsController],
      providers: [
        { provide: PartsService, useValue: mockPartsService },
        { provide: FilesService, useValue: {} },
        { provide: PrismaService, useValue: {} },
        { provide: getQueueToken('audit'), useValue: { add: jest.fn() } },
      ],
    }).compile();

    controller = module.get<PartsController>(PartsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should delegate create() to partsService', async () => {
    const dto = { name: 'Bearing 6204', quantity: 5 } as any;
    const res = await controller.create(dto);
    expect(res).toEqual({ id: 'part-1' });
    expect(mockPartsService.create).toHaveBeenCalledWith(dto);
  });

  it('should delegate findByBarcode() to partsService', async () => {
    const res = await controller.findByBarcode('BC-123');
    expect(res).toEqual({ id: 'part-1' });
    expect(mockPartsService.findByBarcode).toHaveBeenCalledWith('BC-123');
  });
});
