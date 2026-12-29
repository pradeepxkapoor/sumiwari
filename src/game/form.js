import * as THREE from 'three/webgpu';
import { uniform, dot, normalWorld, smoothstep, mix } from 'three/tsl';
import { Contact, activeEdge } from './contact.js';
const V = THREE.Vector3, Q = THREE.Quaternion, M = THREE.Matrix4, E = THREE.Euler;
const {clamp,damp,lerp} = THREE.MathUtils;
const UP=new V(0,1,0),DOWN=new V(0,-1,0),right=new V(),forward=new V(),yUp=new V(),tangent=new V();
const x=new V(),y=new V(),z=new V(),pole=new V(),v=new V(),q=new Q(),q2=new Q(),matrix=new M(),eul=new E(),one=new V(1,1,1);
const ease=u=>{u=clamp(u,0,1);return u*u*(3-2*u)};
function sample(keys,time,fps,out) {
  const t=clamp(time*fps,0,keys.length-1),n=Math.floor(t),m=Math.min(n+1,keys.length-1);
  for(let i=0;i<keys[n].length;i++)out[i]=lerp(keys[n][i],keys[m][i],t-n);return out;
}
function setWorld(o,q){
  o.parent.getWorldQuaternion(q2);
  o.quaternion.copy(q2.invert().multiply(q));o.updateMatrixWorld(true);
}
function align(joint,p0,p1,target) {
  const old=joint.getWorldQuaternion(new Q());
  q.setFromUnitVectors(x.subVectors(p1,p0).normalize(),y.subVectors(target,p0).normalize()).multiply(old);
  setWorld(joint,q);
}
// A grip is a rigid pair of sockets. The arms must fit the shaft and not the reverse.
class Arm {
  constructor(h,side,glove) {
    this.side=side;this.h=h;this.glove=glove;
    const n=side>0?'Right':'Left';
    this.upper=h.bones[n+'Arm'];this.lower=h.bones[n+'ForeArm'];this.hand=h.bones[n+'Hand'];
    this.a=this.lower.position.length();this.b=this.hand.position.length();this.reach=(this.a+this.b)*.998;
    this.shoulder=new V();this.goal=new V();this.elbow=new V();this.socket=new V();this.rotation=new Q();
  }
  locate(mid,axis,sep,s,twist) {
    this.socket.copy(mid).addScaledVector(axis,.5*sep*this.side);
    // Cuff points back down the forearm. Project the elbow pole into the plane
    // perpendicular to the handle so the two palms face each other.
    z.copy(this.shoulder).sub(this.socket).addScaledVector(right,this.side*.161).addScaledVector(UP,-.224);
    z.addScaledVector(axis,-z.dot(axis));
    if(z.lengthSq()<.0001)z.crossVectors(axis,right);
    if(z.lengthSq()<.0001)z.crossVectors(axis,UP);
    z.normalize().applyAxisAngle(axis,twist*.42);
    x.crossVectors(axis,z).normalize();z.crossVectors(x,axis).normalize();
    this.rotation.setFromRotationMatrix(matrix.makeBasis(x,axis,z));
    this.goal.set(.028*this.side*s,-.008,.066*s).applyQuaternion(this.rotation).add(this.socket);
  }
  // Carry the bend direction from the last frame. This resolves the
  // free twist of a two-bone chain without spinning the sleeve when the
  // imported arm and the hand target happen to point in opposite directions.
  transport(joint,child,key){
    const old=this[key];
    const next=joint.quaternion;
    if(old){
      const dir=child.position;
      x.copy(dir).normalize().applyQuaternion(old);
      y.copy(dir).normalize().applyQuaternion(next);
      q.setFromUnitVectors(x,y).multiply(old);
      const step=1-Math.exp(-6.4*this.h.dt);
      next.slerp(q,1-step);
    }
    (this[key]||=new Q()).copy(next);
    joint.updateMatrixWorld(true);
  }
  bend(s) {
    const {upper,lower,hand,shoulder,goal,side,elbow,glove}=this;
    lower.getWorldPosition(this.elbow);hand.getWorldPosition(this.reached ||= new V());
    const oldElbow=elbow.clone();
    const f=goal.clone().sub(shoulder),d=clamp(f.length(),.057,this.reach);f.normalize();
    pole.copy(right).multiplyScalar(side*.85).addScaledVector(UP,-1).addScaledVector(forward,-.43);
    pole.addScaledVector(f,-f.dot(pole)).normalize();
    const along=(d*d+this.a*this.a-this.b*this.b)/(2*d);
    elbow.copy(shoulder).addScaledVector(f,along).addScaledVector(pole,Math.sqrt(Math.max(0,this.a*this.a-along*along)));
    align(upper,shoulder,oldElbow,elbow);
    this.transport(upper,lower,'lastUpper');
    lower.getWorldPosition(elbow);hand.getWorldPosition(this.reached);
    align(lower,elbow,this.reached,goal);
    this.transport(lower,hand,'lastLower');
    hand.getWorldPosition(this.reached);this.error=this.reached.distanceTo(goal);
    glove.position.copy(this.socket);glove.quaternion.copy(this.rotation);glove.scale.set(s*side,1.02,s);
  }
}

export class Form {
  constructor(h,gltf,data) {
    this.h=h;this.data=data;this.contacts=new Contact(h);
    this.pose=[0,0,0,0,0,0,0];this.weight=[0,0,0,0];this.pivot=[0,0,0,0,0];this.lastAt=new V();this.lastRot=new Q();
    this.mid=new V();this.axis=new V();this.rot=new Q();
    const {ink,scene}=h.g.stage;
    gltf.scene.traverse(o=>{
      if(!o.isMesh)return;
      const base=uniform(o.material.color.clone()),mat=new THREE.MeshBasicNodeMaterial({side:THREE.DoubleSide});
      o.material=ink.finish(mat,base.mul(mix(.52,1.38,smoothstep(-.45,.28,dot(normalWorld,ink.u.sun)))),normalWorld,.42);
      o.layers.enable(2);o.castShadow=true;o.frustumCulled=false;
    });
    this.arms=[1,-1].map(side=>{
      const glove=gltf.scene.clone(true);scene.add(glove);return new Arm(h,side,glove);
    });
    this.reset();
  }
  reset(){
    this.transfer=[0,0,0,0,.194,.237,0,0];this.support=0;this.serial??=0;this.speed=0;this.gait=null;this.turn=null;this.blow=null;this.stowed=0;this.channel=0;this.lead=null;
    for(const arm of this.arms){arm.lastUpper=null;arm.lastLower=null;arm.free=0}
    this.contacts.reset();this.pivot.fill(0);this.weight.fill(0);this.previous=null;this.stance=0;
  }
  begin(mv) {
    const guide=this.data.guides[mv.name];
    mv.serial=++this.serial;
    if(!guide)return;
    mv.guide=guide;mv.roll??=guide.roll;mv.pitch=clamp(this.h.g.cam.pitch,-.65,.6);
    mv.physical=mv.name!=='k_wave';
    mv.fromAt=this.lastAt.clone().sub(this.h.render);mv.fromRot=this.lastRot.clone();
  }
  response(name,amount=1,side=1){
    this.blow={name,amount,side,t:0};
  }
  transition(name,amount=1){this.gait={name,t:0,amount,side:1};}
  // Pivot root motion comes from a captured shift of weight. The controller
  // supplies the required angle, while the feet use the measured release order.
  turning(dt,delta) {
    const h=this.h;
    if(h.move||!h.grounded||h.dashT>0||h.rollT>0){this.turn=null;this.pivot.fill(0);return null;}
    if(!this.turn && Math.abs(delta)>1.73)
      {this.pivot.fill(0);this.turn={amount:delta,t:0};}
    if(!this.turn)return null;
    const a=this.turn,before=this.pivot[0];a.t+=dt;
    sample(this.data.pivot,a.t,121,this.pivot);
    if(a.amount<0)[this.pivot[2],this.pivot[3]]=[this.pivot[3],this.pivot[2]];
    const step=clamp((this.pivot[0]-before)*a.amount,-.43,.43);
    if(a.t>=.27||h.move||Math.sign(delta)*Math.sign(a.amount)<0){
      this.pivot.fill(0);this.turn=null;return null;
    }
    return Math.abs(step)>Math.abs(delta)?delta:step;
  }
  body(dt){
    const h=this.h,m=h.move,B=h.bones;
    if(!m&&h.grounded&&h.landT>.16&&h.rollT<=0&&h.dashT<=0&&!h.g.seated){
      if(h.speed>=1.82&&this.speed<1.82)this.transition('start',.73);
      if(h.speed<3.2&&this.speed>=3.2)this.transition('brake',clamp(this.speed/6,.56,1));
    }
    if(m)this.turn=null;
    if(!this.turn)this.pivot.fill(0);
    this.speed=h.speed;
    const w=this.weight;w.fill(0);const a=[];
    for(const key of ['gait','blow']){
      const b=this[key];if(!b)continue;
      const keys=this.data.layers[b.name];
      b.t+=dt;
      if(b.t*this.data.fps>=keys.length){this[key]=null;continue}
      sample(keys,b.t,this.data.fps,a);
      for(let i=0;i<4;i++)w[i]+=a[i]*b.amount*(i===2?b.side:1);
    }
    w[0]+=clamp(this.pivot[4],-.058,.03);w[2]+=clamp(this.pivot[1],-.25,.25)*Math.sign(this.turn?.amount||0);
    if(m?.guide) {
      const t=m.stopped??m.t;sample(m.guide.keys,t,this.data.fps,this.pose);
      const active=ease(m.t/.061)*(1-ease((m.t-(m.m.cancel+.01))/.284));
      w[1]+=this.pose[5]*active*.73;w[2]-=this.pose[4]*active*.68;
      if(m.m.leap&&m.t>.515&&!h.grounded&&h.vel.y>-30)h.vel.y=-31;
      if(m.name[0]==='h')w[0]-=.08*ease((m.t-.48)/.09)*(1-ease((m.t-.81)/.27));
    }
    // Match the authored leg tracks to the ground. The forward drive is
    // limited to actual controller travel, so a wall never pulls a foot through it.
    // The capsule can lose contact for a tick when a tread breaks under a
    // planted swing. Use the same takeoff gate as the feet and hips so the
    // grounded stance does not dissolve and reappear across that gap.
    const transfer=m?.guide?.transfer;
    const braced=transfer&&this.support>.01&&h.air<.058;
    const grounded=(h.grounded||braced)&&!h.pose.flying&&h.rollT<=0&&h.dashT<=0&&!h.g.seated;
    const planted=grounded&&(transfer||((!m||m?.name[0]==='c')&&h.speed<.77&&!this.turn));
    // Anticipate the last fraction of a second of an aerial strike.
    // Snapping to the whole ground pose at contact moves the sword and
    // shoulders by an extra forearm's length on the first grounded frame.
    const preparing=transfer&&h.pose.flying;
    const intent=preparing ? .67*h.pose.arrival:planted?1:0;
    const blend=transfer?(preparing||h.landT<.13?22:53):25;
    this.support=damp(this.support,intent,blend,dt);
    const path=this.transfer,hips=B.Hips;
    if(transfer)sample(transfer,m.t,this.data.fps,path);
    else {
      for(let i=0;i<path.length;i++)path[i]=damp(path[i],i===4?.194:i===5?.237:0,31,dt);
    }
    if(h.pose.evade>0){
      const p=h.pose.evade;
      w[1]+=.156*p;w[0]+=.093*p*p-.065*Math.sin(p*Math.PI);
    }
    if(this.support>.001){
      const [sink,shift,drive,yaw]=path,k=this.support;
      hips.position.x=lerp(hips.position.x,-shift,k);
      hips.position.z=lerp(hips.position.z,drive,k);
      hips.position.y=lerp(hips.position.y,.888+sink,k);
      hips.quaternion.premultiply(q.setFromAxisAngle(UP,(.274+yaw)*k));
      if(transfer){
        w[2]-=yaw*.29*k;
        w[1]+=.092*k*ease(m.t/.074)*(1-ease((m.t-m.m.cancel)/.322));
      }
    }
    const strength=h.g.seated?0:1;
    B.Hips.position.y+=w[0]*strength;
    for(const [n,f] of [['Spine',.29],['Spine1',.35],['Spine2',.36],['Neck',-.32]]){
      const j=B[n];if(j)j.quaternion.multiply(q.setFromEuler(eul.set(w[1]*f*strength,w[2]*f*strength,0,'YXZ')));
    }
    this.lean=w[3]*strength;
  }
  focusArms(dt){
    const h=this.h,g=h.g,p=g.powers,well=p.holes[0],carried=p.held[0]?.b;
    const movable=!g.seated&&!h.hidden&&h.grounded&&h.dashT<=0&&h.rollT<=0;
    const busy=h.move&&h.move.t<h.move.m.cancel;
    const gate=well?.p??p.held[0]?.spot??carried?.t??p.orb?.p;
    const target=gate||p.lift&&h.chest().addScaledVector(h.dir(),5).addScaledVector(UP,2);
    const active=!!target&&movable&&!busy;
    if(target)this.lead=(this.lead||new V()).copy(target);
    this.channel=damp(this.channel,active?1:0,active?10:18,dt);
    if(!this.lead||this.channel<.007)return;
    forward.set(0,0,1).applyQuaternion(h.flat);
    right.set(-1,0,0).applyQuaternion(h.flat);
    const a=this.lead.clone().sub(h.chest()).normalize();
    a.y=clamp(a.y,-.11,.63);a.addScaledVector(forward,Math.max(.31,.74-forward.dot(a))).normalize();
    const heavy=!!p.lift||well||carried?.pieces.size>8;
    const open=p.lift?ease(p.lift.t/.77):0;
    const sway=Math.sin(2.174*g.time),back=Math.sin(g.time*1.497+.938);
    for(const arm of this.arms){
      const {side,upper,hand,lower,shoulder,goal}=arm;
      const amount=this.channel*(side>0||heavy?1:.57);
      const initial=[upper.quaternion.clone(),lower.quaternion.clone(),hand.quaternion.clone()];
      upper.getWorldPosition(shoulder);
      const d=arm.reach*(side>0?.918:heavy?.689:.568);
      const y=(side>0?.047:heavy?.138:-.275)+.038*Math.sin(2.46*g.time+side);
      goal.copy(shoulder).addScaledVector(a,d).addScaledVector(right,side*(heavy?.174:.061)).addScaledVector(UP,y);
      if(open){
        const carry=shoulder.clone().addScaledVector(forward,side>0?.306+.055*sway:-.099+.124*back)
          .addScaledVector(right,side*(side>0?.318+.077*back:.437+.047*sway))
          .addScaledVector(UP,side>0?.115+.102*sway:-.259+.099*back);
        goal.lerp(carry,open);
      }
      const delta=goal.clone().sub(shoulder).clampLength(.112,arm.reach*.963);
      goal.copy(shoulder).add(delta);arm.bend(1);
      if(hand.children[0]){
        const op=hand.getWorldPosition(new V());
        const higher=open?(side>0?.765+.117*back:-.077+.216*sway):(side>0||heavy?.231:-.13);
        align(hand,op,hand.children[0].getWorldPosition(new V()),op.clone().addScaledVector(a,.677).addScaledVector(UP,higher));
      }
      for(const [i,bone] of [upper,lower,hand].entries())bone.quaternion.slerp(initial[i],1-amount);
      upper.updateMatrixWorld(true);
    }
  }
  hands(dt) {
    const h=this.h,m=h.move,g=h.g,wp=h.weapons[h.weapon],armed=wp&&!g.seated,shown=!!armed&&!h.hidden;
    for(const a of this.arms)a.glove.visible=shown;
    h.fists.value=shown?1:0;
    if(!armed){
      this.focusArms(dt);
      for(const arm of this.arms){
        if(this.previous&&arm.wielded)arm.free=1;
        if(arm.free>0){
          arm.free=Math.max(0,arm.free-dt/.144);
          arm.upper.quaternion.slerp(arm.wielded[0],ease(arm.free));
          arm.lower.quaternion.slerp(arm.wielded[1],ease(arm.free));
          arm.upper.updateMatrixWorld(true);
        }
        if(!this.channel)arm.lastUpper=arm.lastLower=null;
      }
      this.previous=null;this.contacts.last=null;return;
    }
    this.channel=0;
    const hammer=h.weapon==='hammer',heavy=h.weapon==='greatsword',axis=this.axis,mid=this.mid,guide=m?.guide;
    const scale=hammer?1.48:heavy?1.29:1,sep=guide?.spacing??(hammer?.38:heavy?.235:.151);
    for(const a of this.arms)a.upper.getWorldPosition(a.shoulder);
    const centre=new V().lerpVectors(this.arms[0].shoulder,this.arms[1].shoulder,.5);
    forward.set(0,0,1).applyQuaternion(h.flat);right.set(-1,0,0).applyQuaternion(h.flat);
    const stride=clamp(h.pose.pace/7,0,1),home=hammer?[.18,-.315,.295]:heavy?[.212,-.358,.31]:[.214,-.338,.294];
    const idle=forward.clone().multiplyScalar(.57-stride*.83).addScaledVector(right,.47+stride*.38).addScaledVector(UP,hammer?-.61:heavy?-.51:-.91).normalize();
    const grip=centre.clone().addScaledVector(right,home[0]).addScaledVector(UP,home[1]+stride*.07+.008*Math.sin(g.time*2.32)).addScaledVector(forward,home[2]);
    // The longer weapons have more angular inertia and settle lower.
    const P=h.pose,carry=hammer?.52:heavy?.73:1;
    if(!guide&&h.draw===undefined) {
      idle.addScaledVector(forward,P.weaponSway*.23+P.bank*.48)
          .addScaledVector(right,-P.twist*.685)
          .addScaledVector(UP,(P.lift*.677+P.drive*1.43)*carry).normalize();
      grip.addScaledVector(UP,P.lift*.076+P.breath*.009+P.load*.016)
          .addScaledVector(right,P.bank*.123+P.load*.024)
          .addScaledVector(forward,P.drive*.63-P.lift*.041);
    }
    const drawing=h.draw!==undefined&&!guide&&wp.reveal!==undefined;
    let loose=0,scabbard;
    if(wp.reveal)wp.reveal.value=2;
    if(guide) {
      const [side,rise,reach,sweep]=this.pose;
      const w=m.stopped!==undefined?ease((m.t-m.stopped-.048)/.155):ease((m.t-m.m.cancel-.024)/(m.m.keys.at(-1)[0]-m.m.cancel-.024));
      const pitch=hammer?0:m.pitch;
      const aim=forward.clone().applyAxisAngle(right,pitch);
      yUp.crossVectors(right,aim).normalize();
      tangent.copy(right).multiplyScalar(Math.cos(m.roll)).addScaledVector(yUp,Math.sin(m.roll)).normalize();
      axis.copy(aim).multiplyScalar(Math.cos(sweep)).addScaledVector(tangent,Math.sin(sweep)).normalize();
      mid.copy(centre).addScaledVector(right,side).addScaledVector(UP,rise-.097).addScaledVector(aim,reach);
      mid.lerp(grip,w);axis.lerp(idle,w).normalize();
      if(m.hit){
        mid.addScaledVector(forward,-P.recoil*.198).addScaledVector(UP,P.recoil*.131);
        if(!hammer)axis.addScaledVector(tangent,-P.recoil*.47*(P.handSide||1)).normalize();
      }
      if(m.t<.075 && this.previous===h.weapon) {
        const f=ease(m.t/.075);mid.lerp(m.fromAt.clone().add(h.render),1-f);
        const r0=UP.clone().applyQuaternion(m.fromRot);
        axis.copy(r0.applyQuaternion(q.setFromUnitVectors(r0,axis).slerp(q2.identity(),1-f)));
      }
    }else{
      axis.copy(idle);mid.copy(grip);
      if(drawing) {
        const progress=ease((h.draw-.045)/.564),twist=ease((h.draw-.607)/.372);
        loose=1-ease((h.draw-.603)/.257);
        const a=h.robe.drawAxis;
        const exit=wp.guard+.006+progress*(wp.tip-wp.guard-.035);
        scabbard=h.robe.saya.position.clone().addScaledVector(a,.063);
        const start=h.robe.saya.position.clone().addScaledVector(a,-exit-.5*sep);
        const snap=Math.sin(twist*Math.PI);
        axis.copy(a).applyQuaternion(q.setFromUnitVectors(a,idle).slerp(q2.identity(),1-twist));
        mid.copy(start).lerp(grip,twist).addScaledVector(right,-.069*snap).addScaledVector(UP,.042*snap).addScaledVector(forward,.09*snap);
      }
    }
    // Tuck the grip toward the ribs for a shoulder roll, keeping the
    // point out to the side and clear of the head and the paving.
    if(!guide&&!drawing&&h.w.roll>.005){
      const d=clamp(1-h.pose.roll/.62,0,1);
      const amount=ease((d-.043)/.211)*ease((.986-d)/.205);
      const hips=h.bones.Hips.getWorldPosition(new V());
      const folded=centre.clone().lerp(hips,.58).addScaledVector(right,.257).addScaledVector(forward,.114);
      const sweep=right.clone().multiplyScalar(.861).addScaledVector(forward,.475).addScaledVector(UP,.128).normalize();
      mid.lerp(folded,amount);axis.lerp(sweep,amount).normalize();
    }
    // Ground constraint is applied to the shaft before solving the elbows.
    const length=hammer?wp.head+.094+sep/2:wp.tip+sep*.5;
    const groundRay=()=>{
      const end=v.copy(mid).addScaledVector(axis,length);
      const floor=g.world.ray({x:end.x,y:mid.y+.36,z:end.z},DOWN,3.6,c=>{
        const p=g.world.byCol.get(c.handle);
        return !p||(!p.body||p.body.frozen||p.body.mass>1.25)&&(!hammer||p.mat.name==='paving'||p.ext[1]<.37);
      });
      if(!floor)return null;
      const clear=hammer?.115+.26*Math.sqrt(Math.max(0,1-axis.y*axis.y)):heavy?.063:.018;
      floor.distance=end.y-floor.point.y-clear;
      return floor;
    };
    let ground=null;
    const canDrag=!drawing||h.draw>.613;
    const locate=a=>{
      a.locate(mid,axis,sep,scale,guide?this.pose[6]:0);
      if(a.side<0&&loose>.001){
        const target=a.socket.clone().lerp(scabbard,loose);
        const direction=axis.clone().lerp(h.robe.drawAxis,loose).normalize();
        a.locate(target,direction,0,scale,0);
        const d=a.goal.clone().sub(a.shoulder);
        if(d.length()>a.reach){
          d.multiplyScalar(1-a.reach/d.length());
          a.socket.sub(d);a.goal.sub(d);
        }
      }
    };
    for(let k=0;k<7;k++){
      for(const a of this.arms){
        locate(a);
        if(a.side<0&&loose>.001)continue;
        const d=v.subVectors(a.goal,a.shoulder),L=d.length();
        if(L>a.reach)mid.addScaledVector(d,(a.reach-L)/L);
      }
      if(canDrag&&axis.y<-.018&&(k===1||k===4||k===6)){
        ground=groundRay();
        if(ground && ground.distance<0) {
          const ele=Math.asin(clamp(axis.y-ground.distance/length,-.999,.999));
          const arg=ele-Math.asin(axis.y);
          x.crossVectors(axis,UP).normalize();axis.applyAxisAngle(x,arg);
          ground.distance=0;
        }
      }
    }
    for(const a of this.arms){
      locate(a);a.bend(scale);
      a.wielded||=[new Q(),new Q()];a.wielded[0].copy(a.upper.quaternion);a.wielded[1].copy(a.lower.quaternion);
    }
    const at=this.arms[0].socket;
    if(drawing&&h.draw<.634){
      const tip=h.robe.saya.position.clone().sub(at).dot(axis);
      wp.reveal.value=clamp(tip+.006+.122*ease((h.draw-.567)/.067),wp.guard,1.2);
    }
    if(hammer){x.copy(right);x.addScaledVector(axis,-x.dot(axis));if(x.lengthSq()<.005)x.crossVectors(axis,UP);}
    else if(guide){x.crossVectors(tangent,forward);x.addScaledVector(axis,-x.dot(axis));}
    else x.crossVectors(axis,right);
    if(x.lengthSq()<.005)x.crossVectors(axis,forward);
    if(x.lengthSq()<.005)x.crossVectors(axis,UP);
    x.normalize();z.crossVectors(x,axis).normalize();
    this.rot.setFromRotationMatrix(matrix.makeBasis(x,axis,z));
    if(guide)this.rot.multiply(q.setFromAxisAngle(UP,this.pose[6]));
    if(!guide && this.previous===h.weapon && dt>0){
      const dx=UP.clone().applyQuaternion(this.lastRot);
      const correction=q.setFromUnitVectors(dx,axis).multiply(this.lastRot);
      this.rot.slerp(correction,Math.exp(-15*dt));
    }
    h.hand.matrix.compose(at,this.rot,one);h.hand.matrixWorldNeedsUpdate=true;h.hand.updateMatrixWorld(true);
    this.lastAt.copy(at);this.lastRot.copy(this.rot);this.previous=h.weapon;
    this.contacts.sample(m,wp,at,this.rot,ground);
    const frame=activeEdge(m)||m?.name==='k_wave'&&m.t>.302&&m.t<.481;
    const start=x.set(0,wp.baseL,0).applyMatrix4(h.hand.matrix),tip=(h.tipPos ||= new V()).set(0,wp.tip,wp.bevel||0).applyMatrix4(h.hand.matrix);
    g.fx.trailPoint(start,tip,!!frame&&!m?.impacted,heavy);
    if(frame&&!hammer&&dt>0)g.wind.cut(start,tip,h);
    if(!guide&&ground?.distance<.023&&this.lastTip&&dt>0){
      const sp=tip.distanceTo(this.lastTip)/dt;
      if (sp>2.7&&sp<40&&g.time-(this.scrape||-9)>.177) {
        this.scrape=g.time;g.fx.embers(ground.point,sp>8?3:1,3,0,.05,.26,UP);
        g.audio?.play('scrape',ground.point,clamp(sp/38,.1,.47));
      }
    }
    (this.lastTip ||= new V()).copy(tip);
  }
}
