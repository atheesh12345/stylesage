import { hexToHsl, hueDistance, isNeutral } from '../color.js';
import type { Formality } from '../items.js';
import type { EngineItem, Occasion, OutfitSlots, WearEntry, WeatherSnapshot } from './types.js';

/** Each rule returns a 0..1 score and a human explanation for the breakdown chips. */
export interface RuleResult {
  score: number;
  detail: string;
  warnings?: string[];
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
export const mainColor = (i: EngineItem) => i.colors[0]?.hex ?? '#808080';

/* ---------------------------------- colour --------------------------------- */

export type Harmony = 'neutral' | 'monochrome' | 'analogous' | 'complementary' | 'triadic' | 'clash' | 'contrast';

/** Classify a pair of colours on the HSL colour wheel. */
export function pairHarmony(a: string, b: string): { harmony: Harmony; score: number } {
  const na = isNeutral(a), nb = isNeutral(b);
  if (na || nb) return { harmony: 'neutral', score: na && nb ? 0.82 : 0.92 };
  const ha = hexToHsl(a), hb = hexToHsl(b);
  const d = hueDistance(ha.h, hb.h);
  const lightGap = Math.abs(ha.l - hb.l);
  if (d <= 12) return { harmony: 'monochrome', score: lightGap >= 0.15 ? 0.9 : 0.7 };
  if (d <= 40) return { harmony: 'analogous', score: 0.88 };
  if (d >= 150) return { harmony: 'complementary', score: 0.86 };
  if (d >= 105 && d <= 135) return { harmony: 'triadic', score: 0.7 };
  if (d > 50 && d < 100) return { harmony: 'clash', score: 0.32 };
  return { harmony: 'contrast', score: 0.55 };
}

const HARMONY_TEXT: Record<Harmony, string> = {
  neutral: 'neutral base',
  monochrome: 'tonal (same hue)',
  analogous: 'analogous colours',
  complementary: 'complementary colours',
  triadic: 'triadic colours',
  clash: 'colours clash',
  contrast: 'bold contrast',
};

export function colorRule(s: OutfitSlots): RuleResult & { harmony: Harmony } {
  const core = [s.top, s.bottom, s.dress].filter(Boolean) as EngineItem[];
  const extra = [s.outerwear, s.shoes].filter(Boolean) as EngineItem[];
  const pairs: { a: EngineItem; b: EngineItem; w: number }[] = [];
  if (s.top && s.bottom) pairs.push({ a: s.top, b: s.bottom, w: 3 });
  for (const e of extra) for (const c of core) pairs.push({ a: e, b: c, w: e === s.shoes ? 0.6 : 1.5 });
  if (s.outerwear && s.shoes) pairs.push({ a: s.outerwear, b: s.shoes, w: 0.5 });
  if (!pairs.length) {
    // A dress alone: judge its own palette (multi-colour prints).
    const d = s.dress;
    if (d && d.colors.length > 1) {
      const p = pairHarmony(d.colors[0]!.hex, d.colors[1]!.hex);
      return { score: Math.max(0.7, p.score), detail: `One-piece with ${HARMONY_TEXT[p.harmony]}`, harmony: p.harmony };
    }
    return { score: 0.85, detail: 'One-piece outfit', harmony: 'neutral' };
  }
  let total = 0, weight = 0;
  let main = 'neutral' as Harmony;
  pairs.forEach((p, i) => {
    const r = pairHarmony(mainColor(p.a), mainColor(p.b));
    if (i === 0) main = r.harmony;
    total += r.score * p.w;
    weight += p.w;
  });
  // Too many loud hues at once looks busy.
  const loud = new Set(
    [...core, ...extra].map(mainColor).filter((h) => !isNeutral(h)).map((h) => Math.round(hexToHsl(h).h / 30)),
  ).size;
  const busy = loud >= 3 ? 0.15 : 0;
  const score = clamp01(total / weight - busy);
  const warnings = main === 'clash' ? ['Top and bottom colours clash'] : [];
  if (busy) warnings.push('Three or more bold colours');
  return { score, detail: busy ? `${HARMONY_TEXT[main]}, but busy` : HARMONY_TEXT[main][0]!.toUpperCase() + HARMONY_TEXT[main].slice(1), harmony: main, warnings };
}

/* -------------------------------- formality -------------------------------- */

export const OCCASION_FIT: Record<Occasion, Record<Formality, number>> = {
  office: { formal: 1, smart_casual: 0.9, ethnic: 0.65, casual: 0.35, sports: 0 },
  college: { casual: 1, smart_casual: 0.85, sports: 0.6, ethnic: 0.65, formal: 0.4 },
  party: { smart_casual: 1, formal: 0.8, casual: 0.65, ethnic: 0.65, sports: 0.1 },
  wedding: { ethnic: 1, formal: 0.9, smart_casual: 0.5, casual: 0.15, sports: 0 },
  gym: { sports: 1, casual: 0.45, smart_casual: 0.05, ethnic: 0, formal: 0 },
  casual: { casual: 1, smart_casual: 0.85, sports: 0.6, ethnic: 0.55, formal: 0.3 },
};

const FORMAL_LEVEL: Record<Formality, number> = { sports: 0, casual: 1, smart_casual: 2, ethnic: 2.5, formal: 3 };

export function formalityRule(s: OutfitSlots, occasion: Occasion): RuleResult {
  const fit = OCCASION_FIT[occasion];
  const parts: [EngineItem, number][] = [];
  for (const [k, w] of [['top', 1], ['bottom', 1], ['dress', 2], ['outerwear', 0.8], ['shoes', 0.6]] as const) {
    const it = s[k];
    if (it) parts.push([it, w]);
  }
  const avg = parts.reduce((t, [i, w]) => t + fit[i.formality] * w, 0) / parts.reduce((t, [, w]) => t + w, 0);
  const levels = parts.map(([i]) => FORMAL_LEVEL[i.formality]);
  const spread = Math.max(...levels) - Math.min(...levels);
  const mismatch = spread >= 2 ? 0.25 : spread >= 1.5 ? 0.1 : 0;
  const worst = parts.reduce((w, p) => (fit[p[0].formality] < fit[w[0].formality] ? p : w));
  // A core garment that is plainly wrong for the occasion (gym shorts at a wedding) caps the score.
  const unsuitable = parts.some(([i]) => i !== s.shoes && fit[i.formality] === 0);
  const score = unsuitable ? Math.min(0.2, clamp01(avg - mismatch)) : clamp01(avg - mismatch);
  let detail: string;
  if (score >= 0.85) detail = 'Right dress code';
  else if (mismatch >= 0.25) detail = 'Mixes very formal and very casual pieces';
  else detail = `${worst[0].name} is a little ${FORMAL_LEVEL[worst[0].formality] < 1.5 ? 'casual' : 'dressy'} for this`;
  const warnings = fit[worst[0].formality] === 0 ? [`${worst[0].name} doesn't suit this occasion`] : [];
  return { score, detail, warnings };
}

/* --------------------------------- weather --------------------------------- */

/** Warmth (1..5 scale) an outfit should have at a given feels-like temperature. */
export function targetWarmth(feelsLikeC: number): number {
  if (feelsLikeC >= 32) return 1.3;
  if (feelsLikeC >= 26) return 2;
  if (feelsLikeC >= 20) return 2.7;
  if (feelsLikeC >= 14) return 3.4;
  if (feelsLikeC >= 7) return 4.2;
  return 5;
}

export function outfitWarmth(s: OutfitSlots): number {
  const base = s.dress ? s.dress.warmth : ((s.top?.warmth ?? 2) * 0.6 + (s.bottom?.warmth ?? 2) * 0.4);
  const layer = s.outerwear ? Math.max(0.4, (s.outerwear.warmth - 1) * 0.55) : 0;
  return base + layer;
}

const OPEN_SHOES = /sandal|flip|slipper|heel|jutti|mojari/;

/** A heavy top with a very light bottom (or the reverse) reads as two different seasons. */
function warmthClash(s: OutfitSlots): boolean {
  return !!s.top && !!s.bottom && Math.abs(s.top.warmth - s.bottom.warmth) >= 3;
}

export function weatherRule(s: OutfitSlots, w: WeatherSnapshot | null): RuleResult {
  if (!w) {
    return warmthClash(s)
      ? { score: 0.5, detail: 'Top and bottom are for different seasons' }
      : { score: 0.7, detail: 'No weather data, judged as mild' };
  }
  const target = targetWarmth(w.feelsLikeC);
  const have = outfitWarmth(s);
  const gap = have - target;
  // ±0.4 on the 1–5 warmth scale is "close enough"; beyond that the score falls off linearly.
  let score = 1 - Math.min(1, Math.max(0, Math.abs(gap) - 0.4) / 2);
  const warnings: string[] = [];
  let detail = Math.abs(gap) < 0.6 ? `Good for ${Math.round(w.feelsLikeC)}°C` : gap > 0 ? `Warm for ${Math.round(w.feelsLikeC)}°C` : `Light for ${Math.round(w.feelsLikeC)}°C`;
  if (gap < -1.3) warnings.push('Might be too cold, add a layer');
  if (gap > 1.3) warnings.push('Might be too warm');
  if (warmthClash(s)) {
    score -= 0.2;
    detail += '; top and bottom are for different seasons';
  }
  if (w.precipProb >= 60) {
    if (s.shoes && OPEN_SHOES.test(s.shoes.subType.toLowerCase())) {
      score -= 0.2;
      warnings.push(`${w.precipProb}% chance of rain: open shoes`);
    }
    if (s.dress && /saree|lehenga|gown|maxi/.test(s.dress.subType.toLowerCase())) score -= 0.1;
    if (s.outerwear && /jacket|coat|trench|windcheater/.test(s.outerwear.subType.toLowerCase())) score += 0.08;
    detail += `, ${w.precipProb}% rain`;
  }
  return { score: clamp01(score), detail, warnings };
}

/* --------------------------------- pattern --------------------------------- */

export function patternRule(s: OutfitSlots): RuleResult {
  const garments = [s.top, s.bottom, s.dress, s.outerwear].filter(Boolean) as EngineItem[];
  const loud = garments.filter((g) => g.pattern !== 'solid');
  if (loud.length === 0) return { score: 0.85, detail: 'All solids: clean but safe' };
  if (loud.length === 1) return { score: 1, detail: `One statement piece (${loud[0]!.pattern})` };
  const kinds = new Set(loud.map((g) => g.pattern));
  const clash = kinds.has('striped') && kinds.has('checked');
  const busy = ['floral', 'printed', 'graphic'].filter((k) => kinds.has(k as never)).length >= 2;
  if (loud.length >= 3) return { score: 0.2, detail: 'Too many patterns', warnings: ['Three patterned pieces'] };
  if (clash || busy) return { score: 0.3, detail: 'Patterns compete', warnings: ['Patterns clash'] };
  return { score: 0.55, detail: 'Two patterns: bold' };
}

/* -------------------------------- freshness -------------------------------- */

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** Last date each item was worn (before or on `today`). */
export function lastWornMap(log: WearEntry[], today: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const e of log) {
    if (e.date > today) continue;
    for (const id of e.itemIds) if (!m.has(id) || m.get(id)! < e.date) m.set(id, e.date);
  }
  return m;
}

/**
 * Penalise items worn within the last `days` days: worn yesterday ≈ full penalty, fading linearly.
 * Items not worn for 30+ days get a small "rediscover" bonus. Repeating the exact same core outfit
 * within twice the window costs extra.
 */
export function freshnessRule(s: OutfitSlots, lastWorn: Map<string, string>, log: WearEntry[], today: string, days: number): RuleResult {
  const items = [s.top, s.bottom, s.dress, s.outerwear, s.shoes].filter(Boolean) as EngineItem[];
  if (days <= 0) return { score: 1, detail: 'Repeat avoidance is off' };
  const weightOf = (i: EngineItem) => (i === s.shoes ? 0.4 : i === s.outerwear ? 0.7 : 1);
  let worst: { item: EngineItem; ago: number } | null = null;
  let total = 0, weight = 0, rediscovered = 0;
  for (const it of items) {
    const last = lastWorn.get(it.id);
    const ago = last ? daysBetween(last, today) : Infinity;
    const penalty = ago < days ? 1 - ago / days : 0;
    if (ago >= 30) rediscovered++;
    if (penalty > 0 && (!worst || ago < worst.ago)) worst = { item: it, ago };
    total += (1 - penalty) * weightOf(it);
    weight += weightOf(it);
  }
  const mean = total / weight;
  const minScore = worst ? Math.max(0, worst.ago / days) : 1;
  let score = 0.5 * mean + 0.5 * Math.max(minScore, worst && worst.item === s.shoes ? 0.6 : 0);
  const coreIds = [s.top, s.bottom, s.dress].filter(Boolean).map((i) => i!.id).sort().join();
  const repeat = log.find((e) => e.date <= today && daysBetween(e.date, today) < days * 2 && coreIds && [s.top, s.bottom, s.dress].filter(Boolean).every((i) => e.itemIds.includes(i!.id)));
  if (repeat) score -= 0.3;
  score = clamp01(score + Math.min(0.08, rediscovered * 0.04));
  let detail: string;
  if (repeat) detail = `Same outfit as ${daysBetween(repeat.date, today) === 0 ? 'today' : `${daysBetween(repeat.date, today)} days ago`}`;
  else if (worst) detail = `${worst.item.name} worn ${worst.ago === 0 ? 'today' : worst.ago === 1 ? 'yesterday' : `${worst.ago} days ago`}`;
  else if (rediscovered) detail = rediscovered === items.length ? 'Nothing worn in a month: rediscover these' : 'Includes something you haven’t worn in a while';
  else detail = `Nothing worn in the last ${days} days`;
  return { score, detail };
}
