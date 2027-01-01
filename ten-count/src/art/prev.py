from pv import *; import pickle,numpy as np
from mathutils import Matrix
G=pickle.load(open('geo.pkl','rb'))
def add(n,mirror=False,T=None,tx=None):
    g=G['geo'][n]; P=g['p'].copy(); tri=g['tri']
    if T is not None: P=T(P)
    if mirror: P=P*[-1,1,1]; tri=tri[:,::-1]
    m=bpy.data.materials.new(n); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; t=tx or n
    def im(s,cs):
        q=nt.nodes.new('ShaderNodeTexImage'); q.image=bpy.data.images.load(f'/home/claude/src/w/tx_{t}_{s}.jpg'); q.image.colorspace_settings.name=cs; return q
    nt.links.new(im('c','sRGB').outputs[0],b.inputs['Base Color'])
    if n!='eye':
        nm=nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(im('n','Non-Color').outputs[0],nm.inputs[1]); nt.links.new(nm.outputs[0],b.inputs['Normal'])
        s=nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(im('r','Non-Color').outputs[0],s.inputs[0]); nt.links.new(s.outputs[1],b.inputs['Roughness'])
    else: b.inputs['Roughness'].default_value=.08
    if n in('head','body'): b.inputs['Subsurface Weight'].default_value=.25; b.inputs['Subsurface Scale'].default_value=.006
    o=mesh(n,P,tri,g['uv'][tri].reshape(-1,2),m); return o
if __name__=='__main__':
    reset(); [add(n) for n in('head','body','trunks','boot','eye')]; add('boot',True)
    light((1.4,-1.4,2.3),(0,0,.4),110,.5,(1,.93,.82));light((-1.8,-.4,1.8),(0,0,.4),50,.7,(.7,.85,1));light((.8,1.8,1.8),(0,0,.5),120,.6)
    shot('/tmp/a.png',(0,-3.4,.3),(0,0,0),50,(560,900),bg=(.02,.022,.027)); shot('/tmp/b.png',(.28,-.72,.86),(.0,0,.80),60,(760,900),bg=(.02,.022,.027)); shot('/tmp/c.png',(-1.2,-1.4,.7),(0,0,.4),50,(700,900),bg=(.02,.022,.027))
    from PIL import Image
    q=Image.new('RGB',(2020,900));x=0
    for c in 'abc': i=Image.open(f'/tmp/{c}.png').convert('RGB'); q.paste(i,(x,0)); x+=i.width
    q.save('/tmp/s.png')
