/* Blind-Cubing: Sprache (Deutsch = Quelltext, Englisch über js/lang-en.js).
   Wahl: gespeichert in bld-lang-v1, sonst die erste Browser-Sprache (de* = Deutsch, alles andere Englisch).
   - T('Text {0}', x): übersetzter Text für JS. Platzhalter {0}, {1}, … werden ersetzt.
   - index.html wird beim Laden einmal übersetzt (vor allen anderen Skripten): ganze Blöcke über ihr innerHTML,
     sonst einzelne Textknoten und die Attribute title, placeholder, aria-label.
   - Sprachwechsel speichert und lädt die Seite neu. */
(function(G){
'use strict';
const KEY = 'bld-lang-v1';
const EN = G.I18N_EN || {};
let lang = null;
try{ lang = localStorage.getItem(KEY); }catch(_){}
if(lang !== 'de' && lang !== 'en'){
  const first = (navigator.languages && navigator.languages[0]) || navigator.language || 'de';
  lang = /^de\b/i.test(first) ? 'de' : 'en';
}
const en = lang === 'en';
const missing = new Set();
const norm = s => s.replace(/\s+/g, ' ').trim();

function T(s, ...a){
  let r = s;
  if(en){ if(EN[s] != null) r = EN[s]; else missing.add(s); }
  return a.length ? r.replace(/\{(\d+)\}/g, (m, i) => a[i] != null ? a[i] : '') : r;
}
const navLang = (navigator.language || '');
const I18N = {
  lang, en, T, missing,
  /* Locale für Datum und Zahlen */
  loc: en ? (/^en/i.test(navLang) ? navLang : 'en-GB') : 'de-DE',
  /* Dezimaltrenner: '1.23' -> '1,23' auf Deutsch */
  dec: s => en ? String(s) : String(s).replace('.', ','),
  set(l){ try{ localStorage.setItem(KEY, l); }catch(_){} location.reload(); },
};
G.I18N = I18N;
G.T = T;

/* ---------- index.html übersetzen ---------- */
const ATTRS = ['title', 'placeholder', 'aria-label'];
function trAttrs(el){
  ATTRS.forEach(a => { const v = el.getAttribute(a); if(v && EN[norm(v)] != null) el.setAttribute(a, EN[norm(v)]); });
}
function walk(el){
  if(el.nodeType !== 1 || /^(SCRIPT|STYLE|svg)$/.test(el.nodeName)) return;
  trAttrs(el);
  if(el.nodeName === 'TEXTAREA') return;
  if(el.firstElementChild && !el.querySelector('svg, select, input, textarea, button, details')){
    const k = norm(el.innerHTML);
    if(EN[k] != null){ el.innerHTML = EN[k]; return; }
  }
  for(const n of Array.from(el.childNodes)){
    if(n.nodeType === 3){
      const k = norm(n.nodeValue);
      if(k && EN[k] != null) n.nodeValue = n.nodeValue.replace(n.nodeValue.trim(), EN[k]);
      else if(k && /[a-zäöüß]{3}/i.test(k) && G.__i18nDebug) missing.add(k);
    } else walk(n);
  }
}
if(en){
  document.documentElement.lang = 'en';
  const md = document.querySelector('meta[name=description]');
  if(md && EN[norm(md.content)] != null) md.content = EN[norm(md.content)];
  walk(document.body);
}

/* ---------- Sprach-Knopf oben ---------- */
const top = document.querySelector('.top');
if(top){
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'lang-btn'; b.id = 'langBtn';
  b.textContent = en ? 'DE' : 'EN';
  b.title = en ? 'Auf Deutsch umschalten' : 'Switch to English';
  b.setAttribute('aria-label', b.title);
  b.addEventListener('click', () => I18N.set(en ? 'de' : 'en'));
  top.appendChild(b);
}
})(window);
