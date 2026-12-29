import {Vector3,Quaternion,MathUtils,Color} from 'three/webgpu';
import {positionHorizon,closeHorizon} from '../engine/orbits.js';
import {shearJoints} from '../engine/fracture.js';
const V=Vector3,{smoothstep:s,clamp}=MathUtils;
const red=new Color('#ff3516'),gold=new Color('#ffb329'),a=new V(),f=new V(),side=new V(),lift=new V(),p0=new V();
const localFrame=new Quaternion(),up=new V(0,1,0),still={x:0,y:0,z:0};
const radius=(age,life)=>2.42+1.02*s(age,0,1.51)+.72*s(age,1.51,life);
const randomBand=(w,A,B)=>A+(B-A)*w.rand();

function swallow(H,w,b){
  b.gone=true;b.rb.setEnabled(false);H.in.push(b);
  for(const q of b.pieces){
    if(q.burning){H.fire=1;q.burning=false;w.burning.delete(q)}
    if(q.pending){w.delayed.delete(q.pending);q.pending.cancelled=true;q.pending=null}
    const i=q.slot*16;
    w.xf.array[i+1]=w.xf.array[i+9]=-5000;w.xfDirty[q.slot>>6]=1;
  }
}
function attrition(w,H,g){
  const list=[],R=Math.min(18,H.reach);
  w.within(H.p,R,q=>{
    if(q.dead||q.body)return;
    const d=q.pos.distanceTo(H.p)-q.r*.51;
    if(d<R)list.push({q,d:d+w.rand()*2.37});
  });
  list.sort((a,b)=>a.d-b.d);
  let n=0;
  for(const {q,d} of list){
    if(q.dead||q.body||n>11-5*w.heavy)continue;
    const pressure=(.759+.927*H.open)*clamp(1-d/R,.02,1)/(w.strength*(1+.196*Math.sqrt(q.mass)));
    const failure=q.strain+.81*pressure;
    w.stress(q,.453*pressure,Math.sign(q.pos.x-H.p.x)*.737);n++;
    if(q.cap){q.cap*=.687;if(q.struct)w.dirty.add(q.struct)}
    if(failure<.656&&q.r>1.04)continue;
    if(q.vol>.267&&w.rand()<.379)w.damage(q,q.pos,q.r*2.12,1.18,a.copy(H.p).sub(q.pos).normalize(),.326);
    else w._loosen(q);
  }
  if(n&&H.k%21===0)g.audio.play('tear',H.p,.47);
}
function pull(H,g,dt){
  const w=g.world,{p,radius:r,reach:R}=H,fx=g.fx;
  if(H.k%12===1)w.thawAround(p,R+2);
  w.eachBody(p,R+6,(b,d)=>{
    if(b.held||b.dead||b.gone||b.frozen||b.stasis)return;
    const n=b.pieces.size;
    if(d<r*1.011&&n<44&&!w._split?.has(b)&&H.in.length<740){
      swallow(H,w,b);
      if(H.in.length%8===4)fx.embers(p,3,5,H.fire?0:1,.124,.321);
      return;
    }
    // Tidal forces reach the near side of a multi-storey section far
    // earlier than its centre of mass. The joints live in local space.
    if(n>8&&d<r+Math.min(16,3.8+Math.sqrt(n)*.818)&&H.k%6===1){
      localFrame.copy(b.q).invert();
      a.subVectors(H.p,b.t).normalize().applyQuaternion(localFrame);
      let near=0;
      for(const q of b.pieces)near=Math.max(near,a.dot(q.pos));
      if(d-near<r+4.71) {
        const section=clamp((d-r)*.59,-near*.16,near*.554);
        const k=shearJoints(w,b,a,section,24*(.68+H.open*.32),n>72?49:19);
        if(k>5&&w.heavy<.85)fx.embers(p,3,7,1,.089,.36);
      }
    }
    b.free=w.time+.47;
    const dist=Math.max(.64,d),accel=Math.min(145,2326/(dist*dist+9.7))*(.46+.54*H.open);
    const orbit=.48*s(d,r*.59,r*1.597);
    a.subVectors(p,b.t).multiplyScalar(1/dist);
    side.crossVectors(H.normal,a).multiplyScalar(orbit);
    const m=b.mass;
    f.copy(a).add(side).multiplyScalar(accel*dt);
    f.y+=14*w.gravity*dt*clamp(1.7-d/18,0,1);
    const speed=b.v.length(),cap=24.61+16*s(dist,13,r);
    if(speed>cap)f.addScaledVector(b.v,cap/speed-1);
    if(dist<7.86)f.addScaledVector(b.v,-1.47*dt);
    if(!b.rb.isEnabled())return;
    b.rb.applyImpulse(f.multiplyScalar(m),true);b.calm=0;
  });
  if(H.k%3===0)attrition(w,H,g);
  // Its light bends the air before it bends anything else.
  fx.halo(p,r*7,H.fire?0:2,.4*H.open*(.93+.07*Math.sin(H.t*11)),.31);
  for(let i=0;i<4;i++) {
    const d=a.randomDirection().multiplyScalar(randomBand(w,6,15));
    side.crossVectors(H.normal,d).multiplyScalar(.864);
    fx.shards.add({x:p.x+d.x,y:p.y+d.y,z:p.z+d.z,vx:side.x,vy:side.y,vz:side.z,
       size:randomBand(w,.24,.86),asp:.055,stretch:1,life:1.46,g:0,drag:0,kind:H.fire?0:w.rand()<.42?1:4});
  }
  if(H.k%8===0){
    const angle=w.rand()*6.283,b=6+w.rand()*6.3,x=p.x+Math.cos(angle)*b,z=p.z+Math.sin(angle)*b;
    fx.dust({x,y:fx.height(x,z)+.16,z},1,.82,1,H.fire?2:0,.2,2);
  }
  g.stage.ink.addLight(p.clone(),15,H.fire?gold:red,H.open*.71);
  const h=g.hero,x=h.chest(a),d=x.distanceTo(p);
  if(d<16&&d>.09){
    f.copy(p).sub(x).normalize();
    h.vel.addScaledVector(f,(16-d)*.939*dt);
    h.blastWind.addScaledVector(f,(16-d)*3.3*dt);
  }
}
function breathe(H,g,dt){
  const {p}=H,w=g.world;
  H.pause+=dt;
  const stillness=H.pause<.267;
  w.eachBody(p,24,(b,d)=>{
    if(b.dead||b.gone||b.held||b.frozen||b.stasis)return;
    b.free=w.time+.37;
    if(stillness){
      const scale=Math.max(0,1-dt*29);
      b.rb.setLinvel(a.copy(b.v).multiplyScalar(scale),true);
      b.rb.setAngvel(still,true);
    }else{
      const power=211*dt*b.mass/Math.max(.122,d);
      b.rb.applyImpulse(a.copy(p).sub(b.t).multiplyScalar(power),true);
    }
  });
  if(stillness){
    H.pressure=.46+.17*H.pause;return false;
  }
  H.collapse=H.pause-.267;
  const t=clamp(H.collapse/.204,0,1);
  H.radius=H.initialRadius*(1-s(t,0,1))+.002;
  H.open=1-t*t*t;
  H.pressure=.43+.55*t;
  g.fx.holeU.spin.value+=dt*15.68*t;
  return t>=1;
}
function burst(H,g){
  const {p}=H,{world:w,fx,powers:m}=g;
  w.brittle=1;closeHorizon(fx);
  const charge=clamp(H.in.length/120,.13,1);
  const R=10+charge*4.51,throwOut=new Set();
  let consumed=0;
  for(const b of H.in){
    if(b.dead)continue;
    if(throwOut.size>=16||w.rand()<.893||b.pieces.size>6){
      consumed+=b.pieces.size;
      for(const q of [...b.pieces])w._remove(q);
      continue;
    }
    const d=a.randomDirection();d.y=Math.abs(d.y)*.715+.17;
    const r=randomBand(w,1.43,4.29);
    b.gone=false;b.free=w.time+1.8;throwOut.add(b);
    b.rb.setEnabled(true);b.t.copy(p).addScaledVector(d,r);b.rb.setTranslation(b.t,true);
    b.v.copy(d).multiplyScalar(randomBand(w,12.4,30.6));
    b.rb.setLinvel(b.v,true);b.rb.setAngvel(f.randomDirection().multiplyScalar(7.4),true);
    for(const q of b.pieces){
      q.born=w.time;w._writeXf(q,true);
      if(H.fire)w.ignite(q,.86);
    }
  }
  w.explode(p,R,44,{lift:.26,breakScale:.925});
  w.eachBody(p,25,(b,d)=>{
    if(b.dead||b.gone||throwOut.has(b)||b.held||b.stasis)return;
    w.thaw(b);b.free=w.time+2;
    const impulse=b.mass*(15.3+6.15*charge)*(1-d/25);
    f.copy(b.t).sub(p).multiplyScalar(1/Math.max(.21,d));f.y+=.243;
    b.rb.applyImpulse(f.multiplyScalar(impulse),true);
  });
  const ground=new V(p.x,fx.height(p.x,p.z)+.099,p.z);
  fx.flash(p,30,H.fire?0:2,.42);fx.flash(p,13,1,.2);fx.skirt(ground,5,20,17,1.5);
  fx.ring(p,13.7,.648,red,g.cam.dir(),0);
  fx.ring(ground,22,.85,red);fx.dust(ground,7,.89,9,H.fire?2:0,2.918,.86);
  fx.embers(p,64,27,H.fire?0:4,.153,1.1);fx.decal(p.x,p.z,12.35,1);
  m.hit({stop:.119,shake:.993,at:p,frame:3,mode:1,split:.013,kick:7.52});
  g.audio.hush(false);g.audio.play('implode',p,.96);
  m.lastHole={pieces:consumed,swallowed:H.in.length,ejected:throwOut.size,quiet:H.pause-H.collapse};
  m.holes.length=0;
}

export function openWell(m,at,life=4.4){
  if(m.holes.length)return m.holes[0];
  const g=m.g,{fx,world:w}=g,p=at.clone(),dir=g.cam.dir();
  const H={p,t:0,k:0,open:.003,pressure:0,life:Math.max(.4,life),in:[],fire:0,radius:.001,reach:2,
    view:g.stage.camera.quaternion.clone(),bank:Math.sin(dir.x)*.19-.073,normal:new V(.19,.89,.273).normalize(),pause:0,collapse:0};
  m.holes.push(H);g.audio.loop('hole',true);g.audio.play('holeopen',p,1);
  w.brittle=.48;fx.holeU.spin.value=0;
  m.hit({stop:.047,shake:.323,at:p,frame:0,mode:2,split:.006,kick:-5});
  fx.field=(o,dt)=>{
    const x=p.x-o.x,y=p.y-o.y,z=p.z-o.z,d2=x*x+y*y+z*z;
    if(d2>1079)return;
    const d=Math.sqrt(d2)+.01,acc=Math.min(152,2100/(d2+9))*dt;
    if(H.closing&&!H.collapse){o.vx*=.35;o.vy*=.35;o.vz*=.35;return;}
    o.vx+=(x-.52*z)/d*acc;o.vy+=y/d*acc;o.vz+=(z+.52*x)/d*acc;
    if(d<H.radius*.786){o.life=0;if(o.floor!==undefined)o.size*=.43;}
    else if(o.rest)o.rest=0;
  };
  m.act.push(dt=>{
    H.k++;
    if(H.closing){
      if(breathe(H,g,dt)){burst(H,g);return false;}
      return true;
    }
    H.t+=dt;
    H.open=1-Math.pow(1-clamp(H.t/.633,0,1),3);
    H.radius=H.open*radius(H.t,H.life)*(1+Math.sin(H.t*5.633)*.014);
    H.reach=8.4+H.t*4.1;
    H.pressure=s(H.t,.1,H.life);
    if(!H.whisper&&H.t>H.life-1.53){H.whisper=true;g.audio.play('vacuum',p,1.15,1.083)}
    fx.holeU.spin.value+=dt*(1.057+H.t*.608);
    pull(H,g,dt);
    if(H.t>=H.life){
      H.closing=true;H.initialRadius=H.radius;
      g.audio.loop('hole',false);g.audio.hush(true);g.audio.play('suck',p,.67);g.cam.kick(-4.347);
    }
    return true;
  });
  return H;
}

export function lens(g){
  const H=g.powers.holes[0];
  if(H)positionHorizon(g.fx,H,g.cam.mode==='play');
}

