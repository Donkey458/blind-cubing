/* Blind-Cubing: kleine SVG-Diagramme ohne Bibliothek (window.Charts). Regeln (dataviz-Skill):
   eine y-Achse, Linien 2px, Punkte >= 8px mit 2px Ring in Flächenfarbe, Balken <= 24px mit 4px runder Oberkante,
   Gitter haarfein und zurückhaltend, Referenzlinien gestrichelt in Textfarbe mit Name und Wert,
   Hover: Fadenkreuz (Linie) bzw. Balken als Trefferfläche, Tooltip mit Wert vor Name; Texte per textContent.
   Farben über CSS-Variablen --series-1..3 (hell/dunkel in app.css, mit validate_palette.js geprüft).

   Charts.line(host, {n, series:[{name, color, values, kind:'line'|'dot'}], refs:[{value, label}], yFmt, xLabel(i), tip(i) -> [[wert, name, color?]], title(i), height})
   Charts.bars(host, {labels, values, color, yFmt, tip(i) -> [[wert, name]], title(i), refs, height, xEvery})
   Beide zeichnen bei Größenänderung neu (ResizeObserver). */
(()=>{
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for(const k in attrs) e.setAttribute(k, attrs[k]); if(parent) parent.appendChild(e); return e; };
const txt = (s, attrs, parent) => { const t = el('text', attrs, parent); t.textContent = s; return t; };

function niceTicks(lo, hi, count){
  if(!(hi > lo)){ hi = lo + 1; }
  const raw = (hi - lo) / Math.max(1, count), p = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= raw) || 10 * p;
  const t0 = Math.floor(lo / step) * step, out = [];
  for(let v = t0; ; v += step){ out.push(+v.toFixed(10)); if(v >= hi - step * 1e-9 || out.length > 50) break; }   // letzter Tick >= Maximum
  return out;
}

/* Tooltip: eine Box je Diagramm, Zeilen „Wert  Name“ mit kurzem Linien-Schlüssel */
function tooltip(host){
  const tip = document.createElement('div'); tip.className = 'ch-tip'; tip.hidden = true; host.appendChild(tip);
  return {
    show(x, y, title, rows){
      tip.replaceChildren();
      if(title){ const h = document.createElement('div'); h.className = 'ch-tip-h'; h.textContent = title; tip.appendChild(h); }
      rows.forEach(([v, name, color]) => {
        const r = document.createElement('div'); r.className = 'ch-tip-r';
        if(color){ const k = document.createElement('i'); k.style.background = color; r.appendChild(k); }
        const b = document.createElement('b'); b.textContent = v; r.appendChild(b);
        const s = document.createElement('span'); s.textContent = name; r.appendChild(s);
        tip.appendChild(r);
      });
      tip.hidden = false;
      const W = host.clientWidth, tw = tip.offsetWidth, th = tip.offsetHeight;
      tip.style.left = Math.max(4, Math.min(W - tw - 4, x + (x + 14 + tw > W ? -tw - 14 : 14))) + 'px';
      tip.style.top = Math.max(4, y - th / 2) + 'px';
    },
    hide(){ tip.hidden = true; },
  };
}
/* Höhe: Steht der Host mit data-fill in einem Widget mit fester Höhe (.w-fixh, siehe widgets.js), füllt das
   Diagramm den Platz bis zum unteren Rand des Widgets; sonst gilt o.height. */
function fillH(host, def, extra){
  if(host.dataset.fill === undefined) return def;
  const w = host.closest('.w-fixh'); if(!w) return def;
  const avail = w.getBoundingClientRect().bottom - host.getBoundingClientRect().top - 16 - (extra || 0);
  return Math.max(100, Math.round(avail));
}
function observe(host, draw){
  if(host._chRO) host._chRO.disconnect();
  host._chDraw = draw;
  let w = 0;
  host._chRO = new ResizeObserver(() => { if(host.clientWidth && Math.abs(host.clientWidth - w) > 2){ w = host.clientWidth; draw(); } });
  host._chRO.observe(host);
  w = host.clientWidth; draw();
}
const cssVar = (host, v) => getComputedStyle(host).getPropertyValue(v).trim() || v;

function line(host, o){
  observe(host, () => drawLine(host, o));
}
function drawLine(host, o){
  host.replaceChildren(); host.classList.add('ch');
  const W = host.clientWidth || 600, H = fillH(host, o.height || 240, o.series.length >= 2 ? 26 : 0), M = {l:46, r:64, t:14, b:26};
  const pw = W - M.l - M.r, ph = H - M.t - M.b, n = o.n;
  if(n < 2){ const p = document.createElement('p'); p.className = 'ch-empty'; p.textContent = o.empty || T('Noch zu wenige Daten.'); host.appendChild(p); return; }
  const all = o.series.flatMap(s => s.values).filter(v => Number.isFinite(v));
  if(!all.length){ const p = document.createElement('p'); p.className = 'ch-empty'; p.textContent = o.empty || T('Noch zu wenige Daten.'); host.appendChild(p); return; }
  let lo = Math.min(...all), hi = Math.max(...all);
  if(o.cap && hi > o.cap) hi = o.cap;                 // Ausreißer oben abschneiden (werden als ▲ am Rand gezeigt)
  const pad = (hi - lo) * 0.06 || 1000; lo = Math.max(0, lo - pad); hi += pad;
  const ticks = niceTicks(lo, hi, 5); lo = Math.min(lo, ticks[0]); hi = Math.max(hi, ticks[ticks.length - 1]);
  const X = i => M.l + i * pw / (n - 1), Y = v => M.t + ph - (Math.min(v, hi) - lo) / (hi - lo) * ph;
  const svg = el('svg', {viewBox:`0 0 ${W} ${H}`, width:W, height:H, class:'ch-svg', role:'img', 'aria-label':o.label || T('Diagramm')}, host);
  // Gitter und y-Achse
  ticks.forEach(t => { const y = Y(t); el('line', {x1:M.l, x2:M.l + pw, y1:y, y2:y, class:'ch-grid'}, svg); txt(o.yFmt(t), {x:M.l - 8, y:y + 4, class:'ch-ax', 'text-anchor':'end'}, svg); });
  // x-Achse: wenige Beschriftungen
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(pw / 70))));
  for(let i = 0; i < n; i += every) txt(o.xLabel(i), {x:X(i), y:H - 6, class:'ch-ax', 'text-anchor':'middle'}, svg);
  // Referenzlinien (gestrichelt, Textfarbe, Name + Wert am Ende)
  (o.refs || []).forEach(r => {
    if(!Number.isFinite(r.value) || r.value < lo || r.value > hi) return;
    const y = Y(r.value); el('line', {x1:M.l, x2:M.l + pw, y1:y, y2:y, class:'ch-ref'}, svg);
    // Name und Wert links über der Linie (rechts sitzen die Namen der Linienenden)
    txt(`${r.label} ${o.yFmt(r.value, true)}`, {x:M.l + 4, y:y - 5, class:'ch-ref-t ch-ref-bg'}, svg);
  });
  // Reihen
  const endLabels = [];
  o.series.forEach(s => {
    const col = cssVar(host, s.color);
    if(s.kind === 'dot'){
      s.values.forEach((v, i) => {
        if(v === undefined || Number.isNaN(v)) return;
        if(v === Infinity){ txt('×', {x:X(i), y:M.t + 9, class:'ch-dnf', 'text-anchor':'middle'}, svg); return; }
        if(o.cap && v > hi) { el('path', {d:`M${X(i) - 4},${M.t + 7} L${X(i) + 4},${M.t + 7} L${X(i)},${M.t} Z`, fill:col, class:'ch-ring'}, svg); return; }
        el('circle', {cx:X(i), cy:Y(v), r:s.r || 4, fill:col, class:'ch-ring'}, svg);
      });
    } else {
      let d = '', pen = false;
      s.values.forEach((v, i) => { if(!Number.isFinite(v)){ pen = false; return; } d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(v).toFixed(1); pen = true; });
      if(d) el('path', {d, fill:'none', stroke:col, 'stroke-width':2, 'stroke-linejoin':'round', 'stroke-linecap':'round'}, svg);
      let li = s.values.length - 1; while(li >= 0 && !Number.isFinite(s.values[li])) li--;
      if(li >= 0){ el('circle', {cx:X(li), cy:Y(s.values[li]), r:4, fill:col, class:'ch-ring'}, svg); endLabels.push({y:Y(s.values[li]), x:X(li), name:s.name, col}); }
    }
  });
  // Namen an den Linienenden (nur wenn sie nicht kollidieren; sonst trägt die Legende)
  endLabels.sort((a, b) => a.y - b.y);
  // eine einzige Reihe braucht keinen Namen (der Titel sagt es)
  if(o.series.length > 1) endLabels.forEach((e, k) => { if(k && e.y - endLabels[k - 1].y < 13) return; txt(e.name, {x:e.x + 8, y:e.y + 4, class:'ch-end'}, svg); });
  // Hover: Fadenkreuz rastet auf den nächsten Index
  const cross = el('line', {x1:0, x2:0, y1:M.t, y2:M.t + ph, class:'ch-cross', visibility:'hidden'}, svg);
  const hit = el('rect', {x:M.l - 6, y:M.t, width:pw + 12, height:ph, fill:'transparent', tabindex:0, class:'ch-hit'}, svg);
  const tt = tooltip(host);
  const at = i => {
    i = Math.max(0, Math.min(n - 1, i)); const x = X(i);
    cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible');
    tt.show(x, M.t + ph / 3, o.title ? o.title(i) : '', o.tip(i));
    host._chIdx = i;
  };
  hit.addEventListener('pointermove', e => { const r = svg.getBoundingClientRect(); at(Math.round((e.clientX - r.left - M.l) / pw * (n - 1))); });
  hit.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); tt.hide(); });
  hit.addEventListener('focus', () => at(n - 1));
  hit.addEventListener('blur', () => { cross.setAttribute('visibility', 'hidden'); tt.hide(); });
  hit.addEventListener('keydown', e => { if(e.key === 'ArrowLeft' || e.key === 'ArrowRight'){ e.preventDefault(); at((host._chIdx ?? n - 1) + (e.key === 'ArrowLeft' ? -1 : 1)); } });
  // Legende (>= 2 Reihen)
  if(o.series.length >= 2){
    const lg = document.createElement('div'); lg.className = 'ch-legend';
    o.series.forEach(s => { const it = document.createElement('span'); const k = document.createElement('i'); k.className = s.kind === 'dot' ? 'dot' : 'ln'; k.style.background = cssVar(host, s.color); it.appendChild(k); it.appendChild(document.createTextNode(s.name)); lg.appendChild(it); });
    host.insertBefore(lg, svg);
  }
}

function bars(host, o){ observe(host, () => drawBars(host, o)); }
function drawBars(host, o){
  host.replaceChildren(); host.classList.add('ch');
  const n = o.values.length;
  if(!n || !o.values.some(v => v > 0)){ const p = document.createElement('p'); p.className = 'ch-empty'; p.textContent = o.empty || T('Noch zu wenige Daten.'); host.appendChild(p); return; }
  const W = host.clientWidth || 400, H = fillH(host, o.height || 200), M = {l:40, r:12, t:16, b:26};
  const pw = W - M.l - M.r, ph = H - M.t - M.b;
  const vals = o.values.filter(Number.isFinite);
  const lo = o.zero === false ? Math.min(...vals) * 0.9 : 0;
  const ticks = niceTicks(lo, Math.max(...vals), 3), hi = ticks[ticks.length - 1], base = ticks[0];
  const Y = v => M.t + ph - (v - base) / (hi - base) * ph;
  const band = pw / n, bw = Math.max(2, Math.min(24, band - 2)), col = cssVar(host, o.color || '--series-1');
  const svg = el('svg', {viewBox:`0 0 ${W} ${H}`, width:W, height:H, class:'ch-svg', role:'img', 'aria-label':o.label || T('Diagramm')}, host);
  ticks.forEach(t => { const y = Y(t); el('line', {x1:M.l, x2:M.l + pw, y1:y, y2:y, class:'ch-grid'}, svg); txt(o.yFmt(t), {x:M.l - 8, y:y + 4, class:'ch-ax', 'text-anchor':'end'}, svg); });
  const every = o.xEvery || Math.max(1, Math.ceil(n / Math.max(2, Math.floor(pw / 46))));
  for(let i = 0; i < n; i += every) txt(o.labels[i], {x:M.l + band * (i + 0.5), y:H - 6, class:'ch-ax', 'text-anchor':'middle'}, svg);
  (o.refs || []).forEach(r => {   // senkrechte Referenz bei Position r.at (Index, kann gebrochen sein)
    const x = M.l + band * (r.at + 0.5); el('line', {x1:x, x2:x, y1:M.t, y2:M.t + ph, class:'ch-ref'}, svg);
    txt(r.label, {x:x + 4, y:M.t + 8, class:'ch-ref-t ch-ref-bg'}, svg);
  });
  const tt = tooltip(host), barEls = [];
  o.values.forEach((v, i) => {
    const x = M.l + band * i + (band - bw) / 2;
    if(Number.isFinite(v) && v > base){
      const y = Y(v), h = M.t + ph - y, r = Math.min(4, bw / 2, h);
      barEls[i] = el('path', {d:`M${x},${M.t + ph} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${M.t + ph} Z`, fill:col, class:'ch-bar'}, svg);
    }
  });
  o.values.forEach((v, i) => {   // Trefferflächen über den ganzen Streifen (größer als der Balken)
    const hit = el('rect', {x:M.l + band * i, y:M.t, width:band, height:ph, fill:'transparent', class:'ch-hit'}, svg);
    const show = () => {
      tt.show(M.l + band * (i + 0.5), M.t + ph / 3, o.title ? o.title(i) : o.labels[i], o.tip(i));
      barEls.forEach((b, k) => b && b.classList.toggle('on', k === i));
    };
    hit.addEventListener('pointerenter', show); hit.addEventListener('pointermove', show);
    hit.addEventListener('pointerleave', () => { tt.hide(); barEls.forEach(b => b && b.classList.remove('on')); });
  });
}

window.Charts = {line, bars, niceTicks};
})();
