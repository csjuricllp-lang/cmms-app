import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { getExtendedClient, ExtendedPrismaClient } from './prisma-extension';

const ExtendedClient = class {
  constructor() {
    const isProduction = process.env.NODE_ENV === 'production';
    return getExtendedClient(
      new PrismaClient({
        // Staff pay rates never leave the database unless a query asks for
        // them by name (omit: { hourlyRate: false } or select). Every include
        // of a member (assignee, comment author, time log user...) would
        // otherwise carry them to whoever can see that record.
        omit: { userOrganization: { hourlyRate: true, companyRate: true } },
        log: isProduction
          ? (['warn', 'error'] as any)
          : (['warn', 'error', 'info'] as any),
      }) as unknown as PrismaClient,
    ) as any;
  }
} as unknown as { new (): ExtendedPrismaClient };

@Injectable()
export class PrismaService extends ExtendedClient implements OnModuleInit {
  async onModuleInit() {
    await (this as any).$connect();
  }
}
