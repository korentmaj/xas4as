import json,struct,io,glob,os,sys,numpy as np; from PIL import Image
out=sys.argv[1]; B=bytearray(); H={}
def add(n,b,**k):
    while len(B)%4: B.append(0)
    H[n]={'o':len(B),'l':len(b),**k}; B.extend(b)
def im(n,i,q=84,jpg=0,**k):
    f=io.BytesIO(); (i.save(f,'JPEG',quality=q,subsampling=0) if jpg else i.save(f,'WEBP',quality=q,method=4)); a=np.asarray(i.convert('RGB')).reshape(-1,3)/255.; add(n,f.getvalue(),t='img',avg=[round(float(v),4) for v in (a**2.2).mean(0)],**k)
op=lambda p,s:Image.open(p).convert('RGB').resize((s,s),Image.LANCZOS)
def pbr(n,d,no,a,s,rough=None):
    D=np.asarray(op(d,s))/255.; N=np.asarray(op(no,s))/255.
    if a: A=np.asarray(op(a,s))/255.; ao,r=A[...,0:1],A[...,1]
    else: ao=1; r=np.asarray(op(rough,s))[...,0]/255.
    im(n+'_d',Image.fromarray(np.uint8(np.clip(D*(.35+.65*ao),0,1)*255)),82); im(n+'_n',Image.fromarray(np.uint8(np.stack([N[...,0],N[...,1],r],-1)*255)),84,1)
for n,s in dict(snow=1024,asphalt=1024,brick=1024,concrete=1024,facade=1024,facade2=1024,marble=1024,wood=1024,bark=512,metal=1024,rock=1024,fabric=512,pave=1024).items(): pbr(n,f'ph/{n}_d.jpg',f'ph/{n}_n.jpg',f'ph/{n}_a.jpg',s)
T=lambda m,n:f'ph/{m}/textures/{n}'
for k,m,s in (('gothic','gothic_statue',1024),('horse','horse_statue_01',1024),('lamp','street_lamp_01',512),('rat','street_rat',512),('crate','wooden_crate_02',512),('stove','barrel_stove',512)): pbr(k,T(m,m+'_diff_1k.jpg'),T(m,m+'_nor_gl_1k.jpg'),T(m,m+'_arm_1k.jpg'),s)
pbr('bust',T('marble_bust_01','marble_bust_01_diff_1k.jpg'),T('marble_bust_01','marble_bust_01_nor_gl_1k.jpg'),None,1024,T('marble_bust_01','marble_bust_01_rough_1k.jpg'))
im('uaz_d',op('dl/uaz/x/UazTex.png',1024),88); im('uazw_d',op('dl/uaz/x/Wheel.png',256)); im('wolf_d',op('dl/wolf/x/dog2Color.png',1024)); im('wolf_n',op('dl/wolf/x/dog2Normal.png',1024),84,1); im('mutant_d',op(glob.glob('dl/mutant/tex.*')[0],1024),86)
d=Image.open('ph/fir/twigs_diff.png').convert('RGB'); a=Image.open('ph/fir/twigs_alpha.png').convert('L').resize(d.size); d=d.crop((0,0,d.width,d.height)); D=np.asarray(d).astype(float); A=np.asarray(a)/255.
from PIL import ImageFilter
bl=np.asarray(Image.fromarray(np.uint8(D*A[...,None])).filter(ImageFilter.GaussianBlur(9))).astype(float); bw=np.asarray(Image.fromarray(np.uint8(A*255)).filter(ImageFilter.GaussianBlur(9))).astype(float)/255; fill=bl/np.maximum(bw[...,None],.02); C=np.where(A[...,None]>.3,D,np.clip(fill,0,255)); tw=Image.fromarray(np.uint8(np.dstack([C,A*255])),'RGBA').crop((192,30,1024,860)).resize((1024,1024),Image.LANCZOS); im('twig_d',tw,86)
add('street_hdr',open('ph/street.hdr','rb').read(),t='hdr')
for f in sorted(glob.glob('xm/*.xm')): add(os.path.basename(f)[:-3],open(f,'rb').read(),t='xm')
j=json.dumps(H,separators=(',',':')).encode(); j+=b' '*(-len(j)%4); open(out,'wb').write(struct.pack('<I',len(j))+j+B)
print('pack MB',len(B)/1e6,{t:round(sum(v['l'] for v in H.values() if v['t']==t)/1e6,2) for t in('img','xm','hdr')})
