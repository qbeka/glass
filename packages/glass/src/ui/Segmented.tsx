import { forwardRef, useCallback, useLayoutEffect, useRef, useState, type HTMLAttributes, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { useSpring } from './spring';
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
.glass-lens { position: absolute; left: 0; pointer-events: none; visibility: hidden; transform-origin: 50% 50%; will-change: transform; }
.glass-segmented button { position: relative; z-index: 1; flex: 1 0 auto; height: 30px; padding: 0 16px; border: 0; margin: 0; border-radius: 15px; background: transparent; color: inherit; font: inherit; font-size: 14px; font-weight: 500; letter-spacing: -0.01em; cursor: pointer; transition: font-weight 120ms; -webkit-tap-highlight-color: transparent; }
.glass-segmented button[aria-checked=true], .glass-segmented button[aria-selected=true] { font-weight: 600; }
.glass-segmented button:focus-visible { outline: 2px solid var(--glass-fg, #1a1a1a); outline-offset: -2px; }
.glass-indicator { position: absolute; top: 3px; left: 0; height: 30px; border-radius: 15px; background: #fff; box-shadow: 0 2px 6px rgba(0, 0, 0, 0.1), 0 0 0 0.5px rgba(0, 0, 0, 0.04); will-change: transform; }
[data-glass-tone=dark] > .glass-indicator { background: rgba(255, 255, 255, 0.2); box-shadow: none; }
.glass-segmented[data-glass-tone=light] button[aria-checked=true], .glass-segmented[data-glass-tone=light] button[aria-selected=true] { color: #0b0b0b; }`);

type Rect = { x: number; y: number; w: number; h: number };

/**
 * Slides an indicator under the chosen button on springs, so a new choice mid-slide carries on
 * from where it is instead of restarting. Attach `box` to the row and `el` to the indicator.
 */
export function useIndicator(index: number) {
  const box = useRef<HTMLElement | null>(null);
  const el = useRef<HTMLSpanElement | null>(null);
  const items = useRef<Rect[]>([]);
  const [pos, setPos] = useState<Rect | null>(null);
  const paint = () => {
    const e = el.current;
    if (!e) return;
    e.style.transform = `translateX(${x.value.toFixed(2)}px)`;
    e.style.width = `${w.value.toFixed(2)}px`;
  };
  const x = useSpring(0, 0.38, 0.82, paint);
  const w = useSpring(0, 0.38, 0.82, paint);
  const placed = useRef(false);
  useLayoutEffect(() => {
    const root = box.current;
    if (!root) return;
    const measure = () => {
      items.current = Array.from(root.querySelectorAll<HTMLElement>(':scope > button')).map((b) => ({ x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight }));
      const r = items.current[index];
      if (!r) return;
      setPos((p) => (p && p.x === r.x && p.y === r.y && p.w === r.w && p.h === r.h ? p : r));
      if (!placed.current) {
        placed.current = true;
        x.jump(r.x);
        w.jump(r.w);
        if (el.current) el.current.style.opacity = '';
      } else {
        x.to(r.x);
        w.to(r.w);
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);
  return { box, el, pos, items, x, w, style: placed.current ? undefined : { opacity: 0 } };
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
  const g = useGlassDefaults({ shadow: 0.12, ...barDefaults }, { material, glass });
  const lens = useGlassDefaults({ shape: 'pill', variant: 'clear', zoom: 0.22, depth: 6, rim: 0.9, shadow: 0.25, tone: 'light' }, { material: 'liquid', glass: { ...glass, ...(material ? { material } : {}) } });
  const box = ind.box;
  const wrap = useRef<HTMLSpanElement | null>(null);
  const lensEl = useRef<HTMLElement | null>(null);
  const held = useRef<{ dx: number; w: number } | null>(null);
  const setRef = useCallback(
    (n: HTMLElement | null) => {
      box.current = n;
      if (typeof ref === 'function') ref(n as HTMLDivElement);
      else if (ref) ref.current = n as HTMLDivElement;
    },
    [ref, box],
  );
  // The lens rides on springs: it lifts with a little bounce, tracks the finger, and on release
  // glides onto the choice with the finger's velocity, then sinks back into the indicator
  const paintLens = () => {
    const e = lensEl.current;
    if (e) e.style.transform = `translateX(${lx.value.toFixed(2)}px) scale(${ls.value.toFixed(4)})`;
  };
  const lx = useSpring(0, 0.3, 0.84, paintLens);
  const ls = useSpring(0.85, 0.32, 0.72, paintLens, (v) => {
    // Settled back at rest size after a release: hand over to the flat indicator
    if (held.current || v > 1.001) return;
    if (lensEl.current) lensEl.current.style.visibility = 'hidden';
    if (ind.el.current) ind.el.current.style.opacity = '';
    wrap.current?.removeAttribute('data-pressed');
  });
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
  const follow = (clientX: number) => {
    const root = box.current;
    const h = held.current;
    if (!root || !h) return;
    const r = root.getBoundingClientRect();
    const all = ind.items.current;
    const min = all[0]?.x ?? 0;
    const max = (all.at(-1)?.x ?? 0) + (all.at(-1)?.w ?? 0) - h.w;
    lx.to(Math.max(min, Math.min(max, clientX - r.left - h.dx)));
  };
  const release = () => {
    if (!held.current) return;
    held.current = null;
    const target = ind.items.current[i];
    if (target) {
      lx.to(target.x);
      ind.x.jump(target.x);
      ind.w.jump(target.w);
    }
    ls.to(1);
  };
  const p = ind.pos;
  return (
    <span ref={wrap} className={cx('glass-lens-wrap', className)} style={style}>
      <Glass
        ref={setRef}
        role={role}
        className={cx('glass-ui', barClass, sysClass(g))}
        {...g}
        {...(rest as object)}
        onPointerDown={(e: PointerEvent) => {
          if (e.button !== 0) return;
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          const k = under(e.clientX);
          const from = ind.items.current[k >= 0 ? k : i];
          if (from && box.current) {
            // Lift the lens off the item under the finger, in this same frame
            const r = box.current.getBoundingClientRect();
            held.current = { dx: e.clientX - r.left - from.x, w: from.w };
            const le = lensEl.current;
            if (le) {
              le.style.width = `${from.w}px`;
              le.style.visibility = 'visible';
            }
            if (ind.el.current) ind.el.current.style.opacity = '0';
            wrap.current?.setAttribute('data-pressed', '');
            if (!(ls.value > 1.001)) lx.jump(from.x);
            ls.to(1.3);
          }
          if (k >= 0 && k !== i) pick(k);
        }}
        onPointerMove={(e: PointerEvent) => {
          if (!held.current) return;
          follow(e.clientX);
          const k = under(e.clientX);
          if (k >= 0 && k !== i) pick(k);
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
      >
        <span ref={ind.el} className="glass-indicator" style={ind.style} aria-hidden="true" />
        {items.map((o, k) => (
          <button key={o.value} type="button" tabIndex={k === i ? 0 : -1} onClick={() => pick(k)} onKeyDown={(e) => rovingKeys(e, items.length, i, pick)} {...itemProps?.(k)}>
            {renderItem ? renderItem(o) : o.label}
          </button>
        ))}
      </Glass>
      {p && <Glass as="span" ref={lensEl} className="glass-lens" aria-hidden="true" style={{ top: p.y, height: p.h }} {...lens} />}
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
