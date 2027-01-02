# Draws the gold coin of src/coins.ts at every tilt and heading, lit from the upper left, into one sheet.
# Run from the project's root: python3 scripts/coin.py
import numpy as np, warnings; warnings.filterwarnings('ignore')
from PIL import Image
CELL=128; SS=3; PHI=24
TH=np.radians([0,3,7,12,18,26,35,45,55,65,75,83,90])
B=np.radians(33); H=.145; FIT=.86
rng=np.random.default_rng(4)
M=640
yy,xx=np.mgrid[1:-1:M*1j,-1:1:M*1j]; rr=np.hypot(xx,yy); aa=np.arctan2(yy,xx)
def blur(a,s):
    f=np.fft.rfft2(a); ky=np.fft.fftfreq(M)[:,None]; kx=np.fft.rfftfreq(M)[None]
    return np.fft.irfft2(f*np.exp(-2*(np.pi*s)**2*(kx**2+ky**2)),s=a.shape)
def noise(s,seed):
    n=blur(np.random.default_rng(seed).standard_normal((M,M)),s); return n/n.std()
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def spike(ang,L,w):
    u=xx*np.cos(ang)+yy*np.sin(ang); v=-xx*np.sin(ang)+yy*np.cos(ang)
    half=np.where(u<L*.22,w*np.clip(u/(L*.22),0,1),w*np.clip((L-u)/(L*.78),0,1))
    return np.where((u>0)&(u<L),np.clip(1-np.abs(v)/np.maximum(half,1e-4),0,1)*np.minimum(1,half/w*1.4),0)
edge=np.ones(720)
rim=smooth(.845,.875,rr)*(1-smooth(.965,1.0,rr)); h=rim*.060
k=44; a2=(aa/(2*np.pi)*k)%1-.5; bd=np.hypot(a2*2*np.pi/k*.79,rr-.79); h+=.034*np.sqrt(np.clip(1-(bd/.032)**2,0,1))
ring=np.exp(-((rr-.70)/.011)**2); h+=.018*ring
s=np.zeros_like(h)
for i in range(4): s=np.maximum(s,.8*spike(np.pi/4+i*np.pi/2,.47,.12))
for i in range(4): s=np.maximum(s,spike(np.pi/2*i,.665,.165))
h+=.125*s
h+=.0007*noise(1.5,1)
h=blur(h,1.0); rough=.10
px=2/M
gx=np.gradient(h,axis=1)/px; gy=-np.gradient(h,axis=0)/px
ao=np.clip(1-(blur(h,9)-h)*13,.38,1.12)
GOLD=np.array([1.0,.60,.135])
def nz(v): return v/np.linalg.norm(v,axis=-1,keepdims=True)
K=nz(np.array([-.52,.62,.60])); R2=nz(np.array([.80,-.1,.55])); K3=nz(np.array([-.05,-.35,.93]))
def env(d,r):
    z=d[...,2:3]; 
    sky=np.clip(z*.5+.5,0,1)
    c=np.array([.20,.135,.085])*(1-sky)+np.array([.62,.56,.50])*sky**1.6
    l=lambda a,k:np.exp(k*((d@a)-1))[...,None]
    s=1/(1+6*r)
    c=c+np.array([1.0,.95,.86])*(3.0*s*l(K,16*s)+.75*l(K,3.2))+np.array([1.0,.86,.66])*(.95*s*l(R2,24*s))+np.array([.9,.95,1])*(.34*l(K3,9))
    below=np.clip(-z,0,1); return c*(1-below*.75)+below*np.array([.05,.07,.12])
def shade(N,V,occ,jit):
    d=2*(N@V)[...,None]*N-V
    c=env(nz(d),rough)
    for j in jit: c=c+env(nz(d+j),rough)
    c=c/(len(jit)+1)
    fres=(1-np.clip(N@V,0,1))[...,None]**5
    c=c*(GOLD+(1-GOLD)*fres*.7)+GOLD*.42*np.clip(N@K,0,1)[...,None]*np.array([1,.86,.62])
    return c*occ[...,None]
def film(c):
    c=c*.80; L=(c@np.array([.3,.59,.11]))[...,None]; f=lambda v:(v*(2.51*v+.03))/(v*(2.43*v+.59)+.14)
    c=.72*c*f(L)/np.maximum(L,1e-4)+.28*f(c); return np.clip(c,0,1)**(1/2.05)
jit=[np.array(j)*.10 for j in((1,0,0),(-1,0,0),(0,1,0),(0,-1,0))]
V=np.array([0,-np.sin(B),np.cos(B)]); UP=np.array([0,np.cos(B),np.sin(B)]); RT=np.array([1,0,0])
n=CELL*SS; sy,sx=np.mgrid[1:-1:n*1j,-1:1:n*1j]; sx=sx/FIT; sy=sy/FIT
def look(m,x,y):
    i=np.clip(((1-y)/2*(M-1)),0,M-1.001); j=np.clip(((x+1)/2*(M-1)),0,M-1.001)
    a,b=i.astype(int),j.astype(int); f,g=i-a,j-b
    return m[a,b]*(1-f)*(1-g)+m[a+1,b]*f*(1-g)+m[a,b+1]*(1-f)*g+m[a+1,b+1]*f*g
def one(th,ph):
    nrm=np.array([np.sin(th)*np.cos(ph),np.sin(th)*np.sin(ph),np.cos(th)])
    ax=np.array([-np.sin(ph),np.cos(ph),0]); Kx=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]])
    R=np.eye(3)+np.sin(th)*Kx+(1-np.cos(th))*(Kx@Kx)
    p=sx[...,None]*(R.T@RT)+sy[...,None]*(R.T@UP); d=R.T@V
    col=np.zeros((n,n,3)); hit=np.zeros((n,n),bool)
    E=lambda x,y:np.interp(np.arctan2(y,x)%(2*np.pi),np.linspace(0,2*np.pi,721),np.append(edge,edge[0]))
    # the face turned to the eye
    s=1 if d[2]>=0 else -1
    if abs(d[2])>1e-3:
        t=(s*H-p[...,2])/d[2]; x=p[...,0]+d[0]*t; y=p[...,1]+d[1]*t
        f=np.hypot(x,y)<E(x,y); x,y=x[f],y[f]; u=x*s
        N=np.stack([-look(gx,u,y)*s*1.0,-look(gy,u,y),np.ones_like(x)*1.0],-1); N[:,2]*=s
        col[f]=shade(nz(N)@R.T,V,look(ao,u,y),jit); hit|=f
    # its rim
    A=d[0]**2+d[1]**2
    if A>1e-6:
        r=np.ones((n,n))
        for _ in range(4):
            b=p[...,0]*d[0]+p[...,1]*d[1]; D=b*b-A*(p[...,0]**2+p[...,1]**2-r*r)
            t=(-b+np.sqrt(np.maximum(D,0)))/A; x=p[...,0]+d[0]*t; y=p[...,1]+d[1]*t; r=E(x,y)
        w=p[...,2]+d[2]*t; f=(D>0)&(np.abs(w)<=H)&~hit
        x,y,w=x[f],y[f],w[f]; a=np.arctan2(y,x)
        ree=np.sin(a*72)*.55
        bev=np.sign(w)*np.clip((np.abs(w)/H-.72)/.28,0,1)**2*1.5
        N=nz(np.stack([np.cos(a+ree*.9),np.sin(a+ree*.9),bev],-1))
        occ=.82+.18*np.cos(a*72)
        col[f]=shade(N@R.T,V,occ,jit); hit|=f
    c=film(col); al=hit.astype(float)
    c=(c*al[...,None]).reshape(CELL,SS,CELL,SS,3).mean((1,3)); al=al.reshape(CELL,SS,CELL,SS).mean((1,3))
    return np.dstack([c/np.maximum(al,1e-4)[...,None],al])
sheet=np.zeros((len(TH)*CELL,PHI*CELL,4))
for i,th in enumerate(TH):
    for j in range(PHI):
        if i==0 and j: sheet[:CELL,j*CELL:(j+1)*CELL]=0; continue
        sheet[i*CELL:(i+1)*CELL,j*CELL:(j+1)*CELL]=one(th,j*2*np.pi/PHI)
Image.fromarray((sheet*255).round().astype('uint8')).save('src/assets/effects/coin.webp',quality=78,alpha_quality=85,method=6)
