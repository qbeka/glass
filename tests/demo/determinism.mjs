// Seeks the film to the same times twice (in a different order) and checks the frames match.
// Usage: node tests/demo/determinism.mjs
import { chromium } from '@playwright/test';
const base = process.env.BASE ?? 'http://localhost:5172';
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.goto(base + '/demo/?film=1&paused');
await p.waitForFunction(() => window.__filmReady === true, null, { timeout: 60000 });
const ts = [0.4, 1.5, 2.3, 4.6, 7.2, 9.4, 11.3, 14.2];
const shot = async (t) => { await p.evaluate((t) => window.__filmSeek(t), t); await p.waitForTimeout(250); return p.screenshot(); };
const first = {};
for (const t of ts) first[t] = await shot(t);
let ok = true;
for (const t of [...ts].reverse()) {
  const again = await shot(t);
  const same = Buffer.compare(first[t], again) === 0;
  if (!same) ok = false;
  console.log(`t=${t}s identical=${same}`);
}
console.log(ok ? 'PASS: all re-seeked frames are byte-identical' : 'FAIL');
await b.close();
process.exit(ok ? 0 : 1);
