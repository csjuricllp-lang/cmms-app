import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ShiftsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(organizationId: string) {
    const shifts = await this.prisma.shift.findMany({
      where: { organizationId },
      include: {
        _count: {
          select: { users: true },
        },
        users: {
          select: { id: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return shifts.map((s) => ({
      id: s.id,
      name: s.name,
      startTime: s.startTime,
      endTime: s.endTime,
      color: s.color,
      workDays: s.workDays,
      usersCount: s._count.users,
      userIds: s.users.map((u) => u.id),
    }));
  }

  async findOne(id: string, organizationId: string) {
    const shift = await this.prisma.shift.findFirst({
      where: { id, organizationId },
      include: {
        _count: {
          select: { users: true },
        },
        users: {
          select: { id: true },
        },
      },
    });

    if (!shift) {
      throw new NotFoundException(`Shift with ID ${id} not found`);
    }

    return {
      id: shift.id,
      name: shift.name,
      startTime: shift.startTime,
      endTime: shift.endTime,
      color: shift.color,
      workDays: shift.workDays,
      usersCount: shift._count.users,
      userIds: shift.users.map((u) => u.id),
    };
  }

  async create(
    organizationId: string,
    data: {
      name: string;
      startTime: string;
      endTime: string;
      workDays: number[];
      color?: string;
      userIds?: string[];
    },
  ) {
    const shift = await this.prisma.shift.create({
      data: {
        name: data.name,
        startTime: data.startTime,
        endTime: data.endTime,
        color: data.color || '#3B82F6',
        workDays: data.workDays,
        organizationId,
      },
    });

    if (data.userIds && data.userIds.length > 0) {
      await this.prisma.userOrganization.updateMany({
        where: { id: { in: data.userIds }, organizationId },
        data: { shiftId: shift.id },
      });
    }

    return {
      ...shift,
      usersCount: data.userIds ? data.userIds.length : 0,
    };
  }

  async update(
    id: string,
    organizationId: string,
    data: {
      name?: string;
      startTime?: string;
      endTime?: string;
      workDays?: number[];
      color?: string;
      userIds?: string[];
    },
  ) {
    await this.findOne(id, organizationId);
    const { userIds, ...updateData } = data;
    const updated = await this.prisma.shift.update({
      where: { id },
      data: updateData,
      include: {
        _count: {
          select: { users: true },
        },
      },
    });

    if (userIds !== undefined) {
      await this.prisma.userOrganization.updateMany({
        where: { shiftId: id },
        data: { shiftId: null },
      });
      if (userIds.length > 0) {
        await this.prisma.userOrganization.updateMany({
          where: { id: { in: userIds }, organizationId },
          data: { shiftId: id },
        });
      }
      updated._count.users = userIds.length;
    }

    return {
      id: updated.id,
      name: updated.name,
      startTime: updated.startTime,
      endTime: updated.endTime,
      color: updated.color,
      workDays: updated.workDays,
      usersCount: updated._count.users,
    };
  }

  async delete(id: string, organizationId: string) {
    await this.findOne(id, organizationId);
    // Unset shiftId for assigned users first to avoid constraint/referential issues if any
    await this.prisma.userOrganization.updateMany({
      where: { shiftId: id, organizationId },
      data: { shiftId: null },
    });
    return this.prisma.shift.delete({
      where: { id },
    });
  }
}
