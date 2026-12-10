// Measures studio exports and drag FPS. Usage: node tests/studio/measure.mjs <outdir>
import { chromium } from '@playwright/test';
import { execSync } from 'node:child_process';
const out = process.argv[2] ?? '.';
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, acceptDownloads: true });
const p = await ctx.newPage();
const errs = [];
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
p.on('pageerror', (e) => errs.push(e.message));
await p.goto((process.env.BASE ?? 'http://localhost:5172') + '/', { waitUntil: 'load' });
await p.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
await p.waitForTimeout(800);
const gpu = await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e.UNMASKED_RENDERER_WEBGL); });
const res = { gpu };

// PNG exports (3 runs each, first is warm-up)
for (const size of ['1080p', '4K']) {
  const runs = [];
  for (let i = 0; i < 3; i++) runs.push(await p.evaluate((s) => window.__studio.exportPNG(s, false), size));
  res['png_' + size] = runs.map((r) => ({ total_ms: Math.round(r.ms), gpu_render_ms: Math.round(r.renderMs), w: r.width, h: r.height, kb: Math.round(r.bytes / 1024) }));
}

res.seam_max_delta = await p.evaluate(() => window.__studio.seamCheck());

// Loop exports, downloaded and probed with ffprobe
for (const [height, format] of [[1080, 'mp4'], [2160, 'mp4'], [2160, 'webm']]) {
  const dl = p.waitForEvent('download', { timeout: 600000 });
  const r = await p.evaluate((o) => window.__studio.exportLoop(o, () => {}, true), { seconds: 4, fps: 60, height, format });
  const d = await dl;
  const file = `${out}/loop-${height}.${format}`;
  await d.saveAs(file);
  let probe = '';
  try { probe = execSync(`ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=codec_name,width,height,r_frame_rate,nb_read_frames -of csv=p=0 "${file}"`).toString().trim(); } catch (e) { probe = 'ffprobe failed'; }
  res[`loop_${height}_${format}`] = { ms: Math.round(r.ms), realtime_x: +((4000 / r.ms)).toFixed(2), w: r.width, h: r.height, fps: r.fps, frames: r.frames, codec: r.codec, method: r.method, mb: +(r.bytes / 1e6).toFixed(1), ffprobe: probe };
}

// Drag FPS with 5 shards
await p.evaluate(() => { window.__studio.addShard('liquid'); window.__studio.store.set({ selected: null }); });
await p.waitForTimeout(400);
const c = await p.locator('.stage-frame').boundingBox();
const sx = c.x + (1690 / 1920) * c.width, sy = c.y + (330 / 1080) * c.height; // the green disc
await p.evaluate(() => {
  window.__frames = [];
  const loop = (t) => { window.__frames.push(t); if (window.__frames.length < 100000) requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
});
await p.mouse.move(sx, sy); await p.mouse.down();
const t0 = Date.now();
let i = 0;
while (Date.now() - t0 < 3000) {
  const a = (i++ / 40) * Math.PI * 2;
  await p.mouse.move(sx - 300 + Math.cos(a) * 220, sy + 120 + Math.sin(a) * 120);
}
await p.mouse.up();
const fr = await p.evaluate(() => {
  const f = window.__frames; const d = []; for (let i = 1; i < f.length; i++) d.push(f[i] - f[i - 1]);
  d.sort((a, b) => a - b);
  const mean = d.reduce((a, b) => a + b, 0) / d.length;
  return { frames: f.length, mean_ms: +mean.toFixed(2), fps: +(1000 / mean).toFixed(1), p95_ms: +d[Math.floor(d.length * 0.95)].toFixed(2), stage_fps: +window.__studio.fps().toFixed(1), shards: window.__studio.store.state.shards.length };
});
res.drag = { ...fr, pointer_moves: i };
res.console_errors = errs;
console.log(JSON.stringify(res, null, 2));
await b.close();
