import * as THREE from 'three';

/* Full-page WebGL atmosphere: layered emerald bokeh particles.
   - three depth layers, soft discs rendered in a shader (additive)
   - drift + twinkle on the GPU, parallax with scroll and cursor
   - pauses when the tab is hidden or when paused() is called (e.g. modal open) */

const VERT = /* glsl */ `
  attribute float aSize; attribute float aSeed; attribute float aDepth;
  uniform float uTime, uScroll, uPx, uH;
  uniform vec2 uMouse;
  varying float vAlpha; varying float vSoft;
  void main(){
    vec3 p = position;
    float t = uTime * (0.05 + aDepth * 0.05);
    p.x += sin(t + aSeed * 6.28) * (0.25 + aDepth * 0.35);
    p.y += cos(t * 0.8 + aSeed * 4.0) * (0.2 + aDepth * 0.3);
    // scroll parallax: near layers move faster, wrap vertically
    p.y = mod(p.y + uScroll * (0.6 + aDepth * 1.8) + uH, uH * 2.0) - uH;
    p.xy += uMouse * (0.15 + aDepth * 0.6);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = aSize * uPx * (1.0 + aDepth * 2.4) * (12.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
    float tw = 0.55 + 0.45 * sin(uTime * (0.4 + aSeed) + aSeed * 20.0);
    vAlpha = tw * mix(0.55, 0.28, aDepth);
    vSoft = mix(0.15, 0.55, aDepth);        // near = blurrier (bokeh)
  }`;

const FRAG = /* glsl */ `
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
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' });
  } catch { return null; }
  const mobile = matchMedia('(max-width: 860px), (pointer: coarse)').matches;
  const px = Math.min(devicePixelRatio || 1, mobile ? 1.25 : 1.5);
  renderer.setPixelRatio(px);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 50);
  camera.position.z = 10;

  const N = mobile ? 90 : 190, H = 9;
  const pos = new Float32Array(N * 3), size = new Float32Array(N), seed = new Float32Array(N), depth = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const d = Math.pow(Math.random(), 1.6);         // most particles far & small
    depth[i] = d;
    pos[i * 3] = (Math.random() - 0.5) * 22;
    pos[i * 3 + 1] = (Math.random() - 0.5) * H * 2;
    pos[i * 3 + 2] = -6 + d * 10;
    size[i] = 1.2 + Math.random() * 3.5 * (0.4 + d);
    seed[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  geo.setAttribute('aDepth', new THREE.BufferAttribute(depth, 1));
  const uniforms = { uTime: { value: 0 }, uScroll: { value: 0 }, uPx: { value: px }, uH: { value: H }, uMouse: { value: new THREE.Vector2() } };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  scene.add(new THREE.Points(geo, mat));

  const mouse = new THREE.Vector2(), target = new THREE.Vector2();
  const onMove = (e: PointerEvent) => { target.set(e.clientX / innerWidth - 0.5, -(e.clientY / innerHeight - 0.5)); };
  const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  resize();
  addEventListener('resize', resize);
  if (!mobile) addEventListener('pointermove', onMove, { passive: true });

  let raf = 0, paused = false, last = performance.now(), t = 0;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (paused || document.hidden) return;
    t += dt;
    mouse.lerp(target, 1 - Math.pow(0.04, dt));
    uniforms.uTime.value = t;
    uniforms.uScroll.value = scrollY / innerHeight * 1.2;
    uniforms.uMouse.value.copy(mouse);
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(frame);

  return {
    pause: (p) => { paused = p; },
    dispose: () => {
      cancelAnimationFrame(raf);
      removeEventListener('resize', resize);
      removeEventListener('pointermove', onMove);
      geo.dispose(); mat.dispose(); renderer.dispose();
    },
  };
}
