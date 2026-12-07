import { Schema, Types, model } from 'mongoose';
import { OCCASIONS } from '@stylesage/shared';

/**
 * One document per user per day ("what I wore today"). Its own collection, indexed by user + date, so
 * weekly calendar queries and freshness lookups are a single index range scan.
 */
const wearLogSchema = new Schema(
  {
    userId: { type: Types.ObjectId, ref: 'User', required: true },
    /** Local calendar date YYYY-MM-DD (string sorts correctly and avoids timezone drift). */
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    itemIds: { type: [Types.ObjectId], ref: 'Item', required: true },
    occasion: { type: String, enum: OCCASIONS },
    weather: {
      _id: false,
      tempC: Number,
      feelsLikeC: Number,
      condition: String,
      precipProb: Number,
      location: String,
    },
    /** Rows a demo visitor adds; wiped when the demo account is reset. */
    demoAdded: { type: Boolean, default: false },
  },
  { timestamps: true },
);
wearLogSchema.index({ userId: 1, date: -1 }, { unique: true });
wearLogSchema.index({ userId: 1, itemIds: 1 });

export const WearLog = model('WearLog', wearLogSchema);
