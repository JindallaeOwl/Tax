import { T, V, mat, Batch, DET, fbm, noise, clamp, lerp, seeded, cbox, setHeat } from './util.js';
export const scene = new T.Scene();
export const SUN = V(-.62, .50, .46).normalize();
export const obstacles = [];            // {k:'box'|'cyl', x,z,y,h, r | hx,hz,ry, live}
export const props = [];                // crushable
const R = seeded(77), rr = (a, b) => a + R() * (b - a);

// ---------- terrain
const S = 720, N = 288, C = S / N, HM = new Float32Array((N + 1) * (N + 1));
function hf(x, z) {
  const d = Math.max(Math.abs(x) - 150, Math.abs(z + 10) - 145, 0), k = clamp(d / 70), road = clamp((Math.abs(x + Math.sin(z * .02) * 6) - 9) / 16);
  let h = (fbm(x * .013 + 5, z * .013 + 9, 4) - .42) * 17 * k * (z < -100 || z > 100 ? lerp(.12, 1, road) : 1) + clamp((d - 90) / 90) * 14 * fbm(x * .02, z * .02, 3);
  h += (fbm(x * .11, z * .11, 3) - .5) * .7; return h;
}
for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) HM[j * (N + 1) + i] = hf(i * C - S / 2, j * C - S / 2);
export function ground(x, z) { x = clamp((x + S / 2) / C, 0, N - .001); z = clamp((z + S / 2) / C, 0, N - .001); const i = x | 0, j = z | 0, u = x - i, v = z - j, k = j * (N + 1) + i; return lerp(lerp(HM[k], HM[k + 1], u), lerp(HM[k + N + 1], HM[k + N + 2], u), v); }
export function groundN(x, z, o = V()) { const e = 1.2; return o.set(ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)).normalize(); }
{
  const g = new T.PlaneGeometry(S, S, N, N); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, HM[i]); g.computeVertexNormals();
  const m = new T.Mesh(g, mat({ det: DET.sand, scale: .16, ground: 1, rough: .95, metal: 0, heat: .1, bump: .10, env: .6 })); m.receiveShadow = true; scene.add(m);
}

// ---------- refinery
const steel = new Batch(), conc = new Batch(), corr = new Batch();
const RUST = 0x7a4a2c, GREY = 0x77736a, DARK = 0x3a3733, CREAM = 0xa99d84, OCHRE = 0xa8752c, GREEN = 0x5d6650, RED = 0x7c3325, CON = 0x958a7a;
const box = (x, z, hx, hz, h, ry = 0, y = ground(x, z), extra) => { const o = { k: 'box', x, z, y, h, hx, hz, ry, c: Math.cos(ry), s: Math.sin(ry), br: Math.hypot(hx, hz), live: 1, ...extra }; obstacles.push(o); return o; };
const cyl = (x, z, r, h, y = ground(x, z), extra) => { const o = { k: 'cyl', x, z, y, h, r, br: r, live: 1, ...extra }; obstacles.push(o); return o; };

function ladder(x, z, y0, y1, ry) { const c = Math.cos(ry), s = Math.sin(ry); for (const o of [-.28, .28]) steel.box(.06, y1 - y0, .06, x + c * o, (y0 + y1) / 2, z - s * o, DARK, ry); for (let y = y0; y < y1; y += .6) steel.box(.56, .04, .04, x, y, z, DARK, ry); }
function ring(x, y, z, r, w = 1) { // catwalk with railing
  const n = 18; for (let i = 0; i < n; i++) { const a = i / n * 6.283, b = (i + 1) / n * 6.283, m = (a + b) / 2, L = 2 * (r + w) * Math.sin(Math.PI / n); steel.box(L, .08, w, x + Math.cos(m) * (r + w / 2), y, z + Math.sin(m) * (r + w / 2), DARK, -m + Math.PI / 2); const q = r + w; steel.box(L, .05, .05, x + Math.cos(m) * q, y + 1.05, z + Math.sin(m) * q, OCHRE, -m + Math.PI / 2); steel.box(.05, 1.05, .05, x + Math.cos(a) * q, y + .52, z + Math.sin(a) * q, OCHRE); }
}
function store(x, z, r, h, col) {
  const y = ground(x, z) - .3; conc.cyl(r + 1, r + 1.4, .9, x, y + .3, z, CON, 32); steel.cyl(r, r, h, x, y + h / 2 + .6, z, col, 40); steel.cyl(.6, r + .1, r * .16, x, y + h + .6 + r * .08, z, col, 40);
  for (let i = 1; i < 5; i++) steel.cyl(r + .09, r + .09, .16, x, y + .6 + h * i / 5, z, col, 40); ring(x, y + h + .55, z, r - .1, .9);
  const n = 26; for (let i = 0; i < n; i++) { const a = i / n * 2.6 + r, yy = y + .8 + (h - .2) * i / n; steel.box(1, .07, .75, x + Math.cos(a) * (r + .5), yy, z + Math.sin(a) * (r + .5), DARK, -a); if (i % 2) steel.box(.05, 1, .05, x + Math.cos(a) * (r + .95), yy + .5, z + Math.sin(a) * (r + .95), OCHRE); }
  cyl(x, z, r + .5, h + 1);
}
function column(x, z, r, h, col = CREAM) {
  const y = ground(x, z); conc.cyl(r + .9, r + 1.1, 1.2, x, y + .5, z, CON, 16); steel.cyl(r, r, h, x, y + h / 2 + 1, z, col, 20); steel.add(new T.SphereGeometry(r, 20, 8, 0, 6.3, 0, 1.6), x, y + h + 1, z, 0, 0, 0, col);
  for (let yy = 7; yy < h; yy += rr(5, 7)) ring(x, y + yy, z, r, 1.1); ladder(x + r + .4, z, y + 1, y + h, Math.PI / 2);
  const a = rr(0, 6); steel.pipe([V(x, y + h + 1, z), V(x, y + h + 2.6, z), V(x + Math.cos(a) * (r + 1), y + h + 2.6, z + Math.sin(a) * (r + 1)), V(x + Math.cos(a) * (r + 1), y + 2, z + Math.sin(a) * (r + 1))], .24, GREY); cyl(x, z, r + .9, h + 2);
}
function sphere(x, z, r) {
  const y = ground(x, z) + r + 2.6; steel.add(new T.SphereGeometry(r, 32, 20), x, y, z, 0, 0, 0, CREAM); steel.cyl(r + .08, r + .08, .3, x, y, z, RUST, 32); ring(x, y + r - .1, z, .3, 1.2);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; steel.cyl(.26, .3, y - ground(x, z), x + Math.cos(a) * r * .94, ground(x, z) + (y - ground(x, z)) / 2, z + Math.sin(a) * r * .94, GREY, 10); const b = a + .785; steel.beam(V(x + Math.cos(a) * r * .94, y - r * .3, z + Math.sin(a) * r * .94), V(x + Math.cos(b) * r * .94, ground(x, z) + .5, z + Math.sin(b) * r * .94), .09, DARK); } cyl(x, z, r, r * 2 + 3);
}
function rack(x1, z1, x2, z2, h = 7.2, w = 5) {
  const d = Math.hypot(x2 - x1, z2 - z1), n = Math.round(d / 9), ux = (x2 - x1) / d, uz = (z2 - z1) / d, px = -uz * w / 2, pz = ux * w / 2, ry = Math.atan2(ux, uz); let pv;
  for (let i = 0; i <= n; i++) {
    const x = x1 + ux * d * i / n, z = z1 + uz * d * i / n, y = ground(x, z), A = V(x + px, y + h, z + pz), B = V(x - px, y + h, z - pz);
    for (const q of [A, B]) { steel.box(.34, h + 1.8, .34, q.x, y + h / 2 + .7, q.z, RUST, ry); conc.box(.9, .7, .9, q.x, y + .2, q.z, CON, ry); cyl(q.x, q.z, .45, h + 1.5); }
    for (const e of [0, 1.7]) steel.beam(V(A.x, y + h + e, A.z), V(B.x, y + h + e, B.z), .24, RUST, .34);
    if (pv) { for (const e of [0, 1.7]) { steel.beam(V(pv[0].x, pv[0].y + e, pv[0].z), V(A.x, A.y + e, A.z), .18, RUST, .28); steel.beam(V(pv[1].x, pv[1].y + e, pv[1].z), V(B.x, B.y + e, B.z), .18, RUST, .28); } if (i % 2) steel.beam(V(pv[0].x, pv[0].y - h + .8, pv[0].z), A, .1, DARK); }
    pv = [A, B];
  }
  const cs = [GREY, CREAM, RUST, OCHRE, GREEN, GREY, RUST]; let o = -w / 2 + .6, k = 0; while (o < w / 2 - .4) { const r = rr(.14, .36), e = k % 2 ? 1.7 : 0; const f = o / (w / 2); steel.pipe([V(x1 + px * f, ground(x1, z1) + h + .2 + r + e, z1 + pz * f), V(x2 + px * f, ground(x2, z2) + h + .2 + r + e, z2 + pz * f)], r, cs[k++ % 7], 10); o += r * 2 + .3; }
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
function wall(x1, z1, x2, z2, broken = .12) { const d = Math.hypot(x2 - x1, z2 - z1), n = Math.round(d / 4), ry = Math.atan2(x2 - x1, z2 - z1); for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = lerp(x1, x2, t), z = lerp(z1, z2, t), y = ground(x, z), h = R() < broken ? rr(.7, 1.6) : 3.4; conc.box(.36, h + 1, 3.9, x, y + h / 2 - .4, z, CON, ry, 0, 0, .05); if (h > 3) { conc.box(.6, h + 1.3, .5, x + Math.sin(ry) * 2, y + h / 2 - .3, z + Math.cos(ry) * 2, CON, ry); steel.box(.06, .5, 3.9, x, y + h + .3, z, DARK, ry, 0, .4); } box(x, z, .3, 2, h, ry); } }
function barrier(x, z, ry) { const y = ground(x, z); conc.add(cbox(1.1, .5, 3, .12), x, y + .2, z, 0, ry, 0, CON).add(cbox(.5, 1.1, 3, .1), x, y + .7, z, 0, ry, 0, CON); box(x, z, .6, 1.55, 1.2, ry); }
function rubble(x, z, r, n) { for (let i = 0; i < n; i++) { const a = rr(0, 6.28), q = rr(0, r), s = rr(.2, 1.1) * (1 - q / r * .6); conc.add(cbox(s, s * .7, s * 1.3, s * .12), x + Math.cos(a) * q, ground(x + Math.cos(a) * q, z + Math.sin(a) * q) + s * .1, z + Math.sin(a) * q, rr(0, 3), rr(0, 3), rr(0, 3), CON); if (i % 5 == 0) steel.beam(V(x + Math.cos(a) * q, ground(x, z), z + Math.sin(a) * q), V(x + rr(-r, r), ground(x, z) + rr(.5, 2.5), z + rr(-r, r)), .07, RUST); } }

// perimeter
wall(-150, 128, -13, 128); wall(13, 128, 150, 128); wall(-150, 128, -150, -152); wall(150, 128, 150, -152); wall(-150, -152, -16, -152); wall(16, -152, 150, -152);
for (const s of [-1, 1]) { conc.box(3, 7, 3, s * 12.5, ground(s * 12.5, 128) + 3, 128, CON, 0, 0, 0, .12); box(s * 12.5, 128, 1.6, 1.6, 6.5); steel.box(1.2, .5, 1.6, s * 12.5, ground(s * 12.5, 128) + 6.8, 128, DARK); }
steel.box(24, .5, .5, 0, ground(0, 128) + 9.2, 128, RUST); steel.box(24, .5, .5, 0, ground(0, 128) + 7.8, 128, RUST); for (let i = -11; i < 12; i += 2) steel.beam(V(i, 7.9 + ground(0, 128), 128), V(i + 2, 9.2 + ground(0, 128), 128), .12, RUST);
for (const s of [-1, 1]) steel.box(.4, 3, .4, s * 11.8, ground(0, 128) + 8, 128, RUST);
barrier(-5.5, 141, 1.3); barrier(6.5, 150, 1.8); barrier(-7, 160, 1.5); barrier(7, 112, .2); barrier(-7, 104, -.15);
// tank farm (west)
store(-96, 78, 15, 12, CREAM); store(-58, 88, 11, 10, 0x8b8d80); store(-108, 36, 13, 13, 0x9a8b70); store(-66, 46, 12, 11, CREAM);
conc.box(.5, 1.6, 36, -40, ground(-40, 66) + .5, 66, CON); box(-40, 66, .4, 18, 1.4);
// process units (centre / east)
column(44, 38, 2.4, 34); column(54, 30, 1.7, 26, 0x8d8a7e); column(38, 24, 1.5, 21, 0x9c8a66); column(62, 44, 2, 29); column(-30, -52, 2.1, 30); column(-42, -44, 1.6, 22, 0x8d8a7e);
sphere(98, 82, 8.5); sphere(122, 60, 8.5); sphere(98, 48, 7);
rack(24, 108, 24, -40); rack(24, 6, 92, 6, 7.2, 4.4); rack(-24, 18, -132, 18, 7.6); rack(-24, 18, 24, 18, 8.4, 4); rack(-56, -20, -56, -120, 6.8, 4.4);
shed(-104, -30, 34, 26, 11, .04, 0x7b7a6e); shed(82, -36, 40, 24, 12, -.03, 0x6f6a5a); shed(112, -92, 26, 34, 10, 0, 0x86765c); shed(-104, -98, 30, 40, 11, 0, 0x7d6b52); shed(66, 100, 22, 16, 7, 0, 0x7b7a6e);
lattice(6, 66, 4, 24, RUST, (x, y, z) => { steel.box(5, .3, 5, x, y, z, DARK); steel.box(4, 2.4, 4, x, y + 1.4, z, GREEN); steel.box(4.6, .2, 4.6, x, y + 2.8, z, DARK); });
lattice(-128, -62, 5, 40); lattice(128, 8, 5, 40);
// gantry crane
{ const x = 20, z = -84, w = 44, y = ground(x, z), h = 17; for (const s of [-1, 1]) for (const t of [-1, 1]) { steel.beam(V(x + s * w / 2, y, z + t * 6), V(x + s * w / 2, y + h, z + t * 1.8), .8, OCHRE, .8); box(x + s * w / 2, z + t * 5.4, .9, .9, h); steel.box(1.4, 1, 3, x + s * w / 2, y + .4, z + t * 6, DARK); } for (const t of [-1.8, 1.8]) for (const e of [0, 2.4]) steel.box(w + 14, .45, .45, x, y + h + e, z + t, OCHRE); for (let i = -w / 2 - 7; i < w / 2 + 6; i += 2.6) for (const t of [-1.8, 1.8]) { steel.beam(V(x + i, y + h, z + t), V(x + i + 1.3, y + h + 2.4, z + t), .16, OCHRE); steel.beam(V(x + i + 1.3, y + h + 2.4, z + t), V(x + i + 2.6, y + h, z + t), .16, OCHRE); } steel.box(4, 2.4, 4.6, x + 8, y + h + 3.4, z, GREEN); steel.box(2.4, 2.4, 2.6, x - w / 2 + 3, y + h - 1.6, z, CREAM); for (const c of [-.4, .4]) steel.box(.06, 8, .06, x + 8 + c, y + h - 3.6, z, DARK); steel.box(1.4, 1, .8, x + 8, y + h - 8, z, OCHRE); }
// flare stack
export const flare = V(-122, ground(-122, -128) + 47, -128); lattice(-122, -128, 5, 44); steel.cyl(.55, .6, 46, -122, ground(-122, -128) + 23, -128, DARK, 14); steel.cyl(.9, .55, 1.6, -122, flare.y - .6, -128, DARK, 14);
for (const [x, z, c] of [[132, -128, 38], [140, -120, 30]]) { conc.cyl(1.6, 2.8, c, x, ground(x, z) + c / 2, z, 0x8b7a66, 20); steel.cyl(1.75, 1.75, .5, x, ground(x, z) + c - .6, z, RED, 20); cyl(x, z, 2.8, c); }
for (const [x, z, r, c, n] of [[-8, 92, .3, RED, 1], [9, 88, 1.7, GREEN, 2], [44, 78, .1, OCHRE, 1], [47.4, 78, .12, 0x59636a, 2], [36, 62, 1.5, RED, 1], [-14, 42, .5, 0x59636a, 1], [-34, 4, 0, OCHRE, 2], [-37.2, 4.4, .05, RED, 1], [8, -20, 1.2, GREEN, 1], [48, -6, .2, RED, 2], [-12, -30, -.4, OCHRE, 1], [40, -62, .8, 0x59636a, 1], [-30, -88, 1.57, GREEN, 2], [-34, -112, .2, RED, 1], [60, -112, 1.1, OCHRE, 2], [70, -118, .4, 0x59636a, 1], [-72, -4, .1, GREEN, 1], [-136, 100, .8, RED, 2]]) cont(x, z, r, c, n);
rubble(-16, 108, 5, 60); rubble(34, 120, 6, 70); rubble(-20, -66, 6, 70); rubble(12, -48, 4, 40); rubble(-80, 4, 5, 50); rubble(70, 14, 4, 40);
for (const [x, z, a] of [[-4, 30, .3], [12, 26, 1.4], [0, -8, 1.2], [-14, -14, .4], [30, -52, 1.2], [-6, -100, 1.57], [-1, -100, 1.57], [22, -104, 1.4], [27, -103, 1.7]]) barrier(x, z, a);
for (let i = 0; i < 14; i++) { const z = 104 - i * 17; steel.pipe([V(16.6, ground(16.6, z) + .5, z), V(16.6, ground(16.6, z - 17) + .5, z - 17)], .3, RUST, 8); if (z > 60 && z < 100) box(16.6, z - 8.5, .35, 8.5, .8); }

// ---------- objective: booster pump house
export const target = { x: 2, z: -124, hp: 100, dead: false, o: null, group: new T.Group() };
{ const s = new Batch(), c = new Batch(), x = target.x, z = target.z, y = ground(x, z); c.box(17, 1.4, 13, 0, .4, 0, CON, 0, 0, 0, .1); c.box(9, 5.4, 6, 0, 3.6, -2, CON, 0, 0, 0, .15); s.box(9.6, .4, 6.6, 0, 6.4, -2, DARK); for (const i of [-6, 6]) { s.add(new T.CapsuleGeometry(1.7, 5, 8, 20), i, 3.4, 0, Math.PI / 2, 0, 0, OCHRE); for (const k of [-2, 2]) s.box(2.6, 1.8, .4, i, 1.8, k, DARK); s.pipe([V(i, 5, 1), V(i, 7.6, 1), V(0, 7.6, 1), V(0, 6.4, 0)], .3, RUST); s.pipe([V(i, 2.6, 4.2), V(i, 2.6, 6), V(i, .6, 6), V(i, .6, 12)], .4, GREY); } for (let i = -1; i < 2; i++) { s.cyl(.8, .8, 1.6, i * 2.6, 1.9, 3.6, GREEN, 16); s.cyl(.5, .5, 1.4, i * 2.6, 3.2, 3.6, DARK, 12); } s.box(2, 3, .15, 2, 2.6, 1.05, RED); s.cyl(.12, .16, 9, -3.6, 10, -3, GREY);
  target.sm = mat({ vc: 1, heat: .55 }); target.cm = mat({ vc: 1, det: DET.conc, metal: 0, rough: .9, rust: 0x4a4036, heat: .22 }); target.group.add(s.mesh(target.sm), c.mesh(target.cm)); target.group.position.set(x, y, z); scene.add(target.group); target.o = box(x, z, 8.4, 6.4, 7, 0, y, { target: 1 }); }

const mSteel = mat({ vc: 1, metal: .45, rough: .62 }), mConc = mat({ vc: 1, det: DET.conc, metal: 0, rough: .92, scale: .25, rust: 0x5d5042, dust: .6, heat: .15 }), mCorr = mat({ vc: 1, det: DET.corr, metal: .4, rough: .6, scale: .2, bump: .05, wear: 1.25 });
scene.add(...steel.chunks(mSteel), ...conc.chunks(mConc), ...corr.chunks(mCorr));

// ---------- crushable props: drums, poles
export class Prop { constructor(set, i, x, z, r, h, kind) { Object.assign(this, { set, i, x, z, r, h, kind, y: ground(x, z), live: 1, vx: 0, vz: 0, vy: 0, tilt: 0, dir: 0, moving: 0, yaw: rr(0, 6) }); this.write(); } write() { const m = new T.Matrix4(), q = new T.Quaternion().setFromAxisAngle(V(Math.cos(this.dir), 0, -Math.sin(this.dir)), this.tilt).multiply(new T.Quaternion().setFromAxisAngle(V(0, 1, 0), this.yaw)); m.compose(V(this.x, this.live ? this.y + (this.kind == 'drum' ? .45 * Math.abs(Math.cos(this.tilt)) + .3 * Math.abs(Math.sin(this.tilt)) : 0) : -50, this.z), q, V(1, 1, 1)); this.set.setMatrixAt(this.i, m); this.set.instanceMatrix.needsUpdate = true; } }
{ const b = new Batch(); b.cyl(.3, .3, .9, 0, 0, 0, 0xffffff, 14); for (const y of [-.44, -.15, .15, .44]) b.cyl(.325, .325, .05, 0, y, 0, 0xffffff, 14); const n = 90, d = new T.InstancedMesh(b.geo(), mat({ metal: .4 }), n); d.castShadow = d.receiveShadow = true; d.frustumCulled = false; const cs = [0x7c3325, 0x4f5c55, 0x9a6b22, 0x3d4a5a]; let i = 0; while (i < n) { const cx = rr(-120, 130), cz = rr(-140, 118); if (obstacles.some(o => Math.hypot(o.x - cx, o.z - cz) < o.br + 2)) continue; const k = 1 + (R() * 7 | 0); for (let j = 0; j < k && i < n; j++) { props.push(new Prop(d, i, cx + (j % 3) * .72 + rr(-.1, .1), cz + (j / 3 | 0) * .72, .32, .9, 'drum')); d.setColorAt(i, new T.Color(cs[R() * 4 | 0])); i++; } } scene.add(d);
  const l = new Batch(); l.cyl(.07, .12, 7, 0, 3.5, 0, 0x55524a, 8); l.box(1.6, .1, .1, .7, 6.9, 0, 0x55524a); l.box(.7, .16, .3, 1.4, 6.85, 0, 0x33312d); const L = new T.InstancedMesh(l.geo(), mat({ metal: .4 }), 22); L.castShadow = true; L.frustumCulled = false; for (let k = 0; k < 22; k++) { const s = k % 2 ? 1 : -1; props.push(new Prop(L, k, s * (11.5 + (k % 3)), 200 - k * 15.5, .15, 7, 'pole')); props.at(-1).yaw = s > 0 ? Math.PI : 0; props.at(-1).write(); } scene.add(L); }

// ---------- light
export const sun = new T.DirectionalLight(0xffd2a0, 5.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .06; scene.add(sun, sun.target);
export function aimSun(p, r) { const c = sun.shadow.camera; if (c.right !== r) { c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 340; c.updateProjectionMatrix(); } const s = r * 2 / 2048 * 4; sun.target.position.set(Math.round(p.x / s) * s, 0, Math.round(p.z / s) * s); sun.position.copy(sun.target.position).addScaledVector(SUN, 170); sun.target.updateMatrixWorld(); }
scene.add(new T.HemisphereLight(0xc4a88c, 0x3a2a1c, .72));
export function skyEnv(renderer) { const s = new T.Scene(), m = new T.Mesh(new T.SphereGeometry(10, 32, 16), new T.ShaderMaterial({ side: T.BackSide, uniforms: { s: { value: SUN } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;uniform vec3 s;void main(){vec3 v=normalize(d);vec3 c=mix(vec3(.62,.45,.29),vec3(.42,.38,.33),smoothstep(0.,.8,v.y));c=mix(c,vec3(.16,.11,.07),smoothstep(.02,-.25,v.y));c+=vec3(1.,.75,.45)*(pow(max(dot(v,s),0.),24.)*3.);gl_FragColor=vec4(c,1.);}' })); s.add(m); const p = new T.PMREMGenerator(renderer); scene.environment = p.fromScene(s, .03).texture; scene.environmentIntensity = .42; }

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
export function pushOut(x, z, r, out) { let any = false; out.x = out.z = 0; for (const b of obstacles) { if (!b.live || b.h < .5) continue; const dx = x + out.x - b.x, dz = z + out.z - b.z; if (dx * dx + dz * dz > (b.br + r) ** 2) continue; if (b.k == 'cyl') { const d = Math.hypot(dx, dz) || .01, q = b.r + r - d; if (q > 0) { out.x += dx / d * q; out.z += dz / d * q; any = true; } } else { const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c, cx = clamp(lx, -b.hx, b.hx), cz = clamp(lz, -b.hz, b.hz); let ux = lx - cx, uz = lz - cz, d = Math.hypot(ux, uz), q; if (d > r) continue; if (d < 1e-4) { const a = b.hx - Math.abs(lx), c = b.hz - Math.abs(lz); if (a < c) { ux = Math.sign(lx) || 1; uz = 0; q = a + r; } else { ux = 0; uz = Math.sign(lz) || 1; q = c + r; } } else { ux /= d; uz /= d; q = r - d; } out.x += (ux * b.c + uz * b.s) * q; out.z += (-ux * b.s + uz * b.c) * q; any = true; } } return any; }

// ---------- nav grid + A*
const NG = 90, NC = 4, blocked = new Uint8Array(NG * NG); const cell = v => clamp(Math.floor(v / NC + NG / 2), 0, NG - 1), pos = i => (i - NG / 2 + .5) * NC;
{ const o = {}; for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) blocked[j * NG + i] = pushOut(pos(i), pos(j), 2.7, o) ? 1 : 0; }
export const isFree = (x, z) => !blocked[cell(z) * NG + cell(x)];
export function path(x0, z0, x1, z1) {
  let s = cell(z0) * NG + cell(x0), e = cell(z1) * NG + cell(x1); if (blocked[e]) return null; const g = new Float32Array(NG * NG).fill(1e9), from = new Int32Array(NG * NG).fill(-1), open = [[0, s]]; g[s] = 0; let it = 0; const ex = e % NG, ey = e / NG | 0;
  while (open.length && it++ < 6000) { let k = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[k][0]) k = i; const c = open[k][1]; open[k] = open.at(-1); open.pop(); if (c === e) { const r = []; let q = e; while (q >= 0) { r.push([pos(q % NG), pos(q / NG | 0)]); q = from[q]; } return r.reverse(); } const cx = c % NG, cy = c / NG | 0; for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { if (!dx && !dy) continue; const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= NG || ny >= NG) continue; const n = ny * NG + nx; if (blocked[n] || (dx && dy && (blocked[cy * NG + nx] || blocked[ny * NG + cx]))) continue; const w = g[c] + (dx && dy ? 1.414 : 1); if (w < g[n]) { g[n] = w; from[n] = c; open.push([w + Math.hypot(nx - ex, ny - ey), n]); } } }
  return null;
}
