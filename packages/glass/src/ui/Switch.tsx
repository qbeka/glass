import { forwardRef, type CSSProperties, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes } from 'react';
import { useSpring } from './spring';
import { Glass } from '../react/Glass';
import { css, cx, ensureUiStyles, sysClass, useGlassDefaults, type GlassUiProps } from './base';

export interface SwitchProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange' | 'defaultChecked'>, GlassUiProps {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  /** Track colour when on. */
  accent?: string;
}

css(`.glass-switch { position: relative; display: inline-block; width: 64px; height: 28px; padding: 0; margin: 0; border: 0; background: transparent; cursor: pointer; -webkit-tap-highlight-color: transparent; vertical-align: middle; }
.glass-switch:focus-visible { outline: 2px solid var(--glass-fg, #1a1a1a); outline-offset: 3px; border-radius: 14px; }
.glass-switch-track { position: absolute; inset: 0; border-radius: 14px; }
.glass-switch-thumb { position: absolute; top: 2px; left: 0; width: 38px; height: 24px; border-radius: 12px; transform: translateX(2px); will-change: transform; }
.glass-switch[aria-checked=true] .glass-switch-thumb { transform: translateX(24px); }
.glass-switch-track.glass-sys { --glass-veil: rgba(120, 120, 128, 0.16); }
.glass-switch-track.glass-sys[data-glass-tone=dark] { --glass-veil: rgba(120, 120, 128, 0.36); }
.glass-switch:disabled { cursor: not-allowed; }
.glass-switch:disabled::after { content: ''; position: absolute; inset: -2px; border-radius: 16px; background: rgba(255, 255, 255, 0.5); }`);

/** An on and off switch: a glass track with a liquid thumb that turns clear while held. */
export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(function Switch({ checked, defaultChecked = false, onCheckedChange, accent = '#34c759', material, glass, className, onClick, ...rest }, ref) {
  ensureUiStyles();
  const [own, setOwn] = useState(defaultChecked);
  const [held, setHeld] = useState(false);
  const on = checked ?? own;
  const base = useGlassDefaults({ shape: 'pill', depth: 8, shadow: 0 }, { material, glass });
  const sys = sysClass(base);
  // The system glass shows the track colour as its veil; other materials take it as a tint
  const track = sys ? base : { ...base, tint: on ? accent : '#78788c', tintAmount: on ? 0.9 : 0.16 };
  // The knob slides and stretches on springs, so a quick double tap reverses mid-slide smoothly
  const knob = useRef<HTMLElement | null>(null);
  const paint = () => {
    const k = knob.current;
    if (!k) return;
    k.style.transform = `translateX(${x.value.toFixed(2)}px)`;
    k.style.width = `${w.value.toFixed(2)}px`;
  };
  const W = 64;
  const kw = held ? 44 : 38;
  const kx = on ? W - 2 - kw : 2;
  const x = useSpring(kx, 0.35, 0.8, paint);
  const w = useSpring(kw, 0.3, 0.8, paint);
  useLayoutEffect(() => {
    x.to(kx);
    w.to(kw);
  }, [kx, kw, x, w]);
  return (
    <button
      ref={ref}
      type="button"
      role="switch"
      aria-checked={on}
      className={cx('glass-ui', 'glass-switch', className)}
      data-held={held || undefined}
      onPointerDown={() => setHeld(true)}
      onPointerUp={() => setHeld(false)}
      onPointerLeave={() => setHeld(false)}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented) return;
        setOwn(!on);
        onCheckedChange?.(!on);
      }}
      {...rest}
    >
      <Glass as="span" className={cx('glass-switch-track', sys)} style={on && sys ? ({ '--glass-veil': accent } as CSSProperties) : undefined} {...track} />
      <Glass as="span" ref={knob} className="glass-switch-thumb glass-knob glass-sys" material="liquid" shape="pill" variant={held ? 'clear' : 'regular'} depth={held ? 9 : 3} shadow={0} rim={0.6} tone="light" />
    </button>
  );
});
