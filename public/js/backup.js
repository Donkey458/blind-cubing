/* Blind-Cubing: Daten sichern und übertragen (Buchstaben-Tab, #backup)
   Alle App-Daten liegen in localStorage und gehören zur Adresse (file://, localhost, die gehostete Domain).
   Die Sicherung ist eine JSON-Datei {app, version, date, data:{key: rohwert}}; eingelesen werden nur bekannte Keys. */
(()=>{
const KEYS = ['bld-letter-trainer-v1', 'scramble-anim-v1', 'bld-tools-tab-v1', 'bld-memo-v1', 'bld-timer-v1',
              'bld-algs-v1', 'bld-saved-v1', 'bld-cycquiz-v1', 'bld-activity-v1', 'bld-layout-v1', 'bld-setup-v1'];
const RAW = ['bld-tools-tab-v1', 'scramble-anim-v1'];   // als reiner Text gespeichert, alle anderen als JSON
const $ = id => document.getElementById(id);
const msg = (t, bad) => { const m = $('bkMsg'); m.textContent = t; m.style.color = bad ? 'var(--bad)' : 'var(--ok)'; };

$('bkExport').addEventListener('click', () => {
  const data = {};
  try{ KEYS.forEach(k => { const v = localStorage.getItem(k); if(v !== null) data[k] = v; }); }
  catch(_){ msg(T('Der Speicher dieses Browsers ist nicht lesbar.'), true); return; }
  const d = new Date(), day = d.toISOString().slice(0, 10);
  const blob = new Blob([JSON.stringify({app:'blind-cubing', version:1, date:d.toISOString(), data}, null, 1)], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `blind-cubing-sicherung-${day}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  msg(T('Sicherung mit {0} Bereichen heruntergeladen.', Object.keys(data).length));
});

$('bkImport').addEventListener('click', () => $('bkFile').click());
$('bkFile').addEventListener('change', async () => {
  const f = $('bkFile').files[0]; $('bkFile').value = '';
  if(!f) return;
  let j;
  try{ j = JSON.parse(await f.text()); }catch(_){ msg(T('Die Datei ist keine gültige Sicherung (kein JSON).'), true); return; }
  if(!j || j.app !== 'blind-cubing' || typeof j.data !== 'object' || !j.data){ msg(T('Die Datei ist keine Blind-Cubing-Sicherung.'), true); return; }
  const keys = Object.keys(j.data).filter(k => KEYS.includes(k) && typeof j.data[k] === 'string');
  for(const k of keys.filter(k => !RAW.includes(k))){ try{ JSON.parse(j.data[k]); }catch(_){ msg(T('Der Bereich {0} in der Datei ist beschädigt. Nichts wurde geändert.', k), true); return; } }
  if(!keys.length){ msg(T('In der Datei sind keine Daten.'), true); return; }
  const when = j.date ? new Date(j.date).toLocaleString(I18N.loc) : T('unbekannt');
  if(!confirm(T('Sicherung vom {0} einlesen?\n\nDie Daten in diesem Browser werden für {1} Bereiche ersetzt (u. a. Timer-Zeiten und gespeicherte Scrambles).', when, keys.length))) return;
  try{ keys.forEach(k => localStorage.setItem(k, j.data[k])); }
  catch(_){ msg(T('Speichern fehlgeschlagen (Speicher voll oder gesperrt).'), true); return; }
  msg(T('Eingelesen. Die App lädt neu …'));
  setTimeout(() => location.reload(), 600);
});
})();
