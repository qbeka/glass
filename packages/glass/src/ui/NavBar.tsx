import { forwardRef, type HTMLAttributes } from 'react';
import { Glass } from '../react/Glass';
import { css, cx, ensureUiStyles, useGlassDefaults, type GlassUiProps } from './base';

export interface NavBarProps extends HTMLAttributes<HTMLElement>, GlassUiProps {}

css(`.glass-navbar { display: flex; align-items: center; gap: 4px; height: 52px; padding: 0 8px; border-radius: 26px; }
.glass-navbar a, .glass-navbar button:not([data-glass]) { height: 36px; padding: 0 14px; border-radius: 18px; display: inline-flex; align-items: center; font-size: 14px; font-weight: 500; color: inherit; text-decoration: none; background: transparent; border: 0; font: inherit; cursor: pointer; transition: background-color 120ms; }
.glass-navbar a:hover, .glass-navbar button:not([data-glass]):hover { background: color-mix(in srgb, currentColor 8%, transparent); }
.glass-navbar [aria-current=page] { background: color-mix(in srgb, currentColor 12%, transparent); }
.glass-navbar { max-width: 100%; box-sizing: border-box; }
.glass-navbar a, .glass-navbar button:not([data-glass]) { flex: 0 1 auto; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@media (max-width: 480px) { .glass-navbar { padding: 0 6px; gap: 2px; } .glass-navbar a, .glass-navbar button:not([data-glass]) { padding: 0 10px; font-size: 13px; } }`);

/** A floating navigation bar. Put links or buttons inside; mark the current one with aria-current="page". */
export const NavBar = forwardRef<HTMLElement, NavBarProps>(function NavBar({ material, glass, className, ...rest }, ref) {
  ensureUiStyles();
  const opts = useGlassDefaults({ shape: 'pill' }, { material, glass });
  return <Glass as="nav" ref={ref} className={cx('glass-ui', 'glass-navbar', className)} {...opts} {...(rest as object)} />;
});
