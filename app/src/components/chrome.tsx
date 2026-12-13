import { useEffect, useRef, useState } from 'react';
import { finePointer, prefersReducedMotion } from '../lib/motion';
import { PROFILE } from '../data/projects';

export function Nav() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(scrollY > 24);
    on();
    addEventListener('scroll', on, { passive: true });
    return () => removeEventListener('scroll', on);
  }, []);
  return (
    <header className={`nav ${scrolled ? 'scrolled' : ''}`}>
      <a className="skip" href="#work">Skip to projects</a>
      <nav className="wrap nav-in" aria-label="Main">
        <a className="brand" href="#top" aria-label="Alessio Coppola — back to top">Alessio Coppola</a>
        <ul>
          <li><a href="#work">Work</a></li>
          <li><a href="#about">About</a></li>
          <li><a href="#contact">Contact</a></li>
        </ul>
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer-in"><span>© {new Date().getFullYear()} {PROFILE.name}</span><span>All artwork is my own.</span></div>
    </footer>
  );
}

/** Ring that follows the mouse; grows on links, shows "View" on project cards. */
export function Cursor() {
  const ring = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!finePointer() || prefersReducedMotion()) return;
    document.documentElement.classList.add('has-cursor');
    let mx = -100, my = -100, rx = -100, ry = -100, raf = 0;
    const loop = () => {
      rx += (mx - rx) * 0.18; ry += (my - ry) * 0.18;
      ring.current?.style.setProperty('transform', `translate3d(${rx}px,${ry}px,0)`);
      raf = Math.abs(mx - rx) + Math.abs(my - ry) > 0.3 ? requestAnimationFrame(loop) : 0;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      mx = e.clientX; my = e.clientY;
      dot.current?.style.setProperty('transform', `translate3d(${mx}px,${my}px,0)`);
      const t = (e.target as Element).closest?.('[data-cursor],a,button,input,[role=tab]');
      const mode = t?.getAttribute('data-cursor') || (t ? 'link' : '');
      if (ring.current) { ring.current.dataset.mode = mode; ring.current.classList.remove('hide'); }
      dot.current?.classList.remove('hide');
      if (!raf) raf = requestAnimationFrame(loop);
    };
    const leave = () => { ring.current?.classList.add('hide'); dot.current?.classList.add('hide'); };
    addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerleave', leave);
    const rescan = () => { const el = document.elementFromPoint(mx, my); const t = el?.closest?.('[data-cursor],a,button,input,[role=tab]'); if (ring.current) ring.current.dataset.mode = t?.getAttribute('data-cursor') || (t ? 'link' : ''); };
    addEventListener('scroll', rescan, { passive: true });
    return () => { removeEventListener('scroll', rescan); removeEventListener('pointermove', move); document.removeEventListener('pointerleave', leave); cancelAnimationFrame(raf); document.documentElement.classList.remove('has-cursor'); };
  }, []);
  return (
    <>
      <div ref={ring} className="cur-ring hide" aria-hidden="true"><span>View</span><span>Drag</span></div>
      <div ref={dot} className="cur-dot hide" aria-hidden="true" />
    </>
  );
}
