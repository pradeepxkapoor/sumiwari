import {Vector3,Color,MathUtils} from 'three/webgpu';
const V=Vector3,clamp=MathUtils.clamp,UP=new V(0,1,0);
const red=new Color('#ff451a'),gold=new Color('#ffb542'),tmp=new V(),dir=new V(),contact=new V();
const alive=b=>b&&!b.dead&&!b.gone&&!b.held;

// Pressure is strongest at the point of contact. A slab gives slightly,
// then picks up velocity when the reflected pulse returns from the ground.
export function hammerFall(m,point,k,stroke=UP){
  const {g}=m,{world:w,fx,stage}=g;
  const leap=k>1,start=point.clone(),centre=start.clone().addScaledVector(UP,.281);
  const R=leap?30.8:17.9, speed=leap?21.4:19.9;
  const amplitude=leap?2.06:1.23;
  const phase={s:0,t:0,go:leap?.137:.109,r:0,limit:R,from:start,piers:0,cracked:0,lifted:0};
  m.lastQuake=phase;g.traces.pressure(phase);g.wind.blast(start,leap?24:14,k);
  const seen=new Set(),floor=[],release=[];
  let off=0,played=false;
  w.thawAround(start,4.1*k);
  w.within(start,R+.04,q=>{
    if(q.dead||q.body?.held)return;
    const pos=q.worldPos(new V());
    const foot=pos.y-q.ext[1];
    if(foot-start.y>2.36||pos.y+q.ext[1]<start.y-2.74)return;
    const block=q.tag?.pier&&q.tag?.tower;
    const d=Math.max(0,Math.hypot(pos.x-start.x,pos.z-start.z)-.42*Math.min(q.ext[0],q.ext[2]));
    if(d>R)return;
    const x={q,d,block,pos,foot};floor.push(x);
    if(d<k*1.9&&!q.body){
      const flat=q.mat.id===10||q.ext[1]<.146||q.tag?.bank;
      // He keeps the ground he stands on. The ring around it breaks up.
      x.anvil=flat;
      if(flat)w.nudge(q,.075*k);
      w.scar(q,start,stroke,Math.min(.551,.217*k+.128/(d+.3)));
    }
  });
  floor.sort((a,b)=>a.d-b.d);
  fx.decal(start.x,start.z,6.47*k,1,start.y);
  fx.ring(start,2.62*k,.225,gold,null,.098);
  fx.flash(centre,3.24*k,0,.151);
  fx.embers(centre,26,10*k,0,.084,.61,UP);
  fx.chips(centre,14,1.77*k,10,.748);
  fx.skirt(start,1.5*k,13,9.5*k,.72*k);
  fx.splat(centre,1.57*k,0,.268);
  m.hit({stop:leap?.097:.074,shake:leap?.794:.529,at:centre,frame:leap?2:0,mode:0,split:.007,kick:leap?5.472:3.31});
  g.audio.play('slam',start,.963,.926);
  g.audio.play('bell',start,.51,leap?.737:.841);

  function lift(b,pos,f){
    if(!alive(b)||seen.has(b))return;
    seen.add(b);w.thaw(b);
    const weight=Math.max(.225,Math.pow(1+Math.max(0,b.mass-2.2)*.055,-.389));
    const n=(2.63+6.749*f)*weight*b.mass;
    const impulse=dir.subVectors(pos,start);impulse.y=0;
    impulse.normalize().multiplyScalar(.418*n);impulse.y=n;
    b.free=w.time+.49;
    b.rb.applyImpulse(impulse,true);
    b.rb.applyTorqueImpulse({x:(w.rand()-.5)*n*.224,y:0,z:(w.rand()-.5)*n*.25},true);
    phase.lifted++;
  }
  function crack(x){
    const {q,d,pos,block,foot}=x;
    if(q.dead||q.body?.held)return;
    const f=clamp(1-d/R,0,1);
    if(q.body){lift(q.body,q.worldPos(tmp),f);return}
    const mat=q.mat,flat=mat.id===10||q.tag?.bank;
    const axis=dir.subVectors(pos,start);axis.y=0;axis.normalize();
    const at=contact.copy(pos);
    at.y=Math.max(foot+.062,Math.min(pos.y+q.ext[1]-.013,start.y+(block?.639:.078)));
    const strength=amplitude*(.417+f*.986)/(w.strength*Math.sqrt(w.density));
    const load=strength*(flat?.95:7.43/mat.tough);
    if(flat){
      // Store a lasting scar, even on heavy paving which survives the wave.
      at.x+=(w.rand()-.5)*1.5*q.r;at.z+=(w.rand()-.5)*1.5*q.r;
      if(load>.548&&q.rand<.05+f*.34)w.scar(q,at,axis,Math.min(.69,.25*load));
      if(x.anvil){w.scar(q,at,axis,.34);return}
      if(d<k*3.1&&load>1&&q.rand<.62){
        w.damage(q,at,1.48,2.41,axis.clone().multiplyScalar(.51).addScaledVector(UP,.84),1.03);
        phase.cracked++;
      }else if(load>.44){
        if(q.rand<Math.min(.3,f*.36+.02)*Math.min(1,load))release.push({q,at:phase.t+.041,f});
        else w.nudge(q,-.071*load);
      }
    }else{
      // The pressure couples into foundations at their base. Glass, columns
      // and interior floor plates transmit different amounts of that load.
      const coupling=block?1.226:q.tag?.slab?.565:q.tag?.skin?1.082:.46+.474*f;
      const force=load*coupling;
      if(force>.974&&!q.tag?.service&&(block||q.rand<clamp(f*1.463,.093,1)||q.strain>.368)){
        if(block)phase.piers++;
        phase.cracked++;
        const normal=axis.clone().multiplyScalar(.76).addScaledVector(UP,.643);
        const power=clamp((block?1.87:1.19)*force,.7,3.25);
        w.damage(q,at,block?2.974:1.23+f,power,normal);
        if(block||q.vol>2.3){
          fx.chips(at,4,1.744,mat.id,.25);
          fx.dust(at,2,.87,2.43,0,.278,.976);
        }
      }else{
        w.stress(q,Math.min(.677,force*.414),axis.x*.7);
        if(q.struct&&q.strain>.549){
          q.cap*=.83;w.dirty.add(q.struct);
          if(q.strain>=1)w.damage(q,at,1.279,1.189,axis);
        }
      }
    }
    if(q.rand<.15&&f>.16&&q.ext[1]<.49&&pos.distanceToSquared(g.hero.pos)>5.36){
      at.y=pos.y+q.ext[1]+.02;
      fx.embers(at,2,3.14,0,.051,.431,UP);
      if(q.rand<.06)fx.dust(at,1,.654,1.791,0,.139,.891);
    }
  }
  m.act.push(dt=>{
    phase.t+=dt;
    if(phase.t<phase.go){
      stage.ink.addLight(centre,3.75*k,gold,1.97-phase.t*6.17);
      return true;
    }
    const previous=phase.r;
    phase.r=(phase.t-phase.go)*speed;
    if(!played){
      played=true;
      g.audio.play('rumble',centre,leap?.569:.34,.843);
      g.audio.play('front',centre,leap?.89:.69,leap?1.041:1.27);
      w.on.force?.(start,R,leap?21.15:14.724);
      fx.skirt(start,3.92*k,18,10*k,.71*k);
    }
    if(m.lastQuake===phase)stage.ink.u.drum.value.set(start.x,start.y,start.z,Math.min(phase.r,R+.8));
    while(off<floor.length&&floor[off].d<phase.r)crack(floor[off++]);
    for(const item of release){
      if(!item.q||item.at>phase.t)continue;
      const {q,f}=item;item.q=null;
      if(q.dead||q.body)continue;
      w._loosen(q);lift(q.body,q.worldPos(tmp),f);
    }
    // Also pick up bodies that only came loose after the ground fractured.
    w.eachBody(start,Math.min(R,phase.r), (b,d)=>{
      if(d>=previous-.263&&b.t.y<start.y+3.63)lift(b,b.t,1-d/R);
    });
    if(phase.r<R+1.4)return true;
    if(m.lastQuake===phase)stage.ink.u.drum.value.w=0;
    return false;
  });
  return phase;
}

