import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany({ take: 2 });
  const userOrgs = await prisma.userOrganization.findMany({ include: { role: true }, take: 2 });
  const locations = await prisma.location.findMany();
  
  console.log('Locations:', locations.length, locations);
  console.log('UserOrgs:', userOrgs.map(uo => ({ id: uo.id, role: uo.role?.name, orgId: uo.organizationId })));
}

main().catch(console.error).finally(() => prisma.$disconnect());
