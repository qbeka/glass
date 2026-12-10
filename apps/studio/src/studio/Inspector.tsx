import { useState } from 'react';
import { beachPalette, materials, type GlassParams } from '@qbeka/glass';
import { backgrounds, type BackgroundId } from '../shared/backgrounds';
import { exportLoop, exportPNG, htmlSnippet, reactSnippet, LOOP_HEIGHT, type PngSize } from './export';
import { paramValue, store, useScene, type Shard, type ShardKind } from './state';

const RANGES: Partial<Record<keyof GlassParams, [number, number, number, string]>> = {
  frost: [0, 40, 0.5, 'Frost'],
  refraction: [0, 2, 0.01, 'Refraction'],
  depth: [2, 160, 1, 'Depth'],
  dispersion: [0, 1, 0.01, 'Dispersion'],
  rim: [0, 1, 0.01, 'Rim'],
  specks: [0, 1, 0.01, 'Specks'],
  zoom: [0, 0.3, 0.005, 'Zoom'],
  saturation: [0, 2.5, 0.01, 'Saturation'],
  tintAmount: [0, 1, 0.01, 'Tint amount'],
  scale: [6, 140, 1, 'Scale'],
  shadow: [0, 1, 0.01, 'Shadow'],
};

const KINDS: [ShardKind, string][] = [
  ['triangle', 'Shard'],
  ['disc', 'Disc'],
  ['rect', 'Rect'],
  ['pill', 'Pill'],
];

function Slider({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const pct = ((value - min) / (max - min)) * 100;
  const digits = step >= 1 ? 0 : step >= 0.1 ? 1 : 2;
  return (
    <label className="slider">
      <span className="slider-row">
        <span>{label}</span>
        <span className="num">{value.toFixed(digits)}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} style={{ ['--p' as string]: `${pct}%` }} onChange={(e) => onChange(parseFloat(e.target.value))} />
    </label>
  );
}

function Seg<T extends string>({ value, options, onChange, name }: { value: T; options: [T, string][]; onChange: (v: T) => void; name: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={name}>
      {options.map(([v, l]) => (
        <button key={v} role="radio" aria-checked={v === value} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  );
}

function ShardPanel({ s }: { s: Shard }) {
  const def = materials[s.material];
  const set = (k: keyof GlassParams, v: unknown) => store.updateShard(s.id, { params: { ...s.params, [k]: v } });
  const tint = paramValue(s, 'tint') as string | [string, string];
  const tints: string[] = Array.isArray(tint) ? tint : [tint];
  const kindValue: ShardKind = ['quad', 'pebble', 'hex'].includes(s.kind) ? 'triangle' : s.kind;
  return (
    <section className="panel">
      <h2>{def.label}</h2>
      <Seg name="Shape" value={kindValue} options={KINDS} onChange={(k) => store.updateShard(s.id, { kind: k })} />
      {'variant' in def.defaults && (
        <Seg
          name="Variant"
          value={String(paramValue(s, 'variant' as keyof GlassParams) ?? 'regular')}
          options={[
            ['regular', 'Regular'],
            ['clear', 'Clear'],
          ]}
          onChange={(v) => set('variant' as keyof GlassParams, v)}
        />
      )}
      {def.controls.map((k) => {
        if (k === 'tint') {
          return (
            <div className="field" key={k}>
              <span>Tint</span>
              <div className="swatches">
                {tints.map((c, i) => (
                  <input
                    key={i}
                    type="color"
                    value={c}
                    aria-label={tints.length > 1 ? `Tint ${i + 1}` : 'Tint'}
                    onChange={(e) => {
                      const next = [...tints];
                      next[i] = e.target.value;
                      set('tint', next.length > 1 ? (next as [string, string]) : next[0]);
                    }}
                  />
                ))}
                {s.material === 'beach' &&
                  beachPalette.map((p) => (
                    <button key={p[0]} className="chip" style={{ background: p[0] }} aria-label={p[0]} onClick={() => set('tint', p)} />
                  ))}
              </div>
            </div>
          );
        }
        if ((k as string) === 'seed' || (k as string) === 'variant') return null;
        const r = RANGES[k];
        if (!r) return null;
        return <Slider key={k} label={r[3]} min={r[0]} max={r[1]} step={r[2]} value={paramValue(s, k) as number} onChange={(v) => set(k, v)} />;
      })}
      <Slider label="Light" min={-180} max={180} step={1} value={paramValue(s, 'light') as number} onChange={(v) => set('light', v)} />
      <div className="row">
        <button className="btn" onClick={() => store.updateShard(s.id, { seed: (s.seed % 97) + 1 + Math.floor(Math.random() * 3), params: { ...s.params, seed: undefined } })}>
          Shuffle
        </button>
        <button className="btn" onClick={() => store.updateShard(s.id, { params: {} })}>
          Reset
        </button>
      </div>
    </section>
  );
}

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif|bmp|svg)(\?.*)?$/i;

/** Image URLs load directly; anything else is a page, screenshotted by the local /api/shot endpoint. */
async function loadUrl(url: string): Promise<ImageBitmap> {
  if (IMAGE_EXT.test(new URL(url, location.href).pathname)) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    try {
      await img.decode();
      return await createImageBitmap(img);
    } catch {
      /* not loadable cross-origin: screenshot it instead */
    }
  }
  const r = await fetch(`/api/shot?url=${encodeURIComponent(url)}`);
  if (!r.ok) throw new Error(await r.text());
  return createImageBitmap(await r.blob());
}

function BackgroundPanel() {
  const st = useScene();
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const pick = (id: BackgroundId) => store.set({ background: id, bgVersion: st.bgVersion + 1 });
  return (
    <section className="panel">
      <h2>Background</h2>
      <div className="bgs">
        {backgrounds.map((b) => (
          <button
            key={b.id}
            className={`bg${st.background === b.id ? ' on' : ''}`}
            onClick={() => pick(b.id)}
            aria-label={b.label}
            title={b.label}
            style={b.src ? { backgroundImage: `url(${b.src})` } : undefined}
          >
            {!b.src && <span className={b.id}>Aa</span>}
          </button>
        ))}
        {st.customImage && <button className={`bg custom${st.background === 'custom' ? ' on' : ''}`} onClick={() => pick('custom')} aria-label="Your image" title={st.customLabel} />}
      </div>
      {(st.background === 'type' || st.background === 'poster') && (
        <input className="text" value={st.text} aria-label="Text" onChange={(e) => store.set({ text: e.target.value, bgVersion: st.bgVersion + 1 })} />
      )}
      <form
        className="url"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!url.trim()) return;
          setBusy(true);
          setErr('');
          try {
            const bmp = await loadUrl(url.trim());
            store.set({ background: 'custom', customImage: bmp, customLabel: url, bgVersion: store.state.bgVersion + 1 });
          } catch {
            setErr('Could not load that page');
          } finally {
            setBusy(false);
          }
        }}
      >
        <input placeholder="Paste a URL" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="URL" />
        <button className="btn" disabled={busy}>{busy ? '...' : 'Load'}</button>
      </form>
      {err && <p className="err">{err}</p>}
      <label className="btn file">
        Upload photo
        <input
          type="file"
          accept="image/*"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const bmp = await createImageBitmap(f);
            store.set({ background: 'custom', customImage: bmp, customLabel: f.name, bgVersion: store.state.bgVersion + 1 });
          }}
        />
      </label>
    </section>
  );
}

const SIZES: [PngSize, string][] = [
  ['1080p', '1080p'],
  ['1440p', '1440p'],
  ['4K', '4K'],
];

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="labelled">
      <span>{label}</span>
      {children}
    </div>
  );
}

function ExportPanel() {
  const st = useScene();
  const sel = st.shards.find((s) => s.id === st.selected) ?? st.shards[st.shards.length - 1];
  const [size, setSize] = useState<PngSize>('1080p');
  const [format, setFormat] = useState<'mp4' | 'webm'>('mp4');
  const [progress, setProgress] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState('');
  const copy = async (kind: 'react' | 'html') => {
    if (!sel) return;
    await navigator.clipboard.writeText(kind === 'react' ? reactSnippet(sel) : htmlSnippet(sel)).catch(() => undefined);
    setCopied(kind);
    setTimeout(() => setCopied(''), 1400);
  };
  const png = async () => {
    const r = await exportPNG(size);
    setNote(`PNG ${r.width} × ${r.height} in ${(r.ms / 1000).toFixed(2)} s`);
  };
  const loop = async () => {
    setProgress(0);
    try {
      const r = await exportLoop({ seconds: st.loopSeconds, fps: 60, height: LOOP_HEIGHT[size], format }, setProgress);
      setNote(`${format.toUpperCase()} ${r.width} × ${r.height} at ${r.fps} fps in ${(r.ms / 1000).toFixed(1)} s`);
    } catch (e) {
      setNote('Export failed');
      console.warn(e);
    } finally {
      setProgress(null);
    }
  };
  return (
    <section className="panel" data-panel="export">
      <h2>Export</h2>
      <Field label="Size">
        <Seg name="Size" value={size} options={SIZES} onChange={setSize} />
      </Field>
      <Field label="Loop">
        <div className="pair">
          <Seg name="Format" value={format} options={[['mp4', 'MP4'], ['webm', 'WebM']]} onChange={setFormat} />
          <Seg name="Length" value={String(st.loopSeconds) as '4' | '6' | '8'} options={[['4', '4 s'], ['6', '6 s'], ['8', '8 s']]} onChange={(v) => store.set({ loopSeconds: Number(v) })} />
        </div>
      </Field>
      {progress === null ? (
        <div className="row">
          <button className="btn primary" onClick={png} data-export="png">
            PNG
          </button>
          <button className="btn primary" onClick={loop} data-export="loop">
            Loop
          </button>
        </div>
      ) : (
        <div className="progress" role="progressbar" aria-valuenow={Math.round(progress * 100)}>
          <i style={{ transform: `scaleX(${progress})` }} />
          <span>{Math.round(progress * 100)}%</span>
        </div>
      )}
      {note && <p className="note">{note}</p>}
      <Field label="Code">
        <div className="row">
          <button className="btn" onClick={() => copy('react')} disabled={!sel} data-copy="react">
            {copied === 'react' ? 'Copied' : 'React'}
          </button>
          <button className="btn" onClick={() => copy('html')} disabled={!sel} data-copy="html">
            {copied === 'html' ? 'Copied' : 'HTML'}
          </button>
        </div>
      </Field>
    </section>
  );
}

export function Inspector() {
  const st = useScene();
  const sel = st.shards.find((s) => s.id === st.selected);
  return (
    <aside className="rail right">
      {sel && <ShardPanel s={sel} />}
      <BackgroundPanel />
      <ExportPanel />
    </aside>
  );
}
