// The chess table in Layout D: camera, the Brain's place beside the board, the
// pieces, the markers and the movements. It decides nothing about the game.
import * as THREE from 'three';
import { createChessBoard, TOP, RIM } from './board3d.js';
import { LAYOUTS } from './layouts.js';
import { readTap } from './tap.js';

const D = LAYOUTS.D;
const GLIDE = 900, SLIDE = 320;
const STEP = 34;     // most a slide may advance in one frame: a slow frame delays it, never makes it jump
const { degToRad, lerp, smoothstep } = THREE.MathUtils;

export function createChessView({ scene, camera, renderer, brain, character, face, shadow, feet, brainScale, brainZ, reducedMotion }) {
  const board = createChessBoard();
  board.show('8/8/8/8/8/8/8/8', D.set);
  board.group.visible = false;
  scene.add(board.group);

  let size = { width: 0, height: 0 };
  let from = null, to = null, now = null, progress = 1, wanted = false, slide = null;

  // ---- camera and Brain ----
  const lensOf = (c) => {
    const m = c.projectionMatrix.elements;
    return [(m[8] - 1) / m[0], (m[8] + 1) / m[0], (m[9] + 1) / m[5], (m[9] - 1) / m[5]];
  };
  const home = () => ({ eye: camera.position.clone(), turn: camera.quaternion.clone(), lens: lensOf(camera), up: 0, yaw: 0, x: 0, z: brainZ, shrink: 0 });
  function seated() {                   // the game's own view, asked from its camera
    camera.userData.resize(size.width, size.height);
    return home();
  }

  function posture(view, pose) {
    const s = 1 - view.shrink;
    character.rotation.set(view.up, view.yaw, 0);
    character.scale.setScalar(brainScale * s);
    character.position.set(0, feet * s * Math.cos(view.up), 0);
    brain.position.set(view.x, (pose?.y ?? 0) * s, view.z + (pose?.z ?? 0) * s);
    brain.rotation.set(pose?.rx ?? 0, pose?.ry ?? 0, pose?.rz ?? 0);
    const sy = pose?.sy ?? 1;
    brain.scale.set(2 - sy, sy, 2 - sy);
    shadow.position.set(view.x, 0.002, view.z + 0.02 * s);
    shadow.scale.setScalar(s);
    brain.updateMatrixWorld(true);
  }

  function outline() {
    const points = [];
    brain.traverse((o) => {
      const at = o.isMesh && o.visible && o.geometry.attributes.position;
      if (!at) return;
      for (let i = 0; i < at.count; i += 7) points.push(new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld));
    });
    return points;
  }

  // The approved D view: the board fills the height and stays in the middle, the
  // small Brain stands beside its far right corner.
  function frame() {
    const pitch = degToRad(D.pitch), square = D.side / 8, half = (8 + RIM * 2) * square / 2, z = -0.5 + half;
    const view = { up: -(pitch - degToRad(20)), yaw: 0, x: 0, z: brainZ - 0.2, shrink: D.shrink };
    posture(view);
    const all = new THREE.Box3().setFromObject(brain);
    board.fit(D.side, z);
    view.x = half + (all.max.x - all.min.x) * 0.44;
    view.z = z - half + 0.12;
    view.yaw = -Math.atan2(view.x, z + 2.8 * Math.cos(pitch) - view.z);
    posture(view);

    const points = [];
    for (const x of [-half, half]) for (const dz of [-half, half]) points.push(new THREE.Vector3(x, TOP, z + dz));
    for (const x of [-3.5, 3.5]) points.push(new THREE.Vector3(x * square, TOP + 1.3 * square, z - 3.5 * square));
    points.push(...outline(), new THREE.Vector3(0, TOP + 1.75 * square, z - 3.85 * square));

    const focus = new THREE.Vector3(0, 0.1, z - D.side * 0.2);
    const probe = new THREE.PerspectiveCamera();
    probe.position.set(0, Math.sin(pitch), Math.cos(pitch)).multiplyScalar(2.8).add(focus);
    probe.lookAt(focus);
    probe.updateMatrixWorld(true);
    const seen = points.map((p) => p.clone().applyMatrix4(probe.matrixWorldInverse)).map((p) => ({ x: p.x / -p.z, y: p.y / -p.z }));
    const xs = seen.map((p) => p.x), ys = seen.map((p) => p.y);
    const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
    const { width, height } = size;
    const k = Math.min((width - 112) / (2 * Math.max(-Math.min(...xs), Math.max(...xs))), (height - 6) / (y1 - y0));
    const cx = width / 2, cy = height / 2 + k * (y0 + y1) / 2;
    return Object.assign(view, { eye: probe.position.clone(), turn: probe.quaternion.clone(),
      lens: [-cx / k, (width - cx) / k, cy / k, (cy - height) / k] });
  }

  function apply(view, pose) {
    camera.position.copy(view.eye);
    camera.quaternion.copy(view.turn);
    const n = camera.near, [l, r, t, b] = view.lens;
    camera.projectionMatrix.makePerspective(l * n, r * n, t * n, b * n, n, camera.far);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld(true);
    posture(view, pose);
  }

  const between = (a, b, t) => ({
    eye: a.eye.clone().lerp(b.eye, t), turn: a.turn.clone().slerp(b.turn, t), lens: a.lens.map((v, i) => lerp(v, b.lens[i], t)),
    ...Object.fromEntries(['up', 'yaw', 'x', 'z', 'shrink'].map((k) => [k, lerp(a[k], b[k], t)])),
  });

  function glide(target) {
    from = now ?? home();
    to = target;
    progress = reducedMotion ? 1 : 0;
    now = progress === 1 ? to : from;
  }

  const measure = () => ({ width: renderer.domElement.clientWidth, height: renderer.domElement.clientHeight });

  // ---- screen positions ----
  const screenPoint = (col, row) => {
    const v = new THREE.Vector3(col - 4, 0, row - 4).applyMatrix4(board.group.matrixWorld).project(camera);
    return { x: (v.x + 1) / 2 * size.width, y: (1 - v.y) / 2 * size.height };
  };
  const at = (name) => ({ col: 'abcdefgh'.indexOf(name[0]), row: 8 - Number(name[1]) });
  function squareSize(name) {
    const { col, row } = at(name);
    const a = screenPoint(col, row), b = screenPoint(col + 1, row), c = screenPoint(col, row + 1), d = screenPoint(col + 1, row + 1);
    return { width: (b.x - a.x + d.x - c.x) / 2, height: (c.y - a.y + d.y - b.y) / 2 };
  }

  const pieceAt = (square) => board.pieces().find((p) => p.userData.square === square);
  function finishSlide() {
    if (!slide) return;
    const { done, position } = slide;
    slide = null;
    board.show(position);
    done();
  }

  return {
    squareSize,
    centre(name) { const { col, row } = at(name); return screenPoint(col + 0.5, row + 0.5); },
    // Left and right edges of the board on screen, for placing the panel.
    edges() { return size.width ? { left: screenPoint(0, 8).x, right: screenPoint(8, 8).x } : null; },
    get moving() { return progress < 1 || Boolean(slide); },
    get there() { return wanted && progress === 1; },

    enter() {
      wanted = true;
      size = measure();
      board.group.visible = true;
      glide(frame());
      board.warm(renderer, scene, camera);
    },
    leave() {
      if (!wanted) return;
      wanted = false;
      slide = null;
      board.group.visible = false;
      const view = seated();
      apply(now);
      glide(view);
    },

    // What a touch means: a square, a doubtful touch, or the Brain himself.
    pick(ray) {
      const piece = ray.intersectObjects(board.pieces(), true)[0]?.object.userData.square ?? null;
      const point = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -TOP), new THREE.Vector3());
      const local = point && board.group.worldToLocal(point);
      const read = readTap(local && { x: local.x + 4, y: local.z + 4 }, squareSize, piece);
      return { ...read, brain: !read.square && !read.unclear && ray.intersectObject(brain, true).length > 0 };
    },

    show(position) { slide = null; board.show(position); },
    mark(marks) { board.decorate(marks); },

    // Slides the pieces of one move, then shows the resulting position.
    play(events, position, done) {
      const move = events.find((e) => e.type === 'move');
      const steps = [[move.from, move.to], ...(move.rook ? [move.rook] : [])]
        .map(([a, b]) => ({ piece: pieceAt(a), to: b }))
        .filter((s) => s.piece)
        .map((s) => ({ piece: s.piece, start: s.piece.position.clone(), end: board.place(s.to) }));
      const taken = move.capturedOn ? pieceAt(move.capturedOn) : null;
      slide = { steps, taken, base: taken?.scale.clone(), time: 0, position, done };
      if (reducedMotion) finishSlide();
    },

    // Called every frame after the game's own updates, so it has the last word.
    update(ms, pose, running = true) {
      // The camera glides even after the match screen has closed; pieces wait.
      if (!now) return;
      const next = measure();
      if (next.width !== size.width || next.height !== size.height) {
        size = next;
        if (wanted) { now = to = frame(); progress = 1; } else { now = to = seated(); progress = 1; }
      }
      if (progress < 1) {
        progress = Math.min(1, progress + ms / GLIDE);
        now = progress === 1 ? to : between(from, to, smoothstep(progress, 0, 1));
      }
      if (!wanted && progress === 1) {             // home again: hand the camera back
        camera.userData.resize(size.width, size.height);
        shadow.scale.setScalar(1);
        shadow.position.x = 0;
        character.rotation.y = 0;
        now = null;
        return;
      }
      apply(now, pose);
      if (slide) {
        if (running) slide.time += Math.min(ms, STEP);
        const t = Math.min(1, slide.time / SLIDE), e = smoothstep(t, 0, 1);
        for (const s of slide.steps) {
          s.piece.position.lerpVectors(s.start, s.end, e);
          const lift = Math.sin(Math.PI * e) * 0.45;
          s.piece.position.y += lift;
          const shadow = s.piece.getObjectByName?.('shadow');
          if (shadow) shadow.position.y = 0.004 - lift;            // it stays on the board
        }
        slide.taken?.scale.copy(slide.base).multiplyScalar(Math.max(0.001, 1 - e));
        if (t === 1) finishSlide();
      }
    },
  };
}
