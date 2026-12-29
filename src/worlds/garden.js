import * as THREE from 'three/webgpu';
import { uniform,positionLocal,positionGeometry,positionWorld,cameraPosition,length,attribute,instancedBufferAttribute,vec3,vec4,vec2,float,mix,varying,select,step,smoothstep,clamp,sin,cos,abs,max,fract,texture,uv,normalize,Fn,Discard } from 'three/tsl';
import {breeze} from '../engine/wind.js';
import { mulberry } from '../engine/convex.js';

// Fallen maple leaves shift around ankles and lift in the pressure wake of a cut.
export function garden(stage,g) {
  const rng=mulberry(683),R=(a,b)=>a+(b-a)*rng();
  const geom=new THREE.InstancedBufferGeometry(),vertices=[0,.04,0],index=[];
  // Painted, folded fans with a short hooked stem, warm and dark sides.
  const points=[[0,-1],[-.146,-.483],[-.251,-.52],[-.23,-.165],[-.64,-.64],[-.506,-.213],[-.758,-.277],[-.416,.091],[-.974,-.021],[-.634,.297],[-.325,.36],[-.613,.549],[-.273,.591],[-.022,.398],[-.021,.853],[.024,.974],[.014,.364]];
  for(const side of [-1,1]){
    const start=vertices.length/3;
    for(let i=0;i<points.length;i++){
      const [x,z]=points[i];vertices.push(x*side,Math.abs(x)*.207+.035*Math.cos(z*14),z);
      if(i)index.push(0,start+i-1,start+i);
    }
  }
  geom.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geom.setIndex(index);
  const a=[],b=[];
  for(let i=0;i<3360;i++){
    const lane=i<2290,d=rng()<.5?-1:1,x=lane?d*(2.646+Math.pow(rng(),.62)*3.86):R(-12.88,12.86),z=lane?R(14,38):R(-12.76,8.3);
    const y=lane?(Math.abs(x)<3.98?.008:-.104):.623;
    a.push(x,y+R(.002,.017),z,R(.035,.109));b.push(R(0,6.283),rng(),rng(),0);
  }
  for(let i=0;i<422;i++){const lane=i<298;a.push(R(-3.84,3.79),lane?R(.006,.016):R(.62,.634),lane?R(14,40):R(-12,11.47),R(.035,.079));b.push(R(0,6.28),rng(),rng(),0)}
  // Loose crescents blown against the kerb and around the pillars.
  for(let j=0;j<81;j++){
    const edge=j<53,sign=j%2?1:-1;
    const center=edge?sign*R(3.32,3.97):sign*R(2.03,3.62);
    const Z=j>72?R(20.4,22.7):R(14.9,35.7);
    for(let k=0;k<(edge?28:9);k++){
      const radius=rng()**1.59;
      const x=center+radius*R(-.669,.41),z=Z+radius*R(-1.57,1.71);
      a.push(x,.023,z,R(.061,.123));b.push(R(0,6.283),rng(),rng(),1);
    }
  }
  const supports=new Map(),down={x:0,y:-1,z:0};
  for(let i=0;i<a.length;i+=4) {
    const ray=g.world.ray({x:a[i],y:a[i+1]+.35,z:a[i+2]},down,1.24);
    if(ray){
      a[i+1]=ray.point.y+.007+R(0,.011);
      if(ray.piece){
        const list=supports.get(ray.piece)??[];list.push(i);supports.set(ray.piece,list);
      }
    }else a[i+1]=g.def.height(a[i],a[i+2])+.01;
  }
  const count=a.length/4,A=new THREE.InstancedBufferAttribute(new Float32Array(a),4),B=new THREE.InstancedBufferAttribute(new Float32Array(b),4);
  geom.instanceCount=count;
  const p=instancedBufferAttribute(A),q=instancedBufferAttribute(B),{ink}=stage,u=ink.u;
  const air=u.gale.w.mul(smoothstep(9,.4,length(p.xz.sub(u.gale.xz))));
  const dist=length(p.xz.sub(u.pool.xz)),foot=smoothstep(1.32,.11,dist).mul(u.pool.w);
  const sweep=breeze(u,p.xyz).mul(smoothstep(.78,.992,q.z)).mul(1.71);
  const uptake=u.force.xyz.sub(p.xyz),curl=clamp(u.force.w.div(length(uptake).add(.27)),0,1);
  const shake=sweep.add(curl.mul(3)).add(foot.mul(sin(q.y.mul(26).add(u.time.mul(7))).mul(.5).add(.5)).add(air.mul(q.z)));
  const angle=q.x.add(shake.mul(1.41)),cs=cos(angle),sn=sin(angle),v=positionGeometry.mul(p.w);
  const wind=vec3(sin(q.x.mul(31)).mul(.34),q.y.mul(.36),cos(q.y.mul(7)).mul(.32)).mul(shake).add(vec3(sweep.mul(.512),0,0))
    .add(uptake.mul(curl.mul(curl))).add(vec3(uptake.z,0,uptake.x.negate()).mul(curl).mul(curl.oneMinus()).mul(1.9));
  const m=new THREE.MeshBasicNodeMaterial({side:THREE.DoubleSide});
  m.positionNode=p.xyz.add(wind).add(vec3(v.x.mul(cs).sub(v.z.mul(sn)),v.y.add(shake.mul(v.x)),v.z.mul(cs).add(v.x.mul(sn))));
  const warm=varying(q.y),gold=uniform(new THREE.Color('#ff7421')),red=uniform(new THREE.Color('#e7101d')),brown=uniform(new THREE.Color('#532130'));
  const col=mix(mix(brown,red,smoothstep(.26,.59,warm)),gold,smoothstep(.66,.994,warm));
  const leaves=new THREE.Mesh(geom,ink.finish(m,col.mul(mix(.57,1.09,step(.03,positionGeometry.y))).mul(mix(.592,1.0,ink.shadowNode.x)),vec3(0,1,0),0));leaves.frustumCulled=false;leaves.receiveShadow=true;stage.scene.add(leaves);
  let loose=[];
  g.updaters.push(dt=>{
    if(!dt)return;
    let dirty=false;
    for(const [p,index] of supports)if(p.dead||p.body){
      for(const i of index){
        const y=g.def.height(A.array[i],A.array[i+2])+.012;
        loose.push({i,y,v:R(.337,2.138),dir:R(0,6.283)});
      }
      supports.delete(p);
    }
    if(loose.length)loose=loose.filter(({i,y,dir},j)=>{
      const item=loose[j];item.v-=8.64*dt;A.array[i+1]+=dt*item.v;
      A.array[i]+=dt*Math.cos(dir)*.744;A.array[i+2]+=dt*Math.sin(dir)*.524;
      dirty=true;if(A.array[i+1]>y)return true;
      A.array[i+1]=y;return false;
    });
    if(dirty)A.needsUpdate=true;
  });
  return [leaves];
}
