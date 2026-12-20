/* Blind-Cubing: App-Hülle (Tabs, Tastatur-Verteilung, Offline-Cache). Legt window.App an. */
(function(G){
'use strict';
const TAB_STORE = 'bld-tools-tab-v1';
const TABS = {timer:'pTi', cycle:'pC', trainer:'pT', setups:'pSu', algs:'pA', saved:'pSv', guide:'pG', scramble:'pS', profile:'pP'};
const ACT_STORE = 'bld-activity-v1';   // {days:{'JJJJ-MM-TT':{tracing:n, letters:n, memo:n}}}
const keyHandlers = {};   // tab -> {down, up}
let modal = null;         // {down} solange ein Dialog offen ist

const App = {
  isTab: t => document.body.dataset.tab === t,
  tab: () => document.body.dataset.tab,
  /* Tastatur: Jeder Bereich meldet Handler an; sie laufen nur, wenn ihr Tab aktiv ist. */
  onKeys(tab, h){ keyHandlers[tab] = h; },
  setModal(h){ modal = h; },
  show(tab, push){
    if(!(tab in TABS)) tab = 'trainer';
    document.body.dataset.tab = tab;
    Object.entries(TABS).forEach(([t,id]) => { document.getElementById(id).hidden = t !== tab; });
    document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab));
    if(push && location.hash !== '#' + tab) history.replaceState(null, '', '#' + tab);
    try{ localStorage.setItem(TAB_STORE, tab); }catch(_){}
    document.dispatchEvent(new CustomEvent('tabchange', {detail:tab}));
  },
  start(){
    let t = location.hash.slice(1);
    if(!(t in TABS)){ try{ t = localStorage.getItem(TAB_STORE) || 'trainer'; }catch(_){ t = 'trainer'; } }
    App.show(t, false);
  },
  /* Buchstabenschema (wird vom Buchstaben-Trainer gesetzt) */
  scheme: () => ({c:'ABCDEFGHIJKLMNOPQRSTUVWX', e:'ABCDEFGHIJKLMNOPQRSTUVWX'}),
  /* Scramble in der Animation öffnen (wird vom Animations-Tab gesetzt) */
  openScramble: () => {},
  fmtSec: ms => I18N.dec((ms/1000).toFixed(1)),
  /* Tag als 'JJJJ-MM-TT' in Ortszeit */
  day(t){ const d = new Date(t === undefined ? Date.now() : t); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); },
  /* Aktivität zählen (für das Profil). kind: 'tracing' | 'letters' ('memo' nur noch in alten Daten). Timer-Solves zählt das Profil selbst. */
  track(kind, n){
    try{
      const A = JSON.parse(localStorage.getItem(ACT_STORE) || 'null') || {days:{}};
      const d = A.days[App.day()] = A.days[App.day()] || {};
      d[kind] = (d[kind] || 0) + (n || 1);
      localStorage.setItem(ACT_STORE, JSON.stringify(A));
    }catch(_){}
  },
  /* Zähler-Zeile für einen Tab: heute, letzte 7 Tage, insgesamt (aus der Aktivität; total = eigener Zähler des Tabs, falls größer) */
  countLine(kind, unit, total){
    const A = App.activity(), today = App.day(), wk = App.day(Date.now() - 6 * 864e5);
    let all = 0, w = 0;
    Object.entries(A).forEach(([d, v]) => { const n = (v && v[kind]) || 0; all += n; if(d >= wk) w += n; });
    const td = (A[today] && A[today][kind]) || 0;
    return T('{0}: heute {1} · 7 Tage {2} · insgesamt {3}', unit, td, w, Math.max(all, total || 0));
  },
  /* Wiederholen nach Plan: Zusatz-Gewicht für etwas, das lange nicht dran war (0 = gerade eben … 6 = 6+ Tage, nie geübt = 3) */
  ageBonus(ts){ return ts ? Math.min(6, Math.max(0, (Date.now() - ts) / 864e5)) : 3; },
  /* Wie viele davon sind seit mindestens 3 Tagen nicht dran gewesen (nur schon einmal geübte) */
  staleCount(stamps){ const lim = Date.now() - 3 * 864e5; return stamps.filter(ts => ts && ts < lim).length; },
  activity(){ try{ return (JSON.parse(localStorage.getItem(ACT_STORE) || 'null') || {days:{}}).days; }catch(_){ return {}; } },
};
G.App = App;

document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => App.show(b.dataset.tab, true)));
G.addEventListener('hashchange', () => { const t = location.hash.slice(1); if(t in TABS) App.show(t, false); });

const typing = e => e.target && e.target.matches && e.target.matches('input,select,textarea');
document.addEventListener('keydown', e => {
  if(modal){ if(!typing(e)) modal.down && modal.down(e); return; }
  const h = keyHandlers[App.tab()];
  if(h && h.down) h.down(e, typing(e));
});
document.addEventListener('keyup', e => {
  if(modal) return;
  const h = keyHandlers[App.tab()];
  if(h && h.up) h.up(e, typing(e));
});

/* Speicher-Warnung: localStorage fasst je Adresse etwa 5 MB. Ab 3,5 MB (oder wenn Speichern scheitert) erscheint ein Hinweis
   mit dem Weg zur Datensicherung. Die Größe wird beim Start und bei jedem Tab-Wechsel neu gezählt. */
const LIMIT = 5 * 1024 * 1024, WARN = 3.5 * 1024 * 1024;
App.storageUsed = () => { let n = 0; try{ for(let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); n += (k.length + (localStorage.getItem(k) || '').length) * 2; } }catch(_){} return n; };
let warnHidden = false;
function storeWarn(failed){
  const used = App.storageUsed();
  let el = document.getElementById('storeWarn');
  if(!failed && (used < WARN || warnHidden)){ if(el) el.hidden = true; return; }
  if(!el){
    el = document.createElement('div'); el.id = 'storeWarn'; el.className = 'store-warn'; el.setAttribute('role', 'alert');
    document.querySelector('main.app').prepend(el);
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if(!b) return;
      if(b.dataset.go){ App.show('trainer', true); const d = document.getElementById('backup'); if(d){ d.open = true; d.scrollIntoView({block:'start'}); } }
      else { warnHidden = true; el.hidden = true; }
    });
  }
  const mb = I18N.dec((used / 1048576).toFixed(1));
  el.innerHTML = (failed ? T('<b>Speichern fehlgeschlagen:</b> Der Speicher dieser Seite ist voll ({0} von ca. 5 MB). Neue Daten gehen sonst verloren.', mb)
    : T('<b>Speicher fast voll:</b> {0} von ca. 5 MB belegt.', mb)) + ' ' + T('Sichere deine Daten und lösche alte Timer-Sessions.') +
    ` <button type="button" data-go="1">${T('Daten sichern')}</button> <button type="button" aria-label="${T('Hinweis schließen')}">×</button>`;
  el.hidden = false;
}
try{
  // Über den Prototyp umhüllen (wie sync.js): eine Zuweisung an localStorage.setItem würde nur einen Eintrag „setItem“ anlegen
  const set = Storage.prototype.setItem;
  Storage.prototype.setItem = function(k, v){ try{ return set.call(this, k, v); }catch(e){ if(/quota/i.test(e.name + e.message)) storeWarn(true); throw e; } };
  // Aufräumen: Version bc-v34 bis bc-v37 hat versehentlich einen Eintrag „setItem“ gespeichert
  if(/=>/.test(localStorage.getItem('setItem') || '')) localStorage.removeItem('setItem');
}catch(_){}
document.addEventListener('tabchange', () => storeWarn(false));
App.storeWarn = storeWarn;

// WCA-Scrambles: Tabellen des Zwei-Phasen-Lösers im Hintergrund bauen (~1 s), danach feuert 'solverready'
if(G.Solver){
  const go = () => { try{ G.Solver.init(); document.dispatchEvent(new CustomEvent('solverready')); }catch(_){} };
  G.addEventListener('load', () => setTimeout(() => (G.requestIdleCallback ? G.requestIdleCallback(go, {timeout:4000}) : go()), 800));
}

// Tastatur-Sperre für Dialoge sicher lösen: wird ein <dialog> geschlossen und ist keiner mehr offen, Sperre aufheben
// (das close-Ereignis kommt nicht in jedem Browser zuverlässig an)
new MutationObserver(ms => { if(modal && ms.some(m => m.target.tagName === 'DIALOG' && !m.target.open) && !document.querySelector('dialog[open]')) modal = null; })
  .observe(document.documentElement, {subtree:true, attributes:true, attributeFilter:['open']});

// Kleines Würfel-Logo
const c = {W:'#f7f7f4',G:'#12a150',R:'#d9262c',Y:'#ffd500',B:'#1e5bd6',O:'#ff7a00'};
document.getElementById('brandIcon').innerHTML = 'GYRWGBOGR'.split('').map(k => `<b style="background:${c[k]}"></b>`).join('');

// Offline-Cache (nur wenn die App über http(s) läuft, nicht über file://)
if('serviceWorker' in navigator && /^https?:$/.test(location.protocol)){
  G.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(()=>{}); });
}
})(window);
