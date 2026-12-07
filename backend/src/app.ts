import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import type { Config } from './config.js';
import { HttpError, errorHandler } from './lib/http.js';
import { requireAuth } from './middleware/auth.js';
import { createProvider, type LlmProvider } from './ai/provider.js';
import { DailyQuota } from './ai/quota.js';
import { createStorage, type ImageStorage } from './storage/index.js';
import { authRouter } from './routes/auth.js';
import { aiRouter } from './routes/ai.js';
import { imagesRouter } from './routes/images.js';
import { itemsRouter } from './routes/items.js';
import { recommendationsRouter } from './routes/recommendations.js';
import { statsRouter, wearRouter } from './routes/wear.js';
import { WeatherService } from './services/weather.js';

export interface AppDeps {
  ai?: LlmProvider | null;
  storage?: ImageStorage;
  weather?: WeatherService;
}

export function createApp(config: Config, deps: AppDeps = {}) {
  const ai = deps.ai !== undefined ? deps.ai : createProvider(config);
  const storage = deps.storage ?? createStorage(config);
  const quota = new DailyQuota(config.AI_DAILY_CAP);
  const weather = deps.weather ?? new WeatherService();
  const auth = requireAuth(config.JWT_SECRET);

  const app = express();
  app.disable('x-powered-by');
  if (config.TRUST_PROXY) app.set('trust proxy', config.TRUST_PROXY);

  app.use(helmet());
  // Only needed in dev if the frontend calls the API directly; production is same-origin via Netlify.
  if (config.CORS_ORIGIN) app.use(cors({ origin: config.CORS_ORIGIN.split(','), credentials: true }));
  app.use(express.json({ limit: '100kb' })); // images go to the image store, not through JSON routes
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      db: mongoose.connection.readyState === 1 ? 'up' : 'down',
      ai: ai ? ai.name : 'off',
      storage: storage.driver,
      demo: !!config.DEMO_MODE,
      uptime: Math.round(process.uptime()),
    });
  });

  app.use('/api/auth', authRouter(config));
  app.use('/api/ai', aiRouter(config, auth, ai, quota));
  app.use('/api/images', imagesRouter(auth, storage));
  app.use('/api/items', itemsRouter(config, auth, storage));
  app.use('/api/wear', wearRouter(auth));
  app.use('/api/stats', statsRouter(auth));
  app.use('/api/recommendations', recommendationsRouter(config, auth, weather, ai, quota));

  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found')));
  app.use(errorHandler);
  return app;
}
