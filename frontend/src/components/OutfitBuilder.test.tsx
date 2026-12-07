import { describe, expect, it } from 'vitest';
import type { WardrobeItem } from '@stylesage/shared';
import { toggleItem } from './OutfitBuilder';

const item = (id: string, category: WardrobeItem['category'], subType: string = category) => ({ id, category, subType }) as WardrobeItem;

describe('toggleItem', () => {
  const shirt = item('shirt', 'top', 'shirt'), tee = item('tee', 'top', 't-shirt'), jeans = item('jeans', 'bottom', 'jeans');
  const dress = item('dress', 'dress', 'dress'), watch = item('watch', 'accessory'), belt = item('belt', 'accessory');

  it('keeps one item per slot and toggles off on second click', () => {
    let s = toggleItem([], shirt);
    s = toggleItem(s, jeans);
    s = toggleItem(s, tee);
    expect(s.map((i) => i.id)).toEqual(['jeans', 'tee']);
    expect(toggleItem(s, tee).map((i) => i.id)).toEqual(['jeans']);
  });

  it('swaps top+bottom for a dress and back', () => {
    const withDress = toggleItem([shirt, jeans], dress);
    expect(withDress.map((i) => i.id)).toEqual(['dress']);
    expect(toggleItem(withDress, shirt).map((i) => i.id)).toEqual(['shirt']);
  });

  it('allows several accessories', () => {
    expect(toggleItem(toggleItem([], watch), belt)).toHaveLength(2);
  });
});
