const path = (a => { const P = require('path'), fs = require('fs'), d = P.resolve(a || P.join(__dirname, '..')); return fs.existsSync(P.join(d, 'js/cube.js')) ? d : P.join(d, 'public'); })(process.argv[2]);  // Website-Ordner (public/)
require(path + '/js/cube.js');
const C = globalThis.Cube;
let fail = 0; const ok = (c, m) => { if(!c){ fail++; console.log('FAIL', m); } };

// 1. R: FR-Kante [1,0,1] -> [1,1,0]
{
  const s = C.apply(C.solved(), 'R');
  const frF = C.LOC.findIndex(L => L.face==='F' && L.row===1 && L.col===2); // F-Sticker der FR-Kante
  const now = s.indexOf(frF);
  ok(C.LOC[now].p.join()==='1,1,0', 'R moves FR edge to UR, got ' + C.LOC[now].p);
}
// 2. scramble + inverse
for(let k=0;k<200;k++){
  const scr = C.randomScramble(25) + " Rw' Uw2 M E S x y z r' f2 M2";
  const s = C.apply(C.apply(C.solved(), scr), C.invert(scr));
  ok(s.every((v,i)=>v===i), 'inverse ' + scr);
}
// sexy move 6x = identity, T-perm twice = identity
ok(C.isSolved(C.apply(C.solved(), "R U R' U' ".repeat(6))), 'sexy^6');
// 3. Memo-Selbsttest: abstrakte Tauschs mit dem Buffer lösen den Würfel
function cwOrder(t, piece){ // sticker indices of a piece, ordered so that swaps keep orientation
  if(t==='e') return piece;
  const n = i => C.LOC[C.SPL.c[i]].n;
  const [a,b,c] = piece;
  const cross = (u,v)=>[u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
  const det = cross(n(a),n(b)).reduce((s,v,i)=>s+v*n(c)[i],0);
  return det > 0 ? [a,b,c] : [a,c,b];
}
function rotTo(order, first){ const k = order.indexOf(first); return order.slice(k).concat(order.slice(0,k)); }
for(const buf of Object.keys(C.MEMO_BUFFERS)){
  for(let k=0;k<300;k++){
    const scr = C.randomScramble(25);
    const m = C.memo(scr, null, buf);
    const B = C.MEMO_BUFFERS[buf];
    for(const t of ['e','c']){
      // content[i] = sticker index currently at position i
      const content = []; for(let i=0;i<24;i++) content[i] = C.L2S[m.state[C.SPL[t][i]]].i;
      const pieceOf = i => C.PIECES[t][C.PID[t][i]];
      const list = t==='e' ? m.edges.idx : m.corners.idx;
      for(const tg of list){
        const bo = rotTo(cwOrder(t, pieceOf(B[t])), B[t]);
        const to = rotTo(cwOrder(t, pieceOf(tg)), tg);
        for(let j=0;j<bo.length;j++){ const x = content[bo[j]]; content[bo[j]] = content[to[j]]; content[to[j]] = x; }
      }
      ok(content.every((v,i)=>v===i), `memo ${buf} ${t} ${scr} -> ${list.join(',')}`);
    }
    ok((m.edges.idx.length%2)===(m.corners.idx.length%2), 'parity match');
  }
}
// Beispiel
const ex = C.memo("R U R' U'", null, 'op');
console.log('Beispiel R U R\' U\':', C.pairs(ex.edges.letters).join(' '), '|', C.pairs(ex.corners.letters).join(' '), 'Parität', ex.parity);
console.log(fail ? fail + ' Fehler' : 'Alles ok');
