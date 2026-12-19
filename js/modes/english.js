// מצב אנגלית: 120 מילים, שני כיווני תרגום, מסיחים שאף פעם לא נכונים גם הם.
// העולם: אמריקה (js/themes/america.js). המכשולים: מפלצות-אותיות (js/letters.js).
import { shuffle, pick } from '../util.js';
import { americaTheme } from '../themes/america.js';
import { loadFont, acquireLetter, releaseLetter, makeLetterBoss, menuLetters } from '../letters.js';

export const CATEGORIES = [
  { id: 'verb',      name: 'פעלים',        icon: '🏃' },
  { id: 'noun',      name: 'שמות עצם',     icon: '📦' },
  { id: 'adjective', name: 'שמות תואר',    icon: '🎨' },
  { id: 'connector', name: 'מילות קישור',  icon: '🔗' },
  { id: 'all',       name: 'הכול',         icon: '🌎' },
];
export const DIRECTIONS = [
  { id: 'en-he', name: 'אנגלית → עברית' },
  { id: 'he-en', name: 'עברית → אנגלית' },
  { id: 'mixed', name: 'מעורב' },
];
const POS_NAME = { verb: 'פועל', noun: 'שם עצם', adjective: 'שם תואר', connector: 'מילת קישור' };

// פירוק המשמעויות בעברית: "להקים, לבסס" → ["להקים", "לבסס"]
export const meanings = (he) => he.split(',').map((s) => s.trim()).filter(Boolean);

// האם אסור ששתי מילים יופיעו באותה שאלה? (אותה קבוצה, או משמעות עברית משותפת)
export function clash(a, b) {
  if (a.id === b.id) return true;
  if (a.group && a.group === b.group) return true;
  const ma = meanings(a.he);
  return meanings(b.he).some((m) => ma.includes(m));
}

let speakVoice = null;
function pickVoice() {
  if (!('speechSynthesis' in window)) return null;
  const vs = speechSynthesis.getVoices().filter((v) => /^en[-_]/i.test(v.lang));
  return vs.find((v) => /en[-_]US/i.test(v.lang) && /Google|Natural|Aria|Jenny|Samantha/i.test(v.name))
    || vs.find((v) => /en[-_]US/i.test(v.lang)) || vs[0] || null;
}
if ('speechSynthesis' in window) speechSynthesis.addEventListener?.('voiceschanged', () => { speakVoice = pickVoice(); });

export const english = {
  id: 'english',
  title: 'אנגלית',
  subtitle: 'ריצה באמריקה',
  available: true,
  dataUrl: 'data/english.json',
  unit: 'מילים',
  coin: { kind: 'dollar', name: 'דולרים', icon: 'dollar' },
  learnedAfter: 3,                       // 3 תשובות נכונות ברצף = "נלמדה", מופיעה פחות
  palette: { lanes: ['#3ea6ff', '#ffb020', '#c77dff'] },
  theme: americaTheme,
  // low = אות נמוכה (קופצים), high = אות על רגליים ארוכות (מחליקים), runner = אות שרצה לעברך (עוקפים; רק כמכשול בודד)
  // patterns: מחולל הדפוסים הצפוף (קיר/זיגזג/קפיצה-ואז-החלקה/מיוחדים) במקום שורות בודדות
  obstacles: { low: ['low'], high: ['high'], solo: ['runner'], special: ['runner', 'roll', 'hop', 'spin'], patterns: true },
  bosses: {
    every: 5,
    order: ['letters'],
    list: { letters: { name: 'מפלצת האותיות', get qids() { return english.items.map((w) => w.id); } } },
    items: { letters: ['low', 'high'] },
    intro: 'מפלצת האותיות זורקת אותיות — התחמקו!',
    win: 'המילים מנצחות 🎉',
  },
  crashExplain: true,                    // אחרי התנגשות — הסבר על המילה של השער הקרוב
  topics: [],
  settings: { cat: 'all', dir: 'en-he' },
  items: [],
  byId: new Map(),

  async load() {
    if (this.items.length) return;
    const r = await fetch(this.dataUrl);
    this.items = await r.json();
    this.byId = new Map(this.items.map((w) => [w.id, w]));
    this.topics = CATEGORIES.filter((c) => c.id !== 'all')
      .map((c) => ({ ...c, ids: this.items.filter((w) => w.partOfSpeech === c.id).map((w) => w.id) }));
    speakVoice = pickVoice();
    await loadFont();
  },
  get(id) { return this.byId.get(id); },
  pool() {
    const c = this.settings.cat;
    return this.items.filter((w) => c === 'all' || w.partOfSpeech === c).map((w) => w.id);
  },

  // לכל שער נקבע כיוון (בכיוון מעורב — אקראי) והוא נשמר על השאלה עצמה
  instance(w) {
    const d = this.settings.dir;
    const dir = d === 'mixed' ? (Math.random() < 0.5 ? 'en-he' : 'he-en') : d;
    return { ...w, dir };
  },

  // מסיחים: אותו חלק דיבור בלבד, ואף אחד מהם לא מתנגש עם התשובה או עם המסיח השני
  distractors(w) {
    const out = [];
    for (const c of shuffle(this.items.filter((x) => x.partOfSpeech === w.partOfSpeech))) {
      if (clash(c, w) || out.some((o) => clash(o, c))) continue;
      out.push(c);
      if (out.length === 2) break;
    }
    return out;
  },
  buildLanes(q) {
    const field = q.dir === 'he-en' ? 'en' : 'he';
    const opts = [q, ...this.distractors(q)].map((w, i) => ({ text: w[field], correct: i === 0, id: w.id }));
    return shuffle(opts);
  },
  makeHerald() { return null; },
  // מכשול-אות: באנגלית → עברית האות היא אות הפתיחה של המילה הבאה; בכיוון ההפוך אות אקראית (כדי לא לגלות את התשובה)
  makeObstacle(kind, q) {
    const ABC = 'ABCDEFGHIJKLMNOPRSTUVWY';
    const ch = q && q.dir === 'en-he' && Math.random() < 0.7 ? q.en[0].toUpperCase() : pick([...ABC]);
    const g = acquireLetter(ch, kind);
    g.userData.recycle = () => releaseLetter(g);
    return g;
  },
  makeBoss(key) { return makeLetterBoss(this.bosses.list[key].name, pick(['WORD', 'ABC', 'BIG', 'WORDS'])); },
  celebrate(q) { return q.en; },
  topicLabel(q) {
    return `${POS_NAME[q.partOfSpeech]} · ${q.dir === 'he-en' ? 'עברית → אנגלית' : 'אנגלית → עברית'}`;
  },
  prompt(q) {
    return q.dir === 'he-en' ? { text: q.he, big: true } : { text: q.en, big: true, say: q.en };
  },
  feedback(q) {
    return {
      prompt: q.dir === 'he-en' ? q.he : q.en,
      right: q.dir === 'he-en' ? q.en : q.he,
      tip: `${q.en} = ${q.he}`,
      example: q.example,
      say: q.en,
    };
  },
  review(w) { return { q: w.en, a: w.he, tip: w.example }; },
  menuDeco() { return menuLetters(); },

  say(text, muted) {
    if (muted || !('speechSynthesis' in window) || !text) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = 0.9;
    if (speakVoice) u.voice = speakVoice;
    speechSynthesis.speak(u);
  },
};
