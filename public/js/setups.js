/* Blind-Cubing: Setup-Training (#pSu). Start -> ein Buchstabe (Kante oder Ecke) erscheint, die Zeit läuft.
   Am echten Würfel: Sticker mit Setup-Zügen auf den Tauschplatz bringen (Kanten UL, Ecken RDF, wie Old Pochmann)
   und wieder zurückdrehen, dann Leertaste -> Zeit wird für diesen Buchstaben gespeichert, der nächste kommt.
   Gespeichert in bld-setup-v1: {type, showSetup, times:{e:{idx:[ms]}, c:{…}}, hist:[{t, i, ms, d}]}. */
(()=>{
const STORE = 'bld-setup-v1';
const $ = id => document.getElementById(id);
const OP = window.OP_DATA, M2 = window.M2_DATA;
/* Steinart t: e = Kante (Old Pochmann), m = Kante (M2), c = Ecke (Old Pochmann). bt(t) = Art im Würfel-Modell. */
const bt = t => t === 'c' ? 'c' : 'e';
const SWAP = {e:3, c:15, m:M2.swap};   // Speffz-Index der Tauschplätze UL / RDF / UB (M2)
const KEEP = 30, HIST = 1000;
const ORD = 'UDFBRL';

let D = {type:'both', method:'op', showSetup:false, times:{e:{}, c:{}, m:{}}, hist:[]};
try{ const j = JSON.parse(localStorage.getItem(STORE) || 'null'); if(j) D = Object.assign(D, j); }catch(_){}
D.times.e = D.times.e || {}; D.times.c = D.times.c || {}; D.times.m = D.times.m || {};
const ek = () => D.method === 'm2' ? 'm' : 'e';   // Kanten-Art der gewählten Methode
// seen: 't:i' -> zuletzt geübt (ms), für Wiederholen nach Plan; ältere Daten aus dem Verlauf übernehmen
if(!D.seen){ D.seen = {}; D.hist.forEach(h => { if(h.d) D.seen[h.t + ':' + h.i] = Math.max(D.seen[h.t + ':' + h.i] || 0, h.d); }); }
const save = () => { try{ localStorage.setItem(STORE, JSON.stringify(D)); }catch(_){} };

const letter = (t, i) => App.scheme()[bt(t)][i];
const setupOf = (t, i) => t === 'm' ? (M2.setups[i] ?? '') : (t === 'e' ? OP.edges : OP.corners)[i];
const isSpecial = (t, i) => t === 'm' && i in M2.special;   // M2: Ziel in der M-Schicht, eigener Algorithmus
const tName = t => t === 'c' ? T('Ecke') : t === 'm' ? T('Kante (M2)') : T('Kante');
const undo = s => s ? Cube.join(Cube.invert(s)) : '';
function spotName(t, i){
  t = bt(t);
  const loc = Cube.SPL[t][i], own = Cube.LOC[loc].face;
  return own + Cube.PIECES[t][Cube.PID[t][i]].map(j => Cube.LOC[Cube.SPL[t][j]].face).filter(f => f !== own)
    .sort((a, b) => ORD.indexOf(a) - ORD.indexOf(b)).join('');
}
/* alle übbaren Buchstaben: jeder Sticker mit Setup außer dem Tauschplatz selbst (Setup leer) */
const types = () => D.type === 'both' ? [ek(), 'c'] : D.type === 'c' ? ['c'] : [ek()];
const targets = t => t === 'm' ? [...Array(24).keys()].filter(i => Cube.PID.e[i] !== Cube.PID.e[M2.buffer] && i !== M2.swap)
  : Object.keys(t === 'e' ? OP.edges : OP.corners).map(Number).filter(i => i !== SWAP[t]);
const pool = () => types().flatMap(t => targets(t).map(i => ({t, i})));
const sec = ms => I18N.dec((ms / 1000).toFixed(2));
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;

/* ---------- Ablauf ---------- */
let run = null;   // {cur:{t,i}, t0, n, sum, last}
let raf = 0;
function pick(){
  const P = pool(), prev = run && run.cur;
  let c;
  // langsame Buchstaben etwas öfter: Gewicht 1 + Ø-Zeit / 4 s, unbekannte zählen wie langsam; dazu Wiederholen nach Plan
  const w = P.map(p => { const a = avg(D.times[p.t][p.i] || []); return 1 + (a === null ? 1.5 : Math.min(3, a / 4000)) + App.ageBonus(D.seen[p.t + ':' + p.i]) / 2; });
  for(let k = 0; k < 10; k++){
    let r = Math.random() * w.reduce((x, y) => x + y, 0), j = 0;
    while(r > w[j]){ r -= w[j]; j++; }
    c = P[Math.min(j, P.length - 1)];
    if(!prev || c.t !== prev.t || c.i !== prev.i) break;
  }
  return c;
}
function start(){
  run = {cur:pick(), t0:performance.now(), n:0, sum:0, last:null};
  tick(); show();
}
function next(){
  if(!run){ start(); return; }
  const ms = Math.round(performance.now() - run.t0), {t, i} = run.cur;
  const a = D.times[t][i] = D.times[t][i] || [];
  a.push(ms); if(a.length > KEEP) a.shift();
  D.hist.push({t, i, ms, d:Date.now()}); if(D.hist.length > HIST) D.hist.shift();
  D.seen[t + ':' + i] = Date.now();
  save(); App.track('setups');
  run.n++; run.sum += ms; run.last = {t, i, ms};
  run.cur = pick(); run.t0 = performance.now();
  show(); renderStats();
}
function discard(){
  if(!run || !run.last) return;
  const {t, i, ms} = run.last, a = D.times[t][i] || [];
  const k = a.lastIndexOf(ms); if(k >= 0) a.splice(k, 1);
  for(let k2 = D.hist.length - 1; k2 >= 0; k2--){ const h = D.hist[k2]; if(h.t === t && h.i === i && h.ms === ms){ D.hist.splice(k2, 1); break; } }
  run.n--; run.sum -= ms; run.last = null;
  save(); show(); renderStats();
}
function stop(){ run = null; cancelAnimationFrame(raf); show(); renderStats(); }
function tick(){
  cancelAnimationFrame(raf);
  const f = () => { if(!run) return; $('suTime').textContent = sec(performance.now() - run.t0); raf = requestAnimationFrame(f); };
  raf = requestAnimationFrame(f);
}

/* ---------- Anzeige ---------- */
function show(){
  const box = $('suCard');
  box.classList.toggle('on', !!run);
  $('suStart').textContent = run ? T('Stopp') : T('Start');
  $('suSkip').hidden = !run || !run.last;
  if(!run){
    $('suType').textContent = T('Bereit');
    $('suLetter').textContent = '?';
    $('suSpot').textContent = T('Leertaste oder Start drücken');
    $('suTime').textContent = sec(0);
    $('suNet').innerHTML = Cube.netSVG(Cube.solved(), {});
    $('suSetup').hidden = true;
    $('suRun').textContent = '';
    return;
  }
  const {t, i} = run.cur, s = setupOf(t, i);
  $('suType').textContent = tName(t);
  $('suType').dataset.t = t;
  $('suLetter').textContent = letter(t, i);
  $('suSpot').innerHTML = isSpecial(t, i) ? T('Platz <b>{0}</b> · Sonderfall in der M-Schicht: eigener Algorithmus', spotName(t, i))
    : T('Platz <b>{0}</b> → Tauschplatz <b>{1}</b> ({2})', spotName(t, i), spotName(t, SWAP[t]), letter(t, SWAP[t]));
  $('suNet').innerHTML = Cube.netSVG(Cube.solved(), {hl:new Set([Cube.SPL[bt(t)][i]])});
  const st = $('suSetup');
  st.hidden = false;
  st.innerHTML = D.showSetup ? setupHTML(t, i)
    : `<button type="button" id="suPeek">${T('Setup zeigen')}</button>`;
  $('suRun').textContent = run.n ? T('{0} geschafft · Ø {1} s · zuletzt {2} {3} s', run.n, sec(run.sum / run.n), letter(run.last ? run.last.t : t, run.last ? run.last.i : i), run.last ? sec(run.last.ms) : '–') : '';
}
function setupHTML(t, i){
  if(isSpecial(t, i)) return T('Algorithmus <code>{0}</code>', M2.special[i]) + ' <span class="small">' + T('(als 2. Buchstabe eines Paares: {0})', letter(t, M2.mslice[i])) + '</span>';
  const s = setupOf(t, i);
  return t === 'm' ? T('Setup <code>{0}</code> · M2 · zurück <code>{1}</code>', s || '–', undo(s) || '–') : T('Setup <code>{0}</code> · zurück <code>{1}</code>', s || '–', undo(s) || '–');
}
function renderStats(){
  const ty = types();
  const rows = [];
  ty.forEach(t => Object.entries(D.times[t]).forEach(([i, a]) => { if(a.length) rows.push({t, i:+i, a:avg(a), n:a.length, best:Math.min(...a)}); }));
  const hist = D.hist.filter(h => ty.includes(h.t));
  const all = hist.map(h => h.ms);
  $('suStN').textContent = all.length;
  const stale = App.staleCount(pool().map(p => D.seen[p.t + ':' + p.i]));
  $('suCount').textContent = App.countLine('setups', T('Setup-Buchstaben'), D.hist.length) + (stale ? T(' · {0} seit 3+ Tagen nicht geübt (kommen öfter)', stale) : '');
  $('suStAvg').textContent = all.length ? sec(avg(all)) + ' s' : '–';
  const last12 = all.slice(-12);
  $('suStAo').textContent = last12.length >= 12 ? sec(avg(last12)) + ' s' : '–';
  $('suStBest').textContent = rows.length ? sec(Math.min(...rows.map(r => r.best))) + ' s' : '–';
  // Ø je Buchstabe, je Steinart ein Diagramm (Reihenfolge des Schemas)
  [ek(), 'c'].forEach(t => {
    const card = 'suCard_' + bt(t), host = $('suCh_' + bt(t));
    $(card).hidden = !ty.includes(t);
    $(card).querySelector('h2').textContent = T('Ø je Buchstabe · {0}', t === 'c' ? T('Ecken') : t === 'm' ? T('Kanten (M2)') : T('Kanten'));
    if(!ty.includes(t)) return;
    const R = rows.filter(r => r.t === t).sort((a, b) => letter(t, a.i).localeCompare(letter(t, b.i)));
    Charts.bars(host, {
      labels:R.map(r => letter(t, r.i)), values:R.map(r => r.a), xEvery:1, height:200, color:t === 'c' ? '--series-3' : '--series-1',
      yFmt:v => sec(v), empty:T('Noch keine Zeiten. Drück Start.'),
      title:i => `${tName(t)} ${letter(t, R[i].i)} · ${spotName(t, R[i].i)}`,
      tip:i => [[sec(R[i].a) + ' s', T('Ø pro Buchstabe')], [sec(R[i].best) + ' s', T('beste')], [String(R[i].n), T('Versuche')]],
    });
  });
  // Verlauf: letzte 100 Zeiten, dazu Ø der letzten 12
  const H = hist.slice(-100), v = H.map(h => h.ms);
  const ao = v.map((_, k) => k >= 11 ? avg(v.slice(k - 11, k + 1)) : NaN);
  Charts.line($('suChLine'), {
    n:v.length, height:220, yFmt:x => sec(x),
    series:[{name:T('Zeit'), color:'--series-1', kind:'dot', values:v}, {name:T('Ø 12'), color:'--series-2', kind:'line', values:ao}],
    xLabel:k => String(hist.length - H.length + k + 1),
    title:k => `${tName(H[k].t)} ${letter(H[k].t, H[k].i)}`,
    tip:k => [[sec(v[k]) + ' s', T('Zeit')]].concat(Number.isFinite(ao[k]) ? [[sec(ao[k]) + ' s', T('Ø 12')]] : []),
    empty:T('Noch keine Zeiten. Drück Start.'),
  });
  // langsamste Buchstaben
  const slow = rows.slice().sort((a, b) => b.a - a.a).slice(0, 6);
  $('suSlow').innerHTML = slow.length ? slow.map(r => `<li><span class="lt">${letter(r.t, r.i)}</span><span>${tName(r.t)} ${spotName(r.t, r.i)}</span><b>${sec(r.a)} s</b><code>${isSpecial(r.t, r.i) ? M2.special[r.i] : setupOf(r.t, r.i) || '–'}</code></li>`).join('')
    : `<li class="small">${T('Noch keine Zeiten.')}</li>`;
}

/* ---------- Bedienung ---------- */
$('suStart').addEventListener('click', () => { run ? stop() : start(); });
$('suSkip').addEventListener('click', discard);
$('suCard').addEventListener('click', e => {
  if(e.target.closest('#suPeek')){ D.showSetup = true; save(); show(); return; }
  if(e.target.closest('button')) return;
  next();   // Tippen auf die Karte = Leertaste (Handy, Tablet)
});
$('suShow').checked = D.showSetup;
$('suShow').addEventListener('change', () => { D.showSetup = $('suShow').checked; save(); show(); });
$('suTypeSeg').addEventListener('click', e => {
  const b = e.target.closest('button'); if(!b) return;
  D.type = b.dataset.v; save(); if(run) run.cur = pick(); seg(); show(); renderStats();
});
const seg = () => { $('suTypeSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === D.type));
  $('suMethod').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === D.method)); renderTable(); };
$('suMethod').addEventListener('click', e => {
  const b = e.target.closest('button'); if(!b) return;
  D.method = b.dataset.v; save(); if(run) run.cur = pick(); seg(); show(); renderStats();
});
/* Tabelle aller Setups der gewählten Methode (Kanten) und der Ecken */
function renderTable(){
  const row = (t, i) => `<tr><td class="lt">${letter(t, i)}</td><td>${spotName(t, i)}</td><td>${isSpecial(t, i) ? '<code>' + M2.special[i] + '</code>' : t === 'm' ? '<code>' + (setupOf(t, i) || '–') + '</code> M2' : '<code>' + (setupOf(t, i) || '–') + '</code>'}</td></tr>`;
  const tbl = t => `<h3>${t === 'c' ? T('Ecken (Y-Perm, Tauschplatz {0})', spotName('c', SWAP.c)) : t === 'm' ? T('Kanten mit M2 (Buffer DF, Tauschplatz {0})', spotName('m', SWAP.m)) : T('Kanten (T-Perm, Tauschplatz {0})', spotName('e', SWAP.e))}</h3>` +
    `<table class="su-table"><tbody>${targets(t).sort((a, b) => letter(t, a).localeCompare(letter(t, b))).map(i => row(t, i)).join('')}</tbody></table>` +
    (t === 'm' ? `<p class="small">${T('Parität (ungerade Zahl Kanten-Buchstaben): nach den Kanten <code>{0}</code>, dann die Ecken.', M2.parityAlg)}</p>` : '');
  $('suTable').innerHTML = tbl(ek()) + tbl('c');
}
$('suReset').addEventListener('click', () => {
  if(!confirm(T('Alle Zeiten des Setup-Trainings löschen?'))) return;
  D.times = {e:{}, c:{}, m:{}}; D.hist = []; D.seen = {}; save(); stop();
});
App.onKeys('setups', {down(e, typing){
  if(typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if(e.key === ' '){ e.preventDefault(); if(!e.repeat) next(); }
  else if(e.key === 'Escape' && run){ e.preventDefault(); stop(); }
  else if(e.key === 'Backspace' && run){ e.preventDefault(); discard(); }
}});
document.addEventListener('tabchange', e => { if(e.detail === 'setups') renderStats(); else if(run) stop(); });
document.addEventListener('schemechange', () => { show(); renderStats(); });
window.__setups = {state: () => ({run, D}), next, stop, pool};
seg(); show();
})();
