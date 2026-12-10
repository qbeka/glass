// Screenshots of the demo page (desktop and phone) and the film. Usage: node tests/demo/shots.mjs <outDir>
import { chromium } from '@playwright/test';
const out = process.argv[2] ?? '.';
const base = process.env.BASE ?? 'http://localhost:5172';
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const errs = [];
const watch = (p) => {
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  p.on('response', (r) => { if (r.status() >= 400) errs.push('HTTP ' + r.status() + ' ' + r.url()); });
};
const only = process.env.ONLY ?? 'page,mobile,film';

async function sections(p, tag) {
  const ids = await p.$$eval('section.sc', (els) => els.map((e) => e.id));
  for (const id of ids) {
    const s = p.locator(`#${id}`);
    await s.scrollIntoViewIfNeeded();
    await p.waitForTimeout(700);
    await s.screenshot({ path: `${out}/${tag}-${id}.png` });
  }
  return ids;
}

if (only.includes('page')) {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  watch(p);
  await p.goto(base + '/demo/', { waitUntil: 'load' });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `${out}/fold.png` });
  const ids = await sections(p, 'd');
  // Drag the liquid drop into the pill: they should melt together, and stretch while moving
  const liq = p.locator('#liquid');
  await liq.scrollIntoViewIfNeeded();
  await p.waitForTimeout(400);
  const r = await liq.boundingBox();
  const sx = r.x + r.width * 0.69;
  const sy = r.y + r.height * 0.5;
  await p.mouse.move(sx, sy);
  await p.mouse.down();
  for (let i = 1; i <= 6; i++) await p.mouse.move(sx - i * 40, sy + i * 4);
  await liq.screenshot({ path: `${out}/d-liquid-dragging.png` });
  await p.mouse.up();
  await p.waitForTimeout(700);
  await liq.screenshot({ path: `${out}/d-liquid-merged.png` });
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  console.log('desktop sections', ids.join(','), 'overflow', overflow);
  await p.close();
}
if (only.includes('mobile')) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  watch(p);
  await p.goto(base + '/demo/', { waitUntil: 'load' });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `${out}/m-fold.png` });
  await sections(p, 'm');
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  console.log('mobile overflow', overflow);
  await p.close();
}
if (only.includes('film')) {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  watch(p);
  await p.goto(base + '/demo/?film=1&paused', { waitUntil: 'load' });
  await p.waitForFunction(() => window.__filmReady === true, null, { timeout: 60000 });
  // every 0.5 s across the 15 s film
  const ts = (process.env.TS ?? Array.from({ length: 31 }, (_, i) => i * 0.5).join(',')).split(',').map(Number);
  for (const t of ts) {
    await p.evaluate((t) => window.__filmSeek(t), t);
    await p.screenshot({ path: `${out}/film-${t}.png` });
  }
  console.log('done flag', await p.evaluate(() => window.__filmDone));
  await p.close();
  // Phone: the 16:9 film fits the viewport (letterboxed), so the glass stays visible
  const m = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true });
  watch(m);
  await m.goto(base + '/demo/?film=1&paused', { waitUntil: 'load' });
  await m.waitForFunction(() => window.__filmReady === true, null, { timeout: 60000 });
  for (const t of [0.5, 5, 9, 14.5]) {
    await m.evaluate((t) => window.__filmSeek(t), t);
    await m.screenshot({ path: `${out}/film-m-${t}.png` });
  }
  const fitW = await m.evaluate(() => document.querySelector('.film').getBoundingClientRect().width);
  console.log('phone film width', Math.round(fitW));
  await m.close();
}
console.log(errs.length ? errs.join('\n') : 'no console errors');
await b.close();
