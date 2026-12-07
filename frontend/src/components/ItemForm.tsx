import { Plus, X } from 'lucide-react';
import { CATEGORIES, FORMALITIES, FORMALITY_LABEL, PATTERNS, SUBTYPES, type ItemTags } from '@stylesage/shared';
import type { FieldErrors } from '../lib/forms';
import { CATEGORY_LABEL, PATTERN_LABEL, WARMTH_LABEL } from '../lib/labels';

export type ItemFormValues = ItemTags & { price?: number };

function Chips<T extends string>({ label, value, options, render, onChange }: {
  label: string; value: T; options: readonly T[]; render: (v: T) => string; onChange: (v: T) => void;
}) {
  return (
    <div>
      <span className="label">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={o === value} onClick={() => onChange(o)}
            className={`rounded-full border px-3 py-1.5 text-sm font-medium transition ${
              o === value
                ? 'border-brand-500 bg-brand-600 text-white'
                : 'border-line bg-surface text-fg hover:border-brand-400'
            }`}>
            {render(o)}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ItemForm({ value, onChange, errors, currency }: {
  value: ItemFormValues; onChange: (v: ItemFormValues) => void; errors: FieldErrors; currency: string;
}) {
  const set = <K extends keyof ItemFormValues>(k: K, v: ItemFormValues[K]) => onChange({ ...value, [k]: v });
  const setColor = (i: number, hex: string) => set('colors', value.colors.map((c, j) => (j === i ? { ...c, hex } : c)));

  return (
    <div className="space-y-5">
      <div>
        <label htmlFor="item-name" className="label">Name</label>
        <input id="item-name" className="input" value={value.name} onChange={(e) => set('name', e.target.value)} aria-invalid={!!errors.name} />
        {errors.name && <p className="field-error">{errors.name}</p>}
      </div>

      <Chips label="Category" value={value.category} options={CATEGORIES} render={(c) => CATEGORY_LABEL[c]} onChange={(c) => set('category', c)} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="item-subtype" className="label">Type</label>
          <input id="item-subtype" className="input" list="subtype-options" placeholder="e.g. shirt, jeans, kurta"
            value={value.subType} onChange={(e) => set('subType', e.target.value)} aria-invalid={!!errors.subType} />
          <datalist id="subtype-options">
            {SUBTYPES[value.category].map((s) => <option key={s} value={s} />)}
          </datalist>
          {errors.subType && <p className="field-error">{errors.subType}</p>}
        </div>
        <div>
          <label htmlFor="item-fabric" className="label">Fabric <span className="font-normal text-muted">(guess)</span></label>
          <input id="item-fabric" className="input" placeholder="e.g. cotton, denim" value={value.fabric} onChange={(e) => set('fabric', e.target.value)} />
        </div>
      </div>

      <div>
        <span className="label">Colours</span>
        <div className="flex flex-wrap items-center gap-2">
          {value.colors.map((c, i) => (
            <div key={i} className="flex items-center gap-1.5 rounded-full border border-line bg-surface py-1 pl-1 pr-2">
              <label className="relative size-7 cursor-pointer overflow-hidden rounded-full border border-line" style={{ background: c.hex }}>
                <span className="sr-only">Colour {i + 1}</span>
                <input type="color" value={c.hex} onChange={(e) => setColor(i, e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
              </label>
              <span className="font-mono text-xs text-muted">{c.hex}</span>
              {c.share > 0 && c.share < 1 && <span className="text-xs text-muted">{Math.round(c.share * 100)}%</span>}
              {value.colors.length > 1 && (
                <button type="button" aria-label={`Remove colour ${c.hex}`} className="text-muted hover:text-fg"
                  onClick={() => set('colors', value.colors.filter((_, j) => j !== i))}>
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          ))}
          {value.colors.length < 5 && (
            <button type="button" className="btn-ghost rounded-full px-3 py-1.5" onClick={() => set('colors', [...value.colors, { hex: '#888888', share: 0 }])}>
              <Plus className="size-4" /> Add
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="item-pattern" className="label">Pattern</label>
          <select id="item-pattern" className="input" value={value.pattern} onChange={(e) => set('pattern', e.target.value as ItemTags['pattern'])}>
            {PATTERNS.map((p) => <option key={p} value={p}>{PATTERN_LABEL[p]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="item-warmth" className="label">Warmth: <span className="font-normal text-muted">{WARMTH_LABEL[value.warmth]}</span></label>
          <input id="item-warmth" type="range" min={1} max={5} step={1} value={value.warmth} className="mt-2 w-full accent-brand-600"
            onChange={(e) => set('warmth', Number(e.target.value))} />
        </div>
      </div>

      <Chips label="Formality" value={value.formality} options={FORMALITIES} render={(f) => FORMALITY_LABEL[f]} onChange={(f) => set('formality', f)} />

      <div>
        <label htmlFor="item-desc" className="label">Description</label>
        <textarea id="item-desc" rows={2} className="input resize-none" value={value.description} maxLength={240}
          onChange={(e) => set('description', e.target.value)} />
      </div>

      <div className="max-w-48">
        <label htmlFor="item-price" className="label">Price <span className="font-normal text-muted">(optional)</span></label>
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-muted">{currency}</span>
          <input id="item-price" type="number" inputMode="decimal" min={0} className="input pl-8" value={value.price ?? ''}
            onChange={(e) => set('price', e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)))} />
        </div>
        <p className="mt-1 text-xs text-muted">Used for cost-per-wear.</p>
      </div>
    </div>
  );
}
