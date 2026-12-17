import { describe, it, expect } from 'vitest';
import { canBeExternal, DESIGNATIONS, designationOptions, findDesignation, groupRoles, seesOnlyOwnRequests } from './roles';

describe('roles', () => {
    it('lists the app roles in reporting order and keeps the older roles separate', () => {
        const names = ['Equipment Leads', 'Requester', 'Technician', 'Management', 'OWNER', 'Dept Leads', 'Maintenance Leads', 'Maintenance Manager'];
        const { appRoles, otherRoles } = groupRoles(names.map(name => ({ name })));
        expect(appRoles.map(r => r.name)).toEqual([
            'Management', 'Maintenance Manager', 'Maintenance Leads', 'Technician', 'Dept Leads', 'Equipment Leads',
        ]);
        expect(otherRoles.map(r => r.name)).toEqual(['Requester', 'OWNER']);
    });

    it('allows External only on technician roles', () => {
        expect(canBeExternal('Technician')).toBe(true);
        expect(canBeExternal('Maintenance Manager')).toBe(false);
        expect(canBeExternal(undefined)).toBe(false);
    });

    it('limits Equipment Leads, but not Dept Leads, to their own requests', () => {
        expect(seesOnlyOwnRequests('Equipment Leads')).toBe(true);
        expect(seesOnlyOwnRequests('Dept Leads')).toBe(false);
    });

    it('lists the eleven designations from the role table, each mapped to its role and flags', () => {
        expect(DESIGNATIONS.map(d => [d.label, d.role, d.isAdmin, d.isExternal])).toEqual([
            ['Senior / Group Management', 'Management', false, false],
            ['Plant Manager', 'Management', false, false],
            ['Maintenance Manager / In-Charge', 'Maintenance Manager', true, false],
            ['Maintenance Planner', 'Maintenance Manager', false, false],
            ['Maintenance Engineer / Shift In-Charge', 'Maintenance Leads', false, false],
            ['Maintenance Technician', 'Technician', false, false],
            ['External Contractor', 'Technician', false, true],
            ['Production Supervisor / Department In-Charge', 'Dept Leads', false, false],
            ['Machine Operator', 'Equipment Leads', false, false],
            ['Stores Coordinator', 'Store Lead', false, false],
            ['IT or Plant Admin (backup)', 'Management', true, false],
        ]);
    });

    it('offers only designations whose role exists, with that role id', () => {
        const options = designationOptions([{ id: 'mm', name: 'MAINTENANCE_MANAGER' }, { id: 't', name: 'Technician' }]);
        expect(options.map(o => [o.label, o.roleId])).toEqual([
            ['Maintenance Manager / In-Charge', 'mm'],
            ['Maintenance Planner', 'mm'],
            ['Maintenance Technician', 't'],
            ['External Contractor', 't'],
        ]);
    });

    it('finds the designation a member holds from job title, then flags', () => {
        expect(findDesignation('Maintenance Manager', 'Maintenance Planner', { isAdmin: true })?.key).toBe('maintenance-planner');
        expect(findDesignation('Management', '', { isAdmin: true })?.key).toBe('it-admin');
        expect(findDesignation('Management', 'Plant Manager')?.key).toBe('plant-manager');
        expect(findDesignation('Technician', null, { isExternal: true })?.key).toBe('external-contractor');
        expect(findDesignation('Requester', 'Anything')).toBeUndefined();
    });
});
