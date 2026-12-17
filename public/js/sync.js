/* Blind-Cubing: Konto und Abgleich zwischen Geräten (Konto-Bereich #pfAccount im Profil-Tab)
   Läuft nur, wenn die Seite vom eigenen Server kommt (dort gibt es /api, siehe server/server.js).
   Muss direkt nach app.js geladen werden: localStorage.setItem wird umhüllt, damit jede Änderung an einem
   synchronisierten Bereich als „geändert“ (dirty, mit Zeitpunkt) vermerkt wird.
   Ablauf: Änderungen gehen nach 3 s an den Server. Beim Start, beim Zurückkehren zur App und per Knopf wird abgeglichen;
   kommen dabei neue Daten vom anderen Gerät, werden sie gespeichert und die Seite lädt neu (die Bereiche lesen
   ihre Daten nur beim Laden). Bei einem Abgleich im Hintergrund wird nie neu geladen. */
(()=>{
const KEYS = ['bld-letter-trainer-v1', 'scramble-anim-v1', 'bld-memo-v1', 'bld-timer-v1', 'bld-algs-v1',
              'bld-saved-v1', 'bld-cycquiz-v1', 'bld-activity-v1', 'bld-layout-v1', 'bld-setup-v1'];   // wie SYNC_KEYS im Server
const STATE = 'bld-sync-v1';                                          // {user, rev, dirty:{key:mtime}, last}
const HOME = 'https://blind-cubing.duckdns.org/';                     // Adresse mit Konto-Funktion
const LS = window.localStorage, setRaw = Storage.prototype.setItem;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

let S = {user:null, rev:0, dirty:{}, last:null};
try{ Object.assign(S, JSON.parse(LS.getItem(STATE) || 'null') || {}); }catch(_){}
const saveS = () => { try{ setRaw.call(LS, STATE, JSON.stringify(S)); }catch(_){} };
let applying = false, avail = null, busy = false, pushTimer = null, msg = '', msgBad = false;

Storage.prototype.setItem = function(k, v){
  setRaw.call(this, k, v);
  if(this === LS && !applying && KEYS.includes(k) && S.user){ S.dirty[k] = Date.now(); saveS(); schedule(); }
};

async function call(route, body){
  const r = await fetch('api/' + route, body === undefined ? {credentials:'same-origin', cache:'no-store'}
    : {method:'POST', credentials:'same-origin', cache:'no-store', headers:{'Content-Type':'application/json', 'X-BC':'1'}, body:JSON.stringify(body)});
  let j = null; try{ j = await r.json(); }catch(_){}
  if(!r.ok) throw Object.assign(new Error(T((j && j.error) || 'Fehler {0}', r.status)), {status:r.status});
  return j;
}
function schedule(){ clearTimeout(pushTimer); pushTimer = setTimeout(() => syncNow('push'), 3000); }

/* mode: 'start' | 'visible' | 'manual' | 'login' dürfen neu laden; 'push' nie */
async function syncNow(mode){
  if(!S.user || !avail) return;
  if(busy){ if(mode !== 'push') setTimeout(() => syncNow(mode), 800); return; }
  busy = true; render();
  const sent = Object.assign({}, S.dirty), changes = {};
  Object.keys(sent).forEach(k => { const raw = LS.getItem(k); if(raw !== null) changes[k] = {raw, mtime:sent[k]}; });
  try{
    const res = await call('sync', {since:S.rev, changes});
    Object.keys(sent).forEach(k => { if(S.dirty[k] === sent[k]) delete S.dirty[k]; });
    const diff = Object.entries(res.changes || {}).filter(([k, c]) => KEYS.includes(k) && LS.getItem(k) !== c.raw);
    if(!diff.length || mode !== 'push'){
      applying = true; diff.forEach(([k, c]) => setRaw.call(LS, k, c.raw)); applying = false;
      S.rev = res.rev; S.last = Date.now(); msg = ''; saveS();
      if(diff.length){ msg = T('Neue Daten vom anderen Gerät – lade neu …'); render(); setTimeout(() => location.reload(), 600); busy = false; return; }
    } else saveS();   // Hintergrund: fremde Änderungen beim nächsten Abgleich im Vordergrund übernehmen
    if(mode === 'manual') msg = T('Alles abgeglichen.');
  }catch(e){
    if(e.status === 401){ S.user = null; S.dirty = {}; S.rev = 0; saveS(); msg = T('Du wurdest abgemeldet. Bitte neu anmelden.'); msgBad = true; }
    else { msg = navigator.onLine === false ? T('Offline – wird später abgeglichen.') : T('Abgleich fehlgeschlagen: ') + e.message; msgBad = true; }
  }
  busy = false; render();
  if(Object.keys(S.dirty).length && mode === 'push' && !msgBad) schedule();
  msgBad = false;
}

async function loginOrRegister(kind){
  const username = $('acName').value.trim(), password = $('acPw').value;
  msg = ''; msgBad = false;
  try{
    const r = await call(kind, {username, password});
    const now = Date.now();
    S = {user:r.username, rev:0, dirty:{}, last:null};
    // Neues Konto: alles von hier hochladen. Anmelden: Konto-Daten haben Vorrang, Timer/Aktivität/Sammlung werden vereint.
    KEYS.forEach(k => { if(LS.getItem(k) !== null) S.dirty[k] = kind === 'register' ? now : 0; });
    saveS(); await syncNow('login');
  }catch(e){ msg = T(e.message); msgBad = true; render(); }
}
async function logout(){
  if(Object.keys(S.dirty).length) await syncNow('push');
  try{ await call('logout', {}); }catch(_){}
  S = {user:null, rev:0, dirty:{}, last:null}; saveS();
  msg = T('Abgemeldet. Deine Daten bleiben auf diesem Gerät.'); render();
}
async function changePw(){
  const o = prompt(T('Altes Passwort:')); if(o === null) return;
  const n = prompt(T('Neues Passwort (mindestens 8 Zeichen):')); if(n === null) return;
  try{ await call('password', {old:o, new:n}); msg = T('Passwort geändert. Andere Geräte musst du neu anmelden.'); }
  catch(e){ msg = T(e.message); msgBad = true; }
  render(); msgBad = false;
}
async function deleteAccount(){
  const p = prompt(T('Konto „{0}“ und alle Daten auf dem Server endgültig löschen?\nDas kann man nicht rückgängig machen. Die Daten auf diesem Gerät bleiben.\n\nZum Bestätigen dein Passwort eingeben:', S.user));
  if(p === null) return;
  try{ await call('delete', {password:p}); S = {user:null, rev:0, dirty:{}, last:null}; saveS(); msg = T('Konto gelöscht.'); }
  catch(e){ msg = T(e.message); msgBad = true; }
  render(); msgBad = false;
}

const ago = t => { if(!t) return T('noch nie'); const s = Math.round((Date.now() - t) / 1000);
  return s < 60 ? T('gerade eben') : s < 3600 ? T('vor {0} Min.', Math.round(s / 60)) : new Date(t).toLocaleString(I18N.loc, {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'}); };
function render(){
  const box = $('pfAccount'); if(!box) return;
  const note = msg ? `<p class="ac-msg${msgBad ? ' bad' : ''}">${esc(msg)}</p>` : '';
  if(avail === false || avail === null){
    box.innerHTML = avail === null ? '' : `<div class="card ac"><div class="ac-h"><b>${T('Konto &amp; Sync')}</b></div>
      <p class="small">${T('Mit einem Konto hast du auf iPad, Handy und PC dieselben Daten. Das gibt es auf {0}. Deine Daten von hier nimmst du über {1} mit.', `<a href="${HOME}">${HOME.replace(/^https:\/\/|\/$/g, '')}</a>`, `<a href="#trainer" data-go="trainer">${T('Daten sichern und übertragen')}</a>`)}</p></div>`;
    return;
  }
  if(!S.user){
    box.innerHTML = `<form class="card ac" id="acForm" autocomplete="on"><div class="ac-h"><b>${T('Konto &amp; Sync')}</b>
      <span class="small">${T('gleiche Daten auf allen Geräten')}</span></div>
      <div class="ac-row"><input id="acName" name="username" autocomplete="username" placeholder="${T('Benutzername')}" required minlength="3" maxlength="24">
      <input id="acPw" name="password" type="password" autocomplete="current-password" placeholder="${T('Passwort (mind. 8 Zeichen)')}" required minlength="8"></div>
      <div class="ac-row"><button type="submit" class="primary" data-k="login">${T('Anmelden')}</button>
      <button type="button" data-k="register">${T('Neues Konto')}</button></div>${note}
      <p class="small">${T('Gespeichert werden nur Benutzername, Passwort (verschlüsselt) und deine App-Daten. Keine E-Mail.')}</p></form>`;
    return;
  }
  const pend = Object.keys(S.dirty).length;
  box.innerHTML = `<div class="card ac"><div class="ac-h"><b>👤 ${esc(S.user)}</b>
    <span class="small">${busy ? T('gleicht ab …') : pend ? (pend > 1 ? T('{0} Änderungen warten', pend) : T('1 Änderung wartet')) : T('abgeglichen {0}', ago(S.last))}</span></div>
    <div class="ac-row"><button type="button" data-k="sync"${busy ? ' disabled' : ''}>${T('Jetzt abgleichen')}</button><button type="button" data-k="logout">${T('Abmelden')}</button></div>${note}
    <details class="ac-more"><summary>${T('Konto verwalten')}</summary><div class="ac-row">
      <button type="button" data-k="pw">${T('Passwort ändern')}</button><button type="button" data-k="del" class="danger">${T('Konto löschen')}</button></div></details></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('#pfAccount [data-k]'); if(!b) return;
  const k = b.dataset.k;
  if(k === 'register'){ e.preventDefault(); const f = $('acForm'); if(f.reportValidity()) loginOrRegister('register'); }
  else if(k === 'sync') syncNow('manual');
  else if(k === 'logout') logout();
  else if(k === 'pw') changePw();
  else if(k === 'del') deleteAccount();
});
document.addEventListener('submit', e => { if(e.target.id === 'acForm'){ e.preventDefault(); loginOrRegister('login'); } });
document.addEventListener('click', e => { const a = e.target.closest('#pfAccount [data-go]'); if(a){ e.preventDefault(); App.show(a.dataset.go, true); } });
document.addEventListener('visibilitychange', () => {
  if(document.hidden){ if(Object.keys(S.dirty).length) syncNow('push'); }
  else syncNow('visible');
});
document.addEventListener('tabchange', e => { if(e.detail === 'profile') render(); });

async function start(){
  // file:// und GitHub Pages haben keine Konto-API: gar nicht erst fragen (spart einen 404 in der Konsole)
  if(!/^https?:$/.test(location.protocol) || /\.github\.io$/.test(location.hostname)){ avail = false; render(); return; }
  try{ await call('health'); avail = true; }catch(_){ avail = false; render(); return; }
  if(S.user){
    try{ const me = await call('me'); S.user = me.username; saveS(); }
    catch(e){ if(e.status === 401){ S = {user:null, rev:0, dirty:{}, last:null}; saveS(); msg = T('Bitte neu anmelden.'); } }
  }
  render();
  syncNow('start');
}
App.sync = {state: () => S, syncNow};
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else setTimeout(start, 0);
})();
