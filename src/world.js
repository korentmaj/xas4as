import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { THREE, G, V, R, NEON, H, gridH, GN, GS, GO, PITCH, CITY, TEMPLES, pathAt, VALE, VILLAGE, MAT, addBox, Kit, canvasTex, clamp, lerp, smooth, matOf, instances } from './core.js';
import { geo, tex, AVG } from './assets.js';
import { initLevel, tickLevel, lit, clearAt } from './level.js';
import { U, tickGfx, trail, updateTrail, texMat, std, terrainMat, roadMat, facadeMat, twigMat, signMat, holoMat } from './gfx.js';

const hub = [0, 0], PARKS = ['-2,1', '2,-2', '1,3', '-3,-3'], JUNK = ['3,1', '-1,-2'], MARKET = ['1,0'];
export const blocks = []; // za zemljevid
const LAMP = 'lamp';
let train = [], fir, sky, snow, dir, hemi, pool = [], tree, star, sleigh, holo = [], glowRing;

const SIGNS = ['MULLED WINE 24/7', 'FRUITCAKE.EXE', 'SD CARDS', 'ORACLE KEBAB', 'OLYMPUS INC.', 'GIFT LOANS', 'HEAVEN VR', 'NOODLES 2099', "BE GOOD, WE'RE WATCHING", 'SOUL PAWN SHOP', 'OLD CAR CLINIC', 'HOTEL MANGER', 'HAPPY NEW YEAR +12%', 'PAWS & CLAWS', "MINOTAUR'S BAR", 'LIMB EXCHANGE'];
const signTex = () => canvasTex(2048, 1024, (c) => SIGNS.forEach((s, i) => {
  const x = i % 4 * 512, y = (i / 4 | 0) * 256, col = NEON[i % 5]; c.save(); c.beginPath(); c.rect(x, y, 512, 256); c.clip();
  c.fillStyle = i % 3 ? '#0b0a14' : col; c.fillRect(x, y, 512, 256); c.strokeStyle = i % 3 ? col : '#0b0a14'; c.lineWidth = 8; c.strokeRect(x + 14, y + 14, 484, 228);
  c.fillStyle = i % 3 ? col : '#0b0a14'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const ws = s.split(' '), lines = s.length > 11 && ws.length > 1 ? [ws.slice(0, Math.ceil(ws.length / 2)).join(' '), ws.slice(Math.ceil(ws.length / 2)).join(' ')] : [s];
  let fs = 110; do { c.font = `800 ${fs -= 4}px Bahnschrift, "Arial Narrow", Arial`; } while (Math.max(...lines.map(l => c.measureText(l).width)) > 440);
  lines.forEach((l, k) => c.fillText(l, x + 256, y + 132 + (k - (lines.length - 1) / 2) * fs * 1.02)); c.restore();
}));

// UV v okenskih celicah: 1 celica = 3 m x 3,5 m
const boxUV = (x, y, z, w, h, d, cw = 3, chh = 3.5) => {
  const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); const u = g.attributes.uv, off = Math.floor(R() * 40), n = u.count, a = new Float32Array(n).fill(Math.floor(R() * 997) / 97);
  for (let i = 0; i < n; i++) { const f = i >> 2; u.setXY(i, off + u.getX(i) * Math.max(1, Math.round((f < 2 ? d : w) / cw)), u.getY(i) * Math.max(1, Math.round(h / chh))); } g.setAttribute('aS', new THREE.BufferAttribute(a, 1)); return g;
};
// veliko kopij pravega modela
export const props = (name, mat, list, shadow = true, layer = 0) => instances([[geo(name), mat, true]], list, shadow, layer);
export const lift = n => { const a = AVG[n + '_d']; return Math.min(12, .5 / ((a[0] + a[1] + a[2]) / 3)); };
let toy; export const toyMat = () => toy ||= std({ roughness: .55, snow: .8 });
// plamen in para: ploskve, obrnjene h kameri
export function billboards(list, kind) {
  const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(1, 1); g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('uv', p.attributes.uv); g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(l => [l.x, l.y, l.z, l.s || 1])), 4)); g.instanceCount = list.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: kind === 1 ? THREE.NormalBlending : THREE.AdditiveBlending, uniforms: { t: U.t }, vertexShader: `attribute vec4 iP;varying vec2 u;varying float s;void main(){u=uv;s=fract(iP.x*7.13+iP.z*3.7);vec3 c=iP.xyz,v=cameraPosition-c;v.y=0.;v=normalize(v);vec3 r=vec3(v.z,0.,-v.x);vec2 z=${kind === 1 ? 'vec2(2.4,5.)' : 'vec2(1.05,1.7)'}*iP.w;gl_Position=projectionMatrix*viewMatrix*vec4(c+r*position.x*z.x+vec3(0.,(position.y+.5)*z.y,0.),1.);}`,
    fragmentShader: `varying vec2 u;varying float s;uniform float t;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float v(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float f(vec2 p){return v(p)*.55+v(p*2.1)*.3+v(p*4.3)*.15;}
    void main(){vec2 p=vec2(u.x-.5,u.y);${kind === 1 ? 'float n=f(vec2(p.x*3.+sin(t*.3+s*9.),p.y*3.-t*.55)+s*30.);float a=smoothstep(.5,.05,abs(p.x)/(.35+p.y*.65))*smoothstep(0.,.12,p.y)*smoothstep(1.,.25,p.y)*smoothstep(.25,.75,n)*.34;gl_FragColor=vec4(vec3(.42,.36,.5),a);' : 'float n=f(vec2(p.x*4.,p.y*2.6-t*2.1)+s*30.);p.x+=(n-.5)*.35*p.y;float d=abs(p.x)*2.6+p.y*1.05+(n-.5)*.75;float a=smoothstep(.85,.2,d)*smoothstep(0.,.08,p.y);vec3 c=mix(vec3(1.,.16,.02),vec3(1.,.72,.22),smoothstep(.55,.1,d));' + (kind ? 'c=mix(vec3(.01,.9,.35),vec3(.55,1.,.75),smoothstep(.55,.1,d));' : '') + 'gl_FragColor=vec4(c*a*3.4,a);'}}` })); m.frustumCulled = false; m.renderOrder = 3; m.layers.set(kind === 1 ? 1 : 0); G.scene.add(m);
}
/* ---- iglavec: kartice z vejami, normale kot krogla za mehko senčenje ---- */
const treeCh = [];
const TW = [[105, 388, 322, 647, 255], [388, 660, 368, 692, 518], [402, 648, 10, 294, 535]].map(q => q.map(v => v / 700));
export function firGeo(H = 12, Rr = 3, rings = 12, per = 8, cross = 2, y0 = 1.3, seed = 1) {
  let sd = seed * 77.7; const r = () => { sd = Math.sin(sd * 12.9898 + 4.1) * 43758.5453; sd -= Math.floor(sd); return sd; }, P = [], N = [], T = [], B = [], I = [];
  for (let k = 0; k < rings; k++) { const u = k / (rings - 1), y = y0 + (H - y0 - .4) * u ** .92, L = Rr * (1 - u) ** .85 + .45 * Rr / 3, n = Math.max(3, Math.round(per * (1 - u * .55)));
    for (let q = 0; q < n; q++) for (let c = 0; c < cross; c++) {
      const a = (q + (k % 2) * .5 + (r() - .5) * .5) / n * 6.2832, l = L * (.82 + r() * .32), w = l * (.72 + .12 * r()) * (cross > 1 ? 1 : 1.25), ox = Math.cos(a), oz = Math.sin(a), roll = (c ? -1 : 1) * (cross > 1 ? .55 : .2 * (r() - .5)) + (r() - .5) * .3, dr = lerp(.55, -.35, u) + (r() - .5) * .16, [x0, x1, v0, v1, xs] = TW[r() * 3 | 0], b = P.length / 3, top = r(), sx = -oz * Math.cos(roll), sy = Math.sin(roll), sz = ox * Math.cos(roll);
      for (let s = 0; s < 3; s++) { const f = s / 2, R0 = f * l, Y = y - dr * R0 * (.55 + .45 * f) + f * f * l * .1; for (const e of [0, 1]) { const t = ((e ? x1 : x0) - xs) / (x1 - x0), px = ox * R0 + sx * t * w, py = Y + sy * t * w, pz = oz * R0 + sz * t * w; P.push(px, py, pz); const nl = Math.hypot(px * .8, .9, pz * .8) || 1; N.push(px * .8 / nl, .9 / nl, pz * .8 / nl); T.push(e ? x1 : x0, 1 - lerp(v1, v0, f)); B.push(.12 + .88 * Math.min(1, R0 / Rr / (1.02 - u * .9) * .95 + u * .15), top); } }
      I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4, b + 3, b + 5, b + 4);
    } }
  const g = new THREE.BufferGeometry(); for (const [n, a, z] of [['position', P, 3], ['normal', N, 3], ['uv', T, 2], ['aB', B, 2]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), z)); g.setIndex(I); return g;
}
export const mesh = (g, m, s = true) => { const q = new THREE.Mesh(g, m); q.castShadow = s; q.receiveShadow = true; G.scene.add(q); return q; };

// podrobnosti na steni: klime, cevi, požarne stopnice
function greeble(k, px, pz, ax, az, len, h) {
  const at = (o, y, d) => [px + ax * d + (ax ? 0 : o), y, pz + az * d + (az ? 0 : o)], sz = (a, b, c) => ax ? [c, b, a] : [a, b, c], bx = (o, y, d, a, b, c, col, q) => { const s = sz(a, b, c); k.box(s[0], s[1], s[2], col, { p: at(o, y, d), ...q }); };
  for (let i = 0; i < 5; i++) if (R() < .75) { const o = (Math.floor(R() * len / 3) + .5) * 3 - len / 2, y = 3.5 * (2 + (R() * (h / 3.5 - 3) | 0)) + .32; bx(o, y, .28, .9, .55, .5, '#a9b0bd', { mat: 'metal' }); bx(o, y, .55, .5, .4, .03, '#20232c'); }
  if (R() < .6) { const o = (R() < .5 ? -1 : 1) * (len / 2 - .35), H1 = h - 4; k.cyl(.09, .09, H1, '#6a7080', { p: at(o, 3.6 + H1 / 2, .1), seg: 7, mat: 'metal' }); for (let y = 6; y < h - 2; y += 6) k.cyl(.13, .13, .16, '#4b505e', { p: at(o, y, .1), seg: 7, chrome: 1 }); }
  if (h > 20 && len > 14 && R() < .34) { const top = Math.min(h - 3, 26); for (let y = 7, n = 0; y < top; y += 3.5, n++) { bx(0, y, .75, 4.2, .07, 1.2, '#3a2d30', { mat: 'metal' }); bx(0, y + .95, 1.33, 4.2, .05, .05, '#4a3a3e', { chrome: 1 }); bx(0, y + .5, 1.33, 4.2, .04, .04, '#4a3a3e', { chrome: 1 }); for (let q = -2; q <= 2; q++) bx(q * 1.03, y + .5, 1.33, .04, .95, .04, '#4a3a3e', { chrome: 1 });
    if (y + 3.5 < top) for (let q = 0; q < 9; q++) { const u = (q + .5) / 9; bx((n % 2 ? 1 : -1) * (u - .5) * 3.2, y + u * 3.5, .95, .36, .05, .6, '#4a3a3e', { mat: 'metal' }); } } }
}
function city() {
  const chunks = {}, chunkOf = (bx, bz) => chunks[(bx + 3 >> 1) + ',' + (bz + 3 >> 1)] ||= { fac: [[], [], [], []], shop: [], deco: new Kit() }, stat = [], steam = [], iron = [], canes = [], signs = [], lamps = [], bulbs = [], scrap = [];
  const sign = (i, x, y, z, ry, w, h, rz = 0) => { const g = new THREE.PlaneGeometry(w, h); if (rz) g.rotateZ(rz); const u = g.attributes.uv; for (let k = 0; k < 4; k++) u.setXY(k, (i % 4 + u.getX(k)) / 4, 1 - ((i / 4 | 0) + 1 - u.getY(k)) / 4); g.rotateY(ry); g.translate(x, y, z); g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(4).fill(R()), 1)); signs.push(g); };
  // tla: en senčilnik za asfalt, pločnike, plundro in luže
  const gp = new THREE.PlaneGeometry(CITY * 2, CITY * 2, 1, 1); gp.rotateX(-Math.PI / 2); gp.translate(0, .03, 0); const rm = lit(roadMat(PITCH, CITY), true); mesh(gp, rm, false); const walk = [], park = [];
  for (let bx = -3; bx <= 3; bx++) for (let bz = -3; bz <= 3; bz++) {
    const cx = bx * PITCH, cz = bz * PITCH, k = bx + ',' + bz, dist = Math.hypot(bx, bz);
    const kind = k === '0,0' ? 'hub' : PARKS.includes(k) ? 'park' : JUNK.includes(k) ? 'junk' : MARKET.includes(k) ? 'market' : 'city';
    const bl = { cx, cz, kind, b: [] }; blocks.push(bl);
    const { fac, shop, deco } = chunkOf(bx, bz); { const g = new THREE.BoxGeometry(44, .16, 44); g.translate(cx, .0, cz); (kind === 'park' ? park : walk).push(g); }
    for (let q = -1; q <= 1; q += 2) deco.box(44.3, .2, .3, '#8a8f9c', { p: [cx, .01, cz + q * 22], mat: 'concrete' }).box(.3, .2, 44.3, '#8a8f9c', { p: [cx + q * 22, .01, cz], mat: 'concrete' });
    if (R() < .7) steam.push({ x: cx + 29 - 4, y: .05, z: cz + 29 - 13 + (R() - .5) * 3, s: .8 + R() * .5 });
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const l = { x: cx + a * 21, y: .08, z: cz + b * 21, ry: Math.atan2(a, b), cane: kind !== 'city' }; lamps.push(l); (l.cane ? canes : iron).push(l); }
    if (kind === 'city') {
      const L = R(), lots = dist > 3.3 || L < .45 ? [[-9.3, -9.3, 16.4, 16.4], [9.3, -9.3, 16.4, 16.4], [-9.3, 9.3, 16.4, 16.4], [9.3, 9.3, 16.4, 16.4]] : L < .75 ? [[-9.5, 0, 16.5, 35], [9.5, 0, 16.5, 35]] : [[0, 0, 34, 34]];
      lots.forEach(([ox, oz, w, d], li) => {
        const olimp = k === '0,2' && li === 0; let h = Math.round((18 + R() * 26 + Math.max(0, 3.6 - dist) * R() * 26) / 3.5) * 3.5; if (olimp) h = 126;
        const x = cx + ox, z = cz + oz, f = R() * 4 | 0, col = NEON[R() * 5 | 0]; bl.b.push([x, z, w, d]);
        // spodnji del, umaknjeni zgornji del, sneg na strehi, neonski robovi
        const tiers = h > 45 ? [[1, h * .62], [.74, h * .38]] : [[1, h]]; let y = 0;
        for (const [s, th] of tiers) {
          const W = w * s, D = d * s; fac[f].push(boxUV(x, y, z, W, th, D)); addBox(x - W / 2, y, z - D / 2, x + W / 2, y + th, z + D / 2, { bld: 1 }); y += th;
          deco.box(W + .6, .5, D + .6, '#8e93a6', { p: [x, y - .1, z], mat: 'concrete' }); for (const q of [-1, 1]) deco.box(W + .6, .7, .3, '#7d8296', { p: [x, y + .3, z + q * (D / 2 + .15)], mat: 'concrete' }).box(.3, .7, D + .6, '#7d8296', { p: [x + q * (W / 2 + .15), y + .3, z], mat: 'concrete' });
          for (let fl = 3.5 * (2 + (li + bx + 9) % 3); fl < th - 4; fl += 3.5 * 4) deco.box(W + .3, .22, D + .3, '#8a90a4', { p: [x, y - th + fl, z], mat: 'concrete' });
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) if (R() < .4) deco.box(.16, th * .96, .16, col, { p: [x + sx * W / 2, y - th / 2, z + sz * D / 2], glow: 1.7 });
          deco.box(W + .3, .12, .12, col, { p: [x, y - .55, z + D / 2 + .1], glow: 1.8 }).box(W + .3, .12, .12, col, { p: [x, y - .55, z - D / 2 - .1], glow: 1.8 });
        }
        // izložbe v pritličju
        const sc = NEON[(li + bx + 7) % 5];
        for (const [ax, az, len] of [[0, 1, w], [0, -1, w], [1, 0, d], [-1, 0, d]]) {
          const px = x + ax * (w / 2 + .06), pz = z + az * (d / 2 + .06);
          shop.push(boxUV(px, .35, pz, ax ? .12 : len * .84, 2.4, az ? .12 : len * .84, 2.6, 2.4)); deco.box(ax ? .5 : len * .9, .1, az ? .5 : len * .9, sc, { p: [px, 3.1, pz], glow: 1.25 });
          deco.box(ax ? 1.6 : len * .9, .12, az ? 1.6 : len * .9, '#5a3440', { p: [px + ax * .7, 3.35, pz + az * .7], mat: 'metal' }); for (let q = 0; q < 7; q++) { const o = (R() - .5) * len * .86, il = .2 + R() * .45; deco.cone(.045, il, '#dff1ff', { p: [px + (ax ? ax * 1.45 : o), 3.29 - il / 2, pz + (az ? az * 1.45 : o)], r: [Math.PI, 0, 0], seg: 5, chrome: 1 }); }
          greeble(deco, px, pz, ax, az, len, h > 45 ? h * .62 : h);
          if (R() < .62) sign(R() * 16 | 0, px + ax * .5, 5.4 + R() * 3, pz + az * .5, Math.atan2(ax, az), 7, 3.5);
          if (h > 30 && R() < .4) sign(R() * 16 | 0, px + ax * .3, 16 + R() * (h * .5 - 14), pz + az * .3, Math.atan2(ax, az), 13, 6.5, R() < .35 ? Math.PI / 2 : 0);
        }
        if (olimp) for (const [ry, ax, az] of [[Math.PI, 0, -1], [0, 0, 1], [Math.PI / 2, 1, 0], [-Math.PI / 2, -1, 0]]) { sign(4, x + ax * (w / 2 + .5), 66, z + az * (d / 2 + .5), ry, 15, 7.5); sign(8, x + ax * (w / 2 + .5), 44, z + az * (d / 2 + .5), ry, 14, 7); }
        // klima, antene
        for (let q = 0; q < 3; q++) { const a = x + (R() - .5) * w * .5, b = z + (R() - .5) * d * .5; if (R() < .25) { for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) deco.cyl(.08, .08, 2.6, '#4b4f5c', { p: [a + u, y + 1.3, b + v], seg: 5, mat: 'metal' }); deco.cyl(1.5, 1.5, 2.6, '#7a5238', { p: [a, y + 3.8, b], seg: 14, mat: 'wood' }).cone(1.7, 1.1, '#59463c', { p: [a, y + 5.6, b], seg: 14, mat: 'wood' }).tor(1.52, .05, '#33363f', { p: [a, y + 3.2, b], r: [Math.PI / 2, 0, 0], chrome: 1 }).tor(1.52, .05, '#33363f', { p: [a, y + 4.4, b], r: [Math.PI / 2, 0, 0], chrome: 1 }); } else if (R() < .5) deco.box(1.8, 1.3, 1.5, '#7b8496', { p: [a, y + .8, b], mat: 'metal' }).cyl(.55, .55, .12, '#20232c', { p: [a, y + 1.5, b], seg: 14 }).cyl(.2, .2, 1.8, '#8a92a4', { p: [a + 1.6, y + 1, b], seg: 8, chrome: 1 }); else { deco.cyl(.06, .1, 7, '#59627a', { p: [a, y + 3.5, b], seg: 5 }).box(1.6, .04, .04, '#59627a', { p: [a, y + 5.6, b] }).box(1.1, .04, .04, '#59627a', { p: [a, y + 6.1, b] }).sph(.22, '#ff2b4e', { p: [a, y + 7, b], glow: 3, seg: 6 }); } }
        if (R() < .5) scrap.push({ x: x + w / 2 + 1.2, y: .1, z: z + (R() - .5) * d * .5, ry: R() * 6, s: .8 + R() * .5 });
      });
    }
    if (kind === 'junk') { for (let q = 0; q < 14; q++) { const s = { x: cx + (R() - .5) * 36, y: .1, z: cz + (R() - .5) * 36, ry: R() * 6, s: 1 + R() }; if (bx !== 3 || s.z > 50 || s.x > 174) scrap.push(s); } }
    if (kind === 'market' || kind === 'hub') for (let q = 0; q < (kind === 'hub' ? 6 : 10); q++) { // stojnice
      const a = q / (kind === 'hub' ? 6 : 10) * Math.PI * 2 + .5, r = 17, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, c = NEON[q % 5], sw = Math.abs(Math.cos(a)) > .7; const [w, d] = sw ? [2.4, 4] : [4, 2.4];
      deco.box(w, 1.1, d, '#8a5b40', { p: [x, .6, z], mat: 'wood' }).box(w + .8, .18, d + .8, q % 2 ? '#b3122d' : '#0f6b46', { p: [x, 2.9, z], mat: 'fabric' });for (let u = 0; u < 9; u++) deco.sph(.12 + R() * .06, NEON[u % 5], { p: [x + (R() - .5) * w * .8, 1.24, z + (R() - .5) * d * .8], seg: 7, chrome: u % 2 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) deco.cyl(.06, .06, 2, '#a5734c', { mat: 'wood', p: [x + sx * w * .45, 1.9, z + sz * d * .45], seg: 6 });
      deco.box(w + .9, .08, .08, c, { p: [x, 2.78, z + d / 2 + .42], glow: 2 }).box(w + .9, .08, .08, c, { p: [x, 2.78, z - d / 2 - .42], glow: 2 });
      addBox(x - w / 2, 0, z - d / 2, x + w / 2, 1.15, z + d / 2); addBox(x - w / 2 - .4, 2.8, z - d / 2 - .4, x + w / 2 + .4, 3.1, z + d / 2 + .4);
    }
  }
  // girlande čez ceste
  for (let i = 0; i < 8; i++) for (let j = -3; j <= 3; j++) for (const ax of [0, 1]) for (const o of [-11, 11]) for (let q = 0; q <= 14; q++) {
    const u = q / 14, s = (u - .5) * 16, y = 8.6 - 2.2 * (1 - (2 * u - 1) ** 2), c = (i - 3.5) * PITCH, m = j * PITCH + o; bulbs.push({ x: ax ? c + s : m, y, z: ax ? m : c + s, c: q + i });
  }
  const bm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.13, 0), new THREE.MeshBasicMaterial(), bulbs.length), o = new THREE.Object3D(), C = new THREE.Color();
  bulbs.forEach((b, i) => { o.position.set(b.x, b.y, b.z); o.updateMatrix(); bm.setMatrixAt(i, o.matrix); bm.setColorAt(i, C.set(NEON[b.c % 3]).multiplyScalar(2.6)); }); G.scene.add(bm);
  { const L = []; for (let q = 0; q < bulbs.length - 1; q++) if (q % 15 !== 14) L.push(bulbs[q].x, bulbs[q].y + .14, bulbs[q].z, bulbs[q + 1].x, bulbs[q + 1].y + .14, bulbs[q + 1].z); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(L, 3)); G.scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#0a1a12' }))); }
  // svetilke: sladkorne palice na trgih, litoželezne ob cestah
  const lk = new Kit(); for (let q = 0; q < 8; q++) lk.cyl(.11, .11, .62, q % 2 ? '#d3203f' : '#f6f2ee', { p: [0, .31 + q * .62, 0], seg: 12 });
  lk.tor(.5, .1, '#f6f2ee', { p: [0, 4.95, .5], r: [0, Math.PI / 2, 0], arc: Math.PI, seg: 16 }).sph(.24, '#ffd58a', { p: [0, 4.75, 1], glow: 3.2, seg: 10 }).box(.5, .28, .12, '#c4163a', { p: [0, 3.6, .14], r: [0, 0, .3] }).box(.5, .28, .12, '#c4163a', { p: [0, 3.6, .14], r: [0, 0, -.3] }).cyl(.3, .36, .25, '#8a90a4', { p: [0, .1, 0], mat: 'concrete' }); lk.instance(canes);
  props(LAMP, texMat('lamp', 1, { metalness: .4 }), iron); const gl = new Kit(); gl.sph(.13, '#ffce86', { p: [0, 4.42, 0], glow: 5, seg: 10 }); gl.instance(iron, false, false); props('k_wreath-decorated', toyMat(), iron.filter((_, i) => i % 2).map(l => ({ ...l, x: l.x + Math.sin(l.ry) * .16, z: l.z + Math.cos(l.ry) * .16, y: 2.7, s: .8 })));
  for (const l of lamps) { const o = l.cane ? 1.7 : .5; G.lamps.push({ x: l.x + Math.sin(l.ry) * o, y: l.cane ? 3.9 : 4, z: l.z + Math.cos(l.ry) * o, c: '#ffb866', i: 38 }); }
  mesh(mergeGeometries(walk), rm, false); const pm = lit(terrainMat()); for (const g of park) { g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(.86), 3)); } mesh(mergeGeometries(park), pm, false); G.snowMat = pm;
  const fm = [0, 1, 2, 3].map(i => lit(facadeMat(i), true)), sm = facadeMat(1, true); for (const c of Object.values(chunks)) { c.fac.forEach((g, i) => g.length && mesh(mergeGeometries(g), fm[i])); if (c.shop.length) mesh(mergeGeometries(c.shop), sm, false); G.scene.add(c.deco.build(true, true)); }
  mesh(mergeGeometries(signs), signMat(signTex()), false);
  // kipi, hidranti, smetnjaki, zaboji, podgane
  const at = (n, f) => Array.from({ length: n }, () => { const b = blocks[R() * blocks.length | 0], e = R() < .5, s = R() < .5 ? -1 : 1, u = (R() - .5) * 34; return { x: b.cx + (e ? s * f : u), y: .08, z: b.cz + (e ? u : s * f), ry: R() * 6.3 }; });
  const dk = new Kit(); dk.cyl(.3, .26, .9, '#6d7688', { p: [0, .45, 0], seg: 14, chrome: 1 }).cyl(.33, .33, .1, '#4a5162', { p: [0, .93, 0], seg: 14, chrome: 1 }).tor(.3, .02, '#33d6ff', { p: [0, .7, 0], r: [Math.PI / 2, 0, 0], glow: 1.6 }); dk.instance(at(60, 20.6), true, true, 1);
  const hy = new Kit(); hy.cyl(.14, .17, .6, '#c4203a', { p: [0, .3, 0], seg: 12, mat: 'metal' }).sph(.15, '#c4203a', { p: [0, .62, 0], mat: 'metal' }).cyl(.07, .07, .44, '#d9b24a', { p: [0, .42, 0], r: [0, 0, Math.PI / 2], chrome: 1 }); hy.instance(at(36, 21.2), true, true, 1); props('crate', texMat('crate'), at(50, 19.6).map(l => ({ ...l, s: .62 })), true, 1); props('rat', texMat('rat', 0), at(45, 20.9), false, 1);
  const hubS = [], P0 = [[0, -21, 0], [0, 21, Math.PI]]; for (const [x, z, ry] of [[-15, -15, .8], [15, -15, -.8], [-15, 15, 2.35], [15, 15, -2.35]]) hubS.push({ x, y: .08, z, ry, s: .9 }); props('k_nutcracker', toyMat(), hubS); for (const h of hubS) addBox(h.x - .8, 0, h.z - .8, h.x + .8, 3.1, h.z + .8);
  const sm2 = [], rd = [], hs = []; for (const b of blocks) { if (b.kind === 'park') { for (let q = 0; q < 3; q++) sm2.push({ x: b.cx + (R() - .5) * 26, y: .06, z: b.cz + (R() - .5) * 26, ry: R() * 6, s: .8 + R() * .3 }); rd.push({ x: b.cx + 6, y: .06, z: b.cz - 7, ry: R() * 6 }, { x: b.cx + 9, y: .06, z: b.cz - 5, ry: R() * 6 }); hs.push({ x: b.cx, y: 1.0, z: b.cz, ry: R() * 6 }); } }
  props('k_snowman-hat', toyMat(), sm2); props('k_reindeer', toyMat(), rd); props('horse', texMat('horse', 1, { color: new THREE.Color().setScalar(lift('horse')) }), hs); const pk = new Kit(); pk.box(2.4, 1, 3.6, '#c9cede', { p: [0, .5, 0], mat: 'marble' }).box(2.8, .25, 4, '#c9cede', { p: [0, .12, 0], mat: 'marble' }); pk.instance(hs.map(h => ({ ...h, y: .05 }))); for (const h of hs) addBox(h.x - 1.5, 0, h.z - 1.5, h.x + 1.5, 3.6, h.z + 1.5);
  billboards(steam, 1);
  // kupi starega železja
  const sk = new Kit(); sk.box(1.2, .5, .9, '#6b5a4a', { p: [0, .25, 0], r: [0, .3, .1], chrome: 1 }).box(.8, .4, .8, '#46566e', { p: [.3, .65, .1], r: [.3, .7, 0], chrome: 1 }).tor(.38, .13, '#1a1a1f', { p: [-.5, .4, .5], r: [.8, .3, 0] }).cyl(.08, .08, 1.5, '#a0522d', { p: [-.3, .8, -.2], r: [.5, 0, .9], chrome: 1 }).box(.1, .1, .5, '#33d6ff', { p: [.35, .9, .2], glow: 2 });
  const ss = sk.instance(scrap, true, true, 1); scrap.forEach((s, i) => G.nodes.push({ kind: 'scrap', x: s.x, y: s.y, z: s.z, hp: 4, max: 4, r: 1.2, show: v => ss(i, v) }));
  // sodi z ognjem
  const fk = new Kit(); fk.cyl(.42, .38, .95, '#8a5a44', { p: [0, .5, 0], seg: 16, mat: 'metal' }).tor(.42, .03, '#6b4636', { p: [0, .97, 0], r: [Math.PI / 2, 0, 0], mat: 'metal' }).tor(.41, .025, '#6b4636', { p: [0, .62, 0], r: [Math.PI / 2, 0, 0], mat: 'metal' }).cyl(.36, .36, .05, '#ff7a1e', { p: [0, .9, 0], glow: 2.4 });
  const bar = []; for (const b of blocks) if (b.kind !== 'city' || R() < .5) bar.push({ x: b.cx + (b.kind === 'hub' ? 13 : 20.5), y: .08, z: b.cz + (b.kind === 'hub' ? 6 : (R() - .5) * 20) }); fk.instance(bar, true, false); billboards(bar.map(b => ({ ...b, y: b.y + .82 })), 0);
  for (const b of bar) { G.heat.push({ x: b.x, y: 1, z: b.z, r: 7 }); G.lamps.push({ x: b.x, y: 1.9, z: b.z, c: '#ff8a3a', i: 24, fire: 1 }); }
}

function bigTree() {
  const k = new Kit(), pts = []; k.cyl(1.2, 2, 9, '#7a5a48', { p: [0, 4.5, 0], mat: 'bark', seg: 16 }); for (let i = 0; i < 8; i++) { const y = 4 + i * 4.4, r = 9.2 - i * .95; addBox(-r * .55, y, -r * .55, r * .55, y + 4.4, r * .55); }
  const fg = mergeGeometries([firGeo(46, 10.5, 30, 20, 2, 4, 3), firGeo(45, 8, 22, 16, 2, 5, 4)]); mesh(fg, fir ||= lit(twigMat())); for (let i = 0; i < 90; i++) { const u = (i + .5) / 90, a = i * 2.4, r = 9.3 * (1 - u) + .7; k.sph(.26 + R() * .22, NEON[i % 5], { p: [Math.cos(a) * r, 4.4 + u * 38, Math.sin(a) * r], chrome: 1, seg: 14 }); }
  // vlakec okoli smreke
  const tm = std({ roughness: .5 }); for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(geo(i ? 'k_train-wagon' : 'k_train-locomotive'), tm); m.castShadow = true; G.scene.add(m); train.push(m); } k.tor(10.9, .05, '#8b93a5', { p: [0, .14, 0], r: [Math.PI / 2, 0, 0], seg: 90, chrome: 1 }).tor(11.9, .05, '#8b93a5', { p: [0, .14, 0], r: [Math.PI / 2, 0, 0], seg: 90, chrome: 1 }); for (let i = 0; i < 72; i++) { const a = i / 72 * 6.2832; k.box(1.5, .08, .2, '#6b4a36', { p: [Math.cos(a) * 11.4, .1, Math.sin(a) * 11.4], r: [0, -a, 0], mat: 'wood' }); }
  addBox(-1.8, 0, -1.8, 1.8, 5, 1.8); addBox(-1, 39, -1, 1, 46, 1);
  for (let i = 0; i < 620; i++) { const u = i / 620, a = u * Math.PI * 24, r = 9.4 * (1 - u) + .5; pts.push([Math.cos(a) * r, 4.6 + u * 39, Math.sin(a) * r, i]); }
  tree = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.17, 0), new THREE.MeshBasicMaterial(), pts.length); const o = new THREE.Object3D(); pts.forEach((p, i) => { o.position.set(p[0], p[1], p[2]); o.scale.setScalar(i % 9 ? 1 : 2.4); o.updateMatrix(); tree.setMatrixAt(i, o.matrix); tree.setColorAt(i, new THREE.Color(NEON[i % 4]).multiplyScalar(2.4)); }); G.scene.add(tree);
  G.scene.add(k.build(true, true)); const s = new Kit(); for (let i = 0; i < 5; i++) s.cone(.55, 2.6, '#ffd35c', { p: [Math.sin(i * 1.2566) * 1.2, Math.cos(i * 1.2566) * 1.2, 0], r: [0, 0, -i * 1.2566], glow: 3, seg: 4 }); star = s.build(); star.position.y = 47; G.scene.add(star);
  glowRing = new THREE.Group(); for (let i = 0; i < 3; i++) { const tg = new THREE.TorusGeometry(11.6 - i * 2.8, .22, 8, 90), tc = new THREE.Color(NEON[[1, 0, 2][i]]).multiplyScalar(1.6), n = tg.attributes.position.count; tg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => tc.toArray()).flat()), 3)); const m = new THREE.Mesh(tg, holoMat()); m.rotation.x = Math.PI / 2; m.position.y = 9 + i * 11; glowRing.add(m); } G.scene.add(glowRing);
  for (const [x, z, c] of [[8, 8, '#1effa8'], [-9, 9, '#ffb866'], [0, -11, '#ff5a6e']]) G.lamps.push({ x, y: 5, z, c, i: 42 });
}

function terrain() {
  const n = GN + 1, pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), idx = [], C = new THREE.Color(), A = new THREE.Color('#e4eefc'), B = new THREE.Color('#9fb2d6'), D = new THREE.Color('#56607c');
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, h = gridH(i, j), x = i * GS - GO, z = j * GS - GO; pos.set([x, h - (Math.max(Math.abs(x), Math.abs(z)) < CITY - 4 ? .2 : 0), z], k * 3); const sl = i && j ? Math.hypot(h - gridH(i - 1, j), h - gridH(i, j - 1)) / GS : 0; C.copy(A).lerp(B, clamp((h < 6 ? .5 : 0) + R() * .25, 0, 1)).lerp(D, smooth(.65, 1.2, sl)); col.set([C.r, C.g, C.b], k * 3); }
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const a = j * n + i, b = a + n, c = b + 1, d = a + 1; idx.push(a, b, d, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = mesh(g, lit(terrainMat()), false); m.receiveShadow = true;
}

function forest() {
  const A = [], B = [], cr = []; const ok = (x, z, r = 8) => TEMPLES.every(t => Math.hypot(x - t.x, z - t.z) > 30) && Math.hypot(x - VILLAGE.x, z - VILLAGE.z) > 30 && pathAt(x, z).d > r && clearAt(x, z) && Math.hypot(H(x + 3, z) - H(x - 3, z), H(x, z + 3) - H(x, z - 3)) < 5.2;
  VALE.forEach(s => { if (s.x < 196 && s.x > -50) for (const e of [-1, 1]) { const o = e * (8.5 + R() * 9), x = s.x - s.tz * o, z = s.z + s.tx * o; if (R() < .62 && ok(x, z, 7.5)) A.push({ x, y: H(x, z) - .2, z, ry: R() * 6, s: 1 + R() * 1.1 }); } });
  while (A.length + B.length < 1220) { const x = (R() - .5) * 930, z = (R() - .5) * 930, d = Math.max(Math.abs(x), Math.abs(z)); if (d < CITY + 12 || !ok(x, z)) continue; const s = .8 + R() * R() * 1.9; (R() < .13 ? B : A).push({ x, y: H(x, z) - .2, z, ry: R() * 6, s }); }
  for (const b of blocks) if (b.kind === 'park') for (let i = 0; i < 16; i++) (i % 4 ? A : B).push({ x: b.cx + (R() - .5) * 38, y: 0, z: b.cz + (R() - .5) * 38, ry: R() * 6, s: .7 + R() * .6 });
  fir ||= lit(twigMat()); const gN = [firGeo(12.4, 3.1, 13, 8, 2, 1.2, 1), firGeo(12.4, 3.4, 10, 7, 1, 1.2, 2)], bk = new Kit(); bk.cyl(.06, .34, 11, '#8a6a58', { p: [0, 5.5, 0], seg: 8, mat: 'bark' }); const trunk = bk.geos().bark, tmt = matOf('bark', true); const xk = new Kit(); for (let i = 0; i < 40; i++) { const u = i / 40, a = i * 2.4, r = 2.75 * (1 - u) + .15; xk.sph(.11, NEON[i % 4], { p: [Math.cos(a) * r, 1.7 + u * 10, Math.sin(a) * r], glow: 2.6, seg: 5 }); } xk.sph(.28, '#ffd35c', { p: [0, 12.5, 0], glow: 3, seg: 8 }); const xset = xk.instance(B, false, false);
  const all = [...A, ...B], CH = {}, o = new THREE.Object3D(); all.forEach((t, i) => { const c = CH[Math.floor(t.x / 58 + .5) + ',' + Math.floor(t.z / 58 + .5)] ||= { x: Math.round(t.x / 58) * 58, z: Math.round(t.z / 58) * 58, l: [] }; t.c = c; t.k = c.l.length; c.l.push(t); });
  for (const c of Object.values(CH)) { c.m = [gN[0], gN[1], trunk].map((g, q) => { const m = new THREE.InstancedMesh(g, q < 2 ? fir : tmt, c.l.length); m.castShadow = m.receiveShadow = true; m.layers.set(Math.max(Math.abs(c.x), Math.abs(c.z)) > CITY ? 1 : 0); G.scene.add(m); return m; }); treeCh.push(c); }
  const set = (i, vis = true) => { const t = all[i]; o.position.set(t.x, t.y, t.z); o.rotation.set(0, t.ry, 0); o.scale.setScalar(vis ? t.s : 0); o.updateMatrix(); for (const m of t.c.m) { m.setMatrixAt(t.k, o.matrix); m.instanceMatrix.needsUpdate = true; } if (i >= A.length) xset(i - A.length, vis); };
  all.forEach((t, i) => { set(i); const s = t.s, bx = [addBox(t.x - .4 * s, t.y, t.z - .4 * s, t.x + .4 * s, t.y + 9 * s, t.z + .4 * s, { cam: false }), addBox(t.x - 1.3 * s, t.y + 4 * s, t.z - 1.3 * s, t.x + 1.3 * s, t.y + 11.5 * s, t.z + 1.3 * s, { solid: false, cam: false })]; G.nodes.push({ kind: 'tree', x: t.x, y: t.y, z: t.z, hp: 5, max: 5, r: .5 * s, show: v => { set(i, v); bx[0].solid = bx[0].web = bx[1].web = v; } }); });
  // skale
  const rg = new THREE.IcosahedronGeometry(1, 3), rp = rg.attributes.position, vv = V(); for (let i = 0; i < rp.count; i++) { vv.fromBufferAttribute(rp, i); const n = 1 + .22 * Math.sin(vv.x * 3.1 + 1) * Math.cos(vv.z * 2.7) + .12 * Math.sin(vv.y * 6 + vv.x * 5) + .07 * Math.sin(vv.z * 11 + vv.y * 9); rp.setXYZ(i, vv.x * n * 1.25, vv.y * n * .75, vv.z * n); } rg.computeVertexNormals(); const rk = new Kit(); rk.add(rg, '#8b90a0', { mat: 'rock' }); const rl = []; while (rl.length < 260) { const x = (R() - .5) * 930, z = (R() - .5) * 930; if (Math.max(Math.abs(x), Math.abs(z)) < CITY + 9 || !ok(x, z)) continue; const s = .3 + R() ** 3 * 2.6; rl.push({ x, y: H(x, z) + s * .1, z, ry: R() * 6, s }); if (s > .9) addBox(x - s * .9, H(x, z) - 1, z - s * .9, x + s * .9, H(x, z) + s * .7, z + s * .9); } rk.instance(rl, true, true, 1);
  while (cr.length < 110) { const x = (R() - .5) * 900, z = (R() - .5) * 900; if (Math.max(Math.abs(x), Math.abs(z)) < CITY + 10 || !ok(x, z, 5)) continue; cr.push({ x, y: H(x, z) - .1, z, ry: R() * 6, s: .8 + R() * .8 }); }
  const ck = new Kit(); for (let i = 0; i < 5; i++) ck.cone(.2, 1.3 - i * .14, i % 2 ? '#1effa8' : '#33d6ff', { p: [Math.cos(i * 1.3) * .32 * (i ? 1 : 0), .55, Math.sin(i * 1.3) * .32 * (i ? 1 : 0)], r: [Math.sin(i * 1.3) * .5 * (i ? 1 : 0), 0, -Math.cos(i * 1.3) * .5 * (i ? 1 : 0)], glow: 1.5, seg: 5 });
  const cs = ck.instance(cr, true, true, 1); cr.forEach((c, i) => G.nodes.push({ kind: 'crystal', x: c.x, y: c.y, z: c.z, hp: 3, max: 3, r: .7, show: v => cs(i, v) }));
  // darila
  const pr = []; const spots = []; for (let i = 0; i < 150; i++) { let x, z, y; if (i < 9) { const a = i * .7; x = Math.cos(a) * 12; z = Math.sin(a) * 12; y = .08; } else if (i < 90) { const b = blocks[R() * blocks.length | 0], e = R() < .5; x = b.cx + (e ? (R() < .5 ? -20 : 20) : (R() - .5) * 40); z = b.cz + (e ? (R() - .5) * 40 : (R() < .5 ? -20 : 20)); y = .08; } else { x = (R() - .5) * 860; z = (R() - .5) * 860; if (Math.max(Math.abs(x), Math.abs(z)) < CITY + 6) { i--; continue; } y = H(x, z); } pr.push({ x, y, z, ry: R() * 6, s: .9 + R() * .4 }); }
  const roofs = G.boxes.filter(b => b.bld && b.y1 > 15).filter(() => R() < .3); for (const b of roofs) if (!G.boxes.some(q => q.bld && q !== b && q.y0 === b.y1 && q.x0 > b.x0 && q.x1 < b.x1)) pr.push({ x: (b.x0 + b.x1) / 2 + 3, y: b.y1 + .15, z: (b.z0 + b.z1) / 2 + 3, ry: 0, s: 1.3 });
  ['a-cube', 'b-cube', 'a-round', 'b-rectangle'].forEach((n, m) => { const l = pr.filter((_, i) => i % 4 === m), k = new Kit(); k.tor(.62, .02, NEON[m], { p: [0, .05, 0], r: [Math.PI / 2, 0, 0], glow: 2, seg: 24 }).sph(.05, NEON[m], { p: [0, 1.02, 0], glow: 4, seg: 6 }); const s = props('k_present-' + n, toyMat(), l), g = k.instance(l, false, false, 1); l.forEach((p, i) => G.nodes.push({ kind: 'present', x: p.x, y: p.y, z: p.z, hp: 1, max: 1, r: .5, show: v => { s(i, v); g(i, v); } })); });
}

export const fluted = (a, b, h) => { const g = new THREE.CylinderGeometry(a, b, h, 40, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) if ((i % 41) % 2 && i < 82) { p.setX(i, p.getX(i) * .9); p.setZ(i, p.getZ(i) * .9); } g.computeVertexNormals(); return g; };
function temples() {
  const sts = [], bst = [];
  for (const t of TEMPLES) {
    const k = new Kit(), y = t.y, col = t.boss ? '#1effa8' : '#ff2b4e';
    for (let i = 0; i < 3; i++) { const s = 13 - i * 1.1; if (!t.boss) { k.box(s * 2, .5, s * 2, '#c3c8d8', { mat: 'marble', p: [t.x, y + .2 + i * .45, t.z] }); addBox(t.x - s, y - 1, t.z - s, t.x + s, y + .45 + i * .45, t.z + s); } }
    const top = t.boss ? y : y + 1.35, N = t.boss ? 16 : 14;
    for (let i = 0; i < N; i++) {
      let x, z; if (t.boss) { const a = i / N * Math.PI * 2; x = t.x + Math.cos(a) * 21; z = t.z + Math.sin(a) * 21; } else { const s = i / N * 4, e = s | 0, f = (s - e) * 2 - 1; [x, z] = [[f, -1], [1, f], [-f, 1], [-1, -f]][e]; x = t.x + x * 9.3; z = t.z + z * 9.3; }
      const h = R() < .3 ? 2 + R() * 3 : 8; k.add(fluted(.55, .68, h), '#dfe3ee', { p: [x, top + h / 2, z], mat: 'marble' }).box(1.7, .4, 1.7, '#cfd5e4', { p: [x, top + .2, z], mat: 'marble' }).tor(.68, .1, '#dfe3ee', { p: [x, top + .46, z], r: [Math.PI / 2, 0, 0], mat: 'marble' }).box(.1, h * .8, .1, col, { p: [x, top + h / 2, z + .62], glow: 2.2 }).box(.1, h * .8, .1, col, { p: [x, top + h / 2, z - .62], glow: 2.2 });
      if (h === 8) k.box(1.7, .4, 1.7, '#cfd5e4', { p: [x, top + 8.15, z], mat: 'marble' }).cyl(.82, .56, .4, '#dfe3ee', { p: [x, top + 7.8, z], seg: 20, mat: 'marble' }); else k.add(fluted(.5, .52, 2.2), '#dfe3ee', { p: [x + (R() - .5) * 5, top + .45, z + (R() - .5) * 3], r: [Math.PI / 2, 0, R() * 3], mat: 'marble' }); addBox(x - .6, top - .5, z - .6, x + .6, top + h, z + .6);
    }
    if (!t.boss) { for (const s of [-1, 1]) { k.box(21, 1, 1.8, '#dfe3ee', { mat: 'marble', p: [t.x, top + 8.8, t.z + s * 9.3] }).box(21, .14, .1, col, { p: [t.x, top + 8.8, t.z + s * 10.25], glow: 2.4 }); addBox(t.x - 10.5, top + 8.3, t.z + s * 9.3 - .9, t.x + 10.5, top + 9.3, t.z + s * 9.3 + .9); } k.box(1.6, 1.8, 1.6, '#dfe3ee', { p: [t.x, top + .9, t.z], mat: 'marble' }); for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { sts.push({ x: t.x + a * 5.6, y: top - .05, z: t.z + b * 5.6, ry: Math.atan2(-a, -b) }); addBox(t.x + a * 5.6 - .8, top, t.z + b * 5.6 - .8, t.x + a * 5.6 + .8, top + 4, t.z + b * 5.6 + .8); } }
    else { const ice = new Kit(); ice.cyl(17, 17, .12, '#0b8f6c', { p: [t.x, y + .08, t.z], seg: 60, chrome: 1 }); G.scene.add(ice.build(false)); for (let q = 0; q < 6; q++) { const a = q / 6 * 6.2832 + .26; bst.push({ x: t.x + Math.cos(a) * 24, y: y + 1.6, z: t.z + Math.sin(a) * 24, ry: -a - Math.PI / 2, s: 1.6 }); k.box(1.5, 2, 1.5, '#cfd5e4', { p: [t.x + Math.cos(a) * 24, y + .7, t.z + Math.sin(a) * 24], mat: 'marble' }); } k.tor(17, .12, col, { p: [t.x, y + .16, t.z], r: [Math.PI / 2, 0, 0], glow: 2, seg: 60 }); }
    G.scene.add(k.build(true, true)); G.lamps.push({ x: t.x, y: top + 5, z: t.z, c: col, i: 60 });
    const gk = new Kit(); gk.box(.9, .75, .9, '#e9b62c', { p: [0, .38, 0], chrome: 1 }).box(.14, .85, .95, '#ff2b4e', { p: [0, .42, 0], glow: 2 }).box(.95, .85, .14, '#ff2b4e', { p: [0, .42, 0], glow: 2 });
    const gx = t.boss ? t.x + 12 : t.x, gy = t.boss ? y : top + 1.8, gz = t.boss ? t.z + 19 : t.z, set = gk.instance([{ x: gx, y: gy, z: gz }]); G.nodes.push({ kind: 'gold', x: gx, y: gy, z: gz, hp: 1, max: 1, r: .6, show: v => set(0, v) });
    G.temples.push({ ...t, top });
  }
  props('gothic', texMat('gothic', 1, { color: new THREE.Color().setScalar(lift('gothic')) }), sts); props('bust', texMat('bust', 1, { color: new THREE.Color().setScalar(lift('bust')) }), bst);
}

function skyDome() {
  sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { n: { value: 1 }, t: { value: 0 }, s: { value: 0 } },
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform float n,t,s;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float v(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float fb(vec2 p){return v(p)*.5+v(p*2.03+3.)*.27+v(p*4.1+9.)*.15+v(p*8.3)*.08;}
    void main(){vec3 q=normalize(d);float y=max(q.y,0.);vec3 a=mix(vec3(.5,.24,.3),vec3(.115,.045,.12),n),b=mix(vec3(.16,.22,.46),vec3(.006,.010,.040),n);vec3 c=mix(a,b,pow(y,.42));float az=atan(q.z,q.x);c+=mix(vec3(.0),mix(vec3(.16,.02,.09),vec3(.0,.08,.13),.5+.5*sin(az*2.)),n)*exp(-y*9.);
    // zvezde in galaksija
    float gal=exp(-pow(dot(q,normalize(vec3(.5,.35,-.6)))*3.2,2.));c+=gal*n*fb(q.xz*7.+q.y*5.)*vec3(.05,.045,.09)*(1.-s);for(int i=0;i<2;i++){float k=130.+float(i)*110.;vec2 p=q.xz/(y+.35)*k,g=floor(p);float r=h(g+float(i)*17.);float st=step(.9945-gal*.008,r)*smoothstep(.5,.05,length(fract(p)-.5));c+=st*n*(1.-s)*smoothstep(.05,.3,y)*(.55+.45*sin(t*(2.+r*3.)+r*4000.))*mix(vec3(1.,.8,.7),vec3(.7,.85,1.3),h(g+5.))*1.5;}
    // polarni sij: zavesa v plasteh
    if(y>.03&&n>.1){vec3 au=vec3(0.);float av=0.;float dt=h(gl_FragCoord.xy)*.8;for(int i=0;i<16;i++){float fi=float(i)+dt;float ht=(.75+pow(fi,1.35)*.022)/(q.y*2.+.35);vec2 p=(q*ht).zx*2.1;p+=vec2(v(p*1.3+t*.035),v(p*1.3+9.-t*.03))*1.5;float r=1.-abs(v(p*vec2(1.6,.9)+t*.02)*2.-1.);r=pow(r,6.)*(.4+.9*v(p*6.+t*.12));av=mix(av,r,.5);au+=(sin(1.-vec3(2.15,-.5,1.2)+fi*.15)*.5+.5)*av*exp2(-fi*.16-1.7)*smoothstep(0.,4.,fi+1.);}c+=au*.8*smoothstep(.03,.32,y)*n*(1.-s*.9);}
    vec3 md=normalize(vec3(-.55,.42,.72));float m=dot(q,md);vec3 mx=normalize(cross(md,vec3(0,1,0))),my=cross(mx,md);vec2 mp=vec2(dot(q,mx),dot(q,my))/.075;float mr=length(mp);if(m>0.&&mr<1.05){float cr=fb(mp*2.6+4.);vec3 mn=vec3(mp,sqrt(max(0.,1.-mr*mr)));float li=clamp(dot(mn,normalize(vec3(.55,.35,.75)))*1.25,0.03,1.);c=mix(c,vec3(1.75,1.62,1.45)*(.45+.75*smoothstep(.25,.7,cr))*li,smoothstep(1.,.97,mr));}c+=pow(max(m,0.),90.)*vec3(.10,.09,.12)+pow(max(m,0.),900.)*vec3(.3,.26,.28);
    float cl=fb(q.xz/(y+.18)*.9+vec2(t*.008,t*.004));cl=smoothstep(.52-s*.35,.85-s*.2,cl)*smoothstep(.0,.16,y);vec3 cc=mix(vec3(.42,.3,.38),vec3(.060,.045,.085),n)+pow(max(m,0.),12.)*vec3(.16,.15,.17)*(1.-cl*.6);c=mix(c,cc,cl*.8);gl_FragColor=vec4(c,1.);}` })); sky.frustumCulled = false; sky.renderOrder = -1; G.scene.add(sky);
  // sneg
  const n = 9000, a = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) a[i] = Math.random() * 60; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  snow = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: V() }, t: { value: 0 }, s: { value: 0 } }, vertexShader: 'uniform vec3 c;uniform float t,s;varying float o;void main(){vec3 p=position;p.y-=t*(2.2+fract(position.x)*1.5);p.x+=sin(t*.6+position.z)*.8+s*t*.0;p=mod(p-c,60.)-30.+c;vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(16.,(62.+s*40.)*(.5+fract(position.y*3.3))/-m.z);o=smoothstep(30.,18.,length(p-c))*(fract(position.z*7.)<.4+s*.6?1.:0.);}', fragmentShader: 'varying float o;void main(){float d=length(gl_PointCoord-.5);if(d>.5||o<.02)discard;gl_FragColor=vec4(vec3(.62,.68,.8),o*smoothstep(.5,.1,d)*.75);}' })); snow.frustumCulled = false; snow.layers.set(1); G.scene.add(snow);
  // hologramske sani nad mestom
  const k = new Kit(), red = '#ff2b4e', cy = '#33d6ff'; for (let i = 0; i < 4; i++) { const z = 8 + i * 5; k.cap(.55, 1.6, cy, { p: [0, 0, z], r: [Math.PI / 2, 0, 0], glow: 1.3 }).cap(.25, .8, cy, { p: [0, .9, z + 1.4], r: [.7, 0, 0], glow: 1.3 }).sph(.4, cy, { p: [0, 1.5, z + 1.9], glow: 1.3 }).sph(.16, red, { p: [0, 1.5, z + 2.4], glow: 5 }); for (const s of [-1, 1]) k.cyl(.04, .04, 1.4, '#ffc23d', { p: [s * .4, 2.3, z + 1.7], r: [0, 0, -s * .5], glow: 2, seg: 4 }).cyl(.09, .06, 1.5, cy, { p: [s * .35, -1, z + .8], r: [-.6, 0, 0], glow: 1.3, seg: 5 }).cyl(.09, .06, 1.5, cy, { p: [s * .35, -1, z - .8], r: [.6, 0, 0], glow: 1.3, seg: 5 }); }
  k.box(2.6, 1, 4.4, red, { p: [0, 0, 1], glow: 1.2 }).box(2.6, 1.6, .3, red, { p: [0, 1.2, -1.2], glow: 1.2 }).sph(1.1, '#ff5ad0', { p: [0, 1.2, .6], glow: 1.1 }); for (const s of [-1, 1]) k.box(.12, .12, 6, '#ffc23d', { p: [s * 1.2, -1.1, 1.4], glow: 2.4 }); sleigh = k.build(false); sleigh.traverse(m => { if (m.isMesh) m.material = holoMat(); }); sleigh.scale.setScalar(1.6); G.scene.add(sleigh);
}

export function initWorld() {
  const s = G.scene; G.fogColor = new THREE.Color('#241226'); G.fogDensity = .004;
  hemi = new THREE.HemisphereLight('#8fa6ff', '#3b2436', 1); s.add(hemi);
  dir = new THREE.DirectionalLight('#a8bfff', 1); dir.castShadow = true; dir.shadow.mapSize.set(4096, 4096); Object.assign(dir.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 320 }); dir.shadow.bias = -.0006; dir.shadow.normalBias = .06; s.add(dir, dir.target); G.sun = dir; G.pool = pool; G.trail = trail;
  for (let i = 0; i < 7; i++) { const l = new THREE.PointLight('#fff', 0, 34, 1.7); l.position.y = -100; s.add(l); pool.push({ l, src: null, k: 0 }); }
  terrain(); city(); bigTree(); forest(); temples(); initLevel(firGeo, fir); skyDome();
}

let poolT = 0; const fogA = new THREE.Color('#6d3f58'), fogB = new THREE.Color('#1c0f22'), fogS = new THREE.Color('#5a6480'), dA = new THREE.Color('#ffb49a'), dB = new THREE.Color('#9db6ff');
export function updateWorld(dt, p) {
  if (!G.holdDay) G.day = (G.day + dt / 600) % 1; const sun = Math.sin((G.day - .25) * Math.PI * 2); G.night = 1 - smooth(-.12, .3, sun); G.storm = damps(G.storm, Math.sin(G.t / 97) > .72 ? 1 : 0, dt);
  const n = G.night; sky.position.copy(G.camera.position); sky.material.uniforms.n.value = n; sky.material.uniforms.t.value = G.t; sky.material.uniforms.s.value = G.storm;
  snow.material.uniforms.c.value.copy(G.camera.position); snow.material.uniforms.t.value = G.t; snow.material.uniforms.s.value = G.storm;
  G.fogColor.copy(fogA).lerp(fogB, n).lerp(fogS, G.storm * .35); G.fogDensity = .0036 + G.storm * .009; U.pow.value = G.pow; MAT.g.color.setScalar(G.pow); tickLevel(dt); tickGfx(G.t, G.storm, n); updateTrail(p.x, p.z); G.scene.environmentIntensity = lerp(.8, .42, n);
  for (const c of treeCh) { const d = Math.max(Math.abs(c.x - G.camera.position.x), Math.abs(c.z - G.camera.position.z)); c.m[0].visible = d < 88; c.m[1].visible = d >= 88; c.m[0].castShadow = c.m[1].castShadow = c.m[2].castShadow = d < 125; }
  train.forEach((m, i) => { const a = -G.t * .22 - i * -.19 * -1; m.position.set(Math.cos(a) * 11.4, .16, Math.sin(a) * 11.4); m.rotation.y = -a + Math.PI; });
  hemi.intensity = lerp(1.3, .62, n); dir.intensity = lerp(2.6, 1.35, n); dir.color.copy(dA).lerp(dB, n);
  dir.target.position.set(Math.round(p.x / 2) * 2, Math.round(p.y / 2) * 2, Math.round(p.z / 2) * 2); dir.position.copy(dir.target.position).add(V(-85, 105, 100));
  star.rotation.y += dt; star.visible = G.tree > .5; star.scale.setScalar(.2 + G.tree * .8); glowRing.visible = G.tree > .5; glowRing.rotation.y += dt * .4; glowRing.children.forEach((m, i) => { m.position.y = 9 + i * 11 + Math.sin(G.t + i * 2) * 1.5; });
  if ((G.t * 2 | 0) !== ((G.t - dt) * 2 | 0)) { const C = new THREE.Color(), f = G.t * 2 | 0; for (let i = 0; i < tree.count; i++) tree.setColorAt(i, C.set(NEON[(i + f) % 4]).multiplyScalar(((i + f) % 3 ? 2.6 : .8) * (i / tree.count < G.tree ? 1 : .015))); tree.instanceColor.needsUpdate = true; }
  const a = G.t * .045; sleigh.position.set(Math.cos(a) * 175, 96 + Math.sin(G.t * .4) * 5, Math.sin(a) * 175); sleigh.rotation.y = -a;
  if ((poolT -= dt) < 0) { poolT = .25; const near = G.lamps.map(l => [l, (l.x - p.x) ** 2 + (l.y - p.y) ** 2 + (l.z - p.z) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, pool.length).map(q => q[0]); const free = near.filter(l => !pool.some(q => q.src === l)); for (const q of pool) if (!near.includes(q.src) && free.length) { q.src = free.shift(); q.k = 0; q.l.color.set(q.src.c); q.l.position.set(q.src.x, q.src.y, q.src.z); } }
  for (const q of pool) if (q.src) { q.k = Math.min(1, q.k + dt * 2.5); q.l.intensity = q.src.i * q.k * (q.src.fire ? 1 : G.pow) * (q.src.fire ? .85 + Math.sin(G.t * 13 + q.src.x) * .15 : 1); }
}
const damps = (a, b, dt) => a + (b - a) * (1 - Math.exp(-.4 * dt));

// predmeti, ki se poberejo ali razbijejo, se čez čas vrnejo
export function updateNodes(dt) { for (const n of G.nodes) if (n.dead && (n.dead -= dt) <= 0) { n.dead = 0; n.hp = n.max; n.show(true); } }
