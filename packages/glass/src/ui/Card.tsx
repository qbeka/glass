import { forwardRef, type HTMLAttributes } from 'react';
import { Glass } from '../react/Glass';
import { css, cx, ensureUiStyles, useGlassDefaults, type GlassUiProps } from './base';

export interface CardProps extends HTMLAttributes<HTMLDivElement>, GlassUiProps {}

css(`.glass-card { display: flex; flex-direction: column; gap: 8px; padding: 20px; border-radius: 18px; }`);

/** A glass surface for grouped content. */
export const Card = forwardRef<HTMLDivElement, CardProps>(function Card({ material, glass, className, ...rest }, ref) {
  ensureUiStyles();
  const opts = useGlassDefaults({}, { material, glass });
  return <Glass ref={ref as never} className={cx('glass-ui', 'glass-card', className)} {...opts} {...(rest as object)} />;
});
