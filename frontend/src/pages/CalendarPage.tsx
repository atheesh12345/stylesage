import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, CloudSun, Ghost, Plus, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import { CATEGORIES, OCCASION_LABEL, type ItemWearStat, type WardrobeItem } from '@stylesage/shared';
import { useMe } from '../api/auth';
import { useItems } from '../api/items';
import { useDeleteWear, useLogWear, useStats, useWearWeek } from '../api/wear';
import { Modal } from '../components/Modal';
import { OutfitBuilder } from '../components/OutfitBuilder';
import { addDays, formatDay, localDate } from '../lib/dates';
import { CATEGORY_LABEL, formatMoney } from '../lib/labels';

function Thumb({ item, size = 'size-12' }: { item?: WardrobeItem; size?: string }) {
  if (!item) return null;
  return (
    <div className={`${size} flex shrink-0 items-center justify-center rounded-lg bg-surface-2 p-1`} title={item.name}>
      <img src={item.imageUrl} alt={item.name} loading="lazy" className="max-h-full max-w-full object-contain" />
    </div>
  );
}

function StatList({ title, icon, rows, items, render, empty }: {
  title: string; icon: React.ReactNode; rows: ItemWearStat[]; items: Map<string, WardrobeItem>;
  render: (s: ItemWearStat) => string; empty: string;
}) {
  return (
    <div className="card p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold">{icon}{title}</h3>
      {rows.length === 0 ? <p className="mt-3 text-sm text-muted">{empty}</p> : (
        <ul className="mt-3 space-y-2">
          {rows.map((s) => {
            const it = items.get(s.itemId);
            if (!it) return null;
            return (
              <li key={s.itemId} className="flex items-center gap-3">
                <Thumb item={it} size="size-10" />
                <span className="min-w-0 flex-1 truncate text-sm">{it.name}</span>
                <span className="shrink-0 text-xs tabular-nums text-muted">{render(s)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function CalendarPage() {
  const { data: me } = useMe();
  const { data: items } = useItems();
  const today = localDate();
  const [end, setEnd] = useState(today);
  const week = useWearWeek(end);
  const stats = useStats();
  const log = useLogWear();
  const del = useDeleteWear();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<WardrobeItem[]>([]);
  const byId = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items]);
  const start = addDays(end, -6);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const entries = new Map((week.data?.entries ?? []).map((e) => [e.date, e]));
  const currency = me?.currency ?? '₹';

  function openDay(date: string) {
    const e = entries.get(date);
    setDraft(e ? (e.itemIds.map((id) => byId.get(id)).filter(Boolean) as WardrobeItem[]) : []);
    setEditing(date);
  }

  async function saveDay() {
    if (!editing || !draft.length) return;
    await log.mutateAsync({ date: editing, itemIds: draft.map((d) => d.id), occasion: entries.get(editing)?.occasion });
    setEditing(null);
  }

  const s = stats.data;
  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Calendar</h1>
          <p className="mt-1 text-sm text-muted">What you wore in the last seven days. Recommendations avoid repeats for {me?.freshnessDays ?? 7} days.</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn-ghost size-10 p-0" aria-label="Previous week" onClick={() => setEnd(addDays(end, -7))}><ChevronLeft className="size-5" /></button>
          <span className="min-w-40 text-center text-sm font-semibold">{formatDay(start, { day: 'numeric', month: 'short' })} – {formatDay(end, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
          <button className="btn-ghost size-10 p-0" aria-label="Next week" disabled={end >= today} onClick={() => setEnd(addDays(end, 7) > today ? today : addDays(end, 7))}><ChevronRight className="size-5" /></button>
          {end !== today && <button className="btn-ghost py-2" onClick={() => setEnd(today)}>Today</button>}
        </div>
      </div>

      <ol className="mt-5 grid gap-2 md:grid-cols-7">
        {days.map((d) => {
          const e = entries.get(d);
          const future = d > today;
          const pieces = (e?.itemIds ?? []).map((id) => byId.get(id)).filter(Boolean) as WardrobeItem[];
          return (
            <li key={d} className={`card flex gap-3 p-3 md:min-h-56 md:flex-col ${d === today ? 'ring-2 ring-brand-500' : ''} ${future ? 'opacity-50' : ''}`}>
              <div className="w-14 shrink-0 md:w-auto">
                <p className="text-xs font-semibold uppercase text-muted">{formatDay(d, { weekday: 'short' })}</p>
                <p className="text-lg font-bold leading-tight">{formatDay(d, { day: 'numeric' })}</p>
              </div>
              {e ? (
                <button type="button" onClick={() => !e.locked && openDay(d)} className={`flex min-w-0 flex-1 flex-col gap-2 text-left ${e.locked ? 'cursor-default' : ''}`}
                  aria-label={e.locked ? `Outfit for ${formatDay(d)} (demo history)` : `Edit outfit for ${formatDay(d)}`}>
                  <div className="flex flex-wrap gap-1.5">{pieces.map((p) => <Thumb key={p.id} item={p} />)}</div>
                  <div className="text-xs text-muted">
                    {e.occasion && <span className="mr-2 font-medium text-fg">{OCCASION_LABEL[e.occasion]}</span>}
                    {e.weather?.tempC !== undefined && <span className="inline-flex items-center gap-1"><CloudSun className="size-3" />{Math.round(e.weather.tempC)}°{e.weather.condition ? ` ${e.weather.condition}` : ''}</span>}
                  </div>
                </button>
              ) : future ? (
                <span className="flex-1" />
              ) : (
                <button type="button" onClick={() => openDay(d)} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-dashed border-line py-3 text-sm text-muted hover:border-brand-400 hover:text-fg">
                  <Plus className="size-4" /> Log outfit
                </button>
              )}
            </li>
          );
        })}
      </ol>

      <h2 className="mt-10 text-lg font-bold tracking-tight">Wardrobe stats</h2>
      {s && items && (
        <>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Days logged (30d)', `${s.daysLogged30}`],
              ['Wardrobe used (30d)', `${Math.round(s.utilisation30 * 100)}%`],
              ['Total wears', `${s.totalWears}`],
              ['Forgotten items', `${s.forgotten.length}`],
            ].map(([label, value]) => (
              <div key={label} className="card p-4">
                <p className="text-xs text-muted">{label}</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
              </div>
            ))}
          </div>
          {s.categoryShare.length > 0 && (
            <div className="card mt-3 p-4">
              <p className="text-xs text-muted">What you wear most (last 30 days)</p>
              <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={s.categoryShare.map((c) => `${c.category} ${Math.round(c.share * 100)}%`).join(', ')}>
                {s.categoryShare.map((c, i) => (
                  <div key={c.category} style={{ width: `${c.share * 100}%`, background: ['#6d4aff', '#14b8a6', '#f59e0b', '#ec4899', '#64748b', '#0ea5e9'][CATEGORIES.indexOf(c.category as never)] ?? '#999', opacity: 1 - i * 0.05 }} />
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                {s.categoryShare.map((c) => (
                  <span key={c.category} className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full" style={{ background: ['#6d4aff', '#14b8a6', '#f59e0b', '#ec4899', '#64748b', '#0ea5e9'][CATEGORIES.indexOf(c.category as never)] }} />
                    {CATEGORY_LABEL[c.category as keyof typeof CATEGORY_LABEL]?.split(' /')[0]} {Math.round(c.share * 100)}%
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <StatList title="Most worn" icon={<TrendingUp className="size-4 text-emerald-600" />} rows={s.mostWorn} items={byId} render={(x) => `${x.count}×`} empty="Log a few outfits to see this." />
            <StatList title="Least worn" icon={<TrendingDown className="size-4 text-amber-600" />} rows={s.leastWorn} items={byId} render={(x) => (x.neverWorn ? 'never' : `${x.count}×`)} empty="Nothing yet." />
            <StatList title="Forgotten (30+ days)" icon={<Ghost className="size-4 text-brand-500" />} rows={s.forgotten.slice(0, 5)} items={byId} render={(x) => `${x.idleDays} d`} empty="Nothing forgotten. Nice rotation!" />
            <StatList title="Cost per wear" icon={<span className="text-sm font-bold text-muted">{currency}</span>} rows={s.costPerWear.slice(0, 5)} items={byId}
              render={(x) => `${formatMoney(x.costPerWear!, currency)}${x.count === 0 ? ' (unworn)' : ''}`} empty="Add prices to items to see cost per wear." />
          </div>
        </>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing ? `Outfit for ${formatDay(editing, { weekday: 'long', day: 'numeric', month: 'long' })}` : ''}>
        {items && <OutfitBuilder items={items} selected={draft} onChange={setDraft} />}
        {(log.error || del.error) && <p role="alert" className="field-error mt-3">{(log.error ?? del.error)!.message}</p>}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button className="btn-primary" disabled={!draft.length || log.isPending} onClick={saveDay}>{log.isPending ? 'Saving…' : 'Save'}</button>
          <button className="btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
          <span className="flex-1" />
          {editing && entries.has(editing) && (
            <button className="btn-ghost text-red-600 dark:text-red-400" onClick={async () => { await del.mutateAsync(editing); setEditing(null); }}>
              <Trash2 className="size-4" /> Remove
            </button>
          )}
        </div>
      </Modal>
    </section>
  );
}
