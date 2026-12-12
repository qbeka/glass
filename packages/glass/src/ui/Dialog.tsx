import { forwardRef, useEffect, useId, useRef, type HTMLAttributes, type ReactNode } from 'react';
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

css(`.glass-dialog { position: fixed; inset: 0; width: min(320px, calc(100vw - 48px)); max-height: calc(100dvh - 32px); padding: 24px 16px 16px; margin: auto; border: 0; border-radius: 34px; background: transparent; color: var(--glass-fg, inherit); overflow: visible; text-align: center; }
.glass-dialog[open] { display: flex; flex-direction: column; gap: 6px; animation: glass-dialog-in 420ms cubic-bezier(0.34, 1.36, 0.64, 1) both; }
.glass-dialog[data-closing] { animation: glass-dialog-out 140ms ease-in both; }
.glass-dialog::backdrop { background: rgba(0, 0, 0, 0.1); animation: glass-fade 200ms ease-out both; }
.glass-dialog h2 { margin: 0 8px; font-size: 17px; font-weight: 600; letter-spacing: -0.02em; line-height: 22px; }
.glass-dialog-body { margin: 0 8px; font-size: 14px; line-height: 19px; letter-spacing: -0.01em; opacity: 0.72; }
.glass-dialog-footer { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 10px; margin-top: 16px; }
.glass-dialog-footer[data-stack] { grid-auto-flow: row; }
.glass-dialog-footer > .glass-button { height: 48px; padding: 0 12px; border-radius: 24px; font-size: 16px; font-weight: 600; }
/* Inside the panel the actions are flat fills on the frost, the way system alerts draw them */
.glass-dialog-footer > .glass-button > div[aria-hidden]:first-child { display: none; }
.glass-dialog-footer > .glass-button::before, .glass-dialog-footer > .glass-button::after { display: none; }
.glass-dialog-footer > .glass-button[data-kind] { background: rgba(120, 120, 128, 0.16); color: inherit; transition: background-color 120ms, scale 240ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.glass-dialog-footer > .glass-button[data-kind]:hover { background: rgba(120, 120, 128, 0.24); }
.glass-dialog-footer > .glass-button[data-kind]:active { scale: 0.97; }
.glass-dialog-footer > .glass-button[data-kind=primary] { background: #0a84ff; color: #fff; }
.glass-dialog-footer > .glass-button[data-kind=danger] { color: #ff3b30; }
[data-glass-tone=dark] .glass-dialog-footer > .glass-button[data-kind=danger] { color: #ff453a; }
.glass-dialog-footer > .glass-button[data-kind=ghost] { background: transparent; }
.glass-sheet { inset: auto 0 8px; width: min(560px, calc(100vw - 16px)); margin: 0 auto; border-radius: 38px; padding: 30px 24px 20px; text-align: left; }
.glass-sheet[open] { animation: glass-sheet-in 380ms cubic-bezier(0.32, 1.12, 0.6, 1) both; }
.glass-sheet[data-closing] { animation: glass-sheet-out 180ms ease-in both; }
.glass-sheet h2, .glass-sheet .glass-dialog-body { margin-left: 0; margin-right: 0; }
.glass-sheet::before { content: ''; position: absolute; top: 8px; left: 50%; width: 36px; height: 5px; margin-left: -18px; border-radius: 3px; background: currentColor; opacity: 0.22; }
.glass-alert { width: min(300px, calc(100vw - 48px)); }
@keyframes glass-dialog-in { from { scale: 0.9; } }
@keyframes glass-dialog-out { to { scale: 0.96; } }
@keyframes glass-sheet-in { from { translate: 0 110%; } }
@keyframes glass-sheet-out { to { translate: 0 110%; } }
@keyframes glass-fade { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .glass-dialog[open], .glass-dialog[data-closing] { animation: none; } }`);

function useModal(open: boolean, onOpenChange: (o: boolean) => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      delete d.dataset.closing;
      d.showModal();
    }
    if (!open && d.open) {
      // A short exit, then the real close
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return d.close();
      d.dataset.closing = '';
      const t = setTimeout(() => {
        delete d.dataset.closing;
        d.close();
      }, 150);
      return () => clearTimeout(t);
    }
  }, [open]);
  return {
    ref,
    onClose: () => onOpenChange(false),
    // A click on the backdrop lands on the dialog itself, outside its box
    onClick: (e: React.MouseEvent<HTMLDialogElement>) => {
      if (e.target !== e.currentTarget) return;
      const r = e.currentTarget.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) onOpenChange(false);
    },
  };
}

function make(kind: 'dialog' | 'sheet' | 'alert') {
  return forwardRef<HTMLDialogElement, DialogProps>(function Modal({ open, onOpenChange, title, footer, children, material, glass, className, ...rest }, ref) {
    ensureUiStyles();
    const id = useId();
    const m = useModal(open, onOpenChange);
    const g = overlaySurface(useGlassDefaults({ shadow: 0.22, depth: 4, refraction: 0.6 }, { material, glass }), 0.9);
    return (
      <Glass as="dialog" ref={mergeRefs(ref, m.ref) as never} className={cx('glass-ui', 'glass-dialog', kind === 'sheet' && 'glass-sheet', kind === 'alert' && 'glass-alert', className)} aria-labelledby={title ? id : undefined} onClick={m.onClick as never} {...({ onClose: m.onClose } as object)} {...g} {...(rest as object)}>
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
