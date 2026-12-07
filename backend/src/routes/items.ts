import { Router, type RequestHandler } from 'express';
import { isValidObjectId } from 'mongoose';
import { itemCreateSchema, itemUpdateSchema } from '@stylesage/shared';
import type { Config } from '../config.js';
import { HttpError, handler, parseBody } from '../lib/http.js';
import { Item, toWardrobeItem } from '../models/Item.js';
import { User } from '../models/User.js';
import type { ImageStorage } from '../storage/index.js';
import { wearStats } from '../services/wearStats.js';
import { DEMO_SAVE_MESSAGE, forbidDemo } from '../lib/demo.js';

export function itemsRouter(config: Config, auth: RequestHandler, storage: ImageStorage): Router {
  const router = Router();
  router.use(auth);

  router.get(
    '/',
    handler(async (req, res) => {
      const [items, stats] = await Promise.all([
        Item.find({ userId: req.userId }).sort({ createdAt: -1 }),
        wearStats(req.userId!),
      ]);
      res.json({ items: items.map((d) => toWardrobeItem(d, stats.get(d.id as string))) });
    }),
  );

  router.post(
    '/',
    handler(async (req, res) => {
      const userId = req.userId!;
      await forbidDemo(userId, DEMO_SAVE_MESSAGE);
      const input = parseBody(itemCreateSchema, req.body);
      if ((await Item.countDocuments({ userId })) >= config.MAX_ITEMS_PER_USER) {
        throw new HttpError(409, `Wardrobe limit reached (${config.MAX_ITEMS_PER_USER} items)`);
      }
      if (!(await storage.ownsImage(userId, input.imageUrl, input.imageKey))) {
        throw new HttpError(400, 'imageUrl must be an image you uploaded');
      }
      const item = await Item.create({ ...input, userId });
      res.status(201).json({ item: toWardrobeItem(item) });
    }),
  );

  router.patch(
    '/:id',
    handler(async (req, res) => {
      const id = req.params.id;
      if (typeof id !== 'string' || !isValidObjectId(id)) throw new HttpError(404, 'Item not found');
      await forbidDemo(req.userId!, 'Demo items are read-only. Create a free account to edit your own wardrobe.');
      const update = parseBody(itemUpdateSchema, req.body);
      const { price, ...rest } = update;
      const ops = price === null ? { $set: rest, $unset: { price: 1 } } : { $set: { ...rest, ...(price !== undefined ? { price } : {}) } };
      const item = await Item.findOneAndUpdate({ _id: id, userId: req.userId }, ops, { returnDocument: 'after', runValidators: true });
      if (!item) throw new HttpError(404, 'Item not found');
      const stats = await wearStats(req.userId!);
      res.json({ item: toWardrobeItem(item, stats.get(item.id as string)) });
    }),
  );

  router.delete(
    '/:id',
    handler(async (req, res) => {
      const id = req.params.id;
      if (typeof id !== 'string' || !isValidObjectId(id)) throw new HttpError(404, 'Item not found');
      const item = await Item.findOne({ _id: id, userId: req.userId });
      if (!item) throw new HttpError(404, 'Item not found');
      const user = await User.findById(req.userId).select('isDemo');
      if (user?.isDemo && !item.demoAdded) throw new HttpError(403, 'Demo items are read-only. Sign up to build your own wardrobe.');
      await item.deleteOne();
      if (!item.imageUrl.startsWith('/demo/')) await storage.remove(item.imageKey ?? undefined, item.imageUrl);
      res.status(204).end();
    }),
  );

  return router;
}
