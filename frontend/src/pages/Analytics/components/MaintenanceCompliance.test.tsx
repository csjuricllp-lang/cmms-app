import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { MaintenanceCompliance } from './MaintenanceCompliance';

// Mock recharts to avoid jsdom SVG measuring issues
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
  PieChart: ({ children }: any) => <div data-testid="pie-chart">{children}</div>,
  Pie: ({ children }: any) => <div>{children}</div>,
  Cell: () => <div />,
  AreaChart: ({ children }: any) => <div data-testid="area-chart">{children}</div>,
  Area: () => <div />,
  CartesianGrid: () => <div />,
  XAxis: () => <div />,
  YAxis: () => <div />,
  Tooltip: () => <div />,
  Legend: () => <div data-testid="legend" />,
}));

describe('MaintenanceCompliance Component', () => {
  const mockComplianceData: any = {
    complianceMetrics: {
      summary: {
        total: 10,
        compliant: 8,
        nonCompliant: 2,
        rate: '80.0',
      },
      byPriority: [
        { name: 'CRITICAL', value: 2 },
        { name: 'HIGH', value: 3 },
        { name: 'MEDIUM', value: 4 },
        { name: 'LOW', value: 1 },
      ],
      scheduleCompliance: 80,
      monthlyTrend: [
        { name: 'May', rate: 75 },
        { name: 'Jun', rate: 80 },
        { name: 'Jul', rate: 70 },
        { name: 'Aug', rate: 85 },
        { name: 'Sep', rate: 90 },
        { name: 'Oct', rate: 80 },
      ],
      hoursToPlanning: {
        estimated: 32.5,
        actual: 28.75,
      },
    },
  };

  it('renders without crashing with empty / undefined data', () => {
    const { container } = render(<MaintenanceCompliance data={{} as any} />);
    expect(screen.getByText('Maintenance Compliance')).toBeDefined();
    expect(screen.getByText('Count')).toBeDefined();
    expect(screen.getByText('Compliant Count')).toBeDefined();
    expect(screen.getByText('Non-Compliant Count')).toBeDefined();
    expect(screen.getByText('No completed work orders')).toBeDefined();
    expect(container).toBeDefined();
  });

  it('renders header, description, and big stats correctly', () => {
    render(<MaintenanceCompliance data={mockComplianceData} />);
    expect(screen.getByText('Maintenance Compliance')).toBeDefined();
    expect(
      screen.getByText('What does our compliance look like for completed work orders?')
    ).toBeDefined();

    expect(screen.getAllByText('10').length).toBe(2); // In stat card and donut center
    expect(screen.getByText('8')).toBeDefined(); // compliant count
    expect(screen.getByText('2')).toBeDefined(); // non-compliant count
  });

  it('renders By Priority widget with donut chart', () => {
    render(<MaintenanceCompliance data={mockComplianceData} />);
    expect(screen.getByText('By Priority')).toBeDefined();
    expect(screen.getByTestId('pie-chart')).toBeDefined();
    expect(screen.getByText('Total WOs')).toBeDefined();
  });

  it('renders Monthly Compliance widget with area chart', () => {
    render(<MaintenanceCompliance data={mockComplianceData} />);
    expect(screen.getByText('Monthly Compliance')).toBeDefined();
    expect(screen.getByTestId('area-chart')).toBeDefined();
  });

  it('renders Compliance Rate radial gauge', () => {
    render(<MaintenanceCompliance data={mockComplianceData} />);
    expect(screen.getByText('Compliance Rate')).toBeDefined();
    expect(screen.getByText('80.0%')).toBeDefined();
    expect(screen.getByText('Rate')).toBeDefined();
  });

  it('renders Schedule Compliance speedometer gauge', () => {
    render(<MaintenanceCompliance data={mockComplianceData} />);
    const elements = screen.getAllByText('Schedule Compliance');
    expect(elements.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('80%')).toBeDefined();
  });

  it('renders Actual Hours vs Planned comparison correctly', () => {
    render(<MaintenanceCompliance data={mockComplianceData} />);
    expect(screen.getByText('Actual Hours vs Planned')).toBeDefined();
    expect(screen.getByText('32.5')).toBeDefined();
    expect(screen.getByText('Estimated Hours')).toBeDefined();
    expect(screen.getByText('28.75')).toBeDefined();
    expect(screen.getByText('Total Time Spent (hrs)')).toBeDefined();
  });

  it('handles zero values and edge cases gracefully', () => {
    const zeroData: any = {
      complianceMetrics: {
        summary: { total: 0, compliant: 0, nonCompliant: 0, rate: '0.0' },
        byPriority: [],
        scheduleCompliance: 0,
        monthlyTrend: [],
        hoursToPlanning: { estimated: 0, actual: 0 },
      },
    };
    render(<MaintenanceCompliance data={zeroData} />);
    expect(screen.getByText('0.0%')).toBeDefined();
    expect(screen.getByText('0%')).toBeDefined();
    expect(screen.getByText('0.0')).toBeDefined();
    expect(screen.getByText('0.00')).toBeDefined();
  });
});
