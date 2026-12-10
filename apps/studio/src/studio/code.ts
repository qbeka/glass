import { materials, resolveParams, type GlassParams, type MaterialName } from '@qbeka/glass';

export type CodeFormat = 'react' | 'html' | 'css' | 'tailwind';

/** One command, from the GitHub release (the package is not on npm). */
export const INSTALL = 'npm i https://github.com/qbeka/glass/releases/latest/download/qbeka-glass.tgz';

const r3 = (n: number) => Math.round(n * 1000) / 1000;
const fmt = (v: unknown) => (typeof v === 'number' ? String(r3(v)) : JSON.stringify(v).replace(/"/g, "'"));

/** Params that differ from the material default, in a stable order. */
export function changed(material: MaterialName, params: GlassParams): [keyof GlassParams, unknown][] {
  const d = materials[material].defaults as Record<string, unknown>;
  return (Object.entries(params) as [keyof GlassParams, unknown][]).filter(([k, v]) => v !== undefined && JSON.stringify(v) !== JSON.stringify(d[k]));
}

export const jsxProps = (pairs: [string, unknown][]) => pairs.map(([k, v]) => (v === true ? k : typeof v === 'string' ? `${k}="${v}"` : `${k}={${fmt(v)}}`));

const hex = (h: string) => {
  const s = h.replace('#', '');
  const n = parseInt(s.length === 3 ? s.replace(/./g, (c) => c + c) : s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgba = (h: string, a: number) => `rgba(${hex(h).join(', ')}, ${r3(Math.max(0, Math.min(1, a)))})`;

/** The look in plain CSS: blur, saturation, tint, rim and shadow. CSS cannot bend what is behind. */
export function cssDecls(material: MaterialName, params: GlassParams, radius: number): [string, string][] {
  const P = resolveParams(material, params);
  const tint = Array.isArray(P.tint) ? P.tint : [P.tint, P.tint];
  const dark = material === 'smoked' || P.tone === 'dark';
  const a = material === 'beach' ? 0.55 * P.tintAmount + 0.2 : P.tintAmount * 0.85;
  const base = material === 'beach' ? `linear-gradient(${Math.round(P.light + 90)}deg, ${rgba(tint[0], a)}, ${rgba(tint[1], a * 0.5)})` : a > 0.01 ? rgba(tint[0], a) : dark ? 'rgba(20, 20, 20, 0.35)' : 'rgba(255, 255, 255, 0.12)';
  const blur = Math.max(material === 'beach' ? 18 : 0, P.frost);
  const rim = P.rim;
  return [
    ['border-radius', `${r3(radius)}px`],
    ['background', base],
    ['backdrop-filter', `blur(${r3(blur)}px) saturate(${r3(P.saturation)})`],
    ['-webkit-backdrop-filter', `blur(${r3(blur)}px) saturate(${r3(P.saturation)})`],
    ['border', `1px solid rgba(255, 255, 255, ${r3(0.18 + rim * 0.3)})`],
    ['box-shadow', `inset 0 1px 0 rgba(255, 255, 255, ${r3(rim * 0.55)}), inset 0 -1px 0 rgba(255, 255, 255, ${r3(rim * 0.12)}), 0 ${Math.round(4 + P.shadow * 16)}px ${Math.round(12 + P.shadow * 36)}px rgba(0, 0, 0, ${r3(P.shadow * 0.32)})`],
  ];
}

export function cssSnippet(material: MaterialName, params: GlassParams, radius: number, selector = '.glass'): string {
  return `/* ${materials[material].label} glass in plain CSS: blur, tint and rim, without the refraction */\n${selector} {\n${cssDecls(material, params, radius).map(([k, v]) => `  ${k}: ${v};`).join('\n')}\n}\n`;
}

const tw = (v: string) => v.replace(/, /g, ',').replace(/ /g, '_');
export function tailwindClasses(material: MaterialName, params: GlassParams, radius: number): string {
  const d = Object.fromEntries(cssDecls(material, params, radius));
  return [`rounded-[${r3(radius)}px]`, `bg-[${tw(d.background)}]`, `backdrop-blur-[${d['backdrop-filter'].match(/blur\(([^)]+)\)/)![1]}]`, `backdrop-saturate-[${d['backdrop-filter'].match(/saturate\(([^)]+)\)/)![1]}]`, `border`, `border-[${tw(d.border.replace('1px solid ', ''))}]`, `shadow-[${tw(d['box-shadow'])}]`].join(' ');
}

export function tailwindSnippet(material: MaterialName, params: GlassParams, radius: number, w: number, h: number): string {
  return `{/* ${materials[material].label} glass in Tailwind: blur, tint and rim, without the refraction */}\n<div className="w-[${r3(w)}px] h-[${r3(h)}px] ${tailwindClasses(material, params, radius)}" />\n`;
}

/** Design tokens for a material: the resolved params as CSS custom properties and as JSON. */
export function tokens(material: MaterialName, params: GlassParams): string {
  const P = resolveParams(material, params) as Record<string, unknown>;
  const unit: Record<string, string> = { frost: 'px', depth: 'px', scale: 'px', light: 'deg' };
  const kebab = (k: string) => k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
  const css = Object.entries(P)
    .filter(([k]) => k !== 'variant' || material === 'liquid')
    .map(([k, v]) => `  --glass-${kebab(k)}: ${Array.isArray(v) ? v.join(' ') : typeof v === 'number' ? r3(v) + (unit[k] ?? '') : v};`);
  const json = JSON.stringify({ material, ...Object.fromEntries(changed(material, params)) }, null, 2);
  return `:root {\n  --glass-material: ${material};\n${css.join('\n')}\n}\n\n/* createGlass(el, ${json.replace(/\n/g, '\n   ')}) */\n`;
}

/* ---------- presets by URL ---------- */

const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

export function encodePreset(o: unknown): string {
  return b64(JSON.stringify(o));
}
export function decodePreset<T>(s: string): T | null {
  try {
    return JSON.parse(unb64(s)) as T;
  } catch {
    return null;
  }
}
