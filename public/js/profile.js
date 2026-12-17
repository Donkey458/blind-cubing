/* Blind-Cubing: Profil-Dashboard (#pP)
   Liest die gespeicherten Daten aller Bereiche (nur lesen) und fasst sie zusammen. Wird bei jedem Öffnen des Tabs neu berechnet.
   Quellen: bld-timer-v1 (Solves mit Datum d), bld-cycquiz-v1 (.st je Steinart), bld-letter-trainer-v1 (.stats),
   bld-memo-v1, gespeicherte Scrambles (App.savedScrambles) und das Aktivitäts-Log (App.activity, je Tag). */
(()=>{
const $ = id => document.getElementById(id);
const read = k => { try{ return JSON.parse(localStorage.getItem(k) || 'null'); }catch(_){ return null; } };
const T = () => window.__timer;                  // avgOf, rolling, fmt aus timer.js
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const num = n => n.toLocaleString('de-DE');
const pct = (a, b) => b ? Math.round(a / b * 100) + ' %' : '–';
const sec = ms => ms === null || ms === undefined ? '–' : App.fmtSec(ms) + ' s';
const val = s => s.p === -1 ? Infinity : s.t + s.p;
const minFin = arr => { const f = arr.filter(v => v !== undefined && v !== Infinity && !isNaN(v)); return f.length ? Math.min(...f) : null; };
const tfmt = ms => ms === null ? '–' : T().fmt(ms);

function timerStats(){
  const D = read('bld-timer-v1'), out = {'333':{n:0, dnf:0, best:null, ao5:null, ao12:null, mean:null}, '333bf':{n:0, ok:0, best:null}};
  const days = {};
  if(!D || !Array.isArray(D.sessions)) return {out, days};
  const all333 = [];
  D.sessions.forEach(s => {
    const ev = s.event === '333bf' ? '333bf' : '333', vals = (s.solves || []).map(val);
    (s.solves || []).forEach(x => { if(x.d){ const k = App.day(x.d); days[k] = (days[k] || 0) + 1; } });
    if(ev === '333'){
      all333.push(...vals);
      if(vals.length >= 5){ const b = minFin(T().rolling(vals, 5, T().avgOf)); if(b !== null && (out['333'].ao5 === null || b < out['333'].ao5)) out['333'].ao5 = b; }
      if(vals.length >= 12){ const b = minFin(T().rolling(vals, 12, T().avgOf)); if(b !== null && (out['333'].ao12 === null || b < out['333'].ao12)) out['333'].ao12 = b; }
    } else {
      out['333bf'].n += vals.length;
      out['333bf'].ok += vals.filter(v => v !== Infinity).length;
      const b = minFin(vals); if(b !== null && (out['333bf'].best === null || b < out['333bf'].best)) out['333bf'].best = b;
    }
  });
  const o = out['333'], fin = all333.filter(v => v !== Infinity);
  o.n = all333.length; o.dnf = all333.length - fin.length; o.best = minFin(all333);
  o.mean = fin.length ? fin.reduce((a, b) => a + b, 0) / fin.length : null;
  return {out, days};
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
function heatmap(days, total){
  const WEEKS = 18, today = new Date(); today.setHours(12, 0, 0, 0);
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
    if(o.timer) parts.push(o.timer + ' Solves'); if(o.tracing) parts.push(o.tracing + ' Tracing');
    if(o.letters) parts.push(o.letters + ' Buchstaben'); if(o.memo) parts.push(o.memo + ' Memo');
    return x.d.toLocaleDateString('de-DE', {weekday:'short', day:'numeric', month:'short'}) + ': ' + (parts.join(', ') || 'nichts');
  };
  const cells = vals.map(x => x.v < 0 ? '<i class="fut"></i>' : `<i class="l${lvl(x.v)}" title="${esc(label(x))}"></i>`).join('');
  const months = [];
  for(let w = 0; w < WEEKS; w++){ const d = vals[w * 7].d; if(w === 0 || d.getDate() <= 7) months.push(`<span style="grid-column:${w + 1}">${d.toLocaleDateString('de-DE', {month:'short'})}</span>`); }
  return `<div class="pf-heat"><div class="pf-months">${months.join('')}</div><div class="pf-grid">${cells}</div>
    <div class="pf-legend">weniger <i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i> mehr</div></div>`;
}

const tile = (v, k, sub) => `<div class="pf-tile"><div class="v">${v}</div><div class="k">${k}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div>`;
const card = (title, tab, rows, empty) => `<div class="card pf-card"><div class="pf-ch"><h2>${title}</h2><a href="#${tab}" data-go="${tab}">öffnen →</a></div>` +
  (empty ? `<p class="pf-empty">${empty}</p>` : `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`) + '</div>';

function render(){
  if(!T()) return;
  const {out, days: tDays} = timerStats(), t3 = out['333'], tb = out['333bf'];
  const {days, total} = activityDays(tDays);
  const Qz = read('bld-cycquiz-v1') || {}, st = Qz.st || {e:{n:Qz.rounds || 0, clean:Qz.perfect || 0, best:null}, c:{n:0, clean:0, best:null}};
  const Lt = (read('bld-letter-trainer-v1') || {}).stats || {ok:0, bad:0, best:0, times:[]};
  const Mm = read('bld-memo-v1') || {tries:0, ok:0};
  const saved = App.savedScrambles ? App.savedScrambles().length : 0;
  const active = Object.keys(days).filter(d => total(d) > 0).sort();
  const trainings = (st.e.n || 0) + (st.c.n || 0) + (Lt.ok || 0) + (Lt.bad || 0) + (Mm.tries || 0);
  const last = active.length ? new Date(active[active.length - 1] + 'T12:00').toLocaleDateString('de-DE', {weekday:'long', day:'numeric', month:'long'}) : null;
  const lt = Lt.times || [], ltAvg = lt.length ? lt.reduce((a, b) => a + b, 0) / lt.length : null;

  $('pfSub').textContent = last ? `Zuletzt aktiv: ${last}` : 'Noch keine Aktivität – leg im Timer oder im Training los.';
  $('pfBody').innerHTML =
    `<div class="pf-tiles">` +
      tile(num(t3.n + tb.n), 'Solves gestoppt', `${num(t3.n)} × 3x3 · ${num(tb.n)} × blind`) +
      tile(num(active.length), 'aktive Tage') +
      tile(num(streak(total)), 'Tage in Folge', streak(total) ? 'weiter so!' : '') +
      tile(num(trainings), 'Trainings-Runden', 'Tracing, Buchstaben, Memo') +
    `</div>` +
    `<div class="card pf-card pf-wide"><div class="pf-ch"><h2>Aktivität</h2><span class="small">letzte 18 Wochen</span></div>${heatmap(days, total)}</div>` +
    `<div class="pf-cards">` +
      card('3x3 (Timer)', 'timer', [
        ['Solves', num(t3.n)], ['Bestzeit', tfmt(t3.best)], ['Bester ao5', tfmt(t3.ao5)], ['Bester ao12', tfmt(t3.ao12)],
        ['Mittel aller Solves', tfmt(t3.mean)], ['DNF', num(t3.dnf)]], t3.n ? '' : 'Noch keine 3x3-Solves. Im Timer: Leertaste halten und loslassen.') +
      card('Blind (3BLD)', 'timer', [
        ['Versuche', num(tb.n)], ['Erfolge', `${num(tb.ok)} (${pct(tb.ok, tb.n)})`], ['Bestzeit', tfmt(tb.best)]],
        tb.n ? '' : 'Noch keine Blind-Solves. Im Timer oben auf „3BLD“ umstellen.') +
      card('Tracing', 'cycle', [
        ['Runden Kanten', `${num(st.e.n || 0)} · ${num(st.e.clean || 0)} perfekt`], ['Bestzeit Kanten', sec(st.e.best)],
        ['Runden Ecken', `${num(st.c.n || 0)} · ${num(st.c.clean || 0)} perfekt`], ['Bestzeit Ecken', sec(st.c.best)],
        ['Beste Serie (aktuell)', num(Qz.streak || 0)]], (st.e.n || st.c.n) ? '' : 'Noch keine Runde. Im Tab „Tracing“ verfolgst du die Buchstaben Schritt für Schritt.') +
      card('Buchstabenschema', 'trainer', [
        ['Antworten', num((Lt.ok || 0) + (Lt.bad || 0))], ['Trefferquote', pct(Lt.ok || 0, (Lt.ok || 0) + (Lt.bad || 0))],
        ['Beste Serie', num(Lt.best || 0)], ['Ø Antwortzeit', ltAvg === null ? '–' : sec(ltAvg)]],
        (Lt.ok || Lt.bad) ? '' : 'Noch nichts geübt.') +
      card('Memo-Trainer', 'memo', [
        ['Geprüft', num(Mm.tries || 0)], ['Richtig', `${num(Mm.ok || 0)} (${pct(Mm.ok || 0, Mm.tries || 0)})`], ['Beste Serie', num(Mm.best || Mm.streak || 0)]],
        Mm.tries ? '' : 'Noch kein Memo geprüft.') +
      card('Sammlung', 'saved', [['Gespeicherte Scrambles', num(saved)]]) +
    `</div>` +
    `<p class="small pf-note">Die Daten liegen nur in diesem Browser. Auf ein anderes Gerät bringst du sie im Tab <a href="#trainer" data-go="trainer">Buchstaben → Daten sichern und übertragen</a>.</p>`;
}

$('pfBody').addEventListener('click', e => {
  const a = e.target.closest('[data-go]'); if(!a) return;
  e.preventDefault(); App.show(a.dataset.go, true); scrollTo(0, 0);
});
document.addEventListener('tabchange', e => { if(e.detail === 'profile') render(); });
if(App.isTab('profile')) render();
window.__profile = {render, timerStats};
})();
