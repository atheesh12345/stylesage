import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from './client';

const json = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('api client cold-start handling', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('waits for /health and then retries a request that hit a sleeping server', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(502)) // proxy: Render still booting
      .mockRejectedValueOnce(new TypeError('network')) // health: not up yet
      .mockResolvedValueOnce(json(200, { ok: true })) // health: up
      .mockResolvedValueOnce(json(201, { user: { id: '1' } }));
    vi.stubGlobal('fetch', fetchMock);

    const p = api<{ user: { id: string } }>('/auth/signup', { method: 'POST', body: { a: 1 } });
    await vi.runAllTimersAsync();
    await expect(p).resolves.toEqual({ user: { id: '1' } });
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(['/api/auth/signup', '/api/health', '/api/health', '/api/auth/signup']);
  });

  it('gives up after about a minute with a friendly error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(503)));
    const p = api('/auth/me');
    const assertion = expect(p).rejects.toThrow(/taking too long to wake up/);
    await vi.advanceTimersByTimeAsync(70_000);
    await assertion;
  });

  it('surfaces API errors with field details and does not retry them', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(400, { error: 'Invalid request', details: { email: ['Bad'] } }));
    vi.stubGlobal('fetch', fetchMock);
    const err = await api('/auth/login', { method: 'POST', body: {} }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).details).toEqual({ email: ['Bad'] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
