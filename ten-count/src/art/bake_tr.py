import sys; from t2 import *; import pickle, bmesh, glove as GL
from scipy.spatial import cKDTree
RES=int(sys.argv[1]) if len(sys.argv)>1 else 2048
def getv(me): n=len(me.vertices); a=np.empty(n*3); me.vertices.foreach_get('co',a); return a.reshape(-1,3)
def prin(m): return m.node_tree.nodes['Principled BSDF']
def skinbump(m):
    t=m.node_tree; tc=t.nodes.new('ShaderNodeTexCoord'); prev=None
    def bump(node,out,st,dist):
        nonlocal prev; b=t.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value=st; b.inputs['Distance'].default_value=dist; t.links.new(node.outputs[out],b.inputs['Height'])
        if prev: t.links.new(prev.outputs[0],b.inputs['Normal'])
        prev=b
    v=t.nodes.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value=780; t.links.new(tc.outputs['Object'],v.inputs['Vector']); bump(v,'Distance',.35,.0005)
    v=t.nodes.new('ShaderNodeTexNoise'); v.inputs['Scale'].default_value=260; v.inputs['Detail'].default_value=4; t.links.new(tc.outputs['Object'],v.inputs['Vector']); bump(v,0,.35,.0008)
    v=t.nodes.new('ShaderNodeTexNoise'); v.inputs['Scale'].default_value=38; v.inputs['Detail'].default_value=3; t.links.new(tc.outputs['Object'],v.inputs['Vector']); bump(v,0,.22,.004)
    t.links.new(prev.outputs[0],prin(m).inputs['Normal'])
def bake(hi,lo,name,ext=.012,res=RES):
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'
    sc.render.bake.use_selected_to_active=True; sc.render.bake.cage_extrusion=ext; sc.render.bake.max_ray_distance=ext*2.5; sc.render.bake.margin=12
    lm=bpy.data.materials.new('lm'); lm.use_nodes=True; lo.data.materials.clear(); lo.data.materials.append(lm); tn=lm.node_tree.nodes.new('ShaderNodeTexImage'); lm.node_tree.nodes.active=tn
    bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active=lo
    out={}
    def run(kind,spp,key):
        im=bpy.data.images.new(key,res,res,float_buffer=True); im.colorspace_settings.name='Non-Color'; tn.image=im; sc.cycles.samples=spp; bpy.ops.object.bake(type=kind); a=np.empty(res*res*4,np.float32); im.pixels.foreach_get(a); out[key]=a.reshape(res,res,4)[::-1,:,:3].copy()
    run('NORMAL',6,'n'); run('AO',40,'ao')
    em=bpy.data.materials.new('e'); em.use_nodes=True; nt=em.node_tree; g=nt.nodes.new('ShaderNodeNewGeometry'); e=nt.nodes.new('ShaderNodeEmission'); nt.links.new(g.outputs['Position'],e.inputs[0]); nt.links.new(e.outputs[0],nt.nodes['Material Output'].inputs[0])
    old=[s.material for s in hi.material_slots]; 
    for s in hi.material_slots: s.material=em
    # signed position: bake p+2
    ad=nt.nodes.new('ShaderNodeVectorMath'); ad.inputs[1].default_value=(2,2,2); nt.links.new(g.outputs['Position'],ad.inputs[0]); nt.links.new(ad.outputs[0],e.inputs[0]); run('EMIT',1,'p'); out['p']-=2
    for s,m in zip(hi.material_slots,old): s.material=m
    if hi.data.color_attributes.get('Col'):
        a=nt.nodes.new('ShaderNodeVertexColor'); a.layer_name='Col'; nt.links.new(a.outputs[0],e.inputs[0]); hi.material_slots[0].material=em; run('EMIT',4,'c')
    np.savez(f'bk_{name}.npz',**{k:v.astype(np.float16 if k!='p' else np.float32) for k,v in out.items()})
def geo(o):
    me=o.data; me.calc_loop_triangles(); uv=np.empty(len(me.loops)*2); me.uv_layers.active.data.foreach_get('uv',uv); uv=uv.reshape(-1,2); V=getv(me); nn=np.empty(len(me.loops)*3); me.corner_normals.foreach_get('vector',nn); nn=nn.reshape(-1,3)
    lv=np.empty(len(me.loops),int); me.loops.foreach_get('vertex_index',lv); tr=np.array([t.loops[:] for t in me.loop_triangles])
    key=np.c_[lv,np.round(uv*8192),np.round(nn*50)]; _,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel()
    return dict(p=V[lv[ix]],n=nn[ix],uv=uv[ix],vi=lv[ix],tri=inv[tr])
G_={}
# ---- body
hi,B0=hires(1); hv=getv(hi.data)
v,vt,f,ft,fg=boxer(); B,W=simplify(*skeleton(v)); F=[i for i,g in enumerate(fg) if g=='body']
used=sorted({k for i in F for k in f[i]}); assert used==list(range(len(used))); nb=len(used)
lov=hv[:nb]                                    # subdivision keeps the original points first
bn=list(B); Wm=np.zeros((nb,len(bn)))
for b,l in W.items():
    j=bn.index(b)
    for i,w in l.items():
        if i<nb: Wm[i,j]+=w
Wm/=np.maximum(Wm.sum(1,keepdims=True),1e-6)
hand=Wm[:,[bn.index('wrist.L'),bn.index('wrist.R')]].sum(1)>.75
wz=.219; Z=lov[:,2]
hide=hand|(Z<-.645)|((Z<wz-.045)&(Z>-.09)&(np.abs(lov[:,0])<.30)&~(Wm[:,[bn.index(b+s) for b in('upperarm01','upperarm02','lowerarm01','lowerarm02','wrist') for s in('.L','.R')]].sum(1)>.3))
uvh=lambda k:(vt[k,0]>.636)&(vt[k,1]>.14)&(vt[k,1]<.83)
HX,HY,HS=.632,.143,1/.69
sets={'body':[], 'head':[]}
for i in F:
    if all(hide[k] for k in f[i]): continue
    k=ft[i]; u=vt[k].mean(0); sets['head' if u[0]>.636 and .14<u[1]<.83 else 'body'].append(i)
hi.hide_render=True
tree=cKDTree(lov)
def transfer(P,k=12,smooth=.03):
    d,i=tree.query(P,k=k); w=np.exp(-(d/ (d[:,:1]+smooth))**2*2); w/=w.sum(1,keepdims=True); return (Wm[i]*w[...,None]).sum(1)
def lowpoly(hi,n,name,isl=.012,ang=1.2):
    lo=hi.copy(); lo.data=hi.data.copy(); bpy.context.collection.objects.link(lo); lo.modifiers.clear()
    m=lo.modifiers.new('d','DECIMATE'); lo.data.calc_loop_triangles(); m.ratio=n/len(lo.data.loop_triangles); bpy.context.view_layer.objects.active=lo; bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.ops.object.modifier_apply(modifier='d')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=ang,island_margin=isl); bpy.ops.object.mode_set(mode='OBJECT'); lo.data.shade_smooth(); return lo
# ---- trunks
T=pickle.load(open('trunks.pkl','rb')); h=mesh('th',T['V'],T['F']); s=h.modifiers.new('s','SUBSURF'); s.levels=2; bpy.context.view_layer.objects.active=h; bpy.ops.object.modifier_apply(modifier='s')
m=material('sat',(.8,.8,.8),.4); h.data.materials.append(m)
lo=lowpoly(h,5200,'trunks',.02,.9); g=geo(lo); wt=transfer(g['p'],24,.05); arm=[j for j,b in enumerate(bn) if 'arm' in b or 'wrist' in b]; wt[:,arm]=0; wt/=wt.sum(1,keepdims=True); g['w']=wt; G_['trunks']=g; bake(h,lo,'trunks',.012,RES//2); h.hide_render=True; bpy.data.objects.remove(lo)
old=pickle.load(open('geo.pkl','rb')); old['geo']['trunks']=G_['trunks']
e=old['geo']['eye']; tr=e['tri']; m=e['uv'][tr].mean(1); keep=~((m[:,0]>.86)&(m[:,1]<.14)); e['tri']=tr[keep]; print('eye tris',keep.sum())
pickle.dump(old,open('geo.pkl','wb'))
