import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, PerformanceMonitor, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';

/* ------------------------------------------------------------------
   Interactive character stage.
   - cinematic reveal: black → key light ramps up → camera dolly-in
   - drag (mouse / touch) to rotate, gentle follow of the cursor
   - adaptive quality (PerformanceMonitor + capped DPR)
   - renders only while visible (frameloop toggled by IntersectionObserver)
   - GLB pipeline: Draco + Meshopt + KTX2, decoders self-hosted in /draco and /basis
   - without a model: a clearly labelled procedural placeholder
------------------------------------------------------------------- */

const BASE = import.meta.env.BASE_URL;
const ktx2 = new KTX2Loader().setTranscoderPath(`${BASE}basis/`);

type Props = {
  src?: string;
  mode?: 'hero' | 'viewer';
  onReady?: () => void;
  onError?: () => void;
};

const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

function Rig({ children, mode, dragRef }: { children: ReactNode; mode: 'hero' | 'viewer'; dragRef: React.MutableRefObject<{ vel: number; rot: number }> }) {
  const group = useRef<THREE.Group>(null);
  const { camera, pointer, size } = useThree();
  const t0 = useRef<number | null>(null);
  useFrame((state, dt) => {
    if (t0.current === null) t0.current = state.clock.elapsedTime;
    const t = state.clock.elapsedTime - t0.current;
    const k = easeOut((t - 0.4) / 3.2);
    // camera dolly-in and settle
    const aspect = size.width / Math.max(1, size.height);
    const end = (mode === 'hero' ? 5.6 : 4.6) * (aspect < 0.9 ? 1.25 : 1);
    const z = THREE.MathUtils.lerp(end * 1.8, end, k);
    camera.position.set(Math.sin(t * 0.15) * 0.25, 0.35 + Math.sin(t * 0.21) * 0.05, z);
    camera.lookAt(0, 0.15, 0);
    // drag inertia + idle turn + cursor follow
    const d = dragRef.current;
    d.rot += d.vel; d.vel *= 0.93;
    if (Math.abs(d.vel) < 0.0004) d.rot += dt * 0.12;
    if (group.current) {
      group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, d.rot + pointer.x * 0.35, 6, dt);
      group.current.rotation.x = THREE.MathUtils.damp(group.current.rotation.x, -pointer.y * 0.08, 6, dt);
    }
  });
  return <group ref={group}>{children}</group>;
}

function RevealLights() {
  const key = useRef<THREE.SpotLight>(null);
  const rimA = useRef<THREE.PointLight>(null);
  const rimB = useRef<THREE.PointLight>(null);
  const t0 = useRef<number | null>(null);
  useFrame((state) => {
    if (t0.current === null) t0.current = state.clock.elapsedTime;
    const t = state.clock.elapsedTime - t0.current;
    const a = easeOut((t - 0.2) / 2.6), b = easeOut((t - 1.2) / 2.2);
    if (key.current) key.current.intensity = 70 * a;
    if (rimA.current) rimA.current.intensity = 26 * b * (0.9 + Math.sin(t * 0.8) * 0.1);
    if (rimB.current) rimB.current.intensity = 14 * b;
  });
  return (
    <>
      <ambientLight intensity={0.06} />
      <spotLight ref={key} position={[2.6, 4.2, 3.4]} angle={0.42} penumbra={0.9} intensity={0} color="#fff3e6" />
      <pointLight ref={rimA} position={[-2.4, 1.6, -2.2]} intensity={0} color="#3ab877" distance={12} />
      <pointLight ref={rimB} position={[2.2, -0.4, -2.6]} intensity={0} color="#2f7d8c" distance={10} />
    </>
  );
}

/** Procedural clay bust — a placeholder, labelled as such in the UI. */
function Placeholder() {
  const geo = useMemo(() => {
    // silhouette profile (radius, height) for a lathe: shoulders → neck → head
    const p: [number, number][] = [
      [0.001, -1.35], [0.95, -1.35], [1.05, -1.2], [1.0, -0.95], [0.78, -0.72], [0.42, -0.6],
      [0.3, -0.45], [0.29, -0.2], [0.34, -0.05], [0.47, 0.12], [0.55, 0.38], [0.57, 0.62],
      [0.53, 0.86], [0.42, 1.06], [0.25, 1.18], [0.001, 1.22],
    ];
    const pts = p.map(([x, y]) => new THREE.Vector2(x, y));
    const curve = new THREE.SplineCurve(pts);
    const g = new THREE.LatheGeometry(curve.getPoints(90), 96);
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <group position={[0, -0.05, 0]}>
      <mesh geometry={geo} castShadow>
        <meshPhysicalMaterial color="#8c8983" roughness={0.72} metalness={0} clearcoat={0.08} />
      </mesh>
      <mesh geometry={geo} scale={1.002}>
        <meshBasicMaterial color="#3ab877" wireframe transparent opacity={0.05} />
      </mesh>
      {/* turntable */}
      <mesh position={[0, -1.42, 0]} receiveShadow>
        <cylinderGeometry args={[1.35, 1.42, 0.12, 96]} />
        <meshStandardMaterial color="#141518" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh position={[0, -1.355, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.22, 1.26, 128]} />
        <meshBasicMaterial color="#3ab877" toneMapped={false} />
      </mesh>
    </group>
  );
}

function Model({ src, onReady }: { src: string; onReady?: () => void }) {
  const gl = useThree((s) => s.gl);
  const gltf = useGLTF(src, `${BASE}draco/`, true, (loader) => {
    ktx2.detectSupport(gl);
    (loader as unknown as { setKTX2Loader: (l: KTX2Loader) => void }).setKTX2Loader(ktx2);
  });
  const scene = useMemo(() => {
    const s = gltf.scene.clone(true);
    // normalise: centre and fit to ~2.6 units tall, feet on the turntable
    const box = new THREE.Box3().setFromObject(s);
    const size = box.getSize(new THREE.Vector3());
    const scale = 2.6 / Math.max(size.y, size.x, size.z);
    s.scale.setScalar(scale);
    box.setFromObject(s);
    const c = box.getCenter(new THREE.Vector3());
    s.position.sub(c);
    s.position.y += 0.1;
    s.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return s;
  }, [gltf]);
  useEffect(() => { onReady?.(); }, [onReady]);
  return <primitive object={scene} />;
}

class ModelBoundary extends Component<{ fallback: ReactNode; onError?: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError?.(); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export default function Stage({ src, mode = 'hero', onReady, onError }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const drag = useRef({ vel: 0, rot: 0.5 });
  const [visible, setVisible] = useState(true);
  const mobile = typeof matchMedia !== 'undefined' && matchMedia('(max-width: 860px), (pointer: coarse)').matches;
  const [dpr, setDpr] = useState(mobile ? 1.25 : 1.6);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.01 });
    io.observe(el);
    // horizontal drag rotates; vertical gestures still scroll the page (touch-action: pan-y)
    let down = false, lx = 0;
    const pd = (e: PointerEvent) => { down = true; lx = e.clientX; el.classList.add('dragging'); };
    const pm = (e: PointerEvent) => { if (!down) return; const dx = e.clientX - lx; lx = e.clientX; drag.current.vel = dx * 0.0045; };
    const pu = () => { down = false; el.classList.remove('dragging'); };
    el.addEventListener('pointerdown', pd);
    addEventListener('pointermove', pm, { passive: true });
    addEventListener('pointerup', pu);
    addEventListener('pointercancel', pu);
    const hidden = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      io.disconnect();
      el.removeEventListener('pointerdown', pd);
      removeEventListener('pointermove', pm);
      removeEventListener('pointerup', pu);
      removeEventListener('pointercancel', pu);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, []);

  useEffect(() => { if (!src) onReady?.(); }, [src, onReady]);

  return (
    <div ref={wrap} className="stage3d" aria-hidden="true">
      <Canvas
        frameloop={visible ? 'always' : 'never'}
        dpr={dpr}
        shadows={!mobile}
        camera={{ fov: 32, position: [0, 0.35, 8.5], near: 0.1, far: 60 }}
        gl={{ antialias: !mobile, powerPreference: 'high-performance', alpha: true }}
        onCreated={({ gl }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; gl.setClearColor(0x000000, 0); }}
      >
        <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr(mobile ? 1.25 : 1.6)} />
        <RevealLights />
        <Environment resolution={64}>
          <Lightformer intensity={0.6} position={[0, 4, -6]} scale={[8, 3, 1]} color="#ffffff" />
          <Lightformer intensity={0.8} position={[-5, 1, -2]} rotation-y={Math.PI / 2} scale={[4, 6, 1]} color="#3ab877" />
        </Environment>
        <Rig mode={mode} dragRef={drag}>
          {src ? (
            <ModelBoundary fallback={<Placeholder />} onError={onError}>
              <Suspense fallback={null}>
                <Model src={src} onReady={onReady} />
              </Suspense>
            </ModelBoundary>
          ) : (
            <Placeholder />
          )}
        </Rig>
        {!mobile && <ContactShadows position={[0, -1.5, 0]} opacity={0.55} scale={6} blur={2.6} far={2.5} resolution={256} frames={1} />}
      </Canvas>
    </div>
  );
}
