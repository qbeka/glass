import { forwardRef, type HTMLAttributes } from 'react';
import { Glass } from '../react/Glass';
import { css, cx, ensureUiStyles, useGlassDefaults, type GlassUiProps } from './base';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement>, GlassUiProps {}

css(`.glass-badge { display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 9px; border-radius: 11px; font-size: 12px; font-weight: 500; line-height: 1; white-space: nowrap; font-variant-numeric: tabular-nums; }`);

/** A small pill label. */
export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(function Badge({ material, glass, className, ...rest }, ref) {
  ensureUiStyles();
  const opts = useGlassDefaults({ shape: 'pill', depth: 6, shadow: 0.1 }, { material, glass });
  return <Glass as="span" ref={ref as never} className={cx('glass-ui', 'glass-badge', className)} {...opts} {...(rest as object)} />;
});
