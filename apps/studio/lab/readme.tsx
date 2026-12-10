// The README's React snippets, verbatim, in a page with no CSS of its own (inline layout only).
// tests/api/readme.spec.ts checks every README snippet line appears here and renders cleanly.
// `?reset=1` adds the demo's own button reset, to compare against.
import { createRoot } from 'react-dom/client';
import { Glass } from '@qbeka/glass/react';

const play = () => {};
if (new URLSearchParams(location.search).has('reset')) {
  const st = document.createElement('style');
  st.textContent = 'button[aria-label="Play"] { border: 0; padding: 0; background: transparent; font: inherit; color: var(--glass-fg); appearance: none; display: inline-grid; place-items: center; cursor: pointer; }';
  document.head.append(st);
}

function App() {
  return (
    <div style={{ position: 'relative', width: 1200, height: 520, backgroundImage: 'url(/bg/dusk.jpg)', backgroundSize: 'cover', display: 'flex', gap: 32, alignItems: 'center', justifyContent: 'center', fontFamily: 'system-ui, sans-serif' }}>
      <Glass material="liquid" shape="pill" draggable style={{ width: 240, height: 64, display: 'grid', placeItems: 'center' }}>Search</Glass>
      <Glass material="beach" shape="shard" seed={4} tint={['#8fd19e', '#ffffff']} style={{ width: 320, height: 220 }} />
      <Glass material="frosted" radius={28} frost={24} style={{ width: 240, height: 160 }} />
      <Glass as="button" material="liquid" variant="clear" shape="circle" aria-label="Play" onClick={play} style={{ width: 88, height: 88 }}>Play</Glass>
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
(window as unknown as { __ready: boolean }).__ready = true;
