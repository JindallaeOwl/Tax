// Loads the sculpted meshes (gloved hands, control yoke, gun breech). Baked per vertex: colour, AO, edge wear, metalness, roughness.
import { T } from './util.js';
export const parts = {};
export async function load() {
  const j = await (await fetch('tex/sculpt.json')).json(), s = atob(j.data), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); const dv = new DataView(b.buffer); let o = 4; const al = () => { while (o % 4) o++; };
  for (let k = dv.getUint32(0, true); k--;) {
    const name = String.fromCharCode(...b.slice(o, o + 16)).replace(/\0+$/, ''); o += 16; const nv = dv.getUint32(o, true), ni = dv.getUint32(o + 4, true); o += 8; const c = [0, 4, 8, 12].map(q => dv.getFloat32(o + q, true)); o += 16;
    const p = new Int16Array(b.buffer, o, nv * 3); o += nv * 6; al(); const n = new Int8Array(b.buffer, o, nv * 3); o += nv * 3; al(); const col = b.slice(o, o + nv * 3); o += nv * 3; al(); const aux = b.slice(o, o + nv * 4); o += nv * 4; al(); const ix = new Uint32Array(ni), vb = dv.getUint32(o, true); o += 4; let q = o, pr = 0; for (let i = 0; i < ni; i++) { let z = 0, sh = 0, c; do { c = b[q++]; z |= (c & 127) << sh; sh += 7; } while (c & 128); pr += (z >>> 1) ^ -(z & 1); ix[i] = pr; } o += vb; al();
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3); for (let i = 0; i < nv * 3; i++) { P[i] = p[i] / 32767 * c[3] + c[i % 3]; N[i] = n[i] / 127; C[i] = Math.pow(col[i] / 255, 2.2); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('color', new T.BufferAttribute(C, 3)); g.setAttribute('aux', new T.BufferAttribute(aux, 4, true)); g.setIndex(new T.BufferAttribute(ix, 1)); parts[name] = g;
  }
}
// mirrored copy for the left hand
export function mirror(g) { const m = g.clone(); for (const k of ['position', 'normal']) { const a = m.attributes[k]; for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)); } const x = m.index; for (let i = 0; i < x.count; i += 3) { const t = x.getX(i + 1); x.setX(i + 1, x.getX(i + 2)); x.setX(i + 2, t); } return m; }
// object-space triplanar grain on top of the baked data
export function skin(tex, o = {}) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: o.env ?? 1 }), u = { uG: { value: tex }, uS: { value: o.scale ?? 9 }, uB: { value: o.bump ?? .0012 }, uW: { value: o.wear ?? 1 } };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aux; varying vec4 vA; varying vec3 vOP,vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA=aux; vOP=position; vON=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vA; varying vec3 vOP,vON; uniform sampler2D uG; uniform float uS,uB,uW; vec4 tG; float wK;').replace('#include <color_fragment>', `#include <color_fragment>
      vec3 bw=pow(abs(normalize(vON)),vec3(5.)); bw/=bw.x+bw.y+bw.z; tG=texture2D(uG,vOP.zy*uS)*bw.x+texture2D(uG,vOP.xz*uS)*bw.y+texture2D(uG,vOP.xy*uS)*bw.z; vec4 lo=texture2D(uG,(vOP.xy+vOP.z)*uS*.17);
      wK=smoothstep(.42,.80,vA.y*uW*(.55+lo.r*.9)+(tG.g-.35)*.30*step(.01,vA.y)); diffuseColor.rgb*=.55+tG.r*.75; diffuseColor.rgb*=.80+.45*lo.r; float hard=step(.2,vA.z); vec3 worn=mix(diffuseColor.rgb*2.1+.012,vec3(.36,.33,.28)*(.6+tG.r*.7),hard); diffuseColor.rgb=mix(diffuseColor.rgb,worn,wK*mix(.55,.9,hard)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.030,.021,.013),(1.-vA.x)*.62); diffuseColor.rgb*=mix(.35,1.,vA.x);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vA.w+(.6-tG.r)*.35-wK*.18+(1.-vA.x)*.2,.2,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=clamp(vA.z+wK*step(.2,vA.z)*.55,0.,1.)*mix(.4,1.,vA.x);')
      .replace('#include <normal_fragment_maps>', `{ float H=tG.b*uB; vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx); float dt=dot(sx,r1); vec3 g=sign(dt)*(dFdx(H)*r1+dFdy(H)*r2); normal=normalize(abs(dt)*normal-g); }`).replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=vA.x; reflectedLight.indirectSpecular*=vA.x*vA.x;'); };
  m.customProgramCacheKey = () => 'sculpt'; return m;
}
