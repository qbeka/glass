import { useEffect, useRef } from 'react';
import { GlassRenderer, type GlassLayer, type ShapeSpec } from '@qbeka/glass';
import { paintScene } from './bg';
import type { BackgroundId } from '../src/shared/backgrounds';
import { NUMERAL_ASPECT, NUMERAL_FONT, NUMERAL_PARAMS, scenes, type SceneDef } from './scenes';

declare global {
  interface Window {
    __filmReady?: boolean;
    __filmDone?: boolean;
    __filmTime?: number;
    __filmDuration?: number;
    __filmSeek?: (t: number) => Promise<void>;
    __filmStep?: (dt: number) => Promise<void>;
  }
}

export const DURATION = 15;
const W = 1920;
const H = 1080;
const BASE = Math.min(W, H * 1.45);

/* Beats. Wipes are a tall liquid bar sweeping across; the next scene shows behind its trailing edge.
   0 s     Liquid: big clear drops already melting together over the sunset, merged by 2 s
   2.3 s   Materials: prism, fluted, rain, smoked, one hard cut each, at least 1.3 s apiece
   7.9 s   Beach: shards spring in over the word and keep gliding while the camera pushes in
   11.3 s  Hero: glass numerals rise in over a deepened dusk; settled by 13.5 s, while a push-in
           keeps building to the last frame, the sky pans, and the light sweeps from 12.9 s */
const B1 = 0;
const MERGED = 2.0;
const W1 = [2.0, 2.6] as const;
const B2 = 2.3;
const FIRST_CUT = 1.7; // the first cut starts under the wipe, so it runs a little longer
const CUT_LEN = 1.3;
const CUT_MATERIALS = ['prism', 'fluted', 'rain', 'smoked'];
const CUT = B2 + FIRST_CUT + CUT_LEN * (CUT_MATERIALS.length - 1);
const B3 = CUT;
const W2 = [10.95, 11.65] as const;
const B4 = 11.3;
const SETTLE = 13.5;
const NUMERALS = '7:41';

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeInOut = (x: number) => {
  x = clamp01(x);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 4);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Underdamped spring step response: 0 at t <= 0, overshoots about 8%, settles near 1.2 s. */
const spring = (t: number) => (t <= 0 ? 0 : 1 - Math.exp(-4.2 * t) * (Math.cos(7.5 * t) + (4.2 / 7.5) * Math.sin(7.5 * t)));

interface Frame {
  bg: HTMLCanvasElement;
  /** Where the background is drawn, in frame px (defaults to the full frame). */
  bgRect?: [number, number, number, number];
  layers: GlassLayer[];
  time: number;
}

export function Film() {
  const out = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let disposed = false;
    const glCanvas = document.createElement('canvas');
    const R = new GlassRenderer(glCanvas);
    const mk = () => Object.assign(document.createElement('canvas'), { width: W, height: H });
    const bufA = mk();
    const bufB = mk();
    const bufC = mk();
    const bgs = new Map<string, HTMLCanvasElement>();
    const all = scenes();
    const byId = new Map(all.map((s) => [s.id, s]));
    // The strongest materials, each held long enough to read
    const cuts: SceneDef[] = CUT_MATERIALS.filter((m) => byId.has(m)).map((m) => byId.get(m)!);
    const beach = byId.get('beach')!;
    let t = 0;
    let stepped = false;
    let raf = 0;

    const bgKey = (s: SceneDef) => (s.bg.kind === 'photo' ? `p:${s.bg.id}` : `t:${s.bg.text}`);
    const bg = (key: string) => bgs.get(key)!;

    /* ---------- the four beats as pure functions of local time ---------- */

    const liquidDrops = (lt: number): Frame => {
      // Two big drops are already bridging at t = 0; a third and fourth glide in and melt in by MERGED
      const u = easeInOut(lt / MERGED);
      const drops = [
        { a: [780, 560], b: [880, 545], s: 380 },
        { a: [1150, 520], b: [1080, 535], s: 300 },
        { a: [1470, 300], b: [1250, 470], s: 170 },
        { a: [520, 860], b: [720, 700], s: 150 },
      ];
      const la = -2.5 + lt * 0.4;
      return {
        bg: bg('p:dusk'),
        time: lt,
        layers: [{
          material: 'liquid',
          params: { variant: 'clear' },
          merge: 130,
          lightDir: [Math.cos(la), Math.sin(la)],
          shapes: drops.map((d, i) => ({
            x: lerp(d.a[0], d.b[0], u) + Math.sin(lt * 1.3 + i * 2) * 8,
            y: lerp(d.a[1], d.b[1], u) + Math.cos(lt * 1.1 + i) * 8,
            width: d.s,
            height: d.s,
            shape: { kind: 'circle' } as ShapeSpec,
          })),
        }],
      };
    };

    const materialCuts = (lt: number): Frame => {
      const i = lt < FIRST_CUT ? 0 : Math.min(cuts.length - 1, 1 + Math.floor((lt - FIRST_CUT) / CUT_LEN));
      const s = cuts[i];
      const p = s.pieces[0];
      const w = p.fw * BASE;
      const h = p.fh * BASE;
      // One continuous drift across every cut, so the hard cuts read as one motion
      const u = clamp01(lt / (CUT - B2));
      const la = -2.6 + u * 2.2;
      return {
        bg: bg(bgKey(s)),
        time: lt,
        layers: [{
          material: s.material,
          lightDir: [Math.cos(la), Math.sin(la)],
          shapes: [{ x: lerp(820, 1100, u), y: lerp(560, 520, u), width: w, height: h, rotation: lerp(-0.05, 0.05, u), shape: p.shape(w, h) }],
        }],
      };
    };

    const beachShards = (lt: number): Frame => {
      // Each shard springs in from off-frame (staggered), then keeps gliding, and the camera
      // pushes in and drifts the whole time, so the beat never reads as a still.
      const offs = [[-620, -380], [560, -520], [640, 260], [-260, 640]];
      const spin = [0.5, -0.3, 0.35, -0.4];
      const z = 1 + 0.018 * lt + 0.006 * lt * lt; // push-in that keeps building
      const camX = -lt * 34; // drift right to left
      const camY = -lt * 10;
      const cam = (x: number, y: number): [number, number] => [W / 2 + (x - W / 2) * z + camX, H / 2 + (y - H / 2) * z + camY];
      return {
        bg: bg(bgKey(beach)),
        bgRect: [W / 2 - (W / 2) * z + camX, H / 2 - (H / 2) * z + camY, W * z, H * z],
        time: lt,
        layers: beach.pieces.map((p, i) => {
          const w = p.fw * BASE * z;
          const h = p.fh * BASE * z;
          // already in flight at the cut, so the first frame of the beat is never empty paper
          const k = spring(lt * 0.95 + 0.32 - i * 0.1);
          const glide = lt - 0.6;
          const [x, y] = cam(
            p.fx * W + offs[i][0] * (1 - k) + Math.sin(glide * 0.9 + i * 1.7) * 48 + glide * (i % 2 ? -24 : 24),
            p.fy * H + offs[i][1] * (1 - k) + Math.cos(glide * 0.8 + i) * 34 - glide * 12,
          );
          return {
            material: p.material ?? beach.material,
            params: p.params,
            lightDir: [Math.cos(-2.4 + lt * 0.5), Math.sin(-2.4 + lt * 0.5)],
            shapes: [{
              x,
              y,
              width: w,
              height: h,
              rotation: (p.rot ?? 0) + (1 - k) * spin[i] + Math.sin(glide * 0.6 + i) * 0.07 + glide * (i % 2 ? 0.02 : -0.02),
              shape: p.shape(w, h),
            }],
          };
        }),
      };
    };

    const hero = (lt: number): Frame => {
      // Rises and grows in, settles at SETTLE, and never holds: a push-in that keeps building to
      // the last frame, a slight lift, the sky panning past, and a light sweep from 12.9 s to the end
      const END = DURATION - B4;
      const u = Math.min(lt, SETTLE - B4);
      const k = easeOut(u / (SETTLE - B4));
      const push = 1 + 0.085 * Math.pow(lt / END, 1.6);
      const h = 720 * lerp(0.82, 1, k) * push;
      const w = h * NUMERAL_ASPECT;
      const sweep = easeInOut((lt - (12.9 - B4)) / (DURATION - 12.9));
      const la = lerp(-3.3, -2.3, k) + sweep * 2.6;
      const lift = 34 * Math.pow(lt / END, 1.3);
      // The sky pans the whole time (faster), so what the tubes bend keeps moving
      const pan = lt * 95;
      return {
        bg: bg('p:dusk-deep'),
        bgRect: [-380 + pan, -70 + lift * 0.4, W + 520, H + 140],
        time: lt,
        layers: [{
          material: 'liquid',
          params: NUMERAL_PARAMS,
          lightDir: [Math.cos(la), Math.sin(la)],
          shapes: [{ x: W / 2, y: lerp(620, 540, k) - lift, width: w, height: h, shape: { kind: 'text', text: NUMERALS, font: NUMERAL_FONT } as ShapeSpec }],
        }],
      };
    };
    /* ---------- compositing ---------- */

    const renderTo = (f: Frame, dst: HTMLCanvasElement) => {
      R.render({ width: W, height: H, scale: 1, background: { source: f.bg, rect: f.bgRect ?? [0, 0, W, H], version: 1 }, layers: f.layers, time: f.time });
      dst.getContext('2d')!.drawImage(glCanvas, 0, 0);
    };

    /** A tall liquid bar sweeps left to right; `next` is revealed behind it. */
    const wipe = (cur: Frame, next: Frame, u: number, dst: HTMLCanvasElement) => {
      renderTo(cur, bufA);
      renderTo(next, bufB);
      const e = easeInOut(u);
      const bw = 300;
      const tilt = 0.14;
      const cx = lerp(-bw * 1.2, W + bw * 1.2, e);
      const g = bufC.getContext('2d')!;
      g.drawImage(bufA, 0, 0);
      g.save();
      g.beginPath();
      // Boundary runs through the bar's centre line, tilted with it
      const dx = Math.tan(tilt) * (H / 2 + 200);
      g.moveTo(-10, -200);
      g.lineTo(cx + dx, -200);
      g.lineTo(cx - dx, H + 200);
      g.lineTo(-10, H + 200);
      g.closePath();
      g.clip();
      g.drawImage(bufB, 0, 0);
      g.restore();
      R.render({
        width: W,
        height: H,
        scale: 1,
        background: { source: bufC, rect: [0, 0, W, H], version: Math.round(u * 1e6) + 1 },
        time: 0,
        layers: [{ material: 'liquid', params: { zoom: 0.04 }, lightDir: [-0.7, -0.7], shapes: [{ x: cx, y: H / 2, width: bw, height: H + 520, rotation: tilt, shape: { kind: 'pill' } }] }],
      });
      dst.getContext('2d')!.drawImage(glCanvas, 0, 0);
    };

    const render = (time: number) => {
      const dst = out.current!;
      if (time < W1[0]) renderTo(liquidDrops(time - B1), dst);
      else if (time < W1[1]) wipe(liquidDrops(time - B1), materialCuts(Math.max(0, time - B2)), (time - W1[0]) / (W1[1] - W1[0]), dst);
      else if (time < CUT) renderTo(materialCuts(time - B2), dst);
      else if (time < W2[0]) renderTo(beachShards(time - B3), dst);
      else if (time < W2[1]) wipe(beachShards(time - B3), hero(Math.max(0, time - B4)), (time - W2[0]) / (W2[1] - W2[0]), dst);
      else renderTo(hero(time - B4), dst);
    };

    const set = (nt: number) => {
      t = Math.min(DURATION, Math.max(0, nt));
      render(t);
      window.__filmTime = t;
      if (t >= DURATION) window.__filmDone = true;
    };
    const frames = (n: number) => new Promise<void>((res) => {
      const go = (k: number) => (k <= 0 ? res() : requestAnimationFrame(() => go(k - 1)));
      go(n);
    });

    window.__filmDuration = DURATION;
    window.__filmSeek = async (nt: number) => {
      stepped = true;
      cancelAnimationFrame(raf);
      set(nt);
      await frames(2);
    };
    window.__filmStep = async (dt: number) => window.__filmSeek!(t + dt);

    (async () => {
      out.current!.width = W;
      out.current!.height = H;
      const need = new Set<string>(['p:dusk', bgKey(beach), ...cuts.map(bgKey)]);
      await Promise.all([...need].map(async (key) => {
        const c = document.createElement('canvas');
        const [kind, v] = [key[0], key.slice(2)];
        const s = [...byId.values()].find((x) => bgKey(x) === key);
        await paintScene(c, s ? s.bg : kind === 'p' ? { kind: 'photo', id: v as BackgroundId } : { kind: 'type', text: v }, W, H, 1);
        bgs.set(key, c);
      }));
      // The hero sits on a deeper, richer dusk so the tubes bend real colour and contrast
      const deep = mk();
      const dg = deep.getContext('2d')!;
      dg.filter = 'brightness(0.72) saturate(1.3) contrast(1.08)';
      dg.drawImage(bg('p:dusk'), 0, 0);
      dg.filter = 'none';
      const vig = dg.createRadialGradient(W / 2, H * 0.5, H * 0.25, W / 2, H * 0.5, W * 0.75);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(0,0,0,0.35)');
      dg.fillStyle = vig;
      dg.fillRect(0, 0, W, H);
      bgs.set('p:dusk-deep', deep);
      await document.fonts.load(NUMERAL_FONT);
      await document.fonts.ready;
      await frames(2);
      if (disposed) return;
      set(0);
      await frames(2);
      window.__filmReady = true;
      let last = 0;
      const loop = (now: number) => {
        if (stepped || disposed) return;
        if (last) set(t + Math.min(0.05, (now - last) / 1000));
        last = now;
        if (t < DURATION) raf = requestAnimationFrame(loop);
      };
      if (!new URLSearchParams(location.search).has('paused')) raf = requestAnimationFrame(loop);
    })();

    // Fit the 1920 x 1080 frame to any viewport (letterboxed); 1:1 at 1920 x 1080
    const fit = () => {
      const k = Math.min(1, innerWidth / W, innerHeight / H);
      const el = box.current!;
      el.style.transform = k < 1 ? `translate(${(innerWidth - W * k) / 2}px, ${(innerHeight - H * k) / 2}px) scale(${k})` : '';
    };
    fit();
    addEventListener('resize', fit);

    return () => {
      disposed = true;
      removeEventListener('resize', fit);
      cancelAnimationFrame(raf);
      R.dispose();
    };
  }, []);

  return (
    <div className="film" ref={box}>
      <canvas className="film-canvas" ref={out} />
    </div>
  );
}

