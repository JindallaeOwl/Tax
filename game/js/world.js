import { T, V, mat, Batch, DET, fbm, noise, clamp, lerp, seeded, cbox, loft } from './util.js';
export const scene = new T.Scene();
export const SUN = V(-.62, .50, .46).normalize();
export const obstacles = [];            // {k:'box'|'cyl', x,z,y,h, r | hx,hz,ry, live}
export const houses = [];               // breakable masonry, see wreck.js
export const plants = [];               // storage tanks and pipe racks, see plant.js
export const props = [];                // crushable
export const fires = [];                // long-burning wreckage {x,y,z,s}
export const BX = 232, BZ = 290;        // edge of the battlefield
const R = seeded(77), rr = (a, b) => a + R() * (b - a);

// ---------- front line layout: two trench systems facing each other across no man's land
const GAPS = [-150, -75, 0, 75, 150], gapAt = x => Math.min(...GAPS.map(g => Math.abs(x - g)));   // vehicle crossings
export const trenches = [];             // polylines [[x,z]...]
for (const s of [1, -1]) {
  let run = []; for (let x = -216; x <= 216; x += 6) { if (gapAt(x) < 10) { if (run.length > 1) trenches.push(run); run = []; continue; } run.push([x, s * (80 + (Math.floor((x + 216) / 12) % 2 ? 4 : -4) + Math.sin(x * .023 + s) * 6)]); } if (run.length > 1) trenches.push(run);
  for (const x of [-112, 38, 112]) { const q = []; for (let i = 0; i <= 8; i++) q.push([x + (i % 2 ? 3.5 : -3.5), s * (84 + i * 8)]); trenches.push(q); }
}
// ---------- terrain
const S = 960, N = 480, C = S / N, W = N + 1, HM = new Float32Array(W * W), MUD = new Float32Array(W * W);
const roadX = z => Math.sin(z * .021) * 5;
function hf(x, z) {
  const d = Math.max(Math.abs(x) - BX + 14, Math.abs(z) - BZ + 14, 0), road = clamp((Math.abs(x - roadX(z)) - 7) / 22), k = clamp(d / 70);
  let h = (fbm(x * .0105 + 5, z * .0105 + 9, 3) - .47) * 17 * lerp(.3, 1, road) + k * k * (3 - 2 * k) * (17 + 16 * fbm(x * .012, z * .012 + 7, 3));
  return h + (fbm(x * .10, z * .10, 3) - .5) * .8;
}
for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const x = i * C - S / 2, z = j * C - S / 2; HM[j * W + i] = hf(x, z); MUD[j * W + i] = .45 * clamp(1.5 - Math.abs(x - roadX(z)) / 4); }
export function ground(x, z) { x = clamp((x + S / 2) / C, 0, N - .001); z = clamp((z + S / 2) / C, 0, N - .001); const i = x | 0, j = z | 0, u = x - i, v = z - j, k = j * W + i; return lerp(lerp(HM[k], HM[k + 1], u), lerp(HM[k + W], HM[k + W + 1], u), v); }
export function groundN(x, z, o = V()) { const e = 1.2; return o.set(ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)).normalize(); }
const stamp = (x0, z0, x1, z1, f) => { const c = v => clamp(Math.round((v + S / 2) / C), 0, N); for (let j = c(z0); j <= c(z1); j++) for (let i = c(x0); i <= c(x1); i++) f(j * W + i, i * C - S / 2, j * C - S / 2); };
const sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
// level building plots
function pad(x, z, r) { const h = ground(x, z); stamp(x - r * 1.6, z - r * 1.6, x + r * 1.6, z + r * 1.6, (k, X, Z) => { HM[k] = lerp(h, HM[k], sm(r, r * 1.6, Math.hypot(X - x, Z - z))); }); }
function mound(x, z, ry, L, w, h) { const c = Math.cos(ry), s = Math.sin(ry), r = L + w; stamp(x - r, z - r, x + r, z + r, (k, X, Z) => { const u = (X - x) * c - (Z - z) * s, v = (X - x) * s + (Z - z) * c, d = Math.hypot(Math.max(0, Math.abs(u) - L), v); const q = 1 - sm(0, w, d); HM[k] += h * q; MUD[k] = Math.max(MUD[k], q * .5); }); }
function crater(x, z, r, dp = r * .36) { stamp(x - r * 1.8, z - r * 1.8, x + r * 1.8, z + r * 1.8, (k, X, Z) => { const q = Math.hypot(X - x, Z - z) / r; HM[k] += q < 1 ? -dp * (1 - q * q) + dp * .28 * q * q : dp * .28 * (1 - sm(1, 1.75, q)); MUD[k] = Math.max(MUD[k], 1 - sm(.7, 1.7, q)); }); }
const TOWN = [[-34, 30, 12, 9, .1], [-52, 8, 11, 13, -.15], [-30, -22, 13, 10, .05], [-58, -34, 10, 10, .3], [32, 34, 11, 12, -.08], [54, 16, 12, 9, .2], [30, -14, 10, 14, 0], [52, -38, 12, 10, -.2], [-84, 26, 10, 9, .5], [-92, -12, 12, 9, -.3]];
for (const [x, z, w, d] of TOWN) pad(x, z, Math.max(w, d) * .75);
for (const s of [1, -1]) for (const [x, r] of [[-72, 26], [0, 22], [74, 26], [150, 20], [-150, 20]]) pad(x, s * 246, r); pad(152, 4, 40);
{ // trenches: distance field over all segments, then cut and throw up a parapet
  const D = new Float32Array(W * W).fill(1e3); for (const t of trenches) for (let i = 1; i < t.length; i++) { const [ax, az] = t[i - 1], [bx, bz] = t[i], ex = bx - ax, ez = bz - az, L = ex * ex + ez * ez; stamp(Math.min(ax, bx) - 9, Math.min(az, bz) - 9, Math.max(ax, bx) + 9, Math.max(az, bz) + 9, (k, X, Z) => { const q = clamp(((X - ax) * ex + (Z - az) * ez) / L); D[k] = Math.min(D[k], Math.hypot(X - ax - ex * q, Z - az - ez * q)); }); }
  for (let k = 0; k < D.length; k++) if (D[k] < 9) { const d = D[k]; HM[k] += -1.9 * (1 - sm(1, 3, d)) + .75 * sm(1.8, 3.4, d) * (1 - sm(4.2, 8, d)); MUD[k] = Math.max(MUD[k], 1 - sm(3, 8.5, d)); }
}
const plots = [...TOWN.map(q => [q[0], q[1], 10]), [152, 4, 42]], clear = (x, z, r) => plots.every(p => Math.hypot(p[0] - x, p[1] - z) > p[2] + r) && trenches.every(t => t.every(p => Math.hypot(p[0] - x, p[1] - z) > r + 5));
for (let i = 0; i < 760; i++) { const x = rr(-225, 225), z = (R() + R() + R() - 1.5) * 105, r = R() < .12 ? rr(5.5, 9) : rr(2.6, 5); if (clear(x, z, r) && (Math.abs(x - roadX(z)) > r + 5 || R() < .2)) crater(x, z, r); }
for (const s of [1, -1]) for (let i = 0; i < 16; i++) { const x = rr(-205, 205), z = s * rr(100, 205); if (clear(x, z, 9) && Math.abs(x) > 16) mound(x, z, rr(-.35, .35), rr(4, 8), 4.5, rr(1.3, 2)); }
for (let i = 0; i < 18; i++) { const x = rr(-205, 205), z = rr(-54, 54); if (clear(x, z, 8) && Math.abs(x) > 18) mound(x, z, rr(-.8, .8), rr(3, 9), 5, rr(1.2, 2.4)); }
{
  const m = mat({ det: DET.sand, scale: .16, ground: 1, rough: .95, metal: 0, heat: .1, bump: .10, env: .6 }), n = 40, nv = V();
  for (let cj = 0; cj < N; cj += n) for (let ci = 0; ci < N; ci += n) { // tiles, coarse outside the battlefield, skirts hide the seams
    const far = Math.abs((ci + n / 2) * C - S / 2) > BX + 60 || Math.abs((cj + n / 2) * C - S / 2) > BZ + 60, st = far ? 4 : 1, q = n / st + 3, p = [], nn = [], e = [], ix = [];
    for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) { const a = clamp(i - 1, 0, q - 3), b = clamp(j - 1, 0, q - 3), I = ci + a * st, J = cj + b * st, x = I * C - S / 2, z = J * C - S / 2; p.push(x, HM[J * W + I] - (a != i - 1 || b != j - 1 ? 2.5 : 0), z); groundN(x, z, nv); nn.push(nv.x, nv.y, nv.z); e.push(MUD[J * W + I]); if (i < q - 1 && j < q - 1) { const k = j * q + i; ix.push(k, k + q, k + 1, k + 1, k + q, k + q + 1); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nn, 3)); g.setAttribute('aE', new T.Float32BufferAttribute(e, 1)); g.setIndex(ix); g.computeBoundingSphere(); const o = new T.Mesh(g, m); o.receiveShadow = true; scene.add(o);
  }
}

// ---------- structures
let steel = new Batch(); const conc = new Batch(), corr = new Batch();
const RUST = 0x7a4a2c, GREY = 0x77736a, DARK = 0x3a3733, CREAM = 0xa99d84, OCHRE = 0xa8752c, GREEN = 0x5d6650, RED = 0x7c3325, CON = 0x958a7a;
const box = (x, z, hx, hz, h, ry = 0, y = ground(x, z), extra) => { const o = { k: 'box', x, z, y, h, hx, hz, ry, c: Math.cos(ry), s: Math.sin(ry), br: Math.hypot(hx, hz), live: 1, ...extra }; obstacles.push(o); return o; };
const cyl = (x, z, r, h, y = ground(x, z), extra) => { const o = { k: 'cyl', x, z, y, h, r, br: r, live: 1, ...extra }; obstacles.push(o); return o; };

function ladder(x, z, y0, y1, ry) { const c = Math.cos(ry), s = Math.sin(ry); for (const o of [-.28, .28]) steel.box(.06, y1 - y0, .06, x + c * o, (y0 + y1) / 2, z - s * o, DARK, ry); for (let y = y0; y < y1; y += .6) steel.box(.56, .04, .04, x, y, z, DARK, ry); }
function ring(x, y, z, r, w = 1) { // catwalk with railing
  const n = 18; for (let i = 0; i < n; i++) { const a = i / n * 6.283, b = (i + 1) / n * 6.283, m = (a + b) / 2, L = 2 * (r + w) * Math.sin(Math.PI / n); steel.box(L, .08, w, x + Math.cos(m) * (r + w / 2), y, z + Math.sin(m) * (r + w / 2), DARK, -m + Math.PI / 2); const q = r + w; steel.box(L, .05, .05, x + Math.cos(m) * q, y + 1.05, z + Math.sin(m) * q, OCHRE, -m + Math.PI / 2); steel.box(.05, 1.05, .05, x + Math.cos(a) * q, y + .52, z + Math.sin(a) * q, OCHRE); }
}
function store(x, z, r, h, col) {
  const y = ground(x, z) - .3, keep = steel; conc.cyl(r + .5, r + .8, .9, x, y + .3, z, CON, 32); steel = new Batch(); steel.cyl(r, r, h, x, y + h / 2 + .6, z, col, 40); steel.cyl(.6, r + .1, r * .16, x, y + h + .6 + r * .08, z, col, 40);
  for (let i = 1; i < 5; i++) steel.cyl(r + .09, r + .09, .16, x, y + .6 + h * i / 5, z, col, 40); ring(x, y + h + .55, z, r - .1, .9);
  const n = 26; for (let i = 0; i < n; i++) { const a = i / n * 2.6 + r, yy = y + .8 + (h - .2) * i / n; steel.box(1, .07, .75, x + Math.cos(a) * (r + .5), yy, z + Math.sin(a) * (r + .5), DARK, -a); if (i % 2) steel.box(.05, 1, .05, x + Math.cos(a) * (r + .95), yy + .5, z + Math.sin(a) * (r + .95), OCHRE); }
  const o = cyl(x, z, r + .5, h + 1), S0 = { k: 'store', x, z, y, r, h, br: r, col, hp: 5, holes: [], o, solids: [o], b: steel }; o.brk = { k: 'store', s: S0 }; plants.push(S0); steel = keep;
}
function column(x, z, r, h, col = CREAM) {
  const y = ground(x, z); conc.cyl(r + .9, r + 1.1, 1.2, x, y + .5, z, CON, 16); steel.cyl(r, r, h, x, y + h / 2 + 1, z, col, 20); steel.add(new T.SphereGeometry(r, 20, 8, 0, 6.3, 0, 1.6), x, y + h + 1, z, 0, 0, 0, col);
  for (let yy = 7; yy < h; yy += rr(5, 7)) ring(x, y + yy, z, r, 1.1); ladder(x + r + .4, z, y + 1, y + h, Math.PI / 2);
  const a = rr(0, 6); steel.pipe([V(x, y + h + 1, z), V(x, y + h + 2.6, z), V(x + Math.cos(a) * (r + 1), y + h + 2.6, z + Math.sin(a) * (r + 1)), V(x + Math.cos(a) * (r + 1), y + 2, z + Math.sin(a) * (r + 1))], .24, GREY); cyl(x, z, r + .9, h + 2);
}
function rack(x1, z1, x2, z2, h = 7.2, w = 5) {
  const d = Math.hypot(x2 - x1, z2 - z1), n = Math.round(d / 9), ux = (x2 - x1) / d, uz = (z2 - z1) / d, px = -uz * w / 2, pz = ux * w / 2, ry = Math.atan2(ux, uz), Q = new T.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), bx = [], tb = [];
  const R0 = { k: 'rack', x: (x1 + x2) / 2, z: (z1 + z2) / 2, br: d / 2 + w, ux, uz, len: d / n, frames: [], spans: [], solids: [], bx, tb }; plants.push(R0);
  const item = (L, size, p, q, col) => { const o = { L, i: L.length, size, p, q, col }; L.push(o); return o; }, along = (L, a, b, s, t, col) => { const D = V().subVectors(b, a), l = D.length(); return item(L, [s, t, l], a.clone().add(b).multiplyScalar(.5), new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(V(), D, V(0, 1, 0))), col); };
  for (let i = 0; i <= n; i++) {
    const x = x1 + ux * d * i / n, z = z1 + uz * d * i / n, y = ground(x, z), F = { x, z, y, hp: 1.3, items: [], posts: [], e: [V(x + px, y + h, z + pz), V(x - px, y + h, z - pz)] }, [A, B] = F.e; R0.frames.push(F);
    for (const q of F.e) { F.items.push(item(bx, [.34, h + 1.8, .34], V(q.x, y + h / 2 + .7, q.z), Q, RUST)); conc.box(.9, .5, .9, q.x, y - .02, q.z, CON, ry); const o = cyl(q.x, q.z, .3, h + 1.5); o.brk = { k: 'post', R: R0, i }; F.posts.push(o); R0.solids.push(o); }
    for (const e of [0, 1.7]) F.items.push(along(bx, V(A.x, y + h + e, A.z), V(B.x, y + h + e, B.z), .24, .34, RUST));
    if (i) { const P0 = R0.frames[i - 1], s = { items: [], down: 0 }; R0.spans.push(s); for (const k of [0, 1]) for (const e of [0, 1.7]) s.items.push(along(bx, P0.e[k].clone().setY(P0.e[k].y + e), F.e[k].clone().setY(F.e[k].y + e), .18, .28, RUST)); s.o = box((x + P0.x) / 2, (z + P0.z) / 2, w / 2, d / n / 2, 2.9, ry, y + h + .8, { air: 1, brk: { k: 'bay', R: R0, i: i - 1 } }); }
  }
  const cs = [GREY, CREAM, RUST, OCHRE, GREEN, GREY, RUST]; let o = -w / 2 + .6, k = 0; while (o < w / 2 - .4) { const r = rr(.14, .36), e = k % 2 ? 1.7 : 0, f = o / (w / 2), at = F => V(F.x + px * f, F.y + h + .2 + r + e, F.z + pz * f); R0.spans.forEach((s, i) => s.items.push(along(tb, at(R0.frames[i]), at(R0.frames[i + 1]), r * 2, r * 2, cs[k % 7]))); k++; o += r * 2 + .3; }
}
function lattice(x, z, w, h, col = RUST, top) {
  const y = ground(x, z), n = Math.round(h / w), c = [[-1, -1], [1, -1], [1, 1], [-1, 1]], P = (i, t) => { const k = w / 2 * (1 - .45 * t); return V(x + c[i % 4][0] * k, y + h * t, z + c[i % 4][1] * k); };
  for (let i = 0; i < 4; i++) { steel.beam(P(i, 0), P(i, 1), .2, col); for (let j = 0; j < n; j++) { steel.beam(P(i, j / n), P(i + 1, (j + 1) / n), .09, col); steel.beam(P(i + 1, j / n), P(i, (j + 1) / n), .09, col); steel.beam(P(i, (j + 1) / n), P(i + 1, (j + 1) / n), .1, col); } }
  box(x, z, w / 2 + .2, w / 2 + .2, h); top && top(x, y + h, z);
}
function shed(x, z, w, d, h, ry = 0, col = GREY) {
  const y = ground(x, z) - .2, c = Math.cos(ry), s = Math.sin(ry), L = (a, b) => [x + a * c + b * s, z - a * s + b * c]; conc.box(w + .8, 1.4, d + .8, x, y + .5, z, CON, ry); corr.box(w, h, d, x, y + h / 2 + 1, z, col, ry);
  const n = Math.max(2, Math.round(d / 7)), sd = d / n; for (let i = 0; i < n; i++) { const b = -d / 2 + sd * (i + .5), [qx, qz] = L(0, b); const g = new T.CylinderGeometry(.01, sd / 1.155, w, 3); const pr = new T.BufferGeometry(), a = w / 2, v = [[-a, 0, -sd / 2], [a, 0, -sd / 2], [a, 0, sd / 2], [-a, 0, sd / 2], [-a, 2.4, -sd / 2 + .3], [a, 2.4, -sd / 2 + .3]], f = [4, 3, 2, 4, 2, 5, 0, 4, 5, 0, 5, 1, 1, 5, 2, 0, 3, 4]; pr.setAttribute('position', new T.Float32BufferAttribute(f.flatMap(k => v[k]), 3)); pr.computeVertexNormals(); corr.add(pr, qx, y + h + 1, qz, 0, ry, 0, col); }
  for (let i = 0; i <= 5; i++) for (const e of [-1, 1]) { const [qx, qz] = L(-w / 2 + w * i / 5, e * (d / 2 + .08)); steel.box(.3, h + 1, .3, qx, y + h / 2 + .8, qz, RUST, ry); }
  const [gx, gz] = L(0, d / 2 + .12); steel.box(5, 5, .16, gx, y + 3.4, gz, DARK, ry); for (const e of [-1, 1]) { const [vx, vz] = L(w / 2 + .1, e * d / 4); steel.box(.2, 1.4, d / 3, vx, y + h - .6, vz, DARK, ry); }
  const [ex, ez] = L(-w * .3, -d * .2); steel.cyl(.8, .8, 3, ex, y + h + 3.6, ez, GREY, 12); steel.cyl(1.2, .8, .5, ex, y + h + 5.2, ez, DARK, 12); box(x, z, w / 2 + .3, d / 2 + .3, h + 1.6, ry);
}
function cont(x, z, ry, col, n = 1) { const y = ground(x, z); for (let i = 0; i < n; i++) { corr.box(2.5, 2.55, 6.1, x, y + 1.3 + i * 2.62, z, col, ry + (i ? rr(-.06, .06) : 0)); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const c = Math.cos(ry), s = Math.sin(ry), u = a * 1.25, v = b * 3.05; steel.box(.2, 2.65, .2, x + u * c + v * s, y + 1.3 + i * 2.62, z - u * s + v * c, col, ry); } } box(x, z, 1.35, 3.15, 2.6 * n, ry); }
function barrier(x, z, ry) { const y = ground(x, z); conc.add(cbox(1.1, .5, 3, .12), x, y + .2, z, 0, ry, 0, CON).add(cbox(.5, 1.1, 3, .1), x, y + .7, z, 0, ry, 0, CON); box(x, z, .6, 1.55, 1.2, ry); }
function rubble(x, z, r, n) { for (let i = 0; i < n; i++) { const a = rr(0, 6.28), q = rr(0, r), s = rr(.2, 1.1) * (1 - q / r * .6); conc.add(cbox(s, s * .7, s * 1.3, s * .12), x + Math.cos(a) * q, ground(x + Math.cos(a) * q, z + Math.sin(a) * q) + s * .1, z + Math.sin(a) * q, rr(0, 3), rr(0, 3), rr(0, 3), CON); if (i % 5 == 0) steel.beam(V(x + Math.cos(a) * q, ground(x, z), z + Math.sin(a) * q), V(x + rr(-r, r), ground(x, z) + rr(.5, 2.5), z + rr(-r, r)), .07, RUST); } }


const wallMat = mat({ det: DET.conc, metal: 0, rough: .92, scale: .25, rust: 0x5d5042, dust: .6, heat: .15, piece: 1 });
// shelled masonry house: wall panels with a broken skyline, window openings and collapsed floors
function ruin(x, z, w, d, ry) {
  const c = Math.cos(ry), s = Math.sin(ry), L = (a, b) => [x + a * c + b * s, z - a * s + b * c], y = ground(x, z) - .3, col = [0x9c8b70, 0x8a6650, 0xa59a86, 0x7d6a58][R() * 4 | 0], H = rr(6.5, 9), ph = rr(0, 50), P = 2 * (w + d);
  const H0 = { x, z, r: Math.hypot(w, d) / 2 + 1, segs: [], beams: [], down: 0 }, all = [], add = (size, p, q, col) => { const o = { size, p, q, col, i: all.length }; all.push(o); return o; }, E = (a, b, c) => new T.Quaternion().setFromEuler(new T.Euler(a, b, c, 'YXZ')); houses.push(H0);
  conc.box(w + .5, .7, d + .5, x, y + .15, z, CON, ry); let run = 0; const door = R() * 4 | 0;
  for (const [i, ax, az, bx, bz] of [[0, -1, -1, 1, -1], [1, 1, -1, 1, 1], [2, 1, 1, -1, 1], [3, -1, 1, -1, -1]]) {
    const len = i % 2 ? d : w, n = Math.round(len / 1.7), sg = len / n, r2 = ry + (i % 2 ? Math.PI / 2 : 0);
    for (let j = 0; j < n; j++) {
      const t = (j + .5) / n, corner = Math.min(j, n - 1 - j) == 0, u = noise(ph + (run + j * sg) / P * 9, 3), h = clamp(H * (u * 1.75 - .35 + (corner ? .22 : 0)), i == door ? .4 : .7, H), [qx, qz] = L(lerp(ax, bx, t) * w / 2, lerp(az, bz, t) * d / 2), win = !corner && j % 2 == 1;
      const S0 = { house: H0, x: qx, z: qz, y, h, w: sg, ry: r2, live: 1, parts: [], o: null }, part = (a, b) => b - a > .15 && S0.parts.push(Object.assign(add([sg + .02, b - a, .5], V(qx, y + (a + b) / 2, qz), E(0, r2, 0), col), { off: [run + (j + .5) * sg, y + (a + b) / 2 + 50, 0] })); H0.segs.push(S0);
      if (win && h > 2.6) { part(0, 1.3); if (h > 3.2) part(2.9, Math.min(h, 4.5)); if (h > 4.6) part(4.5, h); if (h > 6.6) part(6.3, h); } else part(0, h);
      if (h < H - .4) { const p = V(qx + rr(-.3, .3) * c, y + h + .12, qz - rr(-.3, .3) * s); S0.parts.push(add([sg * .55, .55, .48], p, E(rr(-.3, .3), r2, rr(-.4, .4)), col)); }
      S0.max = S0.hp = .3 + h * .42; if (h > 1) S0.o = box(qx, qz, sg / 2, .3, h, r2, undefined, { seg: S0 });
    } run += len;
  }
  for (const fy of [3.4]) for (let i = 0; i < 5; i++) { const a = lerp(-w / 2, w / 2, (i + .5) / 5), [p, q] = L(a, -d / 2), k = rr(.35, 1), [e, f] = L(a, lerp(-d / 2, d / 2, k)); const A = V(p, y + fy, q), B = V(e, y + (k > .9 ? fy : rr(.4, 2.4)), f), D = V().subVectors(B, A), o = add([.22, .3, D.length()], A.clone().add(B).multiplyScalar(.5), new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(V(), D, V(0, 1, 0))), 0x4a3a2a); o.seg = H0.segs.slice(0, Math.round(w / 1.7)).reduce((m, g) => Math.hypot(g.x - p, g.z - q) < Math.hypot(m.x - p, m.z - q) ? g : m); H0.beams.push(o); }
  const g = new T.BoxGeometry(1, 1, 1), M = H0.mesh = new T.InstancedMesh(g, wallMat, all.length), off = new Float32Array(all.length * 3), m4 = new T.Matrix4(), cl = new T.Color(); all.forEach((o, i) => { M.setMatrixAt(i, m4.compose(o.p, o.q, V(...o.size))); M.setColorAt(i, cl.set(o.col)); off.set(o.off || [i * 1.7, 9 + i, i], i * 3); }); g.setAttribute('aO', new T.InstancedBufferAttribute(off, 3)); g.setAttribute('aC', new T.InstancedBufferAttribute(new Float32Array(all.length), 1)); M.castShadow = M.receiveShadow = true; M.boundingSphere = new T.Sphere(V(x, y + 3, z), 24); scene.add(M);
  rubble(x + rr(-2, 2), z + rr(-2, 2), Math.max(w, d) * .62, 60);
}
const BAG = [0x9a8562, 0x8c7856, 0xa38f6c];
function bags(x, z, ry, n, rows = 2) { const c = Math.cos(ry), s = Math.sin(ry); for (let r = 0; r < rows; r++) for (let i = 0; i < n - r; i++) { const a = (i - (n - r - 1) / 2) * .78, X = x + a * c, Z = z - a * s; conc.add(cbox(.82, .3, .48, .13), X, ground(X, Z) + .12 + r * .26, Z, rr(-.08, .08), ry + rr(-.12, .12), rr(-.06, .06), BAG[R() * 3 | 0]); } }
function bunker(x, z, dir) { const y = ground(x, z) - .5, a = dir > 0 ? 0 : Math.PI, k = Math.cos(a), sl = loft([[-5.4, -4.6], [5.4, -4.6], [5.4, 4.2], [-5.4, 4.2]], [[-4.3, -3.2], [4.3, -3.2], [4.6, 3.6], [-4.6, 3.6]], 0, 2.1), cap = loft([[-4.7, -3.7], [4.7, -3.7], [4.8, 3.7], [-4.8, 3.7]], [[-3.8, -2.4], [3.8, -2.4], [4.2, 3.2], [-4.2, 3.2]], 2.6, 3.7); conc.add(sl, x, y, z, 0, a, 0, CON).add(cap, x, y, z, 0, a, 0, CON); conc.box(8.2, .8, 5.6, x, y + 2.3, z + .5 * k, 0x1c1815); for (const u of [-2.3, 2.3]) conc.box(.7, .7, .9, x + u, y + 2.3, z - 3 * k, CON); steel.cyl(.25, .25, 1.3, x + 2.5, y + 4.2, z + 2 * k, DARK); steel.cyl(.03, .05, 4, x - 3, y + 5.4, z + 2 * k, DARK, 5); box(x, z, 4.9, 4.2, 3.4); bags(x - 6.5, z - 3.6 * k, 0, 4, 3); bags(x + 6.5, z - 3.6 * k, 0, 4, 3); }
function hedgehog(x, z) { const y = ground(x, z) + .75, a = rr(0, 6.28), p = (u, v, w) => V(x + (u * Math.cos(a) + w * Math.sin(a)) * .85, y + v * .85, z + (w * Math.cos(a) - u * Math.sin(a)) * .85); for (const [u, v, w] of [[1, 1, .3], [-1, 1, .4], [.1, .75, -1.2]]) steel.beam(p(-u, -v, -w), p(u, v, w), .16, RUST, .2); cyl(x, z, .95, 1.4); }
function tooth(x, z) { const y = ground(x, z); conc.cyl(.28, 1.0, 1.7, x, y + .55, z, CON, 4, 0, rr(.7, .87)); cyl(x, z, .8, 1.35); }
// burnt-out hulls from earlier attacks
function hulk(x, z, ry, burn) { const y = ground(x, z) - .1, n = groundN(x, z), rx = clamp(-(n.x * Math.sin(ry) + n.z * Math.cos(ry)) * -.9, -.25, .25), c = Math.cos(ry), s = Math.sin(ry), B = 0x30261f, at = (a, b) => [x + a * c + b * s, z - a * s + b * c]; steel.add(loft([[-1.3, -3.2], [1.3, -3.2], [1.3, 3.3], [-1.3, 3.3]], [[-1.9, -3.6], [1.9, -3.6], [1.9, 3.7], [-1.9, 3.7]], .35, 1.1), x, y, z, rx, ry, 0, B).add(loft([[-1.9, -3.7], [1.9, -3.7], [1.9, 3.7], [-1.9, 3.7]], [[-1.6, -2], [1.6, -2], [1.75, 3.5], [-1.75, 3.5]], 1.1, 1.6), x, y, z, rx, ry, 0, B); for (const e of [-1, 1]) { const [X, Z] = at(e * 1.6, 0); steel.add(cbox(.6, .85, 6.9, .25), X, y + .45, Z, rx, ry, 0, 0x231d19); } const off = R() < .4, [tx, tz] = off ? at(3.4, 1.5) : at(0, -.2), ta = ry + rr(-1.6, 1.6), ty = off ? ground(tx, tz) + .1 : y + 1.6; steel.add(loft([[-1.4, -1.5], [1.4, -1.5], [1.5, 1.6], [-1.5, 1.6]], [[-.9, -.8], [.9, -.8], [1.1, 1.4], [-1.1, 1.4]], 0, .9), tx, ty, tz, off ? .5 : .05, ta, off ? .2 : .08, B); const bx = Math.sin(ta), bz = Math.cos(ta); steel.beam(V(tx - bx * 1.2, ty + .5, tz - bz * 1.2), V(tx - bx * 5.2, ty + (off ? -.1 : .1), tz - bz * 5.2), .22, B); box(x, z, 1.9, 3.7, 1.7, ry); if (burn) fires.push({ x, y: y + 1.6, z, s: 1.1 }); }
function tent(x, z, ry, col) { const y = ground(x, z) - .1; corr.add(loft([[-3, -5], [3, -5], [3, 5], [-3, 5]], [[-2.6, -5], [2.6, -5], [2.6, 5], [-2.6, 5]], 0, 1.6), x, y, z, 0, ry, 0, col).add(loft([[-2.8, -5.1], [2.8, -5.1], [2.8, 5.1], [-2.8, 5.1]], [[-.1, -5.1], [.1, -5.1], [.1, 5.1], [-.1, 5.1]], 1.6, 3.2), x, y, z, 0, ry, 0, col); box(x, z, 3, 5, 3, ry); }
const crates = (x, z, n, col) => { for (let i = 0; i < n; i++) { const X = x + (i % 3) * 1.5, Z = z + (i / 3 % 2 | 0) * 1.3; conc.add(cbox(1.35, .9, 1.1, .05), X, ground(X, Z) + .45 + (i / 6 | 0) * .92, Z, 0, rr(-.1, .1), 0, col); } box(x + 1.5, z + .6, 2.3, 1.3, .95 * Math.ceil(n / 6)); };

for (const q of TOWN) ruin(...q);
// shelled depot on the eastern flank
store(136, 26, 10, 9, 0x8b7d66); store(168, 28, 8, 8, 0x7b6a55); column(140, -18, 2, 21, 0x8d7a62); column(150, -24, 1.5, 15, 0x86765c); rack(118, 2, 186, 2, 6.8, 4.4); shed(172, -20, 18, 22, 7, .06, 0x6f5a46); rubble(124, -10, 6, 80); rubble(156, 14, 5, 60); rubble(158, -6, 6, 70);
// sandbagged lips and revetment boards along the main trenches
for (const t of trenches) { const main = Math.abs(t[0][1] - t.at(-1)[1]) < 30; for (let i = 1; i < t.length; i++) { const [ax, az] = t[i - 1], [bx, bz] = t[i], L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(-(bz - az), bx - ax), nx = -(bz - az) / L, nz = (bx - ax) / L, mx = (ax + bx) / 2, mz = (az + bz) / 2; for (const e of [-1, 1]) { if (main && (e == -Math.sign(mz) || R() < .3)) bags(mx + nx * e * 3.1, mz + nz * e * 3.1, ry, Math.round(L / .8), e == -Math.sign(mz) ? 2 : 1); const px = mx + nx * e * 1.7, pz = mz + nz * e * 1.7, fl = ground(mx, mz), top = Math.max(ground(mx + nx * e * 3, mz + nz * e * 3), fl + 1) + .12; for (let q = 0; q < 4; q++) { const bh = (top - fl + .3) / 4; conc.box(L + .25, bh - .03, .12, px, fl - .3 + bh * (q + .5), pz, [0x5b4832, 0x4e3d2b, 0x675339][R() * 3 | 0], ry); } const cx = ax + nx * e * 1.55, cz = az + nz * e * 1.55; conc.box(.18, top - fl + .8, .18, cx, (top + fl) / 2 + .1, cz, 0x3f3021, ry); } } }
for (const s of [1, -1]) {
  for (const x of [-118, -36, 52, 128]) bunker(x, s * 102, s);
  for (let g = 0; g < 4; g++) { const a = GAPS[g] + 14, b = GAPS[g + 1] - 14, z = s * 60; if (s < 0) for (let x = a; x < a + 17; x += 2.9) for (const r of [0, 3]) { tooth(x + r * .5, z + r); tooth(b - x + a - r * .5, z + r); } for (let i = 0; i < (s < 0 ? 2 : 6); i++) hedgehog(rr(a, b), s * rr(48, 56)); }
  // rear camp
  const z = s * 246, col = s > 0 ? 0x5d6245 : 0x7a5a3c, alt = s > 0 ? 0x59636a : RED;
  shed(-80, z, 26, 18, 7, 0, s > 0 ? 0x737865 : 0x7d6b52); store(82, z + s * 6, 7, 7, s > 0 ? 0x868a74 : 0x8a6f52); store(64, z + s * 4, 5.5, 6, s > 0 ? 0x868a74 : 0x8a6f52); lattice(30, z + s * 14, 4, 26, RUST); for (const [x, o, r] of [[-52, 8, .1], [-44, -6, 1.5], [-104, 10, .2], [100, -8, 1.2], [44, 6, 0], [150, 4, .3], [153.5, 5, .3]]) cont(x, z + s * o, r, R() < .5 ? col : alt, 1 + (R() * 2 | 0));
  for (const [x, o] of [[-150, 0], [-139, 3], [-161, 2], [128, -6], [118, 2]]) tent(x, z + s * o, rr(-.1, .1), col); for (const [x, o] of [[-30, 2], [-36, 12], [54, -10], [108, -14]]) crates(x, z + s * o, 6 + (R() * 7 | 0), s > 0 ? 0x5a6044 : 0x7b6244);
  for (const x of [-16, 16]) { barrier(x, s * 214, 1.57); barrier(x + Math.sign(x) * 4, s * 214, 1.57); }
  for (let i = 0; i < 6; i++) bags(rr(-190, 190), s * rr(108, 150), rr(-.3, .3), 7, 3);
}
{ let n = 0; while (n < 15) { const x = rr(-205, 205), z = rr(-68, 68); if (!clear(x, z, 5) || Math.abs(x - roadX(z)) < 9 || gapAt(x) < 7 || obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.br + 7)) continue; hulk(x, z, rr(0, 6.28), n < 5); n++; } }

// steel pieces that can come loose are instanced, so a falling part is the same mesh it was while standing
export const mPiece = mat({ metal: .45, rough: .62, piece: 1, dust: .5 }), unitBox = new T.BoxGeometry(1, 1, 1), unitTube = new T.CylinderGeometry(.5, .5, 1, 14).rotateX(Math.PI / 2);
{ const M4 = new T.Matrix4(), cl = new T.Color(), sm2 = mat({ vc: 1, metal: .45, rough: .62 }), dead = mat({ metal: .4, rough: .85, side: T.DoubleSide, color: 0x33291f, wear: 1.6, heat: .45, rust: 0x5e3018 });
  for (const q of plants) if (q.k == 'store') {
    q.mesh = q.b.mesh(sm2); q.b = null; const g = new T.CylinderGeometry(q.r, q.r, 1, 56, 5, true), p = g.attributes.position; // torn stump: ragged rim, bulged and folded outwards
    for (let i = 0; i < p.count; i++) { const X = p.getX(i), Z = p.getZ(i), t = p.getY(i) + .5, a = Math.atan2(Z, X), u = noise(Math.cos(a) * 3.2 + q.x, Math.sin(a) * 3.2 + q.z), v = noise(Math.cos(a) * 11 + q.z, Math.sin(a) * 11), hh = 1.3 + u * u * q.h * .75 + v * 1.1, f = 1 + t * t * (.02 + .16 * v); p.setXYZ(i, X * f, t * hh, Z * f); }
    g.computeVertexNormals(); q.wreck = new T.Mesh(g, dead); q.wreck.position.set(q.x, q.y + .5, q.z); q.wreck.castShadow = q.wreck.receiveShadow = true; q.wreck.visible = false; scene.add(q.mesh, q.wreck);
  } else for (const [L, g] of [[q.bx, unitBox], [q.tb, unitTube]]) { const m = new T.InstancedMesh(g, mPiece, L.length); L.forEach((o, i) => { o.m = m; m.setMatrixAt(i, M4.compose(o.p, o.q, V(...o.size))); m.setColorAt(i, cl.set(o.col)); }); m.castShadow = m.receiveShadow = true; m.boundingSphere = new T.Sphere(V(q.x, ground(q.x, q.z) + 4, q.z), q.br + 14); scene.add(m); } }
const mSteel = mat({ vc: 1, metal: .45, rough: .62 }), mConc = mat({ vc: 1, det: DET.conc, metal: 0, rough: .92, scale: .25, rust: 0x5d5042, dust: .6, heat: .15 }), mCorr = mat({ vc: 1, det: DET.corr, metal: .4, rough: .6, scale: .2, bump: .05, wear: 1.25 });
scene.add(...steel.chunks(mSteel, 60), ...conc.chunks(mConc, 60), ...corr.chunks(mCorr, 60)); for (const b of [steel, conc, corr]) b.p = b.n = b.c = b.e = null; // the merged copies are all that is needed now

// ---------- crushable props: drums, blasted trees, barbed wire
export class Prop { constructor(set, i, x, z, r, h, kind) { Object.assign(this, { set, i, x, z, r, h, kind, y: ground(x, z), live: 1, vx: 0, vz: 0, vy: 0, tilt: 0, dir: 0, moving: 0, yaw: rr(0, 6) }); this.write(); } write() { const m = new T.Matrix4(), q = new T.Quaternion().setFromAxisAngle(V(Math.cos(this.dir), 0, -Math.sin(this.dir)), this.tilt).multiply(new T.Quaternion().setFromAxisAngle(V(0, 1, 0), this.yaw)); if (this.kind == 'wire') q.setFromAxisAngle(V(0, 1, 0), this.yaw); m.compose(V(this.x, this.live ? this.y + (this.kind == 'drum' ? .45 * Math.abs(Math.cos(this.tilt)) + .3 * Math.abs(Math.sin(this.tilt)) : 0) : -50, this.z), q, this.kind == 'wire' ? V(1, 1 - this.tilt * .55, 1) : V(this.sq ?? 1, 1, this.sq ?? 1)); this.set.setMatrixAt(this.i, m); this.set.instanceMatrix.needsUpdate = true; } }
{
  const free = (x, z, r) => !obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.br + r), inst = (b, m, n) => { const o = new T.InstancedMesh(b.geo(), m, n); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; scene.add(o); return o; };
  // instances grouped into culled tiles
  const place = (b, m, list, make, sz, shadow = true) => { const g = b.geo(), T0 = new Map(); for (const q of list) { const k = Math.floor(q[0] / sz) + ',' + Math.floor(q[1] / sz); T0.has(k) ? T0.get(k).push(q) : T0.set(k, [q]); } for (const l of T0.values()) { const o = new T.InstancedMesh(g, m, l.length); o.castShadow = shadow; o.receiveShadow = true; const c = V(); l.forEach(q => c.add(V(q[0], ground(q[0], q[1]), q[1]))); c.divideScalar(l.length); o.boundingSphere = new T.Sphere(c, Math.max(...l.map(q => Math.hypot(q[0] - c.x, q[1] - c.z))) + 14); l.forEach((q, i) => make(o, i, ...q)); scene.add(o); } };
  const b = new Batch(); b.cyl(.3, .3, .9, 0, 0, 0, 0xffffff, 14); for (const y of [-.44, -.15, .15, .44]) b.cyl(.325, .325, .05, 0, y, 0, 0xffffff, 14); const n = 80, d = inst(b, mat({ metal: .4 }), n), cs = [0x7c3325, 0x4f5c55, 0x9a6b22, 0x3d4a5a]; let i = 0;
  while (i < n) { const s = R() < .5 ? 1 : -1, cx = rr(-190, 190), cz = R() < .3 ? rr(-60, 60) : s * rr(205, 265); if (!free(cx, cz, 2) || Math.abs(cx) < 14) continue; const k = 1 + (R() * 7 | 0); for (let j = 0; j < k && i < n; j++) { props.push(new Prop(d, i, cx + (j % 3) * .72 + rr(-.1, .1), cz + (j / 3 | 0) * .72, .32, .9, 'drum')); d.setColorAt(i, new T.Color(cs[R() * 4 | 0])); i++; } }
  // splintered trunks, thickest on the western flank
  const bark = mat({ vc: 1, det: DET.leather, metal: 0, rough: .95, scale: .5, rust: 0x2a2019, dust: .4 });
  for (let v = 0; v < 3; v++) { const t = new Batch(), h = [6.5, 4.2, 8.5][v], K = 0x43362a; let px = 0, pz = 0, py = -.4; for (let k = 0; k < 4; k++) { const nx = px + rr(-.3, .3), nz = pz + rr(-.3, .3), ny = py + h / 4; t.beam(V(px, py, pz), V(nx, ny, nz), .42 - k * .08, K); if (k > 1) for (let q = 0; q < 2; q++) { const a = rr(0, 6.28), l = rr(.7, 2); t.beam(V(nx, ny - .3, nz), V(nx + Math.cos(a) * l, ny + rr(.2, 1), nz + Math.sin(a) * l), .1, K); } px = nx; pz = nz; py = ny; } for (let q = 0; q < 3; q++) t.beam(V(px, py - .2, pz), V(px + rr(-.12, .12), py + rr(.4, .9), pz + rr(-.12, .12)), .07, 0x8a6f4c);
    const m = 62, at = []; while (at.length < m) { const w = R() < .55, x = w ? rr(-222, -108) : rr(-222, 222), z = w ? rr(-70, 70) : (R() - R()) * 200; if (!clear(x, z, 2) || !free(x, z, 1.5) || Math.abs(x - roadX(z)) < 9 || gapAt(x) < 6) continue; at.push([x, z]); } place(t, bark, at, (o, k, x, z) => props.push(new Prop(o, k, x, z, .25, h, 'pole')), 110); }
  // concertina wire in front of both trenches
  const w = new Batch(); { const pt = a => V(a / 26 * 6 - 3, .55 + Math.sin(a) * .52, Math.cos(a) * .52), n = 13 * 5; for (let a = 0; a < n; a++) w.beam(pt(a / n * 26 * 1), pt((a + 1) / n * 26), .028, 0x6f6a62); for (const x of [-3, 0, 3]) { w.beam(V(x, -.3, -.4), V(x, 1.25, .1), .06, 0x3a332c); w.beam(V(x, -.3, .5), V(x, 1.25, .1), .06, 0x3a332c); } }
  const spots = []; for (const s of [1, -1]) for (const o of [0, 7]) for (let x = -210; x < 212; x += 6.1) if (gapAt(x) > 9 && noise(x * .06, o + s * 3) > .3 && free(x, s * (68 - o), 2)) spots.push([x, s * (68 - o)]); place(w, mat({ vc: 1, metal: .7, rough: .5 }), spots, (o, k, x, z) => { const p = new Prop(o, k, x, z, 2, 1.1, 'wire'); p.yaw = rr(-.08, .08); p.write(); props.push(p); }, 70, false);
}

// ---------- light
export const sun = new T.DirectionalLight(0xffd2a0, 5.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .06; scene.add(sun, sun.target);
export function aimSun(p, r) { const c = sun.shadow.camera; if (c.right !== r) { c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 380; c.updateProjectionMatrix(); } const s = r * 2 / 2048 * 4; sun.target.position.set(Math.round(p.x / s) * s, 0, Math.round(p.z / s) * s); sun.position.copy(sun.target.position).addScaledVector(SUN, 170); sun.target.updateMatrixWorld(); sun.updateMatrixWorld(); }
scene.add(new T.HemisphereLight(0xc4a88c, 0x3a2a1c, .72));
export function skyEnv(renderer) { const s = new T.Scene(), m = new T.Mesh(new T.SphereGeometry(10, 32, 16), new T.ShaderMaterial({ side: T.BackSide, uniforms: { s: { value: SUN } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;uniform vec3 s;void main(){vec3 v=normalize(d);vec3 c=mix(vec3(.62,.45,.29),vec3(.42,.38,.33),smoothstep(0.,.8,v.y));c=mix(c,vec3(.16,.11,.07),smoothstep(.02,-.25,v.y));c+=vec3(1.,.75,.45)*(pow(max(dot(v,s),0.),24.)*3.);gl_FragColor=vec4(c,1.);}' })); s.add(m); const p = new T.PMREMGenerator(renderer); scene.environment = p.fromScene(s, .03).texture; scene.environmentIntensity = .42; }

scene.traverse(o => { if (o.isMesh) { o.updateMatrix(); o.matrixAutoUpdate = false; } }); scene.matrixWorldAutoUpdate = false; // refreshed once per frame in main.js, not once per camera
// ---------- queries
export function rayStatic(o, d, max, skipLow = 0) {
  let best = max, hit = null; const n = V();
  for (const b of obstacles) {
    if (!b.live || (skipLow && b.h < skipLow)) continue; const ex = b.x - o.x, ez = b.z - o.z, t = ex * d.x + ez * d.z, dl = d.x * d.x + d.z * d.z; const tc = dl > 1e-6 ? clamp(t / dl, 0, best) : 0, px = ex - d.x * tc, pz = ez - d.z * tc; if (px * px + pz * pz > b.br * b.br) continue;
    if (b.k == 'cyl') { const B = -(ex * d.x + ez * d.z), CC = ex * ex + ez * ez - b.r * b.r, D = B * B - dl * CC; if (D < 0) continue; const q = (-B - Math.sqrt(D)) / dl; if (q > 0 && q < best) { const y = o.y + d.y * q; if (y >= b.y - 1 && y <= b.y + b.h) { best = q; hit = b; n.set((o.x + d.x * q - b.x) / b.r, 0, (o.z + d.z * q - b.z) / b.r); continue; } } if (d.y < 0) { const qt = (b.y + b.h - o.y) / d.y; if (qt > 0 && qt < best && Math.hypot(o.x + d.x * qt - b.x, o.z + d.z * qt - b.z) < b.r) { best = qt; hit = b; n.set(0, 1, 0); } } }
    else { const lx = -ex * b.c + ez * b.s, lz = -ex * b.s - ez * b.c, dx = d.x * b.c - d.z * b.s, dz = d.x * b.s + d.z * b.c; let t0 = 0, t1 = best, ax = 0, sg = 1; const sl = (p, v, a, c2, id) => { if (Math.abs(v) < 1e-7) return p >= a && p <= c2; let q = (a - p) / v, r = (c2 - p) / v, s = -1; if (q > r) { [q, r] = [r, q]; s = 1; } if (q > t0) { t0 = q; ax = id; sg = s; } t1 = Math.min(t1, r); return t0 <= t1; }; if (sl(lx, dx, -b.hx, b.hx, 1) && sl(lz, dz, -b.hz, b.hz, 3) && sl(o.y - b.y, d.y, -1, b.h, 2) && t0 > 0 && t0 < best) { best = t0; hit = b; ax == 2 ? n.set(0, sg, 0) : ax == 1 ? n.set(sg * b.c, 0, -sg * b.s) : n.set(sg * b.s, 0, sg * b.c); } }
  }
  let step = 2, p = 0, prev = o.y - ground(o.x, o.z); if (d.y < .35) while (p < best) { const q = Math.min(p + step, best), g = o.y + d.y * q - ground(o.x + d.x * q, o.z + d.z * q); if (g < 0) { const t = p + (q - p) * prev / (prev - g); if (t < best) { best = t; hit = { ground: 1 }; groundN(o.x + d.x * t, o.z + d.z * t, n); } break; } prev = g; p = q; step = clamp(g * .8, 1, 8); }
  return hit ? { d: best, o: hit, n, p: V().copy(o).addScaledVector(d, best) } : null;
}
// push a circle out of static geometry; returns impact normal*depth or null
const HC = 16, hash = new Map(), hkey = (i, j) => i * 4096 + j; for (const b of obstacles) { const r = b.br + 5; for (let i = Math.floor((b.x - r) / HC); i <= Math.floor((b.x + r) / HC); i++) for (let j = Math.floor((b.z - r) / HC); j <= Math.floor((b.z + r) / HC); j++) { const k = hkey(i, j); hash.has(k) ? hash.get(k).push(b) : hash.set(k, [b]); } }
export function pushOut(x, z, r, out) { let any = false; out.x = out.z = 0; const near = hash.get(hkey(Math.floor(x / HC), Math.floor(z / HC))); if (near) for (const b of near) { if (!b.live || b.air || b.h < .5) continue; const dx = x + out.x - b.x, dz = z + out.z - b.z; if (dx * dx + dz * dz > (b.br + r) ** 2) continue; if (b.k == 'cyl') { const d = Math.hypot(dx, dz) || .01, q = b.r + r - d; if (q > 0) { out.x += dx / d * q; out.z += dz / d * q; any = true; } } else { const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c, cx = clamp(lx, -b.hx, b.hx), cz = clamp(lz, -b.hz, b.hz); let ux = lx - cx, uz = lz - cz, d = Math.hypot(ux, uz), q; if (d > r) continue; if (d < 1e-4) { const a = b.hx - Math.abs(lx), c = b.hz - Math.abs(lz); if (a < c) { ux = Math.sign(lx) || 1; uz = 0; q = a + r; } else { ux = 0; uz = Math.sign(lz) || 1; q = c + r; } } else { ux /= d; uz /= d; q = r - d; } out.x += (ux * b.c + uz * b.s) * q; out.z += (-ux * b.s + uz * b.c) * q; any = true; } } return any; }

// overlap of two oriented rectangles {x,z,c,s,hx,hz}: least push that moves a clear of b, or null
export function sat(a, b, o = {}) {
  const dx = a.x - b.x, dz = a.z - b.z; o.d = 1e9;
  for (let k = 0; k < 4; k++) { const q = k < 2 ? a : b, ax = k & 1 ? q.s : q.c, az = k & 1 ? q.c : -q.s, t = dx * ax + dz * az, p = a.hx * Math.abs(ax * a.c - az * a.s) + a.hz * Math.abs(ax * a.s + az * a.c) + b.hx * Math.abs(ax * b.c - az * b.s) + b.hz * Math.abs(ax * b.s + az * b.c) - Math.abs(t); if (p <= 0) return null; if (p < o.d) { o.d = p; const g = t < 0 ? -1 : 1; o.nx = ax * g; o.nz = az * g; } }
  return o;
}
const _s1 = {}, _h1 = {};
// whole hull footprint against static geometry; out gets the push and the turning moment it causes
export function hullOut(h, out) {
  out.x = out.z = out.t = 0; let any = false; const near = hash.get(hkey(Math.floor(h.x / HC), Math.floor(h.z / HC))); if (!near) return false; const a = Object.assign(_h1, h);
  for (let it = 0; it < 2; it++) for (const b of near) {
    if (!b.live || b.air || b.h < .5) continue; const dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > (b.br + 4.6) ** 2) continue; let nx, nz, d, rx, rz;
    if (b.k == 'cyl') { const lx = dx * a.c - dz * a.s, lz = dx * a.s + dz * a.c, cx = clamp(lx, -a.hx, a.hx), cz = clamp(lz, -a.hz, a.hz); let ux = cx - lx, uz = cz - lz, l = Math.hypot(ux, uz); if (l >= b.r) continue; if (l < 1e-4) { const p = a.hx - Math.abs(lx), q = a.hz - Math.abs(lz); if (p < q) { ux = -(Math.sign(lx) || 1); uz = 0; d = p + b.r; } else { ux = 0; uz = -(Math.sign(lz) || 1); d = q + b.r; } } else { ux /= l; uz /= l; d = b.r - l; } nx = ux * a.c + uz * a.s; nz = -ux * a.s + uz * a.c; rx = cx * a.c + cz * a.s; rz = -cx * a.s + cz * a.c; }
    else { if (!sat(a, b, _s1)) continue; nx = _s1.nx; nz = _s1.nz; d = _s1.d; const lx = -dx * b.c + dz * b.s, lz = -dx * b.s - dz * b.c, cx = clamp(lx, -b.hx, b.hx), cz = clamp(lz, -b.hz, b.hz); rx = dx + cx * b.c + cz * b.s; rz = dz - cx * b.s + cz * b.c; }
    a.x += nx * d; a.z += nz * d; out.x += nx * d; out.z += nz * d; out.t += (rz * nx - rx * nz) * d; any = true;
  } return any;
}
// a lump (sphere) against static geometry, top faces included; f(nx, ny, nz, depth) per contact
export function lumpOut(x, y, z, r, f) {
  const near = hash.get(hkey(Math.floor(x / HC), Math.floor(z / HC))); if (!near) return; for (const b of near) { if (!b.live || b.air || b.h < .5) continue; const dx = x - b.x, dz = z - b.z, up = b.y + b.h - y + r; if (up <= 0 || dx * dx + dz * dz > (b.br + r) ** 2) continue; let nx, nz, d;
    if (b.k == 'cyl') { const l = Math.hypot(dx, dz) || .01; d = b.r + r - l; if (d <= 0) continue; nx = dx / l; nz = dz / l; } else { const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c, p = b.hx + r - Math.abs(lx), q = b.hz + r - Math.abs(lz); if (p <= 0 || q <= 0) continue; const g = Math.sign(p < q ? lx : lz) || 1; d = Math.min(p, q); nx = p < q ? b.c * g : b.s * g; nz = p < q ? -b.s * g : b.c * g; }
    up < d ? f(0, 1, 0, up) : f(nx, 0, nz, d); }
}

// ---------- nav grid + A* (binary heap)
const NG = 150, NC = 4, blocked = new Uint8Array(NG * NG), cell = v => clamp(Math.floor(v / NC + NG / 2), 0, NG - 1), pos = i => (i - NG / 2 + .5) * NC;
{ const o = {}; for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) blocked[j * NG + i] = Math.abs(pos(i)) > BX || Math.abs(pos(j)) > BZ || pushOut(pos(i), pos(j), 2.7, o) ? 1 : 0; }
export function reblock(x, z) { const o = {}; for (let j = cell(z - 5); j <= cell(z + 5); j++) for (let i = cell(x - 5); i <= cell(x + 5); i++) if (Math.abs(pos(i)) < BX && Math.abs(pos(j)) < BZ) blocked[j * NG + i] = pushOut(pos(i), pos(j), 2.7, o) ? 1 : 0; }
export const isFree = (x, z) => !blocked[cell(z) * NG + cell(x)];
const G0 = new Float32Array(NG * NG), FR = new Int32Array(NG * NG), hk = [], hv = [];
function put(k, v) { let i = hk.length; hk.push(k); hv.push(v); while (i) { const p = i - 1 >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; }
function take() { const r = hv[0], k = hk.pop(), v = hv.pop(), n = hk.length; if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = v; } return r; }
export function path(x0, z0, x1, z1) {
  const s = cell(z0) * NG + cell(x0), e = cell(z1) * NG + cell(x1); if (blocked[e]) return null; G0.fill(1e9); FR.fill(-1); hk.length = hv.length = 0; G0[s] = 0; put(0, s); const ex = e % NG, ey = e / NG | 0; let it = 0;
  while (hk.length && it++ < 9000) { const c = take(); if (c === e) { const r = []; let q = e; while (q >= 0) { r.push([pos(q % NG), pos(q / NG | 0)]); q = FR[q]; } return r.reverse(); } const cx = c % NG, cy = c / NG | 0; for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { if (!dx && !dy) continue; const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= NG || ny >= NG) continue; const n = ny * NG + nx; if (blocked[n] || (dx && dy && (blocked[cy * NG + nx] || blocked[ny * NG + cx]))) continue; const w = G0[c] + (dx && dy ? 1.414 : 1); if (w < G0[n]) { G0[n] = w; FR[n] = c; put(w + Math.hypot(nx - ex, ny - ey), n); } } }
  return null;
}
