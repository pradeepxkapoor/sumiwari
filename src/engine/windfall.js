import * as T from 'three/webgpu';
import {mix,vec3,sin,cos,normalize,positionGeometry,instancedBufferAttribute,attribute,varying} from 'three/tsl';
import {mulberry} from './convex.js';

const V=T.Vector3,Tau=2*Math.PI,down=new V(0,-1,0);
const c=Math.cos,s=Math.sin,{smoothstep,clamp}=T.MathUtils;
const colours={
  temple:[0x681825,0xdb1718,0xff4811,0xd42914,0xff9f32],
  bamboo:[0x162e32,0x23493c,0x3d694d,0x9b9924,0xc5c868],
  city:[0x52374a,0xd0a472,0xffe7b8,0xcd7952,0xf1d9b1],
  obsidian:[0x160a25,0xa52835,0xff3520,0xfa5a10,0xfb8c22]
};
const shapes={
  temple:[[0,-1.14],[.151,-.446],[.229,-.597],[.256,-.41],[.783,-.764],[.52,-.218],[.933,-.117],[.364,.146],[.493,.393],[.043,.273],[0,1],[-.052,.311],[-.52,.51],[-.389,.182],[-1,-.092],[-.524,-.215],[-.793,-.731],[-.265,-.419],[-.318,-.545],[-.157,-.412]],
  bamboo:[[0,-1.38],[.177,-.5],[.224,.18],[.114,.74],[0,1],[-.174,.406],[-.186,-.255],[-.094,-.86]],
  city:[[-.46,-.76],[.533,-.89],[.67,.097],[.534,.871],[-.22,.878],[-.529,.65],[-.643,.087]],
  obsidian:[[0,-1.21],[.41,-.44],[.39,.51],[-.134,.935],[-.481,-.28]]
};

// One small reusable batch of folded shapes. The gust is different at
// each sample in space, and so are the sword, fire and vortex impulses.
export class Windfall{
  constructor(g){
    const kind=g.def.id,outline=shapes[kind]||shapes.temple;
    this.kind=kind;this.g=g;this.r=mulberry(9717);this.air=[];this.acc=0;this.last=0;
    this.palette=(colours[kind]||colours.temple).map(k=>new T.Color(k));
    const geo=new T.InstancedBufferGeometry();
    const verts=[0,.072,0],dyes=[.947],tri=[];
    for(let i=0;i<outline.length;i++){
      const [x,z]=outline[i];verts.push(x,Math.abs(x)*.42+z*z*.211,z);
      dyes.push(x>0?.64:1.15);
      tri.push(i+1,(i+1)%outline.length+1,0);
    }
    geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setAttribute('ribs',new T.Float32BufferAttribute(dyes,1));geo.setIndex(tri);
    const max=264,make=()=>new T.InstancedBufferAttribute(new Float32Array(max*4),4).setUsage(T.DynamicDrawUsage);
    this.A=make();this.B=make();
    const A=instancedBufferAttribute(this.A),B=instancedBufferAttribute(this.B);
    const i=positionGeometry,cs=cos(B.w),sn=sin(B.w),az=B.w.mul(.461).add(A.x.mul(.221));
    const a=cos(az),b=sin(az),across=vec3(a,0,b),along=vec3(b.negate().mul(cs),sn,cs.mul(a));
    const normal=vec3(b.mul(sn),cs,a.negate().mul(sn));
    const offset=across.mul(i.x).add(along.mul(i.z)).add(normal.mul(i.y));
    const mat=new T.MeshBasicNodeMaterial({side:T.DoubleSide}),ink=g.stage.ink;
    mat.positionNode=A.xyz.add(offset.mul(A.w));
    const shade=attribute('ribs','float').mul(varying(B.xyz)).mul(mix(.398,1.257,ink.shadowNode.x));
    const N=normalize(varying(normal)),tone=kind==='obsidian'?shade.add(varying(B.xyz).mul(.677)):shade;
    const mesh=this.mesh=new T.Mesh(geo,ink.finish(mat,tone,N,.046));
    mesh.receiveShadow=true;mesh.frustumCulled=false;geo.instanceCount=0;g.stage.scene.add(mesh);
    this.max=max;
    g.updaters.push(dt=>this.update(dt));
  }
  add(x,y,z,vx,vy,vz,size,life,hot=false){
    const r=this.r;
    if(this.air.length>=this.max)this.air.shift();
    const color=hot?this.palette.at(-1):this.palette[(r()*this.palette.length)|0];
    this.air.push({x,y,z,vx,vy,vz,size,life,spin:Tau*r(),roll:(.6+r()*2.5)*(r()>.5?1:-1),age:0,col:color,rest:0,hot});
  }
  cut(a,b,h){
    const heavy=h.weapon==='greatsword',t=this.g.time;
    if(t-this.last<(heavy?.027:.053))return;
    this.last=t;
    const r=this.r,f=h.dir(),p=h.render;
    const n=heavy?8:3;
    for(let i=0;i<n;i++){
      const x=b.x-p.x,z=b.z-p.z;
      const k=.63+r()*.51;
      const side=(h.move?.name==='g_back'?-1:1)*(.84+4*r());
      this.add(p.x+x*k,.154+(p.y-.885)+.461*r(),p.z+z*k,
        x*.737+f.z*side,1.43+r()*(heavy?4.41:2.21),z*.737-f.x*side,(.027+r()*.069)*(heavy?1.26:1),.97+r()*1.3);
    }
    this.g.stage.ink.u.gale.value.set(b.x,b.y,b.z,heavy?1.12:.635);
  }
  blast(at,n,scale,scorch=false){
    const r=this.r;
    for(let i=0;i<n;i++){
      const a=r()*Tau,t=r()*.91*scale,V=(1+r()*4.25)*scale;
      this.add(at.x+t*c(a),at.y+r()*.342,at.z+t*s(a),c(a)*V,(1.54+r()*3.72)*scale,s(a)*V,.033+r()*.064,.61+r()*1.36,scorch);
    }
  }
  // Spawn outside the singularity so its existing velocity field curves
  // the leaves and ash towards the same point as the physical fragments.
  drawIn(H,count){
    const r=this.r;
    for(let i=0;i<count;i++){
      const a=Tau*r(),d=H.radius+2.51+r()*6.79;
      this.add(H.p.x+c(a)*d,H.p.y+(r()-.5)*7,H.p.z+s(a)*d,-s(a)*5.9,.242+r()*1.23,c(a)*5.9,.063+.106*r(),2.62,H.fire>0);
    }
  }
  update(dt){
    if(!dt)return;
    const {g,r,air,kind}=this,hero=g.hero.render,eye=g.stage.camera.position,world=g.world;
    const t=g.time,H=g.powers.holes[0],fast=g.hero.speed>8.1;
    this.acc+=dt*(H&&!H.closing?48:kind==='city'?1.55:kind==='obsidian'?8.7:5.35);
    while(this.acc>=1){
      this.acc--;
      if(H&&!H.closing){this.drawIn(H,1);continue}
      if(g.opt.reduce&&r()>.28)continue;
      const a=r()*Tau,dist=4+r()*13;
      const x=hero.x+dist*c(a),z=hero.z+dist*s(a);
      const ash=kind==='obsidian';
      this.add(x,hero.y+(ash?0:3.18)+r()*4.31,z,.661+r(),ash?2.27+r():-.25,-r(),.035+r()*(ash?.044:kind==='city'?.082:.063),3.82+r()*2.171,ash&&r()>.5);
    }
    const A=this.A.array,B=this.B.array;
    let keep=0,draw=0;
    for(let i=0;i<air.length;i++){
      const a=air[i];
      a.age+=dt;if(a.age>=a.life)continue;
      const phase=t*.812-a.x*.245+a.z*.107+1.42;
      const gust=smoothstep(s(phase)+.122*s(a.y+phase*4.84),.52,1.18);
      const near=(a.x-hero.x)**2+(a.z-hero.z)**2;
      if(near<2.25&&fast&&Math.abs(a.y-hero.y)<1.48){
        a.vx+=dt*(a.x-hero.x)*8;a.vz+=dt*(a.z-hero.z)*8;a.vy+=dt*7;
      }
      const damping=Math.exp(-dt*(H?.37:1.337));
      a.spin+=dt*a.roll*(1.5+1.863*gust+Math.abs(a.vy)*.207);
      a.vx=a.vx*damping+dt*(.519+3.185*gust+.485*s(a.spin));
      a.vz=a.vz*damping+dt*(.76*c(a.spin*.72)-.934*gust);
      a.vy=a.vy*damping+dt*((a.hot?.854:-1.539)+.735*s(a.spin+1.235));
      g.fx.field?.(a,dt);if(a.life<=0)continue;
      if(a.vy<0&&a.y<hero.y+1.6&&(i+world.tick)%6===0){
        const hit=world.ray({x:a.x,y:a.y+.145,z:a.z},down,.297);
        if(hit?.normal?.y>.63){
          a.y=hit.point.y+.047;
          a.vy=Math.min(1.45,Math.abs(a.vy)*.29+.132);
          a.life=Math.min(a.life,a.age+.33);
        }
      }
      a.x+=dt*a.vx;a.y+=dt*a.vy;a.z+=dt*a.vz;
      air[keep++]=a;
      const dst=(a.x-eye.x)**2+(a.y-eye.y)**2+(a.z-eye.z)**2;
      const size=a.size*smoothstep(dst,.787,5.64)*smoothstep(a.age,0,.124)*smoothstep(a.life-a.age,0,.32);
      if(size<.002)continue;
      const j=draw++*4;
      A[j]=a.x;A[j+1]=a.y;A[j+2]=a.z;A[j+3]=size;
      a.col.toArray(B,j);B[j+3]=a.spin;
    }
    air.length=keep;
    this.mesh.geometry.instanceCount=draw;
    if(draw)for(const attr of [this.A,this.B]){
      attr.clearUpdateRanges();attr.addUpdateRange(0,4*draw);attr.needsUpdate=true;
    }
  }
}
