// Wood for the classic set, drawn in code (no picture files): grain textures, a
// polish, the board with its frame, and the materials.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function texture(width, height, draw) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  draw(canvas.getContext('2d'), width, height);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
let seed = 41;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

// Long wavy streaks of darker and lighter wood over one base colour.
const grain = (base, dark, light, { streaks = 150, strength = 0.3, wave = 3 } = {}) => texture(512, 512, (c, w, h) => {
  c.fillStyle = base;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < streaks; i++) {
    const y = random() * h, a = wave * (0.4 + random()), phase = random() * 7;
    const from = random() * w, run = w * (0.35 + random() * 0.65);   // streaks start and fade, as in real wood
    c.strokeStyle = random() < 0.68 ? dark : light;
    c.globalAlpha = strength * (0.3 + random() * 0.7);
    c.lineWidth = random() < 0.12 ? 4 + random() * 9 : 0.7 + random() * 2.2;
    for (const shift of [-h, 0, h]) {                        // so the picture repeats without a seam
      for (const wrap of [-w, 0]) {
        c.beginPath();
        for (let s = 0; s <= run; s += 16) {
          const x = from + wrap + s, t = (x / w) * Math.PI * 2;
          c.lineTo(x, y + shift + a * Math.sin(t + phase) + a * 0.3 * Math.sin(t * 3 + phase * 2));
        }
        c.stroke();
      }
    }
  }
});

export function createWood() {
  // Phong: a sharp highlight for the polish, at about half the drawing cost of reflective materials.
  const polish = (map, shininess, specular, extra = {}) => new THREE.MeshPhongMaterial({ map, shininess, specular, ...extra });

  // Extra light worked into a piece's material:
  //   rim   a warm line where the surface turns away    top   a sheen on surfaces that face up
  //   low, high   darker at the foot, lighter at the head, so the head stands out from the body
  const carved = (material, key, { rim, rimStrength, top, topStrength, low, high }) => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.rimColor = { value: new THREE.Color(rim) };
      shader.uniforms.topColor = { value: new THREE.Color(top) };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vHeight;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeight = position.y;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 rimColor;\nuniform vec3 topColor;\nvarying float vHeight;')
        .replace('#include <opaque_fragment>', `float upward = saturate(dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)));
          outgoingLight *= mix(${low.toFixed(2)}, ${high.toFixed(2)}, smoothstep(0.1, 1.2, vHeight));
          outgoingLight += topColor * pow(upward, 6.0) * ${topStrength.toFixed(2)} * smoothstep(0.2, 0.9, vHeight);
          outgoingLight = mix(outgoingLight, rimColor, pow(1.0 - saturate(dot(normal, geometryViewDir)), 2.4) * ${rimStrength.toFixed(2)});
          #include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => key;
    return material;
  };
  const skins = {
    w: carved(polish(grain('#f0deb4', '#b58a52', '#fff6dc', { streaks: 70, strength: 0.3 }), 45, '#5a5040', { vertexColors: true }),
      'ivory', { rim: '#6d4620', rimStrength: 0.75, top: '#fff4d8', topStrength: 0.08, low: 0.9, high: 1.04 }),
    b: carved(polish(grain('#341608', '#100500', '#5e2e18', { streaks: 90, strength: 0.55 }), 38, '#8a5c38', { vertexColors: true }),
      'walnut', { rim: '#f0ac62', rimStrength: 0.8, top: '#c9803f', topStrength: 0.3, low: 0.75, high: 1.5 }),
  };

  // A fine amber edge round each dark piece, so its shape holds on a dark square:
  // the same mesh, slightly swollen, showing only its far side.
  const edge = new THREE.MeshBasicMaterial({ color: '#e7ab62', side: THREE.BackSide });
  edge.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * 0.024;');
  };
  edge.customProgramCacheKey = () => 'edge';

  // ---- the board: built in square units, its playing surface at y = 0 ----
  const squares = {
    light: polish(grain('#ebd5a8', '#bd935b', '#f8e9c6', { streaks: 120, strength: 0.32 }), 60, '#2e2a22'),
    dark: polish(grain('#704526', '#3a1d0b', '#97653c', { streaks: 160, strength: 0.5 }), 60, '#2a2018', { emissive: '#332b2a' }),
  };
  const frameSkin = polish(grain('#6b3818', '#2c1204', '#a56a35', { streaks: 170, strength: 0.6 }), 55, '#7a5434', { emissive: '#3c302c' });
  const brass = new THREE.MeshPhongMaterial({ color: '#d9a94e', specular: '#fff2c8', shininess: 80, emissive: '#3a2708' });

  // Brightness matched by measurement to the approved board and ivory.
  skins.w.color.setScalar(1.22);
  squares.light.color.setScalar(1.16);

  function board(rim) {
    const group = new THREE.Group();
    // Parts of one material are joined, so the whole board is four draws instead of 72.
    const add = (parts, material) => group.add(new THREE.Mesh(mergeGeometries(parts), material));
    const slab = new THREE.BoxGeometry(1, 0.06, 1);
    const tiles = { light: [], dark: [] };
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const g = slab.clone();
        const uv = g.attributes.uv, du = random(), dv = random();      // every square its own cut of the wood
        for (let i = 0; i < uv.count; i++) uv.setXY(i, du + uv.getX(i) * 0.3, dv + uv.getY(i) * 0.3);
        tiles[(row + col) % 2 ? 'dark' : 'light'].push(g.translate(col - 3.5, -0.03, row - 3.5));
      }
    }
    add(tiles.light, squares.light);
    add(tiles.dark, squares.dark);
    // Four mitred rails with a rounded outer edge, and a brass line where they meet the squares.
    const inner = 4, outer = 4 + rim, bevel = 0.028;
    const rails = [], lines = [];
    for (let side = 0; side < 4; side++) {
      const shape = new THREE.Shape([[-inner, inner], [inner, inner], [outer - bevel, outer - bevel], [-outer + bevel, outer - bevel]]
        .map(([x, y]) => new THREE.Vector2(x, y)));
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: true, bevelSize: bevel, bevelThickness: 0.035, bevelSegments: 3, bevelOffset: 0 });
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.14, uv.getY(i) * 0.9);
      rails.push(g.rotateX(Math.PI / 2).translate(0, -0.012, 0).rotateY((side * Math.PI) / 2));
      lines.push(new THREE.BoxGeometry(inner * 2 + 0.09, 0.02, 0.04).translate(0, 0.012, inner + 0.028).rotateY((side * Math.PI) / 2));
    }
    add(rails, frameSkin);
    add(lines, brass);
    // The board's own shadow on the table.
    const blur = texture(128, 128, (c, w, h) => {
      c.filter = 'blur(7px)';
      c.fillStyle = '#000';
      c.fillRect(14, 14, w - 28, h - 28);
    });
    const under = new THREE.Mesh(new THREE.PlaneGeometry(outer * 2.3, outer * 2.3),
      new THREE.MeshBasicMaterial({ map: blur, transparent: true, opacity: 0.45, depthWrite: false }));
    under.rotation.x = -Math.PI / 2;
    under.position.set(-0.12, -0.33, 0.1);
    group.add(under);
    return group;
  }

  // A piece's shadow, painted: dark where it stands, trailing away from the sun
  // (back and to the left). No shadow pass, so it costs almost nothing.
  const cast = texture(128, 128, (c) => {
    const spot = (x, y, r, a) => {
      const g = c.createRadialGradient(x, y, r * 0.25, x, y, r);
      g.addColorStop(0, `rgba(20,8,0,${a})`); g.addColorStop(1, 'rgba(20,8,0,0)');
      c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    };
    for (let i = 6; i >= 1; i--) spot(64 - i * 4, 64 - i * 4.6, 27 - i, 0.15);
    spot(64, 64, 33, 0.62);
  });
  const ground = new THREE.MeshBasicMaterial({ map: cast, transparent: true, depthWrite: false });
  const sheet = new THREE.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2);   // the spot is about one square wide

  return { skins, edge, board, ground, sheet };
}
