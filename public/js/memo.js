/* Blind-Cubing: Memo-Lösung als HTML (App.memoHTML). Benutzt vom Timer (3BLD) und von der Anleitung.
   Den eigenen Memo-Tab gibt es nicht mehr (wurde durch das Tracing ersetzt); sein alter Speicher bld-memo-v1
   wird nur noch vom Profil gelesen (frühere Versuche zählen weiter mit). */
(()=>{
function solutionHTML(m, opts){
  opts = opts || {};
  const grp = (title, part, t) => {
    const prs = Cube.pairs(part.letters);
    const brk = new Set(part.breaks);
    const chips = prs.map((p,k) => {
      const isBrk = brk.has(2*k) || brk.has(2*k+1);
      return `<button type="button" class="pair${isBrk?' brk':''}" data-t="${t}" data-k="${k}" title="${isBrk?T('enthält einen Zyklus-Bruch'):''}">${p}</button>`;
    }).join('') || '<span class="note">' + T('nichts zu tun') + '</span>';
    let note = '';
    if(part.inPlace.length) note = `<div class="note">${t==='e'?T('Am richtigen Platz, aber gekippt'):T('Am richtigen Platz, aber verdreht')}: ${part.inPlace.join(', ')}</div>`;
    return `<div class="grp"><h3>${title} <span class="note">(${T('{0} Buchstaben', part.letters.length)})</span></h3><div class="pairs">${chips}</div>${note}</div>`;
  };
  return grp(T('Kanten'), m.edges, 'e') + grp(T('Ecken'), m.corners, 'c') +
    `<div class="note">${T('Parität')}: <span class="tag-par${m.parity?' yes':''}">${m.parity?T('Ja – ungerade Kanten'):T('Nein')}</span>` +
    (opts.legend !== false ? T(' · Orange umrandet: Zyklus-Bruch') : '') + '</div>';
}
App.memoHTML = solutionHTML;
})();
