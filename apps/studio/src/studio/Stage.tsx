import { useEffect, useRef } from 'react';
import { GlassRenderer } from '@qbeka/glass';
import { Spring, prefersReducedMotion, sdShape } from '@qbeka/glass/core';
import { paintBackground } from '../shared/backgrounds';
import { SCENE_H, SCENE_W, buildLayers, cachedShape, poseAt, store, type Pose, type Shard } from './state';

interface Fx {
  press: Spring;
  stretch: Spring;
  angle: number;
  /** Smoothed pointer speed in screen px/s. */
  v: number;
}

type DragMode = 'move' | 'rotate' | 'resize';

export const stageApi: { requestRender: () => void; canvas: HTMLCanvasElement | null; fps: () => number; stretch: () => number; contrastUnder: (s: Shard) => number } = {
  requestRender: () => undefined,
  canvas: null,
  fps: () => 0,
  stretch: () => 0,
  contrastUnder: () => 1,
};

/** 192 x 108 luminance copy of the scene background, for "is there anything under this shard". */
let lumaMap: { key: string; data: Float32Array } | null = null;
function lumaOf(src: HTMLCanvasElement, key: string): Float32Array {
  if (lumaMap?.key === key) return lumaMap.data;
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 108;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(src, 0, 0, 192, 108);
  const px = g.getImageData(0, 0, 192, 108).data;
  const data = new Float32Array(192 * 108);
  for (let i = 0; i < data.length; i++) data[i] = (0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]) / 255;
  lumaMap = { key, data };
  return data;
}

function hit(s: Shard, pose: Pose, x: number, y: number): boolean {
  const c = Math.cos(-pose.rotation);
  const sn = Math.sin(-pose.rotation);
  const dx = x - pose.x;
  const dy = y - pose.y;
  const lx = dx * c - dy * sn;
  const ly = dx * sn + dy * c;
  return sdShape(lx, ly, pose.w / 2, pose.h / 2, cachedShape(s)) < 2;
}

export function Stage() {
  const wrap = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const selRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const box = wrap.current!;
    const sel = selRef.current!;
    stageApi.canvas = canvas;
    let renderer: GlassRenderer;
    try {
      renderer = new GlassRenderer(canvas);
    } catch {
      box.dataset.nogl = '1';
      return;
    }
    const bg = document.createElement('canvas');
    const sceneBg = document.createElement('canvas');
    const frameEl = box.querySelector('.stage-frame') as HTMLDivElement;
    // The canvas fills the whole centre column. The 16:9 export frame sits in the middle at
    // k css px per scene px; the area around it (the bleed) keeps showing the scene, dimmed.
    let k = 1;
    let vx0 = 0;
    let vy0 = 0;
    let VW = SCENE_W;
    let VH = SCENE_H;
    let bgKey = '';
    let bgReady = false;
    let scale = 1;
    let raf = 0;
    let dirty = true;
    let t0 = performance.now();
    let lastT = 0;
    const fx = new Map<string, Fx>();
    const frameTimes: number[] = [];
    stageApi.fps = () => {
      if (frameTimes.length < 2) return 0;
      const span = frameTimes[frameTimes.length - 1] - frameTimes[0];
      return ((frameTimes.length - 1) * 1000) / span;
    };

    stageApi.stretch = () => [...fx.values()].reduce((m, f) => (Math.abs(f.stretch.value) > Math.abs(m) ? f.stretch.value : m), 0);
    stageApi.contrastUnder = (s: Shard) => {
      if (!bgReady) return 1;
      const L = lumaOf(sceneBg, bgKey);
      const c = Math.cos(s.rotation);
      const sn = Math.sin(s.rotation);
      let sum = 0;
      let sq = 0;
      let n = 0;
      for (let j = 0; j < 14; j++) {
        for (let i = 0; i < 14; i++) {
          const lx = ((i + 0.5) / 14 - 0.5) * s.w * 0.8;
          const ly = ((j + 0.5) / 14 - 0.5) * s.h * 0.8;
          const x = s.x + lx * c - ly * sn;
          const y = s.y + lx * sn + ly * c;
          if (x < 0 || y < 0 || x >= SCENE_W || y >= SCENE_H) continue;
          const v = L[Math.floor((y / SCENE_H) * 108) * 192 + Math.floor((x / SCENE_W) * 192)];
          sum += v;
          sq += v * v;
          n++;
        }
      }
      if (n < 8) return 0;
      const m = sum / n;
      return Math.sqrt(Math.max(0, sq / n - m * m));
    };
    const getFx = (id: string) => {
      let f = fx.get(id);
      if (!f) {
        // Damping ratio about 0.66 on stretch: about 6% overshoot when it springs back on release
        f = { press: new Spring(1, 520, 24), stretch: new Spring(0, 420, 27), angle: 0, v: 0 };
        fx.set(id, f);
      }
      return f;
    };

    const loopT = (now: number) => {
      const st = store.state;
      return st.playing ? ((now - t0) / 1000 / st.loopSeconds) % 1 : 0;
    };

    const poseOf = (s: Shard, t: number): Pose => {
      const p = poseAt(s, t);
      const f = fx.get(s.id);
      if (!f) return p;
      const k = f.press.value;
      const st = 1 + f.stretch.value;
      // Stretch along the drag direction, expressed in the shard's local axes (area preserved).
      const la = f.angle - p.rotation;
      const a2 = Math.cos(la) ** 2;
      const b2 = Math.sin(la) ** 2;
      const sx = Math.pow(st, a2 - b2);
      return { ...p, w: p.w * k, h: p.h * k, stretch: [sx, 1 / sx] };
    };

    const layout = () => {
      const r = box.getBoundingClientRect();
      const W = Math.max(100, Math.floor(r.width));
      const H = Math.max(60, Math.floor(r.height));
      const pad = r.width < 600 ? 0 : 12;
      k = Math.min((W - pad * 2) / SCENE_W, (H - pad * 2) / SCENE_H);
      VW = W / k;
      VH = H / k;
      vx0 = -(VW - SCENE_W) / 2;
      vy0 = -(VH - SCENE_H) / 2;
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      frameEl.style.left = `${(-vx0) * k}px`;
      frameEl.style.top = `${(-vy0) * k}px`;
      frameEl.style.width = `${SCENE_W * k}px`;
      frameEl.style.height = `${SCENE_H * k}px`;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      scale = k * dpr;
      dirty = true;
      schedule();
    };

    const ensureBg = async () => {
      const st = store.state;
      const key = `${st.background}|${st.text}|${st.bgVersion}|${scale.toFixed(3)}|${Math.round(VW)}x${Math.round(VH)}`;
      if (key === bgKey) return;
      bgKey = key;
      const img = (st.background === 'custom' ? st.customImage ?? undefined : undefined) as (CanvasImageSource & { width: number; height: number }) | undefined;
      const text = st.background === 'type' || st.background === 'poster' ? st.text : undefined;
      // The exact export background, then the same background painted at the bleed size under it
      await paintBackground(sceneBg, st.background, SCENE_W, SCENE_H, scale, { text, image: img });
      await paintBackground(bg, st.background, VW, VH, scale, { text, image: img, bleed: { x: -vx0, y: -vy0, sw: SCENE_W, sh: SCENE_H } });
      if (key !== bgKey) return;
      const g = bg.getContext('2d')!;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(sceneBg, Math.round(-vx0 * scale), Math.round(-vy0 * scale));
      bgReady = true;
      bgVersion++;
      dirty = true;
      schedule();
    };
    let bgVersion = 0;

    const updateOverlay = (t: number) => {
      const s = store.selectedShard();
      if (!s || store.state.playing) {
        sel.style.display = 'none';
        return;
      }
      const p = poseOf(s, t);
      const left = canvas.offsetLeft - vx0 * k;
      const top = canvas.offsetTop - vy0 * k;
      sel.style.display = 'block';
      sel.style.width = `${p.w * k}px`;
      sel.style.height = `${p.h * k}px`;
      sel.style.transform = `translate(${left + p.x * k - (p.w * k) / 2}px, ${top + p.y * k - (p.h * k) / 2}px) rotate(${p.rotation}rad)`;
    };

    const frame = (now: number) => {
      raf = 0;
      const dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 1 / 60;
      lastT = now;
      let animating = false;
      for (const f of fx.values()) {
        const a = f.press.step(dt);
        const b = f.stretch.step(dt);
        animating = animating || a || b;
      }
      const st = store.state;
      void ensureBg();
      if (bgReady && (dirty || animating || st.playing)) {
        dirty = false;
        const t = loopT(now);
        renderer.render({
          width: VW,
          height: VH,
          origin: [vx0, vy0],
          scale,
          background: { source: bg, rect: [vx0, vy0, VW, VH], version: bgVersion },
          layers: buildLayers(st.shards, (s) => poseOf(s, t)),
          time: st.playing ? t * st.loopSeconds : 0,
        });
        updateOverlay(t);
        frameTimes.push(now);
        if (frameTimes.length > 90) frameTimes.shift();
        if (!(window as unknown as { __ready?: boolean }).__ready) (window as unknown as { __ready?: boolean }).__ready = true;
      }
      if (animating || st.playing || drag || !bgReady) schedule();
      else lastT = 0;
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    stageApi.requestRender = () => {
      dirty = true;
      schedule();
    };

    let lastPlaying = store.state.playing;
    const unsub = store.subscribe(() => {
      if (store.state.playing !== lastPlaying) {
        lastPlaying = store.state.playing;
        t0 = performance.now();
      }
      dirty = true;
      schedule();
    });

    // ---- pointer ----
    let drag: null | {
      id: string;
      mode: DragMode;
      pid: number;
      sx: number;
      sy: number;
      start: Shard;
      lx: number;
      ly: number;
      lt: number;
    } = null;

    const toScene = (e: PointerEvent | WheelEvent) => {
      const r = canvas.getBoundingClientRect();
      return [vx0 + (e.clientX - r.left) / k, vy0 + (e.clientY - r.top) / k] as const;
    };

    const pick = (x: number, y: number): Shard | null => {
      const st = store.state;
      for (let i = st.shards.length - 1; i >= 0; i--) {
        const s = st.shards[i];
        if (hit(s, poseAt(s, 0), x, y)) return s;
      }
      return null;
    };

    const reduced = prefersReducedMotion();

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement;
      const handle = target.dataset.handle as DragMode | undefined;
      const [x, y] = toScene(e);
      let s: Shard | null = null;
      let mode: DragMode = 'move';
      if (handle && store.state.selected) {
        s = store.selectedShard();
        mode = handle;
      } else {
        s = pick(x, y);
        if (e.altKey) mode = 'rotate';
      }
      if (!s) {
        if (store.state.selected) store.set({ selected: null });
        return;
      }
      if (store.state.playing) store.set({ playing: false });
      // Bring to front on grab.
      const st = store.state;
      const rest = st.shards.filter((q) => q.id !== s!.id);
      store.set({ shards: [...rest, s], selected: s.id });
      box.setPointerCapture(e.pointerId);
      drag = { id: s.id, mode, pid: e.pointerId, sx: x, sy: y, start: { ...s }, lx: x, ly: y, lt: performance.now() };
      const f = getFx(s.id);
      if (!reduced && mode === 'move') f.press.target = 1.035;
      box.classList.add('grabbing');
      schedule();
      e.preventDefault();
    };

    const onMove = (e: PointerEvent) => {
      const [x, y] = toScene(e);
      if (!drag) {
        const s = pick(x, y);
        box.style.cursor = s ? 'grab' : 'default';
        return;
      }
      if (e.pointerId !== drag.pid) return;
      const s0 = drag.start;
      const f = getFx(drag.id);
      if (drag.mode === 'move') {
        store.updateShard(drag.id, { x: s0.x + x - drag.sx, y: s0.y + y - drag.sy }, false);
        const now = performance.now();
        const dtm = Math.max(4, now - drag.lt) / 1000;
        const vx = (x - drag.lx) / dtm;
        const vy = (y - drag.ly) / dtm;
        // Speed in screen px/s, so the squash looks the same at any stage size
        const v = Math.hypot(vx, vy) * k;
        f.v += (v - f.v) * 0.5;
        if (!reduced) {
          if (v > 40) f.angle = Math.atan2(vy, vx);
          // Same gain as the package's Elastic: 2000 px/s gives 12.5% stretch, capped at 20%
          f.stretch.target = Math.min(0.2, f.v / 16000);
        }
        drag.lx = x;
        drag.ly = y;
        drag.lt = now;
      } else if (drag.mode === 'rotate') {
        const a0 = Math.atan2(drag.sy - s0.y, drag.sx - s0.x);
        const a1 = Math.atan2(y - s0.y, x - s0.x);
        store.updateShard(drag.id, { rotation: s0.rotation + a1 - a0 }, false);
      } else {
        // Resize from the corner, in the shard's local frame.
        const c = Math.cos(-s0.rotation);
        const sn = Math.sin(-s0.rotation);
        const dx = x - s0.x;
        const dy = y - s0.y;
        const lx = Math.abs(dx * c - dy * sn);
        const ly = Math.abs(dx * sn + dy * c);
        const w = Math.max(80, lx * 2);
        const h = e.shiftKey ? Math.max(80, (w * s0.h) / s0.w) : Math.max(80, ly * 2);
        store.updateShard(drag.id, { w, h }, false);
      }
      dirty = true;
      schedule();
    };

    const onUp = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.pid) return;
      const f = getFx(drag.id);
      f.press.target = 1;
      f.stretch.target = 0;
      f.v = 0;
      drag = null;
      box.classList.remove('grabbing');
      store.set({});
      schedule();
    };

    const onWheel = (e: WheelEvent) => {
      const [x, y] = toScene(e);
      const s = pick(x, y) ?? store.selectedShard();
      if (!s) return;
      e.preventDefault();
      const k = Math.exp(-e.deltaY * 0.0015);
      store.updateShard(s.id, { w: Math.max(80, Math.min(2400, s.w * k)), h: Math.max(80, Math.min(2400, s.h * k)) });
    };

    box.addEventListener('pointerdown', onDown);
    box.addEventListener('pointermove', onMove);
    box.addEventListener('pointerup', onUp);
    box.addEventListener('pointercancel', onUp);
    box.addEventListener('wheel', onWheel, { passive: false });

    const ro = new ResizeObserver(layout);
    ro.observe(box);
    layout();

    return () => {
      ro.disconnect();
      unsub();
      cancelAnimationFrame(raf);
      box.removeEventListener('pointerdown', onDown);
      box.removeEventListener('pointermove', onMove);
      box.removeEventListener('pointerup', onUp);
      box.removeEventListener('pointercancel', onUp);
      box.removeEventListener('wheel', onWheel);
      renderer.dispose();
    };
  }, []);

  // Drop a photo anywhere on the stage.
  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    wrap.current?.classList.remove('dropping');
    const file = [...e.dataTransfer.files].find((f) => f.type.startsWith('image/'));
    if (!file) return;
    const bmp = await createImageBitmap(file);
    store.set({ background: 'custom', customImage: bmp, customLabel: file.name, bgVersion: store.state.bgVersion + 1 });
  };

  return (
    <div
      className="stage"
      ref={wrap}
      onDragOver={(e) => {
        e.preventDefault();
        wrap.current?.classList.add('dropping');
      }}
      onDragLeave={() => wrap.current?.classList.remove('dropping')}
      onDrop={onDrop}
    >
      <canvas ref={canvasRef} className="stage-canvas" />
      <div className="stage-frame" aria-hidden="true" />
      <div ref={selRef} className="sel" style={{ display: 'none' }}>
        <span className="sel-rot" data-handle="rotate" />
        <span className="sel-corner" data-handle="resize" />
      </div>
    </div>
  );
}
