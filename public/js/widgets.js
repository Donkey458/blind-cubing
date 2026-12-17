/* Blind-Cubing: persönliches Layout für Dashboards (window.Widgets)
   Widgets.init(box, key, defaults, controls, names) – box: Container (CSS-Klasse .wgrid), dessen Kinder mit data-w="id" Widgets sind;
   key: Name des Layouts ('profile', 'timer'); defaults: {id: Größe} in Standard-Reihenfolge; controls: Element für die Knöpfe
   „Anpassen“ / „Fertig“ / „Zurücksetzen“; names: {id: Anzeigename}.
   Breite = Spalten von 12 (ab 1000 px), frei 2..12; alte Werte s/m/l/xl = 4/6/8/12. 760–999 px: ab 7 Spalten ganze Breite
   (von 2), sonst halb; Handy: eine Spalte. Höhe: frei in px (ab 760 px) oder automatisch.
   Im Bearbeiten-Modus: Leiste (ziehen ⠿, ← →, Größe S/M/L/Voll, Höhe auto, aus-/einblenden) und Griffe am rechten Rand,
   am unteren Rand und in der Ecke unten rechts zum Ziehen mit der Maus (oder dem Finger).
   Diagramm-Hosts mit data-fill füllen ein Widget mit fester Höhe (charts.js).
   Gespeichert in localStorage 'bld-layout-v1' = {key: {order:[ids], size:{id:Spalten}, h:{id:px}, hidden:[ids]}} (wird synchronisiert).
   Rückgabe: {apply} – nach jedem Neuaufbau der Widgets aufrufen. */
(()=>{
const STORE = 'bld-layout-v1';
const SIZES = [[4, 'S', 'schmal (1/3)'], [6, 'M', 'halb'], [8, 'L', 'breit (2/3)'], [12, 'Voll', 'ganze Breite']];
const OLD = {s:4, m:6, l:8, xl:12};
const MINH = 140;
const read = () => { try{ return JSON.parse(localStorage.getItem(STORE) || 'null') || {}; }catch(_){ return {}; } };
const write = o => { try{ localStorage.setItem(STORE, JSON.stringify(o)); }catch(_){} };
const cols = v => { const n = typeof v === 'number' ? v : OLD[v] || 6; return Math.max(2, Math.min(12, Math.round(n))); };
const mqPC = matchMedia('(min-width:1000px)'), mqMid = matchMedia('(min-width:760px)');
const t = s => (window.T ? T(s) : s);

function init(box, key, defaults, controls, names){
  box.classList.add('wgrid');
  let edit = false;
  const items = () => [...box.children].filter(e => e.dataset && e.dataset.w);
  const get = () => {
    const L = read()[key] || {};
    return {order:L.order || [], size:Object.assign({}, defaults, L.size || {}), h:Object.assign({}, L.h || {}), hidden:L.hidden || []};
  };
  const put = L => { const all = read(); all[key] = L; write(all); };
  const saveOrder = () => { const L = get(); L.order = items().map(e => e.dataset.w); put(L); };

  /* Breite und Höhe eines Widgets für die aktuelle Fensterbreite setzen */
  function place(el, w, h){
    el.dataset.cols = w;
    el.style.gridColumn = mqPC.matches ? `span ${w}` : mqMid.matches ? `span ${w >= 7 ? 2 : 1}` : '';
    const fix = h && mqMid.matches;
    el.style.height = fix ? h + 'px' : '';
    el.classList.toggle('w-fixh', !!fix);
  }
  function redraw(el){ el.querySelectorAll('[data-fill]').forEach(c => c._chDraw && c._chDraw()); }

  function bar(el){
    const L = get(), id = el.dataset.w, off = L.hidden.includes(id), w = cols(L.size[id]);
    const b = document.createElement('div'); b.className = 'w-bar';
    b.innerHTML = `<button type="button" class="w-grip" data-a="drag" title="${t('Ziehen zum Verschieben')}" aria-label="${t('Verschieben')}">⠿</button>` +
      `<span class="w-name"></span><span class="w-dim"></span>` +
      `<button type="button" data-a="prev" title="${t('Nach vorne')}" aria-label="${t('Nach vorne')}">←</button><button type="button" data-a="next" title="${t('Nach hinten')}" aria-label="${t('Nach hinten')}">→</button>` +
      `<span class="w-sz">${SIZES.map(([v, x, d]) => `<button type="button" data-s="${v}" title="${t(d)}" class="${w === v ? 'on' : ''}">${t(x)}</button>`).join('')}</span>` +
      (L.h[id] ? `<button type="button" data-a="hauto" title="${t('Höhe wieder automatisch')}">↕ ${t('Auto')}</button>` : '') +
      `<button type="button" data-a="hide" class="w-hide">${off ? t('Einblenden') : t('Ausblenden')}</button>`;
    b.querySelector('.w-name').textContent = (names && names[id]) || '';
    el.prepend(b);
    ['x', 'y', 'xy'].forEach(r => {
      const g = document.createElement('div'); g.className = 'w-rs w-rs-' + r; g.dataset.r = r;
      g.title = r === 'x' ? t('Breite ziehen') : r === 'y' ? t('Höhe ziehen') : t('Größe ziehen');
      el.appendChild(g);
    });
    dim(el);
  }
  function dim(el){
    const d = el.querySelector(':scope > .w-bar .w-dim'); if(!d) return;
    const h = el.style.height ? Math.round(parseFloat(el.style.height)) + ' px' : t('Höhe auto');
    d.textContent = (mqPC.matches ? el.dataset.cols + '/12 · ' : '') + h;
  }
  function apply(){
    const L = get(), els = items(), byId = Object.fromEntries(els.map(e => [e.dataset.w, e]));
    const ids = [...L.order, ...Object.keys(defaults), ...els.map(e => e.dataset.w)].filter((id, k, a) => byId[id] && a.indexOf(id) === k);
    ids.forEach(id => box.appendChild(byId[id]));
    els.forEach(e => {
      const id = e.dataset.w, off = L.hidden.includes(id);
      place(e, cols(L.size[id]), L.h[id]);
      e.classList.toggle('w-off', off);
      e.hidden = off && !edit;
      e.querySelectorAll(':scope > .w-bar, :scope > .w-rs').forEach(x => x.remove());
      if(edit) bar(e);
    });
    box.classList.toggle('editing', edit);
    if(controls){
      controls.innerHTML = edit
        ? `<button type="button" class="w-btn primary" data-wc="done">${t('Fertig')}</button><button type="button" class="w-btn" data-wc="reset">${t('Zurücksetzen')}</button>`
        : `<button type="button" class="w-btn" data-wc="edit" title="${t('Karten verschieben, vergrößern, ausblenden')}">⚙ ${t('Anpassen')}</button>`;
    }
    requestAnimationFrame(() => els.forEach(redraw));
  }
  controls && controls.addEventListener('click', e => {
    const b = e.target.closest('[data-wc]'); if(!b) return;
    if(b.dataset.wc === 'edit') edit = true;
    else if(b.dataset.wc === 'done') edit = false;
    else if(b.dataset.wc === 'reset'){ if(!confirm(t('Anordnung, Größen und ausgeblendete Karten auf den Standard zurücksetzen?'))) return; const all = read(); delete all[key]; write(all); }
    apply();
  });
  box.addEventListener('click', e => {
    const b = e.target.closest('.w-bar button'); if(!b || !edit) return;
    const el = b.closest('[data-w]'), id = el.dataset.w, L = get();
    if(b.dataset.s){ L.size[id] = +b.dataset.s; put(L); apply(); return; }
    if(b.dataset.a === 'hauto'){ delete L.h[id]; put(L); apply(); return; }
    if(b.dataset.a === 'hide'){ L.hidden = L.hidden.includes(id) ? L.hidden.filter(x => x !== id) : [...L.hidden, id]; put(L); apply(); return; }
    if(b.dataset.a === 'prev' || b.dataset.a === 'next'){
      const list = items(), k = list.indexOf(el), j = k + (b.dataset.a === 'prev' ? -1 : 1);
      if(j < 0 || j >= list.length) return;
      if(b.dataset.a === 'prev') box.insertBefore(el, list[j]); else box.insertBefore(el, list[j].nextSibling);
      saveOrder(); apply();
      const again = el.querySelector(`.w-bar [data-a="${b.dataset.a}"]`); if(again) again.focus();
    }
  });
  /* Ziehen: ⠿ verschiebt (Widget unter dem Zeiger tauscht den Platz), Griffe am Rand ändern Breite und Höhe */
  let drag = null, rs = null, raf = 0;
  box.addEventListener('pointerdown', e => {
    if(!edit) return;
    const g = e.target.closest('.w-grip'), r = e.target.closest('.w-rs');
    if(g){
      e.preventDefault(); drag = g.closest('[data-w]'); drag.classList.add('w-drag');
      try{ g.setPointerCapture(e.pointerId); }catch(_){}
    } else if(r){
      e.preventDefault();
      const el = r.closest('[data-w]'), cs = getComputedStyle(box);
      const gap = parseFloat(cs.columnGap) || 12, bw = box.clientWidth;
      rs = {el, mode:r.dataset.r, gap, col:(bw - 11 * gap) / 12, w:+el.dataset.cols, h:el.getBoundingClientRect().height};
      el.classList.add('w-sizing'); document.body.classList.add('w-resizing');
      try{ r.setPointerCapture(e.pointerId); }catch(_){}
    }
  });
  box.addEventListener('pointermove', e => {
    if(rs){
      const R = rs.el.getBoundingClientRect();
      if(rs.mode !== 'y' && mqPC.matches) rs.w = Math.max(2, Math.min(12, Math.round((e.clientX - R.left + rs.gap) / (rs.col + rs.gap))));
      if(rs.mode !== 'x' && mqMid.matches) rs.h = Math.max(MINH, Math.round(e.clientY - R.top));
      place(rs.el, rs.w, rs.mode === 'x' ? (get().h[rs.el.dataset.w] || null) : rs.h);
      dim(rs.el);
      cancelAnimationFrame(raf); raf = requestAnimationFrame(() => redraw(rs ? rs.el : document.body));
      return;
    }
    if(!drag) return;
    const tg = document.elementFromPoint(e.clientX, e.clientY), over = tg && tg.closest('[data-w]');
    if(!over || over === drag || over.parentElement !== box) return;
    const list = items();
    if(list.indexOf(drag) < list.indexOf(over)) box.insertBefore(drag, over.nextSibling); else box.insertBefore(drag, over);
  });
  const end = () => {
    if(rs){
      const L = get(), id = rs.el.dataset.w;
      if(rs.mode !== 'y') L.size[id] = rs.w;
      if(rs.mode !== 'x' && mqMid.matches) L.h[id] = rs.h;
      put(L);
      rs.el.classList.remove('w-sizing'); document.body.classList.remove('w-resizing');
      rs = null; apply(); return;
    }
    if(!drag) return; drag.classList.remove('w-drag'); drag = null; saveOrder();
  };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  // Doppelklick auf einen Griff: Höhe wieder automatisch
  box.addEventListener('dblclick', e => {
    const r = e.target.closest('.w-rs'); if(!r || !edit) return;
    const L = get(); delete L.h[r.closest('[data-w]').dataset.w]; put(L); apply();
  });
  const onBp = () => apply();
  mqPC.addEventListener('change', onBp); mqMid.addEventListener('change', onBp);
  apply();
  return {apply, isEditing: () => edit};
}
window.Widgets = {init};
})();
