/* Blind-Cubing: Buchstaben-Trainer (#pT). CSS-3D-Würfel und Würfelnetz, ohne Bibliotheken. */
(()=>{
const SPEFFZ = 'ABCDEFGHIJKLMNOPQRSTUVWX';
const FACES = [
  {id:'U', name:T('Oben'),   col:'W'},
  {id:'L', name:T('Links'),  col:'O'},
  {id:'F', name:T('Vorne'),  col:'G'},
  {id:'R', name:T('Rechts'), col:'R'},
  {id:'B', name:T('Hinten'), col:'B'},
  {id:'D', name:T('Unten'),  col:'Y'},
];
const CK = {'0,0':0,'0,2':1,'2,2':2,'2,0':3};
const EK = {'0,1':0,'1,2':1,'2,1':2,'1,0':3};
const NETPOS = {U:[1,2], L:[2,1], F:[2,2], R:[2,3], B:[2,4], D:[3,2]};
const VIEWS = [[-55,-35],[-22,62],[-22,-28],[-22,-62],[-22,155],[52,-30]];
const HOME = [-24,-34];
const TN = {c:T('Ecke'), e:T('Kante')};
const BUFFERS = {
  none:{label:T('Keinen'), c:[], e:[]},
  op:  {label:T('Old Pochmann (Ecke UBL, Kante UR)'), c:[0,4,17], e:[1,12]},
  m2:  {label:T('M2 + OP (Ecke UBL, Kante DF)'), c:[0,4,17], e:[20,10]},
  tri: {label:T('3-Style (Ecke UFR, Kante UF)'), c:[2,9,12], e:[2,8]},
};
const DEF = {cube:'solved', pieces:'both', mode:'name', view:'3d', buffer:'none', corners:SPEFFZ, edges:SPEFFZ, peek:false, faces:[true,true,true,true,true,true]};
const STORE = 'bld-letter-trainer-v1';

let S = Object.assign({}, DEF);
let stats = freshStats();
function freshStats(){ return {ok:0, bad:0, streak:0, best:0, times:[], err:{}, need:{}, seen:{}}; }   // seen: key -> letzte Abfrage (ms)
try{
  const j = JSON.parse(localStorage.getItem(STORE) || 'null');
  if(j && j.S) S = Object.assign({}, DEF, j.S);
  if(!Array.isArray(S.faces) || S.faces.length !== 6 || !S.faces.some(Boolean)) S.faces = [true,true,true,true,true,true];
  if(j && j.stats) stats = Object.assign(freshStats(), j.stats);
}catch(e){}
function save(){ try{ localStorage.setItem(STORE, JSON.stringify({S, stats})); }catch(e){} }

// Schema für Tracing, Timer und Anleitung
App.scheme = () => ({c:S.corners.toUpperCase(), e:S.edges.toUpperCase()});

const $ = id => document.getElementById(id);
const page = $('pT');
const stage=$('stage'), cube=$('cube'), net=$('net'), scene=$('scene');
const reg = {c:Array.from({length:24},()=>[]), e:Array.from({length:24},()=>[])};
const allSt = Array.from({length:54}, ()=>[]);   // Platz (faceIndex*9+row*3+col) -> Elemente in 3D und Netz
const COLCLS = {U:'W', L:'O', F:'G', R:'R', B:'B', D:'Y'};

/* Gemischter Würfel: mix[platz] = Sticker-ID dort (Cube-Modell, Weiß oben/Grün vorne), null = gelöst */
let mix = null, mixScr = '';   // mixScr: Scramble der aktuellen Frage (zum Ansehen)
const content = (t,i) => mix ? Cube.L2S[mix[Cube.SPL[t][i]]].i : i;   // welcher Sticker liegt auf Platz i
/* Modus „Einzelstein“ (S.mode 'piece'): nur der gefragte Stein (alle seine Sticker) und die Mittelsteine sind farbig, der Rest grau */
let solo = null;
function paint(){
  for(let loc=0;loc<54;loc++){
    const col = solo && !solo.has(loc) && loc % 9 !== 4 ? 'X' : COLCLS[Cube.LOC[mix ? mix[loc] : loc].face];
    allSt[loc].forEach(el => { el.classList.remove('W','O','G','R','B','Y','X'); el.classList.add(col); });
  }
}

function buildFace(fi){
  const f = FACES[fi];
  const d = document.createElement('div');
  d.className = 'face f' + f.id;
  for(let r=0;r<3;r++) for(let c=0;c<3;c++){
    const s = document.createElement('div');
    s.className = 'st ' + f.col;
    allSt[fi*9 + r*3 + c].push(s);
    const key = r + ',' + c;
    let t = null, k = null;
    if(key in CK){ t='c'; k=CK[key]; } else if(key in EK){ t='e'; k=EK[key]; }
    if(t){
      const i = fi*4 + k;
      s.dataset.t = t; s.dataset.i = i;
      reg[t][i].push(s);
      const lb = document.createElement('span'); lb.className = 'lbl'; s.appendChild(lb);
    }
    d.appendChild(s);
  }
  return d;
}
FACES.forEach((f,fi)=>{
  cube.appendChild(buildFace(fi));
  const nf = buildFace(fi);
  nf.style.gridRow = NETPOS[f.id][0]; nf.style.gridColumn = NETPOS[f.id][1];
  net.appendChild(nf);
});

const views = $('views');
FACES.forEach((f,fi)=>{
  const b = document.createElement('button'); b.type='button'; b.textContent=f.name;
  b.addEventListener('click', ()=>viewFace(fi, false));
  views.appendChild(b);
});

const scheme = t => (t==='c' ? S.corners : S.edges);
const letter = (t,i) => scheme(t)[i].toUpperCase();
const types = () => S.pieces==='both' ? ['c','e'] : [S.pieces];
const keyOf = (t,i) => t + ':' + i;

/* ---------- 3D view ---------- */
let rx = HOME[0], ry = HOME[1];
function applyView(anim){
  cube.style.transition = anim ? '' : 'none';
  cube.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;
}
function viewFace(fi, jitter){
  const [ax, ay] = VIEWS[fi];
  const jx = jitter ? (Math.random()*2-1)*6 : 0;
  const jy = jitter ? (Math.random()*2-1)*10 : 0;
  let ty = ay + jy;
  ty += 360 * Math.round((ry - ty) / 360);
  rx = ax + jx; ry = ty; applyView(true);
}
function viewHome(){
  let ty = HOME[1]; ty += 360 * Math.round((ry - ty) / 360);
  rx = HOME[0]; ry = ty; applyView(true);
}

let drag = null;
stage.addEventListener('pointerdown', e=>{
  if(e.target.closest('button')) return;
  drag = {x:e.clientX, y:e.clientY, rx, ry, moved:false, target:e.target.closest('.st')};
  try{ stage.setPointerCapture(e.pointerId); }catch(_){}
});
stage.addEventListener('pointermove', e=>{
  if(!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if(Math.abs(dx) + Math.abs(dy) > 7) drag.moved = true;
  if(drag.moved && S.view === '3d'){
    rx = Math.max(-89, Math.min(89, drag.rx - dy*0.5));
    ry = drag.ry + dx*0.5;
    applyView(false);
  }
});
stage.addEventListener('pointerup', ()=>{
  if(!drag) return;
  const d = drag; drag = null;
  if(!d.moved && d.target) onTap(d.target);
});
stage.addEventListener('pointercancel', ()=>{ drag = null; });

/* ---------- markers ---------- */
function clearMarks(){
  stage.querySelectorAll('.mk').forEach(m=>m.remove());
  stage.querySelectorAll('.ctrbad').forEach(m=>m.classList.remove('ctrbad'));
  $('keys').querySelectorAll('button').forEach(b=>b.classList.remove('ok','bad'));
}
function setMark(t,i,cls,text){
  reg[t][i].forEach(el=>{
    const old = el.querySelector('.mk'); if(old) old.remove();
    const m = document.createElement('div');
    m.className = 'mk ' + cls; m.textContent = text;
    el.appendChild(m);
  });
}

/* ---------- quiz ---------- */
let cur = null, busy = false, lastKey = null, timer = null;

/* Fragen: loc = markierter Platz, tgt = Sticker, der dort liegt (beim gelösten Würfel gleich).
   Buffer und Farbfilter gelten für den Sticker (tgt): Zum Buffer schießt man nie. */
function pool(){
  const out = [], buf = BUFFERS[S.buffer] || BUFFERS.none;
  for(const t of types()) for(let loc=0;loc<24;loc++){
    const tgt = content(t, loc);
    if(buf[t].includes(tgt)) continue;
    if(!S.faces[Math.floor(tgt/4)]) continue;
    out.push({t, loc, tgt});
  }
  return out;
}
function pick(){
  let p = pool();
  if(!p.length){ S.faces = [true,true,true,true,true,true]; p = pool(); }
  if(p.length > 1) p = p.filter(q => keyOf(q.t,q.tgt) !== lastKey);
  // Gewicht: Fehler (need) plus Wiederholen nach Plan – lange nicht gefragte Sticker kommen wieder öfter
  const w = p.map(q => 1 + Math.min(8, stats.need[keyOf(q.t,q.tgt)] || 0) + App.ageBonus(stats.seen[keyOf(q.t,q.tgt)]));
  let r = Math.random() * w.reduce((a,b)=>a+b, 0);
  for(let k=0;k<p.length;k++){ r -= w[k]; if(r <= 0) return p[k]; }
  return p[p.length-1];
}

function next(){
  clearTimeout(timer);
  clearMarks(); busy = false;
  if(S.cube === 'mixed'){ mixScr = Cube.randomScramble(); mix = Cube.normalize(Cube.apply(Cube.solved(), mixScr)); paint(); renderLabels(); }
  else if(mix){ mix = null; paint(); renderLabels(); }
  const q = pick();
  cur = {t:q.t, loc:q.loc, tgt:q.tgt, start:performance.now()};
  lastKey = keyOf(q.t, q.tgt);
  const pos = S.mode === 'piece' ? Cube.LOC[Cube.SPL[q.t][q.loc]].p.join() : null;
  const was = solo;
  solo = pos ? new Set(Cube.LOC.filter(L => L.p.join() === pos).map(L => L.i)) : null;
  if(solo || was) paint();
  const L = letter(q.t, q.tgt);
  if(S.mode !== 'find'){
    setMark(q.t, q.loc, 'q', '?');
    $('prompt').innerHTML = mix ? T('Welcher Buchstabe ist dieser Sticker? <b>{0}</b>', TN[q.t]) : T('Welcher Buchstabe? <b>{0}</b>', TN[q.t]);
    if(S.view === '3d') viewFace(Math.floor(q.loc/4), true);
  } else {
    $('prompt').innerHTML = mix ? T('Wo liegt der Sticker <b>{0} {1}</b>?', TN[q.t], L) : T('Tippe auf: <b>{0} {1}</b>', TN[q.t], L);
  }
}

function record(ok){
  const k = keyOf(cur.t, cur.tgt);
  stats.seen = stats.seen || {}; stats.seen[k] = Date.now();
  if(ok){
    stats.ok++; stats.streak++; stats.best = Math.max(stats.best, stats.streak);
    stats.times.push(Math.round(performance.now() - cur.start));
    if(stats.times.length > 30) stats.times.shift();
    if(stats.need[k]) stats.need[k] = Math.max(0, stats.need[k] - 1);
  } else {
    stats.bad++; stats.streak = 0;
    stats.err[k] = (stats.err[k] || 0) + 1;
    stats.need[k] = (stats.need[k] || 0) + 3;
  }
  save(); App.track('letters'); renderStats();
}

function answerLetter(ch){
  if(busy || !cur || S.mode === 'find') return;
  ch = ch.toUpperCase();
  const right = letter(cur.t, cur.tgt);
  const ok = ch === right;
  busy = true;
  record(ok);
  setMark(cur.t, cur.loc, ok ? 'ok' : 'bad', right);
  $('keys').querySelectorAll('button').forEach(b=>{
    if(b.dataset.l === ch) b.classList.add(ok ? 'ok' : 'bad');
    if(!ok && b.dataset.l === right) b.classList.add('ok');
  });
  if(!ok) $('prompt').innerHTML = T('Das ist <b>{0}</b> – nicht {1}', right, ch);
  timer = setTimeout(next, ok ? 500 : 1700);
}

function onTap(el){
  if(S.mode !== 'find' || busy || !cur) return;
  const t = el.dataset.t, i = el.dataset.i !== undefined ? +el.dataset.i : null;
  const target = letter(cur.t, cur.tgt);
  const ok = t === cur.t && letter(t, content(t, i)) === target;
  busy = true;
  record(ok);
  if(ok){
    setMark(t, i, 'ok', target);
    timer = setTimeout(next, 600);
  } else {
    if(t) setMark(t, i, 'bad', letter(t, content(t, i))); else el.classList.add('ctrbad');
    setMark(cur.t, cur.loc, 'ok', target);
    $('prompt').innerHTML = T('Grün markiert ist <b>{0} {1}</b>', TN[cur.t], target);
    if(S.view === '3d') viewFace(Math.floor(cur.loc/4), false);
    timer = setTimeout(()=>{ next(); if(S.view==='3d') viewHome(); }, 2200);
  }
}

App.onKeys('trainer', {down(e, typing){
  if(typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if(e.key.length === 1 && /\S/.test(e.key)){
    const ch = e.key.toUpperCase();
    if(currentLetters().includes(ch)) answerLetter(ch);
  }
}});

/* ---------- rendering ---------- */
function currentLetters(){
  const set = new Set();
  types().forEach(t => scheme(t).toUpperCase().split('').forEach(c => set.add(c)));
  return [...set].sort((a,b)=>a.localeCompare(b,'de'));
}
function renderKeys(){
  const k = $('keys'); k.innerHTML = '';
  k.style.display = S.mode !== 'find' ? '' : 'none';
  currentLetters().forEach(l=>{
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = l; b.dataset.l = l;
    b.addEventListener('click', ()=>answerLetter(l));
    k.appendChild(b);
  });
}
function renderLabels(){
  ['c','e'].forEach(t=>{
    for(let i=0;i<24;i++) reg[t][i].forEach(el=>{ el.querySelector('.lbl').textContent = letter(t, content(t,i)); });
  });
}
function renderStats(){
  $('sOk').textContent = stats.ok;
  $('sBad').textContent = stats.bad;
  $('sStreak').textContent = stats.streak;
  $('sBest').textContent = stats.best;
  const stale = App.staleCount(pool().map(q => stats.seen[keyOf(q.t, q.tgt)]));
  $('tCount').textContent = App.countLine('letters', T('Antworten'), stats.ok + stats.bad) + (stale ? T(' · {0} seit 3+ Tagen nicht geübt (kommen öfter)', stale) : '');
  const t = stats.times;
  $('sTime').textContent = t.length ? I18N.dec((t.reduce((a,b)=>a+b,0)/t.length/1000).toFixed(1)) + ' s' : '–';
  const weak = Object.entries(stats.err).sort((a,b)=>b[1]-a[1]).slice(0,8);
  if(!weak.length){ $('weak').innerHTML = ''; return; }
  $('weak').innerHTML = T('Häufigste Fehler (kommen öfter dran):') + '<div class="chips">' +
    weak.map(([k,n])=>{ const [t,i] = k.split(':'); return `<span class="chip">${TN[t]} ${letter(t,+i)} · ${n}×</span>`; }).join('') + '</div>';
}
function applySettings(){
  page.querySelectorAll('.seg').forEach(seg=>{
    seg.querySelectorAll('button').forEach(b=>b.classList.toggle('on', S[seg.dataset.k] === b.dataset.v));
  });
  scene.style.display = S.view === '3d' ? '' : 'none';
  views.style.display = S.view === '3d' ? '' : 'none';
  net.style.display   = S.view === 'net' ? '' : 'none';
  stage.classList.toggle('find', S.mode === 'find');
  stage.classList.toggle('sa-c', S.peek && types().includes('c'));
  stage.classList.toggle('sa-e', S.peek && types().includes('e'));
  $('peek').classList.toggle('on', S.peek);
  $('mixAnim').hidden = S.cube !== 'mixed';
  $('hint').textContent = T('Weiß oben · Grün vorne') + (S.cube === 'mixed' ? T(' · gemischt') : '') + (S.view === '3d' ? T(' · ziehen zum Drehen') : '');
  page.querySelector('.mixnote').hidden = S.cube !== 'mixed';
  page.querySelector('.sub').textContent = S.cube === 'mixed'
    ? T('Gemischter Würfel: Welcher Buchstabe gehört zum markierten Sticker?')
    : T('Welcher Buchstabe gehört zur markierten Stelle?');
  $('buffer').value = S.buffer;
  [...colWrap.children].forEach((b,fi)=>{ b.classList.toggle('on', !!S.faces[fi]); b.setAttribute('aria-pressed', !!S.faces[fi]); });
  $('schC').value = S.corners; $('schE').value = S.edges;
  renderLabels(); renderKeys(); renderStats();
}
$('mixAnim').addEventListener('click', () => { if(mixScr) App.showScramble(mixScr, {title:T('Scramble dieser Frage')}); });
const schemeChanged = () => document.dispatchEvent(new CustomEvent('schemechange'));

/* ---------- settings ---------- */
page.querySelectorAll('.seg').forEach(seg=>{
  seg.addEventListener('click', e=>{
    const b = e.target.closest('button'); if(!b) return;
    S[seg.dataset.k] = b.dataset.v; save(); applySettings();
    if(S.view === '3d' && S.mode === 'find') viewHome();
    next();
  });
});
const colWrap = $('colors');
FACES.forEach((f,fi)=>{
  const b = document.createElement('button');
  b.type = 'button'; b.className = f.col; b.title = f.name;
  b.style.background = `var(--c${f.col})`;
  b.setAttribute('aria-label', f.name);
  b.addEventListener('click', ()=>{
    if(S.faces[fi] && S.faces.filter(Boolean).length === 1) return;
    S.faces[fi] = !S.faces[fi]; save(); applySettings(); next();
  });
  colWrap.appendChild(b);
});
const bufSel = $('buffer');
Object.entries(BUFFERS).forEach(([k,v])=>{ const o=document.createElement('option'); o.value=k; o.textContent=v.label; bufSel.appendChild(o); });
bufSel.addEventListener('change', ()=>{ S.buffer = bufSel.value; save(); next(); });

function schemaInput(inp, msg, prop){
  inp.addEventListener('input', ()=>{
    const v = inp.value.replace(/\s+/g,'').toUpperCase();
    if(v.length === 24){
      S[prop] = v; msg.textContent = ''; save();
      renderLabels(); renderKeys(); renderStats(); next(); schemeChanged();
    } else {
      msg.textContent = T('{0}/24 Zeichen', v.length);
    }
  });
}
schemaInput($('schC'), $('msgC'), 'corners');
schemaInput($('schE'), $('msgE'), 'edges');
$('resetSchema').addEventListener('click', ()=>{
  S.corners = SPEFFZ; S.edges = SPEFFZ; $('msgC').textContent=''; $('msgE').textContent='';
  save(); applySettings(); next(); schemeChanged();
});
$('resetStats').addEventListener('click', ()=>{ stats = freshStats(); save(); renderStats(); });
$('peek').addEventListener('click', ()=>{ S.peek = !S.peek; save(); applySettings(); });

applySettings();
applyView(false);
next();
})();
