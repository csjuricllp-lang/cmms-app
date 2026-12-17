const { toZonedTime, fromZonedTime } = require('date-fns-tz');
const { parseISO } = require('date-fns');

const timezone = 'Asia/Kolkata';
const startDateStr = '2026-09-29T00:00:00Z'; // This is 5:30 AM in IST!

const d1 = parseISO(startDateStr);
console.log('original Date local hours:', d1.getHours());
console.log('original Date ISO:', d1.toISOString());

const localizedBase = toZonedTime(d1, timezone);
console.log('localizedBase local hours:', localizedBase.getHours());
console.log('localizedBase ISO:', localizedBase.toISOString());
