// Prüft den Website-Ordner public/ vor dem Hochladen:
// - jede lokale Datei aus index.html (src/href), manifest.webmanifest und sw.js (FILES) existiert,
// - jede JS-Datei in public/js und jedes <script> aus index.html steht in sw.js (sonst fehlt sie offline),
// - keine Dateien, die nicht ins Web gehören (Notizen, Node-Kram), liegen in public/.
// Ausführen: node tools/check-site.js
const fs = require('fs'), P = require('path');
const root = P.resolve(process.argv[2] || P.join(__dirname, '..', 'public'));
let fail = 0; const bad = m => { fail++; console.log('FEHLT/FALSCH:', m); };
const read = f => fs.readFileSync(P.join(root, f), 'utf8');
const exists = f => fs.existsSync(P.join(root, f.split(/[?#]/)[0]));

const html = read('index.html');
const refs = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map(m => m[1])
  .filter(u => !/^(?:[a-z]+:|#|\/\/)/i.test(u));
refs.forEach(u => { if(!exists(u)) bad('index.html verweist auf ' + u); });

const man = JSON.parse(read('manifest.webmanifest'));
(man.icons || []).forEach(i => { if(!exists(i.src)) bad('manifest-Icon ' + i.src); });
if(man.start_url && !exists(man.start_url.replace(/^\.\//, '') || 'index.html')) bad('manifest start_url ' + man.start_url);

const sw = read('sw.js');
const list = sw.match(/const FILES = \[([\s\S]*?)\];/);
if(!list){ bad('sw.js: FILES nicht gefunden'); }
const files = list ? [...list[1].replace(/\/\/.*$/gm, '').matchAll(/'([^']+)'/g)].map(m => m[1]) : [];
files.filter(f => f !== './').forEach(f => { if(!exists(f)) bad('sw.js FILES: ' + f); });
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
const jsDir = fs.readdirSync(P.join(root, 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f);
new Set([...scripts, ...jsDir]).forEach(f => { if(!files.includes(f)) bad('nicht in sw.js FILES: ' + f); });
jsDir.forEach(f => { if(!scripts.includes(f)) bad('nicht in index.html eingebunden: ' + f); });

const walk = d => fs.readdirSync(d, {withFileTypes:true}).flatMap(e => e.isDirectory() ? walk(P.join(d, e.name)) : [P.join(d, e.name)]);
const all = walk(root).map(f => P.relative(root, f).replace(/\\/g, '/'));
all.filter(f => /(^|\/)(node_modules|\.git)\/|\.(md|log|tmp)$|(^|\/)package(-lock)?\.json$|\.env/i.test(f))
  .forEach(f => bad('gehört nicht in public/: ' + f));
const size = all.reduce((s, f) => s + fs.statSync(P.join(root, f)).size, 0);

console.log(`${all.length} Dateien, ${(size / 1048576).toFixed(1)} MB, ${files.length} im Offline-Cache, Cache-Version ${(sw.match(/VERSION = '([^']+)'/) || [])[1]}`);
console.log(fail ? `${fail} Problem(e)` : 'Alles ok');
process.exit(fail ? 1 : 0);
