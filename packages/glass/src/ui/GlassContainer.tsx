import { forwardRef, useLayoutEffect, useRef, useState, type HTMLAttributes } from 'react';
import type { GlassPiece } from '../dom/glass-element';
import { Glass } from '../react/Glass';
import { mergeRefs } from '../react/useGlass';
import { css, cx, ensureUiStyles, InContainer, useGlassDefaults, type GlassUiProps } from './base';
import { springEasing } from '../dom/motion';
const swell = springEasing(0.32, 0.7);
const slide = springEasing(0.42, 0.78);


css(`.glass-container { position: relative; display: inline-flex; align-items: center; gap: 8px; }
.glass-container [data-glass-item] { transition: scale ${swell.duration}ms ${swell.easing}, translate ${slide.duration}ms ${slide.easing}; }
.glass-container [data-glass-item]:active { scale: 1.12; }
@media (prefers-reduced-motion: reduce) { .glass-container [data-glass-item] { transition: none; } }`);

export interface GlassContainerProps extends HTMLAttributes<HTMLDivElement>, GlassUiProps {
  /** Pieces closer than this many px melt into each other. Default 28. */
  spacing?: number;
}

const same = (a: GlassPiece[], b: GlassPiece[]) => a.length === b.length && a.every((p, i) => Math.abs(p.x - b[i].x) < 0.25 && Math.abs(p.y - b[i].y) < 0.25 && Math.abs(p.width - b[i].width) < 0.25 && Math.abs(p.height - b[i].height) < 0.25 && p.shape === b[i].shape);

/**
 * Draws one glass for every kit piece inside it, so neighbours that come close melt together and
 * pull apart like liquid as they move, press or resize. Buttons inside draw no glass of their own.
 */
export const GlassContainer = forwardRef<HTMLDivElement, GlassContainerProps>(function GlassContainer({ spacing = 28, material, glass, className, children, ...rest }, ref) {
  ensureUiStyles();
  const box = useRef<HTMLDivElement | null>(null);
  const [pieces, setPieces] = useState<GlassPiece[]>([]);
  const g = useGlassDefaults({ shadow: 0.14 }, { material, glass });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    let raf = 0;
    let until = 0;
    const items = () => Array.from(el.querySelectorAll<HTMLElement>('[data-glass-item]'));
    const measure = () => {
      const r = el.getBoundingClientRect();
      const next = items().map((n): GlassPiece => {
        const b = n.getBoundingClientRect();
        const rad = parseFloat(getComputedStyle(n).borderTopLeftRadius) || 0;
        const round = rad >= Math.min(n.offsetWidth, n.offsetHeight) / 2 - 0.5;
        // Pieces scale about their centre, so their corners scale with them
        const k = b.width / Math.max(1, n.offsetWidth);
        return { x: b.left - r.left, y: b.top - r.top, width: b.width, height: b.height, shape: round ? (Math.abs(b.width - b.height) < 1 ? 'circle' : 'pill') : 'rect', radius: rad * k };
      });
      setPieces((prev) => (same(prev, next) ? prev : next));
    };
    const loop = () => {
      measure();
      raf = performance.now() < until ? requestAnimationFrame(loop) : 0;
    };
    // Follow every frame while something moves, then rest
    const kick = (ms = 700) => {
      until = Math.max(until, performance.now() + ms);
      if (!raf) raf = requestAnimationFrame(loop);
    };
    measure();
    const ro = new ResizeObserver(() => kick(60));
    const watch = () => items().forEach((n) => ro.observe(n));
    ro.observe(el);
    watch();
    const mo = new MutationObserver((list) => {
      if (list.every((m) => m.target === el)) return; // the glass writing its own tone
      watch();
      kick();
    });
    mo.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'class', 'data-state', 'hidden'] });
    const on = () => kick();
    const evs = ['transitionrun', 'animationstart', 'pointerdown', 'pointerup', 'pointercancel'] as const;
    evs.forEach((e) => el.addEventListener(e, on));
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      evs.forEach((e) => el.removeEventListener(e, on));
    };
  }, []);
  return (
    <InContainer.Provider value={true}>
      <Glass ref={mergeRefs(ref, box) as never} className={cx('glass-ui', 'glass-container', className)} {...g} shapes={pieces.length ? pieces : undefined} merge={spacing} {...(rest as object)}>
        {children}
      </Glass>
    </InContainer.Provider>
  );
});
