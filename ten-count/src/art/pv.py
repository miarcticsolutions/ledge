import bpy,numpy as np,sys
from mathutils import Vector
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
def mesh(name,v,f,uv=None,mat=None,smooth=True):
    m=bpy.data.meshes.new(name); m.from_pydata([tuple(x) for x in v],[],[tuple(x) for x in f]); 
    if uv is not None:
        u=m.uv_layers.new(name='UVMap'); u.data.foreach_set('uv',np.asarray(uv,np.float32).ravel())
    if smooth: m.shade_smooth()
    m.update(); o=bpy.data.objects.new(name,m); bpy.context.collection.objects.link(o)
    if mat: m.materials.append(mat)
    return o
def material(name,color=(.8,.8,.8),rough=.5,tex=None,**k):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*color,1); b.inputs['Roughness'].default_value=rough
    for a,x in k.items(): b.inputs[a.replace('_',' ')].default_value=x
    if tex:
        t=m.node_tree.nodes.new('ShaderNodeTexImage'); t.image=tex if not isinstance(tex,str) else bpy.data.images.load(tex); m.node_tree.links.new(t.outputs[0],b.inputs['Base Color'])
    return m
def light(loc,to,e,size=1,color=(1,1,1),kind='AREA'):
    l=bpy.data.lights.new('l',kind); l.energy=e; l.color=color
    if kind=='AREA': l.size=size
    o=bpy.data.objects.new('l',l); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); bpy.context.collection.objects.link(o); return o
def shot(path,loc,to,lens=50,res=(500,800),spp=24,bg=(.05,.055,.065)):
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=spp; s.cycles.use_denoising=True; s.cycles.device='CPU'
    if not s.world: s.world=bpy.data.worlds.new('w')
    s.world.use_nodes=True; n=s.world.node_tree.nodes.get('Background') or s.world.node_tree.nodes.new('ShaderNodeBackground'); n.inputs[0].default_value=(*bg,1)
    c=bpy.data.cameras.new('c'); c.lens=lens; o=bpy.data.objects.new('c',c); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); bpy.context.collection.objects.link(o)
    s.camera=o; s.render.resolution_x,s.render.resolution_y=res; s.render.filepath=path; s.render.image_settings.file_format='PNG'; bpy.ops.render.render(write_still=True)
