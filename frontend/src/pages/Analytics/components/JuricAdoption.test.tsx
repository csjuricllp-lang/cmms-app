import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { JuricAdoption } from './JuricAdoption';

// Mock recharts to avoid jsdom SVG measuring issues
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
  BarChart: ({ children }: any) => <div data-testid="bar-chart">{children}</div>,
  PieChart: ({ children }: any) => <div data-testid="pie-chart">{children}</div>,
  Pie: ({ children }: any) => <div>{children}</div>,
  Cell: () => <div />,
  CartesianGrid: () => <div />,
  XAxis: () => <div />,
  YAxis: () => <div />,
  Tooltip: () => <div />,
  Legend: () => <div data-testid="legend" />,
  Bar: () => <div />,
}));

describe('JuricAdoption Component', () => {
  const mockAdoptionData: any = {
    adoptionMetrics: {
      health: {
        completionPercentage: '85.5',
        onTimePercentage: '92.0',
        pieCharts: {
          hasCategory: { yes: 45, no: 5 },
          hasDueDate: { yes: 48, no: 2 },
          hasAsset: { yes: 40, no: 10 },
          hasLocation: { yes: 42, no: 8 },
        },
      },
      pmHealth: {
        reactiveVsRecurring: { reactive: 15, recurring: 35 },
        assetCoverage: { covered: 28, notCovered: 12 },
      },
      userAdoption: {
        activeUsersLast7Days: 14,
        requestVolume: [
          { name: 'May', value: 8 },
          { name: 'Jun', value: 12 },
          { name: 'Jul', value: 15 },
          { name: 'Aug', value: 9 },
          { name: 'Sep', value: 18 },
          { name: 'Oct', value: 22 },
        ],
      },
      timeReport: {
        percentWithTime: '76.4',
        workerTable: [
          { name: 'John Doe', lastLogged: 'Oct 18', totalTime: 42.5, woCount: 12 },
          { name: 'Sarah Connor', lastLogged: 'Oct 19', totalTime: 38.0, woCount: 9 },
          { name: 'Kyle Reese', lastLogged: 'Oct 16', totalTime: 15.25, woCount: 4 },
        ],
      },
    },
    teamPerformance: {
      monthlyTrend: [
        { name: 'May', created: 20, completed: 18, withTaskList: 14 },
        { name: 'Jun', created: 25, completed: 22, withTaskList: 19 },
        { name: 'Jul', created: 30, completed: 28, withTaskList: 25 },
        { name: 'Aug', created: 28, completed: 26, withTaskList: 21 },
        { name: 'Sep', created: 35, completed: 32, withTaskList: 28 },
        { name: 'Oct', created: 40, completed: 35, withTaskList: 30 },
      ],
    },
  };

  it('renders executive Work Order Health percentage cards and donut charts', () => {
    render(<JuricAdoption data={mockAdoptionData} />);

    expect(screen.getByText('Work Order Health')).toBeDefined();
    expect(screen.getByText('85.5%')).toBeDefined();
    expect(screen.getByText('Completion Percentage')).toBeDefined();
    expect(screen.getByText('92.0%')).toBeDefined();
    expect(screen.getByText('On-Time Percentage')).toBeDefined();

    // 4 Donut chart titles
    expect(screen.getByText('Work Orders with a Category')).toBeDefined();
    expect(screen.getByText('Work Orders with a Due Date')).toBeDefined();
    expect(screen.getByText('Work Orders with an Asset')).toBeDefined();
    expect(screen.getByText('Work Orders with a Location')).toBeDefined();
  });

  it('renders monthly trend bar charts with created vs completed and task lists', () => {
    render(<JuricAdoption data={mockAdoptionData} />);

    expect(screen.getByText('Work Orders Created vs Completed by Month')).toBeDefined();
    expect(screen.getByText('Work Orders Completed vs Task List by Month')).toBeDefined();
    expect(screen.getAllByTestId('bar-chart').length).toBeGreaterThanOrEqual(2);
  });

  it('renders PM Health widgets with reactive vs recurring and asset coverage', () => {
    render(<JuricAdoption data={mockAdoptionData} />);

    expect(screen.getByText('PM Health')).toBeDefined();
    expect(screen.getByText('Reactive vs Recurring Work Orders')).toBeDefined();
    expect(screen.getByText('PM Asset Coverage')).toBeDefined();
    expect(screen.getByText('50 WOs')).toBeDefined();
    expect(screen.getByText('40')).toBeDefined();
    expect(screen.getByText('28')).toBeDefined();
  });

  it('renders User Adoption Health with 7-day active user count and request volume', () => {
    render(<JuricAdoption data={mockAdoptionData} />);

    expect(screen.getByText('User Adoption Health')).toBeDefined();
    expect(screen.getByText('Users Active within 7 Days')).toBeDefined();
    expect(screen.getByText('14')).toBeDefined();
    expect(screen.getByText('Active Users')).toBeDefined();
    expect(screen.getByText('Team Activity')).toBeDefined();
    expect(screen.getByText('Number of Requests Submitted')).toBeDefined();
  });

  it('renders Time by Worker Report table with formatted hours and work order counts', () => {
    render(<JuricAdoption data={mockAdoptionData} />);

    expect(screen.getByText('Time by Worker Report')).toBeDefined();
    expect(screen.getByText('76.4%')).toBeDefined();
    expect(screen.getByText('Percent of Work Orders with Time Logged')).toBeDefined();

    expect(screen.getByText('John Doe')).toBeDefined();
    expect(screen.getByText('42.50 hrs')).toBeDefined();
    expect(screen.getByText('12')).toBeDefined();

    expect(screen.getByText('Sarah Connor')).toBeDefined();
    expect(screen.getByText('38.00 hrs')).toBeDefined();

    expect(screen.getByText('Kyle Reese')).toBeDefined();
    expect(screen.getByText('15.25 hrs')).toBeDefined();
  });

  it('handles empty workerTable with graceful empty state', () => {
    const emptyWorkerData: any = {
      adoptionMetrics: {
        ...mockAdoptionData.adoptionMetrics,
        timeReport: {
          percentWithTime: '0.0',
          workerTable: [],
        },
      },
    };

    render(<JuricAdoption data={emptyWorkerData} />);
    expect(screen.getByText('No time logs recorded in this period')).toBeDefined();
  });

  it('handles completely empty or null data without crashing', () => {
    render(<JuricAdoption data={{} as any} />);
    expect(screen.getByText('Juric Adoption Metrics')).toBeDefined();
    expect(screen.getAllByText('0.0%').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('No work orders recorded in this period')).toBeDefined();
    expect(screen.getByText('No assets configured in this organization')).toBeDefined();
  });
});
