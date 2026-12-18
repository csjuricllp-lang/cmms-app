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
        deletedAt: null,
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
          where: { deletedAt: null, organization: { deletedAt: null } },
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
      where: { userId: targetUserId, organizationId, deletedAt: null },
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

  async resetPassword(
    adminUserId: string,
    targetUserId: string,
    ipAddress?: string,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });
    if (!user || user.deletedAt) throw new NotFoundException('User not found');

    // Same token flow as "Forgot password". Email can fail (e.g. SMTP blocked
    // on the host), so the link is handed back for the admin to pass on.
    const result = await this.authService.forgotPassword(user.email);
    const emailSent = !!result?.sent;

    // Log the action
    await this.prisma.systemAuditLog.create({
      data: {
        organizationId: 'SYSTEM',
        actionType: 'SUPPORT_PASSWORD_RESET_TRIGGERED',
        actorId: adminUserId,
        targetEntity: 'USER',
        targetId: targetUserId,
        ipAddress: ipAddress || null,
        snapshot: { targetEmail: user.email, emailSent },
      },
    });

    return {
      success: true,
      emailSent,
      resetLink: result?.resetUrl ?? null,
      message: emailSent
        ? `Password reset email sent to ${user.email}. The link works for 1 hour.`
        : `The email could not be sent. Share this link with ${user.email} yourself. It works for 1 hour.`,
    };
  }

  // ==========================================
  // Native Ticketing System
  // ==========================================

  /** In-app notice to the person who opened the ticket; never fails the admin action. */
  private async notifyCreator(
    ticket: { id: string; subject: string; creatorId: string; organizationId: string },
    title: string,
  ) {
    try {
      const membership = await this.prisma.userOrganization.findFirst({
        where: {
          userId: ticket.creatorId,
          organizationId: ticket.organizationId,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!membership) return;
      await this.prisma.notification.create({
        data: {
          type: 'SUPPORT_REPLY',
          title,
          content: ticket.subject,
          userId: membership.id,
          organizationId: ticket.organizationId,
          metaData: { actionUrl: `/support?ticket=${ticket.id}` },
        },
      });
    } catch {
      // The reply itself is saved; a missed notice is not worth an error.
    }
  }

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

    // Answered tickets move to IN_PROGRESS (a reply also reopens a resolved one);
    // the update also bumps updatedAt so the ticket sorts to the top.
    await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: { status: 'IN_PROGRESS' },
    });
    await this.notifyCreator(ticket, 'Support replied to your ticket');

    return message;
  }

  async resolveTicket(adminUserId: string, ticketId: string) {
    const existing = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Ticket not found');

    const ticket = await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: { status: 'RESOLVED' },
    });
    await this.notifyCreator(ticket, 'Your support ticket was resolved');

    await this.prisma.systemAuditLog.create({
      data: {
        organizationId: 'SYSTEM',
        actionType: 'SUPPORT_TICKET_RESOLVED',
        actorId: adminUserId,
        targetEntity: 'SUPPORT_TICKET',
        targetId: ticketId,
      },
    });

    return ticket;
  }
}
