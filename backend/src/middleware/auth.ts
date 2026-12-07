import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { HttpError } from '../lib/http.js';

export const AUTH_COOKIE = 'ss_session';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export function signSession(userId: string, secret: string): string {
  return jwt.sign({ sub: userId }, secret, { expiresIn: '7d' });
}

/**
 * httpOnly + SameSite=Lax: JavaScript can't read the token (XSS), and other sites can't send it with
 * a POST (CSRF). This works in production because Netlify proxies /api to Render, so the browser
 * only ever sees one origin and no third-party cookie is involved.
 */
export function setSessionCookie(res: Response, token: string, secure: boolean): void {
  res.cookie(AUTH_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    maxAge: MAX_AGE_MS,
    path: '/',
  });
}

export function clearSessionCookie(res: Response, secure: boolean): void {
  res.clearCookie(AUTH_COOKIE, { httpOnly: true, sameSite: 'lax', secure, path: '/' });
}

export function requireAuth(secret: string) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const token: unknown = req.cookies?.[AUTH_COOKIE];
    if (typeof token !== 'string') return next(new HttpError(401, 'Not signed in'));
    try {
      const payload = jwt.verify(token, secret);
      if (typeof payload === 'string' || typeof payload.sub !== 'string') throw new Error('bad payload');
      req.userId = payload.sub;
      next();
    } catch {
      next(new HttpError(401, 'Session expired, please sign in again'));
    }
  };
}
