import { z } from 'zod';
import { OCCASION_LABEL, colorFamily, ruleExplanation, type Occasion, type RankedOutfit, type WeatherSnapshot } from '@stylesage/shared';
import { completeJson } from './json.js';
import { AiError, type LlmProvider } from './provider.js';
import type { DailyQuota } from './quota.js';

export interface Explained {
  id: string;
  explanation: string;
  tip?: string;
}

export interface StylistResult {
  order: string[];
  explanations: Record<string, Explained>;
  source: 'ai' | 'rules';
  note?: string;
}

const replySchema = z.object({
  picks: z
    .array(
      z.object({
        id: z.string(),
        explanation: z.string().min(10).max(400).transform((s) => s.trim()),
        tip: z.string().max(200).optional().transform((s) => s?.trim() || undefined),
      }),
    )
    .min(1)
    .max(5),
});

function describe(o: RankedOutfit, i: number): string {
  const items = Object.entries(o.slots)
    .filter(([, v]) => v)
    .map(([slot, v]) => `${slot}: ${v!.name} (${v!.subType}, ${colorFamily(v!.colors[0]?.hex ?? '#888888')}, ${v!.pattern})`)
    .join('; ');
  const why = o.breakdown.map((c) => `${c.label} ${Math.round(c.score * 100)}% (${c.detail})`).join(', ');
  return `Outfit ${i + 1} [id=${o.id}] score ${o.score}: ${items}. Rule scores: ${why}.${o.warnings.length ? ` Warnings: ${o.warnings.join('; ')}.` : ''}`;
}

function rulesOnly(top: RankedOutfit[], occasion: Occasion, weather: WeatherSnapshot | null, note?: string): StylistResult {
  return {
    order: top.map((o) => o.id),
    explanations: Object.fromEntries(top.map((o) => [o.id, { id: o.id, explanation: ruleExplanation(o, { occasion, weather }) }])),
    source: 'rules',
    note,
  };
}

/**
 * The LLM writes a short stylist note for each of the top outfits and may re-rank them. It can only
 * reorder the outfits it was given (ids are validated); the rule engine stays the source of truth for
 * which outfits are considered at all.
 */
export async function explainTopOutfits(
  provider: LlmProvider | null,
  quota: DailyQuota,
  top: RankedOutfit[],
  ctx: { occasion: Occasion; weather: WeatherSnapshot | null },
): Promise<StylistResult> {
  if (!top.length) return { order: [], explanations: {}, source: 'rules' };
  if (!provider) return rulesOnly(top, ctx.occasion, ctx.weather, 'AI stylist is not configured; explanations come from the scoring rules.');
  const w = ctx.weather;
  const prompt = `Occasion: ${OCCASION_LABEL[ctx.occasion]}. Weather: ${w ? `${w.condition}, feels like ${Math.round(w.feelsLikeC)}°C (min ${Math.round(w.minC)}, max ${Math.round(w.maxC)}), ${w.precipProb}% chance of rain` : 'unknown'}.

${top.map(describe).join('\n')}

Act as a friendly personal stylist. Re-rank these ${top.length} outfits for this occasion and weather (you may keep the order), and for each write:
- "explanation": 1-2 sentences, max 45 words, why it works today (mention colours, occasion fit or weather; be specific, no generic filler)
- "tip": optional styling tip, max 15 words (e.g. roll the sleeves, tuck in, add a belt)
Each outfit is exactly the items listed for it. Never mention a garment that is not in that outfit's own list, and never borrow pieces from another outfit.
Reply with JSON only: {"picks":[{"id":"<id exactly as given>","explanation":"...","tip":"..."}]} with the best outfit first.`;
  try {
    quota.take();
    const { data } = await completeJson(
      provider,
      [
        { role: 'system', content: 'You are a concise, practical fashion stylist. Only discuss the clothes given. Reply with JSON only.' },
        { role: 'user', content: prompt },
      ],
      replySchema,
      { maxTokens: 700, temperature: 0.4 },
    );
    const valid = new Set(top.map((o) => o.id));
    const seen = new Set<string>();
    const picks = data.picks.filter((p) => valid.has(p.id) && !seen.has(p.id) && seen.add(p.id));
    if (!picks.length) throw new AiError('AI returned unknown outfit ids', 'invalid');
    const base = rulesOnly(top, ctx.occasion, ctx.weather);
    const order = [...picks.map((p) => p.id), ...top.map((o) => o.id).filter((id) => !seen.has(id))];
    for (const p of picks) base.explanations[p.id] = { id: p.id, explanation: p.explanation, tip: p.tip };
    return { order, explanations: base.explanations, source: 'ai' };
  } catch (err) {
    console.warn(`Stylist fallback: ${err instanceof Error ? err.message : err}`);
    const why = err instanceof AiError && err.kind === 'quota' ? 'the free AI quota is used up for now' : 'the AI stylist is unavailable right now';
    return rulesOnly(top, ctx.occasion, ctx.weather, `Explanations come from the scoring rules because ${why}.`);
  }
}
