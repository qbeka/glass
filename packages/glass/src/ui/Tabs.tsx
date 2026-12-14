import { forwardRef, useId, useState, type HTMLAttributes, type ReactNode } from 'react';
import { Glass } from '../react/Glass';
import { css, cx, ensureUiStyles, useGlassDefaults, type GlassUiProps } from './base';
import { rovingKeys, useIndicator } from './Segmented';

export interface TabItem {
  value: string;
  label: ReactNode;
  content?: ReactNode;
}

export interface TabsProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue'>, GlassUiProps {
  items: TabItem[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
}

css(`.glass-tabs { display: flex; flex-direction: column; gap: 12px; }
.glass-tabs > .glass-segmented { align-self: flex-start; border-radius: 19px; }
.glass-tabs > .glass-segmented button, .glass-tabs > .glass-segmented > .glass-indicator { border-radius: 16px; }`);

/** Tabs: a glass tab list with the active panel under it. */
export const Tabs = forwardRef<HTMLDivElement, TabsProps>(function Tabs({ items, value, defaultValue, onValueChange, material, glass, className, ...rest }, ref) {
  ensureUiStyles();
  const id = useId();
  const [own, setOwn] = useState(defaultValue ?? items[0]?.value);
  const v = value ?? own;
  const i = Math.max(0, items.findIndex((t) => t.value === v));
  const ind = useIndicator(i);
  const g = useGlassDefaults({ shape: 'pill', shadow: 0.12 }, { material, glass });
  const pick = (k: number) => {
    setOwn(items[k].value);
    onValueChange?.(items[k].value);
  };
  return (
    <div ref={ref} className={cx('glass-ui', 'glass-tabs', className)} {...rest}>
      <Glass ref={ind.box} role="tablist" className="glass-segmented" {...g}>
        <span ref={ind.el} className="glass-indicator" style={ind.style} aria-hidden="true" />
        {items.map((t, k) => (
          <button key={t.value} type="button" role="tab" id={`${id}-t${k}`} aria-controls={`${id}-p${k}`} aria-selected={k === i} tabIndex={k === i ? 0 : -1} onClick={() => pick(k)} onKeyDown={(e) => rovingKeys(e, items.length, i, pick)}>
            {t.label}
          </button>
        ))}
      </Glass>
      {items.map((t, k) => (
        <div key={t.value} role="tabpanel" id={`${id}-p${k}`} aria-labelledby={`${id}-t${k}`} hidden={k !== i}>
          {t.content}
        </div>
      ))}
    </div>
  );
});
