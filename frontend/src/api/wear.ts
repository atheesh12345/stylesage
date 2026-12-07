import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { StatsResponse, WearEntryDto, WearUpsert } from '@stylesage/shared';
import { api } from './client';
import { addDays, localDate, startOfWeek } from '../lib/dates';

export function useWearRange(from: string, to: string) {
  return useQuery({
    queryKey: ['wear', from, to],
    queryFn: () => api<{ entries: WearEntryDto[] }>(`/wear?from=${from}&to=${to}`),
    staleTime: 60_000,
  });
}

/** The Monday–Sunday week containing `date`. */
export function useWearWeek(date: string) {
  const from = startOfWeek(date);
  return useWearRange(from, addDays(from, 6));
}

export function useStats() {
  const today = localDate();
  return useQuery({ queryKey: ['stats', today], queryFn: () => api<StatsResponse>(`/stats?today=${today}`), staleTime: 60_000 });
}

function useInvalidateWear() {
  const qc = useQueryClient();
  return () =>
    Promise.all(['wear', 'stats', 'items', 'recommendations'].map((k) => qc.invalidateQueries({ queryKey: [k] })));
}

export function useLogWear() {
  const invalidate = useInvalidateWear();
  return useMutation({
    mutationFn: ({ date, ...body }: WearUpsert & { date: string }) => api<{ entry: WearEntryDto }>(`/wear/${date}`, { method: 'PUT', body }),
    onSuccess: invalidate,
  });
}

/** "I wore this today". */
export function useWearToday() {
  const log = useLogWear();
  return {
    ...log,
    mutate: (body: WearUpsert) => log.mutate({ ...body, date: localDate() }),
  };
}

export function useDeleteWear() {
  const invalidate = useInvalidateWear();
  return useMutation({
    mutationFn: (date: string) => api<void>(`/wear/${date}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}
