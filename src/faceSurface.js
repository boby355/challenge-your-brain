// A curved sheet that follows the front of the brain, slightly above the folds.
// The brain geometry is only read (ray casts), never modified.
import * as THREE from 'three';

export function buildFaceSurface(body, { width, height, centerX, centerY, lift = 0.01, segments = 72 }) {
  const n = segments + 1;
  const ray = new THREE.Raycaster();
  const dir = new THREE.Vector3(0, 0, -1);
  const raw = new Float32Array(n * n).fill(NaN);
  body.updateMatrixWorld(true);

  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = centerX + (i / segments - 0.5) * width;
      const y = centerY + (0.5 - j / segments) * height;
      ray.set(new THREE.Vector3(x, y, 2), dir);
      const hit = ray.intersectObject(body, true)[0];
      if (hit) raw[j * n + i] = hit.point.z;
    }
  }

  // Past the brain's outline (or in a deep gap) keep the sheet near the front.
  const front = raw.reduce((m, v) => (v > m ? v : m), -Infinity);
  const floor = raw.map((v) => Math.max(Number.isNaN(v) ? -Infinity : v, front - 0.14));

  // Smooth "envelope": blur, then never let it sink below the real surface.
  let z = floor.slice();
  const blur = (src) => src.map((_, k) => {
    const i = k % n, j = (k / n) | 0;
    let sum = 0, count = 0;
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
      const u = i + a, v = j + b;
      if (u >= 0 && u < n && v >= 0 && v < n) { sum += src[v * n + u]; count++; }
    }
    return sum / count;
  });
  for (let pass = 0; pass < 12; pass++) z = blur(z).map((v, k) => Math.max(v, floor[k]));
  z = blur(blur(z)).map((v, k) => Math.max(v, floor[k] - 0.002) + lift);

  const geometry = new THREE.PlaneGeometry(width, height, segments, segments);
  const pos = geometry.attributes.position;
  for (let k = 0; k < pos.count; k++) {
    pos.setXYZ(k, pos.getX(k) + centerX, pos.getY(k) + centerY, z[k]);
  }
  geometry.computeBoundingSphere();
  return geometry;
}
