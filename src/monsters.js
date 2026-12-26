import { THREE, G, damp, clamp, angDiff } from './core.js';
import { geo, raw, tex } from './assets.js';
import { makeChar, Anim, skeleton, skinned, attach, patch, mkFx, fxMat, headMat, eyeMat, headGeo, bodyGeo, withIdx, cluster, once, loft, NOISE, lodOf, bake, bakeRig, farRig, trimBake, trimMat, furry, smoothN, rotAx, TIME, X, Y, Z } from './char.js';
import { metal, glow, put, cloth } from './models.js';
/* pošasti OLIMP d.d.: skinnani modeli, kipane glave, žive cevi (vratovi, rep, kače) */
const PI = Math.PI, C = c => new THREE.Color(c), u = v => ({ value: v }), Vv = (x, y, z) => new THREE.Vector3(x, y, z);
const FXU = 'uniform float uDis,uFl,uT;uniform vec3 uDC;' + NOISE;

/* ---- cev po krivulji (12 točk) s luskami ---- */
const CR = `uniform vec3 uP[12];uniform vec3 uRef;attribute vec3 tb;varying vec2 vS;varying vec3 vR;
vec3 cr(float q){float f=clamp(q,0.,1.)*11.;int i=int(min(floor(f),10.));float t=f-float(i);vec3 a=uP[max(i-1,0)],b=uP[i],c=uP[i+1],d=uP[min(i+2,11)];return .5*((2.*b)+(c-a)*t+(2.*a-5.*b+4.*c-d)*t*t+(3.*b-a-3.*c+d)*t*t*t);}
vec3 tubeN(){vec3 T=normalize(cr(tb.x+.012)-cr(tb.x-.012)+1e-5),B=normalize(cross(T,uRef)),A=cross(B,T);return B*cos(tb.y)+A*sin(tb.y);}`;
const SCF = `varying vec2 vS;varying vec3 vR;uniform vec3 cA,cB,cN;uniform vec2 uK;uniform float uCut;` + FXU + `
float scl(vec2 s){vec2 q=vec2(s.y*uK.x/6.2831853,s.x*uK.y);q.x+=.5*mod(floor(q.y),2.);vec2 f=fract(q)-vec2(.5,.0);float a=1.-length(vec2(f.x*1.7,(f.y-.15)*1.05));return smoothstep(-.1,.75,a);}
vec3 pertH(vec3 n,float h,float fd){vec3 P=-dFdx(vViewPosition),Q=-dFdy(vViewPosition);vec3 a=cross(Q,n),b=cross(n,P);float det=dot(P,a)*fd;return normalize(abs(det)*n-sign(det)*(dFdx(h)*a+dFdy(h)*b)+n*1e-12);}`;
function scaleMat(U, dyn, bump) {
  return patch(new THREE.MeshStandardMaterial({ roughness: .4, metalness: .08 }), 'xsc' + (dyn ? 'd' : '') + bump, U, dyn ? CR : 'varying vec2 vS;varying vec3 vR;', dyn ? { beginnormal_vertex: 'objectNormal=tubeN();', begin_vertex: 'transformed=cr(tb.x)+tubeN()*tb.z;vS=tb.xy;vR=vec3(tb.x*4.,cos(tb.y),sin(tb.y));' } : { begin_vertex: 'vS=vec2(uv.x,uv.y*6.2831853);vR=position;' }, SCF, {
    color_fragment: `float dN=1.;if(uDis>0.){dN=vn3(vR*3.)*.72+vn3(vR*8.7)*.28;if(dN<uDis*1.02)discard;}if(vS.x>uCut)discard;
 float sc=scl(vS),be=smoothstep(.15,.75,-sin(vS.y)),nz=vn3(vR*4.);float pl=fract(vS.x*uK.y*.5);float h=mix(sc,smoothstep(0.,.25,pl),be);diffuseColor.rgb=mix(mix(cA*.45,cA*(.75+.7*nz),sc),cB*(.6+.4*smoothstep(0.,.2,pl)),be);
 vec3 em=cN*(pow(1.-sc,5.)*(1.-be)*(.25+1.6*pow(.5+.5*sin(vS.x*22.-uT*3.),6.)));if(uCut<1.)em+=vec3(6.,1.6,.4)*smoothstep(uCut-.03,uCut,vS.x);`,
    roughnessmap_fragment: 'roughnessFactor=mix(.62,.30,h)+.1*nz;', normal_fragment_maps: `normal=pertH(normal,h*${bump},faceDirection);`,
    emissivemap_fragment: `totalEmissiveRadiance+=em+diffuseColor.rgb*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.)*.2;if(uDis>0.)totalEmissiveRadiance+=uDC*smoothstep(.09,0.,dN-uDis*1.02)*7.;totalEmissiveRadiance+=uFl*vec3(1.6,1.1,1.1);`,
  });
}
function tube(U, rad, n, m, bump, ref = [1, 0, 0]) {
  const R = rad.length - 1, tb = [], ix = []; for (let i = 0; i <= n; i++) { const f = i / n * R, q = Math.min(R - 1, f | 0), r = rad[q] + (rad[q + 1] - rad[q]) * (f - q); for (let j = 0; j <= m; j++) tb.push(i / n, j / m * PI * 2, r); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const q = i * (m + 1) + j; ix.push(q, q + m + 1, q + 1, q + 1, q + m + 1, q + m + 2); }
  const g = new THREE.BufferGeometry(), a = new Float32Array(tb.length); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('normal', new THREE.BufferAttribute(a.slice().fill(.577), 3)); g.setAttribute('tb', new THREE.Float32BufferAttribute(tb, 3)); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(Vv(0, 2, 0), 9);
  const P = Array.from({ length: 12 }, () => Vv()), W = { ...U, uP: u(P), uRef: u(Vv(...ref)), uCut: u(1.1) }, o = new THREE.Mesh(g, scaleMat(W, true, bump)); o.castShadow = o.receiveShadow = true;
  o.customDepthMaterial = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'xscz', W, CR, { begin_vertex: 'transformed=cr(tb.x)+tubeN()*tb.z;vS=tb.xy;vR=position;' }, 'varying vec2 vS;varying vec3 vR;uniform float uCut;', { clipping_planes_fragment: 'if(vS.x>uCut)discard;' });
  return { o, P, W };
}

/* ---- material s teksturo, temno polt in nevronskimi žilami ---- */
function texMat(map, nmap, fx, o) {
  const m = new THREE.MeshStandardMaterial({ map: tex(map), roughness: o.rough ?? .72, ...(nmap ? { normalMap: tex(nmap), normalScale: new THREE.Vector2(1.5, 1.5) } : {}) });
  return patch(m, 'xtx' + (nmap ? 'n' : ''), { ...fx.u, cT: u(C(o.tint)), cN: u(C(o.neon)), uVs: u(o.vs), uSat: u(o.sat ?? 0), uV: u(o.vein ?? 1) }, 'varying vec3 vR;', { begin_vertex: 'vR=position;' }, 'varying vec3 vR;uniform vec3 cT,cN;uniform float uVs,uSat,uV;' + FXU, {
    color_fragment: `float dN=1.;if(uDis>0.){dN=vn3(vR*uVs*2.)*.72+vn3(vR*uVs*6.)*.28;if(dN<uDis*1.02)discard;}float lu=dot(diffuseColor.rgb,vec3(.3,.55,.15));diffuseColor.rgb=mix(vec3(lu),diffuseColor.rgb,uSat)*cT;float ve=abs(vn3(vR*uVs)+.35*vn3(vR*uVs*2.7)-.68);float vm=smoothstep(.45,.62,vn3(vR*uVs*.45+7.))*uV;diffuseColor.rgb*=1.-.6*vm*smoothstep(.06,.0,ve);`,
    emissivemap_fragment: `totalEmissiveRadiance+=cN*vm*smoothstep(.022,.0,ve)*(1.2+.9*sin(uT*3.+vR.y*uVs*2.));totalEmissiveRadiance+=(diffuseColor.rgb*.5+cN*.02)*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);if(uDis>0.)totalEmissiveRadiance+=uDC*smoothstep(.09,0.,dN-uDis*1.02)*7.;totalEmissiveRadiance+=uFl*vec3(1.6,1.1,1.1);`,
  });
}
const headU = (fx, o) => ({ ...fx.u, cFur: u(C(o.fur)), cBel: u(C(o.belly)), cMas: u(C(o.mask || o.fur)), cNos: u(C(o.nose || '#1a0d0d')), cHor: u(C(o.horn || '#d8ccb2')), cNeo: u(C(o.neon)), uEy: u(Vv(...(o.eye || [9, 9, 9]))), uSkin: u(o.skin ? 1 : 0), uN: u(13), uFq: u(150), uFl2: u(o.len || .04), uPh: u(1), uSw: u(0), cIri: u(C(o.iris || o.neon)), cLid: u(C(o.lid || o.fur)), uSl: u(o.slit ? 1 : 0) });
function head(r, par, name, o) {
  const hg = headGeo(name), H = headU(r.fx, o), m = new THREE.Mesh(hg.hi, headMat(H, false, false)); m.castShadow = m.receiveShadow = true; par.add(m); r.swap.push([m, hg.hi, hg.lo]); if (o.furry) { const s = new THREE.Mesh(hg.sh, headMat(H, true, false)); s.layers.set(1); par.add(s); r.near.push(s); }
  for (const [x, y, z, s, cy] of o.eyes || []) { const e = new THREE.Mesh(once('eye', () => new THREE.SphereGeometry(1, 28, 20)), eyeMat(H, cy)); e.position.set(x, y, z); e.scale.setScalar(s); par.add(e); } r.H = H; return m;
}
const J = (par, p) => { const g = new THREE.Group(); g.position.set(...p); par.add(g); return g; };
const finish = r => { const mm = new Map(); if (r.s) bakeRig(r); r.root.traverse(m => { if (!m.isMesh || m.userData.own) return; const c = m.material; if (!c.customProgramCacheKey || !/^x[bhest]/.test(c.customProgramCacheKey())) { let q = mm.get(c); if (!q) mm.set(c, q = fxMat(c, r.fx)); m.material = q; } }); if (r.s) farRig(r, r.swap[0][0].parent, r.fx.u); r.fl = r.fx.u.uFl; r.dis = r.fx.u.uDis; return r; };

/* ---- velikan (kiklop, minotaver) ---- */
let MD; const mutD = () => MD ||= (() => { const q = raw('mutant'), b = q.x.bones, id = Object.fromEntries(b.map((e, i) => [e[0], i])), up = b.map((e, i) => { for (let k = i; k >= 0; k = b[k][1]) if (k === id.Spine) return 1; return 0; }), pel = q.atr.pel.a.slice(); const [s, n] = q.x.clips['Jump Slam']; for (let i = s; i < s + n; i++) { pel[i * 3] = 0; pel[i * 3 + 2] = 0; pel[i * 3 + 1] = Math.min(pel[i * 3 + 1], 3.4); } return { q: q.atr.q.a, pel, c: q.x.clips, n: b.length, id, up }; })();
function giant(o) {
  const g = once('mutS', () => smoothN(geo('mutant'))), x = g.userData.x, s = skeleton(x), D = mutD(), root = new THREE.Group(), arm = new THREE.Group(), fx = { u: mkFx(o.neon) }, r = { root, s, fx, swap: [], near: [], acc: 0, giant: 1, sc: o.size / 2, D, k: o.size / 6 };
  arm.position.fromArray(x.arm[0]); arm.quaternion.fromArray(x.arm[1]); arm.scale.fromArray(x.arm[2]); const hold = r.piv = new THREE.Group(); hold.scale.setScalar(r.k); arm.position.x += .35; arm.position.y += 1.75 + 1.7369 - 1.7369; root.add(hold); hold.add(arm); arm.add(s.top);
  const G2 = once('mutlo', () => ({ hi: withIdx(g, g.index.array), lo: withIdx(g, cluster(g, .16)) })), m = skinned(G2.hi, texMat('mutant_d', null, fx, { tint: o.tint, neon: o.neon, vs: 1.5, sat: o.sat, vein: 1, rough: .82 }), s); m.boundingSphere = new THREE.Sphere(Vv(0, 3, 0), 7); hold.add(m); r.swap.push([m, G2.hi, G2.lo]);
  const hips = s.bones[s.id.Hips]; r.an = new Anim(D, s.bones, hips); r.bone = n => s.bones[s.id[n]]; return r;
}
// točka na kosti velikana: lega v prostoru modela v vezni pozi
const gAt = (r, bone, off, rot, sc) => { const g = new THREE.Group(); const i = r.s.id[bone], m = r.s.inv[i].clone().invert(), p = Vv().setFromMatrixPosition(m).add(Vv(...off)); const w = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), Vv(sc, sc, sc)).premultiply(r.s.inv[i]); w.decompose(g.position, g.quaternion, g.scale); r.s.bones[i].add(g); return g; };

function axe(n) { const g = new THREE.Group(), a = metal('#c9d2e2', .16), d = metal('#2b303c', .4); put(g, loft([[0, 0, -.9], [0, .02, 0], [0, -.01, .95]], [.032, .036, .03], 16, 10), metal('#4a3226', .6)); for (const z of [-.3, -.1, .1]) put(g, new THREE.TorusGeometry(.04, .009, 8, 20), metal('#d9a94a', .25), [0, 0, z]); put(g, new THREE.CylinderGeometry(.075, .075, .16, 16), d, [0, 0, .72], [0, 0, 0]);
  for (const s of [-1, 1]) { const h = new THREE.Shape(); h.moveTo(.05, -.07); h.quadraticCurveTo(.22, -.1, .36, -.34); h.quadraticCurveTo(.5, 0, .36, .34); h.quadraticCurveTo(.22, .1, .05, .07); h.closePath(); const q = new THREE.ExtrudeGeometry(h, { depth: .02, bevelEnabled: true, bevelSize: .03, bevelThickness: .018, bevelSegments: 2, curveSegments: 18 }); q.translate(0, 0, -.01); q.rotateY(-PI / 2); q.rotateX(s > 0 ? PI / 2 : -PI / 2); put(g, q, a, [0, 0, .72]); const e = loft([[0, s * .38, .37], [0, s * .465, .72], [0, s * .38, 1.07]].map(v => v), [.008, .013, .008], 20, 6); put(g, e, glow(n, 3)); } return g; }
function feather(l, w, bend) { const g = new THREE.PlaneGeometry(1, 1, 4, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i) + .5, wd = w * Math.pow(Math.sin(Math.min(1, b * .86 + .14) * PI), .55) * (1 - b * .25); p.setXYZ(i, a * wd, -Math.abs(a) * .05 * w * 4 + bend * b * b, -b * l); } g.computeVertexNormals(); return g; }
function wing(x, U) {
  const w = new THREE.Group(), o = new THREE.Group(), M = c => once('fe' + c, () => new THREE.MeshStandardMaterial({ color: c, roughness: .5, metalness: .15, side: THREE.DoubleSide })); w.userData.out = o; o.position.set(x * .72, .06, -.02); w.add(o);
  const row = (par, n, x0, x1, l0, l1, wd, a0, a1, col, y) => { for (let i = 0; i < n; i++) { const f = i / (n - 1), q = put(par, once(`f${(l0 + (l1 - l0) * f).toFixed(2)}${wd}`, () => feather(l0 + (l1 - l0) * f, wd, -.05)), M(col[i % col.length]), [x * (x0 + (x1 - x0) * f), y - i * .003, 0], [0, -x * (a0 + (a1 - a0) * f), x * .04]); q.scale.x = 1; } };
  row(w, 7, .05, .7, .5, .72, .17, -.1, .05, ['#4c2c7a', '#5b378f'], -.01); row(o, 9, .02, .95, .78, 1.12, .17, .05, .95, ['#331c57', '#3f2468'], -.01); row(w, 8, .0, .72, .26, .32, .13, 0, .05, ['#8a63c4', '#7a53b4'], .02); row(o, 9, .0, .8, .32, .5, .12, .05, .7, ['#8a63c4', '#7a53b4'], .02);
  put(w, loft([[0, 0, .02], [x * .36, .05, .05], [x * .74, .06, 0]], [.055, .05, .038], 14, 10), cloth('#6d4aa0', 3)); put(o, loft([[0, 0, .0], [x * .4, .01, .03], [x * .86, -.02, -.06]], [.04, .03, .014], 14, 10), cloth('#6d4aa0', 3)); put(w, loft([[x * .05, .055, .05], [x * .36, .1, .08], [x * .72, .1, .03]], [.008, .008, .008], 12, 6), glow('#ff5ad0', 2.4)); put(o, loft([[0, .042, .03], [x * .4, .045, .06], [x * .8, .01, -.04]], [.008, .008, .003], 12, 6), glow('#ff5ad0', 2.4)); { const m = trimMat(U); trimBake(o, m); o.userData.joint = 1; trimBake(w, m); w.userData.joint = 1; } return w;
}
// kačji lasje: ena združena geometrija, gibanje v senčilniku
function snakes(U) {
  const v = [], n = [], sw = [], ix = [], uv = []; let base = 0; for (let i = 0; i < 26; i++) {
    const a = i * 2.39996, y = .04 + (1 - (i + .5) / 26) * .17, R = Math.sqrt(Math.max(.004, .034 - (y - .05) ** 2 * .9)), dx = Math.cos(a), dz = Math.sin(a) * .95 - .25; if (dz > .55 && y < .13) continue; const L = .2 + (i % 5) * .035, o = Vv(dx * R * .75, y, Math.sin(a) * R * .75 - .03), up = .55 + y * 2;
    const g = loft([[o.x, o.y, o.z], [o.x + dx * L * .4, o.y + up * L * .45, o.z + dz * L * .4], [o.x + dx * L * .95, o.y + up * L * .35, o.z + dz * L * .95], [o.x + dx * L * 1.1, o.y + up * L * .75, o.z + dz * L * 1.15 + .02], [o.x + dx * L * 1.15, o.y + up * L * .85, o.z + dz * L * 1.15 + .07]], [.021, .019, .016, .021, .006], 18, 8), p = g.attributes.position; for (let k = 0; k < p.count; k++) { v.push(p.getX(k), p.getY(k), p.getZ(k)); n.push(g.attributes.normal.getX(k), g.attributes.normal.getY(k), g.attributes.normal.getZ(k)); const q = Math.min(1, g.attributes.uv.getX(k)); uv.push(q, g.attributes.uv.getY(k)); sw.push(q, i * 1.7); } for (const k of g.index.array) ix.push(base + k); base += p.count;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('sw', new THREE.Float32BufferAttribute(sw, 2)); g.setIndex(ix); const m = scaleMat({ ...U, uK: u(new THREE.Vector2(7, 22)), uCut: u(2) }, false, '.004'), c = m.onBeforeCompile;
  m.onBeforeCompile = s => { c(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 sw;uniform float uT;').replace('vR=position;', 'vR=position;{float a=sw.x*sw.x;transformed+=vec3(sin(uT*2.3+sw.y+sw.x*4.),.6*sin(uT*1.9+sw.y*2.+sw.x*3.),cos(uT*2.1+sw.y*1.3+sw.x*4.))*.045*a;}'); }; m.customProgramCacheKey = () => 'xscsn'; const o = new THREE.Mesh(g, m); o.castShadow = true; o.userData.live = 1; return o;
}

function buildMonster(type) {
  let r;
  if (type === 'kiklop') {
    r = giant({ tint: '#f0b4a4', sat: .1, neon: '#ff8a1e', size: 5.2 }); const h = r.head = gAt(r, 'Head', [0, .4, .35], [-.62, 0, 0], 2.5); head(r, h, 'h_cyc', { fur: '#7a5a62', belly: '#7a5a62', horn: '#e6dcc4', neon: '#ff8a1e', iris: '#ff8a1e', skin: 1, eyes: [[0, .105, .185, .1, false]] }); const c = metal('#59606f', .3); put(h, new THREE.TorusGeometry(.108, .013, 10, 36), c, [0, .105, .225]); for (let i = 0; i < 8; i++) put(h, new THREE.SphereGeometry(.011, 8, 6), metal('#c9d2e0'), [Math.cos(i * .785) * .108, .105 + Math.sin(i * .785) * .108, .236]);
    for (const s of ['Left', 'Right']) { const f = gAt(r, s + 'ForeArm', [s === 'Left' ? .7 : -.7, 0, 0], [0, 0, 0], 1), a = Vv().setFromMatrixPosition(r.s.inv[r.s.id[s + 'Hand']].clone().invert()).sub(Vv().setFromMatrixPosition(r.s.inv[r.s.id[s + 'ForeArm']].clone().invert())).normalize(); f.position.copy(r.bone(s + 'Hand').position).multiplyScalar(.55); f.quaternion.setFromUnitVectors(Y, r.bone(s + 'Hand').position.clone().normalize()); f.scale.setScalar(1); put(f, new THREE.CylinderGeometry(.52, .46, .55, 20, 1, true), once('dsm', () => new THREE.MeshStandardMaterial({ color: '#3a4150', metalness: .95, roughness: .35, side: 2 }))); put(f, new THREE.TorusGeometry(.5, .035, 8, 30), glow('#ff8a1e', 2.6), [0, .2, 0], [PI / 2, 0, 0]); put(f, new THREE.TorusGeometry(.48, .035, 8, 30), glow('#ff8a1e', 2.6), [0, -.2, 0], [PI / 2, 0, 0]); }
  }
  if (type === 'minotaver') {
    r = giant({ tint: '#c87a4e', sat: 0, neon: '#ff3b2b', size: 2.6 }); const h = r.head = gAt(r, 'Head', [0, .5, .35], [-.2, 0, 0], 3); head(r, h, 'h_bull', { fur: '#4a2a1c', belly: '#6d452f', nose: '#241313', horn: '#d9cbb0', neon: '#ff3b2b', iris: '#ff2b1e', furry: 1, len: .05, eye: [.15, .055, .18], eyes: [[-.145, .055, .165, .042, true], [.145, .055, .165, .042, true]] }); put(h, new THREE.TorusGeometry(.055, .012, 10, 24), glow('#ff3b2b', 2.6), [0, -.19, .52]);
    const a = r.axe = gAt(r, 'RightHand', [0, 0, 0], [0, 0, 0], 1 / r.k), q = axe('#ff3b2b'); trimBake(q, trimMat(r.fx.u)); a.userData.live = 1; q.scale.setScalar(.9); a.add(q); a.position.copy(r.bone('RightHand').position).normalize().multiplyScalar(.45);
  }
  if (type === 'meduza') {
    r = makeChar({ body: 'body_f', bare: 1, noLegs: 1, fur: '#4e8a68', limb: '#4e8a68', belly: '#a9cfa0', neon: '#c8ff3d', furLen: 0, head: null, eyes: null, scale: 1.12, skin: 1 }); const h = r.head; h.scale.multiplyScalar(1.12); h.position.y -= .06; head(r, h, 'h_med', { fur: '#5c9a74', belly: '#8fc49a', nose: '#8c1f3d', neon: '#c8ff3d', iris: '#d8ff2e', slit: 1, skin: 1, eye: [.063, .045, .155], eyes: [[-.063, .045, .13, .034, false], [.063, .045, .13, .034, false]] });
    const U = { ...r.fx.u, cA: u(C('#2f7a54')), cB: u(C('#b9d6a0')), cN: u(C('#c8ff3d')) }; h.add(snakes(U)); const t = r.tail2 = tube({ ...U, uK: u(new THREE.Vector2(16, 60)) }, [.145, .165, .17, .165, .155, .14, .125, .105, .085, .06, .035, .012], 72, 18, '.012'); r.root.add(t.o);
    const z = attach(r.s, 'spine_03', [0, 0, 0]); put(z, loft(Array.from({ length: 13 }, (_, i) => [Math.sin(i / 6 * PI) * .115, 1.475 + Math.cos(i / 6 * PI) * -.02, Math.cos(i / 6 * PI) * .1 - .005]), [.022, .022], 48, 8), metal('#d9a94a', .22)); for (const [f, s] of [[r.foreR, -1], [r.foreL, 1]]) { put(f, new THREE.CylinderGeometry(.052, .045, .13, 20, 1, true), metal('#d9a94a', .25), [0, -.13, 0]); put(f, new THREE.TorusGeometry(.053, .006, 8, 24), glow('#c8ff3d', 2.4), [0, -.07, 0], [PI / 2, 0, 0]); }
  }
  if (type === 'harpija') {
    r = makeChar({ body: 'body_f', bare: 1, fur: '#6d4aa0', limb: '#5a3a8c', belly: '#c9b0e8', neon: '#ff5ad0', furLen: 1.1, fq: 120, head: null, eyes: null, scale: 1.02 }); const h = r.head; h.scale.multiplyScalar(1.12); h.position.y -= .05; head(r, h, 'h_harp', { fur: '#c9a08c', belly: '#c9a08c', mask: '#5a3590', nose: '#7a2438', horn: '#ff9d1e', neon: '#ff5ad0', iris: '#ff5ad0', skin: 1, eye: [.063, .045, .155], eyes: [[-.063, .045, .13, .034, true], [.063, .045, .13, .034, false]] });
    furry(h, once('hcap', () => { const g = new THREE.SphereGeometry(1, 28, 18, 0, PI * 2, 0, PI * .62); g.rotateX(-.95); g.scale(.158, .19, .178); return g; }), '#5a3590', .05, r.near, [0, .058, -.028]); r.wings = [-1, 1].map(x => { const w = wing(x, r.fx.u); const p = J(r.torso, [x * .1, .5, -.1]); p.add(w); w.scale.setScalar(1.15); return w; }); for (const q of ['r', 'l']) { const x = q === 'r' ? -1 : 1, f = attach(r.s, 'foot_' + q, [x * .089, .03, .13]); for (const d of [-1, 0, 1]) put(f, loft([[d * .03, .01, 0], [d * .05, .03, .08], [d * .06, -.02, .15]], [.018, .014, .002], 10, 8), metal('#2a2530', .3)); }
  }
  if (type === 'kerber') {
    const g = geo('kerber'), P = g.userData.x.piv, par = [-1, 0, 1, 0, 3, 0, 5, 0, 7, 0, 0, 0, 0], I = P.map(p => new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2])), x = { bones: P.map((p, i) => ['b' + i, par[i], p.map((v, k) => v - (i ? P[par[i]][k] : 0)), [0, 0, 0, 1]]), ib: I.flatMap(m => m.elements) }, s = skeleton(x), root = new THREE.Group(), fx = { u: mkFx('#ff2b4e') }; r = { root, s, fx, swap: [], near: [], acc: 0, quad: 1, ph: 0, sc: 1 }; const hold = r.piv = new THREE.Group(); root.add(hold); hold.add(s.top); hold.scale.setScalar(1.12);
    const L = once('kerblo', () => ({ hi: withIdx(g, g.index.array), lo: withIdx(g, cluster(g, .045)) })), m = skinned(L.hi, texMat('wolf_d', 'wolf_n', fx, { tint: '#5d6078', neon: '#ff2b4e', vs: 6, sat: .2, rough: .8, vein: .55 }), s); hold.add(m); r.swap.push([m, L.hi, L.lo]);
    for (const [b, yaw, ex, c] of [[9, 0, [[-.0625, 1.12, .773], [.0625, 1.12, .773]], [0, 1.0, .47]], [10, .72, [[.2775, 1.048, .656], [.3625, 1.048, .582]], [.2, .96, .42]], [11, -.72, [[-.2775, 1.048, .656], [-.3625, 1.048, .582]], [-.2, .96, .42]]]) {
      const e = J(s.bones[b], P[b].map(v => -v)); for (const q of ex) { put(e, new THREE.SphereGeometry(.0375, 16, 12), glow('#ff1d2b', 5), q); put(e, new THREE.SphereGeometry(.014, 10, 8), glow('#ffd0a0', 5), [q[0] + Math.sin(yaw) * .031, q[1], q[2] + Math.cos(yaw) * .031]); }
      const k = J(e, c); k.rotation.set(-.62, yaw, 0, 'YXZ'); put(k, new THREE.TorusGeometry(.142, .026, 10, 32), metal('#59606f', .28), [0, 0, 0], [0, 0, 0], [1, 1.12, 1]); put(k, new THREE.TorusGeometry(.150, .009, 8, 32), glow('#ff2b4e', 2.6), [0, 0, .022], [0, 0, 0], [1, 1.12, 1]); for (let i = 0; i < 9; i++) { const a = i * .698, n = Vv(Math.cos(a), Math.sin(a), 0), q = put(k, once('spk', () => new THREE.ConeGeometry(.02, .075, 8)), metal('#c9d2e0', .2)); q.position.set(n.x * .19, n.y * .205, 0); q.quaternion.setFromUnitVectors(Y, n); }
    }
  }
  if (type === 'hidra') {
    const root = new THREE.Group(), fx = { u: mkFx('#1effa8') }, U = { ...fx.u, cA: u(C('#1c6b55')), cB: u(C('#a8c79a')), cN: u(C('#1effa8')) }; r = { root, fx, necks: [], hydra: 1, swap: [], near: [], acc: 0, sc: 4 };
    const p = []; for (let i = 0; i <= 30; i++) { const a = i / 30 * PI * 4.4, q = i / 30; p.push([Math.cos(a) * (4.1 - q * 2.7), .25 + q * 1.35, Math.sin(a) * (4.1 - q * 2.7)]); } const body = put(root, loft(p, [.06, .3, .55, .8, .95, 1.05, 1.1, 1.15, 1.2, 1.25], 150, 24), scaleMat({ ...U, uK: u(new THREE.Vector2(26, 130)), uCut: u(2) }, false, '.05')); body.castShadow = true;
    for (let i = 0; i < 5; i++) { const t = tube({ ...U, uK: u(new THREE.Vector2(18, 34)) }, [.95, .82, .7, .6, .54, .5, .47, .45, .44, .44, .46, .46], 60, 20, '.05', [Math.cos(i / 5 * 6.283), 0, -Math.sin(i / 5 * 6.283)]), h = new THREE.Group(); root.add(t.o, h); h.scale.setScalar(1.25); head(r, h, 'h_hyd', { fur: '#1f7a5f', belly: '#a8c79a', horn: '#e0d6bd', neon: '#1effa8', iris: '#ffe23d', slit: 1, skin: 1, eye: [.3, .27, .42], eyes: [[-.27, .27, .42, .1, false], [.27, .27, .42, .1, false]] }); for (const x of [-1, 1]) put(h, loft([[x * .3, -.05, .3], [x * .27, .0, .75], [x * .2, .02, 1.15]], [.02, .02, .012], 14, 6), glow('#1effa8', 1.8)); r.necks.push({ t, h, dead: 0, seg8: Vv() }); }
  }
  r.ph ??= 0; r.atk ??= 0; return finish(r);
}
const _a = Vv(), _e = new THREE.Euler();
// gibanje pošasti; mv = hitrost, e = sovražnik
export function animMonster(r, dt0, e, mv) {
  r.ph += dt0 * (2 + mv * 1.5); const dt = lodOf(r, dt0); if (!dt) return; const T = G.t, wind = e.st === 'wind', w = e.s.wind;
  if (r.quad) {
    const B = r.s.bones, run = clamp(mv / 8, 0, 1), p = r.ph * .95; for (let i = 0; i < 4; i++) { const ph = p + (run > .55 ? [0, .5, PI, PI + .5][i] : [0, PI, PI, 0][i]), a = run * .95, f = i < 2, up = Math.sin(ph) * a, lo = Math.max(0, Math.cos(ph)) * a * 1.25; B[1 + i * 2].rotation.x = -up; B[2 + i * 2].rotation.x = f ? lo : lo * .9; }
    for (let i = 0; i < 3; i++) { const b = B[9 + i]; b.rotation.x = damp(b.rotation.x, Math.sin(T * 3.1 + i * 2.1) * .1 + (wind ? -.35 : e.atkT > 0 ? .35 : 0) + run * .15, 12, dt); b.rotation.y = Math.sin(T * 1.7 + i * 1.9) * .14; } B[12].rotation.y = Math.sin(T * 5) * .4; B[12].rotation.x = -run * .5; r.piv.rotation.x = damp(r.piv.rotation.x, wind ? -.14 : Math.sin(p) * .07 * run, 10, dt); r.piv.position.y = Math.abs(Math.sin(p)) * .07 * run; return;
  }
  if (r.hydra) return;
  const A = r.an; if (r.giant) {
    const k = r.k; if (e.dead) A.play('Death', { loop: false, fade: .1 }); else if (e.st === 'charge') A.play('Giant Run', { sync: false }); else if (wind && !e.far) A.play('Jump Slam', { t: 3.0, fade: .14 }); else if (wind && e.type === 'kiklop') A.play('Right Punch', { t: 0, fade: .1 }); else if (A.clip === 'Jump Slam' && e.atkT > 0) { } else if (mv > .4) A.play('Giant Run', {}); else A.play('idle', { fade: .25 });
    A.step(dt, A.clip === 'Jump Slam' ? 1.05 / w : A.clip === 'Right Punch' ? .34 / w : A.clip === 'Giant Run' ? clamp(mv / (3.3 * k), .5, 2.3) : A.clip === 'Death' ? 1.5 : 1); if (!e.dead) { const q = A.clip === 'Jump Slam' ? .25 : A.clip === 'Giant Run' ? .75 : .8; r.hx = damp(r.hx ?? q, q, 8, dt); rotAx(r.bone('Neck'), X, -r.hx * .45); rotAx(r.bone('Head'), X, -r.hx * .75); } if (e.st === 'charge' || wind && e.far && e.type === 'minotaver') { rotAx(r.bone('Spine'), X, .45); rotAx(r.bone('Head'), X, .2); } if (r.axe) r.axe.visible = !e.dead; return;
  }
  const B = r.s.bones, I = r.s.id; if (r.wings) {
    const dive = e.st === 'dive'; A.play(e.dead ? 'death' : dive ? 'jump' : 'swim', { fade: .2, loop: !e.dead }); A.step(dt, 1); r.piv.rotation.x = damp(r.piv.rotation.x, dive ? 1.0 : .28, 6, dt); const f = Math.sin(T * (dive ? 3 : 9)) * (dive ? .15 : .6); r.wings.forEach((q, i) => { const x = i ? 1 : -1; q.rotation.set(0, x * (dive ? .75 : .12), x * (f + .12)); q.userData.out.rotation.set(0, x * (dive ? .5 : 0), x * (Math.sin(T * 9 - .9) * (dive ? .05 : .5) - .1)); }); if (!e.dead) rotAx(B[I.Head], X, dive ? -.8 : -.2); return;
  }
  if (r.tail2) {
    A.play(e.dead ? 'zidle' : wind ? 'spell' : mv > .4 ? 'zwalk' : 'idle', { fade: .2 }); if (e.atkT > 0 && !r.sw) { r.sw = 1; A.over('scratch', { t: .42, end: .9, rate: 1.3 }); } if (!(e.atkT > 0)) r.sw = 0; A.step(dt, 1); const sway = Math.sin(T * 1.8) * .05; r.piv.position.x = sway; r.piv.rotation.z = -sway * .5;
    // rep: od bokov navzdol in v vijugah za telesom
    const P = r.tail2.P, hy = .93 * .88; r.tq2 ??= e.yaw || 0; const lag = clamp(angDiff(e.yaw || 0, r.tq2 = (r.tq2 + angDiff(r.tq2, e.yaw || 0) * (1 - Math.exp(-3 * dt)))), -1, 1); for (let i = 0; i < 12; i++) { const s = i / 11, d = Math.max(0, i - 2.4) * .235, wv = Math.sin(i * .95 - T * (2 + mv * 1.4)) * .2 * Math.min(1, d) * (1.1 - s * .3), y = i < 4 ? hy - [0, .3, .6, .7][i] * 1 : .15 - s * .12, a = lag * d * .5; P[i].set(sway * (1 - Math.min(1, i / 3)) + wv + a, Math.max(y, .02 + (1 - s) * .13), i < 3 ? -.03 - i * .03 : -d); }
  }
}
export function hydraPose(r, i, f) { const n = r.necks[i]; for (let j = 0; j < 12; j++) f(n.t.P[j], j / 11); n.seg8.copy(n.t.P[11]); }

// zaloga vnaprej narejenih pošasti: prvi nastop brez zatika. prebuild() vrne korene za ogrevanje senčilnikov
const stash = {};
export function prebuild(n = { kerber: 2, harpija: 2, minotaver: 1, meduza: 1, kiklop: 1, hidra: 1 }) { const o = []; for (const t in n) for (let i = 0; i < n[t]; i++) { const r = buildMonster(t); (stash[t] ||= []).push(r); o.push(r.root); } return o; }
export const makeMonster = t => stash[t]?.pop() || buildMonster(t);
