import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { Bounds, ContactShadows, OrbitControls, useGLTF } from '@react-three/drei';
import { Mesh, MeshStandardMaterial } from 'three';
import { Grid3X3, Maximize2, Pause, RotateCw } from 'lucide-react';
import { CANVAS_DPR, IS_TOUCH } from '@/lib/perf';
import { usePreferences } from '@/hooks/use-preferences';
import { useInView } from '@/hooks/use-in-view';
import { cn } from '@/lib/utils';

class Boundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function Model({ src, wireframe }: { src: string; wireframe: boolean }) {
  const { scene } = useGLTF(src);
  const clone = useMemo(() => {
    const copy = scene.clone(true);
    copy.traverse(item => {
      if (!(item instanceof Mesh)) return;
      const list = Array.isArray(item.material) ? item.material : [item.material];
      const next = list.map(source => { const m = source.clone(); if (m instanceof MeshStandardMaterial) { m.wireframe = wireframe; m.roughness = Math.max(m.roughness, 0.5); } return m; });
      item.material = Array.isArray(item.material) ? next : next[0];
    });
    return copy;
  }, [scene, wireframe]);
  useEffect(() => () => { clone.traverse(item => { if (item instanceof Mesh) (Array.isArray(item.material) ? item.material : [item.material]).forEach(m => m.dispose()); }); }, [clone]);
  return <primitive object={clone} />;
}

/** Orbit viewer for a person's 3D double. Renders only while on screen; drag to turn, pinch or scroll to zoom. */
export default function Viewer({ src, className, label = '3D double', controls = true }: { src: string; className?: string; label?: string; controls?: boolean }) {
  const { reducedMotion } = usePreferences();
  const wrap = useRef<HTMLDivElement>(null); const visible = useInView(wrap, '80px');
  const [rotate, setRotate] = useState<boolean>(!reducedMotion); const [wireframe, setWireframe] = useState<boolean>(false);
  const note = (text: string) => <div role="status" className="absolute inset-0 flex items-center justify-center px-6 text-center font-mono text-[12px] font-bold uppercase tracking-[0.1em] text-ink/45">{text}</div>;
  return (
    <div ref={wrap} className={cn('mirror relative overflow-hidden', className)}>
      <div className="scan-grid pointer-events-none absolute inset-0" aria-hidden />
      <Boundary fallback={note('3D is not available on this device')}>
        <Suspense fallback={note('Loading the 3D double')}>
          <Canvas className="touch-pan-y" dpr={CANVAS_DPR} camera={{ position: [0, 0.3, 4.6], fov: 34 }} gl={{ antialias: !IS_TOUCH, alpha: true, powerPreference: 'high-performance' }} frameloop={visible && rotate ? 'always' : 'demand'}>
            <ambientLight intensity={1.5} />
            <hemisphereLight args={['#ffffff', '#c9cad6', 0.8]} />
            <directionalLight position={[4, 5, 3]} intensity={2.6} />
            <directionalLight position={[-4, 1, -3]} intensity={0.9} color="#dfe4ff" />
            <Bounds fit clip observe margin={1.15}><Model src={src} wireframe={wireframe} /></Bounds>
            <ContactShadows position={[0, -1.05, 0]} opacity={0.3} scale={7} blur={2.6} far={4} frames={1} />
            <OrbitControls makeDefault enablePan={false} autoRotate={rotate} autoRotateSpeed={1.1} minDistance={1.4} maxDistance={9} minPolarAngle={Math.PI * 0.2} maxPolarAngle={Math.PI * 0.65} />
          </Canvas>
        </Suspense>
      </Boundary>
      <span className="chip pointer-events-none absolute left-4 top-4">{label}</span>
      {controls && (
        <div className="raised absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-1 rounded-full p-1">
          <button type="button" onClick={() => setRotate(!rotate)} aria-pressed={rotate} aria-label={rotate ? 'Pause rotation' : 'Rotate'} className="press flex size-10 items-center justify-center rounded-full hover:bg-ink/5">{rotate ? <Pause className="size-4" /> : <RotateCw className="size-4" />}</button>
          <button type="button" onClick={() => setWireframe(!wireframe)} aria-pressed={wireframe} aria-label="Wireframe" className={cn('press flex size-10 items-center justify-center rounded-full hover:bg-ink/5', wireframe && 'bg-ink text-white hover:bg-ink')}><Grid3X3 className="size-4" /></button>
          <button type="button" onClick={() => { if (document.fullscreenEnabled) void wrap.current?.requestFullscreen().catch(() => undefined); }} aria-label="Full screen" className="press flex size-10 items-center justify-center rounded-full hover:bg-ink/5"><Maximize2 className="size-4" /></button>
        </div>
      )}
    </div>
  );
}
