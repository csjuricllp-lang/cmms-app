const fs = require('fs');

// Patch WorkOrderDetailModal.tsx
let wof = 'c:/cmms-juric/cmms-app/frontend/src/components/WorkOrderDetailModal.tsx';
let woc = fs.readFileSync(wof, 'utf8');

// Combine plannedParts and partsUsed
woc = woc.replace(
  'const allParts = order.partsUsed || [];',
  'const allParts = [...(order.plannedParts || []), ...(order.partsUsed || [])];'
);
if (!woc.includes('const allParts =')) {
  // If it directly uses order.partsUsed
  woc = woc.replace(/order\.partsUsed/g, '(order.partsUsed || []).concat(order.plannedParts || [])');
}
fs.writeFileSync(wof, woc);

console.log('Patched WorkOrderDetailModal.tsx');
