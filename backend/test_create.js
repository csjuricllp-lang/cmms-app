const axios = require('axios');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function run() {
  const admin = await prisma.user.findFirst({ where: { role: 'SUPER_ADMIN' } });
  const part = await prisma.part.findFirst();
  const asset = await prisma.asset.findFirst();
  
  const payload = {
    name: 'Auto Gen Test',
    createNow: true,
    frequencyType: 'MONTHS',
    frequencyValue: 1,
    assetId: asset.id,
    plannedParts: [
      { partId: part.id, quantity: 2 }
    ],
    assets: [
      { assetId: asset.id }
    ]
  };

  try {
    const res = await axios.post('http://localhost:3001/preventive-maintenance', payload, {
      headers: {
        'x-user-id': admin.id,
        'x-organization-id': asset.organizationId
      }
    });
    console.log('Success!', res.data.id);
  } catch (err) {
    console.error('Error:', err.response?.data || err.message);
  }
}
run().finally(() => prisma.$disconnect());
