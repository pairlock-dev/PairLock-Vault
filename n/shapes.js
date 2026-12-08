// The shapes in the site's live engravings. live.js lights and engraves them. Units are small stone blocks; ids choose how dark each part is.
const GL_TOOLS = `mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
float ell(vec3 p,vec3 r){float a=length(p/r),b=length(p/(r*r));return a*(a-1.)/max(b,1e-4);}
float box(vec3 p,vec3 b){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);}
float bx2(vec2 p,vec2 b){vec2 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,q.y),0.);}
float cone(vec3 p,vec3 a,vec3 b,float r1,float r2){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-mix(r1,r2,h);}
float cyl(vec3 p,float r,float h){vec2 d=vec2(length(p.xz)-r,abs(p.y)-h);return min(max(d.x,d.y),0.)+length(max(d,0.));}
vec2 U(vec2 a,vec2 b){return a.x<b.x?a:b;}
 vec3 shN;mat3 shM;
float column(vec3 p,float H,float rd){
 float b=length(p.xz)-rd*1.75;if(b>.5)return b;
 float a=atan(p.z,p.x);float e=1.-.14*smoothstep(0.,H,p.y);float fl=.075*abs(sin(a*9.));
 float d=max(length(p.xz)-rd*e+fl*rd*1.5,max(-p.y,p.y-H));
 d=min(d,cyl(p-vec3(0,.10,0),rd*1.35,.10));d=min(d,cyl(p-vec3(0,.32,0),rd*1.18,.09)-.03);
 d=min(d,cyl(p-vec3(0,H-.05,0),rd*1.02,.06)-.03);
 vec3 v=p-vec3(0,H+.22,0);vec3 m=vec3(abs(v.x)-rd*1.18,v.yz);
 float vo=max(length(m.xy)-rd*.52,abs(m.z)-rd*1.05);float ra=length(m.xy)/rd,an=atan(m.y,m.x);
 vo+=.05*smoothstep(.2,.8,sin(ra*24.-an));
 d=min(d,vo);d=min(d,box(v-vec3(0,.10,0),vec3(rd*1.2,.13,rd*1.0)));
 d=min(d,box(v-vec3(0,.36,0),vec3(rd*1.55,.08,rd*1.25)));return d*.75;}
float key2(vec2 p){float c=length(p-vec2(0,-.15))-3.0;float hw=1.75+.16*(-2.-p.y);float s=max(abs(p.x)-hw,p.y+1.);return smin(c,s,.25);}
vec2 gate(vec3 p){
 vec3 g=p;float bd=box(g-vec3(0,-1.5,0),vec3(10.,6.,2.2));if(bd>1.)return vec2(bd,21.);
 vec2 r=vec2(1e3,21.);float k=key2(g.xy);
 float an=atan(g.x,g.y+.15);float jt=smoothstep(.035,.0,abs(fract(an*11./PI+.5)-.5)*PI/11.*3.4)*step(-1.7,g.y);
 float jy=smoothstep(.03,.0,abs(fract(g.y*1.1)-.5)/1.1)*step(g.y,-1.7);
 float fr=max(max(-k,k-.92),abs(g.z)-.75+.05*max(jt,jy));
 float li=max(abs(k-.06)-.09,abs(g.z)-.90)-.02;float lo=max(abs(k-.95)-.10,abs(g.z)-.95)-.02;
 r=U(r,vec2(min(fr,min(li,lo))*.85,21.));
 vec3 ks=g-vec3(0,3.42,.25);float kd=box(ks,vec3(.34+.10*ks.y,.50,.85))-.03;r=U(r,vec2(kd*.9,21.));
 return r;}
float sdN(vec2 p){p.y=-p.y;p+=3.5;float d=1e3;
 d=min(d,bx2(p-vec2(.5,3.5),vec2(.5,3.5)));d=min(d,bx2(p-vec2(2.,.5),vec2(1.,.5)));d=min(d,bx2(p-vec2(2.5,2.5),vec2(.5,1.5)));
 d=min(d,bx2(p-vec2(4.,3.5),vec2(1.,.5)));d=min(d,bx2(p-vec2(4.5,5.5),vec2(.5,1.5)));d=min(d,bx2(p-vec2(5.5,6.5),vec2(.5)));d=min(d,bx2(p-vec2(6.5,3.5),vec2(.5,3.5)));return d;}
vec2 coin(vec3 p){float b=length(p)-3.4;if(b>.6)return vec2(b,21.);float r=length(p.xy),a=atan(p.y,p.x),z=abs(p.z);
 float d=max(r-3.02+.05*smoothstep(-.2,.4,sin(a*56.)),z-.36);d=max(d,-max(r-2.52,.25-z));
 vec2 o=vec2(d*.9,21.);float s=p.z>0.?1.:-1.;float n=max(sdN(vec2(p.x*s,p.y)/.46)*.46,abs(z-.3)-.12);o=U(o,vec2(n,24.));
 float k=3.14159/22.;float q=mod(a+k*.5,k)-k*.5;vec2 bd2=r*vec2(cos(q),sin(q))-vec2(2.28,0);o=U(o,vec2(length(vec3(bd2,z-.27))-.085,20.));return o;}
vec2 lock(vec3 p,float op,float kd){float b=length(p)-2.2;if(b>.5)return vec2(b,21.);vec3 q=p-vec3(0,-.5,0);vec2 o;
 if(kd<.5){float d=box(q,vec3(.86,.74,.26))-.12;vec2 g=abs(fract(q.xy*2.2)-.5);d+=.05*smoothstep(.10,.0,.5-max(g.x,g.y))*step(.3,q.z);o=vec2(d*.8,21.);}
 else{float r=length(q.xy);float d=max(r-1.02,abs(q.z)-.36)-.04;d+=.05*smoothstep(.2,.9,sin(r*22.))*step(.3,q.z);o=vec2(d*.8,22.);}
 float es=max(min(length(q.xy-vec2(0,.12))-.34,bx2(q.xy-vec2(0,-.2),vec2(.22,.34))),abs(q.z-.40)-.07);o=U(o,vec2(es,20.));
 float kh=max(min(length(q.xy-vec2(0,.14))-.17,bx2(q.xy-vec2(0,-.14),vec2(.07,.26))),abs(q.z-.45)-.07);o=U(o,vec2(kh,23.));
 vec3 s=p-vec3(0,op*.55,0);s.x+=.55;s.xz=rot(op*.9)*s.xz;s.x-=.55;vec3 c=s-vec3(0,.78,0);
 float sh=c.y>0.?length(vec2(length(c.xy)-.55,c.z))-.15:max(length(vec2(abs(c.x)-.55,c.z))-.15,-c.y-.75);return U(o,vec2(sh,20.));}
vec2 keyy(vec3 p){
 vec3 b=p-vec3(0,2.5,0);float r=length(b.xy);float ring=length(vec2(r-1.45,b.z))-.27;ring=min(ring,length(vec2(r-1.13,b.z))-.10);
 vec2 o=vec2(ring,21.);o=U(o,vec2(max(sdN(b.xy/.20)*.20,abs(b.z)-.17),20.));
 for(int i=0;i<3;i++){float a=1.5708*float(i);vec2 c=b.xy-1.95*vec2(cos(a),sin(a));o=U(o,vec2(length(vec3(c,b.z))-.26,20.));}
 float fl=.03*abs(sin(atan(p.z,p.x)*5.));o=U(o,vec2(max(length(p.xz)-.27+fl,abs(p.y+1.6)-2.65)*.9,21.));
 o=U(o,vec2(cyl(p-vec3(0,.82,0),.50,.10)-.05,20.));o=U(o,vec2(cyl(p-vec3(0,.45,0),.40,.07)-.04,20.));o=U(o,vec2(cyl(p-vec3(0,-4.1,0),.36,.12)-.05,20.));
 vec3 t=p-vec3(.98,-3.1,0);float bt=box(t,vec3(.74,.78,.15));bt=max(bt,-bx2(t.xy-vec2(.32,.12),vec2(.16,.18)));bt=max(bt,-bx2(t.xy-vec2(.6,-.42),vec2(.3,.12)));bt=max(bt,-bx2(t.xy-vec2(-.12,-.5),vec2(.12,.42)));bt=max(bt,-bx2(t.xy-vec2(.7,.62),vec2(.22,.1)));
 return U(o,vec2(bt-.03,21.));}
vec2 sc(vec2 a,float s){return vec2(a.x*s,a.y);}
float doric(vec3 p,float H,float rd){float b=length(p.xz)-rd*1.9;if(b>.5)return b;float a=atan(p.z,p.x),e=1.-.16*smoothstep(0.,H,p.y);
 float d=max(length(p.xz)-rd*e+.10*rd*abs(sin(a*8.)),max(-p.y,p.y-H));float u=clamp((p.y-H)/.42,0.,1.);
 d=min(d,max(length(p.xz)-rd*(.86+.50*pow(u,.6)),abs(p.y-H-.21)-.21));d=min(d,cyl(p-vec3(0,H-.06,0),rd*.93,.04)-.02);
 d=min(d,box(p-vec3(0,H+.58,0),vec3(rd*1.45,.15,rd*1.45)));return d*.75;}
float corin(vec3 p,float H,float rd){float b=length(p.xz)-rd*2.2;if(b>.5)return b;float a=atan(p.z,p.x),e=1.-.14*smoothstep(0.,H,p.y);
 float d=max(length(p.xz)-rd*e+.10*rd*abs(sin(a*9.)),max(-p.y,p.y-H));d=min(d,cyl(p-vec3(0,.10,0),rd*1.35,.10));d=min(d,cyl(p-vec3(0,.32,0),rd*1.18,.09)-.03);d=min(d,cyl(p-vec3(0,H,0),rd*1.0,.05)-.03);
 vec3 v=p-vec3(0,H,0);float u=clamp(v.y/1.3,0.,1.);d=min(d,max(length(v.xz)-rd*(.80+.35*u*u),abs(v.y-.65)-.65));
 for(int k=0;k<2;k++){float f=float(k),w=.7854,q=a+f*w*.5;q=mod(q+w*.5,w)-w*.5;vec3 l=vec3(length(v.xz)*cos(q),v.y,length(v.xz)*sin(q));float top=.62+.45*f;
 float lx=rd*(.84+.07*f)+.22*pow(clamp(l.y/top,0.,1.),3.);float wd=rd*.36*sqrt(max(0.,1.-pow(clamp(l.y/top,0.,1.),4.)))+.015;
 float lf=max(max(abs(l.x-lx-.05)-.06,abs(l.z)-wd+.03*abs(sin(l.y*16.))),max(-l.y,l.y-top));lf=max(lf,.012-abs(l.z));lf=min(lf,length(vec2(l.x-lx-.12,l.y-top+.04))>0.?max(length(vec2(l.x-lx-.10,l.y-top+.04))-.11,abs(l.z)-rd*.22):1e3);d=min(d,lf);}
 vec3 m=vec3(abs(v.x)-rd*1.02,v.y-1.13,abs(v.z)-rd*1.02);d=min(d,length(m)-.19);
 d=min(d,box(v-vec3(0,1.40,0),vec3(rd*1.45,.10,rd*1.45)));return d*.6;}
vec2 owl(vec3 p,float hy){float b=length(p-vec3(0,.55,0))-2.3;if(b>.5)return vec2(b,21.);float ax=abs(p.x);
 float bd=ell(p-vec3(0,0,0),vec3(.92,1.22,.80));bd-=.035*sin(p.y*13.+cos(p.x*9.)*1.6)*step(.1,p.z);vec2 o=vec2(bd*.8,20.);
 vec3 w=vec3(ax,p.yz)-vec3(.80,-.12,-.12);w.xy=rot(-.16)*w.xy;float wg=ell(w,vec3(.30,1.18,.66))-.04*sin(w.y*9.-w.z*5.);o=U(o,vec2(wg*.7,22.));
 vec3 h=p-vec3(0,1.28,.06);h.xz=rot(hy)*h.xz;float hx=abs(h.x);vec3 m=vec3(hx,h.yz);
 float hd=ell(h,vec3(.86,.66,.70));hd=smin(hd,cone(m,vec3(.42,.40,.1),vec3(.74,.84,.02),.22,.04),.12);o=U(o,vec2(hd*.9,21.));
 vec2 e=m.xy-vec2(.34,.06);float er=length(e);o=U(o,vec2(max(er-.33,abs(h.z-.60)-.10)-.02+.02*sin(er*40.),20.));o=U(o,vec2(length(vec2(er-.25,h.z-.71))-.05,24.));o=U(o,vec2(length(m-vec3(.34,.06,.66))-.15,23.));
 o=U(o,vec2(cone(h,vec3(0,-.02,.70),vec3(0,-.30,.82),.10,.02),23.));
 vec3 f=vec3(ax-.36,p.y+1.22,p.z-.35);o=U(o,vec2(ell(f,vec3(.22,.14,.36))+.02*sin(f.x*40.),22.));return o;}
float gear(vec3 p,float R,float n,float sp,float th){float r=length(p.xy),b=max(r-R-.4,abs(p.z)-th-.2);if(b>.5)return b;float a=atan(p.y,p.x);float k=6.28318/n,q=abs(mod(a,k)/k-.5);
 float d=r-R-.16+.32*smoothstep(.17,.33,q)*step(0.,1.);d=max(d,R*.80-r);float ks=6.28318/sp,s=mod(a+ks*.5,ks)-ks*.5;float bar=max(abs(sin(s)*r)-R*.075,max(r-R*.85,-cos(s)));d=min(d,bar);d=min(d,r-R*.22);d=max(d,R*.07-r);return max(d,abs(p.z)-th)*.7;}
vec2 young(vec3 h){vec3 m=vec3(abs(h.x),h.yz);
 float s=ell(h-vec3(0,.32,-.12),vec3(.88,.98,1.02));s-=.022*sin(atan(h.x,h.z+.1)*30.+h.y*3.)*smoothstep(.55,.75,h.y+max(0.,-h.z)*.9);
 float f=smin(s,ell(h-vec3(0,-.30,.16),vec3(.68,.86,.80)),.25);f=smin(f,ell(m-vec3(.24,.27,.80),vec3(.36,.09,.17)),.12);f=smin(f,ell(m-vec3(.38,-.28,.64),vec3(.24,.24,.24)),.16);
 f=smax(f,-ell(m-vec3(.32,.05,1.0),vec3(.21,.12,.22)),.08);f=smin(f,cone(h,vec3(0,.20,.94),vec3(0,-.22,1.18),.075,.12),.10);f=smin(f,length(m-vec3(.12,-.25,1.04))-.08,.06);vec2 o=vec2(f*.85,20.);
 o=U(o,vec2(ell(m-vec3(.32,.05,.78),vec3(.17,.10,.13)),20.));
 {float w=6.28318/18.,a=atan(h.x,h.z+.10),q=mod(a+w*.5,w)-w*.5;vec2 l=length(vec2(h.x,h.z+.10))*vec2(cos(q),sin(q));o=U(o,vec2((length(vec3(l.x-.93,h.y-.56,l.y))-.19+.03*sin(length(vec2(h.y-.56,l.y))*50.))*.8,22.));}
 {float w=6.28318/22.,a=atan(h.x,h.z+.10)+.14,q=mod(a+w*.5,w)-w*.5;vec2 l=length(vec2(h.x,h.z+.10))*vec2(cos(q),sin(q));vec3 e=vec3(l.x-.95,h.y-.86,l.y);e.yz=rot(.7)*e.yz;e.xy=rot(-.5)*e.xy;o=U(o,vec2(ell(e,vec3(.07,.24,.10))*.8,24.));}
 return o;}
vec2 face(vec3 h){vec2 o=young(h);vec3 m=vec3(abs(h.x),h.yz);
 float b=ell(h-vec3(0,-1.0,.34),vec3(.76,.84,.68));b=smin(b,ell(m-vec3(.66,-.45,.10),vec3(.24,.62,.42)),.2);b-=.055*sin(m.x*15.+2.*sin(h.y*7.))*sin(h.y*8.+.8);b=max(b,-ell(h-vec3(0,-.56,1.02),vec3(.22,.045,.2)));o=U(o,vec2(b*.65,22.));
 o=U(o,vec2(cone(m,vec3(.04,-.42,1.08),vec3(.48,-.64,.80),.10,.05)*.8,22.));
 return o;}
vec2 janus(vec3 p){float b=length(p-vec3(0,-.2,0))-2.3;if(b>.5)return vec2(b,20.);if(p.z<0.)p.xz=-p.xz;return face(p-vec3(0,0,.40));}
vec2 bust(vec3 p){vec2 r=janus(p);r=U(r,vec2(max(length(p.xz)-.80,abs(p.y+1.6)-.7),21.));
 vec3 c=p-vec3(0,-2.0,0);float ca=atan(c.z,c.x);float u=clamp((-1.7-p.y)/1.5,0.,1.);float d=max(length(p.xz/vec2(1.12,1.))-(1.36-.46*u*u)+.045*sin(ca*14.+p.y*1.5),abs(p.y+2.5)-.80);r=U(r,vec2(d*.75,21.));
 r=U(r,vec2(max(length(vec2(length(p.xz/vec2(1.12,1.))-1.30,p.y+1.78))-.13,-1.),20.));return U(r,vec2(cyl(p-vec3(0,-3.32,0),1.12,.09)-.05,20.));}
vec2 sphinx(vec3 p,float hy){float b=length(p-vec3(-.6,3.6,0))-4.6;if(b>.6)return vec2(b,20.);vec3 m=vec3(p.xy,abs(p.z));
 float d=ell(p-vec3(-1.30,1.15,0),vec3(1.10,1.10,.82));d=smin(d,cone(p,vec3(-1.1,1.5,0),vec3(.45,3.15,0),.86,.74),.35);d=smin(d,ell(p-vec3(.66,3.0,0),vec3(.70,.95,.74)),.3);
 d=smin(d,ell(m-vec3(-1.05,1.12,.62),vec3(.92,1.02,.42)),.04);d=smin(d,cone(m,vec3(.72,2.6,.40),vec3(1.02,.95,.42),.34,.24),.18);d=smin(d,cone(m,vec3(1.02,.95,.42),vec3(1.06,.2,.42),.23,.20),.08);
 d=smin(d,cone(p,vec3(.70,3.6,0),vec3(.92,4.7,0),.46,.34),.25);vec2 o=vec2(d*.85,20.);
 for(int i=0;i<2;i++){vec3 f=m-(i==0?vec3(1.28,.17,.42):vec3(-.18,.17,.66));float w=i==0?.44:.72;float t=ell(f,vec3(w,.20,.27));t+=.03*smoothstep(.6,1.,cos(f.z*34.))*step(w*.3,f.x);o=U(o,vec2(t*.8,20.));}
 {vec2 a=m.xy-vec2(-.75,5.2),c=m.xy-vec2(.47,5.64);float r=length(a),an=atan(a.y,a.x)+.22*r,fe=abs(sin(an*8.)),in2=2.44-length(c),z=abs(m.z-.62-.10*(m.y-3.2));
 float w=max(max(r-1.98-.50*sqrt(fe),in2),z-.10+.10*smoothstep(.30,.0,fe));o=U(o,vec2(w*.5,20.));float g=abs(sin(an*12.+1.));
 w=max(max(r-1.72-.14*sqrt(g),in2+.02),z-.17+.05*smoothstep(.3,.0,g));o=U(o,vec2(w*.5,21.));w=max(max(abs(in2+.10)-.10,r-2.3),z-.20);o=U(o,vec2(w*.6,20.));}
 {float q;vec3 t=p;t.x+=2.55+.42*sin(t.y*1.9+2.6);q=max(length(t.xz)-.13,abs(t.y-1.75)-1.45);q=smin(q,cone(p,vec3(-2.0,.30,0),vec3(-2.62,.35,0),.17,.13),.15);q=smin(q,cone(p,vec3(-2.86,3.15,0),vec3(-3.30,4.05,0),.27,.03)+.03*sin(atan(p.z,p.x+2.95)*8.),.10);o=U(o,vec2(q*.7,20.));}
 vec3 h=(p-vec3(1.02,5.30,0))/1.16;h.xz=rot(hy)*h.xz;h=vec3(h.z,h.y,h.x);vec2 B=o;o=vec2(1e3,20.);vec3 n=vec3(abs(h.x),h.yz);
 float f=ell(h-vec3(0,.10,0),vec3(.50,.60,.56));f=smin(f,ell(h-vec3(0,-.26,.16),vec3(.36,.42,.40)),.18);f=smin(f,ell(n-vec3(.17,.15,.45),vec3(.20,.05,.12)),.07);f=smax(f,-ell(n-vec3(.20,.03,.60),vec3(.13,.07,.13)),.05);
 f=smin(f,cone(h,vec3(0,.14,.53),vec3(0,-.12,.68),.045,.075),.06);f=smin(f,ell(h-vec3(0,-.29,.55),vec3(.12,.035,.07)),.03);f=smin(f,ell(h-vec3(0,-.37,.53),vec3(.10,.04,.07)),.03);f=smin(f,length(h-vec3(0,-.54,.47))-.10,.10);o=U(o,vec2(f*.85,20.));
 o=U(o,vec2(ell(n-vec3(.215,.03,.455),vec3(.12,.06,.09)),20.));
 float k=ell(h-vec3(0,.16,-.12),vec3(.63,.66,.66));k=max(k,h.z-.30-.2*h.y);k=smin(k,ell(n-vec3(.40,-.72,-.22),vec3(.25,.86,.34)),.15);k+=.035*sin(h.y*17.)*smoothstep(.1,-.2,h.y)+.02*sin(atan(h.x,h.z)*22.)*step(.0,h.y);o=U(o,vec2(k*.7,22.));
 float cr=max(length(h.xz-vec2(0,-.08))-.50-.12*(h.y-.55),abs(h.y-.86)-.30);o=U(o,vec2(cr*.9,21.));o=U(o,vec2(length(vec2(length(h.xz-vec2(0,-.08))-.52,h.y-.58))-.07,20.));o=U(o,vec2(length(vec2(length(h.xz-vec2(0,-.08))-.58,h.y-1.14))-.06,20.));
 return U(B,vec2(o.x*1.16,o.y));}
float h1(float n){return fract(sin(n*78.233+1.7)*43758.5453);}
float tri(vec3 p){vec3 q=abs(fract(p)-.5);q=abs(fract(p+q.yzx*.9+q.zxy*.4)-.5);return dot(q,vec3(.667));}
float rock(vec3 p,vec3 h,float id){
 vec3 s=step(0.,p),a=abs(p)-h,o=vec3(id*3.1,id*1.7,id*2.3);float b=box(p,h);if(b>.3)return b;
 float g=tri(p*.62+o),f=tri(p*1.55+o.yzx),t=tri(p*4.1+o);float k=id*8.+dot(s,vec3(1,2,4)),r=h1(k);
 float d=b+.10*g+.055*f+.026*t;
 vec3 e=vec3(a.y+a.z,a.x+a.z,a.x+a.y)*.7071;float w=.06+.42*g*g+.20*f;d=max(d,max(e.x,max(e.y,e.z))+w);
 vec3 n=normalize(vec3(.45+h1(k+.3),.45+h1(k+.5),.35+h1(k+.7)));float sz=r>.36?.24+.66*h1(k+.9):.06;if(s.z>0.)sz=min(sz,.56);
 d=max(d,dot(a,n)+sz+.16*(f-.3)+.05*t);
 return d;}
vec2 wheel(vec3 p,float a){float r=length(p.xy);if(max(r-5.2,abs(p.z)-.9)>.5)return vec2(max(r-5.2,abs(p.z)-.9),22.);vec2 o=vec2(max(r-5.0,abs(p.z+.2)-.36),25.);
 float i=clamp(floor((r-1.15)/.72),0.,4.),c=1.15+(i+.5)*.72,n=i<1.?8.:i<3.?16.:32.,dir=mod(i,2.)<.5?1.:-1.;float an=atan(p.y,p.x)+a*dir*(i==0.||i==3.?2.:1.),w=6.28318/n,j=floor(an/w),q=(an/w-j-.5)*w*r;j=mod(j,n);
 float up=step(fract(sin(j*7.13+i*3.7)*91.7),.47);float bl=max(bx2(vec2(r-c,q),vec2(.29,w*r*.5-.07)),abs(p.z-.10)-.14-.14*up)-.02;o=U(o,vec2(bl*.6,up>.5?20.:22.));
 o=U(o,vec2(max(abs(r-4.94)-.17,abs(p.z)-.42)-.02,20.));float hb=max(r-.98,abs(p.z)-.50)-.03;hb=max(hb,-max(r-.76,.42-p.z));o=U(o,vec2(hb,20.));
 o=U(o,vec2(max(min(length(p.xy-vec2(0,.18))-.24,bx2(p.xy-vec2(0,-.22),vec2(.10+.06*(-p.y),.34))),abs(p.z-.42)-.08),23.));return o;}
float seg(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h);}
float keyS(vec2 s,float kind){ // a key standing upright: bow at the top, shaft, bit at the foot. kind 0: a lattice of points in the bow, 1: a branching hash tree
 float d=abs(length(s-vec2(0,.98))-.34)-.06;d=min(d,bx2(s-vec2(0,-.22),vec2(.05,.86)));
 d=min(d,bx2(s-vec2(0,.56),vec2(.11,.035)));d=min(d,bx2(s-vec2(0,.44),vec2(.085,.025)));
 float bit=bx2(s-vec2(.15,-.92),vec2(.15,.15));bit=max(bit,-bx2(s-vec2(.22,-.86),vec2(.08,.035)));bit=max(bit,-bx2(s-vec2(.26,-1.),vec2(.05,.035)));d=min(d,bit);
 vec2 q=s-vec2(0,.98);float i;
 if(kind<.5){vec2 u=vec2(q.x-.35*q.y,q.y)/.105;vec2 f=(fract(u+.5)-.5)*.105;i=max(length(vec2(f.x+.35*f.y,f.y))-.024,length(q)-.25);}
 else{i=min(seg(q,vec2(0,-.24),vec2(0,-.05)),min(seg(q,vec2(0,-.05),vec2(-.13,.07)),seg(q,vec2(0,-.05),vec2(.13,.07))));
  i=min(i,min(min(seg(q,vec2(-.13,.07),vec2(-.19,.19)),seg(q,vec2(-.13,.07),vec2(-.07,.19))),min(seg(q,vec2(.13,.07),vec2(.19,.19)),seg(q,vec2(.13,.07),vec2(.07,.19)))));i-=.024;}
 return min(d,i);}
float wreath(vec2 s){ // a laurel wreath: two branches rising from a tied ribbon at the foot
 float th0=atan(abs(s.x),-s.y),r=length(s);float d=max(abs(r-1.62)-.02,max(.32-th0,th0-2.42)*1.6);vec2 w=vec2(abs(s.x),s.y);
 for(int i=0;i<10;i++){float th=.44+float(i)*.205,sd=mod(float(i),2.)<.5?1.:-1.;vec2 n=vec2(sin(th),-cos(th)),t=vec2(cos(th),sin(th));
  vec2 c=n*(1.62+.1*sd)+t*.05;vec2 dr=normalize(t+n*.6*sd);vec2 q=w-c;q=vec2(dot(q,dr),dot(q,vec2(-dr.y,dr.x)));d=min(d,(length(q/vec2(.19,.072))-1.)*.072);}
 d=min(d,(length((s-vec2(0,-1.64))/vec2(.11,.07))-1.)*.07);d=min(d,seg(s,vec2(0,-1.66),vec2(-.16,-1.86))-.03);d=min(d,seg(s,vec2(0,-1.66),vec2(.16,-1.86))-.03);return d;}`;
// size: shape of the picture. V: middle and height of the view. C: turned, tilted, distance. AN: what moves (t runs from 0 to 1). edge: where it thins out [top, right, bottom, left]
const tau = 6.28318, ease = (a, b, t) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); };
const SHAPES = {
  forum: { size: [480, 264], V: [0, 5.6, 14.2], C: [0, 0, 40], AN: (t) => [0.35 + t * Math.PI, 0, 0, 0],
    map: `vec2 o=vec2(1e3,0.);float ax=abs(p.x);float cx=abs(ax-6.8)-3.3;o=U(o,vec2(column(vec3(cx,p.y,p.z),9.15,.60),9.));o=U(o,vec2(box(p-vec3(0,-.2,.2),vec3(11.2,.2,1.7)),20.));o=U(o,vec2(box(p-vec3(0,-.62,.5),vec3(11.65,.22,2.3)),21.));
 o=U(o,vec2(box(p-vec3(0,9.97,0),vec3(11.2,.15,.72)),20.));o=U(o,vec2(box(p-vec3(0,10.42,0),vec3(11.1,.32,.66)),21.));
 {vec2 q=vec2(mod(p.x+.4,.8)-.4,p.y-10.37);o=U(o,vec2(max(max(sdN(q/.060)*.060,abs(p.z-.66)-.05),abs(p.x)-11.),23.));}
 {float dn=max(box(p-vec3(0,10.86,.05),vec3(11.2,.11,.86)),.15-abs(fract(p.x*2.)-.5)*.6);o=U(o,vec2(min(dn,box(p-vec3(0,11.06,.1),vec3(11.35,.10,1.05))),20.));}
 o=U(o,vec2(box(p-vec3(0,.16,0),vec3(1.75,.16,1.5)),20.));o=U(o,vec2(box(p-vec3(0,1.2,0),vec3(1.35,.95,1.15)),21.));o=U(o,vec2(box(p-vec3(0,2.2,0),vec3(1.6,.11,1.35)),20.));
 o=U(o,vec2(max(sdN((p.xy-vec2(0,1.2))/.17)*.17,abs(p.z-1.15)-.06),23.));
 vec3 b=p-vec3(0,6.62,0);b.xz=rot(AN.x)*b.xz;return U(o,sc(bust(b/1.26),1.26));` },
  denar: { size: [330, 264], V: [0, 0, 7.4], C: [0, 0, 40], AN: (t) => [t * tau, 0.12, 0, 0],
    text: [2048,66,["QVOD·NOSTRVM·EST·NOSTRVM·MANET·"]], mark: `vec3 c=p;c.yz=rot(AN.y)*c.yz;c.xz=rot(AN.x)*c.xz;if(id!=21.||abs(c.z)>.235)return 0.;float r=length(c.xy),s=c.z>0.?1.:-1.;return tx(vec2(atan(-c.x*s,-c.y)/6.28318,(r-1.97)/.56));`,
    map: `vec3 c=p;c.yz=rot(AN.y)*c.yz;c.xz=rot(AN.x)*c.xz;float r=length(c.xy),a=atan(c.y,c.x),z=abs(c.z);
 float d=max(r-3.0+.014*sin(a*5.)+.01*sin(a*11.+1.),z-.30);d=max(d,-max(r-2.76,.22-z));vec2 o=vec2(d*.9,21.);
 float k=6.28318/72.,q=mod(a+k*.5,k)-k*.5;vec2 bd=r*vec2(cos(q),sin(q))-vec2(2.66,0);o=U(o,vec2(length(vec3(bd,z-.22))-.075,20.));
 if(c.z>0.)o=U(o,vec2(max(sdN(c.xy/.355)*.355,abs(z-.19)-.06),23.));
 else{vec2 sv=vec2(-c.x,c.y),k1=rot(.62)*sv,k2=rot(-.62)*sv;vec2 kv=(sv+vec2(0,.1))/1.15;k1=rot(.62)*kv;k2=rot(-.62)*kv;float f=min(keyS(k1,0.),keyS(vec2(-k2.x,k2.y),1.))*1.15;f=min(f,wreath(sv)); // two crossed keys in a laurel wreath
 float hg=.035+.03*smoothstep(0.,.05,-f);o=U(o,vec2(max(max(f,r-1.93),max(z-.19-hg,.12-z))*.7,23.));}return o;` },
  mint: { size: [440, 250], V: [0, 4.72, 13.7], C: [0, 0.05, 40], AN: (t) => [ease(0, 0.23, t), ease(0.25, 0.53, t), ease(0.55, 0.66, t), ease(0.7, 1, t)],
    text: [1080,80,["DVO CONSENTIVNT"]], mark: `return id==28.&&n.z>.5?tx(vec2((p.x+4.6)/9.2,(p.y+.88)/.60))*step(abs(p.x),4.6):0.;`,
    map: `vec2 o=vec2(box(p-vec3(0,-.58,.3),vec3(9.9,.46,2.7))-.03,28.);o=U(o,vec2(box(p-vec3(0,-1.25,.4),vec3(10.4,.2,3.1)),21.));
 float r=length(p.xz),a=atan(p.z,p.x);
 float an=max(r-2.0+.16*abs(sin(a*10.)),abs(p.y-1.45)-1.45);o=U(o,vec2(an*.8,9.));o=U(o,vec2(min(cyl(p-vec3(0,.12,0),2.45,.14),cyl(p-vec3(0,2.85,0),2.3,.17))-.05,20.));
 float up=.22*AN.x;o=U(o,vec2(min(cyl(p-vec3(0,3.0+up,0),1.75,.24)-.05,1e3),22.));
 float hv=1.05*max(1.-AN.y,AN.w);vec3 q=p-vec3(0,3.78+hv,0);
 float w=mix(1.5,.95,smoothstep(.2,.95,q.y));o=U(o,vec2(max(length(q.xz)-w+.03*smoothstep(.3,.9,sin(atan(q.z,q.x)*18.))*step(q.y,.4),abs(q.y-1.2)-1.2)*.6,21.));
 o=U(o,vec2(min(cyl(q-vec3(0,2.3,0),1.22,.16)-.06,cyl(q-vec3(0,1.25,0),1.03,.07)-.04),20.));
 vec3 h=p-vec3(8.1,7.35,0);h.xy=rot(-.27*max(1.-AN.z,AN.w))*h.xy;vec3 m=h+vec3(8.1,0,0);
 float hd=min(cyl(m,1.2,1.0)-.08,min(cyl(m-vec3(0,.78,0),1.38,.12),cyl(m+vec3(0,.78,0),1.38,.12))-.04);o=U(o,vec2(hd,22.));
 float hl=max(length(h.yz)-.27-.03*sin(h.x*9.)*step(-3.6,h.x),abs(h.x+3.55)-4.6);o=U(o,vec2(hl*.8,20.));o=U(o,vec2(length(h-vec3(1.1,0,0))-.45,21.));
 vec3 c=p-vec3(8.1,0,0);o=U(o,vec2(max(length(c.xz)-.62+.05*c.y*.1+.06*abs(sin(atan(c.z,c.x)*7.)),abs(c.y-3.2)-3.2)*.8,9.));
 o=U(o,vec2(min(box(c-vec3(0,.2,0),vec3(1.,.2,1.)),box(c-vec3(0,6.5,0),vec3(.8,.16,.8))),20.));vec3 k=vec3(c.x,c.y-7.1,abs(c.z)-.55);o=U(o,vec2(max(length(k.xy*vec2(1.,.8))-.62,abs(k.z)-.13)-.03,21.));o=U(o,vec2(max(length(h.xy)-.24,abs(h.z)-.82),23.));
 vec3 v=p-vec3(-6.5,0,0);if(length(v-vec3(0,3.3,0))<5.){float vr=length(v.xz),va=atan(v.x,v.z);
 float b=smin(ell(v-vec3(0,3.05,0),vec3(1.95,2.6,1.95)),cyl(v-vec3(0,5.7,0),.58,.95),.7);b=smin(b,cone(v,vec3(0,.2,0),vec3(0,.7,0),.7,.5),.25);
 float ky=abs(v.y-3.2);float id=ky<.5&&ky>.36?23.:(ky<.3&&fract(va*4.+step(v.y,3.2)*.5)<.5?23.:(v.y<1.5&&v.y>.6&&fract(va*3.5)<.5-.35*(v.y-.6)?22.:20.));
 o=U(o,vec2(b*.8,id));o=U(o,vec2(min(cyl(v-vec3(0,6.65,0),.82,.13),cyl(v-vec3(0,.12,0),.85,.12))-.05,22.));
 vec3 e=vec3(abs(v.x)-1.0,v.y-5.55,v.z);float ha=length(vec2(length(e.xy*vec2(1.,.72))-.62,e.z))-.15;o=U(o,vec2(max(ha,-e.x-.5)*.7,21.));}
 for(int i=0;i<4;i++){float f=float(i);vec3 s=p-vec3(i==0?3.55:i==1?5.1:i==2?4.5:-3.5,0,i==2?1.7:.4+f*.2);float n=i==0?5.:i==1?8.:3.;float H=n*.15;s.x+=.05*sin(floor(s.y/.3)*2.3+f);
 float st=max(length(s.xz)-.72,abs(s.y-H)-H);st+=.06*smoothstep(.36,.5,abs(fract(s.y/.3)-.5));o=U(o,vec2(st*.7,i==1?20.:21.));}
 float tw=AN.w;vec3 g=p-vec3(0,3.5+up+.5*tw,5.4*smoothstep(0.,.7,tw));g.yz=rot(1.5708*(1.-smoothstep(.25,1.,tw)))*g.yz;g.xz=rot(.22*tw)*g.xz;float sz=mix(.47,.72,tw);vec2 cn=sc(coin(g/sz),sz);if(cn.y==24.)cn.y=23.;return U(o,cn);` },
  doric: { size: [150, 236], V: [0, 4.4, 10.9], C: [0, 0.07, 40], AN: (t) => [0.75 * Math.sin(tau * t), 0, 0, 0],
    map: `vec2 o=vec2(doric(p,4.6,.95),9.);o=U(o,vec2(box(p-vec3(0,-.15,0),vec3(1.55,.15,1.55)),20.));o=U(o,vec2(box(p-vec3(0,-.48,0),vec3(1.95,.18,1.95)),21.));vec3 q=p-vec3(0,5.33,0);q.xz=rot(AN.x)*q.xz;vec2 g=sc(gate((q-vec3(0,1.75,0))/.40+vec3(0,-.55,0)),.40);g.x=max(g.x,-q.y);return U(o,g);` },
  ionic: { size: [150, 236], V: [0, 4.4, 10.9], C: [0, 0.07, 40], AN: (t) => [0.2 + 0.8 * Math.sin(tau * t), 0, 0, 0],
    map: `vec2 o=vec2(column(p,4.6,.86),9.);o=U(o,vec2(box(p-vec3(0,-.15,0),vec3(1.55,.15,1.55)),20.));o=U(o,vec2(box(p-vec3(0,-.48,0),vec3(1.95,.18,1.95)),21.));vec3 q=p-vec3(0,5.26,0);q.xz=rot(AN.x)*q.xz;o=U(o,vec2(cyl(q-vec3(0,.12,0),.6,.1)-.03,20.));return U(o,sc(keyy((q-vec3(0,2.1,0))/.46),.46));` },
  corin: { size: [150, 236], V: [0, 4.4, 10.9], C: [0, 0.07, 40], AN: (t) => [-1.05 + t * 2.1, 0, 0, 0],
    map: `vec2 o=vec2(corin(p,4.0,.86),9.);o=U(o,vec2(box(p-vec3(0,-.15,0),vec3(1.55,.15,1.55)),20.));o=U(o,vec2(box(p-vec3(0,-.48,0),vec3(1.95,.18,1.95)),21.));return U(o,sc(owl((p-vec3(0,6.92,0))/1.10,AN.x),1.10));` },
  fossor: { size: [150, 236], V: [0, 4.4, 10.9], C: [0, 0.07, 40], AN: (t) => [0.75 * Math.sin(tau * t), 0, 0, 0],
    map: `float e=1.-.10*smoothstep(0.,4.6,p.y);vec2 o=vec2(max(length(p.xz)-.92*e,max(-p.y,p.y-4.6))*.9,9.);o=U(o,vec2(min(cyl(p-vec3(0,.16,0),1.22,.14)-.04,cyl(p-vec3(0,4.35,0),.90,.05)-.05),20.));o=U(o,vec2(min(cyl(p-vec3(0,4.75,0),1.12,.12)-.05,box(p-vec3(0,5.05,0),vec3(1.32,.15,1.32))),20.));
 o=U(o,vec2(box(p-vec3(0,-.15,0),vec3(1.55,.15,1.55)),20.));o=U(o,vec2(box(p-vec3(0,-.48,0),vec3(1.95,.18,1.95)),21.));vec3 q=p-vec3(0,5.2,0);q.xz=rot(AN.x)*q.xz;
 float k=box(q-vec3(0,.48,0),vec3(1.02-.10*q.y,.48,.86))-.06;k+=.07*sin(q.x*6.1+q.y*3.)*sin(q.z*5.3+1.)*sin(q.y*4.7+2.);o=U(o,vec2(k*.75,22.));
 vec3 h=q-vec3(.12,.9,0);h.xy=rot(.13)*h.xy;o=U(o,vec2(cone(h,vec3(0,-.2,0),vec3(0,3.1,0),.15,.12),24.));vec3 m=vec3(abs(h.x),h.yz);float b=m.y-2.72+.20*m.x*m.x;
 o=U(o,vec2(max(max(abs(b)-.25+.115*m.x,abs(m.z)-.23+.075*m.x),m.x-1.95)*.7,20.));return U(o,vec2(box(h-vec3(0,2.72,0),vec3(.27,.34,.29))-.03,21.));` },
  leo: { size: [400, 340], V: [0, 1.15, 13.2], C: [0.34, 0.15, 40], AN: (t) => [t, 0, 0, 0],
    map: `vec2 o=vec2(1e3,20.);float ax=abs(p.x);
 {vec3 w=p-vec3(0,1.7,-1.35);float d=box(w,vec3(3.5,4.5,.55));vec2 g=vec2(w.x+1.16*mod(floor((w.y+4.5)/1.5),2.),w.y+4.5);float jx=abs(mod(g.x,2.33)-1.165),jy=abs(mod(g.y+.75,1.5)-.75);d+=.05*step(.2,w.z)*smoothstep(.07,.0,min(1.165-jx,jy));o=U(o,vec2(d*.85,22.));
 o=U(o,vec2(box(p-vec3(0,6.35,-1.2),vec3(3.75,.16,.85)),20.));o=U(o,vec2(box(p-vec3(0,6.75,-1.1),vec3(4.1,.22,1.1)),20.));o=U(o,vec2(box(p-vec3(0,-3.1,-.2),vec3(4.3,.22,2.6)),21.));o=U(o,vec2(box(p-vec3(0,-3.55,0),vec3(4.8,.22,3.1)),20.));
 {vec2 c=vec2(abs(abs(p.x)-2.33*1.0),p.y-.95);o=U(o,vec2(max(min(bx2(c,vec2(.42,.07)),bx2(c-vec2(.42,0),vec2(.07,.20))),abs(p.z+.78)-.07),23.));}}
 {float K=1.28;vec3 h=(p-vec3(0,2.95,-.25))/K;if(length(h)<3.2){vec2 B=o;o=vec2(1e3,20.);float r=length(h.xy),an=atan(h.x,h.y);vec3 m=vec3(abs(h.x),h.yz);
 float mn=ell(h-vec3(0,-.10,-.05),vec3(1.85,1.95,.80));mn+=.085*sin(an*19.+1.8*sin(r*4.2))*smoothstep(.7,1.3,r);o=U(o,vec2(mn*.6,22.));
 for(int i=0;i<3;i++){float f=float(i),N=i==0?17.:i==1?21.:25.,w=6.28318/N,a=an+f*.11,q=mod(a+w*.5,w)-w*.5;vec2 l=r*vec2(cos(q),sin(q));float R=1.18+.34*f;vec3 e=vec3(l.x-R,l.y+.09*sin((l.x-R)*5.),h.z-.66+.34*f);e.xz=rot(-.60)*e.xz;o=U(o,vec2((ell(e,vec3(.56,.19,.24))+.018*sin(e.y*48.))*.6,i==1?21.:22.));}
 float d=ell(h-vec3(0,.22,.45),vec3(1.0,.98,.85));d=smin(d,ell(m-vec3(.52,-.12,.75),vec3(.46,.42,.48)),.2);d=smin(d,box(h-vec3(0,-.05,1.15),vec3(.20,.30,.42))-.16,.30);d=smin(d,ell(m-vec3(.27,-.36,1.42),vec3(.34,.27,.38)),.10);
 d=smin(d,cone(m,vec3(.14,.50,1.24),vec3(.74,.66,.86),.19,.12),.10);d=smin(d,ell(h-vec3(0,-1.02,1.02),vec3(.46,.22,.50)),.10);d=smax(d,-ell(h-vec3(0,-.76,1.35),vec3(.42,.21,.80)),.05);d=smax(d,-ell(m-vec3(.47,.36,1.20),vec3(.27,.17,.30)),.07);o=U(o,vec2(d*.8,20.));
 o=U(o,vec2(ell(m-vec3(.46,.30,1.02),vec3(.21,.10,.13)),22.));o=U(o,vec2(ell(h-vec3(0,-.07,1.74),vec3(.24,.13,.14)),23.));o=U(o,vec2(cone(m,vec3(.24,-.58,1.58),vec3(.22,-.86,1.60),.07,.012),20.));
 vec3 e=m-vec3(.98,1.02,.40);float er=max(ell(e,vec3(.34,.36,.20)),-ell(e-vec3(0,-.02,.17),vec3(.21,.23,.15)));o=U(o,vec2(er*.8,21.));o=U(B,vec2(o.x*K,o.y));}}
 {vec3 b=p-vec3(0,-1.55,1.5);float r=length(b.xz),u=clamp((b.y+1.1)/1.45,0.,1.),R=.55+1.75*pow(u,.55);float d=max(r-R+.05*abs(sin(atan(b.z,b.x)*12.))*step(b.y,.12),abs(b.y+.40)-.75);d=max(d,-ell(b-vec3(0,.45,0),vec3(2.05,.75,2.05)));o=U(o,vec2(d*.6,21.));
 o=U(o,vec2(length(vec2(r-2.22,b.y-.36))-.17,20.));o=U(o,vec2(min(cyl(b+vec3(0,1.18,0),.75,.14)-.05,cyl(b+vec3(0,1.42,0),1.1,.08)-.04),20.));
 for(int i=0;i<3;i++){float f=float(i),N=i==0?11.:i==1?7.:3.,w=6.28318/N,a=atan(b.z,b.x)+f*.6,q=mod(a+w*.5,w)-w*.5;vec3 c=vec3(r*cos(q)-(1.55-.62*f),b.y-.34-.20*f,r*sin(q));c.xy=rot(.45-.1*f)*c.xy;o=U(o,vec2(cyl(c,.50,.06)-.03,i==1?21.:20.));}}
 {float S=.82,fall=max(1.95-p.y,0.);vec3 c=p-vec3(0,0,1.45);c.z-=.22*sqrt(fall);float y=p.y+AN.x*S*7.,i=floor(y/S);c.y=y-(i+.5)*S;i=mod(i,7.);c.x-=.22*sin(i*2.6)*min(1.,fall);c.yz=rot(1.2+.5*sin(i*4.3))*c.yz;c.xy=rot(.6*sin(i*1.9))*c.xy;float g=max(p.y-2.0,-1.1-p.y);o=U(o,vec2(max(cyl(c,.38,.06)-.025,g)*.5,24.));o=U(o,vec2(max(max(sdN(vec2(c.x,-c.z)/.065)*.065,abs(c.y)-.11),g)*.5,23.));}
 return o;` },
  saxum: { size: [300, 300], V: [0.1, 0.06, 2.95], C: [0.34, 0.22, 40], L: () => [-0.8, 0.75, 0.7], AN: (t) => [t, 0, 0, 0], // the stone blocks of the mining demo, drawn once by art-tools/stones.js. t is the block's number, and below 0 it's the chain: five slim iron links, the same ones the hero draws (iron in engrave.js)
    map: `if(AN.x<0.){vec3 q=p-vec3(0,0,.4);float s=.315,a=q.x-2.*s*clamp(round(q.x/(2.*s)),-1.,1.),b=q.x-s-2.*s*clamp(round((q.x-s)/(2.*s)),-1.,0.);a=max(abs(a)-.08,0.);b=max(abs(b)-.08,0.);return vec2(min(length(vec2(length(vec2(a,q.y))-.125,q.z)),length(vec2(length(vec2(b,q.z))-.125,q.y)))-.046,25.);}
 vec3 h=vec3(1,1,.82);float d=rock(p,h,AN.x);vec2 o=vec2(d*.62,p.z<h.z-.09&&max(abs(p.x),abs(p.y))<.655&&p.z>.5?20.:22.);
 float pn=max(bx2(p.xy,vec2(.635))+.016*tri(p*6.),abs(p.z-h.z)-.15);o.x=max(o.x,-pn*.9);return o;` },
  ship: { size: [440, 180], V: [0, 1.9, 9.6], C: [0.32, 0.1, 40], AN: (t) => [t, 0, 0, 0], // the second number picks what hangs on its side: 0 shields, 1 a chain of blocks (navis, at the end of this file)
    map: `float T=AN.x*6.28318;vec2 o=vec2(1e3,0.);vec3 s=p-vec3(0,.10*sin(T)-.35,0);s.xy=rot(.025*cos(T))*s.xy;float X=s.x/7.2,ks=2.5*pow(abs(X),2.7);float wd=1.2*sqrt(max(.02,1.-X*X*.97)),y=s.y-ks,z=abs(s.z);
 float h=max(max(z-wd*smoothstep(-1.9+1.2*abs(X),-.1,y)-.04,abs(y+.62)-.80),abs(s.x)-7.0);h+=.03*smoothstep(.1,.0,abs(fract(y*2.6)-.5));o=U(o,vec2(h*.5,22.));
 o=U(o,vec2(max(max(abs(y-.16)-.09,z-wd-.12),abs(s.x)-7.0)*.5,20.));
 {float i=clamp(round(s.x/1.06),-5.,5.),x=i*1.06,k=2.5*pow(abs(x/7.2),2.7),w=1.2*sqrt(max(.02,1.-x*x/53.4));vec2 c=vec2(s.x-x,s.y-k-.22);
 if(AN.y>.5){c=rot(atan(sign(x)*.9375*pow(abs(x/7.2),1.7)))*c;vec3 q=vec3(c,z-w-.30);float d=box(q,vec3(.30,.30,.20))-.03+.022*tri(vec3(c*2.3+i*1.7,q.z*2.));
  d=max(d,-max(bx2(c,vec2(.22)),abs(q.z-.23)-.06));o=U(o,vec2(d*.7,max(abs(c.x),abs(c.y))<.24&&q.z>.1?20.:22.));
  vec2 g=floor(c/.11+2.),f=(fract(c/.11)-.5)*.11;if(max(abs(c.x),abs(c.y))<.22&&fract(sin(dot(g+i*7.3,vec2(41.3,289.1)))*4375.5)>.45)o=U(o,vec2(length(vec3(f,q.z-.17))-.038,23.));
  float ky=y-.22,kz=z-wd-.34,a=mod(s.x,.44)-.22,b=mod(s.x+.22,.44)-.22;a=max(abs(a)-.05,0.);b=max(abs(b)-.05,0.);
  o=U(o,vec2(max(min(length(vec2(length(vec2(a,ky))-.095,kz)),length(vec2(length(vec2(b,kz))-.095,ky)))-.04,abs(s.x)-5.3)*.7,25.));}
 else{float r=length(c);float d=max(r-.47,abs(z-w-.20+.20*r*r)-.06);o=U(o,vec2(d*.7,mod(i,2.)<.5?20.:21.));o=U(o,vec2(length(vec3(c,z-w-.22))-.13,23.));}}
 {vec3 n=vec3(s.xy,z);float d=cone(n,vec3(6.6,1.7,0),vec3(7.35,3.5,0),.46,.36);d=smin(d,cone(n,vec3(7.3,3.65,0),vec3(8.45,3.05,0),.40,.20),.22);o=U(o,vec2(d*.8,21.));o=U(o,vec2(cone(n,vec3(7.15,3.9,.17),vec3(7.10,4.4,.22),.12,.02),20.));o=U(o,vec2(length(n-vec3(7.62,3.66,.30))-.075,23.));
 vec2 m=s.xy-vec2(6.85,2.0);m=rot(-.40)*m;o=U(o,vec2(max(max(abs(m.x+.40+.05*sin(m.y*13.))-.16,abs(m.y-.95)-1.25),z-.11)*.7,22.));}
 for(int i=0;i<3;i++){float f=float(i);o=U(o,vec2(cone(s,vec3(-6.5,1.6,0),vec3(-7.7+f*.55,3.5+f*.38,0),.28,.10)*.9,i==1?20.:21.));}
 o=U(o,vec2(max(length(s.xz-vec2(0,0))-.10,abs(s.y-2.8)-3.2),21.));o=U(o,vec2(cone(s,vec3(-3.0,5.75,.15),vec3(3.0,5.75,.15),.09,.09),21.));
 {float v=clamp((s.y-3.75)/2.,-1.,1.),bl=.8*cos(v*1.4)*cos(s.x*.40)*(1.+.12*sin(T+s.y)),hw=2.75-.30*v;float sl=max(abs(s.z-.15-bl)-.05,max(abs(s.x)-hw,abs(s.y-3.75-.14*cos(s.x*1.1)*step(v,0.))-1.95));o=U(o,vec2(sl*.55,abs(abs(s.x)-2.2)<.22?21.:24.));
 o=U(o,vec2(max(sdN((s.xy-vec2(0,3.75))/.36)*.36,abs(s.z-.22-bl)-.07)*.55,23.));}
 {float i=clamp(round((s.x+.53)/1.06),-4.,5.);vec3 r=s-vec3(i*1.06-.53,-.12,0);r.z=abs(r.z)-1.1;float sw=.42*sin(T),lf=.16*cos(T);vec3 oe=vec3(sw*2.2-.5,-1.75+lf*1.6,1.6);o=U(o,vec2(cone(r,vec3(0),oe,.055,.055)*.8,20.));o=U(o,vec2(cone(r,oe*.78,oe*1.05,.12,.14)*.8,20.));}
 float wv=-1.62+.15*sin(p.x*1.3+T)+.09*sin(p.x*2.6-p.z*1.5+2.*T)+.06*sin(p.z*3.1+T);return U(o,vec2(max(p.y-wv,max(abs(p.z)-5.,abs(p.x)-19.))*.6,31.));` },
  gears: { size: [480, 186], V: [-0.5, 0, 8.5], C: [-0.18, 0.16, 40], AN: (t) => [t, 0, 0, 0],
    map: `vec2 o=vec2(1e3,0.);float a=AN.x*6.*6.28318;float g=1e3;
 vec3 q=p;q.xy=rot(-a/48.)*q.xy;o=U(o,vec2(gear(q,3.2,48.,8.,.22),21.));
 q=p-vec3(4.8*.97,1.15,0);q.xy=rot(a/24.+.13)*q.xy;o=U(o,vec2(gear(q,1.6,24.,4.,.22),20.));
 q=p-vec3(-5.35,.9,0);q.xy=rot(a/36.-.05)*q.xy;o=U(o,vec2(gear(q,2.3,36.,6.,.22),22.));
 q=p-vec3(7.35,-.45,0);q.xy=rot(-a/18.)*q.xy;o=U(o,vec2(gear(q,1.2,18.,3.,.22),22.));
 q=p-vec3(-8.45,-.4,0);q.xy=rot(-a/18.)*q.xy;o=U(o,vec2(gear(q,1.15,18.,3.,.22),20.));
 q=p-vec3(0,0,.62);float r=length(q.xy);o=U(o,vec2(max(r-1.35,abs(q.z)-.12)-.02,20.));o=U(o,vec2(max(sdN(q.xy/.23)*.23,abs(q.z-.14)-.07),23.));
 q=p-vec3(-5.35,.9,.5);q.xy=rot(a/36.)*q.xy;o=U(o,vec2(gear(q,1.0,18.,3.,.16),20.));o=U(o,vec2(max(length(p.xy-vec2(4.656,1.15))-.26,abs(p.z)-.5),22.));return o;` },
  dial: { size: [260, 236], V: [0, -1.75, 10.9], C: [0.4, 0.52, 40], AN: () => [0, 0, 0, 0], L: (t) => [Math.cos(t * tau) * 0.95, 0.72, Math.sin(t * tau) * 0.8 + 0.25],
    map: `vec2 o=vec2(cyl(p,3.4,.28)-.04,20.);o=U(o,vec2(max(cyl(p-vec3(0,.30,0),3.05,.05),2.85-length(p.xz)),21.));
 float a=atan(p.z,p.x),k=6.28318/12.,q=mod(a+k*.5,k)-k*.5;vec2 t=length(p.xz)*vec2(cos(q),sin(q));o=U(o,vec2(max(bx2(t-vec2(2.4,0),vec2(.30,.07)),abs(p.y-.31)-.04),23.));
 float gn=max(max(abs(p.z)-.10,p.y-.3-.72*(p.x+1.55)),max(p.x-1.15,-p.x-1.5));gn=max(gn,-max(length(p.xy-vec2(.55,.95))-.36,abs(p.z)-.3));o=U(o,vec2(max(gn,.2-p.y)*.75,22.));
 o=U(o,vec2(cyl(p-vec3(0,-.5,0),2.2,.22)-.05,21.));o=U(o,vec2(max(length(p.xz)-.95+.07*abs(sin(a*9.)),abs(p.y+2.2)-1.6)*.8,9.));o=U(o,vec2(box(p-vec3(0,-3.95,0),vec3(1.6,.2,1.6)),20.));return U(o,vec2(box(p-vec3(0,-4.4,0),vec3(2.1,.25,2.1)),21.));` },
  via: { size: [480, 112], V: [0, 1.22, 5.04], C: [0, 0.14, 40], AN: () => [0, 0, 0, 0], L: (t) => [1.15 * Math.cos(tau * t), 0.75, 0.95],
    text: [1140,135,["I","II","III","IV","V","VI"]], mark: `if(id!=27.||n.z<.2)return 0.;float i=clamp(round((p.x+9.)/3.6),0.,5.);float x=p.x-i*3.6+9.;return tx(vec2((i+.5+x/1.9)/6.,(p.y-.74)/1.25))*step(abs(x),.9);`,
    map: `float i=clamp(round((p.x+9.)/3.6),0.,5.);vec3 s=p-vec3(i*3.6-9.,0,0);float h=2.45;vec2 o=vec2(max(length(s.xz)-.92+.06*s.y*.4,max(-s.y,s.y-h))*.9-.02,27.);
 o=U(o,vec2(cyl(s-vec3(0,h,0),.98,.09)-.04,20.));o=U(o,vec2(ell(s-vec3(0,h+.08,0),vec3(.80,.34,.80)),21.));o=U(o,vec2(box(s-vec3(0,.16,0),vec3(1.14,.18,1.14)),20.));
 vec2 c=p.xz*vec2(.62,.8);c.x+=.5*mod(floor(c.y),2.);c.x+=.12*sin(floor(c.y)*5.);vec2 f=abs(fract(c)-.5);float g=smoothstep(.40,.48,max(f.x,f.y));return U(o,vec2((box(p-vec3(0,-.30,1.4),vec3(11.6,.28,3.2))+.07*g)*.8,g>.5?22.:21.));` },
  aqua: { size: [480, 196], V: [0, 4.35, 10.1], C: [-0.24, 0.13, 40], AN: (t) => [t, 0, 0, 0],
    map: `vec2 o=vec2(1e3,0.);float z=abs(p.z);
 {float x=mod(p.x+2.,4.)-2.;float op=max(abs(x)-1.45,-1.);float a1=p.y<2.5?abs(x)-1.45:length(vec2(x,p.y-2.5))-1.45;float w=max(max(z-.95,abs(p.y-2.2)-2.2),-a1);float jt=smoothstep(.05,.0,abs(fract(p.y*1.6)-.5)/1.6)*step(.1,a1);o=U(o,vec2((w+.03*jt)*.8,21.));
 float v=max(max(abs(a1-.16)-.13,z-1.04),2.45-p.y);o=U(o,vec2(v*.8,20.));o=U(o,vec2(box(vec3(abs(x)-2.,p.y-2.42,p.z),vec3(.62,.10,1.08)),20.));o=U(o,vec2(box(vec3(abs(x)-2.,p.y-.16,p.z),vec3(.75,.18,1.15)),20.));}
 o=U(o,vec2(box(p-vec3(0,4.5,0),vec3(16.,.15,1.2)),20.));
 {float x=mod(p.x+1.,2.)-1.;float a1=p.y<5.65?abs(x)-.62:length(vec2(x,p.y-5.65))-.62;o=U(o,vec2(max(max(z-.75,abs(p.y-5.65)-1.05),-a1)*.8,22.));o=U(o,vec2(max(max(abs(a1-.08)-.08,z-.82),5.6-p.y)*.8,20.));}
 {float dn=max(box(p-vec3(0,6.78,0),vec3(16.,.09,1.05)),.15-abs(fract(p.x*2.)-.5)*.6);o=U(o,vec2(min(dn,box(p-vec3(0,6.95,0),vec3(16.,.10,1.2))),20.));}
 vec3 c=p-vec3(0,7.05+.96,0);float s=4.*AN.x;c.x=mod(c.x-s+2.,4.)-2.;c.xy=rot(-AN.x*6.28318)*c.xy;float r=length(c.xy);o=U(o,vec2(max(r-.94,z-.22)-.02,20.));o=U(o,vec2(max(sdN(c.xy/.155)*.155,abs(z-.24)-.06),23.));
 o=U(o,vec2(box(p-vec3(0,-.22,.3),vec3(16.,.2,1.9)),21.));return o;` },
  libra: { size: [280, 236], V: [0, 3.75, 10.4], C: [0.12, 0.12, 40], AN: (t) => [0.15 * Math.sin(tau * t), 0, 0, 0],
    map: `vec2 o=vec2(column(p,5.2,.52),9.);o=U(o,vec2(box(p-vec3(0,-.16,0),vec3(1.3,.16,1.2)),20.));o=U(o,vec2(box(p-vec3(0,-.50,0),vec3(1.8,.18,1.6)),21.));
 vec3 b=p-vec3(0,6.75,0);o=U(o,vec2(cone(p,vec3(0,5.6,0),vec3(0,6.7,0),.24,.18),20.));float a=AN.x;vec3 q=b;q.xy=rot(a)*q.xy;float ax=abs(q.x);
 o=U(o,vec2(cone(vec3(ax,q.yz),vec3(0,0,0),vec3(4.2,0,0),.24,.11),21.));o=U(o,vec2(length(vec3(ax-4.25,q.yz))-.24,20.));
 o=U(o,vec2(max(length(q.xy)-.92,abs(q.z-.1)-.22)-.03,20.));o=U(o,vec2(max(sdN(q.xy/.155)*.155,abs(q.z-.34)-.07),23.));
 for(int i=0;i<2;i++){float s=i==0?-1.:1.;vec3 e=p-vec3(s*4.25*cos(a),6.75+s*4.25*sin(a)-3.7,0);
 if(length(e-vec3(0,1.7,0))-3.<o.x){vec3 f=vec3(abs(e.x),e.yz);o=U(o,vec2(min(cone(f,vec3(0,3.5,0),vec3(1.6,.05,0),.05,.05),cone(e,vec3(0,3.5,0),vec3(0,.05,1.5),.05,.05)),22.));
 float d=max(ell(e,vec3(1.75,.62,1.65)),e.y);o=U(o,vec2(d*.8,21.));o=U(o,vec2(length(vec2(length(e.xz)-1.70,e.y))-.11,20.));
 if(i==0){vec3 l=e-vec3(-.74,.82,.1);o=U(o,sc(lock(l/.56,0.,0.),.56));l=e-vec3(.74,.82,.1);o=U(o,sc(lock(l/.56,0.,1.),.56));}
 else{for(int k=0;k<4;k++){float h=float(k);o=U(o,vec2(cyl(e-vec3(.06*sin(h*2.4),.14+.25*h,.05*cos(h*3.)),.78,.09)-.025,k==1||k==3?24.:20.));}}}}
 return o;` },
  herm: { size: [200, 312], V: [0, -3.95, 13.7], C: [0, 0, 40], AN: (t) => [-0.75 + t * 1.5, 0, 0, 0],
    map: `vec3 h=p;h.xz=rot(AN.x)*h.xz;vec2 o=face(h);float ax=abs(p.x);
 o=U(o,vec2(max(length(p.xz)-.72,abs(p.y+1.6)-.6),21.));float w=1.28+.075*(p.y+2.);float d=box(p-vec3(0,-5.8,0),vec3(w,3.85,w*.8))-.05;d=min(d,ell(p-vec3(0,-1.95,0),vec3(1.5,.42,1.05)));o=U(o,vec2(d*.85,21.));
 o=U(o,vec2(box(vec3(ax,p.yz)-vec3(1.55,-2.75,0),vec3(.35,.22,.30))-.03,20.));
 o=U(o,vec2(max(sdN((p.xy-vec2(0,-4.6))/.20)*.20,abs(p.z-.90)-.06),23.));
 o=U(o,vec2(box(p-vec3(0,-9.7,0),vec3(1.5,.2,1.3)),20.));return U(o,vec2(box(p-vec3(0,-10.15,0),vec3(1.95,.26,1.7)),21.));` },
  sphinx: { size: [320, 288], V: [0.75, 4.85, 12.6], C: [-0.2, 0.06, 40], AN: (t) => [t * tau, 0.4 + 0.4 * Math.sin(tau * 3 * t), 0, 0],
    text: [900,110,["IV","II","III"]], mark: `return id==28.&&n.z>.5?tx(vec2((p.x+4.75)/4.7,(p.y-.28)/.80))*step(-4.75,p.x)*step(p.x,-.05):0.;`,
    map: `vec2 o=wheel(p-vec3(2.0,5.35,-1.9),AN.x);vec3 s=p-vec3(-2.45,1.45,.55);s.x=-s.x;o=U(o,sc(sphinx(s/.94,AN.y),.94));
 float cr=abs(p.x+1.35+.28*sin(p.y*5.)+.16*sin(p.y*13.)-.2*p.y)-.055;float d=box(p-vec3(-2.4,.66,.55),vec3(2.75,.62,1.35))-.02;d=max(d,-max(cr,1.1-p.z));o=U(o,vec2(d*.75,28.));
 o=U(o,vec2(box(p-vec3(-2.4,1.36,.55),vec3(2.92,.11,1.5))-.02,20.));o=U(o,vec2(box(p-vec3(2.0,.42,-1.9),vec3(2.6,.5,.95))-.02,21.));return U(o,vec2(box(p-vec3(.15,-.2,-.3),vec3(5.65,.2,2.5)),21.));` },
  machina: { size: [400, 300], V: [0, 3.75, 12.6], C: [0.3, 0.12, 40], AN: (t) => [t, 0, 0, 0], // a mining computer built like a temple, with fans between the columns
    map: `vec2 o=vec2(1e3,0.);o=U(o,vec2(box(p-vec3(0,-.2,0),vec3(6.3,.2,2.0)),20.));o=U(o,vec2(box(p-vec3(0,-.62,0),vec3(6.8,.22,2.5)),21.));
 {float i=clamp(round((p.x+5.2)/3.467),0.,3.);o=U(o,vec2(doric(p-vec3(i*3.467-5.2,0,.95),5.0,.50),9.));}
 {float i=clamp(round(p.x/3.467),-1.,1.),j=p.y<2.78?0.:1.;vec3 q=p-vec3(i*3.467,1.45+j*2.66,.1);float r=length(q.xy);
 o=U(o,vec2(max(box(q,vec3(1.28,1.28,.34))-.03,1.10-r)*.9,21.));o=U(o,vec2(length(vec2(r-1.12,q.z-.36))-.07,20.));
 float dir=mod(i+j+3.,2.)<.5?1.:-1.,k=6.28318/7.,a=dir*atan(q.y,q.x)+AN.x*6.28318*2.+r*.55,m=mod(a+k*.5,k)-k*.5,t=r*sin(m);
 o=U(o,vec2(max(max(abs(t)-.30*smoothstep(.0,.8,r)-.05,abs(q.z+.5*t)-.04),r-1.02)*.55,20.));o=U(o,vec2(max(r-.30,abs(q.z-.12)-.2)-.03,22.));}
 o=U(o,vec2(box(p-vec3(0,2.85,-.75),vec3(5.5,2.85,.3)),25.));
 o=U(o,vec2(box(p-vec3(0,5.98,.1),vec3(6.05,.22,1.55)),20.));{float x=abs(p.x-1.156*clamp(round(p.x/1.156),-5.,5.));float g=box(p-vec3(0,6.5,.1),vec3(5.9,.30,1.45));g=min(g,max(x-.26+.05*step(.5,fract(x*9.)),max(abs(p.y-6.5)-.28,abs(p.z-.1)-1.54)));o=U(o,vec2(g*.9,22.));}
 o=U(o,vec2(box(p-vec3(0,6.9,.1),vec3(6.3,.11,1.75)),20.));
 {float e=(p.y-7.0-1.9*(1.-abs(p.x)/6.2))*.956;float d=max(max(e,7.0-p.y),abs(p.z-.1)-1.6);d=max(d,-max(max(e+.26,7.18-p.y),1.38-p.z));o=U(o,vec2(d*.9,21.));o=U(o,vec2(max(sdN((p.xy-vec2(0,7.74))/.15)*.15,abs(p.z-1.42)-.16),23.));}
 return o;` },
  quantum: { size: [260, 400], V: [0, 0.62, 15.2], C: [0.2, 0.2, 40], AN: (t) => [t, 0, 0, 0], // a quantum computer carved as a round stone temple: its plates are the floors, widening down to stepped footings, under a ribbed dome
    map: `vec2 o=vec2(1e3,0.);vec3 w=p;w.xz=rot(AN.x*1.0472)*w.xz;float r=length(w.xz),A=atan(w.z,w.x);
 float i=clamp(round((5.2-p.y)/2.15),0.,4.),y=5.2-2.15*i,R=1.3+.55*i;
 o=U(o,vec2(cyl(p-vec3(0,y,0),R,.12)-.05,20.));{float k=6.28318/24.,m=mod(A+k*.5,k)-k*.5;o=U(o,vec2(length(vec3(r*cos(m)-R+.02,(p.y-y)*1.6,r*sin(m)))-.1,21.));}
 float j=clamp(floor((5.2-p.y)/2.15),0.,3.),c=5.2-2.15*(j+.5),N=1.3+.55*j,v=p.y-c;
 {float k=6.28318/6.,m=mod(A+k*.5,k)-k*.5;vec2 q=vec2(r*cos(m)-N*.84,r*sin(m));o=U(o,vec2(max(length(q)-.15,abs(v)-1.08)*.9,22.));o=U(o,vec2(max(length(q)-.25,abs(abs(v)-.86)-.1),20.));}
 {float k=6.28318/12.,m=mod(A+k,k)-k*.5;vec2 q=vec2(r*cos(m)-N*.56,r*sin(m));o=U(o,vec2(length(vec2(length(vec2(q.x,v))-.40,q.y))-.065,20.));o=U(o,vec2(max(length(q-vec2(-.05,0))-.05,abs(abs(v)-.72)-.34),21.));}
 {float h=mod(v+.17,.34)-.17;o=U(o,vec2(max(length(vec2(r-.34+.04*j,h))-.12,abs(v)-.95)*.9,24.));}
 {float st=1e3;for(int k=0;k<3;k++){float fk=float(k);st=min(st,cyl(p-vec3(0,-3.72-.3*fk,0),3.75+.2*fk,.15)-.03);}o=U(o,vec2(st+.012*tri(p*3.1),21.));}
 {vec3 q=p-vec3(0,5.32,0);float A2=atan(q.z,q.x),k=6.28318/16.,m=abs(mod(A2,k)-k*.5);float d=max(ell(q,vec3(1.22,1.05,1.22)),-q.y)-.02*smoothstep(.06,.0,m*length(q.xz));o=U(o,vec2(d,20.));}
 o=U(o,vec2(cyl(p-vec3(0,6.42,0),.3,.1)-.03,21.));o=U(o,vec2(length(p-vec3(0,6.74,0))-.22,20.));
 return vec2(o.x*.9,o.y);` },
};
// The ship again, carrying the blockchain: marble blocks hang where its shields were, joined by a chain
SHAPES.navis = { ...SHAPES.ship, AN: (t) => [t, 1, 0, 0] };
// The carved pieces of the homepage walkthrough (walk.py), drawn once into still pictures by art-tools/walk.js. AN.x picks the piece:
// 0 the frieze, a long slab with three panels cut at the payment's own proportions; 1 the lintel the signatures cover; 2 one field tile;
// 3 the lattice seal (ML-DSA); 4 the hash seal (SLH-DSA); 5 an ashlar block for the chain (AN.y picks its shape); 6 the iron links between blocks
SHAPES.walk = { size: [600, 300], V: [0, 0, 1.8], C: [0, 0.12, 40], L: () => [-0.62, 0.66, 0.85], AN: (t) => [t, 0, 0, 0],
  map: `float m=AN.x,w=.014*tri(p*4.3)+.007*tri(p*11.);
 if(m<1.5){float L=m<.5?19.:11.75,H=m<.5?.6:.62,a=m<.5?.15455:.26596,b=m<.5?.40511:.53191;
  float d=box(p,vec3(L,H,.3))-.035+w;float x1=-L+2.*L*a,x2=-L+2.*L*b,c=1e3;
  c=min(c,box(p-vec3((-L+x1)*.5,0,.3),vec3((x1+L)*.5-.16,H-.17,.09)));
  c=min(c,box(p-vec3((x1+x2)*.5,0,.3),vec3((x2-x1)*.5-.16,H-.17,.09)));
  c=min(c,box(p-vec3((x2+L)*.5,0,.3),vec3((L-x2)*.5-.16,H-.17,.09)));
  d=max(d,-(c-.012));return vec2(d*.8,c<.03?20.:21.);}
 if(m<2.5){float d=box(p,vec3(.9,.56,.26))-.06+w;float c=box(p-vec3(0,0,.27),vec3(.74,.40,.05));d=max(d,-c);return vec2(d*.8,c<.02?20.:21.);}
 if(m<4.5){float r=length(p.xy),e=r-1.+.025*tri(vec3(atan(p.y,p.x)*3.,0,0))+w;float d=max(e,abs(p.z)-.2)-.04;
  float rim=max(abs(r-.9)-.05,abs(p.z-.2)-.05)-.01;float g;
  if(m<3.5){vec2 u=vec2(p.x+.42*p.y,p.y)*2.6;vec2 f=abs(fract(u)-.5);g=min(f.x,f.y)/2.6-.022;}
  else{g=r<.12?.0:abs(fract(r*4.2)-.5)/4.2-.02;}
  d=max(d,-max(max(g,.13-p.z),r-.82));d=min(d,rim);return vec2(d*.75,g<.004&&r<.82&&p.z>.1?22.:21.);}
 if(m>5.5){vec3 q=p-vec3(0,0,.4);float s=.315,a=q.x-2.*s*clamp(round(q.x/(2.*s)),-1.,1.),b=q.x-s-2.*s*clamp(round((q.x-s)/(2.*s)),-1.,0.);a=max(abs(a)-.08,0.);b=max(abs(b)-.08,0.);return vec2(min(length(vec2(length(vec2(a,q.y))-.125,q.z)),length(vec2(length(vec2(b,q.z))-.125,q.y)))-.046,25.);}
 vec3 h=vec3(1,1,.82);float d=rock(p,h,AN.y);vec2 o=vec2(d*.62,p.z<h.z-.09&&max(abs(p.x),abs(p.y))<.655&&p.z>.5?20.:22.);
 float pn=max(bx2(p.xy,vec2(.635))+.016*tri(p*6.),abs(p.z-h.z)-.15);o.x=max(o.x,-pn*.9);return o;` };
// The columns of the road to mainnet, one per stage, drawn once into stills (e-pila-0/1/2). AN.x picks the order: 0 Doric, 1 Ionic, 2 Corinthian
SHAPES.pila = { size: [150, 236], V: [0, 2.45, 7.6], C: [0, 0.07, 40], AN: (t) => [t, 0, 0, 0],
  map: `float m=AN.x;vec2 o;if(m<.5)o=vec2(doric(p,4.6,.95),9.);else if(m<1.5){o=vec2(column(p,4.6,.86),9.);o=U(o,vec2(box(p-vec3(0,5.08,0),vec3(1.25,.12,1.25))-.02,20.));}else{o=vec2(corin(p,4.0,.86),9.);o=U(o,vec2(box(p-vec3(0,5.42,0),vec3(1.3,.12,1.3))-.02,20.));}
 o=U(o,vec2(box(p-vec3(0,-.15,0),vec3(1.55,.15,1.55)),20.));o=U(o,vec2(box(p-vec3(0,-.48,0),vec3(1.95,.18,1.95)),21.));return o;` };
// Why two kinds of maths: a temple wall with two round reliefs set between Doric columns. Left, a slanted lattice of raised points (ML-DSA);
// right, rings that split in two again and again (SLH-DSA). The light moves across the stone
SHAPES.murus = { size: [600, 200], V: [0, 4.3, 12.4], C: [0, 0.05, 160], AN: () => [0, 0, 0, 0], L: (t) => [0.95 * Math.cos(tau * t), 0.7, 0.9],
  map: `vec2 o;float w=.012*tri(p*3.1);
 {float cy=p.y/1.32,fy=(.5-abs(fract(cy)-.5))*1.32,cx=p.x/2.64+.5*mod(floor(cy),2.),fx=(.5-abs(fract(cx)-.5))*2.64;float j=min(fx,fy);
  float d=box(p-vec3(0,3.9,-.6),vec3(15.6,3.9,.6))+w;d=max(d,-(max(.05-j,-p.z-.05)));o=vec2(d,22.);}
 for(int s=0;s<2;s++){float sd=float(s)*2.-1.;vec3 q=p-vec3(sd*7.15,4.05,0);float r=length(q.xy);
  float d=max(r-2.95,abs(q.z-.12)-.2)-.04;d=max(d,-max(r-2.42,-(q.z-.22)));d=min(d,length(vec2(r-2.68,q.z-.32))-.13);
  if(s==0){mat2 B=mat2(.66,.22,-.22,.66),I=inverse(B);vec2 g=I*q.xy;float e=1e3;for(int a=0;a<2;a++)for(int b=0;b<2;b++){vec2 c=floor(g)+vec2(a,b),pc=B*c;if(length(pc)<2.05)e=min(e,length(vec3(q.xy-pc,(q.z-.2)*1.4))-.21);}d=min(d,e);}
  else{float A=atan(q.y,q.x)+3.14159,k=clamp(floor((r-.17)/.55),0.,3.),rc=.45+k*.55,n=pow(2.,k+1.),sg=6.28318/n,m=r*(sg*.5-abs(mod(A,sg)-sg*.5));
   float ring=max(abs(r-rc)-.17,abs(q.z-.24)-.12)-.03;ring=max(ring,.1-m);if(r<2.3)d=min(d,ring);}
  o=U(o,vec2(d,20.));}
 for(int c=0;c<3;c++){vec3 q=p-vec3(float(c-1)*14.3,0,.95);o=U(o,vec2(doric(q,7.25,.66),9.));}
 {float e=box(p-vec3(0,8.45,.45),vec3(16.,.42,1.05))+w;float tx=abs(mod(p.x+.6,1.2)-.6);e=max(e,-max(max(.07-abs(tx-.18),abs(p.y-8.45)-.3),-(p.z-1.42)));o=U(o,vec2(e,20.));}o=U(o,vec2(box(p-vec3(0,9.08,.55),vec3(16.4,.2,1.2)),20.));
 o=U(o,vec2(box(p-vec3(0,-.18,.55),vec3(16.2,.18,1.25)),20.));o=U(o,vec2(box(p-vec3(0,-.52,.65),vec3(16.6,.17,1.4)),21.));
 return o;` };
// Every node carries the whole chain: a colonnade where every column holds up one lintel carved with the chain of blocks, clamped together
SHAPES.stoa = { size: [440, 180], V: [0, 2.75, 11], C: [0.22, 0.12, 160], AN: () => [0, 0, 0, 0], L: (t) => [0.95 * Math.cos(tau * t), 0.7, 0.9],
  map: `vec2 o=vec2(1e3,0.);float w=.012*tri(p*3.1);
 float i=clamp(round(p.x/4.1),-2.,2.);vec3 q=p-vec3(i*4.1,0,0);
 o=U(o,vec2(doric(q,4.,.6),9.));
 {float d=box(p-vec3(0,5.2,0),vec3(10.5,.62,1.05))+w;o=U(o,vec2(d,22.));}
 {float c=clamp(round(p.x/1.36),-7.,7.);vec3 b=p-vec3(c*1.36,5.2,1.1);float d=box(b,vec3(.5,.36,.12))-.03+.012*tri(b*2.6+c*1.3);o=U(o,vec2(d,20.));
  if(c<7.)o=U(o,vec2(box(b-vec3(.68,0,.04),vec3(.2,.07,.06))-.015,23.));}
 o=U(o,vec2(box(p-vec3(0,5.98,.1),vec3(10.8,.16,1.25))+w,20.));o=U(o,vec2(box(p-vec3(0,6.24,.15),vec3(11.,.1,1.32))+w,21.));
 o=U(o,vec2(box(p-vec3(0,-.16,0),vec3(10.4,.16,1.35))+w,20.));o=U(o,vec2(box(p-vec3(0,-.48,.12),vec3(10.8,.16,1.55))+w,21.));o=U(o,vec2(box(p-vec3(0,-.8,.24),vec3(11.2,.16,1.75))+w,20.));
 return o;` };
// The quantum page's hero: an Antikythera-style mechanism carved in stone, set in the arched niche of a small temple front
SHAPES.fabrica = { size: [480, 264], V: [0, 5.3, 15.8], C: [0.18, 0.08, 160], AN: (t) => [t, 0, 0, 0], L: (t) => [0.9 * Math.cos(tau * t), 0.75, 0.9],
  map: `vec2 o=vec2(1e3,0.);float w=.012*tri(p*3.1);float a=AN.x*6.28318*2.;
 vec2 nq=p.xy-vec2(0,5.4);float niche=p.y<5.4?bx2(p.xy-vec2(0,3.),vec2(3.6,2.4)):length(nq)-3.6;
 {float cy=p.y/1.1,fy=(.5-abs(fract(cy)-.5))*1.1,cx=p.x/2.2+.5*mod(floor(cy),2.),fx=(.5-abs(fract(cx)-.5))*2.2;float j=min(fx,fy);
  float d=box(p-vec3(0,4.6,-.9),vec3(9.,4.6,.9))+w;d=max(d,-(max(.05-j,-p.z-.05)));d=max(d,-max(niche,-(p.z+1.5)));o=vec2(d,22.);}
 {float r=length(nq);o=U(o,vec2(max(max(abs(r-3.85)-.25,abs(p.z-.08)-.12),-(p.y-5.4)),20.));o=U(o,vec2(max(bx2(vec2(abs(p.x)-3.85,p.y-3.),vec2(.25,2.4)),abs(p.z-.08)-.12),20.));}
 vec3 q=p-vec3(0,5.4,-1.05);q.xy=rot(-a/40.)*q.xy;o=U(o,vec2(gear(q,2.55,40.,6.,.2),20.));
 {vec3 d=p-vec3(0,5.4,-.72);float r=length(d.xy),A=atan(d.y,d.x);float ring=max(abs(r-1.75)-.32,abs(d.z)-.06);float k=6.28318/12.,m=r*abs(mod(A+a/40.,k)-k*.5);ring=max(ring,-max(.04-m,-(d.z-.02)));
  o=U(o,vec2(ring-.01,21.));o=U(o,vec2(max(r-.95,abs(d.z)-.1)-.02,20.));o=U(o,vec2(max(sdN(d.xy/.16)*.16,abs(d.z-.12)-.05),23.));
  vec2 hp=rot(-a/40.*12.)*d.xy;o=U(o,vec2(max(bx2(hp-vec2(0,.95),vec2(.06,.9)),abs(d.z-.16)-.04),23.));}
 q=p-vec3(-2.3,2.1,-1.05);q.xy=rot(a/16.+.1)*q.xy;o=U(o,vec2(gear(q,1.05,16.,4.,.2),21.));
 q=p-vec3(2.35,2.25,-1.05);q.xy=rot(a/14.-.2)*q.xy;o=U(o,vec2(gear(q,.92,14.,3.,.2),20.));
 q=p-vec3(0,8.45,-1.05);q.xy=rot(a/10.)*q.xy;o=U(o,vec2(gear(q,.6,10.,3.,.18),21.));
 for(int c=0;c<2;c++){vec3 cq=p-vec3(float(c)*13.6-6.8,0,.55);o=U(o,vec2(doric(cq,8.2,.52),9.));}
 {float e=box(p-vec3(0,9.75,.35),vec3(8.6,.42,.95))+w;float tx=abs(mod(p.x+.5,1.)-.5);e=max(e,-max(max(.06-abs(tx-.16),abs(p.y-9.75)-.28),-(p.z-1.26)));o=U(o,vec2(e,20.));}
 o=U(o,vec2(box(p-vec3(0,10.32,.4),vec3(8.9,.15,1.05)),21.));
 {vec2 t=vec2(abs(p.x),p.y-10.47);float tri2=max(max(-t.y,t.y-2.-(-t.x*.23)),t.x-8.9);tri2=max(t.y+t.x*.23-2.,-t.y);float d=max(max(tri2,t.x-8.9),abs(p.z-.3)-.8);float inner=max(max(t.y+t.x*.23-1.65,.18-t.y),t.x-7.6);d=max(d,-max(inner,-(p.z-.85)));o=U(o,vec2(d+w,20.));}
 o=U(o,vec2(box(p-vec3(0,-.18,.4),vec3(9.4,.18,1.3))+w,20.));o=U(o,vec2(box(p-vec3(0,-.52,.55),vec3(9.8,.17,1.45))+w,21.));
 return o;` };
// Fons: a carved fountain in a colonnade. Water falls from the upper bowl in eight streams and rings spread in the basin
SHAPES.fons = { size: [480, 264], V: [0, 4.7, 16.4], C: [0.14, 0.08, 160], AN: (t) => [t, 0, 0, 0], L: (t) => [0.9 * Math.cos(tau * t), 0.8, 0.9],
  map: `vec2 o=vec2(1e3,0.);float w=.012*tri(p*3.1);float T=AN.x;
 {float cy=p.y/1.1,fy=(.5-abs(fract(cy)-.5))*1.1,cx=p.x/2.2+.5*mod(floor(cy),2.),fx=(.5-abs(fract(cx)-.5))*2.2;float j=min(fx,fy);
  float d=box(p-vec3(0,4.6,-1.4),vec3(10.,4.6,.6))+w;d=max(d,-(max(.05-j,-(p.z+.8)-.05)));o=vec2(d,22.);}
 {float i=clamp(round((abs(p.x)-5.6)/3.6),0.,1.);vec3 cq=vec3(abs(p.x)-(5.6+i*3.6),p.y,p.z-.3);o=U(o,vec2(doric(cq,8.2,.62),9.));}
 {float e=box(p-vec3(0,8.62,.3),vec3(9.8,.42,.95))+w;float tx=abs(mod(p.x+.5,1.)-.5);e=max(e,-max(max(.06-abs(tx-.16),abs(p.y-8.62)-.28),-(p.z-1.21)));o=U(o,vec2(e,20.));}
 o=U(o,vec2(box(p-vec3(0,9.2,.35),vec3(10.1,.16,1.07)),21.));o=U(o,vec2(box(p-vec3(0,9.52,.3),vec3(9.9,.16,.97))+w,20.));
 o=U(o,vec2(box(p-vec3(0,-.18,.9),vec3(10.4,.18,2.4))+w,20.));o=U(o,vec2(box(p-vec3(0,-.52,1.1),vec3(10.8,.17,2.6))+w,21.));
 vec3 f=(p-vec3(0,0,2.5))/1.4;float r=length(f.xz),A=atan(f.z,f.x);vec2 g=vec2(1e3,0.);
 {float b=cyl(f-vec3(0,.55,0),2.75,.55)-.04+w;b=max(b,-cyl(f-vec3(0,1.2,0),2.5,.5));g=U(g,vec2(b,20.));
  g=U(g,vec2(length(vec2(r-2.68,f.y-1.12))-.13,21.));g=U(g,vec2(length(vec2(r-2.8,f.y-.08))-.1,21.));}
 {float rip=.028*sin(r*7.-T*6.28318*3.)*smoothstep(2.45,1.2,r);g=U(g,vec2(max(abs(f.y-.9-rip)-.03,r-2.5)*.8,21.));}
 {vec3 n=f-vec3(0,.55,2.72);g=U(g,vec2(max(sdN(n.xy/.11)*.11,abs(n.z)-.08),23.));}
 {float fl=.025*abs(sin(A*8.));g=U(g,vec2(max(r-.3+fl,abs(f.y-2.05)-1.2)*.9,20.));g=U(g,vec2(cyl(f-vec3(0,.95,0),.5,.1)-.03,21.));}
 {vec3 q=f-vec3(0,3.45,0);float bw=ell(q,vec3(1.45,.42,1.45));bw=max(bw,q.y-.06);bw=max(bw,-ell(q-vec3(0,.12,0),vec3(1.28,.36,1.28)));g=U(g,vec2(bw*.85,20.));
  g=U(g,vec2(length(vec2(r-1.4,q.y-.04))-.07,21.));}
 g=U(g,vec2(ell(f-vec3(0,3.95,0),vec3(.2,.34,.2))+.015*sin(A*10.+f.y*30.),21.));
 {float k=6.28318/8.,m=r*abs(mod(A+.2,k)-k*.5);float sw=1.47+.05*(3.45-f.y);float th=.03+.014*sin(f.y*9.+T*6.28318*5.);float s=max(max(abs(r-sw)-th,m-th),max(f.y-3.42,.92-f.y));g=U(g,vec2(s*.8,21.));}
 {float s=max(length(f.xz)-.04-.012*sin(f.y*14.-T*6.28318*6.),max(f.y-4.7,4.25-f.y));g=U(g,vec2(s*.9,21.));}
 o=U(o,vec2(g.x*1.4,g.y));
 return o;` };
// Porta: the homepage walkthrough (lab, not yet used). A payment coin before a gate in a colonnade, with two carved locks on its doors:
// ML-DSA (a lattice) on the left, SLH-DSA (rings of hashes) on the right. AN.x runs over the six steps: 0 written, .2 first lock turns,
// .4 second lock turns, .6 both open, .8 one shuts again (a wrong bit), 1 the doors open and the coin goes through.
SHAPES.porta = { size: [480, 240], V: [0, 4.5, 12.9], C: [0.1, 0.06, 160], AN: (t) => [t, 0, 0, 0], L: () => [-0.7, 0.8, 0.85],
  map: `vec2 o=vec2(1e3,0.);float w=.012*tri(p*3.1);float s=AN.x*5.;
 float o1=smoothstep(2.55,3.,s),o2=o1*(1.-smoothstep(3.55,4.,s)*(1.-smoothstep(4.55,5.,s)));
 float sp1=smoothstep(.55,1.,s)*6.28318,sp2=smoothstep(1.55,2.,s)*6.28318,dop=smoothstep(4.5,5.,s)*1.25;
 {float cy=p.y/1.1,fy=(.5-abs(fract(cy)-.5))*1.1,cx=p.x/2.2+.5*mod(floor(cy),2.),fx=(.5-abs(fract(cx)-.5))*2.2;float j=min(fx,fy);
  float d=box(p-vec3(0,4.6,-1.6),vec3(10.,4.6,.5))+w;d=max(d,-box(p-vec3(0,3.7,-1.6),vec3(2.5,3.7,.9)));d=max(d,-(max(.05-j,-(p.z+1.1)-.05)));o=vec2(d,22.);}
 {float i=clamp(round((abs(p.x)-5.6)/3.6),0.,1.);vec3 cq=vec3(abs(p.x)-(5.6+i*3.6),p.y,p.z-.3);o=U(o,vec2(doric(cq,8.2,.62),9.));}
 {float e=box(p-vec3(0,8.62,.3),vec3(9.8,.42,.95))+w;float tx=abs(mod(p.x+.5,1.)-.5);e=max(e,-max(max(.06-abs(tx-.16),abs(p.y-8.62)-.28),-(p.z-1.21)));o=U(o,vec2(e,20.));}
 o=U(o,vec2(box(p-vec3(0,9.2,.35),vec3(10.1,.16,1.07)),21.));o=U(o,vec2(box(p-vec3(0,9.52,.3),vec3(9.9,.16,.97))+w,20.));
 o=U(o,vec2(box(p-vec3(0,-.18,.9),vec3(10.4,.18,2.6))+w,20.));o=U(o,vec2(box(p-vec3(0,-.52,1.1),vec3(10.8,.17,2.8))+w,21.));
 {vec3 g=vec3(abs(p.x)-2.95,p.y-3.95,p.z+1.1);o=U(o,vec2(box(g,vec3(.42,3.95,.62))+w,20.));
  o=U(o,vec2(box(p-vec3(0,7.95,-1.1),vec3(3.4,.32,.7))+w,21.));}
 for(int k=0;k<2;k++){float sg=k==0?-1.:1.;vec3 q=p-vec3(2.5*sg,0,-1.05);q.xz=rot(-dop*sg)*q.xz;q.x*=sg;
  vec3 dq=q-vec3(-1.25,3.75,0);float d=box(dq,vec3(1.23,3.72,.14));
  vec2 pg=abs(vec2(abs(dq.x)-.6,abs(dq.y-.0)-1.85));d+=.04*smoothstep(.06,.0,abs(max(pg.x-.42,pg.y-1.6)))*step(0.,dq.z);
  o=U(o,vec2(d,21.));
  vec3 lq=(dq-vec3(-.15,.45,.55))/.9;lq.x*=sg;lq.xy=rot(k==0?sp1:sp2)*lq.xy;vec2 L2=lock(lq,k==0?o1:o2,float(k));o=U(o,vec2(L2.x*.9,L2.y));}
 {float cx=mix(-6.6,0.,smoothstep(0.,1.,s)),cz=mix(3.2,-2.6,smoothstep(4.6,5.,s));vec3 c=(p-vec3(cx,2.1,cz))/.6;c.xy=rot(-(cx+6.6)/2.)*c.xy;vec2 C2=coin(c);o=U(o,vec2(C2.x*.6,C2.y));}
 return o;` };
// Arca: the wallet. A treasury doorway in a colonnade, the Nostra N on its frieze. Both doors stand open, each with its own
// padlock (a lattice lock for ML-DSA, a ring lock for SLH-DSA). Stacks of coins sit on the threshold and one coin turns before them.
// One loop: the coin makes a full turn, both lock dials turn once and both shackles lift and drop again.
SHAPES.arca = { size: [480, 240], V: [0, 4.5, 12.9], C: [0.1, 0.06, 160], AN: (t) => [t, 0, 0, 0], L: (t) => [0.9 * Math.cos(tau * t), 0.8, 0.9],
  map: `vec2 o=vec2(1e3,0.);float w=.012*tri(p*3.1);float T=AN.x,sp=T*6.28318,op=.5-.5*cos(sp);
 {float cy=p.y/1.1,fy=(.5-abs(fract(cy)-.5))*1.1,cx=p.x/2.2+.5*mod(floor(cy),2.),fx=(.5-abs(fract(cx)-.5))*2.2;float j=min(fx,fy);
  float d=box(p-vec3(0,4.6,-1.6),vec3(10.,4.6,.5))+w;d=max(d,-box(p-vec3(0,3.7,-1.6),vec3(2.5,3.7,.9)));d=max(d,-(max(.05-j,-(p.z+1.1)-.05)));o=vec2(d,22.);}
 o=U(o,vec2(box(p-vec3(0,3.7,-2.45),vec3(2.6,3.7,.1)),20.));
 {float i=clamp(round((abs(p.x)-5.6)/3.6),0.,1.);vec3 cq=vec3(abs(p.x)-(5.6+i*3.6),p.y,p.z-.3);o=U(o,vec2(doric(cq,8.2,.62),9.));}
 {float e=box(p-vec3(0,8.62,.3),vec3(9.8,.42,.95))+w;float tx=abs(mod(p.x+.5,1.)-.5);e=max(e,-max(max(.06-abs(tx-.16),abs(p.y-8.62)-.28),max(-(p.z-1.21),.9-abs(p.x))));o=U(o,vec2(e,20.));
  vec3 n=p-vec3(0,8.62,1.25);o=U(o,vec2(max(sdN(n.xy/.075)*.075,abs(n.z)-.06),23.));}
 o=U(o,vec2(box(p-vec3(0,9.2,.35),vec3(10.1,.16,1.07)),21.));o=U(o,vec2(box(p-vec3(0,9.52,.3),vec3(9.9,.16,.97))+w,20.));
 o=U(o,vec2(box(p-vec3(0,-.18,.9),vec3(10.4,.18,2.6))+w,20.));o=U(o,vec2(box(p-vec3(0,-.52,1.1),vec3(10.8,.17,2.8))+w,21.));
 {vec3 g=vec3(abs(p.x)-2.95,p.y-3.95,p.z+1.1);o=U(o,vec2(box(g,vec3(.42,3.95,.62))+w,20.));
  o=U(o,vec2(box(p-vec3(0,7.95,-1.1),vec3(3.4,.32,.7))+w,21.));}
 for(int k=0;k<2;k++){float sg=k==0?-1.:1.;vec3 q=p-vec3(2.5*sg,0,-.5);q.xz=rot(-1.15*sg)*q.xz;q.x*=sg;
  vec3 dq=q-vec3(-1.25,3.75,0);float d=box(dq,vec3(1.23,3.72,.14));
  vec2 pg=abs(vec2(abs(dq.x)-.6,abs(dq.y)-1.85));d+=.04*smoothstep(.06,.0,abs(max(pg.x-.42,pg.y-1.6)))*step(0.,dq.z);
  o=U(o,vec2(d,21.));
  vec3 lq=(dq-vec3(-.15,.45,.55))/.9;lq.x*=sg;lq.xy=rot(sp*sg)*lq.xy;vec2 L2=lock(lq,op,float(k));o=U(o,vec2(L2.x*.9,L2.y));}
 for(int k=0;k<2;k++){float x=float(k)*2.-1.,h=.95-.25*x;vec3 q=p-vec3(x*1.3,h,-1.1);float d=cyl(q,.62,h)-.02;
  d+=.025*smoothstep(.05,.0,abs(fract(q.y/.21)-.5)-.38)*step(.55,length(q.xz));o=U(o,vec2(d,mod(float(k),2.)==0.?20.:21.));}
 {vec3 c=(p-vec3(0,1.33,1.9))/.38;c.xz=rot(sp)*c.xz;vec2 C2=coin(c);o=U(o,vec2(C2.x*.38,C2.y));}
 return o;` };
// Tall versions for the homepage and product panels: the main object on its own, drawn large, so the picture is as tall as the text beside it
// Fons (tall): only the fountain. A stepped round plinth, the basin with the Nostra N, a fluted column, the upper bowl, eight falling streams and a jet
SHAPES.fonsT = { size: [400, 470], V: [0, 4.55, 10.4], C: [0.1, 0.1, 160], AN: (t) => [t, 0, 0, 0], L: (t) => [0.9 * Math.cos(tau * t), 0.8, 0.9],
  map: `vec2 o=vec2(1e3,0.);float w=.012*tri(p*3.1);float T=AN.x;vec3 f=p;float r=length(f.xz),A=atan(f.z,f.x);
 o=U(o,vec2(cyl(f-vec3(0,.2,0),3.35,.2)-.03+w,21.));o=U(o,vec2(cyl(f-vec3(0,.57,0),3.08,.17)-.03+w,20.));
 float B=.74;vec3 b=f-vec3(0,B,0);
 {float d=cyl(b-vec3(0,.6,0),2.78,.6)-.04+w;d+=.03*smoothstep(.2,.0,abs(fract(A*48./6.28318)-.5)-.3)*step(.25,b.y)*step(b.y,1.0)*step(2.6,r);d=max(d,-cyl(b-vec3(0,1.32,0),2.52,.56));o=U(o,vec2(d,20.));
  o=U(o,vec2(length(vec2(r-2.7,b.y-1.22))-.13,21.));o=U(o,vec2(length(vec2(r-2.84,b.y-.08))-.1,21.));}
 {float rip=.03*sin(r*7.-T*6.28318*3.)*smoothstep(2.45,1.0,r);o=U(o,vec2(max(abs(b.y-1.0-rip)-.03,r-2.52)*.8,21.));}
 {vec3 n=b-vec3(0,.6,2.76);o=U(o,vec2(max(sdN(n.xy/.13)*.13,abs(n.z)-.08),23.));}
 float Y=5.5,Y2=7.55;
 {float fl=.025*abs(sin(A*10.));float rr=.36-.05*smoothstep(B+1.,Y,f.y);o=U(o,vec2(max(r-rr+fl,max(B+.9-f.y,f.y-(Y-.12)))*.9,20.));o=U(o,vec2(cyl(f-vec3(0,B+1.08,0),.58,.12)-.03,21.));o=U(o,vec2(cyl(f-vec3(0,Y-.6,0),.46,.08)-.03,21.));o=U(o,vec2(ell(f-vec3(0,(B+Y)*.5+.3,0),vec3(.5,.3,.5)),21.));}
 {vec3 q=f-vec3(0,Y,0);float bw=ell(q,vec3(1.65,.46,1.65));bw=max(bw,q.y-.06);bw=max(bw,-ell(q-vec3(0,.12,0),vec3(1.48,.39,1.48)));o=U(o,vec2(bw*.85,20.));o=U(o,vec2(length(vec2(r-1.6,q.y-.04))-.075,21.));}
 {float fl=.02*abs(sin(A*8.));o=U(o,vec2(max(r-.22+fl,max(Y-f.y,f.y-(Y2-.08)))*.9,20.));o=U(o,vec2(ell(f-vec3(0,(Y+Y2)*.5,0),vec3(.36,.22,.36)),21.));}
 {vec3 q=f-vec3(0,Y2,0);float bw=ell(q,vec3(.95,.3,.95));bw=max(bw,q.y-.05);bw=max(bw,-ell(q-vec3(0,.08,0),vec3(.84,.25,.84)));o=U(o,vec2(bw*.85,20.));o=U(o,vec2(length(vec2(r-.92,q.y-.03))-.05,21.));}
 o=U(o,vec2(ell(f-vec3(0,Y2+.36,0),vec3(.15,.25,.15))+.012*sin(A*10.+f.y*30.),21.));
 {float k=6.28318/8.,m=r*abs(mod(A+.2,k)-k*.5);float dy=max(Y-f.y,0.),sw=1.66+.42*sqrt(dy);float th=.024+.01*sin(f.y*9.+T*6.28318*5.);float s=max(max(abs(r-sw)-th,m-th),max(f.y-(Y-.03),B+1.02-f.y));o=U(o,vec2(s*.8,21.));}
 {float k=6.28318/6.,m=r*abs(mod(A,k)-k*.5);float dy=max(Y2-f.y,0.),sw=.96+.3*sqrt(dy);float th=.02+.008*sin(f.y*11.+T*6.28318*5.);float s=max(max(abs(r-sw)-th,m-th),max(f.y-(Y2-.02),Y+.06-f.y));o=U(o,vec2(s*.8,21.));}
 {float s=max(length(f.xz)-.04-.01*sin(f.y*14.-T*6.28318*6.),max(f.y-(Y2+1.25),Y2+.6-f.y));o=U(o,vec2(s*.9,21.));}
 return o;` };
// Onus commune (tall): a node's shrine. Two Doric columns on a stepped base carry a lintel carved with the chain of blocks and a pediment
// with the Nostra N. Between them stands a cabinet of scrolls: every node keeps its own copy of every block
SHAPES.stoaT = { size: [400, 450], V: [0, 5.15, 12.2], C: [0.2, 0.1, 160], AN: () => [0, 0, 0, 0], L: (t) => [0.95 * Math.cos(tau * t), 0.7, 0.9],
  map: `vec2 o=vec2(1e3,0.);float w=.012*tri(p*3.1);
 o=U(o,vec2(box(p-vec3(0,.12,.2),vec3(5.0,.12,2.0))+w,21.));o=U(o,vec2(box(p-vec3(0,.37,.1),vec3(4.7,.13,1.8))+w,20.));o=U(o,vec2(box(p-vec3(0,.62,0),vec3(4.4,.13,1.6))+w,21.));
 {vec3 q=vec3(abs(p.x)-3.35,p.y-.75,p.z);o=U(o,vec2(doric(q,6.45,.56),9.));}
 {float cy=p.y-.75;vec3 c=p-vec3(0,3.6,-.55);float d=box(c,vec3(2.2,2.85,.62))+w;d=max(d,-box(c-vec3(0,0,.45),vec3(1.98,2.62,.6)));o=U(o,vec2(d,22.));
  float k=clamp(floor((p.y-.96)/1.06),0.,4.);float sy=.96+k*1.06;o=U(o,vec2(box(p-vec3(0,sy,-.4),vec3(2.0,.06,.5)),21.));
  vec3 s=p-vec3(0,sy+.31,-.35);float i=clamp(round(s.x/.57),-3.,3.);s.x-=i*.57;float sc=max(length(s.xy)-.25,abs(s.z)-.42);float ring=abs(length(s.xy)-.13)-.025;sc=max(sc,-max(ring,-(s.z-.38)));
  o=U(o,vec2(sc,mod(i+k,3.)==0.?24.:20.));
  vec3 t=s-vec3(.29,.16,.0);o=U(o,vec2(max(length(t.xy)-.13,abs(t.z)-.38),21.));}
 {float d=box(p-vec3(0,7.85,.05),vec3(4.35,.45,1.1))+w;o=U(o,vec2(d,22.));
  float c=clamp(round(p.x/.98),-3.,3.);vec3 b=p-vec3(c*.98,7.85,1.16);o=U(o,vec2(box(b,vec3(.36,.27,.1))-.03+.012*tri(b*2.6+c*1.3),20.));
  if(c<3.)o=U(o,vec2(box(b-vec3(.49,0,.04),vec3(.14,.06,.06))-.015,23.));}
 o=U(o,vec2(box(p-vec3(0,8.42,.1),vec3(4.6,.13,1.25))+w,20.));o=U(o,vec2(box(p-vec3(0,8.63,.15),vec3(4.75,.09,1.3))+w,21.));
 {vec2 t=vec2(abs(p.x),p.y-8.72);float tri2=max(t.y+t.x*.33-1.55,-t.y);float d=max(max(tri2,t.x-4.7),abs(p.z-.15)-1.2);float inner=max(max(t.y+t.x*.33-1.25,.16-t.y),t.x-3.9);d=max(d,-max(inner,-(p.z-1.25)));o=U(o,vec2(d+w,20.));
  vec3 n=p-vec3(0,9.2,1.2);o=U(o,vec2(max(sdN(n.xy/.075)*.075,abs(n.z)-.08),23.));}
 return o;` };
// Arca (tall): an arched treasury door between two Doric columns, the Nostra N on the frieze. Both doors stand open, each with a large
// padlock (lattice for ML-DSA, rings for SLH-DSA). Coins spill over the threshold in stacks and one coin turns before them
SHAPES.arcaT = { size: [400, 470], V: [0, 6.0, 15.4], C: [0.1, 0.06, 160], AN: (t) => [t, 0, 0, 0], L: (t) => [0.9 * Math.cos(tau * t), 0.8, 0.9],
  map: `vec2 o=vec2(1e3,0.);float w=.012*tri(p*3.1);float T=AN.x,sp=T*6.28318,op=.5-.5*cos(sp);
 vec2 aq=p.xy-vec2(0,8.);float hole=p.y<8.?abs(p.x)-2.5:length(aq)-2.5;
 {float cy=p.y/1.1,fy=(.5-abs(fract(cy)-.5))*1.1,cx=p.x/2.2+.5*mod(floor(cy),2.),fx=(.5-abs(fract(cx)-.5))*2.2;float j=min(fx,fy);
  float d=box(p-vec3(0,5.6,-1.6),vec3(5.7,5.6,.5))+w;d=max(d,-max(hole,abs(p.z+1.6)-.9));d=max(d,-(max(.05-j,-(p.z+1.1)-.05)));o=vec2(d,22.);}
 o=U(o,vec2(max(box(p-vec3(0,5.5,-2.45),vec3(2.6,5.5,.1)),hole-.1),20.));
 {float r=length(aq);float ar=max(max(abs(r-2.72)-.24,abs(p.z+1.0)-.2),-aq.y);o=U(o,vec2(ar-.02,20.));float ks=max(max(bx2(aq-vec2(0,2.72),vec2(.34+.08*(aq.y-2.72),.4)),abs(p.z+.95)-.28),0.);o=U(o,vec2(ks-.02,21.));
  vec3 g=vec3(abs(p.x)-2.95,p.y-4.,p.z+1.1);o=U(o,vec2(box(g,vec3(.42,4.,.62))+w,20.));}
 {vec3 q=vec3(abs(p.x)-4.55,p.y,p.z-.25);o=U(o,vec2(doric(q,10.35,.66),9.));}
 {float e=box(p-vec3(0,11.48,.25),vec3(5.75,.42,1.0))+w;float tx=abs(mod(p.x+.5,1.)-.5);e=max(e,-max(max(.06-abs(tx-.16),abs(p.y-11.48)-.28),max(-(p.z-1.21),.9-abs(p.x))));o=U(o,vec2(e,20.));
  vec3 n=p-vec3(0,11.48,1.25);o=U(o,vec2(max(sdN(n.xy/.075)*.075,abs(n.z)-.06),23.));}
 o=U(o,vec2(box(p-vec3(0,12.05,.3),vec3(6.0,.16,1.1)),21.));o=U(o,vec2(box(p-vec3(0,12.36,.25),vec3(5.85,.15,1.0))+w,20.));
 o=U(o,vec2(box(p-vec3(0,-.18,.9),vec3(6.2,.18,2.8))+w,20.));o=U(o,vec2(box(p-vec3(0,-.52,1.1),vec3(6.6,.17,3.0))+w,21.));
 for(int k=0;k<2;k++){float sg=k==0?-1.:1.;vec3 q=p-vec3(2.5*sg,0,-.5);q.xz=rot(-1.1*sg)*q.xz;q.x*=sg;
  vec3 dq=q-vec3(-1.25,4.,0);float d=box(dq,vec3(1.23,3.97,.14));
  vec2 pg=abs(vec2(abs(dq.x)-.6,abs(dq.y)-2.));d+=.04*smoothstep(.06,.0,abs(max(pg.x-.42,pg.y-1.75)))*step(0.,dq.z);
  o=U(o,vec2(d,21.));
  vec3 lq=(dq-vec3(-.1,.3,.62))/1.25;lq.x*=sg;lq.xy=rot(sp*sg)*lq.xy;vec2 L2=lock(lq,op,float(k));o=U(o,vec2(L2.x*1.25,L2.y));}
 for(int k=0;k<5;k++){float x=float(k)-2.,h=.38+.26*mod(float(k)*3.,5.);vec3 q=p-vec3(x*1.42,h,.9+.6*mod(float(k),2.));float d=cyl(q,.66,h)-.02;
  d+=.025*smoothstep(.05,.0,abs(fract(q.y/.2)-.5)-.38)*step(.58,length(q.xz));o=U(o,vec2(d,mod(float(k),2.)==0.?20.:21.));}
 for(int k=0;k<4;k++){float x=float(k)*2.1-3.15;vec3 q=p-vec3(x,.07,3.1+.4*mod(float(k),2.));q.xy=rot(.1*(float(k)-1.5))*q.xy;o=U(o,vec2(cyl(q,.62,.07)-.02,mod(float(k),2.)==0.?21.:20.));}
 {vec3 c=(p-vec3(0,2.15,3.0))/.64;c.xz=rot(sp)*c.xz;vec2 C2=coin(c);o=U(o,vec2(C2.x*.64,C2.y));}
 return o;` };
// Shor (quantum page): a padlock split open down a jagged crack, its shackle sprung, and its key exposed, rising out of the break
SHAPES.shorQ = { size: [380, 360], V: [0, 0.2, 7.3], C: [0.36, 0.14, 40], AN: (t) => [t, 0, 0, 0], L: () => [-0.7, 0.8, 0.75],
  map: `vec2 o=vec2(1e3,0.);float T=AN.x*6.28318,sp=.30+.08*sin(T),k=1.7;
 {vec3 q=p+vec3(sp,.0,0);q.xy=rot(-.07-.03*sin(T))*(q.xy+vec2(0,2.))-vec2(0,2.);vec3 a=q/k;float cx=.10*sin(a.y*9.)+.05*sin(a.y*23.)-.05;vec2 L=lock(a,.75+.15*sin(T),0.);o=U(o,vec2(max(L.x,a.y<.37?a.x-cx:-1e3)*k,L.y));}
 {vec3 q=p-vec3(sp,0,0);q.xy=rot(.07+.03*sin(T))*(q.xy+vec2(0,2.))-vec2(0,2.);vec3 a=q/k;float cx=.10*sin(a.y*9.)+.05*sin(a.y*23.)-.05;vec2 L=lock(a,0.,0.);o=U(o,vec2(max(max(L.x,cx-a.x),a.y-.37)*k,L.y));}
 {vec3 q=p-vec3(.15,.55+.22*sin(T),1.35);q.xy=rot(.42)*q.xy;q.xz=rot(.45+.10*sin(T))*q.xz;float ks=.4;vec2 K=keyy(q/ks);o=U(o,vec2(K.x*ks,K.y==21.?22.:K.y));}
 o=U(o,vec2(box(p-vec3(0,-2.42,.2),vec3(2.7,.22,1.4))-.04,21.));o=U(o,vec2(box(p-vec3(0,-2.78,.2),vec3(2.95,.14,1.6)),20.));
 return o;` },
// Grover (quantum page): a square stone maze, nearly all of it unsolved, with a short ink path cut in from one corner and a
// magnifier drifting over it, still searching
SHAPES.groverQ = { size: [380, 360], V: [0, 0.1, 8.7], C: [-0.42, 0.62, 40], AN: (t) => [t, 0, 0, 0], L: () => [-0.35, 1.0, 0.75],
  map: `vec2 o=vec2(1e3,0.);float T=AN.x*6.28318,g=.7,W=4.2;
 o=U(o,vec2(box(p-vec3(0,-.32,0),vec3(W+.25,.32,W+.25))-.03,21.));
 {float bnd=max(abs(p.x)-W,abs(p.z)-W);float yb=abs(p.y-.16)-.16;
  float vx=round(p.x/g),hz=round(p.z/g);vec2 ev=vec2(vx,floor(p.z/g)),eh=vec2(floor(p.x/g),hz);
  float hv=fract(sin(dot(ev,vec2(12.9898,78.233)))*43758.5),hh=fract(sin(dot(eh,vec2(39.346,11.135)))*43758.5);
  float dv=hv>.42||abs(vx)>5.5?abs(p.x-vx*g)-.07:1e3,dh=hh>.42||abs(hz)>5.5?abs(p.z-hz*g)-.07:1e3;
  float w=max(max(min(dv,dh),yb),bnd-.07);o=U(o,vec2(w*.5,20.));}
 {vec2 q=p.xz;float d=1e3;vec2 P[6]=vec2[](vec2(-4.2,-3.85),vec2(-2.45,-3.85),vec2(-2.45,-2.45),vec2(-1.05,-2.45),vec2(-1.05,-1.05),vec2(-.35,-1.05));
  for(int i=0;i<5;i++){vec2 a=P[i],b=P[i+1],ba=b-a;float h=clamp(dot(q-a,ba)/dot(ba,ba),0.,1.);d=min(d,length(q-a-ba*h));}
  o=U(o,vec2(max(d-.13,abs(p.y-.03)-.03),23.));}
 {vec3 c=p-vec3(-.3+1.2*cos(T),2.0+.12*sin(2.*T),-.6+.8*sin(T));c.yz=rot(.42)*c.yz;float r=length(c.xz);
  float ring=length(vec2(r-1.6,c.y))-.19;o=U(o,vec2(ring,20.));o=U(o,vec2(max(abs(length(vec2(r-1.6,c.y))-.26)-.035,-c.y),22.));
  vec3 h=c-vec3(1.6*.7071,0,1.6*.7071);h.xz=rot(-.785)*h.xz;o=U(o,vec2(max(length(h.yz)-.2,abs(h.x-1.15)-1.15),22.));o=U(o,vec2(max(length(h.yz)-.26,abs(h.x-.12)-.14),20.));}
 return o;` },
// Pons (tall): one high stone arch seen close, coins rolling along its parapet, the river running out under the bottom edge
SHAPES.pontT = { size: [400, 520], V: [0, 4.3, 13.4], C: [-0.30, 0.19, 40], AN: (t) => [t, 0, 0, 0],
  map: `vec2 o=vec2(1e3,0.);float z=abs(p.z),T=AN.x*6.28318;float R0=3.0,sy=3.2;vec2 a=vec2(p.x,p.y-sy);float ra=length(a);
 float op=p.y<sy?abs(p.x)-R0:ra-R0;
 {float jt=smoothstep(.05,0.,abs(fract(p.y/.62)-.5)*.62-.27)*step(.1,op);float bk=smoothstep(.04,0.,abs(fract(p.x/1.3+.5*step(.5,fract(p.y/1.24)))-.5)*1.3-.6)*step(.1,op);
  float wl=max(max(box(p-vec3(0,3.6,0),vec3(9.,4.25,1.)),-op),-p.y-1.5);o=U(o,vec2((wl+.035*max(jt,bk*step(z,1.02)))*.8,21.));}
 {float an=atan(a.y,a.x),sg=abs(fract(an*15./3.14159)-.5);float ring=max(max(abs(ra-R0-.42)-.42,z-1.12),sy-p.y);o=U(o,vec2((ring+.04*smoothstep(.06,0.,sg))*.8,20.));}
 o=U(o,vec2(box(p-vec3(0,sy+R0+.5,0),vec3(.42,.62,1.2)),22.));
 {vec3 q=vec3(abs(p.x)-R0-.5,p.y-.6,p.z);o=U(o,vec2(max(max(box(q,vec3(.62,1.6,2.1)),(z-1.3)*.7+abs(q.x)*.7-.43),-op-.6)*.9,20.));o=U(o,vec2(max(box(q-vec3(0,1.68,0),vec3(.7,.08,2.2)),(z-1.3)*.7+abs(q.x)*.7-.5),20.));}
 o=U(o,vec2(box(p-vec3(0,7.95,0),vec3(9.2,.17,1.25)),20.));
 {float rl=box(p-vec3(0,8.55,0),vec3(9.,.45,.85));float pn=box(vec3(mod(p.x+.9,1.8)-.9,p.y-8.55,p.z-.85),vec3(.5,.24,.08));o=U(o,vec2(max(rl,-pn),21.));}
 o=U(o,vec2(box(p-vec3(0,9.06,0),vec3(9.1,.09,1.)),20.));
 vec3 c=p-vec3(0,9.15+.8,0);float s=3.6*AN.x;c.x=mod(c.x-s+1.8,3.6)-1.8;c.xy=rot(-AN.x*6.28318*.72)*c.xy;float r=length(c.xy);o=U(o,vec2(max(r-.72,z-.2)-.02,20.));o=U(o,vec2(max(sdN(c.xy/.12)*.12,abs(z-.22)-.05),23.));
 float wv=.07*sin(p.x*1.6-T)+.05*sin(p.x*3.1-p.z*1.7+2.*T)+.04*sin(p.z*2.3+T);return U(o,vec2(max(p.y-wv,max(abs(p.z)-22.,abs(p.x)-20.))*.6,31.));` },
// Transitus (tall): two tiers of an aqueduct, one bay wide with half bays at the sides, coins rolling along the water channel on top
SHAPES.aquaT = { size: [400, 460], V: [0, 5.55, 13.4], C: [-0.32, 0.12, 40], AN: (t) => [t, 0, 0, 0],
  map: `vec2 o=vec2(1e3,0.);float z=abs(p.z);float wx=5.6;
 {float x=mod(p.x+2.4,4.8)-2.4;float a1=p.y<3.6?abs(x)-1.7:length(vec2(x,p.y-3.6))-1.7;float wl=max(max(max(z-1.05,abs(p.y-2.75)-2.75),-a1),abs(p.x)-wx);float jt=smoothstep(.05,.0,abs(fract(p.y*1.6)-.5)/1.6)*step(.1,a1);o=U(o,vec2((wl+.03*jt)*.8,21.));
  float v=max(max(max(abs(a1-.18)-.15,z-1.14),3.55-p.y),abs(p.x)-wx);o=U(o,vec2(v*.8,20.));o=U(o,vec2(max(box(vec3(abs(x)-2.4,p.y-3.5,p.z),vec3(.72,.11,1.18)),abs(p.x)-wx),20.));o=U(o,vec2(max(box(vec3(abs(x)-2.4,p.y-.18,p.z),vec3(.85,.2,1.25)),abs(p.x)-wx-.2),20.));}
 o=U(o,vec2(box(p-vec3(0,5.65,0),vec3(wx+.2,.17,1.25)),20.));
 {float x=mod(p.x+1.2,2.4)-1.2;float a1=p.y<7.3?abs(x)-.78:length(vec2(x,p.y-7.3))-.78;o=U(o,vec2(max(max(max(z-.85,abs(p.y-7.25)-1.45),-a1),abs(p.x)-wx)*.8,22.));o=U(o,vec2(max(max(max(abs(a1-.09)-.09,z-.92),7.25-p.y),abs(p.x)-wx)*.8,20.));}
 {float dn=max(box(p-vec3(0,8.82,0),vec3(wx+.1,.1,1.12)),.15-abs(fract(p.x*2.)-.5)*.6);o=U(o,vec2(min(dn,box(p-vec3(0,9.02,0),vec3(wx+.2,.11,1.25))),20.));}
 vec3 c=p-vec3(0,9.13+1.05,0);float s=4.8*AN.x;c.x=mod(c.x-s+2.4,4.8)-2.4;c.xy=rot(-AN.x*6.28318*1.2)*c.xy;float r=length(c.xy);o=U(o,vec2(max(r-1.03,z-.24)-.02,20.));o=U(o,vec2(max(sdN(c.xy/.17)*.17,abs(z-.26)-.06),23.));
 o=U(o,vec2(box(p-vec3(0,-.22,.3),vec3(wx+.6,.2,2.0)),21.));return o;` };
