import type { Category, WardrobeItem } from '@stylesage/shared';

/** How a garment covers the body, derived from its category and sub-type. */
export interface GarmentShape {
  slot: 'top' | 'bottom' | 'dress' | 'outerwear' | 'shoes';
  sleeves?: 'none' | 'short' | 'elbow' | 'long';
  /** Fraction of the leg covered from the top (0 = none, 1 = to the ankle). */
  legs?: number;
  /** Flared skirt/hem below the torso: length as a fraction of the leg, and flare. */
  skirt?: { length: number; flare: number };
  /** Top hem goes this far below the crotch line (tunics, kurtas, long coats), as a fraction of leg. */
  hemBelow?: number;
  heel?: boolean;
  boot?: boolean;
}

const has = (s: string, ...words: string[]) => words.some((w) => s.includes(w));

export function garmentShape(item: Pick<WardrobeItem, 'category' | 'subType'>): GarmentShape | null {
  const s = item.subType.toLowerCase();
  const c: Category = item.category;
  switch (c) {
    case 'top':
      if (has(s, 'kurta', 'kurti', 'tunic')) return { slot: 'top', sleeves: 'long', hemBelow: 0.45, skirt: { length: 0.45, flare: 0.05 } };
      if (has(s, 'tank', 'sleeveless', 'camisole', 'vest')) return { slot: 'top', sleeves: 'none' };
      if (has(s, 'crop')) return { slot: 'top', sleeves: 'short' };
      if (has(s, 't-shirt', 'tee', 'polo')) return { slot: 'top', sleeves: 'short' };
      return { slot: 'top', sleeves: 'long' }; // shirt, blouse, sweater, hoodie…
    case 'bottom':
      if (has(s, 'skirt')) return { slot: 'bottom', skirt: { length: has(s, 'mini') ? 0.3 : has(s, 'maxi', 'long') ? 0.95 : 0.55, flare: 0.08 } };
      if (has(s, 'short')) return { slot: 'bottom', legs: 0.4 };
      if (has(s, 'capri', 'culotte')) return { slot: 'bottom', legs: 0.75 };
      if (has(s, 'palazzo', 'dhoti')) return { slot: 'bottom', skirt: { length: 0.97, flare: 0.05 } };
      return { slot: 'bottom', legs: 1 };
    case 'dress':
      if (has(s, 'saree', 'sari', 'lehenga', 'gown', 'maxi', 'anarkali')) return { slot: 'dress', sleeves: has(s, 'anarkali') ? 'long' : 'short', skirt: { length: 0.97, flare: 0.1 } };
      if (has(s, 'jumpsuit')) return { slot: 'dress', sleeves: 'short', legs: 1 };
      return { slot: 'dress', sleeves: 'short', skirt: { length: 0.5, flare: 0.09 } };
    case 'outerwear':
      if (has(s, 'coat', 'trench', 'overcoat')) return { slot: 'outerwear', sleeves: 'long', hemBelow: 0.6, skirt: { length: 0.6, flare: 0.04 } };
      if (has(s, 'shrug', 'bolero')) return { slot: 'outerwear', sleeves: 'elbow' };
      if (has(s, 'gilet', 'vest', 'nehru')) return { slot: 'outerwear', sleeves: 'none', hemBelow: has(s, 'nehru') ? 0.08 : 0 };
      return { slot: 'outerwear', sleeves: 'long', hemBelow: 0.05 };
    case 'shoes':
      return { slot: 'shoes', heel: has(s, 'heel', 'stiletto', 'pump'), boot: has(s, 'boot') };
    default:
      return null; // accessories aren't modelled in 3D
  }
}

export type OutfitSlots = Partial<Record<GarmentShape['slot'], WardrobeItem>>;

/** Put items into slots; a dress replaces top + bottom. */
export function slotsFor(items: WardrobeItem[]): OutfitSlots {
  const slots: OutfitSlots = {};
  for (const item of items) {
    const shape = garmentShape(item);
    if (!shape) continue;
    if (shape.slot === 'dress') {
      delete slots.top;
      delete slots.bottom;
    }
    if ((shape.slot === 'top' || shape.slot === 'bottom') && slots.dress) continue;
    slots[shape.slot] = item;
  }
  return slots;
}
