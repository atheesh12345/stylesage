import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { loginSchema } from '@stylesage/shared';
import { useLogin } from '../api/auth';
import { ApiError } from '../api/client';
import { AuthShell } from '../components/AuthShell';
import { DemoButton } from '../components/DemoButton';
import { validate, type FieldErrors } from '../lib/forms';

export function LoginPage() {
  const login = useLogin();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/';
  const [values, setValues] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors>({});

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const { data, errors } = validate(loginSchema, values);
    setErrors(errors);
    if (!data) return;
    try {
      await login.mutateAsync(data);
      navigate(from, { replace: true });
    } catch (err) {
      setErrors({ form: err instanceof ApiError ? err.message : 'Could not sign in' });
    }
  }

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to your wardrobe.">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <div>
          <label htmlFor="email" className="label">Email</label>
          <input id="email" type="email" autoComplete="email" className="input" value={values.email}
            onChange={(e) => setValues({ ...values, email: e.target.value })} aria-invalid={!!errors.email} />
          {errors.email && <p className="field-error">{errors.email}</p>}
        </div>
        <div>
          <label htmlFor="password" className="label">Password</label>
          <input id="password" type="password" autoComplete="current-password" className="input" value={values.password}
            onChange={(e) => setValues({ ...values, password: e.target.value })} aria-invalid={!!errors.password} />
          {errors.password && <p className="field-error">{errors.password}</p>}
        </div>
        {errors.form && <p role="alert" className="field-error">{errors.form}</p>}
        <button type="submit" className="btn-primary w-full" disabled={login.isPending}>
          {login.isPending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <DemoButton />
      <p className="mt-5 text-center text-sm text-muted">
        New here? <Link to="/signup" className="font-semibold text-brand-600 dark:text-brand-400">Create an account</Link>
      </p>
    </AuthShell>
  );
}
