import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Glass } from '../react/Glass';
import { css, cx, ensureUiStyles, useGlassDefaults, type GlassUiProps } from './base';

export type ButtonKind = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'color'>, GlassUiProps {
  /** primary is ink-tinted glass, secondary is the bare material, ghost shows glass only on hover, danger is red-tinted */
  kind?: ButtonKind;
  size?: ButtonSize;
}

css(`.glass-button { height: 40px; padding: 0 14px; border-radius: 8px; font-size: 14px; font-weight: 500; line-height: 20px; letter-spacing: -0.006em; display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap; user-select: none; }
.glass-button[data-size=sm] { height: 32px; padding: 0 10px; border-radius: 6px; font-size: 13px; }
.glass-button[data-size=lg] { height: 48px; padding: 0 18px; border-radius: 10px; font-size: 15px; }
.glass-button:disabled { color: color-mix(in srgb, var(--glass-fg, currentColor) 45%, transparent); cursor: not-allowed; }
.glass-button svg { width: 16px; height: 16px; flex: none; }`);

const kinds: Record<ButtonKind, Record<string, unknown>> = {
  // Pairs, so beach (which pools a two-colour tint) goes evenly dark too
  primary: { tint: ['#0a0a0a', '#1c1c1c'], tintAmount: 0.9, tone: 'dark', rim: 0.5 },
  secondary: {},
  ghost: { shadow: 0, rim: 0.35 },
  danger: { tint: ['#e5484d', '#d9363c'], tintAmount: 0.85, tone: 'dark' },
};

/** A crisp, compact button on glass. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ kind = 'secondary', size = 'md', material, glass, className, type = 'button', ...rest }, ref) {
  ensureUiStyles();
  const opts = useGlassDefaults({ interactive: true, ...kinds[kind] }, { material, glass });
  return <Glass as="button" ref={ref as never} className={cx('glass-ui', 'glass-button', className)} data-kind={kind} data-size={size} {...opts} {...({ type, ...rest } as object)} />;
});
