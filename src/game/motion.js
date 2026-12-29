import {Vector3, Quaternion, MathUtils} from 'three/webgpu';

const {damp,lerp,clamp}=MathUtils;
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
const up=new Vector3(0,1,0),down=new Vector3(0,-1,0);
const a=new Vector3(),b=new Vector3(),q=new Quaternion(),inv=new Quaternion();
const sideAxis=new Vector3(0,0,1),tiltAxis=new Vector3(1,0,0);
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));

// Some imported cycles contain almost a frame of travel between their
// endpoints. Spread only that small mismatch across the neighbouring keys.
// Both sides then agree exactly, even when the display skips over the seam.
export function closeStride(clip) {
  const midpoint=new Quaternion(),begin=new Quaternion(),end=new Quaternion(),offset=new Quaternion();
  for(const tr of clip.tracks) {
    const n=tr.times.length,last=n-1,stride=tr.getValueSize(),raw=tr.values;
    if(n<5)continue;
    const width=Math.min(5,Math.max(2,Math.floor(n*.18)));
    if(stride===4){
      begin.fromArray(raw,0);end.fromArray(raw,last*4);
      midpoint.copy(begin).slerp(end,.5);
      for(const edge of [0,last]){
        offset.copy(edge===0?begin:end).invert().premultiply(midpoint);
        for(let i=0;i<width;i++){
          const pos=(edge===0?i:last-i)*4;
          q.identity().slerp(offset,1-smooth(i/width)).multiply(inv.fromArray(raw,pos)).normalize().toArray(raw,pos);
        }
      }
    }else if(stride===3&&tr.name.endsWith('.position')){
      for(let j=0;j<stride;j++){
        const delta=.5*(raw[last*3+j]-raw[j]);
        for(let i=0;i<width;i++){
          const off=delta*(1-smooth(i/width));
          raw[i*3+j]+=off;raw[(last-i)*3+j]-=off;
        }
      }
    }
  }
}

// The animator holds a local pose. Foot locks, grips and bracing live on the
// displayed pose only. The mixer may omit any track it considers unchanged,
// especially when two display frames lie in the same physics tick.
export class Motion {
  constructor(hero) {
    this.h=hero;
    this.base=Object.values(hero.bones).map(j=>({j,p:j.position.clone(),r:j.quaternion.clone()}));
    this.reset();
  }
  reset(){
    this.launched=false;this.flying=false;this.arrival=0;this.clock=0;this.jumpSample=.565;
    this.previousYaw=this.h.yaw;this.drawYaw=this.h.yaw;
    this.tip=this.bank=this.load=this.drive=this.weaponSway=this.recoil=this.recoilSpeed=0;
    this.twist=this.breath=this.settle=this.lift=0;
    this.sweep=0;this.previousRoll=0;this.roll=0;this.lean=0;this.rush=0;
    this.pace=0;this.evade=0;this.steering=0;this.sign=1;this.touching=false;
  }
  evaluate() {
    for(const {j,p,r} of this.base){j.position.copy(p);j.quaternion.copy(r)}
    this.h.mix.update(0);
    for(const {j,p,r} of this.base){p.copy(j.position);r.copy(j.quaternion)}
  }
  launch(again) {
    if(!again){this.jumpSample=.565;this.clock=0}
    this.arrival=0;this.launched=true;this.touching=false;
    const f=this.h.feet;
    f.reach=0;
    for(const foot of f.f){foot.lock=false;foot.step=-1;foot.support=null;foot.released=false;}
  }
  // Estimate time to contact from real clearance, vertical speed and gravity.
  // A ledge near the head must never trigger a landing. Probe along the flight
  // path as well as immediately under the capsule.
  approach() {
    const h=this.h;
    if(h.vel.y>-.45)return 0;
    const y=h.render.y-.885,v=-h.vel.y,g=32*Math.max(.25,h.g.world.gravity);
    const predicted=Math.min(10,v*.25+.5*g*.25*.25+.18);
    let at=1;
    for(const dt of [0,.092]){
      const origin=a.set(h.render.x+dt*h.motion.x,y+.18,h.render.z+dt*h.motion.z);
      const hit=h.g.world.ray(origin,down,predicted+.18,c=>{
        const piece=h.g.world.byCol.get(c.handle),body=piece?.body;
        return !body||!body.held&&(body.frozen||body.mass>=1.1);
      });
      if(!hit||hit.normal?.y<.45)continue;
      const d=Math.max(0,y-hit.point.y);
      const time=2*d/(Math.sqrt(v*v+2*g*d)+v);
      if(dt>0&&time<.047)continue;
      at=Math.min(at,time);
    }
    return smooth((.228-at)/.21);
  }
  advance(dt,alpha){
    const h=this.h;
    this.drawYaw=this.previousYaw+wrap(h.yaw-this.previousYaw)*alpha;
    this.roll=lerp(this.previousRoll,h.rollT,alpha);
    this.evade=h.back&&this.roll>0?Math.sin(Math.PI*(1-this.roll/.416)):0;
    this.pace=damp(this.pace,Math.min(11.5,h.speed),h.speed>this.pace?23:20,dt);
    this.rush=damp(this.rush,h.dashT>0?1:0,h.dashT>0?19:15,dt);
    const was=this.flying;
    // Physics can touch down a tick before the interpolated mesh. Keep
    // reaching until the visible ankle actually reaches the landing.
    this.touching=was&&h.grounded&&h.render.y-h.pos.y>.022;
    this.flying=this.touching||!h.grounded&&(this.launched||h.air>.058||!!h.move?.m.leap);
    if(!this.flying){
      if(was) {
        this.launched=false;
        this.arrival=1;
        if(!h.move&&h.speed>2.2)h.phase=.32;
      }
      this.arrival=damp(this.arrival,0,12.8,dt);
      if(this.arrival<.002)this.arrival=0;
      this.clock=0;
      return;
    }
    if(!was)this.jumpSample=this.launched ? .565 : .78;
    this.clock+=dt;
    const near=this.touching?1:this.approach();
    this.arrival=near>=this.arrival?near:damp(this.arrival,near,23,dt);
    // Keep the knees tucked at the apex. A second impulse renews the lift
    // without ever passing back through the standing clip.
    const boost=h.jumps===2?smooth(1-Math.abs(h.jumpT-.137)/.14):0;
    const float=lerp(.565,.822,smooth(this.clock/.342))-.066*boost;
    const dest=lerp(float,1.045,this.arrival);
    this.jumpSample+=clamp(dest-this.jumpSample,-1.34*dt,1.86*dt);
  }
  // The greatsword's single intentional revolution must also end cleanly
  // when a jump, a dash or a tool switch cancels the move mid-swing.
  whirl(dt){
    const swing=this.h.move;
    if(swing?.m.spin)this.sweep=clamp((swing.t-.2)*2,0,1);
    else if(this.sweep>0&&this.sweep<1){
      this.sweep=clamp(this.sweep+(this.sweep<.16?-1:1)*dt*2.55,0,1);
    }else this.sweep=0;
    return -Math.PI*2*smooth(this.sweep);
  }
  face(dt,goal) {
    const h=this.h;
    if(goal==null){
      h.form.turn=null;h.form.pivot.fill(0);
      this.steering=0;
      h.lean=damp(h.lean,0,12,dt);
      return;
    }
    let d=wrap(goal-h.yaw);
    // Do not alternate the side of a half-turn as the stick crosses its axis.
    if(Math.abs(d)>Math.PI-.105&&Math.abs(this.steering)>.4)d=Math.abs(d)*this.sign;
    if(Math.abs(d)>.19)this.sign=Math.sign(d);
    const shift=h.form.turning(dt,d);
    const limit=h.move?22:h.grounded?14.74:10.72;
    const drive=shift??d*(1-Math.exp(-(h.move?28:15.3)*dt));
    const rate=clamp(drive/dt,-limit,limit);
    const change=(h.move?750:293)*dt;
    this.steering+=clamp(rate-this.steering,-change,change);
    if(this.steering*d<0)this.steering=0;
    h.yaw+=clamp(this.steering*dt,-Math.abs(d),Math.abs(d));
    h.lean=damp(h.lean,clamp(-d*.34*Math.min(1,h.speed/7),-.213,.213),10,dt);
  }
  impact(strength,side){
    this.recoilSpeed=clamp(this.recoilSpeed+strength*7.8,-3,11);
    this.handSide=side;
  }
  // Counterbalance about the planted leg. The legs are solved after
  // these shifts, so a locked toe stays fixed as the pelvis passes over it.
  // The impulse is from a real blade collision. Empty air has no recoil.
  balance(dt){
    const h=this.h,B=h.bones,feet=h.feet.f,air=this.flying;
    const on=h.rollT<=0&&h.dashT<=0&&!h.g.seated&&!h.hidden;
    const step=on&&!h.move?1:0;
    const run=smooth((this.pace-.46)/8.6);
    const yaw=this.drawYaw;
    const speed=Math.sin(yaw)*h.motion.x+Math.cos(yaw)*h.motion.z;
    const lateral=Math.cos(yaw)*h.motion.x-Math.sin(yaw)*h.motion.z;
    const turn=clamp(this.steering/10,-1,1),walk=step*(air?.19:1);
    const trail=clamp((feet[0].gy-feet[1].gy)*.62,-.195,.195)||0;
    const stride=(h.phase||0)*Math.PI*2,shift=Math.sin(stride+1.3);
    const weight=(feet[0].lock?1:0)-(feet[1].lock?1:0);
    const support=weight*.54+shift*.46;
    this.drive=damp(this.drive,walk*clamp((speed-this.pace)*.013-.00146*(h.acc||0),-.082,.092),17,dt);
    this.load=damp(this.load,walk*run*support,25,dt);
    this.bank=damp(this.bank,walk*clamp(turn*.11+trail*1.32-.019*lateral,-.25,.25),15,dt);
    this.twist=damp(this.twist,step*(turn*.277-.075*run*shift),18,dt);
    this.weaponSway=damp(this.weaponSway,walk*run*shift,15,dt);
    this.lift=damp(this.lift,step*clamp((air?.865:run*.57)+(h.dashT>0?.3:0),0,1),13,dt);
    const carry=h.g.powers.held[0]?.b;
    this.settle=damp(this.settle,carry?Math.min(1,Math.sqrt(carry.mass)*.214):0,9,dt);
    this.breath=damp(this.breath,walk*(1-run)*Math.sin(h.g.time*2.32),7,dt);
    const fall=air?this.arrival:0;
    const landing=!air&&h.landT<.32?Math.sin(h.landT*9.815)*Math.min(h.squash||0,1):0;
    this.tip=damp(this.tip,step*(.086*fall-.19*landing)+this.settle*.081,19,dt);
    // Exact damped sinusoid, stable under slow motion and a missed frame.
    const rate=20,lambda=14,r=this.recoil,vel=this.recoilSpeed;
    const C=Math.cos(rate*dt),S=Math.sin(rate*dt),k=Math.exp(-lambda*dt);
    this.recoil=k*(r*C+(vel+lambda*r)*S/rate);
    this.recoilSpeed=k*(vel*C-((rate*rate+lambda*lambda)*r+lambda*vel)*S/rate);
    const recoil=this.recoil*(this.handSide||1);
    B.Hips.position.x+=this.load*.026+this.bank*.084;
    B.Hips.position.z+=this.drive*.28-.028*this.settle-.05*this.recoil;
    B.Hips.position.y-=.028*Math.abs(this.bank)+.031*this.settle+.031*this.recoil;
    B.Hips.quaternion.premultiply(q.setFromAxisAngle(sideAxis,this.bank*.294+this.load*.028));
    // Spine follows the planted leg, while the eyes lead the next turn.
    const pitch=this.tip+this.drive*.5+this.breath*.017-this.recoil*.641;
    const twist=this.twist*.84-recoil*.892;
    for(const [joint,w] of [[B.Spine,.26],[B.Spine1,.32],[B.Spine2,.42],[B.Neck,-.49]]){
      if(!joint)continue;
      joint.quaternion.multiply(q.setFromAxisAngle(tiltAxis,pitch*w));
      joint.quaternion.multiply(q.setFromAxisAngle(up,twist*w));
      joint.quaternion.multiply(q.setFromAxisAngle(sideAxis,(-this.bank*.638+this.load*.029+recoil*.42)*w));
    }
    if(B.Head)B.Head.quaternion.multiply(q.setFromAxisAngle(up,this.twist*.344));
  }
  // A two-handed weapon needs a steady shoulder line. Let the lower body
  // run freely and distribute the counter-turn over all three spine joints.
  shoulders(amount) {
    if(amount<.001)return;
    const h=this.h,B=h.bones;
    h.root.updateMatrixWorld(true);
    inv.copy(h.root.quaternion).invert();
    const angle=(l,r)=>{
      B[r].getWorldPosition(a);B[l].getWorldPosition(b);
      a.sub(b).applyQuaternion(inv);
      return Math.atan2(a.z,-a.x);
    };
    const hip=angle('LeftUpLeg','RightUpLeg'),chest=angle('LeftArm','RightArm');
    const target=clamp(hip*.42-.099+chest*.14,-.49,.25);
    const turn=clamp(wrap(target-chest),-.87,.87)*amount;
    for(const [name,k] of [['Spine',.34],['Spine1',.34],['Spine2',.32]]){
      const bone=B[name];
      bone.parent.getWorldQuaternion(inv).invert();
      a.copy(up).applyQuaternion(h.root.quaternion).applyQuaternion(inv);
      bone.quaternion.premultiply(q.setFromAxisAngle(a,turn*k));
    }
    B.Spine.updateMatrixWorld(true);
  }
}
