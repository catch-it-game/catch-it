import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as Audio from './audio.js';
// מנוע המשחק: תנועה, מסלולים, חיים, ניקוד, מטבעות, חנות ושערי שאלה.
// כל התוכן (שאלות, עולם, מכשולים, בוסים, צבעים, מסיחים) מגיע מאובייקט ה-mode (js/modes/).
import { shuffle, rand, pick } from './util.js';
import * as Board from './leaderboard.js';
import * as M from './models.js';
import { World } from './world.js';
import { MODES, MODE_LIST } from './modes/index.js';
import { CATEGORIES, DIRECTIONS } from './modes/english.js';

// ---------- קבועים ----------
const LANE_X = [-2.4, 0, 2.4];
// מהירות: עולה כל הזמן, ובכל מעבר אזור יש קפיצת מהירות נוספת (עד MAX_SPEED)
const BASE_SPEED = 12, MAX_SPEED = 34, ACCEL = 0.1, ZONE_BOOST = 1.6;
const READ_TIME = 6.8;            // שניות קריאה לפני השער
const JUMP_V = 9.6, GRAV = 27, SLIDE_T = 0.75;
const MAX_MULT = 10;
// מחירים גבוהים בכוונה — צריך כמה ריצות טובות כדי לקנות
const SHOP = [
  { id: 'save',   name: 'הצלת חיים',   price: 150, icon: '❤️', desc: 'כשנגמרים החיים — ממשיכים מאותה נקודה עם לב אחד.' },
  { id: 'idk',    name: '50/50 — לא יודע', price: 60, icon: '🤷', desc: 'מוחק תשובה שגויה (או שתיים) בשאלה שעל המסך. מקש Q.' },
  { id: 'shield', name: 'מגן רצף',     price: 90, icon: '🛡️', desc: 'אחרי טעות אחת — הרצף והמכפיל נשמרים. מופעל אוטומטית.' },
  { id: 'magnet', name: 'מגנט מטבעות', price: 120, icon: '🧲', desc: 'מושך אליך מטבעות למשך 10 שניות. מקש E.' },
];
const price = (id) => SHOP.find((s) => s.id === id).price;

// ---------- שמירה ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem('civrun.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('civrun.' + k, JSON.stringify(v)); } catch { /* מצב פרטי */ } },
};
// המרה חד-פעמית מהגרסה עם מצב אחד: best → best.civics, qstats → qstats.civics
try {
  for (const k of ['best', 'qstats']) {
    const old = localStorage.getItem('civrun.' + k);
    if (old != null && localStorage.getItem('civrun.' + k + '.civics') == null) localStorage.setItem('civrun.' + k + '.civics', old);
    localStorage.removeItem('civrun.' + k);
  }
} catch { /* מצב פרטי */ }

// ארנק נפרד לכל מקצוע: מנדטים באזרחות, דולרים באנגלית. (הארנק המשותף הישן עובר לאזרחות, שם נאספו מנדטים)
const wallets = { civics: store.get('wallet.civics', null), english: store.get('wallet.english', 0) };
if (wallets.civics == null) { wallets.civics = store.get('wallet', 0); store.set('wallet.civics', wallets.civics); try { localStorage.removeItem('civrun.wallet'); } catch { /* */ } }
const walletOf = (id) => wallets[id] || 0;
// כמה מטבעות נאספו בסך הכול בכל מקצוע (לא יורד כשקונים) — לפיו נפתחים מסלולים
const earned = {};
for (const id of ['civics', 'english']) { earned[id] = store.get('earned.' + id, null); if (earned[id] == null) { earned[id] = walletOf(id); store.set('earned.' + id, earned[id]); } }
const inv = Object.assign({ save: 0, idk: 0, shield: 0, magnet: 0 }, store.get('inv', {}));
const bestOf = (id) => store.get('best.' + id, 0); // שיא נפרד לכל מצב
// סטטיסטיקה לכל שאלה, לכל מצב: c = נכונות, w = שגויות, last = האם התשובה האחרונה נכונה
const statsCache = {};
const statsOf = (id) => (statsCache[id] ||= store.get('qstats.' + id, {}));
const saveInv = () => store.set('inv', inv);
const saveWallet = () => { store.set('wallet.civics', wallets.civics); store.set('wallet.english', wallets.english); };
// סקינים: אילו נקנו ואיזה נבחר
const ownedSkins = new Set(['citizen', ...store.get('skins', [])]);
let skinId = ownedSkins.has(store.get('skin', 'citizen')) ? store.get('skin', 'citizen') : 'citizen';

// ---------- סאונד ----------
const sfx = (() => {
  // האפקטים עוברים בערוץ האפקטים של audio.js (עוצמה והשתקה נפרדות מהמוזיקה)
  function tone(f, d, { type = 'sine', vol = 0.12, to = null, delay = 0 } = {}) {
    if (!Audio.sfxOn()) return;
    const a = Audio.context(); if (!a) return;
    const t0 = a.currentTime + delay;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + d);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    o.connect(g).connect(Audio.sfxOut());
    o.start(t0); o.stop(t0 + d + 0.03);
  }
  let lastCoin = 0;
  return {
    unlock() { Audio.unlock(); },
    coin() { const n = performance.now(); if (n - lastCoin < 45) return; lastCoin = n; tone(1320, 0.08, { type: 'square', vol: 0.04 }); tone(1980, 0.1, { type: 'square', vol: 0.035, delay: 0.05 }); },
    jump() { tone(360, 0.18, { type: 'triangle', to: 760, vol: 0.08 }); },
    slide() { tone(480, 0.22, { type: 'sawtooth', to: 160, vol: 0.035 }); },
    swish() { tone(700, 0.07, { type: 'triangle', to: 480, vol: 0.04 }); },
    correct() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.1, delay: i * 0.07 })); },
    wrong() { tone(240, 0.4, { type: 'sawtooth', to: 110, vol: 0.09 }); },
    hit() { tone(150, 0.3, { type: 'square', to: 55, vol: 0.12 }); },
    power() { tone(600, 0.25, { to: 1300, vol: 0.09 }); },
    buy() { tone(880, 0.1, { type: 'triangle', vol: 0.08 }); tone(1320, 0.14, { type: 'triangle', vol: 0.08, delay: 0.08 }); },
    boss() { [196, 185, 175, 147].forEach((f, i) => tone(f, 0.3, { type: 'sawtooth', vol: 0.07, delay: i * 0.17 })); },
  };
})();

// ---------- רנדר ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color();
scene.fog = new THREE.Fog(0, 50, 180);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 400);
camera.position.set(0, 3.8, 7);

const hemi = new THREE.HemisphereLight();
scene.add(hemi);
const sun = new THREE.DirectionalLight();
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 22, bottom: -14, near: 1, far: 70 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const fill = new THREE.PointLight(0xffffff, 1, 30, 1.6);
scene.add(fill);

const world = new World(scene);

// ---------- מצב משחק נוכחי ----------
let mode = MODES.civics;
let menuDeco = [];
function applyMode(m) {
  mode = m;
  const e = m.theme.env;
  scene.background.set(e.fog);
  scene.fog.color.set(e.fog);
  scene.fog.near = e.near; scene.fog.far = e.far;
  hemi.color.set(e.hemi[0]); hemi.groundColor.set(e.hemi[1]); hemi.intensity = e.hemi[2];
  sun.color.set(e.sun[0]); sun.intensity = e.sun[1];
  fill.color.set(e.fill[0]); fill.intensity = e.fill[1];
  renderer.toneMappingExposure = e.exposure;
  world.setTheme(m.theme);
  document.body.dataset.coin = m.coin?.icon || 'mandate'; // אייקון המטבע ב-HUD לפי המקצוע
  m.palette.lanes.forEach((c, i) => document.documentElement.style.setProperty(`--l${i}`, c));
  for (const d of menuDeco) { scene.remove(d); if (d.userData.recycle) d.userData.recycle(); }
  menuDeco = m.menuDeco ? m.menuDeco() : [];
  for (const d of menuDeco) scene.add(d);
}
let player = M.makePlayer(skinId);
scene.add(player);
function setSkin(id) {
  if (!ownedSkins.has(id)) return;
  skinId = id;
  store.set('skin', id);
  const at = player.position.clone(), rot = player.rotation.y;
  scene.remove(player);
  player = M.makePlayer(id);
  player.position.copy(at); player.rotation.y = rot;
  scene.add(player);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.fov = camera.aspect < 0.8 ? 74 : 62;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
window.dispatchEvent(new Event('resize'));

// הגייה (רק במצב שתומך בה, ולא כשהצליל כבוי)
function say(text) { if (mode.say) mode.say(text, !Audio.settings.sfxOn); }

// ---------- מצב המשחק ----------
const G = {
  mode: 'menu', clock: 0, anim: 0,
  objects: [], coins: [], gates: [],
};
function resetRun(practice = null) {
  for (const o of G.objects) dropObj(o);
  for (const c of G.coins) scene.remove(c.mesh);
  for (const g of G.gates) { scene.remove(g.mesh); M.disposeGate(g); }
  if (G.boss) scene.remove(G.boss.mesh);
  Object.assign(G, {
    dist: 0, time: 0, speed: BASE_SPEED, lives: 3, score: 0, streak: 0, coinsRun: 0,
    correct: 0, wrong: 0, wrongList: [], crashList: [], learnedRun: [], invuln: 0, magnet: 0, shake: 0,
    lane: 1, x: 0, y: 0, vy: 0, grounded: true, sliding: 0, slideQueued: false,
    objects: [], coins: [], gates: [], activeGate: null,
    lastGateAt: 0, nextGateAt: 125, gateCount: 0,
    boss: null, bossPlan: null, zone: 'corridor',
    deck: [], due: [], learning: new Map(), recent: [], qCounter: 0, revives: 0,
    practice, pool: mode.items.length ? mode.pool(practice) : [], submitted: false,
  });
  world.reset();
  world.setOrder(trackOrder(mode));
  G.zone = world.zoneAt(0);
  hud.lastQ = null;
}

// ---------- בחירת שאלות + חזרה מרווחת ----------
function pickQuestion(bossKey) {
  G.qCounter++;
  // בנושא קטן (למשל 2 שאלות) חלון "לא לחזור מיד" קטן יותר
  const win = Math.max(0, Math.min(5, G.pool.length - 1));
  const take = (id) => { G.recent.push(id); while (G.recent.length > win) G.recent.shift(); return id; };
  if (bossKey) {
    const ids = mode.bosses.list[bossKey].qids.filter((id) => G.pool.includes(id));
    const di = G.due.findIndex((x) => ids.includes(x.id));
    if (di >= 0) return take(G.due.splice(di, 1)[0].id);
    const fresh = ids.filter((id) => !G.recent.includes(id));
    return take((fresh.length ? fresh : ids)[Math.floor(Math.random() * (fresh.length ? fresh.length : ids.length))]);
  }
  const di = G.due.findIndex((x) => x.at <= G.qCounter && !G.recent.slice(-Math.min(2, win)).includes(x.id));
  if (di >= 0) return take(G.due.splice(di, 1)[0].id);
  for (let tries = 0; tries < 40; tries++) {
    if (!G.deck.length) G.deck = shuffle([...G.pool]);
    const id = G.deck.pop();
    // פריט "נלמד" (N נכונות ברצף) מופיע פחות: מדלגים עליו ברוב הפעמים
    if (isLearned(id) && Math.random() < 0.7 && tries < 30) continue;
    if (!G.recent.includes(id) && !G.due.some((x) => x.id === id)) return take(id);
  }
  if (!G.deck.length) G.deck = shuffle([...G.pool]);
  return take(G.deck.pop());
}
function registerAnswer(id, ok) {
  const qstats = statsOf(mode.id);
  const s = qstats[id] || (qstats[id] = { c: 0, w: 0, last: false });
  if (ok) s.c++; else s.w++;
  s.last = ok;
  s.s = ok ? (s.s || 0) + 1 : 0;           // רצף נכונות
  if (ok && mode.learnedAfter && s.s === mode.learnedAfter) toastLearned(id);
  store.set('qstats.' + mode.id, qstats);
  if (!ok) {
    G.due = G.due.filter((x) => x.id !== id);
    G.due.push({ id, at: G.qCounter + 3 });   // חוזרת אחרי ~3 שאלות
    G.learning.set(id, 1);
  } else if (G.learning.get(id) === 1) {
    G.due.push({ id, at: G.qCounter + 8 });   // חזרה נוספת, רחוקה יותר
    G.learning.set(id, 2);
  } else {
    G.learning.delete(id);
  }
}
function isLearned(id) {
  if (!mode.learnedAfter) return false;
  const s = statsOf(mode.id)[id];
  return !!(s && (s.s || 0) >= mode.learnedAfter);
}
let learnedNote = null;
function toastLearned(id) { learnedNote = mode.get(id); if (!G.learnedRun.includes(id)) G.learnedRun.push(id); }

// ---------- יצירת תוכן לפני השחקן ----------
function addObj(o) {
  o.mesh.position.set(o.x, o.y || 0, -o.d);
  scene.add(o.mesh);
  G.objects.push(o);
  return o;
}
function placeObstacle(lane, kind, d) {
  const gate = G.rowGate;
  const mesh = mode.makeObstacle ? mode.makeObstacle(kind, gate && gate.q) : M.makeObstacle(kind);
  const u = mesh.userData;
  return addObj({
    kind: 'obs', type: u.type, h: u.h, bottom: u.bottom, depth: u.depth, d, x: LANE_X[lane], lane, mesh,
    creature: !!u.body, run: u.run || 0, travel: 0, gate,
  });
}
// הסרת אובייקט מהסצנה (ואם הוא שייך למאגר — החזרה אליו)
function dropObj(o) {
  scene.remove(o.mesh);
  if (o.mesh.userData.recycle) o.mesh.userData.recycle();
}
function addCoin(x, y, d) {
  const mesh = mode.coin?.kind === 'dollar' ? M.makeDollar() : M.makeCoin();
  mesh.position.set(x, y, -d);
  mesh.rotation.y = d * 0.6;
  scene.add(mesh);
  G.coins.push({ x, y, d, mesh, mag: false });
}
function coinLine(lane, d0, n, spacing = 2.2) {
  for (let i = 0; i < n; i++) addCoin(LANE_X[lane], 1.0, d0 + i * spacing);
}
function coinArc(lane, dc) {
  const n = 6, span = 7;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    addCoin(LANE_X[lane], 1.0 + Math.sin(t * Math.PI) * 1.4, dc - span / 2 + t * span);
  }
}
function spawnRow(d, simple) {
  const { low: LOW, high: HIGH } = mode.obstacles;
  const diff = Math.min(1, d / 2500);
  const lanes = shuffle([0, 1, 2]);
  const r = Math.random();
  let used = [];
  if (simple || r < 0.5 - diff * 0.25) {
    used = [lanes[0]];
    const solo = mode.obstacles.solo;
    const k = solo && Math.random() < 0.35 ? pick(solo) : Math.random() < 0.6 ? pick(LOW) : pick(HIGH);
    placeObstacle(lanes[0], k, d);
  } else if (r < 0.82) {
    used = [lanes[0], lanes[1]];
    placeObstacle(lanes[0], pick(LOW), d);
    placeObstacle(lanes[1], Math.random() < 0.5 ? pick(LOW) : pick(HIGH), d);
  } else {
    used = [0, 1, 2];
    const high = Math.random() < 0.45;
    for (const l of used) placeObstacle(l, high ? pick(HIGH) : pick(LOW), d);
  }
  const free = [0, 1, 2].filter((l) => !used.includes(l));
  if (free.length && Math.random() < 0.6) coinLine(pick(free), d - 5, 5);
  else if (Math.random() < 0.45) {
    const lowObj = G.objects.filter((o) => o.d === d && o.type === 'low');
    if (lowObj.length) coinArc(lowObj[0].lane, d);
  }
}
// ---------- דפוסי מכשולים (מצב אנגלית) ----------
// חוקים: בכל שורה תמיד יש דרך לעבור (לעולם לא שלושה מסלולים "חוסמים" באותו מקום),
// הצפיפות עולה עם המהירות, ולפני כל שער נשאר אזור פנוי כדי לבחור תשובה בלי להתחמק.
function wallRow(d, free) {
  const { low: LOW, high: HIGH } = mode.obstacles;
  for (const l of [0, 1, 2]) if (l !== free) placeObstacle(l, Math.random() < 0.5 ? pick(LOW) : pick(HIGH), d);
}
function spawnPatterns(a, b) {
  const O = mode.obstacles;
  const diff = Math.min(1, Math.max(0, (G.speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED)));
  // מרווח בזמן בין שורות: ~1.4 שנ׳ בהתחלה, ~1.15 שנ׳ במהירות מרבית — צפוף יותר ככל שמהר יותר.
  // (הורדנו צפיפות לבקשת השחקן; תמיד יותר מזמן קפיצה אחת, ~0.71 שנ׳)
  const rowGap = Math.max(15, G.speed * (1.4 - diff * 0.25));
  const clear = Math.max(24, G.speed * 1.25);                       // אזור פנוי לפני השער
  const end = b - clear;
  let d = a + (a === 0 ? 38 : 16);
  let free = rand(3);
  const before = G.objects.length;
  while (d < end) {
    const r = Math.random();
    const room = end - d;
    if (r < 0.08 + diff * 0.07 && room > rowGap * 2.6) {
      // זיגזג: שלוש שורות, המסלול הפנוי זז בכל פעם במסלול אחד
      const step = Math.max(11, G.speed * 0.78);
      for (let k = 0; k < 3; k++) {
        free = free === 0 ? 1 : free === 2 ? 1 : (Math.random() < 0.5 ? 0 : 2);
        wallRow(d, free);
        coinLine(free, d - 1.5, 2, 1.6);
        d += step;
      }
      d += rowGap * 0.6;
    } else if (r < 0.17 + diff * 0.1 && room > rowGap * 2) {
      // קפיצה ואז החלקה: שורה נמוכה מלאה, ואחריה שורה גבוהה מלאה (אחרי שנוחתים)
      for (const l of [0, 1, 2]) placeObstacle(l, pick(O.low), d);
      const d2 = d + Math.max(13, G.speed * 0.95);
      for (const l of [0, 1, 2]) placeObstacle(l, pick(O.high), d2);
      coinArc(rand(3), d);
      d = d2 + rowGap;
    } else if (r < 0.55) {
      // קיר: שני מסלולים חסומים, אחד פנוי
      // (בערך בחצי מהפעמים — רק מכשול אחד בשורה, כדי שיהיה מרווח לנשום)
      free = rand(3);
      if (Math.random() < 0.45) placeObstacle(pick([0, 1, 2].filter((l) => l !== free)), Math.random() < 0.5 ? pick(O.low) : pick(O.high), d);
      else wallRow(d, free);
      if (Math.random() < 0.6) coinLine(free, d - 4, 4);
      d += rowGap;
    } else if (r < 0.8) {
      // מכשול מיוחד בודד (רצה / מתגלגלת / קופצת / מסתובבת), עם מרווח לפניו כי חלקם זזים
      const k = pick(O.special);
      const U = { roll: 12, runner: 6 }[k] || 0;
      if (U && G.objects.length > before) d += U;   // אות שזזה לא נכנסת לשורה שלפניה
      if (d >= end) break;
      const lane = k === 'hop' ? 1 : rand(3);
      placeObstacle(lane, k, d);
      if (k !== 'hop' && Math.random() < 0.25) {
        // לפעמים גם מכשול רגיל במסלול אחר — אבל תמיד נשאר מסלול פנוי
        const other = [0, 1, 2].filter((l) => l !== lane);
        placeObstacle(pick(other), pick(O.low), d + (k === 'roll' ? 0 : 0));
      }
      d += rowGap + (k === 'hop' ? rowGap * 0.6 : 0);
    } else {
      // שורה מעורבת: נמוכה במסלול אחד, גבוהה במסלול אחר, השלישי פנוי
      const ls = shuffle([0, 1, 2]);
      placeObstacle(ls[0], pick(O.low), d);
      placeObstacle(ls[1], pick(O.high), d);
      d += rowGap;
    }
  }
}
function spawnHerald(d, q, calm = false) {
  const mesh = mode.makeHerald(q);
  if (!mesh) return;
  if (calm) {
    // בריצה רגועה היצור עומד בצד המסלול ולא חוסם
    const side = Math.random() < 0.5 ? -1 : 1;
    mesh.rotation.y = -side * 0.5;
    addObj({ kind: 'deco', d, x: side * 4.9, mesh, creature: true });
    return;
  }
  const lane = rand(3);
  addObj({ kind: 'obs', type: 'block', depth: 1.7, d, x: LANE_X[lane], lane, mesh, creature: true });
}
function spawnGate(d, bossKey) {
  const base = mode.get(pickQuestion(bossKey));
  const q = mode.instance ? mode.instance(base) : base;   // למשל: כיוון התרגום של השער הזה
  const lanes = mode.buildLanes(q);
  const mesh = M.makeGate(lanes, LANE_X, mode.palette.lanes);
  mesh.position.z = -d;
  scene.add(mesh);
  const gate = { d, q, lanes, mesh, bossKey, shown: false, resolved: false, idk: false };
  G.gates.push(gate);
  return gate;
}
function gateGap(boss) {
  return (Math.max(G.speed, BASE_SPEED) * 11 + 10) * (boss ? 1.55 : 1);
}
function planAhead() {
  const horizon = Math.max(190, G.speed * READ_TIME + 70);
  while (G.nextGateAt < G.dist + horizon) {
    G.gateCount++;
    const isBoss = bossDue(G.gateCount);
    const BO = isBoss ? mode.bosses.order : null;
    const bossKey = isBoss ? BO[(G.gateCount / mode.bosses.every - 1) % BO.length] : null;
    const a = G.lastGateAt, b = G.nextGateAt;
    const gate = spawnGate(b, bossKey);
    G.rowGate = gate; // המכשולים עד השער הזה שייכים לשאלה שלו
    if (isBoss) {
      G.bossPlan = { start: a + 22, end: b - 34, gate, key: bossKey, done: false };
      for (let d = a + 30; d < b - 40; d += 28) coinLine(rand(3), d, 5);
    } else {
      const showD = G.speed * READ_TIME;
      const heraldD = b - 42;
      let d = a + (a === 0 ? 40 : 18);
      const calm = G.practice && G.practice.calm;
      if (mode.obstacles.patterns && !calm) { spawnPatterns(a, b); G.lastGateAt = b; G.nextGateAt = b + gateGap(bossDue(G.gateCount + 1)); continue; }
      while (d < heraldD - 14) {
        if (calm) coinLine(rand(3), d, 5); else spawnRow(d, d > b - showD);
        d += Math.max(12, G.speed * 1.05) + Math.random() * 7;
      }
      spawnHerald(heraldD, gate.q, calm);
    }
    G.lastGateAt = b;
    G.nextGateAt = b + gateGap(bossDue(G.gateCount + 1));
  }
}
// בוס כל N שאלות, רק בריצה רגילה ורק אם יש לבוס שאלות במאגר הנוכחי
function bossDue(n) {
  const B = mode.bosses;
  if (!B || G.practice || n % B.every !== 0) return false;
  const key = B.order[(n / B.every - 1) % B.order.length];
  return B.list[key].qids.some((id) => G.pool.includes(id));
}

// ---------- בוס ----------
function updateBoss(dt) {
  const P = G.bossPlan;
  if (P && !P.done && !G.boss && G.dist > P.start - 45) {
    const mesh = mode.makeBoss(P.key);
    mesh.position.set(0, 10, -(G.dist + 90));
    scene.add(mesh);
    G.boss = { mesh, phase: 'enter', t: 0, throwT: 1.4, P };
    banner(`בוס! ${mode.bosses.list[P.key].name}`, mode.bosses.intro, 'boss');
    sfx.boss();
  }
  const B = G.boss;
  if (!B) return;
  B.t += dt;
  const m = B.mesh;
  const ease = (tx, ty, tz, k) => {
    const f = 1 - Math.exp(-dt * k);
    m.position.x += (tx - m.position.x) * f;
    m.position.y += (ty - m.position.y) * f;
    m.position.z += (tz - m.position.z) * f;
  };
  if (B.phase === 'enter' || B.phase === 'fight') {
    ease(Math.sin(B.t * 0.9) * 2.4, 2.6 + Math.sin(B.t * 2.2) * 0.3, -(G.dist + 27), 2.5);
    if (B.phase === 'enter' && G.dist > B.P.start) B.phase = 'fight';
    if (B.phase === 'fight') {
      B.throwT -= dt;
      if (B.throwT <= 0 && G.dist + 26 < B.P.end) {
        bossThrow(B);
        B.throwT = Math.max(0.8, 1.55 - (G.speed - BASE_SPEED) * 0.05);
      }
      if (G.dist > B.P.end) B.phase = 'await';
    }
    M.animateCreature(m, G.clock, false);
  } else if (B.phase === 'await') {
    ease(0, 2.3, -(B.P.gate.d + 7), 3);
    M.animateCreature(m, G.clock, true);
  } else if (B.phase === 'defeat') {
    m.rotation.y += dt * 14;
    m.position.y += dt * 10;
    m.scale.multiplyScalar(Math.max(0, 1 - dt * 1.3));
    if (B.t > 1.5) removeBoss();
  } else if (B.phase === 'win') {
    m.position.y = 2.3 + Math.abs(Math.sin(B.t * 10)) * 0.7;
    M.animateCreature(m, G.clock, true);
    if (B.t > 1.0) m.position.z -= dt * 50;
    if (B.t > 2.6) removeBoss();
  }
}
function removeBoss() {
  if (!G.boss) return;
  scene.remove(G.boss.mesh);
  G.boss.P.done = true;
  G.boss = null;
}
function bossThrow(B) {
  const lane = [0, 1, 2].reduce((a, l) => (Math.abs(LANE_X[l] - B.mesh.position.x) < Math.abs(LANE_X[a] - B.mesh.position.x) ? l : a), 0);
  const kind = pick(mode.bosses.items[B.P.key]);
  const landD = G.dist + 21 + Math.random() * 3;
  const o = placeObstacle(lane, kind, landD);
  o.fly = { t: 0, dur: 0.5, from: B.mesh.position.clone().add(new THREE.Vector3(0, 1, 0)) };
  o.mesh.position.copy(o.fly.from);
  B.mesh.userData.arms.forEach((a) => (a.rotation.x = -2));
}

// ---------- שערים ----------
function updateGates() {
  const g = G.gates.find((x) => !x.resolved);
  G.activeGate = null;
  if (g) {
    const remain = g.d - G.dist;
    const showD = G.speed * READ_TIME;
    if (remain < showD) {
      if (!g.shown) { g.shown = true; showQuestion(g); }
      G.activeGate = g;
      hud.timer.style.transform = `scaleX(${Math.max(0, remain / showD)})`;
    }
    if (remain <= 0) resolveGate(g);
  }
  for (let i = G.gates.length - 1; i >= 0; i--) {
    const gg = G.gates[i];
    if (gg.d < G.dist - 25) { scene.remove(gg.mesh); M.disposeGate(gg); G.gates.splice(i, 1); }
  }
}
// המסלול שבו הגוף של השחקן נמצא בפועל (ולא המסלול שאליו הוא רק התחיל לזוז)
function bodyLane() {
  let best = 0;
  for (let i = 1; i < 3; i++) if (Math.abs(G.x - LANE_X[i]) < Math.abs(G.x - LANE_X[best])) best = i;
  return best;
}
function resolveGate(g) {
  g.resolved = true;
  // שופטים לפי איפה שהגוף עובר בשער. אם השחקן לחץ ממש ברגע האחרון (למשל כדי להתחמק ממכשול),
  // הוא עדיין עובר פיזית בתשובה שעמד בה — וזה מה שנחשב.
  // ובכיוון ההפוך: מי שכבר התחיל לזוז לתשובה הנכונה — גם נחשב נכון (סלחני, זה משחק לימוד)
  let lane = bodyLane();
  if (!g.lanes[lane]) lane = G.lane;
  if (g.lanes[G.lane]?.correct) lane = G.lane;
  g.lane = lane;
  const opt = g.lanes[lane];
  const ok = !!(opt && opt.correct);
  M.markGate(g, lane);
  hideQuestion();
  if (ok) onCorrect(g); else onWrong(g, opt);
}
function onCorrect(g) {
  G.streak++;
  G.correct++;
  const mult = Math.min(G.streak, MAX_MULT);
  const pts = 100 * mult * (g.bossKey ? 2 : 1);
  G.score += pts;
  registerAnswer(g.q.id, true);
  sfx.correct();
  const f = mode.feedback(g.q);
  let sub = f.tip;
  if (learnedNote) { sub += ' · ⭐ נלמדה!'; learnedNote = null; }
  // בלי ריבוע באמצע המסך (הסתיר מכשולים) — רק "+100" קטן שעולה ליד הניקוד
  scorePop(`+${pts}${mult > 1 ? ` ×${mult}` : ''}`);
  void sub;
  if (f.say) say(f.say);
  // תשובה נכונה — אף פעם לא עוצרים את הריצה, גם אם הייתה התנגשות לפני השער.
  // (ההתנגשות כבר עלתה בלב; המילה רק נרשמת לרשימת "לחזור עליהן" בסיכום)
  if (g.crashed && !G.crashList.includes(g.q.id)) G.crashList.push(g.q.id);
  if (mode.celebrate) danceWord(mode.celebrate(g.q));
  if (g.bossKey && G.boss) {
    G.boss.phase = 'defeat'; G.boss.t = 0;
    banner(`ניצחת את ${mode.bosses.list[g.bossKey].name}!`, mode.bosses.win, 'good');
    for (let i = 0; i < 3; i++) coinArc(i, G.dist + 16 + i * 3);
  }
}
function onWrong(g, opt) {
  G.wrong++;
  G.lives--;
  let shieldUsed = false;
  if (G.streak > 0 && inv.shield > 0) { inv.shield--; saveInv(); shieldUsed = true; } else G.streak = 0;
  registerAnswer(g.q.id, false);
  if (!G.wrongList.includes(g.q.id)) G.wrongList.push(g.q.id);
  sfx.wrong();
  Audio.duck();
  G.shake = 0.4;
  if (g.bossKey && G.boss) { G.boss.phase = 'win'; G.boss.t = 0; }
  showFeedback(g, opt, shieldUsed);
}

// ---------- עדכון ריצה ----------
function update(dt) {
  G.time += dt;
  const zonesPassed = world.theme ? Math.floor(G.dist / world.theme.zoneLen) : 0;
  G.speed = Math.min(MAX_SPEED, BASE_SPEED + G.time * ACCEL + zonesPassed * ZONE_BOOST);
  G.dist += G.speed * dt;

  if (!G.grounded) {
    G.vy -= GRAV * dt;
    G.y += G.vy * dt;
    if (G.y <= 0) {
      G.y = 0; G.vy = 0; G.grounded = true;
      if (G.slideQueued) { G.sliding = SLIDE_T; G.slideQueued = false; }
    }
  }
  if (G.sliding > 0) G.sliding -= dt;
  G.x += (LANE_X[G.lane] - G.x) * Math.min(1, dt * 13);
  if (G.invuln > 0) G.invuln -= dt;
  if (G.magnet > 0) G.magnet -= dt;
  if (G.shake > 0) G.shake -= dt;

  planAhead();
  updateGates();
  if (G.mode !== 'run') return; // ייתכן שעברנו למשוב
  updateBoss(dt);
  updateObjects(dt);
  updateCoins(dt);
  checkCollisions();

  const z = world.zoneAt(G.dist);
  if (z !== G.zone) { G.zone = z; banner(`נכנסים ל${world.zoneName(z)}`, 'המהירות עולה…', 'zone'); }
  updateHud();
}
function updateObjects(dt) {
  for (let i = G.objects.length - 1; i >= 0; i--) {
    const o = G.objects[i];
    if (o.fly) {
      o.fly.t += dt;
      const t = Math.min(1, o.fly.t / o.fly.dur);
      const to = new THREE.Vector3(o.x, 0, -o.d);
      o.mesh.position.lerpVectors(o.fly.from, to, t);
      o.mesh.position.y += Math.sin(t * Math.PI) * 2.5;
      o.mesh.rotation.y = (1 - t) * 6;
      if (t >= 1) { o.fly = null; o.mesh.rotation.y = 0; G.shake = Math.max(G.shake, 0.12); }
    } else if (o.knock) {
      o.knock.vy -= 25 * dt;
      o.mesh.position.x += o.knock.vx * dt;
      o.mesh.position.y = Math.max(0, o.mesh.position.y + o.knock.vy * dt);
      o.mesh.position.z -= 6 * dt;
      o.mesh.rotation.z += o.knock.vx * dt * 0.6;
    }
    // אות שרצה לעברך: מתחילה לרוץ כשהיא קרובה, ועוצרת אחרי 6 יחידות (כדי לא להיכנס לשורת מכשולים אחרת)
    const U = o.mesh.userData;
    if (o.run && !o.hit && !o.fly) {
      const max = U.travelMax || 6;
      const moving = o.d - G.dist < (U.travelMax ? 46 : 38) && o.travel < max;
      if (moving) {
        const step = Math.min(o.run * dt, max - o.travel);
        o.d -= step; o.travel += step;
        o.mesh.position.z = -o.d;
        if (U.kind === 'roll') U.spin.rotation.x -= (step / U.cy) ; // מתגלגלת קדימה
      }
      U.running = moving;
    }
    // אות קופצת: מדלגת בין שני מסלולים סמוכים, ומפסיקה כשהיא קרובה (כדי שיהיה זמן להגיב)
    if (U.hop && !o.hit && !o.fly) {
      const dz = o.d - G.dist;
      if (U.hopFrom == null && dz < 44 && dz > 13) {
        U.hopT = (U.hopT || 0) + dt;
        if (U.hopT > 0.75) {
          U.hopT = 0;
          const to = o.lane === 1 ? (Math.random() < 0.5 ? 0 : 2) : 1;
          U.hopFrom = { x: o.x, to, t: 0 };
          o.lane = to;
        }
      }
      if (U.hopFrom) {
        const H = U.hopFrom;
        H.t = Math.min(1, H.t + dt * 2.6);
        o.x = H.x + (LANE_X[H.to] - H.x) * H.t;
        o.mesh.position.x = o.x;
        o.mesh.position.y = Math.sin(H.t * Math.PI) * 1.1;
        if (H.t >= 1) { U.hopFrom = null; o.mesh.position.y = 0; }
      }
    }
    if (U.kind === 'spin' && !o.fly) {
      U.spin.rotation.y += dt * 3.5;
      U.spin.position.y = U.cy + Math.sin(G.clock * 3 + U.phase) * 0.12;
    }
    if (o.creature) M.animateCreature(o.mesh, G.clock, o.d - G.dist < 14 && !o.hit);
    if (o.d < G.dist - 14) { dropObj(o); G.objects.splice(i, 1); }
  }
}
function updateCoins(dt) {
  const py = G.y + 0.95;
  for (let i = G.coins.length - 1; i >= 0; i--) {
    const c = G.coins[i];
    c.mesh.rotation.y += dt * 3.2;
    const dz = c.d - G.dist;
    if (G.magnet > 0 && dz < 16 && dz > -2) c.mag = true;
    if (c.mag) {
      const f = Math.min(1, dt * 11);
      c.x += (G.x - c.x) * f; c.y += (py - c.y) * f; c.d += (G.dist - c.d) * f;
      c.mesh.position.set(c.x, c.y, -c.d);
    }
    const ddz = c.d - G.dist;
    if (Math.abs(ddz) < 0.9 && Math.abs(c.x - G.x) < 0.95 && Math.abs(c.y - py) < 1.25) {
      collectCoin();
      sparkle(c.x, c.y, c.d, mode.coin?.kind === 'dollar' ? 0x9dff8a : 0xffe08a);
      scene.remove(c.mesh); G.coins.splice(i, 1);
      continue;
    }
    if (ddz < -5) { scene.remove(c.mesh); G.coins.splice(i, 1); }
  }
}
// ניצנוץ באיסוף: ענן נקודות זוהרות קטן (קריאת ציור אחת), נעלם תוך כחצי שנייה
const SPARKS = [];
const sparkGeo = (() => {
  const n = 14, pos = new Float32Array(n * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return g;
})();
function sparkle(x, y, d, color) {
  const n = 14;
  const geo = sparkGeo.clone();
  const vel = [];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, e = Math.random() * Math.PI - Math.PI / 2;
    vel.push(Math.cos(a) * Math.cos(e) * 3, Math.sin(e) * 3 + 1.5, Math.sin(a) * Math.cos(e) * 3);
  }
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.22, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  pts.position.set(x, y, -d);
  scene.add(pts);
  SPARKS.push({ pts, vel, t: 0 });
}
function updateSparks(dt) {
  for (let i = SPARKS.length - 1; i >= 0; i--) {
    const s = SPARKS[i];
    s.t += dt;
    const p = s.pts.geometry.attributes.position;
    for (let k = 0; k < p.count; k++) p.setXYZ(k, s.vel[k * 3] * s.t, s.vel[k * 3 + 1] * s.t - 4 * s.t * s.t, s.vel[k * 3 + 2] * s.t);
    p.needsUpdate = true;
    s.pts.material.opacity = Math.max(0, 1 - s.t / 0.55);
    if (s.t > 0.55) { scene.remove(s.pts); s.pts.geometry.dispose(); s.pts.material.dispose(); SPARKS.splice(i, 1); }
  }
}
function collectCoin() {
  G.coinsRun++;
  G.score += 10;
  wallets[mode.id] = walletOf(mode.id) + 1;
  saveWallet();
  earned[mode.id] = (earned[mode.id] || 0) + 1;
  store.set('earned.' + mode.id, earned[mode.id]);
  const opened = mode.theme.zones.find((z) => z.price && z.price === earned[mode.id]);
  if (opened) { sfx.unlock(); sfx.power(); toast(`🔓 נפתח מסלול חדש: ${opened.name}`, 'אפשר לבחור אותו בתפריט', 'good'); }
  sfx.coin();
}
function checkCollisions() {
  if (G.invuln > 0) return;
  const top = G.y + (G.sliding > 0 ? 0.85 : 1.8);
  for (const o of G.objects) {
    if (o.kind !== 'obs' || o.hit || o.fly) continue;
    if (Math.abs(o.d - G.dist) > o.depth / 2 + 0.35) continue;
    if (Math.abs(o.x - G.x) > 1.05) continue;
    let hit;
    if (o.type === 'low') hit = G.y < o.h;
    else if (o.type === 'high') hit = top > o.bottom;
    else hit = true;
    if (hit) { onCrash(o); break; }
  }
}
function onCrash(o) {
  o.hit = true;
  G.lives--;
  G.invuln = 1.6;
  G.shake = 0.5;
  sfx.hit();
  Audio.duck();
  o.knock = { vx: (o.x >= G.x ? 1 : -1) * (3 + Math.random() * 3), vy: 7 };
  if (o.creature) o.mesh.userData.arms.forEach((a) => (a.rotation.x = -2.5));
  toast('אאוץ׳! התנגשות', '−1 ❤', 'bad');
  // במצב שמסביר אחרי התנגשות: אחרי השער הקרוב תוצג המילה שלו (לא לפני — כדי לא לגלות את התשובה)
  if (mode.crashExplain && o.gate && !o.gate.resolved) o.gate.crashed = o.mesh.userData.letter || true;
  if (G.lives <= 0) gameOver();
}

// ---------- שליטה ----------
function moveLane(dir) {
  if (G.mode !== 'run') return;
  let t = G.lane + dir;
  const ag = G.activeGate;
  if (ag && t >= 0 && t <= 2 && ag.lanes[t] === null) t += dir; // מדלגים על מסלול חסום
  if (t < 0 || t > 2) return;
  G.lane = t;
  sfx.swish();
}
function jump() {
  if (G.mode !== 'run' || !G.grounded) return;
  G.vy = JUMP_V; G.grounded = false; G.sliding = 0;
  sfx.jump();
}
function slide() {
  if (G.mode !== 'run') return;
  if (!G.grounded) { G.vy = -22; G.slideQueued = true; return; }
  G.sliding = SLIDE_T;
  sfx.slide();
}
function useIdk() {
  const g = G.activeGate;
  if (G.mode !== 'run') return;
  if (!g) { toast('אין שאלה פעילה כרגע', '', 'bad'); return; }
  if (g.idk) return;
  if (inv.idk <= 0) { toast('אין לך 50/50', `אפשר לקנות בחנות ב-${price('idk')} ${mode.coin.name}`, 'bad'); return; }
  inv.idk--; saveInv();
  g.idk = true;
  g.lanes.forEach((o) => { if (o && !o.correct) o.out = true; });
  M.redrawGate(g, mode.palette.lanes);
  renderAnswers(g);
  sfx.power();
  updatePowers();
}
function useMagnet() {
  if (G.mode !== 'run' || G.magnet > 0) return;
  if (inv.magnet <= 0) { toast('אין לך מגנט', `אפשר לקנות בחנות ב-${price('magnet')} ${mode.coin.name}`, 'bad'); return; }
  inv.magnet--; saveInv();
  G.magnet = 10;
  sfx.power();
  toast('🧲 מגנט פעיל!', '10 שניות של מטבעות', 'good');
  updatePowers();
}

window.addEventListener('keydown', (e) => {
  sfx.unlock();
  const c = e.code;
  if (G.mode === 'feedback' && (c === 'Space' || c === 'Enter')) { e.preventDefault(); continueFeedback(); return; }
  if (G.mode === 'menu' && (c === 'Enter' || c === 'Space') && !$('ov-menu').classList.contains('hidden')) { e.preventDefault(); playSelected(); return; }
  if (!$('ov-sound').classList.contains('hidden') && c === 'Escape') { show(soundReturn); return; }
  if (c === 'KeyP' || c === 'Escape') { togglePause(); return; }
  if (c === 'KeyM') { toggleMute(); return; }
  if (G.mode !== 'run') return;
  if (c === 'ArrowLeft' || c === 'KeyA') moveLane(-1);
  else if (c === 'ArrowRight' || c === 'KeyD') moveLane(1);
  else if (c === 'ArrowUp' || c === 'KeyW' || c === 'Space') jump();
  else if (c === 'ArrowDown' || c === 'KeyS') slide();
  else if (c === 'KeyQ' || c === 'Digit1') useIdk();
  else if (c === 'KeyE' || c === 'Digit2') useMagnet();
  else if (c === 'KeyV' && $('btn-say').dataset.say && !hud.qcard.classList.contains('hidden')) say($('btn-say').dataset.say);
  else return;
  e.preventDefault();
});
// החלקות במגע
let touch = null;
const gameEl = document.getElementById('game');
gameEl.addEventListener('touchstart', (e) => { sfx.unlock(); const t = e.changedTouches[0]; touch = { x: t.clientX, y: t.clientY, used: false }; }, { passive: true });
gameEl.addEventListener('touchmove', (e) => {
  if (!touch || touch.used) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - touch.x, dy = t.clientY - touch.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
  touch.used = true;
  if (Math.abs(dx) > Math.abs(dy)) moveLane(dx > 0 ? 1 : -1);
  else if (dy < 0) jump(); else slide();
}, { passive: true });
gameEl.addEventListener('touchend', () => { touch = null; }, { passive: true });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'run') togglePause(); });

// ---------- אנימציית שחקן ומצלמה ----------
function animatePlayer(dt) {
  const P = player.userData;
  const running = G.mode === 'run';
  G.anim += dt * (running ? G.speed * 0.72 : 2.5);
  player.position.set(G.x, G.y, -G.dist);
  const t = G.anim;
  const [l0, l1] = P.legs, [a0, a1] = P.arms;
  P.body.rotation.set(0, 0, 0);
  P.body.position.y = 0;
  // שכמייה (גיבור-על): מתנופפת לאחור בריצה
  if (P.cape) P.cape.rotation.x = running ? -(0.75 + Math.sin(t * 2) * 0.15) : -(0.12 + Math.sin(t) * 0.05);
  if (G.mode === 'menu') {
    P.body.position.y = Math.sin(t * 2) * 0.03;
    l0.rotation.x = l1.rotation.x = 0;
    a0.rotation.set(0, 0, -0.15 - Math.sin(t * 2) * 0.05);
    a1.rotation.set(-2.6 + Math.sin(t * 6) * 0.35, 0, 0.3);
    P.head.rotation.y = Math.sin(t * 0.8) * 0.3;
  } else if (!G.grounded) {
    l0.rotation.x = -1.0; l1.rotation.x = 0.5;
    a0.rotation.set(-2.4, 0, -0.3); a1.rotation.set(-2.4, 0, 0.3);
  } else if (G.sliding > 0) {
    P.body.rotation.x = 1.2;
    P.body.position.y = 0.2;
    l0.rotation.x = -0.3; l1.rotation.x = -0.1;
    a0.rotation.set(-0.6, 0, -0.9); a1.rotation.set(-0.6, 0, 0.9);
  } else {
    const s = Math.sin(t);
    l0.rotation.x = s * 0.95; l1.rotation.x = -s * 0.95;
    a0.rotation.set(-s * 0.85, 0, -0.12); a1.rotation.set(s * 0.85, 0, 0.12);
    P.body.position.y = Math.abs(Math.cos(t)) * 0.09;
    P.body.rotation.x = -0.08;
  }
  if (G.mode !== 'menu') P.head.rotation.y = 0;
  P.body.rotation.z = (LANE_X[G.lane] - G.x) * 0.08;
  player.rotation.y = G.mode === 'menu' ? Math.PI : 0;
  player.visible = G.invuln > 0 && G.mode === 'run' ? Math.floor(G.invuln * 12) % 2 === 0 : true;
}
const camTarget = new THREE.Vector3();
function updateCamera(dt) {
  if (G.mode === 'menu') {
    const a = Math.sin(G.clock * 0.25) * 0.5;
    camera.position.set(Math.sin(a) * 5.6, 2.2, -G.dist + Math.cos(a) * 5.6);
    camera.lookAt(0, 1.5, -G.dist - 1);
  } else {
    camTarget.set(G.x * 0.55, 3.75 + G.y * 0.35, -G.dist + 6.6);
    camera.position.lerp(camTarget, 1 - Math.exp(-dt * 9));
    if (G.shake > 0) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake, 0));
    camera.lookAt(G.x * 0.35, 1.3 + G.y * 0.2, -G.dist - 12);
  }
  sun.position.set(G.x + 7, 18, -G.dist + 12);
  sun.target.position.set(G.x, 0, -G.dist - 6);
  fill.position.set(0, 5, -G.dist - 6);
}

// ---------- HUD ----------
const $ = (id) => document.getElementById(id);
const hud = {
  root: $('hud'), score: $('score'), mult: $('mult'), lives: $('lives'), coins: $('coins'),
  qcard: $('qcard'), qtopic: $('qtopic'), qtext: $('qtext'), timer: $('qtimer-bar'),
  ans: [...document.querySelectorAll('#answers .ans')],
  toast: $('toast'), banner: $('banner'), lastQ: null, last: {},
};
const setText = (el, key, v) => { if (hud.last[key] !== v) { hud.last[key] = v; el.textContent = v; } };
function updateHud() {
  setText(hud.score, 'score', G.score.toLocaleString('he-IL'));
  setText(hud.mult, 'mult', `×${Math.min(G.streak + 1, MAX_MULT)}`);
  setText(hud.coins, 'coins', String(walletOf(mode.id)));
  const hearts = '❤'.repeat(Math.max(0, G.lives)) + '♡'.repeat(Math.max(0, 3 - G.lives));
  setText(hud.lives, 'lives', hearts);
  hud.mult.classList.toggle('hot', G.streak >= 2);
  const ag = G.activeGate;
  if (ag) hud.ans.forEach((el, i) => el.classList.toggle('here', i === G.lane));
  $('magnet-ind').classList.toggle('hidden', !(G.magnet > 0));
  if (G.magnet > 0) setText($('magnet-ind'), 'mag', `🧲 ${Math.ceil(G.magnet)}`);
}
function updatePowers() {
  $('btn-idk').querySelector('.cnt').textContent = inv.idk;
  $('btn-mag').querySelector('.cnt').textContent = inv.magnet;
  $('shield-ind').textContent = inv.shield > 0 ? `🛡️ ${inv.shield}` : '';
  $('shield-ind').classList.toggle('hidden', inv.shield <= 0);
}
function renderAnswers(g) {
  g.lanes.forEach((opt, i) => {
    const el = hud.ans[i];
    el.classList.remove('off', 'blocked', 'long');
    if (!opt) { el.textContent = '✕'; el.classList.add('blocked'); return; }
    el.textContent = opt.text;
    el.dir = 'auto';
    if (opt.text.length > 26) el.classList.add('long');
    if (opt.out) el.classList.add('off');
  });
}
function showQuestion(g) {
  hud.qtopic.textContent = g.bossKey ? `⚔️ בוס: ${mode.bosses.list[g.bossKey].name} · ניקוד כפול` : mode.topicLabel(g.q);
  hud.qcard.classList.toggle('boss', !!g.bossKey);
  const p = mode.prompt(g.q);
  hud.qtext.textContent = p.text;
  hud.qtext.dir = 'auto';
  hud.qtext.classList.toggle('word', !!p.big);
  $('btn-say').classList.toggle('hidden', !p.say);
  $('btn-say').dataset.say = p.say || '';
  renderAnswers(g);
  hud.qcard.classList.remove('hidden');
  hud.qcard.classList.remove('pop'); void hud.qcard.offsetWidth; hud.qcard.classList.add('pop');
  $('twoway-hint').classList.toggle('hidden', g.lanes[1] !== null);
}
function hideQuestion() { hud.qcard.classList.add('hidden'); }
let toastT = 0;
function toast(text, sub = '', kind = '') {
  hud.toast.innerHTML = '';
  const b = document.createElement('b'); b.textContent = text; hud.toast.appendChild(b);
  if (sub) { const s = document.createElement('span'); s.textContent = sub; s.dir = 'auto'; hud.toast.appendChild(s); } // "Enhance = לשפר" נשאר בסדר הנכון
  hud.toast.className = 'show ' + kind;
  clearTimeout(toastT);
  toastT = setTimeout(() => (hud.toast.className = ''), kind === 'good' && sub ? 2600 : 1600);
}
let bannerT = 0;
function banner(text, sub = '', kind = '') {
  hud.banner.innerHTML = '';
  const b = document.createElement('b'); b.textContent = text; hud.banner.appendChild(b);
  if (sub) { const s = document.createElement('span'); s.textContent = sub; hud.banner.appendChild(s); }
  hud.banner.className = 'show ' + kind;
  clearTimeout(bannerT);
  bannerT = setTimeout(() => (hud.banner.className = ''), 2400);
}

// ---------- מסכים ----------
const screens = ['ov-menu', 'ov-name', 'ov-sound', 'ov-shop', 'ov-feedback', 'ov-over', 'ov-pause', 'ov-practice', 'ov-board', 'ov-howto', 'ov-english'];
function show(id) { screens.forEach((s) => $(s).classList.toggle('hidden', s !== id)); }
let shopReturn = 'ov-menu';
let selected = MODES[store.get('lastMode', 'civics')]?.available ? store.get('lastMode', 'civics') : 'civics';

// תפריט פתיחה: כרטיס לכל מצב, שיא לכל מצב, ארנק משותף
function refreshMenu() {
  $('menu-wallet').textContent = walletOf(selected).toLocaleString('he-IL');
  $('menu-coin-name').textContent = MODES[selected].coin.name;
  document.body.dataset.coin = MODES[selected].coin.icon;
  $('hello-name').textContent = store.get('playerName', '') || 'אורח/ת';
  $('hello-avatar').textContent = M.SKINS.find((s) => s.id === skinId).icon;
  for (const card of document.querySelectorAll('.mode-card')) {
    const m = MODES[card.dataset.mode];
    card.classList.toggle('selected', m.id === selected);
    card.classList.toggle('soon', !m.available);
    card.setAttribute('aria-pressed', String(m.id === selected));
    card.querySelector('.best b').textContent = bestOf(m.id).toLocaleString('he-IL');
  }
  renderTracks();
  const owned = SHOP.filter((s) => inv[s.id] > 0).map((s) => `${s.icon} ${s.name} ×${inv[s.id]}`);
  $('menu-inv').textContent = owned.length ? 'בתיק: ' + owned.join(' · ') : 'התיק ריק — אפשר לקנות שדרוגים בחנות';
  const SND = Audio.settings, sndOff = !SND.musicOn && !SND.sfxOn;
  $('btn-mute').textContent = sndOff ? '🔇' : SND.musicOn ? '🔊' : '🔈';
  $('btn-mute').title = 'סאונד: מוזיקה ואפקטים (M משתיק הכול)';
}
function selectMode(id) {
  const m = MODES[id];
  if (!m || !m.available) { toastMenu(`מצב ${m ? m.title : ''} יגיע בקרוב`); return false; }
  selected = id;
  store.set('lastMode', id);
  refreshMenu();
  ensureMode(id); // העולם שמאחורי התפריט מתחלף מיד (כנסת / אמריקה)
  return true;
}
let menuToastT = 0;
function toastMenu(t) {
  const el = $('menu-note');
  el.textContent = t;
  el.classList.add('show');
  clearTimeout(menuToastT);
  menuToastT = setTimeout(() => el.classList.remove('show'), 2000);
}
async function ensureMode(id) {
  const m = MODES[id];
  await m.load();
  if (mode !== m || world.theme !== m.theme) applyMode(m);
  world.setOrder(trackOrder(m));   // ברקע של התפריט רואים את המסלול שנבחר
}
// ---------- מסלולים: נפתחים לפי מטבעות שנאספו בסך הכול ----------
const isOpen = (m, z) => (z.price || 0) <= (earned[m.id] || 0);
function trackOf(m) {
  const id = store.get('track.' + m.id, m.theme.zones[0].id);
  const z = m.theme.zones.find((x) => x.id === id);
  return z && isOpen(m, z) ? z.id : m.theme.zones[0].id;
}
// הריצה מתחילה במסלול שנבחר ועוברת רק בין המסלולים הפתוחים
function trackOrder(m) {
  const open = m.theme.zones.filter((z) => isOpen(m, z)).map((z) => z.id);
  const k = Math.max(0, open.indexOf(trackOf(m)));
  return [...open.slice(k), ...open.slice(0, k)];
}
function renderTracks() {
  const m = MODES[selected];
  const wrap = $('tracks');
  if (!m.theme?.zones) { wrap.innerHTML = ''; return; }
  const cur = trackOf(m), have = earned[m.id] || 0;
  wrap.innerHTML = '';
  for (const z of m.theme.zones) {
    const open = isOpen(m, z);
    const b = document.createElement('button');
    b.className = 'track' + (z.id === cur ? ' on' : '') + (open ? '' : ' locked');
    b.setAttribute('aria-pressed', String(z.id === cur));
    b.innerHTML = '<span class="t-ic"></span><span class="t-tx"><b></b><small></small></span>';
    b.querySelector('.t-ic').textContent = open ? z.icon : '🔒';
    b.querySelector('b').textContent = z.name;
    const sm = b.querySelector('small');
    if (open) sm.textContent = z.id === cur ? '✓ נבחר' : 'פתוח';
    else {
      sm.innerHTML = `<span class="coin-ic"></span> ${z.price.toLocaleString('he-IL')} <i class="bar"><i></i></i>`;
      sm.querySelector('.bar i').style.width = Math.min(100, (have / z.price) * 100) + '%';
      b.title = `נפתח כשאוספים ${z.price.toLocaleString('he-IL')} ${m.coin.name} בסך הכול (אספת ${have.toLocaleString('he-IL')})`;
    }
    b.addEventListener('click', () => {
      if (!open) { toastMenu(`🔒 ${z.name}: עוד ${(z.price - have).toLocaleString('he-IL')} ${m.coin.name} לאיסוף`); return; }
      store.set('track.' + m.id, z.id);
      sfx.swish();
      ensureMode(m.id);
      renderTracks();
    });
    wrap.appendChild(b);
  }
}
async function playSelected() {
  await ensureMode(selected);
  if (mode.id === 'english') { openEnglishSetup(); return; }
  startRun();
}

// ---------- הגדרות אנגלית: קטגוריה + כיוון ----------
function openEnglishSetup() {
  const E = MODES.english;
  Object.assign(E.settings, store.get('english.settings', {}));
  const stats = statsOf('english');
  const learned = (ids) => ids.filter((id) => (stats[id]?.s || 0) >= E.learnedAfter).length;
  const cats = $('en-cats');
  cats.innerHTML = '';
  for (const c of CATEGORIES) {
    const ids = c.id === 'all' ? E.items.map((w) => w.id) : E.topics.find((t) => t.id === c.id).ids;
    const b = document.createElement('button');
    b.className = 'choice' + (E.settings.cat === c.id ? ' on' : '');
    b.innerHTML = '<span class="ic"></span><b></b><small></small><span class="bar"><i></i></span>';
    b.querySelector('.ic').textContent = c.icon;
    b.querySelector('b').textContent = c.name;
    const n = learned(ids);
    b.querySelector('small').textContent = `⭐ ${n} נלמדו`;
    b.querySelector('.bar i').style.width = `${(100 * n) / ids.length}%`;
    b.addEventListener('click', () => { E.settings.cat = c.id; store.set('english.settings', E.settings); openEnglishSetup(); });
    cats.appendChild(b);
  }
  const dirs = $('en-dirs');
  dirs.innerHTML = '';
  for (const d of DIRECTIONS) {
    const b = document.createElement('button');
    b.className = 'choice small' + (E.settings.dir === d.id ? ' on' : '');
    b.textContent = d.name;
    b.addEventListener('click', () => { E.settings.dir = d.id; store.set('english.settings', E.settings); openEnglishSetup(); });
    dirs.appendChild(b);
  }
  show('ov-english');
}
$('btn-en-go').addEventListener('click', () => startRun());
$('btn-en-back').addEventListener('click', () => { refreshMenu(); show('ov-menu'); });
function startRun(practice = null) {
  sfx.unlock();
  resetRun(practice);
  G.mode = 'run';
  show(null);
  Audio.resetSpeed(); Audio.setPaused(false); Audio.play(mode.id);
  hud.root.classList.remove('hidden');
  $('practice-tag').classList.toggle('hidden', !practice);
  if (practice) $('practice-tag').textContent = `🎯 תרגול: ${practice.name}${practice.calm ? ' · ריצה רגועה' : ''}`;
  hideQuestion();
  updatePowers();
  updateHud();
  banner(practice ? `תרגול: ${practice.name}` : world.zoneName(world.zoneAt(0)), 'עברו במסלול של התשובה הנכונה!', 'zone');
}
function goMenu() {
  resetRun();
  G.mode = 'menu';
  Audio.resetSpeed(); Audio.setPaused(false); Audio.play(null);   // בלובי ובסיכום אין מוזיקה — רק בזמן המשחק
  hud.root.classList.add('hidden');
  refreshMenu();
  if (!store.get('playerName', '')) openNameScreen(); // פעם ראשונה: שואלים את השם
  else show('ov-menu');
}
// ---------- השם של השחקן (נשמר במכשיר) ----------
function openNameScreen() {
  $('first-name').value = store.get('playerName', '');
  $('first-name-msg').textContent = '';
  show('ov-name');
  setTimeout(() => $('first-name').focus(), 50);
}
function saveFirstName() {
  const name = $('first-name').value.trim().replace(/\s+/g, ' ');
  const err = Board.validateName(name);
  if (err) { $('first-name-msg').textContent = err; return; }
  store.set('playerName', name);
  sfx.power();
  refreshMenu();
  show('ov-menu');
}
$('btn-first-name').addEventListener('click', saveFirstName);
$('first-name').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') saveFirstName(); });
$('hello').addEventListener('click', openNameScreen);
function togglePause() {
  if (G.mode === 'run') { G.mode = 'paused'; show('ov-pause'); Audio.setPaused(true); }
  else if (G.mode === 'paused') { G.mode = 'run'; show(null); Audio.setPaused(false); }
}
// M: משתיק הכול / מחזיר הכול
function toggleMute() {
  const S = Audio.settings;
  const anyOn = S.musicOn || S.sfxOn;
  Audio.set({ musicOn: !anyOn, sfxOn: !anyOn });
  refreshMenu(); renderSound();
  toast(anyOn ? '🔇 הסאונד כבוי' : '🔊 הסאונד פעיל', 'M להחלפה', 'good');
}
// ---------- מסך הגדרות סאונד ----------
let soundReturn = 'ov-menu';
function renderSound() {
  const S = Audio.settings;
  $('snd-music').value = Math.round(S.music * 100);
  $('snd-sfx').value = Math.round(S.sfx * 100);
  $('snd-music-on').textContent = S.musicOn ? '🎵' : '🔇';
  $('snd-sfx-on').textContent = S.sfxOn ? '🔔' : '🔕';
  $('snd-music-on').classList.toggle('off', !S.musicOn);
  $('snd-sfx-on').classList.toggle('off', !S.sfxOn);
  $('snd-music-on').setAttribute('aria-pressed', String(S.musicOn));
  $('snd-sfx-on').setAttribute('aria-pressed', String(S.sfxOn));
}
function openSound(from) { soundReturn = from; renderSound(); show('ov-sound'); }
$('snd-music').addEventListener('input', (e) => { Audio.set({ music: e.target.value / 100, musicOn: e.target.value > 0 }); renderSound(); refreshMenu(); });
$('snd-sfx').addEventListener('input', (e) => { Audio.set({ sfx: e.target.value / 100, sfxOn: e.target.value > 0 }); renderSound(); refreshMenu(); });
$('snd-sfx').addEventListener('change', () => sfx.coin());   // דגימה של עוצמת האפקטים
$('snd-music-on').addEventListener('click', () => { Audio.set({ musicOn: !Audio.settings.musicOn, music: Audio.settings.music || 0.6 }); renderSound(); refreshMenu(); });
$('snd-sfx-on').addEventListener('click', () => { Audio.set({ sfxOn: !Audio.settings.sfxOn, sfx: Audio.settings.sfx || 0.8 }); renderSound(); refreshMenu(); sfx.coin(); });
$('btn-sound-back').addEventListener('click', () => { show(soundReturn); });
$('btn-pause-sound').addEventListener('click', () => openSound('ov-pause'));

// משוב אחרי טעות
// info = הסבר בלי טעות (למשל אחרי התנגשות במפלצת-אות, כשהתשובה עצמה הייתה נכונה)
function showFeedback(g, opt, shieldUsed, { info = false } = {}) {
  G.mode = 'feedback';
  G.fbT = info ? 3.5 : 4.5;
  G.fbMin = 0.9;
  updateHud();
  const f = mode.feedback(g.q);
  const letter = typeof g.crashed === 'string' ? ` ב-${g.crashed}` : '';
  $('fb-title').textContent = info ? `✅ ענית נכון! (אבל התנגשת${letter} — חזרה קצרה)` : 'לא נכון 😕';
  $('ov-feedback').querySelector('.panel').classList.toggle('info', info);
  $('fb-chosen-line').classList.toggle('hidden', info);
  $('fb-right-label').textContent = info ? 'נכון! המשמעות:' : 'התשובה הנכונה:';
  $('fb-q').textContent = f.prompt;
  $('fb-q').dir = 'auto';
  $('fb-chosen').textContent = opt ? opt.text : 'לא נבחרה תשובה';
  $('fb-right').textContent = f.right;
  $('fb-tip').textContent = f.tip || '';
  $('fb-tip').dir = 'auto';
  $('fb-tip').parentElement.classList.toggle('hidden', !f.tip);
  $('fb-example').textContent = f.example || '';
  $('fb-example-wrap').classList.toggle('hidden', !f.example);
  $('fb-say').classList.toggle('hidden', !f.say);
  $('fb-say').dataset.say = f.say || '';
  if (f.say) say(f.say);
  $('fb-shield').classList.toggle('hidden', !shieldUsed);
  $('fb-lives').textContent = G.lives > 0 ? `נשארו ${G.lives} ❤` : 'נגמרו החיים…';
  show('ov-feedback');
}
function updateFeedback(dt) {
  G.fbT -= dt;
  G.fbMin -= dt;
  $('fb-count').textContent = G.lives > 0 ? `ממשיכים בעוד ${Math.max(0, Math.ceil(G.fbT))}…` : '';
  if (G.fbT <= 0) continueFeedback(true);
}
function continueFeedback(force) {
  if (G.mode !== 'feedback' || (!force && G.fbMin > 0)) return;
  if (G.lives <= 0) { gameOver(); return; }
  G.mode = 'run';
  G.invuln = Math.max(G.invuln, 1.2);
  show(null);
}

// מסך סיכום
function gameOver() {
  G.mode = 'over';
  Audio.resetSpeed(); Audio.setPaused(false); Audio.play(null);   // בלובי ובסיכום אין מוזיקה — רק בזמן המשחק
  hideQuestion();
  const prevBest = bestOf(mode.id);
  const isBest = !G.practice && G.score > prevBest;
  if (isBest) store.set('best.' + mode.id, G.score);
  $('ov-title').textContent = G.practice ? `סוף התרגול — ${G.practice.name}` : `סוף הריצה — ${mode.title}${mode.id === 'english' ? ' · ' + CATEGORIES.find((x) => x.id === mode.settings.cat).name : ''}`;
  $('ov-score').textContent = G.score.toLocaleString('he-IL');
  $('ov-best').textContent = G.practice
    ? 'ניקוד של תרגול לא נכנס לשיא וללוח השיאים'
    : isBest ? '🏆 שיא חדש!' : `השיא שלך ב${mode.title}: ${prevBest.toLocaleString('he-IL')}`;
  const canSubmit = !G.practice && G.score > 0 && !G.submitted;
  $('submit-wrap').classList.toggle('hidden', !canSubmit);
  $('submit-msg').textContent = '';
  $('name-input').value = store.get('playerName', '');
  $('btn-submit').disabled = false;
  $('ov-stats').textContent = `✅ ${G.correct} נכונות · ❌ ${G.wrong} טעויות · 🪙 +${G.coinsRun} ${mode.coin.name} (בארנק: ${walletOf(mode.id)})`;
  const learned = G.learnedRun.map((id) => mode.review(mode.get(id)).q);
  $('ov-learned').textContent = learned.length ? `⭐ נלמדו בריצה הזו: ${learned.join(', ')}` : '';
  $('ov-learned').classList.toggle('hidden', !learned.length);
  $('ov-review-title').textContent = `לחזרה — ${mode.unit} שטעית בהן`;
  const list = $('ov-review');
  list.innerHTML = '';
  // טעויות, ואחריהן מילים/שאלות שהתנגשת לפניהן (💥)
  const review = [...G.wrongList.map((id) => [id, false]), ...G.crashList.filter((id) => !G.wrongList.includes(id)).map((id) => [id, true])];
  if (review.length) {
    for (const [id, crashed] of review) {
      const r = mode.review(mode.get(id));
      const li = document.createElement('li');
      if (crashed) li.classList.add('crashed');
      if (mode.say) {
        const s = document.createElement('button');
        s.className = 'say mini'; s.type = 'button'; s.textContent = '🔊'; s.title = 'הקראה';
        s.addEventListener('click', () => say(r.q));
        li.append(s);
      }
      const a = document.createElement('div'); a.className = 'rq'; a.dir = 'auto'; a.textContent = r.q;
      const b = document.createElement('div'); b.className = 'ra'; b.dir = 'auto'; b.textContent = '✔ ' + r.a;
      li.append(a, b);
      if (r.tip) { const c = document.createElement('div'); c.className = 'rt'; c.dir = 'auto'; c.textContent = mode.id === 'english' ? r.tip : '💡 ' + r.tip; li.append(c); }
      list.appendChild(li);
    }
    $('ov-review-wrap').classList.remove('hidden');
  } else $('ov-review-wrap').classList.add('hidden');
  refreshRevive();
  show('ov-over');
}
function refreshRevive() {
  const b = $('btn-revive');
  b.classList.toggle('hidden', inv.save <= 0 || G.submitted);
  b.textContent = `❤️ הצלת חיים — המשך ריצה (יש לך ${inv.save})`;
}
function revive() {
  if (inv.save <= 0) return;
  inv.save--; saveInv();
  G.revives++;
  G.lives = 1;
  G.invuln = 2.5;
  for (let i = G.objects.length - 1; i >= 0; i--) {
    const o = G.objects[i];
    if (o.d > G.dist - 2 && o.d < G.dist + 35) { dropObj(o); G.objects.splice(i, 1); }
  }
  G.mode = 'run';
  show(null);
  sfx.power();
  toast('חזרת לריצה!', 'לב אחד — בהצלחה', 'good');
}

// חנות: לשונית שדרוגים ולשונית סקינים. משלמים רק במטבע של המקצוע שממנו נכנסו (מנדטים / דולרים)
let shopTab = 'items';
let shopMode = 'civics';
const shopCoin = () => MODES[shopMode].coin.name;
function canPay(n) { return walletOf(shopMode) >= n; }
function pay(n) { if (!canPay(n)) return false; wallets[shopMode] -= n; saveWallet(); return true; }
function priceBtn(btn, p) {
  btn.innerHTML = `<span class="coin-ic"></span> ${p.toLocaleString('he-IL')}`;
  btn.disabled = !canPay(p);
  if (!canPay(p)) btn.title = `חסרים ${p - walletOf(shopMode)} ${shopCoin()}`;
}
function renderShop() {
  $('shop-wallet').textContent = walletOf(shopMode).toLocaleString('he-IL');
  $('shop-coin-name').textContent = shopCoin();
  document.body.dataset.coin = MODES[shopMode].coin.icon;
  document.querySelectorAll('.shop-tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === shopTab));
  const wrap = $('shop-items');
  wrap.innerHTML = '';
  wrap.className = shopTab === 'skins' ? 'skins' : '';
  if (shopTab === 'skins') { renderSkins(wrap); return; }
  for (const it of SHOP) {
    const card = document.createElement('div');
    card.className = 'item';
    card.innerHTML = `<div class="ic"></div><div class="tx"><b></b><p></p><small></small></div><button class="buy"></button>`;
    card.querySelector('.ic').textContent = it.icon;
    card.querySelector('b').textContent = it.name;
    card.querySelector('p').textContent = it.desc;
    card.querySelector('small').textContent = `ברשותך: ${inv[it.id]}`;
    const btn = card.querySelector('.buy');
    priceBtn(btn, it.price);
    btn.addEventListener('click', () => {
      if (!pay(it.price)) return;
      inv[it.id]++;
      saveInv(); sfx.buy();
      renderShop(); updatePowers(); refreshRevive();
    });
    wrap.appendChild(card);
  }
}
// סקינים: קטלוג משותף לשני המקצועות; משלמים במטבע של המקצוע שממנו נכנסו לחנות.
// לחיצה על כרטיס מציגה את הסקין בתצוגה המקדימה המסתובבת; הכפתור קונה / לובש.
let previewId = null;
function renderSkins(wrap) {
  if (!previewId) previewId = skinId;
  const pv = document.createElement('div');
  pv.className = 'skin-preview';
  pv.innerHTML = '<div class="pv-stage"></div><div class="pv-side"><b class="pv-name"></b><small class="pv-state"></small><button class="pv-act big"></button></div>';
  pv.querySelector('.pv-stage').appendChild(preview.canvas());
  const P = M.SKINS.find((s) => s.id === previewId);
  pv.querySelector('.pv-name').textContent = `${P.icon} ${P.name}`;
  const act = pv.querySelector('.pv-act'), state = pv.querySelector('.pv-state');
  const owned = ownedSkins.has(P.id), on = P.id === skinId;
  if (on) { act.textContent = '✓ לבוש עכשיו'; act.disabled = true; state.textContent = 'זה הסקין שלך'; }
  else if (owned) { act.textContent = '👕 לבש'; state.textContent = 'כבר שלך'; act.addEventListener('click', () => wear(P.id)); }
  else {
    priceBtn(act, P.price); act.innerHTML = `קנה ולבש · ${act.innerHTML}`;
    state.textContent = canPay(P.price) ? `במחיר ${P.price.toLocaleString('he-IL')} ${shopCoin()}` : `חסרים ${(P.price - walletOf(shopMode)).toLocaleString('he-IL')} ${shopCoin()}`;
    act.addEventListener('click', () => buySkin(P));
  }
  wrap.appendChild(pv);
  preview.show(previewId);
  const grid = document.createElement('div');
  grid.className = 'skin-grid';
  for (const s of M.SKINS) {
    const owned = ownedSkins.has(s.id), on = s.id === skinId;
    const card = document.createElement('div');
    card.className = 'skin' + (on ? ' on' : '') + (s.id === previewId ? ' pv' : '');
    card.tabIndex = 0;
    card.innerHTML = '<div class="ic"></div><b></b><button class="buy"></button>';
    card.querySelector('.ic').textContent = s.icon;
    card.querySelector('b').textContent = s.name;
    card.addEventListener('click', () => { previewId = s.id; sfx.swish(); renderShop(); });
    const btn = card.querySelector('.buy');
    if (on) { btn.textContent = '✓ לבוש'; btn.disabled = true; }
    else if (owned) { btn.textContent = '👕 לבש'; btn.addEventListener('click', (e) => { e.stopPropagation(); previewId = s.id; wear(s.id); }); }
    else {
      priceBtn(btn, s.price);
      btn.addEventListener('click', (e) => { e.stopPropagation(); previewId = s.id; buySkin(s); });
    }
    grid.appendChild(card);
  }
  wrap.appendChild(grid);
}
function wear(id) { setSkin(id); sfx.power(); renderShop(); refreshMenu(); }
function buySkin(s) {
  if (!pay(s.price)) return;
  ownedSkins.add(s.id);
  store.set('skins', [...ownedSkins].filter((x) => x !== 'citizen'));
  sfx.buy(); setSkin(s.id); renderShop(); refreshMenu();
}
// ---------- תצוגה מקדימה מסתובבת (רנדרר קטן נפרד, פועל רק כשהלשונית פתוחה) ----------
const preview = (() => {
  let r = null, sc, cam, model = null, id = null, cv;
  function init() {
    cv = document.createElement('canvas');
    cv.className = 'pv-canvas';
    r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight(0xfff1dd, 0x4a3040, 1.6));
    const d = new THREE.DirectionalLight(0xffffff, 2.4); d.position.set(2, 4, -3); sc.add(d);
    const b = new THREE.DirectionalLight(0xffc88a, 1.2); b.position.set(-3, 2, 3); sc.add(b);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.06, 40), new THREE.MeshStandardMaterial({ color: 0xf3c969, roughness: 0.4, metalness: 0.3 }));
    disc.position.y = -0.03; sc.add(disc);
    cam = new THREE.PerspectiveCamera(32, 1, 0.1, 30);
    cam.position.set(0, 1.6, -5.2); cam.lookAt(0, 1.05, 0);
  }
  return {
    canvas() { if (!r) init(); return cv; },
    show(skin) {
      if (!r) init();
      if (id === skin && model) return;
      if (model) sc.remove(model);
      model = M.makePlayer(skin); id = skin;
      sc.add(model);
    },
    frame(t) {
      if (!r || !cv.isConnected || $('ov-shop').classList.contains('hidden')) return;
      const w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) return;
      if (cv.width !== Math.round(w * r.getPixelRatio()) || cv.height !== Math.round(h * r.getPixelRatio())) { r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
      const P = model.userData, s = Math.sin(t * 9);
      model.rotation.y = t * 0.9;                       // מסתובב לאט
      P.legs[0].rotation.x = s * 0.9; P.legs[1].rotation.x = -s * 0.9;  // אנימציית ריצה
      P.arms[0].rotation.set(-s * 0.8, 0, -0.12); P.arms[1].rotation.set(s * 0.8, 0, 0.12);
      P.body.position.y = Math.abs(Math.cos(t * 9)) * 0.08;
      if (P.cape) P.cape.rotation.x = -(0.7 + Math.sin(t * 7) * 0.12);
      r.render(sc, cam);
    },
  };
})();
function openShop(from, tab = 'items') { shopReturn = from; shopTab = tab; shopMode = from === 'ov-menu' ? selected : mode.id; previewId = skinId; renderShop(); show('ov-shop'); }
document.querySelectorAll('.shop-tab').forEach((t) => t.addEventListener('click', () => { shopTab = t.dataset.tab; renderShop(); }));

// ---------- מצב תרגול (לפי הנושאים של המצב) ----------
let practiceCalm = store.get('practiceCalm', false);
function topicStats(t) {
  const qstats = statsOf(mode.id);
  let c = 0, w = 0, mastered = 0;
  for (const id of t.ids) {
    const s = qstats[id];
    if (!s) continue;
    c += s.c; w += s.w;
    if (s.last && s.c >= 2) mastered++;
  }
  return { c, w, mastered, acc: c + w ? Math.round((100 * c) / (c + w)) : null };
}
function renderPractice() {
  $('practice-title').textContent = `🎯 תרגול לפי נושא — ${mode.title}`;
  const wrap = $('topic-list');
  wrap.innerHTML = '';
  for (const t of mode.topics) {
    const st = topicStats(t);
    const btn = document.createElement('button');
    btn.className = 'topic';
    btn.innerHTML = '<span class="ic"></span><span class="tx"><b></b><small></small></span><span class="bar"><i></i></span>';
    btn.querySelector('.ic').textContent = t.icon;
    btn.querySelector('b').textContent = t.name;
    btn.querySelector('small').textContent = (st.acc != null ? `${st.acc}% הצלחה` : 'עוד לא תורגל');
    btn.querySelector('.bar i').style.width = `${(100 * st.mastered) / t.ids.length}%`;
    btn.addEventListener('click', () => startRun({ ...t, calm: practiceCalm }));
    wrap.appendChild(btn);
  }
  $('calm-toggle').checked = practiceCalm;
}
$('calm-toggle').addEventListener('change', (e) => { practiceCalm = e.target.checked; store.set('practiceCalm', practiceCalm); });
async function openPractice(id) {
  if (!selectMode(id)) return;
  await ensureMode(id);
  renderPractice();
  show('ov-practice');
}
$('btn-practice-back').addEventListener('click', () => { refreshMenu(); show('ov-menu'); });

// ---------- לוח שיאים (נפרד לכל מצב) ----------
let boardReturn = 'ov-menu';
async function openBoard(from, modeId = mode.id, highlightId = null) {
  boardReturn = from;
  show('ov-board');
  $('board-title').textContent = `🏆 לוח השיאים — ${MODES[modeId].title}`;
  const list = $('board-list'), msg = $('board-msg');
  list.innerHTML = '';
  msg.textContent = 'טוען…';
  const res = await Board.top(modeId);
  if (!res.ok) {
    msg.textContent = Board.isRemote
      ? 'לוח השיאים לא זמין כרגע — בדקו את החיבור לאינטרנט ונסו שוב.'
      : 'לוח השיאים לא מוגדר: מקומית צריך להריץ את serve.mjs, ובאינטרנט למלא את js/config.js.';
    return;
  }
  const mine = new Set(store.get('myEntries', []));
  msg.textContent = res.scores.length ? '' : 'הלוח עוד ריק — היו הראשונים!';
  res.scores.forEach((s, i) => {
    const li = document.createElement('li');
    if (mine.has(s.id)) li.classList.add('mine');
    if (s.id === highlightId) li.classList.add('new');
    const rank = document.createElement('span'); rank.className = 'rk'; rank.textContent = i < 3 ? ['🥇', '🥈', '🥉'][i] : String(i + 1);
    const name = document.createElement('span'); name.className = 'nm'; name.dir = 'auto'; name.textContent = s.name;
    const meta = document.createElement('span'); meta.className = 'mt'; meta.textContent = `✅ ${s.correct}`;
    const sc = document.createElement('b'); sc.textContent = s.score.toLocaleString('he-IL');
    li.append(rank, name, meta, sc);
    list.appendChild(li);
  });
}
$('btn-over-board').addEventListener('click', () => openBoard('ov-over'));
$('btn-board-back').addEventListener('click', () => { if (boardReturn === 'ov-menu') refreshMenu(); show(boardReturn); });
async function submitScore() {
  const name = $('name-input').value.trim().replace(/\s+/g, ' ');
  const err = Board.validateName(name);
  if (err) { $('submit-msg').textContent = err; return; }
  $('btn-submit').disabled = true;
  $('submit-msg').textContent = 'שולח…';
  store.set('playerName', name);
  const res = await Board.submit({ mode: mode.id, name, score: G.score, correct: G.correct, wrong: G.wrong, coins: G.coinsRun });
  if (!res.ok) {
    $('submit-msg').textContent = res.error || 'השליחה נכשלה — נסו שוב.';
    $('btn-submit').disabled = false;
    return;
  }
  G.submitted = true;
  store.set('myEntries', [...store.get('myEntries', []), res.entry.id].slice(-50));
  $('submit-wrap').classList.add('hidden');
  $('btn-revive').classList.add('hidden'); // אחרי שליחה הריצה סגורה
  openBoard('ov-over', mode.id, res.entry.id);
}
$('btn-submit').addEventListener('click', submitScore);
$('name-input').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') submitScore(); });

// ---------- חיווט כפתורים ----------
for (const card of document.querySelectorAll('.mode-card')) {
  const id = card.dataset.mode;
  card.addEventListener('click', (e) => {
    if (e.target.closest('.card-links')) return;
    if (selectMode(id) && e.detail === 2) playSelected(); // לחיצה כפולה = שחק
  });
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (selectMode(id)) playSelected(); }
  });
  card.querySelector('.lnk-practice')?.addEventListener('click', () => openPractice(id));
  card.querySelector('.lnk-board')?.addEventListener('click', () => { if (MODES[id].available) openBoard('ov-menu', id); else toastMenu('מצב זה יגיע בקרוב'); });
}
$('btn-play').addEventListener('click', playSelected);
$('btn-shop').addEventListener('click', () => openShop('ov-menu'));
$('btn-skins').addEventListener('click', () => openShop('ov-menu', 'skins'));
$('btn-pause-shop').addEventListener('click', () => openShop('ov-pause'));
$('btn-howto').addEventListener('click', () => show('ov-howto'));
$('btn-howto-back').addEventListener('click', () => show('ov-menu'));
$('btn-mute').addEventListener('click', () => openSound('ov-menu'));
document.addEventListener('pointerdown', () => Audio.unlock());
$('btn-shop-back').addEventListener('click', () => { if (shopReturn === 'ov-menu') refreshMenu(); show(shopReturn); });
$('btn-again').addEventListener('click', () => startRun(G.practice));
$('btn-over-shop').addEventListener('click', () => openShop('ov-over'));
$('btn-over-menu').addEventListener('click', goMenu);
$('btn-revive').addEventListener('click', revive);
$('btn-fb').addEventListener('click', () => continueFeedback());
for (const id of ['btn-say', 'fb-say']) $(id).addEventListener('click', (e) => say(e.currentTarget.dataset.say));
$('btn-resume').addEventListener('click', togglePause);
$('btn-pause-menu').addEventListener('click', goMenu);
$('btn-pause').addEventListener('click', togglePause);
$('btn-idk').addEventListener('click', useIdk);
$('btn-mag').addEventListener('click', useMagnet);
for (const b of document.querySelectorAll('button')) b.addEventListener('pointerdown', (e) => e.stopPropagation());

// ---------- לולאה ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  G.clock += dt;
  if (G.mode === 'run') { update(dt); Audio.setSpeed(G.speed, BASE_SPEED, MAX_SPEED); }
  else if (G.mode === 'feedback') updateFeedback(dt);
  for (const d of menuDeco) { d.visible = G.mode === 'menu'; if (d.visible) M.animateCreature(d, G.clock); }
  animatePlayer(dt);
  updateCamera(dt);
  world.update(G.dist || 0, Math.max(190, (G.speed || BASE_SPEED) * READ_TIME + 70), camera);
  updateSparks(dt);
  preview.frame(G.clock);
  blendEnv(dt);
  renderer.render(scene, camera);
}
// מעבר רך בתאורה ובערפל בין אזורים (למשל לערפל של גשר שער הזהב)
const tmpC = new THREE.Color();
function blendEnv(dt) {
  const e = world.envAt(G.dist || 0);
  const k = 1 - Math.exp(-dt * 1.6);
  scene.fog.color.lerp(tmpC.set(e.fog), k);
  scene.background.copy(scene.fog.color);
  scene.fog.near += (e.near - scene.fog.near) * k;
  scene.fog.far += (e.far - scene.fog.far) * k;
  hemi.color.lerp(tmpC.set(e.hemi[0]), k); hemi.groundColor.lerp(tmpC.set(e.hemi[1]), k);
  hemi.intensity += (e.hemi[2] - hemi.intensity) * k;
  sun.color.lerp(tmpC.set(e.sun[0]), k); sun.intensity += (e.sun[1] - sun.intensity) * k;
  fill.color.lerp(tmpC.set(e.fill[0]), k); fill.intensity += (e.fill[1] - fill.intensity) * k;
  renderer.toneMappingExposure += (e.exposure - renderer.toneMappingExposure) * k;
}

function scorePop(text) {
  const box = $('st-score');
  box.querySelectorAll('.score-pop').forEach((p) => p.remove());
  const p = document.createElement('span');
  p.className = 'score-pop';
  p.dir = 'ltr';
  p.textContent = text;
  box.appendChild(p);
  setTimeout(() => p.remove(), 1300);
}
// אנימציית "האותיות של המילה מתחברות ורוקדות" אחרי תשובה נכונה
const DANCE_COLORS = ['#ff4d6d', '#ffb703', '#3ddc97', '#4cc9f0', '#9b5de5', '#f15bb5', '#ff7f11'];
function danceWord(word) {
  document.querySelectorAll('.dance').forEach((d) => d.remove());
  const wrap = document.createElement('div');
  wrap.className = 'dance';
  wrap.dir = 'ltr';
  [...word].forEach((ch, i) => {
    const s = document.createElement('span');
    s.textContent = ch === ' ' ? '\u00a0' : ch;
    s.style.setProperty('--i', i);
    s.style.setProperty('--fx', `${Math.round((Math.random() - 0.5) * 700)}px`);
    s.style.setProperty('--fy', `${Math.round((Math.random() - 0.5) * 420)}px`);
    s.style.setProperty('--fr', `${Math.round((Math.random() - 0.5) * 360)}deg`);
    s.style.color = DANCE_COLORS[i % DANCE_COLORS.length];
    wrap.appendChild(s);
  });
  hud.root.appendChild(wrap);
  setTimeout(() => wrap.remove(), 2000);
}

await ensureMode(selected);
resetRun();
goMenu();
$('loading').remove();
requestAnimationFrame(frame);
// גישה לבדיקות מהקונסול — רק בפיתוח מקומי
if (['localhost', '127.0.0.1'].includes(location.hostname)) {
  window.__civrun = { Audio, G, inv, wallets, earned, world, trackOrder, renderTracks, get wallet() { return walletOf(mode.id); }, get mode() { return mode; }, renderer, scene, camera, update, startRun, playSelected, selectMode, pickQuestion, statsOf, continueFeedback, useIdk, useMagnet, moveLane, revive };
}
