import type { ZodType } from 'zod';

export type FieldErrors = Partial<Record<string, string>>;

/** Validate with the same zod schema the API uses; returns the first message per field. */
export function validate<T>(schema: ZodType<T>, values: unknown): { data?: T; errors: FieldErrors } {
  const r = schema.safeParse(values);
  if (r.success) return { data: r.data, errors: {} };
  const errors: FieldErrors = {};
  for (const issue of r.error.issues) {
    const key = String(issue.path[0] ?? 'form');
    errors[key] ??= issue.message;
  }
  return { errors };
}

export function serverFieldErrors(details?: Record<string, string[] | undefined>): FieldErrors {
  const out: FieldErrors = {};
  for (const [k, v] of Object.entries(details ?? {})) if (v?.[0]) out[k] = v[0];
  return out;
}
