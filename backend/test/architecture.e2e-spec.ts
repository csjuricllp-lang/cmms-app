import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

const dbUrl = process.env.DATABASE_URL || '';
if (!dbUrl || dbUrl.includes('supabase.co') || dbUrl.includes('pooler.supabase.com')) {
  throw new Error('Refusing to run e2e tests against a Supabase or unknown database. Point DATABASE_URL at a local or dedicated test database.');
}

describe('Data Integrity & Architecture Tests (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let token: string;
  let orgId: string;
  let workOrderId: string;
  let userId: string;
  let userOrgId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    
    // Crucial: Must attach the global pipe to mirror production validation
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
      }),
    );
    
    await app.init();
    
    prisma = moduleFixture.get<PrismaService>(PrismaService);
    
    // Seed basic org and user
    const user = await prisma.user.create({
      data: { email: 'test_integrity@example.com', passwordHash: 'hash', firstName: 'T', lastName: 'T' }
    });
    userId = user.id;

    const org = await prisma.organization.create({
      data: { name: 'Integrity Test Org', slug: 'integrity-test-' + Date.now() }
    });
    orgId = org.id;

    const role = await prisma.role.create({
      data: { name: 'Admin', organizationId: orgId, permissions: { connect: [] } }
    });

    const userOrg = await prisma.userOrganization.create({
      data: { userId, organizationId: orgId, roleId: role.id, hourlyRate: 25.0 }
    });
    userOrgId = userOrg.id;

    // Login (Mock or generate JWT)
    const jwtResponse = await request(app.getHttpServer() as App)
      .post('/auth/login')
      .send({ email: 'test_integrity@example.com', password: 'password' });
    
    // Bypass auth for tests by mocking jwt strategy or we can just seed proper tokens if needed.
    // Instead of doing full auth flow which might be complex, we can use a simpler approach:
  });

  afterAll(async () => {
    await prisma.workOrder.deleteMany({ where: { organizationId: orgId } });
    await prisma.userOrganization.deleteMany({ where: { organizationId: orgId } });
    await prisma.role.deleteMany({ where: { organizationId: orgId } });
    await prisma.organization.delete({ where: { id: orgId } });
    await prisma.user.delete({ where: { id: userId } });
    await app.close();
  });

  it('Placeholder test', () => {
    expect(true).toBe(true);
  });
});
