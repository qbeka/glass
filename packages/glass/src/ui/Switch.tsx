import { forwardRef, type CSSProperties, useState, type ButtonHTMLAttributes } from 'react';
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
.glass-switch-thumb { position: absolute; top: 2px; left: 2px; width: 38px; height: 24px; border-radius: 12px; transition: left 240ms cubic-bezier(0.23, 1, 0.32, 1), width 180ms cubic-bezier(0.23, 1, 0.32, 1); }
.glass-switch[aria-checked=true] .glass-switch-thumb { left: 24px; }
.glass-switch[data-held] .glass-switch-thumb { width: 44px; }
.glass-switch[data-held][aria-checked=true] .glass-switch-thumb { left: 18px; }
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
      <Glass as="span" className="glass-switch-thumb glass-knob glass-sys" material="liquid" shape="pill" variant={held ? 'clear' : 'regular'} depth={held ? 9 : 3} shadow={0} rim={0.6} tone="light" />
    </button>
  );
});
