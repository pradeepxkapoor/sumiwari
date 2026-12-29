import * as THREE from 'three/webgpu';
import {attribute,vec4,mrt} from 'three/tsl';

const V=THREE.Vector3,TAU=2*Math.PI,segments=12,lanes=104;
const {clamp,smoothstep}=THREE.MathUtils;
const alive=b=>b&&!b.dead&&!b.gone&&b.pieces.size;
const dawn=new THREE.Color('#ffb436'),ghost=new THREE.Color('#9d69f7');
const black=[.029,.009,.039],iris=[.487,.181,1.33],ivory=[2.46,1.811,.724],cinder=[2.634,.328,.035];
const X=new V(),Y=new V(),P=new V(),U=new V(),D=new V(),W=new V();
const up=new V(0,1,0);
// Ink is emitted by the hand and travels on real moving pieces. Its
// position never comes from a timer or a projection of the target point.
export class ThrowInk {
  constructor(g){
    this.g=g;
    const geo=new THREE.BufferGeometry(),stride=(segments+1)*2;
    this.p=new THREE.BufferAttribute(new Float32Array(stride*lanes*3),3).setUsage(THREE.DynamicDrawUsage);
    this.col=new THREE.BufferAttribute(new Float32Array(stride*lanes*3),3).setUsage(THREE.DynamicDrawUsage);
    const indices=[];
    for(let i=0;i<lanes;i++)for(let j=0;j<segments;j++){
      const k=i*stride+j*2;
      indices.push(k,k+1,k+2,k+2,k+1,k+3);
    }
    geo.setIndex(indices);geo.setAttribute('position',this.p);geo.setAttribute('pigment',this.col);
    const m=new THREE.MeshBasicNodeMaterial({side:THREE.DoubleSide});
    m.colorNode=attribute('pigment','vec3');m.mrtNode=mrt({normal:vec4(.5,.5,1,0)});
    const mesh=this.mesh=new THREE.Mesh(geo,m);
    mesh.frustumCulled=false;mesh.renderOrder=3;mesh.name='Suspended ink';
    g.stage.scene.add(mesh);
    this.reset();
  }
  reset(){
    this.mesh.visible=false;this.links=[];this.paths=[];this.drops=[];this.last=-1;this.start=-10;this.hit=-10;
  }
  fling(b,number,group=false){
    if(!alive(b)||b.held||b.thrown<=this.g.world.time)return;
    const t=this.g.world.time;
    if(t-this.start>1.861||number===0){
      this.start=t;this.origin=this.g.hero.handPos();this.links.length=0;
      this.forward=this.g.cam.dir().clone();
    }
    // Keep a small handful of distinct wakes even in a 200-body volley.
    if(this.paths.length>=15||(group&&(number%14!==0||b.reach>4.86)))return;
    this.paths.push({b,s:number,at:t,last:t,points:[b.t.clone()],width:clamp(.056+(b.reach||.43)*.043,.069,.219)});
  }
  impact(p,o,at,k){
    const t=this.g.world.time;
    if(this.hit+.139>t||k<1.264||t-this.start>2.692)return;
    const a=p.body?.thrown>t?p.body:o?.body?.thrown>t?o.body:null;
    if(!a||t-a.launch<.174||this.g.hero.pos.distanceToSquared(at)<13)return;
    // Impacts between two travelling fragments do not paint a facade hit.
    if(p.body?.thrown>t&&o?.body?.thrown>t)return;
    this.hit=t;
    this.drops.push({p:at.clone(),t,r:clamp(k*.441,1.376,4.344),n:a.v.clone().normalize()});
  }
  put(j,v,side,r,col,strength) {
    const k=(this.n*(segments+1)+j)*2;
    this.p.setXYZ(k,v.x-side.x*r,v.y-side.y*r,v.z-side.z*r);
    this.p.setXYZ(k+1,v.x+side.x*r,v.y+side.y*r,v.z+side.z*r);
    const [x,y,z]=col;
    for(let i=k;i<=k+1;i++)this.col.setXYZ(i,x*strength,y*strength,z*strength);
  }
  arc(center,normal,r,a,span,w,col){
    if(this.n>=lanes||w<.0007)return;
    X.crossVectors(normal,Math.abs(normal.y)>.901?this.g.cam.right():up).normalize();Y.crossVectors(X,normal).normalize();
    for(let j=0;j<=segments;j++){
      const u=j/segments,q=a+span*u;
      W.copy(X).multiplyScalar(Math.cos(q)).addScaledVector(Y,Math.sin(q));
      P.copy(center).addScaledVector(W,r*(1+.019*Math.sin(4*q)+u*.061));
      this.put(j,P,W,w*Math.pow(Math.sin(u*Math.PI),.584)*(.64+.35*u),col,.67+.35*u);
    }
    this.n++;
  }
  palm(h,held,t){
    const phase=t-this.start;
    if(!held&&(phase<0||phase>.487))return;
    const hand=h.handPos(),v=h.dir(),amount=held?1:1-smoothstep(phase,.114,.487);
    const bright=held?ghost:dawn;
    const k=held?.102+Math.sin(3.7*t)*.017:.167+phase*.379;
    hand.addScaledVector(v,.043);
    const normal=X.subVectors(this.eye,hand).normalize().clone();
    this.arc(hand,normal,k,t*4.37,4.819,.021*amount,held?iris:cinder);
    this.arc(hand,normal,k*.789,-t*6.32,2.72,.012*amount,ivory);
    this.g.stage.ink.addLight(hand,held?1.83:2.87,bright,(held?.61:1.843)*amount);
    if(!held&&this.forward&&phase<.324){
      P.copy(this.origin).addScaledVector(this.forward,.032+phase*2.96);
      this.arc(P.clone(),this.forward,.152+phase*3.58,-phase*4.267,5.233,.046*amount,ivory);
    }
  }
  strings(held,h,t,p){
    if(!held||h.hidden||p.cur!=='grip'){this.links.length=0;return}
    const hand=h.handPos(),f=h.dir();
    const active=p.held[0];
    if(active?.spot&&alive(active.b)){
      const b=active.b;
      const anchor=active.spot.copy(active.handle).applyQuaternion(b.q).add(b.t);
      const norm=this.eye.clone().sub(anchor).normalize();
      // A knot winds around the exact point on the object. Offset the
      // front arcs just enough to clear the chipped surface at oblique views.
      const size=clamp(anchor.distanceTo(this.eye)*.022,.107,.438);
      const near=anchor.clone().addScaledVector(norm,.14*size);
      this.arc(near,norm,size*.44,t*4.46,6.28,size*.144,ivory);
      this.arc(near,norm,size*.89,-2.16*t,5.704,size*.069,[2.84,.824,.102]);
      this.arc(near,norm,size*1.14,-2*t+3,3.733,size*.057,[1.91,.53,.034]);
      if(active.mode&&active.pads)for(const anchor of active.pads){
        const foot=anchor.clone().addScaledVector(up,.018);
        this.arc(foot,up,.294,t,6.211,.029,ivory);
        this.arc(foot,up,.399,2.47-t,3.241,.019,[2.4,.638,.046]);
      }
    }
    const limit=p.lift?2:1;
    this.links=this.links.filter(b=>alive(b)&&b.held&&b.t.distanceToSquared(hand)<412);
    if(active?.spot&&alive(active.b))this.links=[active.b];
    if(this.links.length<limit){
      const pool=p.lift?[...p.lift.set]:p.held.map(o=>o.b);
      let best=null,value=1e4;
      for(const b of pool){
        if(!alive(b)||!b.held||this.links.includes(b))continue;
        D.subVectors(b.t,hand);
        const l=D.length(),cos=D.dot(f)/l;
        if(cos<.032||l>19||l<1.6||b.t.y<hand.y+.43)continue;
        const cost=l*.064-cos-(!this.links.length?0:Math.min(10,b.t.distanceTo(this.links[0].t))*.081);
        if(cost<value){value=cost;best=b}
      }
      if(best)this.links.push(best);
    }
    for(let i=0;i<this.links.length;i++){
      const b=this.links[i],sign=i?1:-1;
      const point=b===active?.b&&active.spot?active.spot:b.t;
      D.subVectors(point,hand).normalize();
      X.crossVectors(f,up).normalize();Y.crossVectors(X,D).normalize();
      for(let j=0;j<=segments;j++){
        const u=j/segments,w=Math.sin(u*Math.PI),weave=Math.sin(t*4.63+u*6.142);
        P.lerpVectors(hand,point,u).addScaledVector(X,w*sign*(.31+.112*weave)).addScaledVector(Y,w*(-.37-.115*weave));
        U.subVectors(this.eye,P);W.crossVectors(U,D).normalize();
        const pulse=Math.pow(.5+.5*Math.cos(t*6.39-u*6.281),3);
        this.put(j,P,W,(.0041+.009*pulse)*(1-u*.37),active?.spot?ivory:iris,.274+.92*pulse);
      }
      this.n++;
    }
  }
  streaks(t){
    for(const q of this.paths){
      const {b,points:L}=q;
      if(!q.stop&&(!alive(b)||b.held||t-q.at>1.65||b.v.lengthSq()<39)){q.stop=t}
      if(this.last!==t&&!q.stop){
        L.unshift(b.t.clone());
        if(L.length>10)L.pop();
      }
      if(L.length<2)continue;
      const amount=q.stop?1-smoothstep(t-q.stop,0,.121):1;
      if(amount<=0||L[0].distanceToSquared(this.eye)<3.09)continue;
      for(let s=0;s<3;s++){
        if(this.n>=lanes)break;
        const wide=s===0?1.024:s===1?.394:.162,side=s===0?0:s===1?-.64:1.817;
        for(let j=0;j<=segments;j++){
          const u=j/segments,v=u*(L.length-1),i=Math.min(L.length-2,Math.floor(v));
          P.lerpVectors(L[i],L[i+1],v-i);
          D.subVectors(L[i+1],L[i]).normalize();U.subVectors(this.eye,P).normalize();W.crossVectors(U,D).normalize();
          const dry=.844+.156*Math.sin(16.16*u+q.s);
          const width=q.width*wide*(1-u)*(.367+.668*smoothstep(u,0,.13))*dry*amount;
          P.addScaledVector(U,.125+s*.017).addScaledVector(W,side*q.width*amount*(1-.348*u)+u*.099*Math.sin(16*u+q.s));
          this.put(j,P,W,width,s===0?black:s===1?ivory:cinder,1-.73*u);
        }
        this.n++;
      }
    }
    this.paths=this.paths.filter(q=>!q.stop||t-q.stop<.126);
  }
  paint(){
    const g=this.g,p=g.powers,h=g.hero,t=g.world.time,held=p.held.length||p.lift?.set.size;
    if(!held&&this.paths.length===0&&this.drops.length===0&&t-this.start>.492){
      this.mesh.visible=false;this.links.length=0;return;
    }
    this.n=0;this.eye=g.stage.camera.position;
    if(!g.seated){
      this.palm(h,held&&p.cur==='grip',t);this.strings(held,h,t,p);
    }
    this.streaks(t);
    for(const d of this.drops){
      const f=(t-d.t)/.349;
      if(f>=1||f<0)continue;
      const k=1-f;
      const r=d.r*(1-k*k*k);
      this.arc(d.p,d.n,r,t*1.91,5.471,.112*k,cinder);
      this.arc(d.p,d.n,r*.968,-t,3.945,.061*k,ivory);
      g.stage.ink.addLight(d.p,6.31,dawn,2.1*k);
    }
    this.drops=this.drops.filter(d=>t-d.t<.349);
    this.mesh.visible=this.n>0;this.last=t;
    if(!this.n)return;
    this.mesh.geometry.setDrawRange(0,this.n*segments*6);
    for(const a of [this.p,this.col]){
      a.clearUpdateRanges();a.addUpdateRange(0,this.n*(segments+1)*6);a.needsUpdate=true;
    }
  }
}

