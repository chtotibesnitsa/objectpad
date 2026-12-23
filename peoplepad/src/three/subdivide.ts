/**
 * Loop subdivision as a reusable stencil. The stencil depends only on the triangle list, so it is built once and then
 * applied to any set of vertex positions with the same topology: the resting face, or a live face from the camera.
 */
export interface Stencil {
  /** Vertices after subdivision. */
  count: number;
  /** Triangles after subdivision. */
  index: Uint32Array;
  /** Row i of the weight matrix spans src/w[ptr[i] .. ptr[i + 1]]. */
  ptr: Uint32Array; src: Uint32Array; w: Float32Array;
}

export function loopStencil(tri: ArrayLike<number>, n: number): Stencil {
  const key = (a: number, b: number): number => (a < b ? a * 65536 + b : b * 65536 + a);
  const edges = new Map<number, { a: number; b: number; opp: number[]; id: number }>();
  const edge = (a: number, b: number, c: number): number => {
    const k = key(a, b); let e = edges.get(k);
    if (!e) { e = { a, b, opp: [], id: n + edges.size }; edges.set(k, e); }
    e.opp.push(c); return e.id;
  };
  const index = new Uint32Array(tri.length * 4);
  for (let t = 0, o = 0; t < tri.length; t += 3) {
    const a = tri[t]; const b = tri[t + 1]; const c = tri[t + 2];
    const ab = edge(a, b, c); const bc = edge(b, c, a); const ca = edge(c, a, b);
    index.set([a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca], o); o += 12;
  }
  const near: number[][] = Array.from({ length: n }, () => []); const rim: number[][] = Array.from({ length: n }, () => []);
  for (const e of edges.values()) { near[e.a].push(e.b); near[e.b].push(e.a); if (e.opp.length === 1) { rim[e.a].push(e.b); rim[e.b].push(e.a); } }
  const count = n + edges.size; const ptr = new Uint32Array(count + 1); const src: number[] = []; const w: number[] = [];
  for (let i = 0; i < n; i++) {
    ptr[i] = src.length;
    if (rim[i].length === 2) { src.push(i, rim[i][0], rim[i][1]); w.push(0.75, 0.125, 0.125); }
    else if (rim[i].length > 0 || near[i].length === 0) { src.push(i); w.push(1); }
    else { const k = near[i].length; const beta = k === 3 ? 3 / 16 : 3 / (8 * k); src.push(i, ...near[i]); w.push(1 - k * beta, ...near[i].map(() => beta)); }
  }
  for (const e of edges.values()) {
    ptr[e.id] = src.length;
    if (e.opp.length === 2) { src.push(e.a, e.b, e.opp[0], e.opp[1]); w.push(0.375, 0.375, 0.125, 0.125); }
    else { src.push(e.a, e.b); w.push(0.5, 0.5); }
  }
  ptr[count] = src.length;
  return { count, index, ptr, src: Uint32Array.from(src), w: Float32Array.from(w) };
}

/** Applies a stencil to `size`-component vertex data. */
export function applyStencil(s: Stencil, input: Float32Array, out: Float32Array, size = 3): void {
  for (let i = 0; i < s.count; i++) {
    for (let c = 0; c < size; c++) {
      let sum = 0;
      for (let k = s.ptr[i]; k < s.ptr[i + 1]; k++) sum += input[s.src[k] * size + c] * s.w[k];
      out[i * size + c] = sum;
    }
  }
}

/** Smooth vertex normals from an indexed triangle list, written into `out`. */
export function vertexNormals(position: Float32Array, index: Uint32Array, out: Float32Array): void {
  out.fill(0);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3; const b = index[t + 1] * 3; const c = index[t + 2] * 3;
    const ux = position[b] - position[a]; const uy = position[b + 1] - position[a + 1]; const uz = position[b + 2] - position[a + 2];
    const vx = position[c] - position[a]; const vy = position[c + 1] - position[a + 1]; const vz = position[c + 2] - position[a + 2];
    const nx = uy * vz - uz * vy; const ny = uz * vx - ux * vz; const nz = ux * vy - uy * vx;
    out[a] += nx; out[a + 1] += ny; out[a + 2] += nz; out[b] += nx; out[b + 1] += ny; out[b + 2] += nz; out[c] += nx; out[c + 1] += ny; out[c + 2] += nz;
  }
  for (let i = 0; i < out.length; i += 3) { const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1; out[i] /= l; out[i + 1] /= l; out[i + 2] /= l; }
}
