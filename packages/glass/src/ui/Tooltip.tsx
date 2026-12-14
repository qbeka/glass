import { Children, cloneElement, useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Glass } from '../react/Glass';
import { css, ensureUiStyles, overlaySurface, useGlassDefaults, type GlassUiProps } from './base';
import { springEasing } from '../dom/motion';
const pop = springEasing(0.26, 0.82);


export interface TooltipProps extends GlassUiProps {
  content: ReactNode;
  /** One focusable element: the trigger. */
  children: ReactElement;
  side?: 'top' | 'bottom';
  /** Hover delay in ms before it shows. Focus shows it at once. */
  delay?: number;
}

css(`.glass-tooltip-anchor { position: relative; display: inline-flex; }
.glass-tooltip { position: absolute; left: 50%; bottom: calc(100% + 8px); z-index: 50; display: block; padding: 6px 10px; border-radius: 8px; font-size: 12.5px; font-weight: 500; line-height: 16px; white-space: nowrap; pointer-events: none; transform-origin: 50% 100%; animation: glass-pop ${pop.duration}ms ${pop.easing} both; translate: -50% 0; }
.glass-tooltip[data-side=bottom] { bottom: auto; top: calc(100% + 8px); transform-origin: 50% 0; }
@keyframes glass-pop { from { scale: 0.9; } }`);

/** A short label that appears on hover or focus. */
export function Tooltip({ content, children, side = 'top', delay = 300, material, glass }: TooltipProps) {
  ensureUiStyles();
  const id = useId();
  const [open, setOpen] = useState(false);
  const timer = useRef(0);
  const g = overlaySurface(useGlassDefaults({ shadow: 0.15, depth: 3 }, { material, glass }), 0.75);
  useEffect(() => () => clearTimeout(timer.current), []);
  const show = (now: boolean) => {
    clearTimeout(timer.current);
    if (now) setOpen(true);
    else timer.current = window.setTimeout(() => setOpen(true), delay);
  };
  const hide = () => {
    clearTimeout(timer.current);
    setOpen(false);
  };
  const child = Children.only(children);
  return (
    <span className="glass-ui glass-tooltip-anchor" onPointerEnter={() => show(false)} onPointerLeave={hide} onFocus={() => show(true)} onBlur={hide} onKeyDown={(e) => e.key === 'Escape' && hide()}>
      {cloneElement(child as ReactElement<Record<string, unknown>>, { 'aria-describedby': open ? id : undefined })}
      {open && (
        <Glass as="span" role="tooltip" id={id} className="glass-tooltip" data-side={side} {...g}>
          {content}
        </Glass>
      )}
    </span>
  );
}
