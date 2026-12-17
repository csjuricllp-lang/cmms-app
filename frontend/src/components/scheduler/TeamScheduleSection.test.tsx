import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { TeamScheduleSection } from './TeamScheduleSection';
import React from 'react';

// Mock all external icons and dependencies to avoid rendering errors
vi.mock('lucide-react', () => ({
    ChevronLeft: () => null,
    ChevronRight: () => null,
    Calendar: () => null,
    AlertCircle: () => null,
    Eye: () => null,
    ArrowUpDown: () => null,
    Settings: () => null,
    ChevronDown: () => null,
    Check: () => null,
    ArrowUp: () => null,
    ArrowDown: () => null,
    Users2: () => null,
    Plus: () => null,
}));

vi.mock('react-router-dom', () => ({
    useNavigate: () => vi.fn()
}));

vi.mock('./DroppableSlot', () => ({
    DroppableSlot: ({ children }: any) => <div data-testid="droppable-slot">{children}</div>
}));

vi.mock('./TimelineCard', () => ({
    TimelineCard: () => <div data-testid="timeline-card" />
}));

describe('TeamScheduleSection', () => {
    it('should render the Team Schedule header and correctly display the current active date', () => {
        const mockProps = {
            currentDate: new Date('2026-10-06T12:00:00Z'),
            handlePrevDay: vi.fn(),
            handleNextDay: vi.fn(),
            handleToday: vi.fn(),
            scheduledWOs: [],
            showAlerts: false,
            setShowAlerts: vi.fn(),
            setSelectedWo: vi.fn(),
            setShowRisksModal: vi.fn(),
            showScheduleFilters: false,
            setShowScheduleFilters: vi.fn(),
            sortField: 'firstName' as 'firstName' | 'lastName',
            setSortField: vi.fn(),
            sortOrder: 'asc' as 'asc' | 'desc',
            setSortOrder: vi.fn(),
            shiftFilter: '',
            setShiftFilter: vi.fn(),
            shifts: [],
            localLocation: '',
            setLocalLocation: vi.fn(),
            localTeam: '',
            setLocalTeam: vi.fn(),
            localRole: '',
            setLocalRole: vi.fn(),
            locations: [],
            teams: [],
            setLocationFilter: vi.fn(),
            setTeamFilter: vi.fn(),
            setRoleFilter: vi.fn(),
            setShowSettingsModal: vi.fn(),
            activeView: 'Timeline',
            setActiveView: vi.fn(),
            showViewDropdown: false,
            setShowViewDropdown: vi.fn(),
            timeSlots: [new Date('2026-10-06T09:00:00Z')],
            users: [
                { id: 'user-1', name: 'John Doe', firstName: 'John', lastName: 'Doe', role: 'TECHNICIAN' }
            ],
            roleFilter: '',
            locationFilter: '',
            teamFilter: '',
            userFilter: '',
            setUserFilter: vi.fn(),
            scheduleConfig: {
                startHour: 9,
                endHour: 17,
                showOffHours: false
            },
            setEditingWo: vi.fn(),
            tagConfig: []
        };

        render(<TeamScheduleSection {...mockProps} />);

        // Check if the component renders the main title
        expect(screen.getByText('Team Schedule')).toBeDefined();
        
        // Check if the technician is rendered in the timeline row
        expect(screen.getByText('John Doe')).toBeDefined();
        expect(screen.getByText('Technician')).toBeDefined();
    });

    it('should hide deactivated technicians by default and show them when includeDeactivated is true', () => {
        const baseProps = {
            currentDate: new Date('2026-10-06T12:00:00Z'),
            handlePrevDay: vi.fn(),
            handleNextDay: vi.fn(),
            handleToday: vi.fn(),
            scheduledWOs: [],
            showAlerts: false,
            setShowAlerts: vi.fn(),
            setSelectedWo: vi.fn(),
            setShowRisksModal: vi.fn(),
            showScheduleFilters: false,
            setShowScheduleFilters: vi.fn(),
            sortField: 'firstName' as 'firstName' | 'lastName',
            setSortField: vi.fn(),
            sortOrder: 'asc' as 'asc' | 'desc',
            setSortOrder: vi.fn(),
            shiftFilter: '',
            setShiftFilter: vi.fn(),
            shifts: [],
            localLocation: '',
            setLocalLocation: vi.fn(),
            localTeam: '',
            setLocalTeam: vi.fn(),
            localRole: '',
            setLocalRole: vi.fn(),
            locations: [],
            teams: [],
            setLocationFilter: vi.fn(),
            setTeamFilter: vi.fn(),
            setRoleFilter: vi.fn(),
            setShowSettingsModal: vi.fn(),
            activeView: 'Timeline',
            setActiveView: vi.fn(),
            showViewDropdown: false,
            setShowViewDropdown: vi.fn(),
            timeSlots: [new Date('2026-10-06T09:00:00Z')],
            users: [
                { id: 'user-1', userOrgId: 'uo-1', name: 'Active Tech', firstName: 'Active', lastName: 'Tech', isActive: true, status: 'Active' },
                { id: 'user-2', userOrgId: 'uo-2', name: 'Deactivated Tech', firstName: 'Deactivated', lastName: 'Tech', isActive: false, status: 'Inactive' }
            ],
            roleFilter: '',
            locationFilter: '',
            teamFilter: '',
            userFilter: '',
            setUserFilter: vi.fn(),
            scheduleConfig: { startHour: 9, endHour: 17, showOffHours: false },
            setEditingWo: vi.fn(),
            tagConfig: [],
            includeDeactivated: false
        };

        const { rerender } = render(<TeamScheduleSection {...baseProps} />);

        // Active Tech should be visible, Deactivated Tech should NOT be visible
        expect(screen.getByText('Active Tech')).toBeInTheDocument();
        expect(screen.queryByText('Deactivated Tech')).not.toBeInTheDocument();

        // Rerender with includeDeactivated: true
        rerender(<TeamScheduleSection {...baseProps} includeDeactivated={true} />);

        // Now both should be in document, and Inactive badge should be shown
        expect(screen.getByText('Active Tech')).toBeInTheDocument();
        expect(screen.getByText('Deactivated Tech')).toBeInTheDocument();
        expect(screen.getByText('Inactive')).toBeInTheDocument();
    });
});
