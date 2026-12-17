import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { AcceptInvitationPage } from './AcceptInvitation';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import React from 'react';
import { api } from '../lib/api';

vi.mock('lucide-react', () => {
    const icon = (props: any) => <span {...props} />;
    return {
        Shield: icon,
        Key: icon,
        User: icon,
        CircleCheck: icon,
        AlertCircle: icon,
        Loader2: icon,
        ArrowRight: icon,
    };
});

vi.mock('../lib/api', () => ({
    api: {
        get: vi.fn(),
        post: vi.fn(),
    },
}));

vi.mock('../store/useThemeStore', () => ({
    useThemeStore: {
        getState: () => ({
            setTheme: vi.fn(),
            setAccentColor: vi.fn(),
        }),
    },
}));

describe('AcceptInvitationPage - Name Auto-Read & Pre-fill', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('should automatically pre-fill the name field with the name entered when the invitation was sent (e.g. Luke)', async () => {
        (api.get as any).mockResolvedValueOnce({
            data: {
                email: 'luke@example.com',
                name: 'Luke',
                organization: { name: 'Juric Facilities' },
                status: 'PENDING',
                expiresAt: new Date(Date.now() + 86400000).toISOString(),
            },
        });

        render(
            <MemoryRouter initialEntries={['/accept-invitation/token-luke-123']}>
                <Routes>
                    <Route path="/accept-invitation/:token" element={<AcceptInvitationPage />} />
                </Routes>
            </MemoryRouter>
        );

        await waitFor(() => {
            const nameInput = screen.getByPlaceholderText('Your Full Name') as HTMLInputElement;
            expect(nameInput).toBeDefined();
            expect(nameInput.value).toBe('Luke');
        });
    });

    it('should keep the name field empty if no optional name was entered when sending the invite', async () => {
        (api.get as any).mockResolvedValueOnce({
            data: {
                email: 'unnamed@example.com',
                name: '',
                organization: { name: 'Juric Facilities' },
                status: 'PENDING',
                expiresAt: new Date(Date.now() + 86400000).toISOString(),
            },
        });

        render(
            <MemoryRouter initialEntries={['/accept-invitation/token-unnamed-456']}>
                <Routes>
                    <Route path="/accept-invitation/:token" element={<AcceptInvitationPage />} />
                </Routes>
            </MemoryRouter>
        );

        await waitFor(() => {
            const nameInput = screen.getByPlaceholderText('Your Full Name') as HTMLInputElement;
            expect(nameInput).toBeDefined();
            expect(nameInput.value).toBe('');
        });
    });
});
