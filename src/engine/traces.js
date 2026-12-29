import * as T from 'three/webgpu';
import {attribute,mrt,vec4} from 'three/tsl';
import {drawFlame} from '../game/firefront.js';
import {mulberry} from './convex.js';

// A stroke has a pair of moving edges, in metres. The same small vertex
// buffer paints strokes on stone, on the face of a burning beam and in air.
const V=T.Vector3,{clamp,smoothstep}=T.MathUtils,S=Math.sin,C=Math.cos,tau=Math.PI*2;
const down=new V(0,-1,0),up=new V(0,1,0),a=new V(),b=new V(),v=new V(),u=new V(),q=new T.Quaternion();
const cap=16384, hot=[4.67,1.385,.184],paper=[3.87,2.984,1.241],coal=[.18,.008,.003];
const flare=[2.51,.139,.015],edge=[2.75,.468,.043];
export class Traces{
  constructor(g){
    this.g=g;this.rand=mulberry(515);this.fire=[];this.cracks=[];this.splashes=[];this.pulse=null;
    this.spots=new WeakMap();this.fronts=[];
    const geo=new T.BufferGeometry(),ind=[];
    for(let i=0;i<cap;i+=4)ind.push(i,i+1,i+2,i+2,i+1,i+3);
    geo.setIndex(ind);
    this.p=new T.BufferAttribute(new Float32Array(cap*3),3).setUsage(T.DynamicDrawUsage);
    this.col=new T.BufferAttribute(new Float32Array(cap*3),3).setUsage(T.DynamicDrawUsage);
    geo.setAttribute('position',this.p);geo.setAttribute('pigment',this.col);
    const mat=new T.MeshBasicNodeMaterial({side:T.DoubleSide});
    mat.colorNode=attribute('pigment','vec3');mat.mrtNode=mrt({normal:vec4(.5,.5,1,0)});
    const m=this.mesh=new T.Mesh(geo,mat);
    m.name='Contact strokes';m.frustumCulled=false;m.visible=false;m.renderOrder=2;
    g.stage.scene.add(m);
    g.updaters.push(()=>this.paint());
    const w=g.world;
    this.solid=c=>{const p=w.byCol.get(c.handle);return !p||(!p.body&&p.mat.name!=='spike')};
  }
  edge(i,x,y,z,dx,dy,dz,c,k=1){
    this.p.setXYZ(i,x-dx,y-dy,z-dz);this.p.setXYZ(i+1,x+dx,y+dy,z+dz);
    this.col.setXYZ(i,k*c[0],k*c[1],k*c[2]);this.col.setXYZ(i+1,k*c[0],k*c[1],k*c[2]);
  }
  // Clip each arc against real risers and pillars. The wave continues on
  // the physics clock, including when the player slows the scene down.
  pressure(phase){
    const o=phase.from,w=this.g.world,arc=[];
    const limit=Math.min(21,phase.limit);
    for(let i=0;i<94;i++){
      const r=this.rand,angle=tau*i/94,dx=C(angle),dz=S(angle);
      const near=w.ray(a.set(o.x,o.y+.48,o.z),v.set(dx,0,dz),limit,this.solid);
      arc.push({dx,dz,end:(near?.t??limit)-.08,seed:r(),band:r(),bold:.48+r()*.63,y:o.y});
    }
    this.pulse={phase,arc,limit,travel:-2};
  }
  wave(){
    const {phase,arc,limit,travel}=this.pulse;
    const o=phase.from,r=phase.r;
    if(r>limit-.05||this.g.powers.lastQuake!==phase){this.pulse=null;return}
    if(r<.14)return;
    const w=this.g.world;
    if(r-travel>.48){
      this.pulse.travel=r;
      for(const e of arc)if(r<e.end){
        const ground=w.ray(a.set(o.x+e.dx*r,o.y+1.02,o.z+e.dz*r),down,2.76,this.solid);
        e.y=ground?.point.y??-1e4;
      }
    }
    const power=(1-smoothstep(r,.8,limit))*smoothstep(r,0,.62);
    for(let i=0;i<arc.length;i++){
      const e=arc[i],f=arc[(i+1)%arc.length],d=Math.min(e.end,f.end)-r;
      if(d<0||Math.abs(e.y-f.y)>.246||Math.abs(e.y-o.y)>1.35)continue;
      const br=e.band>.47?2:1;
      for(let j=0;j<br;j++){
        if(this.n>=cap)return;
        const rad=r*(1-j*.048)-.19*j;
        if(rad<.1)continue;
        for(let h=0;h<2;h++){
          const l=h?f:e,ink=power*l.bold,dr=rad+.13*l.seed,wd=Math.min(d,.123)*ink*(j?.192:.48+l.seed*.64);
          const rise=(.03+.176*(1-smoothstep(d,0,1.3))+.097*l.seed)*power;
          this.edge(this.n+h*2,o.x+dr*l.dx,l.y+.036+rise*.4,o.z+dr*l.dz,l.dx*wd,-rise*.39,l.dz*wd,j?hot:e.seed<.25?paper:edge,ink+.26);
        }
        this.n+=4;
      }
    }
  }
  // Lay down the actual fault before the first spike comes through.
  fault(origin,tip,delay,width){
    const w=this.g.world,r=this.rand,pts=[];
    const len=Math.hypot(tip.x-origin.x,tip.z-origin.z),N=clamp(Math.ceil(len*3.1),5,26);
    const dx=(origin.z-tip.z)/len,dz=(tip.x-origin.x)/len;
    for(let i=0;i<=N;i++){
      const t=i/N,offset=i&&i<N?(r()-.5)*.449:0;
      const x=origin.x+(tip.x-origin.x)*t+offset*dx,z=origin.z+(tip.z-origin.z)*t+offset*dz;
      const hit=w.ray(a.set(x,origin.y+1.28,z),down,4.36,this.solid);
      pts.push({x,y:(hit?.point.y??-1e4)+.028,z,w:(.51+r()*.88)*width});
    }
    if(this.cracks.length>52)this.cracks.shift();
    this.cracks.push({pts,dx,dz,t:w.time+delay});
  }
  vein(s,age){
    const {pts,dx,dz}=s;
    for(let i=1;i<pts.length&&this.n+8<=cap;i++){
      const t=age+.104*(1-i/(pts.length-1));
      if(t<0||t>.356||Math.abs(pts[i].y-pts[i-1].y)>.55||pts[i].y< -500)continue;
      const k=smoothstep(t,0,.039)*(1-smoothstep(t,.114,.356));
      for(let layer=0;layer<2;layer++){
        for(let j=0;j<2;j++){
          const p=pts[i-1+j],d=p.w*k*(layer?.3:1);
          this.edge(this.n+2*j,p.x,p.y+layer*.008,p.z,dx*d,0,dz*d,layer?paper:t<.125?flare:coal,.33+k);
        }
        this.n+=4;
      }
    }
  }
  kindle(p,local,h){
    if(this.fire.length>94||h<.36)return;
    const g=this.g,t=g.world.time,k=clamp(h,.52,2.64);
    this.fire.push({p,local,h:k,t,key:tau*this.rand(),life:.36+this.rand()*.49});
    if(k<1||(this.spots.get(p)||0)>t)return;
    this.spots.set(p,t+.44);
    const o=a.copy(local).applyQuaternion(p.worldQuat(q)).add(p.worldPos(b));
    o.y+=.13;
    const w=g.world,soot=w.ray(o,up,k*1.52,c=>w.byCol.get(c.handle)!==p);
    if(soot?.piece&&soot.normal.y<-.3)w.soot(soot.piece,soot.point,.15+k*.41);
  }
  tongue(e,t){
    const {p,key:k,h,local}=e,Q=p.worldQuat(q);
    const o=a.copy(local).applyQuaternion(Q).add(p.worldPos(b));
    const axis=v.set(0,0,0).setComponent(p.grain??1,1).applyQuaternion(Q);
    const eye=u.subVectors(this.g.stage.camera.position,o).normalize();
    const age=t/e.life,stretch=S(age*Math.PI),L=h*(.34+.61*stretch);
    const drift=.15*stretch,side=S(k)*.34,lean=t*7+k;
    for(let i=0;i<7&&this.n<cap;i++){
      for(let j=0;j<2;j++){
        const f=(i+j)/7,curl=f*5.7-lean,across=h*(.074*S(curl)+f*.126*S(lean)+side*.3)*f;
        const grain=L*side*(f-.33)*1.27,dx=f*.18+across,dz=across*.67;
        const rad=L*(1-f)*(.104+.061*S(curl+1)+.032*S(k-f*12))*(.29+.71*stretch);
        this.edge(this.n+j*2,o.x+dx+grain*axis.x,o.y+L*f+drift*age+grain*axis.y,o.z+dz+grain*axis.z,
          -eye.z*rad+axis.x*rad*.43,rad*.127,eye.x*rad+axis.z*rad*.43,
          f>.64?flare:f>.33?edge:hot,(.71+stretch*.33)*(1-f*.51));
      }
      this.n+=4;
    }
  }
  splash(p,power){
    if(this.splashes.length>=12||power<.42)return;
    const scale=clamp(power,.45,1.57),speed=Math.sqrt(scale);
    const waves=[];
    for(let i=0;i<16;i++){
      const a=(i+this.rand()*.657)*tau/16;
      waves.push({x:C(a),z:S(a),v:(.86+this.rand()*1.89)*speed,r:(.78+this.rand()*1.74)*speed,sm:this.rand()});
    }
    this.splashes.push({p:p.clone(),scale,t:this.g.time,waves});
  }
  spray(e,t){
    const {p,scale,waves}=e;
    for(const f of waves){
      const at=t-f.sm*.021,life=f.v/6.86;
      if(at<0||at>life||this.n+16>cap)continue;
      const k=at/life;
      for(let j=0;j<4;j++){
        for(let l=0;l<2;l++){
          const s=(j+l)*.25,time=Math.max(0,at-s*(.044+.098*(1-k)));
          const rad=.063+time*f.r,w=(.038+.019*f.sm)*(1-.76*k)*scale*(.164+S(Math.PI*s));
          const h=Math.max(.003,time*(f.v-6.86*time));
          this.edge(this.n+l*2,p.x+rad*f.x,p.y+h,p.z+rad*f.z,
            -f.z*w,w*.241,w*f.x,s>.56?[.153,.287,.291]:[1.63,1.695,1.3],1-.29*k);
        }
        this.n+=4;
      }
    }
  }
  disc(H){
    const origin=H.p,r=H.radius;
    if(r<.08)return;
    const spin=this.g.fx.holeU.spin.value;
    // Advected lines disappear into the opaque event horizon.
    for(let i=0;i<17;i++){
      const phase=spin*(.18+.01*(i%5))+i*.38197,age=phase-Math.floor(phase);
      const seed=i*2.39996,scale=Math.min(1,r)*S(age*Math.PI);
      const ang=seed+spin*.844,dy=H.bank*.58+.083*C(seed);
      for(let j=0;j<15&&this.n<cap;j++){
        for(let k=0;k<2;k++){
          const f=(j+k)/15,A=ang+f*1.84,F=(1-f),dist=r*(.76+(1-age)*.82+F*F*1.27);
          const dx=dist*C(A),dz=dist*S(A),w=S(f*Math.PI)*scale*r*(.008+.006*S(seed));
          this.edge(this.n+2*k,origin.x+dx,origin.y+dy*dx+dz*.11+F*dist*.21*S(seed),origin.z+dz,w*C(A),w*.47,w*S(A),i%4?edge:paper,(.1+scale)*(.31+.73*f));
        }
        this.n+=4;
      }
    }
  }
  paint(){
    this.n=0;
    const t=this.g.world.time,H=this.g.powers.holes[0];
    if(this.pulse)this.wave();
    for(let i=this.cracks.length-1;i>=0;i--){
      const c=this.cracks[i],age=t-c.t;
      if(age>.36)this.cracks.splice(i,1);else if(age>-.11)this.vein(c,age);
    }
    if(H)this.disc(H);
    for(let i=this.fronts.length-1;i>=0;i--)if(!drawFlame(this,this.fronts[i],t,cap))this.fronts.splice(i,1);
    for(let i=this.splashes.length-1;i>=0;i--){
      const s=this.splashes[i],age=this.g.time-s.t;
      if(age>.59)this.splashes.splice(i,1);else this.spray(s,age);
    }
    for(let i=this.fire.length-1;i>=0;i--){
      const e=this.fire[i],age=t-e.t;
      if(e.p.dead||e.p.body?.gone||age>e.life)this.fire.splice(i,1);else this.tongue(e,age);
    }
    this.mesh.visible=this.n>0;
    if(!this.n)return;
    this.mesh.geometry.setDrawRange(0,this.n*1.5);
    for(const attr of [this.p,this.col]){
      attr.clearUpdateRanges();attr.addUpdateRange(0,this.n*3);attr.needsUpdate=true;
    }
  }
}
