import '@fontsource-variable/inter-tight';
import '@fontsource-variable/inter';
import { GlassRenderer, generateShard, materialNames, type GlassLayer, type MaterialName } from '@qbeka/glass';

const q = new URLSearchParams(location.search);
const W = Number(q.get('w') ?? 1200);
const H = Number(q.get('h') ?? 700);
const scale = Number(q.get('s') ?? 1);
const bgName = q.get('bg') ?? 'type';
const mat = (q.get('m') ?? 'liquid') as MaterialName;
const layout = q.get('layout') ?? 'single';

async function makeBg(): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas');
  c.width = W * scale; c.height = H * scale;
  const g = c.getContext('2d')!;
  g.scale(scale, scale);
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  if (bgName === 'edge') { g.fillStyle = '#000'; g.fillRect(W / 2, 0, W / 2, H); }
  else if (bgName !== 'type') {
    const img = new Image(); img.src = `/bg/${bgName}.jpg`; await img.decode();
    const s = Math.max(W / img.width, H / img.height);
    g.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s);
  }
  if ((bgName === 'type' || q.get('type')) && bgName !== 'edge') {
    await document.fonts.load('600 260px "Inter Tight Variable"').catch(() => {});
    g.fillStyle = bgName === 'type' ? '#0b0b0b' : '#fff';
    g.font = `600 ${H * 0.36}px "Inter Tight Variable", "Inter Variable", Helvetica, Arial, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(q.get('text') ?? 'Glass', W / 2, H / 2);
    g.font = `500 22px "Inter Variable", Helvetica, Arial`;
    for (let i = 0; i < 6; i++) g.fillText('Refraction follows Snell 1.5 · 0123456789', W / 2, 60 + i * 30);
  }
  return c;
}

function layers(): GlassLayer[] {
  if (layout === 'all') {
    const cols = 4; const cw = W / cols; const ch = H / 2;
    return materialNames.map((m, i) => ({
      material: m,
      shapes: [{ x: cw * (i % cols) + cw / 2, y: ch * Math.floor(i / cols) + ch / 2, width: cw * 0.7, height: ch * 0.62, shape: m === 'beach' ? generateShard({ width: cw * 0.7, height: ch * 0.62, seed: i + 2 }) : { kind: 'rect', radius: 36, smooth: 3 } }],
    }));
  }
  if (layout === 'merge') {
    return [{ material: 'liquid', merge: 40, shapes: [
      { x: W * 0.4, y: H / 2, width: 220, height: 220, shape: { kind: 'circle' } },
      { x: W * 0.58, y: H / 2, width: 300, height: 140, shape: { kind: 'pill' } },
    ] }];
  }
  if (layout === 'overlap') {
    return [
      { material: 'beach', params: { tint: ['#f2a663', '#ffffff'], seed: 7 }, shapes: [{ x: W * 0.42, y: H * 0.5, width: 640, height: 560, rotation: 0.2, shape: generateShard({ width: 640, height: 560, seed: 7, kind: 'triangle' }) }] },
      { material: 'beach', params: { tint: ['#5b9ef0', '#ffffff'], seed: 9 }, shapes: [{ x: W * 0.6, y: H * 0.55, width: 640, height: 560, rotation: -0.4, shape: generateShard({ width: 640, height: 560, seed: 11, kind: 'triangle' }) }] },
    ];
  }
  if (layout === 'beach') {
    return [
      { material: 'beach', params: { tint: ['#b48cf0', '#ffffff'], seed: 3 }, shapes: [{ x: W * 0.12, y: H * 0.18, width: 520, height: 420, rotation: 0.3, shape: generateShard({ width: 520, height: 420, seed: 3, kind: 'triangle' }) }] },
      { material: 'beach', params: { tint: ['#8fd19e', '#ffffff'], seed: 5, light: 60 }, shapes: [{ x: W * 0.8, y: H * 0.05, width: 760, height: 560, shape: { kind: 'circle' } }] },
      { material: 'beach', params: { tint: ['#f2a663', '#ffffff'], seed: 7, light: 180 }, shapes: [{ x: W * 0.95, y: H * 0.7, width: 360, height: 640, rotation: -0.1, shape: generateShard({ width: 360, height: 640, seed: 7, kind: 'triangle' }) }] },
      { material: 'beach', params: { tint: ['#5b9ef0', '#ffffff'], seed: 9, light: -40 }, shapes: [{ x: W * 0.32, y: H * 0.95, width: 760, height: 520, rotation: -0.25, shape: generateShard({ width: 760, height: 520, seed: 11, kind: 'triangle' }) }] },
      ...(q.get('five') ? [{ material: 'liquid' as const, shapes: [{ x: W * 0.5, y: H * 0.5, width: 320, height: 120, shape: { kind: 'pill' as const } }] }] : []),
    ];
  }
  const w = Number(q.get('gw') ?? 420), h = Number(q.get('gh') ?? 260);
  const kind = q.get('shape') ?? (mat === 'beach' ? 'shard' : 'rect');
  const shape = kind === 'text' ? { kind: 'text' as const, text: q.get('text') ?? '7:41', font: q.get('font') ?? undefined } : kind === 'shard' ? generateShard({ width: w, height: h, seed: 4 }) : kind === 'circle' ? { kind: 'circle' as const } : kind === 'pill' ? { kind: 'pill' as const } : { kind: 'rect' as const, radius: Number(q.get('r') ?? 56), smooth: 3 };
  const params = q.get('p') ? JSON.parse(q.get('p')!) : undefined;
  return [{ material: mat, params, shapes: [{ x: Number(q.get('x') ?? W / 2), y: Number(q.get('y') ?? H / 2), width: w, height: h, shape }] }];
}

(async () => {
  const canvas = document.getElementById('c') as HTMLCanvasElement;
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  const r = new GlassRenderer(canvas);
  const bg = await makeBg();
  const ls = q.get('none') ? [] : layers();
  r.render({ width: W, height: H, scale, background: { source: bg, rect: [0, 0, W, H] }, layers: ls });
  (window as any).__ready = true;
  if (q.get('anim')) {
    const t0 = performance.now();
    const frames: number[] = [];
    (window as any).__frames = frames;
    const loop = () => {
      const t = (performance.now() - t0) / 1000;
      frames.push(performance.now());
      for (const [i, l] of ls.entries()) l.shapes[0].x += Math.sin(t * 2 + i) * 2;
      r.render({ width: W, height: H, scale, background: { source: bg, rect: [0, 0, W, H] }, layers: ls, time: t });
      requestAnimationFrame(loop);
    };
    loop();
  }
})().catch((e) => { document.body.textContent = String(e?.stack ?? e); (window as any).__ready = true; console.error(e); });
