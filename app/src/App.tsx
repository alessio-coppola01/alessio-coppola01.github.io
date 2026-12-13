import { useEffect, useRef } from 'react';
import { getLenis, prefersReducedMotion, useReducedMotion, useSmoothScroll } from './lib/motion';
import { Cursor, Footer, Nav } from './components/chrome';
import OnePage from './pages/OnePage';
import { PROFILE } from './data/projects';

declare global {
  interface Window { goatcounter?: { count?: (o: { path: string; title?: string }) => void; no_onload?: boolean } }
}

export default function App() {
  const reduce = useReducedMotion();
  const atmo = useRef<HTMLCanvasElement>(null);
  useSmoothScroll(!reduce);

  // in-page anchors through Lenis (with header offset)
  useEffect(() => {
    const on = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.('a[href^="#"]') as HTMLAnchorElement | null;
      if (!a) return;
      const id = a.getAttribute('href')!.slice(1);
      if (id.startsWith('work/')) return;
      const el = id === 'top' ? document.body : document.getElementById(id);
      if (!el) return;
      e.preventDefault();
      const l = getLenis();
      if (l) l.scrollTo(id === 'top' ? 0 : el, { offset: -64 });
      else (id === 'top' ? scrollTo({ top: 0 }) : el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' }));
    };
    document.addEventListener('click', on);
    return () => document.removeEventListener('click', on);
  }, []);

  // WebGL atmosphere (lazy, after first paint)
  useEffect(() => {
    if (reduce || !atmo.current) return;
    // low-end / data-saver phones keep the CSS haze only: one WebGL context (the reel) is enough
    const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    const lowEnd = (nav.hardwareConcurrency || 8) <= 4 || (nav.deviceMemory || 8) <= 4 || !!nav.connection?.saveData;
    if (lowEnd && matchMedia('(pointer: coarse)').matches) return;
    let dispose: (() => void) | undefined, alive = true;
    const start = () => import('./webgl/Atmosphere').then(({ createAtmosphere }) => {
      if (!alive || !atmo.current) return;
      const a = createAtmosphere(atmo.current);
      if (a) { atmo.current.classList.add('on'); dispose = a.dispose;
        const mo = new MutationObserver(() => a.pause(document.documentElement.classList.contains('modal-on')));
        mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
        const d0 = dispose; dispose = () => { mo.disconnect(); d0(); };
      }
    });
    if (document.readyState === 'complete') start(); else addEventListener('load', start, { once: true });
    return () => { alive = false; dispose?.(); };
  }, [reduce]);

  // analytics (GoatCounter) — live site only
  useEffect(() => {
    if (!PROFILE.goatcounter || location.hostname !== 'alessio-coppola01.github.io' || location.pathname.startsWith('/anteprima')) return;
    const s = document.createElement('script');
    s.async = true; s.dataset.goatcounter = `https://${PROFILE.goatcounter}.goatcounter.com/count`; s.src = 'https://gc.zgo.at/count.js';
    document.body.appendChild(s);
  }, []);

  return (
    <>
      <canvas ref={atmo} className="atmo-gl" aria-hidden="true" />
      <div className="atmo-haze" aria-hidden="true" />
      <Nav />
      <OnePage />
      <Footer />
      <Cursor />
    </>
  );
}
