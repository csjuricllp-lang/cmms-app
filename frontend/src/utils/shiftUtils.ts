export interface ShiftStatusInfo {
    hasShift: boolean;
    isOnShift: boolean;
    shiftName?: string;
    shiftTime?: string;
    workDaysText?: string;
    reason?: string;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatWorkDays(workDays: number[]): string {
    if (!Array.isArray(workDays) || workDays.length === 0) return 'All Days';
    if (workDays.length === 5 && workDays.slice().sort().every((d, i) => d === i + 1)) return 'Mon - Fri';
    if (workDays.length === 7) return 'Everyday';
    return workDays.map(d => DAY_NAMES[d] || `${d}`).join(', ');
}

/**
 * Calculates whether a technician is on-shift or off-shift at the given date/time.
 * If targetDateTime is omitted, evaluates against current real-time wall clock.
 */
export function getTechnicianShiftStatus(
    userRaw: any,
    targetDateTime?: Date | string | null
): ShiftStatusInfo {
    const shift = userRaw?.shift;
    if (!shift || !shift.startTime || !shift.endTime) {
        return {
            hasShift: false,
            isOnShift: true,
            reason: 'Standard Availability (No Shift Constraint)'
        };
    }

    const checkTime = targetDateTime ? new Date(targetDateTime) : new Date();
    if (isNaN(checkTime.getTime())) {
        return {
            hasShift: true,
            isOnShift: true,
            shiftName: shift.name,
            shiftTime: `${shift.startTime} - ${shift.endTime}`
        };
    }

    const dayOfWeek = checkTime.getDay(); // 0 = Sun, 6 = Sat
    const workDays = Array.isArray(shift.workDays) ? shift.workDays : [];
    const isWorkingDay = workDays.length === 0 || workDays.includes(dayOfWeek);

    const shiftTime = `${shift.startTime} - ${shift.endTime}`;
    const workDaysText = formatWorkDays(workDays);

    if (!isWorkingDay) {
        return {
            hasShift: true,
            isOnShift: false,
            shiftName: shift.name,
            shiftTime,
            workDaysText,
            reason: `Day Off (${DAY_NAMES[dayOfWeek]} is off-duty in ${shift.name})`
        };
    }

    const [startH, startM] = shift.startTime.split(':').map((v: string) => parseInt(v, 10) || 0);
    const [endH, endM] = shift.endTime.split(':').map((v: string) => parseInt(v, 10) || 0);

    const checkMinutes = checkTime.getHours() * 60 + checkTime.getMinutes();
    const startMinutes = startH * 60 + startM;
    const endMinutes = endH * 60 + endM;

    let isOn = false;
    if (endMinutes >= startMinutes) {
        // Normal daytime shift (e.g., 09:00 - 17:00)
        isOn = checkMinutes >= startMinutes && checkMinutes <= endMinutes;
    } else {
        // Overnight / Graveyard shift (e.g., 22:00 - 06:00)
        isOn = checkMinutes >= startMinutes || checkMinutes <= endMinutes;
    }

    return {
        hasShift: true,
        isOnShift: isOn,
        shiftName: shift.name,
        shiftTime,
        workDaysText,
        reason: isOn
            ? `On Duty (${shift.name} • ${shiftTime})`
            : `Off Shift (${shift.name}: ${shiftTime})`
    };
}

