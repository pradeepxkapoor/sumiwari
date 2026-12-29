import {Vector3,MathUtils} from 'three/webgpu';
import {shearJoints} from '../engine/fracture.js';
const V=Vector3,clamp=MathUtils.clamp,up=new V(0,1,0);

// Follow the actual top vertex of the clipped stone as it emerges.
// Contact is counted once per moving mass, even across many colliders.
export function riseThrough(m,s,r,k,base){
  const {g}=m,w=g.world;
  const peak=new V(0,-Infinity,0),p=new V(),tip=new V(),origin=new V(),seen=new Set();
  for(const sh of s.shells)for(const {p:a} of sh.f){
    for(let j=0;j<a.length;j+=3){
      p.fromArray(a,j).applyQuaternion(s.quat);
      if(p.y>peak.y)peak.copy(p);
    }
  }
  const dir=up.clone().applyQuaternion(s.quat);
  const height=peak.y+s.pos.y-base.y;
  const stats=s.eruption={struck:0,falling:0,maxKick:0,joints:0,tip:new V()};
  const reach=clamp(.33+r*.147,.368,.681);
  w.rise(s,Math.max(.3,height+.119),.113+height*.0188,(spike,step,a)=>{
    if(step<=.0001)return;
    tip.copy(s.pos).add(peak);stats.tip.copy(tip);
    origin.copy(tip);origin.y-=step*.5;
    w.within(origin,Math.hypot(step*.57,reach),q=>{
      const b=q.body;
      if(q.dead||q.mat.id===12||b?.held||b?.gone||seen.has(b||q))return;
      if(q.worldPos(p).y+q.ext[1]<base.y+.143)return;
      seen.add(b||q);
      stats.struck++;
      const pos=tip.clone(),resist=Math.sqrt(w.density)*w.strength;
      if(!b){
        if(q.ground&&q.mat.id===10)return;
        if(k*12.4>q.mat.tough*resist)w.damage(q,pos,reach*2.225,2.174*k,dir);
        else w.stress(q,.471*k/resist,dir.x);
      }else{
        const fall=clamp(-b.v.y,0,33);
        w.thaw(b);b.free=w.time+.579;
        if(fall>1.15)stats.falling++;
        const impulse=clamp((12.714+.744*fall)*Math.sqrt(k)/Math.sqrt(1+b.mass*.116),1.26,22);
        stats.maxKick=Math.max(stats.maxKick,impulse);
        const thrust=dir.clone().lerp(up,.523).normalize().multiplyScalar(b.mass*impulse);
        b.rb.applyImpulseAtPoint(thrust,pos,true);
        if(b.pieces.size>1&&fall>1.14){
          const plane=up.clone().applyQuaternion(b.q.clone().invert());
          const low=plane.dot(q.pos),edges=16+Math.floor(k*6);
          const load=k*13+fall;
          let broken=shearJoints(w,b,plane,low+clamp(q.ext[1],.087,1.03),load,edges);
          if(!broken&&q.bonds.size){
            // A horizontal plate fails along a neighbouring seam instead.
            const across=dir.clone().applyQuaternion(b.q.clone().invert()).projectOnPlane(plane);
            let best=-1,normal,cut;
            for(const joint of q.bonds){
              const o=joint.a===q?joint.b:joint.a;
              if(o.body!==b)continue;
              const n=o.pos.clone().sub(q.pos).normalize();
              const likelihood=Math.abs(n.dot(across))+.019*n.z;
              if(likelihood>best){best=likelihood;normal=n;cut=n.dot(o.pos.clone().lerp(q.pos,.5))}
            }
            if(normal)broken=shearJoints(w,b,normal,cut,load,edges);
          }
          stats.joints+=broken;
        }
        if(fall>2.71||q.mat.tough*resist<k*7.9)w.damage(q,pos,.821,1.52+fall*.036,dir);
      }
      if(stats.struck<4){
        g.fx.embers(pos,5,6.77,0,.069,.377,up);
        g.fx.chips(pos,4,1.03,q.mat.id,.26);
        if(b&&stats.falling)g.audio.play(q.mat.burn?'wood_c':'stone_c',pos,.45,.784);
      }
    });
  });
  return stats;
}
