import { ApiError, b64, tryFetch } from './util.ts';
import type { Config } from './config.ts';

export interface MeshTask { status: 'PENDING' | 'IN_PROGRESS' | 'SUCCEEDED' | 'FAILED' | 'CANCELED'; progress: number; glb: string | null; error: string | null }
const HOSTS = ['assets.meshy.ai', 'assets.meshy.ai.cn'];
const GLB_LIMIT = 40 * 1024 * 1024;
const ID = /^[a-zA-Z0-9_-]{8,100}$/;

async function call(cfg: Config, path: string, method: 'GET' | 'POST', body?: unknown): Promise<unknown> {
  if (!cfg.meshyKey) throw new ApiError('MESH_NOT_CONFIGURED', 503);
  // Meshy Multi-Image to 3D accepts 1 to 4 images of one subject. Redirects are refused so the key is never forwarded.
  const res = await tryFetch(`${cfg.meshyUrl}/openapi/v1/multi-image-to-3d${path}`, { method, timeout: method === 'POST' ? 55_000 : 20_000, redirect: 'manual', headers: { Authorization: `Bearer ${cfg.meshyKey}`, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!res || (res.status >= 300 && res.status < 400)) throw new ApiError('MESH_FAILED', 502);
  if (!res.ok) { console.warn('peoplepad.mesh.http', method, res.status, (await res.text().catch(() => '')).slice(0, 160)); throw new ApiError(res.status === 401 || res.status === 403 ? 'MESH_NOT_CONFIGURED' : 'MESH_FAILED', res.status === 401 || res.status === 403 ? 503 : 502); }
  return res.json();
}

/** Starts a textured 3D build from one generated image of the person. Returns the provider task id. */
export async function meshCreate(cfg: Config, image: Uint8Array, contentType: string): Promise<string> {
  if (cfg.mock) return `mock-${Date.now()}`;
  const base = { image_urls: [`data:${contentType};base64,${b64(image)}`], ai_model: cfg.meshyModel, should_texture: true, enable_pbr: false, should_remesh: true, topology: 'triangle', target_polycount: 30_000, symmetry_mode: 'auto' };
  let result: { result?: string };
  // image_enhancement:false asks the engine not to restyle the likeness. Older models reject the field, so retry without it.
  try { result = await call(cfg, '', 'POST', { ...base, image_enhancement: false }) as { result?: string }; }
  catch { result = await call(cfg, '', 'POST', base) as { result?: string }; }
  if (!result.result || !ID.test(result.result)) throw new ApiError('MESH_FAILED', 502);
  return result.result;
}

export async function meshStatus(cfg: Config, id: string, startedAt: number): Promise<MeshTask> {
  if (cfg.mock) { const progress = Math.min(100, Math.round((Date.now() - startedAt) / 90)); return { status: progress >= 100 ? 'SUCCEEDED' : 'IN_PROGRESS', progress, glb: progress >= 100 ? 'mock' : null, error: null }; }
  if (!ID.test(id)) throw new ApiError('MESH_FAILED', 502);
  const t = await call(cfg, `/${id}`, 'GET') as { status?: string; progress?: number; model_urls?: { glb?: string }; task_error?: { message?: string } | null };
  const status = (['PENDING', 'IN_PROGRESS', 'SUCCEEDED', 'FAILED', 'CANCELED'] as const).find(s => s === t.status); if (!status) throw new ApiError('MESH_FAILED', 502);
  return { status, progress: Math.max(0, Math.min(100, Math.round(Number(t.progress) || 0))), glb: t.model_urls?.glb ?? null, error: t.task_error?.message?.slice(0, 160) ?? null };
}

/** Downloads the finished GLB from Meshy's own asset hosts only, and checks the binary glTF header. */
export async function meshDownload(raw: string): Promise<Uint8Array> {
  let url: URL; try { url = new URL(raw); } catch { throw new ApiError('MESH_FAILED', 502); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !HOSTS.includes(url.hostname)) throw new ApiError('MESH_FAILED', 502);
  const res = await tryFetch(url.toString(), { timeout: 60_000 }); if (!res?.ok) throw new ApiError('MESH_FAILED', 502);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const glTF = bytes.length > 20 && bytes[0] === 0x67 && bytes[1] === 0x6c && bytes[2] === 0x54 && bytes[3] === 0x46;
  if (!glTF || bytes.length > GLB_LIMIT) throw new ApiError('MESH_FAILED', 502);
  return bytes;
}
