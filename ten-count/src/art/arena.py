import sys; from mh import *; from pv import *; import random, math
from mathutils import Matrix, Quaternion
W_=int(sys.argv[1]); SPP=int(sys.argv[2]); MODE=sys.argv[3]
rnd=random.Random(7); nr=np.random.default_rng(7)
def R(ax,deg): return np.array(Matrix.Rotation(math.radians(deg),3,ax))
def person(k):
    fem=k%3==1; race=['caucasian','african','asian','caucasian'][k%4]; v,vt,f,ft,fg=load_obj(D+'3dobjs/base.obj'); g='female' if fem else 'male'
    target(v,f'macrodetails/{race}-{g}-young',1); target(v,f'macrodetails/universal-{g}-young-averagemuscle-{["averageweight","maxweight","minweight"][k%3 if not fem else 0]}',.7)
    B,W=simplify(*skeleton(v)); bn=list(B); nb=13380; w=np.zeros((nb,len(bn)))
    for b,l in W.items():
        for i,x in l.items():
            if i<nb: w[i,bn.index(b)]+=x
    w/=np.maximum(w.sum(1,keepdims=True),1e-6); V=YZ(v[:nb]); F=[q for q,h in zip(f,fg) if h=='body']
    o=mesh('t',V,F); n=np.empty(nb*3); o.data.vertices.foreach_get('normal',n); n=n.reshape(-1,3); bpy.data.objects.remove(o)
    idx=lambda *a:sum(w[:,bn.index(b+s)] for b in a for s in('.L','.R'))
    head=w[:,bn.index('head')]+w[:,bn.index('jaw')]+w[:,bn.index('neck03')]+w[:,bn.index('neck02')]*.8; legs=idx('upperleg01','upperleg02','lowerleg01','lowerleg02','foot','toe1-1')+w[:,bn.index('root')]*.6; hand=idx('wrist'); fore=idx('lowerarm02','lowerarm01') if k%2 else 0*hand
    ez=YZ(B['eye.L']['head']); hair=(head>.6)&(V[:,2]>ez[2]+(.045-(V[:,1]-ez[1]).clip(-.01,.08)*(1.9 if fem else 1.1)))&((V[:,1]>ez[1]+.03)|(V[:,2]>ez[2]+.048))
    skin=(head>.45)|(hand>.5)|(fore>.6); cloth=~skin
    fold=np.sin(V[:,2]*70+V[:,0]*40+k)*.004+np.sin(V[:,0]*90+V[:,2]*30)*.003
    V=V+n*(cloth*(.017+fold)+hair*(.022 if fem else .012))[:,None]
    cid=np.where(hair,2,np.where(skin,1,np.where(legs>.5,3,0)))
    H={b:YZ(B[b]['head']) for b in bn}
    sit=k<9; pose={}
    if sit:
        for s,e in((1,'.L'),(-1,'.R')):
            pose['upperleg01'+e]=R('X',-82)@R('Y',s*nr.uniform(2,10)); pose['lowerleg01'+e]=R('X',84)
            if k%4==0: pose['upperarm01'+e]=R('X',-75)@R('Y',s*38); pose['lowerarm01'+e]=R('X',-70)       # hands up / phone
            elif k%4==1: pose['upperarm01'+e]=R('X',-25)@R('Y',s*48); pose['lowerarm01'+e]=R('X',-62)@R('Z',s*30)
            elif k%4==2: pose['upperarm01'+e]=R('X',-28)@R('Y',s*50); pose['lowerarm01'+e]=R('X',-28)
            else: pose['upperarm01'+e]=R('X',-20)@R('Y',s*46); pose['lowerarm01'+e]=R('X',-80)@R('Z',s*45)
        pose['spine04']=R('X',nr.uniform(2,14)); pose['neck01']=R('X',nr.uniform(-10,2))@R('Z',nr.uniform(-12,12))
    else:
        for s,e in((1,'.L'),(-1,'.R')):
            pose['upperarm01'+e]=R('Y',-s*(75 if (k+s)%3 else -45))@R('X',nr.uniform(-20,10)); pose['lowerarm01'+e]=R('X',nr.uniform(-70,-10)); pose['upperleg01'+e]=R('Y',s*3)
        pose['spine03']=R('X',nr.uniform(-6,6))
    M={}
    for b in bn:
        p=B[b]['parent']; T=np.eye(4); T[:3,:3]=pose.get(b,np.eye(3)); 
        if p: T[:3,3]=H[b]-H[p]; M[b]=M[p]@T
        else: T[:3,3]=H[b]; M[b]=T
    P=np.zeros_like(V)
    for j,b in enumerate(bn):
        q=w[:,j]>0; P[q]+=((V[q]-H[b])@M[b][:3,:3].T+M[b][:3,3])*w[q,j:j+1]
    P[:,2]-=H['root'][2] if sit else V[:,2].min()
    o=mesh(f'p{k}',P,F); me=o.data
    for q in PM: me.materials.append(q)
    me.polygons.foreach_set('material_index',[int(np.bincount(cid[list(x)]).argmax()) for x in F]); me.shade_smooth(); bpy.data.objects.remove(o); return me,sit
def objcol(name,rough,mode):
    m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; oi=t.nodes.new('ShaderNodeObjectInfo'); b=t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=rough
    r=t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.interpolation='CONSTANT'
    cols={'shirt':[(.02,.02,.025),(.30,.30,.32),(.03,.05,.12),(.25,.03,.03),(.06,.06,.065),(.45,.42,.36),(.02,.09,.10),(.015,.015,.015),(.11,.07,.05),(.05,.07,.04)],'skin':[(.55,.33,.23),(.20,.10,.06),(.48,.30,.19),(.60,.38,.28),(.32,.18,.11)],'hair':[(.015,.01,.008),(.05,.028,.016),(.012,.012,.012),(.17,.10,.05),(.10,.09,.08)],'pants':[(.02,.022,.03),(.03,.045,.09),(.015,.015,.015),(.10,.085,.06)]}[mode]
    e=r.color_ramp.elements
    while len(e)<len(cols): e.new(.5)
    for i,c in enumerate(cols): e[i].position=i/len(cols); e[i].color=(*[x*(.5 if mode in('shirt','pants') else .8) for x in c],1)
    src=oi.outputs['Random']
    if mode in('hair','pants'):
        mm=t.nodes.new('ShaderNodeMath'); mm.operation='MULTIPLY'; mm.inputs[1].default_value={'hair':7.3,'pants':13.7}[mode]; t.links.new(src,mm.inputs[0]); f=t.nodes.new('ShaderNodeMath'); f.operation='FRACT'; t.links.new(mm.outputs[0],f.inputs[0]); src=f.outputs[0]
    t.links.new(src,r.inputs[0]); t.links.new(r.outputs[0],b.inputs['Base Color']); return m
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
# world is Blender z-up; game (x,y,z) = (x, z, -y). Ring floor at z=0, ring centre (0,.35,0)
reset(); CY=.35
dark=material('dk',(.012,.013,.016),.6); metal=material('mt',(.10,.10,.11),.35,Metallic=.8); conc=material('cc',(.030,.032,.038),.55); wood=material('w',(.02,.02,.022),.4)
# ---- textures for screens
from PIL import Image,ImageDraw,ImageFont,ImageFilter
FN='/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf'
def scr(path,w,h,fn): im=Image.new('RGB',(w,h),(6,8,14)); fn(im,ImageDraw.Draw(im)); im.save(path)
def cube(im,d):
    for y in range(h_:=im.height): d.line((0,y,im.width,y),fill=(int(20+70*(y/h_)),int(6+8*(y/h_)),int(14+8*y/h_)))
    d.text((512,170),'TEN COUNT',font=ImageFont.truetype(FN,150),fill=(255,236,200),anchor='mm'); d.text((512,300),'CHAMPIONSHIP BOXING',font=ImageFont.truetype(FN,52),fill=(235,70,60),anchor='mm'); d.rectangle((60,380,964,470),fill=(150,18,22)); d.text((512,425),'ROUND BY ROUND  LIVE',font=ImageFont.truetype(FN,56),fill=(255,255,255),anchor='mm')
scr('/tmp/cube.png',1024,512,cube)
def led(im,d):
    x=30
    while x<im.width: d.text((x,34),'TEN COUNT',font=ImageFont.truetype(FN,48),fill=(255,70,55),anchor='lm'); d.text((x+290,34),'CHAMPIONSHIP BOXING',font=ImageFont.truetype(FN,34),fill=(240,225,200),anchor='lm'); x+=760
scr('/tmp/led.png',3040,68,led)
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
        n=16
        for q in range(4):
            a=q*math.pi/2; rr=r+1.62; img_plane((rr*math.cos(a-math.pi/2),CY+rr*math.sin(a-math.pi/2),z+1.05),19,.42,a+math.pi*0,'/tmp/led.png',3.2)
        r+=1.7; z+=1.5
    slab(r,r+.92,z,conc,zz=.42); rows.append((r+.42,z)); r+=.92; z+=.42
slab(r,r+3,z,dark,zz=9)
PM=[objcol('shirt',.8,'shirt'),objcol('skin',.5,'skin'),objcol('hair',.6,'hair'),objcol('pants',.8,'pants')]
NP=5 if W_<1500 else 14
people=[person(k if NP==14 else k*3) for k in range(NP)]; sitters=[p for p,s in people if s]; standers=[p for p,s in people if not s] or sitters

import bmesh
def chairmesh():
    bm=bmesh.new()
    for c,s in(((0,0,-.07),(.44,.42,.05)),((0,.24,.22),(.44,.05,.5)),((-.2,0,-.27),(.03,.4,.36)),((.2,0,-.27),(.03,.4,.36))):
        g=bmesh.ops.create_cube(bm,size=1)['verts']; [setattr(v,'co',Vector((v.co.x*s[0]+c[0],v.co.y*s[1]+c[1],v.co.z*s[2]+c[2]))) for v in g]
    m=bpy.data.meshes.new('chair'); bm.to_mesh(m); m.materials.append(dark); return m
cm=chairmesh(); col=bpy.context.collection; cnt=0
def inst(me,loc,rot,s=1): 
    global cnt; o=bpy.data.objects.new('i',me); o.location=loc; o.rotation_euler[2]=rot; o.scale=(s,s,s); col.objects.link(o); cnt+=1
for ri,(r,z) in enumerate(rows):
    per=8*r*.93; n=int(per/(.62 if ri<5 else .57)); off=rnd.random()
    # walk the ring by arc length
    A=np.linspace(0,2*math.pi,720); PT=np.array([pt(r,a) for a in A]); S=np.r_[0,np.cumsum(np.linalg.norm(np.diff(PT,axis=0),axis=1))]
    for i in range(n):
        s=(i+off)/n*S[-1]; x=np.interp(s,S,PT[:,0]); y=np.interp(s,S,PT[:,1]); ang=math.atan2(y-CY,x)
        if ri<5 and abs(abs(math.degrees(ang))%90-45)<(4.5): continue             # aisles
        if ri>=5 and (math.degrees(ang)+11)%22.5<1.3: continue
        face=math.atan2(-(CY-y),-(0-x)); rot=math.atan2(y-CY,x)-math.pi/2+math.pi*0
        inst(cm,(x,y,z+.45),rot)
        if rnd.random()<(.975 if ri<14 else .9):
            up=rnd.random()<(.0 if ri<3 else .16)
            q=rnd.choice(standers if up else sitters); inst(q,(x+rnd.uniform(-.05,.05),y,z+(.0 if up else .52)),rot+rnd.uniform(-.2,.2),rnd.uniform(.93,1.05))
print('instances',cnt)
# press tables at ringside
for q in range(4):
    a=q*math.pi/2; c,s=math.cos(a),math.sin(a); box((4.55*c,CY+4.55*s,FL+.74),(.55,5.6,.05),wood,a); box((4.32*c,CY+4.32*s,FL+.37),(.02,5.6,.72),material('sk',(.10,.006,.008),.7),a)
    for i in range(5): t=(i-2)*1.1; img_plane((4.5*c-t*s,CY+4.5*s+t*c,FL+.90),.34,.21,a+math.pi/2+math.pi,'/tmp/cube.png',.9)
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
    lw=N.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value=.25; f1=N.new('ShaderNodeMath'); f1.operation='SUBTRACT'; f1.inputs[0].default_value=1; L_.new(lw.outputs[1],f1.inputs[1]); f2=N.new('ShaderNodeMath'); f2.operation='POWER'; f2.inputs[1].default_value=3; L_.new(f1.outputs[0],f2.inputs[0]); mu=N.new('ShaderNodeMath'); mu.operation='MULTIPLY'; L_.new(pw.outputs[0],mu.inputs[0]); L_.new(f2.outputs[0],mu.inputs[1]); m2=N.new('ShaderNodeMath'); m2.operation='MULTIPLY'; m2.inputs[1].default_value=s; L_.new(mu.outputs[0],m2.inputs[0]); L_.new(m2.outputs[0],e.inputs[1])
    L_.new(e.outputs[0],add.inputs[0]); L_.new(tr.outputs[0],add.inputs[1]); L_.new(add.outputs[0],N['Material Output'].inputs[0]); o.data.materials.append(m); o.visible_diffuse=o.visible_glossy=o.visible_shadow=False
for k in range(4):
    for i in range(7):
        t=(i-3)/3*E*2.4; a=k*math.pi/2; c,s=math.cos(a),math.sin(a); b=E*2.2; p=(b*c-t*s,CY+b*s+t*c,RZ+1.25); to=(b*2.1*c-t*1.7*s,CY+b*2.1*s+t*1.7*c,1.5+rnd.uniform(-1,2)); u=(i+k)%3==0; lamp(p,to,redl if u else blue,.12); beam(p,to,(1,.12,.09) if u else (.22,.42,1),.16,.12,1.9,11)
        if i%2==0: light(p,to,520,.3,(1,.2,.14) if u else (.3,.5,1),'SPOT')
for q in range(4):
    a=q*math.pi/2; img_plane((17.2*math.sin(a),CY+17.2*math.cos(a),8.7),7.6,3.8,-a,'/tmp/cube.png',1.5); box((17.45*math.sin(a),CY+17.45*math.cos(a),8.7),(8.0,.3,4.2),dark,-a)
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
    d.text((c,c-.03*px),'TEN COUNT',font=ImageFont.truetype(FN,int(.36*px)),fill=(28,30,36),anchor='mm'); d.text((c,c+.33*px),'CHAMPIONSHIP BOXING',font=ImageFont.truetype(FN,int(.105*px)),fill=(150,24,28),anchor='mm')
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
canvas_tex('/tmp/canvas.png'); ring=[]
cv=mesh('cv',[(-3.66,-3.66,0),(3.66,-3.66,0),(3.66,3.66,0),(-3.66,3.66,0)],[(0,1,2,3)],[(0,0),(1,0),(1,1),(0,1)],material('cv',tex='/tmp/canvas.png',rough=.85),False); cv.location=(0,CY,0); ring.append(cv)
ring.append(box((0,CY,-.62),(7.32,7.32,1.18),material('ap',(.03,.035,.06),.7)))
post=material('ps',(.55,.55,.57),.3,Metallic=1); rc=[material(f'r{i}',c,.4) for i,c in enumerate(((.45,.02,.025),(.75,.73,.70),(.75,.73,.70),(.03,.07,.35)))]
padc={(-1,1):rc[0],(1,-1):rc[3],(1,1):rc[1],(-1,-1):rc[1]}
for (sx,sy),m in padc.items(): ring.append(cyl((sx*3.33,CY+sy*3.33,-1.2),(sx*3.33,CY+sy*3.33,1.5),.057,post)); ring.append(box((sx*3.10,CY+sy*3.10,.86),(.13,.26,1.06),m,math.atan2(sy,sx)))
for i,h in enumerate((.46,.76,1.06,1.36)):
    for k in(-1,1): ring.append(cyl((-3.05,CY+k*3.05,h),(3.05,CY+k*3.05,h),.021,rc[i])); ring.append(cyl((k*3.05,CY-3.05,h),(k*3.05,CY+3.05,h),.021,rc[i]))
s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=SPP; s.cycles.use_denoising=True; s.cycles.max_bounces=4; s.cycles.diffuse_bounces=3; s.cycles.transparent_max_bounces=40; s.cycles.sample_clamp_indirect=4; s.view_settings.view_transform='Standard'
s.world=bpy.data.worlds.new('w'); s.world.use_nodes=True; bg=s.world.node_tree.nodes.get('Background') or s.world.node_tree.nodes.new('ShaderNodeBackground'); bg.inputs[0].default_value=(.004,.005,.008,1)
l=light((0,CY,RZ-.3),(0,CY,0),2600,5.2,(1,.92,.80)); l.data.spread=math.radians(84); l.visible_camera=False
l2=light((0,CY,14),(0,CY,0),1150,26,(.42,.60,1)); l2.visible_camera=False                           # house light so faces read
c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); col.objects.link(o); s.camera=o; s.render.image_settings.file_format='OPEN_EXR'; s.render.image_settings.color_depth='32'
if MODE=='floor':
    c.type='ORTHO'; c.ortho_scale=7.32; c.clip_start=.01; o.location=(0,CY,5); s.render.resolution_x=s.render.resolution_y=W_
    for q in ring[1:]: q.visible_camera=False
    for q in col.objects:
        if q.name.startswith(('bm','c.','b.','s.','c0')): pass
    o.location=(0,CY,.03)
else:
    c.type='PANO'; c.panorama_type='EQUIRECTANGULAR'; o.location=(0,0,1.6) if MODE=='bg' else (0,.72,1.35); o.rotation_euler=(math.pi/2,0,0); s.render.resolution_x=W_; s.render.resolution_y=W_//2
    if MODE=='bg':
        for q in ring: q.visible_camera=False
s.render.filepath=f'/home/claude/src/w/ar_{MODE}.exr'; bpy.ops.render.render(write_still=True)
