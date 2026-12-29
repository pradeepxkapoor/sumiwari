import {Vector3, Quaternion, MathUtils} from 'three/webgpu';
import {MAX_SLOTS} from '../engine/world.js';
const V=Vector3,Q=Quaternion,clamp=MathUtils.clamp;
const labels=['Timber','Lacquered post','Roof tiles','Stone','Plaster','Concrete','Black glass','Bamboo','Iron','Paper','Paving','Straw','Eruption','Lantern'];
function label(p) {
  const t=p.tag;
  if(t?.orbit)return 'Orbiting shard';
  if(t?.stem!=null)return 'Bamboo stalk';
  if(t?.bank)return 'Lava bank';
  if(t?.reed)return 'Reeds';
  if(t?.lotus)return 'Lotus';
  if(t?.bell)return 'Temple bell';
  if(t?.offering)return 'Offering';
  return labels[p.mat.id];
}
const span=(x,a,b)=>clamp(Number.isFinite(+x)?+x:1,a,b);
export const SETTINGS={
  density:{min:.25,max:3,step:.05,name:'Density'},
  strength:{min:.35,max:3,step:.05,name:'Material strength'},
  fracture:{min:.3,max:2.5,step:.05,name:'Fracture intensity'}
};

// The lab keeps immutable design data, separate from the pieces, colliders
// and rigid bodies in play. A group can cross structure boundaries. One
// structure can equally contain several independently restorable objects.
export class Lab {
  constructor(g){
    this.g=g;this.w=g.world;this.catalog=new Map();this.records=new Map();
    this.w.on.remember=(p,retire=false)=>this.touch(p,retire);
    this.preferences={density:1,strength:1,fracture:1};
    this.sequence=0;this.recent=[];
  }
  get locked(){return !!this.g.challenge?.cur&&this.g.challenge.state!=='done'}
  reset(){
    this.restoring=false;this.catalog.clear();this.records.clear();this.recent.length=0;
    this.sequence=0;this.rid=0;this.lastPlaced=null;this.selected=null;
    this.counts=new Map();
  }
  start(){
    this.reset();
    this.capture([...this.w.pieces],this.g.kit);
  }
  configure(values={},remember=true){
    if(this.locked&&remember)return false;
    const {w}=this;
    for(const [key,{min,max}] of Object.entries(SETTINGS)){
      if(!(key in values))continue;
      const value=span(values[key],min,max);
      if(key==='density'&&Math.abs(w.density-value)>1e-5)this.weigh(value);
      w[key]=value;
      if(remember)this.preferences[key]=value;
    }
    return true;
  }
  weigh(value){
    const w=this.w,ratio=value/w.density;
    for(const q of w.pieces){
      q.mass*=ratio;q.cap*=ratio;
      if(q.body?.light)q.col.setMass(q.mass);
      else if(q.col)q.col.setDensity(q.mat.dens*value);
    }
    for(const b of w.bodies){
      b.mass*=ratio;
      b.rb.recomputeMassPropertiesFromColliders();
      for(const p of b.pieces)if(p.col?.activeEvents())p.col.setContactForceEventThreshold(Math.max(b.mass*98,p.mat.tough*p.vol**.667*12));
    }
  }
  create(name,placed){
    const id=++this.sequence,n=1+(this.counts.get(name)||0);
    this.counts.set(name,n);
    const item={id,placed,name,n,rows:[],links:new Set(),centre:new V(),size:0,mass:0,touched:0,live:0,loose:0,removed:0};
    this.catalog.set(id,item);return item;
  }
  capture(all,kit,placedName=null){
    const w=this.w,temp=new Map(),entries=[],origins=new Map();
    const place=placedName?this.create(placedName,true):null;
    for(const p of all){
      if(!p||p.dead||p.objectId)continue;
      // Untagged masonry is restored in contiguous groups. Articulated
      // fittings use their hand-authored boundary even at shared footings.
      const key=place||p.assembly||p.tag?.stem||p;
      let group=place||temp.get(key);
      if(!group){
        group=this.create(p.assembly?.name||label(p),false);temp.set(key,group);
        if(key===p&&!p.body&&!p.tag?.loose){
          const stack=[p];
          while(stack.length){
            const member=stack.pop();
            for(const bond of member.bonds){
              const other=bond.a===member?bond.b:bond.a;
              if(other.objectId||other.assembly||other.tag?.stem!=null||other.tag?.loose||other.body||temp.has(other))continue;
              temp.set(other,group);stack.push(other);
            }
          }
        }
      }
      const id=this.rid++,b=p.body,o=this.g.orbit?.get(p);
      const row={id,group,live:p,at:p.worldPos(new V()),rot:p.worldQuat(new Q()),
        shells:p.shells,mat:p.mat,st:p.struct,options:{off:p.off,grain:p.grain,tag:p.tag,rand:p.rand,vis:p.vis,ground:p.ground,isBox:!!p.box},
        capacity:p.cap/w.density,
        moving:b?{vel:new V().copy(b.rb.linvel()),ang:new V().copy(b.rb.angvel()),gravity:b.rb.gravityScale()}:null,
        orbit:o?{p:o.p.clone(),phase:o.phase,h:o.h,time:o.time}:null};
      p.parentId=id;p.objectId=group.id;delete p.assembly;
      this.records.set(id,row);origins.set(p,row);
      group.rows.push(row);group.centre.add(row.at);group.size+=p.alloc.n;group.mass+=p.mass/w.density;
      entries.push(row);
    }
    for(const row of entries){
      for(const joint of row.live.bonds){
        if(joint.a!==row.live)continue;
        const to=origins.get(joint.b);
        if(!to)continue;
        const at=new V().fromArray(joint.pa).applyQuaternion(row.rot).add(row.at);
        const seam={a:row,b:to,at};
        row.group.links.add(seam);to.group.links.add(seam);
      }
    }
    for(const {piece,...rest}of kit?.leaves||[]){
      const row=origins.get(piece);
      if(row)(row.leaves??=[]).push(rest);
    }
    for(const lamp of kit?.lamps||[]){
      const row=origins.get(lamp.owner);if(row)(row.lights??=[]).push(lamp.clone());
    }
    for(const group of new Set(entries.map(r=>r.group))){
      group.centre.multiplyScalar(1/group.rows.length);group.live=group.rows.length;
      if(!group.placed&&group.rows.length>5&&!group.name)group.name='Structure';
    }
    if(place){this.lastPlaced=place.id;this.selected=place.id}
    return place;
  }
  touch(p,retire=false){
    if(!p.objectId)return;
    const row=this.records.get(p.parentId);
    if(retire&&row?.live===p)row.live=null;
    if(this.restoring)return;
    const item=this.catalog.get(p.objectId);
    if(!item||item.touched&&this.w.time-item.touched<.29)return;
    item.touched=this.w.time+.0001;
    if(this.recent[0]!==item.id){
      const ix=this.recent.indexOf(item.id);
      if(ix>=0)this.recent.splice(ix,1);
      this.recent.unshift(item.id);
      if(this.recent.length>50)this.recent.pop();
    }
  }
  title(item){return !item?'':item.name+(this.counts.get(item.name)>1?' '+item.n:'')}
  atCrosshair(){
    return this.catalog.get(this.g.cam.aim(120,true).piece?.objectId);
  }
  inspect(){
    const items=[...this.catalog.values()];
    for(const item of items){
      item.live=0;item.loose=0;item.heat=0;item.removed=0;item.worn=0;
      item.metres=Math.round(item.centre.distanceTo(this.g.hero.pos));
    }
    for(const p of this.w.pieces){
      const item=this.catalog.get(p.objectId);
      if(!item)continue;
      item.live++;
      if(p.body&&!this.g.orbit?.has(p))item.loose++;
      if(p.burning)item.heat++;
      if(p.strain>.085||p.burn>.03||p.gen)item.worn++;
    }
    for(const item of items){
      item.removed=item.rows.reduce((sum,r)=>sum+(r.live?0:1),0);
      item.damaged=!!(item.removed||item.loose||item.heat||item.worn);
    }
    const focus=this.atCrosshair();
    const score=item=>(item===focus?-10000:item.placed?-6000:item.damaged?-3000:0)+item.metres-Math.min(52,Math.sqrt(item.rows.length)*4);
    return items.sort((a,b)=>score(a)-score(b)||b.id-a.id);
  }
  mostRecent(){
    return this.recent.map(id=>this.catalog.get(id)).find(item=>item?.damaged);
  }
  restore(id){return this.rebuild(id,false)}
  remove(id){return this.rebuild(id,true)}
  rebuild(id,discard){
    const {g,w}=this,item=this.catalog.get(+id);
    const feedback=msg=>{this.message=msg;g.ui?.hint?.(msg);return false};
    if(!item||this.locked)return feedback('Leave the challenge to use the lab.');
    if(discard&&!item.placed)return false;
    const remove=[...w.pieces].filter(p=>p.objectId===item.id);
    const reclaim=remove.reduce((n,p)=>n+(p.alloc?.n||0),0);
    if(!discard&&(w.available()+reclaim<item.size||MAX_SLOTS-w.nextSlot+w.freeSlots.length+remove.length<item.rows.length)){
      return feedback('Make room by removing a placed object or clearing loose fragments.');
    }
    this.restoring=true;
    const leave=()=>{this.restoring=false};
    try{
      const kit=g.kit;
      kit.lamps=kit.lamps.filter(l=>l.owner?.objectId!==item.id);
      for(const q of remove){g.orbit?.delete(q);w._remove(q)}
      w.risers=w.risers.filter(o=>!o.p.dead);
      w.queue=w.queue.filter(o=>!o.p.dead);
      for(const b of w.shears)if(b.b.dead)w.shears.delete(b);
      for(const p of w.slippery.keys())if(p.dead)w.slippery.delete(p);
      const pow=g.powers;
      pow.held=pow.held.filter(o=>!o.b.dead);
      if(pow.lift)for(const b of pow.lift.set)if(b.dead)pow.lift.set.delete(b);
      if(!pow.held.length&&!pow.lift)g.audio.loop('lift',false);
      for(const b of pow.current.live)if(b.dead)pow.current.live.delete(b);
      this.recent=this.recent.filter(x=>x!==item.id);
      if(discard){
        for(const r of item.rows)this.records.delete(r.id);
        this.catalog.delete(item.id);
        if(item.id===this.lastPlaced)this.lastPlaced=null;
        if(item.id===this.selected)this.selected=null;
        this.message=this.title(item)+' removed';
        g.ui?.hint?.(this.message);
        return true;
      }
      const fresh=[],leaves=[];
      for(const row of item.rows){
        const {shells,options,at,rot,mat,moving,orbit,st}=row;
        const q=w.add(shells,mat,at,rot,options);
        if(!q)throw Error('Restore allocation failed for '+item.name);
        q.objectId=item.id;q.parentId=row.id;
        if(moving){
          const b=w.makeBody([q],moving.vel,moving.ang);
          b.rb.setGravityScale(moving.gravity,true);
          if(orbit){b.rb.setAngularDamping(.019);g.orbit?.set(q,{...orbit,b})}
        }else{
          w.setStatic(q);q.cap=row.capacity*w.density;
          if(st){q.struct=st;st.pieces.add(q);w.structs.add(st);w.dirty.add(st)}
        }
        row.live=q;fresh.push(q);
        if(row.leaves)for(const leaf of row.leaves)leaves.push({...leaf,piece:q});
        if(row.lights)for(const lamp of row.lights)kit.lamps.push(Object.assign(lamp.clone(),{owner:q}));
      }
      // Restore the original joints without recalculating the strength of
      // neighbouring damaged objects. Join only to surviving solid material.
      let adjacent;
      const jointEnd=(row,pt)=>{
        if(row.live&&!row.live.dead&&!row.live.body)return row.live;
        if(!adjacent){
          adjacent=new Map();
          for(const p of w.pieces){
            if(p.body||!p.gen||p.parentId==null)continue;
            let group=adjacent.get(p.parentId);
            if(!group)adjacent.set(p.parentId,group=[]);
            group.push(p);
          }
        }
        for(const p of adjacent.get(row.id)||[]){
          if(p.col&&p.pos.distanceTo(pt)<p.r+.17&&pt.distanceTo(p.col.projectPoint(pt,true).point)<.173)return p;
        }
      };
      for(const seam of item.links){
        const a=jointEnd(seam.a,seam.at),b=jointEnd(seam.b,seam.at);
        if(a&&b&&a.struct===b.struct)w.bond(a,b,seam.at);
      }
      if(leaves.length)g.leaves.append(leaves);
      item.touched=0;this.selected=item.id;
      this.keepClear(fresh);
      const centre=item.centre;
      g.fx.ring(centre,Math.min(5.6,1.24+Math.cbrt(fresh.length)*.59),.453,null,up);
      g.audio.play('restore',centre,.78,1.1);
      this.message=this.title(item)+' restored';g.ui?.hint?.(this.message);
      return true;
    }finally{leave()}
  }
  keepClear(parts){
    const g=this.g,h=g.hero,head=h.pos.clone(),point=new V(),base=new V();
    // Check the capsule against new hulls before returning control. Don't
    // disturb a player who is simply standing on top of the object.
    const inside=v=>{
      for(const q of parts){
        if(q.body||q.pos.distanceToSquared(v)>(q.r+1)**2)continue;
        for(const y of [0,.49,-.485]){
          point.copy(v).y+=y;
          if(point.distanceTo(q.col.projectPoint(point,true).point)<.319)return true;
        }
      }
      return false;
    };
    if(!inside(head))return;
    const backward=g.cam.yaw+Math.PI;
    for(const r of [1.17,2.74,4.6,7.1,11.5])for(let i=0;i<12;i++){
      const angle=backward+i*Math.PI/6;
      base.set(head.x+Math.sin(angle)*r,head.y+.783,head.z+Math.cos(angle)*r);
      const floor=this.w.ray(base,down,7.76,q=>!this.w.byCol.get(q.handle)?.body);
      if(!floor||floor.normal.y<.51)continue;
      const here=floor.point.clone().addScaledVector(up,.923);
      if(inside(here)||this.w.ray(here,up,.93))continue;
      h.spawn(floor.point.toArray(),Math.PI-h.yaw);g.cam.snap();return;
    }
    h.spawn(g.def.spawn,Math.PI-h.yaw);g.cam.snap();
  }
  clearLoose(){
    if(this.locked)return 0;
    let n=0;
    for(const b of [...this.w.bodies]){
      // A route built from a small roof section is still a structure.
      if(b.gone||b.held||b.placed||b.slab||b.steppedUntil>this.w.time||b.pieces.size>8)continue;
      for(const p of [...b.pieces]){
        if(this.g.orbit?.has(p))continue;
        this.w._remove(p);n++;
      }
    }
    return n;
  }
}
const up=new V(0,1,0),down=new V(0,-1,0);

