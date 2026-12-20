/* Blind-Cubing: eigene Widgets (window.CustomW). Ein Widget ist eine Beschreibung
   {id, title, src, ev, sub, metric, view, range, group, color} und wird bei jedem Zeichnen frisch aus localStorage berechnet.
   src:   timer (Zeiten je Disziplin) | setups (Setup-Zeiten) | tracing | letters | activity (alles zusammen)
   view:  number (große Zahl mit Vergleich zum vorigen Zeitraum) | line (Verlauf) | bars (Balken je Tag/Woche)
   range: Tage ('1' = heute, '7', '30', '90', '365') oder 'all'; group: solve | day | week.
   Gespeichert werden die Beschreibungen in bld-layout-v1[seite].custom (widgets.js), also auch synchronisiert.
   CustomW.render(el, def) füllt eine Karte, CustomW.open(def, {onSave, onDelete}) öffnet den Baukasten. */
(()=>{
const DAY = 864e5;
const read = k => { try{ return JSON.parse(localStorage.getItem(k) || 'null'); }catch(_){ return null; } };
const TM = () => window.__timer;
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'})[c]);
const fmtMs = ms => ms === null || ms === undefined || Number.isNaN(ms) ? '–' : ms === Infinity ? 'DNF' : (TM() ? TM().fmt(ms) : (ms / 1000).toFixed(2));
const num = n => Number.isFinite(n) ? n.toLocaleString(I18N.loc) : '–';
const pctF = v => Number.isFinite(v) ? Math.round(v) + ' %' : '–';
const dayStart = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

/* ---------- Quellen und Kennzahlen ---------- */
const SRC = {
  timer:   {name:'Timer-Zeiten', timed:true},
  setups:  {name:'Setup-Training', timed:true},
  tracing: {name:'Tracing', timed:false},
  letters: {name:'Buchstaben-Training', timed:false},
  activity:{name:'Alles zusammen (Aktivität)', timed:false},
};
// kind: time = Zeitwert (kleiner ist besser), count = Anzahl, pct = Prozent, only = nur als Zahl
const METRICS = {
  count:{name:'Anzahl', kind:'count', src:['timer', 'setups', 'tracing', 'letters', 'activity']},
  best: {name:'Bestzeit', kind:'time', src:['timer', 'setups']},
  mean: {name:'Mittelwert', kind:'time', src:['timer', 'setups']},
  ao5:  {name:'ao5', kind:'time', n:5, src:['timer']},
  ao12: {name:'ao12', kind:'time', n:12, src:['timer', 'setups']},
  ao50: {name:'ao50', kind:'time', n:50, src:['timer']},
  ao100:{name:'ao100', kind:'time', n:100, src:['timer']},
  rate: {name:'Erfolgsquote (ohne DNF)', kind:'pct', src:['timer']},
  days: {name:'Aktive Tage', kind:'count', only:true, src:['activity']},
  streak:{name:'Tage in Folge', kind:'count', only:true, src:['activity']},
  tbest:{name:'Bestzeit (perfekte Runde)', kind:'time', only:true, src:['tracing']},
  tavg5:{name:'Ø letzte 5 perfekte Runden', kind:'time', only:true, src:['tracing']},
  acc:  {name:'Trefferquote', kind:'pct', only:true, src:['letters']},
  lavg: {name:'Ø Antwortzeit', kind:'time', only:true, src:['letters']},
};
const RANGES = [['1', 'Heute'], ['7', 'Letzte 7 Tage'], ['30', 'Letzte 30 Tage'], ['90', 'Letzte 90 Tage'], ['365', 'Letztes Jahr'], ['all', 'Alles']];
const VIEWS = [['number', 'Zahl'], ['line', 'Verlauf'], ['bars', 'Balken']];
const GROUPS = [['solve', 'je Versuch'], ['day', 'je Tag'], ['week', 'je Woche']];
const COLORS = [['--series-1', 'Blau'], ['--series-2', 'Orange'], ['--series-3', 'Türkis']];
const SETUP_SUB = [['all', 'Alle Steine'], ['e', 'Kanten (Old Pochmann)'], ['m', 'Kanten (M2)'], ['c', 'Ecken']];

/* Vorlagen für den schnellen Start */
const TEMPLATES = [
  {title:'3x3 ao12 Verlauf', src:'timer', ev:'333', metric:'ao12', view:'line', range:'90', group:'solve'},
  {title:'Solves pro Woche', src:'timer', ev:'all', metric:'count', view:'bars', range:'90', group:'week'},
  {title:'Heute trainiert', src:'activity', metric:'count', view:'number', range:'1'},
  {title:'3x3 Bestzeit (7 Tage)', src:'timer', ev:'333', metric:'best', view:'number', range:'7'},
  {title:'3BLD Erfolgsquote', src:'timer', ev:'333bf', metric:'rate', view:'number', range:'30'},
  {title:'Setup Ø pro Tag', src:'setups', sub:'all', metric:'mean', view:'bars', range:'30', group:'day'},
  {title:'Tracing-Runden pro Tag', src:'tracing', metric:'count', view:'bars', range:'30', group:'day'},
  {title:'Buchstaben-Trefferquote', src:'letters', metric:'acc', view:'number', range:'all'},
];
const metricsOf = src => Object.keys(METRICS).filter(k => METRICS[k].src.includes(src));
function normalize(d){
  d = Object.assign({src:'timer', ev:'333', sub:'all', metric:'mean', view:'number', range:'30', group:'day', color:'--series-1'}, d);
  if(!SRC[d.src]) d.src = 'timer';
  if(!METRICS[d.metric] || !METRICS[d.metric].src.includes(d.src)) d.metric = metricsOf(d.src)[0];
  if(METRICS[d.metric].only) d.view = 'number';
  if(d.group === 'solve' && (!SRC[d.src].timed || d.metric === 'count')) d.group = 'day';
  return d;
}

/* ---------- Daten ---------- */
const since = r => r === 'all' ? 0 : dayStart(Date.now() - (+r - 1) * DAY);
// Zeilen mit Datum: Zeit-Quellen {d, v}, Zähl-Quellen {d, n}
function rows(d){
  if(d.src === 'timer'){
    const T = read('bld-timer-v1'), out = [];
    ((T && T.sessions) || []).forEach(s => { const ev = s.event || '333'; if(d.ev !== 'all' && ev !== d.ev) return;
      (s.solves || []).forEach(x => out.push({d:x.d || 0, v:x.p === -1 ? Infinity : x.t + (x.p || 0)})); });
    return out.sort((a, b) => a.d - b.d);
  }
  if(d.src === 'setups'){
    const S = read('bld-setup-v1');
    return ((S && S.hist) || []).filter(h => d.sub === 'all' || h.t === d.sub).map(h => ({d:h.d || 0, v:h.ms}));
  }
  const A = App.activity(), keys = d.src === 'activity' ? null : [d.src];
  const out = Object.entries(A).map(([day, v]) => ({d:new Date(day + 'T12:00').getTime(), n:Object.entries(v || {}).filter(([k]) => !keys || keys.includes(k)).reduce((a, [, n]) => a + (n || 0), 0)}));
  if(d.src === 'activity'){   // Timer-Solves zählen mit (das Profil macht es genauso)
    const T = read('bld-timer-v1'), by = {};
    ((T && T.sessions) || []).forEach(s => (s.solves || []).forEach(x => { if(x.d){ const k = dayStart(x.d) + DAY / 2; by[k] = (by[k] || 0) + 1; } }));
    Object.entries(by).forEach(([t, n]) => out.push({d:+t, n}));
  }
  return out.filter(r => r.n > 0).sort((a, b) => a.d - b.d);
}
const fin = a => a.filter(Number.isFinite);
const mean = a => { const f = fin(a); return f.length ? f.reduce((x, y) => x + y, 0) / f.length : NaN; };
const avgN = (vals, n) => vals.length < n ? NaN : (TM() ? TM().avgOf(vals.slice(-n)) : mean(vals.slice(-n)));
function value(d, R){   // Kennzahl über die Zeilen R
  const m = METRICS[d.metric], V = R.map(r => r.v);
  switch(d.metric){
    case 'count': return SRC[d.src].timed ? R.length : R.reduce((a, r) => a + r.n, 0);
    case 'best': { const f = fin(V); return f.length ? Math.min(...f) : NaN; }
    case 'mean': return mean(V);
    case 'rate': return V.length ? fin(V).length / V.length * 100 : NaN;
    default: return m.n ? (d.src === 'setups' ? (V.length >= m.n ? mean(V.slice(-m.n)) : NaN) : avgN(V, m.n)) : NaN;
  }
}
function special(d){   // Kennzahlen, die nicht aus Zeilen kommen
  if(d.metric === 'tbest' || d.metric === 'tavg5'){
    const Q = read('bld-cycquiz-v1') || {}, st = Q.st || {};
    const all = ['e', 'c', 'b'].map(k => st[k]).filter(Boolean);
    if(d.metric === 'tbest'){ const b = all.map(s => s.best).filter(Number.isFinite); return {v:b.length ? Math.min(...b) : NaN}; }
    const t = all.flatMap(s => (s.times || []).slice(-5)); return {v:t.length ? mean(t) : NaN};
  }
  if(d.metric === 'acc' || d.metric === 'lavg'){
    const s = (read('bld-letter-trainer-v1') || {}).stats || {};
    if(d.metric === 'acc') return {v:(s.ok + s.bad) ? s.ok / (s.ok + s.bad) * 100 : NaN, sub:T('{0} Antworten', num((s.ok || 0) + (s.bad || 0)))};
    return {v:(s.times || []).length ? mean(s.times) : NaN, sub:T('letzte {0} richtige', (s.times || []).length)};
  }
  if(d.metric === 'days' || d.metric === 'streak'){
    const set = new Set(rows({src:'activity'}).filter(r => r.d >= since(d.range)).map(r => App.day(r.d)));
    if(d.metric === 'days') return {v:set.size};
    let n = 0, t = Date.now(); if(!set.has(App.day(t))) t -= DAY;
    while(set.has(App.day(t))){ n++; t -= DAY; }
    return {v:n};
  }
  return null;
}
const fmtVal = (d, v) => { const k = METRICS[d.metric].kind; return k === 'time' ? fmtMs(v) : k === 'pct' ? pctF(v) : num(v); };

/* Gruppen (Tage/Wochen) im Zeitraum, älteste zuerst; höchstens ~120 Gruppen */
function buckets(d, R){
  const week = d.group === 'week', start = since(d.range) || (R.length ? dayStart(R[0].d) : dayStart(Date.now()));
  const keyOf = t => { const x = dayStart(t); if(!week) return x; const w = new Date(x); w.setDate(w.getDate() - (w.getDay() + 6) % 7); return w.getTime(); };
  const out = [], step = week ? 7 * DAY : DAY;
  for(let k = keyOf(start); k <= Date.now(); k = dayStart(k + step + DAY / 2)) out.push({k, R:[]});
  const map = new Map(out.map(b => [b.k, b]));
  R.forEach(r => { const b = map.get(keyOf(r.d)); if(b) b.R.push(r); });
  return out.slice(-120);
}

/* ---------- Zeichnen ---------- */
function render(el, def){
  const d = normalize(def), m = METRICS[d.metric], col = getComputedStyle(document.documentElement).getPropertyValue(d.color).trim() || 'currentColor';
  const sub = [T(SRC[d.src].name), d.src === 'timer' ? (d.ev === 'all' ? T('alle Disziplinen') : Puzzles.name(d.ev)) : d.src === 'setups' && d.sub !== 'all' ? T(SETUP_SUB.find(s => s[0] === d.sub)[1]) : '',
    T(m.name), m.only ? '' : T(RANGES.find(r => r[0] === d.range)[1])].filter(Boolean).join(' · ');
  el.classList.add('cw-card');
  el.innerHTML = `<div class="cw-head"><h2></h2><span class="small"></span></div><div class="cw-body"></div>`;
  el.querySelector('h2').textContent = d.title || T(m.name);
  el.querySelector('.cw-head .small').textContent = sub;
  const body = el.querySelector('.cw-body');
  if(d.view === 'number'){
    const sp = special(d);
    let v, extra = '';
    if(sp){ v = sp.v; extra = sp.sub || ''; }
    else {
      const all = rows(d), s0 = since(d.range), R = all.filter(r => r.d >= s0);
      v = value(d, R);
      if(d.range !== 'all'){   // Vergleich mit dem Zeitraum davor
        const len = Date.now() - s0, P = all.filter(r => r.d >= s0 - len && r.d < s0), pv = value(d, P);
        if(Number.isFinite(v) && Number.isFinite(pv) && P.length){
          const diff = v - pv, better = m.kind === 'time' ? diff < 0 : diff > 0;
          const txt = m.kind === 'time' ? fmtMs(Math.abs(diff)) : m.kind === 'pct' ? Math.round(Math.abs(diff)) + ' %' : num(Math.abs(diff));
          extra = diff === 0 ? T('gleich wie im Zeitraum davor') : `<span class="cw-trend ${better ? 'up' : 'down'}">${diff > 0 ? '▲' : '▼'} ${txt}</span> ${T('ggü. dem Zeitraum davor')}`;
        }
      }
      if(m.n && d.src === 'timer'){ const V = R.map(r => r.v), r2 = TM() ? TM().rolling(V, m.n, TM().avgOf).filter(Number.isFinite) : []; if(r2.length) extra = (extra ? extra + ' · ' : '') + T('Bester {0}: {1}', m.name, fmtMs(Math.min(...r2))); }
    }
    body.innerHTML = `<div class="cw-num" style="--cw:${esc(col)}">${esc(fmtVal(d, v))}</div><div class="cw-extra small">${extra}</div>`;
    return;
  }
  const host = document.createElement('div'); host.className = 'cw-chart'; host.dataset.fill = ''; body.appendChild(host);
  const all = rows(d), R = all.filter(r => r.d >= since(d.range));
  const empty = T('Noch keine Daten in diesem Zeitraum.');
  if(d.group === 'solve'){
    const V = R.map(r => r.v), n = m.n;
    const ser = n ? (d.src === 'setups' ? V.map((_, i) => i >= n - 1 ? mean(V.slice(i - n + 1, i + 1)) : NaN) : (TM() ? TM().rolling(V, n, TM().avgOf) : [])) : [];
    const series = [{name:T('Zeit'), color:d.color, kind:'dot', values:V.map(v => v === Infinity ? NaN : v)}];
    if(n) series.push({name:m.name, color:d.color === '--series-2' ? '--series-1' : '--series-2', kind:'line', values:V.map((_, i) => ser[i] === undefined ? NaN : ser[i])});
    if(d.view === 'bars') return Charts.bars(host, {labels:V.map((_, i) => String(i + 1)), values:(n ? series[1].values : series[0].values).map(v => Number.isFinite(v) ? v : 0), color:d.color, height:200, yFmt:fmtMs, empty,
      title:i => R[i].d ? new Date(R[i].d).toLocaleString(I18N.loc, {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'}) : '#' + (i + 1), tip:i => [[fmtMs(V[i]), T('Zeit')]]});
    return Charts.line(host, {n:V.length, series, height:200, yFmt:fmtMs, empty, xLabel:i => String(i + 1),
      title:i => R[i].d ? new Date(R[i].d).toLocaleString(I18N.loc, {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'}) : '#' + (i + 1),
      tip:i => [[fmtMs(V[i]), T('Zeit')]].concat(n ? [[fmtMs(ser[i]), m.name]] : [])});
  }
  // je Tag/Woche: aoN wäre dort oft nicht berechenbar, darum Mittelwert
  const bd = m.n ? Object.assign({}, d, {metric:'mean'}) : d;
  const B = buckets(d, R), vals = B.map(b => b.R.length ? value(bd, b.R) : (m.kind === 'count' ? 0 : NaN));
  const lab = k => new Date(k).toLocaleDateString(I18N.loc, {day:'numeric', month:'short'});
  const title = i => d.group === 'week' ? T('Woche ab {0}', lab(B[i].k)) : new Date(B[i].k).toLocaleDateString(I18N.loc, {weekday:'short', day:'numeric', month:'short'});
  const yFmt = v => fmtVal(d, v), any = vals.some(v => Number.isFinite(v) && v !== 0);
  if(d.view === 'bars') return Charts.bars(host, {labels:B.map(b => lab(b.k)), values:any ? vals.map(v => Number.isFinite(v) ? v : 0) : [], color:d.color, height:200, yFmt, empty, title, tip:i => [[fmtVal(d, vals[i]), T(METRICS[bd.metric].name)]]});
  Charts.line(host, {n:any ? B.length : 0, series:[{name:T(METRICS[bd.metric].name), color:d.color, kind:'line', values:vals}], height:200, yFmt, empty, xLabel:i => lab(B[i].k), title, tip:i => [[fmtVal(d, vals[i]), T(METRICS[bd.metric].name)]]});
}

/* ---------- Baukasten (Dialog) ---------- */
let dlg = null;
// Schließen immer über shut(): das close-Ereignis kommt nicht in jedem Browser zuverlässig, die Tastatur bliebe sonst gesperrt
const shut = () => { if(dlg && dlg.open) dlg.close(); App.setModal(null); };
function open(def, cb){
  if(!dlg){ dlg = document.createElement('dialog'); dlg.className = 'cw-dlg'; document.body.appendChild(dlg); }
  let d = normalize(def || {});
  const isNew = !def;
  const opts = (list, cur) => list.map(([v, n]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(T(n))}</option>`).join('');
  const draw = () => {
    d = normalize(d);
    const m = METRICS[d.metric];
    dlg.innerHTML = `<form method="dialog" class="cw-form">
      <div class="dlg-head"><b>${isNew ? T('Eigenes Widget bauen') : T('Widget bearbeiten')}</b><button type="button" class="icon-btn" data-x aria-label="${T('Schließen')}">×</button></div>
      <div class="cw-grid"><div class="cw-fields">
      ${isNew ? `<label class="frow"><span>${T('Vorlage')}</span><select data-f="tpl"><option value="">${T('– eigene Auswahl –')}</option>${TEMPLATES.map((t, i) => `<option value="${i}">${esc(T(t.title))}</option>`).join('')}</select></label>` : ''}
      <label class="frow"><span>${T('Titel')}</span><input data-f="title" maxlength="40" placeholder="${esc(T(m.name))}" value="${esc(d.title || '')}"></label>
      <label class="frow"><span>${T('Daten')}</span><select data-f="src">${opts(Object.entries(SRC).map(([k, s]) => [k, s.name]), d.src)}</select></label>
      ${d.src === 'timer' ? `<label class="frow"><span>${T('Disziplin')}</span><select data-f="ev"><option value="all"${d.ev === 'all' ? ' selected' : ''}>${T('alle Disziplinen')}</option>${Puzzles.EVENTS.map(e => `<option value="${e.id}"${e.id === d.ev ? ' selected' : ''}>${esc(T(e.name))}</option>`).join('')}</select></label>` : ''}
      ${d.src === 'setups' ? `<label class="frow"><span>${T('Steine')}</span><select data-f="sub">${opts(SETUP_SUB, d.sub)}</select></label>` : ''}
      <label class="frow"><span>${T('Kennzahl')}</span><select data-f="metric">${opts(metricsOf(d.src).map(k => [k, METRICS[k].name]), d.metric)}</select></label>
      ${m.only ? '' : `<div class="frow"><span>${T('Ansicht')}</span><div class="seg" data-f="view">${VIEWS.map(([v, n]) => `<button type="button" data-v="${v}" class="${d.view === v ? 'on' : ''}">${T(n)}</button>`).join('')}</div></div>`}
      ${m.only && d.metric !== 'days' ? '' : `<label class="frow"><span>${T('Zeitraum')}</span><select data-f="range">${opts(RANGES, d.range)}</select></label>`}
      ${!m.only && d.view !== 'number' ? `<label class="frow"><span>${T('Gruppierung')}</span><select data-f="group">${opts(GROUPS.filter(([g]) => g !== 'solve' || (SRC[d.src].timed && d.metric !== 'count')), d.group)}</select></label>` : ''}
      <div class="frow"><span>${T('Farbe')}</span><div class="seg" data-f="color">${COLORS.map(([v, n]) => `<button type="button" data-v="${v}" class="${d.color === v ? 'on' : ''}" title="${T(n)}"><i class="cw-dot" style="background:var(${v})"></i>${T(n)}</button>`).join('')}</div></div>
      </div><div class="cw-prev"><div class="small">${T('Vorschau')}</div><div class="card cw-pv"></div></div></div>
      <div class="btnrow cw-btns">${!isNew && cb.onDelete ? `<button type="button" data-del class="danger">${T('Löschen')}</button>` : ''}<span style="flex:1"></span>
        <button type="button" data-x>${T('Abbrechen')}</button><button type="submit" class="primary">${isNew ? T('Hinzufügen') : T('Speichern')}</button></div></form>`;
    render(dlg.querySelector('.cw-pv'), d);
  };
  draw();
  dlg.onchange = e => {
    const f = e.target.dataset.f; if(!f) return;
    if(f === 'tpl'){ if(e.target.value !== ''){ d = Object.assign({color:d.color}, TEMPLATES[+e.target.value]); d.title = T(d.title); } }
    else if(f === 'title') d.title = e.target.value.trim();
    else d[f] = e.target.value;
    draw();
  };
  dlg.oninput = e => { if(e.target.dataset.f === 'title'){ d.title = e.target.value.trim(); const h = dlg.querySelector('.cw-pv h2'); if(h) h.textContent = d.title || T(METRICS[d.metric].name); } };
  dlg.onclick = e => {
    const sb = e.target.closest('.seg[data-f] button');
    if(sb){ d[sb.closest('.seg').dataset.f] = sb.dataset.v; draw(); return; }
    if(e.target.closest('[data-x]')){ shut(); return; }
    if(e.target.closest('[data-del]')){ if(confirm(T('Dieses Widget löschen?'))){ shut(); cb.onDelete(); } }
  };
  dlg.onsubmit = e => { e.preventDefault(); const out = normalize(d); shut(); cb.onSave(out); };
  dlg.onclose = () => App.setModal(null);
  dlg.oncancel = () => App.setModal(null);
  App.setModal({down(e){ if(e.key === 'Escape') shut(); }});
  dlg.showModal();
}

window.CustomW = {render, open, normalize, TEMPLATES, METRICS, SRC, _rows:rows, _value:value};
})();
