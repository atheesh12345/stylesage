import { describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { Item } from '../src/models/Item.js';
import { WearLog } from '../src/models/WearLog.js';
import { app, signUp, useTestDb } from './setup.js';

useTestDb();

const utcToday = () => new Date().toISOString().slice(0, 10);
const shift = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

async function setup() {
  const cookie = await signUp();
  const me = await request(app).get('/api/auth/me').set('Cookie', cookie);
  const userId = new mongoose.Types.ObjectId(me.body.user.id as string);
  const base = { userId, pattern: 'solid', formality: 'casual', warmth: 2, colors: [{ hex: '#ffffff', share: 1 }], imageUrl: '/api/images/000000000000000000000000' };
  const old = new Date(Date.now() - 60 * 86_400_000);
  const [tee, jeans, jacket] = await Item.insertMany([
    { ...base, name: 'Tee', category: 'top', subType: 't-shirt', price: 500 },
    { ...base, name: 'Jeans', category: 'bottom', subType: 'jeans', price: 2000 },
    { ...base, name: 'Jacket', category: 'outerwear', subType: 'jacket', price: 4000, createdAt: old, updatedAt: old },
  ]);
  return { cookie, userId, tee: String(tee!._id), jeans: String(jeans!._id), jacket: String(jacket!._id) };
}

describe('wear log', () => {
  it('logs one outfit per day (upsert) and lists a week', async () => {
    const { cookie, tee, jeans, jacket } = await setup();
    const today = utcToday();
    await request(app).put(`/api/wear/${today}`).set('Cookie', cookie).send({ itemIds: [tee, jeans], occasion: 'office', weather: { tempC: 21, condition: 'Clear' } }).expect(200);
    await request(app).put(`/api/wear/${today}`).set('Cookie', cookie).send({ itemIds: [tee, jeans, jacket] }).expect(200);
    await request(app).put(`/api/wear/${shift(today, -2)}`).set('Cookie', cookie).send({ itemIds: [jeans] }).expect(200);
    const week = await request(app).get(`/api/wear?from=${shift(today, -6)}&to=${today}`).set('Cookie', cookie).expect(200);
    expect(week.body.entries).toHaveLength(2);
    expect(week.body.entries[1]).toMatchObject({ date: today, itemIds: [tee, jeans, jacket] });
    expect(await WearLog.countDocuments()).toBe(2);
  });

  it('feeds wear counts back into the wardrobe list', async () => {
    const { cookie, tee, jeans } = await setup();
    await request(app).put(`/api/wear/${shift(utcToday(), -1)}`).set('Cookie', cookie).send({ itemIds: [tee, jeans] }).expect(200);
    await request(app).put(`/api/wear/${utcToday()}`).set('Cookie', cookie).send({ itemIds: [tee] }).expect(200);
    const list = await request(app).get('/api/items').set('Cookie', cookie).expect(200);
    const t = list.body.items.find((i: { id: string }) => i.id === tee);
    expect(t.wearCount).toBe(2);
    expect(t.lastWornAt.slice(0, 10)).toBe(utcToday());
  });

  it('rejects other users’ items, future dates, bad ranges', async () => {
    const a = await setup();
    const b = await setup();
    await request(app).put(`/api/wear/${utcToday()}`).set('Cookie', b.cookie).send({ itemIds: [a.tee] }).expect(400);
    await request(app).put(`/api/wear/${shift(utcToday(), 5)}`).set('Cookie', a.cookie).send({ itemIds: [a.tee] }).expect(400);
    await request(app).put('/api/wear/not-a-date').set('Cookie', a.cookie).send({ itemIds: [a.tee] }).expect(400);
    await request(app).get('/api/wear?from=2026-01-01&to=2026-06-01').set('Cookie', a.cookie).expect(400);
    await request(app).delete(`/api/wear/${utcToday()}`).set('Cookie', a.cookie).expect(404);
  });

  it('deletes a day', async () => {
    const { cookie, tee } = await setup();
    await request(app).put(`/api/wear/${utcToday()}`).set('Cookie', cookie).send({ itemIds: [tee] }).expect(200);
    await request(app).delete(`/api/wear/${utcToday()}`).set('Cookie', cookie).expect(204);
    expect(await WearLog.countDocuments()).toBe(0);
  });

  it('uses the user+date index for weekly queries', async () => {
    const { cookie, userId, tee } = await setup();
    await request(app).put(`/api/wear/${utcToday()}`).set('Cookie', cookie).send({ itemIds: [tee] }).expect(200);
    const plan = await WearLog.find({ userId, date: { $gte: shift(utcToday(), -6), $lte: utcToday() } }).explain('queryPlanner');
    expect(JSON.stringify(plan)).toMatch(/IXSCAN/);
    expect(JSON.stringify(plan)).toMatch(/userId_1_date_-1/);
  });
});

describe('stats', () => {
  it('reports most/least worn, forgotten clothes and cost per wear', async () => {
    const { cookie, tee, jeans, jacket } = await setup();
    const today = utcToday();
    for (const d of [0, 1, 3, 5]) await request(app).put(`/api/wear/${shift(today, -d)}`).set('Cookie', cookie).send({ itemIds: d === 5 ? [tee] : [tee, jeans] }).expect(200);
    const res = await request(app).get(`/api/stats?today=${today}`).set('Cookie', cookie).expect(200);
    expect(res.body).toMatchObject({ daysLogged30: 4, totalWears: 7, utilisation30: 0.67 });
    expect(res.body.mostWorn[0]).toMatchObject({ itemId: tee, count: 4, costPerWear: 125 });
    expect(res.body.leastWorn[0]).toMatchObject({ itemId: jacket, count: 0, neverWorn: true });
    expect(res.body.forgotten.map((f: { itemId: string }) => f.itemId)).toEqual([jacket]);
    expect(res.body.forgotten[0].idleDays).toBeGreaterThanOrEqual(59);
    expect(res.body.costPerWear[0]).toMatchObject({ itemId: jacket, costPerWear: 4000 });
    expect(res.body.categoryShare[0]).toEqual({ category: 'top', share: 0.57 });
  });
});
