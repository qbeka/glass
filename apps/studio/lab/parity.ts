import { GlassRenderer, materials, type ShapeSpec } from '@qbeka/glass';
import { generateDisplacementMap } from '@qbeka/glass/core';

/** Bake the GPU displacement map and compare it with the CPU reference implementation. */
function compare(shape: ShapeSpec, w: number, h: number) {
  const r = new GlassRenderer();
  const look = materials.liquid.look;
  const depth = 22;
  const dispScale = 64;
  r.bake(
    { material: 'liquid', params: { depth, zoom: 0, refraction: 1 }, shapes: [{ x: w / 2, y: h / 2, width: w, height: h, shape }] },
    { width: w, height: h, scale: 1, mode: 'displacement', dispScale },
  );
  const gpu = r.readPixels();
  const cpu = generateDisplacementMap({ width: w, height: h, shape, bezel: depth, thickness: look.thickness, ior: look.ior, profile: look.profile, law: 'compress' });
  let sum = 0, n = 0, max = 0, maxMag = 0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const p = j * w + i;
    const gx = (gpu[p * 4] / 255 - 0.5) * dispScale;
    const gy = (gpu[p * 4 + 1] / 255 - 0.5) * dispScale;
    const cx = cpu.vectors[p * 2];
    const cy = cpu.vectors[p * 2 + 1];
    // skip the outermost 1.5 px where the slope is singular and AA differs
    const x = i + 0.5 - w / 2, y = j + 0.5 - h / 2;
    const inside = Math.abs(cx) + Math.abs(cy) > 0 || Math.abs(gx) + Math.abs(gy) > 0.3;
    if (!inside) continue;
    const edge = Math.min(w / 2 - Math.abs(x), h / 2 - Math.abs(y));
    if (edge < 1.5) continue;
    const e = Math.hypot(gx - cx, gy - cy);
    sum += e; n++; max = Math.max(max, e); maxMag = Math.max(maxMag, Math.hypot(cx, cy));
  }
  r.dispose();
  return { meanErrorPx: sum / n, maxErrorPx: max, maxDisplacementPx: maxMag, samples: n };
}

(window as any).__parity = {
  rect: compare({ kind: 'rect', radius: 40, smooth: 2 }, 320, 200),
  pill: compare({ kind: 'pill' }, 300, 100),
  circle: compare({ kind: 'circle' }, 200, 200),
};
(window as any).__ready = true;
