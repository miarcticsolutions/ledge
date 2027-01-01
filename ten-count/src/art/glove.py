from pv import *; import numpy as np
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter
# metres. +y punch direction, +z back of hand, +x thumb side. Origin = knuckle centre of the fist inside.
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def ell(p,c,r): q=(p-np.array(c))/np.array(r); l=np.linalg.norm(q,axis=-1); return (l-1)*min(r)
def cap(p,a,b,ra,rb):
    a=np.array(a);b=np.array(b); t=np.clip(((p-a)@(b-a))/((b-a)@(b-a)),0,1); return np.linalg.norm(p-a-t[...,None]*(b-a),axis=-1)-(ra+(rb-ra)*t)
def rbox(p,c,h,r): q=np.abs(p-np.array(c))-(np.array(h)-r); return np.linalg.norm(np.maximum(q,0),axis=-1)+np.minimum(q.max(-1),0)-r
def sdf(p):
    d=rbox(p,(-.004,-.004,.004),(.063,.066,.050),.046)          # padded fist
    d=smin(d,ell(p,(-.004,.012,.022),(.064,.062,.040)),.03)      # crown over the knuckles
    d=smin(d,ell(p,(-.004,-.065,.006),(.052,.062,.044)),.035)    # back of the hand
    d=smin(d,cap(p,(-.002,-.10,0),(-.002,-.215,0),.041,.050),.022)# wrist and cuff
    th=cap(p,(.050,-.075,-.012),(.070,-.010,-.020),.024,.0255); th=smin(th,cap(p,(.070,-.010,-.020),(.057,.028,-.026),.0255,.021),.012)
    d=smin(d,th,.009)
    d=np.maximum(d,-(ell(p,(-.004,-.035,-.066),(.040,.045,.022))))# palm hollow
    d=np.maximum(d,-(p[...,1]+.212))                              # cuff opening
    d=np.maximum(d,-cap(p,(-.002,-.30,0),(-.002,-.185,0),.041,.036))
    return d
def lines(p):
    x,y,z=p.T; g=lambda v,s:np.exp(-(v/s)**2); out=np.zeros(len(p)); seam=np.zeros(len(p))
    s1=z+.010+.10*np.maximum(0,y+.02)**1.3*1.2                     # side seam around the fist
    on=(y>-.12); seam=np.maximum(seam,on*g(s1,.0016)); out+=on*(.0013*g(s1-.0035,.0022)-.0016*g(s1,.0016))
    s2=y+.118; seam=np.maximum(seam,g(s2,.0016)); out+=-.0018*g(s2,.0018)+.001*g(np.abs(s2)-.005,.002)   # wrist seam
    for yy in(-.128,-.198): out+=-.0014*g(y-yy,.0014)
    strap=(y<-.133)&(y>-.193); out+=.0018*strap
    # soft creases where the padding folds
    fold=g(y+.045+.25*(x+.0)**2*8,.010)*(z>.0)*np.clip(z/.03,0,1); out+=-.0016*fold
    rng=np.sin(x*95+np.sin(y*60)*1.6)*np.sin(y*80+np.sin(z*70)); out+=.00045*rng*(y>-.12)
    return out,seam,strap
def build():
    st=.0021; ax=[np.arange(a,b,st) for a,b in((-.085,.115),(-.23,.085),(-.075,.075))]
    P=np.stack(np.meshgrid(*ax,indexing='ij'),-1); d=sdf(P.reshape(-1,3)).reshape(P.shape[:3]); d=gaussian_filter(d,.9)
    v,f,_,_=marching_cubes(d,0,spacing=(st,)*3); v+=[a[0] for a in ax]; f=f[:,::-1]
    hi=mesh('gh',v,f); n=np.empty(len(v)*3); hi.data.vertices.foreach_get('normal',n); n=n.reshape(-1,3)
    if ((v-[0,-.05,0])*n).sum(1).mean()<0: hi.data.flip_normals(); n=-n
    lo=hi.copy(); lo.data=hi.data.copy(); lo.name='gl'; bpy.context.collection.objects.link(lo)
    o,seam,strap=lines(v); hi.data.vertices.foreach_set('co',(v+n*o[:,None]).ravel()); hi.data.update()
    leather=np.array([.42,.012,.014]); c=np.tile(leather,(len(v),1)); c*=(1-.55*seam)[:,None]
    c[strap]=(.72,.70,.66); c[(v[:,1]<-.198)]=(.03,.03,.032); inner=(np.hypot(v[:,0]+.002,v[:,2])<.043)&(v[:,1]<-.16); c[inner]=(.02,.02,.02)
    a=hi.data.color_attributes.new('Col','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.c_[c,np.ones(len(v))].astype(np.float32).ravel())
    m=lo.modifiers.new('d','DECIMATE'); m.ratio=3600/len(f); bpy.context.view_layer.objects.active=lo; bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.ops.object.modifier_apply(modifier='d')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.25,island_margin=.012); bpy.ops.object.mode_set(mode='OBJECT'); lo.data.shade_smooth()
    return hi,lo
def leather(m,scale=520,strength=.25):
    t=m.node_tree; b=t.nodes['Principled BSDF']; v=t.nodes.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value=scale; v.feature='DISTANCE_TO_EDGE'
    tc=t.nodes.new('ShaderNodeTexCoord'); t.links.new(tc.outputs['Object'],v.inputs['Vector']); bp=t.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=strength; bp.inputs['Distance'].default_value=.0006
    t.links.new(v.outputs['Distance'],bp.inputs['Height']); t.links.new(bp.outputs[0],b.inputs['Normal'])
def colmat():
    m=material('gl',rough=.32); a=m.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name='Col'; m.node_tree.links.new(a.outputs[0],m.node_tree.nodes['Principled BSDF'].inputs['Base Color']); return m
if __name__=='__main__':
    reset(); hi,lo=build(); m=colmat(); leather(m); hi.data.materials.append(m); print(len(hi.data.vertices),len(lo.data.polygons))
    lo.location=(.26,0,0); lo.data.materials.clear(); lo.data.materials.append(material('x',(.42,.012,.014),.32))
    light((.6,.5,.9),(0,0,0),14,.35);light((-.8,.3,.4),(0,0,0),12,.3,(.7,.85,1));light((.3,-.9,.5),(0,0,0),8,.3)
    shot('/tmp/a.png',(.35,.62,.28),(.08,-.06,0),50,(840,560)); shot('/tmp/b.png',(.55,-.5,.35),(.08,-.06,0),50,(840,560))
    from PIL import Image
    q=Image.new('RGB',(1680,560));[q.paste(Image.open(f'/tmp/{c}.png').convert('RGB'),(i*840,0)) for i,c in enumerate('ab')];q.save('/tmp/g.png')
