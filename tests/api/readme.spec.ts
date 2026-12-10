import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

// The README's React snippets, pasted into a page with no CSS, must render like the demo:
// no browser button chrome showing through the glass.
test('README snippets render cleanly in a bare page', async ({ page }) => {
  const readme = readFileSync('README.md', 'utf8');
  const lab = readFileSync('apps/studio/lab/readme.tsx', 'utf8');
  const block = [...readme.matchAll(/```tsx\n([\s\S]*?)```/g)].map((m) => m[1]).find((b) => b.includes('<Glass '))!;
  const lines = block.split('\n').filter((l) => l.startsWith('<Glass'));
  expect(lines.length).toBeGreaterThanOrEqual(4);
  for (const l of lines) expect(lab, `README line missing from the bare page: ${l}`).toContain(l);

  const errors: string[] = [];
  await page.setViewportSize({ width: 1280, height: 600 });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/lab/readme.html');
  await page.waitForFunction(() => (window as unknown as { __ready?: boolean }).__ready === true);
  await page.waitForTimeout(800);

  const btn = page.locator('button[aria-label="Play"]');
  const cs = await btn.evaluate((e) => { const s = getComputedStyle(e); return { appearance: s.appearance, border: s.borderTopWidth, bg: s.backgroundColor, padding: s.paddingTop, font: s.fontFamily, glass: e.getAttribute('data-glass') }; });
  console.log('bare button style', JSON.stringify(cs));
  expect(cs.appearance).toBe('none');
  expect(cs.border).toBe('0px');
  expect(cs.bg).toBe('rgba(0, 0, 0, 0)');
  expect(cs.padding).toBe('0px');
  expect(cs.font).toContain('system-ui');

  // Pixel check: the bare page matches the same button with the demo's own reset applied.
  const box = (await btn.boundingBox())!;
  const clip = { x: box.x - 20, y: box.y - 20, width: box.width + 40, height: box.height + 40 };
  const bare = await page.screenshot({ clip });
  await page.goto('/lab/readme.html?reset=1');
  await page.waitForFunction(() => (window as unknown as { __ready?: boolean }).__ready === true);
  await page.waitForTimeout(800);
  const demo = await page.screenshot({ clip });
  const diff = await page.evaluate(async ([a, b]) => {
    const load = (u: string) => new Promise<HTMLImageElement>((r) => { const i = new Image(); i.onload = () => r(i); i.src = u; });
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    const c = document.createElement('canvas'); c.width = ia.width; c.height = ia.height;
    const g = c.getContext('2d')!;
    g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, c.width, c.height).data;
    g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, c.width, c.height).data;
    let s = 0; for (let i = 0; i < da.length; i += 4) s += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
    return s / (da.length / 4) / 3;
  }, [`data:image/png;base64,${bare.toString('base64')}`, `data:image/png;base64,${demo.toString('base64')}`]);
  console.log(`bare vs demo-reset button: mean diff ${diff.toFixed(2)}/255`);
  expect(diff).toBeLessThan(1.5);
  await page.screenshot({ path: 'test-results/readme-bare.png' });
  expect(errors).toEqual([]);
});
