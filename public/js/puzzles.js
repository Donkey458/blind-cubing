/* Blind-Cubing: Puzzles für den Timer (Disziplinen und ihre Zufalls-Scrambles).
   3x3-Disziplinen (3x3, OH, 3BLD) nutzen Cube.randomScramble/parityScramble, haben Vorschau, Animation und Memo.
   Die anderen Puzzles bekommen zufällige Zugfolgen in WCA-Schreibweise (keine Random-State-Scrambles), nur als Text. */
(G => {
const EVENTS = [
  {id:'333',   name:'3x3'},
  {id:'222',   name:'2x2'},
  {id:'444',   name:'4x4'},
  {id:'555',   name:'5x5'},
  {id:'666',   name:'6x6'},
  {id:'777',   name:'7x7'},
  {id:'333oh', name:'3x3 OH'},
  {id:'333bf', name:'3BLD'},
  {id:'pyram', name:'Pyraminx'},
  {id:'skewb', name:'Skewb'},
  {id:'minx',  name:'Megaminx'},
];
const is333 = id => id === '333' || id === '333oh' || id === '333bf';
const name = id => (EVENTS.find(e => e.id === id) || EVENTS[0]).name;

function rnd(n){
  try{ const a = new Uint32Array(1); (G.crypto || crypto).getRandomValues(a); return a[0] % n; }
  catch(_){ return Math.floor(Math.random() * n); }
}
const AXIS = {U:0, D:0, R:1, L:1, F:2, B:2};

/* NxN: Züge (Seite, Tiefe). Tiefe 1 = R, 2 = Rw, 3 = 3Rw. Auf einer Achse kommt jede Schicht höchstens einmal
   hintereinander vor (sonst ließen sich Züge zusammenfassen). */
function nxn(n, len, faces, wide){
  const out = []; let run = [];   // Züge der aktuellen Achse
  while(out.length < len){
    const opts = [];
    faces.forEach(f => { opts.push([f, 1]); (wide[f] || 0) >= 2 && opts.push([f, 2]); (wide[f] || 0) >= 3 && opts.push([f, 3]); });
    const [f, d] = opts[rnd(opts.length)];
    if(run.length && AXIS[run[0][0]] !== AXIS[f]) run = [];
    if(run.some(m => m[0] === f && m[1] === d)) continue;
    run.push([f, d]);
    out.push((d === 3 ? '3' : '') + f + (d >= 2 ? 'w' : '') + ['', "'", '2'][rnd(3)]);
  }
  return out.join(' ');
}
const ALL = 'URFDLB'.split('');
const wideOf = (faces, d) => Object.fromEntries(ALL.map(f => [f, faces.includes(f) ? d : 1]));

function pyraminx(){
  const out = []; let last = '';
  while(out.length < 11){ const f = 'ULRB'[rnd(4)]; if(f === last) continue; last = f; out.push(f + ['', "'"][rnd(2)]); }
  'ulrb'.split('').forEach(t => { const r = rnd(3); if(r) out.push(t + (r === 2 ? "'" : '')); });
  return out.join(' ');
}
function skewb(){
  const out = []; let last = '';
  while(out.length < 9){ const f = 'RULB'[rnd(4)]; if(f === last) continue; last = f; out.push(f + ['', "'"][rnd(2)]); }
  return out.join(' ');
}
function megaminx(){
  const lines = [];
  for(let l = 0; l < 7; l++){
    const m = [];
    for(let k = 0; k < 10; k++) m.push((k % 2 ? 'D' : 'R') + (rnd(2) ? '++' : '--'));
    m.push(rnd(2) ? 'U' : "U'");
    lines.push(m.join(' '));
  }
  return lines.join('\n');
}

function scramble(id, par){
  switch(id){
    case '222': return nxn(2, 11, ['R','U','F'], {});
    case '444': return nxn(4, 40, ALL, wideOf(['U','R','F'], 2));
    case '555': return nxn(5, 60, ALL, wideOf(ALL, 2));
    case '666': return nxn(6, 80, ALL, Object.fromEntries(ALL.map(f => [f, 'URF'.includes(f) ? 3 : 2])));
    case '777': return nxn(7, 100, ALL, wideOf(ALL, 3));
    case 'pyram': return pyraminx();
    case 'skewb': return skewb();
    case 'minx': return megaminx();
    default: return G.Cube.parityScramble(par);
  }
}

G.Puzzles = {EVENTS, is333, name, scramble};
})(typeof window !== 'undefined' ? window : globalThis);
