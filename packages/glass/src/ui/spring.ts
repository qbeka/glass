import { useRef } from 'react';
import { SpringValue } from '../dom/motion';

/**
 * A spring that lives as long as the component, driving styles directly without re-rendering.
 * `response` and `damping` are the system's terms: period in seconds and fraction of critical.
 */
export function useSpring(initial: number, response: number, damping: number, onChange: (v: number) => void, onRest?: (v: number) => void): SpringValue {
  const cb = useRef({ onChange, onRest });
  cb.current = { onChange, onRest };
  const s = useRef<SpringValue | null>(null);
  if (!s.current) s.current = new SpringValue(initial, response, damping, (v) => cb.current.onChange(v), (v) => cb.current.onRest?.(v));
  return s.current;
}
