// SDF sculptor -> surface nets mesh with baked AO + edge wear.  build: g++ -O3 -fopenmp
#include <cstdio>
#include <cmath>
#include <vector>
#include <functional>
#include <algorithm>
#include <string>
#include <cstdint>
#include <cstring>
using namespace std;
struct V{float x,y,z;V(float a=0,float b=0,float c=0):x(a),y(b),z(c){}V operator+(V o)const{return{x+o.x,y+o.y,z+o.z};}V operator-(V o)const{return{x-o.x,y-o.y,z-o.z};}V operator*(float k)const{return{x*k,y*k,z*k};}};
float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}float len(V a){return sqrtf(dot(a,a));}V nrm(V a){float l=len(a)+1e-9f;return a*(1/l);}V mix(V a,V b,float t){return a+(b-a)*t;}
float cl(float x,float a=0,float b=1){return x<a?a:x>b?b:x;}float mx(float a,float b,float t){return a+(b-a)*t;}float ss(float a,float b,float x){x=cl((x-a)/(b-a));return x*x*(3-2*x);}
float smin(float a,float b,float k){float h=max(k-fabsf(a-b),0.f)/k;return min(a,b)-h*h*k*.25f;}float smax(float a,float b,float k){return -smin(-a,-b,k);}
float cap(V p,V a,V b,float r0,float r1){V q=p-a,d=b-a;float h=cl(dot(q,d)/dot(d,d));return len(q-d*h)-mx(r0,r1,h);}
float rbox(V p,V c,V h,float r){V q{fabsf(p.x-c.x)-h.x+r,fabsf(p.y-c.y)-h.y+r,fabsf(p.z-c.z)-h.z+r};return len({max(q.x,0.f),max(q.y,0.f),max(q.z,0.f)})+min(max(q.x,max(q.y,q.z)),0.f)-r;}
float cyl(V p,V c,int ax,float R,float h,float r){V q=p-c;float a=ax==0?q.x:ax==1?q.y:q.z;float rr=ax==0?hypotf(q.y,q.z):ax==1?hypotf(q.x,q.z):hypotf(q.x,q.y);float dx=rr-R+r,dy=fabsf(a)-h+r;return hypotf(max(dx,0.f),max(dy,0.f))+min(max(dx,dy),0.f)-r;}
float tor(V p,V c,int ax,float R,float r){V q=p-c;float a=ax==0?q.x:ax==1?q.y:q.z;float rr=ax==0?hypotf(q.y,q.z):ax==1?hypotf(q.x,q.z):hypotf(q.x,q.y);return hypotf(rr-R,a)-r;}
float hs(int x,int y,int z){unsigned h=x*374761393u+y*668265263u+z*1440662683u;h=(h^(h>>13))*1274126177u;h^=h>>16;return(h&0xffff)/65535.f;}
float vn(V p){int a=floorf(p.x),b=floorf(p.y),c=floorf(p.z);float u=p.x-a,v=p.y-b,w=p.z-c;u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w);float r=0;for(int i=0;i<8;i++){int X=i&1,Y=i>>1&1,Z=i>>2;r+=hs(a+X,b+Y,c+Z)*(X?u:1-u)*(Y?v:1-v)*(Z?w:1-w);}return r;}
float fbm(V p){return vn(p)*.55f+vn(p*2.1f+V(7,3,1))*.3f+vn(p*4.3f)*.15f;}
struct M{V col;float metal,rough;};
struct S{float d;int m;};
void add(S&s,float d,int m){if(d<s.d){s.d=d;s.m=m;}}
// material table (linear-ish sRGB 0..1)
M MT[]={{{.205,.170,.135},0,.70},{{.250,.245,.195},0,.93},{{.060,.058,.054},0,.60},{{.10,.095,.08},0,.85},{{.205,.205,.160},.35,.55},{{.050,.050,.048},0,.70},{{.42,.40,.36},.9,.36},{{.46,.07,.045},.1,.45},{{.30,.24,.13},0,.8}};
typedef function<S(V)> F;
struct Out{string name;vector<int16_t>p;vector<int8_t>n;vector<uint8_t>c,a;vector<uint32_t>ix;float s;V o;};
vector<Out> outs;
void mesh(string name,F f,V lo,V hi,float h,float aoR){
 int X=(hi.x-lo.x)/h+2,Y=(hi.y-lo.y)/h+2,Z=(hi.z-lo.z)/h+2;vector<float>g((size_t)X*Y*Z);auto I=[&](int x,int y,int z){return(size_t)x+X*((size_t)y+(size_t)Y*z);};
 #pragma omp parallel for schedule(dynamic)
 for(int z=0;z<Z;z++)for(int y=0;y<Y;y++)for(int x=0;x<X;x++)g[I(x,y,z)]=f(lo+V(x,y,z)*h).d;
 vector<int>id(g.size(),-1);vector<V>P;
 for(int z=0;z<Z-1;z++)for(int y=0;y<Y-1;y++)for(int x=0;x<X-1;x++){float v[8];int mk=0;for(int i=0;i<8;i++){v[i]=g[I(x+(i&1),y+(i>>1&1),z+(i>>2))];if(v[i]<0)mk|=1<<i;}if(!mk||mk==255)continue;V s;int n=0;for(int i=0;i<8;i++)for(int b=0;b<3;b++){int j=i|1<<b;if(j==i)continue;if((v[i]<0)==(v[j]<0))continue;float t=v[i]/(v[i]-v[j]);V a(i&1,i>>1&1,i>>2),c(j&1,j>>1&1,j>>2);s=s+mix(a,c,t);n++;}id[I(x,y,z)]=P.size();P.push_back(lo+(V(x,y,z)+s*(1.f/n))*h);}
 Out o;o.name=name;vector<uint32_t>&ix=o.ix;
 for(int z=1;z<Z-1;z++)for(int y=1;y<Y-1;y++)for(int x=1;x<X-1;x++){bool a=g[I(x,y,z)]<0;auto q=[&](int A,int B,int C,int D,bool fl){if(A<0||B<0||C<0||D<0)return;if(fl){ix.insert(ix.end(),{(uint32_t)A,(uint32_t)B,(uint32_t)C,(uint32_t)A,(uint32_t)C,(uint32_t)D});}else ix.insert(ix.end(),{(uint32_t)A,(uint32_t)C,(uint32_t)B,(uint32_t)A,(uint32_t)D,(uint32_t)C});};
  if(a!=(g[I(x+1,y,z)]<0))q(id[I(x,y-1,z-1)],id[I(x,y,z-1)],id[I(x,y,z)],id[I(x,y-1,z)],a);
  if(a!=(g[I(x,y+1,z)]<0))q(id[I(x-1,y,z-1)],id[I(x-1,y,z)],id[I(x,y,z)],id[I(x,y,z-1)],a);
  if(a!=(g[I(x,y,z+1)]<0))q(id[I(x-1,y-1,z)],id[I(x,y-1,z)],id[I(x,y,z)],id[I(x-1,y,z)],a);}
 int n=P.size();o.o=(lo+hi)*.5f;V e=hi-lo;o.s=max(e.x,max(e.y,e.z))*.5f+h*2;o.p.resize(n*3);o.n.resize(n*3);o.c.resize(n*3);o.a.resize(n*4);
 #pragma omp parallel for schedule(dynamic,256)
 for(int i=0;i<n;i++){V p=P[i];float e=h*.55f;auto D=[&](V q){return f(q).d;};V N=nrm({D(p+V(e,0,0))-D(p-V(e,0,0)),D(p+V(0,e,0))-D(p-V(0,e,0)),D(p+V(0,0,e))-D(p-V(0,0,e))});for(int k=0;k<2;k++)p=p-N*(D(p)*.9f);
  float ao=0,w=1,tw=0;for(int k=1;k<=6;k++){float t=aoR*k/6.f;ao+=w*cl(D(p+N*t)/t,0,1);tw+=w;w*=.8f;}ao=cl(ao/tw);ao=ao*ao*(1.5f-.5f*ao);
  float r=h*2.2f,cv=0;V t1=nrm(fabsf(N.y)<.9f?V(N.z,0,-N.x):V(0,-N.z,N.y));V t2{N.y*t1.z-N.z*t1.y,N.z*t1.x-N.x*t1.z,N.x*t1.y-N.y*t1.x};for(int k=0;k<6;k++){float a=k*1.0472f;cv+=D(p+t1*(cosf(a)*r)+t2*(sinf(a)*r));}cv/=6*r;float edge=cl(cv*3.2f);
  M m=MT[f(p-N*(h*.3f)).m];auto B=[](float x){return(uint8_t)(cl(x)*255+.5f);};V u=(p-o.o)*(32767/o.s);o.p[i*3]=u.x;o.p[i*3+1]=u.y;o.p[i*3+2]=u.z;o.n[i*3]=N.x*127;o.n[i*3+1]=N.y*127;o.n[i*3+2]=N.z*127;o.c[i*3]=B(m.col.x);o.c[i*3+1]=B(m.col.y);o.c[i*3+2]=B(m.col.z);o.a[i*4]=B(ao);o.a[i*4+1]=B(edge);o.a[i*4+2]=B(m.metal);o.a[i*4+3]=B(m.rough);}
 fprintf(stderr,"%s v%d t%zu\n",name.c_str(),n,ix.size()/3);outs.push_back(move(o));}
// ------------------------------------------------------------------ gloved hand
struct Hand{V f[4][4];float r[4];V th[4];V wr,el;bool wrapPose;int skip,only;};
V dors(const Hand&h,V p,int i,int s){if(h.wrapPose)return nrm({p.x,0,p.z});V a=h.f[i][s],b=h.f[i][s+1],d=nrm(b-a);V u{0,1,0};if(i>0&&s>0)u=V(0,.1f,-1);return nrm(u-d*dot(u,d));}
S hand(V p,const Hand&h){S s{1e9,0};float nz=(fbm(p*95)-.5f);
 // which: only = finger index to output alone, skip = finger to leave out
 if(h.only<0){float pd=1e9;for(int i=0;i<4;i++){V w=h.wr+(h.f[i][0]-h.f[1][0])*.42f;pd=smin(pd,cap(p,w,h.f[i][0],.0165f,.0128f),.013f);}
  pd=smin(pd,cap(p,h.wr,h.th[0],.0190f,.0185f),.014f);pd=smin(pd,cap(p,h.th[0],h.th[1],.0180f,.0140f),.012f);V wd=nrm(h.el-h.wr);pd=smin(pd,cap(p,h.wr,h.wr+wd*.05f,.0215f,.0245f),.016f);
  float t=dot(p-h.wr,wd);pd-=.0011f*sinf(t*520+nz*7)*ss(-.022f,.004f,t)*ss(.03f,.012f,t);pd+=nz*.0014f;pd=smax(pd,t-.050f,.002f);add(s,pd,0);
  // stitched back panel, moulded knuckle guard, wrist strap
  float kg=1e9;for(int i=0;i<3;i++){V a=h.f[i][0],b=h.f[i+1][0];V da=h.wrapPose?nrm({a.x,0,a.z}):V(0,1,0),db=h.wrapPose?nrm({b.x,0,b.z}):V(0,1,0);kg=smin(kg,cap(p,a+da*.0062f,b+db*.0062f,.0098f,.0094f),.004f);}for(int i=0;i<4;i++){V a=h.f[i][0];V da=h.wrapPose?nrm({a.x,0,a.z}):V(0,1,0);kg=smin(kg,len(p-(a+da*.0098f))-.0088f,.0035f);}add(s,kg,2);
  {V c=(h.f[1][0]+h.f[2][0])*.5f,ax=nrm(c-h.wr);float L=len(c-h.wr),u=dot(p-h.wr,ax)/L;V up=h.wrapPose?V(1,0,0):V(0,1,0);V lat=h.wrapPose?V(0,1,0):V(1,0,0);float v=dot(p-(h.wr+ax*(u*L)),lat),hw=mx(.0165f,.0360f,cl(u));float rg=max(fabsf(u-.50f)*L-.0285f,fabsf(v)-hw);rg=max(rg,-(dot(p-(h.wr+ax*(u*L)),up)-.002f));float bp=smax(pd-.0017f,rg,.0016f);float rim=fabsf(rg+.0030f);bp+=.0010f*ss(.0011f,.0002f,rim);bp-=.0005f*sinf(u*L*620)*ss(-.003f,-.006f,rg);add(s,bp,1);}
  float st=max(cap(p,h.wr-wd*.01f,h.wr+wd*.06f,.0250f,.0272f),fabsf(t-.017f)-.0095f);st=smax(st,fabsf(t-.017f)-.0095f,.002f);add(s,st,3);V sb=h.wr+wd*.017f+V(.0,.0,0);V sd=h.wrapPose?nrm(V(.75f,.35f,.4f)):V(0,1,0);add(s,max(len((p-(sb+sd*.0255f)))-.0115f,cap(p,h.wr,h.wr+wd*.05f,.0275f,.0285f)),2);
  float cu=cap(p,h.wr+wd*.030f,h.wr+wd*.056f,.0258f,.0315f);cu=smax(cu,-(cap(p,h.wr+wd*.04f,h.wr+wd*.09f,.0215f,.0285f)),.002f);cu=smax(cu,t-.060f,.003f);add(s,cu-.0009f*sinf(t*700),0);}
 for(int i=0;i<5;i++){if(h.only>=0&&i!=h.only)continue;if(h.only<0&&i==h.skip)continue;
  if(i<4){float d=1e9;for(int k=0;k<3;k++)d=smin(d,cap(p,h.f[i][k],h.f[i][k+1],h.r[i]*(1-.05f*k),h.r[i]*(1-.05f*(k+1))),.0035f);
    for(int k=1;k<3;k++){V j=h.f[i][k];float q=len(p-j);d-=.0009f*sinf(q*1500)*ss(.013f,.006f,q);}d+=nz*.0009f;add(s,d,0);
    for(int k=0;k<2;k++){V a=h.f[i][k],b=h.f[i][k+1],ax=nrm(b-a);V q=dors(h,mix(a,b,.5f),i,k);float Ls=len(b-a),u=dot(p-a,ax),rr=h.r[i]*(1-.05f*k);V c=p-(a+ax*u);float ra=len(c-ax*0);float pd=ra-rr-.0024f+.0009f*fabsf(sinf(u*430));pd=smax(pd,fabsf(u-Ls*.52f)-Ls*(k?.27f:.24f),.0018f);pd=smax(pd,-(dot(c,q)-rr*.18f),.0018f);add(s,pd,k?1:2);}
    {V a=h.f[i][2],b=h.f[i][3],ax=nrm(b-a);float u=dot(p-a,ax),Ls=len(b-a);d=smax(d,-(dot(p-b,dors(h,b,i,2))*-1.f)-h.r[i]*.80f,.003f);float sm=fabsf(u-Ls*.42f);add(s,smax(cap(p,a,b,h.r[i]*.945f,h.r[i]*.88f)-.0008f*ss(.0030f,.0012f,sm),Ls*.36f-u,.001f),3);}
    if(0){    V tp=h.f[i][3],q=dors(h,tp,i,2);add(s,cap(p,mix(h.f[i][2],tp,.45f)-q*.0014f,tp-q*.0012f,h.r[i]*.94f,h.r[i]*.93f),3);}}
  else{float d=smin(cap(p,h.th[1],h.th[2],.0138f,.0126f),cap(p,h.th[2],h.th[3],.0126f,.0112f),.004f);float q=len(p-h.th[2]);d-=.0009f*sinf(q*1450)*ss(.014f,.006f,q);add(s,d+nz*.0009f,0);V up=h.wrapPose?nrm(V(-.35f,.8f,.55f)):V(-.5f,.8f,0);V a=mix(h.th[1],h.th[2],.25f),b=mix(h.th[1],h.th[2],.75f);V ax=nrm(b-a);float u=dot(p-a,ax),Ls=len(b-a);V c=p-(a+ax*u);float pd2=smax(smax(len(c)-.0150f+.0008f*fabsf(sinf(u*430)),fabsf(u-Ls*.5f)-Ls*.52f,.0018f),-(dot(c,up)-.0028f),.0018f);add(s,pd2,1);}}
 return s;}
int main(){
 auto ph=[](float deg,float r,float y){float a=deg*3.14159f/180;return V(cosf(a)*r,y,-sinf(a)*r);};
 Hand A;A.wrapPose=1;float ys[4]={.031f,.0075f,-.0150f,-.0360f};A.r[0]=.0106f;A.r[1]=.0110f;A.r[2]=.0106f;A.r[3]=.0094f;
 for(int i=0;i<4;i++){float y=ys[i],k=i==3?.93f:1;A.f[i][0]=ph(6-i*3,.0470f*k,y+.002f);A.f[i][1]=ph(74,.0440f*k,y+.001f);A.f[i][2]=ph(132,.0345f*k,y);A.f[i][3]=ph(192,.0310f*k,y-.001f);}
 A.f[0][1]=ph(58,.0535f,.0355f);A.f[0][2]=ph(94,.0465f,.0375f);A.f[0][3]=ph(128,.0395f,.0365f);
 A.wr=V(.0350f,-.0130f,.0800f);A.el=V(.075f,-.060f,.20f);A.th[0]=V(.0170f,.0120f,.0480f);A.th[1]=V(-.0060f,.0360f,.0330f);A.th[2]=V(-.0190f,.0530f,.0110f);A.th[3]=V(-.0170f,.0600f,-.0130f);
 A.skip=0;A.only=-1;Hand At=A;At.only=0;
 mesh("grip",[=](V p){return hand(p,A);},{-.055,-.062,-.066},{.075,.082,.165},.0018f,.022f);
 mesh("trig",[=](V p){return hand(p,At);},{-.045,.012,-.072},{.066,.060,.018},.0017f,.016f);
 Hand B;B.wrapPose=0;for(int i=0;i<4;i++)B.r[i]=A.r[i];float xs[4]={-.031f,-.0105f,.0110f,.0305f};float zs[4]={-.086f,-.090f,-.086f,-.076f};
 for(int i=0;i<4;i++){float x=xs[i],z=zs[i];B.f[i][0]=V(x,.004f-(i==3?.004f:0),z);B.f[i][1]=V(x*1.02f,-.004f,z-.041f);B.f[i][2]=V(x*.98f,-.031f,z-.036f);B.f[i][3]=V(x*.94f,-.038f,z-.012f);}
 B.f[0][1]=V(-.0325f,.003f,-.131f);B.f[0][2]=V(-.0325f,-.004f,-.158f);B.f[0][3]=V(-.032f,-.012f,-.180f);B.wr=V(0,-.002f,0);B.el=V(.02f,-.03f,.14f);B.th[0]=V(-.022f,-.010f,-.024f);B.th[1]=V(-.043f,-.018f,-.054f);B.th[2]=V(-.041f,-.030f,-.086f);B.th[3]=V(-.026f,-.037f,-.107f);B.skip=-1;B.only=-1;
 mesh("point",[=](V p){return hand(p,B);},{-.068,-.066,-.200},{.056,.046,.088},.0019f,.022f);
 // sleeve: wrist at origin, running +z
 mesh("sleeve",[](V p){float t=cl(p.z/.36f),a=atan2f(p.y,p.x),R=mx(.0345f,.056f,ss(0,1,t));V q{cosf(a)*2.2f,sinf(a)*2.2f,p.z*17};float w=vn(q+V(3,1,0))*1.3f;float f=sinf(p.z*62+w*3.2f+a*1.0f),g=sinf(p.z*34-w*3-a+2);float am=ss(0,.06f,p.z)*(.55f+.45f*ss(.12f,.0f,fabsf(p.z-.10f)));R+=am*(.0062f*(f*.5f+.5f)*(f*.5f+.5f)+.0032f*g)+.0009f*(fbm(p*70)-.5f);float r=hypotf(p.x,p.y);float d=(r-R)*.72f;d=smax(d,-p.z+.004f,.002f);d=max(d,p.z-.35f);S s{d,1};float c=cyl(p,{0,0,.016f},2,R+.0034f,.0135f,.003f);c=smax(c,-(r-R+.003f),.002f);add(s,c,1);float bt=max(fabsf(p.z-.016f)-.0085f,max(r-R-.0062f,-(p.y)));bt=max(bt,fabsf(p.x)-.022f);bt=max(bt,-(r-R));add(s,bt,3);return s;},{-.068,-.068,-.004},{.068,.068,.352},.0034f,.02f);
 // ---------------------------------------------------------------- yoke
 auto grip=[](V p,S&s){ // local grip frame, y up, front -z
   float fr=ss(.4f,1.f,-p.z/(hypotf(p.x,p.z)+1e-5f));float R=.0185f+.0010f*cosf((p.y+.003f)*280)*fr+.0025f*ss(-.03f,-.066f,p.y);float d=(hypotf(p.x*1.06f,p.z*.93f)-R)*.9f;d=smax(d,fabsf(p.y+.011f)-.060f,.004f);float kn=.00045f*(sinf((p.y+atan2f(p.x,p.z)*.0185f)*1500)*sinf((p.y-atan2f(p.x,p.z)*.0185f)*1500));add(s,d-kn*ss(.3f,.0f,fr),5);
   add(s,cyl(p,{0,-.074f,0},1,.0275f,.0055f,.0025f),4);V q=p-V(0,.066f,-.006f);float c=.94f,sn=.34f;V k{q.x,q.y*c-q.z*sn,q.y*sn+q.z*c};float hd=rbox(k,{0,0,0},{.0255f,.0185f,.0310f},.009f);hd=smin(hd,cap(p,{0,.045f,0},{0,.062f,-.004f},.0185f,.020f),.010f);hd=smax(hd,-(rbox(k,{0,.002f,.0325f},{.0200f,.0135f,.0040f},.003f)),.0012f);hd=smax(hd,-(fabsf(k.z-.012f)-.0006f)*.8f-.0002f+0.f*k.x-(hd<-.0012f?1.f:0.f),.0004f);add(s,hd,4);
   add(s,cyl(k,{.0085f,.003f,.0300f},2,.0078f,.0036f,.0014f),6);add(s,cyl(k,{.0085f,.003f,.0330f},2,.0056f,.0040f,.0018f),7);add(s,smin(cyl(k,{-.0085f,.0065f,.0310f},2,.0034f,.006f,.001f),len(k-V(-.0085f,.0065f,.0375f))-.0050f,.002f),5);add(s,rbox(k,{-.0085f,-.0060f,.0305f},{.0050f,.0030f,.0035f},.001f),6);
   for(float x:{-.0222f,.0222f})for(float y:{-.0148f,.0148f})add(s,cyl(k,{x,y,.0310f},2,.0021f,.0012f,.0005f),6);
   float tr=1e9;V o{0,.0360f,-.0240f};for(int i=0;i<6;i++){float a=i/5.f*1.5f-.9f,b=(i+1)/5.f*1.5f-.9f;if(i<5)tr=smin(tr,cap(p,o+V(0,sinf(a)*.018f+.004f,-.012f-cosf(a)*-.007f),o+V(0,sinf(b)*.018f+.004f,-.012f-cosf(b)*-.007f),.0032f,.0032f),.002f);}add(s,tr,7);
   float gd=1e9;V g[5]={{0,.052f,-.038f},{0,.046f,-.058f},{0,.030f,-.063f},{0,.014f,-.052f},{0,.010f,-.018f}};for(int i=0;i<4;i++)gd=smin(gd,cap(p,g[i],g[i+1],.0030f,.0030f),.003f);add(s,gd,6);};
 mesh("yoke",[=](V p){S s{1e9,4};V m{fabsf(p.x),p.y,p.z};float a=.20f,c=cosf(a),sn=sinf(a),b=.13f,cb=cosf(b),sb=sinf(b);V q=m-V(.145f,.0f,0);V r{q.x*cb+q.y*sb,-q.x*sb+q.y*cb,q.z};V l{r.x,r.y*c-r.z*-sn*-1.f*-1.f,0};l={r.x,r.y*c-r.z*sn,r.y*sn+r.z*c};grip(l,s);
   float ar=smin(cap(m,{.148f,-.088f,.014f},{.105f,-.112f,.018f},.0155f,.0165f),cap(m,{.105f,-.112f,.018f},{.0f,-.108f,.012f},.0165f,.020f),.018f);ar=smin(ar,rbox(m,{.0f,-.110f,.012f},{.058f,.040f,.034f},.013f),.022f);float web=rbox(m,{.055f,-.112f,.014f},{.062f,.005f,.040f},.003f);ar=smin(ar,web,.008f);ar=smax(ar,-(rbox(m,{.0f,-.105f,.050f},{.036f,.024f,.0075f},.004f)),.002f);add(s,ar,4);
   add(s,cyl(p,{0,-.105f,.041f},2,.0195f,.0050f,.0015f),6);add(s,cyl(p,{0,-.105f,.045f},2,.0125f,.0040f,.0015f),5);for(int i=0;i<6;i++){float t=i*1.0472f;V bo{cosf(t)*.0157f,-.105f+sinf(t)*.0157f,.0462f};add(s,cyl(p,bo,2,.0021f,.0011f,.0004f),6);}
   for(float x:{.047f})for(float y:{-.138f,-.082f})add(s,cyl(m,{x,y,.0455f},2,.0046f,.0030f,.001f),6);
   add(s,cap(m,{.078f,-.094f,.036f},{.128f,-.084f,.034f},.0028f,.0028f),5);add(s,cap(m,{.128f,-.084f,.034f},{.150f,-.066f,.024f},.0028f,.0028f),5);
   float y=p.y+.150f;float bl=hypotf(p.x,p.z-.010f)-(.030f+.0055f*sinf(p.y*390)+.10f*cl(-y,0,.13f));add(s,max(bl*.7f,max(y,-(p.y+.268f))),5);add(s,cyl(p,{0,-.268f,.010f},1,.060f,.007f,.002f),4);for(int i=0;i<8;i++){float t=i*.7854f;add(s,cyl(p,{cosf(t)*.0525f,-.2605f,.010f+sinf(t)*.0525f},1,.0042f,.0030f,.001f),6);}return s;},{-.205,-.280,-.082},{.205,.105,.082},.0024f,.026f);
 // ---------------------------------------------------------------- gun breech (origin = bore axis, rear face +z)
 mesh("breech",[](V p){S s{1e9,4};V m{fabsf(p.x),p.y,p.z};float n=(fbm(p*42)-.5f)*.0022f;float b=rbox(p,{0,0,-.02f},{.150f,.165f,.180f},.022f);b=smax(b,(m.x+fabsf(p.y)*.72f)-.222f,.008f);b=smin(b,cyl(p,{0,0,-.34f},2,.128f,.20f,.02f),.05f);b=smax(b,-rbox(p,{0,.06f,.155f},{.112f,.30f,.040f},.006f),.004f);b=smax(b,-cyl(p,{0,0,.1f},2,.0815f,.30f,.002f),.003f);b=smax(b,-rbox(m,{.150f,0,-.05f},{.010f,.075f,.080f},.012f),.008f);add(s,b+n,4);
   add(s,smax(tor(p,{0,0,.1130f},2,.0890f,.0070f),-cyl(p,{0,0,.1f},2,.0815f,.3f,.002f),.002f),6);for(float y:{-.128f,.0f,.128f})add(s,cyl(m,{.131f,y,.162f},2,.0105f,.0065f,.002f),6);
   float rc=cyl(m,{.098f,.212f,-.16f},2,.0400f,.23f,.008f);rc=smin(rc,rbox(m,{.098f,.180f,-.03f},{.034f,.030f,.075f},.01f),.014f);for(float z:{-.30f,-.22f,-.02f})rc=smin(rc,cyl(m,{.098f,.212f,z},2,.0455f,.010f,.004f),.004f);add(s,rc+n*.6f,4);add(s,cyl(m,{.098f,.212f,.075f},2,.0260f,.016f,.003f),6);add(s,cyl(m,{.098f,.212f,.16f},2,.0165f,.09f,.002f),6);for(int i=0;i<6;i++){float t=i*1.0472f;add(s,cyl(m,{.098f+cosf(t)*.0335f,.212f+sinf(t)*.0335f,.0720f},2,.0046f,.0035f,.001f),6);}
   add(s,cap(m,{.098f,.256f,-.12f},{.050f,.270f,-.02f},.0070f,.0070f),5);add(s,cap(m,{.050f,.270f,-.02f},{.0f,.262f,.03f},.0070f,.0070f),5);add(s,rbox(p,{0,.250f,.04f},{.030f,.016f,.028f},.004f),6);return s;},{-.170,-.185,-.42},{.170,.285,.262},.0060f,.05f);
 mesh("block",[](V p){S s{1e9,6};float b=rbox(p,{0,0,0},{.108f,.112f,.031f},.007f);b=smax(b,-rbox(p,{0,.098f,.026f},{.060f,.040f,.018f},.012f),.004f);b=smax(b,-cyl(p,{0,0,.034f},2,.041f,.010f,.002f),.002f);for(float x:{-.078f,.078f})b=smax(b,-rbox(p,{x,0,.034f},{.0050f,.090f,.007f},.002f),.001f);add(s,b,6);add(s,cyl(p,{0,0,.026f},2,.026f,.012f,.003f),6);add(s,cyl(p,{0,0,.040f},2,.0095f,.005f,.001f),5);float h=cap(p,{.086f,-.052f,.034f},{.086f,.030f,.052f},.0105f,.0100f);add(s,h,6);add(s,cap(p,{.086f,.026f,.052f},{.086f,.072f,.056f},.0148f,.0140f),5);return s;},{-.118,-.122,-.040},{.118,.122,.078},.0038f,.03f);
 // write
 FILE*g=fopen("bake/sculpt.bin","wb");uint32_t n=outs.size();fwrite(&n,4,1,g);for(auto&o:outs){char nm[16]={0};strncpy(nm,o.name.c_str(),15);fwrite(nm,1,16,g);uint32_t a=o.p.size()/3,b=o.ix.size();fwrite(&a,4,1,g);fwrite(&b,4,1,g);float q[4]={o.o.x,o.o.y,o.o.z,o.s};fwrite(q,4,4,g);auto pad=[&]{while(ftell(g)%4)fputc(0,g);};fwrite(o.p.data(),2,o.p.size(),g);pad();fwrite(o.n.data(),1,o.n.size(),g);pad();fwrite(o.c.data(),1,o.c.size(),g);pad();fwrite(o.a.data(),1,o.a.size(),g);pad();{vector<uint8_t>vb;int64_t pr=0;for(uint32_t q:o.ix){int64_t d=(int64_t)q-pr;pr=q;uint64_t z=(d<<1)^(d>>63);while(z>127){vb.push_back(z|128);z>>=7;}vb.push_back(z);}uint32_t m=vb.size();fwrite(&m,4,1,g);fwrite(vb.data(),1,m,g);pad();}}fclose(g);}
