import {loadFile} from '../files.js';
import * as THREE from 'three/webgpu';
import { texture, uv, pow, normalize, cameraPosition, length, min, vec2, vec3, vec4, mix, step, smoothstep, max, dot, float, Fn, Discard, faceDirection, uniform, fract, abs, positionWorld, normalWorld, positionGeometry } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RAPIER, G_WORLD, G_PLAYER, G_GROUND } from '../engine/world.js';

import { witness } from './blade.js';
import {Outfit} from './outfit.js';
import { Robes } from './robes.js';
import { Form } from './form.js';
import { Eclipse } from './eclipse.js';
import { Feet } from './feet.js';
import { Motion, closeStride } from './motion.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4;
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, damp = THREE.MathUtils.damp;
const a = new V3(), b = new V3(), c = new V3(), q = new Q(), q2 = new Q(), m4 = new M4(), UP = new V3(0, 1, 0), b2 = new V3(), E3 = new THREE.Euler();

const K = (h) => uniform(new THREE.Color(h));
// His colours are kept apart from the world's inks: a pale coat over dark cloth, so he reads in any light
export const coat = { mid: K('#b3a49c'), lit: K('#f6ead6'), low0: K('#4a3f5c'), low1: K('#7d6f86'), lining: K('#c2163a'), lining2: K('#ff3450'), trim: K('#ff5a1f') };
export function setCoat() {
  // Dyed once. The surroundings affect the light on the same robe in every world.
  const dyes = {mid:'#d5b58d',lit:'#fff1cd',low0:'#60434a',low1:'#ab8575',lining:'#93182c',lining2:'#f4412e',trim:'#d3804c'};
  for(const k in dyes) coat[k].value.set(dyes[k]);
}
export function warriorMaterial(ink,map,fists){
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
  const P=positionGeometry,S=texture(map,uv()).rgb,A=texture(ink.tex.relief,uv()),fibre=texture(ink.tex.woven,uv().mul(6.1)).r;
  const luma=dot(S,vec3(.27,.59,.14)), paper=smoothstep(.23,.51,luma), dark=smoothstep(.011,.077,luma);
  const oxblood=smoothstep(.069,.157,S.r.sub(S.b)).mul(smoothstep(.06,.185,S.r.sub(S.g))).mul(paper.oneMinus());
  const ao=A.r.mul(.36).add(A.b.mul(.31)).add(.33),wear=A.g.sub(.42).mul(.13);
  const cloth=mix(S.mul(vec3(1.14,1.06,1.08)).add(vec3(.009,.006,.014)),coat.lit.mul(mix(.74,1.065,smoothstep(.13,.74,luma))),paper);
  const pigment=mix(cloth,mix(coat.lining,coat.lining2,smoothstep(.13,.45,S.r)),oxblood.mul(.61)).mul(ao).mul(fibre.mul(.23).add(.84));
  const lit=pigment.mul(1.16).add(vec3(.019,.01,.023).mul(dark));
  const mid=pigment.mul(vec3(.87,.72,.68));
  const cool=pigment.mul(vec3(.375,.31,.437)).add(vec3(.008,.005,.012)),shade=pigment.mul(vec3(.695,.601,.674)).add(vec3(.01,.005,.012));
  const dir=normalize(cameraPosition.sub(positionWorld)),rim=pow(dot(dir,normalWorld).abs().oneMinus(),3.4).mul(smoothstep(-.67,.79,dot(ink.u.sun,normalWorld)));
  return ink.meshMaterial({ own:true,midN:mid,litN:lit,low:[cool,shade],line:.079,tex:1,scale:3,gloss:.18,side:THREE.DoubleSide,
    wet:c=>Fn(()=>{
      Discard(P.y.greaterThan(1.626).or(P.y.lessThan(1.067).and(P.x.abs().greaterThan(.392)).and(fists.greaterThan(.5))));
      const k=c.mul(ao.mul(.32).add(.68)).add(rim.mul(vec3(.84,.32,.105))).add(wear.mul(smoothstep(.17,.35,luma)));
      const emblem=P.xy.sub(vec2(.009,1.393)).mul(vec2(1,1.01)), r=length(emblem).add(fibre.sub(.73).mul(.016)).add(texture(ink.tex.cutstone,P.xy.mul(2.18)).r.sub(.52).mul(.019));
      const split=abs(emblem.x.add(emblem.y.mul(.56))).sub(fibre.mul(.019));
      const band=smoothstep(.051,.061,r).mul(smoothstep(.08,.072,r));
      const tip=emblem.y.mul(.52).add(emblem.x);
      const spike=smoothstep(.037,.0,abs(tip.mul(3.4))).mul(smoothstep(.129,.071,r)).mul(smoothstep(.045,.07,r));
      const seal=step(P.z,-.039).mul(max(band.mul(smoothstep(.002,.013,split)),spike));
      const cotton=mix(max(k,pigment.mul(mix(.31,.56,paper))),min(k.mul(.91),vec3(1.03,.91,.72)),paper.mul(.66));
      return mix(cotton,vec3(.014,.007,.011),seal);
    })()
  });
}

// clip timing: keys map real seconds to clip seconds, so every attack gets a slow wind-up,
// a violent strike and a held follow-through
export const MOVES = {
  k_down:  { clip: 'k1', keys: [[0, 0.22], [0.13, 0.4], [0.2, 0.62], [0.34, 0.74], [0.52, 1.05]], hit: 0.17, cancel: 0.3, step: 2.2 },
  k_side:  { clip: 'k2', keys: [[0, 0.42], [0.12, 0.6], [0.2, 0.92], [0.36, 1.02], [0.55, 1.5]], hit: 0.17, cancel: 0.3, step: 2 },
  k_up:    { clip: 'k3', keys: [[0, 0.62], [0.15, 0.9], [0.22, 1.12], [0.4, 1.3], [0.62, 1.9]], hit: 0.19, cancel: 0.32, step: 1.6 },
  k_wave:  { clip: 'k5', keys: [[0, 0.3], [0.3, 0.7], [0.4, 1.1], [0.62, 1.3], [0.95, 2.2]], hit: 0.36, cancel: 0.62, step: 0.6, charge: 1 },
  g_sweep: { clip: 'k4', keys: [[0, 0.2], [0.34, 0.98], [0.46, 1.32], [0.72, 1.5], [1.0, 2.1]], hit: 0.4, cancel: 0.7, step: 3 },
  g_back:  { clip: 'g1', keys: [[0, 3.55], [0.3, 3.95], [0.42, 4.25], [0.72, 4.5], [1.0, 5.2]], hit: 0.38, cancel: 0.7, step: 2.6 },
  g_whirl: { clip: 'g2', keys: [[0, 0.35], [0.22, 0.72], [0.6, 1.25], [0.85, 1.6], [1.15, 2.3]], hit: 0.3, cancel: 0.9, step: 1.6, spin: 1 },
  h_slam:  { clip: 'h1', keys: [[0, 0.1], [0.42, 0.95], [0.5, 1.02], [0.6, 1.5], [0.95, 1.6], [1.25, 1.83]], hit: 0.58, cancel: 0.95, step: 1.2 },
  h_leap:  { clip: 'h2', keys: [[0, 0.5], [0.5, 1.45], [0.62, 1.72], [1.05, 2.0], [1.4, 3.0]], hit: 0.6, cancel: 1.05, step: 0, leap: 1 },
  c_throw: { clip: 'c4', keys: [[0, 0.1], [0.14, 0.32], [0.24, 0.62], [0.44, 0.85], [0.7, 1.7]], hit: 0.2, cancel: 0.36, step: 0.3 },
  c_wave:  { clip: 'cast', keys: [[0, 0.5], [0.26, 0.86], [0.36, 1.12], [0.6, 1.3], [0.85, 2.0]], hit: 0.32, cancel: 0.55, step: 0.6 },
  c_lift:  { clip: 'c2', keys: [[0, 0.3], [0.2, 0.75], [0.5, 1.0], [30, 1.05]], hit: 0.12, cancel: 0.2, step: 0, hold: 1 },
  c_push:  { clip: 'c5', keys: [[0, 0.5], [0.12, 0.8], [0.24, 1.1], [0.46, 1.35], [0.7, 2.0]], hit: 0.17, cancel: 0.34, step: 0 },
  c_hole:  { clip: 'c3', keys: [[0, 0.2], [0.32, 0.95], [0.46, 1.3], [0.85, 1.6], [1.15, 2.6]], hit: 0.42, cancel: 0.75, step: 0 },
  c_call:  { clip: 'c1', keys: [[0, 0.2], [0.24, 0.66], [0.38, 0.95], [0.66, 1.2], [0.95, 2.2]], hit: 0.34, cancel: 0.55, step: 0 },
  c_slam:  { clip: 'h2', keys: [[0, 0.75], [0.26, 1.45], [0.36, 1.72], [0.7, 1.95], [1.0, 2.9]], hit: 0.34, cancel: 0.62, step: 0 },
};
const ease = (x) => x * x * (3 - 2 * x);
function warp(keys, t) { for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const [t0, c0] = keys[i - 1], [t1, c1] = keys[i], k = (t - t0) / (t1 - t0); return c0 + (c1 - c0) * (i === 1 ? ease(k) : k); } return keys[keys.length - 1][1]; }

export class Hero {
  constructor(game) { this.g = game; this.pos = new V3(); this.vel = new V3(); this.yaw = Math.PI; this.move = null; this.grounded = true; this.air = 0; this.jumps = 0; this.dashT = 0; this.dashCd = 0; this.rollT = 0; this.speed = 0; this.lean = 0; this.weapon = 'katana'; this.halo = { spread: 1, target: 1, spin: 0, vs: 0 }; this.hidden = false; this.coyote = 0; this.squash = 0; this.landT = 1; this.lvx = this.lvz = 0; this.visY = 0; this.flat = new Q(); this.tipLift = 0; }
  async load() {
    const L = new GLTFLoader(), { ink, scene } = this.g.stage; const [g,voidMask,grip,paths,pattern,saya]=await Promise.all([L.loadAsync('./models/traveller.glb'),L.loadAsync('./models/eclipse.glb'),L.loadAsync('./models/gauntlet.glb'),loadFile('./motion/paths.json').then(r=>r.json()),loadFile('./motion/pattern.json').then(r=>r.json()),L.loadAsync('./models/scabbard.glb')]);
    this.fists=uniform(1);this.motion=new V3();this.blastWind=new V3(); this.root = new THREE.Group(); this.root.add(g.scene); scene.add(this.root); this.model = g.scene;
    g.scene.traverse((o) => { o.frustumCulled = false; if (o.isSkinnedMesh) { o.material = warriorMaterial(ink, o.material.map, this.fists); o.castShadow = o.receiveShadow = true; this.mesh = o; } });
    this.bones = {}; g.scene.traverse((o) => { if (o.isBone || /mixamorig/.test(o.name)) this.bones[o.name.replace('mixamorig', '')] = o; });
    const lower=t=>/Hips|Leg|Foot|ToeBase|Toe_end/.test(t.name);
    const clip=name=>g.animations.find(a=>a.name===name);
    const cast=new THREE.AnimationClip('cast',clip('k3').duration,[
      ...clip('k3').tracks.filter(t=>!lower(t)).map(t=>t.clone()),
      ...clip('stance').tracks.filter(lower).map(t=>t.clone())
    ]);
    g.animations.push(cast);
    for(const name of ['run','sprint','walk','stance'])closeStride(clip(name));
    this.mix = new THREE.AnimationMixer(g.scene); this.acts = {}; for (const c0 of g.animations) { const A = this.mix.clipAction(c0); this.acts[c0.name] = A; A.play(); A.setEffectiveWeight(0); A.enabled = true; }
    this.w = {}; this.feet = new Feet(this); this.feet.calibrate(); this.pose=new Motion(this); this.hipTrack = {}; this.jumpTrack = this.acts.jump.getClip().tracks.find((x) => /Hips\.position/.test(x.name)).createInterpolant(); for (const m of Object.values(MOVES)) { const t = this.acts[m.clip].getClip().tracks.find((x) => /Hips\.position/.test(x.name)), i = t.createInterpolant(); this.hipTrack[m.clip] = { i, x: 0, z: 0, on: true }; }
    await this._weapons(L); this.eclipse=new Eclipse(this,voidMask); this.form=new Form(this,grip,paths);this.robe=new Robes(this,pattern,saya);this.cl=this.robe.pieces;this.outfit=new Outfit(this); this.root.updateMatrixWorld(true);
    for (const o of [this.mesh, ...this.cl.map((c) => c.me)]) o.layers.enable(2); this.hand.traverse((o) => o.layers.enable(2));
  }
  async _weapons(L) {
    const { ink } = this.g.stage; this.weapons = {}; this.hand = new THREE.Group(); this.g.stage.scene.add(this.hand); this.hand.matrixAutoUpdate = false;
    // grip: where the hand sits along the weapon, len: metres, dir: which way the business end points
    const def = {
      greatsword:{len:2.25,grip:.33,dir:-1,base:.157,w:1.04,bevel:-.085},
      hammer:{len:2.05,grip:-.238,dir:1,base:.382,w:1,head:1.098}
    };
    this.heatU=uniform(0);
    this.weapons.katana=await witness(L,ink,this.heatU);
    this.hand.add(this.weapons.katana.holder);
    for (const k in def) {
      const d = def[k], g = await L.loadAsync(`./models/${k}.glb`), grp = new THREE.Group(); let map; g.scene.traverse((o) => { if (o.isMesh) { map = o.material.map; map.colorSpace = THREE.SRGBColorSpace; const s = texture(map, uv()); map.userData.mid = (x) => x.rgb.mul(0.9); map.userData.lit = (x) => x.rgb.mul(1.9).add(0.03); const hot = smoothstep(0.14, 0.26, s.r.sub(s.b)).mul(smoothstep(0.32, 0.5, s.r)); this.heatU = this.heatU || uniform(0); o.material = ink.meshMaterial({ own: true, map, tex: 1, scale: 2, line: 0.3, gloss: 1, wet: (c0) => mix(c0, mix(ink.u.glow, ink.u.bone, this.heatU), hot) }); o.castShadow = true; } });
      const S = d.len; g.scene.scale.set(S * d.w, S, S * d.w); g.scene.position.y = -d.grip * S;
      if(k==='hammer'){g.scene.position.x=.019;g.scene.position.z=-.05;} if (d.dir < 0) { grp.rotation.x = Math.PI; } const inner = new THREE.Group(); inner.add(g.scene); grp.add(inner);
      const holder = new THREE.Group(); holder.add(grp); this.hand.add(holder); holder.visible = false; this.weapons[k] = { ...d, holder, tip: S * (0.5 + Math.abs(d.grip)) * .998, baseL: S * d.base };
    }
    this.setWeapon('katana');
  }
  setWeapon(k) { this.draw=undefined;this.unsheathe=undefined;for (const n in this.weapons) this.weapons[n].holder.visible = n === k; this.weapon = this.weapons[k] ? k : null; }

  // ---------- body in the world ----------
  spawn(p, look = 0) {
    const w = this.g.world, ph = w.phys; if (this.body && this.phys === ph) { ph.removeCharacterController(this.cc); ph.removeRigidBody(this.body); } this.phys = ph; this.pos.set(p[0], p[1] + 0.95, p[2]); this.vel.set(0, 0, 0); this.body = ph.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(this.pos.x, this.pos.y, this.pos.z)); w.playerBody = this.body;
    this.col = ph.createCollider(RAPIER.ColliderDesc.capsule(0.52, 0.34).setCollisionGroups(((G_PLAYER << 16) | G_WORLD | G_GROUND) >>> 0), this.body); w.playerCollider=this.col.handle;this.cc = ph.createCharacterController(0.025); this.cc.enableAutostep(0.55, 0.12, true); this.cc.enableSnapToGround(0.4); this.cc.setMaxSlopeClimbAngle(0.95); this.cc.setApplyImpulsesToDynamicBodies(false);
    this.yaw = Math.PI - look; this.move = null; this.render = this.pos.clone(); this.prev = this.pos.clone(); this.visY = this.pos.y; this.lvx = this.lvz = 0; this.feet.reset();this.outfit.reset();this.robe.yaw=this.yaw;this.robe.spin=0; this.tipLift = 0; for (const C of this.cl) C.init = false; this.lastBlow=-1;this.form.reset();this.pose.reset();this.coyote=0;this.rollJump=false;this.back=false;this.landT=1;this.onT=0;this.jumpT=0; this.acc=0;this.motion.set(0,0,0);this.blastWind.set(0,0,0);
    this.speed=0;this.phase=.18;this.w={};this.dashT=this.dashCd=this.rollT=this.squash=this.air=this.acc=0;this.lean=0;this.grounded=true;this.jumps=0;this.halo.target=this.halo.spread=1;this.halo.vs=0;this.draw=undefined;this.unsheathe=undefined;
  }
  chest(out = new V3()) { return out.copy(this.pos).setY(this.pos.y + 0.45); }
  dir(out = new V3()) { return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  handPos(out = new V3(), left = false) { return this.bones[left ? 'LeftHand' : 'RightHand'].getWorldPosition(out); }

  readyBlade(duration=.66){
    if(this.weapon!=='katana'||this.move)return;
    this.draw=0;this.unsheathe=duration;
  }
  play(name, onHit, opt = {}) {
    this.draw=undefined;this.unsheathe=undefined;
    const m = MOVES[name]; this.move = { name, m, t: 0, hit: false, onHit, aim: opt.aim ?? this.g.cam.yaw, rate: opt.rate || 1, held: opt.held, roll:opt.roll };this.form.begin(this.move);this.halo.target = 0.55; { const t = this.hipTrack[m.clip], p = t.i.evaluate(m.keys[0][1]); t.x = p[0]; t.z = p[2]; } if (m.leap && this.grounded) { this.vel.y = 11; this.grounded = false; this.air = 0.2; }
    if(this.move.physical)this.g.audio?.play('grip',this.handPos(),/^k_/.test(name)?.37:.74);
    return this.move;
  }
  get busy() { return this.rollT>0&&!this.back || this.move && this.move.t < this.move.m.cancel; }
  jump() {
    // Take off as the feet come underneath the hips. Seeking to the
    // end of the roll here would invert the torso in a single frame.
    if(this.rollT>0&&!this.back){this.rollJump=true;return}
    if (this.grounded || this.coyote > 0 || this.jumps < 2) { this.vel.y = this.jumps ? 9.2 : 8.4; this.jumps = this.grounded || this.coyote > 0 ? 1 : 2; const repeat=this.jumps===2&&this.pose.flying;
    this.pose.launch(repeat);this.dashT=0;this.rollT=0;
    this.grounded = false; this.coyote = 0; if(!repeat)this.air = 0; this.jumpT = 0; this.halo.vs += 6; const f = a.copy(this.pos); f.y -= 0.85; this.g.fx.dust(f, 5, 0.5, 2.5, 0, 0.3, 0.3); if (this.jumps === 2) this.g.fx.shockRing(f, 1.6, 0.35, 0); this.g.audio?.play('jump', f, 0.5); if (this.move && this.move.t > this.move.m.hit) this.move = null; } }
  dash(dir) { if (this.dashCd > 0||this.rollT>0&&!this.back) return; this.dashT = 0.2; this.dashCd = 0.5; this.dashDir = dir.lengthSq() > 0.01 ? dir.clone().normalize() : this.dir(); this.halo.vs += 10; this.vel.y = Math.max(this.vel.y, 1); this.move = null; this.rollT=0; this.g.cam.kick(4, 0); this.g.audio?.play('dash', this.pos, 0.8); this.ghost = 0; const p = this.chest(); this.g.fx.embers(p, 14, 7, 1, 0.12, 0.5, this.dashDir.clone().negate()); }
  roll(dir) { if (this.rollT > 0 || !this.grounded) return; this.rollT = 0.62; this.rollDir = dir.lengthSq() > 0.01 ? dir.clone().normalize() : this.dir().negate(); this.back = dir.lengthSq() <= 0.01; this.move = null; this.dashT=0;this.rollJump=false;
    if(this.back)this.rollT=.416; this.g.audio?.play('dash',this.pos,.4,.8);this.g.audio?.play('silk',this.chest(),.894,.773); }

  brace(piece,impulse,speed) {
    const g=this.g,w=g.world;
    if(this.hidden||g.seated||w.time-this.lastBlow<.32||this.dashT>0||speed<3.2||impulse<.1)return;
    const force=clamp(Math.sqrt(impulse)*.23,.15,1.12);
    this.lastBlow=w.time;
    const dir=this.pos.clone().sub(piece.worldPos(new V3())),side=Math.sign(dir.dot(g.cam.right()))||1;
    dir.y=0;dir.normalize();
    this.form.response('brace',force,side);
    this.halo.vs-=force*9;this.blastWind.addScaledVector(dir,force*16);
    this.vel.addScaledVector(dir,force*3.8);
    this.g.audio?.hit(piece.mat.snd,this.chest(),force,force*.72);
    g.cam.shake(force*.13);
    if(force>.62)g.fx.embers(this.chest(),5,4,2,.053,.24,dir);
  }
  // fixed-rate movement
  step(dt, wish, sprint) {
    const g = this.g; this.prev.copy(this.pos);this.pose.previousYaw=this.yaw;this.pose.previousRoll=this.rollT; this.dashCd -= dt; this.rollT -= dt; this.coyote -= dt; this.landT += dt; if (this.jumpT !== undefined) this.jumpT += dt;
    if(this.rollJump&&this.rollT<=0){this.rollJump=false;this.jump()}
    const mv = this.move, wl = Math.min(1, wish.length()), top=this.feet.onSteps&&!mv?(sprint?5.77:4.64):sprint?11.5:6.8; let tx = wish.x * top, tz = wish.z * top, acc = this.grounded ? 14 : 4.5;
    if (mv) { const k = mv.t < mv.m.cancel ? 0.08 : 0.55; tx *= k; tz *= k; if (mv.t < mv.m.hit + 0.05 && mv.m.step) { const s = mv.m.step * (mv.guide&&!mv.m.leap?1.51:4.4) * Math.exp(-Math.pow((mv.t - mv.m.hit + 0.06) / 0.08, 2)); tx += Math.sin(this.yaw) * s; tz += Math.cos(this.yaw) * s; acc = 30; } if (mv.m.leap && !this.grounded) { tx = Math.sin(this.yaw) * 7; tz = Math.cos(this.yaw) * 7; acc = 12; } }
    if (this.dashT > 0) { this.dashT -= dt; const s = 30 * (0.35 + this.dashT / 0.2); this.vel.x = this.dashDir.x * s; this.vel.z = this.dashDir.z * s; this.vel.y *= 0.7; }
    else if (this.rollT > 0) { const s = this.back ? 8.88*Math.sin(Math.PI*clamp(this.rollT/.416,0,1)) : 10.5*clamp(this.rollT/.35,.35,1); this.vel.x = this.rollDir.x * s; this.vel.z = this.rollDir.z * s; }
    else { if (wl < 0.05 && !mv && this.grounded) acc = 16.7; this.vel.x = damp(this.vel.x, tx, acc, dt); this.vel.z = damp(this.vel.z, tz, acc, dt); }
    // gravity shapes the jump: quick up, float, hard down
    const gs = Math.max(0.25, g.world.gravity); this.vel.y -= (this.vel.y > 0 ? 21 : 32) * gs * dt * (mv?.m.leap && mv.t < mv.m.hit ? (mv.t < 0.42 ? 0.9 : 2.6) : 1); this.vel.y = Math.max(this.vel.y, -45);
    const want = { x: this.vel.x * dt, y: this.vel.y * dt, z: this.vel.z * dt };
    this.cc.computeColliderMovement(this.col, want, undefined, undefined, (cl) => { const p = g.world.byCol.get(cl.handle); return !(p && p.body && !p.body.frozen && p.body.mass < 1.1); });
    const mvt = this.cc.computedMovement(), was = this.grounded, fall = this.vel.y; this.grounded = this.cc.computedGrounded() && this.vel.y <= 0.5; if (!this.grounded) { if (was && this.vel.y <= 0) this.coyote = 0.12; this.air += dt; if (this.vel.y>0 && mvt.y<want.y-.003) {
        // A lintel interrupts the rise. Do not hang on the underside, or
        // turn an ordinary slide along a wall into a vertical collision.
        for(let i=0;i<this.cc.numComputedCollisions();i++){
          if(this.cc.computedCollision(i).normal1.y<-.51){this.vel.y=Math.min(0,mvt.y/dt);break}
        }
      } }
    else { if (!was && this.air > 0.18) this._land(fall); this.vel.y = Math.max(this.vel.y, -2); this.air = 0; this.jumps = 0; }
    this.pos.x += mvt.x; this.pos.y += mvt.y; this.pos.z += mvt.z; const R = g.def.bounds, r = Math.hypot(this.pos.x, this.pos.z); if (r > R) { this.pos.x *= R / r; this.pos.z *= R / r; } if (this.pos.y < -20) { this.pos.set(g.def.spawn[0], 6, g.def.spawn[2]); this.vel.set(0, 0, 0); }
    this.body.setNextKinematicTranslation(this.pos);
    this.motion.subVectors(this.pos,this.prev).divideScalar(dt);this.motion.y=0;this.motion.clampLength(0,42);
    this.speed=this.motion.length();
    // shoulder loose things aside
    if (this.speed > 1.5 || this.dashT > 0) g.world.eachBody(this.pos, 1.5, (bd) => { if (bd.frozen || bd.mass > 1.1 || bd.held) return; a.copy(bd.t).sub(this.pos); a.y = 0.25; a.normalize(); const k = bd.mass * (this.dashT > 0 ? 9 : 1.1 + this.speed * 0.12); bd.rb.applyImpulse({ x: a.x * k, y: a.y * k, z: a.z * k }, true); });
    // face the way we move, or the way we strike
    const face=mv?mv.aim:this.dashT>0?Math.atan2(this.dashDir.x,this.dashDir.z):
      this.rollT>0?(this.back?null:Math.atan2(this.rollDir.x,this.rollDir.z)):
      wl>.1?Math.atan2(wish.x,wish.z):null;
    this.pose.face(dt,face);
  }
  _land(v) { const f = a.copy(this.pos); f.y -= 0.85; this.landT = 0; const k = clamp(-v / 22, 0, 1.4); this.squash = k; this.form.transition(k>.64?'heavyLand':'land',clamp(k*1.35,.5,1)*(this.move?.guide?.transfer ? .57 : 1)); { const heavy=!!this.move?.m.leap,n=heavy?5:4+(k*6|0),o = Math.random() * 6; for (let i = 0; i < n; i++) { const an = o + (i / n) * 6.283, sp = (2.6 + k * 4.2) * (0.75 + Math.random() * 0.5), z=(.18+k*.279)*(heavy?.48:1); this.g.fx.puffs.add({ x: f.x + Math.cos(an) * 0.42, y: f.y + 0.05, z: f.z + Math.sin(an) * 0.42, vx: Math.cos(an) * sp, vy: 0.25, vz: Math.sin(an) * sp, size: z * (0.7 + Math.random() * 0.6), grow: z * 1.5, life: 0.4 + k * 0.4 + Math.random() * 0.25, rot: 0, drag: 4.2, g: -0.3 }); } } this.g.audio?.play('land', f, 0.3 + k * 0.5); this.g.audio?.play(this.feet.f[0].piece?.mat.snd === 'wood' ? 'land_wood' : 'land_stone', f, 0.35 + k * 0.7); this.g.world.within(f, 0.8 + k, (p) => { if (p.tag?.loose && !p.body) this.g.world.nudge(p, 0.012 + k * 0.045); }); this.g.fx.chips(f, 2 + (k * 6 | 0), 0.4 + k, this.feet.f[0].piece?.mat.id ?? 10, 0.35); this.halo.vs -= 5 * k; if (k > 0.75) { this.g.cam.shake(k * 0.35); this.g.fx.decal(f.x, f.z, 2.2, 0, f.y + 0.02); } }

  // Reusing a frame in the camera must not add another pass of IK or let
  // a procedural layer advance while its skinned parent is stopped.
  visibility(){
    const on=!this.hidden,standing=on&&!this.g.seated,veil=this.eclipse,robe=this.robe;
    this.model.visible=on;this.hand.visible=standing;
    for(const arm of this.form.arms)arm.glove.visible=standing&&!!this.weapon;
    this.fists.value=standing&&this.weapon?1:0;
    veil.body.visible=veil.traces.visible=on;
    for(const m of veil.batches)m.visible=on;
    robe.saya.visible=standing&&this.weapon==='katana';
    for(const s of robe.cords)s.visible=robe.saya.visible;
    for(const p of robe.pieces)p.me.visible=on;
    const U=this.g.stage.ink.u;
    if(!on){
      if(!this.marks)this.marks=[U.pool.value.w,U.foot0.value.w,U.foot1.value.w];
      U.pool.value.w=U.foot0.value.w=U.foot1.value.w=0;
    }else if(this.marks){
      [U.pool.value.w,U.foot0.value.w,U.foot1.value.w]=this.marks;this.marks=null;
    }
  }
  // every drawn frame
  update(dt, alpha) {
    if(dt===0&&!this.feet.fresh){this.visibility();return}
    this.marks=null;
    if(this.unsheathe){
      if(this.draw<.36&&this.draw+dt/this.unsheathe>=.36)this.g.audio?.play('draw',this.handPos(),.93,this.unsheathe>.82?.89:1.164);
      this.draw+=dt/this.unsheathe;
      if(this.draw>=1||this.speed>3.4||!this.grounded){this.unsheathe=undefined;this.draw=undefined;}
    }
    this.dt = dt; this.render.lerpVectors(this.prev, this.pos, alpha);
    this.pose.advance(dt,alpha);
    const W = this.w, mv = this.move; let tgt = {};
    if (mv) {
      const drag=mv.drag||0;mv.drag=Math.max(0,drag-dt);
      mv.t+=dt*mv.rate*(drag>0?.37:1);this.g.audio?.gesture(mv); if (!mv.physical && !mv.hit && mv.t >= mv.m.hit) { mv.hit = true; this.halo.target = 1; this.halo.vs += 22; mv.onHit?.(mv); }
      const end = mv.m.keys[mv.m.keys.length - 1][0]; if (mv.t >= end || (mv.m.hold && mv.held && !mv.held())) { this.move = null; this.halo.target = 1; }
    }
    if (this.move) {
      const travel=mv.guide?clamp(this.speed/10,0,.59)*ease(clamp((mv.t-mv.m.cancel+.075)/.14,0,1)):0;
      // The contact guide already supplies the shoulders, hands and blade.
      // Replaying the source slash on the airborne skeleton would add
      // the torso turn twice, then force both feet back into a stance.
      if(mv.guide?.transfer&&this.pose.flying){
        tgt.stance=.66*this.pose.arrival;
        tgt.jump=1-tgt.stance;
      }
      else if(this.pose.flying&&!mv.guide){
        tgt.jump=.57;tgt[mv.m.clip]=.43;
      }else{
        tgt[mv.guide?.transfer?'stance':mv.m.clip]=1-travel;
        if(travel>.001)tgt.run=travel;
      }
    }
    else if (this.rollT > 0 && !this.back) tgt.roll = 1; else if (this.rollT > 0) tgt.stance = 1; else if (this.dashT > 0) tgt.sprint = 1;
    else if (this.pose.flying) tgt.jump = 1;
    else if (this.g.seated) tgt.sit = 1;
    else { const s = this.pose.pace; if (s < 0.4) tgt.stance = 1; else if (s < 3.4) { const k = (s - 0.4) / 3; tgt.walk = 1 - k; tgt.run = k; } else { const k = clamp((s - 7) / 4, 0, 1) * 0.34; tgt.run = 1 - k; tgt.sprint = k; } }
    let sum = 0; const fast = this.move ? 26 : this.g.seated?5.62:13; for (const n in this.acts) { const t = tgt[n] || 0; W[n] = damp(W[n] || 0, t, fast, dt); if (W[n] < 0.004) W[n] = 0; sum += W[n]; }
    // stride length comes from the clips, so the legs cover exactly the ground the body does
    const lw = (W.walk || 0) + (W.run || 0) + (W.sprint || 0), stride = lw > 0.02 ? ((W.walk || 0) * 1.73 + (W.run || 0) * 4.3 + (W.sprint || 0) * 2.9) / lw : 4.3; if (this.speed < 0.3 && lw < 0.05) this.phase = 0.18; this.phase = (this.phase || 0) + (Math.min(this.speed,this.dashT>0?4.9:12.3) * dt) / Math.max(stride, this.speed>8?4.1:0);
    for (const n in this.acts) {
      const A = this.acts[n], D = A.getClip().duration; A.setEffectiveWeight(sum ? W[n] / sum : 0); if (!W[n]) continue;
      if (this.move && n === mv.m.clip) A.time = Math.min(D - 0.001, warp(mv.m.keys, mv.t)); else if (n === 'run' || n === 'sprint') A.time = (this.phase % 1) * D; else if (n === 'walk') A.time = ((this.phase * 0.5) % 1) * D; else if (n === 'roll') A.time = clamp((1 - this.pose.roll / 0.62) * 1.45 + 0.2, 0, D - 0.01); else if (n === 'spin') A.time = clamp((1 - this.rollT / 0.62) * D, 0, D - 0.01);
      else if (n === 'jump') A.time = this.pose.jumpSample; else if (tgt[n] || n === 'stance' || n === 'sit') A.time = (A.time + dt * (n === 'stance' ? 0.75 : n === 'sit' ? 0.4 : 1)) % D;
    }
    this.pose.evaluate();
    // the controller keeps the place, the clip keeps its shift of weight through the hips
    const H = this.bones.Hips; let hx = 0, hz = 0, fl = 0; for (const n in this.acts) { const k = sum ? W[n] / sum : 0; if (!k) continue; fl += (this.feet.floor[n] || 0) * k; const tr = this.hipTrack[n]; if (tr && tr.on) { const p = tr.i.evaluate(this.acts[n].time); hx += (p[0] - tr.x) * k; hz += (p[2] - tr.z) * k; } }
    H.position.x = clamp(hx, -0.45, 0.45); H.position.z = clamp(hz, -0.5, 0.5); { const jw = sum ? (W.jump || 0) / sum : 0; if (jw) H.position.y -= jw * (this.jumpTrack.evaluate(this.acts.jump.time)[1] - (.916+.021*ease(clamp(this.pose.clock/.36,0,1)))); }
    // body leans into every start, stop and turn
    this.form.body(dt);
    this.pose.shoulders(clamp(((W.run||0)+(W.walk||0)+(W.sprint||0))*(this.weapon?1:.72)+(W.jump||0)*.67+(W.stance||0)*(this.move?.guide?0:.49),0,1));
    this.pose.balance(dt);
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), af = dt > 0 ? ((this.motion.x - this.lvx) * sy + (this.motion.z - this.lvz) * cy) / Math.max(dt, 1 / 240) : 0; this.lvx = this.motion.x; this.lvz = this.motion.z; this.acc = damp(this.acc || 0, clamp(af, -60, 60), 9, dt);
    this.squash = damp(this.squash, 0, 6.5, dt); const on = !this.pose.flying; this.visY = on && this.onT > 0.1 && Math.abs(this.visY - this.render.y) < 0.7 ? damp(this.visY, this.render.y, 20, dt) : this.render.y; this.onT = on ? (this.onT || 0) + dt : 0;
    q.setFromAxisAngle(UP,this.pose.drawYaw+this.pose.whirl(dt));this.flat.copy(q);
    const run = clamp(this.pose.pace/11,0,1)*(this.move?0:1);
    const pitch=run*.078+this.form.lean*.31+this.pose.rush*.245+(this.move?0:clamp(this.acc*.0041,-.144,.106));
    this.pose.lean=damp(this.pose.lean,pitch,24,dt);
    q2.setFromEuler(E3.set(this.pose.lean,0,this.lean)); this.root.quaternion.copy(q).multiply(q2); this.root.updateMatrixWorld(true);
    const F = this.feet; F.floorK = fl; const base = b2.copy(this.render); base.y -= 0.885;
    F.reach=this.pose.arrival;
    const drop = F.update(dt, base, this.flat, on && (this.rollT<=0||this.back) && this.dashT <= 0 && !this.g.seated);
    this.root.position.set(this.render.x, this.visY - 0.885 - fl * F.w + drop - this.squash * .045, this.render.z); this.root.updateMatrixWorld(true); F.solve(this.flat, this.root.quaternion);
    { const U = this.g.stage.ink.u; U.pool.value.set(this.render.x, this.g.seated ? base.y : F.f[0].gy, this.render.z, this.g.seated ? 1 : F.w * 0.62); U.poolR.value = this.g.seated ? 0.62 : 0.4; }
    if(dt>0||!this.cl[0].init)this.robe.update(dt); this.form.hands(dt);this.outfit.update(dt);this.eclipse.update(dt);
    if (this.dashT > 0) { const p = this.chest(a); this.g.fx.shards.add({ x: p.x + (Math.random() - 0.5) * 0.5, y: p.y + (Math.random() - 0.5) * 1.2, z: p.z + (Math.random() - 0.5) * 0.5, vx: this.vel.x * 0.1, vy: 0, vz: this.vel.z * 0.1, size: .219 + Math.random() * .263, asp: .117, stretch: 1, life: .226, kind: Math.random() < 0.6 ? 1 : 4, g: 0 }); }
    this.visibility(); if (this.heatU) this.heatU.value = damp(this.heatU.value, this.move ? 0.7 : 0.05, 8, dt);
    this.fade = 0;
  }
}
