import { describe, it, expect } from 'vitest';
import { getScheduleRequiredSkill, getTechnicianSkills, isScheduleActiveOnDay, doesTechnicianMatch } from './MergePMModal';

describe('MergePMModal Qualification & Capacity Helpers', () => {
    it('accurately identifies required trade from PM schedule category or name', () => {
        expect(getScheduleRequiredSkill({ name: 'Weekly electrical panel test' } as any)).toBe('Electrical');
        expect(getScheduleRequiredSkill({ name: 'Hydraulic oil leakage overhaul' } as any)).toBe('Hydraulics');
        expect(getScheduleRequiredSkill({ name: 'Boiler walk-around inspection' } as any)).toBe('Inspection');
        expect(getScheduleRequiredSkill({ name: 'Lathe spindle & bearing check' } as any)).toBe('Mechanical');
    });

    it('extracts technician trade skills from skills, department, and role', () => {
        const tech = {
            name: 'Mathew',
            skills: ['Mechanical', 'Hydraulics'],
            roleName: 'Technician',
            department: 'Maintenance'
        };
        const skills = getTechnicianSkills(tech);
        expect(skills).toContain('Mechanical');
        expect(skills).toContain('Hydraulics');
        expect(skills).toContain('Technician');
    });

    it('correctly calculates recurring PM recurrence for target visit dates', () => {
        const dailySchedule = {
            name: 'Daily compressor check',
            frequencyType: 'DAYS',
            frequencyValue: 1,
            nextDueDate: '2026-11-04T08:00:00.000Z'
        };
        const targetDate = new Date(2026, 10, 26); // Nov 26, 2026
        expect(isScheduleActiveOnDay(dailySchedule as any, targetDate)).toBe(true);

        const weeklyScheduleThursday = {
            name: 'Weekly Thursday check',
            frequencyType: 'WEEKS',
            frequencyValue: 1,
            nextDueDate: '2026-11-12T11:00:00.000Z' // A Thursday
        };
        expect(isScheduleActiveOnDay(weeklyScheduleThursday as any, targetDate)).toBe(true); // Nov 26, 2026 is Thursday

        const weeklyScheduleMonday = {
            name: 'Weekly Monday check',
            frequencyType: 'WEEKS',
            frequencyValue: 1,
            nextDueDate: '2026-11-09T08:00:00.000Z' // A Monday
        };
        expect(isScheduleActiveOnDay(weeklyScheduleMonday as any, targetDate)).toBe(false);
    });

    it('matches technician by userOrgId, userId, or name', () => {
        const user = { userOrgId: 'org-123', id: 'user-456', name: 'Alias' };
        expect(doesTechnicianMatch('org-123', undefined, user)).toBe(true);
        expect(doesTechnicianMatch('user-456', undefined, user)).toBe(true);
        expect(doesTechnicianMatch(undefined, { user: { name: 'Alias' } }, user)).toBe(true);
        expect(doesTechnicianMatch('other-id', undefined, user)).toBe(false);
    });
});


