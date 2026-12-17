import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { PurchaseOrdersPage } from './PurchaseOrders';
import React from 'react';

const mockBulkDelete = vi.fn();
const mockBulkDeleteAsync = vi.fn().mockResolvedValue({ message: 'Deleted' });

const mockOrders = [
    {
        id: 'po-1',
        title: 'Restock: McMaster-Carr',
        number: 'PO-33827',
        status: 'ORDERED',
        totalCost: 2,
        createdAt: '2026-11-02T10:00:00Z',
        expectedDeliveryDate: '2026-11-18T10:00:00Z',
        vendor: { name: 'detron' },
        items: [{ id: 'item-1', quantity: 10 }],
        tags: ['urgent']
    },
    {
        id: 'po-2',
        title: 'Fasteners Batch',
        number: 'PO-33828',
        status: 'DRAFT',
        totalCost: 150,
        createdAt: '2026-11-03T10:00:00Z',
        expectedDeliveryDate: '2026-11-20T10:00:00Z',
        vendor: { name: 'Grainger' },
        items: [{ id: 'item-2', quantity: 50 }],
        tags: []
    }
];

vi.mock('lucide-react', () => {
    const icon = (props: any) => <span {...props} />;
    return {
        Filter: () => <span data-testid="icon-filter" />,
        Plus: icon,
        Search: icon,
        ChevronLeft: icon,
        ChevronRight: icon,
        ChevronDown: icon,
        LayoutGrid: icon,
        List: icon,
        MoreVertical: icon,
        MoreHorizontal: icon,
        Calendar: icon,
        Settings: icon,
        Eye: icon,
        ArrowUp: icon,
        ArrowDown: icon,
        ArrowUpDown: icon,
        AlertCircle: icon,
        AlertTriangle: icon,
        Map: icon,
        Download: icon,
        ShoppingBag: icon,
        Check: icon,
        X: icon,
        Hash: icon,
        Tag: () => <span data-testid="icon-tag" />,
        CheckCircle2: () => <span data-testid="icon-status" />,
        RotateCcw: () => <span data-testid="icon-rotate-ccw" />,
        Bookmark: () => <span data-testid="icon-bookmark" />,
        Trash2: icon,
        ShieldAlert: icon
    };
});

vi.mock('../hooks/useData', () => ({
    usePurchaseOrders: () => ({ data: mockOrders, isLoading: false }),
    useBulkDeletePurchaseOrders: () => ({ mutate: mockBulkDelete, mutateAsync: mockBulkDeleteAsync, isPending: false }),
    useVendors: () => ({ data: [], isLoading: false }),
    useParts: () => ({ data: [], isLoading: false }),
    useUsers: () => ({ data: [], isLoading: false }),
    useSavedViews: () => ({ data: [], createView: vi.fn(), deleteView: vi.fn() })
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

describe('Purchase Orders Component', () => {
    it('should render the Purchase Orders page header correctly', () => {
        render(<PurchaseOrdersPage />);
        expect(screen.getByText('Purchase Orders')).toBeDefined();
    });

    it('should render colored action and filter buttons with icons', () => {
        render(<PurchaseOrdersPage />);
        
        // Save View button with icon
        expect(screen.getByText('Save View')).toBeDefined();
        expect(screen.getByTestId('icon-bookmark')).toBeDefined();
        
        // Filters button with icon
        expect(screen.getByText('Filters')).toBeDefined();
        expect(screen.getByTestId('icon-filter')).toBeDefined();
        
        // Tags button with icon
        expect(screen.getByRole('button', { name: /Tags/ })).toBeDefined();
        expect(screen.getByTestId('icon-tag')).toBeDefined();
        
        // Status button with icon
        expect(screen.getByRole('button', { name: /Status/ })).toBeDefined();
        expect(screen.getByTestId('icon-status')).toBeDefined();
        
        // Reset Filters badge button with rotate icon
        expect(screen.getByText('Reset Filters')).toBeDefined();
        expect(screen.getByTestId('icon-rotate-ccw')).toBeDefined();
    });

    it('should render table header with global brand color', () => {
        const { container } = render(<PurchaseOrdersPage />);
        
        const thead = container.querySelector('thead');
        expect(thead).toBeDefined();
        expect(thead?.className).toContain('bg-primary');
        expect(thead?.className).toContain('text-white');
        
        // Table columns
        expect(screen.getByText('Title')).toBeDefined();
        expect(screen.getByText('PO Number')).toBeDefined();
    });

    it('allows multiselecting purchase orders and displays bulk actions dock with selected count', () => {
        render(<PurchaseOrdersPage />);

        // Initially no items selected
        expect(screen.queryByTestId('bulk-actions-dock')).toBeNull();

        // Select the first PO
        const po1Checkbox = screen.getByTestId('select-po-checkbox-po-1');
        fireEvent.click(po1Checkbox);

        // Dock should now be visible with count
        expect(screen.getByTestId('bulk-actions-dock')).toBeDefined();
        expect(screen.getByText('1 selected')).toBeDefined();

        // Select the second PO
        const po2Checkbox = screen.getByTestId('select-po-checkbox-po-2');
        fireEvent.click(po2Checkbox);

        expect(screen.getByText('2 selected')).toBeDefined();
    });

    it('select all toggles all purchase orders and deselects all when clicked again', () => {
        render(<PurchaseOrdersPage />);

        const selectAllCheckbox = screen.getByTestId('select-all-po-checkbox');
        fireEvent.click(selectAllCheckbox);

        // Both POs should now be selected
        expect(screen.getByText('2 selected')).toBeDefined();

        // Click again to deselect all
        fireEvent.click(selectAllCheckbox);
        expect(screen.queryByText('selected')).toBeNull();
    });

    it('clicking delete selected opens confirmation modal and confirms deletion', async () => {
        mockBulkDeleteAsync.mockClear();
        render(<PurchaseOrdersPage />);

        // Select PO 1
        const po1Checkbox = screen.getByTestId('select-po-checkbox-po-1');
        fireEvent.click(po1Checkbox);

        // Click delete selected in the dock
        const dockDeleteBtn = screen.getByTestId('dock-delete-button');
        fireEvent.click(dockDeleteBtn);

        // Confirmation modal should be visible
        expect(screen.getByText('Delete Purchase Orders')).toBeDefined();
        expect(screen.getByText(/Are you sure you want to permanently delete 1 selected purchase order/i)).toBeDefined();

        // Click Confirm/Delete in the modal
        const confirmBtn = screen.getByRole('button', { name: 'Delete' });
        await act(async () => {
            fireEvent.click(confirmBtn);
        });

        expect(mockBulkDeleteAsync).toHaveBeenCalledWith(['po-1']);
    });

    it('renders data-hover-tooltip attributes across table cells and checkboxes for rich hover reading', () => {
        const { container } = render(<PurchaseOrdersPage />);

        const tooltips = container.querySelectorAll('[data-hover-tooltip]');
        expect(tooltips.length).toBeGreaterThan(0);

        // Title tooltip
        const titleTooltip = Array.from(tooltips).find(el => el.getAttribute('data-hover-tooltip')?.includes('Purchase Order: Restock: McMaster-Carr'));
        expect(titleTooltip).toBeDefined();

        // PO Number tooltip
        const poNumTooltip = Array.from(tooltips).find(el => el.getAttribute('data-hover-tooltip')?.includes('Purchase Order Number: PO-33827'));
        expect(poNumTooltip).toBeDefined();

        // Status tooltip
        const statusTooltip = Array.from(tooltips).find(el => el.getAttribute('data-hover-tooltip')?.includes('PO Status: ORDERED'));
        expect(statusTooltip).toBeDefined();

        // Vendor tooltip
        const vendorTooltip = Array.from(tooltips).find(el => el.getAttribute('data-hover-tooltip')?.includes('Supplier / Vendor: detron'));
        expect(vendorTooltip).toBeDefined();
    });
});
