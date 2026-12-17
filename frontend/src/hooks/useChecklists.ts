import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import toast from 'react-hot-toast';

export interface Checklist {
    id: string;
    title: string;
    description?: string;
}

export const useChecklists = () => {
    return useQuery<Checklist[]>({
        queryKey: ['checklists'],
        queryFn: async () => {
            const response = await api.get('/checklists');
            return response.data;
        },
    });
};

export const useBulkDeleteChecklists = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (ids: string[]) => {
            const response = await api.post('/checklists/bulk-delete', { ids });
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['checklists'] });
            toast.success('Checklists deleted successfully');
        },
        onError: (error: any) => {
            toast.error(error.response?.data?.message || 'Failed to delete checklists');
        }
    });
};
