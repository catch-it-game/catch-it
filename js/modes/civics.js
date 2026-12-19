// מצב אזרחות: 30 השאלות, סביבת הכנסת, יצורי תפקידים ובוסים "אויבי הדמוקרטיה".
import { shuffle } from '../util.js';
import { makeCreature, makeBoss } from '../models.js';
import { knessetTheme } from '../themes/knesset.js';

export const ROLES = {
  mk:          { name: 'חבר כנסת',     topic: 'הרשות המחוקקת' },
  minister:    { name: 'שר',           topic: 'הרשות המבצעת' },
  speaker:     { name: 'יו״ר הכנסת',   topic: 'ניהול הדיון הדמוקרטי' },
  judge:       { name: 'שופט',         topic: 'הרשות השופטת' },
  comptroller: { name: 'מבקר המדינה',  topic: 'מנגנון פיקוח' },
  journalist:  { name: 'עיתונאי',      topic: 'התקשורת' },
  protester:   { name: 'מפגין',        topic: 'החברה האזרחית' },
};

const BOSSES = {
  bull:   { name: 'שור העריצות',      qids: [24, 23, 21] },
  stamp:  { name: 'המַפלה עם החותמת', qids: [17, 16, 19, 18] },
  censor: { name: 'הצנזור',           qids: [8, 5, 26] },
};

const TOPICS = [
  { id: 'approach',   name: 'גישות כלכליות-חברתיות',         icon: '⚖️', ids: [1, 2] },
  { id: 'rights',     name: 'זכויות האדם',                   icon: '🛡️', ids: [3, 4, 5, 6, 7, 14, 15, 16] },
  { id: 'freedoms',   name: 'חירויות',                       icon: '🕊️', ids: [8, 9, 10, 11, 12, 13] },
  { id: 'equality',   name: 'שוויון, אפליה וזכויות קבוצתיות', icon: '🤝', ids: [17, 18, 19, 20] },
  { id: 'principles', name: 'עקרונות הדמוקרטיה',             icon: '🏛️', ids: [21, 23, 24, 25, 26, 27] },
  { id: 'government', name: 'בחירות, רשויות ופיקוח',          icon: '🗳️', ids: [22, 28, 29, 30] },
];

// קטגוריות שיש בהן פחות משלוש תשובות במאגר — מסיחים נוספים מאותה קטגוריה (לא שאלות חדשות).
const EXTRA_DISTRACTORS = {
  approach:   ['הגישה הרפובליקנית'],
  rightsType: ['זכויות חברתיות', 'זכויות פוליטיות'],
  sovereign:  ['הממשלה', 'הכנסת'],
};

export const civics = {
  id: 'civics',
  title: 'אזרחות',
  subtitle: 'מרוץ הכנסת',
  available: true,
  dataUrl: 'data/civics.json',
  unit: 'שאלות',
  coin: { kind: 'mandate', name: 'מנדטים', icon: 'mandate' },   // שם המטבע שייך למקצוע
  palette: { lanes: ['#3ea6ff', '#ffb020', '#c77dff'] },
  theme: knessetTheme,
  obstacles: { low: ['ballot', 'barrier'], high: ['gavel'] },
  bosses: {
    every: 5,
    order: ['bull', 'stamp', 'censor'],
    list: BOSSES,
    items: { bull: ['ball', 'chainbar'], stamp: ['stamp', 'banner'], censor: ['taperoll', 'tapestrip'] },
    intro: 'אויב הדמוקרטיה זורק מכשולים — התחמקו!',
    win: 'הדמוקרטיה מנצחת 🎉',
  },
  topics: TOPICS,
  items: [],
  byId: new Map(),

  async load() {
    if (this.items.length) return;
    const r = await fetch(this.dataUrl);
    this.items = await r.json();
    this.byId = new Map(this.items.map((q) => [q.id, q]));
  },
  get(id) { return this.byId.get(id); },
  pool(practice) { return practice ? [...practice.ids] : this.items.map((q) => q.id); },

  // מחזיר 3 מסלולים: {text, correct} או null (מסלול חסום בשאלות דו-ברירה).
  buildLanes(q) {
    let wrong;
    if (q.options) wrong = [...q.options];
    else {
      const pool = this.items.filter((x) => x.category === q.category && x.id !== q.id).map((x) => x.answer)
        .concat(EXTRA_DISTRACTORS[q.category] || []);
      wrong = shuffle([...new Set(pool)].filter((t) => t !== q.answer)).slice(0, 2);
    }
    const opts = shuffle([{ text: q.answer, correct: true }, ...wrong.map((t) => ({ text: t, correct: false }))]);
    return opts.length === 2 ? [opts[0], null, opts[1]] : opts;
  },
  makeHerald(q) { return makeCreature(q.role, ROLES[q.role].name); },
  makeBoss(key) { return makeBoss(key, BOSSES[key].name); },
  topicLabel(q) { const r = ROLES[q.role]; return `${r.name} · ${r.topic}`; },
  prompt(q) { return { text: q.prompt }; },
  feedback(q) { return { prompt: q.prompt, right: q.answer, tip: q.tip }; },
  review(q) { return { q: q.prompt, a: q.answer, tip: q.tip }; },
  menuDeco() {
    const a = makeCreature('judge', ROLES.judge.name);
    a.position.set(-2.6, 0, -4); a.rotation.y = 0.5;
    const b = makeCreature('protester', ROLES.protester.name);
    b.position.set(2.7, 0, -4.5); b.rotation.y = -0.5;
    return [a, b];
  },
};
