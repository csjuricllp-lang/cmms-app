import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';
import { JsonDiffViewer } from './JsonDiffViewer';

describe('JsonDiffViewer Component', () => {
    const mockUsers = [
        { id: '3f2a3311-0000-0000-0000-000000000000', name: 'Mathew Vance', email: 'mathew@example.com' },
        { id: 'usr-456', name: 'Sarah Connor', email: 'sarah@example.com' }
    ];

    it('renders initial properties accurately for created records', () => {
        render(
            <JsonDiffViewer 
                oldData={null}
                newData={{
                    title: 'Quarterly Electrical Panel Inspection',
                    workOrderNo: 34,
                }}
            />
        );

        expect(screen.getByText('Title')).toBeInTheDocument();
        expect(screen.getByText('Quarterly Electrical Panel Inspection')).toBeInTheDocument();
        expect(screen.getByText('Work Order #')).toBeInTheDocument();
        expect(screen.getByText('34')).toBeInTheDocument();
    });

    it('resolves raw UUIDs for user fields into human-readable names', () => {
        render(
            <JsonDiffViewer 
                oldData={null}
                newData={{
                    assignedToId: '3f2a3311-0000-0000-0000-000000000000',
                    userId: 'usr-456'
                }}
                users={mockUsers}
            />
        );

        // Check field headers
        expect(screen.getByText('Assigned Technician')).toBeInTheDocument();
        expect(screen.getByText('Initiating User')).toBeInTheDocument();

        // Check resolved user names
        expect(screen.getByText(/Mathew Vance/)).toBeInTheDocument();
        expect(screen.getByText(/Sarah Connor/)).toBeInTheDocument();
    });

    it('displays modified fields with both old value and new value', () => {
        render(
            <JsonDiffViewer 
                oldData={{
                    status: 'OPEN',
                    priority: 'MEDIUM'
                }}
                newData={{
                    status: 'IN_PROGRESS',
                    priority: 'HIGH'
                }}
            />
        );

        expect(screen.getByText('Status State')).toBeInTheDocument();
        expect(screen.getByText('Priority Level')).toBeInTheDocument();
        expect(screen.getByText('OPEN')).toBeInTheDocument();
        expect(screen.getByText('IN_PROGRESS')).toBeInTheDocument();
        expect(screen.getByText('MEDIUM')).toBeInTheDocument();
        expect(screen.getByText('HIGH')).toBeInTheDocument();
    });

    it('filters out internal plumbing keys like id, organizationId, and updatedAt', () => {
        render(
            <JsonDiffViewer 
                oldData={{
                    id: '12345',
                    organizationId: 'org-1',
                    updatedAt: '2026-11-11T10:00:00Z',
                    title: 'Old Title'
                }}
                newData={{
                    id: '12345',
                    organizationId: 'org-1',
                    updatedAt: '2026-11-11T10:05:00Z',
                    title: 'New Title'
                }}
            />
        );

        expect(screen.queryByText('Organization Id')).not.toBeInTheDocument();
        expect(screen.queryByText('Updated At')).not.toBeInTheDocument();
        expect(screen.getByText('Title')).toBeInTheDocument();
    });

    it('displays empty message when no significant keys have changed', () => {
        render(
            <JsonDiffViewer 
                oldData={{ id: '123', updatedAt: 'old' }}
                newData={{ id: '123', updatedAt: 'new' }}
            />
        );

        expect(screen.getByText(/No significant data modifications recorded in payload/i)).toBeInTheDocument();
    });
});

