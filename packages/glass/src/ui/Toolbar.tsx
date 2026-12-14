import { forwardRef, type ButtonHTMLAttributes, type HTMLAttributes, type KeyboardEvent } from 'react';
import { Glass } from '../react/Glass';
import { css, cx, ensureUiStyles, sysClass, useGlassDefaults, type GlassUiProps } from './base';
import { springEasing } from '../dom/motion';
const swell = springEasing(0.3, 0.7);


css(`.glass-toolbar { display: inline-flex; align-items: center; gap: 0; height: 48px; padding: 0 4px; border-radius: 24px; box-sizing: border-box; }
.glass-toolbar-button { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-width: 44px; height: 40px; padding: 0 10px; border: 0; margin: 0; border-radius: 20px; background: transparent; color: inherit; font: inherit; font-size: 17px; font-weight: 500; letter-spacing: -0.022em; cursor: pointer; -webkit-tap-highlight-color: transparent; transition: background-color 160ms, scale ${swell.duration}ms ${swell.easing}; }
.glass-toolbar-button svg { width: 22px; height: 22px; flex: none; }
.glass-toolbar-button:hover { background: color-mix(in srgb, currentColor 9%, transparent); }
.glass-toolbar-button:active { background: color-mix(in srgb, currentColor 16%, transparent); scale: 1.12; }
.glass-toolbar-button:focus-visible { outline: 2px solid var(--glass-fg, #1a1a1a); outline-offset: -2px; }
.glass-toolbar-sep { width: 1px; height: 22px; margin: 0 4px; background: currentColor; opacity: 0.18; }
@media (prefers-reduced-motion: reduce) { .glass-toolbar-button { transition: none; } }`);

export interface ToolbarProps extends HTMLAttributes<HTMLDivElement>, GlassUiProps {}

/** A floating capsule of actions sharing one piece of glass. Arrow keys move between them. */
export const Toolbar = forwardRef<HTMLDivElement, ToolbarProps>(function Toolbar({ material, glass, className, onKeyDown, ...rest }, ref) {
  ensureUiStyles();
  const g = useGlassDefaults({ shape: 'pill', shadow: 0.18 }, { material, glass });
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e);
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    const bs = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('.glass-toolbar-button:not(:disabled)'));
    const at = bs.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    e.preventDefault();
    bs[(at + d + bs.length) % bs.length].focus();
  };
  return <Glass ref={ref as never} role="toolbar" className={cx('glass-ui', 'glass-toolbar', sysClass(g), className)} onKeyDown={keys} {...g} {...(rest as object)} />;
});

export interface ToolbarButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {}

/** An action inside a Toolbar. Icon-only buttons need an aria-label. */
export const ToolbarButton = forwardRef<HTMLButtonElement, ToolbarButtonProps>(function ToolbarButton({ className, type = 'button', ...rest }, ref) {
  return <button ref={ref} type={type} className={cx('glass-toolbar-button', className)} {...rest} />;
});

/** A thin divider between groups of toolbar actions. */
export function ToolbarSeparator() {
  return <span className="glass-toolbar-sep" role="separator" aria-orientation="vertical" />;
}
