import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { AssetDowntime } from './AssetDowntime';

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

describe('AssetDowntime Component', () => {
  const mockDowntimeData: any = {
    assetDowntime: {
      status: {
        utilization: '97.2',
        operational: 8,
        nonOperational: 2,
      },
      topAssets: [
        {
          id: 'a1',
          name: 'Centrifugal Pump #1',
          location: 'Water Treatment Plant',
          status: 'OPERATIONAL',
          downtimeHours: '4.5',
          events: 2,
          utilization: '97.5',
        },
        {
          id: 'a2',
          name: 'Main Conveyor Belt',
          location: 'Packaging Line',
          status: 'DOWN',
          downtimeHours: '12.0',
          events: 4,
          utilization: '83.3',
        },
        {
          id: 'a3',
          name: 'Air Compressor Unit',
          location: 'Utility Room',
          status: 'MAINTENANCE',
          downtimeHours: '6.0',
          events: 1,
          utilization: '91.7',
        },
      ],
      locationUtilization: [
        { name: 'Water Treatment Plant', value: 98.2 },
        { name: 'Packaging Line', value: 89.5 },
      ],
      categoryUtilization: [
        { name: 'Pumps', value: 97.8 },
        { name: 'Conveyors', value: 86.4 },
      ],
      utilizationOverTime: [
        { name: 'Mon', value: 99.0 },
        { name: 'Tue', value: 98.5 },
        { name: 'Wed', value: 95.0 },
        { name: 'Thu', value: 96.2 },
        { name: 'Fri', value: 97.4 },
        { name: 'Sat', value: 100.0 },
        { name: 'Sun', value: 100.0 },
      ],
      downtimeHistory: [
        { name: 'Mon', events: 0 },
        { name: 'Tue', events: 1 },
        { name: 'Wed', events: 2 },
        { name: 'Thu', events: 1 },
        { name: 'Fri', events: 1 },
        { name: 'Sat', events: 0 },
        { name: 'Sun', events: 0 },
      ],
    },
  };

  it('renders fleet availability & health overview cards correctly', () => {
    render(<AssetDowntime data={mockDowntimeData} />);

    expect(screen.getByText('Fleet Availability & Health')).toBeDefined();
    expect(screen.getByText('Availability')).toBeDefined();
    expect(screen.getByText('97.2%')).toBeDefined();
    expect(screen.getByText('Operational')).toBeDefined();
    expect(screen.getByText('8')).toBeDefined();
    expect(screen.getByText('80% of assets online')).toBeDefined(); // 8 / 10 = 80%
    expect(screen.getByText('Offline / Down')).toBeDefined();
    expect(screen.getAllByText('2').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Monitored Fleet')).toBeDefined();
    expect(screen.getByText('10')).toBeDefined(); // 8 + 2 = 10
  });

  it('renders 7-day fleet availability trend chart', () => {
    render(<AssetDowntime data={mockDowntimeData} />);

    expect(screen.getByText('7-Day Fleet Availability Trend')).toBeDefined();
    expect(screen.getByText('Daily operational uptime percentage across all assets')).toBeDefined();
    expect(screen.getByTestId('area-chart')).toBeDefined();
  });

  it('renders top assets with most downtime table with status badges and percentages', () => {
    render(<AssetDowntime data={mockDowntimeData} />);

    expect(screen.getByText('Assets With Most Downtime')).toBeDefined();
    expect(screen.getByText('Centrifugal Pump #1')).toBeDefined();
    expect(screen.getByText('Water Treatment Plant')).toBeDefined();
    expect(screen.getByText('4.5h')).toBeDefined();
    expect(screen.getByText('97.5%')).toBeDefined();

    expect(screen.getByText('Main Conveyor Belt')).toBeDefined();
    expect(screen.getByText('DOWN')).toBeDefined();
    expect(screen.getByText('12.0h')).toBeDefined();
    expect(screen.getByText('83.3%')).toBeDefined();

    expect(screen.getByText('Air Compressor Unit')).toBeDefined();
    expect(screen.getByText('MAINTENANCE')).toBeDefined();
  });

  it('renders table empty state when topAssets is empty', () => {
    const emptyTopAssetsData: any = {
      assetDowntime: {
        ...mockDowntimeData.assetDowntime,
        topAssets: [],
      },
    };

    render(<AssetDowntime data={emptyTopAssetsData} />);
    expect(screen.getByText('No Asset Downtime Recorded')).toBeDefined();
    expect(screen.getByText(/All active assets have operated at full availability/)).toBeDefined();
  });

  it('renders geographic and category utilization charts', () => {
    render(<AssetDowntime data={mockDowntimeData} />);

    expect(screen.getByText('Utilization % by Location')).toBeDefined();
    expect(screen.getByText('Utilization % by Category')).toBeDefined();
    expect(screen.getAllByTestId('bar-chart').length).toBe(2);
  });

  it('renders location and category empty states when lists are empty', () => {
    const emptyBreakoutsData: any = {
      assetDowntime: {
        ...mockDowntimeData.assetDowntime,
        locationUtilization: [],
        categoryUtilization: [],
      },
    };

    render(<AssetDowntime data={emptyBreakoutsData} />);
    expect(screen.getByText('No Location Records')).toBeDefined();
    expect(screen.getByText('No Category Records')).toBeDefined();
  });

  it('handles empty utilizationOverTime gracefully', () => {
    const noTrendData: any = {
      assetDowntime: {
        ...mockDowntimeData.assetDowntime,
        utilizationOverTime: [],
      },
    };

    render(<AssetDowntime data={noTrendData} />);
    expect(screen.getByText('No Historical Availability Data')).toBeDefined();
  });
});
