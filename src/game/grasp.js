import {Vector3,Quaternion,Matrix4,MathUtils} from 'three/webgpu';
const V=Vector3,Q=Quaternion,M=Matrix4,up=new V(0,1,0),down=new V(0,-1,0);
const {clamp}=MathUtils,point=new V(),r=new V(),u=new V(),d=new V(),side=new V(),spin=new V(),vel=new V(),q=new Q();

// Capture the point on the clicked piece at button-down. By the time the
// warrior reaches it a falling roof can have rotated through a quarter turn.
export function reach(a){
  const p=a.piece;
  if(p&&!p.dead&&a.point) {
    a.local=a.point.clone().sub(p.worldPos(new V())).applyQuaternion(p.worldQuat(new Q()).invert());
  }
  return a;
}
export function grasp(hit,p,b){
  const spot=p.worldPos(new V());
  if(p===hit.piece&&hit.local)spot.add(point.copy(hit.local).applyQuaternion(p.worldQuat(q)));
  const handle=spot.clone().sub(b.t).applyQuaternion(q.copy(b.q).invert());
  return {spot,handle,first:spot.clone(),mode:false,twist:0,stamp:-10,rest:null,side:0};
}

// Derive the flattest resting face in body space. An assembled roof has
// an inclined deck. Its collider axes are not the axes of a rectangular box.
// Sampling face normals works for masonry, beams and an irregular cut, too.
function bounds(b){
  const vertices=[],axes=[new V(0,1,0),new V(0,0,1),new V(1,0,0)];
  const rot=new Q();
  let count=0;
  for(const piece of b.pieces){
    rot.copy(piece.quat);
    for(const shell of piece.shells){
      for(const f of shell.f){
        const dir=new V().fromArray(f.n).applyQuaternion(rot);
        if(axes.length<28&&!axes.some(a=>Math.abs(a.dot(dir))>.997))axes.push(dir);
        for(let i=0;i<f.p.length;i+=3)vertices.push(new V().fromArray(f.p,i).applyQuaternion(rot).add(piece.pos));
      }
      if(++count>=700)break;
    }
    if(count>=700)break;
  }
  if(!vertices.length)return null;
  const range=axis=>{
    let lo=Infinity,hi=-Infinity;
    for(const v of vertices){const D=v.dot(axis);lo=Math.min(lo,D);hi=Math.max(hi,D)}
    return {len:hi-lo,mid:(hi+lo)*.5,lo,hi}
  };
  const N=axes.map(n=>({n,w:range(n).len})).sort((a,b)=>a.w-b.w)[0].n;
  if(r.copy(N).applyQuaternion(b.q).y<0)N.negate();
  let best;
  const a=new V().crossVectors(N,Math.abs(N.y)>.8?new V(0,0,1):up).normalize();
  for(let i=0;i<24;i++){
    const across=a.clone().applyAxisAngle(N,Math.PI*i/48);
    const along=new V().crossVectors(across,N).normalize();
    const A=range(across),L=range(along),area=A.len*L.len;
    if(best&&best.area<=area)continue;
    best={area,along:L.len>A.len?along:across};
  }
  const Z=best.along;
  if(r.copy(Z).applyQuaternion(b.q).z>0)Z.negate();
  const X=new V().crossVectors(N,Z).normalize();
  const plane=new Q().setFromRotationMatrix(new M().makeBasis(X,N,Z)).invert();
  const A=range(X),B=range(N),L=range(Z);
  const centre=X.multiplyScalar(A.mid).addScaledVector(N,B.mid).addScaledVector(Z,L.mid);
  return {plane,centre,length:L.len,width:A.len,depth:B.len};
}

export function place(g,held){
  if(!held?.handle||!held.b.held)return false;
  const o=held;
  o.mode=!o.mode;
  o.rest??=bounds(o.b);o.stamp=-10;
  if(!o.rest)o.mode=false;
  if(o.mode){
    o.goal=new V();o.aim=new Q();o.pads=[new V(),new V()];
    const x=g.ui?.input?.actionLabel('drop')||'X';
    const rotate=g.ui?.input?.actionLabel('rotate')||'Z';
    g.ui?.hint('Aim at the ground. Press '+rotate+' to turn and '+x+' to set down.',3.4,o);
  }else g.ui?.hint('Free grip. Swing or throw the piece.',2.1,o);
  return true;
}

function landing(g,o,front){
  const w=g.world,b=o.b,hero=g.hero,box=o.rest,R=Math.min(box.length*.473,13);
  const aimHit=g.cam.aim(27,false,true),target=aimHit.point;
  // Keep the character clear of the near end, even with a steep downward aim.
  const aim=target.clone().sub(hero.pos).setY(0);
  const L=aim.length(),minReach=Math.min(17,R+1.35);
  let dist=clamp(L,minReach,Math.max(14,Math.min(35,box.length+10)));
  if(L<.04)aim.copy(front).setY(0);
  aim.normalize();
  const heading=front.clone().setY(0).normalize().applyAxisAngle(up,o.twist);
  // A level sight line through a doorway may hit its back wall, far
  // beyond the stairs. Use the first substantial rise under the deck.
  // A downward aim onto a flat surface still targets the chosen point.
  if(box.length>2.55&&box.depth<box.length*.43&&Math.abs(heading.dot(aim))>.74&&
      (front.y>-.13||aimHit.normal.y<.46)){
    const base=hero.pos.clone().addScaledVector(up,-.226);
    const solid=col=>{
      const p=w.byCol.get(col.handle);
      return col.handle!==w.playerCollider&&(!p||!p.body||p.body.placed&&p.body!==b);
    };
    const rise=w.ray(base,aim,dist+R,solid);
    if(rise&&rise.t>1.025&&Math.abs(rise.normal.y)<.68){
      const high=w.ray(base.clone().addScaledVector(aim,rise.t+.47).addScaledVector(up,2.41),down,3.48,solid);
      if(high&&high.point.y>base.y-.19&&high.point.y<base.y+1.85)
        dist=Math.min(dist,Math.max(minReach,rise.t+.143));
      else dist=Math.min(dist,Math.max(minReach,rise.t-R-.15));
    }
  }
  const center=hero.pos.clone().addScaledVector(aim,dist);
  const eligible=c=>{
    if(c.handle===w.playerCollider)return false;
    const p=w.byCol.get(c.handle);
    return !p||!p.body||p.body!==b&&!p.body.held&&(p.body.frozen||p.body.sleep)&&p.body.mass>.58;
  };
  const start=clamp(target.y+.86,hero.pos.y+.49,hero.pos.y+3.9);
  const height=(p)=>{
    const query={x:p.x,y:start+.27,z:p.z};
    const hit=w.ray(query,down,14,eligible);
    return hit&&hit.normal.y>.34?hit.point.y:w.floorAt?.(p.x,p.z)??hero.pos.y-.885;
  };
  const left=o.pads[0].copy(center).addScaledVector(heading,-R);
  const right=o.pads[1].copy(center).addScaledVector(heading,R);
  left.y=height(left);right.y=height(right);
  const slope=clamp((right.y-left.y)/Math.max(.23,2*R),-.676,.676);
  const along=heading.clone().setY(slope).normalize();
  const across=new V().crossVectors(up,along).normalize();
  const N=new V().crossVectors(along,across);
  o.aim.setFromRotationMatrix(new M().makeBasis(across,N,along)).multiply(box.plane);
  center.y=(left.y+right.y)*.5;
  // The highest intervening tread sets the approach height. Do not drive
  // a held collider into the stairs while it is turning in the player's hand.
  let raise=0;
  for(const x of [-1,0,1])for(const z of [-1,0,1]){
    const test=point.copy(center).addScaledVector(across,box.width*.413*x).addScaledVector(along,R*z);
    raise=Math.max(raise,height(test)-test.y);
  }
  center.y+=Math.min(3,raise);
  o.goal.copy(center).addScaledVector(N,box.depth*.5+.105).sub(point.copy(box.centre).applyQuaternion(o.aim));
  for(const p of o.pads)p.y+=.042;
}
export function manipulate(g,o,target,dt,front){
  const {b,handle,spot}=o,body=b.rb;
  const weight=Math.min(1,Math.cbrt(b.mass)*.249);
  const w=g.world;
  // Both halves of the constraint act on the same local point. Pulling
  // near the mass centre translates it. Grabbing a corner also turns it.
  const arm=r.copy(handle).applyQuaternion(b.q);
  spot.copy(b.t).add(arm);
  const omega=body.angvel(),v=body.linvel();
  if(o.mode&&o.rest){
    if(w.time-o.stamp>=.039){landing(g,o,front);o.stamp=w.time}
    q.copy(b.q).invert().premultiply(o.aim);
    if(q.w<0)q.set(-q.x,-q.y,-q.z,-q.w);
    const angle=2*Math.acos(clamp(q.w,-1,1));
    spin.set(q.x,q.y,q.z).normalize().multiplyScalar(Math.min(4.2,angle*6.92));
    d.copy(o.goal).sub(b.t);
    d.y+=Math.min(1.74,angle*b.reach*.341);
    d.multiplyScalar(6.6).clampLength(0,11.67);
  }else{
    d.copy(target).sub(spot);
    // Progressive pull with an angular governor. Keep a caught wall
    // pendulous, but never rotate a 10-metre beam through the player.
    const reach=Math.max(.36,b.reach);
    const rel=u.copy(v).add(side.copy(omega).cross(arm));
    const lever=clamp(arm.length()/reach,0,1);
    const drag=side.copy(d).multiplyScalar(5.73).sub(rel).clampLength(0,12+reach*1.4);
    spin.copy(arm).cross(drag).multiplyScalar(.684/(.21+reach*reach*.47));
    spin.add(side.copy(arm).cross(up).multiplyScalar(lever*.63/(.56+reach)));
    spin.addScaledVector(omega,.68).clampLength(0,Math.min(4.38,7.2/(reach+.23)));
    d.multiplyScalar(8.41-weight*3.721).sub(side.copy(spin).cross(arm).multiplyScalar(.45)).clampLength(0,34-weight*21);
  }
  vel.copy(v).lerp(d,1-Math.exp(-(26-weight*12)*dt));body.setLinvel(vel,true);
  vel.copy(omega).lerp(spin,1-Math.exp(-(o.mode?21:14)*dt));body.setAngvel(vel,true);
}
export function setDown(g,o){
  const b=o.b;
  b.held=false;b.free=g.world.time+1;b.thrown=0;
  b.rb.setGravityScale(b.paper?.34:1,true);
  // Keep linear and angular momentum if released in transit. At low speed,
  // leave the joints alone and give the frame time to find its bearings.
  const v=vel.copy(b.rb.linvel()).multiplyScalar(.23).clampLength(0,2.94);
  b.rb.setLinvel(v,true);b.v.copy(v);
  b.rb.setAngvel(vel.copy(b.rb.angvel()).multiplyScalar(.17),true);
  b.placed=true;b.grace=g.world.time+1.35;
  waken(g,b);
}
function waken(g,b){
  b.idle=0;b.keep=false;b.calm=0;g.world.kept.delete(b);
  for(const p of b.pieces){p.born=g.world.time;g.world._writeXf(p,true)}
}
