// Rocni izris slike: odsev tal -> scena (MSAA, HDR) -> AO -> volumetrika -> megla -> bloom -> koncna obdelava.
//
// ODSEV V MATERIALU TAL (preverjeno v test/post-demo.js):
//   vec2 ruv = vec2(1. - gl_FragCoord.x / uRes.x, gl_FragCoord.y / uRes.y);
//   vec3 refl = textureLod(tRefl, ruv + n.xz * .04, roughness * 5.).rgb * uReflOn;   // linearni HDR, mipmape, megla je ze v njem
//   Vpni REFL.tRefl, REFL.uRes, REFL.uReflOn kot uniforme (isti objekti, ne kopije). Ravnina je y = PLANE.
//   Zakaj 1-x: pogled je V*Zrcalo (determinanta -1), projekciji obrnemo x, da ostane vrstni red oglisc pravi.
// Kar ne sme v odsev, je na plasti 1 (sneg, dlaka). scene.fog mora biti null: megla je tukaj.
import { THREE, G } from './core.js';
import { NOISETEX } from './assets.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const PLANE = .04, NL = 8, HF = THREE.HalfFloatType, FL = THREE.FloatType;
const v2 = () => new THREE.Vector2(), v3 = () => new THREE.Vector3(), v4 = () => new THREE.Vector4(), m4 = () => new THREE.Matrix4();
export const REFL = { tRefl: { value: null }, uRes: { value: v2().set(1, 1) }, uReflOn: { value: 0 }, uReflM: { value: new THREE.Matrix4() } };

let ren, q = 2, W = 1, H = 1, quad, rt = {}, M = {}, bloom, hadPrev = false, noSh;
const prevVP = m4(), prevPos = v3(), buf = v2(), tmp = v3(), tmp2 = v3();
const rcam = new THREE.PerspectiveCamera(), MIR = m4().set(1, 0, 0, 0, 0, -1, 0, 2 * PLANE, 0, 0, 1, 0, 0, 0, 0, 1);
rcam.matrixAutoUpdate = rcam.matrixWorldAutoUpdate = false; rcam.layers.set(0);

/* ---------- skupni uniformi ---------- */
const U = {
  tScene: { value: null }, tDepth: { value: null }, tHalf: { value: null }, tAO: { value: null }, tVol: { value: null }, tShadow: { value: null },
  uPx: { value: v2() }, uHPx: { value: v2() }, uNF: { value: v2() }, uTan: { value: v2() }, uCam: { value: v3() }, uCamM: { value: m4() },
  uFogC: { value: new THREE.Color() }, uFogD: { value: 0 }, uStorm: { value: 0 }, uSunDir: { value: v3().set(0, 1, 0) }, uSunC: { value: v3() },
  uShM: { value: m4() }, uShOn: { value: 0 }, uNL: { value: 0 }, uLP: { value: Array.from({ length: NL }, v4) }, uLC: { value: Array.from({ length: NL }, v3) },
  uSpP: { value: v4() }, uSpD: { value: v4() }, uSpC: { value: v3() }, uT: { value: 0 },
  uPrev: { value: m4() }, uMB: { value: 0 }, uSafe: { value: v4() }, uExp: { value: 1 }, uHurt: { value: 0 }, uRush: { value: 0 }, uFocus: { value: 5 }, uInvVP: { value: m4() }, uMir: { value: v3() }, tNz: NOISETEX,
};
const COMMON = /* glsl */`
#define tx(s,u) textureLod(s,u,0.)
varying vec2 vUv;
uniform sampler2D tScene, tDepth, tHalf, tAO, tVol;
uniform vec2 uPx, uHPx, uNF, uTan; uniform vec3 uCam; uniform mat4 uCamM;
uniform vec3 uFogC, uSunDir, uSunC; uniform float uFogD, uStorm, uT;
float lin(float d){ return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
vec3 vray(vec2 uv){ return vec3((uv*2.-1.)*uTan,-1.); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
const float FK=1./26.;
// opticna debelina: 80 % megle pada z visino, 20 % je enakomerne (na nebu jo proti zenitu ugasnemo)
float tau(vec3 o, vec3 d, float L, float sky){
  float y=max(o.y,0.); if(d.y<0.) L=min(L,(y+3.)/-d.y);
  float a=FK*d.y*L, f=abs(a)<1e-3?1.-a*.5:(1.-exp(-a))/a;
  return uFogD*(.8*exp(-FK*y)*f+.2*sky)*L;
}
float skyK(vec3 d){ return exp(-mix(9.,3.,uStorm)*max(d.y,0.)); }
vec3 fogCol(vec3 d){ float s=max(dot(d,uSunDir),0.); return uFogC*(1.+.25*(1.-abs(d.y)))+uSunC*uFogC*(.35*pow(s,6.)+.5*pow(s,40.)); }
`;
const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const mat = (frag, defines = {}) => new THREE.ShaderMaterial({ uniforms: { ...U, ...(defines.DIR ? { uIn: { value: null }, uDir: { value: v2() } } : {}) }, defines, vertexShader: VS, fragmentShader: COMMON + frag, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });

/* ---------- senčilniki ---------- */
const F_REFL = /* glsl */`uniform mat4 uInvVP; uniform vec3 uMir;
void main(){
  float z=tx(tDepth,vUv).r; vec3 c=tx(tScene,vUv).rgb; c=min(c.r,min(c.g,c.b))>=0.?min(c,vec3(30.)):vec3(0.);   // NaN bi se po mipmapah razlil
 
  vec4 p=uInvVP*vec4(vUv*2.-1.,min(z,.9999999)*2.-1.,1.); vec3 r=p.xyz/p.w-uMir; float L=length(r); vec3 d=r/L;
  if(p.w<=0.){ vec4 a=uInvVP*vec4(vUv*2.-1.,-1.,1.); d=normalize(a.xyz/a.w-uMir); L=1400.; }
  float sky=z>=1.?skyK(d):1.; if(z>=1.) L=1400.;
  float t0=max(d.y>1e-4?(${PLANE}-uMir.y)/d.y:0.,0.);                       // pot do tal ze zamegli koncna megla
  float T=exp(-tau(uMir+d*t0,d,max(L-t0,0.),sky)); gl_FragColor=vec4(mix(fogCol(d),c,T),1.); }`;
const F_HALF = /* glsl */`void main(){ gl_FragColor=vec4(lin(tx(tDepth,vUv).r),0.,0.,1.); }`;
const F_AO = /* glsl */`
vec3 vp(vec2 uv){ return vray(uv)*tx(tHalf,uv).r; }
float fa(float x){ return acos(clamp(x,-1.,1.)); }
void main(){
  float z=tx(tHalf,vUv).r; if(z>140.){ gl_FragColor=vec4(1.); return; }
  vec3 P=vray(vUv)*z, l=vp(vUv-vec2(uHPx.x,0.)), r=vp(vUv+vec2(uHPx.x,0.)), b=vp(vUv-vec2(0.,uHPx.y)), t=vp(vUv+vec2(0.,uHPx.y));
  vec3 dx=abs(l.z-P.z)<abs(r.z-P.z)?P-l:r-P, dy=abs(b.z-P.z)<abs(t.z-P.z)?P-b:t-P;
  vec3 N=normalize(cross(dx,dy)), Vw=normalize(-P); P*=.998;
  const float R=1.7; float rad=min(R/(z*2.*uTan.y),.22), n1=ign(gl_FragCoord.xy), n2=fract(n1*7.13+.37), vis=0.;
  vec2 asp=vec2(uTan.y/uTan.x,1.);
  for(int s=0;s<SLICES;s++){
    float ph=(float(s)+n1)*3.14159265/float(SLICES); vec2 o=vec2(cos(ph),sin(ph)); vec3 dv=vec3(o,0.), od=dv-dot(dv,Vw)*Vw, ax=normalize(cross(od,Vw));
    vec3 pn=N-ax*dot(N,ax); float pl=max(length(pn),1e-4), cn=clamp(dot(pn,Vw)/pl,0.,1.), n=sign(dot(od,pn))*fa(cn);
    float h0=cos(n+1.5707963), h1=cos(n-1.5707963), lo0=h0, lo1=h1;
    for(int i=0;i<TAPS;i++){
      float k=(float(i)+n2)/float(TAPS); vec2 of=o*asp*(k*k*rad+uHPx.y*1.3);
      vec3 a=vp(vUv+of)-P, c=vp(vUv-of)-P; float la=length(a), lc=length(c);
      h0=max(h0,mix(lo0,dot(a/la,Vw),clamp(2.-2.*la/R,0.,1.))); h1=max(h1,mix(lo1,dot(c/lc,Vw),clamp(2.-2.*lc/R,0.,1.)));
    }
    float a0=-fa(h1), a1=fa(h0), sn=sin(n);
    vis+=pl*.25*((cn+2.*a0*sn-cos(2.*a0-n))+(cn+2.*a1*sn-cos(2.*a1-n)));
  }
  vis=clamp(vis/float(SLICES),0.,1.); gl_FragColor=vec4(mix(pow(vis,1.6),1.,smoothstep(80.,140.,z)),0.,0.,1.); }`;
const F_BLUR = /* glsl */`uniform sampler2D uIn; uniform vec2 uDir;
void main(){ float z=tx(tHalf,vUv).r, w=1.; vec4 s=tx(uIn,vUv);
  for(int i=1;i<=RAD;i++) for(int k=-1;k<=1;k+=2){ vec2 u=vUv+uDir*float(i*k); float g=exp(-float(i*i)*SIG)*max(0.,1.-abs(tx(tHalf,u).r-z)/(z*.04+.05)*SHARP); s+=tx(uIn,u)*g; w+=g; }
  gl_FragColor=s/w; }`;
const F_VOL = /* glsl */`
uniform highp sampler2DShadow tShadow; uniform mat4 uShM; uniform float uShOn; uniform int uNL; uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}]; uniform vec4 uSpP, uSpD; uniform vec3 uSpC;
uniform highp sampler3D tNz;
float ns(vec3 p){ vec3 i=floor(p), f=p-i; return textureLod(tNz,(i+f*f*(3.-2.*f)+.5)/64.,0.).r; }
void main(){
  float z=tx(tHalf,vUv).r; vec3 r=vray(vUv); float L=z*length(r); vec3 d=normalize(mat3(uCamM)*r), c=vec3(0.);
  float mist=.0045+uFogD, j=ign(gl_FragCoord.xy);
  // luna/sonce: zarki skozi senčno karto
  if(uShOn>0.){
    float Lm=min(L,95.), g=.62, mu=dot(d,uSunDir), hg=(1.-g*g)/(12.566*pow(1.+g*g-2.*g*mu,1.5))+.045, s=0.;
    vec3 a=(uShM*vec4(uCam,1.)).xyz, b=mat3(uShM)*d;
    for(int i=0;i<STEPS;i++){
      float k0=float(i)/float(STEPS), k1=float(i+1)/float(STEPS), t0=k0*k0*Lm, t1=k1*k1*Lm, t=mix(t0,t1,j); vec3 p=uCam+d*t, sc=a+b*t;
      float lit=all(greaterThan(sc,vec3(0.)))&&all(lessThan(sc,vec3(1.)))?texture(tShadow,vec3(sc.xy,sc.z-.0015)):1.;
      float dn=exp(-FK*max(p.y,0.))*(.55+.9*ns(p*vec3(.16,.3,.16)+vec3(uT*.35,0.,uT*.22)));
      s+=lit*dn*exp(-mist*t)*(t1-t0);
    }
    c+=uSunC*hg*s*mist*2.6;
  }
  // luci: integral 1/r^2 vzdolz zarka v zaprti obliki
  for(int i=0;i<${NL};i++){ if(i>=uNL) break;
    vec3 o=uLP[i].xyz-uCam; float R=uLP[i].w, b=dot(o,d), h2=dot(o,o)-b*b; if(h2>R*R) continue;
    float h=sqrt(h2+.12), w=1.-h2/(R*R); c+=uLC[i]*(atan((L-b)/h)+atan(b/h))/h*w*w*w*exp(-mist*max(b,0.))*mist*.16;
  }
  // zaromet: presek zarka s stozcem, v njem nekaj korakov
  if(uSpD.w>-1.){
    vec3 o=uCam-uSpP.xyz; float ca=uSpD.w, dv=dot(d,uSpD.xyz), ov=dot(o,uSpD.xyz), A=dv*dv-ca*ca, B=dv*ov-dot(d,o)*ca*ca, C=ov*ov-dot(o,o)*ca*ca, D=B*B-A*C, t0=0., t1=min(L,120.);
    if(D>0.){ float sq=sqrt(D), x=(-B-sq)/A, y=(-B+sq)/A, lo=min(x,y), hi=max(x,y); bool in0=ov>0.&&C>0.;
      if(A<0.){ if(ov+dv*(lo+hi)*.5<0.) t1=0.; t0=max(t0,lo); t1=min(t1,hi); } else if(dv>0.) t0=max(t0,hi); else t1=min(t1,lo);
    } else if(A<0.) t1=0.;
    float s=0.; if(t1>t0){ float dt=(t1-t0)/8.;
      for(int i=0;i<8;i++){ vec3 p=o+d*(t0+(float(i)+j)*dt); float l2=dot(p,p), l=sqrt(l2); s+=smoothstep(ca,mix(ca,1.,.55),dot(p,uSpD.xyz)/l)/(l2+1.5)*max(1.-l/uSpP.w,0.); }
      c+=uSpC*s*dt*mist*.3*(1.+2.*pow(max(-dv,0.),4.)); }
  }
  gl_FragColor=vec4(min(c,vec3(12.)),1.); }`;
const F_COMP = /* glsl */`
#if Q>0
void up(float z, out float ao, out vec3 vol){ // dvig s pol locljivosti, utezen z globino
  vec2 p=vUv/uHPx-.5, i=floor(p), f=p-i; float w=0.; ao=0.; vol=vec3(0.);
  for(int k=0;k<4;k++){ vec2 o=vec2(k&1,k>>1), u=(i+o+.5)*uHPx, b=mix(1.-f,f,o); float g=(b.x*b.y+1e-3)/(1e-3+abs(tx(tHalf,u).r-z)/z); ao+=tx(tAO,u).r*g; vol+=tx(tVol,u).rgb*g; w+=g; }
  ao/=w; vol/=w; }
#endif
bool ok(vec3 c){ return min(c.r,min(c.g,c.b))>=0.&&max(c.r,max(c.g,c.b))<1e5; }
void main(){
  float dz=tx(tDepth,vUv).r, z=lin(dz); vec3 c=tx(tScene,vUv).rgb, r=vray(vUv); float len=length(r), L=z*len; vec3 d=normalize(mat3(uCamM)*r);
  // neveljavna pika (MSAA na robu trikotnika iztegne varying čez mejo, npr. pow negativnega): povprečje veljavnih sosed, ne črna pika
  if(!ok(c)){ float n=0.; vec3 a=vec3(0.); for(int i=0;i<8;i++){ float g=float(i)*.7854; vec3 q=tx(tScene,vUv+vec2(cos(g),sin(g))*uPx*1.6).rgb; if(ok(q)){ a+=min(q,vec3(4.)); n++; } } c=a/max(n,1.); }
  c=min(max(c,0.),vec3(40.)); bool sky=dz>=1.;
  #if Q>0
    float ao; vec3 vol; up(z,ao,vol); float lm=max(c.r,max(c.g,c.b));
    if(!sky){ vec3 a=mix(vec3(ao),pow(vec3(ao),vec3(.85,1.,1.05)),.6); c*=mix(a,vec3(1.),smoothstep(.7,2.2,lm)); }
  #endif
  float T=exp(-tau(uCam,d,sky?1400.:L,sky?skyK(d):1.)); c=mix(fogCol(d),c,T);
  #if Q>0
    c+=vol;
  #endif
  gl_FragColor=vec4(c,1.); }`;
const F_DOF = /* glsl */`uniform float uFocus;
float coc(float z){ return clamp(abs(z-uFocus)/z*1.15-.12,0.,1.)*.0085; }
void main(){ float z=lin(tx(tDepth,vUv).r), me=coc(z), w=1., a=ign(gl_FragCoord.xy)*6.283; vec3 s=tx(tScene,vUv).rgb; vec2 asp=vec2(uTan.y/uTan.x,1.);
  for(int i=1;i<=40;i++){ float r=sqrt(float(i)/40.)*.0085; a+=2.3999632; vec2 u=vUv+vec2(cos(a),sin(a))*r*asp; float zz=lin(tx(tDepth,u).r), k=coc(zz); if(zz>z) k=min(k,me); float g=smoothstep(r-.0012,r+.0006,k); s+=min(tx(tScene,u).rgb,vec3(9.))*g; w+=g; }
  gl_FragColor=vec4(s/w,1.); }`;
const F_FINAL = /* glsl */`uniform mat4 uPrev; uniform float uMB, uExp, uHurt, uRush; uniform vec4 uSafe;
vec3 film(vec3 x){ return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.); }
vec3 aces(vec3 c){ // ACES (Hill), malo manj izgube barve pri neonih
  c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);
  return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.); }
void main(){
  vec2 q=vUv-.5; float r2=dot(q,q); vec3 c=tx(tScene,vUv).rgb;
  #if Q>0
    if(uMB>0.){
      float z=lin(tx(tDepth,vUv).r); vec3 w=uCam+mat3(uCamM)*(vray(vUv)*z); vec4 p=uPrev*vec4(w,1.);
      if(z>1.3&&p.w>.1){ vec2 v=(vUv-(p.xy/p.w*.5+.5))*uMB; float l=length(v); v*=min(1.,.03/max(l,1e-5)); v*=smoothstep(uSafe.w,uSafe.w*1.6,distance(w,uSafe.xyz));
        if(l>.0006){ float j=ign(gl_FragCoord.xy)-.5, n=1.; for(int i=-MB;i<=MB;i++){ if(i==0) continue; vec2 u=vUv+v*(float(i)+j)/float(2*MB+1); float zz=lin(tx(tDepth,u).r), g=zz>1.3&&zz>z*.6?1.:0.; c+=tx(tScene,u).rgb*g; n+=g; } c/=n; } }
    }
  #endif
  vec2 ca=q*r2*(.011+.03*uRush+.03*uHurt); c.r+=tx(tScene,vUv-ca).r-tx(tScene,vUv).r; c.b+=tx(tScene,vUv+ca).b-tx(tScene,vUv).b;
  c=max(c,0.)*uExp*(1.-smoothstep(.12,.62,r2)*.62); c=mix(aces(c/.6),film(c*.72),.6);   // delno po kanalih: rdeca ostane rdeca
  float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.1);
  c*=mix(vec3(.90,1.,1.12),vec3(1.05,1.,.945),smoothstep(.02,.5,l)); c+=vec3(.0006,.0012,.0032)*(1.-l);   // hladne sence, tople luci
  c=mix(c,vec3(.55,.0,.03)*(.25+l),uHurt*smoothstep(.1,.5,r2)*.75);
  c=clamp(c,0.,1.); c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c)); c=mix(c,c*c*(3.-2.*c),.16);
  float s=fract(uT*7.31), n=ign(gl_FragCoord.xy+s*117.)+ign(gl_FragCoord.yx+s*71.+13.)-1.;
  gl_FragColor=vec4(c+n*(.018*(1.-l*.7)+.5/255.),1.); }`;
const F_FXAA = /* glsl */`
void main(){ vec3 W=vec3(.299,.587,.114), m=tx(tScene,vUv).rgb; float M0=dot(m,W), a=dot(tx(tScene,vUv+uPx*vec2(-1.,1.)).rgb,W), b=dot(tx(tScene,vUv+uPx).rgb,W), c=dot(tx(tScene,vUv-uPx).rgb,W), d=dot(tx(tScene,vUv+uPx*vec2(1.,-1.)).rgb,W);
  float lo=min(M0,min(min(a,b),min(c,d))), hi=max(M0,max(max(a,b),max(c,d))); vec2 v=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float k=1./(min(abs(v.x),abs(v.y))+max((a+b+c+d)*.03125,.0078)); v=clamp(v*k,-8.,8.)*uPx;
  vec3 A=.5*(tx(tScene,vUv+v*(1./3.-.5)).rgb+tx(tScene,vUv+v*(2./3.-.5)).rgb), B=A*.5+.25*(tx(tScene,vUv-v*.5).rgb+tx(tScene,vUv+v*.5).rgb); float lb=dot(B,W);
  gl_FragColor=vec4(hi-lo<max(.03,hi*.1)?m:(lb<lo||lb>hi?A:B),1.); }`;

/* ---------- viri ---------- */
function build() {
  for (const k in rt) { rt[k].depthTexture?.dispose(); rt[k].dispose(); } for (const k in M) M[k].dispose(); rt = {}; M = {}; bloom?.dispose();
  const T = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: HF, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
  const near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
  rt.scene = T(W, H, { depthBuffer: true, samples: q ? 4 : 0, depthTexture: new THREE.DepthTexture(W, H, FL) }); rt.comp = T(W, H);
  if (q) {
    const k = q > 1 ? 2 : 3, rw = Math.ceil(W / k), rh = Math.ceil(H / k), hw = Math.ceil(W / 2), hh = Math.ceil(H / 2);
    rt.reflRaw = T(rw, rh, { depthBuffer: true, samples: q > 1 ? 4 : 0, depthTexture: new THREE.DepthTexture(rw, rh, FL) }); rt.refl = T(rw, rh, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    rt.half = T(hw, hh, { ...near, type: FL, format: THREE.RedFormat }); for (const n of ['ao', 'ao2']) rt[n] = T(hw, hh, { ...near, type: THREE.UnsignedByteType, format: THREE.RedFormat }); for (const n of ['vol', 'vol2']) rt[n] = T(hw, hh, near);
    U.uHPx.value.set(1 / hw, 1 / hh);
    M.refl = mat(F_REFL); M.half = mat(F_HALF); M.ao = mat(F_AO, { SLICES: q > 1 ? 3 : 2, TAPS: q > 1 ? 5 : 4 });
    M.blurA = mat(F_BLUR, { DIR: 1, RAD: 3, SIG: '.12', SHARP: '1.' }); M.blurV = mat(F_BLUR, { DIR: 1, RAD: q > 1 ? 4 : 3, SIG: '.06', SHARP: '.35' }); M.vol = mat(F_VOL, { STEPS: q > 1 ? 20 : 8 });
  } else rt.ldr = T(W, H, { type: THREE.UnsignedByteType });
  REFL.tRefl.value = rt.refl?.texture ?? null; REFL.uReflOn.value = 0; REFL.uRes.value.set(W, H); U.uPx.value.set(1 / W, 1 / H);
  M.comp = mat(F_COMP, { Q: q }); M.dof = mat(F_DOF); M.final = mat(F_FINAL, { Q: q, MB: q > 1 ? 4 : 3 }); M.fxaa = mat(F_FXAA);
  bloom = new UnrealBloomPass(new THREE.Vector2(W, H), .36, .5, 1); const hp = bloom.materialHighPassFilter; hp.fragmentShader = hp.fragmentShader.replace('luminance( texel.xyz )', 'max( texel.r, max( texel.g, texel.b ) )'); if (!hp.fragmentShader.includes('max( texel.r')) console.warn('post: bloom prag'); /* svetlost po najmocnejsem kanalu, sicer rdeci neon ne zari */ bloom.setSize(W, H); hadPrev = false;
}
/** ren: WebGLRenderer z antialias:false. Tonsko preslikavo dela post (upostevan je ren.toneMappingExposure). */
export function initPost(r) { ren = r; ren.toneMapping = THREE.NoToneMapping; quad = new FullScreenQuad();
  noSh = new THREE.WebGLRenderTarget(1, 1, { depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) }); Object.assign(noSh.depthTexture, { compareFunction: THREE.LessEqualCompare, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); ren.setRenderTarget(noSh); ren.clear(); ren.setRenderTarget(null);   // nadomestek, ko luc nima sence
  ren.getDrawingBufferSize(buf); W = buf.x; H = buf.y; build(); }
/** Velikost v CSS pikslih in razmerje pikslov; nastavi tudi platno. */
export function setPostSize(w, h, pr = 1) { ren.setPixelRatio(pr); ren.setSize(w, h, false); ren.getDrawingBufferSize(buf); if (buf.x !== W || buf.y !== H) { W = buf.x; H = buf.y; build(); } }
export function setPostQuality(n) { n = Math.max(0, Math.min(2, n | 0)); if (n !== q) { q = n; build(); } }

function pass(m, src, dst) { if (src) U.tScene.value = src.texture; quad.material = m; ren.setRenderTarget(dst); quad.render(ren); }
function blur(m, a, b) { for (let i = 0; i < 2; i++) { m.uniforms.uIn.value = (i ? b : a).texture; m.uniforms.uDir.value.set(i ? 0 : U.uHPx.value.x, i ? U.uHPx.value.y : 0); pass(m, null, i ? a : b); } }

/* ---------- izločanje po navidezni velikosti ----------
   polmer/razdalja pod pragom se ne riše: glavna slika pod 1 piko, odsev (pol ločljivosti, zabrisan) in sence precej prej */
const CU = { x: 0, y: 0, z: 0, k: 0 }, sph = new THREE.Sphere();
THREE.Frustum.prototype.intersectsObject = function (o) {
  let s; if (o.boundingSphere !== undefined) { if (o.boundingSphere === null) o.computeBoundingSphere(); s = o.boundingSphere; } else { const g = o.geometry; if (g.boundingSphere === null) g.computeBoundingSphere(); s = g.boundingSphere; }
  sph.copy(s).applyMatrix4(o.matrixWorld); const k = this === G.sun?.shadow._frustum ? SHK : CU.k;
  if (k) { const c = sph.center, d = (c.x - CU.x) ** 2 + (c.y - CU.y) ** 2 + (c.z - CU.z) ** 2; if (sph.radius * sph.radius < d * k * k) return false; if (o.isInstancedMesh) { const w = thick(o.geometry) * 1.5, f = Math.sqrt(d) - sph.radius; if (f > 0 && w < f * k * 2) return false; } }
  return this.intersectsSphere(sph);
};
// druga največja mera enega primerka: tanko deblo ali lučka v daljavi je pod piko, čeprav je gruča velika
const thk = new WeakMap(), thick = g => { let t = thk.get(g); if (t === undefined) { if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox; t = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].sort((a, b) => a - b)[1]; thk.set(g, t); } return t; };
// lokalna matrika se sestavi le ob spremembi; sicer three vsako sliko znova množi vse mirujoče predmete
{ const O = THREE.Object3D.prototype, um = O.updateMatrix; O.updateMatrix = function () {
  const p = this.position, r = this.quaternion, s = this.scale, c = this._mc; if (this.pivot) return um.call(this);
  const m = this.matrix.elements; if (c && c[3] === r._x && c[4] === r._y && c[5] === r._z && c[6] === r._w && c[0] === p.x && c[1] === p.y && c[2] === p.z && c[7] === s.x && c[8] === s.y && c[9] === s.z && this._mp === this.parent && c[10] === m[12] && c[11] === m[0]) return;
  um.call(this); const q = c || (this._mc = new Float64Array(12)); q[0] = p.x; q[1] = p.y; q[2] = p.z; q[3] = r._x; q[4] = r._y; q[5] = r._z; q[6] = r._w; q[7] = s.x; q[8] = s.y; q[9] = s.z; q[10] = m[12]; q[11] = m[0]; this._mp = this.parent; };
  // skrite veje se ne osvežujejo; ko postanejo spet vidne, se preračunajo v celoti
  O.updateMatrixWorld = function (force) { if (this.matrixAutoUpdate) this.updateMatrix(); if (this._sk) { this._sk = false; force = true; } if (this.matrixWorldNeedsUpdate || force) { if (this.matrixWorldAutoUpdate) this.parent ? this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix) : this.matrixWorld.copy(this.matrix); this.matrixWorldNeedsUpdate = false; force = true; } const l = this.children; for (let i = 0; i < l.length; i++) { const c = l[i]; if (c.visible || c.isBone || c.isLight || c.isCamera) c.updateMatrixWorld(force); else if (force || !c._sk) c._sk = true; } };
  // pot navzgor zastavice ne pobriše, sicer drugi otroci premaknjenega starša ostanejo na starem mestu
  const uw = O.updateWorldMatrix; O.updateWorldMatrix = function (up, down) { if (down) { if (up && this.parent) this.parent.updateWorldMatrix(true, false); return uw.call(this, false, true, true); } if (up && this.parent) this.parent.updateWorldMatrix(true, false); if (this.matrixAutoUpdate) this.updateMatrix(); if (this.matrixWorldAutoUpdate) this.parent ? this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix) : this.matrixWorld.copy(this.matrix); }; }
const SHK = .016, RFK = .035;

/* ---------- odsev ---------- */
const S = m4(), pl = v4(), qv = v4(), nrm = v3(), pt = v3();
function reflection(cam) {
  const P = rcam.projectionMatrix.copy(cam.projectionMatrix), e = P.elements;
  rcam.matrixWorld.multiplyMatrices(MIR, cam.matrixWorld); rcam.matrixWorldInverse.multiplyMatrices(cam.matrixWorldInverse, MIR); rcam.near = cam.near; rcam.far = cam.far;
  // posevna bliznja ravnina: odreze vse pod tlemi (Lengyel)
  nrm.set(0, 1, 0).transformDirection(rcam.matrixWorldInverse); pt.set(0, PLANE, 0).applyMatrix4(rcam.matrixWorldInverse); pl.set(nrm.x, nrm.y, nrm.z, -pt.dot(nrm));
  qv.set((Math.sign(pl.x) + e[8]) / e[0], (Math.sign(pl.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); pl.multiplyScalar(2 / pl.dot(qv)); e[2] = pl.x; e[6] = pl.y; e[10] = pl.z + 1; e[14] = pl.w;
  e[0] *= -1; e[4] *= -1; e[8] *= -1; e[12] *= -1; rcam.projectionMatrixInverse.copy(P).invert();
  const sm = ren.shadowMap, au = sm.autoUpdate, nu = sm.needsUpdate; if (!G.sun?.castShadow || G.sun.shadow.map) sm.autoUpdate = sm.needsUpdate = false; REFL.uReflOn.value = 0;
  ren.setRenderTarget(rt.reflRaw); ren.clear(); CU.k = RFK; ren.render(G.scene, rcam); CU.k = 0; sm.autoUpdate = au; sm.needsUpdate = nu;   // prvic senčno karto naredi ze odsev, sicer vzorcevalnik nima prave teksture
 
  REFL.uReflM.value.multiplyMatrices(rcam.projectionMatrix, rcam.matrixWorldInverse); U.uInvVP.value.multiplyMatrices(rcam.matrixWorld, rcam.projectionMatrixInverse); U.uMir.value.setFromMatrixPosition(rcam.matrixWorld);
  U.tDepth.value = rt.reflRaw.depthTexture; pass(M.refl, rt.reflRaw, rt.refl);
  REFL.uReflOn.value = 1 - THREE.MathUtils.smoothstep(cam.matrixWorld.elements[13], 85, 110);
}

/* ---------- luci in megla ---------- */
const lum = l => l && l.visible && l.intensity > .001;
function uniforms(cam, dt) {
  const p = cam.projectionMatrix.elements, s = G.sun; U.uNF.value.set(cam.near, cam.far); U.uTan.value.set(1 / p[0], 1 / p[5]); U.uCamM.value.copy(cam.matrixWorld); U.uCam.value.setFromMatrixPosition(cam.matrixWorld);
  if (G.fogColor) U.uFogC.value.copy(G.fogColor); U.uFogD.value = G.fogDensity ?? .004; U.uStorm.value = G.storm || 0; U.uT.value = (U.uT.value + dt) % 1000; U.uExp.value = ren.toneMappingExposure;
  if (lum(s)) { tmp.setFromMatrixPosition(s.matrixWorld); tmp2.setFromMatrixPosition(s.target.matrixWorld); U.uSunDir.value.subVectors(tmp, tmp2).normalize(); U.uSunC.value.set(s.color.r, s.color.g, s.color.b).multiplyScalar(s.intensity); } else U.uSunC.value.set(0, 0, 0);
  if (!q) return;
  const sh = lum(s) && s.castShadow && ren.shadowMap.type === THREE.PCFShadowMap && s.shadow.map?.depthTexture; U.tShadow.value = sh || noSh.depthTexture; U.uShOn.value = sh ? 1 : 0; if (sh) U.uShM.value.copy(s.shadow.matrix);
  let n = 0; for (const { l } of G.pool || []) if (lum(l) && n < NL) { U.uLP.value[n].set(l.matrixWorld.elements[12], l.matrixWorld.elements[13], l.matrixWorld.elements[14], l.distance || 40); U.uLC.value[n++].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity); } U.uNL.value = n;
  const c = G.carLamp; if (lum(c) && c.parent) { tmp.setFromMatrixPosition(c.matrixWorld); tmp2.setFromMatrixPosition(c.target.matrixWorld).sub(tmp).normalize(); U.uSpP.value.set(tmp.x, tmp.y, tmp.z, c.distance || 60); U.uSpD.value.set(tmp2.x, tmp2.y, tmp2.z, Math.cos(Math.min(c.angle, 1.5))); U.uSpC.value.set(c.color.r, c.color.g, c.color.b).multiplyScalar(c.intensity); } else U.uSpD.value.w = -2;
}

/* ---------- slika ---------- */
let rfOld = 0;
export function renderFrame(dt = .016) {
  const sc = G.scene, cam = G.camera, P = G.P, menu = G.state === 'menu' || G.state === 'preview', auto = sc.matrixWorldAutoUpdate;
  if (cam.parent) cam.updateWorldMatrix(true, false); else cam.updateMatrixWorld(); U.uCam.value.setFromMatrixPosition(cam.matrixWorld); const e = U.uCam.value; CU.x = e.x; CU.y = e.y; CU.z = e.z;
  sc.updateMatrixWorld(); sc.matrixWorldAutoUpdate = false; uniforms(cam, dt);
  try {
    if (q && Math.abs(e.x) < 235 && Math.abs(e.z) < 235 && e.y < 110 && e.y > PLANE + .02) { if (!ren.shadowMap.needsUpdate || rfOld || !REFL.uReflOn.value || prevPos.distanceToSquared(e) > 9) { reflection(cam); rfOld = 0; } else rfOld = 1; } else REFL.uReflOn.value = 0;   // odsev in senca se izmenjujeta; star odsev se vzorči z matriko, s katero je nastal
    ren.setRenderTarget(rt.scene); ren.clear(); CU.k = 2 * U.uTan.value.y / H; ren.render(sc, cam);
  } finally { sc.matrixWorldAutoUpdate = auto; CU.k = 0; }
  uniforms(cam, 0); U.tDepth.value = rt.scene.depthTexture;                                                    // senčna karta je zdaj sveza
  if (q) { pass(M.half, null, rt.half); U.tHalf.value = rt.half.texture; pass(M.ao, null, rt.ao); blur(M.blurA, rt.ao, rt.ao2); U.tAO.value = rt.ao.texture; pass(M.vol, null, rt.vol); blur(M.blurV, rt.vol, rt.vol2); U.tVol.value = rt.vol.texture; }
  pass(M.comp, rt.scene, rt.comp); bloom.render(ren, null, rt.comp, dt, false);
  let src = rt.comp; if (menu && q) { U.uFocus.value = G.dofFocus ?? 5; pass(M.dof, src, rt.scene); src = rt.scene; }
  // zabris gibanja: brez njega v meniju, po skoku kamere in okoli igralca (G.blurSafe = polmer v metrih, v avtu vec)
  S.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const jump = prevPos.distanceToSquared(e) > 64; U.uPrev.value.copy(prevVP); U.uMB.value = hadPrev && !menu && !jump && dt > 0 ? .4 * Math.min(1.5, .0167 / dt) : 0; prevVP.copy(S); prevPos.copy(e); hadPrev = true;
  if (P?.pos) U.uSafe.value.set(P.pos.x, P.pos.y + 1, P.pos.z, G.blurSafe ?? 1.6); else U.uSafe.value.set(0, -999, 0, 1);
  U.uHurt.value = menu || P?.hp == null ? 0 : Math.max(0, 1 - P.hp / (.3 * (P.maxHp ?? P.max ?? 100))) * (.75 + .25 * Math.sin(U.uT.value * 5)); U.uRush.value = menu || !P?.vel ? 0 : Math.min(1, Math.max(0, P.vel.length() - 14) / 30);
  if (q) pass(M.final, src, null); else { pass(M.final, src, rt.ldr); pass(M.fxaa, rt.ldr, null); }
}

/* ---------- ogrevanje: vsi senčilniki hkrati v ozadju, nato ena prava slika vsega ---------- */
// en sam prehod za dvostransko prosojno: sicer three vsako sliko dvakrat menja stran in znova sestavlja ključ programa
const onePass = sc => sc.traverse(o => { const m = o.material; if (m && m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass) m.forceSinglePass = true; });
const nap = ms => new Promise(r => setTimeout(r, ms));
// vse vidno in brez izločanja po pogledu; vrne funkcijo za povrnitev
function showAll(sc) { const F = THREE.Frustum.prototype, f = F.intersectsObject, off = []; F.intersectsObject = () => true; sc.traverse(o => { if (!o.visible && !o.isLight) { off.push(o); o.visible = true; } }); return () => { F.intersectsObject = f; for (const o of off) o.visible = false; }; }
/** Pred nalaganjem paketa: PMREM generator, ki svoja senčilnika prevaja v ozadju (zasebni metodi three 0.186; brez njiju deluje enako, le počasneje). */
export function envGen(r) { const pm = new THREE.PMREMGenerator(r); try { const old = r.getRenderTarget(); pm._setSize(256); const t = pm._allocateTargets(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), c = new THREE.OrthographicCamera(); r.setRenderTarget(t); for (const m of [pm._ggxMaterial, pm._blurMaterial]) if (m) { q.material = m; r.compile(q, c); } r.setRenderTarget(old); t.dispose(); } catch (e) { console.warn('envGen', e.message); } return pm; }
/** Takoj po initWorld(): prevajanje teče, medtem ko nastajajo avti in liki. */
export function precompile() { let n = 0; G.scene.traverse(o => { n += o.isSpotLight ? 1 : 0; }); const l = new THREE.SpotLight(); if (!n) G.scene.add(l);   /* žaromet avta pride šele z initCars, število luči pa je del senčilnika */ ren.setRenderTarget(rt.scene); ren.compile(G.scene, G.camera); ren.setRenderTarget(null); G.scene.remove(l); }
/** extra: predmeti, ki jih v sceni še ni (pošasti); prog(0..1). Risanje najprej le zbere materiale in jih da prevajalniku, ki dela na več jedrih. */
export async function warmUp(extra = [], prog = () => { }) {
  const sc = G.scene, cam = G.camera, box = new THREE.Group(), draw = ren.renderBufferDirect, lights = [], seen = new Set(), sm = ren.shadowMap; box.position.copy(cam.position); extra.forEach(o => { o.visible = true; box.add(o); }); sc.add(box); sc.traverseVisible(o => { if (o.isLight) lights.push(o); });
  const flags = o => { const g = o.geometry, a = g.attributes; return [o.isSkinnedMesh, o.isInstancedMesh, !!o.instanceColor, !!a.color && a.color.itemSize, !!a.uv, !!a.normal, o.receiveShadow].join(); };
  onePass(sc); const back = showAll(sc), tv = sc.traverseVisible; sc.traverseVisible = f => lights.forEach(f);   // compile() išče le luči; brez sprehoda čez vso sceno
  try {
    ren.renderBufferDirect = (c, s, g, m, o) => { const k = m.uuid + m.side + (m.alphaTest > 0) + !!m.map + flags(o) + (s ? 1 : 0); if (seen.has(k)) return; seen.add(k); const q = Object.create(o, { material: { value: m }, geometry: { value: g } }); ren.compile({ traverse: f => f(q), traverseVisible() { } }, c, !s || s === sc ? sc : s); };
    sm.needsUpdate = true; renderFrame(0);
  } finally { ren.renderBufferDirect = draw; sc.traverseVisible = tv; }
  const L = ren.info.programs, n = L.length; for (let t = performance.now(); performance.now() - t < 20000;) { const k = L.reduce((a, p) => a + (p.isReady() ? 1 : 0), 0); prog(k / n); if (k === n) break; await nap(15); }
  sm.needsUpdate = true; renderFrame(0); back(); sc.remove(box); extra.forEach(o => box.remove(o)); hadPrev = false; prog(1);
}
