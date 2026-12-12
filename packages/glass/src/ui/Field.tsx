import React, { forwardRef, type CSSProperties, type InputHTMLAttributes, type SelectHTMLAttributes } from 'react';
import { Glass } from '../react/Glass';
import { css, cx, ensureUiStyles, sysClass, useGlassDefaults, type GlassUiProps } from './base';

css(`.glass-field { display: inline-flex; align-items: center; height: 44px; min-width: 0; border-radius: 22px; padding: 0 16px; gap: 8px; font-size: 17px; letter-spacing: -0.022em; box-sizing: border-box; }
.glass-field:focus-within { outline: 2px solid var(--glass-fg, #1a1a1a); outline-offset: 2px; }
.glass-field input, .glass-field select { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; padding: 0; margin: 0; background: transparent; color: inherit; font: inherit; -webkit-appearance: none; appearance: none; }
.glass-field input::placeholder { color: inherit; opacity: 0.55; }
.glass-field select { cursor: pointer; padding-right: 20px; }
.glass-field select option { color: #0b0b0b; }
.glass-field .glass-chevron { position: absolute; right: 16px; top: 50%; width: 12px; height: 12px; margin-top: -6px; pointer-events: none; opacity: 0.7; }`);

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
    <Glass as="label" className={cx('glass-ui', 'glass-field', sysClass(opts), className)} style={style} {...opts}>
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
    <Glass as="label" className={cx('glass-ui', 'glass-field', sysClass(opts), className)} style={style} {...opts}>
      <select ref={ref} {...rest}>
        {children}
      </select>
      <svg className="glass-chevron" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 4.5 6 7.5 9 4.5" />
      </svg>
    </Glass>
  );
});

css(`.glass-search { padding-left: 13px; gap: 6px; }
.glass-search > svg { width: 19px; height: 19px; flex: none; opacity: 0.6; }
.glass-search input::-webkit-search-cancel-button { -webkit-appearance: none; }`);

export interface SearchFieldProps extends InputProps {
  /** Something at the end of the field, such as a microphone button */
  trailing?: React.ReactNode;
}

/** A capsule search field with a magnifier, on glass. */
export const SearchField = forwardRef<HTMLInputElement, SearchFieldProps>(function SearchField({ material, glass, className, style, trailing, ...rest }, ref) {
  ensureUiStyles();
  const opts = useGlassDefaults({ shape: 'pill', shadow: 0.15 }, { material, glass });
  return (
    <Glass as="label" className={cx('glass-ui', 'glass-field', 'glass-search', sysClass(opts), className)} style={style} {...opts}>
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
        <circle cx="7" cy="7" r="4.6" />
        <path d="m10.5 10.5 3.2 3.2" />
      </svg>
      <input ref={ref} type="search" {...rest} />
      {trailing}
    </Glass>
  );
});
