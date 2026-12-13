import { getGL, program, uniforms as uni, fit } from './gl';

/* WebGL showreel: the project turntables rendered as video textures on a full-screen quad.
   Plain WebGL (no engine) so it starts fast on phones.
   - soft noise dissolve transition between clips
   - per-clip fit (cover / contain), floor darkening, feathered edges, radial vignette into the page colour
   - cursor parallax + scroll zoom; pauses off-screen, in background tabs and on demand */

export type Clip = { id: string; src: string; tall?: boolean; key?: number };
export type Reel = { goTo: (i: number) => void; pause: (p: boolean) => void; setScroll: (p: number) => void; dispose: () => void };

const VERT = /* glsl */ `attribute vec2 aPos; varying vec2 vUv; void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = /* glsl */ `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif
  varying vec2 vUv;
  uniform sampler2D uA, uB;
  uniform vec2 uRes, uSizeA, uSizeB, uMouse;
  uniform float uFitA, uFitB, uKeyA, uKeyB, uProg, uTime, uScroll, uMobile;
  const vec3 BG = vec3(0.043, 0.047, 0.055);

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
    float zoom = (1.0 + uScroll * 0.12) * mix(1.0, mix(1.25, 1.75, step(1.0, rv)), uMobile); // landscape clips on phones: contain, then zoom in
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
    c *= mix(1.0, keep, grey * 0.92 * step(0.001, key));
    // feather the clip's borders so its frame edge never shows as a line
    vec2 e = smoothstep(vec2(0.0), vec2(0.07), v) * smoothstep(vec2(0.0), vec2(0.07), 1.0 - v);
    return mix(BG, max(c, BG), e.x * e.y);
  }
  void main(){
    vec2 uv = vUv + uMouse * 0.012;
    vec3 b = sampleVid(uB, uv, uSizeB, uFitB, uKeyB);
    vec3 col = b;
    if (uProg > 0.0) {   // noise only during transitions: idle frames stay cheap on phones
      vec3 a = sampleVid(uA, uv, uSizeA, uFitA, uKeyA);
      float n = fbm(uv * uRes / min(uRes.x, uRes.y) * 4.5 + uTime * 0.05);
      // soft organic dissolve: wide feathered noise band, no hard edges or coloured outlines
      float p = uProg * 1.5 - 0.25;
      col = mix(a, b, smoothstep(p - 0.2, p + 0.02, n));
    }
    // radial vignette into the page colour (narrower on phones)
    vec2 q = (vUv - vec2(0.5, mix(0.47, 0.44, uMobile))) * vec2(uRes.x / uRes.y, 1.0);
    float r = length(q / vec2(mix(0.62, 0.55, uMobile), mix(0.56, 0.5, uMobile)));
    float vig = 1.0 - smoothstep(0.45, 1.05, r);
    gl_FragColor = vec4(mix(BG, col, vig * 0.9), 1.0);
  }`;

export function createReel(canvas: HTMLCanvasElement, clips: Clip[], opts: { duration?: number; onChange?: (i: number) => void }): Reel | null {
  const gl = getGL(canvas, { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'default' });
  if (!gl) return null;
  const prog = program(gl, VERT, FRAG);
  if (!prog) return null;
  gl.useProgram(prog);
  const U = uni(gl, prog, ['uA', 'uB', 'uRes', 'uSizeA', 'uSizeB', 'uMouse', 'uFitA', 'uFitB', 'uKeyA', 'uKeyB', 'uProg', 'uTime', 'uScroll', 'uMobile']);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.uniform1i(U.uA, 0); gl.uniform1i(U.uB, 1);

  const mobile = matchMedia('(max-width: 860px), (pointer: coarse)').matches;
  const DPR = Math.min(devicePixelRatio || 1, 2); // sharp on high-density phone screens
  gl.uniform1f(U.uMobile, mobile ? 1 : 0);
  const DUR = opts.duration ?? 6000, TRANS = 1500;

  // hidden <video> elements as texture sources (only current + next are loaded)
  const vids = clips.map((c) => {
    const v = document.createElement('video');
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'none';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    v.dataset.src = c.src;
    return v;
  });
  const texs = vids.map(() => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([11, 12, 14]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  });
  const upload = (i: number, unit: number) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texs[i]);
    const v = vids[i];
    if (v.readyState >= 2 && v.videoWidth) {
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v); } catch { /* frame not ready */ }
    }
  };
  const ensure = (i: number) => { const v = vids[i]; if (!v.src) { v.src = v.dataset.src!; v.preload = 'auto'; v.load(); } return v; };
  const size = (i: number): [number, number] => [vids[i].videoWidth || 16, vids[i].videoHeight || 9];
  const fitOf = (i: number) => (clips[i].tall || mobile ? 1 : 0);
  const keyOf = (i: number) => clips[i].key ?? 0.06;
  const setSlot = (slot: 'A' | 'B', i: number) => {
    const [w, h] = size(i);
    gl.uniform2f(U['uSize' + slot], w, h); gl.uniform1f(U['uFit' + slot], fitOf(i)); gl.uniform1f(U['uKey' + slot], keyOf(i));
  };

  let cur = 0, next = -1, transStart = 0, timer = 0, paused = false, visible = true, remain = DUR, schedAt = 0, prog01 = 0, scroll = 0;
  let cw = 1, ch = 1;
  const resize = () => { const r = canvas.getBoundingClientRect(); cw = r.width; ch = r.height; };
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();

  const running = () => !paused && visible && !document.hidden;
  const schedule = (ms: number) => { clearTimeout(timer); remain = ms; schedAt = performance.now(); if (running() && clips.length > 1) timer = window.setTimeout(() => goTo(cur + 1), ms); };

  function goTo(i: number) {
    i = (i + clips.length) % clips.length;
    if (i === cur || next !== -1) { if (next === -1) schedule(DUR); return; }
    const v = ensure(i);
    const start = () => {
      v.currentTime = 0; v.play().catch(() => {});
      next = i; transStart = performance.now(); prog01 = 0.0001;
      setSlot('B', cur); setSlot('A', i);
      opts.onChange?.(i);
    };
    if (v.readyState >= 2) start(); else v.addEventListener('loadeddata', start, { once: true });
  }

  // start first clip
  const v0 = ensure(0);
  v0.play().catch(() => {});
  setSlot('A', 0); setSlot('B', 0);
  v0.addEventListener('loadedmetadata', () => { if (cur === 0 && next === -1) { setSlot('A', 0); setSlot('B', 0); } }, { once: true });
  if (clips.length > 1) { ensure(1); schedule(DUR); }

  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? resume() : hold(); }, { threshold: 0.05 });
  io.observe(canvas);
  const onVis = () => (document.hidden ? hold() : resume());
  document.addEventListener('visibilitychange', onVis);
  function hold() { clearTimeout(timer); remain = Math.max(400, remain - (performance.now() - schedAt)); vids[cur].pause(); }
  function resume() { if (!running()) return; vids[cur].play().catch(() => {}); schedule(remain); }

  let mx = 0, my = 0, tx = 0, ty = 0;
  const onMove = (e: PointerEvent) => { tx = e.clientX / innerWidth - 0.5; ty = -(e.clientY / innerHeight - 0.5); };
  if (!mobile) addEventListener('pointermove', onMove, { passive: true });

  let raf = 0, last = performance.now(), t = 0;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!running()) return;
    t += dt;
    const k = 1 - Math.pow(0.05, dt); mx += (tx - mx) * k; my += (ty - my) * k;
    if (next !== -1) {
      prog01 = Math.min(1, (now - transStart) / TRANS);
      if (prog01 >= 1) {
        const prev = cur; cur = next; next = -1; prog01 = 0;
        setSlot('B', cur);
        vids[prev].pause();
        ensure((cur + 1) % clips.length);
        schedule(DUR);
      }
    }
    if (fit(canvas, cw, ch, DPR)) gl.viewport(0, 0, canvas.width, canvas.height);
    upload(cur, 1);
    if (next !== -1) upload(next, 0);
    gl.uniform2f(U.uRes, cw, ch);
    gl.uniform2f(U.uMouse, mx, my);
    gl.uniform1f(U.uTime, t);
    gl.uniform1f(U.uProg, next !== -1 ? prog01 : 0);
    gl.uniform1f(U.uScroll, scroll);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  raf = requestAnimationFrame(frame);

  return {
    goTo: (i) => { clearTimeout(timer); goTo(i); },
    pause: (p) => { paused = p; p ? hold() : resume(); },
    setScroll: (p) => { scroll = p; },
    dispose: () => {
      cancelAnimationFrame(raf); clearTimeout(timer); io.disconnect(); ro.disconnect();
      document.removeEventListener('visibilitychange', onVis); removeEventListener('pointermove', onMove);
      vids.forEach((v) => { v.pause(); v.removeAttribute('src'); v.load(); });
      texs.forEach((x) => gl.deleteTexture(x)); gl.deleteBuffer(buf); gl.deleteProgram(prog);
    },
  };
}
