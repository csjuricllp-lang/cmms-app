import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LocationsPage } from './Locations';
import React from 'react';

vi.mock('lucide-react', () => {
    const icon = () => null;
    return {
        Filter: icon,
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
        Settings2: icon,
        Eye: icon,
        ArrowUp: icon,
        ArrowDown: icon,
        ArrowUpDown: icon,
        AlertCircle: icon,
        Map: icon,
        Download: icon,
        Upload: icon,
        Users: icon,
        Columns: icon,
        Trash2: icon,
        RotateCcw: icon,
        Bookmark: icon,
        GitBranch: icon,
        Building2: icon,
        ArrowRight: icon,
        Link2: icon,
        Unlink: icon,
        Check: icon,
        Loader2: icon,
        Move: icon,
        Layers: icon,
        Box: icon,
        RefreshCw: icon,
        X: icon,
        Info: icon,
        CornerDownRight: icon,
        MapPin: icon,
        Network: icon,
        CheckCircle2: icon,
        Pencil: icon,
        Edit2: icon
    };
});

vi.mock('../hooks/useData', () => ({
    useLocations: () => ({ data: [], isLoading: false }),
    usePaginatedLocations: () => ({ data: { items: [], meta: { total: 0 } }, isLoading: false }),
    useCreateLocation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
    useCreateLocationHierarchy: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
    useUpdateLocation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
    useDeleteLocation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
    useBulkDeleteLocation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
    useUsers: () => ({ data: [], isLoading: false }),
    useTeams: () => ({ data: [], isLoading: false }),
    useVendors: () => ({ data: [], isLoading: false }),
    useCustomers: () => ({ data: [], isLoading: false }),
    useSavedViews: () => ({ views: [], createView: vi.fn(), deleteView: vi.fn() })
}));

vi.mock('../hooks/useUserRole', () => ({
    useUserRole: () => ({ canManageData: true, role: 'ADMIN' })
}));

vi.mock('../hooks/useMediaQuery', () => ({
    useMediaQuery: () => false
}));

vi.mock('@tanstack/react-query', () => ({
    useMutation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
    useQueryClient: () => ({ invalidateQueries: vi.fn() })
}));

vi.mock('react-router-dom', () => ({
    useNavigate: () => vi.fn(),
    useSearchParams: () => [new URLSearchParams(), vi.fn()]
}));

describe('Locations Component', () => {
    it('should render the Locations page header and filter buttons correctly', () => {
        render(<LocationsPage />);
        
        expect(screen.getByText('Locations')).toBeDefined();
        expect(screen.getByText('Default View')).toBeDefined();
        expect(screen.getByText('Import')).toBeDefined();
        expect(screen.getByText('Export')).toBeDefined();
        expect(screen.getByText('Configure Location')).toBeDefined();
        expect(screen.getByText('Create Location')).toBeDefined();
        expect(screen.getByText('Filters')).toBeDefined();
        expect(screen.getByText('Assigned To')).toBeDefined();
        expect(screen.getByText('Reset Filters')).toBeDefined();
        expect(screen.getByText('Save View')).toBeDefined();
    });

    it('should switch to the Location Hierarchy Studio when clicking Configure Location', async () => {
        const { fireEvent } = await import('@testing-library/react');
        render(<LocationsPage />);
        
        const configBtn = screen.getByText('Configure Location');
        expect(configBtn).toBeDefined();
        fireEvent.click(configBtn);

        expect(screen.getByText('Hierarchy Connect Studio')).toBeDefined();
        expect(screen.getByText('Cascade Columns')).toBeDefined();
        expect(screen.getByText('Drop here to Unassign Location')).toBeDefined();
    });
});
