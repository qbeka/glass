import { test, expect } from '@playwright/test';

/**
 * Five glass panels (liquid, beach, frosted, fluted, rain) fixed over a long page while it
 * scrolls continuously. Frame times come from requestAnimationFrame over 4 seconds.
 */
for (const [renderer, withPointer] of [['svg', false], ['css', false], ['webgl', false], ['svg', true]] as const) {
  test(`5 shards over a scrolling page: ${renderer}${withPointer ? ' + moving light' : ''}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`/lab/dom.html?r=${renderer}${renderer === 'webgl' ? '&src=1' : ''}`);
    await page.waitForFunction(() => (window as any).__ready);
    await page.waitForTimeout(500);
    const res = await page.evaluate(
      (withPointer) =>
        new Promise<{ frames: number; seconds: number; fps: number; p95: number; worst: number; renderer: string }>((resolve) => {
          const times: number[] = [];
          const start = performance.now();
          let dir = 1;
          const step = (t: number) => {
            times.push(t);
            window.scrollBy(0, 6 * dir);
            if (withPointer) {
              const a = (t - start) / 400;
              window.dispatchEvent(new PointerEvent('pointermove', { clientX: 640 + Math.cos(a) * 500, clientY: 360 + Math.sin(a) * 300 }));
            }
            if (window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2) dir = -1;
            if (window.scrollY <= 0) dir = 1;
            if (t - start < 4000) requestAnimationFrame(step);
            else {
              const d = times.slice(1).map((v, i) => v - times[i]).sort((a, b) => a - b);
              const seconds = (times[times.length - 1] - times[0]) / 1000;
              resolve({
                frames: d.length,
                seconds,
                fps: d.length / seconds,
                p95: d[Math.floor(d.length * 0.95)],
                worst: d[d.length - 1],
                renderer: document.querySelector<HTMLElement>('[data-glass]')?.dataset.glass ?? '?',
              });
            }
          };
          requestAnimationFrame(step);
        }),
      withPointer,
    );
    console.log(`FPS ${renderer}${withPointer ? ' + moving light' : ''}: ${JSON.stringify(res)}`);
    expect(res.renderer).toBe(renderer);
    expect(res.fps).toBeGreaterThan(50);
  });
}

test('WebGL scene: 5 moving shards at 1920x1080 (studio and export path)', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/lab/?layout=beach&five=1&bg=type&w=1920&h=1080&anim=1');
  await page.waitForFunction(() => (window as any).__ready);
  await page.waitForTimeout(4500);
  const res = await page.evaluate(() => {
    const t = (window as any).__frames as number[];
    const recent = t.filter((v) => v > t[t.length - 1] - 4000);
    const d = recent.slice(1).map((v, i) => v - recent[i]).sort((a, b) => a - b);
    return { fps: d.length / ((recent[recent.length - 1] - recent[0]) / 1000), p95: d[Math.floor(d.length * 0.95)], worst: d[d.length - 1] };
  });
  console.log(`FPS webgl 1920x1080 5 shards: ${JSON.stringify(res)}`);
  expect(res.fps).toBeGreaterThan(50);
});
