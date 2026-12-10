import { createElement, forwardRef, useMemo, type HTMLAttributes, type JSX, type ReactNode } from 'react';
import { GLASS_OPTION_KEYS, type GlassOptions } from '../dom/glass-element';
import { mergeRefs, useGlass, type UseGlassOptions } from './useGlass';

type DomProps = Omit<HTMLAttributes<HTMLElement>, keyof GlassOptions | 'children'>;

export interface GlassProps extends UseGlassOptions, DomProps {
  /** Element type to render. Defaults to div. */
  as?: keyof JSX.IntrinsicElements;
  children?: ReactNode;
  [data: `data-${string}`]: string | number | boolean | undefined;
}

const optionKeys = new Set<string>(GLASS_OPTION_KEYS);

/** Splits props into glass options and everything else. */
export function splitGlassProps<P extends object>(props: P): [UseGlassOptions, Record<string, unknown>] {
  const glass: Record<string, unknown> = {};
  const rest: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props)) (optionKeys.has(k) ? glass : rest)[k] = v;
  return [glass as UseGlassOptions, rest];
}

/**
 * <Glass material="liquid" /> renders its children on real refracting glass.
 * Glass options configure the material; every other prop (id, title, tabIndex, aria-*, on*) goes to the element.
 */
export const Glass = forwardRef<HTMLElement, GlassProps>(function Glass(props, ref) {
  const { as = 'div', children, ...all } = props;
  const [glass, dom] = splitGlassProps(all);
  const glassRef = useGlass(glass);
  const merged = useMemo(() => mergeRefs(ref, glassRef), [ref, glassRef]);
  return createElement(as, { ref: merged, 'data-glass': '', ...dom }, children);
});
