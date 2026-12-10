import { describe, expect, it, vi } from 'vitest';
import { completeJson, extractJson } from '../src/ai/json.js';
import { AiError, OpenAiCompatibleProvider, createProvider, type LlmProvider } from '../src/ai/provider.js';
import { DailyQuota } from '../src/ai/quota.js';
import { fallbackTags, tagImage } from '../src/ai/tagging.js';
import { aiTagSchema } from '@stylesage/shared';
import { config, PNG_DATA_URL } from './setup.js';

const good = {
  name: 'Navy oxford shirt',
  category: 'Top',
  subType: 'Shirt',
  colors: ['1F2A44', '#ffffff'],
  pattern: 'Striped',
  fabric: 'Cotton',
  formality: 'Smart Casual',
  warmth: '2',
  description: 'Crisp button-down with thin white stripes.',
  isClothing: true,
};

function scripted(...replies: (string | Error)[]): LlmProvider & { calls: unknown[][] } {
  const calls: unknown[][] = [];
  return {
    name: 'fake',
    model: 'fake-1',
    calls,
    complete: vi.fn(async (messages) => {
      calls.push(messages);
      const r = replies.shift();
      if (r instanceof Error) throw r;
      return r ?? '';
    }),
  };
}

describe('extractJson', () => {
  it('handles fenced and chatty replies', () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('Sure! Here it is: {"a":{"b":2}} hope that helps')).toEqual({ a: { b: 2 } });
    expect(() => extractJson('no json here')).toThrow();
  });
});

describe('aiTagSchema', () => {
  it('normalises casing, hex without #, numeric strings and unknown patterns', () => {
    const t = aiTagSchema.parse({ ...good, pattern: 'paisley' });
    expect(t).toMatchObject({ category: 'top', subType: 'shirt', formality: 'smart_casual', warmth: 2, pattern: 'other' });
    expect(t.colors).toEqual(['#1f2a44', '#ffffff']);
  });
});

describe('completeJson', () => {
  it('retries once with the validation error and succeeds', async () => {
    const p = scripted('{"name": "x"}', JSON.stringify(good));
    const { data, attempts } = await completeJson(p, [{ role: 'user', content: 'tag' }], aiTagSchema);
    expect(attempts).toBe(2);
    expect(data.name).toBe('Navy oxford shirt');
    const retryMsg = p.calls[1]!.at(-1) as { content: string };
    expect(retryMsg.content).toMatch(/invalid: .*category/);
  });

  it('gives up after two invalid replies', async () => {
    const p = scripted('nope', '{"still": "wrong"}');
    await expect(completeJson(p, [], aiTagSchema)).rejects.toMatchObject({ kind: 'invalid' });
  });
});

describe('tagImage', () => {
  const colors = [{ hex: '#1f2a44', share: 0.8 }, { hex: '#f5f5f5', share: 0.2 }];

  it('uses the model answer but keeps pixel-measured colours', async () => {
    const r = await tagImage(scripted(JSON.stringify(good)), new DailyQuota(5), { image: PNG_DATA_URL, colors });
    expect(r.source).toBe('ai');
    expect(r.tags.colors).toEqual(colors);
    expect(r.tags).not.toHaveProperty('isClothing');
  });

  it('flags photos the model says are not clothing', async () => {
    const r = await tagImage(scripted(JSON.stringify({ ...good, isClothing: false })), new DailyQuota(5), { image: PNG_DATA_URL, colors });
    expect(r.note).toMatch(/doesn't look like/);
  });

  it('falls back gracefully when no provider, on errors, and when the daily cap is hit', async () => {
    expect((await tagImage(null, new DailyQuota(5), { image: PNG_DATA_URL, colors })).note).toMatch(/not configured/);
    const failed = await tagImage(scripted(new AiError('boom', 'timeout')), new DailyQuota(5), { image: PNG_DATA_URL, colors });
    expect(failed).toMatchObject({ source: 'fallback', tags: { name: 'Navy item', subType: '' } });
    expect(failed.note).toMatch(/too long/);
    const capped = await tagImage(scripted(JSON.stringify(good)), new DailyQuota(0), { image: PNG_DATA_URL, colors });
    expect(capped.note).toMatch(/quota/);
  });

  it('fallback tags start from the measured colour', () => {
    expect(fallbackTags([{ hex: '#2e7d32', share: 1 }]).name).toBe('Green item');
  });
});

describe('provider config', () => {
  it('is off without a key and uses Gemini presets with one', () => {
    expect(createProvider(config)).toBeNull();
    const p = createProvider({ ...config, AI_API_KEY: 'k' });
    expect(p).toMatchObject({ name: 'gemini', model: 'gemini-flash-lite-latest' });
  });

  it('sends an OpenAI-compatible request and maps 429 to a quota error', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] })))
      .mockResolvedValueOnce(new Response('slow down', { status: 429 }));
    const p = new OpenAiCompatibleProvider('gemini', 'https://x.test/v1/', 'secret', 'm', 1000, fetchMock as typeof fetch);
    expect(await p.complete([{ role: 'user', content: 'hi' }], { json: true })).toBe('{"ok":true}');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://x.test/v1/chat/completions');
    expect(init.headers.Authorization).toBe('Bearer secret');
    expect(JSON.parse(init.body)).toMatchObject({ model: 'm', response_format: { type: 'json_object' } });
    await expect(p.complete([])).rejects.toMatchObject({ kind: 'quota' });
  });
});
