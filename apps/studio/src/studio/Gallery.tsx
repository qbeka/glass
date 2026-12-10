import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { GlassParams, MaterialName } from '@qbeka/glass';
import { Badge, Button, Card, Dialog, GlassProvider, Input, Menu, NavBar, Segmented, Select, Sheet, Slider, Switch, Tabs, Toast, Tooltip, Glass } from '@qbeka/glass/ui';
import { backgrounds, paintBackground } from '../shared/backgrounds';
import { changed, INSTALL } from './code';
import { kitProps } from './share';
import { store, useScene } from './state';

/** One live component, and the code that renders it. `p` is the material and glass props. */
interface Entry {
  name: string;
  live: () => ReactNode;
  code: (p: string) => string;
  imports: string[];
  /** Spans two columns. */
  wide?: boolean;
  /** Content sits at the top, leaving room for something that opens downward. */
  top?: boolean;
}

const I = {
  search: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <circle cx="7" cy="7" r="4.5" />
      <path d="m10.5 10.5 3 3" />
    </svg>
  ),
  plus: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <path d="M8 3v10M3 8h10" />
    </svg>
  ),
};

function Modal({ sheet }: { sheet?: boolean }) {
  const [open, setOpen] = useState(false);
  const M = sheet ? Sheet : Dialog;
  return (
    <>
      <Button onClick={() => setOpen(true)}>{sheet ? 'Open sheet' : 'Open dialog'}</Button>
      <M open={open} onOpenChange={setOpen} title={sheet ? 'Share' : 'Delete project'} footer={<><Button onClick={() => setOpen(false)}>Cancel</Button><Button kind={sheet ? 'primary' : 'danger'} onClick={() => setOpen(false)}>{sheet ? 'Copy link' : 'Delete'}</Button></>}>
        <p style={{ margin: 0, fontSize: 14, lineHeight: '20px', opacity: 0.8 }}>{sheet ? 'Anyone with the link can view this board' : 'Lisbon trip and its 48 photos will be gone for good'}</p>
      </M>
    </>
  );
}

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

const entries: Entry[] = [
  {
    name: 'Button',
    wide: true,
    imports: ['Button'],
    live: () => (
      <div className="row">
        <Button kind="primary">Deploy</Button>
        <Button>Preview</Button>
        <Button kind="ghost">Cancel</Button>
        <Button kind="danger" size="sm">Delete</Button>
        <Button size="lg">{I.plus}New project</Button>
      </div>
    ),
    code: (p) => `<Button kind="primary" ${p}>Deploy</Button>\n<Button ${p}>Preview</Button>\n<Button kind="ghost" ${p}>Cancel</Button>\n<Button kind="danger" size="sm" ${p}>Delete</Button>`,
  },
  {
    name: 'Badge',
    imports: ['Badge'],
    live: () => (
      <div className="row">
        <Badge>Beta</Badge>
        <Badge>12 new</Badge>
        <Badge glass={{ tint: ['#1f9d45', '#178a3b'], tintAmount: 0.9, tone: 'dark' }}>Live</Badge>
      </div>
    ),
    code: (p) => `<Badge ${p}>Beta</Badge>`,
  },
  {
    name: 'Switch',
    imports: ['Switch'],
    live: () => (
      <div className="row">
        <Switch aria-label="Wi-Fi" defaultChecked />
        <Switch aria-label="Bluetooth" />
      </div>
    ),
    code: (p) => `<Switch aria-label="Wi-Fi" defaultChecked ${p} />`,
  },
  {
    name: 'Slider',
    imports: ['Slider'],
    live: () => <Slider aria-label="Volume" defaultValue={64} style={{ width: 220 }} />,
    code: (p) => `<Slider aria-label="Volume" defaultValue={64} ${p} />`,
  },
  {
    name: 'Segmented',
    imports: ['Segmented'],
    live: () => <Segmented aria-label="Range" options={['Day', 'Week', 'Month']} defaultValue="Week" />,
    code: (p) => `<Segmented aria-label="Range" options={['Day', 'Week', 'Month']} defaultValue="Week" ${p} />`,
  },
  {
    name: 'Tabs',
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
    code: (p) => `<Tabs\n  ${p}\n  items={[\n    { value: 'profile', label: 'Profile', content: <Profile /> },\n    { value: 'billing', label: 'Billing', content: <Billing /> },\n  ]}\n/>`,
  },
  {
    name: 'Input',
    imports: ['Input'],
    live: () => (
      <Input placeholder="Search photos" aria-label="Search photos" style={{ width: 240 }} />
    ),
    code: (p) => `<Input placeholder="Search photos" aria-label="Search photos" ${p} style={{ width: 240 }} />`,
  },
  {
    name: 'Select',
    imports: ['Select'],
    live: () => (
      <Select aria-label="Region" defaultValue="fra" style={{ width: 200 }}>
        <option value="sfo">San Francisco</option>
        <option value="fra">Frankfurt</option>
        <option value="hnd">Tokyo</option>
      </Select>
    ),
    code: (p) => `<Select aria-label="Region" defaultValue="fra" ${p} style={{ width: 200 }}>\n  <option value="sfo">San Francisco</option>\n  <option value="fra">Frankfurt</option>\n</Select>`,
  },
  {
    name: 'Card',
    imports: ['Card', 'Button'],
    live: () => (
      <Card style={{ width: 250 }}>
        <span style={{ fontSize: 13, opacity: 0.7 }}>Storage</span>
        <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em' }}>41.2 GB</span>
        <span style={{ fontSize: 13, opacity: 0.7 }}>of 50 GB used</span>
      </Card>
    ),
    code: (p) => `<Card ${p} style={{ width: 250 }}>\n  <span>Storage</span>\n  <strong>41.2 GB</strong>\n</Card>`,
  },
  {
    name: 'Nav bar',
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
    code: (p) => `<NavBar aria-label="Main" ${p}>\n  <a href="/" aria-current="page">Overview</a>\n  <a href="/deployments">Deployments</a>\n  <a href="/settings">Settings</a>\n</NavBar>`,
  },
  {
    name: 'Tooltip',
    imports: ['Tooltip', 'Button'],
    live: () => (
      <Tooltip content="Search everything, ⌘K">
        <Button aria-label="Search">{I.search}</Button>
      </Tooltip>
    ),
    code: (p) => `<Tooltip content="Search everything, ⌘K" ${p}>\n  <Button aria-label="Search">Search</Button>\n</Tooltip>`,
  },
  {
    name: 'Menu',
    top: true,
    imports: ['Menu'],
    live: () => <Menu label="Sort" items={[{ label: 'Newest first' }, { label: 'Oldest first' }, { label: 'By name' }, { label: 'Remove filter', danger: true }]} />,
    code: (p) => `<Menu\n  label="Sort"\n  ${p}\n  items={[{ label: 'Newest first', onSelect: sortNew }, { label: 'By name', onSelect: sortName }]}\n/>`,
  },
  {
    name: 'Dialog',
    imports: ['Dialog', 'Button'],
    live: () => <Modal />,
    code: (p) => `<Dialog open={open} onOpenChange={setOpen} title="Delete project" ${p}\n  footer={<Button kind="danger" onClick={remove}>Delete</Button>}>\n  Lisbon trip and its 48 photos will be gone for good\n</Dialog>`,
  },
  {
    name: 'Sheet',
    imports: ['Sheet', 'Button'],
    live: () => <Modal sheet />,
    code: (p) => `<Sheet open={open} onOpenChange={setOpen} title="Share" ${p}>\n  Anyone with the link can view this board\n</Sheet>`,
  },
  {
    name: 'Toast',
    imports: ['Toast', 'Button'],
    live: () => <ToastDemo />,
    code: (p) => `<Toast open={open} onOpenChange={setOpen} ${p}\n  action={<Button size="sm" kind="ghost" onClick={undo}>Undo</Button>}>\n  Moved 3 notes to the archive\n</Toast>`,
  },
];

export const galleryNames = entries.map((e) => e.name);

export function entryCode(name: string, material: MaterialName, params: GlassParams): string {
  const e = entries.find((x) => x.name === name)!;
  const imports = [...new Set(e.imports)].join(', ');
  return `// ${INSTALL}\nimport { ${imports} } from '@qbeka/glass/ui';\n\n${e.code(kitProps(material, params))}\n`;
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
