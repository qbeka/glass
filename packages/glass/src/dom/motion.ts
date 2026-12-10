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
  private sScale = new Spring(1, 520, 22);
  private sStretch = new Spring(0, 300, 14);
  private sx = new Spring(0, 900, 60);
  private sy = new Spring(0, 900, 60);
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
