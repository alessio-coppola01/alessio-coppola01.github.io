// Stylized floating-island world, rendered behind the portfolio.
// Alessio's island model floats in a night sky with fireflies; small props (desk, mailbox) live in the sections.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Fog, Group, Mesh, Points, SphereGeometry, BufferGeometry,
  Float32BufferAttribute, ShaderMaterial, HemisphereLight, DirectionalLight, BackSide, AdditiveBlending,
  Vector3, MathUtils, SRGBColorSpace, Box3, FileLoader, Texture, BufferAttribute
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
let isleIn = -1;                                   // time the island appeared (pop-in)
// the island arrives in pieces, one after the other, so each rune of the loading screen is one real piece:
// shape → colour + roughness → relief (normal map); the textures are applied to the shape as they land
const part = (k, p) => dispatchEvent(new CustomEvent('world-part', { detail: { k, p } }));
const SIZE = { shape: 820600, color: 356514, rough: 123274, normal: 1270510 };   // bytes, used when the server sends no length
const prog = (k) => (e) => part(k, Math.min(1, e.loaded / (e.total || SIZE[k])));
const fileLoader = new FileLoader(); fileLoader.setResponseType('blob');
// decode through an <img>, the same way three's TextureLoader does: it works in every browser and
// leaves data textures (roughness, normals) untouched
const tex = (k) => new Promise((ok) => fileLoader.load(MODELS + 'island-' + k + '.webp', (b) => {
  const img = new Image(), url = URL.createObjectURL(b);
  img.onload = () => { URL.revokeObjectURL(url); const t = new Texture(img); t.flipY = false; t.needsUpdate = true; part(k, 1); ok(t); };
  img.onerror = () => { URL.revokeObjectURL(url); part(k, 1); ok(null); };
  img.src = url;
}, prog(k), () => { part(k, 1); ok(null); }));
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
  mat.color.set(0x6b6a52); mat.metalness = 0;
  (async () => {
    const color = await tex('color'); if (color) { color.colorSpace = SRGBColorSpace; mat.map = color; mat.color.set(0xffffff); }
    const rough = await tex('rough'); if (rough) { mat.roughnessMap = mat.metalnessMap = rough; mat.metalness = 1; }
    const normal = await tex('normal'); if (normal) mat.normalMap = normal;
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
  const max = Math.max(1, document.documentElement.scrollHeight - vh), deep = cs / max; // whole page 0 → 1
  const end = MathUtils.smoothstep(cs, max - vh * 1.1, max - vh * .1);   // the last screen: the island comes back whole
  const n = W <= 860 && W < H;                     // same switch as the page: centred layout on upright phones and tablets

  // camera: starts wide on the island, swings round and down as you scroll
  const ang = (-.25 + ap * .75 + deep * .5) * (1 - end) - .1 * end + cmx * .12;
  // phones with a short visible area (Safari bars) get the island a little further away, below the button
  const short = n ? MathUtils.clamp((2.05 - H / W) * 7, 0, 5) : 0;
  const near = n ? 13 : 10, far = n ? (W > 600 ? 17 : 23) + short : 17.5;
  const dist = MathUtils.lerp(far - ap * (far - near), n ? 20 : 17.5, end);
  const ht = 2.8 + ap * .6 - deep * 3 * (1 - end) - cmy * .6;
  camera.position.set(Math.sin(ang) * dist, ht, Math.cos(ang) * dist);
  look.set(0, 1.2 + (ap * 1.4 - deep * 1.5) * (1 - end), 0);
  camera.lookAt(look);
  // on wide screens keep the island to the right of the text, at both ends of the page
  const open = Math.max(1 - ap, end), shift = n ? 0 : open * -.25;
  camera.setViewOffset(W, H, shift * W, n ? -H * (.108 + short * .012) * (1 - ap) - H * .01 * end : H * .05 * open, W, H);

  // life
  world.position.y = Math.sin(t * .6) * .25;
  world.rotation.y = t * .03;
  if (isleIn >= 0 && isleIn < 1) { isleIn = Math.min(1, isleIn + dt / 1.4); const e = 1 - Math.pow(1 - isleIn, 3); isle.scale.setScalar(.6 + .4 * e); isle.position.y = (1 - e) * -3; }
  if (distant[3]) distant[3].scale.setScalar(Math.max(.001, .22 * (1 - open)));   // this one would drift behind the text at both ends of the page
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
  // fireflies slipping out of the mailbox slot, a few at a time, rising and fading around it
  let sw = null;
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
  loader.load(MODELS + cv.dataset.model, (g) => {
    const m = g.scene; m.updateMatrixWorld(true);
    const box = new Box3().setFromObject(m), size = box.getSize(new Vector3()), c = box.getCenter(new Vector3());
    m.position.sub(c); holder.add(m);
    if (cv.dataset.aura) m.traverse((o) => { if (o.isMesh && !aura) { aura = new Mesh(o.geometry, auraMat); o.add(aura); o.add(new Mesh(o.geometry, haloMat)); } });
    const d = size.length() * (+cv.dataset.dist || 1.55);
    cam.position.set(0, size.y * .22, d); cam.lookAt(0, 0, 0);
    if (cv.dataset.flies && !reduce) { sw = { size, mouth: new Vector3(0, size.y * .11, size.z * .5) };
      const pts = new Points(swGeo, swMat); pts.frustumCulled = false; sc.add(pts); }
    ready = true; cv.classList.add('ready');
  }, undefined, () => cv.classList.add('fb'));   // model missing: show the still
  // resize only when the canvas really changes size: phone address bars fire resize events while scrolling,
  // and resetting the canvas each time blanks it for a frame (flicker)
  let fw = 0, fh = 0;
  function fit() { const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h || (w === fw && h === fh)) return; fw = w; fh = h;
    r.setPixelRatio(Math.min(devicePixelRatio, 1.75)); r.setSize(w, h, false); swMat.uniforms.uPix.value = r.getPixelRatio() * h / 240; cam.aspect = w / h; cam.updateProjectionMatrix(); }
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
document.querySelectorAll('canvas.prop').forEach((c) => { try { mountProp(c); } catch (e) { c.classList.add('fb'); } });
