/** Built-in backgrounds. Photos are CC0 (see ASSETS.md); type and paper are drawn here. */
export type BackgroundId = 'type' | 'poster' | 'dusk' | 'orange' | 'tulips' | 'palms' | 'concrete' | 'custom';

export interface BackgroundDef {
  id: BackgroundId;
  label: string;
  src?: string;
}

export const backgrounds: BackgroundDef[] = [
  { id: 'type', label: 'Type' },
  { id: 'poster', label: 'Poster' },
  { id: 'dusk', label: 'Dusk', src: '/bg/dusk.jpg' },
  { id: 'orange', label: 'Wall', src: '/bg/orange.jpg' },
  { id: 'tulips', label: 'Tulips', src: '/bg/tulips.jpg' },
  { id: 'palms', label: 'Palms', src: '/bg/palms.jpg' },
  { id: 'concrete', label: 'Concrete', src: '/bg/concrete.jpg' },
];

const cache = new Map<string, Promise<HTMLImageElement>>();
export function loadImage(src: string): Promise<HTMLImageElement> {
  let p = cache.get(src);
  if (!p) {
    p = new Promise((res, rej) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => res(img);
      img.onerror = rej;
      img.src = src;
    });
    cache.set(src, p);
  }
  return p;
}

export async function fontsReady() {
  await Promise.all([
    document.fonts.load('600 200px "Inter Tight Variable"'),
    document.fonts.load('500 20px "Inter Variable"'),
  ]).catch(() => undefined);
}

export function drawCover(g: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, w: number, h: number) {
  const s = Math.max(w / img.width, h / img.height);
  g.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s);
}

/**
 * Paint a background into a canvas at w x h CSS px times `scale` device px.
 * `text` is the big headline for type and poster.
 */
export async function paintBackground(
  canvas: HTMLCanvasElement,
  id: BackgroundId,
  w: number,
  h: number,
  scale: number,
  opts: {
    text?: string;
    image?: CanvasImageSource & { width: number; height: number };
    textColor?: string;
    /** Paint only the surround for a w x h bleed around a scene of sw x sh at (x, y). No type. */
    bleed?: { x: number; y: number; sw: number; sh: number };
  } = {},
) {
  await fontsReady();
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const g = canvas.getContext('2d')!;
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.fillStyle = id === 'poster' ? '#f5f4f1' : '#ffffff';
  g.fillRect(0, 0, w, h);
  const text = opts.text ?? 'Glass';
  // The bleed around the export frame is plain paper: only the shards show past the frame
  if (opts.bleed) return;
  if (id === 'type' || id === 'poster') {
    g.fillStyle = id === 'poster' ? '#f5f4f1' : '#ffffff';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#0b0b0b';
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    const lines = text.split('\n');
    let size = h * (id === 'type' ? 0.34 : 0.26);
    g.font = `600 ${size}px "Inter Tight Variable"`;
    const widest = Math.max(...lines.map((l) => g.measureText(l).width));
    const maxW = w * (id === 'type' ? 0.86 : 0.9);
    if (widest > maxW) size *= maxW / widest;
    g.font = `600 ${size}px "Inter Tight Variable"`;
    (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${-size * 0.045}px`;
    const lh = size * 0.92;
    if (id === 'type') {
      const top = h / 2 - ((lines.length - 1) * lh) / 2 + size * 0.36;
      lines.forEach((l, i) => g.fillText(l, w / 2, top + i * lh));
    } else {
      // Poster: set flush left, sitting on the bottom margin
      g.textAlign = 'left';
      const base = h * 0.9 - (lines.length - 1) * lh;
      lines.forEach((l, i) => g.fillText(l, w * 0.05, base + i * lh));
    }
    return;
  }
  const img = opts.image ?? (id !== 'custom' ? await loadImage(backgrounds.find((b) => b.id === id)!.src!) : null);
  if (img) drawCover(g, img, w, h);
  if (opts.text) {
    g.fillStyle = opts.textColor ?? '#ffffff';
    g.textAlign = 'center';
    let size = h * 0.3;
    g.font = `600 ${size}px "Inter Tight Variable"`;
    const tw = g.measureText(opts.text).width;
    if (tw > w * 0.86) size *= (w * 0.86) / tw;
    g.font = `600 ${size}px "Inter Tight Variable"`;
    (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${-size * 0.045}px`;
    g.fillText(opts.text, w / 2, h / 2 + size * 0.36);
  }
}
