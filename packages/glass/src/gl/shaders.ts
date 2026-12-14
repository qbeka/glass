/**
 * GLSL for the glass renderer. All lighting maths happens in linear light on float targets;
 * the output pass encodes to sRGB and adds triangular dither (smooth-gradients skill).
 *
 * Coordinates: "scene px" are CSS px, y down. Targets are y up.
 */

export const VERT = /* glsl */ `#version 300 es
precision highp float;
uniform vec4 uQuad; // clip-space x0, y0, x1, y1
out vec2 vUv;
void main() {
  vec2 c = vec2(float((gl_VertexID & 1)), float((gl_VertexID >> 1) & 1));
  vUv = c;
  gl_Position = vec4(mix(uQuad.xy, uQuad.zw, c), 0.0, 1.0);
}`;

const COMMON = /* glsl */ `
vec3 toLin(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 toGam(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 toOklab(vec3 c) {
  vec3 lms = mat3(0.4122214708, 0.2119034982, 0.0883024619, 0.5363325363, 0.6806995451, 0.2817188376, 0.0514459929, 0.1073969566, 0.6299787005) * c;
  lms = sign(lms) * pow(abs(lms), vec3(1.0 / 3.0));
  return mat3(0.2104542553, 1.9779984951, 0.0259040371, 0.7936177850, -2.4285922050, 0.7827717662, -0.0040720468, 0.4505937099, -0.8086757660) * lms;
}
vec3 fromOklab(vec3 c) {
  vec3 lms = mat3(1.0, 1.0, 1.0, 0.3963377774, -0.1055613458, -0.0894841775, 0.2158037573, -0.0638541728, -1.2914855480) * c;
  lms = lms * lms * lms;
  return mat3(4.0767416621, -1.2684380046, -0.0041960863, -3.3077115913, 2.6097574011, -0.7034186147, 0.2309699292, -0.3413193965, 1.7076147010) * lms;
}
vec3 mixOklab(vec3 a, vec3 b, float t) { return max(fromOklab(mix(toOklab(a), toOklab(b), t)), 0.0); }
`;

/** Draws the background source into the linear accumulation target. */
export const FRAG_BG = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform int uHasTex;
uniform vec2 uRes;      // target px
uniform vec2 uOrigin;   // scene px at target top-left
uniform float uScale;   // target px per scene px
uniform vec4 uBgRect;   // scene rect of the source: x, y, w, h
uniform vec3 uFill;     // linear fill colour
uniform int uSrgbTex;   // 1 when the texture is uploaded as RGBA8 and needs manual linearising
uniform int uEdge;      // 0 clamp the source's edge pixels outward, 1 use the fill outside uBgClip
uniform vec4 uBgClip;   // visible scene rect of the source (object-fit crops it)
out vec4 o;
${COMMON}
void main() {
  vec2 p = uOrigin + vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uScale;
  vec3 c = uFill;
  if (uHasTex == 1) {
    vec2 uv = (p - uBgRect.xy) / uBgRect.zw;
    vec2 cuv = clamp(uv, vec2(0.0), vec2(1.0));
    vec4 t = texture(uTex, cuv);
    vec3 tc = uSrgbTex == 1 ? toLin(t.rgb) : t.rgb;
    float a = t.a;
    if (uEdge == 1) {
      vec2 px = min(p - uBgClip.xy, uBgClip.xy + uBgClip.zw - p); // scene px inside, negative outside
      a *= clamp(min(px.x, px.y) * uScale + 0.5, 0.0, 1.0);
    }
    c = mix(c, tc / max(t.a, 1e-4), a);
  }
  o = vec4(c, 1.0);
}`;

/** 13-tap downsample (Jimenez 2014) into the next mip level. */
export const FRAG_DOWN = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uTex;
out vec4 o;
void main() {
  vec2 src = vec2(textureSize(uTex, 0));
  vec2 uv = (gl_FragCoord.xy * 2.0) / src; // centre of the 2x2 block in source
  vec2 t = 1.0 / src;
  float l = 0.0;
  vec3 a = textureLod(uTex, uv + t * vec2(-2.0, -2.0), l).rgb;
  vec3 b = textureLod(uTex, uv + t * vec2( 0.0, -2.0), l).rgb;
  vec3 c = textureLod(uTex, uv + t * vec2( 2.0, -2.0), l).rgb;
  vec3 d = textureLod(uTex, uv + t * vec2(-1.0, -1.0), l).rgb;
  vec3 e = textureLod(uTex, uv + t * vec2( 1.0, -1.0), l).rgb;
  vec3 f = textureLod(uTex, uv + t * vec2(-2.0,  0.0), l).rgb;
  vec3 g = textureLod(uTex, uv, l).rgb;
  vec3 h = textureLod(uTex, uv + t * vec2( 2.0,  0.0), l).rgb;
  vec3 i = textureLod(uTex, uv + t * vec2(-1.0,  1.0), l).rgb;
  vec3 j = textureLod(uTex, uv + t * vec2( 1.0,  1.0), l).rgb;
  vec3 k = textureLod(uTex, uv + t * vec2(-2.0,  2.0), l).rgb;
  vec3 m = textureLod(uTex, uv + t * vec2( 0.0,  2.0), l).rgb;
  vec3 n = textureLod(uTex, uv + t * vec2( 2.0,  2.0), l).rgb;
  vec3 r = (d + e + i + j) * 0.125 + (a + c + k + n) * 0.03125 + (b + f + h + m) * 0.0625 + g * 0.125;
  o = vec4(r, 1.0);
}`;

/** Final pass: linear -> sRGB, dithered. */
export const FRAG_OUT = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec4 uSrcRect; // uv rect to copy
uniform float uDither;
in vec2 vUv;
out vec4 o;
${COMMON}
void main() {
  vec3 c = textureLod(uTex, uSrcRect.xy + vUv * uSrcRect.zw, 0.0).rgb;
  c = toGam(clamp(c, 0.0, 1.0));
  float n = ign(gl_FragCoord.xy) + ign(gl_FragCoord.xy + vec2(37.0, 17.0)) - 1.0;
  c += n * uDither / 255.0;
  o = vec4(c, 1.0);
}`;

export const MAX_SHAPES = 8;
export const MAX_POLY = 64;

export const FRAG_GLASS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

#define MAX_SHAPES ${MAX_SHAPES}
#define MAX_POLY ${MAX_POLY}
#define PI 3.14159265359

uniform sampler2D uScene;
uniform int uMaxLod;
uniform vec2 uRes;
uniform vec2 uOrigin;
uniform float uScale;

uniform int uCount;
uniform vec4 uGeo[MAX_SHAPES];   // centre.xy, half.xy
uniform vec4 uGeo2[MAX_SHAPES];  // radius, corner exponent, rotation, kind
uniform vec2 uStretch[MAX_SHAPES];
uniform vec2 uPoly[MAX_POLY];
uniform ivec2 uPolyRange[MAX_SHAPES];
uniform sampler2D uSdfTex;
uniform float uMergeK;

uniform int uMat;
uniform float uRibAxis; // ribs run across x (0, fluted) or y (1, ribbed)
uniform int uProfile;
uniform vec3 uTintA;
uniform vec3 uTintB;
uniform float uTintAmt;
uniform vec2 uTintDir;
uniform float uFrost;
uniform float uRefract;
uniform float uBezel;
uniform float uThick;
uniform float uGap;
uniform float uIor;
uniform float uDisp;
uniform float uRim;
uniform float uRimWidth;
uniform vec3 uRimColor;
uniform float uSpec;
uniform float uFresnel;
uniform float uSpecks;
uniform float uZoom;
uniform float uSat;
uniform float uBright;
uniform float uMilk;
uniform float uGrain;
uniform float uShadow;
uniform float uEdgeDark;
uniform float uPattern;
uniform float uSeed;
uniform float uTone;      // -1 auto, 0 light, 1 dark
uniform vec2 uLight;      // unit vector toward the light, y down
uniform float uTime;
uniform int uOutput;      // 0 composite, 1 displacement map, 2 light layer, 4 coverage
uniform float uDispScale;
uniform int uBezelOnly;

out vec4 o;

${COMMON}

// ---------- hashing / noise ----------
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i), b = hash12(i + vec2(1, 0)), c = hash12(i + vec2(0, 1)), d = hash12(i + vec2(1, 1));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

// ---------- SDFs (mirror core/sdf.ts) ----------
float lengthN(vec2 v, float n) { v = abs(v); return n == 2.0 ? length(v) : pow(pow(v.x, n) + pow(v.y, n), 1.0 / n); }
float sdRoundedBox(vec2 p, vec2 b, float r, float n) {
  r = clamp(r, 0.0, min(b.x, b.y));
  vec2 q = abs(p) - b + r;
  return lengthN(max(q, 0.0), n) + min(max(q.x, q.y), 0.0) - r;
}
float sdPoly(vec2 p, int start, int count) {
  vec2 v0 = uPoly[start];
  float d = dot(p - v0, p - v0);
  float s = 1.0;
  for (int k = 0; k < MAX_POLY; k++) {
    if (k >= count) break;
    int i = start + k;
    int j = start + (k == 0 ? count - 1 : k - 1);
    vec2 vi = uPoly[i]; vec2 vj = uPoly[j];
    vec2 e = vj - vi; vec2 w = p - vi;
    vec2 b = w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
    d = min(d, dot(b, b));
    bvec3 c = bvec3(p.y >= vi.y, p.y < vj.y, e.x * w.y > e.y * w.x);
    if (all(c) || all(not(c))) s *= -1.0;
  }
  return s * sqrt(d);
}
mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

vec2 toLocal(int i, vec2 p) {
  vec2 q = rot2(-uGeo2[i].z) * (p - uGeo[i].xy);
  return q / uStretch[i];
}
float sdOne(int i, vec2 p) {
  vec2 q = toLocal(i, p);
  vec2 hb = uGeo[i].zw;
  float kind = uGeo2[i].w;
  float d;
  if (kind < 0.5) d = sdRoundedBox(q, hb, uGeo2[i].x, uGeo2[i].y);
  else if (kind < 1.5) d = length(q) - min(hb.x, hb.y);
  else if (kind < 2.5) d = sdPoly(q, uPolyRange[i].x, uPolyRange[i].y) - uGeo2[i].x;
  else {
    vec2 uv = q / (2.0 * hb) + 0.5;
    float inside = textureLod(uSdfTex, clamp(uv, 0.0, 1.0), 0.0).r;
    vec2 over = max(abs(q) - hb, 0.0);
    d = inside * (2.0 * hb.x) + length(over);
  }
  return d * min(uStretch[i].x, uStretch[i].y);
}
float sdGroup(vec2 p) {
  float d = sdOne(0, p);
  for (int i = 1; i < MAX_SHAPES; i++) {
    if (i >= uCount) break;
    float di = sdOne(i, p);
    if (uMergeK > 0.0) {
      float h = max(uMergeK - abs(d - di), 0.0) / uMergeK;
      d = min(d, di) - h * h * uMergeK * 0.25;
    } else d = min(d, di);
  }
  return d;
}

// ---------- profiles (mirror core/optics.ts) ----------
float profile(float x) {
  x = clamp(x, 0.0, 1.0);
  if (uProfile == 0) return pow(1.0 - pow(1.0 - x, 4.0), 0.25);
  if (uProfile == 1) return sqrt(1.0 - (1.0 - x) * (1.0 - x));
  if (uProfile == 2) return x;
  float c = pow(1.0 - pow(1.0 - x, 4.0), 0.25);
  if (uProfile == 3) { float t = x * x * x * (x * (x * 6.0 - 15.0) + 10.0); return c + (1.0 - 2.0 * c) * t * 0.35; }
  return 1.0 - sqrt(1.0 - (1.0 - x) * (1.0 - x));
}

// ---------- micro surfaces ----------
// Returns height in px (x) and a frost mask 0..1 (y): 1 = fully frosted.
vec3 voronoi(vec2 x) {
  vec2 n = floor(x); vec2 f = fract(x);
  vec2 mg, mr; float md = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 oo = hash22(n + g + uSeed * 17.0);
    vec2 r = g + oo - f; float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; }
  }
  md = 8.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = mg + vec2(float(i), float(j));
    vec2 oo = hash22(n + g + uSeed * 17.0);
    vec2 r = g + oo - f;
    if (dot(mr - r, mr - r) > 0.00001) md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
  }
  return vec3(md, n + mg);
}

vec2 drops(vec2 q, float cell, float seed, float density) {
  vec2 x = q / cell;
  vec2 g = floor(x); vec2 f = fract(x);
  float h = 0.0; float clear = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 oo = vec2(float(i), float(j));
    vec2 id = g + oo;
    float pick = hash12(id * 1.37 + seed);
    if (pick > density) continue;
    vec2 c = oo + 0.15 + 0.7 * hash22(id + seed * 3.1);
    float rad = mix(0.16, 0.5, pow(hash12(id + seed * 7.7), 2.2));
    vec2 dv = (f - c) / vec2(rad, rad * 1.08);
    float dd = length(dv);
    if (dd < 1.0) {
      float hh = sqrt(1.0 - dd * dd) * rad * cell * 0.6;
      h = max(h, hh);
    }
    clear = max(clear, 1.0 - smoothstep(0.92, 1.25, dd));
  }
  return vec2(h, clear);
}

vec2 micro(vec2 q, float d) {
  float pat = max(uPattern, 2.0);
  if (uMat == 3) { // fluted: convex cylindrical ribs
    float u = fract(mix(q.x, q.y, uRibAxis) / pat) * 2.0 - 1.0;
    float rib = 1.0 - u * u;
    return vec2(rib * pat * 0.24, 0.0);
  }
  if (uMat == 6) { // rain
    vec2 a = drops(q, pat, uSeed, 0.62);
    vec2 b = drops(q + 31.7, pat * 0.36, uSeed + 5.0, 0.55);
    vec2 c = drops(q + 71.3, pat * 0.14, uSeed + 9.0, 0.5);
    float h = max(a.x, max(b.x, c.x));
    float clear = max(a.y, max(b.y * 0.9, c.y * 0.6));
    return vec2(h, 1.0 - clear);
  }
  if (uMat == 7) { // ice: tilted plates with frosted cracks
    vec2 warp = vec2(vnoise(q / (pat * 0.5) + uSeed), vnoise(q / (pat * 0.5) - uSeed)) - 0.5;
    vec3 v = voronoi(q / pat + warp * 0.35);
    vec2 slope = (hash22(v.yz + uSeed) - 0.5) * 1.1;
    vec2 cellC = (v.yz + 0.5) * pat;
    float plate = dot(q - cellC, slope) + pat * 0.7;
    float w = mix(0.008, 0.03, hash12(v.yz * 3.7));
    float crack = (1.0 - smoothstep(0.0, w, v.x)) * mix(0.35, 1.0, hash12(v.yz + 9.1));
    vec3 v2 = voronoi(q / (pat * 0.38) + 13.0);
    float fine = (1.0 - smoothstep(0.0, 0.025, v2.x)) * 0.35;
    float ripple = vnoise(q / (pat * 0.3) + uSeed) * pat * 0.06;
    return vec2(plate * 0.3 + ripple - crack * 1.5, max(crack, fine));
  }
  if (uMat == 8) { // hammered: shallow round dimples of varied size, beaten into the surface
    vec2 x = q / pat;
    vec2 g = floor(x); vec2 f = fract(x);
    // smooth minimum over neighbouring dimple centres, so the ridges between bowls are rounded
    float acc = 0.0;
    for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
      vec2 oo = vec2(float(i), float(j));
      vec2 c = oo + 0.5 + 0.34 * (hash22(g + oo + uSeed * 5.0) - 0.5) * 2.0;
      float rr = mix(0.75, 1.15, hash12(g + oo + uSeed));
      acc += exp(-10.0 * length(f - c) / rr);
    }
    float d1 = max(-log(acc) / 10.0 + 0.18, 0.0);
    // bowls meet in soft ridges; the square keeps each dimple a smooth lens
    return vec2(d1 * d1 * pat * 0.42, 0.0);
  }
  if (uMat == 1) { // beach: tumbled, faintly uneven surface
    float n = vnoise(q / 90.0 + uSeed * 3.0) + 0.5 * vnoise(q / 37.0 - uSeed);
    return vec2(n * 1.2, 0.0);
  }
  return vec2(0.0);
}

// Height of the top surface in px, and frost mask.
vec2 surface(vec2 p) {
  float sd = sdGroup(p);
  float d = -sd;
  float h = profile(d / max(uBezel, 0.001)) * uThick;
  vec2 q = toLocal(0, p);
  vec2 m = micro(q, d);
  float fade = clamp(d / 1.5, 0.0, 1.0);
  return vec2(h + m.x * fade, m.y);
}

// ---------- blur sampling ----------
vec4 cubicW(float v) {
  vec4 n = vec4(1.0, 2.0, 3.0, 4.0) - v;
  vec4 s = n * n * n;
  float x = s.x; float y = s.y - 4.0 * s.x; float z = s.z - 4.0 * s.y + 6.0 * s.x; float w = 6.0 - x - y - z;
  return vec4(x, y, z, w) * (1.0 / 6.0);
}
vec3 bicubic(vec2 uv, int lod) {
  vec2 size = vec2(textureSize(uScene, lod));
  vec2 inv = 1.0 / size;
  vec2 tc = uv * size - 0.5;
  vec2 f = fract(tc); tc -= f;
  vec4 xc = cubicW(f.x); vec4 yc = cubicW(f.y);
  vec4 c = tc.xxyy + vec2(-0.5, 1.5).xyxy;
  vec4 s = vec4(xc.xz + xc.yw, yc.xz + yc.yw);
  vec4 off = (c + vec4(xc.yw, yc.yw) / s) * inv.xxyy;
  float l = float(lod);
  vec3 s0 = textureLod(uScene, off.xz, l).rgb;
  vec3 s1 = textureLod(uScene, off.yz, l).rgb;
  vec3 s2 = textureLod(uScene, off.xw, l).rgb;
  vec3 s3 = textureLod(uScene, off.yw, l).rgb;
  float sx = s.x / (s.x + s.y); float sy = s.z / (s.z + s.w);
  return mix(mix(s3, s2, sx), mix(s1, s0, sx), sy);
}
vec2 sceneUv(vec2 p) {
  vec2 t = (p - uOrigin) * uScale / uRes;
  return vec2(t.x, 1.0 - t.y);
}
// Gaussian-ish blur of radius sigma (scene px) by mixing two pyramid levels.
vec3 blurred(vec2 p, float sigma) {
  vec2 uv = sceneUv(p);
  float s = sigma * uScale;
  if (s < 0.35) return textureLod(uScene, uv, 0.0).rgb;
  float lod = clamp(log2(s / 1.05), 0.0, float(uMaxLod));
  int l0 = int(floor(lod));
  int l1 = min(l0 + 1, uMaxLod);
  float t = lod - float(l0);
  vec3 a = l0 == 0 ? textureLod(uScene, uv, 0.0).rgb : bicubic(uv, l0);
  vec3 b = bicubic(uv, l1);
  return mix(a, b, t);
}

// ---------- materials: light & colour layers ----------
vec3 thinFilm(float t) { return 0.5 + 0.5 * cos(2.0 * PI * (t + vec3(0.0, 0.33, 0.67))); }

void main() {
  vec2 p = uOrigin + vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uScale;
  float sd = sdGroup(p);
  float aa = 0.75 / uScale;
  float cov = clamp(0.5 - sd * uScale, 0.0, 1.0);
  if (uOutput == 4) { o = vec4(cov); return; } // coverage mask, premultiplied white

  // Background with drop shadow (only used in composite mode)
  vec3 bg = (uOutput == 0 || uOutput == 3) ? textureLod(uScene, sceneUv(p), 0.0).rgb : vec3(0.0);
  float shadowA = 0.0;
  if (uShadow > 0.0) {
    float r = uMat == 0 ? 24.0 : min(10.0 + uBezel * 0.6, 24.0);
    float ds = sdGroup(p - vec2(0.0, r * (uMat == 0 ? 0.25 : 0.35)));
    shadowA = uShadow * (uMat == 0 ? 0.32 : 0.5) * (1.0 - smoothstep(-r * 0.5, r * 1.6, ds));
    float contact = uShadow * (uMat == 0 ? 0.35 : 0.25) * (1.0 - smoothstep(0.0, uMat == 0 ? 2.0 : 3.0, sd));
    shadowA = max(shadowA, contact) * (1.0 - cov);
  }

  if (sd > 0.5 / uScale) {
    if (uOutput == 1) { o = vec4(0.5, 0.5, 0.0, 1.0); return; }
    if (uOutput == 2 || uOutput == 3) { o = vec4(0.0, 0.0, 0.0, shadowA); return; }
    o = vec4(bg * (1.0 - shadowA), 1.0);
    return;
  }

  // Surface normal from the height field (finite differences, 0.6 px apart; 2 px on
  // texture-backed shapes, so the normal spans several SDF texels and never steps between them)
  float e = uGeo2[0].w > 2.5 ? 2.0 : 0.6;
  vec2 s0 = surface(p);
  float hx1 = surface(p + vec2(e, 0.0)).x, hx0 = surface(p - vec2(e, 0.0)).x;
  float hy1 = surface(p + vec2(0.0, e)).x, hy0 = surface(p - vec2(0.0, e)).x;
  vec2 grad = vec2(hx1 - hx0, hy1 - hy0) / (2.0 * e);
  // Clamp the singular slope at the outermost edge so the ray never grazes.
  float gl = length(grad);
  if (gl > 12.0) grad *= 12.0 / gl;
  vec3 n = normalize(vec3(-grad, 1.0));
  float d = -sd;
  float frostMask = s0.y;

  // Snell: vertical ray into the top surface, then down to the backdrop plane
  vec3 T = refract(vec3(0.0, 0.0, -1.0), n, 1.0 / uIor);
  float travel = s0.x + uGap;
  vec2 disp = (T.xy / max(-T.z, 0.05)) * travel * uRefract;

  // Outward direction (height rises inward, so -grad points out)
  vec2 outN = length(grad) > 1e-5 ? normalize(-grad) : vec2(0.0);
  float band = 1.0 - clamp(d / max(uBezel, 1.0), 0.0, 1.0); // 1 at the edge, 0 on the flat top
  bool glassType = uMat == 0 && uGeo2[0].w > 3.5; // liquid text: a round tube lens, not a squeeze
  if (uMat == 0 && !glassType) {
    // Liquid: the bezel shows the surroundings squeezed into it. The sample point runs from
    // ~0.9 bezel outside the edge (at the edge) to itself (bezel end) along a monotonic curve,
    // so content is compressed up to ~3x and never folds or smears.
    disp = outN * uBezel * 0.9 * uRefract * pow(band, 2.2);
  }
  float ribU = 0.0;
  vec3 facet = vec3(0.0); // prism: facet id (sector, tier) and px distance to the nearest facet edge
  if (uMat == 4 && band > 0.0) {
    // Cut glass: the chamfer is ground into flat planes, 8 around and 2 tiers deep. Each plane
    // refracts as one flat piece, so it shows its own shifted copy of what is behind.
    float rot = uGeo2[0].z;
    float a = atan(outN.y, outN.x) - rot;
    float sec = floor(a / (PI / 4.0) + 0.5);
    float aq = sec * (PI / 4.0);
    vec2 fdir = vec2(cos(aq + rot), sin(aq + rot));
    float tier = band > 0.48 ? 0.0 : 1.0;
    float mag = uBezel * uRefract * (tier < 0.5 ? 0.42 : 0.16);
    disp = -fdir * mag;
    float r = max(length(p - uGeo[0].xy), 1.0);
    float dSec = abs(fract(a / (PI / 4.0) + 0.5) - 0.5) * (PI / 4.0) * min(r, uBezel * 2.0);
    float dTier = abs(band - 0.48) * uBezel;
    facet = vec3(mod(sec, 8.0), tier, min(dSec, dTier));
  }
  if (uMat == 3) {
    // Reeded glass: every rib is a small convex cylinder lens. Seen from a distance it shows a
    // flipped, minified strip of what is behind (about 2x its own width), mapped linearly across
    // the rib, so the image stays continuous inside a rib and breaks only at the valleys.
    vec2 ql = toLocal(0, p);
    float pat = max(uPattern, 2.0);
    ribU = fract(mix(ql.x, ql.y, uRibAxis) / pat) * 2.0 - 1.0;
    float lens = 1.0 + 1.1 * uRefract;
    float ribA = -(0.7 * ribU + 0.3 * ribU * ribU * ribU) * pat * 0.5 * lens;
    vec2 ribD = rot2(uGeo2[0].z) * vec2(ribA * (1.0 - uRibAxis), ribA * uRibAxis);
    disp = ribD + disp * band; // keep the outer bezel's own refraction at the edge
  }
  // beach: the thick edge carries what is just outside a little way in, so burnt type floats
  // 8-15 px inside the rim instead of sitting on it (monotonic: the shift falls slower than d)
  if (uMat == 1) disp += outN * 0.6 * uBezel * (1.0 - smoothstep(0.0, 50.0, d));

  // Interior magnification (liquid lens). Kept apart so dispersion only fringes the bezel.
  vec2 dispZ = vec2(0.0);
  if (uZoom > 0.0) {
    vec2 q = toLocal(0, p) * uStretch[0];
    float ramp = clamp(d / max(uBezel, 1.0), 0.0, 1.0);
    dispZ = rot2(uGeo2[0].z) * (-q * uZoom * ramp);
  }

  if (uOutput == 1) {
    vec2 enc = 0.5 + (uBezelOnly == 1 ? disp : disp + dispZ) / uDispScale;
    o = vec4(enc, frostMask, 1.0);
    return;
  }

  // Frost: clear areas (droplets) stay sharp, fogged areas blur
  float sigma = uFrost;
  if (uMat == 6) sigma = mix(0.6, uFrost, frostMask);
  if (uMat == 7) sigma = mix(uFrost, uFrost + 10.0, frostMask);
  // beach: the type under the edge band stays legible as glyph-shaped blobs (frost/3), then fogs
  if (uMat == 1) sigma = uFrost * mix(0.42, 1.0, smoothstep(40.0, 90.0, d));
  if (uMat == 0 && !glassType) sigma = max(sigma, 2.4 * band * band); // smooth the compressed band
  if (uMat == 3) sigma += ribU * ribU * ribU * ribU * 3.5; // the lens defocuses toward its valleys
  // Where the tint pools (beach), computed once
  vec2 tq0 = toLocal(0, p) / max(uGeo[0].zw, vec2(1.0));
  float tintT = clamp(dot(tq0, uTintDir) * 0.5 + 0.5, 0.0, 1.0);
  tintT = tintT * tintT * (3.0 - 2.0 * tintT);

  // Average luminance behind the glass (coarsest pyramid level), for adaptive tone and burn
  float bgL = luma(textureLod(uScene, sceneUv(uGeo[0].xy), float(uMaxLod)).rgb);
  vec3 refr = vec3(0.85);
  float burnAmt = 0.0;
  if (uOutput == 0 || uOutput == 3) {
    if (uMat == 4 && uDisp > 0.0 && dot(disp, disp) > 0.01) {
      // Spectral dispersion: 9 wavelengths, each bent a little more than the last, weighted
      // into RGB by smooth colour-matching bumps, so fringes are a continuous rainbow.
      vec3 acc = vec3(0.0); vec3 wsum = vec3(0.0);
      for (int i = 0; i < 9; i++) {
        float t = float(i) / 8.0;
        vec3 w = vec3(exp(-pow((t - 0.78) / 0.2, 2.0)) + 0.25 * exp(-pow((t - 0.08) / 0.1, 2.0)),
                      exp(-pow((t - 0.5) / 0.18, 2.0)),
                      exp(-pow((t - 0.2) / 0.17, 2.0)));
        float sc = 1.0 + uDisp * 0.4 * (t - 0.5) * 2.0;
        acc += blurred(p + dispZ + disp * sc, sigma + length(disp) * uDisp * 0.06) * w; // blur fills the gaps between taps
        wsum += w;
      }
      refr = acc / wsum;
    } else if (uDisp > 0.0 && dot(disp, disp) > 0.01) {
      float k = uDisp * 0.22;
      refr.r = blurred(p + dispZ + disp * (1.0 - k), sigma).r;
      refr.g = blurred(p + dispZ + disp, sigma).g;
      refr.b = blurred(p + dispZ + disp * (1.0 + k), sigma).b;
    } else {
      refr = blurred(p + dispZ + disp, sigma);
    }
    float L = luma(refr);
    refr = max(mix(vec3(L), refr, uSat), 0.0) * uBright;
    if (uMat == 1) {
      // beach: the thicker edge absorbs blue, so light through the bevel turns warm amber
      float edgeAbs = (1.0 - smoothstep(0.0, min(uBezel * 0.35, 4.0), d)) * 0.6;
      refr *= mix(vec3(1.0), vec3(1.0, 0.65, 0.3), edgeAbs);
      // Burn: within ~36px of the edge, dark marks seen through the glass turn into dark-brown
      // smudges with an orange-gold halo (light grounds only, so dark photos are left alone).
      float edgeF = 1.0 - smoothstep(22.0, 62.0, d);
      float lum = clamp(luma(refr), 0.0, 1.0);
      float darkness = 1.0 - smoothstep(0.05, 0.8, lum);
      // every part of the type that still shows through is burnt; the milk below fades it out
      float burn = darkness * mix(0.85, 1.0, edgeF) * smoothstep(0.3, 0.6, bgL);
      vec3 core = vec3(0.023, 0.0070, 0.0016);  // #2a1405
      vec3 halo = vec3(0.745, 0.254, 0.024);    // #e08a2a
      vec3 ramp = mix(core, halo, smoothstep(0.04, 0.42, lum));
      ramp = mix(ramp, vec3(1.0), smoothstep(0.5, 0.92, lum));
      refr = mix(refr, ramp, burn);
      burnAmt = burn;
      float pool = pow(1.0 - tintT, 1.3);
      float interior = smoothstep(4.0, 44.0, d);
      // Milky body: past ~60px from the edge the type is gone (photos keep a little detail)
      float hide = smoothstep(24.0, 96.0, d) * mix(0.3, 0.9, smoothstep(0.3, 0.6, bgL));
      float base = (0.1 + 0.25 * (1.0 - pool)) * interior;
      refr = mix(refr, vec3(1.0), 1.0 - (1.0 - hide) * (1.0 - base * (1.0 - burn)));
      // Tint: frosted coloured glass mixes what is behind toward its pastel colour in Oklab,
      // pooled on one side. Stacked shards and dark photos both stay pastel, never muddy.
      // Near the type the glass goes milky white instead of tinted, as the colour is burnt out
      float nearType = (1.0 - smoothstep(0.12, 0.75, luma(blurred(p + dispZ + disp, 22.0)))) * smoothstep(0.3, 0.6, bgL);
      float clearT = smoothstep(0.0, 0.3, nearType);
      refr = mix(refr, vec3(1.0), 0.3 * clearT * (1.0 - burn));
      float fa = uTintAmt * (0.3 + 0.55 * pool) * mix(0.55, 1.0, interior) * (1.0 - 0.6 * burn) * (1.0 - 0.85 * clearT);
      refr = mixOklab(refr, mix(uTintA, vec3(1.0), 0.18), fa);
    }
    if (uMat == 9) {
      // smoked: neutral-density glass. Light is absorbed by thickness, so the bevel is darker
      float thick = 1.0 + 0.6 * band;
      vec3 trans = pow(mix(vec3(1.0), uTintA * 1.2 + 0.02, uTintAmt), vec3(thick));
      refr *= trans;
    }
  }

  // ----- light layers, accumulated as premultiplied colour C over alpha A -----
  vec3 C = vec3(0.0);
  float A = 0.0;
  #define OVER(col, a) { float _a = clamp(a, 0.0, 1.0); C = C * (1.0 - _a) + (col) * _a; A = A + _a * (1.0 - A); }

  vec2 q0 = toLocal(0, p);
  vec2 hb = uGeo[0].zw;
  if (uMat == 1 && burnAmt > 0.0) {
    // beach: a warm gold glint where burnt type crosses the very edge
    OVER(vec3(1.0, 0.62, 0.18), burnAmt * (1.0 - smoothstep(0.3, 1.8, d)) * 0.85);
  }
  float edgeT = 1.0 - n.z;              // 0 on flat top, rises on the bezel
  vec2 nxy = length(n.xy) > 1e-5 ? normalize(n.xy) : vec2(0.0);
  float bevel = clamp(length(grad) * 0.6, 0.0, 1.0);

  // Adaptive tone (liquid): milky over light content, smoky over dark
  float dark = uTone < -0.5 ? smoothstep(0.32, 0.12, bgL) : uTone;

  if (uMat == 0) {
    float lit = max(dot(nxy, uLight), 0.0);
    float back = max(-dot(nxy, uLight), 0.0);
    // Haze: clear keeps a faint veil, regular a milky one. Smoky over dark content.
    vec3 hazeCol = mix(vec3(1.0), vec3(0.05, 0.055, 0.065), dark);
    // Measured against reference frames: about 4-6% white over dark content
    if (!glassType) {
      OVER(hazeCol, uMilk + 0.03 + smoothstep(2.0, 20.0, uFrost) * 0.04);
      // Light gathers inside the bezel
      OVER(vec3(1.0), band * band * band * 0.07);
    }
    vec3 edgeCol0 = uOutput == 2 ? vec3(1.0) : mix(vec3(1.0), clamp(refr * 1.5 + 0.15, 0.0, 1.0), 0.3);
    if (glassType) {
      // Glass type (tubes): the walls of each stroke go dark where light leaves the glass,
      // and a soft highlight runs down the lit side
      // Round tube, no haze: Fresnel darkens the walls where the surface turns away, one
      // specular highlight sits where the normal meets the light, and a faint inner reflection
      // brightens the opposite wall
      float fres = pow(1.0 - clamp(n.z, 0.0, 1.0), 2.0);
      OVER(vec3(0.01, 0.011, 0.014), min(0.5, 0.7 * fres) * (1.0 - 0.55 * lit));
      vec3 L3 = normalize(vec3(uLight, 1.1));
      float spec = pow(max(dot(n, L3), 0.0), 28.0);
      OVER(edgeCol0, spec * 0.5 * uRim);
      OVER(edgeCol0, pow(back, 3.0) * fres * 0.18 * uRim);
    }
    // Luminous edge band, tinted by what is behind it: it carries the light, brightest in two
    // opposite lobes (facing the light, and a weaker one opposite) and nearly gone between them
    vec3 edgeCol = uOutput == 2 ? vec3(1.0) : mix(vec3(1.0), clamp(refr * 1.5 + 0.15, 0.0, 1.0), 0.45);
    float lobes = 0.9 * pow(lit, 3.0) + 0.65 * pow(back, 3.0);
    float edgeB = pow(band, glassType ? 9.0 : 3.0); // on type the bezel spans the stroke
    float glow = edgeB * (0.04 + 0.42 * lobes) * uRim;
    OVER(edgeCol, min(glow, 0.6));
    // The rim itself: one device pixel where the surface turns over, soft, same two lobes. No
    // uniform stroke, so it never reads as a CSS border.
    float px = 1.0 / uScale;
    float line = smoothstep(0.0, px * 0.8, d) * (1.0 - smoothstep(px * 0.9, px * 2.2, d));
    float la = uRim * (0.07 + 1.25 * pow(lit, 2.5) + 0.8 * pow(back, 2.5));
    OVER(edgeCol, line * min(la, 0.95) * (uOutput == 2 ? 0.8 : 1.0) * (glassType ? 0.75 : 1.0)); // type: a fine reflected edge
    // On very light grounds a faint cool shade on the far side keeps the edge readable
    float shade = edgeB * pow(back, 2.0) * smoothstep(0.6, 0.9, bgL) * (1.0 - dark);
    OVER(vec3(0.42, 0.45, 0.5), shade * 0.14);
  }

  // Milk / haze
  if (uMilk > 0.0 && uMat != 0) {
    vec3 milkCol = mix(vec3(1.0), vec3(0.06, 0.065, 0.075), uMat == 0 ? dark : 0.0);
    float milk = uMilk + (uMat == 0 ? smoothstep(3.0, 24.0, uFrost) * 0.42 : 0.0);
    if (uMat == 6 || uMat == 7) milk *= 0.35 + 0.65 * frostMask;
    if (uMat == 1) milk *= uOutput == 2 ? 0.3 + 0.7 * tintT : 0.0;
    OVER(milkCol, milk);
  }

  // Tint: gradient across the shape in Oklab-ish linear mix (stops prepared on the CPU)
  if (uTintAmt > 0.0) {
    vec2 tq = q0 / max(hb, vec2(1.0));
    float t = clamp(dot(tq, uTintDir) * 0.5 + 0.5, 0.0, 1.0);
    t = t * t * (3.0 - 2.0 * t);
    vec3 tc = mix(uTintA, uTintB, t);
    float ta = uTintAmt;
    if (uMat == 0) ta *= 1.0 - smoothstep(0.2, 0.75, band);
    if (uMat == 9) ta = 0.0; // smoked absorbs in the refraction instead
    if (uMat == 1) ta = 0.0; // beach tints inside the refraction (composite) or via the DOM tint layer
    if (uMat == 5) {
      // dichroic: thin-film interference. A coating of optical thickness n·t reflects the
      // wavelengths that add in phase, R(λ) = ½ − ½·cos(2π·2·n·t·cosθ/λ), and passes the rest.
      // θ comes from the bevel and from where the light (the pointer) sits, so moving the
      // pointer sweeps the colours. Over light content the transmitted (complementary) colour
      // shows; over dark content the reflected one does.
      vec2 rq = q0 / max(hb, vec2(1.0));
      float theta = clamp(0.75 * length(rq - uLight * 0.7) + edgeT * 0.9, 0.0, 1.35);
      float nt = 430.0 + 240.0 * vnoise(q0 / 320.0 + uSeed) + uTime * 20.0;
      vec3 lam = vec3(640.0, 540.0, 455.0);
      vec3 R = 0.5 - 0.5 * cos(2.0 * PI * 2.0 * nt * cos(theta) / lam);
      R = clamp(mix(vec3(dot(R, vec3(0.333))), R, 1.35), 0.0, 1.0);
      float behind = clamp(luma(refr), 0.0, 1.0);
      refr *= mix(vec3(1.0), vec3(1.0) - R * 0.8, uTintAmt);
      tc = R;
      ta = uTintAmt * (0.08 + 0.34 * (1.0 - smoothstep(0.05, 0.6, behind)) + 0.35 * edgeT + 0.2 * pow(max(dot(rq, uLight), 0.0), 2.0));
    }
    OVER(tc, ta);
  }

  // Grain: keeps big frosted areas free of banding
  if (uGrain > 0.0) {
    float g = hash12(floor(p * uScale) + uSeed * 13.0) - 0.5;
    OVER(vec3(step(0.0, g)), abs(g) * uGrain * 2.0);
  }

  // Specks and scratches (beach): sparse, clustered, log-normal sizes, mostly in the tinted pool
  if (uSpecks > 0.0) {
    float cluster = smoothstep(0.32, 0.78, vnoise(q0 / 70.0 + uSeed * 4.3)) * (0.5 + 0.5 * vnoise(q0 / 23.0 - uSeed));
    float poolW = 0.3 + 0.7 * pow(1.0 - tintT, 1.2);
    float cell = 9.0;
    vec2 gq = q0 / cell; vec2 gi = floor(gq); vec2 gf = fract(gq);
    float m = 0.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 id = gi + vec2(float(i), float(j));
      vec2 cq = (id + 0.5) * cell;
      float cl = smoothstep(0.32, 0.78, vnoise(cq / 70.0 + uSeed * 4.3)) * (0.5 + 0.5 * vnoise(cq / 23.0 - uSeed));
      if (hash12(id + uSeed * 11.0) > 0.75 * uSpecks * cl + 0.012 * uSpecks) continue;
      vec2 c = vec2(float(i), float(j)) + 0.15 + 0.7 * hash22(id * 1.7 + uSeed);
      vec2 w = (gf - c) * cell;
      float op = mix(0.3, 1.0, hash12(id * 5.1));
      if (hash12(id * 7.7) < 0.3) {
        // short scratch at a random angle
        float an = hash12(id * 9.1) * PI;
        vec2 dir = vec2(cos(an), sin(an));
        float len = mix(1.5, 5.0, hash12(id * 6.3));
        float t = clamp(dot(w, dir), -len, len);
        float dl = length(w - dir * t);
        m = max(m, (1.0 - smoothstep(0.22, 0.22 + 0.9 / uScale, dl)) * (1.0 - 0.7 * abs(t) / len) * op * 0.8);
      } else {
        // fleck: log-normal radius
        float g = (hash12(id * 3.3) + hash12(id * 4.9) + hash12(id * 8.3) - 1.5) * 1.6;
        float r = clamp(0.32 * exp(g * 0.55), 0.18, 1.3);
        m = max(m, (1.0 - smoothstep(r, r + 0.8 / uScale, length(w))) * op);
      }
    }
    OVER(vec3(1.0), m * poolW * 0.9);
  }

  // Beach: internal reflection band a little inside the edge, away from the light
  if (uMat == 1) {
    float inner = smoothstep(uBezel * 1.2, uBezel * 2.6, d) * (1.0 - smoothstep(uBezel * 2.6, uBezel * 5.0, d));
    float away = max(-dot(normalize(-toLocal(0, p) + 1e-4), uLight), 0.0);
    OVER(vec3(1.0), inner * 0.1 * away * away);
  }

  // Ice cracks: bright frosted lines
  if (uMat == 7) {
    OVER(vec3(0.95, 0.98, 1.0), frostMask * 0.75);
  }

  // Fresnel: grazing angles reflect a soft bright environment
  float fres = uMat == 0 ? 0.0 : pow(edgeT, 2.0) * uFresnel;
  vec3 env = mix(vec3(1.0), vec3(0.85, 0.9, 1.0), 0.5);
  OVER(env, fres * (1.0 - 0.6 * dark));

  // Dark hairline just inside the edge (light grounds)
  if (uEdgeDark > 0.0 && uMat != 0) {
    float hair = 1.0 - smoothstep(0.0, 1.2, d);
    OVER(vec3(0.0), hair * uEdgeDark * (1.0 - dark));
  }

  // Rim: thin coloured edge line, brighter where it faces the light (and its opposite)
  float facing = dot(nxy, uLight);
  float lobe = pow(max(facing, 0.0), 3.0) + 0.55 * pow(max(-facing, 0.0), 3.0);
  if (uRim > 0.0 && uMat != 0) {
    float w = max(uRimWidth, 1.0 / uScale);
    float line = 1.0 - smoothstep(w * 0.5, w * 0.5 + 0.9 / uScale, d);
    float a = line * uRim * (0.18 + 0.82 * lobe);
    vec3 rc = uRimColor;
    if (uMat == 0) rc = mix(uRimColor, refr, 0.3);
    if (uMat == 1) {
      // beach: warm amber rim that shifts a little through the spectrum around the edge
      rc = mix(uRimColor, uRimColor * thinFilm(0.1 + 0.15 * facing) * 1.6, 0.3);
      a = line * uRim * (0.6 + 0.4 * lobe);
    }
    OVER(rc, a);
  }

  if (uMat == 9) {
    // smoked: a dark pane is a weak mirror. A soft sky reflection falls from the top, the
    // light side of the bevel catches a long highlight, and the edge reads as a fine bright line.
    vec2 rq = q0 / max(hb, vec2(1.0));
    vec2 lp = rot2(-uGeo2[0].z) * uLight;
    float sky = smoothstep(1.0, -1.0, dot(rq, lp) * 0.7 + rq.y * 0.3);
    OVER(vec3(0.85, 0.88, 0.92), 0.008 + 0.035 * sky);
    float streak = exp(-pow(dot(rq, vec2(0.8, -0.6)) * 3.2 - 0.9, 2.0));
    OVER(vec3(1.0), streak * 0.06 * uRim);
  }
  if (uMat == 4 && band > 0.0) {
    // Facets: each plane catches the light by its own angle, edges are fine polished lines,
    // and one glint sits where facets meet on the lit side.
    float px = 1.0 / uScale;
    float aq = facet.x * (PI / 4.0) + uGeo2[0].z;
    vec2 fdir = vec2(cos(aq), sin(aq));
    float facing = dot(fdir, uLight);
    float tierK = facet.y < 0.5 ? 1.0 : 0.55;
    float jitter = 0.75 + 0.5 * hash12(facet.xy + uSeed);
    OVER(vec3(1.0), pow(max(facing, 0.0), 3.0) * 0.28 * tierK * jitter * uRim);
    OVER(vec3(0.0), pow(max(-facing, 0.0), 2.0) * 0.08 * tierK);
    // Polished facet edges: a dark core (light leaves the glass there) with a bright lip beside it
    float edge = 1.0 - smoothstep(0.0, 0.6 + px, facet.z);
    float lip = (1.0 - smoothstep(0.8, 1.6 + px, facet.z)) * (1.0 - edge);
    OVER(vec3(0.16, 0.17, 0.19), edge * (0.32 - 0.2 * max(facing, 0.0)) * uRim);
    OVER(vec3(1.0), lip * (0.3 + 0.4 * max(facing, 0.0)) * uRim);
    OVER(vec3(0.5, 0.52, 0.56), (facet.y < 0.5 ? 0.07 : 0.03) * (1.0 - max(facing, 0.0)) * smoothstep(0.4, 0.8, bgL));
    float glint = (1.0 - smoothstep(0.0, 3.0, facet.z)) * pow(max(facing, 0.0), 12.0);
    OVER(vec3(1.0), glint * 0.6 * uRim);
  }
  if (uMat == 3) {
    // Rib shading: valleys darken softly, a crisp seam where two lenses meet, and one
    // specular line per rib on the side that faces the light.
    float px = 1.0 / uScale;
    float pat = max(uPattern, 2.0);
    float ux = abs(ribU) * pat * 0.5;           // px from rib centre
    float toValley = pat * 0.5 - ux;            // px to the seam
    float inside = smoothstep(0.0, 2.0, d);
    OVER(vec3(0.0), (pow(abs(ribU), 5.0) * 0.16 + (1.0 - smoothstep(0.0, 0.6 + px, toValley)) * 0.22) * inside);
    float lx = mix(uLight.x, uLight.y, uRibAxis);
    float hl = 1.0 - smoothstep(0.0, pat * 0.07 + px, abs(ribU * pat * 0.5 - (-lx) * pat * 0.22));
    OVER(vec3(1.0), hl * 0.32 * uRim * inside);
    float hl2 = 1.0 - smoothstep(0.0, pat * 0.1 + px, abs(ribU * pat * 0.5 - lx * pat * 0.3));
    OVER(vec3(1.0), hl2 * 0.08 * uRim * inside);
  }

  // Specular: twin lobes on the bevel (strongest on the light side, weaker opposite)
  if (uSpec > 0.0 && uMat != 0) {
    float bw = uMat == 0 ? 0.6 + uBezel * 0.04 : uBezel * 0.3 + 1.0;
    float band = smoothstep(0.0, 0.35, edgeT) * (1.0 - smoothstep(0.0, bw, d - 0.4));
    float spec = pow(max(facing, 0.0), 8.0) + 0.6 * pow(max(-facing, 0.0), 8.0);
    float sp = spec * band * uSpec * uRim;
    // micro facets catch light too (droplets, flutes, crackle)
    if (uMat == 6 || uMat == 7 || uMat == 8) {
      vec3 Lv = normalize(vec3(uLight, 0.9));
      vec3 H = normalize(Lv + vec3(0.0, 0.0, 1.0));
      sp += pow(max(dot(n, H), 0.0), uMat == 6 ? 140.0 : uMat == 8 ? 400.0 : 60.0) * uSpec * (uMat == 6 ? 1.3 : uMat == 8 ? 0.12 : 0.5) * (1.0 - frostMask * 0.7);
    }
    OVER(uMat == 0 ? mix(vec3(1.0), refr, 0.25) : vec3(1.0), clamp(sp * (uMat == 0 ? 0.75 : 1.0), 0.0, 1.0));
  }

  if (uOutput == 2) {
    // Light layer for the DOM path: premultiplied over transparent, plus shadow outside
    // C is linear premultiplied: un-premultiply, encode to sRGB for the 2D canvas, re-premultiply
    vec3 lc = A > 1e-4 ? toGam(clamp(C / A, 0.0, 1.0)) : vec3(0.0);
    o = vec4(lc * A * cov, A * cov);
    return;
  }

  vec3 glass = refr * (1.0 - A) + C;
  if (uOutput == 3) {
    vec3 g = toGam(clamp(glass, 0.0, 1.0));
    g += (ign(gl_FragCoord.xy) + ign(gl_FragCoord.xy + vec2(37.0, 17.0)) - 1.0) / 255.0;
    float a = cov + shadowA * (1.0 - cov);
    o = vec4(g * cov, a);
    return;
  }
  vec3 outside = bg * (1.0 - shadowA);
  o = vec4(mix(outside, glass, cov), 1.0);
}`;
