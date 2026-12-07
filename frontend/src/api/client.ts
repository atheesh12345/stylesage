import { setWaking } from './wake';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: Record<string, string[] | undefined>,
  ) {
    super(message);
  }
}

/** Status codes a sleeping Render instance (or the Netlify proxy timing out in front of it) returns. */
const WAKE_STATUSES = new Set([502, 503, 504]);
const WAKE_BUDGET_MS = 60_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchOnce(path: string, init: RequestInit): Promise<Response | null> {
  try {
    const res = await fetch(`/api${path}`, { ...init, credentials: 'same-origin' });
    return WAKE_STATUSES.has(res.status) ? null : res;
  } catch (err) {
    if (init.signal?.aborted) throw err;
    return null; // network error: server unreachable / restarting
  }
}

/**
 * Wait until /api/health answers. Used before retrying a write, so a POST is only re-sent once the
 * server is actually up instead of being fired repeatedly into a cold start.
 */
async function waitForServer(deadline: number, signal?: AbortSignal | null): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    if (Date.now() > deadline) {
      throw new ApiError(503, 'The server is taking too long to wake up. Please try again in a moment.');
    }
    setWaking(true);
    await sleep(Math.min(1500 * 2 ** attempt, 8000));
    const res = await fetchOnce('/health', { signal });
    if (res?.ok) return;
  }
}

export async function api<T>(path: string, opts: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const method = opts.method ?? 'GET';
  const init: RequestInit = {
    method,
    signal: opts.signal,
    headers: opts.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  };
  const deadline = Date.now() + WAKE_BUDGET_MS;

  let res = await fetchOnce(path, init);
  while (!res) {
    await waitForServer(deadline, opts.signal);
    res = await fetchOnce(path, init);
  }
  setWaking(false);

  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => ({}))) as { error?: string; details?: Record<string, string[]> };
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Request failed (${res.status})`, data.details);
  return data as T;
}
