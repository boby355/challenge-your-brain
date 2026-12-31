// The chess board and its pieces on the table. It only shows what it is told.
import * as THREE from 'three';
import { pieceShapes } from './pieces.js';
import { clearShapes } from './pieces-clear.js';
import { woodShapes } from './pieces-wood.js';
import { createWood } from './wood.js';

export const TOP = 0.022;                 // height of the playing surface (metres)
export const RIM = 0.14;                  // border around the squares, in squares
const FILES = 'abcdefgh';

export function createChessBoard() {
  const group = new THREE.Group();        // scaled so that one square = 1
  const mat = (color) => new THREE.MeshLambertMaterial({ color });
  const plain = new THREE.Group();        // the flat board of layouts A–C
  group.add(plain);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(8 + RIM * 2, 0.16, 8 + RIM * 2), mat('#0f4f66'));
  rim.position.y = -0.11;
  plain.add(rim);
  const tile = new THREE.BoxGeometry(1, 0.06, 1);
  const light = mat('#eefaff'), dark = mat('#3d9fb8');
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const mesh = new THREE.Mesh(tile, (row + col) % 2 ? dark : light);
      mesh.position.set(col - 3.5, -0.03, row - 3.5);   // row 0 is the far side
      plain.add(mesh);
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
  // The clear set: glossier, a second shade of the same colour for the details,
  // a darker one for cuts, and a soft shadow that lifts each piece off its square.
  const gloss = (color, shine, glow = '#000000') => new THREE.MeshPhongMaterial({ color, specular: '#8fb4d8', shininess: shine, emissive: glow });
  const tones = {
    w: { body: gloss('#f6ead0', 40), detail: gloss('#fffaf0', 60, '#1c1a14'), cut: gloss('#8d7a55', 10), head: gloss('#efe1bf', 20) },
    b: { body: gloss('#1d3b66', 55), detail: gloss('#3d66a0', 70), cut: gloss('#8fb2e0', 20), head: gloss('#102748', 20) },
  };
  const clear = clearShapes();
  const shade = new THREE.CircleGeometry(0.47, 24).rotateX(-Math.PI / 2);
  const shadeSkin = new THREE.MeshBasicMaterial({ color: '#06222e', transparent: true, opacity: 0.3, depthWrite: false });
  let style = 'classic', shown = '';
  let wood = null, woodPieces = null, woodBoard = null;    // made when first asked for
  function dress(look) {
    if (look === 'wood' && !wood) {
      wood = createWood();
      woodPieces = woodShapes();
      woodBoard = wood.board(RIM);
      group.add(woodBoard);
    }
    plain.visible = look !== 'wood';
    if (woodBoard) woodBoard.visible = look === 'wood';
  }

  function build(type, color) {
    if (style === 'wood') {
      const piece = new THREE.Group();
      piece.add(new THREE.Mesh(woodPieces[type], wood.skins[color]));
      const shadow = new THREE.Mesh(wood.sheet, wood.ground);
      shadow.position.y = 0.004;
      shadow.scale.setScalar(type === 'p' ? 0.8 : 1);
      shadow.raycast = () => {};
      shadow.name = 'shadow';
      piece.add(shadow);
      if (color === 'b') {
        const edge = new THREE.Mesh(woodPieces[type], wood.edge);
        edge.raycast = () => {};
        piece.add(edge);
      }
      return piece;
    }
    if (style !== 'clear') return new THREE.Mesh(shapes[type], skins[color]);
    const piece = new THREE.Group();
    for (const [part, geometry] of Object.entries(clear[type])) piece.add(new THREE.Mesh(geometry, tones[color][part]));
    const shadow = new THREE.Mesh(shade, shadeSkin);
    shadow.position.set(-0.07, 0.006, -0.05);
    if (type === 'p') shadow.scale.setScalar(0.75);
    shadow.raycast = () => {};            // never taken for the piece
    piece.add(shadow);
    return piece;
  }

  const set = new THREE.Group();
  group.add(set);

  // Markers for play. None of them can be touched: a tap goes through to the square.
  const flat = (color, opacity, over = false) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: !over });
  const lie = (g) => g.rotateX(-Math.PI / 2);
  const shapesOf = {
    dot: [lie(new THREE.CircleGeometry(0.17, 24)), flat('#12824a', 0.92, true), 0.02],
    dotRim: [lie(new THREE.RingGeometry(0.17, 0.22, 24)), flat('#ffffff', 0.9, true), 0.02],
    ring: [lie(new THREE.RingGeometry(0.4, 0.5, 40)), flat('#f0453a', 0.95), 0.016],
    selected: [lie(new THREE.PlaneGeometry(0.96, 0.96)), flat('#ffc21a', 0.85), 0.008],
    last: [lie(new THREE.PlaneGeometry(0.96, 0.96)), flat('#ffe27a', 0.55), 0.005],
    check: [lie(new THREE.PlaneGeometry(0.98, 0.98)), flat('#f0453a', 0.75), 0.01],
  };
  const signs = new THREE.Group();
  group.add(signs);

  const place = (object, square, y = 0) => object.position.set(FILES.indexOf(square[0]) - 3.5, y, 4.5 - Number(square[1]));
  return {
    group,
    // position: the first field of a FEN string.
    show(position, look = style) {
      style = look;
      shown = position;
      dress(look);
      set.clear();
      position.split('/').forEach((line, row) => {
        let col = 0;
        for (const c of line) {
          if (c >= '1' && c <= '8') { col += Number(c); continue; }
          const color = c === c.toUpperCase() ? 'w' : 'b';
          const piece = build(c.toLowerCase(), color);
          const square = FILES[col] + (8 - row);
          place(piece, square);
          // Black's knight looks the other way. The clear one leans toward the camera, so it is mirrored, not turned.
          if (color === 'b' && c === 'n') style === 'classic' ? (piece.rotation.y = Math.PI) : (piece.scale.x = -1);
          const shadow = piece.getObjectByName('shadow');
          if (shadow) shadow.scale.x *= Math.sign(piece.scale.x);
          piece.traverse((o) => Object.assign(o.userData, { square, type: c.toLowerCase(), color }));
          set.add(piece);
          col++;
        }
      });
    },
    pieces: () => set.children,
    // Builds every material once, ahead of play, so the first move does not stall.
    warm(renderer, scene, camera) {
      this.decorate({ selected: 'a1', check: 'a1', last: ['a1'], dots: ['a1'], rings: ['a1'] });
      renderer.compile(scene, camera);
      this.decorate();
    },
    // Where a piece stands on that square.
    place: (square) => new THREE.Vector3(FILES.indexOf(square[0]) - 3.5, 0, 4.5 - Number(square[1])),
    // { selected, check, last: [squares], dots: [squares], rings: [squares] }
    decorate({ selected = null, check = null, last = [], dots = [], rings = [] } = {}) {
      signs.clear();
      const add = (kind, square) => {
        const [geometry, material, y] = shapesOf[kind];
        const sign = new THREE.Mesh(geometry, material);
        sign.userData = { kind, square };
        sign.renderOrder = kind.startsWith('dot') ? 3 : 1;
        sign.raycast = () => {};
        place(sign, square, y);
        signs.add(sign);
      };
      for (const square of last) add('last', square);
      if (check) add('check', check);
      if (selected) add('selected', selected);
      for (const square of dots) { add('dot', square); add('dotRim', square); }
      for (const square of rings) add('ring', square);
    },
    signs: () => signs.children.map((m) => ({ ...m.userData })),
    // Changes the set without changing the position.
    look(next) { if (next !== style) this.show(shown, next); },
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
