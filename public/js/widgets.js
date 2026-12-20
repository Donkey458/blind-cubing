/* Blind-Cubing: persönliches Layout für Dashboards (window.Widgets)
   Widgets.init(box, key, defaults, controls, names) – box: Container, dessen Kinder mit data-w="id" Widgets sind;
   key: Name des Layouts ('profile', 'timer'); defaults: {id: Größe s|m|l|xl} in Standard-Reihenfolge; controls: Element für
   „Anpassen“ / „Fertig“ / „Zurücksetzen“; names: {id: Anzeigename}.

   Ab 1000 px: freies Raster wie ein Dashboard. 12 Spalten, Zeilen in Schritten von ROW px. Jede Karte hat x, y (Raster), w (Spalten)
   und h (px oder null = so hoch wie der Inhalt). Die Karten liegen absolut; nach jeder Änderung rutschen alle nach oben, so weit es
   geht, und weichen einander aus (wie gridstack). Im Bearbeiten-Modus: Karte an beliebiger Stelle greifen und ziehen, Griffe rechts,
   unten und in der Ecke für Breite/Höhe, Leiste mit S/M/L/Voll, Höhe auto, Ausblenden.
   Darunter (Tablet, Handy): normale Spalten in der Reihenfolge oben-links nach unten-rechts; dort nur Reihenfolge (← →) und Ausblenden.
   Diagramm-Hosts mit data-fill füllen eine Karte mit fester Höhe (charts.js, Klasse .w-fixh).
   Gespeichert in localStorage 'bld-layout-v1' = {key: {pos:{id:{x, y, w, h}}, hidden:[ids]}} (wird synchronisiert).
   Alte Form {order, size, h} wird beim Lesen umgerechnet. Rückgabe: {apply} – nach jedem Neuaufbau der Widgets aufrufen. */
(()=>{
const STORE = 'bld-layout-v1';
const COLS = 12, ROW = 10, MINH = 120, MINW = 2;
const SIZES = [[4, 'S', 'schmal (1/3)'], [6, 'M', 'halb'], [8, 'L', 'breit (2/3)'], [12, 'Voll', 'ganze Breite']];
const OLD = {s:4, m:6, l:8, xl:12};
const read = () => { try{ return JSON.parse(localStorage.getItem(STORE) || 'null') || {}; }catch(_){ return {}; } };
const write = o => { try{ localStorage.setItem(STORE, JSON.stringify(o)); }catch(_){} };
const colsOf = v => Math.max(MINW, Math.min(COLS, Math.round(typeof v === 'number' ? v : OLD[v] || 6)));
const mqPC = matchMedia('(min-width:1000px)'), mqMid = matchMedia('(min-width:760px)');
const t = s => (window.T ? T(s) : s);

function init(box, key, defaults, controls, names){
  const nameOf = id => { const c = L && L.custom.find(x => x.id === id); return c ? (c.title || (window.CustomW ? t(CustomW.METRICS[c.metric].name) : id)) : (names && names[id]) || ''; };
  box.classList.add('wgrid');
  let edit = false, L = null, act = null, raf = 0;
  const items = () => [...box.children].filter(e => e.dataset && e.dataset.w);
  const free = () => mqPC.matches;

  /* ---------- Speicher ---------- */
  function load(){
    const S = read()[key] || {};
    const out = {pos:Object.assign({}, S.pos || {}), hidden:(S.hidden || []).slice(), custom:(S.custom || []).filter(c => c && c.id)};
    const ids = [...(S.order || []), ...Object.keys(defaults), ...out.custom.map(c => c.id)].filter((id, k, a) => a.indexOf(id) === k);
    // neue Karten (oder alte Form ohne pos): in Reihenfolge unten anfügen
    Object.entries(out.pos).forEach(([id, p]) => { if(p.fresh) p.y = 1e6 + Math.max(0, ids.indexOf(id)); });   // neue Karten in Standard-Reihenfolge
    ids.forEach(id => { if(!out.pos[id]) out.pos[id] = {x:0, y:1e6 + ids.indexOf(id), w:colsOf((S.size || {})[id] || defaults[id] || 'm'), h:(S.h || {})[id] || null, fresh:true}; });
    // Plätze gelöschter eigener Widgets vergessen
    Object.keys(out.pos).forEach(id => { if(/^c_/.test(id) && !out.custom.some(c => c.id === id)) delete out.pos[id]; });
    return out;
  }
  const save = () => {
    const all = read(), pos = {};
    Object.entries(L.pos).forEach(([id, p]) => { pos[id] = {x:p.x, y:p.y, w:p.w, h:p.h || null}; if(p.fresh) pos[id].fresh = true; });   // fresh = noch nie platziert
    all[key] = {pos, hidden:L.hidden, custom:L.custom}; write(all);
  };

  /* ---------- Raster ---------- */
  const gap = () => parseFloat(getComputedStyle(box).columnGap) || 12;
  const colW = () => (box.clientWidth - (COLS - 1) * gap()) / COLS;
  const xPx = x => x * (colW() + gap());
  const wPx = w => w * colW() + (w - 1) * gap();
  const visible = el => !L.hidden.includes(el.dataset.w) || edit;
  /* Höhe in Rasterzeilen (inkl. Abstand nach unten) */
  function rows(el, p){
    const hpx = p.h || el.offsetHeight;
    return Math.max(1, Math.ceil((hpx + gap()) / ROW));
  }
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.r && b.y < a.y + a.r;
  /* Alle Karten so weit nach oben wie möglich, ohne Überlappung. fixed = Karte, die gerade gezogen wird (bleibt, wo sie ist). */
  function pack(fixed){
    const els = items().filter(visible), placed = [];
    // Erst wenn alle Karten da sind, gelten die Plätze neuer Karten (das Profil baut seine Karten erst beim Öffnen)
    const have = new Set(items().map(e => e.dataset.w)), complete = Object.keys(defaults).every(id => have.has(id));
    const list = els.map(el => { const p = L.pos[el.dataset.w]; return {el, p, r:rows(el, p)}; });
    if(fixed){ const f = list.find(o => o.el === fixed); placed.push({x:f.p.x, y:f.p.y, w:f.p.w, r:f.r}); }
    list.filter(o => o.el !== fixed).sort((a, b) => a.p.y - b.p.y || a.p.x - b.p.x).forEach(o => {
      const w = Math.min(o.p.w, COLS); o.p.w = w; o.p.x = Math.max(0, Math.min(COLS - w, o.p.x));
      const lowest = x => { let y = 0; const c = {x, w, r:o.r}; for(;;){ c.y = y; const blk = placed.find(q => hit(c, q)); if(!blk) return y; y = blk.y + blk.r; } };
      if(o.p.fresh){   // neue Karte: erste Lücke von oben links, in die sie passt
        let best = null;
        for(let x = 0; x <= COLS - w; x++){ const y = lowest(x); if(!best || y < best.y) best = {x, y}; }
        o.p.x = best.x; if(complete) delete o.p.fresh;
      }
      const y = lowest(o.p.x);
      o.p.y = y; placed.push({x:o.p.x, y, w, r:o.r});
    });
    return placed;
  }
  function render(fixed){
    if(!free()){ flow(); return; }
    box.classList.add('free');
    const placed = pack(fixed);
    let bottom = 0;
    items().forEach(el => {
      const id = el.dataset.w, p = L.pos[id], vis = visible(el);
      el.hidden = !vis;
      if(!vis) return;
      el.style.gridColumn = '';
      el.style.width = wPx(p.w) + 'px';
      el.style.height = p.h ? p.h + 'px' : '';
      el.classList.toggle('w-fixh', !!p.h);
      if(!(act && act.mode === 'move' && act.el === el)){ el.style.left = xPx(p.x) + 'px'; el.style.top = p.y * ROW + 'px'; }
      bottom = Math.max(bottom, p.y * ROW + (p.h || el.offsetHeight));
      dim(el);
    });
    if(act && act.ph){ const p = L.pos[act.el.dataset.w]; Object.assign(act.ph.style, {left:xPx(p.x) + 'px', top:p.y * ROW + 'px', width:wPx(p.w) + 'px', height:(p.h || act.el.offsetHeight) + 'px'}); }
    box.style.height = Math.ceil(bottom) + 'px';
  }
  /* Tablet und Handy: normale Spalten, Reihenfolge nach Position */
  function flow(){
    box.classList.remove('free'); box.style.height = '';
    const els = items(), byPos = els.slice().sort((a, b) => { const p = L.pos[a.dataset.w], q = L.pos[b.dataset.w]; return p.y - q.y || p.x - q.x; });
    byPos.forEach(el => box.appendChild(el));
    els.forEach(el => {
      const p = L.pos[el.dataset.w];
      el.hidden = !visible(el);
      Object.assign(el.style, {left:'', top:'', width:'', height:p.h && mqMid.matches ? p.h + 'px' : ''});
      el.style.gridColumn = mqMid.matches ? `span ${p.w >= 7 ? 2 : 1}` : '';
      el.classList.toggle('w-fixh', !!(p.h && mqMid.matches));
      dim(el);
    });
  }
  const redrawCharts = el => el.querySelectorAll('[data-fill]').forEach(c => c._chDraw && c._chDraw());

  /* ---------- Leiste und Griffe ---------- */
  function bar(el){
    const id = el.dataset.w, p = L.pos[id], off = L.hidden.includes(id);
    const b = document.createElement('div'); b.className = 'w-bar';
    b.innerHTML = `<span class="w-grip" title="${t('Ziehen zum Verschieben')}">⠿</span>` +
      `<span class="w-name"></span><span class="w-dim"></span>` +
      `<button type="button" data-a="prev" title="${t('Nach vorne')}" aria-label="${t('Nach vorne')}">←</button><button type="button" data-a="next" title="${t('Nach hinten')}" aria-label="${t('Nach hinten')}">→</button>` +
      `<span class="w-sz">${SIZES.map(([v, x, d]) => `<button type="button" data-s="${v}" title="${t(d)}" class="${p.w === v ? 'on' : ''}">${t(x)}</button>`).join('')}</span>` +
      (p.h ? `<button type="button" data-a="hauto" title="${t('Höhe wieder automatisch')}">↕ ${t('Auto')}</button>` : '') +
      `<button type="button" data-a="hide" class="w-hide">${off ? t('Einblenden') : t('Ausblenden')}</button>`;
    if(/^c_/.test(id)) b.querySelector('.w-hide').insertAdjacentHTML('beforebegin',
      `<button type="button" data-a="cedit" title="${t('Widget bearbeiten')}">✎ ${t('Bearbeiten')}</button>` +
      `<button type="button" data-a="cdup" title="${t('Duplizieren')}" aria-label="${t('Duplizieren')}">⧉</button>` +
      `<button type="button" data-a="cdel" title="${t('Löschen')}" aria-label="${t('Löschen')}">🗑</button>`);
    b.querySelector('.w-name').textContent = nameOf(id);
    el.prepend(b);
    ['x', 'y', 'xy'].forEach(r => {
      const g = document.createElement('div'); g.className = 'w-rs w-rs-' + r; g.dataset.r = r;
      g.title = r === 'x' ? t('Breite ziehen') : r === 'y' ? t('Höhe ziehen') : t('Größe ziehen');
      el.appendChild(g);
    });
  }
  function dim(el){
    const d = el.querySelector(':scope > .w-bar .w-dim'); if(!d) return;
    const p = L.pos[el.dataset.w];
    d.textContent = (free() ? p.w + '/12 · ' : '') + (p.h ? p.h + ' px' : t('Höhe auto'));
  }
  /* Eigene Widgets (customw.js): Karten anlegen, neu berechnen, gelöschte entfernen */
  function syncCustom(){
    if(!window.CustomW) return;
    const ids = new Set(L.custom.map(c => c.id));
    box.querySelectorAll(':scope > [data-cw]').forEach(el => { if(!ids.has(el.dataset.w)) el.remove(); });
    L.custom.forEach(c => {
      let el = [...box.children].find(e => e.dataset && e.dataset.w === c.id);
      if(!el){ el = document.createElement('div'); el.className = 'card'; el.dataset.w = c.id; el.dataset.cw = ''; box.appendChild(el); }
      try{ CustomW.render(el, c); }catch(err){ console.error(err); el.textContent = String(err); }
    });
  }
  /* Übersicht „Alle Widgets“: Häkchen = sichtbar */
  function gallery(){
    const g = controls && controls.querySelector('.w-gal'); if(!g) return;
    const ids = items().map(e => e.dataset.w);
    g.innerHTML = `<b>${t('Alle Widgets')}</b>` + ids.map(id => `<label><input type="checkbox" data-gal="${id}"${L.hidden.includes(id) ? '' : ' checked'}> <span></span></label>`).join('');
    g.querySelectorAll('label span').forEach((sp, k) => { sp.textContent = nameOf(ids[k]); });
  }
  const newId = () => 'c_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  function addCustom(def, from){
    const c = Object.assign({}, def, {id:newId()});
    L.custom.push(c);
    L.pos[c.id] = {x:from ? from.x : 0, y:from ? from.y + 0.5 : 1e6, w:from ? from.w : (c.view === 'number' ? 4 : 6), h:from ? from.h : null, fresh:!from};
    save(); apply();
  }
  function apply(){
    L = load(); unwatchGone(); syncCustom();
    items().forEach(e => {
      e.querySelectorAll(':scope > .w-bar, :scope > .w-rs').forEach(x => x.remove());
      e.classList.toggle('w-off', L.hidden.includes(e.dataset.w));
      if(edit) bar(e);
      watch(e);
    });
    box.classList.toggle('editing', edit);
    if(controls){
      controls.innerHTML = edit
        ? `<button type="button" class="w-btn primary" data-wc="done">${t('Fertig')}</button>` +
          (window.CustomW ? `<button type="button" class="w-btn" data-wc="add">+ ${t('Eigenes Widget')}</button>` : '') +
          `<button type="button" class="w-btn" data-wc="gal" aria-expanded="false">☰ ${t('Alle Widgets')}</button>` +
          `<button type="button" class="w-btn" data-wc="reset">${t('Zurücksetzen')}</button><div class="w-gal card" hidden></div>`
        : `<button type="button" class="w-btn" data-wc="edit" title="${t('Karten verschieben, vergrößern, ausblenden')}">⚙ ${t('Anpassen')}</button>`;
    }
    gallery(); render(); save();
    requestAnimationFrame(() => { items().forEach(redrawCharts); render(); });
  }
  /* Inhalt ändert seine Höhe (Diagramme, Listen): neu anordnen */
  const ro = new ResizeObserver(() => { if(act) return; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => render()); });
  const watched = new Set();
  function watch(el){ if(!watched.has(el)){ watched.add(el); ro.observe(el); } }
  function unwatchGone(){ watched.forEach(el => { if(el.parentElement !== box){ ro.unobserve(el); watched.delete(el); } }); }
  new ResizeObserver(() => { if(!act) render(); }).observe(box);
  mqPC.addEventListener('change', () => apply()); mqMid.addEventListener('change', () => apply());

  /* ---------- Bedienung ---------- */
  controls && controls.addEventListener('click', e => {
    const g = e.target.closest('[data-gal]');
    if(g){ const id = g.dataset.gal; L.hidden = g.checked ? L.hidden.filter(x => x !== id) : [...L.hidden, id]; save(); apply(); const gl = controls.querySelector('.w-gal'); if(gl) gl.hidden = false; return; }
    const b = e.target.closest('[data-wc]'); if(!b) return;
    if(b.dataset.wc === 'gal'){ const gl = controls.querySelector('.w-gal'); gl.hidden = !gl.hidden; b.setAttribute('aria-expanded', String(!gl.hidden)); return; }
    if(b.dataset.wc === 'add'){ CustomW.open(null, {onSave:d => addCustom(d)}); return; }
    if(b.dataset.wc === 'edit') edit = true;
    else if(b.dataset.wc === 'done') edit = false;
    else if(b.dataset.wc === 'reset'){ if(!confirm(t('Anordnung, Größen und ausgeblendete Karten auf den Standard zurücksetzen? Eigene Widgets bleiben erhalten.'))) return; const all = read(); all[key] = {custom:(all[key] && all[key].custom) || []}; write(all); }
    apply();
  });
  box.addEventListener('click', e => {
    const b = e.target.closest('.w-bar button'); if(!b || !edit) return;
    const el = b.closest('[data-w]'), id = el.dataset.w, p = L.pos[id];
    if(b.dataset.s){ p.w = +b.dataset.s; p.x = Math.min(p.x, COLS - p.w); }
    else if(b.dataset.a === 'hauto') p.h = null;
    else if(b.dataset.a === 'cedit'){
      const k = L.custom.findIndex(c => c.id === id);
      CustomW.open(L.custom[k], {
        onSave:d => { L.custom[k] = Object.assign(d, {id}); save(); apply(); },
        onDelete:() => { L.custom.splice(k, 1); delete L.pos[id]; L.hidden = L.hidden.filter(x => x !== id); save(); apply(); }});
      return;
    }
    else if(b.dataset.a === 'cdup'){ const c = L.custom.find(x => x.id === id); addCustom(Object.assign({}, c, {title:c.title ? c.title + ' 2' : ''}), p); return; }
    else if(b.dataset.a === 'cdel'){ if(!confirm(t('Dieses Widget löschen?'))) return; L.custom = L.custom.filter(c => c.id !== id); delete L.pos[id]; L.hidden = L.hidden.filter(x => x !== id); }
    else if(b.dataset.a === 'hide') L.hidden = L.hidden.includes(id) ? L.hidden.filter(x => x !== id) : [...L.hidden, id];
    else if(b.dataset.a === 'prev' || b.dataset.a === 'next'){
      // mit der Nachbarkarte (Reihenfolge oben-links nach unten-rechts) den Platz tauschen
      const order = items().filter(visible).map(x => x.dataset.w).sort((a, c) => L.pos[a].y - L.pos[c].y || L.pos[a].x - L.pos[c].x);
      const k = order.indexOf(id), j = k + (b.dataset.a === 'prev' ? -1 : 1);
      if(j < 0 || j >= order.length) return;
      const q = L.pos[order[j]], tx = q.x, ty = q.y;
      q.x = p.x; q.y = p.y; p.x = Math.min(tx, COLS - p.w); p.y = ty;
      if(b.dataset.a === 'next') p.y += 0.5; else q.y += 0.5;   // Reihenfolge eindeutig halten
    }
    save(); apply();
  });
  box.addEventListener('dblclick', e => {
    const r = e.target.closest('.w-rs'); if(!r || !edit) return;
    L.pos[r.closest('[data-w]').dataset.w].h = null; save(); apply();
  });
  // Ziehen: Karte (überall außer Knöpfen, Links, Eingaben) = verschieben, Griff = Größe
  box.addEventListener('pointerdown', e => {
    if(!edit || e.button > 0) return;
    const el = e.target.closest('[data-w]'); if(!el || el.parentElement !== box) return;
    const r = e.target.closest('.w-rs');
    if(!r && e.target.closest('button, a, input, select, textarea, label, summary')) return;
    if(!free() && !r){ return; }   // Tablet/Handy: Reihenfolge über ← →
    if(!r && e.pointerType === 'touch' && !e.target.closest('.w-bar')) return;   // Finger: an der Leiste greifen, sonst scrollt die Seite
    e.preventDefault();
    const R = el.getBoundingClientRect(), p = L.pos[el.dataset.w];
    act = {el, mode:r ? r.dataset.r : 'move', dx:e.clientX - R.left, dy:e.clientY - R.top, id:e.pointerId};
    if(act.mode === 'move'){
      act.ph = document.createElement('div'); act.ph.className = 'w-ph'; box.appendChild(act.ph);
      el.classList.add('w-drag');
    } else { if(!p.h && act.mode !== 'x') p.h = Math.round(el.offsetHeight); el.classList.add('w-sizing'); }
    document.body.classList.add('w-resizing');
    try{ el.setPointerCapture(e.pointerId); }catch(_){}
    render(el);
  });
  box.addEventListener('pointermove', e => {
    if(!act || e.pointerId !== act.id) return;
    const B = box.getBoundingClientRect(), el = act.el, p = L.pos[el.dataset.w];
    if(act.mode === 'move'){
      const left = e.clientX - B.left - act.dx, top = e.clientY - B.top - act.dy;
      el.style.left = left + 'px'; el.style.top = top + 'px';
      const nx = Math.max(0, Math.min(COLS - p.w, Math.round(left / (colW() + gap())))), ny = Math.max(0, Math.round(top / ROW));
      if(nx !== p.x || ny !== p.y){ p.x = nx; p.y = ny; render(el); }
    } else {
      const R = el.getBoundingClientRect();
      if(act.mode !== 'y' && free()) p.w = Math.max(MINW, Math.min(COLS - p.x, Math.round((e.clientX - R.left + gap()) / (colW() + gap()))));
      if(act.mode !== 'x' && mqMid.matches) p.h = Math.max(MINH, Math.round(e.clientY - R.top));
      render(el); redrawCharts(el);
    }
  });
  const end = e => {
    if(!act || (e && e.pointerId !== act.id)) return;
    const el = act.el;
    if(act.ph) act.ph.remove();
    el.classList.remove('w-drag', 'w-sizing'); document.body.classList.remove('w-resizing');
    act = null; render(); save(); apply();
  };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  box.addEventListener('lostpointercapture', end);

  apply();
  return {apply, refresh:() => { if(!act) apply(); }, isEditing: () => edit};
}
window.Widgets = {init};
})();
