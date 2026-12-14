/** Critically tunable spring, integrated at a fixed 240 Hz step so it is frame-rate independent. */
export class Spring {
  value: number;
  velocity = 0;
  target: number;
  constructor(v: number, public stiffness = 420, public damping = 26, public mass = 1) {
    this.value = v;
    this.target = v;
  }
  step(dt: number): boolean {
    const h = 1 / 240;
    let t = Math.min(dt, 0.064);
    while (t > 0) {
      const s = Math.min(h, t);
      const f = -this.stiffness * (this.value - this.target) - this.damping * this.velocity;
      this.velocity += (f / this.mass) * s;
      this.value += this.velocity * s;
      t -= s;
    }
    const settled = Math.abs(this.value - this.target) < 1e-4 && Math.abs(this.velocity) < 1e-3;
    if (settled) {
      this.value = this.target;
      this.velocity = 0;
    }
    return !settled;
  }
}

/**
 * Stiffness and damping for a spring described the way the system describes them: `response` is
 * the period of the undamped oscillation in seconds, `damping` the fraction of critical damping
 * (1 settles without overshoot, lower bounces). Mass is 1.
 */
export function springOf(response: number, damping: number): { stiffness: number; damping: number } {
  const w = (2 * Math.PI) / response;
  return { stiffness: w * w, damping: 2 * damping * w };
}

/** A spring from a response and damping fraction, see springOf. */
export function springFrom(value: number, response: number, damping: number): Spring {
  const k = springOf(response, damping);
  return new Spring(value, k.stiffness, k.damping);
}

const curves = new Map<string, { easing: string; duration: number }>();
/**
 * A CSS easing that is the spring itself: a linear() curve sampled from the simulation, with the
 * duration it takes to settle. For CSS animations of transform-like properties, so they move
 * on the compositor with real spring physics.
 */
export function springEasing(response: number, damping: number): { easing: string; duration: number } {
  const key = `${response}|${damping}`;
  const hit = curves.get(key);
  if (hit) return hit;
  const s = springFrom(0, response, damping);
  s.target = 1;
  const pts: number[] = [0];
  let t = 0;
  // Sample at 60 Hz until it rests within a hair of the target
  for (let i = 0; i < 600; i++) {
    s.step(1 / 60);
    t += 1 / 60;
    pts.push(s.value);
    if (Math.abs(1 - s.value) < 0.001 && Math.abs(s.velocity) < 0.01) break;
  }
  pts[pts.length - 1] = 1;
  const out = { easing: `linear(${pts.map((v) => +v.toFixed(4)).join(', ')})`, duration: Math.round(t * 1000) };
  curves.set(key, out);
  return out;
}

type Tick = (dt: number) => boolean;
const ticking = new Set<Tick>();
let raf = 0;
let last = 0;
function loop(t: number) {
  const dt = last ? Math.min(0.064, (t - last) / 1000) : 1 / 60;
  last = t;
  for (const f of ticking) if (!f(dt)) ticking.delete(f);
  if (ticking.size) raf = requestAnimationFrame(loop);
  else (raf = 0), (last = 0);
}
function drive(f: Tick) {
  ticking.add(f);
  if (!raf) raf = requestAnimationFrame(loop);
}

/**
 * A value moved by a spring on a shared animation frame loop. Setting a new target mid-flight
 * keeps the current velocity, so motion stays continuous when interrupted, and a release can
 * hand over the finger's velocity. `onChange` runs every frame it moves.
 */
export class SpringValue {
  private s: Spring;
  private running = false;
  constructor(value: number, response: number, damping: number, public onChange: (v: number) => void, public onRest?: (v: number) => void) {
    this.s = springFrom(value, response, damping);
  }
  get value() {
    return this.s.value;
  }
  get velocity() {
    return this.s.velocity;
  }
  get target() {
    return this.s.target;
  }
  /** Changes how it moves from here on, keeping position and velocity. */
  configure(response: number, damping: number) {
    const k = springOf(response, damping);
    this.s.stiffness = k.stiffness;
    this.s.damping = k.damping;
  }
  /** Spring toward `target`, optionally starting with `velocity` in units per second. */
  to(target: number, velocity?: number) {
    this.s.target = target;
    if (velocity !== undefined) this.s.velocity = velocity;
    if (prefersReducedMotion()) return this.jump(target);
    if (this.running) return;
    this.running = true;
    drive(this.step);
  }
  /** Moves there at once, with no velocity. */
  jump(v: number) {
    this.s.value = this.s.target = v;
    this.s.velocity = 0;
    this.running = false;
    this.onChange(v);
    this.onRest?.(v);
  }
  private step = (dt: number) => {
    if (!this.running) return false;
    const moving = this.s.step(dt);
    this.onChange(this.s.value);
    if (!moving) {
      this.running = false;
      this.onRest?.(this.s.value);
    }
    return moving;
  };
}

export function prefersReducedMotion(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export interface ElasticState {
  x: number;
  y: number;
  scale: number;
  /** Stretch amount along `angle`, 0 = none. */
  stretch: number;
  angle: number;
}

/**
 * Press, drag and release feel: scale up on press, stretch along the drag velocity with the
 * area preserved, and settle with a soft wobble on release.
 */
export class Elastic {
  // Press swells quickly and settles with a small bounce; stretch and position follow closely
  private sScale = springFrom(1, 0.32, 0.72);
  private sStretch = springFrom(0, 0.3, 0.75);
  private sx = springFrom(0, 0.22, 0.9);
  private sy = springFrom(0, 0.22, 0.9);
  angle = 0;
  pressed = false;
  constructor(public pressScale = 1.06, public maxStretch = 0.2) {}

  press(on: boolean) {
    this.pressed = on;
    this.sScale.target = on ? this.pressScale : 1;
    if (!on) this.sStretch.target = 0;
  }

  /** Feed pointer velocity in px/s while dragging. */
  drag(vx: number, vy: number) {
    const v = Math.hypot(vx, vy);
    if (v > 30) this.angle = Math.atan2(vy, vx);
    // 2000 px/s gives about 12% stretch
    this.sStretch.target = Math.min(this.maxStretch, v / 16000);
  }

  moveTo(x: number, y: number, immediate = false) {
    this.sx.target = x;
    this.sy.target = y;
    if (immediate) {
      this.sx.value = x;
      this.sy.value = y;
    }
  }

  step(dt: number): boolean {
    const a = this.sScale.step(dt);
    const b = this.sStretch.step(dt);
    const c = this.sx.step(dt);
    const d = this.sy.step(dt);
    return a || b || c || d;
  }

  get state(): ElasticState {
    return { x: this.sx.value, y: this.sy.value, scale: this.sScale.value, stretch: this.sStretch.value, angle: this.angle };
  }

  /** CSS transform for the current state. */
  transform(base = ''): string {
    const s = this.state;
    const k = 1 + s.stretch;
    const deg = (s.angle * 180) / Math.PI;
    // Screen-space translate and stretch, then the element's own transform (applied first)
    return `translate(${s.x.toFixed(2)}px, ${s.y.toFixed(2)}px) rotate(${deg.toFixed(2)}deg) scale(${(k * s.scale).toFixed(4)}, ${(s.scale / k).toFixed(4)}) rotate(${(-deg).toFixed(2)}deg) ${base}`.trim();
  }
}
