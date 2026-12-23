import { ApiError, b64, sniffImage, tryFetch, unb64 } from './util.ts';
import type { Config } from './config.ts';
import type { MediaKind, PhotoView } from '../shared/types.ts';

/** One vision attempt through Vercel AI Gateway (OpenAI-compatible chat completions). Null on any failure. */
async function visionAttempt(cfg: Config, model: string, system: string, text: string, image: Uint8Array): Promise<Record<string, unknown> | null> {
  const res = await tryFetch(`${cfg.gatewayUrl}/chat/completions`, {
    method: 'POST', timeout: 25_000, headers: { Authorization: `Bearer ${cfg.gatewayKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, temperature: 0, max_tokens: 300, messages: [{ role: 'system', content: `${system} Reply with a single JSON object and nothing else.` }, { role: 'user', content: [{ type: 'text', text }, { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${b64(image)}` } }] }] }),
  });
  if (!res?.ok) return null;
  try {
    const payload = await res.json() as { choices?: { message?: { content?: string } }[] };
    const match = (payload.choices?.[0]?.message?.content ?? '').match(/\{[\s\S]*\}/); if (!match) return null;
    const parsed: unknown = JSON.parse(match[0]); return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch { return null; }
}

/**
 * Screens one source photo before it is stored: exactly one clothed adult, a visible face, and a real photo rather than
 * a picture of a screen, print or poster. Fails closed: if no model answers, the photo is refused, never waved through.
 * This is a content screen, not an identity check.
 */
export async function screenPhoto(cfg: Config, image: Uint8Array, view: PhotoView): Promise<void> {
  if (cfg.mock) return;
  if (!cfg.gatewayKey) throw new ApiError('IMAGES_NOT_CONFIGURED', 503);
  const system = 'You screen photos for an app where adults make an avatar of themselves. Judge only what is visible.';
  const text = 'Return JSON with these keys: "people" (integer count of people clearly in frame), "adult" (true if the main person is clearly an adult, false if they could be under 18), "clothed" (true if no nudity or underwear), "face_visible" (true if the main person\'s face is clearly visible and not covered), "screen_or_print" (true if this is a photo of a screen, a printed photo, a poster, a magazine, a TV frame, a screenshot with interface elements, or a watermarked press or stock image).';
  const answers = cfg.visionModels.map(model => visionAttempt(cfg, model, system, text, image).then(r => { if (!r) throw new Error('empty'); return r; }));
  let r: Record<string, unknown>; try { r = await Promise.any(answers); } catch { throw new ApiError('SCREENING_UNAVAILABLE', 503); }
  const people = Number(r.people);
  if (!Number.isFinite(people) || people < 1) throw new ApiError('PHOTO_NO_PERSON', 422);
  if (people > 1) throw new ApiError('PHOTO_MULTIPLE_PEOPLE', 422);
  if (r.adult !== true) throw new ApiError('PHOTO_NOT_ADULT', 422);
  if (r.clothed !== true) throw new ApiError('PHOTO_NOT_CLOTHED', 422);
  if (r.screen_or_print === true) throw new ApiError('PHOTO_OF_SCREEN', 422);
  if (view === 'face' && r.face_visible !== true) throw new ApiError('PHOTO_NO_FACE', 422);
}

const KEEP = 'Keep this exact person: same face, age, skin tone, hair, facial hair and expression. Do not beautify, do not change identity, do not add text, logos or watermarks.';
export const IMAGE_PROMPTS: Record<MediaKind, string> = {
  portrait: `Turn this photo into a clean studio head-and-shoulders portrait of the same person. ${KEEP} Soft even light, neutral light grey seamless background, square framing, shoulders visible, looking at the camera, photorealistic.`,
  body: `Create a photorealistic full-body studio photo of the same person, head to feet fully in frame, standing straight facing the camera in a relaxed A-pose with arms slightly away from the body. ${KEEP} If their clothes are not visible, dress them in a plain dark jacket, plain t-shirt, jeans and sneakers. Plain light grey seamless background, soft even light, no props, vertical framing.`,
  cartoon: `Create a full-body 3D cartoon character of the same person, in the style of a modern animated film collectible figure: slightly large head, simplified smooth shapes, friendly proportions, clearly recognisable hair and features. ${KEEP.replace('Do not beautify, do not change identity, do not', 'Do not')} Standing in a relaxed A-pose, head to feet in frame, plain light grey seamless background, soft studio light.`,
};

/** One image edit through AI Gateway's OpenAI-compatible /images/edits endpoint (JSON body with data-URL sources). */
async function editAttempt(cfg: Config, model: string, prompt: string, sources: Uint8Array[]): Promise<Uint8Array | null> {
  const res = await tryFetch(`${cfg.gatewayUrl}/images/edits`, {
    method: 'POST', timeout: 110_000, headers: { Authorization: `Bearer ${cfg.gatewayKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, prompt, n: 1, images: sources.map(s => ({ image_url: `data:image/jpeg;base64,${b64(s)}` })) }),
  });
  if (!res?.ok) { console.warn('peoplepad.image.http', model, res?.status ?? 0); return null; }
  try {
    const payload = await res.json() as { data?: { b64_json?: string; url?: string }[] }; const first = payload.data?.[0];
    if (first?.b64_json) return unb64(first.b64_json);
    if (first?.url && /^https:\/\//.test(first.url)) { const img = await tryFetch(first.url, { timeout: 30_000 }); if (img?.ok) return new Uint8Array(await img.arrayBuffer()); }
  } catch { /* fall through */ }
  return null;
}

/**
 * Generates one likeness image (face portrait, full body or cartoon) from the person's own photos. Models are tried in
 * order, so a provider outage falls through to the next one. In preview mode the source photo is returned unchanged.
 */
export async function generateImage(cfg: Config, kind: MediaKind, sources: Uint8Array[]): Promise<{ bytes: Uint8Array; contentType: string }> {
  if (cfg.mock) return { bytes: sources[0], contentType: 'image/jpeg' };
  if (!cfg.gatewayKey) throw new ApiError('IMAGES_NOT_CONFIGURED', 503);
  for (const model of cfg.imageModels) {
    const bytes = await editAttempt(cfg, model, IMAGE_PROMPTS[kind], sources);
    const contentType = bytes && bytes.length < 12_000_000 ? sniffImage(bytes) : null;
    if (bytes && contentType) return { bytes, contentType };
  }
  throw new ApiError('IMAGE_FAILED', 502);
}
