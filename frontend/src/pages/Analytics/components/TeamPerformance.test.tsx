import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { TeamPerformance } from './TeamPerformance';

// Mock recharts to avoid jsdom SVG measuring issues
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
  BarChart: ({ children }: any) => <div data-testid="bar-chart">{children}</div>,
  CartesianGrid: () => <div />,
  XAxis: () => <div />,
  YAxis: () => <div />,
  Tooltip: () => <div />,
  Bar: () => <div />,
  PieChart: ({ children }: any) => <div data-testid="pie-chart">{children}</div>,
  Pie: () => <div />,
  Cell: () => <div />,
}));

describe('TeamPerformance Component', () => {
  const mockDataWithValues: any = {
    overview: {
      totalWorkOrders: 20,
    },
    statusReport: {
      summary: {
        completed: 15,
      },
    },
    teamPerformance: {
      monthlyTrend: [
        { name: 'May', created: 3, completed: 2 },
        { name: 'Jun', created: 4, completed: 3 },
        { name: 'Jul', created: 5, completed: 4 },
        { name: 'Aug', created: 2, completed: 2 },
        { name: 'Sep', created: 3, completed: 2 },
        { name: 'Oct', created: 3, completed: 2 },
      ],
      topTechnicians: [
        { name: 'Alex Technician', count: 8, avatar: 'AT', userOrgId: 'u1' },
        { name: 'Team: Alpha Squad', count: 5, avatar: 'T', isTeam: true },
        { name: 'Bob Smith', count: 2, avatar: 'BS', userOrgId: 'u2' },
      ],
      topLocations: [
        { name: 'Main Plant A', count: 9 },
        { name: 'Warehouse B', count: 4 },
      ],
      typeMix: [
        { name: 'Preventive', value: 12, color: '#4F46E5' },
        { name: 'Reactive', value: 8, color: '#F43F5E' },
      ],
      backlog: {
        priority: {
          CRITICAL: 2,
          HIGH: 1,
          MEDIUM: 1,
          LOW: 1,
          NONE: 0,
        },
        type: {
          PREVENTIVE: 3,
          REACTIVE: 2,
          OTHER: 0,
        },
        deferred: 1,
        total: 5,
      },
    },
  };

  it('renders Work Order Completion Rate widget with correct percentage calculation', () => {
    render(<TeamPerformance data={mockDataWithValues} />);

    expect(screen.getByText('Work Order Completion Rate')).toBeDefined();
    expect(screen.getByText('Execution Velocity')).toBeDefined();
    expect(screen.getByText('20')).toBeDefined(); // Created
    expect(screen.getByText('15')).toBeDefined(); // Completed
    expect(screen.getByText('75.0%')).toBeDefined(); // (15 / 20) * 100 = 75.0%
  });

  it('handles division by zero in completion rate when totalWorkOrders is 0', () => {
    const emptyData: any = {
      overview: { totalWorkOrders: 0 },
      statusReport: { summary: { completed: 0 } },
      teamPerformance: {
        monthlyTrend: [],
        topTechnicians: [],
        topLocations: [],
        typeMix: [],
        backlog: { priority: { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, NONE: 0 }, type: { PREVENTIVE: 0, REACTIVE: 0, OTHER: 0 }, deferred: 0, total: 0 },
      },
    };

    render(<TeamPerformance data={emptyData} />);
    expect(screen.getByText('0.0%')).toBeDefined();
  });

  it('renders Maintenance Type Mix with breakdown pills and percentages', () => {
    render(<TeamPerformance data={mockDataWithValues} />);

    expect(screen.getByText('Preventive vs. Reactive Mix')).toBeDefined();
    expect(screen.getByText('Maintenance Balance')).toBeDefined();
    expect(screen.getByText(/Preventive:/)).toBeDefined();
    expect(screen.getByText(/Reactive:/)).toBeDefined();
  });

  it('renders Maintenance Type Mix empty state when no mix records exist', () => {
    const noMixData: any = {
      teamPerformance: {
        typeMix: [],
        backlog: { priority: {}, type: {}, total: 0, deferred: 0 },
      },
    };

    render(<TeamPerformance data={noMixData} />);
    expect(screen.getByText('No Maintenance Records')).toBeDefined();
  });

  it('renders Operational Backlog & Workload Health with priority cards and urgency banner', () => {
    render(<TeamPerformance data={mockDataWithValues} />);

    expect(screen.getByText('Operational Backlog & Workload Health')).toBeDefined();
    expect(screen.getByText('Active Outstanding Work Orders')).toBeDefined();
    expect(screen.getByText(/3 Critical \/ High Priority/)).toBeDefined(); // 2 + 1 = 3
    expect(screen.getByText('Total Backlog')).toBeDefined();
    expect(screen.getByText('Deferred Work')).toBeDefined();
    expect(screen.getByText('Preventive PMs')).toBeDefined();
  });

  it('renders zero backlog state cleanly when backlog.total is 0', () => {
    const zeroBacklogData: any = {
      teamPerformance: {
        backlog: {
          priority: { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, NONE: 0 },
          type: { PREVENTIVE: 0, REACTIVE: 0, OTHER: 0 },
          deferred: 0,
          total: 0,
        },
      },
    };

    render(<TeamPerformance data={zeroBacklogData} />);
    expect(screen.getByText('Zero backlog — All work orders completed!')).toBeDefined();
  });

  it('renders Top Technicians & Teams with team badges and member avatars', () => {
    render(<TeamPerformance data={mockDataWithValues} />);

    expect(screen.getByText('Completed Work Orders - Top Technicians & Teams')).toBeDefined();
    expect(screen.getByText('Alex Technician')).toBeDefined();
    expect(screen.getByText('Team: Alpha Squad')).toBeDefined();
    expect(screen.getByText('Assigned Team')).toBeDefined();
  });

  it('renders Top Technicians empty state when no completions exist', () => {
    const noCompletionsData: any = {
      teamPerformance: {
        topTechnicians: [],
      },
    };

    render(<TeamPerformance data={noCompletionsData} />);
    expect(screen.getByText('No Completions Yet')).toBeDefined();
  });

  it('renders Top Locations with names and counts', () => {
    render(<TeamPerformance data={mockDataWithValues} />);

    expect(screen.getByText('Completed Work Orders - Top Locations')).toBeDefined();
    expect(screen.getByText('Main Plant A')).toBeDefined();
    expect(screen.getByText('Warehouse B')).toBeDefined();
  });

  it('renders Top Locations empty state when no locations have completed work', () => {
    const noLocationsData: any = {
      teamPerformance: {
        topLocations: [],
      },
    };

    render(<TeamPerformance data={noLocationsData} />);
    expect(screen.getByText('No Location Records')).toBeDefined();
  });
});
