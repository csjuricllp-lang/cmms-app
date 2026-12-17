import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthService } from '../../auth/auth.service';
import { ImpersonationService } from './impersonation.service';

@Injectable()
export class SupportAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
    private readonly impersonationService: ImpersonationService,
  ) {}

  async searchUsers(query: string) {
    if (!query || query.length < 2) return [];

    return this.prisma.user.findMany({
      where: {
        OR: [
          { email: { contains: query, mode: 'insensitive' } },
          { name: { contains: query, mode: 'insensitive' } },
        ],
      },
      select: {
        id: true,
        email: true,
        name: true,
        isActive: true,
        lockedUntil: true,
        organizations: {
          select: {
            organization: { select: { id: true, name: true, status: true } },
            role: { select: { name: true } },
          },
        },
      },
      take: 20,
    });
  }

  async impersonateUser(
    adminUserId: string,
    targetUserId: string,
    organizationId: string,
    reason: string,
    ipAddress: string,
  ) {
    // Verify the target user is actually a member of the requested org
    const membership = await this.prisma.userOrganization.findFirst({
      where: { userId: targetUserId, organizationId },
      include: { user: true, organization: true },
    });

    if (!membership) {
      throw new NotFoundException(
        'User is not a member of the specified organization',
      );
    }

    // Delegate to the single hardened, session-tracked impersonation path
    return this.impersonationService.startImpersonation(
      adminUserId,
      organizationId,
      reason,
      ipAddress,
      false, // support-initiated, not a standing tester session
      targetUserId,
    );
  }

  async resetPassword(adminUserId: string, targetUserId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });
    if (!user) throw new NotFoundException('Target user not found');

    // Utilize existing AuthService logic (this sends the email under the hood)
    await this.authService.forgotPassword(user.email);

    // Log the action
    await this.prisma.systemAuditLog.create({
      data: {
        organizationId: 'SYSTEM',
        actionType: 'SUPPORT_PASSWORD_RESET_TRIGGERED',
        actorId: adminUserId,
        targetEntity: 'USER',
        targetId: targetUserId,
        ipAddress: '127.0.0.1',
        snapshot: { targetEmail: user.email },
      },
    });

    return {
      success: true,
      message: `Password reset instructions sent to ${user.email}`,
    };
  }

  // ==========================================
  // Native Ticketing System
  // ==========================================

  async getTickets(status?: string) {
    const whereClause = status && status !== 'ALL' ? { status } : {};
    return this.prisma.supportTicket.findMany({
      where: whereClause,
      include: {
        creator: { select: { id: true, name: true, email: true } },
        organization: { select: { id: true, name: true } },
        _count: { select: { messages: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    });
  }

  async getTicketDetails(ticketId: string) {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: {
        creator: { select: { id: true, name: true, email: true } },
        organization: { select: { id: true, name: true } },
        messages: {
          include: {
            sender: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!ticket) throw new NotFoundException('Ticket not found');
    return ticket;
  }

  async replyToTicket(adminUserId: string, ticketId: string, content: string) {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
    });
    if (!ticket) throw new NotFoundException('Ticket not found');

    const message = await this.prisma.ticketMessage.create({
      data: {
        content,
        isFromSupport: true,
        senderId: adminUserId,
        ticketId,
      },
      include: {
        sender: { select: { id: true, name: true } },
      },
    });

    // Mark ticket as IN_PROGRESS if it was OPEN
    if (ticket.status === 'OPEN') {
      await this.prisma.supportTicket.update({
        where: { id: ticketId },
        data: { status: 'IN_PROGRESS' },
      });
    }

    return message;
  }

  async resolveTicket(adminUserId: string, ticketId: string) {
    const ticket = await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: { status: 'RESOLVED' },
    });

    await this.prisma.systemAuditLog.create({
      data: {
        organizationId: 'SYSTEM',
        actionType: 'SUPPORT_TICKET_RESOLVED',
        actorId: adminUserId,
        targetEntity: 'SUPPORT_TICKET',
        targetId: ticketId,
        ipAddress: '127.0.0.1',
      },
    });

    return ticket;
  }
}
