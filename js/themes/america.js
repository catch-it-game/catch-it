// עולם אמריקה (מצב אנגלית): חמישה אזורים שמתחלפים בריצה.
// שדרות הכוכבים → גבעות הוליווד → טיימס סקוור → גשר שער הזהב → פסל החירות.
// בלי לוגואים ושמות מותגים: שלטי ניאון גנריים בלבד.
import * as THREE from 'three';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { mat, mesh, put, rbox, canvasTex, CYL, BOX, PLANE, SPH, CONE, FONT } from '../models.js';
import { SEG, mergeStatic } from '../world.js';
import { getFont } from '../letters.js';

const ZONE_LEN = 640;
const ZONES = [
  {
    id: 'walk', price: 0, icon: '⭐', name: 'שדרות הכוכבים בהוליווד', en: 'WALK OF FAME', sign: '#ff5fa2',
    sky: ['#2a1b5e', '#b54b85', '#f2a072'],
    env: { fog: 0xf2a072, near: 45, far: 190, hemi: [0xffe1c0, 0x6a4a5a, 1.0], sun: [0xffc48a, 2.3], fill: [0xff9a5a, 10], exposure: 1.05 },
  },
  {
    id: 'hills', price: 300, icon: '🎬', name: 'שלט HOLLYWOOD בגבעות', en: 'HOLLYWOOD HILLS', sign: '#ffd166',
    sky: ['#2f6fc9', '#7fb3e6', '#dbe8f0'],
    env: { fog: 0xdbe8f0, near: 55, far: 210, hemi: [0xdfefff, 0x6b5a3a, 1.05], sun: [0xfff2d6, 2.7], fill: [0xffffff, 4], exposure: 1.0 },
  },
  {
    id: 'nyc', price: 700, icon: '🌃', name: 'ניו יורק — טיימס סקוור', en: 'TIMES SQUARE', sign: '#4cc9f0',
    sky: ['#04030d', '#140f2e', '#241c45'],
    env: { fog: 0x241c45, near: 40, far: 175, hemi: [0x8a90ff, 0x201828, 0.75], sun: [0x9aa8ff, 0.8], fill: [0xff6ad5, 16], exposure: 1.1 },
  },
  {
    id: 'golden', price: 1200, icon: '🌉', name: 'גשר שער הזהב בערפל', en: 'GOLDEN GATE', sign: '#ff7b3a',
    sky: ['#97a8b6', '#bcc7cf', '#ccd5db'],
    env: { fog: 0xccd5db, near: 16, far: 115, hemi: [0xe8eef2, 0x5a6066, 1.15], sun: [0xfff6ea, 1.3], fill: [0xffffff, 4], exposure: 1.0 },
  },
  {
    id: 'liberty', price: 1800, icon: '🗽', name: 'פסל החירות', en: 'LIBERTY ISLAND', sign: '#3ddc97',
    sky: ['#1f6fd0', '#79b6ea', '#c3e2f6'],
    env: { fog: 0xc3e2f6, near: 60, far: 215, hemi: [0xe6f4ff, 0x5a7a4a, 1.05], sun: [0xfff1d8, 2.6], fill: [0xffffff, 4], exposure: 1.0 },
  },
];

// ---------- עזרים ----------
const hsh = (a, b = 0) => { const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x); };
const repTex = (key, w, h, rx, ry, draw) => {
  const t = canvasTex(w, h, draw, key);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
};
function noise(ctx, w, h, n, a) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * a})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
}
function starPath(ctx, cx, cy, R, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r : R;
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
}
// כביש ברוחב 15: קווי נתיב מקווקווים ב-±1.2, קווי שוליים ב-±4.4, ומעבר להם שוליים
function roadTex(key, asphalt, shoulder, lines = '#f2f2f2') {
  return repTex(key, 512, 512, 1, 1, (ctx, w, h) => {
    const X = (x) => w * (0.5 + x / 15);
    ctx.fillStyle = shoulder; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = asphalt; ctx.fillRect(X(-4.6), 0, X(4.6) - X(-4.6), h);
    noise(ctx, w, h, 5000, 0.07);
    ctx.fillStyle = lines;
    for (const x of [-4.4, 4.4]) ctx.fillRect(X(x) - 3, 0, 6, h);
    for (const x of [-1.2, 1.2]) for (const v of [0, 0.5]) ctx.fillRect(X(x) - 3, v * h + h * 0.06, 6, h * 0.22);
  });
}
const T = {};
function tex() {
  if (T.ok) return T;
  T.ok = true;
  T.stars = repTex('am-stars', 256, 256, 6, 6.4, (ctx, w, h) => {
    ctx.fillStyle = '#3a2b30'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d99c9a'; ctx.fillRect(10, 10, w - 20, h - 20);
    noise(ctx, w, h, 1500, 0.08);
    starPath(ctx, w / 2, h / 2 - 6, 92, 38);
    ctx.fillStyle = '#f6b7b5'; ctx.fill();
    ctx.lineWidth = 7; ctx.strokeStyle = '#d8a93b'; ctx.stroke();
    ctx.beginPath(); ctx.arc(w / 2, h / 2 - 2, 18, 0, Math.PI * 2); ctx.fillStyle = '#d8a93b'; ctx.fill();
  });
  T.concrete = repTex('am-concrete', 256, 256, 2, 4, (ctx, w, h) => {
    ctx.fillStyle = '#b9b5ad'; ctx.fillRect(0, 0, w, h); noise(ctx, w, h, 2500, 0.06);
    ctx.strokeStyle = 'rgba(70,60,50,.35)'; ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, w, h); ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
  });
  T.hillRoad = roadTex('am-hillroad', '#45474d', '#a88f6a');
  T.cityRoad = roadTex('am-cityroad', '#2e3036', '#2e3036');
  T.deck = roadTex('am-deck', '#4a4c52', '#4a4c52');
  T.grass = repTex('am-grass', 256, 256, 6, 4, (ctx, w, h) => { ctx.fillStyle = '#5f9a45'; ctx.fillRect(0, 0, w, h); noise(ctx, w, h, 6000, 0.1); });
  T.dry = repTex('am-dry', 256, 256, 8, 3, (ctx, w, h) => {
    ctx.fillStyle = '#9a8a58'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { ctx.fillStyle = `rgba(${60 + Math.random() * 40},${90 + Math.random() * 40},${40},${0.3})`; ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, 3 + Math.random() * 8, 0, 7); ctx.fill(); }
    noise(ctx, w, h, 3000, 0.08);
  });
  T.pavers = repTex('am-pavers', 256, 256, 5, 6, (ctx, w, h) => {
    ctx.fillStyle = '#8f7f6a'; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
      ctx.fillStyle = `hsl(32, 28%, ${62 + Math.random() * 10}%)`;
      ctx.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28);
    }
    noise(ctx, w, h, 1500, 0.06);
  });
  T.water = repTex('am-water', 256, 256, 30, 30, (ctx, w, h) => {
    ctx.fillStyle = '#2b6d96'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(Math.random() * w, Math.random() * h, 10 + Math.random() * 30, 2); }
  });
  T.win = [0, 1, 2].map((v) => canvasTex(128, 256, (ctx, w, h) => {
    ctx.fillStyle = ['#2a2d3e', '#3a3346', '#24343c'][v]; ctx.fillRect(0, 0, w, h);
    for (let r = 0; r < 16; r++) for (let c = 0; c < 6; c++) {
      const lit = Math.random() < 0.5;
      ctx.fillStyle = lit ? ['#ffd98a', '#fff3c4', '#9fd8ff'][(r + c + v) % 3] : '#10121b';
      ctx.fillRect(c * 21 + 4, r * 16 + 4, 14, 9);
    }
  }, 'am-win' + v));
  T.flag = canvasTex(192, 100, (ctx, w, h) => {
    for (let i = 0; i < 13; i++) { ctx.fillStyle = i % 2 ? '#ffffff' : '#c8102e'; ctx.fillRect(0, (i * h) / 13, w, h / 13 + 1); }
    ctx.fillStyle = '#1d2f6f'; ctx.fillRect(0, 0, w * 0.42, h * (7 / 13));
    ctx.fillStyle = '#fff';
    for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) ctx.fillRect(6 + c * 13, 5 + r * 10, 3, 3);
  }, 'am-flag');
  return T;
}

// שלט ניאון: טקסט זוהר על רקע כהה (MeshBasic, לא מושפע מתאורה)
const NEON = new Map();
function neonMat(text, color, w = 512, h = 160) {
  const key = text + color + w + h;
  if (!NEON.has(key)) {
    const t = canvasTex(w, h, (ctx) => {
      ctx.fillStyle = '#0d0716'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = color; ctx.lineWidth = 6; ctx.shadowColor = color; ctx.shadowBlur = 18;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      let size = h * 0.55;
      ctx.font = `800 ${size}px ${FONT}`;
      while (ctx.measureText(text).width > w - 50 && size > 14) { size -= 2; ctx.font = `800 ${size}px ${FONT}`; }
      ctx.shadowBlur = 26; ctx.fillStyle = color; ctx.fillText(text, w / 2, h / 2 + 2);
      ctx.shadowBlur = 6; ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.85; ctx.fillText(text, w / 2, h / 2 + 2);
    }, 'neon' + key);
    NEON.set(key, new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
  }
  return NEON.get(key);
}
const NEON_COLORS = ['#ff5fa2', '#4cc9f0', '#ffd166', '#3ddc97', '#c77dff', '#ff7b3a'];
const SHOP_WORDS = ['MOVIES', 'DINER', 'OPEN', 'HOTEL', 'CAFE', 'PIZZA', 'BOOKS', 'TICKETS', 'STARS', 'LIVE SHOW', 'BURGERS', 'THEATER', 'ARCADE', 'RECORDS', 'DONUTS', 'SODA'];
const CITY_WORDS = ['BROADWAY', 'SHOW TONIGHT', 'BIG SALE', 'NEWS', 'LEARN ENGLISH', 'WORD OF THE DAY', 'NEW YORK', 'DANCE', 'MUSICAL', 'COMEDY', 'JAZZ', 'GAME NIGHT'];

let MATS;
const M = () => {
  const t = tex();
  const std = (map, o = {}) => new THREE.MeshStandardMaterial({ map, roughness: 0.85, ...o });
  return {
    stars: std(t.stars, { roughness: 0.4 }),
    concrete: std(t.concrete),
    hillRoad: std(t.hillRoad),
    cityRoad: std(t.cityRoad, { roughness: 0.6 }),
    deck: std(t.deck),
    grass: std(t.grass),
    dry: std(t.dry),
    pavers: std(t.pavers, { roughness: 0.7 }),
    water: std(t.water, { roughness: 0.15, metalness: 0.2, color: 0x9fc7e0 }),
    flag: new THREE.MeshStandardMaterial({ map: t.flag, side: THREE.DoubleSide, roughness: 0.8 }),
    win: t.win.map((map) => new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.7 })),
    roof: mat(0x1b1c26, { roughness: 0.9 }),
    glass: mat(0x1c2a44, { roughness: 0.15, metalness: 0.4 }),
    metal: mat(0x50545c, { roughness: 0.4, metalness: 0.6 }),
    darkMetal: mat(0x2a2c33, { roughness: 0.5, metalness: 0.5 }),
    bulb: new THREE.MeshStandardMaterial({ color: 0xfff3d0, emissive: 0xffe0a0, emissiveIntensity: 2.5 }),
    trunk: mat(0x8a6a48, { roughness: 0.9 }),
    palm: mat(0x3f8a3a, { roughness: 0.8, flatShading: true }),
    bush: mat(0x6b8a3e, { roughness: 0.9, flatShading: true }),
    tree: mat(0x3f7f3a, { roughness: 0.9, flatShading: true }),
    rock: mat(0x9a8468, { roughness: 0.95, flatShading: true }),
    orange: mat(0xc0362c, { roughness: 0.55, metalness: 0.15 }),
    granite: mat(0xa8a39a, { roughness: 0.7 }),
    taxi: mat(0xf7c51e, { roughness: 0.35, metalness: 0.2 }),
    tire: mat(0x16161a, { roughness: 0.8 }),
    wood: mat(0x8a5a33, { roughness: 0.7 }),
    awning: [0xc8102e, 0x2a6fdb, 0x2e9e6a, 0xf2a93b].map((c) => mat(c, { roughness: 0.7 })),
    facade: [0xe9c9a3, 0xd9a7b0, 0xc6d3c0, 0xe8d6b0, 0xb9c6dd].map((c) => mat(c, { roughness: 0.85 })),
  };
};

function floor(g, material, w, x = 0, y = 0) {
  const p = new THREE.Mesh(PLANE, material);
  p.rotation.x = -Math.PI / 2;
  p.scale.set(w, SEG, 1);
  p.position.set(x, y, -SEG / 2);
  p.receiveShadow = true;
  g.add(p);
  return p;
}
function face(g, material, x, y, z, w, h, side) {
  const p = put(g, mesh(PLANE, material, false), x, y, z, w, h, 1);
  p.rotation.y = -side * Math.PI / 2; // פונה אל הכביש
  return p;
}

// ---------- אביזרי רחוב ----------
function palm(g, x, z, seed) {
  const m = MATS;
  const h = 7 + hsh(seed) * 3, lean = (hsh(seed, 1) - 0.5) * 0.25;
  const parts = 6;
  for (let k = 0; k < parts; k++) {
    const y0 = (k * h) / parts;
    put(g, mesh(CYL, m.trunk), x + lean * y0, y0 + h / parts / 2, z, 0.22 - k * 0.015, h / parts + 0.05, 0.22 - k * 0.015);
  }
  const tx = x + lean * h, ty = h;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const fr = put(g, mesh(SPH, m.palm), tx + Math.cos(a) * 1.3, ty - 0.25, z + Math.sin(a) * 1.3, 1.6, 0.12, 0.42);
    fr.rotation.y = -a;
    fr.rotation.z = -0.35;
  }
  put(g, mesh(SPH, m.trunk), tx, ty, z, 0.35);
}
function lamp(g, x, z, tall = 5.2, color = 0x2a2c33) {
  const m = MATS;
  put(g, mesh(CYL, mat(color, { roughness: 0.5, metalness: 0.5 })), x, tall / 2, z, 0.09, tall, 0.09);
  const s = Math.sign(x);
  const arm = put(g, mesh(CYL, mat(color, { roughness: 0.5, metalness: 0.5 })), x - s * 0.6, tall, z, 0.05, 1.2, 0.05);
  arm.rotation.z = Math.PI / 2;
  put(g, mesh(SPH, m.bulb, false), x - s * 1.15, tall - 0.18, z, 0.22);
}
function taxi(g, x, z) {
  const m = MATS;
  put(g, mesh(rbox(1.8, 0.62, 4.1, 0.2), m.taxi), x, 0.62, z);
  put(g, mesh(rbox(1.6, 0.55, 2.1, 0.2), m.taxi), x, 1.18, z + 0.2);
  put(g, mesh(rbox(1.62, 0.4, 1.9, 0.12), m.glass, false), x, 1.2, z + 0.2);
  put(g, mesh(rbox(0.7, 0.2, 0.3, 0.05), mat(0xfff6d0, { emissive: 0xffe08a, emissiveIntensity: 0.8 }), false), x, 1.55, z + 0.2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const w = put(g, mesh(CYL, m.tire, false), x + sx * 0.86, 0.33, z + sz * 1.3, 0.33, 0.26, 0.33);
    w.rotation.z = Math.PI / 2;
  }
}
function bush(g, x, y, z, s, material = MATS.bush) { put(g, mesh(SPH, material), x, y + s * 0.5, z, s, s * 0.75, s); }
function tree(g, x, z, s = 1) {
  put(g, mesh(CYL, MATS.trunk), x, 1.2 * s, z, 0.2 * s, 2.4 * s, 0.2 * s);
  put(g, mesh(SPH, MATS.tree), x, 3.2 * s, z, 1.6 * s, 1.4 * s, 1.6 * s);
  put(g, mesh(SPH, MATS.tree), x + 0.6 * s, 2.7 * s, z + 0.4, 1.0 * s);
}

// ---------- אזורים ----------
function buildWalk(g, i) {
  const m = MATS;
  floor(g, m.stars, 15);
  for (const s of [-1, 1]) {
    floor(g, m.concrete, 3.6, s * 9.3, 0.02);
    put(g, mesh(BOX, m.granite, false), s * 7.55, 0.08, -SEG / 2, 0.2, 0.16, SEG).receiveShadow = true;
    // חנויות נמוכות עם סוכך ושלט ניאון
    const k = Math.floor(hsh(i, s) * 1000);
    const h = 6.5 + (k % 4) * 1.4;
    put(g, mesh(BOX, m.facade[k % m.facade.length], false), s * 15, h / 2, -SEG / 2, 8, h, SEG - 0.3).receiveShadow = true;
    put(g, mesh(BOX, m.roof, false), s * 15, h + 0.15, -SEG / 2, 8.2, 0.3, SEG - 0.1);
    face(g, m.glass, s * 10.98, 1.5, -SEG / 2, SEG * 0.7, 2.4, s);
    const aw = put(g, mesh(BOX, m.awning[k % m.awning.length]), s * 10.4, 3.15, -SEG / 2, 1.3, 0.1, SEG * 0.72);
    aw.rotation.z = s * 0.35;
    face(g, neonMat(SHOP_WORDS[k % SHOP_WORDS.length], NEON_COLORS[k % NEON_COLORS.length]), s * 10.96, 4.7, -SEG / 2, 5.4, 1.6, s);
    if ((i + (s > 0 ? 1 : 0)) % 2 === 0) palm(g, s * 8.3, -5, i * 2 + s);
    else lamp(g, s * 8.1, -12, 5.2, 0x1d1d24);
  }
}

function buildHills(g, i) {
  const m = MATS;
  floor(g, m.hillRoad, 15);
  for (const s of [-1, 1]) {
    // מדרון עולה משני צדי הכביש
    const sl = put(g, mesh(BOX, m.dry, false), s * 25.6, 5.7, -SEG / 2, 38, 0.5, SEG + 0.05);
    sl.rotation.z = s * 0.32;
    sl.receiveShadow = true;
    // מעקה בטיחות
    for (let z = -2; z > -SEG; z -= 4) put(g, mesh(BOX, m.metal), s * 7.3, 0.45, z, 0.12, 0.9, 0.12);
    put(g, mesh(BOX, m.metal), s * 7.3, 0.78, -SEG / 2, 0.08, 0.28, SEG);
    for (let k = 0; k < 4; k++) {
      const x = s * (9 + hsh(i, k + s * 7) * 12);
      const y = (Math.abs(x) - 7.5) * Math.tan(0.32);
      const z = -hsh(i, k + 3) * SEG;
      if (k === 3 && i % 3 === 0) tree(g, x, z, 1.1);
      else if (k === 2) { put(g, mesh(CONE, m.palm), x, y + 0.5, z, 0.5, 1.2, 0.5); put(g, mesh(CONE, m.palm), x + 0.4, y + 0.35, z, 0.35, 0.8, 0.35); }
      else bush(g, x, y, z, 0.7 + hsh(i, k) * 0.9);
    }
    if (hsh(i, s * 5) < 0.35) put(g, mesh(SPH, m.rock), s * 8.6, 0.3, -hsh(i, 9) * SEG, 0.9, 0.6, 0.8);
  }
  if (i % 6 === 3) {
    // שלט דרך גנרי
    put(g, mesh(CYL, m.metal), 8.2, 1.4, -8, 0.06, 2.8, 0.06);
    face(g, neonMat('SCENIC VIEW', '#3ddc97', 384, 120), 8.15, 2.8, -8, 2.4, 0.75, 1);
  }
}

function buildNyc(g, i) {
  const m = MATS;
  floor(g, m.cityRoad, 15);
  if (i % 6 === 0) for (let k = -6; k <= 6; k += 1.5) put(g, mesh(BOX, mat(0xe8e8e8, { roughness: 0.6 }), false), k, 0.015, -3, 0.9, 0.02, 3).receiveShadow = true;
  for (const s of [-1, 1]) {
    put(g, mesh(BOX, m.concrete, false), s * 9, 0.15, -SEG / 2, 3, 0.3, SEG).receiveShadow = true;
    for (let b = 0; b < 2; b++) {
      const k = Math.floor(hsh(i * 2 + b, s) * 1000);
      const h = 22 + (k % 5) * 7;
      const z = -SEG / 4 - b * (SEG / 2);
      const w = m.win[k % 3];
      put(g, mesh(BOX, w, false), s * 16, h / 2, z, 11, h, SEG / 2 - 0.4); // חומר אחד — כדי שיתאחד עם שאר המקטע
      put(g, mesh(BOX, m.roof, false), s * 16, h + 0.2, z, 11.3, 0.4, SEG / 2 - 0.2);
      // מסך/שלט ענק על הקומות התחתונות
      if ((k + b) % 2 === 0) face(g, neonMat(CITY_WORDS[k % CITY_WORDS.length], NEON_COLORS[(k + b) % NEON_COLORS.length], 512, 300), s * 10.45, 7.5, z, 6.8, 4, s);
      else face(g, neonMat(SHOP_WORDS[k % SHOP_WORDS.length], NEON_COLORS[k % NEON_COLORS.length], 300, 512), s * 10.45, 9, z, 2.4, 4.2, s);
    }
    if ((i + (s > 0 ? 1 : 0)) % 2 === 0) lamp(g, s * 8.2, -6, 6, 0x1d2a1d);
    if (hsh(i, s * 3) < 0.4) taxi(g, s * 6.3, -4 - hsh(i, 4) * 8);
  }
}

// גשר שער הזהב: מגדלים כל 320 יחידות, כבל ראשי בצורת פרבולה ומיתרים אנכיים
const SPAN = 320;
function cableH(z) {
  const u = ((z % SPAN) + SPAN) % SPAN;
  const d = Math.min(u, SPAN - u); // מרחק מאמצע המפתח
  return 7 + 50 * (d / (SPAN / 2)) ** 2;
}
function buildGolden(g, i) {
  const m = MATS;
  floor(g, m.deck, 15);
  const z0 = i * SEG;
  for (const s of [-1, 1]) {
    put(g, mesh(BOX, m.concrete, false), s * 8.3, 0.13, -SEG / 2, 1.6, 0.26, SEG).receiveShadow = true;
    put(g, mesh(BOX, m.orange, false), s * 9.3, -1.0, -SEG / 2, 0.7, 2.2, SEG);
    for (let z = -1; z > -SEG; z -= 2) put(g, mesh(BOX, m.orange), s * 9.15, 0.75, z, 0.12, 1.2, 0.12);
    put(g, mesh(BOX, m.orange), s * 9.15, 1.35, -SEG / 2, 0.16, 0.12, SEG);
    // כבל ראשי
    const h0 = cableH(z0), h1 = cableH(z0 + SEG);
    const len = Math.hypot(SEG, h1 - h0);
    const cab = put(g, mesh(CYL, m.orange, false), s * 9.7, (h0 + h1) / 2, -SEG / 2, 0.35, len, 0.35);
    cab.rotation.x = Math.atan2(-SEG, h1 - h0);
    for (let z = -2; z > -SEG; z -= 4) {
      const hh = cableH(z0 - z);
      put(g, mesh(CYL, m.orange, false), s * 9.7, hh / 2, z, 0.05, hh, 0.05);
    }
    if (i % 3 === 0) lamp(g, s * 8.6, -8, 5.5, 0xc0362c);
  }
  if (z0 % SPAN === SPAN / 2) {
    // מגדל: שתי רגליים וקורות רוחביות מעל הכביש
    for (const s of [-1, 1]) {
      put(g, mesh(BOX, m.orange), s * 10.2, 30, -1.5, 2.4, 62, 2.8);
      for (const y of [12, 30, 48]) put(g, mesh(BOX, m.orange, false), s * 10.2, y, -1.5, 2.8, 1.2, 3.2);
    }
    for (const y of [24, 42, 59]) put(g, mesh(BOX, m.orange, false), 0, y, -1.5, 22, 2.4, 2.4);
  }
}

function buildLiberty(g, i) {
  const m = MATS;
  floor(g, m.pavers, 13);
  for (const s of [-1, 1]) {
    put(g, mesh(BOX, m.granite, false), s * 6.6, 0.15, -SEG / 2, 0.4, 0.3, SEG).receiveShadow = true;
    floor(g, m.grass, 15, s * 14, -0.02);
    floor(g, m.water, 80, s * 61, -0.35);
    if (i % 2 === (s > 0 ? 0 : 1)) tree(g, s * 10, -6 - hsh(i, s) * 4, 0.9 + hsh(i, s + 2) * 0.3);
    else lamp(g, s * 7.3, -10, 4.8, 0x1d2a1d);
    if (hsh(i, s * 11) < 0.3) {
      put(g, mesh(rbox(0.5, 0.1, 2.2, 0.04), m.wood), s * 7.6, 0.5, -4);
      put(g, mesh(rbox(0.1, 0.5, 2.2, 0.04), m.wood), s * 7.85, 0.8, -4);
    }
  }
  if (i % 4 === 1) {
    put(g, mesh(CYL, m.metal), -8.2, 3.5, -12, 0.06, 7, 0.06);
    const f = put(g, mesh(PLANE, m.flag, false), -7.15, 6.3, -12, 2.1, 1.1, 1);
    f.rotation.y = 0.15;
  }
}

const BUILDERS = { walk: buildWalk, hills: buildHills, nyc: buildNyc, golden: buildGolden, liberty: buildLiberty };

function buildPortal(g, zone) {
  const z = ZONES.find((x) => x.id === zone);
  const m = MATS;
  for (const s of [-1, 1]) put(g, mesh(rbox(0.7, 9.6, 0.7, 0.12), m.darkMetal), s * 7.9, 4.8, -1);
  put(g, mesh(BOX, m.darkMetal), 0, 9.5, -1, 16.4, 0.6, 0.6);
  const sign = mesh(PLANE, neonMat(z.en, z.sign, 1024, 200), false);
  put(g, sign, 0, 8.2, -0.65, 11, 2.15, 1);
  for (let k = -7; k <= 7; k += 1) put(g, mesh(SPH, m.bulb, false), k, 9.85, -0.7, 0.12);
}

// ---------- רקע רחוק (נע עם השחקן) ----------
const BG = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, fog: false, ...o });
const BB = (color) => new THREE.MeshBasicMaterial({ color, fog: false });
function skyTex(stops, key) {
  return canvasTex(4, 256, (ctx, w, h) => {
    const gr = ctx.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, stops[0]); gr.addColorStop(0.32, stops[1]); gr.addColorStop(0.5, stops[2]); gr.addColorStop(1, stops[2]);
    ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
  }, 'sky' + key);
}
function hollywoodSign(parent) {
  const f = getFont();
  const white = BG(0xf4f4f0, { roughness: 0.6 });
  if (f) {
    const geo = new TextGeometry('HOLLYWOOD', { font: f, size: 9, depth: 1, curveSegments: 3, bevelEnabled: false });
    geo.computeBoundingBox();
    const b = geo.boundingBox;
    geo.translate(-(b.max.x + b.min.x) / 2, 0, 0);
    const t = new THREE.Mesh(geo, white);
    parent.add(t);
    return t;
  }
  const grp = new THREE.Group();
  for (let k = 0; k < 9; k++) put(grp, new THREE.Mesh(BOX, white), -36 + k * 9, 4.5, 0, 6, 9, 1);
  parent.add(grp);
  return grp;
}
function statue(parent) {
  const st = new THREE.Group();
  const stone = BG(0xbfb29a), copper = BG(0x6fb8a0, { flatShading: true, roughness: 0.7 });
  put(st, new THREE.Mesh(CYL, stone), 0, 2, 0, 22, 4, 22);                   // בסיס המבצר
  put(st, new THREE.Mesh(BOX, stone), 0, 11, 0, 11, 14, 11);                  // כן
  put(st, new THREE.Mesh(BOX, stone), 0, 18.5, 0, 13, 1.5, 13);
  put(st, new THREE.Mesh(new THREE.CylinderGeometry(2.4, 4.4, 17, 10), copper), 0, 27.7, 0);  // גלימה
  put(st, new THREE.Mesh(SPH, copper), 0, 36.5, 0, 2.6, 2.2, 2.2);            // כתפיים
  put(st, new THREE.Mesh(SPH, copper), 0, 39.6, 0.3, 1.6);                    // ראש
  for (let k = 0; k < 7; k++) {
    const a = -Math.PI * 0.75 + (k / 6) * Math.PI * 1.5;
    const sp = put(st, new THREE.Mesh(CONE, copper), Math.sin(a) * 1.7, 41.2 + Math.cos(a) * 0.4, 0.3, 0.35, 2.4, 0.35);
    sp.rotation.z = -a * 0.6;
  }
  const arm = put(st, new THREE.Mesh(CYL, copper), 2.2, 41, 0, 0.7, 9, 0.7);
  arm.rotation.z = -0.22;
  put(st, new THREE.Mesh(CYL, BG(0xc9a24a, { metalness: 0.6, roughness: 0.3 })), 3.3, 46, 0, 0.9, 1.6, 0.9);
  put(st, new THREE.Mesh(CONE, new THREE.MeshBasicMaterial({ color: 0xffb02e, fog: false, toneMapped: false })), 3.3, 47.8, 0, 0.8, 2.2, 0.8);
  const tab = put(st, new THREE.Mesh(BOX, copper), -2.8, 31, 1.4, 1.6, 4, 0.7);
  tab.rotation.z = 0.2;
  parent.add(st);
  return st;
}
const SKYMAT = new Map();
function skyMat(k, color) {
  if (!SKYMAT.has(k)) SKYMAT.set(k, color !== undefined ? BB(color) : new THREE.MeshBasicMaterial({ map: tex().win[k], color: 0x8890b0, fog: false }));
  return SKYMAT.get(k);
}
function skyline(parent, z, count, colorBase, lit) {
  for (let k = 0; k < count; k++) {
    const h = 25 + hsh(k, 3) * 80, w = 8 + hsh(k, 4) * 14;
    const x = -190 + (k / count) * 380 + hsh(k, 5) * 8;
    const mtl = lit ? skyMat(k % 3) : skyMat('c' + colorBase, colorBase);
    put(parent, new THREE.Mesh(BOX, mtl), x, h / 2 - 2, z - hsh(k, 6) * 40, w, h, 8);
  }
}
function brooklyn(parent) {
  const stone = BG(0x8a7a66);
  for (const x of [-45, 45]) {
    for (const s of [-1, 1]) put(parent, new THREE.Mesh(BOX, stone), x + s * 4, 26, 0, 3.5, 52, 5);
    put(parent, new THREE.Mesh(BOX, stone), x, 50, 0, 11.5, 6, 5.5);
    put(parent, new THREE.Mesh(BOX, stone), x, 30, 0, 11.5, 4, 5.5);
    put(parent, new THREE.Mesh(CONE, stone), x, 55, 0, 6, 4, 3);
  }
  put(parent, new THREE.Mesh(BOX, BG(0x4a4440)), 0, 22, 0, 200, 2.5, 6);
  const cable = BB(0x5a5450);
  for (let k = -20; k <= 20; k++) {
    const x = k * 4.5, h = 22 + 31 * (1 - Math.min(1, Math.abs(Math.abs(x) - 45) / 45)) ** 2;
    if (Math.abs(x) < 90) put(parent, new THREE.Mesh(CYL, cable), x, 22 + (h - 22) / 2, 0, 0.18, h - 22, 0.18);
  }
}
function makeBackdrop() {
  const root = new THREE.Group();
  root.name = 'america-backdrop';
  const sky = new THREE.Mesh(new THREE.SphereGeometry(360, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -1;
  root.add(sky);
  const skies = Object.fromEntries(ZONES.map((z) => [z.id, skyTex(z.sky, z.id)]));
  const sub = {};
  for (const z of ZONES) { sub[z.id] = new THREE.Group(); root.add(sub[z.id]); }
  // הוליווד: גבעות סגולות ברקע
  for (let k = 0; k < 6; k++) put(sub.walk, new THREE.Mesh(SPH, BB(k % 2 ? 0x6a4778 : 0x7d5a86)), -160 + k * 65, -8, -300 - (k % 2) * 30, 60, 38 + (k % 3) * 10, 20);
  // גבעות + שלט HOLLYWOOD
  const hill = put(sub.hills, new THREE.Mesh(SPH, BG(0x8c8a5a, { flatShading: true })), 25, -14, -260, 150, 58, 50);
  hill.rotation.y = 0.1;
  for (let k = 0; k < 5; k++) put(sub.hills, new THREE.Mesh(SPH, BG(0x9c9566, { flatShading: true })), -170 + k * 80, -10, -320, 70, 34 + (k % 2) * 12, 30);
  const sign = hollywoodSign(sub.hills);
  sign.position.set(20, 26, -222);
  sign.rotation.set(-0.12, -0.05, 0.02);
  // ניו יורק: קו רקיע מואר וגשר ברוקלין בקצה הרחוב
  skyline(sub.nyc, -300, 34, 0x14122a, true);
  const br = new THREE.Group(); brooklyn(br); br.position.set(0, 0, -250); sub.nyc.add(br);
  // פסל החירות על האי
  const lib = statue(sub.liberty);
  lib.position.set(-62, -2, -240);
  lib.scale.setScalar(1.7);
  lib.rotation.y = 0.5;
  skyline(sub.liberty, -330, 26, 0x9fb5c8, false);
  // איחוד הרקע: כל קבוצה מתאחדת לפי חומר (פחות קריאות ציור)
  root.traverse((o) => { if (o.isGroup && o !== root) mergeStatic(o); });
  root.userData = { sky, skies, sub, current: null };
  return root;
}
function updateBackdrop(root, dist, zone, camera) {
  const u = root.userData;
  root.position.set(0, 0, -dist);
  u.sky.position.set(camera.position.x, 0, camera.position.z + dist);
  if (u.current !== zone) {
    u.current = zone;
    u.sky.material.map = u.skies[zone];
    u.sky.material.needsUpdate = true;
    for (const [k, gr] of Object.entries(u.sub)) gr.visible = k === zone;
  }
}

export const americaTheme = {
  id: 'america',
  zoneLen: ZONE_LEN,
  zones: ZONES,
  env: ZONES[0].env,
  init() { if (!MATS) MATS = M(); },
  buildSegment(g, i, zone) { BUILDERS[zone](g, i); },
  buildPortal,
  makeBackdrop,
  updateBackdrop,
};
