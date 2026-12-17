const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const userOrg = await prisma.userOrganization.findUnique({
    where: { id: '9af658e5-2c06-415b-ac87-faa2e170bb82' },
    include: { user: true }
  });
  console.log("UserOrg:", JSON.stringify(userOrg, null, 2));
}

main().catch(console.error).finally(() => prisma.$disconnect());
