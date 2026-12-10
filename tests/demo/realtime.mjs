// Plays ?film=1 in real time and checks __filmDone flips at the end. Reports frame pacing.
import { chromium } from '@playwright/test';
const base = process.env.BASE ?? 'http://localhost:5172';
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.goto(base + '/demo/?film=1');
await p.waitForFunction(() => window.__filmReady === true, null, { timeout: 60000 });
const fps = await p.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 15500 && !window.__filmDone) requestAnimationFrame(f); else res({ frames: n, secs: (performance.now() - t0) / 1000 }); }; requestAnimationFrame(f); }));
await p.waitForFunction(() => window.__filmDone === true, null, { timeout: 30000 });
console.log('filmDone true; avg fps', (fps.frames / fps.secs).toFixed(1), 'over', fps.secs.toFixed(1), 's');
await b.close();
