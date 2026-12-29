import * as THREE from 'three/webgpu';
import {Fn,instancedBufferAttribute,attribute,storage,vec2,vec3,vec4,positionGeometry,positionWorld,cameraPosition,mix,length,uint,dot,normalize,cross,sin,cos,smoothstep,step,clamp,uniform,varying,floor,select,float,max} from 'three/tsl';
import {mulberry} from './convex.js';
import {breeze} from './wind.js';

const V=THREE.Vector3, Q=THREE.Quaternion, C=THREE.Color;
const TAU=Math.PI*2, up=new V(0,1,0);
// Each pattern is a miniature arrangement of solid folded leaves. Coloured
// faces, a dry spine and a silhouette survive viewing from every direction.
function pattern(kind) {
  const r=mulberry(394),positions=[],shades=[],indices=[];
  const vertex=(v,c,swivel=0)=>{shades.push(c.r,c.g,c.b,swivel);positions.push(v.x,v.y,v.z);return positions.length/3-1};
  const tone=(hex,s=1)=>new C(hex).multiplyScalar(s);
  function stem(a,b,r,s,c){
    const d=b.clone().sub(a).normalize(),S=new V().crossVectors(d,Math.abs(d.y)>.98?new V(1,0,0):up).normalize(),T=new V().crossVectors(d,S);
    const at=positions.length/3;
    for(let i=0;i<3;i++){
      const phi=TAU*i/3,o=S.clone().multiplyScalar(Math.cos(phi)).addScaledVector(T,Math.sin(phi));
      const tint=c.clone().multiplyScalar(i===0?1.28:.62);
      vertex(a.clone().addScaledVector(o,r),tint);vertex(b.clone().addScaledVector(o,s),tint);
      const j=at+2*i,k=at+2*((i+1)%3);
      indices.push(j,k,j+1,j+1,k,k+1);
    }
  }
  function blade(a,axis,side,bow,col,dye=0,sharp=false){
    const p0=a.clone().addScaledVector(axis,.48).add(bow),p1=a.clone().add(axis);
    const dark=col.clone().multiplyScalar(.44),lit=col.clone().multiplyScalar(1.22);
    const b=vertex(a,dark,dye),l=vertex(p0.clone().add(side),col,dye),m=vertex(p0.clone().addScaledVector(bow,.11),col,dye),h=vertex(p0.clone().sub(side),dark,dye),tip=vertex(p1,lit,dye);
    indices.push(b,l,m,b,m,h,l,tip,m,m,tip,h);
    if(sharp){
      const i=vertex(p0.clone().addScaledVector(side,.12),lit,dye);
      indices.push(b,i,m,m,i,tip);
    }
  }
  if(kind==='spray'||kind==='cedar'){
    const maple=kind==='spray';
    const A=new V(),B=new V(.396,.308,.018),D=new V(.89,.32,-.079);
    const bark=tone('#29151e'),leafC=maple?['#c01a23','#ed2721','#ff4720','#ff7628','#8d1529']:['#161120','#221426','#110f1d','#38162a'];
    stem(A,B,.039,.021,bark);stem(B,D,.022,.006,bark);
    for(let j=0;j<6;j++){
      const s=j%2?1:-1;
      const a=B.clone().lerp(D,(j/6)).add(new V(.083*r(),.032*r(),0));
      const b=a.clone().add(new V(.17+r()*.17,(r()-.31)*.29,s*(.16+r()*.175)));
      stem(a,b,.012,.004,bark);
      for(let n=0;n<3;n++){
        const base=a.clone().lerp(b,.37+.34*n);
        const az=s*(n*.83+.13);
        const len=maple?.17+r()*.145:.138+r()*.128;
        const pitch=(r()-.52)*.72;
        const col=tone(leafC[Math.floor(r()*leafC.length)],.76+r()*.38);
        for(let i=-2;i<=2;i++){
          const phi=az+i*(maple?.568:.409);
          const axis=new V(Math.cos(phi),pitch+Math.cos(i)*.272,Math.sin(phi)).multiplyScalar(len*(1-Math.abs(i)*.156));
          const side=new V(-Math.sin(phi),.45,Math.cos(phi)).multiplyScalar(len*(maple?.143:.092));
          blade(base,axis,side,new V(.0,len*(.092+r()*.073),0),col,maple?1:0);
        }
      }
    }
  }else if(kind==='cane'){
    // Three groups with bare twig between them. The blade folds, twists
    // and drops under its own weight. Its ridge catches a line of sky.
    const black=tone('#111826'),grey=tone('#253535');
    const root=new V(0,0,0),joint=new V(.451,.127,.08),tip=new V(.997,.199,-.02);
    stem(root,joint,.019,.012,black);stem(joint,tip,.013,.005,grey);
    for(let b=0;b<3;b++){
      const pt=b===0?joint.clone().multiplyScalar(.767):joint.clone().lerp(tip,b===1?.286:.82);
      const s=b===1?1:-1;
      const end=pt.clone().add(new V(b===2?.292:.12,.135+s*.057,s*(b===2?.046:.268)));
      stem(pt,end,.011,.0031,black);
      for(let i=0;i<(b===1?5:4);i++){
        const spread=i*.474-.64,angle=spread+s*.568;
        const axis=new V(Math.cos(angle)*.831,.316-.254*i,Math.sin(angle)*.94).normalize();
        const a=pt.clone().lerp(end,.38+(i%3)*.288),d=.396+r()*.53;
        const side=new V(-Math.sin(angle),.428+r()*.95,Math.cos(angle)).normalize().multiplyScalar(.041+r()*.049);
        const hue=['#121922','#192a2c','#2b393b','#121324','#516756'][(i+b*3)%5];
        blade(a,axis.multiplyScalar(d),side,new V(.008,.049+r()*.1,.046*s),tone(hue),r(),true);
      }
    }
  }else if(kind==='lily'){
    const sepals=['#e65b31','#f9d49b','#fff3c2','#fff9e3'];
    for(let j=0;j<6;j++){
      const phi=j*2.4,rad=.069+r()*.282;
      const H=.47+r()*.579;
      const a=new V(),b=new V(rad*.57*Math.cos(phi),H*.64,rad*.57*Math.sin(phi)),top=new V(b.x*1.72,H,b.z*1.72);
      stem(a,b,.009,.006,tone('#44232a'));stem(b,top,.006,.003,tone('#684233'));
      const col=tone(sepals[1+Math.floor(r()*3)]);
      for(let i=0;i<6;i++){
        const phi2=TAU*i/6+phi;
        const axis=new V(Math.cos(phi2),.53+r()*.45,Math.sin(phi2)).multiplyScalar(.081);
        const side=new V(-Math.sin(phi2),.04,Math.cos(phi2)).multiplyScalar(.037);
        blade(top,axis,side,new V(0,-.018,0),col,2);
      }
      stem(top,top.clone().add(new V(0,.079,0)),.034,.016,tone('#ff9f25'));
    }
  }else{
    const green=kind==='sedge',long=kind==='feather';
    const hues=green?['#0d1122','#292829','#726643','#9b8b58']:['#170f20','#341325','#65162b','#bd311e','#e36b22'];
    for(let i=0;i<(long?8:16);i++){
      const phi=i*2.4,dx=Math.cos(phi),dz=Math.sin(phi),R=.065+r()*.071;
      const a=new V(R*dx,0,R*dz),len=.355+r()*.513;
      const t=1-i/17,spread=.39+r()*.42;
      const axis=new V(dx*spread,(long?1.41:.85)*t+.15,dz*spread).multiplyScalar(len);
      const side=new V(-dz,.1,dx).multiplyScalar(len*(.029+r()*.071));
      const c=tone(hues[Math.floor(r()*hues.length)],.57+r()*.79);
      blade(a,axis,side,new V(-dx*.051,.035+.19*(1-t),-dz*.051),c,0,true);
      if(long){
        const b=a.clone().add(axis),top=b.clone().add(new V(.21,.32,.0));
        const pale=tone('#e0a460');
        stem(a,b,.008,.005,tone('#331429'));
        stem(b,top,.021,.003,pale);
        for(let j=0;j<7;j++){
          const root=b.clone().lerp(top,j*.132);
          const cross=new V(.115,.086,j%2?-.069:.058);
          blade(root,cross,new V(0,.014,.01),new V(.00,.016,.0),j%3?pale:tone('#ffe2a4'));
        }
      }
    }
  }
  const g=new THREE.InstancedBufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('leafTint',new THREE.Float32BufferAttribute(shades,4));g.setIndex(indices);
  g.instanceCount=0;return g;
}

class Bed {
  constructor(stage,world,kind){
    const maxItems=kind==='cane'?5120:1536,{ink}=stage,{u}=ink;
    this.g=pattern(kind);this.items=new Map();this.free=[];this.high=0;
    const make=()=>new THREE.InstancedBufferAttribute(new Float32Array(maxItems*4),4);
    const A=this.A=make(),B=this.B=make(),C0=this.C=make();
    const a=instancedBufferAttribute(A),b=instancedBufferAttribute(B),q0=instancedBufferAttribute(C0),wind=kind==='spray'?.274:kind==='cedar'?.136:.193;
    const xf=storage(world.xf,'vec4',world.xf.count).toReadOnly();
    const wear=storage(world.fatigue,'vec4',world.fatigue.count).toReadOnly();
    const i=uint(a.x.add(.5)),id=i.mul(4);
    const Q0=xf.element(id.add(1)),Q1=xf.element(id.add(3));
    const q=normalize(mix(Q0,Q1.mul(select(dot(Q0,Q1).lessThan(0),float(-1),float(1))),u.alpha));
    const rot=(v,q)=>v.add(cross(q.xyz,cross(q.xyz,v).add(v.mul(q.w))).mul(2));
    const seed=mix(xf.element(id).xyz,xf.element(id.add(2)).xyz,u.alpha);
    const root=rot(a.yzw,q).add(seed);
    const shader=new THREE.MeshBasicNodeMaterial({side:THREE.DoubleSide});
    const state=wear.element(i),wilt=floor(state.x.add(.0001)).div(63);
    const sc=b.x.mul(wilt.oneMinus());
    const p=positionGeometry,flex=clamp(length(p),.0,1.33);
    const pressure=u.gale.w.mul(smoothstep(11,1,length(root.sub(u.gale.xyz))));
    const gap=root.sub(u.pool.xyz),brush=smoothstep(1.44,.21,length(gap));
    const windK=breeze(u,root).add(sin(root.z.mul(2.87).add(u.time.mul(4.26)).add(p.y.mul(1.66))).mul(.16));
    const offset=windK.mul(vec3(wind,-wind*.18,-wind*.23)).add(normalize(gap.add(.001)).mul(brush.mul(.45)))
      .add(normalize(root.sub(u.gale.xyz).add(.001)).mul(pressure.mul(.583)));
    const delta=rot(rot(p,q0),q).add(offset.mul(flex.mul(flex))).mul(sc);
    shader.positionNode=select(a.x.lessThan(.5),vec3(0,-1000,0),root.add(delta));
    const base=attribute('leafTint','vec4'),dye=varying(b.y),lit=varying(base),burnt=varying(xf.element(id).w);
    shader.colorNode=Fn(()=>{
      const d=length(cameraPosition.sub(positionWorld));
      const branches=smoothstep(.2,1,lit.w);
      const warm=mix(vec3(1),mix(vec3(.82,.306,.762),vec3(1.1,1.84,1.41),dye),branches);
      const green=mix(vec3(1),vec3(.68,.43,.23),dye.mul(.45));
      const paint=lit.rgb.mul(kind==='spray'?warm:green);
      const back=kind==='spray'?.56:kind==='lily'?.63:.39;
      const light=mix(vec3(back,back*.69,back*1.11),vec3(1.04,1,.91),ink.shadowNode.x);
      const c=mix(paint.mul(light).mul(mix(.72,1.19,dye)),u.ink,smoothstep(.05,.63,burnt));
      return mix(c,u.haze,smoothstep(u.hazeA,u.hazeB,d));
    })();
    shader.mrtNode=ink.finish(shader,shader.colorNode,vec3(0,1,0),.15).mrtNode;
    this.mesh=new THREE.Mesh(this.g,shader);this.mesh.frustumCulled=false;this.mesh.castShadow=true;this.mesh.receiveShadow=true;
    this.mesh.visible=false;stage.scene.add(this.mesh);
  }
  clear(){this.g.instanceCount=this.high=0;this.items.clear();this.free.length=0;this.mesh.visible=false}
  add(l) {
    const p=l.piece;if(!p||p.dead)return;
    const i=this.free.pop()??this.high++;
    if(i>=this.A.count)return;
    this.A.array.set([p.slot,...l.local],i*4);this.B.array.set([l.size,l.tint,0,0],i*4);this.C.array.set(l.basis,i*4);
    this.A.needsUpdate=this.B.needsUpdate=this.C.needsUpdate=true;
    let a=this.items.get(p);if(!a)this.items.set(p,a=[]);a.push(i);this.g.instanceCount=Math.min(this.high,this.A.count);this.mesh.visible=true;
  }
  split(p,kids) {
    const list=this.items.get(p);if(!list)return;
    this.items.delete(p);
    const A=this.A.array;
    for(const i of list){
      const j=i*4,v=new V().fromArray(A,j+1);
      let choice,closest=Infinity;
      for(const k of kids){
        const d=v.distanceTo(k.lc)-k.r*.54;
        if(d<closest){choice=k;closest=d}
      }
      if(!choice||closest>.67){A[j]=0;this.free.push(i);continue}
      A[j]=choice.slot;v.sub(choice.lc).toArray(A,j+1);
      let group=this.items.get(choice);if(!group)this.items.set(choice,group=[]);group.push(i);
    }
    this.A.needsUpdate=true;
  }
}
export class Boughs{
  constructor(stage,world){this.stage=stage;this.world=world;this.beds=new Map()}
  clear(){for(const bed of this.beds.values())bed.clear()}
  add(l){
    if(!this.beds.has(l.kind))this.beds.set(l.kind,new Bed(this.stage,this.world,l.kind));
    this.beds.get(l.kind).add(l)
  }
  split(p,kids){for(const bed of this.beds.values())bed.split(p,kids)}
}
// Save orientation in the same frame as the host rock, branch or arch.
// The object restoration catalogue therefore includes every tuft.
export function sprig(k,p,point,kind,size,heading,tint=.5,tilt=0) {
  if(!p)return;
  const qi=p.quat.clone().invert(),local=point.clone().sub(p.pos).applyQuaternion(qi);
  const q=qi.multiply(new Q().setFromEuler(new THREE.Euler(0,heading,tilt,'YXZ')));
  k.leaves.push({kind,piece:p,local:local.toArray(),basis:q.toArray(),size,tint});
}
