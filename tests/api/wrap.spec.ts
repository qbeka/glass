import { test, expect } from '@playwright/test';

// asGlass keeps the wrapped component's own props (variant, size, onClick) and takes glass
// options only from `glass`; useGlass turns a plain div into glass.
test('asGlass and useGlass glass components the library does not own', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/lab/wrap.html');
  await page.waitForFunction(() => (window as any).__ready);
  const btn = page.locator('#wrapped');
  await expect(btn).toHaveAttribute('data-glass', /svg|css|webgl/);
  await expect(btn).toHaveAttribute('data-variant', 'outline');
  await expect(btn).toHaveAttribute('data-size', 'lg');
  expect(await btn.getAttribute('glass')).toBeNull();
  expect((await btn.boundingBox())!.height).toBe(56);
  await btn.click();
  await expect(btn).toHaveText('Clicked 1');
  // still glass after a re-render
  await expect(btn).toHaveAttribute('data-glass', /svg|css|webgl/);
  await expect(page.locator('#hooked')).toHaveAttribute('data-glass', /svg|css|webgl/);
  await expect(page.locator('#hooked [data-glass-backdrop]')).toHaveCount(1);
  expect(errors).toEqual([]);
});
