import { useSyncExternalStore } from 'react';

/** Tracks the `dark` class on <html>, so canvases (which can't use CSS) follow the theme toggle. */
export function useIsDark(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const obs = new MutationObserver(cb);
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
      return () => obs.disconnect();
    },
    () => document.documentElement.classList.contains('dark'),
  );
}
