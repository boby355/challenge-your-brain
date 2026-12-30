// Stage 2 layout and touch preview (?chess-preview). No chess rules: nothing
// moves. It takes over the camera and the Brain's posture while it is open.
import * as THREE from 'three';
import { createChessBoard, TOP, RIM } from './board3d.js';
import { LAYOUTS } from './layouts.js';
import { readTap, squareName } from './tap.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
const MIDDLE = 'r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/PP2BPPP/R1BQ1RK1';
const ROUND = 16;                       // squares asked for in one touch test
const GLIDE = 900;
const { degToRad, lerp, smoothstep } = THREE.MathUtils;

const CSS = `
  body[data-chess] :is(h1, #hint, #gear, #chat-open, #bubble, .card) { display: none; }
  .cp { position: fixed; top: var(--safe-t); bottom: var(--safe-b); display: flex; flex-direction: column; gap: 4px; padding: 4px;
        overflow-y: auto; font-size: .76rem; line-height: 1.4; text-align: center; }
  .cp button { flex: none; min-height: 44px; padding: 2px 6px; font-size: .78rem; line-height: 1.25; }
  .cp p { margin: 0; padding: 3px 5px; border-radius: 10px; background: #eefbffe6; }
  .cp p:empty { display: none; }
  .cp [aria-pressed="true"] { background: #35b7cc; }
  .cp-pair { flex: none; display: grid; grid-template-columns: 1fr 1fr; gap: 3px; }
  #cp-right { right: var(--safe-r); }
  #cp-left { left: var(--safe-l); }
  #cp-layouts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px; }
  #cp-layouts button { padding: 0; font-size: 1rem; }
  #cp-show, #cp-back { position: fixed; width: 48px; height: 48px; padding: 0; border-radius: 50%; }
  #cp-show { right: calc(4px + var(--safe-r)); top: calc(4px + var(--safe-t)); }
  #cp-ask { position: fixed; left: calc(4px + var(--safe-l)); top: calc(4px + var(--safe-t)); margin: 0; padding: 4px 8px; max-width: 120px;
            border-radius: 10px; background: #ffc21a; font-size: .8rem; font-weight: 700; text-align: center; pointer-events: none; }
  #cp-back { width: auto; border-radius: 12px; padding: 0 12px; left: 50%; top: calc(8px + var(--safe-t)); transform: translateX(-50%); }
`;

export function createChessPreview({ scene, camera, renderer, brain, character, face, feet, brainScale, brainZ, reducedMotion }) {
  const board = createChessBoard();
  scene.add(board.group);
  board.show(START);
  document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
  const root = document.createElement('div');
  root.dataset.game = '';
  root.innerHTML = `
    <div class="cp" id="cp-right">
      <div id="cp-layouts">${Object.keys(LAYOUTS).map((k) => `<button data-layout="${k}">${k}</button>`).join('')}</div>
      <p id="cp-name"></p><p id="cp-size"></p>
      <button id="cp-test">اختبار اللمس</button>
      <p id="cp-say" role="status">المس أي مربع.</p>
      <p id="cp-scores"></p>
    </div>
    <div class="cp" id="cp-left">
      <button id="cp-face">غيّر تعبيره</button>
      <button id="cp-position">وضعية منتصف المباراة</button>
      <button id="cp-confirm" aria-pressed="false">تأكيد بلمسة ثانية</button>
      <div class="cp-pair"><button id="cp-full">ملء الشاشة</button><button id="cp-hide">إخفاء اللوحين</button></div>
      <div class="cp-pair"><button id="cp-clear">مسح النتائج</button><button id="cp-exit">خروج</button></div>
    </div>
    <p id="cp-ask" hidden></p>
    <button id="cp-show" hidden aria-label="إظهار اللوحين">☰</button>
    <button id="cp-back" hidden>العودة للمعاينة</button>`;
  document.body.append(root);
  const $ = (id) => root.querySelector(`#cp-${id}`);

  let layout = 'A', hidden = false, open = true, confirm = false, pending = null, test = null, middle = false, mood = 0;
  let size = { width: 0, height: 0 };
  const scores = (() => { try { return JSON.parse(localStorage.getItem('chess-preview')) ?? {}; } catch { return {}; } })();
  const keep = () => { try { localStorage.setItem('chess-preview', JSON.stringify(scores)); } catch { /* private mode */ } };

  // ---- the view: camera pose + lens, and how the Brain holds himself ----
  const home = () => ({ eye: camera.position.clone(), turn: camera.quaternion.clone(), lens: lensOf(camera), up: 0, back: 0, shrink: 0, sink: 0 });
  const lensOf = (c) => {
    const m = c.projectionMatrix.elements;          // edges of the picture at distance 1
    return [(m[8] - 1) / m[0], (m[8] + 1) / m[0], (m[9] + 1) / m[5], (m[9] - 1) / m[5]];
  };
  let from = null, to = null, progress = 1, now = null;

  function posture(view) {
    character.rotation.x = view.up;
    const s = 1 - view.shrink;
    character.scale.setScalar(brainScale * s);
    character.position.set(0, feet * s * Math.cos(view.up) - view.sink, -view.back);
    brain.position.set(0, 0, brainZ);
    brain.rotation.set(0, 0, 0);
    brain.scale.setScalar(1);
    brain.updateMatrixWorld(true);
  }

  // Finds the camera that shows the board as large as possible while keeping the
  // part of the Brain this layout promises.
  function frame() {
    const L = LAYOUTS[layout];
    const pitch = degToRad(L.pitch);
    const view = { up: -(pitch - degToRad(20)), back: 0.2, shrink: L.shrink, sink: L.sink };
    posture(view);
    const all = new THREE.Box3().setFromObject(brain);
    const faceBox = new THREE.Box3().setFromObject(face.mesh);
    const square = L.side / 8;
    // Seated lower, his legs are under the table, so the board can start at his face.
    const front = L.sink ? faceBox.max.z + 0.04 : all.max.z + 0.02;
    const z = front + (8 + RIM * 2) * square / 2;
    board.fit(L.side, z);

    const points = [];
    const half = L.side / 2 + RIM * square;
    for (const x of [-half, half]) for (const dz of [-half, half]) points.push(new THREE.Vector3(x, TOP, z + dz));
    for (const x of [-3.5, 3.5]) points.push(new THREE.Vector3(x * square, TOP + 1.3 * square, z - 3.5 * square));
    const corners = (b) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
      new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z));
    // The face box has a clear margin around the drawn features.
    const grown = faceBox.clone().expandByScalar(L.keep === 'face' ? -0.02 : 0.02);
    points.push(...corners(grown));
    const middleOf = all.getCenter(new THREE.Vector3());
    if (L.keep === 'whole') points.push(new THREE.Vector3(0, all.max.y, middleOf.z),
      new THREE.Vector3(all.min.x, middleOf.y, all.max.z - 0.1), new THREE.Vector3(all.max.x, middleOf.y, all.max.z - 0.1));
    if (L.keep === 'head') points.push(new THREE.Vector3(0, all.max.y, faceBox.min.z));
    const focus = new THREE.Vector3(0, 0.1, z - L.side * 0.2);
    const probe = new THREE.PerspectiveCamera();
    probe.position.set(0, Math.sin(pitch), Math.cos(pitch)).multiplyScalar(2.8).add(focus);
    probe.lookAt(focus);
    probe.updateMatrixWorld(true);
    const seen = points.map((p) => p.clone().applyMatrix4(probe.matrixWorldInverse)).map((p) => ({ x: p.x / -p.z, y: p.y / -p.z }));
    const xs = seen.map((p) => p.x), ys = seen.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];

    const { width, height } = size;
    const side = hidden ? 56 : L.panel(width);
    const k = Math.min((width - side * 2) / (x1 - x0), (height - 6) / (y1 - y0));   // focal length in px
    const cx = width / 2 - k * (x0 + x1) / 2, cy = height / 2 + k * (y0 + y1) / 2;
    Object.assign(view, { eye: probe.position.clone(), turn: probe.quaternion.clone(),
      lens: [-cx / k, (width - cx) / k, cy / k, (cy - height) / k] });
    for (const el of root.querySelectorAll('.cp')) el.style.width = `${L.panel(width)}px`;
    return view;
  }

  function apply(view) {
    camera.position.copy(view.eye);
    camera.quaternion.copy(view.turn);
    const n = camera.near, [l, r, t, b] = view.lens;
    camera.projectionMatrix.makePerspective(l * n, r * n, t * n, b * n, n, camera.far);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld(true);
    posture(view);
  }

  function glideTo(target, instant) {
    from = now ?? home();
    to = target;
    progress = instant || reducedMotion || !now ? 1 : 0;
    now = progress === 1 ? to : from;
  }

  const between = (a, b, t) => ({
    eye: a.eye.clone().lerp(b.eye, t), turn: a.turn.clone().slerp(b.turn, t), lens: a.lens.map((v, i) => lerp(v, b.lens[i], t)),
    up: lerp(a.up, b.up, t), back: lerp(a.back, b.back, t), shrink: lerp(a.shrink, b.shrink, t), sink: lerp(a.sink, b.sink, t),
  });

  // ---- sizes on screen ----
  const screenPoint = (col, row) => {
    const v = new THREE.Vector3(col - 4, 0, row - 4).applyMatrix4(board.group.matrixWorld).project(camera);
    return { x: (v.x + 1) / 2 * size.width, y: (1 - v.y) / 2 * size.height };
  };
  function squareSize(name) {
    const col = 'abcdefgh'.indexOf(name[0]), row = 8 - Number(name[1]);
    const a = screenPoint(col, row), b = screenPoint(col + 1, row), c = screenPoint(col, row + 1), d = screenPoint(col + 1, row + 1);
    return { width: (b.x - a.x + d.x - c.x) / 2, height: (c.y - a.y + d.y - b.y) / 2 };
  }

  function report() {
    const far = squareSize('a8'), near = squareSize('a1');
    $('name').textContent = `${layout}: ${LAYOUTS[layout].name}`;
    $('size').textContent = `المربع (عرض × ارتفاع): البعيد ${Math.round(far.width)}×${Math.round(far.height)}، القريب ${Math.round(near.width)}×${Math.round(near.height)} بكسل`;
    $('scores').innerHTML = Object.entries(scores).map(([k, s]) => `${k}: ${s.right} صح، ${s.wrong} خطأ، ${s.unclear} غير واضحة`).join('<br>');
    for (const b of root.querySelectorAll('[data-layout]')) b.setAttribute('aria-pressed', String(b.dataset.layout === layout));
  }

  function show(instant) {
    size = { width: renderer.domElement.clientWidth, height: renderer.domElement.clientHeight };
    for (const el of root.querySelectorAll('.cp')) el.hidden = !open || hidden;
    $('show').hidden = !open || !hidden;
    $('back').hidden = open;
    board.group.visible = open;
    document.body.toggleAttribute('data-chess', true);   // the game's own buttons stay away
    if (open) glideTo(frame(), instant);
    refresh();
  }
  // Sizes are read once the camera has arrived.
  function refresh() {
    if (progress === 1 && now) { apply(now); report(); }
    $('ask').hidden = !test || !hidden || !open;
  }

  // ---- touch test ----
  const say = (text) => { $('say').textContent = text; $('ask').textContent = text; };
  const clearMarks = () => { board.mark('chosen', null); board.mark('wrong', null); pending = null; };
  function ask() {
    board.mark('target', test.list[test.at]);
    say(`${test.at + 1}/${ROUND}: المس المربع الأصفر`);
  }
  function stopTest(message) {
    test = null;
    board.mark('target', null);
    $('test').textContent = 'اختبار اللمس';
    if (message) say(message);
    refresh();
  }
  function startTest() {
    // Half the squares are on the far three rows, where they are smallest.
    const pick = (rows, n) => {
      const all = rows.flatMap((row) => [0, 1, 2, 3, 4, 5, 6, 7].map((col) => squareName(col, row)));
      return Array.from({ length: n }, () => all.splice(Math.floor(Math.random() * all.length), 1)[0]);
    };
    const list = [...pick([0, 1, 2], ROUND / 2), ...pick([3, 4, 5, 6, 7], ROUND / 2)].sort(() => Math.random() - 0.5);
    test = { list, at: 0, right: 0, wrong: 0, unclear: 0 };
    scores[layout] = { right: 0, wrong: 0, unclear: 0 };
    $('test').textContent = 'إيقاف الاختبار';
    clearMarks();
    ask();
    refresh();
  }

  function chosen(square) {
    if (!test) return say(`اخترت ${square}`);
    const target = test.list[test.at];
    const key = square === target ? 'right' : 'wrong';
    test[key]++;
    scores[layout][key]++;
    if (key === 'wrong') board.mark('wrong', square);
    keep();
    report();
    if (++test.at === ROUND) stopTest(`انتهى ${layout}: ${test.right} صح، ${test.wrong} خطأ، ${test.unclear} غير واضحة`);
    else ask();
  }

  function tap(ray) {
    if (!open || progress < 1) return;
    const piece = ray.intersectObjects(board.pieces(), false)[0]?.object.userData.square ?? null;
    const point = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -TOP), new THREE.Vector3());
    const local = point && board.group.worldToLocal(point);
    const { square, unclear } = readTap(local && { x: local.x + 4, y: local.z + 4 }, squareSize, piece);
    board.mark('wrong', null);
    if (unclear) {
      if (test) { test.unclear++; scores[layout].unclear++; keep(); report(); }
      say(unclear === 'line' ? 'قريبة من الخط. المس وسط المربع.' : 'قطعة طويلة تغطي هنا. المس أسفل المربع أو القطعة.');
      return;
    }
    if (!square) return;
    if (confirm && pending !== square) {
      pending = square;
      board.mark('chosen', square);
      say(`المس ${square} مرة ثانية للتأكيد`);
      return;
    }
    pending = null;
    board.mark('chosen', test ? null : square);
    chosen(square);
  }

  root.addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    if (button.dataset.layout) {
      layout = button.dataset.layout;
      hidden = LAYOUTS[layout].hidden;
      clearMarks();
      stopTest('المس أي مربع.');
      show();
    } else if (button === $('test')) test ? stopTest('توقف الاختبار.') : startTest();
    else if (button === $('face')) {
      const names = Object.keys(face.config.expressions);
      mood = (mood + 1) % names.length;
      face.reset();
      face.setMood(names[mood]);
      say(`التعبير: ${names[mood]}`);
    } else if (button === $('position')) {
      middle = !middle;
      board.show(middle ? MIDDLE : START);
      button.textContent = middle ? 'وضعية البداية' : 'وضعية منتصف المباراة';
    } else if (button === $('confirm')) {
      confirm = !confirm;
      clearMarks();
      button.setAttribute('aria-pressed', String(confirm));
    } else if (button === $('full')) document.getElementById('full-setting').click();
    else if (button === $('hide') || button === $('show')) { hidden = button === $('hide'); show(); }
    else if (button === $('clear')) { for (const k of Object.keys(scores)) delete scores[k]; keep(); report(); }
    else if (button === $('exit')) {
      open = false;
      stopTest();
      clearMarks();
      show();
      glideTo(seated(), false);
    } else if (button === $('back')) { open = true; show(); }
  });

  // The normal seated view, asked from the game's own camera and then taken over.
  function seated() {
    camera.userData.resize(size.width, size.height);
    const view = home();
    apply(now);
    return view;
  }

  let started = false;
  return {
    tap,
    get layout() { return layout; },
    squareSize,
    get target() { return test?.list[test.at] ?? null; },
    centre(name) { return screenPoint('abcdefgh'.indexOf(name[0]) + 0.5, 8.5 - Number(name[1])); },
    showPieces(on) { for (const p of board.pieces()) p.visible = on; },
    // Screen boxes of the Brain's face and of every piece, to check nothing covers him.
    boxes() {
      const rect = (object) => {
        const box = new THREE.Box3().setFromObject(object), out = { l: Infinity, r: -Infinity, t: Infinity, b: -Infinity };
        for (let i = 0; i < 8; i++) {
          const v = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
          const x = (v.x + 1) / 2 * size.width, y = (1 - v.y) / 2 * size.height;
          Object.assign(out, { l: Math.min(out.l, x), r: Math.max(out.r, x), t: Math.min(out.t, y), b: Math.max(out.b, y) });
        }
        return out;
      };
      return { face: rect(face.mesh), brain: rect(brain), board: rect(board.group), pieces: board.pieces().map(rect), size };
    },
    // Called every frame after the game's own updates, so it has the last word.
    update(ms) {
      const width = renderer.domElement.clientWidth, height = renderer.domElement.clientHeight;
      if (!started || width !== size.width || height !== size.height) { started = true; show(true); }
      if (progress < 1) {
        progress = Math.min(1, progress + ms / GLIDE);
        now = between(from, to, smoothstep(progress, 0, 1));
        apply(now);
        if (progress === 1) { now = to; refresh(); }
      } else apply(now);
    },
  };
}
