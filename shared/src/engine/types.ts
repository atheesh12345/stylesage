import { z } from 'zod';
import type { Category, Formality, ItemColor, Pattern } from '../items.js';

export const OCCASIONS = ['office', 'college', 'party', 'wedding', 'gym', 'casual'] as const;
export const occasionSchema = z.enum(OCCASIONS);
export type Occasion = z.infer<typeof occasionSchema>;
export const OCCASION_LABEL: Record<Occasion, string> = {
  office: 'Office',
  college: 'College',
  party: 'Party',
  wedding: 'Wedding',
  gym: 'Gym',
  casual: 'Casual outing',
};

/** The subset of a wardrobe item the engine needs. */
export interface EngineItem {
  id: string;
  name: string;
  category: Category;
  subType: string;
  colors: ItemColor[];
  pattern: Pattern;
  formality: Formality;
  warmth: number;
  favorite?: boolean;
}

export interface WearEntry {
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  itemIds: string[];
}

export interface WeatherSnapshot {
  /** Feels-like temperature used for dressing decisions (°C). */
  feelsLikeC: number;
  tempC: number;
  minC: number;
  maxC: number;
  /** Max precipitation probability today, 0..100. */
  precipProb: number;
  windKmh: number;
  /** WMO weather code and a human label. */
  code: number;
  condition: string;
  location?: string;
}

export type ComponentKey = 'color' | 'formality' | 'weather' | 'pattern' | 'freshness';

export interface ScoreComponent {
  key: ComponentKey;
  label: string;
  /** 0..1 */
  score: number;
  weight: number;
  detail: string;
}

export interface OutfitSlots {
  top?: EngineItem;
  bottom?: EngineItem;
  dress?: EngineItem;
  outerwear?: EngineItem;
  shoes?: EngineItem;
}

export interface RankedOutfit {
  /** Stable id: sorted item ids. */
  id: string;
  slots: OutfitSlots;
  itemIds: string[];
  /** 0..100 */
  score: number;
  breakdown: ScoreComponent[];
  warnings: string[];
  /** Points deducted while ordering the list so it isn't ten variants of one shirt (score is unchanged). */
  variety?: { penalty: number; sharedWith: string[] };
}

export interface EngineInput {
  items: EngineItem[];
  wearLog: WearEntry[];
  weather: WeatherSnapshot | null;
  occasion: Occasion;
  /** YYYY-MM-DD of "today" in the user's timezone. */
  today: string;
  freshnessDays: number;
  limit?: number;
}
