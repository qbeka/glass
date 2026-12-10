import { test, expect } from '@playwright/test';

test('GPU displacement map matches the CPU reference', async ({ page }) => {
  await page.goto('/lab/parity.html');
  await page.waitForFunction(() => (window as any).__ready);
  const res = await page.evaluate(() => (window as any).__parity);
  console.log(JSON.stringify(res, null, 1));
  for (const k of Object.keys(res)) {
    expect(res[k].maxDisplacementPx).toBeGreaterThan(5);
    expect(res[k].meanErrorPx).toBeLessThan(0.6);
  }
});
