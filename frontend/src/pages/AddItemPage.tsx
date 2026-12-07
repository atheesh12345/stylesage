import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Camera, Check, ImagePlus, Loader2, ShieldCheck, Sparkles, TriangleAlert } from 'lucide-react';
import { itemTagsSchema, type ItemColor } from '@stylesage/shared';
import { useMe } from '../api/auth';
import { ApiError } from '../api/client';
import { tagItem, uploadImage, useAiStatus, useCreateItem } from '../api/items';
import { ItemForm, type ItemFormValues } from '../components/ItemForm';
import { validate, type FieldErrors } from '../lib/forms';
import { dominantColors, encodeWithoutCutout, normalizePhoto, removeBackground, toTaggingDataUrl, trimAndEncode } from '../lib/image';

type StepId = 'prepare' | 'cutout' | 'colours' | 'tag';
interface Step { id: StepId; label: string; state: 'todo' | 'active' | 'done' | 'skipped'; detail?: string; progress?: number }

type Stage =
  | { kind: 'pick' }
  | { kind: 'working'; steps: Step[] }
  | { kind: 'review'; blob: Blob; preview: string; values: ItemFormValues; source: 'ai' | 'fallback'; note?: string; model?: string; timings: Record<string, number>; photo?: Blob; cutout: boolean }
  | { kind: 'error'; message: string };

const STEP_LABELS: Record<StepId, string> = {
  prepare: 'Fixing rotation and removing photo metadata',
  cutout: 'Removing the background (in your browser)',
  colours: 'Measuring colours',
  tag: 'AI tagging',
};

export function AddItemPage() {
  const { data: me } = useMe();
  const ai = useAiStatus();
  const create = useCreateItem();
  const navigate = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const [removeBg, setRemoveBg] = useState(true);
  const [stage, setStage] = useState<Stage>({ kind: 'pick' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);

  // Free the object URL of the preview when it changes or the page unmounts.
  const preview = stage.kind === 'review' ? stage.preview : null;
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function process(file: File) {
    if (!file.type.startsWith('image/')) {
      setStage({ kind: 'error', message: 'Please choose an image file.' });
      return;
    }
    let steps: Step[] = (['prepare', 'cutout', 'colours', 'tag'] as StepId[]).map((id) => ({
      id, label: STEP_LABELS[id], state: id === 'cutout' && !removeBg ? 'skipped' : 'todo',
    }));
    const update = (id: StepId, patch: Partial<Step>) => {
      steps = steps.map((s) => (s.id === id ? { ...s, ...patch } : s));
      setStage({ kind: 'working', steps });
    };
    const timings: Record<string, number> = {};
    const timed = async <T,>(id: StepId, fn: () => Promise<T>): Promise<T> => {
      update(id, { state: 'active' });
      const t0 = performance.now();
      const r = await fn();
      timings[id] = Math.round(performance.now() - t0);
      update(id, { state: 'done', progress: undefined, detail: `${(timings[id]! / 1000).toFixed(1)} s` });
      return r;
    };

    try {
      const photo = await timed('prepare', () => normalizePhoto(file));
      const image = removeBg
        ? await timed('cutout', async () => trimAndEncode(await removeBackground(photo, (label, f) => update('cutout', { detail: label, progress: f }))))
        : await encodeWithoutCutout(photo);
      const colors: ItemColor[] = await timed('colours', () => dominantColors(image.blob));
      const tagged = await timed('tag', async () => {
        try {
          return await tagItem({ image: await toTaggingDataUrl(image.blob), colors });
        } catch (err) {
          const msg = err instanceof ApiError ? err.message : 'network error';
          return { tags: null, source: 'fallback' as const, note: `AI tagging failed (${msg}). Please fill in the tags.` };
        }
      });
      const values: ItemFormValues = tagged.tags ?? {
        name: '', category: 'top', subType: '', colors: colors.length ? colors : [{ hex: '#888888', share: 1 }],
        pattern: 'solid', fabric: '', formality: 'casual', warmth: 3, description: '',
      };
      setErrors({});
      setStage({
        kind: 'review', blob: image.blob, preview: URL.createObjectURL(image.blob), values,
        source: tagged.source, note: tagged.note, model: 'model' in tagged ? tagged.model : undefined, timings,
        photo: removeBg ? photo : undefined, cutout: removeBg,
      });
    } catch (err) {
      console.error(err);
      setStage({ kind: 'error', message: err instanceof Error ? err.message : 'Something went wrong while processing the photo.' });
    }
  }

  /** The cut-out failed (e.g. a white shirt on a white sheet): keep the whole photo instead. */
  async function useFullPhoto() {
    if (stage.kind !== 'review' || !stage.photo) return;
    const image = await encodeWithoutCutout(stage.photo);
    setStage({ ...stage, blob: image.blob, preview: URL.createObjectURL(image.blob), photo: undefined, cutout: false });
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow picking the same file again
    if (file) void process(file);
  }

  async function save(addAnother: boolean) {
    if (stage.kind !== 'review') return;
    const { data, errors } = validate(itemTagsSchema, stage.values);
    setErrors(errors);
    if (!data) return;
    setSaving(true);
    try {
      const img = await uploadImage(stage.blob);
      await create.mutateAsync({
        ...data, imageUrl: img.url, imageKey: img.key, price: stage.values.price,
        tagSource: stage.source,
      });
      if (addAnother) setStage({ kind: 'pick' });
      else navigate('/');
    } catch (err) {
      setErrors({ form: err instanceof ApiError ? err.message : 'Could not save the item' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mx-auto max-w-3xl">
      <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-fg">
        <ArrowLeft className="size-4" /> Wardrobe
      </Link>
      <h1 className="mt-2 text-2xl font-bold tracking-tight">Add a clothing item</h1>

      <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={onFile} data-testid="file-input" />
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />

      {stage.kind === 'pick' && (
        <div className="mt-5 space-y-4">
          <div className="card flex flex-col items-center gap-4 border-dashed p-8 text-center">
            <div className="flex size-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
              <ImagePlus className="size-7" />
            </div>
            <div>
              <p className="font-semibold">One item per photo</p>
              <p className="mt-1 text-sm text-muted">Lay it flat or hang it up, in good light, on a background that contrasts with it (a white shirt on a dark sheet, not a white one).</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" className="btn-primary" onClick={() => fileInput.current?.click()}>
                <ImagePlus className="size-4" /> Choose photo
              </button>
              <button type="button" className="btn-ghost sm:hidden" onClick={() => cameraInput.current?.click()}>
                <Camera className="size-4" /> Take photo
              </button>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={removeBg} onChange={(e) => setRemoveBg(e.target.checked)} className="size-4 accent-brand-600" />
              Remove background automatically
            </label>
          </div>
          <div className="flex gap-3 rounded-2xl bg-surface-2 p-4 text-sm">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <p className="text-muted">
              <strong className="text-fg">Photograph only the garment, no faces.</strong> Your photo is cleaned in your browser
              (location and camera metadata removed, background cut out) before anything is uploaded. Only a small preview of the
              garment is sent to the AI{ai.data && !ai.data.configured ? ' (AI tagging is currently off on this server)' : ''}.
            </p>
          </div>
        </div>
      )}

      {stage.kind === 'working' && (
        <ol className="card mt-5 divide-y divide-line" aria-live="polite">
          {stage.steps.map((s) => (
            <li key={s.id} className="flex items-center gap-3 p-4">
              <span className="flex size-6 shrink-0 items-center justify-center">
                {s.state === 'done' && <Check className="size-5 text-emerald-600 dark:text-emerald-400" />}
                {s.state === 'active' && <Loader2 className="size-5 animate-spin text-brand-600" />}
                {(s.state === 'todo' || s.state === 'skipped') && <span className="size-2 rounded-full bg-line" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-medium ${s.state === 'skipped' ? 'text-muted line-through' : ''}`}>{s.label}</p>
                {s.state === 'active' && s.detail && <p className="text-xs text-muted">{s.detail}</p>}
                {s.state === 'active' && s.progress !== undefined && s.progress > 0 && (
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full bg-brand-500 transition-all" style={{ width: `${Math.round(s.progress * 100)}%` }} />
                  </div>
                )}
              </div>
              {s.state === 'done' && <span className="text-xs tabular-nums text-muted">{s.detail}</span>}
            </li>
          ))}
        </ol>
      )}

      {stage.kind === 'error' && (
        <div className="card mt-5 flex flex-col items-start gap-3 p-5">
          <p className="flex items-center gap-2 font-medium text-red-600 dark:text-red-400"><TriangleAlert className="size-5" /> {stage.message}</p>
          <button className="btn-primary" onClick={() => setStage({ kind: 'pick' })}>Try another photo</button>
        </div>
      )}

      {stage.kind === 'review' && (
        <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="md:sticky md:top-20 md:self-start">
            <div className="checkerboard flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-line p-4">
              <img src={stage.preview} alt="Cut-out of the garment" className="max-h-full max-w-full object-contain" />
            </div>
            {stage.cutout && stage.photo && (
              <button type="button" className="mt-2 w-full text-center text-sm font-medium text-brand-600 hover:underline dark:text-brand-400" onClick={useFullPhoto}>
                Cut-out looks wrong? Use the full photo instead
              </button>
            )}
            <div className={`mt-3 flex gap-2 rounded-xl p-3 text-sm ${stage.source === 'ai' ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-100' : 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200'}`}>
              {stage.source === 'ai' ? <Sparkles className="mt-0.5 size-4 shrink-0" /> : <TriangleAlert className="mt-0.5 size-4 shrink-0" />}
              <p>
                {stage.source === 'ai' ? `Tagged by AI${stage.model ? ` (${stage.model})` : ''}. Check and correct anything that's off.` : 'AI unavailable.'}
                {stage.note && <span className="block">{stage.note}</span>}
              </p>
            </div>
          </div>
          <div className="card p-5">
            <ItemForm value={stage.values} onChange={(values) => setStage({ ...stage, values })} errors={errors} currency={me?.currency ?? '₹'} />
            {errors.form && <p role="alert" className="field-error mt-4">{errors.form}</p>}
            {Object.keys(errors).length > 0 && !errors.form && <p role="alert" className="field-error mt-4">Please fix the highlighted fields.</p>}
            {me?.isDemo ? (
              <div className="mt-6 rounded-xl bg-surface-2 p-3 text-sm">
                <p className="text-muted">That's the full pipeline: in-browser cut-out, colour detection and AI tagging. The demo wardrobe is shared, so new items can't be saved here.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link to="/signup" className="btn-primary">Create a free account</Link>
                  <button className="btn-ghost" onClick={() => setStage({ kind: 'pick' })}>Try another photo</button>
                </div>
              </div>
            ) : (
            <div className="mt-6 flex flex-wrap gap-2">
              <button className="btn-primary" disabled={saving} onClick={() => save(false)}>{saving ? 'Saving…' : 'Save to wardrobe'}</button>
              <button className="btn-ghost" disabled={saving} onClick={() => save(true)}>Save & add another</button>
              <button className="btn-ghost" disabled={saving} onClick={() => setStage({ kind: 'pick' })}>Discard</button>
            </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
