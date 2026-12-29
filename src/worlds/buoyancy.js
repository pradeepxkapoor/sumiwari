import {Vector3,Quaternion,MathUtils} from 'three/webgpu';
const V=Vector3,rot=new Quaternion(),cen=new V(),along=new V(),tap=new V(),impulse=new V();
const {clamp}=MathUtils;
// Work on the physics clock. A long stalk can meet the water at one end
// well before its centre descends to the pond. With three samples, the
// submerged end can slow and pivot up while the dry end is still falling.
export function buoyancy(g,inside,surface,splash){
  const w=g.world,store=new WeakMap();
  let last=-1;
  w.fields.add(dt=>{
    let drops=0,floaters=0;
    for(const b of w.bodies){
      if(b.dead||b.sleep||b.frozen||b.gone||b.stasis||b.held||!b.rb.isEnabled())continue;
      if(b.t.y>surface+6||!inside(b.t.x,b.t.z,1.49))continue;
      const woody=b.pieces.size<12;
      let cache=store.get(b);
      if(!cache||cache.n!==b.pieces.size||cache.p?.dead||cache.p?.body!==b){
        let p=null;
        for(const q of b.pieces)if(!p||q.mass>p.mass)p=q;
        if(!p)continue;
        const e=p.ext,ax=e.indexOf(Math.max(...e)),r=(e[(ax+1)%3]+e[(ax+2)%3])*.5;
        const branch=woody&&e[ax]>r*2.31&&e[ax]>.452;
        cache={p,ax,wide:branch?e[ax]*.874:0,rad:clamp(r,.049,.47),floats:woody&&p.mat.dens<.91,n:b.pieces.size,water:0};
        store.set(b,cache);
      }
      const {p,ax,wide,rad,floats}=cache,n=wide?3:1;
      if(b.t.y>(surface+rad+wide+.63)&&b.pieces.size===1)continue;
      if(++floaters>192)break;
      p.worldPos(cen);
      along.set(0,0,0).setComponent(ax,wide).applyQuaternion(p.worldQuat(rot));
      let wet=0,total=0;
      const ang=b.rb.angvel();
      for(let j=0;j<n;j++){
        tap.copy(cen).addScaledVector(along,j-1);
        if(!inside(tap.x,tap.z,.975))continue;
        const d=surface+rad-tap.y;
        if(d<0)continue;
        wet|=1<<j;
        const v=b.v.y+ang.z*(tap.x-b.t.x)-ang.x*(tap.z-b.t.z);
        if(!(cache.water&(1<<j))&&v<-.89&&w.time-(b.lastWater??-1)>.258&&drops<4){
          b.lastWater=w.time;
          const power=clamp(.279+Math.cbrt(b.mass)*.33-v*.068,.36,1.73);
          const at=tap.clone().setY(surface);
          splash(at,power);
          g.fx.embers(at,4+Math.floor(power*2),2.68*power,2,.037,.359);
          if(w.time-last>.11){g.audio.step(at,power*.63,'water');last=w.time}
          drops++;
        }
        const amount=clamp(d/Math.max(.093,rad*2),0,1);
        total+=amount/n;
        if(floats&&w.gravity>0){
          const a=clamp(14*w.gravity*amount/Math.max(.38,p.mat.dens)-v*amount*5.97,-11,52);
          b.rb.applyImpulseAtPoint(impulse.set(0,a*b.mass*dt/n,0),tap,false);
        }
      }
      cache.water=wet;
      if(total>0){
        const v=b.rb.linvel(),drag=Math.exp(-dt*total*(floats?2.6:1.91));
        b.rb.setLinvel({x:v.x*drag,y:v.y*drag,z:v.z*drag},false);
        if(floats){
          const v=b.rb.angvel(),brake=Math.exp(-4.61*total*dt);
          b.rb.setAngvel({x:v.x*brake,y:v.y*brake,z:v.z*brake},false);
        }
      }
    }
  });
}
