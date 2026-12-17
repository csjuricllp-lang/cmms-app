import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EditUserModal } from './EditUserModal';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('lucide-react', () => {
    const icon = (props: any) => <span {...props} />;
    return {
        X: icon,
        Loader2: icon,
        DollarSign: icon,
        Shield: icon,
        Building: icon,
        MapPin: icon,
        Tag: icon,
        Wrench: icon,
        AlertCircle: icon,
    };
});

vi.mock('../lib/api', () => ({
    api: {
        get: vi.fn((url: string) => {
            if (url === '/locations') {
                return Promise.resolve({
                    data: [
                        { id: 'loc-1', name: 'Factory B (factory 2)' },
                        { id: 'loc-2', name: 'Factory (Factory 1)' },
                        { id: 'loc-3', name: 'Building (Building 1)' },
                    ]
                });
            }
            return Promise.resolve({ data: [] });
        }),
        patch: vi.fn(() => Promise.resolve({ data: {} })),
        post: vi.fn(() => Promise.resolve({ data: {} })),
    },
}));

vi.mock('../hooks/useRoles', () => ({
    useRoles: () => ({
        roles: [
            { id: 'role-owner', name: 'OWNER' },
            { id: 'role-mgr', name: 'Maintenance Manager' },
            { id: 'role-cdm', name: 'Customer Department Manager' },
            { id: 'role-tech', name: 'Technician' },
        ],
        isLoadingRoles: false,
    }),
}));

describe('EditUserModal', () => {
    let queryClient: QueryClient;

    beforeEach(() => {
        queryClient = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
        vi.clearAllMocks();
    });

    it('pre-populates existing user details and matches the designation dropdown', async () => {
        const testUser = {
            id: 'user-1',
            name: 'Mark',
            email: 'mark@example.com',
            phone: '+1 555-1234',
            jobTitle: 'Department Head',
            roleName: 'Customer Department Manager',
            roleId: 'role-cdm',
            hourlyRate: 45.5,
            companyRate: 75.0,
            assignedLocationIds: ['loc-1'],
            categories: ['HVAC', 'Electrical'],
            skills: ['OSHA 30'],
        };

        render(
            <QueryClientProvider client={queryClient}>
                <EditUserModal user={testUser} onClose={vi.fn()} />
            </QueryClientProvider>
        );

        // Name input should contain 'Mark'
        const nameInput = screen.getByDisplayValue('Mark');
        expect(nameInput).toBeDefined();

        // Phone input should contain '+1 555-1234'
        const phoneInput = screen.getByDisplayValue('+1 555-1234');
        expect(phoneInput).toBeDefined();

        // Job Title should contain 'Department Head'
        const jobTitleInput = screen.getByDisplayValue('Department Head');
        expect(jobTitleInput).toBeDefined();

        // Hourly rate and Company rate
        expect(screen.getByDisplayValue('45.5')).toBeDefined();
        expect(screen.getByDisplayValue('75')).toBeDefined();

        // An older role outside the role table is selected under "Other roles"
        const select = screen.getByLabelText('Designation') as HTMLSelectElement;
        await waitFor(() => {
            expect(select.value).toBe('r:role-cdm');
        });

        // Categories and Skills should be rendered as chips
        expect(screen.getByText('HVAC')).toBeDefined();
        expect(screen.getByText('Electrical')).toBeDefined();
        expect(screen.getByText('OSHA 30')).toBeDefined();
    });

    it('syncs the designation dropdown when roleId is matched by roleName', async () => {
        const testUser = {
            id: 'user-2',
            name: 'Luke',
            email: 'luke@example.com',
            role: 'Customer Department Manager', // passed as role string without roleId
        };

        render(
            <QueryClientProvider client={queryClient}>
                <EditUserModal user={testUser} onClose={vi.fn()} />
            </QueryClientProvider>
        );

        const select = screen.getByLabelText('Designation') as HTMLSelectElement;
        await waitFor(() => {
            expect(select.value).toBe('r:role-cdm');
        });
    });

    it('picking a designation sets its role and job title', async () => {
        const testUser = { id: 'user-3', name: 'Sam', email: 'sam@example.com', roleId: 'role-tech', jobTitle: '' };

        render(
            <QueryClientProvider client={queryClient}>
                <EditUserModal user={testUser} onClose={vi.fn()} />
            </QueryClientProvider>
        );

        const select = screen.getByLabelText('Designation') as HTMLSelectElement;
        expect(select.value).toBe('d:maintenance-technician');

        fireEvent.change(select, { target: { value: 'd:maintenance-planner' } });

        expect(select.value).toBe('d:maintenance-planner');
        expect((screen.getByPlaceholderText('e.g. Lead Maintenance Technician') as HTMLInputElement).value).toBe('Maintenance Planner');
        expect(screen.getByText(/Role: Maintenance Manager\./)).toBeDefined();
    });
});
