import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SettingsPage } from './Settings';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('lucide-react', () => ({
    Settings: () => null,
    Shield: () => null,
    Users: () => null,
    Box: () => null,
    Wrench: () => null,
    Briefcase: () => null,
    Activity: () => null,
    Zap: () => null,
    Tags: () => null,
    FileText: () => null,
    ShoppingCart: () => null,
    Clock: () => null,
    Link2: () => null,
    Menu: () => null,
    Settings2: () => null,
    Package: () => null,
    Bell: () => null,
    UserCircle: () => null,
    Cpu: () => null,
    ClipboardList: () => null,
    Gauge: () => null,
    Tag: () => null,
    Code2: () => null,
    Lock: () => null,
    Webhook: () => null,
    ShieldAlert: () => null,
    Globe: () => null,
    ChevronRight: () => null,
    X: () => null,
    CreditCard: () => null,
    Building2: () => null
}));

vi.mock('../hooks/useData', () => ({
    useUsers: () => ({ data: [], isLoading: false }),
    useCategoriesByType: () => ({ data: [], isLoading: false, createCategory: vi.fn(), updateCategory: vi.fn(), deleteCategory: vi.fn() })
}));

vi.mock('@tanstack/react-query', () => ({
    useMutation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
    useQueryClient: () => ({ invalidateQueries: vi.fn() }),
    useQuery: () => ({ data: [], isLoading: false })
}));

vi.mock('../hooks/useMediaQuery', () => ({
    useMediaQuery: () => false
}));

vi.mock('../hooks/useUserRole', () => ({
    useUserRole: () => ({ role: 'super-admin' })
}));

describe('Settings Component', () => {
    it('should render the Settings page header correctly', () => {
        render(
            <MemoryRouter>
                <SettingsPage />
            </MemoryRouter>
        );
        
        // The page title; the sidebar also has an "Organization" group heading (h2)
        expect(screen.getByRole('heading', { level: 1, name: 'Organization' })).toBeDefined();
    });
});
