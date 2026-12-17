/* Blind-Cubing: Algorithmen (#pA). Daten aus js/alg-data.js (erzeugt und geprüft mit tools/gen-algs.js).
   Gehalten wird mit Gelb oben, Grün vorne: Der Player startet darum mit "z2". */
(()=>{
const STORE = 'bld-algs-v1';
const $ = id => document.getElementById(id);
const DATA = window.ALG_DATA || {F2L:[], OLL:[], PLL:[]};
const S0 = Cube.SOLVED_Z2;
const NOTES = {
  F2L: T('41 Fälle für den Slot vorne rechts, sortiert nach Lage von Ecke und Kante (eigene Nummerierung). Die Algorithmen sind kürzeste Lösungen nur mit R und U, mit F oder mit Rotation. Graue Steine gehören zur letzten Schicht.'),
  OLL: T('57 Fälle mit den üblichen Nummern. Gelb = schon richtig orientiert.'),
  PLL: T('21 Fälle. Die Pfeile zeigen, wohin die Steine wandern.'),
};
let O = {set:'OLL'};
try{ const j = JSON.parse(localStorage.getItem(STORE) || 'null'); if(j && DATA[j.set]) O = j; }catch(_){}
const save = () => { try{ localStorage.setItem(STORE, JSON.stringify(O)); }catch(_){} };

/* Zustand des Falls: gelöster Würfel (Gelb oben), Algorithmus rückwärts, Rotation zurück */
const cache = new Map();
function caseOf(c){
  if(cache.has(c.id)) return cache.get(c.id);
  const inv = Cube.invert(c.algs[0]);
  let s = Cube.apply(S0, inv), rot = [];
  for(const r of Cube.ROTS){ const t = Cube.apply(s, r); if(t[4] === S0[4] && t[22] === S0[22]){ s = t; rot = r; break; } }
  const res = {X:s, setup: inv.concat(rot)};
  cache.set(c.id, res);
  return res;
}
function svgOf(set, c){
  const X = caseOf(c).X;
  return set === 'F2L' ? Cube.isoSVG(X) : Cube.llSVG(X, set === 'OLL' ? 'oll' : 'pll');
}

/* ---------- Liste ---------- */
function render(){
  $('algSet').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === O.set));
  $('algNote').textContent = NOTES[O.set];
  const q = $('algSearch').value.trim().toLowerCase();
  const list = DATA[O.set].filter(c => !q || (c.name + ' ' + c.group + ' ' + T(c.group) + ' ' + c.algs.join(' ')).toLowerCase().includes(q)
    || c.name.toLowerCase().replace(/[^a-z0-9]/g,'') === q.replace(/[^a-z0-9]/g,'') || c.name.toLowerCase().startsWith(q));
  const groups = [];
  list.forEach(c => { let g = groups.find(x => x.name === c.group); if(!g) groups.push(g = {name:c.group, items:[]}); g.items.push(c); });
  $('algList').innerHTML = groups.map(g => `<div class="alg-group"><h2>${T(g.name)} <span class="small">(${g.items.length})</span></h2><div class="alg-grid">` +
    g.items.map(c => `<button type="button" class="alg-card" data-id="${c.id}">${svgOf(O.set, c)}<span class="nm">${c.name}</span><span class="al">${c.algs[0]}</span></button>`).join('') +
    '</div></div>').join('') || '<p class="small">' + T('Nichts gefunden.') + '</p>';
}
$('algSet').addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return; O.set = b.dataset.v; save(); $('algSearch').value = ''; render(); });
$('algSearch').addEventListener('input', render);
$('algList').addEventListener('click', e => { const b = e.target.closest('.alg-card'); if(b) open(DATA[O.set].find(c => c.id === b.dataset.id)); });

/* ---------- Dialog mit 3D-Player ---------- */
const dlg = $('algDlg');
const P = CubePlayer.create($('algPlayer'), {
  isVisible: () => dlg.open,
  doneText: T('Fertig – der Fall ist gelöst.'),
  speed: 2,
});
let curCase = null;
function play(k){
  const c = curCase, cs = caseOf(c);
  $('algDlgList').querySelectorAll('button').forEach((b,i) => b.classList.toggle('on', i === k));
  P.load(c.algs[k], {pre:'z2', setup:cs.setup});
}
function open(c){
  if(!c) return;
  curCase = c;
  $('algDlgTitle').textContent = c.name;
  $('algDlgGroup').textContent = T(c.group);
  $('algDlgCase').innerHTML = svgOf(O.set, c);
  $('algDlgList').innerHTML = c.algs.map((a,i) => `<li><button type="button" data-k="${i}"><span class="k">${i+1}</span><span>${a}</span><span class="c">${T('{0} Züge', Cube.parse(a).out.length)}</span></button></li>`).join('');
  if(!dlg.open) dlg.showModal();
  App.setModal({down: e => P.key(e)});
  P.resize();
  play(0);
}
$('algDlgList').addEventListener('click', e => { const b = e.target.closest('button'); if(b) play(+b.dataset.k); });
$('algDlgClose').addEventListener('click', () => dlg.close());
dlg.addEventListener('close', () => { P.pause(); App.setModal(null); });
dlg.addEventListener('click', e => { if(e.target === dlg) dlg.close(); });  // Klick auf den Hintergrund

render();
})();
