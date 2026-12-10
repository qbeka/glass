import { forwardRef, useState, type ButtonHTMLAttributes } from 'react';
import { Glass } from '../react/Glass';
import { css, cx, ensureUiStyles, useGlassDefaults, type GlassUiProps } from './base';

export interface SwitchProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange' | 'defaultChecked'>, GlassUiProps {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  /** Track colour when on. */
  accent?: string;
}

css(`.glass-switch { position: relative; display: inline-block; width: 52px; height: 32px; padding: 0; margin: 0; border: 0; background: transparent; cursor: pointer; -webkit-tap-highlight-color: transparent; vertical-align: middle; }
.glass-switch:focus-visible { outline: 2px solid var(--glass-fg, #1a1a1a); outline-offset: 3px; border-radius: 16px; }
.glass-switch-track { position: absolute; inset: 0; border-radius: 16px; }
.glass-switch-thumb { position: absolute; top: 2px; left: 2px; width: 28px; height: 28px; border-radius: 14px; transition: left 240ms cubic-bezier(0.23, 1, 0.32, 1), width 180ms cubic-bezier(0.23, 1, 0.32, 1); }
.glass-switch[aria-checked=true] .glass-switch-thumb { left: 22px; }
.glass-switch[data-held] .glass-switch-thumb { width: 34px; }
.glass-switch[data-held][aria-checked=true] .glass-switch-thumb { left: 16px; }
.glass-switch:disabled { cursor: not-allowed; }
.glass-switch:disabled::after { content: ''; position: absolute; inset: -2px; border-radius: 18px; background: rgba(255, 255, 255, 0.5); }`);

/** An on and off switch: a glass track with a liquid thumb that turns clear while held. */
export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(function Switch({ checked, defaultChecked = false, onCheckedChange, accent = '#34c759', material, glass, className, onClick, ...rest }, ref) {
  ensureUiStyles();
  const [own, setOwn] = useState(defaultChecked);
  const [held, setHeld] = useState(false);
  const on = checked ?? own;
  const track = useGlassDefaults({ shape: 'pill', depth: 8, shadow: 0, tint: on ? accent : '#78788c', tintAmount: on ? 0.9 : 0.16 }, { material, glass });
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
      <Glass as="span" className="glass-switch-track" {...track} />
      <Glass as="span" className="glass-switch-thumb" material="liquid" shape="pill" variant={held ? 'clear' : 'regular'} tint="#ffffff" tintAmount={held ? 0 : 1} depth={held ? 9 : 3} shadow={0.25} rim={0.6} tone="light" />
    </button>
  );
});
