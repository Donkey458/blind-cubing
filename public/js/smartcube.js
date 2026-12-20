/* Blind-Cubing: Smartcube per Bluetooth (GAN Gen2/Gen3/Gen4, auch MoYu AI 2023 über das Gen2-Protokoll).
   Nachgebaut nach dem offenen Protokoll der MIT-Bibliothek gan-web-bluetooth (afedotov). Ungetestet mit echter Hardware.
   Nur in Chrome/Edge am PC oder unter Android (Web Bluetooth); Safari auf iPad/iPhone kann kein Bluetooth im Browser.
   Ablauf: Gerät wählen -> MAC-Adresse aus der Werbung (oder vom Nutzer) -> Schlüssel = Grundschlüssel + MAC -> verbinden,
   Nachrichten entschlüsseln (AES-128-CBC je 16 Byte, über Web Crypto) -> Ereignisse move / facelets / battery / hardware.
   Der Würfelzustand wird als Würfelchen-Modell geführt ({cp, co, ep, eo}, Reihenfolge wie Solver/Kociemba). */
(G => {
'use strict';
const SVC = {
  gen2:{svc:'6e400001-b5a3-f393-e0a9-e50e24dc4179', cmd:'28be4a4a-cd67-11e9-a32f-2a2ae2dbcce4', state:'28be4cb6-cd67-11e9-a32f-2a2ae2dbcce4'},
  gen3:{svc:'8653000a-43e6-47b7-9cb0-5fc21d4ae340', cmd:'8653000c-43e6-47b7-9cb0-5fc21d4ae340', state:'8653000b-43e6-47b7-9cb0-5fc21d4ae340'},
  gen4:{svc:'00000010-0000-fff7-fff6-fff5fff4fff0', cmd:'0000fff5-0000-1000-8000-00805f9b34fb', state:'0000fff6-0000-1000-8000-00805f9b34fb'},
};
const KEYS = [
  {key:[0x01,0x02,0x42,0x28,0x31,0x91,0x16,0x07,0x20,0x05,0x18,0x54,0x42,0x11,0x12,0x53], iv:[0x11,0x03,0x32,0x28,0x21,0x01,0x76,0x27,0x20,0x95,0x78,0x14,0x32,0x12,0x02,0x43]},
  {key:[0x05,0x12,0x02,0x45,0x02,0x01,0x29,0x56,0x12,0x78,0x12,0x76,0x81,0x01,0x08,0x03], iv:[0x01,0x44,0x28,0x06,0x86,0x21,0x22,0x28,0x51,0x05,0x08,0x31,0x82,0x02,0x21,0x06]},   // MoYu AI 2023
];
const CIC = Array.from({length:256}, (_, i) => (i << 8) | 0x01);
const MAC_STORE = 'bld-smartcube-mac-v1';   // Geräte-ID -> MAC (falls der Browser die Werbung nicht lesen darf)
const FACES = 'URFDLB';

const supported = () => !!(G.navigator && navigator.bluetooth && G.crypto && crypto.subtle);

/* ---------- AES-128-CBC auf genau 16 Byte mit Web Crypto ---------- */
async function makeCipher(keyBytes, ivBytes){
  const key = await crypto.subtle.importKey('raw', new Uint8Array(keyBytes), {name:'AES-CBC'}, false, ['encrypt', 'decrypt']);
  const iv = new Uint8Array(ivBytes);
  // Verschlüsseln: Web Crypto hängt einen Padding-Block an, der erste Block ist das gesuchte CBC-Ergebnis
  const enc = async b => new Uint8Array(await crypto.subtle.encrypt({name:'AES-CBC', iv}, key, b)).slice(0, 16);
  // Entschlüsseln ohne Padding: gültigen Padding-Block C2 = Enc(leer, iv = C) anhängen, dann normal entschlüsseln
  const dec = async c => {
    const c2 = new Uint8Array(await crypto.subtle.encrypt({name:'AES-CBC', iv:c}, key, new Uint8Array(0)));
    const both = new Uint8Array(32); both.set(c, 0); both.set(c2, 16);
    return new Uint8Array(await crypto.subtle.decrypt({name:'AES-CBC', iv}, key, both)).slice(0, 16);
  };
  return {
    async encrypt(data){ const d = Uint8Array.from(data); d.set(await enc(d.slice(0, 16)), 0); if(d.length > 16) d.set(await enc(d.slice(d.length - 16)), d.length - 16); return d; },
    async decrypt(data){ const d = Uint8Array.from(data); if(d.length > 16) d.set(await dec(d.slice(d.length - 16)), d.length - 16); d.set(await dec(d.slice(0, 16)), 0); return d; },
  };
}
function saltedKey(set, mac){
  const salt = mac.split(/[:\-\s]+/).map(h => parseInt(h, 16)).reverse();
  if(salt.length !== 6 || salt.some(Number.isNaN)) throw new Error(T('Ungültige MAC-Adresse.'));
  const key = set.key.slice(), iv = set.iv.slice();
  for(let i = 0; i < 6; i++){ key[i] = (key[i] + salt[i]) % 0xFF; iv[i] = (iv[i] + salt[i]) % 0xFF; }
  return {key, iv};
}

/* ---------- Bits lesen (Bit 0 = höchstes Bit von Byte 0) ---------- */
function bitView(bytes){
  const bits = Array.from(bytes, b => (b + 0x100).toString(2).slice(1)).join('');
  return (start, len, little) => {
    if(len <= 8) return parseInt(bits.slice(start, start + len), 2);
    const n = len / 8, buf = new Uint8Array(n);
    for(let i = 0; i < n; i++) buf[i] = parseInt(bits.slice(8 * i + start, 8 * i + start + 8), 2);
    const dv = new DataView(buf.buffer);
    return len === 16 ? dv.getUint16(0, !!little) : dv.getUint32(0, !!little);
  };
}
function facelets(get, cpAt, coAt, epAt, eoAt){
  const cp = [], co = [], ep = [], eo = [];
  for(let i = 0; i < 7; i++){ cp.push(get(cpAt + 3 * i, 3)); co.push(get(coAt + 2 * i, 2)); }
  cp.push(28 - cp.reduce((a, b) => a + b, 0)); co.push((3 - co.reduce((a, b) => a + b, 0) % 3) % 3);
  for(let i = 0; i < 11; i++){ ep.push(get(epAt + 4 * i, 4)); eo.push(get(eoAt + i, 1)); }
  ep.push(66 - ep.reduce((a, b) => a + b, 0)); eo.push((2 - eo.reduce((a, b) => a + b, 0) % 2) % 2);
  return {cp, co, ep, eo};
}

/* ---------- Protokolle: Befehle und Ereignisse ---------- */
const cmd = (len, bytes) => { const a = new Uint8Array(len); a.set(bytes); return a; };
const PROTO = {
  gen2:{
    facelets:() => cmd(20, [0x04]), battery:() => cmd(20, [0x09]), hardware:() => cmd(20, [0x05]),
    reset:() => cmd(20, [0x0A, 0x05, 0x39, 0x77, 0x00, 0x00, 0x01, 0x23, 0x45, 0x67, 0x89, 0xAB]),
    parse(get, st, emit){
      const type = get(0, 4);
      if(type === 0x02){
        if(st.serial < 0) return;
        const serial = get(4, 8), diff = Math.min((serial - st.serial) & 0xFF, 7);
        st.serial = serial;
        for(let i = diff - 1; i >= 0; i--) emit('move', FACES[get(12 + 5 * i, 4)] + (get(16 + 5 * i, 1) ? "'" : ''));
      } else if(type === 0x04){ st.serial = get(4, 8); emit('facelets', facelets(get, 12, 33, 47, 91)); }
      else if(type === 0x09) emit('battery', Math.min(get(8, 8), 100));
      else if(type === 0x05) emit('hardware', {name:String.fromCharCode(...Array.from({length:8}, (_, i) => get(40 + 8 * i, 8))).replace(/\0/g, '').trim()});
    },
  },
  gen3:{
    facelets:() => cmd(16, [0x68, 0x01]), battery:() => cmd(16, [0x68, 0x07]), hardware:() => cmd(16, [0x68, 0x04]),
    reset:() => cmd(16, [0x68, 0x05, 0x05, 0x39, 0x77, 0x00, 0x00, 0x01, 0x23, 0x45, 0x67, 0x89, 0xAB]),
    parse(get, st, emit){
      if(get(0, 8) !== 0x55 || get(16, 8) <= 0) return;
      const type = get(8, 8);
      if(type === 0x01){
        if(st.serial < 0) return;
        const serial = get(56, 16, true), face = [2, 32, 8, 1, 16, 4].indexOf(get(74, 6));
        if(serial === st.serial || face < 0) return;
        st.serial = serial; emit('move', FACES[face] + (get(72, 2) === 1 ? "'" : ''));
      } else if(type === 0x02){ st.serial = get(24, 16, true); emit('facelets', facelets(get, 40, 61, 77, 121)); }
      else if(type === 0x10) emit('battery', Math.min(get(24, 8), 100));
    },
  },
  gen4:{
    facelets:() => cmd(20, [0xDD, 0x04, 0x00, 0xED]), battery:() => cmd(20, [0xDD, 0x04, 0x00, 0xEF]), hardware:() => cmd(20, [0xDF, 0x03]),
    reset:() => cmd(20, [0xD2, 0x0D, 0x05, 0x39, 0x77, 0x00, 0x00, 0x01, 0x23, 0x45, 0x67, 0x89, 0xAB]),
    parse(get, st, emit){
      const type = get(0, 8), len = get(8, 8);
      if(type === 0x01){
        if(st.serial < 0) return;
        const serial = get(48, 16, true), face = [2, 32, 8, 1, 16, 4].indexOf(get(66, 6));
        if(serial === st.serial || face < 0) return;
        st.serial = serial; emit('move', FACES[face] + (get(64, 2) === 1 ? "'" : ''));
      } else if(type === 0xED){ st.serial = get(16, 16, true); emit('facelets', facelets(get, 32, 53, 69, 113)); }
      else if(type === 0xEF) emit('battery', Math.min(get(8 + len * 8, 8), 100));
    },
  },
};

/* ---------- MAC-Adresse ---------- */
function macFromAdv(md){
  for(const id of CIC){
    const dv = md && md.get && md.get(id);
    if(dv && dv.byteLength >= 9) return [8, 7, 6, 5, 4, 3].map(i => dv.getUint8(i).toString(16).padStart(2, '0').toUpperCase()).join(':');
  }
  return null;
}
async function findMac(device){
  let saved = null; try{ saved = (JSON.parse(localStorage.getItem(MAC_STORE) || '{}'))[device.id] || null; }catch(_){}
  if(saved) return saved;
  let mac = null;
  if(typeof device.watchAdvertisements === 'function'){
    mac = await new Promise(res => {
      const ac = new AbortController(), done = v => { clearTimeout(t); try{ ac.abort(); }catch(_){} res(v); };
      const t = setTimeout(() => done(null), 8000);
      device.addEventListener('advertisementreceived', e => done(macFromAdv(e.manufacturerData)), {once:true});
      device.watchAdvertisements({signal:ac.signal}).catch(() => done(null));
    });
  }
  if(!mac){
    const v = prompt(T('Der Browser verrät die MAC-Adresse des Würfels nicht. Gib sie ein (steht z. B. in der GAN-App, Format AB:CD:EF:12:34:56):'));
    if(!v) throw new Error(T('Ohne MAC-Adresse lassen sich die Daten des Würfels nicht entschlüsseln.'));
    mac = v.trim().toUpperCase();
  }
  try{ const m = JSON.parse(localStorage.getItem(MAC_STORE) || '{}'); m[device.id] = mac; localStorage.setItem(MAC_STORE, JSON.stringify(m)); }catch(_){}
  return mac;
}

/* ---------- Verbindung ---------- */
const listeners = {};
const on = (ev, f) => { (listeners[ev] = listeners[ev] || []).push(f); };
const emit = (ev, x) => (listeners[ev] || []).forEach(f => { try{ f(x); }catch(e){ console.error(e); } });
let conn = null;

async function connect(){
  if(!supported()) throw new Error(T('Dieser Browser kann kein Bluetooth. Nimm Chrome oder Edge am PC oder unter Android (nicht Safari).'));
  const device = await navigator.bluetooth.requestDevice({
    filters:[{namePrefix:'GAN'}, {namePrefix:'MG'}, {namePrefix:'AiCube'}],
    optionalServices:Object.values(SVC).map(s => s.svc), optionalManufacturerData:CIC,
  });
  emit('status', T('Suche MAC-Adresse …'));
  const mac = await findMac(device);
  emit('status', T('Verbinde …'));
  const gatt = await device.gatt.connect();
  const svcs = await gatt.getPrimaryServices();
  const gen = Object.keys(SVC).find(g => svcs.some(s => s.uuid.toLowerCase() === SVC[g].svc));
  if(!gen){ gatt.disconnect(); throw new Error(T('Unbekannter Würfel: kein bekanntes GAN-Protokoll gefunden.')); }
  const svc = svcs.find(s => s.uuid.toLowerCase() === SVC[gen].svc);
  const cmdCh = await svc.getCharacteristic(SVC[gen].cmd), stCh = await svc.getCharacteristic(SVC[gen].state);
  const set = gen === 'gen2' && /^AiCube/.test(device.name || '') ? KEYS[1] : KEYS[0];
  const k = saltedKey(set, mac), cipher = await makeCipher(k.key, k.iv);
  const st = {serial:-1}, P = PROTO[gen];
  let queue = Promise.resolve();
  const handler = e => {
    const raw = new Uint8Array(e.target.value.buffer.slice(e.target.value.byteOffset, e.target.value.byteOffset + e.target.value.byteLength));
    if(raw.length < 16) return;
    // nacheinander entschlüsseln, damit die Reihenfolge der Züge erhalten bleibt
    queue = queue.then(() => cipher.decrypt(raw)).then(d => P.parse(bitView(d), st, emit)).catch(err => console.error(err));
  };
  stCh.addEventListener('characteristicvaluechanged', handler);
  await stCh.startNotifications();
  const send = async c => cmdCh.writeValue(await cipher.encrypt(c));
  conn = {device, gen, send, P, gatt, stCh, handler};
  device.addEventListener('gattserverdisconnected', () => { conn = null; emit('disconnect'); }, {once:true});
  await send(P.hardware()); await send(P.facelets()); await send(P.battery());
  emit('connect', {name:device.name || 'GAN', gen});
  return conn;
}
function disconnect(){ if(conn){ try{ conn.stCh.removeEventListener('characteristicvaluechanged', conn.handler); conn.gatt.disconnect(); }catch(_){} conn = null; emit('disconnect'); } }
async function resetSolved(){ if(!conn) return; await conn.send(conn.P.reset()); await conn.send(conn.P.facelets()); }
async function requestState(){ if(conn) await conn.send(conn.P.facelets()); }

G.SmartCube = {supported, connect, disconnect, resetSolved, requestState, on, connected:() => !!conn,
  // Test ohne Würfel: fake(true) tut so, als wäre einer verbunden; emit spielt Ereignisse nach
  _test:{makeCipher, saltedKey, bitView, facelets, PROTO, emit, fake:v => { conn = v ? {send:async () => {}, P:PROTO.gen2} : null; }}};
})(typeof window !== 'undefined' ? window : globalThis);
