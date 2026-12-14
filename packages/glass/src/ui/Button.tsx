import React, { forwardRef, useContext, useRef, type ButtonHTMLAttributes } from 'react';
import { useSpring } from './spring';
import { Glass } from '../react/Glass';
import { css, cx, ensureUiStyles, sysClass, InContainer, useGlassDefaults, type GlassUiProps } from './base';

export type ButtonKind = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'color'>, GlassUiProps {
  /** secondary is clear glass, primary is glass tinted with the accent, ghost shows glass only on hover, danger has a red label */
  kind?: ButtonKind;
  size?: ButtonSize;
  /** capsule (default) or rounded, a rectangle with small corners */
  shape?: 'capsule' | 'rounded';
  /** A round button holding one icon; give it an aria-label */
  icon?: boolean;
}

css(`.glass-button { height: 44px; padding: 0 18px; border-radius: 22px; font-size: 17px; font-weight: 590; line-height: 22px; letter-spacing: -0.022em; display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap; user-select: none; -webkit-tap-highlight-color: transparent; }
.glass-button[data-size=sm] { height: 34px; padding: 0 14px; border-radius: 17px; font-size: 15px; letter-spacing: -0.012em; }
.glass-button[data-size=lg] { height: 50px; padding: 0 22px; border-radius: 25px; font-weight: 600; }
.glass-button[data-shape=rounded] { border-radius: 10px; }
.glass-button[data-shape=rounded][data-size=sm] { border-radius: 8px; }
.glass-button[data-shape=rounded][data-size=lg] { border-radius: 12px; }
.glass-button[data-icon] { width: 44px; padding: 0; }
.glass-button[data-icon][data-size=sm] { width: 34px; }
.glass-button[data-icon][data-size=lg] { width: 50px; }
.glass-button svg { width: 20px; height: 20px; flex: none; }
.glass-button[data-icon] svg { width: 22px; height: 22px; }
.glass-button[data-icon][data-size=sm] svg { width: 18px; height: 18px; }
.glass-button[data-kind=primary], .glass-button[data-kind=primary][data-glass-tone] { color: #fff; font-weight: 600; --glass-veil: color-mix(in srgb, var(--glass-accent, #0a84ff) 84%, transparent); --glass-edge-hi: 0.5; --glass-edge-lo: 0.06; }
.glass-button[data-kind=danger][data-glass-tone] { color: #ff3b30; }
.glass-button[data-kind=danger][data-glass-tone=dark] { color: #ff6961; }
.glass-button[data-kind=ghost]::before { opacity: 0; }
.glass-button[data-kind=ghost]:hover::before { opacity: 1; }
.glass-button:disabled { opacity: 1; cursor: not-allowed; }
.glass-button:disabled > :not(div[aria-hidden]) { opacity: 0.4; }
/* Hover lifts the veil a little; pressing brightens it and a soft light follows the finger */
@media (hover: hover) { .glass-button.glass-sys:hover { --glass-veil: rgba(255, 255, 255, 0.62); } .glass-button.glass-sys[data-glass-tone=dark]:hover { --glass-veil: rgba(255, 255, 255, 0.12); } .glass-button[data-kind=primary][data-glass-tone]:hover { --glass-veil: color-mix(in srgb, var(--glass-accent, #0a84ff) 92%, #fff); } }
.glass-button::after { content: ''; position: absolute; inset: 0; z-index: -1; border-radius: inherit; pointer-events: none; background: radial-gradient(circle at var(--glass-px, 50%) var(--glass-py, 50%), rgba(255, 255, 255, 0.55), rgba(255, 255, 255, 0) 70%); opacity: 0; transition: opacity 260ms; }
.glass-button:active::after { opacity: 1; transition-duration: 80ms; }
.glass-button[data-glass-tone=dark]:active::after { background: radial-gradient(circle at var(--glass-px, 50%) var(--glass-py, 50%), rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0) 70%); }`);

const kinds: Record<ButtonKind, Record<string, unknown>> = {
  // Prominent glass: tinted with the accent. Pairs, so beach (which pools a two-colour tint) goes even
  // On the system glass the accent is the veil, so it reaches the rim
  primary: { tone: 'dark', rim: 0.6 },
  secondary: {},
  ghost: { shadow: 0, rim: 0.35 },
  // Destructive is a red label on the clear glass, as the system draws it
  danger: {},
};

/** A capsule or round glass button that swells on press. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ kind = 'secondary', size = 'md', shape = 'capsule', icon, material, glass, className, type = 'button', ...rest }, ref) {
  ensureUiStyles();
  // System controls bend in a thin band at the edge and blur lightly; the rest is the veil
  const h = size === 'sm' ? 34 : size === 'lg' ? 50 : 44;
  const opts = useGlassDefaults({ interactive: true, frost: 6, depth: Math.round(h * 0.24), zoom: 0, dispersion: 0.2, rim: 0.7, saturation: 1.6, shadow: 0.12, ...(shape === 'capsule' ? { shape: 'pill' } : {}), ...kinds[kind] }, { material, glass });
  // While held the button leans a little toward the finger on springs, and lets go with a bounce
  const target = useRef<HTMLButtonElement | null>(null);
  const lean = () => {
    if (target.current) target.current.style.translate = `${tx.value.toFixed(2)}px ${ty.value.toFixed(2)}px`;
  };
  const tx = useSpring(0, 0.3, 0.7, lean);
  const ty = useSpring(0, 0.3, 0.7, lean);
  const held = useRef(false);
  // In a GlassContainer the container draws one merged glass, so this is a plain button on it
  if (useContext(InContainer)) return <button ref={ref} className={cx('glass-ui', 'glass-button', className)} data-glass-item="" data-kind={kind} data-size={size} data-shape={shape} data-icon={icon || undefined} {...({ type, ...rest } as object)} />;
  const sys = !!sysClass(opts);
  // Other materials take the accent as a tint
  const look = !sys && kind === 'primary' && !glass?.tint ? { ...opts, tint: ['#0a84ff', '#0077ed'], tintAmount: 0.82 } : opts;
  const track = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!held.current) return;
    const el = e.currentTarget;
    target.current = el;
    const r = el.getBoundingClientRect();
    // The glow under the finger only shows while pressed, so hovering writes nothing
    el.style.setProperty('--glass-px', `${e.clientX - r.left}px`);
    el.style.setProperty('--glass-py', `${e.clientY - r.top}px`);
    const k = (v: number, m: number) => Math.max(-m, Math.min(m, v * 0.12));
    tx.to(k(e.clientX - (r.left + r.width / 2), 6));
    ty.to(k(e.clientY - (r.top + r.height / 2), 4));
  };
  const settle = () => {
    held.current = false;
    tx.to(0);
    ty.to(0);
  };
  const p = rest as Record<string, unknown>;
  const handlers = {
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => ((held.current = e.button === 0), track(e), (p.onPointerDown as ((e: unknown) => void) | undefined)?.(e)),
    onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => (track(e), (p.onPointerMove as ((e: unknown) => void) | undefined)?.(e)),
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => (settle(), (p.onPointerUp as ((e: unknown) => void) | undefined)?.(e)),
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => (settle(), (p.onPointerCancel as ((e: unknown) => void) | undefined)?.(e)),
    onPointerLeave: (e: React.PointerEvent<HTMLButtonElement>) => (settle(), (p.onPointerLeave as ((e: unknown) => void) | undefined)?.(e)),
  };
  return <Glass as="button" ref={ref as never} className={cx('glass-ui', 'glass-button', sys && 'glass-sys', className)} data-kind={kind} data-size={size} data-shape={shape} data-icon={icon || undefined} {...(look as object)} {...({ type, ...rest, ...handlers } as object)} />;
});
