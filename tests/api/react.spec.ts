import { test, expect } from '@playwright/test';

// <Glass> passes DOM props (id, title, tabIndex, aria-*, handlers) through to its element,
// keeps glass options off the DOM, and drives the live controls page with zero console errors.
test('React <Glass> forwards DOM props and handlers', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/demo/controls/');
  await page.waitForFunction(() => (window as any).__ready);
  const toggle = page.getByRole('button', { name: 'Toggle' });
  await expect(toggle).toHaveCount(1);
  const before = await toggle.getAttribute('aria-pressed');
  await toggle.dispatchEvent('pointerdown');
  await toggle.dispatchEvent('pointerup');
  await expect(toggle).not.toHaveAttribute('aria-pressed', before ?? '');
  const back = page.getByRole('button', { name: 'Back 15 seconds' });
  await expect(back).toHaveCount(1);
  // glass options never leak onto the DOM as attributes
  for (const el of [toggle, back]) {
    for (const a of ['material', 'tone', 'shadow', 'shape', 'tintamount']) expect(await el.getAttribute(a)).toBeNull();
  }
  expect(errors).toEqual([]);
});
