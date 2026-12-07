import { useQuery } from '@tanstack/react-query';
import type { Occasion, RecommendResponse } from '@stylesage/shared';
import { api } from './client';
import { localDate } from '../lib/dates';

export interface Coords { lat: number; lon: number }

export function useRecommendations(occasion: Occasion, coords: Coords | null, enabled = true) {
  const today = localDate();
  return useQuery({
    queryKey: ['recommendations', occasion, coords?.lat, coords?.lon, today],
    queryFn: () =>
      api<RecommendResponse>('/recommendations', {
        method: 'POST',
        body: { occasion, today, ...(coords ? { lat: coords.lat, lon: coords.lon } : {}) },
      }),
    enabled,
    staleTime: 10 * 60_000,
    retry: false,
  });
}

const KEY = 'stylesage.coords';

/** Location is asked for only on a tap, rounded to ~1 km, and kept for this browser session only. */
export function savedCoords(): Coords | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Coords | null;
    return v && typeof v.lat === 'number' ? v : null;
  } catch {
    return null;
  }
}

export function requestCoords(): Promise<Coords> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Location is not available in this browser'));
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const c = { lat: Math.round(p.coords.latitude * 100) / 100, lon: Math.round(p.coords.longitude * 100) / 100 };
        sessionStorage.setItem(KEY, JSON.stringify(c));
        resolve(c);
      },
      (e) => reject(new Error(e.code === e.PERMISSION_DENIED ? 'Location permission denied' : 'Could not get your location')),
      { maximumAge: 30 * 60_000, timeout: 10_000 },
    );
  });
}
