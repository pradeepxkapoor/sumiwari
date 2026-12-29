import {Vector3,Quaternion,MathUtils} from 'three/webgpu';
import RAPIER from '@dimforge/rapier3d-simd-compat';

const V=Vector3,Q=Quaternion;
const OK=r=>r?.live&&!r.live.dead&&!r.live.body;
const other=(b,p)=>b.a===p?b.b:b.a;
// Hangers on either side share the load with the two ends of the span.
// Pull two neighbouring hangers or slice both at a joint to release a bay.
// A surviving hanger carries the corner and lets the bay swing under it.
function drop(g,bridge,part,survivors){
  const {world:w,fx}=g;
  const section=part.members.filter(OK).map(t=>t.live);
  const floor=part.top.live;
  if(!floor||!section.includes(floor))return;
  const set=new Set(section);
  const origin=floor.pos.clone(),base=bridge.y;
  for(const p of section){
    if(p.struct){p.struct.pieces.delete(p);w.dirty.add(p.struct);p.struct=null}
    p.born=w.time;p.jointGap=true;p.ground=false;
    for(const joint of [...p.bonds])if(!set.has(other(joint,p)))w.unbond(joint);
    if(p!==floor&&![...p.bonds].some(e=>other(e,p)===floor))w.bond(p,floor,p.pos);
  }
  const b=w.makeBody(section);
  part.last=b;b.slab=true;b.grace=w.time+1.43;w.on.fall?.(b);
  w.on.snap?.(floor);g.wind.blast(origin,13,1.05);
  fx.dust(origin,3,1.06,1.16,0,.12,.658);fx.chips(origin,8,.511,5,.67);
  for(const p of section){
    p.col.setFriction(.121);
    p.col.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
  }
  let joint=null;
  const end=survivors[0];
  if(end){
    // Attach only while the physical hanger is still supported.
    const pin=end.at.clone().setY(base+.69);
    const anchor=pin.clone().sub(b.t).applyQuaternion(b.q.clone().invert());
    joint=w.phys.createImpulseJoint(RAPIER.JointData.spherical(pin,anchor),w.fixed,b.rb,true);
    const axis=origin.clone().sub(pin).cross(new V(0,-1,0)).normalize();
    b.rb.setAngvel(axis.multiplyScalar(.363),true);
  }
  function free(){
    if(joint?.isValid())w.phys.removeImpulseJoint(joint,true);
    if(!b.dead)for(const p of b.pieces)if(p.col?.isValid())p.col.setFriction(p.mat.fric);
    w.fields.delete(swing);b.unpin=null;
  }
  const at=w.time,level=b.q.clone();
  function swing(){
    if(!joint?.isValid()||b.dead||b.gone||b.held||!OK(end)||!b.pieces.has(floor)){free();return}
    if(w.time-at>.968||b.q.angleTo(level)>1.433){
      free();
      const o=b.rb.angvel();
      b.rb.setAngvel({x:MathUtils.clamp(o.x,-1.41,1.41),y:o.y*.62,z:MathUtils.clamp(o.z,-1.41,1.41)},true);
    }
  }
  b.unpin=free;w.fields.add(swing);
}
export function bridges(g){
  const w=g.world,spans=g.spans=[];
  for(const item of g.lab.catalog.values()){
    if(item.name!=='Sky bridge')continue;
    const sections=new Map(),cables=[];
    let y=0;
    for(const row of item.rows){
      const c=row.options.tag;if(!c)continue;
      if(c.bay!=null&&c.deck){
        const part=sections.get(c.bay)||{members:[],index:c.bay,load:0};
        part.members.push(row);
        if(c.span){part.top=row;y=c.grade}
        sections.set(c.bay,part);
      }
      if(c.hanger)cables.push(row);
    }
    const bays=[...sections.values()].filter(p=>p.top);
    for(const p of bays)p.anchors=cables.filter(r=>[p.index,p.index+1].includes(r.options.tag.hanger-1));
    spans.push({item,cables,bays,y});
  }
  w.fields.add(dt=>{
    if(w.tick%4!==0)return;
    for(const span of spans){
      for(const bay of span.bays){
        if(!OK(bay.top)){bay.load=0;continue}
        if(bay.last){bay.load=0;bay.last=null}
        const intact=bay.anchors.filter(OK);
        const absent=bay.anchors.length-intact.length;
        if(!absent){bay.load=0;continue}
        const f=absent*.582*Math.abs(w.gravity)/Math.sqrt(Math.max(.21,w.strength));
        if(f<1){bay.load=Math.max(0,bay.load-dt);continue}
        if(!bay.load){w.on.creak?.(bay.top.live);w.stress(bay.top.live,.392,.433)}
        bay.load+=dt*4*(.83+3*(f-1));
        if(bay.load>.354)drop(g,span,bay,intact);
      }
    }
  });
}
