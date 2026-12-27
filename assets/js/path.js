// A point that travels smoothly. Every trip starts from the current place, speed
// and acceleration and ends at rest, so a new target halfway bends the movement
// instead of breaking it. (A minimum-jerk curve: the way a hand moves.)

export class Path {
  constructor(size) {
    this.axes = Array.from({ length: size }, () => [0]);
    this.start = 0;
    this.duration = 0;
  }

  jump(point) {
    this.axes = point.map((value) => [value]);
    this.duration = 0;
  }

  moving(now) { return this.duration > 0 && now - this.start <= this.duration + 0.05; }

  /** `bow` swings the trip outwards halfway, per axis, without changing its ends. */
  go(now, target, duration, bow = []) {
    const s = this.progress(now), old = this.duration || 1;
    this.axes = this.axes.map((c, axis) => {
      const p = value(c, s);
      const v = (derivative(c, s, 1) / old) * duration, a = (derivative(c, s, 2) / old ** 2) * duration ** 2;
      const d = target[axis] - p, b = 64 * (bow[axis] ?? 0);
      return [
        p, v, a / 2,
        10 * d - 6 * v - 1.5 * a + b,
        -15 * d + 8 * v + 1.5 * a - 3 * b,
        6 * d - 3 * v - 0.5 * a + 3 * b,
        -b,
      ];
    });
    this.start = now;
    this.duration = duration;
  }

  at(now) {
    const s = this.progress(now);
    return this.axes.map((c) => value(c, s));
  }

  progress(now) { return this.duration ? Math.min(1, Math.max(0, (now - this.start) / this.duration)) : 0; }
}

const value = (c, s) => c.reduceRight((sum, k) => sum * s + k, 0);
const derivative = (c, s, order) => {
  let d = c;
  for (let i = 0; i < order; i++) d = d.slice(1).map((k, n) => k * (n + 1));
  return value(d, s);
};
