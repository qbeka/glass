import { forwardRef, type CSSProperties, type InputHTMLAttributes, type SelectHTMLAttributes } from 'react';
import { Glass } from '../react/Glass';
import { css, cx, ensureUiStyles, useGlassDefaults, type GlassUiProps } from './base';

css(`.glass-field { display: inline-flex; align-items: center; height: 40px; min-width: 0; border-radius: 10px; padding: 0 12px; gap: 8px; font-size: 14px; }
.glass-field:focus-within { outline: 2px solid var(--glass-fg, #1a1a1a); outline-offset: 2px; }
.glass-field input, .glass-field select { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; padding: 0; margin: 0; background: transparent; color: inherit; font: inherit; -webkit-appearance: none; appearance: none; }
.glass-field input::placeholder { color: inherit; opacity: 0.55; }
.glass-field select { cursor: pointer; padding-right: 20px; }
.glass-field select option { color: #0b0b0b; }
.glass-field .glass-chevron { position: absolute; right: 12px; top: 50%; width: 12px; height: 12px; margin-top: -6px; pointer-events: none; opacity: 0.7; }`);

interface Shell extends GlassUiProps {
  /** Goes to the glass wrapper, not the input. */
  className?: string;
  /** Goes to the glass wrapper, not the input. */
  style?: CSSProperties;
}

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'style'>, Shell {}

/** A text input on glass. The ref is the input; className and style size the glass around it. */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ material, glass, className, style, ...rest }, ref) {
  ensureUiStyles();
  const opts = useGlassDefaults({ shadow: 0.15 }, { material, glass });
  return (
    <Glass as="label" className={cx('glass-ui', 'glass-field', className)} style={style} {...opts}>
      <input ref={ref} {...rest} />
    </Glass>
  );
});

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'className' | 'style'>, Shell {}

/** A native select on glass, so keyboard, mobile pickers and forms work as usual. */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ material, glass, className, style, children, ...rest }, ref) {
  ensureUiStyles();
  const opts = useGlassDefaults({ shadow: 0.15 }, { material, glass });
  return (
    <Glass as="label" className={cx('glass-ui', 'glass-field', className)} style={style} {...opts}>
      <select ref={ref} {...rest}>
        {children}
      </select>
      <svg className="glass-chevron" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 4.5 6 7.5 9 4.5" />
      </svg>
    </Glass>
  );
});
