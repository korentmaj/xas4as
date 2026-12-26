import bpy,sys,os,math,numpy as np
sys.path.insert(0,os.getcwd()); import xm
from mathutils import Vector,Matrix
def opn(p):
    if p.endswith('.blend'): bpy.ops.wm.open_mainfile(filepath=os.path.abspath(p),use_scripts=False)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        (bpy.ops.import_scene.fbx if p.lower().endswith('fbx') else bpy.ops.import_scene.gltf)(filepath=os.path.abspath(p))
def meshes(): return [o for o in bpy.context.scene.objects if o.type=='MESH' and o.name!='Icosphere']
def grab(o,ang=40,dec=0,sub=0):
    """vrne (pos,nor,uv,mat,col) po vogalih trikotnikov, svetovne koordinate"""
    dg=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(dg); m=bpy.data.meshes.new_from_object(e); t=bpy.data.objects.new('tmp',m); bpy.context.scene.collection.objects.link(t); t.matrix_world=o.matrix_world.copy()
    for p in m.polygons: p.use_smooth=True
    if sub: q=t.modifiers.new('s','SUBSURF'); q.levels=sub
    if dec and len(m.polygons)>dec: q=t.modifiers.new('d','DECIMATE'); q.ratio=dec/len(m.polygons)
    if sub:
        m.set_sharp_from_angle(angle=math.radians(ang)); import bmesh; b=bmesh.new(); b.from_mesh(m); cr=b.edges.layers.float.get('crease_edge') or b.edges.layers.float.new('crease_edge')
        for ed in b.edges:
            if not ed.smooth or ed.is_boundary: ed[cr]=.85
        b.to_mesh(m); b.free()
    if sub or dec: m=bpy.data.meshes.new_from_object(t.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    for p in m.polygons: p.use_smooth=True
    if ang<180: m.set_sharp_from_angle(angle=math.radians(ang))
    m.calc_loop_triangles(); nt=len(m.loop_triangles); L=np.zeros(nt*3,int); m.loop_triangles.foreach_get('loops',L); VI=np.zeros(nt*3,int); m.loop_triangles.foreach_get('vertices',VI); MI=np.zeros(nt,int); m.loop_triangles.foreach_get('material_index',MI)
    co=np.zeros(len(m.vertices)*3); m.vertices.foreach_get('co',co); co=co.reshape(-1,3); N=np.zeros(len(m.loops)*3); m.corner_normals.foreach_get('vector',N); N=N.reshape(-1,3); uv=np.zeros((len(m.loops),2))
    if m.uv_layers.active: q=np.zeros(len(m.loops)*2); m.uv_layers.active.data.foreach_get('uv',q); uv=q.reshape(-1,2)
    W=np.array(t.matrix_world); P=co[VI]@W[:3,:3].T+W[:3,3]; R=np.linalg.inv(W[:3,:3]); Nn=N[L]@R; Nn/=np.linalg.norm(Nn,axis=1,keepdims=True)+1e-9
    if np.linalg.det(W[:3,:3])<0: P=P.reshape(-1,3,3)[:,::-1].reshape(-1,3); Nn=Nn.reshape(-1,3,3)[:,::-1].reshape(-1,3); L=L.reshape(-1,3)[:,::-1].reshape(-1)
    names=[(s.material.name if s.material else 'none') for s in o.material_slots] or ['none']; MN=np.array([names[min(i,len(names)-1)] for i in MI]); bpy.data.objects.remove(t); return P,Nn,uv[L],MN
def cat(l): return tuple(np.concatenate([x[i] for x in l]) for i in range(4))
yup=lambda P:np.stack([P[:,0],P[:,2],-P[:,1]],1)
def emit(name,d,uv=True,cols=None,extra=None,roles=None):
    P,N,U,M=d; r=np.array([roles(m) if roles else m for m in M]); order=[];G=[]
    for g in sorted(set(r)): i=np.where(r==g)[0]; G.append([g,len(order)*3,len(i)*3]); order+=list(i)
    ix=(np.array(order)[:,None]*3+np.arange(3)).reshape(-1); A=[np.round(P[ix],5),np.round(N[ix],3)]
    if uv:A.append(np.round(U[ix],5))
    if cols is not None:A.append(cols[ix])
    K=np.concatenate(A,1); _,f,inv=np.unique(K,axis=0,return_index=True,return_inverse=True); K=K[f]; a={'position':K[:,:3].astype(np.float32),'normal':xm.n8(K[:,3:6])}; o=6
    if uv:a['uv']=K[:,6:8].astype(np.float32);o=8
    if cols is not None:a['color']=xm.u8(K[:,o:o+3])
    xm.write(name,a,inv.reshape(-1),G,extra)
def rotz(P,a): c,s=math.cos(a),math.sin(a); return P@np.array([[c,s,0],[-s,c,0],[0,0,1]])
def car(name,path,L,wheelobjs,rot,roles,skip=(),sub=0,length_axis=1):
    opn(path); B=[];W=[]
    for o in meshes():
        if o.name in skip: continue
        d=grab(o,38,0,0 if o.name in wheelobjs else sub); d=(rotz(d[0],rot),rotz(d[1],rot),d[2],np.array([o.name+'/'+m for m in d[3]])); (W if o.name in wheelobjs else B).append(d)
    b=cat(B);w=cat(W); allp=np.concatenate([b[0],w[0]]); lo,hi=allp.min(0),allp.max(0); s=L/(hi[1]-lo[1]); off=np.array([(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,w[0][:,2].min()]); f=lambda d:((d[0]-off)*s,d[1],d[2],d[3]); b=f(b);w=f(w)
    c=w[0].reshape(-1,3,3).mean(1); C=[]
    for sx in (-1,1):
        for sy in (-1,1):
            k=(np.sign(c[:,0])==sx)&(np.sign(c[:,1])==sy); q=np.repeat(k,3); p=w[0][q]; C.append([(p[:,0].min()+p[:,0].max())/2,(p[:,1].min()+p[:,1].max())/2,(p[:,2].min()+p[:,2].max())/2,(p[:,2].max()-p[:,2].min())/2,p[:,0].max()-p[:,0].min()])
            if sx==1 and sy==-1: one=((w[0][q]-np.array(C[-1][:3])),w[1][q],w[2][q],w[3][k])
    ext={'wheels':[[round(float(a),3) for a in (x,z,-y,r,t)] for x,y,z,r,t in C],'size':[round(float(v),3) for v in (b[0].max(0)-b[0].min(0))]}
    emit('car_'+name,(yup(b[0]),yup(b[1]),b[2],b[3]),True,None,ext,roles); emit('wheel_'+name,(yup(one[0]),yup(one[1]),one[2],one[3]),True,None,None,lambda m:'metal' if 'Metal' in m else 'tire'); print(ext,flush=True)
def prop(name,path,h,dec,rot=0,only=None,ang=60,pal=None):
    opn(path); l=[]
    for o in meshes():
        if only and only not in o.name: continue
        l.append(grab(o,ang,dec))
    P,N,U,M=cat(l); P=rotz(P,rot);N=rotz(N,rot); lo,hi=P.min(0),P.max(0); s=h/(hi[2]-lo[2]); P=(P-np.array([(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,lo[2]]))*s; cols=None
    if pal:
        from PIL import Image; im=np.asarray(Image.open(pal).convert('RGB'))/255.; c=np.repeat(U.reshape(-1,3,2).mean(1),3,0); cols=im[np.clip(((1-c[:,1]%1)*im.shape[0]).astype(int),0,im.shape[0]-1),np.clip((c[:,0]%1*im.shape[1]).astype(int),0,im.shape[1]-1)]**2.2
    emit(name,(yup(P),yup(N),U,M if not pal else np.full(len(M),'v')),not pal,cols)
job=sys.argv[1]; h=math.pi/2
if job=='cars1':
    car('topolino','dl/topolino/t.blend',3.5,['Circle'],h,lambda m:'seat' if m.startswith(('Circle.002','Plane.001')) else 'light' if m.startswith('Circle.001/Material.002') else 'chrome' if m.startswith('Cube') else 'glass' if m.endswith('Material.002') else 'paint',sub=1)
    car('sskl','dl/sskl/t.blend',4.3,['SsklWheelsFront','SsklWheelsRear'],h,lambda m:'light' if 'SsklLights' in m.split('/')[1] and 'Yellow' not in m else 'glass' if 'Glas' in m else 'tire' if 'Tires' in m else 'chrome' if 'Metal' in m or 'Grill' in m else 'seat' if 'Seat' in m or 'Steer' in m else 'paint',sub=1)
if job=='cars2':
    car('modelt','dl/modelt/t.blend',3.6,['ModelTWheelsRear','ModelTWheelsFront'],h,lambda m:'tail' if 'Backlight' in m else 'light' if 'LightsFront' in m and 'Metal' in m else 'glass' if 'Glas' in m else 'tire' if 'Tires' in m else 'chrome' if 'Metal' in m else 'seat' if 'Seat' in m else 'roof' if 'Roof' in m else 'paint',sub=1)
    car('w136','dl/w136/t.blend',4.7,['Circle.001'],-h,lambda m:'light' if m.startswith('Circle/Material.001') else 'roof' if m.startswith('Plane.002') else 'seat' if m.startswith('Plane.001') else 'glass' if m.endswith('Material.001') else 'paint',sub=1)
    car('uaz','dl/uaz/x/uaz_452.fbx',4.2,['WheelLF','WheelRF','WheelLB','WheelRB'],math.pi,lambda m:'chrome' if 'License' in m else 'tex')
if job=='props1':
    for n,a in dict(gothic=('ph/gothic_statue/m.gltf',4.2,9000),bust=('ph/marble_bust_01/m.gltf',1.6,6000),horse=('ph/horse_statue_01/m.gltf',4,8000)).items(): prop(n,*a)
if job=='props2':
    for n,a in dict(lamp=('ph/street_lamp_01/m.gltf',5,1500),rat=('ph/street_rat/m.gltf',.12,2500),hydrant=('ph/fire_hydrant/m.gltf',.85,2500),can=('ph/metal_trash_can/m.gltf',1,2500),crate=('ph/wooden_crate_02/m.gltf',.8,1500),stove=('ph/barrel_stove/m.gltf',1.35,3500)).items(): prop(n,*a)
if job=='kenney':
    B='dl/holiday/x/Models/GLB format/'; pal=B+'Textures/colormap.png'
    for f,hh in {'present-a-cube':.85,'present-b-cube':.85,'present-a-round':.8,'present-b-rectangle':.7,'snowman-hat':2.2,'nutcracker':3.4,'reindeer':1.9,'sled-long':1.3,'gingerbread-man':1.5,'wreath-decorated':.9,'train-locomotive':1.9,'train-wagon':1.5,'lantern-hanging':.6,'candy-cane-red':2.5}.items(): prop('k_'+f,B+f+'.glb',hh,0,0,None,35,pal)
