import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { HandoverModal } from './HandoverModal';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { api } from '../lib/api';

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

vi.mock('lucide-react', () => {
    const icon = (props: any) => <span {...props} />;
    return {
        X: icon,
        Loader2: icon,
        ArrowRightLeft: icon,
        Shield: icon,
        AlertTriangle: icon,
        CheckCircle2: icon,
        Clock: icon,
        Wrench: icon,
        Calendar: icon,
        FileText: icon,
        Check: icon,
        Crown: icon,
        Mail: icon,
        UserPlus: icon,
        Users: icon,
        Copy: icon,
        Sparkles: icon,
        ExternalLink: icon,
    };
});

vi.mock('../lib/api', () => ({
    api: {
        get: vi.fn(),
        post: vi.fn(),
    },
}));

vi.mock('../hooks/useRoles', () => ({
    useRoles: () => ({
        roles: [
            { id: 'role-owner', name: 'OWNER' },
            { id: 'role-mgr', name: 'Maintenance Manager' },
            { id: 'role-tech', name: 'Technician' },
            { id: 'role-req', name: 'Requester' },
        ],
        isLoadingRoles: false,
    }),
}));

vi.mock('react-hot-toast', () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
    },
}));

describe('HandoverModal Component (Option A User Succession)', () => {
    let queryClient: QueryClient;

    const mockOwnerUser = {
        id: 'owner-1',
        name: 'Jose Plakkeel',
        email: 'juric@example.com',
        roleName: 'OWNER',
    };

    const mockSummary = {
        user: { id: 'owner-1', name: 'Jose Plakkeel', roleName: 'OWNER' },
        counts: {
            openWorkOrders: 3,
            activePMSchedules: 2,
            pendingApprovals: 1,
            pendingRequests: 4,
            managedAssets: 2,
            managedParts: 5,
            totalActiveTasks: 10,
        },
        isOwner: true,
        openWorkOrders: [],
        activePMSchedules: [],
        pendingRequests: [],
    };

    const mockActiveCandidates = [
        { id: 'candidate-2', name: 'Alice New Admin', email: 'alice@example.com', roleName: 'Maintenance Manager' },
        { id: 'candidate-3', name: 'Bob Technician', email: 'bob@example.com', roleName: 'Technician' },
    ];

    beforeEach(() => {
        vi.clearAllMocks();
        queryClient = new QueryClient({
            defaultOptions: {
                queries: { retry: false },
            },
        });

        (api.get as any).mockImplementation((url: string) => {
            if (url.includes('/operational-summary')) {
                return Promise.resolve({ data: mockSummary });
            }
            if (url.includes('/users?status=active')) {
                return Promise.resolve({ data: mockActiveCandidates });
            }
            if (url.includes('/roles')) {
                return Promise.resolve({ data: [
                    { id: 'role-owner', name: 'OWNER' },
                    { id: 'role-tech', name: 'Technician' },
                ] });
            }
            return Promise.resolve({ data: [] });
        });

        (api.post as any).mockResolvedValue({
            data: {
                success: true,
                targetUser: { id: 'candidate-2', name: 'Alice New Admin', receivedOwnership: true },
                reassigned: {
                    openWorkOrders: 3,
                    activePMSchedules: 2,
                    pendingRequests: 4,
                    pendingApprovals: 1,
                },
            },
        });
    });

    it('should render operational summary with active tasks breakdown and Owner handover notice', async () => {
        render(
            <QueryClientProvider client={queryClient}>
                <HandoverModal
                    user={mockOwnerUser}
                    isOpen={true}
                    onClose={vi.fn()}
                />
            </QueryClientProvider>
        );

        expect(screen.getByText(/Owner Succession & Handover/i)).toBeDefined();

        // Wait for summary query to finish and verify task metrics
        await waitFor(() => {
            expect(screen.getByText(/10 Active Tasks/i)).toBeDefined();
            expect(screen.getByText('3')).toBeDefined(); // Open work orders
            expect(screen.getByText('2')).toBeDefined(); // PM schedules
            expect(screen.getByText('4')).toBeDefined(); // Requests
        });

        // Verify Owner succession card
        expect(screen.getByText(/Primary Owner Handover/i)).toBeDefined();
        expect(screen.getByText(/Promote successor to Organization Owner/i)).toBeDefined();
    });

    it('should allow selecting an existing successor and submitting the handover mutation', async () => {
        const onCloseMock = vi.fn();

        render(
            <QueryClientProvider client={queryClient}>
                <HandoverModal
                    user={mockOwnerUser}
                    isOpen={true}
                    onClose={onCloseMock}
                />
            </QueryClientProvider>
        );

        await waitFor(() => {
            expect(screen.getByText(/10 Active Tasks/i)).toBeDefined();
            expect(screen.getByRole('combobox')).toBeDefined();
        });

        const select = screen.getByRole('combobox');
        fireEvent.change(select, { target: { value: 'candidate-2' } });

        const form = screen.getByTestId('handover-form');
        fireEvent.submit(form);

        await waitFor(() => {
            expect(api.post).toHaveBeenCalledWith('/users/owner-1/handover', expect.objectContaining({
                targetUserId: 'candidate-2',
                transferOwnerRole: true,
                deactivate: true,
            }));
            expect(onCloseMock).toHaveBeenCalled();
        });
    });

    it('should allow switching to "+ Invite Replacement" mode, specifying email and role, and displaying the invite link', async () => {
        (api.post as any).mockResolvedValueOnce({
            data: {
                success: true,
                targetUser: { id: 'usr-new-sub', name: 'New Successor', email: 'replacement@juric.com', isInvited: true },
                invitation: {
                    id: 'inv-123',
                    token: 'secure-token-abc-456',
                    email: 'replacement@juric.com',
                    expiresAt: new Date(),
                },
                reassigned: {
                    openWorkOrders: 3,
                    activePMSchedules: 2,
                    pendingRequests: 4,
                    pendingApprovals: 1,
                    managedAssets: 2,
                    managedParts: 5,
                },
                fromUser: { id: 'owner-1', name: 'Jose Plakkeel', deactivated: true },
            },
        });

        render(
            <QueryClientProvider client={queryClient}>
                <HandoverModal
                    user={mockOwnerUser}
                    isOpen={true}
                    onClose={vi.fn()}
                />
            </QueryClientProvider>
        );

        await waitFor(() => {
            expect(screen.getByText(/10 Active Tasks/i)).toBeDefined();
        });

        // Click "+ Invite Replacement" tab
        const inviteTab = screen.getByRole('button', { name: /\+ Invite Replacement/i });
        fireEvent.click(inviteTab);

        // Fill in replacement email
        await waitFor(() => {
            expect(screen.getByPlaceholderText('replacement@company.com')).toBeDefined();
        });

        const emailInput = screen.getByPlaceholderText('replacement@company.com');
        fireEvent.change(emailInput, { target: { value: 'replacement@juric.com' } });

        // Submit form
        const form = screen.getByTestId('handover-form');
        fireEvent.submit(form);

        await waitFor(() => {
            expect(api.post).toHaveBeenCalledWith('/users/owner-1/handover', expect.objectContaining({
                inviteEmail: 'replacement@juric.com',
                transferOwnerRole: true,
                deactivate: true,
            }));

            // Completion screen displayed
            expect(screen.getByText(/Handover & Succession Complete!/i)).toBeDefined();
            expect(screen.getByText(/replacement@juric.com/i)).toBeDefined();
            expect(screen.getByText(/Copy Link/i)).toBeDefined();
        });
    });
});
