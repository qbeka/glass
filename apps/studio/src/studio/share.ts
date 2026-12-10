import { materials, type GlassParams, type MaterialName } from '@qbeka/glass';
import type { BackgroundId } from '../shared/backgrounds';
import { changed, cssSnippet, decodePreset, encodePreset, jsxProps, tailwindSnippet, INSTALL, type CodeFormat } from './code';
import { makeShard, store, type SceneState, type ShardKind } from './state';

/** Glass props for the gallery's material, as JSX attributes on a kit component. */
export function kitProps(material: MaterialName, params: GlassParams): string {
  const rest = changed(material, params);
  const parts = [`material="${material}"`];
  if (rest.length) parts.push(`glass={{ ${rest.map(([k, v]) => `${k}: ${typeof v === 'string' ? `'${v}'` : JSON.stringify(v).replace(/"/g, "'")}`).join(', ')} }}`);
  return parts.join(' ');
}

/** Code for the whole kit in the gallery's material. */
export function kitSnippet(material: MaterialName, params: GlassParams, f: CodeFormat): string {
  const rest = changed(material, params);
  if (f === 'react') {
    const attrs = [`material="${material}"`, ...jsxProps(rest as [string, unknown][])].join(' ');
    return `// ${INSTALL}\nimport { GlassProvider, Button, Card, Switch } from '@qbeka/glass/ui';\n\nexport function Settings() {\n  return (\n    <GlassProvider ${attrs}>\n      <Card style={{ width: 320 }}>\n        <Switch aria-label="Wi-Fi" defaultChecked />\n        <Button kind="primary">Save</Button>\n      </Card>\n    </GlassProvider>\n  );\n}\n`;
  }
  if (f === 'html') {
    const opts = [`material: '${material}'`, ...rest.map(([k, v]) => `${k}: ${typeof v === 'string' ? `'${v}'` : JSON.stringify(v).replace(/"/g, "'")}`)];
    return `<!-- ${INSTALL} -->\n<button data-glass style="height:40px;padding:0 16px;border-radius:8px;font:500 14px system-ui">Save</button>\n<div data-glass style="width:320px;height:180px;border-radius:18px"></div>\n<script type="module">\n  import { createGlass } from '@qbeka/glass';\n  for (const el of document.querySelectorAll('[data-glass]')) {\n    createGlass(el, { ${opts.join(', ')} });\n  }\n</script>\n`;
  }
  return f === 'css' ? cssSnippet(material, params, 12) : tailwindSnippet(material, params, 12, 320, 180);
}

/* ---------- share links ---------- */

interface Preset {
  v: 1;
  view: SceneState['view'];
  bg: BackgroundId;
  text: string;
  url?: string;
  kit: SceneState['kit'];
  shards: [MaterialName, GlassParams, ShardKind, number, number, number, number, number, number][];
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** A link that reopens the studio exactly as it is (custom uploads excepted). */
export function sharePreset(): string {
  const s = store.state;
  const url = s.background === 'custom' && /^https?:/.test(s.customLabel) ? s.customLabel : undefined;
  const p: Preset = {
    v: 1,
    view: s.view,
    bg: s.background === 'custom' && !url ? 'type' : s.background,
    text: s.text,
    url,
    kit: s.kit,
    shards: s.shards.map((x) => [x.material, x.params, x.kind, x.seed, r1(x.x), r1(x.y), r1(x.w), r1(x.h), Math.round(x.rotation * 1e4) / 1e4]),
  };
  const link = `${location.origin}${location.pathname}#p=${encodePreset(p)}`;
  history.replaceState(null, '', link);
  return link;
}

/** Applies a #p= preset from the URL. Returns a background URL to load, if the preset had one. */
export function loadPreset(): string | null {
  const m = /[#&]p=([^&]+)/.exec(location.hash);
  if (!m) return null;
  const p = decodePreset<Preset>(m[1]);
  if (!p || p.v !== 1 || !Array.isArray(p.shards)) return null;
  const known = (x: string): x is MaterialName => x in materials;
  store.set({
    view: p.view === 'components' ? 'components' : 'scene',
    background: p.url ? 'type' : p.bg,
    text: typeof p.text === 'string' ? p.text : 'Glass',
    kit: p.kit && known(p.kit.material) ? p.kit : store.state.kit,
    shards: p.shards.filter((x) => known(x[0])).map(([material, params, kind, seed, x, y, w, h, rotation]) => makeShard({ material, params, kind, seed, x, y, w, h, rotation })),
    selected: null,
    bgVersion: store.state.bgVersion + 1,
  });
  store.past = [];
  return p.url ?? null;
}
