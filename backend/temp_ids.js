const { PrismaClient } = require('@prisma/client'); 
const prisma = new PrismaClient(); 
async function main() { 
  const org = await prisma.organization.findFirst(); 
  const asset = await prisma.asset.findFirst({where:{organizationId:org.id}}); 
  const meter = await prisma.meter.findFirst({where:{assetId:asset?.id}}); 
  const wo = await prisma.workOrder.findFirst({where:{organizationId:org.id}}); 
  const cl = await prisma.checklistItem.findFirst(); 
  const part = await prisma.part.findFirst({where:{organizationId:org.id}}); 
  console.log(JSON.stringify({orgId: org?.id, assetId: asset?.id, meterId: meter?.id, woId: wo?.id, clId: cl?.id, partId: part?.id})); 
} 
main().catch(console.error).finally(() => prisma.$disconnect());
