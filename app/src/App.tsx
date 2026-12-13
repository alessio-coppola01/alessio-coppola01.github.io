import { useEffect, useLayoutEffect, useRef } from 'react';
import { useRoute, type Route } from './lib/router';
import { ScrollTrigger, scrollToTop, useReducedMotion, useSmoothScroll } from './lib/motion';
import { Cursor, Footer, Nav } from './components/chrome';
import { About, Contact, Home, NotFound, ProjectPage, Works } from './pages/pages';
import { PROFILE } from './data/projects';

declare global {
  interface Window { goatcounter?: { count?: (o: { path: string; title?: string }) => void; no_onload?: boolean } }
}

function page(r: Route) {
  switch (r.name) {
    case 'home': return <Home />;
    case 'works': return <Works />;
    case 'project': return <ProjectPage id={r.id} />;
    case 'about': return <About />;
    case 'contact': return <Contact />;
    default: return <NotFound />;
  }
}

const key = (r: Route) => (r.name === 'project' ? `p-${r.id}` : r.name);

export default function App() {
  const route = useRoute();
  const reduce = useReducedMotion();
  const first = useRef(true);
  useSmoothScroll(!reduce);

  // new page: back to top, refresh scroll-driven animations, count the view
  useLayoutEffect(() => {
    scrollToTop(true);
    requestAnimationFrame(() => ScrollTrigger.refresh());
    if (!first.current) document.getElementById('main')?.focus({ preventScroll: true });
    first.current = false;
    const path = location.hash.replace(/^#/, '') || '/';
    window.goatcounter?.count?.({ path, title: document.title });
  }, [key(route)]); // eslint-disable-line react-hooks/exhaustive-deps

  // analytics (GoatCounter), loaded after the page; SPA views are counted manually above
  useEffect(() => {
    if (!PROFILE.goatcounter || location.hostname !== 'alessio-coppola01.github.io' || location.pathname.startsWith('/anteprima')) return;
    window.goatcounter = { no_onload: true };
    const s = document.createElement('script');
    s.async = true;
    s.dataset.goatcounter = `https://${PROFILE.goatcounter}.goatcounter.com/count`;
    s.src = 'https://gc.zgo.at/count.js';
    s.onload = () => window.goatcounter?.count?.({ path: location.hash.replace(/^#/, '') || '/', title: document.title });
    document.body.appendChild(s);
  }, []);

  return (
    <>
      <Nav route={route} />
      <main id="main" tabIndex={-1} key={key(route)} className="page-enter">
        {page(route)}
      </main>
      <Footer />
      <Cursor />
      <div className="atmo" aria-hidden="true" />
    </>
  );
}
