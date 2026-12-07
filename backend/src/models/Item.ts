import { Schema, Types, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { CATEGORIES, FORMALITIES, PATTERNS, type WardrobeItem } from '@stylesage/shared';

const itemSchema = new Schema(
  {
    userId: { type: Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true },
    category: { type: String, enum: CATEGORIES, required: true },
    subType: { type: String, required: true },
    colors: { type: [{ _id: false, hex: String, share: Number }], required: true },
    pattern: { type: String, enum: PATTERNS, required: true },
    fabric: { type: String, default: '' },
    formality: { type: String, enum: FORMALITIES, required: true },
    warmth: { type: Number, min: 1, max: 5, required: true },
    description: { type: String, default: '' },
    imageUrl: { type: String, required: true },
    imageKey: { type: String },
    price: { type: Number },
    favorite: { type: Boolean, default: false },
    tagSource: { type: String, enum: ['ai', 'fallback', 'manual'], default: 'manual' },
    /** Items a demo visitor adds; wiped when the demo account is reset. */
    demoAdded: { type: Boolean, default: false },
  },
  { timestamps: true },
);
itemSchema.index({ userId: 1, category: 1 });
itemSchema.index({ userId: 1, createdAt: -1 });

export type ItemDoc = HydratedDocument<InferSchemaType<typeof itemSchema>>;
export const Item = model('Item', itemSchema);

export function toWardrobeItem(d: ItemDoc, wear?: { count: number; last?: Date }): WardrobeItem {
  return {
    id: d.id as string,
    name: d.name,
    category: d.category,
    subType: d.subType,
    colors: d.colors.map((c) => ({ hex: c.hex!, share: c.share! })),
    pattern: d.pattern,
    fabric: d.fabric,
    formality: d.formality,
    warmth: d.warmth,
    description: d.description,
    imageUrl: d.imageUrl,
    price: d.price ?? undefined,
    favorite: d.favorite,
    tagSource: d.tagSource,
    createdAt: d.createdAt.toISOString(),
    wearCount: wear?.count ?? 0,
    lastWornAt: wear?.last?.toISOString(),
  };
}
