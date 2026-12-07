import { useWaking } from '../api/wake';

/** Shown while the free-tier API is cold-starting (Render sleeps after 15 idle minutes). */
export function WakingBanner() {
  const waking = useWaking();
  if (!waking) return null;
  return (
    <div role="status" aria-live="polite" className="fixed inset-x-0 top-0 z-50 flex justify-center p-3">
      <div className="card flex items-center gap-3 px-4 py-3 text-sm shadow-lg">
        <span className="size-4 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
        <span>
          <strong>Waking up the server…</strong>
          <span className="text-muted"> it sleeps on the free tier, this can take up to a minute.</span>
        </span>
      </div>
    </div>
  );
}
