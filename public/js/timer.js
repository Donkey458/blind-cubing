/* Blind-Cubing: Timer (#pTi)
   Leertaste (oder Antippen) halten, bis die Zeit grün wird, loslassen = Start, beliebige Taste = Stopp.
   Optional 15 s Inspection nach WCA (über 15 s: +2, über 17 s: DNF).
   Averages wie bei der WCA: Bei aoN fallen je ceil(N/20) beste und schlechteste Zeiten weg; DNF zählt als schlechteste. */
(()=>{
const STORE = 'bld-timer-v1';
const HOLD_MS = 300;
const $ = id => document.getElementById(id);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,6);
const newSession = (name, event) => ({id:uid(), name, event:event||'333', solves:[]});

let D = {v:1, cur:null, opts:{insp:false, hide:false, focus:true, par:'any'}, sessions:[]};
try{
  const j = JSON.parse(localStorage.getItem(STORE) || 'null');
  if(j && Array.isArray(j.sessions)) D = Object.assign(D, j, {opts:Object.assign(D.opts, j.opts||{})});
}catch(_){}
if(!D.sessions.length) D.sessions.push(newSession('Session 1'));
if(!D.sessions.some(s => s.id === D.cur)) D.cur = D.sessions[0].id;
const save = () => { try{ localStorage.setItem(STORE, JSON.stringify(D)); }catch(_){} };
const sess = () => D.sessions.find(s => s.id === D.cur);
const isBld = () => sess().event === '333bf';
const is333 = () => Puzzles.is333(sess().event);

/* ---------- Zeiten ---------- */
const val = s => s.p === -1 ? Infinity : s.t + s.p;
function fmt(ms){
  if(ms === null || ms === undefined) return '–';
  if(ms === Infinity) return 'DNF';
  const cs = Math.floor(ms / 10), m = Math.floor(cs / 6000), sec = (cs % 6000) / 100;
  const s = I18N.dec(sec.toFixed(2));
  return m ? m + ':' + (sec < 10 ? '0' : '') + s : s;
}
const fmtSolve = s => s.p === -1 ? 'DNF' : fmt(s.t + s.p) + (s.p === 2000 ? '+' : '');
function avgOf(vals){
  const n = vals.length, trim = Math.ceil(n/20);
  const sorted = vals.slice().sort((a,b)=>a-b).slice(trim, n - trim);
  if(sorted.some(v => v === Infinity)) return Infinity;
  return sorted.reduce((a,b)=>a+b, 0) / sorted.length;
}
function meanOf(vals){ if(vals.some(v => v === Infinity)) return Infinity; return vals.reduce((a,b)=>a+b,0)/vals.length; }
function rolling(vals, n, f){
  const out = [];
  for(let i=n-1;i<vals.length;i++) out[i] = f(vals.slice(i-n+1, i+1));
  return out;
}
const minOf = a => { let m = null; a.forEach(v => { if(v !== undefined && (m === null || v < m)) m = v; }); return m; };

/* ---------- Scramble ---------- */
let scr = '';
function newScr(){
  scr = Puzzles.scramble(sess().event, D.opts.par);
  $('tiScr').textContent = scr;
  $('tiScr').classList.toggle('long', scr.length > 160);
  // Vorschau, Animation und Speichern gibt es nur für 3x3
  const c3 = is333();
  $('tiPreview').innerHTML = c3 ? Cube.netSVG(Cube.normalize(Cube.apply(Cube.solved(), scr))) : '';
  $('tiPreview').closest('.card').hidden = !c3;
  $('tiAnimScr').hidden = $('tiSaveScr').hidden = !c3;
  renderBld();
  if(window.SmartCube && SmartCube.connected()) smartCheck();
}

/* ---------- Ablauf ---------- */
let state = 'idle';  // idle | inspect | hold | ready | run
let tStart = 0, inspStart = 0, holdTimer = null, raf = 0, holdFromInsp = false, ignoreUp = false;
const disp = $('tiDisplay'), timeEl = $('tiTime'), hintEl = $('tiHint');

function setState(s){
  state = s;
  disp.classList.toggle('hold', s === 'hold');
  disp.classList.toggle('ready', s === 'ready');
  disp.classList.toggle('insp', s === 'inspect' || (holdFromInsp && (s === 'hold' || s === 'ready')));
  // Vollbild-Ansicht (Zeit über den ganzen Bildschirm): ab „bereit“ (grün), beim Lösen und in der Inspection
  document.body.classList.toggle('focus', D.opts.focus && (s === 'run' || s === 'inspect' || s === 'ready' || (s === 'hold' && holdFromInsp)));
  if(s === 'idle') hintEl.textContent = D.opts.insp && !isBld() ? T('Antippen oder Leertaste: Inspection starten') : T('Leertaste halten und loslassen · oder hier antippen');
  else if(s === 'inspect') hintEl.textContent = T('Inspection – halten zum Starten · Esc bricht ab');
  else if(s === 'hold') hintEl.textContent = T('Halten …');
  else if(s === 'ready') hintEl.textContent = T('Loslassen zum Starten');
  else if(s === 'run') hintEl.textContent = T('Beliebige Taste oder Antippen stoppt');
}
function inspPenalty(){
  if(!inspStart) return 0;
  const e = performance.now() - inspStart;
  return e > 17000 ? -1 : e > 15000 ? 2000 : 0;
}
function loop(){
  cancelAnimationFrame(raf);
  const tick = () => {
    if(state === 'run') timeEl.textContent = D.opts.hide ? T('Lösen') : fmt(performance.now() - tStart).replace(/([.,]\d)\d$/, '$1');
    else if(state === 'inspect' || ((state === 'hold' || state === 'ready') && holdFromInsp)){
      const e = (performance.now() - inspStart) / 1000;
      timeEl.textContent = e < 15 ? String(Math.ceil(15 - e)) : e < 17 ? '+2' : 'DNF';
    } else return;
    raf = requestAnimationFrame(tick);
  };
  tick();
}
function down(){
  if(state === 'run'){ stop(); ignoreUp = true; return; }
  if(state === 'idle' && D.opts.insp && !isBld()) return; // Inspection startet beim Loslassen
  if(state === 'idle' || state === 'inspect'){
    holdFromInsp = state === 'inspect';
    setState('hold');
    if(!holdFromInsp) timeEl.textContent = fmt(0);
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => { if(state === 'hold') setState('ready'); }, HOLD_MS);
  }
}
function up(){
  if(ignoreUp){ ignoreUp = false; return; }
  if(state === 'idle' && D.opts.insp && !isBld()){ inspStart = performance.now(); setState('inspect'); loop(); return; }
  if(state === 'hold'){ clearTimeout(holdTimer); setState(holdFromInsp ? 'inspect' : 'idle'); if(!holdFromInsp) renderLast(); return; }
  if(state === 'ready'){ tStart = performance.now(); setState('run'); loop(); }
}
function stop(){
  const t = Math.round(performance.now() - tStart);
  cancelAnimationFrame(raf);
  const p = inspPenalty();
  inspStart = 0; holdFromInsp = false;
  const solve = {t, p, s:scr, d:Date.now()};
  sess().solves.push(solve);
  save();
  setState('idle');
  timeEl.textContent = fmtSolve(solve);
  lastBld = isBld() ? scr : null;
  newScr(); renderAll();
}
function cancel(){
  clearTimeout(holdTimer); cancelAnimationFrame(raf);
  inspStart = 0; holdFromInsp = false; setState('idle'); renderLast();
}

App.onKeys('timer', {
  down(e, typing){
    if(typing) return;
    if(state === 'run'){ e.preventDefault(); down(); return; }
    if(e.key === 'Escape'){ cancel(); return; }
    if(e.key === ' ' || e.code === 'Space'){ e.preventDefault(); if(!e.repeat) down(); }
  },
  up(e, typing){
    if(typing) return;
    if(e.key === ' ' || e.code === 'Space'){ e.preventDefault(); up(); }
    else if(ignoreUp && state === 'idle') ignoreUp = false;
  },
});
disp.addEventListener('pointerdown', e => { e.preventDefault(); if(state !== 'run') down(); });
disp.addEventListener('pointerup', e => { e.preventDefault(); up(); });
disp.addEventListener('pointercancel', () => { if(state === 'hold' || state === 'ready') cancel(); });
// Während des Lösens stoppt ein Tippen irgendwo
document.addEventListener('pointerdown', e => { if(state === 'run' && App.isTab('timer')){ e.preventDefault(); e.stopPropagation(); down(); } }, true);
document.addEventListener('tabchange', e => { if(e.detail !== 'timer' && state !== 'idle') cancel(); });

/* ---------- Darstellung ---------- */
let lastBld = null, bldOpen = false;
function renderLast(){
  const s = sess().solves, last = s[s.length-1];
  if(state === 'idle') timeEl.textContent = last ? fmtSolve(last) : fmt(0);
  const box = $('tiLast');
  if(!last){ box.innerHTML = ''; return; }
  box.innerHTML = `<button type="button" data-p="0" class="${last.p===0?'on':''}">OK</button>` +
    `<button type="button" data-p="2000" class="${last.p===2000?'on':''}">+2</button>` +
    `<button type="button" data-p="-1" class="${last.p===-1?'on':''}">DNF</button>` +
    `<button type="button" data-del="1">${T('Löschen')}</button>`;
}
$('tiLast').addEventListener('click', e => {
  const b = e.target.closest('button'); if(!b) return;
  const s = sess().solves; if(!s.length) return;
  if(b.dataset.del){ if(confirm(T('Letzte Zeit löschen?'))){ s.pop(); save(); renderAll(); } return; }
  s[s.length-1].p = +b.dataset.p; save(); renderAll();
});

function renderBld(){
  const box = $('tiBld');
  box.hidden = !isBld();
  if(!isBld()) return;
  const show = lastBld || (bldOpen ? scr : null);
  $('tiBldShow').textContent = lastBld ? T('Memo zum neuen Scramble') : (bldOpen ? T('Memo verbergen') : T('Memo anzeigen'));
  const body = $('tiBldBody');
  body.hidden = !show;
  if(show){
    const m = Cube.memo(show, App.scheme(), 'op');
    body.innerHTML = `<div class="note small">${lastBld ? T('Zum gerade gelösten Scramble') : T('Zum aktuellen Scramble')} (Buffer UBL / UR)</div>` + App.memoHTML(m, {legend:false});
  }
}
$('tiBldShow').addEventListener('click', () => {
  if(lastBld){ lastBld = null; bldOpen = true; } else bldOpen = !bldOpen;
  renderBld();
});

function stat(k, v, b){ return `<div class="stat"><div class="v">${v}</div><div class="k">${k}</div>${b!==undefined?`<div class="b">${T('Beste')} ${b}</div>`:''}</div>`; }
function renderStats(){
  const solves = sess().solves, vals = solves.map(val), n = vals.length;
  const cur = (k, f) => n >= k ? fmt(f(vals.slice(-k))) : '–';
  const best = (k, f) => n >= k ? fmt(minOf(rolling(vals, k, f))) : '–';
  const valid = vals.filter(v => v !== Infinity);
  const mean = valid.length ? fmt(valid.reduce((a,b)=>a+b,0)/valid.length) : '–';
  let html = stat('Single', n ? fmt(vals[n-1]) : '–', n ? fmt(minOf(vals)) : '–');
  if(isBld()){
    html += stat('mo3', cur(3, meanOf), best(3, meanOf));
    html += stat(T('Erfolg'), n ? Math.round(valid.length / n * 100) + ' %' : '–');
    html += stat('ao5', cur(5, avgOf), best(5, avgOf));
    html += stat('ao12', cur(12, avgOf), best(12, avgOf));
  } else {
    html += stat('ao5', cur(5, avgOf), best(5, avgOf));
    html += stat('ao12', cur(12, avgOf), best(12, avgOf));
    html += stat('ao50', cur(50, avgOf), best(50, avgOf));
    html += stat('ao100', cur(100, avgOf), best(100, avgOf));
  }
  html += stat(T('Mittel'), mean);
  $('tiStats').innerHTML = html;
  $('tiCount').textContent = T('{0}/{1} gelöst', valid.length, n);
  renderTotal();
}
let openIdx = -1;
function renderList(){
  const solves = sess().solves, vals = solves.map(val);
  const ao5 = rolling(vals, 5, avgOf);
  const bestV = minOf(vals);
  const list = $('tiList');
  if(!solves.length){ list.innerHTML = '<li class="ti-empty">' + T('Noch keine Zeiten in dieser Session.') + '</li>'; return; }
  const MAX = 300;
  let html = '';
  for(let i = solves.length-1; i >= Math.max(0, solves.length-MAX); i--){
    const s = solves[i];
    html += `<li><div class="ti-rw"><button type="button" class="ti-row${vals[i]===bestV&&bestV!==Infinity?' best':''}" data-i="${i}"><span class="n">${i+1}.</span><span class="t">${fmtSolve(s)}</span><span class="a">${ao5[i]!==undefined?'ao5 '+fmt(ao5[i]):''}</span></button>` +
      `<button type="button" class="ti-x" data-x="${i}" aria-label="${T('Zeit {0} löschen', i+1)}" title="${T('Löschen')}">×</button></div>`;
    if(i === openIdx){
      const d = new Date(s.d);
      html += `<div class="ti-det"><div>${d.toLocaleDateString(I18N.loc)} ${d.toLocaleTimeString(I18N.loc,{hour:'2-digit',minute:'2-digit'})} · ${T('Zeit')} ${fmt(s.t)}</div>` +
        `<div class="scr">${s.s}</div><div class="btns">` +
        `<button type="button" data-p="0" class="${s.p===0?'on':''}">OK</button><button type="button" data-p="2000" class="${s.p===2000?'on':''}">+2</button><button type="button" data-p="-1" class="${s.p===-1?'on':''}">DNF</button>` +
        `${is333()?`<button type="button" data-anim="1">${T('Animation')}</button>`:''}${sess().event==='333bf'?'<button type="button" data-memo="1">Memo</button>':''}<button type="button" class="del" data-del="1">${T('Löschen')}</button></div><div class="memo-in"></div></div>`;
    }
    html += '</li>';
  }
  if(solves.length > MAX) html += `<li class="ti-empty">${T('… {0} ältere Zeiten (im Export enthalten)', solves.length-MAX)}</li>`;
  list.innerHTML = html;
}
/* Direkt löschen über ×, mit „Rückgängig“ */
let undo = null, undoTimer = 0;
function deleteSolve(i){
  const ss = sess().solves, s = ss[i]; if(!s) return;
  ss.splice(i, 1); if(openIdx === i) openIdx = -1; else if(openIdx > i) openIdx--;
  undo = {sid:D.cur, i, s}; save(); renderAll();
  const u = $('tiUndo'); u.innerHTML = T('Zeit {0} gelöscht', fmtSolve(s)) + ` · <button type="button">${T('Rückgängig')}</button>`; u.hidden = false;
  clearTimeout(undoTimer); undoTimer = setTimeout(() => { u.hidden = true; undo = null; }, 8000);
}
$('tiUndo').addEventListener('click', e => {
  if(!e.target.closest('button') || !undo) return;
  const se = D.sessions.find(x => x.id === undo.sid); if(se){ se.solves.splice(Math.min(undo.i, se.solves.length), 0, undo.s); save(); }
  undo = null; $('tiUndo').hidden = true; renderAll();
});
$('tiList').addEventListener('click', e => {
  const x = e.target.closest('.ti-x'); if(x){ deleteSolve(+x.dataset.x); return; }
  const row = e.target.closest('.ti-row');
  if(row){ const i = +row.dataset.i; openIdx = openIdx === i ? -1 : i; renderList(); return; }
  const b = e.target.closest('.ti-det button'); if(!b || openIdx < 0) return;
  const s = sess().solves[openIdx];
  if(b.dataset.del){ if(confirm(T('Diese Zeit löschen?'))){ sess().solves.splice(openIdx, 1); openIdx = -1; save(); renderAll(); } return; }
  if(b.dataset.anim){ App.showScramble(s.s); return; }
  if(b.dataset.memo){ b.closest('.ti-det').querySelector('.memo-in').innerHTML = App.memoHTML(Cube.memo(s.s, App.scheme(), 'op'), {legend:false}); return; }
  s.p = +b.dataset.p; save(); renderAll();
});

/* Zähler über alle Sessions dieser Disziplin: heute, 7 Tage, insgesamt */
function renderTotal(){
  const ev = sess().event, today = App.day(), wk = Date.now() - 7 * 864e5;
  let all = 0, td = 0, w = 0;
  D.sessions.forEach(se => { if(se.event !== ev) return; (se.solves || []).forEach(x => { all++; if(x.d && App.day(x.d) === today) td++; if(x.d && x.d >= wk) w++; }); });
  $('tiTotal').textContent = T('{0} gelöst: heute {1} · 7 Tage {2} · insgesamt {3}', Puzzles.name(ev), td, w, all);
}
function renderSessions(){
  const sel = $('tiSession');
  sel.innerHTML = D.sessions.map(s => `<option value="${s.id}">${s.name.replace(/</g,'&lt;')} (${s.solves.length})</option>`).join('');
  sel.value = D.cur;
  $('tiEvent').value = sess().event;
  $('optParRow').hidden = !is333();
}
/* ---------- Diagramme (Verlauf, Verteilung, pro Tag) – ein Zeitraum-Filter für alle ---------- */
const secF = (ms, exact) => exact ? fmt(ms) : (ms / 1000 >= 60 ? fmt(ms).replace(/[.,]\d+$/, '') : Math.round(ms / 1000) + ' s');
const fmtDate = d => new Date(d).toLocaleDateString(I18N.loc, {day:'numeric', month:'short'});
function renderCharts(){
  const all = sess().solves, R = +(D.opts.range ?? 100), start = R ? Math.max(0, all.length - R) : 0;
  const solves = all.slice(start), vals = all.map(val), n = solves.length, bld = isBld();
  $('tiRange').querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.v === R));
  $('tiRangeInfo').textContent = n ? T('Solves {0}–{1}', start + 1, all.length) : '';
  const win = vals.slice(start), fin = win.filter(Number.isFinite);
  const sorted = fin.slice().sort((a, b) => a - b), med = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
  const mean = fin.length ? fin.reduce((a, b) => a + b, 0) / fin.length : NaN;
  // Sichtbarer Bereich: bis knapp über die meisten Zeiten; Ausreißer erscheinen als ▲ am oberen Rand (Wert im Tooltip)
  const cap = sorted.length ? Math.max(sorted[Math.floor(sorted.length * 0.92)] * 1.1, med * 1.35) : 0;
  const avgA = (bld ? rolling(vals, 3, meanOf) : rolling(vals, 5, avgOf)).slice(start);
  const avgB = bld ? [] : rolling(vals, 12, avgOf).slice(start);
  const series = [{name:T('Zeit'), color:'--series-1', kind:'dot', values:win},
                  {name:bld ? 'mo3' : 'ao5', color:'--series-2', kind:'line', values:avgA}];
  if(!bld) series.push({name:'ao12', color:'--series-3', kind:'line', values:avgB});
  const col = v => getComputedStyle($('tiCharts')).getPropertyValue(v).trim();
  Charts.line($('tiChLine'), {n, series, height:260, cap, label:T('Verlauf der Zeiten'),
    empty:T('Ab 2 Zeiten siehst du hier deinen Verlauf.'),
    refs: fin.length >= 3 ? [{value:mean, label:'Ø'}] : [], yFmt:secF, xLabel:i => String(start + i + 1),
    title:i => `Solve ${start + i + 1} · ${solves[i].d ? new Date(solves[i].d).toLocaleString(I18N.loc, {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'}) : ''}`,
    tip:i => [[fmtSolve(solves[i]), T('Zeit'), col('--series-1')], [avgA[i] !== undefined ? fmt(avgA[i]) : '–', bld ? 'mo3' : 'ao5', col('--series-2')]]
      .concat(bld ? [] : [[avgB[i] !== undefined ? fmt(avgB[i]) : '–', 'ao12', col('--series-3')]])});
  // Verteilung: Klassenbreite so, dass es höchstens ~16 Säulen werden
  if(fin.length >= 3){
    const capV = Math.min(sorted[sorted.length - 1], cap);
    const span = (capV - sorted[0]) / 1000, w = [0.5, 1, 2, 5, 10, 15, 30, 60].find(x => span / x <= 16) || 60;
    const lo = Math.floor(sorted[0] / 1000 / w) * w, k = Math.max(1, Math.ceil((capV / 1000 - lo) / w + 1e-9));
    const cnt = Array(k).fill(0); let over = 0;
    fin.forEach(v => { const b = Math.floor((v / 1000 - lo) / w); if(b >= k) over++; else cnt[Math.max(0, b)]++; });
    const lab = i => I18N.dec(String(+(lo + i * w).toFixed(1)));
    $('tiChDistSub').textContent = T('Säulen à {0} s', I18N.dec(String(w))) + (over ? T(' · {0} langsamere ausgelassen', over) : '') + (win.length - fin.length ? ` · ${win.length - fin.length} DNF` : '');
    Charts.bars($('tiChDist'), {labels:cnt.map((_, i) => lab(i)), values:cnt, color:'--series-1', height:210, label:T('Verteilung der Zeiten'),
      yFmt:v => String(Math.round(v)), title:i => `${lab(i)}–${lab(i + 1)} s`, tip:i => [[String(cnt[i]), cnt[i] === 1 ? T('Solve') : T('Solves')]],
      refs:[{at:(mean / 1000 - lo) / w - 0.5, label:'Ø ' + fmt(mean)}]});
  } else Charts.bars($('tiChDist'), {labels:[], values:[], empty:T('Ab 3 Zeiten siehst du hier, wie sich deine Zeiten verteilen.')});
  // Pro Tag (letzte 21 Trainingstage im Zeitraum)
  const days = new Map();
  solves.forEach(sv => { if(!sv.d) return; const k = App.day(sv.d); if(!days.has(k)) days.set(k, []); days.get(k).push(sv); });
  const keys = [...days.keys()].sort().slice(-21);
  const dMean = keys.map(k => { const f = days.get(k).map(val).filter(Number.isFinite); return f.length ? f.reduce((a, b) => a + b, 0) / f.length : NaN; });
  const dBest = keys.map(k => { const f = days.get(k).map(val).filter(Number.isFinite); return f.length ? Math.min(...f) : NaN; });
  Charts.line($('tiChDay'), {n:keys.length, height:210, label:T('Zeiten pro Tag'), empty:T('Ab 2 Trainingstagen siehst du hier deinen Fortschritt.'),
    series:[{name:T('Mittel'), color:'--series-1', kind:'line', values:dMean}, {name:T('Beste'), color:'--series-2', kind:'dot', values:dBest}],
    yFmt:secF, xLabel:i => fmtDate(keys[i] + 'T12:00'), title:i => new Date(keys[i] + 'T12:00').toLocaleDateString(I18N.loc, {weekday:'long', day:'numeric', month:'long'}),
    tip:i => [[Number.isFinite(dMean[i]) ? fmt(dMean[i]) : 'DNF', T('Mittel'), col('--series-1')], [Number.isFinite(dBest[i]) ? fmt(dBest[i]) : '–', T('Beste'), col('--series-2')], [String(days.get(keys[i]).length), 'Solves']]});
}
// Persönliches Layout: Kacheln und Diagramme verschieben, vergrößern, ausblenden (widgets.js)
const tiW = Widgets.init($('tiCharts'), 'timer', {stats:'xl', line:'xl', dist:'m', day:'m'}, $('tiCtrl'),
  {stats:T('Kennzahlen'), line:T('Verlauf'), dist:T('Verteilung'), day:T('Pro Tag')});
// Hell/Dunkel gewechselt: Diagramme mit den passenden Farben neu zeichnen
try{ matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => renderCharts()); }catch(_){}
$('tiRange').addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return; D.opts.range = +b.dataset.v; save(); renderCharts(); });
function renderAll(){ renderSessions(); renderStats(); renderList(); renderLast(); renderBld(); renderCharts(); tiW.refresh(); if(state === 'idle') setState('idle'); }

$('tiSession').addEventListener('change', e => { const ev = sess().event; D.cur = e.target.value; openIdx = -1; lastBld = null; save(); if(sess().event !== ev) newScr(); renderAll(); });
$('tiEvent').innerHTML = Puzzles.EVENTS.map(e => `<option value="${e.id}">${T(e.name)}</option>`).join('');
$('tiEvent').addEventListener('change', e => {
  // Zur (letzten) Session dieser Disziplin wechseln. Gibt es keine, bekommt eine leere Session die Disziplin, sonst eine neue –
  // so mischen sich z. B. 3x3- und 4x4-Zeiten nie in einer Session.
  const ev = e.target.value, cur = sess(), have = D.sessions.filter(x => x.event === ev).pop();
  if(have) D.cur = have.id;
  else if(!cur.solves.length){
    if(cur.name === Puzzles.name(cur.event) + ' 1') cur.name = Puzzles.name(ev) + ' 1';
    cur.event = ev;
  } else { const s = newSession(Puzzles.name(ev) + ' 1', ev); D.sessions.push(s); D.cur = s.id; }
  lastBld = null; bldOpen = false; openIdx = -1; save(); newScr(); renderAll();
});
$('optPar').value = D.opts.par || 'any';
$('optPar').addEventListener('change', () => { D.opts.par = $('optPar').value; save(); if(state === 'idle'){ lastBld = null; newScr(); } });
$('tiOptsBtn').addEventListener('click', () => {
  const o = $('tiOpts'); o.hidden = !o.hidden; $('tiOptsBtn').setAttribute('aria-expanded', String(!o.hidden));
});
[['optInsp','insp'],['optHide','hide'],['optFocus','focus']].forEach(([id,k]) => {
  const el = $(id); el.checked = !!D.opts[k];
  el.addEventListener('change', () => { D.opts[k] = el.checked; save(); setState(state); });
});
$('sessNew').addEventListener('click', () => {
  const name = prompt(T('Name der neuen Session:'), 'Session ' + (D.sessions.length + 1));
  if(!name) return;
  const s = newSession(name.slice(0, 40), sess().event); D.sessions.push(s); D.cur = s.id; save(); renderAll();
});
$('sessRename').addEventListener('click', () => {
  const name = prompt(T('Neuer Name:'), sess().name); if(!name) return;
  sess().name = name.slice(0, 40); save(); renderAll();
});
$('sessDel').addEventListener('click', () => {
  if(!confirm(T('Session „{0}“ mit {1} Zeiten löschen? Das kann nicht rückgängig gemacht werden.', sess().name, sess().solves.length))) return;
  D.sessions = D.sessions.filter(s => s.id !== D.cur);
  if(!D.sessions.length) D.sessions.push(newSession('Session 1'));
  D.cur = D.sessions[0].id; save(); renderAll();
});
$('sessExport').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(D, null, 1)], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'cube-zeiten-' + new Date().toISOString().slice(0,10) + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});
/* ---------- Import (csTimer oder eigener Export) und CSV-Export ---------- */
const CS_EV = [[/^333(oh)$/, '333oh'], [/^333(ni|bf|bld)/, '333bf'], [/^222/, '222'], [/^444/, '444'], [/^555/, '555'], [/^666/, '666'], [/^777/, '777'],
  [/^pyr/, 'pyram'], [/^skb|^skewb/, 'skewb'], [/^mgm|^minx/, 'minx']];
const csEvent = t => { t = String(t || '333'); const m = CS_EV.find(([re]) => re.test(t)); return m ? m[1] : '333'; };
function importTimes(text){
  let j; try{ j = JSON.parse(text); }catch(_){ throw new Error(T('Die Datei ist kein gültiges JSON.')); }
  const add = [];
  if(j && Array.isArray(j.sessions)){   // eigener Export (Exportieren)
    j.sessions.forEach(s => { if(s && Array.isArray(s.solves) && s.solves.length) add.push(newSessionFrom(s.name || 'Import', s.event || '333', s.solves.filter(x => x && Number.isFinite(x.t)).map(x => ({t:x.t, p:x.p === 2000 || x.p === -1 ? x.p : 0, s:String(x.s || ''), d:x.d || 0})))); });
  } else if(j && Object.keys(j).some(k => /^session\d+$/.test(k))){   // csTimer: session1 … = [[[strafe, ms], scramble, kommentar, sekunden], …]
    let meta = {}; try{ meta = JSON.parse((j.properties && j.properties.sessionData) || '{}'); }catch(_){}
    Object.keys(j).filter(k => /^session\d+$/.test(k)).sort((a, b) => a.slice(7) - b.slice(7)).forEach(k => {
      const n = k.slice(7), info = meta[n] || {}, rows = Array.isArray(j[k]) ? j[k] : [];
      const solves = rows.filter(r => Array.isArray(r) && Array.isArray(r[0]) && Number.isFinite(r[0][1])).map(r => ({
        t:Math.round(r[0][1]), p:r[0][0] === -1 ? -1 : r[0][0] === 2000 ? 2000 : 0, s:String(r[1] || ''), d:r[3] ? r[3] * 1000 : 0}));
      if(solves.length) add.push(newSessionFrom('csTimer: ' + (info.name || n), csEvent(info.opt && info.opt.scrType), solves));
    });
  } else throw new Error(T('Unbekanntes Format. Erwartet wird ein Export aus csTimer oder aus diesem Timer.'));
  if(!add.length) throw new Error(T('In der Datei sind keine Zeiten.'));
  return add;
}
function newSessionFrom(name, ev, solves){ const s = newSession(String(name).slice(0, 40), Puzzles.EVENTS.some(e => e.id === ev) ? ev : '333'); s.solves = solves; return s; }
$('sessImport').addEventListener('click', () => $('sessFile').click());
$('sessFile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if(!f) return;
  try{
    const add = importTimes(await f.text()), n = add.reduce((a, s) => a + s.solves.length, 0);
    if(!confirm(T('{0} Sessions mit {1} Zeiten importieren? Sie kommen als neue Sessions dazu, nichts wird überschrieben.', add.length, n))) return;
    D.sessions.push(...add); D.cur = add[0].id; openIdx = -1; save(); newScr(); renderAll();
  }catch(err){ alert(err.message); }
});
$('sessCsv').addEventListener('click', () => {
  const de = !I18N.en, sep = de ? ';' : ',', num = ms => ms === Infinity ? 'DNF' : (ms / 1000).toFixed(2).replace('.', de ? ',' : '.');
  const q = v => '"' + String(v).replace(/"/g, '""').replace(/\n/g, ' ') + '"';
  const head = [T('Nr.'), T('Zeit'), T('Strafe'), T('Ergebnis'), 'Scramble', T('Datum')].join(sep);
  const rows = sess().solves.map((x, i) => [i + 1, num(x.t), x.p === -1 ? 'DNF' : x.p === 2000 ? '+2' : '', num(val(x)), q(x.s), x.d ? new Date(x.d).toISOString() : ''].join(sep));
  const blob = new Blob(['\ufeff' + [head, ...rows].join('\r\n')], {type:'text/csv;charset=utf-8'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = 'cube-zeiten-' + sess().name.replace(/[^\w-]+/g, '_') + '-' + new Date().toISOString().slice(0, 10) + '.csv';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});
$('tiNewScr').addEventListener('click', () => { if(state === 'idle'){ lastBld = null; newScr(); } });
$('tiAnimScr').addEventListener('click', () => App.showScramble(scr));
$('tiSaveScr').addEventListener('click', () => App.saveScramble(scr));
document.addEventListener('schemechange', renderBld);

/* ---------- Smartcube (smartcube.js): Zeit startet beim ersten Zug nach dem Scramble, stoppt, wenn der Würfel gelöst ist ---------- */
const SM = {state:null, ready:false, moves:0, info:'', battery:null, name:''};
function smartBar(){
  const bar = $('tiSmartBar');
  bar.hidden = !SmartCube.connected();
  if(bar.hidden) return;
  const msg = !SM.state ? T('Warte auf den Zustand des Würfels …')
    : state === 'run' ? T('Läuft · Züge: {0}', SM.moves)
    : !is333() ? T('Smartcube geht nur mit 3x3-Disziplinen.')
    : SM.ready ? T('Scramble stimmt – der erste Zug startet die Zeit.')
    : Solver.isSolvedState(SM.state) ? T('Würfel ist gelöst. Dreh das Scramble oben.') : T('Dreh das Scramble oben, bis der Würfel passt.');
  bar.textContent = `${SM.name}${SM.battery !== null ? ' · ' + T('Akku {0} %', SM.battery) : ''} · ${msg}`;
}
function smartCheck(){
  SM.ready = !!SM.state && state === 'idle' && is333() && !Solver.isSolvedState(SM.state) && Solver.sameState(SM.state, Solver.fromMoves(scr.replace(/\s+/g, ' ')));
  if(SM.ready && D.opts.insp && !isBld()){ inspStart = performance.now(); setState('inspect'); loop(); }
  smartBar();
}
if(window.SmartCube){
  SmartCube.on('status', s => { $('smartInfo').textContent = s; });
  SmartCube.on('connect', c => { SM.name = c.name; $('smartBtn').textContent = T('Trennen'); $('smartReset').hidden = false; $('smartInfo').textContent = T('Verbunden: {0} ({1})', c.name, c.gen); smartBar(); });
  SmartCube.on('disconnect', () => { SM.state = null; SM.ready = false; $('smartBtn').textContent = T('Smartcube verbinden'); $('smartReset').hidden = true; $('smartInfo').textContent = T('Getrennt.'); smartBar(); });
  SmartCube.on('battery', b => { SM.battery = b; smartBar(); });
  SmartCube.on('facelets', f => { SM.state = f; smartCheck(); });
  SmartCube.on('move', mv => {
    if(!SM.state) return;
    SM.state = Solver.apply(SM.state, mv);
    if(!App.isTab('timer') || !is333()) return smartBar();
    if(state === 'run'){ SM.moves++; if(Solver.isSolvedState(SM.state)) stop(); smartBar(); return; }
    if(SM.ready || state === 'inspect'){   // erster Zug nach dem Scramble: Start
      SM.ready = false; SM.moves = 1; holdFromInsp = false; tStart = performance.now(); setState('run'); loop(); smartBar(); return;
    }
    smartCheck();
  });
  $('smartBtn').addEventListener('click', async () => {
    if(SmartCube.connected()){ SmartCube.disconnect(); return; }
    try{ await SmartCube.connect(); }catch(e){ if(e && e.name !== 'NotFoundError') $('smartInfo').textContent = T('Fehler: {0}', e.message || e); }
  });
  $('smartReset').addEventListener('click', () => { if(confirm(T('Den Würfel jetzt als gelöst setzen? Nur tun, wenn er wirklich gelöst ist.'))) SmartCube.resetSolved(); });
  if(!SmartCube.supported()) $('smartBtn').disabled = true, $('smartInfo').textContent = T('Dieser Browser kann kein Bluetooth (Safari auf iPad/iPhone). Nimm Chrome oder Edge am PC oder unter Android.');
}
// Sobald WCA-Scrambles gehen, das (noch aus Zufallszügen bestehende) Scramble ersetzen, solange nichts läuft
document.addEventListener('solverready', () => { if(state === 'idle' && is333() && !lastBld) newScr(); });

// Für Tests im Browser:
window.__timer = {avgOf, meanOf, fmt, rolling, importTimes, csEvent};

newScr();
renderAll();
})();
