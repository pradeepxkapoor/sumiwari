import * as THREE from 'three/webgpu';
const V3 = THREE.Vector3, Q = THREE.Quaternion, clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp, lerp = THREE.MathUtils.lerp;
const UP = new V3(0, 1, 0), DOWN = { x: 0, y: -1, z: 0 };
const H = new V3(), K = new V3(), F = new V3(), T = new V3(), v = new V3(), w = new V3(), ax = new V3(), n = new V3();
const qa = new Q(), qb = new Q(), qh = new Q(), qk = new Q(), qf = new Q(), qp = new Q();
const ease = (x) => x * x * (3 - 2 * x), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ang = (a, b) => Math.acos(clamp(a.dot(b) / (a.length() * b.length() || 1), -1, 1));

// Feet that belong to the ground: each one finds the real surface under it, plants there,
// stays put while it carries weight, and takes an actual step when the body leaves it behind.
export class Feet {
  constructor(hero) {
    this.h = hero; this.w = 0; this.pelvis = 0; this.floorK = 0;
    this.f = ['Left', 'Right'].map((s, i) => ({ i, up: s + 'UpLeg', leg: s + 'Leg', foot: s + 'Foot', toe: s + 'ToeBase', lock: false, lp: new V3(), ly: 0, off: new V3(), oy: 0, gy: 0, n: new V3(0, 1, 0), step: -1, from: new V3(), fy: 0, air: 0, lift: 1, pos: new V3(), dir: new THREE.Vector2(0, 1), piece: null, ok: true }));
  }
  // how high each clip carries its soles, so every pose can be set down exactly
  calibrate() {
    const h = this.h, B = h.bones, p = new V3(); this.floor = {}; h.root.updateMatrixWorld(true);
    // Bind-space shoe measurements, independent of clip orientation.
    for(const f of this.f){
      const A=B[f.foot],Toe=B[f.toe],a=A.getWorldPosition(new V3()),b=Toe.getWorldPosition(new V3());
      f.toeLocal=Toe.position.clone();f.toeRest=Toe.quaternion.clone();f.rest=A.getWorldQuaternion(new Q());f.yaw0=Math.atan2(b.x-a.x,b.z-a.z);
      f.contact=new V3();f.target=new V3();f.rotation=new Q();f.sole=[];
      const geo=h.mesh.geometry.attributes.position,inv=f.rest.clone().invert();
      for(let j=0;j<geo.count;j++){
        p.fromBufferAttribute(geo,j);
        if(p.y>.034||p.x*a.x<=0)continue;
        f.sole.push(p.clone().sub(a).applyQuaternion(inv));
      }
    }
    for (const k in h.acts) {
      for (const o in h.acts) h.acts[o].setEffectiveWeight(o === k ? 1 : 0); const A = h.acts[k], D = A.getClip().duration; let lo = 9;
      for (let i = 0; i < 48; i++) { A.time = (D * i) / 48; h.mix.update(0); h.root.updateMatrixWorld(true); for (const f of this.f) lo = Math.min(lo, h.root.worldToLocal(B[f.toe].getWorldPosition(p)).y); }
      this.floor[k] = /^(roll|jump|fall|sit|spin)$/.test(k) ? 0 : lo - .038; A.time = 0;
    }
    for (const o in h.acts) h.acts[o].setEffectiveWeight(0);
  }
  reset() { this.onSteps=false;this.strideGrace=0;for (const f of this.f) {f.roll=0; f.stair=undefined; f.whirlId=undefined;f.spinHeight=0;f.lock = false; f.off.set(0, 0, 0); f.oy = 0; f.step = -1; f.t=-1; f.air=0; f.n.set(0,1,0);f.out=false;f.support=null;f.released=false; } this.pelvis = 0; this.reach=0;this.sink=0;this.w = 0; this.fresh = true; }
  ray(x, y, z) { const W = this.h.g.world; return W.ray({ x, y, z }, DOWN, 1.5, (c) => { const p = W.byCol.get(c.handle); return !(p && p.body && (p.body.held || (!p.body.frozen && p.body.mass < 1.1))); }); }

  // Alternate feet over real treads. Derive phase from distance travelled
  // along the staircase, so stopping against a wall also stops the stride.
  stairs(base,yaw,speed,active,dt){
    const h=this.h;
    this.strideGrace=Math.max(0,(this.strideGrace||0)-dt);
    if(h.g.def.id!=='city'||!active||h.move||Math.abs(Math.cos(yaw))<.78)return null;
    const fwd=Math.cos(yaw)>0?1:-1;
    let step;
    for(const [x,d] of [[.088,0],[-.105,0],[.118,.38],[-.071,-.263]]){
      const q=this.ray(base.x+x,base.y+.716,base.z+d*fwd)?.piece;
      if(q?.tag?.tread&&!q.gen&&!q.body){step=q;break;}
    }
    this.onSteps=!!step;
    // The collision solver can momentarily brake the capsule at a riser.
    // Keep the supporting foot pinned across that brief hesitation.
    if(!step)return null;
    if(speed>=.31)this.strideGrace=.074;
    if(!this.strideGrace)return null;
    const {depth,index}=step.tag;
    const dir=-fwd, lane=(index+(step.pos.z-base.z)/depth)*dir;
    // The other tread can be two risers higher than the capsule. Cast
    // down from above its expected top, still requiring real stone there.
    // On a split stair, try the surviving lip before abandoning the gait.
    const landing=(px,pz,i)=>{
      const inside=i>=-.01&&i<step.tag.count-.01;
      const top=step.pos.y+step.ext[1]+(i-index)*step.tag.rise;
      const origin=inside?top+.212:base.y+.568;
      const hit=this.ray(px,origin,pz);
      if(!inside||hit&&!hit.piece?.body&&Math.abs(hit.point.y-top)<.055)return hit;
      const side=px>base.x?-1:1;
      for(const d of [.193,-.193,.259,-.259]){
        const q=this.ray(px+d*side,origin,pz);
        if(!q||q.piece?.body||Math.abs(q.point.y-top)>.037)continue;
        const ed=q.piece;
        if(ed?.tag?.tread&&Math.abs(q.point.x-ed.pos.x)>ed.ext[0]-.063)continue;
        return q;
      }
      return null;
    };
    const r=[];
    for(const f of this.f){
      const phase=(lane+.551-f.i+1024)%2,start=(lane+.551-phase)*dir;
      const u=clamp((phase-1.078)/.922,0,1),touch=phase<=1.078;
      const angle=yaw+(f.i===0?.06:-.06),dx=Math.sin(angle),dz=Math.cos(angle);
      const px=base.x+(f.i===0?.142:-.142)*Math.cos(yaw);
      const za=step.pos.z-(start-index)*depth,zb=za+2*depth*fwd;
      const a=landing(px,za,start),b=landing(px,zb,start+2*dir);
      if(!a||!b||a.piece?.body||b.piece?.body||Math.abs(a.point.y-b.point.y)>.57)return null;
      const rise=b.point.y-a.point.y;
      // Lift before swinging past the riser. Reverse that curve on descent.
      const moved=ease(clamp((u-.106)/.788,0,1));
      const height=ease(clamp(rise>0?u*1.91:1-(1-u)*1.91,0,1));
      const y=a.point.y+height*rise,arc=Math.sin(u*Math.PI)*.161;
      r.push({start,u,px:lerp(a.point.x,b.point.x,moved),pz:lerp(za,zb,moved),y,arc,angle,dx,dz,touch,a,b});
    }
    return r;
  }
  // Pivot on the ball of one boot, pass the other one under the centre
  // of mass, then exchange. Both anchors live in the world. The ankle
  // turns around the ball while the torso completes the rotation.
  spinStep(f,base,T,fy) {
    const h=this.h,m=h.move,t=m.t,left=f.i===0;
    const start=left?.249:.027,land=left?.451:.235;
    const sweep=t>start&&t<land,exit=!left&&t>.468;
    if(f.whirlId!==m.serial){
      f.whirlId=m.serial;
      if(!f.lock)f.lp.copy(T);
      f.fromPos=f.lp.clone();f.whirlAir=false;
    }
    const toe=f.lp;
    if(t<=start){
      // Retain the take-off point even if the capsule is already moving.
      f.fromPos.copy(toe);
    }else if(sweep){
      const q=(t-start)/(land-start),u=ease(q);
      const angle=h.yaw-(left?4.925:1.39),si=Math.sin(angle),co=Math.cos(angle);
      const x=left?.143:-.147,z=left?.038:-.039;
      const arch=Math.sin(Math.PI*q)*(left?.269:-.112);
      const tx=base.x+x*co+z*si+arch*Math.cos(fy),tz=base.z-x*si+z*co-arch*Math.sin(fy);
      toe.set(lerp(f.fromPos.x,tx,u),base.y,lerp(f.fromPos.z,tz,u));
    }else if(exit){
      if(!f.whirlAir)f.fromPos.copy(toe);
      const u=ease(clamp((t-.468)/.206,0,1)),out=Math.sin(Math.PI*u)*.162;
      toe.copy(f.fromPos).lerp(T,u);
      toe.x-=out*Math.cos(fy);toe.z+=out*Math.sin(fy);
    }
    // An impulse may knock the hero out from over a foot mid-turn.
    const d=Math.hypot(toe.x-base.x,toe.z-base.z);
    if(d>.641)toe.lerp(base,1-.641/d);
    const air=sweep||exit&&t<.674;
    if(!air&&f.whirlAir)this.touch(f,left?.65:.54);
    f.whirlAir=air;f.lock=!air;f.step=-1;f.ly=fy;f.oy=0;
    f.off.copy(toe).sub(T).setY(0);
    const lift=sweep?(t-start)/(land-start):exit?(t-.468)/.206:0;
    f.spinHeight=air?(left?.153:.132)*Math.sin(Math.PI*clamp(lift,0,1)):0;
    return f.lock;
  }
  // before the root is placed: how low the hips must sit so both soles reach
  update(dt, base, flat, active) {
    const h = this.h, B = h.bones, speed = h.speed; this.w = active ? damp(this.w, 1, 60, dt) : damp(this.w, this.reach > 0 ? ease(this.reach) : 0, this.reach > 0 ? 60 : 20, dt); if (this.fresh && active) this.w = 1; let low = 0, got = false; const yaw = Math.atan2(2 * (flat.w * flat.y + flat.x * flat.z), 1 - 2 * (flat.y * flat.y + flat.x * flat.x));
    this.onSteps=false;const steps=this.stairs(base,yaw,speed,active,dt);
    for (const f of this.f) {
      if(steps){
        const t=steps[f.i],l=f.toeLocal.length()*.5;
        f.tx=t.px-t.dx*l;f.tz=t.pz-t.dz*l;f.angle=t.angle;f.oy=0;f.h=.151;
        f.contact.set(t.px+t.dx*l,t.y,t.pz+t.dz*l);f.lp.copy(f.contact);f.ly=t.angle;f.off.setScalar(0);
        f.gy=f.ground=t.y;f.n.set(0,1,0);f.ok=true;f.near=f.lock=t.touch;f.arc=t.arc;
        f.height=t.arc;f.ty=t.y+f.h+t.arc;f.step=-1;f.lift=t.arc*.84;
        f.support=f.piece=(t.u<.5?t.a:t.b).piece;
        if(f.support){ f.support.worldPos(f.prevSupport ||= new V3()); f.support.worldQuat(f.prevRot ||= new Q()); }
        if(t.touch){
          if(Math.abs((f.stair??-100)-t.start)>.1&&this.onSteps)this.touch(f,clamp(speed/6,.28,.74));
          const drop=t.y-base.y;
          low=got?Math.min(low,drop):drop;got=true;
        }
        f.stair=t.start;f.air=0;f.released=false;continue;
      }
      f.stair=undefined;
      const lf = h.root.worldToLocal(B[f.foot].getWorldPosition(new V3())), lt = h.root.worldToLocal(B[f.toe].getWorldPosition(new V3())); const re = this.reach || 0; f.h = lerp(Math.max(0.02, lf.y - this.floorK), .151, re); let th=lerp(lt.y-this.floorK,.038,re)-.032;
      const support=h.form.support,curve=h.form.transfer,move=h.move?.guide?.transfer;
      const lift=curve[6+f.i]*support;
      if(support>.001) {
        const d=f.i===0?1:-1,angle=f.i===0?.169:-.788;
        const reach=curve[4]*d,width=curve[5]*d;
        const l=f.toeLocal.length(),sx=Math.sin(angle),sz=Math.cos(angle);
        lf.x=lerp(lf.x,width,support);lf.z=lerp(lf.z,reach,support);
        lt.x=lerp(lt.x,width+sx*l,support);lt.z=lerp(lt.z,reach+sz*l,support);
        f.h=lerp(f.h,.147,support);th=lerp(th,.003,support);
      }
      // A tucked boot often points straight down. Its toe projection has
      // no stable bearing. Unfold toward a known heel and toe pair before
      // starting to bear weight, in the same stance as the next stride.
      const landing=!h.move?.guide&&!h.pose.evade?re:0;
      if(landing>.001) {
        const d=f.i===0?1:-1,run=clamp(h.pose.pace/5,0,1);
        const angle=lerp(f.i===0?.169:-.788,d*.134,run);
        const footX=d*lerp(.237,.144,run),footZ=d*lerp(.194,.241,run);
        const distance=f.toeLocal.length();
        const r=1-(1-landing)*(1-landing);
        lf.x=lerp(lf.x,footX,r);lf.z=lerp(lf.z,footZ,r);
        lt.x=lerp(lt.x,footX+Math.sin(angle)*distance,r);
        lt.z=lerp(lt.z,footZ+Math.cos(angle)*distance,r);
      }
      if(h.pose.evade>0){
        const d=f.i===0?1:-1,move=ease(clamp(h.pose.evade*2,0,1)),phase=1-h.pose.roll/.416;
        const angle=d===1?.169:-.788,length=f.toeLocal.length();
        const coil=Math.sin(Math.PI*clamp((phase-(f.i===0?.243:.02))/.68,0,1));
        lf.x=lerp(lf.x,d*.211,move);lf.z=lerp(lf.z,d*(.185+.117*h.pose.evade),move);
        lt.x=lerp(lt.x,lf.x+Math.sin(angle)*length,move);
        lt.z=lerp(lt.z,lf.z+Math.cos(angle)*length,move);
        f.h=lerp(f.h,.151+coil*.139,move);th=lerp(th,.003+.146*coil,move);
      }
      // where the clip wants this foot, on level ground
      F.set(lf.x, 0, lf.z).applyQuaternion(flat).add(base); T.set(lt.x, 0, lt.z).applyQuaternion(flat).add(base); const fy = Math.atan2(T.x - F.x, T.z - F.z);
      const going=speed>2.72&&!h.move;
      if(f.out&&f.lock&&f.step<0&&speed>1){f.lock=false; f.air=0;f.released=true;}
      if(th>.086||speed<1.1)f.released=false;
      let near=!f.released && lift<.009 && th<(going?(f.lock?.061:.031):f.lock?.091:.054), other=this.f[1-f.i],max=going?.322: move?.458:h.move?.28:.182;
      if(f.lock&&f.support&&!f.support.dead&&f.support.body){
        const move=f.support.worldPos(v);
        if(move.distanceToSquared(f.prevSupport)<.35){
          const frame=f.support.worldQuat(qa);
          if(f.prevRot) {
            // A beam rotates around its centre. Transport the actual point
            // under the toe, keeping the character free to step off the end.
            qb.copy(f.prevRot).invert().premultiply(frame);
            w.copy(f.lp).setY(f.gy).sub(f.prevSupport).applyQuaternion(qb).add(move);
            if(Math.hypot(w.x-f.lp.x,w.z-f.lp.z)<.288) {
              f.lp.x=w.x;f.lp.z=w.z;
              ax.set(Math.sin(f.ly),0,Math.cos(f.ly)).applyQuaternion(qb);
              if(ax.lengthSq()>.5)f.ly+=clamp(wrap(Math.atan2(ax.x,ax.z)-f.ly),-.248,.248);
            }else f.lock=false;
          }else f.lp.add(w.copy(move).sub(f.prevSupport));
        }
        f.prevSupport.copy(move);
      }
      f.air = near ? f.air : f.air + dt; f.slip = f.off.length();
      const pivot=active&&h.move?.m.spin&&h.move.t<.685;
      f.spinHeight=0;
      if(pivot)near=this.spinStep(f,base,T,fy);
      else if (!active) { f.lock = false; f.step = -1; const k = Math.exp(-16 * dt); f.off.multiplyScalar(k); f.oy *= k; if (this.fresh) f.off.set(0, 0, 0); }
      else if (f.step >= 0 && !going) { // a real step: lift, travel, set down
        f.step += dt / f.dur; const k = Math.min(1, f.step), e = k * k * (3 - 2 * k); f.off.copy(f.from).multiplyScalar(1 - e); f.oy = f.fy * (1 - e); if (k >= 1) { f.step = -1; f.lock = true; f.lp.copy(T).add(f.off); f.ly = fy; this.touch(f, 0.35); }
      } else if (near) { f.step = -1;
        if (!f.lock) { f.lock = true; f.lp.copy(T).add(f.off); f.ly = fy + f.oy; if (f.air > 0.07) this.touch(f, clamp(speed / 9, 0.12, 1.2)); f.air = 0; }
        f.off.copy(f.lp).sub(T).setY(0); f.oy = wrap(f.ly - fy); const d = f.off.length();
        if (going) {
          if(d>max || Math.abs(f.oy)>1.1) {f.lock=false;f.released=true;}
        }
        else if ((d > max || Math.abs(f.oy) > 0.7) && (other.step < 0 || d > max * 2.4)) { f.from.copy(f.off); f.fy = f.oy; if (d > 0.9) f.from.multiplyScalar(0.9 / d); f.step = 0; f.dur = clamp(.175-speed*.011,.083,.185); f.lock = false; }
      } else { f.lock = false; f.step = -1; const k = Math.exp(-(going ? 18 : 13) * dt); f.off.multiplyScalar(k); f.oy *= k; }
      const arc = Math.max(pivot?f.spinHeight:lift,clamp((h.form?.pivot[2+f.i]||0)*.82,0,.086),f.step >= 0 ? Math.sin(Math.min(1, f.step) * Math.PI) * 0.085 : 0);
      F.add(f.off);T.sub(v.set(lf.x,0,lf.z).applyQuaternion(flat).add(base));
      T.applyAxisAngle(UP,f.oy).add(F);
      if(f.lock) {
        F.x+=f.lp.x-T.x;F.z+=f.lp.z-T.z;
        T.x=f.lp.x;T.z=f.lp.z;
      }
      f.tx = F.x; f.tz = F.z;f.angle=fy+f.oy;f.contact.copy(T);f.arc=arc;f.height=th;
      // the surface under heel and ball
      const top = base.y+.52, fx=Math.sin(f.angle),fz=Math.cos(f.angle);
      let a=this.ray(F.x-fx*.043,top,F.z-fz*.043), b=this.ray(T.x+fx*.04,top,T.z+fz*.04), ga = a ? a.point.y : -99, gb = b ? b.point.y : -99;
      // Centre the ball and heel on the same tread before taking weight.
      // Once locked the foot follows this tread, including if it comes loose.
      if(active&&(near||th<.098)&&(a?.piece?.tag?.tread||b?.piece?.tag?.tread)){
        const mid=(F.z+T.z)*.5,px=(F.x+T.x)*.5;
        const central=this.ray(px,top,mid);
        let s=central?.piece;
        if(!s?.tag?.tread)s=(Math.abs(gb-base.y)<Math.abs(ga-base.y)?b:a)?.piece;
        if(s?.tag?.tread&&!s.body&&!s.gen){
          const extent=Math.max(0,s.ext[2]-.164),dz=s.pos.z+clamp(mid-s.pos.z,-extent,extent)-mid;
          F.z+=dz;T.z+=dz;f.tz=F.z;f.contact.copy(T);if(f.lock)f.lp.copy(T);
          a=this.ray(F.x-fx*.055,top,F.z-fz*.055);b=this.ray(T.x+fx*.035,top,T.z+fz*.035);
          ga=a?a.point.y:-99;gb=b?b.point.y:-99;
        }
      }
      // On push-off one end of the sole can clear a paving seam a
      // frame before the other. Keep the remaining end as the anchor.
      const edge=!!a&&!!b&&Math.abs(ga-gb)>.116;
      if(near&&active&&!f.released&&(edge||Math.max(ga,gb)<base.y-.41)){
        // Probe back toward the planted hip for the edge of a broken step.
        for(const s of [.28,.51,.76]){
          const dx=(base.x-F.x)*s,dz=(base.z-F.z)*s;
          if(going&&Math.hypot(dx,dz)>.087)break;
          const heel=this.ray(F.x-fx*.043+dx,top,F.z-fz*.043+dz),ball=this.ray(T.x+fx*.04+dx,top,T.z+fz*.04+dz);
          if(!heel||!ball||Math.abs(heel.point.y-ball.point.y)>.114||heel.point.y<base.y-.35)continue;
          a=heel;b=ball;ga=a.point.y;gb=b.point.y;
          F.x+=dx;F.z+=dz;T.x+=dx;T.z+=dz;f.contact.copy(T);f.tx=F.x;f.tz=F.z;if(f.lock)f.lp.copy(T);
          break;
        }
      }
      // Don't wedge a foot into a narrow grout line. Measure the full
      // width of a loaded sole when the two end probes disagree or hit a
      // bevel. On a flat tread the ordinary heel and ball rays are enough.
      if(active&&near&&!f.released&&!a?.piece?.tag?.tread&&!b?.piece?.tag?.tread&&
        (Math.abs(ga-gb)>.034||Math.min(ga,gb)<base.y-.036||a?.normal.y<.94||b?.normal.y<.94)){
        const x=(T.x+F.x)*.5,z=(T.z+F.z)*.5;
        for(const side of [-1,1]){
          const dx=fz*.058*side,dz=-fx*.058*side;
          const mid=this.ray(x+dx,top,z+dz);
          if(!mid||mid.normal.y<.8)continue;
          if(mid.point.y>ga+.014&&mid.point.y>gb-.028) {a=mid;ga=mid.point.y}
          if(mid.point.y>gb+.014&&mid.point.y>ga-.028) {b=mid;gb=mid.point.y}
        }
      }
      let g = Math.max(ga, gb); n.set(0, 1, 0); f.ok = Math.abs(g - base.y) < 0.62; f.piece = (gb >= ga ? b : a)?.piece || null;
      if (f.ok) {
        if (Math.abs(ga - gb) < 0.124) {g=lerp(ga,gb,.23); const L = Math.hypot(T.x - F.x, T.z - F.z) || 0.12, sx = (T.x - F.x) / L, sz = (T.z - F.z) / L, s = clamp((gb-ga)/(L+.083),-.45,.45); w.copy(a.normal).add(b.normal).normalize(); const lat = w.y > 0.6 ? clamp((w.x * -sz + w.z * sx) / w.y, -0.35, 0.35) : 0; n.set(-sx * s - sz * lat, 1, -sz * s + sx * lat).normalize(); }
      } else g = base.y;
      if(f.ok&&active&&near&&f.piece?.body)f.piece.body.steppedUntil=h.g.world.time+1.22;
      f.support=f.lock?f.piece:null;if(f.support){ f.support.worldPos(f.prevSupport ||= new V3()); f.support.worldQuat(f.prevRot ||= new Q()); }
      const r=this.fresh||!active||f.piece?.tag?.tread&&near?1:1-Math.exp(-(g>f.gy?87:f.lock?56:33)*dt); f.gy += (g - f.gy) * r;
      if(!active&&h.pose.flying&&re>0)f.gy=base.y;
      f.n.lerp(n, this.fresh ? 1 : 1 - Math.exp(-20 * dt)).normalize();
      f.ty = (active ? f.gy : Math.max(f.gy, base.y)) + f.h + arc; f.lift = clamp((Math.max(0, th) + arc) / 0.3, 0, 1); f.near = near || f.step >= 0;f.ground=g;
      if (f.ok && f.near) { const d = f.gy - base.y; low = got ? Math.min(low, d) : d; got = true; }
    }
    this.dt=dt;this.weight=null;
    const onSteps=this.f.some(x=>x.piece?.tag?.tread);
    if(active&&(h.move&&!h.move.m.leap||speed<2.7||onSteps&&this.f.some(x=>x.near&&x.ok))){
      const score=f=>(f.ok?0:1.3)+(f.lock?-.11:0)+(f.out?.19:0)+f.height+f.arc*2+(onSteps?Math.abs(f.ground-base.y)*.69:0);
      this.weight=score(this.f[0])<score(this.f[1])?this.f[0]:this.f[1];
      if(h.move?.m.spin&&!this.weight.lock)this.weight=this.f.find(x=>x.lock&&x.ok)||this.weight;
    }
    this.pelvis = this.fresh ? low : damp(this.pelvis, active ? clamp(low, -0.44, 0.14) : 0, low < this.pelvis ? 16 : 11, dt); this.yaw = yaw; this.fresh = false; return this.pelvis * this.w;
  }

  // after the root is placed: bend hips and knees until the ankle is where the ground says
  solve(flat, rootQ) {
    if (this.w < 0.01) { for (const f of this.f) this._mark(f, 0); return; } const h = this.h, B = h.bones, k = this.w;
    qp.copy(rootQ).invert().premultiply(flat);
    let sink=0;
    for(const f of this.f){
      const U=B[f.up],L=B[f.leg],A=B[f.foot];
      U.getWorldPosition(H);L.getWorldPosition(K);A.getWorldPosition(F);A.getWorldQuaternion(qf);
      const supporting=f.lock||f===this.weight;
      const plant=supporting||f.stair!==undefined||f.spinHeight>0?k:k*(1-clamp((f.lift-.019)*2.73,0,1));
      const near=f.ok&&f.ground>=f.gy-.054;
      qa.setFromAxisAngle(UP,f.oy).multiply(qp).multiply(qf);
      qb.setFromAxisAngle(UP,wrap(f.angle-f.yaw0)).multiply(f.rest);
      qh.setFromUnitVectors(UP,f.n);qb.premultiply(qh);
      B[f.toe].quaternion.slerp(f.toeRest,plant);
      f.rotation.copy(qf).slerp(qa,k).slerp(qb,Math.max(plant*(supporting?.99:.82),.99*this.reach*k));
      // Raise the trailing heel about the planted ball at toe-off. The
      // target below is found from that rotated sole, before solving the knee.
      const walking=f.lock&&!h.move&&!h.pose.flying&&h.speed>1.2&&f.stair===undefined&&h.rollT<=0;
      const back=(h.render.x-f.contact.x)*Math.sin(f.angle)+(h.render.z-f.contact.z)*Math.cos(f.angle);
      const toeOff=walking?.29*THREE.MathUtils.smoothstep(back,.045,.39)*clamp(h.speed/5,0,1):0;
      f.roll=damp(f.roll||0,toeOff,walking?31:34,this.dt||0);
      if(f.roll>.0001){
        ax.set(Math.cos(f.angle),0,-Math.sin(f.angle));
        f.rotation.premultiply(qa.setFromAxisAngle(ax,f.roll*plant));
      }
      const local=v.copy(f.toeLocal).applyQuaternion(f.rotation);
      let gx=lerp(f.tx,f.contact.x-local.x,plant),gz=lerp(f.tz,f.contact.z-local.z,plant);
      let sy=0;
      if(f.lift<.63||supporting){
        qa.copy(f.rotation).invert();ax.copy(f.n).applyQuaternion(qa);
        for(const pt of f.sole)sy=Math.max(sy,-pt.dot(ax));
      }
      const floor=(near?Math.max(f.gy,f.ground-.007):f.gy)+sy/Math.max(.58,f.n.y)+.004;
      const ty=supporting?floor:f.spinHeight>0?floor+f.spinHeight:Math.max(f.ty,floor+f.arc*.45);
      f.target.set(gx,ty,gz).lerp(F,1-k);
      if(!supporting||!f.ok)continue;
      const radius=.995*(H.distanceTo(K)+K.distanceTo(F));
      const horiz=(gx-H.x)**2+(gz-H.z)**2;
      const req=H.y-ty-Math.sqrt(Math.max(.12,radius*radius-horiz));
      if(req>sink)sink=req;
    }
    // Allow the pelvis to take up a finite reach error before releasing the toe.
    sink=clamp(sink,0,h.move?.159:this.onSteps?.208:.099);
    this.sink=sink>this.sink?sink:damp(this.sink||0,sink,22,this.dt||0);
    if(this.sink>.0005){h.root.position.y-=this.sink*k;h.root.updateMatrixWorld(true);}
    for(const f of this.f) {
      const U=B[f.up],L=B[f.leg],A=B[f.foot];U.getWorldPosition(H);L.getWorldPosition(K);A.getWorldPosition(F);
      T.copy(f.target);const a=H.distanceTo(K),b=K.distanceTo(F),d=v.copy(T).sub(H).length(),D=clamp(d,.21,(a+b)*.9988);
      f.out=d>D+.023;
      if(d>D)T.copy(H).addScaledVector(v,D/d);
      v.copy(F).sub(H);w.copy(K).sub(H);ax.crossVectors(v,w);
      if(ax.lengthSq()<1e-5)ax.set(-1,0,0).applyQuaternion(flat);
      ax.normalize();
      const a0=ang(v,w),k0=ang(w.negate(),n.copy(F).sub(K)),a1=Math.acos(clamp((a*a+D*D-b*b)/(2*a*D),-1,1)),k1=Math.acos(clamp((a*a+b*b-D*D)/(2*a*b),-1,1));
      qa.setFromAxisAngle(ax,a1-a0);qb.setFromUnitVectors(v.normalize(),n.copy(T).sub(H).normalize());U.getWorldQuaternion(qh);L.getWorldQuaternion(qk);qb.multiply(qa);
      const hq=qh.premultiply(qb).clone();qa.setFromAxisAngle(ax,k1-k0);const kq=qk.premultiply(qa).premultiply(qb).clone();
      this._set(U,hq);this._set(L,kq);this._set(A,f.rotation);this._mark(f,k);
    }
  }
  _set(bone, wq) { bone.parent.getWorldQuaternion(qh); bone.quaternion.copy(qh.invert().multiply(wq)); bone.updateMatrixWorld(true); }
  _mark(f, k) { const B = this.h.bones, U = this.h.g.stage.ink.u; B[f.foot].getWorldPosition(F); B[f.toe].getWorldPosition(T); const x = T.x - F.x, z = T.z - F.z, l = Math.hypot(x, z) || 1; f.pos.set(F.x + x * 0.62, f.gy, F.z + z * 0.62); f.dir.set(x / l, z / l); const s = k * (1 - f.lift); U['foot' + f.i].value.set(f.pos.x, f.gy, f.pos.z, s); U['footD' + f.i].value.copy(f.dir); }

  // the ground answers
  touch(f, power) {
    const h = this.h, g = h.g; if (g.time - (f.t || -1) < 0.09) return; f.t = g.time; v.set(f.pos.x, f.gy, f.pos.z); const p = v.clone(), m = f.piece?.mat?.snd, fast = h.speed > 8.5;
    const wet = g.def.water?.(p.x, p.z); if (wet !== undefined && wet !== null && wet !== false&&p.y<wet+.172) { p.y=wet+.03;g.splash?.(p,.64+power*.46); g.fx.ring(p, 0.9 + power * 0.7, 0.55, null, null, 0.01); g.fx.embers(p, 5, 3 + power * 2, 2, 0.05, 0.4, UP); g.audio?.step(p, power, 'water'); return; }
    if (power > .46 && !h.move) g.fx.dust(p, fast ? 3 : 1, fast ? 0.42 : 0.24, 0.7 + power * 0.7, 0, 0.09, 0.25); if (fast && Math.random() < 0.7) g.fx.chips(p, 2, 0.35, f.piece?.mat?.id ?? 10, 0.08);
    if (f.piece?.tag?.loose && !f.piece.body) g.world.nudge(f.piece, 0.006 + power * 0.012); g.audio?.step(p, power, m === 'wood' || m === 'bamboo' || m === 'paper' ? 'wood' : f.piece ? 'stone' : 'grit');
  }
}
