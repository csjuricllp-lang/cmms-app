const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function run() {
    const org = await prisma.organization.findFirst({ where: { name: 'Juric LLP' } });
    const nonDeleted = await prisma.workOrder.findMany({
        where: { organizationId: org.id, deletedAt: null },
        select: {
            id: true,
            title: true,
            status: true,
            dueDate: true,
            assignedToId: true,
            pmScheduleId: true,
            deletedAt: true
        }
    });

    const deleted = await prisma.workOrder.findMany({
        where: { organizationId: org.id, deletedAt: { not: null } },
        select: { id: true, title: true, deletedAt: true }
    });

    console.log(`=== JURIC LLP WORK ORDERS ===`);
    console.log(`Active (deletedAt === null): ${nonDeleted.length}`);
    console.log(`Deleted/Archived (deletedAt !== null): ${deleted.length}`);
    console.log(`Total: ${nonDeleted.length + deleted.length}`);

    // Status breakdown of nonDeleted
    const statusCounts = {};
    let overdue = 0;
    const now = new Date();
    nonDeleted.forEach(w => {
        statusCounts[w.status] = (statusCounts[w.status] || 0) + 1;
        if (w.dueDate && new Date(w.dueDate) < now && w.status !== 'COMPLETED' && w.status !== 'CLOSED') {
            overdue++;
        }
    });
    console.log('Active Work Order status breakdown:', statusCounts);
    console.log('Active Overdue Work Orders (dueDate < now and not COMPLETED/CLOSED):', overdue);

    // Let's check non-cancelled active work orders
    const nonCancelled = nonDeleted.filter(w => w.status !== 'CANCELLED');
    console.log(`Active non-cancelled Work Orders: ${nonCancelled.length}`);

    await prisma.$disconnect();
}

run().catch(console.error);
