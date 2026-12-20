/* Blind-Cubing: Würfel-Kern
   Sticker-Modell, Notation, Zufalls-Scrambles, Memo (Old Pochmann) und SVG-Zeichnungen.
   Klassisches Script (kein ES-Modul), damit es auch über file:// läuft. Legt window.Cube an.
   Läuft auch in Node (für Prüf-Skripte): legt dann globalThis.Cube an. */
(function(G){
'use strict';

/* ---------- Geometrie ----------
   Koordinaten wie in der 3D-Ansicht: x = rechts, y = oben, z = vorne.
   Jede Seite in Netz-Ausrichtung: n = Außennormale, u = "oben" im Netz, r = "rechts" im Netz.
   U von oben (B ist oben), D von unten (F ist oben), Seitenflächen mit U oben. */
const FACES = ['U','L','F','R','B','D'];
const FD = {
  U:{n:[0,1,0], u:[0,0,-1], r:[1,0,0]},
  L:{n:[-1,0,0],u:[0,1,0],  r:[0,0,1]},
  F:{n:[0,0,1], u:[0,1,0],  r:[1,0,0]},
  R:{n:[1,0,0], u:[0,1,0],  r:[0,0,-1]},
  B:{n:[0,0,-1],u:[0,1,0],  r:[-1,0,0]},
  D:{n:[0,-1,0],u:[0,0,1],  r:[1,0,0]},
};
const COLOR = {U:'#f7f7f4', D:'#ffd500', F:'#12a150', B:'#1e5bd6', R:'#d9262c', L:'#ff7a00'};
const COLOR3 = {U:0xf7f7f2, D:0xffd500, F:0x12a150, B:0x1e5bd6, R:0xd9262c, L:0xff7a00};
/* Sprache: im Browser über js/i18n.js (window.I18N), in Node immer Deutsch */
const EN = () => !!(G.I18N && G.I18N.en);
const FACE_NAME = {U:'Oben', L:'Links', F:'Vorne', R:'Rechts', B:'Hinten', D:'Unten'};
if(EN()) Object.assign(FACE_NAME, {U:'Up', L:'Left', F:'Front', R:'Right', B:'Back', D:'Down'});

/* 54 Sticker-Plätze: Index = faceIndex*9 + row*3 + col */
const LOC = [], LKEY = {};
const key = (p,n) => p.join() + '|' + n.join();
FACES.forEach((f,fi)=>{
  const d = FD[f];
  for(let r=0;r<3;r++) for(let c=0;c<3;c++){
    const p = [0,1,2].map(a => d.n[a] + d.r[a]*(c-1) + d.u[a]*(1-r) + 0);
    const i = fi*9 + r*3 + c;
    LOC.push({i, face:f, fi, row:r, col:c, p, n:d.n.slice()});
    LKEY[key(p, d.n)] = i;
  }
});

function rot90(v, ax){
  const [x,y,z] = v;
  if(ax==='x') return [x, -z+0, y];
  if(ax==='y') return [z, y, -x+0];
  return [-y+0, x, z];
}
function rotK(v, ax, k){ k = ((k%4)+4)%4; for(let i=0;i<k;i++) v = rot90(v, ax); return v; }

/* ---------- Züge ----------
   Ein Zug im Uhrzeigersinn (Blick auf die Seite) ist eine Drehung um die Außennormale mit Vorzeichen −1.
   Darum: R/U/F dir:-1, L/D/B dir:+1. M folgt L, E folgt D, S folgt F. */
const MOVES = {
  R:{ax:'x',dir:-1,sel:p=>p.x>.5, wsel:p=>p.x>-.5},
  L:{ax:'x',dir: 1,sel:p=>p.x<-.5,wsel:p=>p.x<.5},
  U:{ax:'y',dir:-1,sel:p=>p.y>.5, wsel:p=>p.y>-.5},
  D:{ax:'y',dir: 1,sel:p=>p.y<-.5,wsel:p=>p.y<.5},
  F:{ax:'z',dir:-1,sel:p=>p.z>.5, wsel:p=>p.z>-.5},
  B:{ax:'z',dir: 1,sel:p=>p.z<-.5,wsel:p=>p.z<.5},
  M:{ax:'x',dir: 1,sel:p=>Math.abs(p.x)<.5},
  E:{ax:'y',dir: 1,sel:p=>Math.abs(p.y)<.5},
  S:{ax:'z',dir:-1,sel:p=>Math.abs(p.z)<.5},
  x:{ax:'x',dir:-1,sel:()=>true},
  y:{ax:'y',dir:-1,sel:()=>true},
  z:{ax:'z',dir:-1,sel:()=>true},
};
const NAME = {R:'die rechte Seite',L:'die linke Seite',U:'die obere Seite',D:'die untere Seite',F:'die vordere Seite',B:'die hintere Seite',
  M:'die mittlere Scheibe (Richtung wie L)',E:'die mittlere Scheibe (Richtung wie D)',S:'die mittlere Scheibe (Richtung wie F)',
  x:'den ganzen Würfel (wie R)',y:'den ganzen Würfel (wie U)',z:'den ganzen Würfel (wie F)'};
const VIEWHINT = {D:' – von unten gesehen',B:' – von hinten gesehen',L:' – von links gesehen'};

function toText(mv){
  const base = mv.lower ? mv.f.toLowerCase() : mv.f + (mv.wide ? 'w' : '');
  return base + (mv.amt===1 ? '' : mv.amt===-1 ? "'" : '2');
}
/* Liest Notation. Klammern und Kommas werden ignoriert, damit Algorithmen wie "(R U R' U')" gehen. */
function parse(str){
  const out = [], bad = [];
  String(str||'').replace(/[’´`′]/g,"'").replace(/[()\[\],]/g,' ').trim().split(/\s+/).filter(Boolean).forEach(tok=>{
    const m = /^([URFDLBMESxyzurfdlb])(w?)(2'|'2|2|')?$/.exec(tok);
    if(!m){ bad.push(tok); return; }
    let f = m[1], wide = m[2]==='w', lower = false;
    if('urfdlb'.includes(f)){ f = f.toUpperCase(); wide = true; lower = true; }
    if(wide && !'URFDLB'.includes(f)){ bad.push(tok); return; }
    const amt = m[3]==="'" ? -1 : (m[3] ? 2 : 1);
    out.push({f, wide, lower, amt, txt:tok});
  });
  return {out, bad};
}
const NAME_EN = {R:'the right face',L:'the left face',U:'the top face',D:'the bottom face',F:'the front face',B:'the back face',
  M:'the middle slice (direction like L)',E:'the middle slice (direction like D)',S:'the middle slice (direction like F)',
  x:'the whole cube (like R)',y:'the whole cube (like U)',z:'the whole cube (like F)'};
const VIEWHINT_EN = {D:' – seen from below',B:' – seen from behind',L:' – seen from the left'};
function explain(mv){
  if(EN()){
    const n = mv.wide ? NAME_EN[mv.f] + ' plus the middle slice' : NAME_EN[mv.f];
    if(Math.abs(mv.amt)===2) return 'Turn ' + n + ' half way (180°)';
    return 'Turn ' + n + (mv.amt===1 ? ' clockwise' : ' counterclockwise') + ('xyzMES'.includes(mv.f) ? '' : (VIEWHINT_EN[mv.f]||''));
  }
  let s = (mv.wide ? NAME[mv.f] + ' plus die mittlere Scheibe' : NAME[mv.f]);
  s = s.charAt(0).toUpperCase() + s.slice(1);
  if(Math.abs(mv.amt)===2) return s + ' halb herum drehen (180°)';
  return s + (mv.amt===1 ? ' im Uhrzeigersinn' : ' gegen den Uhrzeigersinn') + ' drehen' + ('xyzMES'.includes(mv.f) ? '' : (VIEWHINT[mv.f]||''));
}
const seqOf = s => typeof s === 'string' ? parse(s).out : (s || []);
function invert(seq){
  return seqOf(seq).slice().reverse().map(mv=>{
    const amt = Math.abs(mv.amt)===2 ? 2 : -mv.amt;
    const n = {...mv, amt}; n.txt = toText(n); return n;
  });
}
const join = seq => seqOf(seq).map(m=>m.txt).join(' ');
/* Fasst direkt aufeinanderfolgende Züge derselben Art zusammen (z. B. "U" + "U" = "U2"). */
function simplify(seq){
  const out = [];
  for(const mv of seqOf(seq)){
    const last = out[out.length-1];
    if(last && last.f===mv.f && last.wide===mv.wide){
      let a = (((last.amt + mv.amt) % 4) + 4) % 4;
      out.pop();
      if(a){ const n = {...last, amt: a===3 ? -1 : a}; n.txt = toText(n); out.push(n); }
    } else out.push({...mv});
  }
  return out;
}

/* ---------- Zustand ----------
   state[platz] = Sticker-ID, die gerade auf diesem Platz liegt (ID = Heimat-Platz). */
const PERM = {};
function movePerm(mv){
  const k0 = mv.f + (mv.wide?'w':'') + mv.amt;
  if(PERM[k0]) return PERM[k0];
  const d = MOVES[mv.f], sel = mv.wide ? d.wsel : d.sel, k = d.dir*mv.amt;
  const to = new Array(54);
  LOC.forEach(L=>{
    if(sel({x:L.p[0], y:L.p[1], z:L.p[2]})) to[L.i] = LKEY[key(rotK(L.p,d.ax,k), rotK(L.n,d.ax,k))];
    else to[L.i] = L.i;
  });
  return PERM[k0] = to;
}
const solved = () => Array.from({length:54}, (_,i)=>i);
function apply(s, seq){
  for(const mv of seqOf(seq)){
    const to = movePerm(mv), ns = new Array(54);
    for(let i=0;i<54;i++) ns[to[i]] = s[i];
    s = ns;
  }
  return s;
}
const ROTS = [];
['', 'x', 'x2', "x'", 'z', "z'"].forEach(a=>['', 'y', 'y2', "y'"].forEach(b=>ROTS.push(parse((a+' '+b).trim()).out)));
const CU = 4, CF = 22; // Mittelsticker U und F
/* Dreht den ganzen Würfel so, dass Weiß oben und Grün vorne ist (nach Wide-Zügen und Rotationen). */
function normalize(s, ref){
  const u = ref ? ref[CU] : CU, f = ref ? ref[CF] : CF;
  for(const r of ROTS){ const t = apply(s, r); if(t[CU]===u && t[CF]===f) return t; }
  return s;
}
const isSolved = s => normalize(s).every((v,i)=>v===i);

/* ---------- Zufalls-Scramble ----------
   Zufällige Züge (keine Random-State-Scrambles wie bei der WCA). Keine Seite zweimal hintereinander,
   und keine Folge wie "R L R" auf derselben Achse. */
function randInt(n){
  try{ const a = new Uint32Array(1); (G.crypto||crypto).getRandomValues(a); return a[0] % n; }
  catch(_){ return Math.floor(Math.random()*n); }
}
function randomScramble(n){
  n = n || 21;
  const faces = 'URFDLB', axis = {U:0,D:0,R:1,L:1,F:2,B:2}, suf = ['',"'",'2'];
  const out = [];
  while(out.length < n){
    const f = faces[randInt(6)];
    const last = out[out.length-1], prev = out[out.length-2];
    if(last && f===last[0]) continue;
    if(last && prev && axis[f]===axis[last[0]] && f===prev[0]) continue;
    out.push(f + suf[randInt(3)]);
  }
  return out.join(' ');
}

/* ---------- Buchstaben (Speffz-Plätze) ----------
   Sticker-Index i = faceIndex*4 + k, k im Uhrzeigersinn: Ecken ab oben links, Kanten ab oben. */
const CK = [[0,0],[0,2],[2,2],[2,0]], EK = [[0,1],[1,2],[2,1],[1,0]];
const SPL = {c:[], e:[]}, L2S = {};
['c','e'].forEach(t=>{
  for(let i=0;i<24;i++){
    const fi = Math.floor(i/4), [r,c] = (t==='c'?CK:EK)[i%4];
    const loc = fi*9 + r*3 + c;
    SPL[t][i] = loc; L2S[loc] = {t, i};
  }
});
const PIECES = {c:[], e:[]}, PID = {c:[], e:[]};
['c','e'].forEach(t=>{
  const by = {};
  for(let i=0;i<24;i++){ const k = LOC[SPL[t][i]].p.join(); (by[k] = by[k] || []).push(i); }
  PIECES[t] = Object.values(by).map(a=>a.sort((x,y)=>x-y)).sort((a,b)=>a[0]-b[0]);
  PIECES[t].forEach((st,pid)=>st.forEach(i=>PID[t][i] = pid));
});
const MEMO_BUFFERS = {
  op:  {label:'Old Pochmann (UBL / UR)', c:0, e:1},
  m2:  {label:'M2 + OP (UBL / DF)',      c:0, e:20},
  tri: {label:'3-Style (UFR / UF)',      c:2, e:2},
};

/* Zyklus-Verfolgung wie bei Old Pochmann:
   Vom Buffer aus: Sticker am Buffer gehört an Platz h -> Buchstabe h, weiter bei h.
   Landet der Buffer-Stein wieder im Buffer, ist der Zyklus zu: Zyklus-Bruch zum
   nächsten ungelösten Stein (kleinster Buchstaben-Index), bis er wieder erreicht ist. */
function trace(s, t, buf){
  const content = i => L2S[s[SPL[t][i]]].i;
  const pid = i => PID[t][i];
  const bp = pid(buf);
  const done = new Set([bp]);
  const inPlace = [];
  PIECES[t].forEach((st,p)=>{
    if(st.every(i=>content(i)===i)) done.add(p);
    else if(p!==bp && st.every(i=>pid(content(i))===p)) inPlace.push(st[0]);
  });
  const memo = [], breaks = [];
  let pos = buf, guard = 0;
  while(guard++ < 60){ const h = content(pos); if(pid(h)===bp) break; memo.push(h); done.add(pid(h)); pos = h; }
  PIECES[t].forEach((st,p)=>{
    if(done.has(p)) return;
    const tgt = st[0];
    breaks.push(memo.length);
    memo.push(tgt); done.add(p); pos = tgt;
    let g = 0;
    while(g++ < 60){ const h = content(pos); memo.push(h); if(pid(h)===p) break; done.add(pid(h)); pos = h; }
  });
  return {memo, breaks, inPlace, parity: memo.length % 2 === 1};
}
/* Memo für ein Scramble. scheme: {c:'ABC…', e:'ABC…'}, buffer: Schlüssel aus MEMO_BUFFERS */
/* Zufalls-Scramble mit gewünschter Parität: par = 'yes' (ungerade Zahl Kanten-Buchstaben), 'no' oder sonst egal.
   Etwa jedes zweite Scramble hat Parität, darum reichen wenige Versuche. */
function parityScramble(par){
  // Sobald der Zwei-Phasen-Löser (solver.js) bereit ist: WCA-artig aus einem Zufallszustand, sonst Zufallszüge
  const gen = () => (G.Solver && G.Solver.ready()) ? G.Solver.scramble() : randomScramble();
  let s = gen();
  if(par !== 'yes' && par !== 'no') return s;
  for(let k = 0; k < 60 && memo(s, null, 'op').parity !== (par === 'yes'); k++) s = gen();
  return s;
}
function memo(scr, scheme, buffer){
  const b = MEMO_BUFFERS[buffer] || MEMO_BUFFERS.op;
  const s = normalize(apply(solved(), scr));
  const sc = scheme || {c:'ABCDEFGHIJKLMNOPQRSTUVWX', e:'ABCDEFGHIJKLMNOPQRSTUVWX'};
  const e = trace(s, 'e', b.e), c = trace(s, 'c', b.c);
  const L = (t, list) => list.map(i => sc[t][i].toUpperCase());
  return {
    state: s,
    edges: {idx:e.memo, letters:L('e', e.memo), breaks:e.breaks, inPlace:L('e', e.inPlace)},
    corners: {idx:c.memo, letters:L('c', c.memo), breaks:c.breaks, inPlace:L('c', c.inPlace)},
    parity: e.parity,
  };
}
/* Führt eine Buchstabenfolge abstrakt aus (je ein Tausch Buffer <-> Ziel, Orientierung bleibt erhalten)
   und meldet, ob danach alle Steine dieser Art gelöst sind. So zählen auch andere Zyklus-Brüche als richtig. */
function cycOrder(t, piece){
  if(t==='e') return piece;
  const n = i => LOC[SPL.c[i]].n;
  const [a,b,c] = piece;
  const cr = (u,v) => [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
  const det = cr(n(a),n(b)).reduce((s,v,i)=>s+v*n(c)[i], 0);
  return det > 0 ? [a,b,c] : [a,c,b];
}
function execMemo(s, t, buf, list){
  const content = []; for(let i=0;i<24;i++) content[i] = L2S[s[SPL[t][i]]].i;
  const rotTo = (o, f) => { const k = o.indexOf(f); return o.slice(k).concat(o.slice(0,k)); };
  const bo = rotTo(cycOrder(t, PIECES[t][PID[t][buf]]), buf);
  for(const tg of list){
    if(PID[t][tg] === PID[t][buf]) return false;
    const to = rotTo(cycOrder(t, PIECES[t][PID[t][tg]]), tg);
    for(let j=0;j<bo.length;j++){ const x = content[bo[j]]; content[bo[j]] = content[to[j]]; content[to[j]] = x; }
  }
  return content.every((v,i)=>v===i);
}
const pairs = letters => { const o = []; for(let i=0;i<letters.length;i+=2) o.push(letters.slice(i,i+2).join('')); return o; };

/* ---------- Zeichnungen (SVG-Strings) ---------- */
const PLATE = '#161616', GRAY = '#4b4b52';
const darkText = f => (f==='U'||f==='D'||f==='L') ? 'rgba(0,0,0,.8)' : 'rgba(255,255,255,.95)';

/* Würfelnetz. o.letters = {c, e} zeigt die Buchstaben der Plätze, o.hl = Set von Plätzen zum Hervorheben */
function netSVG(s, o){
  o = o || {};
  const cs = 10, g = 2, fw = cs*3;
  const POS = {U:[0,1], L:[1,0], F:[1,1], R:[1,2], B:[1,3], D:[2,1]};
  const W = 4*fw + 3*g, H = 3*fw + 2*g;
  let out = `<svg class="netsvg" viewBox="-1 -1 ${W+2} ${H+2}" role="img" aria-label="${EN() ? 'Cube net' : 'Würfelnetz'}">`;
  FACES.forEach(f=>{ const [r,c] = POS[f]; out += `<rect x="${c*(fw+g)}" y="${r*(fw+g)}" width="${fw}" height="${fw}" rx="2.4" fill="${PLATE}"/>`; });
  LOC.forEach(L=>{
    const [fr,fc] = POS[L.face];
    const x = fc*(fw+g) + L.col*cs, y = fr*(fw+g) + L.row*cs;
    const hf = LOC[s[L.i]].face;
    const hl = o.hl && o.hl.has(L.i);
    out += `<rect x="${x+.7}" y="${y+.7}" width="${cs-1.4}" height="${cs-1.4}" rx="1.4" fill="${COLOR[hf]}" data-loc="${L.i}"${hl?' class="hl"':''}/>`;
    const sp = L2S[L.i];
    if(o.letters && sp) out += `<text x="${x+cs/2}" y="${y+cs/2+.2}" fill="${darkText(hf)}">${o.letters[sp.t][sp.i]}</text>`;
  });
  return out + '</svg>';
}

/* Draufsicht auf die obere Schicht (für OLL/PLL), Zustand mit Gelb oben.
   mode 'oll': nur Gelb farbig. mode 'pll': alle Farben plus Pfeile. */
let svgId = 0;
const SOLVED_Z2 = apply(solved(), 'z2');
const HOME_Z2 = []; SOLVED_Z2.forEach((id,loc)=>HOME_Z2[id] = loc);
function llSVG(s, mode){
  const cs = 10, st = 3.4, gap = .9, O = st + gap;  // Zellgröße, Streifen, Abstand
  const W = 3*cs + 2*O;
  const col = id => { const f = LOC[id].face; return mode==='oll' ? (f==='D' ? COLOR.D : GRAY) : COLOR[f]; };
  let out = `<svg class="casesvg" viewBox="-1 -1 ${W+2} ${W+2}" role="img">`;
  out += `<rect x="${O-.6}" y="${O-.6}" width="${3*cs+1.2}" height="${3*cs+1.2}" rx="2" fill="${PLATE}"/>`;
  const cell = (x,z) => [O + (x+1)*cs, O + (z+1)*cs];
  LOC.forEach(L=>{
    if(L.p[1] !== 1) return;
    const id = s[L.i], [x0,y0] = cell(L.p[0], L.p[2]);
    let x, y, w, h;
    if(L.face==='U'){ x = x0+.5; y = y0+.5; w = h = cs-1; }
    else if(L.face==='F'){ x = x0+.8; y = O+3*cs+gap; w = cs-1.6; h = st; }
    else if(L.face==='B'){ x = x0+.8; y = 0; w = cs-1.6; h = st; }
    else if(L.face==='R'){ x = O+3*cs+gap; y = y0+.8; w = st; h = cs-1.6; }
    else if(L.face==='L'){ x = 0; y = y0+.8; w = st; h = cs-1.6; }
    else return;
    out += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.2" fill="${col(id)}"/>`;
  });
  if(mode==='pll'){
    const id = 'ah' + (++svgId);
    out += `<defs><marker id="${id}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#111"/></marker></defs>`;
    const seen = new Set();
    LOC.forEach(L=>{
      if(L.face!=='U') return;
      const id2 = s[L.i], home = LOC[HOME_Z2[id2]];
      const a = L.p, b = home.p;
      if(a[0]===b[0] && a[2]===b[2]) return;
      const k1 = a.join()+'>'+b.join(), k2 = b.join()+'>'+a.join();
      const both = seen.has(k2); seen.add(k1);
      if(both) return; // Tausch: ein Doppelpfeil reicht
      const [x1,y1] = cell(a[0],a[2]), [x2,y2] = cell(b[0],b[2]);
      const swap = LOC.some(M=>M.face==='U' && M.p[0]===b[0] && M.p[2]===b[2] && LOC[HOME_Z2[s[M.i]]].p[0]===a[0] && LOC[HOME_Z2[s[M.i]]].p[2]===a[2]);
      const cx1 = x1+cs/2, cy1 = y1+cs/2, cx2 = x2+cs/2, cy2 = y2+cs/2;
      const dx = cx2-cx1, dy = cy2-cy1, len = Math.hypot(dx,dy), sh = 2.2/len;
      out += `<line x1="${(cx1+dx*sh).toFixed(2)}" y1="${(cy1+dy*sh).toFixed(2)}" x2="${(cx2-dx*sh).toFixed(2)}" y2="${(cy2-dy*sh).toFixed(2)}" stroke="#111" stroke-width="1.1" marker-end="url(#${id})"${swap?` marker-start="url(#${id})"`:''}/>`;
    });
  }
  return out + '</svg>';
}

/* Schräge 3D-Ansicht von oben/vorne/rechts (für F2L), Zustand mit Gelb oben.
   Steine der letzten Schicht (mit Gelb) sind grau. */
function isoSVG(s){
  const P = ([x,y,z]) => [(x - z)*0.866, (x + z)*0.5 - y];
  const byCubie = {};
  LOC.forEach(L=>{ const k = L.p.join(); (byCubie[k] = byCubie[k] || []).push(L.i); });
  const llPiece = L => byCubie[L.p.join()].some(i => LOC[s[i]].face==='D') && !(L.row===1 && L.col===1);
  let polys = '';
  LOC.forEach(L=>{
    if(!['U','F','R'].includes(L.face)) return;
    const d = FD[L.face], c = L.p.map((v,a)=>v + d.n[a]*.5);
    const h = .44;
    const corners = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b]) => c.map((v,ax)=>v + d.r[ax]*a*h + d.u[ax]*b*h));
    const pts = corners.map(P).map(([x,y]) => `${(x*10).toFixed(2)},${(y*10).toFixed(2)}`).join(' ');
    const id = s[L.i], fill = llPiece(L) ? GRAY : COLOR[LOC[id].face];
    polys += `<polygon points="${pts}" fill="${fill}"/>`;
  });
  // Plattenumriss (die drei sichtbaren Seiten)
  const plate = (pts) => `<polygon points="${pts.map(P).map(([x,y])=>`${(x*10).toFixed(2)},${(y*10).toFixed(2)}`).join(' ')}" fill="${PLATE}" stroke="${PLATE}" stroke-width="1.5" stroke-linejoin="round"/>`;
  const q = 1.5;
  let out = `<svg class="casesvg" viewBox="-28 -28 56 56" role="img">`;
  out += plate([[-q,q,-q],[q,q,-q],[q,q,q],[-q,q,q]]) + plate([[-q,q,q],[q,q,q],[q,-q,q],[-q,-q,q]]) + plate([[q,q,q],[q,q,-q],[q,-q,-q],[q,-q,q]]);
  return out + polys + '</svg>';
}

G.Cube = {
  FACES, FD, COLOR, COLOR3, FACE_NAME, LOC, MOVES, NAME,
  parse, explain, toText, invert, join, simplify, seqOf,
  solved, apply, normalize, isSolved, movePerm, ROTS,
  randomScramble, parityScramble, SPL, L2S, PIECES, PID, MEMO_BUFFERS, trace, memo, pairs, execMemo,
  netSVG, llSVG, isoSVG, SOLVED_Z2, HOME_Z2,
};
})(typeof window !== 'undefined' ? window : globalThis);
