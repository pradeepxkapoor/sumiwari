import { Vector3, Quaternion, MathUtils } from 'three/webgpu';
const V = Vector3, Q = Quaternion, clamp = MathUtils.clamp;
const pi=Math.PI, up = new V(0,1,0), hx = new V(1,0,0);
const vertex = (v,t) => ({x:v.x,y:v.y,z:v.z,t});

// Clip both triangles of a moving edge against each convex solid. Time is an
// extra interpolant. The first surviving point is the first contact on this cell.
// The same routine tests the hammer's striking face, padded by its bevel.
function clip(tri, shell, radius, best) {
  let src = tri;
  for (const {n,p} of shell.f) {
    const [nx,ny,nz] = n, d = nx*p[0]+ny*p[1]+nz*p[2]+radius;
    let prev = src[src.length-1], a = prev.x*nx+prev.y*ny+prev.z*nz-d;
    const out = [];
    for (const v of src) {
      const b = v.x*nx+v.y*ny+v.z*nz-d;
      if ((a>0)!==(b>0)) {
        const u = a/(a-b);
        out.push({x:prev.x+(v.x-prev.x)*u,y:prev.y+(v.y-prev.y)*u,z:prev.z+(v.z-prev.z)*u,t:prev.t+(v.t-prev.t)*u});
      }
      if (b<=0) out.push(v);
      prev=v; a=b;
    }
    if (!out.length) return best;
    src=out;
  }
  for(const v of src) if (!best || v.t<best.t) best=v;
  return best;
}
function test(piece, span, radius) {
  const origin = piece.worldPos(new V()), rot = piece.worldQuat(new Q()).invert();
  const local = v=>v.clone().sub(origin).applyQuaternion(rot);
  let best = null;
  for(const s of span) {
    const a=vertex(local(s.a),0), b=vertex(local(s.b),0), c=vertex(local(s.c),1), d=vertex(local(s.d),1);
    for(const shell of piece.shells) {
      best=clip([a,b,c],shell,radius,best);
      best=clip([b,d,c],shell,radius,best);
    }
    if(best){
      const p = new V(best.x,best.y,best.z).applyQuaternion(rot.invert()).add(origin);
      const edge=s.b.clone().sub(s.a), v=clamp(p.clone().sub(s.a).dot(edge)/Math.max(.00001,edge.lengthSq()),0,1);
      const dir = s.c.clone().lerp(s.d,v).sub(new V().lerpVectors(s.a,s.b,v)).normalize();
      const n=new V().crossVectors(dir,edge).normalize();
      if (n.lengthSq()<.1) n.copy(up); else if (n.y<0) n.negate();
      return { piece, p, dir, n, time:s.i+best.t };
    }
  }
  return null;
}

const windows={
  k_down:[.107,.248], k_up:[.128,.288], k_side:[.105,.246],
  g_sweep:[.291,.565], g_back:[.25,.529], g_whirl:[.182,.77],
  h_slam:[.452,.75], h_leap:[.518,.96]
};
export function activeEdge(mv){const w=windows[mv?.name];return w && mv.t>=w[0] && mv.t<w[1];}

export class Contact {
  constructor(hero) {this.h=hero;this.trace=[];this.last=null;}
  reset(){this.last=null;this.trace.length=0;}
  sample(mv,wp,at,rot,ground){
    const now={at:at.clone(),rot:rot.clone(),t:mv?.t||0,mv}, last=this.last;
    this.last=now;
    const range=windows[mv?.name];
    if(!range || !last || last.mv!==mv || now.t<=last.t || now.t<range[0]) return;
    if(last.t>=range[1]){
      if(!mv.followed){mv.followed=true;this.h.form.response(mv.hit?'connect':'whiff',mv.hit?.64:1);}
      return;
    }
    const h=this.h,g=h.g,w=g.world,hammer=mv.name[0]==='h',heavy=mv.name[0]==='g';
    if(hammer&&mv.impacted)return;
    const ra=hammer?.132:heavy?.052:.016, u0=clamp((range[0]-last.t)/(now.t-last.t),0,1),u1=clamp((range[1]-last.t)/(now.t-last.t),0,1);
    const steps=Math.max(1,Math.ceil(last.rot.angleTo(rot)*(u1-u0)/.097));
    const spans=[],center = at.clone().lerp(last.at,.5);
    let a,b;
    for (let i=0;i<=steps;i++) {
      const u=u0+(u1-u0)*i/steps, q=last.rot.clone().slerp(rot,u), point=last.at.clone().lerp(at,u);
      const c=(hammer?new V(0,wp.head-.086,-.243):new V(0,wp.baseL,0)).applyQuaternion(q).add(point);
      const d=(hammer?new V(0,wp.head+.084,.238):new V(0,wp.tip,wp.bevel||0)).applyQuaternion(q).add(point);
      if(i)spans.push({a,b,c,d,i:i-1}); a=c;b=d;
    }
    const all=[];
    w.within(center,wp.tip+.33+last.at.distanceTo(at)/2,p=>{
      if(p.dead||p.stroke===mv.serial)return;
      const hit=test(p,spans,ra);
      if(hit)all.push(hit);
    });
    if(!hammer&&g.powers.cleave)g.powers.cleave(spans);
    if(hammer&&ground&&ground.distance<.044&&now.t>.537&&(!mv.m.leap||h.vel.y<=0)){
      all.push({p:ground.point.clone(),piece:ground.piece,dir:new V(0,-1,0),n:up,time:steps});
    }
    if(!all.length)return;
    all.sort((a,b)=>a.time-b.time);
    let first, broke=0, resist=0;
    for(const hit of all){
      const {piece,p,dir,n}=hit;
      if(piece?.dead)continue;
      if(!first)first=hit;
      if(hammer){
        mv.impacted=true;
        g.powers.quake(p,mv.m.leap?1.5:1,dir);
        break;
      }
      if(!piece || !dir.lengthSq())continue;
      piece.stroke=mv.serial;
      const mat=piece.mat, metal=mat.conduct, solid=mat.tough>6, wood=mat.burn>.5;
      const energy=clamp((heavy?16:8.15)/(mat.tough*(w.strength||1)+.001),.13,2);
      let kids=null;
      if (energy>=.92 && !(piece.ground&&mat.name==='paving'&&!heavy)) {
        const slide=dir.clone().multiplyScalar(heavy?2.42:.86);
        w.slide=slide;w.slideT=w.time+.34;
        kids=w.cut(piece,n,n.dot(p),heavy?1.34:.49,slide);
      }
      if (kids) {
        broke++;
        for(const k of kids) {k.stroke=mv.serial;if(heavy&&k.body)w._kick(k,dir,3.6/Math.sqrt(1+k.body.mass));}
      } else if(heavy && !metal && solid && piece.vol>.012) {
        kids=w.breakPiece(piece,p,.63,1.42,dir,.63);
        for(const k of kids)k.stroke=mv.serial;
        if(kids.length>1)broke++;
      } else if(piece.body)w._kick(piece,dir,(heavy?8:3)/Math.sqrt(1+piece.body.mass));
      else {w.scar(piece,p,dir,heavy?.49:.21);}
      if(kids||metal)g.fx.embers(p,metal?12:5,wood?4:8,0,.064,.31,dir);
      if(!metal)g.fx.chips(p,wood?6:3,heavy?1.2:.65,mat.id,.19);
      resist=Math.max(resist,clamp(1.16-energy*.42,.12,.92));
      if(metal&&!piece.body) {mv.stopped=mv.t;break;}
    }
    if(!first)return;
    const p=first.p;
    this.trace.push({swing:mv.name,time:mv.t,at:p.toArray(),material:first.piece?.mat.name||'ground',broke});
    if(this.trace.length>80)this.trace.shift();
    if(!mv.hit){
      const side=(first.dir?.dot(g.cam.right())||0)<0?-1:1;
      h.pose.impact(hammer?1.13:heavy?.62+resist*.59:.275+resist*.483,side);
      mv.hit=true;h.halo.target=1;h.halo.vs+=hammer?14:heavy?12:7;
      if(!hammer){
        h.form.response('connect',heavy?.76:.42);
        mv.drag=(heavy?.055:.021)+.064*resist;
        g.impact({stop:(heavy?.047:.024)+.025*resist, at:p,shake:heavy?.26:.12,kick:heavy?-1.7:-.68,split:heavy?.003:0});
        if(broke)g.audio?.play(heavy?'check':'cut',p,heavy?.96:.78);
        g.audio?.hit(first.piece?.mat.snd||'stone',p,heavy?.74:.39,heavy?1.1:.83);
        g.fx.splat(p,heavy?.63:.33,broke?1:0,.144);
      }
    }
  }
}

