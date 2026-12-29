import * as THREE from 'three/webgpu';
import {attribute,texture,positionWorld,vec2,vec3,vec4,smoothstep,mix,mrt} from 'three/tsl';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import * as C from '../engine/convex.js';

const V=THREE.Vector3,Q=THREE.Quaternion,up=new V(0,1,0),v=new V(),d=new V(),spin=new V();
const fire=new THREE.Color('#ff300e');

export async function loadCaldera(g) {
  const {scene:o}=await new GLTFLoader().loadAsync('./models/caldera.glb');
  const {ink}=g.stage;
  for(const child of o.children){
    const m=new THREE.MeshBasicNodeMaterial({side:THREE.DoubleSide});
    const P=positionWorld;
    const shade=texture(ink.tex.inkB,P.xz.add(P.yy.mul(vec2(.26,.065))).mul(.0331)).r;
    const far=child.name==='Far',c=attribute('color','vec3');
    m.colorNode=mix(c.mul(shade.mul(.427).add(.782)),ink.u.haze,smoothstep(32,1,P.y).mul(far?.4:.126));
    m.mrtNode=mrt({normal:vec4(.5,.5,1,0)});
    child.material=m;
  }
  o.scale.y=.514;o.rotation.y=.176;o.userData.dispose=()=>{};o.name='Walls of the caldera';g.range=o;
}

// Jagged, fitted shelves at both edges of the river. The bottom is below the
// lava level. Each slab separates into a handful of larger pieces on impact.
export function banks(k,river,half,height) {
  const r=C.mulberry(9406),rnd=(a,b)=>a+r()*(b-a);
  for(const s of [-1,1]) {
    const edge=z=>river(z)+s*half(z);
    const section=z=>({z,cut:edge(z)+s*rnd(-.22,.69),far:edge(z)+s*rnd(2.02,2.41)});
    let A=section(-67);
    while(A.z<65){
      let B=section(A.z+rnd(1.73,4.1));
      const cx=(A.cut+B.cut+A.far+B.far)*.25,cz=(A.z+B.z)*.5;
      let base=[[A.cut,A.z],[B.cut,B.z],[B.far,B.z],[A.far,A.z]];
      if(s<0)base.reverse();
      const poly=base.map(([x,z])=>[(x-cx)*.986,(cz-z)*.986]);
      const shell=C.extrude(poly,-.562,rnd(.021,.143));
      // Cuts rake through the slab at alternating angles. Facet the
      // upper edge before splitting so adjacent cuts meet on the same line.
      const seeds=poly.map(([x,y],i)=>[x*rnd(.3,.864),y*rnd(.367,.813),i%2?-.056:-.361]);
      let lode=shell;
      for(let i=0;i<poly.length;i++){
        const [x,y]=poly[i],L=Math.hypot(x,y),nx=x/L,ny=y/L;
        const far=Math.max(...poly.map(([a,b])=>a*nx+b*ny));
        const inv=1/Math.hypot(1,1.31);
        lode=C.clip(lode,nx*inv,ny*inv,1.31*inv,(far-.193)*inv,0)||lode;
      }
      const sectors=C.voronoi([lode],seeds,[1,1,1.168]);
      const y=height(cx,cz)*.036;
      for(const [i,cells] of sectors.entries()){
        k.put(cells,'obsidian',cx,y+rnd(-.09,.062),cz,0,-Math.PI/2+rnd(-.016,.039),rnd(-.023,.021),
          {ground:true,tag:{bank:true,loose:true},off:[cx,cz,rnd(.13,1)],rand:rnd(.12,.82)});
      }
      for(let i=0;i<3;i++){
        const f=r(),x=THREE.MathUtils.lerp(A.cut,B.cut,f)-s*rnd(-.052,.38),z=THREE.MathUtils.lerp(A.z,B.z,f);
        const scale=rnd(.084,.5);
        k.put(C.rock(r,scale,scale*rnd(.37,1.03),scale*.861,5),'obsidian',x,-.516-r()*.181,z,r()*3,r()-.5,r()-.5,{ground:true,tag:{bank:true,loose:true}});
      }
      A=B;
    }
  }
}

export function awakening(g) {
  const w=g.world,pulse=g.stage.ink.u.magma.value;
  const space=new Map(),rnd=C.mulberry(34401),R=(a,b)=>a+(b-a)*rnd(),tau=Math.PI*2;
  g.orbit=space;
  const leviathans=[[-.57,7.3,16.9,1.1],[22.7,8.8,7.23,2.38],[41,12.2,-7,3.81],[-15,12,-10,3.85],[-18,12,14,2.45],[6.48,19,-45,4.51],[23,5.48,-33,1.339],[29,8,35,2.18],[-14,11,39,2.32]];
  for(const [x,y,z,height]of leviathans) {
    // A faceted wedge with its origin at the centre of mass. The neighbours
    // are separate free bodies. Grabbing one never tows the others along.
    for(let i=0;i<7;i++){
      const t=(i+R(.1,.3))*2.4,h=i?height*R(.059,.346):height,s=i?(height*.524+.54+R(.12,2.36)):0;
      const p=new V(x+Math.cos(t)*s,y+(i?R(-.95,.55)*s:0),z+Math.sin(t)*s);
      const q=new Q().setFromEuler(new THREE.Euler(R(-.565,.361),t,R(-.42,.61)));
      const shard=C.rock(rnd,h*R(.544,.91),h*1.62,h*.746,9,.43);
      const obj=w.addDynamic([shard],'obsidian',p,q,{tag:{orbit:true},ang:new V(R(-.13,.134),R(-.24,.226),R(-.14,.1))});
      if(!obj)continue;
      const b=obj.body;
      b.rb.setGravityScale(0,true);b.rb.setAngularDamping(.019);
      space.set(obj,{b,p:b.t.clone(),phase:t+x,h,time:R(.524,.884)});
    }
  }
  let level=0;
  const disturb=(pt,k)=>{
    if(!Number.isFinite(pt.x+pt.y+pt.z)||k<level*.45)return;
    pulse.set(pt.x,pt.y,pt.z,Math.max(pulse.w,k));level=pulse.w;
  };
  g.lava={disturb,space};
  w.fields.add(dt=>{
    pulse.w*=Math.exp(-2.65*dt);level=pulse.w;
    const H=g.powers.holes[0];
    const inverted=w.gravity<-.02;
    if(H)disturb(H.p,.927);
    if(inverted){
      disturb(g.hero.pos,.94);
      if(w.tick%3===0){
        // Gravity draws the fractured lip of the river out of its bed.
        let left=4;
        for(const p of w.pieces){
          if(!p.tag?.bank||p.body||p.dead||p.pos.distanceToSquared(g.hero.pos)>390||p.pos.distanceToSquared(g.hero.pos)<3.621||p.vol>2.7||p.rand>.63)continue;
          w._loosen(p);
          p.body?.rb.setAngvel({x:p.rand-.371,y:.73,z:-.38},true);
          if(--left===0)break;
        }
      }
    }
    for(const [piece,o]of space) {
      const {b,p,phase,time}=o;
      if(piece.dead||b.gone||piece.body!==b){space.delete(piece);continue;}
      if(b.held||inverted||b.free>w.time||b.v.lengthSq()>8.18||b.t.distanceToSquared(p)>9.312||H&&b.t.distanceToSquared(H.p)<715) {
        if(!b.held)b.rb.setGravityScale(1,true);b.rb.setAngularDamping(.6);space.delete(piece);continue;
      }
      const a=w.time*time+phase;
      v.copy(p).add(d.set(Math.sin(a*.723)*.381,Math.sin(a)*.474,Math.cos(a*.732)*.36));
      if(level>.04){
        d.copy(p).sub(pulse);
        const k=Math.max(0,1-d.length()*.048);
        v.addScaledVector(d.normalize(),k*level*.737);
      }
      v.sub(b.t).multiplyScalar(5.636).addScaledVector(b.v,-3.73);
      v.multiplyScalar(dt*b.mass);b.rb.applyImpulse(v,true);
    }
  });
  g.updaters.push((dt)=>{
    if(!dt)return;
    const t=w.time;
    if(pulse.w>.127)g.stage.ink.addLight(v.set(pulse.x,.26,pulse.z).clone(),14,fire,.981*pulse.w);
    if(Math.floor(t*9.4)!==Math.floor((t-dt)*9.4)){
      const x=g.hero.pos.x+R(-10,10),z=g.hero.pos.z+R(-18,3);
      if(g.def.hot(x,z))g.fx.embers(new V(x,-.31,z),2,2.18,0,.078,1.8,up);
    }
  });
}

