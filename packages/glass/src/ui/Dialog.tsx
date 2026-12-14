import React, { forwardRef, useEffect, useId, useRef, type HTMLAttributes, type ReactNode } from 'react';
import { prefersReducedMotion, springEasing } from '../dom/motion';
import { useSpring } from './spring';
import { Glass } from '../react/Glass';
import { mergeRefs } from '../react/useGlass';
import { css, cx, ensureUiStyles, overlaySurface, useGlassDefaults, type GlassUiProps } from './base';

export interface DialogProps extends Omit<HTMLAttributes<HTMLDialogElement>, 'title'>, GlassUiProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: ReactNode;
  /** Buttons along the bottom. */
  footer?: ReactNode;
}

const press = springEasing(0.3, 0.7);

css(`.glass-dialog { position: fixed; inset: 0; width: min(320px, calc(100vw - 48px)); max-height: calc(100dvh - 32px); padding: 24px 16px 16px; margin: auto; border: 0; border-radius: 34px; background: transparent; color: var(--glass-fg, inherit); overflow: visible; text-align: center; }
.glass-dialog[open] { display: flex; flex-direction: column; gap: 6px; will-change: scale, translate; }
.glass-dialog::backdrop { background: rgba(0, 0, 0, 0.1); animation: glass-fade 200ms ease-out both; }
.glass-dialog[data-closing]::backdrop { animation: glass-fade-out 200ms ease-in both; }
.glass-dialog h2 { margin: 0 8px; font-size: 17px; font-weight: 600; letter-spacing: -0.02em; line-height: 22px; }
.glass-dialog-body { margin: 0 8px; font-size: 14px; line-height: 19px; letter-spacing: -0.01em; opacity: 0.72; }
.glass-dialog-footer { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 10px; margin-top: 16px; }
.glass-dialog-footer[data-stack] { grid-auto-flow: row; }
.glass-dialog-footer > .glass-button { height: 48px; padding: 0 12px; border-radius: 24px; font-size: 16px; font-weight: 600; }
/* Inside the panel the actions are flat fills on the frost, the way system alerts draw them */
.glass-dialog-footer > .glass-button > div[aria-hidden]:first-child { display: none; }
.glass-dialog-footer > .glass-button::before, .glass-dialog-footer > .glass-button::after { display: none; }
.glass-dialog-footer > .glass-button[data-kind] { background: rgba(120, 120, 128, 0.16); color: inherit; transition: background-color 120ms, scale ${press.duration}ms ${press.easing}; }
.glass-dialog-footer > .glass-button[data-kind]:hover { background: rgba(120, 120, 128, 0.24); }
.glass-dialog-footer > .glass-button[data-kind]:active { scale: 0.97; }
.glass-dialog-footer > .glass-button[data-kind=primary] { background: #0a84ff; color: #fff; }
.glass-dialog-footer > .glass-button[data-kind=danger] { color: #ff3b30; }
[data-glass-tone=dark] .glass-dialog-footer > .glass-button[data-kind=danger] { color: #ff453a; }
.glass-dialog-footer > .glass-button[data-kind=ghost] { background: transparent; }
.glass-sheet { inset: auto 0 8px; width: min(560px, calc(100vw - 16px)); margin: 0 auto; border-radius: 38px; padding: 30px 24px 20px; text-align: left; }
.glass-sheet { touch-action: pan-x; }
.glass-sheet h2, .glass-sheet .glass-dialog-body { margin-left: 0; margin-right: 0; }
.glass-sheet::before { content: ''; position: absolute; top: 8px; left: 50%; width: 36px; height: 5px; margin-left: -18px; border-radius: 3px; background: currentColor; opacity: 0.22; }
.glass-alert { width: min(300px, calc(100vw - 48px)); }
@keyframes glass-fade { from { opacity: 0; } }
@keyframes glass-fade-out { to { opacity: 0; } }`);

const INTERACTIVE = 'button, a, input, select, textarea, [role=slider], [contenteditable]';
/** Past the edge a sheet follows the finger less and less, like an overscrolled list. */
const rubber = (d: number, dim: number) => (1 - 1 / ((d * 0.55) / dim + 1)) * dim;

/*
 * Opening and closing ride one spring: a dialog's scale, or a sheet's offset as a fraction of its
 * height. Reopening mid-close, or letting go of a dragged sheet, carries on from where it is.
 */
function useModal(open: boolean, onOpenChange: (o: boolean) => void, sheet: boolean) {
  const ref = useRef<HTMLDialogElement>(null);
  const closing = useRef(false);
  const h = useRef(1);
  const paint = (v: number) => {
    const d = ref.current;
    if (!d) return;
    if (sheet) d.style.translate = `0 ${(v * h.current).toFixed(2)}px`;
    else d.style.scale = v.toFixed(4);
  };
  const pos = useSpring(sheet ? 1 : 0.9, 0.42, 0.8, paint, () => {
    const d = ref.current;
    if (!closing.current || !d) return;
    closing.current = false;
    delete d.dataset.closing;
    d.close();
  });
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open) {
      closing.current = false;
      delete d.dataset.closing;
      if (!d.open) {
        d.showModal();
        h.current = d.offsetHeight + 16;
        pos.jump(sheet ? 1 : 0.9);
      }
      // In with a soft bounce
      pos.configure(sheet ? 0.46 : 0.4, sheet ? 0.86 : 0.76);
      pos.to(sheet ? 0 : 1);
    } else if (d.open) {
      if (prefersReducedMotion()) return d.close();
      // Out quickly and without bounce, then the real close
      closing.current = true;
      d.dataset.closing = '';
      pos.configure(sheet ? 0.34 : 0.24, 1);
      pos.to(sheet ? 1 : 0.96);
    }
  }, [open, pos, sheet]);
  // Sheets follow a drag: down tracks the finger, up resists, and the release velocity decides
  const drag = useRef<{ id: number; y0: number; v0: number; ly: number; lt: number; v: number } | null>(null);
  // A drag ends in a click wherever the finger lifts, which must not read as a backdrop click
  const moved = useRef(false);
  const dragHandlers = sheet
    ? {
        onPointerDown: (e: React.PointerEvent<HTMLDialogElement>) => {
          if (e.button !== 0 || (e.target as HTMLElement).closest(INTERACTIVE) || !open) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          h.current = e.currentTarget.offsetHeight + 16;
          moved.current = false;
          drag.current = { id: e.pointerId, y0: e.clientY, v0: pos.value, ly: e.clientY, lt: performance.now(), v: 0 };
        },
        onPointerMove: (e: React.PointerEvent<HTMLDialogElement>) => {
          const g = drag.current;
          if (!g || g.id !== e.pointerId) return;
          const now = performance.now();
          const dt = Math.max(1, now - g.lt) / 1000;
          // Smoothed velocity in px/s
          g.v = g.v * 0.4 + ((e.clientY - g.ly) / dt) * 0.6;
          g.ly = e.clientY;
          g.lt = now;
          if (Math.abs(e.clientY - g.y0) > 4) moved.current = true;
          const dy = g.v0 * h.current + e.clientY - g.y0;
          pos.jump((dy >= 0 ? dy : -rubber(-dy, h.current)) / h.current);
        },
        onPointerUp: (e: React.PointerEvent<HTMLDialogElement>) => {
          const g = drag.current;
          if (!g || g.id !== e.pointerId) return;
          drag.current = null;
          const v = g.v / h.current;
          if (pos.value > 0.35 || g.v > 900) {
            pos.to(pos.value, v);
            onOpenChange(false);
          } else pos.to(0, v);
        },
        onPointerCancel: () => {
          drag.current = null;
          pos.to(0);
        },
      }
    : {};
  return {
    ref,
    dragHandlers,
    onClose: () => onOpenChange(false),
    // Escape asks to close, so the exit can play before the dialog really closes
    onCancel: (e: Event) => {
      e.preventDefault();
      onOpenChange(false);
    },
    // A click on the backdrop lands on the dialog itself, outside its box
    onClick: (e: React.MouseEvent<HTMLDialogElement>) => {
      if (e.target !== e.currentTarget) return;
      if (moved.current) {
        moved.current = false;
        return;
      }
      const r = e.currentTarget.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) onOpenChange(false);
    },
  };
}

function make(kind: 'dialog' | 'sheet' | 'alert') {
  return forwardRef<HTMLDialogElement, DialogProps>(function Modal({ open, onOpenChange, title, footer, children, material, glass, className, ...rest }, ref) {
    ensureUiStyles();
    const id = useId();
    const m = useModal(open, onOpenChange, kind === 'sheet');
    const g = overlaySurface(useGlassDefaults({ shadow: 0.22, depth: 4, refraction: 0.6 }, { material, glass }), 0.9);
    return (
      <Glass as="dialog" ref={mergeRefs(ref, m.ref) as never} className={cx('glass-ui', 'glass-dialog', kind === 'sheet' && 'glass-sheet', kind === 'alert' && 'glass-alert', className)} aria-labelledby={title ? id : undefined} onClick={m.onClick as never} {...({ onClose: m.onClose, onCancel: m.onCancel, ...m.dragHandlers } as object)} {...g} {...(rest as object)}>
        {title && <h2 id={id}>{title}</h2>}
        {children != null && children !== false && <div className="glass-dialog-body">{children}</div>}
        {footer && <div className="glass-dialog-footer" data-stack={kind === 'alert' || undefined}>{footer}</div>}
      </Glass>
    );
  });
}

/** A modal dialog on glass, built on the native <dialog>: focus is trapped, Escape and a backdrop click close it. */
export const Dialog = make('dialog');
/** The same modal as a floating sheet along the bottom of the screen. */
export const Sheet = make('sheet');
/** A short centred alert with stacked full-width actions, swelling in like the system one. */
export const Alert = make('alert');
