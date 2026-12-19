// מפלצות-אותיות (מצב אנגלית): אות תלת-ממדית עם עיניים, שיניים, ידיים, רגליים ופרווה.
// שלושה סוגים: runner (רצה לעברך, עוקפים), low (נמוכה, קופצים), high (גבוהה על רגליים ארוכות, מחליקים).
// כולל מאגר אובייקטים (pool) — אות שיצאה מהמסך חוזרת למאגר ומשמשת שוב.
import * as THREE from 'three';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { mat, mesh, put, SPH, CYL, CAP, CONE, rbox, eye, furGeo, furMat, TORUS, darker, nameSprite, textLabel, PLANE } from './models.js';

const FONT_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/fonts/helvetiker_bold.typeface.json';
let font = null, fontPromise = null;
export function loadFont() {
  if (!fontPromise) {
    fontPromise = new Promise((res) => {
      const t = setTimeout(() => res(null), 8000); // בלי רשת — ממשיכים עם אותיות-בלוק
      new FontLoader().load(FONT_URL, (f) => { clearTimeout(t); font = f; res(f); }, undefined, () => { clearTimeout(t); res(null); });
    });
  }
  return fontPromise;
}
export const getFont = () => font;

export const LETTER_COLORS = [0xff4d6d, 0xffb703, 0x3ddc97, 0x4cc9f0, 0x9b5de5, 0xf15bb5, 0xff7f11, 0x00bbf9, 0x8ac926];
const colorFor = (ch) => LETTER_COLORS[ch.charCodeAt(0) % LETTER_COLORS.length];

// חומר "פרוותי": sheen נותן מראה קטיפתי רך
const LM = new Map();
function letterMat(color) {
  if (!LM.has(color)) {
    LM.set(color, new THREE.MeshPhysicalMaterial({
      color, roughness: 0.6, sheen: 1, sheenRoughness: 0.45,
      sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.55),
    }));
  }
  return LM.get(color);
}

const GEO = new Map();
export function letterGeo(ch) {
  const key = (font ? 'f' : 'b') + ch;
  if (GEO.has(key)) return GEO.get(key);
  let geo;
  if (font) {
    geo = new TextGeometry(ch, { font, size: 1, depth: 0.42, curveSegments: 5, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.045, bevelSegments: 2 });
  } else {
    geo = rbox(0.75, 1, 0.42, 0.1).clone();
  }
  geo.computeBoundingBox();
  const b = geo.boundingBox;
  geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  geo.computeBoundingBox();
  const s = geo.boundingBox.getSize(new THREE.Vector3());
  const r = { geo, w: s.x, h: s.y, d: s.z, block: !font };
  GEO.set(key, r);
  return r;
}

// אות אחת עם פרצוף, בלי ידיים ורגליים — משמשת גם לבוס
function letterFace(parent, ch, { H, sx = 1, lift = 0, color = colorFor(ch), mouth = true, eyes = true }) {
  const L = letterGeo(ch);
  const k = H / L.h;
  const W = L.w * k * sx, D = L.d * k;
  const m = put(parent, mesh(L.geo, letterMat(color)), 0, lift, 0, k * sx, k, k);
  if (L.block) {
    const face = mesh(PLANE, new THREE.MeshStandardMaterial({ map: textLabel(ch, { w: 128, h: 160, bg: '#' + color.toString(16).padStart(6, '0'), fg: '#ffffff', border: '#ffffff', size: 120 }) }), false);
    put(parent, face, 0, lift + H / 2, D / 2 + 0.01, W * 0.9, H * 0.9, 1);
  }
  // פרווה על החלק העליון
  const n = Math.max(2, Math.round(W / 0.32));
  for (let i = 0; i < n; i++) {
    put(parent, mesh(furGeo(0.16), furMat(darker(color, 0.82))), -W / 2 + ((i + 0.5) * W) / n, lift + H + 0.03, 0, 1, 0.75 + (i % 2) * 0.25, 1.1);
  }
  const out = { W, D, H, mesh: m, eyes: [] };
  // העיניים יושבות מעל האות ("מציצות"), כדי שצורת האות תישאר קריאה מרחוק
  const es = Math.max(0.12, Math.min(H * 0.16, 0.3));
  const ez = D / 2 + es * 0.3;
  if (eyes) {
    const ex = es * 1.05;
    const ey = lift + H + es * 0.75;
    for (const s of [-1, 1]) {
      const e = eye(es);
      e.position.set(s * ex, ey, ez);
      parent.add(e);
      out.eyes.push(e);
    }
  }
  if (mouth) {
    const mr = Math.max(0.1, Math.min(W, 0.9) * 0.14);
    const my = lift + H * 0.2;
    const mo = put(parent, mesh(TORUS(mr, mr * 0.22, Math.PI), mat(0x3a1020, { roughness: 0.5 })), 0, my, ez);
    mo.rotation.z = Math.PI;
    for (const s of [-1, 1]) put(parent, mesh(rbox(0.09, 0.12, 0.05, 0.02), mat(0xffffff, { roughness: 0.3 })), s * mr * 0.38, my - mr * 0.25, ez + 0.02);
  }
  return out;
}

function addArm(parent, side, x, y, color, s = 0.3) {
  const piv = new THREE.Group();
  piv.position.set(x, y, 0.05);
  put(piv, mesh(CAP, furMat(color)), 0, -s, 0, s, s, s);
  put(piv, mesh(SPH, furMat(darker(color, 0.85))), 0, -s * 2, 0, s * 0.45);
  piv.rotation.z = side * 0.5;
  piv.userData.baseZ = piv.rotation.z;
  parent.add(piv);
  return piv;
}
const SHOE = () => mat(0x2b2b38, { roughness: 0.5 });

// סוגים נוספים:
//  roll — אות ענקית שמתגלגלת לעברך (חוסמת מסלול; עוקפים)
//  hop  — אות שקופצת ממסלול למסלול (חוסמת; עוצרת לקפוץ כשהיא קרובה)
//  spin — אות שמסתובבת באוויר (מחליקים מתחת)
function buildSpecial(ch, kind) {
  const g = new THREE.Group();
  const color = colorFor(ch);
  const spin = new THREE.Group();   // ציר הסיבוב/הגלגול
  g.add(spin);
  const body = new THREE.Group();
  spin.add(body);
  const H = kind === 'roll' ? 2.1 : kind === 'spin' ? 1.05 : 1.4;
  const lift = kind === 'roll' ? 0.12 : kind === 'spin' ? 1.62 : 0.45;
  const cy = lift + H / 2;
  spin.position.y = cy; body.position.y = -cy;
  const f = letterFace(body, ch, { H, lift, color, sx: kind === 'roll' ? 1.15 : 1 });
  const W = Math.max(f.W, 0.5);
  const arms = [-1, 1].map((s) => addArm(body, s, s * (W / 2 + 0.04), lift + H * 0.55, color, kind === 'roll' ? 0.3 : 0.24));
  const legs = [];
  if (kind === 'hop') {
    for (const s of [-1, 1]) {
      const piv = new THREE.Group();
      piv.position.set(s * Math.min(W * 0.25, 0.3), lift + 0.02, 0);
      put(piv, mesh(CYL, furMat(darker(color, 0.85))), 0, -lift / 2, 0, 0.08, lift, 0.08);
      put(piv, mesh(rbox(0.3, 0.14, 0.42, 0.06), SHOE()), 0, -lift + 0.05, 0.08);
      body.add(piv);
      legs.push(piv);
    }
  }
  if (kind === 'spin') {
    // כנפיים קטנות — שיהיה ברור שהיא באוויר
    for (const s of [-1, 1]) {
      const w = put(body, mesh(SPH, mat(0xffffff, { roughness: 0.4, transparent: true, opacity: 0.85 })), s * (W / 2 + 0.35), lift + H * 0.75, 0, 0.42, 0.16, 0.08);
      w.rotation.z = s * 0.4;
    }
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const D = Math.max(f.D, 0.5);
  const ud = {
    body, arms, eyes: f.eyes, hold: [false, false], legs, phase: Math.random() * 10, cy, r: 0.8,
    letter: ch, poolKey: kind + ':' + ch, running: kind === 'hop', spin, kind,
    type: kind === 'spin' ? 'high' : 'block', depth: kind === 'roll' ? 1.4 : D + 0.25,
  };
  if (kind === 'spin') ud.bottom = 1.35;
  if (kind === 'roll') { ud.run = 9; ud.travelMax = 12; }
  if (kind === 'hop') ud.hop = true;
  g.userData = ud;
  return g;
}

function build(ch, kind) {
  if (kind === 'roll' || kind === 'hop' || kind === 'spin') return buildSpecial(ch, kind);
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const color = colorFor(ch);
  const H = kind === 'low' ? 0.74 : kind === 'high' ? 1.2 : 1.8;
  const lift = kind === 'high' ? 1.5 : kind === 'low' ? 0.16 : 0.55;
  const f = letterFace(body, ch, { H, sx: kind === 'low' ? 1.4 : 1, lift, color });
  const W = Math.max(f.W, 0.5);
  const arms = [-1, 1].map((s) => addArm(body, s, s * (W / 2 + 0.04), lift + H * 0.55, color, kind === 'runner' ? 0.32 : 0.24));
  const hold = [false, false];
  const legs = [];
  if (kind === 'high') {
    // רגליים ארוכות ופשוקות עם גרביים מפוספסים, בשולי המסלול — מחליקים מתחת
    const stripe = mat(0xffffff, { roughness: 0.6 });
    for (const s of [-1, 1]) {
      const top = new THREE.Vector2(s * W * 0.35, lift + 0.05), foot = new THREE.Vector2(s * 1.12, 0.1);
      const dx = top.x - foot.x, dy = top.y - foot.y, len = Math.hypot(dx, dy);
      const leg = put(body, mesh(CYL, furMat(darker(color, 0.9))), (top.x + foot.x) / 2, (top.y + foot.y) / 2, 0, 0.09, len, 0.09);
      leg.rotation.z = Math.atan2(-dx, dy);
      for (let k = 1; k < 4; k++) {
        const t = k / 4;
        const r = put(body, mesh(CYL, stripe), foot.x + dx * t, foot.y + dy * t, 0, 0.1, 0.09, 0.1);
        r.rotation.z = leg.rotation.z;
      }
      put(body, mesh(rbox(0.36, 0.16, 0.5, 0.06), SHOE()), foot.x, 0.08, 0.08);
    }
    // ידיים למעלה — "עצור!"
    arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * 2.5; a.userData.baseZ = a.rotation.z; hold[i] = true; });
  } else {
    const legLen = lift;
    for (const s of [-1, 1]) {
      const piv = new THREE.Group();
      piv.position.set(s * Math.min(W * 0.25, 0.3), lift + 0.02, 0);
      put(piv, mesh(CYL, furMat(darker(color, 0.85))), 0, -legLen / 2, 0, 0.08, legLen, 0.08);
      put(piv, mesh(rbox(0.3, 0.14, 0.42, 0.06), SHOE()), 0, -legLen + 0.05, 0.08);
      body.add(piv);
      legs.push(piv);
    }
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const D = Math.max(f.D, 0.5);
  const ud = {
    body, arms, eyes: f.eyes, hold, legs, phase: Math.random() * 10, cy: lift + H / 2, r: 0.8,
    letter: ch, poolKey: kind + ':' + ch, running: kind === 'runner',
    type: kind === 'runner' ? 'block' : kind, depth: D + 0.25,
  };
  if (kind === 'low') ud.h = 1.0;
  if (kind === 'high') ud.bottom = 1.3;
  if (kind === 'runner') ud.run = 5;
  g.userData = ud;
  return g;
}

// ---------- מאגר אובייקטים ----------
const POOL = new Map();
export function acquireLetter(ch, kind) {
  const key = kind + ':' + ch;
  const arr = POOL.get(key);
  const g = arr && arr.length ? arr.pop() : build(ch, kind);
  g.position.set(0, 0, 0);
  g.rotation.set(0, 0, 0);
  g.scale.setScalar(1);
  g.visible = true;
  const u = g.userData;
  u.body.position.set(0, u.spin ? -u.cy : 0, 0);
  u.body.rotation.set(0, 0, 0);
  if (u.spin) u.spin.rotation.set(0, 0, 0);
  u.arms.forEach((a) => { a.rotation.set(0, 0, a.userData.baseZ); });
  u.running = kind === 'runner' || kind === 'hop';
  u.hopT = 0; u.hopFrom = null;
  return g;
}
export function releaseLetter(g) {
  const k = g.userData.poolKey;
  if (!k) return;
  if (!POOL.has(k)) POOL.set(k, []);
  const arr = POOL.get(k);
  // בדרך כלל יש על המסך לכל היותר 2 מאותו סוג; מעבר לזה — לא שומרים (ואין דליפה)
  if (arr.length < 2 && poolSize() < 60 && !arr.includes(g)) arr.push(g);
}
export const poolSize = () => [...POOL.values()].reduce((a, b) => a + b.length, 0);

// ---------- בוס: מפלצת מאותיות מחוברות ----------
export function makeLetterBoss(name, word = 'WORD') {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const H = 1.5, lift = 0.55;
  const parts = [];
  let total = 0;
  for (const ch of word) {
    const L = letterGeo(ch);
    parts.push({ ch, w: L.w * (H / L.h) });
    total += L.w * (H / L.h);
  }
  const gap = -0.12; // האותיות נוגעות זו בזו
  total += gap * (word.length - 1);
  let x = -total / 2;
  const eyes = [];
  parts.forEach((p, i) => {
    const sub = new THREE.Group();
    sub.position.x = x + p.w / 2;
    sub.rotation.z = (i % 2 ? -1 : 1) * 0.08;
    sub.position.y = (i % 2) * 0.12;
    const mid = i === Math.floor(word.length / 2) || i === Math.floor((word.length - 1) / 2);
    const f = letterFace(sub, p.ch, { H, lift, color: LETTER_COLORS[(i * 2 + 1) % LETTER_COLORS.length], eyes: true, mouth: mid });
    eyes.push(...f.eyes);
    body.add(sub);
    x += p.w + gap;
  });
  // גבות כועסות וקרניים מעל האות האמצעית
  for (const s of [-1, 1]) {
    const h = put(body, mesh(CONE, mat(0xfff1c9, { roughness: 0.45 })), s * 0.5, lift + H + 0.45, 0, 0.16, 0.5, 0.16);
    h.rotation.z = -s * 0.45;
  }
  const color = 0x9b5de5;
  const arms = [-1, 1].map((s) => addArm(body, s, s * (total / 2 + 0.05), lift + H * 0.55, color, 0.4));
  const legs = [];
  for (const s of [-1, 1]) {
    const piv = new THREE.Group();
    piv.position.set(s * total * 0.25, lift + 0.02, 0);
    put(piv, mesh(CYL, furMat(0x6d3fb0)), 0, -lift / 2, 0, 0.12, lift, 0.12);
    put(piv, mesh(rbox(0.4, 0.18, 0.55, 0.06), SHOE()), 0, -lift + 0.06, 0.08);
    body.add(piv);
    legs.push(piv);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData = { body, arms, eyes, hold: [false, false], legs, phase: 0, cy: lift + H / 2, r: 0.85, running: false };
  g.scale.setScalar(1.45);
  const np = nameSprite(name, '#ffb3b3');
  np.position.y = 3.0 / 1.45 + 0.6;
  np.scale.set(2.2 / 1.45 * 1.2, 0.55 / 1.45 * 1.2, 1);
  g.add(np);
  return g;
}

// מפלצות לתפריט
export function menuLetters() {
  const a = acquireLetter('A', 'runner');
  a.position.set(-2.7, 0, -4.2); a.rotation.y = 0.5;
  a.userData.running = false;
  const b = acquireLetter('Z', 'runner');
  b.position.set(2.8, 0, -4.6); b.rotation.y = -0.5;
  b.userData.running = false;
  for (const g of [a, b]) g.userData.recycle = () => releaseLetter(g);
  return [a, b];
}
