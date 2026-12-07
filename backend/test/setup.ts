import { afterAll, beforeAll, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import type { Express } from 'express';
import { connectDb, disconnectDb } from '../src/db.js';
import { loadConfig } from '../src/config.js';
import { createApp, type AppDeps } from '../src/app.js';

export const config = loadConfig({ NODE_ENV: 'test', JWT_SECRET: 'test-secret-at-least-16-chars' });
export const app = createApp(config, { ai: null });
export const makeApp = (deps: AppDeps) => createApp(config, deps);

export function useTestDb() {
  beforeAll(async () => {
    await connectDb();
    await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes()));
  });
  beforeEach(async () => {
    // Clear documents but keep indexes (unique email, user+date), like a real database.
    await Promise.all(Object.values(mongoose.models).map((m) => m.deleteMany({})));
  });
  afterAll(async () => {
    await disconnectDb();
  });
}

let n = 0;
/** Sign up a fresh user and return its session cookie. */
export async function signUp(target: Express = app, extra: Record<string, unknown> = {}): Promise<string> {
  n++;
  const res = await request(target)
    .post('/api/auth/signup')
    .send({ name: `User ${n}`, email: `user${n}@example.com`, password: 'password123', bodyType: 'female', ...extra })
    .expect(201);
  const raw = res.headers['set-cookie'] as unknown as string[];
  return raw[0]!.split(';')[0]!;
}

/** A real 1x1 PNG. */
export const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
export const PNG_DATA_URL = `data:image/png;base64,${PNG_1PX.toString('base64')}`;
