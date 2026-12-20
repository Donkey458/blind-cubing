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

// Kleines Würfel-Logo
const c = {W:'#f7f7f4',G:'#12a150',R:'#d9262c',Y:'#ffd500',B:'#1e5bd6',O:'#ff7a00'};
document.getElementById('brandIcon').innerHTML = 'GYRWGBOGR'.split('').map(k => `<b style="background:${c[k]}"></b>`).join('');

// Offline-Cache (nur wenn die App über http(s) läuft, nicht über file://)
if('serviceWorker' in navigator && /^https?:$/.test(location.protocol)){
  G.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(()=>{}); });
}
})(window);
