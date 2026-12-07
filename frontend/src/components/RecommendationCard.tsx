import { Box, Check, Sparkles, TriangleAlert, Lightbulb } from 'lucide-react';
import type { OutfitDto, WardrobeItem } from '@stylesage/shared';
import { ScoreChips } from './ScoreChips';

function ScoreRing({ score }: { score: number }) {
  const r = 20, c = 2 * Math.PI * r;
  return (
    <div className="relative size-14 shrink-0" aria-label={`Score ${Math.round(score)} out of 100`}>
      <svg viewBox="0 0 48 48" className="size-14 -rotate-90">
        <circle cx="24" cy="24" r={r} className="fill-none stroke-surface-2" strokeWidth="5" />
        <circle cx="24" cy="24" r={r} className="fill-none stroke-brand-500" strokeWidth="5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-sm font-bold tabular-nums">{Math.round(score)}</span>
    </div>
  );
}

export function RecommendationCard({ outfit, rank, items, ai, onPreview, onWear, worn, active }: {
  outfit: OutfitDto; rank: number; items: Map<string, WardrobeItem>; ai: boolean;
  onPreview: () => void; onWear?: () => void; worn?: boolean; active?: boolean;
}) {
  const pieces = outfit.itemIds.map((id) => items.get(id)).filter(Boolean) as WardrobeItem[];
  const order = ['outerwear', 'top', 'dress', 'bottom', 'shoes'];
  pieces.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
  return (
    <article className={`card p-4 transition ${active ? 'ring-2 ring-brand-500' : ''}`}>
      <div className="flex items-start gap-3">
        <ScoreRing score={outfit.score} />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">#{rank}{rank === 1 ? ' · Top pick' : ''}</p>
          <h3 className="truncate font-semibold">{pieces.map((p) => p.name).join(' + ')}</h3>
        </div>
      </div>
      <div className="mt-3 flex gap-2 overflow-x-auto">
        {pieces.map((p) => (
          <div key={p.id} className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-surface-2 p-1.5" title={p.name}>
            <img src={p.imageUrl} alt={p.name} loading="lazy" className="max-h-full max-w-full object-contain" />
          </div>
        ))}
      </div>
      {outfit.explanation && (
        <p className="mt-3 flex gap-2 text-sm">
          {ai ? <Sparkles className="mt-0.5 size-4 shrink-0 text-brand-500" aria-label="AI stylist" /> : <Lightbulb className="mt-0.5 size-4 shrink-0 text-muted" aria-label="Rule-based" />}
          <span>
            {outfit.explanation}
            {outfit.tip && <span className="mt-1 block text-muted">Tip: {outfit.tip}</span>}
          </span>
        </p>
      )}
      {outfit.warnings.length > 0 && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300">
          <TriangleAlert className="size-3.5" /> {outfit.warnings.join(' · ')}
        </p>
      )}
      <div className="mt-3"><ScoreChips breakdown={outfit.breakdown} variety={outfit.variety} /></div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className="btn-ghost py-2" onClick={onPreview}><Box className="size-4" /> Preview in 3D</button>
        {onWear && (
          <button type="button" className={worn ? 'btn py-2 bg-emerald-600 text-white' : 'btn-primary py-2'} onClick={onWear} disabled={worn}>
            <Check className="size-4" /> {worn ? 'Logged for today' : 'Wear today'}
          </button>
        )}
      </div>
    </article>
  );
}
