import {
  Controller,
  Get,
  Post,
  UseGuards,
  Req,
  InternalServerErrorException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/permissions/permission.enum';
import { PrismaService } from '../prisma/prisma.service';
import { RazorpayService } from './razorpay/razorpay.service';

/** Online card payment needs live keys and a plan set on the server. */
const paymentsConfigured = () =>
  Boolean(
    process.env.RAZORPAY_KEY_ID &&
      process.env.RAZORPAY_KEY_SECRET &&
      process.env.RAZORPAY_ENTERPRISE_PLAN_ID,
  );

// Company admins see their plan here. It used to need a "settings" module
// that no plan switches on, and had no permission rule, so every request
// was refused and the page showed placeholder text.
@Controller('billing')
@UseGuards(JwtAuthGuard)
@RequirePermissions(Permission.MANAGE_SETTINGS)
export class TenantBillingController {
  constructor(
    private prisma: PrismaService,
    private razorpayService: RazorpayService,
  ) {}

  @Get('status')
  async getStatus(@Req() req: any) {
    const orgId = req.user.organizationId;
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: {
        plan: true,
        status: true,
        subscriptionEndsAt: true,
      },
    });

    if (!org) throw new NotFoundException('Organization not found');

    const payments = await this.prisma.payment.findMany({
      where: { organizationId: orgId },
      orderBy: { date: 'desc' },
      take: 10,
    });

    return {
      plan: org.plan,
      status: org.status,
      subscriptionEndsAt: org.subscriptionEndsAt,
      recentPayments: payments,
      paymentsEnabled: paymentsConfigured(),
    };
  }

  @Post('checkout')
  async createCheckout(@Req() req: any) {
    const orgId = req.user.organizationId;

    if (!paymentsConfigured()) {
      throw new BadRequestException('Online payment is not set up yet.');
    }
    const RAZORPAY_ENTERPRISE_PLAN_ID = process.env.RAZORPAY_ENTERPRISE_PLAN_ID!;

    // 1. Get organization info to create customer if needed
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      include: {
        members: {
          include: { user: true },
          take: 1, // get first admin
        },
      },
    });

    if (!org) throw new NotFoundException('Organization not found');

    const adminUser = org.members[0]?.user;

    try {
      // 2. Create customer on Razorpay
      const customer = await this.razorpayService.createCustomer(
        org.name,
        adminUser?.email || 'admin@example.com',
      );

      // 3. Create Subscription on Razorpay
      const subscription = await this.razorpayService.createSubscription(
        customer.id,
        RAZORPAY_ENTERPRISE_PLAN_ID,
      );

      // We associate the orgId with the subscription using Razorpay notes,
      // but Razorpay nodes aren't supported in all subscription creation wrappers directly.
      // Assuming RazorpayService handles this or we just return the ID for the frontend.

      return {
        subscriptionId: subscription.id,
        keyId: process.env.RAZORPAY_KEY_ID,
      };
    } catch (error: any) {
      throw new InternalServerErrorException(error.message);
    }
  }
}
