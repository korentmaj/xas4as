import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { std, KM } from './gfx.js';
export { THREE };

// Skupno stanje igre
export const G = {
  state: 'menu', t: 0, day: 0.75, night: 1, storm: 0, tree: 1, pow: 1, holdDay: false, story: false, cine: null, sub: false, scene: null, camera: null,
  boxes: [], lamps: [], heat: [], nodes: [], enemies: [], cars: [], npcs: [], shots: [], builds: [], tags: [], temples: [],
};
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const R = rng(2099);
export const rr = (a, b) => a + Math.random() * (b - a);
export const pick = a => a[Math.random() * a.length | 0];
export const NEON = ['#ff2b4e', '#1effa8', '#ffc23d', '#33d6ff', '#ff5ad0'];

/* ---------- teren ---------- */
export const PITCH = 58, CITY = 210, WORLD = 500, GS = 4, GN = 270, GO = GN * GS / 2;
const heights = new Float32Array((GN + 1) * (GN + 1));
const hsh = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(hsh(i, j), hsh(i + 1, j), u), lerp(hsh(i, j + 1), hsh(i + 1, j + 1), u), v); };
export const TEMPLES = [{ x: 330, z: -70, boss: 0 }, { x: -335, z: 110, boss: 0 }, { x: 70, z: 345, boss: 0 }, { x: -90, z: -350, boss: 1 }];
// gorski venec: zaobljen (ne škatla), z grebenom pred robom mreže, da je obris gora in ne rob ploskve
function rim(x, z) { const q = (Math.abs(x) ** 3 + Math.abs(z) ** 3) ** (1 / 3) + (vn(x / 70 + 3, z / 70 + 8) - .5) * 46; if (q < 438) return 0; const r = 1 - Math.abs(vn(x / 88 + 5, z / 88) * 2 - 1), s = vn(x / 24, z / 24 + 2); return smooth(436, 516, q) * (1 - .4 * smooth(518, 570, q)) * (82 + 88 * r * r + 20 * s); }
function rawH(x, z) {
  const d = Math.max(Math.abs(x), Math.abs(z));
  const n = vn(x / 95, z / 95) * .62 + vn(x / 38 + 9, z / 38) * .28 + vn(x / 15, z / 15 + 4) * .1;
  return smooth(CITY + 8, CITY + 110, d) * (n * 46 - 8) + rim(x, z);
}
for (const t of TEMPLES) t.y = rawH(t.x, t.z); TEMPLES[0].y = 36;
/* linearna pot zgodbe: cesta v hrib, rob prepada, dolina z vasjo, gozd, jezero. Točke [x, z, višina] */
const smp = p => { const o = [], q = i => p[clamp(i, 0, p.length - 1)], cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3); for (let i = 0; i < p.length - 1; i++) { const n = Math.ceil(Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) / 3); for (let k = 0; k < n; k++) { const f = m => cr(q(i - 1)[m], q(i)[m], q(i + 1)[m], q(i + 2)[m], k / n); o.push({ x: f(0), z: f(1), y: f(2) }); } } const l = p.at(-1); o.push({ x: l[0], z: l[1], y: l[2] }); o.forEach((s, i) => { const a = o[Math.max(0, i - 1)], b = o[Math.min(o.length - 1, i + 1)], d = Math.hypot(b.x - a.x, b.z - a.z) || 1; s.tx = (b.x - a.x) / d; s.tz = (b.z - a.z) / d; }); return o; };
const yB = TEMPLES[3].y; export const VILLAGE = { x: 215, z: -285, y: 5 };
export const ROAD = smp([[206, 29, 0], [226, 29, 0], [256, 31, 4], [294, 43, 10], [335, 50, 16], [370, 32, 22], [386, -5, 28], [376, -42, 33], [352, -62, 36]]), LIP = smp([[330, -94, 36], [324, -108, 36], [318, -122, 36.6]]), VALE = smp([[306, -158, 7], [288, -192, 5], [255, -238, 4], [222, -276, 5], [190, -300, 6], [150, -314, 8], [85, -292, 11], [20, -322, 9], [-40, -343, yB + .5], [-66, -347, yB]]);
const PW = [[ROAD, 6.5, 30], [LIP, 8, 19], [VALE, 5, 30]];
// najbližja točka poti: d razdalja, s vzorec, i zaporedje, p pot
export function pathAt(x, z, only) { let b = null, bd = 1e9; for (const w of PW) { if (only && w[0] !== only) continue; for (let i = 0; i < w[0].length; i++) { const s = w[0][i], d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; b = { s, i, w }; } } } b.d = Math.sqrt(bd); return b; }
for (let j = 0; j <= GN; j++) for (let i = 0; i <= GN; i++) {
  const x = i * GS - GO, z = j * GS - GO; let h = rawH(x, z);
  for (const t of TEMPLES) { const d = Math.hypot(x - t.x, z - t.z); h = lerp(t.y, h, smooth(24, 58, d)); }
  if (z < 95 && x > -110 && Math.max(Math.abs(x), Math.abs(z)) > CITY + 2) { const p = pathAt(x, z), k = 1 - smooth(p.w[1], p.w[2], p.d); if (k > 0) h = lerp(h, p.s.y, k); const v = Math.hypot(x - VILLAGE.x, z - VILLAGE.z); if (v < 46) h = lerp(VILLAGE.y, h, smooth(20, 46, v)); }
  heights[j * (GN + 1) + i] = h;
}
export const gridH = (i, j) => heights[j * (GN + 1) + i];
export function H(x, z) {
  const u = clamp((x + GO) / GS, 0, GN - .001), v = clamp((z + GO) / GS, 0, GN - .001), i = u | 0, j = v | 0, f = u - i, g = v - j;
  const a = gridH(i, j), b = gridH(i, j + 1), c = gridH(i + 1, j + 1), d = gridH(i + 1, j);
  return f + g < 1 ? a + (d - a) * f + (b - a) * g : c + (b - c) * (1 - f) + (d - c) * (1 - g);
}

/* ---------- trki: AABB škatle v prostorski mreži ---------- */
const CS = 16, cells = new Map(); let stamp = 1; const near = [];
const key = (i, j) => i * 4096 + j;
function eachCell(b, f) { for (let i = Math.floor(b.x0 / CS); i <= Math.floor(b.x1 / CS); i++) for (let j = Math.floor(b.z0 / CS); j <= Math.floor(b.z1 / CS); j++) f(key(i, j)); }
// o: {solid, web, cam, ramp, ref}
export function addBox(x0, y0, z0, x1, y1, z1, o = {}) {
  const b = { x0, y0, z0, x1, y1, z1, solid: true, web: true, cam: true, s: 0, ...o };
  G.boxes.push(b); eachCell(b, k => { let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(b); }); return b;
}
export function removeBox(b) { const i = G.boxes.indexOf(b); if (i >= 0) G.boxes.splice(i, 1); eachCell(b, k => { const c = cells.get(k), q = c ? c.indexOf(b) : -1; if (q >= 0) c.splice(q, 1); }); }
export function query(x, z, r) {
  near.length = 0; stamp++;
  for (let i = Math.floor((x - r) / CS); i <= Math.floor((x + r) / CS); i++) for (let j = Math.floor((z - r) / CS); j <= Math.floor((z + r) / CS); j++) {
    const c = cells.get(key(i, j)); if (c) for (const b of c) if (b.s !== stamp) { b.s = stamp; near.push(b); }
  }
  return near;
}
const rampY = (b, x, z) => { const u = (x - b.x0) / (b.x1 - b.x0), v = (z - b.z0) / (b.z1 - b.z0); return lerp(b.y0, b.y1, clamp([v, u, 1 - v, 1 - u][b.ramp.r], 0, 1)); };
const STEP = .55;
export function floorAt(x, z, y, r = .3) {
  let f = H(x, z);
  for (const b of query(x, z, r)) { if (!b.solid || x + r < b.x0 || x - r > b.x1 || z + r < b.z0 || z - r > b.z1) continue; const t = b.ramp ? rampY(b, x, z) : b.y1; if (t <= y + STEP && t > f) f = t; }
  return f;
}
export function moveBody(b, dt) {
  const p = b.pos, v = b.vel; b.wall = null; b.land = 0; let g = b.grounded;
  const n = Math.min(24, Math.max(1, Math.ceil(v.length() * dt / .3))), h = dt / n;
  for (let k = 0; k < n; k++) {
    p.x = clamp(p.x + v.x * h, -WORLD, WORLD); p.z = clamp(p.z + v.z * h, -WORLD, WORLD);
    const q = query(p.x, p.z, b.r + .1);
    for (const x of q) {
      if (!x.solid || x.ramp || p.y + STEP >= x.y1 || p.y + b.h <= x.y0) continue;
      const ox = Math.min(p.x + b.r - x.x0, x.x1 - p.x + b.r), oz = Math.min(p.z + b.r - x.z0, x.z1 - p.z + b.r);
      if (ox <= 0 || oz <= 0) continue;
      if (ox < oz) { const s = p.x < (x.x0 + x.x1) / 2 ? -1 : 1; p.x += s * ox; if (v.x * s < 0) v.x = 0; b.wall = { x: s, z: 0, box: x }; }
      else { const s = p.z < (x.z0 + x.z1) / 2 ? -1 : 1; p.z += s * oz; if (v.z * s < 0) v.z = 0; b.wall = { x: 0, z: s, box: x }; }
    }
    p.y += v.y * h;
    let f = H(p.x, p.z); const r = b.r * .8;
    for (const x of q) {
      if (!x.solid || p.x + r < x.x0 || p.x - r > x.x1 || p.z + r < x.z0 || p.z - r > x.z1) continue;
      const t = x.ramp ? rampY(x, p.x, p.z) : x.y1;
      if (t <= p.y + STEP) { if (t > f) f = t; }
      else if (!x.ramp && v.y > 0 && x.y0 > p.y + b.h * .4 && p.y + b.h > x.y0) { p.y = x.y0 - b.h; v.y = 0; }
    }
    if (p.y <= f) { p.y = f; if (v.y <= 0) { if (!g) b.land = v.y; v.y = 0; g = true; } }
    else if (g && v.y <= 0 && p.y - f < .5) p.y = f;
    else g = false;
  }
  b.grounded = g;
}
// žarek proti škatlam (mask: 'solid' | 'web' | 'cam') in po želji terenu
export function raycast(o, d, max, mask = 'solid', terrain = true) {
  let best = max, box = null, ax = 1, sg = 1;
  const ix = 1 / (d.x || 1e-9), iy = 1 / (d.y || 1e-9), iz = 1 / (d.z || 1e-9);
  for (const b of G.boxes) {
    if (!b[mask]) continue;
    let a = (b.x0 - o.x) * ix, c = (b.x1 - o.x) * ix; if (a > c) { const t = a; a = c; c = t; }
    let n = a, f = c, x = 0;
    a = (b.y0 - o.y) * iy; c = (b.y1 - o.y) * iy; if (a > c) { const t = a; a = c; c = t; }
    if (a > n) { n = a; x = 1; } if (c < f) f = c; if (n > f) continue;
    a = (b.z0 - o.z) * iz; c = (b.z1 - o.z) * iz; if (a > c) { const t = a; a = c; c = t; }
    if (a > n) { n = a; x = 2; } if (c < f) f = c;
    if (n > f || n < 0 || n >= best) continue;
    best = n; box = b; ax = x; sg = (x === 0 ? d.x : x === 1 ? d.y : d.z) > 0 ? -1 : 1;
  }
  let ground = false;
  if (terrain) for (let t = 0, st = 1.2; t < best; t += st) if (o.y + d.y * t < H(o.x + d.x * t, o.z + d.z * t)) {
    let a = Math.max(0, t - st), c = t; for (let k = 0; k < 7; k++) { const m = (a + c) / 2; if (o.y + d.y * m < H(o.x + d.x * m, o.z + d.z * m)) c = m; else a = m; }
    best = a; box = null; ground = true; break;
  }
  if (!box && !ground) return null;
  return { t: best, box, ground, point: V(o.x + d.x * best, o.y + d.y * best, o.z + d.z * best), normal: ground ? V(0, 1, 0) : V(ax === 0 ? sg : 0, ax === 1 ? sg : 0, ax === 2 ? sg : 0) };
}

/* ---------- Kit: gradnja modelov iz osnovnih teles, združenih po materialu ---------- */
export const MAT = {
  m: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82 }),
  c: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .22, metalness: .85 }),
  g: new THREE.MeshBasicMaterial({ vertexColors: true }),
};
// materiali po imenu; w = predmet stoji v svetu in se nanj nabira sneg
const mats = {}; export function matOf(k, w) { if (k === 'g' || !w && MAT[k]) return MAT[k]; const id = k + (w ? 'w' : ''); return mats[id] ||= std({ ...(KM[k] || (k === 'c' ? { t: 'metal', sc: .6, roughness: .45, metalness: .85 } : { t: 'concrete', sc: .35, roughness: .85, mix: '.55' })), snow: w ? 1 : 0 }); }
export const FLASH = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 2.4) });
const M4 = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), S = V(), Pp = V();
export class Kit {
  constructor() { this.b = {}; }
  // o: p položaj, r rotacija, s merilo, glow jakost, chrome
  add(geo, color, o = {}) {
    const q = geo.index ? geo.toNonIndexed() : geo.clone(); q.deleteAttribute('uv'); q.deleteAttribute('uv1');
    const c = new THREE.Color(color); if (o.glow) c.multiplyScalar(o.glow);
    const n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    q.setAttribute('color', new THREE.BufferAttribute(a, 3));
    const s = o.s ?? 1; S.set(...(Array.isArray(s) ? s : [s, s, s])); Pp.set(...(o.p || [0, 0, 0])); Q.setFromEuler(E.set(...(o.r || [0, 0, 0])));
    q.applyMatrix4(M4.compose(Pp, Q, S)); (this.b[o.glow ? 'g' : o.mat && KM[o.mat] ? o.mat : o.chrome ? 'c' : 'm'] ||= []).push(q); return this;
  }
  box(w, h, d, c, o) { return this.add(new THREE.BoxGeometry(w, h, d), c, o); }
  sph(r, c, o = {}) { return this.add(new THREE.SphereGeometry(r, o.seg || 14, o.seg ? Math.max(5, o.seg * .7 | 0) : 10), c, o); }
  cyl(a, b, h, c, o = {}) { return this.add(new THREE.CylinderGeometry(a, b, h, o.seg || 12), c, o); }
  cone(r, h, c, o = {}) { return this.add(new THREE.ConeGeometry(r, h, o.seg || 10), c, o); }
  cap(r, l, c, o = {}) { return this.add(new THREE.CapsuleGeometry(r, l, 4, o.seg || 10), c, o); }
  tor(r, t, c, o = {}) { return this.add(new THREE.TorusGeometry(r, t, 6, o.seg || 18, o.arc || Math.PI * 2), c, o); }
  geos() { const out = {}; for (const k in this.b) out[k] = mergeGeometries(this.b[k]); return out; }
  build(shadow = true, world = false) { const g = new THREE.Group(), q = this.geos(); for (const k in q) { const m = new THREE.Mesh(q[k], matOf(k, world)); m.castShadow = shadow && k !== 'g'; m.receiveShadow = k !== 'g'; g.add(m); } return g; }
  // veliko kopij; vrne funkcijo za skritje/prikaz posamezne kopije
  instance(list, shadow = true, world = true, layer = 0) { const q = this.geos(); return instances(Object.keys(q).map(k => [q[k], matOf(k, world), k !== 'g']), list, shadow, layer); }
}
// kopije razdelimo na polja 105 m, da kamera in sence izrišejo le bližnje; parts: [geometrija, material, sence]
export function instances(parts, list, shadow = true, layer = 0) {
  const ch = new Map(), o = new THREE.Object3D(), at = list.map(l => { const k = list.length < 13 ? 0 : Math.floor(l.x / 140 + .5) * 99 + Math.floor(l.z / 140 + .5); if (!ch.has(k)) ch.set(k, { n: 0 }); const c = ch.get(k); return [c, c.n++]; });
  for (const c of ch.values()) c.m = parts.map(([g, m, s]) => { const q = new THREE.InstancedMesh(g, m, c.n); q.castShadow = shadow && s; q.receiveShadow = s; q.layers.set(layer); G.scene.add(q); return q; });
  const set = (i, vis = true) => { const l = list[i], [c, n] = at[i]; o.position.set(l.x, l.y, l.z); o.rotation.set(l.rx || 0, l.ry || 0, l.rz || 0); o.scale.setScalar(vis ? l.s || 1 : 0); o.updateMatrix(); for (const m of c.m) { m.setMatrixAt(n, o.matrix); m.instanceMatrix.needsUpdate = true; } };
  list.forEach((_, i) => set(i)); return set;
}

/* ---------- delci ----------
   tri vrste, izbrane po barvi in moči: 0 iskra (tanka črta v smeri leta), 1 snežni prah (mehak, brez sija), 2 žerjavica (pika, ki se dviga) */
const PN = 1400, pp = new Float32Array(PN * 3).fill(-999), pc = new Float32Array(PN * 3), pv = new Float32Array(PN * 3), pk = new Float32Array(PN * 3), pl = new Float32Array(PN), pm = new Float32Array(PN); let pi = 0, pts, alive = 0;
export function initParticles() {
  const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', pp], ['aC', pc], ['aV', pv], ['aK', pk]]) g.setAttribute(k, new THREE.BufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.ShaderMaterial({ uniforms: { uR: { value: new THREE.Vector2(1, 1) }, uN: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec3 aC,aV,aK;uniform vec2 uR;varying vec4 vC;varying vec4 vS;varying float vZ;
void main(){vec4 v=viewMatrix*vec4(position,1.);float d=max(-v.z,.05),h=uR.y*projectionMatrix[1][1]*.5/d,f=aK.y;gl_Position=projectionMatrix*v;float nr=smoothstep(.35,1.4,d);vS=vec4(1.,0.,0.,1.);
if(aK.x<.5){vec4 q=projectionMatrix*viewMatrix*vec4(position-aV*.03,1.);vec2 s=(gl_Position.xy/gl_Position.w-q.xy/max(q.w,.05))*uR*.5;float l=length(s),c=clamp(.015*h,.8,3.);l=min(l,uR.y*.03);vS=vec4(l>.5?normalize(s):vec2(1.,0.),l*.5,c);gl_PointSize=l+c*5.+1.;vC=vec4(aC*f*nr*min(1.,.015*h/.8),0.);}
else if(aK.x<1.5){float r=clamp((.09+.15*aK.z)*(1.7-f)*h,1.,uR.y*.045);vS.w=r;gl_PointSize=r*2.;vC=vec4(aC,1.)*(.55*f*nr);}
else{float r=clamp(.018*h,1.,3.6);vS.w=r;gl_PointSize=r*5.;vC=vec4(aC*(.6+.4*sin(f*40.+aK.z*20.))*smoothstep(0.,.3,f)*nr,0.);}
vZ=gl_PointSize;if(f<=0.)gl_Position=vec4(9.,9.,9.,1.);}`,
    fragmentShader: `varying vec4 vC;varying vec4 vS;varying float vZ;
void main(){vec2 p=(gl_PointCoord-.5)*vec2(1.,-1.)*vZ;if(vC.a>0.){float a=smoothstep(1.,.0,length(p)/vS.w);gl_FragColor=vC*a*a;return;}
float t=clamp(dot(p,vS.xy),-vS.z,vS.z)*step(.01,vS.z),d=length(p-vS.xy*t)/vS.w,i=exp(-d*d);gl_FragColor=vec4(vC.rgb*i*(vS.z>0.?.35+.65*(t/max(vS.z,.01)*.5+.5):1.),0.);}` });
  pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.onBeforeRender = r => { const t = r.getRenderTarget(); if (t) { m.uniforms.uR.value.set(t.width, t.height); m.uniformsNeedUpdate = true; } }; G.scene.add(pts);
}
const TC = new THREE.Color();
export function burst(p, color, n = 14, sp = 5, up = 2) {
  TC.set(color); const hi = Math.max(TC.r, TC.g, TC.b), lo = Math.min(TC.r, TC.g, TC.b), k = hi - lo < hi * .45 ? 1 : n < 4 && up > 2 ? 2 : 0, b = k === 1 ? 1.05 : k ? 4.5 : 3.2; if (n > 12) n = Math.min(60, 12 + (n - 12) * .5 | 0);   // veliki izbruhi so redkejši, da ne preplavijo slike
  for (let q = 0; q < n; q++) { const i = pi = (pi + 1) % PN, j = i * 3, h = Math.random() * .035, x = rr(-sp, sp), y = rr(-sp, sp) + up, z = rr(-sp, sp), c = b * rr(.6, 1.1); pp[j] = p.x + x * h; pp[j + 1] = p.y + y * h; pp[j + 2] = p.z + z * h; pc[j] = TC.r * c; pc[j + 1] = TC.g * c; pc[j + 2] = TC.b * c; pv[j] = x; pv[j + 1] = y; pv[j + 2] = z; pk[j] = k; pk[j + 1] = 1; pk[j + 2] = Math.random(); pl[i] = pm[i] = k === 1 ? rr(.5, 1.1) : k ? rr(.9, 1.9) : rr(.25, .7); } alive = 1;
}
const GRV = [13, 2.4, -1.1], DRG = [1.4, 3.2, 1.8];
export function updateParticles(dt) {
  if (!alive) { pts.visible = false; return; } alive = 0; pts.visible = true;
  for (let i = 0; i < PN; i++) if (pl[i] > 0) { pl[i] -= dt; const j = i * 3; if (pl[i] <= 0) { pp[j + 1] = -999; pk[j + 1] = 0; continue; } alive = 1; const k = pk[j], f = Math.exp(-DRG[k] * dt); pk[j + 1] = pl[i] / pm[i]; if (k === 2) { pv[j] += Math.sin(pl[i] * 9 + i) * 5 * dt; pv[j + 2] += Math.cos(pl[i] * 7 + i * 2) * 5 * dt; } pv[j] *= f; pv[j + 1] = (pv[j + 1] - GRV[k] * dt) * f; pv[j + 2] *= f; pp[j] += pv[j] * dt; pp[j + 1] += pv[j + 1] * dt; pp[j + 2] += pv[j + 2] * dt; }
  for (const k in pts.geometry.attributes) pts.geometry.attributes[k].needsUpdate = true;
}
export function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
