import sys,os,numpy as np,time
sys.path.insert(0,os.getcwd()); import xm
from skimage.measure import marching_cubes
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def cap(a,b,ra,rb,sq=(1,1,1)):
    a,b,sq=map(np.array,(a,b,sq)); a=a*sq;b=b*sq
    def f(p): q=p*sq; ab=b-a; t=np.clip(((q-a)@ab)/(ab@ab+1e-12),0,1); return (np.linalg.norm(q-a-t[...,None]*ab,axis=-1)-(ra+(rb-ra)*t))/sq.max()
    return f
def ell(c,r):
    c,r=np.array(c,float),np.array(r,float)
    def f(p): q=(p-c)/r; k0=np.linalg.norm(q,axis=-1); k1=np.linalg.norm(q/r,axis=-1); return k0*(k0-1)/(k1+1e-9)
    return f
class S:
    def __init__(s): s.p=[];s.sub=[];s.paint=[]
    # vloga: f kožuh, b trebuh, m maska, n smrček/temno, h rog; fur = dolžina dlake
    def add(s,f,role='f',fur=1.,k=.03): s.p.append((f,role,fur,k)); return s
    def both(s,mk,role='f',fur=1.,k=.03):
        for x in(-1,1): s.add(mk(x),role,fur,k)
        return s
    def cut(s,f,k=.02): s.sub.append((f,k)); return s
    def pt(s,f,role,w=.02): s.paint.append((f,role,w)); return s
    def pt2(s,mk,role,w=.02):
        for x in(-1,1): s.pt(mk(x),role,w)
        return s
    def d(s,P):
        r=None
        for f,_,_,k in s.p:
            e=f(P)
            if r is None: r=e
            else: h=np.clip(.5+.5*(e-r)/k,0,1); r=e+(r-e)*h-k*h*(1-h)
        for f,k in s.sub: e=-f(P); h=np.clip(.5-.5*(r-e)/k,0,1); r=r+(e-r)*h+k*h*(1-h)
        return r
    def mesh(s,name,lo,hi,st=.0115):
        ax=[np.arange(l,h,st) for l,h in zip(lo,hi)]; P=np.stack(np.meshgrid(*ax,indexing='ij'),-1); D=np.concatenate([s.d(c) for c in np.array_split(P,8)])
        v,f,_,_=marching_cubes(D,0,spacing=(st,)*3,allow_degenerate=False); v=v+np.array(lo); e=.004; n=np.stack([s.d(v+np.eye(3)[i]*e)-s.d(v-np.eye(3)[i]*e) for i in range(3)],1); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
        if (np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])*n[f[:,0]]).sum()<0: f=f[:,::-1]
        W=np.stack([np.exp(-np.maximum(g(v),-.02)/.011) for g,_,_,_ in s.p],1); W/=W.sum(1,keepdims=True); role=lambda r:sum((W[:,i] for i,q in enumerate(s.p) if q[1]==r),np.zeros(len(v)))
        c={r:role(r) for r in 'bmnh'}; L=sum(W[:,i]*q[2] for i,q in enumerate(s.p))
        for g,r,w in s.paint:
            a=1-sm(-w,w,g(v))
            for q in c: c[q]=c[q]*(1-a)
            if r in c: c[r]=c[r]+a
            if r in 'nh': L=L*(1-a)
        ao=np.ones(len(v))
        for h,q in((.03,.5),(.07,.35),(.14,.25)): ao-=q*np.clip(1-s.d(v+n*h)/h,0,1)
        xm.write(name,{'position':v.astype(np.float32),'normal':xm.n8(n),'role':xm.u8(np.stack([c['b'],c['m'],c['n'],c['h']],1)),'fa':xm.u8(np.stack([np.clip(L,0,1),np.clip(ao,.15,1)],1))},f)
def ears(s,kind):
    if kind in('point','tuft'):
        s.both(lambda x:cap((x*.125,.15,-.01),(x*.205,.40,-.02),.088,.016,(1,1,1.9)),fur=.55); s.cut(cap((.137,.2,.06),(.203,.355,.03),.048,.01,(1,1,1.4)),.015).cut(cap((-.137,.2,.06),(-.203,.355,.03),.048,.01,(1,1,1.4)),.015); s.pt2(lambda x:cap((x*.137,.2,.05),(x*.203,.35,.03),.05,.012,(1,1,1.2)),'b',.012); s.pt2(lambda x:ell((x*.207,.42,-.02),(.03,.045,.04)),'m',.02)
        if kind=='tuft': s.both(lambda x:cap((x*.2,.38,-.02),(x*.235,.53,-.03),.022,.006),fur=1,k=.02)
    if kind=='long': s.both(lambda x:cap((x*.09,.18,-.02),(x*.15,.68,-.07),.07,.05,(1,1,1.9)),fur=.5); s.cut(cap((.1,.28,.035),(.15,.64,-.02),.036,.028,(1,1,1.3)),.015).cut(cap((-.1,.28,.035),(-.15,.64,-.02),.036,.028,(1,1,1.3)),.015); s.pt2(lambda x:cap((x*.1,.28,.03),(x*.15,.64,-.03),.04,.03),'b',.012)
    if kind=='round': s.both(lambda x:ell((x*.2,.23,-.02),(.095,.095,.05)),'m',.7); s.cut(ell((.205,.235,.04),(.055,.055,.035)),.015).cut(ell((-.205,.235,.04),(.055,.055,.035)),.015)
    if kind=='tiny': s.both(lambda x:ell((x*.17,.215,-.06),(.05,.055,.035)),fur=.4)
    if kind=='side': s.both(lambda x:cap((x*.2,.13,-.02),(x*.42,.2,-.05),.055,.014,(1,1,1.6)),fur=.5); s.pt2(lambda x:cap((x*.25,.145,.02),(x*.39,.19,-.01),.026,.008),'b',.012)
def head(sn,ear,mask=0,stripe=0,wide=1.,antler=0):
    s=S(); s.add(ell((0,.03,-.02),(.235*wide,.225,.225))); s.add(ell((0,-.12,-.05),(.17*wide,.15,.16)),'f',1.,.06)
    s.both(lambda x:ell((x*.135*wide,-.075,.08),(.115,.1,.12)),'b',1.,.05); s.both(lambda x:cap((x*.05,.125,.185),(x*.14,.13,.15),.034,.03),fur=.35,k=.045)
    if sn=='long': s.add(cap((0,-.03,.16),(0,-.055,.36),.098,.05),'f',.35,.05).add(cap((0,-.095,.13),(0,-.105,.325),.082,.036),'b',.35,.03).add(ell((0,-.028,.402),(.04,.029,.03)),'n',0,.012); s.cut(cap((-.05,-.092,.36),(.05,-.092,.36),.007,.007),.008); s.cut(cap((0,-.05,.41),(0,-.09,.385),.005,.005),.006)
    if sn=='short': s.add(ell((0,-.075,.2),(.105,.075,.085)),'b',.3,.045).both(lambda x:ell((x*.045,-.075,.25),(.05,.045,.045)),'b',.25,.02).add(ell((0,-.032,.292),(.03,.02,.018)),'n',0,.01).add(ell((0,-.13,.2),(.05,.035,.06)),'b',.3,.02); s.cut(cap((0,-.055,.3),(0,-.1,.295),.005,.005),.006)
    if sn=='block': s.add(ell((0,-.05,.24),(.125,.115,.15)),'f',.4,.06).add(ell((0,-.02,.36),(.105,.085,.06)),'f',.2,.03).both(lambda x:ell((x*.045,.015,.412),(.016,.012,.012)),'n',0,.008); s.cut(cap((-.08,-.095,.37),(.08,-.095,.37),.007,.007),.01)
    if sn=='beak': s.add(cap((0,-.03,.18),(0,-.07,.36),.07,.012,(1,1.25,1)),'h',0,.012).add(cap((0,-.09,.17),(0,-.1,.29),.05,.01,(1,1.4,1)),'h',0,.01); s.both(lambda x:ell((x*.1,.04,.15),(.105,.11,.07)),'b',.5,.03)
    s.cut(ell((.108,.052,.222),(.052,.047,.05)),.02).cut(ell((-.108,.052,.222),(.052,.047,.05)),.02)
    if mask: s.pt2(lambda x:cap((x*.09,.06,.2),(x*.2,-.0,.12),.075,.05),'m',.03)
    if stripe: s.pt(cap((0,.05,.3),(0,.25,-.1),.045,.05),'b',.02)
    ears(s,ear); return s
SP=dict(lisica=('long','point'),veverica=('short','tuft'),volk=('long','point',0,0,1.08),macek=('short','point'),zajec=('short','long'),panda=('short','round',1,0,1.12),rakun=('long','round',1),jelen=('long','side'),kapibara=('block','tiny'),pingvin=('beak','none'),jazbec=('long','round',1,1),sova=('beak','tuft',0,0,1.1))
def bull():
    s=S(); s.add(ell((0,.05,-.05),(.24,.23,.25))).add(cap((0,0,.1),(0,-.13,.4),.17,.115),'f',.4,.08).add(ell((0,-.15,.45),(.125,.085,.075)),'n',.1,.04).both(lambda x:ell((x*.17,-.1,.03),(.09,.16,.16)),fur=.6,k=.08).both(lambda x:cap((x*.09,.15,.14),(x*.2,.1,.1),.045,.04),fur=.5).add(ell((0,.24,-.03),(.13,.09,.13)),'f',1,.05)
    for x in(-1,1):
        P=[(.2,.17,-.05),(.36,.2,-.04),(.5,.3,.03),(.55,.46,.12),(.52,.6,.2)];R=[.075,.066,.052,.034,.008]
        for i in range(4): s.add(cap((x*P[i][0],*P[i][1:]),(x*P[i+1][0],*P[i+1][1:]),R[i],R[i+1]),'h',0,.012)
        s.add(cap((x*.24,.08,-.08),(x*.42,.0,-.12),.05,.015,(1,1,1.5)),'f',.6); s.cut(ell((x*.055,-.13,.52),(.024,.02,.03)),.01); s.cut(ell((x*.15,.055,.18),(.045,.035,.04)),.02)
    return s.cut(cap((-.09,-.205,.46),(.09,-.205,.46),.009,.009),.012)
def cyc():
    s=S(); s.add(ell((0,.08,-.03),(.25,.28,.25)),fur=0).add(ell((0,-.13,.08),(.2,.15,.18)),'f',0,.08).add(cap((-.15,.2,.18),(.15,.2,.18),.055,.055),'f',0,.05).add(cap((0,.03,.24),(0,-.05,.3),.045,.06),'f',0,.04).both(lambda x:ell((x*.26,.02,-.02),(.035,.09,.06)),fur=0).both(lambda x:cap((x*.09,-.14,.24),(x*.1,-.02,.29),.026,.006),'h',0,.008).add(cap((0,.3,.05),(0,.5,.16),.065,.008),'h',0,.02)
    return s.cut(ell((0,.105,.24),(.115,.1,.1)),.02).cut(cap((-.11,-.13,.27),(.11,-.13,.27),.014,.014),.015)
def med():
    s=S(); s.add(ell((0,.05,-.02),(.155,.19,.18)),fur=0).add(ell((0,-.09,.045),(.095,.1,.11)),'f',0,.07).add(cap((0,.05,.16),(0,-.035,.19),.014,.024),'f',0,.03).both(lambda x:ell((x*.075,-.02,.09),(.05,.05,.06)),fur=0,k=.05).both(lambda x:cap((x*.03,.095,.165),(x*.1,.105,.12),.016,.014),fur=0,k=.03).add(ell((0,-.088,.148),(.038,.013,.02)),'n',0,.01).add(ell((0,-.112,.143),(.032,.014,.02)),'n',0,.01)
    return s.cut(ell((.063,.045,.155),(.036,.022,.03)),.012).cut(ell((-.063,.045,.155),(.036,.022,.03)),.012)
def harp():
    s=med(); s.add(cap((0,.03,.16),(0,-.045,.29),.05,.008,(1,1.3,1)),'h',0,.015)
    for i in range(7): a=(i-3)*.3; s.add(cap((np.sin(a)*.09,.17,-.05),(np.sin(a)*.26,.42-abs(a)*.12,-.22),.035,.006,(1.3,1,1)),'m',.3,.02)
    return s
def hyd():
    s=S(); s.add(ell((0,.12,0),(.42,.34,.5)),fur=0).add(cap((0,.1,.3),(0,.02,1.15),.33,.2,(1,1.25,1)),'f',0,.12).add(cap((0,-.22,.15),(0,-.38,.95),.24,.13,(1,1.5,1)),'b',0,.05).both(lambda x:cap((x*.24,.36,.15),(x*.2,.27,.62),.09,.06),fur=0,k=.08).both(lambda x:ell((x*.1,.16,1.28),(.06,.05,.07)),fur=0,k=.05)
    for x in(-1,1):
        s.add(cap((x*.26,.4,-.15),(x*.42,.85,-.85),.13,.015),'h',0,.04).add(cap((x*.42,.1,-.2),(x*.72,.2,-.7),.09,.01),'h',0,.04).cut(ell((x*.3,.27,.42),(.1,.075,.11)),.03)
        for i in range(5): s.add(cap((x*(.2-i*.012),-.02-i*.012,.55+i*.15),(x*(.2-i*.012),-.17-i*.012,.57+i*.15),.034,.004),'h',0,.008)
    return s.cut(cap((0,-.17,.35),(0,-.17,1.5),.05,.13,(.45,1,1)),.03)
def tail(t):
    s=S()
    if t=='bushy': s.add(cap((0,0,0),(0,.0,-.2),.045,.1)).add(cap((0,0,-.2),(0,.08,-.48),.1,.125),k=.05).add(cap((0,.08,-.48),(0,.2,-.72),.12,.012),'b',1,.05)
    if t=='curl':
        P=[(0,0,0),(0,.02,-.15),(0,.18,-.27),(0,.42,-.31),(0,.66,-.28),(0,.84,-.32),(0,.88,-.44),(0,.8,-.5)];R=[.05,.09,.13,.155,.16,.14,.1,.03]
        for i in range(7): s.add(cap(P[i],P[i+1],R[i],R[i+1]),'f' if i<5 else 'b',1,.05)
    if t=='thin':
        P=[(0,0,0),(0,-.03,-.16),(0,.02,-.32),(0,.15,-.44),(0,.32,-.5),(0,.46,-.46)]
        for i in range(5): s.add(cap(P[i],P[i+1],.036-.002*i,.034-.002*i),'f',.4,.02)
    if t=='ring':
        for i in range(7): s.add(cap((0,i*.03,-i*.095),(0,(i+1)*.03,-(i+1)*.095),.06+.05*np.sin(min(i,5)*.5),.06+.05*np.sin(min(i+1,5)*.5) if i<6 else .02),'m' if i%2 else 'f',1,.02)
    if t=='puff': s.add(ell((0,.01,-.05),(.08,.085,.085)),'b')
    return s
job=sys.argv[1]
if job=='m':
    bull().mesh('h_bull',(-.68,-.36,-.36),(.68,.72,.64),.0135); cyc().mesh('h_cyc',(-.36,-.36,-.36),(.36,.6,.46),.012); med().mesh('h_med',(-.22,-.26,-.26),(.22,.3,.26),.008); harp().mesh('h_harp',(-.36,-.26,-.36),(.36,.54,.36),.0095); hyd().mesh('h_hyd',(-.9,-.65,-1),(.9,1,1.5),.034)
    for t,b in dict(bushy=((-.2,-.2,-.82),(.2,.32,.1)),curl=((-.22,-.12,-.62),(.22,1.05,.1)),thin=((-.08,-.1,-.6),(.08,.55,.08)),ring=((-.16,-.16,-.85),(.16,.42,.12)),puff=((-.14,-.14,-.18),(.14,.14,.08))).items(): tail(t).mesh('t_'+t,*b,.0135)
else:
    ks=list(SP); 
    for k in ks[int(job)::3]: head(*SP[k]).mesh('h_'+k,(-.5,-.34,-.34),(.5,.8,.5),.0158)
