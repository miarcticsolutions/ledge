from t2 import *; import pickle
o,B=hires(2)
import bmesh
bm=bmesh.new(); bm.from_mesh(o.data); top=-.60
g=[f for f in bm.faces if f.calc_center_median().z>top or f.calc_center_median().x<0]; bmesh.ops.delete(bm,geom=g,context='FACES')
bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary]); 
m=bpy.data.meshes.new('boot'); bm.to_mesh(m); b=bpy.data.objects.new('boot',m); bpy.context.collection.objects.link(b)
bpy.context.view_layer.objects.active=b; bpy.ops.object.select_all(action='DESELECT'); b.select_set(True)
def ap(t,**k):
    x=b.modifiers.new('m',t); [setattr(x,a,v) for a,v in k.items()]; bpy.ops.object.modifier_apply(modifier='m')
ap('REMESH',mode='VOXEL',voxel_size=.0045); ap('DISPLACE',strength=.018,mid_level=0); ap('REMESH',mode='VOXEL',voxel_size=.0045); ap('SMOOTH',factor=.5,iterations=22); ap('DISPLACE',strength=-.003,mid_level=0)
n=len(b.data.vertices); c=np.empty(n*3); b.data.vertices.foreach_get('co',c); c=c.reshape(-1,3); lo=c[:,2].min(); h=c[:,2]-lo
# sole: flatten and flare
f=c[:,2]<lo+.022; ctr=c[f].mean(0); 
c[h<.010,2]=lo; s=(h<.020)
d=c[:,:2]-ctr[:2]; 
b.data.vertices.foreach_set('co',c.ravel()); b.data.update(); nn=np.empty(n*3); b.data.vertices.foreach_get('normal',nn); nn=nn.reshape(-1,3)
xy=nn[:,:2]/(np.linalg.norm(nn[:,:2],axis=1,keepdims=True)+.2); c[s,:2]+=xy[s]*.005
an=B['foot.L']['head']*.1; toe=c[h<.05][c[h<.05][:,1].argmin()]
col=np.tile(np.array([.36,.012,.014]),(n,1)); col[h<.021]=(.72,.70,.66)
hid=pickle.load(open('trunks.pkl','rb')) and None
# front lacing panel: tongue + laces
fw=toe-np.array([an[0],-an[2],0]); fw[2]=0; fw/=np.linalg.norm(fw); sd=np.array([fw[1],-fw[0],0])
q=(c-np.array([an[0],-an[2],0])); lat=q@sd; fr=nn@fw+nn[:,2]*.8
ton=(np.abs(lat-.0)<.017)&(fr>.35)&(h>.075)&(h<.33); col[ton]=(.62,.60,.56)
arc=h+ (q@fw)*-.4; lace=ton&((arc%.022)<.008); col[lace]=(.85,.84,.8); c[lace]+=nn[lace]*.0025
stripe=(h>.045)&(np.abs(nn@fw)<.45)&(np.abs(((h*1.0+(q@fw)*.55)%.11)-.055)<.009)&(h<.2); col[stripe]=(.72,.70,.66)
b.data.vertices.foreach_set('co',c.ravel()); b.data.update(); 
F=[tuple(p.vertices) for p in b.data.polygons]; pickle.dump(dict(V=c,F=F,col=col,top=top),open('boot.pkl','wb')); print(n,len(F),c.min(0),c.max(0))
a=b.data.color_attributes.new('Col','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.c_[col,np.ones(n)].astype(np.float32).ravel()); b.data.shade_smooth()
b.data.materials.clear(); from glove import colmat; b.data.materials.append(colmat())
light((1.6,-1.6,.6),(.2,0,-.8),60,.6);light((-1,-1.2,.2),(.2,0,-.8),40,.7,(.7,.85,1))
shot('/tmp/d.png',(.9,-.9,-.35),(.2,0,-.72),50,(560,560))
from PIL import Image
q=Image.new('RGB',(2240,560));[q.paste(Image.open(f'/tmp/{c}.png').convert('RGB'),(i*560,0)) for i,c in enumerate('abcd')];q.save('/tmp/s.png')
