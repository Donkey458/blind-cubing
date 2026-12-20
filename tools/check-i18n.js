/* Prüft, ob alle deutschen Texte aus T('…') in den JS-Dateien eine englische Übersetzung in js/lang-en.js haben.
   Aufruf: node tools/check-i18n.js [Projekt- oder public-Ordner]   (Exit-Code 1, wenn etwas fehlt)
   Erkannt werden nur feste Texte (T('…'), T("…"), T(`…` ohne ${…})). Texte aus index.html prüft der Browser:
   Englisch einstellen, alle Tabs öffnen, I18N.missing ansehen. */
const fs = require('fs'), path = require('path');
let root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
if(fs.existsSync(path.join(root, 'public', 'index.html'))) root = path.join(root, 'public');
const jsDir = path.join(root, 'js');

global.window = {};
require(path.join(jsDir, 'lang-en.js'));
const EN = global.window.I18N_EN;

// Wörter, die in beiden Sprachen gleich bleiben dürfen (kein Eintrag nötig)
const SAME = /^(DNF|OK|Single|Solve|Solves|Tracing|Memo|ao\d+|mo3|[A-Z]|[\d\s.,:·–+×%-]*)$/;
const SKIP = new Set(['lang-en.js', 'i18n.js', 'alg-data.js', 'op-data.js']);
const re = /\bT\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g;
const unesc = s => s.replace(/\\(['"`\\])/g, '$1').replace(/\\n/g, '\n');

const missing = [];
let total = 0;
for(const f of fs.readdirSync(jsDir).filter(f => f.endsWith('.js') && !SKIP.has(f)).sort()){
  const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
  for(const m of src.matchAll(re)){
    if(m[1] === '`' && m[2].includes('${')) continue;
    const key = unesc(m[2]);
    total++;
    if(!(key in EN) && !SAME.test(key)) missing.push(`${f}:${src.slice(0, m.index).split('\n').length}  ${key}`);
  }
}
if(missing.length){
  console.log(`Fehlende englische Texte (${missing.length} von ${total}):`);
  [...new Set(missing)].forEach(l => console.log('  ' + l));
  process.exit(1);
}
console.log(`${total} Texte geprüft, alle übersetzt.`);
