import { createHash } from 'node:crypto';

/**
 * Minimal Cloudinary signed-upload helper, without the SDK (saves memory on a 512 MB instance).
 * The browser uploads straight to Cloudinary with this signature, so image bytes never touch our server.
 * Signature = sha1 of the alphabetically sorted params "k=v&k=v" followed by the API secret.
 */
export function signParams(params: Record<string, string | number>, apiSecret: string): string {
  const toSign = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return createHash('sha1').update(toSign + apiSecret).digest('hex');
}

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
}

export interface SignedUpload {
  driver: 'cloudinary';
  uploadUrl: string;
  fields: Record<string, string>;
}

export function signUpload(cfg: CloudinaryConfig, userId: string, now = Date.now()): SignedUpload {
  const params = {
    allowed_formats: 'png,webp',
    folder: `${cfg.folder}/${userId}`,
    timestamp: Math.floor(now / 1000),
  };
  return {
    driver: 'cloudinary',
    uploadUrl: `https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/upload`,
    fields: {
      ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
      api_key: cfg.apiKey,
      signature: signParams(params, cfg.apiSecret),
    },
  };
}

/** Only accept image URLs that point into this user's folder on our Cloudinary account. */
export function isOwnCloudinaryImage(cfg: CloudinaryConfig, userId: string, url: string, publicId?: string): boolean {
  const prefix = `https://res.cloudinary.com/${cfg.cloudName}/image/upload/`;
  const folder = `${cfg.folder}/${userId}/`;
  return url.startsWith(prefix) && url.includes(`/${folder}`) && (!publicId || publicId.startsWith(folder));
}

export async function destroyImage(cfg: CloudinaryConfig, publicId: string): Promise<void> {
  const params = { public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
  const body = new URLSearchParams({
    ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
    api_key: cfg.apiKey,
    signature: signParams(params, cfg.apiSecret),
  });
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/destroy`, {
    method: 'POST',
    body,
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) console.warn(`Cloudinary destroy failed for ${publicId}: ${res.status}`);
}
