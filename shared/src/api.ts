import { z } from 'zod';
import { occasionSchema, type Occasion, type ScoreComponent, type WeatherSnapshot } from './engine/types.js';

export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');

export const recommendRequestSchema = z.object({
  occasion: occasionSchema,
  /** The user's local date; the weather location's date wins when available. */
  today: dateSchema,
  lat: z.number().min(-90).max(90).optional(),
  lon: z.number().min(-180).max(180).optional(),
  explain: z.boolean().default(true),
});
export type RecommendRequest = z.input<typeof recommendRequestSchema>;

export interface OutfitDto {
  id: string;
  itemIds: string[];
  slots: Partial<Record<'top' | 'bottom' | 'dress' | 'outerwear' | 'shoes', string>>;
  score: number;
  breakdown: ScoreComponent[];
  warnings: string[];
  variety?: { penalty: number; sharedWith: string[] };
  explanation?: string;
  tip?: string;
}

export interface RecommendResponse {
  occasion: Occasion;
  today: string;
  weather: WeatherSnapshot | null;
  weatherNote?: string;
  /** Best first; the top few are re-ranked by the stylist when AI is on. */
  outfits: OutfitDto[];
  stylist: { source: 'ai' | 'rules'; note?: string };
  /** Why there are no outfits, if so. */
  emptyReason?: string;
}

export const wearUpsertSchema = z.object({
  itemIds: z.array(z.string().regex(/^[a-f0-9]{24}$/, 'Invalid item id')).min(1, 'Pick at least one item').max(10),
  occasion: occasionSchema.optional(),
  weather: z
    .object({
      tempC: z.number(),
      feelsLikeC: z.number(),
      condition: z.string().max(40),
      precipProb: z.number().min(0).max(100),
      location: z.string().max(80).optional(),
    })
    .partial()
    .optional(),
});
export type WearUpsert = z.input<typeof wearUpsertSchema>;

export interface WearEntryDto {
  date: string;
  itemIds: string[];
  occasion?: Occasion;
  /** Seeded demo history that visitors can't change. */
  locked?: boolean;
  weather?: Partial<Pick<WeatherSnapshot, 'tempC' | 'feelsLikeC' | 'condition' | 'precipProb' | 'location'>>;
}

export interface ItemWearStat {
  itemId: string;
  count: number;
  lastWorn?: string;
  /** Days since last worn, or since it was added if never worn. */
  idleDays: number;
  neverWorn: boolean;
  costPerWear?: number;
}

export interface StatsResponse {
  today: string;
  /** Logged days in the last 30 days. */
  daysLogged30: number;
  totalWears: number;
  mostWorn: ItemWearStat[];
  leastWorn: ItemWearStat[];
  /** Not worn for 30+ days (or never, and added 30+ days ago … or never worn at all). */
  forgotten: ItemWearStat[];
  costPerWear: ItemWearStat[];
  /** Share of wears per category in the last 30 days. */
  categoryShare: { category: string; share: number }[];
  /** Fraction of the wardrobe worn at least once in the last 30 days. */
  utilisation30: number;
}
