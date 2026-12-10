import { forwardRef, useState, type CSSProperties, type InputHTMLAttributes } from 'react';
import { Glass } from '../react/Glass';
import { css, cx, ensureUiStyles, useGlassDefaults, type GlassUiProps } from './base';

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
.glass-slider-fill { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 3px; }
.glass-slider-thumb { position: absolute; top: 2px; width: 38px; height: 24px; border-radius: 12px; pointer-events: none; transition: transform 240ms cubic-bezier(0.23, 1, 0.32, 1); }
.glass-slider[data-held] .glass-slider-thumb { transform: scale(1.45); transition-timing-function: cubic-bezier(0.34, 1.56, 0.64, 1); }
.glass-slider input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.glass-slider:has(input:focus-visible) .glass-slider-thumb { outline: 2px solid var(--glass-fg, #1a1a1a); outline-offset: 3px; }
.glass-slider:has(input:disabled)::after { content: ''; position: absolute; inset: 0; border-radius: 14px; background: rgba(255, 255, 255, 0.5); pointer-events: none; }`);

/** A range slider: a native input for keyboard and screen readers under a glass thumb that turns clear while held. */
export const Slider = forwardRef<HTMLInputElement, SliderProps>(function Slider({ value, defaultValue, min = 0, max = 100, step = 1, onValueChange, accent = '#0a84ff', material, glass, className, style, ...rest }, ref) {
  ensureUiStyles();
  const [own, setOwn] = useState(defaultValue ?? (min + max) / 2);
  const [held, setHeld] = useState(false);
  const v = value ?? own;
  const p = max > min ? (v - min) / (max - min) : 0;
  const thumb = useGlassDefaults({ shape: 'pill', variant: held ? 'clear' : 'regular', tint: '#ffffff', tintAmount: held ? 0 : 0.92, zoom: held ? 0.25 : 0, depth: held ? 9 : 3, shadow: 0.22, tone: 'light' }, { material: 'liquid', glass: { ...glass, ...(material ? { material } : {}) } });
  return (
    <span className={cx('glass-ui', 'glass-slider', className)} style={style} data-held={held || undefined}>
      <span className="glass-slider-track">
        <span className="glass-slider-fill" style={{ width: `calc(19px + ${p} * (100% - 38px))`, background: accent }} />
      </span>
      <Glass as="span" className="glass-slider-thumb" style={{ left: `calc(${p} * (100% - 38px))` }} {...thumb} />
      <input
        ref={ref}
        type="range"
        min={min}
        max={max}
        step={step}
        value={v}
        onChange={(e) => {
          const n = Number(e.target.value);
          setOwn(n);
          onValueChange?.(n);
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
