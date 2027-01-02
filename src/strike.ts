import { prefersReducedMotion } from './motion';

/*
 * What a hand of one element does to the opponent's picture as it lands. Each works on the painting itself: fire
 * lights it, ice bends what lies under it, and a tear pulls it in. Every hit also beats dust out from under the card.
 */
const HEAD = `
precision highp float; varying vec2 at;
uniform sampler2D art; uniform float cover, aspect, T, K, seed; uniform vec2 struck, from0, from1;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)+seed); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 hash2(vec2 p){ return vec2(hash(p),hash(p+17.3)); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+vec2(17.3,9.1); a*=.5; } return s/.97; }
/* The painting where it hangs now. Some are drawn larger than their frame. */
vec3 paint(vec2 p,float soft){ p=(p-from0)/(from1-from0); vec2 uv=aspect>cover ? vec2(p.x,(p.y-.5)*cover/aspect+.5) : vec2((p.x-.5)*aspect/cover+.5,p.y); return texture2D(art,clamp(uv,.002,.998),soft).rgb; }
vec4 over(vec4 a,vec4 b){ return a+b*(1.-a.a); }
`;

export type StrikeElement = 'fire' | 'frost' | 'arcane';
const ELEMENTS: Record<StrikeElement, string> = {
  // One stroke of fire swings round the opponent, and the painting falls into dusk but for its light.
  fire: `
float lum(vec2 p,float soft){ return dot(paint(p,soft),vec3(.3,.59,.11)); }
/* The painting read as if it had depth, so it can be lit. */
vec2 slope(vec2 p){ float e=.012; return vec2(lum(p+vec2(e,0.),3.4)-lum(p-vec2(e,0.),3.4),lum(p+vec2(0.,e),3.4)-lum(p-vec2(0.,e),3.4)); }
/* Flat tones with hard edges, as the card art is painted. */
vec3 steps(float h){ vec3 c=vec3(.36,.05,.07); c=mix(c,vec3(.80,.16,.07),smoothstep(.20,.235,h)); c=mix(c,vec3(.98,.42,.09),smoothstep(.38,.42,h)); c=mix(c,vec3(1.,.72,.24),smoothstep(.58,.62,h)); return mix(c,vec3(1.,.95,.74),smoothstep(.80,.84,h)); }
void main(){
  vec2 w=(at-vec2(.50,.47))*vec2(aspect,1.); float tilt=-.42; w=vec2(w.x*cos(tilt)-w.y*sin(tilt),w.x*sin(tilt)+w.y*cos(tilt)); vec2 q=vec2(w.x,w.y*2.15); float r=length(q); float an=atan(q.y,q.x); // 0 right, + toward the viewer
  float go=1.-pow(1.-min(1.,T/.40),2.); float gone=smoothstep(.46,.98,T); float power=mix(.72,1.05,K);
  float head=-4.9+go*5.5+T*.35; float span=mix(3.1,1.5,gone); float best=0.; vec4 o; vec2 s=slope(at); float near=.5+.5*sin(an);
  for(int k=0;k<2;k++){ float a=an+float(k)*6.2832-3.1416; float behind=head-a; if(behind<0.) continue; float tail=1.-behind/span; if(tail<=0.) continue;
    float along=a*1.5-T*5.; float n=noise(vec2(along*2.2,r*5.-T*4.)),n2=noise(vec2(along*6.+n*2.,r*13.-T*9.)); float mid=.56*power+.035*sin(a*3.+T*9.); float wide=(.19*smoothstep(.12,.95,near)+.012)*pow(smoothstep(0.,.45,behind),.7)*pow(tail,.7)*power; 
    float off=(r-mid)/max(wide,.001); float out1=off>0. ? off/(1.+2.4*n*n+1.1*n2*n) : -off*1.25; float h=(1.-out1)*(.80+.45*n2)*smoothstep(.10,.30,near)-gone*(.55+1.5*n)+.06; h*=mix(.72,1.05,near); best=max(best,h); }
  float glow=exp(-pow(abs(r-.5)/.34,2.))*smoothstep(0.,.14,T)*(1.-gone)*power; vec3 p=paint(at,0.); float face=clamp(.62+dot(normalize(w+1e-4),s)*5.,.1,1.6);
  vec3 lit=p*mix(vec3(1.),vec3(.42,.30,.42),.85*smoothstep(0.,.16,T)*(1.-gone))+(p*vec3(1.9,.70,.16)+vec3(.05,.01,0.))*glow*face; o=vec4(lit,1.);
  float a=smoothstep(.17,.205,best); o.rgb+=vec3(.5,.09,.02)*smoothstep(.03,.17,best)*(1.-a)*.6; o=over(vec4(steps(best)*a,a),o); gl_FragColor=o*(smoothstep(0.,.05,T)*(1.-smoothstep(.90,1.,T)));
}`,
  frost: `
void main(){
  vec2 w=(at-struck)*vec2(aspect,1.); float r=length(w); float ang=atan(w.y,w.x);
  float grow=(1.-pow(1.-min(1.,T/.30),3.))*mix(.42,1.05,K); float gone=smoothstep(.66,1.,T);
  vec4 o=vec4(0.); vec2 bend=vec2(0.); float lit=0.,line=0.,ice=0.,tint=0.;
  // Long crystals shoot outward, and smaller ones pack in between them.
  for(int k=0;k<2;k++){
    float n=k==0 ? 17. : 31.; float fine=k==0 ? 1.45 : 2.6;
    vec2 g=vec2((ang/6.2832+.5)*n+(noise(w*5.)-.5)*.5,log(r+.05)*fine+(noise(w*9.+3.)-.5)*.5); vec2 i=floor(g),f=fract(g); float d1=9.,d2=9.; vec2 id=vec2(0.),to=vec2(0.);
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 c=vec2(float(x),float(y)); vec2 cellId=i+c; cellId.x=mod(cellId.x,n); vec2 q=c+.12+.76*hash2(cellId+float(k)*31.)-f; float d=dot(q,q); if(d<d1){ d2=d1; d1=d; id=cellId; to=q; } else if(d<d2) d2=d; }
    float edge=sqrt(d2)-sqrt(d1); float far=exp((id.y+.1)/fine)-.05; float h1=hash(id+float(k)*7.);
    // A whole crystal arrives at once, out to a broken edge.
    float born=smoothstep(0.,.05,grow-far*(.72+.85*h1)-.02); float left=1.-smoothstep(h1*.55,h1*.55+.4,gone);
    float on=born*left*(k==0 ? 1. : step(.28,h1)*.75);
    vec2 tilt=(hash2(id+3.)-.5); float slope=dot(to,normalize(tilt+1e-3));
    bend+=on*(tilt*.085+to*vec2(.012,.02)); 
    float face=.5+dot(normalize(vec3(tilt*2.3,.75)),normalize(vec3(-.5,-.7,.6)))*.5+slope*.34;
    float px=.035+.02*float(k); line=max(line,on*smoothstep(px,0.,edge)*(k==0 ? 1. : .6)); lit=mix(lit,face,on*(k==0 ? 1. : .5)); ice=max(ice,on); tint=max(tint,on*h1);
  }
  vec3 p=paint(at+bend,0.); p.r=mix(p.r,paint(at+bend*1.25,0.).r,.8); p.b=mix(p.b,paint(at+bend*.78,0.).b,.8);
  float l=dot(p,vec3(.3,.59,.11));
  vec3 c=mix(p,mix(vec3(.10,.27,.44),vec3(.80,.94,1.),l*.75+.12),.34); c*=.62+.85*lit; c+=vec3(.75,.92,1.)*pow(max(0.,lit-.34),2.)*1.1;
  float rime=smoothstep(.45,.75,fbm(w*26.))*.35*smoothstep(.0,.5,r); c=mix(c,vec3(.93,.98,1.),rime);
  c=mix(c,vec3(.95,.99,1.),line*.85);
  float shine=smoothstep(.05,0.,abs(dot(w,vec2(.77,.64))+.95-T*2.9)); c+=shine*lit*vec3(.75,.85,.95)*.8;
  // Cold runs on ahead of it over the paint.
  float veil=smoothstep(.34,0.,r-grow)*smoothstep(0.,.08,T)*(1.-gone)*(.30+.5*fbm(w*13.+4.)); o=vec4(vec3(.80,.92,1.)*veil*.62,veil*.62);
  o=over(vec4(c,1.)*ice,o);
  gl_FragColor=o*(.46+.54*line);
}`,
  arcane: `
float jag(float x,float s){ float i=floor(x),f=fract(x); return mix(hash(vec2(i,s)),hash(vec2(i+1.,s)),f); }
/* How far outside a tear, over its half width: below 0 is through it. */
float rip(vec2 w,vec2 mid,float a,float len,float wide,float s){
  vec2 q=w-mid; q=vec2(q.x*cos(a)+q.y*sin(a),-q.x*sin(a)+q.y*cos(a)); float u=q.x/len; if(abs(u)>1.) return length(vec2((abs(u)-1.)*len,q.y));
  q.y+=(jag(u*5.+9.,s)-.5)*.11*len+(jag(u*15.,s+3.)-.5)*.035*len;
  float side=q.y>0. ? 1. : 2.; float half_=wide*pow(1.-abs(u),.8)*(.55+.75*jag(u*9.+4.,s+side)+.3*jag(u*27.,s+side*5.));
  return abs(q.y)-half_;
}
void main(){
  vec2 w=(at-vec2(.5,.52))*vec2(aspect,1.);
  float open=(1.-pow(1.-min(1.,T/.16),3.))*(1.+.05*sin(T*30.)*exp(-T*5.))*(1.-pow(smoothstep(.66,.97,T),2.)); open*=mix(.55,1.,K);
  float run=mix(.55,1.,min(1.,T/.10));
  float d=rip(w,vec2(0.),-.62,.66*run,.19*open,1.);
  d=min(d,rip(w,vec2(.30,.06),-1.15,.20*run,.016*open,4.)); d=min(d,rip(w,vec2(-.34,-.02),-.10,.19*run,.014*open,8.));
  float e=.004; vec2 away=vec2(rip(w+vec2(e,0.),vec2(0.),-.62,.66*run,.19*open,1.)-rip(w-vec2(e,0.),vec2(0.),-.62,.66*run,.19*open,1.),rip(w+vec2(0.,e),vec2(0.),-.62,.66*run,.19*open,1.)-rip(w-vec2(0.,e),vec2(0.),-.62,.66*run,.19*open,1.)); away/=length(away)+1e-4;
  // The paint is drawn toward it and smears as it goes.
  float pull=exp(-max(d,0.)*9.)*open; vec2 from=at+away*pull*.085/vec2(aspect,1.);
  vec3 p=paint(from,0.); p=mix(p,paint(from+away*.02,0.),.5); p*=1.-.55*exp(-max(d,0.)*22.)*open; p+=vec3(.34,.16,.62)*exp(-max(d,0.)*26.)*.5*open;
  float here=smoothstep(.02,.12,pull); vec4 o=vec4(p*here,here);
  // Beyond lies a deep sky, farther off than the card.
  vec2 s=w*1.5+vec2(T*.10,-T*.05); float n=fbm(s*2.2+fbm(s*3.)*1.3); float m=fbm(s*4.6+7.);
  vec3 sky=mix(vec3(.018,.010,.060),vec3(.20,.06,.42),smoothstep(.35,.75,n)); sky=mix(sky,vec3(.86,.34,.72),smoothstep(.56,.84,n)*smoothstep(.35,.7,m)*.85); sky+=vec3(.16,.42,.75)*smoothstep(.55,.85,m)*.55;
  for(int k=0;k<2;k++){ float z=k==0 ? 30. : 15.; vec2 g=s*z+float(k)*5.; vec2 c=floor(g); float h=hash(c); vec2 st=fract(g)-.5-(hash2(c+2.)-.5)*.6; sky+=vec3(1.,.96,.92)*step(k==0 ? .80 : .86,h)*smoothstep(k==0 ? .15 : .13,0.,length(st))*(.6+.4*sin(T*24.+h*60.)); }
  sky*=.45+.75*smoothstep(0.,-.05,d);
  float in1=smoothstep(.0025,-.0025,d)*step(.001,open); o=over(vec4(sky*in1,in1),o);
  float rim=smoothstep(.0075,.0,abs(d))*step(.02,open)*min(1.,open*1.6); o.rgb=mix(o.rgb,vec3(.93,.84,1.),rim); o.a=max(o.a,rim);
  gl_FragColor=o;
}`,
};
const LASTS: Record<StrikeElement, number> = { fire: 1000, frost: 1000, arcane: 900 };

/* Dust is beaten out from under the card. It rolls low over the cloth, thins and settles. */
const DUST = `
precision highp float; varying vec2 at; uniform vec2 size, card; uniform float T, K, seed;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)+seed); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+vec2(17.3,9.1); a*=.5; } return s/.97; }
float box(vec2 p){ vec2 d=abs(p)-card*.5+.03; return length(max(d,0.))+min(max(d.x,d.y),0.)-.03; }
void main(){
  vec2 p=(at-.5)*size; float d=box(p); vec2 g=normalize(vec2(box(p+vec2(.01,0.))-box(p-vec2(.01,0.)),box(p+vec2(0.,.01))-box(p-vec2(0.,.01)))+1e-5);
  float out1=1.-pow(1.-T,2.2); float reach=mix(.35,.85,K); float edge=smoothstep(.5*size.x,.5*size.x-.25,abs(p.x))*smoothstep(.5*size.y,.5*size.y-.25,abs(p.y));
  vec2 q=p*3.4-g*out1*1.5; float n=fbm(q+fbm(q*1.7+T)*.9); float front=out1*reach*.62;
  float body=smoothstep(front+.07,front-.10,d+(n-.5)*.30)*smoothstep(-.02,.05,d); float a=body*smoothstep(.34,.72,n)*pow(1.-T,1.5)*.62*K*edge;
  float shade=.62+.55*smoothstep(-.3,.3,(fbm(q+vec2(.12,.18))-n)*4.); gl_FragColor=vec4(vec3(.80,.76,.70)*shade*a,a);
}`;

interface Stage { canvas: HTMLCanvasElement; gl: WebGLRenderingContext; programs: Map<string, WebGLProgram>; lost: boolean; turn: number }

function stage(): Stage | null {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const made: Stage = { canvas, gl, programs: new Map(), lost: false, turn: 0 };
  // A phone may take it back while the game is away. The next fight asks for another.
  canvas.addEventListener('webglcontextlost', () => { made.lost = true; canvas.remove(); });
  return made;
}

function ready({ gl, programs }: Stage, fragment: string): WebGLProgram {
  const known = programs.get(fragment);
  if (known) return known;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, 'attribute vec2 corner; varying vec2 at; void main(){ at=vec2(corner.x*.5+.5,.5-corner.y*.5); gl_Position=vec4(corner,0.,1.); }'], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const part = gl.createShader(type)!;
    gl.shaderSource(part, source);
    gl.compileShader(part);
    gl.attachShader(program, part);
  }
  gl.bindAttribLocation(program, 0, 'corner');
  gl.linkProgram(program);
  programs.set(fragment, program);
  return program;
}

let card: Stage | null = null;
let cloth: Stage | null = null;
let hung: { art: string; cover: number } | null = null;

/** Hangs the opponent's painting and readies what can strike it, so nothing is fetched or built as a hit lands. */
export async function readyStrikes(art: string): Promise<void> {
  if (prefersReducedMotion()) return;
  const picture = new Image();
  picture.src = art;
  try { await picture.decode(); } catch { return; }
  if (!card || card.lost) { card = stage(); hung = null; }
  if (!cloth || cloth.lost) cloth = stage();
  if (cloth) ready(cloth, DUST);
  if (!card || hung?.art === art) return;
  const { gl } = card;
  Object.values(ELEMENTS).forEach((element) => ready(card!, HEAD + element));
  // A square copy, so the picture can be read blurred.
  const copy = document.createElement('canvas');
  copy.width = copy.height = 1024;
  copy.getContext('2d')!.drawImage(picture, 0, 0, 1024, 1024);
  if (!hung) gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, copy);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  hung = { art, cover: picture.naturalWidth / picture.naturalHeight };
}

function play(on: Stage, fragment: string, host: HTMLElement, length: number, values: Record<string, number | [number, number]>) {
  const { canvas, gl } = on;
  const program = ready(on, fragment);
  const begins = performance.now();
  const turn = ++on.turn;
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.useProgram(program);
  for (const [name, v] of Object.entries(values)) {
    const where = gl.getUniformLocation(program, name);
    if (typeof v === 'number') gl.uniform1f(where, v);
    else gl.uniform2f(where, v[0], v[1]);
  }
  const clock = gl.getUniformLocation(program, 'T');
  host.append(canvas);
  const draw = () => {
    // A newer hit has taken the canvas over.
    if (turn !== on.turn || on.lost) return;
    const t = (performance.now() - begins) / length;
    if (t >= 1 || !host.isConnected) return canvas.remove();
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(clock, t);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    requestAnimationFrame(draw);
  };
  draw();
}

/** Fire, ice or a tear across the painting. Where the browser can't draw it, the flash and sparks carry the hit. */
export function strike(host: HTMLElement, { art, picture, element, bite, pace }: { art: string; picture: Element | null; element: StrikeElement; bite: number; pace: number }): void {
  if (prefersReducedMotion() || !card || card.lost || hung?.art !== art) return;
  const [width, height] = [host.offsetWidth, host.offsetHeight];
  const frame = host.getBoundingClientRect();
  if (!frame.width) return;
  const seen = picture?.getBoundingClientRect() ?? frame;
  const sharp = Math.min(1.5, window.devicePixelRatio || 1);
  card.canvas.width = Math.round(width * sharp);
  card.canvas.height = Math.round(height * sharp);
  play(card, HEAD + ELEMENTS[element], host, LASTS[element] * pace, {
    cover: hung.cover, aspect: width / height, K: bite, seed: (art.length % 13) * 0.071, struck: [0.47, 0.54],
    from0: [(seen.left - frame.left) / frame.width, (seen.top - frame.top) / frame.height],
    from1: [(seen.right - frame.left) / frame.width, (seen.bottom - frame.top) / frame.height],
  });
}

/** Dust jumps from under the card's edges. */
export function beatDust(host: HTMLElement, { power, pace }: { power: number; pace: number }): void {
  if (prefersReducedMotion() || !cloth || cloth.lost) return;
  const [width, height] = [host.offsetWidth, host.offsetHeight];
  if (!height) return;
  const out = 1.15 * height;
  const [w, h] = [width + out * 2, height + out * 2];
  cloth.canvas.width = Math.round(w / 2);
  cloth.canvas.height = Math.round(h / 2);
  Object.assign(cloth.canvas.style, { left: `${-out}px`, top: `${-out}px`, width: `${w}px`, height: `${h}px` });
  play(cloth, DUST, host, 1000 * pace, { size: [w / height, h / height], card: [width / height, 1], K: Math.min(1.2, power), seed: 0.13 });
}
