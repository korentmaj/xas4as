import { THREE, G, Kit, damp, clamp, NEON, canvasTex } from './core.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { tex } from './assets.js';
export { fpArm, bake } from './char.js';
import { makeChar, bakeRig, farRig, bake, lodOf, patch, rotAx, rotM, pointB, attach, furry, loft, X, Y, Z } from './char.js';
export { makeMonster, animMonster, hydraPose, prebuild } from './monsters.js';
export { CARS, makeCar } from './carmodels.js';
const PI = Math.PI;

export const SPECIES = {
  lisica: { n: 'Fox', fur: '#e0601c', belly: '#fff3e4', limb: '#3b1c14', mask: '#2b1510', ear: 'point', iris: '#e8931c', slit: 1, tail: 't_bushy' },
  veverica: { n: 'Squirrel', fur: '#a8431d', belly: '#ffe6c8', mask: '#5a2110', ear: 'tuft', iris: '#6b3416', tail: 't_curl', tailS: .86, body: 'body_f' },
  volk: { n: 'Wolf', fur: '#66718a', belly: '#e4e9f1', limb: '#4a5368', mask: '#2c3242', ear: 'point', iris: '#f0c43a', tail: 't_bushy', bulk: .012 },
  macek: { n: 'Cat', fur: '#1f202b', belly: '#4a4c60', mask: '#14151d', nose: '#c4566e', ear: 'point', iris: '#7be03a', slit: 1, tail: 't_thin', body: 'body_f' },
  zajec: { n: 'Rabbit', fur: '#cdbfae', belly: '#ffffff', mask: '#e59aa6', nose: '#d9657c', ear: 'long', iris: '#7a3b22', tail: 't_puff', body: 'body_f' },
  panda: { n: 'Panda', fur: '#f1f0ec', belly: '#ffffff', limb: '#1b1b22', mask: '#1b1b22', ear: 'round', iris: '#5b3518', tail: 't_puff', bulk: .075 },
  rakun: { n: 'Raccoon', fur: '#747785', belly: '#dfe1e8', limb: '#2c2d37', mask: '#1b1c25', ear: 'round', iris: '#a5672a', tail: 't_ring', bulk: .02 },
  jelen: { n: 'Deer', fur: '#935a30', belly: '#f0dabd', limb: '#5b3820', mask: '#5b3820', ear: 'side', iris: '#3e2412', tail: 't_puff', antler: 1 },
};
const NPCSP = {
  kapibara: { fur: '#8d5d38', belly: '#b98a5e', mask: '#5f3c22', iris: '#2e1a0e', bulk: .07 }, pingvin: { fur: '#161c2b', belly: '#ffffff', limb: '#161c2b', horn: '#ff9d1e', iris: '#3a2a1c', tail: 't_puff', bulk: .06 },
  jazbec: { fur: '#3d404b', belly: '#f2f2f4', limb: '#23242c', mask: '#1a1b22', iris: '#5b3a20', tail: 't_puff', bulk: .04 }, sova: { fur: '#7d5b3d', belly: '#f0e0c4', mask: '#4e3622', horn: '#e0a02c', iris: '#ff9d1e', bulk: .05, eyeS: 1.18 },
};
export const HATS = { bozicna: 'Santa hat', vizir: 'Visor', slusalke: 'Headphones', kapa: 'Beanie', brez: 'None' };

/* ---------- materiali dodatkov ---------- */
const MC = new Map(), memo = (k, f) => { let q = MC.get(k); if (!q) MC.set(k, q = f()); return q; };
const NZ = THREE.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0', 'xNz(texture2D( normalMap, vNormalMapUv ).xy)');
// normalne karte v paketu imajo v B hrapavost, zato z izračunamo
export function nz(m) { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvec3 xNz(vec2 q){q=q*2.-1.;return vec3(q,sqrt(max(0.,1.-dot(q,q))));}').replace('#include <normal_fragment_maps>', NZ); }; m.customProgramCacheKey = () => 'xnz'; return m; }
export const cloth = (c, rep = 3) => memo('cl' + c + rep, () => { const t = tex('fabric_n').clone(); t.repeat.set(rep, rep); t.needsUpdate = true; return nz(new THREE.MeshStandardMaterial({ color: c, roughness: .94, normalMap: t, normalScale: new THREE.Vector2(1.4, 1.4), side: THREE.DoubleSide })); });
export const metal = (c = '#39404f', r = .28) => memo('me' + c + r, () => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: .95 }));
export const plastic = (c, r = .35) => memo('pl' + c + r, () => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, clearcoat: .8, clearcoatRoughness: .15 }));
export const glow = (c, k = 2.4) => memo('gl' + c + k, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }));
export function put(par, g, m, p = [0, 0, 0], r = [0, 0, 0], s = 1) { const q = new THREE.Mesh(g, m); q.position.set(...p); q.rotation.set(...r); Array.isArray(s) ? q.scale.set(...s) : q.scale.setScalar(s); q.castShadow = !m.isMeshBasicMaterial; q.receiveShadow = q.castShadow; par.add(q); return q; }
const Gm = (k, f) => memo('g' + k, f), rbox = (w, h, d, r = .02) => Gm(`rb${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 3, r)), cyl = (a, b, h, n = 24) => Gm(`cy${a},${b},${h},${n}`, () => new THREE.CylinderGeometry(a, b, h, n)), tor = (a, b, arc = PI * 2, n = 40) => Gm(`to${a},${b},${arc}`, () => new THREE.TorusGeometry(a, b, 12, n, arc)), sph = (r = 1) => Gm('sp' + r, () => new THREE.SphereGeometry(r, 24, 16));
const vis = (neon) => memo('vis' + neon, () => patch(new THREE.MeshPhysicalMaterial({ color: '#05060a', roughness: .06, metalness: .5, clearcoat: 1, side: THREE.DoubleSide, userData: { far: { c: '#' + new THREE.Color(neon).multiplyScalar(.5).getHexString(), g: .5 } } }), 'xvis', { cN: { value: new THREE.Color(neon) }, uT: { get value() { return G.t; } } }, 'varying vec2 vQ;', { begin_vertex: 'vQ=uv;' }, 'varying vec2 vQ;uniform vec3 cN;uniform float uT;', { emissivemap_fragment: 'float sl=.55+.45*sin(vQ.y*90.),sw=exp(-pow((fract(uT*.33)*1.6-.3-vQ.x)*9.,2.)),ed=smoothstep(.12,0.,min(vQ.y,1.-vQ.y));totalEmissiveRadiance+=cN*(.10*sl+sw*1.4*sl+ed*1.6);' }));

function hat(h, H, neon, near) {
  if (h === 'bozicna') {
    H.add(new THREE.Mesh(Gm('santa', () => loft([[0, .13, -.035], [0, .2, -.045], [0, .3, -.06], [.03, .385, -.105], [.09, .415, -.19], [.15, .36, -.275], [.185, .24, -.315]], [.232, .222, .178, .128, .088, .058, .03], 26, 28, .02)), cloth('#b80f2a', 2))); H.children.at(-1).castShadow = true;
    furry(H, Gm('trim', () => new THREE.TorusGeometry(.222, .043, 14, 44)), '#f6f2ea', .034, near, [0, .135, -.03], [PI / 2 - .1, 0, 0]); furry(H, sph(.055), '#ffffff', .045, near, [.19, .2, -.32]); put(H, tor(.05, .008), glow(neon, 2.6), [.187, .25, -.318], [PI / 2, 0, 0]);
  }
  if (h === 'vizir') {
    put(H, Gm('visg', () => { const g = new THREE.CylinderGeometry(.272, .262, .105, 40, 1, true, -1.25, 2.5); return g; }), vis(neon), [0, .06, .012]); for (const y of [.113, .007]) put(H, tor(.268, .009, 2.6), metal('#8b95a8', .2), [0, y, .012], [PI / 2, 0, PI / 2 - 1.3 + PI * 0]).rotation.set(PI / 2, 0, PI / 2 - 1.3);
    for (const x of [-1, 1]) { put(H, rbox(.045, .13, .12, .015), metal('#262b37', .35), [x * .25, .06, .05], [0, x * .18, 0]); put(H, rbox(.012, .05, .06, .004), glow(neon), [x * .276, .06, .05], [0, x * .18, 0]); }
  }
  if (h === 'slusalke') {
    put(H, tor(.268, .017, PI), metal('#cfd6e2', .18), [0, .06, -.02]); put(H, Gm('hbp', () => new THREE.TorusGeometry(.262, .026, 10, 30, PI * .55)), cloth('#17181f', 4), [0, .055, -.02], [0, 0, PI * .225]);
    for (const x of [-1, 1]) { put(H, cyl(.088, .098, .05, 32), plastic('#14161e'), [x * .262, .02, -.01], [0, 0, x * -PI / 2]); put(H, tor(.072, .026), cloth('#0e0f14', 4), [x * .238, .02, -.01], [0, PI / 2, 0]); put(H, tor(.066, .007), glow(neon, 2.8), [x * .288, .02, -.01], [0, PI / 2, 0]); put(H, cyl(.045, .05, .014), metal('#aab3c4'), [x * .289, .02, -.01], [0, 0, x * -PI / 2]); }
    put(H, Gm('mic', () => loft([[.26, -.02, .02], [.25, -.1, .13], [.16, -.14, .27]], [.007, .006, .006], 10, 6)), metal(), []);
  }
  if (h === 'kapa') {
    put(H, Gm('bean', () => { const g = new THREE.SphereGeometry(1, 96, 28, 0, PI * 2, 0, PI * .52), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = .238 * (1 + .022 * Math.cos(a * 24) * Math.min(1, (1 - y) * 4)); p.setXYZ(i, x * k * 1.03, y * .27, z * k); } g.computeVertexNormals(); return g; }), cloth('#1c5a49', 5), [0, .1, -.035]);
    put(H, Gm('brim', () => { const g = new THREE.TorusGeometry(.228, .036, 14, 120), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), a = Math.atan2(y, x), k = 1 + .014 * Math.cos(a * 40); p.setXYZ(i, x * k, y * k, p.getZ(i) * 1.15); } g.computeVertexNormals(); return g; }), cloth('#efe8da', 5), [0, .125, -.03], [PI / 2 - .1, 0, 0]); furry(H, sph(.06), '#f4efe4', .05, near, [0, .39, -.05]);
  }
}
function antlers(H, neon) { for (const x of [-1, 1]) { const q = (k, p, r) => put(H, Gm('an' + k + x, () => loft(p.map(v => [v[0] * x, v[1], v[2]]), r, 14, 10, .06)), memo('antl', () => new THREE.MeshStandardMaterial({ color: '#b9a283', roughness: .55 }))); q('a', [[.1, .2, -.03], [.17, .34, -.07], [.27, .46, -.06], [.3, .62, .01]], [.027, .022, .018, .006]); q('b', [[.19, .37, -.07], [.17, .47, .02], [.19, .55, .08]], [.017, .012, .004]); q('c', [[.27, .46, -.06], [.37, .52, -.03], [.42, .62, .02]], [.016, .012, .004]); q('d', [[.14, .29, -.06], [.13, .32, .04], [.15, .39, .1]], [.015, .01, .004]); for (const [a, b, c] of [[.215, .4, -.068], [.288, .53, -.03]]) put(H, tor(.026, .006), glow(neon, 2.6), [a * x, b, c], [PI / 2 - .3, x * .5, 0]); } }
function pack(r, neon) {
  const B = attach(r.s, 'spine_03', [0, 1.27, -.215 - r.U.uBulk.value * .4]); put(B, rbox(.3, .36, .13, .045), cloth('#232938', 3)); put(B, rbox(.24, .15, .06, .025), cloth('#2d3446', 3), [0, -.07, -.075]); put(B, cyl(.055, .055, .32), cloth('#7a2a2f', 3), [0, .2, -.01], [0, 0, PI / 2]);
  for (const x of [-1, 1]) { put(B, cyl(.02, .02, .26), metal('#8d97aa', .25), [x * .165, 0, -.01]); put(B, cyl(.0145, .0145, .17), glow(neon, 2.2), [x * .172, 0, -.022]); put(B, tor(.058, .009), metal('#9aa4b5'), [x * .1, .2, -.01], [0, PI / 2, 0]); }
  put(B, rbox(.12, .05, .02, .008), metal('#4b5468'), [0, .075, -.07]); put(B, rbox(.08, .014, .01, .004), glow(neon, 2.4), [0, .075, -.082]); return B;
}
function scarf(r, col) {
  const b = r.U.uBulk.value, B = attach(r.s, 'spine_03', [0, 0, 0]), pts = []; for (let i = 0; i <= 26; i++) { const a = i / 26 * PI * 4 + .5, u = i / 26; pts.push([Math.sin(a) * (.128 + u * .012), 1.505 + .022 * Math.sin(a * .5 + 1) + (u - .5) * .05 - Math.cos(a) * .022, Math.cos(a) * (.118 + u * .012) + .005]); }
  put(B, Gm('scA', () => loft(pts, pts.map((_, i) => .044 + .005 * Math.sin(i * 2.1)), 110, 10, .05)), cloth(col, 2)); const f = .185 + b * .7; put(B, Gm('scB' + b, () => loft([[.06, 1.52, .13], [.085, 1.44, f - .005], [.1, 1.34, f + .008], [.108, 1.2, f + .012], [.115, 1.1, f + .01]], [.036, .05, .056, .06, .06], 26, 12, .03, .3)), cloth(col, 2));
  for (const y of [1.14, 1.175]) put(B, rbox(.118, .014, .04, .005), cloth('#a5162f', 2), [.11, y, f + .012]);
}

// splošno dvonožno okostje; +z = naprej, desna roka = −x
export function makeRig(o) {
  const s = SPECIES[o.sp] || NPCSP[o.sp] || SPECIES.lisica, neon = o.neon ||= '#1effa8', near = [];
  const r = makeChar({ ...s, fur: o.fur || s.fur, limb: o.limb || (o.fur ? o.fur : s.limb), jacket: o.jacket, pants: o.pants, boot: o.boot, neon, bulk: (s.bulk || 0) + ((o.bulk || 1) - 1) * .15, head: 'h_' + (s === SPECIES.lisica ? 'lisica' : o.sp), scale: o.scale, cyb: o.cyb, eye: s.eyeS ? { v: [.108, .052, .18], r: .055 * s.eyeS } : undefined });
  for (const e of r.eyes || []) if (e.position.x < 0 && o.cyb !== 0) { put(r.head, tor(.059, .009), metal('#5d6779', .22), [e.position.x - .003, e.position.y, e.position.z + .016], [0, -.06, 0]); for (let i = 0; i < 3; i++) put(r.head, cyl(.006, .006, .008, 8), metal('#c9d2e0'), [e.position.x + Math.cos(i * 2.1 + .5) * .058, e.position.y + Math.sin(i * 2.1 + .5) * .058, e.position.z + .024], [PI / 2, 0, 0]); }
  if (o.hat && o.hat !== 'brez') hat(o.hat, r.head, neon, r.near); if (s.antler) antlers(r.head, neon); pack(r, neon); scarf(r, o.scarf || (o.jacket === '#a5162f' || !o.jacket ? '#efe8da' : '#c23a3a')); bakeRig(r); const keep = new Set([...r.swap.map(q => q[0]), ...r.near]), hd = new Set(); r.head.traverse(m => hd.add(m)); r.det = [...(r.eyes || [])]; r.root.traverse(m => { if (!m.isMesh || keep.has(m) || r.eyes?.includes(m)) return; const c = m.material; if (!hd.has(m)) { r.det.push(m); m.castShadow = false; } else if (c.isMeshBasicMaterial || c.metalness > .5) m.castShadow = false; }); return farRig(r, r.inn, r.fx.u);
}

const LOCO = { idle: 1, walk: 1, jog: 1, sprint: 1 }, SW = [['atkA', .1, .43], ['atkB', .14, .5], ['atkC', .52, .95]], _d = new THREE.Vector3(), _q = new THREE.Quaternion();
// s: {speed, air, vy, glide, swing, web, climb, sit, dance, talk, aim, pitch, lean, roll, dead, act, look}
export function animRig(r, dt0, s) {
  r.ph += dt0 * (3 + s.speed * 1.15) * (s.speed > .3 ? 1 : 0); const A = r.an, B = r.s.bones, I = r.s.id, k = 12, T = G.t;
  if (r.atk > 0) { if (r.atk > (r.pa || 0)) { const c = s.act || r.act; if (c === 'chop') A.over('chop', { t: .02, end: .5, rate: 1.05, full: s.speed < 1 ? .8 : 0 }); else if (c === 'throw') A.over('throw', { t: .2, end: .75, rate: 1.3 }); else { const w = SW[r.combo % 3]; A.over(w[0], { t: w[1], end: w[2], rate: 1.15, full: s.speed < 1.5 && !s.air ? .85 : 0, up: 22 }); } } r.pa = r.atk; r.atk -= dt0 * 3.4; } else r.pa = 0;
  const dt = lodOf(r, dt0); if (!dt && r.done && dt0 > 0) return;
  let c = 'idle', rate = 1, px = 0, py = .9, pz = 0, fade = .18, loop = true;
  if (s.dead) { c = 'death'; loop = false; }
  else if (s.climb) { c = 'sprint'; rate = 1.25; px = -1.42; py = .62; pz = -.5; }
  else if (s.glide) { c = 'tpose'; px = 1.32 - (s.pitch || 0) * .8; }
  else if (s.swing) { c = 'ninja'; px = s.lean || 0; }
  else if (s.sit) c = 'drive';
  else if (s.air) { c = 'jump'; fade = .12; }
  else if (s.dance) c = 'dance'; else if (s.talk) c = 'talk';
  else if (s.speed > 8) { c = 'sprint'; rate = s.speed / 7.8; } else if (s.speed > 2.4) { c = 'jog'; rate = s.speed / 5.4; } else if (s.speed > .3) { c = 'walk'; rate = Math.max(.6, s.speed / 1.15); }
  if (r.wasAir && !s.air && !s.climb && !s.swing && !s.glide && s.speed < 3 && !s.dead) A.over('land', { t: .1, end: .5, rate: 1.5, full: 1, up: 30 }); r.wasAir = s.air;
  if (A.clip !== c) A.play(c, { fade, loop, sync: LOCO[c] && LOCO[A.clip], t: c === 'idle' ? r.H.uPh.value : null });
  if (s.aim && (!A.ov || A.ov.name !== 'aim')) A.over('aim', { hold: true, up: 16, down: 5 }); else if (!s.aim && A.ov && A.ov.name === 'aim') A.ov.hold = false, A.ov.t = 9;
  A.step(dt, rate);
  r.piv.rotation.x = damp(r.piv.rotation.x, px, 9, dt); r.piv.rotation.z = damp(r.piv.rotation.z, s.roll || 0, 7, dt); r.piv.position.y = damp(r.piv.position.y, py, 12, dt); r.piv.position.z = damp(r.piv.position.z, pz, 12, dt);
  if (s.sit) for (const q of ['r', 'l']) { rotAx(B[I['thigh_' + q]], X, -.12); rotAx(B[I['calf_' + q]], X, -.95); rotAx(B[I['foot_' + q]], X, .55); }
  if (r.lod < 2) {
    const g = r.gw = damp(r.gw || 0, s.glide ? 1 : 0, 8, dt); if (g > .01) { rotAx(B[I.neck_01], X, -.45 * g); rotAx(B[I.Head], X, -.5 * g); for (const [q, x] of [['r', -1], ['l', 1]]) { rotAx(B[I['thigh_' + q]], Z, x * .3 * g); rotAx(B[I['upperarm_' + q]], Z, -x * .1 * g + Math.sin(T * 9 + x) * .015 * g); } }
    if (A.w > 0 && A.ov && A.ov.name === 'aim') { rotAx(B[I.spine_02], X, -(s.pitch || 0) * .5 * A.w); rotAx(B[I.spine_03], X, -(s.pitch || 0) * .5 * A.w); }
    const w = r.ww = damp(r.ww || 0, s.swing && s.web ? 1 : 0, 14, dt); if (w > .02) { if (s.web) (r.webP ||= new THREE.Vector3()).copy(s.web); _d.copy(r.webP).sub(r.root.position); _d.y -= 1.25; _d.normalize(); _q.setFromEuler(r.root.rotation).invert(); _d.applyQuaternion(_q); _q.setFromEuler(r.piv.rotation).invert(); _d.applyQuaternion(_q); pointB(B[I.upperarm_r], B[I.lowerarm_r], _d, w); pointB(B[I.lowerarm_r], B[I.hand_r], _d, w); }
    if (s.climb) { rotAx(B[I.Head], X, -.35); }
    if (c === 'idle' && r.lod === 0) rotAx(B[I.Head], Y, Math.sin(T * .6 + r.H.uPh.value) * .16);
  }
  if (r.tail) { r.tail.quaternion.copy(r.tq).multiply(_q.setFromAxisAngle(Y, Math.sin(T * 3 + r.ph) * .22)); if (s.glide) r.tail.quaternion.multiply(_q.setFromAxisAngle(X, .5)); r.H.uSw.value = .5 + Math.min(1, s.speed / 9) * .7; }
}

/* ---------- orožje ---------- */
const shape = (pts, d, bev) => { const s = new THREE.Shape(); s.moveTo(...pts[0]); for (const p of pts.slice(1)) p.length === 2 ? s.lineTo(...p) : s.quadraticCurveTo(...p); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: !!bev, bevelSize: bev || 0, bevelThickness: bev ? d * .8 : 0, bevelSegments: 1, curveSegments: 14 }); g.translate(0, 0, -d / 2); g.rotateY(-PI / 2); return g; };
// rezilo leži vzdolž −y, hrbet roke je −z
export function bladeKit(neon) {
  return { build(shadow = true) {
    const g = new THREE.Group(), M = metal('#e8eef8', .12); put(g, rbox(.06, .27, .055, .014), metal('#2a303d', .35), [0, .0, -.085]); put(g, rbox(.034, .2, .02, .006), metal('#aeb8c9', .2), [0, .0, -.12]); put(g, rbox(.012, .13, .008, .003), glow(neon, 1.5), [0, .0, -.132]); for (const y of [-.09, .08]) put(g, rbox(.13, .022, .15, .01), metal('#474f61', .3), [0, y, -.03]);
    put(g, Gm('bl', () => shape([[-.125, -.1], [-.135, -.62, -.075, -1.0], [-.06, -.62, -.078, -.1]], .006, .004)), M); put(g, Gm('ble', () => shape([[-.133, -.16], [-.147, -.62, -.077, -1.012], [-.13, -.62, -.122, -.16]], .004)), glow(neon, 1.5)); put(g, Gm('blg', () => shape([[-.098, -.16], [-.102, -.5, -.085, -.74], [-.09, -.5, -.09, -.16]], .02)), metal('#1a1e28', .3));
    if (!shadow) g.traverse(m => { m.castShadow = false; }); return g;
  } };
}
const candy = () => memo('candy', () => { const t = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#fff6ee'; c.fillRect(0, 0, w, h); c.lineWidth = 34; c.strokeStyle = '#c50f2c'; for (const k of [-1, 0, 1]) { c.beginPath(); c.moveTo(k * w - 20, -20); c.lineTo(k * w + w + 20, h + 20); c.stroke(); } c.lineWidth = 6; c.strokeStyle = '#18a35c'; for (const k of [-1, 0, 1]) { c.beginPath(); c.moveTo(k * w + 44, -20); c.lineTo(k * w + w + 84, h + 20); c.stroke(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 1); return new THREE.MeshPhysicalMaterial({ map: t, roughness: .22, clearcoat: 1, clearcoatRoughness: .05 }); });
export function weaponKit(id, neon) {
  return { build(shadow = true) {
    const g = new THREE.Group();
    if (id === 'lizika') { put(g, Gm('cc', () => loft([[0, 0, -.42], [0, 0, 0], [0, 0, .5], [0, .0, .86], [0, .07, 1.02], [0, .2, 1.07], [0, .32, 1.0], [0, .35, .87]], [.043, .046, .05, .056, .058, .058, .056, .05], 70, 16)), candy()); for (const z of [-.13, .13]) put(g, tor(.05, .011), metal('#d9b25a', .2), [0, 0, z]); put(g, cyl(.05, .05, .24), cloth('#241a17', 5), [0, 0, 0], [PI / 2, 0, 0]); put(g, tor(.066, .009), glow(neon, 2.8), [0, 0, .62]); put(g, tor(.066, .009), glow(neon, 2.8), [0, 0, .7]); put(g, sph(.055), metal('#d9b25a', .2), [0, 0, -.43]); }
    if (id === 'snezinkomet') { const w = plastic('#e3ebf5', .25), d = metal('#262b37', .35), c = '#33d6ff'; put(g, rbox(.07, .1, .36, .022), w, [0, .07, .12]); put(g, rbox(.055, .16, .075, .02), cloth('#15171e', 5), [0, -.03, -.01], [.2, 0, 0]); put(g, rbox(.05, .035, .3, .01), d, [0, .125, .14]); put(g, cyl(.034, .042, .26), d, [0, .07, .4], [PI / 2, 0, 0]); for (let i = 0; i < 4; i++) put(g, tor(.041, .007), glow(c, 2.4), [0, .07, .31 + i * .055]); put(g, cyl(.036, .036, .13), glow(c, 1.1), [0, .165, .1], [PI / 2, 0, 0]); for (const z of [.035, .165]) put(g, cyl(.041, .041, .02), metal('#c6cfdd', .2), [0, .165, z], [PI / 2, 0, 0]); for (let i = 0; i < 6; i++) put(g, rbox(.012, .09, .014, .003), metal('#dfe8f5', .15), [Math.cos(i * PI / 3) * .05, .07 + Math.sin(i * PI / 3) * .05, .525], [0, 0, i * PI / 3 - PI / 2]); put(g, tor(.024, .006, PI), d, [0, .02, .055], [PI, PI / 2, 0]); }
    if (id === 'bunkice') { put(g, sph(.115), plastic('#c00d2b', .12)); put(g, cyl(.034, .038, .045), metal('#e2b65a', .18), [0, .12, 0]); put(g, tor(.02, .005), metal('#e2b65a', .18), [0, .155, 0]); put(g, tor(.1165, .008), glow(neon, 3), [0, 0, 0], [PI / 2, 0, 0]); for (let i = 0; i < 6; i++) put(g, sph(.012), glow('#ffd35c', 2), [Math.sin(i * 1.047) * .1, .06, Math.cos(i * 1.047) * .1]); }
    if (!shadow) g.traverse(m => { m.castShadow = false; }); return g;
  } };
}
// kožna mrena za jadranje: leva in desna stran, v prostoru trupa
export function membrane(neon) {
  const v = [], uv = [], ix = [], N = 14, M = 10; for (const x of [-1, 1]) { const o = v.length / 3; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const a = i / N, b = j / M, sp = .2 + a * .5, yT = .47 - a * .02, yB = -.62 + a * 1.02 + .16 * Math.sin(a * PI), w = Math.min(1, sp); v.push(x * (w - b * .1 * (1 - a)), yT + (yB - yT) * b, -.02 - Math.sin(a * PI) * Math.sin(b * PI) * .13); uv.push(a, b); } for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const q = o + i * (M + 1) + j; ix.push(q, q + 1, q + M + 1, q + 1, q + M + 2, q + M + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const m = patch(new THREE.MeshBasicMaterial({ color: neon, side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false }), 'xmem', { uT: { get value() { return G.t; } } }, 'varying vec2 vQ;varying vec3 vR;uniform float uT;', { begin_vertex: 'vQ=uv;vR=position;transformed.z+=sin(uT*17.+uv.y*7.+uv.x*4.)*.02*uv.y;' }, 'varying vec2 vQ;varying vec3 vR;uniform float uT;', { color_fragment: 'vec2 h=vR.xy*17.;vec2 r=vec2(1.,1.732);vec2 a=mod(h,r)-r*.5,b=mod(h-r*.5,r)-r*.5;vec2 gv=dot(a,a)<dot(b,b)?a:b;vec2 ab=abs(gv);float hx=max(ab.x,dot(ab,normalize(r)));float ln=smoothstep(.40,.48,hx),ed=smoothstep(.93,1.,max(vQ.y,vQ.x))+smoothstep(.04,0.,vQ.x);diffuseColor.rgb*=.35+ln*1.3+ed*2.4;diffuseColor.a=.30+ln*.45+ed*.5+.12*sin(vR.y*9.-uT*6.);' });
  const q = new THREE.Mesh(g, m); q.renderOrder = 3; return q;
}
