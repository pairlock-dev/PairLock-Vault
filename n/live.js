// Live engravings. One hidden renderer draws every picture in turn, in small slices, and only while it's on screen.
// Each picture is a solid shape from shapes.js, engraved with the same lines as the hero. The pointer carries the light.
// spin: drag it to turn it. The number is how many times it turns when dragged across its full width
// halo: centre and size of the banknote rosette behind it. With a size of -1, only the sea thins out. edge: where it thins out, as parts of the picture [top, right, bottom, left]
const LIVE = {
  forum:  { play: "loop", secs: 10, spin: -2.4, halo: [0.5, 0.42, 0.27], edge: [0, 0, 0, 0] },
  denar:  { play: "loop", secs: 8, spin: -1.1, halo: [0.5, 0.5, 0.5], edge: [0, 0, 0, 0] },
  mint:   { play: "hand", steps: 13, edge: [0, 0, 0, 0] },
  doric:  { play: "loop", secs: 6, spin: 1, edge: [0, 0, 0, 0] },
  ionic:  { play: "loop", secs: 6, spin: 1, edge: [0, 0, 0, 0] },
  corin:  { play: "look", edge: [0, 0, 0, 0], head: 0.5 },
  fossor: { play: "loop", secs: 6, spin: 1, edge: [0, 0, 0, 0] },
  leo:    { play: "loop", secs: 4, spin: 0, edge: [0, 0, 0, 0] },
  saxum:  { play: "loop", secs: 9, edge: [0, 0, 0, 0] },
  machina: { play: "loop", secs: 5, edge: [0, 0, 0, 0] },
  quantum: { play: "loop", secs: 9, edge: [0, 0, 0, 0] },
  dial:   { play: "loop", secs: 9, sun: [0.47, 0.36], edge: [0, 0, 0, 0] },
  gears:  { play: "loop", secs: 14, spin: 4, edge: [0, 0, 0, 0] },
  navis:  { play: "loop", secs: 4.5, spin: 3, edge: [0, 0.3, 0.22, 0.3], halo: [0.5, 0.5, -1] },
  ship:   { play: "loop", secs: 4.5, spin: 3, edge: [0, 0.3, 0.22, 0.3], halo: [0.5, 0.5, -1] },
  aqua:   { play: "loop", secs: 5, spin: 5, edge: [0, 0.2, 0.18, 0.2] },
  libra:  { play: "loop", secs: 5, spin: 1, edge: [0, 0, 0, 0] },
  via:    { play: "loop", secs: 7, edge: [0, 0.06, 0.3, 0.06] },
  sphinx: { play: "loop", secs: 48, spin: 0.5, edge: [0, 0, 0, 0] },
  herm:   { play: "look", halo: [0.5, 0.215, 0.13], edge: [0, 0, 0, 0], head: 0.5 },
  walk:   { play: "loop", secs: 9, edge: [0, 0, 0, 0] }, // only drawn once, into stills (art-tools/walk.js)
  pila:   { play: "loop", secs: 9, edge: [0, 0, 0, 0] }, // only drawn once, into stills (the road to mainnet)
  murus:  { play: "loop", secs: 12, edge: [0, 0, 0, 0] },
  stoa:   { play: "loop", secs: 12, edge: [0, 0, 0, 0] },
  fabrica: { play: "loop", secs: 20, edge: [0, 0, 0, 0] },
  fons:   { play: "loop", secs: 6, edge: [0, 0, 0, 0] },
  porta:  { play: "hand", steps: 5, edge: [0, 0, 0, 0] },
  arca:   { play: "loop", secs: 9, edge: [0, 0, 0, 0] },
  fonsT:  { play: "loop", secs: 6, edge: [0, 0, 0, 0] },
  stoaT:  { play: "loop", secs: 12, edge: [0, 0, 0, 0] },
  arcaT:  { play: "loop", secs: 9, edge: [0, 0, 0, 0] },
  aquaT:  { play: "loop", secs: 5, edge: [0, 0.14, 0, 0.14] },
  pontT:  { play: "loop", secs: 6, edge: [0, 0.12, 0.2, 0.12] },
  shorQ:  { play: "loop", secs: 6, edge: [0, 0, 0, 0] },
  groverQ: { play: "loop", secs: 10, edge: [0, 0.1, 0.1, 0.1] },
};
// The first time each picture is seen, it's put together. parts: the pieces, as boxes on its grid [left, top, right, bottom], or circles [x, y, size]
// moves: one per piece [starts after, takes, from how far across, from how far down]. From above it falls, from below it rises out of the ground
// The ones without an entry here are engraved line by line instead
const strips = (xs, top, end) => xs.slice(1).map((x, i) => [xs[i], top, x, end]), all7 = [0, 69, 138, 207, 276, 345, 414, 480];
const ENTER = {
  forum:  { parts: [[0, 236, 480, 264], ...strips([0, 116, 194, 286, 364, 480], 53, 236), [0, 0, 480, 53]], moves: [[0, 0.35, 0, 26], [0.2, 0.6, 0, 200], [0.35, 0.6, 0, 200], [0.6, 0.7, 0, 200], [0.35, 0.6, 0, 200], [0.2, 0.6, 0, 200], [1, 0.3, 0, -52]] },
  denar:  { parts: [[0, 0, 330, 264]], moves: [[0, 1.8, 0, 0]], strike: 1, spin: 1.2 }, // struck, not dropped: a press, a glint of light, then its slow turn
  doric:  { parts: [[0, 0, 150, 236]], moves: [[0, 0.8, 0, 226]] },
  ionic:  { parts: [[0, 0, 150, 236]], moves: [[0.18, 0.8, 0, 226]] },
  corin:  { parts: [[0, 0, 150, 236]], moves: [[0.36, 0.8, 0, 226]] },
  fossor: { parts: [[0, 0, 150, 236]], moves: [[0.54, 0.8, 0, 226]] },
  gears:  { parts: [[61, 106, 30], [132, 75, 57], [253, 92, 74], [350, 65, 39], [403, 97, 30]], moves: [[0.5, 0.55, -90, 40], [0.25, 0.55, -70, -90], [0, 0.55, 0, 110], [0.25, 0.55, 70, -90], [0.5, 0.55, 90, 40]], spin: 4 },
  libra:  { parts: [[92, 64, 186, 236], [0, 0, 280, 64], [0, 64, 92, 236], [186, 64, 280, 236]], moves: [[0, 0.7, 0, 170], [0.6, 0.35, 0, -150], [0.6, 0.35, 0, -150], [0.6, 0.35, 0, -150]] },
  aqua:   { parts: [...strips(all7, 38, 196), ...strips(all7, 0, 38)], moves: [...Array(14).keys()].map((k) => (k < 7 ? [k * 0.11, 0.6, 0, 160] : [0.55 + (k - 7) * 0.11, 0.25, 0, -42])) },
  via:    { parts: [...strips([0, 80, 160, 240, 320, 400, 480], 0, 77), [0, 77, 480, 112]], moves: [...[0, 1, 2, 3, 4, 5].map((k) => [0.25 + k * 0.14, 0.28, 0, -80]), [0, 0.4, 0, 38]] },
  herm:   { parts: [[0, 0, 200, 312]], moves: [[0, 1.1, 0, 300]] },
};
const still = matchMedia("(prefers-reduced-motion:reduce)").matches;
const live = { items: {}, paused: still, pointer: null, t: 0 };
const u32 = (h) => (0xff000000 | (parseInt(h.slice(5, 7), 16) << 16) | (parseInt(h.slice(3, 5), 16) << 8) | parseInt(h.slice(1, 3), 16)) >>> 0;
let bayer = [[0]];
while (bayer.length < 8) { const n = bayer.length, b = bayer; bayer = Array.from({ length: 2 * n }, (_, j) => Array.from({ length: 2 * n }, (_, i) => 4 * b[j % n][i % n] + [[0, 2], [3, 1]][(j / n) | 0][(i / n) | 0])); }
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

const picture = async (name) => { // the hero's and the plates' surfaces
  if (window.ART_DATA) { const i = new Image(); i.src = ART_DATA[name]; await i.decode(); return i; }
  let data = window.GET && (await GET[name]); // already on its way. If that failed, try again
  if (!data) { const r = await fetch(`art/${name}.webp`); if (!r.ok) throw Error(`${name} is missing`); data = await r.blob(); }
  return createImageBitmap(data, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
};

// ---- The renderer ----
const press = (() => {
  const VERT = "#version 300 es\nvoid main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0,1);}";
  const HEAD = "#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n";
  // Step 1: what each point is. Which way it faces, how pale it is, how far away, and whether it's in shadow
  const MARCH = (s) => `${HEAD}#define PI 3.14159265
layout(location=0) out vec4 A;layout(location=1) out vec4 Z;uniform vec2 R;uniform vec4 B,V,AN;uniform vec3 C,L;uniform sampler2D TX;
float tx(vec2 u){return (u.y<0.||u.y>1.)?0.:textureLod(TX,u,0.).r;}
${tools(s.map + (s.mark || ""))}
vec2 map(vec3 p){${s.map}}
float mark(vec3 p,vec3 n,float id){${s.mark || "return 0.;"}}
vec3 nrm(vec3 p){vec3 n=vec3(0);for(int i=0;i<4;i++){vec3 e=vec3(i==0||i==3?1:-1,i==1||i==3?1:-1,i==2||i==3?1:-1);n+=e*map(p+e*.006).x;}return normalize(n);}
float pale(float i){return i==20.?.98:i==21.?.80:i==22.?.58:i==23.?.10:i==24.?1.5:i==25.?.34:i==31.?.9:i==27.?.92:i==28.?.95:.84;}
void main(){vec2 uv=B.xy+(gl_FragCoord.xy/R-.5)*B.zw;vec3 ro=vec3(0,0,C.z),r0=normalize(vec3(uv*V.z,-C.z)),rd=r0;
 ro.yz=rot(C.y)*ro.yz;rd.yz=rot(C.y)*rd.yz;ro.xz=rot(C.x)*ro.xz;rd.xz=rot(C.x)*rd.xz;ro+=vec3(V.xy,0);
 A=vec4(.5,.5,.9,1);Z=vec4(0);float t=C.z-12.,id=0.;for(int i=0;i<130;i++){vec2 h=map(ro+rd*t);if(h.x<.0025){id=h.y;break;}t+=h.x*.9;if(t>C.z+14.)return;}if(id<.5)return;
 vec3 p=ro+rd*t,n=nrm(p),l=normalize(L);float sh=1.,q=.10;for(int i=0;i<22;i++){float d=map(p+n*.03+l*q).x;sh=min(sh,9.*d/q);q+=clamp(d,.10,.6);if(sh<.01||q>8.)break;}
 float ao=0.,w=1.;for(int i=1;i<5;i++){float h=.13*float(i);ao+=(h-map(p+n*h).x)*w;w*=.72;}ao=clamp(1.-.85*ao,0.,1.);
 float al=pale(id)*(1.-.86*mark(p,n,id));vec3 v=n;v.xz=rot(-C.x)*v.xz;v.yz=rot(-C.y)*v.yz;
 float z=clamp((C.z+r0.z*t+16.)/32.,0.,.9999)*65535.,hi=floor(z/256.);
 A=vec4(v.xy*.5+.5,clamp(al/1.5,.02,1.)*mix(.25,1.,ao),1);Z=vec4(hi/255.,(z-hi*256.)/255.,.1+.9*clamp(sh,0.,1.),id==31.?.5:1.);}`;
  // Step 2: the hero's engraving
  const CUT = `${HEAD}uniform sampler2D N,Z;uniform vec2 R,M,X,TS;uniform vec3 H,L;uniform vec4 F;uniform float T,E,D,S,G;out vec4 o;
const vec3 INK=vec3(0.204,0.090,0.094),VIO=vec3(0.560,0.264,0.285),PALE=vec3(0.946,0.815,0.817),LAV=vec3(0.889,0.597,0.616);
vec4 px(ivec2 q){return texelFetch(Z,clamp(q,ivec2(0),ivec2(X)-1),0);}
float dep(vec4 v){return v.b<.02?-99.:(v.r*65280.+v.g*255.)/65535.*32.-16.;}
float depth(vec2 t){vec2 f=t-.5;ivec2 i=ivec2(floor(f));f=fract(f);float a=dep(px(i)),b=dep(px(i+ivec2(1,0))),d=dep(px(i+ivec2(0,1))),e=dep(px(i+ivec2(1,1)));
 float lo=min(min(a,b),min(d,e)),hi=max(max(a,b),max(d,e));return hi-lo>G?dep(px(ivec2(floor(t)))):mix(mix(a,b,f.x),mix(d,e,f.x),f.y);}
float cut=9.;
float lines(vec3 k,vec3 p,vec3 n,float gap,float tone,float go){
 float nz=max(n.z,.16);k.z*=step(.26,n.z);vec2 gr=(k.xy-k.z*n.xy/nz);float f=max(length(gr),.05)/gap,l=log2(f*gap),i=floor(l),fr=l-i;
 float s=dot(k,p)/gap/exp2(i),sp=exp2(i)/f,r=round(s),odd=mod(r,2.);float w=tone*2.*sp/(2.-fr)*(odd>.5?1.-fr:1.);w*=smoothstep(0.,.1,go-.4*fract(sin(r*exp2(i)*12.9898)*43758.5));
 float d=abs(s-r)*sp,aa=.55/D;return smoothstep(w*.5+aa,w*.5-aa,d)*smoothstep(0.,.35,w);}
void main(){vec2 at=vec2(gl_FragCoord.x,R.y*D-gl_FragCoord.y)/D,q=at/R,t=vec2(q.x,1.-q.y)*X,head=H.xy*R;
 vec3 light=M.x<0.?normalize(L):normalize(vec3((M.x-head.x)/R.x*1.6,(head.y-M.y)/R.y+.35,.85));
 float build=smoothstep(0.,1.,E*2.9-length(at-head)/R.x*1.1-.7+step(1.,E));cut=E*1.9-abs(at.x-head.x)/R.x*1.1+step(1.,E)*9.;
 vec4 e4=smoothstep(vec4(0),max(F,1e-4),vec4(q.y,1.-q.x,1.-q.y,q.x));float fade=min(min(e4.x,e4.y),min(e4.z,e4.w));
 vec3 col=vec3(0);float a=0.,z=depth(t);vec4 s=px(ivec2(floor(t)));
 if(z>-50.){vec3 c=texture(N,t/TS).rgb;vec3 n=vec3(c.xy*2.-1.,0);n.z=sqrt(max(.02,1.-dot(n.xy,n.xy)));float u=S,sh=mix(.6,1.,s.b);
  vec2 m=M-at;float torch=M.x<0.?0.:exp(-dot(m,m)/(u*u*9.))*max(dot(n,normalize(vec3(m.x,-m.y,u*2.2))),0.);
  float lit=c.b*1.5*(.30+1.15*max(dot(n,light),0.)*sh)+torch*.55;float tone=clamp(1.-pow(clamp(lit*1.38-.05,0.,1.),.85),0.,1.);
  float rim=pow(1.-n.z,3.);tone=clamp(tone-.25*rim*step(0.,n.x*light.x),0.,1.);bool sea=s.a<.75;if(!sea&&H.z<0.)fade=1.;if(sea)tone=tone*.7+.12;tone*=fade;
  vec3 p=vec3(at.x,-at.y,z*u);float gap=D>1.5?3.5:4.4,ink=lines(sea?vec3(0,1.,.2):vec3(.10,1.,.62),p,n,gap*(sea?1.5:1.),min(.80,tone*.92),cut);
  if(!sea){ink=max(ink,lines(vec3(.80,.55,.40),p,n,gap*1.05,clamp((tone-.50)*1.25,0.,.62),cut-.45));ink=max(ink,smoothstep(.86,.97,tone)*build);}
  col=mix(mix(vec3(1),PALE,.35+.5*tone),LAV,smoothstep(.35,1.,tone)*.75);col=mix(mix(vec3(1),col,build),mix(VIO,INK,smoothstep(.2,.6,tone)),ink);a=sea?max(ink,.0):mix(ink,1.,smoothstep(.0,.6,fade));}
 else if(H.z>0.){vec2 h=(at-head)/(H.z*R.y);float r=length(h),an=atan(h.y,h.x),ink=0.; // the banknote rosette
  for(int i=0;i<4;i++){float k=float(i),ph=an*24.+k*1.5708+T*.10*(k<2.?1.:-1.),am=.05*(.7+r*.4),w=r+am*sin(ph),sl=am*24.*cos(ph)/max(r,.05);
   float e=abs(fract(w/.11)-.5)*.11*H.z*R.y/sqrt(1.+sl*sl),th=.95*smoothstep(1.62,.95,r)*smoothstep(.62,.72,r);ink=max(ink,smoothstep(th*.5+.5/D,th*.5-.5/D,e)*smoothstep(0.,.4,th)*.6);}
  col=VIO;a=ink*build*.8*smoothstep(1.,.74,length((at-head)/min(head,R-head)));}
 {float e=0.,st=max(X.x/R.x*.9,1.);for(int i=0;i<2;i++){vec2 d=i==0?vec2(st,0):vec2(0,st);vec4 w=px(ivec2(floor(t+d))),v=px(ivec2(floor(t-d)));e=max(e,(w.a>.75?dep(w):min(dep(w),z))+(v.a>.75?dep(v):min(dep(v),z))-2.*z);}if(e>G){float k=build*(H.z<0.?1.:smoothstep(0.,.8,fade));col=mix(col,INK,k);a=max(a,k);}}
 o=vec4(col*a,a);}`;
  const tools = (src) => { // only the functions this shape uses
    const list = GL_TOOLS.split(/\n(?=(?:float|vec2|vec3|mat2) \w+\()/).map((s) => [s.match(/ (\w+)\(/)[1], s]), need = new Set();
    const walk = (s) => list.forEach(([n, f]) => { if (!need.has(n) && new RegExp(`\\b${n}\\(`).test(s)) { need.add(n); walk(f.slice(f.indexOf("{"))); } });
    walk("rot(" + src);
    return list.filter(([n]) => need.has(n)).map(([, f]) => f).join("\n");
  };
  let g, par, cutter, fbo, tex = [], tw = 0, th = 0, slice = 60;
  const shader = (type, src) => { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); return s; };
  const link = async (src) => { // compiled in the background, so the page never waits
    const p = g.createProgram(), a = shader(g.VERTEX_SHADER, VERT), b = shader(g.FRAGMENT_SHADER, src);
    g.attachShader(p, a); g.attachShader(p, b); g.linkProgram(p);
    if (par) while (!g.getProgramParameter(p, par.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 30));
    if (!g.getProgramParameter(p, g.LINK_STATUS)) throw Error(g.getShaderInfoLog(b) || g.getProgramInfoLog(p) || "The shader failed");
    p.u = {}; for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) { const n = g.getActiveUniform(p, i).name; p.u[n] = g.getUniformLocation(p, n); }
    return p;
  };
  const set = (p, n, ...v) => p.u[n] && g["uniform" + v.length + "f"](p.u[n], ...v);
  const texture = (unit, w, h, filter, data) => {
    const t = g.createTexture(); g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, t);
    if (data) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, data); else g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, w, h);
    for (const k of ["MIN_FILTER", "MAG_FILTER"]) g.texParameteri(g.TEXTURE_2D, g["TEXTURE_" + k], filter);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, data ? g.REPEAT : g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    return t;
  };
  const room = (w, h) => { // the sheet grows to fit the biggest picture
    if (w <= tw && h <= th) return;
    tw = Math.max(tw, w); th = Math.max(th, h); tex.forEach((t) => g.deleteTexture(t)); fbo = fbo || g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, fbo);
    tex = [texture(0, tw, th, g.LINEAR), texture(1, tw, th, g.NEAREST)];
    tex.forEach((t, i) => g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0 + i, g.TEXTURE_2D, t, 0));
    g.drawBuffers([g.COLOR_ATTACHMENT0, g.COLOR_ATTACHMENT1]);
  };
  const words = async ([w, h, list]) => { // the carved letters
    await document.fonts.load('40px "Instrument Serif"').catch(() => {});
    const c = document.createElement("canvas"), x = c.getContext("2d"), coin = w > 2000, each = w / list.length; c.width = w; c.height = h;
    x.fillRect(0, 0, w, h); x.fillStyle = x.strokeStyle = "#fff"; x.textAlign = "center"; x.lineWidth = h * 0.05; x.font = `${h * (coin ? 1.12 : 1.36)}px "Instrument Serif"`;
    list.forEach((s, i) => { const m = x.measureText(s).width; x.save(); x.translate(each * (i + 0.5), h * (coin ? 0.82 : 0.97)); x.scale(list.length > 1 ? Math.min(1.1, (each * 0.82) / m) : (each * 0.985) / m, 1); x.fillText(s, 0, 0); x.strokeText(s, 0, 0); x.restore(); });
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true); const t = texture(2, 0, 0, g.LINEAR, c); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); return t;
  };
  let ready;
  const start = () => ready || (ready = (async () => {
    const c = document.createElement("canvas"); g = c.getContext("webgl2", { antialias: false, powerPreference: "low-power", failIfMajorPerformanceCaveat: true });
    if (!g) throw Error("no WebGL");
    c.width = c.height = 1; par = g.getExtension("KHR_parallel_shader_compile"); cutter = await link(CUT);
  })());
  let queue = Promise.resolve(), owner;
  return {
    // Gets a picture's shape ready. One at a time, so nothing else has to wait
    load: (key) => (queue = queue.catch(() => {}).then(async () => { await start(); const s = SHAPES[key]; return { s, p: await link(MARCH(s)), letters: s.text && (await words(s.text)) }; })),
    // job: { plate, w, h (page pixels), box, an, light, ... }. Draws a few rows, and says true once it's finished
    step(job, whole) {
      const { p, s, letters } = job.plate, { w, h } = job;
      if (!job.mw) { const k = job.sharp || Math.min(job.d, Math.sqrt((innerWidth < 821 ? 220e3 : 420e3) / (w * h))); job.mw = Math.round(w * k); job.mh = Math.round(h * k); job.y = 0; room(job.mw, job.mh); }
      if (owner !== job) { owner = job; job.y = 0; job.wait = null; } // another picture was drawn in between
      if (job.wait) { const r = g.clientWaitSync(job.wait, 0, 0); if (r === g.TIMEOUT_EXPIRED && !whole) return false; const took = performance.now() - job.sent; if (took > 60) slice = Math.max(12, slice * 0.6); else if (took < 36) slice = Math.min(2000, slice * 1.6); g.deleteSync(job.wait); job.wait = null; }
      const rows = whole ? job.mh : Math.ceil(slice), n = Math.min(rows, job.mh - job.y);
      if (n > 0) {
        g.bindFramebuffer(g.FRAMEBUFFER, fbo); g.useProgram(p); g.viewport(0, 0, job.mw, job.mh); g.enable(g.SCISSOR_TEST); g.disable(g.BLEND);
        if (letters) { g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_2D, letters); } g.uniform1i(p.u.TX, 2);
        g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, null); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, null);
        set(p, "R", job.mw, job.mh); set(p, "B", ...job.box); set(p, "V", ...s.V, 1); set(p, "C", ...s.C); set(p, "AN", ...job.an); set(p, "L", ...job.light);
        for (let y = job.y; y < job.y + n; y += 40) { g.scissor(0, y, job.mw, Math.min(40, job.y + n - y)); g.drawArrays(g.TRIANGLES, 0, 3); }
        job.y += n; job.sent = performance.now(); g.disable(g.SCISSOR_TEST);
        if (!whole) { job.wait = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); g.flush(); return false; }
      }
      const d = job.d, W = Math.round(w * d), H = Math.round(h * d), c = g.canvas, q = cutter;
      if (c.width < W || c.height < H) { c.width = Math.max(c.width, W); c.height = Math.max(c.height, H); }
      g.bindFramebuffer(g.FRAMEBUFFER, null); g.useProgram(q); g.viewport(0, 0, W, H); g.enable(g.SCISSOR_TEST); g.scissor(0, 0, W, H); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
      tex.forEach((t, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); }); g.uniform1i(q.u.N, 0); g.uniform1i(q.u.Z, 1);
      set(q, "R", W / d, H / d); set(q, "X", job.mw, job.mh); set(q, "TS", tw, th); set(q, "M", ...job.m); set(q, "H", ...job.halo); set(q, "L", ...job.light); set(q, "F", ...job.edge);
      set(q, "T", live.t); set(q, "E", job.build); set(q, "D", d); set(q, "S", h / (s.V[2] * job.box[3])); set(q, "G", s.V[2] * 0.03);
      g.drawArrays(g.TRIANGLES, 0, 3); g.disable(g.SCISSOR_TEST);
      const x = job.to.getContext("2d"); if (job.to.width !== W || job.to.height !== H) { job.to.width = W; job.to.height = H; } else x.clearRect(0, 0, W, H);
      x.drawImage(c, 0, c.height - H, W, H, 0, 0, W, H);
      return true;
    },
  };
})();

async function wake(img) {
  const key = img.dataset.live, o = LIVE[key], enter = ENTER[key], plate = await press.load(key), [w, h] = plate.s.size;
  const c = document.createElement("canvas"), x = c.getContext("2d"), pic = document.createElement("canvas"); // pic: the finished engraving, before its pieces are moved
  c.width = w; c.height = h; c.className = img.className; c.setAttribute("role", "img"); c.setAttribute("aria-label", img.alt);
  if (getComputedStyle(img).aspectRatio.startsWith("auto")) c.style.aspectRatio = w + "/" + h;
  img.replaceWith(c);
  const me = { c, phase: 0, push: 0, held: false, frame: 0, at: 0, look: 0.5, shown: 0, on: false, sun: null, last: live.t }, land = enter ? Math.max(...enter.moves.map((m) => m[0] + m[1])) : 1.8;

  const pose = (dt) => {
    if (o.play === "loop") {
      const b = o.sun && live.pointer && c.getBoundingClientRect(), q = live.pointer;
      if (b && q.y > b.top - 40 && q.y < b.bottom + 40 && q.x > b.left - 40 && q.x < b.right + 40) me.phase = Math.atan2(q.y - b.top - b.height * o.sun[1], q.x - b.left - b.width * o.sun[0]) / 2 / Math.PI; // the pointer is the sun
      else if (!me.held) me.phase += dt / o.secs + (enter && enter.spin ? (dt / o.secs) * enter.spin * Math.max(0, 1 - me.shown / land) : 0) + me.push * dt * 10;
      me.push *= 0.15 ** dt; return me.phase;
    }
    if (o.play === "look") {
      let to = 0.5 + 0.5 * Math.sin(live.t * 0.6);
      if (live.pointer) { const b = c.getBoundingClientRect(); to = clamp(0.5 - (live.pointer.x - (b.left + b.width * o.head)) / innerWidth); }
      return (me.look += (to - me.look) * (1 - 0.06 ** dt));
    }
    const to = me.frame / o.steps, step = dt * 0.95; // the doors follow their number
    return (me.at = live.paused ? to : me.at + Math.max(-step, Math.min(step, to - me.at)));
  };
  // The part of the view that shows, so a picture can fill a box of another shape
  const job = (t, build) => {
    const cw = c.clientWidth || w, ch = c.clientHeight || h, z = Math.max(cw / w, ch / h), pos = getComputedStyle(c).objectPosition.split(" ").map((v) => parseFloat(v) / 100), vw = cw / z, vh = ch / z;
    const d = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2e6 / (cw * ch))), s = plate.s, b = c.getBoundingClientRect(), q = live.pointer, near = q && !o.sun && q.x > b.left - 60 && q.x < b.right + 60 && q.y > b.top - 60 && q.y < b.bottom + 60;
    return { plate, w: cw, h: ch, d, to: pic, box: [((w - vw) * (pos[0] - 0.5)) / h, ((h - vh) * (0.5 - pos[1])) / h, vw / h, vh / h], an: s.AN(t), light: s.L ? s.L(t) : [-0.62, 0.55, 0.85], m: near ? [q.x - b.left, q.y - b.top] : [-1, -1], halo: o.halo || [0.5, 0.5, 0], edge: o.edge, build };
  };
  // Puts each piece where it is right now, on its way in
  const show = () => {
    if (c.width !== pic.width || c.height !== pic.height) { c.width = pic.width; c.height = pic.height; } else x.clearRect(0, 0, c.width, c.height);
    if (!enter || me.shown >= land) return x.drawImage(pic, 0, 0);
    if (enter.strike) { // the coin is struck: it presses in from a touch larger, then a soft band of light crosses the engraving
      const p = clamp(me.shown / land), e = 1 - (1 - clamp(p / 0.28)) ** 3, s = 1.045 - 0.045 * e, W = c.width, H = c.height;
      x.save(); x.globalAlpha = clamp(p / 0.16); x.translate(W / 2, H / 2); x.scale(s, s); x.drawImage(pic, -W / 2, -H / 2); x.restore();
      const f = clamp((p - 0.2) / 0.62);
      if (f > 0 && f < 1) {
        const at = (-0.35 + f * 1.7) * W, g = x.createLinearGradient(at - W * 0.22, 0, at + W * 0.22, H * 0.35), a = 0.55 * Math.sin(Math.PI * f);
        g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, `rgba(255,255,255,${a})`); g.addColorStop(1, "rgba(255,255,255,0)");
        x.save(); x.globalCompositeOperation = "source-atop"; x.fillStyle = g; x.fillRect(0, 0, W, H); x.restore();
      }
      return;
    }
    const k = c.width / w;
    enter.moves.forEach(([s, l, dx, dy], i) => {
      const p = clamp((me.shown - s) / l); if (!p) return;
      const out = (1 - p) ** 3, fall = enter.bounce ? (p < 0.5 ? 1 - 4 * p * p : p < 0.82 ? 0.16 * (1 - ((p - 0.66) / 0.16) ** 2) : 0.03 * (1 - ((p - 0.91) / 0.09) ** 2)) : 1 - p * p, X = dx * out * k, Y = dy * (dy > 0 ? out : Math.max(0, fall)) * k, q = enter.parts[i];
      x.save(); x.beginPath();
      if (q.length === 3) x.arc(q[0] * k + X, q[1] * k + Y, q[2] * 1.02 * k, 0, 7); else x.rect(q[0] * k + X, q[1] * k + Y, (q[2] - q[0]) * k, dy > 0 ? Math.max(0, (q[3] - q[1]) * k - Y) : (q[3] - q[1]) * k);
      x.clip(); x.drawImage(pic, X, Y); x.restore();
    });
  };
  let now = null;
  me.busy = () => me.seen && me.shown < land + 0.1;
  me.show = show; me.due = 0;
  // Work on the next picture of the movement. Returns true when it has finished one
  me.work = () => {
    if (!now) { const dt = Math.min(0.25, live.t - me.last); me.last = live.t; now = job(pose(dt), enter ? 1 : clamp(me.shown / land)); }
    if (!press.step(now)) return false;
    now = null; show(); return true;
  };
  me.draw = (t, age) => { me.shown = age; now = null; press.step(job(pose(0), enter ? 1 : clamp(age / land)), true); show(); }; // all at once
  live.items[key] = me; me.job = job; // job: for art-tools/stills.py
  if (o.spin) {
    c.classList.add("grab");
    c.onpointerdown = (e) => { me.held = true; me.from = e.clientX; me.push = 0; c.setPointerCapture(e.pointerId); };
    c.onpointermove = (e) => { if (!me.held) return; const d = ((e.clientX - me.from) / c.clientWidth) * o.spin; me.from = e.clientX; me.phase += d; me.push = d * 0.8; if (live.paused) me.draw(live.t, 9); };
    c.onpointerup = c.onpointercancel = () => { me.held = false; };
  }
  let wide = 0;
  new ResizeObserver(() => { if (c.clientWidth === wide) return; wide = c.clientWidth; now = null; if (live.paused || !me.on) me.draw(live.t, 9 * !!(me.seen || live.paused)); }).observe(c);
  new IntersectionObserver(([v]) => { me.on = v.isIntersecting; }, { rootMargin: "40px" }).observe(c);
  new IntersectionObserver(([v], o) => { if (v.isIntersecting) { me.seen = true; o.disconnect(); } }, { threshold: 0.2 }).observe(c); // put together once a fifth of it is in view
  if (img.late) me.shown = 9; // it was already on show as a still picture
}

let last = 0, turn = 0;
function tick(now) {
  requestAnimationFrame(tick);
  const step = Math.min(0.1, (now - last) / 1000); last = now;
  if (live.paused || document.hidden) return;
  live.t += step;
  const all = Object.values(live.items).filter((a) => a.on && !(a.still && !a.busy()));
  for (const a of all) if (a.busy()) { a.shown += Math.min(step, 0.05); if (a.drawn) a.show(); }
  if (!all.length) return;
  for (let k = 0; k < 2; k++) { // one picture at a time, each redrawn up to 24 times a second. When one is finished, the next is started
    const a = all[turn % all.length];
    if (now < a.due) { turn++; continue; }
    if (!a.work()) return;
    a.drawn = true; a.due = now + 40; turn++;
  }
}
live.pause = (v) => { live.paused = v; document.documentElement.classList.toggle("still", v); for (const a of Object.values(live.items)) { a.shown = 9; a.draw(live.t, 9); } };
// Scrolling gives everything a push
let lastY = scrollY;
addEventListener("scroll", () => { const d = Math.max(-1, Math.min(1, (scrollY - lastY) / 160)); lastY = scrollY; if (!live.paused) for (const a of Object.values(live.items)) if (a.on) a.push = Math.max(-0.05, Math.min(0.05, a.push + d * 0.015)); }, { passive: true });
addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") live.pointer = { x: e.clientX, y: e.clientY }; }, { passive: true });
document.documentElement.addEventListener("pointerleave", () => (live.pointer = null));

// Opened straight from disk, the browser can't read the picture files, so load a packed copy
live.data = location.protocol === "file:" && document.querySelector(".scene,.plate") ? new Promise((r) => { const s = document.createElement("script"); s.src = "art/offline.js"; s.onload = s.onerror = r; document.head.append(s); }) : Promise.resolve();
// Each picture has a still engraving, used if live drawing can't start
(async () => {
  const flat = (i) => { if (i.dataset.still && i.isConnected) { i.src = i.dataset.still; i.late = true; } };
  const pics = [...document.querySelectorAll("[data-live]")];
  if (!pics.length) return;
  const soon = new IntersectionObserver((list) => list.forEach(async ({ isIntersecting, target: i }) => {
    if (!isIntersecting) return;
    soon.unobserve(i);
    if (live.paused && i.dataset.live !== "mint") return flat(i); // less movement: the still ones are lighter
    const slow = setTimeout(() => flat(i), 2500);
    if (window.GET) await Promise.race([Promise.all(Object.values(GET)), new Promise((r) => setTimeout(r, 4000))]); // the first screen comes first
    if (window.calm) await calm();
    wake(i).catch((e) => { flat(i); console.warn("This picture stays still.", e); }).finally(() => clearTimeout(slow));
  }), { rootMargin: "900px" });
  pics.forEach((i) => soon.observe(i));
  requestAnimationFrame(tick);
})();
