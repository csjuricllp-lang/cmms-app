import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

const dbUrl = process.env.DATABASE_URL || '';
if (!dbUrl || dbUrl.includes('supabase.co') || dbUrl.includes('pooler.supabase.com')) {
  throw new Error('Refusing to run e2e tests against a Supabase or unknown database. Point DATABASE_URL at a local or dedicated test database.');
}

describe('Data Isolation (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let orgA: any;
  let orgB: any;
  let userA: any;
  let userB: any;
  let tokenA: string;
  let tokenB: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    
    prisma = moduleFixture.get<PrismaService>(PrismaService);
    
    // Clean up before test
    await prisma.customer.deleteMany();
    await prisma.team.deleteMany();
    await prisma.meter.deleteMany();
    await prisma.vendor.deleteMany();
    await prisma.purchaseOrder.deleteMany();
    await prisma.userOrganization.deleteMany();
    await prisma.user.deleteMany();
    await prisma.organization.deleteMany();

    // 1. Setup Organizations
    orgA = await prisma.organization.create({ data: { name: 'Org A' } });
    orgB = await prisma.organization.create({ data: { name: 'Org B' } });

    // 2. Setup Users
    userA = await prisma.user.create({
      data: {
        email: 'userA@example.com',
        password: '$2b$10$EpZ6s/W5W2QWwA0qU/O6aO2V8J.MvP2Y.hT0F.U9O.YJ6L1p6GfG6', // 'password'
        organizations: {
          create: { organizationId: orgA.id, role: 'ADMIN' }
        }
      },
      include: { organizations: true }
    });

    userB = await prisma.user.create({
      data: {
        email: 'userB@example.com',
        password: '$2b$10$EpZ6s/W5W2QWwA0qU/O6aO2V8J.MvP2Y.hT0F.U9O.YJ6L1p6GfG6', // 'password'
        name: 'User B',
        organizations: {
          create: { organizationId: orgB.id, role: 'ADMIN' }
        }
      },
      include: { organizations: true }
    });

    // 3. Login to get tokens
    const loginA = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'userA@example.com', password: 'password' });
    tokenA = loginA.body.accessToken;

    const loginB = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'userB@example.com', password: 'password' });
    tokenB = loginB.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Customers Module', () => {
    let customerA: any;
    
    beforeAll(async () => {
      // Create Customer in Org A using API
      const res = await request(app.getHttpServer())
        .post('/customers')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'Customer A' });
      customerA = res.body;
    });

    it('Org A can read its own customer', async () => {
      const res = await request(app.getHttpServer())
        .get(`/customers/${customerA.id}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(200);
    });

    it('Org B CANNOT read Org A customer', async () => {
      const res = await request(app.getHttpServer())
        .get(`/customers/${customerA.id}`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(res.status).toBe(404);
    });

    it('Org B CANNOT update Org A customer', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/customers/${customerA.id}`)
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ name: 'Hacked Name' });
      expect(res.status).toBe(404);
    });

    it('Org B CANNOT delete Org A customer', async () => {
      const res = await request(app.getHttpServer())
        .delete(`/customers/${customerA.id}`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(res.status).toBe(404);
    });
  });

  describe('Teams Module', () => {
    let teamA: any;
    
    beforeAll(async () => {
      const res = await request(app.getHttpServer())
        .post('/teams')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'Team A' });
      teamA = res.body;
    });

    it('Org B CANNOT read Org A team', async () => {
      const res = await request(app.getHttpServer())
        .get(`/teams/${teamA.id}`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(res.status).toBe(404);
    });

    it('Org B CANNOT update Org A team', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/teams/${teamA.id}`)
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ name: 'Hacked Team' });
      expect(res.status).toBe(404);
    });
  });

  describe('Vendors Module', () => {
    let vendorA: any;
    
    beforeAll(async () => {
      const res = await request(app.getHttpServer())
        .post('/vendors')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'Vendor A' });
      vendorA = res.body;
    });

    it('Org B CANNOT read Org A vendor', async () => {
      const res = await request(app.getHttpServer())
        .get(`/vendors/${vendorA.id}`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(res.status).toBe(404);
    });
  });

  describe('Work Orders Module', () => {
    let woA: any;
    beforeAll(async () => {
      const res = await request(app.getHttpServer()).post('/work-orders').set('Authorization', `Bearer ${tokenA}`).send({ title: 'WO A' });
      woA = res.body;
    });
    it('Org B CANNOT read Org A work order', async () => {
      const res = await request(app.getHttpServer()).get(`/work-orders/${woA.id}`).set('Authorization', `Bearer ${tokenB}`);
      expect(res.status).toBe(404);
    });
    it('Org B CANNOT update Org A work order', async () => {
      const res = await request(app.getHttpServer()).patch(`/work-orders/${woA.id}`).set('Authorization', `Bearer ${tokenB}`).send({ title: 'Hacked' });
      expect(res.status).toBe(404);
    });
    it('Org B CANNOT delete Org A work order', async () => {
      const res = await request(app.getHttpServer()).delete(`/work-orders/${woA.id}`).set('Authorization', `Bearer ${tokenB}`);
      expect(res.status).toBe(404);
    });
  });

  describe('Assets Module', () => {
    let assetA: any;
    beforeAll(async () => {
      const res = await request(app.getHttpServer()).post('/assets').set('Authorization', `Bearer ${tokenA}`).send({ name: 'Asset A' });
      assetA = res.body;
    });
    it('Org B CANNOT read Org A asset', async () => {
      const res = await request(app.getHttpServer()).get(`/assets/${assetA.id}`).set('Authorization', `Bearer ${tokenB}`);
      expect(res.status).toBe(404);
    });
    it('Org B CANNOT update Org A asset', async () => {
      const res = await request(app.getHttpServer()).patch(`/assets/${assetA.id}`).set('Authorization', `Bearer ${tokenB}`).send({ name: 'Hacked' });
      expect(res.status).toBe(404);
    });
    it('Org B CANNOT delete Org A asset', async () => {
      const res = await request(app.getHttpServer()).delete(`/assets/${assetA.id}`).set('Authorization', `Bearer ${tokenB}`);
      expect(res.status).toBe(404);
    });
  });

  describe('Parts Module', () => {
    let partA: any;
    beforeAll(async () => {
      const res = await request(app.getHttpServer()).post('/parts').set('Authorization', `Bearer ${tokenA}`).send({ name: 'Part A' });
      partA = res.body;
    });
    it('Org B CANNOT read Org A part', async () => {
      const res = await request(app.getHttpServer()).get(`/parts/${partA.id}`).set('Authorization', `Bearer ${tokenB}`);
      expect(res.status).toBe(404);
    });
    it('Org B CANNOT update Org A part', async () => {
      const res = await request(app.getHttpServer()).patch(`/parts/${partA.id}`).set('Authorization', `Bearer ${tokenB}`).send({ name: 'Hacked' });
      expect(res.status).toBe(404);
    });
    it('Org B CANNOT delete Org A part', async () => {
      const res = await request(app.getHttpServer()).delete(`/parts/${partA.id}`).set('Authorization', `Bearer ${tokenB}`);
      expect(res.status).toBe(404);
    });
  });

  describe('Locations Module', () => {
    let locA: any;
    beforeAll(async () => {
      const res = await request(app.getHttpServer()).post('/locations').set('Authorization', `Bearer ${tokenA}`).send({ name: 'Loc A' });
      locA = res.body;
    });
    it('Org B CANNOT read Org A location', async () => {
      const res = await request(app.getHttpServer()).get(`/locations/${locA.id}`).set('Authorization', `Bearer ${tokenB}`);
      expect(res.status).toBe(404);
    });
    it('Org B CANNOT update Org A location', async () => {
      const res = await request(app.getHttpServer()).patch(`/locations/${locA.id}`).set('Authorization', `Bearer ${tokenB}`).send({ name: 'Hacked' });
      expect(res.status).toBe(404);
    });
    it('Org B CANNOT delete Org A location', async () => {
      const res = await request(app.getHttpServer()).delete(`/locations/${locA.id}`).set('Authorization', `Bearer ${tokenB}`);
      expect(res.status).toBe(404);
    });
  });

  describe('Checklists Module', () => {
    let listA: any;
    beforeAll(async () => {
      const res = await request(app.getHttpServer()).post('/checklists').set('Authorization', `Bearer ${tokenA}`).send({ name: 'List A' });
      listA = res.body;
    });
    it('Org B CANNOT read Org A checklist', async () => {
      const res = await request(app.getHttpServer()).get(`/checklists/${listA.id}`).set('Authorization', `Bearer ${tokenB}`);
      expect(res.status).toBe(404);
    });
    it('Org B CANNOT update Org A checklist', async () => {
      const res = await request(app.getHttpServer()).patch(`/checklists/${listA.id}`).set('Authorization', `Bearer ${tokenB}`).send({ name: 'Hacked' });
      expect(res.status).toBe(404);
    });
    it('Org B CANNOT delete Org A checklist', async () => {
      const res = await request(app.getHttpServer()).delete(`/checklists/${listA.id}`).set('Authorization', `Bearer ${tokenB}`);
      expect(res.status).toBe(404);
    });
  });

  describe('Preventive Maintenance Module', () => {
    let pmA: any;
    beforeAll(async () => {
      const res = await request(app.getHttpServer()).post('/preventive-maintenance').set('Authorization', `Bearer ${tokenA}`).send({ title: 'PM A' });
      pmA = res.body;
    });
    it('Org B CANNOT read Org A PM', async () => {
      const res = await request(app.getHttpServer()).get(`/preventive-maintenance/${pmA.id}`).set('Authorization', `Bearer ${tokenB}`);
      expect(res.status).toBe(404);
    });
    it('Org B CANNOT update Org A PM', async () => {
      const res = await request(app.getHttpServer()).patch(`/preventive-maintenance/${pmA.id}`).set('Authorization', `Bearer ${tokenB}`).send({ title: 'Hacked' });
      expect(res.status).toBe(404);
    });
    it('Org B CANNOT delete Org A PM', async () => {
      const res = await request(app.getHttpServer()).delete(`/preventive-maintenance/${pmA.id}`).set('Authorization', `Bearer ${tokenB}`);
      expect(res.status).toBe(404);
    });
  });

});
