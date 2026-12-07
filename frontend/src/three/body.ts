import type { Profile } from '@stylesage/shared';

/**
 * Parametric body description for the procedural mannequin. Every measurement is in metres for a
 * 1.75 m figure; height and build presets scale it. Profiles are [y, radius] pairs from bottom to top,
 * revolved into smooth lathe surfaces (cross-sections are then squashed into ellipses).
 */
export interface BodySpec {
  height: number;
  /** Torso profile from crotch (y≈0.84) to neck base. Radius is the half-width (x). */
  torso: [number, number][];
  /** Depth/width ratio of the torso cross-section. */
  torsoDepth: number;
  shoulderY: number;
  shoulderX: number;
  armAngle: number; // radians away from the body (A-pose)
  upperArm: { length: number; r0: number; r1: number };
  forearm: { length: number; r0: number; r1: number };
  hipX: number;
  thigh: { length: number; r0: number; r1: number };
  calf: { length: number; r0: number; r1: number };
  neck: { y: number; r: number; length: number };
  head: { rx: number; ry: number; rz: number };
}

const female: BodySpec = {
  height: 1.66,
  torso: [
    [0.8, 0.12], [0.86, 0.165], [0.93, 0.172], [1.0, 0.152], [1.06, 0.125], [1.12, 0.118],
    [1.19, 0.135], [1.25, 0.142], [1.31, 0.13], [1.37, 0.135], [1.41, 0.11], [1.43, 0.05],
  ],
  torsoDepth: 0.68,
  shoulderY: 1.38,
  shoulderX: 0.165,
  armAngle: 0.2,
  upperArm: { length: 0.28, r0: 0.042, r1: 0.034 },
  forearm: { length: 0.25, r0: 0.032, r1: 0.024 },
  hipX: 0.085,
  thigh: { length: 0.4, r0: 0.078, r1: 0.05 },
  calf: { length: 0.33, r0: 0.048, r1: 0.03 },
  neck: { y: 1.42, r: 0.04, length: 0.09 },
  head: { rx: 0.078, ry: 0.105, rz: 0.092 },
};

const male: BodySpec = {
  height: 1.76,
  torso: [
    [0.84, 0.13], [0.9, 0.16], [0.97, 0.165], [1.05, 0.155], [1.12, 0.15], [1.2, 0.158],
    [1.28, 0.17], [1.35, 0.178], [1.42, 0.17], [1.47, 0.145], [1.5, 0.11], [1.52, 0.055],
  ],
  torsoDepth: 0.62,
  shoulderY: 1.46,
  shoulderX: 0.195,
  armAngle: 0.17,
  upperArm: { length: 0.3, r0: 0.05, r1: 0.04 },
  forearm: { length: 0.27, r0: 0.038, r1: 0.028 },
  hipX: 0.09,
  thigh: { length: 0.43, r0: 0.085, r1: 0.056 },
  calf: { length: 0.35, r0: 0.054, r1: 0.034 },
  neck: { y: 1.51, r: 0.05, length: 0.09 },
  head: { rx: 0.082, ry: 0.11, rz: 0.098 },
};

const HEIGHT_SCALE = { short: 0.94, average: 1, tall: 1.06 } as const;
const BUILD_SCALE = { slim: 0.9, regular: 1, broad: 1.12 } as const;

export function bodyFor(p: Pick<Profile, 'bodyType' | 'heightPreset' | 'buildPreset'>): { spec: BodySpec; scale: [number, number, number] } {
  const spec = p.bodyType === 'male' ? male : female;
  const h = HEIGHT_SCALE[p.heightPreset];
  const b = BUILD_SCALE[p.buildPreset];
  return { spec, scale: [b, h, b] };
}

/** Radius of the torso profile at height y (linear interpolation, clamped). */
export function torsoRadiusAt(spec: BodySpec, y: number): number {
  const t = spec.torso;
  if (y <= t[0]![0]) return t[0]![1];
  for (let i = 1; i < t.length; i++) {
    const [y1, r1] = t[i]!;
    const [y0, r0] = t[i - 1]!;
    if (y <= y1) return r0 + ((y - y0) / (y1 - y0)) * (r1 - r0);
  }
  return t[t.length - 1]![1];
}

/** Profile slice between two heights, pushed outwards by `offset` (a garment layer). */
export function torsoSlice(spec: BodySpec, from: number, to: number, offset: number, steps = 14): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const y = from + ((to - from) * i) / steps;
    out.push([y, torsoRadiusAt(spec, y) + offset]);
  }
  return out;
}

/** Leg-top height (crotch) and ankle height. */
export const crotchY = (s: BodySpec) => s.torso[0]![0] + 0.02;
export const kneeY = (s: BodySpec) => crotchY(s) - s.thigh.length;
export const ankleY = (s: BodySpec) => kneeY(s) - s.calf.length;
export const waistY = (s: BodySpec) => s.torso[0]![0] + (s.torso.at(-1)![0] - s.torso[0]![0]) * 0.42;

/** Half-width of the two legs together (hip joint offset + thigh/calf radius) at height y. */
export function legEnvelopeAt(spec: BodySpec, y: number): number {
  const top = crotchY(spec) + 0.03;
  const knee = kneeY(spec);
  if (y >= top) return spec.hipX + spec.thigh.r0;
  if (y >= knee) return spec.hipX + spec.thigh.r0 + ((top - y) / (top - knee)) * (spec.thigh.r1 - spec.thigh.r0);
  const ankle = ankleY(spec);
  const t = Math.min(1, (knee - y) / (knee - ankle));
  return spec.hipX + spec.calf.r0 + t * (spec.calf.r1 - spec.calf.r0);
}

/**
 * Outline of a garment covering the lower body from `top` down to `hem` (both y): follows the torso
 * while it is wider, then the legs, and flares out below the crotch. Used for skirts, dresses, kurta
 * and coat hems, and the seat of trousers, so every layer joins the one above without a gap.
 */
export function lowerShell(spec: BodySpec, top: number, hem: number, offset: number, flare: number, steps = 18): [number, number][] {
  const crotch = crotchY(spec);
  const torsoBottom = spec.torso[0]![0];
  const out: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const y = hem + ((top - hem) * i) / steps; // bottom → top, as LatheGeometry expects
    const torso = y >= torsoBottom ? torsoRadiusAt(spec, y) : 0;
    const below = Math.max(0, crotch + 0.06 - y) / Math.max(0.01, crotch + 0.06 - hem);
    // The legs dominate below the hips; their influence fades out over 14 cm so the waist stays flush.
    const legWeight = y < crotch + 0.06 ? 1 : Math.max(0, 1 - (y - crotch - 0.06) / 0.14);
    out.push([y, Math.max(torso, legEnvelopeAt(spec, y) * legWeight) + offset + flare * Math.pow(below, 1.3)]);
  }
  return out;
}
