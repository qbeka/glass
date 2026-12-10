import { sdShape, type ShapeSpec } from './sdf';
import { bezelLUT, type BezelOptics } from './optics';

export interface DisplacementMapOptions extends BezelOptics {
  width: number;
  height: number;
  shape: ShapeSpec;
  /** Interior magnification as a fraction (0.1 = content appears ~11% larger). */
  zoom?: number;
  /** Pixel ratio of the map (map px per CSS px). */
  scale?: number;
  /**
   * Bezel law. 'snell' (default) refracts through the profile. 'compress' is the liquid
   * bezel: the surroundings are squeezed monotonically into the rim (sample runs from 0.9
   * bezel outside the edge back to itself), so content compresses up to ~3x and never folds.
   */
  law?: 'snell' | 'compress';
  /** Refraction strength for the compress law (default 1). */
  refraction?: number;
}

export interface DisplacementMap {
  width: number;
  height: number;
  /** RGBA, R = x, G = y, 128 = no displacement. B = 128, A = 255. */
  data: Uint8ClampedArray;
  /** feDisplacementMap scale: displacement px = scale * (C / 255 - 0.5). */
  scale: number;
  /** Largest displacement in CSS px. */
  max: number;
  /** Raw displacement vectors in CSS px (x, y interleaved). */
  vectors: Float32Array;
}

/**
 * CPU displacement map for the SVG filter path and for tests.
 * Mirrors the GPU shader's bezel term: SDF -> distance inside -> profile -> Snell -> inward vector.
 */
export function generateDisplacementMap(o: DisplacementMapOptions): DisplacementMap {
  const s = o.scale ?? 1;
  const W = Math.max(1, Math.round(o.width * s));
  const H = Math.max(1, Math.round(o.height * s));
  const hw = o.width / 2;
  const hh = o.height / 2;
  const lut = bezelLUT(o, 256);
  const vec = new Float32Array(W * H * 2);
  const zoom = o.zoom ?? 0;
  let max = 0;
  const f = (x: number, y: number) => sdShape(x, y, hw, hh, o.shape);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const x = (i + 0.5) / s - hw;
      const y = (j + 0.5) / s - hh;
      const sd = f(x, y);
      if (sd >= 0) continue;
      const d = -sd;
      let mag = 0;
      if (d < o.bezel) {
        const t = (d / o.bezel) * lut.length - 0.5;
        const i0 = Math.max(0, Math.min(lut.length - 1, Math.floor(t)));
        const i1 = Math.min(lut.length - 1, i0 + 1);
        const fr = Math.max(0, Math.min(1, t - i0));
        mag = lut[i0] * (1 - fr) + lut[i1] * fr;
      }
      // Inward unit vector = -grad(sdf)
      const e = 0.5;
      let gx = f(x + e, y) - f(x - e, y);
      let gy = f(x, y + e) - f(x, y - e);
      const gl = Math.hypot(gx, gy) || 1;
      gx /= gl;
      gy /= gl;
      let dx = -gx * mag;
      let dy = -gy * mag;
      if (o.law === 'compress') {
        const band = 1 - Math.min(1, d / o.bezel);
        const m = o.bezel * 0.9 * (o.refraction ?? 1) * Math.pow(band, 2.2);
        dx = gx * m;
        dy = gy * m;
      }
      if (zoom > 0) {
        // Dome magnification: sample nearer the centre. Ramps in across the bezel.
        const k = zoom * Math.min(1, d / o.bezel);
        dx += -x * k;
        dy += -y * k;
      }
      const idx = (j * W + i) * 2;
      vec[idx] = dx;
      vec[idx + 1] = dy;
      max = Math.max(max, Math.abs(dx), Math.abs(dy));
    }
  }
  const scale = Math.max(1, Math.ceil(max * 2 + 2));
  const data = new Uint8ClampedArray(W * H * 4);
  for (let p = 0; p < W * H; p++) {
    data[p * 4] = Math.round(128 + (vec[p * 2] / scale) * 255);
    data[p * 4 + 1] = Math.round(128 + (vec[p * 2 + 1] / scale) * 255);
    data[p * 4 + 2] = 128;
    data[p * 4 + 3] = 255;
  }
  return { width: W, height: H, data, scale, max, vectors: vec };
}

/** Decode one map pixel back to a displacement in CSS px. */
export function decodeDisplacement(map: DisplacementMap, i: number, j: number): [number, number] {
  const p = (j * map.width + i) * 4;
  return [((map.data[p] - 128) / 255) * map.scale, ((map.data[p + 1] - 128) / 255) * map.scale];
}

/**
 * Outline of a shape as an SVG path (for CSS clip-path), found by bisection along rays
 * from the centre. Works for star-shaped outlines, which every built-in shape is.
 */
export function shapeOutline(width: number, height: number, shape: ShapeSpec, steps = 96, ox = 0, oy = 0): string {
  const hw = width / 2;
  const hh = height / 2;
  const R = Math.hypot(hw, hh) + 2;
  const pts: string[] = [];
  for (let k = 0; k < steps; k++) {
    const a = (k / steps) * Math.PI * 2;
    const cx = Math.cos(a);
    const cy = Math.sin(a);
    let lo = 0;
    let hi = R;
    for (let it = 0; it < 22; it++) {
      const m = (lo + hi) / 2;
      if (sdShape(cx * m, cy * m, hw, hh, shape) < 0) lo = m;
      else hi = m;
    }
    pts.push(`${(ox + hw + cx * lo).toFixed(2)} ${(oy + hh + cy * lo).toFixed(2)}`);
  }
  return `M${pts.join('L')}Z`;
}
