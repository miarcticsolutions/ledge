"""Records every line in lines.json and builds the crowd.
python art/voices.py <folder with kokoro-v1.0.onnx and voices-v1.0.bin> [folder with recordings]     (pip install kokoro-onnx soundfile scipy; needs ffmpeg)
The voices come from Kokoro (open speech model, Apache 2.0, synthetic, nobody real). A real recording always wins: put c.start.0.wav, c.start.1.wav, pell.intro.0.wav ...
(key, then the number of the line, from 0) in the second folder and it is used instead. Only use recordings of people who agreed to it.
Writes voices.bin (MP3 clips end to end) and voices.json {key:[[offset,bytes,seconds,mouth,text,form],...]}; 20 times a second, 0-9: mouth is how open the lips are, form is how wide (9) or round (0)."""
import sys,json,re,subprocess,numpy as np
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from scipy.signal import resample_poly,butter,sosfilt,fftconvolve
import onnxruntime as rt
from kokoro_onnx import Kokoro
D=sys.argv[1];REC=Path(sys.argv[2]) if len(sys.argv)>2 else None;SR=24000;rng=np.random.default_rng(4)
_o=rt.SessionOptions();_o.intra_op_num_threads=1;K=Kokoro.from_session(rt.InferenceSession(D+'/kokoro-v1.0.onnx',_o,providers=['CPUExecutionProvider']),D+'/voices-v1.0.bin')
mix=lambda **v:sum(K.get_voice_style(n)*w for n,w in v.items())
# One whole voice each, never pitched up or down: bending a voice is what makes it sound like a machine. Second number: pace
WHO={'c':('am_michael',.98),'h':('am_eric',1.04),'r':({'am_michael':.55,'am_onyx':.45},.93),'pell':('am_puck',1.06),'vance':('am_liam',1.0),'tarr':('am_onyx',.90),
 'okada':('am_puck',1.10),'moreau':('bm_fable',.94),'cruz':('am_echo',1.05),'hale':('am_adam',1.08),'cole':('bm_lewis',.94),'amari':('bm_daniel',.97),'steele':('bm_george',.90)}
CALM={'call','box','time','over','out'}      # a referee does not shout these, he says them low and firm
LOUD={'t_duck','t_slip','t_right','nice','ouch','miss','finish','ten','win','shout','hurt','hit','slip','taunt','box','time','over','out','call'}
def style(n):
    v=(mix(**n) if isinstance(n,dict) else K.get_voice_style(n)).copy();v[:45]=v[45];return v        # the style meant for very short lines is flat and rushed: borrow the one for a whole sentence
def filt(a,lo,hi): return sosfilt(butter(2,[lo,hi],'band',fs=SR,output='sos'),a)
def trim(a,pre=360,post=1400):
    e=np.convolve(np.abs(a),np.ones(240)/240,'same');on=np.where(e>.018*e.max())[0];return a[max(0,on[0]-pre):on[-1]+post]
def say(text,who,loud=False,r=None):
    """Sentence by sentence, like a person: the pace drifts a little, and the breath between two thoughts is never the same length."""
    r=r or np.random.default_rng(sum(map(ord,text)));n,sp=WHO[who];v=style(n);parts=re.findall(r'[^.!?]+[.!?]+',text) or [text];bits=[];run=''
    for q in parts:                                            # very short sentences stay with the next one, the model phrases them better together
        run+=q
        if len(run.split())>=4: bits.append(run.strip());run=''
    if run.strip(): bits.append(run.strip()) if not bits or len(run.split())>2 else bits.__setitem__(-1,bits[-1]+run)
    out=[]
    for i,q in enumerate(bits):
        a,_=K.create(q,voice=v,speed=sp*(1.05 if loud else 1)*r.uniform(.96,1.05),lang='en-gb' if str(n)[0]=='b' else 'en-us',trim=False);a=trim(a.astype(np.float64),300,900)
        out+=[a*r.uniform(.93,1.0)]+([np.zeros(int(SR*(r.uniform(.07,.16) if loud else r.uniform(.17,.38))))] if i<len(bits)-1 else [])
    return finish(np.concatenate(out),loud)
def finish(a,loud):
    a=sosfilt(butter(2,70,'high',fs=SR,output='sos'),a)
    if loud:a=a+.22*filt(a,1800,5200)                                          # somebody raising his voice is brighter. No distortion
    a=a/(np.sqrt(np.mean(a[np.abs(a)>.03*np.abs(a).max()]**2))+1e-9)*(.20 if loud else .17);k=np.abs(a)
    a=np.where(k>.7,np.sign(a)*(.7+.25*np.tanh((k-.7)/.25)),a)              # only the rare peak is rounded off
    n=120;a[:n]*=np.linspace(0,1,n);a[-700:]*=np.linspace(1,0,700);return a
def mouth(a):
    h=SR//20;f=np.array([np.sqrt(np.mean(a[i:i+h]**2)) for i in range(0,len(a),h)]);return''.join(str(int(x)) for x in np.clip(f/np.percentile(f,92)*8.5,0,9))
def form(a):
    """EE and S spread the lips and put the sound up high, OO and W round them and leave it low."""
    h=SR//20;w=np.hanning(h*2);fr=np.fft.rfftfreq(h*2,1/SR);b=np.pad(a,(h//2,h*2));o=[]
    for i in range(0,len(a),h):
        s=np.abs(np.fft.rfft(b[i:i+h*2]*w))**2;o.append(np.log10((s[(fr>1500)&(fr<3600)].sum()+1e-9)/(s[(fr>250)&(fr<950)].sum()+1e-9)))
    o=np.array(o);lo,hi=np.percentile(o,[12,88]);o=(o-lo)/max(hi-lo,.2);return''.join(str(int(x)) for x in np.clip(o*9,0,9))
def real(key,i):
    f=REC and REC/f'{key}.{i}.wav'
    if not f or not f.exists():return None
    b=subprocess.run(['ffmpeg','-v','error','-i',str(f),'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True,check=True).stdout;return finish(trim(np.frombuffer(b,np.float32).astype(np.float64)),False)
blob=b'';out={}
def add(key,a,text='',kb=64):
    global blob
    m=subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar',str(SR),'-ac','1','-i','-','-c:a','libmp3lame','-b:a',f'{kb}k','-write_xing','0','-f','mp3','-'],input=a.astype(np.float32).tobytes(),capture_output=True,check=True).stdout
    out.setdefault(key,[]).append([len(blob),len(m),round(len(a)/SR,2),mouth(a) if text else '',text,form(a) if text else '']);blob+=m
jobs=[(w,k,i,x) for w,L in json.load(open('lines.json')).items() if w!='_' for k,t in L.items() for i,x in enumerate(t)]
def one(j):
    w,k,i,x=j;a=real(f'{w}.{k}',i);return say(x,w,k in LOUD and not(w=='r' and k in CALM)) if a is None else a
with ThreadPoolExecutor(4) as ex:pool=list(ex.map(one,jobs))
for (w,k,i,x),a in zip(jobs,pool):add(f'{w}.{k}',a,x)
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
