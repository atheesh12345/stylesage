import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signupSchema, type SignupInput } from '@stylesage/shared';
import { useSignup } from '../api/auth';
import { ApiError } from '../api/client';
import { AuthShell } from '../components/AuthShell';
import { BodyTypePicker } from '../components/BodyTypePicker';
import { DemoButton } from '../components/DemoButton';
import { serverFieldErrors, validate, type FieldErrors } from '../lib/forms';

export function SignupPage() {
  const signup = useSignup();
  const navigate = useNavigate();
  const [values, setValues] = useState<SignupInput>({ name: '', email: '', password: '', bodyType: 'female' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = <K extends keyof SignupInput>(k: K, v: SignupInput[K]) => setValues((s) => ({ ...s, [k]: v }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const { data, errors } = validate(signupSchema, values);
    setErrors(errors);
    if (!data) return;
    try {
      await signup.mutateAsync(data);
      navigate('/', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) setErrors({ ...serverFieldErrors(err.details), form: err.message });
      else setErrors({ form: 'Could not create account' });
    }
  }

  return (
    <AuthShell title="Create your wardrobe" subtitle="Upload your clothes, preview outfits in 3D, get daily picks.">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <div>
          <label htmlFor="name" className="label">Name</label>
          <input id="name" autoComplete="given-name" className="input" value={values.name}
            onChange={(e) => set('name', e.target.value)} aria-invalid={!!errors.name} />
          {errors.name && <p className="field-error">{errors.name}</p>}
        </div>
        <div>
          <label htmlFor="email" className="label">Email</label>
          <input id="email" type="email" autoComplete="email" className="input" value={values.email}
            onChange={(e) => set('email', e.target.value)} aria-invalid={!!errors.email} />
          {errors.email && <p className="field-error">{errors.email}</p>}
        </div>
        <div>
          <label htmlFor="password" className="label">Password</label>
          <input id="password" type="password" autoComplete="new-password" className="input" value={values.password}
            onChange={(e) => set('password', e.target.value)} aria-invalid={!!errors.password} />
          {errors.password ? <p className="field-error">{errors.password}</p> : <p className="mt-1 text-xs text-muted">At least 8 characters.</p>}
        </div>
        <div>
          <span className="label">3D avatar</span>
          <BodyTypePicker value={values.bodyType} onChange={(v) => set('bodyType', v)} />
          <p className="mt-1.5 text-xs text-muted">Used only to pick the 3D preview model. You can change it any time.</p>
        </div>
        {errors.form && <p role="alert" className="field-error">{errors.form}</p>}
        <button type="submit" className="btn-primary w-full" disabled={signup.isPending}>
          {signup.isPending ? 'Creating account…' : 'Create account'}
        </button>
      </form>
      <DemoButton />
      <p className="mt-5 text-center text-sm text-muted">
        Already have an account? <Link to="/login" className="font-semibold text-brand-600 dark:text-brand-400">Sign in</Link>
      </p>
    </AuthShell>
  );
}
