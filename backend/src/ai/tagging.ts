import { aiTagSchema, colorFamily, type ItemColor, type ItemTags, type TagRequest, type TagResponse, CATEGORIES, PATTERNS, FORMALITIES } from '@stylesage/shared';
import { completeJson } from './json.js';
import { AiError, type LlmProvider } from './provider.js';
import type { DailyQuota } from './quota.js';

const SYSTEM = `You catalogue clothing for a wardrobe app. You look at ONE photo of ONE garment (background usually removed) and describe it precisely. You never describe people. Reply with a single JSON object and nothing else.`;

function instructions(colors: ItemColor[]): string {
  const measured = colors.length
    ? `Colours measured from the pixels (hex, share of garment): ${colors.map((c) => `${c.hex} ${Math.round(c.share * 100)}%`).join(', ')}. Use them unless clearly wrong.`
    : 'Estimate the dominant colours yourself.';
  return `Return exactly this JSON shape:
{
  "name": "short display name, max 5 words, e.g. \\"Navy striped oxford shirt\\"",
  "category": one of ${JSON.stringify(CATEGORIES)},
  "subType": "specific type, e.g. t-shirt, shirt, polo, kurta, jeans, chinos, skirt, saree, blazer, sneakers",
  "colors": ["#rrggbb", ...] 1-4 dominant colours, most dominant first,
  "pattern": one of ${JSON.stringify(PATTERNS)},
  "fabric": "best guess, e.g. cotton, denim, linen, wool, silk, polyester, leather",
  "formality": one of ${JSON.stringify(FORMALITIES)},
  "warmth": integer 1-5 (1 = very light summer wear, 3 = all-season, 5 = heavy winter wear),
  "description": "one sentence, max 25 words, about cut, details and how to style it",
  "isClothing": true if the photo shows a single clothing item, shoe or accessory, else false
}
Rules: a saree, lehenga or one-piece dress is category "dress". Jackets, blazers, coats and cardigans are "outerwear". Kurtas are "top" with formality "ethnic" unless clearly casual.
${measured}`;
}

/** Used when no AI is configured or the call fails: measured colours plus neutral defaults to review. */
export function fallbackTags(colors: ItemColor[]): ItemTags {
  const main = colors[0]?.hex ?? '#888888';
  const family = colorFamily(main);
  return {
    name: `${family[0]!.toUpperCase()}${family.slice(1)} item`,
    category: 'top',
    subType: '',
    colors: colors.length ? colors : [{ hex: main, share: 1 }],
    pattern: 'solid',
    fabric: '',
    formality: 'casual',
    warmth: 3,
    description: '',
  };
}

export async function tagImage(provider: LlmProvider | null, quota: DailyQuota, req: TagRequest): Promise<TagResponse> {
  if (!provider) {
    return { tags: fallbackTags(req.colors), source: 'fallback', note: 'AI tagging is not configured on this server, so only colours were detected. Please fill in the rest.' };
  }
  try {
    quota.take();
    const { data } = await completeJson(
      provider,
      [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: [{ type: 'text', text: instructions(req.colors) }, { type: 'image_url', image_url: { url: req.image } }] },
      ],
      aiTagSchema,
      { maxTokens: 600, temperature: 0.1 },
    );
    const colors: ItemColor[] = req.colors.length
      ? req.colors // pixel-measured shares beat the model's guess
      : data.colors.map((hex, i, all) => ({ hex, share: Number((1 / all.length).toFixed(2)) + (i === 0 ? 0.01 : 0) }));
    const { isClothing, colors: _c, ...rest } = data;
    return {
      tags: { ...rest, colors },
      source: 'ai',
      model: provider.model,
      note: isClothing === false ? "This photo doesn't look like a single clothing item. Please check the tags." : undefined,
    };
  } catch (err) {
    const reason =
      err instanceof AiError
        ? err.kind === 'quota'
          ? 'the free AI quota is used up for now'
          : err.kind === 'timeout'
            ? 'the AI took too long'
            : err.kind === 'invalid'
              ? 'the AI answer was not valid'
              : 'the AI service is unavailable'
        : 'of an unexpected error';
    if (!(err instanceof AiError)) console.error(err);
    else console.warn(`AI tagging failed: ${err.message}`);
    return { tags: fallbackTags(req.colors), source: 'fallback', note: `AI tagging failed because ${reason}. Colours were detected; please fill in the rest.` };
  }
}
