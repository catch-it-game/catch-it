// עולם הכנסת (מצב אזרחות): מקטעי מסדרון ומקטעי מליאה.
import * as THREE from 'three';
import { mat, mesh, put, rbox, canvasTex, textLabel, CYL, BOX, PLANE, SPH, CONE, FONT } from '../models.js';
import { SEG } from '../world.js';

const ZONE_NAMES = { corridor: 'מסדרון הכנסת', plenary: 'אולם המליאה', lobby: 'לובי הכנסת', plaza: 'הרחבה מול הכנסת', gate: 'שער הכניסה' };
const repTex = (key, w, h, rx, ry, draw) => {
  const t = canvasTex(w, h, draw, key);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
};
function noise(ctx, w, h, n, a) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * a})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 3, 2 + Math.random() * 3);
  }
}
const TEX = {};
function tex() {
  if (TEX.stone) return TEX;
  TEX.stone = repTex('stone', 512, 512, 3, 3, (ctx, w, h) => {
    const s = w / 4;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const l = 82 + Math.random() * 6;
      ctx.fillStyle = `hsl(36, 38%, ${l}%)`;
      ctx.fillRect(x * s, y * s, s, s);
    }
    noise(ctx, w, h, 3000, 0.05);
    ctx.strokeStyle = 'rgba(120,95,60,0.35)'; ctx.lineWidth = 3;
    for (let i = 0; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(i * s, 0); ctx.lineTo(i * s, h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i * s); ctx.lineTo(w, i * s); ctx.stroke(); }
  });
  const carpet = (key, base, edge) => repTex(key, 256, 512, 1, 1, (ctx, w, h) => {
    ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
    noise(ctx, w, h, 2500, 0.06);
    ctx.fillStyle = edge;
    ctx.fillRect(8, 0, 10, h); ctx.fillRect(w - 18, 0, 10, h);
    ctx.fillRect(26, 0, 3, h); ctx.fillRect(w - 29, 0, 3, h);
    ctx.globalAlpha = 0.12;
    for (let y = 0; y < h; y += 64) { ctx.beginPath(); ctx.moveTo(w / 2, y + 8); ctx.lineTo(w / 2 + 40, y + 32); ctx.lineTo(w / 2, y + 56); ctx.lineTo(w / 2 - 40, y + 32); ctx.closePath(); ctx.fill(); }
    ctx.globalAlpha = 1;
  });
  TEX.carpet = carpet('carpetRed', '#8e1d2a', '#e2b24a');
  TEX.carpetBlue = carpet('carpetBlue', '#1f3f66', '#e2b24a');
  TEX.wood = repTex('wood', 256, 512, 4, 1, (ctx, w, h) => {
    ctx.fillStyle = '#7a4c2c'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { ctx.strokeStyle = `rgba(${Math.random() < 0.5 ? '40,20,8' : '160,110,70'},${0.1 + Math.random() * 0.2})`; ctx.lineWidth = 1 + Math.random() * 3; const x = Math.random() * w; ctx.beginPath(); ctx.moveTo(x, 0); ctx.bezierCurveTo(x + 8, h * 0.3, x - 8, h * 0.6, x + 4, h); ctx.stroke(); }
    ctx.fillStyle = 'rgba(30,15,5,0.5)'; ctx.fillRect(0, 0, 4, h);
  });
  TEX.plaster = repTex('plaster', 256, 256, 4, 2, (ctx, w, h) => {
    ctx.fillStyle = '#efe2c8'; ctx.fillRect(0, 0, w, h); noise(ctx, w, h, 1800, 0.04);
  });
  TEX.floorLight = repTex('floorLight', 512, 512, 8, 3, (ctx, w, h) => {
    ctx.fillStyle = '#c9a77a'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) { ctx.fillStyle = `hsl(30, 40%, ${52 + Math.random() * 8}%)`; ctx.fillRect(i * 64, 0, 62, h); }
    noise(ctx, w, h, 3000, 0.05);
  });
  TEX.checker = repTex('checker', 512, 512, 4, 4, (ctx, w, h) => {
    const s = w / 4;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { ctx.fillStyle = (x + y) % 2 ? '#d9cdb8' : '#f5efe4'; ctx.fillRect(x * s, y * s, s, s); }
    noise(ctx, w, h, 2500, 0.04);
  });
  TEX.paving = repTex('paving', 512, 512, 6, 4, (ctx, w, h) => {
    const s = w / 8;
    ctx.fillStyle = '#a89878'; ctx.fillRect(0, 0, w, h);   // מילוי בין האבנים
    for (let y = 0; y < 8; y++) for (let x = -1; x < 8; x++) { ctx.fillStyle = `hsl(38, 30%, ${70 + Math.random() * 8}%)`; ctx.fillRect(x * s + ((y % 2) * s) / 2, y * s, s - 3, s - 3); }
    noise(ctx, w, h, 3000, 0.05);
  });
  TEX.lawn = repTex('lawn', 256, 256, 6, 6, (ctx, w, h) => {
    ctx.fillStyle = '#5c9a43'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2500; i++) { ctx.fillStyle = `hsl(${95 + Math.random() * 20}, 45%, ${30 + Math.random() * 18}%)`; ctx.fillRect(Math.random() * w, Math.random() * h, 2, 4); }
  });
  TEX.asphalt = repTex('asphalt', 256, 512, 1, 1, (ctx, w, h) => {
    ctx.fillStyle = '#4a4a4f'; ctx.fillRect(0, 0, w, h); noise(ctx, w, h, 4000, 0.1);
    ctx.fillStyle = '#f2f2f2'; ctx.fillRect(6, 0, 6, h); ctx.fillRect(w - 12, 0, 6, h);
  });
  return TEX;
}
// דגל ישראל (מצויר) — לרחבה ולשער
function flagTex() {
  return canvasTex(300, 220, (ctx, w, h) => {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1b4fb8'; ctx.fillRect(0, 22, w, 32); ctx.fillRect(0, h - 54, w, 32);
    ctx.strokeStyle = '#1b4fb8'; ctx.lineWidth = 9;
    const cx = w / 2, cy = h / 2, r = 42;
    for (const a0 of [-Math.PI / 2, Math.PI / 2]) {
      ctx.beginPath();
      for (let k = 0; k < 3; k++) { const a = a0 + (k * 2 * Math.PI) / 3; ctx[k ? 'lineTo' : 'moveTo'](cx + r * Math.cos(a), cy + r * Math.sin(a)); }
      ctx.closePath(); ctx.stroke();
    }
  }, 'flagIL');
}
const PAINT_COLORS = [['#e85d3f', '#f2b134', '#2f8f83', '#2b4ba8'], ['#7b3fa0', '#f06aa0', '#f2c94c', '#3ea6ff'], ['#2f8f83', '#f4e3b5', '#c0182c', '#1d3557'], ['#f2994a', '#5b6fd6', '#58b85c', '#fff1bd']];
function painting(i) {
  return canvasTex(320, 220, (ctx, w, h) => {
    const cs = PAINT_COLORS[i];
    ctx.fillStyle = '#f4ead6'; ctx.fillRect(0, 0, w, h);
    for (let k = 0; k < 16; k++) {
      ctx.fillStyle = cs[k % cs.length]; ctx.globalAlpha = 0.75;
      if (k % 2) { ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, 15 + Math.random() * 45, 0, Math.PI * 2); ctx.fill(); }
      else ctx.fillRect(Math.random() * w, Math.random() * h, 30 + Math.random() * 90, 20 + Math.random() * 60);
    }
    ctx.globalAlpha = 1;
  }, 'paint' + i);
}
const voteBoard = () => canvasTex(512, 256, (ctx, w, h) => {
  ctx.fillStyle = '#0f1a24'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#d8a93b'; ctx.lineWidth = 8; ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `800 40px ${FONT}`; ctx.fillStyle = '#ffe7a8'; ctx.fillText('לוח הצבעה', w / 2, 42);
  const rows = [['בעד', 64, '#3ddc84'], ['נגד', 52, '#ff5a5a'], ['נמנעים', 4, '#ffd34d']];
  rows.forEach(([t, n, c], i) => {
    const y = 100 + i * 52;
    ctx.font = `700 34px ${FONT}`; ctx.fillStyle = c; ctx.textAlign = 'right'; ctx.fillText(t, w - 30, y);
    ctx.fillRect(w - 170 - n * 3.6, y - 14, n * 3.6, 28);
    ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.fillText(String(n), 24, y);
  });
}, 'vote');

const PM = [];
const paintMat = (k) => PM[k] || (PM[k] = new THREE.MeshStandardMaterial({ map: painting(k), roughness: 0.8 }));

// גאומטריות משותפות
const G = {};
function geos() {
  if (G.ok) return G;
  G.ok = true;
  G.floor = new THREE.PlaneGeometry(15, SEG);
  G.carpet = new THREE.PlaneGeometry(7.8, SEG);
  G.pFloor = new THREE.PlaneGeometry(40, SEG);
  G.shaft = new THREE.CylinderGeometry(0.42, 0.46, 7.2, 24);
  G.flute = new THREE.CylinderGeometry(0.44, 0.48, 7.2, 12);
  G.seat = rbox(0.8, 0.28, 0.8, 0.1);
  G.back = rbox(0.8, 0.95, 0.2, 0.08);
  return G;
}
const M = () => ({
  stone: new THREE.MeshStandardMaterial({ map: tex().stone, roughness: 0.45 }),
  carpet: new THREE.MeshStandardMaterial({ map: tex().carpet, roughness: 0.95 }),
  carpetBlue: new THREE.MeshStandardMaterial({ map: tex().carpetBlue, roughness: 0.95 }),
  wood: new THREE.MeshStandardMaterial({ map: tex().wood, roughness: 0.6 }),
  plaster: new THREE.MeshStandardMaterial({ map: tex().plaster, roughness: 0.9 }),
  floorLight: new THREE.MeshStandardMaterial({ map: tex().floorLight, roughness: 0.5 }),
  marble: mat(0xf3eadb, { roughness: 0.3 }),
  gold: mat(0xd8a93b, { metalness: 0.8, roughness: 0.28 }),
  darkWood: mat(0x4a2c18, { roughness: 0.55 }),
  lightWood: mat(0xc89a62, { roughness: 0.5 }),
  teal: mat(0x2a8f8c, { roughness: 0.6 }),
  ceiling: mat(0x3a2418, { roughness: 0.8 }),
  glow: new THREE.MeshStandardMaterial({ color: 0xfff1d0, emissive: 0xffd38a, emissiveIntensity: 2.2 }),
  panel: new THREE.MeshStandardMaterial({ color: 0xfff6e0, emissive: 0xffe4b0, emissiveIntensity: 1.3 }),
  pot: mat(0xb5653a, { roughness: 0.7 }),
  leaf: mat(0x3f8f4a, { roughness: 0.8, flatShading: true }),
  // לובי וחוץ
  checker: new THREE.MeshStandardMaterial({ map: tex().checker, roughness: 0.25 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xbfe3f2, emissive: 0x9fd4ee, emissiveIntensity: 0.55, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.8 }),
  steel: mat(0x8d969e, { metalness: 0.7, roughness: 0.35 }),
  iron: mat(0x23262b, { metalness: 0.6, roughness: 0.45 }),
  paving: new THREE.MeshStandardMaterial({ map: tex().paving, roughness: 0.85 }),
  lawn: new THREE.MeshStandardMaterial({ map: tex().lawn, roughness: 1 }),
  asphalt: new THREE.MeshStandardMaterial({ map: tex().asphalt, roughness: 0.9 }),
  facade: mat(0xeadcc0, { roughness: 0.75 }),
  trunk: mat(0x6b5240, { roughness: 0.9 }),
  olive: mat(0x7f9a5c, { roughness: 0.85, flatShading: true }),
  flower: mat(0xff7aa8, { roughness: 0.7 }),
  flower2: mat(0xffd34d, { roughness: 0.7 }),
  flag: new THREE.MeshStandardMaterial({ map: flagTex(), roughness: 0.7, side: THREE.DoubleSide }),
  booth: mat(0xf4efe4, { roughness: 0.6 }),
});
let MATS;

function floorPlane(g, geo, material, x, y, w = 1) {
  const p = new THREE.Mesh(geo, material);
  p.rotation.x = -Math.PI / 2;
  p.position.set(x, y, -SEG / 2);
  p.receiveShadow = true;
  g.add(p);
  return p;
}

function buildCorridor(g, i) {
  const m = MATS, gg = geos();
  floorPlane(g, gg.floor, m.stone, 0, 0);
  floorPlane(g, gg.carpet, m.carpet, 0, 0.012);
  for (const s of [-1, 1]) {
    const wall = put(g, mesh(BOX, m.plaster, false), s * 7.35, 4.3, -SEG / 2, 0.5, 8.6, SEG);
    wall.receiveShadow = true;
    put(g, mesh(BOX, m.wood, false), s * 7.05, 0.8, -SEG / 2, 0.2, 1.6, SEG).receiveShadow = true;
    put(g, mesh(BOX, m.gold, false), s * 6.95, 1.63, -SEG / 2, 0.06, 0.08, SEG);
    // עמוד
    const z = -4;
    put(g, mesh(rbox(1.15, 0.4, 1.15, 0.06), m.marble), s * 6.0, 0.2, z);
    put(g, mesh(gg.flute, m.marble), s * 6.0, 4.0, z);
    put(g, mesh(rbox(1.15, 0.35, 1.15, 0.06), m.gold), s * 6.0, 7.7, z);
    if (i % 2 === 0) {
      // תמונה ממוסגרת
      const fr = put(g, mesh(rbox(0.12, 2.0, 2.8, 0.04), m.gold, false), s * 7.04, 3.8, -12);
      const p = mesh(PLANE, paintMat((i / 2 + (s > 0 ? 1 : 0)) & 3), false);
      p.rotation.y = -s * Math.PI / 2;
      put(g, p, s * 6.97, 3.8, -12, 2.55, 1.75, 1);
    } else {
      // מנורת קיר ועציץ
      put(g, mesh(rbox(0.08, 0.6, 0.35, 0.03), m.gold, false), s * 7.06, 4.6, -12);
      put(g, mesh(SPH, m.glow, false), s * 6.85, 4.75, -12, 0.17);
      const shade = put(g, mesh(CONE, m.gold, false), s * 6.85, 4.98, -12, 0.2, 0.16, 0.2);
      put(g, mesh(rbox(0.7, 0.75, 0.7, 0.15), m.pot), s * 6.0, 0.38, -12);
      for (let k = 0; k < 5; k++) put(g, mesh(SPH, m.leaf), s * 6.0 + (Math.random() - 0.5) * 0.5, 1.05 + Math.random() * 0.6, -12 + (Math.random() - 0.5) * 0.5, 0.35 + Math.random() * 0.15);
    }
  }
  const ceil = new THREE.Mesh(PLANE, m.ceiling);
  ceil.rotation.x = Math.PI / 2;
  ceil.scale.set(15, SEG, 1);
  ceil.position.set(0, 8.6, -SEG / 2);
  g.add(ceil);
  put(g, mesh(BOX, m.darkWood, false), 0, 8.3, -4, 15, 0.5, 0.6);
  put(g, mesh(rbox(3.2, 0.12, 1.2, 0.05), m.panel, false), 0, 8.2, -12);
}

function buildPlenary(g, i) {
  const m = MATS, gg = geos();
  floorPlane(g, gg.pFloor, m.floorLight, 0, 0);
  floorPlane(g, gg.carpet, m.carpetBlue, 0, 0.012);
  const seats = new THREE.InstancedMesh(gg.seat, m.teal, 32);
  const backs = new THREE.InstancedMesh(gg.back, m.teal, 32);
  seats.castShadow = backs.castShadow = true;
  const o = new THREE.Object3D();
  let n = 0;
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const x = s * (6.4 + k * 2.5), base = k * 0.6;
      const plat = put(g, mesh(BOX, m.darkWood, false), x, (base + 0.3) / 2, -SEG / 2, 2.5, base + 0.3, SEG);
      plat.receiveShadow = true;
      put(g, mesh(BOX, m.lightWood), x - s * 0.85, base + 0.3 + 0.45, -SEG / 2, 0.45, 0.9, SEG - 0.4);
      put(g, mesh(BOX, m.gold, false), x - s * 0.85, base + 0.3 + 0.92, -SEG / 2, 0.55, 0.05, SEG - 0.4);
      for (let c = 0; c < 4; c++) {
        const z = -2 - c * 4;
        o.position.set(x + s * 0.15, base + 0.3 + 0.48, z); o.rotation.set(0, 0, 0); o.updateMatrix();
        seats.setMatrixAt(n, o.matrix);
        o.position.set(x + s * 0.55, base + 0.3 + 0.95, z); o.rotation.set(0, s * Math.PI / 2, 0); o.updateMatrix();
        backs.setMatrixAt(n, o.matrix);
        n++;
      }
    }
    const wall = put(g, mesh(BOX, m.wood, false), s * 17.6, 7.5, -SEG / 2, 0.6, 15, SEG);
    wall.receiveShadow = true;
    for (let k = 0; k < 4; k++) put(g, mesh(BOX, m.gold, false), s * 17.25, 7.5, -2 - k * 4, 0.1, 15, 0.12);
    put(g, mesh(SPH, m.glow, false), s * 17.1, 6.2, -8, 0.3);
  }
  g.add(seats, backs);
  g.userData.instanced = [seats, backs];
  if (i % 3 === 0) {
    const vb = mesh(PLANE, new THREE.MeshBasicMaterial({ map: voteBoard(), toneMapped: false }), false);
    vb.rotation.y = -Math.PI / 2;
    put(g, vb, 17.25, 8.4, -8, 7, 3.5, 1);
    const vb2 = mesh(PLANE, vb.material, false);
    vb2.rotation.y = Math.PI / 2;
    put(g, vb2, -17.25, 8.4, -8, 7, 3.5, 1);
  }
  const ceil = new THREE.Mesh(PLANE, m.ceiling);
  ceil.rotation.x = Math.PI / 2;
  ceil.scale.set(36, SEG, 1);
  ceil.position.set(0, 15, -SEG / 2);
  g.add(ceil);
  for (const x of [-9, 0, 9]) put(g, mesh(rbox(5, 0.15, 3, 0.06), m.panel, false), x, 14.85, -8);
}

// ---------- לובי הכנסת: רצפת שחמט, קירות זכוכית, שטיחי קיר צבעוניים, ספסלים וצמחים ----------
function buildLobby(g, i) {
  const m = MATS;
  const fl = floorPlane(g, PLANE, m.checker, 0, 0); fl.scale.set(22, SEG, 1);
  floorPlane(g, geos().carpet, m.carpet, 0, 0.012);
  for (const s of [-1, 1]) {
    // קיר זכוכית עם מסגרות פלדה
    put(g, mesh(BOX, m.glass, false), s * 10.6, 5, -SEG / 2, 0.15, 10, SEG);
    for (let k = 0; k < 4; k++) put(g, mesh(BOX, m.steel), s * 10.45, 5, -k * 4, 0.18, 10, 0.18);
    put(g, mesh(BOX, m.steel, false), s * 10.45, 3.4, -SEG / 2, 0.2, 0.14, SEG);
    // שטיח קיר צבעוני (מופשט) ומתחתיו ספסל עגול וצמח
    if (i % 2 === 0) {
      put(g, mesh(rbox(0.1, 4.2, 5.4, 0.04), m.gold, false), s * 10.3, 6.2, -8);
      const p = mesh(PLANE, paintMat((i / 2 + (s > 0 ? 2 : 0)) & 3), false);
      p.rotation.y = -s * Math.PI / 2;
      put(g, p, s * 10.22, 6.2, -8, 5.1, 3.9, 1);
    }
    put(g, mesh(CYL, m.marble), s * 7.6, 0.25, -4, 1.6, 0.5, 1.6);
    put(g, mesh(CYL, m.carpetBlue), s * 7.6, 0.52, -4, 1.5, 0.06, 1.5);
    put(g, mesh(rbox(0.9, 1.0, 0.9, 0.2), m.pot), s * 8.4, 0.5, -12);
    for (let k = 0; k < 6; k++) put(g, mesh(SPH, m.leaf), s * 8.4 + (Math.random() - 0.5) * 0.7, 1.4 + Math.random() * 1.6, -12 + (Math.random() - 0.5) * 0.7, 0.45 + Math.random() * 0.2);
  }
  // תקרה גבוהה עם מנורות תלויות
  const ceil = new THREE.Mesh(PLANE, m.ceiling); ceil.rotation.x = Math.PI / 2; ceil.scale.set(22, SEG, 1); ceil.position.set(0, 10, -SEG / 2); g.add(ceil);
  for (const x of [-4.5, 4.5]) {
    put(g, mesh(CYL, m.steel, false), x, 8.8, -8, 0.03, 2.4, 0.03);
    put(g, mesh(SPH, m.glow, false), x, 7.5, -8, 0.42);
    put(g, mesh(CONE, m.gold, false), x, 7.85, -8, 0.6, 0.35, 0.6);
  }
}
// ---------- הרחבה מול הכנסת: אבן ירושלמית, דשא, דגלים, עצי זית ובניין עם עמודים ברקע ----------
function oliveTree(g, x, z, s = 1) {
  const m = MATS;
  const t = put(g, mesh(CYL, m.trunk), x, 0.9 * s, z, 0.32 * s, 1.8 * s, 0.32 * s); t.rotation.z = (Math.random() - 0.5) * 0.3;
  for (let k = 0; k < 5; k++) put(g, mesh(SPH, m.olive), x + (Math.random() - 0.5) * 1.6 * s, (2.1 + Math.random() * 0.9) * s, z + (Math.random() - 0.5) * 1.6 * s, (0.8 + Math.random() * 0.3) * s);
}
function flagPole(g, x, z, h = 7) {
  const m = MATS;
  put(g, mesh(CYL, m.steel), x, h / 2, z, 0.12, h, 0.12);
  put(g, mesh(SPH, m.gold, false), x, h + 0.1, z, 0.16);
  const f = mesh(PLANE, m.flag, false); f.userData.keep = true; f.castShadow = true;
  put(g, f, x + Math.sign(-x) * 0.95, h - 0.75, z, 1.9, 1.35, 1);
  f.rotation.y = Math.sign(x) * 0.25;
}
function buildPlaza(g, i) {
  const m = MATS;
  const pv = floorPlane(g, PLANE, m.paving, 0, 0); pv.scale.set(12, SEG, 1);
  for (const s of [-1, 1]) {
    const lw = floorPlane(g, PLANE, m.lawn, s * 14, 0.01); lw.scale.set(16, SEG, 1);
    put(g, mesh(BOX, m.marble), s * 6.2, 0.3, -SEG / 2, 0.5, 0.6, SEG);           // אדן אבן
    if (i % 2 === 0) flagPole(g, s * 6.9, -8);
    else oliveTree(g, s * 9.5, -6 - Math.random() * 4, 0.9 + Math.random() * 0.3);
    // בניין מלבני בהיר עם עמודים דקים (כללי, ברקע)
    put(g, mesh(BOX, m.facade), s * 26, 5, -SEG / 2, 6, 10, SEG);
    put(g, mesh(BOX, m.facade), s * 26, 10.4, -SEG / 2, 7, 0.8, SEG);
    for (let k = 0; k < 4; k++) put(g, mesh(BOX, m.marble), s * 22.7, 5, -2 - k * 4, 0.5, 10, 0.5);
  }
  if (i % 4 === 1) {
    // ערוגת פרחים מרובעת באמצע הדשא
    for (const s of [-1, 1]) for (let k = 0; k < 7; k++) put(g, mesh(SPH, k % 2 ? m.flower : m.flower2), s * (10 + Math.random() * 3), 0.25, -4 - Math.random() * 8, 0.3);
  }
}
// ---------- שער הכניסה: כביש, גדר ברזל, עמודי אבן, ביתני שמירה ופנסים ----------
function buildGate(g, i) {
  const m = MATS;
  const rd = floorPlane(g, PLANE, m.asphalt, 0, 0); rd.scale.set(9, SEG, 1);
  for (const s of [-1, 1]) {
    const sw = floorPlane(g, PLANE, m.paving, s * 6.5, 0.02); sw.scale.set(4, SEG, 1);
    const lw = floorPlane(g, PLANE, m.lawn, s * 16, 0.01); lw.scale.set(16, SEG, 1);
    put(g, mesh(BOX, m.marble), s * 8.7, 0.45, -SEG / 2, 0.6, 0.9, SEG);          // בסיס הגדר
    for (let k = 0; k < 16; k++) put(g, mesh(BOX, m.iron), s * 8.7, 2.0, -0.5 - k, 0.08, 2.4, 0.08);
    put(g, mesh(BOX, m.iron, false), s * 8.7, 3.1, -SEG / 2, 0.1, 0.1, SEG);
    // פנס
    put(g, mesh(CYL, m.iron), s * 7.6, 2.4, -8, 0.12, 4.8, 0.12);
    put(g, mesh(SPH, m.glow, false), s * 7.6, 5.0, -8, 0.32);
    if (i % 3 === 0) {
      // ביתן שמירה
      put(g, mesh(rbox(2.4, 2.8, 2.4, 0.15), m.booth), s * 11.5, 1.4, -10);
      put(g, mesh(BOX, m.glass, false), s * (11.5 - 1.22), 1.8, -10, 0.05, 1.1, 1.6);
      put(g, mesh(rbox(2.8, 0.3, 2.8, 0.1), m.iron), s * 11.5, 2.95, -10);
    } else oliveTree(g, s * 13, -6, 1);
  }
  if (i % 2 === 0) {
    // עמודי אבן גבוהים עם קשת ברזל מעל הכביש
    for (const s of [-1, 1]) {
      put(g, mesh(rbox(1.3, 6, 1.3, 0.1), m.facade), s * 5.4, 3, -2);
      put(g, mesh(rbox(1.5, 0.35, 1.5, 0.06), m.gold), s * 5.4, 6.15, -2);
      flagPole(g, s * 5.4, -2.9, 8.2);
    }
    const arch = put(g, mesh(new THREE.TorusGeometry(5.4, 0.12, 8, 40, Math.PI), m.iron), 0, 6.2, -2);
    arch.scale.y = 0.35;
  }
}

function buildPortal(g, zone) {
  const m = MATS;
  for (const s of [-1, 1]) {
    put(g, mesh(rbox(1.6, 9.5, 1.6, 0.15), m.marble), s * 6.4, 4.75, -1);
    put(g, mesh(rbox(1.9, 0.4, 1.9, 0.08), m.gold), s * 6.4, 9.6, -1);
  }
  put(g, mesh(rbox(14.6, 1.4, 1.4, 0.15), mat(0x7a1f2b, { roughness: 0.5 })), 0, 10.2, -1);
  const sign = mesh(PLANE, new THREE.MeshBasicMaterial({ map: textLabel(ZONE_NAMES[zone], { w: 1024, h: 160, size: 100 }), toneMapped: false }), false);
  put(g, sign, 0, 10.2, -0.28, 9, 1.4, 1);
}


export const knessetTheme = {
  id: 'knesset',
  zoneLen: 640,
  // price = כמה מנדטים צריך לאסוף בסך הכול (מצטבר, לא נגרע מהארנק) כדי לפתוח את המסלול
  zones: [
    { id: 'corridor', name: ZONE_NAMES.corridor, price: 0, icon: '🏛️' },
    { id: 'plenary', name: ZONE_NAMES.plenary, price: 300, icon: '🪑' },
    { id: 'lobby', name: ZONE_NAMES.lobby, price: 700, icon: '🖼️',
      env: { fog: 0xd9c7a8, near: 50, far: 185, hemi: [0xfff4e0, 0x7a6448, 1.1], sun: [0xfff0d0, 2.3], fill: [0xffe0b0, 10], exposure: 1.05 } },
    { id: 'plaza', name: ZONE_NAMES.plaza, price: 1200, icon: '🇮🇱',
      env: { fog: 0xbcd9ef, near: 60, far: 210, hemi: [0xe4f2ff, 0x6a7a4a, 1.1], sun: [0xfff3dc, 2.8], fill: [0xffffff, 3], exposure: 1.0 } },
    { id: 'gate', name: ZONE_NAMES.gate, price: 1800, icon: '🚧',
      env: { fog: 0xf0b68a, near: 55, far: 200, hemi: [0xffe2c2, 0x5a4a3a, 1.0], sun: [0xffc58a, 2.4], fill: [0xffa060, 6], exposure: 1.05 } },
  ],
  env: {
    fog: 0x6b4a36, near: 50, far: 180,
    hemi: [0xffe7c4, 0x5a3b2a, 0.9],
    sun: [0xffe0b0, 2.1],
    fill: [0xffb36b, 18],
    exposure: 1.05,
  },
  init() { if (!MATS) MATS = M(); },
  buildSegment(g, i, zone) { ({ corridor: buildCorridor, plenary: buildPlenary, lobby: buildLobby, plaza: buildPlaza, gate: buildGate })[zone](g, i); },
  buildPortal(g, zone) { buildPortal(g, zone); },
};