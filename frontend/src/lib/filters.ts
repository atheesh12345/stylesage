import { colorFamily, type Category, type ColorFamily, type Formality, type WardrobeItem } from '@stylesage/shared';

export interface WardrobeFilters {
  q: string;
  category: Category | 'all';
  formality: Formality | 'all';
  color: ColorFamily | 'all';
  favorites: boolean;
  sort: 'newest' | 'most-worn' | 'least-worn' | 'name';
}

export const DEFAULT_FILTERS: WardrobeFilters = { q: '', category: 'all', formality: 'all', color: 'all', favorites: false, sort: 'newest' };

export function filterItems(items: WardrobeItem[], f: WardrobeFilters): WardrobeItem[] {
  const q = f.q.trim().toLowerCase();
  const out = items.filter(
    (i) =>
      (f.category === 'all' || i.category === f.category) &&
      (f.formality === 'all' || i.formality === f.formality) &&
      (!f.favorites || i.favorite) &&
      (f.color === 'all' || i.colors.some((c) => c.share >= 0.15 && colorFamily(c.hex) === f.color)) &&
      (!q || [i.name, i.subType, i.fabric, i.description, i.pattern].some((s) => s.toLowerCase().includes(q))),
  );
  const by: Record<WardrobeFilters['sort'], (a: WardrobeItem, b: WardrobeItem) => number> = {
    newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
    'most-worn': (a, b) => b.wearCount - a.wearCount || a.name.localeCompare(b.name),
    'least-worn': (a, b) => a.wearCount - b.wearCount || a.name.localeCompare(b.name),
    name: (a, b) => a.name.localeCompare(b.name),
  };
  return out.sort(by[f.sort]);
}

/** Colour families that actually occur in the wardrobe, most common first (for the filter row). */
export function presentColorFamilies(items: WardrobeItem[]): ColorFamily[] {
  const counts = new Map<ColorFamily, number>();
  for (const i of items) for (const c of i.colors) if (c.share >= 0.15) counts.set(colorFamily(c.hex), (counts.get(colorFamily(c.hex)) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([f]) => f);
}
