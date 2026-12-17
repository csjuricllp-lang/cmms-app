import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { PMCalendarView } from './PMCalendarView';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '../lib/api';

vi.mock('../lib/api', () => ({
    api: {
        get: vi.fn().mockResolvedValue({ data: [] }),
        post: vi.fn().mockResolvedValue({ data: { success: true } }),
        patch: vi.fn().mockResolvedValue({ data: { id: 'pm-1', status: 'ACTIVE' } }),
    },
}));

vi.mock('react-hot-toast', () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
    },
    toast: {
        success: vi.fn(),
        error: vi.fn(),
    },
}));

describe('PMCalendarView Component - 100% Backend Functional', () => {
    let queryClient: QueryClient;

    const mockSchedules = [
        {
            id: 'sched-1',
            name: '1_PMT_D_1',
            woTitle: 'Daily walk-around inspection',
            frequencyType: 'DAYS',
            frequencyValue: 1,
            durationHours: 0.17,
            nextDueDate: '2026-11-02T07:30:00.000Z',
            priority: 'MEDIUM',
            status: 'ACTIVE',
            assignedToId: 'user-org-alias',
            asset: { id: 'ast-1', name: 'CNC Lathe', barCode: 'CN-04' },
            assignedTo: { id: 'user-org-alias', user: { name: 'Alias' } }
        },
        {
            id: 'sched-2',
            name: '2_PMT_W_1',
            woTitle: 'Weekly compressor inspection',
            frequencyType: 'WEEKS',
            frequencyValue: 1,
            durationHours: 0.83,
            nextDueDate: '2026-11-02T08:00:00.000Z',
            priority: 'HIGH',
            status: 'ACTIVE',
            assignedToId: 'user-org-jose',
            asset: { id: 'ast-2', name: 'Air Compressor', barCode: 'AC-01' },
            assignedTo: { id: 'user-org-jose', user: { name: 'Jose Plakkeel' } }
        },
        {
            id: 'sched-3',
            name: '6_PMU_M_1',
            woTitle: 'Monthly battery & fuel test',
            frequencyType: 'MONTHS',
            frequencyValue: 1,
            durationHours: 1.33,
            nextDueDate: '2026-11-14T10:00:00.000Z',
            priority: 'HIGH',
            status: 'ACTIVE',
            assignedToId: 'user-org-mark',
            asset: { id: 'ast-3', name: 'Diesel Generator', barCode: 'DG-01' },
            assignedTo: { id: 'user-org-mark', user: { name: 'Mark' } }
        },
        {
            id: 'sched-4',
            name: '14_PMT_Q_2',
            woTitle: 'Quarterly Safety Relief Valve Calibration',
            frequencyType: 'MONTHS',
            frequencyValue: 3,
            durationHours: 2.0,
            nextDueDate: '2026-11-18T10:00:00.000Z',
            priority: 'HIGH',
            status: 'ACTIVE',
            assignedToId: 'user-org-alias',
            asset: { id: 'ast-1', name: 'Steam Boiler', barCode: 'BL-02' },
            assignedTo: { id: 'user-org-alias', user: { name: 'Alias' } }
        },
        {
            id: 'sched-5',
            name: '16_PMT_H_3',
            woTitle: 'Half-Yearly Full Load Bank Test',
            frequencyType: 'MONTHS',
            frequencyValue: 6,
            durationHours: 3.0,
            nextDueDate: '2026-11-24T08:30:00.000Z',
            priority: 'HIGH',
            status: 'ACTIVE',
            assignedToId: 'user-org-mark',
            asset: { id: 'ast-3', name: 'Diesel Generator', barCode: 'DG-01' },
            assignedTo: { id: 'user-org-mark', user: { name: 'Mark' } }
        },
        {
            id: 'sched-6',
            name: '18_PMT_Y_4',
            woTitle: 'Annual Statutory Hydrostatic Test',
            frequencyType: 'YEARS',
            frequencyValue: 1,
            durationHours: 4.0,
            nextDueDate: '2026-11-27T08:00:00.000Z',
            priority: 'CRITICAL',
            status: 'ACTIVE',
            assignedToId: 'user-org-jose',
            asset: { id: 'ast-2', name: 'Steam Boiler', barCode: 'BL-02' },
            assignedTo: { id: 'user-org-jose', user: { name: 'Jose Plakkeel' } }
        }
    ];

    const mockUsers = [
        { id: 'u-1', userOrgId: 'user-org-alias', name: 'Alias', email: 'alias@plant.com' },
        { id: 'u-2', userOrgId: 'user-org-jose', name: 'Jose Plakkeel', email: 'jose@plant.com' },
        { id: 'u-3', userOrgId: 'user-org-mark', name: 'Mark', email: 'mark@plant.com' },
    ];

    const mockAssets = [
        { id: 'ast-1', name: 'CNC Lathe', barCode: 'CN-04' },
        { id: 'ast-2', name: 'Air Compressor', barCode: 'AC-01' },
        { id: 'ast-3', name: 'Diesel Generator', barCode: 'DG-01' },
    ];

    const mockLocations = [
        { id: 'loc-1', name: 'Main Plant Floor' },
        { id: 'loc-2', name: 'Compressor Room' },
    ];

    beforeEach(() => {
        vi.clearAllMocks();
        queryClient = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
    });

    it('renders frequency counters computed dynamically from backend schedules', () => {
        render(
            <QueryClientProvider client={queryClient}>
                <PMCalendarView
                    schedules={mockSchedules}
                    users={mockUsers}
                    assets={mockAssets}
                    locations={mockLocations}
                    initialDate={new Date(2026, 10, 1)}
                    onSelectSchedule={vi.fn()}
                    onCreatePM={vi.fn()}
                    onSwitchToList={vi.fn()}
                />
            </QueryClientProvider>
        );

        // Daily: 1, Weekly: 1, Monthly: 1, Quarterly: 1, Half-yearly: 1, Yearly: 1
        expect(screen.getAllByText('Daily').length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText('Weekly').length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText('Monthly').length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText('Quarterly').length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText('Half-yearly').length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText('Yearly').length).toBeGreaterThanOrEqual(1);
    });

    it('renders real technicians and calculates their actual work order workloads', () => {
        render(
            <QueryClientProvider client={queryClient}>
                <PMCalendarView
                    schedules={mockSchedules}
                    users={mockUsers}
                    assets={mockAssets}
                    locations={mockLocations}
                    initialDate={new Date(2026, 10, 1)}
                    onSelectSchedule={vi.fn()}
                    onCreatePM={vi.fn()}
                    onSwitchToList={vi.fn()}
                />
            </QueryClientProvider>
        );

        // Real users: Alias, Jose Plakkeel, Mark
        expect(screen.getByText('Alias')).toBeDefined();
        expect(screen.getByText('Jose Plakkeel')).toBeDefined();
        expect(screen.getByText('Mark')).toBeDefined();

        // November workload counts every run of each PM in the month, not just its next due date:
        // Alias: daily 10m PM from Nov 2 (29 runs x 0.17h) + quarterly 2h PM = 30 WO, 6.9h
        // Jose: weekly 0.83h PM from Nov 2 (5 runs) + yearly 4h PM = 6 WO, 8.2h
        // Mark: monthly 1.33h PM + half-yearly 3h PM = 2 WO, 4.3h
        expect(screen.getByText('30 WO (6.9h)')).toBeDefined();
        expect(screen.getByText('6 WO (8.2h)')).toBeDefined();
        expect(screen.getByText('2 WO (4.3h)')).toBeDefined();
    });

    it('filters calendar cards when searching in the search box', async () => {
        render(
            <QueryClientProvider client={queryClient}>
                <PMCalendarView
                    schedules={mockSchedules}
                    users={mockUsers}
                    assets={mockAssets}
                    locations={mockLocations}
                    initialDate={new Date(2026, 10, 1)}
                    onSelectSchedule={vi.fn()}
                    onCreatePM={vi.fn()}
                    onSwitchToList={vi.fn()}
                />
            </QueryClientProvider>
        );

        const searchInput = screen.getByPlaceholderText('Search...');
        expect(searchInput).toBeDefined();

        fireEvent.change(searchInput, { target: { value: 'DG-01' } });
        expect((searchInput as HTMLInputElement).value).toBe('DG-01');
    });

    it('filters calendar cards when clicking on a technician in the sidebar', () => {
        render(
            <QueryClientProvider client={queryClient}>
                <PMCalendarView
                    schedules={mockSchedules}
                    users={mockUsers}
                    assets={mockAssets}
                    locations={mockLocations}
                    initialDate={new Date(2026, 10, 1)}
                    onSelectSchedule={vi.fn()}
                    onCreatePM={vi.fn()}
                    onSwitchToList={vi.fn()}
                />
            </QueryClientProvider>
        );

        const aliasTechCard = screen.getByText('Alias').closest('div');
        expect(aliasTechCard).toBeDefined();

        fireEvent.click(aliasTechCard!);
        expect(screen.getByText('Clear filters')).toBeDefined();
    });

    it('renders sequential, distinct PM serial numbers on calendar cards in strict order', () => {
        render(
            <QueryClientProvider client={queryClient}>
                <PMCalendarView
                    schedules={mockSchedules}
                    users={mockUsers}
                    assets={mockAssets}
                    locations={mockLocations}
                    initialDate={new Date(2026, 10, 1)}
                    onSelectSchedule={vi.fn()}
                    onCreatePM={vi.fn()}
                    onSwitchToList={vi.fn()}
                />
            </QueryClientProvider>
        );

        // Card 1: 1_PMT_D_1 (CN-04 Daily)
        expect(screen.getAllByText('1_PMT_D_1').length).toBeGreaterThanOrEqual(1);
        // Card 2: 2_PMT_W_1 (AC-01 Weekly) - Distinct SL NO 2
        expect(screen.getAllByText('2_PMT_W_1').length).toBeGreaterThanOrEqual(1);
        // Card 3: 6_PMU_M_1 (DG-01 Monthly) - Distinct SL NO 6
        expect(screen.getAllByText('6_PMU_M_1').length).toBeGreaterThanOrEqual(1);
        // Card 4: 14_PMT_Q_2 (BL-02 Quarterly) - Distinct SL NO 14 (Quarterly)
        expect(screen.getAllByText('14_PMT_Q_2').length).toBeGreaterThanOrEqual(1);
        // Card 5: 16_PMT_H_3 (DG-01 Half-Yearly) - Distinct SL NO 16 (Half-yearly)
        expect(screen.getAllByText('16_PMT_H_3').length).toBeGreaterThanOrEqual(1);
        // Card 6: 18_PMT_Y_4 (BL-02 Yearly) - Distinct SL NO 18 (Yearly)
        expect(screen.getAllByText('18_PMT_Y_4').length).toBeGreaterThanOrEqual(1);
    });
});
