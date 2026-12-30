// A Staunton set built from code. Units: one board square = 1.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const lathe = (points) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 20);
const BASE = [[0, 0], [0.36, 0], [0.36, 0.07], [0.3, 0.11], [0.3, 0.15], [0.22, 0.2]];
const turned = (...rest) => lathe([...BASE, ...rest, [0, rest.at(-1)[1]]]);
const ball = (r, y) => new THREE.SphereGeometry(r, 16, 12).translate(0, y, 0);
const box = (w, h, d, x, y, z, turn = 0) => new THREE.BoxGeometry(w, h, d).rotateZ(turn).translate(x, y, z);
const join = (parts) => mergeGeometries(parts.map((g) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; }));

function knightHead() {
  // Side view of the horse, looking along +x.
  const outline = [[-0.2, 0], [0.22, 0], [0.14, 0.22], [0.1, 0.36], [0.33, 0.3], [0.38, 0.42], [0.18, 0.62],
    [0.08, 0.74], [0.04, 0.86], [-0.05, 0.74], [-0.17, 0.66], [-0.25, 0.46], [-0.24, 0.22]];
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.04, bevelSegments: 2 })
    .translate(0, 0.2, -0.09);
}

export function pieceShapes() {
  return {
    p: join([turned([0.13, 0.36], [0.11, 0.5], [0.2, 0.53], [0.09, 0.58]), ball(0.17, 0.71)]),
    r: join([turned([0.19, 0.3], [0.18, 0.68], [0.27, 0.74], [0.27, 0.9], [0.18, 0.9], [0.18, 0.84]),
      ...[0, 1, 2, 3].map((i) => box(0.13, 0.13, 0.13, 0, 0.93, 0.19).rotateY(i * Math.PI / 2))]),
    // The knight faces sideways so its profile shows from the chair.
    n: join([turned([0.24, 0.23]), knightHead()]),
    b: join([turned([0.14, 0.42], [0.11, 0.66], [0.23, 0.71], [0.1, 0.77], [0.2, 0.95], [0.15, 1.12], [0.04, 1.24]), ball(0.065, 1.29)]),
    q: join([turned([0.17, 0.45], [0.12, 0.92], [0.25, 0.98], [0.13, 1.04], [0.25, 1.33], [0.14, 1.36], [0.08, 1.44]), ball(0.09, 1.5),
      ...Array.from({ length: 8 }, (_, i) => ball(0.05, 1.36).translate(0, 0, 0.21).rotateY(i * Math.PI / 4))]),
    k: join([turned([0.18, 0.48], [0.13, 1.02], [0.26, 1.08], [0.14, 1.15], [0.23, 1.42], [0.1, 1.48]),
      box(0.09, 0.34, 0.09, 0, 1.63, 0), box(0.27, 0.09, 0.09, 0, 1.66, 0)]),
  };
}
