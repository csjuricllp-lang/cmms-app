import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PeoplePage } from './People';
import React from 'react';
import * as XLSX from 'xlsx';

vi.mock('lucide-react', () => {
    const icon = (props: any) => <span {...props} />;
    return {
        Plus: icon,
        Search: icon,
        Users2: icon,
        MoreHorizontal: icon,
        ArrowUpDown: icon,
        Columns: icon,
        LayoutGrid: icon,
        List: icon,
        Filter: icon,
        X: icon,
        SlidersHorizontal: icon,
        Trash2: icon,
        Check: icon,
        RefreshCw: icon,
        Power: icon,
        Clock: icon,
        Mail: icon,
        Phone: icon,
        DollarSign: icon,
        Building: icon,
        Shield: icon,
        AlertTriangle: icon,
        AlertCircle: icon,
        Copy: icon,
        Edit2: icon,
        Loader2: icon,
        MapPin: icon,
        Tag: icon,
        Wrench: icon,
        UserPlus: icon,
        Users: icon,
        Upload: icon,
        Download: icon,
        ChevronDown: icon,
        ArrowLeft: icon,
        ArrowRightLeft: icon,
        FileSpreadsheet: icon,
        CheckCircle2: icon,
        HelpCircle: icon,
        Briefcase: icon,
        ExternalLink: icon,
        BookOpen: icon,
        Info: icon,
    };
});

vi.mock('xlsx', () => ({
    utils: {
        json_to_sheet: vi.fn(() => ({})),
        book_new: vi.fn(() => ({})),
        book_append_sheet: vi.fn(),
    },
    writeFile: vi.fn(),
}));

const mockUseUsers = vi.fn();
const mockUseTeams = vi.fn();
const mockUseRoles = vi.fn();
const mockUseUserRole = vi.fn();
const mockApiPost = vi.fn();
const mockApiPatch = vi.fn();
const mockApiGet = vi.fn();

vi.mock('../hooks/useData', () => ({
    useUsers: () => mockUseUsers(),
    useTeams: () => mockUseTeams(),
    useSavedViews: () => ({ data: [], createView: vi.fn(), deleteView: vi.fn() })
}));

vi.mock('../hooks/useRoles', () => ({
    useRoles: () => mockUseRoles()
}));

vi.mock('../hooks/useUserRole', () => ({
    useUserRole: () => mockUseUserRole()
}));

vi.mock('../lib/api', () => ({
    api: {
        get: (...args: any[]) => mockApiGet(...args),
        post: (...args: any[]) => mockApiPost(...args),
        patch: (...args: any[]) => mockApiPatch(...args),
        delete: vi.fn(),
    }
}));

vi.mock('../hooks/useMediaQuery', () => ({
    useMediaQuery: () => false
}));

let mockInvitationsData: any[] = [];
const mockInvalidateQueries = vi.fn();

vi.mock('@tanstack/react-query', () => ({
    useMutation: ({ mutationFn, onSuccess }: any) => ({
        mutate: vi.fn(async (arg) => {
            await mutationFn(arg);
            if (onSuccess) onSuccess();
        }),
        mutateAsync: vi.fn(async (arg) => {
            await mutationFn(arg);
            if (onSuccess) onSuccess();
        }),
        isPending: false,
    }),
    useQueryClient: () => ({
        invalidateQueries: mockInvalidateQueries,
    }),
    useQuery: ({ queryKey }: any) => {
        if (queryKey[0] === 'invitations') {
            return { data: mockInvitationsData, isLoading: false };
        }
        return { data: [], isLoading: false };
    }
}));

vi.mock('react-router-dom', () => ({
    useNavigate: () => vi.fn(),
    useSearchParams: () => [new URLSearchParams(), vi.fn()]
}));

vi.mock('react-hot-toast', () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
        loading: vi.fn(),
    },
    toast: {
        success: vi.fn(),
        error: vi.fn(),
        loading: vi.fn(),
    }
}));

describe('People Component', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockUseUserRole.mockReturnValue({ canManageUsers: true, isAdmin: true });
        mockUseRoles.mockReturnValue({ data: [{ id: 'role-1', name: 'Administrator' }, { id: 'role-2', name: 'Technician' }] });
        mockUseTeams.mockReturnValue({ data: [], isLoading: false });
        mockUseUsers.mockReturnValue({
            data: [
                {
                    id: 'usr-1',
                    name: 'John Doe',
                    email: 'john@example.com',
                    phone: '1234567890',
                    role: 'Administrator',
                    roleName: 'Administrator',
                    jobTitle: 'Maintenance Lead',
                    status: 'Active',
                    accountType: 'Administrator',
                    hourlyRate: 50,
                    companyRate: 75,
                    createdAt: '2026-01-01T00:00:00.000Z',
                },
                {
                    id: 'usr-2',
                    name: 'Jane Smith',
                    email: 'jane@example.com',
                    phone: '0987654321',
                    role: 'Technician',
                    roleName: 'Technician',
                    jobTitle: 'HVAC Specialist',
                    status: 'Inactive',
                    accountType: 'Technician',
                    hourlyRate: 35,
                    companyRate: 55,
                    createdAt: '2026-02-01T00:00:00.000Z',
                }
            ],
            isLoading: false,
            bulkDeleteUser: { mutateAsync: vi.fn() }
        });
        mockInvitationsData = [
            {
                id: 'inv-1',
                email: 'invited@example.com',
                name: 'Invited Tech',
                role: { name: 'Technician' },
                status: 'PENDING',
                isExpired: false,
                token: 'token-1234',
                createdAt: new Date().toISOString(),
                expiresAt: new Date(Date.now() + 40 * 3600 * 1000).toISOString(),
            },
            {
                id: 'inv-2',
                email: 'expired@example.com',
                name: 'Expired Tech',
                role: { name: 'Technician' },
                status: 'EXPIRED',
                isExpired: true,
                token: 'token-5678',
                createdAt: new Date(Date.now() - 50 * 3600 * 1000).toISOString(),
                expiresAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
            }
        ];
    });

    it('should render the People page header and tabs correctly', () => {
        render(<PeoplePage />);
        expect(screen.getAllByText('Teams').length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText('People')).toBeDefined();
    });

    it('should render active users, pending invitations, and expired invitations in table', () => {
        render(<PeoplePage />);
        expect(screen.getByText('John Doe')).toBeDefined();
        expect(screen.getByText('Invited Tech')).toBeDefined();
        expect(screen.getByText('Expired Tech')).toBeDefined();
        expect(screen.getByText('Pending')).toBeDefined();
        expect(screen.getByText('Expired (48h)')).toBeDefined();
    });

    it('should allow resending an invitation and reset the 48-hour expiration clock', async () => {
        mockApiPost.mockResolvedValueOnce({ data: { message: 'Invitation resent' } });
        render(<PeoplePage />);

        const resendButtons = screen.getAllByRole('button', { name: /resend/i });
        expect(resendButtons.length).toBeGreaterThanOrEqual(1);

        fireEvent.click(resendButtons[0]);
        expect(mockApiPost).toHaveBeenCalledWith('/invitations/inv-1/resend');
    });

    it('should allow reactivating an inactive user when include deactivated is checked', async () => {
        mockApiPatch.mockResolvedValueOnce({ data: { message: 'User reactivated' } });
        render(<PeoplePage />);

        // Toggle "Include Deactivated" checkbox
        const deactivatedCheckbox = screen.getByLabelText(/include deactivated/i);
        fireEvent.click(deactivatedCheckbox);

        // Find Reactivate button for Jane Smith
        const reactivateButton = screen.getByRole('button', { name: /reactivate/i });
        expect(reactivateButton).toBeDefined();

        fireEvent.click(reactivateButton);
        expect(mockApiPatch).toHaveBeenCalledWith('/users/usr-2', { isActive: true });
    });

    it('should toggle the 3-dots actions menu and show Import and Export Filtered View (Image 1)', () => {
        render(<PeoplePage />);

        // Find the 3 dots button next to Add Person
        const moreOptionsButton = screen.getByTitle('More options');
        expect(moreOptionsButton).toBeDefined();

        // Initially dropdown is not visible
        expect(screen.queryByText('Export Filtered View')).toBeNull();

        // Click 3 dots button
        fireEvent.click(moreOptionsButton);

        // Dropdown menu appears with Import and Export Filtered View
        expect(screen.getByText('Import')).toBeDefined();
        expect(screen.getByText('Export Filtered View')).toBeDefined();
    });

    it('should export filtered view with Juric columns when clicking Export Filtered View (Image 2)', () => {
        render(<PeoplePage />);

        const moreOptionsButton = screen.getByTitle('More options');
        fireEvent.click(moreOptionsButton);

        const exportFilteredButton = screen.getByText('Export Filtered View');
        fireEvent.click(exportFilteredButton);

        expect(XLSX.writeFile).toHaveBeenCalled();
    });

    it('should open Import Data into Juric modal when clicking Import (Image 3)', () => {
        render(<PeoplePage />);

        const moreOptionsButton = screen.getByTitle('More options');
        fireEvent.click(moreOptionsButton);

        const importButton = screen.getByText('Import');
        fireEvent.click(importButton);

        // Check that modal elements are rendered
        expect(screen.getByText('Import Data into Juric')).toBeDefined();
        expect(screen.getByText('Data Set')).toBeDefined();
        expect(screen.getByRole('button', { name: /start people import process/i })).toBeDefined();
        expect(screen.getByText('Download Template')).toBeDefined();
        expect(screen.getByText('Export Current Peoples')).toBeDefined();
        expect(screen.getByText('See Examples & Tutorials')).toBeDefined();
        expect(screen.getByText(/if you are assigning any teams, ensure they are already created in your juric account/i)).toBeDefined();
    });
});
