const fs = require('fs');
const file = 'c:/cmms-juric/cmms-app/backend/src/preventive-maintenance/preventive-maintenance.service.ts';
let content = fs.readFileSync(file, 'utf8');
content = content.replace(
  'const workOrder = await tx.workOrder.create({',
  'console.log(\"DEBUG generateWorkOrder:\", JSON.stringify({ pmId: schedule.id, partsLength: schedule.plannedParts?.length, parts: schedule.plannedParts }));\n    const workOrder = await tx.workOrder.create({'
);
fs.writeFileSync(file, content);
