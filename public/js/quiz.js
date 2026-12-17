/* Blind-Cubing: Tracing-Training (#pC, früher „Zyklus-Quiz“; Datei heißt weiter quiz.js)
   Gemischter Würfel in CSS-3D (drehbar). Die Buchstaben werden Schritt für Schritt verfolgt:
   - Sticker auf dem aktuellen Platz gehört an Platz h -> Buchstabe h, weiter bei h.
   - Sticker gehört zum Buffer-Stein -> "Buffer erreicht", kein Buchstabe.
   - Danach: Zyklus-Bruch zu einem beliebigen ungelösten Stein oder "Fertig".
   - Im Bruch endet der Zyklus mit dem Buchstaben, der wieder auf den Bruch-Stein trifft – der wird geschrieben.
   Dieselbe Logik wie Cube.trace, nur mit freier Wahl beim Bruch. */
(()=>{
const STORE = 'bld-cycquiz-v1';
const $ = id => document.getElementById(id);
const FACE_IDS = ['U','L','F','R','B','D'];
const FACE_NAME = {U:'Oben', L:'Links', F:'Vorne', R:'Rechts', B:'Hinten', D:'Unten'};
const COLCLS = {U:'W', L:'O', F:'G', R:'R', B:'B', D:'Y'};
const VIEWS = [[-55,-35],[-22,62],[-22,-28],[-22,-62],[-22,155],[52,-30]];
const HOME = [-24,-34];
const TN = {e:'Kante', c:'Ecke'};

let O = {type:'e', buffer:'op', help:true, needBreak:true, src:'rnd', peek:false, easy:false, explain:true, rounds:0, perfect:0, streak:0};
try{ const j = JSON.parse(localStorage.getItem(STORE) || 'null'); if(j) O = Object.assign(O, j); }catch(_){}
/* Statistik je Steinart: n = Runden, clean = perfekt (ohne Fehler, Tipp, Easy), best = schnellste perfekte Runde (ms),
   times = letzte perfekte Zeiten, last = Zeitpunkt der letzten Runde. Alte Gesamtzähler (rounds/perfect) zählen als Kanten. */
const freshSt = () => ({n:0, clean:0, best:null, times:[], last:null});
if(!O.st) O.st = {e:Object.assign(freshSt(), {n:O.rounds || 0, clean:O.perfect || 0}), c:freshSt()};
if(!O.st.b) O.st.b = freshSt();   // b = Kanten und Ecken in einem Durchgang
const save = () => { try{ localStorage.setItem(STORE, JSON.stringify(O)); }catch(_){} };

/* ---------- 3D-Würfel (CSS) ---------- */
const stage = $('cqStage'), cube = $('cqCube');
const allSt = Array.from({length:54}, () => null);
FACE_IDS.forEach((f, fi) => {
  const d = document.createElement('div'); d.className = 'face f' + f;
  for(let r=0;r<3;r++) for(let c=0;c<3;c++){
    const s = document.createElement('div'); s.className = 'st';
    const lb = document.createElement('span'); lb.className = 'lbl'; s.appendChild(lb);
    const loc = fi*9 + r*3 + c; s.dataset.loc = loc; allSt[loc] = s;
    d.appendChild(s);
  }
  cube.appendChild(d);
});
FACE_IDS.forEach((f, fi) => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = FACE_NAME[f];
  b.addEventListener('click', () => viewFace(fi)); $('cqViews').appendChild(b);
});
let rx = HOME[0], ry = HOME[1];
const applyView = anim => { cube.style.transition = anim ? '' : 'none'; cube.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`; };
function viewFace(fi){
  const [ax, ay] = VIEWS[fi]; let ty = ay; ty += 360 * Math.round((ry - ty) / 360);
  rx = ax; ry = ty; applyView(true);
}
/* Kamera auf einen ganzen Stein: schräg auf seine Ecke/Kante, damit alle Farben des Steins (2 bzw. 3) zu sehen sind,
   leicht zur markierten Seite geneigt. i = Sticker-Index der Steinart Q.t.
   Mathe: Blickrichtung d (Modell: y oben, z vorne) -> CSS (y unten). Der Würfel hat transform rotateX(rx) rotateY(ry),
   also erst rotateY (d.x auf 0), dann rotateX (d.y auf 0); danach zeigt d genau zum Betrachter. */
function viewPiece(i){
  const L = Cube.LOC[Cube.SPL[Q.t][i]], BIAS = [0.3, 0.35, 0.3];   // fehlende Achse: leicht von rechts/oben/vorne
  const d = L.p.map((v, k) => v + 0.4 * L.n[k] + (v === 0 ? BIAS[k] : 0));
  const x = d[0], y = -d[1], z = d[2], r = Math.hypot(x, z);
  const ty0 = Math.atan2(-x, z) * 180 / Math.PI, tx = Math.atan2(y, r) * 180 / Math.PI;
  let ty = ty0 + 360 * Math.round((ry - ty0) / 360);
  rx = Math.max(-80, Math.min(80, tx)); ry = ty; applyView(true);
}
let drag = null;
stage.addEventListener('pointerdown', e => { if(e.target.closest('button')) return; drag = {x:e.clientX, y:e.clientY, rx, ry}; try{ stage.setPointerCapture(e.pointerId); }catch(_){} });
stage.addEventListener('pointermove', e => {
  if(!drag) return;
  rx = Math.max(-89, Math.min(89, drag.rx - (e.clientY - drag.y)*0.5));
  ry = drag.ry + (e.clientX - drag.x)*0.5; applyView(false);
});
const endDrag = () => { drag = null; };
stage.addEventListener('pointerup', endDrag); stage.addEventListener('pointercancel', endDrag);

/* ---------- Quiz-Zustand ---------- */
let Q = null;   // {scr, s, t, buf, bp, pos, mode, visited, breakPid, written:[{i,brk,err}], errors, t0, hist}
const sc = () => App.scheme();
const letter = (t, i) => sc()[t][i];
/* scr = Scramble. Bei O.type 'both' läuft eine Runde in zwei Teilen: erst Kanten, dann Ecken (partT = 'c', carry =
   Zeit, Fehler, Tipps und das fertige Kanten-Memo aus Teil 1). */
function setup(scr, partT, carry){
  const both = O.type === 'both';
  const t = partT || (both ? 'e' : O.type), buf = Cube.MEMO_BUFFERS[O.buffer][t];
  const s = Cube.normalize(Cube.apply(Cube.solved(), scr));
  const content = i => Cube.L2S[s[Cube.SPL[t][i]]].i;
  const pid = i => Cube.PID[t][i];
  const bp = pid(buf);
  const visited = new Set([bp]), solved = new Set();
  Cube.PIECES[t].forEach((st, p) => { if(p !== bp && st.every(i => content(i) === i)){ visited.add(p); solved.add(p); } });
  Q = {scr, s, t, buf, bp, content, pid, visited, solved, easyUsed:!!O.easy || !!(carry && carry.easyUsed), pos:buf, mode:'trace', breakPid:null,
       written:[], errors:carry ? carry.errors : 0, t0:carry ? carry.t0 : performance.now(), done:false,
       tip:0, hints:carry ? carry.hints : 0, marks:[], tipHtml:'', why:'', both, prev:carry ? carry.prev : [], prevEz:carry ? carry.prevEz : null};
  Q.mode = pid(content(buf)) === bp ? 'bufclosed' : 'trace';
  $('cqScr').textContent = scr;
  paint(); render(); if(!carry) feedback('');
  if(O.help) viewPiece(Q.pos);
}
const remaining = () => Cube.PIECES[Q.t].map((st, p) => p).filter(p => !Q.visited.has(p));
function newScramble(){
  let scr = null;
  if(O.src !== 'rnd'){
    const it = (App.savedScrambles ? App.savedScrambles() : []).find(x => x.id === O.src);
    if(it) scr = Cube.join(Cube.parse(it.scr).out);
  }
  if(!scr){
    for(let k=0;k<200;k++){
      scr = Cube.randomScramble();
      const m = Cube.memo(scr, null, O.buffer);
      const brk = O.type === 'both' ? m.edges.breaks.length + m.corners.breaks.length : (O.type === 'e' ? m.edges : m.corners).breaks.length;
      if(!O.needBreak || brk) break;
    }
  }
  $('cqScr').textContent = scr;
  setup(scr);
}

/* ---------- Antworten ---------- */
function feedback(html, kind){
  const fb = $('cqFb'); fb.innerHTML = html; fb.className = 'cq-feedback' + (kind ? ' ' + kind : '');
}
const nameOf = i => { // Platzname wie "UB" für eine Position
  const loc = Cube.SPL[Q.t][i], own = Cube.LOC[loc].face;
  const others = Cube.PIECES[Q.t][Q.pid(i)].map(j => Cube.LOC[Cube.SPL[Q.t][j]].face).filter(f => f !== own);
  return own + others.join('');
};
/* ---------- Erklärungen und Tipps ---------- */
const COLN = {U:'Weiß', D:'Gelb', F:'Grün', B:'Blau', R:'Rot', L:'Orange'};
const SIDE = {U:'oben', D:'unten', F:'vorne', B:'hinten', R:'rechts', L:'links'};
const ORD = 'UDFBRL', byOrd = (a,b) => ORD.indexOf(a) - ORD.indexOf(b);
const chip = f => `<span class="col" style="background:${Cube.COLOR[f]}"></span>${COLN[f]}`;
const locOf = i => Cube.SPL[Q.t][i];
const pieceIdx = i => Cube.PIECES[Q.t][Q.pid(i)];
const stoneName = i => pieceIdx(i).map(j => Cube.LOC[locOf(j)].face).sort(byOrd).map(f => SIDE[f]).join('-');
const place = i => `Seite <b>${SIDE[Cube.LOC[locOf(i)].face]}</b> am Stein ${stoneName(i)}`;
/* Farben am Platz i: eigene Farbe (= Heimatseite des Stickers) und die übrigen Farben desselben Steins */
function colorsAt(i){
  const own = Cube.LOC[locOf(Q.content(i))].face;
  const others = pieceIdx(i).filter(j => j !== i).map(j => Cube.LOC[locOf(Q.content(j))].face);
  return {own, others};
}
/* Warum gehört auf Platz i der Buchstabe X? */
function reason(i){
  const h = Q.content(i), {own, others} = colorsAt(i);
  const dest = stoneName(h);
  let extra = '';
  if(Q.pid(h) === Q.bp) extra = ' – das ist der <b>Buffer-Stein</b>: Zyklus zu, dafür wird kein Buchstabe geschrieben';
  else if(Q.mode === 'break' && Q.pid(h) === Q.breakPid) extra = ' – das ist wieder dein <b>Bruch-Stein</b>: letzter Buchstabe dieses Zyklus, wird geschrieben';
  return `Auf der ${place(i)} siehst du ${chip(own)}, der Stein hat außerdem ${others.map(chip).join(' und ')}. ` +
    `Er gehört also an den Stein <b>${dest}</b>, und ${COLN[own]} zeigt dort nach <b>${SIDE[own]}</b> → <b>${letter(Q.t, h)}</b>${extra}.`;
}
function setWhy(html){ Q.why = html; }
const suggestion = () => { const rem = remaining(); return rem.length ? Cube.PIECES[Q.t][rem[0]][0] : null; };
function onTip(){
  if(!Q || Q.done) return;
  Q.tip = Math.min(3, (Q.tip || 0) + 1); Q.hints = (Q.hints || 0) + 1;
  const lv = Q.tip; let html = '', marks = [];
  if(Q.mode === 'trace' || Q.mode === 'break'){
    const h = Q.content(Q.pos), {own, others} = colorsAt(Q.pos);
    const closing = Q.mode === 'break' && Q.pid(h) === Q.breakPid;
    if(lv >= 1) html += `<p>Schau auf die ${place(Q.pos)} (markiert mit ?). Welche Farbe hat der Sticker dort – und welche Farben hat derselbe Stein noch?</p>`;
    if(lv >= 2){
      html += `<p>Dort ist ${chip(own)}, der Stein hat außerdem ${others.map(chip).join(' und ')}. Such den Stein <b>${stoneName(h)}</b> – das Ziel ist seine Seite <b>${SIDE[own]}</b> (grün markiert).` +
        (closing ? ' Achtung: Das ist wieder dein Bruch-Stein – also der letzte Buchstabe des Zyklus.' : '') + '</p>';
      marks.push({loc: locOf(h), cls:'dest', text: lv >= 3 ? letter(Q.t, h) : '!'});
    }
    if(lv >= 3) html += `<p>Der nächste Buchstabe ist <b>${letter(Q.t, h)}</b>.</p>`;
    viewPiece(lv >= 2 ? h : Q.pos);
  } else if(Q.mode === 'bufclosed'){
    const {own, others} = colorsAt(Q.pos);
    if(lv >= 1) html += `<p>Schau auf die ${place(Q.pos)} (markiert mit ?). Zu welchem Stein gehören diese Farben?</p>`;
    if(lv >= 2) html += `<p>${chip(own)} mit ${others.map(chip).join(' und ')} – das ist der <b>Buffer-Stein</b> (${stoneName(Q.buf)})! Der erste Zyklus ist zu, dafür schreibst du <b>keinen</b> Buchstaben.</p>`;
    const sg = suggestion();
    if(lv >= 3) html += sg === null ? '<p>Es ist kein Stein mehr übrig: Drück „Fertig“.</p>'
      : `<p>Jetzt ein Zyklus-Bruch zu einem ungelösten Stein, zum Beispiel <b>${letter(Q.t, sg)}</b> (${place(sg)}).</p>`;
    if(lv >= 3 && sg !== null){ marks.push({loc: locOf(sg), cls:'hint', text: letter(Q.t, sg)}); viewPiece(sg); }
    else viewPiece(Q.pos);
  } else if(Q.mode === 'choose'){
    const rem = remaining();
    if(!rem.length) html = '<p>Alle Steine sind erledigt – drück „Fertig“.</p>';
    else {
      if(lv >= 1) html += '<p>Welche Steine waren noch nicht dran und liegen nicht richtig? Dreh den Würfel und such sie. Richtig liegende Steine lässt du aus.</p>';
      if(lv >= 2){
        html += `<p>Noch offen: ${rem.map(p => '<b>' + stoneName(Cube.PIECES[Q.t][p][0]) + '</b>').join(', ')} (orange markiert). Nimm einen davon und notiere den Buchstaben eines seiner Sticker.</p>`;
        rem.forEach(p => { const i = Cube.PIECES[Q.t][p][0]; marks.push({loc: locOf(i), cls:'hint', text: lv >= 3 && i === suggestion() ? letter(Q.t, i) : '•'}); });
      }
      if(lv >= 3) html += `<p>Zum Beispiel: Bruch zu <b>${letter(Q.t, suggestion())}</b> (${place(suggestion())}).</p>`;
      viewPiece(Cube.PIECES[Q.t][rem[0]][0]);
    }
  }
  Q.tipHtml = '<div class="h">Tipp ' + lv + ' von 3</div>' + html;
  Q.marks = marks;
  render();
}
/* Tipps gelten nur für den aktuellen Schritt */
function stepKey(){ return Q ? Q.mode + '|' + Q.pos + '|' + Q.written.length : ''; }
function guarded(fn){
  return (...a) => {
    if(!Q || Q.done) return;
    const k = stepKey(); fn(...a);
    if(stepKey() !== k || Q.done){ Q.tip = 0; Q.marks = []; Q.tipHtml = ''; render(); }
  };
}

function writeLetter(i, extra){
  Q.written.push({i, ...extra});
  Q.visited.add(Q.pid(i));
}
function afterTraceStep(i){
  // i wurde geschrieben; im Bruch: trifft er wieder auf den Bruch-Stein, ist der Zyklus zu
  if(Q.mode === 'break' && Q.pid(i) === Q.breakPid){ Q.written[Q.written.length - 1].end = true; Q.mode = 'choose'; return 'closed'; }
  Q.pos = i;
  if(Q.mode === 'trace' && Q.pid(Q.content(i)) === Q.bp) Q.mode = 'bufclosed';
  return 'next';
}
function onLetter(L){
  if(!Q || Q.done) return;
  const i = sc()[Q.t].indexOf(L);
  if(i < 0) return;
  if(Q.mode === 'trace' || Q.mode === 'break'){
    const want = Q.content(Q.pos);
    setWhy(reason(Q.pos));
    if(letter(Q.t, i) === letter(Q.t, want)){
      writeLetter(want, {});
      const r = afterTraceStep(want);
      if(r === 'closed'){
        const startL = letter(Q.t, Q.breakStart), turned = startL !== letter(Q.t, want);
        const how = Q.breakStart === Q.written[Q.written.length - 2].i && turned
          ? `<b>${startL}</b> und <b>${L}</b> sind derselbe Stein – er liegt am richtigen Platz, ist aber ${Q.t === 'e' ? 'gekippt' : 'verdreht'}`
          : turned ? `wieder beim Bruch-Stein <b>${startL}</b>, nur ${Q.t === 'e' ? 'gekippt' : 'gedreht'} – darum ein anderer Buchstabe derselben ${TN[Q.t]}`
          : `wieder beim Bruch-Stein <b>${startL}</b>`;
        feedback(`✓ <b>${L}</b> – ${how}. Zyklus zu, der letzte Buchstabe wird geschrieben. Weiter mit einem neuen Bruch oder „Fertig“.`, 'ok');
      } else feedback(`✓ <b>${L}</b>`, 'ok');
    } else {
      Q.errors++;
      const closing = Q.mode === 'break' && Q.pid(want) === Q.breakPid;
      feedback(`✗ Nicht ${L}. Der Sticker auf <b>${nameOf(Q.pos)}</b> gehört nach <b>${letter(Q.t, want)}</b>` +
        (closing ? ' – das ist wieder dein Bruch-Stein, also der letzte Buchstabe dieses Zyklus.' : '.'), 'bad');
      writeLetter(want, {err:true});
      afterTraceStep(want);
    }
  } else if(Q.mode === 'bufclosed'){
    const p = Q.pid(i);
    if(p !== Q.bp && !Q.visited.has(p)){
      // wie im Video: Buffer erreicht und direkt zum Bruch-Stein – kein extra Knopf nötig
      setWhy(reason(Q.pos) + `<br>Dann <b>Zyklus-Bruch</b> zu <b>${L}</b> (${place(i)}): Dieser Stein war noch nicht dran. Sein Buchstabe wird notiert, und du verfolgst von dort weiter.`);
      writeLetter(i, {brk:true}); Q.breakPid = p; Q.breakStart = i; Q.pos = i; Q.mode = 'break';
      feedback(`✓ Buffer erreicht (kein Buchstabe) – und direkt Zyklus-Bruch zu <b>${L}</b>. Verfolge weiter, bis du wieder bei diesem Stein ankommst.`, 'ok');
    } else {
      Q.errors++;
      feedback(p === Q.bp
        ? `✗ Der Sticker auf <b>${nameOf(Q.pos)}</b> gehört zum <b>Buffer-Stein</b>. Im ersten Zyklus schreibst du den Buffer-Buchstaben nicht – der Zyklus ist zu. Weiter mit einem Bruch zu einem ungelösten Stein (oder „Buffer erreicht“ drücken).`
        : `✗ Der Sticker auf <b>${nameOf(Q.pos)}</b> gehört zum <b>Buffer-Stein</b>: Der Zyklus ist zu. <b>${L}</b> gehört zu einem Stein, der schon richtig liegt oder erledigt ist – wähle einen ungelösten Stein für den Bruch.`, 'bad');
    }
  } else if(Q.mode === 'choose'){
    const p = Q.pid(i), rem = remaining();
    if(!rem.length){ Q.errors++; feedback('✗ Es ist kein Stein mehr übrig. Drück „Fertig“.', 'bad'); }
    else if(p === Q.bp){ Q.errors++; feedback('✗ Den Buffer-Stein nimmst du nie für einen Zyklus-Bruch.', 'bad'); }
    else if(Q.visited.has(p)){ Q.errors++; feedback(`✗ <b>${L}</b> gehört zu einem Stein, der schon richtig liegt oder erledigt ist. Wähle einen ungelösten Stein.`, 'bad'); }
    else {
      setWhy(`<b>Zyklus-Bruch</b> zu <b>${L}</b> (${place(i)}): Dieser Stein war noch nicht dran und liegt falsch. Sein Buchstabe wird notiert – als hättest du dorthin verfolgt. Jetzt schaust du, welcher Sticker auf diesem Platz liegt.`);
      writeLetter(i, {brk:true}); Q.breakPid = p; Q.breakStart = i; Q.pos = i; Q.mode = 'break';
      feedback(`✓ Zyklus-Bruch zu <b>${L}</b>. Jetzt weiter verfolgen, bis du wieder bei diesem Stein ankommst.`, 'ok');
    }
  }
  render();
}
function onBuffer(){
  if(!Q || Q.done) return;
  if(Q.mode === 'bufclosed'){
    setWhy(reason(Q.pos));
    Q.mode = 'choose';
    const rest = remaining().length ? 'Es sind noch Steine falsch: Wähle einen für den Zyklus-Bruch – bei dem schreibst du am Ende den letzten Buchstaben.' : 'Alle Steine sind erledigt.';
    feedback(Q.written.length
      ? '✓ Buffer erreicht – kein Buchstabe. ' + rest
      : `✓ Richtig: Der Buffer-Stein liegt schon im Buffer (${letter(Q.t, Q.content(Q.buf)) === letter(Q.t, Q.buf) ? 'gelöst' : 'gedreht'}). Der erste Zyklus ist leer, du startest direkt mit einem Zyklus-Bruch. ` + (remaining().length ? '' : rest), 'ok');
  } else {
    Q.errors++;
    if(Q.mode === 'break' && Q.pid(Q.content(Q.pos)) === Q.breakPid)
      feedback(`✗ Du bist wieder beim <b>Bruch-Stein</b>, nicht beim Buffer. Beim Zyklus-Bruch schreibst du den letzten Buchstaben <b>immer</b>.`, 'bad');
    else if(Q.mode === 'choose')
      feedback('✗ Der Zyklus ist schon zu. Wähle einen Bruch-Stein oder drück „Fertig“.', 'bad');
    else
      feedback(`✗ Noch nicht: Der Sticker auf <b>${nameOf(Q.pos)}</b> gehört nicht zum Buffer-Stein.`, 'bad');
  }
  render();
}
function onDone(){
  if(!Q || Q.done) return;
  if((Q.mode === 'choose' || Q.mode === 'bufclosed') && !remaining().length){
    if(Q.both && Q.t === 'e'){
      const n = Q.written.length, prevEz = {};
      Cube.PIECES.e.forEach((st, p) => { const z = pieceState(p); st.forEach(i => { prevEz[Cube.SPL.e[i]] = z === 'open' ? 'done' : z; }); });
      setup(Q.scr, 'c', {prev:[{t:'e', written:Q.written}], t0:Q.t0, errors:Q.errors, hints:Q.hints, easyUsed:Q.easyUsed, prevEz});
      feedback(`✓ Kanten fertig: ${n} Buchstaben, Parität ${n % 2 ? '<b>ja</b>' : 'nein'}. Jetzt die <b>Ecken</b> am selben Würfel – Buffer ${stoneName(Q.buf)}.`, 'ok');
      return;
    }
    Q.done = true; finish();
  } else {
    Q.errors++;
    if(Q.mode === 'choose' || Q.mode === 'bufclosed') feedback(`✗ Es sind noch ${remaining().length} Steine falsch. Wähle einen für den nächsten Zyklus-Bruch.`, 'bad');
    else feedback('✗ Der Zyklus läuft noch.', 'bad');
    render();
  }
}
function finish(){
  const secs = (performance.now() - Q.t0) / 1000;
  const hints = Q.hints || 0, clean = !Q.errors && !hints && !Q.easyUsed;
  O.rounds++; if(clean){ O.perfect++; O.streak++; } else O.streak = 0;
  const st = O.st[Q.both ? 'b' : Q.t], ms = Math.round(secs * 1000);
  const record = clean && (st.best === null || ms < st.best), prevBest = st.best;
  st.n++; st.last = Date.now();
  if(clean){ st.clean++; st.times.push(ms); if(st.times.length > 50) st.times.shift(); if(record) st.best = ms; }
  save(); App.track('tracing');
  const calc = Cube.memo(Q.scr, sc(), O.buffer);
  const parts = [...Q.prev, {t:Q.t, written:Q.written}];
  const nE = parts.filter(p => p.t === 'e').reduce((a, p) => a + p.written.length, 0);
  const other = parts.filter(p => { const want = (p.t === 'e' ? calc.edges : calc.corners).letters.join('');
    return p.written.map(w => letter(p.t, w.i)).join('') !== want; })
    .map(p => `${p.t === 'e' ? 'Kanten' : 'Ecken'} ${Cube.pairs((p.t === 'e' ? calc.edges : calc.corners).letters).join(' ')}`);
  const count = Q.both ? `Kanten ${nE} · Ecken ${Q.written.length} Buchstaben` : `${Q.written.length} Buchstaben`;
  const parity = Q.both || Q.t === 'e' ? ` · Parität: ${nE % 2 ? 'ja' : 'nein'}` : '';
  const head = clean ? 'Perfekt, ohne Fehler und ohne Tipp!'
    : 'Geschafft' + (Q.errors ? ` – ${Q.errors} Fehler` : ' – ohne Fehler') + (hints ? `, ${hints} Tipp${hints > 1 ? 's' : ''}` : '') + (Q.easyUsed ? ', mit Easy-Modus' : '');
  const rec = record ? ` <span class="cq-rec">🏆 Neue Bestzeit${prevBest !== null ? ` (vorher ${App.fmtSec(prevBest)} s)` : ''}!</span>`
    : !clean && Q.errors === 0 ? '<br><span class="small">Für die Bestzeit zählen nur perfekte Runden (ohne Tipp und ohne Easy).</span>' : '';
  feedback(`<b>${head}</b>${rec} ` +
    `${App.fmtSec(secs*1000)} s · ${count}${parity}` +
    (other.length ? `<br><span class="small">Die App hätte die Brüche anders gewählt (${other.join(' · ')}) – deine Folge ist genauso gültig.</span>` : ''), 'ok');
  render();
}

/* ---------- Darstellung ---------- */
function paint(){
  for(let loc=0;loc<54;loc++){
    const el = allSt[loc];
    el.className = 'st ' + COLCLS[Cube.LOC[Q.s[loc]].face];
    const sp = Cube.L2S[loc];
    // Spicken: Buchstabe des Stickers, der hier liegt (nur für die gewählte Steinart)
    el.querySelector('.lbl').textContent = sp && sp.t === Q.t ? letter(Q.t, Cube.L2S[Q.s[loc]].i) : '';
    if(sp && sp.t === Q.t) el.dataset.t = Q.t; else delete el.dataset.t;
  }
}
function render(){
  if(!Q) return;
  // Markierung
  stage.querySelectorAll('.mk').forEach(m => m.remove());
  const mark = (loc, cls, text) => { const m = document.createElement('div'); m.className = 'mk' + (cls ? ' ' + cls : ''); m.textContent = text; allSt[loc].appendChild(m); };
  if((O.help || Q.tip) && !Q.done && Q.mode !== 'choose') mark(Cube.SPL[Q.t][Q.pos], '', '?');
  (Q.marks || []).forEach(m => mark(m.loc, m.cls, m.text));
  // Tipp oder Begründung
  const why = $('cqWhy');
  if(Q.tipHtml){ why.innerHTML = Q.tipHtml; why.hidden = false; }
  else if(O.explain && Q.why){ why.innerHTML = '<div class="h">Warum?</div>' + Q.why; why.hidden = false; }
  else why.hidden = true;
  $('cqTip').disabled = Q.done;
  $('cqTipLvl').textContent = Q.tip >= 3 ? 'alle Tipps gezeigt' : `Stufe ${(Q.tip || 0) + 1} von 3 · Taste ?`;
  stage.classList.toggle('sa-c', !!O.peek && Q.t === 'c');
  stage.classList.toggle('sa-e', !!O.peek && Q.t === 'e');
  $('cqPeek').classList.toggle('on', !!O.peek);
  renderEasy();
  // Aufgabe
  let p;
  if(Q.done) p = 'Fertig! Neues Scramble mit dem Pfeil oben.';
  else if(Q.mode === 'choose') p = 'Zyklus zu. <b>Zyklus-Bruch</b> (Buchstabe eines ungelösten Steins) oder <b>Fertig</b>?';
  else p = `${TN[Q.t]}: Welcher Buchstabe kommt als Nächstes?` + (O.help ? ' Schau auf den markierten Sticker.' : '');
  if(Q.both && !Q.done) p = `<span class="cq-phase">Teil ${Q.t === 'e' ? '1/2 · Kanten' : '2/2 · Ecken'}</span> ` + p;
  $('cqPrompt').innerHTML = p;
  // bisheriges Memo
  const parts = [];
  Q.written.forEach((w, k) => {
    parts.push(ltHTML(w) + (k % 2 ? ' ' : ''));
  });
  const lbl = Q.both ? (Q.t === 'e' ? 'Kanten' : 'Ecken') : 'Memo';
  const prevHTML = Q.prev.map(p => `<div class="cq-prev"><span class="small">${p.t === 'e' ? 'Kanten' : 'Ecken'} ✓</span> ` +
    p.written.map((w, k) => `<span class="lt${w.err ? ' bad' : ' ok'}${w.brk ? ' brk' : ''}${w.end ? ' end' : ''}">${letter(p.t, w.i)}</span>` + (k % 2 ? ' ' : '')).join('') + '</div>').join('');
  $('cqMemo').innerHTML = prevHTML + (parts.length ? `<span class="small">${lbl}:</span> ` + parts.join('') : `<span class="small">${lbl}: noch leer</span>`) + cyclesHTML();
  // Tasten
  const letters = [...new Set(sc()[Q.t].split(''))].sort((a,b) => a.localeCompare(b, 'de'));
  const keys = $('cqKeys');
  if(keys.dataset.set !== letters.join('')){
    keys.innerHTML = letters.map(l => `<button type="button" data-l="${l}">${l}</button>`).join('');
    keys.dataset.set = letters.join('');
  }
  $('cqBuf').disabled = $('cqDone').disabled = Q.done;
  const doneLbl = Q.both && Q.t === 'e' ? 'Kanten fertig → Ecken<small>weiter am selben Würfel · Umschalt+Enter</small>'
    : 'Fertig<small>' + (Q.both ? 'Ecken erledigt, Runde beenden' : 'alle Steine erledigt') + ' · Umschalt+Enter</small>';
  if($('cqDone').innerHTML !== doneLbl) $('cqDone').innerHTML = doneLbl;
  const st = O.st[Q.both ? 'b' : Q.t], last5 = st.times.slice(-5);
  $('cqStType').textContent = 'Runden ' + (Q.both ? 'Kanten + Ecken' : Q.t === 'e' ? 'Kanten' : 'Ecken');
  $('cqStN').textContent = st.n;
  $('cqStClean').textContent = st.clean;
  $('cqStBest').textContent = st.best === null ? '–' : App.fmtSec(st.best) + ' s';
  $('cqStAvg').textContent = last5.length < 5 ? '–' : App.fmtSec(last5.reduce((a,b) => a+b, 0) / 5) + ' s';
  $('cqScore').textContent = O.rounds ? `Serie perfekter Runden: ${O.streak} · Kanten und Ecken zusammen: ${O.rounds} Runden` : 'Perfekt = ohne Fehler, ohne Tipp und ohne Easy-Modus. Nur perfekte Runden zählen für die Bestzeit.';
  $('cqType').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === O.type));
  if(O.help && !Q.tip && !Q.done && Q.mode !== 'choose') viewPiece(Q.pos);   // Tipps drehen selbst
}

/* Memo-Buchstabe; Anfang (brk) und Ende (end) eines Zyklus-Bruchs bekommen einen orangen Rahmen */
const ltHTML = w => `<span class="lt${w.err ? ' bad' : ' ok'}${w.brk ? ' brk' : ''}${w.end ? ' end' : ''}">${letter(Q.t, w.i)}</span>`;
/* Zyklus-Übersicht: das Memo nach Zyklen aufgeteilt, mit Hinweis, wie jeder Zyklus endet */
function cyclesHTML(){
  if(!Q.written.length) return '';
  const cyc = []; let cur = null;
  Q.written.forEach(w => { if(w.brk || !cur){ cur = {brk:!!w.brk, ws:[]}; cyc.push(cur); } cur.ws.push(w); });
  if(cyc[0].brk) cyc.unshift({brk:false, ws:[]});   // Buffer lag schon am Platz: erster Zyklus leer
  const flip = Q.t === 'e' ? 'gekippt' : 'verdreht';
  const rows = cyc.map((c, n) => {
    const last = c.ws[c.ws.length - 1], closed = c.brk ? !!(last && last.end) : (n < cyc.length - 1 || Q.mode !== 'trace');
    let label, tail;
    if(!c.brk){
      label = 'Zyklus 1';
      tail = !c.ws.length ? '<i>leer – der Buffer-Stein liegt schon am Platz</i>' : closed ? '<i>→ Buffer (kein Buchstabe)</i>' : '<i>…</i>';
    } else {
      label = `Bruch ${n}`;
      const a = letter(Q.t, c.ws[0].i);
      if(!closed) tail = `<i>… bis wieder Stein ${a}</i>`;
      else {
        const b = letter(Q.t, last.i);
        tail = a === b ? `<i>zurück bei ${a}</i>` : `<i>${a} und ${b} = derselbe Stein, ${c.ws.length === 2 ? 'am Platz ' : ''}${flip}</i>`;
      }
    }
    return `<div class="cq-cyc${closed ? '' : ' open'}"><span class="cl">${label}</span> ${c.ws.map(ltHTML).join('')} ${tail}</div>`;
  });
  return `<div class="cq-cycles">${rows.join('')}</div>`;
}

/* Easy-Modus: jeden Stein der gewählten Art nach Zustand einfärben */
function pieceState(p){
  if(p === Q.bp) return 'buf';
  if(Q.solved.has(p)) return 'ok';
  if(Q.mode === 'break' && p === Q.breakPid && !Q.done) return 'brk';
  return Q.visited.has(p) ? 'done' : 'open';
}
function renderEasy(){
  const on = !!O.easy;
  $('cqEasy').classList.toggle('on', on);
  for(let loc=0;loc<54;loc++) delete allSt[loc].dataset.ez;
  const leg = $('cqEasyLeg');
  // „Beide“, Teil 2: Die Kanten sind erledigt und bleiben markiert, bis die ganze Runde fertig ist
  const prev = Q.prevEz ? Object.entries(Q.prevEz) : [];
  prev.forEach(([loc, z]) => { allSt[loc].dataset.ez = z; });
  const prevLeg = prev.length ? `<span class="cq-easy-prev">Kanten erledigt ✓ (bleiben markiert, bis die Ecken fertig sind)</span>` : '';
  if(!on){ leg.innerHTML = prevLeg; leg.hidden = !prev.length; return; }
  const n = {buf:0, ok:0, brk:0, done:0, open:0};
  // Der Stein, auf den du gerade schaust, bleibt unmarkiert, damit seine Farben lesbar sind –
  // er wird erst markiert, wenn du beim nächsten bist (gezählt wird er schon).
  const cur = !Q.done && Q.mode !== 'choose' ? Q.pid(Q.pos) : -1;
  Cube.PIECES[Q.t].forEach((st, p) => {
    const z = pieceState(p); n[z]++;
    if(z !== 'open' && p !== cur) st.forEach(i => { allSt[locOf(i)].dataset.ez = z; });
  });
  const k = (st, cls) => `<span class="k${cls ? ' ' + cls : ''}" style="${st}"></span>`;
  leg.innerHTML = `<span>${k('', 'done')}im Zyklus <b>${n.done}</b></span>` +
    `<span>${k('background:#333;box-shadow:inset 0 0 0 2px #22c55e')}schon gelöst <b>${n.ok}</b></span>` +
    (n.brk ? `<span>${k('box-shadow:inset 0 0 0 3px var(--warn)')}Bruch-Stein: dort endet der Zyklus</span>` : '') +
    `<span>${k('background:#333')}Buffer</span>` +
    `<span>hell = noch offen <b>${n.open}</b></span>` + prevLeg;
  leg.hidden = false;
}

/* ---------- Bedienung ---------- */
const doLetter = guarded(onLetter), doBuffer = guarded(onBuffer), doDone = guarded(onDone);
$('cqKeys').addEventListener('click', e => { const b = e.target.closest('button'); if(b) doLetter(b.dataset.l); });
$('cqBuf').addEventListener('click', doBuffer);
$('cqDone').addEventListener('click', doDone);
$('cqTip').addEventListener('click', onTip);
$('cqExplain').checked = O.explain;
$('cqExplain').addEventListener('change', () => { O.explain = $('cqExplain').checked; save(); render(); });
$('cqNew').addEventListener('click', newScramble);
$('cqAnim').addEventListener('click', () => { if(Q) App.showScramble(Q.scr); });
$('cqPeek').addEventListener('click', () => { O.peek = !O.peek; save(); render(); });
$('cqEasy').addEventListener('click', () => { O.easy = !O.easy; if(O.easy && Q && !Q.done) Q.easyUsed = true; save(); render(); });
$('cqType').addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return; O.type = b.dataset.v; save(); fillSrc(); newScramble(); });
App.onKeys('cycle', {down(e, typing){
  if(typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if(e.key === 'Enter'){ e.preventDefault(); e.shiftKey ? doDone() : doBuffer(); return; }
  if(e.key === '?' || e.key === 'ß'){ e.preventDefault(); onTip(); return; }   // ß = ?-Taste ohne Umschalt (deutsche Tastatur)
  if(e.key.length === 1 && /\S/.test(e.key)) doLetter(e.key.toUpperCase());
}});
const bsel = $('cqBuffer');
Object.entries(Cube.MEMO_BUFFERS).forEach(([k,v]) => { const o = document.createElement('option'); o.value = k; o.textContent = v.label; bsel.appendChild(o); });
bsel.value = O.buffer;
bsel.addEventListener('change', () => { O.buffer = bsel.value; save(); setup(Q.scr); });
$('cqHelp').checked = O.help;
$('cqHelp').addEventListener('change', () => { O.help = $('cqHelp').checked; save(); render(); });
$('cqNeedBreak').checked = O.needBreak;
$('cqNeedBreak').addEventListener('change', () => { O.needBreak = $('cqNeedBreak').checked; save(); });
function fillSrc(){
  const list = (App.savedScrambles ? App.savedScrambles() : []).filter(x => O.type === 'both' || x.type === O.type || x.type === 'both');
  const sel = $('cqSrc');
  sel.innerHTML = '<option value="rnd">Zufalls-Scramble</option>' + list.map(x => `<option value="${x.id}">${x.name.replace(/</g,'&lt;')}</option>`).join('');
  if(![...sel.options].some(o => o.value === O.src)) O.src = 'rnd';
  sel.value = O.src;
}
$('cqSrc').addEventListener('change', () => { O.src = $('cqSrc').value; save(); newScramble(); });
document.addEventListener('savedchange', fillSrc);
document.addEventListener('schemechange', () => { if(Q){ paint(); render(); } });

// Für Tests im Browser
/* Aus „Gespeichert“: Scramble direkt im Tracing üben (type 'e' | 'c' | 'both' = Kanten und Ecken in einem Durchgang) */
App.openTracing = (scr, type) => {
  if(type === 'e' || type === 'c' || type === 'both'){ O.type = type; save(); fillSrc(); }
  App.show('cycle', true); window.scrollTo(0, 0);
  setup(Cube.join(Cube.parse(scr).out));
};
window.__quiz = {state: () => Q, setup, onLetter: doLetter, onBuffer: doBuffer, onDone: doDone, onTip};

fillSrc();
applyView(false);
newScramble();
})();
