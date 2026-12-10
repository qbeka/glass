# Evidence

Every number here was re-measured on 9 Dec 2026 after the round 4 fixes, in Google Chrome with the GPU on (ANGLE Metal, Apple M5 Pro), through Playwright 1.65.2, unless a row says otherwise. Start the dev server first with `pnpm dev`, which serves port 5172. The Playwright config reuses it.

## Optics math

`pnpm test` runs 30 vitest tests in `packages/glass/test/math.test.ts`. All 30 pass.

| Claim | Test |
|---|---|
| Circle, rounded box and polygon SDFs are exact, and squircle corners bulge past circular ones | `SDFs` |
| Bezel profiles run 0 to 1 monotonically, and the squircle meets the flat top more gently | `optics` |
| Lateral refraction matches the closed-form Snell offset, and a higher index bends more | `optics` |
| The map is 128-neutral outside and at the flat centre, points inward on every edge, is mirror symmetric, and survives 8-bit encoding | `displacement map` |
| Zoom samples nearer the centre | `displacement map` |
| The distance transform is exact, and a path-mask SDF matches the analytic disc within a pixel | `distance transform` |
| Path shapes take `[w, h]` or SVG-style `[x, y, w, h]` viewBoxes | `path viewBox` |
| Shards fit their box and are deterministic per seed | `shards` |
| Oklab round-trips, and an Oklab blend of blue and yellow avoids the grey sRGB midpoint | `colour` |
| All 10 materials have complete defaults and unique shader ids | `materials` |
| Liquid `regular` is frosted, `clear` lenses, and explicit params still override a variant | `materials` |
| The root entry exports only the public API (8 runtime names); the maths lives in `@qbeka/glass/core` | `public surface` |

## GPU shader matches the CPU reference

`tests/visual/parity.spec.ts` bakes the liquid displacement map on the GPU and compares it with `generateDisplacementMap({ law: 'compress' })` on the CPU. Liquid now uses the compressed bezel: the surroundings are squeezed monotonically into the rim, from 0.9 bezel outside the edge back to the pixel itself, so content compresses up to about 3x and never folds or smears.

| Shape | Mean error | Max displacement |
|---|---|---|
| rect 320x200 | 0.245 px | 19.6 px |
| pill 300x100 | 0.326 px | 19.7 px |
| circle 200x200 | 0.548 px | 19.8 px |

The test bound is 0.6 px mean. The max error (about 19.9 px) is the antialiased edge ring, where the GPU and CPU disagree on which side of the edge a pixel centre falls.

## Every material visibly changes what is behind it

`tests/visual/materials.spec.ts` renders each material over the same busy scene: black type, small text and a photo strip. Each test asserts three things:

- The mean channel change under the glass is more than 8/255.
- Pixels outside the glass are untouched.
- The frame matches a committed baseline (`maxDiffPixelRatio` 0.01), with zero console errors.

| liquid | beach | frosted | fluted | prism | dichroic | rain | ice | hammered | smoked |
|---|---|---|---|---|---|---|---|---|---|
| 46.8 | 39.0 | 57.8 | 50.6 | 32.2 | 38.1 | 47.8 | 39.8 | 37.0 | 97.0 |

All 10 pass. Baselines were regenerated after the round 4 shader changes (beach burn offset and milky glass near type) and then re-run clean. `npx playwright test` runs 20 tests; all 20 pass. Run them with `pnpm test:visual tests/visual`.

## Frame rate

`tests/perf/fps.spec.ts` (`npx playwright test tests/perf`) times every requestAnimationFrame for 4 s.

| Scene | Mean FPS | p95 frame | Worst frame |
|---|---|---|---|
| 5 DOM panels, page scrolling, `svg` renderer, 1280x720 | 59.8 | 16.7 ms | 33.2 ms (one dropped frame) |
| same, `css` renderer | 60.0 | 16.7 ms | 16.8 ms |
| same, `webgl` renderer with a photo source | 60.0 | 16.8 ms | 16.8 ms |
| same, `svg` renderer, pointer circling so the light re-bakes | 60.0 | 16.7 ms | 16.8 ms |
| WebGL scene, 5 moving shards with glass on glass, 1920x1080 | 60.0 | 18.2 ms | 18.6 ms |
| Studio, 5 shards dragged in a circle for 3 s, 1440x900 at DPR 2 (`tests/studio/measure.mjs`) | 60 | 16.75 ms | |
| Film playing in real time without stepping (`tests/demo/realtime.mjs`) | 59.0 over 15.2 s | | |

## Export

Run with `node tests/studio/measure.mjs <outdir>`. Every loop file was checked with ffprobe: right codec, size and frame count, 60 fps, 240 frames.

| Export | Time | Size |
|---|---|---|
| PNG 1920x1080 (default) | 45 to 47 ms warm, 87 ms first | |
| PNG 3840x2160 | 156 to 176 ms | |
| 4 s loop, 1080p60, H.264 MP4 (default) | 1.11 s (3.6x realtime) | 7.5 MB |
| 4 s loop, 2160p60, H.264 MP4 | 3.43 s (1.17x realtime) | 25.9 MB |
| 4 s loop, 2160p60, VP9 WebM | 2.30 s (1.74x realtime) | 33.3 MB |

The studio exports 1080p by default. One labelled Size control (1080p, 1440p, 4K) drives both PNG and Loop.

The loop seams are exact: the shard positions at frame 0 and at frame N differ by 2.8e-14 px.

## Film determinism

- `node tests/demo/determinism.mjs` seeks `?film=1` to 0.4, 1.5, 2.3, 4.6, 7.2, 9.4, 11.3 and 14.2 s, then seeks them again in reverse order. All eight frames are byte-identical.
- `node tests/demo/realtime.mjs`: `window.__filmDone` flips after 15.2 s of real-time playback at 59.0 fps.
- Timeline: the drops finish merging by 2.0 s, then a wipe. Prism (2.3 to 4.0 s), fluted, rain and smoked follow, at least 1.3 s each. Beach shards are already in flight at 7.9 s. The 7:41 tubes rise from 11.3 s over a darkened dusk, settle by 13.5 s, and the last 1.5 s sweeps the light across them with a slow push-in. No labels are drawn into any frame.
- At 390px wide the film letterboxes to the full width (`tests/demo/shots.mjs`, `film-m-*.png`).

## Console errors

Zero console errors and zero failed requests on every page below:

| Script | Pages |
|---|---|
| `tests/studio/states.mjs` | studio desktop, 390px phone, URL image and URL page backgrounds |
| `tests/demo/shots.mjs` | demo (11 sections, desktop and 390px) and film |
| `tests/demo/touch.mjs` | demo on a touch phone |
| `tests/api/react.spec.ts` | the controls page |
| visual test pages | |
| the cross-browser runs below | |

## Studio behaviour

`node tests/studio/states.mjs <outdir>` asserts each of these. All pass.

| Check | Result |
|---|---|
| Stage fills the free space at 1440x900 | the canvas fills the centre column (1152x731), with the 16:9 export frame outlined inside it (97.9% of one axis) |
| Default scene | the white "Glass" type scene from the demo hero, with no photo seam; every material changes the scene where the shard lands by at least 8/255 (liquid 41.6, frosted 56.7, fluted 49.3, prism 17.4, dichroic 43.7, rain 42.3, ice 33.8, hammered 26.9, smoked 93.6, beach 24.6) |
| Outside the export frame | plain paper, with shards shown through a 66% white veil |
| Material strip at 1440 | 10 tiles, all fully visible, 0 px overflow |
| Inspector labels | match the API: Refraction, Tint, Tint amount, Frost, Depth and so on |
| Snippets | leave out params equal to the material default; a changed param (`frost={3}`) appears |
| Selection box never draws over the inspector | the stage clips it (`overflow: hidden`), and a probe inside the rail hits the rail |
| Export rows are labelled | Size, Loop, Code |
| Press-drag squash and stretch | 15.7% stretch at about 1240 px/s, release overshoots 6.0% past rest |
| Copied React code | exact size, rotation -17.762deg, same options as the HTML snippet |
| Pasted HTML snippet | renders 777x313 at -17.762deg |
| 390px phone | no horizontal overflow, stage 390px wide |
| URL backgrounds | image and page URLs load with zero console errors (the image path no longer trips a CORS error first) |

## React API

`tests/api/react.spec.ts` drives `<Glass as="button">` on the controls page. `aria-label`, `aria-pressed`, `role` and pointer handlers reach the element, and no glass option (material, tone, shadow, shape, tintAmount) leaks onto the DOM as an attribute.

## Square plates regression

`tests/api/plates.spec.ts` scrolls the controls page's phone feed so the tab bar and search button sit over a photo, then compares 6x6 px patches at the four corners of each box with the glass backdrop shown and hidden. A leaked filter rectangle changes the corners; a working backdrop changes the centre.

| Element | Corner change | Centre change |
|---|---|---|
| `.tabbar` | 0.00/255 | 7.66/255 |
| `.fab` | 0.00/255 | 11.09/255 |

The bound is 1.5/255 at the corners and more than 2/255 at the centre. The round 2 code fails it (fab corners 3.91/255).

## README snippets in a bare page

`tests/api/readme.spec.ts` checks that every `<Glass` line of the README's React block appears verbatim in `apps/studio/lab/readme.tsx`, a page with no stylesheet. It then renders that page. The `as="button"` snippet computes `appearance: none`, `border 0`, a transparent background, `padding 0` and the inherited font, and its pixels match the same button with the demo's own reset (mean difference 0.00/255).

Install check: `pnpm pack` in `packages/glass` gives a 14-file tarball that includes README.md and LICENSE. Installed into a fresh Vite + React 18 app, `npm ls react` shows one deduped React. The README snippets render with no console errors other than the app's missing favicon.

## Adaptive tone

With `tone="auto"` the element gets `data-glass-tone` and `--glass-fg`. On the controls page the tab bar over the dark forest photo reads `dark` and its icons compute to `rgb(255, 255, 255)` (the default, over light content, is `#1a1a1a`). The tone is sampled from `<img>` pixels (or a CSS background image) under the element, and re-sampled once an image finishes loading. `tests/api/tone.spec.ts` loads the page at 1280x600 with the tab bar below the fold, and finds it already `dark` with white icons before any scroll.

## Controls recreation

`/demo/controls/` rebuilds the toggle, slider, media buttons, glass clock and a tab bar live, next to reference frames. The frames are local-only: `apps/studio/demo/controls/refs.sh` crops them into the gitignored `apps/studio/public/ref/`, the page hides the comparison when they are absent, and the build deletes `dist/ref`. The toggle and slider use a draggable split over the frame at the same pixel position; the media and clock rows sit side by side because their photographs cannot be matched. Zero console errors at 1280px and at 390px, where every stage scales to fit.

## Browsers

| Browser | Live DOM panels (`createGlass`) | WebGL scene / `source` panels |
|---|---|---|
| Chrome, Edge, Arc (Chromium) | `svg`: refraction, dispersion and frost of live DOM | yes |
| Safari 26 | `css`: frost, saturate and the shared light layer (`docs/evidence/safari-css-fallback.jpg`, real Safari) | yes (`docs/evidence/webkit-webgl.jpg`, `webkit-dom-webgl-source.jpg`) |
| Firefox | `css`, same as Safari | yes (`docs/evidence/firefox-webgl.jpg`, `firefox-dom-webgl-source.jpg`) |

- In WebKit and Firefox the WebGL renders, and the DOM panels with a `source`, run with zero console errors.
- Headless Playwright WebKit and Firefox do not paint `backdrop-filter` at all, even in a minimal page. The Safari css-path screenshot was therefore taken in real Safari.

## Copied gallery code in a fresh app

Every Components cell was copied from the studio into a new `npm create vite@latest -- --template react-ts` app (React 19, the starter's `index.css` kept) with the packed tarball installed, rendered at the same viewport spot over the same photo and diffed against the studio cell (10 December 2026)

| material | worst cell | mean difference /255 |
|---|---|---|
| liquid | Nav bar | 1.46 |
| beach | Dialog | 1.17 |
| frosted | Dialog | 1.22 |
| smoked | Sheet | 1.62 |

The remaining difference is sub-pixel placement of the photo and rim, and the fresh app's console stayed clean.

## Package size

`dist` from `pnpm build`, gzip -9: core renderer chunk 25.6 KB, DOM chunk 8.0 KB, `@qbeka/glass/ui` 7.4 KB on top
