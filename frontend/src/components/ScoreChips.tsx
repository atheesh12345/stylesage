import { useState } from 'react';
import type { ScoreComponent } from '@stylesage/shared';

const tone = (s: number) =>
  s >= 0.8
    ? 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:ring-emerald-500/30'
    : s >= 0.55
      ? 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:ring-amber-500/30'
      : 'bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-200 dark:ring-rose-500/30';

/** The transparent part of the recommender: every component's score, weight and reason. */
export function ScoreChips({ breakdown, variety }: { breakdown: ScoreComponent[]; variety?: { penalty: number; sharedWith: string[] } }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {breakdown.map((c) => (
          <button key={c.key} type="button" onClick={() => setOpen((o) => !o)} title={c.detail}
            className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${tone(c.score)}`}>
            {c.label} {Math.round(c.score * 100)}
          </button>
        ))}
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="px-1 text-xs font-semibold text-brand-600 dark:text-brand-400">
          {open ? 'Hide' : 'Why?'}
        </button>
      </div>
      {open && (
        <table className="mt-3 w-full text-left text-xs">
          <thead className="text-muted">
            <tr><th className="pb-1 font-medium">Rule</th><th className="pb-1 font-medium">Reason</th><th className="pb-1 text-right font-medium">Score × weight</th></tr>
          </thead>
          <tbody>
            {breakdown.map((c) => (
              <tr key={c.key} className="border-t border-line">
                <td className="py-1.5 pr-2 font-medium">{c.label}</td>
                <td className="py-1.5 pr-2 text-muted">{c.detail}</td>
                <td className="py-1.5 text-right tabular-nums">{Math.round(c.score * 100)} × {Math.round(c.weight * 100)}% = <strong>{(c.score * c.weight * 100).toFixed(1)}</strong></td>
              </tr>
            ))}
            {variety && (
              <tr className="border-t border-line">
                <td className="py-1.5 pr-2 font-medium">Variety</td>
                <td className="py-1.5 pr-2 text-muted">Shares {variety.sharedWith.join(', ')} with a higher pick, so it is listed lower</td>
                <td className="py-1.5 text-right tabular-nums">rank −{variety.penalty}</td>
              </tr>
            )}
          </tbody>
        </table>
      )}
    </div>
  );
}
