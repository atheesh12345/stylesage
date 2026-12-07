import type { Config } from '../config.js';
import { Image } from '../models/Image.js';
import { destroyImage, isOwnCloudinaryImage, signUpload, type CloudinaryConfig } from './cloudinary.js';

export type UploadTarget = ReturnType<typeof signUpload> | { driver: 'mongo'; uploadUrl: string };

/**
 * Two interchangeable stores for the (small, already cut-out) garment images:
 * - cloudinary: browser uploads directly with a signed request (production choice, CDN delivery)
 * - mongo:      browser POSTs the ~50 KB WebP to /api/images and it is kept in MongoDB
 *               (zero-config fallback; fine for a demo, not for thousands of users)
 * Neither writes to local disk, which Render wipes on restart.
 */
export interface ImageStorage {
  readonly driver: 'cloudinary' | 'mongo';
  uploadTarget(userId: string): UploadTarget;
  ownsImage(userId: string, url: string, key?: string): Promise<boolean>;
  remove(key: string | undefined, url: string): Promise<void>;
}

const MONGO_URL = /^\/api\/images\/([a-f0-9]{24})$/;

export function createStorage(config: Config): ImageStorage {
  if (config.CLOUDINARY_CLOUD_NAME && config.CLOUDINARY_API_KEY && config.CLOUDINARY_API_SECRET) {
    const cfg: CloudinaryConfig = {
      cloudName: config.CLOUDINARY_CLOUD_NAME,
      apiKey: config.CLOUDINARY_API_KEY,
      apiSecret: config.CLOUDINARY_API_SECRET,
      folder: config.CLOUDINARY_FOLDER,
    };
    return {
      driver: 'cloudinary',
      uploadTarget: (userId) => signUpload(cfg, userId),
      ownsImage: async (userId, url, key) => isOwnCloudinaryImage(cfg, userId, url, key),
      remove: async (key) => {
        if (key) await destroyImage(cfg, key);
      },
    };
  }
  return {
    driver: 'mongo',
    uploadTarget: () => ({ driver: 'mongo', uploadUrl: '/api/images' }),
    ownsImage: async (userId, url) => {
      const id = url.match(MONGO_URL)?.[1];
      return !!id && !!(await Image.exists({ _id: id, userId }));
    },
    remove: async (_key, url) => {
      const id = url.match(MONGO_URL)?.[1];
      if (id) await Image.deleteOne({ _id: id });
    },
  };
}
