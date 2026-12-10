import { describe, it, expect } from 'vitest';
import { sdRoundedBox, sdCircle, sdPolygon, smin, sdShape, lengthN } from '../src/core/sdf';
import { profiles, refractLateral, bezelDisplacement, bezelLUT, profileSlope } from '../src/core/optics';
import { generateDisplacementMap, decodeDisplacement, shapeOutline } from '../src/core/dispmap';
import { signedDistance, edt2d } from '../src/core/path-sdf';
import { generateShard } from '../src/core/shard';
import { hexToLinear, linearToOklab, oklabToLinear, mixOklab, srgbToLinear, linearToSrgb } from '../src/core/color';
import { resolveParams, materials, materialNames } from '../src/materials';

describe('SDFs', () => {
  it('circle is exact', () => {
    expect(sdCircle(0, 0, 10)).toBe(-10);
    expect(sdCircle(13, 0, 10)).toBeCloseTo(3);
    expect(sdCircle(3, 4, 5)).toBeCloseTo(0);
  });

  it('rounded box: sign, edges and corners', () => {
    expect(sdRoundedBox(0, 0, 50, 30, 10)).toBeCloseTo(-30);
    expect(sdRoundedBox(50, 0, 50, 30, 10)).toBeCloseTo(0);
    expect(sdRoundedBox(60, 0, 50, 30, 10)).toBeCloseTo(10);
    // corner centre is at (40, 20); a point diagonally out by 10 lies on the arc
    const k = 10 / Math.SQRT2;
    expect(sdRoundedBox(40 + k, 20 + k, 50, 30, 10)).toBeCloseTo(0, 5);
  });

  it('squircle corners bulge further out than circular corners', () => {
    const k = 10 / Math.SQRT2;
    const circ = sdRoundedBox(40 + k, 20 + k, 50, 30, 10, 2);
    const sq = sdRoundedBox(40 + k, 20 + k, 50, 30, 10, 4);
    expect(sq).toBeLessThan(circ);
    expect(lengthN(3, 4, 2)).toBeCloseTo(5);
    expect(lengthN(1, 1, 4)).toBeCloseTo(Math.pow(2, 0.25));
  });

  it('polygon SDF is exact for a square', () => {
    const sq: [number, number][] = [[-10, -10], [10, -10], [10, 10], [-10, 10]];
    expect(sdPolygon(0, 0, sq)).toBeCloseTo(-10);
    expect(sdPolygon(15, 0, sq)).toBeCloseTo(5);
    expect(sdPolygon(13, 14, sq)).toBeCloseTo(5);
    expect(sdPolygon(10, 0, sq)).toBeCloseTo(0);
  });

  it('smooth min melts shapes together and never exceeds min', () => {
    expect(smin(3, 5, 0)).toBe(3);
    expect(smin(4, 4, 8)).toBeCloseTo(4 - 2);
    for (let i = 0; i < 50; i++) {
      const a = Math.random() * 20 - 10;
      const b = Math.random() * 20 - 10;
      expect(smin(a, b, 6)).toBeLessThanOrEqual(Math.min(a, b) + 1e-9);
    }
  });

  it('gradient magnitude of the box SDF is ~1 away from the medial axis', () => {
    const f = (x: number, y: number) => sdShape(x, y, 80, 40, { kind: 'rect', radius: 16, smooth: 2 });
    for (const [x, y] of [[70, 0], [0, 35], [75, 30], [100, 60]]) {
      const e = 0.01;
      const g = Math.hypot((f(x + e, y) - f(x - e, y)) / (2 * e), (f(x, y + e) - f(x, y - e)) / (2 * e));
      expect(g).toBeCloseTo(1, 2);
    }
  });
});

describe('path viewBox', () => {
  it('accepts [w, h] and SVG-style [x, y, w, h]', async () => {
    const { viewBoxOf } = await import('../src/core/sdf');
    expect(viewBoxOf({ kind: 'path', path: 'M0 0' }, 40, 30)).toEqual([0, 0, 40, 30]);
    expect(viewBoxOf({ kind: 'path', path: 'M0 0', viewBox: [100, 92] }, 40, 30)).toEqual([0, 0, 100, 92]);
    expect(viewBoxOf({ kind: 'path', path: 'M0 0', viewBox: [5, 6, 100, 92] }, 40, 30)).toEqual([5, 6, 100, 92]);
  });
});

describe('optics', () => {
  it('profiles run from 0 at the edge to 1 at the top and are monotonic', () => {
    for (const name of ['squircle', 'circle', 'chamfer'] as const) {
      const f = profiles[name];
      expect(f(0)).toBeCloseTo(0);
      expect(f(1)).toBeCloseTo(1);
      let prev = -1;
      for (let x = 0; x <= 1.0001; x += 0.01) {
        expect(f(x)).toBeGreaterThanOrEqual(prev - 1e-12);
        prev = f(x);
      }
    }
  });

  it('squircle reaches the flat top more gently than the circle', () => {
    expect(profileSlope(profiles.squircle, 0.8)).toBeLessThan(profileSlope(profiles.circle, 0.8));
  });

  it("Snell's law: lateral offset matches the closed form", () => {
    // surface tilted by theta: incidence angle theta, refraction asin(sin(theta)/n), deviation theta - t
    for (const theta of [0.1, 0.4, 0.8, 1.2]) {
      const slope = Math.tan(theta);
      const t = Math.asin(Math.sin(theta) / 1.5);
      expect(refractLateral(slope, 1.5)).toBeCloseTo(Math.tan(theta - t), 6);
    }
    expect(refractLateral(0, 1.5)).toBeCloseTo(0);
    // ior 1 = air, no bending
    expect(refractLateral(2, 1)).toBeCloseTo(0);
  });

  it('bezel displacement is zero on the flat top and outside, positive (inward) on the bezel', () => {
    const o = { bezel: 20, thickness: 40, ior: 1.5, profile: 'squircle' as const };
    expect(bezelDisplacement(-1, o)).toBe(0);
    expect(bezelDisplacement(25, o)).toBe(0);
    for (let d = 0.5; d < 20; d += 0.5) expect(bezelDisplacement(d, o)).toBeGreaterThan(0);
  });

  it('higher index of refraction bends more', () => {
    const a = bezelDisplacement(4, { bezel: 20, thickness: 40, ior: 1.33, profile: 'circle' });
    const b = bezelDisplacement(4, { bezel: 20, thickness: 40, ior: 1.7, profile: 'circle' });
    expect(b).toBeGreaterThan(a);
  });

  it('LUT samples the bezel evenly', () => {
    const o = { bezel: 16, thickness: 30, ior: 1.5, profile: 'circle' as const };
    const lut = bezelLUT(o, 32);
    expect(lut.length).toBe(32);
    expect(lut[5]).toBeCloseTo(bezelDisplacement((5.5 / 32) * 16, o));
  });
});

describe('displacement map', () => {
  const opts = { width: 120, height: 80, shape: { kind: 'rect' as const, radius: 20, smooth: 2 }, bezel: 14, thickness: 30, ior: 1.5, profile: 'squircle' as const };
  const map = generateDisplacementMap(opts);

  it('is RGBA with 128 neutral outside and in the flat centre', () => {
    expect(map.width).toBe(120);
    expect(map.height).toBe(80);
    expect(map.data.length).toBe(120 * 80 * 4);
    const centre = (40 * 120 + 60) * 4;
    expect(map.data[centre]).toBe(128);
    expect(map.data[centre + 1]).toBe(128);
    expect(map.data[centre + 3]).toBe(255);
    // corner pixel is outside the rounded corner
    expect(map.data[0]).toBe(128);
  });

  it('points inward on every edge', () => {
    const [lx] = decodeDisplacement(map, 2, 40); // left edge pushes right (+x)
    const [rx] = decodeDisplacement(map, 117, 40); // right edge pushes left
    const [, ty] = decodeDisplacement(map, 60, 2); // top pushes down (+y)
    const [, by] = decodeDisplacement(map, 60, 77);
    expect(lx).toBeGreaterThan(0.5);
    expect(rx).toBeLessThan(-0.5);
    expect(ty).toBeGreaterThan(0.5);
    expect(by).toBeLessThan(-0.5);
  });

  it('is mirror symmetric for a symmetric shape', () => {
    for (let j = 0; j < 80; j += 7) {
      for (let i = 0; i < 60; i += 5) {
        const [ax, ay] = decodeDisplacement(map, i, j);
        const [bx, by] = decodeDisplacement(map, 119 - i, j);
        expect(ax).toBeCloseTo(-bx, 0);
        expect(ay).toBeCloseTo(by, 0);
      }
    }
  });

  it('round-trips through 8-bit encoding within half a level', () => {
    const lsb = map.scale / 255;
    for (let p = 0; p < map.width * map.height; p += 37) {
      const i = p % map.width;
      const j = Math.floor(p / map.width);
      const [dx, dy] = decodeDisplacement(map, i, j);
      expect(Math.abs(dx - map.vectors[p * 2])).toBeLessThanOrEqual(lsb * 0.51 + 1e-9);
      expect(Math.abs(dy - map.vectors[p * 2 + 1])).toBeLessThanOrEqual(lsb * 0.51 + 1e-9);
    }
  });

  it('scale covers the largest displacement', () => {
    expect(map.max).toBeGreaterThan(1);
    expect(map.scale).toBeGreaterThanOrEqual(map.max * 2);
  });

  it('zoom samples nearer the centre', () => {
    const z = generateDisplacementMap({ ...opts, zoom: 0.2 });
    const p = (40 * 120 + 90) * 2; // right of centre, on the flat top
    expect(z.vectors[p]).toBeLessThan(0);
  });

  it('outline path closes and stays on the shape boundary', () => {
    const d = shapeOutline(120, 80, opts.shape, 48);
    expect(d.startsWith('M')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    const nums = d.replace(/[MZ]/g, '').split('L').map((s) => s.split(' ').map(Number));
    expect(nums.length).toBe(48);
    for (const [x, y] of nums) expect(Math.abs(sdShape(x - 60, y - 40, 60, 40, opts.shape))).toBeLessThan(0.01);
  });
});

describe('distance transform', () => {
  it('edt2d gives exact squared distances to a single point', () => {
    const w = 21, h = 15;
    const on = new Uint8Array(w * h);
    on[7 * w + 10] = 1;
    const d = edt2d(on, w, h);
    expect(d[7 * w + 10]).toBe(0);
    expect(d[7 * w + 13]).toBe(9);
    expect(d[3 * w + 7]).toBe(9 + 16);
  });

  it('signed distance of a disc mask matches the analytic SDF within a pixel', () => {
    const w = 64, h = 64, r = 20;
    const mask = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) mask[y * w + x] = Math.hypot(x + 0.5 - 32, y + 0.5 - 32) < r ? 1 : 0;
    const sd = signedDistance(mask, w, h);
    for (const [x, y] of [[32, 32], [5, 32], [32, 60], [50, 50], [40, 20]]) {
      const exact = Math.hypot(x + 0.5 - 32, y + 0.5 - 32) - r;
      expect(Math.abs(sd[y * w + x] - exact)).toBeLessThan(1);
    }
  });
});

describe('shards', () => {
  it('fit their box and are deterministic per seed', () => {
    for (let seed = 1; seed < 30; seed++) {
      const a = generateShard({ width: 300, height: 200, seed });
      const b = generateShard({ width: 300, height: 200, seed });
      expect(a).toEqual(b);
      const r = a.rounding ?? 0;
      for (const [x, y] of a.points!) {
        expect(Math.abs(x) + r).toBeLessThanOrEqual(150 + 1e-6);
        expect(Math.abs(y) + r).toBeLessThanOrEqual(100 + 1e-6);
      }
      expect(sdShape(0, 0, 150, 100, a)).toBeLessThan(0);
    }
  });
});

describe('colour', () => {
  it('sRGB transfer round-trips', () => {
    for (let v = 0; v <= 1; v += 0.05) expect(linearToSrgb(srgbToLinear(v))).toBeCloseTo(v, 6);
  });
  it('Oklab round-trips and white has L = 1', () => {
    const w = linearToOklab([1, 1, 1]);
    expect(w[0]).toBeCloseTo(1, 4);
    expect(w[1]).toBeCloseTo(0, 4);
    const c = hexToLinear('#5b9ef0');
    const back = oklabToLinear(linearToOklab(c));
    c.forEach((v, i) => expect(back[i]).toBeCloseTo(v, 5));
  });
  it('Oklab mix of blue and yellow avoids the grey sRGB midpoint', () => {
    const m = mixOklab('#0000ff', '#ffff00', 0.5);
    const chroma = Math.max(...m) - Math.min(...m);
    expect(chroma).toBeGreaterThan(0.15);
  });
});

describe('materials', () => {
  it('has 11 materials with complete defaults and unique looks', () => {
    expect(materialNames.length).toBe(11);
    // ribbed shares the reeded lens with fluted, turned a quarter
    expect(new Set(materialNames.map((m) => `${materials[m].look.id}|${materials[m].look.ribAxis ?? 0}`)).size).toBe(11);
    for (const m of materialNames) {
      const p = resolveParams(m);
      expect(p.frost).toBeGreaterThanOrEqual(0);
      expect(p.depth).toBeGreaterThan(0);
      expect(materials[m].controls.length).toBeGreaterThan(0);
    }
  });
  it('liquid variants: regular is frosted, clear lenses; explicit params still win', () => {
    const reg = resolveParams('liquid');
    const clear = resolveParams('liquid', { variant: 'clear' });
    expect(reg.variant).toBe('regular');
    expect(clear.variant).toBe('clear');
    expect(clear.frost).toBeLessThan(reg.frost);
    expect(clear.zoom).toBeGreaterThan(reg.zoom);
    expect(resolveParams('liquid', { variant: 'clear', frost: 5 }).frost).toBe(5);
  });
  it('overrides win, undefined does not erase', () => {
    const p = resolveParams('beach', { frost: 3, tint: undefined });
    expect(p.frost).toBe(3);
    expect(p.tint).toEqual(materials.beach.defaults.tint);
  });
});

describe('public surface', () => {
  it('the root entry exports only the public API; maths lives in core', async () => {
    const root = await import('../src/index');
    const core = await import('../src/core/index');
    expect(Object.keys(root).sort()).toEqual(
      ['GlassRenderer', 'beachPalette', 'createGlass', 'generateShard', 'hasWebGL2', 'materialNames', 'materials', 'resolveParams', 'retone'].sort(),
    );
    for (const k of ['sdShape', 'generateDisplacementMap', 'textSDF', 'Spring']) expect(core).toHaveProperty(k);
  });
});
