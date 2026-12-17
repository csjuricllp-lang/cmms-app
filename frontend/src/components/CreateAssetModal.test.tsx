import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { CreateAssetModal } from './CreateAssetModal';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('../lib/api', () => ({
  api: {
    get: vi.fn().mockResolvedValue({ data: [] }),
    post: vi.fn().mockResolvedValue({ data: { id: 'test-1' } }),
    patch: vi.fn().mockResolvedValue({ data: { id: 'test-1' } }),
  },
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
    loading: vi.fn(() => 'loading-id'),
  },
}));

describe('CreateAssetModal Component - Category Dropdown', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });
  });

  it('renders machine segment dropdown button and opens with standard S1-S6 segments', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <CreateAssetModal isOpen={true} onClose={vi.fn()} />
      </QueryClientProvider>
    );

    // Initial button says "Select Category"
    const categoryButton = screen.getByText('Select Category');
    expect(categoryButton).toBeDefined();

    // Click to open dropdown
    fireEvent.click(categoryButton);

    // Should display System Standard Segments (S1–S6)
    expect(screen.getByText('System Standard Segments (S1–S6)')).toBeDefined();
    expect(screen.getByText('S1: Advanced / Automated Production Machines')).toBeDefined();
    expect(screen.getByText('S2: Conventional Production Machines')).toBeDefined();
    expect(screen.getByText('S3: Simple Machines & Shop-floor Equipment')).toBeDefined();

    // Other categories must NOT be in the dropdown
    expect(screen.queryByText('Electrical Systems')).toBeNull();
    expect(screen.queryByText('Facilities & Buildings')).toBeNull();
    expect(screen.queryByText('Fleet & Vehicles')).toBeNull();

    // Configure in settings link should be present
    expect(screen.getByText('Configure in Settings')).toBeDefined();

    // Select S1
    fireEvent.click(screen.getByText('S1: Advanced / Automated Production Machines'));

    // Category button should now show S1
    expect(screen.getByText('S1: Advanced / Automated Production Machines')).toBeDefined();
  });

  it('allows searching and selecting or adding a custom category', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <CreateAssetModal isOpen={true} onClose={vi.fn()} />
      </QueryClientProvider>
    );

    const categoryButton = screen.getByText('Select Category');
    fireEvent.click(categoryButton);

    // Find the search input
    const searchInput = screen.getByPlaceholderText('Search or type custom category...');
    expect(searchInput).toBeDefined();

    // Type a custom category
    fireEvent.change(searchInput, { target: { value: 'Solar Inverters' } });

    // Custom option button should appear
    const customButton = screen.getByText(/Use "Solar Inverters"/i);
    expect(customButton).toBeDefined();

    // Click the custom category option
    fireEvent.click(customButton);

    // Category is selected
    expect(screen.getByText('Solar Inverters')).toBeDefined();
  });

  it('renders functional Upload purchase receipt button and handles file selection', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <CreateAssetModal isOpen={true} onClose={vi.fn()} />
      </QueryClientProvider>
    );

    // Verify "Upload purchase receipt" label/button is present
    const uploadBtn = screen.getByText('Upload purchase receipt');
    expect(uploadBtn).toBeDefined();

    // Find the file input
    const fileInput = document.getElementById('purchase-receipt-file-input') as HTMLInputElement;
    expect(fileInput).toBeDefined();

    // Simulate file upload
    const file = new File(['dummy receipt content'], 'invoice_receipt_1024.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    // Wait for the upload mutation and UI update
    await vi.waitFor(() => {
      expect(screen.getByText('invoice_receipt_1024.pdf')).toBeDefined();
      expect(screen.getByText(/Receipt attached/i)).toBeDefined();
    });
  });

  it('renders operating hours dropdown, opens popover on click, and toggles schedules', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <CreateAssetModal isOpen={true} onClose={vi.fn()} />
      </QueryClientProvider>
    );

    // Initial button shows "Select Schedules..."
    const triggerBtn = screen.getByRole('button', { name: /Select Schedules\.\.\./i });
    expect(triggerBtn).toBeDefined();

    // Click to open popover
    fireEvent.click(triggerBtn);

    // Should display industrial schedules
    expect(screen.getByText('24/7 Continuous Operation')).toBeDefined();
    expect(screen.getByText('Standard Business Hours (8x5)')).toBeDefined();

    // Select "24/7 Continuous Operation"
    fireEvent.click(screen.getByText('24/7 Continuous Operation'));

    // Verify it is selected
    expect(screen.getByText('1 selected')).toBeDefined();

    // Select second schedule "Standard Business Hours (8x5)"
    fireEvent.click(screen.getByText('Standard Business Hours (8x5)'));
    expect(screen.getByText('2 selected')).toBeDefined();

    // Close dropdown
    const doneBtn = screen.getByRole('button', { name: /Done/i });
    fireEvent.click(doneBtn);

    // Trigger button now shows "2 Schedules Selected"
    expect(screen.getByText('2 Schedules Selected')).toBeDefined();

    // Selected badges exist
    expect(screen.getByText('24/7 Continuous Operation')).toBeDefined();
    expect(screen.getByText('Standard Business Hours (8x5)')).toBeDefined();
  });

  it('allows searching schedules and adding custom availability window', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <CreateAssetModal isOpen={true} onClose={vi.fn()} />
      </QueryClientProvider>
    );

    const triggerBtn = screen.getByRole('button', { name: /Select Schedules\.\.\./i });
    fireEvent.click(triggerBtn);

    // Search filter
    const searchInput = screen.getByPlaceholderText('Filter schedules...');
    fireEvent.change(searchInput, { target: { value: 'Weekend' } });

    // Should match Weekend Coverage Only
    expect(screen.getByText('Weekend Coverage Only')).toBeDefined();

    // Add custom schedule window
    const customInput = screen.getByPlaceholderText(/Custom window/i);
    fireEvent.change(customInput, { target: { value: 'Night Shift 11pm-7am' } });
    const addBtn = screen.getByRole('button', { name: 'Add' });
    fireEvent.click(addBtn);

    // Close dropdown
    fireEvent.click(screen.getByRole('button', { name: /Done/i }));

    // Custom schedule exists in both trigger summary and badge pill
    const elements = screen.getAllByText('Night Shift 11pm-7am');
    expect(elements.length).toBeGreaterThanOrEqual(1);
  });
});
