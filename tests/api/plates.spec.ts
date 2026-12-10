import { test, expect, type Page } from '@playwright/test';

// Regression: liquid glass inside a clipped, rounded, scrolling parent must not paint a
// rectangular plate behind its shape. Hiding only the glass's backdrop layer must leave the
// box corners (outside the pill or circle outline) unchanged.

async function patch(page: Page, x: number, y: number, n: number) {
  const png = await page.screenshot({ clip: { x, y, width: n, height: n } });
  return page.evaluate(async (bytes) => {
    const bmp = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
    const g = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d')!;
    g.drawImage(bmp, 0, 0);
    return Array.from(g.getImageData(0, 0, bmp.width, bmp.height).data);
  }, Array.from(png));
}

test('no square plate behind liquid controls inside a clipped scroller', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/demo/controls/');
  await page.waitForFunction(() => (window as any).__ready);
  await page.locator('.phone').scrollIntoViewIfNeeded();
  // Dark foliage behind the bar is the worst case from the review
  await page.evaluate(() => ((document.querySelector('.feed') as HTMLElement).scrollTop = 520));
  await page.waitForTimeout(700);
  for (const sel of ['.tabbar', '.fab']) {
    const r = await page.locator(sel).boundingBox();
    if (!r) throw new Error(`${sel} missing`);
    // 6x6 CSS px patches in the four box corners, outside the rounded outline
    const n = 6;
    // last entry: a patch at the centre, which the glass must change (so an empty backdrop fails)
    const pts = [[0, 0], [r.width - n, 0], [0, r.height - n], [r.width - n, r.height - n], [r.width / 2 - n / 2 + 10, r.height / 2 - n / 2 + 14]];
    const sample = async () => Promise.all(pts.map(([px, py]) => patch(page, Math.round(r.x + px), Math.round(r.y + py), n)));
    const withGlass = await sample();
    const toggle = (v: string) =>
      page.evaluate(([s, vis]) => {
        ((document.querySelector(s) as HTMLElement).querySelector('[data-glass-backdrop]') as HTMLElement).style.visibility = vis;
      }, [sel, v]);
    await toggle('hidden');
    await page.waitForTimeout(150);
    const without = await sample();
    await toggle('');
    const meanDiff = (idx: number[]) => {
      let sum = 0, cnt = 0;
      for (const i of idx) withGlass[i].forEach((v, k) => { if (k % 4 !== 3) { sum += Math.abs(v - without[i][k]); cnt++; } });
      return sum / cnt;
    };
    const maxDiff = meanDiff([0, 1, 2, 3]);
    const centre = meanDiff([4]);
    console.log(`${sel}: mean centre change from the backdrop layer = ${centre.toFixed(2)}/255`);
    expect(centre, `${sel} glass does nothing inside its shape`).toBeGreaterThan(2);
    console.log(`${sel}: mean corner change from the backdrop layer = ${maxDiff.toFixed(2)}/255`);
    expect(maxDiff, `${sel} paints a plate outside its shape`).toBeLessThanOrEqual(1.5);
  }
});
