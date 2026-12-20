// Erzeugt js/m2-data.js: M2-Methode für Kanten (Buffer DF, Tauschplatz UB, Zug M2), Ecken weiter mit Old Pochmann.
// Je Ziel-Sticker: kürzestes Setup S (nur Außenseiten, damit die Mittelsteine bleiben), so dass S M2 S' genau
// „Buffer DF <-> Ziel tauschen“ plus die übliche M2-Nebenwirkung (UF<->DB, Mittelsteine) ergibt.
// M-Schicht-Ziele (UF, FU, DB, BD) haben eigene Algorithmen; ist so ein Ziel der 2. Buchstabe eines Paares,
// wird der Partner genommen (UF<->DB, FU<->BD), weil die M-Schicht dann gerade verdreht ist.
// Parität und ganze Solves werden am Würfelmodell geprüft. Ausführen: node tools/gen-m2.js
const fs = require('fs');
const root = (a => { const P = require('path'), d = P.resolve(a || P.join(__dirname, '..')); return fs.existsSync(P.join(d, 'js/cube.js')) ? d : P.join(d, 'public'); })(process.argv[2]);
require(root + '/js/cube.js');
global.window = {}; require(root + '/js/op-data.js'); const OP = window.OP_DATA;
const C = globalThis.Cube;
const P = s => C.parse(s).out;
const S0 = C.solved();
const same = (a, b) => a.every((v, i) => v === b[i]);
const effect = alg => C.apply(S0, P(alg));
const L = 'ABCDEFGHIJKLMNOPQRSTUVWX';
const idx = name => [...Array(24).keys()].find(i => { const f = C.LOC[C.SPL.e[i]].face; return name[0] === f && C.PIECES.e[C.PID.e[i]].some(j => C.LOC[C.SPL.e[j]].face === name[1]); });
const BUF = idx('DF'), UB = idx('UB'), UF = idx('UF'), FU = idx('FU'), DB = idx('DB'), BD = idx('BD');
const partner = i => C.PIECES.e[C.PID.e[i]].find(j => j !== i);
const MSLICE = {[UF]:DB, [DB]:UF, [FU]:BD, [BD]:FU};   // Tausch beim 2. Buchstaben eines Paares

/* Erwartete Wirkung für Ziel t: wie M2, aber statt UB wird t mit dem Buffer getauscht (sticker-genau) */
const baseM2 = effect('M2');
function expected(t){
  const s = baseM2.slice();
  [UB, partner(UB), BUF, partner(BUF)].forEach(i => { s[C.SPL.e[i]] = S0[C.SPL.e[i]]; });
  const a = [BUF, partner(BUF)], b = [t, partner(t)];
  for(let j = 0; j < 2; j++){ const x = C.SPL.e[a[j]], y = C.SPL.e[b[j]]; const v = s[x]; s[x] = s[y]; s[y] = v; }
  return s;
}
function searchSetup(t){
  const want = expected(t), gm = ['U','D','R','L','F','B'].flatMap(g => [g, g + "'", g + '2']);
  for(let d = 0; d <= 5; d++){
    let found = null;
    const rec = seq => {
      if(found !== null) return;
      if(seq.length === d){
        const s = seq.join(' ');
        const st = C.apply(C.apply(C.apply(S0, P(s)), P('M2')), C.invert(P(s)));
        if(same(st, want)) found = s;
        return;
      }
      for(const m of gm){
        const last = seq[seq.length - 1];
        if(last && last[0] === m[0]) continue;
        seq.push(m); rec(seq); seq.pop();
      }
    };
    rec([]);
    if(found !== null) return found;
  }
  throw new Error('Kein Setup für ' + L[t]);
}

const setups = {};
for(let t = 0; t < 24; t++){
  if(C.PID.e[t] === C.PID.e[BUF] || t in MSLICE) continue;
  setups[t] = searchSetup(t);
}
// M-Schicht-Ziele: bekannte Algorithmen, Kandidaten werden an ganzen Solves geprüft
const SPECIAL_CANDIDATES = {
  [UF]:["U2 M' U2 M'", "U2 M U2 M"],
  [DB]:["M U2 M U2", "M' U2 M' U2"],
  [FU]:["D M' U R2 U' M U R2 U' D' M2", "D M U R2 U' M' U R2 U' D' M2"],
  [BD]:["M2 D U R2 U' M' U R2 U' M D'", "M2 D U R2 U' M U R2 U' M' D'"],
};
const conj = (s, alg) => s ? `${s} ${alg} ${C.join(C.invert(P(s)))}` : alg;
function edgeSeq(list, special){
  return list.map((t, k) => {
    const u = (k % 2 === 1 && t in MSLICE) ? MSLICE[t] : t;
    return u in special ? special[u] : conj(setups[u], 'M2');
  });
}
const cornerSeq = list => list.map(i => conj(OP.corners[i], OP.cornerAlg));
function solveSeq(scr, special, par){
  const m = C.memo(scr, null, 'm2');
  const seq = edgeSeq(m.edges.idx, special);
  if(m.parity) seq.push(par.alg);
  seq.push(...cornerSeq(m.corners.idx));
  return seq.join(' ');
}
const solvedBy = (scr, seq) => C.isSolved(C.apply(C.apply(S0, P(scr)), P(seq)));
const gen = (n, par) => { const a = []; while(a.length < n){ const s = C.randomScramble(); if(C.memo(s, null, 'm2').parity === par) a.push(s); } return a; };
const evenScr = gen(250, false), oddScr = gen(250, true);

// 1. Sonderfälle wählen: jede Kombination an Solves ohne Parität prüfen
let special = null;
const keys = Object.keys(SPECIAL_CANDIDATES);
const combos = keys.reduce((acc, k) => acc.flatMap(o => SPECIAL_CANDIDATES[k].map(a => Object.assign({}, o, {[k]:a}))), [{}]);
for(const sp of combos){ if(evenScr.every(s => solvedBy(s, solveSeq(s, sp, {alg:''})))){ special = sp; break; } }
if(!special) throw new Error('Keine passenden Algorithmen für die M-Schicht-Ziele');

// 2. Parität (ungerade Zahl Kanten-Buchstaben): nach den Kanten, vor den Ecken
const PARITY_CANDIDATES = ["D' L2 D M2 D' L2 D", "D L2 D' M2 D L2 D'", "U' F2 U M2 U' F2 U", "U F2 U' M2 U F2 U'"]
  .flatMap(x => [x + ' ' + OP.parityAlg, OP.parityAlg + ' ' + x, x]);
let parity = null;
for(const alg of PARITY_CANDIDATES){ if(oddScr.every(s => solvedBy(s, solveSeq(s, special, {alg})))){ parity = {alg}; break; } }
if(!parity) throw new Error('Kein Paritäts-Algorithmus gefunden');

console.log('Buffer', L[BUF], '(DF), Tauschplatz', L[UB], '(UB)');
console.log('Kanten:', Object.entries(setups).map(([i, s]) => L[i] + ':' + (s || '–')).join('  '));
console.log('M-Schicht:', Object.entries(special).map(([i, a]) => L[i] + ': ' + a).join(' | '));
console.log('Parität:', parity.alg);
console.log('500 Solves (250 mit Parität) geprüft: alle gelöst');
const data = {buffer:BUF, swap:UB, alg:'M2', setups, special, mslice:MSLICE, parityAlg:parity.alg};
fs.writeFileSync(root + '/js/m2-data.js', '/* Automatisch erzeugt und geprüft mit tools/gen-m2.js. Nicht von Hand bearbeiten. */\nwindow.M2_DATA = ' + JSON.stringify(data) + ';\n');
