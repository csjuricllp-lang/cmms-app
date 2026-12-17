const { toZonedTime, fromZonedTime } = require('date-fns-tz');
const { parseISO } = require('date-fns');

function applyTime(dateObj, timeStr) {
  const d = new Date(dateObj);
  if (timeStr && typeof timeStr === 'string') {
    const match = timeStr.match(/(\d+):(\d+)\s*(AM|PM)?/i);
    if (match) {
      let hours = parseInt(match[1], 10);
      const mins = parseInt(match[2], 10);
      const ampm = match[3] ? match[3].toUpperCase() : null;
      if (ampm === 'PM' && hours < 12) hours += 12;
      if (ampm === 'AM' && hours === 12) hours = 0;
      d.setHours(hours, mins, 0, 0);
    }
  }
  return d;
}

const timezone = 'Asia/Kolkata';
const startDateStr = '2026-09-29T00:00:00Z'; // Midnight UTC
const dueDateTimeStr = '03:50 AM';

const localizedBase = toZonedTime(parseISO(startDateStr), timezone);
console.log('localizedBase:', localizedBase.toISOString());

const localizedWithTime = applyTime(localizedBase, dueDateTimeStr);
console.log('localizedWithTime:', localizedWithTime.toISOString());

const finalUTC = fromZonedTime(localizedWithTime, timezone);
console.log('finalUTC:', finalUTC.toISOString());
