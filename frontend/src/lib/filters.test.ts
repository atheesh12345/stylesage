import { describe, expect, it } from 'vitest';
import type { WardrobeItem } from '@stylesage/shared';
import { DEFAULT_FILTERS, filterItems, presentColorFamilies } from './filters';

const item = (o: Partial<WardrobeItem>): WardrobeItem => ({
  id: o.name ?? 'x', name: 'Item', category: 'top', subType: 't-shirt', colors: [{ hex: '#ffffff', share: 1 }], pattern: 'solid',
  fabric: 'cotton', formality: 'casual', warmth: 2, description: '', imageUrl: '/x.png', favorite: false, tagSource: 'ai',
  createdAt: '2026-01-01T00:00:00Z', wearCount: 0, ...o,
});

const items = [
  item({ name: 'Navy chinos', category: 'bottom', subType: 'chinos', colors: [{ hex: '#1f2a44', share: 1 }], formality: 'smart_casual', wearCount: 5, createdAt: '2026-02-01T00:00:00Z' }),
  item({ name: 'White tee', wearCount: 1, favorite: true }),
  item({ name: 'Green kurta', subType: 'kurta', colors: [{ hex: '#2e7d32', share: 0.9 }, { hex: '#ffffff', share: 0.1 }], formality: 'ethnic', wearCount: 0, createdAt: '2026-03-01T00:00:00Z' }),
];

describe('filterItems', () => {
  it('filters by category, formality, favourite and search text', () => {
    expect(filterItems(items, { ...DEFAULT_FILTERS, category: 'bottom' }).map((i) => i.name)).toEqual(['Navy chinos']);
    expect(filterItems(items, { ...DEFAULT_FILTERS, formality: 'ethnic' }).map((i) => i.name)).toEqual(['Green kurta']);
    expect(filterItems(items, { ...DEFAULT_FILTERS, favorites: true }).map((i) => i.name)).toEqual(['White tee']);
    expect(filterItems(items, { ...DEFAULT_FILTERS, q: 'KURTA' }).map((i) => i.name)).toEqual(['Green kurta']);
  });

  it('matches colour families only on meaningful colour shares', () => {
    expect(filterItems(items, { ...DEFAULT_FILTERS, color: 'white' }).map((i) => i.name)).toEqual(['White tee']);
    expect(filterItems(items, { ...DEFAULT_FILTERS, color: 'navy' }).map((i) => i.name)).toEqual(['Navy chinos']);
  });

  it('sorts', () => {
    expect(filterItems(items, DEFAULT_FILTERS).map((i) => i.name)).toEqual(['Green kurta', 'Navy chinos', 'White tee']);
    expect(filterItems(items, { ...DEFAULT_FILTERS, sort: 'most-worn' })[0]!.name).toBe('Navy chinos');
    expect(filterItems(items, { ...DEFAULT_FILTERS, sort: 'least-worn' })[0]!.name).toBe('Green kurta');
  });

  it('lists colour families present', () => {
    expect(presentColorFamilies(items)).toEqual(expect.arrayContaining(['navy', 'white', 'green']));
  });
});
