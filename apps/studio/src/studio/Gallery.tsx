import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { retone, type GlassParams, type MaterialName } from '@qbeka/glass';
import { Badge, Button, Card, Dialog, GlassProvider, Input, Menu, NavBar, Segmented, Select, Sheet, Slider, Switch, Tabs, Toast, Tooltip, Glass } from '@qbeka/glass/ui';
import { backgrounds, paintBackground } from '../shared/backgrounds';
import { changed, INSTALL, jsxProps } from './code';
import { store, useScene } from './state';

const ROW = { display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'center' } as const;
const ROW_SRC = "{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'center' }";
const SEARCH_SRC = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
  <circle cx="7" cy="7" r="4.5" />
  <path d="m10.5 10.5 3 3" />
</svg>`;
const PLUS_SRC = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
  <path d="M8 3v10M3 8h10" />
</svg>`;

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
