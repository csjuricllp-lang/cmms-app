import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { UserInspector } from './UserInspector';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('framer-motion', () => ({
    motion: {
        div: ({ children, className, onClick, ...props }: any) => (
            <div className={className} onClick={onClick} {...props}>
                {children}
            </div>
        ),
    },
    AnimatePresence: ({ children }: any) => <>{children}</>,
}));

vi.mock('react-router-dom', () => ({
    useNavigate: () => vi.fn(),
}));

vi.mock('../lib/api', () => ({
    api: {
        get: vi.fn((url: string) => {
            if (url.includes('/operational-summary')) {
                return Promise.resolve({
                    data: {
                        counts: {
                            openWorkOrders: 1,
                            activePMSchedules: 0,
                            pendingRequests: 0,
                            teamsCount: 0,
                        },
                        openWorkOrders: [],
                        activePMSchedules: [],
                        teams: [],
                    }
                });
            }
            if (url.startsWith('/users/')) {
                return Promise.resolve({
                    data: {
                        id: 'user-1',
                        name: 'Mark',
                        email: 'mark@example.com',
                        phone: '+1 555-9876',
                        jobTitle: 'Senior Maintenance Lead',
                        roleName: 'Customer Department Manager',
                        hourlyRate: 50.0,
                        companyRate: 85.0,
                        categories: ['HVAC', 'Plumbing'],
                        skills: ['Certified Electrician'],
                        locationRefs: [
                            { id: 'loc-1', name: 'Factory B' },
                        ],
                        isActive: true,
                    }
                });
            }
            return Promise.resolve({ data: [] });
        }),
        post: vi.fn(),
        patch: vi.fn(),
        delete: vi.fn(),
    },
}));

vi.mock('../hooks/useRoles', () => ({
    useRoles: () => ({
        roles: [],
        isLoadingRoles: false,
    }),
}));

describe('UserInspector', () => {
    let queryClient: QueryClient;

    beforeEach(() => {
        queryClient = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
        vi.clearAllMocks();
    });

    it('renders all user profile fields: Rates, Contact Info, LBAC Facilities, Categories, and Skills', async () => {
        const initialUser = {
            id: 'user-1',
            name: 'Mark',
            email: 'mark@example.com',
            roleName: 'Customer Department Manager',
        };

        render(
            <QueryClientProvider client={queryClient}>
                <UserInspector user={initialUser} onClose={vi.fn()} />
            </QueryClientProvider>
        );

        // Header name
        expect(screen.getByRole('heading', { level: 2, name: 'Mark' })).toBeDefined();

        // Authoritative details fetched from /users/user-1
        await waitFor(() => {
            expect(screen.getByText('+1 555-9876')).toBeDefined();
            expect(screen.getAllByText('Senior Maintenance Lead').length).toBeGreaterThan(0);
            expect(screen.getByText(/[₹$]50\.00\/hr/)).toBeDefined();
            expect(screen.getByText(/[₹$]85\.00\/hr/)).toBeDefined();
            expect(screen.getByText('Factory B')).toBeDefined();
            expect(screen.getByText('HVAC')).toBeDefined();
            expect(screen.getByText('Plumbing')).toBeDefined();
            expect(screen.getByText('Certified Electrician')).toBeDefined();
        });
    });
});
