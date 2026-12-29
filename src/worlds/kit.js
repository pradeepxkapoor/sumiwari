import * as THREE from 'three/webgpu';
import * as C from '../engine/convex.js';

import {carve} from '../engine/carving.js';
import {leadingEdge} from './hall.js';
import {toro,rope} from './fittings.js';
const M = THREE.Matrix4, V = THREE.Vector3, Q = THREE.Quaternion, E = THREE.Euler;
const one = new V(1, 1, 1), UP = new V(0, 1, 0);

// Carpentry and masonry helpers. Everything placed here is solid and breakable.
export class Kit {
  constructor(world, seed = 1) { this.w = world; this.r = C.mulberry(seed); this.stack = [new M()]; this.leaves = []; this.lamps = []; }
  // A restore group describes a whole object. Its members can be part
  // of a larger physical structure, or different structures altogether.
  object(name,build){
    const w=this.w;
    if(w.assembling)return build();
    w.assembling={name};
    try{return build()}finally{w.assembling=null}
  }
  get m() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) { this.stack.push(this.m.clone().multiply(new M().compose(new V(x, y, z), new Q().setFromEuler(new E(rx, ry, rz, 'YXZ')), one))); return this; }
  pop() { this.stack.pop(); return this; }
  put(shells, mat, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, opt = {}) {
    const t = this.m.clone().multiply(new M().compose(new V(x, y, z), new Q().setFromEuler(new E(rx, ry, rz, 'YXZ')), one));
    const p = new V(), q = new Q(), s = new V(); t.decompose(p, q, s);
    return this.w.addStatic(Array.isArray(shells) ? shells : [shells], mat, p, q, opt);
  }
  box(w, h, d, mat, x, y, z, ry = 0, opt = {}) { return this.put(C.box(w, h, d), mat, x, y, z, ry, opt.rx || 0, opt.rz || 0, { isBox: true, ...opt }); }
  // timber from point a to b, grain along its length, w across, h deep
  beam(a, b, w, h, mat, opt = {}) {
    const A = new V(...a), B = new V(...b), d = B.clone().sub(A), L = d.length() + (opt.ext || 0) * 2; d.normalize();
    let side = new V().crossVectors(d, UP); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize(); const up = new V().crossVectors(side, d);
    const t = this.m.clone().multiply(new M().makeBasis(side, d, up).setPosition(A.add(B).multiplyScalar(0.5)));
    const p = new V(), q = new Q(), s = new V(); t.decompose(p, q, s);
    return this.w.addStatic([C.box(w, L, h)], mat, p, q, { isBox: true, grain: 1, ...opt });
  }
  col(r0, r1, h, mat, x, y, z, seg = 10, opt = {}) { return this.put(C.cyl(r0, r1, h, seg, 0, this.r() * 0.3), mat, x, y + h / 2, z, 0, opt.rx || 0, opt.rz || 0, { grain: 1, ...opt }); }
  rnd(a, b) { return a + (b - a) * this.r(); }
  worldPoint(x, y, z) { return new V(x, y, z).applyMatrix4(this.m); }

  // sweeping tiled hip roof. W,D half sizes at the eave, H height, ridge = half ridge length
  roof({ W, D, H, y, lift = 0.9, ridge = Math.max(0.4, W - D), nu = 9, nv = 4, sag = 0.5, tile = 0.44, thick = 0.16, mat = 'tile', under = 'wood', rafters = true, hole = 0 }) {
    const prof = (v) => H * (v * (1 - sag) + sag * v * v);
    const pt = (side, u, v) => {
      const w = W + (ridge - W) * v, d = D * (1 - v) + 0.02, up = lift * Math.pow(Math.abs(u), 3.2) * (1 - v) * (1 - v), yy = y + prof(v) + up;
      const o = 1 + 0.045 * Math.pow(Math.abs(u), 4) * (1 - v);
      return side === 0 ? [u * w * o, yy, d * o] : side === 1 ? [w * o, yy, -u * d * o] : side === 2 ? [-u * w * o, yy, -d * o] : [-w * o, yy, u * d * o];
    };
    this._roofPt = pt;
    this.roofRing(pt, W, D, nu, nv, { tile, thick, mat, under, rafters, hole });
    // ridge and hips
    const rw = 0.42, segs = Math.max(2, Math.round(ridge / 1.6)), ty = y + H + 0.12;
    for (let i = 0; i < segs; i++) { const x0 = -ridge + (2 * ridge * i) / segs, x1 = -ridge + (2 * ridge * (i + 1)) / segs; this.put([C.box(x1 - x0, 0.42, rw, 0, 0, 0, 1, 0.8), C.box(x1 - x0, 0.14, rw + 0.16, 0, 0.27, 0, 1, 0.7)], mat, (x0 + x1) / 2, ty + 0.05, 0); }
    for (const sx of [-1, 1]) {
      this.put([C.box(0.32, 0.85, 0.72, 0, 0, 0, 0.8, 0.6), C.box(0.2, 0.55, 0.22, 0.02 * sx, 0.6, 0, 0.4)], mat, sx * (ridge + 0.12), ty + 0.22, 0);
      for (const sz of [0, 2]) for (let j = 0; j < nv; j++) {
        const u = sz === 0 ? sx : -sx, A = pt(sz, u, j / nv), B = pt(sz, u, (j + 1) / nv); A[1] += 0.12; B[1] += 0.12;
        this.beam(A, B, 0.34, 0.34, mat, { ext: 0.04 });
        if (j === 0) this.put([C.box(0.34, 0.5, 0.34, 0, 0, 0, 0.7), C.box(0.16, 0.34, 0.16, 0, 0.38, 0, 0.3)], mat, A[0], A[1] + 0.24, A[2], Math.PI / 4);
      }
    }
    return pt;
  }
  // tiled panels over any four-sided slope pt(side, u -1..1, v 0..1)
  roofRing(pt, W, D, nu, nv, { tile = 0.44, thick = 0.16, mat = 'tile', under = 'wood', eaves=false, rafters = true, hole = 0.01 } = {}) {
    for (let s = 0; s < 4; s++) {
      const len = s % 2 ? D : W, n = Math.max(3, Math.round(nu * len / W));
      for (let i = 0; i < n; i++) for (let j = 0; j < nv; j++) {
        if (this.r() < hole && j < nv - 1) continue;
        const u0 = -1 + (2 * i) / n, u1 = -1 + (2 * (i + 1)) / n, v0 = j / nv, v1 = (j + 1) / nv;
        const a = pt(s, u0, v0), b = pt(s, u1, v0), c = pt(s, u1, v1), d = pt(s, u0, v1);
        const wTop = Math.hypot(c[0] - d[0], c[2] - d[2]); if (wTop < 0.05 && j === nv - 1 && s % 2) { if (wTop < 0.02) { c[0] += 0.0; } }
        const cen = [(a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4, (a[2] + b[2] + c[2] + d[2]) / 4];
        // local frame: u -> x, up the slope -> y, normal -> z
        const ux = new V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), vy = new V((c[0] + d[0] - a[0] - b[0]) / 2, (c[1] + d[1] - a[1] - b[1]) / 2, (c[2] + d[2] - a[2] - b[2]) / 2).normalize();
        const nz = new V().crossVectors(ux, vy).normalize(); vy.crossVectors(nz, ux);
        const loc = (p) => { const q = new V(p[0] - cen[0], p[1] - cen[1], p[2] - cen[2]); return [q.dot(ux), q.dot(vy), q.dot(nz)]; };
        const L = [a, b, c, d].map(loc);
        // flatten to a plane so cuts stay exact
        for (const q of L) q[2] *= 0.35;
        const lowr = L.map((q) => [q[0], q[1], q[2] - thick]);
        const shells = [C.hexa([lowr[0], lowr[1], lowr[2], lowr[3], L[0], L[1], L[2], L[3]])];
        const wB = L[1][0] - L[0][0], cnt = Math.max(1, Math.round(wB / tile));
        for (let k = 0; k < cnt; k++) {
          const t = (k + 0.5) / cnt, x0 = L[0][0] + (L[1][0] - L[0][0]) * t, x1 = L[3][0] + (L[2][0] - L[3][0]) * t;
          const f = this._fit(L, x0, t); if (!f) continue;
          const r = Math.min(0.115, tile * 0.3), z0 = f[2] - 0.02, z1 = f[3] - 0.02, y0 = f[0], y1 = f[1], X0 = f[4], X1 = f[5], ex = j === 0 ? 0.09 : 0.02;
          const ring = [[-r, 0], [-r * 0.72, r * 0.78], [0, r * 1.12], [r * 0.72, r * 0.78], [r, 0]];
          const lo = ring.map(([p, q]) => [X0 + p, y0 - ex, z0 + q]), hi = ring.map(([p, q]) => [X1 + p * 0.94, y1, z1 + q * 0.94]);
          const F = [lo.slice().reverse().flat(), hi.flat()]; for (let e = 0; e < 5; e++) { const g = (e + 1) % 5; F.push([...lo[e], ...lo[g], ...hi[g], ...hi[e]]); }
          const sh = C.shellFromFaces(F.map((f) => f)); fixWinding(sh); shells.push(sh);
        }
        const t = this.m.clone().multiply(new M().makeBasis(ux, vy, nz).setPosition(cen[0], cen[1], cen[2])), P = new V(), qq = new Q(), sc = new V(); t.decompose(P, qq, sc);
        if(eaves&&j===0)leadingEdge(shells,L,cnt);
        this.w.addStatic(shells, mat, P, qq, { grain: 1,tag:eaves?{apron:true,side:s,bay:i,tier:j}:null });
        if (rafters && j === 0) for (const t2 of [0.25, 0.75]) {
          const uu = u0 + (u1 - u0) * t2, A = pt(s, uu, -0.035), B = pt(s, uu, 1 / nv * 1.35); A[1] -= thick + 0.11; B[1] -= thick + 0.17;
          this.beam(A, B, 0.13, 0.17, under);
        }
      }
    }
  }
  _fit(L, x0, t) {
    // tile roll from the lower edge to the upper edge of the panel, following the taper
    const [a, b, c, d] = L, l = (p, q, s) => p.map((k, i) => k + (q[i] - k) * s), lo = l(a, b, t), hi = l(d, c, t);
    if (Math.hypot(hi[0] - lo[0], hi[1] - lo[1]) < 0.2) return null;
    return [lo[1], hi[1], lo[2], hi[2], lo[0], hi[0]];
  }
  lantern(x,z,s=1,ry=0,tilt=0) {return this.object('Stone lantern',()=>toro(this,x,z,s,ry,tilt));}
  torii(...a){return this.object('Shrine gate',()=>this._gate(...a))}
  _gate(x, z, ry = 0, s = 1, rz = 0, mat = 'lacquer') {
    this.push(x, 0, z, ry, 0, rz); const S = (a) => a * s, hw = 2.05;
    for (const k of [-1, 1]) {
      this.put(C.cyl(S(0.5), S(0.42), S(0.5), 8), 'stone', S(hw * k), S(0.22), 0, 0, 0, 0, { ground: true });
      this.put(C.cyl(S(0.31), S(0.28), S(2.4), 10), mat, S(hw * k), S(1.66), 0, 0, 0, 0.02 * k); this.put(C.cyl(S(0.28), S(0.25), S(2.4), 10), mat, S(hw * k - 0.04 * k), S(4.05), 0, 0, 0, 0.02 * k);
      this.put(C.box(S(.76),S(.34),S(.53),0,0,0,1.21),'wood',S(hw*k-.06*k),S(5.34),0,0,0,0,{vis:carve('scroll',s*.85)});
      for(const [y,r] of [[.695,1.09],[3.64,.958]])this.put(C.cyl(S(.306*r),S(.31*r),S(.334),10),'metal',S(hw*k-(y-.69)*.022*k),S(y),.014,0,0,0,{vis:carve('collar',s*r)});

    }
    this.box(S(5.4), S(0.36), S(0.2), mat, 0, S(4.1), 0); this.put(C.box(S(.46),S(1.04),S(.2)),'wood',0,S(4.74),S(.094),0,0,0,{vis:carve('tablet',s)});
    this.box(S(.286),S(.484),S(.16),'wood',0,S(5.318),S(.012));
    for(const d of [-1,1])this.box(S(.037),S(1.229),S(.033),'metal',S(.254*d),S(4.895),S(.101));
    rope(this,0,S(3.98),S(.116),s);
    for (const k of [-1, 0, 1]) { // curved lintel in three timbers
      const yy = k ? 0.1 : 0; this.box(S(2.06), S(0.34), S(0.42), mat, S(2.02 * k), S(5.68 + yy), 0, 0, { rz: 0.09 * k, rand: 0.4 });
      this.put([C.box(S(2.16), S(0.26), S(0.66), 0, 0, 0, 1, 0.82), C.box(S(2.2), S(0.1), S(0.74), 0, S(0.18), 0, 1, 0.9)], 'tile', S(2.06 * k), S(5.98 + yy * 1.15), 0, 0, 0, 0.1 * k);
    }
    this.pop();
  }
  // Chip the upper arris of a flagstone with real irregular planes.
  // It casts a short shadow, takes a highlight and survives further cuts.
  wornFlag(poly,t,x,z) {
    let a=C.extrude(poly,-t,0);
    const rnd=C.mulberry((x*67378+z*541761)|0);
    for(let i=0;i<poly.length;i++){
      const [px,py]=poly[i],[qx,qy]=poly[(i+1)%poly.length];
      const L=Math.hypot(qx-px,qy-py);
      if(L<.015)continue;
      const dx=(qy-py)/L,dy=(px-qx)/L;
      const chip=(.009+rnd()**2*.042)*(L<.27?2:1);
      const up=.75+rnd()*.72,s=1/Math.hypot(1,up);
      const edge=C.clip(a,dx*s,dy*s,up*s,(px*dx+py*dy-chip)*s,0);
      if(edge)a=edge;
    }
    return a;
  }
  paving(x0, z0, x1, z1, size = 1.5, y = 0, miss = 0.06, mat = 'paving', t = 0.2) {
    for (let z = z0; z < z1 - 0.1;) {
      const d = Math.min(z1 - z, this.rnd(0.75, 1.15) * size); let x = x0 - this.r() * size * 0.5;
      while (x < x1 - 0.1) {
        const w = this.rnd(0.7, 1.45) * size; if (this.r() > miss) {
          const g = .012, c = .047+(.5+.5*Math.cos(8*x-z))*.068, W = w - g * 2, D = d - g * 2, poly = [[-W / 2 + c * this.r(), -D / 2], [W / 2 - c * this.r(), -D / 2 + 0.014 * this.r()], [W / 2, -D / 2 + c], [W / 2 - 0.014 * this.r(), D / 2 - c * this.r()], [W / 2 - c, D / 2], [-W / 2 + c * this.r(), D / 2 - 0.012 * this.r()], [-W / 2, D / 2 - c]];
          const sh = this.wornFlag(poly,t,x,z); this.put(sh, mat, x + w / 2, y + this.rnd(-.009,.019), z + d / 2, 0, -Math.PI / 2 + this.rnd(-.008,.011), 0, { ground: true, tag: { loose: true } });
        }else if(t>.48&&mat==='paving'){
          // Lower setting bed, with a fracture running across the slab.
          const bed=C.extrude([[-w*.49,-d*.48],[w*.45,-d*.484],[w*.489,-d*.41],[w*.484,d*.49],[-w*.485,d*.484]],-t+.125,0);
          const parts=C.slice(bed,.938,.346,0,.045);
          for(let j=0;j<parts.length;j++)if(parts[j])this.put(parts[j],mat,x+w*.5,y-(j?.09:.128),z+d*.5,0,-Math.PI*.5+.032*j,0,{ground:true,tag:{loose:true,split:true}});
        }
        x += w;
      }
      z += d;
    }
  }
  rock(x,z,w,h,d,mat='stone',opt={}) {
    const cuts=opt.cuts||10;
    const shell=C.rock(this.r,w,h,d,cuts,opt.bite||.62);
    let shaped=shell;
    if(mat==='stone'){
      const rnd=C.mulberry((x*732+z*1911)>>>0);
      for(let i=0;i<13;i++){
        const angle=i*2.399963+(.5-rnd())*.35,t=(i+.5)*2/13-1,k=Math.sqrt(1-t*t);
        const nx=k*Math.cos(angle)/w,ny=t/h,nz=k*Math.sin(angle)/d,m=Math.hypot(nx,ny,nz);
        const cut=C.clip(shaped,nx/m,ny/m,nz/m,(.392+.117*rnd())/m,0);if(cut)shaped=cut;
      }
    }
    return this.put(shaped,mat,x,(opt.y??0)+h*(opt.sink??.34),z,this.r()*6.28,this.rnd(-.15,.15),0,{ground:true,...opt});
  }
  // masonry wall section split into courses
  wall(w, h, t, mat, x, y, z, ry = 0, { bw = 1.5, bh = 0.9, ground = true, jitter = 0.03 } = {}) {
    this.push(x, y, z, ry); const rows = Math.max(1, Math.round(h / bh)), rh = h / rows;
    for (let j = 0; j < rows; j++) { const n = Math.max(1, Math.round(w / bw)), off = j % 2 ? 0.5 : 0; let edges = [-w / 2]; for (let i = 1; i <= n; i++) { const e = -w / 2 + ((i - off) / n) * w; if (e > -w / 2 + 0.3 && e < w / 2 - 0.3) edges.push(e); } edges.push(w / 2);
      for (let i = 0; i + 1 < edges.length; i++) this.box(edges[i + 1] - edges[i] - 0.012, rh - 0.012, t + this.rnd(-jitter, jitter), mat, (edges[i] + edges[i + 1]) / 2, rh * (j + 0.5), 0, 0, { ground: ground && j === 0 }); }
    this.pop();
  }
  leaf(piece, local, size, kind, rot = 0, tint = 0) { if (piece) this.leaves.push({ piece, local, size, kind, rot, tint }); }
}

export function fixWinding(shell) {
  let cx = 0, cy = 0, cz = 0, n = 0; for (const f of shell.f) for (let i = 0; i < f.p.length; i += 3) { cx += f.p[i]; cy += f.p[i + 1]; cz += f.p[i + 2]; n++; }
  cx /= n; cy /= n; cz /= n;
  for (const f of shell.f) {
    const d = (f.p[0] - cx) * f.n[0] + (f.p[1] - cy) * f.n[1] + (f.p[2] - cz) * f.n[2];
    if (d < 0) { const q = []; for (let i = f.p.length - 3; i >= 0; i -= 3) q.push(f.p[i], f.p[i + 1], f.p[i + 2]); f.p = q; f.n = [-f.n[0], -f.n[1], -f.n[2]]; }
  }
  return shell;
}
