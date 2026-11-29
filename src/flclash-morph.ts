export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Evaluates a normalized underdamped unit-mass spring (0 -> 1, v0 = 0). */
export function evalSpring(t: number, stiffness: number, ratio: number): number {
  if (t <= 0) return 0;
  const w0 = Math.sqrt(stiffness);
  const zeta = clamp(ratio, 0.05, 0.999);
  const wd = w0 * Math.sqrt(1 - zeta * zeta);
  const env = Math.exp(-zeta * w0 * t);
  return 1 - env * (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t));
}

/** Advances a damped harmonic spring state by `dt` seconds. */
export function stepSpring(
  value: number,
  velocity: number,
  target: number,
  omega: number,
  zeta: number,
  dt: number,
): [number, number] {
  const alpha = zeta * omega;
  const delta = value - target;
  const decay = Math.exp(-alpha * dt);
  if (zeta < 0.999) {
    const omegaD = omega * Math.sqrt(1 - zeta * zeta);
    const cos = Math.cos(omegaD * dt);
    const sin = Math.sin(omegaD * dt);
    const b = (velocity + alpha * delta) / omegaD;
    const nextValue = target + (delta * cos + b * sin) * decay;
    const nextVelocity = (
      velocity * cos
      - ((alpha * velocity + omega * omega * delta) / omegaD) * sin
    ) * decay;
    return [nextValue, nextVelocity];
  }
  const k = velocity + omega * delta;
  const exp = Math.exp(-omega * dt);
  return [
    target + (delta + k * dt) * exp,
    (velocity - omega * k * dt) * exp,
  ];
}

/** Matches FlClash prism_popup riseAndFall pulse curve for dip/lift/blur bumps. */
export function riseAndFall(t: number, peak: number, shape: number): number {
  if (t <= 0 || peak <= 0) return 0;
  const x = t / peak;
  return Math.pow(x * Math.exp(1 - x), shape);
}

export function rubberBand(delta: number, limit: number): number {
  if (Math.abs(delta) < 0.01) return 0;
  return Math.sign(delta) * limit * (1 - Math.exp(-Math.abs(delta) / (limit * 2.4)));
}

export function readUntransformedRect(element: HTMLElement): DOMRect {
  const r = element.getBoundingClientRect();
  const tr = getComputedStyle(element).transform;
  if (!tr || tr === 'none') return r;
  try {
    const m = new DOMMatrixReadOnly(tr);
    const sx = Math.hypot(m.a, m.b) || 1;
    const sy = Math.hypot(m.c, m.d) || 1;
    const width = r.width / sx;
    const height = r.height / sy;
    const cx = r.left + r.width / 2 - m.m41;
    const cy = r.top + r.height / 2 - m.m42;
    return new DOMRect(cx - width / 2, cy - height / 2, width, height);
  } catch {
    return r;
  }
}

export function readTransformTranslate(element: HTMLElement | null): { x: number; y: number } {
  if (!element) return { x: 0, y: 0 };
  const tr = getComputedStyle(element).transform;
  if (!tr || tr === 'none') return { x: 0, y: 0 };
  try {
    const m = new DOMMatrixReadOnly(tr);
    return { x: m.m41, y: m.m42 };
  } catch {
    return { x: 0, y: 0 };
  }
}

export function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
