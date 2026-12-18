// Stylized floating-island world, rendered behind the portfolio.
// Everything is built in code from simple solids, toon-shaded (cel look).
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Fog, Group, Mesh, Points,
  IcosahedronGeometry, CylinderGeometry, ConeGeometry, OctahedronGeometry, SphereGeometry, BufferGeometry,
  BufferAttribute, Float32BufferAttribute, MeshToonMaterial, MeshBasicMaterial, ShaderMaterial,
  DataTexture, RedFormat, NearestFilter, HemisphereLight, DirectionalLight, BackSide, AdditiveBlending,
  Vector3, MathUtils, SRGBColorSpace, Box3, PlaneGeometry
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// loading stages the loading screen listens to: engine → island (progress) → gpu → ready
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
const hash = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };
function noise(x, y, z) { // smooth value noise
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const L = (a, b, t) => a + (b - a) * t;
  const h = (i, j, k) => hash(xi + i, yi + j, zi + k);
  return L(L(L(h(0,0,0), h(1,0,0), u), L(h(0,1,0), h(1,1,0), u), v),
           L(L(h(0,0,1), h(1,0,1), u), L(h(0,1,1), h(1,1,1), u), v), w) * 2 - 1;
}
const steps = new DataTexture(new Uint8Array([70, 140, 205, 255]), 4, 1, RedFormat);
steps.minFilter = steps.magFilter = NearestFilter; steps.needsUpdate = true;
const toon = (opts) => new MeshToonMaterial({ gradientMap: steps, ...opts });

// flat-shaded geometry with a colour per vertex picked by a function
function paint(geo, colorAt, displace, smooth) {
  if (smooth) { geo.deleteAttribute('normal'); geo.deleteAttribute('uv'); geo = mergeVertices(geo); return paintSmooth(geo, colorAt, displace); }
  geo = geo.index ? geo.toNonIndexed() : geo;
  const p = geo.attributes.position, c = new Float32Array(p.count * 3), v = new Vector3(), col = new Color();
  if (displace) for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); displace(v); p.setXYZ(i, v.x, v.y, v.z); }
  // colour per face, so every facet reads as one painted plane
  for (let i = 0; i < p.count; i += 3) {
    v.set(0, 0, 0);
    for (let k = 0; k < 3; k++) v.x += p.getX(i + k) / 3, v.y += p.getY(i + k) / 3, v.z += p.getZ(i + k) / 3;
    colorAt(v, col);
    for (let k = 0; k < 3; k++) col.toArray(c, (i + k) * 3);
  }
  geo.setAttribute('color', new BufferAttribute(c, 3));
  geo.computeVertexNormals();
  return geo;
}
function paintSmooth(geo, colorAt, displace) {
  const p = geo.attributes.position, c = new Float32Array(p.count * 3), v = new Vector3(), col = new Color();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (displace) { displace(v); p.setXYZ(i, v.x, v.y, v.z); } colorAt(v, col); col.toArray(c, i * 3); }
  geo.setAttribute('color', new BufferAttribute(c, 3)); geo.computeVertexNormals(); return geo;
}
const mix = (a, b, t, out) => out.copy(a).lerp(b, MathUtils.clamp(t, 0, 1));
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

/* green halo around the island */
const halo = new Mesh(new PlaneGeometry(20, 20), new ShaderMaterial({
  transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false,
  uniforms: { uI: { value: .55 } },
  vertexShader: `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `varying vec2 vU; uniform float uI; void main(){ float d = length(vU - .5) * 2.; float a = pow(max(0., 1. - d), 2.2) * uI;
    gl_FragColor = vec4(vec3(.16,.62,.34) * a, 1.); }`
}));
halo.renderOrder = -1; halo.visible = false; scene.add(halo);   // green halo switched off (Alessio preferred the island without it)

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
loader.load(MODELS + 'island.glb', (g) => {
  const m = g.scene; m.scale.setScalar(5); m.position.y = .5; isle.add(m);
  [[-19, 8, -24, .3, 1], [15, 6, -26, .24, 2.2], [22, -3, -14, .2, 4], [-24, -5, -10, .22, 5.5]].forEach(([x, y, z, s, r]) => {
    const c = m.clone(); c.position.set(0, 0, 0); const h = new Group(); h.add(c); h.scale.setScalar(s); h.rotation.y = r;
    h.position.set(x, y, z); h.userData = { y, bob: r }; scene.add(h); distant.push(h);
  });
  isle.scale.setScalar(.001);
  // the island rises once the loading screen has opened
  if (window.__revealed) isleIn = 0; else addEventListener('world-reveal', () => { isleIn = 0; }, { once: true });
  stage('island');
  // warm the GPU before the reveal: compile every shader and upload every texture now,
  // so the first frames after the loading screen don't stutter
  scene.traverse((o) => { const ms = o.material ? [].concat(o.material) : [];
    ms.forEach((mt) => Object.values(mt).forEach((v) => { if (v && v.isTexture) renderer.initTexture(v); })); });
  const warm = renderer.compileAsync ? renderer.compileAsync(scene, camera) : Promise.resolve(renderer.compile(scene, camera));
  warm.catch(() => {}).then(() => { stage('gpu');
    // one real frame drawn with everything in place, then the world is ready
    requestAnimationFrame(() => requestAnimationFrame(() => stage('ready'))); });
}, (e) => { if (e.total) dispatchEvent(new CustomEvent('world-progress', { detail: e.loaded / e.total })); },
() => dispatchEvent(new Event('world-ready')));
/* ---------- glow sprites (soft halos) ---------- */
const glowMat = new ShaderMaterial({
  transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false,
  uniforms: { uTime: { value: 0 }, uPix: { value: 1 } },
  vertexShader: `attribute float size; attribute vec3 col; attribute float ph; varying vec3 vC; varying float vA; uniform float uTime; uniform float uPix;
    void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * mv;
      gl_PointSize = size * uPix * 300. / -mv.z; vC = col; vA = .65 + .35 * sin(uTime * 1.7 + ph); }`,
  fragmentShader: `varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - .5); float a = 1. - smoothstep(0., .5, d); a *= a; gl_FragColor = vec4(vC * a * vA, 1.); }`
});
function glowPoints(list) {
  const pos = [], col = [], size = [], ph = [];
  list.forEach((g) => { const w = new Vector3(); g.obj.getWorldPosition(w); world.worldToLocal(w); pos.push(w.x, w.y + .1, w.z); const c = C(g.color); col.push(c.r * .5, c.g * .5, c.b * .5); size.push(g.size); ph.push(R(0, 6)); });
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3)); geo.setAttribute('col', new Float32BufferAttribute(col, 3));
  geo.setAttribute('size', new Float32BufferAttribute(size, 1)); geo.setAttribute('ph', new Float32BufferAttribute(ph, 1));
  return new Points(geo, glowMat);
}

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
  const deep = cs / Math.max(1, document.documentElement.scrollHeight - vh); // whole page 0 → 1
  const n = narrow();

  // camera: starts wide on the island, swings round and down as you scroll
  const ang = -.25 + ap * .75 + deep * 1.3 + cmx * .12;
  // phones with a short visible area (Safari bars) get the island a little further away, below the button
  const short = n ? MathUtils.clamp((2.05 - H / W) * 7, 0, 5) : 0;
  const dist = (n ? 23 + short : 20) - ap * (n ? 10 + short : 10);
  const ht = 2.8 + ap * .6 - deep * 3 - cmy * .6;
  camera.position.set(Math.sin(ang) * dist, ht, Math.cos(ang) * dist);
  look.set(0, 1.2 + ap * 1.4 - deep * 1.5, 0);
  camera.lookAt(look);
  // on wide screens keep the island to the right of the hero text
  const shift = n ? 0 : (1 - ap) * -.31;
  camera.setViewOffset(W, H, shift * W, (n ? -H * (.13 + short * .035) : H * .17) * (1 - ap), W, H);
  halo.position.set(0, 1.8 + world.position.y, 0); halo.quaternion.copy(camera.quaternion);
  halo.material.uniforms.uI.value = .26 + ap * .1 + Math.sin(t * .8) * .03;

  // life
  world.position.y = Math.sin(t * .6) * .25;
  world.rotation.y = t * .03;
  if (isleIn >= 0 && isleIn < 1) { isleIn = Math.min(1, isleIn + dt / 1.4); const e = 1 - Math.pow(1 - isleIn, 3); isle.scale.setScalar(.6 + .4 * e); isle.position.y = (1 - e) * -3; }
  distant.forEach((g) => { g.position.y = g.userData.y + Math.sin(t * .4 + g.userData.bob) * .5; });
  glowMat.uniforms.uTime.value = flyMat.uniforms.uTime.value = sky.material.uniforms.uTime.value = t;

  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
document.documentElement.classList.add('world-on');

/* ---------- props: small 3D pieces inside sections (desk, mailbox) ---------- */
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
  loader.load(MODELS + cv.dataset.model, (g) => {
    const m = g.scene; m.updateMatrixWorld(true);
    const box = new Box3().setFromObject(m), size = box.getSize(new Vector3()), c = box.getCenter(new Vector3());
    m.position.sub(c); holder.add(m);
    if (cv.dataset.aura) m.traverse((o) => { if (o.isMesh && !aura) { aura = new Mesh(o.geometry, auraMat); o.add(aura); o.add(new Mesh(o.geometry, haloMat)); } });
    const d = size.length() * (+cv.dataset.dist || 1.55);
    cam.position.set(0, size.y * .22, d); cam.lookAt(0, 0, 0);
    ready = true; cv.classList.add('ready');
  });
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
document.querySelectorAll('canvas.prop').forEach((c) => { try { mountProp(c); } catch (e) { c.remove(); } });
