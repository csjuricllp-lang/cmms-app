import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WorkOrdersPage } from './WorkOrders';
import React from 'react';

vi.mock('lucide-react', async (importOriginal) => {
    const actual = await importOriginal<Record<string, any>>();
    return {
        ...actual,
        Filter: () => null,
        Plus: () => null,
        Search: () => null,
        ChevronLeft: () => null,
        ChevronRight: () => null,
        ChevronDown: () => null,
        LayoutGrid: () => null,
        List: () => null,
        MoreVertical: () => null,
        Calendar: () => null,
        Settings: () => null,
        Eye: () => null,
        ArrowUp: () => null,
        ArrowDown: () => null,
        AlertCircle: () => null,
        Map: () => null,
        Download: () => null,
        ClipboardList: () => null,
        Sparkles: () => null,
        Check: () => null,
        X: () => null,
        SlidersHorizontal: () => null,
        QrCode: () => null,
        Printer: () => null,
        Share2: () => null,
        Trash2: () => null
    };
});

const mockWorkOrders = [
    {
        id: 'wo-1',
        woNumber: 36,
        title: '[REQ] Moulding Machine Hydraulic Leak',
        description: 'Hydraulic oil leakage observed near valve block',
        status: 'YET_TO_ATTEND',
        progress: 'Yet to Attend',
        priority: 'High',
        dueDate: '2026-11-12T19:25:00.000Z',
        createdAt: '2026-11-10T10:00:00.000Z',
        resolutionNotes: 'Inspected and replaced hydraulic seal ring',
        furtherAction: 'Monitor hydraulic pressure over next shift',
        asset: { id: 'ast-1', name: 'Haitian SE1800' },
        assignedUser: { id: 'usr-1', name: 'Rajesh Kumar', email: 'rajesh@example.com' },
        requestId: 'req-1',
        request: { id: 'req-1', requestNumber: 'MOUL/0003', departmentCode: 'MOUL' }
    },
    {
        id: 'wo-2',
        woNumber: 34,
        title: 'Quarterly Electrical Panel Inspection',
        description: 'Perform scheduled quarterly maintenance',
        status: 'IN_PROGRESS',
        progress: 'Repair in Progress',
        priority: 'Medium',
        dueDate: '2026-11-25T11:00:00.000Z',
        createdAt: '2026-11-10T10:00:00.000Z',
        isRepeating: true,
        pmScheduleId: 'pm-1',
        customFields: {
            originalDueDate: '2026-11-20T11:00:00.000Z',
            dueDateChangeReason: 'Spares Awaited'
        },
        asset: { id: 'ast-2', name: 'Electrical Panel A', department: { code: 'MOUL' } },
        assignedUser: { id: 'usr-2', name: 'Amit Singh', email: 'amit@example.com' }
    }
];

vi.mock('../hooks/useData', async (importOriginal) => {
    const actual = await importOriginal<Record<string, any>>();
    return {
        ...actual,
        useWorkOrders: () => ({ data: { data: mockWorkOrders, total: 2 }, isLoading: false }),
        useSavedViews: () => ({ views: [], data: [], createView: vi.fn(), deleteView: vi.fn() }),
        useUsers: () => ({ data: [], isLoading: false }),
        useLocations: () => ({ data: [], isLoading: false }),
        useAssets: () => ({ data: [], isLoading: false }),
        useDepartments: () => ({ data: [{ id: 'dept-1', name: 'Moulding', code: 'MOUL' }], isLoading: false }),
        useCreateWorkOrderTemplate: () => ({ mutateAsync: vi.fn() }),
        useDeleteWorkOrderTemplate: () => ({ mutateAsync: vi.fn() }),
        useWorkOrderTemplates: () => ({ data: [] }),
        useWorkOrderMutations: () => ({ createWorkOrder: { mutateAsync: vi.fn() }, uploadFile: vi.fn() })
    };
});

vi.mock('../hooks/useWorkOrders', () => ({
    useWorkOrders: () => ({ workOrders: mockWorkOrders, meta: { total: 2 }, isLoading: false })
}));

vi.mock('../hooks/useWorkOrderSettings', () => ({
    useWorkOrderSettings: () => ({
        settings: { data: [] },
        updateSetting: { mutate: vi.fn() },
    })
}));

vi.mock('../hooks/useUserRole', () => ({
    useUserRole: () => ({
        role: 'ADMIN',
        isAdmin: true,
        isTechnician: false,
        isRequester: false,
        canCreateWorkOrders: true,
        canManageData: true
    })
}));

vi.mock('../hooks/useMediaQuery', () => ({
    useMediaQuery: () => false
}));

vi.mock('@tanstack/react-query', () => ({
    useMutation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
    useQueryClient: () => ({ invalidateQueries: vi.fn() }),
    useQuery: () => ({ data: [], isLoading: false }),
    keepPreviousData: (data: any) => data
}));

vi.mock('react-router-dom', () => ({
    useNavigate: () => vi.fn(),
    useParams: () => ({}),
    useSearchParams: () => [new URLSearchParams(), vi.fn()]
}));

describe('Job Cards (Screen D) Component', () => {
    it('should render Job Cards header, create button, and lifecycle filters', () => {
        render(<WorkOrdersPage />);
        
        // Screen title: Job Cards
        expect(screen.getByRole('heading', { name: /Job Cards/i })).toBeDefined();

        // Button label: + Job Card
        expect(screen.getByRole('button', { name: /^Job Card$/i })).toBeDefined();

        // Lifecycle filters: Open, Closed, All
        expect(screen.getByText(/^Open/)).toBeDefined();
        expect(screen.getByText(/^Closed/)).toBeDefined();
        expect(screen.getByText(/^All/)).toBeDefined();
    });

    it('should render table columns as defined in D.3', () => {
        render(<WorkOrdersPage />);

        // Table column titles from D.3
        expect(screen.getByRole('columnheader', { name: 'Job No.' })).toBeDefined();
        expect(screen.getByRole('columnheader', { name: 'Type' })).toBeDefined();
        expect(screen.getByRole('columnheader', { name: 'Job' })).toBeDefined();
        expect(screen.getByRole('columnheader', { name: 'Asset' })).toBeDefined();
        expect(screen.getByRole('columnheader', { name: 'Work Done' })).toBeDefined();
        expect(screen.getByRole('columnheader', { name: 'Assigned To' })).toBeDefined();
        expect(screen.getByRole('columnheader', { name: 'Progress' })).toBeDefined();
        expect(screen.getByRole('columnheader', { name: 'Priority' })).toBeDefined();
        expect(screen.getByRole('columnheader', { name: 'Due By' })).toBeDefined();
        expect(screen.getByRole('columnheader', { name: 'Further Action' })).toBeDefined();
        expect(screen.getByRole('columnheader', { name: 'Actions' })).toBeDefined();
    });

    it('should render request and PM jobs with correct numbers, types and stripped prefixes', () => {
        render(<WorkOrdersPage />);

        // Job 1: Request maint, job number = MOUL/0003, type = Request Maint, title stripped of [REQ]
        expect(screen.getByText('MOUL/0003')).toBeDefined();
        expect(screen.getByText('Breakdown')).toBeDefined();
        expect(screen.getByText('Moulding Machine Hydraulic Leak')).toBeDefined();
        expect(screen.getByText('Haitian SE1800')).toBeDefined();
        expect(screen.getByText('Inspected and replaced hydraulic seal ring')).toBeDefined();
        expect(screen.getByText('Monitor hydraulic pressure over next shift')).toBeDefined();

        // Job 2: PM maint, job number = MOUL/PM/0034, type = PM Job Card
        expect(screen.getByText('MOUL/PM/0034')).toBeDefined();
        expect(screen.getByText('PM Job Card')).toBeDefined();
        expect(screen.getByText('Quarterly Electrical Panel Inspection')).toBeDefined();
        expect(screen.getByText('Electrical Panel A')).toBeDefined();
    });

    it('should display Promised vs Actual date badge and admin reschedule button (Section D.4)', () => {
        render(<WorkOrdersPage />);

        // Job 2 was rescheduled from Nov 20 to Nov 25 due to 'Spares Awaited'
        // Original date badge must be visible so reports can compare promised vs actual
        expect(screen.getByText(/Promised: Nov 20/i)).toBeDefined();

        // Admin reschedule action button should be present
        const rescheduleButtons = screen.getAllByTitle('Reschedule Due By (Admin Only)');
        expect(rescheduleButtons.length).toBeGreaterThan(0);
    });

    it('should hide the "+ Job Card" button when direct creation is disabled for organization', () => {
        // Simulate organization where Super Admin disabled direct_job_cards
        localStorage.setItem('organization', JSON.stringify({ modules: ['requests', 'pm'] }));
        render(<WorkOrdersPage />);

        expect(screen.queryByRole('button', { name: /^Job Card$/i })).toBeNull();
        localStorage.removeItem('organization');
    });
});
