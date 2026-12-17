import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AssetsPage } from './Assets';
import React from 'react';

vi.mock('lucide-react', async (importOriginal) => {
    const actual = await importOriginal<Record<string, any>>();
    return {
        ...actual,
        Filter: () => null,
        Plus: () => null,
        Search: () => null,
        X: () => null,
        ChevronDown: () => null,
        ChevronRight: () => null,
        Settings2: () => null,
        MoreHorizontal: () => null,
        Box: () => null,
        MapPin: () => null,
        Barcode: () => null,
        QrCode: () => null,
        RotateCcw: () => null,
        Bookmark: () => null,
        Download: () => null,
        Trash2: () => null,
        Loader2: () => null,
        List: () => null,
        Archive: () => null,
    };
});

vi.mock('../hooks/useData', () => ({
    useInfiniteAssets: () => ({ 
        data: { pages: [{ items: [{ id: 'ast-1', name: 'CNC Milling', status: 'OPERATIONAL' }] }] }, 
        isLoading: false, 
        fetchNextPage: vi.fn(), 
        hasNextPage: false, 
        isFetchingNextPage: false, 
        refetch: vi.fn() 
    }),
    useAssetMutations: () => ({ 
        bulkDelete: { mutateAsync: vi.fn() },
        archiveAsset: { mutateAsync: vi.fn() },
        bulkArchive: { mutateAsync: vi.fn() },
        restoreAsset: { mutateAsync: vi.fn() },
        bulkRestore: { mutateAsync: vi.fn() }
    }),
    useAssets: () => ({ data: [], isLoading: false }),
    useLocations: () => ({ data: [], isLoading: false }),
    useUsers: () => ({ data: [], isLoading: false }),
    useTeams: () => ({ data: [], isLoading: false }),
    useVendors: () => ({ data: [], isLoading: false }),
    useCustomers: () => ({ data: [], isLoading: false }),
    useCategories: () => ({ data: [], isLoading: false }),
    useSavedViews: () => ({ data: [], createView: vi.fn(), deleteView: vi.fn() }),
    useCreateAssetHierarchy: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() })
}));

vi.mock('../hooks/useUserRole', () => ({
    useUserRole: () => ({ canManageData: true, role: 'ADMIN' })
}));

vi.mock('../hooks/useMediaQuery', () => ({
    useMediaQuery: () => false
}));

vi.mock('@tanstack/react-query', () => ({
    useQuery: () => ({ data: [], isLoading: false }),
    useMutation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
    useQueryClient: () => ({ invalidateQueries: vi.fn() })
}));

vi.mock('react-router-dom', () => ({
    useNavigate: () => vi.fn(),
    useSearchParams: () => [new URLSearchParams(), vi.fn()]
}));

describe('Assets Component', () => {
    it('should render the Assets page header and filter bar buttons correctly', () => {
        render(<AssetsPage />);
        
        expect(screen.getByText('Assets')).toBeDefined();
        expect(screen.getByText('Filters')).toBeDefined();
        expect(screen.getAllByText('Location').length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText('Active')).toBeDefined();
        expect(screen.getByText('Archived')).toBeDefined();
        expect(screen.getByText('Reset')).toBeDefined();
        expect(screen.getByText('Save View')).toBeDefined();
    });

    it('should render the table head with columns matching global styling', () => {
        const { container } = render(<AssetsPage />);
        
        const thead = container.querySelector('thead');
        expect(thead).toBeDefined();
        expect(thead?.className).toContain('bg-primary');
        expect(screen.getByText('Name')).toBeDefined();
        expect(screen.getByText('Barcode')).toBeDefined();
        expect(screen.getByText('Description')).toBeDefined();
    });

    it('should render cells with data-hover-tooltip for rich hover details reading', () => {
        const { container } = render(<AssetsPage />);
        
        const tooltipElements = container.querySelectorAll('[data-hover-tooltip]');
        expect(tooltipElements.length).toBeGreaterThan(0);
        
        // Find asset name tooltip
        const nameEl = Array.from(tooltipElements).find(el => el.getAttribute('data-hover-tooltip')?.includes('Asset: CNC Milling'));
        expect(nameEl).toBeDefined();
        
        // Find status tooltip
        const statusEl = Array.from(tooltipElements).find(el => el.getAttribute('data-hover-tooltip')?.includes('Status: OPERATIONAL'));
        expect(statusEl).toBeDefined();
    });
});
