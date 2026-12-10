import { test, expect } from '@playwright/test';

// Adaptive tone resolves at mount, before the element is ever scrolled into view: the tab bar
// sits over a dark photo far below the fold, and must already report a dark tone with white icons.
test('adaptive tone resolves before the element scrolls into view', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto('/demo/controls/');
  await page.waitForFunction(() => (window as any).__ready);
  const r = await page.evaluate(() => {
    const e = document.querySelector('.tabbar') as HTMLElement;
    const b = e.getBoundingClientRect();
    return { below: b.top > innerHeight, tone: e.dataset.glassTone, icon: getComputedStyle(e.querySelectorAll('button')[1]).color, scrollY };
  });
  console.log('tab bar before scroll-in', JSON.stringify(r));
  expect(r.scrollY).toBe(0);
  expect(r.below).toBe(true);
  expect(r.tone).toBe('dark');
  expect(r.icon).toBe('rgb(255, 255, 255)');
});
