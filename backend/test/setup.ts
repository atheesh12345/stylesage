import { afterAll, beforeAll, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import { connectDb, disconnectDb } from '../src/db.js';
import { loadConfig } from '../src/config.js';
import { createApp } from '../src/app.js';

export const config = loadConfig({ NODE_ENV: 'test', JWT_SECRET: 'test-secret-at-least-16-chars' });
export const app = createApp(config);

export function useTestDb() {
  beforeAll(async () => {
    await connectDb();
  });
  beforeEach(async () => {
    await mongoose.connection.db?.dropDatabase();
  });
  afterAll(async () => {
    await disconnectDb();
  });
}
