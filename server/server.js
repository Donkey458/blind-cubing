/* Blind-Cubing: Server für Konten und Sync. Liefert auch die Website (public/) aus.
   Ohne Abhängigkeiten: node:http, node:sqlite, node:crypto (Node 24).
   Umgebung: PORT (3000), DATA_DIR (./data), PUBLIC_DIR (../public), COOKIE_SECURE (1; lokal 0).

   API (alles unter /api, JSON; schreibende Anfragen brauchen den Header X-BC: 1 gegen CSRF):
     GET  /api/health                       -> {ok}
     POST /api/register {username,password} -> {username}  (setzt Session-Cookie)
     POST /api/login    {username,password} -> {username}
     POST /api/logout
     GET  /api/me                           -> {username} | 401
     POST /api/sync {since, changes:{key:{raw,mtime}}} -> {rev, changes:{key:{raw,mtime}}}
     POST /api/password {old,new}
     POST /api/delete {password}            -> Konto und alle Daten löschen

   Sync: Jeder gespeicherte Bereich (localStorage-Key) ist eine Zeile mit rev. Hat ein anderes Gerät den Bereich
   seit dem letzten Abgleich dieses Geräts geändert, werden Timer, Aktivität und gespeicherte Scrambles
   zusammengeführt, sonst gewinnt die neuere Änderung (mtime). */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {DatabaseSync} = require('node:sqlite');

const DEV = process.argv.includes('--dev');   // lokal: Port 5180, http ohne Secure-Cookie, Testdaten in data-dev/
const PORT = +(process.env.PORT || (DEV ? 5180 : 3000));
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, DEV ? 'data-dev' : 'data'));
const PUBLIC_DIR = path.resolve(process.env.PUBLIC_DIR || path.join(__dirname, '..', 'public'));
const COOKIE_SECURE = !DEV && process.env.COOKIE_SECURE !== '0';
const SESSION_DAYS = 180;
const MAX_BODY = 6 * 1024 * 1024, MAX_VALUE = 4 * 1024 * 1024;
const SYNC_KEYS = ['bld-letter-trainer-v1', 'scramble-anim-v1', 'bld-memo-v1', 'bld-timer-v1', 'bld-algs-v1',
                   'bld-saved-v1', 'bld-cycquiz-v1', 'bld-activity-v1', 'bld-layout-v1', 'bld-setup-v1'];
const RAW_KEYS = ['scramble-anim-v1'];   // reiner Text, alle anderen JSON

fs.mkdirSync(DATA_DIR, {recursive:true});
const db = new DatabaseSync(path.join(DATA_DIR, 'blind-cubing.sqlite'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, pw TEXT NOT NULL,
  created INTEGER NOT NULL, rev INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS data(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, key TEXT NOT NULL,
  raw TEXT NOT NULL, mtime INTEGER NOT NULL, rev INTEGER NOT NULL, PRIMARY KEY(user_id, key));`);
const q = {
  userByName: db.prepare('SELECT * FROM users WHERE username = ?'),
  userById: db.prepare('SELECT * FROM users WHERE id = ?'),
  addUser: db.prepare('INSERT INTO users(username, pw, created) VALUES(?, ?, ?)'),
  setPw: db.prepare('UPDATE users SET pw = ? WHERE id = ?'),
  delUser: db.prepare('DELETE FROM users WHERE id = ?'),
  bumpRev: db.prepare('UPDATE users SET rev = rev + 1 WHERE id = ? RETURNING rev'),
  addSess: db.prepare('INSERT INTO sessions(token, user_id, created, expires) VALUES(?, ?, ?, ?)'),
  sess: db.prepare('SELECT * FROM sessions WHERE token = ? AND expires > ?'),
  delSess: db.prepare('DELETE FROM sessions WHERE token = ?'),
  delUserSess: db.prepare('DELETE FROM sessions WHERE user_id = ? AND token <> ?'),
  oldSess: db.prepare('DELETE FROM sessions WHERE expires < ?'),
  row: db.prepare('SELECT * FROM data WHERE user_id = ? AND key = ?'),
  since: db.prepare('SELECT key, raw, mtime, rev FROM data WHERE user_id = ? AND rev > ?'),
  put: db.prepare(`INSERT INTO data(user_id, key, raw, mtime, rev) VALUES(?, ?, ?, ?, ?)
    ON CONFLICT(user_id, key) DO UPDATE SET raw = excluded.raw, mtime = excluded.mtime, rev = excluded.rev`),
};

/* ---------- Passwörter und Sessions ---------- */
const scrypt = (pw, salt) => crypto.scryptSync(pw, salt, 64, {N:16384, r:8, p:1});
const hashPw = pw => { const s = crypto.randomBytes(16); return 's1$' + s.toString('hex') + '$' + scrypt(pw, s).toString('hex'); };
function checkPw(pw, stored){
  const [v, s, h] = String(stored).split('$');
  if(v !== 's1' || !s || !h) return false;
  const a = scrypt(pw, Buffer.from(s, 'hex')), b = Buffer.from(h, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const DUMMY = hashPw('dummy-password');   // gleiche Rechenzeit, auch wenn der Name nicht existiert
const tokHash = t => crypto.createHash('sha256').update(t).digest('hex');
function newSession(res, userId){
  const t = crypto.randomBytes(32).toString('base64url'), now = Date.now();
  q.addSess.run(tokHash(t), userId, now, now + SESSION_DAYS * 864e5);
  setCookie(res, t, SESSION_DAYS * 86400);
  return t;
}
function setCookie(res, val, maxAge){
  res.setHeader('Set-Cookie', `bc_session=${val}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}` + (COOKIE_SECURE ? '; Secure' : ''));
}
function cookieToken(req){
  const m = /(?:^|;\s*)bc_session=([A-Za-z0-9_-]+)/.exec(req.headers.cookie || '');
  return m ? m[1] : null;
}
function currentUser(req){
  const t = cookieToken(req); if(!t) return null;
  const s = q.sess.get(tokHash(t), Date.now()); if(!s) return null;
  return q.userById.get(s.user_id) || null;
}

/* ---------- Begrenzung gegen Durchprobieren ---------- */
const buckets = new Map();
function hit(key, windowMs){   // einen Versuch zählen
  const now = Date.now(), b = buckets.get(key);
  if(!b || b.reset < now) buckets.set(key, {n:1, reset:now + windowMs}); else b.n++;
}
function blocked(key, max){ const b = buckets.get(key); return !!b && b.reset >= Date.now() && b.n >= max; }
function limited(key, max, windowMs){ if(blocked(key, max)) return true; hit(key, windowMs); return false; }
setInterval(() => { const now = Date.now(); for(const [k, b] of buckets) if(b.reset < now) buckets.delete(k); q.oldSess.run(now); }, 10 * 60e3).unref();
const ipOf = req => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

/* ---------- Zusammenführen bei gleichzeitigen Änderungen ---------- */
const parse = s => { try{ return JSON.parse(s); }catch(_){ return null; } };
function mergeTimer(a, b){   // a = Server, b = Gerät: Sessions nach id vereinen, Solves nach Zeitpunkt d
  const A = parse(a), B = parse(b); if(!A || !B || !Array.isArray(A.sessions) || !Array.isArray(B.sessions)) return b;
  const out = Object.assign({}, A, B, {sessions:[]}), byId = new Map();
  [...A.sessions, ...B.sessions].forEach(s => {
    const cur = byId.get(s.id);
    if(!cur){ byId.set(s.id, Object.assign({}, s, {solves:[...(s.solves || [])]})); return; }
    Object.assign(cur, s, {solves:cur.solves});
    const seen = new Set(cur.solves.map(x => x.d + ':' + x.t));
    (s.solves || []).forEach(x => { if(!seen.has(x.d + ':' + x.t)) cur.solves.push(x); });
  });
  byId.forEach(s => { s.solves.sort((x, y) => (x.d || 0) - (y.d || 0)); out.sessions.push(s); });
  return JSON.stringify(out);
}
function mergeActivity(a, b){   // je Tag und Art das Maximum (zählt nichts doppelt)
  const A = parse(a), B = parse(b); if(!A || !B || !A.days || !B.days) return b;
  const days = JSON.parse(JSON.stringify(A.days));
  Object.entries(B.days).forEach(([d, o]) => { days[d] = days[d] || {}; Object.entries(o).forEach(([k, n]) => { days[d][k] = Math.max(days[d][k] || 0, n); }); });
  return JSON.stringify({days});
}
function mergeSaved(a, b){   // eigene Scrambles vereinen, gelöschte Beispiele vereinen
  const A = parse(a), B = parse(b); if(!A || !B || !Array.isArray(A.items) || !Array.isArray(B.items)) return b;
  const removed = [...new Set([...(A.removed || []), ...(B.removed || [])])];
  const items = [...B.items]; const ids = new Set(items.map(x => x.id));
  A.items.forEach(x => { if(!ids.has(x.id)) items.push(x); });
  return JSON.stringify(Object.assign({}, A, B, {items:items.filter(x => !removed.includes(x.id)), removed}));
}
const MERGE = {'bld-timer-v1':mergeTimer, 'bld-activity-v1':mergeActivity, 'bld-saved-v1':mergeSaved};

function sync(user, body){
  const since = Number.isInteger(body.since) && body.since >= 0 ? body.since : 0;
  const changes = body.changes && typeof body.changes === 'object' ? body.changes : {};
  const echo = new Set();   // vom Gerät unverändert übernommen -> nicht zurückschicken
  db.exec('BEGIN IMMEDIATE');
  try{
    for(const [key, ch] of Object.entries(changes)){
      if(!SYNC_KEYS.includes(key) || !ch || typeof ch.raw !== 'string' || ch.raw.length > MAX_VALUE) continue;
      if(!RAW_KEYS.includes(key) && parse(ch.raw) === null) continue;
      const mtime = Number.isFinite(ch.mtime) ? Math.min(ch.mtime, Date.now()) : 0;
      const row = q.row.get(user.id, key);
      let raw = ch.raw, mt = mtime, verbatim = true;
      if(row && row.raw === ch.raw){ echo.add(key); continue; }
      if(row && row.rev > since){                      // anderes Gerät war schneller
        if(MERGE[key]){ raw = MERGE[key](row.raw, ch.raw); mt = Date.now(); verbatim = raw === ch.raw; }
        else if(mtime < row.mtime) continue;            // Server-Stand ist neuer und wird zurückgeschickt
      }
      const rev = q.bumpRev.get(user.id).rev;
      q.put.run(user.id, key, raw, mt, rev);
      if(verbatim) echo.add(key);
    }
    db.exec('COMMIT');
  }catch(e){ db.exec('ROLLBACK'); throw e; }
  const rev = q.userById.get(user.id).rev, out = {};
  q.since.all(user.id, since).forEach(r => { if(!echo.has(r.key)) out[r.key] = {raw:r.raw, mtime:r.mtime}; });
  return {rev, changes:out};
}

/* ---------- HTTP ---------- */
function send(res, code, obj, headers){
  const body = obj === undefined ? '' : JSON.stringify(obj);
  res.writeHead(code, Object.assign({'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store'}, headers || {}));
  res.end(body);
}
function readJSON(req){
  return new Promise((ok, fail) => {
    let n = 0; const parts = [];
    req.on('data', c => { n += c.length; if(n > MAX_BODY){ fail(Object.assign(new Error('zu groß'), {code:413})); req.destroy(); } else parts.push(c); });
    req.on('end', () => { const j = parse(Buffer.concat(parts).toString('utf8') || '{}'); j && typeof j === 'object' ? ok(j) : fail(Object.assign(new Error('kein JSON'), {code:400})); });
    req.on('error', fail);
  });
}
const NAME_RE = /^[a-zA-Z0-9_.-]{3,24}$/;
const pwOk = p => typeof p === 'string' && p.length >= 8 && p.length <= 200;

async function api(req, res, route){
  const method = req.method;
  if(route === 'health' && method === 'GET') return send(res, 200, {ok:true});
  if(route === 'me' && method === 'GET'){ const u = currentUser(req); return u ? send(res, 200, {username:u.username}) : send(res, 401, {error:'nicht angemeldet'}); }
  if(method !== 'POST') return send(res, 405, {error:'Methode nicht erlaubt'});
  if(req.headers['x-bc'] !== '1') return send(res, 403, {error:'Header fehlt'});
  const body = await readJSON(req), ip = ipOf(req);

  if(route === 'register'){
    if(limited('reg:' + ip, 5, 3600e3)) return send(res, 429, {error:'Zu viele neue Konten. Bitte später noch einmal.'});
    const {username, password} = body;
    if(typeof username !== 'string' || !NAME_RE.test(username)) return send(res, 400, {error:'Benutzername: 3–24 Zeichen, nur Buchstaben, Ziffern, _ . -'});
    if(!pwOk(password)) return send(res, 400, {error:'Das Passwort braucht mindestens 8 Zeichen.'});
    if(q.userByName.get(username)) return send(res, 409, {error:'Diesen Benutzernamen gibt es schon.'});
    const id = Number(q.addUser.run(username, hashPw(password), Date.now()).lastInsertRowid);
    newSession(res, id);
    return send(res, 200, {username});
  }
  if(route === 'login'){
    const {username, password} = body;
    const kIp = 'login:' + ip, kName = 'login:u:' + String(username).toLowerCase();
    if(blocked(kIp, 20) || blocked(kName, 10)) return send(res, 429, {error:'Zu viele Fehlversuche. Warte 15 Minuten.'});
    const u = typeof username === 'string' ? q.userByName.get(username) : null;
    const good = checkPw(String(password || ''), u ? u.pw : DUMMY) && !!u;
    if(!good){ hit(kIp, 15 * 60e3); hit(kName, 15 * 60e3); return send(res, 401, {error:'Benutzername oder Passwort falsch.'}); }
    newSession(res, u.id);
    return send(res, 200, {username:u.username});
  }
  if(route === 'logout'){
    const t = cookieToken(req); if(t) q.delSess.run(tokHash(t));
    setCookie(res, '', 0);
    return send(res, 200, {ok:true});
  }
  const u = currentUser(req);
  if(!u) return send(res, 401, {error:'nicht angemeldet'});
  if(route === 'sync') return send(res, 200, sync(u, body));
  if(route === 'password'){
    if(!checkPw(String(body.old || ''), u.pw)) return send(res, 401, {error:'Das alte Passwort stimmt nicht.'});
    if(!pwOk(body.new)) return send(res, 400, {error:'Das neue Passwort braucht mindestens 8 Zeichen.'});
    q.setPw.run(hashPw(body.new), u.id);
    q.delUserSess.run(u.id, tokHash(cookieToken(req)));   // andere Geräte abmelden
    return send(res, 200, {ok:true});
  }
  if(route === 'delete'){
    if(!checkPw(String(body.password || ''), u.pw)) return send(res, 401, {error:'Das Passwort stimmt nicht.'});
    q.delUser.run(u.id);
    setCookie(res, '', 0);
    return send(res, 200, {ok:true});
  }
  return send(res, 404, {error:'unbekannt'});
}

/* ---------- Website ausliefern ---------- */
const TYPES = {'.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png', '.ico':'image/x-icon',
  '.svg':'image/svg+xml', '.txt':'text/plain; charset=utf-8'};
function serveStatic(req, res, pathname){
  let rel = decodeURIComponent(pathname);
  if(rel.endsWith('/')) rel += 'index.html';
  const file = path.join(PUBLIC_DIR, path.normalize(rel));
  if(!file.startsWith(PUBLIC_DIR + path.sep) || path.basename(file).startsWith('_')) return send(res, 404, {error:'nicht gefunden'});
  fs.stat(file, (err, st) => {
    if(err || !st.isFile()) return send(res, 404, {error:'nicht gefunden'});
    // Alles außer vendor/ immer neu prüfen (ETag -> 304): sonst mischt der Browser nach einem Update
    // eine neue index.html mit alten Skripten aus dem Cache (fehlende Übersetzungen, kaputte Funktionen).
    const etag = 'W/"' + st.size.toString(36) + '-' + Math.round(st.mtimeMs).toString(36) + '"';
    const head = {
      'Cache-Control': pathname.startsWith('/vendor/') ? 'public, max-age=604800' : 'no-cache',
      'ETag': etag, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
    };
    if(req.headers['if-none-match'] === etag){ res.writeHead(304, head); return res.end(); }
    res.writeHead(200, Object.assign({
      'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
      'Content-Length': st.size,
    }, head));
    if(req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try{
    if(url.pathname.startsWith('/api/')) return await api(req, res, url.pathname.slice(5));
    if(req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, {error:'Methode nicht erlaubt'});
    serveStatic(req, res, url.pathname);
  }catch(e){
    if(!res.headersSent) send(res, e.code === 413 || e.code === 400 ? e.code : 500, {error: e.code ? e.message : 'Serverfehler'});
    if(!e.code) console.error(e);
  }
}).listen(PORT, () => console.log(`Blind-Cubing-Server auf Port ${PORT}, Website aus ${PUBLIC_DIR}, Daten in ${DATA_DIR}`));
