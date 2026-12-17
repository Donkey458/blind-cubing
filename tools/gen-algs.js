// Erzeugt js/alg-data.js: F2L per Suche, OLL/PLL aus Liste, alles geprüft.
const fs = require('fs');
const root = (a => { const P = require('path'), fs = require('fs'), d = P.resolve(a || P.join(__dirname, '..')); return fs.existsSync(P.join(d, 'js/cube.js')) ? d : P.join(d, 'public'); })(process.argv[2]);  // Website-Ordner (public/)
require(root + '/js/cube.js');
const C = globalThis.Cube;
const S0 = C.SOLVED_Z2;
const P = s => C.parse(s).out;
const norm = s => C.normalize(s, S0);
const U = [P('U'), P('U2'), P("U'")];
const UT = ['U', 'U2', "U'"];
const F2L_LOCS = C.LOC.filter(L => L.p[1] <= 0).map(L => L.i);
const ULOCS = C.LOC.filter(L => L.p[1] === 1 && L.face !== 'U').map(L=>L.i).concat(C.LOC.filter(L=>L.face==='U').map(L=>L.i));
const f2lOK = s => F2L_LOCS.every(i => s[i] === S0[i]);
const yellowTop = s => C.LOC.filter(L => L.face === 'U').every(L => C.LOC[s[L.i]].face === 'D');
const isS0 = s => s.every((v,i) => v === S0[i]);
const errs = [];
const withAUF = (k, alg) => C.join(C.simplify(P((k ? UT[k-1] + ' ' : '') + alg)));
const withAUF2 = (k, alg, m) => C.join(C.simplify(P((k ? UT[k-1] + ' ' : '') + alg + (m ? ' ' + UT[m-1] : ''))));

/* ===================== F2L Suche ===================== */
function f2lSearch(){
  const gensA = ["R","R'","R2","U","U'","U2"].map(t => ({t, f:t[0], to:C.movePerm(P(t)[0])}));
  const gensB = gensA.concat(["F","F'","F2"].map(t => ({t, f:t[0], to:C.movePerm(P(t)[0])})));
  // verfolgte Sticker: je ein Sticker pro F2L-Stein (y <= 0, keine Mitten)
  const cubies = {};
  C.LOC.forEach(L => { if(L.p[1] <= 0 && L.p.filter(v=>v!==0).length >= 2){ const k = L.p.join(); if(!(k in cubies)) cubies[k] = L.i; } });
  const pairC = cubies['1,-1,1'], pairE = cubies['1,0,1'];
  const others = Object.values(cubies).filter(i => i !== pairC && i !== pairE);
  const found = {}; // key -> {RU:[seq...], RUF:[...]} (nur minimal lange)
  function dfs(gens, depth, set){
    const seq = [];
    const pos = others.slice(), n = pos.length;
    let pc = pairC, pe = pairE;
    function rec(d, lastF){
      // prüfen
      let good = true;
      for(let i=0;i<n;i++) if(pos[i] !== others[i]){ good = false; break; }
      if(good && seq.length){
        const k = pc + ',' + pe;
        const e = found[k] = found[k] || {RU:null, RUF:null};
        const cur = e[set];
        if(!cur || cur.len > seq.length) e[set] = {len:seq.length, list:[seq.slice()]};
        else if(cur.len === seq.length && cur.list.length < 6) cur.list.push(seq.slice());
      }
      if(d === depth) return;
      for(const g of gens){
        if(g.f === lastF) continue;
        const save = pos.slice(), spc = pc, spe = pe;
        for(let i=0;i<n;i++) pos[i] = g.to[pos[i]];
        pc = g.to[pc]; pe = g.to[pe];
        seq.push(g.t);
        rec(d+1, g.f);
        seq.pop();
        for(let i=0;i<n;i++) pos[i] = save[i];
        pc = spc; pe = spe;
      }
    }
    rec(0, '');
  }
  console.time('RU'); dfs(gensA, 15, 'RU'); console.timeEnd('RU');
  console.time('RUF'); dfs(gensB, 10, 'RUF'); console.timeEnd('RUF');
  // Fälle bilden: Klassen unter U (nur Steine in der U-Schicht bewegen sich)
  const toU = C.movePerm(P('U')[0]);
  const keys = Object.keys(found).filter(k => k !== pairC + ',' + pairE);
  const seen = new Set(), cases = [];
  for(const k of keys){
    if(seen.has(k)) continue;
    const members = [];
    let [c,e] = k.split(',').map(Number);
    for(let r=0;r<4;r++){ members.push({k:c+','+e, r}); seen.add(c+','+e); c = toU[c]; e = toU[e]; }
    cases.push(members);
  }
  // Pro Fall: Lösungen (Umkehrung der gefundenen Folge) für jedes Mitglied, relativ zum Repräsentanten
  const out = [];
  for(const members of cases){
    const cand = []; // {alg, set, len, memberR}
    const uniq = new Set();
    for(const m of members){
      const e = found[m.k]; if(!e) continue;
      for(const set of ['RU','RUF']){
        if(!e[set]) continue;
        for(const seq of e[set].list){
          const sol = C.join(C.invert(P(seq.join(' '))));
          if(uniq.has(m.r+'|'+sol)) continue; uniq.add(m.r+'|'+sol);
          cand.push({sol, set, len:seq.length, r:m.r});
        }
      }
    }
    // Repräsentant = Mitglied mit kürzester Lösung (bei Gleichstand <R,U> bevorzugt)
    cand.sort((a,b) => a.len - b.len || (a.set==='RU'?0:1) - (b.set==='RU'?0:1));
    const best = cand[0];
    // Zustand des Repräsentanten: S0 · inverse(best)
    const X = C.apply(S0, C.invert(P(best.sol)));
    // Für alle Kandidaten den AUF bestimmen, mit dem sie von X aus lösen
    const algs = [];
    for(const c of cand){
      let ok = null;
      for(let k=0;k<4 && ok===null;k++){
        const alg = withAUF(k, c.sol);
        if(f2lOK(norm(C.apply(X, P(alg))))) ok = alg;
      }
      if(ok===null){ errs.push('F2L AUF nicht gefunden ' + c.sol); continue; }
      algs.push({alg:ok, set:c.set, len:P(ok).length});
    }
    // Varianten wählen: beste insgesamt, beste <R,U>, beste mit F, zweite <R,U>
    const pick = [];
    const add = a => { if(a && !pick.some(p=>p.alg===a.alg) && pick.length < 4) pick.push(a); };
    algs.sort((a,b)=>a.len-b.len);
    add(algs[0]);
    add(algs.find(a=>a.set==='RU'));
    add(algs.find(a=>a.set==='RUF' && /F/.test(a.alg)));
    add(algs.filter(a=>a.set==='RU')[1]);
    add(algs.filter(a=>a.set==='RUF' && /F/.test(a.alg))[1]);
    // Variante mit y': Algorithmen nur aus F und U werden zu R und U nach einer Rotation
    const tr = {F:'R', R:'B', L:'F', B:'L'};
    pick.slice().forEach(p => {
      const mv = P(p.alg);
      if(mv.every(m => 'FU'.includes(m.f)) && mv.some(m => m.f==='F'))
        pick.push({alg: "y' " + mv.map(m => C.toText({...m, f: tr[m.f] || m.f})).join(' '), set:'ROT', len:mv.length});
    });
    // Gruppe
    const cornerUp = C.LOC[X.indexOf(pairC)] ; // Achtung: pairC ist eine Platz-ID in S0, als Sticker-ID: S0[pairC]
    out.push({X, pick, best});
  }
  // Gruppen bestimmen
  const cid = S0[pairC], eid = S0[pairE];
  const res = out.map(o => {
    const cUp = C.LOC[o.X.indexOf(cid)].p[1] === 1;
    const eUp = C.LOC[o.X.indexOf(eid)].p[1] === 1;
    const g = cUp && eUp ? 0 : (!cUp && eUp ? 1 : (cUp && !eUp ? 2 : 3));
    return {g, algs:o.pick.map(p=>p.alg), len:o.pick[0].len};
  });
  const GN = ['Ecke und Kante oben', 'Ecke im Slot, Kante oben', 'Ecke oben, Kante im Slot', 'Beide im Slot'];
  res.sort((a,b)=> a.g-b.g || a.len-b.len);
  return res.map((r,i)=>({id:'F2L ' + (i+1), name:'F2L ' + (i+1), group:GN[r.g], algs:r.algs}));
}

/* ===================== OLL ===================== */
const OLL = [
 [1,'Punkt',["R U2 R2 F R F' U2 R' F R F'", "R U B' R B R2 U' R' F R F'"]],
 [2,'Punkt',["r U r' U2 r U2 R' U2 R U' r'", "F R U R' U' F' f R U R' U' f'"]],
 [3,'Punkt',["r' R2 U R' U r U2 r' U M'", "f R U R' U' f' U' F R U R' U' F'"]],
 [4,'Punkt',["M U' r U2 r' U' R U' R' M'", "f R U R' U' f' U F R U R' U' F'"]],
 [5,'Quadrat',["l' U2 L U L' U l", "r' U2 R U R' U r"]],
 [6,'Quadrat',["r U2 R' U' R U' r'", "l U2 L' U' L U' l'"]],
 [7,'Kleiner Blitz',["r U R' U R U2 r'", "l U L' U L U2 l'"]],
 [8,'Kleiner Blitz',["l' U' L U' L' U2 l", "r' U' R U' R' U2 r"]],
 [9,'Fisch',["R U R' U' R' F R2 U R' U' F'", "R' U' R U' R' U R' F R F' U R"]],
 [10,'Fisch',["R U R' U R' F R F' R U2 R'", "R U R' y R' F R U' R' F' R"]],
 [11,'Kleiner Blitz',["r U R' U R' F R F' R U2 r'", "M R U R' U R U2 R' U M'"]],
 [12,'Kleiner Blitz',["M' R' U' R U' R' U2 R U' R r'", "F R U R' U' F' U F R U R' U' F'"]],
 [13,'Springer',["F U R U' R2 F' R U R U' R'", "r U' r' U' r U r' F' U F"]],
 [14,'Springer',["R' F R U R' F' R F U' F'", "R' F R U R' F' R y' R U' R'"]],
 [15,'Springer',["l' U' l L' U' L U l' U l", "r' U' r R' U' R U r' U r"]],
 [16,'Springer',["r U r' R U R' U' r U' r'", "l U l' L U L' U' l U' l'"]],
 [17,'Punkt',["F R' F' R2 r' U R U' R' U' M'", "R U R' U R' F R F' U2 R' F R F'"]],
 [18,'Punkt',["r U R' U R U2 r2 U' R U' R' U2 r", "F R U R' U F' U2 F' L F L'"]],
 [19,'Punkt',["r' R U R U R' U' M' R' F R F'", "M U R U R' U' M' R' F R F'"]],
 [20,'Punkt',["r U R' U' M2 U R U' R' U' M'", "M' U2 M U2 M' U M U2 M' U2 M"]],
 [21,'Kreuz',["R U2 R' U' R U R' U' R U' R'", "R U R' U R U' R' U R U2 R'"]],
 [22,'Kreuz',["R U2 R2 U' R2 U' R2 U2 R", "R' U2 R2 U R2 U R2 U2 R'"]],
 [23,'Kreuz',["R2 D' R U2 R' D R U2 R", "R2 D R' U2 R D' R' U2 R'"]],
 [24,'Kreuz',["r U R' U' r' F R F'", "L F R' F' L' F R F'"]],
 [25,'Kreuz',["F' r U R' U' r' F R", "R' F R B' R' F' R B"]],
 [26,'Kreuz',["R U2 R' U' R U' R'", "L' U' L U' L' U2 L"]],
 [27,'Kreuz',["R U R' U R U2 R'", "L' U2 L U L' U L"]],
 [28,'Ecken richtig',["r U R' U' r' R U R U' R'", "M' U M U2 M' U M"]],
 [29,'Awkward',["R U R' U' R U' R' F' U' F R U R'", "M U R U R' U' R' F R F' M'"]],
 [30,'Awkward',["F R' F R2 U' R' U' R U R' F2", "F U R U2 R' U' R U2 R' U' F'"]],
 [31,'P',["R' U' F U R U' R' F' R", "S' L' U' L U L F' L' f"]],
 [32,'P',["L U F' U' L' U L F L'", "S R U R' U' R' F R f'"]],
 [33,'T',["R U R' U' R' F R F'", "F R U' R' U R U R' F'"]],
 [34,'C',["R U R2 U' R' F R U R U' F'", "R U R' U' B' R' F R F' B"]],
 [35,'Fisch',["R U2 R2 F R F' R U2 R'", "f R U R' U' f' R U R' U R U2 R'"]],
 [36,'W',["L' U' L U' L' U L U L F' L' F", "R' U' R U' R' U R U l U' R' U x"]],
 [37,'Fisch',["F R' F' R U R U' R'", "F R U' R' U' R U R' F'"]],
 [38,'W',["R U R' U R U' R' U' R' F R F'", "L U L' U L U' L' U' L' B L B'"]],
 [39,'Großer Blitz',["L F' L' U' L U F U' L'", "R B' R' U' R U B U' R'"]],
 [40,'Großer Blitz',["R' F R U R' U' F' U R", "L' B L U L' U' B' U L"]],
 [41,'Awkward',["R U R' U R U2 R' F R U R' U' F'", "R U' R' U2 R U y R U' R' U' F'"]],
 [42,'Awkward',["R' U' R U' R' U2 R F R U R' U' F'", "L' U L U2 L' U' y' L' U L U F"]],
 [43,'P',["F' U' L' U L F", "f' L' U' L U f"]],
 [44,'P',["F U R U' R' F'", "f R U R' U' f'"]],
 [45,'T',["F R U R' U' F'", "F' L' U' L U F"]],
 [46,'C',["R' U' R' F R F' U R"]],
 [47,'Kleines L',["R' U' R' F R F' R' F R F' U R", "F' L' U' L U L' U' L U F"]],
 [48,'Kleines L',["F R U R' U' R U R' U' F'", "R U2 R' U' R U R' U2 R' F R F'"]],
 [49,'Kleines L',["r U' r2 U r2 U r2 U' r", "R B' R2 F R2 B R2 F' R"]],
 [50,'Kleines L',["r' U r2 U' r2 U' r2 U r'", "R' F R2 B' R2 F' R2 B R'"]],
 [51,'Linie',["F U R U' R' U R U' R' F'", "f R U R' U' R U R' U' f'"]],
 [52,'Linie',["R U R' U R U' B U' B' R'", "R' F' U' F U' R U R' U R"]],
 [53,'Kleines L',["l' U2 L U L' U' L U L' U l", "r' U2 R U R' U' R U R' U r"]],
 [54,'Kleines L',["r U2 R' U' R U R' U' R U' r'", "l U2 L' U' L U L' U' L U' l'"]],
 [55,'Linie',["R' F R U R U' R2 F' R2 U' R' U R U R'", "R U2 R2 U' R U' R' U2 F R F'"]],
 [56,'Linie',["r' U' r U' R' U R U' R' U R r' U r", "F R U R' U' R F' r U R' U' r'"]],
 [57,'Ecken richtig',["R U R' U' M' U R U' r'", "R U R' U' r R' U R U' r'"]],
];
/* ===================== PLL ===================== */
const PLL = [
 ['Aa','Ecken',["x R' U R' D2 R U' R' D2 R2 x'", "x L2 D2 L' U' L D2 L' U L' x'"]],
 ['Ab','Ecken',["x R2 D2 R U R' D2 R U' R x'", "x L U' L D2 L' U L D2 L2 x'"]],
 ['E','Ecken',["x' R U' R' D R U R' D' R U R' D R U' R' D' x", "R2 U R' U' y R U R' U' R U R' U' R U R' y' R U' R2"]],
 ['Ua','Kanten',["M2 U M U2 M' U M2", "R U' R U R U R U' R' U' R2"]],
 ['Ub','Kanten',["M2 U' M U2 M' U' M2", "R2 U R U R' U' R' U' R' U R'"]],
 ['H','Kanten',["M2 U M2 U2 M2 U M2", "R2 U2 R U2 R2 U2 R2 U2 R U2 R2"]],
 ['Z','Kanten',["M' U M2 U M2 U M' U2 M2", "M2 U M2 U M' U2 M2 U2 M'"]],
 ['T','Nachbarn',["R U R' U' R' F R2 U' R' U' R U R' F'", "F R U' R' U R U R2 F' R U R U' R'"]],
 ['F','Nachbarn',["R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R", "R' U2 R' d' R' F' R2 U' R' U R' F R U' F"]],
 ['Ja','Nachbarn',["R' U L' U2 R U' R' U2 R L", "x R2 F R F' R U2 r' U r U2 x'"]],
 ['Jb','Nachbarn',["R U R' F' R U R' U' R' F R2 U' R'", "R U2 R' U' R U2 L' U R' U' L"]],
 ['Ra','Nachbarn',["R U' R' U' R U R D R' U' R D' R' U2 R'", "R U R' F' R U2 R' U2 R' F R U R U2 R'"]],
 ['Rb','Nachbarn',["R2 F R U R U' R' F' R U2 R' U2 R", "R' U2 R U2 R' F R U R' U' R' F' R2"]],
 ['Ga','Nachbarn',["R2 U R' U R' U' R U' R2 U' D R' U R D'", "R2 u R' U R' U' R u' R2 y' R' U R"]],
 ['Gb','Nachbarn',["R' U' R U D' R2 U R' U R U' R U' R2 D", "F' U' F R2 u R' U R U' R u' R2"]],
 ['Gc','Nachbarn',["R2 U' R U' R U R' U R2 U D' R U' R' D", "R2 u' R U' R U R' u R2 y R U' R'"]],
 ['Gd','Nachbarn',["R U R' U' D R2 U' R U' R' U R' U R2 D'", "f R f' R2 u' R U' R' U R' u R2"]],
 ['V','Diagonal',["R' U R' U' y R' F' R2 U' R' U R' F R F", "R' U R U' R' f' U' R U2 R' U' R U' R' f R"]],
 ['Y','Diagonal',["F R U' R' U' R U R' F' R U R' U' R' F R F'", "F R' F R2 U' R' U' R U R' F' R U R' U' F'"]],
 ['Na','Diagonal',["R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'", "L U' R U2 L' U R' L U' R U2 L' U R'"]],
 ['Nb','Diagonal',["R' U R U' R' F' U' F R U R' F R' F' R U' R", "r' D' F r U' r' F' D r2 U r' U' r' F r F'"]],
];

function verifyLL(list, kind){
  const res = [];
  const cases = list.map(([id, group, algs]) => {
    const A = algs[0];
    const bad = C.parse(A).bad; if(bad.length) errs.push(kind+' '+id+' Parse ' + bad);
    const X = norm(C.apply(S0, C.invert(P(A))));
    if(!f2lOK(X)) errs.push(kind + ' ' + id + ': F2L nicht erhalten');
    if(kind==='PLL' && !yellowTop(X)) errs.push('PLL ' + id + ': Orientierung nicht erhalten');
    if(kind==='OLL' && yellowTop(X)) errs.push('OLL ' + id + ': schon orientiert');
    return {id, group, X, algs};
  });
  const solves = (X, alg) => {
    for(let k=0;k<4;k++) for(let m=0;m<4;m++){
      let s = C.apply(X, k ? U[k-1] : []); s = C.apply(s, P(alg)); s = norm(s);
      if(kind==='OLL'){ if(m===0 && f2lOK(s) && yellowTop(s)) return [k,0]; }
      else { s = C.apply(s, m ? U[m-1] : []); if(isS0(norm(s))) return [k,m]; }
    }
    return null;
  };
  for(const c of cases){
    const final = [c.algs[0]];
    for(const alt of c.algs.slice(1)){
      if(C.parse(alt).bad.length){ errs.push(kind+' '+c.id+' Parse alt ' + alt); continue; }
      const r = solves(c.X, alt);
      if(!r){ errs.push(kind + ' ' + c.id + ': Variante passt nicht: ' + alt); continue; }
      final.push(withAUF2(r[0], alt, r[1]));
    }
    res.push({id: kind==='OLL' ? 'OLL ' + c.id : c.id + '-Perm', name: kind==='OLL' ? 'OLL ' + c.id : c.id + '-Perm', group: c.group, algs: final});
  }
  // alle Fälle verschieden?
  for(let i=0;i<cases.length;i++) for(let j=0;j<cases.length;j++){
    if(i!==j && solves(cases[i].X, cases[j].algs[0])) errs.push(kind + ': ' + cases[i].id + ' und ' + cases[j].id + ' sind derselbe Fall');
  }
  return {res, cases};
}
const oll = verifyLL(OLL, 'OLL');
const pll = verifyLL(PLL, 'PLL');

// Plausibilität OLL: Anzahl orientierter Kanten / Ecken
{
  const ucnt = (X, edge) => C.LOC.filter(L => L.face==='U' && !(L.row===1&&L.col===1) && ((L.row===1||L.col===1) === edge)).filter(L => C.LOC[X[L.i]].face==='D').length;
  oll.cases.forEach(c => {
    const e = ucnt(c.X, true), co = ucnt(c.X, false);
    const g = c.group;
    const expE = g==='Punkt' ? 0 : g==='Kreuz' ? 4 : 2;
    if(e !== expE) errs.push(`OLL ${c.id}: ${e} Kanten orientiert, erwartet ${expE}`);
    if(g==='Ecken richtig' && co!==4) errs.push(`OLL ${c.id}: Ecken nicht alle orientiert`);
    if(g==='Kreuz'){ const exp = {21:0,22:0,23:2,24:2,25:2,26:1,27:1}[c.id]; if(co!==exp) errs.push(`OLL ${c.id}: ${co} Ecken, erwartet ${exp}`); }
  });
  // PLL: Ecken/Kanten
  pll.cases.forEach(c => {
    const homeUpTo = (pred) => { for(let k=0;k<4;k++){ const s = C.apply(c.X, k?U[k-1]:[]); if(C.LOC.filter(L=>L.face==='U'&&pred(L)).every(L => C.LOC[C.HOME_Z2[s[L.i]]].p.join()===L.p.join())) return true; } return false; };
    const cornersOK = homeUpTo(L => L.row!==1 && L.col!==1), edgesOK = homeUpTo(L => (L.row===1) !== (L.col===1));
    if(c.group==='Kanten' && !cornersOK) errs.push('PLL ' + c.id + ': Ecken sollten gelöst sein');
    if(c.group==='Ecken' && !edgesOK) errs.push('PLL ' + c.id + ': Kanten sollten gelöst sein');
  });
}

const f2l = f2lSearch();
// F2L-Prüfung
f2l.forEach(c => {
  const X = norm(C.apply(S0, C.invert(P(c.algs[0]))));
  c.algs.forEach(a => { if(!f2lOK(norm(C.apply(X, P(a))))) errs.push('F2L ' + c.id + ' falsch: ' + a); });
});
console.log('F2L Fälle:', f2l.length, ' OLL:', oll.res.length, ' PLL:', pll.res.length);
console.log('F2L Varianten:', f2l.reduce((s,c)=>s+c.algs.length,0), ' OLL:', oll.res.reduce((s,c)=>s+c.algs.length,0), ' PLL:', pll.res.reduce((s,c)=>s+c.algs.length,0));
if(errs.length){ console.log(errs.join('\n')); }
const data = {F2L: f2l, OLL: oll.res, PLL: pll.res};
const out = '/* Automatisch erzeugt und geprüft (F2L per Suche, OLL/PLL gegen das Würfelmodell). Nicht von Hand bearbeiten. */\nwindow.ALG_DATA = ' + JSON.stringify(data, null, 0).replace(/\},\{/g, '},\n{') + ';\n';
fs.writeFileSync(root + '/js/alg-data.js', out);
console.log('geschrieben');
