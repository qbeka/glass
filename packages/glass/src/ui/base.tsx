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

/** Sets the material and glass options for every kit component inside it. */
export function GlassProvider({ children, ...glass }: UseGlassOptions & { children?: ReactNode }) {
  const outer = useContext(Defaults);
  return <Defaults.Provider value={{ ...outer, ...glass }}>{children}</Defaults.Provider>;
}

/** Provider defaults, then the component's own defaults, then the instance's material and glass prop. */
export function useGlassDefaults(own: UseGlassOptions, p: GlassUiProps): UseGlassOptions {
  const ctx = useContext(Defaults);
  const out: UseGlassOptions = { material: 'liquid', ...ctx, ...own, ...p.glass };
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

css(`.glass-ui { box-sizing: border-box; font-family: inherit; color: var(--glass-fg, inherit); -webkit-font-smoothing: antialiased; }
.glass-ui *, .glass-ui *::before, .glass-ui *::after { box-sizing: border-box; }
.glass-ui:is(button, a) { -webkit-appearance: none; appearance: none; background: transparent; border: 0; margin: 0; font-family: inherit; color: var(--glass-fg, inherit); letter-spacing: inherit; text-decoration: none; }
.glass-ui :is(button, select, input):not(.glass-ui) { -webkit-appearance: none; appearance: none; background: transparent; border: 0; margin: 0; font-family: inherit; color: inherit; letter-spacing: inherit; }
@media (prefers-reduced-motion: reduce) { .glass-ui, .glass-ui * { transition-duration: 0ms !important; animation-duration: 0ms !important; } }`);
