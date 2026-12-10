import { forwardRef, useContext, type ButtonHTMLAttributes } from 'react';
import { Glass } from '../react/Glass';
import { css, cx, ensureUiStyles, InContainer, useGlassDefaults, type GlassUiProps } from './base';

export type ButtonKind = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'color'>, GlassUiProps {
  /** primary is ink-tinted glass, secondary is the bare material, ghost shows glass only on hover, danger is red-tinted */
  kind?: ButtonKind;
  size?: ButtonSize;
  /** capsule (default) or rounded, a rectangle with small corners */
  shape?: 'capsule' | 'rounded';
  /** A round button holding one icon; give it an aria-label */
  icon?: boolean;
}

css(`.glass-button { height: 40px; padding: 0 16px; border-radius: 20px; font-size: 14px; font-weight: 500; line-height: 20px; letter-spacing: -0.006em; display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap; user-select: none; }
.glass-button[data-size=sm] { height: 32px; padding: 0 12px; border-radius: 16px; font-size: 13px; }
.glass-button[data-size=lg] { height: 48px; padding: 0 20px; border-radius: 24px; font-size: 15px; }
.glass-button[data-shape=rounded] { border-radius: 8px; }
.glass-button[data-shape=rounded][data-size=sm] { border-radius: 6px; }
.glass-button[data-shape=rounded][data-size=lg] { border-radius: 10px; }
.glass-button[data-icon] { width: 40px; padding: 0; }
.glass-button[data-icon][data-size=sm] { width: 32px; }
.glass-button[data-icon][data-size=lg] { width: 48px; }
.glass-button[data-icon] svg { width: 18px; height: 18px; }
.glass-button[data-icon][data-size=lg] svg { width: 22px; height: 22px; }
.glass-button:disabled { color: color-mix(in srgb, var(--glass-fg, currentColor) 45%, transparent); cursor: not-allowed; }
.glass-button svg { width: 16px; height: 16px; flex: none; }`);

const kinds: Record<ButtonKind, Record<string, unknown>> = {
  // Prominent glass: tinted with the accent. Pairs, so beach (which pools a two-colour tint) goes even
  primary: { tint: ['#0a84ff', '#0077ed'], tintAmount: 0.82, tone: 'dark', rim: 0.6 },
  secondary: {},
  ghost: { shadow: 0, rim: 0.35 },
  danger: { tint: ['#e5484d', '#d9363c'], tintAmount: 0.85, tone: 'dark' },
};

/** A capsule or round glass button that swells on press. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ kind = 'secondary', size = 'md', shape = 'capsule', icon, material, glass, className, type = 'button', ...rest }, ref) {
  ensureUiStyles();
  const opts = useGlassDefaults({ interactive: true, ...(shape === 'capsule' ? { shape: 'pill' } : {}), ...kinds[kind] }, { material, glass });
  // In a GlassContainer the container draws one merged glass, so this is a plain button on it
  if (useContext(InContainer)) return <button ref={ref} className={cx('glass-ui', 'glass-button', className)} data-glass-item="" data-kind={kind} data-size={size} data-shape={shape} data-icon={icon || undefined} {...({ type, ...rest } as object)} />;
  return <Glass as="button" ref={ref as never} className={cx('glass-ui', 'glass-button', className)} data-kind={kind} data-size={size} data-shape={shape} data-icon={icon || undefined} {...opts} {...({ type, ...rest } as object)} />;
});
