import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCustomerDto, UpdateCustomerDto } from './dto/customer.dto';
import { Customer } from '@prisma/client';
import { TenancyContext } from '../common/tenancy.context';

/** Blank text from the form means "clear this field", not an empty string. */
const blankToNull = <T extends Record<string, any>>(dto: T): T => {
  const out: Record<string, any> = { ...dto };
  for (const key of Object.keys(out)) {
    if (typeof out[key] === 'string') {
      out[key] = out[key].trim() === '' ? null : out[key].trim();
    }
  }
  return out as T;
};

@Injectable()
export class CustomersService {
  constructor(private prisma: PrismaService) {}

  async create(createCustomerDto: CreateCustomerDto): Promise<Customer> {
    const organizationId = TenancyContext.organizationId || '';
    const data = blankToNull(createCustomerDto);
    if (!data.name) throw new BadRequestException('Customer name is required');
    return this.prisma.customer.create({
      data: {
        ...(data as any),
        organizationId,
      },
    });
  }

  async findAll(): Promise<Customer[]> {
    const organizationId = TenancyContext.organizationId;
    return this.prisma.customer.findMany({
      where: {
        ...(organizationId ? { organizationId } : {}),
        deletedAt: null,
      },
    });
  }

  async findOne(id: string): Promise<Customer> {
    const organizationId = TenancyContext.organizationId;
    const customer = await this.prisma.customer.findFirst({
      where: { id, organizationId },
    });
    if (!customer) {
      throw new NotFoundException(`Customer with ID ${id} not found`);
    }
    return customer;
  }

  async update(
    id: string,
    updateCustomerDto: UpdateCustomerDto,
  ): Promise<Customer> {
    await this.findOne(id);
    const data = blankToNull(updateCustomerDto);
    if (data.name === null) throw new BadRequestException('Customer name is required');
    return this.prisma.customer.update({
      where: { id },
      data: data as any,
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.customer.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return { message: 'Customer archived successfully' };
  }

  async bulkRemove(ids: string[]) {
    const organizationId = TenancyContext.organizationId;
    if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) {
      throw new BadRequestException('ids must be a list of customer IDs');
    }
    const result = await this.prisma.customer.updateMany({
      where: {
        id: { in: ids },
        organizationId,
        deletedAt: null,
      },
      data: {
        deletedAt: new Date(),
      },
    });
    return {
      count: result.count,
      message: `${result.count} customer(s) deleted`,
    };
  }
}
