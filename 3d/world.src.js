// Stylized floating-island world, rendered behind the portfolio.
// Alessio's island model floats in a night sky with fireflies; the mailbox hangs on its tree. The desk lives in the toolkit section.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Fog, Group, Mesh, Points, SphereGeometry, BufferGeometry,
  Float32BufferAttribute, ShaderMaterial, HemisphereLight, DirectionalLight, PointLight, BackSide, AdditiveBlending,
  Vector3, MathUtils, SRGBColorSpace, Box3, FileLoader, Texture, DataTexture, LinearFilter,
  LinearMipmapLinearFilter, BufferAttribute
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// loading stages the loading screen listens to: engine → island parts (world-part) → island → gpu → ready
const stage = (n) => dispatchEvent(new Event('world-' + n));
stage('engine');
const canvas = document.getElementById('world');
const narrow = () => innerWidth < 760;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

let renderer;
try {
  renderer = new WebGLRenderer({ canvas, antialias: !narrow(), alpha: false, powerPreference: 'high-performance' });
} catch (e) { document.documentElement.classList.add('no-world'); dispatchEvent(new Event('world-ready')); throw e; }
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
const post = new Group(); isle.add(post);         // the mailbox, on the trunk between the branches
const lamp = new PointLight(0xffe2a0, 0, 2.1, 1.3); lamp.position.set(.05, .02, 1.05); post.add(lamp);   // the light of its fireflies on box and bark
let isleIn = -1;                                   // time the island appeared (pop-in)
// the island arrives in pieces, one after the other, so each rune of the loading screen is one real piece:
// shape → colour + roughness → relief (normal map); the textures are applied to the shape as they land
const part = (k, p) => dispatchEvent(new CustomEvent('world-part', { detail: { k, p } }));
const SIZE = { shape: 820600, color: 356514, rough: 123274, normal: 1270510 };   // bytes, used when the server sends no length
const prog = (k) => (e) => part(k, Math.min(1, e.loaded / (e.total || SIZE[k])));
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
let unpack = null;
const pixels = async (buf) => { unpack = unpack || import('./webp/webp.min.js'); return (await unpack).default(buf); };   // → { data, width, height }
// gives back the texture itself when it is right, otherwise the same one rebuilt from the file's own pixels (null if that fails)
async function honest(rd, t, key, bytes) {
  let a = null; try { a = average(rd, t); } catch (e) { /* cannot tell: keep it */ }
  const ref = AVG[key];
  if (!a || !ref || ref.every((c, i) => Math.abs(c - a[i]) < 8 + c * .09)) return t;
  try {
    const p = await pixels(await bytes()), d = new DataTexture(p.data, p.width, p.height);
    d.colorSpace = t.colorSpace; d.wrapS = t.wrapS; d.wrapT = t.wrapT; d.channel = t.channel; d.anisotropy = t.anisotropy;
    d.magFilter = LinearFilter; d.minFilter = LinearMipmapLinearFilter; d.generateMipmaps = true; d.flipY = false; d.needsUpdate = true;
    t.dispose(); return d;
  } catch (e) { return key === 'normal' || key === 'rough' ? null : t; }   // a matte tree is better than a shiny one
}
const tex = (k, space) => new Promise((ok) => fileLoader.load(MODELS + 'island-' + k + '.webp', async (b) => {
  let pic = null;
  if (bitmaps) try { pic = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch (e) { /* use the <img> */ }
  pic = pic || await viaImg(b);
  let t = null;
  if (pic) { t = new Texture(pic); t.flipY = false; if (space) t.colorSpace = space; t.needsUpdate = true; t = await honest(renderer, t, k, () => b.arrayBuffer()); }
  part(k, 1); ok(t);
}, prog(k), () => { part(k, 1); ok(null); }));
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
const failed = () => dispatchEvent(new Event('world-ready'));
loader.load(MODELS + 'island-shape.glb', (g) => {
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
  const hung = new Promise((ok) => loader.load(MODELS + 'mailbox.glb', async (g) => {
    await honestModel(renderer, g, 'mailbox').catch(() => {});
    const b = g.scene; b.updateMatrixWorld(true);
    const box = new Box3().setFromObject(b), size = box.getSize(new Vector3());
    b.position.sub(box.getCenter(new Vector3())); post.add(b);
    post.position.set(.1, 2.15, .13); post.scale.setScalar(.94);
    if (!reduce) letters(size);
    ok();
  }, undefined, ok));
  (async () => {
    const color = await tex('color', SRGBColorSpace); if (color) { mat.map = color; mat.color.set(0xffffff); }
    const rough = await tex('rough'); if (rough) { mat.roughnessMap = mat.metalnessMap = rough; mat.metalness = mat.roughness = 1; }
    const normal = await tex('normal'); if (normal) mat.normalMap = normal;
    mat.needsUpdate = true;
    await hung;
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
}, prog('shape'), failed);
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

/* ---------- the mailbox's fireflies: they live inside and slip out of the slot, a few at a time ---------- */
const SW = 32, swPos = new Float32Array(SW * 3), swA = new Float32Array(SW), swS = new Float32Array(SW);
const swV = Array.from({ length: SW }, () => new Vector3()), swLife = new Float32Array(SW), swAge = new Float32Array(SW).fill(1e9), swPh = new Float32Array(SW);
const swGeo = new BufferGeometry();
swGeo.setAttribute('position', new BufferAttribute(swPos, 3)); swGeo.setAttribute('a', new BufferAttribute(swA, 1)); swGeo.setAttribute('size', new BufferAttribute(swS, 1));
const swMat = new ShaderMaterial({
  transparent: true, depthWrite: false, depthTest: false, fog: false, blending: AdditiveBlending, uniforms: { uPix: { value: 1 }, uOn: { value: 1 } },
  vertexShader: `attribute float a; attribute float size; varying float vA; uniform float uPix;
    void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv;
      gl_PointSize = size * uPix * 300. / -mv.z; vA = a; }`,
  fragmentShader: `varying float vA; uniform float uOn; void main(){ float d = length(gl_PointCoord - .5);
      float g = 1. - smoothstep(0., .5, d); g *= g; float core = 1. - smoothstep(0., .12, d);
      gl_FragColor = vec4(mix(vec3(.62, 1., .45), vec3(1., 1., .85), core) * (g + core) * vA * uOn, 1.); }`
});
let box = null, burst = 0;
function letters(size) { box = size; const p = new Points(swGeo, swMat); p.frustumCulled = false; post.add(p); }
function stepLetters(dt) {
  if (!box) return;
  for (let i = 0; i < SW; i++) {
    if (swAge[i] > swLife[i]) {
      swA[i] = 0;
      if (burst < 1 && Math.random() > dt * 2.6 / 8) continue;                    // a steady trickle; a tap lets a handful out at once
      if (burst >= 1) burst--;
      swPos.set([R(-.28, .28) * box.x, (.11 + R(-.02, .02)) * box.y, box.z * .5], i * 3);
      swV[i].set(R(-.08, .08) * box.x, R(.18, .3) * box.y, R(.12, .22) * box.z);
      swAge[i] = 0; swLife[i] = R(2.4, 3.8); swPh[i] = R(0, 60); swS[i] = R(.17, .3);
      continue;
    }
    swAge[i] += dt; const a = swAge[i], ph = swPh[i], k = i * 3, life = swLife[i];
    swV[i].z *= Math.exp(-dt * 1.5);                                              // pushed out of the slot, then drifting
    swPos[k] += (swV[i].x + Math.sin(a * 2.1 + ph) * .12 * box.x) * dt;
    swPos[k + 1] += swV[i].y * dt;
    swPos[k + 2] += (swV[i].z + Math.cos(a * 1.7 + ph) * .06 * box.z) * dt;
    swA[i] = Math.min(1, a / .35) * Math.min(1, (life - a) / 1.1) * (.6 + .4 * Math.sin(a * 5 + ph));
  }
  swGeo.attributes.position.needsUpdate = swGeo.attributes.a.needsUpdate = swGeo.attributes.size.needsUpdate = true;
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
  glowMat.uniforms.uPix.value = flyMat.uniforms.uPix.value = swMat.uniforms.uPix.value = pr * H / 900;
  camera.aspect = W / H; camera.fov = W < H ? 58 : 40; camera.updateProjectionMatrix();
}
resize(); addEventListener('resize', resize);

let sy = scrollY, mx = 0, my = 0, cmx = 0, cmy = 0, cs = scrollY;
addEventListener('scroll', () => { sy = scrollY; }, { passive: true });
addEventListener('pointermove', (e) => { mx = e.clientX / W * 2 - 1; my = e.clientY / H * 2 - 1; }, { passive: true });

// the last scene: where the contact section and its text sit in the page (measured again whenever the page changes height)
const contact = document.getElementById('contact'), words = contact.querySelector('.in'), tap = document.getElementById('post');
let cTop = 1e9, wTop = 1e9;
const measure = () => { cTop = contact.getBoundingClientRect().top + scrollY; wTop = words.getBoundingClientRect().top + scrollY; };
measure(); new ResizeObserver(measure).observe(document.body);
const HOOK = new Vector3(.1, 2.15, .45), v = new Vector3();      // the front of the mailbox
let shown = 1;
if (tap) { tap.addEventListener('click', () => { burst = 9; }); tap.addEventListener('pointerenter', () => { burst = 4; }); }

const look = new Vector3();
let last = performance.now(), t = 0, visible = true;
document.addEventListener('visibilitychange', () => { visible = !document.hidden; last = performance.now(); });

function frame(now) {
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

  // before the contact scene the island fades out under the dark sections, moves to its last place unseen, and comes back
  const A = cTop - vh, fin = cs > A - .3 * vh ? 1 : 0;
  const veil = Math.max(1 - MathUtils.smoothstep(cs, A - .8 * vh, A - .5 * vh), MathUtils.smoothstep(cs, A - .08 * vh, A + .25 * vh));
  if (Math.abs(veil - shown) > .004 || (veil !== shown && (veil === 0 || veil === 1))) { shown = veil; canvas.style.opacity = veil; }
  const p = MathUtils.smoothstep(cs, A + .35 * vh, max);              // last scene: a slow walk up to the mailbox

  // camera: starts wide on the island, swings round and down as you scroll
  const ang = (fin ? -.12 + p * .1 + Math.sin(t * .22) * .07 : -.25 + ap * .75 + deep * .5) + cmx * .12;
  // phones with a short visible area (Safari bars) get the island a little further away, below the button
  const short = n ? MathUtils.clamp((2.05 - H / W) * 7, 0, 5) : 0;
  const near = n ? 13 : 10, far = n ? (W > 600 ? 17 : 23) + short : 17.5;
  const dist = fin ? MathUtils.lerp(n ? 14 : 16, n ? 6 : 10.5, p) : far - ap * (far - near);
  const ht = (fin ? 2.8 - p * .2 : 2.8 + ap * .6 - deep * 3) - cmy * .6 * (1 - .7 * p);
  camera.position.set(Math.sin(ang) * dist, ht, Math.cos(ang) * dist);
  look.set(0, fin ? 1.2 + p * .95 : 1.2 + ap * 1.4 - deep * 1.5, 0);
  camera.lookAt(look);
  // on wide screens keep the island to the right of the text, at both ends of the page
  const open = Math.max(1 - ap, fin);
  let ox = n ? 0 : open * -.25 * W, oy = n ? -H * (.108 + short * .012) * (1 - ap) : H * .05 * open;
  if (fin) {
    // the mailbox waits in the middle of the screen until the text comes up and carries it along
    camera.clearViewOffset(); camera.updateMatrixWorld(); v.copy(HOOK).project(camera);
    const rest = n ? .47 * vh : .46 * vh, lift = n ? wTop - sy - 106 : rest, k = 40;
    const at = n ? rest - k * Math.log(1 + Math.exp((rest - lift) / k)) : rest;      // soft minimum of the two
    oy = (.5 - v.y * .5) * H - at; if (n) ox = (.5 + v.x * .5) * W - W / 2;
  }
  camera.setViewOffset(W, H, ox, oy, W, H);

  // life
  world.position.y = Math.sin(t * .6) * .25;
  world.rotation.y = fin ? 0 : t * .03;             // the last scene always faces the mailbox
  if (isleIn >= 0 && isleIn < 1) { isleIn = Math.min(1, isleIn + dt / 1.4); const e = 1 - Math.pow(1 - isleIn, 3); isle.scale.setScalar(.6 + .4 * e); isle.position.y = (1 - e) * -3; }
  if (distant[3]) distant[3].scale.setScalar(Math.max(.001, .22 * (1 - open)));   // this one would drift behind the text at both ends of the page
  distant.forEach((g) => { g.position.y = g.userData.y + Math.sin(t * .4 + g.userData.bob) * .5; });
  if (box && shown > .01) {
    stepLetters(dt);
    lamp.intensity = 2.1 + Math.sin(t * 1.9) * .25 + Math.sin(t * 5.3 + 1) * .12;
    // seen from behind the tree they stay hidden
    swMat.uniforms.uOn.value = MathUtils.smoothstep(Math.cos(ang - world.rotation.y), .1, .5);
  }
  if (tap) {
    const on = fin && shown > .6 && box !== null;
    if (on) {
      camera.updateMatrixWorld(); v.set(HOOK.x, HOOK.y + world.position.y, HOOK.z).project(camera);
      const s = Math.max(56, H / (2 * Math.tan(camera.fov * Math.PI / 360) * dist) * 1.05);
      tap.style.width = tap.style.height = s.toFixed(1) + 'px';
      tap.style.transform = `translate(${((.5 + v.x * .5) * W - s / 2).toFixed(1)}px,${((.5 - v.y * .5) * H - s / 2).toFixed(1)}px)`;
    }
    if (tap.hidden === !!on) tap.hidden = !on;
  }
  glowMat.uniforms.uTime.value = flyMat.uniforms.uTime.value = sky.material.uniforms.uTime.value = t;

  if (shown > .004) renderer.render(scene, camera);   // nothing to draw while it is covered
}
requestAnimationFrame(frame);
document.documentElement.classList.add('world-on');

/* ---------- props: small 3D pieces inside sections (the desk) ---------- */
function mountProp(cv) {
  const r = new WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  r.outputColorSpace = SRGBColorSpace; r.setClearColor(0x000000, 0);
  const sc = new Scene();
  sc.add(new HemisphereLight(0xcfe9dc, 0x3a2a30, 1.6));
  const k = new DirectionalLight(0xffd9a8, 2.6); k.position.set(-3, 5, 4); sc.add(k);
  const rm = new DirectionalLight(0x7fd8ff, 1.2); rm.position.set(4, 2, -4); sc.add(rm);
  const cam = new PerspectiveCamera(30, 1, .01, 50);
  const holder = new Group(); sc.add(holder);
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
  loader.load(MODELS + cv.dataset.model, async (g) => {
    await honestModel(r, g, cv.dataset.model.replace('.glb', '')).catch(() => {});
    const m = g.scene; m.updateMatrixWorld(true);
    const box = new Box3().setFromObject(m), size = box.getSize(new Vector3()), c = box.getCenter(new Vector3());
    m.position.sub(c); holder.add(m);
    if (cv.dataset.aura) m.traverse((o) => { if (o.isMesh && !aura) { aura = new Mesh(o.geometry, auraMat); o.add(aura); o.add(new Mesh(o.geometry, haloMat)); } });
    const d = size.length() * (+cv.dataset.dist || 1.55);
    cam.position.set(0, size.y * .22, d); cam.lookAt(0, 0, 0);
    ready = true; cv.classList.add('ready');
  }, undefined, () => cv.classList.add('fb'));   // model missing: show the still
  // resize only when the canvas really changes size: phone address bars fire resize events while scrolling,
  // and resetting the canvas each time blanks it for a frame (flicker)
  let fw = 0, fh = 0;
  function fit() { const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h || (w === fw && h === fh)) return; fw = w; fh = h;
    r.setPixelRatio(Math.min(devicePixelRatio, 1.75)); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  new IntersectionObserver((es) => { on = es[0].isIntersecting; if (on) fit(); }, { rootMargin: '100px' }).observe(cv);
  addEventListener('resize', fit);
  cv.addEventListener('pointerenter', () => { hover = 1; wig = 1; });
  cv.addEventListener('pointerleave', () => { hover = 0; drag = null; });
  cv.addEventListener('pointerdown', (e) => { drag = e.clientX; wig = 1; });
  addEventListener('pointerup', () => { drag = null; });
  cv.addEventListener('pointermove', (e) => { if (drag != null) { dragX += (e.clientX - drag) * .012; drag = e.clientX; } });
  let lt = performance.now(), tt = 0;
  (function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(.05, (now - lt) / 1000); lt = now;
    if (!on || !ready || document.hidden) return;
    if (!reduce) tt += dt;
    const rc = cv.getBoundingClientRect();
    const sp = MathUtils.clamp(1 - (rc.top + rc.height / 2) / vh, 0, 1);   // vh: steady height, not the one bars change   // 0 entering → 1 leaving
    hv += (hover - hv) * Math.min(1, dt * 4); wig = Math.max(0, wig - dt * 1.2);
    rot += ((-.7 + sp * 1.4 + dragX) - rot) * Math.min(1, dt * 5);
    holder.rotation.y = rot + Math.sin(tt * .5) * .08;
    holder.rotation.z = Math.sin(tt * 18) * .04 * wig;
    holder.position.y = Math.sin(tt * 1.1) * .03 + hv * .04;
    if (aura) { const I = .8 + hv * .7 + Math.sin(tt * 2.3) * .08; auraMat.uniforms.uT.value = haloMat.uniforms.uT.value = tt; auraMat.uniforms.uI.value = I; haloMat.uniforms.uI.value = I; }
    r.render(sc, cam);
  })(lt);
}
document.querySelectorAll('canvas.prop').forEach((c) => { try { mountProp(c); } catch (e) { c.classList.add('fb'); } });

/* ---------- pictures in forced dark modes ---------- */
// the same dark mode shows every <img> about 30% darker, the artworks included. One small test (the portrait, read through the GPU, against
// the light its file has) tells when it happens; then each picture gets back exactly what was taken. Everywhere else it ends at the test
if (bitmaps) {
  const gl = renderer.getContext(), PORTRAIT = 231.3;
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
  const known = new Map();                                      // file → light it should have
  const kept = async (img) => {                                 // share of light left: 1 untouched, .7 dimmed
    const url = img.currentSrc || img.src;
    if (!known.has(url)) known.set(url, light(await pixels(await (await fetch(url)).arrayBuffer())));
    const full = known.get(url); return full < 2 ? 1 : light(img) / full;
  };
  let dimmed = false, usual = 1, queue = Promise.resolve();
  const give = (img) => { queue = queue.then(async () => {
    if (!dimmed || img.dataset.lit || !img.isConnected || !img.naturalWidth || img.closest('#loader')) return;
    let k = await kept(img); if (k > .92 || k < .4) return; if (Math.abs(k - usual) < .09) k = usual;
    img.style.filter = (img.closest('.about') ? 'grayscale(1) ' : '') + `brightness(${(1 / k).toFixed(3)})`; img.dataset.lit = 1;
  }).catch(() => {}); };
  const probe = new Image();
  const check = async () => {
    try {
      if (!probe.src) { probe.src = 'alessio.webp'; await probe.decode(); }
      const was = dimmed; dimmed = light(probe) / PORTRAIT < .92;
      if (dimmed) { usual = await kept(probe); dimmed = usual < .92; }
      document.documentElement.classList.toggle('dimmed', dimmed);
      if (dimmed) document.querySelectorAll('img').forEach((i) => { if (i.complete) give(i); });
      else if (was) document.querySelectorAll('img[data-lit]').forEach((i) => { i.style.filter = ''; delete i.dataset.lit; });
    } catch (e) { /* leave the pictures as they are */ }
  };
  document.addEventListener('load', (e) => { if (e.target.tagName === 'IMG') { delete e.target.dataset.lit; give(e.target); } }, true);   // pictures that arrive later
  addEventListener('world-reveal', () => setTimeout(check, 400), { once: true });
  if (window.__revealed) check();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => setTimeout(check, 300));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(check, 300); });
}
