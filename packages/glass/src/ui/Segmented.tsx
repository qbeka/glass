import { forwardRef, useCallback, useLayoutEffect, useRef, useState, type HTMLAttributes, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Glass } from '../react/Glass';
import { css, cx, ensureUiStyles, sysClass, useGlassDefaults, type GlassUiProps } from './base';

export interface SegmentOption {
  value: string;
  label: ReactNode;
}

css(`.glass-segmented { position: relative; display: inline-flex; padding: 3px; gap: 0; border-radius: 18px; height: 36px; box-sizing: border-box; touch-action: none; }
/* The track is the grey control fill over the glass, and the selection a white capsule on it */
.glass-segmented.glass-sys[data-glass-tone=light] { --glass-veil: rgba(118, 118, 128, 0.12); }
.glass-segmented.glass-sys[data-glass-tone=dark] { --glass-veil: rgba(118, 118, 128, 0.24); }
.glass-lens-wrap { position: relative; display: inline-flex; vertical-align: middle; }
.glass-lens { position: absolute; left: 0; pointer-events: none; visibility: hidden; transform: scale(0.85); transition: transform 280ms cubic-bezier(0.34, 1.56, 0.64, 1), left 260ms cubic-bezier(0.23, 1, 0.32, 1), width 260ms cubic-bezier(0.23, 1, 0.32, 1), visibility 0s 280ms; }
.glass-lens-wrap[data-pressed] > .glass-lens { visibility: visible; transform: scale(1.3); transition: transform 280ms cubic-bezier(0.34, 1.56, 0.64, 1), left 160ms cubic-bezier(0.23, 1, 0.32, 1), width 160ms cubic-bezier(0.23, 1, 0.32, 1), visibility 0s; }
.glass-lens-wrap[data-pressed] .glass-indicator { opacity: 0; }
.glass-segmented button { position: relative; z-index: 1; flex: 1 0 auto; height: 30px; padding: 0 16px; border: 0; margin: 0; border-radius: 15px; background: transparent; color: inherit; font: inherit; font-size: 14px; font-weight: 500; letter-spacing: -0.01em; cursor: pointer; transition: font-weight 120ms; -webkit-tap-highlight-color: transparent; }
.glass-segmented button[aria-checked=true], .glass-segmented button[aria-selected=true] { font-weight: 600; }
.glass-segmented button:focus-visible { outline: 2px solid var(--glass-fg, #1a1a1a); outline-offset: -2px; }
.glass-indicator { position: absolute; top: 3px; left: 0; height: 30px; border-radius: 15px; background: #fff; box-shadow: 0 2px 6px rgba(0, 0, 0, 0.1), 0 0 0 0.5px rgba(0, 0, 0, 0.04); transition: transform 260ms cubic-bezier(0.23, 1, 0.32, 1), width 260ms cubic-bezier(0.23, 1, 0.32, 1), opacity 120ms; }
[data-glass-tone=dark] > .glass-indicator { background: rgba(255, 255, 255, 0.2); box-shadow: none; }
.glass-segmented[data-glass-tone=light] button[aria-checked=true], .glass-segmented[data-glass-tone=light] button[aria-selected=true] { color: #0b0b0b; }`);

/** Slides an indicator under the chosen button. */
export function useIndicator(index: number) {
  const box = useRef<HTMLElement | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const b = el.querySelectorAll<HTMLElement>(':scope > button')[index];
      if (b) setPos({ x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [index]);
  return { box, pos, style: pos ? { transform: `translateX(${pos.x}px)`, width: pos.w } : { opacity: 0 } };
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

export interface SegmentedProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue' | 'role'>, GlassUiProps {
  options: (SegmentOption | string)[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
}

const norm = (o: SegmentOption | string): SegmentOption => (typeof o === 'string' ? { value: o, label: o } : o);

interface LensGroupProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'role'>, GlassUiProps {
  items: SegmentOption[];
  index: number;
  pick: (k: number) => void;
  role: 'radiogroup' | 'tablist';
  barClass: string;
  barDefaults?: Record<string, unknown>;
  renderItem?: (o: SegmentOption) => ReactNode;
  itemProps?: (k: number) => Record<string, unknown>;
}

/**
 * A glass bar of options with a sliding selection. Press and the selection lifts out of the bar
 * as a clear lens that magnifies what it passes over, and follows the finger across the options.
 * The lens is a sibling of the bar, not a child, so it can refract the bar itself.
 */
export const LensGroup = forwardRef<HTMLDivElement, LensGroupProps>(function LensGroup({ items, index: i, pick, role, barClass, barDefaults, renderItem, itemProps, material, glass, className, style, ...rest }, ref) {
  ensureUiStyles();
  const ind = useIndicator(i);
  const [pressed, setPressed] = useState(false);
  const g = useGlassDefaults({ shadow: 0.12, ...barDefaults }, { material, glass });
  const lens = useGlassDefaults({ shape: 'pill', variant: 'clear', zoom: 0.22, depth: 6, rim: 0.9, shadow: 0.25, tone: 'light' }, { material: 'liquid', glass: { ...glass, ...(material ? { material } : {}) } });
  const box = ind.box;
  const setRef = useCallback(
    (n: HTMLElement | null) => {
      box.current = n;
      if (typeof ref === 'function') ref(n as HTMLDivElement);
      else if (ref) ref.current = n as HTMLDivElement;
    },
    [ref, box],
  );
  const under = (x: number) => {
    const bs = box.current?.querySelectorAll<HTMLElement>(':scope > button') ?? [];
    let best = -1;
    let d = Infinity;
    bs.forEach((b, k) => {
      const r = b.getBoundingClientRect();
      const dk = Math.abs(r.left + r.width / 2 - x);
      if (dk < d) (d = dk), (best = k);
    });
    return best;
  };
  const p = ind.pos;
  return (
    <span className={cx('glass-lens-wrap', className)} style={style} data-pressed={pressed || undefined}>
      <Glass
        ref={setRef}
        role={role}
        className={cx('glass-ui', barClass, sysClass(g))}
        {...g}
        {...(rest as object)}
        onPointerDown={(e: PointerEvent) => {
          if (e.button !== 0) return;
          setPressed(true);
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          const k = under(e.clientX);
          if (k >= 0 && k !== i) pick(k);
        }}
        onPointerMove={(e: PointerEvent) => {
          if (!pressed) return;
          const k = under(e.clientX);
          if (k >= 0 && k !== i) pick(k);
        }}
        onPointerUp={() => setPressed(false)}
        onPointerCancel={() => setPressed(false)}
        onLostPointerCapture={() => setPressed(false)}
      >
        <span className="glass-indicator" style={ind.style} aria-hidden="true" />
        {items.map((o, k) => (
          <button key={o.value} type="button" tabIndex={k === i ? 0 : -1} onClick={() => pick(k)} onKeyDown={(e) => rovingKeys(e, items.length, i, pick)} {...itemProps?.(k)}>
            {renderItem ? renderItem(o) : o.label}
          </button>
        ))}
      </Glass>
      {p && <Glass as="span" className="glass-lens" aria-hidden="true" style={{ left: p.x, top: p.y, width: p.w, height: p.h }} {...lens} />}
    </span>
  );
});

/** A row of mutually exclusive options on one glass bar. */
export const Segmented = forwardRef<HTMLDivElement, SegmentedProps>(function Segmented({ options, value, defaultValue, onValueChange, ...rest }, ref) {
  const opts = options.map(norm);
  const [own, setOwn] = useState(defaultValue ?? opts[0]?.value);
  const v = value ?? own;
  const i = Math.max(0, opts.findIndex((o) => o.value === v));
  const pick = (k: number) => {
    setOwn(opts[k].value);
    onValueChange?.(opts[k].value);
  };
  return <LensGroup ref={ref} role="radiogroup" barClass="glass-segmented" items={opts} index={i} pick={pick} itemProps={(k) => ({ role: 'radio', 'aria-checked': k === i })} {...rest} />;
});
