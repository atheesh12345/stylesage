import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { loginSchema, profileUpdateSchema, signupSchema } from '@stylesage/shared';
import type { Config } from '../config.js';
import { HttpError, handler, parseBody } from '../lib/http.js';
import jwt from 'jsonwebtoken';
import { AUTH_COOKIE, clearSessionCookie, requireAuth, setSessionCookie, signSession } from '../middleware/auth.js';
import { User, toPublicUser } from '../models/User.js';
import { ensureFreshDemo } from '../demo/seed.js';

const BCRYPT_ROUNDS = 10;
// Compared against when the email is unknown, so response time doesn't reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

export function authRouter(config: Config): Router {
  const router = Router();
  const secure = config.NODE_ENV === 'production';
  const auth = requireAuth(config.JWT_SECRET);

  const credentialLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.NODE_ENV === 'test' ? 1000 : 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many attempts, try again in a few minutes' },
  });

  router.post(
    '/signup',
    credentialLimiter,
    handler(async (req, res) => {
      const input = parseBody(signupSchema, req.body);
      if (await User.exists({ email: input.email })) {
        throw new HttpError(409, 'An account with this email already exists');
      }
      const user = await User.create({
        email: input.email,
        name: input.name,
        bodyType: input.bodyType,
        passwordHash: await bcrypt.hash(input.password, BCRYPT_ROUNDS),
      });
      setSessionCookie(res, signSession(user.id, config.JWT_SECRET), secure);
      res.status(201).json({ user: toPublicUser(user) });
    }),
  );

  router.post(
    '/login',
    credentialLimiter,
    handler(async (req, res) => {
      const input = parseBody(loginSchema, req.body);
      const user = await User.findOne({ email: input.email });
      const ok = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);
      if (!user || !ok) throw new HttpError(401, 'Wrong email or password');
      setSessionCookie(res, signSession(user.id, config.JWT_SECRET), secure);
      res.json({ user: toPublicUser(user) });
    }),
  );

  /** One click into the shared demo wardrobe (only when DEMO_MODE is on). */
  router.post(
    '/demo',
    credentialLimiter,
    handler(async (_req, res) => {
      if (!config.DEMO_MODE) throw new HttpError(404, 'Demo mode is off on this server');
      const userId = await ensureFreshDemo();
      const user = await User.findById(userId);
      setSessionCookie(res, signSession(userId, config.JWT_SECRET), secure);
      res.json({ user: toPublicUser(user!) });
    }),
  );

  router.post('/logout', (_req, res) => {
    clearSessionCookie(res, secure);
    res.status(204).end();
  });

  /** Like /me but answers 200 with user=null when signed out, so the app's start-up check isn't a console error. */
  router.get(
    '/session',
    handler(async (req, res) => {
      const token: unknown = req.cookies?.[AUTH_COOKIE];
      let userId: string | undefined;
      if (typeof token === 'string') {
        try {
          const p = jwt.verify(token, config.JWT_SECRET);
          if (typeof p !== 'string' && typeof p.sub === 'string') userId = p.sub;
        } catch {
          clearSessionCookie(res, secure);
        }
      }
      const user = userId ? await User.findById(userId) : null;
      res.json({ user: user ? toPublicUser(user) : null });
    }),
  );

  router.get(
    '/me',
    auth,
    handler(async (req, res) => {
      const user = await User.findById(req.userId);
      if (!user) throw new HttpError(401, 'Account no longer exists');
      res.json({ user: toPublicUser(user) });
    }),
  );

  router.patch(
    '/me',
    auth,
    handler(async (req, res) => {
      const update = parseBody(profileUpdateSchema, req.body);
      const current = await User.findById(req.userId).select('isDemo');
      if (current?.isDemo && (update.name !== undefined || update.city !== undefined || update.currency !== undefined)) {
        throw new HttpError(403, 'The demo profile is shared; only the avatar and preferences can be changed.');
      }
      const user = await User.findByIdAndUpdate(req.userId, update, { returnDocument: 'after', runValidators: true });
      if (!user) throw new HttpError(401, 'Account no longer exists');
      res.json({ user: toPublicUser(user) });
    }),
  );

  return router;
}
