import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { THREE, G, clamp, damp } from './core.js';
import { geo, raw, tex, NOISETEX } from './assets.js';
// Živalski liki: skinnano telo (UAL2, CC0), kipane glave, kožuh v plasteh, vzorčenje gibov z navzkrižnim prelivom
const PI = Math.PI, S = .88, HS = .92; export const TIME = { value: 0 }; let tN = -1;
const C3 = c => new THREE.Color(c);

/* ---------- skupni kosi senčilnikov ---------- */
export const NOISE = `
uniform highp sampler3D tNz;
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn3(vec3 p){vec3 i=floor(p),f=p-i;return textureLod(tNz,(i+f*f*(3.-2.*f)+.5)/64.,0.).r;}`;
const PERT = `
vec3 pert(vec3 n,vec3 g,float fd){vec3 P=-dFdx(vViewPosition),Q=-dFdy(vViewPosition);vec2 dh=vec2(dot(g,dFdx(vR)),dot(g,dFdy(vR)));vec3 a=cross(Q,n),b=cross(n,P);float det=dot(P,a)*fd;return normalize(abs(det)*n-sign(det)*(dh.x*a+dh.y*b)+n*1e-12);}
vec3 gradN(vec3 p,float s){vec2 e=vec2(.35/s,0.);return vec3(vn3((p+e.xyy)*s)-vn3((p-e.xyy)*s),vn3((p+e.yxy)*s)-vn3((p-e.yxy)*s),vn3((p+e.yyx)*s)-vn3((p-e.yyx)*s));}`;
// dodatki v senčilnik: {koda pred main ali za posameznim kosom}
export function patch(m, key, u, vd, v, fd, f, extra) {
  const prev = extra; m.onBeforeCompile = (s, r) => {
    prev && prev(s, r); Object.assign(s.uniforms, u, { tNz: NOISETEX }); let V = s.vertexShader, F = s.fragmentShader; const put = (t, k, c) => { const q = `#include <${k}>`; if (!t.includes(q)) throw new Error('kos ' + k); return t.replace(q, q + '\n' + c); };
    V = put(V, 'common', vd); for (const k in v) V = put(V, k, v[k]); F = put(F, 'common', fd); for (const k in f) F = put(F, k, f[k]); s.vertexShader = V; s.fragmentShader = F;
  }; m.customProgramCacheKey = () => key; return m;
}
export const mkFx = (col = '#ff5a2b') => ({ uDis: { value: 0 }, uFl: { value: 0 }, uDC: { value: C3(col) }, uT: TIME });
const FXD = `uniform float uDis,uFl,uT;uniform vec3 uDC;` + NOISE;
const FXC = s => `float dN=1.;if(uDis>0.){dN=vn3(vR*${s})*.72+vn3(vR*${s}*2.9)*.28;if(dN<uDis*1.02)discard;}`;
const FXE = `if(uDis>0.)totalEmissiveRadiance+=uDC*smoothstep(.09,0.,dN-uDis*1.02)*7.;totalEmissiveRadiance+=uFl*vec3(1.6,1.1,1.1);`;
// obstoječ material (npr. iz Kita) dobi utrip ob zadetku in razpad ob smrti
const wrapped = new Map();
export function fxMat(m, fx, sc = '9.') {
  let q = fx.cache ||= new Map(); if (q.has(m)) return q.get(m); const c = m.clone(), basic = !!m.isMeshBasicMaterial, k0 = m.customProgramCacheKey ? m.customProgramCacheKey() : '', own = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') ? m.onBeforeCompile : null; let id = wrapped.get(k0); if (!id) wrapped.set(k0, id = 'fx' + wrapped.size);
  patch(c, id + sc + basic, fx.u, 'varying vec3 vR;', { begin_vertex: 'vR=position;' }, 'varying vec3 vR;' + FXD, basic ? { color_fragment: FXC(sc) + `diffuseColor.rgb+=uFl*vec3(1.6,1.1,1.1);if(uDis>0.)diffuseColor.rgb+=uDC*smoothstep(.09,0.,dN-uDis*1.02)*7.;` } : { color_fragment: FXC(sc), emissivemap_fragment: FXE }, own); q.set(m, c); return c;
}

/* ---------- telo ---------- */
const BODYF = `
uniform float uCuff,uBulk,uBare,uTrim;
float sq(float t){return pow(abs(sin(t*37.)),.42);}
float bnd(float x,float a,float b,float w){return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x));}
float armM(vec3 p){return smoothstep(.17,.24,abs(p.x))*step(1.15,p.y);}
float jac(vec3 p,float a){return smoothstep(.878,.892,p.y)*(1.-smoothstep(uCuff-.004,uCuff+.004,abs(p.x)))*(1.-smoothstep(1.505,1.52,p.y)*(1.-a)*(1.-smoothstep(.085,.09,abs(p.x))));}
float trm(vec3 p,float a){return uTrim*max(max(bnd(p.y,.878,.925,.005)*(1.-a),bnd(abs(p.x),uCuff-.045,uCuff,.005)*a),bnd(p.y,.285,.335,.006));}
float cloD(vec3 p){if(uBare>.5)return 0.;float ax=abs(p.x),a=armM(p),j=jac(p,a);
 float d=j*mix(.022+.017*sq(p.y),.013+.014*sq(ax),a);d+=j*(1.-a)*.03*(1.-smoothstep(.9,1.03,p.y));d+=j*(1.-a)*uBulk*exp(-pow((p.y-1.08)/.16,2.))*.8;d+=j*a*uBulk*.18;
 float leg=1.-smoothstep(.878,.892,p.y);d+=leg*step(.3,p.y)*(.026*smoothstep(.3,.42,p.y)*(1.-smoothstep(.8,.89,p.y)*.4)+.007*sin(p.y*47.+p.x*20.)+uBulk*.3);d+=leg*step(p.y,.3)*(.026+.010*(1.-smoothstep(.03,.045,p.y)));return max(d,trm(p,a)*(.040+.03*(1.-a)*step(.6,p.y))+uBulk*trm(p,a)*.3);}
float furB(vec3 p,float a){return uBare>.5?1.:max(a*smoothstep(uCuff-.002,uCuff+.004,abs(p.x)),(1.-a)*smoothstep(1.505,1.515,p.y)*(1.-smoothstep(.085,.09,abs(p.x))));}`;
const SHV = (len, dir) => `float shL=(float(gl_InstanceID)+1.)/uN;vL=shL;transformed+=(normal+${dir}*shL*.55)*${len}*shL;`;
const SHF = `float fr=uFq;vec3 fc=vR*fr+vec3(0.,vL*vL*1.3,vL*.7);vec3 fi=floor(fc);float fh=h13(fi)*.75+.25*vn3(vR*34.);float fd=length(fract(fc)-.5);if(vL>.12&&(vL>fh*1.12||fd>.86*(1.-vL*.62)))discard;diffuseColor.rgb*=mix(.42,1.22,vL)*(.82+.36*h13(fi+7.));`;
const base = o => new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0, ...o });
function bodyMat(U, shell) {
  const m = base({ side: THREE.FrontSide });
  return patch(m, 'xb' + (shell ? 's' : ''), { ...U, tFn: { value: tex('fabric_n') } }, `varying vec3 vR,vRN;${shell ? 'varying float vL;uniform float uN,uFl2;' : ''}` + BODYF,
    { begin_vertex: `vR=position;vRN=normal;transformed+=normal*cloD(position);transformed.y+=.012;` + (shell ? SHV('(trm(position,armM(position))*.034+furB(position,armM(position))*uFl2)', 'vec3(0.,-1.,-.2)') : '') },
    `varying vec3 vR,vRN;${shell ? 'varying float vL;uniform float uFq;' : ''}uniform vec3 cFur,cBel,cJac,cPan,cBoo,cNeo,cTri;uniform sampler2D tFn;` + FXD + PERT + BODYF,
    {
      color_fragment: FXC('11.') + (shell ? `{float sm=max(trm(vR,armM(vR)),furB(vR,armM(vR)));if(sm<.5)discard;}` : '') + `
 float aM=armM(vR),ax=abs(vR.x),jM=jac(vR,aM),tM=trm(vR,aM),fM=furB(vR,aM),cR=.92,cM=0.;vec3 em=vec3(0.),gr=vec3(0.);
 vec3 fw=pow(abs(vRN),vec3(4.));fw/=fw.x+fw.y+fw.z;float nz=vn3(vR*26.);
 if(fM>.5){vec3 fcol=mix(cFur,cBel,uBare>.5?smoothstep(.02,.12,vR.z)*smoothstep(.95,1.05,vR.y)*(1.-smoothstep(.09,.15,ax))*.8:0.);diffuseColor.rgb=fcol*(.74+.45*nz);gr+=gradN(vR,150.)*.5;cR=.95;}
 else if(tM>.5){diffuseColor.rgb=cTri*(.8+.3*nz);gr+=gradN(vR,120.)*.6;}
 else{vec3 fs=vR*5.5;vec3 ta=texture2D(tFn,fs.zy).xyz,tb=texture2D(tFn,fs.xz).xyz,tc=texture2D(tFn,fs.xy).xyz;vec3 fg=-(vec3(0.,ta.y-.5,ta.x-.5)*fw.x+vec3(tb.x-.5,0.,tb.y-.5)*fw.y+vec3(tc.x-.5,tc.y-.5,0.)*fw.z)*2.;
  if(jM>.5){float t=mix(vR.y,ax,aM),e=.003,qh=sq(t),qd=(sq(t+e)-sq(t-e))/(2.*e)*.011;gr+=mix(vec3(0.,1.,0.),vec3(sign(vR.x),0.,0.),step(.5,aM))*qd*.75;gr+=fg*.35;gr+=gradN(vR,34.)*.22*(1.-qh*.6);diffuseColor.rgb=cJac*mix(.42,1.,smoothstep(0.,.55,qh))*(.86+.24*nz);cR=.46+.14*nz;
   float zip=(1.-aM)*step(0.,vR.z);float z0=1.-smoothstep(.0045,.006,ax);if(zip*step(ax,.017)>.5){diffuseColor.rgb=vec3(.02);cR=.35;cM=.7;gr.y+=sin(vR.y*900.)*.6;em+=cNeo*z0*1.7;}
   if(aM<.5&&ax>.088&&ax<.128&&vR.y>1.1){diffuseColor.rgb=vec3(.018,.02,.026);cR=.7;gr.x+=(ax>.108?1.:-1.)*.3;gr.y+=sin(vR.y*520.)*.25;}
   float ring=bnd(ax,.415,.424,.0015)*aM+bnd(vR.y,1.262,1.271,.0015)*(1.-aM)*step(.128,ax);em+=cNeo*ring*2.4;}
  else if(vR.y>.3){diffuseColor.rgb=cPan*(.75+.35*nz);gr+=fg*.6;float w=vR.y*47.+vR.x*20.;gr.y+=cos(w)*.22;gr+=gradN(vR,20.)*.35;float sm=abs(vR.z+.01);diffuseColor.rgb*=.6+.4*smoothstep(.001,.004,sm);cR=.88;float kn=bnd(vR.y,.47,.60,.004)*step(.03,vR.z);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02,.022,.03),kn);cR=mix(cR,.45,kn);gr.y+=kn*sin(vR.y*190.)*.3;}
  else{diffuseColor.rgb=cBoo*(.8+.3*nz);cR=.36+.2*nz;gr+=gradN(vR,60.)*.16;float so=1.-smoothstep(.036,.04,vR.y);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012),so);cR=mix(cR,.8,so);em+=cNeo*bnd(vR.y,.041,.050,.0015)*1.9;float la=step(.05,vR.z)*bnd(vR.y,.075,.26,.004)*(1.-smoothstep(.02,.03,abs(ax-.089)));gr.y+=la*sin(vR.y*300.)*.8;diffuseColor.rgb*=1.+la*.8*step(.3,sin(vR.y*300.));}}
 ` + (shell ? SHF : ''),
      roughnessmap_fragment: 'roughnessFactor=cR;', metalnessmap_fragment: 'metalnessFactor=cM;', normal_fragment_maps: shell ? '' : 'normal=pert(normal,gr,faceDirection);',
      emissivemap_fragment: `totalEmissiveRadiance+=em;{float rm=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);totalEmissiveRadiance+=diffuseColor.rgb*rm*(fM>.5?.10:.03);}` + FXE,
    });
}
/* ---------- glava in rep ---------- */
export function headMat(U, shell, tail) {
  const m = base({});
  return patch(m, 'xh' + (shell ? 's' : '') + (tail ? 't' : ''), U, `attribute vec4 role;attribute vec2 fa;varying vec3 vR,vRN;varying vec4 vRo;varying vec2 vFa;uniform float uT,uPh,uSw,uFl2;uniform vec3 uEy;${shell ? 'varying float vL;uniform float uN;' : ''}`,
    { begin_vertex: `vR=position;vRN=normal;vRo=role;vFa=fa;` + (tail ? `{float tz=-position.z;transformed.x+=sin(uT*3.1+uPh-tz*5.)*tz*tz*uSw;}` : '') + (shell ? `float ln=fa.x*uFl2;` + (tail ? '' : `ln*=smoothstep(.05,.125,distance(vec3(abs(position.x),position.y,position.z),uEy));ln*=mix(1.,.55,smoothstep(.1,.24,position.z));`) + SHV('ln', tail ? 'vec3(0.,-.5,-.6)' : 'vec3(0.,-.55,-.75)') : '') },
    `varying vec3 vR,vRN;varying vec4 vRo;varying vec2 vFa;uniform vec3 cFur,cBel,cMas,cNos,cHor,uEy,cNeo;uniform float uSkin;${shell ? 'varying float vL;uniform float uFq;' : ''}` + FXD + PERT,
    {
      color_fragment: FXC('13.') + (shell ? 'if(vFa.x<.08)discard;' : '') + `
 float nz=vn3(vR*28.),n2=vn3(vR*9.),cR=.93;vec3 gr=vec3(0.);float hr=vRo.w,ns=vRo.z;
 vec4 ro=smoothstep(.36,.64,vRo+(nz-.5)*.22);vec3 c=mix(cFur*(.72+.5*n2),cBel*(.85+.2*nz),ro.x);c=mix(c,cMas*(.8+.4*nz),ro.y);
 float fur=1.-max(ro.z,ro.w);fur*=1.-uSkin;c=mix(c,cNos,ro.z);c=mix(c,cHor*(.8+.35*vn3(vR*vec3(60.,18.,60.))),ro.w);
 ${tail ? '' : `float ed=distance(vec3(abs(vR.x),vR.y,vR.z),uEy);c*=mix(.16,1.,smoothstep(.054,.078,ed));`}
 c*=mix(.35,1.,vFa.y);c*=mix(1.,.82+.36*vn3(vec3(vR.x*170.,vR.y*170.,vR.z*46.)),fur);gr+=gradN(vR*vec3(1.,1.,.4),130.)*.5*fur+gradN(vR,55.)*.12*(1.-fur)+gradN(vR,90.)*.22*uSkin;
 cR=mix(cR,.52,uSkin);cR=mix(cR,.16,ro.z);cR=mix(cR,.36,ro.w);diffuseColor.rgb=c;` + (shell ? 'if(max(vRo.z,vRo.w)>.4)discard;' + SHF : ''),
      roughnessmap_fragment: 'roughnessFactor=cR;', normal_fragment_maps: shell ? '' : 'normal=pert(normal,gr,faceDirection);',
      emissivemap_fragment: `{float rm=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);totalEmissiveRadiance+=diffuseColor.rgb*rm*(.09+uSkin*.12);}` + FXE,
    });
}
/* ---------- oči ---------- */
export function eyeMat(U, cyb) {
  return patch(new THREE.MeshStandardMaterial({ roughness: .04, userData: { far: cyb ? { c: '#' + U.cNeo.value.getHexString(), g: 1.3 } : { c: '#' + U.cIri.value.clone().multiplyScalar(.6).getHexString(), r: .1 } } }), 'xe' + (cyb ? 'c' : ''), U, 'varying vec3 vR;', { begin_vertex: 'vR=normalize(position);' }, `varying vec3 vR;uniform vec3 cIri,cLid,cNeo;uniform float uSl,uPh;float bmp(float x,float c,float w){return exp(-pow((x-c)/w,2.));}` + FXD, {
    color_fragment: `float dN=1.;vec3 d=normalize(vR);float r=acos(clamp(d.z,-1.,1.)),an=atan(d.y,d.x);vec3 em=vec3(0.);float cR=.04;` + (cyb ? `
 diffuseColor.rgb=vec3(.012,.014,.02);float w=.03+fwidth(r);
 float ri=smoothstep(w,0.,abs(r-.60))*step(.25,fract(an*.9549+uT*.35))+smoothstep(w,0.,abs(r-.84))*step(.5,fract(an*2.8648-uT*.2))*.6,co=smoothstep(.32,.2,r),sc=.75+.25*sin(uT*7.+uPh);
 em=cNeo*(ri*1.6+co*3.2*sc+exp(-r*3.)*.35)+vec3(1.)*smoothstep(.12,.05,r)*1.2;` : `
 float fib=.72+.5*vn3(vec3(an*9.,r*5.,uPh)),pr=length(vec2(d.x*mix(1.,2.3,uSl),d.y*mix(1.,.72,uSl)));
 vec3 ir=cIri*fib*mix(1.35,.5,smoothstep(.3,1.,r));ir+=cIri*smoothstep(.1,-.6,d.y)*.35;vec3 sc=vec3(.72,.7,.68)*mix(1.,.45,smoothstep(1.05,1.4,r));diffuseColor.rgb=mix(ir,sc,smoothstep(1.0,1.05,r));diffuseColor.rgb*=1.-.85*bmp(r,1.0,.09);diffuseColor.rgb*=smoothstep(.42,.48,pr);
 em=vec3(smoothstep(.17,.11,distance(d.xy,vec2(.24,.3)))+.45*smoothstep(.09,.05,distance(d.xy,vec2(-.22,-.24))))*.9;
 float lid=pow(max(0.,sin(uT*.9+uPh*3.)*sin(uT*.37+uPh)),40.);if(d.y>mix(.66,-.75,lid)-abs(d.x)*.15){diffuseColor.rgb=cLid*.5;cR=.8;em*=0.;}`),
    roughnessmap_fragment: 'roughnessFactor=cR;', emissivemap_fragment: 'if(uDis>.45)discard;totalEmissiveRadiance+=em;' + FXE,
  });
}

/* ---------- geometrija: LOD z združevanjem v celice, podmnožice, plasti ---------- */
export const withIdx = (g, i) => { const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(new THREE.BufferAttribute(i, 1)); q.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 2.2); return q; };
export function cluster(g, cell, tag) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, ix = g.index.array, m = new Map(), rep = new Uint32Array(p.length / 3);
  for (let i = 0; i < rep.length; i++) { const j = i * 3, k = `${Math.round(p[j] / cell)},${Math.round(p[j + 1] / cell)},${Math.round(p[j + 2] / cell)},${n[j] > 0 | 0}${n[j + 1] > 0 | 0}${n[j + 2] > 0 | 0}${tag ? tag(i) : ''}`; let r = m.get(k); if (r === undefined) m.set(k, r = i); rep[i] = r; }
  const o = []; for (let i = 0; i < ix.length; i += 3) { const a = rep[ix[i]], b = rep[ix[i + 1]], c = rep[ix[i + 2]]; if (a !== b && b !== c && a !== c) o.push(a, b, c); } return new Uint32Array(o);
}
const GC = new Map(); export const once = (k, f) => { let q = GC.get(k); if (!q) GC.set(k, q = f()); return q; };
export const NSH = 13;
const shells = (g, idx) => { const q = new THREE.InstancedBufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(new THREE.BufferAttribute(idx, 1)); q.instanceCount = NSH; q.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 2.2); return q; };
export const headGeo = n => once(n, () => { const g = geo(n), k = n === 'h_hyd' ? .09 : .024; return { hi: withIdx(g, g.index.array), lo: withIdx(g, cluster(g, k * 1.35)), sh: shells(g, cluster(g, k * .72)) }; });
const cutLow = (g, y) => { const p = g.attributes.position.array, i = g.index.array, o = []; for (let k = 0; k < i.length; k += 3) if (p[i[k] * 3 + 1] > y && p[i[k + 1] * 3 + 1] > y && p[i[k + 2] * 3 + 1] > y) o.push(i[k], i[k + 1], i[k + 2]); return new Uint32Array(o); };
export const bodyGeo = (n, cuff, nl) => once(n + cuff + (nl ? 'n' : ''), () => {
  const g = geo(n), p = g.attributes.position.array, ix = nl ? cutLow(g, .9) : g.index.array, lo = nl ? ix : cluster(g, .034), f = i => { const x = Math.abs(p[i * 3]), y = p[i * 3 + 1], a = x > .2 && y > 1.15; return a ? x > cuff - .07 : y > 1.48 || y > .855 && y < .945 || y > .265 && y < .355; }, o = [];
  for (let i = 0; i < ix.length; i += 3) if (f(ix[i]) || f(ix[i + 1]) || f(ix[i + 2])) o.push(ix[i], ix[i + 1], ix[i + 2]);
  return { hi: withIdx(g, ix), lo: withIdx(g, lo), sh: shells(g, new Uint32Array(o)), shA: shells(g, cluster(g, .022)) };
});

/* ---------- gibi ---------- */
let CL = null;
const clipData = () => CL ||= (() => { const r = raw('clips'), b = raw('body_m').x.bones, id = Object.fromEntries(b.map((q, i) => [q[0], i])), up = b.map((q, i) => { for (let k = i; k >= 0; k = b[k][1]) { if (k === id.spine_02) return 1; if (k === id.spine_01) return .5; } return 0; }); return { q: r.atr.q.a, pel: r.atr.pel.a, c: r.x.clips, n: b.length, id, up, par: b.map(q => q[1]) }; })();
export function sample(D, name, t, loop, out, pp) {
  const [s, n, dur] = D.c[name], N = D.n * 4; let f = loop ? (t / dur - Math.floor(t / dur)) * (n - 1) : clamp(t / dur, 0, 1) * (n - 1); const a = Math.min(n - 2, f | 0), u = f - a, A = (s + a) * N, B = A + N, q = D.q;
  for (let i = 0; i < N; i += 4) { let d = 0; for (let k = 0; k < 4; k++) d += q[A + i + k] * q[B + i + k]; const v = d < 0 ? -u : u, w = 1 - u, x = q[A + i] * w + q[B + i] * v, y = q[A + i + 1] * w + q[B + i + 1] * v, z = q[A + i + 2] * w + q[B + i + 2] * v, e = q[A + i + 3] * w + q[B + i + 3] * v, l = 1 / Math.sqrt(x * x + y * y + z * z + e * e || 1); out[i] = x * l; out[i + 1] = y * l; out[i + 2] = z * l; out[i + 3] = e * l; }
  const P = (s + a) * 3; for (let k = 0; k < 3; k++) pp[k] = D.pel[P + k] * (1 - u) + D.pel[P + 3 + k] * u;
}
function mixQ(out, a, b, i, u) { let d = a[i] * b[i] + a[i + 1] * b[i + 1] + a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3]; const v = d < 0 ? -u : u, w = 1 - u, x = a[i] * w + b[i] * v, y = a[i + 1] * w + b[i + 1] * v, z = a[i + 2] * w + b[i + 2] * v, e = a[i + 3] * w + b[i + 3] * v, l = 1 / Math.sqrt(x * x + y * y + z * z + e * e || 1); out[i] = x * l; out[i + 1] = y * l; out[i + 2] = z * l; out[i + 3] = e * l; }
export class Anim {
  constructor(D, bones, pel) { const n = D.n * 4; Object.assign(this, { D, bones, pel, cur: new Float32Array(n), from: new Float32Array(n), tmp: new Float32Array(n), pc: [0, 0, 0], pf: [0, 0, 0], pt: [0, 0, 0], clip: null, t: 0, fade: 1, fk: 8, ov: null, w: 0, first: true }); }
  play(name, { fade = .16, t = null, loop = true, sync = false } = {}) { if (this.clip === name) return; const o = this.clip && this.D.c[this.clip], ph = sync && o ? this.t / o[2] : null; this.from.set(this.cur); for (let k = 0; k < 3; k++) this.pf[k] = this.pc[k]; this.fade = this.first ? 1 : 0; this.first = false; this.fk = 1 / fade; this.clip = name; this.loop = loop; this.t = t ?? (ph !== null ? (ph % 1) * this.D.c[name][2] : 0); }
  // zgornja plast: napad, met, ciljanje; full = delež spodnjega dela telesa
  over(name, { t = 0, end = null, rate = 1, hold = false, full = 0, up = 14, down = 7 } = {}) { this.ov = { name, t, end: end ?? this.D.c[name][2], rate, hold, full, up, down }; }
  step(dt, rate = 1) {
    const { D, cur, tmp } = this; this.t += dt * rate; sample(D, this.clip, this.t, this.loop, cur, this.pc);
    if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt * this.fk); const f = this.fade, u = f * f * (3 - 2 * f); for (let i = 0; i < cur.length; i += 4) mixQ(cur, this.from, cur, i, u); for (let k = 0; k < 3; k++) this.pc[k] = this.pf[k] * (1 - u) + this.pc[k] * u; }
    let out = cur, pel = this.pc; const o = this.ov; if (o) {
      o.t += dt * o.rate; const act = o.hold || o.t < o.end; this.w = clamp(this.w + dt * (act ? o.up : -o.down), 0, 1); if (!act && this.w <= 0) this.ov = null;
      sample(D, o.name, Math.min(o.t, o.hold ? 1e9 : D.c[o.name][2]), !!o.hold, tmp, this.pt); const u = this.w * this.w * (3 - 2 * this.w); this.lf = o.full; for (let j = 0, i = 0; j < D.n; j++, i += 4) mixQ(tmp, cur, tmp, i, u * Math.max(D.up[j], o.full)); for (let k = 0; k < 3; k++) this.pt[k] = this.pc[k] * (1 - u * o.full) + this.pt[k] * u * o.full; out = tmp; pel = this.pt;
    }
    for (let j = 0; j < D.n; j++) this.bones[j].quaternion.fromArray(out, j * 4); this.pel.position.fromArray(pel);
  }
}
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _m = new THREE.Matrix4(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
// zasuk kosti v prostoru modela (pred njo so že postavljeni starši)
const chain = (b, q) => { q.identity(); for (let o = b; o && o.isBone; o = o.parent) q.premultiply(o.quaternion); return q; };
export function rotM(b, r) { chain(b.parent, _q); b.quaternion.premultiply(_q).premultiply(r).premultiply(_q.invert()); }
export const rotAx = (b, ax, a) => rotM(b, _q3.setFromAxisAngle(ax, a));
export function pointB(b, child, dir, w = 1) { chain(b, _q2); _v.copy(child.position).applyQuaternion(_q2).normalize(); _q3.setFromUnitVectors(_v, dir); if (w < 1) _q3.slerp(_q.identity(), 1 - w); rotM(b, _q3); }
export { X, Y, Z };

export function skeleton(x) { const bones = x.bones.map(([n, , p, q]) => { const b = new THREE.Bone(); b.name = n; b.position.fromArray(p); b.quaternion.fromArray(q); return b; }); let top; x.bones.forEach((q, i) => q[1] < 0 ? top = bones[i] : bones[q[1]].add(bones[i])); const inv = x.bones.map((_, i) => new THREE.Matrix4().fromArray(x.ib, i * 16)); return { bones, top, inv, id: Object.fromEntries(x.bones.map((q, i) => [q[0], i])), sk: new THREE.Skeleton(bones, inv) }; }
const BS = () => new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.9);
export function skinned(g, m, s, shadow = true) { const o = new THREE.SkinnedMesh(g, m); g.boundingSphere ||= BS(); o.boundingSphere = BS(); o.boundingBox = new THREE.Box3(new THREE.Vector3(-2, -.5, -2), new THREE.Vector3(2, 3, 2)); o.bind(s.sk, new THREE.Matrix4()); o.castShadow = shadow; o.receiveShadow = true; return o; }
// pritrdilna točka: m = lega v prostoru modela v T-pozi
export function attach(s, bone, p, r = [0, 0, 0], sc = 1) { const g = new THREE.Group(), i = s.id[bone]; _m.compose(_v.set(...p), _q.setFromEuler(new THREE.Euler(...r)), _v2.setScalar(sc)); _m.premultiply(s.inv[i]); _m.decompose(g.position, g.quaternion, g.scale); s.bones[i].add(g); return g; }

/* ---------- celoten lik ---------- */
const u = v => ({ value: v });
export const EYES = { v: [.108, .052, .182], r: .055 };
// o: {body, fur, belly, mask, nose, horn, iris, jacket, pants, boot, neon, trim, bare, bulk, head, hs, tail, scale, eyes:[...]|null, skin, furLen}
export function makeChar(o) {
  const root = new THREE.Group(), piv = new THREE.Group(), inn = new THREE.Group(); piv.position.y = .9; inn.position.y = -.9; root.add(piv); piv.add(inn); inn.scale.setScalar(S);
  const bn = o.body || 'body_m', gx = geo(bn).userData.x, s = skeleton(gx), wr = bn === 'body_m' ? .739 : .645, cuff = +(wr - .065).toFixed(3), D = clipData(), fx = { u: mkFx(o.neon) };
  const E = o.eye || EYES, U = { ...fx.u, uCuff: u(cuff), uBulk: u(o.bulk || 0), uBare: u(o.bare ? 1 : 0), uTrim: u(o.bare || o.trim === false ? 0 : 1), cFur: u(C3(o.limb || o.fur)), cBel: u(C3(o.belly)), cJac: u(C3(o.jacket || '#a5162f')), cPan: u(C3(o.pants || '#1b1e2b')), cBoo: u(C3(o.boot || '#1d1a1c')), cNeo: u(C3(o.neon)), cTri: u(C3(o.trimc || '#efe9dd')), uN: u(NSH), uFq: u(o.fq || 260), uFl2: u((o.furLen ?? 1) * .02) };
  const H = { ...fx.u, cFur: u(C3(o.fur)), cBel: u(C3(o.belly)), cMas: u(C3(o.mask || o.fur)), cNos: u(C3(o.nose || '#0d0b10')), cHor: u(C3(o.horn || '#ffab2e')), cNeo: U.cNeo, uEy: u(new THREE.Vector3(...E.v)), uSkin: u(o.skin ? 1 : 0), uN: U.uN, uFq: u(o.fqh || 290), uFl2: u((o.furLen ?? 1) * .034), uPh: u(Math.random() * 6), uSw: u(.6), cIri: u(C3(o.iris || '#d98a1e')), cLid: u(C3(o.lid || o.mask || o.fur)), uSl: u(o.slit ? 1 : 0) };
  const r = { root, piv, inn, s, U, H, fx, bn, wr, cuff, atk: 0, combo: 0, ph: 0, lod: 0, near: [], swap: [], an: new Anim(D, s.bones, s.bones[s.id.pelvis]), D, acc: Math.random() * .03, skip: 0, last: 0 };
  inn.add(s.top); const bg = bodyGeo(bn, cuff, o.noLegs), body = skinned(bg.hi, bodyMat(U, false), s); inn.add(body); r.body = body; r.swap.push([body, bg.hi, bg.lo]);
  if (o.furLen !== 0) { const sh = skinned(o.bare ? bg.shA : bg.sh, bodyMat(U, true), s, false); sh.layers.set(1); inn.add(sh); r.near.push(sh); }
  const k = 1 / S; r.torso = attach(s, 'spine_03', [0, .78 * k, 0], [0, 0, 0], k); r.hips = attach(s, 'pelvis', [0, 0, 0], [0, 0, 0], 1);
  r.head = attach(s, 'Head', [0, 1.569 + (o.headY ?? .155), .03 + (o.headZ || 0)], [0, 0, 0], k * (o.hs || HS));
  const ax = bn === 'body_m' ? .466 : .373; r.foreR = attach(s, 'lowerarm_r', [-ax, 1.441, -.068], [0, 0, -PI / 2], k); r.foreL = attach(s, 'lowerarm_l', [ax, 1.441, -.068], [0, 0, PI / 2], k); r.handR = attach(s, 'hand_r', [-wr - .085, 1.425, -.055], [0, 0, -PI / 2], k); r.handL = attach(s, 'hand_l', [wr + .085, 1.425, -.055], [0, 0, PI / 2], k);
  if (o.head) { const hg = headGeo(o.head), m = new THREE.Mesh(hg.hi, headMat(H, false, false)); m.castShadow = m.receiveShadow = true; r.head.add(m); r.headMesh = m; r.swap.push([m, hg.hi, hg.lo]); if (o.furLen !== 0) { const sh = new THREE.Mesh(hg.sh, headMat(H, true, false)); sh.layers.set(1); r.head.add(sh); r.near.push(sh); } }
  if (o.eyes !== null) for (const [x, cyb] of [[1, o.cyb === 2], [-1, o.cyb !== 0]]) { const e = new THREE.Mesh(once('eye', () => new THREE.SphereGeometry(1, 28, 20)), eyeMat(H, cyb)); e.position.set(E.v[0] * x, E.v[1], E.v[2]); e.scale.setScalar(E.r); e.rotation.set(-.03, x * (E.out ?? .06), 0); r.head.add(e); (r.eyes ||= []).push(e); }
  if (o.tail) { const hg = headGeo(o.tail), t = r.tail = attach(s, 'pelvis', [0, 1.0, -.13 - (o.bulk || 0) * .3], [0, 0, 0], k * (o.tailS || 1)), m = new THREE.Mesh(hg.hi, headMat({ ...H, uFl2: u((o.furLen ?? 1) * (o.tail === 't_thin' ? .022 : .06)) }, false, true)); m.castShadow = true; t.add(m); r.swap.push([m, hg.hi, hg.lo]); const sh = new THREE.Mesh(hg.sh, headMat({ ...H, uFl2: u((o.furLen ?? 1) * (o.tail === 't_thin' ? .022 : .06)), uFq: u(170) }, true, true)); sh.layers.set(1); t.add(sh); r.near.push(sh); r.tq = t.quaternion.clone(); }
  if (o.scale) root.scale.setScalar(o.scale); r.sc = o.scale || 1; return r;
}
const wp = new THREE.Vector3();
// oddaljenost od kamere → število podrobnosti; vrne false, ko gibov ni treba računati
// na daljavo se izris ne sprehaja po kosteh brez vidnih mrež (matrike se računajo naprej, glej post.js)
const needed = (o, ds) => { if (o.isMesh) return !ds.has(o); if (o.userData.live || o.userData.joint) return true; let n = !o.isBone && !o.children.length; for (const c of o.children) if (needed(c, ds)) n = true; if (o.isBone) o.visible = n; return n; };
export function lodOf(r, dt) {
  if (tN !== G.t) { tN = G.t; TIME.value = G.t; } const c = G.camera; let d = 0; if (c) { c.getWorldPosition ? wp.setFromMatrixPosition(c.matrixWorld) : 0; d = wp.distanceTo(r.root.position) / (r.sc || 1); } if (r.close) d = 0;
  if (r.vis !== (r.vis = d < 120)) (r.piv || r.root).visible = r.vis; const L = d > 30 ? 2 : d > 11 ? 1 : 0, q = G.q ?? 2, sh = q > 0 && d < (q > 1 ? 9 : 5); if (L !== r.lod) { r.lod = L; if (r.det) for (const m of r.det) m.visible = !L; if (r.farM) { r.farM.visible = L > 0; const b = r.s.bones[0], ds = r.dset ||= new Set(r.det); if (L) needed(b, ds); else b.traverse(o => { if (o.isBone) o.visible = true; }); } for (const [m, hi, lo] of r.swap) m.geometry = L ? lo : hi; } if (sh !== r.shOn) { r.shOn = sh; for (const m of r.near) m.visible = sh; }
  const cs = d < 38; if (cs !== r.cs) { r.cs = cs; r.root.traverse(m => { if (m.isMesh) { m.userData.cs ??= m.castShadow; m.castShadow = cs && m.userData.cs; } }); }
  r.acc += dt; if (d > 120 && r.done) return 0; const e = c?.matrixWorld.elements, back = c && !r.close && d > 14 && (r.root.position.x - wp.x) * -e[8] + (r.root.position.y - wp.y) * -e[9] + (r.root.position.z - wp.z) * -e[10] < 0; if (r.done && (L === 2 || back) && r.acc < (d > 70 || back ? .09 : .045)) return 0; const a = r.acc; r.acc = 0; r.done = 1; return a;
}

/* ---------- zliti dodatki: barva, hrapavost, kovinskost in sij v ogliščih, en material za vse (en klic za izris) ---------- */
const TRF = 'attribute vec3 tc;attribute vec4 tm;varying vec3 vR,vTc;varying vec4 vTm;';
// uPa = lak avta (vloga 1), uNe = neon (vloga .5)
export const trimMat = (U, col, neon) => patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), 'xtrim', { ...U, uPa: { value: C3(col || '#fff') }, uNe: { value: C3(neon || '#fff') } }, TRF, { begin_vertex: 'vR=position;vTc=tc*tc;vTm=tm;' }, 'varying vec3 vR,vTc;varying vec4 vTm;uniform vec3 uPa,uNe;' + FXD, {
  color_fragment: FXC('9.') + 'diffuseColor.rgb=vTm.w>.75?uPa:vTm.w>.25?uNe:vTc;vec3 tEm=diffuseColor.rgb*vTm.z*8.;if(vTm.z>.01)diffuseColor.rgb=vec3(0.);', roughnessmap_fragment: 'roughnessFactor=vTm.x;', metalnessmap_fragment: 'metalnessFactor=vTm.y;', emissivemap_fragment: 'totalEmissiveRadiance+=tEm;' + FXE });
const info = m => { const f = m.userData.far; if (f) return { c: C3(f.c), r: f.r ?? .9, m: f.m ?? 0, g: f.g || 0, w: f.w || 0 }; const k = m.isMeshBasicMaterial ? Math.max(.01, m.color.r, m.color.g, m.color.b) : 1; return { c: m.color.clone().multiplyScalar(1 / Math.max(1, k)), r: m.roughness ?? 1, m: m.metalness ?? 0, g: m.isMeshBasicMaterial ? Math.max(1, k) : 0, w: m.userData.neon ? .5 : 0 }; };
const nm3 = new THREE.Matrix3(), nv = new THREE.Vector3();
// l: [mreža, matrika, kost]; cell > 0 poenostavi oglišča
export function trimGeo(l, skin, cell = 0) {
  let N = 0, I = 0; for (const [m] of l) { const g = m.geometry; N += g.attributes.position.count; I += g.index ? g.index.count : g.attributes.position.count; }
  const P = new Float32Array(N * 3), Q = new Float32Array(N * 3), T = new Uint8Array(N * 3), M = new Uint8Array(N * 4), X = new Uint32Array(I), B = skin && new Uint16Array(N * 4), W = skin && new Uint8Array(N * 4); let o = 0, x = 0;
  for (const [m, w, b] of l) { const g = m.geometry, p = g.attributes.position, n = g.attributes.normal, a = m.material.vertexColors && g.attributes.color, f = info(m.material), t = ['r', 'g', 'b'].map(k => Math.sqrt(Math.min(1, f.c[k])) * 255); nm3.getNormalMatrix(w); const flip = w.determinant() < 0;
    for (let i = 0; i < p.count; i++) { const j = o + i; nv.fromBufferAttribute(p, i).applyMatrix4(w).toArray(P, j * 3); nv.fromBufferAttribute(n, i).applyMatrix3(nm3).normalize().toArray(Q, j * 3); T[j * 3] = a ? t[0] * Math.sqrt(a.getX(i)) : t[0]; T[j * 3 + 1] = a ? t[1] * Math.sqrt(a.getY(i)) : t[1]; T[j * 3 + 2] = a ? t[2] * Math.sqrt(a.getZ(i)) : t[2]; M[j * 4] = f.r * 255; M[j * 4 + 1] = f.m * 255; M[j * 4 + 2] = Math.min(255, f.g / 8 * 255); M[j * 4 + 3] = f.w * 255; if (g.attributes.tc) { T.set(g.attributes.tc.array.subarray(i * 3, i * 3 + 3), j * 3); M.set(g.attributes.tm.array.subarray(i * 4, i * 4 + 4), j * 4); } if (skin) { B[j * 4] = b; W[j * 4] = 255; } }
    const ix = g.index?.array, c = ix ? ix.length : p.count; for (let i = 0; i < c; i += 3) { const u = ix ? ix[i] : i, v = ix ? ix[i + 1] : i + 1, z = ix ? ix[i + 2] : i + 2; X[x++] = o + u; X[x++] = o + (flip ? z : v); X[x++] = o + (flip ? v : z); } o += p.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); g.setAttribute('tc', new THREE.BufferAttribute(T, 3, true)); g.setAttribute('tm', new THREE.BufferAttribute(M, 4, true)); if (skin) { g.setAttribute('skinIndex', new THREE.BufferAttribute(B, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true)); } g.setIndex(new THREE.BufferAttribute(X, 1)); if (cell) g.setIndex(new THREE.BufferAttribute(cluster(g, cell, i => ',' + T[i * 3] + ',' + T[i * 3 + 1] + ',' + T[i * 3 + 2] + ',' + M[i * 4] + ',' + M[i * 4 + 3] + (skin ? ',' + B[i * 4] : '')), 1));   // združuje le oglišča iste barve in kosti
  const ix = g.index.array, nw = new Int32Array(N).fill(-1); let n = 0; for (let i = 0; i < ix.length; i++) { const q = ix[i]; if (nw[q] < 0) nw[q] = n++; ix[i] = nw[q]; }   // vloge modela si delijo oglišča: neuporabljena ven
  for (const k in g.attributes) { const a = g.attributes[k], s = a.itemSize, q = new a.array.constructor(n * s); for (let i = 0; i < N; i++) if (nw[i] >= 0) for (let c = 0; c < s; c++) q[nw[i] * s + c] = a.array[i * s + c]; g.setAttribute(k, new THREE.BufferAttribute(q, s, a.normalized)); } return g;
}
const plain = m => m.isMesh && m.material.color && !m.isSkinnedMesh && !m.isInstancedMesh && m.layers.mask === 1 && !m.geometry.isInstancedBufferGeometry && !m.customDepthMaterial;
const gather = (g, ok, mat = new THREE.Matrix4(), out = []) => { for (const c of g.children) { if (c.isBone || c.userData.joint || c.userData.live) continue; c.updateMatrix(); const w = mat.clone().multiply(c.matrix); if (plain(c) && ok(c)) out.push([c, w]); gather(c, ok, w, out); } return out; };
// mirujoče dele skupine zlije v eno mrežo z materialom mt; ok(mreža) izbere dele, key = skupna geometrija istih skupin
export function trimBake(g, mt, { ok = () => true, key, keep = false, cell = 0 } = {}) {
  const l = gather(g, ok); if (!l.length) return null; const f = () => trimGeo(l, false, cell), o = new THREE.Mesh(key ? once('tr' + key, f) : f(), mt); o.castShadow = o.receiveShadow = true; g.add(o); if (!keep) for (const [m] of l) { while (m.children.length) m.parent.add(m.children[0]); m.parent.remove(m); } return o;
}
// lik na daljavo: vsi dodatki na kosteh v eni skinnani mreži; r.det so podrobnosti, ki jih nadomesti
export function farRig(r, par, U) {
  const no = new Set([...r.swap.map(q => q[0]), ...r.near]), l = [], inv = r.s.inv; r.s.bones.forEach((b, i) => { for (const c of b.children) { if (c.isBone || c.userData.joint || c.userData.live) continue; c.updateMatrix(); const w = inv[i].clone().invert().multiply(c.matrix); if (plain(c) && !no.has(c)) l.push([c, w, i]); for (const q of gather(c, m => !no.has(m), w)) l.push([q[0], q[1], i]); } });
  if (!l.length) return r; const o = r.farM = skinned(trimGeo(l, true, .012), trimMat(U), r.s); o.visible = false; par.add(o); r.det = l.map(q => q[0]); return r;
}

/* ---------- pomožna telesa ---------- */
// cev s spremenljivim polmerom; k = amplituda gub, sq = sploščenost v smeri z
export function loft(pts, rad, n = 24, m = 12, k = 0, sq = 1) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal'), v = [], uv = [], ix = [], p = new THREE.Vector3(), t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), R = rad.length - 1; let ref = null;
  for (let i = 0; i <= n; i++) {
    const u = i / n; c.getPointAt(u, p); c.getTangentAt(u, t); if (!ref) { ref = Math.abs(t.z) < .8 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0); } b.crossVectors(t, ref).normalize(); a.crossVectors(b, t).normalize(); ref.copy(a);
    const f = u * R, q = Math.min(R - 1, f | 0), r0 = rad[q] + (rad[q + 1] - rad[q]) * (f - q);
    for (let j = 0; j <= m; j++) { const w = j / m * PI * 2, r = r0 * (1 + k * (Math.sin(w * 3 + u * 17) + Math.sin(w * 2 - u * 29)) * .5), x = Math.cos(w) * r, y = Math.sin(w) * r * sq; v.push(p.x + b.x * x + a.x * y, p.y + b.y * x + a.y * y, p.z + b.z * x + a.z * y); uv.push(u, j / m); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const q = i * (m + 1) + j; ix.push(q, q + m + 1, q + 1, q + 1, q + m + 1, q + m + 2); }
  for (const [o, s] of [[0, 1], [n * (m + 1), -1]]) { const e = v.length / 3, u = s > 0 ? 0 : 1; c.getPointAt(u, p); v.push(p.x, p.y, p.z); uv.push(u, 0); for (let j = 0; j < m; j++) s > 0 ? ix.push(e, o + j, o + j + 1) : ix.push(e, o + j + 1, o + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const N = g.attributes.normal; for (let i = 0; i <= n; i++) { const q = i * (m + 1), w = q + m; p.set(N.getX(q) + N.getX(w), N.getY(q) + N.getY(w), N.getZ(q) + N.getZ(w)).normalize(); N.setXYZ(q, p.x, p.y, p.z); N.setXYZ(w, p.x, p.y, p.z); } return g;
}
// puhasto telo iz poljubne geometrije (obrobe, cofi)
const FU = new Map();
export function furry(par, g, col, len, near, p = [0, 0, 0], r = [0, 0, 0]) {
  let q = FU.get(g); if (!q) { const n = g.attributes.position.count, h = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) h.setAttribute(k, g.attributes[k]); h.setAttribute('role', new THREE.BufferAttribute(new Uint8Array(n * 4), 4, true)); h.setAttribute('fa', new THREE.BufferAttribute(new Uint8Array(n * 2).fill(255), 2, true)); h.setIndex(g.index); const s = shells(h, h.index.array); s.boundingSphere = h.boundingSphere = null; FU.set(g, q = [h, s]); }
  const k = col + len, H = FU.get(k) || { ...mkFx(), cFur: u(C3(col)), cBel: u(C3(col)), cMas: u(C3(col)), cNos: u(C3(col)), cHor: u(C3(col)), cNeo: u(C3(col)), uEy: u(new THREE.Vector3(9, 9, 9)), uSkin: u(0), uN: u(NSH), uFq: u(200), uFl2: u(len), uPh: u(0), uSw: u(0) }; FU.set(k, H);
  const M = H.m ||= [headMat(H, false, false), headMat(H, true, false)], a = (M[0].userData.far = { c: col, r: .95 }, new THREE.Mesh(q[0], M[0])), b = new THREE.Mesh(q[1], M[1]); for (const o of [a, b]) { o.position.set(...p); o.rotation.set(...r); par.add(o); } a.castShadow = true; b.layers.set(1); near && near.push(b);
}

// gladke normale čez podvojena oglišča
export function smoothN(g) {
  const p = g.attributes.position, m = new Map(), n = p.count, id = new Uint32Array(n); for (let i = 0; i < n; i++) { const k = `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`; let q = m.get(k); if (q === undefined) m.set(k, q = m.size); id[i] = q; }
  const N = new Float32Array(m.size * 3), ix = g.index.array, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]).sub(a); c.fromBufferAttribute(p, ix[i + 2]).sub(a); b.cross(c); for (let k = 0; k < 3; k++) { const q = id[ix[i + k]] * 3; N[q] += b.x; N[q + 1] += b.y; N[q + 2] += b.z; } }
  const o = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a.fromArray(N, id[i] * 3).normalize().toArray(o, i * 3); } g.setAttribute('normal', new THREE.BufferAttribute(o, 3)); return g;
}

// roka za prvo osebo: prava podlaket iz istega telesa; x = -1 desna, 1 leva; kaže v -z, palec gor
export function fpArm(r, x) {
  const q = x < 0 ? 'r' : 'l', g = new THREE.Group(), t = new THREE.Group(), s = skeleton(geo(r.bn).userData.x), G2 = once('fp' + r.bn + x, () => { const b = geo(r.bn), p = b.attributes.position.array, i = b.index.array, o = [], c = []; for (let k = 0; k < i.length; k += 3) if (p[i[k] * 3] * x > r.wr - .36) { o.push(i[k], i[k + 1], i[k + 2]); if (p[i[k] * 3] * x > r.cuff - .07) c.push(i[k], i[k + 1], i[k + 2]); } const f = a => { const u = withIdx(b, new Uint32Array(a)); u.boundingSphere = null; return u; }, h = shells(b, new Uint32Array(c)); return [f(o), h]; });
  g.add(t); t.matrixAutoUpdate = false; t.matrix.set(0, S, 0, 0, 0, 0, S, 0, 0, 0, 0, 0, 0, 0, 0, 1); { const m = t.matrix.elements; m[0] = 0; m[1] = 0; m[2] = -x * S; m[4] = -x * S; m[5] = 0; m[6] = 0; m[8] = 0; m[9] = S; m[10] = 0; } t.matrix.multiply(new THREE.Matrix4().makeTranslation(-x * r.wr, -1.43, .055)); t.add(s.top);
  for (const [k, f] of [[false, G2[0]], [true, G2[1]]]) { const m = skinned(f, bodyMat(r.U, k), s, false); m.frustumCulled = false; m.receiveShadow = false; if (k) m.layers.set(1); t.add(m); }
  for (const [n, a] of [['index', 1.15], ['middle', 1.2], ['ring', 1.25], ['pinky', 1.3]]) for (let k = 1; k < 4; k++) { const b = s.bones[s.id[`${n}_0${k}_${q}`]]; if (b) rotAx(b, Z, -x * a); } for (const [k, a] of [[1, .35], [2, .5], [3, .5]]) { const b = s.bones[s.id[`thumb_0${k}_${q}`]]; if (b) { rotAx(b, Z, -x * a * .9); rotAx(b, Y, x * a * 1.1); } }
  const k = 1 / S, ax = r.bn === 'body_m' ? .466 : .373; return { g, fore: attach(s, 'lowerarm_' + q, [x * ax, 1.441, -.068], [0, 0, x * PI / 2], k), hand: attach(s, 'hand_' + q, [x * (r.wr + .085), 1.425, -.055], [0, 0, x * PI / 2], k) };
}

// združi mirujoče dele skupine po materialu (manj klicev za izris); userData.joint = gibljiv del, ostane ločen
const f32 = (t, n) => { if (t.array instanceof Float32Array && t.itemSize === n && !t.isInterleavedBufferAttribute) return t.array.slice(0, t.count * n); const o = new Float32Array(t.count * n); for (let i = 0; i < t.count; i++) for (let k = 0; k < n; k++) o[i * n + k] = t.getComponent(i, k); return o; };
const BC = new Map(), sm4 = new THREE.Matrix4();
export function bake(g, skip = new Set(), key) {
  const by = new Map(), go = (o, m) => { for (const c of o.children) { if (c.isBone || c.userData.joint || skip.has(c)) continue; c.updateMatrix(); const w = m.clone().multiply(c.matrix); if (c.isMesh && !c.isSkinnedMesh && c.layers.mask === 1 && !c.geometry.isInstancedBufferGeometry && !c.customDepthMaterial) { const k = c.material.uuid + c.renderOrder; if (!by.has(k)) by.set(k, []); by.get(k).push([c, w]); } go(c, w); } }; go(g, new THREE.Matrix4()); let n = 0;
  for (const l of by.values()) { n++; if (l.length < 2 || l.some(q => q[0].children.length)) continue; const f = () => mergeGeometries(l.map(([c, w]) => { const s = c.geometry, q = new THREE.BufferGeometry(), N = s.attributes.position.count, any = l.some(e => e[0].geometry.attributes.color); for (const a of ['position', 'normal']) q.setAttribute(a, new THREE.BufferAttribute(f32(s.attributes[a], 3), 3)); const u = s.attributes.uv; q.setAttribute('uv', new THREE.BufferAttribute(u ? f32(u, 2) : new Float32Array(N * 2), 2)); if (any) q.setAttribute('color', s.attributes.color); q.setIndex(s.index ? Array.from(s.index.array) : Array.from({ length: N }, (_, i) => i)); return q.applyMatrix4(w); })); let q; if (key) { const k = key + n; q = BC.get(k); if (!q) BC.set(k, q = f()); } else q = f();
    const c = l[0][0], o = new THREE.Mesh(q, c.material); o.castShadow = c.castShadow && !c.material.isMeshBasicMaterial; o.receiveShadow = c.receiveShadow; o.renderOrder = c.renderOrder; g.add(o); for (const [e] of l) e.parent.remove(e); }
  const pr = o => { for (const c of [...o.children]) { if (c.isBone || c.userData.joint || skip.has(c)) continue; pr(c); if (!c.isMesh && !c.children.length && c.userData.free) o.remove(c); } }; pr(g); return g;
}
export function bakeRig(r) { const k = new Set([...r.swap.map(q => q[0]), ...r.near, ...(r.eyes || [])]); for (const b of r.s.bones) for (const c of [...b.children]) if (!c.isBone) bake(c, k); return r; }
