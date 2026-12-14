import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Glass } from '../react/Glass';
import { css, ensureUiStyles, overlaySurface, useGlassDefaults, type GlassUiProps } from './base';
import { springEasing } from '../dom/motion';
const rise = springEasing(0.42, 0.8);


export interface ToastProps extends GlassUiProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
  /** Closes itself after this many ms. 0 keeps it up. */
  duration?: number;
  /** An action button on the right, such as Undo. */
  action?: ReactNode;
}

css(`.glass-toast { position: fixed; left: 50%; bottom: 24px; z-index: 1000; translate: -50% 0; display: flex; align-items: center; gap: 14px; min-height: 48px; max-width: calc(100vw - 32px); padding: 0 8px 0 18px; border-radius: 24px; font-size: 14px; font-weight: 500; animation: glass-toast-in ${rise.duration}ms ${rise.easing} both; }
.glass-toast:not(:has(> .glass-toast-action)) { padding-right: 18px; }
.glass-toast-action { display: flex; }
@keyframes glass-toast-in { from { translate: -50% calc(100% + 24px); } }`);

/** A brief message along the bottom of the screen, announced politely to screen readers. */
export function Toast({ open, onOpenChange, children, duration = 4000, action, material, glass }: ToastProps) {
  ensureUiStyles();
  const g = overlaySurface(useGlassDefaults({ shape: 'pill', shadow: 0.2, depth: 5 }, { material, glass }), 0.7);
  useEffect(() => {
    if (!open || !duration) return;
    const t = setTimeout(() => onOpenChange(false), duration);
    return () => clearTimeout(t);
  }, [open, duration, onOpenChange]);
  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <Glass role="status" aria-live="polite" className="glass-ui glass-toast" {...g}>
      <span>{children}</span>
      {action && <span className="glass-toast-action">{action}</span>}
    </Glass>,
    document.body,
  );
}
