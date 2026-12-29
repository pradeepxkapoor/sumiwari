import {Vector3,Quaternion,MathUtils} from 'three/webgpu';
import RAPIER from '@dimforge/rapier3d-simd-compat';

const V=Vector3,Q=Quaternion,clamp=MathUtils.clamp;
const upright=r=>r?.live&&!r.live.dead&&!r.live.body;
const other=(edge,p)=>edge.a===p?edge.b:edge.a;

// Check for a timber path THROUGH each column, not a path up a paper door
// and back down through the roof. Retain support when a slice only shaves
// the outside of a post and its core still connects the two end bearings.
function carries(s){
  const foot=s[0]?.live,top=s[3]?.live;
  if(!foot||!top||foot.dead||foot.body||top.body||top.dead)return 0;
  const walk=[foot],seen=new Set(walk);
  let reserve=1;
  for(let i=0;i<walk.length;i++){
    const p=walk[i];
    if(p===top)return reserve;
    for(const e of p.bonds){
      const o=other(e,p);
      if(o.body||o.dead||seen.has(o))continue;
      if(o!==top&&s.ties.has(o.parentId)){
        if(p.parentId===s[2].id&&[...o.bonds].some(j=>other(j,o)===top))return reserve;
        continue;
      }
      if(o!==top&&o.parentId!==s[1].id&&o.parentId!==s[2].id)continue;
      if(o!==top)reserve=Math.min(reserve,clamp((o.vol/s.volume)*1.238,.02,1)*(1-.79*o.burn));
      walk.push(o);seen.add(o);
    }
  }
  return 0;
}

function rib(w,group,tile,rear){
  const pts=tile.map(k=>k.at),x=pts.reduce((x,p)=>x+p.x,0)/pts.length;
  const inner=Math.min(...pts.map(p=>p.z)),outer=Math.max(...pts.map(p=>p.z));
  return {x,inner,outer,rear,tile,trim:[],frame:group,stress:0,off:false,creak:false};
}
function nearest(array,x){
  return array.reduce((a,b)=>Math.abs(b.x-x)<Math.abs(a.x-x)?b:a,array[0]);
}
function breakaway(g,r,lever){
  const w=g.world,raft=r.tile.concat(r.trim).filter(upright).map(q=>q.live);
  r.off=true;
  if(!raft.length)return;
  const row=r.tile.find(upright)?.live;
  if(!row)return;
  const at=row.pos.clone();
  const structs=new Set(raft.map(p=>p.struct).filter(Boolean));
  // Keep neighbouring rafters and their tiles together. The remaining
  // roof still uses its own live joints and is solved again immediately.
  const anchor=r.inner-.62;
  const part=new Set(raft);
  for(const p of raft){
    if(p.ground)continue;
    p.struct?.pieces.delete(p);p.struct=null;
    for(const joint of [...p.bonds])if(!part.has(other(joint,p)))w.unbond(joint);
    if(p!==row&&![...p.bonds].some(j=>other(j,p)===row))w.bond(p,row,p.pos);
    p.born=w.time;p.jointGap=true;
  }
  const b=w.makeBody(raft);
  b.eave=true;b.slab=true;
  for(const p of raft){
    p.col.setFriction(.086);
    p.col.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
  }
  const polish=()=>{
    if(b.dead||b.gone||w.time>=b.grace||b.held){
      if(!b.dead&&!b.gone)for(const p of b.pieces)if(p.col?.isValid())p.col.setFriction(p.mat.fric);
      w.fields.delete(polish);
    }
  };
  w.fields.add(polish);b.grace=w.time+1.08;
  w.on.fall?.(b);
  for(const st of structs)w.dirty.add(st);
  const origin=new V(r.x,at.y,anchor);
  // The inner lip stays on its purlin for the first part of the fall.
  // This constraint carries gravity, spin and a player's interruption.
  const local=origin.clone().sub(b.t).applyQuaternion(b.q.clone().invert());
  const jd=RAPIER.JointData.spherical(origin,local);
  const joint=w.phys.createImpulseJoint(jd,w.fixed,b.rb,true);
  const age=w.time;
  const tilt=r.rear?.225:.496;
  b.rb.setAngvel({x:tilt,y:0,z:-lever*.22},true);
  const unpin=()=>{
    if(joint.isValid())w.phys.removeImpulseJoint(joint,true);
    b.unpin=null;w.fields.delete(hinge);
  };
  const hinge=()=>{
    if(b.dead||b.gone||b.held||!joint.isValid()){unpin();return}
    const t=w.time-age;
    if(t>(r.rear?.353:.441)||b.q.angleTo(new Q())>.488){
      unpin();
      const down=b.rb.linvel();
      b.rb.setLinvel({x:down.x,y:Math.min(down.y,-.14),z:Math.max(.21,down.z+.36)},true);
      const omega=b.rb.angvel();
      b.rb.setAngvel({x:clamp(omega.x*.49,.08,.871),y:clamp(omega.y,-.52,.52),z:clamp(omega.z,-.71,.71)},true);
    }
  };
  b.unpin=unpin;w.fields.add(hinge);
  w.on.snap?.(row);
  const p=new V(r.x,at.y-.22,r.outer+.47);
  g.wind.blast(p,13,.91);g.fx.chips(p,8,.74,2,.81);g.fx.dust(p,4,.72,1.84,0,.18,.61);
  w.on.force?.(at,5.4,1.21);
}

// Project dead load onto adjoining column lines. Lower bays rupture
// progressively. Upper rafters share load across a longer timber truss.
export function roofBearings(g,hall,stations){
  if(!hall)return;
  const w=g.world,rows=hall.rows;
  const columns=stations.map(x=>{const c=[];c.x=x;return c});
  for(const row of rows){
    const a=row.options.tag;
    if(a?.station!=null)columns[a.station][a.seat]=row;
  }
  for(const c of columns){
    c.ties=new Set([...c[2].live.bonds].map(e=>other(e,c[2].live)).filter(o=>o.mat.name==='lacquer'&&o.pos.y>c[2].at.y+.94).map(o=>o.parentId));
    c.volume=Math.min(c[1].live.vol,c[2].live.vol);
    c[3]=rows.filter(r=>r.mat.name==='wood'&&Math.abs(r.at.x-c.x)<.37&&Math.abs(r.at.z+20)<.34&&r.at.y>6.74&&r.at.y<7.58)
      .sort((a,b)=>a.at.y-b.at.y)[0];
  }
  const bays=[],upper=[],lower=[];
  for(let i=0;i<5;i++){
    const members=rows.filter(r=>{const t=r.options.tag;return t?.apron&&t.side===0&&Math.floor(t.bay/2)===i});
    if(members.length)lower.push(rib(w,i,members,false));
  }
  const high=rows.filter(r=>r.options.tag?.roof&&r.at.z>-22.4);
  for(const i of [-2,-1,0,1,2]){
    const members=high.filter(r=>clamp(Math.round(r.at.x/4.64),-2,2)===i);
    if(members.length)upper.push(rib(w,i+2,members,true));
  }
  for(const r of rows){
    if(r.mat.name!=='wood'||r.options.ground)continue;
    const {x,y,z}=r.at;
    if(z>-19.04&&y>7.01&&y<8.67&&Math.abs(x)<11.79)nearest(lower,x).trim.push(r);
    if(z>-21.05&&y>11.6&&y<13.04&&Math.abs(x)<8.21)nearest(upper,x).trim.push(r);
  }
  bays.push(...lower,...upper);
  const arch=g.bearings={bays,columns};
  // A full repair replaces the original pieces, even for the same object
  // id. Accumulated load must not transfer across an undo or a restoration.
  let reference=columns[0][0].live;
  w.fields.add(dt=>{
    if(w.tick%3)return;
    if(columns[0][0].live!==reference&&upright(columns[0][0])){
      reference=columns[0][0].live;
      for(const r of bays){r.off=false;r.creak=false;r.stress=0}
    }
    let lost=0;
    for(const c of columns){
      c.health=carries(c);
      lost+=1-c.health;
    }
    arch.lost=lost;
    for(const r of bays){
      if(r.off)continue;
      const intact=r.tile.filter(upright);
      if(!intact.length){r.off=true;continue}
      if(lost<.01){r.stress=0;r.creak=false;continue}
      let force=0,bias=0,lever=0;
      for(const c of columns){
        const d=c.x-r.x;
        const stress=(1-c.health)*Math.max(0,1-Math.abs(d)/(r.rear?7.41:5.33));
        force+=stress;lever+=stress*d;
        if(Math.abs(d)<2.12)bias+=1-c.health;
      }
      const mass=intact.length/r.tile.length;
      const moment=(force+.134*bias)*clamp(mass*1.09,.51,1)*Math.max(0,w.gravity);
      const capacity=(r.rear?1.157:.667)*Math.sqrt(w.strength);
      const over=moment/capacity-1;
      if(over<=0){r.stress=Math.max(0,r.stress-dt*3*.27);continue}
      if(!r.creak){
        r.creak=true;
        const key=r.trim.find(upright)?.live||intact[0].live;
        w.on.creak?.(key);w.stress(key,.421,clamp(lever,-1,1));
        const a=key.pos.clone();
        g.fx.dust(a,2,.39,.71,0,.09,.473);
        g.fx.chips(a,4,.28,0,.378);
      }
      r.stress+=dt*3*clamp(over+.325,.24,1.51)/(r.rear?.628:.293);
      if(r.stress>=1)breakaway(g,r,clamp(lever,-1,1));
    }
  });
}
