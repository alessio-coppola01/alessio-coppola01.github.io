import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { asset, HERO_MODEL, PROFILE, type Project } from '../data/projects';
import { href } from '../lib/router';
import { finePointer, prefersReducedMotion, gsap } from '../lib/motion';
import { Arrow, useMagnetic } from './ui';

const Stage = lazy(() => import('../three/Stage'));

const webglOK = () => {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
};

/* ---------------- HERO ---------------- */
export function Hero() {
  const [show3d, setShow3d] = useState(false);
  const [ready, setReady] = useState(false);
  const root = useRef<HTMLElement>(null);
  const cta1 = useMagnetic<HTMLAnchorElement>();
  const cta2 = useMagnetic<HTMLAnchorElement>();
  const reduce = prefersReducedMotion();

  useEffect(() => {
    if (reduce || !webglOK()) return;
    // start the 3D stack after first paint so it never blocks the initial render
    const id = (window.requestIdleCallback || ((f: () => void) => setTimeout(f, 200)))(() => setShow3d(true));
    return () => { (window.cancelIdleCallback || clearTimeout)(id as number); };
  }, [reduce]);

  // hero content drifts and fades on scroll
  useEffect(() => {
    if (reduce || !root.current) return;
    const ctx = gsap.context(() => {
      gsap.to('.hero-copy', { yPercent: -18, opacity: 0.1, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true } });
      gsap.to('.hero-stage', { yPercent: 10, scale: 1.06, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true } });
    }, root);
    return () => ctx.revert();
  }, [reduce]);

  const name = PROFILE.name.split(' ');
  return (
    <section ref={root} className={`hero ${ready ? 'ready' : ''}`} aria-label="Introduction">
      <div className="hero-curtain" aria-hidden="true" />
      <div className="hero-stage" data-cursor={show3d ? 'drag' : undefined}>
        {show3d ? (
          <Suspense fallback={null}>
            <Stage src={HERO_MODEL.src || undefined} mode="hero" onReady={() => setReady(true)} />
          </Suspense>
        ) : (
          <img className="hero-fallback" src={asset('vorkthaal-side.jpg')} alt="" />
        )}
        <div className="hero-glow" aria-hidden="true" />
      </div>
      <div className="wrap hero-copy">
        <p className="eyebrow fade" style={{ animationDelay: '1.1s' }}>Portfolio · {new Date().getFullYear()}</p>
        <h1 className="hero-title" aria-label={PROFILE.name}>
          {name.map((w, wi) => (
            <span className="line" key={wi} aria-hidden="true">
              {[...w].map((c, ci) => (
                <span className="ch" key={ci} style={{ ['--i' as string]: wi * 7 + ci }}>{c}</span>
              ))}
            </span>
          ))}
        </h1>
        <p className="hero-role fade" style={{ animationDelay: '1.7s' }}><em>{PROFILE.role}</em></p>
        <p className="hero-tag fade" style={{ animationDelay: '1.9s' }}>{PROFILE.tagline}</p>
        <div className="hero-cta fade" style={{ animationDelay: '2.1s' }}>
          <a ref={cta1} className="btn primary" href={href.works}>View works <Arrow /></a>
          <a ref={cta2} className="btn ghost" href={href.contact}>Get in touch</a>
        </div>
      </div>
      <div className="hero-meta wrap fade" style={{ animationDelay: '2.4s' }} aria-hidden={!show3d}>
        {show3d && <span className="hint"><span className="hint-dot" />Drag to rotate</span>}
        {show3d && !HERO_MODEL.src && <span className="tag-placeholder">Placeholder model — final character coming soon</span>}
        {!show3d && <span className="tag-placeholder">Vor'Kthaal — final render</span>}
      </div>
    </section>
  );
}

/* ---------------- WORK CARD ---------------- */
export function WorkCard({ p, size = 'md', index }: { p: Project; size?: 'md' | 'lg'; index?: number }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const vid = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current, v = vid.current;
    if (!el) return;
    const fine = finePointer() && !prefersReducedMotion();
    // preload the loop just before the card is visible so hover playback is instant (desktop only)
    let io: IntersectionObserver | undefined;
    if (fine && v) {
      io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { v.preload = 'auto'; v.load(); io?.disconnect(); } }, { rootMargin: '300px' });
      io.observe(el);
    }
    if (!fine) return () => io?.disconnect();
    let raf = 0;
    const move = (e: PointerEvent) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        el.style.setProperty('--rx', `${((0.5 - y) * 7).toFixed(2)}deg`);
        el.style.setProperty('--ry', `${((x - 0.5) * 9).toFixed(2)}deg`);
        el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
        el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
        el.classList.add('tilting');
      });
    };
    const enter = () => { v?.play().catch(() => {}); };
    const leave = () => { el.classList.remove('tilting'); el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); if (v) { v.pause(); v.currentTime = 0; } };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', leave);
    return () => { io?.disconnect(); el.removeEventListener('pointermove', move); el.removeEventListener('pointerenter', enter); el.removeEventListener('pointerleave', leave); cancelAnimationFrame(raf); };
  }, []);
  return (
    <a ref={ref} className={`card ${size}`} href={href.project(p.id)} data-cursor="view" aria-label={`${p.title} — ${p.category}`}>
      <div className="card-media">
        <img src={asset(p.cover)} alt="" loading="lazy" decoding="async" />
        {p.loop && <video ref={vid} src={asset(p.loop)} muted loop playsInline preload="none" aria-hidden="true" />}
      </div>
      <div className="card-info">
        {index !== undefined && <span className="card-n">{String(index + 1).padStart(2, '0')}</span>}
        <span className="card-cat">{p.category}{p.status ? ` · ${p.status}` : ''}</span>
        <h3>{p.title}</h3>
      </div>
    </a>
  );
}

/* ---------------- MARQUEE ---------------- */
export function Marquee({ items }: { items: string[] }) {
  const run = (k: string) => items.flatMap((t, i) => [<span key={`${k}t${i}`}>{t}</span>, <i key={`${k}s${i}`}>✦</i>]);
  return (
    <div className="marquee" aria-hidden="true">
      <div className="mq-track">{run('a')}{run('b')}</div>
    </div>
  );
}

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
