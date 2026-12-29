import * as THREE from 'three/webgpu';
import * as C from '../engine/convex.js';
import { Kit } from '../worlds/kit.js';
import { stalk } from '../worlds/bamboo.js';
import { arch } from '../worlds/city.js';
import { pine } from '../worlds/temple.js';
const V3 = THREE.Vector3;

// ---------- things you can place ----------
function dummy(k, x = 0, z = 0, ry = 0) { // straw training figure, tied to a post
  k.push(x, 0, z, ry); k.put(C.cyl(0.42, 0.34, 0.22, 7), 'stone', 0, 0.1, 0, 0, 0, 0, { ground: true }); k.put(C.cyl(0.09, 0.08, 1.0, 6), 'wood', 0, 0.7, 0); k.put(C.cyl(0.09, 0.08, 1.05, 6), 'wood', 0, 1.72, 0);
  k.put([C.cyl(0.24, 0.3, 0.34, 8, -0.2), C.cyl(0.3, 0.3, 0.3, 8, 0.12)], 'straw', 0.0, 1.32, 0.04); k.put([C.cyl(0.33, 0.37, 0.4, 8, 0)], 'straw', 0, 1.8, 0.04); k.beam([-0.85, 1.92, 0.05], [0, 1.92, 0.05], 0.1, 0.1, 'wood'); k.beam([0, 1.92, 0.05], [0.85, 1.92, 0.05], 0.1, 0.1, 'wood'); for (const s of [-1, 1]) k.put([C.cyl(0.13, 0.15, 0.5, 7)], 'straw', s * 0.6, 1.92, 0.05, 0, 0, Math.PI / 2);
  k.box(0.52, 0.52, 0.07, 'lacquer', 0, 1.78, 0.42); k.put([C.cyl(0.18, 0.23, 0.2, 9, -0.1), C.cyl(0.23, 0.16, 0.2, 9, 0.1)], 'straw', 0, 2.27, 0.04); k.put([C.cyl(0.48, 0.06, 0.24, 9)], 'straw', 0, 2.55, 0.04); k.pop();
}
export const SPAWN = [
  { id: 'dummy', name: 'Straw figure', build: (k) => dummy(k) },
  { id: 'squad', name: 'Ten figures', build: (k) => { for (let i = 0; i < 10; i++) dummy(k, (i % 5 - 2) * 1.9, -(i / 5 | 0) * 2.1, k.rnd(-0.15, 0.15)); } },
  { id: 'sentinel', name: 'Stone sentinel', build: (k, g) => g.statue(k, 'guardian', 0, 0, 0, -Math.PI / 2, g.def.id === 'obsidian' ? 'obsidian' : 'stone') },
  { id: 'saint', name: 'Broken saint', build: (k, g) => g.statue(k, 'monk', 0, -0.05, -3, -Math.PI / 2, g.def.id === 'obsidian' ? 'obsidian' : 'stone') },
  { id: 'gate', name: 'Gate', build: (k) => k.torii(0, 0, 0, 1.1) },
  { id: 'gates', name: 'Row of gates', build: (k) => { for (let i = 0; i < 7; i++) k.torii(0, -i * 2.7, 0, 1); } },
  { id: 'lantern', name: 'Lantern', build: (k) => k.lantern(0, 0, 1.1) },
  { id: 'wall', name: 'Wall', build: (k) => k.wall(8, 4.2, 0.7, 'concrete', 0, 0, 0, 0, { bw: 1.4, bh: 0.84 }) },
  { id: 'arcade', name: 'Arcade', build: (k) => { for (let i = -1; i < 2; i++) arch(k, i * 5.2, 0, 0, 5.2, 6.4, 1.3, 0, i === 1 ? 1 : 1); } },
  { id: 'pagoda', name: 'Pagoda', build: pagoda },
  { id: 'grove', name: 'Bamboo stand', build: (k) => { for (let i = 0; i < 12; i++) stalk(k, k.rnd(-3, 3), k.rnd(-2.6, 2), k.rnd(8, 13), k.rnd(0.12, 0.2)); } },
  { id: 'pine', name: 'Pine', build: (k) => pine(k, 0, 0, 1.1, k.r() < 0.5 ? 1 : -1) },
  { id: 'pots', name: 'Pots on a table', build: (k) => { k.box(0.3, 0.8, 0.9, 'wood', -1.4, 0.4, 0, 0, { ground: true }); k.box(0.3, 0.8, 0.9, 'wood', 1.4, 0.4, 0, 0, { ground: true }); k.box(3.6, 0.1, 1.1, 'wood', 0, 0.86, 0); for (let i = 0; i < 9; i++) k.put([C.cyl(0.14, 0.24, 0.3, 9, 0.15), C.cyl(0.24, 0.11, 0.24, 9, 0.42)], i % 3 ? 'plaster' : 'tile', -1.5 + i * 0.375, 0.92, k.rnd(-0.28, 0.28), 0, 0, 0, {}); } },
  { id: 'boulder', name: 'Falling boulder', drop: true, build: null },
];
function pagoda(k) {
  for (const [w, y, h] of [[2.6, 0, 3], [2.05, 4.1, 2.4], [1.5, 7.5, 2.1]]) {
    k.box(w * 2 + 0.7, 0.3, w * 2 + 0.7, y ? 'wood' : 'stone', 0, y + 0.15, 0, 0, { ground: !y }); for (const a of [-1, 1]) for (const b of [-1, 1]) k.col(0.19, 0.17, h, 'lacquer', a * w, y + 0.3, b * w, 9); k.col(0.24, 0.22, h, 'wood', 0, y + 0.3, 0, 9);
    for (const s of [-1, 1]) { k.box(w * 2 - 0.36, h - 0.1, 0.1, 'plaster', 0, y + 0.3 + h / 2, s * w); k.box(0.1, h - 0.1, w * 2 - 0.36, 'plaster', s * w, y + 0.3 + h / 2, 0); k.beam([-w - 0.5, y + h + 0.44, s * w], [w + 0.5, y + h + 0.44, s * w], 0.24, 0.26, 'wood'); k.beam([s * w, y + h + 0.44, -w - 0.5], [s * w, y + h + 0.44, w + 0.5], 0.22, 0.24, 'wood'); } k.beam([-w, y + h + 0.44, 0], [w, y + h + 0.44, 0], 0.22, 0.24, 'wood');
    k.roof({ W: w + 1.7, D: w + 1.7, H: 1.35, y: y + h + 0.42, ridge: 0.6, lift: 0.5, nu: 5, nv: 2, tile: 0.42, rafters: true, sag: 0.4 }); k.box(0.34, 0.9, 0.34, 'wood', 0, y + h + 0.98, 0); }
  k.col(0.12, 0.06, 2, 'metal', 0, 11.6, 0, 7);
}

// ---------- optional challenges ----------
import {CHALLENGES} from './trials.js';
export {CHALLENGES};
// Settings and best times saved under the earlier title still count.
const old=k=>k.replace(/^sumiwari\./,'rupture.');
const mem = {}; const store = { get(k) { try { return localStorage.getItem(k) ?? localStorage.getItem(old(k)); } catch { return mem[k] ?? null; } }, set(k, v) { mem[k] = v; try { localStorage.setItem(k, v); } catch { /* storage may be blocked */ } } };
export { store };

export class Challenge {
  constructor(g) { this.g = g; this.cur = null; this.state = 'off'; }
  best(id) { return +store.get('sumiwari.best.3.' + id) || 0; }
  begin(id) { const c = CHALLENGES.find((x) => x.id === id), g = this.g; this.end();g.lab.configure({density:1,strength:1,fracture:1},false);this.sandboxGravity=g.gravity??1;g.gravity=1;g.setWorld(c.world); this.cur = Object.assign(Object.create(c), {}); this.cur.failed = null; this.cur.start(g); this.state = 'ready'; this.t = this.p = this.k = 0;this.rank=0;this.newBest=false; this.used_ = false; if (c.only) g.powers.select(c.only[0]); g.ui.challenge(this, 'ready'); }
  end() { if (this.cur?.stop) this.cur.stop(this.g); this.cur=null;this.state='off';
    if(this.sandboxGravity!==undefined){
      const g=this.g;g.gravity=this.sandboxGravity;this.sandboxGravity=undefined;
      g.world.setGravity(g.gravity);g.lab.configure(g.lab.preferences,false);
    }
    this.g.ui?.challenge(this,'off'); }
  allowed(id) { return !this.cur || this.state === 'done' || !this.cur.only || this.cur.only.includes(id); }
  used() { if (this.state === 'ready') { this.state = 'run'; this.g.ui.challenge(this, 'run'); } }
  step(dt) {
    if (this.state !== 'run') return; this.t += dt; const c = this.cur, k = (this.k = (this.k | 0) + 1); if (k % 6 === 0) { this.p = Math.max(this.p || 0, c.progress(this.g)); if (c.failed) return this.finish(false, c.failed); if (this.p >= 1) return this.finish(true); this.g.ui.challenge(this, 'tick'); } if (this.t >= c.time) this.finish(false, 'Out of time.');
  }
  finish(ok, why) { const c = this.cur; this.state = 'done'; this.why = why; if (ok) { const b = this.best(c.id); this.rank = this.t <= c.medals[0] ? 3 : this.t <= c.medals[1] ? 2 : 1; this.newBest = !b || this.t < b; if (this.newBest) store.set('sumiwari.best.3.' + c.id, this.t.toFixed(2)); } else this.rank = 0; this.p=ok?1:this.p; this.g.audio?.play(ok ? 'win' : 'fail', null, 0.9); this.g.ui.challenge(this, ok ? 'won' : 'lost'); if(c.stop){c.stop(this.g);c.stop=null;} }
}

// ---------- placing objects ----------
export function spawnAt(g,id,{point=null,yaw=0,seed=null}={}){
  const s=SPAWN.find(x=>x.id===id),w=g.world,h=g.hero;
  if(!s||g.lab.locked)return false;
  const a=g.cam.aim(34),near=point?point.clone():a.point?.clone();
  const auto=!near||(!point&&(a.dist>33||a.dist<3.689));
  const p=auto?h.pos.clone().addScaledVector(g.cam.dir(new V3(),0),12):near;
  if(auto||!point&&Math.abs(a.normal?.y)<.58){
    const from=p.clone();
    if(!auto)from.addScaledVector(g.cam.dir(new V3(),0),-1.23);
    from.y=h.pos.y+2.29;
    const floor=w.ray(from,{x:0,y:-1,z:0},34,c=>!w.byCol.get(c.handle)?.body);
    if(floor)p.copy(floor.point);else p.y=g.fx.height(p.x,p.z);
  }
  const y=Math.max(p.y,g.fx.height(p.x,p.z));
  const k=new Kit(w,seed??(Math.random()*1e6|0)),before=new Set(w.pieces);
  w.time0=w.time;w.exhausted=false;
  const rollback=()=>{
    for(const q of [...w.pieces])if(!before.has(q))w._remove(q);
    g.ui?.hint('Make room by clearing fragments or removing a placed object.');
    return false;
  };
  try{
    if(s.drop){
      const sh=C.rock(w.rand,3.4,3,3.4,13,.62);
      const b=w.addDynamic([sh],g.def.id==='obsidian'?'obsidian':'stone',new V3(p.x,y+17,p.z),new THREE.Quaternion().random(),{vel:{x:0,y:-9,z:0}});
      if(!b)return rollback();
      const item=g.lab.capture([b],k,s.name);
      g.fx.shockRing(new V3(p.x,y+17,p.z),3,.5,1);g.audio?.play('grab',p,.6);return item;
    }
    k.push(p.x,y,p.z,Math.atan2(h.pos.x-p.x,h.pos.z-p.z)+yaw);
    s.build(k,g);k.pop();
  }catch(error){
    if(w.exhausted)return rollback();
    rollback();throw error;
  }
  if(w.exhausted)return rollback();
  const fresh=[...w.pieces].filter(q=>!before.has(q));
  if(!fresh.length)return false;
  w.finalize(.06,fresh);
  if(k.leaves.length)g.leaves.append(k.leaves);
  g.kit.lamps.push(...k.lamps);
  const item=g.lab.capture(fresh,k,s.name);
  g.lab.keepClear(fresh);
  for(const q of fresh){
    const height=Math.max(.05,.5+q.pos.y-y);
    w.rise(q,height,.163+height*.02);
  }
  g.fx.dust(p,6,.852,4,0,1.4,.3);g.fx.ring(new V3(p.x,y,p.z),4.5,.45);
  g.fx.splat(new V3(p.x,y+1.4,p.z),2.34,0,.3);g.audio?.play('spike',p,.9);
  return item;
}
