import * as THREE from 'three/webgpu';
import {sendFlame} from './firefront.js';
import {Embers} from './embers.js';
import {hammerFall} from './quake.js';
import {riseThrough} from './uplift.js';
import {carve} from '../engine/carving.js';
import {openWell} from './vortex.js';
import {closeHorizon} from '../engine/orbits.js';
import {Current} from './current.js';
import {Tether} from './tether.js';
import {energyStroke} from './stroke.js';
import * as C from '../engine/convex.js';
import { RAPIER } from '../engine/world.js';
const V3 = THREE.Vector3, UP = new V3(0, 1, 0), rnd = (a, b) => a + Math.random() * (b - a), clamp = THREE.MathUtils.clamp;

export const SLOTS = [
  { id: 'katana', name: 'Katana', a: 'Cut along your swing', b: 'Energy slash', weapon: 'katana' },
  { id: 'greatsword', name: 'Greatsword', a: 'Heavy sweep', b: 'Whirl', weapon: 'greatsword' },
  { id: 'hammer', name: 'Bell hammer', a: 'Ground slam', b: 'Falling bell', weapon: 'hammer' },
  { id: 'fire', name: 'Fire', a: 'Fireball', b: 'Wall of flame', weapon: null },
  { id: 'grip', name: 'Gravity grip', a: 'Seize and throw', b: 'Lift everything', weapon: null },
  { id: 'hole', name: 'Black hole', a: 'Open', b: 'Implode now', weapon: null },
  { id: 'bolt', name: 'Lightning', a: 'Strike', b: 'Storm', weapon: null },
  { id: 'erupt', name: 'Eruption', a: 'Line of spikes', b: 'Ring of spikes', weapon: null },
];

export class Powers {
  constructor(g) { this.g = g;this.tether=new Tether(this);this.current=new Current(g);this.embers=new Embers(this); this.cur = 'katana'; this.combo = 0; this.comboT = 0; this.act = []; this.buffer = null; this.held = []; this.lift = null; this.holes = []; this.spikes = []; this.cd = 0; }
  reset() { this.tether.ink.reset();this.lastVolley=null;this.current.reset();this.embers.clear();this.lastQuake=null;this.g.stage.ink.u.drum.value.w=0;this.mainDown=this.altDown=false;this.combo=this.comboT=0;this.g.audio.loop('lift',false);this.g.audio.loop('hole',false);this.g.audio.hush(false);this.act.length = 0; this.held = []; this.lift = null; this.holes = []; this.spikes = []; closeHorizon(this.g.fx);this.g.world.brittle=1; this.buffer = null; }
  select(id) { if(this.cur===id||!SLOTS.some(s=>s.id===id)||!this.g.challenge?.allowed(id))return;
    if(this.g.hero.move?.guide||this.g.hero.move?.name==='c_lift'&&this.lift)this.g.hero.move=null;
    if(this.lift)this.lift.sticky=true;
    this.mainDown=this.altDown=false;
    this.buffer=null;this.cur=id; const s = SLOTS.find((x) => x.id === id); const h = this.g.hero; h.setWeapon(s.weapon);if(id==='katana')h.readyBlade(.57); h.halo.vs += 14; this.g.fx.embers(h.handPos(), 10, 4, 1, 0.1, 0.5); this.g.fx.splat(h.handPos(), 0.7, 0, 0.25); this.g.audio?.play('select', h.pos, 0.5); this.combo = 0; this.g.ui?.slot(id); }
  press(alt) { const h = this.g.hero; if (this.g.seated) return;
    if(alt)this.altDown=true;else this.mainDown=true;
    if(this.cur==='grip'&&this.lift&&!alt){this.tether.throw();return} if (h.busy || h.dashT > 0.08) { this.buffer = { alt, t: 0.28 }; return; } this.fire(alt); }
  up(alt) { if(alt)this.altDown=false;else this.mainDown=false;if (this.cur==='grip'&&alt&&!this.lift?.sticky)this.dropAll(); }
  release() { this.mainDown=this.altDown=false; if (this.held.length) this.throwHeld(6); if (this.lift) this.dropAll(); }

  update(dt) { // fixed rate
    const h = this.g.hero; this.comboT -= dt; if (this.comboT < 0) this.combo = 0; if (this.buffer) { this.buffer.t -= dt; if (this.buffer.t < 0) this.buffer = null; else if (!h.busy && h.dashT <= 0.08) { const b = this.buffer; this.buffer = null; this.fire(b.alt); } }
    const run = this.act; this.act = []; const keep = run.filter((f) => f(dt) !== false); this.act = keep.concat(this.act); this._hold(dt);this.current.step();this.embers.step(dt);
  }
  hit(o) { this.g.impact(o); }

  // ---------- cutting ----------
  swing(def, roll) { // plane of the blade from the aim and the roll of the wrist
    const c = this.g.cam, p = clamp(c.pitch, -0.55, 0.75), f = c.dir(new V3(), p), r = c.right(), u = new V3().crossVectors(r, f).normalize(), t = r.clone().multiplyScalar(Math.cos(roll)).addScaledVector(u, Math.sin(roll)).normalize(), n = new V3().crossVectors(t, f).normalize(); if (n.y < 0) n.negate(); return { f, t, n };
  }
  katana(alt) {
    const g = this.g, h = g.hero, c = g.cam;
    if (alt) { const s = c.swipe(performance.now()), roll = s ? Math.atan2(s.y, s.x) : [-.285,.165,-.044][(this.wv = (this.wv | 0) + 1) % 3]; h.play('k_wave', () => this.wave(this.swing(null, roll), roll),{roll}); g.audio?.play('charge', h.pos, 0.6); this.gather(0.34, 0); return; }
    const s = c.swipe(performance.now()), k = this.combo % 4, def = [-0.72, 0.12, 0.95, -0.2]; let roll = def[k]; if (s) roll = Math.atan2(s.y, s.x); // the flick of the mouse sets the angle
    const ang = Math.abs(Math.sin(roll)), mv = s ? ang < .35 ? 'k_side' : Math.sin(roll)>0 ? 'k_up' : 'k_down' : ['k_down','k_side','k_up','k_side'][k]; this.combo++; this.comboT = 0.95; g.ui?.cutAngle(roll);
    h.play(mv,null,{roll});
  }
  wave(S,roll) {
    // A near-horizontal aim lifts the underhand edge through the storey above.
    if(!this.g.cam.force&&this.g.cam.pitch<.097&&this.g.cam.pitch>-.141){
      const f=this.g.cam.dir(new V3(),.066),r=this.g.cam.right(),u=new V3().crossVectors(r,f).normalize();
      const t=r.clone().multiplyScalar(Math.cos(roll)).addScaledVector(u,Math.sin(roll)).normalize();
      S={f,t,n:new V3().crossVectors(t,f).normalize()};
      if(S.n.y<0)S.n.negate();
    }
    this.waveId=(this.waveId||0)+1;
    this.act.push(energyStroke(this.g,S,roll,this.waveId));
  }
  greatsword(alt) {
    const g=this.g, h=g.hero;
    if(alt){h.play('g_whirl');g.audio?.play('charge',h.pos,.5);return;}
    const k=this.combo++%2,s=g.cam.swipe(performance.now());this.comboT=1.5;
    const roll=s?Math.atan2(s.y,s.x):k?.31:-.37;g.ui?.cutAngle(roll);
    h.play(k?'g_back':'g_sweep',null,{roll});
  }
  hammer(alt) {
    const g=this.g;g.audio?.play('charge',g.hero.pos,.35);g.hero.play(alt?'h_leap':'h_slam');
  }
  floor(p) { const r = this.g.world.ray({ x: p.x, y: p.y + 1.6, z: p.z }, { x: 0, y: -1, z: 0 }, 12); return r ? r.point.y : this.g.fx.height(p.x, p.z); }
  quake(p,k=1,dir){return hammerFall(this,p,k,dir)}

  // ---------- fire ----------
  gather(T, kind) { const g = this.g; let t = 0; this.act.push((dt) => { t += dt; const p = g.hero.handPos(), d = new V3().randomDirection().multiplyScalar(rnd(0.8, 1.6)); g.fx.shards.add({ x: p.x + d.x, y: p.y + d.y, z: p.z + d.z, vx: -d.x * 6, vy: -d.y * 6, vz: -d.z * 6, size: 0.14, asp: 0.3, stretch: 1, life: 0.16, g: 0, drag: 0, kind }); return t < T; }); }
  fire(alt) { if (this.cur !== 'fire') { this.g.challenge?.used?.(this.cur); return this[this.cur](alt); } this.g.challenge?.used?.('fire'); this.flame(alt); }
  flame(alt) {
    const g = this.g, h = g.hero;
    if (alt) { h.play('c_wave',()=>sendFlame(this));return; }
    this.embers.cast();
  }
  cleave(spans){this.embers.blade(spans)}
  blast(p, k = 1) {
    const g = this.g, w = g.world; w.thawAround(p, 7 * k); w.explode(p, 4.2 * k, 19 * k, { lift: 0.5 }); w.within(p, 4 * k, (q) => { if (Math.random() < 0.7) w.ignite(q, 0.8); });
    for(let i=0;i<Math.ceil(k*6.5);i++){const d=new V3().randomDirection();g.fx.puffs.add({ x: p.x + d.x * 0.5, y: p.y + d.y * 0.5, z: p.z + d.z * 0.5, vx: d.x * 7 * k, vy: Math.abs(d.y) * 6 * k + 1, vz: d.z * 7 * k, size:rnd(.68,1.98)*k,grow:1.95*k,life:rnd(.49,1.1), kind: 2, rot: rnd(-0.5, 0.5), drag: 3.2, g: -1.4 }); } for (let i = 0; i < 6; i++) g.fx.flames.add({ x: p.x + rnd(-1, 1) * k, y: p.y + 0.6, z: p.z + rnd(-1, 1) * k, vy: 1.5, size: rnd(1.5, 2.8) * k, life: rnd(0.4, 0.8) });
    g.wind.blast(p,11,k,true);g.fx.flash(p,8.1*k,0,.28);g.fx.flash(p,4.4*k,0,.16);const low=this.floor(p);if(p.y-low<4*k)g.fx.skirt({x:p.x,y:low,z:p.z},2.4*k,Math.ceil(11*k),10*k,1.05*k);
    for(let i=0;i<4;i++)g.fx.puffs.add({x:p.x+rnd(-.7,.7)*k,y:p.y+.5+i*.45*k,z:p.z+rnd(-.7,.7)*k,vy:3.4+i*.9,size:rnd(1.1,1.7)*k,grow:2.3*k,life:1.1+i*.22,t:-.1-i*.05,rot:rnd(-.4,.4),vr:rnd(-.5,.5),drag:1.5,g:-1.2,kind:1});
    g.fx.embers(p, Math.ceil(46*k), 15 * k, 0, 0.12, 1.25); g.fx.ring(p, 5 * k, 0.4, new THREE.Color('#ff7a1f'), null, 0); if(p.y-low<3)g.fx.decal(p.x, p.z, 3.7 * k, 3, low); let t = 0; this.act.push((dt) => { t += dt; g.stage.ink.addLight(new V3().copy(p), 13 * k, new THREE.Color('#ff8a2f'), 1.7 * (1 - t / 0.5)); return t < 0.5; });
    this.hit({ stop: 0.05, shake: clamp(1.1 - p.distanceTo(g.hero.pos) / 34, 0.1, 0.7), at: p, frame: p.distanceTo(g.cam.pos) < 24 ? 2 : 0, mode: 2, split: 0.01, kick: 3 }); g.audio?.play('blast', p, 1);
  }

  // ---------- gravity ----------
  grip(alt){this.tether.grip(alt)}
  _hold(dt){this.tether.update(dt)}
  throwHeld(v){this.tether.launch(v)}
  throwLift(){this.tether.castLift()}
  dropAll(){this.tether.drop()}

  // ---------- black hole ----------
  hole(alt) {
    const g = this.g, h = g.hero; if (this.holes.length) { this.holes[0].life = Math.min(this.holes[0].life, this.holes[0].t + 0.02); if(!this.holes[0].closing)h.play('c_push',()=>{});return; } if (alt) { this.cur === 'hole' && g.ui?.hint('Open one first'); return; }
    h.play('c_hole', () => { const a = g.cam.aim(48), p = a.point.clone().addScaledVector(g.cam.dir(), -Math.min(6.2,Math.max(2.2,a.dist*.3))); if (a.dist > 48) p.copy(h.chest()).addScaledVector(g.cam.dir(), 20); p.y = Math.max(p.y + 3.2, g.fx.height(p.x, p.z) + 4.6); this.openHole(p); });
  }
  openHole(p,life=4.4){return openWell(this,p,life)}
  implode(H){if(H)H.life=H.t}

  // ---------- lightning ----------
  bolt(alt) {
    const g = this.g, h = g.hero;
    if (alt) { h.play('c_call', () => { const a = g.cam.aim(60), c = a.point.clone(); let n = 0, t = 0; this.act.push((dt) => { t += dt; if (t > n * 0.17) { const an = rnd(0, 6.28), r = n ? rnd(2, 9) : 0, p = new V3(c.x + Math.cos(an) * r, 60, c.z + Math.sin(an) * r); this.strike(p, n === 0 ? 1 : 0.75, n === 0); n++; } return n < 8; }); }); return; }
    h.play('c_call', () => { if(this.current.conduct())return;const a=g.cam.aim(80); this.strike(a.point.clone().setY(a.point.y + 0.01), 1, true, a.point); });
  }
  strike(p, k = 1, big = true, exact = null) {
    const g = this.g, w = g.world, top = new V3(p.x + rnd(-6, 6), 52, p.z + rnd(-6, 6)); let to = exact; const rt = w.ray({ x: p.x, y: 46, z: p.z }, { x: 0, y: -1, z: 0 }, 60); if (!to) to = rt ? rt.point : new V3(p.x, 0, p.z); else if (rt && rt.point.y > to.y + 1.5) { const low = to; to = rt.point; w.explode(low, 2.6 * k, 26 * k); g.fx.bolt(to, low, 0.5 * k, 0.3, 3); g.fx.decal(low.x, low.z, 4 * k, 1); } g.fx.bolt(top, to, .337 * k, big?.468:.34, big?5:3);
    g.stormLight={point:to.clone(),time:w.time,k:big?1:.58};
    g.wind.blast(to,9,k,true); g.stage.ink.u.flash.value=Math.max(g.stage.ink.u.flash.value,(g.opt.reduce||!g.opt.flash?.12:big?.55:.26)*k);
    g.fx.flash(to,7*k,1,.23);g.fx.flash(to,3*k,1,.139);
    { const fl=this.floor(to),n=big?6:3; if(Math.abs(to.y-fl)<1.4)for(let i=0;i<n;i++){const a=i/n*6.283+rnd(-.4,.4),r=rnd(2.2,4.6)*k,e=new V3(to.x+Math.cos(a)*r,0,to.z+Math.sin(a)*r);e.y=g.fx.height(e.x,e.z)+.12;if(Math.abs(e.y-to.y)<1.6)g.fx.bolt(to.clone().setY(to.y+.1),e,.13,rnd(.16,.3),1);} } w.thawAround(to, 6); w.explode(to, 3.4 * k, 38 * k, { lift: 0.6, breakScale: 1.2 });
    const paths=[];
    w.within(to,13,q=>{
      if(!q.mat.conduct||q.dead||q.body?.gone)return;
      const at=q.worldPos(new V3()),d=at.distanceTo(to);
      if(d>1)paths.push({q,d,at});
    });
    w.within(to,3,q=>{if(Math.random()<.55)w.ignite(q,.7)});
    paths.sort((a,b)=>a.d-b.d);
    const chain=[];
    for(const hit of paths){
      if(chain.some(b=>b.at.distanceToSquared(hit.at)<3.81))continue;
      chain.push(hit);if(chain.length>=(big?3:1))break;
    }
    if(chain.length){
      let age=0,i=0;
      this.act.push(dt=>{
        age+=dt;
        if(age<.047+.052*i)return true;
        const {q}=chain[i],source=chain[i-1],n=i++;
        if(!q.dead&&!q.body?.gone){
          const m=q.worldPos(new V3());
          const last=source&&!source.q.dead?source.q.worldPos(new V3()):to;
          const start=last.distanceToSquared(m)<169?last:to;
          if(m.distanceToSquared(start)<400){
            g.fx.bolt(start,m,n?.093:.172,.281,n?0:1);
            g.fx.embers(m,6,4.8,1,.074,.24);
            if(q.body?.held)this.current.charge(q.body);
            else if(!n){w.explode(m,2.4,24);if(q.body&&!q.dead)this.current.charge(q.body,null,4.6)}
            else if(q.body)this.current.charge(q.body,null,2.37);
            if(q.tag?.bell)g.audio.play('gong',m,1);
          }
        }
        return i<chain.length;
      });
    }
    for (const b of this.holes) { g.fx.bolt(to, b.p, 0.4, 0.4, 5); b.fire = Math.max(b.fire, 0.5); let n = 0; w.eachBody(b.p, 12, (x) => { if (n++ < 6) { g.fx.bolt(b.p, x.t.clone(), 0.14, 0.3, 1); } }); }
    g.fx.decal(to.x, to.z, 5 * k, 1); g.fx.embers(to, 26, 15, 0, 0.1, 0.8, UP); g.fx.embers(to, 22, 13, 3, 0.12, 0.55, UP); g.fx.dust(to, 6, 1.1, 5);g.fx.skirt(to,1.9*k,big?10:5,8.5*k,.85*k); g.fx.chips(to, 14, 2, 3, 0.5); g.fx.ring(to, 5 * k, 0.35, new THREE.Color('#6b4bb8')); let t = 0; this.act.push((dt) => { t += dt; g.stage.ink.addLight(new V3().copy(to).setY(to.y + 2), 26, new THREE.Color('#fff2d8'), 3 * Math.max(0, 1 - t / 0.24)); return t < 0.24; });
    const near = clamp(1.1 - to.distanceTo(g.hero.pos) / 45, 0.15, 0.85); this.hit({ stop: big ? 0.09 : 0.02, shake: near * k, at: to, frame: big ? 3 : 1, mode: 1, split: 0.014, kick: big ? 5 : 1 }); g.audio?.play('thunder', to, big ? 1 : 0.7);
  }

  // ---------- eruption ----------
  erupt(alt) {
    const g = this.g, h = g.hero; h.play('c_slam', () => {
      const f = h.dir(), o = h.pos.clone(); g.fx.ring(new V3(o.x, o.y - 0.85, o.z), 4, 0.4);g.fx.flash(new V3(o.x+f.x*.8,o.y-.6,o.z+f.z*.8),5,0,.2);g.fx.skirt(new V3(o.x,o.y-.86,o.z),1.6,9,7,.7); g.fx.decal(o.x + f.x, o.z + f.z, 5, 1, o.y - 0.86); this.hit({ stop: 0.06, shake: 0.5, at: h.pos.clone(), frame: 2, mode: 0, split: 0.01, kick: 5 }); g.audio?.play('rumble', o, 1); let n = 0, t = 0;
      // The warning, the impact and the new rock all share one path.
      const N=alt?14:13,term=alt?.018:.048,rise=.126,sites=[],phase=h.yaw;
      let last=o.clone().setY(o.y-.83);
      for(let i=0;i<N;i++){
        const angle=phase+i*Math.PI*2/N,r=5.2+i%2*1.7;
        const d=2.8+i*1.75,bias=rnd(-.6,.6);
        const dir=alt?new V3(Math.sin(angle),0,Math.cos(angle)):f;
        const x=o.x+dir.x*(alt?r:d)+(alt?0:f.z*bias);
        const z=o.z+dir.z*(alt?r:d)-(alt?0:f.x*bias);
        const at=new V3(x,this.floorAt(x,z),z);
        const foot=alt?o.clone().setY(o.y-.83):last;
        const when=i*term+rise;
        g.traces.fault(foot,at,when,.127);
        const tip=at.clone().add(new V3(dir.z,0,-dir.x).multiplyScalar(1.44*(i%2?1:-1)));
        g.traces.fault(at,tip,when+.028,.066);
        sites.push({x,z,dir,when,height:alt?rnd(3.2,5.4):(2.7+Math.sin(i/N*2.6)*3.9)*rnd(.85,1.15)});
        last=at;
      }
      this.act.push(dt=>{
        t+=dt;
        while(n<N&&t>=sites[n].when){
          const {x,z,height,dir}=sites[n];
          this.spike(x,z,height,dir,alt?1:1+n*.085);
          if(!alt&&n%2)this.spike(x+f.z*1.4,z-f.x*1.4,rnd(1.7,3),f,.6);
          n++;
        }
        return n<N;
      });
    });
  }
  spike(x, z, H, f, k) {
    const g = this.g, w = g.world, y = this.floorAt(x, z), p = new V3(x, y, z); w.thawAround(p, 3); w.explode(new V3(x, y + 0.6, z), 1.19 + k * .364, 17.35, { lift: 1.4, dir: new V3(f.x * 0.5, 1, f.z * 0.5).normalize(), breakScale: 1.15, skip: 'spike' });
    const R=H*rnd(.2,.28),ro=Math.random()*Math.PI*2;
    const sh=C.cyl(R,R*.062,H+.836,7,(H-.836)*.5,ro),vis=carve('fang',[R,H,R],Math.floor(ro*3/Math.PI));
    const q = new THREE.Quaternion().setFromUnitVectors(UP, new V3(f.x * rnd(0.22, 0.5) + rnd(-0.14, 0.14), 1, f.z * rnd(0.22, 0.5) + rnd(-0.14, 0.14)).normalize()), s = w.addStatic([sh],'spike',p,q,{ground:true,grain:1,vis}); if (!s) return; const st = { pieces: new Set([s]) }; s.struct = st; w.structs.add(st); s.cap = 1e9; riseThrough(this,s,R,k,p); this.spikes.push(s); if (this.spikes.length > 70) { const o = this.spikes.shift(); if (!o.dead) w.queue.push({ p: o, point: o.worldPos(new V3()), reach: 99, power: 0.6, dir: null, e: 0.6 }); }
    g.fx.flash(new V3(x,y+.3,z),3.1*Math.sqrt(k),0,.24);g.fx.skirt(p,R*1.6,4,4.6,.62*Math.sqrt(k)); g.fx.dust(p, 2, .75 * Math.sqrt(k), 4, 0, 0.5, .87); g.fx.chips(p, 5, 2, 12, 0.6); g.fx.embers(p, 5, 8, 0, 0.12, 0.6, UP); if (Math.random() < 0.6) g.fx.splat(new V3(x, y + 1, z), 1.8, 0, 0.25);  g.audio?.play('spike', p, 0.6);
  }
  floorAt(x, z) { const w = this.g.world, y0 = this.g.hero.pos.y + 1; const r = w.ray({ x, y: y0 + 1, z }, { x: 0, y: -1, z: 0 }, 14, (c) => { const p = w.byCol.get(c.handle); return !p || (p.ground && p.mat.name !== 'spike'); }); return r ? r.point.y : this.g.fx.height(x, z); }
}
