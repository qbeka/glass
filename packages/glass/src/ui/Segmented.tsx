import { forwardRef, useCallback, useLayoutEffect, useRef, useState, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { Glass } from '../react/Glass';
import { css, cx, ensureUiStyles, useGlassDefaults, type GlassUiProps } from './base';

export interface SegmentOption {
  value: string;
  label: ReactNode;
}

css(`.glass-segmented { position: relative; display: inline-flex; padding: 3px; gap: 0; border-radius: 12px; height: 38px; }
.glass-segmented button { position: relative; z-index: 1; flex: 1 0 auto; height: 32px; padding: 0 14px; border: 0; margin: 0; border-radius: 9px; background: transparent; color: inherit; font: inherit; font-size: 13.5px; font-weight: 500; cursor: pointer; opacity: 0.7; transition: opacity 120ms; -webkit-tap-highlight-color: transparent; }
.glass-segmented button[aria-checked=true], .glass-segmented button[aria-selected=true] { opacity: 1; }
.glass-segmented button:focus-visible { outline: 2px solid var(--glass-fg, #1a1a1a); outline-offset: -2px; }
.glass-indicator { position: absolute; top: 3px; left: 0; height: 32px; border-radius: 9px; background: rgba(255, 255, 255, 0.78); box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12), 0 0 0 0.5px rgba(0, 0, 0, 0.04); transition: transform 260ms cubic-bezier(0.23, 1, 0.32, 1), width 260ms cubic-bezier(0.23, 1, 0.32, 1); }
[data-glass-tone=dark] > .glass-indicator { background: rgba(255, 255, 255, 0.2); box-shadow: none; }
.glass-segmented[data-glass-tone=light] button[aria-checked=true], .glass-segmented[data-glass-tone=light] button[aria-selected=true] { color: #0b0b0b; }`);

/** Slides an indicator under the chosen button. */
export function useIndicator(index: number) {
  const box = useRef<HTMLElement | null>(null);
  const [pos, setPos] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const b = el.querySelectorAll<HTMLElement>(':scope > button')[index];
      if (b) setPos({ x: b.offsetLeft, w: b.offsetWidth });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [index]);
  return { box, style: pos ? { transform: `translateX(${pos.x}px)`, width: pos.w } : { opacity: 0 } };
}

/** Arrow keys move along a row of options, wrapping at the ends. */
export function rovingKeys(e: KeyboardEvent, n: number, i: number, go: (i: number) => void) {
  const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
  const to = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : d ? (i + d + n) % n : -1;
  if (to < 0) return;
  e.preventDefault();
  go(to);
  ((e.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLElement>(':scope > button')[to])?.focus();
}

export interface SegmentedProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue'>, GlassUiProps {
  options: (SegmentOption | string)[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
}

const norm = (o: SegmentOption | string): SegmentOption => (typeof o === 'string' ? { value: o, label: o } : o);

/** A row of mutually exclusive options on one glass bar. */
export const Segmented = forwardRef<HTMLDivElement, SegmentedProps>(function Segmented({ options, value, defaultValue, onValueChange, material, glass, className, ...rest }, ref) {
  ensureUiStyles();
  const opts = options.map(norm);
  const [own, setOwn] = useState(defaultValue ?? opts[0]?.value);
  const v = value ?? own;
  const i = Math.max(0, opts.findIndex((o) => o.value === v));
  const ind = useIndicator(i);
  const g = useGlassDefaults({ shadow: 0.2 }, { material, glass });
  const pick = (k: number) => {
    setOwn(opts[k].value);
    onValueChange?.(opts[k].value);
  };
  const box = ind.box;
  const setRef = useCallback(
    (n: HTMLElement | null) => {
      box.current = n;
      if (typeof ref === 'function') ref(n as HTMLDivElement);
      else if (ref) ref.current = n as HTMLDivElement;
    },
    [ref, box],
  );
  return (
    <Glass ref={setRef} role="radiogroup" className={cx('glass-ui', 'glass-segmented', className)} {...g} {...(rest as object)}>
      <span className="glass-indicator" style={ind.style} aria-hidden="true" />
      {opts.map((o, k) => (
        <button key={o.value} type="button" role="radio" aria-checked={k === i} tabIndex={k === i ? 0 : -1} onClick={() => pick(k)} onKeyDown={(e) => rovingKeys(e, opts.length, i, pick)}>
          {o.label}
        </button>
      ))}
    </Glass>
  );
});
