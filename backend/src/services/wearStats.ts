import { Types } from 'mongoose';
import type { WearEntry } from '@stylesage/shared';
import { WearLog } from '../models/WearLog.js';

/** Per-item wear count and last-worn date, computed in MongoDB (one aggregation, index-backed). */
export async function wearStats(userId: string): Promise<Map<string, { count: number; last?: Date }>> {
  const rows = await WearLog.aggregate<{ _id: Types.ObjectId; count: number; last: string }>([
    { $match: { userId: new Types.ObjectId(userId) } },
    { $unwind: '$itemIds' },
    { $group: { _id: '$itemIds', count: { $sum: 1 }, last: { $max: '$date' } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), { count: r.count, last: new Date(`${r.last}T12:00:00Z`) }]));
}

/** Recent wear log for the recommender (last `days` days before `today`, plus a margin). */
export async function recentWear(userId: string, today: string, days: number): Promise<WearEntry[]> {
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - Math.max(days * 2, 35) * 86_400_000).toISOString().slice(0, 10);
  const rows = await WearLog.find({ userId, date: { $gte: from, $lte: today } }, { date: 1, itemIds: 1 }).lean();
  return rows.map((r) => ({ date: r.date, itemIds: r.itemIds.map(String) }));
}
