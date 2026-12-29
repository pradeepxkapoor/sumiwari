import * as THREE from 'three/webgpu';
import RAPIER from '@dimforge/rapier3d-simd-compat';
import { MAT, MATS } from './materials.js';
import * as C from './convex.js';
import {cutCarving} from './carving.js';
import {freeCap,sliding} from './fracture.js';

// The destructible world. Every breakable thing is a Piece (one or more convex shells).
// Pieces are glued by bonds. A structure stands while its pieces reach the ground through
// bonds and none carries more than it can. Break the supports and whole sections come away
// as one body, then shatter where they land.

export const G_WORLD = 0x0001, G_PLAYER = 0x0002, G_GROUND = 0x0004, G_SMALL = 0x0008;
const grp = (member, filter) => ((member << 16) | filter) >>> 0;
const F_BIG = grp(G_WORLD, G_WORLD | G_PLAYER | G_GROUND | G_SMALL);
const F_SMALL = grp(G_SMALL, G_WORLD | G_GROUND);

export const F_GROUND = grp(G_GROUND, 0xffff);

const MAX_SLOTS = 16384, FL = 16;
const DT = 1 / 60;
const v = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion();
let PID = 1;

export class Piece {
  constructor() {
    this.id = PID++; this.slot = 0; this.shells = null; this.mat = null; this.vol = 0; this.mass = 0; this.r = 0;
    this.pos = new THREE.Vector3(); this.quat = new THREE.Quaternion(); // world transform when static, offset inside body otherwise
    this.body = null; this.col = null; this.bonds = new Set(); this.ground = false; this.struct = null;
    this.off = [0, 0, 0]; this.grain = 1; this.alloc = null; this.box = null; this.gen = 0; this.born = 0;
    this.cap = 0; this.strain = 0; this.heat = 0; this.burn = 0; this.fuel = 1; this.dead = false; this.load = 0; this.d = 0; this.tag = null; this.hp = 1; this.rand = Math.random();
  }
  worldPos(out) {
    if (!this.body) return out.copy(this.pos);
    const t = this.body.t, r = this.body.q;
    return out.copy(this.pos).applyQuaternion(r).add(t);
  }
  worldQuat(out) { return this.body ? out.copy(this.body.q).multiply(this.quat) : out.copy(this.quat); }
}

export class World {
  constructor(maxVerts = 3060000) {
    this.maxVerts = maxVerts;
    this.pieces = new Set(); this.bodies = new Set(); this.structs = new Set(); this.byCol = new Map();
    this.time = 0; this.queue = []; this.dirty = new Set(); this.burning = new Set(); this.hot = new Set(); this.risers = []; this.on = {}; this.stats = { broken: 0, active: 0 };
    this.fields = new Set(); this.rand = C.mulberry(7);
    this.strength=1;this.density=1;this.fracture=1;this.shears=new Set();this.slippery=new Map();this.memory=new Set();this.gravity = 1; this.maxDyn = 700; this.rubble=1;this.kept=new Set();this.fades=new Set();this._hits = [];
    this._initBuffers(); this._initPhysics();
  }

  _initPhysics() {
    this.phys = new RAPIER.World({ x: 0, y: -14, z: 0 });
    this.phys.timestep = DT; this.phys.numSolverIterations = 4; this.phys.integrationParameters.lengthUnit = 0.3;
    this.events = new RAPIER.EventQueue(true);
    this.fixed = this.phys.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  }
  setGravity(g) { const flip=g<0&&this.gravity>=0;this.gravity=g;if(flip)this.on.force?.(new THREE.Vector3(),320,.1); this.phys.gravity = { x: 0, y: -14 * g, z: 0 }; for (const b of this.bodies) if(g<=0||!b.frozen){if(b.frozen)this.thaw(b);b.rb.wakeUp();} }

  _initBuffers() {
    const n = this.maxVerts;
    this.aPos = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.aNrm = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.aUv = new THREE.BufferAttribute(new Float32Array(n * 2), 2);
    this.aInf = new THREE.BufferAttribute(new Float32Array(n * 4), 4);
    // Use Three's version-based uploads. DynamicDrawUsage also writes a
    // buffer when nothing changed, including once for each consuming pass.
    this.geometryData=[this.aPos,this.aNrm,this.aUv,this.aInf];
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', this.aPos); this.geo.setAttribute('normal', this.aNrm);
    this.geo.setAttribute('uv', this.aUv); this.geo.setAttribute('info', this.aInf);
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.xf = new THREE.StorageBufferAttribute(new Float32Array(MAX_SLOTS * FL), 4);
    this.fatigue=new THREE.StorageBufferAttribute(new Float32Array(MAX_SLOTS*4),4);
    this.surfaces=new THREE.StorageBufferAttribute(new Float32Array(MAX_SLOTS*12),4);
    this.surfaceDirty=new Set();
    this.spanOrder=[];this.blocks=[];
    this.xfDirty = new Uint8Array(MAX_SLOTS / 64);
    this._resetAlloc();
  }
  uploaded() {
    // Initial buffer creation copies every byte. Drop the initial ranges
    // once the world has actually been drawn, never on a skipped tick.
    for(const a of this.geometryData)a.clearUpdateRanges();
    this.xf.clearUpdateRanges();this.fatigue.clearUpdateRanges();this.surfaces.clearUpdateRanges();
  }
  _resetAlloc() {
    this.uploaded();
    this.high = 0; this.free = new Map(); this.freeSlots = []; this.nextSlot = 1; this.moving = [];
    const a = this.xf.array; a.fill(0); for (let i = 0; i < MAX_SLOTS; i++) { a[i * FL + 1] = a[i * FL + 9] = -5000; a[i * FL + 7] = a[i * FL + 15] = 1; }
    this.surfaces.array.fill(0);this.surfaceDirty.clear();this.surfaces.needsUpdate=true;this.fatigue.array.fill(0);this.delayed=new Set();this.xfDirty.fill(1); this.geo.setDrawRange(0, 0);
    this.upA = 1e9; this.upB = 0; this.ranges = [];
  }

  clear() {
    this.phys.free(); this.events.free(); this._initPhysics();
    this.pieces.clear(); this.bodies.clear(); this.structs.clear(); this.byCol.clear(); this.queue.length = 0; this.dirty.clear(); this.burning.clear(); this.hot.clear(); this.risers.length = 0; this.fields.clear();
    this.exhausted=false;this.heavy=0;this.stats={broken:0,active:0};this.shears.clear();this.slippery.clear();this.memory.clear();this.kept.clear();this.fades.clear();this._split?.clear();this.tick=0;this.slideT=0;this.time=0;this.rand=C.mulberry(7);this._resetAlloc(); this.setGravity(this.gravity);
  }

  // ---------- rendering buffers ----------
  _size(count) {
    let size = 24; while (size < count) size = Math.ceil(size * 1.25 / 6) * 6;
    return size;
  }
  _count(shells,vis){
    if(vis)return vis.pos.length/3;
    let count=0;
    for(const s of shells)for(const f of s.f)count+=f.p.length;
    return count;
  }
  available(){
    let count=this.maxVerts-this.high;
    for(const [n,a] of this.free)count+=n*a.length;
    return count;
  }
  _alloc(count) {
    const size=this._size(count);
    const list = this.free.get(size);
    if (list && list.length) return { s: list.pop(), n: size };
    if(this.high+size>this.maxVerts){
      if(this.available()<size)return null;
      this._compact();
    }
    const s = this.high; this.high += size; this.geo.setDrawRange(0, this.high);
    return { s, n: size };
  }
  _compact(){
    const list=[...this.pieces].map(p=>p.alloc).filter(Boolean).sort((a,b)=>a.s-b.s);
    this.high=0;this.free.clear();
    for(const a of list){
      if(a.s!==this.high){
        for(const k of [this.aPos,this.aNrm,this.aUv,this.aInf]){
          const d=k.itemSize;k.array.copyWithin(this.high*d,a.s*d,(a.s+a.n)*d);
        }
        a.s=this.high;
      }
      this.high+=a.n;
    }
    this.ranges=[0,this.high];this.geo.setDrawRange(0,this.high);
  }
  _release(p) {
    const al = p.alloc; if (al) {
      this.aPos.array.fill(0, al.s * 3, (al.s + al.n) * 3); this.aInf.array.fill(0, al.s * 4, (al.s + al.n) * 4);
      this.ranges.push(al.s, al.n);
      let l = this.free.get(al.n); if (!l) this.free.set(al.n, (l = [])); l.push(al.s); p.alloc = null;
    }
    if (p.slot) { const o = p.slot * FL, a = this.xf.array; a[o + 1] = a[o + 9] = -5000; this.xfDirty[p.slot >> 6] = 1; this.freeSlots.push(p.slot); p.slot = 0; }
  }
  _mesh(p) {
    if(!this.freeSlots.length&&this.nextSlot>=MAX_SLOTS)return false;
    const count=this._count(p.shells,p.vis);
    const al = this._alloc(count); if (!al) return false;
    p.alloc = al; p.slot = this.freeSlots.pop() || (this.nextSlot < MAX_SLOTS ? this.nextSlot++ : 0);
    if (!p.slot) return false;
    const P = this.aPos.array, N = this.aNrm.array, U = this.aUv.array, I = this.aInf.array;
    let i = al.s; const g = p.grain, [ox, oy, oz] = p.off, mid = p.mat.id;
    if (p.vis) { const { pos, nrm, cap, uv } = p.vis, [vx, vy, vz] = p.vis.c; for (let t = 0; t < count; t += 3) { const na = Math.abs(nrm[t * 3]), nb = Math.abs(nrm[t * 3 + 1]), nc = Math.abs(nrm[t * 3 + 2]), ax = na >= nb && na >= nc ? 0 : nb >= nc ? 1 : 2, flag = mid + (cap[t] ? 64 : 0); for (let k = 0; k < 3; k++) { const j = (t + k) * 3, x = pos[j], y = pos[j + 1], z = pos[j + 2]; P[i * 3] = x - vx; P[i * 3 + 1] = y - vy; P[i * 3 + 2] = z - vz; N[i * 3] = nrm[j]; N[i * 3 + 1] = nrm[j + 1]; N[i * 3 + 2] = nrm[j + 2]; U[i * 2] = ax === 0 ? z : x; U[i * 2 + 1] = ax === 1 ? z : y; I[i*4]=9;
        if(uv&&!cap[t]){U[i*2]=uv[(t+k)*2];U[i*2+1]=uv[(t+k)*2+1];I[i*4]=-1;}
        I[i * 4 + 1] = flag; I[i * 4 + 2] = p.rand; I[i * 4 + 3] = p.slot; i++; } } }
    else for (const s of p.shells) for (const f of s.f) {
      const a = f.p, n = f.n, m = a.length; let cx = 0, cy = 0, cz = 0;
      for (let k = 0; k < m; k += 3) { cx += a[k]; cy += a[k + 1]; cz += a[k + 2]; }
      const c3 = 3 / m; cx *= c3; cy *= c3; cz *= c3;
      const A = Math.abs(n[0]), B = Math.abs(n[1]), D = Math.abs(n[2]);
      const ax = A >= B && A >= D ? 0 : B >= D ? 1 : 2;
      let ua, va; if (ax === g) { ua = (g + 1) % 3; va = (g + 2) % 3; } else { va = g; ua = 3 - ax - g; }
      const flag = (f.m ?? mid) + f.c * 64;
      const put = (x, y, z, e) => {
        P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; N[i * 3] = n[0]; N[i * 3 + 1] = n[1]; N[i * 3 + 2] = n[2];
        const w0 = x + ox, w1 = y + oy, w2 = z + oz;
        U[i * 2] = ua === 0 ? w0 : ua === 1 ? w1 : w2; U[i * 2 + 1] = va === 0 ? w0 : va === 1 ? w1 : w2;
        I[i * 4] = e; I[i * 4 + 1] = flag; I[i * 4 + 2] = p.rand; I[i * 4 + 3] = p.slot; i++;
      };
      for (let k = 0; k < m; k += 3) {
        const j = (k + 3) % m, x0 = a[k], y0 = a[k + 1], z0 = a[k + 2], x1 = a[j], y1 = a[j + 1], z1 = a[j + 2];
        const ex = x1 - x0, ey = y1 - y0, ez = z1 - z0, L = Math.hypot(ex, ey, ez) || 1, wx = cx - x0, wy = cy - y0, wz = cz - z0;
        const t = (wx * ex + wy * ey + wz * ez) / (L * L), h = Math.hypot(wx - ex * t, wy - ey * t, wz - ez * t);
        put(x0, y0, z0, 0); put(x1, y1, z1, 0); put(cx, cy, cz, h);
      }
    }
    P.fill(0, i * 3, (al.s + al.n) * 3); for (let k = i; k < al.s + al.n; k++) I[k * 4 + 3] = 0;
    this.ranges.push(al.s, al.n);
    this.surfaces.array.fill(0,p.slot*12,p.slot*12+12);
    this.surfaceDirty.add(p.slot>>6);
    return true;
  }
  _writeXf(p, snap) {
    if(p.body?.gone||p.dead||!p.slot)return;
    const o = p.slot * FL, a = this.xf.array;
    p.worldPos(v); p.worldQuat(q);
    if (snap) { a[o] = v.x; a[o + 1] = v.y; a[o + 2] = v.z; a[o + 4] = q.x; a[o + 5] = q.y; a[o + 6] = q.z; a[o + 7] = q.w; }
    else { a.copyWithin(o, o + 8, o + 11); a.copyWithin(o + 4, o + 12, o + 16); }
    a[o + 8] = v.x; a[o + 9] = v.y; a[o + 10] = v.z; a[o + 12] = q.x; a[o + 13] = q.y; a[o + 14] = q.z; a[o + 15] = q.w;
    a[o + 3] = p.burn; a[o + 11] = p.heat;
    const f=this.fatigue.array,i=p.slot*4;
    // Whole part: how far the piece has dissolved. Fraction: its strain.
    f[i]=Math.min(.98,p.strain*.98)+(p.fade?Math.round(p.fade*63):0);f[i+1]=p.dent||0;
    // Loose geometry, charge and both throw phases share one upload.
    // Low band is an independent countdown so a held beam can still arc.
    const b=p.body,band=b?.held?1:(b&&b.thrown>this.time&&!b.sleep&&!b.frozen&&b.v.lengthSq()>29?2:0);
    f[i+2]=(b?64:0)+band*16+Math.min(12,Math.max(0,(p.chargedUntil||0)-this.time));
    f[i+3]=p.deflect||0;
    this.xfDirty[p.slot >> 6] = 1;
  }
  // Low frequency soot is independent of high frequency cracks. Keep a
  // local copy for each daughter when the fire eventually splits the wood.
  soot(p,at,r) {
    if(!p||p.dead||p.soot?.w>=r)return;
    this.on.remember?.(p);
    const spot=at.clone().sub(p.worldPos(v2)).applyQuaternion(p.worldQuat(q).invert());
    this._soot(p,spot.x,spot.y,spot.z,r);
  }
  _soot(p,x,y,z,r){
    p.soot=new THREE.Vector4(x,y,z,r);
    p.soot.toArray(this.surfaces.array,p.slot*12+8);
    this.surfaceDirty.add(p.slot>>6);
  }
  scar(p,at,dir,amount=.28) {
    if(!p||p.dead)return;
    this.on.remember?.(p);
    const local=new THREE.Vector3().copy(at).sub(p.worldPos(v2)).applyQuaternion(p.worldQuat(q).invert());
    const i=p.slot*12+4,s=this.surfaces.array;
    const depth=Math.min(1,Math.max(0,s[i+3])*.45+amount);
    s[i]=local.x;s[i+1]=local.y;s[i+2]=local.z;s[i+3]=depth;
    this.surfaceDirty.add(p.slot>>6);
    this.stress(p,amount,dir?.x??.1);
  }
  upload() {
    if(this.surfaceDirty.size) {
      if(this.surfaceDirty.size<32) for(const block of this.surfaceDirty)this.surfaces.addUpdateRange(block*768,768);
      else this.surfaces.addUpdateRange(0,this.nextSlot*12);
      this.surfaces.needsUpdate=true;this.surfaceDirty.clear();
    }
    if (this.ranges.length) {
      // Retiring pieces and immediately reusing their space is common.
      // Merge the spans once for all four buffers. A few unchanged vertices
      // are cheaper than four extra writes across a gap on a busy frame.
      const r=this.ranges,order=this.spanOrder,blocks=this.blocks;
      order.length=blocks.length=0;
      let sorted=true;
      for(let i=0;i<r.length;i+=2){
        if(!r[i+1])continue;
        if(i&&r[i]<r[i-2])sorted=false;
        order.push(i);
      }
      if(!sorted)order.sort((a,b)=>r[a]-r[b]);
      const gap=order.length<7?0:order.length<120?64:192;
      let end=-1;
      for(const i of order){
        const start=r[i],stop=start+r[i+1];
        if(end<0||start>end+gap)blocks.push(start,stop);
        else if(stop>end)blocks[blocks.length-1]=stop;
        end=Math.max(stop,end);
      }
      if(blocks.length)for(const at of this.geometryData){
        const k=at.itemSize;
        for(let i=0;i<blocks.length;i+=2)at.addUpdateRange(blocks[i]*k,(blocks[i+1]-blocks[i])*k);
        at.needsUpdate=true;
      }
      r.length=0;
    }
    let any = false;
    for (let i = 0; i < this.xfDirty.length; i++) if (this.xfDirty[i]) {
      let j = i; while (j < this.xfDirty.length && this.xfDirty[j]) this.xfDirty[j++] = 0;
      this.xf.addUpdateRange(i*64*FL,(j-i)*64*FL); this.fatigue.addUpdateRange(i*256,(j-i)*256); any = true; i = j;
    }
    if (any){this.xf.needsUpdate=true;this.fatigue.needsUpdate=true;}
  }

  // ---------- building ----------
  // shells are in the member's own frame; pos/quat place that frame in the world
  add(shells, mat, pos, quat, opt = {}) {
    const m = typeof mat === 'string' ? MAT[mat] : mat;
    const mp = C.massProps(shells), c = mp.c, p = new Piece();
    p.shells = C.shifted(shells, c[0], c[1], c[2]); p.mat = m; p.vol = mp.v; p.mass = mp.v * m.dens*this.density;
    const o = opt.off || [this.rand() * 9, this.rand() * 9, this.rand() * 9];
    p.off = [o[0] + c[0], o[1] + c[1], o[2] + c[2]];
    const b = C.bounds(p.shells), ex = b[3] - b[0], ey = b[4] - b[1], ez = b[5] - b[2];
    p.grain = opt.grain ?? (ey >= ex && ey >= ez ? 1 : ex >= ez ? 0 : 2);
    p.r = Math.hypot(ex, ey, ez) / 2; p.ext = [ex / 2, ey / 2, ez / 2]; p.gen = opt.gen || 0; p.ground = !!opt.ground; p.tag = opt.tag || null; p.born = this.time;
    if (opt.rand !== undefined) p.rand = opt.rand;
    if (opt.vis) p.vis = { ...opt.vis, c:opt.vis.c||c };
    if (shells.length === 1 && shells[0].f.length === 6 && opt.box !== false && opt.isBox) p.box = p.ext;
    p.quat.copy(quat || q.identity()); p.pos.set(c[0], c[1], c[2]).applyQuaternion(p.quat).add(pos);
    if (!this._mesh(p)){this.exhausted=true;return null;}
    if(this.assembling)p.assembly=this.assembling;
    this.pieces.add(p); return p;
  }
  _desc(p) {
    let d;
    const loose=p.body?.pieces.size===1;
    const chip=p.gen&&p.mat.id!==7;
    const light=loose&&p.vol<.137+(chip?.142*(this.heavy||0):0)&&p.r<1.32&&!p.mat.conduct&&!p.tag?.bell;
    const splinter=loose&&p.gen&&!p.slick&&p.r<2.58&&p.vol<(this.bankDistance?.76:this.urban?.586:.34)+1.96*this.heavy&&!p.mat.conduct;
    if(p.jointGap){
      // Cut back the overlapping lips of a freed tile. Two original
      // static tiles interlock at their decorative edges. Their moving
      // hulls meet at the shoulders rather than at the ridge mouldings.
      const pts=C.points(p.shells),R=p.quat,back=q.copy(R).invert();
      for(let i=0;i<pts.length;i+=3){
        v.fromArray(pts,i).applyQuaternion(R);
        v.x*=.907; v.z*=.948;
        v.applyQuaternion(back).toArray(pts,i);
      }
      d=RAPIER.ColliderDesc.convexHull(pts);
    }else if(p.body&&p.tag?.bank&&!splinter&&p.vol>.121){
      // Give neighbouring cells room to shear past each other.
      const v=C.points(p.shells);
      for(let i=0;i<v.length;i++)v[i]*=.934;
      d=RAPIER.ColliderDesc.convexHull(v);
    }else if(splinter||light&&(p.gen||p.mat.id===2||p.mat.id===9)) {
      // Physical proxies fit inside the visible irregular fragment. A glove
      // or a slab still meets the real clipped hull of a large object.
      const [x,y,z]=p.ext,scale=Math.min(.98,Math.cbrt(p.vol/(8*x*y*z+1e-9))*.965);
      d=RAPIER.ColliderDesc.cuboid(Math.max(x*scale,.009),Math.max(y*scale,.009),Math.max(z*scale,.009));
    } else if (p.box) d = RAPIER.ColliderDesc.cuboid(p.ext[0], p.ext[1], p.ext[2]);
    else d = RAPIER.ColliderDesc.convexHull(C.points(p.shells));
    if (!d) d = RAPIER.ColliderDesc.cuboid(Math.max(0.01, p.ext[0]), Math.max(0.01, p.ext[1]), Math.max(0.01, p.ext[2]));
    if (p.slick) d.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
    if(light||splinter||p.jointGap)d.setMass(p.mass);else d.setDensity(p.mat.dens*this.density);
    d.setFriction(p.slick?.061:p.mat.fric).setRestitution(p.mat.rest).setCollisionGroups(light||p.vol<.012?F_SMALL:F_BIG);
    if(p.body)p.body.light=!!light;
    return d;
  }
  setStatic(p) {
    p.body = null;
    const d = this._desc(p).setTranslation(p.pos.x, p.pos.y, p.pos.z).setRotation(p.quat);
    p.col = this.phys.createCollider(d, this.fixed); this.byCol.set(p.col.handle, p);
    this._writeXf(p, true); return p;
  }
  addStatic(shells, mat, pos, quat, opt) { const p = this.add(shells, mat, pos, quat, opt); return p && this.setStatic(p); }
  addDynamic(shells, mat, pos, quat, opt = {}) { const p = this.add(shells, mat, pos, quat, opt); if (p) this.makeBody([p], opt.vel, opt.ang); return p; }

  // free the collider only
  _dropCol(p, wake = true) { if (p.col) { this.byCol.delete(p.col.handle); this.phys.removeCollider(p.col, wake); p.col = null; } }

  // build one rigid body from pieces whose pos/quat are currently world transforms
  makeBody(list, vel, ang, pivotVel) {
    let M = 0; const c = new THREE.Vector3();
    for (const p of list) { M += p.mass; c.addScaledVector(p.pos, p.mass); }
    c.multiplyScalar(1 / M);
    const single = list.length === 1;
    const d = RAPIER.RigidBodyDesc.dynamic().setTranslation(c.x, c.y, c.z).setLinearDamping(0.05).setAngularDamping(single ? 0.6 : 0.2).setCanSleep(true);
    if(single&&list[0].gen&&!list[0].mat.conduct&&!list[0].slick){
      const mineral=list[0].mat.snd==='stone'||list[0].mat.name==='tile';
      if(this.urban||mineral||this.bankDistance)d.setAngularDamping(1.371).setLinearDamping(.176);
    }
    if (single) d.setRotation(list[0].quat);
    const rb = this.phys.createRigidBody(d);
    const b = { rb, pieces: new Set(list), t: c.clone(), q: single ? list[0].quat.clone() : new THREE.Quaternion(), mass: M, frozen: false, sleep: false, born: this.time, held: false, v: new THREE.Vector3(vel?.x || 0, vel?.y || 0, vel?.z || 0), calm: 0 };
    for (const p of list) {
      this._dropCol(p);
      if (single) { p.pos.set(0, 0, 0); p.quat.identity(); } else p.pos.sub(c);
      p.body = b;
      this.on.remember?.(p);
      const cd = this._desc(p); if (!single) cd.setTranslation(p.pos.x, p.pos.y, p.pos.z).setRotation(p.quat);
      if (!single || p.vol > .052 || p.mat.conduct) { cd.setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS); cd.setContactForceEventThreshold(Math.max(M * 14 * 7, p.mat.tough * Math.pow(p.vol, 0.667) * 12)); }
      p.col = this.phys.createCollider(cd, rb); this.byCol.set(p.col.handle, p);
      this._writeXf(p, true);
    }
    if(single) {
      const p=list[0],m=p.mat.id;
      if(m===9||m===13){
        rb.setGravityScale(.34,true);rb.setLinearDamping(1.76);rb.setAngularDamping(1.1);
        b.paper=true;
      }else if(b.light){
        rb.setLinearDamping(.25);rb.setAngularDamping(2.21);
      }
    }
    if (vel) rb.setLinvel(vel, true); if (ang) rb.setAngvel(ang, true);
    if(single&&vel&&(vel.x*vel.x+vel.y*vel.y+vel.z*vel.z>260)&&list[0].r>.08){rb.enableCcd(true);b.ccd=true;}
    this.bodies.add(b); return b;
  }

  // glue touching static pieces together, find structures, learn what each part normally carries
  finalize(tol = 0.05, only = null) {
    this.phys.step(this.events); this.events.drainContactForceEvents(() => {});
    const cell = 2.5, hash = new Map(), box = new Map(), all = only || this.pieces;
    for (const p of all) {
      if (p.body) continue;
      const e = p.ext, m = new THREE.Matrix4().makeRotationFromQuaternion(p.quat).elements;
      const hx = Math.abs(m[0]) * e[0] + Math.abs(m[4]) * e[1] + Math.abs(m[8]) * e[2] + tol, hy = Math.abs(m[1]) * e[0] + Math.abs(m[5]) * e[1] + Math.abs(m[9]) * e[2] + tol, hz = Math.abs(m[2]) * e[0] + Math.abs(m[6]) * e[1] + Math.abs(m[10]) * e[2] + tol;
      const a = [p.pos.x - hx, p.pos.y - hy, p.pos.z - hz, p.pos.x + hx, p.pos.y + hy, p.pos.z + hz]; box.set(p, a);
      const near = new Set();
      for (let i = Math.floor(a[0] / cell); i <= Math.floor(a[3] / cell); i++) for (let j = Math.floor(a[1] / cell); j <= Math.floor(a[4] / cell); j++) for (let k = Math.floor(a[2] / cell); k <= Math.floor(a[5] / cell); k++) {
        const key = i * 73856093 ^ j * 19349663 ^ k * 83492791; let l = hash.get(key); if (!l) hash.set(key, (l = []));
        for (const o of l) near.add(o); l.push(p);
      }
      for (const o of near) {
        const b = box.get(o); if (a[0] > b[3] || a[3] < b[0] || a[1] > b[4] || a[4] < b[1] || a[2] > b[5] || a[5] < b[2]) continue;
        if ((p.tag && p.tag.loose) || (o.tag && o.tag.loose)) continue;
        // A sprig has one authored joint. Two touching canopies still belong
        // to separate trees, and neither can support a nearby building.
        if(p.tag?.branch||o.tag?.branch||p.tag?.stem!==o.tag?.stem)continue;
        // A curtain wall hangs on its own floor. It cannot bridge a
        // missing storey, hold up a pillar or prop an adjoining tower.
        if(p.tag?.skin&&!o.tag?.skin&&!o.tag?.slab||o.tag?.skin&&!p.tag?.skin&&!p.tag?.slab)continue;
        if(p.tag?.skin&&o.tag?.skin&&p.tag.skin!==o.tag.skin)continue;
        if(p.tag?.skin&&o.tag?.slab&&o.tag.level!==p.tag.level)continue;
        if(o.tag?.skin&&p.tag?.slab&&p.tag.level!==o.tag.level)continue;
        const ct = p.col.contactCollider(o.col, tol); if (!ct) continue;
        this.bond(p, o, ct.point1);
      }
    }
    this._anchor(all, box);
    // structures
    const seen = new Set();
    for (const p of all) {
      if (seen.has(p) || p.body) continue;
      const st = { pieces: new Set(), init: true }, stack = [p]; seen.add(p);
      while (stack.length) { const x = stack.pop(); st.pieces.add(x); x.struct = st; for (const b of x.bonds) { const o = b.a === x ? b.b : b.a; if (!seen.has(o)) { seen.add(o); stack.push(o); } } }
      this.structs.add(st); this._solve(st, true);
    }
  }
  // anything built a hair away from its support is tied to the nearest part, so nothing can float
  _anchor(all, box) {
    this.tied = 0; this.unheld = 0;
    for (let round = 0; round < 6; round++) {
      const seen = new Set(), isles = []; let any = false;
      for (const p of all) { if (seen.has(p) || p.body) continue; const c = [p]; let g = false; seen.add(p); for (let i = 0; i < c.length; i++) { if (c[i].ground) g = true; for (const b of c[i].bonds) { const o = b.a === c[i] ? b.b : b.a; if (!seen.has(o)) { seen.add(o); c.push(o); } } } if (!g) isles.push(c); }
      if (!isles.length) return;
      for (const c of isles) {
        const own = new Set(c); let done = false;
        for (const t of [0.12, 0.3, 0.7]) { for (const p of c) { const a = box.get(p); let n = 0; for (const o of all) { if (own.has(o) || o.body || o.tag?.loose || o.tag?.branch || p.tag?.stem!==o.tag?.stem) continue; const b = box.get(o); if (!b || a[0] - t > b[3] || a[3] + t < b[0] || a[1] - t > b[4] || a[4] + t < b[1] || a[2] - t > b[5] || a[5] + t < b[2]) continue; const k = p.col.contactCollider(o.col, t); if (k) { this.bond(p, o, k.point1); done = true; if (++n > 2) break; } } } if (done) break; }
        if (done) { this.tied++; any = true; } else if (round === 5 || !any) { let low = c[0]; for (const p of c) if (p.pos.y < low.pos.y) low = p; low.ground = true; this.unheld++;low.unheld=true; }
      }
    }
  }
  bond(a, b, wp) {
    const inv = (p) => v.copy(wp).sub(p.worldPos(v2)).applyQuaternion(p.worldQuat(q).invert()).toArray();
    const x = { a, b, pa: inv(a), pb: inv(b) }; a.bonds.add(x); b.bonds.add(x); return x;
  }
  unbond(x) { x.a.bonds.delete(x); x.b.bonds.delete(x); }

  // Support + load solver for one standing structure
  _solve(st, init = false) {
    const buckets = [[]]; for (const p of st.pieces) { p.d = 1e9; p.load = p.mass; if (p.ground) { p.d = 0; buckets[0].push(p); } }
    const order = [];
    for (let d = 0; d < buckets.length; d++) {
      const l = buckets[d]; if (!l) continue;
      for (let i = 0; i < l.length; i++) {
        const p = l[i]; if (p.d !== d || p._v === st) continue; p._v = st; order.push(p);
        for (const b of p.bonds) {
          const o = b.a === p ? b.b : b.a; if (o.struct !== st) continue;
          // A hanging bridge or service riser may hang from a tower.
        // Neither can suspend its supporting tower over a broken foundation.
        if(o.tag?.tower&&(p.tag?.tower!==o.tag.tower||p.tag?.service&&!o.tag?.service))continue;
        const up = o.pos.y - p.pos.y, c = up > 0.12 ? 1 : up > -0.12 ? 3 : 4, nd = d + c;
          if (nd < o.d) { o.d = nd; (buckets[nd] || (buckets[nd] = [])).push(o); }
        }
      }
    }
    for (const p of st.pieces) p._v = null;
    const over = [];
    for (let i = order.length - 1; i >= 0; i--) {
      const p = order[i];
      if (init) p.cap = Math.max(p.load*(p.tag?.pier?1.44:p.tag?.slab?1.65:p.tag?.skin?1.31:p.mat.safety),p.mass*(p.tag?.pier?2.47:p.tag?.slab?2.77:4)+.05); else if (p.load > p.cap*this.strength && !p.ground) over.push(p);
      if (p.d === 0) continue;
      let sum = 0; for (const b of p.bonds) { const o = b.a === p ? b.b : b.a; if (o.d < p.d && o.struct === st) sum += 1 / ((p.d - o.d) * (p.d - o.d)); }
      if (sum) for (const b of p.bonds) { const o = b.a === p ? b.b : b.a; if (o.d < p.d && o.struct === st) { const dd = p.d - o.d; o.load += p.load / (dd * dd) / sum * (dd > 3 ? 1.9 : dd > 2 ? 1.35 : 1); } }
    }
    const lost = []; for (const p of st.pieces) if (p.d >= 1e9) lost.push(p);
    return { over, lost };
  }
  stress(p,amount,side=0) {
    if(!p||p.dead)return;
    p.strain=Math.min(1.22,p.strain+Math.max(0,amount));
    const k=p.mat.id;
    if(k===8)p.dent=Math.min(1,(p.dent||0)+amount*.76);
    if(k===0||k===1||k===7||k===8||k===11||k===9){
      const bend=k===7?.26:k===9?.37:k===8?.085:.045;
      p.deflect=THREE.MathUtils.clamp((p.deflect||0)+side*bend,-bend,bend);
      this.memory.add(p);
    }
    if(!p.body||p.body.frozen||p.body.sleep)this._writeXf(p,true);
  }
  _relax(){
    for(const p of this.memory){
      if(p.dead){this.memory.delete(p);continue}
      if(p.chargeAt&&this.time>=p.chargedUntil)p.chargeAt=null;
      if(p.deflect)p.deflect*=p.mat.conduct?.986:.912;
      if(Math.abs(p.deflect||0)<.001&&!(p.chargedUntil>this.time)){
        p.deflect=0;this.memory.delete(p);
      }
      if(!p.body||p.body.frozen||p.body.sleep)this._writeXf(p,true);
    }
  }
  _solveDirty() {
    for (const st of this.dirty) {
      if (!st.pieces.size) { this.dirty.delete(st); this.structs.delete(st); continue; }
      const { over, lost } = this._solve(st);
      let busy = false;
      if (lost.length) this._detach(lost);
      // overloaded parts creak, then snap one after another
      over.sort((a, b) => b.load / b.cap - a.load / a.cap);
      let n = 0;
      for (const p of over) {
        if (p.dead || p.body) continue; busy = true;
        const k=p.load/(p.cap*this.strength);
        this.stress(p,Math.min(.34,(k-1)*.205+.033)*(.73+this.rand()*.54),p.rand-.5);
        if (p.strain > 1 && n < 7) { n++; this.on.snap?.(p); this.breakPiece(p, p.worldPos(new THREE.Vector3()), p.r * 2, 1.2, null, 0.6); }
        else if (n === 0 && this.rand() < 0.02) this.on.creak?.(p);
      }
      if (!busy && !lost.length) this.dirty.delete(st);
    }
  }
  _detach(list) {
    const set = new Set(list), out = [];
    for (const p of list) {
      if (!set.has(p)) continue;
      const comp = [], stack = [p]; set.delete(p);
      while (stack.length) {
        const x = stack.shift(); comp.push(x);
        if (comp.length >= 3200) { for (const s of stack) set.add(s); stack.length = 0; break; }
        for (const b of x.bonds) { const o = b.a === x ? b.b : b.a; if (set.has(o)) { set.delete(o); stack.push(o); } }
      }
      out.push(comp);
    }
    for (const comp of out) {
      const inC = new Set(comp);
      for (const p of comp) { p.struct?.pieces.delete(p); p.struct = null; for (const b of [...p.bonds]) if (!inC.has(b.a === p ? b.b : b.a)) this.unbond(b); }
      const sl = this.time < (this.slideT || 0) && comp.some((p) => p.slick) ? this.slide : undefined, b = this.makeBody(comp, sl);
      freeCap(this,b,comp);
      if (comp[0].mat.name === 'bamboo') { const a = sl && Math.hypot(sl.x, sl.z) > 0.2 ? Math.atan2(sl.z, sl.x) + (this.rand() - 0.5) * 1.3 : this.rand() * 6.283; b.rb.setAngvel({ x: Math.sin(a) * 0.75, y: 0, z: -Math.cos(a) * 0.75 }, true); }  this.on.fall?.(b);
    }
  }

  // ---------- breaking ----------
  _remove(p, replacing=false) {
    if (p.dead) return;this.on.remember?.(p,true);p.dead = true; this.pieces.delete(p); this.burning.delete(p);
    for (const b of [...p.bonds]) this.unbond(b);
    if (p.struct) { p.struct.pieces.delete(p); this.dirty.add(p.struct); }
    const b = p.body; this._dropCol(p);if(!replacing)this.on.remove?.(p);this._release(p);
    this.hot.delete(p);this.memory.delete(p);if(p.pending){this.delayed.delete(p.pending);p.pending=null;}
    if (b) { b.pieces.delete(p);b.mass=Math.max(0,b.mass-p.mass); if (!b.pieces.size) { this.phys.removeRigidBody(b.rb); this.bodies.delete(b); b.dead = true; } else this._splitLater(b); }
  }
  _splitLater(b) { if (b.pieces.size) (this._split || (this._split = new Set())).add(b); }

  // replace a piece with new ones made from local-space shell groups
  _replace(p, groups, { keep = null, vel = null, spin = 0, gap = 0, sever = null } = {}) {
    const wp = p.worldPos(new THREE.Vector3()), wq = p.worldQuat(new THREE.Quaternion()), body = p.body, st = p.struct, kids = [];
    const lv = body ? body.rb.linvel() : { x: 0, y: 0, z: 0 }, av = body ? body.rb.angvel() : { x: 0, y: 0, z: 0 }, bt = body ? body.t : wp;
    const bonds = [...p.bonds].map((b) => ({ o: b.a === p ? b.b : b.a, me: b.a === p ? b.pa : b.pb, ot: b.a === p ? b.pb : b.pa }));
    const ground = p.ground, multi = body && body.pieces.size > 1;
    let cutSkin=cutCarving(p,groups,sever);
    // Reserve an entire replacement atomically. At the mesh limit we
    // can still fracture the collision hull, or release a solid piece.
    const slots=MAX_SLOTS-this.nextSlot+this.freeSlots.length+1;
    const size=()=>groups.reduce((n,g,i)=>n+this._size(this._count(g,cutSkin?.[i])),0);
    if(size()>p.alloc.n+this.maxVerts-this.high||slots<groups.length){
      const room=p.alloc.n+this.available();
      if(size()>room)cutSkin=null;
      if(slots<groups.length||size()>room){
        if(!p.body)this._loosen(p);
        this.on.chips?.(p,6,1);
        return [];
      }
    }
    this._remove(p,true);
    for (const [index,g] of groups.entries()) {
      const k = this.add(g, p.mat, wp, wq, { vis:cutSkin?.[index], gen: p.gen + 1, off: [p.off[0], p.off[1], p.off[2]], grain: p.grain, rand: p.rand, tag: p.tag });
      if (!k) continue;
      k.objectId=p.objectId;k.parentId=p.parentId;k.stroke=p.stroke;k.wave=p.wave;k.dent=p.dent;k.strain=p.strain*.36;
      k.chargedUntil=p.chargedUntil;if(k.chargedUntil>this.time)this.memory.add(k);
      k.lc = new THREE.Vector3().copy(k.pos).sub(wp).applyQuaternion(q.copy(wq).invert());
      k.off = [p.off[0] + k.lc.x, p.off[1] + k.lc.y, p.off[2] + k.lc.z];
      if(p.soot){
        const {x,y,z,w}=p.soot;
        this._soot(k,x-k.lc.x,y-k.lc.y,z-k.lc.z,w);
      }
      k.burn = p.burn; k.heat = p.heat; k.fuel = p.fuel; k.cap = p.cap * Math.pow(k.vol / p.vol, 0.5); kids.push(k);
      if (p.burning) this.ignite(k, 0);
      if(sever)k.slick=true;
      if(!p.burning&&(sever||this.bankDistance&&p.mat.name==='obsidian')){
        k.heat=sever?1:.753;this.hot.add(k);
      }else if(!p.burning&&k.heat>0)this.hot.add(k);
    }
    this.on.replaced?.(p, kids);
    if (!kids.length) return kids;
    // hand the old bonds to whichever part now holds that spot
    for (const b of bonds) {
      if (b.o.dead) continue; let best = null, bd = 1e9;
      for (const k of kids) {
        let d; if (sever) { const s = sever(b.me); if (Math.sign(s) !== Math.sign(sever(k.lc.toArray())) && Math.abs(s) > 0.01) continue; d = k.lc.distanceTo(v.fromArray(b.me)) - k.r * 0.6; }
        else d = k.lc.distanceTo(v.fromArray(b.me)) - k.r * 0.6;
        if (d < bd) { bd = d; best = k; }
      }
      if (!best || (keep && !keep(best))) continue;
      const inv = v.fromArray(b.me).sub(best.lc).toArray(), x = { a: best, b: b.o, pa: inv, pb: b.ot }; best.bonds.add(x); b.o.bonds.add(x);
    }
    const loose = [];
    const stay = kids.filter((k) => (keep ? keep(k) : true) && (k.bonds.size || (ground && k.pos.y <= wp.y)));
    if (keep) for (let i = 0; i < stay.length; i++) for (let j = 0; j < i; j++) if (stay[i].pos.distanceTo(stay[j].pos) < (stay[i].r + stay[j].r) * 0.8) this.bond(stay[i], stay[j], v3.copy(stay[i].pos).add(stay[j].pos).multiplyScalar(0.5).clone());
    for (const k of kids) {
      if (!body && stay.includes(k)) {
        if (ground && (k.pos.y <= wp.y + 0.02 || p.ext[1] < 0.3)) k.ground = true;
        k.struct = st; st?.pieces.add(k); this.setStatic(k); if (st) this.dirty.add(st);
      } else if (multi && stay.includes(k)) loose.push(k), (k._stay = true);
      else loose.push(k);
    }
    if(!body&&p.tag?.pier&&p.gen===0&&p.mat.id===5)this.on.spall?.(p,kids,st);
    for (const k of loose) {
      const r = v.copy(k.pos).sub(bt), V = { x: lv.x + av.y * r.z - av.z * r.y, y: lv.y + av.z * r.x - av.x * r.z, z: lv.z + av.x * r.y - av.y * r.x };
      if (k._stay && !body.dead) { // rejoin the falling section
        k.pos.sub(body.t).applyQuaternion(q.copy(body.q).invert()); k.quat.premultiply(q); k.body = body; body.pieces.add(k);body.mass+=k.mass;
        const cd = this._desc(k).setTranslation(k.pos.x, k.pos.y, k.pos.z).setRotation(k.quat); cd.setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS); cd.setContactForceEventThreshold(body.mass * 14 * 7);
        k.col = this.phys.createCollider(cd, body.rb); this.byCol.set(k.col.handle, k); this._writeXf(k, true); k._stay = false; this._splitLater(body); continue;
      }
      for (const b of [...k.bonds]) this.unbond(b);
      if (vel) { const e = vel(k); V.x += e.x; V.y += e.y; V.z += e.z; }
      const s = spin; this.makeBody([k], V, { x: av.x + (this.rand() - 0.5) * s, y: av.y + (this.rand() - 0.5) * s, z: av.z + (this.rand() - 0.5) * s });
    }
    return kids;
  }

  // shatter one piece around a point. reach: parts farther than this stay attached
  breakPiece(p, point, reach = 1, power = 1, dir = null, energy = 1) {
    if (p.dead || p.mat.cells === 0) return [];
    if(p.pending){this.delayed.delete(p.pending);p.pending=null;}
    if(p.mat.conduct&&((p.dent||0)<.73&&power<3.6*this.strength||p.tag?.bell&&power<4.5*this.strength)){
      this.scar(p,point,dir,Math.min(.7,.11+power*.23/this.strength));
      this.on.impact?.(p,point,power);
      if((p.tag?.bell||p.bonds.size<=1)&&power>1.34){
        if(!p.body)this._loosen(p);
        if(dir)this._kick(p,dir,power*.56);
      }
      return [p];
    }
    this.stats.broken++;
    const m = p.mat; this.on.break?.(p, point, power);
    if (p.vol < m.minV * 2 || p.gen > 4) {
      if (p.vol < m.minV) { this.on.chips?.(p, 5, power); this._remove(p); return []; }
      if (!p.body) { this._loosen(p); }
      if (p.body && dir) this._kick(p, dir, power);
      return [p];
    }
    const wp = p.worldPos(new THREE.Vector3()), wqi = p.worldQuat(new THREE.Quaternion()).invert();
    const lp = v.copy(point).sub(wp).applyQuaternion(wqi).clone();
    const b = C.bounds(p.shells);
    let groups = [];
    // loose assemblies (rows of roof tiles, bundles) come apart first
    if (m.id===7 && p.tag?.stem && !p.tag.branch && !p.gen) {
      // Split through both the node and the internode. Slightly twisted
      // long fibres keep the natural taper when they hit the ground.
      const r=Math.max(.013,Math.min(p.ext[0],p.ext[2])*.685);
      const n=Math.max(2,Math.min(6,Math.round((2.36+this.rand()*1.92)*this.fracture)));
      const a=this.rand()*6.283,seed=[];
      for(let i=0;i<n;i++){
        const t=a+i*6.283/n+(this.rand()-.5)*.48;
        seed.push([Math.cos(t)*r,(this.rand()-.5)*p.ext[1],Math.sin(t)*r]);
      }
      groups=C.voronoi(p.shells,seed,[1,.042,1]);
      if(groups.length<2)groups=p.shells.map(s=>[s]);
    }else if (p.shells.length > 1) {
      const single = []; for (const s of p.shells) single.push([s]);
      if (p.mat.name === 'tile' && p.gen < 2 && single.length > 3) {
        const b2 = b, n = this.bodies.size > this.maxDyn ? 2 : 3 + (this.rand() * 2 | 0), sd = [];
        for (let i = 0; i < n; i++) sd.push([b2[0] + this.rand() * (b2[3] - b2[0]), b2[1] + this.rand() * (b2[4] - b2[1]), 0]);
        groups = C.voronoi(p.shells, sd); if (groups.length < 2) groups = single;
      } else groups = single;
    } else {
      const big = Math.min(1.7, 0.7 + Math.cbrt(p.vol) * 0.5), load = this.bodies.size / this.maxDyn;
      let n = Math.round(m.cells * this.fracture * big * Math.min(1.5, 0.6 + power * 0.35) * (1.15 - Math.min(0.75, load)));
      // A collision spends part of its energy in the first fracture.
      // Shattering on every bounce makes concrete behave like popcorn.
      if(energy===.8&&p.body&&(p.gen||this.heavy>.07)){
        n=Math.min(n,Math.ceil((this.heavy>.28?1.84:2.87)*this.fracture));
      }
      // A handful of readable blocks tells the story better than gravel.
      n = Math.max(2, Math.min(p.gen ? 5 : 9, p.gen ? Math.ceil(n * .72) : n, Math.floor(p.vol / m.minV)));
      // Masonry parts along courses. The first break throws full
      // stones. Return impacts shed surface chips before a second split.
      if(m.id===6&&this.bankDistance){
        // A vitreous core shears into a handful of long flakes. The thin
        // splinters still fly as sparks. Repeated impacts split the core.
        const planes=p.gen||energy===.8?2:p.vol<.65?3:p.vol<3.7?4:5;
        n=Math.min(n,Math.max(2,Math.ceil(planes*this.fracture)));
      }
      if(m.id===5||m.id===3||m.id===10){
        const joints=p.tag?.tread||m.id===10?3:p.vol>6?5:4;
        n=Math.min(n,Math.max(2,Math.ceil(joints*this.fracture*(energy===.8||p.gen?.57:1))));
      }
      const seeds = [], ex = b[3] - b[0], ey = b[4] - b[1], ez = b[5] - b[2];
      for (let i = 0; i < n; i++) {
        const near = this.rand() < 0.6, f = near ? 0.22 + this.rand() * 0.3 : 1;
        const s = [b[0] + this.rand() * ex, b[1] + this.rand() * ey, b[2] + this.rand() * ez];
        if (near) { s[0] = THREE.MathUtils.clamp(THREE.MathUtils.lerp(lp.x, s[0], f), b[0], b[3]); s[1] = THREE.MathUtils.clamp(THREE.MathUtils.lerp(lp.y, s[1], f), b[1], b[4]); s[2] = THREE.MathUtils.clamp(THREE.MathUtils.lerp(lp.z, s[2], f), b[2], b[5]); }
        seeds.push(s);
      }
      const an = [1, 1, 1]; if (m.grain) an[p.grain]=m.grain+this.rand()*(m.id===7?.04:.117);
      if(m.id===6){an[p.grain]=.21+this.rand()*.19;an[(p.grain+1)%3]=1.57;}
      if(m.id===9)an[p.grain]=.23;
      if(p.tag?.pier)an[1]=.72;
      if(p.tag?.slab)an[1]=.068;
      if(p.tag?.skin)an[p.ext.indexOf(Math.min(...p.ext))]=.097;
      if(m.id===2)an[p.ext.indexOf(Math.min(...p.ext))]=.05;
      groups = C.voronoi(p.shells, seeds, an);
      if (groups.length < 2) { if (!p.body) this._loosen(p); return [p]; }
    }
    const chipped = []; const minV=m.minV*((m.id===5||m.id===10||m.id===3)?1.8:1)*(1.9+Math.max(0,this.bodies.size/this.maxDyn-.24)*9.5)/Math.min(1.57,this.fracture);
    groups = groups.filter((g) => { const mp = C.massProps(g); if (mp.v < minV) { chipped.push(mp.c); return false; } return true; });
    if (chipped.length) this.on.chipsAt?.(p, chipped, power);
    if (!groups.length) { this._remove(p); return []; }
    const pc = point.clone();
    return this._replace(p, groups, {
      keep: reach >= p.r * 2 ? () => false : (k) => k.pos.distanceTo(pc) - k.r * 0.5 > reach,
      vel: (k) => {
        const o = v2.copy(k.pos).sub(pc); const L = o.length() + 0.25; o.multiplyScalar((power * energy * 2.2) / (L + 0.35));
        if (dir) o.addScaledVector(dir, power * (0.55 + this.rand() * 0.6)); return o;
      }, spin: (m.id===9?8.4:m.id===5||m.id===3?3.2:5)*power/Math.sqrt(this.density),
    });
  }
  // free a standing piece without breaking it
  _loosen(p) {
    if (p.body || p.dead) return; for (const b of [...p.bonds]) { const o = b.a === p ? b.b : b.a; this.unbond(b); if (o.struct) this.dirty.add(o.struct); }
    if (p.struct) { p.struct.pieces.delete(p); this.dirty.add(p.struct); p.struct = null; }
    p.ground = false; this.makeBody([p]);
  }
  _kick(p, dir, power) { const b = p.body; if (!b || b.held) return; this.thaw(b); b.shove=this.time+.12; const k = b.mass * power / Math.sqrt(1+.22*Math.max(0,b.mass-.18)); b.rb.applyImpulse({ x: dir.x * k, y: dir.y * k, z: dir.z * k }, true); }
  thaw(b) { if (b.frozen) { b.frozen = false; b.sp=0; b.rb.setBodyType(RAPIER.RigidBodyType.Dynamic, true); b.sleep = false; } }

  // cut one piece with a world-space plane (n, d). Returns the parts.
  cut(p, n, d, push = 0.6, slide = null) {
    if (p.dead) return null;
    const wp = p.worldPos(new THREE.Vector3()), wqi = p.worldQuat(new THREE.Quaternion()).invert();
    const ln = v.copy(n).applyQuaternion(wqi).clone(), ld = d - n.dot(wp);
    if (Math.abs(ld) > p.r) return null;
    const A = [], B = [];
    for (const s of p.shells) { const [a, b] = C.slice(s, ln.x, ln.y, ln.z, ld); if (a) A.push(a); if (b) B.push(b); }
    if (!A.length || !B.length) return null;
    const va = C.massProps(A).v, vb = C.massProps(B).v; if (Math.min(va, vb) < p.mat.minV * 0.25) return null;
    this.stats.broken++; this.on.cut?.(p, wp);
    const side = (a) => a[0] * ln.x + a[1] * ln.y + a[2] * ln.z - ld;
    const pieces=this._replace(p, [A, B], {
      sever: side, spin: 0.6,
      vel: (k) => { const s = side(k.lc.toArray()) > 0 ? 1 : -1; const o = v2.copy(n).multiplyScalar(s * push); if (slide && s * n.y > 0) o.add(slide); return o; },
    });
    for(const part of pieces) {
      const i=part.slot*12,s=this.surfaces.array;
      s[i]=ln.x;s[i+1]=ln.y;s[i+2]=ln.z;s[i+3]=ld-ln.dot(part.lc);
      this.surfaceDirty.add(part.slot>>6);
    }
    return pieces.length?pieces:null;
  }

  // ---------- queries ----------
  within(point, radius, cb) {
    const ball = new RAPIER.Ball(radius), found = [];
    this.phys.intersectionsWithShape(point, { x: 0, y: 0, z: 0, w: 1 }, ball, (c) => { const p = this.byCol.get(c.handle); if (p&&!p.body?.gone) found.push(p); return true; });
    for (const p of found) if (!p.dead) cb(p);
    return found.length;
  }
  ray(o, dir, max = 200, filter = null) {
    const h = this.phys.castRayAndGetNormal(new RAPIER.Ray(o, dir), max, true, undefined, undefined, undefined, this.playerBody, filter || undefined);
    if (!h) return null; const t = h.timeOfImpact ?? h.toi;
    return { t, point: new THREE.Vector3(o.x + dir.x * t, o.y + dir.y * t, o.z + dir.z * t), normal: new THREE.Vector3(h.normal.x, h.normal.y, h.normal.z), piece: this.byCol.get(h.collider.handle) || null };
  }

  // Localised cracks travel out over a few physics steps. Freshly cut
  // material or a second impact can shorten that interval.
  damage(p,point,reach,power,dir,e=1) {
    if(p.dead)return;
    if(p.pending){
      p.pending.until-=.032;
      if(power>p.pending.power)Object.assign(p.pending,{power,dir:dir?.clone()||null,point:point.clone(),reach,e});
      return;
    }
    const task={p,point:point.clone(),reach,power,dir:dir?.clone()||null,e};
    const stone=p.mat.id===3||p.mat.id===5||p.mat.id===10;
    const brittle=p.mat.id===6||p.mat.id===2;
    const delay=p.tag?.skin?.059:p.tag?.pier?.263:p.tag?.slab?.152:stone?.195:p.mat.id===8?.136:p.mat.id===7?.097:p.mat.id===4?.087:.121;
    const cp=p.worldPos(new THREE.Vector3()),dr=task.point.clone().sub(cp);
    if(dr.length()>p.r)dr.setLength(p.r);
    this.scar(p,dr.add(cp),dir,Math.min(.48,.14+power*.124));
    if(brittle||p.vol<.038||p.gen>1||p.body?.pieces.size===1||p.strain>=1||p.mat.id===9){
      this.queue.push(task);p.pending=task;return;
    }
    task.t=this.time;
    task.duration=delay*(.62+.56*p.rand)*Math.min(1.1,1.2/(.73+power*.277));
    task.until=this.time+task.duration;
    task.local=task.point.clone().sub(cp).applyQuaternion(p.worldQuat(q).invert());
    p.pending=task;this.delayed.add(task);
    if(stone&&p.vol>.724||p.mat.burn>.61&&p.vol>.28)this.on.creak?.(p);
    if(p.struct&&p.cap>0){p.cap*=.716;this.dirty.add(p.struct);}
  }
  _failure(){
    for(const j of this.delayed){
      const p=j.p;
      if(p.dead){this.delayed.delete(j);continue;}
      this.stress(p,(p.mat.conduct?.063:.45)*DT/j.duration,(j.dir?.x||p.rand-.5)*.226);
      if(j.until>this.time&&p.strain<1)continue;
      if(p.body)j.point.copy(j.local).applyQuaternion(p.worldQuat(q)).add(p.worldPos(v));
      if(p.vol>.42&&this.rand()<.4)this.on.snap?.(p);
      this.queue.push(j);this.delayed.delete(j);
    }
  }
  // ---------- forces ----------
  explode(point, radius, power, { lift = 0.35, breakScale = 1, dir = null, skip = null } = {}) {
    const todo = [], pt = new THREE.Vector3().copy(point);
    this.on.force?.(pt,radius,power*.55);
    this.within(pt, radius, (p) => todo.push(p));
    let n = 0;
    todo.sort((a, b) => a.worldPos(v).distanceToSquared(pt) - b.worldPos(v2).distanceToSquared(pt));
    for (const p of todo) {
      if (p.dead || p.body?.held || (skip && p.mat.name === skip)) continue;
      const c = p.worldPos(new THREE.Vector3()), dist = Math.max(0, c.distanceTo(pt) - p.r * 0.55); if (dist > radius) continue;
      const f = Math.pow(1 - dist / radius, 0.8), out = c.sub(pt); out.y += lift * radius * 0.3; out.normalize(); if (dir) out.lerp(dir, 0.5).normalize();
      const dmg = power * f * breakScale*(p.tag?.skin?1.87:p.tag?.pier?.68:p.tag?.slab?.83:1)/(p.mat.tough*this.strength);
      if (dmg > 0.55 && n < 46) { n++; this.damage(p,pt,radius*.75,Math.min(3.4,.6+power*f*.16),out); }
      else if (p.body) { this.thaw(p.body); p.body.free = this.time + 1.2; if (p.body.pieces.size > 1) p.body.rb.applyImpulseAtPoint({ x: out.x * power * f * p.mass, y: out.y * power * f * p.mass, z: out.z * power * f * p.mass }, p.worldPos(v), true); else this._kick(p, out, power * f * 0.9); }
      else if (dmg > 0.3) { this._loosen(p); this._kick(p, out, power * f * 0.7); }
      else if (p.struct) { this.stress(p,dmg,out.x); }
    }
    return todo.length;
  }
  ignite(p, heat = 0.2) { if (p.dead || !p.mat.burn || p.fuel <= 0) return false; p.heat = Math.max(p.heat, heat); if (!p.burning) {this.on.remember?.(p);p.burning = true; this.burning.add(p); this.on.ignite?.(p); } return true; }
  _fire(dt) {
    const spread = [];
    for (const p of this.burning) {
      if (p.dead) { this.burning.delete(p); continue; }
      const m = p.mat; p.heat = Math.min(1, p.heat + dt * 0.7); p.fuel -= dt * 0.075 * (0.4 + p.heat) * Math.min(3, m.burn) / Math.min(2.2, 0.5 + p.r); p.burn = Math.min(1, p.burn + dt * 0.16 * p.heat);
      if (this.rand() < dt * 2.4 * p.heat) spread.push(p);
      p.cap *= 1 - dt * 0.12 * p.heat; if (p.struct && this.rand() < dt) this.dirty.add(p.struct);
      if (p.fuel <= 0) {
        p.burning = false; this.burning.delete(p); p.heat = 0; p.burn = 1;
        if (p.body && p.vol < 0.02) { this.on.chips?.(p, 6, 0.3); this._remove(p); continue; }
        this.queue.push({ p, point: p.worldPos(new THREE.Vector3()), reach: 99, power: 0.35, dir: null, e: 0.5 });
      }
      if (!p.body || p.body.sleep || p.body.frozen) this._writeXf(p, true);
    }
    for (const p of spread) {
      const c = p.worldPos(new THREE.Vector3()); c.y += 0.35; let n = 0;
      this.within(c, 0.75 + p.r * 0.45, (o) => { if (n > 2 || o === p || o.burning || !o.mat.burn || o.fuel <= 0) return; if (this.rand() < 0.4 * o.mat.burn) { o.heat += 0.22; if (o.heat > 0.2) { this.ignite(o); n++; } } });
    }
  }

  // ---------- simulation ----------
  step() {
    this.time += DT;
    if(this.shears.size||this.slippery.size)sliding(this);
    if(this.memory.size)this._relax();
    for (const f of this.fields) f(DT);
    for(const r of this.risers) {
      if(!r.thrust||r.p.dead||r.p.body)continue;
      // The contact tip and the drawn spike follow the same path.
      const old=r.p.pos.y;
      const a=Math.min(1,(r.t+DT)/r.T);
      const ease=a*(1.63-a*.63);
      r.p.pos.y=r.to-r.H*(1-ease);
      r.p.col.setTranslationWrtParent(r.p.pos);
      this._writeXf(r.p,false);
      r.thrust(r.p,r.p.pos.y-old,a);
    }
    // under heavy load the solver gets lighter and rubble settles sooner; nothing disappears
    const act=this.stats.active|0;this.heavy=Math.min(1,Math.max(0,(act-222)/487));
    // Budget for the actual number of collision shapes. A few connected
    // roofs can add a hundred contacts while counting as only six bodies.
    const cost=act+(this.stats.links||0)*1.65;
    this.phys.numSolverIterations=cost>327?2:cost>194?3:4;
    this.phys.step(this.events);
    // hard landings: the falling part and whatever it lands on both take damage
    const hits = this._hits; hits.length = 0;
    this.events.drainContactForceEvents((e) => {
      const a = this.byCol.get(e.collider1()), b = this.byCol.get(e.collider2()); const J = e.totalForceMagnitude() * DT;
      const va = a?.body?.v, vb = b?.body?.v, s = Math.hypot((va?.x || 0) - (vb?.x || 0), (va?.y || 0) - (vb?.y || 0), (va?.z || 0) - (vb?.z || 0));
      if(s>=2.2 && (e.collider1()===this.playerCollider||e.collider2()===this.playerCollider)){
        const p=a||b;if(p?.body&&p.body.v?.y<-.65&&!p.body.held)this.on.debris?.(p,J,s);
      }
      if (s < 2.2) return; const f = Math.min(1, (s - 1.6) / 3.5);
      if (a) hits.push(a, b, J * f, s); if (b) hits.push(b, a, J * f, s);
    });
    if (hits.length) this._impacts(hits);
    if(this.delayed.size)this._failure();
    this._work();
    if ((this.tick = (this.tick | 0) + 1) % 5 === 0) this._solveDirty();
    if (this.burning.size) this._fire(DT);
    if(this.fades.size)this._dissolve();
    if(this.tick%4===0&&this.bodies.size)this._settle(DT*4);
    if (this._split && this._split.size) { let n = 0; for (const b of this._split) { this._split.delete(b); if (!b.dead) this._splitBody(b); if (++n > 24) break; } }
    if (this.hot.size) for (const p of this.hot) { let rate=.95;
      if(!p.dead&&this.bankDistance&&p.mat.name==='obsidian'){
        const at=p.worldPos(v),dist=Math.max(0,this.bankDistance(at.x,at.z))+.71*Math.max(0,at.y+.4);
        rate=.157+Math.min(1,dist*.064)*.657;
      }
      p.heat -= DT * rate; if (p.dead || p.burning || p.heat <= 0) { this.hot.delete(p); if (!p.burning) p.heat = 0; if (p.dead) continue; } if (!p.body || p.body.sleep || p.body.frozen) this._writeXf(p, true); }
    this._sync();
    for (const r of this.risers) {
      r.t+=DT;
      if(r.p.dead||r.p.body){r.t=99;continue}
      if(r.thrust){if(r.t>=r.T){this._writeXf(r.p,true);r.t=99}continue}
      const k = Math.min(1, r.t / r.T), e = 1 - Math.pow(1 - k, 3), over = k < 1 ? 0 : Math.sin(Math.min(1, (r.t - r.T) / 0.12) * Math.PI) * (r.ov ?? 0.1); if (r.p.dead) { r.t = 99; continue; } this._writeXf(r.p, false); const o = r.p.slot * FL, a = this.xf.array; a[o + 9] += -r.H * (1 - e) + over; if (r.t === DT) a[o + 1] = a[o + 9]; }
    this.risers = this.risers.filter((r) => r.t < r.T + 0.14);
  }
  nudge(p, d) { if (p.dead || p.body || this.risers.some((r) => r.p === p)) return; this.risers.push({ p, H: d, T: 0.2, t: 0, ov: d * 0.12 }); }
  rise(p,H,T,thrust=null) {
    if(!p||p.dead||p.body)return;
    this.risers.push({p,H,T,t:0,thrust,to:p.pos.y});
    if(thrust){
      p.pos.y-=H;p.col.setTranslation(p.pos);p.col.setTranslationWrtParent(p.pos);
      this._writeXf(p,true);
    }else{
      const o=p.slot*FL;this.xf.array[o+1]-=H;this.xf.array[o+9]-=H;
    }
  }
  _impacts(h) {
    const L = []; for (let i = 0; i < h.length; i += 4) {
      const p = h[i], o = h[i + 1], J = h[i + 2]; if (!p || p.dead || this.time - p.born < 0.16 || (p.body && p.body.held)) continue;
      const A = p.mat.tough*this.strength * Math.pow(p.vol, 0.667) * 0.95 + 0.02, k = Math.min(J / A, h[i + 3] * h[i + 3] * 0.09) * (this.brittle ?? 1) * (this.bodies.size > this.maxDyn * 1.5 && p.gen > 0 ? 0.4 : 1);
      if (k > 0.5) L.push([k, p, o]);
    }
    L.sort((a, b) => b[0] - a[0]);
    let n = 0; const per = new Map(); for (const [k, p, o] of L) {
      if (p.dead) continue; if (n++ > 21 - this.heavy * 14) break; if (this.heavy > 0.5 && p.gen > 0 && k < 1 + this.heavy * 3) continue;
      if (p.body && p.body.pieces.size > 40) { const c = per.get(p.body) || 0; if (c > 9) continue; per.set(p.body, c + 1); }
      const at = p.worldPos(new THREE.Vector3());
      if (o && !o.dead) { v.copy(o.worldPos(v2)).sub(at); at.addScaledVector(v, Math.min(1, p.r / (v.length() + 1e-3)) * 0.7); } else at.y -= Math.min(p.r * 0.6, p.ext[1]);
      if(k<1.66&&p.gen<3)this.scar(p,at,o?.body?.v,Math.min(.45,k*.163));
      this.on.impact?.(p, at, k,o);
      const launched=p.body?.thrown>this.time||o?.body?.thrown>this.time;
      if((p.body?.slab||p.body?.placed) && !launched && (p.body.grace>this.time||k<6.9)){
        // A joined slab takes the first landing on its frame. Skim chips
        // off the contact face, keeping the deck usable as a ramp.
        if(k>1.34&&this.time-(p.body.chipAt||-9)>.088){
          p.body.chipAt=this.time;this.scar(p,at,p.body.v,.27);this.on.chips?.(p,6,.64)
        }
        continue;
      }
      const shard=p.gen>0&&p.body?.pieces.size===1;
      if(shard&&!launched){
        // Carry momentum into the next surface. On an already broken stone
        // ordinary knocks bruise the edge. Only a hard landing cleaves it again.
        const threshold=(p.mat.id===2?1.3:this.bankDistance?3.38:this.urban?2.648:1.91)*(1+p.gen*.52+this.heavy*1.81);
        if(k<threshold||p.gen>1&&this.heavy>.54||this.heavy>.78&&p.vol<.83){
          if(k>1.45&&p.gen<3){this.scar(p,at,o?.body?.v,.19);this.on.chips?.(p,2,.48)}
          continue;
        }
      }
      if (k > 1.15 + (launched?0:this.heavy*1.64) && (p.vol > p.mat.minV * 3 || p.shells.length > 1)) this.damage(p,at,p.body&&p.body.pieces.size>1?.8+k*.25:99,Math.min(1.64,.29+k*.127),null,.8);
      else if (p.body && p.body.pieces.size > 1 && k > 0.65) { for (const b of [...p.bonds]) if (this.rand() < 0.75) this.unbond(b); this._splitLater(p.body); }
      else if (!p.body && k > 0.8) { this.stress(p,k*.2,p.rand-.5); if (p.struct) this.dirty.add(p.struct); if (p.strain > 1) this._loosen(p); }
    }
  }
  _work() {
    const t0 = performance.now(); let n = 0;
    while (this.queue.length && n < (this.deterministic?60:36)) { const j = this.queue.shift(); if (!j.p.dead&&!j.cancelled) { j.p.pending=null;this.breakPiece(j.p, j.point, j.reach, j.power, j.dir, j.e); n++; } if (!this.deterministic && performance.now() - t0 > (this.heavy>.18?1.86:3.55)) break; }
  }
  _splitBody(b) {
    const left = new Set(b.pieces), comps = [];
    for (const p of b.pieces) { if (!left.has(p)) continue; const comp = [], st = [p]; left.delete(p); while (st.length) { const x = st.pop(); comp.push(x); for (const e of x.bonds) { const o = e.a === x ? e.b : e.a; if (left.has(o)) { left.delete(o); st.push(o); } } } comps.push(comp); }
    if (comps.length < 2) return; comps.sort((a, c) => c.length - a.length);
    // Read the post-impact transform. The cached one refers to the
    // beginning of this step. The mass centre can move after a cut.
    const lv=b.rb.linvel(),av=b.rb.angvel(),t=b.rb.translation();
    const bq=new THREE.Quaternion().copy(b.rb.rotation()),com=b.rb.worldCom();
    for (let i = 1; i < comps.length; i++) {
      const comp = comps[i]; let M = 0; const c = new THREE.Vector3();
      for (const p of comp) { p.pos.applyQuaternion(bq).add(t); p.quat.premultiply(bq); b.pieces.delete(p); M += p.mass; c.addScaledVector(p.pos, p.mass); }
      c.multiplyScalar(1/M).sub(com);b.mass-=M;
      const nb = this.makeBody(comp, { x: lv.x + av.y * c.z - av.z * c.y, y: lv.y + av.z * c.x - av.x * c.z, z: lv.z + av.x * c.y - av.y * c.x }, av); nb.held = false;
    }
  }
  _sync() {
    let act = 0, asleep = 0, links = 0; const cand = [];
    for (const b of this.bodies) {
      if (b.frozen||b.gone) continue;
      const s = b.rb.isSleeping();
      if (s && b.sleep) { asleep++; cand.push(b); continue; }
      const t = b.rb.translation(), r = b.rb.rotation();
      b.v.set((t.x - b.t.x) / DT, (t.y - b.t.y) / DT, (t.z - b.t.z) / DT);
      if(b.ccd&&b.v.lengthSq()<89){b.rb.enableCcd(false);b.ccd=false}
      // Wedged rubble must slump when it wakes. The solver may push two blocks
      // apart, never fire one across the map. Powers mark what they throw.
      if(this.gravity>0&&!b.held&&!b.stasis&&!(b.free>this.time)&&!(b.thrown>this.time)&&!(b.shove>this.time)&&this.time-b.born>.1){
        const l=b.rb.linvel(),s0=Math.hypot(l.x,l.y,l.z),was=b.sp??0;
        if(s0>5&&s0>was+1.6){const k=Math.max(5,was+.6)/s0;b.rb.setLinvel({x:l.x*k,y:l.y*k,z:l.z*k},true);b.sp=s0*k}else b.sp=s0;
        // An overlap is resolved by moving the body, with no speed to show for it.
        const far=b.v.length(),top=Math.max(5,was+1.6);
        if(far>top+1){const k=top/far;t.x=b.t.x+(t.x-b.t.x)*k;t.y=b.t.y+(t.y-b.t.y)*k;t.z=b.t.z+(t.z-b.t.z)*k;b.rb.setTranslation(t,true);b.v.multiplyScalar(k)}
      }else{const l=b.rb.linvel();b.sp=Math.hypot(l.x,l.y,l.z)}
      // a heavy section keeps its momentum: contact can slow it or stop it, never launch it
      if (b.pieces.size > 5 && this.gravity>0 && !b.held && !(b.free > this.time)) {
        const l = b.rb.linvel(), w = b.rb.angvel(), o = b.lv || (b.lv = { h: Math.hypot(l.x, l.z), y: l.y, w: Math.hypot(w.x, w.y, w.z) }), h = Math.hypot(l.x, l.z), wl = Math.hypot(w.x, w.y, w.z), hm = o.h + 0.09, ym = Math.max(0.25, o.y), wm = Math.min(2.4, o.w + 0.035);
        if (h > hm || l.y > ym) { const k = h > hm ? hm / h : 1; b.rb.setLinvel({ x: l.x * k, y: Math.min(l.y, ym), z: l.z * k }, true); } if (wl > wm) b.rb.setAngvel({ x: w.x * wm / wl, y: w.y * wm / wl, z: w.z * wm / wl }, true);
        o.h = Math.min(h, hm); o.y = Math.min(l.y, ym); o.w = Math.min(wl, wm);
      } else b.lv = null;
      const spin = Math.abs(b.q.x * r.x + b.q.y * r.y + b.q.z * r.z + b.q.w * r.w);
      if(b.paper&&!b.held&&!b.gone&&b.v.y<-.33) {
        const wave=Math.sin(this.time*6.64+b.born*22.1+b.t.y*2.38);
        b.rb.applyImpulse({x:(wave+.71)*b.mass*.06,y:0,z:wave*b.mass*.026},true);
      }
      if (!b.held && !b.gone && this.gravity>0&& b.v.lengthSq() < (b.light?.22:.069) + this.heavy*(b.light?1.13:.71) && spin > 0.99996 - this.heavy * 0.00057) { if (++b.calm > (b.light?9:14) - this.heavy * (b.light?6:8)) { b.rb.sleep(); b.calm = 0; } } else b.calm = Math.max(0, b.calm - 2);
      if (t.y < -60 || Math.abs(t.x) > 400 || Math.abs(t.z) > 400) { for (const p of [...b.pieces]) this._remove(p); continue; }
      b.t.set(t.x, t.y, t.z); b.q.set(r.x, r.y, r.z, r.w);act++;links+=b.pieces.size-1;
      for (const p of b.pieces) this._writeXf(p, false);
      if (s) { b.sleep = true; for (const p of b.pieces) this._writeXf(p, true); } else b.sleep = false;
    }
    // resting rubble stops costing anything but stays solid
    const keep = 126 - this.heavy * 114; if (asleep > keep + 50) { cand.sort((a, b) => a.born - b.born); for (let i = 0; i < asleep - keep; i++) { const b = cand[i]; b.frozen = true; b.rb.setBodyType(RAPIER.RigidBodyType.Fixed, false); } }
    if (this.bodies.size > 4200) { let k = this.bodies.size - 4100; for (const b of this.bodies) { if (k <= 0) break; if (b.frozen && b.pieces.size === 1) { const p = [...b.pieces][0]; if (p.vol < 0.05) { this._remove(p); k--; } } } }
    this.stats.links=links;this.stats.active = act; this.stats.bodies = this.bodies.size; this.stats.pieces = this.pieces.size;
  }
  // ---------- settling ----------
  // A collapse should read as a burst and then as a ruin, never as a landfill.
  // Anything that lies still has a short life, by size and by how crowded the
  // ground is. A few well spaced blocks stay. The rest bleeds back into ink.
  _settle(dt) {
    if(this.rubble>=2||this.gravity<.05)return;
    const now=this.time,loose=this.bodies.size,quick=this.rubble<1;
    const crowd=Math.min(1.1,Math.max(.2,1.26-loose/(quick?380:740)));
    const hero=this.focus?.(),room=quick?22:58;
    let left=8+loose*.022;
    for(const b of this.kept)if(b.dead||b.held)this.kept.delete(b);
    for(const b of this.bodies){
      if(b.held||b.gone||b.dead||b.slab||b.placed||b.steppedUntil>now||b.fade!==undefined||b.stasis||b.chargedUntil>now){b.idle=0;continue}
      const speed=b.frozen||b.sleep?0:b.v.lengthSq();
      // Distinguish a slow jostle on a rubble bed from moving downhill.
      // Account for net travel over the last quarter second as well.
      if(nudgeCheck(b,now,speed)&&speed<2.19)b.idle=(b.idle||0)+dt;
      else if(speed>.36){
        b.idle=Math.max(0,(b.idle||0)-dt*2);
        if(b.keep&&speed>2.2){b.keep=false;this.kept.delete(b)}
        continue;
      }
      else b.idle=(b.idle||0)+dt;
      if(b.keep||b.idle<.55)continue;
      const n=b.pieces.size,p=b.pieces.values().next().value;
      if(!p||p.burning&&b.idle<9||p.tag?.bell||p.tag?.orbit&&this.spare?.(p))continue;
      b.whim??=.7+this.rand()*.62;
      const v=p.vol;
      let life=n>1?6.5+Math.min(9,n*.2):v<.03?.9:v<.15?1.9:v<.6?3.4:v<2?5.8:8.6;
      const near=hero?Math.hypot(b.t.x-hero.x,b.t.z-hero.z):99;
      // Judge a shard by its nearest edge. Long glass splinters may
      // stand across the path with their centre well outside it.
      const inPath=hero&&n===1&&p.gen&&near-Math.min(2.05,p.r*.75)<2.58&&
        Math.abs(b.t.y-hero.y)<p.r+.93&&v<6.5;
      if(inPath)life=Math.min(2.76,life*.55);
      else if(near<2.7&&n<4&&v<1.7)life*=.55;
      if(b.idle<life*crowd*b.whim)continue;
      if(!inPath&&n<90&&this.kept.size<room&&near>1.9&&(n>1||v>.16)&&this._spaced(b,n>1?1.6:p.r)){b.keep=true;this.kept.add(b);continue}
      b.fade=0;b.span=(.46+.3*this.rand())*(n>8?1.6:1);this.fades.add(b);
      if(--left<=0)break;
    }
  }
  _spaced(b,r) {
    if(b.t.y-(this.floorAt?.(b.t.x,b.t.z)??0)>2.3+r*.5)return false;
    for(const o of this.kept){const x=o.t.x-b.t.x,z=o.t.z-b.t.z,d=2.5+r*1.25;if(x*x+z*z<d*d)return false}
    return true;
  }
  _dissolve() {
    const gone=[];
    for(const b of this.fades){
      if(b.dead||b.held||b.gone||b.steppedUntil>this.time){
        this.fades.delete(b);b.fade=undefined;
        if(!b.dead)for(const p of b.pieces){p.fade=0;this._writeXf(p,true)}
        continue;
      }
      b.fade=Math.min(1,b.fade+DT/b.span);
      if(b.fade>=1){
        let r=0;for(const p of b.pieces)r=Math.max(r,p.r+p.pos.length()*(b.pieces.size>1?1:0));
        gone.push(b.t.x,b.t.y,b.t.z,r);
        this.fades.delete(b);
        for(const p of [...b.pieces])this._remove(p);
        continue;
      }
      if(!b.hinted&&b.fade>.2){b.hinted=true;this.on.dissolve?.(b)}
      const rest=b.frozen||b.sleep;
      for(const p of b.pieces){p.fade=b.fade;if(rest)this._writeXf(p,true)}
    }
    // Whatever leaned on a vanished block has to fall now.
    if(gone.length)for(const b of this.bodies){
      if(!b.frozen)continue;
      const p=b.pieces.values().next().value,r=p?p.r:0;
      for(let i=0;i<gone.length;i+=4){
        const x=b.t.x-gone[i],z=b.t.z-gone[i+2],d=gone[i+3]+r+.08;
        if(b.t.y>gone[i+1]-.12&&b.t.y-gone[i+1]<d&&x*x+z*z<d*d){this.thaw(b);b.rb.wakeUp();b.calm=0;break}
      }
    }
  }
  thawAround(pt, r) { for (const b of this.bodies) if (b.frozen && b.t.distanceToSquared(pt) < r * r) this.thaw(b); }
  eachBody(pt, r, cb) { const r2 = r * r; for (const b of this.bodies) { const d = b.t.distanceToSquared(pt); if (d < r2) cb(b, Math.sqrt(d)); } }
}
function nudgeCheck(b,now,speed){
  if(b.frozen||b.sleep||b.free>now||b.thrown>now||speed>2.19||b.t.y>5)return false;
  if(!b.restPoint||now-b.restAt>.274){
    b.onBed=!!b.restPoint&&b.restPoint.distanceToSquared(b.t)<.0036&&now-b.restAt<.459;
    (b.restPoint??=b.t.clone()).copy(b.t);b.restAt=now;
  }
  return b.onBed;
}
export { RAPIER, DT, MAX_SLOTS, FL };
