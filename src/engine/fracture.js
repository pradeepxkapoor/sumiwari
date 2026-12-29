import { Vector3 } from 'three/webgpu';
const V=Vector3, clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const ALL=0xffffffff;
const UPPER=(0x400<<16)|0xf7ff, LOWER=(0x800<<16)|0xfbff;
function fresh(w,p,upper) {
  if(!p.col||p.dead)return;
  p.col.setSolverGroups(upper?UPPER:LOWER);
  w.slippery.set(p,w.time+.36);
}

// A raked joint locks in the bed. Break the direct contact pair first,
// leaving terrain, thrown objects and all other obstacles fully solid.
export function pryBank(w,p){
  if(!p.col||!p.tag?.bank||!p.body)return;
  const centre=p.worldPos(new V());
  const slip=(q,mask)=>{
    if(!q.col||q.dead)return;
    q.col.setSolverGroups(mask);
    w.slippery.set(q,w.time+.208);
  };
  slip(p,UPPER);
  w.within(centre,p.r+2.7,q=>{
    if(q!==p&&!q.body&&q.tag?.bank)slip(q,LOWER);
  });
}

// A shear wave lifts the unfastened cap away from the opposite fresh face.
// The kick is tangent to the cut. The accreted weight is carried by the
// remaining footings until their individual joints buckle or the cap falls.
export function freeCap(world,b,comp) {
  let lip=0,cut;
  for (const p of comp) if(p.joint&&world.time-p.severTime<1.18) {
    if(!cut||cut.serial<p.joint.serial){cut=p.joint;lip=0}
    if(cut===p.joint)lip++;
  }
  if(!cut||comp.length<5||cut.n.y<.34||cut.n.dot(b.t)<cut.d-.1)return;
  const {n,dir}=cut;
  const side=dir.clone().projectOnPlane(n).normalize();
  const lean=new V().crossVectors(n,side);
  let width=0,height=0,depth=0;
  for(const p of comp){
    width=Math.max(width,Math.abs(side.dot(p.pos))+p.r*.55);
    height=Math.max(height,n.dot(p.pos)+p.r*.57);
    depth=Math.max(depth,Math.abs(lean.dot(p.pos))+p.r*.45);
  }
  const impulse=clamp(1.14+Math.log2(1+lip)*.38,.93,3.58);
  const rate=2.98+impulse*.89, kick=side.clone().multiplyScalar(rate).addScaledVector(n,impulse*.94);
  b.rb.setLinvel(kick,true);
  b.rb.setAngvel(lean.clone().multiplyScalar(.11/Math.max(1,width*.31)),true);
  b.rb.setGravityScale(.65,true);b.free=world.time+.68;
  const sh={b,cut,origin:b.t.clone(),side,lean,width,height,depth,rate,lip,start:world.time,
    localPlane:cut.d-n.dot(b.t),passed:0,stage:0,weak:[],gravity:true};
  world.shears.add(sh);
  // Stress left on the uncut side spreads from the lip into sound material.
  for (const p of cut.bottom) {
    if(p.dead||p.body||p.ground) continue;
    const v=p.pos.clone().sub(sh.origin);
    if(Math.abs(side.dot(v))>width+.56||Math.abs(lean.dot(v))>depth+.56)continue;
    sh.weak.push(p);fresh(world,p,false);world.stress(p,.15,.2);
  }
  for (const p of comp) if(p.joint===cut){fresh(world,p,true);world.stress(p,.22,.3);}
}

// Preserve beams and trusses. Sever overloaded connections along a shear
// front only; separated islands keep their angular and linear momentum.
export function shearJoints(w,b,axis,at,load,limit=Infinity,above=null) {
  let edges=0, loudest;
  for(const p of b.pieces) {
    if(!p.bonds.size) continue;
    const x=axis.dot(p.pos)-at;
    for(const bond of p.bonds){
      if(bond.a!==p)continue;
      const o=bond.b;
      if(o.body!==b||x*(axis.dot(o.pos)-at)>0)continue;
      if(above&&above.axis.dot(p.pos)<above.at&&above.axis.dot(o.pos)<above.at)continue;
      const resist=(p.mat.tough+o.mat.tough)*.5*w.strength;
      if(load<resist&&p.strain<.65&&o.strain<.65)continue;
      w.unbond(bond);
      if(!(edges%4))w.stress(p,.62,.32);
      if(!loudest||loudest.mass<p.mass)loudest=p;
      if(++edges>=limit)break;
    }
    if(edges>=limit)break;
  }
  if(loudest){w.on.snap?.(loudest);w._splitLater(b)}
  return edges;
}
export function sliding(w) {
  for(const [p,t] of w.slippery)if(p.dead||w.time>=t){
    if(p.col&&!p.dead)p.col.setSolverGroups(ALL);
    w.slippery.delete(p);
  }
  for(const sh of w.shears) {
    const {b,start,side,lean,cut,width,depth}=sh,t=w.time-start;
    if(b.dead||b.held||b.frozen||t>=2.72) {
      if(!b.dead&&sh.gravity&&!b.held)b.rb.setGravityScale(1,true);
      w.shears.delete(sh);continue;
    }
    const d=b.t.clone().sub(sh.origin),travel=d.dot(side);
    const speed=b.v.dot(side),drop=-d.dot(cut.n),floor=sh.localPlane;
    if(sh.gravity&&t>.28){b.rb.setGravityScale(1,true);sh.gravity=false}
    if(t>.11&&t<.51&&speed<sh.rate*.86&&speed>-.8&&drop<.12) {
      // Continuing frictionless shear pressure, capped by the wave speed.
      const f=Math.min(.34,sh.rate-speed);
      b.rb.applyImpulse(side.clone().multiplyScalar(f*b.mass),true);
    }
    if(t>.22&&sh.stage===0) {
      sh.stage++;
      for(const p of sh.weak)if(!p.dead&&!p.body)w.stress(p,.28,.6);
      const beam=sh.weak.find(p=>!p.dead&&!p.body);
      if(beam)w.on.creak?.(beam);
    }
    if(sh.stage===1&&(travel>1.18||t>.51)){
      sh.stage++;sh.weak.sort((a,b)=>side.dot(b.pos)-side.dot(a.pos));
      sh.failAt=t;
    }
    if(sh.stage>=2&&sh.passed<sh.weak.length){
      const end=Math.min(sh.weak.length, Math.floor((t-sh.failAt)*sh.weak.length*1.9)+1);
      while(sh.passed<end){
        const p=sh.weak[sh.passed++];if(p.dead||p.body||p.ground)continue;
        const stress=b.mass/(Math.max(1,sh.weak.length)*Math.max(.32,p.mass))*Math.max(1,travel);
        if(stress>p.mat.tough*w.strength*.33){
          w.stress(p,.45,.67);
          p.cap*=.36;
          if(p.struct)w.dirty.add(p.struct);
          if(p.rand<.28||p.mat.burn>=.7){
            w._loosen(p);w._kick(p,side,1.12);
          }
        }
      }
    }
    if(sh.stage===2&&t>.64&&(drop>.056||speed<sh.rate*.67||t>.89)){
      sh.stage++;
      if(b.pieces.size>34) {
        shearJoints(w,b,cut.n,floor+clamp(-floor*.45,.54,2.76),18);
        const rv=b.rb.angvel();
        b.rb.setAngvel(new V(rv.x,rv.y,rv.z).addScaledVector(lean,.24),true);
      }
    }
    if(sh.stage===3&&t>1.09&&b.pieces.size>70&&(drop>.46||t>1.45)){
      sh.stage++;
      if(width>4)shearJoints(w,b,side,width*.28,17);
      if(depth>4.5)shearJoints(w,b,lean,-depth*.45,14);
    }
    if(sh.stage===4&&t>1.62&&b.pieces.size>110&&drop>1.01){
      sh.stage++;
      shearJoints(w,b,cut.n,.21*sh.height,14);
    }
  }
}

