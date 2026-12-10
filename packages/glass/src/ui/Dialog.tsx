import { forwardRef, useEffect, useId, useRef, type HTMLAttributes, type ReactNode } from 'react';
import { Glass } from '../react/Glass';
import { mergeRefs } from '../react/useGlass';
import { css, cx, ensureUiStyles, useGlassDefaults, type GlassUiProps } from './base';

export interface DialogProps extends Omit<HTMLAttributes<HTMLDialogElement>, 'title'>, GlassUiProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: ReactNode;
  /** Buttons along the bottom. */
  footer?: ReactNode;
}

css(`.glass-dialog { width: min(420px, calc(100vw - 32px)); max-height: calc(100dvh - 32px); padding: 22px; margin: auto; border: 0; border-radius: 22px; background: transparent; color: var(--glass-fg, inherit); overflow: visible; }
.glass-dialog[open] { display: flex; flex-direction: column; gap: 10px; animation: glass-dialog-in 220ms cubic-bezier(0.23, 1, 0.32, 1) both; }
.glass-dialog::backdrop { background: rgba(0, 0, 0, 0.22); animation: glass-fade 200ms ease-out both; }
.glass-dialog h2 { margin: 0; font-size: 17px; font-weight: 600; letter-spacing: -0.012em; line-height: 22px; }
.glass-dialog-footer { display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px; }
.glass-sheet { width: min(560px, calc(100vw - 16px)); margin: auto auto 8px; border-radius: 28px; padding: 26px 24px 24px; }
.glass-sheet[open] { animation-name: glass-sheet-in; animation-duration: 280ms; }
.glass-sheet::before { content: ''; position: absolute; top: 8px; left: 50%; width: 36px; height: 5px; margin-left: -18px; border-radius: 3px; background: currentColor; opacity: 0.25; }
@keyframes glass-dialog-in { from { scale: 0.96; translate: 0 6px; } }
@keyframes glass-sheet-in { from { translate: 0 100%; } }
@keyframes glass-fade { from { opacity: 0; } }`);

function useModal(open: boolean, onOpenChange: (o: boolean) => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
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

function make(kind: 'dialog' | 'sheet') {
  return forwardRef<HTMLDialogElement, DialogProps>(function Modal({ open, onOpenChange, title, footer, children, material, glass, className, ...rest }, ref) {
    ensureUiStyles();
    const id = useId();
    const m = useModal(open, onOpenChange);
    const g = useGlassDefaults({ shadow: 0.5, depth: kind === 'sheet' ? 22 : 18 }, { material, glass });
    // A modal sits in the top layer over a dimmed page, which tone sampling cannot see: pick a
    // reading tone from the material instead (dark for smoked glass, light for the rest)
    if (!g.tone || g.tone === 'auto') g.tone = g.material === 'smoked' ? 'dark' : 'light';
    if (g.material === 'liquid' && g.tone === 'light') {
      g.frost ??= 18;
      g.tint ??= '#ffffff';
      g.tintAmount ??= 0.5;
    }
    return (
      <Glass as="dialog" ref={mergeRefs(ref, m.ref) as never} className={cx('glass-ui', 'glass-dialog', kind === 'sheet' && 'glass-sheet', className)} aria-labelledby={title ? id : undefined} onClick={m.onClick as never} {...({ onClose: m.onClose } as object)} {...g} {...(rest as object)}>
        {title && <h2 id={id}>{title}</h2>}
        {children}
        {footer && <div className="glass-dialog-footer">{footer}</div>}
      </Glass>
    );
  });
}

/** A modal dialog on glass, built on the native <dialog>: focus is trapped, Escape and a backdrop click close it. */
export const Dialog = make('dialog');
/** The same modal as a floating sheet along the bottom of the screen. */
export const Sheet = make('sheet');
