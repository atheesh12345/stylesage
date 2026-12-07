import { z } from 'zod';

/** Validation shared by the API (zod on every request) and the React forms. */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email'));
export const passwordSchema = z
  .string()
  .min(8, 'At least 8 characters')
  .max(72, 'At most 72 characters'); // bcrypt only reads the first 72 bytes

export const bodyTypeSchema = z.enum(['male', 'female']);
export const heightPresetSchema = z.enum(['short', 'average', 'tall']);
export const buildPresetSchema = z.enum(['slim', 'regular', 'broad']);

export const signupSchema = z.object({
  name: z.string().trim().min(1, 'Required').max(60),
  email: emailSchema,
  password: passwordSchema,
  bodyType: bodyTypeSchema,
});
export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Required').max(72),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const profileSchema = z.object({
  name: z.string().trim().min(1).max(60),
  bodyType: bodyTypeSchema,
  heightPreset: heightPresetSchema,
  buildPreset: buildPresetSchema,
  /** Days an item stays "recently worn" for recommendations. */
  freshnessDays: z.number().int().min(0).max(60),
  currency: z.string().trim().min(1).max(4),
  /** Optional fixed location for weather; otherwise the browser asks for geolocation. */
  city: z.string().trim().max(80).optional(),
});
export type Profile = z.infer<typeof profileSchema>;
export const profileUpdateSchema = profileSchema.partial();
export type ProfileUpdate = z.infer<typeof profileUpdateSchema>;

export interface PublicUser extends Profile {
  id: string;
  email: string;
  isDemo: boolean;
}
