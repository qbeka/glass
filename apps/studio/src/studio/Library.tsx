import { useEffect, useRef } from 'react';
import { GlassRenderer, generateShard, materialNames, materials, type MaterialName, type ShapeSpec } from '@qbeka/glass';
import { drawCover, loadImage } from '../shared/backgrounds';
import { useScene } from './state';

const TW = 200;
const TH = 140;
const TS = 2;

let thumbRenderer: GlassRenderer | null = null;
const thumbBgs = new Map<string, Promise<HTMLCanvasElement>>();

/** One photo per tile, picked so each material has the kind of detail it bends best. */
const TILE_PHOTO: Record<MaterialName, string> = {
  liquid: 'dusk',
  beach: 'tulips',
  frosted: 'tulips',
  fluted: 'palms',
  ribbed: 'orange',
  prism: 'palms',
  dichroic: 'concrete',
  rain: 'orange',
  ice: 'dusk',
  hammered: 'palms',
  smoked: 'dusk',
};

function miniBackground(photo: string): Promise<HTMLCanvasElement> {
  let p = thumbBgs.get(photo);
  if (!p) {
    p = (async () => {
      const c = document.createElement('canvas');
      c.width = TW * TS;
      c.height = TH * TS;
      const g = c.getContext('2d')!;
      g.scale(TS, TS);
      drawCover(g, await loadImage(`/bg/${photo}.jpg`), TW, TH);
      return c;
    })();
    thumbBgs.set(photo, p);
  }
  return p;
}

function thumbShape(m: MaterialName): { shape: ShapeSpec; w: number; h: number } {
  if (m === 'beach') return { shape: generateShard({ width: 132, height: 112, seed: 4, kind: 'triangle' }), w: 132, h: 112 };
  if (m === 'rain' || m === 'liquid') return { shape: { kind: 'rect', radius: 34, smooth: 3 }, w: 128, h: 96 };
  return { shape: { kind: 'rect', radius: 18, smooth: 3 }, w: 128, h: 96 };
}

async function renderThumb(m: MaterialName, target: HTMLCanvasElement, light: number) {
  if (!thumbRenderer) {
    try {
      thumbRenderer = new GlassRenderer(document.createElement('canvas'));
    } catch {
      return;
    }
  }
  const bg = await miniBackground(TILE_PHOTO[m] ?? 'dusk');
  const { shape, w, h } = thumbShape(m);
  thumbRenderer.render({
    width: TW,
    height: TH,
    scale: TS,
    background: { source: bg, rect: [0, 0, TW, TH] },
    layers: [{ material: m, params: { light, shadow: 0.12, scale: Math.max(10, materials[m].defaults.scale * 0.6), depth: m === 'prism' ? 40 : undefined }, shapes: [{ x: TW / 2, y: TH / 2, width: w, height: h, shape }] }],
  });
  target.width = TW * TS;
  target.height = TH * TS;
  target.getContext('2d')!.drawImage(thumbRenderer.canvas as HTMLCanvasElement, 0, 0);
}

function Tile({ m, active, onPick }: { m: MaterialName; active: boolean; onPick: (m: MaterialName) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const hover = useRef(false);
  useEffect(() => {
    let raf = 0;
    let alive = true;
    const base = materials[m].defaults.light;
    void renderThumb(m, ref.current!, base);
    const el = ref.current!.parentElement!;
    const start = () => {
      hover.current = true;
      const t0 = performance.now();
      const loop = (now: number) => {
        if (!alive || !hover.current) return;
        void renderThumb(m, ref.current!, base + ((now - t0) / 1000) * 120);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    };
    const stop = () => {
      hover.current = false;
      cancelAnimationFrame(raf);
      void renderThumb(m, ref.current!, base);
    };
    el.addEventListener('pointerenter', start);
    el.addEventListener('pointerleave', stop);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      el.removeEventListener('pointerenter', start);
      el.removeEventListener('pointerleave', stop);
    };
  }, [m]);
  return (
    <button className={`tile${active ? ' on' : ''}`} onClick={() => onPick(m)} data-material={m}>
      <canvas ref={ref} />
      <span>{materials[m].label}</span>
    </button>
  );
}

export function Library({ onPick }: { onPick: (m: MaterialName) => void }) {
  const st = useScene();
  const sel = st.shards.find((s) => s.id === st.selected);
  const active = sel?.material ?? null;
  return (
    <div className="library">
      {materialNames.map((m) => (
        <Tile key={m} m={m} active={active === m} onPick={onPick} />
      ))}
    </div>
  );
}

