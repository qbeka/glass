import { useEffect, useRef } from 'react';
import { GlassRenderer, type GlassLayer } from '@qbeka/glass';
import { sdShape } from '@qbeka/glass/core';
import { paintScene } from './bg';
import type { SceneDef } from './scenes';

/* ---------- one WebGL context for every section ---------- */

let shared: GlassRenderer | null = null;
const renderer = () => (shared ??= new GlassRenderer(document.createElement('canvas')));

const live = new Set<Live>();
let raf = 0;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function tick(now: number) {
  raf = 0;
  for (const s of live) if (s.visible && s.step(now)) s.draw();
  if ([...live].some((s) => s.visible && s.busy())) wake();
}
const wake = () => {
  if (!raf) raf = requestAnimationFrame(tick);
};

/** Tiny underdamped spring: overshoots a little, settles in about 400 ms. */
class Spring {
  v = 0;
  target: number;
  constructor(public x: number, public k = 340, public c = 15) {
    this.target = x;
  }
  step(dt: number) {
    const a = this.k * (this.target - this.x) - this.c * this.v;
    this.v += a * dt;
    this.x += this.v * dt;
  }
  get moving() {
    return Math.abs(this.v) > 1e-3 || Math.abs(this.target - this.x) > 1e-3;
  }
}

interface Piece {
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
  vx: number;
  vy: number;
  press: Spring;
  sx: Spring;
  sy: Spring;
}

class Live {
  visible = false;
  dirty = true;
  w = 0;
  h = 0;
  dpr = 1;
  bg = document.createElement('canvas');
  bgVersion = 0;
  pieces: Piece[] = [];
  light: [number, number] | null = null;
  drag: { i: number; ox: number; oy: number; lx: number; ly: number; lt: number } | null = null;
  last = 0;

  constructor(public def: SceneDef, public canvas: HTMLCanvasElement) {}

  async layout() {
    const r = this.canvas.getBoundingClientRect();
    const w = Math.round(r.width);
    const h = Math.round(r.height);
    if (!w || !h) return;
    // Cap the backing store at about 4 MP so a full-bleed section stays cheap to redraw
    const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4.2e6 / (w * h)));
    const first = !this.pieces.length;
    const sx = this.w ? w / this.w : 1;
    const sy = this.h ? h / this.h : 1;
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    const base = w < 700 ? w * 1.3 : Math.min(w, h * 1.45);
    for (const p of this.def.pieces) if (p.text) await document.fonts.load(p.text.font);
    this.pieces = this.def.pieces.map((p, i) => {
      const old = this.pieces[i];
      const narrow = w < 700 && p.m;
      return {
        x: first || !old ? (narrow ? p.m!.fx : p.fx) * w : old.x * sx,
        y: first || !old ? (narrow ? p.m!.fy : p.fy) * h : old.y * sy,
        w: p.text ? Math.min(w * 0.84, p.fh * base * p.text.aspect) : p.fw * base,
        h: p.text ? Math.min(w * 0.84, p.fh * base * p.text.aspect) / p.text.aspect : p.fh * base,
        rot: p.rot ?? 0,
        vx: 0,
        vy: 0,
        press: old?.press ?? new Spring(1),
        sx: old?.sx ?? new Spring(1),
        sy: old?.sy ?? new Spring(1),
      };
    });
    await paintScene(this.bg, this.def.bg, w, h, dpr);
    this.bgVersion++;
    this.dirty = true;
    wake();
  }

  layer(): GlassLayer[] {
    const d = this.def;
    const shapes = this.pieces.map((p, i) => {
      const s = p.press.x;
      return {
        x: p.x,
        y: p.y,
        width: p.w * s,
        height: p.h * s,
        rotation: p.rot,
        stretch: [p.sx.x, p.sy.x] as [number, number],
        shape: d.pieces[i].shape(p.w * s, p.h * s),
      };
    });
    if (d.merge) return [{ material: d.material, merge: d.merge, shapes, lightDir: this.light ?? undefined, params: d.pieces[0].params }];
    return shapes.map((s, i) => ({ material: d.pieces[i].material ?? d.material, shapes: [s], lightDir: this.light ?? undefined, params: d.pieces[i].params }));
  }

  draw() {
    const R = renderer();
    if (!this.w || R.lost) return;
    R.render({
      width: this.w,
      height: this.h,
      scale: this.dpr,
      background: { source: this.bg, rect: [0, 0, this.w, this.h], version: this.bgVersion },
      layers: this.layer(),
    });
    const c = this.canvas;
    if (c.width !== R.canvas.width || c.height !== R.canvas.height) {
      c.width = R.canvas.width;
      c.height = R.canvas.height;
    }
    const g = c.getContext('2d')!;
    g.drawImage(R.canvas as HTMLCanvasElement, 0, 0);
    this.drawGlyphs(g);
    this.dirty = false;
  }

  /** Control glyphs ride on their glass piece: same position, press scale and stretch. */
  drawGlyphs(g: CanvasRenderingContext2D) {
    this.pieces.forEach((p, i) => {
      const glyph = this.def.pieces[i].glyph;
      if (!glyph) return;
      const s = p.press.x;
      g.save();
      g.scale(this.dpr, this.dpr);
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      g.scale(p.sx.x * s, p.sy.x * s);
      g.fillStyle = g.strokeStyle = '#fff';
      g.shadowColor = 'rgba(0, 0, 0, 0.18)';
      g.shadowBlur = 8;
      g.lineCap = g.lineJoin = 'round';
      if (glyph === 'play') {
        const r = p.h * 0.17;
        g.beginPath();
        g.moveTo(-r * 0.62, -r);
        g.lineTo(r * 1.0, 0);
        g.lineTo(-r * 0.62, r);
        g.closePath();
        g.lineWidth = r * 0.28;
        g.fill();
        g.stroke();
      } else {
        // magnifier, then the word, centred together
        const fs = p.h * 0.3;
        g.font = `500 ${fs}px "Inter Variable", system-ui, sans-serif`;
        const tw = g.measureText('Search').width;
        const r = fs * 0.36;
        const gap = fs * 0.5;
        const x0 = -(r * 2.6 + gap + tw) / 2;
        g.lineWidth = fs * 0.11;
        g.beginPath();
        g.arc(x0 + r, -r * 0.2, r, 0, Math.PI * 2);
        g.moveTo(x0 + r + r * 0.72, -r * 0.2 + r * 0.72);
        g.lineTo(x0 + r * 2.5, r * 1.5);
        g.stroke();
        g.textBaseline = 'middle';
        g.globalAlpha = 0.92;
        g.fillText('Search', x0 + r * 2.6 + gap, fs * 0.04);
      }
      g.restore();
    });
  }

  /** Advance springs. Returns true when the frame needs a redraw. */
  step(now: number) {
    const dt = Math.min(1 / 30, this.last ? (now - this.last) / 1000 : 1 / 60);
    this.last = now;
    let moved = this.dirty;
    for (const p of this.pieces) {
      for (const s of [p.press, p.sx, p.sy]) {
        if (s.moving) {
          s.step(dt);
          moved = true;
        }
      }
    }
    return moved;
  }

  busy() {
    return this.dirty || this.pieces.some((p) => p.press.moving || p.sx.moving || p.sy.moving);
  }

  hit(x: number, y: number) {
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i];
      const c = Math.cos(-p.rot);
      const s = Math.sin(-p.rot);
      const lx = (x - p.x) * c - (y - p.y) * s;
      const ly = (x - p.x) * s + (y - p.y) * c;
      if (sdShape(lx, ly, p.w / 2, p.h / 2, this.def.pieces[i].shape(p.w, p.h)) < 0) return i;
    }
    return -1;
  }

  /** Squash and stretch along the drag velocity, in the piece's own axes, area preserved. */
  stretchFrom(p: Piece) {
    if (reduced()) return;
    const c = Math.cos(-p.rot);
    const s = Math.sin(-p.rot);
    const lvx = p.vx * c - p.vy * s;
    const lvy = p.vx * s + p.vy * c;
    // 2000 px/s gives about 12% stretch
    const ax = 1 + Math.min(0.2, Math.abs(lvx) * 6e-5);
    const ay = 1 + Math.min(0.2, Math.abs(lvy) * 6e-5);
    const n = Math.sqrt(ax * ay);
    p.sx.target = ax / n;
    p.sy.target = ay / n;
  }
}

/* ---------- component ---------- */

export function Section({ def, hero = false }: { def: SceneDef; hero?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<Live | null>(null);

  useEffect(() => {
    const L = new Live(def, canvas.current!);
    liveRef.current = L;
    live.add(L);
    L.layout();
    const io = new IntersectionObserver(([e]) => {
      L.visible = e.isIntersecting;
      if (L.visible) wake();
    }, { rootMargin: '200px 0px' });
    io.observe(canvas.current!);
    let t = 0;
    const ro = new ResizeObserver(() => {
      clearTimeout(t);
      t = window.setTimeout(() => L.layout(), 120);
    });
    ro.observe(canvas.current!);
    // Touch: grab a piece without scrolling the page, scroll normally everywhere else
    const el = canvas.current!;
    const onTouch = (e: TouchEvent) => {
      const r = el.getBoundingClientRect();
      const tch = e.touches[0];
      if (tch && L.hit(tch.clientX - r.left, tch.clientY - r.top) >= 0) e.preventDefault();
    };
    el.addEventListener('touchstart', onTouch, { passive: false });
    return () => {
      el.removeEventListener('touchstart', onTouch);
      live.delete(L);
      io.disconnect();
      ro.disconnect();
    };
  }, [def]);

  const local = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const L = liveRef.current;
    if (!L) return;
    const [x, y] = local(e);
    const i = L.hit(x, y);
    if (i < 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = L.pieces[i];
    // Bring the grabbed piece to the top
    if (!L.def.merge && i !== L.pieces.length - 1) {
      L.pieces.push(...L.pieces.splice(i, 1));
      L.def = { ...L.def, pieces: [...L.def.pieces.filter((_, k) => k !== i), L.def.pieces[i]] };
    }
    const j = L.def.merge ? i : L.pieces.length - 1;
    L.drag = { i: j, ox: p.x - x, oy: p.y - y, lx: x, ly: y, lt: e.timeStamp };
    if (!reduced()) p.press.target = 1.04;
    L.dirty = true;
    wake();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const L = liveRef.current;
    if (!L) return;
    const [x, y] = local(e);
    const d = L.drag;
    if (d) {
      const p = L.pieces[d.i];
      const dt = Math.max(1, e.timeStamp - d.lt) / 1000;
      p.vx = p.vx * 0.6 + ((x - d.lx) / dt) * 0.4;
      p.vy = p.vy * 0.6 + ((y - d.ly) / dt) * 0.4;
      d.lx = x;
      d.ly = y;
      d.lt = e.timeStamp;
      p.x = Math.min(L.w + p.w * 0.3, Math.max(-p.w * 0.3, x + d.ox));
      p.y = Math.min(L.h + p.h * 0.3, Math.max(-p.h * 0.3, y + d.oy));
      L.stretchFrom(p);
    }
    // Light comes from the pointer
    const p = L.pieces[d ? d.i : L.pieces.length - 1];
    const dx = x - p.x;
    const dy = y - p.y;
    const l = Math.hypot(dx, dy);
    if (l > 4) L.light = [dx / l, dy / l];
    canvas.current!.style.cursor = d ? 'grabbing' : L.hit(x, y) >= 0 ? 'grab' : 'default';
    L.dirty = true;
    wake();
  };

  const release = () => {
    const L = liveRef.current;
    if (!L?.drag) return;
    const p = L.pieces[L.drag.i];
    p.press.target = 1;
    p.sx.target = 1;
    p.sy.target = 1;
    p.vx = p.vy = 0;
    L.drag = null;
    L.dirty = true;
    wake();
  };

  const isPhoto = def.bg.kind === 'photo';
  return (
    <section className={`sc${hero ? ' sc-hero' : ''}${isPhoto ? ' is-photo' : ''}`} id={def.id} aria-label={def.label}>
      <canvas
        ref={canvas}
        className="sc-canvas"
        role="img"
        aria-label={`${def.label} glass, draggable`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={() => {
          const L = liveRef.current;
          if (L && !L.drag) {
            L.light = null;
            L.dirty = true;
            wake();
          }
        }}
      />
      {!def.bare && <h2 className="sc-label">{def.label}</h2>}
    </section>
  );
}
