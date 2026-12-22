// 3D pyro solver -> flipbook (6-way light, density, temperature, motion vectors)
#include <cstdio>
#include <cmath>
#include <vector>
#include <cstdlib>
#include <algorithm>
#include <cstring>
#include <string>
using namespace std; typedef vector<float> F;
int X=144,Y=192,Z=144; size_t N; 
inline size_t I(int x,int y,int z){return (size_t)x+X*((size_t)y+(size_t)Y*z);}
inline float smp(const F&f,float x,float y,float z){
 x=min(max(x,0.f),X-1.001f);y=min(max(y,0.f),Y-1.001f);z=min(max(z,0.f),Z-1.001f);
 int a=x,b=y,c=z;float u=x-a,v=y-b,w=z-c;const float*p=&f[I(a,b,c)];size_t sy=X,sz=(size_t)X*Y;
 float q0=(p[0]*(1-u)+p[1]*u)*(1-v)+(p[sy]*(1-u)+p[sy+1]*u)*v; p+=sz;
 float q1=(p[0]*(1-u)+p[1]*u)*(1-v)+(p[sy]*(1-u)+p[sy+1]*u)*v; return q0*(1-w)+q1*w;}
float hsh(int x,int y,int z){unsigned h=x*374761393u+y*668265263u+z*2147483647u*3u;h=(h^(h>>13))*1274126177u;h^=h>>16;return (h&0xffff)/65535.f;}
float vn(float x,float y,float z){int a=floor(x),b=floor(y),c=floor(z);float u=x-a,v=y-b,w=z-c;u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w);
 float r=0;for(int i=0;i<8;i++){int dx=i&1,dy=i>>1&1,dz=i>>2;r+=hsh(a+dx,b+dy,c+dz)*(dx?u:1-u)*(dy?v:1-v)*(dz?w:1-w);}return r;}
float fbm(float x,float y,float z){float r=0,a=.5;for(int i=0;i<4;i++){r+=a*vn(x,y,z);x=x*2.03+7;y=y*2.03+3;z=z*2.03+5;a*=.5;}return r/.9375f;}
#define ALL _Pragma("omp parallel for schedule(static)") for(int z=0;z<Z;z++)for(int y=0;y<Y;y++)for(int x=0;x<X;x++)
#define INN _Pragma("omp parallel for schedule(static)") for(int z=1;z<Z-1;z++)for(int y=1;y<Y-1;y++)for(int x=1;x<X-1;x++)
void adv(F&d,const F&u,const F&v,const F&w,float dt,bool mc){static F a,b;a.resize(N);b.resize(N);
 ALL{size_t i=I(x,y,z);a[i]=smp(d,x-dt*u[i],y-dt*v[i],z-dt*w[i]);}
 if(!mc){d.swap(a);return;}
 ALL{size_t i=I(x,y,z);b[i]=smp(a,x+dt*u[i],y+dt*v[i],z+dt*w[i]);}
 F&o=d;static F r;r.resize(N);
 ALL{size_t i=I(x,y,z);float px=min(max(x-dt*u[i],0.f),X-1.001f),py=min(max(y-dt*v[i],0.f),Y-1.001f),pz=min(max(z-dt*w[i],0.f),Z-1.001f);
  int A=px,B=py,C=pz;float lo=1e9,hi=-1e9;for(int k=0;k<8;k++){float q=o[I(A+(k&1),B+(k>>1&1),C+(k>>2))];lo=min(lo,q);hi=max(hi,q);}
  r[i]=min(max(a[i]+.5f*(o[i]-b[i]),lo),hi);}
 d.swap(r);}
int main(int c,char**v_){int mode=atoi(v_[1]);string out=v_[2];int FR=64,C=256;N=(size_t)X*Y*Z;
 F u(N),v(N),w(N),d(N),t(N),fu(N),p(N),dv(N),cx(N),cy(N),cz(N),cm(N),tu;float cxx=X/2.f,cyy=Y*(mode?.36f:.30f),czz=Z/2.f;
 ALL{size_t i=I(x,y,z);float dx=x-cxx,dy=y-cyy,dz=z-czz,r=sqrt(dx*dx+dy*dy+dz*dz)+1e-3f;
  float n=fbm(x*.07f+mode*31,y*.07f,z*.07f),R=(mode?21:15)*(.45f+1.1f*n),s=min(max((R-r)/2.5f,0.f),1.f);
  if(!mode){fu[i]=s*1.6f;t[i]=s*1.0f;d[i]=s*.25f;float sp=s*(4.6f+9*(fbm(x*.13f+9,y*.13f,z*.13f)-.5f));u[i]=dx/r*sp;v[i]=dy/r*sp*.8f+s*1.f;w[i]=dz/r*sp;}
  else{d[i]=s*(.5f+n);t[i]=s*.10f;float sp=s*1.5f;u[i]=dx/r*sp+s*3*(fbm(x*.06f+3,y*.06f,z*.06f)-.5f);v[i]=dy/r*sp+s*3*(fbm(x*.06f,y*.06f+44,z*.06f)-.5f);w[i]=dz/r*sp+s*3*(fbm(x*.06f,y*.06f,z*.06f+77)-.5f);}}
 vector<unsigned char> im[4];for(auto&q:im)q.assign((size_t)C*8*C*8*3,0);
 float dt=mode?.8f:.5f;int sub=mode?4:4;
 for(int f=0;f<FR;f++){
  for(int s=0;s<(f?sub:1);s++){
   // combustion: fuel -> heat + soot + gas expansion
   ALL{size_t i=I(x,y,z);dv[i]=0;if(!mode){float b=t[i]>.12f?min(fu[i],.055f*dt+fu[i]*.10f*dt):0;fu[i]-=b;t[i]=min(t[i]+b*1.5f,1.6f);d[i]+=b*1.1f;dv[i]=b*2.3f;
     t[i]*=1-.022f*dt;t[i]-=.030f*dt*t[i]*t[i];if(t[i]<0)t[i]=0;}else{t[i]*=1-.02f*dt;d[i]*=1-.0035f*dt;}}
   INN{size_t i=I(x,y,z);v[i]+=dt*(t[i]*(mode?.30f:.13f)-d[i]*.004f);}
   INN{size_t i=I(x,y,z);size_t a=1,b=X,e=(size_t)X*Y;cx[i]=.5f*((w[i+b]-w[i-b])-(v[i+e]-v[i-e]));cy[i]=.5f*((u[i+e]-u[i-e])-(w[i+a]-w[i-a]));cz[i]=.5f*((v[i+a]-v[i-a])-(u[i+b]-u[i-b]));cm[i]=sqrt(cx[i]*cx[i]+cy[i]*cy[i]+cz[i]*cz[i]);}
   float eps=mode?.22f:.30f;
   INN{size_t i=I(x,y,z);size_t a=1,b=X,e=(size_t)X*Y;float gx=cm[i+a]-cm[i-a],gy=cm[i+b]-cm[i-b],gz=cm[i+e]-cm[i-e],l=1/(sqrt(gx*gx+gy*gy+gz*gz)+1e-5f);gx*=l;gy*=l;gz*=l;
     u[i]+=dt*eps*(gy*cz[i]-gz*cy[i]);v[i]+=dt*eps*(gz*cx[i]-gx*cz[i]);w[i]+=dt*eps*(gx*cy[i]-gy*cx[i]);}
   INN{size_t i=I(x,y,z);size_t a=1,b=X,e=(size_t)X*Y;dv[i]=.5f*(u[i+a]-u[i-a]+v[i+b]-v[i-b]+w[i+e]-w[i-e])-dv[i];}
   for(int it=0;it<36;it++)for(int col=0;col<2;col++){
     #pragma omp parallel for schedule(static)
     for(int z=1;z<Z-1;z++)for(int y=1;y<Y-1;y++)for(int x=1+((y+z+col)&1);x<X-1;x+=2){size_t i=I(x,y,z);size_t b=X,e=(size_t)X*Y;
      float q=(p[i-1]+p[i+1]+p[i-b]+p[i+b]+p[i-e]+p[i+e]-dv[i])/6;p[i]+=1.7f*(q-p[i]);}}
   INN{size_t i=I(x,y,z);size_t b=X,e=(size_t)X*Y;u[i]-=.5f*(p[i+1]-p[i-1]);v[i]-=.5f*(p[i+b]-p[i-b]);w[i]-=.5f*(p[i+e]-p[i-e]);float k=1-.006f*dt;u[i]*=k;v[i]*=k;w[i]*=k;}
   tu=u;F tv=v,tw=w;adv(d,tu,tv,tw,dt,1);adv(t,tu,tv,tw,dt,1);if(!mode)adv(fu,tu,tv,tw,dt,1);adv(u,tu,tv,tw,dt,1);adv(v,tu,tv,tw,dt,1);adv(w,tu,tv,tw,dt,1);
  }
  // window follows the plume
  double m=0,my=0;for(size_t i=0;i<N;i++){m+=d[i];my+=d[i]*((i/X)%Y);}my/=m+1e-9;static float wy=-1;float want=min(max((float)my,X/2.f),Y-X/2.f);wy=wy<0?want:wy+(want-wy)*.2f;static float pw=wy;float wv=wy-pw;pw=wy;
  float K=mode?.16f:.17f;static F L[6];for(auto&l:L)l.resize(N);
  auto cum=[&](int k,int A,int B,int Cn,auto idx,bool rev){
   #pragma omp parallel for
   for(int a=0;a<A;a++)for(int b=0;b<B;b++){float s=0;for(int q=0;q<Cn;q++){int cc=rev?Cn-1-q:q;size_t i=idx(a,b,cc);s+=d[i]*K*.5f;float od=s;s+=d[i]*K*.5f;L[k][i]=.62f*exp(-od)+.38f*exp(-od*.28f);}}};
  cum(0,Y,Z,X,[](int a,int b,int c){return I(c,a,b);},1); // light from +x
  cum(1,Y,Z,X,[](int a,int b,int c){return I(c,a,b);},0);
  cum(2,X,Z,Y,[](int a,int b,int c){return I(a,c,b);},1); // top
  cum(3,X,Z,Y,[](int a,int b,int c){return I(a,c,b);},0);
  cum(4,X,Y,Z,[](int a,int b,int c){return I(a,b,c);},0); // back
  cum(5,X,Y,Z,[](int a,int b,int c){return I(a,b,c);},1); // front (viewer +z)
  float fade=f>FR-14?(FR-1-f)/13.f:1;
  #pragma omp parallel for schedule(dynamic)
  for(int py=0;py<C;py++)for(int px=0;px<C;px++){float gx=(px+.5f)/C*X-.5f,gy=wy+(.5f-(py+.5f)/C)*X;
   float T=1,l[6]={0},em=0,mu=0,mv=0,mw=0;
   for(float z=Z-1.5f;z>0;z-=.75f){float q=smp(d,gx,gy,z);if(q<.002f&&smp(t,gx,gy,z)<.02f)continue;float a=1-exp(-q*K*.75f*1.35f);
     for(int k=0;k<6;k++)l[k]+=T*a*smp(L[k],gx,gy,z);float tt=smp(t,gx,gy,z);em+=T*tt*tt*.055f*(1.f);float ww=a*T+1e-6f;mu+=ww*smp(u,gx,gy,z);mv+=ww*(smp(v,gx,gy,z));mw+=ww;T*=1-a;if(T<.004f)break;}
   float al=1-T,ex=min(min(px,C-1-px),min(py,C-1-py))/18.f;ex=min(1.f,ex);ex=ex*ex*(3-2*ex);
   auto B=[](float x){return (unsigned char)(min(max(x,0.f),1.f)*255+.5f);};
   size_t o=(((size_t)(f/8)*C+py)*C*8+(f%8)*C+px)*3;float ia=al>.004f?1/al:0;
   im[0][o]=B(sqrt(l[0]*ia));im[0][o+1]=B(sqrt(l[1]*ia));im[0][o+2]=B(sqrt(l[2]*ia));
   im[1][o]=B(sqrt(l[3]*ia));im[1][o+1]=B(sqrt(l[4]*ia));im[1][o+2]=B(sqrt(l[5]*ia));
   im[2][o]=B(al*ex*fade);im[2][o+1]=B(sqrt(min(em,1.f))*ex);im[2][o+2]=0;
   float sc=dt*sub/X; // uv per frame
   im[3][o]=B(.5f+mu/mw*sc*6);im[3][o+1]=B(.5f+(mv/mw*sc-wv/X)*6);im[3][o+2]=0;}
  if(f%8==0){fprintf(stderr,"m%d f%d mass %.0f cy %.0f\n",mode,f,m,my);}
 }
 for(int k=0;k<4;k++){FILE*g=fopen((out+char('0'+k)+".ppm").c_str(),"wb");fprintf(g,"P6 %d %d 255\n",C*8,C*8);fwrite(im[k].data(),1,im[k].size(),g);fclose(g);}
}
