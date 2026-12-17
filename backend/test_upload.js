const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function testUpload() {
  const pm = await prisma.pMSchedule.findFirst({ orderBy: { createdAt: 'desc' }});
  if (!pm) { console.log('No PM found'); return; }
  
  // Create a dummy file
  fs.writeFileSync('dummy.jpg', 'fake image content');
  
  const form = new FormData();
  form.append('file', fs.createReadStream('dummy.jpg'));
  
  // Need auth token. I will just skip auth or bypass it?
  console.log('Testing endpoint for PM ID:', pm.id);
}

testUpload().finally(() => prisma.$disconnect());
