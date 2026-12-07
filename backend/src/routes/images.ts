import { Router, raw, type RequestHandler } from 'express';
import { isValidObjectId } from 'mongoose';
import { HttpError, handler } from '../lib/http.js';
import { Image } from '../models/Image.js';
import type { ImageStorage } from '../storage/index.js';
import { DEMO_SAVE_MESSAGE, forbidDemo } from '../lib/demo.js';

const MAX_BYTES = 600 * 1024;

/** Check the real file signature, not just the Content-Type header the client claims. */
export function sniffImageType(buf: Buffer): 'image/png' | 'image/webp' | 'image/jpeg' | null {
  if (buf.length > 12 && buf.readUInt32BE(0) === 0x89504e47) return 'image/png';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  return null;
}

export function imagesRouter(auth: RequestHandler, storage: ImageStorage): Router {
  const router = Router();

  router.get(
    '/upload-target',
    auth,
    handler(async (req, res) => {
      await forbidDemo(req.userId!, DEMO_SAVE_MESSAGE);
      res.json(storage.uploadTarget(req.userId!));
    }),
  );

  // Only used by the mongo storage driver; with Cloudinary the browser uploads to Cloudinary directly.
  router.post(
    '/',
    auth,
    raw({ type: ['image/png', 'image/webp', 'image/jpeg'], limit: MAX_BYTES }),
    handler(async (req, res) => {
      if (storage.driver !== 'mongo') throw new HttpError(400, 'Upload directly to the image CDN');
      await forbidDemo(req.userId!, DEMO_SAVE_MESSAGE);
      const body = req.body as unknown;
      if (!Buffer.isBuffer(body) || body.length === 0) throw new HttpError(400, 'Send the image bytes as the request body');
      const type = sniffImageType(body);
      if (!type) throw new HttpError(415, 'Only PNG, WebP or JPEG images are accepted');
      const img = await Image.create({ userId: req.userId, contentType: type, size: body.length, data: body });
      res.status(201).json({ url: `/api/images/${img.id}`, key: img.id });
    }),
  );

  router.get(
    '/:id',
    auth,
    handler(async (req, res) => {
      const id = req.params.id;
      if (typeof id !== 'string' || !isValidObjectId(id)) throw new HttpError(404, 'Image not found');
      const img = await Image.findOne({ _id: id, userId: req.userId });
      if (!img) throw new HttpError(404, 'Image not found');
      res.set('Cache-Control', 'private, max-age=31536000, immutable');
      res.type(img.contentType).send(img.data);
    }),
  );

  return router;
}
