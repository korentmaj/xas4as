import bpy,bmesh,json,struct,numpy as np,sys,xm
from scipy.spatial import cKDTree
def rd(f):
    b=open(f,'rb').read(); l=struct.unpack('<I',b[:4])[0]; h=json.loads(b[4:4+l]); B=b[4+l:]; T={'f4':'<f4','i1':'i1','u1':'u1','u2':'<u2','u4':'<u4','i2':'<i2'}
    g=lambda q:np.frombuffer(B,T[q[0]],q[1]*q[3],q[2]).reshape(-1,q[1]); return {k:g(v) for k,v in h['a'].items()},g(h['i']).reshape(-1,3),h['x']
def dec(o,tris):
    m=o.modifiers.new('d','DECIMATE'); m.ratio=tris/max(1,sum(len(p.vertices)-2 for p in o.data.polygons)); m.use_collapse_triangulate=True; bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='d')
def arr(o):
    me=o.data; v=np.empty(len(me.vertices)*3); me.vertices.foreach_get('co',v); me.calc_loop_triangles(); t=np.empty(len(me.loop_triangles)*3,int); me.loop_triangles.foreach_get('vertices',t); return v.reshape(-1,3),t.reshape(-1,3)
for name in('body_m','body_f'):
    A,I,x=rd(f'char/{name}0.xm'); P=A['position'].astype(float); used=np.unique(I); nb=len(x['bones']); W=np.zeros((len(P),nb)); np.add.at(W,(np.arange(len(P))[:,None],A['skinIndex']),A['skinWeight']/255.)
    bpy.ops.wm.read_factory_settings(use_empty=True); me=bpy.data.meshes.new('b'); me.from_pydata(P.tolist(),[],I.tolist()); o=bpy.data.objects.new('b',me); bpy.context.collection.objects.link(o); bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-4); bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary],sides=0); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    bpy.context.view_layer.objects.active=o; m=o.modifiers.new('r','REMESH'); m.mode='VOXEL'; m.voxel_size=.0065; bpy.ops.object.modifier_apply(modifier='r'); v,t=arr(o); print(name,'remesh',len(v),len(t),flush=True)
    # glajenje: utori lutke izginejo, roke ostanejo ostre
    from scipy.sparse import coo_matrix,diags
    E=np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]); E=np.concatenate([E,E[:,::-1]]); L=coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),(len(v),)*2).tocsr(); L.data[:]=1; L=diags(1/np.asarray(L.sum(1)).ravel())@L
    k=np.where(np.abs(v[:,0])>(.72 if name=='body_m' else .625),.06,.62)[:,None]
    for i in range(26): v=v+(L@v-v)*k; v=v+(L@v-v)*-.52*k
    o.data.vertices.foreach_set('co',v.ravel()); o.data.update()
    T=cKDTree(P[used]); 
    def skin(v):
        d,i=T.query(v,k=10); w=1/(d+.004)**2; w/=w.sum(1,keepdims=True); return (W[used][i]*w[...,None]).sum(1)
    dec(o,15000); v,t=arr(o); w=skin(v); E=np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]); E=np.concatenate([E,E[:,::-1]]); L=coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),(len(v),)*2).tocsr(); L.data[:]=1; L=diags(1/np.asarray(L.sum(1)).ravel())@L
    q=(np.abs(v[:,0])<(.70 if name=='body_m' else .605))[:,None]
    for i in range(3): w=np.where(q,.5*w+.5*(L@w),w)
    fn=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]); n=np.zeros_like(v); [np.add.at(n,t[:,j],fn) for j in range(3)]; n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12
    # zunanjost: normala mora kazati stran od središča
    c=v.mean(0); 
    if (fn*(v[t[:,0]]-c)).sum()<0: t=t[:,::-1]; n=-n; print('obrnjeno')
    J=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,J,1); ww/=ww.sum(1,keepdims=True); w8=np.round(ww*255).astype(int); w8[:,0]+=255-w8.sum(1)
    xm.write(name,{'position':v.astype(np.float32),'normal':xm.n8(n),'skinIndex':J.astype(np.uint8),'skinWeight':w8.astype(np.uint8)},t,None,{'bones':x['bones'],'ib':x['ib']}); print(v.min(0).round(2),v.max(0).round(2))
