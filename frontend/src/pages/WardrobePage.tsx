import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Plus, Search, Shirt, SlidersHorizontal } from 'lucide-react';
import { CATEGORIES, FORMALITIES, FORMALITY_LABEL, type WardrobeItem } from '@stylesage/shared';
import { useMe } from '../api/auth';
import { useItems } from '../api/items';
import { ItemCard } from '../components/ItemCard';
import { ItemSheet } from '../components/ItemSheet';
import { DEFAULT_FILTERS, filterItems, presentColorFamilies, type WardrobeFilters } from '../lib/filters';
import { CATEGORY_LABEL } from '../lib/labels';

const FAMILY_SWATCH: Record<string, string> = {
  black: '#111111', white: '#f8f8f8', grey: '#9e9e9e', beige: '#d8c3a5', brown: '#6d4c41', navy: '#1f2a44',
  red: '#d32f2f', orange: '#f57c00', yellow: '#fbc02d', green: '#388e3c', teal: '#00897b', blue: '#1e88e5', purple: '#8e24aa', pink: '#ec407a',
};

export function WardrobePage() {
  const { data: me } = useMe();
  const { data: items, isPending, isError, refetch } = useItems();
  const [filters, setFilters] = useState<WardrobeFilters>(DEFAULT_FILTERS);
  const [showMore, setShowMore] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const set = <K extends keyof WardrobeFilters>(k: K, v: WardrobeFilters[K]) => setFilters((f) => ({ ...f, [k]: v }));

  const all = items ?? [];
  const shown = useMemo(() => filterItems(all, filters), [all, filters]);
  const families = useMemo(() => presentColorFamilies(all), [all]);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    all.forEach((i) => m.set(i.category, (m.get(i.category) ?? 0) + 1));
    return m;
  }, [all]);
  const open: WardrobeItem | null = all.find((i) => i.id === openId) ?? null;
  const filtered = JSON.stringify({ ...filters, sort: 'newest' }) !== JSON.stringify(DEFAULT_FILTERS);

  return (
    <section>
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Wardrobe</h1>
          <p className="mt-1 text-sm text-muted">{all.length} {all.length === 1 ? 'item' : 'items'}</p>
        </div>
        <Link to="/add" className="btn-primary"><Plus className="size-4" /> Add item</Link>
      </div>

      {all.length > 0 && (
        <div className="mt-5 space-y-3">
          <div className="flex gap-2">
            <label className="relative flex-1">
              <span className="sr-only">Search</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input className="input pl-9" placeholder="Search name, type, fabric…" value={filters.q} onChange={(e) => set('q', e.target.value)} />
            </label>
            <button type="button" className={`btn-ghost ${showMore ? 'border-brand-500' : ''}`} aria-expanded={showMore} onClick={() => setShowMore((s) => !s)}>
              <SlidersHorizontal className="size-4" /> <span className="hidden sm:inline">Filters</span>
            </button>
          </div>

          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="tablist" aria-label="Category">
            {(['all', ...CATEGORIES] as const).map((c) => {
              const n = c === 'all' ? all.length : counts.get(c) ?? 0;
              if (c !== 'all' && n === 0) return null;
              const active = filters.category === c;
              return (
                <button key={c} role="tab" aria-selected={active} onClick={() => set('category', c)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${active ? 'bg-fg text-bg' : 'bg-surface-2 text-muted hover:text-fg'}`}>
                  {c === 'all' ? 'All' : CATEGORY_LABEL[c].split(' /')[0]} <span className="opacity-60">{n}</span>
                </button>
              );
            })}
          </div>

          {showMore && (
            <div className="card grid gap-4 p-4 sm:grid-cols-3">
              <div>
                <label htmlFor="f-formality" className="label">Formality</label>
                <select id="f-formality" className="input" value={filters.formality} onChange={(e) => set('formality', e.target.value as WardrobeFilters['formality'])}>
                  <option value="all">Any</option>
                  {FORMALITIES.map((f) => <option key={f} value={f}>{FORMALITY_LABEL[f]}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="f-sort" className="label">Sort by</label>
                <select id="f-sort" className="input" value={filters.sort} onChange={(e) => set('sort', e.target.value as WardrobeFilters['sort'])}>
                  <option value="newest">Newest</option>
                  <option value="most-worn">Most worn</option>
                  <option value="least-worn">Least worn</option>
                  <option value="name">Name</option>
                </select>
              </div>
              <div className="flex items-end">
                <button type="button" aria-pressed={filters.favorites} onClick={() => set('favorites', !filters.favorites)}
                  className={`btn-ghost w-full ${filters.favorites ? 'border-rose-400 text-rose-600 dark:text-rose-300' : ''}`}>
                  <Heart className={`size-4 ${filters.favorites ? 'fill-current' : ''}`} /> Favourites only
                </button>
              </div>
              <div className="sm:col-span-3">
                <span className="label">Colour</span>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => set('color', 'all')} aria-pressed={filters.color === 'all'}
                    className={`rounded-full border px-3 py-1 text-sm ${filters.color === 'all' ? 'border-brand-500 text-fg' : 'border-line text-muted'}`}>Any</button>
                  {families.map((f) => (
                    <button key={f} type="button" onClick={() => set('color', f)} aria-pressed={filters.color === f}
                      className={`flex items-center gap-1.5 rounded-full border py-1 pl-1.5 pr-3 text-sm capitalize ${filters.color === f ? 'border-brand-500 text-fg' : 'border-line text-muted'}`}>
                      <span className="size-4 rounded-full border border-black/10" style={{ background: FAMILY_SWATCH[f] }} />{f}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {isPending && (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {Array.from({ length: 8 }, (_, i) => <div key={i} className="card aspect-[4/5] animate-pulse bg-surface-2" />)}
        </div>
      )}
      {isError && (
        <div className="card mt-6 p-6 text-center">
          <p className="text-muted">Couldn't load your wardrobe.</p>
          <button className="btn-primary mt-3" onClick={() => refetch()}>Retry</button>
        </div>
      )}

      {items && all.length === 0 && (
        <div className="card mt-6 flex flex-col items-center gap-3 p-10 text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400"><Shirt className="size-7" /></div>
          <p className="font-semibold">Your wardrobe is empty</p>
          <p className="max-w-sm text-sm text-muted">Snap a photo of a shirt, a pair of jeans or shoes. The background is removed in your browser and AI fills in the details.</p>
          <Link to="/add" className="btn-primary mt-1"><Plus className="size-4" /> Add your first item</Link>
        </div>
      )}

      {items && all.length > 0 && (
        shown.length ? (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {shown.map((i) => <ItemCard key={i.id} item={i} onOpen={() => setOpenId(i.id)} />)}
          </div>
        ) : (
          <div className="card mt-5 p-8 text-center text-muted">
            No items match these filters.{' '}
            {filtered && <button className="font-semibold text-brand-600 dark:text-brand-400" onClick={() => setFilters(DEFAULT_FILTERS)}>Clear filters</button>}
          </div>
        )
      )}

      <ItemSheet item={open} onClose={() => setOpenId(null)} currency={me?.currency ?? '₹'} readOnly={me?.isDemo} />
    </section>
  );
}
