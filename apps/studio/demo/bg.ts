import { paintBackground, fontsReady, type BackgroundId } from '../src/shared/backgrounds';
import type { SceneDef } from './scenes';

/** Giant black word on white, as large as the frame allows. */
async function paintWord(c: HTMLCanvasElement, text: string, w: number, h: number, scale: number, frac = 0.9) {
  await fontsReady();
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  const g = c.getContext('2d')! as CanvasRenderingContext2D & { letterSpacing: string };
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#0b0b0b';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  let size = 100;
  g.font = `600 ${size}px "Inter Tight Variable"`;
  g.letterSpacing = `${-size * 0.05}px`;
  const m = g.measureText(text);
  size = Math.min((w * frac * 100) / m.width, h * 0.62);
  g.font = `600 ${size}px "Inter Tight Variable"`;
  g.letterSpacing = `${-size * 0.05}px`;
  // Centre on the cap height, not the em box
  g.fillText(text, w / 2, h / 2 + size * 0.36);
}

export function paintScene(c: HTMLCanvasElement, bg: SceneDef['bg'], w: number, h: number, scale: number) {
  if (bg.kind === 'photo') return paintBackground(c, bg.id as BackgroundId, w, h, scale);
  // On phones a sized word grows so it still reads at 390 px
  const frac = bg.size ? (w < 700 ? Math.min(0.84, bg.size * 1.6) : bg.size) : 0.9;
  return paintWord(c, bg.text, w, h, scale, frac);
}
