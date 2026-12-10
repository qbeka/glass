# Assets

## Photos

Every photo is CC0 (public domain dedication) from Wikimedia Commons. Each was downscaled to at most 2560 px wide and re-encoded as JPEG.

| File | Source | Author |
|---|---|---|
| `apps/studio/public/bg/dusk.jpg` | [Dusk Sunset Sky.jpg](https://commons.wikimedia.org/wiki/File:Dusk_Sunset_Sky.jpg) | unknown, CC0 |
| `apps/studio/public/bg/orange.jpg` | [La Sabina, La Palma, PR-LP 16.1, orange flowers against wall.jpg](https://commons.wikimedia.org/wiki/File:La_Sabina,_La_Palma,_PR-LP_16.1,_orange_flowers_against_wall.jpg) | Gerda Arendt, CC0 |
| `apps/studio/public/bg/tulips.jpg` | [Tulips at Thanksgiving Point tulip festival.jpg](https://commons.wikimedia.org/wiki/File:Tulips_at_Thanksgiving_Point_tulip_festival.jpg) | Rockclaw1030, CC0 |
| `apps/studio/public/bg/palms.jpg` | [Purple flowers against palm leaves in public flower bed in Charco Azul.jpg](https://commons.wikimedia.org/wiki/File:Purple_flowers_against_palm_leaves_in_public_flower_bed_in_Charco_Azul.jpg) | Gerda Arendt, CC0 |
| `apps/studio/public/bg/concrete.jpg` | [Modern Architectural Design of Concrete Building.jpg](https://commons.wikimedia.org/wiki/File:Modern_Architectural_Design_of_Concrete_Building.jpg) | Lekeboy54, CC0 |

## Made for this project

- `apps/studio/public/favicon.svg`, a beach-glass shard drawn by hand as SVG.
- All UI icons (controls page play, pause, skip, tab bar and search) drawn as inline SVG in `apps/studio/demo/controls/main.tsx`.
- Every glass texture: specks, scratches, rain drops, ice cracks, flutes, facets, dimples and thin-film colours. The shader generates them procedurally, with no image files.
- Screenshots in `docs/`, captured from this repo with Playwright.

## Fonts

| Font | Package | License |
|---|---|---|
| Inter | `@fontsource-variable/inter` 5.3.1 | SIL OFL 1.1 |
| Inter Tight | `@fontsource-variable/inter-tight` 5.3.1 | SIL OFL 1.1 |
| Glass Numerals (`apps/studio/public/fonts/glass-numerals.woff2`) | A static instance of Roboto Flex (from `@fontsource-variable/roboto-flex` 5.3.2) at wght 500, wdth 25, opsz 144, XTRA 540, YTFI 788, subset to 0-9 and the colon with fontTools, renamed in CSS only | SIL OFL 1.1, text in `apps/studio/public/fonts/glass-numerals-OFL.txt` |

## Code dependencies

| Package | License | Used for |
|---|---|---|
| react, react-dom 18.3 | MIT | Studio, demo, `@qbeka/glass/react` (peer) |
| mp4-muxer 5.2 | MIT | MP4 loop export |
| webm-muxer 5.1 | MIT | WebM loop export |
| vite, tsup, typescript, vitest, @playwright/test | MIT / Apache-2.0 | build and tests |

No brand logos, names or brand assets appear anywhere in the repo.

## Local-only reference frames

`apps/studio/demo/controls/refs.sh` crops still frames from a public keynote into `apps/studio/public/ref/` for side-by-side comparison on the controls page. That folder is gitignored, the page hides the comparison when it is empty, and `vite build` deletes `dist/ref`, so the frames are never committed or shipped.
