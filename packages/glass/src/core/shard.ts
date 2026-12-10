import type { Vec2, ShapeSpec } from './sdf';
import { rng } from './rand';

export type ShardKind = 'triangle' | 'quad' | 'pebble' | 'hex' | 'disc';

export interface ShardOptions {
  width: number;
  height: number;
  seed?: number;
  kind?: ShardKind;
  /** 0..1, how soft the corners are. */
  roundness?: number;
}

/**
 * Soft rounded irregular shard, like a piece of tumbled beach glass.
 * Returns a polygon (inset by the rounding) whose rounded outline fills width x height.
 */
export function generateShard(o: ShardOptions): ShapeSpec {
  const r = rng((o.seed ?? 1) * 7919 + 13);
  const kinds: ShardKind[] = ['triangle', 'quad', 'pebble', 'hex', 'triangle'];
  const kind = o.kind ?? kinds[Math.floor(r() * kinds.length)];
  const n = kind === 'triangle' ? 3 : kind === 'quad' ? 4 : kind === 'hex' ? 6 : kind === 'disc' ? 24 : 5;
  const jitter = kind === 'disc' ? 0.02 : kind === 'hex' ? 0.06 : 0.16;
  const rot = r() * Math.PI * 2;
  const raw: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2 + (r() - 0.5) * jitter * 2.2;
    const rad = 1 - r() * jitter * 1.5;
    raw.push([Math.cos(a) * rad, Math.sin(a) * rad]);
  }
  // Normalise into the box.
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of raw) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const roundness = o.roundness ?? 0.55;
  const rounding = kind === 'disc' ? Math.min(o.width, o.height) * 0.12 : roundness * Math.min(o.width, o.height) * 0.22;
  const iw = o.width / 2 - rounding;
  const ih = o.height / 2 - rounding;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const sx = iw / ((maxX - minX) / 2);
  const sy = ih / ((maxY - minY) / 2);
  const points = raw.map(([x, y]) => [(x - cx) * sx, (y - cy) * sy] as Vec2);
  return { kind: 'polygon', points, rounding };
}
