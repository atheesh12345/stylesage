/** Small colour toolkit shared by the browser (palette extraction, UI) and the recommendation engine. */

export interface Hsl {
  h: number; // 0..360
  s: number; // 0..1
  l: number; // 0..1
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
}

const hslCache = new Map<string, Hsl>();

/** Memoised: the recommender converts the same few dozen wardrobe colours thousands of times. */
export function hexToHsl(hex: string): Hsl {
  let v = hslCache.get(hex);
  if (!v) {
    v = computeHsl(hex);
    if (hslCache.size > 5000) hslCache.clear();
    hslCache.set(hex, v);
  }
  return v;
}

function computeHsl(hex: string): Hsl {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h * 60, s, l };
}

/** Smallest angle between two hues, 0..180. */
export function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/**
 * Neutrals (black, white, grey, beige, navy, denim-ish desaturated blues, browns) go with almost anything.
 * Low saturation, or very dark/light, counts as neutral; navy and khaki/beige get special cases.
 */
export function isNeutral(hex: string): boolean {
  const { h, s, l } = hexToHsl(hex);
  if (s < 0.18 || l < 0.12 || l > 0.92) return true;
  if (h >= 200 && h <= 235 && l < 0.32) return true; // navy
  if (h >= 25 && h <= 50 && s < 0.45 && l > 0.55) return true; // beige / khaki / camel
  if (h >= 15 && h <= 40 && l < 0.35 && s < 0.6) return true; // brown
  return false;
}

const FAMILIES: { name: string; from: number; to: number }[] = [
  { name: 'red', from: 345, to: 15 },
  { name: 'orange', from: 15, to: 40 },
  { name: 'yellow', from: 40, to: 70 },
  { name: 'green', from: 70, to: 165 },
  { name: 'teal', from: 165, to: 195 },
  { name: 'blue', from: 195, to: 255 },
  { name: 'purple', from: 255, to: 290 },
  { name: 'pink', from: 290, to: 345 },
];

export const COLOR_FAMILIES = ['black', 'white', 'grey', 'beige', 'brown', 'navy', ...FAMILIES.map((f) => f.name)] as const;
export type ColorFamily = (typeof COLOR_FAMILIES)[number];

/** Human colour family for filters and fallback names ("navy", "beige", "green"). */
export function colorFamily(hex: string): ColorFamily {
  const { h, s, l } = hexToHsl(hex);
  if (l < 0.13) return 'black';
  if (l > 0.9 && s < 0.5) return 'white';
  if (s < 0.12) return l < 0.6 ? 'grey' : l > 0.8 ? 'white' : 'grey';
  if (h >= 200 && h <= 240 && l < 0.3) return 'navy';
  if (h >= 15 && h <= 50 && l < 0.38) return 'brown';
  if (h >= 25 && h <= 55 && s < 0.5 && l > 0.6) return 'beige';
  for (const f of FAMILIES) {
    if (f.from > f.to ? h >= f.from || h < f.to : h >= f.from && h < f.to) return f.name as ColorFamily;
  }
  return 'grey';
}
