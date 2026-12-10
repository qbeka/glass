import '../src/shared/numerals.css';
import { generateShard, materialNames, materials, type GlassLayer, type MaterialName, type ShapeSpec } from '@qbeka/glass';
import type { BackgroundId } from '../src/shared/backgrounds';

/** One draggable glass piece, positioned in fractions of the canvas and sized in fractions of `base`. */
export interface PieceDef {
  fx: number;
  fy: number;
  /** Width and height as a fraction of the section's base length. */
  fw: number;
  fh: number;
  rot?: number;
  shape: (w: number, h: number) => ShapeSpec;
  params?: GlassLayer['params'];
  material?: MaterialName;
  /** Position on narrow screens. */
  m?: { fx: number; fy: number };
  /** A control glyph drawn on the glass (it moves and stretches with the piece). */
  glyph?: 'play' | 'search';
  /** Glass numerals: width = height fh x aspect (the glyphs are stretched to fill the box). */
  text?: { text: string; font: string; aspect: number };
}

export interface SceneDef {
  id: string;
  label: string;
  material: MaterialName;
  bg: { kind: 'photo'; id: BackgroundId } | { kind: 'type'; text: string; /** word width as a fraction of the frame */ size?: number };
  pieces: PieceDef[];
  /** Liquid pieces melt together when they touch. */
  merge?: number;
  /** Leave the corner label off (the glass itself is the word). */
  bare?: boolean;
}

export const NUMERAL_FONT = '600 100px "Glass Numerals"';
/** Condensed lock-screen numerals at their natural proportions (ink box of "7:41" in Glass Numerals). */
export const NUMERAL_ASPECT = 1.15;
/** Clear glass tubes: no frost veil, a little colour split and lift (same as the controls clock). */
export const NUMERAL_PARAMS = { variant: 'clear', zoom: 0, frost: 1.5, dispersion: 0.6, saturation: 1.4 } as const;

const photos: BackgroundId[] = ['dusk', 'tulips', 'palms', 'concrete', 'orange'];

const shard = (seed: number, kind: 'triangle' | 'quad' | 'pebble' | 'hex' | 'disc', roundness = 0.7) => (w: number, h: number) =>
  generateShard({ width: w, height: h, seed, kind, roundness });
const rect = (radius: number) => (): ShapeSpec => ({ kind: 'rect', radius, smooth: 2.6 });

const known: Partial<Record<MaterialName, Omit<SceneDef, 'id' | 'label' | 'material'>>> = {
  liquid: {
    bg: { kind: 'photo', id: 'dusk' },
    merge: 70,
    pieces: [
      { fx: 0.4, fy: 0.5, fw: 0.44, fh: 0.17, shape: () => ({ kind: 'pill' }), glyph: 'search', m: { fx: 0.46, fy: 0.36 } },
      { fx: 0.69, fy: 0.5, fw: 0.21, fh: 0.21, shape: () => ({ kind: 'circle' }), glyph: 'play', m: { fx: 0.6, fy: 0.66 } },
    ],
  },
  beach: {
    // The word reads whole: lilac and peach sit in the corners, green arcs over the top right,
    // and only the bottom of "la" dips under the blue shard.
    bg: { kind: 'type', text: 'Glass', size: 0.52 },
    pieces: [
      { fx: 0.04, fy: 0.08, fw: 0.52, fh: 0.44, rot: 0.55, shape: shard(3, 'triangle'), params: { tint: ['#b48cf0', '#ffffff'], seed: 3, light: -120 }, m: { fx: -0.02, fy: 0.06 } },
      { fx: 0.8, fy: -0.14, fw: 0.78, fh: 0.78, shape: () => ({ kind: 'circle' }), params: { tint: ['#8fd19e', '#ffffff'], seed: 5, light: 60 }, m: { fx: 0.96, fy: -0.02 } },
      { fx: 0.97, fy: 0.76, fw: 0.3, fh: 0.66, rot: -0.08, shape: shard(7, 'triangle'), params: { tint: ['#f2a663', '#ffffff'], seed: 7, light: 180 }, m: { fx: 1.04, fy: 0.84 } },
      { fx: 0.24, fy: 1.07, fw: 0.82, fh: 0.56, rot: -0.2, shape: shard(11, 'triangle'), params: { tint: ['#5b9ef0', '#ffffff'], seed: 9, light: -40 }, m: { fx: 0.36, fy: 0.8 } },
    ],
  },
  frosted: { bg: { kind: 'photo', id: 'tulips' }, pieces: [{ fx: 0.5, fy: 0.5, fw: 0.5, fh: 0.36, shape: rect(36) }] },
  fluted: { bg: { kind: 'type', text: 'Glass' }, pieces: [{ fx: 0.52, fy: 0.5, fw: 0.5, fh: 0.6, shape: rect(28) }] },
  prism: { bg: { kind: 'photo', id: 'palms' }, pieces: [{ fx: 0.5, fy: 0.5, fw: 0.46, fh: 0.42, shape: shard(2, 'hex', 0.12) }] },
  dichroic: { bg: { kind: 'type', text: 'Glass' }, pieces: [{ fx: 0.5, fy: 0.5, fw: 0.46, fh: 0.46, shape: () => ({ kind: 'circle' }) }] },
  rain: { bg: { kind: 'photo', id: 'orange' }, pieces: [{ fx: 0.5, fy: 0.5, fw: 0.5, fh: 0.38, shape: rect(32) }] },
  ice: { bg: { kind: 'type', text: 'Glass' }, pieces: [{ fx: 0.5, fy: 0.5, fw: 0.5, fh: 0.42, shape: shard(9, 'pebble', 0.6) }] },
  hammered: { bg: { kind: 'photo', id: 'palms' }, pieces: [{ fx: 0.5, fy: 0.5, fw: 0.5, fh: 0.5, shape: rect(36) }] },
  smoked: { bg: { kind: 'photo', id: 'concrete' }, pieces: [{ fx: 0.5, fy: 0.5, fw: 0.52, fh: 0.4, shape: rect(30) }] },
};

/** One scene per material, in package order. Materials the demo has no tuned layout for get a clean default. */
export function scenes(): SceneDef[] {
  let photo = 0;
  return materialNames.map((m, i): SceneDef => {
    const k = known[m];
    const label = materials[m].label;
    if (k) return { id: m, label, material: m, ...k };
    const usePhoto = i % 2 === 0;
    return {
      id: m,
      label,
      material: m,
      bg: usePhoto ? { kind: 'photo', id: photos[photo++ % photos.length] } : { kind: 'type', text: 'Glass' },
      pieces: [{ fx: 0.5, fy: 0.5, fw: 0.48, fh: 0.38, shape: rect(34) }],
    };
  }).concat([numerals]);
}

/** Closing piece: clock numerals made of clear liquid glass. */
const numerals: SceneDef = {
  id: 'numerals',
  label: '7:41',
  material: 'liquid',
  bare: true,
  bg: { kind: 'photo', id: 'dusk' },
  pieces: [{
    fx: 0.5,
    fy: 0.5,
    fw: 0,
    fh: 0.5,
    text: { text: '7:41', font: NUMERAL_FONT, aspect: NUMERAL_ASPECT },
    params: NUMERAL_PARAMS,
    shape: () => ({ kind: 'text', text: '7:41', font: NUMERAL_FONT }),
  }],
};
