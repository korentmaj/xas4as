import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
// vrednostni šum iz 3D teksture (64³ naključnih točk): en vzorec namesto osmih zgoščevanj, veliko hitrejše prevajanje in risanje
const NN = 64, NT = new THREE.Data3DTexture(new Uint8Array(NN ** 3), NN, NN, NN); { const d = NT.image.data; let a = 20991231; for (let i = 0; i < d.length; i++) { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; d[i] = t >>> 8; } }
Object.assign(NT, { format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, unpackAlignment: 1, needsUpdate: true });
export const NOISETEX = { value: NT };
// Paket prostih (CC0) modelov in tekstur; vgrajen v HTML kot base64 v <script id="pack">
let B, H; const T = {}, GEO = {}; export const AVG = {}; export let HDR = null;
const TY = { f4: Float32Array, i1: Int8Array, u1: Uint8Array, u2: Uint16Array, u4: Uint32Array, i2: Int16Array };
const NOFLIP = new Set(['mutant_d']);
export async function loadAssets(prog = () => { }) {
  const el = document.getElementById('pack'), s = el.textContent.trim(); el.remove(); await new Promise(r => setTimeout(r, 30));
  if (Uint8Array.fromBase64) B = Uint8Array.fromBase64(s); else { const q = atob(s); B = new Uint8Array(q.length); for (let i = 0; i < q.length; i++) B[i] = q.charCodeAt(i); }
  const n = new DataView(B.buffer).getUint32(0, true); H = JSON.parse(new TextDecoder().decode(B.subarray(4, 4 + n))); B = B.slice(4 + n);
  const im = Object.entries(H).filter(e => e[1].t === 'img'); let k = 0;
  await Promise.all(im.map(async ([name, h]) => {
    const b = await createImageBitmap(new Blob([B.subarray(h.o, h.o + h.l)]), { imageOrientation: NOFLIP.has(name) ? 'none' : 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const t = T[name] = new THREE.Texture(b); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (name.endsWith('_d')) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; AVG[name] = h.avg; prog(++k / im.length);
  }));
  const h = H.street_hdr, d = new HDRLoader().parse(B.slice(h.o, h.o + h.l).buffer); HDR = new THREE.DataTexture(d.data, d.width, d.height, THREE.RGBAFormat, d.type); HDR.mapping = THREE.EquirectangularReflectionMapping; HDR.minFilter = HDR.magFilter = THREE.LinearFilter; HDR.flipY = true; HDR.needsUpdate = true;
}
export const tex = n => T[n] || (() => { throw new Error('tekstura ' + n); })();
// surovi podatki: { atr: {ime: {a: TypedArray, n: velikost}}, i, i2, x: dodatno, g: [[vloga, zacetek, stevilo]] }
export function raw(name) {
  const e = H[name]; if (!e) throw new Error('model ' + name); const l = new DataView(B.buffer, e.o).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(B.subarray(e.o + 4, e.o + 4 + l))), o = e.o + 4 + l, g = ([t, c, off, n]) => ({ a: new TY[t](B.buffer.slice(o + off, o + off + n * c * TY[t].BYTES_PER_ELEMENT)), n: c });
  const atr = {}; for (const k in h.a) atr[k] = g(h.a[k]); return { atr, i: h.i && g(h.i).a, i2: h.i2 && g(h.i2).a, x: h.x || {}, g: h.g || [] };
}
const RAW = new Set(['skinIndex', 'reg']);
export function geo(name) {
  if (GEO[name]) return GEO[name]; const r = raw(name), g = new THREE.BufferGeometry(); for (const k in r.atr) if (k !== 'q' && k !== 'pel') g.setAttribute(k, new THREE.BufferAttribute(r.atr[k].a, r.atr[k].n, !RAW.has(k) && !(r.atr[k].a instanceof Float32Array)));
  if (r.i) g.setIndex(new THREE.BufferAttribute(r.i, 1)); g.userData = { g: r.g, x: r.x, i2: r.i2 }; return GEO[name] = g;
}
// del modela z eno vlogo materiala (npr. 'paint', 'glass')
export function part(name, role) { const g = geo(name), d = g.userData.g.find(q => q[0] === role); if (!d) return null; const p = new THREE.BufferGeometry(); for (const k in g.attributes) p.setAttribute(k, g.attributes[k]); p.setIndex(new THREE.BufferAttribute(g.index.array.slice(d[1], d[1] + d[2]), 1)); return p; }

// surovi bajti zvoka (t:'snd'), npr. snd('v_b1')
export const snd = n => { const h = H[n]; return h && B.slice(h.o, h.o + h.l).buffer; };
