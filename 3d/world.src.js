// Stylized floating-island world, rendered behind the portfolio.
// Alessio's island model floats in a night sky with fireflies; small props (desk, mailbox) live in the sections.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Fog, Group, Mesh, Points, SphereGeometry, BufferGeometry,
  Float32BufferAttribute, ShaderMaterial, HemisphereLight, DirectionalLight, BackSide, AdditiveBlending,
  Vector3, MathUtils, SRGBColorSpace, Box3, FileLoader, Texture, DataTexture, LinearFilter,
  LinearMipmapLinearFilter, BufferAttribute, BoxGeometry, MeshStandardMaterial
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// the loading screen stays up until everything here is ready. It listens to: engine → single pieces (world-part) → island → gpu → ready
const stage = (n) => dispatchEvent(new Event('world-' + n));
stage('engine');
const canvas = document.getElementById('world');
const narrow = () => innerWidth < 760;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

let renderer;
try {
  renderer = new WebGLRenderer({ canvas, antialias: !narrow(), alpha: false, powerPreference: 'high-performance' });
} catch (e) { document.documentElement.classList.add('no-world'); dispatchEvent(new Event('world-ready')); throw e; }
document.documentElement.classList.remove('no-world');   // arrived late, after the page had opened with the still picture
renderer.outputColorSpace = SRGBColorSpace;
renderer.setClearColor(0x07110f);

const scene = new Scene();
scene.fog = new Fog(0x0b1d1c, 22, 60);
const night = new Color(0x0b1d1c), haze = new Color(0x26382f);   // far away the island takes the colour of the air
const camera = new PerspectiveCamera(40, 1, 0.1, 900);

/* ---------- helpers ---------- */
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const R = (a, b) => a + rnd() * (b - a);
const C = (h) => new Color(h);

/* ---------- sky ---------- */
const sky = new Mesh(new SphereGeometry(90, 32, 16), new ShaderMaterial({
  side: BackSide, depthWrite: false, fog: false,
  uniforms: { uTime: { value: 0 }, uHush: { value: 0 } },
  vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `varying vec3 vP; uniform float uTime; uniform float uHush;
    void main(){
      float h = vP.y;
      vec3 top = vec3(.02,.045,.07), mid = vec3(.04,.11,.12), low = vec3(.07,.15,.14);
      vec3 col = mix(mid, top, smoothstep(.0,.55,h));
      col = mix(low, col, smoothstep(-.18,.12,h));
      // warm glow low behind the island
      float g = pow(max(0., dot(normalize(vP), normalize(vec3(-.35,.05,-1.)))), 6.);
      col += vec3(.55,.38,.18) * g * .28;
      // a few soft stars
      vec3 g3 = vP * 140., q = floor(g3);
      float s = fract(sin(dot(q, vec3(12.9,78.2,37.7))) * 43758.5);
      float dot_ = 1. - smoothstep(.08, .3, length(fract(g3) - .5));   // round soft point, not a square cell
      col += step(.9965, s) * dot_ * smoothstep(.05,.4,h) * (.5 + .5*sin(uTime*1.5 + s*60.)) * .7;
      gl_FragColor = vec4(col * (1. - .3 * uHush),1.);
    }`
}));
sky.renderOrder = -1; scene.add(sky);               // always the first thing drawn: the island may go further than the sky


/* ---------- lights ---------- */
scene.add(new HemisphereLight(0x9fd6c4, 0x2a1a2c, 1.25));
const sun = new DirectionalLight(0xffd59a, 2.4); sun.position.set(-6, 9, 5); scene.add(sun);
const rim = new DirectionalLight(0x7dffb4, 1.9); rim.position.set(5, 3, -8); scene.add(rim);

/* ---------- island (Alessio's model) ---------- */
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const MODELS = new URL('models/', import.meta.url).href;
const world = new Group(); scene.add(world);
const isle = new Group(); world.add(isle);
const isleMid = new Vector3(); let isleTall = 10;   // its centre and height
let isleIn = -1;                                   // time the island appeared (pop-in)
// the island arrives in pieces, one after the other, so each rune of the loading screen is one real piece:
// shape → colour + roughness → relief (normal map); the textures are applied to the shape as they land
const part = (k, p) => dispatchEvent(new CustomEvent('world-part', { detail: { k, p } }));
// on phones the island is about 700 pixels wide: the 1K copy of its textures is enough, a fifth less to download and a quarter of the graphics memory
const PHONE = Math.min(screen.width, screen.height) < 700;
const SIZE = { shape: 820600, color: PHONE ? 201112 : 356514, rough: PHONE ? 47232 : 123274, normal: PHONE ? 549546 : 1270510, post: 159244, desk: 533444 };   // bytes, used when the server sends no length
let alive = performance.now();                                  // last time any byte arrived
const prog = (k) => (e) => { alive = performance.now(); part(k, Math.min(.98, e.loaded / (e.total || SIZE[k]))); };   // the last bit when the piece is really usable
// phones lose the network for a moment all the time: a file that fails, or a line that goes silent for 7 seconds, is asked for again (three tries)
const fetched = async (ld, file, k) => {
  for (let n = 0; ; n++) {
    let dog = 0; const t0 = performance.now();
    try {
      return await Promise.race([ld.loadAsync(MODELS + file + (n ? '?again=' + n : ''), prog(k)),
        new Promise((ok, ko) => { dog = setInterval(() => { if (!document.hidden && performance.now() - Math.max(alive, t0) > 7000) ko(new Error('silent')); }, 500); })]);
    } catch (e) { if (n > 1) throw e; await new Promise((ok) => setTimeout(ok, 700 * (n + 1))); } finally { clearInterval(dog); }
  }
};
const fileLoader = new FileLoader(); fileLoader.setResponseType('blob');
// Samsung Internet's dark mode takes about 30% of the light from every picture it decodes, also from those that go to WebGL: the relief
// and roughness maps come out wrong and the tree looks like polished metal, or dull. The page cannot switch it off, but it can see it:
// each texture is read back from the GPU and its average compared with the one of the file. If a browser changed it, the file is decoded
// here instead (webp/, a small copy of libwebp) and sent as plain numbers, which no dark mode can touch. Other browsers never load it
const bitmaps = 'createImageBitmap' in window && /Chrom(e|ium)\//.test(navigator.userAgent);
const viaImg = (b) => new Promise((ok) => {
  const img = new Image(), url = URL.createObjectURL(b);
  img.onload = () => { URL.revokeObjectURL(url); ok(img); };
  img.onerror = () => { URL.revokeObjectURL(url); ok(null); };
  img.src = url;
});
// average colour of each file, as the GPU gives it (1×1 mipmap)
const AVG = { color: [72, 110, 66], rough: [254, 130, 0], normal: [126, 128, 228], mailbox0: [99, 74, 56], desk0: [123, 90, 70], desk1: [128, 128, 242], desk2: [254, 154, 7] };
function average(rd, t) {
  rd.initTexture(t);
  const gl = rd.getContext(), fb = gl.createFramebuffer(), px = new Uint8Array(4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, rd.properties.get(t).__webglTexture, Math.floor(Math.log2(Math.max(t.image.width, t.image.height))));
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  if (ok) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); rd.state.reset();
  return ok ? px : null;
}
// it works in its own thread, so the runes keep moving meanwhile; if threads are not available it runs here
const DECODER = new URL('./webp/webp.min.js?v=2', import.meta.url).href;
let hand = null, asked = 0; const waiting = new Map();
function pixels(buf) {                                          // → { data, width, height }
  if (hand === null) try {
    hand = new Worker(DECODER, { type: 'module' });
    hand.onmessage = ({ data: m }) => { const q = waiting.get(m.id); waiting.delete(m.id); if (q) m.data ? q.ok(m) : q.ko(new Error('webp')); };
    hand.onerror = () => { hand = false; waiting.forEach((q) => q.ko(new Error('worker'))); waiting.clear(); };
  } catch (e) { hand = false; }
  const here = async () => (await import(DECODER)).default(buf);
  if (!hand) return here();
  return new Promise((ok, ko) => { waiting.set(++asked, { ok, ko }); hand.postMessage({ id: asked, buf }); }).catch(here);
}
const numbers = async (buf, like) => {                          // a texture made of plain numbers, set up like another one
  const p = await pixels(buf), d = new DataTexture(p.data, p.width, p.height);
  if (like) { d.colorSpace = like.colorSpace; d.wrapS = like.wrapS; d.wrapT = like.wrapT; d.channel = like.channel; d.anisotropy = like.anisotropy; }
  d.magFilter = LinearFilter; d.minFilter = LinearMipmapLinearFilter; d.generateMipmaps = true; d.flipY = false; d.needsUpdate = true;
  d.onUpdate = () => { d.source.data = { data: null, width: p.width, height: p.height }; d.onUpdate = null; };   // once on the GPU, free the 16 MB
  return d;
};
// gives back the texture itself when it is right, otherwise the same one rebuilt from the file's own pixels (null if that fails)
async function honest(rd, t, key, bytes) {
  let a = null; try { a = average(rd, t); } catch (e) { /* cannot tell: keep it */ }
  const ref = AVG[key];
  if (!a || !ref || ref.every((c, i) => Math.abs(c - a[i]) < 8 + c * .09)) return t;
  try {
    const d = await numbers(await bytes(), t); rd.initTexture(d); t.dispose(); return d;
  } catch (e) { return key === 'normal' || key === 'rough' ? null : t; }   // a matte tree is better than a shiny one
}
const tex = async (k, space) => {
  let t = null;
  try {
    const b = await fetched(fileLoader, 'island-' + k + (PHONE ? '-1k' : '') + '.webp', k);
    if (await dark) try { t = await numbers(await b.arrayBuffer(), { colorSpace: space || '', wrapS: 1001, wrapT: 1001, channel: 0, anisotropy: 1 }); } catch (e) { /* the usual way */ }
    if (!t) {
      let pic = null;
      if (bitmaps) try { pic = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch (e) { /* use the <img> */ }
      pic = pic || await viaImg(b);
      if (pic) { t = new Texture(pic); t.flipY = false; if (space) t.colorSpace = space; t.needsUpdate = true; t = await honest(renderer, t, k, () => b.arrayBuffer()); }
    }
    if (t) renderer.initTexture(t);
  } catch (e) { /* the island goes on without this piece */ }
  part(k, 1); return t;
};
// the same check for the textures packed inside a model
async function honestModel(rd, g, name) {
  const jobs = [], js = g.parser.json;
  g.scene.traverse((o) => { if (o.isMesh) for (const s of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) {
    const m = o.material, t = m[s], as = t && g.parser.associations.get(t); if (!as) continue;
    const d = js.textures[as.textures], n = d.source ?? d.extensions?.EXT_texture_webp?.source, im = js.images[n];
    if (im && im.mimeType === 'image/webp') jobs.push([m, s, t, name + n, () => g.parser.getDependency('bufferView', im.bufferView)]);
  } });
  const done = new Map();
  for (const [m, s, t, key, bytes] of jobs) { if (!done.has(t)) done.set(t, await honest(rd, t, key, bytes)); m[s] = done.get(t); m.needsUpdate = true; }
}
/* ---------- pictures in forced dark modes ---------- */
// the same dark mode shows every <img> about 30% darker, the artworks included. One small test (the portrait, read through the GPU, against
// the light its file has) tells when it happens; then each picture gets back exactly what was taken, with a style rule for its file, so it is
// already right when it appears. All of it happens behind the loading screen; everywhere else it ends at the test
const lift = document.createElement('style'); lift.dataset.lift = ''; document.head.append(lift);
let dark = Promise.resolve(false);                              // is this browser changing the pictures?
let lit = Promise.resolve();                                    // the pictures of the page are right
if (bitmaps) {
  const gl = renderer.getContext(), PORTRAIT = 231.3, root = document.documentElement;
  const light = (src) => {                                      // average light of an <img> or of raw pixels, read from a small mipmap
    const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height, lv = Math.max(0, Math.floor(Math.log2(Math.max(w, h))) - 3);
    const mw = Math.max(1, w >> lv), mh = Math.max(1, h >> lv), px = new Uint8Array(mw * mh * 4), tx = gl.createTexture(), fb = gl.createFramebuffer();
    renderer.state.reset(); gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    if (src.data) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(src.data.buffer, src.data.byteOffset, src.data.byteLength));
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx, lv);
    gl.readPixels(0, 0, mw, mh, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteTexture(tx);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); renderer.state.reset();
    let s = 0; for (let i = 0; i < px.length; i += 4) s += px[i] + px[i + 1] + px[i + 2];
    return s / (mw * mh);
  };
  const get = async (src, n = 0) => { const i = new Image(); i.src = src; try { await i.decode(); return i; } catch (e) { if (n > 1) throw e; await new Promise((ok) => setTimeout(ok, 700)); return get(src, n + 1); } };
  const rules = new Map();                                      // file → its rule
  const right = async (src, usual) => {
    if (rules.has(src)) return; rules.set(src, '');
    let k = usual;                                              // share of light left: 1 untouched, .7 dimmed. If it cannot be measured: like the portrait
    try {
      const [img, raw] = await Promise.all([get(src), fetch(src).then((a) => a.arrayBuffer()).then(pixels)]), full = light(raw);
      if (full >= 2) k = light(img) / full;
      if (Math.abs(k - usual) < .09) k = usual;                  // very dark pictures measure a little low
    } catch (e) { /* keep the usual one */ }
    const b = k > .92 || k < .4 ? '' : `brightness(${(1 / k).toFixed(3)})`, at = `img[src="${src}"]`;
    rules.set(src, `${at}{filter:${b || 'none'}}.about ${at}{filter:grayscale(1) ${b}}`);
  };
  const write = () => { lift.textContent = [...rules.values()].join(''); };
  let probe = null;
  const measure = async () => { try { probe = probe || await get('alessio.webp'); const k = light(probe) / PORTRAIT; return k < .92 && k > .4 ? k : 1; } catch (e) { return 1; } };
  const check = async (first) => {
    const usual = await first, on = usual < 1; root.classList.toggle('dimmed', on); lift.disabled = !on; if (!on) return;
    await Promise.all([...document.querySelectorAll('main img')].map((i) => right(i.getAttribute('src'), usual))); write();
  };
  const k = measure(); dark = k.then((v) => v < 1); lit = check(k).catch(() => {});
  // dark mode switched on or off while the page is open
  const again = () => setTimeout(() => check(measure()).catch(() => {}), 300);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', again);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) again(); });
}
lit.then(() => part('light', 1));
// every file starts now, side by side
const pieces = { color: tex('color', SRGBColorSpace), rough: tex('rough'), normal: tex('normal') };
// no island at all, even after three tries: its still picture takes the place of the canvas
let gone = false;
const failed = () => { gone = true; window.__open = false; window.__free = null; document.documentElement.classList.remove('hold'); document.documentElement.classList.add('no-world'); canvas.replaceWith(canvas.cloneNode(false)); dispatchEvent(new Event('world-ready')); };
// The phone can take the graphics memory away while another app is in front, and not give it back: after two seconds of looking at nothing the still pictures take over
const watchOver = (cv, out) => { let id = 0;
  cv.addEventListener('webglcontextlost', () => { let n = 0; clearInterval(id); id = setInterval(() => { if (document.hidden || document.documentElement.classList.contains('away')) n = 0; else if (++n > 4) { clearInterval(id); out(); } }, 400); });
  cv.addEventListener('webglcontextrestored', () => clearInterval(id)); };
const still = (cv) => { if (!cv.isConnected) return; const c = cv.cloneNode(false); c.classList.remove('ready'); c.classList.add('fb'); c.removeAttribute('style'); cv.replaceWith(c); };
watchOver(canvas, () => { if (!gone) (window.__stay || ((f) => f()))(() => { failed(); document.querySelectorAll('canvas.prop').forEach(still); }); });
fetched(loader, 'island-shape.glb', 'shape').then((g) => {
  part('shape', 1);
  const m = g.scene; m.scale.setScalar(5); m.position.y = .5; m.updateMatrixWorld(true);
  const box = new Box3().setFromObject(m); box.getCenter(isleMid); isleTall = box.max.y - box.min.y; isle.add(m);
  isle.scale.setScalar(.001);
  // the island rises once the loading screen has opened
  if (window.__revealed) isleIn = 0; else addEventListener('world-reveal', () => { isleIn = 0; }, { once: true });
  let mat; m.traverse((o) => { if (o.isMesh) mat = o.material; });
  // until its textures land the shape must not look like bare metal: plain, matte, earthy
  mat.color.set(0x6b6a52); mat.metalness = 0; mat.roughness = .85;
  // if the page has to open before a piece has arrived, show what there is and add the rest when it comes
  addEventListener('world-reveal', () => { mat.needsUpdate = true; }, { once: true });
  const add = () => { if (window.__revealed) mat.needsUpdate = true; };
  (async () => {
    const color = await pieces.color; if (color) { mat.map = color; mat.color.set(0xffffff); add(); }
    const rough = await pieces.rough; if (rough) { mat.roughnessMap = mat.metalnessMap = rough; mat.metalness = mat.roughness = 1; add(); }
    const normal = await pieces.normal; if (normal) { mat.normalMap = normal; add(); }
    mat.needsUpdate = true;
  })().catch(() => {}).then(() => {
    stage('island');
    // warm the GPU before the reveal: compile every shader and upload every texture now,
    // so the first frames after the loading screen don't stutter
    scene.traverse((o) => { const ms = o.material ? [].concat(o.material) : [];
      ms.forEach((mt) => Object.values(mt).forEach((v) => { if (v && v.isTexture) renderer.initTexture(v); })); });
    const warm = renderer.compileAsync ? renderer.compileAsync(scene, camera) : Promise.resolve(renderer.compile(scene, camera));
    warm.catch(() => {}).then(() => { stage('gpu');
      // one real frame drawn with everything in place, then the world is ready
      requestAnimationFrame(() => requestAnimationFrame(() => stage('ready'))); });
  });
}).catch(failed);
/* ---------- glow sprites (soft halos) ---------- */
const glowMat = new ShaderMaterial({
  transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false,
  uniforms: { uTime: { value: 0 }, uPix: { value: 1 } },
  vertexShader: `attribute float size; attribute vec3 col; attribute float ph; varying vec3 vC; varying float vA; uniform float uTime; uniform float uPix;
    void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * mv;
      gl_PointSize = size * uPix * 300. / -mv.z; vC = col; vA = .65 + .35 * sin(uTime * 1.7 + ph); }`,
  fragmentShader: `varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - .5); float a = 1. - smoothstep(0., .5, d); a *= a; gl_FragColor = vec4(vC * a * vA, 1.); }`
});

/* ---------- fireflies ---------- */
const N = narrow() ? 34 : 74;
const fly = new BufferGeometry();
{ const pos = [], col = [], size = [], ph = [];
  for (let i = 0; i < N; i++) { const a = R(0, 6.3), d = R(2, 11); pos.push(Math.cos(a) * d, R(-3, 7), Math.sin(a) * d);
    const c = rnd() < .75 ? C('#ffd27a') : C('#9ff5d8'); col.push(c.r, c.g, c.b); size.push(R(.12, .3)); ph.push(R(0, 60)); }
  fly.setAttribute('position', new Float32BufferAttribute(pos, 3)); fly.setAttribute('col', new Float32BufferAttribute(col, 3));
  fly.setAttribute('size', new Float32BufferAttribute(size, 1)); fly.setAttribute('ph', new Float32BufferAttribute(ph, 1)); }
const flyMat = glowMat.clone(); flyMat.uniforms.uFar = { value: new Vector3() }; flyMat.uniforms.uAsp = { value: 1 }; flyMat.uniforms.uHush = { value: 0 };   // where the island is on screen while it goes away: around it they are far too, so they look small
flyMat.vertexShader = `uniform vec3 uFar; uniform float uAsp; uniform float uHush; attribute float size; attribute vec3 col; attribute float ph; varying vec3 vC; varying float vA; uniform float uTime; uniform float uPix;
  void main(){ vec3 p = position; float t = uTime * .35 + ph;
    p += vec3(sin(t) * .6 + sin(t * 2.3) * .2, sin(t * .7) * .5, cos(t * .9) * .6);
    vec4 mv = modelViewMatrix * vec4(p,1.); gl_Position = projectionMatrix * mv;
    gl_PointSize = size * uPix * 300. / -mv.z * mix(1., .14 + .86 * smoothstep(.12, 1., length((gl_Position.xy / gl_Position.w - uFar.xy) * vec2(uAsp, 1.))), uFar.z); vC = col; vA = pow(.5 + .5 * sin(uTime * 2.2 + ph * 3.), 2.) * (1. - .85 * uHush); }`;
const flies = new Points(fly, flyMat); world.add(flies);

/* ---------- a swarm that comes from the island, further and further away, to the mailbox ---------- */
const SWARM = 40, swarm = { k: [], v: [], a: [], b: [], hue: [] }, trail = new BufferGeometry(), post = document.querySelector('.mbox'), head = document.querySelector('#contact h2'), lines = document.querySelector('#contact p');
{ const size = [], ph = [];
  for (let i = 0; i < SWARM; i++) { swarm.k.push(rnd()); swarm.v.push(R(.035, .075)); swarm.a.push(R(-1, 1)); swarm.b.push(R(0, 60)); size.push(.7 + rnd() * .5); ph.push(R(0, 60)); swarm.hue.push(rnd() < .8 ? [.5, 1, .38] : [1, .82, .45]); }
  trail.setAttribute('position', new BufferAttribute(new Float32Array(SWARM * 3), 3)); trail.setAttribute('col', new BufferAttribute(new Float32Array(SWARM * 3), 3));
  trail.setAttribute('size', new Float32BufferAttribute(size, 1)); trail.setAttribute('ph', new Float32BufferAttribute(ph, 1)); }
const swarmPts = new Points(trail, glowMat); swarmPts.frustumCulled = false; swarmPts.visible = false; scene.add(swarmPts);
/* ---------- the air the camera backs away through: specks come in from beside the eye and are drawn towards the island ---------- */
const WAKE = PHONE ? 22 : 34, wake = [], air = new BufferGeometry(), airPts = new Points(air, swarmPts.material); airPts.frustumCulled = false; airPts.visible = false; scene.add(airPts);
{ const size = [], ph = []; for (let i = 0; i < WAKE; i++) { wake.push([R(0, Math.PI * 2), R(.35, 1.5), i / WAKE, rnd() < .3 ? [.85, .7, .42] : [.5, .72, .5]]); size.push(.5 + rnd() * .6); ph.push(R(0, 60)); }
  for (const k of ['position', 'col']) air.setAttribute(k, new BufferAttribute(new Float32Array(WAKE * 3), 3)); air.setAttribute('size', new Float32BufferAttribute(size, 1)); air.setAttribute('ph', new Float32BufferAttribute(ph, 1)); }
// gone: how far back we are, in screens: it follows the scroll, so when the hand stops the camera stops too
function stepAir(gone, x, y, ox, oy, o) {
  airPts.visible = o > .01 && !reduce; if (!airPts.visible) return;
  const u = 2 * Math.tan(camera.fov * Math.PI / 360) / H, half = Math.hypot(W, H) / 2, p = air.attributes.position, c = air.attributes.col;
  for (let i = 0; i < WAKE; i++) {
    const [a, far, from, hue] = wake[i], k = (from + gone * .55 + 9) % 1, z = 3.2 * Math.pow(14, k), d = half * far * 5.2 / z;      // k: 0 beside the eye, 1 far away
    const f = o * Math.min(1, k * 5) * (1 - MathUtils.smoothstep(k, .7, 1)) * .75;
    p.setXYZ(i, (x + Math.cos(a) * d + ox - W / 2) * u * z, (H / 2 - y - Math.sin(a) * d - oy) * u * z, -z); c.setXYZ(i, hue[0] * f, hue[1] * f, hue[2] * f);
  }
  p.needsUpdate = c.needsUpdate = true; airPts.position.copy(camera.position); airPts.quaternion.copy(camera.quaternion);
}

// at: where the island is on screen and how tall, in pixels
// came: 0 → 1 while the mailbox comes into place; txt: where the title is now; bye1: the goodbye, top and bottom
function stepSwarm(dt, at, n, ox, oy, came, txt, bye1) {
  swarmPts.visible = !!at && at.o > 0 && !reduce; if (!swarmPts.visible) return;
  const D = 14, u = 2 * D * Math.tan(camera.fov * Math.PI / 360) / H, p = trail.attributes.position, c = trail.attributes.col;
  // it ends just below the screen, and comes up together with the mailbox, never after it. The island goes on at its own pace: only the specks next to it wait for it
  const x1 = pX, low = H * 1.15, box = txt + pTop - hTop, there = box + pH * .42, soft = Math.max(0, 1 - Math.abs(there - low) / (H * .12)), y1 = Math.min(there, low) - soft * soft * H * .03;
  const ax = mix(at.x, at.x1, came), ay = mix(at.y, at.y1, came), ah = mix(at.h, at.h1, came);
  const s0 = .05 + .3 * Math.min(1, at.h / (.45 * vh)), wide = n ? W : Math.min(W * .34, H * .5), many = SWARM * MathUtils.clamp(Math.hypot(y1 - ay, x1 - ax) / (.9 * H), .4, 1);
  for (let i = 0; i < SWARM; i++) {
    if (!i && n) {                                                                       // the light of the island: the last thing one sees of it
      const s = 1.5, m = u / s, f = at.star * (1.5 + .5 * Math.sin(t * 1.6)); p.setXYZ(0, (at.x + ox - W / 2) * m, (H / 2 - at.y - oy) * m, -D / s); c.setXYZ(0, f, f * .8, f * .42); continue;
    }
    let k = swarm.k[i] += swarm.v[i] * dt; if (k > 1) k = swarm.k[i] = 0;
    // the island is far and the mailbox is close: at first they are specks that hardly move, then they come nearer, larger and faster
    const g = Math.pow(k, 1.45), s = s0 + 2.2 * Math.pow(g, 1.5), m = u / s, near = (1 - g) ** 5, amp = (ah * .7 * (1 - g) + wide * Math.min(1, g * 1.7) * Math.min(1, (y1 - ay) / (.7 * H))) * (1 - Math.pow(g, 4) * .92);
    const x = ax + (at.x - ax) * near + (x1 - ax) * MathUtils.smoothstep(g, 0, .84) + (Math.sin(g * 8 + 2.6) * .3 + swarm.a[i] * .17 + Math.sin(t * .9 + swarm.b[i]) * .03) * amp;
    const y = ay + (at.y - ay) * near + g * (y1 - ay) - Math.sin(Math.PI * g) * came * Math.abs(x1 - ax) * .3 + Math.sin(t * 1.3 + swarm.b[i] * 2) * 8 * s;
    let f = i < many ? Math.min(1, k * 7) * Math.min(1, (1 - k) * 12) * (2.6 - 1.6 * Math.min(1, g * 2)) * at.o * (1 - .8 * Math.max(0, said)) : 0;
    if (n) f *= 1 - .62 * MathUtils.smoothstep(y, txt - 30, txt) * (1 - MathUtils.smoothstep(y, box - 20, box + 10));   // on phones they pass behind the words: dimmer there
    if (bye1) f *= 1 - .8 * said * MathUtils.smoothstep(y, bye1.top - 26, bye1.top - 2) * (1 - MathUtils.smoothstep(y, bye1.bottom + 2, bye1.bottom + 26));
    p.setXYZ(i, (x + ox - W / 2) * m, (H / 2 - y - oy) * m, -D / s); c.setXYZ(i, swarm.hue[i][0] * f, swarm.hue[i][1] * f, swarm.hue[i][2] * f);
  }
  p.needsUpdate = c.needsUpdate = true; swarmPts.position.copy(camera.position); swarmPts.quaternion.copy(camera.quaternion);
}

/* ---------- the fireflies that show the way down ---------- */
// Under the first words they leave the island and wander down, out of the lower edge of the screen: the way is down.
// No two are alike: each has its own way, pace, size and blink, it swerves, slows down and starts again.
// With the first scroll they dive out of it, back at the top they come up again. Here positions are points of the screen, so the scroll never moves them
const GUIDES = 8, first = document.querySelector('.hero'), call = first.querySelector('.btn'), guides = [], gGeo = new BufferGeometry();
for (const [k, n] of [['position', 3], ['col', 3], ['size', 1], ['lit', 1]]) gGeo.setAttribute(k, new BufferAttribute(new Float32Array((GUIDES + 5) * n), n));   // the last five are the ones that wander over the page (index.html): wherever this canvas is drawn at every frame they are drawn here, where they cost nothing
const gMat = new ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false, uniforms: { uPix: { value: 1 } },
  vertexShader: `attribute vec3 col; attribute float size; attribute float lit; uniform float uPix; varying vec3 vC; varying float vA;
    void main(){ gl_Position = vec4(position.xy, 0., 1.); gl_PointSize = size * uPix; vC = col; vA = lit; }`,
  fragmentShader: `varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2., k = min(1., d / .22);
    gl_FragColor = vec4(mix(vec3(1., 1., .92), vC, k), mix(1., .85, k) * clamp((1. - d) / .78, 0., 1.) * vA); }` });
const gPts = new Points(gGeo, gMat); gPts.frustumCulled = false; gPts.renderOrder = 9; gPts.visible = false; scene.add(gPts);
let gKey = '', gX = 0, gB = 0, gT = 0, gAge = 0, gOff = false, dived = false;
function layGuides() {
  const h = first.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(call); const b = g.getBoundingClientRect(), W = h.right, T = h.top + scrollY, B = T + h.height, w = b.width / 2;
  let Y = T + call.offsetHeight / 2, o = call; while (o && o !== first && first.contains(o)) { Y += o.offsetTop; o = o.offsetParent; } if (o !== first) Y -= first.offsetTop;
  const key = [W, B, b.left, w, Y].map(Math.round).join(); if (!w || key === gKey) return; gKey = key;
  const X = gX = b.left + w, mid = Math.abs(X - W / 2) < 24, big = W > 860 && B > 500 ? 1.3 : 1, cap = MathUtils.clamp; gB = B;
  let seed = 41; const R = (a, b) => { seed = seed * 16807 % 2147483647; return a + (b - a) * seed / 2147483647; };          // the same flight at every visit
  const along = (P, t) => { t *= P.length - 1; const i = cap(Math.floor(t), 0, P.length - 2), u = t - i, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], e = P[Math.min(P.length - 1, i + 2)];
    return [0, 1].map((k) => .5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * u * u * u)); };
  for (let i = 0; i < GUIDES; i++) {
    const x = mid ? X + R(-1, 1) * Math.min(125, W * .3) : W * R(.34, .64), y = Y - (mid ? R(60, 215) : R(-10, 240)), z = mid ? x + R(-110, 110) : X - 20 + Math.pow(R(0, 1), 1.5) * W * .42, P = [[x, y]], D = [];
    for (let j = 1; j < 5; j++) { const f = j / 5, u = x + (z - x) * f + R(-80, 80), v = y + (B - y) * (f + R(-.1, .1)); P.push([cap(u, 12, W - 12), v]); }
    P.push([cap(z, 20, W - 20), B + 50]);
    const far = w + R(20, 58); let side = 0, n = 0;                                          // round the words, never behind them
    for (let j = 0; j <= 160 && !side; j++) { const p = along(P, j / 160); if (p[1] >= Y) side = mid && p[0] < X ? -1 : 1; }
    for (let j = 0; j <= 160; j++) { const p = along(P, j / 160), k = Math.max(0, 1 - Math.abs(p[1] - Y) / 75), off = far - side * (p[0] - X); if (off > 0) p[0] = cap(p[0] + side * off * k * k * (3 - 2 * k), 14, W - 14);
      if (j) n += Math.hypot(p[0] - D[j - 1][0], p[1] - D[j - 1][1]); p.push(n); D.push(p); }
    const time = Math.max(R(5, 6.5), Math.min(13, n / (mid ? R(36, 78) : R(55, 115)))), a1 = R(0, 6), a2 = R(0, 6), a3 = R(0, 6), q1 = R(1.1, 2), q2 = R(2.6, 4), bl = R(1.2, 4.2), sway = R(6, 13), size = big * R(.62, 1.18), start = R(0, 1);
    const way = new Float32Array(2 * 129); for (let j = 0, m = 1; j <= 128; j++) { const l = n * j / 128; while (m < 160 && D[m][2] < l) m++; const p = D[m - 1], q = D[m], f = cap((l - p[2]) / (q[2] - p[2] || 1), 0, 1); way[j * 2] = p[0] + (q[0] - p[0]) * f; way[j * 2 + 1] = p[1] + (q[1] - p[1]) * f; }   // points at equal steps
    guides[i] = { v: gOff ? 1 : 0, from: 0, q: 1, to: P[5][0], end: 60, x: 0, y: 0, ...guides[i], way, time, a1, a2, a3, q1, q2, bl, sway, start, h: i * 5 % GUIDES / GUIDES, r: (i * 31 % GUIDES / GUIDES - .5) * 120, deep: 40 + (i * 9 % GUIDES) / GUIDES * 220 };
    const c = [[1, .84, .47], [.67, 1, .47], [.59, .96, .82], [.94, 1, .67], [.78, 1, .55]][i % 5]; gGeo.attributes.col.setXYZ(i, ...c); gGeo.attributes.size.setX(i, 2 * (8.5 + i * 7 % 5) * size);
  }
  gGeo.attributes.col.needsUpdate = gGeo.attributes.size.needsUpdate = true;
}
function stepGuides(dt) {
  const off = !reduce && sy > (gOff ? 40 : 12), turn = off !== gOff, p = gGeo.attributes.position, lit = gGeo.attributes.lit; let any = !off;
  if (turn) { gOff = off; dived = false; for (const g of guides) { if (off && g.v < .01) { g.to = g.x * .7 + gX * .3 + g.r; g.end = Math.max(g.deep, g.y + 230 - F); } g.from = g.v; g.q = off ? 0 : -g.h * .44; } }      // from where each is
  const free = window.__free, all = reduce ? Math.max(0, 1 - sy / 90) : MathUtils.smoothstep(gAge, 1.1, 2.7);
  for (let i = 0; i < 5; i++) { const w = free && free[i], j = GUIDES + i; lit.setX(j, w ? w.o * (1 - .8 * Math.max(0, said)) : 0); if (w) { p.setXYZ(j, w.x / W * 2 - 1, 1 - w.y / F * 2, 0); if (gGeo.attributes.size.getX(j) !== Math.fround(w.d)) { gGeo.attributes.size.setX(j, w.d); gGeo.attributes.col.setXYZ(j, ...w.c); gGeo.attributes.size.needsUpdate = gGeo.attributes.col.needsUpdate = true; } } }
  p.needsUpdate = lit.needsUpdate = true;
  if (window.__revealed) gAge += dt; if (!off && !reduce) gT += dt;
  if (off && dived) { gPts.visible = !!free; return; }
  guides.forEach((g, i) => {
    g.q += dt / (off ? .42 + g.h * .6 : .9); const q = MathUtils.clamp(g.q, 0, 1); g.v = off ? g.from + (1 - g.from) * (.25 * q + .75 * Math.pow(q, 2.4)) : g.from * Math.pow(1 - q, 3); if (g.v < 1) any = true;
    const u = reduce ? .15 + .7 * (i + .5) / GUIDES : (g.start + gT / g.time) % 1, e = u * g.time, k = MathUtils.clamp(u + .055 * (Math.sin(u * 12.566 + g.a1) - Math.sin(g.a1) * (1 - u) - Math.sin(12.566 + g.a1) * u), 0, 1) * 128, m = Math.min(127, Math.floor(k)) * 2, f = k - m / 2;
    g.x = mix(g.way[m], g.way[m + 2], f) + Math.sin(e * g.q1 + g.a1) * g.sway + Math.sin(e * g.q2 + g.a2) * g.sway * .45;
    g.y = mix(g.way[m + 1], g.way[m + 3], f) + Math.cos(e * g.q1 * .8 + g.a3) * g.sway * .9 + Math.sin(e * g.q2 * .9 + g.a1) * g.sway * .4;
    const o = Math.min(1, u / .1) * MathUtils.clamp((gB + 44 - g.y) / 34, 0, 1) * (.3 + .7 * Math.pow(.5 + .5 * Math.sin(e * g.bl + g.a2), 1.4));
    p.setXYZ(i, mix(g.x, g.to, g.v) / W * 2 - 1, 1 - mix(g.y, F + g.end, g.v) / F * 2, 0);      // down below the whole canvas: the bars of the browser leave while they dive, and the screen gets taller
    lit.setX(i, (reduce ? Math.max(.5, o) : o) * all);
  });
  dived = !any; if (dived) for (let i = 0; i < GUIDES; i++) lit.setX(i, 0); gPts.visible = any || !!free;
}
{ const o = new ResizeObserver(layGuides); o.observe(call); o.observe(first); }

/* ---------- layout, scroll and pointer ---------- */
/* ---------- the saver ---------- */
// A phone that cannot keep up gets fewer dots, in one step or two: a softer picture that flows. Never fewer frames, or the fireflies would jerk.
// One step at a time, and it stays only if the page really gets smoother. If the phone then runs with ease, the dots come back: it was only busy for a moment.
// Phones that keep up never notice, and nothing is stored.
// An iPhone saving its battery holds every page at 30 even frames: nothing here could change that, so there the picture stays as sharp as ever
const eco = { dots: 9 }, STEPS = [9, 1.1, .9], SLOW = [22.5, 28, 1e9];      // most dots for each point of the screen (9: as many as the phone likes), and how many ms a frame make it go down from there
let watch = !reduce && matchMedia('(pointer:coarse)').matches, step = 0, low = 2, ups = 2, trial = null, place = 0, times = [], sum = 0, calm = 1.5, lost = 0;   // low: the lowest step still worth trying
// The first judgement is made behind the loading screen, when every piece is in and the phone has nothing else to do: the site opens already at the right weight.
// After that it keeps an ear out, because a phone can slow down later too
let proof = 0;                                     // seconds left for it
const judged = () => { proof = 0; if (isleIn < 0) isle.scale.setScalar(.001); stage('tried'); };
addEventListener('world-try', () => { if (gone || !watch || window.__revealed) return stage('tried'); proof = 1.5; calm = .05; place = 9; isle.scale.setScalar(1); });
function pulse(took, where) {
  if (!watch || !(window.__revealed || proof)) return;
  const go = (n) => { step = n; eco.dots = STEPS[n]; dots(); }, again = (s) => { times = []; sum = 0; calm = s; };
  if (proof) { if (window.__revealed || (proof -= took) <= 0) { if (trial) { go(trial.was); trial = null; } return judged(); } if (took > .25) return; where = 9; }
  else if (took > .25) where = 0;                   // the phone was doing something else
  if (where !== place || !where) {                                                      // another scene weighs differently: start again there
    if (trial) { go(trial.was); trial = null; if (place !== 9 && ++lost > 5) watch = false; }
    again(place === 9 ? 1.5 : .4); place = where; return; }
  if (calm > 0) { calm -= took; return; }
  times.push(took * 1000); sum += took; if (sum < (proof ? .25 : 1.4) || times.length < (proof ? 8 : 24)) return;
  const t = times.sort((a, b) => a - b), at = (k) => t[Math.floor(t.length * k)], held = Math.abs(at(.5) - 33.3) < 2.5 && at(.85) - at(.15) < 6;
  let mid = at(proof ? .3 : .5);                                                         // while loading only a phone that is slow at nearly every frame counts as slow
  again(0);
  if (trial) {
    const up = trial.was > step, good = up ? mid < 20 : mid <= trial.mid * .88;
    if (!good) { if (up) ups = 0; else if (!proof) low = trial.was; go(trial.was); mid = trial.mid; }  // no better, or too much: as before, and not again
    trial = null; if (!good && proof) return judged(); }
  if (mid >= 22.5 && held && /^Apple/.test(navigator.vendor)) watch = false;
  const to = watch && mid >= SLOW[step] && step < low ? step + 1 : watch && !proof && place !== 2 && step && ups && mid < 18.5 ? step - 1 : step;   // never up at the workbench: there the island rests, and every phone looks quick
  if (to === step) { if (proof) judged(); return; }
  if (to < step) ups--;
  trial = { was: step, mid }; go(to); calm = proof ? .08 : .25;
}

let W = 0, H = 0, F = 0, vh = window.__low || innerHeight;          // H: the height the picture is framed for; F: all of the canvas, which can go on a little below it (see the top of the page)
// size to the canvas itself (100lvh): on phones the address bar hiding fires resize events
// but the canvas keeps its size, so nothing jumps or stretches while scrolling
let rests4 = 0, fresh = false;                                    // frames skipped while the island is hidden: see the end of frame()
function resize() {
  vh = window.__low || innerHeight;                // one screen, for the pace of the scroll: on phones the height the page is laid out with, which the bars of a browser never change
  const w = canvas.clientWidth || innerWidth, f = canvas.clientHeight || innerHeight, h = f - (window.__below || 0);
  if (w === W && h === H && f === F) return;
  W = w; H = h; F = f; dots();
  camera.aspect = W / H; camera.fov = W < H ? 58 : 40; camera.updateProjectionMatrix();
}
function dots() {
  const pr = Math.min(devicePixelRatio || 1, narrow() ? 1.5 : 1.75, eco.dots);
  renderer.setPixelRatio(pr); renderer.setSize(W, F, false); rests4 = 3; fresh = true;
  glowMat.uniforms.uPix.value = flyMat.uniforms.uPix.value = pr * H / 900; gMat.uniforms.uPix.value = pr;
}
resize(); addEventListener('resize', resize); if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);      // also when the page itself changes the height

let sy = scrollY, mx = 0, my = 0, cmx = 0, cmy = 0, cs = scrollY;
addEventListener('scroll', () => { sy = scrollY; }, { passive: true });
addEventListener('pointermove', (e) => { mx = e.clientX / W * 2 - 1; my = e.clientY / H * 2 - 1; }, { passive: true });

// where the contact section sits in the page (measured again whenever the page changes height)
const contact = document.querySelector('.last');           // where the contacts begin, the pause before them included
const bye = document.querySelector('.bye'), words = bye.querySelector('.wrap'); let said = -1;
let bTop = 1e9, bEnd = 0;                 // from where to where the workbench is on the page
let workTop = 1e9, cTop = 1e9, pause = 1, hTop = 0, tEnd = 0, wTop = 0, wH = 0, pTop = 0, pH = 0, pX = 0;            // hTop, pTop: where title and mailbox stand once the contacts are in place
let pageH = 1e9, view = innerHeight, late = 0;            // late: with the bars of the browser away the screen is taller, and the page ends a little before its last piece is in place
addEventListener('resize', () => { view = innerHeight; });
const measure = () => { pageH = document.documentElement.scrollHeight; workTop = document.getElementById('work').getBoundingClientRect().top + scrollY; cTop = contact.getBoundingClientRect().top + scrollY; pause = bye.offsetHeight || 1;
  hTop = head.getBoundingClientRect().top + scrollY - cTop - pause; tEnd = lines.getBoundingClientRect().bottom + scrollY - cTop - pause; const m = post.getBoundingClientRect(); pX = m.left + m.width / 2; pH = m.height; pTop = m.top + scrollY - cTop - pause; wTop = parseFloat(getComputedStyle(words).top) || 0; wH = words.offsetHeight;
  const bench = document.querySelector('#toolkit canvas.prop');
  if (bench) { const b = bench.getBoundingClientRect(); bTop = b.top + scrollY; bEnd = Math.min(b.bottom + scrollY - 60, cTop - 1.02 * vh); } };
measure(); new ResizeObserver(measure).observe(document.body);
const away = new Vector3(), mix = MathUtils.lerp; const PACE = .8;                            // screens per second, going away; it comes into place much faster
// Whoever flicks fast towards the goodbye would miss it: there, and only there, the page brakes. It takes over at the speed it has and lets it
// die out on the goodbye. If the next pushes come before there was time to read, they glide less far; after that everything is free. Slow scrolling, menu links and a finger on the screen are never touched
// On phones a quick flick ran for three or four screens. The finger is free, slow scrolling is left alone: only the run after a fast flick is cut, at one screen at most, and it dies out softly.
// Not on Apple phones, whose way of gliding could not be tried
const short = !reduce && matchMedia('(pointer:coarse)').matches && !/^Apple/.test(navigator.vendor), FAR = 1; let flung = -1e9, trace = [], force = 0;      // force: how fast the finger left the screen, in screens per second
let push = -1e9, wheel = -1e9, finger = false, moved = false, armed = false, speed = 0, seen = 0, rests = 0, brake = null;
const html = document.documentElement, free = (off) => { brake = null; if (off || rests > 2) armed = false; html.classList.remove('hold'); };
addEventListener('wheel', (e) => { if (e.ctrlKey) return; wheel = performance.now(); push = e.deltaY > 0 ? wheel : -1e9; if (brake && e.deltaY < 0) free(true); }, { passive: true });
addEventListener('touchstart', () => { finger = true; moved = false; trace = []; push = flung = -1e9; if (brake) free(); }, { passive: true });
addEventListener('touchmove', (e) => { moved = true; if (!short) return; if (e.touches.length > 1) { trace = []; return; } trace.push([e.timeStamp, e.touches[0].clientY]); while (trace.length > 2 && e.timeStamp - trace[0][0] > 80) trace.shift(); }, { passive: true });
for (const k of ['touchend', 'touchcancel']) addEventListener(k, (e) => { finger = e.touches.length > 0; if (finger) trace = []; if (!finger && moved) { flung = performance.now(); push = flung + 2500; const a = trace[0], b = trace[trace.length - 1]; force = trace.length > 1 && e.timeStamp - b[0] < 50 ? (a[1] - b[1]) / vh / Math.max(b[0] - a[0], 8) * 1000 : 0; } }, { passive: true });   // a flick glides for a while
addEventListener('click', () => { push = -1e9; if (brake) free(true); }, true);   // a link has been chosen: straight there
function run(now, y, at) {
  const v = Math.abs(force), way = Math.sign(force); if (!short || finger || now - flung > 160 || v < 2.7) return;      // gentler flicks stop within a screen by themselves
  let to = MathUtils.clamp(y + way * FAR * vh, 0, pageH - innerHeight); if (armed && way > 0 && to > cTop - .25 * vh) { to = cTop; rests++; }
  const d = to - y; flung = -1e9; if (d * way < .12 * vh || (window.visualViewport && visualViewport.scale > 1.05)) return;
  brake = { t0: now, from: y, d, ms: MathUtils.clamp(4000 * Math.abs(d) / (v * vh), 550, 1150), set: y, lost: 0, n: 4 }; html.classList.add('hold');
}
function braking(now, dt) {
  const y = scrollY, at = (y - cTop) / vh;
  speed += ((y - was) / vh / Math.max(dt, .004) - speed) * .5; was = y;
  if (at < -1.02) { armed = true; seen = rests = 0; } else if (at > 1.65 || seen > 1.6) armed = false;
  if (!brake) {
    if (!armed || finger || now - push > 500 || speed < .9 || at < -MathUtils.clamp(speed * .15, .1, .9)) return run(now, y, at);
    const to = at < 0 ? cTop : y + Math.max(.05, Math.min(.07 * speed, .24, 1.25 - at)) * vh, d = to - y; rests++;
    brake = { t0: now, from: y, d, ms: MathUtils.clamp(3000 * d / (speed * vh), 420, 900), set: y, lost: 0 }; html.classList.add('hold'); return;
  }
  if ((y - brake.set) * Math.sign(brake.d) > 24 && ++brake.lost > 2) return free(!brake.n);                    // a browser that does not let go: never fight it
  const k = Math.min(1, (now - brake.t0) / brake.ms);
  brake.set = brake.from + brake.d * (1 - Math.pow(1 - k, brake.n || 3)); if (k < 1 || Math.abs(y - brake.set) > 1) scrollTo({ top: brake.set, behavior: 'instant' });
  if (k === 1 && (now - wheel > 140 || now - brake.t0 > 1500)) free();           // the wheel may still be pushing: wait for it to end
}
const box3d = post.querySelector('canvas'); let close = 1;
let leaving = false, pace = null, was = scrollY;

const look = new Vector3();
let last = performance.now(), t = 0, visible = true;
document.addEventListener('visibilitychange', () => { visible = !document.hidden; last = performance.now(); });

function frame(now) {
  if (gone) return;
  requestAnimationFrame(frame);
  if (!visible || html.classList.contains('away')) { last = now; return; }      // away: the gallery is open over the page
  const took = (now - last) / 1000, dt = Math.min(.05, took); if (!reduce) braking(now, took); last = now;
  const low = sy + vh, hid = sy > workTop + 260 && low < cTop - .9 * vh;                       // behind the dark sections there is next to nothing to save
  pulse(took, low > bTop && sy < bEnd ? 2 : hid ? 0 : sy < workTop + 260 ? 1 : low < cTop + pause + pTop ? 3 : 4);
  // on phones two 3D scenes at once are too many: while the workbench goes by, the island behind it holds its breath, then takes up again from where it was
  const hold = W <= 860 && W < H && low > bTop && sy < bEnd && (pace === null || pace < -1.05), open = !hid && !hold;
  if (!open) { if (window.__open) fresh = true; window.__free = null; } window.__open = open;      // one last picture without the wandering fireflies: from here on the page moves them by itself
  if (hold && !fresh) return;
  if (!reduce) t += dt;
  cs += (sy - cs) * Math.min(1, dt * 6);           // smoothed scroll
  cmx += (mx - cmx) * Math.min(1, dt * 2.5); cmy += (my - cmy) * Math.min(1, dt * 2.5);

  const hero = MathUtils.clamp(cs / vh, 0, 1.4);   // 0 → 1 while leaving the hero
  const ap = MathUtils.smoothstep(cs / vh, 0, 1.8);  // approach: 0 at top → 1 close to the island
  const deep = MathUtils.clamp(cs / Math.max(1, cTop + pause), 0, 1);                    // whole page 0 → 1
  const n = W <= 860 && W < H;                     // same switch as the page: centred layout on upright phones and tablets

  // one island and one journey. It stays where it is, behind the dark sections; while the skills go by, the dark thins out
  // and it starts to move back; under the goodbye it goes away slowly, until the contacts are in place
  const raw = (cs - cTop) / vh, sr = (sy - cTop) / vh, end = pause / vh;
  // it goes at its own pace: a fast flick does not make it vanish, it follows calmly (never more than .9 of a screen behind)
  const real = Math.min(.25, took), most = (raw > pace && pace < 0 ? 4 : 1) * PACE * real;
  pace = reduce || pace === null ? raw : MathUtils.clamp(pace + MathUtils.clamp((raw - pace) * Math.min(1, real * (pace < 0 ? 12 : 6)), -most, most), raw - .9, raw + .9);
  const title = hTop + (end - sr) * vh;                                                  // where the title of the contacts is on screen now
  const s = pace, back = MathUtils.smoothstep(s, -1.25, 0), leave = Math.pow(MathUtils.clamp(s / end, 0, 1), 1.25);   // leave: how far the camera has backed away, 0 → 1
  const lens = (ang, dist, ht, ly, ox, oy) => { camera.position.set(Math.sin(ang) * dist, ht, Math.cos(ang) * dist); look.set(0, ly, 0); camera.lookAt(look); camera.setViewOffset(W, H, ox, oy, W, F); camera.updateMatrixWorld(); };

  // camera: starts wide on the island, swings round and down as you scroll
  const ang = -.25 + ap * .75 + deep * .5 + cmx * .12;
  // phones with a short visible area (Safari bars) get the island a little further away, below the button
  const short = n ? MathUtils.clamp((2.05 - H / W) * 7, 0, 5) : 0;
  const near = n ? 13 : 10, far = n ? (W > 600 ? 17 : 23) + short : 17.5;
  const dist = far - ap * (far - near), ht = 2.8 + ap * .6 - deep * 3 - cmy * .6, ly = 1.2 + ap * 1.4 - deep * 1.5;
  // on wide screens keep the island to the right of the text
  const ox = n ? 0 : (1 - ap) * -.25 * W, oy = n ? -H * (.108 + short * .012) * (1 - ap) : H * .05 * (1 - ap);
  lens(ang, dist, ht, ly, ox, oy);

  // life
  world.position.y = Math.sin(t * .6) * .25;
  world.rotation.y = Math.sin(t * .11) * .27;         // it sways, and always shows the side you met it from
  if (isleIn >= 0 && isleIn < 1) { isleIn = Math.min(1, isleIn + dt / 1.4); const e = 1 - Math.pow(1 - isleIn, 3); isle.scale.setScalar(.6 + .4 * e); isle.position.y = (1 - e) * -3; }
  glowMat.uniforms.uTime.value = flyMat.uniforms.uTime.value = sky.material.uniforms.uTime.value = t;

  late += (MathUtils.clamp(cTop + pause + view - pageH, 0, .25 * vh) - late) * Math.min(1, dt * 5);
  let at = null, bx = ox, by = oy;
  if (s > -1.25) {
    leaving = true; const u1 = 2 * Math.tan(camera.fov * Math.PI / 360) / H;
    // where it is now on screen, and how tall
    isle.position.set(0, 0, 0); world.updateMatrixWorld(); away.copy(isleMid); world.localToWorld(away); away.applyMatrix4(camera.matrixWorldInverse);
    const zb = -away.z, hb = isleTall / (u1 * zb), xb = W / 2 - ox + away.x / (u1 * zb), yb = H / 2 - oy - away.y / (u1 * zb);
    // first back to a size that can be seen whole, then away as things get smaller when one walks backwards: one over the distance
    // it does not vanish: it stops far behind the mailbox, small and in the haze. On upright screens it ends smaller, in the free space on the left of the roof
    const h0 = n ? Math.min(.45 * vh, .86 * W) : Math.min(.66 * vh, .46 * W), h1 = n ? pH * .4 : pH * .36;
    // on phones it is left behind for good: straight back in the middle of the sky, by the same share at every step, down to a point of light. gone: 0 → 1, whole before the title gets there
    const gone1 = n ? Math.max(MathUtils.clamp(s / (end - .7), 0, 1), MathUtils.smoothstep((72 + wTop) / 2 - title, -230, -70)) : 0;
    const h = n ? h0 * Math.pow(5 / h0, Math.pow(gone1, 1.5)) : h0 / (1 + (h0 / h1 - 1) * leave), z = n ? 1 : (h - h1) / (h0 - h1);
    const x0 = n ? W / 2 : .7 * W, y0 = n ? (72 + wTop) / 2 : .53 * vh, x1 = n ? pX : pX - pH * .45, y1 = pTop + pH * (n ? .04 : .27) + Math.min(late, title - hTop);   // where the page goes on a little, it goes with it; where it stops a little before, it waits lower
    at = { x: mix(xb, x1 + (x0 - x1) * z, back), y: mix(yb, y1 + (y0 - y1) * z, back), h: hb * Math.pow(h / hb, back), o: MathUtils.smoothstep(s, -.8, -.1), x1, y1, h1, star: 0 };
    // the goodbye comes up with the page and is already being written while it does; it is gone before the title arrives
    const say = MathUtils.smoothstep(s, -.85, -.6) * MathUtils.smoothstep(sr, -.34, -.24) * (1 - MathUtils.smoothstep(Math.max(s, sr), end - .85, end - .6));
    if (say > .5 && sr > -.05) seen += took;
    if (say !== said) { said = say; words.style.opacity = say; if (say > .02 && !window.__bye) { window.__bye = 1; dispatchEvent(new Event('goodbye')); } }
    // two beats: first the question alone, then, going on or after a moment, the answer
    if (window.__bye === 1 && (s > .38 || seen > 2.2)) { window.__bye = 2; dispatchEvent(new Event('answer')); }
    if (n) at.y = mix(at.y, Math.min(at.y, wTop + Math.max(0, -sr) * vh - 14 - at.h / 2), MathUtils.smoothstep(back, 0, .5));   // on phones always above the words
    // the sky turns to the view of the contacts, and the island is put where it has to be
    bx = n ? ox : mix(ox, -.25 * W, back); by = n ? oy : mix(oy, H * .05, back);
    lens(mix(ang, -.1 + Math.sin(t * .22) * .07 + cmx * .12, back), mix(dist, 16, back), mix(ht, 2.8 - cmy * .6, back), mix(ly, 1.2, back), bx, by);
    let big1 = at.h, size1 = 1;
    if (n) {
      at.star = MathUtils.smoothstep(gone1, .6, .95) * MathUtils.smoothstep(title - at.y, 14, 70);      // it goes out just before the words pass there
      big1 = Math.max(24, at.h); size1 = at.h / big1 * (1 - MathUtils.smoothstep(gone1, .9, 1));           // the last stretch is made by shrinking: the haze and the edge of the world stay where they are
      const q = MathUtils.smoothstep(at.y - title, 0, 60); if (q) at.y = mix(at.y, pTop + pH * .04 + title - hTop, q);   // nothing left to see: from here the fireflies come out above the mailbox
    }
    const d = isleTall / (big1 * u1), f = n ? .8 * gone1 : leave * .55, fog = scene.fog;
    away.set((at.x + bx - W / 2) * u1 * d, (H / 2 - at.y - by) * u1 * d, -d).applyMatrix4(camera.matrixWorld);
    isle.scale.setScalar(size1); isle.position.copy(world.worldToLocal(away)).addScaledVector(isleMid, -size1);
    fog.color.copy(night).lerp(haze, leave * back); fog.near = mix(22, d - f * d, back); fog.far = Math.max(mix(60, 2 * d - f * d, back), fog.near + 1);   // the haze of distance, thicker if the title has got there first
    flyMat.uniforms.uFar.value.set(at.x / W * 2 - 1, 1 - at.y / F * 2, at.o); flyMat.uniforms.uAsp.value = W / F;
  } else if (leaving) { leaving = false; isle.scale.setScalar(1); isle.position.set(0, 0, 0); scene.fog.color.copy(night); scene.fog.near = 22; scene.fog.far = 60; flyMat.uniforms.uFar.value.z = 0; words.style.opacity = said = 0; }
  sky.material.uniforms.uHush.value = flyMat.uniforms.uHush.value = Math.max(0, said);     // while the goodbye is there, everything around it goes quiet
  window.__isle = at;                                                                    // the fireflies of the page look at it too
  const wy = wTop + Math.max(0, -sr) * vh;
  stepAir(Math.min(s, 0) * .5 + leave * 1.6, at ? at.x : 0, at ? at.y : 0, bx, by, at ? MathUtils.smoothstep(s, -.7, 0) * (1 - MathUtils.smoothstep(sr, end - .35, end)) * (1 - .8 * said) : 0);
  // backing away, the mailbox comes in from beside the eye: large at first, then it finds its place
  const big = reduce ? 1 : 1 + (n ? .5 : .32) * (1 - MathUtils.smoothstep(sr, end - .95, end - .06)); if (big !== close) { close = big; box3d.style.scale = big === 1 ? '' : big.toFixed(3); }
  stepSwarm(dt, at, n, bx, by, MathUtils.smoothstep(sr, end - .8, end - .05), title, n && said > 0 ? { top: wy, bottom: wy + wH } : null);
  stepGuides(dt);
  // behind the dark sections only a hint of it comes through: there one frame in four is enough, and the phone keeps its strength for the scrolling
  rests4 = hid ? (rests4 + 1) % 4 : 0;
  if (!rests4 || fresh) { renderer.render(scene, camera); fresh = false; }
}
requestAnimationFrame(frame);
document.documentElement.classList.add('world-on');

/* ---------- props: small 3D pieces inside sections (desk, mailbox) ---------- */
// a letter for the mailbox: a slightly bent sheet; the paper and its folds are computed here, no picture to download
function letter(W, H) {
  const w = 512, h = Math.round(w * H / W), px = new Uint8Array(w * h * 4), tip = .4;
  const grid = Float32Array.from({ length: 4096 }, () => Math.random()), at = (x, y) => grid[(y & 63) * 64 + (x & 63)];
  const soft = (x, y) => { const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b;
    return (at(a, b) * (1 - u) + at(a + 1, b) * u) * (1 - v) + (at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u) * v; };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const u = i / (w - 1), v = j / (h - 1), k = (j * w + i) * 4;
    const m = Math.sqrt((2 * u - 1) ** 2 + .004), f = v - (tip + (1 - tip) * Math.min(1, m));   // above 0: the flap, its tip rounded
    let l = .9 + (soft(i / 46, j / 46) - .5) * .09 + (soft(i / 5, j / 9) - .5) * .05 + (Math.random() - .5) * .035;
    if (f > 0) l += .05 - .1 * Math.exp(-f * 60); else l -= .42 * Math.exp(f * 26);             // light on the fold, shadow under it
    const low = Math.abs(v - tip * 1.12 * (1 - Math.abs(2 * u - 1)) - .02); if (f < 0) l -= .07 * Math.exp(-low * 90);   // the lower folds
    const edge = Math.min(u, 1 - u, (1 - v) * H / W); l -= .16 * Math.exp(-edge * 42);
    px[k] = 255 * Math.min(1, l * 1.0); px[k + 1] = 255 * Math.min(1, l * .93); px[k + 2] = 255 * Math.min(1, l * .78); px[k + 3] = 255;
  }
  const t = new DataTexture(px, w, h); t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
  t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  const g = new BoxGeometry(W, H, W * .012, 1, 14, 1).translate(0, H / 2, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + (p.getY(i) / H) ** 2 * H * .07);
  g.computeVertexNormals();
  // what has gone past the lip of the slot is inside the box, and is not drawn: otherwise it would come out through the door while it falls
  const mt = new MeshStandardMaterial({ map: t, roughness: .95, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .22 }), cut = { value: -1 };
  mt.onBeforeCompile = (s) => { s.uniforms.uCut = cut;
    s.vertexShader = 'varying float vCut;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vCut = position.y;');
    s.fragmentShader = 'varying float vCut; uniform float uCut;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', 'if (vCut < uCut) discard;\n  #include <clipping_planes_fragment>'); };
  const e = new Mesh(g, mt); e.userData.cut = cut; return e;
}
function mountProp(cv) {
  const r = new WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  r.outputColorSpace = SRGBColorSpace; r.setClearColor(0x000000, 0);
  const sc = new Scene();
  sc.add(new HemisphereLight(0xcfe9dc, 0x3a2a30, 1.6));
  const k = new DirectionalLight(0xffd9a8, 2.6); k.position.set(-3, 5, 4); sc.add(k);
  const rm = new DirectionalLight(0x7fd8ff, 1.2); rm.position.set(4, 2, -4); sc.add(rm);
  const cam = new PerspectiveCamera(30, 1, .01, 50);
  const holder = new Group(); sc.add(holder);
  watchOver(cv, () => still(cv));
  const hit = cv.closest('.mbox') || cv;           // the mailbox's canvas is larger than the mailbox: only the box itself reacts
  let turn = 0;                                    // beside the text it looks towards it
  let ready = false, on = false, hover = 0, hv = 0, wig = 0, dragX = 0, drag = null, rot = 0;
  // energy outline around the statue on the desk, flowing through the colours of the software in the toolkit
  let aura = null;
  const auraMat = new ShaderMaterial({
    side: BackSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uT: { value: 0 }, uI: { value: .8 }, uW: { value: .032 }, uS: { value: 1 } },
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float uW;
      void main(){ vP = position; vec3 p = position + normal * uW;
        vec4 mv = modelViewMatrix * vec4(p, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float uT; uniform float uI; uniform float uS;
      vec3 pal(float i){ i = mod(i, 8.);
        if (i < 1.) return vec3(.94,.59,.18);  // ZBrush
        if (i < 2.) return vec3(.22,.65,.80);  // Maya
        if (i < 3.) return vec3(.18,.85,.63);  // Painter
        if (i < 4.) return vec3(1.,.28,.07);   // Houdini
        if (i < 5.) return vec3(.19,.66,1.);   // Photoshop
        if (i < 6.) return vec3(.56,.88,.42);  // Stager
        if (i < 7.) return vec3(.91,.49,.05);  // Blender
        return vec3(.86,.89,1.); }             // Unreal
      void main(){
        // only the statue: a box above the table top, around the bust
        float inX = smoothstep(-.04, .02, vP.x) * (1. - smoothstep(.62, .68, vP.x));
        float inZ = smoothstep(-.46, -.40, vP.z) * (1. - smoothstep(.14, .2, vP.z));
        float inY = smoothstep(.2, .32, vP.y);
        float m = inX * inZ * inY; if (m < .01) discard;
        float ang = atan(vP.z + .13, vP.x - .31);
        float f = vP.y * 5. + ang * .8 - uT * .6;
        float k = fract(f); vec3 col = mix(pal(floor(f)), pal(floor(f) + 1.), smoothstep(.3, .7, k));
        float flow = .55 + .45 * sin(vP.y * 40. - uT * 5. + ang * 3.);
        float rim = pow(1. - abs(dot(vN, vV)), 1.5 * uS);
        vec3 c = col * m * flow * (.35 / uS + rim) * uI / uS;
        float a = clamp(max(c.r, max(c.g, c.b)), .001, 1.);   // transparent canvas: alpha follows brightness, no dark fringe
        gl_FragColor = vec4(c / a, a); }`
  });
  const haloMat = auraMat.clone(); haloMat.uniforms.uW.value = .075; haloMat.uniforms.uS.value = 2.2;
  // fireflies slipping out of the mailbox slot, a few at a time, rising and fading around it
  let sw = null;
  // the letter waits half out of the slot: it peeks out now and then, comes up under the pointer and drops in with a click
  let env = null, lift = 0, gone = 0, IN = 0, up = 0, was = 0, late = 0, shake = 0; const FALL = matchMedia('(hover:hover) and (pointer:fine)').matches ? .42 : .62;   // up, was: where the letter was at the click, and how fast it was moving
  const SW = 11, swPos = new Float32Array(SW * 3), swA = new Float32Array(SW), swS = new Float32Array(SW);
  const swV = [], swLife = new Float32Array(SW), swAge = new Float32Array(SW).fill(1e9), swPh = new Float32Array(SW);
  for (let i = 0; i < SW; i++) swV.push(new Vector3());
  const swGeo = new BufferGeometry();
  swGeo.setAttribute('position', new BufferAttribute(swPos, 3)); swGeo.setAttribute('a', new BufferAttribute(swA, 1));
  swGeo.setAttribute('size', new BufferAttribute(swS, 1));
  const swMat = new ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, uniforms: { uPix: { value: 1 } },
    vertexShader: `attribute float a; attribute float size; varying float vA; uniform float uPix;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv;
        gl_PointSize = size * uPix * 60. / -mv.z; vec2 e = abs(gl_Position.xy / gl_Position.w); vA = a * (1. - smoothstep(.7, .9, max(e.x, e.y))); }`,   // out before the edge of the canvas cuts it
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - .5);
        float g = 1. - smoothstep(0., .5, d); g *= g; float core = 1. - smoothstep(0., .12, d);
        vec3 c = mix(vec3(.62, 1., .45), vec3(1., 1., .85), core) * (g + core) * vA;
        float al = clamp(max(c.r, max(c.g, c.b)), .001, 1.);   // transparent canvas: alpha follows brightness
        gl_FragColor = vec4(c / al, al); }`
  });
  const name = cv.dataset.model.replace('.glb', ''), piece = name === 'mailbox' ? 'post' : name;
  fetched(loader, cv.dataset.model, piece).then(async (g) => {
    await honestModel(r, g, name).catch(() => {});
    const m = g.scene; m.updateMatrixWorld(true);
    const box = new Box3().setFromObject(m), size = box.getSize(new Vector3()), c = box.getCenter(new Vector3());
    m.position.sub(c); holder.add(m);
    if (cv.dataset.aura) m.traverse((o) => { if (o.isMesh && !aura) { aura = new Mesh(o.geometry, auraMat); o.add(aura); o.add(new Mesh(o.geometry, haloMat)); } });
    if (cv.dataset.flies && !reduce) { sw = { size, mouth: new Vector3(0, size.y * .11, size.z * .5) };
      const pts = new Points(swGeo, swMat); pts.frustumCulled = false; sc.add(pts); }
    if (name === 'mailbox') {
      // the slot is a real opening: the letter rests on its lower lip and leans out in front of the bar above
      const W = size.x * .42, H = W * .66, lip = new Group(); lip.position.set(-size.x * .004, size.y * .074, size.z * .35); lip.rotation.set(.3, 0, -.03);
      env = letter(W, H); env.userData.y = -H * .24; IN = -H * .84; env.position.y = env.userData.y; lip.add(env); holder.add(lip);
    }
    const d = size.length() * (+cv.dataset.dist || 1.55);
    cam.position.set(0, size.y * .22, d); cam.lookAt(0, 0, 0);
    // drawn once behind the loading screen, so it does not stutter when the page reaches it
    fit(); try { await r.compileAsync(sc, cam); } catch (e) { /* it compiles at the first frame */ }
    r.render(sc, cam); ready = true; cv.classList.add('ready');
  }).catch(() => cv.classList.add('fb')).then(() => part(piece, 1));   // model missing: show the still
  // resize only when the canvas really changes size: phone address bars fire resize events while scrolling,
  // and resetting the canvas each time blanks it for a frame (flicker)
  let fw = 0, fh = 0, had = eco.dots;
  function fit() { const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h || (w === fw && h === fh)) return; fw = w; fh = h;
    r.setPixelRatio(Math.min(devicePixelRatio, 1.75, eco.dots)); r.setSize(w, h, false); swMat.uniforms.uPix.value = r.getPixelRatio() * h / 240; cam.aspect = w / h; cam.updateProjectionMatrix();
    turn = cv.dataset.turn && !(innerWidth <= 860 && innerWidth < innerHeight) ? +cv.dataset.turn : 0; }
  new IntersectionObserver((es) => { on = es[0].isIntersecting; if (on) fit(); }, { rootMargin: '100px' }).observe(cv);
  addEventListener('resize', fit);
  const box = (e) => cv.dataset.model === 'mailbox.glb' && e.pointerType === 'touch';   // under a finger the mailbox stays still: only the letter moves
  hit.addEventListener('pointerenter', (e) => { if (box(e)) return; hover = 1; if (wig < .05) shake = 0; wig = 1; });
  hit.addEventListener('pointerleave', () => { hover = 0; drag = null; });
  let from = 0;                                    // a drag turns it, only a real click opens the mail
  hit.addEventListener('pointerdown', (e) => { drag = from = e.clientX; if (cv.dataset.model === 'mailbox.glb') return; if (wig < .05) shake = 0; wig = 1; });
  hit.addEventListener('click', (e) => { if (e.detail && Math.abs(e.clientX - from) > 6) e.preventDefault(); else if (env && !reduce && gone < 2) { gone = 3.2; up = lift; was = speed; } });   // a second tap does not start it again
  addEventListener('pointerup', () => { drag = null; });
  hit.addEventListener('pointermove', (e) => { if (drag != null) { dragX += (e.clientX - drag) * .012; drag = e.clientX; } });
  let lt = performance.now(), tt = 0, speed = 0;
  (function loop(now) {
    requestAnimationFrame(loop);
    const real = Math.min(.25, (now - lt) / 1000), dt = Math.min(.05, real); lt = now;
    if (!on || !ready || document.hidden || html.classList.contains('away')) return;
    if (!reduce) tt += dt;
    const rc = cv.getBoundingClientRect();
    const sp = MathUtils.clamp(1 - (rc.top + rc.height / 2) / vh, 0, 1);   // vh: steady height, not the one bars change   // 0 entering → 1 leaving
    hv += (hover - hv) * Math.min(1, dt * 4); wig = Math.max(0, wig - dt * 1.2);
    rot += ((-.7 + sp * 1.4 + turn + dragX) - rot) * Math.min(1, dt * 5);
    holder.rotation.y = rot + Math.sin(tt * .5) * .08;
    shake += dt * 18; holder.rotation.z = Math.sin(shake) * .04 * wig;   // it starts from still
    holder.position.y = Math.sin(tt * 1.1) * .03 + hv * .04;
    if (aura) { const I = .8 + hv * .7 + Math.sin(tt * 2.3) * .08; auraMat.uniforms.uT.value = haloMat.uniforms.uT.value = tt; auraMat.uniforms.uI.value = I; haloMat.uniforms.uI.value = I; }
    if (env) {
      const u = tt % 5.5; if (gone) late = 1; else if (u > 1.1) late = 0;
      const peek = u < 1.1 && !late ? Math.abs(Math.sin(u / 1.1 * Math.PI * 2)) * (1 - u / 1.6) * -IN * .13 : 0, rest = hv > .02 ? hv * -IN * .16 : peek, old = lift;
      gone = Math.max(0, gone - Math.min(.07, real));   // true time, the mail opens when the letter is in on slow phones too; but if the phone stops for a moment the letter waits, it does not jump
      if (gone) {
        // one movement only: from where it is, slowly at first and then faster, like something let go. After a while another one comes up
        const k = Math.min(1, (3.2 - gone) / FALL);
        lift = gone < .9 ? MathUtils.lerp(IN, rest, MathUtils.smootherstep(.9 - gone, 0, .9)) : up + (IN - up) * k * k + was * FALL * k * (1 - k) ** 2;
      } else lift += (rest - lift) * Math.min(1, dt * 7);
      if (dt) speed = (lift - old) / dt;
      env.position.y = env.userData.y + lift; env.userData.cut.value = IN * .05 - env.position.y; env.visible = lift > IN * .97;
    }
    if (sw) {
      holder.updateMatrixWorld(true);
      const free = []; for (let i = 0; i < SW; i++) if (swAge[i] > swLife[i]) free.push(i);
      // a steady trickle, two or three a second
      if (free.length && Math.random() < dt * 2.6) {
        const i = free[0], z = sw.size;
        const p = new Vector3(R(-.28, .28) * z.x, sw.mouth.y + R(-.02, .02) * z.y, sw.mouth.z).applyMatrix4(holder.matrixWorld);
        swPos.set([p.x, p.y, p.z], i * 3);
        swV[i].set(R(-.08, .08) * z.x, R(.18, .3) * z.y, R(.12, .22) * z.z).applyQuaternion(holder.quaternion);
        swAge[i] = 0; swLife[i] = R(2.4, 3.8); swPh[i] = R(0, 60); swS[i] = R(.8, 1.4);
      }
      for (let i = 0; i < SW; i++) {
        if (swAge[i] > swLife[i]) { swA[i] = 0; continue; }
        swAge[i] += dt; const t = swAge[i], ph = swPh[i], k = i * 3, z = sw.size;
        swV[i].z *= Math.exp(-dt * 1.5);                                          // pushed out of the slot, then drifting
        swPos[k] += (swV[i].x + Math.sin(t * 2.1 + ph) * .12 * z.x) * dt;
        swPos[k + 1] += swV[i].y * dt;
        swPos[k + 2] += (swV[i].z + Math.cos(t * 1.7 + ph) * .06 * z.z) * dt;
        const life = swLife[i], blink = .6 + .4 * Math.sin(t * 5 + ph);
        swA[i] = Math.min(1, t / .35) * Math.min(1, (life - t) / 1.1) * blink;
      }
      swGeo.attributes.position.needsUpdate = swGeo.attributes.a.needsUpdate = swGeo.attributes.size.needsUpdate = true;
    }
    if (had !== eco.dots) { had = eco.dots; fw = 0; fit(); }
    r.render(sc, cam);
  })(lt);
}
document.querySelectorAll('canvas.prop').forEach((c) => { try { mountProp(c); } catch (e) { c.classList.add('fb'); part(c.dataset.model === 'mailbox.glb' ? 'post' : 'desk', 1); } });
