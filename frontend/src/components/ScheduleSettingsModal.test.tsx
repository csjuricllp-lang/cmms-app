import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { ScheduleSettingsModal } from './ScheduleSettingsModal';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mockDeleteMutate = vi.fn();
vi.mock('../hooks/useShifts', () => ({
  useShifts: () => ({
    shifts: [
      {
        id: 'shift-1',
        name: 'Morning Shift',
        startTime: '08:00',
        endTime: '16:00',
        color: '#3B82F6',
        workDays: [1, 2, 3, 4, 5],
        usersCount: 3,
      },
      {
        id: 'shift-2',
        name: 'Night Shift',
        startTime: '20:00',
        endTime: '04:00',
        color: '#8B5CF6',
        workDays: [1, 2, 3, 4, 5],
        usersCount: 2,
      },
    ],
    isLoading: false,
    deleteShift: {
      mutate: mockDeleteMutate,
      isPending: false,
    },
    createShift: {
      mutate: vi.fn(),
      isPending: false,
    },
    updateShift: {
      mutate: vi.fn(),
      isPending: false,
    },
  }),
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('ScheduleSettingsModal Component - Shift 3-dots actions', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  });

  const defaultProps = {
    isOpen: true,
    onClose: vi.fn(),
    currentSettings: {
      visibleUnits: 7,
      timeGranularity: 'day',
      defaultDailyHours: 8,
      startTime: 8,
      endTime: 17,
      workDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    },
    onSave: vi.fn(),
  };

  it('renders shifts with 3-dots action button', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <ScheduleSettingsModal {...defaultProps} />
      </QueryClientProvider>
    );

    expect(screen.getByText('Morning Shift')).toBeDefined();
    expect(screen.getByText('Night Shift')).toBeDefined();

    // Verify 3-dots action buttons exist
    const actionButtons = screen.getAllByTitle('Shift actions');
    expect(actionButtons.length).toBe(2);
  });

  it('opens 3-dots menu with Edit and Delete options', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <ScheduleSettingsModal {...defaultProps} />
      </QueryClientProvider>
    );

    const actionButtons = screen.getAllByTitle('Shift actions');
    fireEvent.click(actionButtons[0]);

    // Check menu options
    expect(screen.getByText('Edit Shift')).toBeDefined();
    expect(screen.getByText('Delete Shift')).toBeDefined();
  });

  it('triggers delete mutation when Delete Shift is confirmed', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    render(
      <QueryClientProvider client={queryClient}>
        <ScheduleSettingsModal {...defaultProps} />
      </QueryClientProvider>
    );

    const actionButtons = screen.getAllByTitle('Shift actions');
    fireEvent.click(actionButtons[0]);

    const deleteOption = screen.getByText('Delete Shift');
    fireEvent.click(deleteOption);

    expect(window.confirm).toHaveBeenCalledWith(
      expect.stringContaining('Morning Shift')
    );
    expect(mockDeleteMutate).toHaveBeenCalledWith(
      'shift-1',
      expect.any(Object)
    );
  });
});
