import { Heart } from 'lucide-react';
import { FORMALITY_LABEL, type WardrobeItem } from '@stylesage/shared';

export function ColorDots({ colors, size = 'size-3' }: { colors: WardrobeItem['colors']; size?: string }) {
  return (
    <span className="flex -space-x-1">
      {colors.slice(0, 4).map((c) => (
        <span key={c.hex} title={c.hex} className={`${size} rounded-full border border-black/10 ring-2 ring-surface dark:border-white/15`} style={{ background: c.hex }} />
      ))}
    </span>
  );
}

export function ItemCard({ item, onOpen }: { item: WardrobeItem; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="card group overflow-hidden text-left transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-brand-500">
      <div className="relative flex aspect-[4/5] items-center justify-center bg-surface-2 p-3">
        <img src={item.imageUrl} alt="" loading="lazy" className="max-h-full max-w-full object-contain drop-shadow-sm transition group-hover:scale-[1.03]" />
        {item.favorite && <Heart className="absolute right-2.5 top-2.5 size-4 fill-rose-500 text-rose-500" aria-label="Favourite" />}
        <span className="absolute bottom-2 left-2 rounded-full bg-surface/90 px-2 py-0.5 text-[11px] font-medium text-muted backdrop-blur">
          {item.wearCount === 0 ? 'Never worn' : `Worn ${item.wearCount}×`}
        </span>
      </div>
      <div className="space-y-1 p-3">
        <p className="truncate text-sm font-semibold">{item.name}</p>
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-xs capitalize text-muted">{item.subType} · {FORMALITY_LABEL[item.formality]}</p>
          <ColorDots colors={item.colors} />
        </div>
      </div>
    </button>
  );
}
