/* Blind-Cubing: Scramble aus Foto erkennen (Tesseract OCR als WebAssembly, ohne Worker).
   Die Engine (vendor/ocr, ca. 8 MB) wird erst beim ersten Foto per <script> geladen – das klappt auch über file://.
   Ablauf: Bild in mehreren Varianten aufbereiten (Canvas), jede mit Whitelist nur für Würfelzeichen erkennen,
   die Variante nehmen, die am meisten nach einem Scramble aussieht.
   Einbinden: <div class="ocr" data-ocr-target="ID-des-Textfelds"> (Knopf, Datei-Feld usw. werden ergänzt). */
(function(G){
'use strict';
const BASE = 'vendor/ocr/';
const WHITELIST = "URFDLBMESxyzw2'’‘´`";
let engineP = null;

function loadScript(src){
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => rej(new Error(T('Datei fehlt: ') + src));
    document.head.appendChild(s);
  });
}
function fromB64(s){ const bin = atob(s), u = new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i] = bin.charCodeAt(i); return u; }
async function gunzip(u8){
  const stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
function engine(status){
  if(engineP) return engineP;
  engineP = (async () => {
    status(T('Texterkennung wird geladen (einmalig ca. 8 MB) …'));
    if(!G.TesseractCore) await loadScript(BASE + 'tesseract-core-simd-lstm.wasm.js');
    if(!G.OCR_ENG_TRAINEDDATA_GZ) await loadScript(BASE + 'eng-traineddata.js');
    const M = await G.TesseractCore({});
    M.FS.writeFile('/eng.traineddata', await gunzip(fromB64(G.OCR_ENG_TRAINEDDATA_GZ)));
    G.OCR_ENG_TRAINEDDATA_GZ = null;
    const api = new M.TessBaseAPI();
    if(api.Init(null, 'eng', 1) !== 0) throw new Error(T('Texterkennung konnte nicht starten.'));
    api.SetVariable('tessedit_pageseg_mode', '6');          // ein Textblock
    api.SetVariable('tessedit_char_whitelist', WHITELIST);
    return {M, api};
  })();
  engineP.catch(() => { engineP = null; });
  return engineP;
}

/* ---------- Bild aufbereiten ---------- */
async function variants(blob){
  const bmp = await createImageBitmap(blob);
  // Größe: lange Seite höchstens 2000 px, kleine Bilder hochskalieren
  let s = Math.min(2000 / Math.max(bmp.width, bmp.height), 3);
  if(bmp.width * s < 900) s = Math.min(3, 900 / bmp.width);
  const w = Math.max(1, Math.round(bmp.width * s)), h = Math.max(1, Math.round(bmp.height * s));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d', {willReadFrequently: true});
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  const src = ctx.getImageData(0, 0, w, h).data;
  const n = w * h, lum = new Uint8Array(n), mn = new Uint8Array(n), sat = new Uint8Array(n);
  for(let i=0, p=0; i<n; i++, p+=4){
    const r = src[p], g = src[p+1], b = src[p+2];
    lum[i] = (r*299 + g*587 + b*114) / 1000;
    const lo = Math.min(r,g,b), hi = Math.max(r,g,b);
    mn[i] = lo; sat[i] = hi - lo;
  }
  // Otsu-Schwelle für dunkle Schrift
  const hist = new Array(256).fill(0); for(let i=0;i<n;i++) hist[lum[i]]++;
  let sum = 0; for(let t=0;t<256;t++) sum += t*hist[t];
  let sumB = 0, wB = 0, best = 0, otsu = 128;
  for(let t=0;t<256;t++){ wB += hist[t]; if(!wB) continue; const wF = n - wB; if(!wF) break; sumB += t*hist[t];
    const mB = sumB/wB, mF = (sum-sumB)/wF, v = wB*wF*(mB-mF)*(mB-mF); if(v > best){ best = v; otsu = t; } }
  /* f liefert den Grauwert; mask (Schrift = 1) dient der Strich-Prüfung */
  const make = (f, isText) => {
    const img = ctx.createImageData(w, h), d = img.data, mask = new Uint8Array(n);
    for(let i=0, p=0; i<n; i++, p+=4){ const v = f(i); d[p] = d[p+1] = d[p+2] = v; d[p+3] = 255; mask[i] = isText(i, v) ? 1 : 0; }
    const c2 = document.createElement('canvas'); c2.width = w; c2.height = h; c2.getContext('2d').putImageData(img, 0, 0);
    return new Promise(res => c2.toBlob(b => res({blob:b, mask, w, h}), 'image/png'));
  };
  const dark = i => lum[i] <= otsu;
  return Promise.all([
    make(i => lum[i], dark),                                                  // Graustufen
    make(i => (mn[i] > 175 && sat[i] < 70) ? 0 : 255, (i,v) => v === 0),     // helle Schrift (z. B. weiß mit Rand)
    make(i => dark(i) ? 0 : 255, (i,v) => v === 0),                           // dunkle Schrift
    make(i => (mn[i] > 135 && sat[i] < 90) ? 0 : 255, (i,v) => v === 0),     // helle Schrift, Fotos
  ]);
}

/* ---------- Strich-Prüfung ----------
   Tesseract verschluckt Striche manchmal (z. B. "F'" wird "F"). Kleine, eigene Flecken oben in der Zeile
   sind Striche: Liegen sie in einem Buchstaben-Rahmen oder rechts neben einem Zeichen, ohne erkannten Strich,
   wird ein ' ergänzt. */
function components(mask, w, h){
  const lab = new Int32Array(w*h), comps = [], stack = [];
  for(let s=0; s<w*h; s++){
    if(!mask[s] || lab[s]) continue;
    const c = {x0:w, y0:h, x1:0, y1:0, n:0}; comps.push(c);
    lab[s] = comps.length; stack.push(s);
    while(stack.length){
      const p = stack.pop(), x = p % w, y = (p - x) / w;
      c.n++; if(x < c.x0) c.x0 = x; if(x > c.x1) c.x1 = x; if(y < c.y0) c.y0 = y; if(y > c.y1) c.y1 = y;
      if(x > 0 && mask[p-1] && !lab[p-1]){ lab[p-1] = lab[s]; stack.push(p-1); }
      if(x < w-1 && mask[p+1] && !lab[p+1]){ lab[p+1] = lab[s]; stack.push(p+1); }
      if(y > 0 && mask[p-w] && !lab[p-w]){ lab[p-w] = lab[s]; stack.push(p-w); }
      if(y < h-1 && mask[p+w] && !lab[p+w]){ lab[p+w] = lab[s]; stack.push(p+w); }
    }
  }
  return comps;
}
function repairPrimes(boxText, v){
  // Box-Text: "Zeichen links unten rechts oben seite", y von unten
  const sy = boxText.split('\n').map(l => l.split(' ')).filter(a => a.length >= 6)
    .map(a => ({ch:a[0], x0:+a[1], x1:+a[3], y0:v.h - +a[4], y1:v.h - +a[2]}));
  const letters = sy.filter(s => /[URFDLBMESxyz]/.test(s.ch));
  if(!letters.length) return null;
  const hs = letters.map(s => s.y1 - s.y0).sort((a,b) => a-b), H = hs[hs.length >> 1];
  if(H < 6) return null;
  // Polarität prüfen: Der Bildrand ist fast immer Hintergrund. Ist er überwiegend "Schrift", ist die Maske vertauscht.
  let edge = 0, tot = 0;
  for(let x=0; x<v.w; x+=2){ edge += v.mask[x] + v.mask[(v.h-1)*v.w + x]; tot += 2; }
  for(let y=0; y<v.h; y+=2){ edge += v.mask[y*v.w] + v.mask[y*v.w + v.w-1]; tot += 2; }
  const mask = edge / tot > 0.5 ? v.mask.map(b => 1 - b) : v.mask;
  const add = new Set();
  for(const c of components(mask, v.w, v.h)){
    const cw = c.x1 - c.x0 + 1, ch = c.y1 - c.y0 + 1;
    if(ch > 0.55*H || cw > 0.4*H || ch < 0.18*H || c.n < 0.01*H*H) continue;       // Größe eines Strichs
    const cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2;
    // passende Zeile: ein Buchstabe, dessen obere Hälfte den Fleck enthält
    const row = letters.filter(s => cy >= s.y0 - 0.15*H && cy <= s.y0 + 0.5*(s.y1 - s.y0));
    if(!row.length) continue;
    if(sy.some(s => /['’‘´`]/.test(s.ch) && cx >= s.x0 - 2 && cx <= s.x1 + 2 && cy >= s.y0 - 2 && cy <= s.y1 + 2)) continue; // schon erkannt
    // Zeichen links davon (oder der Rahmen, der den Fleck enthält)
    let best = -1, bd = Infinity;
    sy.forEach((s, i) => {
      if(Math.abs((s.y0 + s.y1)/2 - (row[0].y0 + row[0].y1)/2) > 0.8*H) return;
      const inside = cx >= s.x0 && cx <= s.x1;
      const d = inside ? 0 : cx - s.x1;
      if((inside || d > -2) && d < 0.6*H && d < bd){ bd = d; best = i; }
    });
    if(best >= 0 && /[URFDLBMESxyzw2]/.test(sy[best].ch)){
      const next = sy[best + 1];
      if(!(next && /['’‘´`]/.test(next.ch))) add.add(best);
    }
  }
  if(!add.size) return null;
  return sy.map((s, i) => s.ch + (add.has(i) ? "'" : '')).join('');
}

/* ---------- Text -> Züge ---------- */
function toMoves(text){
  // typografische Striche vereinheitlichen, doppelte Striche zusammenfassen, "Z" in Zahl-Position ist meist eine 2
  const t = String(text).replace(/[’‘´`′”“"]/g, "'").replace(/'{2,}/g, "'").replace(/([URFDLB]w?)Z/g, '$12');
  const re = /([URFDLBMESxyz])(w?)(2'|'2|2|')?/g;
  const toks = []; let m, used = 0;
  while((m = re.exec(t))){ toks.push(m[0].replace("'2", '2').replace("2'", '2')); used += m[0].length; }
  const junk = t.replace(/\s/g, '').length - used;
  let rep = 0;
  for(let i=1;i<toks.length;i++) if(toks[i][0] === toks[i-1][0]) rep++;
  return {toks, moves: toks.join(' '), count: toks.length, score: toks.length - 3*rep - junk};
}
/* Mehrheitsabstimmung: Ergebnisse mit der häufigsten Zuglänge werden Position für Position verglichen,
   bei Gleichstand entscheidet das Ergebnis mit der besten Bewertung. */
function consensus(results){
  const good = results.filter(r => r.count >= 3);
  if(!good.length) return results.sort((a,b) => b.score - a.score)[0];
  const byLen = {};
  good.forEach(r => { byLen[r.count] = (byLen[r.count] || 0) + 1; });
  const len = +Object.entries(byLen).sort((a,b) => b[1] - a[1] || b[0] - a[0])[0][0];
  const pool = good.filter(r => r.count === len).sort((a,b) => b.score - a.score);
  if(pool.length < 2) return good.sort((a,b) => b.score - a.score)[0];
  const toks = [];
  for(let i=0;i<len;i++){
    const votes = new Map();
    pool.forEach((r, rank) => { const v = votes.get(r.toks[i]) || {n:0, rank}; v.n++; votes.set(r.toks[i], v); });
    toks.push([...votes.entries()].sort((a,b) => b[1].n - a[1].n || a[1].rank - b[1].rank)[0][0]);
  }
  return {...toMoves(toks.join(' ')), voters: pool.length, of: results.length};
}

async function recognize(blob, status){
  status = status || (() => {});
  const {M, api} = await engine(status);
  status(T('Bild wird aufbereitet …'));
  await new Promise(r => setTimeout(r, 20));
  const vs = await variants(blob);
  const results = [], runs = vs.length * 2;
  for(let k=0;k<vs.length;k++){
    M.FS.writeFile('/input', new Uint8Array(await vs[k].blob.arrayBuffer()));
    for(const wl of [WHITELIST, '']){
      status(T('Erkenne Text … ({0}/{1})', results.length + 1, runs));
      await new Promise(r => setTimeout(r, 20));   // Anzeige aktualisieren lassen
      api.SetVariable('tessedit_char_whitelist', wl);
      api.SetImageFile(1, 0);
      api.Recognize(null);
      let text = api.GetUTF8Text(), repaired = false;
      const fixed = repairPrimes(api.GetBoxText(0), vs[k]); if(fixed){ text = fixed; repaired = true; }
      results.push({...toMoves(text), text, variant:k, whitelist:!!wl, repaired});
    }
  }
  api.SetVariable('tessedit_char_whitelist', WHITELIST);
  const best = consensus(results);
  best.all = results;
  return best;
}

/* ---------- Oberfläche ---------- */
function setup(box){
  const target = document.getElementById(box.dataset.ocrTarget);
  box.innerHTML = `<button type="button" class="ocr-btn"><svg viewBox="0 0 24 24"><path d="M9 4h6l1.5 2H20a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h3.5zm3 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"/></svg>${T('Aus Foto erkennen')}</button>
    <input type="file" accept="image/*" hidden>
    <span class="ocr-status"></span>
    <img class="ocr-prev" alt="${T('Foto')}" hidden>`;
  const btn = box.querySelector('.ocr-btn'), inp = box.querySelector('input'), st = box.querySelector('.ocr-status'), prev = box.querySelector('.ocr-prev');
  const status = t => { st.textContent = t; };
  async function run(file){
    if(!file || !/^image\//.test(file.type)){ status(T('Bitte ein Bild wählen.')); return; }
    if(prev.src) URL.revokeObjectURL(prev.src);
    prev.src = URL.createObjectURL(file); prev.hidden = false;
    btn.disabled = true;
    try{
      const r = await recognize(file, status);
      if(!r || !r.count){ status(T('Keine Züge erkannt. Tipp: Bild enger zuschneiden, nur das Scramble.')); return; }
      target.value = r.moves;
      target.dispatchEvent(new Event('input', {bubbles:true}));
      status(T('{0} Züge erkannt – bitte mit dem Foto vergleichen und bei Bedarf korrigieren.', r.count));
    }catch(e){
      status(T('Fehler: ') + (e && e.message || e));
    }finally{ btn.disabled = false; inp.value = ''; }
  }
  btn.addEventListener('click', () => inp.click());
  inp.addEventListener('change', () => run(inp.files[0]));
  // Bild ins Feld ziehen
  [box, target].forEach(el => {
    el.addEventListener('dragover', e => { if([...e.dataTransfer.items].some(i => i.kind === 'file')) e.preventDefault(); });
    el.addEventListener('drop', e => { const f = [...e.dataTransfer.files].find(f => /^image\//.test(f.type)); if(f){ e.preventDefault(); run(f); } });
  });
  box._ocrRun = run;
}
document.querySelectorAll('.ocr[data-ocr-target]').forEach(setup);
// Bild aus der Zwischenablage (Strg+V), wenn ein Foto-Feld sichtbar ist
document.addEventListener('paste', e => {
  const file = [...(e.clipboardData ? e.clipboardData.items : [])].find(i => i.kind === 'file' && /^image\//.test(i.type));
  if(!file) return;
  const box = [...document.querySelectorAll('.ocr[data-ocr-target]')].find(b => b.offsetParent !== null);
  if(!box) return;
  e.preventDefault();
  box._ocrRun(file.getAsFile());
});

// Für Tests im Browser: _engine und _variants
G.ScrambleOCR = {recognize, toMoves, _engine: engine, _variants: variants};
})(window);
