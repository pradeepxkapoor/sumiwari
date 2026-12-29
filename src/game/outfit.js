import * as THREE from 'three/webgpu';
import {attribute,texture,positionGeometry,positionWorld,normalWorld,normalize,dot,cameraPosition,
  vec2,vec3,mix,pow,max,abs,smoothstep,faceDirection,clamp,sin} from 'three/tsl';

const V=THREE.Vector3,Q=THREE.Quaternion,K=THREE.Color;
const TAU=Math.PI*2, c=Math.cos,s=Math.sin;
const dx=new V(1,0,0),dz=new V(0,0,1),up=new V(0,1,0);
const dyes={
  night:[0x191627,.35],blue:[0x39304a,.44],char:[0x171321,.08],
  black:[0x0c0b16,.15],dark:[0x261622,.15],burgundy:[0x671523,.2],
  ox:[0x94251d,.14],silk:[0xfb3021,.17],scarlet:[0xc5161b,.16],
  hide:[0x66312b,.19],raw:[0xae5528,.24],smoke:[0x574359,.43],
  white:[0xf9e7c5,.06],flax:[0xd4a96b,.24],brass:[0xd28938,.92],
  gold:[0xffc468,1],bronze:[0x995323,.74],edge:[0xe99c49,.77]
};
const pigments={};
for(const [key,[hex,g]] of Object.entries(dyes)){const k=new K(hex);pigments[key]=[k.r,k.g,k.b,g]}

// Sweep closed profiles, ribbons, rivets and silk ties into one indexed mesh
// per joint. Coordinates below are in the figure's original tailoring pose.
class Work {
  constructor(){this.v=[];this.col=[];this.f=[];this.st=[]}
  pt(p,dye,u=0,v=0) {
    const n=this.v.length/3;
    this.v.push(p.x,p.y,p.z);this.col.push(...pigments[dye]);this.st.push(u,v);return n
  }
  patch(n,m,fn,dye,wrap=false){
    const w=wrap?n:n+1,start=this.v.length/3;
    for(let j=0;j<=m;j++)for(let i=0;i<w;i++) {
      const u=i/n,v=j/m,a=start+j*w+i,b=start+j*w+(i+1)%w;
      this.pt(fn(u,v),typeof dye==='function'?dye(u,v):dye,u,v);
      if(j>0&&i<n)this.f.push(a-w,b-w,a,b-w,b,a);
    }
  }
  tube(points,r,dye,segments=5){
    const n=points.length-1,T=new V(),side=new V(),facing=new V(),d=new V();
    for(let i=0;i<=n;i++){
      T.subVectors(points[Math.min(n,i+1)],points[Math.max(0,i-1)]).normalize();
      if(!i)side.crossVectors(T,Math.abs(T.y)>.86?dz:up).normalize();
      else side.addScaledVector(T,-side.dot(T)).normalize();
      facing.crossVectors(side,T);
      const radius=typeof r==='function'?r(i/n):r;
      const first=this.v.length/3;
      for(let j=0;j<segments;j++){
        d.copy(points[i]).addScaledVector(side,radius*c(TAU*j/segments)).addScaledVector(facing,radius*s(TAU*j/segments));
        this.pt(d,dye,i/n,j/segments);
        const a=first+j,b=first+(j+1)%segments;
        if(i)this.f.push(a-segments,a,b,b,b-segments,a-segments);
      }
    }
  }
  cord(n,fn,r,dye,l=6){
    this.tube(Array.from({length:n+1},(_,i)=>fn(i/n)),r,dye,l);
  }
  gem(origin,r,tint,n=7,e=1) {
    const p=new V();
    this.patch(n,5,(u,v)=>{
      const a=TAU*u,b=(v-.5)*Math.PI;
      return p.copy(origin).addScaledVector(dx,c(a)*c(b)*r).addScaledVector(dz,s(a)*c(b)*r).addScaledVector(up,s(b)*r*e);
    },tint,true)
  }
  build(mat,joint,inverse){
    const geo=new THREE.BufferGeometry();
    geo.setIndex(this.f);
    geo.setAttribute('position',new THREE.Float32BufferAttribute(this.v,3));
    geo.setAttribute('dye',new THREE.Float32BufferAttribute(this.col,4));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(this.st,2));
    geo.computeVertexNormals();if(inverse)geo.applyMatrix4(inverse);
    const o=new THREE.Mesh(geo,mat);
    o.name='Handworked fittings';o.frustumCulled=false;o.layers.enable(2);
    o.castShadow=o.receiveShadow=true;joint.add(o);return o;
  }
}

function enamel(ink){
  const D=attribute('dye','vec4'),C=D.rgb,N=normalize(normalWorld.mul(faceDirection));
  const B=texture(ink.tex.woven,positionGeometry.xy.mul(4).add(positionGeometry.zy.mul(1.15))).r;
  const P=positionWorld,V0=normalize(cameraPosition.sub(P)),L=ink.u.sun;
  const inc=dot(N,L),view=abs(dot(N,V0));
  const key=ink.shadowNode.x;
  const copper=smoothstep(.52,.97,D.w);
  const crease=smoothstep(.74,.79,B);
  const grain=texture(ink.tex.cutstone,positionGeometry.zy.mul(vec2(2.24,3.33)).add(positionGeometry.xx.mul(.85))).rgb;
  const abrasion=smoothstep(.24,.78,grain.g.add(grain.r.mul(.32)));
  const stain=mix(.64,1.03,B).mul(mix(.557,1.18,grain.r)).mul(abrasion.mul(-.43).add(1));
  const shade=vec3(.481,.38,.544).mul(mix(1,1.36,copper));
  const lit=vec3(1.35,1.16,.959);
  const base=C.mul(stain).mul(mix(shade,lit,smoothstep(-.08,.62,inc).mul(key)));
  const fres=pow(clamp(view.oneMinus(),0,1),3).mul(smoothstep(-.52,.68,inc));
  const spec=pow(max(0,dot(N,normalize(V0.add(L)))),mix(22,87,D.w)).mul(key);
  const sky=pow(max(dot(N,normalize(V0.add(vec3(.2,.74,-.24)))),0),15);
  const underside=mix(vec3(.075,.046,.113),vec3(.43,.192,.052),copper);
  const bright=mix(vec3(.55,.394,.555),vec3(.916,.632,.294),copper);
  const roll=sky.mul(.287).add(spec).add(fres.mul(.57));
  const paint=base.mul(vec3(.97,1.03,1.04)).add(underside.mul(.043)).add(bright.mul(D.w).mul(roll).mul(mix(.51,1,crease)));
  const mat=new THREE.MeshBasicNodeMaterial({side:THREE.DoubleSide});
  return ink.finish(mat,paint,N,.327);
}
function span(from,to,ref){
  const T=to.clone().sub(from).normalize();
  const U=ref.clone().addScaledVector(T,-ref.dot(T)).normalize(),W=new V().crossVectors(U,T).normalize();
  return (t,angle,radius,depth=radius)=>from.clone().addScaledVector(T,t).addScaledVector(U,c(angle)*radius).addScaledVector(W,s(angle)*depth);
}
function shoulder(B,X,Y,sign) {
  const F=span(X,Y,new V(sign,0,0)),n=sign<0?4:3;
  const top=.105;
  B.patch(26,8,(u,v)=>F(v*.121-.101,(u-.5)*4.131,.044+.083*Math.sqrt(v),.054+.086*Math.sqrt(v)),'night');
  B.cord(28,t=>F(-.034,(t-.5)*3.894,.119,.129),.0063,'bronze');
  for(let j=0;j<n;j++){
    // Lamellar plates flare out towards the cuff. A bevel and a second
    // dark return separate each plate from the row above.
    const h0=j*.051-.04,h1=h0+.066;
    const radius=.111+j*.0078;
    const A=(u,v,e=0)=>{
      const phi=(u-.5)*(3.985-j*.133);
      const t=h0+(h1-h0)*v-.027*Math.pow(Math.abs(u*2-1),4);
      const R=radius+.019*v+.005*Math.sin(v*Math.PI)+e;
      return F(t,phi,R,R*1.056);
    };
    B.patch(26,6,(u,v)=>A(u,v),j%2?'night':'blue');
    B.patch(26,2,(u,v)=>A(u,1,-v*.023),'black');
    B.patch(26,2,(u,v)=>A(u,.753+v*.097,.0018),'ox');
    B.cord(26,t=>A(t,.973,.0016),.0038,'brass',6);
    B.cord(26,t=>A(t,.86,.0018),.002,'bronze',4);
    for(const u of [.014,.986])B.cord(5,t=>A(u,t),.0049,'bronze');
    for(let a=0;a<9;a++){
      const u=.07+a*.1075;
      B.gem(A(u,.557,.0037),a%2?.0045:.0057,a%2?'bronze':'gold');
      if(a%2===0){
        B.tube([A(u-.021,.06,.003),A(u-.011,.359,.009),A(u,.55,.008),A(u+.019,.04,.003)],.0054,'scarlet',5);
      }
    }
    if(!j)B.gem(A(.5,.406,.007),.0142,'brass',11,.93);
  }
}
function lowerArm(B,a,b,sign){
  const point=span(a,b,new V(sign,0,0)),len=a.distanceTo(b);
  for(let j=0;j<6;j++){
    const t=.084+j*.0316,r=.0592-.00333*j;
    B.patch(18,2,(u,v)=>point(t+v*.0366,u*TAU,r-v*.0025),j<2?'white':j%2?'dark':'hide',true);
    B.cord(22,u=>point(t+.026,u*TAU,r-.001),.0033,j<2?'raw':j%2?'bronze':'ox');
  }
  B.patch(22,4,(u,v)=>point(.091,u*TAU,.056-v*.026),'white',true);
  B.patch(22,4,(u,v)=>point(.141,u*TAU,.066-v*.019),'hide',true);
  B.patch(22,4,(u,v)=>point(.14+v*(len-.15),u*TAU,.059-v*.015),'dark',true);
  B.patch(16,6,(u,v)=>point(.14+v*(len-.15),(u-.5)*2.25,.063-v*.017),'night');
  for(const u of [-1,0,1]){
    B.cord(9,v=>point(.14+v*(len-.15),u*1.091,.064-v*.017),.0036,u===0?'brass':'bronze');
    for(const v of [0,.93])B.gem(point(.15+v*(len-.166),u*.907,.064-v*.017),.0066,'gold');
  }
  for(const dir of [-1,1]) B.cord(48,t=>point(.153+(len-.163)*t,dir*(t*TAU*1.45+.92),.065-.016*t),.0038,dir<0?'scarlet':'ox');
}
function greave(B,a,b,sign){
  const F=span(a,b,dz),n=6;
  for(let j=0;j<n;j++){
    const r=.0652-.00284*j,t=.183+j*.033;
    B.patch(20,3,(u,v)=>F(t+.039*v,TAU*u,r-.001*v,r*1.13-.002*v),j===0||j===n-1?'dark':j%2?'flax':'white',true);
  }
  for(const d of [-1,1])B.cord(77,t=>F(.186+.184*t,d*(t*TAU*2.34+.71),.072-.015*t,.077-.015*t),.0051,d===1?'hide':'dark');
  for(const h of [.172,.36]){
    B.cord(22,t=>F(h,TAU*t,h>.31?.06:.082),.008,'night');
    B.cord(22,t=>F(h+.0072,TAU*t,h>.31?.062:.081),.00255,'brass');
  }
}
function rings(B) {
  // Short guards follow the three bends of each curled finger. The
  // openings line up with the thumb on the opposite side of the grip.
  for(let i=0;i<4;i++){
    const y=.032-i*.0215;
    const A=(t,v)=>new V(.008+.041*c(t*2.68+.221),y+(v-.5)*.0184,-.005-.041*s(t*2.68+.221));
    for(const [l,h] of [[.02,.212],[.27,.559],[.635,.868]]){
      B.patch(7,3,(u,v)=>A(l+(h-l)*u,v),i%2?'char':'blue');
      B.cord(8,u=>A(l+(h-l)*u,.14),.0015,i===0||i===3?'brass':'hide',4);
      B.cord(4,v=>A(h-.016,v),.0012,'bronze',4);
    }
    B.gem(new V(.0527,y+.0008,-.008),.0037,'edge');
  }
  B.tube([new V(-.032,.047,.026),new V(-.042,.043,.015),new V(-.05,.032,.009),new V(-.051,.014,-.013)],.004,'ox',6);
  B.cord(14,t=>new V(-.04+.0145*c(t*5),.026+.009*s(t*5),.004+.0128*s(t*5)),.002,'edge',5);
}
function purl(B,X){
  // A wrapped collar, bound in antique gold on its inner fold.
  const collar=(u,v,h,rise)=>{
    const t=TAU*u,f=1+.093*s(t*3.0+v*2.6);
    return X.clone().add(new V((.147+v*.015)*f*c(t),h+v*.074+.022*c(t+rise)-.019*s(2*t+v),(.133+v*.012)*f*s(t)+.014))
  };
  for (let i=0;i<3;i++) {
    const k=.01+.031*i;
    B.patch(32,5,(u,v)=>collar(u,v,k,i),i===1?'night':'char',true);
    B.cord(35,t=>collar(t,.98,k,i),.0056,i===0?'hide':'blue');
    if(i===2)B.cord(36,t=>collar(t,1,k,i),.002,'bronze');
  }
}
function belt(B,X) {
  const band=(t,y,add=0)=>new V(X.x+(.172-y*.146+add)*c(t),X.y+y+.009*s(t*2+.06),X.z+.019+(.141-y*.119+add)*s(t));
  for(let j=0;j<4;j++){
    const h=-.048+j*.034;
    B.patch(39,3,(u,v)=>band(u*TAU,h+.042*v,j*.001),['char','dark','ox','dark'][j],true);
    B.cord(43,v=>band(v*TAU,h+.034,j*.001+.0017),.0032,j===2?'raw':'bronze');
  }
  for(const j of [-1,1])B.cord(132,v=>band(v*TAU,.011+.028*c(v*TAU+.77)+.0042*s(TAU*24*v+j*1.57),.008+.0031*c(TAU*24*v+j*1.57)),.00573,j===1?'scarlet':'ox');
  for(let i=0;i<8;i++){
    const a=i*TAU/8+.208;
    for(const y of [-.019,.074])B.gem(band(a,y,.009),.0089,'brass');
  }
  const waist=(x,y,z)=>X.clone().add(new V(x*.86,y-.017,z+.048));
  for(const side of [-1,1]){
    const phi=side>0?.006:.023;
    const loop=(t,v)=>waist(.082+side*(.024+.093*s(t*Math.PI)+v*.018),
      .026+.037*s(t*TAU)+.03*v+phi,-.154-.023*c(t*TAU)-.013*s(t*Math.PI)+.043*s(t*3.14)*side);
    B.patch(24,4,loop,'scarlet');
    B.cord(25,t=>loop(t,.9),.0039,'raw');
    B.cord(25,t=>loop(t,.04),.0031,'burgundy');
  }
  B.gem(waist(.094,.054,-.153),.048,'ox',14,.76);
  for(let i=-2;i<=2;i++){
    B.cord(16,t=>waist(.089+.014*i+.014*s(t*3.1),.048-.034*c(t*3.14),-.151-.049*s(t*3.14)),.008,i%2?'silk':'scarlet');
  }
  B.gem(waist(.089,.05,-.198),.0137,'gold',9);
}
export class Outfit {
  constructor(h){
    this.h=h;this.shoulders=[];this.mat=enamel(h.g.stage.ink);
    const sk=h.mesh.skeleton;
    const inverse=key=>sk.boneInverses[sk.bones.indexOf(h.bones[key])];
    const at=key=>new V().setFromMatrixPosition(inverse(key).clone().invert());
    const kit=(key,build)=>{
      const B=new Work();
      build(B,at(key));
      return B.build(this.mat,h.bones[key],inverse(key));
    };
    for (const sign of [-1,1]) {
      const name=sign<0?'Right':'Left';
      const o=kit(name+'Arm',(B,a)=>shoulder(B,a,at(name+'ForeArm'),sign));
      this.shoulders.push({o,sign,previous:new Q(),swing:new Q(),warm:false});
      kit(name+'ForeArm',(B,a)=>lowerArm(B,a,at(name+'Hand'),sign));
      kit(name+'Leg',(B,a)=>greave(B,a,at(name+'Foot'),sign));
    }
    this.knotLocal=at('Spine').add(new V(.079,-.033,-.134)).applyMatrix4(inverse('Spine'));
    for(const a of h.form.arms){const B=new Work();rings(B);B.build(this.mat,a.glove)}
    kit('Spine2',purl);kit('Spine',(B,X)=>belt(B,X.add(new V(0,-.063,0))));
  }
  reset(){for(const row of this.shoulders){row.warm=false;row.o.quaternion.identity()}}
  update(dt){
    if(!dt)return;
    // Each stack hangs from its upper binding. The outer lip lags by
    // a few degrees on a fast reversal and then comes to rest.
    const decay=1-Math.exp(-26*dt);
    for(const row of this.shoulders){
      const {o,previous,swing}=row;
      o.parent.getWorldQuaternion(swing);
      if(!row.warm){previous.copy(swing);row.warm=true}
      previous.slerp(swing,decay);
      swing.invert().multiply(previous);
      const angle=2*Math.acos(Math.min(1,Math.abs(swing.w)));
      o.quaternion.identity().slerp(swing,Math.min(.34,.136/(angle+.0001)));
      o.updateMatrixWorld(true);
    }
  }
}
