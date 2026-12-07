import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import { Image } from '../models/Image.js';
import { Item } from '../models/Item.js';
import { User } from '../models/User.js';
import { WearLog } from '../models/WearLog.js';
import { DEMO_EMAIL, DEMO_HISTORY, DEMO_ITEMS } from './seedData.js';

const DAY = 86_400_000;
let lastReset = 0;

/** Rebuild the demo account from scratch: profile, 24 items, ~2 weeks (+ some older) wear history. */
export async function resetDemo(now = new Date()): Promise<string> {
  const user = await User.findOneAndUpdate(
    { email: DEMO_EMAIL },
    {
      $set: {
        name: 'Demo',
        bodyType: 'female',
        heightPreset: 'average',
        buildPreset: 'regular',
        freshnessDays: 7,
        currency: '₹',
        isDemo: true,
      },
      $unset: { city: 1 },
      // Nobody can log in with a password: the demo is entered through /api/auth/demo only.
      $setOnInsert: { passwordHash: await bcrypt.hash(randomBytes(32).toString('hex'), 10) },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  );
  const userId = user!._id as Types.ObjectId;
  await Promise.all([Item.deleteMany({ userId }), WearLog.deleteMany({ userId }), Image.deleteMany({ userId })]);

  const docs = await Item.insertMany(
    DEMO_ITEMS.map((d) => {
      const createdAt = new Date(now.getTime() - d.addedDaysAgo * DAY);
      return {
        userId, name: d.name, category: d.category, subType: d.subType,
        colors: d.colors.map(([hex, share]) => ({ hex, share })), pattern: d.pattern, fabric: d.fabric,
        formality: d.formality, warmth: d.warmth, description: d.description, imageUrl: `/demo/${d.slug}.svg`,
        price: d.price, favorite: !!d.favorite, tagSource: 'ai', createdAt, updatedAt: createdAt,
      };
    }),
    { lean: true },
  );
  const idOf = new Map(DEMO_ITEMS.map((d, i) => [d.slug, docs[i]!._id]));
  const today = now.toISOString().slice(0, 10);
  await WearLog.insertMany(
    DEMO_HISTORY.map(([ago, slugs, occasion, tempC, condition]) => ({
      userId,
      date: new Date(Date.parse(`${today}T00:00:00Z`) - ago * DAY).toISOString().slice(0, 10),
      itemIds: slugs.map((s) => idOf.get(s)!),
      occasion,
      weather: { tempC, feelsLikeC: tempC, condition, precipProb: condition.includes('rain') ? 70 : 10 },
    })),
  );
  lastReset = now.getTime();
  return String(userId);
}

/** Reset if the demo hasn't been rebuilt for `maxAgeMs` (visitors' changes don't pile up for long). */
export async function ensureFreshDemo(maxAgeMs = 6 * 60 * 60_000): Promise<string> {
  if (Date.now() - lastReset > maxAgeMs) return resetDemo();
  const u = await User.findOne({ email: DEMO_EMAIL }).select('_id');
  return u ? String(u._id) : resetDemo();
}
