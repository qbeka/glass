# glass

Physically based glass for the web, with a React kit of glass components, a vanilla API and a studio to tune it all

![Components](docs/components.jpg)

![Liquid components](docs/liquid.jpg)

![Materials](docs/gallery.png)

![Studio](docs/studio.jpg)

## Install

```sh
npm i https://github.com/qbeka/glass/releases/latest/download/qbeka-glass.tgz
```

`@qbeka/glass` is not on npm, so it installs from the latest GitHub release, and pnpm and yarn take the same URL. React 18 or newer is an optional peer, needed for `@qbeka/glass/react` and `@qbeka/glass/ui`.

To build it from source instead, run `pnpm install --filter . && pnpm pack` in `packages/glass` of a clone and install the tarball it writes, rather than the folder, which would pull in a second copy of React.

## Quick start

```tsx
import { GlassProvider, Card, Switch, Button } from '@qbeka/glass/ui';

export function Settings() {
  return (
    <GlassProvider material="liquid">
      <Card style={{ width: 320 }}>
        <Switch aria-label="Wi-Fi" defaultChecked />
        <Button kind="primary">Save</Button>
      </Card>
    </GlassProvider>
  );
}
```

Put it over something worth refracting, a photo or busy content, and it bends what is behind it in Chrome, Edge and Arc. The studio copies this for any material and any params.

## Components

`@qbeka/glass/ui` has `Button`, `GlassContainer`, `Badge`, `Card`, `NavBar`, `TabBar`, `Toolbar`, `Input`, `SearchField`, `Select`, `Switch`, `Slider`, `Segmented`, `Tabs`, `Tooltip`, `Menu`, `Dialog`, `Alert`, `Sheet` and `Toast`. Each takes `material` and a `glass` prop for any other option, and `GlassProvider` sets both for everything inside it, so changing its `material` switches a whole page and every glass cross-fades into the new one.

```tsx
<Button kind="primary">Deploy</Button>
<Button kind="ghost" size="sm">Cancel</Button>
<Segmented aria-label="Range" options={['Day', 'Week', 'Month']} defaultValue="Week" />
<Dialog open={open} onOpenChange={setOpen} title="Delete project" footer={<Button kind="danger">Delete</Button>}>
  Lisbon trip and its 48 photos will be gone for good
</Dialog>
```

Buttons are capsules 34, 44 or 50px tall, or round with `icon`, in `primary` (filled with the accent), `secondary` (clear glass), `ghost` and `danger` (a red label). They swell on press with a light under your finger and lean toward a drag. Press a Segmented or TabBar and the selection lifts into a clear lens that magnifies what it passes and follows your finger, and the Slider thumb magnifies while held. Labels stay legible over mixed backgrounds, since the glass lays a soft scrim over just the parts too bright or too dark for its text. Overlays use a bright, mostly opaque frost so nothing smears behind their text. Every motion is a spring that keeps its velocity when interrupted, and a Sheet drags down to dismiss. Switch, Slider, Segmented and Tabs work controlled or uncontrolled, Menu and Tabs take arrow keys, and Dialog and Sheet use the native `<dialog>` so focus and Escape behave. The styles are one class deep, so a stylesheet like the Vite starter's `button {}` rules does not leak in and your own classes still win.

Put pieces in a `GlassContainer` and they share one glass that melts neighbours together as they come within `spacing` px, pressing, moving or resizing included.

```tsx
<GlassContainer spacing={28}>
  <Button icon aria-label="Favourite"><HeartIcon /></Button>
  <Button icon aria-label="Share"><ShareIcon /></Button>
</GlassContainer>
```

To glass your own components, wrap them. `asGlass` takes any component that forwards its ref, which covers shadcn and Radix, and keeps its props as they are.

```tsx
import { asGlass, useGlass } from '@qbeka/glass/react';
import { Button } from '@/components/ui/button';

const GlassButton = asGlass(Button, { material: 'liquid' });
<GlassButton variant="outline" size="lg" glass={{ frost: 14 }}>Save</GlassButton>

function Panel() {
  const ref = useGlass<HTMLDivElement>({ material: 'frosted' });
  return <div ref={ref} className="panel">...</div>;
}
```

## Studio

```sh
pnpm install
pnpm dev          # http://localhost:5172
```

The Scene view is a canvas of shards over a photo or type. Components shows every kit component live in the chosen material over the same background, and each cell copies a whole component that renders what it shows. The last cell takes your own HTML and glasses it.

The Tune panel holds the params as drag-anywhere rows, with undo and redo, an A·B compare, a light or dark panel, background upload or a pasted image or page URL, and PNG or MP4 and WebM loop export at 1080p, 1440p or 4K. Code copies as React, HTML, CSS or Tailwind, tokens copy as CSS custom properties plus `createGlass` options, and Share puts the whole state in a link. CSS and Tailwind carry the blur, tint and rim without the refraction, and say so in the snippet.

## Run

```sh
pnpm install
pnpm dev          # http://localhost:5172 studio, /demo, /demo/?film=1
pnpm build
pnpm test         # math (vitest)
pnpm test:visual  # Playwright: material visuals, GPU/CPU parity, FPS
```

The tests use local Google Chrome with the GPU on, set in `playwright.config.ts`.

## Glass on anything

```tsx
import { Glass } from '@qbeka/glass/react';

<Glass material="liquid" shape="pill" draggable style={{ width: 240, height: 64, display: 'grid', placeItems: 'center' }}>Search</Glass>
<Glass material="beach" shape="shard" seed={4} tint={['#8fd19e', '#ffffff']} style={{ width: 320, height: 220 }} />
<Glass material="frosted" radius={28} frost={24} style={{ width: 240, height: 160 }} />
<Glass as="button" material="liquid" variant="clear" shape="circle" aria-label="Play" onClick={play} style={{ width: 88, height: 88 }}>Play</Glass>
```

`<Glass>` forwards every DOM prop (id, title, tabIndex, aria-*, event handlers) to its element. `as` picks the tag. On a `button` or link the library removes the browser's button styling (grey fill, border, padding, system font) with a zero-specificity rule, so your own classes still win.

With `tone="auto"` (the default) the glass reads what is behind it, goes light or dark, and tells its content: the element gets `data-glass-tone="light|dark"` and `--glass-fg` (`#1a1a1a` or `#ffffff`). Text on the glass takes `--glass-fg` by default (a zero-specificity rule), so labels flip with the glass; use `var(--glass-fg)` for icon fills too.

```ts
import { createGlass, retone } from '@qbeka/glass';

const glass = createGlass(el, { material: 'rain', shape: 'circle' });
glass.update({ frost: 4 });
retone(); // after swapping the background behind the glass
glass.destroy();
```

Scenes, stills and frames without the DOM:

```ts
import { GlassRenderer, generateShard } from '@qbeka/glass';

const r = new GlassRenderer(canvas);
r.render({
  width: 1920, height: 1080,
  background: { source: photo },
  layers: [{ material: 'beach', shapes: [{ x: 960, y: 540, width: 700, height: 500, shape: generateShard({ width: 700, height: 500, seed: 3 }) }] }],
});
```

Glass in the shape of text, for clock numerals and headlines:

```ts
shapes: [{ x: 280, y: 230, width: 343, height: 293, shape: { kind: 'text', text: '7:41', font: '600 100px "Inter Tight Variable"' } }]
```

The root entry exports only the public API. The geometry, optics, colour and motion helpers live in `@qbeka/glass/core` for anyone who wants to build their own renderer.

## Materials

| material | look |
|---|---|
| `liquid` | Two variants. `regular` (default) is lightly frosted for controls; `clear` lenses media. The bezel squeezes the surroundings into the rim, under a soft edge band tinted by what is behind it and brightest at two opposite corners, twin highlights that follow the pointer, a faint haze, a soft shadow and adaptive light or dark tone. Shapes merge like liquid. Text shapes become round glass tubes |
| `beach` | Heavy frost, pastel Oklab tint pooling to one side, sparse clustered specks and scratches, and type that burns amber where it meets the edge. Stacked shards go milky, and tints hold over photos |
| `frosted` | Glassmorphism done in linear light: a calibrated Gaussian blur, saturation, grain and a hairline rim |
| `fluted` | Reeded glass: each rib is a cylinder lens showing a flipped, squeezed strip of what is behind, with valley shading and one highlight per rib. `scale` sets the rib width |
| `ribbed` | Ribbed glass: fine horizontal ribs, each a flat-topped lens with a soft groove, over a light frost. `scale` sets the rib height |
| `prism` | Cut glass: the chamfer is ground into 16 flat facets, each refracting its own copy, with 9-wavelength spectral dispersion and polished facet edges |
| `dichroic` | Thin-film interference, R(λ) = ½ − ½·cos(2π·2nt·cosθ/λ). The colour sweeps as the light (pointer) moves; complementary colours show over light content, reflected ones over dark |
| `rain` | Water droplets on frost, each a tiny lens with a clear wake |
| `ice` | Crackle cells with tilted plates and fine cracks |
| `hammered` | Round dimples beaten into the surface, each a small lens |
| `smoked` | Neutral-density glass that absorbs by thickness, with a faint sky reflection |

## Params

All params are optional and default per material.

| param | meaning |
|---|---|
| `tint` | Hex colour, or a pair for a gradient |
| `tintAmount` | Tint strength, 0 to 1 |
| `frost` | Blur radius in px |
| `refraction` | Bend strength; 1 is physical |
| `depth` | Bezel width in px |
| `zoom` | Interior magnification |
| `dispersion` | Chromatic dispersion, 0 to 1 |
| `rim` | Rim and highlight strength |
| `specks` | Specks and scratches |
| `light` | Light angle in degrees |
| `saturation` | Saturation of what is behind |
| `shadow` | Drop shadow |
| `scale` | Pattern size for fluted, ribbed, rain, ice and hammered |
| `seed` | Seed for shards and patterns |
| `tone` | `auto`, `light` or `dark` |
| `variant` | Liquid only: `regular` or `clear` |

| option | meaning |
|---|---|
| `shape` | `rect`, `pill`, `circle`, `shard`, or a spec: `{ kind: 'polygon', points }`, `{ kind: 'path', path, viewBox }` or `{ kind: 'text', text, font }` |
| `radius` | Corner radius for `rect`; defaults to the element's border-radius |
| `draggable` | Drag with spring squash and stretch |
| `interactive` | Spring scale on press |
| `followPointer` | Specular highlights follow the pointer |
| `source` | An image, canvas or video behind the glass; turns on the WebGL path |
| `renderer` | `auto`, `svg`, `webgl` or `css` |

## Browser support

| Browser | live DOM behind the glass | `source` given or `GlassRenderer` |
|---|---|---|
| Chrome, Edge, Arc | `svg`: full refraction, dispersion and frost | `webgl`: full |
| Safari | `css`: frost, saturation and the same rim and highlight layer, without bending | `webgl`: full |
| Firefox | `css`, same as Safari | `webgl`: full |

Safari and Firefox do not run SVG filters inside `backdrop-filter`, so refracting live DOM is Chromium only. Pass a `source` to get the full look everywhere. Under `prefers-reduced-motion`, springs settle instantly. A page of glass stays at frame rate because the light that follows the pointer redraws nearest first within a few milliseconds a frame, and refraction maps are cached and encoded off the main thread.

## Film

`/demo/` is one full-bleed, draggable canvas per material. `/demo/controls/` rebuilds familiar system controls (toggle, slider, media buttons, glass clock, tab bar) in `liquid`, and lays them over local reference frames when `apps/studio/demo/controls/refs.sh` has cropped them into the gitignored `apps/studio/public/ref/`. Builds never include those frames.

`/demo/?film=1` plays a deterministic 15 s piece at 1920x1080: liquid drops that finish merging by 2 s, cuts of at least 1.2 s through prism, fluted, rain and smoked, beach shards over type, then glass-tube numerals over a deep dusk that settle by 13.5 s and close on a 1.5 s light sweep.

- `window.__filmSeek(t)` and `window.__filmStep(dt)` step the clock.
- `window.__filmDone` turns true at the end.

## Repo

`packages/glass` holds the library: core math, shader, renderer, DOM and React. `apps/studio` holds the studio, demo and labs. Tests live in `tests/`.

Measured numbers are in [EVIDENCE.md](EVIDENCE.md), asset sources and licenses in [ASSETS.md](ASSETS.md), and design decisions in [PLAN.md](PLAN.md).

MIT
