import { prefersReducedMotion } from './motion';
import { breaksAt } from './cracks';

/*
 * A beaten opponent blows away, grain by grain. Its painting is drawn again on a canvas larger than the card, so the dust
 * can cross the cloth. The card itself is hidden as this takes its place, in responsive.css.
 */
const MARGIN = { left: 0.45, right: 0.45, top: 0.4, bottom: 0.5 };
const LASTS = 1250;

const COMMON = `
precision highp float;
uniform sampler2D art; uniform vec2 window0; uniform vec2 window1; uniform float cover; uniform float aspect; uniform float T; uniform vec2 struck; uniform float seed;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)+seed); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+vec2(17.3,9.1); a*=.5; } return s/.97; }
/* The card as it stood: its painting in its window, and the dark frame around it. */
vec3 card(vec2 p, float blurred){
  vec2 q=(p-window0)/(window1-window0);
  float a=aspect*(window1.x-window0.x)/(window1.y-window0.y);
  vec2 uv=a>cover ? vec2(q.x,(q.y-.5)*cover/a+.5) : vec2((q.x-.5)*a/cover+.5,q.y);
  vec3 c=texture2D(art,clamp(uv,0.001,.999),blurred).rgb;
  vec2 in2=step(vec2(0.),q)*step(q,vec2(1.)); return mix(vec3(.09,.075,.06),c,in2.x*in2.y);
}
/* How far inside the card's rounded edge, in card heights. */
float within(vec2 p){ vec2 h=vec2(aspect,1.)*.5,d=abs((p-.5)*vec2(aspect,1.))-h+.03; return -(length(max(d,0.))+min(max(d.x,d.y),0.)-.03); }
`;

/* What is still on the card. */
const FACE = `
void main(){
  float in1=smoothstep(0.,.006,within(at)); vec2 w=vec2(at.x*aspect,at.y);
  float e=leaves(at)-T;
  vec3 c=card(at,0.); float l=dot(c,vec3(.3,.59,.11));
  c=mix(c,vec3(l)*vec3(1.,.93,.84)*.9,smoothstep(.16,0.,e)*.35);
  float a=in1*step(0.,e);
  gl_FragColor=vec4(c,1.)*a;
}`;
/* When each grain of the picture lets go: from the blow outward, and in wandering drifts. */
const LEAVES = `float leaves(vec2 p){ vec2 w=vec2(p.x*aspect,p.y); return clamp(.02+.52*(distance(w,vec2(struck.x*aspect,struck.y))/(aspect*.72)*.62+(fbm(w*3.4)-.28)*.85),.015,.60); }`;

const GRAINS_V = `
attribute vec2 grain; varying vec4 tint; varying float soft; uniform vec4 room; uniform float unit;
${COMMON.replace(',blurred)', ')')}${LEAVES}
void main(){
  float r=hash(grain*91.7),r2=hash(grain*37.1+3.); float born=leaves(grain); float life=.34+.36*r; float age=(T-born)/life;
  vec2 w=vec2(grain.x*aspect,grain.y);
  float go=max(age,0.);
  // A breath across the table takes it, curling as it goes.
  vec2 wind=vec2(.62+.5*r,-.24-.30*r2);
  float a=fbm(w*2.6+vec2(T*1.4,0.))*12.; vec2 curl=vec2(cos(a),sin(a))*.20;
  w+=wind*go*go*.75+curl*go*(.35+.65*go)+vec2(0.,.16*go*go*go*r2);
  vec2 q=vec2(w.x/aspect,w.y); vec2 c=(q-room.xy)/(room.zw-room.xy);
  gl_Position=vec4(c.x*2.-1.,1.-c.y*2.,0.,1.);
  float show=step(0.,age)*step(age,1.);
  gl_PointSize=show*unit*(1.75-.95*go)*(.8+.7*r2);
  vec3 p=card(grain,0.); float l=dot(p,vec3(.3,.59,.11));
  p=mix(p,vec3(l)*vec3(1.,.93,.84)*.8,.30+.3*go); p=p*(.92+.34*r)+.02;
  tint=vec4(p,(1.-pow(go,3.5))*.97); soft=go;
}`;
const GRAINS_F = `precision highp float; varying vec4 tint; varying float soft; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=mix(1.,smoothstep(1.,.35,d),min(1.,soft*6.))*tint.a; gl_FragColor=vec4(tint.rgb*a,a); }`;

export function crumble(host: HTMLElement, { art, picture, boss, pace }: { art: string; picture: Element | null; boss: boolean; pace: number }): void {
  if (prefersReducedMotion()) return;
  const [width, height] = [host.offsetWidth, host.offsetHeight];
  const frame = host.getBoundingClientRect();
  if (!width || !frame.width) return;
  const seen = picture?.getBoundingClientRect() ?? frame;
  /** Where the browser can't draw it, the painting only fades. */
  const fade = () => {
    const still = new Image();
    still.src = art;
    still.className = 'foe-death';
    Object.assign(still.style, { inset: '0', width: '100%', height: '100%', objectFit: 'cover' });
    const gone = still.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420 * pace, delay: breaksAt(boss) * pace, fill: 'both' });
    gone.onfinish = gone.oncancel = () => still.remove();
    host.append(still);
  };
  const canvas = document.createElement('canvas');
  canvas.className = 'foe-death';
  const [x0, y0, x1, y1] = [-MARGIN.left, -MARGIN.top, 1 + MARGIN.right, 1 + MARGIN.bottom];
  const [w, h] = [width * (x1 - x0), height * (y1 - y0)];
  const sharp = Math.min(1.5, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * sharp);
  canvas.height = Math.round(h * sharp);
  Object.assign(canvas.style, { left: `${x0 * width}px`, top: `${y0 * height}px`, width: `${w}px`, height: `${h}px` });
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return fade();
  const build = (vertex: string, fragment: string) => {
    const made = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const part = gl.createShader(type)!;
      gl.shaderSource(part, source);
      gl.compileShader(part);
      if (!gl.getShaderParameter(part, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(part) ?? '');
      gl.attachShader(made, part);
    }
    gl.linkProgram(made);
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(made) ?? '');
    return made;
  };
  const image = new Image();
  image.src = art;
  void image.decode().then(() => {
    if (!host.isConnected) return;
    const face = build(
      'attribute vec2 corner; varying vec2 at; uniform vec4 room; void main(){ at=mix(room.xy,room.zw,vec2(corner.x*.5+.5,.5-corner.y*.5)); gl_Position=vec4(corner,0.,1.); }',
      `precision highp float; varying vec2 at;${COMMON}${LEAVES}${FACE}`
    );
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    // A square copy, so the picture can be read blurred.
    const copy = document.createElement('canvas');
    copy.width = copy.height = 1024;
    copy.getContext('2d')!.drawImage(image, 0, 0, 1024, 1024);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, copy);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fill = (program: WebGLProgram, name: string, data: Float32Array) => {
      const buffer = gl.createBuffer();
      const place = gl.getAttribLocation(program, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      return () => {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.enableVertexAttribArray(place);
        gl.vertexAttribPointer(place, 2, gl.FLOAT, false, 0, 0);
      };
    };
    const corners = fill(face, 'corner', new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
    const across = 210;
    const down = Math.round((across * height) / width);
    const grains = build(GRAINS_V, GRAINS_F);
    const points = fill(grains, 'grain', Float32Array.from({ length: across * down * 2 }, (_, i) => (i % 2 ? (Math.floor((i >> 1) / across) + 0.5) / down : (((i >> 1) % across) + 0.5) / across)));
    const box = (part: number, whole: number, size: number) => (part - whole) / size;
    const settle = (program: WebGLProgram, t: number) => {
      gl.useProgram(program);
      const u = (name: string) => gl.getUniformLocation(program, name);
      gl.uniform4f(u('room'), x0, y0, x1, y1);
      gl.uniform2f(u('window0'), box(seen.left, frame.left, frame.width), box(seen.top, frame.top, frame.height));
      gl.uniform2f(u('window1'), box(seen.right, frame.left, frame.width), box(seen.bottom, frame.top, frame.height));
      gl.uniform1f(u('cover'), image.naturalWidth / image.naturalHeight);
      gl.uniform1f(u('aspect'), width / height);
      gl.uniform1f(u('T'), t);
      gl.uniform2f(u('struck'), 0.47, 0.54);
      gl.uniform1f(u('seed'), (art.length % 17) * 0.031);
      gl.uniform1f(u('unit'), (width / across) * sharp);
    };
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const length = LASTS * (boss ? 1.45 : 1) * pace;
    const draw = () => {
      const t = (performance.now() - begins) / length;
      if (t >= 1 || !host.isConnected) {
        canvas.remove();
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return;
      }
      if (t >= 0) {
        if (!canvas.isConnected) host.append(canvas);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        settle(face, t);
        corners();
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        settle(grains, t);
        points();
        gl.drawArrays(gl.POINTS, 0, across * down);
      }
      requestAnimationFrame(draw);
    };
    draw();
  }).catch(fade);
  const begins = performance.now() + breaksAt(boss) * pace;
}
