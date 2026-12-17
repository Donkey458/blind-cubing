/* Blind-Cubing: Memo-Trainer (#pM). Zufalls-Scramble -> Buchstabenfolge nach Old Pochmann. */
(()=>{
const STORE = 'bld-memo-v1';
const $ = id => document.getElementById(id);
let O = {buffer:'op', letters:false, tries:0, ok:0, streak:0};
try{ const j = JSON.parse(localStorage.getItem(STORE) || 'null'); if(j) O = Object.assign(O, j); }catch(_){}
const save = () => { try{ localStorage.setItem(STORE, JSON.stringify(O)); }catch(_){} };

let scr = '', M = null, t0 = 0, stopped = 0, hl = new Set(), checked = false, parAns = null;

/* Memo-Lösung als HTML (auch vom Timer im 3BLD-Modus benutzt) */
function solutionHTML(m, opts){
  opts = opts || {};
  const grp = (title, part, t) => {
    const prs = Cube.pairs(part.letters);
    const brk = new Set(part.breaks);
    const chips = prs.map((p,k) => {
      const isBrk = brk.has(2*k) || brk.has(2*k+1);
      return `<button type="button" class="pair${isBrk?' brk':''}" data-t="${t}" data-k="${k}" title="${isBrk?'enthält einen Zyklus-Bruch':''}">${p}</button>`;
    }).join('') || '<span class="note">nichts zu tun</span>';
    let note = '';
    if(part.inPlace.length) note = `<div class="note">Am richtigen Platz, aber ${t==='e'?'gekippt':'verdreht'}: ${part.inPlace.join(', ')}</div>`;
    return `<div class="grp"><h3>${title} <span class="note">(${part.letters.length} Buchstaben)</span></h3><div class="pairs">${chips}</div>${note}</div>`;
  };
  return grp('Kanten', m.edges, 'e') + grp('Ecken', m.corners, 'c') +
    `<div class="note">Parität: <span class="tag-par${m.parity?' yes':''}">${m.parity?'Ja – ungerade Kanten':'Nein'}</span>` +
    (opts.legend !== false ? ' · Orange umrandet: Zyklus-Bruch' : '') + '</div>';
}
App.memoHTML = solutionHTML;

function renderNet(){
  if(!M) return;
  $('mNet').innerHTML = Cube.netSVG(M.state, {letters: O.letters ? App.scheme() : null, hl});
}
function newScramble(s){
  scr = s || Cube.randomScramble();
  M = Cube.memo(scr, App.scheme(), O.buffer);
  $('mScr').textContent = scr;
  $('mInE').value = ''; $('mInC').value = '';
  $('mResult').innerHTML = ''; $('mSol').hidden = true; $('mSol').innerHTML = '';
  hl = new Set(); checked = false; parAns = null; updPar();
  t0 = App.isTab('memo') ? performance.now() : 0; stopped = 0;  // Uhr startet erst, wenn der Tab sichtbar ist
  renderNet();
}
function updPar(){ $('mPar').querySelectorAll('button').forEach(b => b.classList.toggle('on', parAns !== null && b.dataset.v === String(+parAns))); }
$('mPar').addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return; parAns = b.dataset.v === '1'; updPar(); });

function showSolution(){
  const box = $('mSol');
  box.innerHTML = solutionHTML(M);
  box.hidden = false;
  box.querySelectorAll('.pair').forEach(b => b.addEventListener('click', () => {
    const t = b.dataset.t, k = +b.dataset.k;
    const part = t === 'e' ? M.edges : M.corners;
    const on = !b.classList.contains('on');
    box.querySelectorAll('.pair').forEach(x => x.classList.remove('on'));
    hl = new Set();
    if(on){ b.classList.add('on'); part.idx.slice(2*k, 2*k+2).forEach(i => hl.add(Cube.SPL[t][i])); }
    renderNet();
  }));
}

/* Eingabe in Buchstaben-Indizes umwandeln */
function toIdx(str, t){
  const sc = App.scheme()[t];
  const letters = str.toUpperCase().replace(/[^A-ZÄÖÜ0-9]/g, '').split('');
  return {letters, idx: letters.map(l => sc.indexOf(l))};
}
function compareLine(title, given, want){
  const n = Math.max(given.length, want.length);
  let html = '';
  for(let i=0;i<n;i++){
    const g = given[i], w = want[i];
    if(g === undefined) html += `<span class="lt miss" title="fehlt">${w}</span>`;
    else html += `<span class="lt ${g===w?'ok':'bad'}">${g}</span>`;
    if(i % 2 === 1) html += ' ';
  }
  return `<div class="line"><b>${title}:</b> ${html || '–'}</div>`;
}
function check(){
  if(!stopped) stopped = performance.now();
  const b = Cube.MEMO_BUFFERS[O.buffer];
  const e = toIdx($('mInE').value, 'e'), c = toIdx($('mInC').value, 'c');
  const exactE = e.letters.join('') === M.edges.letters.join('');
  const exactC = c.letters.join('') === M.corners.letters.join('');
  const validE = exactE || (!e.idx.includes(-1) && Cube.execMemo(M.state, 'e', b.e, e.idx));
  const validC = exactC || (!c.idx.includes(-1) && Cube.execMemo(M.state, 'c', b.c, c.idx));
  const parOK = parAns === null ? null : parAns === M.parity;
  const allOK = validE && validC && parOK !== false;
  let html = '';
  html += validE ? `<div class="line">✓ Kanten richtig${exactE?'':' (anderer Zyklus-Bruch, auch gültig)'}</div>` : compareLine('Kanten', e.letters, M.edges.letters);
  html += validC ? `<div class="line">✓ Ecken richtig${exactC?'':' (anderer Zyklus-Bruch, auch gültig)'}</div>` : compareLine('Ecken', c.letters, M.corners.letters);
  if(parOK !== null) html += `<div class="line">${parOK ? '✓ Parität richtig' : '✗ Parität: ' + (M.parity ? 'Ja' : 'Nein')}</div>`;
  html += `<div class="line"><b>${allOK ? 'Alles richtig!' : 'Noch nicht ganz.'}</b> Memo-Zeit ${App.fmtSec(stopped - t0)} s</div>`;
  $('mResult').innerHTML = html;
  if(!checked){
    checked = true; O.tries++;
    if(allOK){ O.ok++; O.streak++; } else O.streak = 0;
    O.best = Math.max(O.best || 0, O.streak);
    save(); renderScore(); App.track('memo');
  }
  if(!allOK) showSolution();
}
function renderScore(){
  $('mScore').textContent = O.tries ? `${O.ok} von ${O.tries} richtig · Serie ${O.streak}` : '';
}

const bsel = $('mBuffer');
Object.entries(Cube.MEMO_BUFFERS).forEach(([k,v]) => { const o = document.createElement('option'); o.value = k; o.textContent = v.label; bsel.appendChild(o); });
bsel.value = O.buffer;
bsel.addEventListener('change', () => { O.buffer = bsel.value; save(); M = Cube.memo(scr, App.scheme(), O.buffer); if(!$('mSol').hidden) showSolution(); $('mResult').innerHTML = ''; });
$('mLetters').checked = O.letters;
$('mLetters').addEventListener('change', () => { O.letters = $('mLetters').checked; save(); renderNet(); });
$('mNew').addEventListener('click', () => newScramble());
$('mAnim').addEventListener('click', () => App.openScramble(scr));
$('mSave').addEventListener('click', () => App.saveScramble(scr));
App.openMemo = s => { App.show('memo', true); newScramble(Cube.join(Cube.parse(s).out)); window.scrollTo(0, 0); };
$('mCheck').addEventListener('click', check);
$('mShow').addEventListener('click', () => { if(!stopped) stopped = performance.now(); showSolution(); });
[$('mInE'), $('mInC')].forEach(inp => inp.addEventListener('keydown', e => { if(e.key === 'Enter') check(); }));
$('mOwnApply').addEventListener('click', () => {
  const p = Cube.parse($('mOwn').value);
  if(p.bad.length){ $('mErr').textContent = 'Nicht erkannt: ' + p.bad.join(' '); return; }
  if(!p.out.length){ $('mErr').textContent = 'Bitte Züge eingeben.'; return; }
  $('mErr').textContent = '';
  newScramble(Cube.join(p.out));
});
document.addEventListener('schemechange', () => { if(scr){ M = Cube.memo(scr, App.scheme(), O.buffer); renderNet(); if(!$('mSol').hidden) showSolution(); } });

// Memo-Uhr
setInterval(() => {
  if(!App.isTab('memo') || !M) return;
  $('mClock').textContent = t0 ? App.fmtSec((stopped || performance.now()) - t0) + ' s' : '0,0 s';
}, 100);
document.addEventListener('tabchange', e => { if(e.detail === 'memo' && !t0) t0 = performance.now(); });

renderScore();
newScramble();
})();
