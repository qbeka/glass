import { GlassRenderer, materials, type GlassParams } from '@qbeka/glass';
import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4Target } from 'mp4-muxer';
import { Muxer as WebmMuxer, ArrayBufferTarget as WebmTarget } from 'webm-muxer';
import { paintBackground } from '../shared/backgrounds';
import { SCENE_H, SCENE_W, buildLayers, poseAt, shapeOf, store, type Shard } from './state';

export const PNG_SIZES = { '1080p': 1920, '1440p': 2560, '4K': 3840 } as const;
export type PngSize = keyof typeof PNG_SIZES;
export const LOOP_HEIGHT: Record<PngSize, number> = { '1080p': 1080, '1440p': 1440, '4K': 2160 };

let exportRenderer: GlassRenderer | null = null;
function getRenderer(): GlassRenderer {
  if (!exportRenderer || exportRenderer.lost) exportRenderer = new GlassRenderer(document.createElement('canvas'));
  return exportRenderer;
}

async function paintSceneBackground(scale: number): Promise<HTMLCanvasElement> {
  const st = store.state;
  const c = document.createElement('canvas');
  await paintBackground(c, st.background, SCENE_W, SCENE_H, scale, {
    text: st.background === 'type' || st.background === 'poster' ? st.text : undefined,
    image: (st.background === 'custom' ? st.customImage ?? undefined : undefined) as (CanvasImageSource & { width: number; height: number }) | undefined,
  });
  return c;
}

function renderAt(r: GlassRenderer, bg: HTMLCanvasElement, scale: number, t: number, shards: Shard[], version: number) {
  r.render({
    width: SCENE_W,
    height: SCENE_H,
    scale,
    background: { source: bg, rect: [0, 0, SCENE_W, SCENE_H], version },
    layers: buildLayers(shards, (s) => poseAt(s, t)),
    time: t * store.state.loopSeconds,
    dither: 1,
  });
}

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

let bgVersionCounter = 1000;

export async function exportPNG(size: PngSize, save = true): Promise<{ ms: number; renderMs: number; width: number; height: number; bytes: number }> {
  const t0 = performance.now();
  const width = PNG_SIZES[size];
  const scale = width / SCENE_W;
  const bg = await paintSceneBackground(scale);
  const r = getRenderer();
  const tr = performance.now();
  renderAt(r, bg, scale, 0, store.state.shards, ++bgVersionCounter);
  r.gl.finish();
  const renderMs = performance.now() - tr;
  const canvas = r.canvas as HTMLCanvasElement;
  const blob: Blob = await new Promise((res) => canvas.toBlob((b) => res(b!), 'image/png'));
  const ms = performance.now() - t0;
  if (save) download(blob, `glass-${canvas.width}x${canvas.height}.png`);
  return { ms, renderMs, width: canvas.width, height: canvas.height, bytes: blob.size };
}

export interface LoopOptions {
  seconds: number;
  fps: number;
  height: number;
  format: 'mp4' | 'webm';
}

export interface LoopResult {
  ms: number;
  width: number;
  height: number;
  fps: number;
  frames: number;
  bytes: number;
  codec: string;
  method: 'webcodecs' | 'mediarecorder';
}

const H264 = ['avc1.640034', 'avc1.640033', 'avc1.640032', 'avc1.64002A', 'avc1.640028', 'avc1.4D0028'];
const VP9 = ['vp09.00.51.08', 'vp09.00.50.08', 'vp09.00.41.08', 'vp09.00.40.08'];

async function pickConfig(format: 'mp4' | 'webm', width: number, height: number, fps: number): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined') return null;
  const codecs = format === 'mp4' ? H264 : VP9;
  const bitrate = Math.round(width * height * fps * 0.16);
  for (const codec of codecs) {
    const cfg: VideoEncoderConfig = { codec, width, height, bitrate, framerate: fps, latencyMode: 'quality', bitrateMode: 'variable' };
    if (format === 'mp4') (cfg as VideoEncoderConfig & { avc?: { format: string } }).avc = { format: 'avc' };
    try {
      const s = await VideoEncoder.isConfigSupported(cfg);
      if (s.supported) return cfg;
    } catch {
      /* try the next one */
    }
  }
  return null;
}

/**
 * Render a seamless loop frame by frame on a steppable clock and encode it.
 * Shards drift on closed paths with integer cycles, so frame N equals frame 0.
 */
export async function exportLoop(o: LoopOptions, onProgress: (p: number) => void, save = true): Promise<LoopResult> {
  const t0 = performance.now();
  let height: number = o.height;
  let fps = o.fps;
  let width = Math.round((height * SCENE_W) / SCENE_H);
  let cfg = await pickConfig(o.format, width, height, fps);
  if (!cfg && height > 1080) {
    height = 1080;
    width = 1920;
    cfg = await pickConfig(o.format, width, height, fps);
  }
  if (!cfg && fps > 30) {
    fps = 30;
    cfg = await pickConfig(o.format, width, height, fps);
  }
  const scale = width / SCENE_W;
  const bg = await paintSceneBackground(scale);
  const r = getRenderer();
  const shards = store.state.shards;
  const frames = Math.round(o.seconds * fps);
  const version = ++bgVersionCounter;

  if (!cfg) return exportWithRecorder(o, width, height, fps, frames, bg, scale, shards, version, onProgress, t0, save);

  const target = o.format === 'mp4' ? new Mp4Target() : new WebmTarget();
  const muxer =
    o.format === 'mp4'
      ? new Mp4Muxer({ target: target as Mp4Target, video: { codec: 'avc', width, height, frameRate: fps }, fastStart: 'in-memory' })
      : new WebmMuxer({ target: target as WebmTarget, video: { codec: 'V_VP9', width, height, frameRate: fps } });
  let encErr: unknown = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => (muxer as Mp4Muxer<Mp4Target>).addVideoChunk(chunk, meta),
    error: (e) => (encErr = e),
  });
  encoder.configure(cfg);
  const dur = 1e6 / fps;
  for (let i = 0; i < frames; i++) {
    renderAt(r, bg, scale, i / frames, shards, version);
    const frame = new VideoFrame(r.canvas as HTMLCanvasElement, { timestamp: Math.round(i * dur), duration: Math.round(dur) });
    encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
    frame.close();
    if (encoder.encodeQueueSize > 6) {
      await new Promise<void>((res) => {
        const check = () => (encoder.encodeQueueSize <= 2 ? res() : setTimeout(check, 2));
        check();
      });
    }
    if (i % 4 === 0) {
      onProgress(i / frames);
      await new Promise((res) => setTimeout(res, 0));
    }
    if (encErr) throw encErr;
  }
  await encoder.flush();
  encoder.close();
  muxer.finalize();
  const buf = (target as Mp4Target).buffer;
  const blob = new Blob([buf], { type: o.format === 'mp4' ? 'video/mp4' : 'video/webm' });
  onProgress(1);
  if (save) download(blob, `glass-loop-${width}x${height}-${fps}.${o.format}`);
  return { ms: performance.now() - t0, width, height, fps, frames, bytes: blob.size, codec: cfg.codec, method: 'webcodecs' };
}

async function exportWithRecorder(
  o: LoopOptions,
  width: number,
  height: number,
  fps: number,
  frames: number,
  bg: HTMLCanvasElement,
  scale: number,
  shards: Shard[],
  version: number,
  onProgress: (p: number) => void,
  t0: number,
  save: boolean,
): Promise<LoopResult> {
  const r = getRenderer();
  renderAt(r, bg, scale, 0, shards, version);
  const canvas = r.canvas as HTMLCanvasElement;
  const stream = canvas.captureStream(fps);
  const mime = o.format === 'mp4' && MediaRecorder.isTypeSupported('video/mp4') ? 'video/mp4' : 'video/webm';
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: Math.round(width * height * fps * 0.16) });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => chunks.push(e.data);
  const done = new Promise<void>((res) => (rec.onstop = () => res()));
  rec.start();
  const start = performance.now();
  for (let i = 0; i < frames; i++) {
    const due = start + (i * 1000) / fps;
    await new Promise((res) => setTimeout(res, Math.max(0, due - performance.now())));
    renderAt(r, bg, scale, i / frames, shards, version);
    onProgress(i / frames);
  }
  rec.stop();
  await done;
  const blob = new Blob(chunks, { type: mime });
  if (save) download(blob, `glass-loop-${width}x${height}.${mime.includes('mp4') ? 'mp4' : 'webm'}`);
  return { ms: performance.now() - t0, width, height, fps, frames, bytes: blob.size, codec: mime, method: 'mediarecorder' };
}

// ---- code export ----

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const fmt = (v: unknown): string => (typeof v === 'number' ? String(r3(v)) : JSON.stringify(v).replace(/"/g, "'"));

/** The exact shape the stage draws, as code. Shards are regenerated from their seed and kind. */
function shapeCode(s: Shard): { expr: string; needsShard: boolean } {
  if (s.kind === 'disc') return { expr: "'circle'", needsShard: false };
  if (s.kind === 'pill') return { expr: "'pill'", needsShard: false };
  const sp = shapeOf(s);
  if (s.kind === 'rect') return { expr: `{ kind: 'rect', radius: ${r3(sp.radius ?? 0)}, smooth: ${sp.smooth ?? 2} }`, needsShard: false };
  return { expr: `generateShard({ width: ${r3(s.w)}, height: ${r3(s.h)}, seed: ${s.seed}, kind: '${s.kind}' })`, needsShard: true };
}

/** Materials whose look depends on the pattern seed (specks, drops, cracks, dimples). */
const SEEDED = new Set(['beach', 'rain', 'ice', 'hammered']);

/**
 * Every option the stage uses for this shard that is not already the material default, so the
 * snippet renders exactly what the stage shows and nothing more.
 */
export function snippetOptions(s: Shard): [string, unknown][] {
  const d = materials[s.material].defaults as Record<string, unknown>;
  const p = s.params as Record<string, unknown>;
  const out: [string, unknown][] = [];
  for (const [k, v] of Object.entries(p)) {
    if (v === undefined || k === 'seed') continue;
    if (JSON.stringify(v) !== JSON.stringify(d[k])) out.push([k, v]);
  }
  const seed = p.seed ?? s.seed;
  if (SEEDED.has(s.material) && seed !== d.seed) out.push(['seed', seed]);
  out.push(['draggable', true]);
  return out;
}

const deg = (rad: number) => r3((rad * 180) / Math.PI);

export function reactSnippet(s: Shard): string {
  const sh = shapeCode(s);
  const attrs = [`material="${s.material}"`, sh.needsShard ? 'shape={shape}' : sh.expr.startsWith("'") ? `shape=${sh.expr.replace(/'/g, '"')}` : `shape={${sh.expr}}`];
  for (const [k, v] of snippetOptions(s)) {
    if (v === true) attrs.push(k);
    else attrs.push(typeof v === 'string' ? `${k}="${v}"` : `${k}={${fmt(v)}}`);
  }
  const style = [`width: ${r3(s.w)}`, `height: ${r3(s.h)}`];
  if (r3(s.rotation) !== 0) style.push(`rotate: '${deg(s.rotation)}deg'`);
  attrs.push(`style={{ ${style.join(', ')} }}`);
  const imports = [`import { Glass } from '@qbeka/glass/react';`];
  if (sh.needsShard) imports.push(`import { generateShard } from '@qbeka/glass';`, '', `const shape = ${sh.expr};`);
  return `${imports.join('\n')}\n\nexport function Shard() {\n  return (\n    <Glass\n      ${attrs.join('\n      ')}\n    />\n  );\n}\n`;
}

export function htmlSnippet(s: Shard): string {
  const sh = shapeCode(s);
  const opts: string[] = [`material: '${s.material}'`, `shape: ${sh.expr}`];
  for (const [k, v] of snippetOptions(s)) opts.push(`${k}: ${fmt(v)}`);
  const style = [`width:${r3(s.w)}px`, `height:${r3(s.h)}px`];
  if (r3(s.rotation) !== 0) style.push(`rotate:${deg(s.rotation)}deg`);
  const imp = sh.needsShard ? 'createGlass, generateShard' : 'createGlass';
  return `<div id="glass" style="${style.join(';')}"></div>\n<script type="module">\n  import { ${imp} } from '@qbeka/glass';\n  createGlass(document.getElementById('glass'), {\n    ${opts.join(',\n    ')},\n  });\n</script>\n`;
}
