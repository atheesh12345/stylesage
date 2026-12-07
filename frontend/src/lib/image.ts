import { rgbToHex, type ItemColor } from '@stylesage/shared';

/**
 * Everything image-related happens in the browser so the 512 MB server never decodes a photo.
 * Re-drawing through a canvas also drops ALL metadata (EXIF GPS, camera serials, …).
 */

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas is not available in this browser');
  return [c, ctx];
}

function toBlob(c: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode image'))), type, quality),
  );
}

const fit = (w: number, h: number, max: number) => {
  const s = Math.min(1, max / Math.max(w, h));
  return [Math.round(w * s), Math.round(h * s)] as const;
};

/** Decode (honouring EXIF rotation), downscale, and re-encode: the output has no metadata. */
export async function normalizePhoto(file: Blob, maxSide = 1600): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const [w, h] = fit(bmp.width, bmp.height, maxSide);
  const [c, ctx] = canvas(w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return toBlob(c, 'image/jpeg', 0.92);
}

export type BgProgress = (label: string, fraction: number) => void;

/**
 * Background removal with @imgly/background-removal (ONNX model running on WebAssembly/WebGPU).
 * The model (~40 MB quantised) downloads from IMG.LY's CDN on first use and is then cached.
 * Loaded lazily so it never weighs on the initial page load.
 */
export async function removeBackground(photo: Blob, onProgress?: BgProgress): Promise<Blob> {
  const { removeBackground } = await import('@imgly/background-removal');
  return removeBackground(photo, {
    model: 'isnet_quint8',
    output: { format: 'image/png' },
    progress: (key, current, total) => {
      if (!onProgress) return;
      if (key.startsWith('fetch:')) onProgress('Downloading the cut-out model (first time only)', total ? current / total : 0);
      else onProgress('Cutting out the garment', total ? current / total : 0.5);
    },
  });
}

async function readPixels(blob: Blob, maxSide: number) {
  const bmp = await createImageBitmap(blob);
  const [w, h] = fit(bmp.width, bmp.height, maxSide);
  const [c, ctx] = canvas(w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return { c, ctx, data: ctx.getImageData(0, 0, w, h) };
}

/**
 * Clean the model's alpha mask in place: drop faint "ghost" pixels, then keep only the main region(s).
 * Connectivity is computed on a coarse grid (cells ≈1.5% of the image) so a garment that the model split
 * into bands (e.g. light stripes it mistook for background) still counts as ONE piece. Pieces smaller
 * than 15% of the biggest one (fluff, a hanger hook, floor bits) are removed; a second large piece
 * (the other shoe of a pair) survives.
 */
export function cleanMask(px: Uint8ClampedArray, w: number, h: number, opts: { faint?: number; keepRatio?: number; cell?: number } = {}): void {
  const faint = opts.faint ?? 64;
  const keepRatio = opts.keepRatio ?? 0.15;
  const cell = opts.cell ?? Math.max(1, Math.round(Math.max(w, h) * 0.015));
  const gw = Math.ceil(w / cell), gh = Math.ceil(h / cell);
  const mass = new Float64Array(gw * gh); // opaque pixel count per cell
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = (y * w + x) * 4 + 3;
      if (px[a]! < faint) px[a] = 0;
      else mass[Math.floor(y / cell) * gw + Math.floor(x / cell)]!++;
    }
  }
  const label = new Int32Array(gw * gh).fill(-1);
  const sizes: number[] = [];
  const stack: number[] = [];
  for (let start = 0; start < gw * gh; start++) {
    if (label[start] !== -1 || mass[start] === 0) continue;
    const id = sizes.length;
    let size = 0;
    label[start] = id;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop()!;
      size += mass[i]!;
      const cx = i % gw, cy = (i - cx) / gw;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
          const j = ny * gw + nx;
          if (label[j] === -1 && mass[j]! > 0) {
            label[j] = id;
            stack.push(j);
          }
        }
      }
    }
    sizes.push(size);
  }
  const biggest = Math.max(0, ...sizes);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const l = label[Math.floor(y / cell) * gw + Math.floor(x / cell)]!;
      if (l >= 0 && sizes[l]! < biggest * keepRatio) px[(y * w + x) * 4 + 3] = 0;
    }
  }
}

/** Crop to the visible garment (alpha bounding box) with a small margin, and encode as WebP. */
export async function trimAndEncode(cutout: Blob, maxSide = 768): Promise<{ blob: Blob; width: number; height: number }> {
  const { c, ctx, data } = await readPixels(cutout, 1200);
  const { width: w, height: h, data: px } = data;
  cleanMask(px, w, h);
  ctx.putImageData(data, 0, 0);
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (px[(y * w + x) * 4 + 3]! > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) throw new Error('No garment found in the cut-out. Try a photo with more contrast, or turn background removal off.');
  const pad = Math.round(Math.max(maxX - minX, maxY - minY) * 0.04);
  minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
  maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);
  const cw = maxX - minX + 1, ch = maxY - minY + 1;
  const [ow, oh] = fit(cw, ch, maxSide);
  const [out, octx] = canvas(ow, oh);
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(c, minX, minY, cw, ch, 0, 0, ow, oh);
  let blob = await toBlob(out, 'image/webp', 0.85);
  if (blob.type !== 'image/webp') blob = await toBlob(out, 'image/png'); // older Safari can't encode WebP
  return { blob, width: ow, height: oh };
}

/** For "no background removal": just downscale the photo; colours will include some background. */
export async function encodeWithoutCutout(photo: Blob, maxSide = 768): Promise<{ blob: Blob; width: number; height: number }> {
  const { c } = await readPixels(photo, maxSide);
  let blob = await toBlob(c, 'image/webp', 0.85);
  if (blob.type !== 'image/webp') blob = await toBlob(c, 'image/png');
  return { blob, width: c.width, height: c.height };
}

/**
 * Dominant colours via k-means over the visible (non-transparent) pixels. Cheap: ~4k samples,
 * k=5, 10 iterations. Clusters closer than a small distance are merged; tiny ones are dropped.
 */
export async function dominantColors(image: Blob, k = 5): Promise<ItemColor[]> {
  const { data } = await readPixels(image, 160);
  const px = data.data;
  const samples: [number, number, number][] = [];
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3]! > 128) samples.push([px[i]!, px[i + 1]!, px[i + 2]!]);
  }
  if (samples.length === 0) return [];
  const step = Math.max(1, Math.floor(samples.length / 4000));
  const pts = samples.filter((_, i) => i % step === 0);
  return kmeansPalette(pts, k);
}

export function kmeansPalette(pts: [number, number, number][], k = 5): ItemColor[] {
  const dist = (a: number[], b: number[]) => (a[0]! - b[0]!) ** 2 + (a[1]! - b[1]!) ** 2 + (a[2]! - b[2]!) ** 2;
  // k-means++-style deterministic init: start at the first point, then take the farthest point each time.
  const centers: number[][] = [pts[0]!.slice()];
  while (centers.length < Math.min(k, pts.length)) {
    let best = pts[0]!, bestD = -1;
    for (const p of pts) {
      const d = Math.min(...centers.map((c) => dist(p, c)));
      if (d > bestD) { bestD = d; best = p; }
    }
    if (bestD === 0) break;
    centers.push(best.slice());
  }
  const assign = new Array<number>(pts.length).fill(0);
  for (let iter = 0; iter < 10; iter++) {
    pts.forEach((p, i) => {
      let bi = 0, bd = Infinity;
      centers.forEach((c, ci) => { const d = dist(p, c); if (d < bd) { bd = d; bi = ci; } });
      assign[i] = bi;
    });
    const sums = centers.map(() => [0, 0, 0, 0]);
    pts.forEach((p, i) => { const s = sums[assign[i]!]!; s[0]! += p[0]; s[1]! += p[1]; s[2]! += p[2]; s[3]!++; });
    sums.forEach((s, ci) => { if (s[3]) centers[ci] = [s[0]! / s[3]!, s[1]! / s[3]!, s[2]! / s[3]!]; });
  }
  const counts = centers.map((_, ci) => assign.filter((a) => a === ci).length);
  let clusters = centers.map((c, ci) => ({ c, n: counts[ci]! })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  // merge near-duplicates (distance < 28 in RGB)
  const merged: { c: number[]; n: number }[] = [];
  for (const cl of clusters) {
    const twin = merged.find((m) => dist(m.c, cl.c) < 28 ** 2);
    if (twin) {
      const n = twin.n + cl.n;
      twin.c = twin.c.map((v, i) => (v * twin.n + cl.c[i]! * cl.n) / n);
      twin.n = n;
    } else merged.push({ ...cl, c: cl.c.slice() });
  }
  clusters = merged.sort((a, b) => b.n - a.n);
  const all = clusters.reduce((s, x) => s + x.n, 0);
  const kept = clusters.filter((x) => x.n / all >= 0.06).slice(0, 4); // drop specks (stitching, shadows)
  const total = kept.reduce((s, x) => s + x.n, 0);
  return kept.map((x) => ({ hex: rgbToHex(x.c[0]!, x.c[1]!, x.c[2]!), share: Number((x.n / total).toFixed(2)) }));
}

/** Small JPEG for the vision model: ≤512 px on a light-grey backdrop (so white garments stay visible). */
export async function toTaggingDataUrl(image: Blob): Promise<string> {
  const bmp = await createImageBitmap(image);
  const [w, h] = fit(bmp.width, bmp.height, 512);
  const [c, ctx] = canvas(w, h);
  ctx.fillStyle = '#d9d9d9';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return c.toDataURL('image/jpeg', 0.85);
}
