process.env.DATABASE_URL = "postgresql://postgres:newpassword@localhost:5432/cmmsapp?schema=public";
const { PrismaClient } = require('./backend/node_modules/@prisma/client');
const prisma = new PrismaClient();

async function run() {
  const orgId = "14ef0b63-ea99-4161-bfda-8104673ae6ce";
  const pms = await prisma.pMSchedule.findMany({
    where: { organizationId: orgId, deletedAt: null },
    include: { asset: true },
    orderBy: { createdAt: "desc" }
  });
  console.log("Count:", pms.length);
  pms.forEach((p, idx) => {
    console.log(`idx=${idx} id=${p.id} name="${p.name}" asset=${p.asset?.barCode}`);
  });
  await prisma.$disconnect();
}
run().catch(console.error);
