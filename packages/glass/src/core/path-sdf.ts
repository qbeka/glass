/**
 * Signed distance field from an SVG path, for arbitrary glass shapes.
 * Rasterises the path, then runs an exact Euclidean distance transform (Felzenszwalb and
 * Huttenlocher) inside and outside. Values are in output px, negative inside.
 */
export function edt1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array): void {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}

/** Squared distance transform of a binary grid: 0 where `on`, Infinity elsewhere. */
export function edt2d(on: Uint8Array, w: number, h: number): Float64Array {
  const INF = 1e20;
  const grid = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) grid[i] = on[i] ? 0 : INF;
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = grid[y * w + x];
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) grid[y * w + x] = d[x];
  }
  return grid;
}

/** Signed distance from a coverage mask (1 = inside). */
export function signedDistance(mask: Uint8Array, w: number, h: number): Float32Array {
  const inv = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) inv[i] = mask[i] ? 0 : 1;
  const out = edt2d(mask, w, h); // distance to nearest inside pixel
  const inn = edt2d(inv, w, h); // distance to nearest outside pixel
  const res = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    res[i] = mask[i] ? -(Math.sqrt(inn[i]) - 0.5) : Math.sqrt(out[i]) - 0.5;
  }
  return res;
}

/**
 * Signed distance from antialiased coverage (0-255 alpha). The binary EDT steps in whole
 * texels; edge texels take their sub-texel distance from coverage instead (0.5 - a), and a
 * light blur removes the remaining staircase without moving flat distances.
 */
export function signedDistanceAA(alpha: Uint8ClampedArray | Uint8Array, w: number, h: number, stride = 4, offset = 3): Float32Array {
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) mask[i] = alpha[i * stride + offset] > 127 ? 1 : 0;
  const res = signedDistance(mask, w, h);
  for (let i = 0; i < w * h; i++) {
    const a = alpha[i * stride + offset] / 255;
    if (a > 0.02 && a < 0.98) res[i] = 0.5 - a;
  }
  // A distance field is linear away from edges and ridges, and a symmetric blur leaves linear
  // functions unchanged, so three separable radius-3 box passes remove the stair pattern the
  // binary EDT leaves in the band without moving the surface.
  const tmp = new Float32Array(w * h);
  for (let pass = 0; pass < 3; pass++) {
    boxBlur(res, tmp, w, h, 1, 0);
    boxBlur(tmp, res, w, h, 0, 1);
  }
  return res;
}

/** In-place separable box blur, `passes` times (3 passes approximate a Gaussian). */
export function blurField(f: Float32Array, w: number, h: number, r: number, passes = 3) {
  const tmp = new Float32Array(w * h);
  for (let i = 0; i < passes; i++) {
    boxBlur(f, tmp, w, h, 1, 0, r);
    boxBlur(tmp, f, w, h, 0, 1, r);
  }
}

function boxBlur(src: Float32Array, dst: Float32Array, w: number, h: number, dx: number, dy: number, r = 3) {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0, n = 0;
      for (let k = -r; k <= r; k++) {
        const xx = x + k * dx, yy = y + k * dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        sum += src[yy * w + xx]; n++;
      }
      dst[y * w + x] = sum / n;
    }
  }
}

/** Rasterise an SVG path into a w x h signed distance field (browser only). */
export function pathSDF(path: string, viewBox: [number, number] | [number, number, number, number], w: number, h: number): Float32Array {
  const [vx, vy, vw, vh] = viewBox.length === 4 ? viewBox : [0, 0, viewBox[0], viewBox[1]];
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.scale(w / vw, h / vh);
  g.translate(-vx, -vy);
  g.fill(new Path2D(path));
  return signedDistanceAA(g.getImageData(0, 0, w, h).data, w, h);
}

/** Rasterise text, stretched to fill w x h, into a signed distance field (browser only). */
export function textSDF(text: string, font: string | undefined, w: number, h: number): Float32Array {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const f = (font ?? '300 100px "Inter Tight Variable", "Inter Tight", sans-serif').replace(/\d+(\.\d+)?px/, '100px');
  g.font = f;
  g.textBaseline = 'alphabetic';
  const m = g.measureText(text);
  const tw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const th = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  const pad = Math.max(2, Math.round(Math.min(w, h) * 0.01));
  const sx = (w - 2 * pad) / tw;
  const sy = (h - 2 * pad) / th;
  // Rasterise at the target size (a scaled 100px glyph is upsampled from a small bitmap and
  // leaves a stair pattern in the field); only the aspect correction is a transform.
  g.font = f.replace('100px', `${(100 * sy).toFixed(2)}px`);
  const m2 = g.measureText(text);
  g.translate(pad, pad);
  g.scale(sx / sy, 1);
  g.fillText(text, m2.actualBoundingBoxLeft, m2.actualBoundingBoxAscent);
  return signedDistanceAA(g.getImageData(0, 0, w, h).data, w, h);
}
