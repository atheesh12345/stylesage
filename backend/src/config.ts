import { z } from 'zod';

const optionalString = z.string().optional().transform((v) => (v ? v : undefined));

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  MONGODB_URI: optionalString,
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  CORS_ORIGIN: optionalString,
  /** Number of proxies in front of the app (Netlify + Render = 2) so req.ip is the visitor's IP. */
  TRUST_PROXY: z.coerce.number().default(0),

  // --- AI (any OpenAI-compatible endpoint) ---
  AI_PROVIDER: z.enum(['gemini', 'groq', 'openrouter', 'custom', 'none']).optional(),
  AI_API_KEY: optionalString,
  AI_MODEL: optionalString,
  AI_BASE_URL: optionalString,
  AI_TIMEOUT_MS: z.coerce.number().default(30_000),
  /** Per-IP AI calls per hour, and a global daily cap that protects the free quota. */
  AI_RATE_PER_HOUR: z.coerce.number().default(30),
  AI_DAILY_CAP: z.coerce.number().default(400),

  // --- Images ---
  CLOUDINARY_CLOUD_NAME: optionalString,
  CLOUDINARY_API_KEY: optionalString,
  CLOUDINARY_API_SECRET: optionalString,
  CLOUDINARY_FOLDER: z.string().default('stylesage'),
  MAX_ITEMS_PER_USER: z.coerce.number().default(300),

  /** Public demo: seeds a shared, read-only demo wardrobe on boot and enables POST /api/auth/demo. */
  DEMO_MODE: z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1'),
});

export type Config = z.infer<typeof envSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment:\n${issues}`);
  }
  if (parsed.data.NODE_ENV === 'production' && !parsed.data.MONGODB_URI) {
    throw new Error('MONGODB_URI is required in production');
  }
  return parsed.data;
}
