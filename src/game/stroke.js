import * as THREE from 'three/webgpu';
import { Fn, Discard, float, mix, smoothstep, vec2, vec3, vec4, uniform, uv, texture, max, mrt, screenUV, positionView, perspectiveDepthToViewZ } from 'three/tsl';
const V=THREE.Vector3,clamp=THREE.MathUtils.clamp;
const red=new THREE.Color('#fc3d19');

// Front and both trailing edges travel in the cut plane. At a distance along
// the tangent, the blade of light lags behind the centre by sag(x,r).
const width=d=>Math.min(17.6,2.04+d*.625);
const sag=(x,r)=>.341*x*x/Math.max(1,r);
// The slash is one brush stroke of light. Its sheet lies in the cut. A soft
// fin stands across it, so it still reads when seen exactly edge on.
const N=88;
let kit=null;
function sheet(rows,shape){
  const v=[],c=[],ix=[];
  for(let j=0;j<=N;j++){const u=j/N,x=u*2-1;for(let i=0;i<=rows;i++){v.push(...shape(x,i/rows,Math.max(0,1-x*x)));c.push(u,i/rows);if(j&&i){const k=j*(rows+1)+i;ix.push(k-rows-2,k-rows-1,k-1,k-rows-1,k,k-1)}}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(c,2));g.setIndex(ix);return g;
}
function materials(stage){
  if(kit)return kit;
  const {ink}=stage,age=uniform(0),run=uniform(0);
  const blade=new THREE.MeshBasicNodeMaterial({side:THREE.DoubleSide,depthWrite:false});
  blade.colorNode=Fn(()=>{
    const q=uv(),f=q.x.mul(2).sub(1).abs(),v=q.y;
    // Dry bristles drag back from a wet leading edge.
    const hair=texture(ink.tex.inkA,vec2(q.x.mul(9.2),v.mul(.22).sub(run.mul(.31)))).g;
    const wash=texture(ink.tex.inkB,vec2(q.x.mul(2.1),v.mul(.5).sub(run.mul(.22)))).r;
    const cover=float(1).sub(v.mul(1.04)).add(wash.sub(.5).mul(.72)).add(hair.sub(.62).mul(.5)).sub(f.mul(f).mul(.18));
    Discard(cover.lessThan(age.mul(1.15).add(.1)));
    const lead=smoothstep(.091,.013,v),mid=smoothstep(.67,.073,v.add(wash.sub(.5).mul(.3)));
    const tip=smoothstep(.61,1,f);
    Discard(v.greaterThan(float(.968).sub(tip.mul(.899)).add(hair.sub(.55).mul(.21))));
    const dye=mix(ink.u.ink,vec3(1.783,.026,.012),mid);
    const flame=mix(dye,vec3(2.71,.22,.061),smoothstep(.245,.046,v));
    return mix(flame,vec3(3.45,2.89,2.37),lead);
  })();
  blade.mrtNode=mrt({normal:vec4(.5,.5,1,0)});
  const fin=new THREE.MeshBasicNodeMaterial({side:THREE.DoubleSide,transparent:true,depthTest:false,depthWrite:false});
  fin.forceSinglePass=true;fin.blending=THREE.CustomBlending;fin.blendSrc=fin.blendDst=THREE.OneFactor;fin.blendSrcAlpha=THREE.ZeroFactor;fin.blendDstAlpha=THREE.OneFactor;
  const z=perspectiveDepthToViewZ(stage.scenePass.getTextureNode('depth').sample(screenUV).r,stage.uNear,stage.uFar).negate();
  fin.colorNode=Fn(()=>{
    const q=uv(),h=q.y.mul(2).sub(1).abs(),f=q.x.mul(2).sub(1).abs();
    const lick=texture(ink.tex.inkB,vec2(q.x.mul(5.2),h.mul(.34).sub(run.mul(1.1)))).g;
    const body=max(float(1).sub(h.mul(mix(1.5,.92,lick))),0);
    const core=smoothstep(.13,.0,h),halo=body.mul(body);
    const tone=mix(vec3(.95,.06,.04),vec3(1.5,.52,.14),halo.mul(halo));
    const near=smoothstep(-.6,.5,z.sub(positionView.z.negate()));
    return vec4(tone.mul(halo).mul(.92).add(vec3(2.2,1.5,.9).mul(core)).mul(smoothstep(1,.55,f)).mul(age.oneMinus().pow(2)).mul(near),0);
  })();
  return kit={blade,fin,age,run,
    bladeG:sheet(6,(x,v,t)=>[x,-sag(x,1)-v*.36*t**.74,Math.sin(x*5.1)*.006*v]),
    finG:sheet(4,(x,v,t)=>[x,-sag(x,1)-.004,(v*2-1)*.135*t**.8])};
}
function brush(g,S,point) {
  const {scene,atmosphere}=g.stage,k=materials(g.stage);
  const q=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(S.t,S.f,new V().crossVectors(S.t,S.f)));
  const add=(geo,mat,to,order)=>{const m=new THREE.Mesh(geo.clone(),mat);m.position.copy(point);m.quaternion.copy(q);m.frustumCulled=false;m.renderOrder=order;m.userData.shared=true;to.add(m);g.fx.temp.add(m);return m};
  const parts=[add(k.bladeG,k.blade,scene,5),add(k.finG,k.fin,atmosphere,4)];
  k.age.value=0;let tail=-1;
  g.fx.live.push(dt=>{
    k.run.value+=dt;
    if(tail<0)return true;
    tail+=dt;k.age.value=Math.min(1,tail/.34);for(const m of parts)m.position.addScaledVector(S.f,dt*7);
    if(tail<.34)return true;
    for(const m of parts){g.fx.temp.delete(m);m.removeFromParent();m.geometry.dispose()}return false;
  });
  return {move(p,r){for(const m of parts){m.position.copy(p);m.scale.setScalar(r)}},release(){tail=0}};
}

export function energyStroke(g,S,roll,serial){
  const h=g.hero,w=g.world,{f,t,n}=S;
  const o=h.form.lastAt.clone().addScaledVector(f,.52);
  const start=o.clone(),pos=o.clone(),q=new V(),front=brush(g,S,o);
  const downhill=t.clone().multiplyScalar(t.y>0?-1:1);
  const drift=downhill.multiplyScalar(3.35).addScaledVector(f,.51);
  const d=n.dot(o),candidates=[],spans=[],cutMembers=new Set();
  const joint={n:n.clone(),d,dir:drift.clone(),serial,bottom:new Set()};
  let at=0,total=0,travel=0;
  // Sort static contacts once. Re-query the moving debris at each step.
  for(const p of w.pieces) {
    if(p.body||Math.abs(n.dot(p.pos)-d)>p.r+.001)continue;
    q.copy(p.pos).sub(start);
    const z=q.dot(f),x=q.dot(t),r=width(z);
    if(z<-.6-p.r || z>79+p.r || Math.abs(x)>r+p.r)continue;
    const distance=z+sag(x,r);
    candidates.push({p,distance});
  }
  candidates.sort((a,b)=>a.distance-b.distance);
  const test=(p)=>{
    if(p.dead||p.wave===serial||p.ground&&p.mat.name==='paving'&&Math.abs(n.y)>.68)return;
    const c=p.worldPos(new V()),delta=q.copy(c).sub(start),x=delta.dot(t),z=delta.dot(f);
    if(Math.abs(x)>width(z)+p.r||Math.abs(n.dot(c)-d)>p.r||z<-.62-p.r)return;
    p.wave=serial;
    const kids=w.cut(p,n,d,.54,drift);
    if(kids){
      total++;const near=c.addScaledVector(n,d-n.dot(c));spans.push(near);
      for(const k of kids){
        k.wave=serial;k.joint=joint;k.severTime=w.time;cutMembers.add(k);
        if(n.dot(k.worldPos(q))<d)joint.bottom.add(k);
      }
      if(total<39||total%6===0){
        g.fx.embers(near,2,4.8,0,.067,.39,downhill);
        g.fx.chips(near,2,.42,p.mat.id,.18);
        if(total%7===1)g.audio.play('slice',near,.55);
      }
    }else if(p.body&&!p.body.held)w._kick(p,f,1.42);
  };
  g.audio?.play('wave',h.pos,.94);g.ui?.cutAngle(roll);
  g.impact({stop:.037,shake:.21,at:o,frame:0,split:.003,kick:3.35});
  h.halo.vs+=14;
  front.move(o,width(0));
  const report={origin:o.clone(),normal:n.clone(),cut:0,travel:0};
  g.powers.lastStroke=report;
  return dt=>{
    const old=travel;travel+=dt*61;pos.copy(o).addScaledVector(f,travel);const r=width(travel);
    g.powers.embers.wave(o,S,old,travel,r,sag);
    w.slide=drift;w.slideT=w.time+.79;
    front.move(pos,r);
    g.stage.ink.addLight(pos,r*.54+2,red,.89);
    g.stage.ink.u.gale.value.set(pos.x,pos.y,pos.z,1.8);
    spans.length=0;
    while(at<candidates.length && candidates[at].distance<=travel) test(candidates[at++].p);
    for(const body of w.bodies){
      if(body.dead||body.t.distanceToSquared(pos)>(r+12)**2)continue;
      for(const p of body.pieces) {
        if(p.wave===serial)continue;
        const location=p.worldPos(q).sub(start),x=location.dot(t),z=location.dot(f);
        if(Math.abs(travel-z-sag(x,r))<Math.max(1.12,p.r*.45))test(p);
      }
    }
    // Old joinery can meet exactly on a plane. Slice the joint itself in that case.
    for(const p of cutMembers){
      if(p.dead||p.body||p.severTime<w.time-.24){cutMembers.delete(p);continue;} 
      for(const b of p.bonds){
        const other=b.a===p?b.b:b.a;
        if(other.body||other.dead||other.wave!==serial)continue;
        if((n.dot(p.pos)-d)*(n.dot(other.pos)-d)<0){w.unbond(b);if(p.struct)w.dirty.add(p.struct);}
      }
    }
    if(spans.length&&report.cut===0)g.impact({stop:.037,shake:.19,at:spans[0]});
    report.cut=total;report.travel=travel;
    if((w.tick&1)===0){const y=g.fx.height(pos.x,pos.z);if(pos.y-y<3.4&&g.fx.puffs.p.length<230)for(const side of [-1,1]){const x=side*r*(.2+Math.random()*.7),at=pos.clone().addScaledVector(t,x).addScaledVector(f,-sag(x,r));g.fx.puffs.add({x:at.x,y:g.fx.height(at.x,at.z)+.2,z:at.z,vx:t.x*side*2.6+f.x*5,vy:.7,vz:t.z*side*2.6+f.z*5,size:.5+Math.random()*.5,grow:1.7,asp:1.6,life:.5+Math.random()*.4,drag:2.6,g:-.2,kind:0})}}
    for(let i=0;i<5;i++){
      const x=(Math.random()*2-1)*r;
      const v=pos.clone().addScaledVector(t,x).addScaledVector(f,-sag(x,r));
      g.fx.shards.add({x:v.x,y:v.y,z:v.z,vx:t.x*x*.18,vy:t.y*x*.18+.49,vz:t.z*x*.18,kind:i<3?4:1,life:.16+Math.random()*.42,size:i<3?.22+Math.random()*.5:.042+Math.random()*.12,asp:i<3?.07:.3,stretch:1,g:2.4});
    }
    if(travel>=79){front.release();return false}
    return true;
  };
}
