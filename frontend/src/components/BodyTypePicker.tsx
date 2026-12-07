import type { Profile } from '@stylesage/shared';

type BodyType = Profile['bodyType'];
const OPTIONS: { value: BodyType; label: string }[] = [
  { value: 'female', label: 'Female avatar' },
  { value: 'male', label: 'Male avatar' },
];

function Silhouette({ type }: { type: BodyType }) {
  // Simple pictogram; the real 3D avatar arrives in milestone 4.
  return type === 'female' ? (
    <svg viewBox="0 0 40 64" className="h-14" aria-hidden>
      <circle cx="20" cy="8" r="6" fill="currentColor" />
      <path d="M12 17h16l4 22h-6l-1 22h-4l-1-16-1 16h-4l-1-22H8z" fill="currentColor" />
    </svg>
  ) : (
    <svg viewBox="0 0 40 64" className="h-14" aria-hidden>
      <circle cx="20" cy="8" r="6" fill="currentColor" />
      <path d="M10 17h20l2 20h-4v24h-6V41h-4v20h-6V37H8z" fill="currentColor" />
    </svg>
  );
}

export function BodyTypePicker({ value, onChange }: { value: BodyType; onChange: (v: BodyType) => void }) {
  return (
    <div role="radiogroup" aria-label="Avatar body type" className="grid grid-cols-2 gap-3">
      {OPTIONS.map((o) => {
        const selected = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(o.value)}
            className={`flex flex-col items-center gap-2 rounded-xl border-2 p-3 text-sm font-medium transition ${
              selected
                ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-100'
                : 'border-line text-muted hover:border-brand-400'
            }`}
          >
            <Silhouette type={o.value} />
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
