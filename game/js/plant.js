// Refinery: storage tanks leak, burn and blow apart; pipe racks lose their posts and come down bay by bay.
import { T, V, clamp, rnd } from './util.js';
import { plants, fires, reblock, ground } from './world.js';
import * as WR from './wreck.js';
import * as FX from './fx.js';
import * as SND from './audio.js';
const jobs = [], later = (t, f) => jobs.push({ t, f }), _q = new T.Quaternion(), UP = V(0, 1, 0);
const fire = (x, y, z, s, sec) => fires.push({ x, y, z, s, until: sec });

function burst(s, src) {
  if (s.gone) return; s.gone = 1; s.holes.length = 0; const { x, z, r, h } = s, y = s.y, c = V(x, y + h * .45, z);
  s.mesh.visible = false; s.wreck.visible = true; s.o.h = 2.2; // the torn stump stays behind as cover
  for (const [t, k] of [[0, 2.2], [.13, 1.5], [.34, 1.7], [.75, 1.2]]) later(t, () => { const a = rnd(6.28), q = t ? r * .8 : 0; FX.explosion(V(x + Math.cos(a) * q, y + (t ? 1.5 : h * .4), z + Math.sin(a) * q), k * (.75 + r * .03)); });
  const n = Math.round(r * 2.4); for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rnd(.2), v = rnd(6, 17), hx = rnd(.6, 1.5), hy = rnd(.5, 1.3); _q.setFromAxisAngle(UP, Math.PI / 2 - a); const b = WR.piece(WR.plates, hx, hy, .06, x + Math.cos(a) * r, y + rnd(2, h), z + Math.sin(a) * r, _q, i % 3 ? s.col : 0x2c241e); b.vx = Math.cos(a) * v; b.vz = Math.sin(a) * v; b.vy = rnd(4, 15); b.wx = rnd(-7, 7); b.wy = rnd(-4, 4); b.wz = rnd(-7, 7); }
  _q.setFromUnitVectors(V(0, 0, 1), UP); const lid = WR.piece(WR.tubes, r * .5, r * .5, .06, x, y + h + 1, z, _q, s.col); lid.vy = 19; lid.vx = rnd(-7, 7); lid.vz = rnd(-7, 7); lid.wx = rnd(-2, 2); lid.wz = rnd(-2, 2);
  for (let i = 0; i < 6; i++) { const a = rnd(6.28), q = Math.sqrt(Math.random()) * r * (i < 4 ? .8 : 1.35); const X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q; fire(X, ground(X, Z) + .5, Z, rnd(1.1, 1.9), rnd(50, 90)); }
  SND.play('crumble', c, 1.4); WR.events.hurt(V(x, y + 1.5, z), r + 15, 95, src); WR.blast(V(x, y + 2, z), r + 16, 17, src);
}
function hitStore(s, dmg, p, d, src) {
  if (s.gone) return; s.hp -= dmg; if (s.hp <= 0) return burst(s, src); if (src) s.src = src;
  if (p && s.holes.length < 5) { const a = Math.atan2(p.z - s.z, p.x - s.x); s.holes.push({ p: V(s.x + Math.cos(a) * (s.r + .1), clamp(p.y, s.y + 1, s.y + s.h), s.z + Math.sin(a) * (s.r + .1)), nx: Math.cos(a), nz: Math.sin(a) }); SND.play('ping', p, 3); }
}
// ---- pipe rack
const loose = (R, it, f) => { if (it.free) return; it.free = 1; const b = WR.adopt(it.m, it.i, it.size[0] / 2, it.size[1] / 2, it.size[2] / 2, it.p, it.q); f(b); return b; };
function dropBay(R, i, end) { // the end that lost its frame goes first, the other hangs on a moment longer
  const s = R.spans[i]; if (!s || s.down) return; s.down = 1; s.o.live = 0; const w = rnd(.35, .7) * (end ? 1 : -1), ax = R.uz, az = -R.ux;
  for (const it of s.items) loose(R, it, b => { const k = rnd(.7, 1.3); b.wx = ax * w * k; b.wz = az * w * k; b.wy = rnd(-.25, .25); b.vy = -rnd(.2, 1.2); b.vx = rnd(-.6, .6); b.vz = rnd(-.6, .6); });
  const e = R.frames[i + (end ? 1 : 0)], y = e.y + 6; for (let k = 0; k < 7; k++) FX.puff({ x: e.x + rnd(-2, 2), y: y + rnd(-.5, 1.5), z: e.z + rnd(-2, 2), vx: rnd(-3, 3), vy: rnd(-1, 2), vz: rnd(-3, 3), s0: .6, s1: rnd(3, 5), life: rnd(1.5, 3), f0: rnd(12), c: [.5, .47, .42], al: .5, drag: 1.6 });
  for (let k = 0; k < 22; k++) FX.spark(e.x + rnd(-2, 2), y, e.z + rnd(-2, 2), rnd(-7, 7), rnd(-2, 6), rnd(-7, 7)); if (Math.random() < .6) later(rnd(.8, 1.3), () => { FX.explosion(V(e.x, ground(e.x, e.z) + .4, e.z), .45); fire(e.x, ground(e.x, e.z) + .3, e.z, .8, rnd(20, 40)); });
  SND.play('clang2', V(e.x, y, e.z), 1);
}
function dropFrame(R, i, dx = 0, dz = 0, sp = 1) {
  const f = R.frames[i]; if (!f || f.down) return; f.down = 1; for (const o of f.posts) { o.live = 0; reblock(o.x, o.z); }
  for (const it of f.items) loose(R, it, b => { const up = clamp((it.p.y - f.y) / 7), k = sp * (1.1 - up * .7); b.vx = dx * k + rnd(-.4, .4); b.vz = dz * k + rnd(-.4, .4); const a = rnd(6.28), t = dx || dz ? (sp > 3 ? -1 : 1) : 0, w = Math.max(.55, sp * .16), ux = t ? dx * t : Math.cos(a), uz = t ? dz * t : Math.sin(a); if (it.size[1] > 5) { _q.setFromAxisAngle(V(uz, 0, -ux), .055); b.q.premultiply(_q); b.x += ux * .055 * it.size[1] / 2; b.z += uz * .055 * it.size[1] / 2; b.vx = ux * w * it.size[1] / 2; b.vz = uz * w * it.size[1] / 2; } /* past its balance point */ b.wx = uz * w + rnd(-.15, .15); b.wz = -ux * w + rnd(-.15, .15); }); // rammed at the foot it falls back over the hull, otherwise with the push
  later(rnd(.02, .1), () => dropBay(R, i, 0)); later(rnd(.06, .2), () => dropBay(R, i - 1, 1)); for (const e of [-1, 1]) { const n = R.frames[i + e]; if (n && !n.down) { n.hp -= .45; if (n.hp <= 0 || Math.random() < .25) later(rnd(.5, 1), () => dropFrame(R, i + e, -e * R.ux, -e * R.uz, 1.2)); } }
  SND.play('clang2', V(f.x, f.y + 2, f.z), 1.2);
}
// k: obstacle that was struck
export function hit(o, dmg, p, d, src) {
  const b = o.brk; if (!b) return; if (b.k == 'store') return hitStore(b.s, dmg, p, d, src); const l = Math.hypot(d.x, d.z) || 1;
  if (b.k == 'bay') { const f = p ? ((p.x - b.R.frames[b.i].x) * b.R.ux + (p.z - b.R.frames[b.i].z) * b.R.uz) > b.R.len / 2 : 0; return dropBay(b.R, b.i, f ? 1 : 0); }
  const f = b.R.frames[b.i]; f.hp -= dmg; if (f.hp <= 0) dropFrame(b.R, b.i, d.x / l, d.z / l, 4);
}
WR.hooks.push((p, r, sp, src) => {
  for (const q of plants) if (q.k == 'store') { if (q.gone) continue; const d = Math.max(0, Math.hypot(q.x - p.x, q.z - p.z) - q.r); if (d < r && p.y < q.y + q.h + 2) { const k = sp * .3 * (1 - d / r); if (d < 3) hitStore(q, k, p, null, src); else later(rnd(.25, .7), () => hitStore(q, k, null, null, src)); } }
    else q.frames.forEach((f, i) => { const d = Math.hypot(f.x - p.x, f.z - p.z); if (f.down || d > r + 2) return; f.hp -= sp * .3 * (1 - d / (r + 2)); if (f.hp <= 0) later(rnd(.02, .12), () => dropFrame(q, i, (f.x - p.x) / d, (f.z - p.z) / d, sp * .3)); });
});
export function ram(mv, dt) {
  const v = Math.abs(mv.v); if (v < .05 && !mv.thr) return; const sn = Math.sin(mv.yaw), cs = Math.cos(mv.yaw), sg = Math.sign(mv.v || mv.thr);
  for (const q of plants) { if (Math.hypot(q.x - mv.x, q.z - mv.z) > q.br + 7) continue; for (const o of q.solids) { if (!o.live) continue; const dx = o.x - mv.x, dz = o.z - mv.z; if (dx * dx + dz * dz > (o.r + 5) ** 2) continue; const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs; if (Math.hypot(Math.max(0, Math.abs(lx) - 1.95), Math.max(0, Math.abs(lz) - 4.05)) > o.r + .1 || lz * sg > 0 && Math.abs(lz) > 1) continue;
    const e = v * v * .085, d = { x: -sn * sg, z: -cs * sg }; if (q.k == 'store') { if (v > 5 && !q.gone) { hitStore(q, e * .16, null, d, null); mv.onWall?.(.15, v); } continue; }
    const f = q.frames[o.brk.i], need = f.hp; if (v < 1.1) { if (mv.thr) hit(o, .8 * dt * mv.power, null, d, null); continue; } f.hp -= e; if (f.hp <= 0) { dropFrame(q, o.brk.i, d.x, d.z, v * .8); const k = 1 - Math.sqrt(Math.max(.05, 1 - need / e)); mv.v *= 1 - k; mv.onWall?.(Math.max(k, .1), v); } else mv.v *= .1; } }
}
export function step(dt) {
  for (let i = jobs.length - 1; i >= 0; i--) if ((jobs[i].t -= dt) <= 0) { const [j] = jobs.splice(i, 1); j.f(); }
  for (let i = fires.length - 1; i >= 0; i--) if (fires[i].until !== undefined && (fires[i].until -= dt) <= 0) fires.splice(i, 1);
  for (const s of plants) { if (s.k != 'store' || s.gone || !s.holes.length) continue;
    for (const h of s.holes) { const { p } = h; if (Math.random() < dt * 28) FX.puff({ x: p.x, y: p.y, z: p.z, vx: h.nx * rnd(4, 6), vy: rnd(-.5, .5), vz: h.nz * rnd(4, 6), s0: .22, s1: .75, life: rnd(.7, 1.1), f0: rnd(12), c: [.035, .028, .022], al: .95, drag: .3, lift: -8, wd: .1, fi: .01, fo: .7 }); if (Math.random() < dt * 9) FX.burn(V(p.x + h.nx * .5, p.y, p.z + h.nz * .5), .55); const r = 3, gx = p.x + h.nx * r, gz = p.z + h.nz * r; if (s.hp < 3 && Math.random() < dt * 8) FX.burn(V(gx, ground(gx, gz) + .3, gz), .9); }
    if (s.hp < 2.2) { s.hp -= dt * .12; if (s.hp <= 0) burst(s, s.src); } } // a badly holed tank cooks off by itself
}
