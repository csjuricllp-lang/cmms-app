import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';

const EMPTY_ROLES: Role[] = [];
const EMPTY_PERMISSIONS: Permission[] = [];

export interface Permission {
    id: string;
    key: string;
    name: string;
    description?: string;
}

export interface Role {
    id: string;
    name: string;
    description?: string;
    isSystem: boolean;
    permissions: Permission[];
    externalId?: string | null;
    /** Default permission keys of a built-in role; null for a role made in Settings. */
    defaultPermissions?: string[] | null;
    hasDefault?: boolean;
    /** A built-in role whose permissions an admin changed from the default. */
    isCustomized?: boolean;
    /** Owner / Administrator: always full access, not edited. */
    isFullAccess?: boolean;
    organizationId?: string;
    _count?: {
        userOrganizations: number;
    };
}

export const useRoles = () => {
    const queryClient = useQueryClient();

    const rolesQuery = useQuery<Role[]>({
        queryKey: ['roles'],
        queryFn: async () => {
            const response = await api.get('/roles');
            return response.data;
        },
    });

    const permissionsQuery = useQuery<Permission[]>({
        queryKey: ['permissions'],
        queryFn: async () => {
            const response = await api.get('/roles/permissions');
            return response.data;
        },
    });

    const createRole = useMutation({
        mutationFn: async (data: any) => {
            const response = await api.post('/roles', data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['roles'] });
        },
    });

    const updateRole = useMutation({
        mutationFn: async ({ id, ...data }: any) => {
            const response = await api.patch(`/roles/${id}`, data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['roles'] });
        },
    });

    const resetRole = useMutation({
        mutationFn: async (id: string) => {
            const response = await api.post(`/roles/${id}/reset`);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['roles'] });
        },
    });

    const deleteRole = useMutation({
        mutationFn: async (id: string) => {
            await api.delete(`/roles/${id}`);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['roles'] });
        },
    });

    const roles = rolesQuery.data ?? EMPTY_ROLES;
    const permissions = permissionsQuery.data ?? EMPTY_PERMISSIONS;

    return {
        roles,
        data: roles,
        isLoadingRoles: rolesQuery.isLoading,
        isLoading: rolesQuery.isLoading,
        permissions,
        isLoadingPermissions: permissionsQuery.isLoading,
        createRole,
        updateRole,
        resetRole,
        deleteRole,
    };
};
