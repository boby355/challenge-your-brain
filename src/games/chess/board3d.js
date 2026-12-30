// The chess board and its pieces on the table. It only shows what it is told.
import * as THREE from 'three';
import { pieceShapes } from './pieces.js';

export const TOP = 0.022;                 // height of the playing surface (metres)
export const RIM = 0.14;                  // border around the squares, in squares
const FILES = 'abcdefgh';

export function createChessBoard() {
  const group = new THREE.Group();        // scaled so that one square = 1
  const mat = (color) => new THREE.MeshLambertMaterial({ color });
  const rim = new THREE.Mesh(new THREE.BoxGeometry(8 + RIM * 2, 0.16, 8 + RIM * 2), mat('#0f4f66'));
  rim.position.y = -0.11;
  group.add(rim);
  const tile = new THREE.BoxGeometry(1, 0.06, 1);
  const light = mat('#eefaff'), dark = mat('#3d9fb8');
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const mesh = new THREE.Mesh(tile, (row + col) % 2 ? dark : light);
      mesh.position.set(col - 3.5, -0.03, row - 3.5);   // row 0 is the far side
      group.add(mesh);
    }
  }
  const mark = (color, opacity) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.94),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.012;
    m.visible = false;
    group.add(m);
    return m;
  };
  const marks = { target: mark('#ffc21a', 0.9), chosen: mark('#2fbf5b', 0.7), wrong: mark('#e5484d', 0.75) };

  const shapes = pieceShapes();
  const skins = { w: mat('#fff3d6'), b: mat('#243a5e') };
  const set = new THREE.Group();
  group.add(set);

  const place = (object, square, y = 0) => object.position.set(FILES.indexOf(square[0]) - 3.5, y, 4.5 - Number(square[1]));
  return {
    group,
    // position: the first field of a FEN string.
    show(position) {
      set.clear();
      position.split('/').forEach((line, row) => {
        let col = 0;
        for (const c of line) {
          if (c >= '1' && c <= '8') { col += Number(c); continue; }
          const color = c === c.toUpperCase() ? 'w' : 'b';
          const piece = new THREE.Mesh(shapes[c.toLowerCase()], skins[color]);
          const square = FILES[col] + (8 - row);
          place(piece, square);
          if (color === 'b' && c === 'n') piece.rotation.y = Math.PI;
          piece.userData.square = square;
          set.add(piece);
          col++;
        }
      });
    },
    pieces: () => set.children,
    mark(name, square) {
      marks[name].visible = Boolean(square);
      if (square) place(marks[name], square, name === 'target' ? 0.014 : 0.012);
    },
    // side: width of the eight squares in metres; z: middle of the board.
    fit(side, z) {
      group.scale.setScalar(side / 8);
      group.position.set(0, TOP, z);
      group.updateMatrixWorld(true);
    },
  };
}
