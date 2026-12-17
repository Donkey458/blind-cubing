/* Blind-Cubing: Scramble als 3D-Animation in einem Fenster (#scrDlg), von überall aufrufbar:
   App.showScramble(scr, {title}) – man bleibt im aktuellen Tab und macht danach genau dort weiter.
   Eigener CubePlayer; Tastatur geht über App.setModal an den Player, solange das Fenster offen ist. */
(()=>{
const $ = id => document.getElementById(id);
const dlg = $('scrDlg');
const P = CubePlayer.create($('scrPlayer'), {
  isVisible: () => dlg.open,
  hint: T('Ziehen zum Drehen der Ansicht'),
  doneText: T('Das Scramble ist komplett. Dein Würfel sollte jetzt genauso aussehen.'),
});
let cur = '';
App.showScramble = (scr, opts) => {
  opts = opts || {};
  const {out, bad} = Cube.parse(scr || '');
  if(!out.length) return;
  cur = Cube.join(out);
  $('scrDlgTitle').textContent = opts.title || T('Scramble ansehen');
  $('scrDlgText').textContent = cur + (bad.length ? T('  (nicht erkannt: {0})', bad.join(' ')) : '');
  if(!dlg.open) dlg.showModal();
  P.load(out);
  P.resize && P.resize();
  App.setModal({down: e => P.key(e)});
};
$('scrDlgClose').addEventListener('click', () => dlg.close());
$('scrDlgTab').addEventListener('click', () => { dlg.close(); App.openScramble(cur); });
dlg.addEventListener('click', e => { if(e.target === dlg) dlg.close(); });   // Klick auf den dunklen Rand schließt
dlg.addEventListener('close', () => { P.pause(); App.setModal(null); });
})();
