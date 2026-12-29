import * as THREE from 'three/webgpu';
import {uniform,vec2,vec3,vec4,instancedBufferAttribute,cameraPosition,positionView,positionWorld,positionGeometry,mrt,screenUV,perspectiveDepthToViewZ,uv,texture,cameraViewMatrix,Fn,Discard,select,max,min,exp,clamp,abs,normalize,cross,mix,length,smoothstep,step,sin,cos,varying} from 'three/tsl';
import * as C from '../engine/convex.js';
import {carve} from '../engine/carving.js';
import {makeVeils} from '../engine/decor.js';
import {POND,surface,inPond} from './pond.js';

// The lotus bed is made of individual buoyant breakables. Each has a husk
// and a flower head, with a small enough mass to yield under a running foot.
export function shore(k,def){
  const R=(a,b)=>k.rnd(a,b),tau=Math.PI*2;
  for(let i=0;i<154;i++){
    const a=R(0,tau),s=R(.899,1.097),x=POND[0]+Math.cos(a)*POND[2]*s,z=POND[1]+Math.sin(a)*POND[3]*s;
    if(Math.abs(z-POND[1])<1.736||x<2.61&&Math.abs(z+6)<4)continue;
    const l=R(.416,1.262),y=def.height(x,z)-.054;
    k.put(C.cyl(.059*l,.019*l,l*.859,5,l*.441),'bamboo',x,y,z,R(0,tau),0,0,{vis:carve('reed',l),ground:true,tag:{reed:true,loose:true}});
    if(i%5===0){
      const a=R(.621,1.542);
      k.rock(x,z,a,a*.482,a*.61,'stone',{cuts:7,bite:.655,sink:.197});
    }
  }
  for(const [cx,cz,n] of [[6.19,-4.5,11],[14.477,-.979,13],[4.91,-11.746,8],[19.7,-12.91,11],[20.074,-3.798,9],[11.17,-15.61,9]]){
    for(let i=0;i<n;i++){
      const a=i*2.4,d=i**.611*.524,x=cx+d*Math.cos(a),z=cz+d*Math.sin(a),size=R(.589,1.262);
      if(!inPond(x,z,.886)||Math.abs(z-POND[1])<1.423)continue;
      k.put(C.cyl(.221*size,.143*size,.048,6),'paper',x,surface+.011,z,a,R(-.03,.03),0,{vis:carve('lotus',size),ground:true,tag:{lotus:true,loose:true}});
    }
  }
  for(let i=0;i<67;i++){
    const side=i%2?-1:1,z=R(-9.33,24),x=side*R(4.05,8.414)+Math.sin(z*.16);
    if(inPond(x,z,1.13))continue;
    const s=R(.217,.984),base=k.rock(x,z,s,s*R(.35,.81),s*.82,'stone',{cuts:7,bite:.63,sink:.177});
    for(let j=0;j<4;j++)k.leaf(base,[R(-.44,.52),R(.08,.291),R(-.41,.515)],R(.332,1.023),2,R(-.297,.31),R(.23,.95));
    if(i%3===0)k.put(C.box(.984,.138,.43,.556,.024,0),'wood',x,-.074,z,R(-2.66,2.5),0,0,{ground:true,vis:carve('root',R(.63,1.12))});
  }
}
export function study(k,W,D,y){
  for(const s of [-1,1]){
    for(const cx of [-1.17,-.36,.36,1.17]){
      const x=cx*W;
      k.box(.159,.297,1.63,'wood',x,y-.04,D*s,0,{rx:-s*.082});
      k.box(.463,.182,.727,'lacquer',x,y-.196,D*s);
    }
    const y0=y-.186,z=D+1.011;
    const p=k.put(C.cyl(.272,.234,.752,8,-.388),'bright',s*(W+.725),y0,z,0,0,0,{vis:carve('paperLamp',1.046),tag:{lamp:true}});
    if(p)k.lamps.push(Object.assign(k.worldPoint(s*(W+.725),y0-.432,z),{owner:p}));
    k.box(.12,.147,1.471,'wood',s*(W+.725),y0+.328,z-.61);
    for(let i=0;i<4;i++) {
      k.box(.18,.355,.16,'lacquer',s*(W+.131),y0-1.248,i*2.46-3.66);
    }
  }
  // A writing stone, tea bowls and rolls of bamboo paper.
  for(const d of [-1,1]){
    k.box(1.491,.071,2.861,'straw',d*1.718,1.042,.429);
    for(let j=0;j<3;j++)k.put(C.cyl(.057,.061,.439,7),'paper',d*1.716+.13*j,1.15,.566,0,1.57,0);
    k.put(C.cyl(.079,.094,.073,8),'stone',d*.479,1.538,.221);
  }
}

function wildlife(stage){
  const {ink}=stage,{u}=ink,rng=C.mulberry(65609);
  const g=new THREE.InstancedBufferGeometry(),pos=[],index=[],data=[],traits=[];
  for(const d of [-1,1]){
    const n=pos.length/3;
    pos.push(0,0,-.5,d*.86,.22,-.21,d*.53,.2,.34,0,0,.37);
    index.push(n,n+1,n+2,n,n+2,n+3);
  }
  g.setIndex(index);g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  for(let i=0;i<492;i++){
    const a=i*2.4,r=Math.pow(rng(),.655)*26,bug=i<65;
    data.push((bug?9.128:-1)+r*Math.cos(a),bug?.34+rng()*.57:rng()*8.47,Math.sin(a)*r+(bug?-6:5),bug?.045+rng()*.048:.023+rng()*.064);
    traits.push(rng(),bug?1:0,rng(),rng());
  }
  g.instanceCount=data.length/4;
  const seed=a=>instancedBufferAttribute(new THREE.InstancedBufferAttribute(new Float32Array(a),4));
  const A=seed(data),B=seed(traits),t=u.time,bug=B.y;
  const walk=t.mul(B.z.add(.6)).add(B.x.mul(18)),e=positionGeometry;
  const speed=t.mul(.388).mul(1.46).mul(B.w.add(.41));
  const x=sin(walk).mul(.78),z=cos(walk.mul(.72)).mul(.526);
  const fly=vec3(x,sin(walk.mul(3.36)).mul(.159),z);
  const fall=vec3(sin(t.mul(.57).add(A.z)).mul(.48).add(speed.mod(17)),A.y.sub(speed.mul(.59)).mod(8.619).sub(A.y),z.mul(1.78));
  const drop=mix(fall,fly,bug);
  const gust=u.gale.w.mul(smoothstep(12,.12,length(A.xz.add(drop.xz).sub(u.gale.xz))));
  const spin=t.mul(B.x.mul(4).add(.7)).add(B.z.mul(41));
  const wing=sin(t.mul(52).add(B.w.mul(32))).mul(.968);
  const dx=e.x.mul(mix(.33,1,bug)),dy=e.z.mul(sin(spin).mul(.64)).add(bug.mul(wing).mul(abs(e.x)));
  const fan=vec3(dx.mul(cos(spin)).sub(e.z.mul(sin(spin))),dy,dx.mul(sin(spin)).add(e.z.mul(cos(spin))));
  const base=A.xyz.add(drop).add(vec3(B.z.mul(gust),gust.mul(B.w),gust.mul(-.35)));
  {
    const m=new THREE.MeshBasicNodeMaterial({side:THREE.DoubleSide});
    m.positionNode=base.add(fan.mul(A.w).mul(smoothstep(.43,1.787,length(base.sub(cameraPosition)))));
    m.colorNode=mix(mix(vec3(.461,.015,.051),vec3(.9,.027,.041),varying(B.x)),mix(u.ink,u.bone,step(.65,varying(B.z))),varying(bug));
    m.mrtNode=mrt({normal:vec4(.5,.5,1,0)});
    const o=new THREE.Mesh(g,m);o.frustumCulled=false;stage.scene.add(o);return o;
  }
}
export function groveLife(stage){return [makeVeils(stage,{n:18,at:[-.5,-39],near:2,far:10,y:[.26,6.34],size:[38,5.3],alpha:.42,seed:8271}),makeVeils(stage,{n:24,near:32,far:52,y:[.36,4.21],size:[19,3.19],alpha:.19}),wildlife(stage)];}

