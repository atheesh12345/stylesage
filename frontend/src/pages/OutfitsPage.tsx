import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { WardrobeItem } from '@stylesage/shared';
import { useMe } from '../api/auth';
import { useItems } from '../api/items';
import { OutfitBuilder } from '../components/OutfitBuilder';
import { OutfitPreview } from '../components/OutfitPreview';

export function OutfitsPage() {
  const { data: me } = useMe();
  const { data: items } = useItems();
  const [selected, setSelected] = useState<WardrobeItem[]>([]);

  // Start with something on the mannequin: the first top + bottom (or dress) and shoes.
  useEffect(() => {
    if (!items || selected.length) return;
    const pick = (c: WardrobeItem['category']) => items.find((i) => i.category === c);
    const start = [pick('top'), pick('bottom'), pick('shoes')].filter(Boolean) as WardrobeItem[];
    setSelected(start.length ? start : [pick('dress')].filter(Boolean) as WardrobeItem[]);
  }, [items]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!me || !items) return null;

  return (
    <section>
      <h1 className="text-2xl font-bold tracking-tight">Outfits</h1>
      <p className="mt-1 text-sm text-muted">Build an outfit and preview it in 3D.</p>

      {items.length === 0 ? (
        <div className="card mt-6 p-8 text-center text-muted">
          Add a few clothes first. <Link to="/add" className="font-semibold text-brand-600 dark:text-brand-400">Add an item</Link>
        </div>
      ) : (
        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]">
          <OutfitPreview items={selected} body={me} className="h-[58dvh] min-h-[380px] lg:sticky lg:top-20 lg:h-[calc(100dvh-7rem)]" />
          <div className="card p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold">Pick clothes</h2>
              {selected.length > 0 && <button className="text-sm font-medium text-muted hover:text-fg" onClick={() => setSelected([])}>Clear</button>}
            </div>
            <OutfitBuilder items={items} selected={selected} onChange={setSelected} />
          </div>
        </div>
      )}
    </section>
  );
}
