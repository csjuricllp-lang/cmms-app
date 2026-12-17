const fs = require('fs');
let content = fs.readFileSync('preventive-maintenance.service.ts', 'utf8');

content = content.replace(
  /asset: \{\s*include: \{ location: true \},\s*\},\s*\}/g,
  "asset: { include: { location: true } }, assignedTo: { include: { shift: true } } }"
);

content = content.replace(
  /const localizedNextWithTime = this\.applyTime\(\s*localizedNext,\s*freshSchedule\.dueDateTime,\s*\);\s*const nextDueDate = this\.dateService\.toUTC\(\s*localizedNextWithTime,\s*timezone,\s*\);/g,
  "let localizedNextWithTime = this.applyTime(localizedNext, freshSchedule.dueDateTime); if ((freshSchedule as any).assignedTo?.shift?.workDays) { const shift = (freshSchedule as any).assignedTo.shift; while (!shift.workDays.includes(localizedNextWithTime.getDay())) { localizedNextWithTime.setDate(localizedNextWithTime.getDate() + 1); } } const nextDueDate = this.dateService.toUTC(localizedNextWithTime, timezone);"
);

fs.writeFileSync('preventive-maintenance.service.ts', content);
