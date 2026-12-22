import { T, V, clamp, lerp, damp, wrap, rnd, setHeat } from './util.js';
import { scene, ground, rayStatic, path, isFree, pushOut, hullOut, sat, props, fires } from './world.js';
import * as FX from './fx.js';
import * as WRK from './wreck.js';
import * as PL from './plant.js';
import * as SND from './audio.js';
import { buildTank, Mover, buildWalker, walk, poseLegs, buildATG } from './tank.js';
export const AP = 0, HE = 1, SPEED = [430, 260];
export const game = { phase: 0, order: '전선으로 전진', orderT: 0, down: false, force: { A: 30, E: 30 }, time: 0, over: false, win: false, view1: true, shake: 0, sig: 0, glow: 0 };
// side A: allies and the player, side E: enemy. force = vehicles still waiting in the rear.
export const enemies = [], allies = [], units = [], shells = []; let vehicles = [];
const NAME = { eng: '엔진', trkL: '좌궤도', trkR: '우궤도', hyd: '유압', optM: '조준경', optF: '전방카메라', optR: '후방카메라' };
// ---------- player
export const P = { k: 'player', side: 'A', alive: true, hp: 100, dmg: { eng: 1, trkL: 1, trkR: 1, hyd: 1, optM: 1, optF: 1, optR: 1 }, ammo: [30, 16], load: AP, want: AP, rel: 1, relT: 4.4, mg: 1200, mgT: 0, smk: 4, smkT: 0, ext: 2, fire: 0, sw: { bat: 1, fuel: 1, eng: 0, hyd: 1 }, rpm: 0, egt: 40, start: 0, hydP: 0, fuel: 940, therm: 0, mag: 0, range: 0, aimP: V(0, 0, 0), err: 1, lead: 0, repair: 0, msg: '' };
P.mv = new Mover(buildTank({ color: 0x74764f }), 0, 128, 0, { trail: 600 });
P.boxes = [{ n: 'hull', min: V(-1.95, .3, -4.05), max: V(1.95, 1.65, 4), node: P.mv.m.root }, { n: 'tur', min: V(-1.6, .05, -1.6), max: V(1.6, 1.4, 2.3), node: P.mv.m.tur }];
P.mv.crush = p => { p.live = p.kind == 'drum' ? p.live : p.live; if (Math.random() < .4) SND.play('crush'); if (p.kind == 'drum' && Math.abs(P.mv.v) > 7 && Math.random() < .12) { p.live = 0; p.write(); } };
P.mv.onWall = (k, v) => { game.shake = Math.max(game.shake, clamp(k * v * .75, .15, 1)); game.sig = Math.max(game.sig, .1); SND.play('thud', null, clamp(k * v * .6, .2, 1)); };
export const engineOn = () => P.rpm > .2;
export function playerStep(dt, inp) {
  const mv = P.mv, d = P.dmg, s = P.sw; if (P.alive) { if (inp.thr && !s.eng && P.start == 0 && s.bat && s.fuel) startEngine(); } else inp = { thr: 0, steer: 0, brake: 1 };
  const run = s.eng && s.fuel && P.fuel > 0 && P.alive; if (P.start > 0) { P.start -= dt; }
  const tr = run ? .28 + .72 * (Math.max(Math.abs(inp.thr), Math.abs(inp.steer) * .55) * (.55 + .45 * Math.min(1, Math.abs(mv.v) / 9 + .5))) : 0; P.rpm += (tr * (.55 + .45 * d.eng) - P.rpm) * (1 - Math.exp(-dt * (P.start > 0 ? .75 : run ? 1.7 : .6))); if (P.rpm < .004) P.rpm = 0;
  P.egt = damp(P.egt, run ? 260 + P.rpm * 420 + (1 - d.eng) * 260 + P.fire * 160 : 40, .35, dt); P.hydP = damp(P.hydP, s.hyd && P.rpm > .15 ? d.hyd * (.86 + .14 * P.rpm) : .0, 1.4, dt); P.fuel = Math.max(0, P.fuel - P.rpm * dt * .28);
  mv.power = clamp((P.rpm - .18) * 1.55) * (.35 + .65 * d.eng); mv.thr = engineOn() ? inp.thr : 0; mv.steer = engineOn() ? inp.steer * (inp.thr < 0 ? -1 : 1) : 0; mv.brake = inp.brake; mv.trkL = d.trkL; mv.trkR = d.trkR; mv.turRate = .30 + .68 * P.hydP;
  mv.step(dt); if (mv.bump > 1.2) { SND.play('thud', null, clamp(mv.bump / 8)); game.shake = Math.max(game.shake, mv.bump * .08); }
  // damage control
  if (P.fire > 0 && P.alive) { P.fire = Math.min(1, P.fire + dt * .02); P.hp -= dt * 1.0 * P.fire; d.eng = Math.max(.15, d.eng - dt * .02); if (P.hp <= 0) killPlayer(); }
  if (!P.alive) playerEnd(dt); P.repair = 0; if (inp.repair && Math.abs(mv.v) < .4 && P.alive) { const w = Object.keys(d).reduce((a, b) => d[a] < d[b] ? a : b); if (d[w] < 1) { P.repair = 1; P.msg = NAME[w] + ' 수리 ' + Math.round(d[w] * 100) + '%'; d[w] = Math.min(1, d[w] + dt * .2); } else if (P.hp < 75) { P.repair = 1; P.msg = '장갑 보수 ' + Math.round(P.hp) + '%'; P.hp += dt * 2.5; } }
  P.smkT = Math.max(0, P.smkT - dt); setHeat(mv.m.hot, .3 + P.rpm * .55); setHeat(mv.m.run, .2 + clamp(Math.abs(mv.v) / 14) * .25);
  // loader
  if (P.rel < 1) { const o = P.rel; if (s.bat) P.rel = Math.min(1, P.rel + dt / P.relT * (P.hydP > .3 ? 1 : .5)); const x = (a, f) => { if (o < a && P.rel >= a) f(); }; x(.12, () => SND.play('clunk', null, .8)); x(.22, () => SND.play('rack')); x(.55, () => SND.play('clunk', null, .5)); x(.78, () => SND.play('clunk', null, 1)); x(1, () => { SND.play('relay'); P.load = P.want; }); } else if (P.want != P.load) { P.rel = .13; P.relT = 4.0; }
  if (P.rpm > .1 && Math.random() < dt * (10 + P.rpm * 26)) { const p = mv.m.root.localToWorld(V((Math.random() < .5 ? -1 : 1) * 1.52, 2.85, 3.08)); FX.exhaust(p, P.rpm, P.start > 0 || d.eng < .5); }
  if (P.fire > .02 || !P.alive) if (Math.random() < dt * 20) FX.burn(mv.m.root.localToWorld(V(0, 1.8, 2.8)), P.alive ? .5 + P.fire * .5 : 1.2);
}
export function startEngine() { if (P.sw.bat && P.sw.fuel && P.alive) { P.sw.eng = 1; if (P.rpm < .1) { P.start = 3.2; SND.play('start'); } SND.play('relay'); } else SND.play('relay'); }
export function select(t) { if (P.ammo[t] > 0 && P.want != t) { P.want = t; SND.play('click'); } }
export function fire() {
  if (!P.alive || P.rel < 1 || P.ammo[P.load] <= 0 || !P.sw.bat) { SND.play('click'); return false; } const m = P.mv.m, o = m.muz.getWorldPosition(V()), d = V(0, 0, -1).transformDirection(m.muz.matrixWorld), sp = .0009 + Math.abs(P.mv.v) * .00022; d.x += (Math.random() - .5) * sp * 2; d.y += (Math.random() - .5) * sp * 2; d.z += (Math.random() - .5) * sp * 2;
  shoot(P, o, d.normalize(), P.load, SPEED[P.load], P.load == AP ? 100 : 32, P.load == AP ? 60 : 55); P.ammo[P.load]--; P.rel = P.ammo[P.want] > 0 || P.ammo[1 - P.want] > 0 ? 0 : -1e9; if (P.ammo[P.want] <= 0) P.want = 1 - P.want; P.relT = 4.4; P.mv.recoil(1); FX.muzzle(o, d); SND.play('cannon'); game.shake = 1; game.sig = Math.max(game.sig, .34); game.glow = 1; setHeat(m.gm, .75); P.bar = 1; const q = m.tur.localToWorld(V(1.5, .9, 1.4)); setTimeout(() => FX.casing(q, V(1, 0, 0).transformDirection(m.tur.matrixWorld)), 420); return true;
}
export function mg(dt) { P.mgT -= dt; if (P.mgT > 0 || P.mg <= 0 || !P.alive || !P.sw.bat) return; P.mgT = .078; P.mg--; const m = P.mv.m, o = m.gun.localToWorld(V(.36, .08, -1.3)), d = V(0, 0, -1).transformDirection(m.muz.matrixWorld); d.x += (Math.random() - .5) * .007; d.y += (Math.random() - .5) * .007; d.z += (Math.random() - .5) * .007; bullet(P, o, d.normalize(), 3.2); SND.play('mg'); FX.puff({ a: 0, x: o.x + d.x * .2, y: o.y, z: o.z + d.z * .2, vx: d.x * 8, vz: d.z * 8, s0: .35, s1: .9, life: .16, f0: 1, f1: 40, e: 26, op: 1, c: [.3, .28, .25], al: .3, drag: 6, fi: .001 }); }
function bullet(own, o, d, dmg) { const h = cast(o, d, 260, own); const e = h ? h.d : 260; FX.spark(o.x, o.y, o.z, d.x * 420, d.y * 420, d.z * 420, { life: e / 420, g: 0, drag: 0, w: .03, len: .012, c: own == P ? [9, 5, 1.6] : [9, 2.4, .9], solid: 1, px: 1.3 }); if (h) { if (h.v) { if (h.v == P) hitPlayer(h, dmg * 1.2, 20, o); else hurt(h.v, h.v.soft ? dmg : dmg * .12, own); if (Math.random() < .4) SND.play('ping', h.p, 1); } FX.impact(h.p, h.n, .28, h.v ? 1 : 0); } }
export function smokeScreen() { if (P.smk <= 0 || P.smkT > 0 || !P.alive) { SND.play('click'); return; } P.smk--; P.smkT = 4; const m = P.mv.m; FX.screen(m.tur.localToWorld(V(0, 1, 0)), V(0, 0, -1).transformDirection(m.tur.matrixWorld)); SND.play('thud', null, .5); SND.play('steam'); }
export function extinguish() { if (P.ext <= 0) { SND.play('click'); return; } P.ext--; P.fire = 0; SND.play('steam'); }
function killPlayer() { if (!P.alive) return; P.alive = false; P.hp = 0; P.fire = 1; P.sw.eng = 0; FX.explosion(P.mv.pos.clone().add(V(0, 1.5, 0)), .8); P.end = { t: 0, pops: 2, next: rnd(.6, 1.2), el: P.mv.el }; game.sig = 1; game.shake = 2; if (game.force.A > 0) { game.force.A--; game.down = true; order('차량 상실   ENTER 예비 차량'); game.orderT = 1e9; } }
function playerEnd(dt) { const E = P.end, m = P.mv.m; if (!E || E.t > 8) return; E.t += dt; char(pPaint, ease(E.t / 3)); P.mv.el = lerp(E.el, -.15, clamp(E.t * E.t * 2.5)); if (E.t < 2.5 && Math.random() < dt * 45 * (1 - E.t / 2.5)) jet(m.tur.localToWorld(V(-.55, 1.15, .6)), V(0, 1, 0), 1.1); if (E.pops > 0 && E.t > E.next) { E.pops--; E.next = E.t + rnd(.6, 1.6); FX.explosion(m.root.localToWorld(V(rnd(-1, 1), 1.8, rnd(0, 2.8))), rnd(.25, .4)); } }
export function redeploy() { if (!game.down) return; const mv = P.mv; P.end = null; char(pPaint, 0); Object.assign(P, { alive: true, hp: 100, ammo: [30, 16], mg: 1200, smk: 4, ext: 2, fire: 0, rel: 1, load: AP, want: AP, rpm: 0, start: 0, egt: 40, fuel: 940 }); for (const k in P.dmg) P.dmg[k] = 1; [mv.x, mv.z] = rear('A'); mv.y = ground(mv.x, mv.z); Object.assign(mv, { yaw: 0, v: 0, w: 0, vy: 0, pitch: 0, roll: 0, pv: 0, rv: 0, tyaw: 0, tv: 0, el: 0 }); mv.pose(); game.down = false; game.sig = 1; order('전선으로 복귀'); startEngine(); }
export function hitPlayer(h, dmg, pen, from) {
  if (!P.alive) return; const big = pen > 40; const n = h.ln, side = Math.abs(n.x) > .6, rear = n.z > .6, arm = h.part == 'tur' ? (rear ? 45 : side ? 75 : 150) : rear ? 35 : side ? 62 : Math.abs(n.y) > .7 ? 60 : 135, eff = arm / Math.max(.2, h.cos); const thru = pen > eff; const d = P.dmg, hit = (k, a) => { const o = d[k]; d[k] = Math.max(0, d[k] - a); if (o > .3 && d[k] <= .3) P.msg = NAME[k] + ' 손상'; };
  if (big) { SND.play('clang', null, thru ? 1.15 : .85); game.shake = 1.5; game.sig = Math.max(game.sig, thru ? .8 : .5); P.mv.rv += h.n.x * .1; P.mv.pv += .1; } else { SND.play('ping', h.p, 2); game.shake = Math.max(game.shake, .22); game.sig = Math.max(game.sig, .12); }
  const k = big ? 1 : .12; if (thru) { P.hp -= dmg; if (h.part == 'tur') Math.random() < .6 ? hit('hyd', .55) : hit('optM', .7); else if (rear) { hit('eng', .5); if (Math.random() < .5 && P.fire == 0) P.fire = .3; } else if (side) { h.lp.z > 1 ? hit('eng', .4) : hit(Math.random() < .5 ? 'hyd' : 'optF', .5); if (Math.random() < .25 && P.fire == 0) P.fire = .25; } else hit('optF', .7); } else P.hp -= dmg * .06;
  if (h.part == 'hull' && side && h.lp.y < 1.2) hit(h.lp.x < 0 ? 'trkL' : 'trkR', .6 * k); if (rear && Math.random() < .5) hit('optR', .6 * k); if (h.part == 'tur' && !rear && Math.random() < .35) hit('optM', .4 * k); if (P.hp <= 0) killPlayer();
}
// ---------- ray against vehicles + world
const _i = new T.Matrix4(), _o = V(), _d = V();
function box(o, d, b, max) { _i.copy(b.node.matrixWorld).invert(); _o.copy(o).applyMatrix4(_i); _d.copy(d).transformDirection(_i); let t0 = 0, t1 = max, ax = null, sg = 0; for (const a of ['x', 'y', 'z']) { if (Math.abs(_d[a]) < 1e-7) { if (_o[a] < b.min[a] || _o[a] > b.max[a]) return null; continue; } let q = (b.min[a] - _o[a]) / _d[a], r = (b.max[a] - _o[a]) / _d[a], s = -1; if (q > r) { [q, r] = [r, q]; s = 1; } if (q > t0) { t0 = q; ax = a; sg = s; } t1 = Math.min(t1, r); if (t0 > t1) return null; } if (!ax) return null; const ln = V(); ln[ax] = sg; return { d: t0, ln, lp: _o.clone().addScaledVector(_d, t0), cos: Math.abs(_d[ax]), part: b.n, n: ln.clone().transformDirection(b.node.matrixWorld) }; }
export function cast(o, d, max, own) { let h = rayStatic(o, d, max), best = h ? h.d : max; for (const v of vehicles) { if (v === own || v.gone || (own && own !== P && own.side == v.side)) continue; const px = v.pos().x - o.x, pz = v.pos().z - o.z, py = v.pos().y - o.y, t = px * d.x + py * d.y + pz * d.z; if (t < -6 || t > best + 6) continue; if (px * px + py * py + pz * pz - t * t > 40) continue; for (const b of v.boxes) { const q = box(o, d, b, best); if (q && q.d < best) { best = q.d; h = q; h.v = v; h.p = V().copy(o).addScaledVector(d, q.d); } } } return h; }
// ---------- shells
function shoot(own, o, d, type, sp, pen, dmg) { shells.push({ own, p: o.clone(), v: d.clone().multiplyScalar(sp), type, pen, dmg, t: 0 }); }
export function shellsStep(dt) {
  for (let i = shells.length - 1; i >= 0; i--) { const s = shells[i]; s.t += dt; const L = s.v.length() * dt, d = s.v.clone().normalize(); s.v.y -= 9.8 * dt; const h = cast(s.p, d, L, s.own); const e = h ? h.p : s.p.clone().addScaledVector(d, L);
    FX.spark(e.x, e.y, e.z, s.v.x, s.v.y, s.v.z, { life: .034, g: 0, drag: 0, w: .07, len: .026, c: s.type == HE ? [10, 5, 1.4] : [12, 7, 3.4], solid: 1, px: 2.2, still: 1 });
    if (s.t > .04 && Math.random() < .5) FX.puff({ x: e.x, y: e.y, z: e.z, s0: .25, s1: 1.1, life: .9, f0: rnd(12), c: [.55, .5, .45], al: .16, fi: .02, amb: 1 });
    if (h) { shells.splice(i, 1); land(s, h, d); } else { s.p.copy(e); if (s.t > 3 || Math.abs(e.x) > 460 || Math.abs(e.z) > 460) shells.splice(i, 1); } } }
function land(s, h, d) {
  const back = h.p.clone().addScaledVector(d, -.2), k = s.own == P ? 1 : 2.2;
  if (h.v) { const v = h.v; let thru = true; if (v == P) { hitPlayer(h, s.dmg, s.pen); const big = P.alive; FX.impact(back, h.n, 1, 1); if (s.type == HE) FX.explosion(back, .35); return; }
    if (v.side == s.own.side) { FX.impact(back, h.n, 1, 1); SND.play('ping', back, 3); return; } if (v.armor) { const n = h.ln, a = Math.abs(n.x) > .6 ? v.armor[1] : n.z > .6 ? v.armor[2] : n.y > .6 ? v.armor[2] : v.armor[0]; thru = s.pen > a / Math.max(.2, h.cos); } if (s.type == HE) { splash(back, s, v); hurt(v, thru ? s.dmg * 1.5 : 14, s.own); return; }
    if (thru) { hurt(v, s.dmg * k * rnd(.9, 1.15), s.own); FX.impact(back, h.n, 1.3, 1); SND.play('ping', back, 2.4); } else { FX.impact(back, h.n, 1, 1); SND.play('ping', back, 3); hurt(v, 3, s.own); const r = d.clone().reflect(h.n); for (let i = 0; i < 3; i++) FX.spark(h.p.x, h.p.y, h.p.z, r.x * 90, r.y * 90 + 12, r.z * 90, { life: 1.1, w: .06, c: [10, 6, 3], drag: .3 }); }
    return; }
  if (s.type == HE) { splash(back, s, null); if (h.o?.brk?.k == 'bay') PL.hit(h.o, 3, h.p, d, s.own); } else { if (h.o?.seg && (s.own == P || Math.random() < .5)) { const l = Math.hypot(d.x, d.z) || 1; WRK.hitSeg(h.o.seg, s.own == P ? 2 : 1.6, d.x / l, d.z / l, 7); } if (h.o?.brk) PL.hit(h.o, s.own == P ? 2 : 1.6, h.p, d, s.own); FX.impact(back, h.n, 1.3, h.o?.brk ? 1 : 0); SND.play('ping', back, 2); for (const p of props) if (p.live && p.kind == 'drum' && Math.hypot(p.x - back.x, p.z - back.z) < 1.6) blow(p); }
}
function splash(p, s, skip) { FX.explosion(p, .78); WRK.blast(p, 3.8, 9, s.own); for (const v of vehicles) { if (v == skip || !v.alive || (v != s.own && v.side == s.own.side)) continue; const d = v.pos().distanceTo(p); if (d < 11) { const k = (1 - d / 11) * s.dmg * (v.soft ? 1 : .22); v == P ? (P.hp -= k * .5, P.hp <= 0 && killPlayer()) : hurt(v, k, s.own); } } for (const q of props) if (q.live && Math.hypot(q.x - p.x, q.z - p.z) < 6) q.kind == 'drum' ? blow(q) : 0; }
function blow(q) { if (!q.live) return; q.live = 0; q.write(); setTimeout(() => { const p = V(q.x, q.y + .5, q.z); FX.explosion(p, .5); WRK.blast(p, 2.4, 6); for (const o of props) if (o.live && o.kind == 'drum' && Math.hypot(o.x - q.x, o.z - q.z) < 3) blow(o); for (const v of vehicles) if (v.alive && v.pos().distanceTo(p) < 6) v == P ? (P.hp -= 4, P.hp <= 0 && killPlayer()) : hurt(v, 14); }, rnd(60, 260)); }
WRK.events.hurt = (p, r, k, src) => { for (const v of vehicles) { if (!v.alive) continue; const d = v.pos().distanceTo(p); if (d > r) continue; const q = k * Math.min(1, 1.6 * (1 - d / r)) * (v.soft ? 1 : .8); if (v == P) { P.hp -= q * .6; game.sig = Math.max(game.sig, .6); if (P.hp <= 0) killPlayer(); } else hurt(v, q, src && src.side != v.side ? src : null); } for (const q of props) if (q.live && q.kind == 'drum' && Math.hypot(q.x - p.x, q.z - p.z) < r) blow(q); };
const _dr = {};
function fell(p, dt) { // a trunk hinged at its roots
  if (p.down) { p.sq = Math.max(.45, (p.sq ?? 1) - dt * 2.4); p.tilt = Math.min(p.rest + .05, p.tilt + dt * .3); if (p.sq <= .45) p.moving = 0; return; }
  const X = Math.sin(p.dir), Z = Math.cos(p.dir), old = p.tilt, L = p.h; p.om ??= 0;
  p.om += (old < .16 && !p.torn ? -old * 14 - p.om * 3 : 1.5 * 9.8 / L * Math.sin(old) - p.om * .12) * dt; p.tilt = Math.max(0, p.tilt + p.om * dt); // roots spring back until they tear
  if (p.push > p.tilt && p.tilt < 1.3) { const q = Math.min(p.push, p.tilt + 5 * dt); p.om = Math.max(p.om, Math.min(3.2, (q - old) / dt)); p.tilt = q; } p.push = 0;
  if (!p.torn && p.tilt > .16) { p.torn = 1; SND.play('crack', p, 1); FX.debris(V(p.x, p.y + .3, p.z), 5, 3.5, .5); for (let i = 0; i < 4; i++) FX.trackDust(p.x + X * .4, p.z + Z * .4, X * 1.5, Z * 1.5, .9); }
  p.rest ??= Math.PI / 2 - Math.atan2(ground(p.x + X * L * .85, p.z + Z * L * .85) + .22 - p.y, L * .85) - rnd(.02, .07); // the crown props it up a little, slopes included
  if (p.tilt >= p.rest) { p.tilt = p.rest; if (p.om > .5) { if (!p.bounced) { SND.play('crumble', p, .35); for (let k = .3; k <= 1; k += .12) FX.trackDust(p.x + X * L * k, p.z + Z * L * k, rnd(-1, 1) + Z * rnd(-2, 2), rnd(-1, 1) - X * rnd(-2, 2), .5 + k * .5); FX.debris(V(p.x + X * L * .8, p.y + .4, p.z + Z * L * .8), 4, 3, .35); } p.bounced = 1; p.om *= -.14; } else { p.om = 0; p.down = 1; p.moving = 0; } }
  else if (!p.torn && p.tilt < .003 && Math.abs(p.om) < .01) { p.tilt = 0; p.moving = 0; p.hit = 0; }
}
export function propsStep(dt) { for (const p of props) { if (!p.moving || !p.live) continue; if (p.kind == 'wire') { p.tilt = Math.min(1.5, p.tilt + dt * 9); if (p.tilt >= 1.5) p.moving = 0; } else if (p.kind == 'pole') fell(p, dt); else { p.x += p.vx * dt; p.z += p.vz * dt; const k = Math.exp(-1.5 * dt); p.vx *= k; p.vz *= k; const s = Math.hypot(p.vx, p.vz); p.dir = Math.atan2(p.vx, p.vz); p.tilt = Math.min(1.57, p.tilt + dt * 5); if (pushOut(p.x, p.z, p.r, _dr)) { p.x += _dr.x; p.z += _dr.z; const l = Math.hypot(_dr.x, _dr.z) || 1, n = (p.vx * _dr.x + p.vz * _dr.z) / l; if (n < 0) { p.vx -= 1.4 * n * _dr.x / l; p.vz -= 1.4 * n * _dr.z / l; } } p.vy = (p.vy || 0) - 9.8 * dt; p.y += p.vy * dt; const g = ground(p.x, p.z); if (p.y <= g) { p.y = g; p.vy = p.vy < -2 ? p.vy * -.3 : 0; } if (s < .15 && p.y <= g + .01) p.moving = 0; } p.write(); } }
// ---------- enemies
const ang = (a, b) => Math.atan2(-(b.x - a.x), -(b.z - a.z));
// ---------- dying: hit, flames from the hatches, the blast, then the wreck settles under its own weight
const CHAR = new T.Color(0x2a2320), ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const paintOf = l => l.map(q => [q, q.color.clone(), q.userData.u.uHeat.value]);
const char = (paint, k) => { for (const [q, c0, h] of paint) { q.color.copy(c0).lerp(CHAR, k); setHeat(q, lerp(h, .62, k) + Math.sin(Math.PI * Math.min(1, k)) * .35); } };
const pPaint = paintOf([P.mv.m.body, P.mv.m.gm, P.mv.m.run]);
const jet = (p, d, k) => { FX.puff({ a: 0, x: p.x + rnd(-.15, .15), y: p.y, z: p.z + rnd(-.15, .15), vx: d.x * 9 * k + rnd(-1, 1), vy: d.y * 9 * k, vz: d.z * 9 * k + rnd(-1, 1), s0: .5 * k, s1: 2.3 * k, life: rnd(.35, .7), f0: rnd(2, 6), f1: 44, c: [.10, .08, .07], e: 22, op: 1, heat: .5, drag: 2, lift: 2, fi: .01, fo: .5, al: .85 }); if (Math.random() < .35) FX.spark(p.x, p.y, p.z, d.x * 8 + rnd(-4, 4), d.y * rnd(6, 14), d.z * 8 + rnd(-4, 4), { life: rnd(.4, 1.1) }); };
// let part of a model fly on its own; the rigid body drives the node
function throwPart(node, c0, h, v, w) {
  const home = { parent: node.parent, p: node.position.clone(), r: node.rotation.clone() }; node.updateWorldMatrix(true, false); scene.attach(node); const q = node.quaternion.clone(), at = V(...c0).applyQuaternion(q).add(node.position), o = V();
  const m = { id: 9000 + Math.random() * 1e3 | 0, instanceMatrix: {}, setMatrixAt() { node.quaternion.copy(b.q); node.position.set(b.x, b.y, b.z).sub(o.set(...c0).applyQuaternion(b.q)); node.updateMatrixWorld(true); } }, b = WRK.adopt(m, 0, ...h, at, q); [b.vx, b.vy, b.vz] = v; [b.wx, b.wy, b.wz] = w;
  return { b, back() { WRK.drop(b); home.parent.add(node); node.position.copy(home.p); node.rotation.copy(home.r); } };
}
class Enemy {
  constructor(k, x, z, yaw, o = {}) { Object.assign(this, { k, alive: true, see: 0, seen: null, al: 0, cd: rnd(1, 3), route: null, ri: 0, home: [x, z], yaw, t: rnd(9), losT: rnd(.3), los: false, plan: 0, burst: 0 }, o); }
  pos() { return this.mv ? this.mv.pos : this._p; }
  foes() { return this.side == 'A' ? enemies : foesE; }
  pick() { // nearest useful target: prefer visible ones, spread fire across the line
    const p = this.pos(), c = []; for (const f of this.foes()) { if (!f.alive) continue; const q = f.pos(), d = Math.hypot(q.x - p.x, q.z - p.z); let n = 0; for (const u of units) if (u != this && u.alive && u.tgt == f) n++; let s = -d - n * (f == P ? 26 : 13) + (f == this.tgt ? 14 : 0) + (this.k == 'walker' && f.soft ? 30 : 0); if (this.k == 'atg' && Math.abs(wrap(ang(p, q) - this.yaw)) > 1.15) s -= 200; c.push([s, f, d]); }
    c.sort((a, b) => b[0] - a[0]); let best = c[0]; for (const q of c.slice(0, 3)) if (q[2] < 190 && this.sees(q[1])) { best = q; break; } const t = best?.[1] ?? null; if (t != this.tgt) { this.tgt = t; this.losT = 0; this.los = false; this.react = Math.max(this.react || 0, t == P ? rnd(1.8, 3.2) : rnd(.6, 1.8)); }
  }
  sees(f) { const e = V().copy(this.pos()); e.y += this.eye; const t = f.pos().clone(); t.y += f.mid ?? 1.7; const d = e.distanceTo(t); return d < 260 && !rayStatic(e, t.clone().sub(e).normalize(), d - 1) && FX.smokeBetween(e, t) < .5; }
  look(dt) {
    this.tT = (this.tT ?? rnd(.5)) - dt; if (this.tT <= 0 || (this.tgt && !this.tgt.alive)) { this.tT = rnd(1.4, 2.4); this.pick(); } const t = this.tgt; if (!t) { this.los = false; this.seen = null; this.al = 0; return; }
    this.dist = this.pos().distanceTo(t.pos()); this.losT -= dt; if (this.losT <= 0) { this.losT = .3; this.los = this.dist < 200 && this.sees(t); } this.seen = this.los || !this.seen || this.dist > 60 ? t.pos().clone() : this.seen; this.al = 14; if (this.react > 0) this.react -= dt;
  }
  clear() { // hold fire while a friendly hull is in the way
    const a = this.pos(), b = this.tgt.pos(), dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1; for (const u of vehicles) { if (u == this || u.side != this.side || !u.alive) continue; const q = u.pos(), t = ((q.x - a.x) * dx + (q.z - a.z) * dz) / L; if (t < 2 || t > L) continue; if (Math.abs((q.x - a.x) * dz - (q.z - a.z) * dx) / L < 2.6) return false; } return true;
  }
  aimDir(from, sp) { const T0 = this.tgt, t = (this.los ? T0.pos() : this.seen).clone(); t.y += T0.aimY ?? 1.2; const d = from.distanceTo(t), tf = d / sp; if (this.los) t.add(T0.vel ? T0.vel().multiplyScalar(tf * .85) : P.mv.fwd().multiplyScalar(P.mv.v * tf * .85)); t.y += 4.9 * tf * tf; return t.sub(from).normalize(); }
  // spot to fight from: ring around the target, or a bound forward when it is still far away
  spotFor(r0, r1) { const T0 = this.tgt.pos(), p = this.pos(), far = this.dist > r1 + 25, a = rnd(6.28), r = far ? rnd(32) : rnd(r0, r1), k = far ? Math.min(55, this.dist * .5) / this.dist : 0, x = (far ? lerp(p.x, T0.x, k) : T0.x) + Math.cos(a) * r, z = (far ? lerp(p.z, T0.z, k) : T0.z) + Math.sin(a) * r; if (Math.abs(x) > 212 || Math.abs(z) > 270 || !isFree(x, z)) return null; const over = Math.abs(front) > 125 ? 0 : (this.side == 'A' ? front - z : z - front) - 18; return [x, z, -Math.max(0, over) / 30]; }
}
const spread = (d, k) => { d.x += (Math.random() + Math.random() - 1) * k; d.y += (Math.random() + Math.random() - 1) * k * .6; d.z += (Math.random() + Math.random() - 1) * k; return d.normalize(); };
class Heavy extends Enemy {
  constructor(side, x, z) { const yaw = side == 'A' ? 0 : Math.PI, pts = null; super('heavy', x, z, yaw, { side, eye: 2.6, mid: 1.7, aimY: 1.2, hp: 100, armor: [82, 48, 26], pts, armed: 1 }); this.mv = new Mover(buildTank(side == 'A' ? { color: 0x74764f } : { color: 0x6b5140, enemy: 1 }), x, z, yaw, { max: 9, trail: 200 }); const m = this.mv.m; this.boxes = [{ n: 'hull', min: V(-1.95, .3, -4.05), max: V(1.95, 1.65, 4), node: m.root }, { n: 'tur', min: V(-1.7, .05, -1.5), max: V(1.7, 1.1, 1.9), node: m.tur }]; this.mv.turRate = .55; this.paint = paintOf([m.body, m.hot, m.gm, m.run]); this.ty = m.tur.position.y; }
  vel() { return this.mv.fwd().multiplyScalar(this.mv.v); }
  go(x, z) { const r = path(this.mv.x, this.mv.z, x, z); if (r) { this.route = r; this.ri = 1; } return !!r; }
  step(dt) {
    const mv = this.mv; if (!this.alive) { mv.thr = mv.steer = 0; mv.brake = this.end?.t > 1.4 ? 1 : 0; this.dying(dt); mv.step(dt); return; } this.look(dt); this.plan -= dt; this.cd -= dt;
    if (this.tgt && this.plan <= 0) { this.plan = rnd(6, 10); let best = null, bs = -1e9; const pp = this.tgt.pos(), f = this.tgt.vel ? V(-Math.sin(this.tgt.mv?.yaw ?? this.tgt.yaw), 0, -Math.cos(this.tgt.mv?.yaw ?? this.tgt.yaw)) : P.mv.fwd(); for (let i = 0; i < 12; i++) { const c = this.spotFor(45, 105); if (!c) continue; const [x, z] = c, q = V(x, ground(x, z) + 2.4, z), dd = pp.clone().setY(pp.y + 1.7).sub(q), L = dd.length(), h = rayStatic(q, dd.normalize(), L - 1), flank = 1 - Math.abs(dd.dot(f)) * .5 - (dd.dot(f) < 0 ? .3 : 0), s = (h ? (this.cd > 1.5 ? .8 : .1) : .7) + flank * .9 + c[2] - Math.hypot(x - mv.x, z - mv.z) / 80 + (units.some(e => e != this && e.alive && Math.hypot(e.pos().x - x, e.pos().z - z) < 14) ? -1 : 0); if (s > bs) { bs = s; best = c; } } if (best) this.go(best[0], best[1]); }
    mv.thr = 0; mv.steer = 0; mv.brake = 0; if (this.route) { const q = this.route[this.ri]; if (!q) this.route = null; else { const dx = q[0] - mv.x, dz = q[1] - mv.z, d = Math.hypot(dx, dz); if (d < 3.6) this.ri++; const e = wrap(Math.atan2(-dx, -dz) - mv.yaw); mv.steer = clamp(e * 2.4, -1, 1); mv.thr = Math.abs(e) > .7 ? 0 : (this.al ? .95 : .5) * (this.los && this.cd < .6 ? .25 : 1); } } else if (this.al && this.seen) { const e = wrap(ang(mv.pos, this.seen) - mv.yaw); mv.steer = Math.abs(e) > .12 ? clamp(e * 2, -1, 1) : 0; mv.brake = 1; }
    if (mv.thr > 0) { const n = Math.sin(mv.yaw), c = Math.cos(mv.yaw); for (const u of vehicles) { if (u == this || (u.alive && u.side != this.side)) continue; const q = u.pos(), dx = q.x - mv.x, dz = q.z - mv.z, f = -(dx * n + dz * c), r = dx * c - dz * n; if (f < 2 || f > 15 || Math.abs(r) > 4.4) continue; const go = Math.max(0, u.mv && u.alive ? -(Math.sin(u.mv.yaw) * n + Math.cos(u.mv.yaw) * c) * -u.mv.v : 0); mv.steer = clamp(mv.steer + (r > 0 ? .9 : -.9) * (1 - f / 18), -1, 1); if (mv.v > go + .8 && f < 11) mv.thr = Math.min(mv.thr, clamp((f - 8.6) / 4, .12, 1)); } }
    this.stuck = (mv.thr > .1 && Math.abs(mv.v) < .5) ? (this.stuck || 0) + dt : 0; if (this.stuck > 1.6) { this.rev = 1.6; this.stuck = 0; this.plan = 0; } if (this.rev > 0) { this.rev -= dt; mv.thr = -.8; mv.steer = .5; }
    mv.far = mv.pos.distanceTo(P.mv.pos) > 85; mv.m.links.castShadow = mv.m.wheels.castShadow = !mv.far; const o = mv.m.gun.getWorldPosition(V()); let err = 1; if (this.al && this.seen) err = mv.aim(this.aimDir(o, 300), dt, 1); else mv.aim(mv.fwd().setY(.02), dt, .5); mv.step(dt); mv.m.hot && setHeat(mv.m.hot, .55); if (Math.random() < dt * 9) FX.exhaust(mv.m.root.localToWorld(V(rnd() < .5 ? 1.52 : -1.52, 2.85, 3.08)), .3 + Math.abs(mv.thr) * .5);
    if (this.los && this.al && err < .02 && this.cd <= 0 && !(this.react > 0) && !this.clear()) this.cd = .5; if (this.los && this.al && err < .02 && this.cd <= 0 && !(this.react > 0)) { const mz = mv.m.muz.getWorldPosition(V()), d = spread(V(0, 0, -1).transformDirection(mv.m.muz.matrixWorld), .010 + Math.abs(mv.v) * .0016); shoot(this, mz, d, AP, 300, 98, rnd(13, 19)); FX.muzzle(mz, d, .9); SND.play('shot', mz); mv.recoil(.9); this.cd = rnd(6.5, 9); setHeat(mv.m.gm, .7); this.plan = Math.min(this.plan, 1); }
  }
  die() { const mv = this.mv, toss = Math.random() < .45; this.end = { t: 0, toss, fuse: toss ? rnd(.55, 1.3) : rnd(.18, .5), el: mv.el, pops: toss ? 0 : 1 + (Math.random() * 3 | 0), next: rnd(1, 2.2), lean: rnd(-.12, .12) || .1, gun: rnd(-.17, -.1) }; const p = mv.pos.clone().add(V(rnd(-.8, .8), 1.7, rnd(-1, 1))); FX.impact(p, V(0, 1, 0), 1.2, 1); FX.flash(p, [1, .7, .35], 260, 8); SND.play('shot', p); mv.rv += rnd(-.25, .25); mv.pv += rnd(-.15, .15); }
  dying(dt) {
    const E = this.end, mv = this.mv, m = mv.m; if (!E || E.done) return; const was = E.t; E.t += dt; const u = E.t - E.fuse, ring = (x, z) => m.root.localToWorld(V(x, 1.75, z)), up = V(rnd(-.1, .1), 1, rnd(-.1, .1));
    if (u < 0) { const k = .5 + .6 * E.t / E.fuse; if (Math.random() < dt * 45 * k) jet(E.toss ? m.tur.localToWorld(V(-.55, 1.15, .6)) : ring(rnd(-1, 1), 2.6), up, k); if (Math.random() < dt * 25) FX.burn(ring(rnd(-1.2, 1.2), rnd(-1.4, 2.8)), .4 * k); char(this.paint, .25 * ease(E.t / E.fuse)); return; }
    if (was < E.fuse) { // the magazine goes
      const p = mv.pos.clone().add(V(0, 1.6, 0)); FX.explosion(p, E.toss ? 1.4 : 1.05); mv.vy -= 1.1; mv.rv += rnd(-.7, .7); mv.pv += rnd(-.5, .5); mv.trkL = 0;
      if (E.toss) { const f = mv.fwd().multiplyScalar(mv.v); mv.off = 1; this.part = throwPart(m.tur, [0, .6, .2], [1.45, .55, 1.75], [f.x + rnd(-3, 3), rnd(8, 13), f.z + rnd(-3, 3)], [rnd(-2.6, 2.6), rnd(-1.5, 1.5), rnd(-2.6, 2.6)]); }
    }
    char(this.paint, .25 + .75 * ease(u / 2.6)); if (E.toss) { if (u < 1.8 && Math.random() < dt * 60 * (1 - u / 1.8)) jet(ring(rnd(-.5, .5), rnd(-.6, .4)), up, 1.5 - u * .4); const b = this.part.b; if (u < 2.4 && b.y - ground(b.x, b.z) > 1 && Math.random() < dt * 40) FX.puff({ x: b.x, y: b.y, z: b.z, s0: .7, s1: 2.8, life: 1.7, f0: rnd(12), c: [.10, .09, .08], al: .6, heat: .3, fi: .03, fo: .2 }); if (!E.land && u > .5 && b.on) { E.land = 1; SND.play('clang2', V(b.x, b.y, b.z), 1.3); for (let i = 0; i < 6; i++) FX.trackDust(b.x, b.z, rnd(-3, 3), rnd(-3, 3), 1); } }
    else { const k = ease(u / .9), wob = Math.exp(-u * 3) * Math.sin(u * 16) * .03; mv.el = lerp(E.el, E.gun, clamp(u * u * 5)) + (u > .45 ? wob : 0); m.tur.position.y = this.ty + .16 * Math.sin(Math.min(1, u * 5) * Math.PI) * .9 - .06 * k; m.tur.rotation.z = E.lean * k + wob; }
    if (E.pops > 0 && u > E.next) { E.pops--; E.next = u + rnd(.5, 1.8); const p = ring(rnd(-1, 1), rnd(-1.5, 2.8)); FX.explosion(p, rnd(.22, .4)); for (let i = 0; i < 6; i++) jet(p, up, 1); mv.rv += rnd(-.2, .2); }
    if (u > 6) E.done = 1;
  }
  revive(x, z) { const mv = this.mv, m = mv.m; this.part?.back(); this.part = this.end = null; mv.off = 0; for (const [q, c, h] of this.paint) { q.color.copy(c); setHeat(q, h); } m.tur.position.y = this.ty; m.tur.rotation.z = 0; Object.assign(mv, { x, z, y: ground(x, z), yaw: this.side == 'A' ? 0 : Math.PI, v: 0, w: 0, vy: 0, pitch: 0, roll: 0, pv: 0, rv: 0, tyaw: 0, tv: 0, el: 0, trkL: 1 }); mv.pose(); this.hp = 100; }
}
class Walker extends Enemy {
  constructor(side, x, z) { const yaw = side == 'A' ? 0 : Math.PI, pts = null; super('walker', x, z, yaw, { side, eye: 1, mid: .5, aimY: .2, hp: 34, soft: 1, pts, armed: 1 }); this.w = buildWalker(side == 'A' ? 0x5c6240 : 0x7a5b3a); this.x = x; this.z = z; this.v = 0; this.hy = 0; this._p = V(x, ground(x, z), z); this.boxes = [{ n: 'b', min: V(-1, -.7, -1.4), max: V(1, 1.5, 1.4), node: this.w.body }]; this.gy = 0; walk(this.w, x, ground(x, z), z, yaw, 0, .01, 1.9); this.w.root.updateMatrixWorld(true); }
  vel() { return V(-Math.sin(this.yaw) * this.v, 0, -Math.cos(this.yaw) * this.v); }
  revive(x, z) { this.part?.back(); this.part = this.end = null; this.w.body.rotation.set(0, 0, 0, 'XYZ'); this.x = x; this.z = z; this.v = 0; this.gy = ground(x, z); this.yaw = this.side == 'A' ? 0 : Math.PI; this._p.set(x, this.gy + 1.6, z); this.w.mat.color.set(0xffffff); setHeat(this.w.mat, .34); this.w.head.rotation.set(0, 0, 0); for (const l of this.w.legs) l.p = null; walk(this.w, x, this.gy, z, this.yaw, 0, .01, 1.9); this.w.root.updateMatrixWorld(true); this.hp = 34; }
  go(x, z) { const r = path(this.x, this.z, x, z); if (r) { this.route = r; this.ri = 1; } return !!r; }
  step(dt) {
    if (!this.alive) return this.dying(dt); this.look(dt); this.cd -= dt; this.plan -= dt; this.t += dt; if (this.tgt && this.plan <= 0) { this.plan = rnd(3, 5.5); let best = null, bs = -1e9; for (let i = 0; i < 8; i++) { const c = this.spotFor(28, 60); if (!c) continue; const s = c[2] - Math.hypot(c[0] - this.x, c[1] - this.z) / 70 + rnd(.4); if (s > bs) { bs = s; best = c; } } if (best) this.go(best[0], best[1]); }
    let want = 0; if (this.route) { const q = this.route[this.ri]; if (!q) this.route = null; else { const dx = q[0] - this.x, dz = q[1] - this.z; if (Math.hypot(dx, dz) < 2.5) this.ri++; const e = wrap(Math.atan2(-dx, -dz) - this.yaw); this.yaw += clamp(e * 3, -1.7, 1.7) * dt; want = Math.abs(e) > .9 ? 0 : this.al ? 7.5 : 3; } } this.v = damp(this.v, want, 3, dt); this.x -= Math.sin(this.yaw) * this.v * dt; this.z -= Math.cos(this.yaw) * this.v * dt; const y = ground(this.x, this.z); this.gy = damp(this.gy || y, y, 5, dt); this._p.set(this.x, this.gy + 1.6, this.z); walk(this.w, this.x, this.gy, this.z, this.yaw, this.v, dt, 1.9 + Math.sin(this.t * 6) * .05 * this.v / 5); const e = this.seen && this.al ? wrap(ang(this._p, this.seen) - this.yaw) : Math.sin(this.t * .6) * .7; this.hy += clamp(wrap(e - this.hy) * 5, -2, 2) * dt; this.w.head.rotation.y = this.hy; this.w.root.updateMatrixWorld(true);
    if (this.al && this.los && !(this.react > 0)) { if (this.cd <= 0 && !this.clear()) this.cd = .5; if (this.cd <= 0) { this.burst = 5; this.cd = rnd(2.4, 3.8); } if (this.burst > 0 && (this.bt = (this.bt || 0) - dt) <= 0 && Math.abs(wrap(e - this.hy)) < .15) { this.burst--; this.bt = .15; const s = this.burst % 2 ? .64 : -.64, o = this.w.head.localToWorld(V(s, .32, -1.8)), d = spread(this.aimDir(o, 420), .028); bullet(this, o, d, 1.5); FX.muzzle(o, d, .22); SND.play('auto', o); } }
  }
  die() { const w = this.w; this.end = { t: 0, fuse: rnd(.3, .75), vy: 0, dir: Math.random() < .5 ? -1 : 1, rz: 0, rx: 0, z: rnd(.22, .5), x: rnd(-.25, .2), wz: 0, hd: w.head.rotation.y, pop: Math.random() < .45, v: this.v }; const p = w.body.position.clone(); FX.impact(p, V(0, 1, 0), 1, 1); FX.flash(p, [1, .7, .35], 160, 9); SND.play('clang2', p, .8); this.paint ??= paintOf([w.mat]); }
  dying(dt) {
    const E = this.end, w = this.w; if (!E || E.done) return; const was = E.t, B = w.body; E.t += dt; const u = E.t - E.fuse, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw); E.v *= Math.exp(-(u < 0 ? 1.6 : 3.5) * dt); const mx = -sn * E.v * dt, mz = -cs * E.v * dt; this.x += mx; this.z += mz; this._p.x += mx; this._p.z += mz; B.position.x += mx; B.position.z += mz;
    if (u < 0) { // staggers: hydraulics gone, legs shaking
      const k = E.t / E.fuse; E.rz = E.dir * (.16 * ease(k) + Math.sin(E.t * 31) * .035); E.rx = Math.sin(E.t * 23) * .04 - .08 * k; B.position.y -= .5 * dt * k; w.head.rotation.y = E.hd + Math.sin(E.t * 37) * .12; if (Math.random() < dt * 40) jet(B.localToWorld(V(rnd(-.4, .4), .7, rnd(0, .9))), V(rnd(-.4, .4), 1, rnd(-.4, .4)), .55); char(this.paint, .2 * k);
    } else {
      if (was < E.fuse) { FX.explosion(B.position.clone(), .72); E.vy = 1.6; E.wz = E.dir * 1.2; if (E.pop) this.part = throwPart(w.head, [0, .3, -.1], [.55, .3, .55], [rnd(-4, 4), rnd(6, 10), rnd(-4, 4)], [rnd(-6, 6), rnd(-4, 4), rnd(-6, 6)]); for (const l of w.legs) l.kick = rnd(.2, .9); }
      const g = ground(B.position.x, B.position.z) + .62; E.vy -= 9.8 * dt; B.position.y += E.vy * dt; if (B.position.y < g) { if (E.vy < -1.5) { for (let i = 0; i < 7; i++) FX.trackDust(B.position.x, B.position.z, rnd(-3, 3), rnd(-3, 3), .9); SND.play('clang2', B.position, .7); } B.position.y = g; E.vy = E.vy < -1.2 ? E.vy * -.24 : 0; }
      E.wz += ((E.dir * E.z - E.rz) * 26 - E.wz * 5) * dt; E.rz += E.wz * dt; E.rx = damp(E.rx, E.x, 4, dt); if (!E.pop) { w.head.rotation.x = damp(w.head.rotation.x, -.42, 5, dt); w.head.rotation.z = damp(w.head.rotation.z, E.dir * .18, 4, dt); }
      for (const l of w.legs) if (l.kick > .005) { const k = l.kick * (1 - Math.exp(-6 * dt)); l.kick -= k; l.p.x += (l.sx * cs + l.sz * sn * .5) * k; l.p.z += (-l.sx * sn + l.sz * cs * .5) * k; l.p.y = ground(l.p.x, l.p.z); } char(this.paint, .2 + .8 * ease(u / 1.8)); if (u < 1 && Math.random() < dt * 30 * (1 - u)) jet(B.localToWorld(V(0, .5, .3)), V(0, 1, 0), .8); if (u > 4) E.done = 1;
    }
    B.rotation.set(E.rx, this.yaw, E.rz, 'YXZ'); for (const l of w.legs) { const y = ground(l.p.x, l.p.z); if (l.p.y > y) l.p.y = Math.max(y, l.p.y - 5 * dt); } poseLegs(w); w.root.updateMatrixWorld(true);
  }
}
class ATG extends Enemy {
  constructor(side, x, z) { const yaw = side == 'A' ? 0 : Math.PI; super('atg', x, z, yaw, { side, mid: .8, aimY: .1, eye: 1.2, hp: 45, soft: 1, armed: 1 }); this.g = buildATG(side == 'A' ? 0x5c6240 : 0x6d5438); const y = ground(x, z); this.g.root.position.set(x, y, z); this.g.root.rotation.y = yaw; this._p = V(x, y + 1, z); this.hy = 0; this.el = 0; this.rec = 0; this.boxes = [{ n: 'b', min: V(-1.4, .1, -.9), max: V(1.4, 1.6, 1.1), node: this.g.tur }]; this.g.root.updateMatrixWorld(true); }
  step(dt) { if (!this.alive) return this.dying(dt); this.look(dt); this.cd -= dt; this.t += dt; this.rec = Math.max(0, this.rec - dt * 1.6); this.g.bar.position.z = this.rec * .5; const o = this.g.gun.getWorldPosition(V()); let e = Math.sin(this.t * .35) * .5, el = 0, k = .25; if (this.al && this.seen) { const d = this.aimDir(o, 360); e = clamp(wrap(Math.atan2(-d.x, -d.z) - this.yaw), -1.15, 1.15); el = Math.asin(d.y); k = .6; if (Math.abs(e - this.hy) < .012 && this.clear() && this.los && this.cd <= 0 && !(this.react > 0)) { const mz = this.g.muz.getWorldPosition(V()), q = spread(V(0, 0, -1).transformDirection(this.g.muz.matrixWorld), .009); shoot(this, mz, q, AP, 360, 105, rnd(12, 17)); FX.muzzle(mz, q, .8); SND.play('shot', mz); this.cd = rnd(6, 8); this.rec = 1; } } this.hy += clamp((e - this.hy) * 6, -k, k) * dt; this.el = damp(this.el, el, 6, dt); this.g.tur.rotation.y = this.hy; this.g.gun.rotation.x = this.el; this.g.root.updateMatrixWorld(true); }
  die() { this.end = { t: 0, fuse: rnd(.12, .45), el: this.el, z: rnd(.1, .24) * (Math.random() < .5 ? -1 : 1), x: rnd(-.12, .05), pops: 1 + (Math.random() * 3 | 0), next: rnd(.7, 1.6) }; this.paint ??= paintOf([this.g.mat]); const p = this._p.clone(); FX.impact(p, V(0, 1, 0), 1.1, 1); FX.flash(p, [1, .7, .35], 200, 9); SND.play('clang2', p, .8); }
  dying(dt) {
    const E = this.end, g = this.g; if (!E || E.done) return; const was = E.t; E.t += dt; const u = E.t - E.fuse; if (u < 0) { if (Math.random() < dt * 40) jet(g.root.localToWorld(V(rnd(-.6, .6), .9, .6)), V(0, 1, 0), .7); return; }
    if (was < E.fuse) FX.explosion(this._p.clone(), .95); const k = ease(u / .7), wob = Math.exp(-u * 3.4) * Math.sin(u * 15) * .05; g.gun.rotation.x = lerp(E.el, -.22, clamp(u * u * 6)) + (u > .4 ? wob : 0); g.tur.rotation.z = E.z * k + wob; g.tur.rotation.x = E.x * k; g.tur.position.y = (E.y0 ??= g.tur.position.y) + .35 * Math.sin(Math.PI * Math.min(1, u / .45)) * Math.exp(-u); char(this.paint, ease(u / 1.8));
    if (E.pops > 0 && u > E.next) { E.pops--; E.next = u + rnd(.3, 1.2); const p = g.root.localToWorld(V(rnd(-1.6, 1.6), .5, rnd(.4, 1.6))); FX.explosion(p, rnd(.18, .34)); } if (u > 5) E.done = 1; g.root.updateMatrixWorld(true);
  }
}
export function hurt(v, k, src) { if (!v.alive || v == P || (src && src.side == v.side)) return; v.hp -= k; if (src?.alive && src != v.tgt && Math.random() < .4) { v.tgt = src; v.losT = 0; v.los = false; v.react = Math.max(v.react || 0, .8); } if (v.hp <= 0) { v.alive = false; v.los = false; v.tgt = null; v.route = null; v.burnT = 45; v.dead = 0; v.back = rnd(24, 40); v.die(); if (src == P) game.kills = (game.kills || 0) + 1; } }
P.pos = () => P.mv.pos;
// ---------- order of battle
let foesE = [P], front = 0; const REAR = { A: 232, E: -232 };
const _sp = {}, open = (x, z) => { for (let r = 0; r < 60; r += 3) for (let a = 0; a < 6.28; a += .7) { const X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (isFree(X, Z) && !hullOut({ x: X, z: Z, c: 1, s: 0, hx: 2.2, hz: 4.4 }, _sp) && !vehicles.some(v => Math.hypot(v.pos().x - X, v.pos().z - Z) < 9)) return [X, Z]; } return [x, z]; };
const rear = s => open(rnd(-60, 60), REAR[s]);
export function spawn() {
  vehicles = [P]; const add = (C, side, x, z) => { const u = new C(side, ...open(x, z)); units.push(u); vehicles.push(u); (side == 'A' ? allies : enemies).push(u); };
  for (const [side, s] of [['A', 1], ['E', -1]]) { // three echelons: guns in the trench line, walkers behind it, armour ready to pass through the gaps
    const h = [-160, -118, -74, -32, 30, 72, 114, 158]; if (side == 'E') h.push(-4); for (const x of h) add(Heavy, side, x, s * (122 + Math.abs(x) % 9)); for (const x of [-176, -138, -90, -52, 48, 92, 134, 178]) add(Walker, side, x, s * 98); for (const x of [-100, -22, 62, 140]) add(ATG, side, x, s * 90); } foesE = [P, ...allies];
}
export const strength = s => (s == 'A' ? allies : enemies).filter(u => u.alive).length + game.force[s] + (s == 'A' && P.alive ? 1 : 0);
// ---------- vehicles are solid: real footprints, momentum shared along each hull's heading, off-centre hits turn it
const FOOT = { walker: [1.5, 1.7], atg: [2.7, 1.9] }, _w = {}, _c = {};
const foot = v => { if (v.mv) return v.mv.box(); const y = v.yaw, c = Math.cos(y), n = Math.sin(y), [hx, hz] = FOOT[v.k], o = v.k == 'atg' ? -.9 : 0, p = v.k == 'walker' ? v : v._p; return { x: p.x + o * n, z: p.z + o * c, c, s: n, hx, hz }; };
function shove(v, x, z) { if (v.k == 'atg' || !(x || z)) return; if (v.mv) { v.mv.x += x; v.mv.z += z; v.moved = 1; return; } v.x += x; v.z += z; if (!v.alive) { const w = v.w, y = ground(v.x, v.z) - ground(v.x - x, v.z - z); for (const p of [v._p, w.body.position, ...w.legs.map(l => l.p)]) { p.x += x; p.z += z; p.y += y; } poseLegs(w); w.root.updateMatrixWorld(true); } }
function separate(dt) {
  const L = vehicles, B = L.map(foot);
  let hit = true; for (let it = 0; it < 3 && hit; it++) { hit = false; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const A = B[i], D = B[j], dx = A.x - D.x, dz = A.z - D.z; if (dx * dx + dz * dz > 85) continue; if (!sat(A, D, _c)) continue; const a = L[i], b = L[j], m = v => v.k == 'atg' ? 0 : v.k == 'walker' ? 6 : v.alive ? 1 : .3, wa = m(a), wb = m(b); if (!(wa + wb)) continue; hit = true; const { nx, nz } = _c, q = (_c.d + .005) / (wa + wb);
    shove(a, nx * q * wa, nz * q * wa); shove(b, -nx * q * wb, -nz * q * wb); A.x += nx * q * wa; A.z += nz * q * wa; D.x -= nx * q * wb; D.z -= nz * q * wb; if (it) continue;
    const p = a.mv, r = b.mv, ha = p ? -(A.s * nx + A.c * nz) : 0, hb = r ? -(D.s * nx + D.c * nz) : 0, vn = (p ? p.v * ha : 0) - (r ? r.v * hb : 0); // closing speed along the contact normal
    if (vn < 0) { const J = -vn / (wa * ha * ha + wb * hb * hb + .12), t = clamp(J * .05, 0, .12); if (p) { p.v += J * ha * wa * .9; p.pv += J * ha * wa * .02; } if (r) { r.v -= J * hb * wb * .9; r.pv -= J * hb * wb * .02; } const X = (A.x + D.x) / 2, Z = (A.z + D.z) / 2; if (p && a.alive) p.w += ((Z - A.z) * nx - (X - A.x) * nz) * t * .5; if (r && b.alive) r.w -= ((Z - D.z) * nx - (X - D.x) * nz) * t * .5; if (-vn > 1.5) { const h = V(X, ground(X, Z) + 1.2, Z); SND.play('ping', h, 2); FX.impact(h, V(0, 1, 0), .3, 1); if (a == P || b == P) { game.shake = Math.max(game.shake, clamp(-vn * .1, .1, .8)); SND.play('thud', null, clamp(-vn / 8)); } } }
  } }
  for (const u of L) { if (u.k == 'walker' && u.alive && pushOut(u.x, u.z, 1.5, _w)) { u.x += _w.x; u.z += _w.z; } if (u.moved) { u.moved = 0; if (hullOut(u.mv.box(), _w)) { u.mv.x += _w.x; u.mv.z += _w.z; } u.mv.pose(); } }
  // raise the gun over friends and wrecks instead of poking it through them
  for (const v of L) { const t = v.mv; if (!t || !v.alive) continue; const a = t.yaw + t.tyaw, n = Math.sin(a), c = Math.cos(a), o = { x: t.x - n * 4.2, z: t.z - c * 4.2, c, s: n, hx: .45, hz: 3.4 }; for (let i = 0; i < L.length; i++) { const u = L[i]; if (u == v || u.k == 'walker' || (u.alive && u.side != v.side)) continue; const q = B[i]; if (Math.abs(q.x - o.x) + Math.abs(q.z - o.z) < 12 && sat(o, q, _c)) { t.lift = .5; break; } } }
}
const unseen = u => { const d = u.pos().distanceTo(P.mv.pos); if (d > 150) return true; const a = Math.abs(wrap(ang(P.mv.pos, u.pos()) - P.mv.yaw - P.mv.tyaw)); return d > 45 && a > 1.2; };
const wreckStep = dt => WRK.step(dt, vehicles.filter(v => v.mv).map(v => v.mv));
let vt = 0, vi = 0;
export function enemiesStep(dt) {
  for (const e of units) { e.step(dt); if (!e.alive) { e.dead += dt; if (e.burnT > 0 && !(e.end && e.end.t < e.end.fuse)) { e.burnT -= dt; if (Math.random() < dt * 13) FX.burn(e.pos().clone().add(V(0, e.k == 'heavy' ? 1.7 : .4, 0)), e.k == 'heavy' ? .95 : .55, e.burnT < 14); } if (e.revive && !game.over && e.dead > e.back && game.force[e.side] > 0 && (e.dead > 80 || unseen(e))) { game.force[e.side]--; e.revive(...rear(e.side)); Object.assign(e, { alive: true, tgt: null, cd: 2, plan: 0, burst: 0, spot: 0, react: 0, burnT: 0 }); } } }
  separate(dt); PL.step(dt); wreckStep(dt); const mean = (l, d) => { const a = l.filter(u => u.alive && u.k != 'atg'); return a.length ? a.reduce((s, u) => s + u.pos().z, 0) / a.length : d; }; front = damp(front, clamp((mean(foesE, 130) + mean(enemies, -130)) / 2, -140, 140), .3, dt);
  for (const u of allies) if (u.alive && u.los && u.tgt) u.tgt.spot = 9; if ((vt -= dt) <= 0) { vt = .08; const e = enemies[vi++ % enemies.length]; if (e.alive && P.alive && e.pos().distanceTo(P.mv.pos) < 190 && e.sees(P)) e.spot = 9; }
  for (const f of fires) if (Math.random() < dt * 9 && Math.hypot(f.x - P.mv.x, f.z - P.mv.z) < 260) FX.burn(V(f.x, f.y, f.z), f.s, Math.random() < .5); shelling(dt);
}
// harassing artillery walks over no man's land; it never lands on top of a vehicle
let st = 6, salvo = 0, sx = 0, sz = 0;
function shelling(dt) {
  if ((st -= dt) > 0 || game.over) return; if (salvo <= 0) { salvo = 2 + rnd(4) | 0; sx = rnd(-190, 190); sz = front + rnd(-65, 65); } salvo--; st = salvo ? rnd(.5, 1.3) : rnd(5, 12);
  const x = sx + rnd(-16, 16), z = sz + rnd(-16, 16); if (vehicles.some(v => Math.hypot(v.pos().x - x, v.pos().z - z) < 18) || Math.hypot(x - P.mv.x, z - P.mv.z) > 300) return; const q = V(x, ground(x, z) + .3, z); FX.explosion(q, rnd(.7, 1.15)); WRK.blast(q, 4);
}
export function order(s) { game.order = s; game.orderT = 7; SND.play('beep'); }
const end = (w, spare) => { game.over = true; game.win = w; game.down = false; order(w ? '적 전멸   ENTER 재시작' : spare ? '예비 차량 소진   ENTER 재시작' : '아군 전멸   ENTER 재시작'); };
let mark = [0, -60], mt = 0;
export function mission(dt) {
  game.time += dt; game.orderT -= dt; if (game.over) return; if (strength('E') <= 0) return end(true); if (!P.alive && !game.down) return end(false, strength('A') > 0);
  if ((mt -= dt) <= 0) { mt = 1.5; let b = 1e9; for (const e of enemies) if (e.alive) { const q = e.pos(), d = q.distanceTo(P.mv.pos); if (d < b) { b = d; mark = [q.x, q.z]; } } }
  if (P.alive && P.mv.pos.z > SUPPLY && Math.abs(P.mv.v) < .4 && !P.repair) { const q = P.ammo[AP] < 30 ? AP : P.ammo[HE] < 16 ? HE : -1; if (q >= 0) { P.repair = 1; P.msg = '탄약 보급 ' + P.ammo[AP] + ' / ' + P.ammo[HE]; if ((game.sup = (game.sup || 0) + dt) > .7) { game.sup = 0; P.ammo[q]++; if (P.rel < -1) P.rel = 0; SND.play('rack'); } } }
}
export const SUPPLY = 175, objective = () => mark;
FX.events.boom = (p, s) => { SND.play('boom', p, s); const c = P.mv.pos.distanceTo(p); game.shake = Math.max(game.shake, clamp(1.4 * s * (1 - c / 70), 0, 1.6)); game.sig = Math.max(game.sig, clamp(.5 * s * (1 - c / 40), 0, .5)); game.glow = Math.max(game.glow, clamp(1.6 * s * (1 - c / 150), 0, 2)); };
