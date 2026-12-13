import { getGL, program, uniforms as uni, fit } from './gl';

/* Hero showreel.
   - The clips are real <video> elements: the phone's own video scaler shows them at full quality
     and with hardware decoding (best sharpness, least battery).
   - WebGL is used only for the transitions: for 1.5 s a plain-WebGL shader samples the outgoing and
     incoming videos and dissolves one into the other through animated noise, then hides again.
   - Without WebGL the clips simply cross-fade. Pauses off-screen, in background tabs and on demand. */

export type Clip = { id: string; src: string; tall?: boolean };
export type Reel = { goTo: (i: number) => void; pause: (p: boolean) => void; setScroll: (p: number) => void; dispose: () => void };

const VERT = /* glsl */ `attribute vec2 aPos; varying vec2 vUv; void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

// must frame each clip exactly like its <video> element (object-fit + mobile zoom), so the hand-over is invisible
const FRAG = /* glsl */ `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif
  varying vec2 vUv;
  uniform sampler2D uA, uB;
  uniform vec2 uRes, uSizeA, uSizeB;
  uniform float uFitA, uFitB, uZoomA, uZoomB, uProg, uTime;
  const vec3 BG = vec3(0.043, 0.047, 0.055);
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float v = 0.0, a = 0.5; for(int i=0;i<4;i++){ v += a*noise(p); p *= 2.03; a *= 0.5; } return v; }


  vec3 sampleVid(sampler2D t, vec2 uv, vec2 vid, float fit, float zoom){
    float ra = uRes.x / uRes.y, rv = vid.x / vid.y;
    vec2 s = vec2(1.0);
    if (fit < 0.5) { if (ra > rv) s.y = rv / ra; else s.x = ra / rv; }   // cover
    else { if (ra > rv) s.x = ra / rv; else s.y = rv / ra; }              // contain
    vec2 v = (uv - 0.5) * s / zoom + 0.5;
    if (v.x < 0.0 || v.x > 1.0 || v.y < 0.0 || v.y > 1.0) return BG;
    vec2 e = smoothstep(vec2(0.0), vec2(0.15), v) * smoothstep(vec2(0.0), vec2(0.15), 1.0 - v);
    return mix(BG, texture2D(t, v).rgb, e.x * e.y);
  }
  void main(){
    vec3 a = sampleVid(uA, vUv, uSizeA, uFitA, uZoomA);
    vec3 b = sampleVid(uB, vUv, uSizeB, uFitB, uZoomB);
    float n = fbm(vUv * uRes / min(uRes.x, uRes.y) * 4.5 + uTime * 0.05);
    // soft organic dissolve: wide feathered noise band, no hard edges or coloured outlines
    float p = uProg * 1.5 - 0.25;
    gl_FragColor = vec4(mix(a, b, smoothstep(p - 0.2, p + 0.02, n)), 1.0);
  }`;

export function createReel(stage: HTMLElement, canvas: HTMLCanvasElement, clips: Clip[], opts: { duration?: number; onChange?: (i: number) => void }): Reel {
  const mobile = matchMedia('(max-width: 860px), (pointer: coarse)').matches;
  const DUR = opts.duration ?? 6000, TRANS = 1500;
  const fitOf = (i: number) => (clips[i].tall || mobile ? 1 : 0);

  // the visible videos
  const vids = clips.map((c, i) => {
    const v = document.createElement('video');
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'none';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
    v.className = 'reel-v';
    v.dataset.src = c.src;
    v.addEventListener('loadedmetadata', () => { if (mobile && !clips[i].tall && v.videoWidth >= v.videoHeight) v.classList.add('zoom'); place(i); });
    stage.insertBefore(v, canvas);
    return v;
  });
  const zoomOf = (i: number) => (vids[i].classList.contains('zoom') ? 1.6 : 1);
  // size each video element to exactly the framed clip (same maths as the shader), so its edges can be feathered with a CSS mask
  let SW = 1, SH = 1;
  function place(i: number) {
    const v = vids[i]; if (!v.videoWidth) return;
    const rv = v.videoWidth / v.videoHeight, rs = SW / SH, z = zoomOf(i);
    let w: number, h: number;
    if ((rs > rv) === (fitOf(i) === 1)) { h = SH; w = SH * rv; } else { w = SW; h = SW / rv; }
    w *= z; h *= z;
    Object.assign(v.style, { width: `${w}px`, height: `${h}px`, left: `${(SW - w) / 2}px`, top: `${(SH - h) / 2}px` });
  }
  const sro = new ResizeObserver(() => { SW = stage.clientWidth || 1; SH = stage.clientHeight || 1; vids.forEach((_, i) => place(i)); });
  sro.observe(stage);
  const ensure = (i: number) => { const v = vids[i]; if (!v.src) { v.src = v.dataset.src!; v.preload = 'auto'; v.load(); } return v; };

  // ---- WebGL transition layer (optional) ----
  const gl = getGL(canvas, { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: false });
  const prog = gl ? program(gl, VERT, FRAG) : null;
  let U: Record<string, WebGLUniformLocation | null> = {};
  let texA: WebGLTexture | null = null, texB: WebGLTexture | null = null, buf: WebGLBuffer | null = null;
  const DPR = Math.min(devicePixelRatio || 1, mobile ? 1.5 : 1.25); // only visible for 1.5 s while moving: no need for full density
  if (gl && prog) {
    gl.useProgram(prog);
    U = uni(gl, prog, ['uA', 'uB', 'uRes', 'uSizeA', 'uSizeB', 'uFitA', 'uFitB', 'uZoomA', 'uZoomB', 'uProg', 'uTime']);
    buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    const mk = (unit: number) => {
      const t = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([11, 12, 14]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    texA = mk(0); texB = mk(1);
    gl.uniform1i(U.uA, 0); gl.uniform1i(U.uB, 1);
  }
  const useGL = !!(gl && prog);

  let cur = 0, next = -1, transStart = 0, timer = 0, paused = false, visible = true, remain = DUR, schedAt = 0, raf = 0;
  const running = () => !paused && visible && !document.hidden;
  const schedule = (ms: number) => { clearTimeout(timer); remain = ms; schedAt = performance.now(); if (running() && clips.length > 1) timer = window.setTimeout(() => goTo(cur + 1), ms); };

  const upload = (unit: number, tex: WebGLTexture | null, v: HTMLVideoElement) => {
    if (!gl) return;
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex);
    if (v.readyState >= 2) { try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v); } catch { /* frame not ready */ } }
  };
  const draw = (p: number, now: number) => {
    if (!gl) return;
    const r = stage.getBoundingClientRect();
    if (fit(canvas, r.width, r.height, DPR)) gl.viewport(0, 0, canvas.width, canvas.height);
    const a = vids[next], b = vids[cur];
    upload(0, texA, a); upload(1, texB, b);
    gl.uniform2f(U.uRes, r.width, r.height);
    gl.uniform2f(U.uSizeA, a.videoWidth || 16, a.videoHeight || 9); gl.uniform2f(U.uSizeB, b.videoWidth || 16, b.videoHeight || 9);
    gl.uniform1f(U.uFitA, fitOf(next)); gl.uniform1f(U.uFitB, fitOf(cur));
    gl.uniform1f(U.uZoomA, zoomOf(next)); gl.uniform1f(U.uZoomB, zoomOf(cur));
    gl.uniform1f(U.uProg, p); gl.uniform1f(U.uTime, now / 1000);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  const finish = () => {
    const prev = cur; cur = next; next = -1;
    vids[cur].classList.add('on'); vids[prev].classList.remove('on');
    // keep the WebGL layer on top a moment longer so the video underneath has painted before it is revealed
    window.setTimeout(() => { if (next === -1) canvas.classList.remove('on'); vids[prev].pause(); }, 160);
    ensure((cur + 1) % clips.length);
    schedule(DUR);
  };
  const loop = (now: number) => {
    if (next === -1) return;
    const p = Math.min(1, (now - transStart) / TRANS);
    draw(p, now);
    if (p >= 1) finish(); else raf = requestAnimationFrame(loop);
  };

  function goTo(i: number) {
    i = (i + clips.length) % clips.length;
    if (i === cur || next !== -1) { if (next === -1) schedule(DUR); return; }
    const v = ensure(i);
    const start = () => {
      v.currentTime = 0; v.play().catch(() => {});
      next = i; transStart = performance.now();
      opts.onChange?.(i);
      if (useGL) {
        draw(0, transStart);               // first frame identical to the video underneath, then reveal the layer
        canvas.classList.add('on');
        raf = requestAnimationFrame(loop);
      } else {                              // no WebGL: CSS cross-fade
        v.classList.add('on', 'fading');
        window.setTimeout(() => { v.classList.remove('fading'); vids[cur].classList.remove('on'); vids[cur].pause(); cur = i; next = -1; ensure((cur + 1) % clips.length); schedule(DUR); }, TRANS);
      }
    };
    if (v.readyState >= 2) start(); else v.addEventListener('loadeddata', start, { once: true });
  }

  // first clip
  const v0 = ensure(0);
  v0.classList.add('on');
  v0.play().catch(() => {});
  if (clips.length > 1) { ensure(1); schedule(DUR); }

  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? resume() : hold(); }, { threshold: 0.05 });
  io.observe(stage);
  const onVis = () => (document.hidden ? hold() : resume());
  document.addEventListener('visibilitychange', onVis);
  function hold() { clearTimeout(timer); remain = Math.max(400, remain - (performance.now() - schedAt)); vids[cur].pause(); }
  function resume() { if (!running()) return; vids[cur].play().catch(() => {}); schedule(remain); }

  // cursor parallax + scroll zoom on the whole stage (videos and transition layer move together)
  let mx = 0, my = 0, tx = 0, ty = 0, scroll = 0, praf = 0;
  const apply = () => { stage.style.transform = `translate3d(${(-mx * 16).toFixed(2)}px, ${(my * 12).toFixed(2)}px, 0) scale(${(1 + scroll * 0.12).toFixed(4)})`; };
  const ptick = () => {
    mx += (tx - mx) * 0.06; my += (ty - my) * 0.06; apply();
    praf = Math.abs(tx - mx) + Math.abs(ty - my) > 0.0005 ? requestAnimationFrame(ptick) : 0;
  };
  const onMove = (e: PointerEvent) => { tx = e.clientX / innerWidth - 0.5; ty = -(e.clientY / innerHeight - 0.5); if (!praf && running()) praf = requestAnimationFrame(ptick); };
  if (!mobile) addEventListener('pointermove', onMove, { passive: true });

  return {
    goTo: (i) => { clearTimeout(timer); goTo(i); },
    pause: (p) => { paused = p; p ? hold() : resume(); },
    setScroll: (p) => { scroll = p; apply(); },
    dispose: () => {
      cancelAnimationFrame(raf); cancelAnimationFrame(praf); clearTimeout(timer); io.disconnect(); sro.disconnect();
      document.removeEventListener('visibilitychange', onVis); removeEventListener('pointermove', onMove);
      vids.forEach((v) => { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); });
      if (gl) { gl.deleteTexture(texA); gl.deleteTexture(texB); gl.deleteBuffer(buf); gl.deleteProgram(prog); }
    },
  };
}
