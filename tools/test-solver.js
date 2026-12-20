/* Prüft den Zwei-Phasen-Löser (js/solver.js) gegen das Würfel-Modell aus js/cube.js.
   Aufruf: node tools/test-solver.js [Anzahl]   (Exit-Code 1 bei Fehlern)
   1. Zufalls-Zugfolge X -> Löser findet L -> Cube.apply(gelöst, X + L) muss gelöst sein (beide Modelle stimmen überein).
   2. Zufallszustände -> Scramble = Lösung rückwärts -> im Löser-Modell muss das Scramble genau diesen Zustand ergeben.
   3. Längen und Laufzeit. */
const path = require('path'), fs = require('fs');
let root = path.join(__dirname, '..');
if(fs.existsSync(path.join(root, 'public'))) root = path.join(root, 'public');
require(path.join(root, 'js', 'cube.js'));
require(path.join(root, 'js', 'solver.js'));
const N = +process.argv[2] || 200;
let bad = 0;
let t = Date.now();
Solver.init();
console.log(`Tabellen: ${Date.now() - t} ms`);

t = Date.now();
for(let k = 0; k < N; k++){
  const x = Cube.randomScramble(25), sol = Solver.solve(Solver.fromMoves(x));
  if(!Cube.isSolved(Cube.apply(Cube.solved(), x + ' ' + sol))){ bad++; if(bad < 5) console.log('Nicht gelöst:', x, '|', sol); }
}
console.log(`${N} Zufalls-Zugfolgen gelöst in ${Date.now() - t} ms`);

const same = (a, b) => ['cp', 'co', 'ep', 'eo'].every(k => a[k].join() === b[k].join());
const lens = [];
t = Date.now();
for(let k = 0; k < N; k++){
  const s = Solver.randomState(), sol = Solver.solve(s, 22);
  const inv = sol.split(' ').reverse().map(m => m[1] === "'" ? m[0] : m[1] === '2' ? m : m + "'").join(' ');
  if(!same(Solver.fromMoves(inv), s)){ bad++; if(bad < 5) console.log('Scramble passt nicht zum Zustand:', inv); }
  lens.push(sol.split(' ').length);
}
const ms = Date.now() - t;
console.log(`${N} Zufallszustände: Länge ${Math.min(...lens)}–${Math.max(...lens)} (Ø ${(lens.reduce((a, b) => a + b, 0) / N).toFixed(1)}), Ø ${(ms / N).toFixed(1)} ms je Scramble`);

const sc = Solver.scramble();
if(!/^([URFDLB]['2]? ?)+$/.test(sc)){ bad++; console.log('Scramble-Format falsch:', sc); }
console.log('Beispiel:', sc);
if(bad){ console.log(`${bad} Fehler`); process.exit(1); }
console.log('Alles ok');
