const { toZonedTime, fromZonedTime } = require('date-fns-tz');
const { parseISO } = require('date-fns');

const timezone = 'America/New_York';
const startDateStr = '2026-09-29T00:00:00Z'; // Midnight UTC

const d1 = parseISO(startDateStr);
const localizedBase = toZonedTime(d1, timezone);

console.log('Original local hour:', d1.getHours());
console.log('toZonedTime local hour:', localizedBase.getHours());

localizedBase.setHours(3, 50, 0, 0);
console.log('After setHours(3, 50) local hour:', localizedBase.getHours());

const finalUTC = fromZonedTime(localizedBase, timezone);
console.log('finalUTC ISO:', finalUTC.toISOString());
