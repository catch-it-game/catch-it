// סאונד: מוזיקת רקע שנכתבת בקוד (Web Audio API) + ערוץ לאפקטים.
// אין כאן קבצי שמע ואין שירים מוגנים — הכול מסונתז: תופים, בס, אקורדים ומלודיה
// שנוצרת אלגוריתמית מתוך הסולם והאקורדים של כל רצועה (עם זרע קבוע, כדי שהמנגינה תהיה מוכרת).
//
//   master ─┬─ musicBus ← duck ← (רצועות)
//           └─ sfxBus   ← (אפקטים מ-main.js)

const KEY = 'civrun.audio';
const DEFAULTS = { musicOn: true, sfxOn: true, music: 0.6, sfx: 0.8 };
export const settings = (() => {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* */ }
  // הגדרה ישנה: כפתור השתקה אחד
  try { if (localStorage.getItem('civrun.muted') === 'true' && !('musicOn' in s)) { s.musicOn = false; s.sfxOn = false; } } catch { /* */ }
  return Object.assign({}, DEFAULTS, s);
})();
function save() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* */ } }

let ac = null, master, musicBus, duckGain, sfxBus, noiseBuf;
function build() {
  ac = new (window.AudioContext || window.webkitAudioContext)();
  master = ac.createGain();
  const comp = ac.createDynamicsCompressor();       // מונע קפיצות עוצמה כשהכול מתנגן יחד
  comp.threshold.value = -14; comp.ratio.value = 4;
  master.connect(comp).connect(ac.destination);
  musicBus = ac.createGain(); duckGain = ac.createGain();
  duckGain.connect(musicBus).connect(master);
  sfxBus = ac.createGain(); sfxBus.connect(master);
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  applyVolumes(true);
  setInterval(tick, 25);
  // בטאב מוסתר משהים את הכול (חוסך סוללה בטלפון)
  document.addEventListener('visibilitychange', () => {
    if (!ac) return;
    if (document.hidden) ac.suspend(); else if (unlocked) ac.resume();
  });
}
let unlocked = false;
/** נקרא בכל אינטראקציה של המשתמש. הדפדפן מרשה להשמיע רק אחרי אינטראקציה ראשונה. */
export function unlock() {
  try {
    if (!ac) build();
    if (ac.state === 'suspended' && !document.hidden) ac.resume();
    if (!unlocked) { unlocked = true; if (want) startTrack(want); }
  } catch { /* דפדפן בלי Web Audio */ }
}
export function context() { unlock(); return ac; }
export function sfxOut() { return sfxBus; }
export const sfxOn = () => settings.sfxOn && settings.sfx > 0;

function applyVolumes(now = false) {
  if (!ac) return;
  const t = ac.currentTime, tc = now ? 0.001 : 0.08;
  musicBus.gain.setTargetAtTime(settings.musicOn ? settings.music * 0.55 : 0, t, tc);
  sfxBus.gain.setTargetAtTime(settings.sfxOn ? settings.sfx : 0, t, tc);
}
export function set(patch) { Object.assign(settings, patch); save(); applyVolumes(); }

// ---------- כלים ----------
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
function env(g, t, a, peak, dec) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
}
function noise(t, dur, out, { type = 'highpass', freq = 7000, q = 0.7, vol = 0.2, dec = dur } = {}) {
  const s = ac.createBufferSource(); s.buffer = noiseBuf;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain(); env(g, t, 0.002, vol, dec);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random() * 0.5); s.stop(t + dec + 0.05);
}
const I = {
  kick(t, out, vol = 0.9) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    env(g, t, 0.003, vol, 0.28);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.35);
  },
  snare(t, out, vol = 0.35) {
    noise(t, 0.16, out, { type: 'bandpass', freq: 1900, q: 0.8, vol, dec: 0.16 });
    const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = 190;
    env(g, t, 0.002, vol * 0.6, 0.09); o.connect(g).connect(out); o.start(t); o.stop(t + 0.12);
  },
  clap(t, out, vol = 0.3) { for (let i = 0; i < 3; i++) noise(t + i * 0.011, 0.12, out, { type: 'bandpass', freq: 1300, q: 1.2, vol: vol * (i === 2 ? 1 : 0.6), dec: i === 2 ? 0.13 : 0.02 }); },
  hat(t, out, vol = 0.09, open = false) { noise(t, open ? 0.2 : 0.045, out, { freq: 8000, vol, dec: open ? 0.2 : 0.045 }); },
  bass(t, out, m, dur, vol = 0.32, type = 'sawtooth', cut = 700) {
    const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
    o.type = type; o.frequency.value = mtof(m);
    f.type = 'lowpass'; f.Q.value = 4;
    f.frequency.setValueAtTime(cut * 2.2, t); f.frequency.exponentialRampToValueAtTime(cut * 0.6, t + dur);
    env(g, t, 0.006, vol, dur);
    o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
  },
  lead(t, out, m, dur, vol = 0.12, type = 'square', cut = 2600) {
    const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
    o.type = type; o.frequency.value = mtof(m);
    f.type = 'lowpass'; f.frequency.value = cut;
    env(g, t, 0.008, vol, dur);
    o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
  },
  pad(t, out, ms, dur, vol = 0.05, cut = 1300) {
    const f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'lowpass'; f.frequency.value = cut;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.35, dur * 0.3));
    g.gain.setValueAtTime(vol, t + dur * 0.75);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(g).connect(out);
    for (const m of ms) for (const det of [-7, 7]) {
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det;
      o.connect(f); o.start(t); o.stop(t + dur + 0.05);
    }
  },
};

// ---------- מלודיה אלגוריתמית ----------
function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }
// מוטיב של 4 תיבות (64 צעדים): צלילי אקורד בפעמות חזקות, צעדים בסולם ביניהם
function makeMotif(def, seed) {
  const r = rng(seed), out = [];
  const scale = def.scale;
  for (let bar = 0; bar < 4; bar++) {
    const ch = def.chords[bar % def.chords.length];
    let deg = ch.tones[Math.floor(r() * ch.tones.length)];
    for (let s = 0; s < 16; s++) {
      const strong = s % 4 === 0;
      const p = def.rhythm[s];
      if (r() > p) { out.push(null); continue; }
      if (strong) deg = ch.tones[Math.floor(r() * ch.tones.length)] + (r() < 0.25 ? 7 : 0);
      else deg += r() < 0.5 ? 1 : -1;
      const oct = Math.floor(deg / 7), idx = ((deg % 7) + 7) % 7;
      out.push(def.root + 12 + oct * 12 + scale[idx]);
    }
  }
  return out;
}

// ---------- הרצועות ----------
// chords: לכל תיבה — שורש (חצאי טונים מעל root) ודרגות הסולם של האקורד (לבחירת צלילי מלודיה)
const TRACKS = {
  // תפריט: רגוע וחם — C מז'ור, אקורדים רכים וארפג'יו עדין
  menu: {
    bpm: 88, swing: 0, root: 48, scale: [0, 2, 4, 5, 7, 9, 11],
    chords: [{ r: 0, q: [0, 4, 7, 11], tones: [0, 2, 4] }, { r: 9, q: [0, 3, 7, 10], tones: [5, 7, 9] }, { r: 5, q: [0, 4, 7, 11], tones: [3, 5, 7] }, { r: 7, q: [0, 4, 7, 9], tones: [4, 6, 8] }],
    rhythm: [0.7, 0, 0.3, 0, 0.5, 0, 0.3, 0, 0.6, 0, 0.3, 0, 0.5, 0, 0.2, 0],
    seed: 7,
    step(o, t, s, bar, ch, mel, sd) {
      const R = this.root + ch.r;
      if (s === 0) I.pad(t, o, ch.q.map((x) => R + 12 + x), sd * 16 * 1.02, 0.035, 1000);
      if (s === 0 || s === 8) I.bass(t, o, R, sd * 7, 0.22, 'triangle', 500);
      if (s % 2 === 0) { const arp = ch.q[(s / 2) % ch.q.length]; I.lead(t, o, R + 24 + arp, sd * 1.8, 0.035, 'triangle', 2200); }
      if (s % 4 === 2) I.hat(t, o, 0.025);
      if (bar % 8 >= 4 && mel) I.lead(t, o, mel + 12, sd * 3, 0.04, 'sine');
    },
  },
  // אזרחות: מקפיצה ושמחה — F מז'ור, I-V-vi-IV, תוף "ארבע על הרצפה", היי-האט פתוח על ההפסק,
  // בס אוקטבות קופצני וסטאבים של אקורדים על ההפסקים (סגנון דאנס-פופ)
  civics: {
    bpm: 126, swing: 0, root: 41, scale: [0, 2, 4, 5, 7, 9, 11],
    chords: [{ r: 0, q: [0, 4, 7], tones: [0, 2, 4] }, { r: 7, q: [0, 4, 7], tones: [4, 6, 8] }, { r: 2, q: [0, 3, 7], tones: [1, 3, 5] }, { r: 10, q: [0, 4, 7], tones: [3, 5, 7] }],
    rhythm: [0.9, 0, 0.5, 0.6, 0, 0.5, 0.8, 0, 0.9, 0, 0.5, 0.6, 0, 0.6, 0.7, 0.3],
    seed: 23,
    step(o, t, s, bar, ch, mel, sd) {
      const R = this.root + ch.r;
      if (s % 4 === 0) I.kick(t, o, 0.9);
      if (s === 4 || s === 12) { I.clap(t, o, 0.28); I.snare(t, o, 0.14); }
      if (s % 4 === 2) I.hat(t, o, 0.08, true);                 // "פאמפ" — היי-האט פתוח על ההפסק
      else if (s % 2 === 1) I.hat(t, o, 0.035);
      if (bar % 4 === 3 && s >= 12) I.snare(t, o, 0.1 + (s - 12) * 0.05);   // מילוי לפני תיבה חדשה
      // בס קופצני: שורש בפעמה, אוקטבה מעליו על ההפסק
      if (s % 4 === 0) I.bass(t, o, R, sd * 1.4, 0.3, 'sawtooth', 700);
      if (s % 4 === 2) I.bass(t, o, R + 12, sd * 1.2, 0.24, 'sawtooth', 900);
      // סטאבים של אקורד על ההפסקים
      if (s % 4 === 2) I.pad(t, o, ch.q.map((x) => R + 24 + x), sd * 1.3, 0.05, 2600);
      if (mel) I.lead(t, o, mel + 12, sd * 1.5, bar % 8 >= 4 ? 0.08 : 0.06, 'square', 3000);
    },
  },
  // אנגלית: מקפיצה, "אמריקאית" — G מז'ור, I-V-vi-IV, שאפל קליל, מחיאות כפיים, בס סינקופי,
  // ריפים פנטטוניים ופעמונים (טמבורין) — סגנון פופ-קאנטרי עליז
  english: {
    bpm: 124, swing: 0.12, root: 43, scale: [0, 2, 4, 7, 9, 12, 14],   // פנטטונית מז'ורית
    chords: [{ r: 0, q: [0, 4, 7], tones: [0, 2, 3] }, { r: 7, q: [0, 4, 7], tones: [1, 3, 4] }, { r: 9, q: [0, 3, 7], tones: [2, 4, 5] }, { r: 5, q: [0, 4, 7], tones: [1, 3, 5] }],
    rhythm: [0.9, 0, 0.6, 0.5, 0.3, 0, 0.8, 0.4, 0.9, 0, 0.6, 0.5, 0.3, 0.4, 0.8, 0],
    seed: 77,
    step(o, t, s, bar, ch, mel, sd) {
      const R = this.root + ch.r;
      if (s === 0 || s === 7 || s === 8 || s === 10) I.kick(t, o, 0.85);
      if (s === 4 || s === 12) { I.snare(t, o, 0.2); I.clap(t, o, 0.3); }
      I.hat(t, o, s % 2 === 0 ? 0.06 : 0.03);                   // טמבורין רציף
      const bounce = [0, null, null, 12, null, null, 7, null, 0, null, 12, null, 7, null, 9, null][s];
      if (bounce != null) I.bass(t, o, R + bounce, sd * 1.6, 0.3, 'triangle', 1000);
      if (s === 2 || s === 6 || s === 10 || s === 14) I.pad(t, o, ch.q.map((x) => R + 24 + x), sd * 1.1, 0.05, 2400); // סטאבים על ההפסק
      if (mel) I.lead(t, o, mel + 12, sd * 1.6, bar % 8 >= 4 ? 0.08 : 0.06, bar % 8 >= 4 ? 'square' : 'triangle', 2800);
      if (bar % 2 === 1 && s % 4 === 0 && !mel) I.lead(t, o, R + 36 + ch.q[(s / 4) % 3], sd * 0.8, 0.035, 'triangle', 3200); // "פינג" קטן
    },
  },
};
for (const [id, d] of Object.entries(TRACKS)) {
  d.id = id;
  // A A' B A — שתי גרסאות למוטיב, כדי שהלולאה לא תישמע חוזרת מדי
  const A = makeMotif(d, d.seed), B = makeMotif(d, d.seed + 101);
  d.melody = [...A, ...A.map((m, i) => (i % 16 >= 12 ? null : m)), ...B, ...A];
}

// ---------- נגן ----------
let want = null;                 // הרצועה שאמורה להתנגן
const playing = [];              // מופעים פעילים (כולל רצועה שנמוגה)
let rate = 1;
function startTrack(id) {
  if (!ac || !TRACKS[id]) return;
  const cur = playing.find((p) => !p.fading);
  if (cur && cur.def.id === id) return;
  const t = ac.currentTime;
  for (const p of playing) if (!p.fading) { p.fading = true; p.gain.gain.setTargetAtTime(0.0001, t, 0.25); p.end = t + 1.2; }
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.setTargetAtTime(1, t + 0.05, 0.3);
  gain.connect(duckGain);
  playing.push({ def: TRACKS[id], gain, step: 0, next: t + 0.08, fading: false });
}
/** איזו רצועה מתנגנת: 'menu' | 'civics' | 'english' | null */
export function play(id) { want = id; if (unlocked) { if (id) startTrack(id); else stopAll(); } }
function stopAll() { if (!ac) return; const t = ac.currentTime; for (const p of playing) if (!p.fading) { p.fading = true; p.gain.gain.setTargetAtTime(0.0001, t, 0.2); p.end = t + 1; } }
/** המוזיקה מואצת קצת עם מהירות הריצה (עד +15%) */
export function setSpeed(speed, base = 12, max = 34) { rate = 1 + Math.min(1, Math.max(0, (speed - base) / (max - base))) * 0.15; }
export function resetSpeed() { rate = 1; }
/** טעות: המוזיקה מתעמעמת לרגע ואז חוזרת */
export function duck() {
  if (!ac) return;
  const t = ac.currentTime;
  duckGain.gain.cancelScheduledValues(t);
  duckGain.gain.setTargetAtTime(0.18, t, 0.04);
  duckGain.gain.setTargetAtTime(1, t + 1.1, 0.4);
}
/** השהיה: מוזיקה שקטה יותר עד שממשיכים */
export function setPaused(p) {
  if (!ac) return;
  const t = ac.currentTime;
  duckGain.gain.cancelScheduledValues(t);
  duckGain.gain.setTargetAtTime(p ? 0.3 : 1, t, 0.12);
}
function tick() {
  if (!ac || ac.state !== 'running') return;
  const now = ac.currentTime;
  for (let i = playing.length - 1; i >= 0; i--) {
    const p = playing[i];
    if (p.fading && now > p.end) { p.gain.disconnect(); playing.splice(i, 1); continue; }
    if (p.next < now - 0.25) p.next = now + 0.05;          // חזרה מטאב מוסתר: לא "מדביקים" צלילים שהוחמצו
    const d = p.def;
    while (p.next < now + 0.12) {
      const sd = 60 / (d.bpm * rate) / 4;                    // אורך צעד (שש-עשרית)
      const s = p.step % 16, bar = Math.floor(p.step / 16);
      const sw = s % 2 === 1 ? d.swing * sd : 0;
      if (settings.musicOn && settings.music > 0) {
        try { d.step(p.gain, p.next + sw, s, bar, d.chords[bar % d.chords.length], d.melody[p.step % d.melody.length], sd); } catch { /* */ }
      }
      p.next += sd; p.step++;
    }
  }
}
// לבדיקות
export const _debug = () => ({ state: ac?.state, unlocked, want, rate, playing: playing.map((p) => ({ id: p.def.id, fading: p.fading, step: p.step })), duck: duckGain?.gain.value, music: musicBus?.gain.value, sfx: sfxBus?.gain.value });
