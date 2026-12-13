import * as THREE from 'three';

/* WebGL showreel: the project turntables rendered as video textures on a full-screen quad.
   - noise "dissolve" transition with an emerald glowing edge between clips
   - per-clip fit (cover / contain), floor darkening, radial vignette into the page colour
   - cursor parallax + scroll zoom; pauses off-screen, in background tabs and on demand */

export type Clip = { id: string; src: string; tall?: boolean; key?: number };
export type Reel = { goTo: (i: number) => void; pause: (p: boolean) => void; setScroll: (p: number) => void; dispose: () => void };

const VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uA, uB;
  uniform vec2 uRes, uSizeA, uSizeB, uMouse;
  uniform float uFitA, uFitB, uKeyA, uKeyB, uProg, uTime, uScroll, uMobile;
  const vec3 BG = vec3(0.043, 0.047, 0.055);
  const vec3 ACC = vec3(0.227, 0.722, 0.467);

  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float v = 0.0, a = 0.5; for(int i=0;i<4;i++){ v += a*noise(p); p *= 2.03; a *= 0.5; } return v; }

  // map screen uv into video uv for cover (fit=0) or contain (fit=1); returns -1 outside
  vec2 fitUv(vec2 uv, vec2 vid, float fit){
    float ra = uRes.x / uRes.y, rv = vid.x / vid.y;
    vec2 s = vec2(1.0);
    if (fit < 0.5) { if (ra > rv) s.y = rv / ra; else s.x = ra / rv; }
    else { if (ra > rv) s.x = ra / rv; else s.y = rv / ra; }
    float zoom = 1.0 + uScroll * 0.12;
    return (uv - 0.5) * s / zoom + 0.5;
  }
  vec3 sampleVid(sampler2D t, vec2 uv, vec2 size, float fit, float key){
    vec2 v = fitUv(uv, size, fit);
    if (v.x < 0.0 || v.x > 1.0 || v.y < 0.0 || v.y > 1.0) return BG;
    vec3 c = texture2D(t, v).rgb;
    // lift contrast and push studio backgrounds / floors towards the page colour
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
    float grey = 1.0 - smoothstep(0.06, 0.18, sat);           // only neutral greys (floors, backdrops)
    float keep = smoothstep(key, key + 0.3, l);
    c *= mix(1.0, keep, grey * 0.92);
    return max(c, BG);
  }
  void main(){
    vec2 uv = vUv + uMouse * 0.012;
    vec3 a = sampleVid(uA, uv, uSizeA, uFitA, uKeyA);
    vec3 b = sampleVid(uB, uv, uSizeB, uFitB, uKeyB);
    float n = fbm(uv * uRes / min(uRes.x, uRes.y) * 4.5 + uTime * 0.05);
    float p = uProg * 1.25 - 0.12;
    float m = smoothstep(p - 0.06, p, n);
    vec3 col = mix(a, b, m);
    float edge = smoothstep(p - 0.035, p - 0.012, n) * (1.0 - smoothstep(p - 0.012, p + 0.008, n));
    col += ACC * edge * 0.85 * step(0.001, uProg) * step(uProg, 0.999);
    // radial vignette into the page colour (narrower on phones)
    vec2 q = (vUv - vec2(0.5, mix(0.47, 0.44, uMobile))) * vec2(uRes.x / uRes.y, 1.0);
    float r = length(q / vec2(mix(0.62, 0.55, uMobile), mix(0.56, 0.5, uMobile)));
    float vig = 1.0 - smoothstep(0.45, 1.05, r);
    gl_FragColor = vec4(mix(BG, col, vig * 0.9), 1.0);
  }`;

export function createReel(canvas: HTMLCanvasElement, clips: Clip[], opts: { duration?: number; onChange?: (i: number) => void }): Reel | null {
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' }); }
  catch { return null; }
  const mobile = matchMedia('(max-width: 860px), (pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.25 : 1.5));
  renderer.setClearColor(0x0b0c0e, 1);
  const DUR = opts.duration ?? 6000, TRANS = 1500;

  // hidden <video> elements as texture sources (only current + next are loaded)
  const vids = clips.map((c) => {
    const v = document.createElement('video');
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'none';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    v.dataset.src = c.src;
    return v;
  });
  const texs = vids.map((v) => { const t = new THREE.VideoTexture(v); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t; });
  const ensure = (i: number) => { const v = vids[i]; if (!v.src) { v.src = v.dataset.src!; v.preload = 'auto'; v.load(); } return v; };
  const size = (i: number) => new THREE.Vector2(vids[i].videoWidth || 16, vids[i].videoHeight || 9);
  const fitOf = (i: number) => (clips[i].tall ? 1 : 0);
  const keyOf = (i: number) => clips[i].key ?? 0.06;

  const uniforms = {
    uA: { value: texs[0] }, uB: { value: texs[0] },
    uRes: { value: new THREE.Vector2(1, 1) }, uSizeA: { value: new THREE.Vector2(16, 9) }, uSizeB: { value: new THREE.Vector2(16, 9) },
    uMouse: { value: new THREE.Vector2() }, uFitA: { value: fitOf(0) }, uFitB: { value: fitOf(0) }, uKeyA: { value: keyOf(0) }, uKeyB: { value: keyOf(0) },
    uProg: { value: 0 }, uTime: { value: 0 }, uScroll: { value: 0 }, uMobile: { value: mobile ? 1 : 0 },
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms }));
  const scene = new THREE.Scene(); scene.add(mesh);
  const cam = new THREE.Camera();

  let cur = 0, next = -1, transStart = 0, timer = 0, paused = false, visible = true, remain = DUR, schedAt = 0;
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    uniforms.uRes.value.set(r.width, r.height);
  };
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();

  const running = () => !paused && visible && !document.hidden;
  const schedule = (ms: number) => { clearTimeout(timer); remain = ms; schedAt = performance.now(); if (running() && clips.length > 1) timer = window.setTimeout(() => goTo(cur + 1), ms); };

  function goTo(i: number) {
    i = (i + clips.length) % clips.length;
    if (i === cur || next !== -1) { if (next === -1) schedule(DUR); return; }
    const v = ensure(i);
    const start = () => {
      v.currentTime = 0; v.play().catch(() => {});
      next = i; transStart = performance.now();
      uniforms.uB.value = texs[cur]; uniforms.uSizeB.value = size(cur); uniforms.uFitB.value = fitOf(cur); uniforms.uKeyB.value = keyOf(cur);
      uniforms.uA.value = texs[i]; uniforms.uSizeA.value = size(i); uniforms.uFitA.value = fitOf(i); uniforms.uKeyA.value = keyOf(i);
      uniforms.uProg.value = 0.0001;
      opts.onChange?.(i);
    };
    if (v.readyState >= 2) start(); else v.addEventListener('loadeddata', start, { once: true });
  }

  // start first clip
  const v0 = ensure(0);
  v0.play().catch(() => {});
  const onFirst = () => { uniforms.uSizeA.value = size(0); uniforms.uSizeB.value = size(0); };
  v0.addEventListener('loadedmetadata', onFirst, { once: true });
  if (clips.length > 1) { ensure(1); schedule(DUR); }

  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? resume() : hold(); }, { threshold: 0.05 });
  io.observe(canvas);
  const onVis = () => (document.hidden ? hold() : resume());
  document.addEventListener('visibilitychange', onVis);
  function hold() { clearTimeout(timer); remain = Math.max(400, remain - (performance.now() - schedAt)); vids[cur].pause(); }
  function resume() { if (!running()) return; vids[cur].play().catch(() => {}); schedule(remain); }

  const mouse = new THREE.Vector2(), target = new THREE.Vector2();
  const onMove = (e: PointerEvent) => target.set((e.clientX / innerWidth - 0.5), -(e.clientY / innerHeight - 0.5));
  if (!mobile) addEventListener('pointermove', onMove, { passive: true });

  let raf = 0, last = performance.now(), t = 0;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!running()) return;
    t += dt; uniforms.uTime.value = t;
    mouse.lerp(target, 1 - Math.pow(0.05, dt)); uniforms.uMouse.value.copy(mouse);
    if (next !== -1) {
      const p = Math.min(1, (now - transStart) / TRANS);
      uniforms.uProg.value = p;
      if (p >= 1) {
        const prev = cur; cur = next; next = -1;
        uniforms.uProg.value = 0; uniforms.uB.value = texs[cur];
        uniforms.uSizeB.value = size(cur); uniforms.uFitB.value = fitOf(cur); uniforms.uKeyB.value = keyOf(cur);
        vids[prev].pause();
        ensure((cur + 1) % clips.length);
        schedule(DUR);
      }
    }
    renderer.render(scene, cam);
  };
  raf = requestAnimationFrame(frame);

  return {
    goTo: (i) => { clearTimeout(timer); goTo(i); },
    pause: (p) => { paused = p; p ? hold() : resume(); },
    setScroll: (p) => { uniforms.uScroll.value = p; },
    dispose: () => {
      cancelAnimationFrame(raf); clearTimeout(timer); io.disconnect(); ro.disconnect();
      document.removeEventListener('visibilitychange', onVis); removeEventListener('pointermove', onMove);
      vids.forEach((v) => { v.pause(); v.removeAttribute('src'); v.load(); });
      texs.forEach((x) => x.dispose()); mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); renderer.dispose();
    },
  };
}
