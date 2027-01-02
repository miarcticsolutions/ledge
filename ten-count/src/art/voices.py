"""Records every line in lines.json with Kokoro (open speech model, Apache 2.0, synthetic voices, nobody real) and builds the crowd out of dozens of those voices.
python art/voices.py <folder with kokoro-v1.0.onnx and voices-v1.0.bin>     (pip install kokoro-onnx soundfile scipy; needs ffmpeg)
Writes voices.bin (MP3 clips end to end) and voices.json {key:[[offset,bytes,seconds,mouth,text],...]}; mouth is how open the lips are, 20 times a second, 0-9."""
import sys,json,subprocess,numpy as np
from scipy.signal import resample_poly,butter,sosfilt,fftconvolve
from kokoro_onnx import Kokoro
D=sys.argv[1];K=Kokoro(D+'/kokoro-v1.0.onnx',D+'/voices-v1.0.bin');SR=24000;rng=np.random.default_rng(4)
mix=lambda **v:sum(K.get_voice_style(n)*w for n,w in v.items())
# voice, pitch (1 = as recorded), pace
WHO={'c':(mix(am_fenrir=.55,am_onyx=.45),.93,1.06),'h':(mix(bm_george=.4,am_michael=.6),.98,1.1),'pell':(mix(am_puck=1),1.07,1.08),'vance':(mix(am_michael=1),1.0,1.0),'tarr':(mix(am_onyx=.2,am_michael=.5,bm_george=.3),.91,.94),
 'okada':(mix(am_puck=.5,am_liam=.5),1.03,1.12),'moreau':(mix(bm_fable=.6,bm_george=.4),.94,.94),'cruz':(mix(am_fenrir=.5,am_eric=.5),1.02,1.08),'hale':(mix(am_fenrir=1),.97,1.12),'cole':(mix(bm_lewis=.5,bm_george=.5),.91,.96),'amari':(mix(am_michael=.5,am_echo=.5),.97,.98),'steele':(mix(bm_george=.5,am_onyx=.5),.89,.95)}
LOUD={'go','nice','ouch','miss','finish','ten','win','shout','hurt','hit','slip','taunt'}
def filt(a,lo,hi): return sosfilt(butter(2,[lo,hi],'band',fs=SR,output='sos'),a)
def say(text,who,loud=False):
    v,p,sp=WHO[who];a,_=K.create(text,voice=v,speed=sp/p*(1.06 if loud else 1),lang='en-us')
    a=resample_poly(a,1000,int(1000*p)).astype(np.float64)
    e=np.abs(a);on=np.where(np.convolve(e,np.ones(240)/240,'same')>.012*max(e.max(),1e-3)*1.5)[0];a=a[max(0,on[0]-360):on[-1]+1200];a=filt(a,75,11000)
    a/=np.sqrt(np.mean(a[np.abs(a)>.02*np.abs(a).max()]**2))+1e-9
    if loud:a=np.tanh((a+.35*filt(a,1200,4200))*1.1)                       # a raised voice: brighter and pressed
    else:a=np.tanh(a*.55)*1.35
    n=120;a[:n]*=np.linspace(0,1,n);a[-900:]*=np.linspace(1,0,900);return a/np.abs(a).max()*.89
def mouth(a):
    h=SR//20;f=np.array([np.sqrt(np.mean(a[i:i+h]**2)) for i in range(0,len(a),h)]);return''.join(str(int(x)) for x in np.clip(f/np.percentile(f,92)*8.5,0,9))
blob=b'';out={}
def add(key,a,text='',kb=40):
    global blob
    m=subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar',str(SR),'-ac','1','-i','-','-c:a','libmp3lame','-b:a',f'{kb}k','-write_xing','0','-f','mp3','-'],input=a.astype(np.float32).tobytes(),capture_output=True,check=True).stdout
    out.setdefault(key,[]).append([len(blob),len(m),round(len(a)/SR,2),mouth(a) if text else '',text]);blob+=m
pool=[]
for who,L in json.load(open('lines.json')).items():
    if who=='_':continue
    for k,t in L.items():
        for x in t: a=say(x,who,k in LOUD);add(f'{who}.{k}',a,x);pool.append(a)
# ---- the crowd: everybody in the building talking at once, heard across a big hall
ir=rng.normal(size=int(SR*1.9))*np.exp(-np.arange(int(SR*1.9))/SR/.42);ir=filt(ir,180,3200);ir/=np.sqrt((ir**2).sum())
L=SR*11;bed=np.zeros(L)
vs=[mix(**{v:1}) for v in('am_puck','am_michael','af_bella','af_sarah','bm_george','af_nicole','am_fenrir','bf_emma')]
chat=["Did you see that last one, I can't believe it","Come on, come on, let's go","He looked slow tonight, I don't know","Grab me a drink on your way back","I've got ten on the big guy","Hey, sit down, I can't see","What a fight, what a night","No no no, he's got this"]
people=pool[::2]+[K.create(c,voice=v,speed=1.1,lang='en-us')[0].astype(np.float64) for c,v in zip(chat,vs)]
for i in range(420):
    a=people[rng.integers(len(people))];a=resample_poly(a,100,int(rng.uniform(84,122)));a=a/np.sqrt(np.mean(a**2)+1e-9)*rng.lognormal(0,.5);s=rng.integers(L);ix=(s+np.arange(len(a)))%L;np.add.at(bed,ix,a)
bed=np.fft.irfft(np.fft.rfft(bed)*np.fft.rfft(ir,L),L)*.8+bed*.06;bed=np.concatenate([bed[-SR//2:],bed,bed[:SR//2]]);bed=filt(bed,120,4200);add('crowd',bed/np.abs(bed).max()*.7,kb=48)     # half a second of wrap each side, so the loop has no seam
def roar(words,sec,spread,n,up):
    b=np.zeros(int(SR*(sec+2.4)));src=[K.create(w,voice=v,speed=.8,lang='en-us')[0].astype(np.float64) for w in words for v in vs]
    for i in range(n):
        a=src[rng.integers(len(src))];a=resample_poly(a,100,int(rng.uniform(86,120)));a=a/np.sqrt(np.mean(a**2)+1e-9);s=int(SR*abs(rng.normal(.05,spread)));e=min(len(b),s+len(a));b[s:e]+=a[:e-s]*rng.lognormal(0,.4)
    w=filt(rng.normal(size=len(b)),500,3600)*np.interp(np.arange(len(b))/SR,[0,.25,sec*.6,sec+2.3],[0,1,.6,0])*b.std()*up;b=fftconvolve(b+w,ir)[:len(b)]*.9+b*.12;b*=np.interp(np.arange(len(b))/SR,[0,.05,sec,sec+2.3],[0,1,.8,0]);return b/np.abs(b).max()*.85
add('roar',roar(["Yeah!","Yes!","Whoa!","Come on!"],1.6,.5,150,1.1));add('ooh',roar(["Ooooh!","Ohhh!"],.7,.09,110,.25))
open('voices.bin','wb').write(blob);json.dump(out,open('voices.json','w'),separators=(',',':'),ensure_ascii=False)
n=sum(len(v) for v in out.values());print(n,'clips',round(sum(c[2] for v in out.values() for c in v)),'s',round(len(blob)/1e6,2),'MB');print('longest',sorted(((c[2],c[4]) for v in out.values() for c in v if c[4]))[-4:])
