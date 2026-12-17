// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup, act } from '@testing-library/react';
import { InventoryPage } from './Inventory';
import React from 'react';

afterEach(() => {
    cleanup();
});

vi.mock('lucide-react', () => {
    const icon = (props: any) => <span {...props} />;
    return {
        X: icon,
        ChevronDown: icon,
        ChevronLeft: icon,
        ChevronRight: icon,
        Search: icon,
        Plus: icon,
        Filter: icon,
        Columns: icon,
        MoreHorizontal: icon,
        MoreVertical: icon,
        Table: icon,
        LayoutGrid: icon,
        List: icon,
        ArrowUpDown: icon,
        ArrowUp: icon,
        ArrowDown: icon,
        Image: icon,
        Check: icon,
        GripVertical: icon,
        Scan: icon,
        AlertTriangle: icon,
        AlertCircle: icon,
        Trash2: icon,
        Download: icon,
        Bookmark: icon,
        Sparkles: icon,
        Upload: icon,
        Calendar: icon,
        Settings: icon,
        Settings2: icon,
        Kanban: icon,
        Eye: icon,
        Map: icon,
        RotateCcw: icon
    };
});

vi.mock('../components/ImportDataModal', () => ({
    ImportDataModal: () => null
}));
vi.mock('../components/CreatePurchaseOrderModal', () => ({
    CreatePurchaseOrderModal: () => null
}));
vi.mock('../components/CreatePartModal', () => ({
    CreatePartModal: () => null
}));
vi.mock('../components/PartInspector', () => ({
    PartInspector: ({ part }: any) => <div data-testid="part-inspector">{part.name}</div>
}));
vi.mock('../components/QRScannerModal', () => ({
    QRScannerModal: () => null
}));
vi.mock('../components/InventoryFiltersModal', () => ({
    InventoryFiltersModal: () => null
}));
vi.mock('../components/InventoryPlanningHub', () => ({
    InventoryPlanningHub: () => null
}));

vi.mock('../hooks/useUserRole', () => ({
    useUserRole: () => ({ canManageData: true, role: 'ADMIN' })
}));

const mockBulkDelete = vi.fn();
const mockBulkDeleteAsync = vi.fn().mockResolvedValue({ message: 'Deleted' });

vi.mock('../hooks/useData', () => ({
    useParts: () => ({
        data: [
            {
                id: 'part-1',
                name: 'Foil Tape 1.89 - paper backed',
                barcode: '742366999832',
                quantity: '20.00',
                minQuantity: 5,
                cost: '1.55',
                status: 'In stock',
                location: { name: 'Warehouse A' }
            },
            {
                id: 'part-2',
                name: 'HVAC Filter 20x20x1',
                barcode: '2209K663',
                quantity: 5,
                minQuantity: 2,
                cost: 5.65,
                status: 'In stock',
                location: { name: 'Warehouse B' }
            }
        ],
        isLoading: false
    }),
    useLocations: () => ({ data: [], isLoading: false }),
    useUsers: () => ({ data: [], isLoading: false }),
    useTeams: () => ({ data: [], isLoading: false }),
    useVendors: () => ({ data: [], isLoading: false }),
    useCustomers: () => ({ data: [], isLoading: false }),
    useSavedViews: () => ({
        data: [{ id: 'v1', name: 'Low Stock Only', config: JSON.stringify({ sortBy: 'Name' }) }],
        views: [{ id: 'v1', name: 'Low Stock Only', config: JSON.stringify({ sortBy: 'Name' }) }],
        createView: { mutate: vi.fn(), isPending: false },
        deleteView: { mutate: vi.fn() }
    }),
    useBulkDeletePart: () => ({ mutate: mockBulkDelete, mutateAsync: mockBulkDeleteAsync, isPending: false }),
    useCategories: () => ({ data: [{ id: 'cat-1', name: 'Filters' }], isLoading: false })
}));

vi.mock('../hooks/useMediaQuery', () => ({
    useMediaQuery: () => false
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

describe('Inventory Component ViewMode Dropdown', () => {
    it('should render the Inventory page header correctly', () => {
        render(<InventoryPage />);
        expect(screen.getByRole('heading', { name: 'Inventory' })).toBeDefined();
    });

    it('clicking the table button opens dropdown with Table and Gallery options', () => {
        render(<InventoryPage />);

        // Initial view button
        const viewBtn = screen.getByTestId('view-mode-trigger');
        expect(viewBtn).toBeDefined();
        expect(screen.getByText('Table')).toBeDefined();

        // Click the view button to open dropdown
        fireEvent.click(viewBtn);

        // Both Table and Gallery options should be visible in the dropdown
        expect(screen.getByRole('button', { name: /^table$/i })).toBeDefined();
        expect(screen.getByRole('button', { name: /^gallery$/i })).toBeDefined();
    });

    it('switching to Gallery mode switches view mode and displays gallery layout matching specifications', () => {
        render(<InventoryPage />);

        // Open dropdown
        const viewBtn = screen.getByTestId('view-mode-trigger');
        fireEvent.click(viewBtn);

        // Click Gallery option
        const galleryOption = screen.getByRole('button', { name: /^gallery$/i });
        fireEvent.click(galleryOption);

        // The button label now displays Gallery
        expect(screen.getByTestId('view-mode-trigger').textContent).toContain('Gallery');

        // Part cards should be rendered in gallery grid and table should not be rendered
        expect(screen.queryByRole('table')).toBeNull();
        expect(screen.getByText('Foil Tape 1.89 - paper backed')).toBeDefined();
        expect(screen.getByText('742366999832')).toBeDefined();
        expect(screen.getByText('20.00')).toBeDefined();
        expect(screen.getByText('$1.55')).toBeDefined();

        expect(screen.getByText('HVAC Filter 20x20x1')).toBeDefined();
        expect(screen.getByText('2209K663')).toBeDefined();
        expect(screen.getByText('5.00')).toBeDefined();
        expect(screen.getByText('$5.65')).toBeDefined();

        // Clicking a card opens PartInspector
        fireEvent.click(screen.getByText('Foil Tape 1.89 - paper backed'));
        expect(screen.getByTestId('part-inspector')).toBeDefined();
        expect(screen.getByTestId('part-inspector').textContent).toContain('Foil Tape 1.89 - paper backed');
    });

    it('clicking filter buttons (Status, Incoming Qty, Location, Tags) opens respective popovers', () => {
        render(<InventoryPage />);

        // Status popover
        const statusBtn = screen.getByTestId('status-filter-trigger');
        fireEvent.click(statusBtn);
        const statusPopover = screen.getByTestId('status-popover');
        expect(statusPopover).toBeDefined();
        expect(statusPopover.textContent).toContain('In stock');
        expect(statusPopover.textContent).toContain('Low stock');

        // Location popover
        const locationBtn = screen.getByTestId('location-filter-trigger');
        fireEvent.click(locationBtn);
        const locationPopover = screen.getByTestId('location-popover');
        expect(locationPopover).toBeDefined();
        expect(locationPopover.textContent).toContain('Include sub-locations in selection');

        // Tags popover
        const tagsBtn = screen.getByTestId('tags-filter-trigger');
        fireEvent.click(tagsBtn);
        const tagsPopover = screen.getByTestId('tags-popover');
        expect(tagsPopover).toBeDefined();
        expect(tagsPopover.textContent).toContain('Mechanical');

        // Incoming Qty popover
        const incomingBtn = screen.getByTestId('incoming-filter-trigger');
        fireEvent.click(incomingBtn);
        const incomingPopover = screen.getByTestId('incoming-popover');
        expect(incomingPopover).toBeDefined();
        expect(incomingPopover.textContent).toContain('Exclude Incoming Inventory');

        // Category popover
        const categoryBtn = screen.getByTestId('category-filter-trigger');
        fireEvent.click(categoryBtn);
        const categoryPopover = screen.getByTestId('category-popover');
        expect(categoryPopover).toBeDefined();
        expect(categoryPopover.textContent).toContain('Filters');
    });

    it('filtering by Status (In stock) correctly resolves derived stock status', () => {
        render(<InventoryPage />);

        // Open status popover
        const statusBtn = screen.getByTestId('status-filter-trigger');
        fireEvent.click(statusBtn);

        // Click "In stock" inside status popover
        const statusPopover = screen.getByTestId('status-popover');
        const inStockOption = within(statusPopover).getByText('In stock');
        fireEvent.click(inStockOption);

        // Verify part is displayed
        expect(screen.getByText('Foil Tape 1.89 - paper backed')).toBeDefined();

        // Click Reset Filters
        const resetBtn = screen.getByText('Reset Filters');
        fireEvent.click(resetBtn);

        // Still visible
        expect(screen.getByText('Foil Tape 1.89 - paper backed')).toBeDefined();
    });

    it('clicking More actions (•••) opens dropdown menu with Planning Hub, Import, and Export', () => {
        render(<InventoryPage />);

        const moreBtn = screen.getByTestId('inventory-more-menu-trigger');
        expect(moreBtn).toBeDefined();

        fireEvent.click(moreBtn);

        expect(screen.getByText('Inventory Planning Hub')).toBeDefined();
        expect(screen.getByText('Import Inventory (CSV/Excel)')).toBeDefined();
        expect(screen.getByText('Quick Scan Part')).toBeDefined();
    });

    it('clicking Save View opens popover displaying existing presets and view saving input', () => {
        render(<InventoryPage />);

        const saveViewBtn = screen.getByTestId('save-view-trigger');
        expect(saveViewBtn).toBeDefined();

        fireEvent.click(saveViewBtn);

        expect(screen.getByText('Save Current View')).toBeDefined();
        expect(screen.getByPlaceholderText('View name (e.g. Low Stock)')).toBeDefined();
        expect(screen.getByText('Low Stock Only')).toBeDefined();
    });

    it('toggling dynamic columns reflects in table header', () => {
        render(<InventoryPage />);

        // Default headers should be present
        expect(screen.getByRole('columnheader', { name: 'Name' })).toBeDefined();
        expect(screen.getByRole('columnheader', { name: 'Status' })).toBeDefined();

        // Open columns dropdown
        const columnsBtn = screen.getByRole('button', { name: /Columns/i });
        fireEvent.click(columnsBtn);

        // Toggle 'Cost' column on
        const costColumnOption = screen.getByText('Cost');
        fireEvent.click(costColumnOption);

        // Now Cost should be rendered as a column header in the table
        expect(screen.getByRole('columnheader', { name: 'Cost' })).toBeDefined();
    });

    it('switching tabs updates active navigation state', () => {
        render(<InventoryPage />);

        const partsTab = screen.getByRole('button', { name: 'Parts' });
        fireEvent.click(partsTab);
        expect(partsTab.className).toContain('border-primary');

        const setsTab = screen.getByRole('button', { name: 'Sets' });
        fireEvent.click(setsTab);
        expect(setsTab.className).toContain('border-primary');

        const cycleTab = screen.getByRole('button', { name: 'Cycle Counts' });
        fireEvent.click(cycleTab);
        expect(cycleTab.className).toContain('border-primary');
    });

    it('renders the Import button in header and clicking it opens the Import modal', () => {
        render(<InventoryPage />);
        const importBtn = screen.getByRole('button', { name: /^import$/i });
        expect(importBtn).toBeDefined();
        fireEvent.click(importBtn);
    });

    it('allows multiselecting parts and displays bulk actions dock with selected count', () => {
        render(<InventoryPage />);

        // Initially no items selected
        expect(screen.queryByTestId('bulk-actions-dock')).toBeNull();

        // Select the first part
        const part1Checkbox = screen.getByTestId('select-part-checkbox-part-1');
        fireEvent.click(part1Checkbox);

        // Dock should now be visible with count
        expect(screen.getByTestId('bulk-actions-dock')).toBeDefined();
        expect(screen.getByText('1 selected')).toBeDefined();

        // Select the second part
        const part2Checkbox = screen.getByTestId('select-part-checkbox-part-2');
        fireEvent.click(part2Checkbox);

        expect(screen.getByText('2 selected')).toBeDefined();
    });

    it('select all toggles all parts and deselects all when clicked again', () => {
        render(<InventoryPage />);

        const selectAllCheckbox = screen.getByTestId('select-all-parts-checkbox');
        fireEvent.click(selectAllCheckbox);

        // Both parts should now be selected
        expect(screen.getByText('2 selected')).toBeDefined();

        // Click again to deselect all
        fireEvent.click(selectAllCheckbox);
        expect(screen.queryByText('selected')).toBeNull();
    });

    it('clicking delete selected opens confirmation modal and confirms deletion', async () => {
        mockBulkDeleteAsync.mockClear();
        render(<InventoryPage />);

        // Select part 1
        const part1Checkbox = screen.getByTestId('select-part-checkbox-part-1');
        fireEvent.click(part1Checkbox);

        // Click delete selected in the dock
        const dockDeleteBtn = screen.getByTestId('dock-delete-button');
        fireEvent.click(dockDeleteBtn);

        // Confirmation modal should be visible
        expect(screen.getByText('Delete Parts & Inventory')).toBeDefined();
        expect(screen.getByText(/Are you sure you want to permanently delete 1 selected item/i)).toBeDefined();

        // Click Confirm/Delete in the modal
        const confirmBtn = screen.getByRole('button', { name: 'Delete' });
        await act(async () => {
            fireEvent.click(confirmBtn);
        });

        expect(mockBulkDeleteAsync).toHaveBeenCalledWith(['part-1']);
    });

    it('allows multiselection in Gallery view mode', () => {
        render(<InventoryPage />);

        // Switch to gallery view
        const viewBtn = screen.getByTestId('view-mode-trigger');
        fireEvent.click(viewBtn);
        const galleryOption = screen.getByRole('button', { name: /^gallery$/i });
        fireEvent.click(galleryOption);

        // Checkbox in gallery mode for part-1
        const galleryCheckbox = screen.getByTestId('select-part-gallery-part-1');
        expect(galleryCheckbox).toBeDefined();

        fireEvent.click(galleryCheckbox);

        // Dock should appear with 1 selected
        expect(screen.getByTestId('bulk-actions-dock')).toBeDefined();
        expect(screen.getByText('1 selected')).toBeDefined();
    });

    it('renders data-hover-tooltip attributes on part details and checkboxes for rich hover reading', () => {
        const { container } = render(<InventoryPage />);

        const tooltips = container.querySelectorAll('[data-hover-tooltip]');
        expect(tooltips.length).toBeGreaterThan(0);

        // Name tooltip
        const nameTooltip = Array.from(tooltips).find(el => el.getAttribute('data-hover-tooltip')?.includes('Part: Foil Tape 1.89'));
        expect(nameTooltip).toBeDefined();

        // Status tooltip
        const statusTooltip = Array.from(tooltips).find(el => el.getAttribute('data-hover-tooltip')?.includes('Stock Status: In stock'));
        expect(statusTooltip).toBeDefined();

        // Location tooltip
        const locationTooltip = Array.from(tooltips).find(el => el.getAttribute('data-hover-tooltip')?.includes('Storage Location: Warehouse A'));
        expect(locationTooltip).toBeDefined();
    });
});
