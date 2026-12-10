import { test, expect, type Page } from '@playwright/test';

const materials = ['liquid', 'beach', 'frosted', 'fluted', 'ribbed', 'prism', 'dichroic', 'rain', 'ice', 'hammered', 'smoked'];

async function pixels(page: Page) {
  return page.evaluate(() => {
    const c = document.getElementById('c') as HTMLCanvasElement;
    const g = document.createElement('canvas');
    g.width = c.width;
    g.height = c.height;
    const x = g.getContext('2d')!;
    x.drawImage(c, 0, 0);
    return Array.from(x.getImageData(0, 0, g.width, g.height).data);
  });
}

for (const m of materials) {
  test(`material ${m} refracts and matches its snapshot`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => msg.type() === 'error' && !/favicon/.test(msg.text()) && errors.push(msg.text()));
    const base = `/lab/?bg=tulips&type=1&w=960&h=540&gw=520&gh=300&m=${m}${m === 'beach' ? '&shape=shard' : ''}`;
    await page.goto(base + '&none=1');
    await page.waitForFunction(() => (window as any).__ready);
    const plain = await pixels(page);
    await page.goto(base);
    await page.waitForFunction(() => (window as any).__ready);
    const glass = await pixels(page);
    // The glass must visibly change what is behind it, inside its footprint.
    let diff = 0;
    let n = 0;
    for (let y = 150; y < 390; y += 2) {
      for (let x = 260; x < 700; x += 2) {
        const i = (y * 960 + x) * 4;
        diff += Math.abs(glass[i] - plain[i]) + Math.abs(glass[i + 1] - plain[i + 1]) + Math.abs(glass[i + 2] - plain[i + 2]);
        n++;
      }
    }
    const meanDiff = diff / n / 3;
    console.log(`${m}: mean channel change under the glass ${meanDiff.toFixed(1)} / 255`);
    expect(meanDiff).toBeGreaterThan(8);
    // Outside the footprint (top-left corner) the page is untouched.
    let outside = 0;
    for (let y = 0; y < 60; y += 3) for (let x = 0; x < 120; x += 3) {
      const i = (y * 960 + x) * 4;
      outside += Math.abs(glass[i] - plain[i]);
    }
    expect(outside / 800).toBeLessThan(1.5);
    await expect(page).toHaveScreenshot(`${m}.png`);
    expect(errors, errors.join("\n")).toEqual([]);
  });
}
