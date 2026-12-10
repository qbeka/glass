import { useEffect, useRef, useState } from 'react';
import { materials, materialNames, resolveParams, type GlassParams, type MaterialName } from '@qbeka/glass';
import { profiles } from '@qbeka/glass/core';
import { backgrounds, type BackgroundId } from '../shared/backgrounds';
import { exportLoop, exportPNG, htmlSnippet, reactSnippet, LOOP_HEIGHT, type PngSize } from './export';
import { cssSnippet, tailwindSnippet, tokens, type CodeFormat } from './code';
import { kitSnippet, sharePreset } from './share';
import { paramValue, store, useHistory, useScene, type Shard, type ShardKind } from './state';
import { Bar, Choice, Curve, Dial, Group, Pill, Swatch, TunePanel } from './tune';

const RANGES: Partial<Record<keyof GlassParams, [number, number, number]>> = {
  frost: [0, 40, 0.5],
  refraction: [0, 2, 0.01],
  depth: [2, 160, 1],
  dispersion: [0, 1, 0.01],
  rim: [0, 1, 0.01],
  specks: [0, 1, 0.01],
  zoom: [0, 0.3, 0.005],
  saturation: [0, 2.5, 0.01],
  tintAmount: [0, 1, 0.01],
  scale: [6, 140, 1],
  shadow: [0, 1, 0.01],
};

/** API param name as a row label: tintAmount reads "tint amount". */
export const labelOf = (k: string) => k.replace(/[A-Z]/g, (c) => ' ' + c.toLowerCase());

const KINDS: [ShardKind, string][] = [
  ['triangle', 'shard'],
  ['disc', 'disc'],
  ['rect', 'rect'],
  ['pill', 'pill'],
];

/** Every control a material exposes, as Tune rows. */
function ParamRows({ material, params, seed, set }: { material: MaterialName; params: GlassParams; seed?: number; set: (k: keyof GlassParams, v: unknown) => void }) {
  const def = materials[material];
  const P = resolveParams(material, { ...params, seed: params.seed ?? seed });
  const tints: string[] = Array.isArray(P.tint) ? P.tint : [P.tint];
  const profile = profiles[def.look.profile];
  return (
    <>
      {'variant' in def.defaults && (
        <Choice label="variant" value={String(P.variant ?? 'regular') as 'regular' | 'clear'} options={[['regular', 'regular'], ['clear', 'clear']]} onChange={(v) => set('variant', v)} />
      )}
      {def.controls.map((k) => {
        if (k === 'tint')
          return tints.map((c, i) => (
            <Swatch
              key={`tint${i}`}
              label={tints.length > 1 ? (i ? 'tint to' : 'tint from') : 'tint'}
              value={c}
              onChange={(v) => {
                const next = [...tints];
                next[i] = v;
                set('tint', next.length > 1 ? (next as [string, string]) : next[0]);
              }}
            />
          ));
        const r = RANGES[k];
        if (!r) return null;
        const extra = k === 'depth' ? <Curve f={profile} title={`${def.look.profile} bezel`} /> : undefined;
        return <Bar key={k} label={labelOf(k)} min={r[0]} max={r[1]} step={r[2]} value={P[k] as number} def={def.defaults[k] as number} onChange={(v) => set(k, v)} extra={extra} />;
      })}
      <Bar label="light" min={-180} max={180} step={1} unit="°" value={P.light} def={def.defaults.light} onChange={(v) => set('light', v)} extra={<Dial deg={P.light} />} />
    </>
  );
}

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif|bmp|svg)(\?.*)?$/i;

/** Image URLs load directly; anything else is a page, screenshotted by the local /api/shot endpoint. */
async function loadUrl(url: string): Promise<{ bmp: ImageBitmap; src: string }> {
  if (IMAGE_EXT.test(new URL(url, location.href).pathname)) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    try {
      await img.decode();
      return { bmp: await createImageBitmap(img), src: url };
    } catch {
      /* not loadable cross-origin: screenshot it instead */
    }
  }
  const r = await fetch(`/api/shot?url=${encodeURIComponent(url)}`);
  if (!r.ok) throw new Error(await r.text());
  const blob = await r.blob();
  return { bmp: await createImageBitmap(blob), src: URL.createObjectURL(blob) };
}

export async function useImageFile(f: File) {
  const bmp = await createImageBitmap(f);
  store.set({ background: 'custom', customImage: bmp, customLabel: f.name, customUrl: URL.createObjectURL(f), bgVersion: store.state.bgVersion + 1 });
}

function BackgroundGroup() {
  const st = useScene();
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const pick = (id: BackgroundId) => store.set({ background: id, bgVersion: st.bgVersion + 1 });
  return (
    <Group label="background">
      <div className="tune-tiles" data-panel="background">
        {backgrounds.map((b) => (
          <button key={b.id} className="tune-tile" data-on={st.background === b.id} onClick={() => pick(b.id)} aria-label={b.label} title={b.label} style={b.src ? { backgroundImage: `url(${b.src})` } : undefined}>
            {!b.src && <span className={b.id === 'poster' ? 'small' : ''}>Aa</span>}
          </button>
        ))}
        {st.customImage && <button className="tune-tile" data-on={st.background === 'custom'} onClick={() => pick('custom')} aria-label="Your image" title={st.customLabel} style={st.customUrl ? { backgroundImage: `url(${st.customUrl})` } : undefined} />}
      </div>
      {(st.background === 'type' || st.background === 'poster') && (
        <div className="tune-field">
          <input className="tune-input" value={st.text} aria-label="Text" onChange={(e) => store.set({ text: e.target.value, bgVersion: st.bgVersion + 1 })} />
        </div>
      )}
      <form
        className="tune-field"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!url.trim()) return;
          setBusy(true);
          setErr('');
          try {
            const { bmp, src } = await loadUrl(url.trim());
            store.set({ background: 'custom', customImage: bmp, customLabel: url, customUrl: src, bgVersion: store.state.bgVersion + 1 });
          } catch {
            setErr('That page would not load');
          } finally {
            setBusy(false);
          }
        }}
      >
        <input className="tune-input" placeholder="Paste an image or page URL" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Background URL" />
        <Pill ghost disabled={busy}>{busy ? 'Loading' : 'Load'}</Pill>
      </form>
      {err && <p className="tune-note">{err}</p>}
      <div className="tune-field">
        <Pill ghost onClick={() => file.current?.click()} data-upload="">
          Upload your own image
        </Pill>
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && useImageFile(e.target.files[0])} />
      </div>
    </Group>
  );
}

const SIZES: [PngSize, string][] = [
  ['1080p', '1080p'],
  ['1440p', '1440p'],
  ['4K', '4K'],
];

function ExportGroup({ say }: { say: (s: string) => void }) {
  const st = useScene();
  const [size, setSize] = useState<PngSize>('1080p');
  const [format, setFormat] = useState<'mp4' | 'webm'>('mp4');
  const [progress, setProgress] = useState<number | null>(null);
  const png = async () => {
    const r = await exportPNG(size);
    say(`PNG ${r.width} × ${r.height} in ${(r.ms / 1000).toFixed(2)} s`);
  };
  const loop = async () => {
    setProgress(0);
    try {
      const r = await exportLoop({ seconds: st.loopSeconds, fps: 60, height: LOOP_HEIGHT[size], format }, setProgress);
      say(`${format.toUpperCase()} ${r.width} × ${r.height} at ${r.fps} fps in ${(r.ms / 1000).toFixed(1)} s`);
    } catch (e) {
      say('The export failed');
      console.warn(e);
    } finally {
      setProgress(null);
    }
  };
  return (
    <Group label="export">
      <div data-panel="export">
        <Choice label="size" value={size} options={SIZES} onChange={setSize} />
        <Choice label="loop" value={format} options={[['mp4', 'mp4'], ['webm', 'webm']]} onChange={setFormat} />
        <Choice label="length" value={String(st.loopSeconds) as '4' | '6' | '8'} options={[['4', '4 s'], ['6', '6 s'], ['8', '8 s']]} onChange={(v) => store.set({ loopSeconds: Number(v) })} />
        <div className="tune-field">
          <Pill ghost onClick={png} data-export="png">
            Save PNG
          </Pill>
          <Pill ghost onClick={loop} disabled={progress !== null} data-export="loop">
            {progress !== null && <i style={{ width: `${progress * 100}%` }} />}
            {progress !== null ? `${Math.round(progress * 100)}%` : 'Save loop'}
          </Pill>
        </div>
      </div>
    </Group>
  );
}

function shardCode(s: Shard, f: CodeFormat): string {
  if (f === 'react') return reactSnippet(s);
  if (f === 'html') return htmlSnippet(s);
  const radius = s.kind === 'disc' ? s.w / 2 : s.kind === 'pill' ? s.h / 2 : s.kind === 'rect' ? Math.min(s.w, s.h) * 0.22 : 32;
  return f === 'css' ? cssSnippet(s.material, s.params, radius) : tailwindSnippet(s.material, s.params, radius, s.w, s.h);
}

const FORMATS: [CodeFormat, string][] = [
  ['react', 'react'],
  ['html', 'html'],
  ['css', 'css'],
  ['tailwind', 'tw'],
];

async function copy(text: string) {
  await navigator.clipboard.writeText(text).catch(() => undefined);
  (window as unknown as { __copied: string }).__copied = text;
}

export function Inspector() {
  const st = useScene();
  const h = useHistory();
  const [format, setFormat] = useState<CodeFormat>('react');
  const [status, setStatus] = useState('');
  const timer = useRef(0);
  const say = (s: string) => {
    setStatus(s);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus(''), 2600);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (!(e.metaKey || e.ctrlKey) || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') return;
      if (e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else store.undo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const sel = st.shards.find((s) => s.id === st.selected);
  const target = sel ?? st.shards[st.shards.length - 1];
  const kit = st.kit;
  const code = () => (st.view === 'components' ? kitSnippet(kit.material, kit.params, format) : target ? shardCode(target, format) : '');

  return (
    <TunePanel
      title="Tune"
      canUndo={h.canUndo}
      canRedo={h.canRedo}
      onUndo={() => store.undo()}
      onRedo={() => store.redo()}
      ab={h.ab}
      onAB={(clear) => store.compare(clear)}
      status={status}
      footer={
        <>
          <Pill ghost onClick={async () => (await copy(sharePreset()), say('Link copied'))} data-share="">
            Share
          </Pill>
          <Pill onClick={async () => (await copy(code()), say(`${FORMATS.find((x) => x[0] === format)![1]} code copied`))} disabled={st.view === 'scene' && !target} data-copy={format}>
            Copy code
          </Pill>
        </>
      }
    >
      {st.view === 'scene' ? (
        <>
          {sel ? (
            <Group label={materials[sel.material].label.toLowerCase()} aside={<ShardActions s={sel} />}>
              <div data-panel="shard">
                <Choice label="shape" value={(['quad', 'pebble', 'hex'].includes(sel.kind) ? 'triangle' : sel.kind) as ShardKind} options={KINDS} onChange={(k) => store.updateShard(sel.id, { kind: k })} />
                <ParamRows material={sel.material} params={sel.params} seed={sel.seed} set={(k, v) => store.updateShard(sel.id, { params: { ...sel.params, [k]: v } })} />
              </div>
            </Group>
          ) : null}
          <BackgroundGroup />
          <ExportGroup say={say} />
        </>
      ) : (
        <>
          <Group label="material">
            <div className="tune-field" style={{ flexWrap: 'wrap' }}>
              <span className="tune-seg" role="radiogroup" aria-label="Material" style={{ flexWrap: 'wrap', flex: '1 1 100%' }}>
                {materialNames.map((m) => (
                  <button key={m} role="radio" aria-checked={kit.material === m} data-on={kit.material === m} onClick={() => store.set({ kit: { material: m, params: {} } })}>
                    {m}
                  </button>
                ))}
              </span>
            </div>
            <div data-panel="kit">
              <ParamRows material={kit.material} params={kit.params} set={(k, v) => store.set({ kit: { ...kit, params: { ...kit.params, [k]: v } } })} />
            </div>
          </Group>
          <BackgroundGroup />
          <Group label="tokens">
            <div className="tune-field">
              <Pill ghost onClick={async () => (await copy(tokens(kit.material, kit.params)), say('Tokens copied'))} data-tokens="">
                Copy tokens
              </Pill>
              <Pill ghost onClick={() => store.set({ kit: { ...kit, params: {} } })}>Reset</Pill>
            </div>
          </Group>
        </>
      )}
      <Group label="code">
        <Choice label="format" value={format} options={FORMATS} onChange={setFormat} />
      </Group>
    </TunePanel>
  );
}

function ShardActions({ s }: { s: Shard }) {
  return (
    <span style={{ display: 'flex', gap: 10 }}>
      <button className="tune-link" onClick={() => store.updateShard(s.id, { seed: (s.seed % 97) + 1 + Math.floor(Math.random() * 3), params: { ...s.params, seed: undefined } })}>
        shuffle
      </button>
      <button className="tune-link" onClick={() => store.updateShard(s.id, { params: {} })}>
        reset
      </button>
    </span>
  );
}

export { paramValue };
