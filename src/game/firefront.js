import {Color, Vector3 as V, MathUtils} from 'three/webgpu';
import {mulberry} from '../engine/convex.js';

const {smoothstep}=MathUtils;
const down=new V(0,-1,0), tip=new V(), light=new Color('#ff6a18');
const yellow=[5.01,2.55,.41], orange=[3.15,.422,.013], red=[1.85,.066,.006], ash=[.29,.011,.004];
const {sin,cos,PI}=Math;
const fade=t=>(.59+.41*smoothstep(t,0,.11))*(1-smoothstep(t,.53,1));

// A low swept edge keeps the intended path visible. Outer plumes roll
// outwards then break off behind the front as it crosses each stair.
export function sendFlame(m){
  const g=m.g,h=g.hero,fx=g.fx,w=g.world,r=mulberry(w.tick+2147);
  const f=h.dir().clone().setY(0).normalize(),right=new V(f.z,0,-f.x);
  const from=h.pos.clone().addScaledVector(f,1.2),at=from.clone();
  const front={f,right,plumes:[],ground:[],travel:0,ended:0};
  g.traces.fronts.push(front);
  g.audio?.play('firewave',from,1);
  m.hit({stop:.04,shake:.4,at:from,frame:1,mode:2,kick:5});
  let n=0;
  g.wind.blast(from,5.7,.72,true);
  m.act.push(dt=>{
    const d=front.travel+=26*dt,half=1.6+d*.12;
    at.copy(from).addScaledVector(f,d);at.y=m.floor(at);
    const feet=front.ground;
    for(let i=-8;i<=8;i++){
      const k=i/8,lane=Math.abs(k);
      const p=feet[i+8]??=new V();
      p.copy(at).addScaledVector(right,half*k).addScaledVector(f,.547-.888*k*k);
      const floor=w.ray(tip.copy(p).addScaledVector(down,-1.05),down,3.8,g.traces.solid);
      p.y=floor?.point.y??fx.height(p.x,p.z);
      p.scaleY=.112+(.44+.61*sin(d*1.318+lane*7+i*.34)**2)*lane;
    }
    // Stoke alternating strips instead of filling every strip every step.
    for(const sign of [-1,1]){
      const lane=1+Math.floor(r()*8),p=feet[8+sign*lane];
      const k=lane/8;
      const size=.67+1.38*k+.82*r();
      fx.flames.add({x:p.x,y:p.y+.315*size,z:p.z,vx:f.x*6+right.x*sign*1.34,vy:.54+r()*.64,
        vz:f.z*6+right.z*sign*1.34,size,life:.31+r()*.39,asp:.67+r()*.24,
        up:[right.x*sign*.34+f.x*.29,1,right.z*sign*.34+f.z*.29],env:fade,drag:3.28});
      if(n%2===0){
        const j=4+Math.floor(r()*5);
        front.plumes.push({root:feet[8+j*sign].clone(),sign,phase:r()*6.28,t:w.time,
          life:.28+r()*.19,h:1.35+r()*1.15+.572*j/8,drift:.14+.63*r(),width:.068+r()*.095});
      }
      if(r()<.74)fx.shards.add({x:p.x,y:p.y+.1,z:p.z,vx:f.x*(8+6*r())+right.x*sign*3,
        vy:1.65+5*r(),vz:f.z*(8+6*r())+right.z*sign*3,size:.042+.046*r(),asp:.32,
        life:.3+.42*r(),g:4.39,stretch:1,drag:2});
    }
    if(n%2===0){
      w.within({x:at.x,y:at.y+1,z:at.z},half+.4,p=>{if(Math.random()<.75)w.ignite(p,.75)});
      if(n%6===0)fx.dust(at,1,.77,.86,.89,half,1.24);
    }
    n++;
    g.stage.ink.addLight(tip.copy(at).setY(at.y+1.17),9.7,light,1.64);
    if(d>=24){front.ended=w.time;return false}
    return true;
  });
}

// Emissive strokes use the common triangle batch. No additional pass, and
// the depth test against the ground also clips the curls behind columns.
export function drawFlame(batch,front,now,cap){
  const {ground:pts,f,right,plumes,travel,ended}=front;
  const tail=ended?1-smoothstep(now-ended,.02,.16):1;
  for(let i=1;tail>0&&i<pts.length&&batch.n+12<=cap;i++){
    if(Math.abs(pts[i].y-pts[i-1].y)>.51)continue;
    for(let j=0;j<3;j++){
      for(let a=0;a<=1;a++){
        const p=pts[i-1+a],t=(i-1+a-8)*.125,h=p.scaleY*tail*(1-.66*Math.exp(-travel*.85));
        const thickness=j===0?.105:j===1?.038:.013;
        const band=j===0?h*.5:j===1?h*.19:h*.052;
        const along=(j===2?.31:0)+j*.058+sin(8*t+travel)*.087;
        batch.edge(batch.n+a*2,p.x+f.x*along,p.y+.037+band,p.z+f.z*along,
          -f.x*thickness,band,-f.z*thickness,j===0?red:j===1?orange:yellow,tail*(.97+.25*sin(7*t)));
      }
      batch.n+=4;
    }
  }
  for(let i=plumes.length-1;i>=0;i--){
    const p=plumes[i],age=(now-p.t)/p.life;
    if(age>=1){plumes.splice(i,1);continue}
    if(batch.n+80>cap)continue;
    const progress=smoothstep(age,0,.46),taper=(1-smoothstep(age,.39,1)),spread=.3+progress;
    const lift=age*age*.49,stroke=p.h*(.053+.993*progress)*(.82+.15*cos(p.phase));
    for(let band=0;band<2;band++){
      for(let j=0;j<10;j++){
        for(let k=0;k<2;k++){
          const t=(j+k)*.1,phase=p.phase+t*5.4-age*4.81;
          const bend=(2.16+.94*cos(p.phase))*t+1.27*t*t,curve=sin(bend);
          const along=(1-Math.exp(-age*3))*1.37+t*(.45-age*2.63)+.25*sin(phase)*t-band*.074;
          const lateral=p.sign*(p.drift*spread*curve+(.028+.176*t)*sin(phase*2+.6*t*t)+age*.33);
          const height=stroke*(.92*t+.139*curve+.037*sin(phase*1.5)*t)+lift;
          const x=p.root.x+right.x*lateral+f.x*along,z=p.root.z+right.z*lateral+f.z*along;
          const width=p.width*(.11+sin(PI*(t+.23)/1.23))*(1-t*t)*taper*(band?.36:1)*(.91+.32*sin(phase*3.44));
          const c=band?t>.61?orange:yellow:t>.48+.19*sin(phase*1.7)?red:orange;
          const tint=Math.max(.06,1.18-.78*age-.31*t);
          batch.edge(batch.n+2*k,x,p.root.y+height+.025,z,right.x*width,-width*p.sign*cos(bend)*.51,right.z*width,
            age>.92&&!band?ash:c,tint);
        }
        batch.n+=4;
      }
    }
  }
  return !ended||plumes.length>0||tail>0;
}
