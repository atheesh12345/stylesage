import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import type { Config } from './config.js';
import { HttpError, errorHandler } from './lib/http.js';
import { authRouter } from './routes/auth.js';

export function createApp(config: Config) {
  const app = express();
  app.disable('x-powered-by');
  if (config.TRUST_PROXY) app.set('trust proxy', config.TRUST_PROXY);

  app.use(helmet());
  // Only needed in dev if the frontend calls the API directly; production is same-origin via Netlify.
  if (config.CORS_ORIGIN) app.use(cors({ origin: config.CORS_ORIGIN.split(','), credentials: true }));
  app.use(express.json({ limit: '100kb' })); // images never pass through the API
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, db: mongoose.connection.readyState === 1 ? 'up' : 'down', uptime: Math.round(process.uptime()) });
  });

  app.use('/api/auth', authRouter(config));

  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found')));
  app.use(errorHandler);
  return app;
}
