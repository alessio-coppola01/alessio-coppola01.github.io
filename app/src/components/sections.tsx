import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { asset } from '../data/projects';

const Stage = lazy(() => import('../three/Stage'));

const webglOK = () => {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
};

/* ---------------- BEFORE / AFTER ---------------- */
export function Compare({ before, after, labels = ['Clay', 'Final'] }: { before: string; after: string; labels?: [string, string] }) {
  const [p, setP] = useState(50);
  return (
    <div className="cmp" style={{ ['--p' as string]: `${p}%` }}>
      <img src={asset(after)} alt={labels[1]} />
      <img className="b" src={asset(before)} alt={labels[0]} />
      <div className="cmp-line" aria-hidden="true" />
      <span className="cl l">{labels[0]}</span><span className="cl r">{labels[1]}</span>
      <input type="range" min={0} max={100} value={p} onChange={(e) => setP(+e.target.value)} aria-label={`Compare ${labels[0]} and ${labels[1]}`} />
    </div>
  );
}

/* ---------------- 3D VIEWER (project page) ---------------- */
export function ModelBlock({ src, poster }: { src: string; poster?: string }) {
  const [state, setState] = useState<'idle' | 'load' | 'ok' | 'missing'>('idle');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // only fetch the 3D stack when the block is near the viewport
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      if (!webglOK()) { setState('missing'); return; }
      fetch(asset(src), { method: 'HEAD' }).then((r) => setState(r.ok ? 'load' : 'missing')).catch(() => setState('missing'));
    }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [src]);
  return (
    <div ref={box} className={`model-block ${state}`} data-cursor={state === 'load' || state === 'ok' ? 'drag' : undefined}>
      {(state === 'load' || state === 'ok') && (
        <Suspense fallback={null}><Stage src={asset(src)} mode="viewer" onReady={() => setState('ok')} onError={() => setState('missing')} /></Suspense>
      )}
      {state !== 'ok' && (
        <div className="model-fallback">
          <img src={asset(poster || 'model-coming-soon.jpg')} alt="" />
          <span>{state === 'missing' ? '3D model coming soon' : 'Loading 3D model…'}</span>
        </div>
      )}
    </div>
  );
}
