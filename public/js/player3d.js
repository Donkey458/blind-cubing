/* Blind-Cubing: 3D-Player (three.js r128)
   CubePlayer.create(host, opts) baut Canvas, Steuerung und Zugliste in host und spielt Zugfolgen ab.
   opts.isVisible(): nur dann wird gerendert. opts.doneText: Text am Ende.
   Ablauf eines Zuges: Würfelchen an pivot hängen (attach), drehen, zurück an root hängen,
   dann Position und Rotation runden (snap), damit sich keine Rundungsfehler aufsummieren. */
(function(G){
'use strict';
const {MOVES, explain, parse, seqOf, COLOR3} = G.Cube;
const H = Math.PI/2;
const SPEED = [0, 950, 650, 430, 280, 170];
const ICON = {
  start:'<svg viewBox="0 0 24 24"><path d="M6 5h2v14H6zM20 5v14L9.5 12z"/></svg>',
  back:'<svg viewBox="0 0 24 24"><path d="M18 5v14L7 12z"/></svg>',
  fwd:'<svg viewBox="0 0 24 24"><path d="M6 5v14l11-7z"/></svg>',
  play:'<svg viewBox="0 0 24 24"><path d="M6 5v14l11-7z"/></svg>',
  pause:'<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>',
};

function rrect(w, r){
  const s = new THREE.Shape(), h = w/2;
  s.moveTo(-h+r,-h); s.lineTo(h-r,-h); s.quadraticCurveTo(h,-h,h,-h+r);
  s.lineTo(h,h-r); s.quadraticCurveTo(h,h,h-r,h); s.lineTo(-h+r,h);
  s.quadraticCurveTo(-h,h,-h,h-r); s.lineTo(-h,-h+r); s.quadraticCurveTo(-h,-h,-h+r,-h);
  return new THREE.ShapeGeometry(s, 4);
}
let shared = null;
function sharedRes(){
  if(shared) return shared;
  const stMat = {}; Object.keys(COLOR3).forEach(k => stMat[k] = new THREE.MeshLambertMaterial({color:COLOR3[k]}));
  shared = {bodyGeo:new THREE.BoxGeometry(.98,.98,.98), bodyMat:new THREE.MeshLambertMaterial({color:0x151515}), stGeo:rrect(.84,.1), stMat};
  return shared;
}
const SIDES = [
  {f:'R', n:[1,0,0],  r:[0,H,0]},  {f:'L', n:[-1,0,0], r:[0,-H,0]},
  {f:'U', n:[0,1,0],  r:[-H,0,0]}, {f:'D', n:[0,-1,0], r:[H,0,0]},
  {f:'F', n:[0,0,1],  r:[0,0,0]},  {f:'B', n:[0,0,-1], r:[0,Math.PI,0]},
];

function create(host, opts){
  opts = opts || {};
  host.classList.add('player');
  host.innerHTML = `
    <div class="stage"><canvas></canvas>
      <div class="hint">${opts.hint || T('Ziehen zum Drehen der Ansicht')}</div>
      <button class="pill" type="button" data-a="view">${T('Ansicht zurück')}</button></div>
    <div class="now"></div>
    <div class="ctrls">
      <button type="button" data-a="start" aria-label="${T('Zum Anfang')}">${ICON.start}</button>
      <button type="button" data-a="back" aria-label="${T('Zug zurück')}">${ICON.back}</button>
      <button type="button" class="play" data-a="play"></button>
      <button type="button" data-a="fwd" aria-label="${T('Nächster Zug')}">${ICON.fwd}</button>
    </div>
    <div class="speed"><span>${T('Langsam')}</span><input type="range" min="1" max="5" value="${opts.speed||2}" aria-label="${T('Tempo')}"><span>${T('Schnell')}</span></div>
    <div class="moves"></div>
    <div class="count"></div>`;
  const q = s => host.querySelector(s);
  const cv = q('canvas'), nowEl = q('.now'), movesEl = q('.moves'), countEl = q('.count');
  const bPlay = q('[data-a=play]'), speedEl = q('input[type=range]');
  const isVisible = opts.isVisible || (() => true);

  /* ---------- Szene ---------- */
  const R = sharedRes();
  const renderer = new THREE.WebGLRenderer({canvas:cv, antialias:true, alpha:true});
  renderer.setPixelRatio(Math.min(2, G.devicePixelRatio||1));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, .1, 100);
  camera.position.set(5.6, 5.0, 8.0); camera.lookAt(0,0,0);
  scene.add(new THREE.AmbientLight(0xffffff, .72));
  const dl = new THREE.DirectionalLight(0xffffff, .5); dl.position.set(3,6,5); scene.add(dl);
  const root = new THREE.Group(); scene.add(root);
  let vx = 0, vy = 0;
  const setRoot = () => root.rotation.set(vx, vy, 0, 'XYZ');

  let cubies = [];
  let pre = [], setup = [];
  function build(){
    cubies.forEach(c => root.remove(c)); cubies = [];
    for(let x=-1;x<=1;x++) for(let y=-1;y<=1;y++) for(let z=-1;z<=1;z++){
      if(!x && !y && !z) continue;
      const g = new THREE.Group();
      g.add(new THREE.Mesh(R.bodyGeo, R.bodyMat));
      SIDES.forEach(sd=>{
        const [nx,ny,nz] = sd.n;
        if((nx && nx===x) || (ny && ny===y) || (nz && nz===z)){
          const m = new THREE.Mesh(R.stGeo, R.stMat[sd.f]);
          m.position.set(nx*.495, ny*.495, nz*.495);
          m.rotation.set(sd.r[0], sd.r[1], sd.r[2]);
          g.add(m);
        }
      });
      g.position.set(x,y,z);
      g.userData.home = [x,y,z];
      root.add(g); cubies.push(g);
    }
    pre.forEach(applyInstant); setup.forEach(applyInstant);
  }
  const pivot = new THREE.Group(); root.add(pivot);
  const tmpM = new THREE.Matrix4();
  function snap(c){
    c.position.set(Math.round(c.position.x), Math.round(c.position.y), Math.round(c.position.z));
    tmpM.makeRotationFromQuaternion(c.quaternion);
    const e = tmpM.elements; for(let k=0;k<16;k++) e[k] = Math.round(e[k]);
    c.quaternion.setFromRotationMatrix(tmpM);
  }
  function grab(mv){
    const d = MOVES[mv.f], sel = mv.wide ? d.wsel : d.sel;
    pivot.rotation.set(0,0,0); pivot.updateMatrixWorld(true);
    const list = cubies.filter(c => sel(c.position));
    list.forEach(c => pivot.attach(c));
    return {list, ax:d.ax, angle:d.dir*mv.amt*H};
  }
  function release(list){
    pivot.updateMatrixWorld(true);
    list.forEach(c => { root.attach(c); snap(c); });
    pivot.rotation.set(0,0,0);
  }
  function applyInstant(mv){ const g = grab(mv); pivot.rotation[g.ax] = g.angle; release(g.list); }
  const ease = t => t<.5 ? 4*t*t*t : 1-Math.pow(-2*t+2,3)/2;
  function animate(mv){
    return new Promise(res=>{
      const g = grab(mv);
      const reduce = G.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      const dur = reduce ? 1 : SPEED[+speedEl.value] * (Math.abs(mv.amt)===2 ? 1.45 : 1);
      const t0 = performance.now();
      (function tick(now){
        const t = Math.min(1, (now - t0)/dur);
        pivot.rotation[g.ax] = g.angle * ease(t);
        if(t < 1) requestAnimationFrame(tick); else { release(g.list); res(); }
      })(t0);
    });
  }
  function resize(){
    const w = cv.clientWidth, h = cv.clientHeight;
    if(!w || !h) return; // versteckt
    renderer.setSize(w, h, false); camera.aspect = w/h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(cv);
  (function loop(){ if(isVisible() && cv.clientWidth) renderer.render(scene, camera); requestAnimationFrame(loop); })();

  let drag = null;
  cv.addEventListener('pointerdown', e=>{ drag = {x:e.clientX, y:e.clientY, vx, vy}; try{ cv.setPointerCapture(e.pointerId); }catch(_){} });
  cv.addEventListener('pointermove', e=>{
    if(!drag) return;
    vy = drag.vy + (e.clientX - drag.x)*.01;
    vx = Math.max(-1.5, Math.min(1.5, drag.vx + (e.clientY - drag.y)*.01));
    setRoot();
  });
  const endDrag = () => { drag = null; };
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
  q('[data-a=view]').addEventListener('click', ()=>{ vx = 0; vy = 0; setRoot(); });

  /* ---------- Abspielen ---------- */
  let seq = [], pos = 0, busy = false, playing = false, active = -1;
  function renderMoves(){
    movesEl.innerHTML = '';
    seq.forEach((mv,i)=>{
      const b = document.createElement('button'); b.type = 'button'; b.textContent = mv.txt;
      b.addEventListener('click', ()=>jumpTo(i));
      movesEl.appendChild(b);
    });
    updateUI();
  }
  function updateUI(){
    [...movesEl.children].forEach((b,i)=>{
      b.classList.toggle('done', i < pos && i !== active);
      b.classList.toggle('cur', active >= 0 ? i === active : i === pos);
    });
    const i = active >= 0 ? active : pos;
    if(i < seq.length){
      const mv = seq[i];
      nowEl.innerHTML = `<div class="tag">${active >= 0 ? T('Jetzt') : (pos === 0 ? T('Erster Zug') : T('Nächster Zug'))}</div><div class="mv"></div><div class="ex"></div>`;
      nowEl.querySelector('.mv').textContent = mv.txt;
      nowEl.querySelector('.ex').textContent = explain(mv);
    } else {
      nowEl.innerHTML = '<div class="tag">' + T('Fertig') + '</div><div class="mv">✓</div><div class="ex"></div>';
      nowEl.querySelector('.ex').textContent = opts.doneText || '';
    }
    countEl.textContent = T('Zug {0} von {1}', Math.min(pos + (active>=0?1:0), seq.length), seq.length);
    bPlay.innerHTML = playing ? ICON.pause + T('Pause') : ICON.play + (pos >= seq.length ? T('Nochmal') : T('Abspielen'));
  }
  async function stepFwd(){
    if(busy || pos >= seq.length) return;
    busy = true; active = pos; updateUI();
    await animate(seq[pos]);
    pos++; active = -1; busy = false; updateUI();
  }
  async function stepBack(){
    if(busy || pos <= 0) return;
    busy = true; active = pos-1; updateUI();
    const mv = seq[pos-1];
    await animate({...mv, amt:-mv.amt});
    pos--; active = -1; busy = false; updateUI();
  }
  function toStart(){ if(busy) return; playing = false; build(); pos = 0; updateUI(); }
  async function jumpTo(i){
    if(busy) return; playing = false;
    build(); for(let k=0;k<i;k++) applyInstant(seq[k]);
    pos = i; updateUI();
    await stepFwd();
  }
  async function play(){
    if(playing){ playing = false; updateUI(); return; }
    if(busy) return;
    if(pos >= seq.length){ build(); pos = 0; }
    playing = true; updateUI();
    await new Promise(r=>setTimeout(r, 250));
    while(playing && pos < seq.length){
      await stepFwd();
      await new Promise(r=>setTimeout(r, 140 + SPEED[+speedEl.value]*.25));
    }
    playing = false; updateUI();
  }
  bPlay.addEventListener('click', play);
  q('[data-a=fwd]').addEventListener('click', ()=>{ playing = false; stepFwd(); });
  q('[data-a=back]').addEventListener('click', ()=>{ playing = false; stepBack(); });
  q('[data-a=start]').addEventListener('click', toStart);

  /* load(zugfolge, {pre, setup}): pre = Halte-Rotation (z. B. "z2" für Gelb oben),
     setup = Züge, die vorher ohne Animation ausgeführt werden (z. B. Umkehrung eines Algorithmus). */
  function load(s, o){
    o = o || {};
    playing = false;
    const doLoad = () => {
      seq = seqOf(s); pre = seqOf(o.pre); setup = seqOf(o.setup);
      build(); pos = 0; renderMoves();
      if(o.autoplay) play();
    };
    if(busy){ const t = setInterval(()=>{ if(!busy){ clearInterval(t); doLoad(); } }, 30); }
    else doLoad();
  }
  function key(e){
    if(e.key==='ArrowRight'){ playing = false; stepFwd(); return true; }
    if(e.key==='ArrowLeft'){ playing = false; stepBack(); return true; }
    if(e.key===' ' && !(e.target.closest && e.target.closest('button'))){ e.preventDefault(); play(); return true; }
    return false;
  }
  function pause(){ if(playing){ playing = false; updateUI(); } }

  setRoot();
  return {load, play, pause, key, resize, stepFwd, stepBack, toStart,
    get busy(){ return busy; },
    test:{parse, applyInstant, build, cubies:()=>cubies, MOVES}};
}
G.CubePlayer = {create};
})(window);
