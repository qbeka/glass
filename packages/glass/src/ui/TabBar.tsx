import { forwardRef, useState, type HTMLAttributes, type ReactNode } from 'react';
import { css } from './base';
import { LensGroup } from './Segmented';
import type { GlassUiProps } from './base';

export interface TabBarItem {
  value: string;
  label: ReactNode;
  icon?: ReactNode;
}

export interface TabBarProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue' | 'role'>, GlassUiProps {
  items: TabBarItem[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
}

css(`.glass-tabbar { position: relative; display: inline-flex; padding: 4px; border-radius: 32px; height: 64px; box-sizing: border-box; touch-action: none; }
.glass-tabbar button { position: relative; z-index: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; min-width: 76px; height: 56px; padding: 0 12px; border: 0; margin: 0; border-radius: 28px; background: transparent; color: inherit; font: inherit; font-size: 10.5px; font-weight: 600; letter-spacing: 0.01em; cursor: pointer; -webkit-tap-highlight-color: transparent; transition: color 160ms; }
.glass-tabbar button svg { width: 24px; height: 24px; }
.glass-tabbar button[aria-selected=true] { color: var(--glass-accent, #0a84ff); }
.glass-tabbar button:focus-visible { outline: 2px solid var(--glass-fg, #1a1a1a); outline-offset: -2px; }
.glass-tabbar > .glass-indicator { top: 4px; height: 56px; border-radius: 28px; }
/* The selected tab sits in a faint grey capsule rather than a raised white one */
.glass-tabbar.glass-sys > .glass-indicator { background: rgba(0, 0, 0, 0.06); box-shadow: none; }
.glass-tabbar.glass-sys[data-glass-tone=dark] > .glass-indicator { background: rgba(255, 255, 255, 0.14); }
.glass-tabbar.glass-sys[data-glass-tone] { --glass-veil: rgba(255, 255, 255, 0.55); }
.glass-tabbar.glass-sys[data-glass-tone=dark] { --glass-veil: rgba(255, 255, 255, 0.06); }`);

/** A floating capsule tab bar whose selection lifts into a lens while pressed or dragged. */
export const TabBar = forwardRef<HTMLDivElement, TabBarProps>(function TabBar({ items, value, defaultValue, onValueChange, ...rest }, ref) {
  const [own, setOwn] = useState(defaultValue ?? items[0]?.value);
  const v = value ?? own;
  const i = Math.max(0, items.findIndex((o) => o.value === v));
  const pick = (k: number) => {
    setOwn(items[k].value);
    onValueChange?.(items[k].value);
  };
  return (
    <LensGroup
      ref={ref}
      role="tablist"
      barClass="glass-tabbar"
      barDefaults={{ shadow: 0.18, depth: 26 }}
      items={items}
      index={i}
      pick={pick}
      renderItem={(o) => (
        <>
          {(o as TabBarItem).icon}
          <span>{o.label}</span>
        </>
      )}
      itemProps={(k) => ({ role: 'tab', 'aria-selected': k === i })}
      {...rest}
    />
  );
});
