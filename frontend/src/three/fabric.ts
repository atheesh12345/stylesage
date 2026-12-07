import * as THREE from 'three';
import type { WardrobeItem } from '@stylesage/shared';

/**
 * Builds a tileable fabric texture for a garment.
 * 1. Preferred: crop a swatch from the middle of the user's cut-out photo, so real stripes, checks and
 *    prints carry over to the 3D garment.
 * 2. Fallback (image not loaded yet / unreadable): draw the pattern procedurally from the tags.
 */

const SIZE = 256;

function blank(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = SIZE;
  c.height = SIZE;
  return [c, c.getContext('2d', { willReadFrequently: true })!];
}

export function proceduralFabric(item: Pick<WardrobeItem, 'colors' | 'pattern'>): HTMLCanvasElement {
  const [c, g] = blank();
  const base = item.colors[0]?.hex ?? '#888888';
  const accent = item.colors[1]?.hex ?? (base === '#ffffff' ? '#cccccc' : '#ffffff');
  g.fillStyle = base;
  g.fillRect(0, 0, SIZE, SIZE);
  g.fillStyle = accent;
  switch (item.pattern) {
    case 'striped':
      for (let y = 0; y < SIZE; y += 32) g.fillRect(0, y, SIZE, 10);
      break;
    case 'checked':
      g.globalAlpha = 0.55;
      for (let i = 0; i < SIZE; i += 64) {
        g.fillRect(i, 0, 22, SIZE);
        g.fillRect(0, i, SIZE, 22);
      }
      break;
    case 'floral':
    case 'printed':
      for (let i = 0; i < 18; i++) {
        const x = (i * 97) % SIZE, y = (i * 53) % SIZE;
        g.beginPath();
        g.arc(x, y, 10 + (i % 3) * 4, 0, Math.PI * 2);
        g.fill();
      }
      break;
    case 'graphic':
      g.fillRect(SIZE * 0.3, SIZE * 0.3, SIZE * 0.4, SIZE * 0.3);
      break;
    case 'embroidered':
      g.globalAlpha = 0.7;
      for (let y = 16; y < SIZE; y += 40) for (let x = 16; x < SIZE; x += 40) g.fillRect(x, y, 6, 6);
      break;
    default:
      // subtle weave so solids don't look like plastic
      g.globalAlpha = 0.06;
      g.fillStyle = '#000000';
      for (let y = 0; y < SIZE; y += 4) g.fillRect(0, y, SIZE, 1);
  }
  return c;
}

/** Crop the largest fully-opaque centred square from the cut-out and resample it to SIZE. */
export function swatchFromImage(img: HTMLImageElement): HTMLCanvasElement | null {
  const w = img.naturalWidth, h = img.naturalHeight;
  if (!w || !h) return null;
  const [probe, pg] = [document.createElement('canvas'), null as CanvasRenderingContext2D | null];
  probe.width = w;
  probe.height = h;
  const ctx = pg ?? probe.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, w, h).data;
  } catch {
    return null; // cross-origin image without CORS headers
  }
  const opaque = (x: number, y: number) => data[(Math.round(y) * w + Math.round(x)) * 4 + 3]! > 220;
  // Start from the garment's visual centre (slightly above middle for tops) and grow a square.
  const cx = w / 2, cy = h * 0.55;
  let half = Math.min(w, h) * 0.04;
  const ok = (r: number) => {
    for (let i = -r; i <= r; i += Math.max(1, r / 6)) {
      if (!opaque(cx + i, cy - r) || !opaque(cx + i, cy + r) || !opaque(cx - r, cy + i) || !opaque(cx + r, cy + i)) return false;
    }
    return true;
  };
  if (!ok(half)) return null;
  while (half < Math.min(w, h) * 0.3 && ok(half * 1.15)) half *= 1.15;
  const [c, g] = blank();
  g.imageSmoothingQuality = 'high';
  g.drawImage(probe, cx - half, cy - half, half * 2, half * 2, 0, 0, SIZE, SIZE);
  return c;
}

const cache = new Map<string, Promise<HTMLCanvasElement>>();

export function loadFabric(item: WardrobeItem): Promise<HTMLCanvasElement> {
  const key = `${item.id}:${item.imageUrl}:${item.pattern}:${item.colors.map((c) => c.hex).join()}`;
  let p = cache.get(key);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(swatchFromImage(img) ?? proceduralFabric(item));
      img.onerror = () => resolve(proceduralFabric(item));
      img.src = item.imageUrl;
    });
    cache.set(key, p);
  }
  return p;
}

export function toTexture(canvas: HTMLCanvasElement, repeat: [number, number]): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; // mirrored tiling hides seams of photo swatches
  t.repeat.set(repeat[0], repeat[1]);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
