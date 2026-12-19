// לקוח ללוח השיאים המשותף, לוח נפרד לכל מצב משחק. אין רשומות מומצאות — רק מה שהשחקנים שולחים.
// אם config.js מוגדר → Supabase (אירוח באינטרנט). אחרת → /api/scores של serve.mjs (מקומי).
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

export const NAME_RE = /^[A-Za-z0-9\u05D0-\u05EA _.'-]+$/;
const remote = Boolean(SUPABASE_URL && SUPABASE_KEY);

export function validateName(name) {
  if (name.length < 2) return 'השם צריך להכיל לפחות 2 תווים';
  if (name.length > 16) return 'עד 16 תווים';
  if (!NAME_RE.test(name)) return 'רק אותיות בעברית או באנגלית, ספרות, רווח ו- _ . \' -';
  return null;
}

async function request(url, opts = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const r = await fetch(url, { ...opts, signal: ctrl.signal });
    const data = await r.json().catch(() => ({}));
    return { status: r.status, ok: r.ok, data };
  } catch {
    return { status: 0, ok: false, data: {} };
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Supabase ----------
function rpc(fn, body) {
  const headers = { 'Content-Type': 'application/json', apikey: SUPABASE_KEY };
  if (SUPABASE_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SUPABASE_KEY}`; // מפתח anon ישן (JWT)
  return request(`${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(body) });
}
function remoteError(res) {
  const msg = String(res.data.message || '');
  if (msg.includes('rate_limited')) return 'רגע… אפשר לשלוח שוב בעוד כמה שניות';
  if (res.data.code === '23514') return 'הנתונים לא עברו בדיקה';
  return undefined;
}
async function remoteTop(mode) {
  const res = await rpc('top_scores', { p_mode: mode, lim: 20 });
  if (!res.ok || !Array.isArray(res.data)) return { ok: false };
  return { ok: true, scores: res.data.map((s) => ({ id: s.id, name: s.name, score: s.score, correct: s.correct, at: Date.parse(s.created_at) })) };
}
async function remoteSubmit(e) {
  const res = await rpc('submit_score', { p_mode: e.mode, p_name: e.name, p_score: e.score, p_correct: e.correct, p_wrong: e.wrong, p_coins: e.coins });
  if (!res.ok || !res.data || !res.data.id) return { ok: false, error: remoteError(res) };
  return { ok: true, entry: res.data, rank: res.data.rank };
}

// ---------- שרת מקומי ----------
async function localTop(mode) {
  const res = await request('/api/scores?mode=' + encodeURIComponent(mode));
  return res.ok ? { ok: true, scores: res.data.scores || [] } : { ok: false };
}
async function localSubmit(e) {
  const res = await request('/api/scores', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(e) });
  return res.ok ? { ok: true, ...res.data } : { ok: false, error: res.data.error };
}

export const isRemote = remote;
export const top = remote ? remoteTop : localTop;
export const submit = remote ? remoteSubmit : localSubmit;
