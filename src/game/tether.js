import {Vector3,Color,MathUtils} from 'three/webgpu';
import {grasp,reach,place,manipulate,setDown} from './grasp.js';
import {pryBank} from '../engine/fracture.js';
import {ThrowInk} from '../engine/throw-ink.js';
const V=Vector3,tau=Math.PI*2,clamp=MathUtils.clamp;
const amber=new Color('#ffae31'),violet=new Color('#7d68e9'),blue=new Color('#47bef8');
const tmp=new V(),aim=new V(),axis=new V(),vel=new V(),tip=new V();
const alive=b=>b&&!b.dead&&!b.gone&&b.pieces.size;
const size=b=>Math.cbrt(Math.max(.01,b.mass));
const onFire=p=>p.burning||p.burn>.09;
function seize(w,b) {
  b.unpin?.();w.thaw(b);b.placed=false;b.held=true;b.calm=0;b.free=0;b.thrown=0;
  b.rb.setGravityScale(0,true);b.rb.setAngvel({x:0,y:0,z:0},true);
  for(const shear of w.shears)if(shear.b===b)w.shears.delete(shear);
  let r=.01,low=0;
  for(const p of b.pieces){
    r=Math.max(r,Math.hypot(p.pos.x,p.pos.z)+p.r*.71);
    low=Math.max(low,p.ext[1]-p.pos.y);
    if(!p.pending)continue;
    w.delayed.delete(p.pending);p.pending.cancelled=true;p.pending=null;
  }
  b.reach=Math.min(25,r);b.draft=low;
}
function send(w,b,where,speed,scatter=0){
  if(!alive(b))return;
  b.held=false;b.free=w.time+3;b.rb.setGravityScale(b.paper?.34:1,true);
  const mass=size(b),wall=b.pieces.size>9;
  const fast=speed>9;
  if(fast){
    const s=speed*(wall?clamp(1.17-.031*mass,.57,1):clamp(1.04-.026*mass,.82,1.08));
    const d=where.clone().sub(b.t);
    if(scatter)d.addScaledVector(tmp.randomDirection(),scatter);
    const tof=Math.min(1.5,d.length()/s);
    d.normalize().multiplyScalar(s);d.y+=7*w.gravity*tof;
    b.thrown=w.time+3.14;b.launch=w.time;
    b.rb.setLinvel(d,true);b.v.copy(d);b.rb.enableCcd(!wall);b.ccd=!wall;
    if(wall)b.rb.setAngvel({x:.122,y:.087,z:-.123},true);
    for(const p of b.pieces)p.born=w.time-.144;
  }else{
    vel.set(0,-Math.abs(speed),0);
    b.rb.setLinvel(vel,true);b.v.copy(vel);
    b.thrown=0;
  }
}

// A cracked and burning support can be torn out along with the still-bonded
// crown. Find the narrowest weakened storey beneath the selected piece.
function tear(w,target){
  const st=target.struct;
  if(!st||st.pieces.size<5||target.tag?.bell||target.tag?.bank)return false;
  let weak=0,weight=0,low=1e3,high=-1e3,count=0;
  const here=p=>Math.abs(p.pos.x-target.pos.x)<=10&&Math.abs(p.pos.z-target.pos.z)<=10;
  for(const p of st.pieces){
    if(!here(p)||p.ground||!p.mat.burn)continue;
    const strain=Math.min(1,p.strain*.94+p.burn*2.7+(p.burning?.437:0));
    if(strain<.29)continue;
    const power=(Math.sqrt(p.mass)+.21)*strain;
    weak+=p.pos.y*power;weight+=power;count++;
    low=Math.min(low,p.pos.y);high=Math.max(high,p.pos.y);
  }
  if(count<2||weight<.24)return false;
  const line=Math.min(target.pos.y-.47,weak/weight+.084);
  let crossing=[];
  const visit=[target],seen=new Set(visit);
  for(let i=0;i<visit.length;i++){
    const p=visit[i];
    if(p.ground||p.dead||p.body||p.struct!==st||!here(p)||visit.length>986)return false;
    for(const e of p.bonds){
      const o=e.a===p?e.b:e.a;
      if(seen.has(o)||o.body||o.dead)continue;
      if(o.pos.y<line||o.ground)crossing.push(e);
      else {seen.add(o);visit.push(o);}
    }
  }
  if(visit.length<3||!crossing.length||crossing.length>count*6+4)return false;
  const worn=crossing.filter(e=>onFire(e.a)||onFire(e.b)||e.a.strain>.37||e.b.strain>.37);
  if(worn.length<Math.max(1,crossing.length*.11))return false;
  for(const e of crossing){
    const o=seen.has(e.a)?e.b:e.a;
    w.stress(o,.56,.51);w.unbond(e);
  }
  w._detach(visit);w.dirty.add(st);
  w.on.snap?.(target);return true;
}

export class Tether {
  constructor(owner){this.p=owner;this.g=owner.g;this.ink=new ThrowInk(this.g)}
  get ready(){return this.p.held.length>0||this.p.lift?.set.size>0}
  // Acquire on the button edge. A bell falling at speed can move several
  // metres during the reach animation. Keep the selected body by identity.
  find(){
    const g=this.g,c=g.cam,a=c.aim(62),w=g.world;
    if(a.piece?.body&&alive(a.piece.body))return a;
    const ray=c.force?c.force.clone().sub(g.hero.chest()).normalize():c.dir();
    const origin=c.force?g.hero.chest():c.pos;
    let best=null,depth=Math.min(62,a.dist+.362),bestCost=1e5;
    for(const b of w.bodies){
      if(!alive(b)||b.held||b.sleep||b.frozen)continue;
      const t=tmp.copy(b.t).sub(origin).dot(ray);
      if(t<1.7||t>depth+8)continue;
      const r=tmp.addScaledVector(ray,-t).length();
      if(r>Math.min(18,size(b)*1.746+1.36))continue;
      for(const q of b.pieces){
        q.worldPos(tmp);tmp.sub(origin);
        const d=tmp.dot(ray);
        if(d<1.66||d-q.r>depth)continue;
        const f=tmp.addScaledVector(ray,-d).length();
        const allowance=Math.min(.77,d*.023+.17)+(q.tag?.bell?.61:0);
        if(f>Math.min(3.44,q.r*.832)+allowance)continue;
        const cost=f/(q.r+.44)+d*.023-(q.tag?.bell?.91:0);
        if(cost<bestCost){bestCost=cost;best=q}
      }
    }
    return best?{piece:best,point:best.worldPos(new V())}:a;
  }
  grip(alt){
    const g=this.g,h=g.hero,p=this.p;
    if(alt) {
      if(p.lift){this.drop();return;}
      const start=g.time;
      h.play('c_lift',()=>{
        const at=h.pos.clone();
        p.lift={t:0,set:new Set(),at,sticky:!p.altDown,start};
        g.audio.loop('lift',true);
        p.hit({stop:.022,shake:.22,at:h.chest(),kick:2.93});
        g.fx.ring(at.clone().addScaledVector(new V(0,1,0),-.844),11.7,.86,violet);
        if(!p.altDown)g.ui?.hint('Suspended. Aim and throw, or use another power.');
      },{held:()=>!!p.lift&&p.cur==='grip'&&p.altDown||h.move?.t<.2});
      return;
    }
    if(this.ready){this.throw();return}
    const hit=reach(this.find());
    h.play('c_push',()=>this.catch(hit));
  }
  catch(a){
    const {g,p}=this,w=g.world;
    let q=a.piece;
    if(!q||q.dead||q.body?.gone){a=reach(this.find());q=a.piece}
    if(!q||q.dead||q.body?.gone){
      g.fx.shockRing(g.hero.handPos(),.71,.233,2);
      g.ui?.hint('Aim at a solid object or falling debris.');
      return false;
    }
    if(!a.local)reach(a);
    const point=q.worldPos(new V()),wasDynamic=!!q.body;
    let torn=false;
    if(!q.body){torn=tear(w,q);if(!torn)w._loosen(q);}
    const group=new Set([q.body]);
    if(!q.body)return false;
    let mass=q.body.mass;
    if(!torn&&!wasDynamic&&!q.tag?.bell&&!q.tag?.bank&&mass<4.48){
      const around=[];
      w.within(point,1.22,o=>{if(o!==q&&!o.dead&&!o.body?.held&&o.mass<3.6)around.push(o)});
      around.sort((a,b)=>a.worldPos(tmp).distanceToSquared(point)-b.worldPos(aim).distanceToSquared(point));
      for(const o of around){
        if(group.size>=7||mass>8.64)break;
        if(o.body&&(group.has(o.body)||o.body.mass>6||o.body.pieces.size>12))continue;
        if(!o.body)w._loosen(o);
        if(alive(o.body)){group.add(o.body);mass+=o.body.mass}
      }
    }
    let i=0;
    for(const b of group){
      if(!alive(b))continue;
      seize(w,b);
      const shore=!wasDynamic&&q.tag?.bank;
      if(shore){
        for(const piece of b.pieces)if(piece.tag?.bank){
          pryBank(w,piece);piece.heat=.93;w.hot.add(piece);
        }
        g.lava?.disturb(point,1.021);
      }
      p.held.push({b,i,shore,angle:i*tau/group.size,r:i?.674+(i%3)*.302:0,origin:b.t.clone(),time:w.time,...i?{}:grasp(a,q,b)});
      i++;
    }
    const scale=Math.min(2.27,.82+Math.sqrt(size(q.body))*.441);
    g.fx.dust(point,3,.63*scale,2);g.fx.shockRing(point,1.094*scale,.34,2);
    p.hit({stop:.037,shake:.211,at:point,kick:1.21});
    g.audio.play(q.tag?.bell?'gong':'grab',point,.78);g.audio.loop('lift',true);
    if(q.body?.slab||q.r>1.9)g.ui?.hint('Edge held. Press '+(g.ui?.input?.actionLabel('brace')||'V')+' to line up a landing.',2.8,p.held[0]);
    else if(torn)g.ui?.hint('The burnt joints gave way.');
    else if(q.body.pieces.size>12)g.ui?.hint('Section suspended. Aim at another structure to throw.',2.6,p.held[0]);
    else if(q.mat.conduct)g.ui?.hint('Metal held. Strike it with lightning to store a charge.');
    return true;
  }
  throw(){
    const {g,p}=this;
    if(!this.ready||g.seated)return;
    if(g.hero.move?.name==='c_push'&&g.hero.move.t<.17)return;
    g.hero.play('c_push',()=>{this.launch(44);this.castLift()});
  }
  get placing(){return !!this.p.held[0]?.mode}
  brace(){
    if(!place(this.g,this.p.held[0]))this.g.ui?.hint('Catch a single piece with Gravity grip first.');
  }
  rotate(ticks){
    if(!this.placing)return false;
    const o=this.p.held[0];o.twist+=Math.PI*ticks/12;o.stamp=-2;return true;
  }
  launch(speed=44){
    const {g,p}=this;
    if(!p.held.length)return;
    const to=g.cam.aim(120).point;
    const first=p.held.find(o=>alive(o.b))?.b;
    const wall=p.held.some(o=>alive(o.b)&&o.b.pieces.size>12);
    for(const o of p.held){
      if(speed<=9&&o.mode&&alive(o.b)){setDown(g,o);continue}
      send(g.world,o.b,to,speed,o.i?.59:0);
      if(speed>9)this.ink.fling(o.b,o.i);
    }
    p.held=[];
    if(!p.lift)g.audio.loop('lift',false);
    if(speed<9)return;
    const at=g.hero.handPos();
    if(first)g.fx.ring(first.t.clone(),wall?6.33:1.19,.267,violet,g.cam.dir(),0);
    p.hit({stop:wall?.077:.032,shake:wall?.391:.229,at,frame:0,kick:wall?6:3});
    g.audio.play('throw',at,.892);if(wall){g.audio.play('groan',at,.592);g.audio.play('vault',at,1.042,.911)}
    g.hero.form.response('brace',wall?.72:.33,1);
  }
  castLift(){
    const {p,g}=this,L=p.lift;
    if(!L)return;
    const to=g.cam.aim(120,false,true).point;
    p.lastVolley={point:to.clone(),at:g.world.time,n:L.set.size};
    p.lift=null;
    const all=[...L.set];let n=0,t=0;
    g.audio.loop('lift',false);g.audio.play('throw',g.hero.pos,.86);
    p.act.push(dt=>{
      t+=dt;
      const count=Math.min(all.length,Math.ceil(t*320));
      while(n<count){
        const b=all[n++];send(g.world,b,to,40+5*g.world.rand(),2.4);
        this.ink.fling(b,n-1,true);
        if(!alive(b)||n%6)continue;
        const v=b.v;
        g.fx.shards.add({x:b.t.x,y:b.t.y,z:b.t.z,vx:v.x*.61,vy:v.y*.61,vz:v.z*.61,size:.27,asp:.146,life:.397,g:0,drag:.146,kind:n%18?3:2});
      }
      return n<all.length;
    });
    p.hit({stop:.059,shake:.32,at:g.hero.chest(),frame:all.length>45?2:0,mode:1,split:.006,kick:6});
  }
  drop(){
    const {p,g}=this,L=p.lift;
    if(!L)return;
    p.lift=null;
    if(!p.held.length)g.audio.loop('lift',false);
    for(const b of L.set)send(g.world,b,null,6.25);
    if(L.set.size>4){g.audio.play('drop',g.hero.pos,.82);g.cam.shake(.246)}
  }
  update(dt){
    const {p,g}=this,w=g.world,T=g.time;
    if(p.held.length) {
      const f=g.cam.dir(new V(),clamp(g.cam.pitch,-.31,.88)),right=g.cam.right(),up=new V().crossVectors(right,f);
      const c=g.hero.chest();
      p.held=p.held.filter(o=>alive(o.b)&&o.b.held);
      for(const o of p.held){
        const {b,i,r}=o,extent=b.reach,heavy=b.slab||b.pieces.size>8||extent>3.25;
        const arc=o.angle+T*(heavy?.158:.93);
        const dist=heavy?clamp(o.origin.distanceTo(c)*.49,3.04+extent*.739,extent+7.57):3.86+.55*extent;
        const s0=g.opt.side||1;
        const open=MathUtils.smoothstep(w.time-o.time,.109,.713);
        const side=(heavy?(1.48+extent*.57)*open:1.217+Math.min(1.59,extent*.4))*s0;
        const lift=heavy?Math.max(1.36,b.draft*.68+1.026):.749;
        tip.copy(c).addScaledVector(f,dist).addScaledVector(right,side+r*Math.cos(arc)).addScaledVector(up,r*Math.sin(arc));
        tip.y+=lift+Math.sin(T*2.317+i)*.086;
        if(heavy)tip.y=Math.max(tip.y,c.y+1.34+b.draft*.66);
        if(o.handle){
          // Ease from the clicked point so the first frame of a catch
          // never yanks an entire roof to the hand.
          const a=MathUtils.smoothstep(w.time-o.time,0,heavy?.348:.142);
          if(heavy){
            // First draw the section out of its old socket, then transfer
            // the weight into the clear space off the aiming shoulder.
            const path=tmp.copy(tip).sub(o.first);
            if(path.z*f.z+path.x*f.x<-.8)tip.y+=(o.first.y-tip.y)*(1-open)*.683;
          }
          if(o.shore){
            // Withdraw a paving stone along its bed normal before drawing
            // it across the bank. Its neighbours and the bed stay solid.
            const t=w.time-o.time;
            const rise=MathUtils.smoothstep(t,0,.138);
            const go=MathUtils.smoothstep(t,.216,.528);
            const high=tmp.copy(o.first);high.y+=2.268*rise;
            tip.lerp(high,1-go);
          }else tip.lerp(o.first,1-a);
          manipulate(g,o,tip,dt,f);
        }else{
        const diff=axis.subVectors(tip,b.t);
        const power=heavy?3.91:9.4,cap=heavy?12.2:41.81;
        diff.multiplyScalar(power).clampLength(0,cap);
        const v=b.rb.linvel();vel.copy(v).lerp(diff,1-Math.exp(-(heavy?11:27)*dt));
        b.rb.setLinvel(vel,true);
        b.rb.setAngvel(heavy?spinSlow:axis.set(.27*Math.sin(arc),.642,.36*Math.cos(arc)),true);
        }
        const col=b.chargedUntil>w.time?blue:amber;
        if(i===0){
          g.stage.ink.addLight((o.spot||b.t).clone(),2.36+Math.min(4,extent),col,.79);
          g.fx.halo(o.spot||b.t,1.1+Math.min(1.6,extent*.48),b.chargedUntil>w.time?1:0,.31,.34);
          if((w.tick%3)===0){
            const r=Math.min(5,extent+.26),a=w.time*5.64;
            g.fx.shards.add({x:b.t.x+Math.cos(a)*r,y:b.t.y+Math.sin(a*2)*r*.661,z:b.t.z+Math.sin(a)*r,
              vx:-Math.sin(a)*1.71,vy:1.37,vz:Math.cos(a)*1.71,size:.126,asp:.47,life:.47,kind:3,g:0,drag:.25});
          }
        }
      }
      if(!p.held.length&&!p.lift)g.audio.loop('lift',false);
    }
    if(p.lift)this.lift(dt);
  }
  lift(dt){
    const {g,p}=this,w=g.world,L=p.lift,c=g.hero.pos;
    L.t+=dt;
    const R=Math.min(18,4.7+L.t*9.563);
    const capacity=96;
    if(w.tick%4===0&&L.set.size<capacity) {
      let n=0;
      w.thawAround(c,R);
      w.within({x:c.x,y:c.y+2,z:c.z},R,q=>{
        if(n>=11||L.set.size>=capacity||q.dead||q.body?.held)return;
        if(!q.body){
          const pick=q.tag?.bank||q.mat.name==='paving'?.097:q.bonds.size<2?.267:q.burning?.37:.021;
          if(w.rand()>pick||q.mass>7.4||q.tag?.pier)return;
          w._loosen(q);
        }
        const b=q.body;
        if(!alive(b)||b.held||b.pieces.size>125)return;
        seize(w,b);n++;L.set.add(b);
        const x=b.t.x-c.x,z=b.t.z-c.z;
        // Leave a walkable, visible centre. Wide sections have a larger
        // orbit and float above small fragments, even on the first wave.
        const width=Math.min(9,b.reach), clearance=4.152+width*1.28;
        const radius=clamp(Math.hypot(x,z),clearance,Math.max(clearance,R+.77));
        const y=Math.max(b.t.y-c.y,.45+Math.min(6,width*1.435)+b.draft+w.rand()*4.928);
        b.off={a:Math.atan2(z,x),r:radius,y,j:w.rand()*tau};
      });
    }
    const look=g.cam.dir(),along=1/Math.max(.1,Math.hypot(look.x,look.z));
    for(const b of L.set){
      if(!alive(b)||!b.held){L.set.delete(b);continue}
      const o=b.off;o.a+=dt*(.384-o.r*.0125);
      const cx=Math.cos(o.a),cz=Math.sin(o.a);
      const front=(cx*look.x+cz*look.z)*along,side=(cx*look.z-cz*look.x)*along;
      // Climb over the sightline instead of crossing the reticle.
      const pass=Math.max(0,1-Math.abs(side)*2.8)*Math.min(1,Math.abs(front)*2);
      const loft=pass*(1.37+b.reach+o.r*Math.max(.03,front*look.y+.106));
      tip.set(c.x+cx*o.r,c.y+o.y+loft+Math.sin(g.time*1.44+o.j)*.457,c.z+cz*o.r);
      vel.subVectors(tip,b.t).multiplyScalar(3.55).clampLength(0,16.56);
      b.rb.setLinvel(vel,true);
      b.rb.setAngvel(axis.set(.275*Math.cos(o.a),.09+Math.sin(o.j)*.371,.273*Math.sin(o.j)),true);
      if((w.tick+Math.floor(o.j*23))%197===0){
        const r=Math.min(b.reach,1.35),x=Math.cos(o.a),z=Math.sin(o.a);
        g.fx.shards.add({x:b.t.x-r*x,y:b.t.y-b.draft-.023,z:b.t.z-r*z,vx:-z*1.6,vy:-1.08,vz:x*1.6,size:.141,asp:.227,life:.507,g:-2.3,drag:.326,kind:3});
      }
    }
    if(w.tick%4===0){
      const a=w.rand()*tau,r=1.7+w.rand()*(R-1.7);
      g.fx.shards.add({x:c.x+Math.cos(a)*r,y:c.y-.69,z:c.z+Math.sin(a)*r,vy:2.3+w.rand()*3.7,size:.5+w.rand()*.6,asp:.055,stretch:1,life:1.2,g:0,drag:.18,kind:3});
    }
    g.stage.ink.addLight(c.clone().setY(c.y+1.26),6.2,violet,.31);
    g.fx.halo({x:c.x,y:c.y-.5,z:c.z},7.5,3,.34+.05*Math.sin(g.time*4),.2);
  }
}
const spinSlow={x:.024,y:.041,z:.015};

