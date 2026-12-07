import { describe, expect, it } from 'vitest';
import type { WardrobeItem } from '@stylesage/shared';
import { garmentShape, slotsFor } from './garmentShapes';
import { bodyFor, torsoRadiusAt, ankleY } from './body';

const it_ = (category: WardrobeItem['category'], subType: string, id = subType) =>
  ({ id, category, subType, name: subType, colors: [{ hex: '#000000', share: 1 }], pattern: 'solid' }) as WardrobeItem;

describe('garmentShape', () => {
  it('maps sub-types to sleeves, legs and skirts', () => {
    expect(garmentShape(it_('top', 't-shirt'))).toMatchObject({ slot: 'top', sleeves: 'short' });
    expect(garmentShape(it_('top', 'Oxford shirt'))).toMatchObject({ sleeves: 'long' });
    expect(garmentShape(it_('top', 'kurta'))).toMatchObject({ hemBelow: 0.45 });
    expect(garmentShape(it_('bottom', 'shorts'))).toMatchObject({ legs: 0.4 });
    expect(garmentShape(it_('bottom', 'midi skirt'))?.skirt).toBeDefined();
    expect(garmentShape(it_('dress', 'saree'))?.skirt?.length).toBeGreaterThan(0.9);
    expect(garmentShape(it_('shoes', 'block heels'))).toMatchObject({ heel: true });
    expect(garmentShape(it_('accessory', 'watch'))).toBeNull();
  });
});

describe('slotsFor', () => {
  it('lets a dress replace top and bottom, and keeps outerwear and shoes', () => {
    const s = slotsFor([it_('top', 'shirt'), it_('bottom', 'jeans'), it_('dress', 'maxi dress'), it_('outerwear', 'blazer'), it_('shoes', 'sneakers')]);
    expect(Object.keys(s).sort()).toEqual(['dress', 'outerwear', 'shoes']);
  });
});

describe('body presets', () => {
  it('scales height and build and keeps the figure on the ground', () => {
    const tallBroad = bodyFor({ bodyType: 'male', heightPreset: 'tall', buildPreset: 'broad' });
    expect(tallBroad.scale).toEqual([1.12, 1.06, 1.12]);
    for (const bodyType of ['male', 'female'] as const) {
      const { spec } = bodyFor({ bodyType, heightPreset: 'average', buildPreset: 'regular' });
      expect(ankleY(spec)).toBeGreaterThan(0.04);
      expect(ankleY(spec)).toBeLessThan(0.12);
      expect(torsoRadiusAt(spec, 0.95)).toBeGreaterThan(0.12);
    }
  });
});

import { crotchY, legEnvelopeAt, lowerShell, waistY } from './body';

describe('lowerShell', () => {
  it('starts flush with the torso at the waist and always contains the legs', () => {
    for (const bodyType of ['male', 'female'] as const) {
      const { spec } = bodyFor({ bodyType, heightPreset: 'average', buildPreset: 'regular' });
      const top = waistY(spec);
      const shell = lowerShell(spec, top, crotchY(spec) - 0.3, 0.01, 0.1);
      expect(shell.at(-1)![0]).toBeCloseTo(top);
      expect(shell.at(-1)![1]).toBeCloseTo(torsoRadiusAt(spec, top) + 0.01, 2);
      for (const [y, r] of shell) if (y < crotchY(spec) + 0.06) expect(r).toBeGreaterThanOrEqual(legEnvelopeAt(spec, y));
    }
  });
});
