// sculpt.bin -> simplified meshes -> game/tex/sculpt.json.  usage: node bake/decimate.mjs
import fs from 'fs'; import { MeshoptSimplifier as M, MeshoptEncoder as O } from 'meshoptimizer';
await M.ready; await O.ready;
// largest allowed surface deviation in metres (Regularize keeps long thin triangles out of the shading)
const ERR = { grip: .00044, trig: .0004, point: .00044, sleeve: .0008, yoke: .0004, breech: .0005, block: .0003 };
const f = fs.readFileSync('bake/sculpt.bin'), b = new Uint8Array(f), dv = new DataView(b.buffer, b.byteOffset, b.length), out = []; let o = 4;
const al = () => { while (o % 4) o++; }, u32 = v => { const q = Buffer.alloc(4); q.writeUInt32LE(v); out.push(q); }, put = a => { const q = Buffer.from(a.buffer, a.byteOffset, a.byteLength); out.push(q, Buffer.alloc((4 - q.length % 4) % 4)); };
u32(dv.getUint32(0, true));
for (let k = dv.getUint32(0, true); k--;) {
  const head = b.slice(o, o + 16), name = Buffer.from(head).toString().replace(/\0+$/, ''); o += 16; const nv = dv.getUint32(o, true), ni = dv.getUint32(o + 4, true); o += 8; const box = b.slice(o, o + 16), S = dv.getFloat32(o + 12, true); o += 16;
  const p = new Int16Array(b.slice(o, o + nv * 6).buffer); o += nv * 6; al(); const n = new Int8Array(b.slice(o, o + nv * 3).buffer); o += nv * 3; al(); const c = b.slice(o, o + nv * 3); o += nv * 3; al(); const a = b.slice(o, o + nv * 4); o += nv * 4; al();
  const ix = new Uint32Array(ni), len = dv.getUint32(o, true); o += 4; let q = o, pr = 0; for (let i = 0; i < ni; i++) { let z = 0, s = 0, v; do { v = b[q++]; z |= (v & 127) << s; s += 7; } while (v & 128); pr += (z >>> 1) ^ -(z & 1); ix[i] = pr; } o += len; al();
  const P = Float32Array.from(p, v => v / 32767 * S), A = new Float32Array(nv * 8); for (let i = 0; i < nv; i++) { for (let j = 0; j < 3; j++) { A[i * 8 + j] = n[i * 3 + j] / 127; A[i * 8 + 3 + j] = c[i * 3 + j] / 255; } A[i * 8 + 6] = a[i * 4] / 255; A[i * 8 + 7] = a[i * 4 + 1] / 255; }
  const w = ERR[name] * 1.6, [r] = M.simplifyWithAttributes(ix, P, 3, A, 8, [w, w, w, w * 2, w * 2, w * 2, w, w], null, 3, ERR[name], ['ErrorAbsolute', 'RegularizeLight']);
  const [map, cnt] = O.reorderMesh(r, true, true), np = new Int16Array(cnt * 3), nn = new Int8Array(cnt * 3), nc = new Uint8Array(cnt * 3), na = new Uint8Array(cnt * 4); for (let i = 0; i < nv; i++) { const t = map[i]; if (t == 0xffffffff) continue; np.set(p.subarray(i * 3, i * 3 + 3), t * 3); nn.set(n.subarray(i * 3, i * 3 + 3), t * 3); nc.set(c.subarray(i * 3, i * 3 + 3), t * 3); na.set(a.subarray(i * 4, i * 4 + 4), t * 4); }
  const vb = []; pr = 0; for (const v of r) { const d = v - pr; pr = v; let z = d < 0 ? -d * 2 - 1 : d * 2; while (z > 127) { vb.push(z % 128 | 128); z = Math.floor(z / 128); } vb.push(z); }
  out.push(Buffer.from(head)); u32(cnt); u32(r.length); out.push(Buffer.from(box)); for (const x of [np, nn, nc, na]) put(x); u32(vb.length); put(Uint8Array.from(vb)); console.log(name, ni / 3, '->', r.length / 3);
}
fs.writeFileSync('game/tex/sculpt.json', JSON.stringify({ format: 'int16 mesh pack, see js/sculpt.js', data: Buffer.concat(out).toString('base64') }));
