// Automatic movements of the whole character (the model has no skeleton).
// Each gesture starts and ends at rest, so the Brain never drifts from its place.
const { sin, PI, abs } = Math;
const arc = (t) => sin(PI * t);                 // 0 -> 1 -> 0

export const GESTURES = {
  hop:    { ms: 800,  pose: (t) => ({ y: abs(sin(t * PI * 2)) * 0.07 * (1 - t * 0.5), sy: 1 + sin(t * PI * 4) * 0.035 }) },
  laugh:  { ms: 1800, pose: (t) => ({ y: abs(sin(t * PI * 7)) * 0.025 * arc(t), rz: sin(t * PI * 6) * 0.04 * arc(t) }) },
  recoil: { ms: 900,  pose: (t) => ({ z: -0.07 * arc(t), rx: -0.14 * arc(t), sy: 1 + 0.05 * arc(t) }) },
  lean:   { ms: 2400, pose: (t) => ({ z: 0.06 * arc(t), rx: 0.08 * arc(t), rz: 0.09 * arc(t) }) },
  proud:  { ms: 2600, pose: (t) => ({ rx: -0.09 * arc(t), sy: 1 + 0.05 * arc(t), ry: sin(t * PI * 2) * 0.12 }) },
  shake:  { ms: 1300, pose: (t) => ({ ry: sin(t * PI * 7) * 0.2 * (1 - t) }) },
  sag:    { ms: 3200, pose: (t) => ({ rx: 0.11 * arc(t), sy: 1 - 0.06 * arc(t) }) },
  ponder: { ms: 2200, pose: (t) => ({ rz: 0.11 * arc(t), ry: -0.14 * arc(t) }) },
};

export class BrainMotion {
  constructor() { this.gesture = null; this.time = 0; this.elapsed = 0; this.scale = 1; }

  play(name) { if (GESTURES[name]) { this.gesture = GESTURES[name]; this.elapsed = 0; } }

  // Offsets from the resting pose at this moment.
  update(dt) {
    this.time += dt / 1000;
    const pose = {
      y: abs(sin(this.time * 1.8)) * 0.008, z: 0, rx: 0, ry: 0,
      rz: sin(this.time * 0.9) * 0.015, sy: 1 + sin(this.time * 2.4) * 0.006,
    };
    if (this.gesture) {
      this.elapsed += dt;
      const t = this.elapsed / this.gesture.ms;
      if (t >= 1) this.gesture = null;
      else {
        const g = this.gesture.pose(t);
        for (const key in g) pose[key] += key === 'sy' ? (g.sy - 1) * this.scale : g[key] * this.scale;
      }
    }
    return pose;
  }
}
