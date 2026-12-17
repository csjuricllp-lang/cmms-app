import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';

export interface Shift {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  color?: string;
  workDays: number[];
  usersCount: number;
}

export const useShifts = () => {
  const queryClient = useQueryClient();

  const shiftsQuery = useQuery({
    queryKey: ['shifts'],
    queryFn: async () => {
      try {
        const response = await api.get('/shifts');
        return response.data as Shift[];
      } catch (err: any) {
        if (err?.response?.status === 403) {
          return [] as Shift[];
        }
        throw err;
      }
    },
    retry: (failureCount, error: any) => {
      if (error?.response?.status === 403) return false;
      return failureCount < 2;
    },
  });

  const createShift = useMutation({
    mutationFn: async (data: Partial<Shift> & { userIds?: string[] }) => {
      const response = await api.post('/shifts', data);
      return response.data as Shift;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shifts'] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const updateShift = useMutation({
    mutationFn: async ({ id, ...data }: Partial<Shift> & { id: string; userIds?: string[] }) => {
      const response = await api.patch(`/shifts/${id}`, data);
      return response.data as Shift;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shifts'] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const deleteShift = useMutation({
    mutationFn: async (id: string) => {
      const response = await api.delete(`/shifts/${id}`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shifts'] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  return {
    shifts: shiftsQuery.data || [],
    isLoading: shiftsQuery.isLoading,
    createShift,
    updateShift,
    deleteShift,
  };
};
