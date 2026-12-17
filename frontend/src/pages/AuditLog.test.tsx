import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { AuditLogPage } from './AuditLog';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mockLogs = [
    {
        id: 'log-uuid-12345678',
        action: 'WORK_ORDER_CREATE',
        model: 'WorkOrder',
        entityId: 'wo-452f4c99',
        userId: 'user-1',
        organizationId: 'org-1',
        oldData: null,
        newData: {
            title: 'Quarterly Electrical Panel and Control System Inspection',
            workOrderNo: 34,
            assignedToId: 'user-1',
            userId: 'user-1'
        },
        ipAddress: '192.168.1.105',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        createdAt: '2026-11-11T10:45:22.000Z',
        user: {
            name: 'Mathew Vance',
            email: 'mathew@example.com',
            avatarUrl: ''
        }
    }
];

const mockUsers = [
    { id: 'user-1', name: 'Mathew Vance', email: 'mathew@example.com' }
];

vi.mock('../hooks/useData', () => ({
    useAuditLogs: () => ({
        data: {
            pages: [
                {
                    items: mockLogs,
                    meta: { total: 1 }
                }
            ]
        },
        isLoading: false,
        fetchNextPage: vi.fn(),
        hasNextPage: false,
        isFetchingNextPage: false
    }),
    useLocations: () => ({ data: [] }),
    useAssets: () => ({ data: [] }),
    useVendors: () => ({ data: [] }),
    useChecklists: () => ({ data: [] }),
    useUsers: () => ({ data: mockUsers }),
}));

vi.mock('../hooks/useUsers', () => ({
    useUsers: () => ({
        data: mockUsers
    })
}));

const createTestQueryClient = () => new QueryClient({
    defaultOptions: { queries: { retry: false } },
});

const renderWithClient = (ui: React.ReactElement) => {
    const testQueryClient = createTestQueryClient();
    return render(
        <QueryClientProvider client={testQueryClient}>
            {ui}
        </QueryClientProvider>
    );
};

describe('AuditLogPage Component', () => {
    it('renders the improved audit card with full name, email, IP, and timestamp', () => {
        renderWithClient(<AuditLogPage />);

        // Actor identity
        const mathewElements = screen.getAllByText('Mathew Vance');
        expect(mathewElements.length).toBeGreaterThan(0);
        expect(screen.getByText('<mathew@example.com>')).toBeInTheDocument();

        // Model and Action badges
        expect(screen.getAllByText('Work Order').length).toBeGreaterThan(0);
        expect(screen.getByText('work order create')).toBeInTheDocument();

        // Title
        expect(screen.getAllByText(/Quarterly Electrical Panel and Control System Inspection/).length).toBeGreaterThan(0);

        // Absolute timestamp & IP
        expect(screen.getByText(/Nov 11, 2026/)).toBeInTheDocument();
        expect(screen.getByText('IP: 192.168.1.105')).toBeInTheDocument();
        expect(screen.getByText('Ref: #2f4c99')).toBeInTheDocument();
        expect(screen.getByText('Verified Audit')).toBeInTheDocument();
    });

    it('displays context-aware diff title "Initial Record Attributes" for create events', () => {
        renderWithClient(<AuditLogPage />);

        expect(screen.getByText('Initial Record Attributes')).toBeInTheDocument();
        expect(screen.getByText('Created State')).toBeInTheDocument();
    });

    it('opens Security & JSON modal when clicked and allows switching tabs', () => {
        renderWithClient(<AuditLogPage />);

        const inspectBtn = screen.getByRole('button', { name: /Security & JSON/i });
        fireEvent.click(inspectBtn);

        // Modal should be visible with tabs
        expect(screen.getByText('Security & Metadata')).toBeInTheDocument();
        expect(screen.getByText('Raw JSON')).toBeInTheDocument();

        // Switch to Security tab
        const securityTab = screen.getByRole('button', { name: /Security & Metadata/i });
        fireEvent.click(securityTab);

        expect(screen.getByText('Executing Actor')).toBeInTheDocument();
        expect(screen.getByText('Origin & Client Context')).toBeInTheDocument();
        expect(screen.getByText('Timestamp Verification')).toBeInTheDocument();
        expect(screen.getByText('Regulatory Accountability')).toBeInTheDocument();

        // Switch to Raw JSON tab
        const rawJsonTab = screen.getByRole('button', { name: /Raw JSON/i });
        fireEvent.click(rawJsonTab);

        expect(screen.getByText('Previous State (Before)')).toBeInTheDocument();
        expect(screen.getByText('New State (After)')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Copy JSON/i })).toBeInTheDocument();
    });
});
