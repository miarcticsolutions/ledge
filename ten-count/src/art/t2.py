from sculpt import *; from pv import *
def hires(lv):
    reset(); v,vt,f,ft,fg=boxer(); B,_=skeleton(v)
    F=[i for i,g in enumerate(fg) if g=='body']
    sk=material('s',tex=TX+'skin_young_caucasian_male.jpg',rough=.4)
    o=mesh('b',YZ(v),[f[i] for i in F],np.array([vt[k] for i in F for k in ft[i]]),sk)
    m=o.modifiers.new('s','SUBSURF');m.levels=m.render_levels=lv; bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='s')
    me=o.data; n=len(me.vertices); c=np.empty(n*3);me.vertices.foreach_get('co',c); c=c.reshape(-1,3); nn=np.empty(n*3); me.vertices.foreach_get('normal',nn); nn=nn.reshape(-1,3)
    P=np.stack([c[:,0],c[:,2],-c[:,1]],-1)*10; N=np.stack([nn[:,0],nn[:,2],-nn[:,1]],-1)
    d=disp(P,N,B); me.vertices.foreach_set('co',(c+nn*d[:,None]*.1).ravel()); me.update(); me.shade_smooth(); return o,B
if __name__=='__main__':
    o,B=hires(2); print({k:np.round(B[k]['head'],2).tolist() for k in('root','upperleg01.L','spine01','neck01','head','upperarm01.L','lowerarm01.L','wrist.L','foot.L')})
    light((1.6,-1.6,2.9),(0,0,1),150,.6);light((-2,1.2,2.2),(0,0,1),140,.7,(.7,.85,1))
    shot('/tmp/a.png',(0,-2.4,.35),(0,0,.3),50,(560,760)); shot('/tmp/b.png',(1.5,-1.7,.6),(.05,0,.4),50,(560,760)); shot('/tmp/c.png',(.9,2.,.6),(0,0,.4),50,(560,760))
    from PIL import Image
    q=Image.new('RGB',(1680,760));[q.paste(Image.open(f'/tmp/{c}.png').convert('RGB'),(i*560,0)) for i,c in enumerate('abc')];q.save('/tmp/s.png')
