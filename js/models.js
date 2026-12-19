// מודלים פרוצדורליים: שחקן, יצורים, בוסים, מכשולים, מטבע מנדט ושער תשובות.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const FONT = 'Rubik, "Segoe UI", Arial, sans-serif';

const C = new Map();
const memo = (k, f) => { if (!C.has(k)) C.set(k, f()); return C.get(k); };

export function mat(color, o = {}) {
  return memo('m' + color + JSON.stringify(o), () =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, ...o }));
}
export const SPH = new THREE.SphereGeometry(1, 28, 18);
export const CYL = new THREE.CylinderGeometry(1, 1, 1, 24);
export const CONE = new THREE.ConeGeometry(1, 1, 16);
export const CAP = new THREE.CapsuleGeometry(0.5, 1, 6, 14); // גובה 2, רדיוס 0.5
export const BOX = new THREE.BoxGeometry(1, 1, 1);
export const PLANE = new THREE.PlaneGeometry(1, 1);
export const rbox = (w, h, d, r = 0.08) => memo(`rb${w}_${h}_${d}_${r}`, () => new RoundedBoxGeometry(w, h, d, 3, r));
export const TORUS = (r, t, arc = Math.PI * 2) => memo(`to${r}_${t}_${arc}`, () => new THREE.TorusGeometry(r, t, 10, 28, arc));

export function mesh(geo, material, shadow = true) {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = shadow;
  return m;
}
export function put(parent, m, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) {
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  parent.add(m);
  return m;
}

// ---------- טקסטורות קנבס ----------
export function canvasTex(w, h, draw, key) {
  const make = () => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    draw(ctx, w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return key ? memo('t' + key, make) : make();
}
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function wrapLines(ctx, text, maxW) {
  const words = text.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}
export function fitText(ctx, text, maxW, maxH, maxSize, minSize, weight = 700) {
  let res;
  for (let s = maxSize; s >= minSize; s -= 2) {
    ctx.font = `${weight} ${s}px ${FONT}`;
    const lines = wrapLines(ctx, text, maxW);
    res = { lines, s };
    if (lines.length * s * 1.15 <= maxH && lines.every((l) => ctx.measureText(l).width <= maxW)) return res;
  }
  return res;
}
export function textLabel(text, { w = 512, h = 160, bg = '#7a1f2b', fg = '#ffe7a8', border = '#f3c969', size = 90 } = {}) {
  return canvasTex(w, h, (ctx) => {
    roundRect(ctx, 6, 6, w - 12, h - 12, 26);
    ctx.fillStyle = bg; ctx.fill();
    ctx.lineWidth = 10; ctx.strokeStyle = border; ctx.stroke();
    ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const { lines, s } = fitText(ctx, text, w - 50, h - 30, size, 20, 800);
    ctx.fillStyle = fg;
    const lh = s * 1.12;
    lines.forEach((l, i) => ctx.fillText(l, w / 2, h / 2 + 4 + (i - (lines.length - 1) / 2) * lh));
  }, `lbl${text}${w}${h}${bg}${fg}`);
}
export function nameSprite(text, color = '#ffffff') {
  const m = memo('sp' + text + color, () => {
    const tex = canvasTex(512, 128, (ctx, w, h) => {
      roundRect(ctx, 10, 14, w - 20, h - 28, 40);
      ctx.fillStyle = 'rgba(28,16,32,0.82)'; ctx.fill();
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(243,201,105,0.9)'; ctx.stroke();
      ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `800 62px ${FONT}`; ctx.fillStyle = color;
      ctx.fillText(text, w / 2, h / 2 + 3);
    });
    return new THREE.SpriteMaterial({ map: tex, depthWrite: false, toneMapped: false });
  });
  const sp = new THREE.Sprite(m);
  sp.scale.set(2.4, 0.6, 1);
  return sp;
}

// ---------- שחקן ----------
const HAIR_GEO = new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.58);

// סקינים: דמויות גנריות של תפקידים — בלי דמיון לאדם אמיתי ובלי פנים של פוליטיקאים
export const SKINS = [
  { id: 'citizen',  name: 'אזרח/ית',       icon: '🧑', price: 0 },
  { id: 'student',  name: 'תלמידה',        icon: '🎒', price: 400 },
  { id: 'hoodie',   name: 'קפוצ׳ון',        icon: '🧢', price: 500 },
  { id: 'tourist',  name: 'תייר באמריקה',  icon: '🌴', price: 700 },
  { id: 'soccer',   name: 'כדורגלנית',      icon: '⚽', price: 800 },
  { id: 'reporter', name: 'עיתונאי',       icon: '🎤', price: 900 },
  { id: 'chef',     name: 'שף',            icon: '🍳', price: 1000 },
  { id: 'suit',     name: 'חליפה',         icon: '🤵', price: 1200 },
  { id: 'judge',    name: 'שופטת',         icon: '⚖️', price: 1400 },
  { id: 'minister', name: 'שרה בממשלה',    icon: '💼', price: 1800 },
  { id: 'astro',    name: 'אסטרונאוטית',    icon: '🚀', price: 2200 },
  { id: 'pm',       name: 'ראש ממשלה',     icon: '🏛️', price: 2500 },
  { id: 'hero',     name: 'גיבור-על',       icon: '🦸', price: 3000 },
];
// מספר על גב חולצת כדורגל / סמל על החזה
const shirtNum = (n, bg, fg) => canvasTex(128, 128, (ctx, w, h) => {
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = fg; ctx.font = `900 92px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(n, w / 2, h / 2 + 6);
}, 'num' + n + bg + fg);
const checker = () => canvasTex(64, 64, (ctx) => {
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { ctx.fillStyle = (x + y) % 2 ? '#222' : '#eee'; ctx.fillRect(x * 16, y * 16, 16, 16); }
}, 'chefPants');
const hawaii = () => canvasTex(128, 128, (ctx, w, h) => {
  ctx.fillStyle = '#1aa6b7'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 14; i++) {
    const x = (i * 37) % w, y = (i * 53) % h;
    ctx.fillStyle = ['#ffd23f', '#ff6b6b', '#ffffff'][i % 3];
    for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.ellipse(x + Math.cos(k * 1.26) * 7, y + Math.sin(k * 1.26) * 7, 6, 3.5, k * 1.26, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#2e7d32'; ctx.beginPath(); ctx.ellipse(x + 14, y + 10, 10, 4, 0.6, 0, Math.PI * 2); ctx.fill();
  }
}, 'hawaii');
const LOOKS = {
  citizen:  { shirt: 0xff7a45, pants: 0x2f4b7c, hair: 0x4a2c1d, bag: 'backpack', badge: 'אזרח/ית' },
  student:  { shirt: 0x8e5bd6, pants: 0x30343f, hair: 0x2b1a12, hairStyle: 'ponytail', shoe: 0xffffff, sole: 0x8e5bd6, bag: 'backpack', bagColor: 0xff6fa5, badge: 'בגרות!' },
  tourist:  { shirtMap: true, pants: 0xc9b28a, hair: 0x8a5a2b, cap: 0xd62839, glasses: 'sun', bag: 'backpack', bagColor: 0xf2a93b, badge: 'USA' },
  reporter: { shirt: 0x4a78b5, vest: 0xb59a6a, pants: 0x3b3b44, hair: 0x1f1f1f, mic: true, badge: 'עיתונות', badgeOnVest: true, shoe: 0x5a3b28, sole: 0x2a1a10 },
  judge:    { robe: 0x16161c, shirt: 0x16161c, pants: 0x16161c, hair: 0x3a2618, hairStyle: 'bun', glasses: 'round', jabot: true, shoe: 0x111111, sole: 0x111111, gavel: true },
  minister: { jacket: 0x7a1f3d, shirt: 0xf3f0ea, pants: 0x22222a, hair: 0x5a3320, hairStyle: 'bob', bag: 'briefcase', bagColor: 0x6a3b1d, shoe: 0x1a1a1a, sole: 0x7a1f3d },
  pm:       { jacket: 0x1d2944, shirt: 0xf5f5f5, pants: 0x1d2944, hair: 0x9a9a9a, hairStyle: 'side', tie: 0x2a5bd7, bag: 'briefcase', bagColor: 0x2b1d14, shoe: 0x141414, sole: 0x141414, pin: true },
  suit:     { jacket: 0x3a3d44, shirt: 0xffffff, pants: 0x3a3d44, hair: 0x2a1a10, tie: 0xd62839, pocket: 0xd62839, shoe: 0x2a1a10, sole: 0x2a1a10 },
  hoodie:   { shirt: 0x22a39f, pants: 0x3b5a8c, hair: 0x6a3d22, hood: true, shoe: 0xf2f2f2, sole: 0xff8a3d },
  soccer:   { shirt: 0x1f6fe0, pants: 0xffffff, shorts: true, socks: 0x1f6fe0, hair: 0xc98a3a, hairStyle: 'ponytail', shoe: 0x111111, sole: 0x9cff3d, number: '10' },
  astro:    { shirt: 0xf2f2f2, pants: 0xf2f2f2, hair: 0x3a2618, hairStyle: 'bun', helmet: true, bag: 'astro', shoe: 0xdddddd, sole: 0x777777, patch: 0xff7a1a },
  chef:     { shirt: 0xfafafa, pants: 0x222222, pantsMap: true, hair: 0x3a2618, chefHat: true, scarf: 0xd62839, buttons: true, shoe: 0x222222, sole: 0x222222 },
  hero:     { shirt: 0x2156d9, pants: 0x2156d9, hair: 0x1a1a1a, cape: 0xe32b3b, mask: true, emblem: true, shoe: 0xe32b3b, sole: 0xb51f2c, belt: 0xffd23f },
};

export function makePlayer(skinId = 'citizen') {
  const L = LOOKS[skinId] || LOOKS.citizen;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const skin = mat(0xf1c09a, { roughness: 0.7 });
  const shirt = L.shirtMap
    ? memo('hawaiiMat', () => new THREE.MeshStandardMaterial({ map: hawaii(), roughness: 0.8 }))
    : mat(L.shirt, { roughness: 0.8 });
  const top = L.jacket ? mat(L.jacket, { roughness: 0.7 }) : L.robe ? mat(L.robe, { roughness: 0.75 }) : shirt; // שרוולים וגוף
  const pants = L.pantsMap ? memo('chefPantsMat', () => new THREE.MeshStandardMaterial({ map: checker(), roughness: 0.85 })) : mat(L.pants, { roughness: 0.85 });
  const shoe = mat(L.shoe ?? 0xf7f7f7, { roughness: 0.45 });
  const sole = mat(L.sole ?? 0xe0453a, { roughness: 0.6 });
  const hair = mat(L.hair, { roughness: 0.85 });
  const bag = mat(L.bagColor ?? 0x2a7de1, { roughness: 0.55 });
  let capeMesh = null;

  const legs = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group();
    p.position.set(s * 0.16, 0.86, 0);
    body.add(p);
    if (L.shorts) {
      put(p, mesh(CAP, pants), 0, -0.12, 0, 0.32, 0.14, 0.32);                           // מכנסיים קצרים
      put(p, mesh(CAP, skin), 0, -0.4, 0, 0.22, 0.2, 0.22);                               // ברך
      put(p, mesh(CAP, mat(L.socks, { roughness: 0.8 })), 0, -0.58, 0, 0.24, 0.16, 0.24); // גרביים
    } else put(p, mesh(CAP, pants), 0, -0.36, 0, 0.3, 0.36, 0.3);
    put(p, mesh(rbox(0.26, 0.17, 0.42, 0.07), shoe), 0, -0.78, -0.06);
    put(p, mesh(BOX, sole), 0, -0.86, -0.06, 0.27, 0.04, 0.43);
    legs.push(p);
  }
  put(body, mesh(CAP, pants), 0, 0.92, 0, 0.6, 0.16, 0.46);
  put(body, mesh(CAP, top), 0, 1.22, 0, 0.62, 0.36, 0.48);
  if (L.robe) {
    // גלימת שופטת: מתרחבת מהמותניים עד הברכיים
    put(body, mesh(memo('robeGeo', () => new THREE.CylinderGeometry(0.33, 0.46, 0.78, 20, 1, true)), mat(L.robe, { roughness: 0.75, side: THREE.DoubleSide })), 0, 0.62, 0);
  }
  if (L.jacket) {
    // חולצה לבנה ועניבה בחזית (הפנים בצד -z)
    put(body, mesh(BOX, shirt), 0, 1.38, -0.235, 0.16, 0.26, 0.02);
    if (L.tie) put(body, mesh(BOX, mat(L.tie, { roughness: 0.5 })), 0, 1.3, -0.25, 0.06, 0.3, 0.02);
    if (L.pin) put(body, mesh(SPH, mat(0x2f6fd6, { roughness: 0.4 })), 0.15, 1.42, -0.235, 0.03);
  }
  if (L.pocket) put(body, mesh(BOX, mat(L.pocket, { roughness: 0.5 })), -0.17, 1.36, -0.245, 0.09, 0.05, 0.02);   // ממחטה בכיס
  if (L.hood) {
    // ברדס על הגב, כיס קנגורו ושרוכים
    const hm = mat(darker(L.shirt, 0.85), { roughness: 0.85 });
    put(body, mesh(SPH, hm), 0, 1.62, 0.2, 0.3, 0.2, 0.2);
    put(body, mesh(rbox(0.4, 0.16, 0.04, 0.04), hm), 0, 1.05, -0.255);
    for (const s of [-1, 1]) put(body, mesh(CYL, mat(0xffffff)), s * 0.06, 1.38, -0.25, 0.012, 0.2, 0.012);
  }
  if (L.buttons) for (let k = 0; k < 3; k++) for (const s of [-1, 1]) put(body, mesh(SPH, mat(0x222222)), s * 0.08, 1.36 - k * 0.12, -0.245, 0.022);
  if (L.scarf) put(body, mesh(TORUS(0.17, 0.045), mat(L.scarf, { roughness: 0.6 })), 0, 1.6, 0).rotation.x = Math.PI / 2;
  if (L.belt) put(body, mesh(CYL, mat(L.belt, { metalness: 0.4, roughness: 0.4 })), 0, 0.98, 0, 0.32, 0.07, 0.25);
  if (L.emblem) {
    const em = mesh(PLANE, new THREE.MeshStandardMaterial({ map: shirtNum('★', '#e32b3b', '#ffd23f'), roughness: 0.5 }), false);
    put(body, em, 0, 1.3, -0.245, 0.2, 0.2, 1); em.rotation.y = Math.PI;
  }
  if (L.number) {
    const nb = mesh(PLANE, new THREE.MeshStandardMaterial({ map: shirtNum(L.number, '#1f6fe0', '#ffffff'), roughness: 0.6 }), false);
    put(body, nb, 0, 1.28, 0.245, 0.3, 0.3, 1);
  }
  if (L.cape) {
    // שכמייה: נתלית מהכתפיים ומתנופפת (מונפשת ב-main דרך userData.cape)
    const cape = mesh(memo('capeGeo', () => { const g = new THREE.PlaneGeometry(0.75, 1.15, 1, 6); g.translate(0, -0.575, 0); return g; }), mat(L.cape, { roughness: 0.6, side: THREE.DoubleSide }));
    cape.position.set(0, 1.62, 0.26);
    body.add(cape);
    capeMesh = cape;
  }
  if (L.patch) put(body, mesh(SPH, mat(L.patch, { roughness: 0.5 })), 0.17, 1.4, -0.235, 0.06, 0.06, 0.02);
  if (L.jabot) put(body, mesh(BOX, mat(0xffffff, { roughness: 0.6 })), 0, 1.42, -0.24, 0.14, 0.16, 0.03);
  if (L.vest) {
    put(body, mesh(CAP, mat(L.vest, { roughness: 0.9 })), 0, 1.2, 0, 0.66, 0.3, 0.52);
    for (const x of [-0.17, 0.17]) put(body, mesh(rbox(0.14, 0.12, 0.04, 0.02), mat(darker(L.vest, 0.8))), x, 1.1, -0.27);
  }
  // מה שעל הגב (הגב פונה למצלמה, +z)
  let badgeAt = null;
  if (L.bag === 'backpack') {
    put(body, mesh(rbox(0.52, 0.58, 0.26, 0.1), bag), 0, 1.25, 0.28);
    put(body, mesh(rbox(0.36, 0.22, 0.1, 0.05), mat(darker(L.bagColor ?? 0x2a7de1, 0.75))), 0, 1.1, 0.43);
    for (const s of [-1, 1]) put(body, mesh(BOX, mat(0x163f78)), s * 0.17, 1.35, 0.18, 0.06, 0.5, 0.05);
    badgeAt = [0, 1.38, 0.415];
  } else if (L.bag === 'astro') {
    // מכל חמצן לבן על הגב
    put(body, mesh(rbox(0.56, 0.66, 0.3, 0.12), mat(0xe8e8e8, { roughness: 0.4 })), 0, 1.25, 0.3);
    for (const s of [-1, 1]) put(body, mesh(CYL, mat(0x9aa3ab, { metalness: 0.6, roughness: 0.3 })), s * 0.16, 1.62, 0.3, 0.05, 0.12, 0.05);
  } else if (L.badgeOnVest) badgeAt = [0, 1.32, 0.27];
  if (badgeAt && L.badge) {
    const badge = mesh(PLANE, new THREE.MeshStandardMaterial({ map: textLabel(L.badge, { w: 256, h: 96, bg: '#ffd34d', fg: '#3b2a00', border: '#fff3c4', size: 54 }), roughness: 0.5 }), false);
    put(body, badge, ...badgeAt, 0.36, 0.135, 1);
  }

  const arms = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group();
    p.position.set(s * 0.37, 1.48, 0);
    body.add(p);
    put(p, mesh(CAP, top), 0, -0.13, 0, 0.25, 0.17, 0.25);
    put(p, mesh(CAP, L.jacket || L.robe ? top : skin), 0, -0.38, 0, 0.18, 0.22, 0.18);
    put(p, mesh(SPH, skin), 0, -0.6, 0, 0.1);
    arms.push(p);
  }
  // ביד ימין: תיק מסמכים / מיקרופון / פטיש
  const hand = arms[1];
  if (L.bag === 'briefcase') {
    put(hand, mesh(rbox(0.42, 0.3, 0.12, 0.04), bag), 0, -0.86, 0);
    put(hand, mesh(TORUS(0.07, 0.015, Math.PI), mat(0x222222)), 0, -0.7, 0);
    put(hand, mesh(BOX, mat(0xc9a24a, { metalness: 0.6, roughness: 0.3 })), 0, -0.78, 0.065, 0.08, 0.04, 0.01);
  }
  if (L.mic) {
    put(hand, mesh(CYL, mat(0x222222)), 0, -0.72, -0.05, 0.03, 0.22, 0.03);
    put(hand, mesh(SPH, mat(0x777777, { metalness: 0.6, roughness: 0.3 })), 0, -0.88, -0.05, 0.07);
  }
  if (L.gavel) {
    const gv = new THREE.Group(); gv.position.set(0, -0.66, 0); hand.add(gv);
    put(gv, mesh(CYL, mat(0x6b3f1f)), 0, -0.12, 0, 0.025, 0.28, 0.025);
    const hd = put(gv, mesh(CYL, mat(0x8a5a33)), 0, -0.27, 0, 0.07, 0.2, 0.07);
    hd.rotation.z = Math.PI / 2;
  }
  const head = new THREE.Group();
  head.position.set(0, 1.9, 0);
  body.add(head);
  put(head, mesh(SPH, skin), 0, 0, 0, 0.37, 0.35, 0.35);
  const hairCap = put(head, mesh(HAIR_GEO, hair), 0, 0.02, 0.02, 0.39, 0.37, 0.38);
  hairCap.rotation.x = 0.55;
  const style = L.hairStyle || 'short';
  if (style === 'short') put(head, mesh(SPH, hair), 0, 0.08, 0.36, 0.14);
  if (style === 'ponytail') {
    put(head, mesh(SPH, hair), 0, 0.12, 0.38, 0.12);
    const pt = put(head, mesh(CAP, hair), 0, -0.12, 0.46, 0.11, 0.2, 0.11);
    pt.rotation.x = 0.35;
  }
  if (style === 'bun') put(head, mesh(SPH, hair), 0, 0.22, 0.32, 0.15);
  if (style === 'bob') {
    put(head, mesh(SPH, hair), 0, -0.06, 0.1, 0.4, 0.3, 0.36);
    put(head, mesh(SPH, hair), 0, 0.05, 0.34, 0.16);
  }
  if (style === 'side') {
    // תספורת קצרה עם שביל בצד
    put(head, mesh(SPH, hair), -0.12, 0.26, -0.05, 0.22, 0.1, 0.3);
    put(head, mesh(SPH, hair), 0, 0.02, 0.3, 0.28, 0.24, 0.12);
  }
  if (L.chefHat) {
    const hw = mat(0xffffff, { roughness: 0.7 });
    put(head, mesh(CYL, hw), 0, 0.36, 0, 0.3, 0.3, 0.3);
    for (const [x, z] of [[0, 0], [-0.13, 0.05], [0.13, 0.05], [0, -0.12], [0, 0.14]]) put(head, mesh(SPH, hw), x, 0.58, z, 0.2);
  }
  if (L.mask) {
    // מסכת עיניים (רצועה סביב הראש, עם חורים לעיניים — העיניים בולטות קדימה ממנה)
    const mk = put(head, mesh(memo('maskGeo', () => new THREE.CylinderGeometry(1, 1, 1, 28, 1, true)), mat(0x111111, { roughness: 0.5, side: THREE.DoubleSide })), 0, 0.04, 0, 0.365, 0.12, 0.345);
    mk.renderOrder = 1;
  }
  if (L.helmet) {
    // קסדת זכוכית שקופה סביב הראש
    put(head, mesh(SPH, memo('helmetMat', () => new THREE.MeshStandardMaterial({ color: 0xcfe8ff, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.28, depthWrite: false }))), 0, 0.02, 0, 0.55);
    put(head, mesh(TORUS(0.42, 0.06), mat(0xdddddd, { roughness: 0.4 })), 0, -0.36, 0).rotation.x = Math.PI / 2;
  }
  if (L.cap) {
    const cm = mat(L.cap, { roughness: 0.6 });
    const cp = put(head, mesh(HAIR_GEO, cm), 0, 0.08, 0, 0.4, 0.36, 0.4);
    cp.rotation.x = 0.1;
    put(head, mesh(rbox(0.42, 0.04, 0.3, 0.02), cm), 0, 0.16, -0.42);
  }
  if (L.glasses) {
    const gm = mat(L.glasses === 'sun' ? 0x111111 : 0x3a2a1a, { roughness: 0.2, metalness: 0.3 });
    for (const s of [-1, 1]) {
      if (L.glasses === 'sun') put(head, mesh(rbox(0.16, 0.1, 0.03, 0.02), gm), s * 0.13, 0.04, -0.36);
      else put(head, mesh(TORUS(0.075, 0.012), gm), s * 0.13, 0.03, -0.36);
    }
    put(head, mesh(BOX, gm), 0, 0.05, -0.36, 0.1, 0.02, 0.02);
  }
  for (const s of [-1, 1]) {
    put(head, mesh(SPH, skin), s * 0.36, -0.02, 0, 0.07, 0.09, 0.06);
    // פנים (בצד -z)
    put(head, mesh(SPH, mat(0xffffff, { roughness: 0.2 })), s * 0.13, 0.03, -0.3, 0.08, 0.09, 0.05);
    put(head, mesh(SPH, mat(0x1a1a1a, { roughness: 0.2 })), s * 0.13, 0.03, -0.345, 0.045, 0.05, 0.03);
    put(head, mesh(SPH, mat(0xff9a8a, { roughness: 0.8 })), s * 0.22, -0.09, -0.27, 0.06, 0.04, 0.03);
  }
  const smile = mesh(TORUS(0.09, 0.018, Math.PI), mat(0x7a2b2b));
  smile.rotation.z = Math.PI;
  put(head, smile, 0, -0.11, -0.335);

  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  root.userData = { body, legs, arms, head, cape: capeMesh };
  return root;
}

// ---------- יצורים ----------
function hash3(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
export function furGeo(r) {
  return memo('fur' + r, () => {
    let g = new THREE.IcosahedronGeometry(r, 3);
    g.deleteAttribute('normal');
    g.deleteAttribute('uv');
    g = mergeVertices(g);
    const p = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = hash3(Math.round(v.x * 500), Math.round(v.y * 500), Math.round(v.z * 500));
      v.multiplyScalar(1 + (n - 0.5) * 0.13);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  });
}
export const furMat = (color) => mat(color, { roughness: 0.95, flatShading: true });

export function eye(s) {
  const g = new THREE.Group();
  put(g, mesh(SPH, mat(0xffffff, { roughness: 0.15 })), 0, 0, 0, s);
  put(g, mesh(SPH, mat(0x16121c, { roughness: 0.15 })), 0, 0, s * 0.6, s * 0.52, s * 0.52, s * 0.45);
  put(g, mesh(SPH, mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 1 }), false), s * 0.2, s * 0.22, s * 0.95, s * 0.15);
  return g;
}
export function darker(hex, k = 0.7) {
  const c = new THREE.Color(hex);
  return c.multiplyScalar(k).getHex();
}

function creatureBase({ color, belly, r = 0.8 }) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const cy = r * 1.1 + 0.12;
  put(body, mesh(furGeo(r), furMat(color)), 0, cy, 0, 1, 1.1, 0.95);
  if (belly) put(body, mesh(SPH, mat(belly, { roughness: 0.9 })), 0, cy - r * 0.25, r * 0.62, r * 0.6, r * 0.66, r * 0.34);
  const eyes = [eye(r * 0.27), eye(r * 0.27)];
  eyes[0].position.set(-r * 0.34, cy + r * 0.38, r * 0.78);
  eyes[1].position.set(r * 0.34, cy + r * 0.38, r * 0.78);
  body.add(...eyes);
  const mouth = mesh(TORUS(r * 0.2, r * 0.045, Math.PI), mat(0x3a1020, { roughness: 0.5 }));
  mouth.rotation.z = Math.PI;
  put(body, mouth, 0, cy + r * 0.05, r * 0.93);
  const tongue = put(body, mesh(SPH, mat(0xff6f8e, { roughness: 0.6 })), 0, cy - r * 0.12, r * 0.9, r * 0.09, r * 0.05, r * 0.05);
  for (const s of [-1, 1]) put(g, mesh(SPH, furMat(darker(color))), s * r * 0.42, r * 0.14, r * 0.2, r * 0.33, r * 0.18, r * 0.44);
  const arms = [];
  for (const s of [-1, 1]) {
    const piv = new THREE.Group();
    piv.position.set(s * r * 0.93, cy + r * 0.12, 0.05);
    put(piv, mesh(CAP, furMat(color)), 0, -r * 0.42, 0, r * 0.42, r * 0.42, r * 0.42);
    put(piv, mesh(SPH, furMat(darker(color, 0.85))), 0, -r * 0.88, 0, r * 0.2);
    piv.rotation.z = s * 0.4;
    body.add(piv);
    arms.push(piv);
  }
  g.userData = { body, arms, eyes, cy, r, phase: Math.random() * 10, hold: [false, false], tongue };
  return g;
}
// מניח אביזר ביד: מרים את היד קדימה ומחזיר נקודת עיגון ביד
function hand(g, side, liftX = -0.9, liftZ = 0.1) {
  const { arms, r, hold } = g.userData;
  const i = side < 0 ? 0 : 1;
  hold[i] = true;
  arms[i].rotation.set(liftX, 0, side * liftZ);
  const a = new THREE.Group();
  a.position.set(0, -r * 0.9, 0);
  a.rotation.x = -liftX; // מיישר את האביזר לעולם
  arms[i].add(a);
  return a;
}
function addHorns(g, color = 0xfff1c9, size = 1) {
  const { body, cy, r } = g.userData;
  for (const s of [-1, 1]) {
    const h = put(body, mesh(CONE, mat(color, { roughness: 0.45 })), s * r * 0.48, cy + r * 1.02, 0, 0.14 * size, 0.4 * size, 0.14 * size);
    h.rotation.z = -s * 0.5;
  }
}
function gavel(scale = 1) {
  const g = new THREE.Group();
  const wood = mat(0x8a4b25, { roughness: 0.45 });
  put(g, mesh(CYL, wood), 0, 0, 0, 0.06 * scale, 0.9 * scale, 0.06 * scale);
  const head = put(g, mesh(CYL, wood), 0, 0.45 * scale, 0, 0.17 * scale, 0.5 * scale, 0.17 * scale);
  head.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) {
    const b = put(g, mesh(CYL, mat(0xd8a93b, { metalness: 0.7, roughness: 0.3 })), s * 0.16 * scale, 0.45 * scale, 0, 0.18 * scale, 0.05 * scale, 0.18 * scale);
    b.rotation.z = Math.PI / 2;
  }
  return g;
}
const tieGeo = () => memo('tie', () => {
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(0.2, -0.22); s.lineTo(0.3, -1.05); s.lineTo(0, -1.38); s.lineTo(-0.3, -1.05); s.lineTo(-0.2, -0.22); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
});
const stripeTex = () => memo('stripes', () => {
  const t = canvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#d9262c'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 14;
    for (let i = -2; i < 4; i++) { ctx.beginPath(); ctx.moveTo(i * 64 - 20, h + 20); ctx.lineTo(i * 64 + w + 20, -20); ctx.stroke(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2.2, 2.2);
  return t;
});

const ROLE_BUILD = {
  mk(r) {
    const g = creatureBase({ color: 0x9a6be0, belly: 0xdccbff, r });
    addHorns(g);
    const { body, cy } = g.userData;
    const tie = mesh(tieGeo(), new THREE.MeshStandardMaterial({ map: stripeTex(), roughness: 0.5 }));
    tie.scale.setScalar(1.0);
    put(body, tie, 0, cy - r * 0.2, r * 0.9);
    tie.rotation.x = -0.18;
    put(body, mesh(rbox(0.36, 0.26, 0.16, 0.06), mat(0xb81d22, { roughness: 0.5 })), 0, cy - r * 0.2, r * 0.95);
    return g;
  },
  minister(r) {
    const g = creatureBase({ color: 0x2bb3a3, belly: 0xbff2ea, r });
    const a = hand(g, 1, -0.5, 0.15);
    const bag = new THREE.Group();
    put(bag, mesh(rbox(1.05, 0.78, 0.5, 0.24), mat(0x7a4a2a, { roughness: 0.45 })), 0, -0.55, 0, 1, 1, 1.35);
    put(bag, mesh(TORUS(0.17, 0.045), mat(0x3b2412)), 0, -0.05, 0);
    put(bag, mesh(rbox(0.2, 0.12, 0.1, 0.03), mat(0xe0b54a, { metalness: 0.8, roughness: 0.3 })), 0, -0.3, 0.35);
    put(bag, mesh(BOX, mat(0x5a3218)), 0, -0.55, 0, 1.07, 0.06, 0.7);
    bag.position.set(0, 0, 0.15);
    a.add(bag);
    // עניבת פרפר
    const { body, cy } = g.userData;
    for (const s of [-1, 1]) put(body, mesh(CONE, mat(0x1d3557)), s * 0.12, cy - r * 0.28, r * 0.9, 0.11, 0.22, 0.08).rotation.z = s * Math.PI / 2;
    return g;
  },
  speaker(r) {
    const g = creatureBase({ color: 0xf2994a, belly: 0xffe0c2, r });
    const a = hand(g, 1, -2.3, 0.2);
    const gv = gavel(0.75);
    gv.position.y = 0.1;
    a.add(gv);
    const { body, cy } = g.userData;
    const sash = put(body, mesh(TORUS(r * 0.98, 0.07), mat(0x2b4ba8, { roughness: 0.5 })), 0, cy - 0.05, 0, 1, 1.05, 0.98);
    sash.rotation.set(Math.PI / 2, 0.6, 0);
    put(body, mesh(CYL, mat(0xe0b54a, { metalness: 0.8, roughness: 0.25 })), 0, cy + r * 1.08, 0, 0.32, 0.18, 0.32);
    return g;
  },
  judge(r) {
    const g = creatureBase({ color: 0x5b6fd6, belly: null, r });
    const { body, cy } = g.userData;
    put(body, mesh(new THREE.CylinderGeometry(0.62, 1.0, 1.3, 20), mat(0x1d1d26, { roughness: 0.7 })), 0, 0.72, 0, r, 1, r);
    put(body, mesh(CONE, mat(0xffffff, { roughness: 0.8 })), 0, cy - r * 0.32, r * 0.86, 0.16, 0.3, 0.08).rotation.x = Math.PI;
    const wig = mat(0xf3eee2, { roughness: 1 });
    const pts = [[0, 1.0, -0.1], [-0.4, 0.9, -0.1], [0.4, 0.9, -0.1], [-0.7, 0.6, 0], [0.7, 0.6, 0], [-0.82, 0.25, 0], [0.82, 0.25, 0], [-0.75, -0.08, -0.1], [0.75, -0.08, -0.1], [-0.2, 0.98, 0.3], [0.2, 0.98, 0.3], [0, 0.75, -0.55], [-0.5, 0.5, -0.6], [0.5, 0.5, -0.6]];
    for (const [x, y, z] of pts) put(body, mesh(SPH, wig), x * r, cy + y * r, z * r, r * 0.24);
    const a = hand(g, -1, -1.2, 0.1);
    a.add(gavel(0.7));
    return g;
  },
  comptroller(r) {
    const g = creatureBase({ color: 0x58b85c, belly: null, r });
    const { body, cy, eyes } = g.userData;
    const steel = mat(0xc9d1da, { metalness: 0.85, roughness: 0.28 });
    put(body, mesh(rbox(1.05, 0.8, 0.4, 0.16), steel), 0, cy - r * 0.35, r * 0.62);
    put(body, mesh(rbox(0.5, 0.08, 0.05, 0.02), mat(0xe0b54a, { metalness: 0.8, roughness: 0.3 })), 0, cy - r * 0.2, r * 0.84);
    for (const s of [-1, 1]) put(body, mesh(SPH, steel), s * r * 0.85, cy + r * 0.32, 0, r * 0.38, r * 0.24, r * 0.42);
    eyes[1].scale.setScalar(1.45);
    // זכוכית מגדלת מול העין הימנית
    const glass = new THREE.Group();
    put(glass, mesh(TORUS(0.34, 0.05), mat(0xe0b54a, { metalness: 0.8, roughness: 0.25 })), 0, 0, 0);
    const lens = put(glass, mesh(CYL, new THREE.MeshStandardMaterial({ color: 0xcfefff, transparent: true, opacity: 0.3, roughness: 0.05, metalness: 0.1 }), false), 0, 0, 0, 0.32, 0.03, 0.32);
    lens.rotation.x = Math.PI / 2;
    put(glass, mesh(CYL, mat(0x5a3218)), 0.34, -0.42, 0, 0.055, 0.55, 0.055).rotation.z = 0.7;
    glass.position.set(r * 0.34, cy + r * 0.38, r * 1.18);
    body.add(glass);
    const { arms } = g.userData;
    arms[1].rotation.set(-1.3, 0, 0.75);
    g.userData.hold[1] = true;
    return g;
  },
  journalist(r) {
    const g = creatureBase({ color: 0xf3c13a, belly: 0xfff1bd, r });
    const a = hand(g, 1, -1.55, -0.1);
    const mic = new THREE.Group();
    put(mic, mesh(CYL, mat(0x222222, { roughness: 0.4 })), 0, 0.15, 0, 0.07, 0.6, 0.07);
    put(mic, mesh(SPH, mat(0x777b80, { metalness: 0.7, roughness: 0.35 })), 0, 0.55, 0, 0.17);
    const flag = mesh(BOX, [mat(0xd62839), mat(0xd62839), mat(0xd62839), mat(0xd62839),
      new THREE.MeshStandardMaterial({ map: textLabel('חדשות', { w: 256, h: 160, bg: '#d62839', fg: '#ffffff', border: '#ffffff', size: 70 }) }), mat(0xd62839)]);
    put(mic, flag, 0, 0.3, 0, 0.3, 0.2, 0.2);
    mic.rotation.x = -0.5;
    a.add(mic);
    const { body, cy } = g.userData;
    const brown = mat(0x6b4a2b, { roughness: 0.7 });
    put(body, mesh(CYL, brown), 0, cy + r * 1.02, 0, r * 0.95, 0.05, r * 0.95);
    put(body, mesh(CYL, brown), 0, cy + r * 1.2, 0, r * 0.55, 0.38, r * 0.55);
    put(body, mesh(CYL, mat(0x2a1a0c)), 0, cy + r * 1.07, 0, r * 0.56, 0.08, r * 0.56);
    const card = mesh(PLANE, new THREE.MeshStandardMaterial({ map: textLabel('עיתונות', { w: 256, h: 112, bg: '#ffffff', fg: '#222', border: '#222', size: 56 }) }), false);
    put(body, card, 0, cy + r * 1.2, r * 0.56, 0.42, 0.18, 1);
    return g;
  },
  protester(r) {
    const g = creatureBase({ color: 0xf06aa0, belly: 0xffd0e4, r });
    const a = hand(g, 1, -2.7, 0.15);
    const sign = new THREE.Group();
    put(sign, mesh(CYL, mat(0xb07a45, { roughness: 0.7 })), 0, 0.55, 0, 0.05, 1.5, 0.05);
    const face = new THREE.MeshStandardMaterial({ map: textLabel('דמוקרטיה!', { w: 512, h: 320, bg: '#fff8e6', fg: '#c0182c', border: '#c0182c', size: 110 }), roughness: 0.8 });
    const board = mesh(BOX, [mat(0xfff8e6), mat(0xfff8e6), mat(0xfff8e6), mat(0xfff8e6), face, face]);
    put(sign, board, 0, 1.35, 0.06, 1.3, 0.8, 0.05);
    a.add(sign);
    const { body, cy } = g.userData;
    put(body, mesh(TORUS(r * 0.9, 0.06), mat(0x2bb3a3)), 0, cy + r * 0.72, 0, 1, 1, 0.98).rotation.x = Math.PI / 2;
    return g;
  },
};

export function makeCreature(role, name) {
  const r = 0.8;
  const g = ROLE_BUILD[role](r);
  const np = nameSprite(name);
  np.position.y = 2.85;
  g.add(np);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------- בוסים ----------
function angryBrows(g) {
  const { body, cy, r } = g.userData;
  for (const s of [-1, 1]) {
    const b = put(body, mesh(rbox(0.5, 0.1, 0.1, 0.04), mat(0x1a1014)), s * r * 0.34, cy + r * 0.72, r * 0.86);
    b.rotation.z = s * 0.35;
  }
}
const BOSS_BUILD = {
  bull(r) {
    const g = creatureBase({ color: 0x8e2a2a, belly: 0xd08a6a, r });
    const { body, cy } = g.userData;
    angryBrows(g);
    put(body, mesh(SPH, mat(0xe0a58a, { roughness: 0.7 })), 0, cy - r * 0.08, r * 0.86, r * 0.5, r * 0.32, r * 0.32);
    for (const s of [-1, 1]) put(body, mesh(SPH, mat(0x3a1414)), s * r * 0.16, cy - r * 0.05, r * 1.16, r * 0.07);
    put(body, mesh(TORUS(r * 0.17, r * 0.035), mat(0xf2c94c, { metalness: 0.9, roughness: 0.2 })), 0, cy - r * 0.28, r * 1.12);
    for (const s of [-1, 1]) {
      const horn = put(body, mesh(TORUS(r * 0.5, r * 0.11, Math.PI * 0.62), mat(0xfff1d6, { roughness: 0.4 })), s * r * 0.62, cy + r * 0.85, 0);
      horn.rotation.set(0, 0, s > 0 ? -0.2 : Math.PI + 0.2);
    }
    const gold = mat(0xf2c94c, { metalness: 0.9, roughness: 0.2 });
    put(body, mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.28, 16, 1, true), gold), 0, cy + r * 1.12, 0, r, 1, r);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      put(body, mesh(CONE, gold), Math.sin(a) * 0.38 * r, cy + r * 1.12 + 0.25, Math.cos(a) * 0.38 * r, 0.09, 0.25, 0.09);
    }
    return g;
  },
  stamp(r) {
    const g = creatureBase({ color: 0x6d5a9c, belly: 0xc9bdf0, r });
    const { body, cy } = g.userData;
    angryBrows(g);
    const a = hand(g, 1, -2.4, 0.25);
    const st = new THREE.Group();
    put(st, mesh(CYL, mat(0x3b2412, { roughness: 0.5 })), 0, 0.2, 0, 0.09, 0.6, 0.09);
    put(st, mesh(SPH, mat(0xc0182c, { roughness: 0.4 })), 0, 0.55, 0, 0.2);
    put(st, mesh(rbox(1.1, 0.3, 0.75, 0.08), mat(0x8a5a2b, { roughness: 0.5 })), 0, -0.1, 0);
    put(st, mesh(BOX, mat(0xc0182c)), 0, -0.28, 0, 1.0, 0.08, 0.66);
    st.rotation.x = Math.PI; // החותמת פונה למטה-קדימה
    st.position.y = 0.2;
    a.add(st);
    const label = mesh(PLANE, new THREE.MeshStandardMaterial({ map: textLabel('נדחה', { w: 256, h: 128, bg: '#fff8e6', fg: '#c0182c', border: '#c0182c', size: 80 }), roughness: 0.8 }), false);
    put(body, label, 0, cy - r * 0.35, r * 0.97, 0.75, 0.38, 1);
    label.rotation.z = -0.15;
    return g;
  },
  censor(r) {
    const g = creatureBase({ color: 0x2b3a67, belly: 0x8ea2d8, r });
    const { body, cy, eyes } = g.userData;
    angryBrows(g);
    const tape = mat(0xe8d9a8, { roughness: 0.85 });
    for (const s of [-1, 1]) put(body, mesh(BOX, tape), 0, cy + r * 0.02, r * 0.97, r * 0.8, r * 0.14, 0.04).rotation.z = s * 0.35;
    // משקפי שמש
    for (const e of eyes) put(body, mesh(rbox(0.5, 0.3, 0.08, 0.06), mat(0x0d0d12, { roughness: 0.2, metalness: 0.5 })), e.position.x, e.position.y, e.position.z + 0.2);
    put(body, mesh(BOX, mat(0x0d0d12)), 0, cy + r * 0.38, r * 1.0, 0.25, 0.05, 0.05);
    const a = hand(g, -1, -1.1, 0.1);
    const roll = put(a, mesh(TORUS(0.32, 0.16), tape), 0, 0, 0.1);
    roll.rotation.y = Math.PI / 2;
    return g;
  },
};
export function makeBoss(key, name) {
  const g = BOSS_BUILD[key](0.85);
  g.scale.setScalar(1.6);
  const np = nameSprite(name, '#ffb3b3');
  np.position.y = 3.05;
  np.scale.set(2.2, 0.55, 1);
  g.add(np);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export function animateCreature(g, t, excited = false) {
  const u = g.userData;
  if (!u || !u.body) return;
  const tt = t + u.phase;
  // (באותיות עם ציר סיבוב, הגוף יושב בהיסט -cy בתוך הציר)
  u.body.position.y = (u.spin ? -u.cy : 0) + (u.kind === 'roll' || u.kind === 'spin' ? 0 : Math.abs(Math.sin(tt * (excited ? 7 : 3.2))) * (excited ? 0.22 : 0.1));
  u.body.rotation.z = Math.sin(tt * 1.6) * 0.05;
  u.arms.forEach((a, i) => {
    if (u.hold[i]) return;
    const s = i === 0 ? -1 : 1;
    a.rotation.z = s * (0.45 + (excited ? 1.2 + Math.sin(tt * 12) * 0.5 : Math.sin(tt * 2.2 + i) * 0.15));
  });
  if (u.legs) u.legs.forEach((l, i) => { l.rotation.x = Math.sin(tt * (u.running ? 15 : 4) + i * Math.PI) * (u.running ? 0.75 : 0.12); });
  const blink = (tt % 3.7) < 0.12 ? 0.1 : 1;
  for (const e of u.eyes) e.scale.y = blink * (e.userData.sy || 1) * (e.scale.x);
}

// ---------- מכשולים ----------
function posts(g, h = 2.8) {
  const wood = mat(0x5b3a22, { roughness: 0.55 });
  const brass = mat(0xd8a93b, { metalness: 0.8, roughness: 0.3 });
  for (const s of [-1, 1]) {
    put(g, mesh(CYL, wood), s * 1.12, h / 2, 0, 0.09, h, 0.09);
    put(g, mesh(SPH, brass), s * 1.12, h + 0.05, 0, 0.14);
    put(g, mesh(CYL, brass), s * 1.12, 0.06, 0, 0.22, 0.12, 0.22);
  }
}
const OBST = {
  ballot() {
    const g = new THREE.Group();
    const front = new THREE.MeshStandardMaterial({ map: textLabel('קלפי', { w: 256, h: 160, bg: '#2a63c9', fg: '#ffffff', border: '#ffffff', size: 84 }), roughness: 0.5 });
    const blue = mat(0x2a63c9, { roughness: 0.5 });
    put(g, mesh(rbox(1.3, 0.92, 0.9, 0.08), blue), 0, 0.46, 0);
    const lab = put(g, mesh(PLANE, front), 0, 0.48, 0.456, 0.95, 0.56, 1);
    lab.castShadow = false;
    put(g, mesh(BOX, mat(0x112244)), 0, 0.925, 0, 0.6, 0.02, 0.08);
    const env = put(g, mesh(BOX, mat(0xf4e3b5, { roughness: 0.9 })), 0.05, 1.05, 0, 0.46, 0.3, 0.02);
    env.rotation.z = 0.12;
    return Object.assign(g, { userData: { type: 'low', h: 0.95, depth: 0.95 } });
  },
  barrier() {
    const g = new THREE.Group();
    const m = mat(0xf2c230, { roughness: 0.4, metalness: 0.3 });
    const W = 2.0;
    const top = put(g, mesh(CYL, m), 0, 0.98, 0, 0.05, W, 0.05); top.rotation.z = Math.PI / 2;
    const bot = put(g, mesh(CYL, m), 0, 0.25, 0, 0.05, W, 0.05); bot.rotation.z = Math.PI / 2;
    for (let i = 0; i <= 8; i++) put(g, mesh(CYL, m), -W / 2 + (i * W) / 8, 0.62, 0, 0.025, 0.74, 0.025);
    for (const s of [-1, 1]) {
      const foot = put(g, mesh(BOX, mat(0x333333)), s * 0.95, 0.04, 0, 0.08, 0.08, 0.7);
      foot.castShadow = true;
    }
    const sign = mesh(BOX, [m, m, m, m, new THREE.MeshStandardMaterial({ map: textLabel('עצור', { w: 256, h: 128, bg: '#c0182c', fg: '#fff', border: '#fff', size: 72 }) }), m]);
    put(g, sign, 0, 0.62, 0.04, 0.7, 0.34, 0.04);
    return Object.assign(g, { userData: { type: 'low', h: 1.0, depth: 0.6 } });
  },
  gavel() {
    const g = new THREE.Group();
    posts(g, 2.8);
    const wood = mat(0x8a4b25, { roughness: 0.4 });
    const handle = put(g, mesh(CYL, wood), -0.15, 1.75, 0, 0.1, 2.3, 0.1);
    handle.rotation.z = Math.PI / 2;
    const head = put(g, mesh(CYL, wood), 0.75, 1.75, 0, 0.38, 1.05, 0.38);
    head.rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) {
      const b = put(g, mesh(CYL, mat(0xd8a93b, { metalness: 0.75, roughness: 0.3 })), 0.75, 1.75, s * 0.36, 0.4, 0.1, 0.4);
      b.rotation.x = Math.PI / 2;
    }
    return Object.assign(g, { userData: { type: 'high', bottom: 1.3, depth: 0.85 } });
  },
  // פריטי בוסים
  ball() {
    const g = new THREE.Group();
    put(g, mesh(SPH, mat(0x2a2a30, { metalness: 0.7, roughness: 0.35 })), 0, 0.5, 0, 0.5);
    for (let i = 0; i < 4; i++) put(g, mesh(TORUS(0.12, 0.035), mat(0x888890, { metalness: 0.8, roughness: 0.3 })), 0.45 + i * 0.18, 0.12, 0).rotation.y = i % 2 ? Math.PI / 2 : 0;
    return Object.assign(g, { userData: { type: 'low', h: 0.95, depth: 1.0 } });
  },
  chainbar() {
    const g = new THREE.Group();
    posts(g, 2.8);
    const ch = mat(0x888890, { metalness: 0.8, roughness: 0.3 });
    for (let i = 0; i < 9; i++) put(g, mesh(TORUS(0.13, 0.04), ch), -1.0 + i * 0.25, 1.75, 0).rotation.y = i % 2 ? Math.PI / 2 : 0;
    put(g, mesh(rbox(0.6, 0.5, 0.2, 0.05), mat(0x8e2a2a)), 0, 1.6, 0.05);
    return Object.assign(g, { userData: { type: 'high', bottom: 1.3, depth: 0.6 } });
  },
  stamp() {
    const g = new THREE.Group();
    put(g, mesh(rbox(1.25, 0.55, 0.9, 0.08), mat(0x8a5a2b, { roughness: 0.5 })), 0, 0.3, 0);
    put(g, mesh(CYL, mat(0x3b2412)), 0, 0.75, 0, 0.1, 0.45, 0.1);
    put(g, mesh(SPH, mat(0xc0182c, { roughness: 0.4 })), 0, 1.0, 0, 0.2);
    put(g, mesh(BOX, mat(0xc0182c)), 0, 0.03, 0, 1.15, 0.06, 0.8);
    return Object.assign(g, { userData: { type: 'low', h: 0.95, depth: 0.95 } });
  },
  banner() {
    const g = new THREE.Group();
    posts(g, 2.8);
    const face = new THREE.MeshStandardMaterial({ map: textLabel('נדחה', { w: 512, h: 220, bg: '#fff8e6', fg: '#c0182c', border: '#c0182c', size: 130 }), roughness: 0.8, side: THREE.DoubleSide });
    put(g, mesh(PLANE, face), 0, 2.05, 0, 2.2, 1.3, 1);
    return Object.assign(g, { userData: { type: 'high', bottom: 1.35, depth: 0.5 } });
  },
  taperoll() {
    const g = new THREE.Group();
    put(g, mesh(TORUS(0.45, 0.22), mat(0xe8d9a8, { roughness: 0.85 })), 0, 0.67, 0);
    return Object.assign(g, { userData: { type: 'low', h: 0.95, depth: 0.7 } });
  },
  tapestrip() {
    const g = new THREE.Group();
    posts(g, 2.8);
    const face = new THREE.MeshStandardMaterial({ map: textLabel('מצונזר', { w: 512, h: 128, bg: '#111', fg: '#e8d9a8', border: '#e8d9a8', size: 84 }), roughness: 0.8, side: THREE.DoubleSide });
    put(g, mesh(PLANE, face), 0, 1.75, 0, 2.3, 0.6, 1);
    const st = put(g, mesh(BOX, mat(0xe8d9a8, { roughness: 0.85 })), 0, 2.25, 0, 2.3, 0.22, 0.03);
    st.rotation.z = 0.08;
    return Object.assign(g, { userData: { type: 'high', bottom: 1.4, depth: 0.5 } });
  },
};
export function makeObstacle(kind) {
  const g = OBST[kind]();
  g.traverse((o) => { if (o.isMesh && o.castShadow !== false) o.castShadow = true; });
  return g;
}

// ---------- מטבע מנדט ----------
const coinFace = () => canvasTex(256, 256, (ctx, w, h) => {
  const cx = w / 2;
  const grd = ctx.createRadialGradient(cx - 30, cx - 40, 10, cx, cx, 128);
  grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.55, '#d9dee4'); grd.addColorStop(1, '#9aa3ad');
  ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(cx, cx, 128, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 14; ctx.strokeStyle = '#d4a632'; ctx.beginPath(); ctx.arc(cx, cx, 116, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 3; ctx.strokeStyle = '#8a6a14'; ctx.beginPath(); ctx.arc(cx, cx, 104, 0, Math.PI * 2); ctx.stroke();
  // מבנה הכנסת: גג שטוח, עמודים ומדרגות
  ctx.fillStyle = '#c9971f';
  ctx.fillRect(58, 70, 140, 14);
  ctx.fillRect(66, 84, 124, 6);
  for (let i = 0; i < 10; i++) ctx.fillRect(70 + i * 12.4, 92, 6, 44);
  ctx.fillRect(62, 136, 132, 7);
  ctx.fillRect(54, 145, 148, 7);
  ctx.strokeStyle = '#6f5410'; ctx.lineWidth = 2; ctx.strokeRect(58, 70, 140, 14);
  ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `800 40px ${FONT}`;
  ctx.fillStyle = '#7a5a0e'; ctx.fillText('מנדט', cx + 1, 182);
  ctx.fillStyle = '#e2b13c'; ctx.fillText('מנדט', cx, 180);
}, 'coin');
export function makeCoin() {
  const parts = memo('coinParts', () => ({
    face: new THREE.MeshStandardMaterial({ map: coinFace(), metalness: 0.55, roughness: 0.3 }),
    rim: new THREE.MeshStandardMaterial({ color: 0xe3b341, metalness: 0.9, roughness: 0.25 }),
    side: new THREE.CylinderGeometry(0.44, 0.44, 0.1, 28, 1, true),
    disc: new THREE.CircleGeometry(0.44, 28),
  }));
  const g = new THREE.Group();
  const s = mesh(parts.side, parts.rim);
  s.rotation.x = Math.PI / 2;
  g.add(s);
  const f = mesh(parts.disc, parts.face, false);
  f.position.z = 0.051;
  g.add(f);
  const b = mesh(parts.disc, parts.face, false);
  b.position.z = -0.051;
  b.rotation.y = Math.PI;
  g.add(b);
  return g;
}

// ---------- שטר דולר (מטבע מצב האנגלית) — עיצוב גנרי, לא העתק של שטר אמיתי ----------
const billFace = () => canvasTex(256, 128, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#cfe8c4'); g.addColorStop(0.5, '#9fcf8f'); g.addColorStop(1, '#6fae63');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#2e6b33'; ctx.lineWidth = 6; ctx.strokeRect(6, 6, w - 12, h - 12);
  ctx.lineWidth = 2; ctx.strokeRect(14, 14, w - 28, h - 28);
  // עיגול מרכזי עם $
  ctx.fillStyle = '#e8f5df'; ctx.beginPath(); ctx.ellipse(w / 2, h / 2, 42, 40, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2e6b33'; ctx.lineWidth = 3; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1f5a27'; ctx.font = `900 64px ${FONT}`; ctx.fillText('$', w / 2, h / 2 + 3);
  ctx.font = `800 26px ${FONT}`;
  for (const [x, y] of [[34, 34], [w - 34, 34], [34, h - 32], [w - 34, h - 32]]) ctx.fillText('1', x, y);
  ctx.font = `700 13px ${FONT}`; ctx.fillText('CATCH IT DOLLAR', w / 2, 22);
}, 'bill');
export function makeDollar() {
  const parts = memo('billParts', () => ({
    face: new THREE.MeshStandardMaterial({ map: billFace(), roughness: 0.65, side: THREE.DoubleSide }),
    geo: (() => {
      // שטר מעט מקומר, כמו שטר אמיתי שמתנופף
      const geo = new THREE.PlaneGeometry(1.15, 0.56, 8, 1);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / 1.15) * Math.PI) * 0.06);
      geo.computeVertexNormals();
      return geo;
    })(),
  }));
  const g = new THREE.Group();
  const m = mesh(parts.geo, parts.face);
  m.rotation.z = 0.12;
  g.add(m);
  return g;
}

// ---------- שער תשובות ----------
export function drawBoard(b, text, color, state) {
  const { ctx, w, h } = b;
  ctx.clearRect(0, 0, w, h);
  roundRect(ctx, 8, 8, w - 16, h - 16, 34);
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, state === 'blocked' ? '#3a1c22' : '#2d2140');
  grad.addColorStop(1, state === 'blocked' ? '#1d0e12' : '#17111f');
  ctx.fillStyle = grad; ctx.fill();
  ctx.lineWidth = 14; ctx.strokeStyle = state === 'blocked' ? '#7a3340' : color; ctx.stroke();
  ctx.direction = /[\u0590-\u05FF]/.test(text) ? 'rtl' : 'ltr'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (state === 'blocked') {
    ctx.fillStyle = '#ff6b6b';
    ctx.font = `800 110px ${FONT}`;
    ctx.fillText('✕', w / 2, h / 2 - 20);
    ctx.font = `700 40px ${FONT}`;
    ctx.fillText('אין מעבר', w / 2, h / 2 + 70);
  } else {
    const { lines, s } = fitText(ctx, text, w - 70, h - 60, 66, 24, 700);
    ctx.fillStyle = state === 'out' ? 'rgba(255,255,255,0.25)' : '#ffffff';
    const lh = s * 1.15;
    lines.forEach((l, i) => ctx.fillText(l, w / 2, h / 2 + 4 + (i - (lines.length - 1) / 2) * lh));
    if (state === 'out') {
      ctx.strokeStyle = 'rgba(255,90,90,0.9)'; ctx.lineWidth = 12;
      ctx.beginPath(); ctx.moveTo(60, 50); ctx.lineTo(w - 60, h - 50); ctx.moveTo(w - 60, 50); ctx.lineTo(60, h - 50); ctx.stroke();
    }
  }
  b.tex.needsUpdate = true;
}

export function makeGate(lanes, laneX, colors) {
  const g = new THREE.Group();
  const marble = mat(0xf1e7d6, { roughness: 0.35 });
  const gold = mat(0xd8a93b, { metalness: 0.8, roughness: 0.28 });
  const red = mat(0x7a1f2b, { roughness: 0.5 });
  for (const s of [-1, 1]) {
    put(g, mesh(rbox(0.75, 6.1, 0.75, 0.12), marble), s * 4.25, 3.05, 0);
    put(g, mesh(rbox(1.0, 0.3, 1.0, 0.08), gold), s * 4.25, 0.15, 0);
  }
  put(g, mesh(rbox(9.6, 0.6, 0.8, 0.12), red), 0, 6.3, 0);
  put(g, mesh(BOX, gold), 0, 6.0, 0, 9.65, 0.07, 0.84);
  put(g, mesh(BOX, gold), 0, 6.6, 0, 9.65, 0.07, 0.84);
  const boards = [];
  lanes.forEach((opt, i) => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 300;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false });
    const plane = mesh(new THREE.PlaneGeometry(2.3, 1.35), m, false);
    plane.position.set(laneX[i], 4.85, 0.45);
    g.add(plane);
    for (const s of [-1, 1]) put(g, mesh(CYL, gold, false), laneX[i] + s * 0.8, 5.8, 0.42, 0.025, 0.6, 0.025);
    const b = { ctx: c.getContext('2d'), w: 512, h: 300, tex, mat: m, plane };
    drawBoard(b, opt ? opt.text : '', colors[i], opt ? 'normal' : 'blocked');
    boards.push(b);
    // פס צבעוני ברצפה
    const strip = mesh(PLANE, new THREE.MeshBasicMaterial({ color: opt ? colors[i] : '#7a3340', transparent: true, opacity: 0.85, toneMapped: false }), false);
    strip.rotation.x = -Math.PI / 2;
    put(g, strip, laneX[i], 0.03, 0, 2.1, 0.7, 1);
    if (!opt) {
      const field = mesh(PLANE, new THREE.MeshBasicMaterial({ color: 0xff3b4e, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }), false);
      put(g, field, laneX[i], 1.6, 0, 2.2, 3.2, 1);
    }
  });
  g.userData = { boards };
  return g;
}
export function redrawGate(gate, colors) {
  gate.lanes.forEach((opt, i) => {
    drawBoard(gate.mesh.userData.boards[i], opt ? opt.text : '', colors[i], !opt ? 'blocked' : opt.out ? 'out' : 'normal');
  });
}
export function markGate(gate, chosen) {
  gate.lanes.forEach((opt, i) => {
    const b = gate.mesh.userData.boards[i];
    if (!opt) return;
    if (opt.correct) b.mat.color.set(0x9dffb0);
    else if (i === chosen) b.mat.color.set(0xff8f8f);
    else b.mat.color.set(0x777777);
  });
}
export function disposeGate(gate) {
  for (const b of gate.mesh.userData.boards) { b.tex.dispose(); b.mat.dispose(); b.plane.geometry.dispose(); }
}
