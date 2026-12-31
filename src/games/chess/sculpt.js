// A small sculpting tool: a shape is a distance function (negative inside), and
// this turns it into a smooth mesh (surface nets). Used once, when the set loads.
import * as THREE from 'three';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const sphere = (p, c, r) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r;
// A tapered rod with round ends, from a (radius ra) to b (radius rb).
export function rod(p, a, ra, b, rb) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const t = clamp((ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2), 0, 1);
  return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t) - (ra + (rb - ra) * t);
}
// Two shapes melted together over a distance k.
export const blend = (a, b, k) => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return b + (a - b) * h - k * h * (1 - h);
};

// sdf(p) → distance. shade(p) → brightness of the surface there (grooves darker).
export function sculpt(sdf, min, max, cell, shade = () => 1) {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / cell) + 1);
  const value = new Float32Array(n[0] * n[1] * n[2]);
  const at = (x, y, z) => x + n[0] * (y + n[1] * z);
  for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) {
    value[at(x, y, z)] = sdf([min[0] + x * cell, min[1] + y * cell, min[2] + z * cell]);
  }
  // One vertex in every cell the surface crosses, at the middle of the crossings.
  const vertex = new Int32Array(value.length).fill(-1), points = [];
  for (let z = 0; z < n[2] - 1; z++) for (let y = 0; y < n[1] - 1; y++) for (let x = 0; x < n[0] - 1; x++) {
    let count = 0;
    const sum = [0, 0, 0];
    for (let c = 0; c < 8; c++) for (const axis of [1, 2, 4]) {
      if (c & axis) continue;
      const d = c | axis;
      const a = value[at(x + (c & 1), y + ((c >> 1) & 1), z + (c >> 2))], b = value[at(x + (d & 1), y + ((d >> 1) & 1), z + (d >> 2))];
      if (a < 0 === b < 0) continue;
      const t = a / (a - b);
      for (let i = 0; i < 3; i++) sum[i] += ((c >> i) & 1) + t * (((d >> i) & 1) - ((c >> i) & 1));
      count++;
    }
    if (!count) continue;
    vertex[at(x, y, z)] = points.length;
    points.push([x, y, z].map((v, i) => min[i] + (v + sum[i] / count) * cell));
  }
  // A square of four vertices across every grid edge the surface crosses.
  const faces = [];
  const step = [1, n[0], n[0] * n[1]];
  for (let z = 1; z < n[2] - 1; z++) for (let y = 1; y < n[1] - 1; y++) for (let x = 1; x < n[0] - 1; x++) {
    const i = at(x, y, z);
    for (let axis = 0; axis < 3; axis++) {
      const inside = value[i] < 0;
      if (inside === value[i + step[axis]] < 0) continue;
      const u = step[(axis + 1) % 3], v = step[(axis + 2) % 3];
      const quad = [vertex[i - u - v], vertex[i - v], vertex[i], vertex[i - u]];
      if (!inside) quad.reverse();
      faces.push(quad[0], quad[1], quad[2], quad[0], quad[2], quad[3]);
    }
  }
  const position = [], normal = [], uv = [], color = [];
  const e = cell / 2;
  const normals = points.map((p) => new THREE.Vector3(...[0, 1, 2].map((i) =>
    sdf(p.map((v, j) => v + (i === j ? e : 0))) - sdf(p.map((v, j) => v - (i === j ? e : 0))))).normalize());
  const shades = points.map(shade);
  for (const k of faces) {
    const p = points[k];
    position.push(...p);
    normal.push(normals[k].x, normals[k].y, normals[k].z);
    uv.push((p[0] + p[2]) * 0.9, p[1] * 0.9);
    color.push(shades[k], shades[k], shades[k]);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, data, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2], ['color', color, 3]]) {
    g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
  }
  return g;
}
