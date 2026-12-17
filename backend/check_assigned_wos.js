const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const user = await prisma.userOrganization.findFirst({
    where: { user: { firstName: { contains: 'wox' } } },
    include: { user: true }
  });
  console.log("User:", user?.id, user?.user?.firstName, user?.user?.lastName);

  if (user) {
    const wos = await prisma.workOrder.findMany({
      where: { assignedToId: user.id },
      select: { id: true, title: true, startDate: true, assignedToId: true }
    });
    console.log("WOs assigned to user:", JSON.stringify(wos, null, 2));
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
