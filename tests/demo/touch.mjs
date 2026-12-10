import { chromium } from '@playwright/test';
// Touch: dragging a piece moves it without scrolling; swiping elsewhere scrolls the page.
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await p.goto((process.env.BASE ?? 'http://localhost:5172') + '/demo/');
await p.waitForTimeout(2000);
await p.locator('#liquid').scrollIntoViewIfNeeded();
await p.waitForTimeout(500);
const cdp = await ctx.newCDPSession(p);
const drag = async (x0, y0, x1, y1) => {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
  for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / 12, y: y0 + (y1 - y0) * i / 12 }] }); await p.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(400);
};
const r = await p.locator('#liquid').boundingBox();
const y0 = await p.evaluate(() => scrollY);
await drag(r.x + r.width * 0.46, r.y + r.height * 0.36, r.x + r.width * 0.46, r.y + r.height * 0.36 + 180);
const y1 = await p.evaluate(() => scrollY);
await p.locator('#liquid').screenshot({ path: (process.argv[2] ?? '.') + '/touch-drag.png' });
await drag(r.x + 20, r.y + r.height * 0.9, r.x + 20, r.y + r.height * 0.9 - 300);
const y2 = await p.evaluate(() => scrollY);
console.log('scroll before', y0, 'after piece drag', y1, 'after background swipe', y2, errs.join('|') || 'no errors');
await b.close();
