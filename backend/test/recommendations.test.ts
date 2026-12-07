import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { WeatherService } from '../src/services/weather.js';
import { WearLog } from '../src/models/WearLog.js';
import { Item } from '../src/models/Item.js';
import type { LlmProvider } from '../src/ai/provider.js';
import { makeApp, signUp, useTestDb } from './setup.js';

useTestDb();

const forecastJson = (feels: number, precip = 10) => ({
  current: { time: '2026-12-07T09:00', temperature_2m: feels + 1, apparent_temperature: feels, weather_code: 2, wind_speed_10m: 11 },
  daily: { temperature_2m_max: [feels + 5], temperature_2m_min: [feels - 4], precipitation_probability_max: [precip] },
});

function fakeFetch(feels = 24, opts: { fail?: boolean } = {}) {
  return vi.fn(async (url: string | URL) => {
    if (opts.fail) throw new Error('network down');
    const u = String(url);
    if (u.includes('geocoding')) return new Response(JSON.stringify({ results: [{ name: 'Chennai', latitude: 13.08, longitude: 80.27, country: 'India' }] }));
    return new Response(JSON.stringify(forecastJson(feels)));
  }) as unknown as typeof fetch;
}

async function seedWardrobe(cookie: string) {
  const meRes = await request(appFor()).get('/api/auth/me').set('Cookie', cookie);
  const userId = new mongoose.Types.ObjectId(meRes.body.user.id as string);
  const base = { userId, pattern: 'solid', fabric: '', description: '', imageUrl: '/api/images/000000000000000000000000', warmth: 2 };
  const docs = await Item.insertMany([
    { ...base, name: 'White oxford', category: 'top', subType: 'shirt', colors: [{ hex: '#f5f5f5', share: 1 }], formality: 'smart_casual' },
    { ...base, name: 'Blue linen shirt', category: 'top', subType: 'shirt', colors: [{ hex: '#90caf9', share: 1 }], formality: 'smart_casual' },
    { ...base, name: 'Navy chinos', category: 'bottom', subType: 'chinos', colors: [{ hex: '#1f2a44', share: 1 }], formality: 'smart_casual', warmth: 3 },
    { ...base, name: 'Grey trousers', category: 'bottom', subType: 'trousers', colors: [{ hex: '#757575', share: 1 }], formality: 'formal', warmth: 3 },
    { ...base, name: 'Brown loafers', category: 'shoes', subType: 'loafers', colors: [{ hex: '#5d4037', share: 1 }], formality: 'smart_casual' },
  ]);
  return { userId, ids: Object.fromEntries(docs.map((d) => [d.name, String(d._id)])) };
}

let current = makeApp({ ai: null, weather: new WeatherService(fakeFetch()) });
const appFor = () => current;

describe('POST /api/recommendations', () => {
  it('returns ranked outfits with weather and rule-based explanations when AI is off', async () => {
    current = makeApp({ ai: null, weather: new WeatherService(fakeFetch(24)) });
    const cookie = await signUp(current);
    await seedWardrobe(cookie);
    const res = await request(current).post('/api/recommendations').set('Cookie', cookie)
      .send({ occasion: 'office', today: '2026-12-07', lat: 13.08, lon: 80.27 }).expect(200);
    expect(res.body.weather).toMatchObject({ feelsLikeC: 24, condition: 'Partly cloudy', precipProb: 10 });
    expect(res.body.outfits.length).toBeGreaterThan(0);
    expect(res.body.outfits[0].breakdown).toHaveLength(5);
    expect(res.body.outfits[0].explanation).toMatch(/for 24°C/);
    expect(res.body.stylist).toMatchObject({ source: 'rules' });
    expect(res.body.outfits[0].slots.shoes).toBeDefined();
  });

  it('lets the AI stylist re-rank the top 3 and caches the result', async () => {
    const complete = vi.fn(async (messages: { content: unknown }[]) => {
      const ids = [...String(messages[1]!.content).matchAll(/\[id=([^\]]+)\]/g)].map((m) => m[1]!);
      return JSON.stringify({ picks: [...ids].reverse().map((id) => ({ id, explanation: `Crisp and right for the office (${id.slice(0, 4)}).`, tip: 'Tuck it in.' })) });
    });
    const ai: LlmProvider = { name: 'fake', model: 'fake', complete };
    current = makeApp({ ai, weather: new WeatherService(fakeFetch(24)) });
    const cookie = await signUp(current);
    await seedWardrobe(cookie);
    const body = { occasion: 'office', today: '2026-12-07', lat: 13.08, lon: 80.27 };
    const rules = (await request(makeApp({ ai: null, weather: new WeatherService(fakeFetch(24)) })).post('/api/recommendations').set('Cookie', cookie).send(body)).body;
    const res = await request(current).post('/api/recommendations').set('Cookie', cookie).send(body).expect(200);
    expect(res.body.stylist.source).toBe('ai');
    const ruleTop3 = rules.outfits.slice(0, 3).map((o: { id: string }) => o.id);
    expect(res.body.outfits.slice(0, 3).map((o: { id: string }) => o.id)).toEqual([...ruleTop3].reverse());
    expect(res.body.outfits[0]).toMatchObject({ tip: 'Tuck it in.' });
    await request(current).post('/api/recommendations').set('Cookie', cookie).send(body).expect(200);
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('ignores invented outfit ids from the model and falls back to rules', async () => {
    const ai: LlmProvider = { name: 'fake', model: 'fake', complete: async () => JSON.stringify({ picks: [{ id: 'made-up', explanation: 'A totally invented outfit here.' }] }) };
    current = makeApp({ ai, weather: new WeatherService(fakeFetch(24)) });
    const cookie = await signUp(current);
    await seedWardrobe(cookie);
    const res = await request(current).post('/api/recommendations').set('Cookie', cookie).send({ occasion: 'office', today: '2026-12-07' }).expect(200);
    expect(res.body.stylist).toMatchObject({ source: 'rules', note: expect.stringMatching(/unavailable/) });
  });

  it('uses the profile city, and still answers when the weather service is down', async () => {
    current = makeApp({ ai: null, weather: new WeatherService(fakeFetch(30)) });
    const cookie = await signUp(current, { });
    await request(current).patch('/api/auth/me').set('Cookie', cookie).send({ city: 'Chennai' }).expect(200);
    await seedWardrobe(cookie);
    const res = await request(current).post('/api/recommendations').set('Cookie', cookie).send({ occasion: 'casual', today: '2026-12-07' }).expect(200);
    expect(res.body.weather.location).toBe('Chennai, India');

    current = makeApp({ ai: null, weather: new WeatherService(fakeFetch(30, { fail: true })) });
    const down = await request(current).post('/api/recommendations').set('Cookie', cookie).send({ occasion: 'casual', today: '2026-12-07' }).expect(200);
    expect(down.body.weather).toBeNull();
    expect(down.body.weatherNote).toMatch(/unavailable/);
    expect(down.body.outfits.length).toBeGreaterThan(0);
  });

  it('avoids items worn yesterday', async () => {
    current = makeApp({ ai: null, weather: new WeatherService(fakeFetch(24)) });
    const cookie = await signUp(current);
    const { userId, ids } = await seedWardrobe(cookie);
    const before = await request(current).post('/api/recommendations').set('Cookie', cookie).send({ occasion: 'office', today: '2026-12-07', lat: 1, lon: 1 });
    const topItem = before.body.outfits[0].slots.top as string;
    await WearLog.create({ userId, date: '2026-12-06', itemIds: [topItem, ids['Navy chinos']] });
    const after = await request(current).post('/api/recommendations').set('Cookie', cookie).send({ occasion: 'office', today: '2026-12-07', lat: 1, lon: 1 });
    expect(after.body.outfits[0].slots.top).not.toBe(topItem);
    const stale = after.body.outfits.find((o: { slots: { top: string } }) => o.slots.top === topItem);
    expect(stale.breakdown.find((c: { key: string }) => c.key === 'freshness').detail).toMatch(/yesterday/);
  });

  it('explains an empty result and validates input', async () => {
    current = makeApp({ ai: null, weather: new WeatherService(fakeFetch()) });
    const cookie = await signUp(current);
    const res = await request(current).post('/api/recommendations').set('Cookie', cookie).send({ occasion: 'party', today: '2026-12-07' }).expect(200);
    expect(res.body).toMatchObject({ outfits: [], emptyReason: 'Your wardrobe is empty.' });
    await request(current).post('/api/recommendations').set('Cookie', cookie).send({ occasion: 'rave', today: 'yesterday' }).expect(400);
  });
});

describe('WeatherService', () => {
  it('parses Open-Meteo and caches by rounded coordinates', async () => {
    const f = fakeFetch(18);
    const svc = new WeatherService(f);
    const a = await svc.forecast(13.0811, 80.2711);
    await svc.forecast(13.0809, 80.2709);
    expect(a).toMatchObject({ localDate: '2026-12-07', weather: { feelsLikeC: 18, minC: 14, maxC: 23 } });
    expect(f).toHaveBeenCalledTimes(1);
  });
});
