// The hero. Two pictures hold the scene's surfaces (which way they face, how far away they are). This engraves
// them live the way banknotes are engraved: lines that follow each form and swell in shadow. The pointer carries the light.
(async () => {
  const c = document.querySelector(".scene");
  if (!c) return;
  const g = c.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!g) return c.parentElement.classList.add("flat");
  g.clearColor(1, 1, 1, 1); g.clear(g.COLOR_BUFFER_BIT);
  const FRAG = `#version 300 es
precision highp float;precision highp int;
uniform sampler2D N,Z;uniform vec2 R,M;uniform vec4 O;uniform vec4 Q;uniform float T,E,D,W;uniform vec4 A,B,H,S;uniform int K;out vec4 o;float gleam=0.;
const vec3 INK=vec3(0.204,0.090,0.094),VIO=vec3(0.560,0.264,0.285),PALE=vec3(0.946,0.815,0.817),LAV=vec3(0.889,0.597,0.616);
const vec2 TX=vec2(2280.,1584.);const float SH=1200.;
// Left of the picture the city carries on, stored in a strip under it
vec4 px(ivec2 q){if(q.x<0)q=q.y<816?ivec2(0):q+ivec2(2280,384);return texelFetch(Z,q/K,0);}
vec3 face(vec2 t){if(t.x<0.)t=vec2(min(t.x,-1.)+2280.,max(t.y,817.)+384.);return texture(N,t/TX).rgb;}
float dep(vec4 v){return v.b<.02?-99.:(v.r*65280.+v.g*255.)/65535.*24.-12.;}
// Smooth depth, without blending across an outline
float depth(vec2 t){vec2 f=t/float(K)-.5;ivec2 i=ivec2(floor(f))*K;f=fract(f);float a=dep(px(i)),b=dep(px(i+ivec2(K,0))),d=dep(px(i+ivec2(0,K))),e=dep(px(i+K));
 float lo=min(min(a,b),min(d,e)),hi=max(max(a,b),max(d,e));return hi-lo>.45?dep(px(ivec2(floor(t)))):mix(mix(a,b,f.x),mix(d,e,f.x),f.y);}
float cut=9.; // how far the engraver has got
// One set of engraved lines. k says which way they run; tone is how much ink they lay down
float lines(vec3 k,vec3 p,vec3 n,float gap,float tone,float go){
 float nz=max(n.z,.16);k.z*=step(.26,n.z);vec2 gr=(k.xy-k.z*n.xy/nz);float f=max(length(gr),.05)/gap,l=log2(f*gap),i=floor(l),fr=l-i;
 float s=dot(k,p)/gap/exp2(i),sp=exp2(i)/f,r=round(s),odd=mod(r,2.);float w=tone*2.*sp/(2.-fr)*(odd>.5?1.-fr:1.);w*=smoothstep(0.,.1,go-.4*fract(sin(r*exp2(i)*12.9898)*43758.5)); // each line is cut along its length, starting in its own time
 float d=abs(s-r)*sp,aa=.55/D;return smoothstep(w*.5+aa,w*.5-aa,d)*smoothstep(0.,.35,w);}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
// Paper and ink for one point of the scene. t: texture position. Returns colour, and 1 in w when something is there
vec3 engrave(vec3 n,float al,float sh,vec3 p,vec2 at,float u,vec3 light,float build){
 vec2 m=M-at;float torch=exp(-dot(m,m)/(u*u*9.))*max(dot(n,normalize(vec3(m.x,-m.y,u*2.2))),0.);
 float lit=al*(.30+1.15*max(dot(n,light),0.)*sh)+torch*.55+gleam;float tone=clamp(1.-pow(clamp(lit*1.38-.05,0.,1.),.85),0.,1.);
 float rim=pow(1.-n.z,3.);tone=clamp(tone-.25*rim*step(0.,n.x*light.x),0.,1.);
 float gap=D>1.5?3.5:4.4;
 float ink=lines(vec3(.10,1.,.62),p,n,gap,min(.80,tone*.92),cut);
 ink=max(ink,lines(vec3(.80,.55,.40),p,n,gap*1.05,clamp((tone-.50)*1.25,0.,.62),cut-.45));
 ink=max(ink,smoothstep(.86,.97,tone)*build);
 vec3 col=mix(mix(vec3(1),PALE,.35+.5*tone),LAV,smoothstep(.35,1.,tone)*.75);
 return mix(mix(vec3(1),col,build),mix(VIO,INK,smoothstep(.2,.6,tone)),ink);}
// The same, for one point of the sculpted scene. Returns 1 in w when something is there
vec4 surface(vec2 t,vec2 at,float u,vec3 light,float build){
 float z=depth(t);if(z<-50.)return vec4(0);
 vec3 a=face(t);vec3 n=vec3(a.xy*2.-1.,0);n.z=sqrt(max(.02,1.-dot(n.xy,n.xy)));
 return vec4(engrave(n,a.b*1.5,mix(.6,1.,px(ivec2(floor(t))).b),vec3(at.x,-at.y,z*u),at,u,light,build),1);}
// The chain of blocks. It's worked out for each point, not stored, so it can move and stays sharp at any size.
// A: where the newest block stands, and which way the chain runs. H: half length, height, half depth, distance between blocks.
// B: how far the chain has moved along, how high the new block is, how far its clamp has closed, how much of its code is cut. S: newest block's number, new block showing
vec3 ro,rd;float bt;vec3 bn,bp;vec4 bk; // bk: kind (1 block, 2 clamp), block number, where its middle is, how much is showing
void hit(vec3 c,vec3 h,vec4 k){vec3 i=1./rd,a=(c-ro)*i,e=abs(i)*h,lo=a-e,hi=a+e;float n=max(max(lo.x,lo.y),lo.z),f=min(min(hi.x,hi.y),hi.z);
 if(n<f&&n>0.&&n<bt){bt=n;bn=-sign(rd)*step(lo.yzx,lo.xyz)*step(lo.zxy,lo.xyz);bp=ro+rd*n-c;bk=k;}}
// Each block is broken stone: rough faces, chipped edges, and some corners missing. id chooses which. The ones with the N break less, so the N stays whole
float h1(float n){return fract(sin(n*78.233+1.7)*43758.5453);}
float tri(vec3 p){vec3 q=abs(fract(p)-.5);q=abs(fract(p+q.yzx*.9+q.zxy*.4)-.5);return dot(q,vec3(.667));}
float rock(vec3 p,vec3 h,float id){vec3 s=step(0.,p),a=abs(p)-h,o=vec3(id*3.1,id*1.7,id*2.3);float b=max(a.x,max(a.y,a.z)),g=tri(p*.62+o),f=tri(p*1.55+o.yzx),t=tri(p*4.1+o),k=id*8.+dot(s,vec3(1,2,4));
 float d=b+.09*g+.05*f+.024*t,w=.05+.38*g*g+.18*f;vec3 e=vec3(a.y+a.z,a.x+a.z,a.x+a.y)*.7071;if(mod(id,4.)<.5)w=min(w,.24);d=max(d,max(e.x,max(e.y,e.z))+w);
 float z=h1(k)>.30?.26+.62*h1(k+.9):.06;if(s.z>0.)z=min(z,mod(id,4.)<.5?.26:.60);d=max(d,dot(a,normalize(vec3(.45+h1(k+.3),.45+h1(k+.5),.35+h1(k+.7))))+z+.16*(f-.3)+.05*t);
 vec2 m=abs(p.xy)-h.xy+.38;return max(d,-max(max(m.x,m.y)+.016*tri(p*6.),h.z-.15-p.z));}
void stone(vec3 c,vec3 h,vec4 k){vec3 i=1./rd,a=(c-ro)*i,e=abs(i)*h,lo=a-e,hi=a+e;float n=max(max(lo.x,lo.y),lo.z),f=min(min(hi.x,hi.y),hi.z);if(n>=f||n<0.||n>bt)return;
 float id=mod(k.y,97.);for(int j=0;j<34&&n<f;j++){vec3 p=ro+rd*n-c;float d=rock(p,h,id);if(d<.008){if(n<bt){bt=n;bp=p;bk=k;vec2 q=vec2(.014,-.014);
  bn=normalize(q.xyy*rock(p+q.xyy,h,id)+q.yyx*rock(p+q.yyx,h,id)+q.yxy*rock(p+q.yxy,h,id)+q.xxx*rock(p+q.xxx,h,id));}return;}n+=d*.72;}}
// A chain of five slim iron links across the joint. Its ends are sunk into the stones
float ring(vec3 p){p.x=max(abs(p.x)-.096,0.);return length(vec2(length(p.xy)-.15,p.z))-.055;} // the same links as the mining demo and the explorer (saxum in shapes.js)
float iron(vec3 p){float s=.378,a=p.x-2.*s*clamp(round(p.x/(2.*s)),-1.,1.),b=p.x-s-2.*s*clamp(round((p.x-s)/(2.*s)),-1.,0.);return min(ring(vec3(a,p.yz)),ring(vec3(b,p.z,p.y)));}
void links(float u,float go,float id){
 float w=H.w*.5-H.x+.26;vec3 c=vec3(u,H.y*.5,.36),h=vec3(w,.24,.24),i=1./rd,a=(c-ro)*i,e=abs(i)*h,lo=a-e,hi=a+e;float n=max(max(lo.x,lo.y),lo.z),f=min(min(hi.x,hi.y),hi.z);if(n>=f||n<0.||n>bt)return;
 for(int j=0;j<40&&n<f&&n<bt;j++){vec3 p=ro+rd*n-c;float d=max(iron(p),p.x+w-2.*w*go-.01);if(d<.006){bt=n;bp=p;bk=vec4(2,id,u,1);vec2 q=vec2(.008,-.008);
  bn=normalize(q.xyy*iron(p+q.xyy)+q.yyx*iron(p+q.yyx)+q.yxy*iron(p+q.yxy)+q.xxx*iron(p+q.xxx));return;}n+=d*.9;}}
bool chain(vec2 q){
 vec2 uv=vec2((q.x-.5)*1.9,.5-q.y)*11.6;ro=vec3(-4.,-.6505,25.9675);vec3 d=normalize(vec3(uv,-26.));d.yz=vec2(.99875*d.y+.04998*d.z,.99875*d.z-.04998*d.y);
 vec2 k=vec2(cos(A.w),sin(A.w));ro-=A.xyz;ro=vec3(dot(ro.xz,k),ro.y,dot(ro.xz,vec2(-k.y,k.x)));rd=vec3(dot(d.xz,k),d.y,dot(d.xz,vec2(-k.y,k.x)));
 bt=1e3;float f=(H.z-ro.z)/rd.z;vec2 at=ro.xy+rd.xy*f;if(at.y<-1.5||at.y>H.y+4.)return false;
 float c=-at.x/H.w-B.x;for(int i=-1;i<2;i++){float j=round(c)+float(i);if(j>-.5)stone(vec3(-(j+B.x)*H.w,H.y*.5,0),vec3(H.x,H.y*.5,H.z),vec4(1,S.x-j,-(j+B.x)*H.w,1));}
 float j=max(0.,round(c-.5));links(-(j+B.x+.5)*H.w,1.,S.x-j);
 if(S.y>.01){stone(vec3(0,H.y*.5+B.y,0),vec3(H.x,H.y*.5,H.z),vec4(1,S.x+1.,0,S.y));if(B.z>.001)links(-.5*H.w,B.z,S.x+1.);}
 return bt<900.;}
vec3 carve(vec2 at,float u,vec3 light,float build){ // engraves the point that chain() found
 float k=u*26./bt,al=.50,ink=0.,sh=1.;vec3 h=vec3(H.x,H.y*.5,H.z),n=bn;
 if(bk.x<1.5){float id=bk.y;vec2 m=h.xy-abs(bp.xy)-.38;
  if(min(m.x,m.y)>0.&&bp.z>h.z-.24&&bn.z>.8){al=.74;vec2 c=bp.xy; // the smooth panel on the front, where its code is cut
   if(mod(id,4.)<.5){vec2 g=floor((c/(h.y-.50)*.5+.5)*7.);float x=g.x,y=6.-g.y;if(x>=0.&&x<7.&&y>=0.&&y<7.&&(x==0.||x==6.||(y==0.&&x<3.)||(x==2.&&y<4.)||(y==3.&&x>=2.&&x<5.)||(x==4.&&y>=3.)||(y==6.&&x>=4.)))ink=1.;}
   else{float s=.168;vec2 g=floor(c/s),f=(fract(c/s)-.5)*s;vec2 room=floor((h.xy-.42)/s);float on=step(.46,hash(g+id*7.3));if(g.x< -room.x||g.x>=room.x||g.y< -room.y||g.y>=room.y)on=0.;
    float order=((room.y-1.-g.y)*room.x*2.+g.x+room.x)/(room.x*room.y*4.);if(id>S.x+.5)on*=step(order,B.w);
    ink=max(ink,on*smoothstep(.6,-.6,(length(f)-.066)*k));}}
  else sh=.35+.65*clamp(rock(bp+n*.16,h,mod(id,97.))/.13,0.,1.);
  ink=max(ink,.9*smoothstep(.20,.06,-dot(n,rd)));
  if(bp.x>.5&&(id<S.x-.5||(id<S.x+.5&&S.y>.01&&B.z>.001))){float r=length(bp.yz-vec2(0,.36));if(r<.21)ink=1.;else if(r<.235){al=1.4;sh=1.;ink=0.;}} // the hole its chain comes out of
  al*=mix(.5,1.,smoothstep(-.05,.55,bp.y+h.y))*(bn.x>.6&&bk.z<-.1?.5:1.); // darker at the foot, and in the gaps
 }else{al=.22*mix(.1,1.,smoothstep(-.74,-.36,bp.x));ink=.95*smoothstep(.34,.12,-dot(bn,rd));} // dark iron, with a drawn outline
 vec2 c=vec2(cos(A.w),sin(A.w));n=vec3(n.x*c.x-n.z*c.y,n.y,n.x*c.y+n.z*c.x);n.yz=vec2(.99875*n.y-.04998*n.z,.99875*n.z+.04998*n.y);
 vec3 p=vec3(bp.x*c.x-bp.z*c.y,bp.y,bp.x*c.y+bp.z*c.x)*k;
 vec3 col=engrave(normalize(n),al*mix(.45,1.,sh),sh,p,at,u,light,build);col=mix(col,INK,min(1.,ink)*build);return mix(col,vec3(1),.5*smoothstep(21.,34.,bt));}
void main(){
 vec2 at=vec2(gl_FragCoord.x,R.y*D-gl_FragCoord.y)/D; // page pixels, from the top left
 float u=O.w/11.6;vec2 head=O.xy+O.zw*vec2(.690,.285);
 float zoom=1.+.13*pow(1.-E,3.);vec2 v=(at-vec2(head.x,W))/zoom+vec2(head.x,W);
 vec3 light=normalize(vec3(mix(-.62,(M.x-head.x)/R.x*1.6,.55*step(0.,M.x)),mix(.55,(head.y-M.y)/R.y+.35,.5*step(0.,M.x)),.85));
 float build=smoothstep(0.,1.,E*2.9-length(at-head)/R.x*1.1-.7+step(1.,E));cut=E*1.9-abs(at.x-head.x)/R.x*1.1+step(1.,E)*9.;
 vec3 col=vec3(1);float foot=W;
 if(v.y<foot){
  vec2 q=(v-O.xy)/O.zw;
  vec2 t=q*vec2(TX.x,SH);t=clamp(t,vec2(-1638.,1.),vec2(TX.x-2.,SH-2.));
  vec2 sway=M.x<0.?vec2(0):(M/R-.5)*vec2(-9.,-5.);float z0=dep(px(ivec2(floor(t))));t+=sway*(z0<-50.?0.:(z0-3.)*.16)*step(0.,q.y);t=clamp(t,vec2(-1638.,1.),vec2(TX.x-2.,SH-2.));
  // Every ten seconds a gleam passes over the armour
  {vec2 g=(v-head)/O.w;float k=dot(g,vec2(.83,.55))-(fract(T/10.)*3.-1.1);gleam=.62*exp(-k*k*900.)*smoothstep(.36,.2,length(g-vec2(.02,.1)));}
  vec4 s=q.y<0.?vec4(0):surface(t,v,u,light,build);gleam=0.;
  if(s.a>.5)col=s.rgb;
  else{
   // Sky: a banknote rosette turns behind the helmet, with thin engraved cloud
   vec2 h=(v-head)/O.w;float r=length(h),a=atan(h.y,h.x),ink=0.;
   for(int i=0;i<4;i++){float k=float(i),ph=a*24.+k*1.5708+T*.10*(k<2.?1.:-1.),am=.0165*(.7+r);float w=r+am*sin(ph),sl=am*24.*cos(ph)/max(r,.05);
    float e=abs(fract(w/.036)-.5)*.036*O.w/sqrt(1.+sl*sl);float th=.95*smoothstep(.60,.30,r)*smoothstep(.215,.25,r);ink=max(ink,smoothstep(th*.5+.5/D,th*.5-.5/D,e)*smoothstep(0.,.4,th)*.62);}
   float ray=abs(fract(a*36./3.14159)-.5)*r*O.w*.0873;float rt=1.3*smoothstep(.86,.5,r)*smoothstep(.47,.56,r);ink=max(ink,smoothstep(rt*.5+.5/D,rt*.5-.5/D,ray)*step(.02,rt)*.5);
   // The harbour light sweeps the sky
   {vec2 l=(v-O.xy-O.zw*vec2(.9665,.726))/O.w;float lr=length(l),la=atan(-l.y,-l.x),d=la-(.72+.34*sin(T*.2));
    float in1=smoothstep(.15,.10,abs(d))*smoothstep(.62,.10,lr)*smoothstep(.02,.05,lr);float f=abs(fract(d*30.)-.5)/30.*lr*O.w;ink=mix(ink,smoothstep(.45+.5/D,.45-.5/D,f)*.8,in1);}
   // Birds
   for(int i=0;i<7;i++){float k=float(i),side=mod(k,2.)*2.-1.;vec2 c=vec2(R.x*1.06-mod(T*15.+R.x*.62,R.x*1.2),O.y+O.w*.325)+vec2(ceil(k/2.)*19.,side*ceil(k/2.)*8.+sin(T*.8+k)*4.);
    vec2 b=at-c;float sz=8.+mod(k*3.,4.);if(abs(b.x)<sz&&abs(b.y)<sz){float x=abs(b.x)/sz,flap=.55*sin(T*5.5+k*1.7);float y=-sz*(.1+flap)*(x-1.1*x*x)*1.9;float th=1.6*(1.-x)+.35;ink=max(ink,smoothstep(th*.5+.6,th*.5-.2,abs(b.y-y))*1.2);}}
   // The words keep a clear sky
   vec2 w=abs(at-Q.xy)-Q.zw;ink*=smoothstep(4.,54.,length(max(w,0.)));
   col=mix(vec3(1),VIO,min(1.,ink)*build*.8);}
  // Outlines
  if(q.y>0.){float e=0.,z=depth(t);float st=TX.x/O.z*.9;for(int i=0;i<4;i++){vec2 d=i==0?vec2(st,0):i==1?vec2(-st,0):i==2?vec2(0,st):vec2(0,-st);float w=dep(px(ivec2(floor(clamp(t+d,vec2(-1638.,0.),vec2(TX.x-1.,SH-1.))))));e=max(e,w-z);}if(e>.5)col=mix(col,INK,build);}
  bool on=chain(q);float back=dep(px(ivec2(floor(t))));vec3 w=ro+rd*(on?bt:-ro.y/rd.y);float z=A.z+w.x*sin(A.w)+w.z*cos(A.w);
  if(on&&z>back-.1)col=mix(col,carve(v,u,light,build),bk.w);
  else if(abs(z-back)<.2){ // each block's shadow on the quay
   float c=min(0.,round(w.x/H.w+B.x))-B.x;vec2 g=abs(vec2(w.x-c*H.w-.2,w.z+.05))-(H.xz-.3);float k=smoothstep(1.,0.,length(max(g,0.)));k*=k; // soft, and darkest right under the stone
   vec2 s=vec2(w.x/1.9+.5*mod(floor(w.z/1.5),2.),w.z/1.5),e=abs(fract(s)-.5);e=(.5-e)*vec2(1.9,1.5)*u*26./(length(w-ro))*vec2(1.,.24);
   col=mix(col,VIO,.6*smoothstep(.95,.35,min(e.x,e.y))*step(H.z,w.z)*build); // paving
   col=mix(col,VIO,lines(vec3(0,1,0),vec3(v.x,-v.y,0),vec3(1.000,0.000,0.267),D>1.5?3.5:4.4,k*.5,cut)*build);}
 }else{
  // Harbour: the scene reflected in engraved water
  float dy=v.y-foot,hw=R.y-foot,f=dy/hw;vec2 r=vec2(v.x+sin(dy*.22-T*1.3)*(2.+9.*f)+sin(dy*.07+T*.7+v.x*.01)*5.,foot-dy*2.1);
  vec2 q=(r-O.xy)/O.zw;float dark=0.;for(int i=0;i<5;i++){vec2 t=clamp(q*vec2(TX.x,SH)+vec2(float(i-2)*9.,float(i*3%5-2)*7.),vec2(-1638.,1.),vec2(TX.x-2.,SH-2.));dark+=.2*(dep(px(ivec2(floor(t))))<-50.?.10:.30+.40*(1.-face(t).b));}
  float yy=dy+1.5*sin(v.x*.035+T*1.1+dy*.2)+1.1*sin(v.x*.013-T*.8);yy=max(yy,0.);float s=log(1.+yy*.022)*14.5;
  float sp=(1.+yy*.022)/.319;float gl=.65+.5*noise(vec2(v.x*.018+T*.25,s*.9));float w=dark*gl*sp*1.15*(1.-smoothstep(.72,1.,f));
  float d=abs(fract(s)-.5)*sp;col=mix(vec3(1),mix(VIO,INK,dark*.6),smoothstep(w*.5+.55/D,w*.5-.55/D,d)*smoothstep(0.,.3,w)*build);
  col=mix(col,col*mix(vec3(1),PALE,.55),(1.-smoothstep(.2,.95,f))*build);}
 col=mix(vec3(1),col,smoothstep(0.,26.,at.y)); // fades out under the header
 o=vec4(col,1);}`;
  const calm = window.calm || (() => {}); // the loader is gliding: nothing heavy until it lands
  await calm();
  const make = (type, src) => { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(s)); return s; };
  const p = g.createProgram();
  g.attachShader(p, make(g.VERTEX_SHADER, "#version 300 es\nvoid main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0,1);}"));
  g.attachShader(p, make(g.FRAGMENT_SHADER, FRAG));
  g.linkProgram(p); g.useProgram(p);
  const at = (n) => g.getUniformLocation(p, n), U = Object.fromEntries("N Z R M O T E D W Q K A B H S".split(" ").map((n) => [n, at(n)]));
  await live.data;
  const phone = !!window.SMALL, name = phone ? "scene-s" : "scene"; // phones and slow connections get a half-size copy
  const pics = await Promise.all([picture(name + "-n"), picture(name + "-z")]);
  await calm();
  g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE);
  pics.forEach((pic, i) => {
    g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, g.createTexture());
    g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, pic);
    for (const k of ["MIN", "MAG"]) g.texParameteri(g.TEXTURE_2D, g[`TEXTURE_${k}_FILTER`], i ? g.NEAREST : g.LINEAR);
    for (const k of ["S", "T"]) g.texParameteri(g.TEXTURE_2D, g[`TEXTURE_WRAP_${k}`], g.CLAMP_TO_EDGE);
  });
  g.uniform1i(U.N, 0); g.uniform1i(U.Z, 1); g.uniform1i(U.K, phone ? 2 : 1);

  let w = 0, h = 0, d = 1, on = true, mx = -1, my = -1, t = 12, began = 0, most = 3.6e6, slow = 0;
  const fit = () => {
    w = c.clientWidth; h = c.clientHeight;
    d = Math.min(devicePixelRatio || 1, 2, Math.sqrt(most / (w * h)));
    c.width = Math.round(w * d); c.height = Math.round(h * d); d = c.width / w;
    g.viewport(0, 0, c.width, c.height);
    const small = w < 821, foot = h * (w < 821 ? 0.85 : 0.872), sh = small ? foot * 0.98 : Math.min(foot * 0.97, w / 1.9), sw = sh * 1.9;
    const x = small ? Math.max(w - sw, w * 0.5 - sw * 0.69) : w - sw;
    g.uniform2f(U.R, w, c.height / d); g.uniform4f(U.O, x, foot - sh, sw, sh); g.uniform1f(U.D, d); g.uniform1f(U.W, foot); const say = document.querySelector(".say"), parts = [...say.querySelectorAll("h1 .nb, p, .go")]; // where the words are
    const l = say.offsetLeft + Math.min(...parts.map((e) => e.offsetLeft)), r = say.offsetLeft + Math.max(...parts.slice(0, -1).map((e) => e.offsetLeft + e.offsetWidth)), top = say.offsetTop + parts[0].offsetTop, end = say.offsetTop + parts.at(-1).offsetTop + parts.at(-1).offsetHeight;
    g.uniform4f(U.Q, (l + r) / 2, (top + end) / 2, (r - l) / 2, (end - top) / 2);
    g.clearColor(1, 1, 1, 1); g.clear(g.COLOR_BUFFER_BIT);
  };
  const draw = (now) => {
    const b = c.getBoundingClientRect(), q = live.pointer;
    const over = q && q.y < b.bottom + 60 && q.y > b.top - 80;
    if (over) { const x = q.x - b.left, y = q.y - b.top; if (mx < 0) { mx = x; my = y; } mx += (x - mx) * 0.1; my += (y - my) * 0.1; }
    g.uniform2f(U.M, mx, my); g.uniform1f(U.T, t);
    g.uniform1f(U.E, still || live.paused ? 1 : Math.min(1, Math.max(0, (now - began) / 3200)));
    chain();
    g.drawArrays(g.TRIANGLES, 0, 3);
  };
  // Every so often the chain moves along, a new block comes down at its near end, a clamp joins it on, and its code is cut
  const PACE = 13, part = (a, b) => Math.min(1, Math.max(0, (age - a) / (b - a))), ease = (x) => x * x * (3 - 2 * x);
  let made = 5, age = 7, more = 0;
  const chain = () => {
    const fall = part(1.5, 2.7), land = part(2.7, 3.2), busy = age < 6;
    g.uniform4f(U.A, w < 821 ? 2.1 : 2.6, -5.75, 5.2, 0.3); g.uniform4f(U.H, 1.2, 2.15, 0.95, 3.66);
    g.uniform4f(U.B, busy ? ease(part(0, 1.7)) : 0, 1.3 * (1 - fall * fall) + 0.07 * Math.sin(land * Math.PI) * (1 - land), ease(part(3.2, 4)), part(4, 5.8));
    g.uniform4f(U.S, made, busy ? part(1.5, 2) : 0, 0, 0);
  };
  const tick = (step) => {
    const was = age; age += step;
    if (was < 6 && age >= 6) made++;
    if (age >= PACE || (more && age >= 6)) { age = 0; more = Math.max(0, more - 1); }
  };
  c.addEventListener("click", () => { if (still) { made++; draw(performance.now()); } else more = Math.min(3, more + 1); }); // a click or tap adds one
  live.scene = { draw, set: (k, v) => { if (k === "t") t = v; if (k === "block") age = v; } };
  await calm();
  const early = document.documentElement.classList.contains("loading") ? 0.45 : window.landed ? 0.2 : 0; // ready in time: the loader opens onto a half-engraved picture
  const start = () => { began = performance.now() - early * 3200; };
  const again = async () => { await calm(); fit(); draw(performance.now()); };
  start(); fit(); draw(performance.now());
  new ResizeObserver(again).observe(c);
  document.fonts.ready.then(again);
  await window.landed;
  start(); draw(performance.now());
  if (still) return;
  new IntersectionObserver(([v]) => { on = v.isIntersecting; }).observe(c);
  let last = 0;
  (function loop(now) {
    requestAnimationFrame(loop);
    if (!on || now - last < 32) return;
    slow = Math.max(0, slow + (now - last > 58 ? 1 : -1)); const step = Math.min(0.1, (now - last) / 1000); last = now;
    if (slow > 24 && most > 5e5) { slow = 0; most *= 0.55; fit(); } // a slow device gets fewer dots, so it keeps moving smoothly
    if (live.paused) return;
    t += step; tick(step); draw(now);
  })(began);
})().catch((e) => { document.querySelector(".hero").classList.add("flat"); console.warn("The engraving couldn't start.", e); });
