import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LoginInput, ProfileUpdate, PublicUser, SignupInput } from '@stylesage/shared';
import { api } from './client';

export const meKey = ['me'] as const;

export function useMe() {
  return useQuery({
    queryKey: meKey,
    queryFn: async () => (await api<{ user: PublicUser | null }>('/auth/session')).user,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

function useSetMe() {
  const qc = useQueryClient();
  return (user: PublicUser | null) => qc.setQueryData(meKey, user);
}

export function useLogin() {
  const setMe = useSetMe();
  return useMutation({
    mutationFn: (input: LoginInput) => api<{ user: PublicUser }>('/auth/login', { method: 'POST', body: input }),
    onSuccess: ({ user }) => setMe(user),
  });
}

export function useSignup() {
  const setMe = useSetMe();
  return useMutation({
    mutationFn: (input: SignupInput) => api<{ user: PublicUser }>('/auth/signup', { method: 'POST', body: input }),
    onSuccess: ({ user }) => setMe(user),
  });
}

export function useDemoLogin() {
  const setMe = useSetMe();
  return useMutation({
    mutationFn: () => api<{ user: PublicUser }>('/auth/demo', { method: 'POST' }),
    onSuccess: ({ user }) => setMe(user),
  });
}

/** Server capabilities (demo mode, AI, storage); also warms up a sleeping server early. */
export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: () => api<{ ok: boolean; demo: boolean; ai: string; storage: string }>('/health'),
    staleTime: 10 * 60_000,
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>('/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      qc.clear();
      qc.setQueryData(meKey, null);
    },
  });
}

export function useUpdateProfile() {
  const setMe = useSetMe();
  return useMutation({
    mutationFn: (input: ProfileUpdate) => api<{ user: PublicUser }>('/auth/me', { method: 'PATCH', body: input }),
    onSuccess: ({ user }) => setMe(user),
  });
}
