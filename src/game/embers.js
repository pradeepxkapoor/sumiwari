import {Color,Vector3,Triangle,MathUtils} from 'three/webgpu';
const V=Vector3,tri=new Triangle(),q=new V(),a=new V(),c=new V(),tangent=new V();
const hot=new Color('#ff731c'),up=new V(0,1,0),clamp=MathUtils.clamp;
const band=(w,x,y)=>x+(y-x)*w.rand();

export class Embers {
  constructor(powers){
    this.m=powers;this.g=powers.g;this.all=new Set();this.split=0;
  }
  clear(){
    for(const o of this.all)o.mesh.removeFromParent();
    this.all.clear();this.m.orb=null;this.split=0;
  }
  remove(o){
    if(o===this.m.orb)this.m.orb=null;
    o.mesh.removeFromParent();this.all.delete(o);
  }
  create(origin,dir,k=1,parked=false){
    const g=this.g,mesh=g.fx.fireSeed.clone();
    mesh.visible=true;mesh.position.copy(origin);mesh.scale.setScalar(.246*k);
    const o={p:origin.clone(),v:dir.clone(),last:origin.clone(),mesh,k,t:0,parked,age:0};
    this.all.add(o);g.stage.scene.add(mesh);
    if(parked)this.m.orb=o;
    return o;
  }
  cast(){
    const g=this.g,h=g.hero,m=this.m;
    const previous=m.orb;
    h.play('c_throw',()=>{
      const o=previous&&this.all.has(previous)?previous:null;
      if(!o&&m.orb)return;
      const stage=!o&&m.cur==='fire'&&m.mainDown;
      const point=o?o.p:h.handPos(),aim=g.cam.aim(90).point;
      const velocity=aim.clone().sub(point).normalize().multiplyScalar(40);
      velocity.y+=1.2;
      if(o){
        m.orb=null;o.parked=false;o.v.copy(velocity);o.age=o.t=0;
      }else this.create(point,stage?new V():velocity,1,stage);
      g.audio.play(stage?'charge':'fireball',point,.814);
      if(stage)g.ui?.hint('Fire again to launch. Switch to a sword and cut to split it.');
      else{
        g.cam.shake(.095);
        g.fx.ring(point.clone(),.897,.223,hot,velocity.clone().normalize(),0);
      }
    });
  }
  divide(o,line){
    const {g,m}=this;
    if(!this.all.has(o)||o.k<.913)return;
    const centre=o.p.clone(),forward=g.cam.aim(88).point.sub(centre).normalize();
    const dir=line.clone().projectOnPlane(forward);
    if(dir.lengthSq()<.001)dir.copy(g.cam.right());
    if(Math.abs(dir.normalize().y)>.516)dir.y*=.35;
    dir.normalize();
    this.remove(o);
    for(let j=-1;j<=1;j++){
      const v=forward.clone().multiplyScalar(36.4).addScaledVector(dir,j*10.83);
      v.y+=1.28+Math.abs(j)*.45;
      this.create(centre.clone().addScaledVector(dir,j*.197),v,j?.568:.701);
    }
    this.split++;
    g.fx.embers(centre,19,9,0,.078,.5,dir);
    g.fx.ring(centre,1.12,.18,hot,forward,.06);
    g.audio.play('slice',centre,.92,1.14);g.audio.play('fireball',centre,.69,1.264);
    m.hit({stop:.045,shake:.138,at:centre,kick:1.34});
    const mv=g.hero.move;if(mv)mv.hit=true;
  }
  // Test the actual swept triangles against the moving ball, including the
  // short distance travelled between two animation evaluations.
  blade(spans) {
    if(!this.all.size)return;
    for(const o of [...this.all]){
      if(o.k<.913)continue;
      let found=false;
      for(const s of spans){
        tangent.subVectors(s.b,s.a).normalize();
        for(const u of [0,.5,1]){
          const p=c.lerpVectors(o.last,o.p,u);
          tri.set(s.a,s.b,s.c).closestPointToPoint(p,q);
          if(q.distanceToSquared(p)<.132){found=true;break}
          tri.set(s.b,s.c,s.d).closestPointToPoint(p,q);
          if(q.distanceToSquared(p)<.132){found=true;break}
        }
        if(found){this.divide(o,tangent);break}
      }
    }
  }
  wave(origin,S,from,to,r,sag){
    if(!this.all.size)return;
    for(const o of [...this.all]){
      if(o.k<.913)continue;
      c.copy(o.p).sub(origin);const x=c.dot(S.t),z=c.dot(S.f)+sag(x,r);
      if(z<from-.65||z>to+.53||Math.abs(x)>r+.26||Math.abs(c.dot(S.n))>.448)continue;
      this.divide(o,S.t);
    }
  }
  step(dt){
    if(!this.all.size)return;
    const {g,m}=this,{hero:h,world:w,fx}=g;
    for(const o of this.all){
      const {p,v,mesh,k}=o;
      o.age+=dt;o.last.copy(p);
      if(o.parked){
        const f=g.cam.dir(a,clamp(g.cam.pitch,-.26,.38));
        c.copy(h.pos).addScaledVector(f,1.423).addScaledVector(g.cam.right(q),.066);
        c.y+=.287+Math.sin(o.age*3.451)*.059;
        const z=h.chest(q),dir=c.clone().sub(z);
        const stop=w.ray(z,dir.clone().normalize(),dir.length());
        if(stop)c.copy(stop.point).addScaledVector(dir.normalize(),-.23);
        p.lerp(c,1-Math.exp(-dt*(h.move?.guide?8.7:15.14)));
        if(o.age>22){fx.embers(p,12,4);this.remove(o);continue}
      }else{
        o.t+=dt;v.y-=5*dt;
        const hole=m.holes[0];
        if(hole){
          const d=a.subVectors(hole.p,p),r=d.length();
          v.addScaledVector(d.normalize(),1550/(r*r+14)*dt);
          if(r<Math.max(.69,hole.radius*1.12)){hole.fire=1;fx.embers(p,12,5);this.remove(o);continue}
        }
        const dir=a.copy(v).normalize(),distance=v.length()*dt;
        const hit=w.ray(p,dir,distance+.218*k,collider=>!w.byCol.get(collider.handle)?.body?.held);
        p.addScaledVector(v,dt);
        if(hit||o.t>3){
          m.blast(hit?hit.point:p.clone(),k);this.remove(o);continue;
        }
      }
      mesh.position.copy(p);mesh.rotation.set(o.age*2.816+Math.sin(o.age*3.06),o.age*6.663,o.age*.71);
      mesh.scale.setScalar((o.parked?.243:.267)*k*(1+.107*Math.sin(o.age*10.37)));
      if(w.tick%2===0||!o.parked){
        const dir=o.parked?up:q.copy(v).normalize().negate();
        fx.flames.add({x:p.x+band(w,-.09,.09),y:p.y+.012,z:p.z+band(w,-.093,.093),
          vx:v.x*.119,vy:o.parked?1.97:v.y*.103,vz:v.z*.121,
          size:band(w,.575,.97)*k,grow:-.69,life:band(w,.183,.345),up:[dir.x,dir.y,dir.z],drag:1});
      }
      if(w.rand()<.294)fx.embers(p,1,2.75,0,.067,.51);
      if(!o.parked&&w.rand()<.154)fx.dust(p,1,.463,.485,1,.117);
      g.stage.ink.addLight(p.clone(),o.parked?4.7:7.8,hot,k*(o.parked?.91:1.69));
      fx.halo(p,(o.parked?2.9:4.2)*k,0,.86+.1*Math.sin(o.age*17),.4);
    }
  }
}
