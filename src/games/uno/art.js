// Our own card faces, drawn in code: no image files and no brand artwork.
// Each colour also has a shape in the corners, so colour is never the only clue.
export const HEX = { r: '#cf2f3f', y: '#e8a900', g: '#178a4c', b: '#173a86' };
export const CARD = { width: 128, height: 192 };
const cache = new Map();

export const faceKey = (card) => (card ? `${card.color ?? ''}${card.value}` : 'back');

export function cardCanvas(card) {
  const key = faceKey(card);
  if (!cache.has(key)) cache.set(key, draw(card));
  return cache.get(key);
}

const urls = new Map();
export function cardURL(card) {
  const key = faceKey(card);
  if (!urls.has(key)) urls.set(key, cardCanvas(card).toDataURL());
  return urls.get(key);
}

const NAMES = { r: 'أحمر', y: 'أصفر', g: 'أخضر', b: 'أزرق' };
const VALUES = { skip: 'تخطي', rev: 'عكس', draw2: 'اسحب اثنتين', wild: 'تغيير اللون', wild4: 'تغيير اللون واسحب أربع' };
export const cardName = (card) => [VALUES[card.value] ?? card.value, card.color ? NAMES[card.color] : ''].join(' ').trim();

function draw(card) {
  const canvas = document.createElement('canvas');
  canvas.width = CARD.width;
  canvas.height = CARD.height;
  const g = canvas.getContext('2d');
  const box = (x, y, w, h, r, fill) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); };
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  box(0, 0, 128, 192, 16, '#ffffff');

  if (!card) {                                   // back: navy and cyan with a brain mark
    box(7, 7, 114, 178, 11, '#0d3b66');
    g.strokeStyle = '#35d0e8';
    g.lineWidth = 6;
    g.lineCap = 'round';
    for (const side of [-1, 1]) {
      g.beginPath();
      for (const [dx, dy, r] of [[14, -22, 17], [24, 2, 18], [13, 25, 16]]) {
        g.moveTo(64 + side * dx + r, 96 + dy);
        g.arc(64 + side * dx, 96 + dy, r, 0, Math.PI * 2);
      }
      g.stroke();
    }
    g.fillStyle = '#0d3b66';
    g.beginPath(); g.ellipse(64, 97, 25, 33, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#35d0e8';
    g.fillRect(61, 58, 6, 78);
    return canvas;
  }

  const quarters = (x, y, r) => Object.values(HEX).forEach((color, i) => {
    g.beginPath(); g.moveTo(x, y);
    g.arc(x, y, r, (i * Math.PI) / 2, ((i + 1) * Math.PI) / 2);
    g.fillStyle = color; g.fill();
  });
  const base = card.color ? HEX[card.color] : '#1d2733';
  box(7, 7, 114, 178, 11, base);
  box(19, 40, 90, 112, 14, '#ffffff');

  const ink = card.color ? (card.color === 'y' ? '#7a5600' : base) : '#1d2733';
  const symbol = (value, x, y, size, color) => {
    g.fillStyle = g.strokeStyle = color;
    g.lineWidth = size * 0.13;
    g.lineCap = 'round';
    if (value === 'skip') {
      g.beginPath(); g.arc(x, y, size * 0.38, 0, Math.PI * 2);
      g.moveTo(x - size * 0.27, y + size * 0.27); g.lineTo(x + size * 0.27, y - size * 0.27);
      g.stroke();
    } else if (value === 'rev') {
      for (const way of [1, -1]) {
        const tip = x + way * size * 0.4, row = y - way * size * 0.17;
        g.beginPath(); g.moveTo(x - way * size * 0.34, row); g.lineTo(x + way * size * 0.18, row); g.stroke();
        g.beginPath(); g.moveTo(tip, row); g.lineTo(x + way * size * 0.12, row - size * 0.2);
        g.lineTo(x + way * size * 0.12, row + size * 0.2); g.fill();
      }
    } else {
      const text = value === 'draw2' ? '+2' : value === 'wild4' ? '+4' : value;
      g.font = `800 ${text.length > 1 ? size * 0.72 : size}px system-ui, sans-serif`;
      g.fillText(text, x, y + size * 0.04);
      if (value === '6' || value === '9') g.fillRect(x - size * 0.22, y + size * 0.42, size * 0.44, size * 0.08);
    }
  };

  if (card.value === 'wild') quarters(64, 96, 38);
  else if (card.value === 'wild4') { quarters(64, 74, 24); symbol('wild4', 64, 124, 66, ink); }
  else symbol(card.value, 64, 96, 82, ink);

  // Corner: the value and, under it, the colour's shape.
  for (const flip of [false, true]) {
    g.save();
    if (flip) { g.translate(128, 192); g.rotate(Math.PI); }
    if (card.value === 'wild') quarters(27, 24, 12);
    else symbol(card.value, 27, 24, 30, '#ffffff');
    if (card.color) {
      g.fillStyle = '#ffffff';
      g.beginPath();
      const x = 101, y = 23;
      if (card.color === 'r') { g.moveTo(x, y - 10); g.lineTo(x + 11, y + 9); g.lineTo(x - 11, y + 9); }
      else if (card.color === 'y') g.arc(x, y, 10, 0, Math.PI * 2);
      else if (card.color === 'g') g.rect(x - 9, y - 9, 18, 18);
      else { g.moveTo(x, y - 12); g.lineTo(x + 10, y); g.lineTo(x, y + 12); g.lineTo(x - 10, y); }
      g.fill();
    }
    g.restore();
  }
  return canvas;
}
