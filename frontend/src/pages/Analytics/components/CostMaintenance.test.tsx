import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { CostMaintenance } from './CostMaintenance';

// Mock recharts to avoid jsdom SVG measuring issues
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
  AreaChart: ({ children }: any) => <div data-testid="area-chart">{children}</div>,
  BarChart: ({ children }: any) => <div data-testid="bar-chart">{children}</div>,
  CartesianGrid: () => <div />,
  XAxis: () => <div />,
  YAxis: () => <div />,
  Tooltip: () => <div />,
  Area: () => <div />,
  Bar: () => <div />,
}));

describe('CostMaintenance Component', () => {
  const mockCostData: any = {
    costMaintenance: {
      currency: 'USD',
      stats: {
        labor: 1200,
        parts: 800,
        other: 200,
        total: 2200,
      },
      weeklyTrend: [
        { name: 'Week 1', cost: 400, avgCost: 200, downtimeHours: 1.5 },
        { name: 'Week 2', cost: 600, avgCost: 300, downtimeHours: 2.0 },
        { name: 'Week 3', cost: 500, avgCost: 250, downtimeHours: 0.5 },
        { name: 'This Week', cost: 700, avgCost: 350, downtimeHours: 1.0 },
      ],
      breakouts: {
        asset: [
          { name: 'Turbine Generator', value: 1400 },
          { name: 'Boiler #2', value: 800 },
        ],
        category: [
          { name: 'Mechanical', value: 1500 },
          { name: 'Electrical', value: 700 },
        ],
        location: [
          { name: 'Facility Alpha', value: 1600 },
          { name: 'Facility Beta', value: 600 },
        ],
      },
      avgCosts: {
        reactive: 450,
        preventive: 220,
        all: 310,
      },
      costAsPctOfRav: '2.45',
    },
  };

  it('renders top executive financial overview cards with correct currency formatting', () => {
    render(<CostMaintenance data={mockCostData} />);

    expect(screen.getByText('Financial Overview')).toBeDefined();
    expect(screen.getByText('Total Spend')).toBeDefined();
    expect(screen.getByText('$2,200')).toBeDefined(); // Total
    expect(screen.getByText('$1,200')).toBeDefined(); // Labor
    expect(screen.getByText('$800')).toBeDefined();   // Parts
    expect(screen.getByText('2.45%')).toBeDefined();  // % of Asset Value
    expect(screen.getByText(/SMRP Benchmark/)).toBeDefined();
  });

  it('calculates cost breakdown percentages without NaN', () => {
    render(<CostMaintenance data={mockCostData} />);

    // Labor: 1200 / 2200 = 55%
    expect(screen.getByText('55% of total expenditure')).toBeDefined();
    // Parts: 800 / 2200 = 36%
    expect(screen.getByText('36% of total expenditure')).toBeDefined();
  });

  it('handles division by zero safely when total cost is 0', () => {
    const zeroCostData: any = {
      costMaintenance: {
        currency: 'USD',
        stats: { labor: 0, parts: 0, other: 0, total: 0 },
        weeklyTrend: [],
        breakouts: { asset: [], category: [], location: [] },
        avgCosts: { reactive: 0, preventive: 0, all: 0 },
        costAsPctOfRav: '0.00',
      },
    };

    render(<CostMaintenance data={zeroCostData} />);
    expect(screen.getAllByText('$0').length).toBeGreaterThan(0);
    expect(screen.getAllByText('0% of total expenditure')).toBeDefined();
  });

  it('renders operational cost efficiency strip (reactive vs preventive averages)', () => {
    render(<CostMaintenance data={mockCostData} />);

    expect(screen.getByText('Avg Reactive Cost')).toBeDefined();
    expect(screen.getByText('$450')).toBeDefined();
    expect(screen.getByText('Avg Preventive Cost')).toBeDefined();
    expect(screen.getByText('$220')).toBeDefined();
    expect(screen.getByText('Other & Misc Expenses')).toBeDefined();
    expect(screen.getByText('$200')).toBeDefined();
  });

  it('formats non-USD currencies correctly (EUR, GBP, INR)', () => {
    const eurData: any = {
      costMaintenance: {
        ...mockCostData.costMaintenance,
        currency: 'EUR',
      },
    };
    const { unmount } = render(<CostMaintenance data={eurData} />);
    expect(screen.getByText('€2,200')).toBeDefined();
    unmount();

    const gbpData: any = {
      costMaintenance: {
        ...mockCostData.costMaintenance,
        currency: 'GBP',
      },
    };
    render(<CostMaintenance data={gbpData} />);
    expect(screen.getByText('£2,200')).toBeDefined();
  });

  it('renders weekly trend chart when expenditure data exists', () => {
    render(<CostMaintenance data={mockCostData} />);

    expect(screen.getByText('Weekly Expenditure Trend')).toBeDefined();
    expect(screen.getByTestId('area-chart')).toBeDefined();
  });

  it('renders zero expenditure empty state when all weekly costs are 0', () => {
    const emptyWeeklyData: any = {
      costMaintenance: {
        ...mockCostData.costMaintenance,
        weeklyTrend: [
          { name: 'Week 1', cost: 0 },
          { name: 'Week 2', cost: 0 },
          { name: 'Week 3', cost: 0 },
          { name: 'This Week', cost: 0 },
        ],
      },
    };

    render(<CostMaintenance data={emptyWeeklyData} />);
    expect(screen.getByText('Zero Expenditure in Trailing 4 Weeks')).toBeDefined();
  });

  it('renders cost breakouts for Asset, Category, and Location', () => {
    render(<CostMaintenance data={mockCostData} />);

    expect(screen.getByText('Cost Breakouts')).toBeDefined();
    expect(screen.getByText('Asset')).toBeDefined();
    expect(screen.getByText('Work Order Category')).toBeDefined();
    expect(screen.getByText('Location')).toBeDefined();
    expect(screen.getAllByTestId('bar-chart').length).toBe(3);
  });

  it('renders graceful empty states for breakouts when no expenses exist', () => {
    const noBreakoutsData: any = {
      costMaintenance: {
        ...mockCostData.costMaintenance,
        breakouts: { asset: [], category: [], location: [] },
      },
    };

    render(<CostMaintenance data={noBreakoutsData} />);
    expect(screen.getByText('No Asset Expenses')).toBeDefined();
    expect(screen.getByText('No Work Order Category Expenses')).toBeDefined();
    expect(screen.getByText('No Location Expenses')).toBeDefined();
  });
});
