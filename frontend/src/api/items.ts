import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ItemCreate, ItemUpdate, TagRequest, TagResponse, WardrobeItem } from '@stylesage/shared';
import { ApiError, api } from './client';

export const itemsKey = ['items'] as const;

export function useItems() {
  return useQuery({
    queryKey: itemsKey,
    queryFn: async () => (await api<{ items: WardrobeItem[] }>('/items')).items,
    staleTime: 60_000,
  });
}

export function useAiStatus() {
  return useQuery({
    queryKey: ['ai-status'],
    queryFn: () => api<{ configured: boolean; provider: string | null; model: string | null; remainingToday: number }>('/ai/status'),
    staleTime: 5 * 60_000,
  });
}

export function tagItem(input: TagRequest) {
  return api<TagResponse>('/ai/tag', { method: 'POST', body: input });
}

type UploadTarget =
  | { driver: 'mongo'; uploadUrl: string }
  | { driver: 'cloudinary'; uploadUrl: string; fields: Record<string, string> };

/** Upload the processed cut-out: straight to Cloudinary (signed) or to our API's Mongo-backed store. */
export async function uploadImage(blob: Blob): Promise<{ url: string; key?: string }> {
  const target = await api<UploadTarget>('/images/upload-target');
  if (target.driver === 'mongo') {
    const res = await fetch(target.uploadUrl, { method: 'POST', body: blob, headers: { 'Content-Type': blob.type }, credentials: 'same-origin' });
    const data = (await res.json().catch(() => ({}))) as { url?: string; key?: string; error?: string };
    if (!res.ok || !data.url) throw new ApiError(res.status, data.error ?? 'Image upload failed');
    return { url: data.url, key: data.key };
  }
  const form = new FormData();
  Object.entries(target.fields).forEach(([k, v]) => form.append(k, v));
  form.append('file', blob);
  const res = await fetch(target.uploadUrl, { method: 'POST', body: form });
  const data = (await res.json().catch(() => ({}))) as { secure_url?: string; public_id?: string; error?: { message?: string } };
  if (!res.ok || !data.secure_url) throw new ApiError(res.status, data.error?.message ?? 'Image upload failed');
  return { url: data.secure_url, key: data.public_id };
}

export function useCreateItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ItemCreate) => api<{ item: WardrobeItem }>('/items', { method: 'POST', body: input }),
    onSuccess: ({ item }) => qc.setQueryData<WardrobeItem[]>(itemsKey, (old) => (old ? [item, ...old] : [item])),
  });
}

export function useUpdateItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...update }: ItemUpdate & { id: string }) =>
      api<{ item: WardrobeItem }>(`/items/${id}`, { method: 'PATCH', body: update }),
    onSuccess: ({ item }) => qc.setQueryData<WardrobeItem[]>(itemsKey, (old) => old?.map((i) => (i.id === item.id ? item : i))),
  });
}

export function useDeleteItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/items/${id}`, { method: 'DELETE' }),
    onSuccess: (_r, id) => qc.setQueryData<WardrobeItem[]>(itemsKey, (old) => old?.filter((i) => i.id !== id)),
  });
}
