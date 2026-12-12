import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import { Button, Segmented, SearchField, Slider, Switch, TabBar, Toolbar, ToolbarButton } from '@qbeka/glass/ui';

const q = new URLSearchParams(location.search);
const bg = q.get('bg') ?? 'white';
const BGS: Record<string, string> = {
  white: '#ffffff',
  grey: '#f2f2f7',
  dark: 'radial-gradient(120% 80% at 70% 20%, #4a2a22 0%, #1a1112 55%, #0b0809 100%)',
  palms: '#fff url(/bg/palms.jpg) center / cover no-repeat',
  dusk: '#fff url(/bg/dusk.jpg) center / cover no-repeat',
};
const path = (d: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
const I = { back: path('M15 5 8 12l7 7'), menu: path('M5 8h14M7.5 12h9M10 16h4'), plus: path('M12 5v14M5 12h14'), close: path('M7 7l10 10M17 7 7 17'), heart: path('M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z'), share: path('M12 4v11M8 8l4-4 4 4M6 12v7h12v-7') };

function App() {
  return (
    <div style={{ position: 'fixed', inset: 0, background: BGS[bg], fontFamily: "'Inter Variable', system-ui", display: 'grid', alignContent: 'start', gap: 28, padding: 32 }}>
      <div id="row1" style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
        <Button>Edit</Button>
        <Button icon aria-label="Filter">{I.menu}</Button>
        <Button icon aria-label="Back">{I.back}</Button>
        <Button icon aria-label="Close">{I.close}</Button>
        <Button kind="primary">Done</Button>
        <Button kind="danger">Delete</Button>
        <Button size="sm">Now</Button>
        <Button size="lg" style={{ width: 160 }}>Play</Button>
      </div>
      <div id="row2" style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
        <Segmented aria-label="Range" options={['Day', 'Week', 'Month']} defaultValue="Week" />
        <Switch aria-label="On" defaultChecked />
        <Slider aria-label="Volume" defaultValue={60} style={{ width: 200 }} />
        <SearchField placeholder="Search" aria-label="Search" style={{ width: 220 }} />
        <Toolbar aria-label="Tools">
          <ToolbarButton aria-label="Favourite">{I.heart}</ToolbarButton>
          <ToolbarButton aria-label="Share">{I.share}</ToolbarButton>
        </Toolbar>
      </div>
      <div id="row3">
        <TabBar aria-label="Sections" items={[{ value: 'a', label: 'Calls', icon: I.heart }, { value: 'b', label: 'Contacts', icon: I.share }, { value: 'c', label: 'Keypad', icon: I.menu }]} />
      </div>
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
(window as unknown as { __ready: boolean }).__ready = true;
