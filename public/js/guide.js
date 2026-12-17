/* Blind-Cubing: Anleitung Old Pochmann (#pG). Setup-Züge aus js/op-data.js (erzeugt mit tools/gen-op.js). */
(()=>{
const OP = window.OP_DATA;
const $ = id => document.getElementById(id);
const BUF = {e:1, c:0}, SWAP = {e:3, c:15};   // Speffz-Index: Buffer UR / UBL, Tauschplatz UL / RDF
const ORDER = 'UDFBRL';
/* Name eines Sticker-Platzes, eigene Seite zuerst, z. B. "UL", "RDF" */
function posName(t, i){
  const loc = Cube.SPL[t][i], own = Cube.LOC[loc].face;
  const others = Cube.PIECES[t][Cube.PID[t][i]].map(j => Cube.LOC[Cube.SPL[t][j]].face).filter(f => f !== own);
  return own + others.sort((a,b) => ORDER.indexOf(a) - ORDER.indexOf(b)).join('');
}
const undo = s => s ? Cube.join(Cube.invert(s)) : '';
const algOf = t => t === 'e' ? OP.edgeAlg : OP.cornerAlg;
const stepSeq = (t, i) => { const s = (t === 'e' ? OP.edges : OP.corners)[i]; return [s, algOf(t), undo(s)].filter(Boolean).join(' '); };
const letter = (t, i) => App.scheme()[t][i];
const NAME = {e:'T-Perm', c:'Y-Perm'};

function table(t){
  const setups = t === 'e' ? OP.edges : OP.corners;
  let html = `<table><thead><tr><th>${T('Buchst.')}</th><th>${T('Platz')}</th><th>Setup</th><th>${T('zurück')}</th><th></th></tr></thead><tbody>`;
  for(let i=0;i<24;i++){
    if(!(i in setups)) continue;
    const s = setups[i];
    html += `<tr data-t="${t}" data-i="${i}" tabindex="0"><td class="l">${letter(t,i)}</td><td class="p">${posName(t,i)}</td>` +
      `<td><code>${s || '–'}</code></td><td><code>${undo(s) || '–'}</code></td><td class="pl">▶</td></tr>`;
  }
  return html + '</tbody></table>';
}

function renderStatic(){
  const sc = App.scheme();
  $('gNet').innerHTML = Cube.netSVG(Cube.solved(), {letters: sc});
  $('gBufE').textContent = sc.e[BUF.e] + ' (UR)';
  $('gBufC').textContent = sc.c[BUF.c] + ' (UBL)';
  document.querySelector('.gBufE2').textContent = sc.e[BUF.e];
  document.querySelector('.gBufC2').textContent = sc.c[BUF.c];
  $('gSwapE').textContent = sc.e[SWAP.e];
  $('gSwapC').textContent = sc.c[SWAP.c];
  $('gEdgeAlg').textContent = OP.edgeAlg;
  $('gCornerAlg').textContent = OP.cornerAlg;
  $('gParAlg').textContent = OP.parityAlg;
  $('gEdgeTbl').innerHTML = table('e');
  $('gCornerTbl').innerHTML = table('c');
}

/* ---------- Beispiel-Solve ---------- */
let exScr = '', exSeq = '';
function example(){
  exScr = Cube.randomScramble();
  const m = Cube.memo(exScr, App.scheme(), 'op');
  $('gExScr').textContent = exScr;
  $('gExNet').innerHTML = Cube.netSVG(m.state);
  $('gExMemo').innerHTML = App.memoHTML(m);
  const steps = [], parts = [];
  const add = (t, i) => {
    const s = (t === 'e' ? OP.edges : OP.corners)[i];
    steps.push(`<li><span class="lt">${letter(t,i)}</span><span>${s ? `<code>${s}</code> · ` : ''}<b>${NAME[t]}</b>${s ? ` · <code>${undo(s)}</code>` : ''}</span></li>`);
    parts.push(stepSeq(t, i));
  };
  steps.push('<li class="h">' + T('Kanten') + '</li>');
  m.edges.idx.forEach(i => add('e', i));
  if(m.parity){ steps.push(`<li><span class="lt par">P</span><span>${T('Parität')}: <code>${OP.parityAlg}</code></span></li>`); parts.push(OP.parityAlg); }
  steps.push('<li class="h">' + T('Ecken') + '</li>');
  m.corners.idx.forEach(i => add('c', i));
  $('gExSteps').innerHTML = steps.join('');
  exSeq = parts.join(' ');
  // Kontrolle am Modell: Der Solve muss den Würfel lösen
  const ok = Cube.isSolved(Cube.apply(Cube.apply(Cube.solved(), exScr), exSeq));
  $('gExPlay').textContent = T('Ganzen Solve in 3D abspielen ({0} Züge)', Cube.parse(exSeq).out.length) + (ok ? '' : T(' – Fehler!'));
}

/* ---------- Ereignisse ---------- */
const page = $('pG');
page.addEventListener('click', e => {
  const tr = e.target.closest('tr[data-t]');
  if(tr){ App.openSequence(stepSeq(tr.dataset.t, +tr.dataset.i)); return; }
  const b = e.target.closest('[data-play]');
  if(b){ const k = b.dataset.play; App.openSequence(k === 'edge' ? OP.edgeAlg : k === 'corner' ? OP.cornerAlg : OP.parityAlg); }
});
page.addEventListener('keydown', e => { const tr = e.target.closest('tr[data-t]'); if(tr && e.key === 'Enter') tr.click(); });
// Inhaltsverzeichnis: nur scrollen, den Tab nicht wechseln
page.querySelector('.g-toc').addEventListener('click', e => {
  const a = e.target.closest('a'); if(!a) return;
  e.preventDefault(); $(a.getAttribute('href').slice(1)).scrollIntoView({behavior:'smooth', block:'start'});
});
// Am PC steht das Inhaltsverzeichnis als Seitenleiste daneben: aktuellen Abschnitt hervorheben
if('IntersectionObserver' in window){
  const links = [...page.querySelectorAll('.g-toc a')];
  const seen = new Map();
  const io = new IntersectionObserver(es => {
    es.forEach(en => seen.set(en.target.id, en.isIntersecting));
    const cur = links.find(a => seen.get(a.getAttribute('href').slice(1)));
    if(cur) links.forEach(a => a.classList.toggle('on', a === cur));
  }, {rootMargin:'-80px 0px -55% 0px'});
  page.querySelectorAll('.g-sec').forEach(s => io.observe(s));
}
$('gExNew').addEventListener('click', example);
$('gExPlay').addEventListener('click', () => App.openSequence(exSeq, exScr));
$('gExScrAnim').addEventListener('click', () => App.showScramble(exScr, {title:T('Beispiel-Scramble')}));
document.addEventListener('schemechange', () => { renderStatic(); example(); });

renderStatic();
example();
})();
