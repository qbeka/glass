import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { createGlass, ensureControlReset, type GlassHandle, type GlassOptions, type GlassSource } from '../dom/glass-element';

export interface UseGlassOptions extends Omit<GlassOptions, 'source'> {
  /** Image, canvas or video behind the glass (or a ref to one) for the WebGL path. */
  source?: GlassSource | RefObject<GlassSource | null> | null;
}

export const resolveSource = (s: UseGlassOptions['source']): GlassSource | null =>
  s && 'current' in (s as object) ? (s as RefObject<GlassSource | null>).current : ((s as GlassSource | null | undefined) ?? null);

const stable = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === 'function' ? undefined : v));

/**
 * Turns whatever element the returned ref lands on into glass, and keeps it in step with the options.
 *
 *   const ref = useGlass({ material: 'frosted' });
 *   return <div ref={ref}>Hello</div>;
 */
export function useGlass<T extends HTMLElement = HTMLElement>(options: UseGlassOptions = {}): (el: T | null) => void {
  const [el, setEl] = useState<T | null>(null);
  const handle = useRef<GlassHandle | null>(null);
  const { source, onMove, ...glass } = options;
  const move = useRef(onMove);
  move.current = onMove;
  const src = resolveSource(source);
  const opts: GlassOptions = { ...glass, source: src, onMove: (x, y) => move.current?.(x, y) };

  // Rebuilt when something set at creation changes; everything else goes through update()
  // A material change goes through update(), which cross-fades instead of rebuilding
  const mount = `${glass.renderer ?? 'auto'}|${src ? 1 : 0}|${!!glass.draggable}|${!!glass.interactive}`;
  const key = stable(glass);

  useEffect(() => {
    if (!el) return;
    handle.current = createGlass(el, opts);
    return () => {
      handle.current?.destroy();
      handle.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [el, mount]);

  useEffect(() => {
    handle.current?.update(opts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, src]);

  if (typeof document !== 'undefined') ensureControlReset();
  return useCallback((node: T | null) => {
    // Marked before the first paint, so the zero-specificity button reset applies with no flash
    // A null here is React swapping refs or unmounting; unmounting is handled by the effect cleanup
    if (!node) return;
    node.setAttribute('data-glass', node.getAttribute('data-glass') ?? '');
    setEl(node);
  }, []);
}

/** Sets several refs (callback or object) to the same node. */
export function mergeRefs<T>(...refs: (((n: T | null) => void) | { current: T | null } | null | undefined)[]) {
  return (node: T | null) => {
    for (const r of refs) {
      if (typeof r === 'function') r(node);
      else if (r) r.current = node;
    }
  };
}
