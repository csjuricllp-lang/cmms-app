import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';

export interface User {
    id: string; // userId from the user object
    userOrgId: string;
    organizationId: string;
    name: string;
    email: string;
    firstName?: string;
    lastName?: string;
    roleName?: string;
    assignedLocationIds?: string[];
    teams?: { teamId: string }[];
    activeWoCount?: number;
    compliance?: number;
    shift?: any;
    isActive?: boolean;
    status?: string;
}

export const useUsers = (params?: { status?: string }) => {
    return useQuery<User[]>({
        queryKey: ['users', params],
        queryFn: async () => {
            const response = await api.get('/users', { params });
            return response.data;
        },
    });
};
