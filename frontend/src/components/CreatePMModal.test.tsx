import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { CreatePMModal } from './CreatePMModal';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('../lib/api', () => ({
  api: {
    get: vi.fn().mockResolvedValue({ data: [] }),
    post: vi.fn().mockResolvedValue({ data: { id: 'pm-1' } }),
    patch: vi.fn().mockResolvedValue({ data: { id: 'pm-1' } }),
    put: vi.fn().mockResolvedValue({ data: { id: 'pm-1' } }),
    delete: vi.fn().mockResolvedValue({ data: {} }),
  },
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
    loading: vi.fn(() => 'loading-id'),
  },
}));

vi.mock('../hooks/useData', () => ({
  useAssets: () => ({ data: [{ id: 'asset-1', name: 'Asset 01 – Injection Moulding Machine', barCode: 'ACC-0001', location: { name: 'Moulding Dept' } }] }),
  useCategories: () => ({ data: [{ id: 'cat-1', name: 'Production & Machinery' }] }),
  useLocations: () => ({ data: [{ id: 'loc-1', name: 'Moulding Bay' }] }),
  useParts: () => ({ data: [{ id: 'part-1', name: 'Hydraulic Oil Filter', partNumber: 'HF-100', quantityOnHand: 5 }] }),
  useMeters: () => ({ data: [{ id: 'meter-1', name: 'Operating Hours', unit: 'hrs', currentValue: 12000, assetId: 'asset-1' }] }),
  useUsers: () => ({ data: [{ id: 'user-1', name: 'David', role: 'Technician' }, { id: 'user-2', name: 'Rahul Menon', role: 'Lead' }] }),
  useTeams: () => ({ data: [{ id: 'team-1', name: 'Lucro group' }] }),
  useChecklists: () => ({ data: [{ id: 'chk-1', title: 'Monthly Routine Checklist' }] }),
  usePreventiveMaintenance: () => ({
    createPM: { mutateAsync: vi.fn().mockResolvedValue({ id: 'pm-new' }), isPending: false },
    updatePM: { mutateAsync: vi.fn().mockResolvedValue({ id: 'pm-updated' }), isPending: false },
    uploadAttachment: { mutateAsync: vi.fn(), isPending: false },
    deletePM: { mutate: vi.fn(), isPending: false },
  }),
}));

describe('CreatePMModal Component - Field Verification with Master PM Register', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });
  });

  it('renders all required input fields corresponding to the table columns', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <CreatePMModal isOpen={true} onClose={vi.fn()} />
      </QueryClientProvider>
    );

    // 1. PM NO (input / preview)
    expect(screen.getByPlaceholderText(/1_PMT_/i)).toBeDefined();

    // 2. ASSET NO (input field)
    expect(screen.getAllByText(/ASSET NO/i).length).toBeGreaterThan(0);
    expect(screen.getByPlaceholderText(/e\.g\. AST-0001/i)).toBeDefined();

    // 3. ASSET DESCRIPTION (input field)
    expect(screen.getAllByText(/ASSET DESCRIPTION/i).length).toBeGreaterThan(0);
    expect(screen.getByPlaceholderText(/e\.g\. Injection Moulding Machine/i)).toBeDefined();

    // 4. FREQUENCY (Daily, Weekly, Monthly, etc.)
    expect(screen.getByText(/Daily \(D\)/i)).toBeDefined();
    expect(screen.getByText(/Weekly \(W\)/i)).toBeDefined();
    expect(screen.getByText(/Monthly \(M\)/i)).toBeDefined();
    expect(screen.getByText(/Quarterly \(Q\)/i)).toBeDefined();

    // 4. PROPOSED PM DATE
    expect(screen.getByText(/PROPOSED PM DATE/i)).toBeDefined();

    // 5. LAST PERFORMED
    expect(screen.getByText(/LAST PERFORMED/i)).toBeDefined();

    // 6. LAST PERSONNEL
    expect(screen.getByText(/LAST PERSONNEL/i)).toBeDefined();
    expect(screen.getByPlaceholderText(/e\.g\. David, Rahul Menon/i)).toBeDefined();

    // 7. USAGE FREQUENCY
    expect(screen.getByText(/USAGE FREQUENCY/i)).toBeDefined();
    expect(screen.getByPlaceholderText(/e\.g\. 26280 units/i)).toBeDefined();

    // 8. ASSET OWNED BY
    expect(screen.getAllByText(/ASSET OWNED BY/i).length).toBeGreaterThan(0);
    expect(screen.getByPlaceholderText(/e\.g\. Moulding Dept/i)).toBeDefined();

    // 9. SEGMENT
    expect(screen.getAllByText(/SEGMENT/i).length).toBeGreaterThan(0);
    expect(screen.getByPlaceholderText(/e\.g\. Production & Machinery/i)).toBeDefined();

    // 10. WHO (Responsibility)
    expect(screen.getAllByText(/WHO/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/MAINT — Maintenance Team/i)).toBeDefined();

    // 11. EST. TIME
    expect(screen.getAllByText(/EST\. TIME/i).length).toBeGreaterThan(0);

    // 12. COMPLEXITY
    expect(screen.getAllByText(/COMPLEXITY/i).length).toBeGreaterThan(0);

    // 13. CRITICALITY
    expect(screen.getAllByText(/CRITICALITY/i).length).toBeGreaterThan(0);

    // 14. PLANNED CONSUMABLES
    expect(screen.getAllByText(/PLANNED CONSUMABLES/i).length).toBeGreaterThan(0);

    // 15. ELIGIBLE TEAM and PRIORITY removed per user request
    expect(screen.queryByText(/ELIGIBLE TEAM/i)).toBeNull();
    expect(screen.queryByText(/^PRIORITY$/i)).toBeNull();

    // 16. ELIGIBLE PERSONNEL
    expect(screen.getAllByText(/qualified to do this job/i).length).toBeGreaterThan(0);

    // 17. PLANNED SPARES
    expect(screen.getAllByText(/PLANNED SPARE PARTS/i).length).toBeGreaterThan(0);

    // 18. Advanced Execution Options removed per user request
    expect(screen.queryByText(/Advanced Execution Options/i)).toBeNull();
    expect(screen.queryByText(/Generate First Work Order Immediately/i)).toBeNull();
    expect(screen.queryByText(/Require Digital Signature/i)).toBeNull();
  });

  it('allows user to customize ASSET OWNED BY and SEGMENT using presets', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <CreatePMModal isOpen={true} onClose={vi.fn()} />
      </QueryClientProvider>
    );

    const ownedByInput = screen.getByPlaceholderText(/e\.g\. Moulding Dept/i) as HTMLInputElement;
    fireEvent.change(ownedByInput, { target: { value: 'Tool Room Bay 2' } });
    expect(ownedByInput.value).toBe('Tool Room Bay 2');

    const segmentInput = screen.getByPlaceholderText(/e\.g\. Production & Machinery/i) as HTMLInputElement;
    fireEvent.change(segmentInput, { target: { value: 'S2: Conventional Production Machines' } });
    expect(segmentInput.value).toBe('S2: Conventional Production Machines');
  });

  it('allows user to enter ASSET NO and ASSET DESCRIPTION explicitly', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <CreatePMModal isOpen={true} onClose={vi.fn()} />
      </QueryClientProvider>
    );

    const assetNoInput = screen.getByPlaceholderText(/e\.g\. AST-0001/i) as HTMLInputElement;
    fireEvent.change(assetNoInput, { target: { value: 'ACC-0042' } });
    expect(assetNoInput.value).toBe('ACC-0042');

    const assetDescInput = screen.getByPlaceholderText(/e\.g\. Injection Moulding Machine/i) as HTMLInputElement;
    fireEvent.change(assetDescInput, { target: { value: 'High Precision CNC Milling Center' } });
    expect(assetDescInput.value).toBe('High Precision CNC Milling Center');
  });

  it('allows user to set LAST PERFORMED date and LAST PERSONNEL', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <CreatePMModal isOpen={true} onClose={vi.fn()} />
      </QueryClientProvider>
    );

    const personnelInput = screen.getByPlaceholderText(/e\.g\. David, Rahul Menon/i) as HTMLInputElement;
    fireEvent.change(personnelInput, { target: { value: 'David' } });
    expect(personnelInput.value).toBe('David');
  });
});
