import * as THREE from 'three/webgpu';
const V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp;
const n1 = (t) => Math.sin(t * 1.0) * 0.5 + Math.sin(t * 2.3 + 1.3) * 0.3 + Math.sin(t * 4.1 + 0.7) * 0.2;

// Third-person camera with weight: it leads the run, braces for hits and never clips a wall
export class Cam {
  constructor(game) { this.g = game; this.c = game.stage.camera; this.yaw = Math.PI; this.pitch = -0.08; this.dist=3.28;this.want=3.28; this.tr = 0; this.fk = 0; this.fov = 58; this.fovK = 0; this.roll = 0; this.pivot = new V3(); this.lead = new V3(); this.pos = new V3(); this.mode = 'play'; this.flick = []; this.side = .62; this.punch = new V3(); this.sens = 1; this.shakeAmt = 1; this.free = { p: new V3(), v: new V3(), yaw: 0, pitch: 0, roll: 0, fov: 50 }; }
  look(dx, dy, t) { if (this.mode === 'free') { const f = this.free, k = 0.0019 * this.sens * f.fov / 58; f.yaw -= dx * k; f.pitch = clamp(f.pitch - dy * k, -1.5, 1.5); return; } const k = 0.0021 * this.sens; this.yaw -= dx * k; this.pitch = clamp(this.pitch - dy * k, -1.15, 1.05); this.flick.push([t, dx, dy]); while (this.flick.length && t - this.flick[0][0] > 170) this.flick.shift(); }
  // which way the hand just moved: this becomes the angle of the cut
  swipe(t) { let x = 0, y = 0; for (const f of this.flick) if (t - f[0] < 170) { x += f[1]; y += f[2]; } return Math.hypot(x, y) > 14 ? { x, y: -y } : null; }
  dir(out = new V3(), p = this.pitch) { return out.set(Math.sin(this.yaw) * Math.cos(p), Math.sin(p), Math.cos(this.yaw) * Math.cos(p)); }
  right(out = new V3()) { return out.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw)); }
  shake(k) { this.tr = Math.min(0.75, Math.max(this.tr, k * .53 * this.shakeAmt)); }
  kick(f, back = 0) { this.fovK = clamp(this.fovK + f * 0.277,-2.75,2.75); this.punch.z = clamp(this.punch.z + back * .49 * this.shakeAmt, -0.2, 0.2); }
  snap() { this.pivot.copy(this.g.hero.pos); this.pivot.y += 0.42; this.lead.set(0, 0, 0); this.cur = this.dist;this.shoulderLeft=1;this.impactFollow=0;this.leapFloor=null; }
  aim(max=160,includeHeld=false,anchor=false) {
    const world=this.g.world;
    const visible=col=>{
      const b=world.byCol.get(col.handle)?.body;
      if(!b)return true;
      if(b.gone||(!includeHeld&&b.held))return false;
      // A volley targets the structure under the reticle. Do not let a
      // pebble passing in front of the camera divert the entire volley.
      return !anchor||b.frozen||b.sleep||(b.pieces.size>12&&b.v.lengthSq()<2.56);
    }; if (this.force) { const s = this.g.hero.chest(), d = this.force.clone().sub(s), L = d.length(); d.normalize(); const r = this.g.world.ray(s.addScaledVector(d, 0.8), d, Math.min(max,L+6),visible); return r ? { point: r.point, piece: r.piece, normal: r.normal, dist: r.t } : { point: this.force.clone(), piece: null, normal: new V3(0, 1, 0), dist: L }; } const o = this.pos, d = this.dir(), w = this.g.world, h = this.g.hero; const skip = Math.max(0.5, this.cur * 0.9), s = o.clone().addScaledVector(d, skip); const r = w.ray(s,d,max,visible); if (r) return { point: r.point, piece: r.piece, normal: r.normal, dist: r.t + skip }; return { point: s.addScaledVector(d, max * 0.6), piece: null, normal: new V3(0, 1, 0), dist: max }; }
  update(dt, real) {
    const c = this.c, h = this.g.hero, t = this.g.real; this.tr = Math.max(0, this.tr - real * 2.1); const s = this.tr * this.tr; this.fovK = damp(this.fovK, 0, 6, real); this.punch.multiplyScalar(Math.exp(-9 * real));
    const guard=this.g.stage.ink.u.guard.value;
    guard.w=0;
    if (this.mode === 'free') { const f = this.free; c.position.copy(f.p); c.rotation.set(0, 0, 0); const d = new V3(Math.sin(f.yaw) * Math.cos(f.pitch), Math.sin(f.pitch), Math.cos(f.yaw) * Math.cos(f.pitch)); c.up.set(0, 1, 0); c.lookAt(d.add(f.p)); c.rotateZ(f.roll); this.setFov(f.fov); this.pos.copy(f.p); c.updateMatrixWorld(); return; }
    if (this.mode === 'script') { this.script?.(c, dt, real); if (s > 0) { const T = t * 15; c.rotateX(n1(T + 40) * s * 0.02); c.rotateY(n1(T) * s * 0.014); c.rotateZ(n1(T + 90) * s * 0.008); } this.pos.copy(c.position); c.updateMatrixWorld(); return; }
    const sp = clamp(h.speed / 11, 0, 1), P = h.render;
    const leap=!!h.move?.m.leap,slam=leap||h.move?.name==='h_slam';
    if(leap)this.leapFloor??=P.y;else this.leapFloor=null;
    const relief=leap?.91:.76;
    const dropping=!h.grounded&&h.vel.y<-.48;
    this.impactFollow=damp(this.impactFollow,slam?clamp((h.move.t-.141)*3.1,0,1)*clamp((1.003-h.move.t)*3.766,0,1):0,11.41,dt);
    const follow=leap?Math.min(1.28,Math.max(0,P.y-this.leapFloor))*.364:0;
    const tgt=new V3(P.x,P.y+.414-(h.w.sit||0)*.536-follow-(leap?.571:.354)*this.impactFollow-clamp(this.pitch*relief,0,.325),P.z);
    // Look a little way down the falling path. Feet reaching a step still get
    // the softer low-pass filter. A true landing catches up before the hit.
    if(dropping)tgt.y+=clamp(h.vel.y*.027,-.473,0);
    this.pivot.x=damp(this.pivot.x,tgt.x,30,dt);
    this.pivot.z=damp(this.pivot.z,tgt.z,30,dt);
    const gain=dropping?(leap?26.8:18.1):h.grounded?(h.landT<.169?17.86:6.5):10.2;
    this.pivot.y=damp(this.pivot.y,tgt.y,gain,dt);
    if(this.pivot.distanceToSquared(tgt)>100)this.pivot.copy(tgt);
    guard.set(P.x,P.y+.203,P.z,h.hidden?0:1);
    this.lead.x = damp(this.lead.x, h.motion.x * .026, 6, dt); this.lead.z = damp(this.lead.z, h.motion.z * .026, 6, dt);
    const d = this.dir(), r = this.right(); this.dist = damp(this.dist, (this.g.engaged ? Math.min(this.want, 3.15) : this.want) + sp * 0.25 + (h.dashT>0?.4:0)+this.impactFollow*(leap?.351:.143)+Math.max(0, -this.pitch - 0.5) * -1.2, 5, real); this.sideC = damp(this.sideC ?? this.side, this.side, 5, real);
    const w=this.g.world;
    const obstacle=col=>{
      const p=w.byCol.get(col.handle);
      return !p||(!p.tag?.stem&&p.mat.id!==9&&p.vol>.021&&(!p.body||p.vol>.6&&p.body.frozen));
    };
    const centre=this.pivot.clone().add(this.lead);centre.y+=.18;
    const back=d.clone().negate(),side=this.sideC*clamp((this.cur??3.28)*.472,.234,1);
    // First cast from the spine to the shoulder. With the shoulder already
    // inside a doorway a single backwards ray starts behind the jamb.
    const reach=Math.abs(side),arm=side<0?r.clone().negate():r;
    const sideWall=w.ray(centre,arm,reach+.18,obstacle);
    const available=sideWall?clamp((sideWall.t-.18)/Math.max(reach,.001),0,1):1;
    this.shoulderLeft=Math.min(available,damp(this.shoulderLeft??1,available,6.97,real));
    const base=centre.clone().addScaledVector(r,side*this.shoulderLeft);
    let L=this.dist;
    const hit=w.ray(base,back,L+.36,obstacle);
    if(hit)L=Math.min(L,Math.max(.948,hit.t-.253));
    // Catch the inside of a corner too, without snapping in for loose splinters.
    const hyp=back.clone().multiplyScalar(L).addScaledVector(r,side*this.shoulderLeft);
    const ray=hyp.length(),inside=w.ray(centre,hyp.normalize(),ray+.213,obstacle);
    if(inside)L=Math.min(L,Math.max(1.013,(inside.t-.219)*L/ray));
    this.cur=L<(this.cur??L)?Math.min(L+.14,damp(this.cur,L,31,real)):damp(this.cur??L,L,4.53,real);
    this.pos.copy(base).addScaledVector(back, this.cur + this.punch.z); const gy=Math.max(this.g.def.id==='obsidian'?-.086:-999,this.g.fx.height(this.pos.x,this.pos.z)+.25); if (this.pos.y < gy) this.pos.y = gy; c.position.copy(this.pos); c.up.set(0, 1, 0); c.lookAt(this.pos.clone().add(d)); this.roll = damp(this.roll, -h.lean * .023 * this.shakeAmt, 5, real);
    const T = t * 15; c.rotateX(n1(T + 40) * s * 0.022); c.rotateY(n1(T) * s * 0.015); c.rotateZ(this.roll + n1(T + 90) * s * 0.008); this.setFov(this.fov + sp * 4 + this.fovK); c.updateMatrixWorld();
  }
  setFov(f) { f = clamp(f, 8, 110); if (Math.abs(this.c.fov - f) > 0.02) { this.c.fov = f; this.c.updateProjectionMatrix(); } }
}
