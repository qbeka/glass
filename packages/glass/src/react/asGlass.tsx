import { createElement, forwardRef, useMemo, type ComponentPropsWithoutRef, type ComponentType, type ElementRef, type ForwardRefExoticComponent, type JSX, type PropsWithoutRef, type RefAttributes } from 'react';
import { mergeRefs, useGlass, type UseGlassOptions } from './useGlass';

type Target = ComponentType<any> | keyof JSX.IntrinsicElements;

export type AsGlassProps<C extends Target> = ComponentPropsWithoutRef<C> & {
  /** Glass options for this instance, merged over the defaults given to asGlass. */
  glass?: UseGlassOptions;
};

/**
 * Wraps any component that forwards its ref to a DOM element (shadcn, Radix, your own) so it
 * renders on glass. Glass options live in one `glass` prop, so they never clash with the
 * component's own props such as `variant` or `size`.
 *
 *   const GlassButton = asGlass(Button, { material: 'frosted' });
 *   <GlassButton variant="outline" glass={{ tint: '#8fd19e' }}>Save</GlassButton>
 */
export function asGlass<C extends Target>(Component: C, defaults: UseGlassOptions = {}) {
  const Wrapped = forwardRef<ElementRef<C>, AsGlassProps<C>>(function AsGlass(props, ref) {
    const { glass, ...rest } = props as AsGlassProps<C>;
    const glassRef = useGlass({ ...defaults, ...glass });
    const merged = useMemo(() => mergeRefs(ref as never, glassRef as never), [ref, glassRef]);
    return createElement(Component as ComponentType<any>, { ...rest, ref: merged, 'data-glass': '' });
  });
  const name = typeof Component === 'string' ? Component : (Component as { displayName?: string; name?: string }).displayName ?? (Component as { name?: string }).name ?? 'Component';
  Wrapped.displayName = `asGlass(${name})`;
  return Wrapped as ForwardRefExoticComponent<PropsWithoutRef<AsGlassProps<C>> & RefAttributes<ElementRef<C>>>;
}
