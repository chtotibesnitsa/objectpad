import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react';
import { BufferAttribute, BufferGeometry, DoubleSide, Group, IcosahedronGeometry, InstancedMesh, LinearFilter, Mesh, Object3D, PerspectiveCamera, Scene, ShaderMaterial, Texture, VideoTexture, WebGLRenderer } from 'three';
import { FACE_POSITIONS, FACE_TRIANGLES } from './faceModel';
import { applyStencil, loopStencil, vertexNormals } from './subdivide';
import { PT, type ArFrame } from '@/lib/arScan';
import { IS_TOUCH } from '@/lib/perf';
import { cn } from '@/lib/utils';

/*
 * The mirror. A face in liquid chrome that reflects a soft sky. At rest it is a generic face that turns towards the
 * pointer. With the camera on, the same mesh is driven by the visitor's own facial landmarks, on their device, so the
 * mirror moves when they move, and their own picture shows in the metal. The rim dissolves into dots and drops of the same metal drift up from it.
 */

const SKY = /* glsl */ `
uniform float uTime; uniform sampler2D uVideo; uniform float uVideoMix;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.3) * 0.3 + noise(p * 4.3 + 1.7) * 0.15; }
vec3 sky(vec3 d) {
  float y = d.y;
  vec3 c = mix(vec3(1.0, 0.92, 0.84), vec3(0.66, 0.82, 1.0), smoothstep(0.0, 0.3, y));
  c = mix(c, vec3(0.13, 0.38, 0.96), smoothstep(0.25, 1.0, y));
  float cloud = fbm(d.xz / (abs(y) + 0.4) * 1.3 + vec2(uTime * 0.035, 0.0));
  c = mix(c, vec3(1.0), smoothstep(0.48, 0.8, cloud) * smoothstep(0.02, 0.3, y) * 0.7);
  vec3 ground = mix(vec3(1.0, 0.84, 0.72), vec3(0.12, 0.17, 0.4), smoothstep(-0.02, -0.14, y));
  ground = mix(ground, vec3(0.8, 0.87, 1.0), smoothstep(-0.14, -0.46, y));
  c = mix(ground, c, smoothstep(-0.025, 0.025, y));
  float sun = max(dot(d, normalize(vec3(-0.5, 0.52, 0.7))), 0.0);
  c += vec3(1.0, 0.96, 0.88) * (pow(sun, 220.0) * 5.0 + pow(sun, 14.0) * 0.4);
  c += vec3(1.0) * smoothstep(0.1, 0.0, abs(d.x - 0.66)) * smoothstep(-0.15, 0.1, y) * smoothstep(0.85, 0.45, y) * 0.5;
  return c;
}`;

const VERT = /* glsl */ `
attribute float aRim; attribute vec2 aUv; varying vec3 vNormal; varying vec3 vWorld; varying float vRim; varying vec3 vLocal; varying vec2 vUv;
void main() {
  #ifdef USE_INSTANCING
    mat4 m = modelMatrix * instanceMatrix;
  #else
    mat4 m = modelMatrix;
  #endif
  vec4 world = m * vec4(position, 1.0);
  vWorld = world.xyz; vLocal = position; vRim = aRim; vUv = aUv;
  vNormal = normalize(mat3(m) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAG = /* glsl */ `
precision highp float;
${SKY}
uniform float uCell; uniform float uFlow; uniform float uAlpha;
varying vec3 vNormal; varying vec3 vWorld; varying float vRim; varying vec3 vLocal; varying vec2 vUv;
void main() {
  // Rim: the edge of the face breaks up into a halftone of round dots that shrink to nothing.
  if (vRim < 0.995) {
    vec2 f = fract(gl_FragCoord.xy / uCell) - 0.5;
    if (length(f) > vRim * 0.74) discard;
  }
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  // Liquid: slow waves cross the surface and bend what it reflects.
  n = normalize(n + uFlow * vec3(sin(vLocal.y * 7.0 + uTime * 0.9) + sin(vLocal.x * 5.0 - uTime * 0.6), sin(vLocal.x * 6.0 + uTime * 0.7), 0.0));
  vec3 v = normalize(cameraPosition - vWorld);
  vec3 c = sky(reflect(-v, n));
  float fresnel = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  c = mix(c * 0.96, vec3(1.0), fresnel * 0.4);
  c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 0.88);
  c = mix(c, vec3(0.95, 0.97, 1.0), 0.08);
  // Live: the visitor's own picture sits in the metal, lit by the same reflections, so it reads as their face in chrome.
  if (uVideoMix > 0.0) {
    vec3 you = texture2D(uVideo, vec2(vUv.x, 1.0 - vUv.y) + n.xy * 0.012).rgb;
    float lum = dot(c, vec3(0.3, 0.59, 0.11));
    c = mix(c, you * (0.5 + lum * 0.75) + c * 0.12, uVideoMix * (1.0 - fresnel) * smoothstep(0.1, 0.8, vRim));
  }
  gl_FragColor = vec4(c, uAlpha);
}`;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export default function LiquidFace({ className, live, source, video, drops = 26, lean = 0, onReady }: {
  className?: string;
  /** Camera landmarks drive the face while this is true and a face is found. */
  live?: boolean;
  source?: MutableRefObject<ArFrame>;
  /** When given, the visitor's own picture is laid into the chrome. */
  video?: RefObject<HTMLVideoElement | null>;
  drops?: number;
  /** Resting turn of the head in radians, so the face can look towards the page content. */
  lean?: number;
  onReady?: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const state = useRef({ live: Boolean(live), source, video, lean });
  state.current = { live: Boolean(live), source, video, lean };

  useEffect(() => {
    const el = host.current; if (!el) return;
    let renderer: WebGLRenderer;
    try { renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch { el.dataset.failed = 'true'; return; }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, IS_TOUCH ? 2 : 2);
    renderer.setPixelRatio(dpr); renderer.setClearColor(0x000000, 0);
    const canvas = renderer.domElement; canvas.style.cssText = 'width:100%;height:100%;display:block;touch-action:pan-y'; el.appendChild(canvas);

    // Topology: two rounds of subdivision turn the 468-point landmark mesh into a smooth surface.
    const s1 = loopStencil(FACE_TRIANGLES, 468); const s2 = loopStencil(s1.index, s1.count);
    const mid = new Float32Array(s1.count * 3); const position = new Float32Array(s2.count * 3); const normal = new Float32Array(s2.count * 3);
    const uv0 = new Float32Array(468 * 2); const uv1 = new Float32Array(s1.count * 2); const uv = new Float32Array(s2.count * 2);
    const base = Float32Array.from(FACE_POSITIONS); const target = Float32Array.from(FACE_POSITIONS);
    // How far each vertex is from the open edge of the mesh, in hops, drives the halftone rim.
    const rim0 = new Float32Array(468).fill(9);
    { const count = new Map<number, number>(); const near: number[][] = Array.from({ length: 468 }, () => []);
      for (let t = 0; t < FACE_TRIANGLES.length; t += 3) for (let k = 0; k < 3; k++) { const a = FACE_TRIANGLES[t + k]; const b = FACE_TRIANGLES[t + ((k + 1) % 3)]; const key = a < b ? a * 1000 + b : b * 1000 + a; count.set(key, (count.get(key) ?? 0) + 1); near[a].push(b); near[b].push(a); }
      let front: number[] = []; for (const [key, c] of count) if (c === 1) { const a = Math.floor(key / 1000); const b = key % 1000; rim0[a] = 0; rim0[b] = 0; front.push(a, b); }
      for (let hop = 1; front.length && hop < 9; hop++) { const next: number[] = []; for (const i of front) for (const j of near[i]) if (rim0[j] > hop) { rim0[j] = hop; next.push(j); } front = next; }
      for (let i = 0; i < 468; i++) rim0[i] = Math.min(1, rim0[i] / 2.4); }
    const rim1 = new Float32Array(s1.count); const rim = new Float32Array(s2.count); applyStencil(s1, rim0, rim1, 1); applyStencil(s2, rim1, rim, 1);

    const geometry = new BufferGeometry();
    geometry.setIndex(new BufferAttribute(s2.index, 1));
    const aPosition = new BufferAttribute(position, 3); const aNormal = new BufferAttribute(normal, 3);
    geometry.setAttribute('position', aPosition); geometry.setAttribute('normal', aNormal); geometry.setAttribute('aRim', new BufferAttribute(rim, 1));
    const aUv = new BufferAttribute(uv, 2); geometry.setAttribute('aUv', aUv);
    const rebuild = () => { applyStencil(s1, base, mid); applyStencil(s2, mid, position); vertexNormals(position, s2.index, normal); aPosition.needsUpdate = true; aNormal.needsUpdate = true; };
    rebuild();

    const blank = new Texture();
    const uniforms = { uTime: { value: 0 }, uVideo: { value: blank as Texture }, uVideoMix: { value: 0 }, uCell: { value: 5 * dpr }, uFlow: { value: 0.05 }, uAlpha: { value: 1 } };
    const material = new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, side: DoubleSide });
    const face = new Mesh(geometry, material); face.frustumCulled = false;
    const head = new Group(); head.add(face);

    // Drops of the same metal lift off the jaw and drift up.
    const dropGeometry = new IcosahedronGeometry(1, 3); dropGeometry.setAttribute('aRim', new BufferAttribute(new Float32Array(dropGeometry.attributes.position.count).fill(1), 1)); dropGeometry.setAttribute('aUv', new BufferAttribute(new Float32Array(dropGeometry.attributes.position.count * 2), 2));
    const dropMaterial = new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...uniforms, uFlow: { value: 0 }, uVideoMix: { value: 0 } } });
    const count = IS_TOUCH ? Math.round(drops * 0.6) : drops;
    const cloud = new InstancedMesh(dropGeometry, dropMaterial, count); cloud.frustumCulled = false;
    const seeds = Array.from({ length: count }, (_, i) => { const r = (n: number) => { const x = Math.sin((i + 1) * n) * 43758.5453; return x - Math.floor(x); }; return { angle: r(12.9898) * Math.PI * 2, radius: 0.72 + r(78.233) * 0.75, speed: 0.035 + r(39.346) * 0.06, phase: r(11.135), size: 0.012 + r(93.989) ** 2.2 * 0.075, sway: 0.6 + r(27.61) * 1.6 }; });
    const dummy = new Object3D();

    const scene = new Scene(); scene.add(head); scene.add(cloud);
    const camera = new PerspectiveCamera(26, 1, 0.1, 50);
    const resize = () => {
      const w = el.clientWidth || 1; const h = el.clientHeight || 1; renderer.setSize(w, h, false); camera.aspect = w / h;
      // Keep the whole face in view: fit to height on wide stages, to width on narrow ones.
      const fitH = 1.38 / Math.tan((camera.fov * Math.PI) / 360); const fitW = 1.2 / (Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
      camera.position.set(0, 0.04, Math.max(fitH, fitW)); camera.updateProjectionMatrix(); dirty = true;
    };
    let dirty = true; const observer = new ResizeObserver(resize); observer.observe(el);

    const pointer = { x: 0, y: 0 };
    const move = (e: PointerEvent) => { pointer.x = (e.clientX / window.innerWidth) * 2 - 1; pointer.y = (e.clientY / window.innerHeight) * 2 - 1; };
    if (!IS_TOUCH) window.addEventListener('pointermove', move, { passive: true });
    let visible = true; const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }, { rootMargin: '80px' }); io.observe(el);

    let videoTexture: VideoTexture | null = null; let videoEl: HTMLVideoElement | null = null;
    let raf = 0; let mix = 0; let yaw = 0; let pitch = 0; let ready = false; const start = performance.now(); let last = start;
    const canon = (i: number, c: number): number => FACE_POSITIONS[i * 3 + c];
    const canonSpan = Math.hypot(canon(10, 0) - canon(152, 0), canon(10, 1) - canon(152, 1), canon(10, 2) - canon(152, 2));

    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (!visible || document.hidden) return;
      const now = performance.now(); const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = (now - start) / 1000;
      const st = state.current; const f = st.source?.current; const pts = st.live && f?.found ? f.points : null;
      const wantLive = pts && f ? 1 : 0; mix = lerp(mix, wantLive, 1 - Math.exp(-dt * 5));
      if (pts && f) {
        // Landmarks arrive in image space. Centre them, scale to the resting face and face them at the viewer.
        const aspect = f.vw / (f.vh || 1); const at = (i: number, c: number): number => (c === 0 ? (pts[i * PT] - 0.5) * aspect : c === 1 ? -(pts[i * PT + 1] - 0.5) : -pts[i * PT + 2] * aspect);
        const span = Math.hypot(at(10, 0) - at(152, 0), at(10, 1) - at(152, 1), at(10, 2) - at(152, 2)) || 1; const k = canonSpan / span;
        const cx = (at(234, 0) + at(454, 0)) / 2; const cy = (at(10, 1) + at(152, 1)) / 2; const cz = (at(234, 2) + at(454, 2)) / 2;
        for (let i = 0; i < 468; i++) { target[i * 3] = (at(i, 0) - cx) * k; target[i * 3 + 1] = (at(i, 1) - cy) * k; target[i * 3 + 2] = (at(i, 2) - cz) * k + 0.3; uv0[i * 2] = pts[i * PT]; uv0[i * 2 + 1] = pts[i * PT + 1]; }
        applyStencil(s1, uv0, uv1, 2); applyStencil(s2, uv1, uv, 2); aUv.needsUpdate = true;
      }
      if (mix > 0.002 || dirty) {
        const ease = pts ? 0.55 : 0.2;
        for (let i = 0; i < base.length; i++) { const goal = lerp(FACE_POSITIONS[i], target[i], mix); base[i] += (goal - base[i]) * ease; }
        rebuild(); dirty = false;
      }
      // A mirror flips left and right.
      face.scale.x = mix > 0.5 ? -1 : 1;
      const sway = reduced ? 0 : 1;
      const goalYaw = lerp(st.lean + pointer.x * 0.42 + Math.sin(t * 0.45) * 0.1 * sway, 0, mix); const goalPitch = lerp(pointer.y * 0.22 + Math.sin(t * 0.37) * 0.04 * sway, 0, mix);
      yaw = lerp(yaw, goalYaw, 1 - Math.exp(-dt * 4)); pitch = lerp(pitch, goalPitch, 1 - Math.exp(-dt * 4));
      head.rotation.set(pitch, yaw, 0); head.position.y = Math.sin(t * 0.8) * 0.02 * sway;

      const v = st.video?.current ?? null;
      if (v !== videoEl) { videoTexture?.dispose(); videoTexture = null; videoEl = v; if (v) { videoTexture = new VideoTexture(v); videoTexture.minFilter = LinearFilter; videoTexture.magFilter = LinearFilter; videoTexture.generateMipmaps = false; } uniforms.uVideo.value = videoTexture ?? blank; }
      uniforms.uVideoMix.value = videoTexture && v && v.readyState >= 2 ? mix * 0.62 : 0;
      uniforms.uTime.value = reduced ? 0 : t;

      for (let i = 0; i < count; i++) {
        const s = seeds[i]; const life = (t * s.speed + s.phase) % 1; const grow = Math.sin(life * Math.PI);
        const r = s.radius * (0.86 + life * 0.3); const a = s.angle + Math.sin(t * 0.3 * s.sway + i) * 0.12;
        dummy.position.set(Math.cos(a) * r * 0.95, -1.25 + life * 2.9 + Math.sin(a * 3.0) * 0.2, Math.sin(a) * r * 0.45 - 0.1 + Math.sin(t * s.sway * 0.4 + i) * 0.05);
        dummy.scale.setScalar(s.size * grow * (reduced ? 0.8 : 1)); dummy.updateMatrix(); cloud.setMatrixAt(i, dummy.matrix);
      }
      cloud.instanceMatrix.needsUpdate = true; cloud.rotation.y = yaw * 0.35;
      renderer.render(scene, camera);
      if (!ready) { ready = true; el.dataset.ready = 'true'; onReady?.(); }
    };
    resize(); raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf); observer.disconnect(); io.disconnect(); window.removeEventListener('pointermove', move);
      videoTexture?.dispose(); blank.dispose(); geometry.dispose(); dropGeometry.dispose(); material.dispose(); dropMaterial.dispose(); renderer.dispose(); canvas.remove();
    };
    // The scene is built once; live inputs are read through `state` every frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drops]);

  return <div ref={host} aria-hidden className={cn('liquid-face', className)} />;
}
