import { T, V, U } from './util.js';
import { scene } from './world.js';
import * as FX from './fx.js';
const quad = new T.Mesh(new T.PlaneGeometry(2, 2)), qs = new T.Scene(), qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
export const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
export function pass(r, m, target) { quad.material = m; r.setRenderTarget(target); r.render(qs, qc); }
const comp = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tC: { value: null }, tP: { value: null }, tZ: { value: null }, uIP: { value: new T.Matrix4() }, uW: { value: new T.Matrix4() }, uEye2: { value: V() }, uS: { value: [0, 1, 2, 3].map(() => new T.Vector4()) }, uSk: { value: [0, 0, 0, 0] }, uRes: { value: new T.Vector2() }, uNF: { value: new T.Vector2() }, uAO: { value: 1 }, uTime: U.uTime, uThermal: U.uThermal }, vertexShader: VS, fragmentShader: `precision highp float; varying vec2 vUv; uniform sampler2D tC,tP,tZ; uniform mat4 uIP,uW; uniform vec3 uEye2; uniform vec4 uS[4]; uniform float uSk[4],uThermal,uTime,uAO; uniform vec2 uRes,uNF;
 ${FX.FOG}
 float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
 float lin(float z){return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));}
 void main(){ vec2 uv=vUv; float asp=uRes.x/uRes.y; for(int i=0;i<4;i++){ if(uSk[i]<=0.) continue; vec2 d=(uv-uS[i].xy)*vec2(asp,1.); float r=length(d); float w=uS[i].w; float k=exp(-pow((r-uS[i].z)/w,2.)); uv-=d/max(r,1e-3)*k*uSk[i]/vec2(asp,1.); }
  uv=clamp(uv,.001,.999); vec3 c=texture2D(tC,uv).rgb; float z=texture2D(tZ,uv).r; vec4 p=texture2D(tP,uv);
  vec4 q=uIP*vec4(uv*2.-1.,.5,1.); vec3 rv=normalize(q.xyz/q.w), rd=normalize((uW*vec4(rv,0.)).xyz); float lz=lin(z), D=lz/max(-rv.z,.05);
  if(uThermal>.5){ if(z>=.99999) c=vec3(.03+.05*smoothstep(.3,0.,rd.y)); else c=mix(c,vec3(.115),fogAmt(uEye2,rd,D)*.55); }
  else if(z>=.99999){ c=fogCol(rd); vec2 s=rd.xz/(rd.y+.18); float cl=n(s*1.3+uTime*.01)*.6+n(s*3.1+4.)*.3+n(s*7.)*.15; c*=.86+.34*smoothstep(.3,.8,cl)*smoothstep(0.,.3,rd.y); c+=vec3(9.,6.4,3.6)*smoothstep(.9988,.9996,dot(rd,SUN)); }
  else { if(uAO>.5){ float a=0.; float R=min(.9/lz*uRes.y*.9,70.); float ph=h(gl_FragCoord.xy)*6.28; for(int i=0;i<10;i++){ float f=float(i); float an=ph+f*2.4; vec2 o=vec2(cos(an),sin(an))*R*sqrt((f+.5)/10.)/uRes; float d=lz-lin(texture2D(tZ,uv+o).r); a+=smoothstep(.04,.35,d)*smoothstep(2.6,.6,d); } c*=1.-a/10.*.75; }
    float f=fogAmt(uEye2,rd,D); c=mix(c,fogCol(rd),f); }
  c=c*(1.-p.a)+p.rgb; gl_FragColor=vec4(min(c,vec3(60.)),1.); }` });
export class View {
  constructor(w, h, ms = 4, ao = 1) { this.ms = ms; this.ao = ao; this.make(w, h); }
  make(w, h) { this.w = w; this.h = h; const o = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter }; this.col = new T.WebGLRenderTarget(w, h, { ...o, samples: this.ms }); this.col.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType); this.part = new T.WebGLRenderTarget(Math.ceil(w / 2), Math.ceil(h / 2), { ...o, depthBuffer: false }); this.out = new T.WebGLRenderTarget(w, h, { ...o, depthBuffer: false }); }
  size(w, h) { w = Math.max(16, w | 0); h = Math.max(16, h | 0); if (w == this.w && h == this.h) return; this.col.depthTexture.dispose(); this.col.dispose(); this.part.dispose(); this.out.dispose(); this.make(w, h); }
  render(r, cam) {
    const a = r.autoClear; cam.aspect = this.w / this.h; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); U.uEye.value.copy(cam.position); r.setClearColor(0, 1); r.autoClear = true; r.setRenderTarget(this.col); r.render(scene, cam);
    const u = FX.mP.uniforms; u.tDepth.value = this.col.depthTexture; u.uRes.value.set(this.part.width, this.part.height); u.uNF.value.set(cam.near, cam.far); FX.upload(cam); r.setClearColor(0, 0); r.setRenderTarget(this.part); r.render(FX.fxScene, cam); r.setClearColor(0, 1);
    const c = comp.uniforms; c.tC.value = this.col.texture; c.tP.value = this.part.texture; c.tZ.value = this.col.depthTexture; c.uIP.value.copy(cam.projectionMatrixInverse); c.uW.value.copy(cam.matrixWorld); c.uEye2.value.copy(cam.position); c.uRes.value.set(this.w, this.h); c.uNF.value.set(cam.near, cam.far); c.uAO.value = this.ao;
    for (let i = 0; i < 4; i++) { const s = FX.shocks[i]; if (!s) { c.uSk.value[i] = 0; continue; } const v = V().copy(s.p), d = v.distanceTo(cam.position), k = s.t / .38; v.project(cam); if (v.z > 1 || v.z < -1) { c.uSk.value[i] = 0; continue; } const f = cam.projectionMatrix.elements[5] / d * .5, R = s.r * Math.pow(k, .55) * f; c.uS.value[i].set(v.x * .5 + .5, v.y * .5 + .5, R, Math.max(R * .22, .01)); c.uSk.value[i] = Math.min(.035, R * .12) * (1 - k) * s.k; }
    pass(r, comp, this.out); r.autoClear = a;
  }
}
// ---------- CRT: shared by cockpit tubes and the drone feed
export const CRT = `
 float ch(vec2 p){p=fract(p*vec2(233.34,851.73));p+=dot(p,p+23.45);return fract(p.x*p.y);}
 vec3 tone(vec3 c){ c*=.56; return clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.); }
 vec3 crt(sampler2D tV,sampler2D tO,vec2 uv,float asp,float lines,float t,float nz,float sig,float br,float ct,float mono,float ovl,float th){
  vec2 q=uv*2.-1.; float r2=dot(q,q); float ln=floor(uv.y*lines); float j=(ch(vec2(ln,floor(t*30.)))-.5)*step(.3,nz); float tear=step(.985-sig*.5,ch(vec2(floor(uv.y*14.),floor(t*17.))))*sig;
  uv.x+=j*(.0009+sig*.05)+tear*.12*(ch(vec2(floor(t*17.),3.))-.5); uv.y=mix(uv.y,fract(uv.y+t*2.3),step(.55,sig)*.6*sig);
  vec2 ca=q*r2*.0012+vec2(.0005,0.)+vec2(sig*.006,0.);
  vec3 c=vec3(texture2D(tV,uv+ca).r,texture2D(tV,uv).g,texture2D(tV,uv-ca).b);
  vec3 gl=vec3(0.); for(int i=0;i<4;i++){ float a=float(i)*1.571+.6; gl+=texture2D(tV,uv+vec2(cos(a)/asp,sin(a))*.012).rgb; } c=c*.86+max(gl*.25-.55,0.)*.35+gl*.035;
  if(th>.5){ float l=c.g; l=(l-.10)*2.3-(ct-.5)*2.; l=clamp(l,0.,2.5); l=1.-exp(-l*1.25); c=l*vec3(.93,1.,.95)*1.02; } else { c=tone(c*(1.+2.4*(br-.5))); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,.74); }
  c=mix(c,vec3(dot(c,vec3(.3,.59,.11)))*vec3(1.05,.98,.82),mono); c=(c-.42)*(.72+ct*.62)+.42+(br-.5)*.07; c=max(c,0.);
  float g=ch(uv*vec2(733.,911.)+fract(t)*vec2(17.,31.)); c+=(g-.5)*(nz*.17+.02); c=mix(c,vec3(g*g*.8),clamp(sig*1.15,0.,1.));
  vec3 o=vec3(0.); if(ovl>0.){ vec4 a=texture2D(tO,uv); vec3 b=texture2D(tO,uv+vec2(.003,0.)).rgb+texture2D(tO,uv-vec2(.003,0.)).rgb+texture2D(tO,uv+vec2(0.,.004)).rgb+texture2D(tO,uv-vec2(0.,.004)).rgb; c=c*(1.-a.a*.88); o=(a.rgb*1.15+b*.09)*ovl; } c+=o;
  float fw=fwidth(uv.y*lines); float s=.5+.5*cos((uv.y*lines)*6.2832); c*=1.-.30*(1.-s)*smoothstep(.75,.25,fw); c*=1.-.035*sin(uv.y*5.+t*3.1)-.02*sin(t*120.);
  vec2 e=smoothstep(vec2(1.02),vec2(.93),abs(q)); c*=1.-r2*.17; return c; }`;
