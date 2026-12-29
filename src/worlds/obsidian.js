import * as THREE from 'three/webgpu';
import {river,half,bankDistance as rd,current} from './river.js';
import {banks,awakening} from './caldera.js';
import * as C from '../engine/convex.js';
const M = (o) => { const a = []; for (const k in o) a[k] = o[k]; return a; };
export const obsidian = {
  id: 'obsidian', name: 'The Obsidian Waste', kanji: '黒', music: 'obsidian', seed: 47, tol: 0.09,
  palette: { realm:3,
    ink: '#0d0912', shade: '#1f1424', haze: '#9a2620', rim: '#ff5a24', glow: '#ff4a14', bone: '#f3dcc0', impact: '#d61f14', hazeNear: 32, hazeFar: 165, sunDir: [-0.6, 0.42, -0.55],
    sky: { top: '#5a1014', low: '#a82018', sunC: '#f3dcc0', disc: [0.3, 0.5, -1], sunR: 0.001, cloudA: '#ffc380', cloudB: '#ffe3b2', cloudC: '#a8452c', cloudH: .127, cloudY: -.035, eyes: 1, deep:1, ridge: '#1a090e', ridge2: '#3d1014', ridgeH: 0.13 },
    mats: M({
      0: ['#4a1a1c', '#e8542c', '#ffb066', 0, 0.42, 0.9, 0.6], 1: ['#8a1420', '#e02a2a', '#ffb066', 0, 0.42, 0.7, 0.6], 2: ['#3a1a20', '#a8503c', '#ffb070', 1, 0.8, 0.5, 0.8], 3: ['#41222b', '#a8605a', '#ffb890', 1, 0.3, 0.9, 0.8],
      4: ['#8a4a3c', '#f3c49a', '#fbe3c0', 1, 0.3, 0.55, 0.2], 5: ['#4a2024', '#d0604a', '#ffb890', 2, 0.25, 0.8, 0.5], 6: ['#17121f', '#372a43', '#ff5a1e', 1, 0.13, 0.12, 1], 7: ['#4a2420', '#e86a3c', '#ffd090', 0, 0.8, 0.6, 0.4], 8: ['#3a1a1c', '#e0702c', '#ffc070', 1, 0.5, 0.45, 1], 9: ['#d98a6a', '#f6e3bd', '#f6e3bd', 3, 1, 0, 0],
      10: ['#1c1524', '#423045', '#ff5a1e', 1, 0.16, 0.34, 0.7], 11: ['#a05a3c', '#f6b45c', '#ffd890', 0, 1.2, 1, 0.2], 12: ['#20080e', '#d83a20', '#ff7a40', 1, 0.3, 0.8, 1], 13: ['#ff7a2c', '#ffe2a0', '#ffe2a0', 3, 1, 0, 0],
    }),
  },
  fx: { dustA: '#7a2a24', dustB: '#c25a3c', dustC: '#33100f', smokeA: '#1d0a10', smokeB: '#4a1a1e', smokeC: '#08050a', fA: '#d8230a', slash: '#ff3a1e' },
  veils:{n:44,near:14,far:62,at:[4,4],y:[.1,4],size:[26,3.4],tint:'#5a1620',tint2:'#c8482c',alpha:.24,speed:1.2,seed:411},ash:true,wind:[.7,.42,.35],
  leaves: { light: '#4a1418' }, flecks: ['#2a1a22', '#ff5a18'],
  ground: { mid: '#17111d', lit: '#372838', tex: 1, scale: 0.12, line: 0.3, crack: '#ff4a14' },
  spawn:[5.31,2.24,33.22],look:.113,pitch:.072, bounds: 88,
  height: (x, z) => { const d = rd(x, z), r = Math.max(Math.hypot(x, z) - 60, 0), n = Math.sin(x * 0.11 + 1) * Math.cos(z * 0.09) * 0.5 + Math.sin(x * 0.31 + z * 0.27) * 0.18; const bank = Math.min(1, Math.max(0, (d + .12) / 4.33)); return -1.35 + bank * bank * (3 - 2 * bank) * (1.35 + 1.17*THREE.MathUtils.smoothstep(z,20,32)*(1-THREE.MathUtils.smoothstep(z,36,49))*(1-THREE.MathUtils.smoothstep(Math.abs(x-3.51),3,10)) + Math.max(0, n) * 0.55 * Math.min(1, Math.max(0, (Math.hypot(x - 5.844, z - 34.51) - 6) / 10))) + Math.min(r, 34) * 0.12; },
  build(k, game) {
    const R = (a, b) => k.rnd(a, b);
    // blades of black glass, each one already full of hidden fractures
    for (const [x, z, h, w, lx, lz, n] of [
      [-6.8,16.9,17.2,6.13,.327,-.21,27],[-11.1,13.4,27.5,8.81,.341,-.13,38],
      [-9.33,22.77,10.4,6.32,.29,-.08,18],[-17.16,6.6,19.4,9.65,.44,-.16,31],
      [-20,-8,13,8.61,.5,.22,23],[-13,-26,23,8,-.16,.1,34],
      [42.51,-15,30,12,.374,-.027,39],[32.67,12.59,14.7,9,.371,.061,31],
      [36.1,8.98,19.1,7,.314,-.13,28],[33.4,17.7,8,5.55,.455,-.088,16],
      [-33,22,16,8,.32,-.05,24],[-2.1,-61,29,11,.347,-.15,36],
      [-46,-36,30,12,.2,0,30],[48,-44,26,12,-.14,.1,28]
    ]) k.object('Glass monolith',()=>blade(k,x,z,h,w,lx,lz,n));
    // the great arch over the river
    k.object('Stone arch',()=>rockArch(k,35,-4.3,8.31,-11.61,11.34,5.3,21));k.object('Stone arch',()=>rockArch(k,24,-43,1,-38.84,15.48,4.01,17)); k.object('Stone arch',()=>rockArch(k, 38, 34, 47, 20, 9, 2.6, 11));
    // the broken saint keeps watch across the lava
    k.push(-6.5, -0.15, -13.5, 0.22); k.box(8.4, 1, 7.4, 'obsidian', 0, 0.35, 0, 0, { ground: true }); k.object('The broken saint',()=>game?.statue?.(k,'monk',0,.84,0,0)); k.pop();
    for (let i = 0; i < 150; i++) { // tilted plates of crust to run across
      const a = R(0, 6.28), r = 5 + Math.pow(k.r(), 0.8) * 42, x = -3 + Math.cos(a) * r, z = 12 + Math.sin(a) * r; if (rd(x, z) < 4.21 || Math.hypot(x + 6.5, z + 13.5) < 7) continue; const w = R(1.4, 3.6), n = 6, poly = []; const o = R(0, 6); for (let j = 0; j < n; j++) { const b = o + (j / n) * 6.283; poly.push([Math.cos(b) * w * R(0.42, 0.62), Math.sin(b) * w * R(0.4, 0.6)]); } poly.sort((p, q) => Math.atan2(p[1], p[0]) - Math.atan2(q[1], q[0]));
      k.put(C.extrude(poly, -0.5, 0.06), 'paving', x, obsidian.height(x, z) + R(0, 0.1), z, 0, -Math.PI / 2 + R(-0.05, 0.05), R(-0.05, 0.05), { ground: true, tag: { loose: true } });
    }
    for (let i = 0; i < 29; i++) { const a = R(0, 6.28), r = R(9, 46), x = Math.cos(a) * r - 2, z = Math.sin(a) * r + 6; if (rd(x, z) < 3.42 || (x>-3 && x<21 && z>-7 && z<37) || Math.hypot(x - 5.844, z - 34.51) < 6 || Math.hypot(x + 6.5, z + 13.5) < 7) continue; const h = R(0.9, 4.6); shard(k, x, z, h, h * R(0.22, 0.42)); }
    for (let i = 0; i < 5; i++) { const z = R(-48, 4), x = river(z) + R(-0.5, 0.5) * half(z); k.put(C.rock(k.r, R(1.6, 3.4), R(1, 2), R(1.4, 2.8), 8), 'obsidian', x, -0.95, z, R(0, 6), 0, 0, { ground: true }); }
    banks(k,river,half,obsidian.height);
  },
  extras(stage,game) { // The lava surface follows the collider bed.
    const { ink } = stage, N = 314, W = 4, pos = [], uvs = [], idx = []; for (let i = 0; i <= N; i++) { const z = -120 + i * .78, cx = river(z), h = half(z) + 3; for (let j = 0; j <= W; j++) { const t = j / W * 2 - 1; pos.push(cx + t * h, -.416, z); uvs.push(j / W, i * .0317); if (i && j) { const a = (i - 1) * (W + 1) + j - 1; idx.push(a, a + W + 1, a + 1, a + 1, a + W + 1, a + W + 2); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
    current(m,ink);
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; stage.scene.add(me,game.range);awakening(game); return [me,game.range];
  },
  tick(game) { const c = game.hero.render; const col = this._c || (this._c = new THREE.Color('#ff4a14')); for (const dz of [-11, -3, 6]) { const z = c.z + dz, x = river(z); game.stage.ink.addLight(new THREE.Vector3(x, 0.8, z), 10.5, col, .328); } const p = c, d = rd(p.x, p.z); if (d < 1.57 && game.hero.pos.y < .662 && game.hero.grounded && !game.seated) { game.lava.disturb(p,1);game.hero.vel.y=11.28;game.hero.vel.x+=(p.x>river(p.z)?1:-1)*5.7; game.hero.grounded = false; game.fx.embers(p, 26, 8); game.fx.dust(p, 5, 0.8, 3, 2); game.audio?.play('firewave', p, 0.6); game.cam.shake(0.4); } },
  bankDistance:rd,
  hot: (x, z) => rd(x, z) < 1.04,
};
function pieces(k, shell, n, seeds = null) { const b = C.bounds([shell]); const S = seeds || []; for (let t = 0; S.length < n && t < n * 40; t++) { const p = [k.rnd(b[0], b[3]), k.rnd(b[1], b[4]), k.rnd(b[2], b[5])]; let inn = true; for (const f of shell.f) if ((p[0] - f.p[0]) * f.n[0] + (p[1] - f.p[1]) * f.n[1] + (p[2] - f.p[2]) * f.n[2] > 0) { inn = false; break; } if (inn && !S.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < Math.cbrt((b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]) / n) * 0.45)) S.push(p); } return C.voronoi([shell], S, [1, 0.62, 1]); }
function blade(k, x, z, h, w, lx, lz, n) { // a leaning knife of glass
  const m = 6, lo = [], hi = [], o = k.r() * 6, d = w * 0.6; for (let i = 0; i < m; i++) { const a = -(i / m) * 6.283 + o, r = k.rnd(0.42, 0.56); lo.push([Math.cos(a) * w * r, -1.2, Math.sin(a) * d * r]); hi.push([Math.cos(a) * w * r * 0.36 + lx * h, h * 1.15, Math.sin(a) * d * r * 0.3 + lz * h]); }
  const F = [lo.slice().reverse().flat(), hi.flat()]; for (let i = 0; i < m; i++) { const j = (i + 1) % m; F.push([...lo[i], ...lo[j], ...hi[j], ...hi[i]]); } let s = C.shellFromFaces(F); s = fix(s); const c = C.clip(s, Math.sign(lx || 1) * -0.72, 0.69, k.rnd(-0.12, 0.12), h * 0.69 * 0.9 - Math.abs(lx) * h * 0.55, 0); if (c) s = c;
  for (const g of pieces(k, s, n)) { let y = 1e9; for (const f of g[0].f) for (let i = 1; i < f.p.length; i += 3) y = Math.min(y, f.p[i]); k.put(g, 'obsidian', x, 0, z, 0, 0, 0, { ground: y < 0.25, off: [x, 0, z], rand: 0.35 + k.r() * 0.3 }); }
  for (let i = 0; i < 6; i++) { const a = k.r() * 6.28, r = w * k.rnd(0.55, 0.9); shard(k, x + Math.cos(a) * r, z + Math.sin(a) * r * 0.8, h * k.rnd(0.1, 0.26), w * k.rnd(0.1, 0.2)); }
}
function fix(s) { let x = 0, y = 0, z = 0, n = 0; for (const f of s.f) for (let i = 0; i < f.p.length; i += 3) { x += f.p[i]; y += f.p[i + 1]; z += f.p[i + 2]; n++; } x /= n; y /= n; z /= n; for (const f of s.f) { f.n = C.faceNormal(f.p); if ((f.p[0] - x) * f.n[0] + (f.p[1] - y) * f.n[1] + (f.p[2] - z) * f.n[2] < 0) { const q = []; for (let i = f.p.length - 3; i >= 0; i -= 3) q.push(f.p[i], f.p[i + 1], f.p[i + 2]); f.p = q; f.n = f.n.map((v) => -v); } } return s; }
function shard(k, x, z, h, w) { let s = C.cyl(w, w * 0.12, h + 0.8, 6, (h + 0.8) / 2 - 0.8, k.r() * 6); for (let i = 0; i < 3; i++) { const a = k.r() * 6.28, e = k.rnd(0.05, 0.45), c = C.clip(s, Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e), w * k.rnd(0.35, 0.7) + Math.sin(e) * h * 0.45, 0); if (c) s = c; } k.put([s], 'obsidian', x, obsidian.height(x, z), z, 0, k.rnd(-0.28, 0.28), k.rnd(-0.28, 0.28), { ground: true, grain: 1 }); }
function rockArch(k, x0, z0, x1, z1, H, T, n) { const P = (t) => { const a = Math.PI * t; return new THREE.Vector3(x0 + (x1 - x0) * (0.5 - 0.5 * Math.cos(a)), Math.sin(a) * H - 0.6, z0 + (z1 - z0) * (0.5 - 0.5 * Math.cos(a))); }; const side = new THREE.Vector3(z1 - z0, 0, x0 - x1).normalize();
  const ring = []; for (let i = 0; i <= n; i++) { const t = i / n, p = P(t), d = P(Math.min(1, t + 0.01)).sub(P(Math.max(0, t - 0.01))).normalize(), up = new THREE.Vector3().crossVectors(side, d).normalize(), th = T * (.63 + .87 * Math.pow(Math.abs(t - 0.5) * 2, 2)+Math.sin(i*2.19)*.081) * k.rnd(0.86, 1.14); const q = []; for (let j = 0; j < 5; j++) { const a = (j / 5) * 6.283 + 0.3; q.push(p.clone().addScaledVector(side, Math.cos(a) * th * 0.62).addScaledVector(up, Math.sin(a) * th * 0.52)); } ring.push(q); }
  for (let i = 0; i < n; i++) { const A = ring[i], B = ring[i + 1], c = new THREE.Vector3(); [...A, ...B].forEach((v) => c.addScaledVector(v, 0.1)); const L = (v) => [v.x - c.x, v.y - c.y, v.z - c.z], F = [A.map(L).flat(), B.map(L).flat()]; for (let j = 0; j < 5; j++) { const e = (j + 1) % 5; F.push([...L(A[j]), ...L(A[e]), ...L(B[j])], [...L(A[e]), ...L(B[e]), ...L(B[j])]); } const s = fix(C.shellFromFaces(F)); for (const g of pieces(k, s, i < 3 || i > n - 4 ? 3 : 2)) k.put(g, 'obsidian', c.x, c.y, c.z, 0, 0, 0, { ground: i === 0 || i === n - 1, rand: 0.35 + k.r() * 0.3 }); } }
