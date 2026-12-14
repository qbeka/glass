import { materials, resolveParams, type GlassParams, type MaterialName, type ResolvedParams } from '../materials';
import { bezelFor, sharedRenderer, hasWebGL2, type GlassLayer } from '../gl/renderer';
import { shapeOutline } from '../core/dispmap';
import { generateShard } from '../core/shard';
import { sdShape, smin as sminD, viewBoxOf, type ShapeSpec } from '../core/sdf';
import { pickRenderer, type RendererKind } from './support';
import { Elastic, prefersReducedMotion } from './motion';
import { pngUrl } from './encode';

export type ShapeOption = 'rect' | 'pill' | 'circle' | 'shard' | ShapeSpec;
export type GlassSource = HTMLImageElement | HTMLCanvasElement | HTMLVideoElement;
/** Look and behaviour options without the material, shape and source. */
export type GlassStyle = Omit<GlassOptions, 'material' | 'shape' | 'source'>;

export interface GlassOptions extends GlassParams {
  material?: MaterialName;
  shape?: ShapeOption;
  /** Corner radius for rect. Defaults to the element's border-radius or 24. */
  radius?: number;
  /** auto picks svg (Chromium, live DOM), webgl (when a source is given) or css. */
  renderer?: RendererKind | 'auto';
  /** An image, canvas or video behind the glass. Enables the WebGL path in every browser. */
  source?: GlassSource | null;
  /** Spring scale on press. */
  interactive?: boolean;
  /** Drag the element around with squash and stretch. */
  draggable?: boolean;
  /** Specular highlights follow the pointer. */
  followPointer?: boolean;
  /** Called after each drag move with the element's offset. */
  onMove?: (x: number, y: number) => void;
  /**
   * Several pieces of glass drawn as one, in element px from its top-left corner. Pieces closer
   * than `merge` px melt together like liquid. GlassContainer fills this from its children.
   */
  shapes?: GlassPiece[];
  /** How far apart pieces start to merge, in px. Default 28. */
  merge?: number;
}

export interface GlassPiece {
  x: number;
  y: number;
  width: number;
  height: number;
  shape?: 'rect' | 'pill' | 'circle';
  radius?: number;
}

/** Every key createGlass reads. The React component sends the rest to the DOM element. */
export const GLASS_OPTION_KEYS = [
  'material', 'variant', 'shape', 'radius', 'renderer', 'source', 'interactive', 'draggable', 'followPointer', 'onMove', 'shapes', 'merge',
  'tint', 'tintAmount', 'frost', 'refraction', 'depth', 'dispersion', 'rim', 'specks', 'light', 'zoom', 'saturation', 'shadow', 'scale', 'seed', 'tone',
] as const satisfies readonly (keyof GlassOptions)[];

export interface GlassHandle {
  readonly renderer: RendererKind;
  update(o: Partial<GlassOptions>): void;
  refresh(): void;
  destroy(): void;
}

let uid = 0;

/** The page's own background colour as hex, for whatever lies outside a WebGL source. */
function pageFill(): string {
  for (const el of [document.body, document.documentElement]) {
    const m = getComputedStyle(el).backgroundColor.match(/rgba?\(([^)]+)\)/);
    if (!m) continue;
    const [r, g, b, a = '1'] = m[1].split(/[ ,/]+/).filter(Boolean);
    if (parseFloat(a) > 0.5) return '#' + [r, g, b].map((v) => Math.round(+v).toString(16).padStart(2, '0')).join('');
  }
  return '#ffffff';
}
let svgHost: SVGSVGElement | null = null;
const live = new Set<GlassInstance>();
let rafId = 0;
let lastT = 0;
let pointer: [number, number] | null = null;

/**
 * Glass on a button or link must not show the browser's own button: no grey fill (which a clear
 * lens would then magnify), no border, no padding, no system font. The rules sit in an author
 * stylesheet behind :where(), so they beat the UA styles but any class or inline style wins.
 */
let resetInjected = false;
export function ensureControlReset() {
  if (resetInjected || typeof document === 'undefined') return;
  resetInjected = true;
  const st = document.createElement('style');
  st.dataset.glassReset = '';
  st.textContent = `:where([data-glass]) { color: var(--glass-fg, inherit); }
:where(button[data-glass], a[data-glass], input[type=button][data-glass], input[type=submit][data-glass], [role=button][data-glass]) {
  -webkit-appearance: none; appearance: none; background: transparent; border: 0; border-radius: 0; margin: 0; padding: 0;
  font: inherit; letter-spacing: inherit; color: var(--glass-fg, inherit); text-decoration: none; cursor: pointer;
  display: inline-grid; place-items: center; -webkit-tap-highlight-color: transparent;
}
:where(button[data-glass], a[data-glass], [role=button][data-glass]):focus-visible { outline: 2px solid var(--glass-fg, #1a1a1a); outline-offset: 3px; }`;
  document.head.prepend(st);
}

function ensureSvgHost(): SVGSVGElement {
  if (svgHost && svgHost.isConnected) return svgHost;
  svgHost = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svgHost.setAttribute('aria-hidden', 'true');
  svgHost.setAttribute('width', '0');
  svgHost.setAttribute('height', '0');
  svgHost.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
  document.body.appendChild(svgHost);
  return svgHost;
}

function onPointer(e: PointerEvent) {
  pointer = [e.clientX, e.clientY];
  for (const g of live) if (g.opts.followPointer !== false) g.pointerDirty = true;
  schedule();
}
function onScroll() {
  for (const g of live) g.scrolled();
  schedule();
}

/**
 * Reads the backdrop again for every glass with `tone: 'auto'`. Scrolling, resizing and images
 * loading already do this; call it after you swap what sits behind the glass, such as a new
 * background image.
 */
export function retone() {
  for (const g of live) g.scrolled();
  schedule();
}

function schedule() {
  if (rafId) return;
  rafId = requestAnimationFrame(tick);
}

/** Milliseconds per frame the pointer-following light may spend before the rest wait a frame; small enough to leave room in a 120 Hz frame. */
const LIGHT_BUDGET = 3;
/** Milliseconds per frame for baking refraction maps. */
const MAPS_BUDGET = 4;
/** New filters per frame: each one decodes its map images while rasterising, off the main thread
 * but inside the frame, so a material switch across a page of glass spreads over a few frames. */
const FILTERS_PER_FRAME = 4;
const filterQueue: (() => void)[] = [];

/** Baked refraction maps by everything that shapes them, so equal glass and a material switched back reuse them. */
const mapCache = new Map<string, [string, string]>();
const maskCache = new Map<string, string>();
const pieceMasks = new Map<string, string>();
function remember<T>(m: Map<string, T>, k: string, v: T) {
  // Evicted blob urls stay valid, since a filter or its fading copy may still point at one
  if (m.size > 120) m.delete(m.keys().next().value!);
  m.set(k, v);
}


function tick(t: number) {
  rafId = 0;
  const start = performance.now();
  const dt = lastT ? (t - lastT) / 1000 : 1 / 60;
  lastT = t;
  let again = false;
  for (const g of live) again = g.frame(dt) || again;
  for (let n = 0; n < FILTERS_PER_FRAME && filterQueue.length; n++) filterQueue.shift()!();
  if (filterQueue.length) again = true;
  // Refraction maps (on mount, resize or a material change) also go nearest first within a
  // budget; glass in view comes before glass off screen, and the first always bakes
  const maps = [...live].filter((g) => g.wantsMaps());
  if (maps.length) {
    maps.sort((a, b) => Number(b.onScreen()) - Number(a.onScreen()));
    let baked = 0;
    for (const g of maps) {
      if (baked && (performance.now() - start > MAPS_BUDGET || baked >= FILTERS_PER_FRAME)) {
        again = true;
        break;
      }
      g.bakeNow();
      baked++;
    }
  }
  // Light that follows the pointer is redrawn nearest first within a budget, so a page of glass
  // never holds up a frame; reads happen together here, after every write above
  const pending: [GlassInstance, DOMRect, number][] = [];
  for (const g of live) {
    if (!g.wantsLight()) continue;
    const r = g.el.getBoundingClientRect();
    const d = pointer ? Math.hypot(pointer[0] - (r.left + r.width / 2), pointer[1] - (r.top + r.height / 2)) : 0;
    pending.push([g, r, d]);
  }
  pending.sort((a, b) => a[2] - b[2]);
  let drawn = 0;
  for (const [g, r] of pending) {
    if (drawn && performance.now() - start > LIGHT_BUDGET) {
      again = true;
      break;
    }
    if (g.paintLight(r)) drawn++;
  }
  if (again) schedule();
  else lastT = 0;
}

function pieceSpec(q: GlassPiece): ShapeSpec {
  return q.shape === 'circle' ? { kind: 'circle' } : q.shape === 'rect' ? { kind: 'rect', radius: q.radius ?? 12, smooth: 2 } : { kind: 'pill' };
}

/** Mean relative luminance of the part of an <img> (object-fit: cover, centred) under rect. */
/** Elements painted under `el` that overlap `r`, for when it is off screen: overlapping images
 * earlier in the document (topmost first), then its ancestors. */
function underneath(el: HTMLElement, r: DOMRect): Element[] {
  const hit = (b: DOMRect) => b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom;
  const imgs = Array.from(document.images).filter((i) => !el.contains(i) && i.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING && hit(i.getBoundingClientRect()));
  const out: Element[] = imgs.reverse();
  for (let a = el.parentElement; a; a = a.parentElement) out.push(a);
  return out;
}

const bgImages = new Map<string, HTMLImageElement>();
function bgImage(url: string, onLoad: () => void): HTMLImageElement {
  let img = bgImages.get(url);
  if (!img) {
    img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    bgImages.set(url, img);
  }
  if (!img.complete) img.addEventListener('load', onLoad, { once: true });
  return img;
}

function imageLumaUnder(img: HTMLImageElement, ir: DOMRect, fit: string, rect: DOMRect): number | null {
  if (!img.complete || !img.naturalWidth) return null;
  const sc = fit === 'cover' ? Math.max(ir.width / img.naturalWidth, ir.height / img.naturalHeight) : fit === 'contain' ? Math.min(ir.width / img.naturalWidth, ir.height / img.naturalHeight) : 0;
  const sx = sc ? sc : ir.width / img.naturalWidth;
  const sy = sc ? sc : ir.height / img.naturalHeight;
  const ox = ir.left + (ir.width - img.naturalWidth * sx) / 2;
  const oy = ir.top + (ir.height - img.naturalHeight * sy) / 2;
  const x0 = Math.max(0, (rect.left - ox) / sx), y0 = Math.max(0, (rect.top - oy) / sy);
  const x1 = Math.min(img.naturalWidth, (rect.right - ox) / sx), y1 = Math.min(img.naturalHeight, (rect.bottom - oy) / sy);
  if (x1 - x0 < 1 || y1 - y0 < 1) return null;
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 8;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, x0, y0, x1 - x0, y1 - y0, 0, 0, 8, 8);
    const d = g.getImageData(0, 0, 8, 8).data;
    const lin = (v: number) => { const c2 = v / 255; return c2 <= 0.04045 ? c2 / 12.92 : ((c2 + 0.055) / 1.055) ** 2.4; };
    let L = 0;
    for (let i2 = 0; i2 < d.length; i2 += 4) L += 0.2126 * lin(d[i2]) + 0.7152 * lin(d[i2 + 1]) + 0.0722 * lin(d[i2 + 2]);
    return L / 64;
  } catch {
    return null; // cross-origin image without CORS
  }
}

function luminanceOfColor(c: string): number | null {
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const [r, g, b, a = '1'] = m[1].split(/[\s,/]+/).filter(Boolean);
  if (parseFloat(a) < 0.5) return null;
  const lin = (v: string) => {
    const x = parseFloat(v) / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Rough luminance of a CSS gradient: the mean of its colour stops, or null when it has none. */
function luminanceOfGradient(bg: string): number | null {
  if (!bg.includes('gradient(')) return null;
  const stops = bg.match(/rgba?\([^)]+\)/g);
  if (!stops) return null;
  const ls = stops.map((c) => luminanceOfColor(c.replace(/,\s*0?\.\d+\)$/, ')'))).filter((v): v is number => v !== null);
  return ls.length ? ls.reduce((a, b) => a + b, 0) / ls.length : null;
}

class GlassInstance implements GlassHandle {
  renderer: RendererKind;
  opts: GlassOptions;
  private layerBox: HTMLDivElement;
  private backdrop: HTMLDivElement | null = null;
  /** CSS clip for the backdrop (css renderer only). The svg renderer clips inside the filter
   *  instead: in Chromium a backdrop-filter plus clip-path inside a rounded overflow clip paints
   *  the filtered rectangle unclipped (square plates behind tab bars), and a clip-path on a
   *  wrapper makes it a backdrop root, so the child sees nothing. */
  private clipCss = '';
  private piecesUrl = '';
  private tintEl: HTMLDivElement | null = null;
  /** Evens out legibility where the glass spans light and dark content. */
  private scrimEl: HTMLDivElement | null = null;
  private bm = 0;
  private lumas: number[] = [];
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private filter: SVGFilterElement | null = null;
  private filterId = `glass-${++uid}`;
  private clipEl: SVGClipPathElement | null = null;
  private ro: ResizeObserver;
  private w = 0;
  private h = 0;
  private margin = 48;
  private mapsDirty = true;
  lightDirty = true;
  /** The pointer moved; the light is redrawn only if its direction changed enough to see. */
  pointerDirty = false;
  private lastDir: [number, number] | null = null;
  private visible = true;
  private io: IntersectionObserver | null = null;
  private compositeDirty = true;
  private mapGen = 0;
  private shownGen = 0;
  private tone = 0;
  private elastic: Elastic;
  private drag: { id: number; sx: number; sy: number; ox: number; oy: number; lx: number; ly: number; lt: number } | null = null;
  private offset: [number, number] = [0, 0];
  private prevStyle: { position: string; isolation: string; transform: string };
  private shardSpec: ShapeSpec | null = null;
  private cleanup: (() => void)[] = [];

  constructor(public el: HTMLElement, o: GlassOptions) {
    this.opts = { ...o };
    this.renderer = pickRenderer(o.renderer ?? 'auto', !!o.source, hasWebGL2());
    const cs = getComputedStyle(el);
    this.prevStyle = { position: el.style.position, isolation: el.style.isolation, transform: el.style.transform };
    if (cs.position === 'static') el.style.position = 'relative';
    el.style.isolation = 'isolate';
    el.dataset.glass = this.renderer;
    ensureControlReset();

    this.layerBox = document.createElement('div');
    this.layerBox.setAttribute('aria-hidden', 'true');
    this.layerBox.style.cssText = 'position:absolute;inset:0;z-index:-1;pointer-events:none;';
    if (this.renderer !== 'webgl') {
      this.backdrop = document.createElement('div');
      this.backdrop.dataset.glassBackdrop = '';
      this.backdrop.style.cssText = 'position:absolute;inset:0;';
      this.layerBox.appendChild(this.backdrop);
      this.tintEl = document.createElement('div');
      this.tintEl.style.cssText = 'position:absolute;inset:0;mix-blend-mode:multiply;display:none;';
      this.layerBox.appendChild(this.tintEl);
      this.scrimEl = document.createElement('div');
      this.scrimEl.style.cssText = 'position:absolute;inset:0;';
      this.layerBox.appendChild(this.scrimEl);
    }
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'position:absolute;';
    this.layerBox.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
    el.prepend(this.layerBox);

    const P = resolveParams(o.material ?? 'liquid', o);
    this.elastic = new Elastic(o.material === 'liquid' || !o.material ? 1.1 : 1.03);
    this.margin = Math.ceil(24 + P.depth * 0.6 + 30 * P.shadow);

    this.ro = new ResizeObserver(() => this.measure());
    this.ro.observe(el);
    // Off-screen glass skips its light until it scrolls back into view
    if (typeof IntersectionObserver !== 'undefined') {
      this.io = new IntersectionObserver((es) => {
        this.visible = es[es.length - 1].isIntersecting;
        if (this.visible) schedule();
      }, { rootMargin: '120px' });
      this.io.observe(el);
    }
    this.measure();
    this.bindPointer();
    if (live.size === 0) {
      window.addEventListener('pointermove', onPointer, { passive: true });
      window.addEventListener('scroll', onScroll, { passive: true, capture: true });
      window.addEventListener('resize', onScroll, { passive: true });
    }
    live.add(this);
    schedule();
  }

  private get material(): MaterialName {
    return this.opts.material ?? 'liquid';
  }

  private pieces(): GlassPiece[] | null {
    const p = this.opts.shapes;
    return p && p.length ? p : null;
  }

  /** Coverage of the merged pieces, from the same smooth-union SDF the shader uses. */
  /** The tint and scrim (and the css renderer's backdrop) follow merged pieces through a mask image. */
  private maskLayers(url: string) {
    for (const box of [this.renderer === 'css' ? this.backdrop : null, this.tintEl, this.scrimEl]) {
      if (!box) continue;
      box.style.maskImage = url ? `url(${url})` : '';
      box.style.maskSize = '100% 100%';
    }
  }

  /** Coverage of the merged pieces at 2x, drawn by the shader's own smooth union. */
  private piecesCanvas(W: number, H: number, BM: number): HTMLCanvasElement | null {
    const R = sharedRenderer();
    const ps = this.pieces();
    if (!R || !ps) return null;
    const layer: GlassLayer = { ...this.layer(0, 0, null), merge: this.opts.merge ?? 28 };
    layer.shapes = ps.map((q) => ({ x: q.x + q.width / 2, y: q.y + q.height / 2, width: q.width, height: q.height, shape: pieceSpec(q) }));
    R.bake(layer, { width: W, height: H, origin: [-BM, -BM], scale: 2, mode: 'coverage' });
    const [sx, sy, sw, sh] = R.lastBake;
    const c = document.createElement('canvas');
    c.width = sw;
    c.height = sh;
    c.getContext('2d')!.drawImage(R.canvas as HTMLCanvasElement, sx, sy, sw, sh, 0, 0, sw, sh);
    return c;
  }

  private shapeSpec(): ShapeSpec {
    const s = this.opts.shape ?? 'rect';
    if (typeof s === 'object') return s;
    if (s === 'pill') return { kind: 'pill' };
    if (s === 'circle') return { kind: 'circle' };
    if (s === 'shard') {
      if (!this.shardSpec) this.shardSpec = generateShard({ width: this.w, height: this.h, seed: this.opts.seed ?? 1 });
      return this.shardSpec;
    }
    let r = this.opts.radius;
    if (r === undefined) {
      const br = parseFloat(getComputedStyle(this.el).borderTopLeftRadius);
      r = Number.isFinite(br) && br > 0 ? br : 24;
    }
    return { kind: 'rect', radius: r, smooth: 2.6 };
  }

  private layer(cx: number, cy: number, dir?: [number, number] | null): GlassLayer {
    const pointerDir = dir === undefined ? this.lightDir() : dir;
    return {
      material: this.material,
      params: this.opts,
      shapes: this.pieces()
        ? this.pieces()!.map((q) => ({ x: cx - this.w / 2 + q.x + q.width / 2, y: cy - this.h / 2 + q.y + q.height / 2, width: q.width, height: q.height, shape: pieceSpec(q) }))
        : [{ x: cx, y: cy, width: this.w, height: this.h, shape: this.shapeSpec() }],
      merge: this.opts.merge,
      lightDir: pointerDir ?? undefined,
    };
  }

  private lightDir(rect?: DOMRect): [number, number] | null {
    if (this.opts.followPointer === false || !pointer) return null;
    const r = rect ?? this.el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const P = resolveParams(this.material, this.opts);
    const base = [Math.cos((P.light * Math.PI) / 180), Math.sin((P.light * Math.PI) / 180)];
    const dx = pointer[0] - cx;
    const dy = pointer[1] - cy;
    const dist = Math.hypot(dx, dy);
    // Blend toward the pointer as it comes closer
    const k = Math.max(0, 1 - dist / 900);
    const px = dist > 1 ? dx / dist : base[0];
    const py = dist > 1 ? dy / dist : base[1];
    const x = base[0] * (1 - k) + px * k;
    const y = base[1] * (1 - k) + py * k;
    const l = Math.hypot(x, y) || 1;
    return [x / l, y / l];
  }

  private measure() {
    const w = this.el.offsetWidth;
    const h = this.el.offsetHeight;
    if (w === this.w && h === this.h) return;
    if (this.opts.shape === 'shard' && (Math.abs(w - this.w) > 1 || Math.abs(h - this.h) > 1)) this.shardSpec = null;
    this.w = w;
    this.h = h;
    const M = this.margin;
    this.canvas.style.left = `${-M}px`;
    this.canvas.style.top = `${-M}px`;
    this.canvas.style.width = `${w + 2 * M}px`;
    this.canvas.style.height = `${h + 2 * M}px`;
    this.mapsDirty = true;
    this.lightDirty = true;
    this.compositeDirty = true;
    schedule();
  }

  scrolled() {
    if (this.renderer === 'webgl') this.compositeDirty = true;
    if (this.opts.tone === 'auto' || this.opts.tone === undefined) this.toneDirty = true;
  }
  private toneDirty = true;

  private sampleTone(): number {
    const P = resolveParams(this.material, this.opts);
    this.lumas = [];
    if (P.tone === 'light') return 0;
    if (P.tone === 'dark') return 1;
    const r = this.el.getBoundingClientRect();
    const L = this.lumaUnder(r);
    if (L === null) return this.tone ?? 0;
    // Strips along the long side: the scrim evens out the parts the overall tone does not suit
    const across = r.width >= r.height;
    const len = across ? r.width : r.height;
    const n = Math.max(1, Math.min(8, Math.round(len / 56)));
    if (n > 1 && this.renderer !== 'webgl') {
      for (let i = 0; i < n; i++) {
        const sub = across ? new DOMRect(r.left + (r.width * i) / n, r.top, r.width / n, r.height) : new DOMRect(r.left, r.top + (r.height * i) / n, r.width, r.height / n);
        this.lumas.push(this.lumaUnder(sub) ?? L);
      }
    }
    return L < 0.18 ? 1 : 0;
  }

  /** Mean luminance of what is painted under rect, or null while an image is still loading. */
  private lumaUnder(r: DOMRect): number | null {
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    // In view, hit-test what is under the centre. Off screen (hit-testing returns nothing), take
    // the images painted before the element that overlap it, topmost first, then its ancestors,
    // so the tone is right before the element ever scrolls in.
    const inView = x >= 0 && y >= 0 && x < innerWidth && y < innerHeight;
    const stack: Element[] = inView ? document.elementsFromPoint(x, y) : underneath(this.el, r);
    const resample = () => { this.toneDirty = true; schedule(); };
    for (const node of stack) {
      if (node === this.el || this.el.contains(node)) continue;
      if (node instanceof HTMLImageElement) {
        if (!node.complete) {
          // Not decoded yet: sample again once it is, rather than reading the page behind it
          node.addEventListener('load', resample, { once: true });
          return null;
        }
        const Li = imageLumaUnder(node, node.getBoundingClientRect(), getComputedStyle(node).objectFit, r);
        if (Li !== null) return Li;
      }
      const cs = getComputedStyle(node);
      const url = /url\(["']?([^"')]+)["']?\)/.exec(cs.backgroundImage)?.[1];
      if (url) {
        const img = bgImage(url, resample);
        if (!img.complete) return null;
        const fit = cs.backgroundSize === 'contain' ? 'contain' : cs.backgroundSize === 'cover' ? 'cover' : 'fill';
        // A fixed background is laid out against the viewport, not the element
        const box = cs.backgroundAttachment.split(',')[0].trim() === 'fixed' ? new DOMRect(0, 0, innerWidth, innerHeight) : node.getBoundingClientRect();
        const Li = imageLumaUnder(img, box, fit, r);
        if (Li !== null) return Li;
      }
      const Lg = luminanceOfGradient(cs.backgroundImage);
      if (Lg !== null) return Lg;
      const Lc = luminanceOfColor(cs.backgroundColor);
      if (Lc !== null) return Lc;
    }
    return 1;
  }

  /**
   * Text on the glass is one colour, but what is behind can be bright at one end and dark at the
   * other. Where a strip is too bright for white text (or too dark for dark text) a soft scrim
   * darkens (or lightens) just that strip, the way system glass keeps labels legible.
   */
  private paintScrim() {
    const el = this.scrimEl;
    if (!el) return;
    const n = this.lumas.length;
    if (n < 2) {
      el.style.background = '';
      return;
    }
    const dark = (this.tone ?? 0) > 0.5;
    const alpha = (L: number) => (dark ? Math.min(0.5, Math.max(0, 1 - 0.3 / Math.max(L, 1e-3))) : Math.min(0.55, Math.max(0, (0.42 - L) / (1 - L))));
    const as = this.lumas.map(alpha);
    if (Math.max(...as) < 0.03) {
      el.style.background = '';
      return;
    }
    const across = this.w >= this.h;
    const len = across ? this.w : this.h;
    const rgb = dark ? '0, 0, 0' : '255, 255, 255';
    const stops = as.map((a, i) => `rgba(${rgb}, ${a.toFixed(3)}) ${(this.bm + ((i + 0.5) * len) / n).toFixed(1)}px`);
    el.style.background = `linear-gradient(${across ? '90deg' : '180deg'}, ${stops.join(', ')})`;
  }

  private bakeMaps() {
    const R = sharedRenderer();
    if (!R || !this.backdrop || this.w < 2 || this.h < 2) return;
    const P = resolveParams(this.material, this.opts);
    const def = materials[this.material];
    const spec = this.shapeSpec();
    // Liquid samples outward into its surroundings, so the backdrop extends past the element
    // by BM and the clip cuts it back to the shape.
    const BM = this.renderer === 'svg' && this.material === 'liquid' ? Math.ceil(bezelFor(this.layer(0, 0), P.depth) * 0.9 * P.refraction + 6) : 0;
    this.bm = BM;
    for (const box of [this.backdrop, this.tintEl, this.scrimEl]) {
      if (!box) continue;
      box.style.inset = 'auto';
      box.style.left = box.style.top = `${-BM}px`;
      box.style.width = `${this.w + 2 * BM}px`;
      box.style.height = `${this.h + 2 * BM}px`;
    }
    const pieced = !!this.pieces();
    const pieceKey = pieced ? JSON.stringify([this.pieces(), this.opts.merge ?? 28, this.w, this.h, BM]) : '';
    if (!pieced) this.piecesUrl = '';
    if (pieced) {
      // Merged pieces have no simple outline: clip with their coverage as a mask image instead.
      // For the svg renderer it is encoded off the main thread with the maps, and the current
      // mask stays until then
      const hit = pieceMasks.get(pieceKey);
      if (hit) this.piecesUrl = hit;
      else if (this.renderer === 'css') {
        this.piecesUrl = this.piecesCanvas(this.w + 2 * BM, this.h + 2 * BM, BM)?.toDataURL('image/png') ?? '';
        remember(pieceMasks, pieceKey, this.piecesUrl);
      }
      this.clipCss = '';
    } else if (spec.kind === 'path' && spec.path) {
      // Clip to the path itself, mapped from its viewBox onto the element box like the shader does
      const [vx, vy, vw, vh] = viewBoxOf(spec, this.w, this.h);
      if (!this.clipEl) {
        this.clipEl = document.createElementNS('http://www.w3.org/2000/svg', 'clipPath');
        this.clipEl.id = `${this.filterId}-clip`;
        this.clipEl.setAttribute('clipPathUnits', 'objectBoundingBox');
        ensureSvgHost().appendChild(this.clipEl);
      }
      const fw = this.w + 2 * BM;
      const fh = this.h + 2 * BM;
      this.clipEl.innerHTML = `<path d="${spec.path.replace(/"/g, '')}" transform="translate(${BM / fw} ${BM / fh}) scale(${this.w / fw / vw} ${this.h / fh / vh}) translate(${-vx} ${-vy})"/>`;
      this.clipCss = `url(#${this.clipEl.id})`;
    } else {
      this.clipCss = `path('${shapeOutline(this.w, this.h, spec, Math.max(64, Math.min(360, Math.round((this.w + this.h) / 3))), BM, BM)}')`;
    }

    // Beach filters light through colour: approximate the multiply with a blended gradient layer
    if (this.scrimEl) {
      this.scrimEl.style.clipPath = this.clipCss;
      this.paintScrim();
    }
    if (this.tintEl) {
      if (this.material === 'beach' && P.tintAmount > 0) {
        const t = Array.isArray(P.tint) ? P.tint : [P.tint, '#ffffff'];
        this.tintEl.style.display = 'block';
        this.tintEl.style.clipPath = this.clipCss;
        this.tintEl.style.background = `linear-gradient(${P.light + 90}deg, ${t[0]} 0%, ${t[1]} 85%)`;
        this.tintEl.style.opacity = String(Math.min(1, P.tintAmount));
      } else this.tintEl.style.display = 'none';
    }

    // The css renderer has no filter to clip in, so it keeps the CSS clip; svg masks in-filter
    this.backdrop.style.clipPath = this.renderer === 'css' ? this.clipCss : '';
    this.maskLayers(this.piecesUrl);
    if (this.renderer === 'css') {
      const bf = `blur(${P.frost}px) saturate(${P.saturation})`;
      this.backdrop.style.backdropFilter = bf;
      (this.backdrop.style as CSSStyleDeclaration & { webkitBackdropFilter: string }).webkitBackdropFilter = bf;
      return;
    }

    const est = (def.look.thickness * Math.sqrt(P.depth / def.defaults.depth) + def.look.gap) * 0.9 * P.refraction + P.zoom * Math.max(this.w, this.h) * 0.5 + 6;
    const dispScale = Math.ceil(est * 2);
    const W = this.w + 2 * BM;
    const H = this.h + 2 * BM;
    const hasZoom = P.zoom > 0;
    const layer = this.layer(this.w / 2, this.h / 2, null);
    const key = JSON.stringify([this.material, P, layer.shapes, layer.merge, W, H, BM, dispScale]);
    const maskKey = pieced ? '' : JSON.stringify([spec, this.w, this.h, BM]);
    const cached = mapCache.get(key);
    const mask = pieced ? pieceMasks.get(pieceKey) : maskCache.get(maskKey);
    if (cached && mask) {
      const gen = ++this.mapGen;
      filterQueue.push(() => {
        if (gen <= this.shownGen || !this.el.isConnected || !this.backdrop) return;
        this.shownGen = gen;
        this.applyFilter(cached[0], cached[1], mask, P, hasZoom, dispScale, W, H, gen);
        if (pieced) this.maskLayers((this.piecesUrl = mask));
      });
      return;
    }
    // Encoding the maps to PNG is the slow part, so it runs off the main thread as blobs and the
    // filter is swapped in when they are ready; the old one stays on screen until then
    const gen = ++this.mapGen;
    const snap = (): HTMLCanvasElement => {
      const [sx, sy, sw, sh] = R.lastBake;
      const c = document.createElement('canvas');
      c.width = sw;
      c.height = sh;
      c.getContext('2d')!.drawImage(R.canvas as HTMLCanvasElement, sx, sy, sw, sh, 0, 0, sw, sh);
      return c;
    };
    const jobs: Promise<string>[] = [];
    if (cached) jobs.push(Promise.resolve(cached[0]), Promise.resolve(cached[1]));
    else {
      R.bake(layer, { width: W, height: H, origin: [-BM, -BM], scale: 1, mode: 'displacement', dispScale, tone: this.tone });
      const main = pngUrl(snap());
      jobs.push(main);
      if (hasZoom && P.dispersion > 0) {
        R.bake(layer, { width: W, height: H, origin: [-BM, -BM], scale: 1, mode: 'displacement', dispScale, tone: this.tone, bezelOnly: true });
        jobs.push(pngUrl(snap()));
      } else jobs.push(main);
    }
    if (mask) jobs.push(Promise.resolve(mask));
    else if (pieced) {
      const c = this.piecesCanvas(W, H, BM);
      jobs.push(c ? pngUrl(c).then((u) => (remember(pieceMasks, pieceKey, u), u)) : Promise.resolve(''));
    } else jobs.push(pngUrl(this.shapeMask(spec, W, H, BM)));
    Promise.all(jobs).then(([u, bu, m]) => {
      if (!cached) remember(mapCache, key, [u, bu]);
      if (maskKey && !maskCache.has(maskKey)) remember(maskCache, maskKey, m);
      // Newer than what is showing: apply, even if a later bake is still encoding, so glass that
      // changes shape every frame (merging) keeps refracting instead of waiting for it to rest
      filterQueue.push(() => {
        if (gen <= this.shownGen || !this.el.isConnected || !this.backdrop) return;
        this.shownGen = gen;
        this.applyFilter(u, bu, m, P, hasZoom, dispScale, W, H, gen);
        if (pieced) this.maskLayers((this.piecesUrl = m));
      });
      schedule();
    }).catch(() => {});
  }

  private applyFilter(url: string, bezelUrl: string, maskUrl: string, P: ResolvedParams, hasZoom: boolean, dispScale: number, W: number, H: number, gen: number) {
    if (!this.backdrop) return;
    const def = materials[this.material];
    const k = P.dispersion * (this.material === 'prism' ? 0.45 : 0.22);
    const mask = this.material === 'rain' || this.material === 'ice';
    const sharp = this.material === 'rain' ? 0.6 : P.frost;
    const fog = this.material === 'rain' ? P.frost : P.frost + 10;
    const disp = (input: string, scale: number, result: string) =>
      `<feDisplacementMap in="${input}" in2="map" scale="${scale.toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="${result}"/>`;
    const blurIn = mask
      ? `<feGaussianBlur in="SourceGraphic" stdDeviation="${sharp}" edgeMode="duplicate" result="sharp"/>
         <feGaussianBlur in="SourceGraphic" stdDeviation="${fog}" edgeMode="duplicate" result="fogb"/>
         <feColorMatrix in="map" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0" result="fogmask"/>
         <feComposite in="fogb" in2="fogmask" operator="in" result="fogin"/>
         <feComposite in="fogin" in2="sharp" operator="over" result="blur"/>`
      : `<feGaussianBlur in="SourceGraphic" stdDeviation="${P.frost}" edgeMode="duplicate" result="blur"/>`;
    // Dispersion: red bends least, blue most. With a zoom lens the fringe comes from a second,
    // bezel-only map so the magnified interior stays clean.
    const fringe = (input: string, kk: number, result: string) =>
      hasZoom ? `<feDisplacementMap in="${input}" in2="bmap" scale="${(dispScale * kk).toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="${result}"/>` : '';
    const chroma =
      k > 0 && hasZoom
        ? `${disp('blur', dispScale, 'dr')}${fringe('dr', k * 0.5, 'dg')}${fringe('dr', k, 'db')}
           <feColorMatrix in="dr" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/>
           <feColorMatrix in="dg" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g"/>
           <feColorMatrix in="db" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b"/>
           <feComposite in="r" in2="g" operator="arithmetic" k2="1" k3="1" result="rg"/>
           <feComposite in="rg" in2="b" operator="arithmetic" k2="1" k3="1" result="refr"/>`
        : k > 0
        ? `${disp('blur', dispScale * (1 - k), 'dr')}${disp('blur', dispScale, 'dg')}${disp('blur', dispScale * (1 + k), 'db')}
           <feColorMatrix in="dr" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/>
           <feColorMatrix in="dg" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g"/>
           <feColorMatrix in="db" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b"/>
           <feComposite in="r" in2="g" operator="arithmetic" k2="1" k3="1" result="rg"/>
           <feComposite in="rg" in2="b" operator="arithmetic" k2="1" k3="1" result="refr"/>`
        : disp('blur', dispScale, 'refr');
    const bright = def.look.brightness;
    // A new id per build makes Chromium pick up the new contents without forcing a layout
    const id = `${this.filterId}-${gen}`;
    const html = `<filter id="${id}" x="0" y="0" width="${W}" height="${H}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
      <feImage href="${url}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none" result="map"/>
      ${hasZoom ? `<feImage href="${bezelUrl}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none" result="bmap"/>` : ''}
      ${blurIn}
      ${chroma}
      <feColorMatrix in="refr" type="saturate" values="${P.saturation}" result="sat"/>
      <feComponentTransfer in="sat" result="lit"><feFuncR type="linear" slope="${bright}"/><feFuncG type="linear" slope="${bright}"/><feFuncB type="linear" slope="${bright}"/></feComponentTransfer>
      <feImage href="${maskUrl}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none" result="shape"/>
      <feComposite in="lit" in2="shape" operator="in"/>
    </filter>`;
    const host = ensureSvgHost();
    if (this.filter) this.filter.remove();
    const tmp = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    tmp.innerHTML = html;
    this.filter = tmp.firstElementChild as SVGFilterElement;
    host.appendChild(this.filter);
    this.backdrop.style.backdropFilter = `url(#${id})`;
  }

  /** Antialiased shape coverage (2x) as a PNG, used to clip inside the svg filter. */
  private shapeMask(spec: ShapeSpec, W: number, H: number, BM: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(W * 2));
    c.height = Math.max(1, Math.round(H * 2));
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    if (spec.kind === 'path' && spec.path) {
      const [vx, vy, vw, vh] = viewBoxOf(spec, this.w, this.h);
      g.setTransform(2 * this.w / vw, 0, 0, 2 * this.h / vh, 2 * BM - (2 * this.w / vw) * vx, 2 * BM - (2 * this.h / vh) * vy);
      g.fill(new Path2D(spec.path));
    } else {
      g.scale(2, 2);
      g.fill(new Path2D(shapeOutline(this.w, this.h, spec, Math.max(64, Math.min(360, Math.round((this.w + this.h) / 3))), BM, BM)));
    }
    return c;
  }

  wantsMaps(): boolean {
    return this.mapsDirty && this.renderer !== 'webgl' && this.el.isConnected;
  }
  onScreen(): boolean {
    return this.visible;
  }
  bakeNow() {
    this.mapsDirty = false;
    this.bakeMaps();
  }

  wantsLight(): boolean {
    return this.renderer !== 'webgl' && this.visible && (this.lightDirty || this.pointerDirty) && this.el.isConnected;
  }

  /** Redraws the light if it changed; returns whether it drew. */
  paintLight(rect: DOMRect): boolean {
    const dir = this.lightDir(rect);
    const moved = !this.lastDir || !dir || Math.abs(dir[0] - this.lastDir[0]) + Math.abs(dir[1] - this.lastDir[1]) > 0.012;
    this.pointerDirty = false;
    if (!this.lightDirty && !moved) return false;
    this.lightDirty = false;
    this.lastDir = dir;
    this.drawLight(dir);
    return true;
  }

  private drawLight(dir: [number, number] | null) {
    const R = sharedRenderer();
    if (!R || this.w < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const M = this.margin;
    const cw = Math.round((this.w + 2 * M) * dpr);
    const ch = Math.round((this.h + 2 * M) * dpr);
    if (this.canvas.width !== cw) this.canvas.width = cw;
    if (this.canvas.height !== ch) this.canvas.height = ch;
    R.bake(this.layer(this.w / 2, this.h / 2, dir), { width: this.w + 2 * M, height: this.h + 2 * M, origin: [-M, -M], scale: dpr, mode: 'light', tone: this.tone });
    const [sx, sy, sw, sh] = R.lastBake;
    this.ctx.clearRect(0, 0, cw, ch);
    this.ctx.drawImage(R.canvas as HTMLCanvasElement, sx, sy, sw, sh, 0, 0, sw, sh);
  }

  private drawComposite() {
    const R = sharedRenderer();
    const src = this.opts.source;
    if (!R || !src || this.w < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const M = this.margin;
    const r = this.el.getBoundingClientRect();
    const sr = src.getBoundingClientRect();
    // Account for the element's own transform (drag): use the layout box centre
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const sw = (src as HTMLVideoElement).videoWidth || (src as HTMLImageElement).naturalWidth || (src as HTMLCanvasElement).width;
    const sh = (src as HTMLVideoElement).videoHeight || (src as HTMLImageElement).naturalHeight || (src as HTMLCanvasElement).height;
    let rect: [number, number, number, number] = [sr.left, sr.top, sr.width, sr.height];
    const fit = getComputedStyle(src).objectFit;
    if ((fit === 'cover' || fit === 'contain') && sw && sh) {
      const s = fit === 'cover' ? Math.max(sr.width / sw, sr.height / sh) : Math.min(sr.width / sw, sr.height / sh);
      rect = [sr.left + (sr.width - sw * s) / 2, sr.top + (sr.height - sh * s) / 2, sw * s, sh * s];
    }
    const vw = this.w + 2 * M;
    const vh = this.h + 2 * M;
    const state = this.elastic.state;
    const layer = this.layer(cx, cy);
    layer.shapes[0].width = this.w * state.scale;
    layer.shapes[0].height = this.h * state.scale;
    R.render({
      width: vw * state.scale + 2,
      height: vh * state.scale + 2,
      origin: [cx - (vw * state.scale) / 2, cy - (vh * state.scale) / 2],
      scale: dpr / state.scale,
      background: { source: src, rect, fill: pageFill(), edge: 'fill', clip: [sr.left, sr.top, sr.width, sr.height], version: src instanceof HTMLVideoElement ? performance.now() : 0 },
      layers: [layer],
      transparent: true,
    });
    const cw = Math.round(vw * dpr);
    const ch = Math.round(vh * dpr);
    if (this.canvas.width !== cw) this.canvas.width = cw;
    if (this.canvas.height !== ch) this.canvas.height = ch;
    this.ctx.clearRect(0, 0, cw, ch);
    this.ctx.drawImage(R.canvas as HTMLCanvasElement, 0, 0, cw, ch);
  }

  frame(dt: number): boolean {
    if (!this.el.isConnected) return false;
    let busy = false;
    if (this.toneDirty) {
      this.toneDirty = false;
      const t = this.sampleTone();
      if (t !== this.tone || !this.el.dataset.glassTone) {
        this.tone = t;
        this.lightDirty = true;
        // Content on the glass follows its tone: style it with color: var(--glass-fg)
        this.el.dataset.glassTone = t > 0.5 ? 'dark' : 'light';
        this.el.style.setProperty('--glass-fg', t > 0.5 ? '#ffffff' : '#1a1a1a');
      }
      this.paintScrim();
    }
    const animating = this.elastic.step(dt);
    if (animating || this.drag) {
      // Compose with the element's own transform (e.g. a rotation) instead of replacing it
      this.el.style.transform = this.elastic.transform(this.prevStyle.transform);
      busy = true;
      if (this.renderer === 'webgl') this.compositeDirty = true;
    }
    if (this.renderer === 'webgl') {
      const isVideo = this.opts.source instanceof HTMLVideoElement;
      if (this.compositeDirty || this.lightDirty || this.pointerDirty || isVideo) {
        this.compositeDirty = false;
        this.lightDirty = false;
        this.pointerDirty = false;
        this.drawComposite();
      }
      if (isVideo) busy = true;
    }
    return busy;
  }

  private bindPointer() {
    const el = this.el;
    const down = (e: PointerEvent) => {
      if (!this.opts.interactive && !this.opts.draggable) return;
      if (e.button !== 0) return;
      if (!prefersReducedMotion()) this.elastic.press(true);
      if (this.opts.draggable) {
        el.setPointerCapture(e.pointerId);
        this.drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: this.offset[0], oy: this.offset[1], lx: e.clientX, ly: e.clientY, lt: performance.now() };
        e.preventDefault();
      }
      schedule();
    };
    const move = (e: PointerEvent) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      const d = this.drag;
      const x = d.ox + e.clientX - d.sx;
      const y = d.oy + e.clientY - d.sy;
      const now = performance.now();
      const dtm = Math.max(1, now - d.lt) / 1000;
      if (!prefersReducedMotion()) this.elastic.drag((e.clientX - d.lx) / dtm, (e.clientY - d.ly) / dtm);
      d.lx = e.clientX;
      d.ly = e.clientY;
      d.lt = now;
      this.offset = [x, y];
      this.elastic.moveTo(x, y, true);
      this.opts.onMove?.(x, y);
      this.lightDirty = true;
      schedule();
    };
    const up = (e: PointerEvent) => {
      if (this.drag && e.pointerId === this.drag.id) {
        this.drag = null;
        el.releasePointerCapture?.(e.pointerId);
      }
      this.elastic.press(false);
      schedule();
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', (e) => {
      if (!this.drag) up(e);
    });
    if (this.opts.draggable) el.style.touchAction = 'none';
    this.cleanup.push(() => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    });
  }

  update(o: Partial<GlassOptions>) {
    if (o.material !== undefined && o.material !== this.material) {
      this.ghost();
      const P = resolveParams(o.material, { ...this.opts, ...o });
      this.margin = Math.ceil(24 + P.depth * 0.6 + 30 * P.shadow);
      this.elastic = new Elastic(o.material === 'liquid' ? 1.1 : 1.03);
    }
    const prevShape = this.opts.shape;
    const prevSeed = this.opts.seed;
    this.opts = { ...this.opts, ...o };
    if (o.shape !== undefined && o.shape !== prevShape) this.shardSpec = null;
    if (o.seed !== undefined && o.seed !== prevSeed) this.shardSpec = null;
    if (o.draggable) this.el.style.touchAction = 'none';
    this.mapsDirty = true;
    this.lightDirty = true;
    this.compositeDirty = true;
    this.toneDirty = true;
    schedule();
  }

  /** Leaves a copy of the current look on top and fades it out, so a material change dissolves. */
  private ghost() {
    // Off-screen glass swaps at once: nobody sees it, and each copy is another live backdrop
    if (prefersReducedMotion() || !this.el.isConnected || !this.visible) return;
    const old = this.layerBox.cloneNode(true) as HTMLElement;
    // The copy takes the live light canvas and filter as they are, and the glass starts fresh
    // ones, so nothing is copied pixel by pixel or rebuilt for the fade
    const blank = old.querySelector('canvas');
    if (blank) {
      const fresh = document.createElement('canvas');
      fresh.style.cssText = this.canvas.style.cssText;
      this.canvas.replaceWith(fresh);
      blank.replaceWith(this.canvas);
      this.canvas = fresh;
      this.ctx = fresh.getContext('2d')!;
    }
    let f: SVGFilterElement | null = null;
    const b = old.querySelector<HTMLElement>('[data-glass-backdrop]');
    if (b) {
      b.removeAttribute('data-glass-backdrop');
      f = this.filter;
      this.filter = null;
    }
    this.layerBox.after(old);
    // Fade each layer, never the box: opacity on a parent would blind the backdrop inside it
    const fades = Array.from(old.children as HTMLCollectionOf<HTMLElement>).map((k) => k.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'cubic-bezier(.2, .7, .3, 1)', fill: 'forwards' }).finished);
    Promise.all(fades).finally(() => {
      old.remove();
      f?.remove();
    });
  }

  refresh() {
    this.mapsDirty = true;
    this.lightDirty = true;
    this.compositeDirty = true;
    schedule();
  }

  destroy() {
    live.delete(this);
    this.ro.disconnect();
    this.io?.disconnect();
    this.cleanup.forEach((f) => f());
    this.layerBox.remove();
    this.filter?.remove();
    this.clipEl?.remove();
    this.el.style.position = this.prevStyle.position;
    this.el.style.isolation = this.prevStyle.isolation;
    this.el.style.transform = this.prevStyle.transform;
    delete this.el.dataset.glass;
    if (live.size === 0) {
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', onScroll);
    }
  }
}

/**
 * Turn any element into glass. Works on live DOM: in Chromium the content behind is bent
 * through an SVG displacement filter; elsewhere it blurs with the same lighting on top, and
 * with a `source` (image, canvas, video) it renders fully in WebGL in every browser.
 */
export function createGlass(el: HTMLElement, options: GlassOptions = {}): GlassHandle {
  return new GlassInstance(el, options);
}
