import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { WeatherService } from '../src/services/weather.js';
import { DEMO_HISTORY, DEMO_ITEMS } from '../src/demo/seedData.js';
import { resetDemo } from '../src/demo/seed.js';
import { WearLog } from '../src/models/WearLog.js';
import { config, makeApp, PNG_1PX, useTestDb } from './setup.js';

useTestDb();

const offline = new WeatherService((async () => { throw new Error('offline'); }) as unknown as typeof fetch);
const demoApp = makeApp({ ai: null, weather: offline });
const withDemo = () => {
  const c = { ...config, DEMO_MODE: true };
  return import('../src/app.js').then((m) => m.createApp(c, { ai: null, weather: offline }));
};

async function enterDemo() {
  const app = await withDemo();
  const res = await request(app).post('/api/auth/demo').expect(200);
  const cookie = (res.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
  return { app, cookie, user: res.body.user };
}

const utcToday = () => new Date().toISOString().slice(0, 10);

describe('demo mode', () => {
  it('is off unless enabled', async () => {
    await request(demoApp).post('/api/auth/demo').expect(404);
  });

  it('seeds 24 illustrated items and wear history, and every image file exists', async () => {
    const { app, cookie, user } = await enterDemo();
    expect(user).toMatchObject({ isDemo: true, name: 'Demo' });
    const items = (await request(app).get('/api/items').set('Cookie', cookie).expect(200)).body.items;
    expect(items).toHaveLength(DEMO_ITEMS.length);
    for (const d of DEMO_ITEMS) expect(existsSync(new URL(`../../frontend/public/demo/${d.slug}.svg`, import.meta.url))).toBe(true);
    expect(await WearLog.countDocuments()).toBe(DEMO_HISTORY.length);
    const stats = (await request(app).get(`/api/stats?today=${utcToday()}`).set('Cookie', cookie).expect(200)).body;
    expect(stats.forgotten.length).toBeGreaterThan(2);
    expect(stats.mostWorn[0].count).toBeGreaterThanOrEqual(4);
  });

  it('gives the demo real recommendations', async () => {
    const { app, cookie } = await enterDemo();
    const res = await request(app).post('/api/recommendations').set('Cookie', cookie).send({ occasion: 'office', today: utcToday() }).expect(200);
    expect(res.body.outfits.length).toBeGreaterThanOrEqual(5);
    expect(res.body.outfits[0].score).toBeGreaterThan(70);
  });

  it('keeps seeded data read-only', async () => {
    const { app, cookie } = await enterDemo();
    const items = (await request(app).get('/api/items').set('Cookie', cookie)).body.items;
    await request(app).delete(`/api/items/${items[0].id}`).set('Cookie', cookie).expect(403);
    await request(app).patch(`/api/items/${items[0].id}`).set('Cookie', cookie).send({ name: 'rude word' }).expect(403);
    await request(app).post('/api/items').set('Cookie', cookie).send({}).expect(403);
    await request(app).get('/api/images/upload-target').set('Cookie', cookie).expect(403);
    await request(app).post('/api/images').set('Cookie', cookie).set('Content-Type', 'image/png').send(PNG_1PX).expect(403);
    await request(app).patch('/api/auth/me').set('Cookie', cookie).send({ name: 'Hacked' }).expect(403);
    await request(app).patch('/api/auth/me').set('Cookie', cookie).send({ bodyType: 'male' }).expect(200);
    const seededDay = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    await request(app).delete(`/api/wear/${seededDay}`).set('Cookie', cookie).expect(403);
    await request(app).put(`/api/wear/${seededDay}`).set('Cookie', cookie).send({ itemIds: [items[0].id] }).expect(403);
    const week = (await request(app).get(`/api/wear?from=${seededDay}&to=${seededDay}`).set('Cookie', cookie)).body.entries;
    expect(week[0].locked).toBe(true);
  });

  it('lets visitors log an empty day, and a reset wipes it', async () => {
    const { app, cookie } = await enterDemo();
    const items = (await request(app).get('/api/items').set('Cookie', cookie)).body.items;
    await request(app).put(`/api/wear/${utcToday()}`).set('Cookie', cookie).send({ itemIds: [items[0].id, items[8].id] }).expect(200);
    await request(app).delete(`/api/wear/${utcToday()}`).set('Cookie', cookie).expect(204);
    await request(app).put(`/api/wear/${utcToday()}`).set('Cookie', cookie).send({ itemIds: [items[0].id] }).expect(200);
    expect(await WearLog.countDocuments()).toBe(DEMO_HISTORY.length + 1);
    await resetDemo();
    expect(await WearLog.countDocuments()).toBe(DEMO_HISTORY.length);
  });
});
