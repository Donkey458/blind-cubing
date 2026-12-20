/* Blind-Cubing: Zwei-Phasen-Löser (Kociemba) für WCA-artige 3x3-Scrambles aus einem zufälligen Zustand.
   Ablauf: zufälliger lösbarer Würfelzustand -> Lösung suchen -> Scramble = Lösung rückwärts.
   Phase 1 bringt den Würfel in die Untergruppe <U, D, R2, L2, F2, B2> (Ecken und Kanten orientiert, Mittelschicht-Kanten
   in der Mittelschicht), Phase 2 löst ihn dort. Tabellen werden beim ersten Aufruf von init() gebaut (~0,5–1 s),
   darum ruft die App init() verzögert im Hintergrund auf und nimmt bis dahin Zufallszüge.
   Ergebnis: im Schnitt etwa 20 Züge, höchstens 22.
   Würfelchen nach Kociemba: Ecken URF UFL ULB UBR DFR DLF DBL DRB, Kanten UR UF UL UB DR DF DL DB FR FL BL BR.
   Läuft auch in Node (Test: tools/test-solver.js). */
(G => {
'use strict';
const FACES = 'URFDLB';
// Grundzüge als Würfelchen-Permutation + Orientierung (Zustand * Zug)
const BASIC = {
  U:{cp:[3,0,1,2,4,5,6,7], co:[0,0,0,0,0,0,0,0], ep:[3,0,1,2,4,5,6,7,8,9,10,11], eo:[0,0,0,0,0,0,0,0,0,0,0,0]},
  R:{cp:[4,1,2,0,7,5,6,3], co:[2,0,0,1,1,0,0,2], ep:[8,1,2,3,11,5,6,7,4,9,10,0], eo:[0,0,0,0,0,0,0,0,0,0,0,0]},
  F:{cp:[1,5,2,3,0,4,6,7], co:[1,2,0,0,2,1,0,0], ep:[0,9,2,3,4,8,6,7,1,5,10,11], eo:[0,1,0,0,0,1,0,0,1,1,0,0]},
  D:{cp:[0,1,2,3,5,6,7,4], co:[0,0,0,0,0,0,0,0], ep:[0,1,2,3,5,6,7,4,8,9,10,11], eo:[0,0,0,0,0,0,0,0,0,0,0,0]},
  L:{cp:[0,2,6,3,4,1,5,7], co:[0,1,2,0,0,2,1,0], ep:[0,1,10,3,4,5,9,7,8,2,6,11], eo:[0,0,0,0,0,0,0,0,0,0,0,0]},
  B:{cp:[0,1,3,7,4,5,2,6], co:[0,0,1,2,0,0,2,1], ep:[0,1,2,11,4,5,6,10,8,9,3,7], eo:[0,0,0,1,0,0,0,1,0,0,1,1]},
};
const id = () => ({cp:[0,1,2,3,4,5,6,7], co:[0,0,0,0,0,0,0,0], ep:[0,1,2,3,4,5,6,7,8,9,10,11], eo:[0,0,0,0,0,0,0,0,0,0,0,0]});
function mul(a, b){
  const r = {cp:[], co:[], ep:[], eo:[]};
  for(let i = 0; i < 8; i++){ r.cp[i] = a.cp[b.cp[i]]; r.co[i] = (a.co[b.cp[i]] + b.co[i]) % 3; }
  for(let i = 0; i < 12; i++){ r.ep[i] = a.ep[b.ep[i]]; r.eo[i] = (a.eo[b.ep[i]] + b.eo[i]) % 2; }
  return r;
}
// 18 Züge: m = Seite*3 + (Potenz-1), Seiten in der Reihenfolge U R F D L B
const MV = [];
FACES.split('').forEach(f => { let c = BASIC[f]; MV.push(c); c = mul(c, BASIC[f]); MV.push(c); c = mul(c, BASIC[f]); MV.push(c); });
const P2 = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16];   // Phase-2-Züge: U U2 U' D D2 D' R2 L2 F2 B2
const NAME = m => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

/* ---------- Koordinaten ---------- */
const FACT = [1]; for(let i = 1; i <= 12; i++) FACT[i] = FACT[i - 1] * i;
const Cnk = (n, k) => k < 0 || k > n ? 0 : FACT[n] / FACT[k] / FACT[n - k];
const getTwist = c => { let t = 0; for(let i = 0; i < 7; i++) t = t * 3 + c.co[i]; return t; };
function setTwist(t){ const c = id(); let s = 0; for(let i = 6; i >= 0; i--){ c.co[i] = t % 3; s += c.co[i]; t = (t / 3) | 0; } c.co[7] = (3 - s % 3) % 3; return c; }
const getFlip = c => { let t = 0; for(let i = 0; i < 11; i++) t = t * 2 + c.eo[i]; return t; };
function setFlip(t){ const c = id(); let s = 0; for(let i = 10; i >= 0; i--){ c.eo[i] = t & 1; s += c.eo[i]; t >>= 1; } c.eo[11] = s & 1; return c; }
// Mittelschicht-Kanten (8..11): welche 4 der 12 Plätze sie belegen (0..494)
function getSlice(c){ let r = 0, k = 0; for(let i = 0; i < 12; i++) if(c.ep[i] >= 8){ k++; r += Cnk(i, k); } return r; }
function setSlice(r){
  const pos = []; for(let k = 4; k >= 1; k--){ let i = k - 1; while(Cnk(i + 1, k) <= r) i++; r -= Cnk(i, k); pos.unshift(i); }
  const c = id(); let s = 8, o = 0;
  for(let i = 0; i < 12; i++) c.ep[i] = pos.includes(i) ? s++ : o++;
  return c;
}
function rankPerm(a){ const n = a.length; let r = 0; for(let i = 0; i < n; i++){ let k = 0; for(let j = i + 1; j < n; j++) if(a[j] < a[i]) k++; r += k * FACT[n - 1 - i]; } return r; }
function unrankPerm(r, n){ const pool = [...Array(n).keys()], a = []; for(let i = 0; i < n; i++){ const f = FACT[n - 1 - i], k = (r / f) | 0; r -= k * f; a.push(pool.splice(k, 1)[0]); } return a; }
const getCP = c => rankPerm(c.cp);
const setCP = r => { const c = id(); c.cp = unrankPerm(r, 8); return c; };
const getEP = c => rankPerm(c.ep.slice(0, 8));               // nur in Phase 2 (Kanten 0..7 auf Plätzen 0..7)
const setEP = r => { const c = id(); c.ep = unrankPerm(r, 8).concat([8, 9, 10, 11]); return c; };
const getSP = c => rankPerm(c.ep.slice(8).map(x => x - 8));   // Reihenfolge der Mittelschicht-Kanten
const setSP = r => { const c = id(); c.ep = [0, 1, 2, 3, 4, 5, 6, 7].concat(unrankPerm(r, 4).map(x => x + 8)); return c; };

/* ---------- Tabellen ---------- */
let T = null;
function moveTable(n, set, get, moves){
  const t = new Uint16Array(n * moves.length);
  for(let i = 0; i < n; i++){ const c = set(i); moves.forEach((m, j) => { t[i * moves.length + j] = get(mul(c, MV[m])); }); }
  return t;
}
// Abstand zum Ziel für ein Koordinaten-Paar (a, b): Breitensuche ab dem gelösten Paar
function pruneTable(na, nb, ta, tb, nm, a0, b0){
  const N = na * nb, d = new Int8Array(N).fill(-1), q = new Int32Array(N);
  let head = 0, tail = 0; d[b0 * na + a0] = 0; q[tail++] = b0 * na + a0;
  while(head < tail){
    const x = q[head++], a = x % na, b = (x / na) | 0, nd = d[x] + 1;
    for(let m = 0; m < nm; m++){
      const y = tb[b * nm + m] * na + ta[a * nm + m];
      if(d[y] < 0){ d[y] = nd; q[tail++] = y; }
    }
  }
  return d;
}
function init(){
  if(T) return;
  const all = [...Array(18).keys()], s = id();
  const t = {};
  t.twist = moveTable(2187, setTwist, getTwist, all);
  t.flip = moveTable(2048, setFlip, getFlip, all);
  t.slice = moveTable(495, setSlice, getSlice, all);
  t.cp = moveTable(40320, setCP, getCP, P2);
  t.ep = moveTable(40320, setEP, getEP, P2);
  t.sp = moveTable(24, setSP, getSP, P2);
  t.S0 = getSlice(s);
  t.pTS = pruneTable(2187, 495, t.twist, t.slice, 18, 0, t.S0);
  t.pFS = pruneTable(2048, 495, t.flip, t.slice, 18, 0, t.S0);
  t.pCS = pruneTable(40320, 24, t.cp, t.sp, 10, 0, 0);
  t.pES = pruneTable(40320, 24, t.ep, t.sp, 10, 0, 0);
  T = t;
}

/* ---------- Suche ---------- */
// Gleiche Seite nie zweimal hintereinander, Gegenseiten nur in einer Reihenfolge (U D, nicht D U)
const ok = (f, last) => last < 0 || (f !== last && f + 3 !== last);
function solve(c, maxLen){
  init();
  maxLen = maxLen || 21;
  const sol1 = [], sol2 = [];
  let best = null;
  const tw0 = getTwist(c), fl0 = getFlip(c), sl0 = getSlice(c);
  function phase2(cp, ep, sp, togo, last){
    if(togo === 0) return cp === 0 && ep === 0 && sp === 0;
    if(Math.max(T.pCS[sp * 40320 + cp], T.pES[sp * 40320 + ep]) > togo) return false;
    for(let j = 0; j < 10; j++){
      const f = (P2[j] / 3) | 0;
      if(!ok(f, last)) continue;
      sol2.push(P2[j]);
      if(phase2(T.cp[cp * 10 + j], T.ep[ep * 10 + j], T.sp[sp * 10 + j], togo - 1, f)) return true;
      sol2.pop();
    }
    return false;
  }
  function phase1(tw, fl, sl, togo, last){
    if(togo === 0){
      if(tw !== 0 || fl !== 0 || sl !== T.S0) return false;
      let x = c; sol1.forEach(m => { x = mul(x, MV[m]); });
      const cp = getCP(x), ep = getEP(x), sp = getSP(x);
      for(let d2 = 0; sol1.length + d2 <= maxLen; d2++){
        sol2.length = 0;
        if(phase2(cp, ep, sp, d2, last)){ best = sol1.concat(sol2); return true; }
      }
      return false;
    }
    if(Math.max(T.pTS[sl * 2187 + tw], T.pFS[sl * 2048 + fl]) > togo) return false;
    for(let m = 0; m < 18; m++){
      const f = (m / 3) | 0;
      if(!ok(f, last)) continue;
      sol1.push(m);
      if(phase1(T.twist[tw * 18 + m], T.flip[fl * 18 + m], T.slice[sl * 18 + m], togo - 1, f)) return true;
      sol1.pop();
    }
    return false;
  }
  for(let d1 = 0; d1 <= maxLen && !best; d1++){ sol1.length = 0; phase1(tw0, fl0, sl0, d1, -1); }
  return best;
}

/* ---------- Zufallszustand ---------- */
function rnd(n){
  try{ const a = new Uint32Array(1); (G.crypto || crypto).getRandomValues(a); return a[0] % n; }
  catch(_){ return Math.floor(Math.random() * n); }
}
const parity = a => { let p = 0; for(let i = 0; i < a.length; i++) for(let j = i + 1; j < a.length; j++) if(a[j] < a[i]) p ^= 1; return p; };
function randomState(){
  const c = setTwist(rnd(2187)), f = setFlip(rnd(2048));
  c.eo = f.eo;
  c.cp = unrankPerm(rnd(40320), 8);
  do{ c.ep = unrankPerm(rnd(FACT[12]), 12); } while(parity(c.ep) !== parity(c.cp));
  return c;
}
// Zustand eines Scrambles (für Tests): Züge in WCA-Schreibweise U R F D L B mit ' und 2
function fromMoves(str, start){
  let c = start || id();
  str.trim().split(/\s+/).filter(Boolean).forEach(t => { const f = FACES.indexOf(t[0]); const p = t[1] === '2' ? 1 : t[1] === "'" ? 2 : 0; c = mul(c, MV[f * 3 + p]); });
  return c;
}
const invert = sol => sol.slice().reverse().map(m => (m / 3 | 0) * 3 + [2, 1, 0][m % 3]);
/* WCA-artiges Scramble: zufälliger Zustand, gelöst und rückwärts. Bereits gelöste Zustände (fast nie) werden neu gezogen. */
function scramble(){
  for(;;){
    const sol = solve(randomState(), 22) || [];   // Grenze 22: Ø ~20 Züge, schnell (bei 21 dauert es manchmal über 1 s)
    if(sol.length >= 2) return invert(sol).map(NAME).join(' ');
  }
}

const isSolvedState = c => c.cp.every((v, i) => v === i) && c.ep.every((v, i) => v === i) && !c.co.some(Boolean) && !c.eo.some(Boolean);
const sameState = (a, b) => ['cp', 'co', 'ep', 'eo'].every(k => a[k].join() === b[k].join());
G.Solver = {init, apply:(c, str) => fromMoves(str, c), isSolvedState, sameState, ready:() => !!T, solve:(c, n) => (solve(c, n) || []).map(NAME).join(' '), scramble, fromMoves, randomState, _mul:mul, _id:id};
})(typeof window !== 'undefined' ? window : globalThis);
