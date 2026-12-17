import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { RequestsPage } from './Requests';
import React from 'react';
import { api } from '../lib/api';

const { mockRequestsState, mockAssetDetailState, mockMediaState, mockLocationsState } = vi.hoisted(() => ({
    mockRequestsState: {
        items: [] as any[],
        total: 0,
    },
    mockAssetDetailState: {
        data: null as any,
    },
    mockMediaState: {
        isMobile: false,
    },
    mockLocationsState: {
        items: [
            { id: 'loc-site', name: 'Company A', parentId: null },
            { id: 'loc-bld1', name: 'Building_No_1', parentId: 'loc-site' },
            { id: 'loc-form', name: 'Forming_Dept', parentId: 'loc-bld1' },
            { id: 'loc-npd', name: 'NPD_Quality_Dept', parentId: 'loc-site' },
        ] as any[],
    },
}));

vi.mock('lucide-react', async (importOriginal) => {
    const actual = await importOriginal<Record<string, any>>();
    return {
        ...actual
    };
});

vi.mock('../hooks/useWorkOrders', () => ({
    useWorkOrders: () => ({ workOrders: [], updateAssignment: vi.fn(), bulkUnassign: vi.fn(), smartSchedule: vi.fn(), refetchWorkOrders: vi.fn() }),
    useInfiniteWorkOrders: () => ({ data: { pages: [] }, isLoading: false, hasNextPage: false, fetchNextPage: vi.fn() })
}));

vi.mock('../hooks/useUsers', () => ({
    useUsers: () => ({ data: [], isLoading: false })
}));

vi.mock('../hooks/useTeams', () => ({
    useTeams: () => ({ data: [], isLoading: false })
}));

vi.mock('../hooks/useData', () => ({
    useLocations: () => ({
        data: mockLocationsState.items,
        isLoading: false,
    }),
    useAssets: () => ({ data: mockAssetDetailState.data ? [mockAssetDetailState.data] : [], isLoading: false }),
    useAsset: () => ({ data: mockAssetDetailState.data, isLoading: false }),
    useSavedViews: () => ({ data: [], createView: vi.fn(), deleteView: vi.fn() }),
    useRequests: () => ({ data: mockRequestsState, isLoading: false }),
    useRequest: () => ({ data: null, isLoading: false }),
    useRequestSettings: () => ({ data: {}, isLoading: false }),
    useCategories: () => ({ data: [], isLoading: false }),
    useCategoriesByType: () => ({ data: [], createCategory: vi.fn(), updateCategory: vi.fn(), deleteCategory: vi.fn() }),
    useChecklists: () => ({ data: [], isLoading: false }),
    useRequestProgressOptions: () => ({ data: [], isLoading: false }),
    useUsers: () => ({ data: [], isLoading: false }),
    useTeams: () => ({ data: [], isLoading: false }),
    useDepartments: () => ({
        data: [
            { id: 'dept-1', name: 'Moulding', code: 'MOUL', locationId: 'loc-1', isMaintenance: false, isActive: true },
            { id: 'dept-2', name: 'Assembly', code: 'ASSE', locationId: 'loc-2', isMaintenance: false, isActive: true }
        ],
        isLoading: false
    }),
}));

vi.mock('../hooks/useShifts', () => ({
    useShifts: () => ({ data: [], isLoading: false })
}));

vi.mock('../hooks/useMediaQuery', () => ({
    useMediaQuery: () => mockMediaState.isMobile
}));

vi.mock('@tanstack/react-query', () => ({
    useMutation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
    useQueryClient: () => ({ invalidateQueries: vi.fn() }),
    useQuery: () => ({ data: [], isLoading: false })
}));

vi.mock('react-router-dom', () => ({
    useNavigate: () => vi.fn(),
    useSearchParams: () => [new URLSearchParams(), vi.fn()]
}));

const sampleRequest = {
    id: 'req12345-abcd-efgh',
    title: 'Chiller Oil Leak',
    description: 'Leaking seal near compressor',
    imageUrl: '/files/req-oil.jpg',
    status: 'PENDING',
    priority: 'HIGH',
    createdAt: '2026-11-10T10:00:00.000Z',
    updatedAt: '2026-11-11T12:00:00.000Z',
    assetId: 'asset-1',
    asset: {
        id: 'asset-1',
        name: 'Main Chiller Unit',
        categoryRef: { name: 'HVAC' },
    },
    location: {
        id: 'loc-1',
        name: 'Plant A',
    },
    requester: {
        user: { name: 'Alex Morgan' },
    },
};

describe('Requests Component', () => {
    beforeEach(() => {
        localStorage.clear();
        localStorage.setItem('user', JSON.stringify({ id: 'user-1', name: 'Admin User', roleName: 'ADMIN' }));
        mockRequestsState.items = [];
        mockRequestsState.total = 0;
        mockAssetDetailState.data = null;
        mockMediaState.isMobile = false;
        mockLocationsState.items = [
            { id: 'loc-site', name: 'Company A', parentId: null },
            { id: 'loc-bld1', name: 'Building_No_1', parentId: 'loc-site' },
            { id: 'loc-form', name: 'Forming_Dept', parentId: 'loc-bld1' },
            { id: 'loc-npd', name: 'NPD_Quality_Dept', parentId: 'loc-site' },
        ];
    });

    it('should render the Requests page header correctly', () => {
        const originalError = console.error;
        console.error = (...args: any[]) => {
            originalError(...args);
            if (typeof args[0] === 'string' && args[0].includes('Encountered two children with the same key')) {
                const internals = (React as any).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE || (React as any).__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED;
                const owner = internals?.ReactCurrentOwner?.current;
                console.log('CURRENT OWNER FIBER:', owner?.type?.name || owner?.type || owner?.elementType);
            }
        };
        try {
            render(<RequestsPage />);
        } finally {
            console.error = originalError;
        }
        
        expect(screen.getByText('Request Board')).toBeDefined();
        expect(screen.getByRole('button', { name: /Raise a Request/i })).toBeDefined();
    });

    it('should render "My Requests" header for requester role', () => {
        localStorage.setItem('user', JSON.stringify({ id: 'user-2', name: 'Requester User', roleName: 'REQUESTER' }));
        render(<RequestsPage />);
        
        expect(screen.getByText('My Requests')).toBeDefined();
    });

    it('opens the Request Detail modal when clicking Title', () => {
        mockRequestsState.items = [sampleRequest];
        mockRequestsState.total = 1;

        render(<RequestsPage />);
        fireEvent.click(screen.getByText('Chiller Oil Leak'));

        expect(screen.getByText('Request Details')).toBeDefined();
        expect(screen.queryByText('Asset Preview')).toBeNull();
        expect(screen.queryByText('Read-Only Stage')).toBeNull();
    });

    it('renders the updated table headers in the exact requested order', () => {
        render(<RequestsPage />);
        const headers = screen
            .getAllByRole('columnheader')
            .map((th) => th.textContent?.trim() || '')
            .filter(Boolean);

        expect(headers).toEqual([
            'Request',
            'Image',
            'Asset',
            'Condition',
            'Stage',
            'Progress',
            'Priority',
            'Assigned To',
            'Raised By',
            'Raised On',
            'Category',
            'Work Order',
            'Additional Workers',
            'Team',
            'Location',
            'Tasks',
            'Department',
            'Related Request',
            'Description',
        ]);
    });

    it('renders updated column labels in the Columns picker popover', () => {
        render(<RequestsPage />);
        fireEvent.click(screen.getByRole('button', { name: 'Columns' }));

        expect(screen.getAllByText('Condition').length).toBeGreaterThanOrEqual(2);
        expect(screen.getAllByText('Stage').length).toBeGreaterThanOrEqual(2);
        expect(screen.getAllByText('Progress').length).toBeGreaterThanOrEqual(2);
        expect(screen.getAllByText('Raised By').length).toBeGreaterThanOrEqual(2);
        expect(screen.getAllByText('Raised On').length).toBeGreaterThanOrEqual(2);
    });

    it('opens ImageViewerModal individually when clicking Image', () => {
        mockRequestsState.items = [sampleRequest];
        mockRequestsState.total = 1;

        render(<RequestsPage />);
        fireEvent.click(screen.getByLabelText('View image for Chiller Oil Leak'));

        expect(screen.getByText('REQ-REQ12345 — Chiller Oil Leak')).toBeDefined();
        expect(screen.queryByText('Request Details')).toBeNull();
    });

    it('opens Asset Preview Drawer individually when clicking Asset', () => {
        mockRequestsState.items = [sampleRequest];
        mockRequestsState.total = 1;
        mockAssetDetailState.data = {
            id: 'asset-1',
            name: 'Main Chiller Unit',
            status: 'OPERATIONAL',
            criticality: 'HIGH',
            serialNumber: 'SN-991',
            model: 'York-X200',
            brand: 'York',
            location: { id: 'loc-1', name: 'Plant A' },
        };

        render(<RequestsPage />);
        fireEvent.click(screen.getByText('Main Chiller Unit'));

        expect(screen.getByText('Asset Preview')).toBeDefined();
        expect(screen.getByText('SN-991')).toBeDefined();
        expect(screen.queryByText('Request Details')).toBeNull();
    });

    it('opens read-only Stage modal individually when clicking Stage', () => {
        mockRequestsState.items = [sampleRequest];
        mockRequestsState.total = 1;

        render(<RequestsPage />);
        fireEvent.click(screen.getByRole('button', { name: 'To Acknowledge' }));

        const dialog = screen.getByRole('dialog');
        expect(within(dialog).getByText('Read-Only Stage')).toBeDefined();
        expect(within(dialog).getByText('Current Stage')).toBeDefined();
        expect(within(dialog).getByText('Raised By')).toBeDefined();
        expect(within(dialog).getAllByText('To Acknowledge').length).toBeGreaterThanOrEqual(1);
        expect(within(dialog).getByText('System, on Create Request')).toBeDefined();
        expect(screen.queryByText('Request Details')).toBeNull();
        expect(within(dialog).queryByText('Allocate & Dispatch')).toBeNull();
    });

    it('still opens Request Detail modal when clicking other row columns', () => {
        mockRequestsState.items = [sampleRequest];
        mockRequestsState.total = 1;

        render(<RequestsPage />);
        fireEvent.click(screen.getByText('Plant A'));

        expect(screen.getByText('Request Details')).toBeDefined();
    });

    it('renders department-based requestNumber across table row, stage modal, and detail modal', () => {
        mockRequestsState.items = [{ ...sampleRequest, requestNumber: 'PROD/0001' }];
        mockRequestsState.total = 1;

        render(<RequestsPage />);
        expect(screen.getByText('PROD/0001')).toBeDefined();

        fireEvent.click(screen.getByRole('button', { name: 'To Acknowledge' }));
        const statusDialog = screen.getByRole('dialog');
        expect(within(statusDialog).getByText('PROD/0001')).toBeDefined();
        fireEvent.click(within(statusDialog).getByRole('button', { name: 'Close' }));

        fireEvent.click(screen.getByText('Plant A'));
        expect(screen.getByText('Request Details')).toBeDefined();
        expect(screen.getAllByText('PROD/0001').length).toBeGreaterThanOrEqual(2);
    });

    it('has no department by default in Create Request modal and automatically links department when asset is selected', () => {
        mockAssetDetailState.data = {
            id: 'asset-1',
            name: 'Injection Moulding 01',
            locationId: 'loc-1',
        };

        render(<RequestsPage />);
        fireEvent.click(screen.getByRole('button', { name: /Raise a Request/i }));

        // By default, there is no department field shown
        expect(screen.queryByTestId('requester-department-display')).toBeNull();
        expect(screen.queryByRole('combobox', { name: /Department/i })).toBeNull();

        // Select an asset and verify department automatically appears and links from asset
        const assetSelect = screen.getByLabelText(/Asset \*/i);
        fireEvent.change(assetSelect, { target: { value: 'asset-1' } });

        const deptDisplay = screen.getByTestId('requester-department-display');
        expect(deptDisplay.textContent).toContain('Moulding');
        expect(screen.getByText(/Automatically selected from the chosen asset/i)).toBeDefined();
    });

    it('shows enlarged ~250px preview on thumbnail hover and opens full-size viewer on click', () => {
        mockRequestsState.items = [{ ...sampleRequest, requestNumber: 'FORM/0001' }];
        mockRequestsState.total = 1;

        render(<RequestsPage />);
        const thumbBtn = screen.getByLabelText('View image for Chiller Oil Leak');

        fireEvent.mouseEnter(thumbBtn);
        const preview = screen.getByTestId('request-image-hover-preview');
        expect(preview).toBeDefined();
        expect(within(preview).getByText('FORM/0001 — Chiller Oil Leak')).toBeDefined();

        fireEvent.mouseLeave(thumbBtn);
        expect(screen.queryByTestId('request-image-hover-preview')).toBeNull();

        fireEvent.mouseEnter(thumbBtn);
        fireEvent.click(thumbBtn);
        expect(screen.queryByTestId('request-image-hover-preview')).toBeNull();
        expect(screen.getByText('FORM/0001 — Chiller Oil Leak')).toBeDefined();
    });

    it('opens full-size image viewer when tapping thumbnail on mobile', () => {
        mockMediaState.isMobile = true;
        mockRequestsState.items = [{ ...sampleRequest, requestNumber: 'FORM/0001' }];
        mockRequestsState.total = 1;

        render(<RequestsPage />);
        const mobileThumbBtn = screen.getByLabelText('View image for Chiller Oil Leak');
        fireEvent.click(mobileThumbBtn);

        expect(screen.getByText('FORM/0001 — Chiller Oil Leak')).toBeDefined();
    });

    it('keeps columns up to and including Asset frozen with sticky offsets while later columns scroll', () => {
        mockRequestsState.items = [{ ...sampleRequest, requestNumber: 'FORM/0001' }];
        mockRequestsState.total = 1;

        render(<RequestsPage />);
        const headerCells = screen.getAllByRole('columnheader');

        expect(headerCells[0].className).toContain('sticky');
        expect(headerCells[0].className).toContain('left-0');
        expect(headerCells[1].textContent).toBe('Request');
        expect(headerCells[1].className).toContain('sticky');
        expect(headerCells[1].className).toContain('left-12');
        expect(headerCells[2].textContent).toBe('Image');
        expect(headerCells[2].className).toContain('sticky');
        expect(headerCells[2].className).toContain('left-[268px]');
        expect(headerCells[3].textContent).toBe('Asset');
        expect(headerCells[3].className).toContain('sticky');
        expect(headerCells[3].className).toContain('left-[340px]');
        expect(headerCells[4].textContent).toBe('Condition');
        expect(headerCells[4].className).not.toContain('sticky');
    });

    it('makes Asset mandatory in Create Request modal even if requestSettings previously hid it', () => {
        mockAssetDetailState.data = {
            id: 'asset-1',
            name: 'Main Chiller Unit',
            locationId: 'loc-form',
        };

        render(<RequestsPage />);
        fireEvent.click(screen.getByRole('button', { name: /Raise a Request/i }));

        const problemInput = screen.getByLabelText(/^Problem/i);
        fireEvent.change(problemInput, { target: { value: 'Cooling fan rattle' } });

        const submitBtn = screen.getByRole('button', { name: 'Submit' }) as HTMLButtonElement;
        expect(submitBtn.disabled).toBe(true);
        expect(screen.getByText(/\* Fill in:/i).textContent).toContain('Machine');

        const assetSelect = screen.getByLabelText(/Asset/i) as HTMLSelectElement;
        fireEvent.change(assetSelect, { target: { value: 'asset-1' } });

        const conditionSelect = screen.getByLabelText(/Condition/i);
        fireEvent.click(conditionSelect);
        fireEvent.click(screen.getByRole('option', { name: /Breakdown/i }));

        expect(submitBtn.disabled).toBe(false);
    });

    it('renders A.5.1 stage labels, Moved here by, and cancellation reason in Stage modal', () => {
        mockRequestsState.items = [
            { ...sampleRequest, id: 'req-alloc', status: 'TO_ALLOCATE', title: 'Belt Squeal' },
            { ...sampleRequest, id: 'req-obs', status: 'UNDER_OBSERVATION', title: 'Motor Vibration' },
            { ...sampleRequest, id: 'req-part', status: 'PARTIALLY_CLOSED', title: 'Seal Leak' },
            { ...sampleRequest, id: 'req-closed', status: 'CLOSED', title: 'Filter Swap' },
            {
                ...sampleRequest,
                id: 'req-cancel',
                status: 'CANCELLED',
                title: 'Duplicate Entry',
                cancellationReason: 'Reported twice by shift lead',
            },
        ];
        mockRequestsState.total = 5;

        render(<RequestsPage />);

        // Switch to 'All' to view full history across all stages including terminal states
        fireEvent.click(screen.getByRole('tab', { name: /All/i }));

        expect(screen.getByRole('button', { name: 'To Allocate' })).toBeDefined();
        expect(screen.getByRole('button', { name: 'Under Observation' })).toBeDefined();
        expect(screen.getByRole('button', { name: 'Partly Resolved' })).toBeDefined();
        expect(screen.getByRole('button', { name: 'Closed' })).toBeDefined();

        fireEvent.click(screen.getByRole('button', { name: 'Cancelled' }));
        const dialog = screen.getByRole('dialog');
        expect(within(dialog).getByText('Requester / Admin')).toBeDefined();
        expect(within(dialog).getByText('Reported twice by shift lead')).toBeDefined();
    });

    it('renders stage progression buttons in detail modal and requires a reason to cancel', () => {
        mockRequestsState.items = [
            { ...sampleRequest, id: 'req-1', status: 'TO_ACKNOWLEDGE', title: 'Chiller Oil Leak' },
        ];
        mockRequestsState.total = 1;

        render(<RequestsPage />);
        fireEvent.click(screen.getByText('Chiller Oil Leak'));

        expect(screen.getAllByRole('button', { name: 'Acknowledge' }).length).toBeGreaterThanOrEqual(1);
        expect(screen.getByRole('button', { name: 'Allocate & Dispatch' })).toBeDefined();

        fireEvent.click(screen.getByRole('button', { name: 'Cancel Request' }));
        const confirmCancelBtn = screen.getByRole('button', { name: 'Confirm Cancel' }) as HTMLButtonElement;
        expect(confirmCancelBtn.disabled).toBe(true);

        const reasonInput = screen.getByPlaceholderText('Enter cancellation reason (required)...');
        fireEvent.change(reasonInput, { target: { value: 'No longer needed' } });
        expect(confirmCancelBtn.disabled).toBe(false);
    });

    it('opens Detail modal for a Cancelled request without crashing and displays cancellation reason', () => {
        mockRequestsState.items = [
            {
                ...sampleRequest,
                id: 'req-cancelled-view',
                status: 'CANCELLED',
                title: 'Withdrawn Pump Job',
                cancellationReason: 'Replaced spare in house',
            },
        ];
        mockRequestsState.total = 1;

        render(<RequestsPage />);
        // Switch to 'Closed' scope to view closed/cancelled requests
        fireEvent.click(screen.getByRole('tab', { name: /Closed/i }));
        fireEvent.click(screen.getByText('Withdrawn Pump Job'));

        expect(screen.getByText('Request Cancelled')).toBeDefined();
        expect(screen.getByText('Reason: Replaced spare in house')).toBeDefined();
    });

    it('displays technician Work Order progress on the Requests table, Stage modal, and Request Detail modal', () => {
        mockRequestsState.items = [
            {
                ...sampleRequest,
                id: 'req-prog-1',
                status: 'ALLOCATED',
                title: 'Compressor Belt Replacement',
                workOrder: {
                    id: 'wo-999',
                    workOrderNo: 999,
                    status: 'IN_PROGRESS',
                    progress: 'Spares Awaited',
                    title: '[REQ] Compressor Belt Replacement',
                },
            },
        ];
        mockRequestsState.total = 1;

        render(<RequestsPage />);

        expect(screen.getByText('Spares Awaited')).toBeDefined();

        fireEvent.click(screen.getByRole('button', { name: 'Allocated' }));
        const stageDialog = screen.getByRole('dialog');
        expect(within(stageDialog).getByText('Spares Awaited')).toBeDefined();
        expect(within(stageDialog).getByText('Spares needed; ordered or being ordered.')).toBeDefined();
        fireEvent.click(within(stageDialog).getByRole('button', { name: 'Close' }));

        fireEvent.click(screen.getAllByText('Compressor Belt Replacement')[0]);
        const progressSelect = screen.getByLabelText('Request Work Order Progress') as HTMLSelectElement;
        expect(progressSelect.value).toBe('Spares Awaited');
        const optionLabels = Array.from(progressSelect.options).map((o) => o.text);
        expect(optionLabels).toContain('Yet to Attend');
        expect(optionLabels).toContain('Repair in Progress');
        expect(optionLabels).toContain('Repair Done – Testing');
    });

    it('lets requester choose Condition when raising a request and displays coloured condition badges', () => {
        mockRequestsState.items = [
            { ...sampleRequest, id: 'c1', condition: 'BREAKDOWN', title: 'Main Press Down' },
            { ...sampleRequest, id: 'c2', condition: 'UNSAFE', title: 'Guard Loose' },
            { ...sampleRequest, id: 'c3', condition: 'DEGRADED', title: 'Slow Cycle' },
            { ...sampleRequest, id: 'c4', condition: 'INTERMITTENT', title: 'Sensor Blip' },
            { ...sampleRequest, id: 'c5', condition: 'RUNNING_OK', title: 'Minor Paint Touchup' },
        ];
        mockRequestsState.total = 5;

        render(<RequestsPage />);

        expect(screen.getByTestId('condition-flag-BREAKDOWN').getAttribute('class')).toContain('text-rose-600');
        expect(screen.getByTestId('condition-flag-UNSAFE').getAttribute('class')).toContain('text-rose-600');
        expect(screen.getByTestId('condition-flag-DEGRADED').getAttribute('class')).toContain('text-amber-500');
        expect(screen.getByTestId('condition-flag-INTERMITTENT').getAttribute('class')).toContain('text-amber-500');
        expect(screen.getByTestId('condition-flag-RUNNING_OK').getAttribute('class')).toContain('text-emerald-600');

        expect(screen.getByText('Breakdown').parentElement?.className).toContain('bg-rose-50');
        expect(screen.getByText('Unsafe').parentElement?.className).toContain('bg-rose-50');
        expect(screen.getByText('Degraded').parentElement?.className).toContain('bg-amber-50');
        expect(screen.getByText('Intermittent').parentElement?.className).toContain('bg-amber-50');
        expect(screen.getByText('Running OK').parentElement?.className).toContain('bg-emerald-50');

        fireEvent.click(screen.getByRole('button', { name: /Raise a Request/i }));
        const conditionTrigger = screen.getByLabelText('Condition');
        fireEvent.click(conditionTrigger);

        const listbox = screen.getByRole('listbox');
        expect(within(listbox).getByText('Machine fully down. No production.')).toBeDefined();
        expect(within(listbox).getByText('Running, but there is a safety risk.')).toBeDefined();
        expect(within(listbox).getByText('Running in a compromised way — reduced speed, quality or output.')).toBeDefined();
        expect(within(listbox).getByText('Fault comes and goes.')).toBeDefined();
        expect(within(listbox).getByText('No production loss — improvement or minor issue.')).toBeDefined();

        fireEvent.click(within(listbox).getByRole('option', { name: /Unsafe/i }));
        expect(conditionTrigger.textContent).toContain('Unsafe');
    });

    it('labels the stage filter pill as Stage and Filter Stage instead of Status', () => {
        render(<RequestsPage />);

        const stageFilterBtn = screen.getByRole('button', { name: 'Stage' });
        fireEvent.click(stageFilterBtn);

        expect(screen.getByText('Filter Stage')).toBeDefined();
        expect(screen.queryByText('Filter Status')).toBeNull();
    });

    it('shows Progress only while Stage is Allocated or Partially Closed and renders em-dash otherwise', () => {
        mockRequestsState.items = [
            {
                ...sampleRequest,
                id: 'st-1',
                title: 'Ack Item',
                status: 'TO_ACKNOWLEDGE',
                workOrder: null,
            },
            {
                ...sampleRequest,
                id: 'st-2',
                title: 'To Allocate Item',
                status: 'TO_ALLOCATE',
                workOrder: null,
            },
            {
                ...sampleRequest,
                id: 'st-3',
                title: 'Allocated Item',
                status: 'ALLOCATED',
                workOrder: { id: 'wo-3', status: 'IN_PROGRESS', progress: 'Repair in Progress' },
            },
            {
                ...sampleRequest,
                id: 'st-4',
                title: 'Observation Item',
                status: 'UNDER_OBSERVATION',
                workOrder: { id: 'wo-4', status: 'COMPLETED', progress: 'Repair Done – Testing' },
            },
            {
                ...sampleRequest,
                id: 'st-5',
                title: 'Partial Item',
                status: 'PARTIALLY_CLOSED',
                workOrder: { id: 'wo-5', status: 'IN_PROGRESS', progress: 'Spares Awaited' },
            },
            {
                ...sampleRequest,
                id: 'st-6',
                title: 'Closed Item',
                status: 'CLOSED',
                workOrder: { id: 'wo-6', status: 'COMPLETED', progress: 'Repair Done – Testing' },
            },
        ];
        mockRequestsState.total = 6;

        render(<RequestsPage />);

        expect(screen.queryByText('unassigned')).toBeNull();
        expect(screen.getByText('Repair in Progress')).toBeDefined();
        expect(screen.getByText('Spares Awaited')).toBeDefined();
        expect(screen.queryByText('Repair Done – Testing')).toBeNull();
    });

    it('displays Stage Movement History with timestamp and user inside the Stage modal', () => {
        mockRequestsState.items = [
            {
                ...sampleRequest,
                id: 'hist-req-1',
                title: 'Pump Vibration',
                status: 'TO_ALLOCATE',
                workOrder: null,
                stageHistory: [
                    {
                        id: 'h1',
                        fromStage: null,
                        toStage: 'TO_ACKNOWLEDGE',
                        changedByName: 'Jane Requester',
                        changedAt: '2026-04-10T09:00:00.000Z',
                    },
                    {
                        id: 'h2',
                        fromStage: 'TO_ACKNOWLEDGE',
                        toStage: 'TO_ALLOCATE',
                        changedByName: 'Alice Admin',
                        changedAt: '2026-04-10T09:15:00.000Z',
                    },
                ],
            },
        ];
        mockRequestsState.total = 1;

        render(<RequestsPage />);

        fireEvent.click(screen.getByRole('button', { name: 'To Allocate' }));

        expect(screen.getByText('Stage Movement History')).toBeDefined();
        expect(screen.getByText('Jane Requester')).toBeDefined();
        expect(screen.getByText('Alice Admin')).toBeDefined();
    });

    it('allows creating new filter options and filtering table fields in the Filters modal', () => {
        mockRequestsState.items = [
            {
                ...sampleRequest,
                id: 'req-filter-1',
                title: 'HVAC Unit 1 Overheating',
                department: { id: 'dept-1', name: 'Facilities' },
            },
            {
                ...sampleRequest,
                id: 'req-filter-2',
                title: 'Conveyor Belt Jam',
                department: { id: 'dept-2', name: 'Production' },
            },
        ];
        mockRequestsState.total = 2;

        render(<RequestsPage />);

        // 1. Open the Filters modal
        const filtersBtn = screen.getAllByRole('button').find(b => b.textContent?.trim() === 'Filters')!;
        fireEvent.click(filtersBtn);

        // 2. The Filters modal should be open and have the field creation input
        const createFieldInput = screen.getByPlaceholderText(/Create new filter option/i);
        expect(createFieldInput).toBeDefined();

        // 3. Create a new filter option: "Department"
        fireEvent.change(createFieldInput, { target: { value: 'Department' } });
        const addFieldBtn = screen.getByRole('button', { name: 'Add Field' });
        fireEvent.click(addFieldBtn);

        // 4. "Department" filter card should appear with its input
        const deptFilterInput = screen.getByPlaceholderText(/Filter by Department.../i);
        expect(deptFilterInput).toBeDefined();

        // 5. Type 'Facilities' into the Department filter
        fireEvent.change(deptFilterInput, { target: { value: 'Facilities' } });

        // 6. Table should now only show HVAC Unit 1 Overheating, not Conveyor Belt Jam
        expect(screen.getByText('HVAC Unit 1 Overheating')).toBeDefined();
        expect(screen.queryByText('Conveyor Belt Jam')).toBeNull();
    });

    it('renders admin-configured custom table head columns in the requests table and displays corresponding row values', () => {
        localStorage.setItem(
            'requests_custom_table_columns',
            JSON.stringify([{ id: 'col_department', label: 'Department' }])
        );

        mockRequestsState.items = [
            {
                ...sampleRequest,
                id: 'req-head-1',
                title: 'HVAC Airflow Loss',
                department: { id: 'd1', name: 'Facilities Maintenance' },
            },
        ];
        mockRequestsState.total = 1;

        render(<RequestsPage />);

        // Table header "Department" should be rendered
        expect(screen.getByText('Department')).toBeDefined();

        // Row should display the request's department value
        expect(screen.getByText('Facilities Maintenance')).toBeDefined();
    });

    it('allows drag-and-move to reorder table heads, updating table header positions and supporting reset', () => {
        render(<RequestsPage />);

        // 1. Initial header order check: Image at index 2, Asset at index 3
        let headers = screen
            .getAllByRole('columnheader')
            .map((th) => th.textContent?.trim() || '')
            .filter(Boolean);
        expect(headers[0]).toBe('Request');
        expect(headers[1]).toBe('Image');
        expect(headers[2]).toBe('Asset');

        // 2. Open Columns dropdown
        fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
        expect(screen.getByText('Drag and move to change column position')).toBeDefined();

        // 3. Find Asset and Image draggable rows in Columns popover
        const columnsPopover = screen.getByText('Table Columns').closest('.bg-card')!;
        const assetSpan = within(columnsPopover).getByText('Asset');
        const assetRow = assetSpan.closest('div[draggable="true"]')!;

        const imageSpan = within(columnsPopover).getByText('Image');
        const imageRow = imageSpan.closest('div[draggable="true"]')!;

        // Test moving Asset up using the accessibility Up button
        const assetMoveUpBtn = within(assetRow).getByTitle('Move column up');
        fireEvent.click(assetMoveUpBtn);

        // Header order should now have Asset before Image
        headers = screen
            .getAllByRole('columnheader')
            .map((th) => th.textContent?.trim() || '')
            .filter(Boolean);
        expect(headers[0]).toBe('Request');
        expect(headers[1]).toBe('Asset');
        expect(headers[2]).toBe('Image');

        // 4. Clicking Reset Order should restore default order
        const resetBtn = within(columnsPopover).getAllByRole('button', { name: /Reset Order/i })[0];
        fireEvent.click(resetBtn);

        headers = screen
            .getAllByRole('columnheader')
            .map((th) => th.textContent?.trim() || '')
            .filter(Boolean);
        expect(headers[0]).toBe('Request');
        expect(headers[1]).toBe('Image');
        expect(headers[2]).toBe('Asset');
    });

    it('allows adjusting frozen columns count dynamically from the columns popover and updates sticky styles', () => {
        render(<RequestsPage />);

        // 1. Initial default state: first 3 columns are frozen (Request, Image, Asset)
        let headerCells = screen.getAllByRole('columnheader');
        expect(headerCells[1].textContent).toBe('Request');
        expect(headerCells[1].className).toContain('sticky');
        expect(headerCells[2].textContent).toBe('Image');
        expect(headerCells[2].className).toContain('sticky');
        expect(headerCells[3].textContent).toBe('Asset');
        expect(headerCells[3].className).toContain('sticky');
        expect(headerCells[4].textContent).toBe('Condition');
        expect(headerCells[4].className).not.toContain('sticky');

        // 2. Open Columns popover
        fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
        expect(screen.getByText('Freeze on Scroll')).toBeDefined();

        // 3. Click "+" to freeze 4 columns (up to and including Condition)
        const incBtn = screen.getByRole('button', { name: /Freeze one more column/i });
        fireEvent.click(incBtn);

        headerCells = screen.getAllByRole('columnheader');
        expect(headerCells[4].textContent).toBe('Condition');
        expect(headerCells[4].className).toContain('sticky');
        expect(headerCells[4].className).toContain('left-[532px]');
        expect(headerCells[5].textContent).toBe('Stage');
        expect(headerCells[5].className).not.toContain('sticky');

        // 4. Click "-" twice to freeze only 2 columns (Request and Image)
        const decBtn = screen.getByRole('button', { name: /Freeze one fewer column/i });
        fireEvent.click(decBtn);
        fireEvent.click(decBtn);

        headerCells = screen.getAllByRole('columnheader');
        expect(headerCells[1].className).toContain('sticky');
        expect(headerCells[2].className).toContain('sticky');
        expect(headerCells[3].textContent).toBe('Asset');
        expect(headerCells[3].className).not.toContain('sticky');

        // 5. Test Reset to 3 button
        const resetFreezeBtn = screen.getByRole('button', { name: /Reset to 3/i });
        fireEvent.click(resetFreezeBtn);

        headerCells = screen.getAllByRole('columnheader');
        expect(headerCells[1].className).toContain('sticky');
        expect(headerCells[2].className).toContain('sticky');
        expect(headerCells[3].textContent).toBe('Asset');
        expect(headerCells[3].className).toContain('sticky');
    });

    it('sorts requests numerically by serial/requestNumber so 10000 sorts after 9999', () => {
        const req9999 = {
            ...sampleRequest,
            id: 'req-9999',
            title: 'Issue 9999',
            requestNumber: 'PROD/9999',
            serial: 9999,
        };
        const req10000 = {
            ...sampleRequest,
            id: 'req-10000',
            title: 'Issue 10000',
            requestNumber: 'PROD/10000',
            serial: 10000,
        };

        mockRequestsState.items = [req10000, req9999];
        mockRequestsState.total = 2;

        render(<RequestsPage />);

        // Open Sort dropdown and select Request No.
        fireEvent.click(screen.getByRole('button', { name: /Sort/i }));
        fireEvent.click(screen.getByText('Request No.'));

        // Switch to Ascending (A → Z)
        fireEvent.click(screen.getByRole('button', { name: /Sort/i }));
        fireEvent.click(screen.getByText('A → Z'));

        const rowTitles = screen.getAllByText(/Issue (9999|10000)/).map(el => el.textContent);
        expect(rowTitles).toEqual(['Issue 9999', 'Issue 10000']);
    });

    it('ensures requester department is automatic and read-only without maintenance selection dropdown', () => {
        mockAssetDetailState.data = {
            id: 'asset-1',
            name: 'Injection Moulding 01',
            locationId: 'loc-1',
        };

        render(<RequestsPage />);
        fireEvent.click(screen.getByRole('button', { name: /Raise a Request/i }));

        // Before asset: no department
        expect(screen.queryByTestId('requester-department-display')).toBeNull();

        // Select asset: automatic read-only department appears
        const assetSelect = screen.getByLabelText(/Asset \*/i);
        fireEvent.change(assetSelect, { target: { value: 'asset-1' } });

        const deptDisplay = screen.getByTestId('requester-department-display');
        expect(deptDisplay).toBeDefined();
        expect(screen.queryByRole('combobox', { name: /Department/i })).toBeNull();
        // Priority is also removed from requester create form
        expect(screen.queryByLabelText(/Priority/i)).toBeNull();
    });

    it('defaults the board to Open requests only, excluding Closed and Cancelled', () => {
        mockRequestsState.items = [
            { ...sampleRequest, id: 'req-open-1', status: 'TO_ACKNOWLEDGE', title: 'Live Boiler Check' },
            { ...sampleRequest, id: 'req-open-2', status: 'ALLOCATED', title: 'Active Motor Fix' },
            { ...sampleRequest, id: 'req-closed-1', status: 'CLOSED', title: 'Finished Historical Audit' },
            { ...sampleRequest, id: 'req-cancelled-1', status: 'CANCELLED', title: 'Cancelled Misreport' },
        ];
        mockRequestsState.total = 4;

        render(<RequestsPage />);

        // By default on Open scope: shows open requests only
        expect(screen.getByText('Live Boiler Check')).toBeDefined();
        expect(screen.getByText('Active Motor Fix')).toBeDefined();
        expect(screen.queryByText('Finished Historical Audit')).toBeNull();
        expect(screen.queryByText('Cancelled Misreport')).toBeNull();
    });

    it('allows switching to Closed to pull history and All to view all requests', () => {
        mockRequestsState.items = [
            { ...sampleRequest, id: 'req-open-1', status: 'TO_ACKNOWLEDGE', title: 'Live Boiler Check' },
            { ...sampleRequest, id: 'req-open-2', status: 'ALLOCATED', title: 'Active Motor Fix' },
            { ...sampleRequest, id: 'req-closed-1', status: 'CLOSED', title: 'Finished Historical Audit' },
            { ...sampleRequest, id: 'req-cancelled-1', status: 'CANCELLED', title: 'Cancelled Misreport' },
        ];
        mockRequestsState.total = 4;

        render(<RequestsPage />);

        // Switch to Closed scope
        fireEvent.click(screen.getByRole('tab', { name: /Closed/i }));
        expect(screen.queryByText('Live Boiler Check')).toBeNull();
        expect(screen.queryByText('Active Motor Fix')).toBeNull();
        expect(screen.getByText('Finished Historical Audit')).toBeDefined();
        expect(screen.getByText('Cancelled Misreport')).toBeDefined();

        // Switch to All scope
        fireEvent.click(screen.getByRole('tab', { name: /All/i }));
        expect(screen.getByText('Live Boiler Check')).toBeDefined();
        expect(screen.getByText('Active Motor Fix')).toBeDefined();
        expect(screen.getByText('Finished Historical Audit')).toBeDefined();
        expect(screen.getByText('Cancelled Misreport')).toBeDefined();
    });

    it('allows picking any column from the column list to use as a filter on the board', () => {
        mockRequestsState.items = [
            { ...sampleRequest, id: 'req-open-1', status: 'TO_ACKNOWLEDGE', title: 'Conveyor Jam', description: 'Belt stopped' },
            { ...sampleRequest, id: 'req-open-2', status: 'ALLOCATED', title: 'Pump Leak', description: 'Gasket worn' },
        ];
        mockRequestsState.total = 2;

        render(<RequestsPage />);

        // Open + Add Filter column picker
        fireEvent.click(screen.getByRole('button', { name: /Add Filter/i }));
        expect(screen.getByText('Filter by Column')).toBeDefined();

        // Pick 'Description' column from the column list
        const descriptionCheckbox = screen.getByLabelText(/Description/i);
        fireEvent.click(descriptionCheckbox);

        // A Description filter input appears on the filter bar
        const descFilterInput = screen.getByPlaceholderText('Filter Description...');
        expect(descFilterInput).toBeDefined();

        // Typing into Description filter filters table rows
        fireEvent.change(descFilterInput, { target: { value: 'Belt' } });
        expect(screen.getByText('Conveyor Jam')).toBeDefined();
        expect(screen.queryByText('Pump Leak')).toBeNull();

        // Reset Filters clears all active filters
        fireEvent.click(screen.getByText('Reset Filters'));
        expect(screen.getByText('Conveyor Jam')).toBeDefined();
        expect(screen.getByText('Pump Leak')).toBeDefined();
    });

    it('pre-fills priority to High when requester picks Breakdown or Unsafe without exposing Priority select', () => {
        render(<RequestsPage />);

        fireEvent.click(screen.getByRole('button', { name: /Raise a Request/i }));

        // Select Breakdown condition
        const conditionTrigger = screen.getByLabelText('Condition');
        fireEvent.click(conditionTrigger);

        const listbox = screen.getByRole('listbox');
        fireEvent.click(within(listbox).getByRole('option', { name: /Breakdown/i }));

        // Requesters do not select priority; field is removed
        expect(screen.queryByLabelText(/Priority/i)).toBeNull();
        expect(conditionTrigger.textContent).toContain('Breakdown');
    });

    it('at RESOLVED provides Accept -> Closed (dark green) and Not Satisfied (remark mandatory) -> back to Allocated for requester', () => {
        mockRequestsState.items = [
            {
                ...sampleRequest,
                id: 'res-req-1',
                title: 'Compressor Repair',
                status: 'RESOLVED',
                workOrderId: 'wo-1',
                requesterId: 'user-1',
                requester: {
                    userId: 'user-1',
                    user: { id: 'user-1', name: 'Admin User', email: 'admin@example.com' },
                },
            },
        ];
        mockRequestsState.total = 1;

        render(<RequestsPage />);

        // Open details modal
        fireEvent.click(screen.getByText('Compressor Repair'));

        // Requester sees Accept & Close button
        const acceptBtn = screen.getByRole('button', { name: /Accept & Close/i });
        expect(acceptBtn).toBeDefined();

        // Requester sees Not Satisfied button
        const notSatisfiedBtn = screen.getByRole('button', { name: /Not Satisfied/i });
        expect(notSatisfiedBtn).toBeDefined();

        // Clicking Not Satisfied opens mandatory remark input
        fireEvent.click(notSatisfiedBtn);
        const remarkInput = screen.getByPlaceholderText(/Describe what is still open or unsatisfactory/i);
        expect(remarkInput).toBeDefined();

        // Submit button is disabled when remark is empty
        const submitReturnBtn = screen.getByRole('button', { name: /Return to Allocated/i });
        expect((submitReturnBtn as HTMLButtonElement).disabled).toBe(true);

        // Enter mandatory remark and submit button becomes enabled
        fireEvent.change(remarkInput, { target: { value: 'Still overheating above 90C' } });
        expect((submitReturnBtn as HTMLButtonElement).disabled).toBe(false);
    });

    it('does not allow non-requester Admin to close request created by another user, displaying Resolved - Awaiting Requester Acceptance banner', () => {
        mockRequestsState.items = [
            {
                ...sampleRequest,
                id: 'res-req-other',
                title: 'Machine Noise Complaint',
                status: 'RESOLVED',
                workOrderId: 'wo-2',
                requesterId: 'other-user-org-id',
                requester: {
                    userId: 'other-user-id',
                    user: { id: 'other-user-id', name: 'Alias', email: 'alias@example.com' },
                },
            },
        ];
        mockRequestsState.total = 1;

        render(<RequestsPage />);

        // Open details modal
        fireEvent.click(screen.getByText('Machine Noise Complaint'));

        // Non-requester Admin should NOT see Accept & Close or Not Satisfied
        expect(screen.queryByRole('button', { name: /Accept & Close/i })).toBeNull();
        expect(screen.queryByRole('button', { name: /Not Satisfied/i })).toBeNull();

        // Non-requester Admin should see the Awaiting Requester Acceptance banner
        expect(screen.getByText(/Resolved — Awaiting Requester Acceptance/i)).toBeDefined();
    });

    it('allows Admin to click Mark as Resolved on Allocated request', () => {
        mockRequestsState.items = [
            {
                ...sampleRequest,
                id: 'alloc-req-1',
                title: 'Motor Overhaul',
                status: 'ALLOCATED',
                workOrderId: 'wo-2',
            },
        ];
        mockRequestsState.total = 1;

        render(<RequestsPage />);

        // Open details modal
        fireEvent.click(screen.getByText('Motor Overhaul'));

        // Admin sees "Mark as Resolved" quick action
        const resolveBtn = screen.getByRole('button', { name: /Mark as Resolved/i });
        expect(resolveBtn).toBeDefined();
    });

    it('under Phase 1 supports moving request to Under Observation and then to Resolved by hand with no timer', () => {
        mockRequestsState.items = [
            {
                ...sampleRequest,
                id: 'obs-req-1',
                title: 'Extruder Calibration',
                status: 'ALLOCATED',
                workOrderId: 'wo-obs-1',
            },
        ];
        mockRequestsState.total = 1;

        const { unmount } = render(<RequestsPage />);
        fireEvent.click(screen.getByText('Extruder Calibration'));

        // 1. Admin sees "Mark Under Observation" quick action on Allocated request
        const underObsBtn = screen.getByRole('button', { name: /Mark Under Observation/i });
        expect(underObsBtn).toBeDefined();

        unmount();

        // 2. Now render request in UNDER_OBSERVATION stage
        mockRequestsState.items = [
            {
                ...sampleRequest,
                id: 'obs-req-1',
                title: 'Extruder Calibration',
                status: 'UNDER_OBSERVATION',
                underObservationAt: '2026-11-12T14:00:00.000Z',
                workOrderId: 'wo-obs-1',
            },
        ];
        render(<RequestsPage />);
        fireEvent.click(screen.getByText('Extruder Calibration'));

        // 3. Verifies Phase 1 manual observation banner is present
        expect(screen.getByText(/Under Observation — Repaired and running/i)).toBeDefined();
        expect(screen.getByText(/Phase 1: Watched by team. Admin moves to Resolved by hand when observation is complete; no automated timer/i)).toBeDefined();

        // 4. Verifies manual progression buttons: Mark as Resolved and Return to Allocated
        const resolveButtons = screen.getAllByRole('button', { name: /Mark as Resolved/i });
        expect(resolveButtons.length).toBeGreaterThan(0);
        expect(screen.getByRole('button', { name: /Return to Allocated/i })).toBeDefined();
    });

    it('at CLOSED does not allow reopening and shows Closed notice with Raise Repeat Request action', () => {
        mockRequestsState.items = [
            {
                ...sampleRequest,
                id: 'closed-req-1',
                requestNumber: 'REQ-GENR-2026-00001',
                title: 'Conveyor Jam',
                status: 'CLOSED',
                closedAt: new Date().toISOString(),
            },
        ];
        mockRequestsState.total = 1;

        render(<RequestsPage />);

        // Switch to Closed scope tab so closed request is visible on board
        fireEvent.click(screen.getByRole('tab', { name: /Closed/i }));

        // Open details modal
        fireEvent.click(screen.getByText('Conveyor Jam'));

        // Shows Closed (Final Close) notice
        expect(screen.getByText(/Request Closed \(Final Close\)/i)).toBeDefined();
        expect(screen.getByText(/A closed request is finalized and never reopened/i)).toBeDefined();

        // Has "Raise Repeat Request" action button
        const repeatBtn = screen.getByRole('button', { name: /Raise Repeat Request/i });
        expect(repeatBtn).toBeDefined();

        // Clicking "Raise Repeat Request" opens Create Request with prefilled related request
        fireEvent.click(repeatBtn);
        const relatedInput = screen.getByPlaceholderText(/Has this happened before/i) as HTMLInputElement;
        expect(relatedInput.value).toBe('REQ-GENR-2026-00001');
    });

    it('displays Related Request column and allows linking previous request on new request', () => {
        mockRequestsState.items = [
            {
                ...sampleRequest,
                id: 'repeat-req-2',
                requestNumber: 'REQ-GENR-2026-00002',
                title: 'Conveyor Jam Again',
                status: 'TO_ACKNOWLEDGE',
                relatedRequestNumber: 'REQ-GENR-2026-00001',
            },
        ];
        mockRequestsState.total = 1;

        render(<RequestsPage />);

        // Related request button is visible in table
        expect(screen.getByText(/Repeat:/i)).toBeDefined();
        expect(screen.getByText('REQ-GENR-2026-00001')).toBeDefined();
    });

    it('filters requests by Period on Raised On using calendar From - To date inputs', () => {
        localStorage.removeItem('requests_visible_filter_columns');
        mockRequestsState.items = [
            {
                ...sampleRequest,
                id: 'req-oct',
                title: 'October Request',
                status: 'TO_ACKNOWLEDGE',
                createdAt: '2026-10-15T10:00:00Z',
            },
            {
                ...sampleRequest,
                id: 'req-nov',
                title: 'November Request',
                status: 'TO_ACKNOWLEDGE',
                createdAt: '2026-11-10T14:00:00Z',
            },
        ];
        mockRequestsState.total = 2;

        render(<RequestsPage />);

        // Both are visible initially
        expect(screen.getByText('October Request')).toBeDefined();
        expect(screen.getByText('November Request')).toBeDefined();

        // Open Period filter
        const periodBtn = screen.getByRole('button', { name: /^Period/i });
        fireEvent.click(periodBtn);

        // Fill From date to November 1st, 2026
        const fromInput = screen.getByLabelText(/Filter period from date/i);
        fireEvent.change(fromInput, { target: { value: '2026-11-01' } });

        // October request is filtered out, November request remains
        expect(screen.queryByText('October Request')).toBeNull();
        expect(screen.getByText('November Request')).toBeDefined();

        // Reset Filters restores both
        fireEvent.click(screen.getByText('Reset Filters'));
        expect(screen.getByText('October Request')).toBeDefined();
        expect(screen.getByText('November Request')).toBeDefined();
    });
});
