import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import type { PublicUser } from '@stylesage/shared';

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    name: { type: String, required: true },
    bodyType: { type: String, enum: ['male', 'female'], required: true },
    heightPreset: { type: String, enum: ['short', 'average', 'tall'], default: 'average' },
    buildPreset: { type: String, enum: ['slim', 'regular', 'broad'], default: 'regular' },
    freshnessDays: { type: Number, default: 7 },
    currency: { type: String, default: '₹' },
    city: { type: String },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export type UserDoc = HydratedDocument<InferSchemaType<typeof userSchema>>;
export const User = model('User', userSchema);

export function toPublicUser(u: UserDoc): PublicUser {
  return {
    id: u.id as string,
    email: u.email,
    name: u.name,
    bodyType: u.bodyType,
    heightPreset: u.heightPreset,
    buildPreset: u.buildPreset,
    freshnessDays: u.freshnessDays,
    currency: u.currency,
    city: u.city ?? undefined,
    isDemo: u.isDemo,
  };
}
