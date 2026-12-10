/**
 * Signed distance functions in CSS pixels. Negative inside, positive outside.
 * The GLSL versions in gl/shader.ts mirror these line for line.
 */

export type Vec2 = [number, number];

/** p-norm length. n = 2 is a circle; larger n flattens into a squircle. */
export function lengthN(x: number, y: number, n: number): number {
  if (n === 2) return Math.hypot(x, y);
  return Math.pow(Math.pow(Math.abs(x), n) + Math.pow(Math.abs(y), n), 1 / n);
}

/**
 * Rounded box with superellipse corners (continuous-curvature "squircle" corners when n > 2).
 * hw/hh: half extents, r: corner radius, n: corner exponent.
 */
export function sdRoundedBox(px: number, py: number, hw: number, hh: number, r: number, n = 2): number {
  const rr = Math.max(0, Math.min(r, hw, hh));
  const qx = Math.abs(px) - hw + rr;
  const qy = Math.abs(py) - hh + rr;
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return lengthN(ox, oy, n) + Math.min(Math.max(qx, qy), 0) - rr;
}

export function sdCircle(px: number, py: number, r: number): number {
  return Math.hypot(px, py) - r;
}

/** Exact signed distance to a simple polygon (Inigo Quilez). */
export function sdPolygon(px: number, py: number, pts: readonly Vec2[]): number {
  const N = pts.length;
  let d = (px - pts[0][0]) ** 2 + (py - pts[0][1]) ** 2;
  let s = 1;
  for (let i = 0, j = N - 1; i < N; j = i, i++) {
    const ex = pts[j][0] - pts[i][0];
    const ey = pts[j][1] - pts[i][1];
    const wx = px - pts[i][0];
    const wy = py - pts[i][1];
    const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
    const bx = wx - ex * t;
    const by = wy - ey * t;
    d = Math.min(d, bx * bx + by * by);
    const c1 = py >= pts[i][1];
    const c2 = py < pts[j][1];
    const c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
}

/** Polynomial smooth minimum, used to melt liquid shapes together. */
export function smin(a: number, b: number, k: number): number {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

export type ShapeKind = 'rect' | 'pill' | 'circle' | 'polygon' | 'path' | 'text';

export interface ShapeSpec {
  kind: ShapeKind;
  /** Corner radius for rect. */
  radius?: number;
  /** Corner exponent for rect corners. 2 = circular, ~3.2 = continuous (squircle) corner. */
  smooth?: number;
  /** Polygon points in local px, centred on 0,0 (already rounded by `rounding`). */
  points?: Vec2[];
  /** Rounding applied to polygons (px). */
  rounding?: number;
  /** SVG path data for kind = 'path', drawn in viewBox: [w, h] or SVG-style [x, y, w, h]. */
  path?: string;
  viewBox?: [number, number] | [number, number, number, number];
  /** Text for kind = 'text'. The glyphs are stretched to fill the box (glass numerals). */
  text?: string;
  /** CSS font for kind = 'text', size ignored. Defaults to 300 100px "Inter Tight Variable", sans-serif. */
  font?: string;
}

/** SDF of a shape centred at the origin with half extents hw/hh. */
export function sdShape(px: number, py: number, hw: number, hh: number, s: ShapeSpec): number {
  switch (s.kind) {
    case 'circle':
      return sdCircle(px, py, Math.min(hw, hh));
    case 'pill':
      return sdRoundedBox(px, py, hw, hh, Math.min(hw, hh), 2);
    case 'polygon':
      return sdPolygon(px, py, s.points ?? []) - (s.rounding ?? 0);
    case 'rect':
    default:
      return sdRoundedBox(px, py, hw, hh, s.radius ?? 24, s.smooth ?? 2);
  }
}

/** Central-difference gradient of an SDF (unit length where defined). */
export function sdfGradient(f: (x: number, y: number) => number, x: number, y: number, e = 0.5): Vec2 {
  const gx = f(x + e, y) - f(x - e, y);
  const gy = f(x, y + e) - f(x, y - e);
  const l = Math.hypot(gx, gy) || 1;
  return [gx / l, gy / l];
}

/** A shape's viewBox as [x, y, w, h], defaulting to the box itself. */
export function viewBoxOf(s: ShapeSpec, w: number, h: number): [number, number, number, number] {
  const v = s.viewBox;
  if (!v) return [0, 0, w, h];
  return v.length === 4 ? [v[0], v[1], v[2], v[3]] : [0, 0, v[0], v[1]];
}
