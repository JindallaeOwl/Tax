import * as T from './three.module.min.js';
export { T };
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return a < 0 ? a + Math.PI : a - Math.PI; };
export const toward = (a, b, s) => Math.abs(b - a) <= s ? b : a + Math.sign(b - a) * s;
export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export function seeded(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
// lattice values are looked up, not rehashed: the detail textures sample the same few thousand points millions of times
const LAT = new Float64Array(65536); for (let i = 0; i < 65536; i++) LAT[i] = hash(i >> 8, i & 255);
const lat = (x, y) => (x | y) >= 0 && x < 256 && y < 256 ? LAT[x << 8 | y] : hash(x, y);
// value noise; p > 0 makes it tile every p cells
export function noise(x, y, p = 0) {
  let i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, I = i + 1, J = j + 1; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  if (p) { i = ((i % p) + p) % p; I = ((I % p) + p) % p; j = ((j % p) + p) % p; J = ((J % p) + p) % p; }
  const a = lat(i, j), b = lat(i, J), c = a + (lat(I, j) - a) * u; return c + (b + (lat(I, J) - b) * u - c) * v;
}
export function fbm(x, y, o = 4, p = 0) { let r = 0, a = .5, n = 0; for (let i = 0; i < o; i++) { r += a * noise(x + i * 17 * (p ? 0 : 1), y, p); n += a; x *= 2; y *= 2; p *= 2; a *= .5; } return r / n; }

// ---------- shared uniforms for every world material
export const U = {
  uThermal: { value: 0 }, uTime: { value: 0 }, uCut: { value: 0 }, uFocus: { value: V() }, uEye: { value: V() },
};

// detail tile: R paint shade, G wear mask, B height
function tile(fn, n = 512) {
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = fn(x / n, y / n), i = (y * n + x) * 4; d[i] = clamp(c[0]) * 255; d[i + 1] = clamp(c[1]) * 255; d[i + 2] = clamp(c[2]) * 255; d[i + 3] = 255; }
  const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const seam = (x, w) => 1 - clamp(Math.min(x, 1 - x) / w);
export const DET = {
  plate: tile((x, y) => {
    const n = fbm(x * 6, y * 6, 5, 6), f = fbm(x * 40, y * 40, 2, 40), st = fbm(x * 48, y * 3, 3, 0) * (1 - seam(x, .02)), s = Math.max(seam(x, .006), seam(y, .006));
    let rv = 0; for (const k of [.03, .97]) { const a = Math.hypot(((x * 12) % 1 - .5) / 12, y - k), b = Math.hypot(x - k, ((y * 12) % 1 - .5) / 12); rv = Math.max(rv, clamp((.0075 - Math.min(a, b)) / .002)); }
    return [.62 + n * .3 + f * .12 - s * .35 - st * .12, clamp((n - .56) * 4 + (f - .5) * .9 + s * .5), .5 + n * .12 + f * .06 - s * .4 + rv * .4];
  }),
  // cockpit enamel: orange peel, handling grime and sparse scratches; no repeating seams
  enamel: tile((x, y) => { const n = fbm(x * 3, y * 3, 6, 3), m = fbm(x * 9 , y * 9, 4, 9), o = fbm(x * 70, y * 70, 2, 70); let sc = 0; for (let i = 0; i < 16; i++) { const a = noise(i, 1) * 6.28, cx = noise(i, 7), cy = noise(i, 13), dx = ((x - cx + 1.5) % 1) - .5, dy = ((y - cy + 1.5) % 1) - .5, u = dx * Math.cos(a) + dy * Math.sin(a), v = -dx * Math.sin(a) + dy * Math.cos(a) + u * u * .4; if (Math.abs(u) < .05 + .09 * noise(i, 3)) sc = Math.max(sc, clamp(1 - Math.abs(v) / .0016) * .8 * noise(x * 60, i)); } return [.48 + n * .34 + m * .16 - clamp((m - .62) * 3) * .25, clamp((n - .70) * 7 * m) + sc, .45 + o * .30 - sc * .3]; }),
  leather: tile((x, y) => { let a = 9, b2 = 9; const k = 26, X = x * k, Y = y * k; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const cx = Math.floor(X) + i, cy = Math.floor(Y) + j, wx = (cx + k) % k, wy = (cy + k) % k, d = Math.hypot(cx + noise(wx, wy + 50) - X, cy + noise(wx + 50, wy) - Y); if (d < a) { b2 = a; a = d; } else if (d < b2) b2 = d; } const e = clamp((b2 - a) * 3), n = fbm(x * 5, y * 5, 5, 5); return [.42 + n * .42 + e * .14, clamp((n - .6) * 3), .3 + e * .4 + n * .1]; }),
  conc: tile((x, y) => {
    const n = fbm(x * 5, y * 5, 6, 5), f = fbm(x * 64, y * 64, 2, 64), cr = 1 - clamp(Math.abs(fbm(x * 4 , y * 4, 4, 4) - .5) * 60), s = seam(y, .008) * .6;
    return [.6 + n * .35 + f * .15 - cr * .28 - s * .3, clamp((n - .62) * 3), .5 + f * .16 + n * .15 - cr * .35 - s * .4];
  }),
  corr: tile((x, y) => {
    const w = Math.sin(x * Math.PI * 2 * 14) * .5 + .5, n = fbm(x * 7, y * 7, 5, 7), st = fbm(x * 64, y * 2, 3, 0), s = seam(y, .006);
    return [.5 + w * .22 + n * .28 - s * .3, clamp((n + st * .5 - .72) * 3.4 + s * .5), w * .75 + n * .1];
  }),
  sand: tile((x, y) => {
    const n = fbm(x * 5, y * 5, 6, 5), g = fbm(x * 90, y * 90, 2, 90), r = Math.sin((y * 16 + fbm(x * 4, y * 4, 3, 4) * 2.2) * Math.PI * 2) * .5 + .5, p = clamp((noise(x * 70, y * 70, 70) - .86) * 9);
    return [.62 + n * .24 + g * .16 - p * .3, p, .3 + r * .16 * n + g * .3 + p * .5];
  }),
};

const headV = `varying float vE; varying vec3 vWP; varying vec3 vOP; varying vec3 vON; varying vec3 vWN;\n`;
const headF = headV + `uniform sampler2D uDet; uniform float uScale, uHeat, uThermal, uTime, uCut, uWear, uDust, uGround; uniform vec3 uRust, uFocus, uEye; uniform vec3 uEdge; vec4 dT; float wearK,edK=0.;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
`;
// Uber material: worn paint, rust, sand accumulation, thermal output. No UVs needed (dominant-axis projection).
export function mat(o = {}) {
  const m = new T.MeshStandardMaterial({ color: o.color ?? 0xffffff, roughness: o.rough ?? .72, metalness: o.metal ?? .25, vertexColors: !!o.vc, side: o.side ?? T.FrontSide, envMapIntensity: o.env ?? 1 });
  if (o.emissive) { m.emissive.set(o.emissive); m.emissiveIntensity = o.ei ?? 1; }
  const u = m.userData.u = { uDet: { value: o.det ?? DET.plate }, uScale: { value: o.scale ?? .4 }, uHeat: { value: o.heat ?? .16 }, uWear: { value: o.wear ?? 1 }, uDust: { value: o.dust ?? .8 }, uGround: { value: o.ground ? 1 : 0 }, uRust: { value: new T.Color(o.rust ?? 0x5a3018) }, uEdge: { value: new T.Color(o.edge ?? 0x6b5a48) }, ...U, ...(o.inside ? { uThermal: { value: 0 }, uCut: { value: 0 } } : {}) };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aE;\n' + (o.piece ? 'attribute vec3 aO;\nattribute float aC;\nvarying float vC;\n' : '') + headV).replace('#include <fog_vertex>', `#include <fog_vertex>
      vE=aE;${o.piece ? 'vC=aC;' : ''}
      vOP=position${o.piece ? '*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz))+aO+(aO.y==0.?vec3(.37,.71,.53)*float(gl_InstanceID):vec3(0.))' : ''}; vON=normal; vec4 wq=vec4(position,1.); vec3 wn=normal;
      #ifdef USE_INSTANCING
        wq=instanceMatrix*wq; wn=mat3(instanceMatrix)*wn;
      #endif
      vWP=(modelMatrix*wq).xyz; vWN=mat3(modelMatrix)*wn;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + (o.piece ? 'varying float vC;\n' : '') + headF)
      .replace('#include <map_fragment>', `
      if(uCut>.5&&uGround<.5){ vec3 ax=uFocus-uEye; float L=length(ax); ax/=L; vec3 q=vWP-uEye; float t=dot(q,ax); float r=length(q-ax*t);
        if(t<L-5. && vWP.y>uFocus.y+2.6 && r<9.){ if(h21(gl_FragCoord.xy)<smoothstep(9.,5.,r)*.93) discard; } }
      vec3 an=abs(vON); vec2 duv = (an.y>an.x&&an.y>an.z)?vOP.xz:(an.x>an.z?vOP.zy:vOP.xy); duv*=uScale; dT=texture2D(uDet,duv);
      float big=vn(vWP.xz*.21+vWP.y*.3); float up=normalize(vWN).y;
      diffuseColor.rgb*=dT.r*1.35*(.86+.28*big);
      ${o.piece ? `if(vC>.01){ vec2 cu=duv/uScale; cu+=(vec2(vn(cu*3.1),vn(cu*3.1+7.))-.5)*.35; float c1=abs(vn(cu*.95)-.5),c2=abs(vn(cu*1.9+31.)-.5); // fractures open up as the wall weakens
        float cr=max(smoothstep(.012+.035*vC,.0,c1),smoothstep(.006+.03*vC,.0,c2)*smoothstep(.3,.7,vC)); diffuseColor.rgb*=1.-.88*cr*smoothstep(0.,.25,vC); }` : ''}
      wearK=smoothstep(.35,.75,dT.g*uWear*(.6+.8*big));
      diffuseColor.rgb=mix(diffuseColor.rgb,uRust*(.6+dT.r*.7),wearK); edK=vE*smoothstep(.42,.74,dT.r*.55+vn(vOP.xy*uScale*17.+vOP.z*uScale*23.)*.62)*uWear; diffuseColor.rgb=mix(diffuseColor.rgb,uEdge*(.6+dT.r*.6),clamp(edK,0.,1.)*.85);
      float du=uDust*clamp(smoothstep(.35,.95,up)*(.35+.65*vn(vOP.xz*1.7))+smoothstep(2.6,0.,vWP.y)*.45*(.5+.5*big),0.,1.)*(1.-wearK*.4);
      vec3 sandC=vec3(.50,.345,.205);
      if(uGround>.5){ float a=vn(vWP.xz*.035),b=vn(vWP.xz*.11+9.)*.7+vn(vWP.xz*.47)*.3,f=smoothstep(215.,60.,abs(vWP.z))*smoothstep(290.,215.,abs(vWP.x)); edK=0.;
        float g=clamp(f*(.45+1.*a)+vE*1.1+.1-.42*b,0.,1.); vec3 grav=mix(vec3(.138,.098,.068),vec3(.062,.045,.033),smoothstep(.1,.9,vE)); diffuseColor.rgb=mix(sandC*(.45+.62*b),grav*(.7+.6*b),g*.85)*dT.r*1.5;
        float oil=smoothstep(.66,.92,vn(vWP.xz*.13+40.)*.72+vn(vWP.xz*.7)*.22+vn(vWP.xz*2.9)*.12)*clamp(f*.35+vE*.75,0.,1.); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.048,.036,.027),oil*.85); wearK=oil; }
      else diffuseColor.rgb=mix(diffuseColor.rgb,sandC*.85,du*.72);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=roughness; if(uGround>.5) roughnessFactor=mix(.96,.5,wearK); else roughnessFactor=clamp(mix(roughness+(.7-dT.r)*.35,.88,max(wearK,du*.8)),.18,1.);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor=mix(metalness*(1.-du*.8)*(1.-wearK*.6),.75,clamp(edK,0.,1.)*.8);`)
      .replace('#include <normal_fragment_maps>', `{ float H=dT.b*${(o.bump ?? .035).toFixed(4)}/max(uScale,.01)*.4; vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal),r2=cross(normal,sx); float det=dot(sx,r1); vec3 g=sign(det)*(dFdx(H)*r1+dFdy(H)*r2); float fd=1./(1.+vViewPosition.z*vViewPosition.z*.0006); normal=normalize(abs(det)*normal-g*fd); }`)
      .replace('#include <opaque_fragment>', `
      if(uThermal>.5){ float n=dot(normal,normalize(vViewPosition)); float base=uHeat*(.72+.28*n)+dT.r*.05+max(up,0.)*.05; vec3 tn=normalize(vWN); if(uGround>.5) base=.14+.16*(dot(tn,vec3(-.62,.5,.46))-.5)+dT.r*.05-vE*.035; else if(uHeat<.25) base+=.05*dot(tn,vec3(-.62,.5,.46)); outgoingLight=vec3(base); }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'w' + (o.bump ?? .035) + (o.piece ? 'p' : '');
  return m;
}
export const setHeat = (m, h) => { m.userData.u.uHeat.value = h; };

// ---------- geometry batching
const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _n = new T.Matrix3(), _v = V();
export class Batch {
  constructor() { this.p = []; this.n = []; this.c = []; this.e = []; }
  add(g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, col = 0xffffff) {
    _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')); return this.addM(g, _m.compose(V(x, y, z), _q, V(1, 1, 1)), col);
  }
  addM(g, m, col = 0xffffff) {
    if (g.index) { const ed = g.userData.edge; g = g.toNonIndexed(); g.userData.edge = ed; } _n.getNormalMatrix(m); const c = new T.Color(col), P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) { _v.fromBufferAttribute(P, i).applyMatrix4(m); this.p.push(_v.x, _v.y, _v.z); _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize(); this.n.push(_v.x, _v.y, _v.z); this.c.push(c.r, c.g, c.b); if (g.userData.edge) { const m = Math.max(Math.abs(N.getX(i)), Math.abs(N.getY(i)), Math.abs(N.getZ(i))); this.e.push(m > .995 ? 0 : 1); } else this.e.push(0); }
    return this;
  }
  box(w, h, d, x, y, z, col, ry = 0, rx = 0, rz = 0, b = 0) { return this.add(b ? cbox(w, h, d, b) : new T.BoxGeometry(w, h, d), x, y, z, rx, ry, rz, col); }
  cyl(r0, r1, h, x, y, z, col, seg = 12, rx = 0, ry = 0, rz = 0) { return this.add(new T.CylinderGeometry(r0, r1, h, seg), x, y, z, rx, ry, rz, col); }
  beam(a, b, w, col, h = w) { const d = V().subVectors(b, a), L = d.length(); d.normalize(); const m = new T.Matrix4().lookAt(V(), d, Math.abs(d.y) > .99 ? V(1, 0, 0) : V(0, 1, 0)); m.setPosition((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return this.addM(new T.BoxGeometry(w, h, L), m, col); }
  pipe(pts, r, col, seg = 8) {
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], d = V().subVectors(b, a), L = d.length(), q = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()); this.addM(new T.CylinderGeometry(r, r, L, seg, 1, true), new T.Matrix4().compose(V((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), q, V(1, 1, 1)), col); if (i) this.addM(new T.SphereGeometry(r * 1.12, seg, 6), new T.Matrix4().setPosition(a), col); }
    return this;
  }
  geo() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setAttribute('aE', new T.Float32BufferAttribute(this.e, 1)); g.computeBoundingSphere(); return g; }
  // split into spatial cells so off-screen parts of the map are culled
  chunks(m, size = 44) {
    const cells = new Map(), out = []; for (let i = 0; i < this.p.length; i += 9) { const x = (this.p[i] + this.p[i + 3] + this.p[i + 6]) / 3, z = (this.p[i + 2] + this.p[i + 5] + this.p[i + 8]) / 3, k = Math.floor(x / size) + ',' + Math.floor(z / size); let c = cells.get(k); if (!c) cells.set(k, c = new Batch()); for (let j = 0; j < 9; j++) { c.p.push(this.p[i + j]); c.n.push(this.n[i + j]); c.c.push(this.c[i + j]); } for (let j = 0; j < 3; j++) c.e.push(this.e[i / 3 + j]); }
    for (const c of cells.values()) out.push(c.mesh(m)); return out;
  }
  mesh(m, shadow = true) { const o = new T.Mesh(this.geo(), m); o.castShadow = o.receiveShadow = shadow; return o; }
}
// chamfered box: the chunky moulded look depends on edges catching light
const cb = new Map();
export function cbox(w, h, d, b = .03) {
  const k = [w, h, d, b].join(); if (cb.has(k)) return cb.get(k); b = Math.min(b, w / 2.01, h / 2.01, d / 2.01);
  const X = w / 2, Y = h / 2, Z = d / 2, p = [];
  const quad = (a, b2, c, e) => { const n = V().crossVectors(V().subVectors(b2, a), V().subVectors(c, a)); const mid = V().add(a).add(c); const o = n.dot(mid) < 0 ? [a, c, b2, a, e, c] : [a, b2, c, a, c, e]; p.push(...o); };
  const tri = (a, b2, c) => { const n = V().crossVectors(V().subVectors(b2, a), V().subVectors(c, a)); p.push(...(n.dot(a) < 0 ? [a, c, b2] : [a, b2, c])); };
  for (const s of [-1, 1]) {
    quad(V(s * X, -Y + b, -Z + b), V(s * X, Y - b, -Z + b), V(s * X, Y - b, Z - b), V(s * X, -Y + b, Z - b));
    quad(V(-X + b, s * Y, -Z + b), V(X - b, s * Y, -Z + b), V(X - b, s * Y, Z - b), V(-X + b, s * Y, Z - b));
    quad(V(-X + b, -Y + b, s * Z), V(X - b, -Y + b, s * Z), V(X - b, Y - b, s * Z), V(-X + b, Y - b, s * Z));
    for (const t of [-1, 1]) {
      quad(V(s * X, t * (Y - b), -Z + b), V(s * (X - b), t * Y, -Z + b), V(s * (X - b), t * Y, Z - b), V(s * X, t * (Y - b), Z - b));
      quad(V(s * X, -Y + b, t * (Z - b)), V(s * (X - b), -Y + b, t * Z), V(s * (X - b), Y - b, t * Z), V(s * X, Y - b, t * (Z - b)));
      quad(V(-X + b, s * Y, t * (Z - b)), V(-X + b, s * (Y - b), t * Z), V(X - b, s * (Y - b), t * Z), V(X - b, s * Y, t * (Z - b)));
      for (const r of [-1, 1]) tri(V(s * X, t * (Y - b), r * (Z - b)), V(s * (X - b), t * Y, r * (Z - b)), V(s * (X - b), t * (Y - b), r * Z));
    }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p.flatMap(v => [v.x, v.y, v.z]), 3)); g.computeVertexNormals(); g.userData.edge = true; cb.set(k, g); return g;
}
// solid between two horizontal polygons of equal vertex count ([x,z] lists, counter order free)
export function loft(lo, hi, y0, y1) {
  const p = [], n = lo.length, L = (q, y) => V(q[0], y, q[1]), ctr = V(0, (y0 + y1) / 2, 0); for (const q of lo) { ctr.x += q[0] / n; ctr.z += q[1] / n; }
  const tri = (a, b, c) => { const nn = V().crossVectors(V().subVectors(b, a), V().subVectors(c, a)); p.push(...(nn.dot(V().subVectors(a, ctr)) < 0 ? [a, c, b] : [a, b, c])); };
  const yy = (y, q) => Array.isArray(y) ? y[q] : y;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = L(lo[i], yy(y0, i)), b = L(lo[j], yy(y0, j)), c = L(hi[j], yy(y1, j)), d = L(hi[i], yy(y1, i)); ctr.y = (a.y + d.y) / 2; tri(a, b, c); tri(a, c, d); }
  for (let i = 1; i < n - 1; i++) { ctr.y = 1e3; tri(L(lo[0], yy(y0, 0)), L(lo[i], yy(y0, i)), L(lo[i + 1], yy(y0, i + 1))); ctr.y = -1e3; tri(L(hi[0], yy(y1, 0)), L(hi[i], yy(y1, i)), L(hi[i + 1], yy(y1, i + 1))); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p.flatMap(v => [v.x, v.y, v.z]), 3)); g.computeVertexNormals(); return g;
}
