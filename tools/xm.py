import json,struct,numpy as np
def write(name,attrs,index,groups=None,extra=None):
    """attrs: {name: ndarray}; tip po dtype. Glava JSON + binarni del, poravnan na 4."""
    buf=bytearray();h={'a':{},'g':groups or [],'x':extra or {}}
    def put(a):
        while len(buf)%4: buf.append(0)
        o=len(buf);buf.extend(a.tobytes());return o
    for k,a in attrs.items():
        a=np.ascontiguousarray(a); h['a'][k]=[a.dtype.str[1:],a.shape[1] if a.ndim>1 else 1,put(a),int(a.shape[0])]
    idx=np.asarray(index).reshape(-1); n=len(next(iter(attrs.values()))); idx=idx.astype(np.uint16 if n<65536 else np.uint32); h['i']=[idx.dtype.str[1:],1,put(idx),len(idx)]
    j=json.dumps(h,separators=(',',':')).encode(); j+=b' '*(-len(j)%4)
    open(f'xm/{name}.xm','wb').write(struct.pack('<I',len(j))+j+bytes(buf)); print(name,'verts',n,'tris',len(idx)//3,'kB',(len(buf)+len(j))//1024,flush=True)
n8=lambda n:np.clip(np.round(n*127),-127,127).astype(np.int8)
u8=lambda c:np.clip(np.round(c*255),0,255).astype(np.uint8)
