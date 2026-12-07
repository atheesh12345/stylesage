import { useSyncExternalStore } from 'react';

/** Tiny global store: true while we're waiting for a sleeping Render instance to wake up. */
let waking = false;
const listeners = new Set<() => void>();

export function setWaking(value: boolean): void {
  if (value === waking) return;
  waking = value;
  listeners.forEach((l) => l());
}

export function useWaking(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => waking,
  );
}
