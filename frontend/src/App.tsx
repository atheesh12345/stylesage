import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useMe } from './api/auth';
import { Layout } from './components/Layout';
import { Placeholder } from './components/Placeholder';
import { WakingBanner } from './components/WakingBanner';
import { LoginPage } from './pages/LoginPage';
import { ProfilePage } from './pages/ProfilePage';
import { SignupPage } from './pages/SignupPage';
import { WardrobePage } from './pages/WardrobePage';
import { AddItemPage } from './pages/AddItemPage';

function FullPageSpinner() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <span className="size-8 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" aria-label="Loading" />
    </div>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { data: me, isPending, isError, refetch } = useMe();
  const location = useLocation();
  if (isPending) return <FullPageSpinner />;
  if (isError)
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-muted">Couldn't reach the server.</p>
        <button className="btn-primary" onClick={() => refetch()}>Try again</button>
      </div>
    );
  if (!me) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { data: me, isPending } = useMe();
  if (isPending) return <FullPageSpinner />;
  return me ? <Navigate to="/" replace /> : children;
}

export default function App() {
  return (
    <>
      <WakingBanner />
      <Routes>
        <Route path="/login" element={<GuestOnly><LoginPage /></GuestOnly>} />
        <Route path="/signup" element={<GuestOnly><SignupPage /></GuestOnly>} />
        <Route element={<RequireAuth><Layout /></RequireAuth>}>
          <Route index element={<WardrobePage />} />
          <Route path="add" element={<AddItemPage />} />
          <Route path="outfits" element={<Placeholder title="Outfits" milestone={5} text="Weather- and occasion-aware outfit picks with a transparent score breakdown." />} />
          <Route path="calendar" element={<Placeholder title="Calendar" milestone={6} text="A weekly view of what you wore, plus stats and forgotten clothes." />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
