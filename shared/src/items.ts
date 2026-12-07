import { z } from 'zod';

export const CATEGORIES = ['top', 'bottom', 'dress', 'outerwear', 'shoes', 'accessory'] as const;
export const PATTERNS = ['solid', 'striped', 'checked', 'printed', 'floral', 'graphic', 'embroidered', 'other'] as const;
export const FORMALITIES = ['casual', 'smart_casual', 'formal', 'ethnic', 'sports'] as const;

export const categorySchema = z.enum(CATEGORIES);
export const patternSchema = z.enum(PATTERNS);
export const formalitySchema = z.enum(FORMALITIES);
export type Category = z.infer<typeof categorySchema>;
export type Pattern = z.infer<typeof patternSchema>;
export type Formality = z.infer<typeof formalitySchema>;

/** Suggested sub-types per category (free text is still allowed). */
export const SUBTYPES: Record<Category, string[]> = {
  top: ['t-shirt', 'shirt', 'polo', 'blouse', 'kurta', 'kurti', 'sweater', 'hoodie', 'tank top', 'crop top'],
  bottom: ['jeans', 'chinos', 'trousers', 'shorts', 'skirt', 'joggers', 'leggings', 'palazzo', 'dhoti'],
  dress: ['dress', 'maxi dress', 'saree', 'lehenga', 'anarkali', 'jumpsuit', 'gown'],
  outerwear: ['jacket', 'blazer', 'denim jacket', 'coat', 'cardigan', 'nehru jacket', 'shrug'],
  shoes: ['sneakers', 'loafers', 'formal shoes', 'boots', 'sandals', 'heels', 'flats', 'sports shoes', 'juttis'],
  accessory: ['watch', 'belt', 'scarf', 'dupatta', 'cap', 'bag', 'sunglasses', 'tie'],
};

export const FORMALITY_LABEL: Record<Formality, string> = {
  casual: 'Casual',
  smart_casual: 'Smart casual',
  formal: 'Formal',
  ethnic: 'Ethnic',
  sports: 'Sports',
};

export const hexSchema = z
  .string()
  .trim()
  .regex(/^#?[0-9a-fA-F]{6}$/, 'Expected a hex colour like #1a2b3c')
  .transform((v) => (v.startsWith('#') ? v : `#${v}`).toLowerCase());

export const colorSchema = z.object({
  hex: hexSchema,
  /** Fraction of the garment's visible pixels (0..1). */
  share: z.number().min(0).max(1),
});
export type ItemColor = z.infer<typeof colorSchema>;

/** 1 = very light (summer) … 5 = heavy (winter). */
export const warmthSchema = z.number().int().min(1).max(5);

/** Everything about an item that the user (or the AI) can set. */
export const itemTagsSchema = z.object({
  name: z.string().trim().min(1, 'Required').max(60),
  category: categorySchema,
  subType: z.string().trim().min(1, 'Required').max(40),
  colors: z.array(colorSchema).min(1).max(5),
  pattern: patternSchema,
  fabric: z.string().trim().max(40).default(''),
  formality: formalitySchema,
  warmth: warmthSchema,
  description: z.string().trim().max(240).default(''),
});
export type ItemTags = z.infer<typeof itemTagsSchema>;

export const itemCreateSchema = itemTagsSchema.extend({
  imageUrl: z.string().min(1).max(500),
  imageKey: z.string().max(200).optional(),
  price: z.number().min(0).max(10_000_000).optional(),
  tagSource: z.enum(['ai', 'fallback', 'manual']).default('manual'),
});
export type ItemCreate = z.infer<typeof itemCreateSchema>;

export const itemUpdateSchema = itemTagsSchema.partial().extend({
  price: z.number().min(0).max(10_000_000).nullable().optional(),
  favorite: z.boolean().optional(),
});
export type ItemUpdate = z.infer<typeof itemUpdateSchema>;

export interface WardrobeItem extends ItemTags {
  id: string;
  imageUrl: string;
  price?: number;
  favorite: boolean;
  tagSource: 'ai' | 'fallback' | 'manual';
  createdAt: string;
  /** Derived from the wear log. */
  wearCount: number;
  lastWornAt?: string;
}

/**
 * What the vision model must return. Kept loose on purpose (strings, then coerced) so a slightly
 * off answer like "Smart Casual" or warmth "3" is repaired instead of thrown away.
 */
export const aiTagSchema = z.object({
  name: z.string().min(1).max(80).transform((s) => s.trim().slice(0, 60)),
  category: z.string().transform((s) => s.trim().toLowerCase()).pipe(categorySchema),
  subType: z.string().min(1).max(60).transform((s) => s.trim().toLowerCase().slice(0, 40)),
  colors: z.array(hexSchema).min(1).max(5),
  pattern: z
    .string()
    .transform((s) => s.trim().toLowerCase())
    .transform((s) => ((PATTERNS as readonly string[]).includes(s) ? s : 'other'))
    .pipe(patternSchema),
  fabric: z.string().max(60).transform((s) => s.trim().toLowerCase().slice(0, 40)),
  formality: z
    .string()
    .transform((s) => s.trim().toLowerCase().replace(/[\s-]+/g, '_'))
    .pipe(formalitySchema),
  warmth: z.coerce.number().int().min(1).max(5),
  description: z.string().max(400).transform((s) => s.trim().slice(0, 240)),
  /** The model's own sanity check: did it see exactly one clothing item? */
  isClothing: z.boolean().optional(),
});
export type AiTags = z.infer<typeof aiTagSchema>;

export const tagRequestSchema = z.object({
  /** Small JPEG/WebP data URL (the browser downsizes to ≤512 px before sending). */
  image: z
    .string()
    .max(700_000)
    .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, 'Expected a base64 image data URL'),
  /** Colours measured from the cut-out's pixels in the browser. */
  colors: z.array(colorSchema).max(5).default([]),
});
export type TagRequest = z.infer<typeof tagRequestSchema>;

export interface TagResponse {
  tags: ItemTags;
  source: 'ai' | 'fallback';
  /** Why the fallback was used, for an honest UI message. */
  note?: string;
  model?: string;
}
