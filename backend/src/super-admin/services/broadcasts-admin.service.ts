import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Prisma } from '@prisma/client';
import { NotificationsGateway } from '../../notifications/notifications.gateway';

@Injectable()
export class BroadcastsAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsGateway: NotificationsGateway,
  ) {}

  async getAllBroadcasts() {
    return this.prisma.systemBroadcast.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async getActiveBroadcasts() {
    const now = new Date();
    return this.prisma.systemBroadcast.findMany({
      where: {
        isActive: true,
        OR: [{ startsAt: null }, { startsAt: { lte: now } }],
        AND: [
          {
            OR: [{ endsAt: null }, { endsAt: { gte: now } }],
          },
        ],
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createBroadcast(data: {
    message: string;
    type: string;
    isActive?: boolean;
    startsAt?: Date;
    endsAt?: Date;
    createdBy?: string;
  }) {
    const broadcast = await this.prisma.systemBroadcast.create({
      data: {
        message: data.message,
        type: data.type,
        isActive: data.isActive ?? true,
        startsAt: data.startsAt,
        endsAt: data.endsAt,
        createdBy: data.createdBy,
      },
    });

    if (broadcast.isActive) {
      this.notificationsGateway.server.emit('system_broadcast', broadcast);
    }

    return broadcast;
  }

  async updateBroadcast(id: string, data: Prisma.SystemBroadcastUpdateInput) {
    const broadcast = await this.prisma.systemBroadcast.findUnique({
      where: { id },
    });
    if (!broadcast) {
      throw new NotFoundException(`Broadcast with ID ${id} not found`);
    }

    return this.prisma.systemBroadcast.update({
      where: { id },
      data,
    });
  }

  async deleteBroadcast(id: string) {
    try {
      await this.prisma.systemBroadcast.delete({ where: { id } });
      return { success: true };
    } catch (e) {
      return { success: true };
    }
  }
}
