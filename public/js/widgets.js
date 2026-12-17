/* Blind-Cubing: persönliches Layout für Dashboards (window.Widgets)
   Widgets.init(box, key, defaults, controls) – box: Container (CSS-Klasse .wgrid), dessen Kinder mit data-w="id" Widgets sind;
   key: Name des Layouts ('profile', 'timer'); defaults: {id: Größe} in Standard-Reihenfolge; controls: Element für die Knöpfe
   „Anpassen“ / „Fertig“ / „Zurücksetzen“.
   Größen (Spalten von 12, ab 1000 px): s = 4, m = 6, l = 8, xl = 12. Darunter: 760–999 px zwei Spalten, Handy eine.
   Gespeichert in localStorage 'bld-layout-v1' = {key: {order:[ids], size:{id:Größe}, hidden:[ids]}} (wird mit dem Konto
   synchronisiert). Im Bearbeiten-Modus hat jedes Widget eine Leiste: ziehen (⠿, Maus und Finger), ← →, Größe, aus-/einblenden.
   Rückgabe: {apply} – nach jedem Neuaufbau der Widgets aufrufen (setzt Reihenfolge, Größe, Sichtbarkeit, Leisten). */
(()=>{
const STORE = 'bld-layout-v1';
const SIZES = [['s', 'S', 'schmal (1/3)'], ['m', 'M', 'halb'], ['l', 'L', 'breit (2/3)'], ['xl', 'Voll', 'ganze Breite']];
const read = () => { try{ return JSON.parse(localStorage.getItem(STORE) || 'null') || {}; }catch(_){ return {}; } };
const write = o => { try{ localStorage.setItem(STORE, JSON.stringify(o)); }catch(_){} };

function init(box, key, defaults, controls, names){
  box.classList.add('wgrid');
  let edit = false;
  const items = () => [...box.children].filter(e => e.dataset && e.dataset.w);
  const get = () => { const L = read()[key] || {}; return {order:L.order || [], size:Object.assign({}, defaults, L.size || {}), hidden:L.hidden || []}; };
  const put = L => { const all = read(); all[key] = L; write(all); };
  const saveOrder = () => { const L = get(); L.order = items().map(e => e.dataset.w); put(L); };

  function bar(el){
    const L = get(), id = el.dataset.w, off = L.hidden.includes(id);
    const b = document.createElement('div'); b.className = 'w-bar';
    b.innerHTML = `<button type="button" class="w-grip" data-a="drag" title="Ziehen zum Verschieben" aria-label="Verschieben">⠿</button>` +
      `<span class="w-name"></span>` +
      `<button type="button" data-a="prev" title="Nach vorne" aria-label="Nach vorne">←</button><button type="button" data-a="next" title="Nach hinten" aria-label="Nach hinten">→</button>` +
      `<span class="w-sz">${SIZES.map(([v, t, d]) => `<button type="button" data-s="${v}" title="${d}" class="${(L.size[id] || 'm') === v ? 'on' : ''}">${t}</button>`).join('')}</span>` +
      `<button type="button" data-a="hide" class="w-hide">${off ? 'Einblenden' : 'Ausblenden'}</button>`;
    b.querySelector('.w-name').textContent = (names && names[id]) || '';
    el.prepend(b);
  }
  function apply(){
    const L = get(), els = items(), byId = Object.fromEntries(els.map(e => [e.dataset.w, e]));
    const ids = [...L.order, ...Object.keys(defaults), ...els.map(e => e.dataset.w)].filter((id, k, a) => byId[id] && a.indexOf(id) === k);
    ids.forEach(id => box.appendChild(byId[id]));
    els.forEach(e => {
      const id = e.dataset.w, off = L.hidden.includes(id);
      e.dataset.size = L.size[id] || 'm';
      e.classList.toggle('w-off', off);
      e.hidden = off && !edit;
      e.querySelectorAll(':scope > .w-bar').forEach(x => x.remove());
      if(edit) bar(e);
    });
    box.classList.toggle('editing', edit);
    if(controls){
      controls.innerHTML = edit
        ? `<button type="button" class="w-btn primary" data-wc="done">Fertig</button><button type="button" class="w-btn" data-wc="reset">Zurücksetzen</button>`
        : `<button type="button" class="w-btn" data-wc="edit" title="Karten verschieben, vergrößern, ausblenden">⚙ Anpassen</button>`;
    }
  }
  controls && controls.addEventListener('click', e => {
    const b = e.target.closest('[data-wc]'); if(!b) return;
    if(b.dataset.wc === 'edit') edit = true;
    else if(b.dataset.wc === 'done') edit = false;
    else if(b.dataset.wc === 'reset'){ if(!confirm('Anordnung, Größen und ausgeblendete Karten auf den Standard zurücksetzen?')) return; const all = read(); delete all[key]; write(all); }
    apply();
  });
  box.addEventListener('click', e => {
    const b = e.target.closest('.w-bar button'); if(!b || !edit) return;
    const el = b.closest('[data-w]'), id = el.dataset.w, L = get();
    if(b.dataset.s){ L.size[id] = b.dataset.s; put(L); apply(); return; }
    if(b.dataset.a === 'hide'){ L.hidden = L.hidden.includes(id) ? L.hidden.filter(x => x !== id) : [...L.hidden, id]; put(L); apply(); return; }
    if(b.dataset.a === 'prev' || b.dataset.a === 'next'){
      const list = items(), k = list.indexOf(el), j = k + (b.dataset.a === 'prev' ? -1 : 1);
      if(j < 0 || j >= list.length) return;
      if(b.dataset.a === 'prev') box.insertBefore(el, list[j]); else box.insertBefore(el, list[j].nextSibling);
      saveOrder(); apply();
      const again = el.querySelector(`.w-bar [data-a="${b.dataset.a}"]`); if(again) again.focus();
    }
  });
  // Ziehen mit Maus oder Finger: das Widget unter dem Zeiger tauscht den Platz
  let drag = null;
  box.addEventListener('pointerdown', e => {
    const g = e.target.closest('.w-grip'); if(!g || !edit) return;
    e.preventDefault(); drag = g.closest('[data-w]'); drag.classList.add('w-drag');
    try{ g.setPointerCapture(e.pointerId); }catch(_){}
  });
  box.addEventListener('pointermove', e => {
    if(!drag) return;
    const t = document.elementFromPoint(e.clientX, e.clientY), over = t && t.closest('[data-w]');
    if(!over || over === drag || over.parentElement !== box) return;
    const list = items();
    if(list.indexOf(drag) < list.indexOf(over)) box.insertBefore(drag, over.nextSibling); else box.insertBefore(drag, over);
  });
  const end = () => { if(!drag) return; drag.classList.remove('w-drag'); drag = null; saveOrder(); };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  apply();
  return {apply, isEditing: () => edit};
}
window.Widgets = {init};
})();
