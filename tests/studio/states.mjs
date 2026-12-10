// Screenshots every studio state and checks layout, export defaults, copied code and URL loading.
// Usage: node tests/studio/states.mjs <outdir>
import { chromium } from '@playwright/test';
const out = process.argv[2] ?? '.';
const BASE = process.env.BASE ?? 'http://localhost:5172';
const PKG = new URL('../../packages/glass/src/index.ts', import.meta.url).pathname;
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const errs = [];
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); };
const watch = (p, tag) => {
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(`${tag} ${m.type()}: ${m.text()}`); });
  p.on('pageerror', (e) => errs.push(`${tag} pageerror: ${e.message}`));
  p.on('requestfailed', (r) => errs.push(`${tag} requestfailed: ${r.url()}`));
};

// ---- desktop 1440x900 ----
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
watch(p, 'desktop');
await p.goto(BASE + '/', { waitUntil: 'load' });
await p.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
await p.waitForTimeout(800);
await p.screenshot({ path: `${out}/st-default.png` });

const center = await p.locator('.center').boundingBox();
const canvasBox = await p.locator('.stage-canvas').boundingBox();
let c = await p.locator('.stage-frame').boundingBox();
const fill = Math.max(c.width / center.width, c.height / center.height);
check(Math.abs(canvasBox.width - center.width) < 2 && Math.abs(canvasBox.height - center.height) < 2, `no letterbox: the stage canvas fills the centre column (${Math.round(canvasBox.width)}x${Math.round(canvasBox.height)} in ${Math.round(center.width)}x${Math.round(center.height)})`);
check(fill > 0.95, `16:9 export frame fills its area on one axis (${(fill * 100).toFixed(1)}%), ${Math.round(c.width)}x${Math.round(c.height)}`);
check(c.width * c.height > 0.5 * 1440 * 900, `frame covers ${((c.width * c.height) / (1440 * 900) * 100).toFixed(0)}% of the viewport`);

// material strip: all 10 tiles fully visible at 1440, no scrolling
const strip = await p.evaluate(() => {
  const s = document.querySelector('.strip').getBoundingClientRect();
  const tiles = [...document.querySelectorAll('.tile')].map((t) => t.getBoundingClientRect());
  const lib = document.querySelector('.library');
  return { n: tiles.length, inside: tiles.every((r) => r.left >= s.left - 0.5 && r.right <= s.right + 0.5), overflow: lib.scrollWidth - lib.clientWidth, letters: document.querySelectorAll('.tile canvas').length };
});
check(strip.n === 11 && strip.inside && strip.overflow <= 0, `material strip: ${strip.n} tiles fully visible at 1440, overflow ${strip.overflow}px`);

// export defaults
const sizeOn = await p.locator('[data-panel="export"] [aria-label="size"] [data-on="true"]').textContent();
check(sizeOn === '1080p', `export size defaults to ${sizeOn}`);
const labels = await p.locator('[data-panel="export"] .tune-row > .tune-k').allTextContents();
check(labels.join(',') === 'size,loop,length', `export rows labelled: ${labels.join(', ')}`);

const at = (x, y) => [c.x + (x / 1920) * c.width, c.y + (y / 1080) * c.height];
// select the blue shard (dips under the bottom of the wordmark, over the photo band)
let [x, y] = at(900, 860);
await p.mouse.click(x, y);
await p.waitForTimeout(300);
await p.screenshot({ path: `${out}/st-selected.png` });

// inspector rows are the API param names, spaced and lowercase (tintAmount reads "tint amount")
const API_LABELS = new Set(['shape', 'variant', 'tint', 'tint from', 'tint to', 'tint amount', 'frost', 'refraction', 'depth', 'dispersion', 'rim', 'specks', 'zoom', 'saturation', 'scale', 'shadow', 'light']);
const panelLabels = await p.evaluate(() => [...document.querySelectorAll('[data-panel="shard"] .tune-k')].map((e) => e.textContent));
const bad = panelLabels.filter((l) => !API_LABELS.has(l));
check(panelLabels.length > 4 && bad.length === 0, `inspector labels match the API: ${panelLabels.join(', ')}${bad.length ? ' (bad: ' + bad.join(', ') + ')' : ''}`);

// every material reads on the default scene: glass vs no glass under the shard
const decode = await b.newPage();
await decode.setContent('<html></html>');
const meanDiff = (a, b2) => decode.evaluate(async ([a, b2]) => {
  const load = async (s) => createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob());
  const [ia, ib] = await Promise.all([load(a), load(b2)]);
  const cv = new OffscreenCanvas(ia.width, ia.height);
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, ia.width, ia.height).data;
  g.clearRect(0, 0, ia.width, ia.height); g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, ia.width, ia.height).data;
  let d = 0; for (let i = 0; i < da.length; i += 4) d += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
  return d / (da.length / 4) / 3;
}, [a, b2]);
const selId = await p.evaluate(() => window.__studio.store.state.selected);
const tint0 = await p.evaluate(() => JSON.stringify(window.__studio.store.selectedShard().params.tint));
const home = await p.evaluate(() => { const s = window.__studio.store.selectedShard(); return { x: s.x, y: s.y }; });
const regionNow = () => p.evaluate(() => { const r = document.querySelector('.sel').getBoundingClientRect(); return { x: r.x + r.width * 0.2, y: r.y + r.height * 0.25, width: r.width * 0.6, height: r.height * 0.5 }; });
const shot = async (region) => (await p.screenshot({ clip: region })).toString('base64');
const diffs = [];
for (const m of ['liquid', 'frosted', 'fluted', 'ribbed', 'prism', 'dichroic', 'rain', 'ice', 'hammered', 'smoked', 'beach']) {
  // pick from the shard's home spot, so a pick over blank paper can slide it onto the type
  await p.evaluate(([id, home]) => { window.__studio.store.updateShard(id, { x: home.x, y: home.y }); window.__studio.store.set({ selected: id }); }, [selId, home]);
  await p.waitForTimeout(150);
  await p.evaluate((m) => window.__studio.pick(m), m);
  await p.waitForTimeout(450);
  const region = await regionNow();
  const pos = await p.evaluate(() => { const s = window.__studio.store.selectedShard(); return { x: s.x, y: s.y }; });
  await p.evaluate(() => window.__studio.store.set({ selected: null }));
  await p.waitForTimeout(350);
  const glass = await shot(region);
  await p.screenshot({ path: `${out}/st-mat-${m}.png`, clip: { x: c.x, y: c.y, width: c.width, height: c.height } });
  await p.evaluate(([id]) => window.__studio.store.updateShard(id, { x: -4000 }), [selId]);
  await p.waitForTimeout(300);
  const d = await meanDiff(await shot(region), glass);
  await p.evaluate(([id, pos]) => window.__studio.store.updateShard(id, pos), [selId, pos]);
  diffs.push(`${m} ${d.toFixed(1)}`);
  if (d < 8) failures.push(`material ${m} barely changes the scene (${d.toFixed(1)}/255)`);
}
check(diffs.every((t) => parseFloat(t.split(' ')[1]) >= 8), `every material reads on the default scene (mean change /255): ${diffs.join(', ')}`);
await p.evaluate(([id]) => window.__studio.store.set({ selected: id }), [selId]);
const tint1 = await p.evaluate(() => JSON.stringify(window.__studio.store.selectedShard().params.tint));
check(tint0 === tint1 && tint0 !== undefined, `re-picking beach keeps the shard's tint (${tint1})`);
await decode.close();

// a clear material picked over blank paper slides onto content
const moved = await p.evaluate(async () => {
  const S = window.__studio;
  S.store.set({ background: 'type', bgVersion: S.store.state.bgVersion + 1 });
  await new Promise((r) => setTimeout(r, 700));
  S.addShard('beach');
  const s = S.store.selectedShard();
  S.store.updateShard(s.id, { x: 180, y: 140, w: 300, h: 220 });
  const before = S.contrastUnder(S.store.selectedShard());
  S.pick('frosted');
  const after = S.store.selectedShard();
  const res = { before, after: S.contrastUnder(after), x: after.x, y: after.y };
  S.store.set({ shards: S.store.state.shards.filter((q) => q.id !== after.id), selected: null, background: 'type', bgVersion: S.store.state.bgVersion + 1 });
  await new Promise((r) => setTimeout(r, 700));
  return res;
});
check(moved.before < 0.06 && moved.after > 0.06, `frosted picked over blank paper slides onto the type (contrast ${moved.before.toFixed(3)} -> ${moved.after.toFixed(3)})`);
await p.evaluate(([id]) => window.__studio.store.set({ selected: id }), [selId]);
await p.waitForTimeout(300);

// drag the selection right up against the inspector: the outline must stay inside the stage
await p.evaluate(() => {
  window.__st = [];
  const loop = () => { window.__st.push([performance.now(), window.__studio.stretch()]); if (window.__st.length < 4000) requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
});
await p.mouse.move(x, y); await p.mouse.down();
const steps = 24;
const tDrag = Date.now();
for (let i = 1; i <= steps; i++) {
  await p.mouse.move(x + i * 40, y - i * 4);
  await p.waitForTimeout(12);
  if (i === 16) await p.screenshot({ path: `${out}/st-dragging.png` });
}
const speed = (steps * Math.hypot(40, 4)) / ((Date.now() - tDrag) / 1000);
const tUp = await p.evaluate(() => performance.now());
await p.mouse.up();
await p.waitForTimeout(700);
const sq = await p.evaluate((tUp) => {
  const before = window.__st.filter(([t]) => t < tUp).map(([, v]) => v);
  const after = window.__st.filter(([t]) => t >= tUp).map(([, v]) => v);
  return { peak: Math.max(...before), atUp: before[before.length - 1], undershoot: Math.min(...after) };
}, tUp);
check(sq.peak > 0.09, `drag at ~${Math.round(speed)} px/s stretches ${(sq.peak * 100).toFixed(1)}%`);
check(sq.undershoot < 0, `release overshoots past rest by ${(-sq.undershoot / sq.atUp * 100).toFixed(1)}% of the stretch`);
const clip = await p.evaluate(() => {
  const sel = document.querySelector('.sel').getBoundingClientRect();
  const stage = document.querySelector('.stage');
  const st = stage.getBoundingClientRect();
  const insp = document.querySelector('.tune-panel').getBoundingClientRect();
  // The overlay may extend past the stage box, but the stage clips it
  const clips = getComputedStyle(stage).overflow === 'hidden';
  // Probe the pixel stack at a point inside the inspector next to the edge
  const probe = document.elementFromPoint(insp.left + 6, Math.min(insp.bottom - 6, Math.max(insp.top + 6, sel.top + sel.height / 2)));
  return { clips, selRight: sel.right, stageRight: st.right, probeInRail: !!probe?.closest('.tune-panel') };
});
check(clip.clips && clip.probeInRail, `selection clipped to the stage (overlay right ${Math.round(clip.selRight)}, stage right ${Math.round(clip.stageRight)})`);
await p.screenshot({ path: `${out}/st-edge.png`, clip: { x: 1440 - 316 - 360, y: 52, width: 560, height: 600 } });

// switch material to liquid, then rotate it a little so the code check covers rotation
await p.click('[data-material="liquid"]');
await p.waitForTimeout(400);
await p.evaluate(() => { const s = window.__studio.store.selectedShard(); window.__studio.store.updateShard(s.id, { rotation: -0.31, w: 777, h: 313 }); });
await p.waitForTimeout(300);
await p.screenshot({ path: `${out}/st-liquid.png` });

// copied code keeps size, rotation, tint and options in both snippets
const code = await p.evaluate(() => {
  const s = window.__studio.store.selectedShard();
  return { s: { w: s.w, h: s.h, rot: s.rotation, material: s.material }, react: window.__studio.reactSnippet(s), html: window.__studio.htmlSnippet(s) };
});
const deg = Math.round((code.s.rot * 180) / Math.PI * 1000) / 1000;
check(code.react.includes(`width: ${code.s.w}`) && code.react.includes(`height: ${code.s.h}`), 'React snippet keeps exact size');
check(code.react.includes(`rotate: '${deg}deg'`), `React snippet keeps rotation ${deg}deg`);
check(code.html.includes(`width:${code.s.w}px`) && code.html.includes(`rotate:${deg}deg`), 'HTML snippet keeps exact size and rotation');
check(!/^\s{6}(tint|seed)=/m.test(code.react) && !/^\s{4}(tint|seed):/m.test(code.html), 'snippets leave out params equal to the material default (no tint, no seed on liquid)');
const opt = (src, re) => [...src.matchAll(re)].map((m) => m[1]).sort().join(',');
const reactKeys = opt(code.react, /^\s{6}(\w+)(?:=|$)/gm).replace(/(^|,)(material|shape|style)(?=,|$)/g, '').replace(/^,+|,+$/g, '').replace(/,+/g, ',');
const htmlKeys = opt(code.html, /^\s{4}(\w+):/gm).replace(/(^|,)(material|shape)(?=,|$)/g, '').replace(/^,+|,+$/g, '').replace(/,+/g, ',');
check(reactKeys === htmlKeys && reactKeys.includes('draggable'), `same options in both snippets: ${reactKeys}`);
const changed = await p.evaluate(() => { const S = window.__studio; const s = S.store.selectedShard(); S.store.updateShard(s.id, { params: { ...s.params, frost: 3 } }); return S.reactSnippet(S.store.selectedShard()); });
check(/frost=\{3\}/.test(changed), 'a changed param does appear in the snippet (frost={3})');

// render the HTML snippet on its own page and measure it
const q = await b.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 2 });
watch(q, 'snippet');
await q.goto(BASE + '/lab/dom.html');
await q.waitForFunction(() => window.__ready === true);
const measured = await q.evaluate(async ({ html, pkg }) => {
  for (const h of window.__handles) h.destroy();
  document.body.innerHTML = '<img src="/bg/palms.jpg" style="position:fixed;inset:0;width:100%;height:100%;object-fit:cover">';
  const [markup, script] = html.split('<script type="module">');
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:fixed;left:200px;top:220px';
  wrap.innerHTML = markup;
  document.body.appendChild(wrap);
  const body = script.replace('</script>', '').replace(/import \{([^}]+)\} from '@qbeka\/glass';/, `const {$1} = await import('/@fs${pkg}');`);
  await new Function(`return (async () => { ${body} })()`)();
  await new Promise((r) => setTimeout(r, 1200));
  const el = document.getElementById('glass');
  return { w: el.offsetWidth, h: el.offsetHeight, rotate: getComputedStyle(el).rotate, glass: el.dataset.glass ?? '' };
}, { html: code.html, pkg: PKG });
check(measured.w === Math.round(code.s.w) && measured.h === Math.round(code.s.h) && measured.rotate === `${deg}deg`, `pasted HTML renders ${measured.w}x${measured.h} rotate ${measured.rotate} (${measured.glass || 'renderer?'})`);
await q.screenshot({ path: `${out}/st-snippet.png` });
await q.close();

// add two liquid shards
await p.click('text=Add shard'); await p.waitForTimeout(200);
await p.click('text=Add shard'); await p.waitForTimeout(400);
await p.screenshot({ path: `${out}/st-added.png` });
// photo background
await p.click('button[aria-label="Palms"]');
await p.waitForTimeout(1500);
await p.screenshot({ path: `${out}/st-photo.png` });
// rain
await p.click('[data-material="rain"]'); await p.waitForTimeout(400);
await p.screenshot({ path: `${out}/st-rain.png` });

// URL: an image URL and a page URL (the page goes straight to the local screenshot endpoint)
const urlInput = p.locator('input[aria-label="Background URL"]');
for (const [tag, url] of [['image', `${BASE}/bg/dusk.jpg`], ['page', `${BASE}/lab/dom.html`]]) {
  const before = errs.length;
  await p.evaluate(() => window.__studio.store.set({ background: 'type', bgVersion: window.__studio.store.state.bgVersion + 1 }));
  await urlInput.fill(url);
  await urlInput.press('Enter');
  const ok = await p.waitForFunction((label) => window.__studio.store.state.background === 'custom' && window.__studio.store.state.customLabel === label, url, { timeout: 30000 }).then(() => true, () => false);
  await p.waitForTimeout(900);
  const shown = await p.evaluate(() => document.querySelector('.tune-note')?.textContent ?? '');
  check(ok && errs.length === before, `URL ${tag} loads with no console errors${shown ? ' (' + shown + ')' : ''}`);
  await p.screenshot({ path: `${out}/st-url-${tag}.png` });
}

// export: loop at the default 1080p
await p.keyboard.press('Escape');
await p.click('[data-export="loop"]');
await p.waitForTimeout(500);
await p.screenshot({ path: `${out}/st-export.png` });
await p.waitForFunction(() => /fps/.test(document.querySelector('.tune-status')?.textContent ?? ''), null, { timeout: 60000 });
const note = await p.locator('.tune-status').textContent();
check(/1920 × 1080/.test(note), `default loop export: ${note}`);
await p.screenshot({ path: `${out}/st-export-done.png` });
await p.close();

// ---- mobile 390x844 ----
const m = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
watch(m, 'mobile');
await m.goto(BASE + '/', { waitUntil: 'load' });
await m.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
await m.waitForTimeout(800);
await m.screenshot({ path: `${out}/st-mobile.png` });
await m.screenshot({ path: `${out}/st-mobile-full.png`, fullPage: true });
const mob = await m.evaluate(() => {
  const c = document.querySelector('.stage-canvas').getBoundingClientRect();
  const over = [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1) && !e.closest('.strip'); }).map((e) => e.className || e.tagName).slice(0, 5);
  return { scrollW: document.documentElement.scrollWidth, canvasW: c.width, over };
});
check(mob.scrollW <= 390 && mob.over.length === 0, `390px: no horizontal overflow (scrollWidth ${mob.scrollW}${mob.over.length ? ', ' + mob.over.join(' ') : ''})`);
check(mob.canvasW >= 380, `390px: stage is ${Math.round(mob.canvasW)}px wide`);
// tap-select a shard on mobile
const mf = await m.locator('.stage-frame').boundingBox();
await m.touchscreen.tap(mf.x + (900 / 1920) * mf.width, mf.y + (860 / 1080) * mf.height);
await m.waitForTimeout(400);
await m.screenshot({ path: `${out}/st-mobile-selected.png` });
await m.close();

console.log(errs.join('\n') || 'no console errors');
if (failures.length) console.log(`${failures.length} check(s) failed`);
await b.close();
process.exit(failures.length || errs.length ? 1 : 0);
