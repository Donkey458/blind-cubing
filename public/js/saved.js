/* Blind-Cubing: Gespeicherte Scrambles (#pSv). Übungs-Scrambles mit Lösung, Animation und Üben.
   Lösungen getrennt nach Kanten (solE) und Ecken (solC). Neue Beispiele aus DEFAULTS erscheinen
   automatisch, außer der Nutzer hat sie gelöscht (D.removed). */
(()=>{
const STORE = 'bld-saved-v1';
const $ = id => document.getElementById(id);
const DEFAULTS = [
  {id:'d1', name:'Tracing Edges Practice 1',   type:'e', scr:"R2 U2 B2 U2 R2 B2 R B2 F2 R' B2 F L' R D' R' B2 F D' U Rw Uw'", solE:'JVCTWEQULG'},
  {id:'d2', name:'Tracing Edges Practice 2',   type:'e', scr:"F U R' L B' U R B2 U' L2 F2 U R2 L2 D' R2 D' L2 F Rw' Uw'", solE:'RAKOJGLINW'},
  {id:'d3', name:'Tracing Edges Practice 3',   type:'e', scr:"L' D' R2 B2 R2 D' R2 B2 R' D' B D U' R' F2 L Rw' Uw'", solE:'OQPLSHUIXE'},
  {id:'d4', name:'Tracing Corners Practice 1', type:'c', scr:"B2 U2 L' F2 L2 F2 L' U2 D' R' D' R' D R2 D B' Fw'", solC:'VJNOHG'},
  {id:'d5', name:'Tracing Corners Practice 2', type:'c', scr:"B' L2 U2 B2 R2 D' F2 R2 F2 R2 D' R2 B' D B' U2 B D' F2", solC:'PWXIGJ'},
  {id:'d6', name:'Tracing Corners Practice 3', type:'c', scr:"F' R2 B' R2 U2 F' R2 F R2 D2 U2 F' R F' L' F2 R' F Rw Uw", solC:'NUCWDH'},
  {id:'d7', name:'Cycle Breaking Edges Practice 1', type:'e', scr:"B L2 B2 R2 D U2 B2 R' B L2 D L D R F' U Rw Uw", solE:'KNDPCXRAWFVI'},
  {id:'d8', name:'Cycle Breaking Edges Practice 2', type:'e', scr:"R F' U' R2 D' B2 D R2 D B2 D2 B R2 U' F' L D2 R' F' Rw Uw", solE:'RSOXPDFTIDKU'},
  {id:'d9', name:'Cycle Breaking Edges Practice 3', type:'e', scr:"D L2 D' U R2 F2 U L' B2 F2 L D2 R2 D B' F R", solE:'DJCNHWGODFAFKU'},
  {id:'d10', name:'Cycle Breaking Edges + Corners Practice 1', type:'both', scr:"B2 R2 D' B2 D' R2 D2 L2 D' R2 B2 F U' B R' U2 R' F' D2 B2 Fw Uw2", solE:'UNHDGJOSID', solC:'TGHCDPBQ'},
  {id:'d11', name:'Cycle Breaking Edges + Corners Practice 2', type:'both', scr:"F2 B' U L2 F B R2 L B' U' L2 B2 D F2 D L2 F2 D R2 F2 B2 Fw' Uw", solE:'KOSTDLHLCI', solC:'KSBDUI'},
  {id:'d12', name:'Cycle Breaking Edges + Corners Practice 3', type:'both', scr:"F' U2 L' U2 L2 F' R2 D2 U2 B2 F L2 U2 B D' R' F' D R B D Rw' Uw", solE:'ECJIAULOTA', solC:'OXMQDLKD'},
  {id:'d13', name:'Full Memorisation Practice 1', type:'both', scr:"U2 L' F2 U2 R2 B2 F2 D2 L B2 F2 D L R U' L' B L' R F Rw2 Uw'", solE:'SCEVHTUFGP', solC:'OSIVQM'},
  {id:'d14', name:'Full Memorisation Practice 2', type:'both', scr:"D B U' B2 D' B2 U2 L2 U F2 L2 U2 R2 U F' R' B R' B' U R Rw' Uw", solE:'QGPRVCSTDKU', solC:'CTUPIXC'},
  {id:'d15', name:'Full Memorisation Practice 3', type:'both', scr:"U L' U' D L B U2 L F2 U2 B' U2 R2 F2 R2 B D2 R2 F' R' Rw2 Uw2", solE:'URTCPEAVWGALF', solC:'TICBGVQHX'},
  // Aus einem Foto übernommen; Ecken sind nach diesem Scramble gelöst, darum eine Kanten-Übung
  {id:'d16', name:'Kanten-Übung (aus Foto)', type:'e', scr:"R' L2 D F B' L' D' R2 U2 L' U2 F2 U2 L' F2 L2 D2 B2 F Fw' Uw2", solE:''},
  // Ecken gelöst, Buffer-Kante schon am Platz: startet direkt mit einem Zyklus-Bruch
  {id:'d17', name:'Kanten-Übung 2 (aus Foto)', type:'e', scr:"B L2 F2 U' F D' U L B2 L2 U' B' F L R' F", solE:''},
];
const TYPE = {e:T('Kanten'), c:T('Ecken'), both:T('Kanten + Ecken')};
const TN = {e:T('Kanten'), c:T('Ecken')};
let D = {items: DEFAULTS.map(x => ({...x})), removed: [], filter:'all'};
/* Eigene Scrambles zuerst (neueste oben), danach die Beispiele in ihrer festen Reihenfolge */
const defIdx = id => DEFAULTS.findIndex(d => d.id === id);
const nm = it => defIdx(it.id) >= 0 ? T(it.name) : it.name;   // Namen der Beispiele werden übersetzt
function sortItems(){
  const own = D.items.filter(x => defIdx(x.id) < 0), defs = D.items.filter(x => defIdx(x.id) >= 0);
  D.items = own.concat(defs.sort((a,b) => defIdx(a.id) - defIdx(b.id)));
}
try{
  const j = JSON.parse(localStorage.getItem(STORE) || 'null');
  if(j && Array.isArray(j.items)){
    D = Object.assign(D, j);
    if(!Array.isArray(D.removed)) D.removed = [];
    // altes Format: ein Feld "sol" je nach Art
    D.items.forEach(it => { if(it.sol !== undefined){ if(it.type === 'c') it.solC = it.solC || it.sol; else it.solE = it.solE || it.sol; delete it.sol; } });
    // neue Beispiele ergänzen
    DEFAULTS.forEach(d => { if(!D.items.some(x => x.id === d.id) && !D.removed.includes(d.id)) D.items.push({...d}); });
    sortItems();
  }
}catch(_){}
const save = () => {
  try{ localStorage.setItem(STORE, JSON.stringify(D)); }catch(_){}
  document.dispatchEvent(new CustomEvent('savedchange'));   // z. B. für die Auswahl im Zyklus-Quiz
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const clean = s => String(s||'').toUpperCase().replace(/[^A-ZÄÖÜ0-9]/g, '');
const normScr = s => Cube.join(Cube.parse(s).out);
const types = it => it.type === 'both' ? ['e','c'] : [it.type];
const givenOf = (it, t) => clean(t === 'e' ? it.solE : it.solC);
const open = {};   // id -> 'sol' | 'try'

function memoOf(it){ return Cube.memo(it.scr, App.scheme(), 'op'); }
const calcOf = (m, t) => (t === 'e' ? m.edges : m.corners).letters.join('');
/* Ist eine Buchstabenfolge gültig? (auch mit anderen Zyklus-Brüchen) */
function valid(m, t, str){
  if(!str) return false;
  const idx = str.split('').map(ch => App.scheme()[t].indexOf(ch));
  return !idx.includes(-1) && Cube.execMemo(m.state, t, Cube.MEMO_BUFFERS.op[t], idx);
}
function pairsHTML(str){ return Cube.pairs(str.split('')).map(p => `<span class="pair">${p}</span>`).join('') || '<span class="note">' + T('nichts') + '</span>'; }

function solHTML(it){
  const m = memoOf(it);
  let html = `<div class="sv-net">${Cube.netSVG(m.state)}</div>`, anyGiven = false;
  types(it).forEach(t => {
    const given = givenOf(it, t), calc = calcOf(m, t);
    if(!given) return;
    anyGiven = true;
    const note = given === calc ? T('✓ entspricht dem berechneten Memo')
      : valid(m, t, given) ? T('✓ gültig – mit anderen Zyklus-Brüchen als berechnet ({0})', Cube.pairs(calc.split('')).join(' '))
      : T('✗ passt nicht zu Old Pochmann mit deinem Schema. Berechnet: {0}', Cube.pairs(calc.split('')).join(' '));
    html += `<div class="grp"><h3>${T('Lösung {0}', TN[t])} <span class="note">(${T('{0} Buchstaben', given.length)})</span></h3><div class="pairs">${pairsHTML(given)}</div><div class="note">${note}</div></div>`;
  });
  const grp = (t) => { const part = t === 'e' ? m.edges : m.corners;
    return `<div class="grp"><h3>${TN[t]} <span class="note">(${T('{0} Buchstaben', part.letters.length)})</span></h3><div class="pairs">${pairsHTML(part.letters.join(''))}</div>` +
      (part.inPlace.length ? `<div class="note">${T('Am richtigen Platz, aber gedreht')}: ${part.inPlace.join(', ')}</div>` : '') + '</div>'; };
  const body = types(it).map(grp).join('') + `<div class="note">${T('Parität')}: ${m.parity ? T('Ja (ungerade Kanten)') : T('Nein')} · Buffer UR / UBL</div>`;
  html += `<details class="sv-calc"${anyGiven ? '' : ' open'}><summary>${T('Berechnetes Memo (Old Pochmann)')}</summary>${body}</details>`;
  return html;
}
function tryHTML(it){
  return types(it).map(t => `<label class="frow"><span>${TN[t]}</span><input type="text" data-in="${t}" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="${T('Buchstaben')}"></label>`).join('') +
    `<div class="btnrow"><button type="button" class="primary" data-a="check">${T('Prüfen')}</button></div><div class="memo-result"></div>`;
}
function check(it, box){
  const m = memoOf(it);
  let html = '', all = true;
  box.querySelectorAll('[data-in]').forEach(inp => {
    const t = inp.dataset.in, val = clean(inp.value);
    const want = givenOf(it, t) || calcOf(m, t);
    const ok = val === want || valid(m, t, val);
    all = all && ok;
    html += ok ? `<div class="line">✓ ${T('{0} richtig', TN[t])}${val === want ? '' : T(' (anderer Zyklus-Bruch, auch gültig)')}</div>`
               : `<div class="line">✗ ${T('{0}: eine richtige Lösung wäre {1}', TN[t], Cube.pairs(want.split('')).join(' '))}</div>`;
  });
  html += `<div class="line"><b>${all ? T('Alles richtig!') : T('Noch nicht ganz.')}</b></div>`;
  box.querySelector('.memo-result').innerHTML = html;
}

function render(){
  $('svFilter').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === D.filter));
  const list = D.items.filter(it => D.filter === 'all' || it.type === D.filter);
  $('svList').innerHTML = list.map(it => `
    <article class="card sv-item" data-id="${esc(it.id)}">
      <div class="sv-head"><b>${esc(nm(it))}</b><span class="chip">${TYPE[it.type]}</span></div>
      <div class="sv-scr">${esc(it.scr)}</div>
      <div class="sv-btns">
        <button type="button" class="primary" data-a="anim">▶ ${T('Animation')}</button>
        <button type="button" data-a="sol" class="${open[it.id]==='sol'?'on':''}">${T('Lösung')}</button>
        <button type="button" data-a="try" class="${open[it.id]==='try'?'on':''}">${T('Üben')}</button>
        <button type="button" data-a="memo">${T('Im Tracing')}</button>
        <button type="button" data-a="del" class="del" aria-label="${T('Löschen')}">${T('Löschen')}</button>
      </div>
      <div class="sv-out">${open[it.id]==='sol' ? solHTML(it) : open[it.id]==='try' ? tryHTML(it) : ''}</div>
    </article>`).join('') || '<p class="small">' + T('Keine Scrambles in dieser Auswahl.') + '</p>';
}

$('svList').addEventListener('click', e => {
  const b = e.target.closest('button[data-a]'); if(!b) return;
  const card = b.closest('.sv-item'), it = D.items.find(x => x.id === card.dataset.id); if(!it) return;
  const a = b.dataset.a;
  if(a === 'anim') App.showScramble(it.scr, {title:nm(it)});
  else if(a === 'memo') App.openTracing(it.scr, it.type);
  else if(a === 'del'){
    if(confirm(T('„{0}“ löschen?', nm(it)))){
      D.items = D.items.filter(x => x !== it);
      if(DEFAULTS.some(d => d.id === it.id) && !D.removed.includes(it.id)) D.removed.push(it.id);
      save(); render();
    }
  }
  else if(a === 'check') check(it, card.querySelector('.sv-out'));
  else { open[it.id] = open[it.id] === a ? null : a; render(); const inp = document.querySelector(`.sv-item[data-id="${it.id}"] [data-in]`); if(inp) inp.focus(); }
});
$('svList').addEventListener('keydown', e => {
  if(e.key === 'Enter' && e.target.matches('[data-in]')){ const card = e.target.closest('.sv-item'); check(D.items.find(x => x.id === card.dataset.id), card.querySelector('.sv-out')); }
});
$('svFilter').addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return; D.filter = b.dataset.v; save(); render(); });

/* ---------- Neu anlegen ---------- */
let newType = 'both';
const setType = v => {
  newType = v;
  $('svType').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  $('svSolERow').hidden = v === 'c'; $('svSolCRow').hidden = v === 'e';
};
$('svType').addEventListener('click', e => { const b = e.target.closest('button'); if(b) setType(b.dataset.v); });
function showForm(scr, name){
  $('svForm').hidden = false; $('svErr').textContent = '';
  $('svName').value = name || ''; $('svScr').value = scr || ''; $('svSolE').value = ''; $('svSolC').value = ''; setType('both');
  $('svName').focus();
}
$('svAddBtn').addEventListener('click', () => $('svForm').hidden ? showForm() : ($('svForm').hidden = true));
$('svCancel').addEventListener('click', () => { $('svForm').hidden = true; });
$('svForm').addEventListener('submit', e => {
  e.preventDefault();
  const p = Cube.parse($('svScr').value);
  if(p.bad.length){ $('svErr').textContent = T('Nicht erkannt: ') + p.bad.join(' '); return; }
  if(!p.out.length){ $('svErr').textContent = T('Bitte ein Scramble eingeben.'); return; }
  const it = {id: 'u' + Date.now().toString(36), name: ($('svName').value.trim() || 'Scramble ' + (D.items.length + 1)).slice(0, 60),
    type: newType, scr: Cube.join(p.out)};
  if(newType !== 'c') it.solE = clean($('svSolE').value);
  if(newType !== 'e') it.solC = clean($('svSolC').value);
  const m = memoOf(it);
  const wrong = types(it).filter(t => givenOf(it, t) && !valid(m, t, givenOf(it, t))).map(t => TN[t]);
  if(wrong.length && !confirm(T('Die Lösung für {0} passt nicht zum Scramble (Old Pochmann, dein Schema). Trotzdem speichern?', wrong.join(T(' und '))))) return;
  D.items.unshift(it);
  save(); $('svForm').hidden = true; D.filter = 'all'; render();
});
$('svRestore').addEventListener('click', () => {
  D.removed = [];
  const missing = DEFAULTS.filter(d => !D.items.some(x => x.id === d.id));
  if(!missing.length){ alert(T('Alle Beispiel-Scrambles sind schon da.')); save(); return; }
  D.items = D.items.concat(missing.map(x => ({...x}))); sortItems(); save(); render();
});

/* Für das Zyklus-Quiz: gespeicherte Scrambles lesen */
App.savedScrambles = () => D.items.map(x => ({id:x.id, name:nm(x), type:x.type, scr:x.scr}));
/* Von anderen Tabs aus speichern */
App.saveScramble = (scr, name) => { App.show('saved', true); showForm(normScr(scr), name); window.scrollTo(0, 0); };
document.addEventListener('schemechange', render);

render();
})();
