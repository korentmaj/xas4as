// Materiali: triplanarne teksture, sneg na vodoravnih ploskvah, mokra cesta z odsevi, sobe za okni, veje, hologrami
import * as THREE from 'three';
import { tex, AVG } from './assets.js';
export const U = { t: { value: 0 }, wind: { value: 1 }, snow: { value: 1 }, wet: { value: 1 }, night: { value: 1 }, win: { value: 1 }, pow: { value: 1 } };
import { REFL } from './post.js';

/* ---- luči: prava zanka namesto sedmih razvitih kopij (hitrejše prevajanje), luč izven dosega se preskoči ---- */
{ const C = THREE.ShaderChunk, k = 'lights_fragment_begin', s = C[k], i = s.indexOf('#if ( NUM_POINT_LIGHTS > 0 )'), j = s.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )', i); if (i < 0 || j < 0) throw new Error('luči');
  C[k] = s.slice(0, i) + `#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) { PointLight pl = pointLights[ i ]; vec3 lv = pl.position - geometryPosition; if ( dot( lv, lv ) >= pl.distance * pl.distance ) continue;
		getPointLightInfo( pl, geometryPosition, directLight ); RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
#endif
` + s.slice(j).replace('RE_Direct( directLight', 'if ( directLight.visible ) RE_Direct( directLight'); }

/* ---- žaromet avta: širok snop z ravno jakostjo; tik pred lučjo 1/r presvetli vse, zato bližino priduši ---- */
{ const C = THREE.ShaderChunk, k = 'lights_pars_begin', a = 'getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay )'; if (!C[k].includes(a)) throw new Error('žaromet'); C[k] = C[k].replace(a, `( 1.0 / ( 1.0 / max( ${a}, 1e-6 ) + 33.0 ) ) * lightDistance * lightDistance / ( lightDistance * lightDistance + 20.0 )`); }

/* ---- okolje: ploskev in uv kocke izračunamo enkrat za obe stopnji hrapavosti (enaka slika, krajši senčilnik) ---- */
{ const C = THREE.ShaderChunk, k = 'cube_uv_reflection_fragment', s = C[k], i = s.indexOf('float getFace('), j = s.indexOf('#define cubeUV_r0'), m = s.indexOf('vec3 color0 ='), e = s.lastIndexOf('#endif'); if (i < 0 || j < 0 || m < 0) throw new Error('okolje');
  C[k] = s.slice(0, i) + `vec3 cuFace( vec3 d ) { vec3 a = abs( d ); if ( a.x > a.z && a.x > a.y ) return vec3( vec2( d.x > 0.0 ? d.z : - d.z, d.y ) / a.x, d.x > 0.0 ? 0.0 : 3.0 ); if ( a.z >= a.x && a.z > a.y ) return vec3( vec2( d.z > 0.0 ? - d.x : d.x, d.y ) / a.z, d.z > 0.0 ? 2.0 : 5.0 ); return vec3( vec2( - d.x, d.y > 0.0 ? - d.z : d.z ) / a.y, d.y > 0.0 ? 1.0 : 4.0 ); }
	vec3 cuTex( sampler2D envMap, vec3 f, float mipInt ) { float fi = max( cubeUV_minMipLevel - mipInt, 0.0 ), fs = exp2( max( mipInt, cubeUV_minMipLevel ) ), lo = step( 2.5, f.z ); highp vec2 uv = ( .5 * f.xy + .5 ) * ( fs - 2.0 ) + 1.0; uv += vec2( ( f.z - 3.0 * lo ) * fs + fi * 3.0 * cubeUV_minTileSize, lo * fs + 4.0 * ( exp2( CUBEUV_MAX_MIP ) - fs ) ); return textureLod( envMap, uv * vec2( CUBEUV_TEXEL_WIDTH, CUBEUV_TEXEL_HEIGHT ), 0.0 ).rgb; }
	vec3 bilinearCubeUV( sampler2D envMap, vec3 direction, float mipInt ) { return cuTex( envMap, cuFace( direction ), mipInt ); }
	` + s.slice(j, m) + `vec3 f = cuFace( sampleDir ); return vec4( mix( cuTex( envMap, f, mipInt ), cuTex( envMap, f, mipInt + 1.0 ), mipF ), 1.0 );
	}
` + s.slice(e); }

/* ---- sledi v snegu: ovita karta globine okoli igralca ---- */
const TN = 512, TW = 64, td = new Uint8Array(TN * TN); let tx = 0, tz = 0, dirty = 0, fadeRow = 0;
export const trailTex = new THREE.DataTexture(td, TN, TN, THREE.RedFormat); trailTex.wrapS = trailTex.wrapT = THREE.RepeatWrapping; trailTex.minFilter = trailTex.magFilter = THREE.LinearFilter; trailTex.needsUpdate = true;
const TR = { tTrail: { value: trailTex }, uTC: { value: new THREE.Vector2() } }, wrap = v => ((v % TN) + TN) % TN;
export function trail(x, z, r = .14, d = 1) {
  if (Math.abs(x - tx) > TW / 2 - 2 || Math.abs(z - tz) > TW / 2 - 2) return; const k = TN / TW, cx = x * k, cz = z * k, R = r * k, n = Math.ceil(R + 1.5);
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const X = Math.floor(cx) + i, Z = Math.floor(cz) + j, q = Math.hypot(X + .5 - cx, Z + .5 - cz), v = Math.max(0, Math.min(1, R + .6 - q)) * 235 * d, o = wrap(Z) * TN + wrap(X); if (v > td[o]) td[o] = v; } dirty = 1;
}
export function updateTrail(x, z) {
  const k = TN / TW, a = Math.floor(tx * k), b = Math.floor(x * k), c = Math.floor(tz * k), d = Math.floor(z * k);
  if (Math.abs(a - b) >= TN || Math.abs(c - d) >= TN) td.fill(0), dirty = 1;
  else { for (let i = Math.min(a, b); i < Math.max(a, b); i++) { const X = wrap(i + TN / 2); for (let j = 0; j < TN; j++) td[j * TN + X] = 0; dirty = 1; } for (let i = Math.min(c, d); i < Math.max(c, d); i++) { const Z = wrap(i + TN / 2); td.fill(0, Z * TN, Z * TN + TN); dirty = 1; } }
  tx = x; tz = z; TR.uTC.value.set(x, z); for (let q = 0; q < 4; q++) { fadeRow = (fadeRow + 1) % TN; const o = fadeRow * TN; for (let i = 0; i < TN; i++) if (td[o + i]) { td[o + i] -= 1; dirty = 1; } }
  if (dirty) { trailTex.needsUpdate = true; dirty = 0; }
}

const LIB = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vno(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return vno(p)*.55+vno(p*2.1+7.)*.3+vno(p*4.3+3.)*.15;}
uniform float uTime,uSnow,uWet;
varying vec3 vWP;
#ifdef TRI
varying vec3 vLP,vLN;uniform sampler2D tD,tN;uniform vec3 uAvg;uniform float uSc;
#endif
#if defined(SNOW)||defined(TERR)
uniform sampler2D tSD,tSN;
#endif
#ifdef TERR
uniform sampler2D tTrail;uniform vec2 uTC;
float trl(vec2 p){float f=smoothstep(31.,26.,max(abs(p.x-uTC.x),abs(p.y-uTC.y)));return f>0.?texture2D(tTrail,p/${TW}.).r*f:0.;}
#endif
vec3 gN;float gR,gSn;
vec3 pert(vec3 N,vec2 dx,vec2 dy,vec2 m){vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition),a=cross(q1,N),b=cross(N,q0);vec3 T=a*dx.x+b*dy.x,B=a*dx.y+b*dy.y;float d=max(dot(T,T),dot(B,B)),s=d==0.?0.:inversesqrt(d);return normalize(T*s*m.x+B*s*m.y+N*sqrt(max(.05,1.-dot(m,m))));}
vec3 w2v(vec3 n){return (viewMatrix*vec4(n,0.)).xyz;}
float spark(vec3 p){vec3 v=normalize(cameraPosition-p);vec2 g=floor(p.xz*26.),fp=fract(p.xz*26.)-.5;float a=h21(g),d=length(cameraPosition-p);vec3 r=normalize(vec3(h21(g+3.)-.5,.9,h21(g+7.)-.5));return step(.955,a)*smoothstep(.22,.05,length(fp-.55*(vec2(h21(g+11.),h21(g+17.))-.5)))*pow(max(dot(r,normalize(v+vec3(-.35,.6,.5))),0.),90.)*smoothstep(26.,4.,d);}
`;
const inj = (s, a, b) => { if (!s.includes(a)) throw new Error('shader ' + a); return s.replace(a, b); };
function hook(m, key, def, uni, frag) {
  m.defines = { ...(m.defines || {}), ...def };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: U.t, uSnow: U.snow, uWet: U.wet }, uni);
    s.vertexShader = inj(s.vertexShader, '#include <common>', '#include <common>\nvarying vec3 vWP;\n#ifdef TRI\nvarying vec3 vLP,vLN;\n#endif\n' + (frag.vpar || ''));
    s.vertexShader = inj(s.vertexShader, '#include <begin_vertex>', '#include <begin_vertex>\n#ifdef TRI\nvLP=position;vLN=normal;\n#endif\n' + (frag.vert || ''));
    s.vertexShader = inj(s.vertexShader, '#include <project_vertex>', '#include <project_vertex>\n{vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvWP=(modelMatrix*q).xyz;}\n');
    let f = inj(s.fragmentShader, '#include <common>', '#include <common>\n'); f = inj(f, '#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + LIB + (frag.par || ''));
    f = inj(f, '#include <color_fragment>', '#include <color_fragment>\ngN=normalize(vNormal);\n#ifdef DOUBLE_SIDED\ngN*=gl_FrontFacing?1.:-1.;\n#endif\ngR=roughness;gSn=0.;\n' + (frag.col || ''));
    f = inj(f, '#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gR,.04,1.);'); f = inj(f, '#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*(1.-gSn);' + (frag.met || ''));
    f = inj(f, '#include <normal_fragment_maps>', 'normal=gN;'); if (frag.emi) f = inj(f, '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + frag.emi); if (frag.out) f = inj(f, '#include <opaque_fragment>', frag.out + '\n#include <opaque_fragment>'); s.fragmentShader = f;
  }; m.customProgramCacheKey = () => key; return m;
}
const TRI = `{vec3 an=abs(vLN),lp=vLP*uSc,px=dFdx(lp),py=dFdy(lp);vec2 tu,a,b;if(an.y>an.x&&an.y>an.z){tu=lp.xz;a=px.xz;b=py.xz;}else if(an.x>an.z){tu=lp.zy;a=px.zy;b=py.zy;}else{tu=lp.xy;a=px.xy;b=py.xy;}
vec3 n=textureGrad(tN,tu,a,b).rgb;diffuseColor.rgb*=mix(vec3(1.),textureGrad(tD,tu,a,b).rgb/uAvg,TRI);gN=pert(gN,a,b,(n.xy*2.-1.)*1.2);gR=clamp(n.b*roughness*1.25,.05,1.);}`;
const SNOW = `{vec3 w=inverseTransformDirection(gN,viewMatrix),w0=inverseTransformDirection(normalize(vNormal),viewMatrix);gSn=uSnow*SNOW*smoothstep(.62,.8,w0.y*.8+w.y*.2+(fbm(vWP.xz*1.7+vWP.y)-.5)*.42);if(gSn>.01){vec2 u=vWP.xz*.4;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.85,.97)*(.55+.6*texture2D(tSD,u).g),gSn);vec2 m=texture2D(tSN,u).xy*2.-1.;gN=normalize(mix(gN,pert(normalize(vNormal),dFdx(u),dFdy(u),m),gSn));gR=mix(gR,.72,gSn);}}`;
const SP = 'totalEmissiveRadiance+=gSn*spark(vWP)*vec3(.9,1.1,1.5);';
const snowU = () => ({ tSD: { value: tex('snow_d') }, tSN: { value: tex('snow_n') } });
// t: tekstura ali null, sc: ponovitev na meter, snow: 0..1
export function std({ t = null, sc = .5, snow = 0, mix = '.92', ...o }) {
  const def = {}, uni = {}; if (t) { def.TRI = mix; const a = AVG[t + '_d'], g = Math.max(.02, (a[0] + a[1] + a[2]) / 3); Object.assign(uni, { tD: { value: tex(t + '_d') }, tN: { value: tex(t + '_n') }, uAvg: { value: new THREE.Vector3(...a.map(v => Math.max(.02, v * .55 + g * .45))) }, uSc: { value: sc } }); }
  if (snow) { def.SNOW = snow.toFixed(2); Object.assign(uni, snowU()); }
  return hook(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), 'std' + !!t + !!snow, def, uni, { col: (t ? TRI : '') + (snow ? SNOW : ''), emi: snow ? SP : '' });
}
export const KM = { wood: { t: 'wood', sc: .55, roughness: .85 }, marble: { t: 'marble', sc: .35, roughness: .5 }, metal: { t: 'metal', sc: .5, roughness: .6, metalness: .75 }, fabric: { t: 'fabric', sc: 1.6, roughness: .95 }, snow: { t: 'snow', sc: .4, roughness: .9 }, concrete: { t: 'concrete', sc: .3, roughness: .9 }, brick: { t: 'brick', sc: .4, roughness: .95 }, pave: { t: 'pave', sc: .4, roughness: .9 }, bark: { t: 'bark', sc: .7, roughness: 1 }, rock: { t: 'rock', sc: .25, roughness: .95 } };
// model z lastnimi UV in teksturami iz paketa; world: sneg
export function texMat(name, snow = .9, o = {}) {
  return hook(new THREE.MeshStandardMaterial({ map: tex(name + '_d'), roughness: 1, ...o }), 'tex' + !!snow, snow ? { SNOW: snow.toFixed(2) } : {}, { tN: { value: tex(name + '_n') }, ...(snow ? snowU() : {}) }, { par: 'uniform sampler2D tN;', col: `{vec3 n=texture2D(tN,vMapUv).rgb;gN=pert(gN,dFdx(vMapUv),dFdy(vMapUv),n.xy*2.-1.);gR=n.b*roughness;}` + (snow ? SNOW : ''), emi: snow ? SP : '' });
}
/* ---- zasnežen teren s skalami in sledmi ---- */
export function terrainMat() {
  return hook(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 }), 'terr', { TERR: 1 }, { ...snowU(), ...TR, tRD: { value: tex('rock_d') }, tRN: { value: tex('rock_n') } }, {
    par: 'uniform sampler2D tRD,tRN;', col: `{vec2 u=vWP.xz*.22;vec3 w0=normalize(inverseTransformDirection(gN,viewMatrix));float dist=length(cameraPosition-vWP),nv=fbm(vWP.xz*.35),rk=smoothstep(.70,.5,w0.y+(fbm(vWP.xz*.05+vWP.y*.03)-.5)*.5+(nv-.5)*.3);vec3 sn=texture2D(tSD,u).rgb;float s2=texture2D(tSD,u*.13).g;vec2 m=(texture2D(tSN,u).xy*2.-1.)*.9+(texture2D(tSN,u*3.7).xy*2.-1.)*.35*smoothstep(30.,5.,dist);
vec3 c=diffuseColor.rgb*(.42+.55*sn.g+.25*s2);vec2 ru=(abs(w0.x)>abs(w0.z)?vWP.zy:vWP.xy)*.13;vec3 rc=mix(texture2D(tRD,ru).rgb,texture2D(tRD,ru.yx*.17+.3).rgb,.55)*(.6+.9*fbm(ru*.6));vec3 rn=texture2D(tRN,ru).rgb;float rh=smoothstep(.25,.75,rk+(rc.g-.35)*.5);
float e=.13,tr=trl(vWP.xz),tx=trl(vWP.xz+vec2(e,0.))-trl(vWP.xz-vec2(e,0.)),tz=trl(vWP.xz+vec2(0.,e))-trl(vWP.xz-vec2(0.,e));
c=mix(c,c*vec3(.50,.58,.74),smoothstep(.1,.9,tr));gN=mix(pert(gN,dFdx(u),dFdy(u),m),pert(gN,dFdx(ru),dFdy(ru),(rn.xy*2.-1.)*1.3),rh);gN=normalize(gN+w2v(vec3(tx,0.,tz))*1.25);diffuseColor.rgb=mix(c,rc*.9,rh);gR=mix(.62+.3*sn.g,rn.b,rh);gSn=1.-rh;}`, emi: 'totalEmissiveRadiance+=gSn*(1.-metalness)*spark(vWP)*vec3(.9,1.1,1.5);', met: 'metalnessFactor=0.;'
  });
}
/* ---- cesta in pločniki: mokrota, plundra, črte, odsevi ---- */
export function roadMat(PITCH, CITY) {
  return hook(new THREE.MeshStandardMaterial({ color: '#fff', roughness: .9 }), 'road', { TERR: 1 }, { ...snowU(), ...TR, ...REFL, tRD: { value: tex('asphalt_d') }, tRN: { value: tex('asphalt_n') }, tPD: { value: tex('pave_d') }, tPN: { value: tex('pave_n') } }, {
    par: `uniform sampler2D tRD,tRN,tPD,tPN,tRefl;uniform vec2 uRes;uniform float uReflOn;uniform mat4 uReflM;float gPud;`, col: `{vec2 p=vWP.xz,g=abs(mod(p+${PITCH / 2}.,${PITCH}.)-${PITCH / 2}.);float e=max(g.x,g.y),road=step(22.02,e);vec2 u=p*.28,v=p*.42;float dist=length(cameraPosition-vWP);
vec3 a=texture2D(tRD,u).rgb,an=texture2D(tRN,u).rgb,b=texture2D(tPD,v).rgb,bn=texture2D(tPN,v).rgb;vec3 c=mix(b*.75,a*.42,road),n=mix(bn,an,road);vec2 fx=dFdx(p),fy=dFdy(p);
float fb=fbm(p*.33),f2=fbm(p*1.3+5.);
// označbe: r = razdalja od sredine ceste, t = vzdolž
vec2 q=${PITCH / 2}.-g;float r=min(q.x,q.y),t=q.x<q.y?p.y:p.x,o=max(q.x,q.y);float wear=smoothstep(.25,.5,f2);float aa=max(.02,fwidth(r));float ln=(1.-smoothstep(.07,.07+aa,r))*step(fract(t/8.),.42)*step(9.5,o)*road;float zb=step(7.6,o)*step(o,10.2)*step(fract(r/1.1),.52)*step(r,6.6)*road*smoothstep(40.,24.,dist*.6);c=mix(c,vec3(.62,.5,.2),ln*wear*.8);c=mix(c,vec3(.6,.62,.66),zb*wear*.7);
float mh=length(fract((p+13.)/${PITCH}.)*${PITCH}.-vec2(9.,${PITCH / 2 - 3}.));if(mh<.55){c=vec3(.05,.045,.05)*(1.+step(.5,fract(mh*7.))*1.2);n=vec3(.5,.5,.35);}
// plundra: ob robniku in med kolesnicami
float lane=smoothstep(.55,.15,abs(abs(abs(r)-3.1)-.8));float edge=smoothstep(5.2,6.9,r);float sl=road*clamp(edge*1.1+(1.-lane)*.5+(fb-.55)*1.6-.12,0.,1.)+(1.-road)*clamp((fb-.4)*2.2+smoothstep(20.5,22.,e)*.4,0.,1.);sl=smoothstep(.4,.62,sl+(f2-.5)*.5)*uSnow*step(.56,mh);
float tr=trl(p);sl*=1.-tr*.75;float ek=.13;vec2 tg=vec2(trl(p+vec2(ek,0.))-trl(p-vec2(ek,0.)),trl(p+vec2(0.,ek))-trl(p-vec2(0.,ek)));
gPud=smoothstep(.5,.66,fbm(p*.19+31.)+(1.-an.b)*.08-edge*.1)*(1.-sl)*uWet*mix(.55,1.,road);float damp1=clamp(.55+.45*gPud,0.,1.)*(1.-sl)*uWet;
c*=mix(1.,.42,damp1);vec2 nm=mix((n.xy*2.-1.),vec2(0.),gPud*.97);nm+=gPud*.012*vec2(sin(p.x*5.+uTime*1.7+f2*9.),cos(p.y*6.-uTime*1.4+fb*9.));vec3 N0=gN;gN=pert(N0,fx,fy,nm*.8);
vec3 sc=vec3(.66,.72,.83)*(.5+.6*texture2D(tSD,p*.3).g);c=mix(c,sc,sl);gN=normalize(mix(gN,pert(N0,fx,fy,(texture2D(tSN,p*.3).xy*2.-1.)*1.1),sl)+w2v(vec3(tg.x,0.,tg.y))*sl);gSn=sl;
diffuseColor.rgb=c;gR=mix(mix(n.b*.95,.3,damp1*.7),.05,gPud);gR=mix(gR,.8,sl);}`, met: 'metalnessFactor=0.;', emi: 'totalEmissiveRadiance+=gSn*spark(vWP)*vec3(.9,1.1,1.5);',
    out: `if(uReflOn>.5){vec3 V=normalize(cameraPosition-vWP),wn=inverseTransformDirection(gN,viewMatrix);float F=.03+.97*pow(1.-max(dot(V,vec3(0.,1.,0.)),0.),4.);vec4 rq=uReflM*vec4(vWP,1.);vec2 ru=rq.xy/rq.w*.5+.5;float far=1./(1.+length(cameraPosition-vWP)*.05);ru+=vec2(-wn.x,wn.z)*.16*far;float rr=(1.-gSn)*mix(.32,1.,gPud);vec3 rc=textureLod(tRefl,ru,mix(3.6,.3,gPud)).rgb;outgoingLight=mix(outgoingLight,min(rc,vec3(6.)),clamp(F*1.35+.05,0.,.92)*rr*uWet);}`
  });
}
/* ---- fasada: v fragmentu narisana okna s pravo globino sobe ---- */
export const FAC = [{ t: 'brick', sc: 2.6, win: [.2, .24, .8, .84] }, { t: 'concrete', sc: 3.2, win: [.035, .07, .965, .95] }, { t: 'facade', sc: 3, win: [.14, .2, .86, .86] }, { t: 'facade2', sc: 3, win: [.05, .32, .95, .84] }];
export function facadeMat(k, shop) {
  const F = FAC[k] || FAC[0], w = shop ? [.03, .04, .97, .97] : F.win; const def = { SNOW: '1.' }; if (shop) def.SHOP = 1;
  return hook(new THREE.MeshStandardMaterial({ color: shop ? '#30343f' : ['#c9a9a0', '#9aa4bc', '#c0a4b8', '#a4bcc0'][k], roughness: .9 }), 'fac' + !!shop, def, { ...snowU(), tRD: { value: tex(F.t + '_d') }, tRN: { value: tex(F.t + '_n') }, uW: { value: new THREE.Vector4(...w) }, uM: { value: F.sc }, uNi: U.win, uPow: U.pow }, {
    vpar: 'attribute float aS;flat varying float vS;varying vec2 vU;flat varying vec3 vFN;', vert: 'vS=aS;vU=uv;vFN=normal;',
    par: `flat varying float vS;varying vec2 vU;flat varying vec3 vFN;uniform sampler2D tRD,tRN;uniform vec4 uW;uniform float uM,uNi,uPow;float gW;vec3 gE;
vec3 room(vec2 c,vec2 f,float s){vec3 V=normalize(vWP-cameraPosition),N=vFN;vec3 S=vec3(3.,3.5,SHD);vec3 rd=vec3(dot(V,vec3(N.z,0.,-N.x)),V.y,max(-dot(V,N),.02));rd+=step(abs(rd),vec3(1e-4))*1e-4;vec3 ro=vec3(f*S.xy,0.);vec3 tb=(step(0.,rd)*S-ro)/rd;float t=min(tb.x,min(tb.y,tb.z));vec3 h=ro+rd*t;
float a=h21(c+s*7.3),b=h21(c.yx+s*3.1),d=h21(c*1.7+s);vec3 wall=mix(vec3(.75,.5,.36),vec3(.35,.5,.62),b);wall=mix(wall,vec3(.6,.25,.4),step(.8,d));vec3 col=wall;
bool bz=tb.z<=min(tb.x,tb.y),by=!bz&&tb.y<=tb.x;if(bz){float pc=step(abs(h.x-1.6),.5)*step(abs(h.y-2.),.38);col=mix(col,vec3(d,b,.4)*1.3,pc);col*=1.-.75*step(h.y,.9)*step(h.x,1.3+b);}else if(by)col=rd.y>0.?vec3(.8):vec3(.3,.2,.16)*(.7+.3*step(.5,fract(h.x*2.)));else col*=.75;
vec3 L=vec3(1.5,3.2,SHD*.5);float ld=length(h-L);vec3 lc=mix(vec3(1.,.62,.3),vec3(.45,.75,1.),step(.72,a));lc=mix(lc,vec3(1.,.35,.6),step(.9,b));col*=lc*(2.6/(1.+ld*ld*.55));if(by&&rd.y>0.)col+=lc*3.*smoothstep(.45,.35,length(h.xz-L.xz));
#ifdef SHOP
for(int i=0;i<2;i++){float z=.6+float(i)*1.2,q=z/rd.z;if(q<t){vec2 p=ro.xy+rd.xy*q;vec2 g=vec2(floor(p.x*3.),floor(p.y*1.5));float it=h21(g+c*3.+float(i)*9.);vec2 l=vec2(fract(p.x*3.)-.5,fract(p.y*1.5));if(p.y<2.4&&p.x>0.&&p.x<3.){if(l.y<.07)col=vec3(.25);else if(it>.45&&abs(l.x)<.36&&l.y<.25+it*.5){vec3 pc=.5+.5*cos(6.28*(it*3.+vec3(0.,.33,.67)));col=pc*lc*1.1*(.5+l.y);}}}}
#else
{float z=1.1,q=z/rd.z;if(q<t&&d>.62){vec2 p=ro.xy+rd.xy*q-vec2(.6+b*1.7,0.);float w=(2.3-p.y)*.38;if(p.y>.35&&abs(p.x)<w*(.6+.4*fract(p.y*2.4))){col=vec3(.02,.12,.06);vec2 g=floor(p*7.);float bl=h21(g+c);if(bl>.72&&length(fract(p*7.)-.5)<.32)col=(.5+.5*cos(6.28*(bl*9.+vec3(0.,.33,.67))))*3.*(.4+.6*step(.5,fract(uTime*.7+bl*7.)));}}
else if(q<t&&d<.16){float sw=sin(uTime*.6+a*20.)*.35;vec2 p=ro.xy+rd.xy*(1.8/rd.z)-vec2(1.5+sw,0.);float bd=min(length(p-vec2(0.,1.72))-.19,max(abs(p.x)-.27+.05*p.y,p.y-1.5));col=mix(col,vec3(.015),smoothstep(.02,-.02,bd));}}
float cu=step(.45,b)*(smoothstep(.3,.28,f.x+.05*sin(f.y*9.))+smoothstep(.7,.72,f.x));col=mix(col,wall*lc*(.35+.25*sin(f.x*70.)),cu*.9);if(a>.55&&a<.62)col=mix(col,lc*(.55+.35*step(.5,fract(f.y*17.))),step(.3+b*.4,f.y));
#endif
return col;}`.replaceAll('SHD', shop ? '3.' : '4.2'),
    col: `{gW=0.;gE=vec3(0.);if(abs(vFN.y)<.5){vec2 c=floor(vU),f=fract(vU),mm=vU*vec2(3.,3.5)/uM,fw=fwidth(vU);vec3 w=texture2D(tRD,mm).rgb,n=texture2D(tRN,mm).rgb;diffuseColor.rgb*=w*1.15;float gr=smoothstep(0.,14.,vWP.y);diffuseColor.rgb*=.6+.4*gr;gN=pert(gN,dFdx(mm),dFdy(mm),(n.xy*2.-1.)*1.1);gR=n.b;
vec2 aa=max(fw,vec2(.004));vec2 i0=smoothstep(uW.xy-aa,uW.xy+aa,f),i1=smoothstep(uW.zw+aa,uW.zw-aa,f);float win=i0.x*i0.y*i1.x*i1.y;vec2 z=(f-uW.xy)/(uW.zw-uW.xy);vec2 fr=min(z,1.-z)*(uW.zw-uW.xy)*vec2(3.,3.5);float far=smoothstep(.12,.45,max(fw.x,fw.y));
float fm=1.-smoothstep(.05,.075,min(fr.x,fr.y));fm=max(fm,(1.-smoothstep(.02,.035,abs(z.x-.5)*(uW.z-uW.x)*3.))*step(.3,h21(vec2(vS,2.))));fm*=1.-far;float s=h21(c+vS*17.13);
#ifdef SHOP
float lit=1.;
#else
float lit=step(s,.46+.1*sin(vS*40.))*step(.002,fract(s*91.+uTime*.004));
#endif
gW=win*(1.-fm);vec3 dk=vec3(.012,.016,.028);if(win>.01){diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.05,.06),win);gR=mix(gR,.4,win);diffuseColor.rgb=mix(diffuseColor.rgb,dk,gW);gR=mix(gR,.07,gW);gN=normalize(mix(gN,normalize(vNormal)+vec3(h21(c)-.5,h21(c+9.)-.5,0.)*.03,gW));
vec3 e=vec3(0.);if(lit>.5){float b=h21(c.yx+vS*3.1),a=h21(c+vS*7.3);vec3 av=mix(vec3(1.,.62,.3),vec3(.45,.75,1.),step(.72,a));av=mix(av,vec3(1.,.35,.6),step(.9,b))*.42;e=far<1.?mix(room(c,f,vS),av,far):av;}vec3 V=normalize(cameraPosition-vWP);float Fr=pow(1.-max(dot(V,vFN),0.),4.);gE=e*gW*(1.-Fr*.85)*mix(.35,1.,uNi)*uPow*
#ifdef SHOP
1.15
#else
.95
#endif
;}
// snežna polica pod oknom
float lg=smoothstep(uW.x-.04,uW.x-.02,f.x)*smoothstep(uW.z+.04,uW.z+.02,f.x)*step(uW.y-.045,f.y)*step(f.y,uW.y+.012+.02*vno(vec2(vU.x*9.,c.y)));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.75,.82,.95),lg*(1.-far));}else{gR=.9;${SNOW}}}`, emi: 'totalEmissiveRadiance+=gE;', met: 'metalnessFactor=0.;'
  });
}
/* ---- iglavci iz kartic z vejami ---- */
export function twigMat() {
  const m = hook(new THREE.MeshStandardMaterial({ map: tex('twig_d'), alphaTest: .42, side: THREE.DoubleSide, roughness: .85, color: '#9cc7b4' }), 'twig', { SNOW: '1.' }, { ...snowU(), uWind: U.wind }, {
    vpar: 'uniform float uTime,uWind;attribute vec2 aB;varying vec2 vB;', vert: `vB=aB;{vec3 ip=vec3(0.);
#ifdef USE_INSTANCING
ip=instanceMatrix[3].xyz;
#endif
float w=sin(uTime*1.1+ip.x*.13+ip.z*.17)*.5+sin(uTime*2.7+ip.x*.3+position.y)*.2;transformed.x+=w*uWind*.0016*position.y*position.y*.5;transformed.y+=sin(uTime*3.+position.x*2.+position.z*3.+ip.x)*.05*aB.x*uWind;}`, par: 'varying vec2 vB;',
    col: `{vec2 tw=fwidth(vMapUv)*1024.;diffuseColor.a*=1.+max(0.,log2(max(tw.x,tw.y)))*.42;diffuseColor.a*=smoothstep(.7,2.2,length(cameraPosition-vWP)+h21(gl_FragCoord.xy)*.5);gN=normalize(vNormal);float n=fbm(vWP.xz*2.3+vWP.y*1.7)*.7+fbm(vWP.xz*17.+vWP.y*13.)*.3;float s=uSnow*smoothstep(.42,.60,n*.62+vB.y*.36+vB.x*.1-.06);diffuseColor.rgb*=.55+.75*vB.x;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.87,.97)*(.55+.45*vB.x),s*.9);gR=mix(.8,.75,s);gSn=s*.5;}`, emi: 'totalEmissiveRadiance+=gSn*spark(vWP)*vec3(.9,1.1,1.5);'
  }); return m;
}
/* ---- neonski napisi ---- */
export const signMat = map => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { m: { value: map }, t: U.t, pw: U.pow }, vertexShader: 'attribute float aS;varying float s;varying vec2 u;varying vec3 w;void main(){u=uv;s=aS;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
  fragmentShader: 'uniform sampler2D m;uniform float t,pw;varying float s;varying vec2 u;varying vec3 w;float h(float x){return fract(sin(x*91.7)*4375.5);}void main(){vec3 c=texture2D(m,u).rgb;float bad=step(.82,h(s)),f=1.-bad*step(.55,h(floor(t*13.)+s*9.))*step(.6,h(floor(t*.9)+s))*.85;float d=length(cameraPosition-w);vec2 g=abs(fract(u*vec2(512.,256.))-.5);float l=mix(1.,smoothstep(.5,.25,max(g.x,g.y))*1.35,smoothstep(16.,5.,d));float r=.9+.1*sin(w.y*5.-t*4.+s*6.);gl_FragColor=vec4((c*c*vec3(3.1)*f*l*r+c*.12*f)*pw,1.);}' });
/* ---- hologram ---- */
export const holoMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, vertexColors: true, uniforms: { t: U.t }, vertexShader: 'uniform float t;varying vec3 c,n,w;void main(){c=color;vec3 p=position;float g=step(.985,fract(sin(floor(t*7.)*12.9)*437.5));p.x+=g*sin(p.y*30.)*.25;vec4 q=modelMatrix*vec4(p,1.);w=q.xyz;n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*q;}',
  fragmentShader: 'uniform float t;varying vec3 c,n,w;void main(){vec3 v=normalize(cameraPosition-w);float f=pow(1.-abs(dot(v,normalize(n))),1.6),s=.55+.45*sin(w.y*22.-t*7.);gl_FragColor=vec4(c*(.12+f*1.1)*s*(.9+.1*sin(t*31.)),1.);}' });
export function tickGfx(t, storm, night) { U.t.value = t; U.wind.value = 1 + storm * 2.5; U.night.value = night; U.win.value = night; }
