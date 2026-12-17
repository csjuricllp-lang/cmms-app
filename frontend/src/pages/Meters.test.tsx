// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MetersPage } from './Meters';
import React from 'react';

afterEach(() => {
    cleanup();
});

vi.mock('lucide-react', () => ({
    Filter: () => <span data-testid="icon-filter" />,
    Plus: () => null,
    Search: () => null,
    ChevronLeft: () => null,
    ChevronRight: () => null,
    ChevronDown: () => null,
    LayoutGrid: () => null,
    List: () => null,
    MoreVertical: () => null,
    MoreHorizontal: () => null,
    Calendar: () => null,
    Settings: () => null,
    Settings2: () => null,
    Eye: () => null,
    ArrowUp: () => null,
    ArrowDown: () => null,
    AlertCircle: () => null,
    Map: () => null,
    MapPin: () => <span data-testid="icon-mappin" />,
    Box: () => <span data-testid="icon-box" />,
    Download: () => null,
    Upload: () => null,
    Archive: () => <span data-testid="icon-archive" />,
    Trash2: () => null,
    Activity: () => null,
    Gauge: () => null,
    Zap: () => null,
    BarChart3: () => null,
    Thermometer: () => null,
    Timer: () => null,
    GripVertical: () => null,
    Check: () => null,
    X: () => null,
    RotateCcw: () => <span data-testid="icon-rotate-ccw" />,
    Bookmark: () => <span data-testid="icon-bookmark" />
}));

vi.mock('../hooks/useData', () => ({
    useMeters: () => ({ 
        data: [
            {
                id: 'meter-1',
                name: 'Chiller Discharge Pressure',
                unit: 'psi',
                currentValue: 120,
                frequency: 7,
                category: { name: 'Pressure' },
                location: { name: 'Main Plant' },
                asset: { name: 'Chiller Alpha' },
                automated: false,
                createdAt: '2026-01-15T10:00:00Z'
            }
        ], 
        isLoading: false, 
        refetch: vi.fn() 
    }),
    useAssets: () => ({ data: [{ id: 'asset-1', name: 'HVAC Unit 5' }], isLoading: false }),
    useLocations: () => ({ data: [{ id: 'loc-1', name: 'Building A' }], isLoading: false }),
    useUsers: () => ({ data: [], isLoading: false }),
    useCategories: () => ({ data: [], isLoading: false }),
    useMeterCategories: () => ({ data: [], isLoading: false }),
    useSavedViews: () => ({ data: [], createView: vi.fn(), deleteView: vi.fn() }),
    useBulkDeleteMeter: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() })
}));

vi.mock('../hooks/useUserRole', () => ({
    useUserRole: () => ({ canManageData: true, role: 'admin' })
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

describe('Meters Component', () => {
    it('should render the Meters page header correctly', () => {
        render(<MetersPage />);
        expect(screen.getByText('Meters')).toBeDefined();
    });

    it('should render colored toolbar and filter buttons with icons', () => {
        render(<MetersPage />);
        
        // Show Archived button (with archive icon)
        expect(screen.getAllByText('Show Archived').length).toBeGreaterThan(0);
        expect(screen.getByTestId('icon-archive')).toBeDefined();
        
        // Filters button (with filter icon)
        expect(screen.getByText('Filters')).toBeDefined();
        expect(screen.getByTestId('icon-filter')).toBeDefined();
        
        // Location button (with map pin icon)
        expect(screen.getByRole('button', { name: /Location/ })).toBeDefined();
        expect(screen.getByTestId('icon-mappin')).toBeDefined();
        
        // Asset select option and box icon
        expect(screen.getByTestId('icon-box')).toBeDefined();
        
        // Reset Filters badge button (with rotate-ccw icon)
        expect(screen.getByText('Reset Filters')).toBeDefined();
        expect(screen.getByTestId('icon-rotate-ccw')).toBeDefined();
        
        // Save View badge button (with bookmark icon)
        expect(screen.getByText('Save View')).toBeDefined();
        expect(screen.getByTestId('icon-bookmark')).toBeDefined();
    });

    it('should render table header with global brand color', () => {
        const { container } = render(<MetersPage />);
        
        const thead = container.querySelector('thead');
        expect(thead).toBeDefined();
        expect(thead?.className).toContain('bg-primary');
        expect(thead?.className).toContain('text-white');
        
        expect(screen.getAllByText('Meter Name').length).toBeGreaterThan(0);
        expect(screen.getAllByText('Next Reading').length).toBeGreaterThan(0);
        expect(screen.getAllByText('Last Reading').length).toBeGreaterThan(0);
        expect(screen.getAllByText('Frequency').length).toBeGreaterThan(0);
    });

    it('should render meter row cells with data-hover-tooltip for rich hover details reading', () => {
        const { container } = render(<MetersPage />);
        
        const tooltips = container.querySelectorAll('[data-hover-tooltip]');
        expect(tooltips.length).toBeGreaterThan(0);

        // Name tooltip
        const nameTooltip = Array.from(tooltips).find(el => el.getAttribute('data-hover-tooltip')?.includes('Meter: Chiller Discharge Pressure'));
        expect(nameTooltip).toBeDefined();

        // Reading tooltip
        const readingTooltip = Array.from(tooltips).find(el => el.getAttribute('data-hover-tooltip')?.includes('Last Reading: 120 psi'));
        expect(readingTooltip).toBeDefined();

        // Asset tooltip
        const assetTooltip = Array.from(tooltips).find(el => el.getAttribute('data-hover-tooltip')?.includes('Linked Equipment: Chiller Alpha'));
        expect(assetTooltip).toBeDefined();

        // Location tooltip
        const locTooltip = Array.from(tooltips).find(el => el.getAttribute('data-hover-tooltip')?.includes('Location: Main Plant'));
        expect(locTooltip).toBeDefined();
    });
});
