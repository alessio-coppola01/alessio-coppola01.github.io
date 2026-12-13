import { getGL, program, uniforms as uni, fit } from './gl';

/* Full-page WebGL atmosphere: layered emerald bokeh particles (plain WebGL, no engine).
   - three depth layers, soft discs rendered in a shader (additive)
   - drift + twinkle on the GPU, parallax with scroll and cursor
   - pauses when the tab is hidden or when pause() is called (e.g. modal open) */

const VERT = /* glsl */ `
  attribute vec3 aPos; attribute float aSize; attribute float aSeed; attribute float aDepth;
  uniform float uTime, uScroll, uPx, uH, uAspect;
  uniform vec2 uMouse;
  varying float vAlpha; varying float vSoft;
  const float F = 2.1445;                    // 1 / tan(25deg): 50deg vertical field of view
  void main(){
    vec3 p = aPos;
    float t = uTime * (0.05 + aDepth * 0.05);
    p.x += sin(t + aSeed * 6.28) * (0.25 + aDepth * 0.35);
    p.y += cos(t * 0.8 + aSeed * 4.0) * (0.2 + aDepth * 0.3);
    // scroll parallax: near layers move faster, wrap vertically
    p.y = mod(p.y + uScroll * (0.6 + aDepth * 1.8) + uH, uH * 2.0) - uH;
    p.xy += uMouse * (0.15 + aDepth * 0.6);
    float w = 10.0 - p.z;                     // camera at z = 10 looking down -z
    gl_Position = vec4(p.x * F / uAspect, p.y * F, 0.0, w);
    gl_PointSize = aSize * uPx * (1.0 + aDepth * 2.4) * (12.0 / w);
    float tw = 0.55 + 0.45 * sin(uTime * (0.4 + aSeed) + aSeed * 20.0);
    vAlpha = tw * mix(0.55, 0.28, aDepth);
    vSoft = mix(0.15, 0.55, aDepth);          // near = blurrier (bokeh)
  }`;

const FRAG = /* glsl */ `
  precision mediump float;
  varying float vAlpha; varying float vSoft;
  void main(){
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = 1.0 - smoothstep(1.0 - vSoft, 1.0, d);
    a *= mix(1.0, 0.75 + 0.25 * smoothstep(0.6, 0.95, d), vSoft); // slight bokeh rim
    vec3 col = mix(vec3(0.23, 0.72, 0.47), vec3(0.55, 0.95, 0.75), 1.0 - d);
    gl_FragColor = vec4(col * a * vAlpha, a * vAlpha);
  }`;

export type Atmosphere = { dispose: () => void; pause: (p: boolean) => void };

export function createAtmosphere(canvas: HTMLCanvasElement): Atmosphere | null {
  const gl = getGL(canvas, { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const prog = program(gl, VERT, FRAG);
  if (!prog) return null;
  gl.useProgram(prog);
  const U = uni(gl, prog, ['uTime', 'uScroll', 'uPx', 'uH', 'uAspect', 'uMouse']);

  const mobile = matchMedia('(max-width: 860px), (pointer: coarse)').matches;
  const px = Math.min(devicePixelRatio || 1, mobile ? 1.5 : 1.5);
  const N = mobile ? 80 : 190, H = 9;
  // interleaved: x y z size seed depth
  const data = new Float32Array(N * 6);
  for (let i = 0; i < N; i++) {
    const d = Math.pow(Math.random(), 1.6);         // most particles far & small
    data.set([(Math.random() - 0.5) * 22, (Math.random() - 0.5) * H * 2, -6 + d * 10, 1.2 + Math.random() * 3.5 * (0.4 + d), Math.random(), d], i * 6);
  }
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  const attr = (name: string, n: number, off: number) => {
    const l = gl.getAttribLocation(prog, name);
    gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 24, off * 4);
  };
  attr('aPos', 3, 0); attr('aSize', 1, 3); attr('aSeed', 1, 4); attr('aDepth', 1, 5);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  gl.clearColor(0, 0, 0, 0);
  gl.uniform1f(U.uPx, px); gl.uniform1f(U.uH, H);

  let tx = 0, ty = 0, mx = 0, my = 0;
  const onMove = (e: PointerEvent) => { tx = e.clientX / innerWidth - 0.5; ty = -(e.clientY / innerHeight - 0.5); };
  if (!mobile) addEventListener('pointermove', onMove, { passive: true });

  let raf = 0, paused = false, last = performance.now(), t = 0;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (paused || document.hidden) return;
    t += dt;
    const k = 1 - Math.pow(0.04, dt); mx += (tx - mx) * k; my += (ty - my) * k;
    if (fit(canvas, innerWidth, innerHeight, px)) gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(U.uAspect, innerWidth / innerHeight);
    gl.uniform1f(U.uTime, t);
    gl.uniform1f(U.uScroll, (scrollY / innerHeight) * 1.2);
    gl.uniform2f(U.uMouse, mx, my);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, N);
  };
  raf = requestAnimationFrame(frame);

  return {
    pause: (p) => { paused = p; },
    dispose: () => {
      cancelAnimationFrame(raf);
      removeEventListener('pointermove', onMove);
      gl.deleteBuffer(buf); gl.deleteProgram(prog);
    },
  };
}
