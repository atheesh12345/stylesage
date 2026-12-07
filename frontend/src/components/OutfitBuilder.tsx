import { Check } from 'lucide-react';
import type { WardrobeItem } from '@stylesage/shared';
import { garmentShape } from '../three/garmentShapes';

const SLOTS = [
  { key: 'top', label: 'Top', match: (i: WardrobeItem) => i.category === 'top' },
  { key: 'bottom', label: 'Bottom', match: (i: WardrobeItem) => i.category === 'bottom' },
  { key: 'dress', label: 'Dress / one-piece', match: (i: WardrobeItem) => i.category === 'dress' },
  { key: 'outerwear', label: 'Layer', match: (i: WardrobeItem) => i.category === 'outerwear' },
  { key: 'shoes', label: 'Shoes', match: (i: WardrobeItem) => i.category === 'shoes' },
  { key: 'accessory', label: 'Accessories', match: (i: WardrobeItem) => i.category === 'accessory' },
] as const;

/**
 * Pick one item per slot. Choosing a dress clears top/bottom and vice versa; accessories are multi-select.
 */
export function toggleItem(selected: WardrobeItem[], item: WardrobeItem): WardrobeItem[] {
  if (selected.some((s) => s.id === item.id)) return selected.filter((s) => s.id !== item.id);
  if (item.category === 'accessory') return [...selected, item];
  const slot = garmentShape(item)?.slot;
  return [
    ...selected.filter((s) => {
      if (s.category === item.category) return false;
      if (slot === 'dress' && (s.category === 'top' || s.category === 'bottom')) return false;
      if ((slot === 'top' || slot === 'bottom') && s.category === 'dress') return false;
      return true;
    }),
    item,
  ];
}

export function OutfitBuilder({ items, selected, onChange }: {
  items: WardrobeItem[]; selected: WardrobeItem[]; onChange: (items: WardrobeItem[]) => void;
}) {
  return (
    <div className="space-y-4">
      {SLOTS.map((slot) => {
        const options = items.filter(slot.match);
        if (!options.length) return null;
        return (
          <div key={slot.key}>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{slot.label}</p>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]">
              {options.map((item) => {
                const on = selected.some((s) => s.id === item.id);
                return (
                  <button key={item.id} type="button" aria-pressed={on} title={item.name} onClick={() => onChange(toggleItem(selected, item))}
                    className={`relative flex size-20 shrink-0 items-center justify-center rounded-xl border-2 bg-surface p-1.5 transition ${on ? 'border-brand-500' : 'border-line hover:border-brand-400'}`}>
                    <img src={item.imageUrl} alt={item.name} loading="lazy" className="max-h-full max-w-full object-contain" />
                    {on && <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-brand-600 text-white"><Check className="size-3" /></span>}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
