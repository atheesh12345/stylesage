import { User } from '../models/User.js';
import { HttpError } from './http.js';

const cache = new Map<string, boolean>();

/** Whether a user is the shared demo account (never changes, so it is cached). */
export async function isDemoUser(userId: string): Promise<boolean> {
  let v = cache.get(userId);
  if (v === undefined) {
    v = !!(await User.findById(userId).select('isDemo').lean())?.isDemo;
    if (cache.size > 10_000) cache.clear();
    cache.set(userId, v);
  }
  return v;
}

export async function forbidDemo(userId: string, message: string): Promise<void> {
  if (await isDemoUser(userId)) throw new HttpError(403, message);
}

export const DEMO_SAVE_MESSAGE = 'The demo wardrobe is shared, so new clothes can’t be saved here. Create a free account to build your own.';
