import { useEffect, useState, type FormEvent } from 'react';
import { LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { profileSchema, type Profile } from '@stylesage/shared';
import { useLogout, useMe, useUpdateProfile } from '../api/auth';
import { ApiError } from '../api/client';
import { BodyTypePicker } from '../components/BodyTypePicker';
import { validate, type FieldErrors } from '../lib/forms';

function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: readonly T[]; onChange: (v: T) => void;
}) {
  return (
    <div>
      <span className="label">{label}</span>
      <div role="radiogroup" aria-label={label} className="grid grid-flow-col gap-1 rounded-xl bg-surface-2 p-1">
        {options.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={o === value} onClick={() => onChange(o)}
            className={`rounded-lg py-2 text-sm font-medium capitalize transition ${o === value ? 'bg-surface text-fg shadow-sm' : 'text-muted'}`}>
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ProfilePage() {
  const { data: me } = useMe();
  const update = useUpdateProfile();
  const logout = useLogout();
  const navigate = useNavigate();
  const [values, setValues] = useState<Profile | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (me && !values) {
      const { id: _id, email: _email, isDemo: _demo, ...profile } = me;
      setValues(profile);
    }
  }, [me, values]);

  if (!me || !values) return null;
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => {
    setSaved(false);
    setValues((s) => (s ? { ...s, [k]: v } : s));
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const { data, errors } = validate(profileSchema, { ...values, city: values?.city || undefined });
    setErrors(errors);
    if (!data) return;
    try {
      if (me?.isDemo) {
        const { bodyType, heightPreset, buildPreset, freshnessDays } = data;
        await update.mutateAsync({ bodyType, heightPreset, buildPreset, freshnessDays });
      } else await update.mutateAsync(data);
      setSaved(true);
    } catch (err) {
      setErrors({ form: err instanceof ApiError ? err.message : 'Could not save' });
    }
  }

  return (
    <section className="mx-auto max-w-xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Profile</h1>
          <p className="mt-1 text-sm text-muted">{me.email}</p>
        </div>
        <button type="button" className="btn-ghost" onClick={async () => { await logout.mutateAsync(); navigate('/login'); }}>
          <LogOut className="size-4" /> Sign out
        </button>
      </div>

      <form onSubmit={onSubmit} noValidate className="card mt-6 space-y-5 p-5 sm:p-6">
        <div>
          <label htmlFor="name" className="label">Name</label>
          <input id="name" className="input" value={values.name} disabled={me.isDemo} onChange={(e) => set('name', e.target.value)} />
          {errors.name && <p className="field-error">{errors.name}</p>}
        </div>
        <div>
          <span className="label">3D avatar</span>
          <BodyTypePicker value={values.bodyType} onChange={(v) => set('bodyType', v)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Segmented label="Height" value={values.heightPreset} options={['short', 'average', 'tall'] as const} onChange={(v) => set('heightPreset', v)} />
          <Segmented label="Build" value={values.buildPreset} options={['slim', 'regular', 'broad'] as const} onChange={(v) => set('buildPreset', v)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <div>
            <label htmlFor="fresh" className="label">Avoid repeating items for</label>
            <div className="flex items-center gap-3">
              <input id="fresh" type="range" min={0} max={30} value={values.freshnessDays} className="w-full accent-brand-600"
                onChange={(e) => set('freshnessDays', Number(e.target.value))} />
              <span className="w-16 text-right text-sm font-semibold tabular-nums">{values.freshnessDays} days</span>
            </div>
          </div>
          <div>
            <label htmlFor="currency" className="label">Currency</label>
            <input id="currency" className="input" maxLength={4} value={values.currency} disabled={me.isDemo} onChange={(e) => set('currency', e.target.value)} />
            {errors.currency && <p className="field-error">{errors.currency}</p>}
          </div>
        </div>
        <div>
          <label htmlFor="city" className="label">City for weather <span className="font-normal text-muted">(optional)</span></label>
          <input id="city" className="input" placeholder="Leave empty to use your device location" value={values.city ?? ''} disabled={me.isDemo}
            onChange={(e) => set('city', e.target.value)} />
          {me.isDemo && <p className="mt-1 text-xs text-muted">The demo profile is shared: only the avatar and preferences can be changed.</p>}
        </div>
        {errors.form && <p role="alert" className="field-error">{errors.form}</p>}
        <div className="flex items-center gap-3">
          <button type="submit" className="btn-primary" disabled={update.isPending}>{update.isPending ? 'Saving…' : 'Save changes'}</button>
          {saved && <span role="status" className="text-sm text-emerald-600 dark:text-emerald-400">Saved</span>}
        </div>
      </form>
    </section>
  );
}
