// שרת למשחק: קבצים סטטיים + API ללוח השיאים המשותף.
// הרצה: node serve.mjs  →  http://127.0.0.1:5173   (HOST=0.0.0.0 כדי לשתף ברשת המקומית)
import { createServer } from 'node:http';
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const root = fileURLToPath(new URL('.', import.meta.url));
const port = Number(process.env.PORT) || 5173;
const host = process.env.HOST || '127.0.0.1';
const dataDir = join(root, 'server-data');
const scoresFile = join(dataDir, 'scores.json');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml' };

// ---------- לוח שיאים ----------
const KEEP = 200, SHOW = 20;
const MODES = ['civics', 'english'];
const NAME_RE = /^[A-Za-z0-9\u05D0-\u05EA _.'-]+$/; // כמו ב-js/leaderboard.js וב-supabase/setup.sql
let scores = [];
try { scores = JSON.parse(await readFile(scoresFile, 'utf8')); } catch { scores = []; }
let writing = Promise.resolve();
const persist = () => (writing = writing.then(async () => {
  await mkdir(dataDir, { recursive: true });
  const tmp = scoresFile + '.tmp';
  await writeFile(tmp, JSON.stringify(scores));
  await rename(tmp, scoresFile);
}).catch((e) => console.error('save failed', e)));
const lastPost = new Map(); // הגבלת קצב לפי כתובת (בזיכרון בלבד, לא נשמר)

const json = (res, code, obj) => {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
};
const pub = (s) => ({ id: s.id, mode: s.mode || 'civics', name: s.name, score: s.score, correct: s.correct, at: s.at });
const isInt = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;

function validate(b) {
  if (!b || typeof b !== 'object') return 'בקשה לא תקינה';
  const mode = b.mode ?? 'civics';
  if (!MODES.includes(mode)) return 'מצב משחק לא תקין';
  const name = typeof b.name === 'string' ? b.name.trim().replace(/\s+/g, ' ') : '';
  if (name.length < 2 || name.length > 16 || !NAME_RE.test(name)) return 'שם לא תקין';
  if (!isInt(b.score, 10_000_000) || !isInt(b.correct, 5000) || !isInt(b.wrong, 5000) || !isInt(b.coins, 100_000)) return 'נתונים לא תקינים';
  // בדיקת סבירות: לכל היותר 2000 לתשובה נכונה (×10 רצף ×2 בוס) ו-10 למטבע
  if (b.score > b.correct * 2000 + b.coins * 10 || b.score % 10 !== 0) return 'הניקוד לא סביר';
  return { mode, name, score: b.score, correct: b.correct, wrong: b.wrong, coins: b.coins };
}

async function api(req, res) {
  if (req.method === 'GET') {
    const mode = new URL(req.url, 'http://x').searchParams.get('mode') || 'civics';
    const top = scores.filter((s) => (s.mode || 'civics') === mode).sort((a, b) => b.score - a.score || a.at - b.at).slice(0, SHOW).map(pub);
    return json(res, 200, { scores: top });
  }
  if (req.method !== 'POST') return json(res, 405, { error: 'method' });
  const ip = req.socket.remoteAddress || '?';
  const now = Date.now();
  if (now - (lastPost.get(ip) || 0) < 5000) return json(res, 429, { error: 'רגע… אפשר לשלוח שוב בעוד כמה שניות' });
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 2048) return json(res, 413, { error: 'גדול מדי' });
  }
  let parsed;
  try { parsed = JSON.parse(body); } catch { return json(res, 400, { error: 'בקשה לא תקינה' }); }
  const v = validate(parsed);
  if (typeof v === 'string') return json(res, 400, { error: v });
  lastPost.set(ip, now);
  const entry = { id: randomUUID(), ...v, at: now };
  scores.push(entry);
  scores.sort((a, b) => b.score - a.score || a.at - b.at);
  // שומרים עד KEEP לכל מצב
  const kept = {};
  scores = scores.filter((s) => (kept[s.mode || 'civics'] = (kept[s.mode || 'civics'] || 0) + 1) <= KEEP);
  await persist();
  const rank = scores.filter((s) => (s.mode || 'civics') === entry.mode).findIndex((s) => s.id === entry.id) + 1;
  return json(res, 201, { entry: pub(entry), rank: rank || null });
}

// ---------- שרת ----------
createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/scores') return api(req, res).catch((e) => { console.error(e); json(res, 500, { error: 'שגיאת שרת' }); });
  const path = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
  if (path.startsWith('..') || path.startsWith('server-data' + sep) || path.startsWith('server-data/') || path === 'serve.mjs') { res.writeHead(403).end(); return; }
  const file = join(root, path || 'index.html');
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  } catch {
    res.writeHead(404).end('not found');
  }
}).listen(port, host, () => console.log(`civics-runner: http://${host}:${port}`));
