import { useEffect, useState } from 'react';

/* Tiny hash router: works on GitHub Pages without server rewrites.
   Routes: #/  #/works  #/work/<id>  #/about  #/contact */
export type Route =
  | { name: 'home' }
  | { name: 'works' }
  | { name: 'project'; id: string }
  | { name: 'about' }
  | { name: 'contact' };

export function parse(hash: string): Route {
  const h = hash.replace(/^#\/?/, '');
  const [a, b] = h.split('/');
  if (a === 'works') return { name: 'works' };
  if (a === 'work' && b) return { name: 'project', id: decodeURIComponent(b) };
  if (a === 'about') return { name: 'about' };
  if (a === 'contact') return { name: 'contact' };
  return { name: 'home' };
}

export const href = {
  home: '#/',
  works: '#/works',
  about: '#/about',
  contact: '#/contact',
  project: (id: string) => `#/work/${encodeURIComponent(id)}`,
};

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parse(location.hash));
  useEffect(() => {
    const on = () => setRoute(parse(location.hash));
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return route;
}
