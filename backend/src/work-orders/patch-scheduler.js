const fs = require('fs');
let content = fs.readFileSync('work-order-scheduler.service.ts', 'utf8');

// 1. Fetch shift
content = content.replace(
  /select: \{ id: true, skills: true, user: \{ select: \{ name: true \} \} \},/g,
  "select: { id: true, skills: true, shift: true, user: { select: { name: true } } },"
);

// 2. Add helper to advance day index skipping off-days
content = content.replace(
  /const shiftDuration =\s*endHour >= startHour \? endHour - startHour : 24 - startHour \+ endHour;/g,
  const getTechShift = (techId) => {
        const t = technicians.find(x => x.id === techId);
        let sHour = startHour, eHour = endHour, wDays = [1,2,3,4,5];
        if (t?.shift) {
          sHour = parseInt(t.shift.startTime.split(':')[0]) || 0;
          eHour = parseInt(t.shift.endTime.split(':')[0]) || 0;
          wDays = t.shift.workDays;
        }
        const dur = eHour >= sHour ? eHour - sHour : 24 - sHour + eHour;
        return { sHour, eHour, dur, wDays };
      };
      
      const advanceCursorToWorkingDay = (cursor, techId) => {
        const tShift = getTechShift(techId);
        while (cursor.dayIndex < daysRange.length) {
          const d = daysRange[cursor.dayIndex];
          if (tShift.wDays.includes(d.getDay())) {
            break;
          }
          cursor.dayIndex++;
          cursor.hoursWorkedToday = 0;
        }
      };
);

// 3. Update initialization of cursors to skip off days initially
content = content.replace(
  /techCursors\[t\.id\] = \{\s*dayIndex: 0,\s*hoursWorkedToday: 0,\s*totalLoad: loadMap\[t\.id\] \|\| 0,\s*\};/g,
  	echCursors[t.id] = { dayIndex: 0, hoursWorkedToday: 0, totalLoad: loadMap[t.id] || 0 };
   advanceCursorToWorkingDay(techCursors[t.id], t.id);
);

// 4. Update shift logic inside the work order loop
// Find the whole chunk starting from:
// const woDuration = Math.max(Number(wo.estimatedHours) || 1, 0.01);
// to the end of the loop.

// It's easier to just do simple replaces for the tech-specific duration
content = content.replace(
  /const remainingShiftHours = shiftDuration - cursor\.hoursWorkedToday;/g,
  const tShift = getTechShift(selectedTechId);
        const remainingShiftHours = tShift.dur - cursor.hoursWorkedToday;
);

content = content.replace(
  /remainingShiftHours < shiftDuration/g,
  emainingShiftHours < tShift.dur
);

content = content.replace(
  /if \(cursor\.dayIndex >= daysRange\.length\) \{\s*break;\s*\}/g,
  dvanceCursorToWorkingDay(cursor, selectedTechId);
            if (cursor.dayIndex >= daysRange.length) {
              break;
            }
);

content = content.replace(
  /const absoluteHour = startHour \+ cursor\.hoursWorkedToday;/g,
  const absoluteHour = tShift.sHour + cursor.hoursWorkedToday;
);

content = content.replace(
  /const actualHourOfDay = startHour \+ \(cursor\.hoursWorkedToday % shiftDuration\);/g,
  const actualHourOfDay = tShift.sHour + (cursor.hoursWorkedToday % tShift.dur);
);

content = content.replace(
  /if \(cursor\.hoursWorkedToday >= shiftDuration\)/g,
  if (cursor.hoursWorkedToday >= tShift.dur)
);

fs.writeFileSync('work-order-scheduler.service.ts', content);
