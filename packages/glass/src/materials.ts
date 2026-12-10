import type { ProfileName } from './core/optics';

export type MaterialName = 'liquid' | 'beach' | 'frosted' | 'fluted' | 'ribbed' | 'prism' | 'dichroic' | 'rain' | 'ice' | 'hammered' | 'smoked';

/** Public, minimal parameters. Every one has a good default per material. */
export interface GlassParams {
  /** Tint colour, or two colours for a gradient (beach). Hex. */
  tint?: string | [string, string];
  /** Tint strength 0..1. */
  tintAmount?: number;
  /** Blur radius of the frost in px. 0 = clear. */
  frost?: number;
  /** Refraction strength multiplier. 1 = physical. */
  refraction?: number;
  /** Bezel width in px: how far the curved edge reaches in. */
  depth?: number;
  /** Chromatic dispersion 0..1. */
  dispersion?: number;
  /** Rim and specular highlight strength 0..1. */
  rim?: number;
  /** Specks and scratches 0..1. */
  specks?: number;
  /** Light angle in degrees, 0 = from the right, -90 = from the top. */
  light?: number;
  /** Interior magnification 0..0.3. */
  zoom?: number;
  /** Colour saturation of what is behind. 1 = unchanged. */
  saturation?: number;
  /** Drop shadow 0..1. */
  shadow?: number;
  /** Pattern scale for fluted, ribbed, rain and ice, in px. */
  scale?: number;
  /** Seed for specks, droplets, crackle and shard shapes. */
  seed?: number;
  /** Adaptive tone for liquid: auto picks light or dark from what is behind. */
  tone?: 'auto' | 'light' | 'dark';
  /** Liquid only: regular (frosted, for controls) or clear (lensing, for media). */
  variant?: 'regular' | 'clear';
}

/** Internal look constants. Not exposed: these are what make each material itself. */
export interface MaterialLook {
  id: number;
  profile: ProfileName;
  ior: number;
  thickness: number;
  /** Extra air gap between glass and content, px. Makes small lenses (droplets) bend more. */
  gap: number;
  milk: number;
  grain: number;
  rimColor: string;
  rimWidth: number;
  specular: number;
  fresnel: number;
  brightness: number;
  edgeDark: number;
  mergeable: boolean;
  /** Ribs run across x (0) or y (1). */
  ribAxis?: number;
}

export interface MaterialDef {
  name: MaterialName;
  label: string;
  defaults: Required<Omit<GlassParams, 'tint' | 'tone' | 'variant'>> & { tint: string | [string, string]; tone: 'auto' | 'light' | 'dark'; variant?: 'regular' | 'clear' };
  /** Presets applied on top of the defaults by `variant`. */
  variants?: Record<string, GlassParams>;
  look: MaterialLook;
  /** Which params the studio shows for this material. */
  controls: (keyof GlassParams)[];
}

const base = {
  tintAmount: 0,
  frost: 0,
  refraction: 1,
  depth: 24,
  dispersion: 0.2,
  rim: 0.6,
  specks: 0,
  light: -135,
  zoom: 0,
  saturation: 1.2,
  shadow: 0.25,
  scale: 24,
  seed: 1,
  tone: 'auto' as const,
};

export const materials: Record<MaterialName, MaterialDef> = {
  liquid: {
    name: 'liquid',
    label: 'Liquid',
    defaults: { ...base, variant: 'regular', tint: '#ffffff', tintAmount: 0, frost: 10, depth: 22, dispersion: 0.3, rim: 0.75, zoom: 0.05, saturation: 1.5, shadow: 0.4 },
    variants: {
      regular: { frost: 10, zoom: 0.05, saturation: 1.5 },
      clear: { frost: 0.6, zoom: 0.1, saturation: 1.25 },
    },
    look: { id: 0, profile: 'squircle', ior: 1.5, thickness: 46, gap: 0, milk: 0, grain: 0, rimColor: '#ffffff', rimWidth: 0.6, specular: 1, fresnel: 0.06, brightness: 1.04, edgeDark: 0, mergeable: true },
    controls: ['variant', 'frost', 'refraction', 'depth', 'dispersion', 'rim', 'zoom', 'tint', 'tintAmount'],
  },
  beach: {
    name: 'beach',
    label: 'Beach',
    defaults: { ...base, tint: ['#8fd19e', '#ffffff'], tintAmount: 0.85, frost: 22, depth: 12, refraction: 1, dispersion: 0.8, rim: 0.85, specks: 0.25, light: -120, saturation: 1.05, shadow: 0 },
    look: { id: 1, profile: 'circle', ior: 1.52, thickness: 16, gap: 0, milk: 0.2, grain: 0.045, rimColor: '#b5763a', rimWidth: 1.1, specular: 0.45, fresnel: 0.1, brightness: 1.06, edgeDark: 0, mergeable: false },
    controls: ['tint', 'tintAmount', 'frost', 'specks', 'rim', 'depth', 'dispersion'],
  },
  frosted: {
    name: 'frosted',
    label: 'Frosted',
    defaults: { ...base, tint: '#ffffff', tintAmount: 0.18, frost: 18, depth: 6, refraction: 0.6, dispersion: 0, rim: 0.7, saturation: 1.8, shadow: 0.18 },
    look: { id: 2, profile: 'circle', ior: 1.5, thickness: 4, gap: 0, milk: 0.08, grain: 0.035, rimColor: '#ffffff', rimWidth: 1, specular: 0.35, fresnel: 0.05, brightness: 1.03, edgeDark: 0.06, mergeable: false },
    controls: ['tint', 'tintAmount', 'frost', 'saturation', 'rim'],
  },
  fluted: {
    name: 'fluted',
    label: 'Fluted',
    defaults: { ...base, tint: '#f4f7f6', tintAmount: 0.06, frost: 1.2, depth: 8, refraction: 1, dispersion: 0.25, rim: 0.7, scale: 40, saturation: 1.1, shadow: 0.2 },
    look: { id: 3, profile: 'circle', ior: 1.5, thickness: 8, gap: 22, milk: 0.05, grain: 0, rimColor: '#ffffff', rimWidth: 1, specular: 0.6, fresnel: 0.08, brightness: 1.03, edgeDark: 0.08, mergeable: false },
    controls: ['scale', 'refraction', 'frost', 'dispersion', 'rim', 'tint', 'tintAmount'],
  },
  ribbed: {
    name: 'ribbed',
    label: 'Ribbed',
    defaults: { ...base, tint: '#f2f5f7', tintAmount: 0.1, frost: 2.4, depth: 8, refraction: 0.8, dispersion: 0.15, rim: 0.6, scale: 14, saturation: 1.05, shadow: 0.2 },
    look: { id: 3, profile: 'circle', ior: 1.5, thickness: 8, gap: 12, milk: 0.08, grain: 0.02, rimColor: '#ffffff', rimWidth: 1, specular: 0.5, fresnel: 0.08, brightness: 1.03, edgeDark: 0.06, mergeable: false, ribAxis: 1 },
    controls: ['scale', 'refraction', 'frost', 'dispersion', 'rim', 'tint', 'tintAmount'],
  },
  prism: {
    name: 'prism',
    label: 'Prism',
    defaults: { ...base, tint: '#ffffff', tintAmount: 0, frost: 0.6, depth: 70, refraction: 1, dispersion: 1, rim: 0.9, saturation: 1.25, shadow: 0.22 },
    look: { id: 4, profile: 'chamfer', ior: 1.7, thickness: 90, gap: 0, milk: 0.02, grain: 0, rimColor: '#ffffff', rimWidth: 1, specular: 1.2, fresnel: 0.18, brightness: 1.05, edgeDark: 0.1, mergeable: false },
    controls: ['depth', 'dispersion', 'refraction', 'rim', 'frost'],
  },
  dichroic: {
    name: 'dichroic',
    label: 'Dichroic',
    defaults: { ...base, tint: '#ffffff', tintAmount: 0.6, frost: 1.5, depth: 20, refraction: 1, dispersion: 0.4, rim: 0.7, saturation: 1.15, shadow: 0.22 },
    look: { id: 5, profile: 'squircle', ior: 1.5, thickness: 22, gap: 0, milk: 0.0, grain: 0, rimColor: '#ffffff', rimWidth: 1, specular: 0.8, fresnel: 0.25, brightness: 1.02, edgeDark: 0.06, mergeable: false },
    controls: ['tintAmount', 'frost', 'depth', 'refraction', 'rim'],
  },
  rain: {
    name: 'rain',
    label: 'Rain',
    defaults: { ...base, tint: '#eef3f5', tintAmount: 0.12, frost: 9, depth: 10, refraction: 1, dispersion: 0.2, rim: 0.6, scale: 30, saturation: 1.05, shadow: 0.18 },
    look: { id: 6, profile: 'circle', ior: 1.33, thickness: 8, gap: 26, milk: 0.12, grain: 0.012, rimColor: '#ffffff', rimWidth: 1, specular: 1, fresnel: 0.1, brightness: 1.03, edgeDark: 0.08, mergeable: false },
    controls: ['scale', 'frost', 'refraction', 'rim', 'tintAmount', 'seed'],
  },
  ice: {
    name: 'ice',
    label: 'Ice',
    defaults: { ...base, tint: '#dff1fb', tintAmount: 0.12, frost: 2.5, depth: 16, refraction: 1, dispersion: 0.3, rim: 0.7, scale: 70, saturation: 0.95, shadow: 0.2 },
    look: { id: 7, profile: 'circle', ior: 1.31, thickness: 16, gap: 0, milk: 0.06, grain: 0.015, rimColor: '#ffffff', rimWidth: 1, specular: 0.9, fresnel: 0.15, brightness: 1.04, edgeDark: 0.06, mergeable: false },
    controls: ['scale', 'frost', 'refraction', 'tintAmount', 'rim', 'seed'],
  },
  hammered: {
    name: 'hammered',
    label: 'Hammered',
    defaults: { ...base, tint: '#f3f6f4', tintAmount: 0.05, frost: 0.8, depth: 10, refraction: 1, dispersion: 0.25, rim: 0.7, scale: 34, saturation: 1.08, shadow: 0.2 },
    look: { id: 8, profile: 'circle', ior: 1.5, thickness: 10, gap: 18, milk: 0.03, grain: 0, rimColor: '#ffffff', rimWidth: 1, specular: 0.9, fresnel: 0.1, brightness: 1.03, edgeDark: 0.06, mergeable: false },
    controls: ['scale', 'refraction', 'frost', 'dispersion', 'rim', 'seed'],
  },
  smoked: {
    name: 'smoked',
    label: 'Smoked',
    defaults: { ...base, tint: '#2b2622', tintAmount: 0.9, frost: 0, depth: 14, refraction: 1, dispersion: 0.15, rim: 0.8, saturation: 1.15, shadow: 0.25 },
    look: { id: 9, profile: 'circle', ior: 1.52, thickness: 14, gap: 0, milk: 0, grain: 0, rimColor: '#ffffff', rimWidth: 1, specular: 1, fresnel: 0.06, brightness: 1, edgeDark: 0, mergeable: false },
    controls: ['tint', 'tintAmount', 'frost', 'refraction', 'rim'],
  },
};

export const materialNames = Object.keys(materials) as MaterialName[];

export type ResolvedParams = MaterialDef['defaults'];

export function resolveParams(material: MaterialName, params: GlassParams = {}): ResolvedParams {
  const def = materials[material] ?? materials.liquid;
  const out = { ...def.defaults } as ResolvedParams;
  const variant = params.variant ?? def.defaults.variant;
  if (variant && def.variants?.[variant]) Object.assign(out, def.variants[variant], { variant });
  for (const k of Object.keys(params) as (keyof GlassParams)[]) {
    const v = params[k];
    if (v !== undefined) (out as Record<string, unknown>)[k] = v;
  }
  return out;
}

/** Pastel palette from the reference: green, blue, lilac, peach. */
export const beachPalette: [string, string][] = [
  ['#8fd19e', '#ffffff'],
  ['#5b9ef0', '#ffffff'],
  ['#b48cf0', '#ffffff'],
  ['#f2a663', '#ffffff'],
];
