import { T, V, clamp, lerp, rnd, mat, cbox, U } from './util.js';
import { scene, ground, SUN, props } from './world.js';
export const FOG = `
const vec3 SUN=vec3(${SUN.x.toFixed(4)},${SUN.y.toFixed(4)},${SUN.z.toFixed(4)});
vec3 fogCol(vec3 rd){ float s=max(dot(rd,SUN),0.); vec3 c=mix(vec3(.50,.365,.235),vec3(.36,.31,.255),smoothstep(-.02,.55,rd.y)); return c+vec3(1.,.70,.38)*(pow(s,6.)*.38+pow(s,40.)*.5); }
float fogAmt(vec3 ro,vec3 rd,float d){ float k=.030; float a=.0052*exp(-max(ro.y,0.)*k); float y=rd.y*k; float o=abs(y*d)<1e-3?a*d:a*(1.-exp(-min(max(y*d,-20.),40.)))/y; return 1.-exp(-max(o,0.)); }`;
export const fxScene = new T.Scene();
const MAX = 1400, P = [], tex = {};
const NL = 4; export const lights = Array.from({ length: NL }, () => ({ p: V(), c: V(), i: 0, k: 9 }));
const real = [0, 1, 2].map(() => { const l = new T.PointLight(0xffa050, 0, 90, 2); scene.add(l); return l; });
export const shocks = []; export const smoke = [];
export async function load() {
  await Promise.all([['A', 'lightA.jpg'], ['B', 'lightB.jpg'], ['D', 'density.webp'], ['M', 'motion.webp']].map(async ([k, f]) => {
    const r = await fetch('tex/' + f); if (!r.ok) throw new Error(f + ' ' + r.status); const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const t = new T.Texture(b); t.flipY = false; t.minFilter = k == 'M' ? T.LinearFilter : T.LinearMipmapLinearFilter; t.generateMipmaps = k != 'M'; t.needsUpdate = true; tex[k] = t; mP.uniforms['t' + k].value = t;
  }));
}
// ---- volumetric sprites: 6-way lit, motion-vector blended, depth faded, blackbody emission
const vecs = n => Array.from({ length: n }, () => V());
export const mP = new T.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor,
  uniforms: { tA: { value: null }, tB: { value: null }, tD: { value: null }, tM: { value: null }, tDepth: { value: null }, uRes: { value: new T.Vector2() }, uNF: { value: new T.Vector2() }, uLP: { value: vecs(NL) }, uLC: { value: vecs(NL) }, uThermal: U.uThermal },
  vertexShader: `attribute vec4 iP; attribute vec4 iF; attribute vec4 iC; attribute vec2 iE; varying vec2 vU; varying vec4 vF,vC; varying vec2 vE; varying vec3 vW; varying float vZ,vS; varying mat3 vR;
  void main(){ float c=cos(iF.x),s=sin(iF.x); vec2 q=position.xy; vec2 r=vec2(q.x*c-q.y*s,q.x*s+q.y*c)*iP.w; vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),Up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]),F=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
    vW=iP.xyz+R*r.x+Up*r.y; vec4 mv=viewMatrix*vec4(vW,1.); vZ=-mv.z; vS=iP.w; vU=q+.5; vF=iF; vC=iC; vE=iE; vec3 Rx=R*c+Up*s, Uy=-R*s+Up*c; vR=mat3(Rx,Uy,F); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `precision highp float; uniform sampler2D tA,tB,tD,tM,tDepth; uniform vec2 uRes,uNF; uniform vec3 uLP[${NL}],uLC[${NL}]; uniform float uThermal; varying vec2 vU; varying vec4 vF,vC; varying vec2 vE; varying vec3 vW; varying float vZ,vS; varying mat3 vR;
  ${FOG}
  vec2 cell(float f,vec2 u){ u=clamp(u,.004,.996); float c=mod(f,8.),r=floor(f/8.)+vF.z*8.; return vec2((c+u.x)/8.,(r+1.-u.y)/16.); }
  vec3 bb(float t){ return vec3(smoothstep(.0,.42,t),smoothstep(.12,.85,t)*.70,smoothstep(.72,1.3,t)*.5); }
  float wrapL(vec3 L,vec3 a,vec3 b){ vec3 l=vec3(dot(L,vR[0]),dot(L,vR[1]),dot(L,vR[2])); vec3 w=l*l; return w.x*(l.x>0.?a.r:a.g)+w.y*(l.y>0.?a.b:b.r)+w.z*(l.z>0.?b.b:b.g); }
  void main(){ float f0=floor(vF.y),k=vF.y-f0,f1=min(f0+1.,63.); f0=min(f0,63.);
    vec2 m0=(texture2D(tM,cell(f0,vU)).rg-.5)/6., m1=(texture2D(tM,cell(f1,vU)).rg-.5)/6.; vec2 u0=cell(f0,vU-m0*k), u1=cell(f1,vU+m1*(1.-k));
    vec2 d=mix(texture2D(tD,u0).rg,texture2D(tD,u1).rg,k); float al=d.r*vC.a, em=d.g; if(al+em*vE.x<.004) discard;
    float z=texture2D(tDepth,gl_FragCoord.xy/uRes).r; float lz=uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)); float thick=max(vS*.22,.25); float soft=clamp((lz-vZ+thick*.25*0.)/thick,0.,1.); soft*=smoothstep(.4,max(1.2,vS*.35),vZ); if(soft<=0.) discard;
    al*=soft; 
    if(uThermal>.5){ float hot=clamp(em*em*vE.x*2.2,0.,3.); float body=.07+vE.y; al*=mix(.30,1.,clamp(vE.y*3.+vF.w,0.,1.)); gl_FragColor=vec4(vec3(body*al+hot*soft),al); return; }
    vec3 a=mix(texture2D(tA,u0).rgb,texture2D(tA,u1).rgb,k),b=mix(texture2D(tB,u0).rgb,texture2D(tB,u1).rgb,k); a*=a;b*=b;
    vec3 L=vec3(1.75,1.28,.82)*wrapL(SUN,a,b); L+=vec3(.42,.36,.30)*(wrapL(vec3(0,1,0),a,b)*.8+.12)+vec3(.20,.13,.075)*wrapL(vec3(0,-1,0),a,b);
    for(int i=0;i<${NL};i++){ vec3 q=uLP[i]-vW; float r2=dot(q,q); L+=uLC[i]*(wrapL(q/sqrt(r2+.01),a,b)*.85+.05)/(r2+6.); }
    vec3 c=vC.rgb*L; vec3 rd=vW-cameraPosition; float D=length(rd); rd/=D; float fa=fogAmt(cameraPosition,rd,D); c=mix(c,fogCol(rd),fa);
    float t=em*1.15; vec3 e=bb(t)*pow(t,2.6)*vE.x*(1.-fa*.6);
    gl_FragColor=vec4(c*al+e*soft,al); }`,
});
const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
const at = {}; for (const [k, n] of [['iP', 4], ['iF', 4], ['iC', 4], ['iE', 2]]) { at[k] = new T.InstancedBufferAttribute(new Float32Array(MAX * n), n); at[k].setUsage(T.DynamicDrawUsage); g.setAttribute(k, at[k]); }
const sprites = new T.Mesh(g, mP); sprites.frustumCulled = false; sprites.renderOrder = 1; fxScene.add(sprites);
// ---- sparks / tracers
const SM = 700, S = []; const sg = new T.InstancedBufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(new Float32Array([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0]), 3)); sg.setIndex([0, 1, 2, 0, 2, 3]);
const sa = {}; for (const k of ['iA', 'iB', 'iC']) { sa[k] = new T.InstancedBufferAttribute(new Float32Array(SM * 4), 4); sa[k].setUsage(T.DynamicDrawUsage); sg.setAttribute(k, sa[k]); }
export const mS = new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, uniforms: { tDepth: mP.uniforms.tDepth, uRes: mP.uniforms.uRes, uNF: mP.uniforms.uNF, uThermal: U.uThermal },
  vertexShader: `attribute vec4 iA,iB,iC; varying vec3 vC; varying float vZ,vx; void main(){ vec3 p=mix(iA.xyz,iB.xyz,position.y); vec3 d=iB.xyz-iA.xyz; vec3 t=cameraPosition-p; float D=length(t); vec3 s=normalize(cross(d,t)+1e-5); float w=max(iA.w,D*.0011*iB.w); p+=s*position.x*w; vC=iC.rgb*iC.a*mix(.25,1.,position.y); vx=position.x*2.; vec4 m=viewMatrix*vec4(p,1.); vZ=-m.z; gl_Position=projectionMatrix*m; }`,
  fragmentShader: `uniform sampler2D tDepth; uniform vec2 uRes,uNF; uniform float uThermal; varying vec3 vC; varying float vZ,vx; void main(){ float z=texture2D(tDepth,gl_FragCoord.xy/uRes).r; float lz=uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)); if(lz<vZ-.05) discard; vec3 c=vC*(1.-vx*vx); if(uThermal>.5) c=vec3(dot(c,vec3(.4))); gl_FragColor=vec4(c,0.); }` });
const sm = new T.Mesh(sg, mS); sm.frustumCulled = false; sm.renderOrder = 2; fxScene.add(sm);
// ---- debris
const DM = 160, D = [], dMat = mat({ color: 0x4a4036, dust: .2, heat: .5 }), dIM = new T.InstancedMesh(cbox(1, .45, .7, .1), dMat, DM); dIM.castShadow = true; dIM.frustumCulled = false; scene.add(dIM); let dn = 0;
const _m = new T.Matrix4(), _q = new T.Quaternion(), _s = V(), _z = V(), _e = new T.Euler(); for (let i = 0; i < DM; i++) dIM.setMatrixAt(i, _m.makeScale(0, 0, 0));
// ---- scorch and track decals
const decal = (() => { const n = 128, d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = Math.hypot(x - 64, y - 64) / 64, a = Math.atan2(y - 64, x - 64), k = r + .16 * Math.sin(a * 7 + 2 * Math.sin(a * 3)) + .1 * Math.sin(a * 19) * r; d[(y * n + x) * 4 + 3] = clamp((1 - k) * 1.7) * 225; d[(y * n + x) * 4] = d[(y * n + x) * 4 + 1] = d[(y * n + x) * 4 + 2] = 18; } const t = new T.DataTexture(d, n, n); t.magFilter = T.LinearFilter; t.needsUpdate = true; return t; })();
const scM = new T.MeshStandardMaterial({ color: 0x0c0a08, roughness: 1, transparent: true, alphaMap: null, map: decal, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), sc = []; 
{ const w = new T.Mesh(new T.PlaneGeometry(1, 1), scM); w.visible = false; w.receiveShadow = true; scene.add(w); } // lets the loader compile it before the first explosion
function scorch(x, z, r) { const g = new T.PlaneGeometry(r * 2, r * 2, 10, 10); g.rotateX(-Math.PI / 2); g.rotateY(rnd(6)); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, ground(x + p.getX(i), z + p.getZ(i)) + .11); g.computeVertexNormals(); const m = new T.Mesh(g, scM); m.position.set(x, 0, z); m.receiveShadow = true; m.renderOrder = 2; scene.add(m); sc.push(m); if (sc.length > 40) { const o = sc.shift(); scene.remove(o); o.geometry.dispose(); } }
const trackTex = (() => { const n = 64, d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const e = Math.min(x, n - 1 - x) / 10, bar = (y % 16) < 7 ? 1 : .45; d.set([30, 22, 14, clamp(e) * bar * 150], (y * n + x) * 4); } const t = new T.DataTexture(d, n, n); t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; })();
const trM = new T.MeshStandardMaterial({ map: trackTex, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
export class Trail { constructor(w, n = 420) { this.w = w; this.n = n; this.i = 0; this.v = 0; this.last = null; const g = this.g = new T.BufferGeometry(); this.p = new Float32Array(n * 12); g.setAttribute('position', new T.BufferAttribute(this.p, 3)); const nn = new Float32Array(n * 12), uv = this.uv = new Float32Array(n * 8); for (let i = 1; i < n * 12; i += 3) nn[i] = 1; g.setAttribute('normal', new T.BufferAttribute(nn, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); const ix = []; for (let i = 0; i < n; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); g.setIndex(ix); const m = new T.Mesh(g, trM); m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 1; scene.add(m); }
  add(x, z, rx, rz) { const h = this.w / 2, a = [x - rx * h, 0, z - rz * h], b = [x + rx * h, 0, z + rz * h]; a[1] = ground(a[0], a[2]) + .07; b[1] = ground(b[0], b[2]) + .07; if (this.last) { const l = this.last, d = Math.hypot(x - l.x, z - l.z); if (d < .7) return; if (d < 4) { const k = this.i * 12, q = this.i * 8; this.p.set([...l.a, ...l.b, ...b, ...a], k); this.uv.set([0, this.v, 1, this.v, 1, this.v + d, 0, this.v + d], q); this.v += d; this.i = (this.i + 1) % this.n; this.g.attributes.position.needsUpdate = this.g.attributes.uv.needsUpdate = true; } } this.last = { x, z, a, b }; } }

export const wind = V(1.3, 0, -.5);
const DUST = [.62, .46, .30], SOOT = [.055, .048, .044], GREYS = [.42, .39, .36], WHITE = [.80, .77, .72];
export function puff(o) { if (P.length >= MAX) { if (o.amb) return; P.shift(); } P.push(Object.assign({ a: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 3, life: 2, f0: 0, f1: 60, rot: rnd(6.28), vr: rnd(-.12, .12), al: 1, c: DUST, e: 0, heat: 0, op: 0, drag: 1.2, lift: 0, wd: .5, fi: .04, fo: .55, t: 0 }, o)); }
export function spark(x, y, z, vx, vy, vz, o = {}) { if (S.length >= SM) S.shift(); S.push(Object.assign({ x, y, z, vx, vy, vz, life: rnd(.3, 1.2), t: 0, w: .035, c: [9, 4, 1.1], g: 9.8, len: .035, drag: .6, px: 1 }, o)); }
export function debris(p, n, sp, s = 1) { for (let i = 0; i < n; i++) { const a = rnd(6.28), u = rnd(.25, 1); D.push({ i: dn, x: p.x, y: p.y + .3, z: p.z, vx: Math.cos(a) * sp * rnd(.2, 1), vy: sp * u, vz: Math.sin(a) * sp * rnd(.2, 1), s: s * rnd(.12, .5), rx: rnd(6), ry: rnd(6), wx: rnd(-9, 9), wy: rnd(-9, 9), t: 0, life: rnd(9, 16), smoke: i < n * .3 }); dn = (dn + 1) % DM; } while (D.length > DM) D.shift(); }
export function flash(p, c, i, k = 9) { let l = lights.reduce((a, b) => a.i < b.i ? a : b); l.p.copy(p); l.c.set(...c); l.i = i; l.k = k; }
export function shock(p, r, k = 1) { shocks.push({ p: p.clone(), r, k, t: 0 }); if (shocks.length > 4) shocks.shift(); }
export const events = { boom: () => { } };

export function explosion(p, s = 1, o = {}) {
  const gy = ground(p.x, p.z), low = p.y - gy < s * 2.5;
  flash(V(p.x, p.y + s, p.z), [1, .58, .24], 700 * s * s, 5.5); shock(p, 26 * s, s);
  for (let i = 0; i < 4 + s * 3; i++) { const a = rnd(6.28), r = i ? rnd(.3, 1.3) * s : 0; puff({ a: 0, x: p.x + Math.cos(a) * r, y: p.y + rnd(.2, 1.4) * s, z: p.z + Math.sin(a) * r, vx: Math.cos(a) * 3.5 * s, vy: rnd(1.4, 4.4) * s, vz: Math.sin(a) * 3.5 * s, s0: 5 * s, s1: rnd(8.5, 12) * s, life: rnd(2.6, 4.4), f0: rnd(2), f1: 63, c: SOOT, e: 24, heat: .5, op: 1, drag: 1.7, lift: .9, fi: .005, fo: .8, t: i ? -rnd(.09) : 0 }); }
  for (let i = 0; i < 5 * s; i++) { const a = rnd(6.28); puff({ x: p.x + Math.cos(a) * s, y: p.y + rnd(1, 3) * s, z: p.z + Math.sin(a) * s, vx: Math.cos(a) * 1.5, vy: rnd(1.5, 3.4), vz: Math.sin(a) * 1.5, s0: 4 * s, s1: rnd(11, 17) * s, life: rnd(9, 15), f0: rnd(12), al: .8, c: SOOT, heat: .14, op: .8, drag: .45, lift: .38, wd: 1, fi: .1, fo: .45, t: -rnd(.3, 1) }); }
  if (low) { const n = 16 * s | 0; for (let i = 0; i < n; i++) { const a = i / n * 6.28 + rnd(.2), v = rnd(13, 20) * s; puff({ x: p.x + Math.cos(a) * s, y: gy + .7 * s, z: p.z + Math.sin(a) * s, vx: Math.cos(a) * v, vy: rnd(.3, 1.6), vz: Math.sin(a) * v, s0: 2.2 * s, s1: rnd(6, 9) * s, life: rnd(2.2, 4.4), f0: rnd(10), al: .42, drag: 2.8, fi: .02, fo: .4 }); }
    for (let i = 0; i < 6 * s; i++) puff({ x: p.x + rnd(-1, 1) * s, y: gy + .5, z: p.z + rnd(-1, 1) * s, vx: rnd(-3, 3) * s, vy: rnd(7, 15) * s, vz: rnd(-3, 3) * s, s0: 1.4 * s, s1: 6 * s, life: rnd(1.6, 3), f0: rnd(14), c: [.36, .27, .18], al: .85, drag: 1.9, lift: -3.5, fi: .01, fo: .5 }); scorch(p.x, p.z, 3.4 * s); }
  for (let i = 0; i < 46 * s; i++) { const a = rnd(6.28), v = rnd(6, 30) * Math.sqrt(s); spark(p.x, p.y + .4, p.z, Math.cos(a) * v, rnd(2, 26) * Math.sqrt(s), Math.sin(a) * v, { life: rnd(.4, 2.2) }); }
  debris(p, 12 * s | 0, 15 * Math.sqrt(s), s); events.boom(p, s);
}
export function muzzle(p, d, s = 1) {
  flash(V().copy(p).addScaledVector(d, 1.5), [1, .66, .32], 560 * s, 12); if (s > .5) shock(p, 13, .7);
  const n = s > .5 ? 7 : 2; for (let i = 0; i < n; i++) { const k = i / n; puff({ a: 0, x: p.x + d.x * k * 2.6, y: p.y + d.y * k * 2.6, z: p.z + d.z * k * 2.6, vx: d.x * (34 - 22 * k) * s, vy: d.y * 20 * s + .4, vz: d.z * (34 - 22 * k) * s, s0: (2.1 + 2.2 * k) * s, s1: (4.6 + 3.4 * k) * s, life: rnd(.7, 1.15), f0: 1, f1: 58, c: [.3, .27, .23], al: .7, e: 20, op: 1, heat: .3, drag: 6, fi: .001, fo: .25 }); }
  if (s > .5) { for (const q of [-1, 1]) for (let i = 0; i < 3; i++) puff({ a: 0, x: p.x, y: p.y, z: p.z, vx: (-d.z * q) * (18 - i * 5), vy: .8, vz: (d.x * q) * (18 - i * 5), s0: 1.6, s1: 4.6, life: .8, f0: 1, f1: 58, c: [.35, .31, .26], al: .6, e: 15, op: 1, heat: .2, drag: 7, fi: .001, fo: .25 });
    for (let i = 0; i < 9; i++) { const v = rnd(3, 13); puff({ x: p.x + d.x * v * .3, y: p.y, z: p.z + d.z * v * .3, vx: d.x * v, vy: rnd(.2, 1), vz: d.z * v, s0: 2, s1: rnd(5, 8.5), life: rnd(1.8, 3.6), f0: rnd(16), c: GREYS, al: .42, drag: 2.2, wd: 1, fi: .02, fo: .3, heat: .1 }); }
    const gy = ground(p.x, p.z); for (let i = 0; i < 18; i++) { const a = rnd(6.28), v = rnd(6, 13); puff({ x: p.x + d.x * 2 + Math.cos(a), y: gy + .4, z: p.z + d.z * 2 + Math.sin(a), vx: Math.cos(a) * v + d.x * 5, vy: rnd(.4, 1.8), vz: Math.sin(a) * v + d.z * 5, s0: 1.3, s1: rnd(4.5, 7.5), life: rnd(1.6, 3.4), f0: rnd(12), al: .5, drag: 2.7, fi: .03, fo: .35 }); }
    for (let i = 0; i < 26; i++) { const v = rnd(20, 60); spark(p.x, p.y, p.z, d.x * v + rnd(-7, 7), d.y * v + rnd(-3, 6), d.z * v + rnd(-7, 7), { life: rnd(.15, .5), drag: 4 }); } }
}
export function impact(p, n, big = 1, metal = 1) { const c = metal ? 26 : 10; if (big > .5) flash(V().copy(p).addScaledVector(n, .6), [1, .7, .35], 260, 14); for (let i = 0; i < c * big; i++) { const v = rnd(5, 22); spark(p.x, p.y, p.z, n.x * v * rnd(.3, 1) + rnd(-7, 7), n.y * v * .7 + rnd(0, 9), n.z * v * rnd(.3, 1) + rnd(-7, 7), { life: rnd(.15, .7) }); } const q = big > .5 ? 7 : 1; for (let i = 0; i < q; i++) puff({ x: p.x, y: p.y, z: p.z, vx: n.x * rnd(2, 9) * big + rnd(-1, 1), vy: n.y * rnd(1, 7) * big + rnd(.4, 1.5), vz: n.z * rnd(2, 9) * big + rnd(-1, 1), s0: .5 * big + .2, s1: rnd(2.4, 4.6) * big + .7, life: rnd(.8, 2.2), f0: rnd(12), c: metal ? GREYS : DUST, al: .55, drag: 2.4, fi: .02, fo: .3 }); if (big > .5 && !metal) debris(p, 5, 7, .6); }
export function screen(p, d) { for (let i = 0; i < 9; i++) { const a = (i / 8 - .5) * 1.9, c = Math.cos(a), s = Math.sin(a), dx = d.x * c - d.z * s, dz = d.x * s + d.z * c, r = rnd(17, 25), x = p.x + dx * r, z = p.z + dz * r, y = ground(x, z); spark(p.x, p.y, p.z, dx * 24, 9, dz * 24, { life: .9, w: .09, len: .05, c: [7, 5, 3] }); smoke.push({ x, y: y + 2.5, z, r: 6.5, t: -.8, life: 17 }); for (let k = 0; k < 7; k++) puff({ x: x + rnd(-2, 2), y: y + rnd(.6, 2.6), z: z + rnd(-2, 2), vx: rnd(-2.4, 2.4), vy: rnd(.3, 1.6), vz: rnd(-2.4, 2.4), s0: 1.6, s1: rnd(8, 12), life: rnd(13, 19), f0: rnd(16), c: WHITE, al: .92, op: .8, heat: .05, drag: .8, wd: .3, fi: .06, fo: .7, t: -.75 - k * .12 }); flash(V(x, y + 1, z), [1, .8, .5], 40, 6); } }
export function trackDust(x, z, vx, vz, k) { puff({ x: x + rnd(-.4, .4), y: ground(x, z) + .35, z: z + rnd(-.4, .4), vx: vx + rnd(-1, 1), vy: rnd(.3, 1.3), vz: vz + rnd(-1, 1), s0: .9, s1: rnd(3.4, 6.5), life: rnd(1.8, 3.8), f0: rnd(16), al: .34 * k, drag: 1.4, fi: .1, fo: .25, amb: 1 }); }
export function exhaust(p, k, soot) { puff({ x: p.x, y: p.y, z: p.z, vx: rnd(-.4, .4), vy: 3 + k * 4, vz: rnd(-.4, .4), s0: .4, s1: 1.8 + k * 1.6, life: 1.1 + k * .7, f0: rnd(14), c: soot ? SOOT : [.12, .11, .10], al: .16 + k * .22, heat: .45, op: .6, drag: 1.3, wd: 1.1, fi: .04, fo: .2, amb: 1 }); }
export function burn(p, s, smokeOnly) { if (!smokeOnly && Math.random() < .75) puff({ a: 0, x: p.x + rnd(-.7, .7) * s, y: p.y, z: p.z + rnd(-.7, .7) * s, vy: rnd(1.6, 3.4) * s, vx: 0, vz: 0, s0: 1.3 * s, s1: 3.3 * s, life: rnd(.8, 1.4), f0: rnd(3, 7), f1: 40, c: SOOT, e: 15, op: 1, heat: .5, drag: .8, lift: 1.5, fi: .08, fo: .5, al: .8 }); if (Math.random() < .5) puff({ x: p.x + rnd(-.4, .4), y: p.y + 1.5 * s, z: p.z + rnd(-.4, .4), vx: 0, vy: rnd(2.4, 3.8), vz: 0, s0: 1.6 * s, s1: rnd(8, 12) * s, life: rnd(7, 11), f0: rnd(10), c: SOOT, al: .72, heat: .1, op: .5, drag: .25, lift: .2, wd: 1.2, fi: .07, fo: .35, amb: 1 }); }
export function casing(p, d) { D.push({ i: dn, x: p.x, y: p.y, z: p.z, vx: d.x * 5, vy: 3.4, vz: d.z * 5, s: .4, rx: 0, ry: 0, wx: 5, wy: 6, t: 0, life: 20 }); dn = (dn + 1) % DM; }

let acc = 0;
export function update(dt, foc) {
  // drifting ground haze around the point of interest
  acc += dt; if (acc > .16) { acc = 0; const a = rnd(6.28), r = rnd(12, 85), x = foc.x + Math.cos(a) * r, z = foc.z + Math.sin(a) * r; puff({ x, y: ground(x, z) + rnd(1, 3), z, s0: rnd(6, 11), s1: rnd(17, 28), life: rnd(8, 14), f0: rnd(20), al: .17, wd: 1.7, drag: .5, fi: .35, fo: .5, c: [.60, .46, .31], amb: 1 }); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.t += dt; if (p.t >= p.life) { P.splice(i, 1); continue; } if (p.t < 0) continue; const k = Math.exp(-p.drag * dt), w = 1 - Math.exp(-p.wd * .5 * dt); p.vx = p.vx * k + wind.x * w; p.vz = p.vz * k + wind.z * w; p.vy = p.vy * k + p.lift * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt; const g = ground(p.x, p.z) + .2; if (p.y < g) { p.y = g; p.vy = Math.abs(p.vy) * .2; } }
  for (let i = S.length - 1; i >= 0; i--) { const p = S[i]; p.t += dt; if (p.t >= p.life) { S.splice(i, 1); continue; } if (p.still) continue; const k = Math.exp(-p.drag * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.g) { const g = ground(p.x, p.z); if (p.y < g) { p.y = g + .02; p.vy = -p.vy * .35; p.vx *= .5; p.vz *= .5; } } }
  for (let i = D.length - 1; i >= 0; i--) { const p = D[i]; p.t += dt; if (p.t > p.life) { dIM.setMatrixAt(p.i, _m.makeScale(0, 0, 0)); D.splice(i, 1); continue; } p.vy -= 9.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const g = ground(p.x, p.z) + p.s * .2; if (p.y < g) { p.y = g; p.vy = p.vy < -2 ? -p.vy * .3 : 0; p.vx *= .55; p.vz *= .55; p.wx *= .4; p.wy *= .4; } else { p.rx += p.wx * dt; p.ry += p.wy * dt; if (p.smoke && p.t < 1.6 && Math.random() < dt * 26) puff({ x: p.x, y: p.y, z: p.z, s0: .3, s1: 1.7, life: 1.5, f0: rnd(12), c: [.14, .12, .10], al: .4, fi: .03, fo: .2, amb: 1 }); } _q.setFromEuler(_e.set(p.rx, p.ry, 0)); dIM.setMatrixAt(p.i, _m.compose(_z.set(p.x, p.y, p.z), _q, _s.setScalar(p.s))); } dIM.instanceMatrix.needsUpdate = true;
  for (const l of lights) l.i *= Math.exp(-l.k * dt); const srt = [...lights].sort((a, b) => b.i - a.i); real.forEach((r, i) => { const l = srt[i]; r.position.copy(l.p); r.color.setRGB(l.c.x, l.c.y, l.c.z); r.intensity = l.i < .5 ? 0 : l.i * 1.0; }); lights.forEach((l, i) => { mP.uniforms.uLP.value[i].copy(l.p); mP.uniforms.uLC.value[i].copy(l.c).multiplyScalar(l.i * .26); });
  for (let i = shocks.length - 1; i >= 0; i--) { shocks[i].t += dt; if (shocks[i].t > .38) shocks.splice(i, 1); } for (let i = smoke.length - 1; i >= 0; i--) { smoke[i].t += dt; if (smoke[i].t > smoke[i].life) smoke.splice(i, 1); }
}
const order = [];
const vf = new T.Frustum(), vm = new T.Matrix4(), vs = new T.Sphere();
export function upload(cam) { // visible sprites only, sorted back to front for this camera
  const e = cam.matrixWorld.elements, cx = e[12], cy = e[13], cz = e[14], fx = -e[8], fy = -e[9], fz = -e[10]; order.length = 0; vf.setFromProjectionMatrix(vm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  for (const p of P) { if (p.t < 0) continue; const d = (p.x - cx) * fx + (p.y - cy) * fy + (p.z - cz) * fz; if (d < -p.s1) continue; vs.center.set(p.x, p.y, p.z); vs.radius = Math.max(p.s0, p.s1) * .75; if (!vf.intersectsSphere(vs)) continue; p.d = d; order.push(p); } order.sort((a, b) => b.d - a.d); const n = Math.min(order.length, MAX), A = at.iP.array, B = at.iF.array, C = at.iC.array, E = at.iE.array;
  for (let i = 0, q = 0, r = 0; i < n; i++, q += 4, r += 2) { const p = order[i], k = p.t / p.life; A[q] = p.x; A[q + 1] = p.y; A[q + 2] = p.z; A[q + 3] = lerp(p.s0, p.s1, 1 - Math.pow(1 - k, 2.2)); B[q] = p.rot; B[q + 1] = lerp(p.f0, p.f1, p.a ? k : Math.pow(k, .62)); B[q + 2] = p.a; B[q + 3] = p.op; C[q] = p.c[0]; C[q + 1] = p.c[1]; C[q + 2] = p.c[2]; C[q + 3] = p.al * clamp(k / p.fi) * clamp((1 - k) / (1 - p.fo)); E[r] = p.e; E[r + 1] = p.heat * (1 - k); }
  g.instanceCount = n; if (n) for (const k in at) { at[k].clearUpdateRanges(); at[k].addUpdateRange(0, n * at[k].itemSize); at[k].needsUpdate = true; }
  const m = S.length, a = sa.iA.array, b = sa.iB.array, c = sa.iC.array; for (let i = 0, q = 0; i < m; i++, q += 4) { const p = S[i]; a[q] = p.x - p.vx * p.len; a[q + 1] = p.y - p.vy * p.len; a[q + 2] = p.z - p.vz * p.len; a[q + 3] = p.w; b[q] = p.x; b[q + 1] = p.y; b[q + 2] = p.z; b[q + 3] = p.px; c[q] = p.c[0]; c[q + 1] = p.c[1]; c[q + 2] = p.c[2]; c[q + 3] = p.solid ? 1 : 1 - p.t / p.life; } sg.instanceCount = m; if (m) for (const k in sa) { sa[k].clearUpdateRanges(); sa[k].addUpdateRange(0, m * 4); sa[k].needsUpdate = true; }
}
// how much smoke lies between two points (0..1), used by enemy vision
export function smokeBetween(a, b) { let s = 0; const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L2 = dx * dx + dy * dy + dz * dz; for (const p of smoke) { if (p.t < 0) continue; const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy + (p.z - a.z) * dz) / L2), d = Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y, a.z + dz * t - p.z); s += clamp(1.4 - d / p.r) * clamp((p.life - p.t) / 5); } return clamp(s); }
