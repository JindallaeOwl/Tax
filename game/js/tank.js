import { T, V, mat, Batch, clamp, lerp, damp, toward, wrap, rnd, loft, cbox, DET } from './util.js';
import * as WR0 from './wreck.js';
import * as PL from './plant.js';
import { scene, ground, hullOut, props, BX, BZ } from './world.js';
import * as FX from './fx.js';
const NW = 7, WZ = i => -2.75 + i * .92, WR = .38, LN = 88;
const loop = (() => { // side profile of the running gear: [z,y]
  const p = [], arc = (z, y, r, a, b, n) => { for (let i = 0; i <= n; i++) { const t = lerp(a, b, i / n); p.push([z + Math.cos(t) * r, y + Math.sin(t) * r]); } };
  p.push([2.77, .04], [-2.75, .04]); arc(-3.72, .78, .40, -2.2, -4.71, 6); p.push([-1.6, 1.12], [1, 1.10]); arc(3.62, .80, .42, 1.57, -.95, 7); return p;
})();
const seg = []; let LEN = 0; loop.forEach((a, i) => { const b = loop[(i + 1) % loop.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); seg.push([LEN, l, a, b]); LEN += l; });
const onLoop = s => { s = ((s % LEN) + LEN) % LEN; let i = seg.length - 1; while (seg[i][0] > s) i--; const [o, l, a, b] = seg[i], t = l ? (s - o) / l : 0; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), Math.atan2(b[1] - a[1], b[0] - a[0])]; };

export function buildTank(st) {
  const enemy = st.enemy, C = st.color, D = 0x34322d, S = 0x55524b, root = new T.Group(), hull = new T.Group(), tur = new T.Group(), gun = new T.Group(); root.add(hull); hull.add(tur); tur.add(gun);
  const body = mat({ vc: 1, color: 0xffffff, metal: .35, rough: .62, scale: .42, heat: .24, rust: 0x4a2a18, wear: 1.05, bump: .05 }), hot = mat({ vc: 1, metal: .6, rough: .55, heat: .2, dust: .25, rust: 0x5e2f18, wear: 1.5 }), run = mat({ vc: 1, metal: .6, rough: .5, heat: .3, dust: 1, rust: 0x54361f }), gm = mat({ vc: 1, metal: .45, rough: .5, heat: .2, dust: .4 });
  const b = new Batch(), h = new Batch();
  // hull: welded wedge nose, stepped engine deck
  b.add(loft([[-1.24, -3.3], [1.24, -3.3], [1.24, 3.5], [-1.24, 3.5]], [[-1.24, -4.05], [1.24, -4.05], [1.24, 3.9], [-1.24, 3.9]], .45, .98), 0, 0, 0, 0, 0, 0, C);
  b.add(loft([[-1.95, -4.0], [1.95, -4.0], [1.95, 4.0], [-1.95, 4.0]], [[-1.78, -2.35], [1.78, -2.35], [1.86, 3.9], [-1.86, 3.9]], [1.14, 1.14, 1.14, 1.14], [1.62, 1.62, 1.62, 1.62]), 0, 0, 0, 0, 0, 0, C);
  b.add(loft([[-1.24, -4.05], [1.24, -4.05], [1.24, 3.8], [-1.24, 3.8]], [[-1.24, -3.95], [1.24, -3.95], [1.24, 3.8], [-1.24, 3.8]], .97, 1.16), 0, 0, 0, 0, 0, 0, C);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) { const z = -3.18 + i * 1.24, miss = (enemy ? i == 4 && s > 0 : i == 5 && s < 0); if (!miss) b.box(.09, .62 - (i % 3 ? 0 : .07), 1.19, s * 2.0, .92, z, i == 2 && !enemy ? 0x6b4a34 : C, 0, 0, s * -.05, .02); b.box(.06, .1, .1, s * 2.05, 1.16, z - .4, S); b.box(.06, .1, .1, s * 2.05, 1.16, z + .4, S); }
    b.add(cbox(.72, .06, 1.1, .02), s * 1.6, 1.22, -4.1, -.35, 0, 0, C); b.add(cbox(.72, .06, .7, .02), s * 1.6, 1.12, 4.2, .4, 0, 0, C);
    b.box(.5, .36, 1.35, s * 1.62, 1.79, enemy ? 1.6 : 1.1, C, 0, 0, 0, .04); b.box(.46, .3, .9, s * 1.62, 1.77, enemy ? .2 : -.35, S, 0, 0, 0, .03); b.box(.05, .08, .16, s * 1.89, 1.86, 1.1, D);
    b.cyl(.15, .15, .12, s * 1.35, 1.32, -3.72, D, 12, Math.PI / 2 - .3); b.cyl(.115, .115, .125, s * 1.35, 1.33, -3.74, 0xe8dcc0, 12, Math.PI / 2 - .3); b.box(.44, .05, .05, s * 1.35, 1.52, -3.68, D); for (const e of [-.2, .2]) b.box(.04, .3, .05, s * 1.35 + e, 1.38, -3.72, D);
    for (const z of [-3.99, 3.95]) { b.add(new T.TorusGeometry(.12, .035, 6, 10), s * .85, .86, z, 0, 0, 0, D); }
    b.pipe([V(s * 1.0, 1.66, -2.2), V(s * 1.05, 1.67, -.6), V(s * 1.12, 1.67, 1.9), V(s * .9, 1.68, 2.4)], .035, D, 6);
    // drum tanks and big upright stacks
    h.cyl(.3, .3, 1.5, s * 1.05, 1.62, 4.18, enemy ? C : 0x59573f, 14, 0, 0, Math.PI / 2); for (const e of [-.5, .5]) h.cyl(.32, .32, .06, s * 1.05 + e, 1.62, 4.18, D, 14, 0, 0, Math.PI / 2);
    h.cyl(.19, .19, 1.15, s * 1.52, 2.12, 3.05, 0x4c3a2c, 14); h.cyl(.23, .23, .5, s * 1.52, 2.05, 3.05, 0x3a3029, 14); for (let k = 0; k < 5; k++) h.cyl(.25, .25, .025, s * 1.52, 1.86 + k * .1, 3.05, D, 14); h.cyl(.205, .17, .16, s * 1.52, 2.74, 3.07, 0x2c2622, 14, .25); h.pipe([V(s * 1.0, 1.7, 3.05), V(s * 1.52, 1.72, 3.05)], .16, 0x4c3a2c, 10);
  }
  for (let i = 0; i < 9; i++) h.box(1.7, .05, .13, 0, 1.68, 2.1 + i * .2, D, 0, .5); b.box(1.95, .1, .1, 0, 1.67, 1.95, C); b.box(1.95, .1, .1, 0, 1.67, 3.85, C); for (const s of [-1, 1]) b.box(.1, .1, 2, s * .95, 1.67, 2.9, C); b.box(1.5, .3, .1, 0, 1.18, 4.0, C, 0, 0, 0, .03);
  b.beam(V(-.7, 1.52, -3.0), V(.7, 1.52, -3.0), .13, S); for (let i = 0; i < 6; i++) b.box(.36, .09, .15, -.95 + i * .38, 1.26, -3.82 + .0 * i, D, 0, -.3); 
  hull.add(b.mesh(body), h.mesh(hot));
  // turret: asymmetric. crew pod on the left, gun mass on the right
  tur.position.set(0, 1.64, -.15); const t = new Batch();
  t.cyl(1.32, 1.36, .14, 0, .03, 0, D, 28);
  if (!enemy) {
    t.add(loft([[-1.62, -.9], [-.75, -1.62], [1.12, -1.62], [1.62, -1.0], [1.62, 1.35], [1.1, 1.75], [-1.2, 1.75], [-1.62, 1.35]], [[-1.32, -.72], [-.62, -1.2], [.98, -1.2], [1.30, -.75], [1.34, 1.3], [.95, 1.6], [-1.05, 1.6], [-1.36, 1.3]], .1, .86), 0, 0, 0, 0, 0, 0, C);
    t.box(1.0, .42, 1.2, -.78, 1.02, .1, C, 0, 0, 0, .09); t.cyl(.36, .4, .16, -.78, 1.29, .28, S, 16); t.cyl(.3, .3, .08, -.78, 1.4, .28, C, 16); // cupola
    t.box(.46, .4, .5, -.85, 1.42, -.42, S, 0, 0, 0, .05); t.box(.3, .22, .06, -.85, 1.45, -.68, 0x0d1518, 0); t.box(.52, .05, .3, -.85, 1.65, -.6, D); // sight head
    t.box(.74, .3, 1.5, .62, .98, .25, C, 0, 0, 0, .06); for (let i = 0; i < 4; i++) t.box(.6, .04, .1, .62, 1.15, -.2 + i * .28, D);
    t.box(2.4, .5, .55, -.05, .5, 2.0, C, 0, 0, 0, .05); for (let i = 0; i < 7; i++) t.box(.04, .5, .04, -1.2 + i * .4, .55, 2.55, D); for (const y of [.32, .8]) t.box(2.45, .04, .04, 0, y, 2.55, D); t.box(2.4, .04, .5, 0, .3, 2.4, D); t.cyl(.2, .2, .9, -.6, .5, 2.42, 0x6b6248, 10, 0, 0, 1.57); t.box(.7, .3, .32, .5, .48, 2.42, 0x59573f, 0, 0, 0, .03);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) t.cyl(.075, .075, .34, s * 1.62, .52 + (i % 2) * .19, -.35 + (i >> 1) * .22, D, 8, Math.PI / 2 - .5, s * -.6); t.cyl(.016, .03, 3, 1.1, 2.2, 1.35, D, 5, .06); t.cyl(.016, .03, 2.2, -1.1, 1.9, 1.4, D, 5, .1); t.pipe([V(-.6, 1.3, -.3), V(-.3, .95, -.5), V(.1, .92, -.7)], .035, D, 6);
  } else {
    t.add(loft([[-1.3, -1.5], [1.3, -1.5], [1.75, -.3], [1.5, 1.9], [-1.5, 1.9], [-1.75, -.3]], [[-.85, -.85], [.85, -.85], [1.2, -.1], [1.15, 1.7], [-1.15, 1.7], [-1.2, -.1]], .1, .95), 0, 0, 0, 0, 0, 0, C);
    t.cyl(.42, .48, .34, .55, 1.08, .4, C, 14); t.box(.3, .3, .4, .55, 1.4, .3, S, 0, 0, 0, .04); t.box(.2, .16, .05, .55, 1.42, .08, 0x5a0d06); t.box(.9, .4, 1.6, -.6, 1.08, .55, S, 0, 0, 0, .06); for (const s of [-1, 1]) t.box(.12, .55, 1.4, s * 1.72, .5, .7, S, 0, 0, s * .22, .03); t.cyl(.016, .03, 2.6, -1, 2.1, 1.5, D, 5, .08);
  }
  tur.add(t.mesh(body));
  // gun
  gun.position.set(enemy ? 0 : .5, .48, -1.25); const m = new Batch(), brl = new Batch(); m.box(enemy ? 1 : .95, .62, .7, 0, 0, -.12, C, 0, 0, 0, .1); m.cyl(.24, .3, .5, 0, 0, -.62, S, 14, Math.PI / 2); if (!enemy) m.cyl(.035, .035, .9, .36, .08, -.8, D, 8, Math.PI / 2);
  const L = enemy ? 4.3 : 4.9; brl.cyl(.105, .135, L, 0, 0, -.6 - L / 2, S, 16, Math.PI / 2); brl.cyl(.155, .155, 1.5, 0, 0, -1.6, C, 14, Math.PI / 2); brl.cyl(.2, .2, .75, 0, 0, -2.85, C, 16, Math.PI / 2); for (const z of [-2.44, -3.26]) brl.cyl(.18, .18, .06, 0, 0, z, D, 16, Math.PI / 2); if (!enemy) { brl.box(.44, .27, .5, 0, 0, -.55 - L, S, 0, 0, 0, .04); for (const s of [-.12, .12]) brl.box(.46, .15, .09, 0, 0, -.55 - L + s, 0x15120f); brl.cyl(.07, .07, .01, 0, 0, -.81 - L, 0x050505, 12, Math.PI / 2); } else brl.cyl(.15, .15, .3, 0, 0, -.55 - L, D, 12, Math.PI / 2);
  gun.add(m.mesh(gm)); const barrel = brl.mesh(gm); gun.add(barrel); const muz = new T.Object3D(); muz.position.set(0, 0, -.9 - L); gun.add(muz);
  // running gear
  const wb = new Batch(); wb.cyl(WR, WR, .3, 0, 0, 0, D, 20, 0, 0, Math.PI / 2); wb.cyl(WR * .72, WR * .72, .34, 0, 0, 0, C, 16, 0, 0, Math.PI / 2); wb.cyl(.1, .1, .42, 0, 0, 0, S, 8, 0, 0, Math.PI / 2); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; wb.cyl(.03, .03, .37, 0, Math.cos(a) * .18, Math.sin(a) * .18, D, 6, 0, 0, Math.PI / 2); }
  const wheels = new T.InstancedMesh(wb.geo(), run, (NW + 2) * 2); const lb = new Batch(); lb.box(.6, .055, .155, 0, 0, 0, 0x3f3b35); lb.box(.56, .05, .05, 0, .045, 0, 0x5b564d); lb.box(.06, .1, .06, 0, -.06, 0, 0x3f3b35); const links = new T.InstancedMesh(lb.geo(), run, LN * 2); for (const q of [wheels, links]) { q.castShadow = q.receiveShadow = true; q.boundingSphere = new T.Sphere(V(0, .8, 0), 5.2); hull.add(q); }
  scene.add(root); return { root, hull, tur, gun, barrel, muz, wheels, links, body, hot, run, gm, sight: V(-.85, 1.45, -.75) };
}

const _q = new T.Quaternion(), _e = new T.Euler(), _m = new T.Matrix4(), _o = {}, ONE = V(1, 1, 1);
export class Mover {
  constructor(model, x, z, yaw, o = {}) { Object.assign(this, { m: model, x, z, yaw, v: 0, w: 0, y: ground(x, z), vy: 0, pitch: 0, pv: 0, roll: 0, rv: 0, thr: 0, steer: 0, brake: 0, power: 1, trkL: 1, trkR: 1, sL: 0, sR: 0, vL: 0, vR: 0, acc: 0, tyaw: 0, tv: 0, el: 0, ev: 0, turRate: .85, rec: 0, bump: 0, max: o.max ?? 15, dust: 0, pos: V(), quat: new T.Quaternion(), dq: V() }); this.tl = new FX.Trail(.62, o.trail ?? 420); this.tr = new FX.Trail(.62, o.trail ?? 420); this.pose(); }
  fwd(o = V()) { return o.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  step(dt) { this.sdt = dt; const n = Math.ceil(dt / (this.far ? .017 : .009)); for (let i = 0; i < n; i++) this.sub(dt / n); this.collide(); this.pose(); this.gd = (this.gd || 0) + dt; if (!this.far || (this.gn = (this.gn || 0) + 1) % 3 == 0) { this.gear(this.gd); this.gd = 0; } }
  sub(dt) {
    const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), va = Math.abs(this.v), tk = (this.trkL + this.trkR) / 2;
    const want = this.thr * this.max * (this.thr < 0 ? .45 : 1); let a = 0; if (this.thr) a = Math.sign(this.thr) * Math.min(3.1, 30 / Math.max(va, 1)) * this.power * (.25 + .75 * tk) * clamp(Math.abs(want - this.v) / 2) * (Math.sign(want - this.v) == Math.sign(this.thr) ? 1 : 0);
    if (this.thr && this.v * this.thr < -.2) a = -Math.sign(this.v) * 6.5; const rr = this.brake ? 7.5 : this.thr ? .25 : 1.5; const slope = this.pitch * -7.5; a += slope; const old = this.v; this.v += a * dt; this.v = toward(this.v, 0, (rr + Math.abs(this.w) * .5) * dt); this.acc = damp(this.acc, (this.v - old) / dt, 14, dt);
    const tw = this.steer * (.72 - va * .017) * (.3 + .7 * Math.min(1, this.power + .2)) + (this.trkR - this.trkL) * -.05 * this.v * (this.thr ? 1 : 0); this.w = damp(this.w, tw, 3.2, dt); this.yaw += this.w * dt; this.x += -sn * this.v * dt; this.z += -cs * this.v * dt;
    // sprung mass: heave / pitch / roll over 10 stations
    let fy = 0, fp = 0, fr = 0; for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const lx = s * 1.6, lz = -2.9 + i * 1.45, wx = this.x + lx * cs + lz * sn, wz = this.z - lx * sn + lz * cs, h = this.y + lx * this.roll - lz * this.pitch, c = ground(wx, wz) + .22 - h, cv = -(this.vy + lx * this.rv - lz * this.pv); if (c < 0) continue; const f = c * 9.8 / .22 / 10 * 1.0 * (c > .4 ? 2.2 : 1) + cv * .52; fy += f; fp -= f * lz; fr += f * lx; }
    this.vy += (fy - 9.8) * dt; this.pv += (fp / 6.2 + this.acc * .20) * dt; this.rv += (fr / 2.4 - this.w * this.v * .10) * dt; this.pv *= 1 - .5 * dt; this.rv *= 1 - .8 * dt; this.y += this.vy * dt; this.pitch = clamp(this.pitch + this.pv * dt, -.6, .6); this.roll = clamp(this.roll + this.rv * dt, -.5, .5);
  }
  collide() {
    const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw); this.bump = 0; WR0.ram(this, this.sdt); PL.ram(this, this.sdt); if (hullOut(this.box(), _o)) { this.x += _o.x; this.z += _o.z; const d = Math.hypot(_o.x, _o.z), into = -(_o.x * -sn + _o.z * -cs) / (d || 1) * this.v; if (into > .3) { this.bump = Math.max(this.bump, into); this.pv -= into * .05 * Math.sign(this.v); this.v *= 1 - .75 * clamp(into / (Math.abs(this.v) + .1)); } this.w += clamp(_o.t * .18, -.12, .12); }
    if (Math.abs(this.x) > BX || Math.abs(this.z) > BZ) this.v *= .5; this.x = clamp(this.x, -BX, BX); this.z = clamp(this.z, -BZ, BZ);
    for (const p of props) { if (!p.live) continue; const dx = p.x - this.x, dz = p.z - this.z; if (p.kind == 'pole') { if (dx * dx + dz * dz < 220) this.tree(p, dx * cs - dz * sn, dx * sn + dz * cs, sn, cs); continue; } if (dx * dx + dz * dz > 28) continue; const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs; if (Math.abs(lx) < 2.1 + p.r && Math.abs(lz) < 4.1 + p.r) { p.dir = Math.atan2(-sn * Math.sign(this.v || 1), -cs * Math.sign(this.v || 1)); p.moving = 1; const k = Math.abs(this.v); if (p.kind == 'drum') { const ox = 1.95 + p.r - Math.abs(lx), oz = 4.05 + p.r - Math.abs(lz); if (ox > 0 && oz > 0) { const qx = ox < oz ? ox * (Math.sign(lx) || 1) : 0, qz = ox < oz ? 0 : oz * (Math.sign(lz) || 1); p.x += qx * cs + qz * sn; p.z += -qx * sn + qz * cs; } p.vx = -sn * this.v * 1.3 + rnd(-1, 1); p.vz = -cs * this.v * 1.3 + rnd(-1, 1); p.vy = k * .3; } if (k > 1) this.crush?.(p); } }
  }
  // Trees: the hull leans on the trunk, so the lean is set by how far the foot is already under the bow; gravity does the rest.
  tree(p, lx, lz, sn, cs) {
    const v = Math.abs(this.v); if (p.down) { if (p.sq !== undefined) return; for (const k of [.25, .5, .75]) { const x = p.x + Math.sin(p.dir) * p.h * k - this.x, z = p.z + Math.cos(p.dir) * p.h * k - this.z; if (Math.abs(x * cs - z * sn) < 2 && Math.abs(x * sn + z * cs) < 3.6) { p.sq = 1; p.moving = 1; this.vy += .12 * Math.min(1, v / 4); this.pv += rnd(-.03, .03); this.crush?.(p); break; } } return; }
    const ox = 2 + p.r - Math.abs(lx), oz = 4.1 + p.r - Math.abs(lz); if (ox < 0 || oz < 0) return;
    if (!p.hit) { const side = ox < oz, a = side ? Math.sign(lx) * cs : Math.sign(lz) * sn, b = side ? -Math.sign(lx) * sn : Math.sign(lz) * cs, off = side ? 0 : lx * .13; p.dir = Math.atan2(a + cs * off, b - sn * off); p.hit = 1; p.om = 0; this.crush?.(p); this.v *= .97; this.pv -= Math.sign(this.v) * .03; }
    const X = Math.sin(p.dir), Z = Math.cos(p.dir); if (p.torn && p.tilt < 1.25) { const k = Math.max(0, -(X * sn + Z * cs) * this.v) * this.sdt * .6; p.x += X * k; p.z += Z * k; p.y = ground(p.x, p.z); lx += (X * cs - Z * sn) * k; lz += (X * sn + Z * cs) * k; } // torn roots are shoved along
    const ux = X * cs - Z * sn, uz = X * sn + Z * cs, s = Math.min(Math.abs(ux) > .01 ? (Math.sign(ux) * (2 + p.r) - lx) / ux : 99, Math.abs(uz) > .01 ? (Math.sign(uz) * (4.1 + p.r) - lz) / uz : 99); p.push = Math.atan2(Math.max(0, s), 1.15); p.moving = 1;
  }
  box() { return { x: this.x, z: this.z, c: Math.cos(this.yaw), s: Math.sin(this.yaw), hx: 1.95, hz: 4.05 }; }
  recoil(k) { const r = this.tyaw; this.pv += Math.cos(r) * .52 * k; this.rv += Math.sin(r) * .72 * k * -1; this.v -= Math.cos(r) * .75 * k; this.rec = 1; }
  // turret drive with inertia; d is a world-space direction
  aim(d, dt, rate = 1) { const l = _v.copy(d).applyQuaternion(_q.copy(this.quat).invert()), ty = Math.atan2(-l.x, -l.z), te = clamp(Math.asin(clamp(l.y, -1, 1)), -.17, .4); const e = wrap(ty - this.tyaw), mx = this.turRate * rate, up = this.lift > 0, te2 = up ? Math.max(te, .38) : te; const wv = clamp(e * 5, -mx, mx) ; this.tv = toward(this.tv, wv, 3.2 * dt * rate); this.tyaw = wrap(this.tyaw + this.tv * dt); this.lift = Math.max(0, (this.lift || 0) - dt); const ee = te2 - this.el; this.ev = toward(this.ev, clamp(ee * 7, -.5, .5) * (up ? 2.2 : rate), (up ? 9 : 3) * dt); this.el = clamp(this.el + this.ev * dt, -.17, .4); return Math.hypot(e, ee); }
  pose() { this.quat.setFromEuler(_e.set(this.pitch, this.yaw, this.roll, 'YXZ')); this.pos.set(this.x, this.y, this.z); const m = this.m; m.root.position.copy(this.pos); m.root.quaternion.copy(this.quat); if (!this.off) m.tur.rotation.y = this.tyaw; m.gun.rotation.x = this.el; m.root.updateMatrixWorld(true); }
  gear(dt) {
    const m = this.m; this.rec = Math.max(0, this.rec - dt * (this.rec > .8 ? 3 : 1.4)); m.barrel.position.z = .42 * (this.rec > .8 ? (1 - this.rec) * 5 : this.rec / .8);
    this.vL = this.trkL > .05 ? this.v + this.w * 1.9 : 0; this.vR = this.trkR > .05 ? this.v - this.w * 1.9 : 0; this.sL += this.vL * dt; this.sR += this.vR * dt; const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw); const off = [[], []], L = this.gl || (this.gl = [1e9]), now = [this.sL, this.sR, this.x, this.z, this.y, this.pitch * 4, this.roll * 2, this.trkL < .05 ? 1 : 0, this.trkR < .05 ? 1 : 0]; let still = true; for (let i = 0; i < 9; i++) if (Math.abs(now[i] - L[i]) > .001 || L[i] === undefined) still = false;
    if (!still) { this.gl = now; // a parked or wrecked tank keeps its wheels and track links as they are
    for (let s = 0; s < 2; s++) { const sx = s ? 1.6 : -1.6, sp = (s ? this.sR : this.sL); for (let i = 0; i < NW; i++) { const lz = WZ(i), wx = this.x + sx * cs + lz * sn, wz = this.z - sx * sn + lz * cs; off[s].push(clamp(ground(wx, wz) - (this.y + sx * this.roll - lz * this.pitch), -.16, .22)); _q.setFromAxisAngle(AX, -sp / WR); m.wheels.setMatrixAt(s * (NW + 2) + i, _m.compose(_v.set(sx, WR + .07 + off[s][i], lz), _q, ONE)); }
      _q.setFromAxisAngle(AX, -sp / .36); m.wheels.setMatrixAt(s * (NW + 2) + NW, _m.compose(_v.set(sx, .78, -3.72), _q, _s.set(1, .92, .92))); m.wheels.setMatrixAt(s * (NW + 2) + NW + 1, _m.compose(_v.set(sx, .8, 3.62), _q, ONE));
      const dead = (s ? this.trkR : this.trkL) < .05; for (let i = 0; i < LN; i++) { const p = onLoop(i / LN * LEN - sp), lo = p[1] < .3; let y = p[1]; if (lo) { const f = clamp((p[0] + 2.75) / .92, 0, NW - 1.001), k = f | 0; y += lerp(off[s][k], off[s][k + 1], f - k); } else if (p[1] > 1.0 && Math.abs(p[0]) < 2.6) y += Math.sin(i * 1.3 + sp * 3) * .012 * Math.min(3, Math.abs(this.v)); if (dead && i > 30 && i < 62) y = -9; _q.setFromAxisAngle(AX, -p[2]); m.links.setMatrixAt(s * LN + i, _m.compose(_v.set(sx, y, p[0]), _q, ONE)); } }
    m.wheels.instanceMatrix.needsUpdate = m.links.instanceMatrix.needsUpdate = true; }
    this.tl.add(this.x - 1.6 * cs + 2.6 * sn, this.z + 1.6 * sn + 2.6 * cs, cs, -sn); this.tr.add(this.x + 1.6 * cs + 2.6 * sn, this.z - 1.6 * sn + 2.6 * cs, cs, -sn);
    const sp = Math.max(Math.abs(this.vL), Math.abs(this.vR)); this.dust += sp * dt * 1.5; while (this.dust > 1) { this.dust--; const s = Math.random() < .5 ? -1 : 1, lz = Math.sign(this.v) * rnd(1.5, 4), x = this.x + s * 1.7 * cs + lz * sn, z = this.z - s * 1.7 * sn + lz * cs; FX.trackDust(x, z, sn * this.v * .25, cs * this.v * .25, clamp(.35 + sp / 9)); }
  }
}
const AX = V(1, 0, 0), _v = V(), _s = V();

// quadruped scout, planted-foot IK
export function buildWalker(col = 0x7a5b3a) {
  const root = new T.Group(), body = new T.Group(), head = new T.Group(); root.add(body); body.add(head); const m = mat({ vc: 1, metal: .4, rough: .6, heat: .34, scale: .6 }), b = new Batch(), C = col, D = 0x33302b, S = 0x5b574f;
  b.box(1.5, .7, 2.1, 0, 0, 0, C, 0, 0, 0, .14); b.box(1.1, .4, 1, 0, .45, .5, S, 0, 0, 0, .07); b.cyl(.13, .13, .7, .35, .8, .8, D, 10); b.cyl(.13, .13, .7, -.35, .8, .8, D, 10); b.box(1.9, .3, .5, 0, -.2, -.6, S, 0, 0, 0, .05); b.box(1.9, .3, .5, 0, -.2, .7, S, 0, 0, 0, .05); b.cyl(.5, .6, .3, 0, .4, -.45, S, 14); body.add(b.mesh(m));
  const h = new Batch(); h.box(1, .55, 1, 0, .3, 0, C, 0, 0, 0, .1); h.box(.36, .2, .1, -.2, .36, -.52, 0x7a1408); for (const s of [-1, 1]) { h.box(.26, .34, .9, s * .64, .3, -.1, S, 0, 0, 0, .04); h.cyl(.05, .05, 1.3, s * .64, .32, -1.1, D, 8, Math.PI / 2); } h.cyl(.012, .02, 1.6, .35, 1.2, .35, D, 4); head.position.set(0, .55, -.45); head.add(h.mesh(m));
  const legs = []; const th = new Batch().box(.26, .34, 1, 0, 0, 0, C, 0, 0, 0, .05).box(.12, .12, .9, 0, .24, 0, S), sh = new Batch().box(.2, .24, 1, 0, 0, 0, S, 0, 0, 0, .04).box(.08, .1, .6, 0, .18, -.1, D), ft = new Batch().cyl(.2, .38, .2, 0, .1, 0, D, 8); for (let i = 0; i < 4; i++) { const l = { a: new T.Object3D(), b: new T.Object3D(), f: new T.Object3D(), sx: i % 2 ? 1 : -1, sz: i < 2 ? -1 : 1, p: null, from: V(), to: V() }; legs.push(l); }
  // four legs in three draws; colour and heat are shared with the body material
  const lm = mat({ vc: 1, metal: .4, rough: .6, heat: .34, scale: .6 }); lm.color = m.color; lm.userData.u.uHeat = m.userData.u.uHeat; const inst = [th, sh, ft].map(q => { const o = new T.InstancedMesh(q.geo(), lm, 4); o.castShadow = o.receiveShadow = true; o.boundingSphere = new T.Sphere(V(), 6); root.add(o); return o; });
  scene.add(root); return { root, body, head, legs, inst, mat: m, pair: 0, t: 1, yaw: 0 };
}
const LEG = 1.75, REACH = LEG * 1.9, _h = V(), _k = V(), _u = V(), _d = V();
// Trot: the two diagonal pairs take strict turns, so neither pair can be starved and left behind.
export function walk(w, x, y, z, yaw, v, dt, bob) {
  const sn = Math.sin(yaw), cs = Math.cos(yaw), fast = Math.abs(v) + Math.abs(wrap(yaw - w.yaw)) / Math.max(dt, .001) * 2.4, rate = Math.max(3.4, fast / 1.4), lead = v / rate * .5; w.yaw = yaw; w.body.position.set(x, y + bob, z); w.body.rotation.set(0, yaw, 0);
  const home = l => { const lx = l.sx * 1.75, lz = l.sz * 1.7, hx = x + lx * cs + lz * sn - sn * lead, hz = z - lx * sn + lz * cs - cs * lead; return V(hx, ground(hx, hz), hz); }, inPair = (i, p) => (i == 0 || i == 3) == (p == 0);
  const H = w.legs.map(home); w.legs.forEach((l, i) => { if (!l.p || l.p.distanceTo(H[i]) > 6) { l.p = H[i].clone(); l.to.copy(l.p); } });
  if (w.t >= 1) { const err = p => Math.max(...w.legs.map((l, i) => inPair(i, p) ? Math.hypot(l.p.x - H[i].x, l.p.z - H[i].z) : 0)), next = 1 - w.pair, p = err(next) > .4 ? next : err(w.pair) > .7 ? w.pair : -1; if (p >= 0) { w.pair = p; w.t = 0; w.legs.forEach((l, i) => { if (inPair(i, p)) l.from.copy(l.p); }); } }
  if (w.t < 1) { w.t = Math.min(1, w.t + dt * rate); w.legs.forEach((l, i) => { if (!inPair(i, w.pair)) return; l.p.lerpVectors(l.from, H[i], w.t); l.p.y += Math.sin(w.t * Math.PI) * .5; if (w.t >= 1) FX.trackDust(l.p.x, l.p.z, 0, 0, .7); }); }
  poseLegs(w);
}
// two rigid segments per leg; the hip always comes from the body and a foot out of reach is dragged along
export function poseLegs(w) {
  const c = Math.cos(w.yaw), n = Math.sin(w.yaw);
  for (const l of w.legs) {
    _h.set(l.sx * .85, -.15, l.sz * .65).applyEuler(w.body.rotation).add(w.body.position); _d.copy(l.p).sub(_h); _d.y += .15; let d = _d.length();
    if (d > REACH) { _d.multiplyScalar(REACH / d); d = REACH; l.p.copy(_h).add(_d); l.p.y = Math.max(ground(l.p.x, l.p.z), l.p.y - .15); _d.copy(l.p).sub(_h); _d.y += .15; d = _d.length(); }
    const foot = l.p.clone(); foot.y += .15; _d.divideScalar(d); _u.set(l.sx * c + l.sz * n * .6, 1.5, -l.sx * n + l.sz * c * .6); _u.addScaledVector(_d, -_u.dot(_d)).normalize(); _k.copy(_h).add(foot).multiplyScalar(.5).addScaledVector(_u, Math.sqrt(Math.max(0, LEG * LEG - d * d / 4)));
    for (const [m, a, b] of [[l.a, _h, _k], [l.b, _k, foot]]) { m.position.copy(a).add(b).multiplyScalar(.5); m.lookAt(b); m.scale.set(1, 1, LEG); } l.f.position.copy(l.p);
  }
  ['a', 'b', 'f'].forEach((k, j) => { const o = w.inst[j]; w.legs.forEach((l, i) => { l[k].updateMatrix(); o.setMatrixAt(i, l[k].matrix); }); o.instanceMatrix.needsUpdate = true; o.boundingSphere.center.copy(w.body.position); });
}
export function buildATG(col = 0x6d5438) { const root = new T.Group(), tur = new T.Group(), gun = new T.Group(), m = mat({ vc: 1, metal: .4, heat: .26 }), cm = mat({ vc: 1, det: DET.conc, metal: 0, rough: .95, heat: .15 }), C = col, D = 0x33302b, S = 0x5b574f; const c = new Batch(); for (let i = 0; i < 11; i++) { const a = -1.9 + i * .38, R = 2.7; for (let k = 0; k < 2; k++) c.add(cbox(1.05, .42, .55, .16), Math.sin(a + k * .19) * R, .2 + k * .4, -Math.cos(a + k * .19) * R, 0, -a, 0, 0xa08a64); } root.add(c.mesh(cm)); const b = new Batch(); b.cyl(.7, .9, .6, 0, .3, 0, S, 14); root.add(b.mesh(m)); const t = new Batch(); for (const s of [-1, 1]) t.add(cbox(.95, 1.3, .1, .03), s * .72, .75, -.7, -.15, s * -.32, 0, C); t.box(.8, .7, 1.4, 0, .5, .3, C, 0, 0, 0, .08); t.box(.3, .3, .3, -.6, 1.4, -.3, S, 0, 0, 0, .04); t.box(.2, .14, .04, -.6, 1.4, -.46, 0x7a1408); t.box(.5, .5, .8, .7, .4, .5, S, 0, 0, 0, .05); tur.position.y = .6; tur.add(t.mesh(m)); const g = new Batch(); g.cyl(.08, .11, 4.2, 0, 0, -2.4, S, 12, Math.PI / 2); g.box(.36, .22, .34, 0, 0, -4.5, D, 0, 0, 0, .04); g.cyl(.17, .17, 1, 0, 0, -.9, C, 12, Math.PI / 2); gun.position.set(0, .75, 0); const bar = g.mesh(m); gun.add(bar); tur.add(gun); const muz = new T.Object3D(); muz.position.z = -4.8; gun.add(muz); root.add(tur); scene.add(root); return { root, tur, gun, bar, muz, mat: m }; }
