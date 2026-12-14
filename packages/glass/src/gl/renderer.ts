import { VERT, FRAG_BG, FRAG_DOWN, FRAG_OUT, FRAG_GLASS, MAX_SHAPES, MAX_POLY } from './shaders';
import { materials, resolveParams, type GlassParams, type MaterialName } from '../materials';
import { viewBoxOf, type ShapeSpec } from '../core/sdf';
import { hexToLinear, mixOklab, srgbToLinear } from '../core/color';
import { blurField, pathSDF, textSDF } from '../core/path-sdf';

export interface GlassShapeInput {
  /** Centre in scene px. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Radians. */
  rotation?: number;
  /** Squash and stretch along local axes. */
  stretch?: [number, number];
  shape?: ShapeSpec;
}

export interface GlassLayer {
  material: MaterialName;
  params?: GlassParams;
  /** More than one shape = one liquid group, melted together with a smooth union. */
  shapes: GlassShapeInput[];
  /** Smooth-union radius in px for groups. */
  merge?: number;
  /** Light direction override (unit vector toward the light, y down). */
  lightDir?: [number, number];
}

export interface BackgroundInput {
  source?: TexImageSource | null;
  /** Where the source sits in scene px: x, y, w, h. */
  rect?: [number, number, number, number];
  fill?: string;
  /** Outside the source rect: clamp its edge pixels (default) or show the fill. */
  edge?: 'clamp' | 'fill';
  /** Visible part of the source in scene px when edge is fill. Defaults to rect. */
  clip?: [number, number, number, number];
  /** Bump to force a re-upload of a canvas or image source. Videos re-upload every frame. */
  version?: number;
}

export interface RenderOptions {
  /** Viewport size in scene px. */
  width: number;
  height: number;
  /** Scene px at the viewport's top-left. */
  origin?: [number, number];
  /** Output px per scene px. */
  scale?: number;
  background?: BackgroundInput;
  layers: GlassLayer[];
  time?: number;
  dither?: number;
  /** Draw the last layer straight to the canvas with transparency outside the glass (DOM use). */
  transparent?: boolean;
}

type Prog = { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };

interface Target {
  tex: WebGLTexture;
  w: number;
  h: number;
  levels: number;
}

const PROFILE_ID = { squircle: 0, circle: 1, chamfer: 2, lip: 3, concave: 4 } as const;

/** Liquid scales its bezel with size unless depth is set: thin on small pills, fuller on big lenses. */
export function bezelFor(layer: GlassLayer, depth: number): number {
  if (layer.material !== 'liquid' || layer.params?.depth !== undefined || !layer.shapes[0]) return depth;
  const s = layer.shapes[0];
  return Math.min(28, Math.max(10, 0.18 * Math.min(s.width, s.height) * 0.5));
}

let webgl2Support: boolean | undefined;
/** Whether WebGL2 is available. Probed once: each probe costs a context, and WebKit warns
 *  ("too many active WebGL contexts") when a page with many glass elements probes per element. */
export function hasWebGL2(): boolean {
  if (webgl2Support !== undefined) return webgl2Support;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    webgl2Support = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webgl2Support = false;
  }
  return webgl2Support;
}

/**
 * The glass renderer. One instance owns one WebGL2 context and can render any number of
 * glass layers over a background, at any resolution.
 */
export class GlassRenderer {
  readonly canvas: HTMLCanvasElement | OffscreenCanvas;
  readonly gl: WebGL2RenderingContext;
  private progs: Record<'bg' | 'down' | 'out' | 'glass', Prog>;
  private targets: [Target, Target] | null = null;
  private fbo: WebGLFramebuffer;
  private fbo2: WebGLFramebuffer;
  private bgTex: WebGLTexture;
  private bgSource: TexImageSource | null = null;
  private bgVersion = -1;
  private bgSrgbManual = 0;
  private sdfTex: WebGLTexture;
  private sdfKey = '';
  private floatTargets: boolean;
  private vao: WebGLVertexArrayObject;
  lost = false;

  constructor(canvas?: HTMLCanvasElement | OffscreenCanvas) {
    this.canvas = canvas ?? document.createElement('canvas');
    const gl = this.canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    this.floatTargets = !!gl.getExtension('EXT_color_buffer_float');
    this.floatLinear = !!gl.getExtension('OES_texture_float_linear');
    this.progs = {
      bg: this.program(FRAG_BG),
      down: this.program(FRAG_DOWN),
      out: this.program(FRAG_OUT),
      glass: this.program(FRAG_GLASS),
    };
    this.fbo = gl.createFramebuffer()!;
    this.fbo2 = gl.createFramebuffer()!;
    this.vao = gl.createVertexArray()!;
    this.bgTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.bgTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    this.texParams(gl.LINEAR, gl.LINEAR);
    this.sdfTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.sdfTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, 1, 1, 0, gl.RED, gl.FLOAT, new Float32Array([1]));
    this.texParams(gl.NEAREST, gl.NEAREST);
    if ('addEventListener' in this.canvas) {
      (this.canvas as HTMLCanvasElement).addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.lost = true;
      });
    }
  }

  private texParams(min: number, mag: number) {
    const gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private program(frag: string): Prog {
    const gl = this.gl;
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(s);
        throw new Error('glass shader: ' + log);
      }
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('glass link: ' + gl.getProgramInfoLog(p));
    const u: Prog['u'] = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i)!;
      const name = info.name.replace(/\[0\]$/, '');
      u[name] = gl.getUniformLocation(p, info.name);
    }
    return { p, u };
  }

  private makeTarget(w: number, h: number): Target {
    const gl = this.gl;
    const levels = Math.max(1, Math.min(9, Math.floor(Math.log2(Math.min(w, h))) - 1));
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, levels, this.floatTargets ? gl.RGBA16F : gl.SRGB8_ALPHA8, w, h);
    this.texParams(gl.LINEAR_MIPMAP_NEAREST, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, levels - 1);
    return { tex, w, h, levels };
  }

  private ensureTargets(w: number, h: number) {
    if (this.targets && this.targets[0].w === w && this.targets[0].h === h) return;
    if (this.targets) for (const t of this.targets) this.gl.deleteTexture(t.tex);
    this.targets = [this.makeTarget(w, h), this.makeTarget(w, h)];
  }

  private quad(prog: Prog, x0 = -1, y0 = -1, x1 = 1, y1 = 1) {
    const gl = this.gl;
    gl.uniform4f(prog.u.uQuad, x0, y0, x1, y1);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private uploadBackground(bg?: BackgroundInput) {
    const gl = this.gl;
    const src = bg?.source ?? null;
    if (!src) return false;
    const isVideo = typeof HTMLVideoElement !== 'undefined' && src instanceof HTMLVideoElement;
    if (src === this.bgSource && !isVideo && (bg?.version ?? 0) === this.bgVersion) return true;
    gl.bindTexture(gl.TEXTURE_2D, this.bgTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
      this.bgSrgbManual = 0;
    } catch {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
      this.bgSrgbManual = 1;
    }
    gl.generateMipmap(gl.TEXTURE_2D);
    this.texParams(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
    this.bgSource = src;
    this.bgVersion = bg?.version ?? 0;
    return true;
  }

  private buildMips(t: Target) {
    const gl = this.gl;
    const prog = this.progs.down;
    gl.useProgram(prog.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.uniform1i(prog.u.uTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    for (let lev = 1; lev < t.levels; lev++) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, lev - 1);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, lev - 1);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, lev);
      gl.viewport(0, 0, Math.max(1, t.w >> lev), Math.max(1, t.h >> lev));
      this.quad(prog);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, t.levels - 1);
  }

  /** Deepest interior distance of the current path/text SDF, as a fraction of its width. */
  private sdfMaxIn = 0;
  /** R32F can be filtered: the SDF keeps full precision (half floats step the normals on big type). */
  private floatLinear = false;

  private setPathSdf(shape: ShapeSpec, w: number, h: number, scale = 1) {
    // Texels match output px (up to 2048) so big or high-DPR shapes keep a clean edge.
    // The field is size-independent (normalised by width), so only the resolution bucket and
    // aspect ratio force a rebuild: shapes can scale every frame without re-rasterising.
    const res = Math.min(2048, Math.max(256, 2 ** Math.ceil(Math.log2(Math.max(1, w * scale)))));
    const key = `${shape.kind}|${shape.path ?? shape.text}|${shape.viewBox ?? shape.font}|${(h / w).toFixed(3)}|${res}|${shape.kind === 'path' && !shape.viewBox ? `${w}x${h}` : ''}`;
    if (key === this.sdfKey) return;
    const gl = this.gl;
    const tw = res;
    const th = Math.max(16, Math.round((res * h) / w));
    const sdf = shape.kind === 'text' ? textSDF(shape.text ?? '', shape.font, tw, th) : pathSDF(shape.path ?? '', viewBoxOf(shape, w, h), tw, th);
    let minD = 0;
    for (let i = 0; i < sdf.length; i++) { sdf[i] /= tw; if (sdf[i] < minD) minD = sdf[i]; } // normalised by width
    this.sdfMaxIn = -minD; // half the thickest stroke, as a fraction of the shape width
    if (shape.kind === 'text') {
      // Blur the field by about 0.15 of the half-stroke: joins and corners round off and the
      // medial axis loses its crease, so each stroke reads as one smooth tube
      const sigma = 0.15 * this.sdfMaxIn * tw;
      const r = Math.max(1, Math.round(Math.sqrt((sigma * sigma) / 1.0 + 0.25) - 0.5));
      blurField(sdf, tw, th, r, 3);
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.sdfTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, this.floatLinear ? gl.R32F : gl.R16F, tw, th, 0, gl.RED, gl.FLOAT, sdf); // R16F always filters
    this.texParams(gl.LINEAR, gl.LINEAR);
    this.sdfKey = key;
  }

  /** Sets every uniform for one glass layer. */
  private setLayerUniforms(prog: Prog, layer: GlassLayer, time: number, tone: number | null, scale = 1) {
    const gl = this.gl;
    const u = prog.u;
    const def = materials[layer.material] ?? materials.liquid;
    const P = resolveParams(layer.material, layer.params);
    const L = def.look;
    const shapes = layer.shapes.slice(0, MAX_SHAPES);
    const geo = new Float32Array(MAX_SHAPES * 4);
    const geo2 = new Float32Array(MAX_SHAPES * 4);
    const stretch = new Float32Array(MAX_SHAPES * 2).fill(1);
    const poly = new Float32Array(MAX_POLY * 2);
    const range = new Int32Array(MAX_SHAPES * 2);
    let pc = 0;
    shapes.forEach((s, i) => {
      const spec: ShapeSpec = s.shape ?? { kind: 'rect', radius: Math.min(s.width, s.height) * 0.25, smooth: 3 };
      geo.set([s.x, s.y, s.width / 2, s.height / 2], i * 4);
      let kind = 0;
      let radius = spec.radius ?? 24;
      let n = spec.smooth ?? 2;
      if (spec.kind === 'circle') kind = 1;
      else if (spec.kind === 'pill') { kind = 0; radius = Math.min(s.width, s.height) / 2; n = 2; }
      else if (spec.kind === 'polygon') {
        kind = 2;
        radius = spec.rounding ?? 0;
        const pts = spec.points ?? [];
        const count = Math.min(pts.length, MAX_POLY - pc);
        for (let k = 0; k < count; k++) poly.set(pts[k], (pc + k) * 2);
        range.set([pc, count], i * 2);
        pc += count;
      } else if (spec.kind === 'path' || spec.kind === 'text') {
        kind = spec.kind === 'text' ? 4 : 3; // both sample the SDF texture; 4 marks glass type
        this.setPathSdf(spec, s.width, s.height, scale);
      }
      geo2.set([radius, n, s.rotation ?? 0, kind], i * 4);
      if (s.stretch) stretch.set(s.stretch, i * 2);
    });
    gl.uniform1i(u.uCount, shapes.length);
    gl.uniform4fv(u.uGeo, geo);
    gl.uniform4fv(u.uGeo2, geo2);
    gl.uniform2fv(u.uStretch, stretch);
    gl.uniform2fv(u.uPoly, poly);
    gl.uniform2iv(u.uPolyRange, range);
    gl.uniform1f(u.uMergeK, shapes.length > 1 ? layer.merge ?? 28 : 0);

    gl.uniform1i(u.uMat, L.id);
    gl.uniform1f(u.uRibAxis, L.ribAxis ?? 0);
    const typeLayer = layer.material === 'liquid' && layer.shapes[0]?.shape?.kind === 'text';
    // glass type is a round tube: a circular cross-section across the whole stroke
    gl.uniform1i(u.uProfile, typeLayer ? 1 : PROFILE_ID[L.profile]);
    const tint = Array.isArray(P.tint) ? P.tint : [P.tint, P.tint];
    // Oklab-interpolated stops collapse to two linear endpoints; the shader smoothsteps between.
    const a = mixOklab(tint[0], tint[1], 0);
    const b = mixOklab(tint[0], tint[1], 1);
    gl.uniform3f(u.uTintA, srgbToLinear(a[0]), srgbToLinear(a[1]), srgbToLinear(a[2]));
    gl.uniform3f(u.uTintB, srgbToLinear(b[0]), srgbToLinear(b[1]), srgbToLinear(b[2]));
    gl.uniform1f(u.uTintAmt, P.tintAmount);
    const ta = ((P.light - 180) * Math.PI) / 180;
    gl.uniform2f(u.uTintDir, Math.cos(ta), Math.sin(ta));
    gl.uniform1f(u.uFrost, P.frost);
    let depth = bezelFor(layer, P.depth);
    let refraction = P.refraction;
    const s0 = layer.shapes[0];
    if (layer.material === 'liquid' && s0?.shape?.kind === 'text') {
      // Glass numerals are tubes: the bezel spans the whole half-stroke, so the background bends
      // across the full width of every stroke, and the lens is a little stronger.
      if (layer.params?.depth === undefined) depth = Math.max(4, this.sdfMaxIn * s0.width);
      if (layer.params?.refraction === undefined) refraction = 1.2;
    }
    gl.uniform1f(u.uRefract, refraction);
    gl.uniform1f(u.uBezel, depth);
    const isType = layer.material === 'liquid' && s0?.shape?.kind === 'text';
    gl.uniform1f(u.uThick, isType ? depth * 0.6 : L.thickness * (depth / def.defaults.depth) ** 0.5);
    gl.uniform1f(u.uGap, L.gap);
    gl.uniform1f(u.uIor, L.ior);
    gl.uniform1f(u.uDisp, P.dispersion);
    gl.uniform1f(u.uRim, P.rim);
    gl.uniform1f(u.uRimWidth, L.rimWidth);
    gl.uniform3fv(u.uRimColor, hexToLinear(L.rimColor));
    gl.uniform1f(u.uSpec, L.specular);
    gl.uniform1f(u.uFresnel, L.fresnel);
    gl.uniform1f(u.uSpecks, P.specks);
    gl.uniform1f(u.uZoom, P.zoom);
    gl.uniform1f(u.uSat, P.saturation);
    gl.uniform1f(u.uBright, L.brightness);
    gl.uniform1f(u.uMilk, L.milk);
    gl.uniform1f(u.uGrain, L.grain);
    gl.uniform1f(u.uShadow, P.shadow);
    gl.uniform1f(u.uEdgeDark, L.edgeDark);
    gl.uniform1f(u.uPattern, P.scale);
    gl.uniform1f(u.uSeed, P.seed);
    gl.uniform1f(u.uTone, tone ?? (P.tone === 'light' ? 0 : P.tone === 'dark' ? 1 : -1));
    const la = (P.light * Math.PI) / 180;
    const ld = layer.lightDir ?? [Math.cos(la), Math.sin(la)];
    gl.uniform2f(u.uLight, ld[0], ld[1]);
    gl.uniform1f(u.uTime, time);
  }

  /** Bounding box of a layer in scene px, including room for the shadow. */
  static layerBounds(layer: GlassLayer, margin = 48): [number, number, number, number] {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of layer.shapes) {
      const st = s.stretch ?? [1, 1];
      const r = Math.hypot(s.width / 2, s.height / 2) * Math.max(st[0], st[1]);
      const c = Math.abs(Math.cos(s.rotation ?? 0));
      const sn = Math.abs(Math.sin(s.rotation ?? 0));
      const hw = Math.min(r, ((s.width / 2) * c + (s.height / 2) * sn) * Math.max(st[0], st[1]));
      const hh = Math.min(r, ((s.width / 2) * sn + (s.height / 2) * c) * Math.max(st[0], st[1]));
      x0 = Math.min(x0, s.x - hw); x1 = Math.max(x1, s.x + hw);
      y0 = Math.min(y0, s.y - hh); y1 = Math.max(y1, s.y + hh);
    }
    const m = margin + (layer.merge ?? 0);
    return [x0 - m, y0 - m, x1 + m, y1 + m];
  }

  /** Render the full composite into this renderer's canvas. */
  render(o: RenderOptions): void {
    const gl = this.gl;
    this.baked = false;
    const scale = o.scale ?? 1;
    const W = Math.max(1, Math.round(o.width * scale));
    const H = Math.max(1, Math.round(o.height * scale));
    const origin = o.origin ?? [0, 0];
    if (this.canvas.width !== W) this.canvas.width = W;
    if (this.canvas.height !== H) this.canvas.height = H;
    this.ensureTargets(W, H);
    let [A, B] = this.targets!;
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);

    // 1. background
    const has = this.uploadBackground(o.background);
    const bgp = this.progs.bg;
    gl.useProgram(bgp.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, A.tex, 0);
    gl.viewport(0, 0, W, H);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.bgTex);
    gl.uniform1i(bgp.u.uTex, 0);
    gl.uniform1i(bgp.u.uHasTex, has ? 1 : 0);
    gl.uniform1i(bgp.u.uSrgbTex, this.bgSrgbManual);
    gl.uniform2f(bgp.u.uRes, W, H);
    gl.uniform2f(bgp.u.uOrigin, origin[0], origin[1]);
    gl.uniform1f(bgp.u.uScale, scale);
    const rect = o.background?.rect ?? [origin[0], origin[1], o.width, o.height];
    gl.uniform4f(bgp.u.uBgRect, rect[0], rect[1], rect[2], rect[3]);
    gl.uniform3fv(bgp.u.uFill, hexToLinear(o.background?.fill ?? '#ffffff'));
    gl.uniform1i(bgp.u.uEdge, o.background?.edge === 'fill' ? 1 : 0);
    const clip = o.background?.clip ?? rect;
    gl.uniform4f(bgp.u.uBgClip, clip[0], clip[1], clip[2], clip[3]);
    this.quad(bgp);

    // 2. glass layers in z order, each one refracting everything below it
    const layers = o.layers.filter((l) => l.shapes.length);
    for (let li = 0; li < layers.length; li++) {
      const layer = layers[li];
      this.buildMips(A);
      const direct = !!o.transparent && li === layers.length - 1;
      if (direct) {
        this.drawGlass(layer, A, W, H, origin, scale, o.time ?? 0, null, 3, true);
        this.targets = [A, B];
        return;
      }
      // copy A -> B, then draw the glass into B
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, A.tex, 0);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fbo2);
      gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, B.tex, 0);
      gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo2);
      this.drawGlass(layer, A, W, H, origin, scale, o.time ?? 0, null, 0, false);
      [A, B] = [B, A];
    }
    this.targets = [A, B];

    // 3. output
    const op = this.progs.out;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.useProgram(op.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, A.tex);
    gl.uniform1i(op.u.uTex, 0);
    gl.uniform4f(op.u.uSrcRect, 0, 0, 1, 1);
    gl.uniform1f(op.u.uDither, o.dither ?? 1);
    this.quad(op);
  }

  private drawGlass(layer: GlassLayer, A: Target, W: number, H: number, origin: [number, number], scale: number, time: number, tone: number | null, output: number, toCanvas: boolean) {
    const gl = this.gl;
    if (toCanvas) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.clearColor(0, 0, 0, 0);
      gl.viewport(0, 0, W, H);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.viewport(0, 0, W, H);
    const prog = this.progs.glass;
    gl.useProgram(prog.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, A.tex);
    gl.uniform1i(prog.u.uScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.sdfTex);
    gl.uniform1i(prog.u.uSdfTex, 1);
    gl.uniform1i(prog.u.uMaxLod, A.levels - 1);
    gl.uniform2f(prog.u.uRes, W, H);
    gl.uniform2f(prog.u.uOrigin, origin[0], origin[1]);
    gl.uniform1f(prog.u.uScale, scale);
    gl.uniform1i(prog.u.uOutput, output);
    gl.uniform1f(prog.u.uDispScale, 1);
    gl.uniform1i(prog.u.uBezelOnly, 0);
    this.setLayerUniforms(prog, layer, time, tone, scale);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.sdfTex);
    const [bx0, by0, bx1, by1] = GlassRenderer.layerBounds(layer);
    const toClipX = (x: number) => (((x - origin[0]) * scale) / W) * 2 - 1;
    const toClipY = (y: number) => 1 - (((y - origin[1]) * scale) / H) * 2;
    const cx0 = Math.max(-1, toClipX(bx0));
    const cx1 = Math.min(1, toClipX(bx1));
    const cy0 = Math.max(-1, toClipY(by1));
    const cy1 = Math.min(1, toClipY(by0));
    if (cx1 > cx0 && cy1 > cy0) this.quad(prog, cx0, cy0, cx1, cy1);
  }

  /**
   * Bake maps for the DOM path. Draws into this renderer's canvas at w x h (scene px * scale):
   * mode 'displacement' -> RG displacement (128 neutral, dispScale px), B frost mask;
   * mode 'light' -> premultiplied light layer (tint, milk, rim, specular, specks, shadow).
   */
  /** Where the last bake sits in the canvas, as [x, y, width, height] with y down. */
  lastBake: [number, number, number, number] = [0, 0, 1, 1];
  private baked = false;

  bake(layer: GlassLayer, o: { width: number; height: number; origin?: [number, number]; scale?: number; mode: 'displacement' | 'light' | 'coverage'; dispScale?: number; tone?: number; time?: number; bezelOnly?: boolean }): void {
    const gl = this.gl;
    const scale = o.scale ?? 1;
    const W = Math.max(1, Math.round(o.width * scale));
    const H = Math.max(1, Math.round(o.height * scale));
    // Bakes run for many sizes in a row, so the canvas only grows and each bake fills its
    // bottom-left corner (see lastBake); resizing per glass reallocated the drawing buffer each time
    const up = (v: number) => Math.ceil(v / 128) * 128;
    if (this.canvas.width < W) this.canvas.width = up(W);
    if (this.canvas.height < H) this.canvas.height = up(H);
    this.lastBake = [0, this.canvas.height - H, W, H];
    this.baked = true;
    // The bake does not read the scene, so any target serves as the bound texture
    if (!this.targets) this.ensureTargets(4, 4);
    const [A] = this.targets!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const prog = this.progs.glass;
    gl.useProgram(prog.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, A.tex);
    gl.uniform1i(prog.u.uScene, 0);
    gl.uniform1i(prog.u.uMaxLod, A.levels - 1);
    gl.uniform2f(prog.u.uRes, W, H);
    const origin = o.origin ?? [0, 0];
    gl.uniform2f(prog.u.uOrigin, origin[0], origin[1]);
    gl.uniform1f(prog.u.uScale, scale);
    gl.uniform1i(prog.u.uOutput, o.mode === 'displacement' ? 1 : o.mode === 'coverage' ? 4 : 2);
    gl.uniform1f(prog.u.uDispScale, o.dispScale ?? 64);
    gl.uniform1i(prog.u.uBezelOnly, o.bezelOnly ? 1 : 0);
    this.setLayerUniforms(prog, layer, o.time ?? 0, o.tone ?? 0, scale);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.sdfTex);
    gl.uniform1i(prog.u.uSdfTex, 1);
    this.quad(prog);
  }

  /** Read back RGBA pixels of the last bake, or of the whole canvas after a render (y down). */
  readPixels(): Uint8Array {
    const gl = this.gl;
    const W = this.baked ? this.lastBake[2] : this.canvas.width;
    const H = this.baked ? this.lastBake[3] : this.canvas.height;
    const buf = new Uint8Array(W * H * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    const row = W * 4;
    const tmp = new Uint8Array(row);
    for (let y = 0; y < H >> 1; y++) {
      const a = y * row;
      const b = (H - 1 - y) * row;
      tmp.set(buf.subarray(a, a + row));
      buf.copyWithin(a, b, b + row);
      buf.set(tmp, b);
    }
    return buf;
  }

  dispose() {
    const gl = this.gl;
    if (this.targets) for (const t of this.targets) gl.deleteTexture(t.tex);
    gl.deleteTexture(this.bgTex);
    gl.deleteTexture(this.sdfTex);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

let shared: GlassRenderer | null = null;
/** One renderer shared by every DOM glass on the page. */
export function sharedRenderer(): GlassRenderer | null {
  if (shared && !shared.lost) return shared;
  try {
    shared = new GlassRenderer();
  } catch {
    shared = null;
  }
  return shared;
}
