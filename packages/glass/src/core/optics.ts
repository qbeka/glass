/**
 * Surface profiles and Snell refraction.
 *
 * A profile maps normalised distance from the edge x in [0, 1] (0 = outer edge,
 * 1 = where the bezel meets the flat top) to normalised height in [0, 1].
 */

export type ProfileName = 'squircle' | 'circle' | 'chamfer' | 'lip' | 'concave';

export const profiles: Record<ProfileName, (x: number) => number> = {
  /** Convex squircle: the thick liquid lens bezel. Flat top blends smoothly into the curve. */
  squircle: (x) => Math.pow(1 - Math.pow(1 - clamp01(x), 4), 0.25),
  /** Convex circle: a half-round edge. */
  circle: (x) => Math.sqrt(1 - Math.pow(1 - clamp01(x), 2)),
  /** Flat bevel, as on cut crystal. */
  chamfer: (x) => clamp01(x),
  /** Raised lip with a shallow centre. */
  lip: (x) => {
    const c = profiles.squircle(x);
    const v = 1 - c;
    const t = smootherstep(clamp01(x));
    return c + (v - c) * t * 0.35;
  },
  /** Concave: pushes rays outward. Included for completeness. */
  concave: (x) => 1 - profiles.circle(x),
};

export function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

export function smootherstep(x: number): number {
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/** Slope dh/dx of a profile by central differences, clamped away from the singular edge. */
export function profileSlope(f: (x: number) => number, x: number, delta = 0.001): number {
  const a = Math.max(0, x - delta);
  const b = Math.min(1, x + delta);
  return (f(b) - f(a)) / (b - a);
}

/**
 * Refract a vertical ray (0, 0, -1) through a surface with normal n = normalize(-slope, 1)
 * in the cross-section plane (u = inward axis, z = up), using Snell's law n1 sin1 = n2 sin2.
 *
 * Returns the lateral travel per unit of depth, positive = inward. Returns NaN on total
 * internal reflection (cannot happen going from air into glass, kept for safety).
 */
export function refractLateral(slope: number, ior: number): number {
  const len = Math.hypot(slope, 1);
  const nu = -slope / len; // normal tilts outward when height rises inward
  const nz = 1 / len;
  const eta = 1 / ior;
  const cosi = nz; // -dot(n, I) with I = (0, -1)
  const k = 1 - eta * eta * (1 - cosi * cosi);
  if (k < 0) return NaN;
  const a = eta * cosi - Math.sqrt(k);
  const tu = a * nu; // T = eta * I + a * n
  const tz = -eta + a * nz;
  return tu / -tz;
}

export interface BezelOptics {
  /** Bezel width in px. */
  bezel: number;
  /** Glass thickness at the flat top in px. */
  thickness: number;
  /** Index of refraction. Glass is ~1.5. */
  ior: number;
  profile: ProfileName;
}

/**
 * Inward displacement in px at distance d (px) inside the edge.
 * The ray enters the top surface at height h(d) and travels down to the backdrop plane,
 * drifting sideways by refractLateral(slope) per px of depth.
 */
export function bezelDisplacement(d: number, o: BezelOptics): number {
  if (d <= 0 || o.bezel <= 0) return 0;
  const x = d / o.bezel;
  if (x >= 1) return 0;
  const f = profiles[o.profile];
  const h = f(x) * o.thickness;
  const slope = (profileSlope(f, Math.max(x, 0.002)) * o.thickness) / o.bezel;
  const lat = refractLateral(slope, o.ior);
  return Number.isFinite(lat) ? lat * h : 0;
}

/** Precomputed displacement for n evenly spaced distances across the bezel (kube.io approach). */
export function bezelLUT(o: BezelOptics, n = 128): Float32Array {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = bezelDisplacement(((i + 0.5) / n) * o.bezel, o);
  return out;
}
