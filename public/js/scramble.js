/* Blind-Cubing: Scramble-Animation (#pS) */
(()=>{
const DEFAULT = "R F2 R2 B2 D' B2 F2 R2 F2 U B2 F' L' D2 L B' L' D U B' Rw' Uw2";
const STORE = 'scramble-anim-v1';
const $ = id => document.getElementById(id);
const P = CubePlayer.create($('animPlayer'), {
  isVisible: () => App.isTab('scramble'),
  doneText: T('Das Scramble ist komplett. Dein Würfel sollte jetzt genauso aussehen.'),
});
const scrEl = $('scr'), errEl = $('err');

function load(str, save){
  const {out, bad} = Cube.parse(str);
  if(bad.length){ errEl.textContent = T('Nicht erkannt: ') + bad.join(' '); return false; }
  if(!out.length){ errEl.textContent = T('Bitte Züge eingeben.'); return false; }
  errEl.textContent = '';
  P.load(out);
  if(save !== false){ try{ localStorage.setItem(STORE, str); }catch(_){} }
  return true;
}
$('apply').addEventListener('click', ()=> load(scrEl.value));
$('def').addEventListener('click', ()=>{ scrEl.value = DEFAULT; load(DEFAULT); });
$('rnd').addEventListener('click', ()=>{ const s = Cube.randomScramble(); scrEl.value = s; load(s); });

App.openScramble = str => { scrEl.value = str; load(str); App.show('scramble', true); };
/* Zugfolge ab einem Zustand zeigen: setup wird ohne Animation vorher ausgeführt (z. B. ein Scramble) */
App.openSequence = (seq, setup, doneText) => {
  P.load(Cube.parse(seq).out, {setup: Cube.parse(setup || '').out});
  App.show('scramble', true); window.scrollTo(0, 0);
};
App.onKeys('scramble', {down(e, typing){ if(!typing) P.key(e); }});
document.addEventListener('tabchange', e => { if(e.detail !== 'scramble') P.pause(); });

let start = DEFAULT;
try{ const s = localStorage.getItem(STORE); if(s && !Cube.parse(s).bad.length && Cube.parse(s).out.length) start = s; }catch(_){}
scrEl.value = start;
load(start, false);
// Für Tests im Browser (z. B. Playwright):
window.__test = P.test;
})();
