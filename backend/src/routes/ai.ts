import { Router, json, type RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import { tagRequestSchema } from '@stylesage/shared';
import type { Config } from '../config.js';
import type { LlmProvider } from '../ai/provider.js';
import type { DailyQuota } from '../ai/quota.js';
import { tagImage } from '../ai/tagging.js';
import { handler, parseBody } from '../lib/http.js';

export function aiLimiter(config: Config) {
  return rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: config.NODE_ENV === 'test' ? 1000 : config.AI_RATE_PER_HOUR,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'You have used the AI a lot in the last hour. Please try again later.' },
  });
}

export function aiRouter(config: Config, auth: RequestHandler, provider: LlmProvider | null, quota: DailyQuota): Router {
  const router = Router();
  const limiter = aiLimiter(config);

  router.get('/status', (_req, res) => {
    res.json({ configured: !!provider, provider: provider?.name ?? null, model: provider?.model ?? null, remainingToday: quota.remaining });
  });

  router.post(
    '/tag',
    auth,
    limiter,
    json({ limit: '800kb' }), // a ≤512 px JPEG data URL; the global limit is 100 kb
    handler(async (req, res) => {
      const input = parseBody(tagRequestSchema, req.body);
      res.json(await tagImage(provider, quota, input));
    }),
  );

  return router;
}
