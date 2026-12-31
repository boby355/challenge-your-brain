// Wood for the classic set, drawn in code (no picture files): grain textures, a
// soft studio reflection for the polish, the board with its frame, and the materials.
import * as THREE from 'three';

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

// What the polish reflects: a warm dim room with two bright windows.
function studio() {
  const t = texture(256, 128, (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#fff6e6'); sky.addColorStop(0.45, '#b9a48a'); sky.addColorStop(1, '#3a2a1c');
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    c.filter = 'blur(5px)';
    c.fillStyle = '#ffffff';
    c.fillRect(30, 18, 46, 26);
    c.fillRect(160, 30, 30, 20);
  });
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

export function createWood() {
  const envMap = studio();
  const polish = (map, roughness, shine, extra = {}) => new THREE.MeshStandardMaterial({ map, roughness, envMap, envMapIntensity: shine, ...extra });

  // A thin line of light round the outline, so a piece never melts into a square of its own colour.
  const rimLight = (material, color, strength) => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.rimColor = { value: new THREE.Color(color) };
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 rimColor;')
        .replace('#include <opaque_fragment>', `outgoingLight = mix(outgoingLight, rimColor, pow(1.0 - saturate(dot(normal, geometryViewDir)), 2.4) * ${strength.toFixed(2)});\n#include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => `rim${color}${strength}`;
    return material;
  };
  const skins = {
    w: rimLight(polish(grain('#f0deb4', '#b58a52', '#fff6dc', { streaks: 70, strength: 0.3 }), 0.3, 0.45, { vertexColors: true }), '#6d4620', 0.75),
    b: rimLight(polish(grain('#43200f', '#170802', '#80472a', { streaks: 90, strength: 0.55 }), 0.22, 0.6, { vertexColors: true }), '#e8a864', 0.7),
  };

  // ---- the board: built in square units, its playing surface at y = 0 ----
  const squares = {
    light: polish(grain('#ebd5a8', '#bd935b', '#f8e9c6', { streaks: 120, strength: 0.32 }), 0.34, 0.22),
    dark: polish(grain('#704526', '#3a1d0b', '#97653c', { streaks: 160, strength: 0.5 }), 0.34, 0.26),
  };
  const frameSkin = polish(grain('#6b3818', '#2c1204', '#a56a35', { streaks: 170, strength: 0.6 }), 0.2, 0.9);
  const brass = new THREE.MeshStandardMaterial({ color: '#f2c56a', metalness: 0.75, roughness: 0.3, envMap });

  function board(rim) {
    const group = new THREE.Group();
    const add = (mesh, receive = true) => { mesh.receiveShadow = receive; group.add(mesh); return mesh; };
    const slab = new THREE.BoxGeometry(1, 0.06, 1);
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const g = slab.clone();
        const uv = g.attributes.uv, du = random(), dv = random();      // every square its own cut of the wood
        for (let i = 0; i < uv.count; i++) uv.setXY(i, du + uv.getX(i) * 0.3, dv + uv.getY(i) * 0.3);
        add(new THREE.Mesh(g, (row + col) % 2 ? squares.dark : squares.light)).position.set(col - 3.5, -0.03, row - 3.5);
      }
    }
    // Four mitred rails with a rounded outer edge, and a brass line where they meet the squares.
    const inner = 4, outer = 4 + rim, bevel = 0.028;
    for (let side = 0; side < 4; side++) {
      const shape = new THREE.Shape([[-inner, inner], [inner, inner], [outer - bevel, outer - bevel], [-outer + bevel, outer - bevel]]
        .map(([x, y]) => new THREE.Vector2(x, y)));
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: true, bevelSize: bevel, bevelThickness: 0.035, bevelSegments: 3, bevelOffset: 0 });
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.14, uv.getY(i) * 0.9);
      add(new THREE.Mesh(g.rotateX(Math.PI / 2).translate(0, -0.012, 0), frameSkin)).rotation.y = (side * Math.PI) / 2;
      const line = new THREE.Mesh(new THREE.BoxGeometry(inner * 2 + 0.09, 0.02, 0.04), brass);
      line.position.set(0, 0.012, inner + 0.028);
      const holder = new THREE.Group();
      holder.rotation.y = (side * Math.PI) / 2;
      holder.add(line);
      group.add(holder);
    }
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

  // The dark pool where a piece touches the board.
  const pool = texture(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 6, 32, 32, 31);
    g.addColorStop(0, 'rgba(20,8,0,0.6)'); g.addColorStop(0.65, 'rgba(20,8,0,0.35)'); g.addColorStop(1, 'rgba(20,8,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  });
  const contact = new THREE.MeshBasicMaterial({ map: pool, transparent: true, depthWrite: false });

  return { skins, board, contact };
}

// Real shadows from the room's own sun. Only the chess pieces cast them and only
// the wooden board receives them, so nothing else in the room changes.
export function chessShadows(renderer, scene) {
  const sun = scene.children.find((o) => o.isDirectionalLight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  if (!sun) return;
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -0.75, right: 0.75, top: 0.75, bottom: -0.75, near: 1, far: 7 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0008;
  sun.shadow.radius = 3;
}
