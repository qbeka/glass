import { createContext, useContext, type ReactNode } from 'react';
import type { MaterialName } from '../materials';
import type { UseGlassOptions } from '../react/useGlass';

/** What every component in the kit takes on top of its own props. */
export interface GlassUiProps {
  /** Glass material. Defaults to the nearest GlassProvider, then liquid. */
  material?: MaterialName;
  /** Any other glass option (tint, frost, depth, ...), merged over the provider's. */
  glass?: UseGlassOptions;
}

const Defaults = createContext<UseGlassOptions>({});

/** True inside a GlassContainer: kit pieces then draw no glass of their own and the container draws one merged glass for all of them. */
export const InContainer = createContext(false);

/** Sets the material and glass options for every kit component inside it. */
export function GlassProvider({ children, ...glass }: UseGlassOptions & { children?: ReactNode }) {
  const outer = useContext(Defaults);
  return <Defaults.Provider value={{ ...outer, ...glass }}>{children}</Defaults.Provider>;
}

/**
 * Overlays (alerts, sheets, menus, toasts, tooltips) read like system popovers: a bright, mostly
 * opaque frost with lensing only at the rim, so text and photos behind never smear into dark blobs
 * under their labels. Smoked glass gets the dark version. Other materials keep their own look,
 * frosted harder, with a fixed reading tone since an overlay often floats over a dimmed page.
 */
export function overlaySurface(g: UseGlassOptions, strength = 0.8): UseGlassOptions {
  const out = { ...g };
  // Smoked and dichroic stay deep in colour whatever is behind them, so they carry white text
  if (!out.tone || out.tone === 'auto') out.tone = out.material === 'smoked' || out.material === 'dichroic' ? 'dark' : 'light';
  if (out.material === 'liquid' || out.material === 'frosted' || out.material === 'smoked') {
    const dark = out.tone === 'dark';
    out.frost = Math.max(out.frost ?? 0, 30);
    out.saturation ??= 0.9;
    out.tint ??= dark ? '#1c1c1e' : '#fbfbfd';
    out.tintAmount ??= dark ? strength * 0.85 : strength;
    out.zoom ??= 0;
    out.dispersion ??= 0.15;
  } else {
    // Patterned and tinted glass keeps its look but goes milky enough to read on
    out.frost = Math.max(out.frost ?? 0, 28);
    if (out.material === 'beach') out.tintAmount = Math.max(out.tintAmount ?? 0, 0.96);
    else {
      out.tint ??= '#f7f8fa';
      out.tintAmount = Math.max(out.tintAmount ?? 0, 0.66);
    }
  }
  return out;
}

/** Provider defaults, then the component's own defaults, then the instance's material and glass prop. */
/** The class that adds the system veil and edge, which only the liquid material wears. */
export const sysClass = (o: UseGlassOptions) => (o.material === 'liquid' ? 'glass-sys' : undefined);

export function useGlassDefaults(own: UseGlassOptions, p: GlassUiProps): UseGlassOptions {
  const ctx = useContext(Defaults);
  // Kit surfaces sit lightly at rest, with a far fainter shadow than a free-floating glass panel
  const out: UseGlassOptions = { material: 'liquid', shadow: 0.14, ...ctx, ...own, ...p.glass };
  if (p.material) out.material = p.material;
  return out;
}

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

let injected = false;
const rules: string[] = [];

/* Entrance animations never touch opacity: an element with opacity below 1 becomes a backdrop root,
   and the glass inside it would see nothing behind. */

/** Kit components register their CSS here. Rules are one class deep: they beat element selectors such as
 * a template's `button {}`, and the app's own classes, loaded later, still win. */
export function css(rule: string) {
  rules.push(rule);
}

export function ensureUiStyles() {
  if (injected || typeof document === 'undefined') return;
  injected = true;
  const st = document.createElement('style');
  st.dataset.glassUi = '';
  st.textContent = rules.join('\n');
  // After the library's control reset, before the app's own styles
  const reset = document.head.querySelector('style[data-glass-reset]');
  if (reset) reset.after(st);
  else document.head.prepend(st);
}

// Over white pages a light glass has nothing to show its edge against, so it gets the hairline
// system glass has there. It sits in ::after because the glass layer paints over inset shadows.
css(`.glass-ui[data-glass-tone=light]:not(.glass-container, .glass-sys)::after { content: ''; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 0.5px rgba(0, 0, 0, 0.09), 0 0.5px 2px rgba(0, 0, 0, 0.05); pointer-events: none; }`);

/*
 * The system control look shared by buttons, bars and fields. Liquid glass on its own only bends
 * and blurs; system controls also lift what is behind toward white in light surroundings and
 * barely in dark ones, and carry a thin bright edge with a hairline outside it. That layer is
 * ::before, kept between the glass and the label by pushing the glass one layer further down. --glass-veil can be set to change it.
 */
css(`.glass-sys > div[aria-hidden] { z-index: -2 !important; }
.glass-sys::before { content: ''; position: absolute; inset: 0; z-index: -1; border-radius: inherit; pointer-events: none; background: var(--glass-veil); box-shadow: inset 0 0.5px 0 rgba(255, 255, 255, var(--glass-edge-hi)), inset 0 0 0 0.5px rgba(255, 255, 255, calc(var(--glass-edge-hi) * 0.5)), 0 0 0 0.5px rgba(0, 0, 0, var(--glass-edge-lo)); transition: background-color 180ms, opacity 180ms; }
.glass-sys { --glass-veil: rgba(255, 255, 255, 0.5); --glass-edge-hi: 0.9; --glass-edge-lo: 0.06; }
.glass-sys[data-glass-tone=dark] { --glass-veil: rgba(255, 255, 255, 0.06); --glass-edge-hi: 0.2; --glass-edge-lo: 0.25; }
.glass-sys[data-glass-tone=dark] { color: #fff; }
.glass-sys[data-glass-tone=light] { color: #000; }`);

// Switch and slider knobs are solid white with a small drop shadow, and turn to clear glass while held
css(`.glass-knob.glass-sys { --glass-veil: #fff; }
.glass-knob.glass-sys::before { box-shadow: 0 2px 7px rgba(0, 0, 0, 0.14), 0 0.5px 1.5px rgba(0, 0, 0, 0.12); transition: background-color 200ms, box-shadow 200ms; }
[data-held] > .glass-knob.glass-sys { --glass-veil: rgba(255, 255, 255, 0.06); }
[data-held] > .glass-knob.glass-sys::before { box-shadow: inset 0 0.5px 0 rgba(255, 255, 255, 0.9), inset 0 0 0 0.5px rgba(255, 255, 255, 0.45), 0 4px 12px rgba(0, 0, 0, 0.12); }
@media (prefers-reduced-motion: reduce) { .glass-knob.glass-sys::before { transition: none; } }`);

css(`.glass-ui { box-sizing: border-box; font-family: inherit; color: var(--glass-fg, inherit); -webkit-font-smoothing: antialiased; }
.glass-ui *, .glass-ui *::before, .glass-ui *::after { box-sizing: border-box; }
.glass-ui:is(button, a) { -webkit-appearance: none; appearance: none; background: transparent; border: 0; margin: 0; font-family: inherit; color: var(--glass-fg, inherit); letter-spacing: inherit; text-decoration: none; }
.glass-ui :is(button, select, input):not(.glass-ui) { -webkit-appearance: none; appearance: none; background: transparent; border: 0; margin: 0; font-family: inherit; color: inherit; letter-spacing: inherit; }
@media (prefers-reduced-motion: reduce) { .glass-ui, .glass-ui * { transition-duration: 0ms !important; animation-duration: 0ms !important; } }`);
