import * as THREE from 'three/webgpu';
import { attribute, uniform, vec3, mix, smoothstep, dot, normalWorld, float, positionWorld, normalize, cameraPosition, max, pow } from 'three/tsl';
import { mulberry } from '../engine/convex.js';

const V = THREE.Vector3, PI = Math.PI, tau = PI * 2, clamp = THREE.MathUtils.clamp;
const up = new V(0, 1, 0), axis = new V(), right = new V(), forward = new V(), pos = new V(), end = new V(), width = new V(), vel = new V();
const qa = new THREE.Quaternion(), mat = new THREE.Matrix4(), scale = new V();
const pigment = c => uniform(new THREE.Color(c));

// The mask is modelled in closed pieces around a luminous coal. The filaments
// behind it form a changing silhouette, even when the character stands still.
export class Eclipse {
  constructor(hero, gltf) {
    this.h = hero;
    const { scene, ink } = hero.g.stage;
    this.body = gltf.scene;
    scene.add(this.body);
    this.glow = uniform(.42);
    const red = pigment('#fd3810'), gold = pigment('#ffb757'), black = pigment('#08060e');
    this.body.traverse(o => {
      if (!o.isMesh) return;
      const core = o.material.name.startsWith('Coal'), edge = o.material.name.includes('edge');
      const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
      const facing = dot(normalWorld, normalize(cameraPosition.sub(positionWorld))).abs().oneMinus();
      const col = core ? mix(red, gold, this.glow).mul(this.glow.add(.66)) :
        mix(black, pigment(edge ? '#372138' : '#211526'), smoothstep(-.1, .72, normalWorld.y)).add(
          mix(red,gold,.227).mul(pow(facing,3.25)).mul(max(float(.085), dot(ink.u.sun, normalWorld).add(.287))).mul(.941));
      o.material = ink.finish(m, col, normalWorld, .25);
      o.layers.enable(2); o.castShadow = !core; o.frustumCulled = false;
    });
    const rand = mulberry(8737);
    this.fragments = [];
    this.batches = [];
    const N = 120;
    for (let k=0; k<6; k++) {
      const geo = new THREE.BufferGeometry();
      const v = [.0,-.48,.04, -.5,-.12,.0, .06,.55+rand()*.35,.03, .45,-.22,.0, .01,.13,.32, -.14,.03,-.28];
      v[0] = (rand()-.5)*.52; v[6] = rand()*.87-.5; v[4] -= rand()*.31; v[10] += rand()*.45;
      geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));
      geo.setIndex([0,4,1, 1,4,2, 2,4,3, 3,4,0, 0,1,5, 1,2,5, 2,3,5, 3,0,5]);geo.computeVertexNormals();
      const mm = new THREE.MeshBasicNodeMaterial({ side:THREE.DoubleSide });
      const sep = k===5 ? red.mul(this.glow.mul(1.8).add(.83)) :
        mix(black,pigment(k===3?'#402239':'#1b1222'),smoothstep(.42,.65,normalWorld.y));
      const group = new THREE.InstancedMesh(geo,ink.finish(mm,sep,normalWorld,.06),N/6);
      group.instanceMatrix.setUsage(THREE.DynamicDrawUsage);group.frustumCulled=false;scene.add(group);this.batches.push(group);
      for(let i=0;i<N/6;i++) {
        const long = i%8===0 && k!==5, seed=rand();
        this.fragments.push({k,i,ang:rand()*tau,phase:rand()*tau,L:long?.043+rand()*.097:.006+rand()*.037,
          dist:.097+seed**1.87*(long?.287:.467),wide:(long?.013: .0037)+rand()*(long?.024:.014),seed,
          depth:rand()-.5,spin:rand()-.5, roll:(rand()-.5)*1.3, ring:i%7===0,fan:(i+k)%3});
      }
    }
    // Three dry strokes. The broad stroke, its split nibs and its faint
    // vermilion edge share an axis, so they turn together under acceleration.
    const strands=9,n=21,indices=[],g=new THREE.BufferGeometry(),inks=[];
    this.whips=[];this.seg=n;
    this.points=new THREE.BufferAttribute(new Float32Array(3*strands*(n+1)*6),3).setUsage(THREE.DynamicDrawUsage);
    for(let i=0;i<3*strands;i++){
      const group=Math.floor(i/strands),nib=i%strands,outer=nib>1;
      const width=[.071,.061,.048][group],wide=nib===0?1:nib===1?.72:nib===2?.31:nib===8?.068:.097+rand()*.126;
      const L=[.604,.542,.437][group]*(nib===0?.864:nib===8?.59:.57+rand()*.608);
      const ink=nib===8?1:nib===1?.35:0;
      const offset=(nib===0?0:nib===1?-.44:(nib%2===0?-1:1)*(.46+rand()*.91))*width;
      this.whips.push({group,nib,L,W:width*wide,offset,seed:rand()*tau,rough:outer?.047:.019});
      for(let j=0;j<=n;j++){
        const a=(i*(n+1)+j)*2;
        if(j<n)indices.push(a,a+1,a+2,a+1,a+2,a+3);
        inks.push(ink,ink);
      }
    }
    g.setIndex(indices);g.setAttribute('position',this.points);g.setAttribute('nib',new THREE.Float32BufferAttribute(inks,1));
    const m = new THREE.MeshBasicNodeMaterial({side:THREE.DoubleSide});
    const brush=attribute('nib','float');
    const stroke=mix(mix(black,pigment('#201225'),smoothstep(.12,.3,brush)),red.mul(this.glow.add(.45)),smoothstep(.52,.98,brush));
    this.traces = new THREE.Mesh(g,ink.finish(m,stroke,vec3(0,1,0),0));this.traces.frustumCulled=false;scene.add(this.traces);
    this.last = new V();this.drag = new V();
    this.tufts=[new V(),new V(),new V()];
  }
  update(dt) {
    const h=this.h,H=h.halo,t=h.g.time,b=h.bones.Head;
    const p=b.getWorldPosition(h.headPos ||= new V());
    b.getWorldQuaternion(qa);p.add(pos.set(0,.116,0).applyQuaternion(qa));
    const visible=!h.hidden;
    this.body.visible=this.traces.visible=visible;for(const o of this.batches)o.visible=visible;
    // The head keeps following the rig if a live photo hides the warrior.
    H.vs += (H.target - H.spread)*236*dt;H.vs*=Math.exp(-16*dt);
    H.spread=clamp(H.spread+H.vs*dt,.26,2.55);H.spin+=dt*(.11+Math.abs(H.vs)*.037);
    this.glow.value=clamp(.15+Math.sin(t*3.1)*.12+Math.abs(H.vs)*.056+(h.move?.m.charge?.45:0)+h.speed*.015,.02,.98);
    this.body.position.copy(p);this.body.position.y+=.003*Math.sin(t*2.6);
    this.body.quaternion.copy(h.flat).slerp(qa,.44);this.body.rotateZ(.09*Math.sin(t*1.3));
    this.body.scale.setScalar(.989+.038*H.spread);
    forward.set(0,0,1).applyQuaternion(h.flat);right.set(1,0,0).applyQuaternion(h.flat);
    if(dt>0) {
      vel.copy(this.last).sub(p); if(vel.lengthSq()>1.5) this.drag.setScalar(0);
      else this.drag.lerp(vel.divideScalar(dt).clampLength(0,13),1-Math.exp(-13*dt));
      this.last.copy(p);
    }
    const still=THREE.MathUtils.smoothstep(h.w.sit||0,.248,.996);
    const burst=h.g.opt.reduce?0:clamp(Math.abs(H.vs)*.039,0,1);
    const wave=h.move?.name==='k_wave'?h.move.t:0;
    const lunge=h.g.opt.reduce?0:THREE.MathUtils.smoothstep(wave,.162,.458)*(1-THREE.MathUtils.smoothstep(wave,.534,.893));
    const display=THREE.MathUtils.smoothstep(3.17-h.speed,.074,3.12);
    const field=Math.max(still,burst*.647,.213*display,lunge*.831);
    const spread=H.spread, action=clamp(Math.abs(H.vs)*.047+(h.move?.32:0),0,1),breeze=.7+Math.sin(t*1.25)*.14;
    const wind = vel.copy(right).multiplyScalar(.65+Math.sin(t*.78)*.23).addScaledVector(forward,-breeze).addScaledVector(up,.84).addScaledVector(this.drag,.121).normalize();
    for(let j=0;j<3;j++){
      const wobble=Math.sin(t*1.72+j*2.34)*.069;
      const sweep=[.766,.385,.901][j]+wobble;
      const lift=[.616,.927,.214][j]-wobble*.728;
      const tail=[-.586,-.327,-.447][j]-h.speed*.042;
      this.tufts[j].copy(right).multiplyScalar(sweep).addScaledVector(up,lift)
        .addScaledVector(forward,tail).addScaledVector(this.drag,.116).normalize();
    }
    const bend=(out,a,u,seed,ring)=>{
      const full=ring ? .64 : .25, wa=full+(1-full)*action;
      out.copy(wind).multiplyScalar(1.05-wa*.71).addScaledVector(right,Math.sin(a)*wa+u*.15*Math.sin(t*3.2+seed)).addScaledVector(up,Math.cos(a)*wa+.115+.11*u*Math.sin(t*4.3+seed)).addScaledVector(forward,Math.sin(seed)*.27).normalize();
      if(field>0){
        const r=a+Math.sin(seed*136)*.132;
        const elevation=Math.cos(r);
        end.copy(right).multiplyScalar(Math.sin(r)).addScaledVector(up,elevation+.104)
          .addScaledVector(forward,-.31+Math.sin(seed*3.3)*.156-Math.max(0,-elevation)*.61).normalize();
        out.lerp(end,field).normalize();
      }
      return out;
    };
    for(const s of this.fragments){
      const a=s.ang+H.spin*(1-.714*still)+s.spin*t*(.39-.296*still),frac=s.seed;
      bend(axis,a,frac,s.phase,s.ring);
      if(!s.ring)axis.lerp(this.tufts[s.fan],.77-field*.63).normalize();
      let len=s.dist*(spread*.78+.22)+Math.sin(s.phase+t*2.56)*.022;
      if(s.ring)len*=.61;
      len*=1+field*(s.ring?.27:.61+frac*.414);
      if(!s.ring)len+=field*(.18+.52*((s.phase*2.91)%1));
      pos.copy(p).addScaledVector(axis,len).addScaledVector(forward,-.058*field);
      if(!s.ring&&axis.y<-.32)pos.addScaledVector(up,(-.32-axis.y)*.162);
      end.copy(axis).addScaledVector(right,s.roll*frac*(.44-field*.38)).normalize();
      qa.setFromUnitVectors(up,end);
      const w=s.wide*(s.k===5?1.34:1)*(1-frac*.56)*(1+field*(s.L>.052?1.71:1.042));
      mat.compose(pos,qa,scale.set(w,s.L*(.71+action*.85+field*(s.L>.053?1.62:1.43)),w*.68));this.batches[s.k].setMatrixAt(s.i,mat);
    }
    for(const batch of this.batches)batch.instanceMatrix.needsUpdate=true;
    let k=0;
    for(const w of this.whips){
      const centre=this.tufts[w.group],n=this.seg,trail=clamp(this.drag.length()*.096,0,1);
      const scaleK=.804+.181*spread+.161*trail+.143*burst;
      for(let j=0;j<=n;j++){
        const f=j/n,ph=w.seed+t*2.89-f*7.7;
        const rake=Math.sin(f*5.51+w.group*.82+t*2.55)*.033+Math.sin(t*1.05+w.group*1.593)*.038;
        const curl=f*(rake+w.rough*(Math.sin(ph)*.63+Math.cos(ph*2.13)*.23));
        axis.copy(centre);
        if(field>.047){
          bend(width,w.seed,f,w.seed,false);axis.lerp(width,field*.548).normalize();
        }
        pos.copy(p).addScaledVector(axis,(.048+w.L*f)*scaleK)
          .addScaledVector(right,-.043*Math.sin(f*4.69)+curl*.671)
          .addScaledVector(up,.067*Math.sin(f*3.04)+curl)
          .addScaledVector(forward,.047*f*Math.cos(ph*.69));
        width.crossVectors(axis,end.copy(h.g.cam.pos).sub(pos));
        if(width.lengthSq()<.0001)width.copy(right);
        width.normalize();
        pos.addScaledVector(width,w.offset*(.46+.735*f));
        const dry=w.nib>1?Math.max(.024,1+Math.sin(ph*1.92)*.582+Math.sin(6.1*ph)*.367):1+.175*Math.sin(ph*2.4);
        width.multiplyScalar(w.W*(1-f)**1.067*dry*(1-.35*field));
        this.points.setXYZ(k++,pos.x-width.x,pos.y-width.y,pos.z-width.z);this.points.setXYZ(k++,pos.x+width.x,pos.y+width.y,pos.z+width.z);
      }
    }
    this.points.needsUpdate=true;
  }
}
