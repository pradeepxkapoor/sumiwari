import * as THREE from 'three/webgpu';
import RAPIER from '@dimforge/rapier3d-simd-compat';
import {lens} from './vortex.js';
import {loadCaldera} from '../worlds/caldera.js';
import {Watchers} from '../engine/watchers.js';
import {loadCarvings} from '../engine/carving.js';
import { Stage } from '../engine/stage.js';
import { World, DT } from '../engine/world.js';
import { FX } from '../engine/fx.js';
import { Kit } from '../worlds/kit.js';
import {Traces} from '../engine/traces.js';
import {Windfall} from '../engine/windfall.js';
import { Leaves, makeGround, groundAt, makeGrass, makeFlecks, makeVeils, makeWoods } from '../engine/decor.js';
import { mulberry, shellFromFaces } from '../engine/convex.js';
import { Hero, setCoat } from './hero.js';
import { Cam } from './camera.js';
import { Powers, SLOTS } from './powers.js';
import { WORLDS } from '../worlds/index.js';
import { Audio } from './audio.js';
import { Challenge } from './modes.js';
import {Lab} from './lab.js';
import {loadFile} from '../files.js';
import {firelight,fireBounce} from './firelight.js';

const V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp;
export class Game {
  constructor(canvas) { this.canvas = canvas; this.time = 0; this.real = 0; this.acc = 0; this.stopT = 0; this.slow = 1; this.slowTo = 1; this.frames = []; this.keys = new Set(); this.paused = false; this.opt = { flash: true, shake: 1, sens: 1, quality: 1 }; this.seated = false; this.fps = 60; this.scripted = null; }
  async init(progress = () => {}) {
    progress(0.05); await RAPIER.init(); this.stage = new Stage(this.canvas); await this.stage.init(); progress(0.35);
    this.world = new World(); const w = this.world, st = this.stage;
    this.mesh = new THREE.Mesh(w.geo, st.ink.pieceMaterial(w.xf,w.fatigue,w.surfaces)); this.mesh.frustumCulled = false; this.mesh.renderOrder=-3; this.mesh.castShadow = this.mesh.receiveShadow = true; st.scene.add(this.mesh);
    st.afterWorld=()=>w.uploaded();
    this.fx = new FX(st, w); this.leaves = new Leaves(st, w); this.flecks = makeFlecks(st); this.hero = new Hero(this); this.cam = new Cam(this); this.powers = new Powers(this); this.audio = new Audio(this); this.challenge = new Challenge(this);this.lab=new Lab(this); progress(0.45);
    this.watchers=new Watchers(this);
    await Promise.all([this.hero.load(),loadCarvings(),this._statues(),this.watchers.load(),loadCaldera(this),this.fx.load()]);progress(.7); progress(0.85); this._events(); this.resize(); addEventListener('resize', () => this.resize());
  }
  async _statues() { this.carved = {}; for (const n of ['monk', 'guardian']) { const b = await (await loadFile(`./models/${n}.bin`)).arrayBuffer(), L = new DataView(b).getUint32(0, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, L))), o = 4 + L; this.carved[n] = j.cells.map((c) => { const p = new Int16Array(b, o + c.p, c.n * 3), q = new Int8Array(b, o + c.q, c.n * 3), pos = new Float32Array(p.length), nrm = new Float32Array(p.length); for (let i = 0; i < p.length; i++) { pos[i] = p[i] / 1000; nrm[i] = q[i] / 127; } return { vis: { pos, nrm, cap: new Uint8Array(b, o + c.c, c.n) }, faces: c.f }; }); } }
  // a carved figure, already broken inside, whole until something hits it
  statue(k, name, x, y, z, ry, mat = 'stone') { for (const c of this.carved[name]) { let low = 1e9; for (const f of c.faces) for (let i = 1; i < f.length; i += 3) low = Math.min(low, f[i]); k.put([shellFromFaces(c.faces.map((f) => f.slice()))], mat, x, y, z, ry, 0, 0, { vis: c.vis, tag:{statue:name}, ground: low < 0.06, off: [0, 0, 0], rand: 0.5 }); } }
  resize() { const q=this.opt.quality;this.stage.fx.detail.value=q<.73?0:1; this.stage.resize(this.size?.[0] || innerWidth, this.size?.[1] || innerHeight, this.size ? 1 : Math.min(devicePixelRatio, 1.5) * q); }
  load(id) {
    const def = WORLDS[id] || Object.values(WORLDS)[0]; this.def = def; const { stage: st, world: w } = this; st.ink.resetLights();this.updaters=[];this.fireL=[];this.orbit=null;this.stormLight=null;this.lava=null;w.on.spall=null;this.powers.reset();this.watchers.reset(); this.fx.clear(); this.leaves.clear(); w.clear();
    for(const o of this.set||[]){
      o.removeFromParent();
      if(o.userData.dispose)o.userData.dispose();
      else o.traverse(child=>{child.geometry?.dispose();child.material?.dispose?.()});
    }
    this.set=[];
    st.palette(def.palette); setCoat(def.coat); this.fx.palette(def.fx); this.leaves.dark.value.set(def.leaves?.dark || def.palette.ink); this.leaves.light.value.set(def.leaves?.light || '#5a1f40'); this.flecks.userData.C.value.set(def.flecks?.[0] || def.palette.bone); this.flecks.userData.C2.value.set(def.flecks?.[1] || def.palette.glow);this.flecks.userData.wind.value.set(...(def.wind||[.9,-.55,.3]));this.flecks.userData.ember.value=def.ash?1:0;
    this.leaves.tip.value.set(def.leaves?.tip||'#fff');this.leaves.tipK.value=def.leaves?.tip?1:0;st.glowK=def.palette.glowK;
    w.urban=def.id==='city';w.bankDistance=def.bankDistance;this.fx.groundFn = groundAt(def); this.set.push(makeGround(st, w, def)); const k = new Kit(w, def.seed || 11); def.build(k, this); w.finalize(def.tol || 0.06); this.leaves.set(k.leaves); this.kit = k;
    const gr = makeGrass(st, def, mulberry(3), def.noGrass || (() => false)); if (gr) { this.set.push(gr); this.grass = gr; } else this.grass = null; if (def.extras) this.set.push(...def.extras(st, this));if(def.veils)this.set.push(makeVeils(st,def.veils));if(def.woods)this.set.push(makeWoods(st,def,def.woods));
    this.wind=new Windfall(this);this.traces=new Traces(this);this.set.push(this.wind.mesh,this.traces.mesh);this.lab.start();this.bearings=null;this.spans=null;def.supports?.(this);w.setGravity(this.gravity ?? 1); this.hero.spawn(def.spawn, def.look); this.cam.yaw = Math.PI - (def.look || 0); this.cam.pitch=def.pitch??-.056; this.cam.snap(); this.total = w.pieces.size; w.stats.broken = 0; this.acc = 0; this.skipped=0; this.stepMs=0; this.audio?.scene?.(def); this.ui?.scene?.(def); this.onLoad?.();
  }
  setWorld(id) { this.load(id); }
  toggleSlow() { const on = this.slowTo > 0.99; this.slowTo = on ? this.slowAmt ?? 0.18 : 1; this.audio.play(on ? 'slowin' : 'slowout'); this.hero.halo.vs += on ? -8 : 12; }
  restore() { this.load(this.def.id); this.audio?.play('restore', this.hero.pos, 0.9); }
  _events() {
    const w = this.world, fx = this.fx; let dust = 0, snd = 0; this.budget = () => { dust = 0; snd = 0; };
    const vol = (p) => clamp(Math.cbrt(p.vol), 0.12, 1.8), kind = (p) => (p.burning ? 2 : 0);
    w.focus=()=>this.hero.pos;w.floorAt=(x,z)=>fx.height(x,z);w.spare=p=>this.orbit?.has(p);
    let motes=0;
    w.on.dissolve=b=>{const p=b.pieces.values().next().value;if(!p||fx.shards.p.length>1500||(p.vol<.05&&motes++%3))return;fx.bleed(b.t,Math.min(7,2+p.vol*5|0),Math.min(1.1,p.r))};
    w.on.force=(pt,r,k)=>{fx.stir(pt,r,k);this.lava?.disturb(pt,Math.min(1.25,k*.147));};
    w.on.debris=(piece,impulse,speed)=>this.hero.brace(piece,impulse,speed);
    w.on.break = (p, at, pow) => { if(this.lava&&p.vol>.043)this.lava.disturb(at,Math.min(1.163,pow*.574)); const s = vol(p); if (dust < 14) { dust++; fx.dust(at, s > 0.6 ? 3 : 1, 0.45 + s * 0.95, 1.6 + pow, kind(p), s * 0.5); } if (dust < 12 && p.mat.snd === 'wood') fx.embers(at, 3, 5 + pow * 2, 2, 0.07, 0.7); if (snd < 5) { snd++; this.audio?.hit(p.mat.snd, at, s, pow); } fx.chips(at, Math.min(6, 2 + (s * 3) | 0), 0.6 + pow * 0.5, p.mat.id, s * 0.4); this.score?.(p); };
    w.on.cut = (p, at) => { if(this.lava&&p.vol>.13)this.lava.disturb(at,.773); if (snd < 3) { snd++; this.audio?.hit('slice', at, vol(p), 1); } this.score?.(p); };
    w.on.chips = (p, n, pow) => fx.chips(p.worldPos(new V3()), n, pow, p.mat.id, p.r * 0.5);
    w.on.chipsAt = (p, L, pow) => { const q = p.worldQuat(new THREE.Quaternion()), c = p.worldPos(new V3()); for (const l of L.slice(0, 8)) fx.chips(new V3(...l).applyQuaternion(q).add(c), 1, pow, p.mat.id, 0.05); };
    w.on.impact =  (p, at, k,o) => {this.powers.tether.ink.impact(p,o,at,k);this.powers.current.contact(p,o,at,k);const s=vol(p); if (dust < 16 && k > 0.7) { dust++; fx.dust(at, s > 0.8 ? 4 : 2, 0.5 + s * 1.05, 2 + k, kind(p), s * 0.7, 0.4); } if (snd < 6) { snd++; this.audio?.hit(p.mat.snd, at, s, k); } if (p.tag?.bell) this.audio?.play('gong', at, clamp(k, 0.2, 1)); if (p.vol > 1.6 && k > 1.6) this.cam.shake(clamp(0.24 - at.distanceTo(this.hero.pos) * 0.012, 0, 0.24)); };
    w.on.fall = (b) => { if (b.pieces.size > 30) { this.audio?.play('groan', b.t, clamp(b.pieces.size / 300, 0.3, 1)); this.cam.shake(0.18); } };
    w.on.creak=p=>{
      if(snd>=4)return;
      snd++;
      if(p.tag?.pier||p.mat.id===5&&p.vol>1.72)this.audio?.play('column',p.worldPos(new V3()),.739);
      if(p.mat.burn<.32)this.audio?.hit(p.mat.snd,p.worldPos(new V3()),.16,.31);
      else this.audio?.play('creak',p.worldPos(new V3()),.42);
    }; w.on.snap = (p) => {
      if(p.mat.conduct||p.tag?.pier)this.audio?.play('steel',p.worldPos(new V3()),.924);
      fx.embers(p.worldPos(new V3()), 6, 6, 2, 0.09, 0.7); this.audio?.hit(p.mat.snd, p.worldPos(new V3()), 1, 1.2); };
    w.on.remove=p=>this.leaves.split(p,[]);
    w.on.replaced = (p, kids) => this.leaves.split(p, kids, (q) => { const c = q.wp || q.pos; if (Math.random() < 0.5) fx.shards.add({ x: c.x, y: c.y, z: c.z, vx: Math.random() * 3 - 1.5, vy: 1, vz: Math.random() * 3 - 1.5, size: 0.24, asp: 0.35, life: 3.4, g: 1.4, drag: 1.6, vr: 2, kind: 1 }); });
  }
  // every big hit: the frozen beat, the flash of ink, the shove of the camera
  impact({ stop = 0, shake = 0, at = null, frame = 0, mode = 0, split = 0, kick = 0 }) {
    if(at){
      const breath=this.hero.pos.clone().sub(at),r=breath.length();
      if(r<12)this.hero.blastWind.addScaledVector(breath.setY(.56).normalize(),Math.max(0,12-r)*Math.min(3,stop*18+shake*.73));
    }
    this.focusT = Math.max(this.focusT || 0, frame ? 1.1 : stop ? 0.7 : 0); this.stopT = Math.max(this.stopT, stop);if(at&&stop>.02){this.stage.ink.u.gale.value.set(at.x,at.y,at.z,Math.min(2.55,stop*11+shake*.68));} this.cam.shake(shake); if (kick) this.cam.kick(kick, -Math.abs(kick) * 0.02); const f = this.stage.fx; if (at) { const s = v.copy(at).project(this.stage.camera); if (s.z < 1) f.impactC.value.set(clamp(s.x * 0.5 + 0.5, 0.05, 0.95), clamp(0.5 - s.y * 0.5, 0.05, 0.95)); }
    f.impactSeed.value = Math.random() * 9; f.split.value = split; f.speed.value = Math.max(f.speed.value, frame ? 0.9 : 0); if (frame>=2 && this.opt.flash && !this.opt.reduce && this.real-(this.lastFlash??-9)>2.1) { this.lastFlash = this.real; this.flashT = Math.min(.046,frame/60); this.flashN = 0; f.mode.value = mode; }
  }
  wish(out) { if (this.auto) return out.copy(this.auto); const k = this.keys, x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0), z = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0); const y = this.cam.yaw; out.set(Math.sin(y) * z - Math.cos(y) * x, 0, Math.cos(y) * z + Math.sin(y) * x); if (this.pad?.lengthSq() > 0.02) out.set(Math.sin(y) * this.pad.y - Math.cos(y) * this.pad.x, 0, Math.cos(y) * this.pad.y + Math.sin(y) * this.pad.x); if (out.lengthSq() > 1) out.normalize(); return out; }
  tick(real, fixed = false) {
    const st = this.stage, f = st.fx; this.real += real; this.budget(); this.slow += (this.slowTo - this.slow) * (1 - Math.exp(-9 * real)); let sc = this.slow; if (this.stopT > 0) { this.stopT -= real; sc *= 0.035; } if (this.paused) sc = 0; const dt = real * sc; this.time += dt; this.acc += dt; let n = 0;
    st.ink.lights.length=0;
    // A short, expensive fracture can cross two display intervals.
    // Keep those ticks in the accumulator and repay one at a time.
    this.world.deterministic = fixed;
    const limit=fixed?8:this.stepMs>11?1:this.stepMs>7?2:3;
    while (!this.paused && this.acc >= DT && n < limit) { this.acc -= DT; n++; st.ink.beginLightStep(); this.scripted?.(this.time); this.hero.step(DT, this.seated || this.lock ? ZERO : this.wish(wish), this.sprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')); this.powers.update(DT); const t0 = performance.now(); this.world.step(); this.stepMs = (this.stepMs || 0) * 0.85 + (performance.now() - t0) * 0.15; this.challenge?.step?.(DT); this.def.tick?.(this); firelight(this); st.ink.endLightStep(); }
    // During sustained overload shed only full ticks beyond the catch-up
    // window. Keep the sub-step phase, including across pause and resume.
    if(this.acc>=DT*5){
      const lost=(Math.floor(this.acc/DT)-4)*DT;
      this.acc-=lost;this.skipped+=lost;this.time-=lost;
    }
    const al = clamp(this.acc / DT, 0, 1); st.ink.u.alpha.value = al;
    if (!this.paused) this.hero.update(dt, al); this.fx.update(dt); this.cam.update(dt, real); if (this.audio) { this.audio.rate = this.slow; this.audio.update(real); }
    // decay of the print effects
    if (this.flashT > 0) { this.flashN++; f.impact.value = 1; this.flashT -= real; } else if (this.photoInk) { f.impact.value = 1; f.mode.value = this.photoInk === 1 ? 1 : this.photoInk === 2 ? 0 : 2; f.impactC.value.set(0.5, -3); } else f.impact.value = 0; f.speed.value = f.speed.value > 0.02 ? f.speed.value * Math.exp(-8.5 * real) : 0; f.split.value *= Math.exp(-13 * real); st.ink.u.flash.value*=Math.exp(-7.5*real); f.slow.value = this.cam.mode === 'play' ? clamp((1 - this.slow) * 1.15, 0, 1) : 0; if (this.wipe > 0) { this.wipe = Math.max(0, this.wipe - real * 2.2); } f.fade.value = this.fadeV ?? 0;
    this.focusT = Math.max(0, (this.focusT || 0) - dt); const act = this.hero.move && !this.seated ? 1 : 0, fo = this.cam.mode === 'free' || this.seated ? 0 : act || this.focusT > 0 ? 1 : 0; this.engaged = fo; f.rim.value += ((fo ? 1.17 : .81) - f.rim.value) * (1 - Math.exp(-9 * real));
    { const cm = st.camera, h = this.hero, F = h.feet.f; let y = 0; const p = v.copy(h.render); p.y -= 0.885; const d = Math.max(0.5, p.distanceTo(cm.position)); for (const x of F) { v.copy(x.pos).project(cm); y = Math.max(y, 0.5 - v.y * 0.5); } f.soleY.value = y + 0.004; f.soleS.value = 0.5 / (2 * d * Math.tan((cm.fov * Math.PI) / 360)); f.soleW.value = h.feet.w; }
    this.flecks.userData.t.value += dt; if (this.grass) this.grass.material.userData.push.value.set(this.hero.render.x, this.hero.render.y - 0.9, this.hero.render.z, 1.5); for (const u of this.updaters || []) u(dt, real);
    lens(this);this.watchers.update(dt);fireBounce(this);this.powers.tether.ink.paint();
    for(const p of this.kit?.lamps||[]){
      if(this.def.lamp===0||p.owner?.dead)continue;
      if(p.owner?.body)p.owner.worldPos(p);
      const near=p.distanceToSquared(this.cam.pos),flick=.9+.07*Math.sin(this.real*9.3+p.z*3)+.05*Math.sin(this.real*23+p.x);
      if(near<5200)this.fx.halo(p,1.65,4,flick*(1-near/6200)*.42,(p.x*.37+p.z*.11)%1);
      if(near<1900)st.ink.addLight(p,3.82,LAMP,.957+.091*Math.sin(this.real*7+p.x)+.041*Math.cos(p.z+this.real*17));
    }
    st.ink.u.gale.value.w*=Math.exp(-3*dt);this.world.upload(); st.render(this.focus || this.hero.render, this.time);
  }
}
const v = new V3(), wish = new V3(), ZERO = new V3(), LAMP = new THREE.Color('#ff7a1f');
export { SLOTS };
