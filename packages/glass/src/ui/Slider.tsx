import { forwardRef, useLayoutEffect, useRef, useState, type CSSProperties, type InputHTMLAttributes } from 'react';
import { useSpring } from './spring';
import { Glass } from '../react/Glass';
import { css, cx, ensureUiStyles, sysClass, useGlassDefaults, type GlassUiProps } from './base';

export interface SliderProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange' | 'type' | 'className' | 'style'>, GlassUiProps {
  value?: number;
  defaultValue?: number;
  min?: number;
  max?: number;
  step?: number;
  onValueChange?: (value: number) => void;
  /** Fill colour. */
  accent?: string;
  className?: string;
  style?: CSSProperties;
}

css(`.glass-slider { position: relative; display: inline-block; width: 240px; height: 28px; vertical-align: middle; touch-action: none; }
.glass-slider-track { position: absolute; left: 0; right: 0; top: 50%; height: 6px; margin-top: -3px; border-radius: 3px; background: rgba(120, 120, 128, 0.28); overflow: hidden; }
.glass-slider-fill { position: absolute; left: 0; top: 0; bottom: 0; width: 100%; border-radius: 3px; transform-origin: 0 50%; will-change: transform; }
.glass-slider-thumb { position: absolute; top: 2px; left: 0; width: 38px; height: 24px; border-radius: 12px; pointer-events: none; will-change: transform; }
.glass-slider input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.glass-slider:has(input:focus-visible) .glass-slider-thumb { outline: 2px solid var(--glass-fg, #1a1a1a); outline-offset: 3px; }
.glass-slider:has(input:disabled)::after { content: ''; position: absolute; inset: 0; border-radius: 14px; background: rgba(255, 255, 255, 0.5); pointer-events: none; }`);

/** A range slider: a native input for keyboard and screen readers under a glass thumb that turns clear while held. */
export const Slider = forwardRef<HTMLInputElement, SliderProps>(function Slider({ value, defaultValue, min = 0, max = 100, step = 1, onValueChange, accent = '#0a84ff', material, glass, className, style, ...rest }, ref) {
  ensureUiStyles();
  const [held, setHeld] = useState(false);
  const thumb = useGlassDefaults({ shape: 'pill', variant: held ? 'clear' : 'regular', zoom: held ? 0.25 : 0, depth: held ? 9 : 3, shadow: 0, tone: 'light' }, { material: 'liquid', glass: { ...glass, ...(material ? { material } : {}) } });
  // Dragging never re-renders: the input holds the value, and springs move the thumb and fill
  const root = useRef<HTMLSpanElement | null>(null);
  const knob = useRef<HTMLElement | null>(null);
  const fill = useRef<HTMLSpanElement | null>(null);
  const input = useRef<HTMLInputElement | null>(null);
  const width = useRef(0);
  const paint = () => {
    const k = knob.current;
    if (k) k.style.transform = `translateX(${x.value.toFixed(2)}px) scale(${s.value.toFixed(4)})`;
    // The fill is a full-width bar scaled from the left, so it moves on the compositor too
    const f = fill.current;
    if (f && width.current) f.style.transform = `scaleX(${Math.min(1, (x.value + 19) / width.current).toFixed(5)})`;
  };
  const x = useSpring(0, 0.35, 0.85, paint);
  const s = useSpring(1, 0.3, 0.7, paint);
  const place = (immediate = false) => {
    const el = input.current;
    if (!el || !width.current) return;
    const n = Number(el.value);
    const p = max > min ? (n - min) / (max - min) : 0;
    const to = p * (width.current - 38);
    if (immediate) x.jump(to);
    else x.to(to);
  };
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const first = !width.current;
      width.current = el.offsetWidth;
      place(first);
    });
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // A controlled value set from outside springs the thumb to it
  useLayoutEffect(() => {
    if (value === undefined || !input.current) return;
    input.current.value = String(value);
    place();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, min, max]);
  useLayoutEffect(() => {
    // Held, the thumb tracks the finger closely; let go, it glides
    x.configure(held ? 0.16 : 0.35, held ? 0.95 : 0.85);
    s.to(held ? 1.45 : 1);
  }, [held, x, s]);
  const setInput = (n: HTMLInputElement | null) => {
    input.current = n;
    if (typeof ref === 'function') ref(n);
    else if (ref) ref.current = n;
  };
  return (
    <span ref={root} className={cx('glass-ui', 'glass-slider', className)} style={style} data-held={held || undefined}>
      <span className="glass-slider-track">
        <span ref={fill} className="glass-slider-fill" style={{ background: accent, transform: 'scaleX(0)' }} />
      </span>
      <Glass as="span" ref={knob} className={cx('glass-slider-thumb', 'glass-knob', sysClass(thumb))} {...thumb} />
      <input
        ref={setInput}
        type="range"
        min={min}
        max={max}
        step={step}
        defaultValue={value ?? defaultValue ?? (min + max) / 2}
        onInput={(e) => {
          place();
          onValueChange?.(Number((e.target as HTMLInputElement).value));
        }}
        onPointerDown={() => setHeld(true)}
        onPointerUp={() => setHeld(false)}
        onPointerCancel={() => setHeld(false)}
        onBlur={() => setHeld(false)}
        {...rest}
      />
    </span>
  );
});
