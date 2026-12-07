import { colorRule, formalityRule, freshnessRule, lastWornMap, outfitWarmth, patternRule, targetWarmth, weatherRule, OCCASION_FIT } from './rules.js';
import type { ComponentKey, EngineInput, EngineItem, OutfitSlots, RankedOutfit, ScoreComponent } from './types.js';

/** Weights of the rule components; they sum to 1 so the final score reads as a percentage. */
export const WEIGHTS: Record<ComponentKey, number> = {
  color: 0.24,
  formality: 0.26,
  weather: 0.2,
  pattern: 0.1,
  freshness: 0.2,
};

const LABELS: Record<ComponentKey, string> = {
  color: 'Colour',
  formality: 'Occasion',
  weather: 'Weather',
  pattern: 'Pattern',
  freshness: 'Freshness',
};

const MAX_PER_CATEGORY = 40;
/** Ranking penalty per earlier pick that already used the same core garment. */
export const VARIETY_PENALTY = 6; // prefilter keeps generation O(40×40) even for big wardrobes

export function scoreOutfit(slots: OutfitSlots, input: EngineInput, lastWorn = lastWornMap(input.wearLog, input.today)): RankedOutfit {
  const results = {
    color: colorRule(slots),
    formality: formalityRule(slots, input.occasion),
    weather: weatherRule(slots, input.weather),
    pattern: patternRule(slots),
    freshness: freshnessRule(slots, lastWorn, input.wearLog, input.today, input.freshnessDays),
  };
  const breakdown: ScoreComponent[] = (Object.keys(WEIGHTS) as ComponentKey[]).map((key) => ({
    key,
    label: LABELS[key],
    score: Number(results[key].score.toFixed(3)),
    weight: WEIGHTS[key],
    detail: results[key].detail,
  }));
  const items = Object.values(slots).filter(Boolean) as EngineItem[];
  const favBonus = items.some((i) => i.favorite) ? 0.02 : 0;
  const raw = breakdown.reduce((t, c) => t + c.score * c.weight, 0) + favBonus;
  const itemIds = items.map((i) => i.id).sort();
  return {
    id: itemIds.join('+'),
    slots,
    itemIds,
    score: Math.round(Math.min(1, raw) * 1000) / 10,
    breakdown,
    warnings: Object.values(results).flatMap((r) => r.warnings ?? []),
  };
}

/** Cheap per-item pre-score used to trim huge wardrobes before pairing. */
function unary(item: EngineItem, input: EngineInput): number {
  const fit = OCCASION_FIT[input.occasion][item.formality];
  const warmth = input.weather ? 1 - Math.min(1, Math.abs(item.warmth - targetWarmth(input.weather.feelsLikeC)) / 3) : 0.7;
  return fit * 0.6 + warmth * 0.4;
}

const TAILORED = /blazer|suit|waistcoat|tuxedo/;
const STYLE_LAYER_OCCASIONS = new Set(['office', 'party', 'wedding']);

/**
 * A layer has to have a reason to be there: the weather needs the warmth, or the occasion calls for a
 * tailored (or, over ethnic wear, an ethnic) layer. Otherwise any extra piece tends to nudge the
 * averaged colour and freshness scores up, and every outfit would come with a jacket.
 */
export function layerAllowed(base: OutfitSlots, layer: EngineItem, input: Pick<EngineInput, 'weather' | 'occasion'>): boolean {
  const core = [base.top, base.bottom, base.dress].filter(Boolean) as EngineItem[];
  const ethnicBase = core.some((i) => i.formality === 'ethnic');
  const tailored = TAILORED.test(layer.subType.toLowerCase());
  if (ethnicBase && tailored) return false; // no blazer over a saree or kurta
  const w = input.weather;
  if (w && outfitWarmth(base) < targetWarmth(w.feelsLikeC) - 0.4) return true;
  if (!STYLE_LAYER_OCCASIONS.has(input.occasion)) return false;
  return ethnicBase ? layer.formality === 'ethnic' : tailored || layer.formality === 'formal';
}

function top<T>(xs: T[], by: (x: T) => number, n: number): T[] {
  return xs.length <= n ? xs : [...xs].sort((a, b) => by(b) - by(a)).slice(0, n);
}

/**
 * Generate every valid outfit (top+bottom or dress), pick the best optional layer and shoes for each,
 * score with the transparent rules, then select a diverse top list (an item already used in a higher
 * outfit costs points, so the list isn't ten variations of one shirt).
 */
export function recommend(input: EngineInput): RankedOutfit[] {
  const limit = input.limit ?? 10;
  const by = (c: EngineItem['category']) => top(input.items.filter((i) => i.category === c), (i) => unary(i, input), MAX_PER_CATEGORY);
  const tops = by('top'), bottoms = by('bottom'), dresses = by('dress'), layers = by('outerwear'), shoes = by('shoes');
  const lastWorn = lastWornMap(input.wearLog, input.today);

  const bases: OutfitSlots[] = [];
  for (const t of tops) for (const b of bottoms) bases.push({ top: t, bottom: b });
  for (const d of dresses) bases.push({ dress: d });

  // Stage 1: score every base outfit on its own; stage 2: search layers and shoes only for the best
  // bases. Keeps the work at O(bases + 60 × (layers + shoes)) instead of O(bases × (layers + shoes)).
  const baseScores = bases.map((b) => scoreOutfit(b, input, lastWorn)).sort((a, b) => b.score - a.score);
  const scored: RankedOutfit[] = [];
  for (const baseScored of baseScores.slice(0, 60)) {
    const base = baseScored.slots;
    let best = baseScored;
    for (const l of layers) {
      if (!layerAllowed(base, l, input)) continue;
      const cand = scoreOutfit({ ...base, outerwear: l }, input, lastWorn);
      if (cand.score > best.score + 0.5) best = cand; // a layer must earn its place
    }
    if (shoes.length) {
      let withShoes: RankedOutfit | null = null;
      for (const s of shoes) {
        const cand = scoreOutfit({ ...best.slots, shoes: s }, input, lastWorn);
        if (!withShoes || cand.score > withShoes.score) withShoes = cand;
      }
      best = withShoes!;
    }
    scored.push(best);
  }

  scored.sort((a, b) => b.score - a.score);
  const picked: RankedOutfit[] = [];
  const usage = new Map<string, number>();
  const pool = scored.slice(0, 200);
  const coreOf = (o: RankedOutfit) => [o.slots.top, o.slots.bottom, o.slots.dress].filter(Boolean) as EngineItem[];
  // A repeated layer costs half as much as a repeated core garment.
  const weightOf = (o: RankedOutfit, it: EngineItem) => (it === o.slots.outerwear ? 0.5 : 1);
  const variedOf = (o: RankedOutfit) => [...coreOf(o), ...(o.slots.outerwear ? [o.slots.outerwear] : [])];
  while (picked.length < limit && pool.length) {
    let bi = 0, bv = -Infinity;
    pool.forEach((o, i) => {
      const v = o.score - variedOf(o).reduce((t, it) => t + (usage.get(it.id) ?? 0) * VARIETY_PENALTY * weightOf(o, it), 0);
      if (v > bv) { bv = v; bi = i; }
    });
    const chosen = pool.splice(bi, 1)[0]!;
    const shared = variedOf(chosen).filter((it) => usage.has(it.id));
    if (shared.length) chosen.variety = { penalty: Math.round((chosen.score - bv) * 10) / 10, sharedWith: shared.map((i) => i.name) };
    picked.push(chosen);
    for (const it of variedOf(chosen)) usage.set(it.id, (usage.get(it.id) ?? 0) + 1);
  }
  return picked;
}

/** Plain-language explanation when no LLM is available (or as the LLM's fallback). */
export function ruleExplanation(o: RankedOutfit, input: Pick<EngineInput, 'occasion' | 'weather'>): string {
  const best = [...o.breakdown].sort((a, b) => b.score * b.weight - a.score * a.weight).slice(0, 2);
  const parts = best.map((c) => c.detail.charAt(0).toLowerCase() + c.detail.slice(1));
  const names = Object.values(o.slots).filter(Boolean).map((i) => i!.name);
  const lead = `${names.slice(0, -1).join(', ')}${names.length > 1 ? ' and ' : ''}${names.at(-1)}`;
  const weather = input.weather ? ` for ${Math.round(input.weather.feelsLikeC)}°C` : '';
  return `${lead}${weather}: ${parts.join('; ')}.${o.warnings[0] ? ` Note: ${o.warnings[0].toLowerCase()}.` : ''}`;
}
