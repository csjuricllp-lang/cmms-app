import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { getExtendedClient, ExtendedPrismaClient } from './prisma-extension';

const ExtendedClient = class {
  constructor() {
    const isProduction = process.env.NODE_ENV === 'production';
    return getExtendedClient(
      new PrismaClient({
        log: isProduction
          ? (['warn', 'error'] as any)
          : (['warn', 'error', 'info'] as any),
      }),
    ) as any;
  }
} as unknown as { new (): ExtendedPrismaClient };

@Injectable()
export class PrismaService extends ExtendedClient implements OnModuleInit {
  async onModuleInit() {
    await (this as any).$connect();
  }
}
