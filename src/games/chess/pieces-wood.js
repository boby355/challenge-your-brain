// The classic wooden set for layout D: Staunton shapes, turned and carved.
// Units: one board square = 1. One geometry per piece; grooves are shaded in it.
// No piece is wider or taller than the set it replaces, so touch is unchanged.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { sculpt, sphere, rod, blend } from './sculpt.js';

function plain(g, shade = 1) {
  const out = g.index ? g.toNonIndexed() : g;
  if (!out.attributes.color) out.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(out.attributes.position.count * 3).fill(shade), 3));
  return out;
}
// Shared corners are stored once: the same shape for about a fifth of the work each frame.
const join = (...parts) => mergeVertices(mergeGeometries(parts.flat().map((g) => plain(g))));
// A turned profile: [radius, height] pairs. Repeating a point makes a sharp edge.
const lathe = (points) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 24);
const bead = (r, y, tube) => new THREE.TorusGeometry(r, tube, 5, 24).rotateX(Math.PI / 2).translate(0, y, 0);
const ball = (r, x, y, z) => new THREE.SphereGeometry(r, 12, 9).translate(x, y, z);

// The same stepped foot under every piece: it is what makes them one set.
const foot = (r) => [
  lathe([[0, 0], [r, 0], [r, 0], [r, 0.055], [r * 0.95, 0.08], [r * 0.82, 0.085], [r * 0.82, 0.085], [r * 0.8, 0.115], [r * 0.64, 0.14], [r * 0.6, 0.16], [0, 0.16]]),
  bead(r * 0.88, 0.072, 0.022),
];
// A waisted stem from the foot up to a collar.
const stem = (from, to, top, waist) => {
  const h = top - 0.16;
  return lathe([[from, 0.15], [from * 0.78, 0.16 + h * 0.16], [waist * 1.12, 0.16 + h * 0.42], [waist, 0.16 + h * 0.66], [to, top]]);
};
const collar = (r, y) => [lathe([[0, y - 0.03], [r, y - 0.03], [r, y - 0.03], [r * 0.96, y + 0.012], [r * 0.6, y + 0.04], [0, y + 0.04]]), bead(r * 0.93, y - 0.01, 0.022)];

function pawn() {
  return join(foot(0.29), stem(0.19, 0.085, 0.43, 0.085), collar(0.17, 0.44), ball(0.165, 0, 0.6, 0));
}

// A round tower whose top is a wall with six gaps.
function rook() {
  const merlons = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2, w = Math.PI / 6 * 1.2;
    const s = new THREE.Shape();
    s.absarc(0, 0, 0.33, a - w / 2, a + w / 2, false);
    s.absarc(0, 0, 0.205, a + w / 2, a - w / 2, true);
    return new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1, curveSegments: 5 })
      .rotateX(-Math.PI / 2).translate(0, 0.79, 0);
  });
  return join(foot(0.36),
    lathe([[0.25, 0.15], [0.22, 0.25], [0.2, 0.6], [0.23, 0.63], [0.23, 0.63], [0.34, 0.68], [0.34, 0.68], [0.34, 0.8], [0.34, 0.8], [0.2, 0.8], [0.2, 0.8], [0.2, 0.74], [0.2, 0.74], [0, 0.74]]),
    bead(0.22, 0.62, 0.028), merlons);
}

// A pointed mitre with one deep diagonal cut, lying in D's line of sight.
function bishop() {
  const unit = (x, y, z) => { const d = Math.hypot(x, y, z); return [x / d, y / d, z / d]; };
  const along = unit(1, 0.31, -0.95), eye = unit(0, 0.95, 0.31);
  const across = unit(along[1] * eye[2] - along[2] * eye[1], along[2] * eye[0] - along[0] * eye[2], along[0] * eye[1] - along[1] * eye[0]);
  const C = [0, 0.86, 0], R = 0.245;
  const egg = (p) => {
    const y = p[1] - C[1];
    const H = y > 0 ? 0.37 : 0.29;                              // drawn to a point upward
    const r = Math.hypot(p[0], p[2]) / (y > 0 ? R * (1 - 0.22 * (y / H) ** 2) : R);
    return (Math.hypot(r, y / H) - 1) * R;
  };
  const slot = (p) => Math.abs((p[0] - C[0]) * across[0] + (p[1] - C[1]) * across[1] + (p[2] - C[2]) * across[2]) - 0.042;
  const mitre = sculpt((p) => Math.max(egg(p), -Math.max(slot(p), -(egg(p) + 0.11))),
    [-0.3, 0.52, -0.3], [0.3, 1.28, 0.3], 0.021, (p) => (slot(p) < 0.012 && egg(p) < -0.012 ? 0.34 : 1));
  return join(foot(0.35), stem(0.23, 0.11, 0.48, 0.11), collar(0.23, 0.5), bead(0.13, 0.56, 0.03), mitre, ball(0.075, 0, 1.27, 0));
}

// A flared coronet with nine points, a pearl on each, and a dome inside.
function queen() {
  const cup = lathe([[0.15, 0.98], [0.17, 1.04], [0.22, 1.12], [0.31, 1.22], [0.27, 1.22], [0.19, 1.14], [0.0, 1.12]]);
  const at = cup.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const y = at.getY(i);
    if (y > 1.2) at.setY(i, y + 0.11 * Math.max(0, Math.cos(9 * Math.atan2(at.getX(i), at.getZ(i)))) ** 2);
  }
  cup.computeVertexNormals();
  const pearls = Array.from({ length: 9 }, (_, i) => ball(0.047, 0, 1.355, 0.3).rotateY((i / 9) * Math.PI * 2));
  return join(foot(0.38), stem(0.26, 0.12, 0.86, 0.12), collar(0.25, 0.88), bead(0.15, 0.95, 0.032), cup, pearls,
    lathe([[0.19, 1.12], [0.17, 1.2], [0.1, 1.27], [0, 1.29]]), ball(0.085, 0, 1.33, 0));
}

// The tallest: a broad crown carrying a cross, tipped back so D's camera sees its face.
function king() {
  const a = 0.06, w = 0.115, L = 0.27;                 // half-width of an arm at the middle and at its end
  const s = new THREE.Shape([[-a, a], [-w, L], [w, L], [a, a], [L, w], [L, -w], [a, -a], [w, -L], [-w, -L], [-a, -a], [-L, -w], [-L, w]]
    .map(([x, y]) => new THREE.Vector2(x, y)));
  const cross = new THREE.ExtrudeGeometry(s, { depth: 0.075, bevelEnabled: true, bevelSize: 0.016, bevelThickness: 0.022, bevelSegments: 3 })
    .translate(0, 0, -0.0375).rotateX(-1.2).translate(0, 1.55, 0);
  // A dark seam along the sides of the cross, so it stands out from the crown under it.
  const sides = cross.attributes.normal;
  const tone = new Float32Array(sides.count * 3);
  const face = [0, Math.sin(1.2), Math.cos(1.2)];
  for (let i = 0; i < sides.count; i++) {
    const front = sides.getY(i) * face[1] + sides.getZ(i) * face[2];
    tone.fill(front > 0.8 ? 1 : 0.42, i * 3, i * 3 + 3);
  }
  cross.setAttribute('color', new THREE.BufferAttribute(tone, 3));
  return join(foot(0.38), stem(0.27, 0.14, 0.94, 0.14), collar(0.27, 0.96), bead(0.17, 1.03, 0.034),
    lathe([[0.16, 1.02], [0.18, 1.1], [0.26, 1.25], [0.26, 1.25], [0.25, 1.28], [0.14, 1.33], [0.07, 1.35], [0.055, 1.5], [0, 1.51]]),
    bead(0.245, 1.265, 0.022), cross);
}

// A carved horse's head: neck, jaw and muzzle melted together; eyes, nostrils,
// mouth and a notched mane cut in. It looks along +x and leans back to the camera.
function knight() {
  const shape = (p) => {
    const q = [p[0], p[1], p[2] * 1.3];                           // flatter than it is wide
    let d = rod(q, [-0.05, 0.16, 0], 0.235, [-0.09, 0.56, 0], 0.15);             // neck
    d = blend(d, rod(q, [0.07, 0.24, 0], 0.13, [-0.02, 0.5, 0], 0.09), 0.07);    // chest
    d = blend(d, sphere(q, [-0.05, 0.69, 0], 0.165), 0.07);                      // skull
    d = blend(d, rod(q, [0, 0.69, 0], 0.14, [0.32, 0.47, 0], 0.085), 0.04);      // muzzle
    d = blend(d, sphere(q, [0.01, 0.57, 0], 0.13), 0.035);                       // jaw
    d = blend(d, sphere(q, [0.33, 0.45, 0], 0.095), 0.03);                       // nose
    let mane = rod([p[0], p[1], p[2] * 2.1], [-0.25, 0.2, 0], 0.07, [-0.2, 0.62, 0], 0.085);
    mane = Math.min(mane, rod([p[0], p[1], p[2] * 2.1], [-0.2, 0.62, 0], 0.085, [-0.07, 0.84, 0], 0.05));
    for (const y of [0.3, 0.42, 0.54, 0.66]) mane = Math.max(mane, -rod(p, [-0.36, y + 0.06, -0.2], 0.02, [-0.19, y, -0.2], 0.012),
      -(Math.abs((p[1] - y) * 0.94 + (p[0] + 0.25) * 0.34) - 0.014 + Math.max(0, p[0] + 0.19)));
    d = blend(d, mane, 0.018);
    for (const side of [-1, 1]) {
      d = blend(d, rod(p, [-0.08, 0.8, side * 0.065], 0.058, [-0.11, 1.0, side * 0.1], 0.012), 0.022);   // ear
      d = Math.max(d, -sphere(p, [0.07, 0.7, side * 0.14], 0.052));              // eye socket
      d = Math.min(d, sphere(p, [0.07, 0.7, side * 0.092], 0.035));              // eye
      d = Math.max(d, -sphere(p, [0.385, 0.49, side * 0.066], 0.032));           // nostril
      d = Math.max(d, -rod(p, [0.43, 0.415, side * 0.08], 0.016, [0.18, 0.45, side * 0.105], 0.012));    // mouth
    }
    return d;
  };
  const shade = (p) => {
    for (const side of [-1, 1]) {
      if (sphere(p, [0.07, 0.7, side * 0.11], 0.036) < 0.008) return 0.22;
      if (sphere(p, [0.385, 0.49, side * 0.066], 0.032) < 0.012) return 0.3;
      if (rod(p, [0.43, 0.415, side * 0.08], 0.016, [0.18, 0.45, side * 0.105], 0.012) < 0.01) return 0.38;
    }
    return p[0] < -0.17 ? 0.8 : 1;
  };
  const head = sculpt(shape, [-0.36, 0.1, -0.24], [0.48, 1.05, 0.24], 0.019, shade)
    .translate(0, -0.14, 0).rotateX(-0.62).translate(-0.03, 0.15, 0);
  return join(foot(0.36), collar(0.25, 0.17), head);
}

export const woodShapes = () => ({ p: pawn(), r: rook(), n: knight(), b: bishop(), q: queen(), k: king() });
