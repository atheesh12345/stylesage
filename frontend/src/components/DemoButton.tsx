import { Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useDemoLogin, useHealth } from '../api/auth';

/** "Explore without signing up" entry into the seeded, shared demo wardrobe. */
export function DemoButton() {
  const health = useHealth();
  const demo = useDemoLogin();
  const navigate = useNavigate();
  if (!health.data?.demo) return null;
  return (
    <div className="mt-5">
      <div className="mb-5 flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
      <button type="button" className="btn-ghost w-full border-brand-400/60" disabled={demo.isPending}
        onClick={async () => { await demo.mutateAsync(); navigate('/'); }}>
        <Sparkles className="size-4 text-brand-500" /> {demo.isPending ? 'Opening the demo…' : 'Explore the demo wardrobe'}
      </button>
      <p className="mt-2 text-center text-xs text-muted">24 sample items and two weeks of history. No sign-up needed.</p>
      {demo.isError && <p role="alert" className="field-error text-center">{demo.error.message}</p>}
    </div>
  );
}
