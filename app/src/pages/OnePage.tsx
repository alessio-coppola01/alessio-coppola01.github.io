import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { asset, CATEGORIES, PROFILE, PROJECTS, type Project } from '../data/projects';
import { getLenis, gsap, prefersReducedMotion, finePointer, ScrollTrigger } from '../lib/motion';
import { Arrow, Icon, Reveal, SplitText, useMagnetic } from '../components/ui';
import { Compare } from '../components/sections';

const ModelBlock = lazy(() => import('../components/sections').then((m) => ({ default: m.ModelBlock })));

const webglOK = () => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } };

/* ================= HERO (WebGL showreel) ================= */
const CLIPS = [
  { id: 'musclesim', src: 'musclesim-hero.mp4', tall: true, key: 0.62 },
  { id: 'vorkthaal', src: 'vorkthaal-loop.mp4', key: 0.03 },
  { id: 'eldrak', src: 'eldrak-loop.mp4', key: 0.12 },
  { id: 'skeleton', src: 'skeleton-loop.mp4', tall: true, key: 0.03 },
  { id: 'barrel', src: 'barrel-loop.mp4', tall: true, key: 0.04 },
].filter((c) => PROJECTS.some((p) => p.id === c.id));
const DUR = 6000;

function Hero({ onOpen, modalOpen }: { onOpen: (id: string) => void; modalOpen: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const root = useRef<HTMLElement>(null);
  const reel = useRef<import('../webgl/Reel').Reel | null>(null);
  const [cur, setCur] = useState(0);
  const [gl, setGl] = useState<'pending' | 'on' | 'off'>('pending');
  const [tick, setTick] = useState(0);
  const btn = useMagnetic<HTMLAnchorElement>();
  const reduce = prefersReducedMotion();

  useEffect(() => {
    if (reduce || !webglOK()) { setGl('off'); return; }
    let alive = true;
    import('../webgl/Reel').then(({ createReel }) => {
      if (!alive || !canvas.current) return;
      const r = createReel(canvas.current, CLIPS.map((c) => ({ ...c, src: asset(c.src) })), { duration: DUR, onChange: (i) => { setCur(i); setTick((t) => t + 1); } });
      if (!r) { setGl('off'); return; }
      reel.current = r; setGl('on');
    });
    return () => { alive = false; reel.current?.dispose(); reel.current = null; };
  }, [reduce]);

  useEffect(() => { reel.current?.pause(modalOpen); }, [modalOpen]);

  // scroll: copy drifts away, reel zooms
  useEffect(() => {
    if (reduce || !root.current) return;
    const ctx = gsap.context(() => {
      gsap.to('.stage', { y: () => innerHeight * 0.22, opacity: 0.1, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true } });
      ScrollTrigger.create({ trigger: root.current, start: 'top top', end: 'bottom top', onUpdate: (s) => reel.current?.setScroll(s.progress) });
    }, root);
    return () => ctx.revert();
  }, [reduce]);

  const p = PROJECTS.find((x) => x.id === CLIPS[cur].id)!;
  const title = 'Junior 3D Artist';
  let k = 0;
  return (
    <section ref={root} className="hero" aria-label="Introduction">
      <canvas ref={canvas} className={`reel-gl ${gl === 'on' ? 'on' : ''}`} aria-hidden="true" />
      {gl === 'off' && <video className="reel-fallback" src={asset(CLIPS[0].src)} poster={asset('musclesim-muscles.jpg')} muted loop playsInline autoPlay={!reduce} aria-hidden="true" />}
      <div className="hero-glow" aria-hidden="true" />
      <div className="wrap hero-in">
        <div className="stage">
          <p className="eyebrow fade" style={{ animationDelay: '.1s' }}>Portfolio</p>
          <h1 aria-label={title}>
            {title.split(' ').map((w, wi) => (
              <span className="word" key={wi} aria-hidden="true">
                {[...w].map((c) => <span className="ch" key={k} style={{ ['--i' as string]: k++ }}>{c}</span>)}
                {wi < 2 ? ' ' : ''}
              </span>
            ))}
          </h1>
          <p className="tag fade" style={{ animationDelay: '.85s' }}>{PROFILE.tagline}</p>
          <a ref={btn} className="btn-outline fade" style={{ animationDelay: '1s' }} href="#work">Explore works <Arrow dir="down" /></a>
        </div>
      </div>
      {gl === 'on' && CLIPS.length > 1 && (
        <div className="reel-ui fade" style={{ animationDelay: '1.3s' }}>
          <div className="reel-bars" role="group" aria-label="Showreel">
            {CLIPS.map((c, i) => {
              const pr = PROJECTS.find((x) => x.id === c.id)!;
              return (
                <button key={c.id} type="button" aria-label={`Show ${pr.title}`} className={i < cur ? 'done' : i === cur ? 'cur' : ''} onClick={() => reel.current?.goTo(i)}>
                  <i key={i === cur ? `c${tick}` : 'x'} style={{ animationDuration: `${DUR}ms`, animationPlayState: modalOpen ? 'paused' : 'running' }} />
                </button>
              );
            })}
          </div>
          <button type="button" className="reel-title" onClick={() => onOpen(p.id)} aria-label={`Open project: ${p.title}`}>
            <span className="n">{String(cur + 1).padStart(2, '0')}</span>{p.category.split(' ')[0]}<b>{p.title} <Arrow /></b>
          </button>
        </div>
      )}
    </section>
  );
}

/* ================= WORK CARD ================= */
function Card({ p, onOpen }: { p: Project; onOpen: (id: string) => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const vid = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current, v = vid.current;
    if (!el) return;
    const fine = finePointer() && !prefersReducedMotion();
    let io: IntersectionObserver | undefined;
    if (fine && v) { io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { v.preload = 'auto'; v.load(); io?.disconnect(); } }, { rootMargin: '400px' }); io.observe(el); }
    const enter = () => { v?.play().catch(() => {}); };
    const leave = () => { el.classList.remove('tilting'); el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); if (v) { v.pause(); v.currentTime = 0; } };
    let raf = 0;
    const move = (e: PointerEvent) => {
      if (!fine || raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const r = el.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        el.classList.add('tilting');
        el.style.setProperty('--rx', `${((0.5 - y) * 8).toFixed(2)}deg`); el.style.setProperty('--ry', `${((x - 0.5) * 10).toFixed(2)}deg`);
        el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`); el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
        el.style.setProperty('--mxn', x.toFixed(3)); el.style.setProperty('--myn', y.toFixed(3));
      });
    };
    el.addEventListener('pointerenter', enter); el.addEventListener('pointerleave', leave); el.addEventListener('pointermove', move);
    return () => { io?.disconnect(); cancelAnimationFrame(raf); el.removeEventListener('pointerenter', enter); el.removeEventListener('pointerleave', leave); el.removeEventListener('pointermove', move); };
  }, []);
  return (
    <button ref={ref} type="button" className={`card ${p.tallVideo && p.id === 'skeleton' ? 'contain' : ''}`} onClick={() => onOpen(p.id)} data-cursor="view" aria-label={`${p.title} — open project`}>
      <img src={asset(p.cover)} alt="" loading="lazy" decoding="async" />
      {p.loop && <video ref={vid} src={asset(p.loop)} muted loop playsInline preload="none" aria-hidden="true" />}
      <span className="info"><span className="cat">{p.category}{p.status ? ` · ${p.status}` : ''}</span><span className="t">{p.title}</span></span>
    </button>
  );
}

/* ================= WORK (horizontal on desktop) ================= */
function Work({ onOpen }: { onOpen: (id: string) => void }) {
  const [cat, setCat] = useState('All');
  const used = CATEGORIES.filter((c) => PROJECTS.some((p) => p.category === c));
  const list = useMemo(() => PROJECTS.filter((p) => cat === 'All' || p.category === cat), [cat]);
  const sec = useRef<HTMLElement>(null), pin = useRef<HTMLDivElement>(null), track = useRef<HTMLDivElement>(null), bar = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const mq = matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)');
    if (!mq.matches || prefersReducedMotion() || !pin.current || !track.current) return;
    const t = track.current;
    const dist = () => Math.max(0, t.scrollWidth - (innerWidth - t.getBoundingClientRect().left + (gsap.getProperty(t, 'x') as number)) + 40);
    sec.current?.classList.add('hs');
    const ctx = gsap.context(() => {
      gsap.to(t, {
        x: () => -dist(), ease: 'none',
        scrollTrigger: { trigger: pin.current, start: 'top top+=64', end: () => `+=${Math.max(1, dist())}`, pin: true, scrub: 0.5, invalidateOnRefresh: true,
          onUpdate: (s) => bar.current?.style.setProperty('--gp', s.progress.toFixed(3)) },
      });
    });
    return () => { ctx.revert(); sec.current?.classList.remove('hs'); };
  }, [cat]);

  const pick = (c: string) => {
    setCat(c);
    const top = (sec.current?.getBoundingClientRect().top ?? 0) + scrollY - 64;
    if (scrollY > top + 10) (getLenis() ? getLenis()!.scrollTo(top, { immediate: true }) : scrollTo(0, top));
  };
  return (
    <section ref={sec} id="work" className="sec work">
      <div ref={pin} className="pin">
        <div className="wrap">
          <div className="sec-head"><SplitText as="h2" text="Selected Work" /></div>
          <div className="filters" role="group" aria-label="Filter projects">
            {['All', ...used].map((c) => <button key={c} type="button" className={c === cat ? 'on' : ''} aria-pressed={c === cat} onClick={() => pick(c)}>{c}</button>)}
          </div>
          <div ref={track} className="grid" key={cat}>
            {list.map((p, i) => <Reveal key={p.id} className="gi" delay={(i % 3) * 80}><Card p={p} onOpen={onOpen} /></Reveal>)}
          </div>
          <div className="hs-meta" aria-hidden="true"><span>Scroll</span><i ref={bar} className="hs-track" /><span>{String(list.length).padStart(2, '0')} projects</span></div>
        </div>
      </div>
    </section>
  );
}

/* ================= MODAL ================= */
type Item = { type: 'video' | 'img' | 'compare' | 'model'; src: string; thumb: string; tag?: string };

function Modal({ p, onClose }: { p: Project; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null), track = useRef<HTMLDivElement>(null), thumbs = useRef<HTMLDivElement>(null);
  const [cur, setCur] = useState(0);
  const items = useMemo<Item[]>(() => {
    const it: Item[] = [];
    if (p.video) it.push({ type: 'video', src: p.video, thumb: p.cover, tag: 'Video' });
    if (p.model?.src) it.push({ type: 'model', src: p.model.src, thumb: p.model.poster || p.cover, tag: '3D' });
    if (p.compare) it.push({ type: 'compare', src: p.compare.after, thumb: p.compare.after, tag: 'Before / After' });
    p.renders.forEach((r) => it.push({ type: 'img', src: r, thumb: r }));
    return it;
  }, [p]);

  // lock page, make the rest inert, trap focus, restore focus on close
  useEffect(() => {
    const last = document.activeElement as HTMLElement | null;
    const behind = [...document.querySelectorAll<HTMLElement>('body > #root > :not(.modal)')];
    behind.forEach((el) => el.setAttribute('inert', ''));
    getLenis()?.stop(); document.documentElement.classList.add('modal-on');
    box.current?.querySelector<HTMLElement>('.m-close')?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); return; }
      const t = e.target as HTMLElement;
      if (e.key === 'Tab') {
        const f = [...box.current!.querySelectorAll<HTMLElement>('button,[href],input,video[controls],[tabindex]:not([tabindex="-1"])')].filter((x) => !(x as HTMLButtonElement).disabled && x.offsetParent !== null);
        if (!f.length) return;
        const a = document.activeElement;
        if (e.shiftKey && (a === f[0] || !box.current!.contains(a))) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && (a === f[f.length - 1] || !box.current!.contains(a))) { e.preventDefault(); f[0].focus(); }
        return;
      }
      if ((t as HTMLInputElement).type === 'range' || t.tagName === 'CANVAS') return;
      if (e.key === 'ArrowRight') go(curRef.current + 1);
      if (e.key === 'ArrowLeft') go(curRef.current - 1);
    };
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      behind.forEach((el) => el.removeAttribute('inert'));
      getLenis()?.start(); document.documentElement.classList.remove('modal-on');
      last?.focus({ preventScroll: true });
    };
  }, [onClose]); // eslint-disable-line react-hooks/exhaustive-deps

  const curRef = useRef(0); curRef.current = cur;
  const go = useCallback((i: number) => {
    const t = track.current; if (!t) return;
    i = Math.max(0, Math.min(items.length - 1, i));
    t.scrollTo({ left: t.clientWidth * i, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [items.length]);

  useEffect(() => {
    const t = track.current; if (!t) return;
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting && e.intersectionRatio > 0.6) setCur([...t.children].indexOf(e.target)); }), { root: t, threshold: [0.6] });
    [...t.children].forEach((c) => io.observe(c));
    return () => io.disconnect();
  }, [items]);

  useEffect(() => {
    // play only the active video, keep the active thumbnail in view
    track.current?.querySelectorAll('video').forEach((v, i, all) => {
      const slide = v.closest('.m-slide'); const idx = slide ? [...track.current!.children].indexOf(slide) : -1;
      if (idx === cur) { v.preload = 'auto'; v.play().catch(() => {}); } else v.pause();
      void all; void i;
    });
    const th = thumbs.current, b = th?.children[cur] as HTMLElement | undefined;
    if (th && b && th.scrollWidth > th.clientWidth) th.scrollTo({ left: b.offsetLeft - th.clientWidth / 2 + b.offsetWidth / 2, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [cur]);

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="m-title" onClick={(e) => { if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('m-inner')) onClose(); }}>
      <div ref={box} className="m-inner">
        <button className="m-close" type="button" onClick={onClose} aria-label="Close">×</button>
        <div className="m-gal">
          <button className="m-arrow prev" type="button" aria-label="Previous" disabled={cur === 0} onClick={() => go(cur - 1)}>‹</button>
          <div ref={track} className="m-track" tabIndex={0} aria-label="Project gallery">
            {items.map((it, i) => (
              <div className="m-slide" key={i}>
                {it.type === 'video' && <video src={asset(it.src)} poster={asset(p.cover)} muted loop playsInline controls preload="metadata" />}
                {it.type === 'img' && <img src={asset(it.src)} alt={`${p.title} — render`} loading="lazy" />}
                {it.type === 'compare' && p.compare && <Compare {...p.compare} />}
                {it.type === 'model' && p.model && <Suspense fallback={null}><ModelBlock src={p.model.src} poster={p.model.poster} /></Suspense>}
              </div>
            ))}
          </div>
          <button className="m-arrow next" type="button" aria-label="Next" disabled={cur === items.length - 1} onClick={() => go(cur + 1)}>›</button>
          {items.length > 1 && <div className="m-count" aria-live="polite">{cur + 1} / {items.length}</div>}
        </div>
        <div ref={thumbs} className="m-thumbs">
          {items.map((it, i) => (
            <button key={i} type="button" className={i === cur ? 'on' : ''} aria-current={i === cur || undefined} aria-label={`${it.tag || 'Image'} ${i + 1}`} onClick={() => go(i)}>
              <img src={asset(it.thumb)} alt="" loading="lazy" />{it.tag && <span className="tag">{it.tag}</span>}
            </button>
          ))}
        </div>
        <div className="m-body">
          <div>
            <div className="meta">{p.category}{p.year ? ` · ${p.year}` : ''}{p.status ? ` · ${p.status}` : ''}</div>
            <h3 id="m-title">{p.title}</h3>
            {p.concept.map((t, i) => <p key={i}>{t}</p>)}
          </div>
          <div className="m-side">
            <h4>Tools</h4>
            <div className="chips">{p.tools.map((t) => <span key={t}>{t}</span>)}</div>
            <h4>My role</h4>
            <p className="role">{p.contribution}</p>
            <h4>Pipeline</h4>
            <ol className="pipe">{p.stages.map((s) => <li key={s.key}><b>{s.label}</b><span>{s.tool}</span></li>)}</ol>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ================= ABOUT / TOOLKIT / CONTACT ================= */
function Stats() {
  const ref = useRef<HTMLDivElement>(null);
  const data = [
    { to: 2020, from: 2000, label: 'Freelance since' },
    { to: PROJECTS.length, from: 0, label: 'Featured projects' },
    { to: PROFILE.software.length, from: 0, label: 'Tools in my pipeline' },
  ];
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const nums = [...el.querySelectorAll<HTMLElement>('b')];
    if (prefersReducedMotion()) return;
    nums.forEach((n, i) => { n.textContent = String(data[i].from); });
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return; io.disconnect();
      nums.forEach((n, i) => { const o = { v: data[i].from }; gsap.to(o, { v: data[i].to, duration: 1.6, ease: 'power3.out', onUpdate: () => { n.textContent = String(Math.round(o.v)); } }); });
    }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={ref} className="stats">{data.map((d) => <div key={d.label}><b>{d.to}</b><span>{d.label}</span></div>)}</div>;
}

function About() {
  const img = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (prefersReducedMotion() || !img.current) return;
    const ctx = gsap.context(() => { gsap.fromTo('img', { yPercent: -6 }, { yPercent: 6, ease: 'none', scrollTrigger: { trigger: img.current, start: 'top bottom', end: 'bottom top', scrub: true } }); }, img);
    return () => ctx.revert();
  }, []);
  return (
    <section id="about" className="sec about-sec">
      <div className="wrap about">
        <Reveal className="about-img"><div ref={img} className="img-mask"><img src={asset('alessio.jpg')} alt="Portrait of Alessio Coppola" loading="lazy" /></div></Reveal>
        <div>
          <p className="eyebrow">About me</p>
          <SplitText as="h2" text="Hi, I'm Alessio." />
          <Reveal as="p" className="bio">I've loved video games since I was a kid, and I've always wanted to be on the other side of the screen, creating them. I'm a curious person who never stops learning: what I enjoy most is bringing to life something I imagined, and seeing it become part of a game or a film that people can enjoy.</Reveal>
          <Reveal as="p" className="bio">With 3D I create characters, creatures and props, taking care of every step from sculpting to texturing and the final render. My background in computer science and game development helps me understand how my work fits into a real project, and I'm now starting to explore environments too, to tell stories through entire worlds.</Reveal>
          <Stats />
        </div>
      </div>
    </section>
  );
}

function Toolkit() {
  const [tab, setTab] = useState(0);
  const cols = [
    { h: 'Software', items: PROFILE.software },
    { h: 'Skills', items: PROFILE.skills },
    { h: 'Background', items: [...PROFILE.background, `Based in ${PROFILE.location}`] },
  ];
  return (
    <section id="toolkit" className="sec">
      <div className="wrap">
        <div className="sec-head"><SplitText as="h2" text="Toolkit" /></div>
        <div className="tk-tabs" role="tablist" aria-label="Toolkit categories">
          {cols.map((c, i) => <button key={c.h} role="tab" type="button" aria-selected={tab === i} className={tab === i ? 'on' : ''} onClick={() => setTab(i)}>{c.h}</button>)}
        </div>
        <div className="cols">
          {cols.map((c, i) => (
            <Reveal key={c.h} className={`col ${tab === i ? 'tk-on' : ''}`} delay={i * 90}>
              <h4>{c.h}</h4><ul>{c.items.map((x) => <li key={x}>{x}</li>)}</ul>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function Contact() {
  const l = PROFILE.links;
  const m = useMagnetic<HTMLAnchorElement>();
  return (
    <section id="contact" className="sec contact">
      <div className="wrap">
        <p className="eyebrow">Get in touch</p>
        <SplitText as="h2" text="Have a character, creature or asset in mind?" />
        <Reveal as="p" className="sub">I'm open to junior studio positions, collaborations and commissions.</Reveal>
        <Reveal className="links">
          <a ref={m} className="btn" href={`mailto:${PROFILE.email}`}>{PROFILE.email} <Arrow dir="up-right" /></a>
          <span className="icons">
            <a className="ico" href={l.linkedin} target="_blank" rel="noopener" aria-label="LinkedIn" title="LinkedIn">{Icon.linkedin}</a>
            <a className="ico" href={l.artstation} target="_blank" rel="noopener" aria-label="ArtStation" title="ArtStation">{Icon.artstation}</a>
            <a className="ico" href={l.instagram} target="_blank" rel="noopener" aria-label="Instagram" title="Instagram">{Icon.instagram}</a>
          </span>
        </Reveal>
      </div>
    </section>
  );
}

function Marquee() {
  const run = (k: string) => PROFILE.software.flatMap((t, i) => [<span key={`${k}t${i}`}>{t}</span>, <i key={`${k}s${i}`}>✦</i>]);
  return <div className="marquee" aria-hidden="true"><div className="mq-track">{run('a')}{run('b')}</div></div>;
}

/* ================= PAGE ================= */
export default function OnePage() {
  const [open, setOpen] = useState<string | null>(null);
  const project = PROJECTS.find((p) => p.id === open) || null;
  const close = useCallback(() => setOpen(null), []);
  // deep link: #work/<id> opens a project
  useEffect(() => {
    const read = () => { const m = location.hash.match(/^#work\/(.+)$/); setOpen(m ? decodeURIComponent(m[1]) : null); };
    read(); addEventListener('hashchange', read); return () => removeEventListener('hashchange', read);
  }, []);
  const openP = useCallback((id: string) => { setOpen(id); history.replaceState(null, '', `#work/${id}`); }, []);
  const closeP = useCallback(() => { close(); history.replaceState(null, '', location.pathname + location.search); }, [close]);
  return (
    <>
      <main id="main" tabIndex={-1}>
        <Hero onOpen={openP} modalOpen={!!project} />
        <Work onOpen={openP} />
        <Marquee />
        <About />
        <Toolkit />
        <Contact />
      </main>
      {project && <Modal p={project} onClose={closeP} />}
    </>
  );
}
