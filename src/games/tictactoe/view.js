// The board on the table: nine tiles with 3D pieces. It shows the match, it
// decides nothing.
import * as THREE from 'three';

// Metres. Sized so each square stays at least 44 px on short landscape phones.
export const BOARD = { width: 0.31, depth: 0.35, z: 0.08, height: 0.022 };

const centre = (cell) => new THREE.Vector3(((cell % 3) - 1) * BOARD.width, BOARD.height,
  BOARD.z + (Math.floor(cell / 3) - 1) * BOARD.depth);

export function createBoardView({ reducedMotion = false } = {}) {
  const group = new THREE.Group();
  group.visible = false;
  const mat = (color) => new THREE.MeshLambertMaterial({ color });

  const base = new THREE.Mesh(new THREE.BoxGeometry(BOARD.width * 3 + 0.03, 0.012, BOARD.depth * 3 + 0.03), mat('#177f95'));
  base.position.set(0, 0.006, BOARD.z);
  group.add(base);
  const tileShape = new THREE.BoxGeometry(BOARD.width - 0.016, 0.012, BOARD.depth - 0.016);
  const tiles = Array.from({ length: 9 }, (_, i) => {
    const tile = new THREE.Mesh(tileShape, mat('#f2fdff'));
    tile.position.copy(centre(i)).setY(BOARD.height - 0.006);
    group.add(tile);
    return tile;
  });

  // X: two orange bars. O: a navy ring. Different in shape and in colour.
  const bar = new THREE.BoxGeometry(0.23, 0.045, 0.052);
  const ring = new THREE.TorusGeometry(0.086, 0.027, 12, 36).rotateX(Math.PI / 2);
  const orange = mat('#ff6b2c'), navy = mat('#164a86');
  const makeX = () => {
    const x = new THREE.Group();
    for (const turn of [Math.PI / 4, -Math.PI / 4]) {
      const arm = new THREE.Mesh(bar, orange);
      arm.rotation.y = turn;
      x.add(arm);
    }
    return x;
  };

  const pieces = Array(9).fill(null);
  let falling = [];
  return {
    group,
    centre,
    sync(match) {
      group.visible = match.phase !== 'idle';
      for (let i = 0; i < 9; i++) {
        const mark = match.board[i];
        if (pieces[i] && pieces[i].userData.mark !== mark) { group.remove(pieces[i]); pieces[i] = null; }
        if (mark && !pieces[i]) {
          const piece = mark === 'X' ? makeX() : new THREE.Mesh(ring, navy);
          piece.userData = { mark, time: reducedMotion ? 1 : 0 };
          piece.position.copy(centre(i)).setY(BOARD.height + 0.026);
          pieces[i] = piece;
          falling.push(piece);
          group.add(piece);
        }
        tiles[i].material.color.set(match.line?.includes(i) ? '#ffd84d' : '#f2fdff');
      }
    },
    update(ms) {
      falling = falling.filter((piece) => {
        const t = (piece.userData.time = Math.min(1, piece.userData.time + ms / 260));
        piece.position.y = BOARD.height + 0.026 + 0.22 * (1 - t * t);
        return t < 1;
      });
    },
    // Which square a tap points at. The outer squares reach a little beyond the board.
    pick(ray) {
      const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -BOARD.height), new THREE.Vector3());
      if (!hit) return null;
      const col = hit.x / BOARD.width + 1.5, row = (hit.z - BOARD.z) / BOARD.depth + 1.5;
      if (col < -0.25 || col > 3.25 || row < -0.15 || row > 3.3) return null;
      const clamp = (v) => Math.min(2, Math.max(0, Math.floor(v)));
      return clamp(row) * 3 + clamp(col);
    },
  };
}
