import { useSyncExternalStore } from 'react';
import { beachPalette, generateShard, materials, resolveParams, type GlassLayer, type GlassParams, type MaterialName, type ShapeSpec } from '@qbeka/glass';
import type { BackgroundId } from '../shared/backgrounds';

/** The scene is authored in a fixed 1920 x 1080 space; the stage and exports scale it. */
export const SCENE_W = 1920;
export const SCENE_H = 1080;

export type ShardKind = 'triangle' | 'quad' | 'pebble' | 'hex' | 'disc' | 'rect' | 'pill';

export interface Shard {
  id: string;
  material: MaterialName;
  params: GlassParams;
  /** Params last used with each other material, so switching back restores them (tint and all). */
  memory?: Partial<Record<MaterialName, GlassParams>>;
  kind: ShardKind;
  seed: number;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  /** Loop drift: integer cycles per loop on each axis, amplitude, phase. */
  drift: { kx: number; ky: number; ax: number; ay: number; px: number; py: number; kr: number; ar: number };
}

export interface SceneState {
  shards: Shard[];
  selected: string | null;
  background: BackgroundId;
  text: string;
  customImage: ImageBitmap | HTMLImageElement | null;
  customLabel: string;
  playing: boolean;
  loopSeconds: number;
  /** Bumps whenever the background must be repainted. */
  bgVersion: number;
}

let nextId = 1;
const id = () => `s${nextId++}`;

function drift(seed: number): Shard['drift'] {
  const r = (n: number) => {
    const x = Math.sin(seed * 9301 + n * 49297) * 233280;
    return x - Math.floor(x);
  };
  return {
    kx: 1,
    ky: r(1) > 0.5 ? 1 : 2,
    ax: 30 + r(2) * 50,
    ay: 24 + r(3) * 40,
    px: r(4) * Math.PI * 2,
    py: r(5) * Math.PI * 2,
    kr: 1,
    ar: 0.03 + r(6) * 0.05,
  };
}

export function makeShard(p: Partial<Shard> & { material: MaterialName }): Shard {
  const seed = p.seed ?? Math.floor(Math.random() * 90) + 1;
  return {
    id: id(),
    params: {},
    kind: p.material === 'beach' ? 'triangle' : 'rect',
    x: SCENE_W / 2,
    y: SCENE_H / 2,
    w: 520,
    h: 400,
    rotation: 0,
    seed,
    drift: drift(seed),
    ...p,
  };
}

/**
 * Default scene: beach shards over a big wordmark with a photo band under its baseline. Every
 * shard straddles type and photo, so whichever material it is switched to has something to bend.
 * The wordmark stays readable: shards sit at the corners and one dips under the bottom of "la".
 */
export function defaultShards(): Shard[] {
  return [
    // The demo hero: a wordmark on white, four tinted shards around it, the big one dipping
    // under the bottom of "la" and the disc grazing the last "s", so both show the burn.
    makeShard({ material: 'beach', kind: 'triangle', seed: 3, x: 170, y: 190, w: 660, h: 520, rotation: 0.55, params: { tint: beachPalette[2], light: -150, seed: 3 } }),
    makeShard({ material: 'beach', kind: 'disc', seed: 5, x: 1610, y: 215, w: 780, h: 780, rotation: 0, params: { tint: beachPalette[0], light: 50, seed: 5 } }),
    makeShard({ material: 'beach', kind: 'triangle', seed: 7, x: 1830, y: 820, w: 440, h: 760, rotation: -0.08, params: { tint: beachPalette[3], light: 170, seed: 7 } }),
    makeShard({ material: 'beach', kind: 'triangle', seed: 11, x: 760, y: 930, w: 940, h: 560, rotation: -0.2, params: { tint: beachPalette[1], light: -30, seed: 11 } }),
  ];
}

export function shapeOf(s: Shard): ShapeSpec {
  switch (s.kind) {
    case 'disc':
      return { kind: 'circle' };
    case 'pill':
      return { kind: 'pill' };
    case 'rect':
      return { kind: 'rect', radius: Math.min(s.w, s.h) * 0.22, smooth: 3 };
    default:
      return generateShard({ width: s.w, height: s.h, seed: s.seed, kind: s.kind });
  }
}

const shapeCache = new Map<string, ShapeSpec>();
export function cachedShape(s: Shard): ShapeSpec {
  const key = `${s.kind}|${s.seed}|${Math.round(s.w)}|${Math.round(s.h)}`;
  let v = shapeCache.get(key);
  if (!v) {
    v = shapeOf(s);
    if (shapeCache.size > 400) shapeCache.clear();
    shapeCache.set(key, v);
  }
  return v;
}

export interface Pose {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  stretch?: [number, number];
}

/** Position of a shard at loop phase t in [0, 1). Integer cycles make t = 1 identical to t = 0. */
export function poseAt(s: Shard, t: number): Pose {
  const d = s.drift;
  const a = Math.PI * 2 * t;
  // Offsets are relative to t = 0 so the authored pose is the first frame.
  return {
    x: s.x + d.ax * (Math.sin(d.kx * a + d.px) - Math.sin(d.px)),
    y: s.y + d.ay * (Math.sin(d.ky * a + d.py) - Math.sin(d.py)),
    w: s.w,
    h: s.h,
    rotation: s.rotation + d.ar * (Math.sin(d.kr * a + d.px * 0.5) - Math.sin(d.px * 0.5)),
  };
}

/**
 * Build renderer layers. Liquid shards that overlap (or nearly touch) are melted into one group.
 */
export function buildLayers(shards: Shard[], poses: (s: Shard) => Pose): GlassLayer[] {
  const n = shards.length;
  const parent = shards.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const P = shards.map(poses);
  for (let i = 0; i < n; i++) {
    if (shards[i].material !== 'liquid') continue;
    for (let j = i + 1; j < n; j++) {
      if (shards[j].material !== 'liquid') continue;
      const ri = Math.min(P[i].w, P[i].h) / 2;
      const rj = Math.min(P[j].w, P[j].h) / 2;
      const Ri = Math.hypot(P[i].w, P[i].h) / 2;
      const Rj = Math.hypot(P[j].w, P[j].h) / 2;
      const dist = Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y);
      if (dist < (ri + Ri) / 2 + (rj + Rj) / 2 + 40) parent[find(j)] = find(i);
    }
  }
  const groups = new Map<number, number[]>();
  shards.forEach((_, i) => {
    const r = find(i);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r)!.push(i);
  });
  // Order groups by their topmost member so z-order is kept.
  const ordered = [...groups.values()].sort((a, b) => Math.max(...a) - Math.max(...b));
  return ordered.map((idx) => {
    const lead = shards[idx[idx.length - 1]];
    return {
      material: lead.material,
      params: { ...lead.params, seed: lead.params.seed ?? lead.seed },
      merge: idx.length > 1 ? 46 : 0,
      shapes: idx.map((i) => ({
        x: P[i].x,
        y: P[i].y,
        width: P[i].w,
        height: P[i].h,
        rotation: P[i].rotation,
        stretch: P[i].stretch,
        shape: cachedShape(shards[i]),
      })),
    };
  });
}

/** Tiny store. */
type Listener = () => void;
class Store {
  state: SceneState = {
    shards: defaultShards(),
    selected: null,
    background: 'type',
    text: 'Glass',
    customImage: null,
    customLabel: '',
    playing: false,
    loopSeconds: 6,
    bgVersion: 1,
  };
  private ls = new Set<Listener>();
  /** Changes that only move shards (no React re-render needed for every frame). */
  version = 0;
  subscribe = (l: Listener) => {
    this.ls.add(l);
    return () => this.ls.delete(l);
  };
  get = () => this.state;
  set(patch: Partial<SceneState>) {
    this.state = { ...this.state, ...patch };
    this.version++;
    this.ls.forEach((l) => l());
  }
  updateShard(id: string, patch: Partial<Shard>, notify = true) {
    const shards = this.state.shards.map((s) => (s.id === id ? { ...s, ...patch } : s));
    if (notify) this.set({ shards });
    else {
      this.state = { ...this.state, shards };
      this.version++;
    }
  }
  selectedShard(): Shard | null {
    return this.state.shards.find((s) => s.id === this.state.selected) ?? null;
  }
}

export const store = new Store();

export function useScene(): SceneState {
  return useSyncExternalStore(store.subscribe, store.get);
}

export function paramValue(s: Shard, key: keyof GlassParams): unknown {
  return resolveParams(s.material, { ...s.params, seed: s.params.seed ?? s.seed })[key];
}

export function defaultsFor(m: MaterialName) {
  return materials[m].defaults;
}
