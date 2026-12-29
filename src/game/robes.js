import {radiance} from '../worlds/river.js';
import * as THREE from 'three/webgpu';
import { Fn, Discard, texture, mix, uv, abs, min, max, vec2, vec3, step, smoothstep, faceDirection, uniform, dot, normalWorld, normalize, sin, pow, cameraPosition, positionWorld, float, int, length, Loop } from 'three/tsl';
const V=THREE.Vector3,Q=THREE.Quaternion,clamp=THREE.MathUtils.clamp;
const a=new V(),b=new V(),d=new V(),v=new V(),flow=new V(),spin=new V(),pin=new V(),delta=new V(),orient=new Q();
const pigment=s=>uniform(new THREE.Color(s));
function tailor(ink,kind) {
  const paper=kind==='bone',red=kind==='red';
  const C=pigment(paper?'#f2ddbc':red?'#ed3020':'#352f45');
  const low=pigment(paper?'#8e7891':red?'#ad161f':'#1d192d');
  const edge=pigment(red?'#ff9758':paper?'#cc955c':'#b07948');
  const charcoal=pigment(red?'#531322':'#171528');
  const M=new THREE.MeshBasicNodeMaterial({side:THREE.DoubleSide});
  const N=normalize(normalWorld.mul(faceDirection));
  const colour=Fn(()=>{
    const p=uv(),b=min(p.x,p.x.oneMinus()),T=ink.tex;
    const grain=texture(T.woven,p.mul(vec2(red?.22:.84,1.51))).r;
    const inked=texture(T.inkB,p.mul(vec2(red?1.2:1.74,.52))).g;
    const g=texture(T.cutstone,p.mul(vec2(red?.335:1.743,1.15))).rgb;
    const rag=texture(T.inkB,p.mul(vec2(red?2:4.3,.76))).r;
    const wear=inked.mul(.38).add(grain.mul(.16)).add(g.b.mul(.39)).add(rag.mul(.34));
    const torn=sin(p.x.mul(37).add(g.b.mul(2.7))).mul(.061).add(sin(p.x.mul(9.7)).mul(.074)).add(wear.sub(.67).mul(.324));
    const hem=p.y.add(torn.mul(red?1:.68));
    const fray=smoothstep(.405,1,p.y).mul(smoothstep(.42,1.073,wear));
    const frill=b.sub(fray.mul(red?.24:.109));
    const fold=sin(p.x.mul(red?6.45:19).add(p.y.mul(2.4)).add(g.b.mul(.29)));
    const diff=dot(N,ink.u.sun);
    const fill=smoothstep(-.58,.63,diff).mul(ink.shadowNode.x);
    const view=normalize(cameraPosition.sub(positionWorld));
    const spec=pow(abs(dot(view,N)).oneMinus(),2.43).mul(smoothstep(-.68,.91,diff));
    const hemLine=smoothstep(.004,.016,abs(b.sub(red?.121:.055))).oneMinus().mul(step(.19,g.r));
    const stitch=step(.435,grain).mul(smoothstep(.007,.0019,abs(p.y.sub(.905).add(g.b.mul(.007)))));
    const strike=smoothstep(.741,.876,p.y.add(torn.mul(1.047)).add(g.g.mul(.186)).add(wear.sub(.715).mul(.188)));
    const stripe=smoothstep(.641,.818,p.y.add(torn).add(g.g.mul(.16))).mul(smoothstep(.635,.848,wear));
    const dmg=max(strike,stripe);
    let dye=mix(low,C,fill.mul(.65).add(.285)).mul(mix(.92,1.07,grain));
    dye=dye.mul(fold.mul(.11).add(.94).add(g.b.mul(.128)));
    if(!paper&&!red) dye=mix(dye,vec3(.325,.031,.037).mul(inked.mul(.52).add(.611)),step(.5,faceDirection).mul(.665));
    const washed=mix(dye,charcoal.mul(mix(.68,1.48,rag)),dmg.mul(red?.56:.96));
    let out=mix(washed,edge.mul(fill.mul(.67).add(.48)),max(hemLine.mul(.88),stitch.mul(.96)).mul(mix(.37,.85,inked)));
    out=out.add(vec3(.346,.195,.177).mul(spec).mul(red?.74:.47));
    const bounce=vec3(0).toVar();
    Loop({start:int(0),end:int(ink.u.lightN),type:'int'},({i})=>{
      const src=ink.lp.element(i),col=ink.lc.element(i),L=src.xyz.sub(positionWorld),r=max(.001,length(L));
      const s=max(0,float(1).sub(r.div(src.w))).mul(max(0,dot(N,L.div(r)).mul(.642).add(.422))).mul(col.w);
      bounce.addAssign(col.rgb.mul(s));
    });
    const bed=radiance(positionWorld);
    const face=dot(N,normalize(vec3(bed.x,bed.z.negate(),.051))).mul(.7).add(.37).max(.025);
    const lift=smoothstep(12,-.272,bed.y).mul(smoothstep(7,.219,bed.z)).mul(face)
      .mul(step(2.5,ink.u.world)).mul(sin(positionWorld.z.add(ink.u.time.mul(3.38))).mul(.132).add(.96));
    const reflected=vec3(.762,.165,.022).mul(lift).mul(p.y.mul(.38).add(.799));
    Discard(hem.greaterThan(red?.964:1.052).or(frill.lessThan(.002)));
    return out.add(reflected).add(bounce.mul(out.mul(.67).add(.095)));
  })();
  return ink.finish(M,colour,N,.674);
}

// The bias cut keeps the light outer panel clear of the undercoat. Its
// asymmetric point moves like one piece of cloth when the hips turn.
function pattern(p,i){
  const {cols,rows,kind}=p,points=[...p.points];
  for(let j=0;j<rows;j++)for(let k=0;k<cols;k++){
    const u=k/(cols-1),v=j/(rows-1),o=(j*cols+k)*3;
    if(kind==='red'){
      const wide=(u-.5)*(.047+.089*Math.sin(v*2.7+.27))*(i===4?.923:.692);
      points[o]=.079+(i===4?.02:-.01)+v*(i===4?.652:.324)+wide*(1-v*.71);
      points[o+1]=.062+v*(i===4?-.353:-.515)+wide*v*.626+v*v*.073*Math.sin(u*5.526+i*4.25);
      points[o+2]=-.14+v*(i===4?-.766:-.72)+wide*v*.846;
    }else if(kind==='bone'){
      points[o]-=.043*(1-u);
      points[o+1]+=.113*v*v*(.5+u*.45);
      points[o+2]-=(.032+.053*v)*(1-u*.832)+.022*Math.sin(u*18+v)*v;
    }else if(i===3){
      points[o]+=.025*v*(1-u);
      points[o+2]-=.015*v*(.3+u);
    }
  }
  return {...p,points};
}
function strip(desc,mat,scene){
  const {cols,rows,points}=desc,n=cols*rows,rest=[],now=[],old=[],target=[],links=[];
  const geo=new THREE.BufferGeometry(),P=new THREE.BufferAttribute(new Float32Array(n*3),3).setUsage(THREE.DynamicDrawUsage);
  const indices=[],uvs=new Float32Array(n*2);
  const add=(i,j,k)=>links.push([i,j,rest[i].distanceTo(rest[j]),k]);
  for(let i=0;i<n;i++){
    const r=Math.floor(i/cols),s=i%cols;rest.push(new V().fromArray(points,3*i));now.push(new V());old.push(new V());target.push(new V());
    uvs.set([s/(cols-1),r/(rows-1)],i*2);
    if(r&&s)indices.push(i-cols-1,i-1,i-cols,i-cols,i-1,i);
    if(r)add(i,i-cols,.88);
    if(s)add(i,i-1,.79);
    if(r&&s)add(i,i-cols-1,.31);
    if(r&&s<cols-1)add(i,i-cols+1,.26);
    if(r>1)add(i,i-2*cols,.23);
  }
  geo.setIndex(indices);geo.setAttribute('position',P);geo.setAttribute('uv',new THREE.BufferAttribute(uvs,2));geo.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(n*3),3).setUsage(THREE.DynamicDrawUsage));
  const me=new THREE.Mesh(geo,mat);me.frustumCulled=false;me.castShadow=me.receiveShadow=true;me.layers.enable(2);scene.add(me);
  return {me,P,now,old,rest,target,links,rows,cols,init:false,red:desc.kind==='red'};
}

// The pattern is a soft constraint, not a second skin. Distance constraints
// preserve warp, weft and bias. Collisions use the two thigh and shin capsules.
const knot=new V(),tie=new V();
const axisY=new V(0,1,0),swingPos=new V(),swingDir=new V(),swingRot=new THREE.Quaternion();
export class Robes{
  constructor(h,patterns,saya){
    this.h=h;this.last=new V();this.spin=0;this.yaw=0;
    this.legs=['LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'].map(n=>[h.bones[n],new V()]);
    const {scene,ink}=h.g.stage,cloth={};
    this.pieces=patterns.map((p,i)=>strip(pattern(p,i),cloth[p.kind]||=tailor(ink,p.kind),scene));
    this.saya=saya.scene;scene.add(this.saya);
    const cord=ink.meshMaterial({mid:'#561d20',lit:'#c45429',tex:3,line:.39,gloss:.25,own:true});
    this.cords=[0,1].map(()=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(.009,.016,1,6),cord);o.layers.enable(2);scene.add(o);return o});
    this.saya.traverse(o=>{
      if(!o.isMesh)return;
      o.layers.enable(2);o.castShadow=true;
      const color=uniform(o.material.color.clone());
      const mat=new THREE.MeshBasicNodeMaterial();
      o.material=ink.finish(mat,color.mul(mix(.58,1.64,smoothstep(-.46,.38,dot(ink.u.sun,normalWorld)))),normalWorld,.58);
    });
  }
  update(dt){
    const h=this.h,t=h.g.time,hips=h.bones.Hips,air=h.pose.flying,run=clamp(h.pose.pace/9,0,1);
    hips.getWorldPosition(pin);hips.getWorldQuaternion(orient);orient.slerp(h.flat,h.rollT>0?.21:.65);
    delta.copy(pin).sub(this.last);if(delta.lengthSq()>.96)delta.setScalar(0);this.last.copy(pin);
    this.saya.visible=!h.hidden&&h.weapon==='katana'&&!h.g.seated;
    this.saya.position.set(.228,-.012,.104).applyQuaternion(orient).add(pin);
    this.saya.quaternion.copy(orient);this.saya.rotateY(-.261);this.saya.rotateX(1.245);
    this.drawAxis=(this.drawAxis||new V()).set(0,-1,0).applyQuaternion(this.saya.quaternion);
    if(h.draw!==undefined){
      // Both wrists travel. The scabbard moves behind the left hip while
      // the right hand clears the tip across the body.
      const pull=THREE.MathUtils.smoothstep(h.draw,.06,.616);
      const relax=1-THREE.MathUtils.smoothstep(h.draw,.635,.988);
      const seat=swingPos.set(.222+.207*pull,.052+.016*pull,.159+.025*pull).applyQuaternion(h.flat).add(pin);
      const aim=swingDir.set(.665+.263*pull,-.266-.118*pull,-.698+.574*pull).normalize().applyQuaternion(h.flat);
      this.saya.position.lerp(seat,relax);
      const basis=swingPos.set(0,-1,0);
      this.saya.quaternion.slerp(swingRot.setFromUnitVectors(basis,aim),relax);
      this.drawAxis.copy(basis.applyQuaternion(this.saya.quaternion));
    }
    for(let i=0;i<2;i++){
      const o=this.cords[i];
      o.visible=this.saya.visible;
      if(o.visible) {
        const hip=swingPos.set(.162,.038,-.032+i*.109).applyQuaternion(orient).add(pin);
        const end=swingDir.copy(this.saya.position).addScaledVector(this.drawAxis,i?.204:.261);
        o.position.copy(hip).lerp(end,.5);o.scale.y=hip.distanceTo(end);
        o.quaternion.setFromUnitVectors(axisY,end.sub(hip).normalize());
      }
    }
    for(const [joint,p] of this.legs)joint.getWorldPosition(p);
    const facing=h.pose.drawYaw,ground=h.render.y-.864,turn=Math.atan2(Math.sin(facing-this.yaw),Math.cos(facing-this.yaw));this.yaw=facing;
    this.spin=THREE.MathUtils.damp(this.spin,clamp(turn/Math.max(.01,dt),-9,9),16,dt);
    const swing=h.move?.guide?Math.sin(clamp((h.move.t-h.move.m.hit+.14)/.52,0,1)*Math.PI)*(h.move.name==='k_side'||h.move.name==='g_back'?-1:1):0;
    const step=clamp(dt,1/240,.029),fold=THREE.MathUtils.smoothstep(h.w.sit||0,.12,.937);
    const ratio=clamp(step/(this.lastStep||step),.2,1.75);this.lastStep=step;
    this.float=THREE.MathUtils.damp(this.float||0,air?clamp(-h.vel.y*.081,0,1):0,12,step);
    const gravity=THREE.MathUtils.lerp(clamp(h.g.world.gravity,-.8,1.75),1,fold);
    flow.set(1.4+Math.sin(t*2.2)*2+.9*Math.cos(t*.51),.53*Math.sin(t*2),1.2+Math.sin(t*.89)).add(h.blastWind);
    spin.set(-this.spin*.76+swing*5.6,Math.abs(swing)*3.4,-run*8).applyQuaternion(h.flat);
    h.blastWind.multiplyScalar(Math.exp(-5*dt));
    knot.copy(h.outfit.knotLocal).applyMatrix4(h.bones.Spine.matrixWorld);
    for(const c of this.pieces){
      const {now,old,cols,rows,links,rest,target,red}=c;
      c.me.visible=!h.hidden;
      const drag=ratio*Math.exp(-(red?5.87:11.42)*step);
      for(let i=0;i<now.length;i++){
        const r=Math.floor(i/cols),u=r/(rows-1),s=i%cols,phase=t*(red?4.41:2.9)-u*3.62+s*.083;
        const tgt=target[i].copy(rest[i]);
        const flap=(red?.158:.046)*Math.sin(phase)+.022*Math.sin(phase*2.6);
        if(red){tgt.x-=u*u*.123;tgt.y-=u*u*.075;tgt.z-=.055*u;}
        tgt.x+=u*(flap+this.spin*-.018+swing*.12);
        tgt.z-=u*u*(run*(red?.38:.28)+Math.abs(swing)*.18+Math.abs(this.spin)*.014);
        tgt.y+=u*u*((red?.169:.022)*Math.cos(phase)+run*(red?.18:.17)+Math.abs(swing)*.148+this.float*(red?.172:.097));
        tgt.z-=this.float*u*u*(red?.094:.141);
        if(fold>0){
          // The lower panels fan around the folded thighs. Keep the first
          // row on the belt and push the excess length along the floor.
          const side=rest[s].x<0?-1:1;
          const radius=Math.hypot(rest[s].x,rest[s].z)||1;
          const sidePart=rest[s].x/radius;
          const tail=rest[s].z/radius;
          const hem=clamp(-rest[i].y-.017,0,1.12);
          const slack=red?u*.28:Math.max(0,hem-.081)*.93;
          const x=rest[i].x+(red?.21:sidePart*.917+side*.13)*slack;
          const z=Math.min(rest[i].z,(red?-.48:Math.min(-.14,tail))*(radius+slack));
          const y=Math.max(ground+.03-pin.y+.019*Math.cos(s*1.21+r*.136),rest[i].y);
          tgt.x+=(x-tgt.x)*fold;tgt.z+=(z-tgt.z)*fold;tgt.y+=(y-tgt.y)*fold;
        }
        tgt.applyQuaternion(orient).add(pin);
        if(red&&u<.32){
          tie.set(rest[i].x-.079,rest[i].y-.062,rest[i].z+.14).applyQuaternion(orient).add(knot);
          tgt.lerp(tie,1-THREE.MathUtils.smoothstep(u,.06,.32));
        }
        if(!r||!c.init){now[i].copy(tgt);old[i].copy(tgt);continue;}
        const p=now[i],o=old[i];
        v.subVectors(p,o).multiplyScalar(drag);o.copy(p);
        // Carry the cloth with the fall. Air resistance lifts the hem,
        // rather than folding the whole panel into a horizontal disc.
        p.add(v);
        d.copy(delta).multiplyScalar(1-u*(red?.72:.37));
        d.y=delta.y*(1-u*(red?.185:.037));
        p.add(d);o.add(d);
        p.y-=step*step*(red?2.8:8.1)*gravity;
        p.addScaledVector(flow,(red?2.1:.79)*step*step*u).addScaledVector(spin,u*step*step);
        p.lerp(tgt,1-Math.exp(-(red?1.21:3.5)*(1.49-.5*u)*step));
      }
      c.init=true;
      for(let it=0;it<3;it++){
        for(let li=0;li<links.length;li++){
          const [i,j,l,k]=links[li];if(i<cols)continue;
          const p=now[i],o=now[j];v.subVectors(p,o);
          const z=v.length()||.0001;
          const f=(z-l)*k/z;
          if(j<cols)p.addScaledVector(v,-f);
          else{p.addScaledVector(v,-f*.57);o.addScaledVector(v,f*.43);}
        }
        for(let i=cols;i<now.length;i++){
          const p=now[i],o=old[i],u=(i/cols|0)/(rows-1);
          if(it!==1)for(const j of [0,1,3,4]){
            const A=this.legs[j][1],B=this.legs[j+1][1],r=(j%3?.12:.161)+.017*u;
            a.subVectors(B,A);b.subVectors(p,A);const f=clamp(a.dot(b)/Math.max(.002,a.lengthSq()),0,1);b.addScaledVector(a,-f);
            if(b.lengthSq()<r*r)p.addScaledVector(b,r/(b.length()||1)-1);
          }
          const fallRoom=!red&&air?Math.min(0,rest[i].y*.63+.052):0;
          const top=pin.y+(red?.15:.074)+fallRoom,floor=ground+.014;
          if(p.y<floor){p.y=floor;o.y=Math.min(o.y,floor+.01);}
          if(p.y>top){p.y=top;o.y=Math.max(o.y,top-.009);}
          v.subVectors(p,target[i]);const limit=(red?.47:.256)*u*(1-.61*fold)+.035;
          if(v.lengthSq()>limit*limit)p.copy(target[i]).addScaledVector(v,limit/v.length());
        }
      }
      for(let i=0;i<now.length;i++)now[i].toArray(c.P.array,i*3);
      c.P.needsUpdate=true;c.me.geometry.computeVertexNormals();
    }
  }
}
