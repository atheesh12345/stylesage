import { useEffect, useState } from 'react';
import { Heart, Trash2 } from 'lucide-react';
import { itemTagsSchema, type WardrobeItem } from '@stylesage/shared';
import { useDeleteItem, useUpdateItem } from '../api/items';
import { ApiError } from '../api/client';
import { ItemForm, type ItemFormValues } from './ItemForm';
import { Modal } from './Modal';
import { validate, type FieldErrors } from '../lib/forms';
import { formatMoney } from '../lib/labels';

function toValues(i: WardrobeItem): ItemFormValues {
  const { name, category, subType, colors, pattern, fabric, formality, warmth, description, price } = i;
  return { name, category, subType, colors, pattern, fabric, formality, warmth, description, price };
}

export function ItemSheet({ item, onClose, currency, readOnly }: {
  item: WardrobeItem | null; onClose: () => void; currency: string; readOnly?: boolean;
}) {
  const update = useUpdateItem();
  const del = useDeleteItem();
  const [values, setValues] = useState<ItemFormValues | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    setValues(item ? toValues(item) : null);
    setErrors({});
    setConfirming(false);
  }, [item?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!item || !values) return null;
  const dirty = JSON.stringify(values) !== JSON.stringify(toValues(item));
  const cpw = item.price !== undefined && item.wearCount > 0 ? item.price / item.wearCount : undefined;

  async function save() {
    const { data, errors } = validate(itemTagsSchema, values);
    setErrors(errors);
    if (!data || !item) return;
    try {
      await update.mutateAsync({ id: item.id, ...data, price: values?.price ?? null });
      onClose();
    } catch (err) {
      setErrors({ form: err instanceof ApiError ? err.message : 'Could not save' });
    }
  }

  async function remove() {
    if (!item) return;
    try {
      await del.mutateAsync(item.id);
      onClose();
    } catch (err) {
      setErrors({ form: err instanceof ApiError ? err.message : 'Could not delete' });
      setConfirming(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={item.name}>
      <div className="grid gap-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="space-y-3">
          <div className="checkerboard flex aspect-square items-center justify-center rounded-2xl border border-line p-4">
            <img src={item.imageUrl} alt={item.name} className="max-h-full max-w-full object-contain" />
          </div>
          <dl className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-surface-2 p-2"><dt className="text-[11px] text-muted">Worn</dt><dd className="font-semibold">{item.wearCount}×</dd></div>
            <div className="rounded-xl bg-surface-2 p-2"><dt className="text-[11px] text-muted">Last worn</dt><dd className="text-sm font-semibold">{item.lastWornAt ? new Date(item.lastWornAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : 'Never'}</dd></div>
            <div className="rounded-xl bg-surface-2 p-2"><dt className="text-[11px] text-muted">Cost / wear</dt><dd className="text-sm font-semibold">{cpw !== undefined ? formatMoney(cpw, currency) : '–'}</dd></div>
          </dl>
          <button type="button" className="btn-ghost w-full" aria-pressed={item.favorite} disabled={readOnly}
            onClick={() => update.mutate({ id: item.id, favorite: !item.favorite })}>
            <Heart className={`size-4 ${item.favorite ? 'fill-rose-500 text-rose-500' : ''}`} /> {item.favorite ? 'Favourite' : 'Add to favourites'}
          </button>
          {item.tagSource === 'ai' && <p className="text-center text-xs text-muted">Originally tagged by AI</p>}
        </div>
        <div>
          {item.description && <p className="mb-4 text-sm text-muted">{item.description}</p>}
          <fieldset disabled={readOnly} className="disabled:opacity-80">
            <ItemForm value={values} onChange={setValues} errors={errors} currency={currency} />
          </fieldset>
          {errors.form && <p role="alert" className="field-error mt-4">{errors.form}</p>}
          {readOnly ? (
            <p className="mt-6 rounded-xl bg-surface-2 p-3 text-sm text-muted">Demo items are read-only. Create a free account to edit and tag your own clothes.</p>
          ) : (
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <button className="btn-primary" disabled={!dirty || update.isPending} onClick={save}>{update.isPending ? 'Saving…' : 'Save changes'}</button>
            <span className="flex-1" />
            {(confirming ? (
              <>
                <span className="text-sm text-muted">Delete for good?</span>
                <button className="btn bg-red-600 text-white hover:bg-red-700" disabled={del.isPending} onClick={remove}>Delete</button>
                <button className="btn-ghost" onClick={() => setConfirming(false)}>Keep</button>
              </>
            ) : (
              <button className="btn-ghost text-red-600 dark:text-red-400" onClick={() => setConfirming(true)}><Trash2 className="size-4" /> Delete</button>
            ))}
          </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
