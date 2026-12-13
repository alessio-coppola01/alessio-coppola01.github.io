import { useEffect, useMemo, useRef, useState } from 'react';
import { asset, CATEGORIES, PROFILE, PROJECTS, type Project } from '../data/projects';
import { href } from '../lib/router';
import { gsap, prefersReducedMotion } from '../lib/motion';
import { Arrow, Reveal, SplitText, useMagnetic } from '../components/ui';
import { Compare, Hero, Marquee, ModelBlock, WorkCard } from '../components/sections';
import { Socials } from '../components/chrome';

/* ================= HOME ================= */
export function Home() {
  const featured = PROJECTS.slice(0, 3);
  const pin = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);

  // desktop: horizontal "selected works" strip pinned while scrolling
  useEffect(() => {
    const mq = matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)');
    if (!mq.matches || prefersReducedMotion() || !pin.current || !track.current) return;
    pin.current.classList.add('hw-pinned');
    const ctx = gsap.context(() => {
      const t = track.current!;
      const dist = () => Math.max(0, t.scrollWidth - window.innerWidth + 80);
      gsap.to(t, {
        x: () => -dist(), ease: 'none',
        scrollTrigger: { trigger: pin.current, start: 'top top+=64', end: () => `+=${dist()}`, pin: true, scrub: 0.6, invalidateOnRefresh: true },
      });
    });
    return () => { ctx.revert(); pin.current?.classList.remove('hw-pinned'); };
  }, []);

  return (
    <>
      <Hero />
      <section className="sec home-works" aria-labelledby="sw">
        <div ref={pin} className="hw-pin">
          <div className="wrap sec-head">
            <p className="eyebrow">Selected works</p>
            <SplitText as="h2" text="Characters, creatures and props." className="display" />
            <a className="link-more" href={href.works}>All projects <Arrow /></a>
          </div>
          <div className="hw-viewport">
            <div ref={track} className="hw-track">
              {featured.map((p, i) => <WorkCard key={p.id} p={p} size="lg" index={i} />)}
              <a className="card more" href={href.works} data-cursor="view">
                <span className="more-n">+{PROJECTS.length - featured.length}</span>
                <span className="more-t">See all works <Arrow /></span>
              </a>
            </div>
          </div>
        </div>
      </section>

      <Marquee items={PROFILE.software} />

      <section className="sec intro">
        <div className="wrap intro-grid">
          <Reveal className="intro-img"><img src={asset('alessio.jpg')} alt="Portrait of Alessio Coppola" loading="lazy" /></Reveal>
          <div>
            <p className="eyebrow">About</p>
            <SplitText as="h2" text="Hi, I'm Alessio." className="display" />
            <Reveal as="p" className="lead">
              I've loved video games since I was a kid, and I've always wanted to be on the other side of the screen, creating them. I'm a junior 3D artist focused on characters, creatures and props — sculpting, retopology, UVs, texturing and rendering — and I'm growing towards technical art and Unreal Engine.
            </Reveal>
            <Reveal><a className="link-more" href={href.about}>More about me <Arrow /></a></Reveal>
          </div>
        </div>
      </section>

      <CTA />
    </>
  );
}

function CTA() {
  const b = useMagnetic<HTMLAnchorElement>();
  return (
    <section className="sec cta">
      <div className="wrap cta-in">
        <p className="eyebrow">Open to junior roles</p>
        <SplitText as="h2" text="Have a character, creature or asset in mind?" className="display xl" />
        <Reveal className="cta-row">
          <a ref={b} className="btn primary" href={`mailto:${PROFILE.email}`}>{PROFILE.email} <Arrow dir="up-right" /></a>
          <Socials />
        </Reveal>
      </div>
    </section>
  );
}

/* ================= WORKS ================= */
export function Works() {
  const [cat, setCat] = useState<string>('All');
  const used = CATEGORIES.filter((c) => PROJECTS.some((p) => p.category === c));
  const list = useMemo(() => PROJECTS.filter((p) => cat === 'All' || p.category === cat), [cat]);
  return (
    <>
      <section className="page-head">
        <div className="wrap">
          <p className="eyebrow">Works · {PROJECTS.length} projects</p>
          <SplitText as="h1" text="Selected work" className="display xxl" />
          <div className="filters" role="group" aria-label="Filter projects">
            {['All', ...used].map((c) => (
              <button key={c} type="button" className={c === cat ? 'on' : ''} aria-pressed={c === cat} onClick={() => setCat(c)}>{c}</button>
            ))}
          </div>
        </div>
      </section>
      <section className="sec works-grid-sec">
        <div className="wrap works-grid" key={cat}>
          {list.map((p, i) => (
            <Reveal key={p.id} className={`wg-item ${i === 0 ? 'wide' : ''}`} delay={(i % 2) * 90}>
              <WorkCard p={p} size={i === 0 ? 'lg' : 'md'} index={PROJECTS.indexOf(p)} />
            </Reveal>
          ))}
        </div>
      </section>
      <CTA />
    </>
  );
}

/* ================= PROJECT ================= */
export function ProjectPage({ id }: { id: string }) {
  const idx = PROJECTS.findIndex((p) => p.id === id);
  const p = PROJECTS[idx];
  const vidRef = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (p) document.title = `${p.title} — Alessio Coppola`; return () => { document.title = 'Alessio Coppola — Junior 3D Artist'; }; }, [p]);
  if (!p) return <NotFound />;
  const next: Project = PROJECTS[(idx + 1) % PROJECTS.length];
  const withImages = p.stages.filter((s) => s.images?.length);
  return (
    <article className="project">
      <header className="p-hero">
        <div className="wrap">
          <a className="back" href={href.works}><Arrow dir="left" /> All works</a>
          <p className="eyebrow">{p.category}{p.year ? ` · ${p.year}` : ''}{p.status ? ` · ${p.status}` : ''}</p>
          <SplitText as="h1" text={p.title} className="display xxl" />
        </div>
        <div className="wrap p-media">
          {p.video ? (
            <video ref={vidRef} className={p.tallVideo ? 'tall' : ''} src={asset(p.video)} poster={asset(p.cover)} muted loop playsInline autoPlay={!prefersReducedMotion()} controls preload="metadata" />
          ) : (
            <img src={asset(p.cover)} alt={`${p.title} — final render`} />
          )}
        </div>
      </header>

      <section className="sec p-overview">
        <div className="wrap p-grid">
          <div>
            <p className="eyebrow">Concept</p>
            {p.concept.map((t, i) => <Reveal as="p" className={i === 0 ? 'lead' : 'body'} key={i}>{t}</Reveal>)}
          </div>
          <aside className="p-facts">
            <dl>
              <div><dt>Role</dt><dd>{p.contribution}</dd></div>
              <div><dt>Software</dt><dd className="chips">{p.tools.map((t) => <span key={t}>{t}</span>)}</dd></div>
              <div><dt>Category</dt><dd>{p.category}</dd></div>
            </dl>
          </aside>
        </div>
      </section>

      <section className="sec p-renders" aria-label="Final renders">
        <div className="wrap">
          <p className="eyebrow">Final renders</p>
          <div className="renders">
            {p.renders.map((r, i) => (
              <Reveal key={r} className={`render ${i === 0 ? 'wide' : ''}`}><img src={asset(r)} alt={`${p.title} — render ${i + 1}`} loading="lazy" decoding="async" /></Reveal>
            ))}
          </div>
        </div>
      </section>

      {p.compare && (
        <section className="sec"><div className="wrap"><p className="eyebrow">Before / after</p><Compare {...p.compare} /></div></section>
      )}

      {p.model?.src && (
        <section className="sec"><div className="wrap"><p className="eyebrow">Interactive 3D</p><ModelBlock src={p.model.src} poster={p.model.poster} /></div></section>
      )}

      <section className="sec p-breakdown" aria-label="Technical breakdown">
        <div className="wrap">
          <p className="eyebrow">Process & technical breakdown</p>
          <ol className="stages">
            {p.stages.map((s, i) => (
              <Reveal as="li" key={s.key} className="stage-row" delay={i * 60}>
                <span className="st-n">{String(i + 1).padStart(2, '0')}</span>
                <div className="st-main">
                  <h3>{s.label}</h3>
                  <p>{s.note}</p>
                  {s.images?.length ? (
                    <div className="st-imgs">{s.images.map((im) => <img key={im} src={asset(im)} alt={`${p.title} — ${s.label}`} loading="lazy" />)}</div>
                  ) : null}
                </div>
                <span className="st-tool">{s.tool}</span>
              </Reveal>
            ))}
          </ol>
          {withImages.length === 0 && (
            <p className="note">Process screenshots (sculpt, wireframe, UVs, texture sets) for this project are being prepared and will be added here.</p>
          )}
        </div>
      </section>

      <a className="next" href={href.project(next.id)} data-cursor="view">
        <div className="wrap next-in">
          <span className="eyebrow">Next project</span>
          <span className="next-t">{next.title} <Arrow /></span>
        </div>
        <img src={asset(next.cover)} alt="" loading="lazy" />
      </a>
    </article>
  );
}

/* ================= ABOUT ================= */
const JOURNEY = [
  { y: '2015–2018', t: 'Game server development', d: 'Built and scripted multiplayer game servers — my first contact with how games work behind the scenes.' },
  { y: '2020', t: 'Freelance 3D', d: 'Started taking small 3D commissions alongside my studies.' },
  { y: '2024', t: 'Diploma in IT & Telecommunications', d: 'Technical school background in computer science.' },
  { y: '2025', t: "Vor'Kthaal & Eldrak", d: 'Full character pipeline: sculpt, retopology, UVs, texturing, rendering.' },
  { y: '2026', t: 'Houdini muscle & skin simulation', d: 'Exploring technical art: layered anatomy and soft-tissue simulation.' },
  { y: 'Next', t: 'Environments & Unreal Engine', d: 'Telling stories through whole worlds, not only characters.' },
];

export function About() {
  return (
    <>
      <section className="page-head">
        <div className="wrap about-head">
          <div>
            <p className="eyebrow">About</p>
            <SplitText as="h1" text="Hi, I'm Alessio." className="display xxl" />
            <Reveal as="p" className="lead">
              I've loved video games since I was a kid, and I've always wanted to be on the other side of the screen, creating them. I'm a curious person who never stops learning: what I enjoy most is bringing to life something I imagined, and seeing it become part of a game or a film that people can enjoy.
            </Reveal>
            <Reveal as="p" className="body">
              I'm a junior 3D artist. I create characters, creatures and props and take care of every step, from sculpting to retopology, UVs, texturing and the final render. My background in computer science and game development helps me understand how my work fits into a real project, and it's why I'm drawn to technical art.
            </Reveal>
          </div>
          <Reveal className="about-img"><img src={asset('alessio.jpg')} alt="Portrait of Alessio Coppola" /></Reveal>
        </div>
      </section>

      <section className="sec">
        <div className="wrap cols3">
          <Reveal><h2 className="h-sm">Software</h2><ul className="list">{PROFILE.software.map((s) => <li key={s}>{s}</li>)}</ul></Reveal>
          <Reveal delay={80}><h2 className="h-sm">Skills</h2><ul className="list">{PROFILE.skills.map((s) => <li key={s}>{s}</li>)}</ul></Reveal>
          <Reveal delay={160}><h2 className="h-sm">Interests</h2><ul className="list">{PROFILE.interests.map((s) => <li key={s}>{s}</li>)}</ul></Reveal>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <p className="eyebrow">Learning journey</p>
          <ol className="journey">
            {JOURNEY.map((j, i) => (
              <Reveal as="li" key={j.y} delay={i * 60}>
                <span className="j-y">{j.y}</span>
                <div><h3>{j.t}</h3><p>{j.d}</p></div>
              </Reveal>
            ))}
          </ol>
          <Reveal className="bg-list"><ul className="inline">{PROFILE.background.map((b) => <li key={b}>{b}</li>)}<li>Based in {PROFILE.location}</li></ul></Reveal>
        </div>
      </section>
      <CTA />
    </>
  );
}

/* ================= CONTACT ================= */
export function Contact() {
  const b = useMagnetic<HTMLAnchorElement>();
  return (
    <section className="page-head contact-page">
      <div className="wrap">
        <p className="eyebrow">Contact</p>
        <SplitText as="h1" text="Let's create something." className="display xxl" />
        <Reveal as="p" className="lead">I'm a junior 3D artist open to studio positions, internships, collaborations and commissions. The fastest way to reach me is email.</Reveal>
        <Reveal className="contact-row">
          <a ref={b} className="btn primary big" href={`mailto:${PROFILE.email}`}>{PROFILE.email} <Arrow dir="up-right" /></a>
        </Reveal>
        <Reveal>
          <dl className="contact-list">
            <div><dt>LinkedIn</dt><dd><a href={PROFILE.links.linkedin} target="_blank" rel="noopener">Alessio Coppola <Arrow dir="up-right" /></a></dd></div>
            <div><dt>ArtStation</dt><dd><a href={PROFILE.links.artstation} target="_blank" rel="noopener">vireon_lab <Arrow dir="up-right" /></a></dd></div>
            <div><dt>Instagram</dt><dd><a href={PROFILE.links.instagram} target="_blank" rel="noopener">@vireon.lab <Arrow dir="up-right" /></a></dd></div>
            <div><dt>Based in</dt><dd>{PROFILE.location}</dd></div>
          </dl>
        </Reveal>
      </div>
    </section>
  );
}

export function NotFound() {
  return (
    <section className="page-head"><div className="wrap">
      <p className="eyebrow">404</p><h1 className="display xxl">Page not found</h1>
      <p className="lead"><a className="link-more" href={href.home}>Back to home <Arrow /></a></p>
    </div></section>
  );
}
