import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, Sparkles, Wand2 } from 'lucide-react';
import { OCCASIONS, OCCASION_LABEL, type Occasion, type OutfitDto, type WardrobeItem } from '@stylesage/shared';
import { useMe } from '../api/auth';
import { useItems } from '../api/items';
import { requestCoords, savedCoords, useRecommendations, type Coords } from '../api/recommendations';
import { OutfitBuilder } from '../components/OutfitBuilder';
import { OutfitPreview } from '../components/OutfitPreview';
import { RecommendationCard } from '../components/RecommendationCard';
import { WeatherCard } from '../components/WeatherCard';
import { useWearToday, useWearWeek } from '../api/wear';
import { localDate } from '../lib/dates';

const OCC_KEY = 'stylesage.occasion';

export function OutfitsPage() {
  const { data: me } = useMe();
  const { data: items } = useItems();
  const [tab, setTab] = useState<'picks' | 'build'>('picks');
  const [occasion, setOccasion] = useState<Occasion>(() => (localStorage.getItem(OCC_KEY) as Occasion | null) ?? 'casual');
  const [coords, setCoords] = useState<Coords | null>(() => savedCoords());
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string>();
  const [selected, setSelected] = useState<WardrobeItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const recs = useRecommendations(occasion, coords, !!items?.length);
  const wear = useWearToday();
  const week = useWearWeek(localDate());
  const byId = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items]);
  const wornToday = week.data?.entries.find((e) => e.date === localDate());

  useEffect(() => localStorage.setItem(OCC_KEY, occasion), [occasion]);

  // Dress the mannequin in the top pick when suggestions arrive (or fall back to the first items).
  useEffect(() => {
    const first = recs.data?.outfits[0];
    if (first && !activeId) show(first, false);
  }, [recs.data]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!items || selected.length || recs.data?.outfits.length) return;
    const pick = (c: WardrobeItem['category']) => items.find((i) => i.category === c);
    setSelected([pick('top'), pick('bottom'), pick('shoes')].filter(Boolean) as WardrobeItem[]);
  }, [items]); // eslint-disable-line react-hooks/exhaustive-deps

  function show(o: OutfitDto, scroll = true) {
    setSelected(o.itemIds.map((id) => byId.get(id)).filter(Boolean) as WardrobeItem[]);
    setActiveId(o.id);
    if (scroll && window.matchMedia('(max-width: 1023px)').matches) previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function locate() {
    setLocating(true);
    setLocError(undefined);
    try {
      setCoords(await requestCoords());
    } catch (e) {
      setLocError(e instanceof Error ? e.message : 'Could not get your location');
    } finally {
      setLocating(false);
    }
  }

  if (!me || !items) return null;
  if (items.length === 0) {
    return (
      <section>
        <h1 className="text-2xl font-bold tracking-tight">Outfits</h1>
        <div className="card mt-6 p-8 text-center text-muted">
          Add a few clothes first. <Link to="/add" className="font-semibold text-brand-600 dark:text-brand-400">Add an item</Link>
        </div>
      </section>
    );
  }

  const data = recs.data;
  const ai = data?.stylist.source === 'ai';

  return (
    <section>
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Outfits</h1>
          <p className="mt-1 text-sm text-muted">Picks from your own wardrobe, for today's weather and plans.</p>
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]">
        <div ref={previewRef} className="scroll-mt-20">
          <OutfitPreview items={selected} body={me} className="h-[52dvh] min-h-[360px] lg:sticky lg:top-20 lg:h-[calc(100dvh-7rem)]" />
        </div>

        <div className="min-w-0 space-y-4">
          <div className="grid grid-cols-2 rounded-xl bg-surface-2 p-1" role="tablist">
            {([['picks', 'For today', Sparkles], ['build', 'Build your own', Wand2]] as const).map(([k, label, Icon]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition ${tab === k ? 'bg-surface text-fg shadow-sm' : 'text-muted'}`}>
                <Icon className="size-4" /> {label}
              </button>
            ))}
          </div>

          {tab === 'picks' && (
            <>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Occasion</p>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Occasion">
                  {OCCASIONS.map((o) => (
                    <button key={o} type="button" role="radio" aria-checked={o === occasion} onClick={() => { setOccasion(o); setActiveId(null); }}
                      className={`rounded-full border px-3 py-1.5 text-sm font-medium transition ${o === occasion ? 'border-brand-500 bg-brand-600 text-white' : 'border-line bg-surface hover:border-brand-400'}`}>
                      {OCCASION_LABEL[o]}
                    </button>
                  ))}
                </div>
              </div>

              <WeatherCard weather={data?.weather} note={locError ?? data?.weatherNote} onLocate={me.city ? undefined : locate} locating={locating} />

              {recs.isPending && (
                <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="card h-48 animate-pulse bg-surface-2" />)}</div>
              )}
              {recs.isError && (
                <div className="card p-5 text-center">
                  <p className="text-muted">Couldn't get suggestions: {recs.error.message}</p>
                  <button className="btn-primary mt-3" onClick={() => recs.refetch()}>Try again</button>
                </div>
              )}
              {data && data.outfits.length === 0 && (
                <div className="card p-6 text-center text-muted">
                  {data.emptyReason} <Link to="/add" className="font-semibold text-brand-600 dark:text-brand-400">Add an item</Link>
                </div>
              )}
              {data && data.outfits.length > 0 && (
                <>
                  <div className="flex items-center justify-between text-xs text-muted">
                    <span className="flex items-center gap-1.5">
                      {ai ? <><Sparkles className="size-3.5 text-brand-500" /> Top 3 explained and re-ranked by the AI stylist</> : (data.stylist.note ?? 'Explanations from the scoring rules')}
                    </span>
                    <button type="button" className="flex items-center gap-1 font-medium hover:text-fg" onClick={() => recs.refetch()} disabled={recs.isFetching}>
                      <RefreshCw className={`size-3.5 ${recs.isFetching ? 'animate-spin' : ''}`} /> Refresh
                    </button>
                  </div>
                  {ai && data.stylist.note && <p className="text-xs text-muted">{data.stylist.note}</p>}
                  <div className="space-y-3">
                    {data.outfits.slice(0, 6).map((o, i) => (
                      <RecommendationCard key={o.id} outfit={o} rank={i + 1} items={byId} ai={ai && !!o.explanation && i < 3}
                        active={o.id === activeId} onPreview={() => show(o)}
                        worn={!!wornToday && o.itemIds.every((id) => wornToday.itemIds.includes(id))}
                        onWear={() => wear.mutate({ itemIds: o.itemIds, occasion, weather: data.weather ?? undefined })} />
                    ))}
                  </div>
                </>
              )}
            </>
          )}

          {tab === 'build' && (
            <div className="card p-4 sm:p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-semibold">Pick clothes</h2>
                <div className="flex items-center gap-3">
                  {selected.length > 0 && <button className="text-sm font-medium text-muted hover:text-fg" onClick={() => setSelected([])}>Clear</button>}
                  <button className="btn-primary py-2" disabled={!selected.length || wear.isPending}
                    onClick={() => wear.mutate({ itemIds: selected.map((s) => s.id), occasion })}>
                    Wear today
                  </button>
                </div>
              </div>
              <OutfitBuilder items={items} selected={selected} onChange={(s) => { setSelected(s); setActiveId(null); }} />
            </div>
          )}
          {wear.isSuccess && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">Logged in your calendar for today.</p>}
          {wear.isError && <p role="alert" className="field-error">{wear.error.message}</p>}
        </div>
      </div>
    </section>
  );
}
