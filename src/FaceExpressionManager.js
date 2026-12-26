// Loads the stickers and shows exactly one of them on the face surface.
// Change = old face fades out, texture is swapped, new face fades in.
import * as THREE from 'three';
import { ExpressionState, FaceAnimator } from './ExpressionState.js';

const FADE_OUT = 90;   // ms
const FADE_IN = 120;   // ms

export class FaceExpressionManager {
  static async load(configUrl, geometry) {
    const config = await (await fetch(configUrl)).json();
    const base = new URL(`${config.folder}/`, new URL(configUrl, location.href));
    const textures = new Map();
    const root = new URL(configUrl, location.href);
    const add = async (key, url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      textures.set(key, withContactShadow(image));
    };
    await Promise.all(Object.entries(config.expressions).flatMap(([name, e]) => {
      const frames = e.blink === false ? ['talk'] : ['blink', 'talk', 'blink_talk'];
      return [add(name, new URL(e.file, base)),
        ...frames.map((f) => add(`${name}/${f}`, new URL(`${f}/${e.file}`, root)))];
    }));
    return new FaceExpressionManager(config, textures, geometry);
  }

  constructor(config, textures, geometry) {
    this.config = config;
    this.textures = textures;
    this.material = new THREE.MeshBasicMaterial({
      map: textures.get(config.default), transparent: true, depthWrite: false, toneMapped: false,
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.renderOrder = 1;
    this.shown = config.default;
    this.listeners = [];
    this.animator = new FaceAnimator();
    this.state = new ExpressionState(config, (name) => this.listeners.forEach((fn) => fn(name)));
  }

  setMood(name) { return this.state.setMood(name); }
  react(name, duration) { return this.state.react(name, duration); }
  reset() { this.state.reset(); }
  talk(ms) { this.animator.talk(ms); }
  stopTalking() { this.animator.stopTalking(); }
  onChange(fn) { this.listeners.push(fn); }

  update(dtMs) {
    const m = this.material;
    const canBlink = this.config.expressions[this.shown].blink !== false;
    const frame = this.animator.update(dtMs, canBlink);
    if (this.shown !== this.state.current) {
      m.opacity = Math.max(0, m.opacity - dtMs / FADE_OUT);
      if (m.opacity === 0) {
        this.shown = this.state.current;
      }
    } else if (m.opacity < 1) {
      m.opacity = Math.min(1, m.opacity + dtMs / FADE_IN);
    }
    // A face without this frame (laughing has no blink) keeps its open version.
    const wanted = frame === 'blink_talk' && !canBlink ? 'talk' : frame;
    m.map = this.textures.get(`${this.shown}/${wanted}`) ?? this.textures.get(this.shown);
  }
}

// Soft shadow under the features so they sit on the brain instead of floating.
// Done in memory; the PNG files are not changed.
function withContactShadow(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const g = canvas.getContext('2d');
  g.shadowColor = 'rgba(70, 0, 20, 0.6)';
  g.shadowBlur = 12;
  g.shadowOffsetY = 4;
  g.drawImage(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
