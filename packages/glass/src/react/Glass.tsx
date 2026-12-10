import { createElement, forwardRef, useEffect, useImperativeHandle, useRef, type HTMLAttributes, type RefObject } from 'react';
import { createGlass, ensureControlReset, GLASS_OPTION_KEYS, type GlassHandle, type GlassOptions, type GlassSource } from '../dom/glass-element';

type DomProps = Omit<HTMLAttributes<HTMLElement>, keyof GlassOptions | 'children'>;

export interface GlassProps extends Omit<GlassOptions, 'source'>, DomProps {
  /** Element type to render. Defaults to div. */
  as?: keyof JSX.IntrinsicElements;
  children?: React.ReactNode;
  /** Image, canvas or video behind the glass (or a ref to one) for the WebGL path. */
  source?: GlassSource | RefObject<GlassSource | null> | null;
  [data: `data-${string}`]: string | number | boolean | undefined;
}

const optionKeys = new Set<string>(GLASS_OPTION_KEYS);
const resolve = (s: GlassProps['source']) =>
  s && 'current' in (s as object) ? (s as RefObject<GlassSource | null>).current : ((s as GlassSource | null | undefined) ?? null);

/**
 * <Glass material="liquid" /> renders its children on real refracting glass.
 * Glass options configure the material; every other prop (id, title, tabIndex, aria-*, on*) goes to the element.
 */
export const Glass = forwardRef<HTMLElement, GlassProps>(function Glass(props, ref) {
  const { as = 'div', children, source, ...rest } = props;
  const el = useRef<HTMLElement | null>(null);
  const handle = useRef<GlassHandle | null>(null);
  useImperativeHandle(ref, () => el.current as HTMLElement);

  const glassOpts: GlassOptions = {};
  const dom: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rest)) {
    if (optionKeys.has(k)) (glassOpts as Record<string, unknown>)[k] = v;
    else dom[k] = v;
  }
  // Keep the latest onMove without re-creating the glass
  const onMove = useRef(glassOpts.onMove);
  onMove.current = glassOpts.onMove;
  const opts = { ...glassOpts, onMove: (x: number, y: number) => onMove.current?.(x, y) };

  const key = JSON.stringify(glassOpts, (_k, v) => (typeof v === 'function' ? undefined : v));
  const rendererKey = `${glassOpts.renderer ?? 'auto'}|${resolve(source) ? 1 : 0}`;

  useEffect(() => {
    if (!el.current) return;
    handle.current = createGlass(el.current, { ...opts, source: resolve(source) });
    return () => {
      handle.current?.destroy();
      handle.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rendererKey]);

  useEffect(() => {
    handle.current?.update({ ...opts, source: resolve(source) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // The button reset applies from the first paint, before the glass mounts
  if (typeof document !== 'undefined') ensureControlReset();
  return createElement(as, { ref: el, 'data-glass': '', ...dom }, children);
});
