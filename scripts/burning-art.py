"""Renders what fire does to things, from noise: python3 scripts/burning-art.py

A card's paper eaten away with a glowing edge, a Curio glowing through like a coal, flakes of ash, and the
embers in the Wicker Sentinel's own wood. No flames are drawn. They land in src/assets.
"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd

A = str(Path(__file__).parent.parent / 'src/assets') + '/'


def smooth(a,lo,hi): t=np.clip((a-lo)/(hi-lo),0,1); return t*t*(3-2*t)
def ramp(v,st): xs=[s[0] for s in st]; return np.stack([np.interp(v,xs,[s[1][i] for s in st]) for i in range(3)],-1)
def fbm(h,w,c,seed,o=5):
    t=0;a=1;n=0
    for i in range(o):
        g=np.random.default_rng(seed+i).random((int(h/c*2**i)+3,int(w/c*2**i)+3)); y,x=np.mgrid[0:h,0:w]; t=t+a*nd.map_coordinates(g,[y/c*2**i,x/c*2**i],order=3,mode='reflect'); n+=a; a*=.5
    return t/n

def out(path, rgb, a, q=88):
    im = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), np.clip(a, 0, 1) * 255]).astype('uint8'))
    im.save(A + path + '.webp', quality=q, method=6, alpha_quality=95)


W,H=450,600; y,x=np.mgrid[0:H,0:W].astype(float); u,v=x/W,y/H
n=fbm(H,W,150,3); m=fbm(H,W,42,9,4); f=fbm(H,W,12,21,3)
# d: how far past the burning line, in pixels. The foot is gone, more of it on one side, and the long edge has caught.
d=(v-(.80-.20*smooth(u,.25,1.)+.05*np.sin(u*5)))*H+(n-.5)*190+(m-.5)*60+(f-.5)*12
side=(u-1.02)*W+(n-.5)*120+(m-.5)*50+(f-.5)*10+34*smooth(v,.30,.7); d=np.maximum(d,side)
gy,gx=np.gradient(nd.gaussian_filter(d,1.2)); d=d/np.maximum(np.hypot(gx,gy),.35)
lab,k=nd.label(d<14); keep=np.argmax(nd.sum(np.ones_like(d),lab,range(1,k+1)))+1; d=np.where((d<14)&(lab!=keep),60,d)
ash=14+6*(f-.5)
mask=1-smooth(d,ash-1,ash+1)
toast=smooth(d,-58,-4)**1.6; char=smooth(d,-19+8*(m-.5),-3)
rgb=ramp(np.clip(toast*.75+char*.6,0,1),[(0,(196,140,70)),(.45,(112,62,24)),(.8,(38,20,14)),(1,(16,10,10))]); rgb=rgb*(.82+.36*f)[...,None]; a=np.clip(toast*.72+char,0,1)
beyond=smooth(d,1,5); rgb=rgb*(1-beyond[...,None])+np.array([30,24,26])*(.6+1.0*f)[...,None]*beyond[...,None]; a=np.maximum(a,beyond)
out('effects/burnt-paper',rgb,a*mask)
Image.fromarray(np.dstack([np.zeros((H,W,3)),mask*255]).astype('uint8')).save(A+'effects/burnt-mask.webp',quality=80,method=6,alpha_quality=95)
def rim(seed):
    hot=smooth(fbm(H,W,70,seed,3),.30,.72); core=np.exp(-((d-1)/(1.3+2.2*hot))**2); halo=np.exp(-(np.abs(d)/(6+12*hot))**1.3)*.55; spark=np.exp(-((d-6)/5)**2)*smooth(f+hot*.3,.72,.84)
    h=np.clip(core*(.45+.75*hot)+spark*.7,0,1); return ramp(np.clip(h+halo*.35,0,1),[(0,(150,24,4)),(.3,(224,70,12)),(.6,(255,150,40)),(.85,(255,220,130)),(1,(255,246,214))]),np.clip(h*1.25+halo*hot,0,1)*mask
ra=rim(31); rb=rim(57); out('effects/burnt-rim-a',*ra); out('effects/burnt-rim-b',*rb)
# The other way: it has burned through and glows from inside, like a coal.
cr=fbm(H,W,60,71,4); w1=fbm(H,W,34,81,3); c1=np.abs(w1-.5)*2; w2=fbm(H,W,14,91,3); c2=np.abs(w2-.5)*2; line=np.maximum(1-smooth(c1,0,.10),.7*(1-smooth(c2,0,.13)))
deep=smooth(d,-10,18); coal=(20+34*fbm(H,W,9,5,3))[...,None]*np.array([1,.86,.84])+14*smooth(c1,.1,.5)[...,None]; out('effects/coal',ramp(np.clip(toast*.75+char*.6,0,1),[(0,(196,140,70)),(.45,(112,62,24)),(.8,(38,20,14)),(1,(16,10,10))])*(1-deep[...,None])+coal*deep[...,None],np.maximum(a,deep))
for s,name in((31,'a'),(57,'b')):
    hot=smooth(fbm(H,W,90,s+4,3),.38,.70); g=line*deep*hot*(1-.45*smooth(d,60,190)); ed=np.exp(-((d+1)/3.)**2)*(.4+.6*hot); h=np.clip(g+ed,0,1); halo=nd.gaussian_filter(h,7)*.9; out('effects/coal-'+name,ramp(np.clip(h*.9+halo*.3,0,1),[(0,(140,20,4)),(.35,(226,72,12)),(.7,(255,160,48)),(1,(255,226,150))]),np.clip(h+halo,0,1))
# flakes of ash, some still lit, on a sheet that meets itself top and bottom
r=np.random.default_rng(4); fw,fh=300,800; fl=np.zeros((fh,fw,4))
yy,xx=np.mgrid[0:fh,0:fw].astype(float)
for i in range(26):
    cx,cy=r.uniform(14,fw-14),r.uniform(0,fh); s=r.uniform(2.2,6.5); an=r.uniform(0,3.14); lit=r.random()<.45; dy=(yy-cy+fh/2)%fh-fh/2; p=(xx-cx)*np.cos(an)+dy*np.sin(an); q=-(xx-cx)*np.sin(an)+dy*np.cos(an); th=np.arctan2(q,p); ra_=np.hypot(p/1.5,q); e=s*(.75+.3*np.sin(th*3+i)+.16*np.sin(th*7+i*2)); al=np.clip((e-ra_)*1.1+.5,0,1)
    col=np.array([255,150,50]) if lit else np.array([46,40,42])+r.uniform(0,30); 
    if lit: gl=np.exp(-(ra_/(s*1.6))**2)*.55; col2=np.array([255,96,20]); fl[...,:3]=np.where((gl>fl[...,3])[...,None],col2,fl[...,:3]); fl[...,3]=np.maximum(fl[...,3],gl); al=al*np.clip((e*.55-ra_)*1.1+.5,0,1); col=np.array([255,214,130])
    fl[...,:3]=fl[...,:3]*(1-al[...,None])+col*al[...,None]; fl[...,3]=np.maximum(fl[...,3],al)
# Twice over, so the drift can slide half its height and begin again.
fl=np.concatenate([fl,fl]); out('effects/ash-flakes',fl[...,:3],fl[...,3])
# the Wicker Sentinel: embers deep in the cracks of its wood
P=Image.open(A+'enemies/wicker-sentinel.webp').convert('RGB'); PW,PH=960,720; I=np.asarray(P.resize((PW,PH),3)).astype(float)/255; Y,X=np.mgrid[0:PH,0:PW].astype(float); U,V=X/PW,Y/PH
L=I@np.array([.3,.59,.11]); wood=smooth(I[...,0]-I[...,2],-.01,.05)*smooth(L,.10,.2); body=nd.gaussian_filter(wood,10); inside=smooth(body,.22,.42)*(np.exp(-np.abs((U-.5)/.19)**4))*smooth(V,.16,.30)*(1-smooth(V,.86,.93)); face=1-np.exp(-(((U-.51)/.05)**2+((V-.25)/.10)**2)**2)
dark=1-smooth(nd.gaussian_filter(L,1.0),.045,.125); deepc=dark*inside*face; rimw=nd.gaussian_filter(deepc,4)*wood*inside
for s,name in((5,'a'),(14,'b')):
    hot=smooth(fbm(PH,PW,150,s,3),.40,.66); h=np.clip(deepc*hot,0,1); g=np.clip(h*.95,0,1); hh=nd.gaussian_filter(h,3); al=np.clip(h*.95+rimw*hot*1.1+nd.gaussian_filter(h,16)*.5,0,1); out('enemies/parts/wicker-sentinel-embers-'+name,ramp(np.clip(hh*1.15,0,1),[(0,(170,34,8)),(.35,(224,74,14)),(.7,(255,158,48)),(1,(255,222,140))]),al)
