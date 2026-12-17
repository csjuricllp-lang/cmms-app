import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Prisma } from '@prisma/client';

@Injectable()
export class BillingAdminService {
  constructor(private prisma: PrismaService) {}

  async getInvoices(organizationId: string) {
    return this.prisma.invoice.findMany({
      where: { organizationId },
      orderBy: { issueDate: 'desc' },
      include: { payments: true },
    });
  }

  async getPayments(organizationId: string) {
    return this.prisma.payment.findMany({
      where: { organizationId },
      orderBy: { date: 'desc' },
      include: { Invoice: true },
    });
  }

  async issueCredit(invoiceId: string, amount: number) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');

    const newCredits = invoice.creditsApplied.plus(amount);

    if (newCredits.gt(invoice.amount)) {
      throw new BadRequestException(
        'Total credits cannot exceed the invoice amount',
      );
    }

    return this.prisma.invoice.update({
      where: { id: invoiceId },
      data: {
        creditsApplied: newCredits,
        status: newCredits.gte(invoice.amount) ? 'PAID' : invoice.status,
      },
    });
  }

  async recordPaymentFailure(invoiceId: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: { Organization: true },
    });

    if (!invoice) throw new NotFoundException('Invoice not found');

    // Allow a short grace period per policy (e.g., 3 days)
    const gracePeriodEnd = new Date();
    gracePeriodEnd.setDate(gracePeriodEnd.getDate() + 3);

    await this.prisma.organizationSubscription.update({
      where: { organizationId: invoice.organizationId },
      data: { gracePeriodEndsAt: gracePeriodEnd },
    });

    return this.prisma.payment.create({
      data: {
        invoiceId,
        organizationId: invoice.organizationId,
        amount: invoice.amount,
        status: 'FAILED',
        date: new Date(),
      },
    });
  }

  async recordPaymentSuccess(invoiceId: string, providerPaymentId: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: { Organization: true },
    });

    if (!invoice) throw new NotFoundException('Invoice not found');

    // Mark invoice as paid
    await this.prisma.invoice.update({
      where: { id: invoiceId },
      data: { status: 'PAID' },
    });

    // Extend subscription by 1 month (or default billing cycle)
    const currentSubEnd = invoice.Organization.subscriptionEndsAt || new Date();
    const newSubEnd = new Date(currentSubEnd);
    if (newSubEnd < new Date()) {
      newSubEnd.setTime(Date.now());
    }
    newSubEnd.setMonth(newSubEnd.getMonth() + 1);

    await this.prisma.organization.update({
      where: { id: invoice.organizationId },
      data: { subscriptionEndsAt: newSubEnd },
    });

    await this.prisma.organizationSubscription.update({
      where: { organizationId: invoice.organizationId },
      data: {
        status: 'ACTIVE',
        gracePeriodEndsAt: null,
      },
    });

    return this.prisma.payment.create({
      data: {
        invoiceId,
        organizationId: invoice.organizationId,
        amount: invoice.amount,
        status: 'SUCCESS',
        date: new Date(),
      },
    });
  }
}
