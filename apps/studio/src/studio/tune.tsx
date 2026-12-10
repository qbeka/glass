import { useEffect, useRef, useState, type ReactNode } from 'react';
import './tune.css';

/* A floating "Tune" panel: dark by default, a header with undo, redo, A·B and theme, lowercase
   section labels, rows whose whole width is the slider, and one pill action at the bottom. */

const I = {
  logo: () => (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3.2 12.6 6.9 2.9c.3-.8 1.5-.9 1.9-.1l4.4 8.4c.4.8-.2 1.7-1.1 1.6l-8-.6Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M6.2 10.4 8 5.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.55" />
    </svg>
  ),
  undo: () => (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5.5 4 2.5 7l3 3" />
      <path d="M2.5 7h7a3.5 3.5 0 0 1 0 7H8" />
    </svg>
  ),
  redo: () => (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10.5 4l3 3-3 3" />
      <path d="M13.5 7h-7a3.5 3.5 0 0 0 0 7H8" />
    </svg>
  ),
  moon: () => (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden="true">
      <path d="M13.2 9.6A5.6 5.6 0 0 1 6.4 2.8a5.6 5.6 0 1 0 6.8 6.8Z" />
    </svg>
  ),
  sun: () => (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
      <circle cx="8" cy="8" r="2.8" />
      <path d="M8 1.5v1.4M8 13.1v1.4M1.5 8h1.4M13.1 8h1.4M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" />
    </svg>
  ),
  close: () => (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  ),
};

export type TuneTheme = 'dark' | 'light';

export interface TunePanelProps {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  status?: ReactNode;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  /** Which side of the A·B compare is showing, or null before a compare starts. */
  ab: 'A' | 'B' | null;
  onAB: (clear: boolean) => void;
}

export function TunePanel({ title, children, footer, status, canUndo, canRedo, onUndo, onRedo, ab, onAB }: TunePanelProps) {
  const [theme, setTheme] = useState<TuneTheme>(() => (localStorage.getItem('glass-tune-theme') as TuneTheme) || 'dark');
  const [open, setOpen] = useState(true);
  const panel = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLButtonElement>(null);
  useEffect(() => localStorage.setItem('glass-tune-theme', theme), [theme]);
  return (
    <div className="tune" data-theme={theme}>
      <button ref={pill} className="tune-pill" data-open={open} {...({ inert: open ? "" : undefined } as object)} onClick={() => (setOpen(true), setTimeout(() => panel.current?.focus(), 0))} aria-label={`Open ${title}`}>
        <I.logo />
        <span>{title}</span>
      </button>
      <div ref={panel} className="tune-panel" data-open={open} {...({ inert: open ? undefined : "" } as object)} role="region" aria-label={title} tabIndex={-1}>
        <div className="tune-head">
          <span className="tune-title">
            <I.logo />
            {title}
          </span>
          <button className="tune-icon" disabled={!canUndo} onClick={onUndo} aria-label="Undo" title="Undo ⌘Z">
            <I.undo />
          </button>
          <button className="tune-icon" disabled={!canRedo} onClick={onRedo} aria-label="Redo" title="Redo ⇧⌘Z">
            <I.redo />
          </button>
          <button className="tune-icon tune-ab" data-live={ab ?? ''} onClick={(e) => onAB(e.altKey)} aria-label={ab ? `Compare A and B, showing ${ab}` : 'Compare A and B'} title="A·B compare, ⌥ click to clear">
            <b data-on={ab === 'A'}>A</b>
            <b data-on={ab === 'B'}>B</b>
          </button>
          <button className="tune-icon" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Light panel' : 'Dark panel'}>
            {theme === 'dark' ? <I.sun /> : <I.moon />}
          </button>
          <button className="tune-icon" onClick={() => (setOpen(false), setTimeout(() => pill.current?.focus(), 0))} aria-label="Close">
            <I.close />
          </button>
        </div>
        <div className="tune-body">{children}</div>
        {footer && (
          <div className="tune-foot">
            <span className="tune-status">{status}</span>
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function Group({ label, children, aside }: { label: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="tune-group">
      <div className="tune-group-label">
        <span>{label}</span>
        {aside}
      </div>
      {children}
    </div>
  );
}

const digitsFor = (step: number) => (step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3);

export interface BarProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  /** Double-click resets to this. */
  def?: number;
  unit?: string;
  /** Drawn left of the value, such as a curve thumbnail. */
  extra?: ReactNode;
}

/** A row that is its own slider: the fill is the value, drag anywhere on it, arrows step, double-click resets. */
export function Bar({ label, value, min, max, step, onChange, def, unit = '', extra }: BarProps) {
  const [drag, setDrag] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  const p = Math.min(1, Math.max(0, (value - min) / (max - min)));
  const snap = (v: number) => {
    const s = Math.round((Math.min(max, Math.max(min, v)) - min) / step) * step + min;
    return Number(s.toFixed(digitsFor(step)));
  };
  const at = (x: number) => {
    const r = row.current!.getBoundingClientRect();
    onChange(snap(min + ((x - r.left) / r.width) * (max - min)));
  };
  return (
    <div
      ref={row}
      className="tune-bar"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={`${value.toFixed(digitsFor(step))}${unit}`}
      data-drag={drag}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag(true);
        at(e.clientX);
      }}
      onPointerMove={(e) => drag && at(e.clientX)}
      onPointerUp={() => setDrag(false)}
      onPointerCancel={() => setDrag(false)}
      onDoubleClick={() => def !== undefined && onChange(def)}
      onKeyDown={(e) => {
        const k = e.shiftKey ? 10 : 1;
        const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
        if (d) {
          e.preventDefault();
          onChange(snap(value + d * step * k));
        } else if (e.key === 'Home') onChange(min);
        else if (e.key === 'End') onChange(max);
        else if ((e.key === 'Backspace' || e.key === 'Delete') && def !== undefined) {
          e.stopPropagation();
          onChange(def);
        }
      }}
    >
      <i className="tune-fill" style={{ width: `${p * 100}%` }} />
      <span className="tune-k">{label}</span>
      {extra}
      <span className="tune-v mono">
        {value.toFixed(digitsFor(step))}
        {unit}
      </span>
    </div>
  );
}

/** A plain row: label left, anything right. */
export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="tune-row">
      <span className="tune-k">{label}</span>
      {children}
    </div>
  );
}

/** Segmented choice inside a row. */
export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <Row label={label}>
      <span className="tune-seg" role="radiogroup" aria-label={label}>
        {options.map(([v, l]) => (
          <button key={v} role="radio" aria-checked={v === value} data-on={v === value} onClick={() => onChange(v)}>
            {l}
          </button>
        ))}
      </span>
    </Row>
  );
}

/** Hex value and a swatch that opens the colour picker. */
export function Swatch({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="tune-row tune-swatch">
      <span className="tune-k">{label}</span>
      <span className="tune-v mono">{value.toLowerCase()}</span>
      <span className="tune-chip" style={{ background: value }} />
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} />
    </label>
  );
}

/** A 28 x 14 curve thumbnail from a function on [0, 1]. */
export function Curve({ f, title }: { f: (x: number) => number; title?: string }) {
  const pts = Array.from({ length: 25 }, (_, i) => {
    const x = i / 24;
    return `${(1.5 + x * 25).toFixed(2)},${(12.5 - Math.min(1.15, Math.max(-0.1, f(x))) * 10).toFixed(2)}`;
  });
  return (
    <svg className="tune-curve" viewBox="0 0 28 14" aria-hidden="true">
      {title && <title>{title}</title>}
      <polyline points={pts.join(' ')} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A small dial for an angle in degrees. */
export function Dial({ deg }: { deg: number }) {
  const a = (deg * Math.PI) / 180;
  return (
    <svg className="tune-curve" viewBox="0 0 14 14" style={{ width: 14 }} aria-hidden="true">
      <circle cx="7" cy="7" r="5.6" fill="none" stroke="currentColor" strokeWidth="1.2" opacity="0.45" />
      <path d={`M7 7 L${(7 + Math.cos(a) * 5.6).toFixed(2)} ${(7 + Math.sin(a) * 5.6).toFixed(2)}`} stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function Pill({ children, onClick, kbd, disabled, ghost, ...rest }: { children: ReactNode; onClick?: () => void; kbd?: string; disabled?: boolean; ghost?: boolean; [k: `data-${string}`]: string }) {
  return (
    <button className="tune-btn" data-ghost={ghost || undefined} onClick={onClick} disabled={disabled} {...rest}>
      {children}
      {kbd && <kbd>{kbd}</kbd>}
    </button>
  );
}
