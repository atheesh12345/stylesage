import { Router, type RequestHandler } from 'express';
import { Types } from 'mongoose';
import { dateSchema, wearUpsertSchema, type ItemWearStat, type StatsResponse, type WearEntryDto } from '@stylesage/shared';
import { z } from 'zod';
import { HttpError, handler, parseBody } from '../lib/http.js';
import { Item } from '../models/Item.js';
import { User } from '../models/User.js';
import { WearLog } from '../models/WearLog.js';
import { isDemoUser } from '../lib/demo.js';

const DAY = 86_400_000;
const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
const shift = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const utcToday = () => new Date().toISOString().slice(0, 10);

function toDto(d: { date: string; itemIds: Iterable<unknown>; occasion?: string | null; weather?: object | null; demoAdded?: boolean | null }, demo = false): WearEntryDto {
  return {
    date: d.date,
    itemIds: [...d.itemIds].map(String),
    occasion: (d.occasion ?? undefined) as WearEntryDto['occasion'],
    weather: d.weather ?? undefined,
    ...(demo && !d.demoAdded ? { locked: true } : {}),
  };
}

export function wearRouter(auth: RequestHandler): Router {
  const router = Router();
  router.use(auth);

  const parseDate = (v: unknown) => {
    const r = dateSchema.safeParse(v);
    if (!r.success) throw new HttpError(400, 'Dates must look like YYYY-MM-DD');
    // Allow "tomorrow" in UTC terms (time zones ahead of UTC), nothing further out.
    if (r.data > shift(utcToday(), 1)) throw new HttpError(400, "You can't log outfits in the future");
    if (r.data < '2000-01-01') throw new HttpError(400, 'Date is too far in the past');
    return r.data;
  };

  router.get(
    '/',
    handler(async (req, res) => {
      const q = z.object({ from: dateSchema, to: dateSchema }).safeParse(req.query);
      if (!q.success) throw new HttpError(400, 'from and to (YYYY-MM-DD) are required');
      if (q.data.to < q.data.from || dayDiff(q.data.from, q.data.to) > 62) throw new HttpError(400, 'Range must be 0–62 days');
      const [rows, demo] = await Promise.all([
        WearLog.find({ userId: req.userId, date: { $gte: q.data.from, $lte: q.data.to } }).sort({ date: 1 }).lean(),
        isDemoUser(req.userId!),
      ]);
      res.json({ entries: rows.map((r) => toDto(r, demo)) });
    }),
  );

  router.put(
    '/:date',
    handler(async (req, res) => {
      const date = parseDate(req.params.date);
      const input = parseBody(wearUpsertSchema, req.body);
      const ids = [...new Set(input.itemIds)];
      const owned = await Item.countDocuments({ _id: { $in: ids }, userId: req.userId });
      if (owned !== ids.length) throw new HttpError(400, 'Some items are not in your wardrobe');
      const user = await User.findById(req.userId).select('isDemo');
      const existing = await WearLog.findOne({ userId: req.userId, date }).select('demoAdded');
      if (user?.isDemo && existing && !existing.demoAdded) throw new HttpError(403, 'Seeded demo history is read-only. Try a day without an outfit.');
      const doc = await WearLog.findOneAndUpdate(
        { userId: req.userId, date },
        { $set: { itemIds: ids, occasion: input.occasion, weather: input.weather, demoAdded: !!user?.isDemo } },
        { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
      );
      res.json({ entry: toDto(doc!) });
    }),
  );

  router.delete(
    '/:date',
    handler(async (req, res) => {
      const date = parseDate(req.params.date);
      const user = await User.findById(req.userId).select('isDemo');
      const filter = { userId: req.userId, date, ...(user?.isDemo ? { demoAdded: true } : {}) };
      const r = await WearLog.deleteOne(filter);
      if (!r.deletedCount) {
        throw new HttpError(user?.isDemo && (await WearLog.exists({ userId: req.userId, date })) ? 403 : 404, user?.isDemo ? 'Seeded demo history is read-only' : 'Nothing logged on that day');
      }
      res.status(204).end();
    }),
  );

  return router;
}

/** Wardrobe statistics: most/least worn, forgotten clothes, cost per wear, utilisation. */
export function statsRouter(auth: RequestHandler): Router {
  const router = Router();
  router.get(
    '/',
    auth,
    handler(async (req, res) => {
      const today = req.query.today ? dateSchema.parse(req.query.today) : utcToday();
      const userId = new Types.ObjectId(req.userId);
      const since30 = shift(today, -29);
      const [items, perItem, recent] = await Promise.all([
        Item.find({ userId }, { category: 1, price: 1, createdAt: 1 }).lean(),
        WearLog.aggregate<{ _id: Types.ObjectId; count: number; last: string }>([
          { $match: { userId, date: { $lte: today } } },
          { $unwind: '$itemIds' },
          { $group: { _id: '$itemIds', count: { $sum: 1 }, last: { $max: '$date' } } },
        ]),
        WearLog.find({ userId, date: { $gte: since30, $lte: today } }, { itemIds: 1, date: 1 }).lean(),
      ]);
      const byItem = new Map(perItem.map((r) => [String(r._id), r]));
      const stats: (ItemWearStat & { category: string })[] = items.map((it) => {
        const w = byItem.get(String(it._id));
        const added = it.createdAt.toISOString().slice(0, 10);
        const count = w?.count ?? 0;
        return {
          itemId: String(it._id),
          category: it.category,
          count,
          lastWorn: w?.last,
          idleDays: Math.max(0, dayDiff(w?.last ?? added, today)),
          neverWorn: !w,
          costPerWear: it.price !== undefined && it.price !== null ? Math.round((it.price / Math.max(1, count)) * 100) / 100 : undefined,
        };
      });
      const strip = ({ category: _c, ...s }: ItemWearStat & { category: string }) => s;
      const catCount = new Map<string, number>();
      const worn30 = new Set<string>();
      let wears30 = 0;
      for (const e of recent) {
        for (const id of e.itemIds) {
          const cat = items.find((i) => String(i._id) === String(id))?.category;
          if (!cat) continue;
          worn30.add(String(id));
          catCount.set(cat, (catCount.get(cat) ?? 0) + 1);
          wears30++;
        }
      }
      const body: StatsResponse = {
        today,
        daysLogged30: recent.length,
        totalWears: perItem.reduce((t, r) => t + r.count, 0),
        mostWorn: stats.filter((s) => s.count > 0).sort((a, b) => b.count - a.count || a.idleDays - b.idleDays).slice(0, 5).map(strip),
        leastWorn: [...stats].sort((a, b) => a.count - b.count || b.idleDays - a.idleDays).slice(0, 5).map(strip),
        forgotten: stats.filter((s) => s.idleDays >= 30).sort((a, b) => b.idleDays - a.idleDays).map(strip),
        costPerWear: stats.filter((s) => s.costPerWear !== undefined).sort((a, b) => b.costPerWear! - a.costPerWear!).map(strip),
        categoryShare: [...catCount.entries()].map(([category, n]) => ({ category, share: Math.round((n / Math.max(1, wears30)) * 100) / 100 })).sort((a, b) => b.share - a.share),
        utilisation30: items.length ? Math.round((worn30.size / items.length) * 100) / 100 : 0,
      };
      res.json(body);
    }),
  );
  return router;
}
