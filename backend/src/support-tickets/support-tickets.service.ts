import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * The customer side of the support inbox. People see and answer only the
 * tickets they opened, in the company they are signed in to. The platform
 * team answers from the Control Center (super-admin/support).
 */
@Injectable()
export class SupportTicketsService {
  constructor(private prisma: PrismaService) {}

  private assertRealUser(user: any) {
    if (user?.isImpersonation) {
      throw new ForbiddenException(
        'Support tickets cannot be opened or answered while viewing as a company.',
      );
    }
  }

  async list(user: any) {
    return this.prisma.supportTicket.findMany({
      where: { organizationId: user.organizationId, creatorId: user.id },
      include: {
        _count: { select: { messages: true } },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { isFromSupport: true, createdAt: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
  }

  async get(user: any, id: string) {
    const ticket = await this.prisma.supportTicket.findFirst({
      where: { id, organizationId: user.organizationId, creatorId: user.id },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          include: { sender: { select: { id: true, name: true } } },
        },
      },
    });
    if (!ticket) throw new NotFoundException('Ticket not found');
    return ticket;
  }

  async create(
    user: any,
    dto: { subject: string; message: string; priority?: string },
  ) {
    this.assertRealUser(user);
    return this.prisma.supportTicket.create({
      data: {
        subject: dto.subject.trim(),
        priority: dto.priority || 'MEDIUM',
        organizationId: user.organizationId,
        creatorId: user.id,
        messages: {
          create: { content: dto.message.trim(), senderId: user.id },
        },
      },
    });
  }

  async reply(user: any, id: string, content: string) {
    this.assertRealUser(user);
    const ticket = await this.get(user, id);
    await this.prisma.$transaction([
      this.prisma.ticketMessage.create({
        data: { content: content.trim(), senderId: user.id, ticketId: id },
      }),
      // A reply on a resolved ticket reopens it; updatedAt moves it to the top of the inbox.
      this.prisma.supportTicket.update({
        where: { id },
        data: { status: ticket.status === 'RESOLVED' ? 'OPEN' : ticket.status },
      }),
    ]);
    return this.get(user, id);
  }
}
