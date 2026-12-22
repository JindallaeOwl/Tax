// Breakable masonry: wall panels shatter into rigid bodies, unsupported neighbours topple over.
import { T, V, mat, DET, clamp, rnd } from './util.js';
import { scene, ground, groundN, houses, reblock, lumpOut, sat, mPiece, unitBox, unitTube } from './world.js';
import * as FX from './fx.js';
import * as SND from './audio.js';
const POOL = 300, G = 9.8, bodies = [], queue = [], C0 = new T.Color(), _m = new T.Matrix4(), _q = new T.Quaternion(), _p = V(), _s = V(), _n = V(), ZERO = new T.Matrix4().makeScale(0, 0, 0);
// three broken-block shapes, each filling roughly a unit cube
const mkPool = (g, m, n) => { const o = new T.InstancedMesh(g, m, n); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.count = 0; for (let i = 0; i < n; i++) o.setColorAt(i, C0.set(0xffffff)); scene.add(o); return { m: o, own: [], next: 0, n }; };
export const plates = mkPool(unitBox, mPiece, 150), tubes = mkPool(unitTube, mPiece, 12), events = { hurt() { } }, hooks = [];
const pools = [1, 2, 3].map(k => {
  const g = new T.BoxGeometry(1, 1, 1, 2, 2, 2).toNonIndexed(), a = g.attributes.position, h = (x, y, z, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 53.3 + k * 17.9) * 43758.5; return v - Math.floor(v); };
  for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), e = (Math.abs(x) > .4) + (Math.abs(y) > .4) + (Math.abs(z) > .4), f = e == 3 ? .74 + .24 * h(x, y, z, 1) : e == 2 ? .86 + .16 * h(x, y, z, 2) : 1; a.setXYZ(i, x * f + (h(x, y, z, 3) - .5) * .14, y * f + (h(x, y, z, 4) - .5) * .14, z * f + (h(x, y, z, 5) - .5) * .14); }
  g.computeVertexNormals(); return mkPool(g, mat({ det: DET.conc, metal: 0, rough: .95, scale: .4, rust: 0x5d5042, dust: .35, heat: .16, piece: 1 }), POOL);
});
const dirty = new Set();
function write(b) { if (b.gone) return; b.m.setMatrixAt(b.i, _m.compose(_p.set(b.x, b.y, b.z), b.q, _s.set(b.hx * 2, b.hy * 2, b.hz * 2))); dirty.add(b.m); }
function body(m, i, hx, hy, hz, x, y, z, q) { const r = Math.cbrt(hx * hy * hz) * 1.05, mass = hx * hy * hz * 8, b = { m, i, hx, hy, hz, r, im: 1 / mass, ii: 1 / (mass * (hx * hx + hy * hy + hz * hz) * .5), x, y, z, q: q.clone(), vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, sleep: 0, calm: 0, t: 0, big: hx * hy * hz * 8 > .85, col: 0 }; bodies.push(b); return b; }
function chunk(hx, hy, hz, x, y, z, q, col) { const b = piece(pools[Math.random() * 3 | 0], hx * 1.04, hy * 1.04, hz * 1.04, x, y, z, q, col); b.stone = 1; return b; }
const fresh = [];
export function piece(P, hx, hy, hz, x, y, z, q, col) {
  const i = P.next; P.next = (i + 1) % P.n; const old = P.own[i]; if (old) { old.gone = 1; const k = bodies.indexOf(old); if (k >= 0) { bodies[k] = bodies.at(-1); bodies.pop(); } }
  const b = body(P.m, i, hx, hy, hz, x, y, z, q); P.own[i] = b; b.big = false; b.col = col; P.m.count = Math.max(P.m.count, i + 1); C0.set(col).multiplyScalar(rnd(.82, 1.08)); P.m.setColorAt(i, C0); P.m.instanceColor.needsUpdate = true; write(b); fresh.push(b); return b;
}
// hand an instance of a standing structure over to the simulation
export function adopt(m, i, hx, hy, hz, p, q) { const b = body(m, i, hx, hy, hz, p.x, p.y, p.z, q); b.big = false; return b; }
export function drop(b) { b.gone = 1; const k = bodies.indexOf(b); if (k >= 0) { bodies[k] = bodies.at(-1); bodies.pop(); } }
// waking a piece also wakes whatever was resting on it, so nothing is left hanging in the air
function wake(b) { if (!b.sleep) return; b.sleep = b.calm = 0; b.t = Math.min(b.t, 8); const R = b.r + 1; for (const o of bodies) if (o.sleep && !o.cr && o.y > b.y + .08 && Math.abs(o.x - b.x) < R + o.hz && Math.abs(o.z - b.z) < R + o.hz && o.y - b.y < R + .5) wake(o); }
const wakeNear = (x, z, r) => { for (const o of bodies) if (o.sleep && !o.cr && Math.hypot(o.x - x, o.z - z) < r) { o.sleep = o.calm = 0; o.t = Math.min(o.t, 8); } };
let busy = 0;
// split a panel into blocks; f(block, offset from the panel centre) sets their motion
function shatter(p, f) {
  const cell = busy > 260 ? 1.5 : busy > 140 ? 1.15 : .85, sz = [p.hx * 2, p.hy * 2, p.hz * 2], n = sz.map(v => Math.max(1, Math.round(v / cell)));
  for (let a = 0; a < n[0]; a++) for (let b = 0; b < n[1]; b++) for (let c = 0; c < n[2]; c++) { const o = V(((a + .5) / n[0] - .5) * sz[0], ((b + .5) / n[1] - .5) * sz[1], ((c + .5) / n[2] - .5) * sz[2]).applyQuaternion(p.q), k = chunk(sz[0] / n[0] / 2, sz[1] / n[1] / 2, sz[2] / n[2] / 2, p.x + o.x, p.y + o.y, p.z + o.z, p.q, p.col); f(k, o); busy++; }
}
const dust = (x, y, z, k, vx = 0, vz = 0) => FX.puff({ x: x + rnd(-.8, .8), y, z: z + rnd(-.8, .8), vx: vx + rnd(-1.6, 1.6), vy: rnd(.3, 2), vz: vz + rnd(-1.6, 1.6), s0: 1.1 * k, s1: rnd(4.5, 7.5) * k, life: rnd(2.4, 5), f0: rnd(14), c: [.56, .49, .40], al: .5, drag: 1.7, fi: .03, fo: .35 });
function release(s, dx, dz) { // take the segment out of the building
  s.live = 0; if (s.o) s.o.live = 0; reblock(s.x, s.z); wakeNear(s.x, s.z, 2.6); const h = s.house; h.down++; const L = h.segs, i = L.indexOf(s);
  for (const e of [-1, 1]) { const q = L[(i + e + L.length) % L.length]; if (!q.live || q.h < 1.6 || q.due) continue; const other = L[(i + 2 * e + L.length) % L.length]; if (other.live) hitSeg(q, q.max * rnd(.05, .2), dx, dz, 2, 1); else if (Math.random() < .6) { q.due = 1; queue.push({ s: q, t: rnd(.12, .6), dx, dz }); } }
  for (const b of h.beams) if (!b.free && (b.seg == s || h.down > L.length * .45)) { b.free = 1; const k = body(h.mesh, b.i, ...b.size.map(v => v / 2), b.p.x, b.p.y, b.p.z, b.q); k.wx = rnd(-.4, .4); k.wz = rnd(-.4, .4); k.big = false; }
}
const _st = {}, RAM = .085, _r = new T.Quaternion(), _a = V();
// wear a wall down; it cracks and leans away from the blow, and only falls once its strength is gone
export function hitSeg(s, dmg, dx, dz, sp, quiet) {
  if (!s.live || dmg <= 0) return false; s.hp -= dmg; if (s.hp <= 0) { breakSeg(s, dx, dz, sp); return true; }
  const k = 1 - s.hp / s.max, M = s.house.mesh, lean = (k - (s.lean || 0)) * .075; s.lean = k; _r.setFromAxisAngle(_a.set(dz, 0, -dx), lean);
  for (const p of s.parts) { p.p.x -= s.x; p.p.y -= s.y; p.p.z -= s.z; p.p.applyQuaternion(_r); p.p.x += s.x; p.p.y += s.y; p.p.z += s.z; p.q.premultiply(_r); M.setMatrixAt(p.i, _m.compose(p.p, p.q, _s.set(...p.size))); M.geometry.attributes.aC.array[p.i] = k; } M.geometry.attributes.aC.needsUpdate = true; dirty.add(M);
  if (!quiet) { const n = Math.min(5, 1 + dmg * 2 | 0); for (let i = 0; i < n; i++) { const r = rnd(.07, .17), b = chunk(r, r * .8, r, s.x - dx * .5 + rnd(-.7, .7), s.y + rnd(.6, Math.max(1, Math.min(s.h, 3.4))), s.z - dz * .5 + rnd(-.7, .7), s.parts[0].q, s.parts[0].col); b.vx = -dx * rnd(.5, 2.5) + rnd(-1, 1); b.vz = -dz * rnd(.5, 2.5) + rnd(-1, 1); b.vy = rnd(0, 2); b.wx = rnd(-5, 5); b.wz = rnd(-5, 5); } dust(s.x - dx * .5, s.y + rnd(.5, 2.4), s.z - dz * .5, .6); SND.play('crumble', { x: s.x, y: s.y, z: s.z }, .3); }
  return false;
}
export function breakSeg(s, dx, dz, sp) {
  if (!s.live) return; release(s, dx, dz);
  for (const p of s.parts) { s.house.mesh.setMatrixAt(p.i, ZERO); dirty.add(s.house.mesh); shatter({ hx: p.size[0] / 2, hy: p.size[1] / 2, hz: p.size[2] / 2, x: p.p.x, y: p.p.y, z: p.p.z, q: p.q, col: p.col }, k => { const u = Math.max(0, k.y - s.y - 1.6), f = Math.exp(-u * .55) * rnd(.55, 1.15); k.vx = dx * sp * f + rnd(-.9, .9); k.vz = dz * sp * f + rnd(-.9, .9); k.vy = rnd(0, .28) * sp * f; k.wx = rnd(-1, 1) * (1 + sp * .5) * f; k.wy = rnd(-1, 1) * sp * .3; k.wz = rnd(-1, 1) * (1 + sp * .5) * f; }); }
  const n = Math.min(6, 2 + s.h * .6); for (let i = 0; i < n; i++) dust(s.x, s.y + rnd(.3, Math.min(s.h, 4)), s.z, .8 + s.h * .04, dx * sp * .4, dz * sp * .4); SND.play('crumble', { x: s.x, y: s.y, z: s.z }, clamp(.35 + s.h * .1, .3, 1.1));
}
function topple(s, dx, dz) { // the whole panel tips over its foot and breaks where it lands
  if (!s.live) return; release(s, dx, dz); let nx = Math.sin(s.ry), nz = Math.cos(s.ry); if (nx * dx + nz * dz < 0) { nx = -nx; nz = -nz; } if (Math.random() < .2) { nx = -nx; nz = -nz; } const w = rnd(.45, .8);
  for (const p of s.parts) { const b = body(s.house.mesh, p.i, p.size[0] / 2, p.size[1] / 2, p.size[2] / 2, p.p.x, p.p.y, p.p.z, p.q), h = p.p.y - s.y; b.col = p.col; b.wx = nz * w; b.wz = -nx * w; b.vx = nx * w * h; b.vz = nz * w * h; b.tip = 1; } dust(s.x, s.y + s.h * .7, s.z, .6);
}
export function blast(p, r, sp = 9, src = null) {
  for (const f of hooks) f(p, r, sp, src);
  for (const h of houses) { if (Math.hypot(h.x - p.x, h.z - p.z) > h.r + r) continue; for (const s of h.segs) { if (!s.live || p.y > s.y + s.h + 1.5) continue; const dx = s.x - p.x, dz = s.z - p.z, d = Math.hypot(dx, dz) || .1; if (d < r) hitSeg(s, sp * .5 * (1 - d / r), dx / d, dz / d, sp * (1 - d / r) + 2); } }
  for (const b of bodies) { const dx = b.x - p.x, dy = b.y - p.y + .8, dz = b.z - p.z, d = Math.hypot(dx, dy, dz) || .1; if (d > r * 1.5) continue; const k = sp * (1 - d / r / 1.5) * Math.min(1, .5 * Math.sqrt(b.im) + .35); b.vx += dx / d * k; b.vy += dy / d * k; b.vz += dz / d * k; b.wx += rnd(-3, 3); b.wz += rnd(-3, 3); wake(b); b.t = Math.min(b.t, 8); b.cr = 0; }
}
// hull against standing walls: at speed it goes straight through, from a standstill the engine has to lean on it first
export function ram(mv, dt) {
  if (Math.abs(mv.v) < .05 && !mv.thr) return; const sn = Math.sin(mv.yaw), cs = Math.cos(mv.yaw), sg = Math.sign(mv.v || mv.thr);
  for (const h of houses) { if (Math.hypot(h.x - mv.x, h.z - mv.z) > h.r + 5.5) continue;
    for (const s of h.segs) { if (!s.live) continue; const ex = s.x - mv.x, ez = s.z - mv.z; if (ex * ex + ez * ez > 38) continue; const c = Math.cos(s.ry), q = Math.sin(s.ry); let hit = false;
      hit = !!sat({ x: mv.x, z: mv.z, c: cs, s: sn, hx: 2.06, hz: 4.16 }, { x: s.x, z: s.z, c, s: q, hx: s.w / 2, hz: .3 }, _st) && ((s.x - mv.x) * sn + (s.z - mv.z) * cs) * sg < 1; // only what lies in the direction of travel
      if (!hit) continue; const v = Math.abs(mv.v); const e = v * v * RAM, need = s.hp; if (v < 1.1) { if (mv.thr) { s.dt = (s.dt || 0) + dt; if (s.dt > .4) { hitSeg(s, .85 * s.dt * mv.power, -sn * sg, -cs * sg, 1.6, Math.random() < .5); s.dt = 0; } } continue; }
      // the blow spends the hull's kinetic energy: whatever the wall soaks up is speed lost
      const down = hitSeg(s, e, -sn * sg, -cs * sg, Math.max(1.6, v * .85)), k = down ? 1 - Math.sqrt(Math.max(.02, 1 - need / e)) : .9; mv.v *= 1 - k; mv.pv -= sg * k * .35; mv.rv += rnd(-1, 1) * k * .4; mv.onWall?.(k, v); } }
}
const DX = [-1, 1], cells = new Map(), key = (x, z) => Math.floor(x / 1.5) * 8192 + Math.floor(z / 1.5);
function contact(b, rx, ry, rz, nx, ny, nz, e, mu) { // impulse at one point against something immovable
  const vx = b.vx + b.wy * rz - b.wz * ry, vy = b.vy + b.wz * rx - b.wx * rz, vz = b.vz + b.wx * ry - b.wy * rx, vn = vx * nx + vy * ny + vz * nz; if (vn >= 0) return 0;
  const cx = ry * nz - rz * ny, cy = rz * nx - rx * nz, cz = rx * ny - ry * nx, j = -(1 + (vn < -1 ? e : 0)) * vn / (b.im + (cx * cx + cy * cy + cz * cz) * b.ii); let tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz; const tl = Math.hypot(tx, ty, tz); let jx = nx * j, jy = ny * j, jz = nz * j;
  if (tl > 1e-4) { tx /= tl; ty /= tl; tz /= tl; const ax = ry * tz - rz * ty, ay = rz * tx - rx * tz, az = rx * ty - ry * tx, jt = Math.min(mu * j, tl / (b.im + (ax * ax + ay * ay + az * az) * b.ii)); jx -= tx * jt; jy -= ty * jt; jz -= tz * jt; }
  b.vx += jx * b.im; b.vy += jy * b.im; b.vz += jz * b.im; b.wx += (ry * jz - rz * jy) * b.ii; b.wy += (rz * jx - rx * jz) * b.ii; b.wz += (rx * jy - ry * jx) * b.ii; return -vn;
}
function sub(dt, list) {
  for (const b of list) { if (b.gone) continue; b.t += dt; b.vy -= G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const w = Math.hypot(b.wx, b.wy, b.wz); if (w > 13) { const k = 13 / w; b.wx *= k; b.wy *= k; b.wz *= k; } _q.set(b.wx * dt / 2, b.wy * dt / 2, b.wz * dt / 2, 0).multiply(b.q); b.q.x += _q.x; b.q.y += _q.y; b.q.z += _q.z; b.q.w += _q.w; b.q.normalize();
    b.on = 0; const R = Math.hypot(b.hx, b.hy, b.hz), g0 = ground(b.x, b.z); if (b.y - g0 < R + .8) {
      groundN(b.x, b.z, _n); const nx = _n.x, ny = _n.y, nz = _n.z, { x, y, z, w: qw } = b.q, ax = (1 - 2 * (y * y + z * z)) * b.hx, ay = 2 * (x * y + z * qw) * b.hx, az = 2 * (x * z - y * qw) * b.hx, bx = 2 * (x * y - z * qw) * b.hy, by = (1 - 2 * (x * x + z * z)) * b.hy, bz = 2 * (y * z + x * qw) * b.hy, cx = 2 * (x * z + y * qw) * b.hz, cy = 2 * (y * z - x * qw) * b.hz, cz = (1 - 2 * (x * x + y * y)) * b.hz; let deep = 0, hit = 0;
      for (const i of DX) for (const j of DX) for (const k of DX) { const rx = ax * i + bx * j + cx * k, ry = ay * i + by * j + cy * k, rz = az * i + bz * j + cz * k, d = (ground(b.x + rx, b.z + rz) + .04 - b.y - ry) * ny; if (d <= 0) continue; deep = Math.max(deep, d); b.on++; hit = Math.max(hit, contact(b, rx, ry, rz, nx, ny, nz, .18, .7)); }
      if (deep > .02) { b.y += (deep - .01) * .5; }
      if (hit > 2.6 && b.big && !b.done) { b.done = 1; broken.push(b); }
      else if (hit > 3.5 && Math.random() < .25) dust(b.x, b.y, b.z, .4);
    } }
  // blocks rest on each other: treated as rounded lumps, so heaps form instead of everything lying flat
  for (const b of list) { if (b.gone || b.big) continue; const i = Math.floor(b.x / 1.5), j = Math.floor(b.z / 1.5); for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) { const c = cells.get((i + u) * 8192 + j + v); if (c) for (const o of c) { if (o === b || (!o.sleep && o.i + o.m.id * 1e4 < b.i + b.m.id * 1e4)) continue; const dx = b.x - o.x, dy = b.y - o.y, dz = b.z - o.z, r = b.r + o.r, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= r * r || d2 < 1e-6) continue;
    const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, nz = dz / d, vn = (b.vx - o.vx) * nx + (b.vy - o.vy) * ny + (b.vz - o.vz) * nz; if (o.sleep && vn < -2.2 && !o.cr) wake(o); const om = o.sleep ? 0 : o.im, tm = b.im + om, pe = Math.min(.05, (r - d) * .3); b.x += nx * pe * b.im / tm; b.y += ny * pe * b.im / tm; b.z += nz * pe * b.im / tm; if (om) { o.x -= nx * pe * om / tm; o.y -= ny * pe * om / tm; o.z -= nz * pe * om / tm; } b.on++; if (om) o.on++;
    if (vn < 0) { const J = -vn / tm; b.vx += nx * J * b.im; b.vy += ny * J * b.im; b.vz += nz * J * b.im; o.vx -= nx * J * om; o.vy -= ny * J * om; o.vz -= nz * J * om; } } } }
}
const broken = [];
// Hull, turret and barrel as oriented boxes that follow the model, tested against the true box of every piece.
const F = [0, 1, 2].map(() => ({ c: V(), a: [V(), V(), V()], h: [0, 0, 0] })), DIM = [[1.95, .62, 4.05, 0, 1.04, 0], [1.6, .67, 1.95, 0, .72, .35], [.17, .17, 2.6, 0, 0, -3.4]], B = [V(), V(), V()], N = V(), _t = V(), _c = V(), _l = V();
function frames(mv) { const m = mv.m; [m.root, m.tur, m.gun].forEach((n, i) => { const f = F[i], e = n.matrixWorld.elements, d = DIM[i]; f.a[0].set(e[0], e[1], e[2]); f.a[1].set(e[4], e[5], e[6]); f.a[2].set(e[8], e[9], e[10]); f.h[0] = d[0]; f.h[1] = d[1]; f.h[2] = d[2]; f.c.set(d[3], d[4], d[5]).applyMatrix4(n.matrixWorld); }); }
const axes = b => { const { x, y, z, w } = b.q; B[0].set(1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)); B[1].set(2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)); B[2].set(2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)); };
const reach = (n, b) => Math.abs(n.dot(B[0])) * b.hx + Math.abs(n.dot(B[1])) * b.hy + Math.abs(n.dot(B[2])) * b.hz;
function depth(b, f) { // separating axes; N points from the vehicle to the piece, never down through the floor
  let best = 1e9; _t.set(b.x - f.c.x, b.y - f.c.y, b.z - f.c.z); for (let k = 0; k < 6; k++) { const n = k < 3 ? f.a[k] : B[k - 3], t = _t.dot(n), p = f.h[0] * Math.abs(n.dot(f.a[0])) + f.h[1] * Math.abs(n.dot(f.a[1])) + f.h[2] * Math.abs(n.dot(f.a[2])) + reach(n, b) - Math.abs(t); if (p <= 0) return 0; const g = t < 0 ? -1 : 1; if (p < best && n.y * g > -.35) { best = p; N.copy(n).multiplyScalar(g); } } return best == 1e9 ? 0 : best;
}
function against(mv, b) {
  const dx = b.x - mv.x, dz = b.z - mv.z, R = 7 + b.hz + b.hx; if (dx * dx + dz * dz > R * R || b.y - mv.y > 5 + b.hy + b.hz) return; axes(b); const sn = Math.sin(mv.yaw), cs = Math.cos(mv.yaw), tx = -sn * mv.v, tz = -cs * mv.v, ev = Math.abs(B[0].y) * b.hx + Math.abs(B[1].y) * b.hy + Math.abs(B[2].y) * b.hz, g = ground(b.x, b.z), top = b.y + ev - g, low = b.y - g < ev + .35, moving = Math.abs(mv.v) > .2 || Math.abs(mv.w) > .12;
  if (low && top < .26) return; // flat enough to drive over
  if (low && b.stone && top < 1.02 && moving) { // tracks climb it and grind it down as they pass
    const ex = f => Math.abs(B[0].x * f[0] + B[0].z * f[1]) * b.hx + Math.abs(B[1].x * f[0] + B[1].z * f[1]) * b.hy + Math.abs(B[2].x * f[0] + B[2].z * f[1]) * b.hz, lx = Math.abs(dx * cs - dz * sn), lz = Math.abs(dx * sn + dz * cs), x = ex([cs, -sn]), zi = lz - ex([sn, cs]);
    if (lx - x < 1.65 && lx + x > 1.2 && zi < 4.05) { const room = clamp((zi - 3.15) * 1.05, .1, .95); if (top > room) {
      if (!b.sq) { b.sq = 1; const j = [0, 1, 2].reduce((p, c) => Math.abs(B[c].y) > Math.abs(B[p].y) ? c : p); b.up = j; _q.setFromUnitVectors(_t.copy(B[j]), _c.set(0, Math.sign(B[j].y) || 1, 0)); b.q.premultiply(_q).normalize(); wake(b); mv.vy += .09 * Math.min(1, Math.abs(mv.v) / 5); mv.pv += rnd(-.03, .03); mv.rv += (dx * cs - dz * sn > 0 ? 1 : -1) * .03; mv.v *= .996; if (Math.random() < .35) dust(b.x, g + .3, b.z, .4); }
      const k = ['hx', 'hy', 'hz'][b.up]; b[k] = room / 2; b.y = g + room / 2; b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; b.sleep = 1; if (room < .13) { b.cr = 1; for (const q of ['hx', 'hy', 'hz']) if (q != k) b[q] *= 1.08; } write(b); } return; }
  }
  for (const f of F) { if (mv.off && f != F[0]) break; const d = depth(b, f); if (!d) continue; if (b.big) { if (!b.done) { b.done = 1; broken.push(b); } return; } wake(b);
    b.x += N.x * (d + .004); b.y += N.y * (d + .004); b.z += N.z * (d + .004); b.on++; if (N.y > .5) b.deck = 1;
    _c.set(b.x - f.c.x, b.y - f.c.y, b.z - f.c.z); _l.copy(f.c); for (let k = 0; k < 3; k++) _l.addScaledVector(f.a[k], clamp(_c.dot(f.a[k]), -f.h[k], f.h[k])); _l.x -= b.x; _l.y -= b.y; _l.z -= b.z; const l = _l.length(), m = Math.hypot(b.hx, b.hy, b.hz); if (l > m) _l.multiplyScalar(m / l);
    const px = tx + mv.w * dz, pz = tz - mv.w * dx; b.vx -= px; b.vz -= pz; contact(b, _l.x, _l.y, _l.z, N.x, N.y, N.z, .1, .5); b.vx += px; b.vz += pz; if (Math.abs(N.y) < .5) mv.v -= Math.sign(mv.v) * Math.min(Math.abs(mv.v), .15 / b.im * DT); /* friction of the load being pushed */ mv.touch = 1; }
}
function shed(b) { // a panel that hits something breaks up where it is
  if (b.gone) return; b.m.setMatrixAt(b.i, ZERO); dirty.add(b.m); const k = bodies.indexOf(b); if (k >= 0) { bodies[k] = bodies.at(-1); bodies.pop(); } b.gone = 1; shatter(b, (c, o) => { c.vx = b.vx + b.wy * o.z - b.wz * o.y + rnd(-.8, .8); c.vy = Math.abs(b.vy + b.wz * o.x - b.wx * o.z) * -.2 + rnd(.2, 1.2); c.vz = b.vz + b.wx * o.y - b.wy * o.x + rnd(-.8, .8); c.wx = b.wx + rnd(-2, 2); c.wy = rnd(-2, 2); c.wz = b.wz + rnd(-2, 2); }); for (let i = 0; i < 5; i++) dust(b.x, ground(b.x, b.z) + .6, b.z, 1.1); SND.play('crumble', { x: b.x, y: b.y, z: b.z }, .8);
}
function solids(b) { // standing walls, bunkers, wrecks
  lumpOut(b.x, b.y, b.z, Math.min(b.r, .5), (nx, ny, nz, d) => { const k = Math.min(d, .12); b.x += nx * k; b.y += ny * k; b.z += nz * k; if (ny) b.on++; const vn = b.vx * nx + b.vy * ny + b.vz * nz; if (vn < 0) { const j = -vn * 1.15; b.vx += nx * j; b.vy += ny * j; b.vz += nz * j; if (ny) { b.vx *= .9; b.vz *= .9; } } });
}
let DT = 1 / 60;
export function step(dt, movers) {
  DT = dt;
  for (let i = queue.length - 1; i >= 0; i--) if ((queue[i].t -= dt) <= 0) { const q = queue.splice(i, 1)[0]; topple(q.s, q.dx, q.dz); }
  if (!bodies.length) { busy = 0; return; }
  const list = bodies.filter(b => !b.sleep); busy = list.length; if (list.length) {
    cells.clear(); for (const b of bodies) { if (b.big) continue; const k = key(b.x, b.z), c = cells.get(k); c ? c.push(b) : cells.set(k, [b]); }
    const n = Math.ceil(dt / .0134); for (let i = 0; i < n; i++) sub(dt / n, list); for (const b of list) if (!b.gone && !b.big) solids(b);
  }
  // vehicles have the last word, so no piece is ever drawn inside one
  const near = movers.filter(m => Math.abs(m.v) > .03 || Math.abs(m.w) > .02 || Math.abs(m.tv) > .02 || busy || m.touch); fresh.length = 0;
  for (const m of near) { m.touch = 0; frames(m); for (const b of bodies) if (!b.cr) against(m, b); }
  if (broken.length) { for (const b of broken) shed(b); broken.length = 0; if (fresh.length) for (const m of near) { frames(m); for (const b of fresh) if (!b.gone) against(m, b); } }
  for (const b of bodies) { if (b.sleep) continue; if (b.on) { const k = Math.exp(-dt * (b.on > 2 ? 3.2 : 1.4)); b.vx *= k; b.vz *= k; b.wx *= k; b.wy *= k; b.wz *= k; } const e = b.vx * b.vx + b.vy * b.vy + b.vz * b.vz + (b.wx * b.wx + b.wy * b.wy + b.wz * b.wz) * .15; b.calm = b.on && !b.deck && e < .16 ? b.calm + dt : 0; if (b.calm > .35 || (b.t > 14 && b.on && !b.deck)) { b.sleep = 1; b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; } b.deck = 0; write(b); }
  for (const m of dirty) m.instanceMatrix.needsUpdate = true; dirty.clear();
}
export { bodies };
export const stats = () => ({ bodies: bodies.length, awake: busy, bad: bodies.filter(b => !isFinite(b.x + b.y + b.z + b.q.x)).length, under: bodies.filter(b => b.y < ground(b.x, b.z) - 1).length, float: bodies.filter(b => b.sleep && !b.cr && b.y - ground(b.x, b.z) > 3).length, down: houses.reduce((a, h) => a + h.down, 0) });
