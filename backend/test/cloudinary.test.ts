import { describe, expect, it } from 'vitest';
import { isOwnCloudinaryImage, signParams, signUpload } from '../src/storage/cloudinary.js';

const cfg = { cloudName: 'demo', apiKey: '123', apiSecret: 'abcd', folder: 'stylesage' };

describe('cloudinary signing', () => {
  it('matches the example from Cloudinary’s signature docs', () => {
    const sig = signParams({ eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop', public_id: 'sample_image', timestamp: 1315060510 }, 'abcd');
    expect(sig).toBe('bfd09f95f331f558cbd1320e67aa8d488770583e');
  });

  it('signs a per-user folder and never exposes the secret', () => {
    const t = signUpload(cfg, 'u1', 1_700_000_000_000);
    expect(t.fields).toMatchObject({ folder: 'stylesage/u1', timestamp: '1700000000', api_key: '123' });
    expect(JSON.stringify(t)).not.toContain('abcd');
  });

  it('accepts only images inside the user’s own folder', () => {
    const url = 'https://res.cloudinary.com/demo/image/upload/v1/stylesage/u1/abc.webp';
    expect(isOwnCloudinaryImage(cfg, 'u1', url, 'stylesage/u1/abc')).toBe(true);
    expect(isOwnCloudinaryImage(cfg, 'u2', url, 'stylesage/u1/abc')).toBe(false);
    expect(isOwnCloudinaryImage(cfg, 'u1', 'https://evil.test/stylesage/u1/x.png')).toBe(false);
  });
});
