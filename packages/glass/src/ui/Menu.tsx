import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Glass } from '../react/Glass';
import { css, ensureUiStyles, overlaySurface, useGlassDefaults, type GlassUiProps } from './base';
import { springEasing } from '../dom/motion';
// Real spring curves, sampled into CSS so they run on the compositor
const grow = springEasing(0.38, 0.78);

import { Button, type ButtonKind, type ButtonSize } from './Button';

export interface MenuItem {
  label: ReactNode;
  onSelect?: () => void;
  disabled?: boolean;
  /** Draws it red. */
  danger?: boolean;
}

export interface MenuProps extends GlassUiProps {
  /** The trigger's content. */
  label: ReactNode;
  items: MenuItem[];
  kind?: ButtonKind;
  size?: ButtonSize;
  align?: 'start' | 'end';
}

css(`.glass-menu-anchor { position: relative; display: inline-flex; }
.glass-menu { position: absolute; top: calc(100% + 6px); left: 0; z-index: 50; min-width: 200px; padding: 6px; border-radius: 22px; display: flex; flex-direction: column; transform-origin: 20px -20px; animation: glass-grow ${grow.duration}ms ${grow.easing} both; }
@keyframes glass-grow { from { scale: 0.2 0.12; translate: 0 -14px; border-radius: 20px; } }
@media (prefers-reduced-motion: reduce) { .glass-menu { animation: none; } }
.glass-menu[data-align=end] { left: auto; right: 0; transform-origin: calc(100% - 20px) -20px; }
.glass-menu button { height: 36px; padding: 0 14px; border: 0; margin: 0; border-radius: 14px; background: transparent; color: inherit; font: inherit; font-size: 15px; text-align: left; cursor: pointer; outline: none; }
.glass-menu button:hover, .glass-menu button:focus-visible { background: color-mix(in srgb, currentColor 10%, transparent); }
.glass-menu button:disabled { opacity: 0.4; cursor: default; background: transparent; }
.glass-menu button[data-danger] { color: #ff3b30; }
[data-glass-tone=dark].glass-menu button[data-danger] { color: #ff453a; }`);

/** A button that opens a glass list of actions. Arrow keys move, Enter picks, Escape closes. */
export function Menu({ label, items, kind = 'secondary', size = 'md', align = 'start', material, glass }: MenuProps) {
  ensureUiStyles();
  const id = useId();
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLElement>(null);
  const g = overlaySurface(useGlassDefaults({ shadow: 0.18, depth: 4, refraction: 0.6 }, { material, glass }), 0.82);
  const enabled = () => Array.from(list.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);

  useEffect(() => {
    if (!open) return;
    enabled()[0]?.focus();
    const away = (e: PointerEvent) => !anchor.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  };
  return (
    <span ref={anchor} className="glass-ui glass-menu-anchor">
      <Button ref={trigger} kind={kind} size={size} material={material} glass={glass} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)} onKeyDown={(e) => e.key === 'ArrowDown' && (e.preventDefault(), setOpen(true))}>
        {label}
      </Button>
      {open && (
        <Glass
          ref={list}
          role="menu"
          id={id}
          className="glass-menu"
          data-align={align}
          {...g}
          onKeyDown={(e) => {
            const all = enabled();
            const i = all.indexOf(document.activeElement as HTMLButtonElement);
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus();
            } else if (e.key === 'Home' || e.key === 'End') {
              e.preventDefault();
              all[e.key === 'Home' ? 0 : all.length - 1]?.focus();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              close(true);
            } else if (e.key === 'Tab') close(false);
          }}
        >
          {items.map((it, k) => (
            <button
              key={k}
              type="button"
              role="menuitem"
              tabIndex={-1}
              disabled={it.disabled}
              data-danger={it.danger || undefined}
              onClick={() => {
                close(true);
                it.onSelect?.();
              }}
            >
              {it.label}
            </button>
          ))}
        </Glass>
      )}
    </span>
  );
}
