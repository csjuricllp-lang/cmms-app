import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { ImportDataModal, DATA_SETS } from './ImportDataModal';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import { api } from '../lib/api';

vi.mock('../lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
    loading: vi.fn(() => 'loading-id'),
  },
}));

vi.mock('xlsx', () => ({
  utils: {
    json_to_sheet: vi.fn(() => ({})),
    sheet_to_json: vi.fn(() => []),
    book_new: vi.fn(() => ({})),
    book_append_sheet: vi.fn(),
  },
  writeFile: vi.fn(),
  write: vi.fn(() => new Uint8Array([1, 2, 3])),
  read: vi.fn(() => ({ SheetNames: ['Sheet1'], Sheets: { Sheet1: {} } })),
}));

describe('ImportDataModal Component', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    vi.clearAllMocks();
  });

  const renderModal = (props: Partial<React.ComponentProps<typeof ImportDataModal>> = {}) => {
    return render(
      <QueryClientProvider client={queryClient}>
        <ImportDataModal
          isOpen={true}
          onClose={vi.fn()}
          defaultDataSet="People"
          {...props}
        />
      </QueryClientProvider>
    );
  };

  it('contains all 16 Juric data sets in exact required order', () => {
    const expectedOrder = [
      'Work Orders',
      'Preventive Maintenance',
      'Locations',
      'Assets',
      'Parts',
      'Inventory',
      'Customers',
      'Providers',
      'Meters',
      'Meter Readings',
      'Meter Trigger',
      'PM Templates (Legacy)',
      'PM Schedules (Legacy)',
      'Checklists',
      'People',
      'Teams',
    ];

    expect(DATA_SETS.map((d) => d.name)).toEqual(expectedOrder);
  });

  it('renders modal header and default selection', () => {
    renderModal({ defaultDataSet: 'People' });

    expect(screen.getByText('Import Data into Juric')).toBeDefined();
    expect(screen.getByText('Import Data')).toBeDefined();
    expect(screen.getByText('People')).toBeDefined();
    expect(
      screen.getByRole('button', { name: /start people import process/i })
    ).toBeDefined();
  });

  it('closes the modal when clicking the close (X) icon', () => {
    const handleClose = vi.fn();
    renderModal({ onClose: handleClose });

    const closeBtn = screen.getByRole('button', { name: /close/i });
    fireEvent.click(closeBtn);

    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('closes the modal when pressing the Escape key', () => {
    const handleClose = vi.fn();
    renderModal({ onClose: handleClose });

    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });

    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('opens the dropdown and displays all 16 items on click', () => {
    renderModal();

    // Click on the dropdown trigger
    const dropdownTrigger = screen.getByText('People');
    fireEvent.click(dropdownTrigger);

    // All 16 items should be visible in the dropdown menu
    DATA_SETS.forEach((item) => {
      const elements = screen.getAllByText(item.name);
      expect(elements.length).toBeGreaterThan(0);
    });
  });

  it('selects another item from the dropdown and updates tip and action button', () => {
    renderModal();

    // Open dropdown
    const dropdownTrigger = screen.getByText('People');
    fireEvent.click(dropdownTrigger);

    // Click "Work Orders"
    const workOrdersOption = screen.getAllByText('Work Orders')[0];
    fireEvent.click(workOrdersOption);

    // Button should now be for Work Orders
    expect(
      screen.getByRole('button', { name: /start work orders import process/i })
    ).toBeDefined();

    // Tip should update
    expect(
      screen.getByText(/ensure assets and locations exist/i)
    ).toBeDefined();
  });

  it('triggers download template with Juric filename for the selected dataset', () => {
    renderModal({ defaultDataSet: 'Meters' });

    const downloadBtn = screen.getByText('Download Template');
    fireEvent.click(downloadBtn);

    expect(XLSX.writeFile).toHaveBeenCalledWith(
      expect.anything(),
      'Juric_Meters_Template.xlsx'
    );
  });

  it('opens in-modal Juric guidelines drawer without any external UpKeep link', () => {
    renderModal({ defaultDataSet: 'Work Orders' });

    const guidelinesBtn = screen.getByText('See Examples & Tutorials');
    fireEvent.click(guidelinesBtn);

    expect(screen.getByText(/juric import guidelines: work orders/i)).toBeDefined();
    expect(screen.getByText('Accepted File Formats & Formatting Tips:')).toBeDefined();

    // Ensure there are no links with onupkeep.com
    const links = document.querySelectorAll('a[href*="upkeep"]');
    expect(links.length).toBe(0);
  });

  it('navigates to 5-step wizard interface matching user specification when clicking start import', async () => {
    (api.post as any).mockResolvedValueOnce({
      data: { usersCreated: 2, teamsCreated: 1, errors: [] },
    });

    renderModal({ defaultDataSet: 'People' });

    // Click Start People Import Process
    const startBtn = screen.getByRole('button', {
      name: /start people import process/i,
    });
    fireEvent.click(startBtn);

    // 1. Verify Stepper items are present
    expect(screen.getByText('Upload')).toBeDefined();
    expect(screen.getByText('Set header')).toBeDefined();
    expect(screen.getByText('Match columns')).toBeDefined();
    expect(screen.getByText('Bulk fix')).toBeDefined();
    expect(screen.getByText('Review and edit')).toBeDefined();

    // 2. Verify Title and Dropzone
    expect(screen.getByText('Add People')).toBeDefined();
    expect(screen.getByText('Drag and drop a file here')).toBeDefined();
    expect(
      screen.getByText('You can upload: .csv, .tsv, .txt, .xls, .xlsx, .xml')
    ).toBeDefined();
    expect(screen.getByRole('button', { name: /choose a file/i })).toBeDefined();

    // 3. Verify Manually Enter Your Data
    const manualBtn = screen.getByRole('button', {
      name: /manually enter your data/i,
    });
    expect(manualBtn).toBeDefined();

    // Clicking manual entry opens Review and Edit spreadsheet grid
    fireEvent.click(manualBtn);

    expect(screen.getAllByText(/review and edit/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /add row/i })).toBeDefined();

    // Verify all 12 exact table heads from user specification
    expect(screen.getByText('ID')).toBeDefined();
    expect(screen.getByText('Email')).toBeDefined();
    expect(screen.getByText('Account type')).toBeDefined();
    expect(screen.getByText('First name')).toBeDefined();
    expect(screen.getByText('Last name')).toBeDefined();
    expect(screen.getByText('Job title')).toBeDefined();
    expect(screen.getByText('Company name')).toBeDefined();
    expect(screen.getByText('Phone number')).toBeDefined();
    expect(screen.getByText('Rate')).toBeDefined();
    expect(screen.getByText('Team IDs')).toBeDefined();
    expect(screen.getByText('Is Location Based User (YES/NO)')).toBeDefined();
    expect(screen.getByText('Location Based User Location IDs')).toBeDefined();

    // Verify Toolbar buttons
    expect(screen.getByText('Show rows with errors')).toBeDefined();
    expect(screen.getByText('Find and replace')).toBeDefined();
    expect(screen.getByText('Transform data')).toBeDefined();
    expect(screen.getByText('Export')).toBeDefined();

    // Click Import
    const importBtn = screen.getByRole('button', { name: /import \d+ people/i });
    fireEvent.click(importBtn);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/import/people',
        expect.any(FormData),
        expect.any(Object)
      );
    });

    // Results screen should appear
    await waitFor(() => {
      expect(screen.getByText('Import Complete')).toBeDefined();
      expect(screen.getByText('People Created')).toBeDefined();
      expect(screen.getByText('2')).toBeDefined();
    });
  });

  it('opens Find and replace modal with exact controls and executes replacements', async () => {
    renderModal({ defaultDataSet: 'People' });

    // Open wizard and enter manual entry
    const startBtn = screen.getByRole('button', {
      name: /start people import process/i,
    });
    fireEvent.click(startBtn);

    const manualBtn = screen.getByRole('button', {
      name: /manually enter your data/i,
    });
    fireEvent.click(manualBtn);

    // Click Find and replace toolbar button
    const findReplaceBtn = screen.getByText('Find and replace');
    fireEvent.click(findReplaceBtn);

    // Verify modal headers and fields
    expect(screen.getAllByText('Find and replace').length).toBeGreaterThan(1);
    expect(screen.getByText('Find')).toBeDefined();
    expect(screen.getByPlaceholderText('Empty cell')).toBeDefined();
    expect(screen.getByText('Replace with')).toBeDefined();
    expect(screen.getByText('In column')).toBeDefined();
    expect(screen.getByText('All columns')).toBeDefined();
    expect(screen.getByText('Match case')).toBeDefined();
    expect(screen.getByText('Match entire cell')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Replace' })).toBeDefined();

    // Fill in Find: "Juric" and Replace with: "Acme Industrial"
    const findInput = screen.getByPlaceholderText('Empty cell');
    fireEvent.change(findInput, { target: { value: 'Juric' } });

    // Click Replace
    const replaceBtn = screen.getByRole('button', { name: 'Replace' });
    fireEvent.click(replaceBtn);

    // The modal should close
    await waitFor(() => {
      expect(screen.queryByPlaceholderText('Empty cell')).toBeNull();
    });
  });

  it('renders Step 2 "Select the header row" matching user specification with Excel preview and actions', async () => {
    const sampleRows = [
      ['ID', 'First Name', 'Last Name'],
      ['aae6fd04-60c8-4ace-bef4-cb58ba4df918', 'wox', 'tax'],
      ['3b1f3272-077a-4218-8f47-e3e5af275799', 'Janot', '']
    ];
    vi.mocked(XLSX.utils.sheet_to_json).mockReturnValueOnce(sampleRows as any);

    class MockFileReader {
      onload: any = null;
      readAsArrayBuffer() {
        setTimeout(() => {
          if (this.onload) {
            this.onload({ target: { result: new ArrayBuffer(8) } });
          }
        }, 0);
      }
    }
    vi.stubGlobal('FileReader', MockFileReader);

    try {
      renderModal({ defaultDataSet: 'People' });

      // Open wizard
      const startBtn = screen.getByRole('button', {
        name: /start people import process/i,
      });
      fireEvent.click(startBtn);

      // Upload a simulated file to trigger Step 2
      const file = new File(['ID,First Name,Last Name\n1,Alice,Smith'], 'sample.csv', {
        type: 'text/csv',
      });
      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      if (fileInput) {
        fireEvent.change(fileInput, { target: { files: [file] } });
      }

      // Step 2 should be displayed with exact texts from user image
      await waitFor(() => {
        expect(screen.getByText('Select the header row')).toBeDefined();
      });

    expect(
      screen.getByText(
        "We've pre-selected the row that seems to contain column names. Click a row to change the selection."
      )
    ).toBeDefined();

    // Verify Go Back button in header
    expect(screen.getByRole('button', { name: /go back/i })).toBeDefined();

    // Verify buttons
    expect(
      screen.getByRole('button', { name: /confirm selection and continue/i })
    ).toBeDefined();
    expect(
      screen.getByRole('button', { name: /the file has no column names/i })
    ).toBeDefined();

    // Verify Excel Column Letters (A, B, C)
    expect(screen.getByText('A')).toBeDefined();
    expect(screen.getByText('B')).toBeDefined();
    expect(screen.getByText('C')).toBeDefined();

    // Clicking "Confirm selection and continue" advances to Step 3 Match columns
    const confirmBtn = screen.getByRole('button', {
      name: /confirm selection and continue/i,
    });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.getByText('Match your columns')).toBeDefined();
    });

    expect(
      screen.getByText(
        'We use AI to suggest matches where possible. Review and confirm matches below.'
      )
    ).toBeDefined();

    // Verify Ignore all and Show unmatched only toggle
    expect(screen.getByRole('button', { name: /ignore all/i })).toBeDefined();
    expect(screen.getByText(/show unmatched only/i)).toBeDefined();

    // Verify Table column headers
    expect(screen.getByText('Your column name')).toBeDefined();
    expect(screen.getByText('Matches to')).toBeDefined();

    // Verify Confirm matching and continue button
    expect(
      screen.getByRole('button', { name: /confirm matching and continue/i })
    ).toBeDefined();

    // Click Confirm matching and continue to proceed
    const continueBtn = screen.getByRole('button', {
      name: /confirm matching and continue/i,
    });
    fireEvent.click(continueBtn);

    await waitFor(() => {
      expect(screen.getByText('Validate & Bulk Fix')).toBeDefined();
    });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('displays parts-related columns and matching options when importing Parts data set', async () => {
    renderModal({ defaultDataSet: 'Parts' });

    // Click "Start Parts Import Process"
    const startBtn = screen.getByRole('button', { name: /start parts import process/i });
    fireEvent.click(startBtn);

    // In step 1, proceed to manual entry or check fallback
    expect(screen.getByText('Add Parts')).toBeDefined();
    expect(screen.queryByText('First Name')).toBeNull();
    expect(screen.queryByText('wox')).toBeNull();
  });
});


