import sys,numpy as np; sys.argv=['bake.py','none']; exec(open('bake.py').read())
opn('dl/wolf/x/dog2.FBX'); P,N,U,M=cat([grab(o,180) for o in meshes()]); s=.42; P=yup(P)*s; N=yup(N); P[:,1]-=P[:,1].min(); P[:,0]-=(P[:,0].min()+P[:,0].max())/2; zn=P[:,2].max(); P[:,2]-=zn-.95; zn=.95
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); x,y,z=P.T; base=np.array([0,.86,zn-.56]); wn=sm(-.06,.12,(P-base)@np.array([0,.6,.8]))*(y>.55); mid=zn-1.0
piv=[[0,.9,0]]; front=z>mid; LB={}
for i,(f,sx) in enumerate(((1,1),(1,-1),(0,1),(0,-1))): zc=zn-(.56 if f else 1.42); LB[(f,sx)]=(1+2*i,2+2*i); piv+=[[sx*.12,.66,zc],[sx*.12,.33,zc-(0 if f else .08)]]
piv+=[list(base),[.07,.86,zn-.58],[-.07,.86,zn-.58],[0,.85,zn-1.5]]
W=np.zeros((len(P),13)); wl=(1-sm(.46,.68,y))*(1-wn); lo=1-sm(.26,.36,y); wt=sm(zn-1.45,zn-1.62,z)*0; wt=(1-sm(zn-1.68,zn-1.5,z))*sm(.55,.68,y)
for (f,sx),(a,b) in LB.items(): k=(front==bool(f))&((x>0)==(sx>0)); W[k,a]=(wl*(1-lo))[k]; W[k,b]=(wl*lo)[k]
W[:,9]=wn; W[:,12]=wt*(1-wl); W[:,0]=np.clip(1-W[:,1:].sum(1),0,1)
T=wn.reshape(-1,3).min(1)>.02; q=np.repeat(T,3); out=[(P,N,U,W)]
for side,b in((1,10),(-1,11)):
    p=P[q]-base; w=wn[q]; a=side*.72*w; c,sn=np.cos(a),np.sin(a); k=1-.1*w; pp=np.stack([p[:,0]*c+p[:,2]*sn,p[:,1]-.05*w,-p[:,0]*sn+p[:,2]*c],1)*k[:,None]+base+np.outer(w,[side*.1,0,-.02]); n=N[q]; nn=np.stack([n[:,0]*c+n[:,2]*sn,n[:,1],-n[:,0]*sn+n[:,2]*c],1); w2=np.zeros((len(p),13)); w2[:,b]=w; w2[:,0]=1-w; out.append((pp,nn,U[q],w2))
P,N,U,W=(np.concatenate([o[i] for o in out]) for i in range(4)); J=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,J,1); w/=w.sum(1,keepdims=True)
K=np.round(np.concatenate([P,N,U,J,w],1),4); _,f,inv=np.unique(K,axis=0,return_index=True,return_inverse=True); K=K[f]
xm.write('kerber',{'position':K[:,:3].astype(np.float32),'normal':xm.n8(K[:,3:6]),'uv':K[:,6:8].astype(np.float32),'skinIndex':K[:,8:12].astype(np.uint8),'skinWeight':xm.u8(K[:,12:16])},inv.reshape(-1),None,{'piv':[[round(float(v),3) for v in p] for p in piv]})
