// Stylized floating-island world, rendered behind the portfolio.
// Alessio's island model floats in a night sky with fireflies; small props (desk, mailbox) live in the sections.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Fog, Group, Mesh, Points, SphereGeometry, BufferGeometry,
  Float32BufferAttribute, ShaderMaterial, HemisphereLight, DirectionalLight, BackSide, AdditiveBlending,
  Vector3, MathUtils, SRGBColorSpace, Box3, FileLoader, Texture, DataTexture, LinearFilter,
  LinearMipmapLinearFilter, BufferAttribute, BoxGeometry, MeshStandardMaterial, WebGLRenderTarget, Camera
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
const camera = new PerspectiveCamera(40, 1, 0.1, 200);

/* ---------- helpers ---------- */
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const R = (a, b) => a + rnd() * (b - a);
const C = (h) => new Color(h);

/* ---------- sky ---------- */
const sky = new Mesh(new SphereGeometry(90, 32, 16), new ShaderMaterial({
  side: BackSide, depthWrite: false, fog: false,
  uniforms: { uTime: { value: 0 } },
  vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `varying vec3 vP; uniform float uTime;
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
      gl_FragColor = vec4(col,1.);
    }`
}));
scene.add(sky);


/* ---------- lights ---------- */
scene.add(new HemisphereLight(0x9fd6c4, 0x2a1a2c, 1.25));
const sun = new DirectionalLight(0xffd59a, 2.4); sun.position.set(-6, 9, 5); scene.add(sun);
const rim = new DirectionalLight(0x7dffb4, 1.9); rim.position.set(5, 3, -8); scene.add(rim);

/* ---------- island (Alessio's model) ---------- */
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const MODELS = new URL('models/', import.meta.url).href;
const world = new Group(); scene.add(world);
const isle = new Group(); world.add(isle);
const distant = [];
let isleIn = -1;                                   // time the island appeared (pop-in)
// the island arrives in pieces, one after the other, so each rune of the loading screen is one real piece:
// shape → colour + roughness → relief (normal map); the textures are applied to the shape as they land
const part = (k, p) => dispatchEvent(new CustomEvent('world-part', { detail: { k, p } }));
const SIZE = { shape: 820600, color: 356514, rough: 123274, normal: 1270510, post: 159244, desk: 533444 };   // bytes, used when the server sends no length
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
    const b = await fetched(fileLoader, 'island-' + k + '.webp', k);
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
    rules.set(src, `${at},.modal ${at}{filter:${b || 'none'}}.about ${at}{filter:grayscale(1) ${b}}`);
  };
  const write = (usual) => { lift.textContent = `.modal img{filter:brightness(${(1 / usual).toFixed(3)})}` + [...rules.values()].join(''); };
  let probe = null;
  const measure = async () => { try { probe = probe || await get('alessio.webp'); const k = light(probe) / PORTRAIT; return k < .92 && k > .4 ? k : 1; } catch (e) { return 1; } };
  const check = async (first) => {
    const usual = await first, on = usual < 1; root.classList.toggle('dimmed', on); lift.disabled = !on; if (!on) return;
    write(usual);
    await Promise.all([...document.querySelectorAll('main img')].map((i) => right(i.getAttribute('src'), usual))); write(usual);
    // the other views of each project, seen only when it is opened: right after, without keeping anyone waiting
    const more = typeof PROJECTS === 'undefined' ? [] : PROJECTS.flatMap((p) => [p.cover, ...p.images]);
    (async () => { for (const s of more) await right(s, usual); write(usual); })();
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
const failed = () => { gone = true; document.documentElement.classList.add('no-world'); canvas.replaceWith(canvas.cloneNode(false)); dispatchEvent(new Event('world-ready')); };
fetched(loader, 'island-shape.glb', 'shape').then((g) => {
  part('shape', 1);
  const m = g.scene; m.scale.setScalar(5); m.position.y = .5; isle.add(m);
  [[-19, 8, -24, .3, 1], [15, 6, -26, .24, 2.2], [22, -3, -14, .2, 4], [-24, -5, -10, .22, 5.5]].forEach(([x, y, z, s, r]) => {
    const c = m.clone(); c.position.set(0, 0, 0); const h = new Group(); h.add(c); h.scale.setScalar(s); h.rotation.y = r;
    h.position.set(x, y, z); h.userData = { y, bob: r }; scene.add(h); distant.push(h);
  });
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
    warm.catch(() => {}).then(() => islet(m, mat)).then(() => { stage('gpu');
      // one real frame drawn with everything in place, then the world is ready
      requestAnimationFrame(() => requestAnimationFrame(() => stage('ready'))); });
  });
}).catch(failed);
/* ---------- the island in small, floating between the skills and the contacts ---------- */
// it has a canvas of its own in the page, so it scrolls exactly with the words under it. Nothing more to download: same shape,
// and the textures already on the GPU, copied at a smaller size
function smaller(t, n, srgb) {
  const rt = new WebGLRenderTarget(n, n, { depthBuffer: false }), px = new Uint8Array(n * n * 4), g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const q = new Mesh(g, new ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: t } },
    vertexShader: 'varying vec2 u; void main(){ u = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D t; varying vec2 u; void main(){ vec3 c = texture2D(t, u).rgb; gl_FragColor = vec4(${srgb ? 'mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c))' : 'c'}, 1.); }` }));
  q.frustumCulled = false; const s = new Scene(); s.add(q);
  try { renderer.setRenderTarget(rt); renderer.render(s, new Camera()); renderer.readRenderTargetPixels(rt, 0, 0, n, n, px); }
  finally { renderer.setRenderTarget(null); rt.dispose(); g.dispose(); q.material.dispose(); }
  const d = new DataTexture(px, n, n); if (srgb) d.colorSpace = SRGBColorSpace; d.wrapS = t.wrapS; d.wrapT = t.wrapT; d.channel = t.channel; d.anisotropy = 4;
  d.magFilter = LinearFilter; d.minFilter = LinearMipmapLinearFilter; d.generateMipmaps = true; d.needsUpdate = true; return d;
}
async function islet(model, mat) {
  const cv = document.querySelector('.islet'); if (!cv || cv.dataset.on) return;
  cv.dataset.on = 1;
  try {
    const r = new WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); r.outputColorSpace = SRGBColorSpace; r.setClearColor(0x000000, 0);
    const sc = new Scene(); sc.add(new HemisphereLight(0x9fd6c4, 0x2a1a2c, 1.25));
    const a = sun.clone(), b = rim.clone(); sc.add(a, b);
    const skin = mat.clone();
    const n = cv.clientHeight * Math.min(devicePixelRatio, 1.75) > 640 ? 2048 : 1024;   // sharp on a big screen, light on a phone
    if (mat.map) skin.map = smaller(mat.map, n, true);
    if (mat.normalMap) skin.normalMap = smaller(mat.normalMap, n);
    if (mat.roughnessMap) skin.roughnessMap = skin.metalnessMap = smaller(mat.roughnessMap, 512);
    const m = model.clone(); m.traverse((o) => { if (o.isMesh) o.material = skin; }); m.updateMatrixWorld(true);
    const box = new Box3().setFromObject(m), z = box.getSize(new Vector3()), c = box.getCenter(new Vector3());
    m.position.sub(c); const h = new Group(); h.add(m); sc.add(h);
    const D = z.y * 2.6, cam = new PerspectiveCamera(2 * Math.atan(z.y * .6 / D) * 180 / Math.PI, 1, .1, D * 3);
    cam.position.set(0, D * .1, D); cam.lookAt(0, 0, 0);
    let fw = 0, fh = 0, on = false, drag = null, dx = 0, rot = .12, tt = 0, lt = performance.now();
    const fit = () => { const w = cv.clientWidth, H = cv.clientHeight; if (!w || !H || (w === fw && H === fh)) return; fw = w; fh = H;
      r.setPixelRatio(Math.min(devicePixelRatio, 1.75)); r.setSize(w, H, false); cam.aspect = w / H; cam.updateProjectionMatrix(); };
    const draw = () => { h.rotation.y = rot + (reduce ? 0 : Math.sin(tt * .32) * .16); h.rotation.z = reduce ? 0 : Math.sin(tt * .47) * .012; h.position.y = reduce ? 0 : Math.sin(tt * .7) * z.y * .016; r.render(sc, cam); };
    fit(); try { await r.compileAsync(sc, cam); } catch (e) { /* it compiles at the first frame */ }
    draw(); cv.classList.add('ready');
    new IntersectionObserver((es) => { on = es[0].isIntersecting; if (on) fit(); }, { rootMargin: '80px' }).observe(cv); addEventListener('resize', fit);
    cv.addEventListener('pointerdown', (e) => { drag = e.clientX; }); addEventListener('pointerup', () => { drag = null; }); addEventListener('pointercancel', () => { drag = null; });
    cv.addEventListener('pointermove', (e) => { if (drag != null) { dx += (e.clientX - drag) * .012; drag = e.clientX; } });
    (function loop(now) { requestAnimationFrame(loop); const dt = Math.min(.05, (now - lt) / 1000); lt = now;
      if (!on || document.hidden) return;
      tt += dt; const q = cv.getBoundingClientRect(), sp = MathUtils.clamp(1 - (q.top + q.height / 2) / vh, 0, 1);
      rot += (.42 - sp * .6 + dx - rot) * Math.min(1, dt * 5); draw(); })(lt);
  } catch (e) { cv.classList.add('fb'); }                       // no room for it: its still picture
}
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
const N = narrow() ? 70 : 150;
const fly = new BufferGeometry();
{ const pos = [], col = [], size = [], ph = [];
  for (let i = 0; i < N; i++) { const a = R(0, 6.3), d = R(2, 11); pos.push(Math.cos(a) * d, R(-3, 7), Math.sin(a) * d);
    const c = rnd() < .75 ? C('#ffd27a') : C('#9ff5d8'); col.push(c.r, c.g, c.b); size.push(R(.12, .3)); ph.push(R(0, 60)); }
  fly.setAttribute('position', new Float32BufferAttribute(pos, 3)); fly.setAttribute('col', new Float32BufferAttribute(col, 3));
  fly.setAttribute('size', new Float32BufferAttribute(size, 1)); fly.setAttribute('ph', new Float32BufferAttribute(ph, 1)); }
const flyMat = glowMat.clone();
flyMat.vertexShader = `attribute float size; attribute vec3 col; attribute float ph; varying vec3 vC; varying float vA; uniform float uTime; uniform float uPix;
  void main(){ vec3 p = position; float t = uTime * .35 + ph;
    p += vec3(sin(t) * .6 + sin(t * 2.3) * .2, sin(t * .7) * .5, cos(t * .9) * .6);
    vec4 mv = modelViewMatrix * vec4(p,1.); gl_Position = projectionMatrix * mv;
    gl_PointSize = size * uPix * 300. / -mv.z; vC = col; vA = pow(.5 + .5 * sin(uTime * 2.2 + ph * 3.), 2.); }`;
const flies = new Points(fly, flyMat); world.add(flies);

/* ---------- a swarm that leaves the small island and goes down, past the words, towards the mailbox ---------- */
const SWARM = 64, swarm = { k: [], v: [], a: [], b: [], y: null }, trail = new BufferGeometry(), bye = document.querySelector('.bye'), small = document.querySelector('.islet'), post = document.querySelector('.mbox');
{ const size = [], ph = [], hue = [];
  for (let i = 0; i < SWARM; i++) { swarm.k.push(rnd()); swarm.v.push(R(.035, .075)); swarm.a.push(R(-1, 1)); swarm.b.push(R(0, 60)); size.push(.45 + rnd() * rnd() * 1.35); ph.push(R(0, 60)); hue.push(rnd() < .8 ? [.5, 1, .38] : [1, .82, .45]); }
  swarm.hue = hue; trail.setAttribute('position', new BufferAttribute(new Float32Array(SWARM * 3), 3)); trail.setAttribute('col', new BufferAttribute(new Float32Array(SWARM * 3), 3));
  trail.setAttribute('size', new Float32BufferAttribute(size, 1)); trail.setAttribute('ph', new Float32BufferAttribute(ph, 1)); }
const swarmPts = new Points(trail, glowMat); swarmPts.frustumCulled = false; swarmPts.visible = false; scene.add(swarmPts);
function stepSwarm(dt) {
  const q = bye && !reduce && shown > .004 ? bye.getBoundingClientRect() : null, e = q && q.height > 0 ? post.getBoundingClientRect() : null, up = e && e.bottom > 0 && q.top < H;
  swarmPts.visible = !!up; if (!up) { swarm.y = null; return; }
  swarm.y = swarm.y === null || Math.abs(q.top - swarm.y) > H ? q.top : swarm.y + (q.top - swarm.y) * Math.min(1, dt * 14);   // they follow the page a little late, as things in the air do
  const ox = camera.view?.offsetX || 0, oy = camera.view?.offsetY || 0;   // the picture is framed off centre on wide screens
  const D = 14, u = 2 * D * Math.tan(camera.fov * Math.PI / 360) / H, p = trail.attributes.position, c = trail.attributes.col, i0 = small.getBoundingClientRect(), x0 = i0.left + i0.width / 2 - W / 2, x1 = e.left + e.width / 2 - W / 2, ww = x1 - x0 > W * .1 ? Math.min(W * .3, H * .48) : W, from = i0.top - q.top + i0.height * .55, len = e.top + e.height * .42 - q.top - from;   // from the foot of the island to the slot of the mailbox
  for (let i = 0; i < SWARM; i++) {
    let k = swarm.k[i] += swarm.v[i] * dt; if (k > 1) k = swarm.k[i] = 0;
    const w = 1 - k * k * .92, x = x0 + (x1 - x0) * MathUtils.smoothstep(k, .12, .8) + (Math.sin(k * 9 + 2.4) * .3 * w + swarm.a[i] * .16 * w + Math.sin(t * .9 + swarm.b[i]) * .025) * ww;
    const y = swarm.y + from + k * len + Math.sin(t * 1.3 + swarm.b[i] * 2) * 7, f = Math.min(1, k * 7) * Math.min(1, (1 - k) * 9);
    p.setXYZ(i, (x + ox) * u, (H / 2 - y - oy) * u, -D); c.setXYZ(i, swarm.hue[i][0] * f, swarm.hue[i][1] * f, swarm.hue[i][2] * f);
  }
  p.needsUpdate = c.needsUpdate = true; swarmPts.position.copy(camera.position); swarmPts.quaternion.copy(camera.quaternion);
}

/* ---------- layout, scroll and pointer ---------- */
let W = 0, H = 0, vh = innerHeight;
// size to the canvas itself (100lvh): on phones the address bar hiding fires resize events
// but the canvas keeps its size, so nothing jumps or stretches while scrolling
function resize() {
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  if (w === W && h === H) return;
  if (w !== W) vh = innerHeight;                   // scroll pacing changes only on rotation/real resizes
  W = w; H = h;
  const pr = Math.min(devicePixelRatio || 1, narrow() ? 1.5 : 1.75);
  renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
  glowMat.uniforms.uPix.value = flyMat.uniforms.uPix.value = pr * H / 900;
  camera.aspect = W / H; camera.fov = W < H ? 58 : 40; camera.updateProjectionMatrix();
}
resize(); addEventListener('resize', resize);

let sy = scrollY, mx = 0, my = 0, cmx = 0, cmy = 0, cs = scrollY;
addEventListener('scroll', () => { sy = scrollY; }, { passive: true });
addEventListener('pointermove', (e) => { mx = e.clientX / W * 2 - 1; my = e.clientY / H * 2 - 1; }, { passive: true });

// where the contact section sits in the page (measured again whenever the page changes height)
const contact = document.querySelector('.last');           // where the contacts begin, the pause before them included
let cTop = 1e9;
const measure = () => { cTop = contact.getBoundingClientRect().top + scrollY; };
measure(); new ResizeObserver(measure).observe(document.body);
let shown = 1;

const look = new Vector3();
let last = performance.now(), t = 0, visible = true;
document.addEventListener('visibilitychange', () => { visible = !document.hidden; last = performance.now(); });

function frame(now) {
  if (gone) return;
  requestAnimationFrame(frame);
  if (!visible) return;
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (!reduce) t += dt;
  cs += (sy - cs) * Math.min(1, dt * 6);           // smoothed scroll
  cmx += (mx - cmx) * Math.min(1, dt * 2.5); cmy += (my - cmy) * Math.min(1, dt * 2.5);

  const hero = MathUtils.clamp(cs / vh, 0, 1.4);   // 0 → 1 while leaving the hero
  const ap = MathUtils.smoothstep(cs / vh, 0, 1.8);  // approach: 0 at top → 1 close to the island
  const max = Math.max(1, document.documentElement.scrollHeight - vh), deep = cs / max; // whole page 0 → 1
  const n = W <= 860 && W < H;                     // same switch as the page: centred layout on upright phones and tablets

  // the contact section opens on the sky alone, with the mailbox. The island fades out under the dark sections
  // and is not there when the sky returns, so it is never seen going away
  const A = cTop - vh, fin = cs > A - .3 * vh ? 1 : 0;
  const veil = Math.max(1 - MathUtils.smoothstep(cs, A - .8 * vh, A - .5 * vh), MathUtils.smoothstep(cs, A - .08 * vh, A + .25 * vh));
  if (Math.abs(veil - shown) > .004 || (veil !== shown && (veil === 0 || veil === 1))) { shown = veil; canvas.style.opacity = veil; }
  if (isle.visible === !!fin) { isle.visible = !fin; distant.forEach((g) => { g.visible = !fin; }); }

  // camera: starts wide on the island, swings round and down as you scroll
  const ang = (fin ? -.1 + Math.sin(t * .22) * .07 : -.25 + ap * .75 + deep * .5) + cmx * .12;
  // phones with a short visible area (Safari bars) get the island a little further away, below the button
  const short = n ? MathUtils.clamp((2.05 - H / W) * 7, 0, 5) : 0;
  const near = n ? 13 : 10, far = n ? (W > 600 ? 17 : 23) + short : 17.5;
  const dist = fin ? 16 : far - ap * (far - near);
  const ht = (fin ? 2.8 : 2.8 + ap * .6 - deep * 3) - cmy * .6;
  camera.position.set(Math.sin(ang) * dist, ht, Math.cos(ang) * dist);
  look.set(0, fin ? 1.2 : 1.2 + ap * 1.4 - deep * 1.5, 0);
  camera.lookAt(look);
  // on wide screens keep the island to the right of the text, at both ends of the page
  const open = Math.max(1 - ap, fin);
  const ox = n ? 0 : open * -.25 * W, oy = n ? -H * (.108 + short * .012) * (1 - ap) : H * .05 * open;
  camera.setViewOffset(W, H, ox, oy, W, H);

  // life
  world.position.y = Math.sin(t * .6) * .25;
  world.rotation.y = t * .03;
  if (isleIn >= 0 && isleIn < 1) { isleIn = Math.min(1, isleIn + dt / 1.4); const e = 1 - Math.pow(1 - isleIn, 3); isle.scale.setScalar(.6 + .4 * e); isle.position.y = (1 - e) * -3; }
  if (distant[3]) distant[3].scale.setScalar(Math.max(.001, .22 * (1 - open)));   // this one would drift behind the text at both ends of the page
  distant.forEach((g) => { g.position.y = g.userData.y + Math.sin(t * .4 + g.userData.bob) * .5; });
  glowMat.uniforms.uTime.value = flyMat.uniforms.uTime.value = sky.material.uniforms.uTime.value = t;

  stepSwarm(dt);
  if (shown > .004) renderer.render(scene, camera);   // nothing to draw while it is covered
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
  return new Mesh(g, new MeshStandardMaterial({ map: t, roughness: .95, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .22 }));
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
  let env = null, lift = 0, gone = 0, IN = 0;
  const SW = 28, swPos = new Float32Array(SW * 3), swA = new Float32Array(SW), swS = new Float32Array(SW);
  const swV = [], swLife = new Float32Array(SW), swAge = new Float32Array(SW).fill(1e9), swPh = new Float32Array(SW);
  for (let i = 0; i < SW; i++) swV.push(new Vector3());
  const swGeo = new BufferGeometry();
  swGeo.setAttribute('position', new BufferAttribute(swPos, 3)); swGeo.setAttribute('a', new BufferAttribute(swA, 1));
  swGeo.setAttribute('size', new BufferAttribute(swS, 1));
  const swMat = new ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, uniforms: { uPix: { value: 1 } },
    vertexShader: `attribute float a; attribute float size; varying float vA; uniform float uPix;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv;
        gl_PointSize = size * uPix * 60. / -mv.z; vA = a; }`,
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
  let fw = 0, fh = 0;
  function fit() { const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h || (w === fw && h === fh)) return; fw = w; fh = h;
    r.setPixelRatio(Math.min(devicePixelRatio, 1.75)); r.setSize(w, h, false); swMat.uniforms.uPix.value = r.getPixelRatio() * h / 240; cam.aspect = w / h; cam.updateProjectionMatrix();
    turn = cv.dataset.turn && !(innerWidth <= 860 && innerWidth < innerHeight) ? +cv.dataset.turn : 0; }
  new IntersectionObserver((es) => { on = es[0].isIntersecting; if (on) fit(); }, { rootMargin: '100px' }).observe(cv);
  addEventListener('resize', fit);
  hit.addEventListener('pointerenter', () => { hover = 1; wig = 1; });
  hit.addEventListener('pointerleave', () => { hover = 0; drag = null; });
  let from = 0;                                    // a drag turns it, only a real click opens the mail
  hit.addEventListener('pointerdown', (e) => { drag = from = e.clientX; wig = 1; });
  hit.addEventListener('click', (e) => { if (e.detail && Math.abs(e.clientX - from) > 6) e.preventDefault(); else if (env && !reduce) gone = 3.2; });
  addEventListener('pointerup', () => { drag = null; });
  hit.addEventListener('pointermove', (e) => { if (drag != null) { dragX += (e.clientX - drag) * .012; drag = e.clientX; } });
  let lt = performance.now(), tt = 0;
  (function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(.05, (now - lt) / 1000); lt = now;
    if (!on || !ready || document.hidden) return;
    if (!reduce) tt += dt;
    const rc = cv.getBoundingClientRect();
    const sp = MathUtils.clamp(1 - (rc.top + rc.height / 2) / vh, 0, 1);   // vh: steady height, not the one bars change   // 0 entering → 1 leaving
    hv += (hover - hv) * Math.min(1, dt * 4); wig = Math.max(0, wig - dt * 1.2);
    rot += ((-.7 + sp * 1.4 + turn + dragX) - rot) * Math.min(1, dt * 5);
    holder.rotation.y = rot + Math.sin(tt * .5) * .08;
    holder.rotation.z = Math.sin(tt * 18) * .04 * wig;
    holder.position.y = Math.sin(tt * 1.1) * .03 + hv * .04;
    if (aura) { const I = .8 + hv * .7 + Math.sin(tt * 2.3) * .08; auraMat.uniforms.uT.value = haloMat.uniforms.uT.value = tt; auraMat.uniforms.uI.value = I; haloMat.uniforms.uI.value = I; }
    if (env) {
      const u = tt % 5.5, peek = u < 1.1 ? Math.abs(Math.sin(u / 1.1 * Math.PI * 2)) * (1 - u / 1.6) * -IN * .13 : 0;
      gone = Math.max(0, gone - dt);
      lift += ((gone ? IN : hv > .02 ? hv * -IN * .16 : peek) - lift) * Math.min(1, dt * (gone ? 11 : 7));
      env.position.y = env.userData.y + lift; env.visible = lift > IN * .97;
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
    r.render(sc, cam);
  })(lt);
}
document.querySelectorAll('canvas.prop').forEach((c) => { try { mountProp(c); } catch (e) { c.classList.add('fb'); part(c.dataset.model === 'mailbox.glb' ? 'post' : 'desk', 1); } });
