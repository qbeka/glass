# glass: plan

## Research findings

**Reference A: a fintech brand's beach-glass identity (designer case study, frames 1-3, sheet, video).** Frosted beach glass shards: big soft blur of whatever is behind (black type turns into a grey smudge), a pastel tint that pools on one side and fades to milky white (green, blue, lilac, peach), fine white specks and short scratch flecks, a hairline warm amber rim that turns dark burnt orange where dark content meets the edge (edge refraction plus dispersion), soft rounded irregular shapes (rounded triangles, discs, rounded hexagons), and very little visible thickness. Composited over big black grotesk type, product UI and architecture photos. Overlapping shards show each other through the frost.

**Reference B: the 2025 phone-OS liquid glass material (platform design-guideline images, launch newsroom).** Looked at the guideline reference circles (clear over bricks, regular over beach, regular over space) at pixel level:
- Clear variant: interior slightly magnified, mild blur (~3-4px), a faint white haze lifting the blacks, strong compression and bending of content in a narrow bezel band, a 1px bright rim that is brightest at top left and bottom right (two lobes, opposite each other), faint warm/cool fringe in the rim.
- Regular variant: heavy blur, adaptive tint (milky white over light content, smoky dark over dark content), hairline darker outline on light grounds, the same twin specular lobes, soft drop shadow.
- Behaviour: specular highlights move with device motion; controls scale up and stretch with gesture velocity (squash and stretch) on press and drag; neighbouring glass shapes merge like liquid.

**kube.io "Liquid Glass in the browser".** Surface profiles over normalised bezel distance x: convex circle `sqrt(1-(1-x)^2)`, convex squircle `(1-(1-x)^4)^(1/4)` (the system look, flat-to-curve transition is smoother so the bezel looks thinner), concave, lip. Refraction by Snell's law with n1 = 1, n2 = 1.5, orthogonal incident rays, normal from the numeric derivative of the profile. Displacement map is RGBA with R = x, G = y, 128 neutral, multiplied by feDisplacementMap `scale`. Convex profiles sample inward, which matters because the backdrop is clipped at the element edge. SVG filters inside `backdrop-filter: url()` only work in Chromium.

**Open WebGL recreations (liquidGL, ybouane/liquidglass, liquid-glass-studio).** Common pieces: rounded-rect SDF with a half-round bevel height field, normals from central differences, chromatic aberration by sampling R/G/B at offsets along the normal (blue displaced most), Fresnel `pow(1 - N.z, 4)`, several Blinn-Phong lobes, pre-blurred background. Weak spots I want to beat: blocky blur upsampling, sRGB-space blending, banding, no glass-on-glass, no liquid merging, single material.

## Decisions

- **Name.** `glass` is taken on npm (a Solana CLI). Published name is `@qbeka/glass`.
- **One GPU material shader is the source of truth.** WebGL2 fragment shader with analytic SDFs (squircle rounded rect, ellipse, pill, rounded polygon for shards, SDF texture for custom SVG paths), a bezel height field, Snell refraction, per-material micro-surfaces (flutes, droplets, crackle, facets) and lighting. The TypeScript core mirrors the base math (SDFs, profiles, Snell, displacement map encoding) for unit tests and for a CPU fallback map; a Playwright test checks the GPU map against the TypeScript map.
- **Renderers.**
  - `webgl`: composites a source (image, canvas, video, or the studio scene) through the shader. Works in Chromium, Safari and Firefox. Used by the studio, exports, the gallery and the film.
  - `svg` (Chromium, live DOM): `backdrop-filter: url(#filter)` with feImage displacement maps baked on the GPU, three feDisplacementMaps for dispersion, feGaussianBlur, saturate. Lighting (specular, rim, specks, tint) is drawn by the shared GPU renderer into an overlay canvas so it reacts to the pointer every frame.
  - `css`: live DOM in Safari/Firefox. `backdrop-filter: blur() saturate()` plus the same GPU light overlay. No bending, everything else intact. Documented in the README matrix.
  - One shared offscreen WebGL context serves every `<Glass>` on the page (no context limit problems).
- **Blur quality.** Linear-light float targets (RGBA16F when available), a 13-tap downsample pyramid, bicubic B-spline sampling of coarse levels (no blocks), triangular dither at output, Oklab tint gradients. Per smooth-gradients skill.
- **Glass on glass.** Shards render in z-order, each pass re-blurs the accumulated image, so a green shard over a blue one shows the blue through its frost.
- **Liquid merging.** Liquid shapes in the same group are drawn in one pass with a smooth-union SDF, so they melt together when dragged close.
- **Motion.** Springs for press (scale up), drag (stretch along velocity, area preserved) and release wobble. `prefers-reduced-motion` turns it off.
- **Exports.** PNG up to 3840x2160 from an offscreen render. Seamless loop: shards move on closed Lissajous paths over an integer period, rendered frame by frame with a steppable clock and encoded with WebCodecs (H.264 MP4 via mp4-muxer, VP9 WebM via webm-muxer), falling back to MediaRecorder. Code export gives React and HTML snippets.
- **Fonts and assets.** Inter Tight / Inter (OFL) self-hosted via @fontsource. Backgrounds are self-generated (procedural gradients, type) plus CC0 photos listed in ASSETS.md.

## Materials (10)

| name | what it is |
|---|---|
| liquid | System-style liquid glass (reference B). Round 2: the bezel compresses the surroundings into the rim (monotonic outward sampling, up to ~3x) instead of Snell-smearing them, under a luminous edge band (pow(band, 6)), a crisp inset line, twin highlights that follow the pointer, 3-7% haze (measured against the reference frames), a soft shadow and adaptive tone. Variants `regular` (frost 10, zoom 0.05) and `clear` (frost 0.6, zoom 0.1). Auto bezel = clamp(0.18 x min half-size, 10, 28) px. |
| beach | Beach glass (reference A). Heavy frost, pastel tint mixed in Oklab (so stacked shards go milky, not khaki, and tints survive over photos), sparse clustered specks with log-normal sizes and 30% scratches weighted to the tint pool, type within ~80 px of the edge burning dark brown to amber (#2a1405 to #e08a2a), and type hidden further in. |
| frosted | Glassmorphism done right: blur, saturation, grain against banding, light inner edge, gentle sheen. |
| fluted | Reeded glass. Each 40 px rib maps a flipped, squeezed strip about 2x its width linearly across itself, defocusing toward the valleys, so there is no mosaic. Valley shading and one highlight per rib. |
| prism | Cut crystal: the chamfer is quantised into 8 sectors x 2 tiers of flat facets, each refracting a shifted copy. Dispersion is 9 spectral taps with Gaussian colour-matching weights, so fringes are a smooth rainbow. Dark polished facet edges with a bright lip and a glint where facets meet. |
| dichroic | Thin-film interference: R(λ) = ½ − ½·cos(2π·2nt·cosθ/λ) per channel, with θ from the bevel and the light (pointer) position and n·t varying slowly. Transmitted complementary colour over light content, reflected colour over dark. |
| rain | Clear pane with water droplets, each a tiny lens with a bright crescent, fogged between. |
| ice | Frozen glass: crackle cells with bent refraction, frost in the cracks. |
| hammered | Round dimples (smooth-min of bowls, so ridges are rounded), each a small lens, with tight glints. |
| smoked | Neutral-density glass: transmission falls with thickness, with a faint sky reflection and a light streak. |

Considered and cut in round 2: seeded (reads as rain without the drama), acrylic (indistinguishable from frosted at this level), stained (needs leading and real artwork to be good, not a shader preset). Glass numerals ship as a shape (`{ kind: 'text' }`) on any material rather than as a material.

Params (shared, minimal): `tint`, `frost`, `refraction`, `depth` (bezel width), `dispersion`, `rim`, `specks`, `light` (angle), `shape`, `radius`, `seed`.

## Scope

1. `packages/glass`: core math, shader, renderers, React `<Glass>`, vanilla `createGlass()`, shard generator, SVG path to SDF.
2. `apps/studio` on port 5172: stage with background (photo drop, URL screenshot via image URL, built-in backgrounds and big type), add/drag/delete shards, material library grid with live previews, a few params, export PNG / loop / code.
3. `/demo`: drag-to-compare flat UI vs glass UI, material gallery over the same busy content, `?film=1` scripted 15s autoplay with `window.__filmDone`.
4. Tests: vitest for math, Playwright visual test per material, FPS measurement with 5 shards over a scrolling page in EVIDENCE.md.

## Notes / calls made without asking

- "Paste a URL (screenshot it)": a browser cannot screenshot another site. The studio loads the URL as an image if it is one; for web pages it calls a dev-only Vite endpoint (`/api/shot`, `apps/studio/shot-plugin.ts`) that screenshots the page locally with Playwright at 1920x1080. Nothing leaves the machine and no keys are needed; a static deploy has image URLs and uploads only.
- No brand logos, names or assets from either reference are used anywhere in the repo. Reference images were only used locally for side-by-side comparison and are not committed.
- npm name: `glass` is taken, so the package is `@qbeka/glass` with `.` (vanilla + renderer) and `./react` entry points.
- One shader is the single source of truth. Studio, exports, the WebGL DOM path and the SVG path's displacement and light maps all come from it, so the look cannot drift between paths.
- DOM path order: `svg` on Chromium (true refraction of live DOM), `webgl` whenever a `source` image, canvas or video is passed (any browser, refracts that source only), otherwise `css` (blur, saturate and the same light layer, no bending). Safari and Firefox do not run SVG filters inside `backdrop-filter`, so live-DOM refraction there is not possible.
- WebGL `source` path: outside the source's visible box the page colour shows, so a panel half over a photo is not smeared by clamped edge pixels.
- Beach burn (dark content turning amber at the rim) is gated on a light average behind the shard, so it reads on type over paper and stays off over dark photos.
- SVG dispersion fringes are all displaced further inward from the red channel, so no channel samples outside the element and the cyan/red hairline on straight edges is gone.
- Glass inside glass is not supported on the DOM path (a backdrop-filter element is a backdrop root). The WebGL scene renderer does support stacking: each layer refracts everything under it, including other glass.

## Round 2 decisions

- **API split.** The root entry exports only `createGlass`, `GlassRenderer`, `hasWebGL2`, `generateShard`, `materials`, `materialNames`, `resolveParams`, `beachPalette` and types. Everything else moved to `@qbeka/glass/core`.
- **React forwarding.** `<Glass>` splits its props with `GLASS_OPTION_KEYS`: glass options go to `createGlass`, everything else goes to the element. `as` picks the tag.
- **Squash and stretch.** Stretch target is v / 16000 capped at 0.2, so a fast drag visibly stretches (15.7% at about 1240 px/s). The drag transform composes with the element's own transform.
- **DOM light layer in sRGB.** The light pass now un-premultiplies, encodes to sRGB and re-premultiplies, fixing mid-tones that came out darker on the DOM path than in WebGL.
- **Liquid on the DOM path.** The backdrop element is extended by the bezel's reach (BM px) so the compressed bezel can sample outside the element, and clipped back to the shape.
- **Text and path SDF resolution** follows the on-screen size times DPR, rounded up to a power of two (256 to 2048), and is keyed by aspect ratio, so large numerals stay clean and a shape can scale every frame without re-rasterising.
- **Reference policy.** The controls page compares against reference frames cropped locally into a gitignored folder. The page never names or shows their source, hides the comparison when the frames are absent, and the build deletes `dist/ref`.
- **Known gap.** CPU `sdShape` has no case for text and path shapes, so the demo's hit-testing on numerals uses the bounding box.

## Round 3 decisions

- **Square plates.** Chromium leaks the filtered rectangle when an element with `backdrop-filter` and `clip-path` sits inside a rounded overflow clip, and clipping a wrapper instead turns the wrapper into a backdrop root that sees nothing. The svg renderer now clips inside the filter: the last step multiplies the result by a shape mask (`feImage` + `feComposite operator="in"`). Only the css renderer still uses `clip-path`. `tests/api/plates.spec.ts` guards it.
- **Liquid edge.** The uniform 2 px white line is gone. The edge is a soft band tinted by what is behind it, brightest in two opposite lobes (towards the light and a weaker one opposite), plus a one-device-pixel line that follows the same lobes and nearly vanishes between them. Default `rim` is 0.75.
- **Adaptive tone reaches content.** `tone: 'auto'` sets `data-glass-tone` and `--glass-fg` on the element, sampled from `<img>` pixels under it when there are any (re-sampled after the image loads), otherwise from background colours.
- **Glass type.** Liquid text shapes are lenses, not squeezed bezels: the bezel defaults to 85% of the half-stroke (from the SDF's deepest point), refraction to 1.2, with dark walls, a cylindrical specular streak and no hairline. Text SDFs come from antialiased coverage, are rasterised at the target size, smoothed, and stored as R32F when linear float filtering exists.
- **Slider thumb.** It turns clear glass while held (no tint, deeper bezel, slightly larger), and the blue fill runs to the thumb's centre so the track shows through.
- **Beach burn.** Type under the edge band is sampled at about a third of the frost, so it survives as glyph-shaped blobs, burns over about 60 px and is faded by the milk, with a warm gold glint where burnt type meets the very edge. The DOM path still has no burn.
- **npm.** Not published. The README documents a from-source install.

## Round 4 decisions

- **Buttons reset themselves.** On mount the library injects one stylesheet whose rules sit behind `:where()`: buttons, links and `role=button` with glass lose the UA fill, border, padding and system font, and all glass text takes `--glass-fg`. Zero specificity beats the UA styles while any class or inline style still wins. `<Glass>` sets `data-glass` from its first render so there is no flash.
- **Install.** The README installs a `pnpm pack` tarball, because a folder install symlinks the package and bundlers then load a second React. `prepack` copies README and LICENSE into the package, and `files` ships them.
- **Glass numerals.** Text shapes get their own shape kind (4). Their SDF is blurred by about 0.15 of the half-stroke, which rounds joins and removes the medial crease. The profile is circular across the whole half-stroke, there is no haze, and Fresnel walls plus one specular highlight give the volume. The face is a static Roboto Flex instance at wdth 25, used at its natural proportions (aspect 1.15), not stretched.
- **Toggle.** It loads at rest: opaque white, 13% smaller. Held, it grows and turns clear, lensing the track.
- **Tone before scroll-in.** Off screen, hit-testing returns nothing, so the tone comes from overlapping images painted earlier in the document, then from ancestors. CSS background images count too.
- **Beach burn.** The thick edge pulls what is just outside about 0.6 bezel inward, so burnt type floats inside the rim. Near the type the tint fades and the glass goes milky white.
