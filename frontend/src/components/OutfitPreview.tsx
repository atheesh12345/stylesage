import { Component, lazy, Suspense, useState, type ReactNode } from 'react';
import { Box, Info, LayoutGrid, RotateCw } from 'lucide-react';
import type { Profile, WardrobeItem } from '@stylesage/shared';
import { useIsDark } from '../lib/useIsDark';
import { slotsFor } from '../three/garmentShapes';

// three.js + R3F (~250 kB gzip) load only when a preview is actually shown.
const OutfitViewer = lazy(() => import('../three/OutfitViewer'));

let webglSupport: boolean | undefined;

/** Checked once per page: every probe creates a WebGL context, and browsers cap how many may exist. */
function hasWebGL(): boolean {
  if (webglSupport === undefined) {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') ?? c.getContext('webgl');
      webglSupport = !!gl;
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      webglSupport = false;
    }
  }
  return webglSupport;
}

class ViewerBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    console.warn('3D preview failed, showing flat lay instead', err);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** 2D fallback: the cut-outs arranged like a flat lay. */
export function FlatLay({ items }: { items: WardrobeItem[] }) {
  const s = slotsFor(items);
  const accessories = items.filter((i) => i.category === 'accessory');
  const cell = (item: WardrobeItem | undefined, className: string) =>
    item ? (
      <div className={`flex items-center justify-center ${className}`}>
        <img src={item.imageUrl} alt={item.name} className="max-h-full max-w-full object-contain drop-shadow-md" />
      </div>
    ) : null;
  return (
    <div className="grid h-full grid-cols-[3fr_2fr] grid-rows-[3fr_3fr_1.4fr] gap-3 p-5">
      {s.dress ? cell(s.dress, 'row-span-2') : <>{cell(s.top, '')}{cell(s.bottom, 'col-start-1')}</>}
      {cell(s.outerwear, 'col-start-2 row-start-1')}
      {accessories[0] && cell(accessories[0], 'col-start-2 row-start-2')}
      {cell(s.shoes, 'col-span-2 row-start-3')}
    </div>
  );
}

export function OutfitPreview({ items, body, className = '' }: {
  items: WardrobeItem[]; body: Pick<Profile, 'bodyType' | 'heightPreset' | 'buildPreset'>; className?: string;
}) {
  const dark = useIsDark();
  const [mode, setMode] = useState<'3d' | 'flat'>(() => (hasWebGL() ? '3d' : 'flat'));
  const [spin, setSpin] = useState(true);
  const flat = <FlatLay items={items} />;

  return (
    <div className={`relative overflow-hidden rounded-2xl border border-line bg-surface-2 ${className}`}>
      {mode === '3d' ? (
        <ViewerBoundary fallback={flat}>
          <Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-muted">Loading 3D preview…</div>}>
            <OutfitViewer items={items} body={body} dark={dark} autoRotate={spin} />
          </Suspense>
        </ViewerBoundary>
      ) : (
        flat
      )}
      <div className="absolute right-3 top-3 flex gap-1.5">
        {mode === '3d' && (
          <button type="button" onClick={() => setSpin((s) => !s)} aria-pressed={spin} title="Auto-rotate"
            className={`btn-ghost size-9 p-0 ${spin ? 'text-brand-600 dark:text-brand-400' : ''}`}>
            <RotateCw className="size-4" /><span className="sr-only">Auto-rotate</span>
          </button>
        )}
        <div className="flex rounded-xl border border-line bg-surface p-0.5" role="radiogroup" aria-label="Preview mode">
          <button type="button" role="radio" aria-checked={mode === '3d'} onClick={() => setMode('3d')} disabled={!hasWebGL()}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold ${mode === '3d' ? 'bg-surface-2 text-fg' : 'text-muted'}`}>
            <Box className="size-3.5" /> 3D
          </button>
          <button type="button" role="radio" aria-checked={mode === 'flat'} onClick={() => setMode('flat')}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold ${mode === 'flat' ? 'bg-surface-2 text-fg' : 'text-muted'}`}>
            <LayoutGrid className="size-3.5" /> Flat lay
          </button>
        </div>
      </div>
      {mode === '3d' && (
        <p className="pointer-events-none absolute bottom-2 left-2 right-2 flex w-fit items-start gap-1.5 rounded-lg bg-surface/85 px-2 py-1 text-[11px] leading-snug text-muted backdrop-blur-sm">
          <Info className="mt-px size-3.5 shrink-0" />
          <span><span className="sm:hidden">Stylised preview, not a fit simulation. Drag to rotate.</span>
          <span className="hidden sm:inline">Stylised preview: your garments' colours and fabric mapped onto a mannequin, not a fit simulation. Drag to rotate.</span></span>
        </p>
      )}
    </div>
  );
}
