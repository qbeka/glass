import { useEffect, useRef } from 'react';
import { beachPalette, type MaterialName } from '@qbeka/glass';
import { Library } from './Library';
import { Inspector, useImageFile } from './Inspector';
import { Gallery } from './Gallery';
import { loadPreset } from './share';
import { Stage, stageApi } from './Stage';
import { exportLoop, exportPNG, reactSnippet, htmlSnippet } from './export';
import { SCENE_H, SCENE_W, makeShard, poseAt, store, useScene, type Shard, type ShardKind } from './state';

/** A spot with content under it: on the headline, across its lower half. */
function contentSpot(s: Shard): Pick<Shard, 'x' | 'y'> {
  const y = SCENE_H * 0.55;
  return { x: Math.min(SCENE_W * 0.72, Math.max(SCENE_W * 0.28, s.x)), y };
}

let addCount = 0;
export function addShard(material?: MaterialName) {
  const st = store.state;
  const sel = store.selectedShard();
  const m = material ?? sel?.material ?? 'liquid';
  addCount++;
  const kind: ShardKind = m === 'beach' ? (addCount % 3 === 0 ? 'disc' : 'triangle') : m === 'liquid' ? (addCount % 2 ? 'pill' : 'disc') : 'rect';
  const w = kind === 'disc' ? 360 : kind === 'pill' ? 460 : 480;
  const h = kind === 'disc' ? 360 : kind === 'pill' ? 180 : 360;
  const s = makeShard({
    material: m,
    kind,
    x: SCENE_W / 2 + ((addCount * 97) % 300) - 150,
    y: SCENE_H / 2 + ((addCount * 61) % 200) - 100,
    w,
    h,
    rotation: m === 'beach' ? ((addCount * 0.7) % 1) - 0.5 : 0,
    params: m === 'beach' ? { tint: beachPalette[addCount % 4], light: -120 + addCount * 40 } : {},
  });
  store.set({ shards: [...st.shards, s], selected: s.id });
}

function removeSelected() {
  const st = store.state;
  if (!st.selected) return;
  store.set({ shards: st.shards.filter((s) => s.id !== st.selected), selected: null });
}

function duplicateSelected() {
  const s = store.selectedShard();
  if (!s) return;
  const c = makeShard({ ...s, x: s.x + 60, y: s.y + 40, seed: s.seed });
  store.set({ shards: [...store.state.shards, c], selected: c.id });
}

export function App() {
  const st = useScene();

  useEffect(() => {
    const url = loadPreset();
    if (url) {
      // A shared link with a background URL: load it the same way the panel does
      fetch(url)
        .then((r) => r.blob())
        .then((b) => useImageFile(new File([b], url)))
        .catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || store.state.view !== 'scene' || t.closest('.tune, dialog')) return;
      const s = store.selectedShard();
      if (e.key === 'n' || e.key === 'a') addShard();
      else if (e.key === 'Backspace' || e.key === 'Delete') removeSelected();
      else if (e.key === 'd' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        duplicateSelected();
      } else if (e.key === ' ') {
        e.preventDefault();
        store.set({ playing: !store.state.playing });
      } else if (e.key === 'Escape') store.set({ selected: null });
      else if (s && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const step = e.shiftKey ? 40 : 8;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        store.updateShard(s.id, { x: s.x + dx, y: s.y + dy });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    // Hooks for measurement scripts and the film recorder.
    const seamCheck = () => {
      let max = 0;
      for (const s of store.state.shards) {
        const a = poseAt(s, 0);
        const b = poseAt(s, 1);
        max = Math.max(max, Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.rotation - b.rotation));
      }
      return max;
    };
    (window as unknown as { __studio: unknown }).__studio = { store, addShard, exportPNG, exportLoop, reactSnippet, htmlSnippet, seamCheck, fps: () => stageApi.fps(), stretch: () => stageApi.stretch(), pick: (m: MaterialName) => pickRef.current(m), contrastUnder: (s: Shard) => stageApi.contrastUnder(s) };
  }, []);

  const pick = (m: MaterialName) => {
    const s = store.selectedShard();
    if (!s) return addShard(m);
    if (m === s.material) return;
    const memory = { ...s.memory, [s.material]: s.params };
    const patch: Partial<Shard> = { material: m, params: memory[m] ?? {}, memory };
    // A clear material over blank paper shows nothing: slide the shard onto the type and photo
    // Clear materials need something to bend: over mostly blank paper the shard moves onto the type
    if (m !== 'beach' && stageApi.contrastUnder(s) < 0.15) Object.assign(patch, contentSpot(s));
    store.updateShard(s.id, patch);
  };

  const pickRef = useRef(pick);
  pickRef.current = pick;

  return (
    <div className="app">
      <header className="top">
        <h1>glass</h1>
        <nav className="views" aria-label="View">
          <button aria-current={st.view === 'scene' ? 'page' : undefined} onClick={() => store.set({ view: 'scene' })}>
            Scene
          </button>
          <button aria-current={st.view === 'components' ? 'page' : undefined} onClick={() => store.set({ view: 'components', selected: null })}>
            Components
          </button>
        </nav>
        <div className="tools">
          {st.view === 'scene' && (
            <>
              <button className="btn" onClick={() => addShard()}>
                Add shard
              </button>
              <button className="btn" onClick={() => store.set({ playing: !st.playing })} aria-pressed={st.playing}>
                {st.playing ? 'Pause' : 'Play'}
              </button>
              <button className="btn" onClick={removeSelected} disabled={!st.selected}>
                Delete
              </button>
            </>
          )}
        </div>
      </header>
      {st.view === 'scene' ? (
        <>
          <main className="center">
            <Stage />
          </main>
          <nav className="strip" aria-label="Materials">
            <Library onPick={pick} />
          </nav>
        </>
      ) : (
        <main className="center components">
          <Gallery />
        </main>
      )}
      <Inspector />
    </div>
  );
}
