# Draws the Jade Sentinel's blades, Crystal and its cracks, the Canyon Wyrm's ridge and the Hymnal Wraith's light.
# Run from the project's folder: python3 scripts/material-art.py
import re
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
def smooth(a,lo,hi): t=np.clip((a-lo)/(hi-lo),0,1); return t*t*(3-2*t)
def ramp(v,st): xs=[s[0] for s in st]; return np.stack([np.interp(v,xs,[s[1][i] for s in st]) for i in range(3)],-1)
def fbm(h,w,c,seed,o=5):
    t=0;a=1;n=0
    for i in range(o):
        g=np.random.default_rng(seed+i).random((int(h/c*2**i)+3,int(w/c*2**i)+3)); y,x=np.mgrid[0:h,0:w]; t=t+a*nd.map_coordinates(g,[y/c*2**i,x/c*2**i],order=3,mode='reflect'); n+=a; a*=.5
    return t/n
def lit(h,k=1.,sun=(-.5,-.7,.6)):
    gy,gx=np.gradient(h); n=np.dstack([-gx*k,-gy*k,np.ones_like(h)]); n/=np.linalg.norm(n,axis=2,keepdims=True)
    s=np.array(sun)/np.linalg.norm(sun); d=np.clip(np.einsum('ijk,k->ij',n,s),0,1); q=s+[0,0,1]; q/=np.linalg.norm(q); return d,np.clip(np.einsum('ijk,k->ij',n,q),0,1),n
EFFECTS='src/assets/effects/'; PARTS='src/assets/enemies/parts/'
def save(name,rgb,a,size=None,q=86):
    im=Image.fromarray(np.dstack([np.clip(rgb,0,255),np.clip(a,0,1)*255]).astype('uint8'))
    if size: im=im.resize(size,3)
    im.save(name+'.webp',quality=q,method=5,alpha_quality=90); return im
def path(d,s,n=24):
    t=re.findall(r'[MLCZ]|-?[\d.]+',d); i=0;p=[];cur=None;c=None
    while i<len(t):
        if t[i].isalpha(): c=t[i]; i+=1
        if c=='Z': continue
        if c in'ML': cur=(float(t[i]),float(t[i+1])); i+=2; p.append(cur)
        elif c=='C':
            a,b,e=[(float(t[i+k]),float(t[i+k+1])) for k in(0,2,4)]; i+=6
            for u in np.linspace(0,1,n)[1:]: p.append(tuple((1-u)**3*cur[k]+3*(1-u)**2*u*a[k]+3*(1-u)*u*u*b[k]+u**3*e[k] for k in(0,1)))
            cur=e
    return [(x*s,y*s) for x,y in p]
# the Sentinel's blades
S=3; W,H=720,540
BL=dict(fire=('M45 84C40 132 50 186 74 226C88 248 104 260 120 262L136 244C110 224 86 194 70 160C58 134 50 108 45 84Z',(128,262),(255,112,52),(150,36,10)),
frost=('M675 84C680 132 670 186 646 226C632 248 616 260 600 262L584 244C610 224 634 194 650 160C662 134 670 108 675 84Z',(592,262),(70,196,240),(10,84,140)),
nature=('M70 482C104 486 142 472 170 446C190 426 204 402 216 382L200 370C178 398 156 418 130 434C108 448 88 462 70 482Z',(212,372),(70,214,150),(10,100,62)),
arcane=('M650 482C616 486 578 472 550 446C530 426 516 402 504 382L520 370C542 398 564 418 590 434C612 448 632 462 650 482Z',(508,372),(196,140,255),(82,36,160)))
yy,xx=np.mgrid[0:H*S,0:W*S]/S
for n,(d,(cx,cy),col,deep) in BL.items():
    m=Image.new('L',(W*S,H*S)); ImageDraw.Draw(m).polygon(path(d,S),fill=255); m=np.asarray(m)>0
    dist=nd.distance_transform_edt(m)/S; mx=dist.max()
    # ground to an edge both sides, with a groove down the middle
    w=nd.maximum_filter(dist,size=int(14*S))*m; u=np.clip(dist/np.maximum(w,1e-3),0,1)
    h=np.where(u<.42,dist*1.0,.42*w+(u-.42)*w*.18)-np.exp(-((u-1)/.16)**2)*.9
    h=nd.gaussian_filter(h,S*.45)*S; df,sp,N=lit(h,1.25)
    steel=fbm(H*S,W*S,90,5,5); c=np.array(col); k=np.array(deep)
    t=np.clip(df*1.05-.08+.10*(steel-.5),0,1)
    a=ramp(t,[(0,k*.35),(.30,k*.95),(.62,c*.86),(.84,c*.45+150),(1,(255,255,255))]); a+=(sp**30)[...,None]*150
    edge=smooth(u,.16,.0)*m; a=a*(1-edge[...,None]*.55)+np.array([255,255,255])*edge[...,None]*.55*np.clip(df*1.5,0,1)[...,None]
    # a cabochon in a bronze collar where it meets her hand
    r=np.hypot(xx-cx,yy-cy); R=23; collar=np.where((r<R)&(r>R-6.5),np.sqrt(np.clip(1-((r-(R-3.2))/3.3)**2,0,1))*3.3,0); dome=np.where(r<R-5.5,np.sqrt(np.clip((R+6)**2-r*r,0,None))-np.sqrt((R+6)**2-(R-5.5)**2)+.5,0)
    b=nd.gaussian_filter(np.maximum(collar,dome),S*.35)*S; df2,sp2,_=lit(b,1.1); ang=np.arctan2(yy-cy,xx-cx); notch=.88+.12*np.cos(ang*22)
    bronze=ramp(np.clip(df2*notch,0,1),[(0,(26,16,10)),(.4,(104,66,34)),(.72,(190,138,78)),(1,(255,232,184))])+(sp2**24)[...,None]*90
    q=np.clip(1-r/(R-5),0,1); gem=ramp(np.clip(df2*.72+.22*smooth(yy-cy-(xx-cx)*-.6,2,16)*(r<R),0,1),[(0,k*.28),(.5,k*.9),(.85,c*.8),(1,c*.5+127)])+(sp2**60)[...,None]*240
    g=r<R; a=np.where((g&(r>R-6.2))[...,None],bronze,np.where(g[...,None],gem,a)); solid=(m|g).astype(float)
    a=nd.gaussian_filter(a,(S*.3,S*.3,0)); out=nd.gaussian_filter(nd.binary_dilation(solid>0,iterations=int(1.4*S)).astype(float),S*.35); sh=nd.gaussian_filter(np.roll(solid,(7*S,5*S),(0,1)),5*S)*.5
    sa=nd.gaussian_filter(solid,S*.35)[...,None]; rgb=a*sa+np.array([20,12,18])*(1-sa); al=np.maximum(out,sh); rgb=np.where(out[...,None]>.02,rgb,np.array([8,5,10]))
    save(PARTS+'jade-sentinel-blade-'+n,rgb,al,(W,H),q=88)
# crystal and its cracks; the wyrm's ridge; the rose window's light
W,H=600,800; yy,xx=np.mgrid[0:H,0:W].astype(float); r=np.random.default_rng(6)
# cut glass: a bevel all round in flat facets, and the star cut of its back seen through the face
b=52; inx=np.minimum(xx,W-1-xx); iny=np.minimum(yy,H-1-yy); side=np.where(inx<iny,np.where(xx<W/2,0,1),np.where(yy<H/2,2,3)); dep=np.minimum(inx,iny)
run=np.where(side<2,yy,xx); seg=np.floor((run+(side%2)*37)/np.where(side<2,133,120))
NX=np.choose(side,[-1,1,0,0]).astype(float); NY=np.choose(side,[0,0,-1,1]).astype(float)
J=r.uniform(-.35,.35,(4,12,2)); jt=J[side,np.clip(seg,0,11).astype(int)]
tri=((run+(side%2)*37)/np.where(side<2,133,120)%1-.5)*2; up=(np.abs(tri)<dep/b)
nx=NX*np.where(up,.62,.95)+jt[...,0]+np.where(up,0,np.sign(tri)*.35)*(NY!=0); ny=NY*np.where(up,.62,.95)+jt[...,1]+np.where(up,0,np.sign(tri)*.35)*(NX!=0)
L=np.array([-.5,-.7,.62]); L/=np.linalg.norm(L); nn=np.sqrt(nx*nx+ny*ny+.9); face=(nx*L[0]+ny*L[1]+.95*L[2])/nn
bev=dep<b
cx,cy=W*.54,H*.56; an=np.arctan2((yy-cy)/H*W,xx-cx); rad=np.hypot(xx-cx,(yy-cy)/H*W)
K=12; s=(an/(2*np.pi)*K)%1; idc=np.floor((an/(2*np.pi)*K)%K).astype(int); ring=np.cos((s-.5)*2*np.pi/K)*rad; lev=np.digitize(ring,[95,175,262]); v=r.uniform(0,1,(4,K*2)); tone=v[lev,np.clip(idc*2+(s>.5),0,K*2-1)]
light=(tone-.5)*(.75-.10*lev)+.12*np.cos(an+2.2)
white=np.array([255,255,255]); aqua=np.array([150,226,246]); navy=np.array([14,58,92])
a=np.where(light>0,light*.40,-light*.26); c=np.where((light>0)[...,None],white*.75+aqua*.25,navy)
# seams of the cut
d1=np.minimum(s,1-s)*2*np.pi/K*rad; d2=np.min([np.abs(ring-q) for q in(95,175,262)],0); seam=np.maximum(np.exp(-(d1/1.3)**2)*smooth(rad,30,120),np.exp(-(d2/1.3)**2))*.15; a=np.maximum(a,seam); c=np.where((seam>.06)[...,None],white,c)
e=(face-.60); ba=np.where(e>0,np.clip(e*2.0,0,.86),np.clip(-e*.95,0,.60)); bc=np.where((e>0)[...,None],white*.8+aqua*.2,navy)
# a thin split of colour where the bevel bends the light
spl=np.exp(-((dep-b)/2.2)**2); ba=np.maximum(ba,spl*.75); bc=np.where((spl>.25)[...,None],white,bc)
a=np.where(bev|(spl>.25),ba,a); c=np.where((bev|(spl>.25))[...,None],bc,c)
fr=np.exp(-((dep-b-7)/3.5)**2)*.30*(xx+yy>W*.9); c=c*(1-fr[...,None])+np.array([255,206,150])*fr[...,None]; a=np.maximum(a,fr)
# the index stays clear
a*=1-.72*smooth(np.hypot(xx/150,yy/235),1.25,.75)
save(EFFECTS+'crystal',c,a,(450,600),q=90)
# cracks: a wandering break with flakes lifting off one side
M=Image.new('F',(W,H),0); D=ImageDraw.Draw(M); lines=[]
def crack(x,y,h,n,wd,dep=0):
    P=[(x,y)]; h0=h
    for i in range(n):
        h+=r.normal(0,.34)+(h0-h)*.35; st=r.uniform(22,52); x+=np.cos(h)*st; y+=np.sin(h)*st; P.append((x,y))
        if dep<2 and r.random()<(.34 if dep==0 else .14): crack(x,y,h+r.choice([-1,1])*r.uniform(.5,1.25),int(n*r.uniform(.25,.5)),wd*.6,dep+1)
    lines.append((P,wd))
crack(W*.66,-5,1.85,24,6.2); crack(W*.56,H*.42,.35,9,4.4,1); crack(W*.52,H*.56,2.75,8,4.4,1)
F=np.zeros((H,W)); 
for P,wd in lines:
    m=Image.new('L',(W,H)); dr=ImageDraw.Draw(m)
    for i in range(len(P)-1): dr.line([P[i],P[i+1]],fill=255,width=max(1,int(round(wd*(1-.75*i/len(P))))))
    F=np.maximum(F,nd.gaussian_filter((np.asarray(m)>0).astype(float),.7)*min(1,.6+wd*.1))
near,ix=nd.distance_transform_edt(F<.3,return_indices=True); vx=xx-ix[1]; vy=yy-ix[0]; sidev=(vx*.62+vy*.78)/np.maximum(near,1); ph=fbm(H,W,46,77,4)
flake=np.exp(-near/(5+17*smooth(ph,.45,.75)))*smooth(ph,.42,.6); gleam=flake*np.clip(.1-sidev,0,1)*.62; dark=flake*np.clip(sidev,0,1)*.34
rib=.78+.22*np.cos(near*.95+ph*9); gleam*=rib
sh=nd.shift(F,(2.6,1.8),order=1)*.85
A=np.maximum.reduce([F,sh,gleam,dark]); C=np.where((np.maximum(sh,dark)>np.maximum(F,gleam))[...,None],navy*.8,white*.9+aqua*.1)
save(EFFECTS+'crystal-crack',C,A,(450,600),q=90)
# the ridge the wyrm pushes along under the sand
W,H=900,300; yy,xx=np.mgrid[0:H,0:W].astype(float); X=(xx-W/2)/W*2
crest=H-10-(198*np.exp(-np.abs(X/.34)**2.1)+34*np.exp(-np.abs(X/.72)**2.4))+10*(fbm(H,W,160,3)[0]-.5); body=smooth(yy-crest[None] if crest.ndim==1 else yy-crest,0,5)
up=(yy-crest); hgt=np.sqrt(np.clip(up,0,None))*9*np.exp(-up/260); wv=fbm(H,W,120,9); rip=np.sin(up*.20+X*X*26*np.sign(X+.05)+wv*13)*1.35*smooth(up,6,44)*(1-smooth(np.abs(X),.62,.95)); grain=fbm(H,W,7,21,3)
ridge=-np.abs(xx-W*.47-(up)*.34-16*np.sin(up*.03))*.50; top=np.minimum(hgt+12,ridge+70); h=nd.gaussian_filter(hgt*.4+np.clip(top,-60,80)*.55+rip*1.25+grain*1.6,1.1)
d,sp,_=lit(h,.9,(-.62,-.6,.5)); c=ramp(np.clip(d*1.12-.03+.07*(grain-.5),0,1),[(0,(74,28,52)),(.28,(140,62,72)),(.55,(206,112,92)),(.78,(244,166,118)),(1,(255,222,170))])
foot=smooth(yy,H-4,H-70*(.5+wv)); al=body*np.clip(foot,0,1)*smooth(1-np.abs(X),0,.16)
dust=np.exp(-((yy-(H-34))/30)**2)*smooth(fbm(H,W,90,55),.42,.75)*.62*np.exp(-np.abs(X/.62)**4); rgb=c*(1-dust[...,None])+np.array([250,186,146])*dust[...,None]; al=np.maximum(al,dust)
save(PARTS+'canyon-wyrm-ridge',rgb,al,(720,240))
# the rose window, thrown flat: leaded panes, soft at the edges because the light has travelled
W,H=900,700; yy,xx=np.mgrid[0:H,0:W].astype(float); px=(xx-W/2)/(W/2); py=(yy-H/2)/(H/2); px=px+py*.35; rad=np.hypot(px*1.05,py*.62)*1.25; an=np.arctan2(py*.62,px*1.05); N=12
s=(an/(2*np.pi)*N)%1; ic=np.floor((an/(2*np.pi)*N)%N).astype(int); cols=np.array([(255,70,40),(255,176,60),(190,90,255),(70,140,255),(60,210,140),(255,110,90)])
lev=np.digitize(rad,[.16,.44,.72,.98]); pet=np.hypot((s-.5)*rad*2*np.pi/N,rad-.86)<.085
pal=cols[(ic*(1+lev)+lev*2+pet*3)%6]; lead=np.maximum.reduce([np.exp(-(np.minimum(s,1-s)*2*np.pi/N*rad/.014)**2)*(rad>.16)]+[np.exp(-((rad-q)/.014)**2) for q in(.16,.44,.72,.98)]+[np.exp(-((np.hypot((s-.5)*rad*2*np.pi/N,rad-.86)-.085)/.011)**2)])
t=(1-lead)*(rad<.98)*(.55+.75*fbm(H,W,80,31)); c=nd.gaussian_filter(pal*1.0,(5,5,0)); t=nd.gaussian_filter(t,3.2)
save(PARTS+'hymnal-wraith-light',c,t*.95,(450,350))
