import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { retone, type GlassParams, type MaterialName } from '@qbeka/glass';
import { Alert, Badge, Button, Card, Dialog, GlassContainer, GlassProvider, Input, Menu, NavBar, SearchField, Segmented, Select, Sheet, Slider, Switch, TabBar, Tabs, Toast, Toolbar, ToolbarButton, ToolbarSeparator, Tooltip, Glass } from '@qbeka/glass/ui';
import { materialNames } from '@qbeka/glass';
import { backgrounds, paintBackground } from '../shared/backgrounds';
import { changed, INSTALL, jsxProps } from './code';
import { store, useScene } from './state';

const ICONS: Record<string, string> = {
  back: '<path d="M10 3 5 8l5 5" />',
  plus: '<path d="M8 3v10M3 8h10" />',
  share: '<path d="M8 2v8M5 5l3-3 3 3M4 8v5h8V8" />',
  heart: '<path d="M8 13.5S2.5 10 2.5 6.2A2.7 2.7 0 0 1 8 4.8a2.7 2.7 0 0 1 5.5 1.4C13.5 10 8 13.5 8 13.5Z" />',
  trash: '<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 8.5h5.6l.7-8.5" />',
  mic: '<rect x="6" y="2" width="4" height="7.5" rx="2" /><path d="M3.8 8a4.2 4.2 0 0 0 8.4 0M8 12.2V14" />',
  home: '<path d="M2.5 7.5 8 3l5.5 4.5V13h-3.5V9.5h-4V13H2.5Z" />',
  grid: '<rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" /><rect x="9" y="2.5" width="4.5" height="4.5" rx="1" /><rect x="2.5" y="9" width="4.5" height="4.5" rx="1" /><rect x="9" y="9" width="4.5" height="4.5" rx="1" />',
  search: '<circle cx="7" cy="7" r="4.6" /><path d="m10.5 10.5 3.2 3.2" />',
  user: '<circle cx="8" cy="5.5" r="2.7" /><path d="M2.8 13.5a5.2 5.2 0 0 1 10.4 0" />',
};
const svgSrc = (name: string) => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
function Icon({ name }: { name: string }) {
  return <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[name] }} />;
}

const ROW = { display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'center' } as const;
const ROW_SRC = "{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'center' }";
const SEARCH_SRC = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
  <circle cx="7" cy="7" r="4.5" />
  <path d="m10.5 10.5 3 3" />
</svg>`;
const PLUS_SRC = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
  <path d="M8 3v10M3 8h10" />
</svg>`;

function MergeDemo() {
  const [apart, setApart] = useState(false);
  return (
    <div style={{ display: 'grid', justifyItems: 'center', gap: 18 }}>
      <GlassContainer style={{ gap: apart ? 30 : 0, transition: 'gap 460ms cubic-bezier(0.34, 1.3, 0.64, 1)' }}>
        <Button icon size="lg" aria-label="Favourite"><Icon name="heart" /></Button>
        <Button icon size="lg" aria-label="Share"><Icon name="share" /></Button>
        <Button icon size="lg" aria-label="Delete"><Icon name="trash" /></Button>
      </GlassContainer>
      <Button size="sm" kind="ghost" onClick={() => setApart((a) => !a)}>{apart ? 'Merge' : 'Split'}</Button>
    </div>
  );
}

function AlertDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open alert</Button>
      <Alert open={open} onOpenChange={setOpen} title="Turn on notifications" footer={<><Button kind="primary" onClick={() => setOpen(false)}>Allow</Button><Button onClick={() => setOpen(false)}>Not now</Button></>}>
        Hear when a friend shares a board with you
      </Alert>
    </>
  );
}

function Modal({ sheet }: { sheet?: boolean }) {
  const [open, setOpen] = useState(false);
  const M = sheet ? Sheet : Dialog;
  return (
    <>
      <Button onClick={() => setOpen(true)}>{sheet ? 'Open sheet' : 'Open dialog'}</Button>
      <M
        open={open}
        onOpenChange={setOpen}
        title={sheet ? 'Share' : 'Delete project'}
        footer={
          <>
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button kind={sheet ? 'primary' : 'danger'} onClick={() => setOpen(false)}>{sheet ? 'Copy link' : 'Delete'}</Button>
          </>
        }
      >
        {sheet ? 'Anyone with the link can view this board' : 'Lisbon trip and its 48 photos will be gone for good'}
      </M>
    </>
  );
}

const modalSrc = (sheet: boolean) => `<>
  <Button onClick={() => setOpen(true)}>${sheet ? 'Open sheet' : 'Open dialog'}</Button>
  <${sheet ? 'Sheet' : 'Dialog'}
    open={open}
    onOpenChange={setOpen}
    title="${sheet ? 'Share' : 'Delete project'}"
    footer={
      <>
        <Button onClick={() => setOpen(false)}>Cancel</Button>
        <Button kind="${sheet ? 'primary' : 'danger'}" onClick={() => setOpen(false)}>${sheet ? 'Copy link' : 'Delete'}</Button>
      </>
    }
  >
    ${sheet ? 'Anyone with the link can view this board' : 'Lisbon trip and its 48 photos will be gone for good'}
  </${sheet ? 'Sheet' : 'Dialog'}>
</>`;

function ToastDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Archive</Button>
      <Toast open={open} onOpenChange={setOpen} action={<Button size="sm" kind="ghost" onClick={() => setOpen(false)}>Undo</Button>}>
        Moved 3 notes to the archive
      </Toast>
    </>
  );
}

const MENU_ITEMS = [{ label: 'Newest first' }, { label: 'Oldest first' }, { label: 'By name' }, { label: 'Remove filter', danger: true }];

/**
 * Every cell is written twice, once as JSX and once as the source it copies. They are kept line for
 * line the same so the copied component renders exactly what the cell shows.
 */
interface Entry {
  name: string;
  /** Name of the copied component. */
  fn: string;
  live: () => ReactNode;
  /** The JSX the copied component returns, inside the GlassProvider. */
  src: string;
  imports: string[];
  /** The copied component keeps an open state. */
  state?: boolean;
  /** Spans two columns. */
  wide?: boolean;
  /** Content sits at the top, leaving room for something that opens downward. */
  top?: boolean;
}

const entries: Entry[] = [
  {
    name: 'Button',
    fn: 'Buttons',
    wide: true,
    imports: ['Button'],
    live: () => (
      <div style={ROW}>
        <Button kind="primary">Deploy</Button>
        <Button>Preview</Button>
        <Button kind="ghost">Cancel</Button>
        <Button kind="danger" size="sm">Delete</Button>
        <Button size="lg">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
            <path d="M8 3v10M3 8h10" />
          </svg>
          New project
        </Button>
        <Button icon aria-label="Back">
          <Icon name="back" />
        </Button>
        <Button icon size="lg" aria-label="Add">
          <Icon name="plus" />
        </Button>
      </div>
    ),
    src: `<div style={${ROW_SRC}}>
  <Button kind="primary">Deploy</Button>
  <Button>Preview</Button>
  <Button kind="ghost">Cancel</Button>
  <Button kind="danger" size="sm">Delete</Button>
  <Button size="lg">
    ${PLUS_SRC.replace(/\n/g, '\n    ')}
    New project
  </Button>
  <Button icon aria-label="Back">
    ${svgSrc('back')}
  </Button>
  <Button icon size="lg" aria-label="Add">
    ${svgSrc('plus')}
  </Button>
</div>`,
  },
  {
    name: 'Badge',
    fn: 'Badges',
    imports: ['Badge'],
    live: () => (
      <div style={ROW}>
        <Badge>Beta</Badge>
        <Badge>12 new</Badge>
        <Badge glass={{ tint: ['#1f9d45', '#178a3b'], tintAmount: 0.9, tone: 'dark' }}>Live</Badge>
      </div>
    ),
    src: `<div style={${ROW_SRC}}>
  <Badge>Beta</Badge>
  <Badge>12 new</Badge>
  <Badge glass={{ tint: ['#1f9d45', '#178a3b'], tintAmount: 0.9, tone: 'dark' }}>Live</Badge>
</div>`,
  },
  {
    name: 'Switch',
    fn: 'Switches',
    imports: ['Switch'],
    live: () => (
      <div style={ROW}>
        <Switch aria-label="Wi-Fi" defaultChecked />
        <Switch aria-label="Bluetooth" />
      </div>
    ),
    src: `<div style={${ROW_SRC}}>
  <Switch aria-label="Wi-Fi" defaultChecked />
  <Switch aria-label="Bluetooth" />
</div>`,
  },
  {
    name: 'Slider',
    fn: 'Volume',
    imports: ['Slider'],
    live: () => <Slider aria-label="Volume" defaultValue={64} style={{ width: 220 }} />,
    src: `<Slider aria-label="Volume" defaultValue={64} style={{ width: 220 }} />`,
  },
  {
    name: 'Segmented',
    fn: 'Range',
    imports: ['Segmented'],
    live: () => <Segmented aria-label="Range" options={['Day', 'Week', 'Month']} defaultValue="Week" />,
    src: `<Segmented aria-label="Range" options={['Day', 'Week', 'Month']} defaultValue="Week" />`,
  },
  {
    name: 'Tabs',
    fn: 'Account',
    imports: ['Tabs'],
    live: () => (
      <Tabs
        aria-label="Account"
        items={[
          { value: 'profile', label: 'Profile', content: null },
          { value: 'billing', label: 'Billing', content: null },
          { value: 'team', label: 'Team', content: null },
        ]}
      />
    ),
    src: `<Tabs
  aria-label="Account"
  items={[
    { value: 'profile', label: 'Profile', content: null },
    { value: 'billing', label: 'Billing', content: null },
    { value: 'team', label: 'Team', content: null },
  ]}
/>`,
  },
  {
    name: 'Input',
    fn: 'Search',
    imports: ['Input'],
    live: () => <Input placeholder="Search photos" aria-label="Search photos" style={{ width: 240 }} />,
    src: `<Input placeholder="Search photos" aria-label="Search photos" style={{ width: 240 }} />`,
  },
  {
    name: 'Select',
    fn: 'Region',
    imports: ['Select'],
    live: () => (
      <Select aria-label="Region" defaultValue="fra" style={{ width: 200 }}>
        <option value="sfo">San Francisco</option>
        <option value="fra">Frankfurt</option>
        <option value="hnd">Tokyo</option>
      </Select>
    ),
    src: `<Select aria-label="Region" defaultValue="fra" style={{ width: 200 }}>
  <option value="sfo">San Francisco</option>
  <option value="fra">Frankfurt</option>
  <option value="hnd">Tokyo</option>
</Select>`,
  },
  {
    name: 'Card',
    fn: 'Storage',
    imports: ['Card'],
    live: () => (
      <Card style={{ width: 250 }}>
        <span style={{ fontSize: 13, opacity: 0.7 }}>Storage</span>
        <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em' }}>41.2 GB</span>
        <span style={{ fontSize: 13, opacity: 0.7 }}>of 50 GB used</span>
      </Card>
    ),
    src: `<Card style={{ width: 250 }}>
  <span style={{ fontSize: 13, opacity: 0.7 }}>Storage</span>
  <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em' }}>41.2 GB</span>
  <span style={{ fontSize: 13, opacity: 0.7 }}>of 50 GB used</span>
</Card>`,
  },
  {
    name: 'Nav bar',
    fn: 'MainNav',
    wide: true,
    imports: ['NavBar'],
    live: () => (
      <NavBar aria-label="Main">
        <a href="#overview" aria-current="page" onClick={(e) => e.preventDefault()}>Overview</a>
        <a href="#deployments" onClick={(e) => e.preventDefault()}>Deployments</a>
        <a href="#analytics" onClick={(e) => e.preventDefault()}>Analytics</a>
        <a href="#settings" onClick={(e) => e.preventDefault()}>Settings</a>
      </NavBar>
    ),
    src: `<NavBar aria-label="Main">
  <a href="#overview" aria-current="page">Overview</a>
  <a href="#deployments">Deployments</a>
  <a href="#analytics">Analytics</a>
  <a href="#settings">Settings</a>
</NavBar>`,
  },
  {
    name: 'Tooltip',
    fn: 'SearchButton',
    imports: ['Tooltip', 'Button'],
    live: () => (
      <Tooltip content="Search everything, ⌘K">
        <Button aria-label="Search">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
            <circle cx="7" cy="7" r="4.5" />
            <path d="m10.5 10.5 3 3" />
          </svg>
        </Button>
      </Tooltip>
    ),
    src: `<Tooltip content="Search everything, ⌘K">
  <Button aria-label="Search">
    ${SEARCH_SRC.replace(/\n/g, '\n    ')}
  </Button>
</Tooltip>`,
  },
  {
    name: 'Menu',
    fn: 'Sort',
    top: true,
    imports: ['Menu'],
    live: () => <Menu label="Sort" items={MENU_ITEMS} />,
    src: `<Menu
  label="Sort"
  items={[
    { label: 'Newest first', onSelect: () => console.log('newest') },
    { label: 'Oldest first', onSelect: () => console.log('oldest') },
    { label: 'By name', onSelect: () => console.log('name') },
    { label: 'Remove filter', danger: true },
  ]}
/>`,
  },
  {
    name: 'Dialog',
    fn: 'DeleteProject',
    state: true,
    imports: ['Dialog', 'Button'],
    live: () => <Modal />,
    src: modalSrc(false),
  },
  {
    name: 'Sheet',
    fn: 'Share',
    state: true,
    imports: ['Sheet', 'Button'],
    live: () => <Modal sheet />,
    src: modalSrc(true),
  },
  {
    name: 'Toast',
    fn: 'Archive',
    state: true,
    imports: ['Toast', 'Button'],
    live: () => <ToastDemo />,
    src: `<>
  <Button onClick={() => setOpen(true)}>Archive</Button>
  <Toast open={open} onOpenChange={setOpen} action={<Button size="sm" kind="ghost" onClick={() => setOpen(false)}>Undo</Button>}>
    Moved 3 notes to the archive
  </Toast>
</>`,
  },
  {
    name: 'Tab bar',
    fn: 'Tabs',
    wide: true,
    imports: ['TabBar'],
    live: () => (
      <TabBar
        aria-label="Sections"
        items={[
          { value: 'home', label: 'Home', icon: <Icon name="home" /> },
          { value: 'browse', label: 'Browse', icon: <Icon name="grid" /> },
          { value: 'search', label: 'Search', icon: <Icon name="search" /> },
          { value: 'profile', label: 'Profile', icon: <Icon name="user" /> },
        ]}
      />
    ),
    src: `<TabBar
  aria-label="Sections"
  items={[
    { value: 'home', label: 'Home', icon: ${svgSrc('home')} },
    { value: 'browse', label: 'Browse', icon: ${svgSrc('grid')} },
    { value: 'search', label: 'Search', icon: ${svgSrc('search')} },
    { value: 'profile', label: 'Profile', icon: ${svgSrc('user')} },
  ]}
/>`,
  },
  {
    name: 'Toolbar',
    fn: 'Actions',
    imports: ['Toolbar', 'ToolbarButton', 'ToolbarSeparator'],
    live: () => (
      <Toolbar aria-label="Photo">
        <ToolbarButton aria-label="Share"><Icon name="share" /></ToolbarButton>
        <ToolbarButton aria-label="Favourite"><Icon name="heart" /></ToolbarButton>
        <ToolbarSeparator />
        <ToolbarButton aria-label="Delete"><Icon name="trash" /></ToolbarButton>
      </Toolbar>
    ),
    src: `<Toolbar aria-label="Photo">
  <ToolbarButton aria-label="Share">${svgSrc('share')}</ToolbarButton>
  <ToolbarButton aria-label="Favourite">${svgSrc('heart')}</ToolbarButton>
  <ToolbarSeparator />
  <ToolbarButton aria-label="Delete">${svgSrc('trash')}</ToolbarButton>
</Toolbar>`,
  },
  {
    name: 'Search',
    fn: 'Find',
    imports: ['SearchField', 'Button'],
    live: () => (
      <div style={ROW}>
        <Button icon aria-label="Add"><Icon name="plus" /></Button>
        <SearchField placeholder="Search" aria-label="Search" style={{ width: 220 }} trailing={<Icon name="mic" />} />
      </div>
    ),
    src: `<div style={${ROW_SRC}}>
  <Button icon aria-label="Add">${svgSrc('plus')}</Button>
  <SearchField placeholder="Search" aria-label="Search" style={{ width: 220 }} trailing={${svgSrc('mic')}} />
</div>`,
  },
  {
    name: 'Merge',
    fn: 'Melt',
    state: true,
    imports: ['GlassContainer', 'Button'],
    live: () => <MergeDemo />,
    src: `<div style={{ display: 'grid', justifyItems: 'center', gap: 18 }}>
  <GlassContainer style={{ gap: open ? 30 : 0, transition: 'gap 460ms cubic-bezier(0.34, 1.3, 0.64, 1)' }}>
    <Button icon size="lg" aria-label="Favourite">${svgSrc('heart')}</Button>
    <Button icon size="lg" aria-label="Share">${svgSrc('share')}</Button>
    <Button icon size="lg" aria-label="Delete">${svgSrc('trash')}</Button>
  </GlassContainer>
  <Button size="sm" kind="ghost" onClick={() => setOpen((o) => !o)}>{open ? 'Merge' : 'Split'}</Button>
</div>`,
  },
  {
    name: 'Alert',
    fn: 'Notifications',
    state: true,
    imports: ['Alert', 'Button'],
    live: () => <AlertDemo />,
    src: `<>
  <Button onClick={() => setOpen(true)}>Open alert</Button>
  <Alert open={open} onOpenChange={setOpen} title="Turn on notifications" footer={<><Button kind="primary" onClick={() => setOpen(false)}>Allow</Button><Button onClick={() => setOpen(false)}>Not now</Button></>}>
    Hear when a friend shares a board with you
  </Alert>
</>`,
  },
];

export const galleryNames = entries.map((e) => e.name);

/** A whole component, ready to paste: the cell's JSX inside a GlassProvider set to the gallery material. */
export function entryCode(name: string, material: MaterialName, params: GlassParams): string {
  const e = entries.find((x) => x.name === name)!;
  const attrs = [`material="${material}"`, ...jsxProps(changed(material, params) as [string, unknown][])].join(' ');
  const body = e.src.replace(/\n/g, '\n      ');
  return [
    `// ${INSTALL}`,
    ...(e.state ? [`import { useState } from 'react';`] : []),
    `import { GlassProvider, ${[...new Set(e.imports)].join(', ')} } from '@qbeka/glass/ui';`,
    '',
    `export function ${e.fn}() {`,
    ...(e.state ? ['  const [open, setOpen] = useState(false);'] : []),
    '  return (',
    `    <GlassProvider ${attrs}>`,
    `      ${body}`,
    '    </GlassProvider>',
    '  );',
    '}',
    '',
  ].join('\n');
}

/** Your own markup, glassed with the gallery's material through <Glass>. */
const YOURS = '<strong style="font-size:22px">Your thing</strong>\n<p style="margin:4px 0 0">Paste any HTML here</p>';

/** The pasted markup on glass, as an HTML page snippet so it renders exactly as shown. */
export function yoursCode(html: string, material: MaterialName, params: GlassParams): string {
  const opts = [`material: '${material}'`, ...changed(material, params).map(([k, v]) => `${k}: ${typeof v === 'string' ? `'${v}'` : JSON.stringify(v).replace(/"/g, "'")}`)];
  return `<!-- ${INSTALL} -->\n<div id="yours" style="padding:18px 22px;border-radius:18px;min-width:180px;max-width:300px">\n  ${html.replace(/\n/g, '\n  ')}\n</div>\n<script type="module">\n  import { createGlass } from '@qbeka/glass';\n  createGlass(document.getElementById('yours'), { ${opts.join(', ')} });\n</script>\n\n<!-- In React: <Glass material="${material}">...</Glass>, or asGlass(YourComponent) for a component that forwards its ref -->\n`;
}

function Yours({ material, params, onChange }: { material: MaterialName; params: GlassParams; onChange: (html: string) => void }) {
  const [html, setHtml] = useState(YOURS);
  return (
    <div className="yours">
      <textarea className="yours-src" value={html} onChange={(e) => (setHtml(e.target.value), onChange(e.target.value))} aria-label="Your HTML" spellCheck={false} />
      <Glass material={material} {...params} style={{ padding: '18px 22px', borderRadius: 18, minWidth: 180, maxWidth: 300 }}>
        <div dangerouslySetInnerHTML={{ __html: html }} />
      </Glass>
    </div>
  );
}

function useBackgroundUrl(): string {
  const st = useScene();
  const [url, setUrl] = useState('');
  useEffect(() => {
    let live = true;
    const b = backgrounds.find((x) => x.id === st.background);
    if (st.background === 'custom' && st.customUrl) setUrl(st.customUrl);
    else if (b?.src) setUrl(b.src);
    else {
      // Type backgrounds are painted at screen size, the same painter as the stage
      const c = document.createElement('canvas');
      paintBackground(c, st.background === 'custom' ? 'type' : st.background, innerWidth, innerHeight, 1, { text: st.text }).then(() => {
        if (live) c.toBlob((blob) => blob && live && setUrl(URL.createObjectURL(blob)));
      });
    }
    return () => {
      live = false;
    };
  }, [st.background, st.customUrl, st.text, st.bgVersion]);
  return url;
}

export function Gallery() {
  const st = useScene();
  const { material, params } = st.kit;
  const bg = useBackgroundUrl();
  // The library cannot see a CSS background change, so ask every glass to read it again
  useEffect(() => retone(), [bg]);
  const [copied, setCopied] = useState('');
  const timer = useRef(0);
  const yours = useRef(YOURS);
  const glass = useMemo(() => params, [params]);
  const copy = async (name: string) => {
    const code = name === 'Yours' ? yoursCode(yours.current, material, params) : entryCode(name, material, params);
    await navigator.clipboard.writeText(code).catch(() => undefined);
    (window as unknown as { __copied: string }).__copied = code;
    setCopied(name);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(''), 1400);
  };
  return (
    <div className="gallery" style={{ ['--bg' as string]: bg ? `url(${bg})` : 'none' }}>
      <div className="gallery-materials" role="radiogroup" aria-label="Glass">
        {materialNames.map((m) => (
          <button key={m} type="button" role="radio" aria-checked={m === material} onClick={() => store.set({ kit: { material: m, params: {} } })}>
            {m}
          </button>
        ))}
      </div>
      <GlassProvider material={material} {...glass}>
        {entries.map((e) => (
          <figure key={e.name} className={`cell${e.wide ? ' wide' : ''}`} data-cell={e.name}>
            <div className="cell-stage" data-top={e.top || undefined}>{e.live()}</div>
            <figcaption>
              <span>{e.name}</span>
              <button className="cell-copy" onClick={() => copy(e.name)} aria-label={`Copy ${e.name} code`}>
                {copied === e.name ? 'Copied' : 'Copy'}
              </button>
            </figcaption>
          </figure>
        ))}
      </GlassProvider>
      <figure className="cell wide" data-cell="Yours">
        <div className="cell-stage">
          <Yours material={material} params={params} onChange={(h) => (yours.current = h)} />
        </div>
        <figcaption>
          <span>Yours</span>
          <button className="cell-copy" onClick={() => copy('Yours')} aria-label="Copy Yours code">
            {copied === 'Yours' ? 'Copied' : 'Copy'}
          </button>
        </figcaption>
      </figure>
    </div>
  );
}

export const galleryApi = { store };
