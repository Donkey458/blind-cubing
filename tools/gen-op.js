// Erzeugt js/op-data.js: Setup-Züge für Old Pochmann (Kanten mit T-Perm, Ecken mit Y-Perm-Variante)
// und den Paritäts-Algorithmus. Alles wird am Würfelmodell geprüft, zum Schluss ganze Solves.
// Ausführen: node tools/gen-op.js
const fs = require('fs');
const root = (a => { const P = require('path'), fs = require('fs'), d = P.resolve(a || P.join(__dirname, '..')); return fs.existsSync(P.join(d, 'js/cube.js')) ? d : P.join(d, 'public'); })(process.argv[2]);  // Website-Ordner (public/)
require(root + '/js/cube.js');
const C = globalThis.Cube;
const P = s => C.parse(s).out;
const S0 = C.solved();
const same = (a,b) => a.every((v,i)=>v===b[i]);

const EDGE_ALG = "R U R' U' R' F R2 U' R' U' R U R' F'";          // T-Perm: tauscht UR<->UL, UFR<->UBR
const CORNER_ALG = "R U' R' U' R U R' F' R U R' U' R' F R";        // Y-Perm ohne erstes F
const BUF = {e:1, c:0};                                             // Speffz: Kante B (UR), Ecke A (UBL)

/* Sticker-Paare/-Tripel in gleicher Orientierung (wie Cube.execMemo) */
function cyc(t, piece){
  if(t==='e') return piece;
  const n = i => C.LOC[C.SPL.c[i]].n;
  const [a,b,c] = piece;
  const cr = (u,v)=>[u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
  return cr(n(a),n(b)).reduce((s,v,i)=>s+v*n(c)[i],0) > 0 ? [a,b,c] : [a,c,b];
}
const rotTo = (o,f) => { const k = o.indexOf(f); return o.slice(k).concat(o.slice(0,k)); };
const pieceOf = (t,i) => C.PIECES[t][C.PID[t][i]];
/* erwarteter Zustand: Tausch Buffer <-> Ziel (Sticker-genau), andere Art wie beim Basis-Algorithmus */
function expected(t, target, baseEffect){
  const s = S0.slice();
  const other = t==='e' ? 'c' : 'e';
  // andere Steinart vom Basis-Algorithmus übernehmen
  for(let i=0;i<24;i++){ const L = C.SPL[other][i]; s[L] = baseEffect[L]; }
  const bo = rotTo(cyc(t, pieceOf(t, BUF[t])), BUF[t]), to = rotTo(cyc(t, pieceOf(t, target)), target);
  for(let j=0;j<bo.length;j++){ const a = C.SPL[t][bo[j]], b = C.SPL[t][to[j]]; const x = s[a]; s[a] = s[b]; s[b] = x; }
  return s;
}
const effect = alg => C.apply(S0, P(alg));

function searchSetups(t, alg, gens){
  const base = effect(alg);
  const res = {};
  const gm = gens.flatMap(g => [g, g+"'", g+'2']);
  // Ziel-Positionen
  for(let target=0; target<24; target++){
    if(C.PID[t][target] === C.PID[t][BUF[t]]) continue;
    const want = expected(t, target, base);
    let found = null;
    if(same(effect(alg), want)) found = '';
    for(let d=1; d<=5 && found===null; d++){
      const rec = (seq) => {
        if(found !== null) return;
        if(seq.length === d){
          const s = seq.join(' ');
          const st = C.apply(C.apply(C.apply(S0, P(s)), P(alg)), C.invert(P(s)));
          if(same(st, want)) found = s;
          return;
        }
        for(const m of gm){
          const last = seq[seq.length-1];
          if(last && last.replace(/['2]/g,'') === m.replace(/['2]/g,'')) continue;
          seq.push(m); rec(seq); seq.pop();
        }
      };
      rec([]);
    }
    if(found === null) throw new Error(`Kein Setup für ${t} ${target}`);
    res[target] = found;
  }
  return res;
}
// Reihenfolge = Vorliebe bei gleicher Länge
// Kürzeste Setups (Suche nach Länge), nur mit Zügen, bei denen Weiß oben bleibt (kein l, M, x …).
// Dw und E drehen nur die Seiten. Jedes Setup wird exakt geprüft (Kanten-Tausch, Ecken wie beim T-Perm), dann ganze Solves.
const edgeSetups = searchSetups('e', EDGE_ALG, ['L','D','F','B','Dw','E','R','U']);
const cornerSetups = searchSetups('c', CORNER_ALG, ['R','D','F','B','L','U','Dw','E']);

/* Ganzer Solve: Memo, Kanten, ggf. Parität, Ecken */
const PARITY_CANDIDATES = ["R U' R' U' R U R D R' U' R D' R' U2 R'", "R U R' F' R U2 R' U2 R' F R U R U2 R'", "R2 F R U R U' R' F' R U2 R' U2 R",
  "R U R' F' R U R' U' R' F R2 U' R'", "R' U L' U2 R U' R' U2 R L", EDGE_ALG];
const AUF = ['', 'U ', 'U2 ', "U' "];
function solveSeq(scr, parityAlg, parityPos){
  const m = C.memo(scr, null, 'op');
  const seq = [];
  const conj = (s, alg) => s ? `${s} ${alg} ${C.join(C.invert(P(s)))}` : alg;
  m.edges.idx.forEach(i => seq.push(conj(edgeSetups[i], EDGE_ALG)));
  if(m.parity && parityPos === 'mid') seq.push(parityAlg);
  m.corners.idx.forEach(i => seq.push(conj(cornerSetups[i], CORNER_ALG)));
  if(m.parity && parityPos === 'end') seq.push(parityAlg);
  return seq.join(' ');
}
const scrambles = []; while(scrambles.length < 300){ const s = C.randomScramble(); if(C.memo(s,null,'op').parity) scrambles.push(s); }
const evenScr = []; while(evenScr.length < 200){ const s = C.randomScramble(); if(!C.memo(s,null,'op').parity) evenScr.push(s); }
let parity = null;
for(const cand of PARITY_CANDIDATES) for(const pre of AUF) for(const post of AUF) for(const pos of ['mid','end']){
  if(parity) break;
  const alg = C.join(C.simplify(P(pre + cand + ' ' + post)));
  if(scrambles.every(s => C.isSolved(C.apply(C.apply(S0, P(s)), P(solveSeq(s, alg, pos)))))) parity = {alg, pos};
}
if(!parity) throw new Error('Kein Paritäts-Algorithmus gefunden');
const evenOK = evenScr.every(s => C.isSolved(C.apply(C.apply(S0, P(s)), P(solveSeq(s, '', 'end')))));
if(!evenOK) throw new Error('Solve ohne Parität schlägt fehl');
console.log('Parität:', parity);
console.log('Kanten:', Object.entries(edgeSetups).map(([i,s])=>'ABCDEFGHIJKLMNOPQRSTUVWX'[i]+':'+(s||'–')).join('  '));
console.log('Ecken: ', Object.entries(cornerSetups).map(([i,s])=>'ABCDEFGHIJKLMNOPQRSTUVWX'[i]+':'+(s||'–')).join('  '));
console.log('500 Solves (300 mit Parität) geprüft: alle gelöst');
// Anzeige in der üblichen Kurzform: Lw -> l, Dw -> d
let edgeSetupsShort;
const short = o => Object.fromEntries(Object.entries(o).map(([k,v]) => [k, v.replace(/Lw/g,'l').replace(/Dw/g,'d')]));
edgeSetupsShort = short(edgeSetups);
const data = {edgeAlg:EDGE_ALG, cornerAlg:CORNER_ALG, parityAlg:parity.alg, parityPos:parity.pos, edges:edgeSetupsShort, corners:cornerSetups};
fs.writeFileSync(root + '/js/op-data.js', '/* Automatisch erzeugt und geprüft mit tools/gen-op.js. Nicht von Hand bearbeiten. */\nwindow.OP_DATA = ' + JSON.stringify(data) + ';\n');
