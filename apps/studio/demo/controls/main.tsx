import { StrictMode, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Glass } from '@qbeka/glass/react';
import { GlassRenderer } from '@qbeka/glass';
import '@fontsource-variable/inter';
import '@fontsource-variable/inter-tight';
import '../../src/shared/numerals.css';
import './controls.css';

/**
 * Live recreations of the 2025 system controls, measured from reference frames.
 * Geometry is in CSS px at half the frame's pixel size (frames are 1920x1080, shown at 2x).
 * Reference crops live in public/ref/ (made by refs.sh, never committed). Without them the
 * page shows the live side only.
 */

function useRef_(src: string) {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    const img = new Image();
    img.onload = () => setOk(true);
    img.onerror = () => setOk(false);
    img.src = src;
  }, [src]);
  return ok;
}

/** Live control under a reference frame, split by a draggable divider. */
/** Scales a fixed-size stage down to the column width (phones), keeping ref and live in step. */
function Fit({ w, h, children }: { w: number; h: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current!;
    const fit = () => setK(Math.min(1, el.clientWidth / w));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [w]);
  return (
    <div ref={ref} className="fit" style={{ height: h * k }}>
      <div style={{ width: w, height: h, transform: k < 1 ? `scale(${k})` : undefined, transformOrigin: '0 0' }}>{children}</div>
    </div>
  );
}

function Split({ w, h, src, children }: { w: number; h: number; src: string; children: ReactNode }) {
  const has = useRef_(src);
  const [x, setX] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const move = useCallback((clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    setX(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)));
  }, []);
  return (
    <Fit w={w} h={h}>
    <div className="split" style={{ width: w, height: h }} ref={box}>
      <div className="live">{children}</div>
      {has && (
        <>
          <img className="ref" src={src} alt="" style={{ clipPath: `inset(0 ${100 - x}% 0 0)` }} draggable={false} />
          <div
            className="divider"
            role="slider"
            aria-label="Compare"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(x)}
            tabIndex={0}
            style={{ left: `${x}%` }}
            onPointerDown={(e) => {
              (e.target as HTMLElement).setPointerCapture(e.pointerId);
              move(e.clientX);
            }}
            onPointerMove={(e) => e.buttons && move(e.clientX)}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 10 : 2;
              if (e.key === 'ArrowLeft') setX((v) => Math.max(0, v - step));
              if (e.key === 'ArrowRight') setX((v) => Math.min(100, v + step));
            }}
          />
        </>
      )}
    </div>
    </Fit>
  );
}

/** Two panels next to each other, for scenes whose backgrounds cannot be matched. */
function Pair({ w, h, src, children }: { w: number; h: number; src: string; children: ReactNode }) {
  const has = useRef_(src);
  return (
    <div className="pair">
      {has && (
        <Fit w={w} h={h}>
          <img className="pair-ref" src={src} alt="" style={{ width: w, height: h }} />
        </Fit>
      )}
      <Fit w={w} h={h}>
        <div className="pair-live" style={{ width: w, height: h }}>
          {children}
        </div>
      </Fit>
    </div>
  );
}

// ---------- toggle ----------
/** Superellipse |x/a|^n + |y/b|^n = 1 as polygon points (centred) and as a CSS path (top-left origin). */
function superellipse(w: number, h: number, n: number, count = 64) {
  const pts: [number, number][] = [];
  for (let i = 0; i < count; i++) {
    const t = (i / count) * Math.PI * 2;
    const c = Math.cos(t), s = Math.sin(t);
    pts.push([(Math.sign(c) * Math.abs(c) ** (2 / n) * w) / 2, (Math.sign(s) * Math.abs(s) ** (2 / n) * h) / 2]);
  }
  const css = `path('M${pts.map(([x, y]) => `${(x + w / 2).toFixed(2)} ${(y + h / 2).toFixed(2)}`).join('L')}Z')`;
  return { pts, css };
}
const knobShape = superellipse(191, 124, 2.45);
const GREEN = 'rgb(95, 191, 114)';
function Toggle() {
  const [on, setOn] = useState(true);
  const [pressed, setPressed] = useState(false);
  // Track 329 x 146 at (50, 27); knob 191 x 124 when held, inset 11 from the track (right when on).
  // At rest the knob is opaque white and 13% smaller; held, it grows and turns clear, lensing the track.
  const knobX = on ? 179 : 61;
  return (
    <div className="stage-flat">
      <div className="track" style={{ left: 50, top: 27, width: 329, height: 146, background: on ? GREEN : '#d9d9dc' }} />
      <Glass
        as="button"
        aria-label="Toggle"
        aria-pressed={on}
        className="knob"
        material="liquid"
        shape={{ kind: 'polygon', points: knobShape.pts, rounding: 0 }}
        variant={pressed ? 'clear' : 'regular'}
        tint="#ffffff"
        tintAmount={pressed ? 0 : 1}
        saturation={pressed ? 1.05 : 1}
        depth={pressed ? 10 : 3.5}
        rim={pressed ? 0.8 : 0.3}
        shadow={pressed ? 0.12 : 0.28}
        style={{ left: knobX, top: 38, width: 191, height: 124, background: 'transparent', transform: pressed ? 'scale(1)' : 'scale(0.87)', transition: 'left 240ms cubic-bezier(0.23, 1, 0.32, 1), transform 180ms cubic-bezier(0.23, 1, 0.32, 1), background-color 120ms' }}
        onPointerDown={() => setPressed(true)}
        onPointerUp={() => {
          setPressed(false);
          setOn((v) => !v);
        }}
        onPointerLeave={() => setPressed(false)}
      />
    </div>
  );
}

// ---------- slider ----------
const BLUE = 'rgb(56, 155, 244)';
function Slider() {
  const [v, setV] = useState(0.669);
  const [held, setHeld] = useState(false);
  const W = 804.5;
  const thumbW = 102;
  const box = useRef<HTMLDivElement>(null);
  const set = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    const k = r.width / box.current!.offsetWidth; // the stage may be scaled down on phones
    setV(Math.min(1, Math.max(0, ((clientX - r.left) / k - 25 - thumbW / 2) / (W - thumbW))));
  };
  const left = 25 + v * (W - thumbW);
  return (
    <div className="stage-flat" ref={box} onPointerMove={(e) => e.buttons && set(e.clientX)}>
      <div className="track" style={{ left: 25, top: 65, width: W, height: 20.5, background: '#d5d5d5' }} />
      {/* the fill runs to the thumb centre, so a held (clear) thumb shows blue meeting grey through it */}
      <div className="track" style={{ left: 25, top: 65, width: left - 25 + thumbW / 2, height: 20.5, background: BLUE, borderRadius: '10px 0 0 10px' }} />
      <Glass
        role="slider"
        aria-label="Value"
        aria-valuenow={Math.round(v * 100)}
        tabIndex={0}
        className="thumb"
        material="liquid"
        shape="rect"
        radius={38}
        variant={held ? 'clear' : 'regular'}
        tint="#ececec"
        tintAmount={held ? 0 : 1}
        depth={held ? 12 : 5}
        rim={held ? 0.9 : 1}
        shadow={held ? 0.22 : 0.16}
        style={{ left: held ? left - 10 : left, top: held ? 34 : 40, width: held ? thumbW + 20 : thumbW, height: held ? 79 : 67, transition: 'width 180ms, height 180ms, top 180ms' }}
        data-held={held || undefined}
        onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), setHeld(true), set(e.clientX))}
        onPointerUp={() => setHeld(false)}
        onPointerCancel={() => setHeld(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') setV((x) => Math.max(0, x - 0.02));
          if (e.key === 'ArrowRight') setV((x) => Math.min(1, x + 0.02));
        }}
      />
    </div>
  );
}

// ---------- media buttons ----------
const Skip = ({ back }: { back?: boolean }) => (
  // Arc open at the top, arrowhead on the open end; mirrored for forward. The numerals never mirror.
  <svg viewBox="0 0 64 64" width="58%" height="58%" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
    <g transform={back ? undefined : 'matrix(-1 0 0 1 64 0)'}>
      <path d="M41 11 A23.5 23.5 0 1 1 31 9.5" />
      <path d="M32 1 L32 18 L19.5 9.5 Z" fill="#fff" strokeWidth="2.5" />
    </g>
    <text x="32" y="41.5" textAnchor="middle" fill="#fff" stroke="none" fontSize="23" fontWeight="700" fontFamily="Inter Variable" letterSpacing="-1">15</text>
  </svg>
);
function Media() {
  return (
    <div className="stage-photo">
      <img className="media-bg" src="/bg/palms.jpg" alt="" />
      <Glass as="button" aria-label="Back 15 seconds" className="round" material="liquid" shape="circle" tone="light" shadow={0.2} style={{ left: 124 - 76, top: 270 - 76, width: 152, height: 152 }}>
        <Skip back />
      </Glass>
      <Glass as="button" aria-label="Pause" className="round" material="liquid" shape="circle" tone="light" shadow={0.2} style={{ left: 485 - 114, top: 270 - 114, width: 228, height: 228 }}>
        <svg viewBox="0 0 64 64" width="60%" height="60%"><rect x="13" y="8" width="13" height="48" rx="4" fill="#f3f3f3" /><rect x="38" y="8" width="13" height="48" rx="4" fill="#f3f3f3" /></svg>
      </Glass>
      <Glass as="button" aria-label="Forward 15 seconds" className="round" material="liquid" shape="circle" tone="light" shadow={0.2} style={{ left: 846 - 78, top: 270 - 78, width: 156, height: 156 }}>
        <Skip />
      </Glass>
    </div>
  );
}

// ---------- clock numerals (WebGL scene) ----------
function Clock() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // A fresh canvas per mount: a disposed renderer loses its context for good
    const canvas = document.createElement('canvas');
    canvas.className = 'clock';
    canvas.style.cssText = 'width:560px;height:460px';
    ref.current!.appendChild(canvas);
    const W = 560;
    const H = 460;
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const r = new GlassRenderer(canvas);
    const bg = document.createElement('canvas');
    bg.width = W * 2;
    bg.height = H * 2;
    const img = new Image();
    img.src = '/bg/palms.jpg';
    let raf = 0;
    let pointer: [number, number] | null = null;
    const onMove = (e: PointerEvent) => {
      const b = canvas.getBoundingClientRect();
      pointer = [e.clientX - b.left, e.clientY - b.top];
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(draw);
    };
    const draw = () => {
      const light = pointer ? Math.atan2(pointer[1] - H / 2, pointer[0] - W / 2) : (-125 * Math.PI) / 180;
      r.render({
        width: W,
        height: H,
        scale: dpr,
        background: { source: bg, rect: [0, 0, W, H] },
        layers: [
          {
            material: 'liquid',
            params: { variant: 'clear', tone: 'auto', zoom: 0, frost: 1.5, shadow: 0.25, dispersion: 0.6, saturation: 1.4 },
            lightDir: [Math.cos(light), Math.sin(light)],
            shapes: [{ x: 272, y: 233, width: 337, height: 293, shape: { kind: 'text', text: '7:41', font: '600 100px "Glass Numerals"' } }],
          },
        ],
      });
    };
    Promise.all([img.decode(), document.fonts.load('600 100px "Glass Numerals"')]).then(() => {
      const g = bg.getContext('2d')!;
      const s = Math.max(bg.width / img.naturalWidth, bg.height / img.naturalHeight);
      g.filter = 'brightness(0.5) saturate(1.2) contrast(1.15)';
      g.drawImage(img, (bg.width - img.naturalWidth * s) / 2, (bg.height - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
      draw();
      canvas.dataset.ready = '1';
    });
    canvas.addEventListener('pointermove', onMove);
    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointermove', onMove);
      r.dispose();
      canvas.remove();
    };
  }, []);
  return <div ref={ref} />;
}

// ---------- tab bar over a scrolling feed (no reference frame) ----------
const feed = ['dusk', 'orange', 'tulips', 'palms', 'concrete', 'dusk', 'tulips'];
const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);
const icons = ['M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z', 'M4 5h16v14H4zM4 9h16', 'M5 20V10M12 20V4M19 20v-7', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1.5-4 4.5-6 8-6s6.5 2 8 6'];
function TabBar() {
  const [compact, setCompact] = useState(false);
  const [tab, setTab] = useState(0);
  return (
    <div className="phone">
      <div className="feed" onScroll={(e) => setCompact((e.target as HTMLElement).scrollTop > 40)}>
        {feed.map((f, i) => (
          <img key={i} src={`/bg/${f}.jpg`} alt="" />
        ))}
      </div>
      <Glass className={`tabbar${compact ? ' compact' : ''}`} material="liquid" shape="pill" role="tablist">
        {icons.slice(0, compact ? 1 : 4).map((d, i) => (
          <button key={i} role="tab" aria-selected={tab === i} className={tab === i ? 'on' : ''} onClick={() => setTab(i)}>
            <Icon d={d} />
          </button>
        ))}
      </Glass>
      <Glass as="button" aria-label="Search" className="fab" material="liquid" shape="circle">
        <Icon d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4" />
      </Glass>
    </div>
  );
}

function App() {
  useEffect(() => {
    document.fonts.ready.then(() => setTimeout(() => ((window as unknown as { __ready: boolean }).__ready = true), 900));
  }, []);
  return (
    <main>
      <header className="top">
        <a className="top-mark" href="/demo/">glass</a>
        <nav className="top-links">
          <a href="/">Studio</a>
          <a href="/demo/">Demo</a>
        </nav>
      </header>
      <h1>Controls</h1>
      <section>
        <h2>Toggle</h2>
        <Split w={429} h={200} src="/ref/toggle.png">
          <Toggle />
        </Split>
      </section>
      <section>
        <h2>Slider</h2>
        <Split w={860} h={150} src="/ref/slider.png">
          <Slider />
        </Split>
      </section>
      <section>
        <h2>Media</h2>
        <Pair w={960} h={500} src="/ref/media.png">
          <Media />
        </Pair>
      </section>
      <section>
        <h2>Clock</h2>
        <Pair w={560} h={460} src="/ref/clock.png">
          <Clock />
        </Pair>
      </section>
      <section>
        <h2>Tab bar</h2>
        <Fit w={360} h={700}>
          <TabBar />
        </Fit>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
