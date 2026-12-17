import { describe, it, expect } from 'vitest';
import { mapWorkOrder } from './workOrderMapper';

describe('workOrderMapper', () => {
    it('should correctly normalize status, priority, and flatten related objects for the UI', () => {
        const mockBackendWorkOrder = {
            id: 'wo-123',
            workOrderNo: 1050,
            status: 'IN_PROGRESS',
            priority: 'CRITICAL',
            location: { name: 'Main Warehouse' },
            asset: { name: 'Conveyor Belt A' },
            assignedTo: { user: { name: 'John Doe' } },
            checklist: {
                items: [
                    { id: 'task-1', task: 'Check motor vibration', dataType: 'PASS_FAIL', isRequired: true }
                ]
            },
            checklistResponses: [
                { checklistItemId: 'task-1', passed: false, responseValue: 'Vibration too high' }
            ],
            plannedParts: [
                { partId: 'part-1', quantity: 2, part: { name: 'V-Belt' } }
            ]
        };

        const result = mapWorkOrder(mockBackendWorkOrder);

        // Asserts nested objects are flattened correctly
        expect(result.locationName).toBe('Main Warehouse');
        expect(result.assetName).toBe('Conveyor Belt A');
        expect(result.assignee).toBe('John Doe');
        
        // Asserts status and priority are normalized
        expect(result.status).toBe('In Progress');
        expect(result.priority).toBe('Critical');
        expect(result.woNumber).toBe('1050');

        // Asserts Checklist mapping to UI tasks works
        expect(result.tasks.length).toBe(1);
        expect(result.tasks[0].status).toBe('Failed'); // Because passed is false
        expect(result.tasks[0].type).toBe('Inspection');
        
        // Asserts Planned Parts mapping works
        expect(result.parts.length).toBe(1);
        expect(result.parts[0].name).toBe('V-Belt');
        expect(result.parts[0].quantity).toBe(2);
    });
});
