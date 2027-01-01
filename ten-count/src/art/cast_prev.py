import prev; from prev import *; import sys; from cast_data import CAST
C=pickle.load(open('cast.pkl','rb')); from PIL import Image; tiles=[]
for c in CAST:
    i=c['id']
    for n in('head','body','trunks','boot'): Image.open(f'/home/claude/game/cast/{i}_{n}.webp').save(f'/home/claude/src/w/tx_q{n}_c.jpg',quality=95); [Image.open(f'tx_{n}_{k}.jpg').save(f'tx_q{n}_{k}.jpg') for k in 'nr']
    sv={k:dict(G['geo'][k]) for k in G['geo']}
    if i in C:
        for k,(p,q) in C[i]['geo'].items(): G['geo'][k]['p']=p
    reset(); [add(n,tx='q'+n) for n in('head','body','trunks','boot')]; add('eye'); add('boot',True,tx='qboot')
    for k in sv: G['geo'][k]=sv[k]
    e=(C[i]['heads']['eye.L'] if i in C else G['bones']['eye.L']['head'])[2]
    light((1.4,-1.4,e+1.3),(0,0,e-.4),100,.5,(1,.93,.82));light((-1.8,-.6,e+.9),(0,0,e-.4),55,.7,(.8,.88,1));light((.8,1.8,1.8),(0,0,.5),120,.6)
    shot('/tmp/a.png',(.3,-1.05,e+.02),(.0,0,e-.06),62,(380,420),12,bg=(.03,.033,.04)); shot('/tmp/b.png',(.5,-3.5,.3),(0,0,.02),52,(240,420),10,bg=(.03,.033,.04))
    q=Image.new('RGB',(620,420)); q.paste(Image.open('/tmp/a.png').convert('RGB'),(0,0)); q.paste(Image.open('/tmp/b.png').convert('RGB'),(380,0)); tiles.append(q)
o=Image.new('RGB',(1860,1680)); [o.paste(t,(k%3*620,k//3*420)) for k,t in enumerate(tiles)]; o.save('/tmp/cast.png')
