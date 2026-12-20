/* Blind-Cubing: Profil-Dashboard (#pP)
   Liest die gespeicherten Daten aller Bereiche (nur lesen) und fasst sie zusammen. Wird bei jedem Öffnen des Tabs neu berechnet.
   Quellen: bld-timer-v1 (Solves mit Datum d), bld-cycquiz-v1 (.st je Steinart), bld-letter-trainer-v1 (.stats),
   bld-memo-v1, gespeicherte Scrambles (App.savedScrambles) und das Aktivitäts-Log (App.activity, je Tag). */
(()=>{
const $ = id => document.getElementById(id);
const read = k => { try{ return JSON.parse(localStorage.getItem(k) || 'null'); }catch(_){ return null; } };
const TM = () => window.__timer;                  // avgOf, rolling, fmt aus timer.js
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const num = n => n.toLocaleString(I18N.loc);
const pct = (a, b) => b ? Math.round(a / b * 100) + ' %' : '–';
const sec = ms => ms === null || ms === undefined ? '–' : App.fmtSec(ms) + ' s';
const val = s => s.p === -1 ? Infinity : s.t + s.p;
const minFin = arr => { const f = arr.filter(v => v !== undefined && v !== Infinity && !isNaN(v)); return f.length ? Math.min(...f) : null; };
const tfmt = ms => ms === null ? '–' : TM().fmt(ms);

function timerStats(){
  const D = read('bld-timer-v1'), out = {'333':{n:0, dnf:0, best:null, ao5:null, ao12:null, mean:null}, '333bf':{n:0, ok:0, best:null}, other:{}};
  const days = {}, list333 = [];
  if(!D || !Array.isArray(D.sessions)) return {out, days, list333};
  const all333 = [];
  D.sessions.forEach(s => {
    const ev = !s.event || s.event === '333' ? '333' : s.event, vals = (s.solves || []).map(val);
    (s.solves || []).forEach(x => { if(x.d){ const k = App.day(x.d); days[k] = (days[k] || 0) + 1; } });
    if(ev === '333'){
      all333.push(...vals);
      (s.solves || []).forEach(x => { if(x.d) list333.push({d:x.d, v:val(x)}); });
      if(vals.length >= 5){ const b = minFin(TM().rolling(vals, 5, TM().avgOf)); if(b !== null && (out['333'].ao5 === null || b < out['333'].ao5)) out['333'].ao5 = b; }
      if(vals.length >= 12){ const b = minFin(TM().rolling(vals, 12, TM().avgOf)); if(b !== null && (out['333'].ao12 === null || b < out['333'].ao12)) out['333'].ao12 = b; }
    } else if(ev !== '333bf'){
      // weitere Disziplinen (2x2, 4x4, OH, …): Anzahl, Bestzeit, bester ao5
      const o = out.other[ev] = out.other[ev] || {n:0, best:null, ao5:null};
      o.n += vals.length;
      const b = minFin(vals); if(b !== null && (o.best === null || b < o.best)) o.best = b;
      if(vals.length >= 5){ const a = minFin(TM().rolling(vals, 5, TM().avgOf)); if(a !== null && (o.ao5 === null || a < o.ao5)) o.ao5 = a; }
    } else {
      out['333bf'].n += vals.length;
      out['333bf'].ok += vals.filter(v => v !== Infinity).length;
      const b = minFin(vals); if(b !== null && (out['333bf'].best === null || b < out['333bf'].best)) out['333bf'].best = b;
    }
  });
  const o = out['333'], fin = all333.filter(v => v !== Infinity);
  o.n = all333.length; o.dnf = all333.length - fin.length; o.best = minFin(all333);
  o.mean = fin.length ? fin.reduce((a, b) => a + b, 0) / fin.length : null;
  return {out, days, list333};
}

/* Tage mit Aktivität: Timer-Solves + Aktivitäts-Log */
function activityDays(timerDays){
  const act = App.activity(), days = {};
  Object.entries(timerDays).forEach(([d, n]) => { days[d] = {timer:n}; });
  Object.entries(act).forEach(([d, o]) => { days[d] = Object.assign(days[d] || {}, o); });
  const total = d => Object.values(days[d] || {}).reduce((a, b) => a + b, 0);
  return {days, total};
}
function streak(total){
  let n = 0; const d = new Date();
  if(!total(App.day(d))) d.setDate(d.getDate() - 1);   // heute noch nichts: Serie bis gestern zählt
  while(total(App.day(d))){ n++; d.setDate(d.getDate() - 1); }
  return n;
}
/* Kalender der letzten 18 Wochen (Spalten = Wochen, Mo oben) */
function heatmap(days, total, WEEKS){
  WEEKS = WEEKS || 18;
  const today = new Date(); today.setHours(12, 0, 0, 0);
  const start = new Date(today); const wd = (today.getDay() + 6) % 7;   // 0 = Montag
  start.setDate(today.getDate() - wd - (WEEKS - 1) * 7);
  const vals = [];
  for(let w = 0; w < WEEKS; w++) for(let r = 0; r < 7; r++){
    const d = new Date(start); d.setDate(start.getDate() + w * 7 + r);
    vals.push({d, k:App.day(d), v: d > today ? -1 : total(App.day(d))});
  }
  const max = Math.max(1, ...vals.map(x => x.v));
  const lvl = v => v <= 0 ? 0 : Math.min(4, Math.ceil(v / max * 4));
  const label = x => {
    const o = days[x.k] || {}, parts = [];
    if(o.timer) parts.push(T('{0} Solves', o.timer)); if(o.tracing) parts.push(T('{0} Tracing', o.tracing));
    if(o.letters) parts.push(T('{0} Buchstaben', o.letters)); if(o.setups) parts.push(T('{0} Setups', o.setups)); if(o.memo) parts.push(T('{0} Memo', o.memo));
    return x.d.toLocaleDateString(I18N.loc, {weekday:'short', day:'numeric', month:'short'}) + ': ' + (parts.join(', ') || T('nichts'));
  };
  const cells = vals.map(x => x.v < 0 ? '<i class="fut"></i>' : `<i class="l${lvl(x.v)}" title="${esc(label(x))}"></i>`).join('');
  const months = [];
  for(let w = 0; w < WEEKS; w++){ const d = vals[w * 7].d; if(w === 0 || d.getDate() <= 7) months.push(`<span style="grid-column:${w + 1}">${d.toLocaleDateString(I18N.loc, {month:'short'})}</span>`); }
  return `<div class="pf-heat" style="--wk:${WEEKS}"><div class="pf-months">${months.join('')}</div><div class="pf-grid">${cells}</div>
    <div class="pf-legend">${T('weniger')} <i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i> ${T('mehr')}</div></div>`;
}

const tile = (v, k, sub) => `<div class="pf-tile"><div class="v">${v}</div><div class="k">${T(k)}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div>`;
const card = (title, tab, rows, empty) => `<div class="card pf-card"><div class="pf-ch"><h2>${T(title)}</h2><a href="#${tab}" data-go="${tab}">${T('öffnen →')}</a></div>` +
  (empty ? `<p class="pf-empty">${T(empty)}</p>` : `<dl>${rows.map(([k, v]) => `<dt>${T(k)}</dt><dd>${v}</dd>`).join('')}</dl>`) + '</div>';

/* Wochen (Montag) der letzten n Wochen, älteste zuerst */
function weeks(n){
  const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  const out = []; for(let k = n - 1; k >= 0; k--){ const w = new Date(d); w.setDate(d.getDate() - 7 * k); out.push(w); }
  return out;
}
const weekOf = t => { const d = new Date(t); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return App.day(d); };
const wLabel = w => w.toLocaleDateString(I18N.loc, {day:'numeric', month:'numeric'});
const chartCard = (title, sub, id, extra) => `<div class="card pf-card"><div class="pf-ch"><h2>${T(title)}</h2><span class="small">${T(sub)}</span></div>${extra || ''}<div id="${id}" data-fill></div></div>`;

function render(){
  if(!TM()) return;
  const {out, days: tDays, list333} = timerStats(), t3 = out['333'], tb = out['333bf'];
  const {days, total} = activityDays(tDays);
  const oEv = Puzzles.EVENTS.filter(e => out.other[e.id]), oN = oEv.reduce((a, e) => a + out.other[e.id].n, 0);
  const Qz = read('bld-cycquiz-v1') || {}, st = Qz.st || {e:{n:Qz.rounds || 0, clean:Qz.perfect || 0, best:null}, c:{n:0, clean:0, best:null}};
  const sb = st.b || {n:0, clean:0, best:null, times:[]};
  const LtAll = read('bld-letter-trainer-v1') || {}, Lt = LtAll.stats || {ok:0, bad:0, best:0, times:[]};
  const Mm = read('bld-memo-v1') || {tries:0, ok:0};
  const saved = App.savedScrambles ? App.savedScrambles().length : 0;
  const active = Object.keys(days).filter(d => total(d) > 0).sort();
  const Su = read('bld-setup-v1') || {hist:[]}, suH = Su.hist || [], suAvg = suH.length ? suH.reduce((a, h) => a + h.ms, 0) / suH.length : null;
  const su12 = suH.slice(-12), su12Avg = su12.length >= 12 ? su12.reduce((a, h) => a + h.ms, 0) / 12 : null;
  const trainings = (st.e.n || 0) + (st.c.n || 0) + (sb.n || 0) + (Lt.ok || 0) + (Lt.bad || 0) + (Mm.tries || 0);
  const last = active.length ? new Date(active[active.length - 1] + 'T12:00').toLocaleDateString(I18N.loc, {weekday:'long', day:'numeric', month:'long'}) : null;
  const lt = Lt.times || [], ltAvg = lt.length ? lt.reduce((a, b) => a + b, 0) / lt.length : null;
  const ser = k => getComputedStyle($('pfGrid')).getPropertyValue(k).trim();
  const HW = innerWidth >= 1000 ? 30 : 18;   // am PC mehr Wochen im Kalender

  $('pfSub').textContent = last ? T('Zuletzt aktiv: {0}', last) : T('Noch keine Aktivität – leg im Timer oder im Training los.');
  /* ---- Widgets (Reihenfolge, Größe und Sichtbarkeit stellt der Nutzer über „Anpassen“ ein) ---- */
  const err = Object.entries(Lt.err || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const parts = [
    ['tiles', `<div class="pf-tiles">` +
      tile(num(t3.n + tb.n + oN), 'Solves gestoppt', T('{0} × 3x3 · {1} × blind', num(t3.n), num(tb.n)) + (oN ? T(' · {0} × andere', num(oN)) : '')) +
      tile(num(active.length), 'aktive Tage') +
      tile(num(streak(total)), 'Tage in Folge', streak(total) ? T('weiter so!') : '') +
      tile(num(trainings), 'Trainings-Runden', T('Tracing und Buchstaben')) + `</div>`],
    ['activity', `<div class="card pf-card"><div class="pf-ch"><h2>${T('Aktivität')}</h2><span class="small">${T('letzte {0} Wochen · Maus drüber für Details', HW)}</span></div>${heatmap(days, total, HW)}
      <div class="pf-mini"><div><h3>${T('Solves pro Woche')}</h3><div id="pfWkSolves"></div></div><div><h3>${T('Tracing-Runden pro Woche')}</h3><div id="pfWkTracing"></div></div><div><h3>${T('Buchstaben pro Woche')}</h3><div id="pfWkLetters"></div></div></div></div>`],
    ['progress', chartCard('3x3-Fortschritt', 'Mittel und Bestzeit je Woche, alle Sessions', 'pfProg')],
    ['traceProg', chartCard('Tracing-Fortschritt', 'Zeiten deiner letzten perfekten Runden', 'pfTrace')],
    ['c333', card('3x3 (Timer)', 'timer', [
      ['Solves', num(t3.n)], ['Bestzeit', tfmt(t3.best)], ['Bester ao5', tfmt(t3.ao5)], ['Bester ao12', tfmt(t3.ao12)],
      ['Mittel aller Solves', tfmt(t3.mean)], ['DNF', num(t3.dnf)]], t3.n ? '' : 'Noch keine 3x3-Solves. Im Timer: Leertaste halten und loslassen.')],
    ['blind', card('Blind (3BLD)', 'timer', [
      ['Versuche', num(tb.n)], ['Erfolge', `${num(tb.ok)} (${pct(tb.ok, tb.n)})`], ['Bestzeit', tfmt(tb.best)]],
      tb.n ? '' : 'Noch keine Blind-Solves. Im Timer oben auf „3BLD“ umstellen.')],
    ['puzzles', card('Weitere Puzzles', 'timer', oEv.map(e => { const o = out.other[e.id]; return [e.name, T('{0} Solves · Beste {1}', num(o.n), tfmt(o.best)) + (o.ao5 !== null ? ' · ao5 ' + tfmt(o.ao5) : '')]; }),
      oN ? '' : 'Noch keine Zeiten mit anderen Puzzles. Im Timer oben die Disziplin wählen (2x2, 4x4, OH, …).')],
    ['tracing', card('Tracing', 'cycle', [
      ['Kanten', T('{0} Runden · {1} perfekt', num(st.e.n || 0), num(st.e.clean || 0))], ['Bestzeit Kanten', sec(st.e.best)],
      ['Ecken', T('{0} Runden · {1} perfekt', num(st.c.n || 0), num(st.c.clean || 0))], ['Bestzeit Ecken', sec(st.c.best)],
      ['Kanten + Ecken', T('{0} Runden · {1} perfekt', num(sb.n || 0), num(sb.clean || 0))], ['Bestzeit Kanten + Ecken', sec(sb.best)],
      ['Serie perfekter Runden', num(Qz.streak || 0)]], (st.e.n || st.c.n || sb.n) ? '' : 'Noch keine Runde. Im Tab „Tracing“ verfolgst du die Buchstaben Schritt für Schritt.')],
    ['letters', card('Buchstabenschema', 'trainer', [
      ['Antworten', num((Lt.ok || 0) + (Lt.bad || 0))], ['Trefferquote', pct(Lt.ok || 0, (Lt.ok || 0) + (Lt.bad || 0))],
      ['Beste Serie', num(Lt.best || 0)], ['Ø Antwortzeit', ltAvg === null ? '–' : sec(ltAvg)]],
      (Lt.ok || Lt.bad) ? '' : 'Noch nichts geübt.')],
    ['errors', `<div class="card pf-card"><div class="pf-ch"><h2>${T('Deine Fehler-Buchstaben')}</h2><a href="#trainer" data-go="trainer">${T('üben →')}</a></div>` +
      (err.length ? '<div id="pfErr" data-fill></div>' : '<p class="pf-empty">' + T('Noch keine Fehler im Buchstaben-Training.') + '</p>') + '</div>'],
    ['setups', card('Setup-Training', 'setups', [['Buchstaben', num(suH.length)], ['Ø pro Buchstabe', sec(suAvg)], ['Ø letzte 12', sec(su12Avg)]],
      suH.length ? '' : 'Noch nicht gespielt. Im Tab „Setups“ bringst du Sticker auf Zeit zum Tauschplatz.')],
    ['collection', card('Sammlung', 'saved', [['Gespeicherte Scrambles', num(saved)]])],
  ];
  const grid = $('pfGrid'), acc = $('pfAccount');
  [...grid.children].forEach(c => { if(c !== acc) c.remove(); });
  parts.forEach(([id, html]) => { const t = document.createElement('template'); t.innerHTML = html.trim(); const el = t.content.firstElementChild; el.dataset.w = id; grid.appendChild(el); });
  W_.apply();

  /* ---- Diagramme ---- */
  const W = weeks(12), wk = W.map(w => App.day(w));   // W = Wochen (nicht das Widget-Layout W_)
  const sumWeek = kind => wk.map(k => Object.entries(days).filter(([d]) => weekOf(d + 'T12:00') === k).reduce((a, [, o]) => a + (o[kind] || 0), 0));
  const mini = (id, kind, name) => { const v = sumWeek(kind); Charts.bars($(id), {labels:W.map(wLabel), values:v, color:'--series-1', height:120, xEvery:4, label:T('{0} pro Woche', name),
    empty:T('noch nichts'), yFmt:x => num(Math.round(x)), title:i => T('Woche ab {0}', W[i].toLocaleDateString(I18N.loc, {day:'numeric', month:'long'})), tip:i => [[num(v[i]), name]]}); };
  mini('pfWkSolves', 'timer', T('Solves')); mini('pfWkTracing', 'tracing', T('Tracing-Runden')); mini('pfWkLetters', 'letters', T('Antworten'));
  // 3x3: Mittel und Beste je Woche (nur Wochen mit Solves)
  const byW = new Map(); list333.forEach(x => { const k = weekOf(x.d); if(!byW.has(k)) byW.set(k, []); byW.get(k).push(x.v); });
  const pk = [...byW.keys()].sort().slice(-26);
  const pMean = pk.map(k => { const f = byW.get(k).filter(Number.isFinite); return f.length ? f.reduce((a, b) => a + b, 0) / f.length : NaN; });
  const pBest = pk.map(k => { const f = byW.get(k).filter(Number.isFinite); return f.length ? Math.min(...f) : NaN; });
  const secF = ms => ms / 1000 >= 60 ? TM().fmt(ms).replace(/[.,]\d+$/, '') : Math.round(ms / 1000) + ' s';
  Charts.line($('pfProg'), {n:pk.length, height:230, label:T('3x3-Fortschritt je Woche'), empty:T('Ab 2 Wochen mit 3x3-Solves siehst du hier deinen Fortschritt.'),
    series:[{name:T('Mittel'), color:'--series-1', kind:'line', values:pMean}, {name:T('Beste'), color:'--series-2', kind:'dot', values:pBest}],
    refs: Number.isFinite(t3.ao5) ? [{value:t3.ao5, label:T('bester ao5')}] : [],
    yFmt:secF, xLabel:i => new Date(pk[i] + 'T12:00').toLocaleDateString(I18N.loc, {day:'numeric', month:'numeric'}),
    title:i => T('Woche ab {0}', new Date(pk[i] + 'T12:00').toLocaleDateString(I18N.loc, {day:'numeric', month:'long'})),
    tip:i => [[Number.isFinite(pMean[i]) ? TM().fmt(pMean[i]) : 'DNF', T('Mittel'), ser('--series-1')], [Number.isFinite(pBest[i]) ? TM().fmt(pBest[i]) : '–', T('Beste'), ser('--series-2')], [num(byW.get(pk[i]).length), T('Solves')]]});
  // Tracing: kleine Vielfache je Art (eigene Runden, eigene Zeitachse)
  const kinds = [['e', T('Kanten')], ['c', T('Ecken')], ['b', T('Kanten + Ecken')]].map(([k, n]) => [k, n, ((k === 'b' ? sb : st[k]) || {}).times || []]).filter(([, , t]) => t.length >= 2);
  const tr = $('pfTrace');
  if(!kinds.length){ tr.innerHTML = '<p class="ch-empty">' + T('Ab 2 perfekten Runden (ohne Fehler, Tipp und Easy) siehst du hier, wie du schneller wirst.') + '</p>'; }
  else {
    tr.innerHTML = '<div class="pf-mini">' + kinds.map(([k, n]) => `<div><h3>${n}</h3><div id="pfTr_${k}"></div></div>`).join('') + '</div>';
    kinds.forEach(([k, n, t]) => Charts.line($('pfTr_' + k), {n:t.length, height:150, label:'Tracing ' + n,
      series:[{name:n, color:'--series-1', kind:'line', values:t}], yFmt:ms => Math.round(ms / 1000) + ' s', xLabel:i => String(i + 1),
      refs: [{value:Math.min(...t), label:T('Beste')}],
      title:i => T('Perfekte Runde {0} von {1}', i + 1, t.length), tip:i => [[App.fmtSec(t[i]) + ' s', n, ser('--series-1')]]}));
  }
  // Fehler-Buchstaben (häufigste Fehler im Buchstaben-Training)
  if(err.length){
    const sch = App.scheme(), lab = ([k]) => { const [t, i] = k.split(':'); return (sch[t] || '')[+i] + (t === 'e' ? T(' (K)') : T(' (E)')); };
    Charts.bars($('pfErr'), {labels:err.map(lab), values:err.map(([, n]) => n), color:'--series-1', height:150, xEvery:1, label:T('Häufigste Fehler'),
      yFmt:x => num(Math.round(x)), title:i => (err[i][0][0] === 'e' ? T('Kante') + ' ' : T('Ecke') + ' ') + lab(err[i]).split(' ')[0], tip:i => [[num(err[i][1]), err[i][1] === 1 ? T('Fehler (1)') : T('Fehler')]]});
  }
}

const W_ = Widgets.init($('pfGrid'), 'profile',
  {tiles:'l', account:'s', activity:'l', c333:'s', progress:'l', blind:'s', puzzles:'s', traceProg:'l', tracing:'s', letters:'s', setups:'s', errors:'s', collection:'s'},
  $('pfCtrl'), {tiles:T('Überblick'), account:T('Konto & Sync'), activity:T('Aktivität'), progress:T('3x3-Fortschritt'), traceProg:T('Tracing-Fortschritt'),
  c333:'3x3', blind:'Blind', puzzles:T('Weitere Puzzles'), tracing:'Tracing', letters:T('Buchstaben'), setups:T('Setup-Training'), errors:T('Fehler-Buchstaben'), collection:T('Sammlung')});
$('pP').addEventListener('click', e => {
  const a = e.target.closest('[data-go]'); if(!a) return;
  e.preventDefault(); App.show(a.dataset.go, true); scrollTo(0, 0);
});
document.addEventListener('tabchange', e => { if(e.detail === 'profile') render(); });
if(App.isTab('profile')) render();
window.__profile = {render, timerStats};
})();
