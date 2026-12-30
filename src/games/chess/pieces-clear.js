// The second Staunton set, for layout D: each kind is told apart by what shows
// from almost above. Units: one board square = 1. Every piece has two geometries,
// `body` and `detail` (the same colour, a shade apart).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const lathe = (points) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 32);
const join = (parts) => mergeGeometries(parts.map((g) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; }));
const ball = (r, x, y, z) => new THREE.SphereGeometry(r, 16, 12).translate(x, y, z);
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const foot = (r, ...rest) => lathe([[0, 0], [r, 0], [r, 0.07], [r * 0.82, 0.11], [r * 0.82, 0.14], ...rest]);
const ring = (r, tube, y) => new THREE.TorusGeometry(r, tube, 8, 32).rotateX(Math.PI / 2).translate(0, y, 0);

// Small and plain: one ball, much narrower than everything else.
function pawn() {
  return {
    body: join([foot(0.28, [0.11, 0.24], [0.09, 0.4], [0, 0.4]), ball(0.17, 0, 0.53, 0)]),
    detail: join([ring(0.11, 0.035, 0.38)]),
  };
}

// The only square piece: a hollow square top with battlements.
function rook() {
  const walls = [], teeth = [];
  for (const s of [-1, 1]) {
    walls.push(box(0.68, 0.14, 0.13, 0, 0.73, s * 0.275), box(0.13, 0.14, 0.42, s * 0.275, 0.73, 0));
    teeth.push(box(0.2, 0.17, 0.2, s * 0.24, 0.88, -0.24), box(0.2, 0.17, 0.2, s * 0.24, 0.88, 0.24));
  }
  return {
    body: join([box(0.7, 0.1, 0.7, 0, 0.05, 0), box(0.5, 0.52, 0.5, 0, 0.36, 0), box(0.62, 0.06, 0.62, 0, 0.63, 0), ...walls]),
    detail: join(teeth),
  };
}

// A tall pointed mitre crossed by one wide diagonal cut.
function bishop() {
  const R = 0.25, H = 0.37, Y = 0.83;
  const mitre = new THREE.SphereGeometry(1, 32, 24).scale(R, H, R).translate(0, Y, 0);
  // The cut: where a plane slices the mitre. The plane holds the line of sight of
  // D's camera, so from the chair the cut is one straight diagonal stroke.
  const u = new THREE.Vector3(1, 0.31, -0.95).normalize();        // up and to the right on screen
  const v = new THREE.Vector3(0, 0.95, 0.31).normalize();         // toward the camera
  const points = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2;
    const d = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
    const t = 1 / Math.hypot(d.x / R, d.y / H, d.z / R);
    return d.multiplyScalar(t * 1.015).add(new THREE.Vector3(0, Y, 0));
  });
  const cut = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), 96, 0.05, 8, true);
  return {
    body: join([foot(0.35, [0.14, 0.24], [0.11, 0.44], [0.22, 0.48], [0.1, 0.53], [0, 0.53]), mitre, ball(0.085, 0, 1.25, 0)]),
    cut: join([cut]),
  };
}

// A wide open crown: a ring of eight points round a single pearl.
function queen() {
  const points = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    const spike = new THREE.ConeGeometry(0.085, 0.3, 10).rotateZ(-0.55).translate(0.33, 1.27, 0).rotateY(a);
    return [spike, ball(0.065, 0.415, 1.4, 0).rotateY(a)];
  }).flat();
  return {
    body: join([foot(0.38, [0.16, 0.28], [0.12, 0.8], [0.25, 0.86], [0.13, 0.92], [0.3, 1.14], [0.1, 1.14], [0, 1.14]), ball(0.11, 0, 1.24, 0)]),
    detail: join(points),
  };
}

// The tallest, with a large cross that reads both from above and from the front.
function king() {
  return {
    body: join([foot(0.38, [0.18, 0.3], [0.14, 0.9], [0.26, 0.96], [0.15, 1.02], [0.24, 1.22], [0, 1.26])]),
    // Lying flat for the view from above, plus an upright for the view from the side.
    detail: join([box(0.62, 0.13, 0.17, 0, 1.45, 0), box(0.17, 0.13, 0.62, 0, 1.45, 0),
      box(0.15, 0.36, 0.15, 0, 1.35, 0), box(0.15, 0.18, 0.15, 0, 1.58, 0)]),
  };
}

// A horse's head in profile, leaning back so the camera above sees its side.
function knight() {
  const outline = [[-0.2, -0.4], [0.2, -0.4], [0.13, -0.18], [0.08, -0.04], [0.22, -0.07], [0.36, -0.13], [0.45, -0.02],
    [0.41, 0.09], [0.2, 0.22], [0.1, 0.33], [0.07, 0.48], [-0.02, 0.35], [-0.1, 0.45], [-0.14, 0.29],
    [-0.23, 0.22], [-0.21, 0.16], [-0.3, 0.09], [-0.27, 0.03], [-0.34, -0.05], [-0.29, -0.11], [-0.33, -0.21], [-0.24, -0.25]];
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const head = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelSize: 0.028, bevelThickness: 0.05, bevelSegments: 3 })
    .translate(0, 0, -0.07);
  const face = [ball(0.05, 0.1, 0.16, 0.125), ball(0.033, 0.37, 0.0, 0.12)];       // eye and nostril
  const mouth = box(0.15, 0.028, 0.03, 0.34, -0.06, 0.122);
  const mane = [[-0.14, 0.25], [-0.2, 0.12], [-0.23, -0.02], [-0.23, -0.16]].map(([x, y]) => box(0.12, 0.04, 0.03, x, y, 0.125));
  const lean = (g) => g.rotateX(-0.95).translate(-0.04, 0.5, 0);
  return {
    body: join([foot(0.36, [0.22, 0.22], [0, 0.24])]),
    head: join([lean(head)]),
    cut: join([...face, mouth, ...mane].map(lean)),
  };
}

export const clearShapes = () => ({ p: pawn(), r: rook(), n: knight(), b: bishop(), q: queen(), k: king() });
