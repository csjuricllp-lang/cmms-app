import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PMPlanView } from './PMPlanView';
import type { PMSchedule, Asset, User } from '../types';

describe('PMPlanView Component', () => {
    const mockSchedules: PMSchedule[] = [
        {
            id: 'pm-1',
            name: 'Daily Inspection',
            woTitle: 'Daily walk-around',
            frequencyType: 'DAYS',
            frequencyValue: 1,
            durationHours: 0.25,
            status: 'ACTIVE',
            description: 'WHO: Operator'
        } as unknown as PMSchedule,
        {
            id: 'pm-2',
            name: 'Monthly Overhaul',
            woTitle: 'Compressor check',
            frequencyType: 'MONTHS',
            frequencyValue: 1,
            durationHours: 2.0,
            status: 'ACTIVE',
            description: 'WHO: MAINT'
        } as unknown as PMSchedule,
        {
            id: 'pm-3',
            name: 'Quarterly Vendor Service',
            woTitle: 'HVAC Calibration',
            frequencyType: 'MONTHS',
            frequencyValue: 3,
            durationHours: 4.0,
            status: 'ACTIVE',
            description: 'WHO: EXTERIOR'
        } as unknown as PMSchedule
    ];

    const mockAssets: Asset[] = [
        { id: 'ast-1', name: 'Injection Moulding 01' } as Asset,
        { id: 'ast-2', name: 'CNC Lathe 02' } as Asset
    ];

    const mockUsers: User[] = [
        { id: 'usr-1', name: 'David Technician' } as User
    ];

    it('renders the Plan - workload & capacity header, parameters, and explanatory text', () => {
        render(
            <PMPlanView
                schedules={mockSchedules}
                assets={mockAssets}
                users={mockUsers}
                onNavigateToMaster={vi.fn()}
                onNavigateToCalendar={vi.fn()}
            />
        );

        expect(screen.getByText('Plan — workload & capacity')).toBeDefined();
        expect(screen.getByText('3 Active Protocols')).toBeDefined();
        expect(screen.getByText(/What "daily activities" means:/)).toBeDefined();
    });

    it('renders Live Plan from active PMs with User Department, Maintenance, and External rows', () => {
        render(
            <PMPlanView
                schedules={mockSchedules}
                assets={mockAssets}
                users={mockUsers}
                onNavigateToMaster={vi.fn()}
                onNavigateToCalendar={vi.fn()}
            />
        );

        expect(screen.getByText('Live plan from your 3 active PMs')).toBeDefined();
        expect(screen.getByText('User Department')).toBeDefined();
        expect(screen.getByText('Maintenance')).toBeDefined();
        expect(screen.getByText('External')).toBeDefined();
        expect(screen.getByText('Plant-wide PM Workload')).toBeDefined();
        expect(screen.getByText(/Maintenance team load =/)).toBeDefined();
    });

    it('renders Checklist sizing distribution and annual machine estimations', () => {
        render(
            <PMPlanView
                schedules={mockSchedules}
                assets={mockAssets}
                users={mockUsers}
                onNavigateToMaster={vi.fn()}
                onNavigateToCalendar={vi.fn()}
            />
        );

        expect(screen.getByText(/Checklist sizing \(DONT SMASH\)/)).toBeDefined();
        expect(screen.getByText('Annual estimations for one machine')).toBeDefined();
        expect(screen.getAllByText('Daily').length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText('Weekly').length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText('Monthly').length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText('Quarterly').length).toBeGreaterThanOrEqual(1);
    });

    it('allows updating working days per month and dynamically recalculates total days', () => {
        render(
            <PMPlanView
                schedules={mockSchedules}
                assets={mockAssets}
                users={mockUsers}
                onNavigateToMaster={vi.fn()}
                onNavigateToCalendar={vi.fn()}
            />
        );

        // Find working days per month input
        const daysInput = screen.getAllByDisplayValue('24')[0];
        fireEvent.change(daysInput, { target: { value: '20' } });

        // Total working days per year = 20 * 12 = 240
        expect(screen.getByText(/240 Working Days \/ Year/)).toBeDefined();
    });

    it('allows updating plant fleet machine count in Section 1', () => {
        render(
            <PMPlanView
                schedules={mockSchedules}
                assets={mockAssets}
                users={mockUsers}
                onNavigateToMaster={vi.fn()}
                onNavigateToCalendar={vi.fn()}
            />
        );

        // Initial custom machine count equals assets.length = 2
        const machineInput = screen.getByTitle('Total number of operating machines in your plant');
        expect(machineInput).toBeDefined();

        fireEvent.change(machineInput, { target: { value: '15' } });
        expect(screen.getByText(/scaled to your 15 machines/)).toBeDefined();
    });

    it('navigates to Master Register and Calendar view when quick links are clicked', () => {
        const onNavigateMaster = vi.fn();
        const onNavigateCalendar = vi.fn();

        render(
            <PMPlanView
                schedules={mockSchedules}
                assets={mockAssets}
                users={mockUsers}
                onNavigateToMaster={onNavigateMaster}
                onNavigateToCalendar={onNavigateCalendar}
            />
        );

        fireEvent.click(screen.getByText('Master Register'));
        expect(onNavigateMaster).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByText('Dispatch Calendar'));
        expect(onNavigateCalendar).toHaveBeenCalledTimes(1);
    });
});
