"""The hall with its house lights on and rows of empty seats. Writes the picture all round you (arena.jpg) and the light it gives off (env.bin).
   python art/arena_light.py bg 4096 64 <work folder>      then the same with  env 1024 64
   Needs: pip install bpy pillow scipy"""
import sys,os,math,random;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));from pv import *;from mathutils import Quaternion;from PIL import Image;from scipy.ndimage import gaussian_filter
MODE,W_,SPP,OUT=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),sys.argv[4].rstrip('/')+'/';rnd=random.Random(7)
EX=1.1
def emis(name,c,s):
    m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; e=t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value=(*c,1); e.inputs[1].default_value=s; t.links.new(e.outputs[0],t.nodes['Material Output'].inputs[0]); return m
def box(c,s,m,rot=0): 
    x,y,z=[q/2 for q in s]; v=[(a*x,b*y,d*z) for a in(-1,1) for b in(-1,1) for d in(-1,1)]; f=[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
    o=mesh('b',v,f,mat=m,smooth=False); o.location=c; o.rotation_euler[2]=rot; return o
def cyl(a,b,r,m,n=10):
    a,b=Vector(a),Vector(b); d=b-a; q=d.to_track_quat('Z','Y'); v=[];f=[]
    for z in(0,d.length):
        for i in range(n): v.append(a+q@Vector((r*math.cos(2*math.pi*i/n),r*math.sin(2*math.pi*i/n),z)))
    f=[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]+[tuple(range(n))[::-1],tuple(range(n,2*n))]; return mesh('c',v,f,mat=m)
def img_plane(c,w,h,rot,path,s):
    v=[(-w/2,0,-h/2),(w/2,0,-h/2),(w/2,0,h/2),(-w/2,0,h/2)]; o=mesh('s',v,[(0,1,2,3)],[(0,0),(1,0),(1,1),(0,1)],smooth=False); o.location=c; o.rotation_euler[2]=rot
    m=bpy.data.materials.new('scr'); m.use_nodes=True; t=m.node_tree; e=t.nodes.new('ShaderNodeEmission'); e.inputs[1].default_value=s; i=t.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(path); t.links.new(i.outputs[0],e.inputs[0]); t.links.new(e.outputs[0],t.nodes['Material Output'].inputs[0]); o.data.materials.append(m); return o
reset(); CY=.35; HOUSE=2100
dark=material('dk',(.085,.095,.115),.7); metal=material('mt',(.42,.43,.45),.35,Metallic=.8); conc=material('cc',(.17,.175,.19),.7); wood=material('w',(.02,.02,.022),.4)
# ---- textures for screens
from PIL import Image,ImageDraw,ImageFont,ImageFilter
FN=os.environ.get('FONT','/usr/share/fonts/opentype/inter/Inter-Bold.otf')
def scr(path,w,h,fn): im=Image.new('RGB',(w,h),(6,8,14)); fn(im,ImageDraw.Draw(im)); im.save(path)
def cube(im,d):
    for y in range(h_:=im.height): d.line((0,y,im.width,y),fill=(int(20+70*(y/h_)),int(6+8*(y/h_)),int(14+8*y/h_)))
    d.text((512,170),'BOX OUT',font=ImageFont.truetype(FN,150),fill=(255,236,200),anchor='mm'); d.text((512,300),'CHAMPIONSHIP BOXING',font=ImageFont.truetype(FN,52),fill=(235,70,60),anchor='mm'); d.rectangle((60,380,964,470),fill=(150,18,22)); d.text((512,425),'ROUND BY ROUND  LIVE',font=ImageFont.truetype(FN,56),fill=(255,255,255),anchor='mm')
scr(OUT+'cube.png',1024,512,cube)
def led(im,d):
    x=30
    while x<im.width: d.text((x,34),'BOX OUT',font=ImageFont.truetype(FN,48),fill=(255,70,55),anchor='lm'); d.text((x+290,34),'CHAMPIONSHIP BOXING',font=ImageFont.truetype(FN,34),fill=(240,225,200),anchor='lm'); x+=760
scr(OUT+'led.png',3040,68,led)
# ---- bowl
FL=-1.22
def slab(r0,r1,z,m,n=72,zz=None):
    v=[];f=[]
    def pt(r,a): # rounded rectangle-ish rings
        c,s=math.cos(a),math.sin(a); k=(abs(c)**4+abs(s)**4)**(-.25); return (r*c*k,CY+r*s*k)
    for i in range(n): a=2*math.pi*i/n; v+= [(*pt(r0,a),z),(*pt(r1,a),z),(*pt(r1,a),z+(zz or 0))]
    for i in range(n): j=(i+1)%n; f.append((3*i,3*j,3*j+1,3*i+1)[::-1]); f.append((3*i+1,3*j+1,3*j+2,3*i+2)[::-1])
    return mesh('sl',v,f,mat=m,smooth=False),pt
floor,pt=slab(0.01,9.6,FL,conc,zz=.5)
rows=[(5.35,FL),(6.25,FL),(7.15,FL),(8.05,FL),(8.95,FL)]
r,z=9.6,FL+.5
for k in range(17):
    if k==8: 
        slab(r,r+1.7,z,conc,zz=1.5); 
        r+=1.7; z+=1.5
    slab(r,r+.92,z,conc,zz=.42); rows.append((r+.42,z)); r+=.92; z+=.42
slab(r,r+3,z,dark,zz=9)
col=bpy.context.collection
# ---- seats: one folding chair, a few thousand times, in blocks with aisles between
def chair(m):
    V_=[];F_=[]
    def b(c,s,t=0):
        n=len(V_);x,y,z=[q/2 for q in s];ca,sa=math.cos(t),math.sin(t)
        for a in(-1,1):
            for e in(-1,1):
                for d in(-1,1):V_.append((c[0]+a*x,c[1]+e*y*ca-d*z*sa,c[2]+e*y*sa+d*z*ca))
        F_.extend([tuple(n+i for i in f) for f in((0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3))])
    b((0,0,.45),(.46,.42,.07));b((0,.23,.72),(.46,.06,.50),.14);b((-.25,.03,.34),(.04,.36,.62));b((.25,.03,.34),(.04,.36,.62))
    o=mesh('ch',V_,F_,mat=m,smooth=False);me=o.data;bpy.data.objects.remove(o);return me
SEATS=[chair(material(f'st{i}',c,.45)) for i,c in enumerate(((.035,.055,.12),(.042,.065,.14),(.17,.028,.032)))]
for k,(rr,zz) in enumerate(rows):
    n=900;P=[pt(rr,2*math.pi*i/n) for i in range(n+1)];d=0;last=0
    for i in range(n):
        d+=math.dist(P[i],P[i+1])
        if d-last<.60:continue
        last=d;x,y=P[i];a=math.atan2(y-CY,x);
        if abs(math.sin(4*a))<1.1/max(rr,1)*.5+.03:continue                      # aisles
        tx,ty=P[i+1][0]-x,P[i+1][1]-y;o=bpy.data.objects.new('s',SEATS[2 if k%22<5 and k<5 else (i*7+k)%2]);o.location=(x,y,zz);o.rotation_euler[2]=math.atan2(ty,tx);col.objects.link(o)
# ---- rig: square truss, lamps, video cube, speakers
RZ=6.3
def truss(a,b):
    a,b=Vector(a),Vector(b); d=(b-a); L=d.length; d.normalize(); s=d.cross(Vector((0,0,1))).normalized()*.19
    for p in((s,.19),(-s,.19),(s,-.19),(-s,-.19)): o=p[0]+Vector((0,0,p[1])); cyl(a+o,b+o,.026,metal,6)
    n=int(L/.42)
    for i in range(n):
        p=a+d*(L*i/n); q=a+d*(L*(i+1)/n)
        for u in(s,-s): cyl(p+u+Vector((0,0,.19*(-1)**i)),q+u+Vector((0,0,-.19*(-1)**i)),.011,metal,5)
E=3.9
for k in(-1,1): truss((-E-.3,CY+k*E,RZ),(E+.3,CY+k*E,RZ)); truss((k*E,CY-E-.3,RZ),(k*E,CY+E+.3,RZ)); truss((-E*2.6,CY+k*E*2.2,RZ+1.6),(E*2.6,CY+k*E*2.2,RZ+1.6)); truss((k*E*2.2,CY-E*2.6,RZ+1.6),(k*E*2.2,CY+E*2.6,RZ+1.6))
warm=emis('lamp',(1,.90,.74),75 ); blue=emis('lb',(.25,.45,1),26); redl=emis('lr',(1,.10,.07),20)
def lamp(p,to,m,r=.105):
    p,to=Vector(p),Vector(to); d=(to-p).normalized(); cyl(p-d*.30,p,r*1.18,dark,14); cyl(p,p+d*.012,r,m,16)
for i in range(8):
    t=(i-3.5)/3.5*E*.92
    for k in(-1,1): lamp((t,CY+k*E,RZ-.36),(t*.35,CY,0),warm); lamp((k*E,CY+t,RZ-.36),(0,CY+t*.35,0),warm)
def beam(p,to,c,s,r0,r1,L):
    p,to=Vector(p),Vector(to); d=(to-p).normalized(); q=d.to_track_quat('Z','Y'); v=[];f=[];uv=[];n=28
    for j in range(2):
        for i in range(n): a=2*math.pi*i/n; R_=(r0,r1)[j]; v.append(p+q@Vector((R_*math.cos(a),R_*math.sin(a),L*j)))
    for i in range(n): f.append((i,(i+1)%n,n+(i+1)%n,n+i)); uv+=[(0,0),(1,0),(1,1),(0,1)]
    o=mesh('bm',v,f,uv); m=bpy.data.materials.new('bm'); m.use_nodes=True; t=m.node_tree; N=t.nodes; L_=t.links; e=N.new('ShaderNodeEmission'); e.inputs[0].default_value=(*c,1); tr=N.new('ShaderNodeBsdfTransparent'); add=N.new('ShaderNodeAddShader'); u=N.new('ShaderNodeUVMap'); sp=N.new('ShaderNodeSeparateXYZ'); L_.new(u.outputs[0],sp.inputs[0])
    inv=N.new('ShaderNodeMath'); inv.operation='SUBTRACT'; inv.inputs[0].default_value=1; L_.new(sp.outputs[1],inv.inputs[1]); pw=N.new('ShaderNodeMath'); pw.operation='POWER'; pw.inputs[1].default_value=2.4; L_.new(inv.outputs[0],pw.inputs[0])
    lw=N.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value=.25; f1=N.new('ShaderNodeMath'); f1.operation='SUBTRACT'; f1.inputs[0].default_value=1; L_.new(lw.outputs[1],f1.inputs[1]); f2=N.new('ShaderNodeMath'); f2.operation='POWER'; f2.inputs[1].default_value=3; L_.new(f1.outputs[0],f2.inputs[0]); mu=N.new('ShaderNodeMath'); mu.operation='MULTIPLY'; L_.new(pw.outputs[0],mu.inputs[0]); L_.new(f2.outputs[0],mu.inputs[1]); m2=N.new('ShaderNodeMath'); m2.operation='MULTIPLY'; m2.inputs[1].default_value=s*.55; L_.new(mu.outputs[0],m2.inputs[0]); L_.new(m2.outputs[0],e.inputs[1])
    L_.new(e.outputs[0],add.inputs[0]); L_.new(tr.outputs[0],add.inputs[1]); L_.new(add.outputs[0],N['Material Output'].inputs[0]); o.data.materials.append(m); o.visible_diffuse=o.visible_glossy=o.visible_shadow=False
for k in range(4):
    for i in range(7):
        t=(i-3)/3*E*2.4; a=k*math.pi/2; c,s=math.cos(a),math.sin(a); b=E*2.2; p=(b*c-t*s,CY+b*s+t*c,RZ+1.25); to=(b*2.1*c-t*1.7*s,CY+b*2.1*s+t*1.7*c,1.5+rnd.uniform(-1,2)); u=(i+k)%3==0; lamp(p,to,redl if u else blue,.12); beam(p,to,(1,.12,.09) if u else (.22,.42,1),.16,.12,1.9,11)
        if i%2==0: light(p,to,520,.3,(1,.2,.14) if u else (.3,.5,1),'SPOT')
for q in range(4):
    a=q*math.pi/2; img_plane((17.2*math.sin(a),CY+17.2*math.cos(a),8.7),7.6,3.8,-a,OUT+'cube.png',1.5); box((17.45*math.sin(a),CY+17.45*math.cos(a),8.7),(8.0,.3,4.2),dark,-a)
    for t in(-3.2,3.2): cyl((17.4*math.sin(a)+t*math.cos(a),CY+17.4*math.cos(a)-t*math.sin(a),10.7),(17.4*math.sin(a)+t*math.cos(a),CY+17.4*math.cos(a)-t*math.sin(a),17),.04,dark,6)
for q in range(4):
    a=q*math.pi/2+math.pi/4
    for j in range(5): o=box((5.6*math.cos(a),CY+5.6*math.sin(a),RZ+3.2-j*.42),(1.1,.5,.38),dark,a+math.pi/2)
# ceiling structure, exit signs, wall wash
for i in range(-5,6): cyl((i*6,-32,17),(i*6,34,17),.16,dark,6); cyl((-34,CY+i*6,17.4),(34,CY+i*6,17.4),.12,dark,6)
box((0,CY,18.5),(90,90,.2),dark)
for q in range(8): a=(q+.5)*math.pi/4; box((25.6*math.cos(a),CY+25.6*math.sin(a),z+3.0),(.1,1.0,.32),emis('ex',(.05,1,.35),3),a)
# ---- ring (bounce light; seen by the camera only in env/floor modes)
def canvas_tex(path,N=2048,S=7.32):
    im=Image.new('RGB',(N,N),(196,192,183)); d=ImageDraw.Draw(im); px=N/S; c=N/2
    for r,w,colr in((1.18,.10,(150,24,28)),(1.02,.02,(150,24,28))): d.ellipse([c-r*px,c-r*px,c+r*px,c+r*px],outline=colr,width=int(w*px))
    d.text((c,c-.03*px),'BOX OUT',font=ImageFont.truetype(FN,int(.36*px)),fill=(28,30,36),anchor='mm'); d.text((c,c+.33*px),'CHAMPIONSHIP BOXING',font=ImageFont.truetype(FN,int(.105*px)),fill=(150,24,28),anchor='mm')
    e=3.05*px; d.rectangle([0,0,N,N],outline=(26,30,44),width=int((S/2-3.12)*px)); 
    for sx,sy,q in((-1,-1,(150,24,28)),(1,1,(30,52,130))): x=c+sx*e;y=c+sy*e; d.polygon([(x,y),(x-sx*1.0*px,y),(x,y-sy*1.0*px)],fill=q)
    a=np.asarray(im,np.float32)/255; from scipy.ndimage import gaussian_filter as g; r=np.random.default_rng(2)
    st=g(r.normal(size=(N,N)),40); st/=st.std(); st2=g(r.normal(size=(N,N)),9); st2/=st2.std(); w=r.normal(size=(N,N))
    a*=(1-.045*np.clip(st,0,3)-.02*np.clip(st2,0,3)+.012*w)[...,None]
    sc=Image.new('L',(N,N)); ds=ImageDraw.Draw(sc)
    for _ in range(520):
        q=r.normal(size=2)*N*.17+c; an=r.uniform(0,6.28); L=r.uniform(8,70); ds.arc([q[0]-L,q[1]-L,q[0]+L,q[1]+L],math.degrees(an),math.degrees(an)+r.uniform(10,50),fill=int(r.uniform(20,90)),width=int(r.uniform(1,5)))
    sc=g(np.asarray(sc,np.float32)/255,1.3); a*=(1-.55*sc)[...,None]; dr=np.zeros((N,N),np.float32)
    for _ in range(90): q=(r.normal(size=2)*N*.16+c).astype(int).clip(9,N-10); s_=r.uniform(1.5,5); dr[q[1],q[0]]=s_*s_*7
    a*=(1-.13*np.clip(g(dr,3)*1.,0,1))[...,None]                                             # sweat spots
    y,x=np.mgrid[0:N,0:N]; a*=(1+.022*np.sin(x*2*np.pi/3)*np.sin(y*2*np.pi/3))[...,None]
    Image.fromarray((a.clip(0,1)*255).astype(np.uint8)).save(path)
canvas_tex(OUT+'canvas.png'); ring=[]
cv=mesh('cv',[(-3.66,-3.66,0),(3.66,-3.66,0),(3.66,3.66,0),(-3.66,3.66,0)],[(0,1,2,3)],[(0,0),(1,0),(1,1),(0,1)],material('cv',tex=OUT+'canvas.png',rough=.85),False); cv.location=(0,CY,0); ring.append(cv)
ring.append(box((0,CY,-.62),(7.32,7.32,1.18),material('ap',(.03,.035,.06),.7)))
post=material('ps',(.55,.55,.57),.3,Metallic=1); rc=[material(f'r{i}',c,.4) for i,c in enumerate(((.45,.02,.025),(.75,.73,.70),(.75,.73,.70),(.03,.07,.35)))]
padc={(-1,1):rc[0],(1,-1):rc[3],(1,1):rc[1],(-1,-1):rc[1]}
for (sx,sy),m in padc.items(): ring.append(cyl((sx*3.33,CY+sy*3.33,-1.2),(sx*3.33,CY+sy*3.33,1.5),.057,post)); ring.append(box((sx*3.10,CY+sy*3.10,.86),(.13,.26,1.06),m,math.atan2(sy,sx)))
for i,h in enumerate((.46,.76,1.06,1.36)):
    for k in(-1,1): ring.append(cyl((-3.05,CY+k*3.05,h),(3.05,CY+k*3.05,h),.021,rc[i])); ring.append(cyl((k*3.05,CY-3.05,h),(k*3.05,CY+3.05,h),.021,rc[i]))
s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=SPP; s.cycles.use_denoising=True; s.cycles.max_bounces=4; s.cycles.diffuse_bounces=3; s.cycles.transparent_max_bounces=40; s.cycles.sample_clamp_indirect=4; s.view_settings.view_transform='Standard'
s.world=bpy.data.worlds.new('w'); s.world.use_nodes=True; bg=s.world.node_tree.nodes.get('Background') or s.world.node_tree.nodes.new('ShaderNodeBackground'); bg.inputs[0].default_value=(.05,.055,.065,1)
l=light((0,CY,RZ-.3),(0,CY,0),2600,5.2,(1,.92,.80)); l.data.spread=math.radians(84); l.visible_camera=False
for qx in(-1,0,1):
    for qy in(-1,0,1):
        if qx or qy:h_=light((qx*13,CY+qy*13,15.5),(qx*15,CY+qy*15,0),HOUSE,7,(1,.95,.88));h_.visible_camera=False
l2=light((0,CY,3),(0,CY,18),HOUSE*1.3,20,(.80,.88,1)); l2.visible_camera=False      # and up at the roof                           # house light so faces read
c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); col.objects.link(o); s.camera=o; s.render.image_settings.file_format='OPEN_EXR'; s.render.image_settings.color_depth='32'
c.type='PANO'; c.panorama_type='EQUIRECTANGULAR'; o.location=(0,0,1.6) if MODE=='bg' else (0,.72,1.35); o.rotation_euler=(math.pi/2,0,0); s.render.resolution_x=W_; s.render.resolution_y=W_//2
if MODE=='bg':
    for q in ring: q.visible_camera=False
s.render.filepath=OUT+MODE+'.exr'; bpy.ops.render.render(write_still=True)

def load(p): i=bpy.data.images.load(p); w,h=i.size; a=np.empty(w*h*4,np.float32); i.pixels.foreach_get(a); return a.reshape(h,w,4)[::-1,:,:3]
def aces(x): x=x*.6; return np.clip(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0,1)
def s8(x): return (np.where(x<=.0031308,x*12.92,1.055*np.maximum(x,1e-9)**(1/2.4)-.055)*255+np.random.default_rng(1).random(x.shape)).clip(0,255).astype(np.uint8)
HERE=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/'; a=load(OUT+MODE+'.exr')
if MODE=='env':
    a=np.stack([np.asarray(Image.fromarray(a[...,c]).resize((512,256),Image.BOX)) for c in range(3)],-1); a=np.minimum(a,60); a=np.roll(a,shift=-128,axis=1)[::-1]; q=np.ones((256,512,4),np.float16); q[...,:3]=a; open(HERE+'env.bin','wb').write(q.tobytes()); print('mean light',a.mean((0,1)))
else:
    H,Wd,_=a.shape; a=a[:int(H*140/180)]; k=Wd/6144; g=np.minimum(a,14); bl=sum(w*np.stack([gaussian_filter(g[...,c],s*4*k,mode=('nearest','wrap')) for c in range(3)],-1) for s,w in((3,.10),(11,.05),(42,.030)))
    im=Image.fromarray(s8(aces((a+bl)*EX))); w_=min(4096,max(W_,3072)); im=im.resize((w_,int(w_*im.height/im.width)),Image.LANCZOS); im.save(HERE+'arena.jpg' if W_>=3072 else OUT+'test.jpg',quality=88); print(im.size,np.asarray(im).mean()/255)
