// Stylized floating-island world, rendered behind the portfolio.
// Everything is built in code from simple solids, toon-shaded (cel look).
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Fog, Group, Mesh, Points,
  IcosahedronGeometry, CylinderGeometry, ConeGeometry, OctahedronGeometry, SphereGeometry, BufferGeometry,
  BufferAttribute, Float32BufferAttribute, MeshToonMaterial, MeshBasicMaterial, ShaderMaterial,
  DataTexture, RedFormat, NearestFilter, HemisphereLight, DirectionalLight, BackSide, AdditiveBlending,
  Vector3, MathUtils, SRGBColorSpace
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const canvas = document.getElementById('world');
const narrow = () => innerWidth < 760;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

let renderer;
try {
  renderer = new WebGLRenderer({ canvas, antialias: !narrow(), alpha: false, powerPreference: 'high-performance' });
} catch (e) { document.documentElement.classList.add('no-world'); throw e; }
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
      vec3 q = floor(vP * 140.);
      float s = fract(sin(dot(q, vec3(12.9,78.2,37.7))) * 43758.5);
      col += step(.9965, s) * smoothstep(.05,.4,h) * (.5 + .5*sin(uTime*1.5 + s*60.)) * .6;
      gl_FragColor = vec4(col,1.);
    }`
}));
scene.add(sky);

/* ---------- lights ---------- */
scene.add(new HemisphereLight(0x9fd6c4, 0x2a1a2c, 1.25));
const sun = new DirectionalLight(0xffd59a, 2.4); sun.position.set(-6, 9, 5); scene.add(sun);
const rim = new DirectionalLight(0x6fd3ff, 1.1); rim.position.set(5, 3, -8); scene.add(rim);

/* ---------- island ---------- */
function makeIsland(r, s, detail = 4) {
  seed = s;
  const g = new Group();
  const off = R(0, 100);
  const rockLight = C('#8a7a6a'), rockDark = C('#3b2c3b'), rockMid = C('#5f4c55');
  const rock = paint(new IcosahedronGeometry(r, detail), (v, col) => {
    const t = (v.y + r * 1.9) / (r * 2.1);
    mix(rockDark, rockMid, t * 1.3, col); if (t > .8) col.lerp(rockLight, (t - .8) * 3);
    col.offsetHSL(0, 0, noise(v.x * .9 + off, v.y * .9, v.z * .9) * .05);
  }, (v) => {
    if (v.y > 0) v.y *= .16;
    else {
      const k = -v.y / r;                         // 0 at rim → 1 at bottom
      v.y *= 1.9;
      const taper = 1 - Math.pow(k, 1.35) * .82;
      v.x *= taper; v.z *= taper;
    }
    const n = noise(v.x * .55 + off, v.y * .55, v.z * .55);
    v.addScaledVector(v.clone().setY(v.y < 0 ? v.y * .4 : 0).normalize(), n * r * .14);
  });
  g.add(new Mesh(rock, toon({ vertexColors: true })));
  // grass cap with an overhanging lip
  const grassA = C('#5f8f4a'), grassB = C('#9cbf5c'), grassC = C('#3f6a3e');
  const cap = paint(new CylinderGeometry(r * 1.03, r * .98, r * .16, 48, 3), (v, col) => {
    const n = noise(v.x * .7 + off, 0, v.z * .7);
    mix(grassC, grassA, .5 + n, col); if (n > .35) col.lerp(grassB, (n - .35) * 2);
    if (v.y < 0) col.lerp(grassC, .5);
  }, (v) => { const n = noise(v.x * .5 + off, 3, v.z * .5); v.x *= 1 + n * .07; v.z *= 1 + n * .07; v.y += n * r * .03; }, true);
  const capM = new Mesh(cap, toon({ vertexColors: true })); capM.position.y = r * .14; g.add(capM);
  return g;
}

const world = new Group(); scene.add(world);
const isle = makeIsland(4, 11); world.add(isle);
const TOP = 4 * .22;

/* ancient tree */
function makeTree() {
  seed = 21;
  const g = new Group();
  const bark = C('#6b4a3a'), barkD = C('#3e2a2a');
  const trunk = paint(new CylinderGeometry(.38, .9, 4.2, 14, 12), (v, col) => mix(barkD, bark, (v.y + 2.1) / 4.2 + noise(v.x * 3, v.y * 3, v.z * 3) * .3, col),
    (v) => { const t = (v.y + 2.1) / 4.2; v.x += Math.sin(t * 2.6) * .45; v.z += Math.cos(t * 2.1) * .2;
      if (t < .12) { const f = 1 + (0.12 - t) * 5; v.x *= f; v.z *= f; } }, true);
  const tm = new Mesh(trunk, toon({ vertexColors: true })); tm.position.y = 2.1; g.add(tm);
  // canopy: clustered blobs, mossy greens with a warm top light
  const lA = C('#2f5e3f'), lB = C('#5e9a52'), lC = C('#b7cf6a');
  const blobs = [[0, 4.6, 0, 1.75], [1.4, 4.2, .5, 1.25], [-1.3, 4.3, -.3, 1.35], [.3, 5.4, -.6, 1.25], [-.5, 4.0, 1.2, 1.1], [.9, 3.7, -1.1, 1.0], [-1.8, 3.6, .9, .85]];
  blobs.forEach(([x, y, z, s], i) => {
    const off = i * 9.1;
    const geo = paint(new IcosahedronGeometry(s, 3), (v, col) => {
      const t = (v.y / s + 1) / 2;
      mix(lA, lB, t * 1.2 + noise(v.x * 2 + off, v.y * 2, v.z * 2) * .25, col); if (t > .78) col.lerp(lC, (t - .78) * 2.6);
    }, (v) => v.multiplyScalar(1 + noise(v.x * 1.4 + off, v.y * 1.4, v.z * 1.4) * .16), true);
    const m = new Mesh(geo, toon({ vertexColors: true })); m.position.set(x + .35, y, z); m.userData.sway = R(0, 6);
    g.add(m);
  });
  return g;
}
const tree = makeTree(); tree.position.set(-.6, TOP, -.4); isle.add(tree);

/* little pines */
function pine(h) {
  const g = new Group(); const dark = C('#24473a'), light = C('#4f8a5b');
  for (let i = 0; i < 3; i++) {
    const s = 1 - i * .27;
    const geo = paint(new ConeGeometry(.55 * s * h, .9 * h, 7), (v, col) => mix(dark, light, (v.y / (.9 * h) + .5) * .9, col));
    const m = new Mesh(geo, toon({ vertexColors: true })); m.position.y = (.45 + i * .45) * h; g.add(m);
  }
  const tr = new Mesh(new CylinderGeometry(.06 * h, .09 * h, .4 * h, 6), toon({ color: '#4a3326' })); tr.position.y = .1 * h; g.add(tr);
  return g;
}
[[2.6, .3, 1.1, 1.1], [2.1, .3, -1.9, .85], [-2.7, .3, 1.6, .8], [1.4, .3, 2.6, .7], [-2.2, .3, -2.4, 1.0]].forEach(([x, , z, h]) => {
  const p = pine(h); p.position.set(x, TOP, z); p.rotation.y = R(0, 6); isle.add(p);
});

/* glowing mushrooms */
const glowSpots = [];
function mushroom(x, z, s, hue) {
  const g = new Group();
  const stem = new Mesh(new CylinderGeometry(.05 * s, .08 * s, .35 * s, 6), toon({ color: '#e7d9bd' })); stem.position.y = .17 * s; g.add(stem);
  const cap = new Mesh(new SphereGeometry(.2 * s, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new MeshBasicMaterial({ color: hue }));
  cap.position.y = .33 * s; g.add(cap);
  g.position.set(x, TOP, z); isle.add(g); glowSpots.push({ obj: cap, color: hue, size: .9 * s });
}
mushroom(.9, 1.6, 1.1, '#ffb45a'); mushroom(1.15, 1.85, .75, '#ffb45a'); mushroom(-1.6, .9, .9, '#ffc870'); mushroom(.2, -2.2, .8, '#ff9f4a');

/* crystals */
const crystals = [];
function crystalCluster(x, z, s, hue) {
  const g = new Group();
  for (let i = 0; i < 4; i++) {
    const geo = new OctahedronGeometry(.28 * s, 0); geo.scale(1, 2.6 + rnd(), 1);
    const m = new Mesh(geo, toon({ color: hue, emissive: hue, emissiveIntensity: .55 }));
    m.position.set(R(-.25, .25) * s, .55 * s, R(-.25, .25) * s); m.rotation.set(R(-.4, .4), R(0, 3), R(-.4, .4));
    g.add(m);
  }
  g.position.set(x, TOP, z); isle.add(g); crystals.push(g); glowSpots.push({ obj: g, color: hue, size: 2.2 * s, crystal: true });
}
crystalCluster(2.9, -.6, 1, '#5ff0d0'); crystalCluster(-2.9, -.9, .8, '#8fd8ff');

/* hanging roots under the island */
const roots = new Group(); isle.add(roots);
for (let i = 0; i < 9; i++) {
  const a = R(0, Math.PI * 2), rad = R(1, 3.2), len = R(1.5, 3.8);
  const geo = paint(new CylinderGeometry(.03, .11, len, 5, 6), (v, col) => col.set('#3a2a2d'),
    (v) => { const t = (len / 2 - v.y) / len; v.x += Math.sin(t * 3 + i) * .25 * t; v.z += Math.cos(t * 2 + i) * .2 * t; });
  const m = new Mesh(geo, toon({ vertexColors: true }));
  m.position.set(Math.cos(a) * rad, -len / 2 - rad * .45, Math.sin(a) * rad); m.userData.sway = R(0, 6); roots.add(m);
}

/* rocks orbiting the island */
const orbit = new Group(); world.add(orbit);
for (let i = 0; i < 9; i++) {
  seed = 100 + i;
  const s = R(.18, .5);
  const m = new Mesh(paint(new IcosahedronGeometry(s, 0), (v, col) => col.set(v.y > 0 ? '#7d6e66' : '#46353f')), toon({ vertexColors: true }));
  const a = i / 9 * Math.PI * 2, d = R(5.4, 7.2);
  m.position.set(Math.cos(a) * d, R(-1.5, 1.8), Math.sin(a) * d); m.userData = { a, d, y: m.position.y, sp: R(.05, .12), bob: R(0, 6) };
  orbit.add(m);
}

/* distant islands */
const distant = [];
[[-17, 3, -22, .55, 31], [15, 6, -26, .45, 47], [22, -3, -14, .35, 53], [-24, -5, -10, .4, 61]].forEach(([x, y, z, s, sd]) => {
  const g = makeIsland(4, sd, 2); g.scale.setScalar(s); g.position.set(x, y, z);
  const p = pine(1.6); p.position.set(0, TOP, 0); g.add(p);
  g.userData.bob = R(0, 6); g.userData.y = y; scene.add(g); distant.push(g);
});

/* ---------- glow sprites (soft halos) ---------- */
const glowMat = new ShaderMaterial({
  transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false,
  uniforms: { uTime: { value: 0 }, uPix: { value: 1 } },
  vertexShader: `attribute float size; attribute vec3 col; attribute float ph; varying vec3 vC; varying float vA; uniform float uTime; uniform float uPix;
    void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * mv;
      gl_PointSize = size * uPix * 300. / -mv.z; vC = col; vA = .65 + .35 * sin(uTime * 1.7 + ph); }`,
  fragmentShader: `varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5,.0,d); a *= a; gl_FragColor = vec4(vC * a * vA, 1.); }`
});
function glowPoints(list) {
  const pos = [], col = [], size = [], ph = [];
  list.forEach((g) => { const w = new Vector3(); g.obj.getWorldPosition(w); world.worldToLocal(w); pos.push(w.x, w.y + .1, w.z); const c = C(g.color); col.push(c.r * .5, c.g * .5, c.b * .5); size.push(g.size); ph.push(R(0, 6)); });
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3)); geo.setAttribute('col', new Float32BufferAttribute(col, 3));
  geo.setAttribute('size', new Float32BufferAttribute(size, 1)); geo.setAttribute('ph', new Float32BufferAttribute(ph, 1));
  return new Points(geo, glowMat);
}
world.updateMatrixWorld(true);
world.add(glowPoints(glowSpots));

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
function resize() {
  W = innerWidth; H = innerHeight; vh = H;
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
  const deep = cs / Math.max(1, document.documentElement.scrollHeight - vh); // whole page 0 → 1
  const n = narrow();

  // camera: starts wide on the island, swings round and down as you scroll
  const ang = -.25 + hero * .9 + deep * 1.6 + cmx * .12;
  const dist = (n ? 25 : 21) - hero * 3;
  const ht = 2.8 + hero * 1.6 - deep * 3 - cmy * .6;
  camera.position.set(Math.sin(ang) * dist, ht, Math.cos(ang) * dist);
  look.set(0, 1.2 - deep * 1.5, 0);
  camera.lookAt(look);
  // on wide screens keep the island to the right of the hero text
  const shift = n ? 0 : (1 - Math.min(1, hero)) * -.31;
  camera.setViewOffset(W, H, shift * W, n ? -H * .2 * (1 - Math.min(1, hero)) : 0, W, H);

  // life
  world.position.y = Math.sin(t * .6) * .25;
  world.rotation.y = t * .03;
  tree.children.forEach((m) => { if (m.userData.sway != null) m.rotation.z = Math.sin(t * 1.2 + m.userData.sway) * .025; });
  roots.children.forEach((m) => { m.rotation.z = Math.sin(t * .9 + m.userData.sway) * .06; m.rotation.x = Math.cos(t * .7 + m.userData.sway) * .05; });
  orbit.children.forEach((m) => { const u = m.userData; const a = u.a + t * u.sp; m.position.set(Math.cos(a) * u.d, u.y + Math.sin(t + u.bob) * .3, Math.sin(a) * u.d); m.rotation.x += dt * .3; m.rotation.y += dt * .2; });
  crystals.forEach((g, i) => { g.position.y = TOP + Math.sin(t * 1.4 + i) * .08; g.rotation.y = t * .2 * (i ? -1 : 1); });
  distant.forEach((g) => { g.position.y = g.userData.y + Math.sin(t * .4 + g.userData.bob) * .5; });
  glowMat.uniforms.uTime.value = flyMat.uniforms.uTime.value = sky.material.uniforms.uTime.value = t;

  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
document.documentElement.classList.add('world-on');
