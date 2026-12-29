import * as THREE from 'three/webgpu';
import {screenUV,positionView,perspectiveDepthToViewZ,cameraViewMatrix} from 'three/tsl';
import { Fn, storage, instancedBufferAttribute, uint, float, vec2, vec3, vec4, mix, normalize, cross, dot, texture, uv, positionGeometry, cameraPosition, varying, step, smoothstep, floor, fract, sin, cos, abs, mrt, uniform, positionWorld, length, max, min, select, Discard, attribute, hash, clamp } from 'three/tsl';
import {Boughs} from './boughs.js';
import {breeze} from './wind.js';
import { RAPIER, F_GROUND } from './world.js';

const quad = () => { const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(1, 1); g.index = p.index; g.attributes.position = p.attributes.position; g.attributes.uv = p.attributes.uv; g.attributes.normal = p.attributes.normal; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); return g; };

// Ink leaves pinned to breakable pieces: they swing, fall and are cut with them.
export class Leaves {
  constructor(stage, world, max = 9000) {
    this.boughs=new Boughs(stage,world);this.w = world; this.max = max; const { ink } = stage, { tex, u } = ink;
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.B = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.U = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); const wear=storage(world.fatigue,'vec4',world.fatigue.count).toReadOnly(); const a = instancedBufferAttribute(this.A), b = instancedBufferAttribute(this.B), upL = instancedBufferAttribute(this.U), xf = storage(world.xf, 'vec4', world.xf.count).toReadOnly();
    const g = quad(); g.instanceCount = 0; this.geo = g;
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
    const i = uint(a.x.add(0.5)).mul(4), q = normalize(xf.element(i.add(3))), p = mix(xf.element(i).xyz, xf.element(i.add(2)).xyz, u.alpha);
    const rot = (v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2));
    const root=rot(a.yzw).add(p).toVar();
    const arc=sin(root.x.mul(.49).add(root.z.mul(.21)).sub(u.time.mul(1.91))).mul(.76).add(sin(root.z.mul(.72).add(u.time.mul(3.03))).mul(.24));
    const gust=u.gale.w.mul(smoothstep(13,1,length(root.xz.sub(u.gale.xz))));
    const bend=clamp(root.y,.06,14).mul(.036).mul(arc.add(gust)).mul(upL.w);
    const c=root.add(vec3(bend,0,bend.mul(.3)));
    const sway=breeze(u,root).mul(.108).add(arc.mul(upL.w.mul(.133).add(.049)).add(gust.mul(.32)).add(sin(u.time.mul(3.6).add(a.y.mul(6.8))).mul(.034)));
    const Y0 = normalize(rot(upL.xyz)), V = normalize(cameraPosition.sub(c)), X0 = normalize(cross(Y0, V)), Y = normalize(Y0.add(X0.mul(sway.add(b.z)))), X = normalize(cross(Y, V));
    const leafSize=b.x.mul(floor(wear.element(uint(a.x.add(.5))).x.add(.0001)).div(63).oneMinus());
    const flip = select(b.w.greaterThan(0.5), float(-1), float(1)), off = vec2(positionGeometry.x.mul(flip), positionGeometry.y);
    m.positionNode = select(a.x.lessThan(0.5), vec3(0, -9999, 0), c.add(X.mul(off.x).mul(leafSize)).add(Y.mul(off.y).mul(leafSize)));
    const k = varying(b.y), t = varying(b.w), cell = vec2(k.mod(2).floor(), float(1).sub(k.div(2).floor()));
    const al = texture(tex.foliage, uv().mul(0.94).add(0.03).add(cell).mul(0.5)).r;
    this.dark = uniform(new THREE.Color('#0d0a1a')); this.light = uniform(new THREE.Color('#5a1f40')); this.tip=uniform(new THREE.Color('#fff')); this.tipK=uniform(0);
    m.colorNode = Fn(() => {
      Discard(al.lessThan(0.36)); const br = texture(tex.inkB, uv().mul(0.7).add(t.mul(7))).r, P = positionWorld, d = length(cameraPosition.sub(P));
      const lay=br.mul(0.55).add(uv().y.mul(0.35)).add(t.mul(0.28));
      const under=mix(this.dark, this.light, smoothstep(.66,.72,lay));
      const base=mix(under,this.tip,smoothstep(.93,.985,lay).mul(this.tipK));
      const f=smoothstep(u.hazeA.mul(.79),u.hazeB,d).mul(5);
      return mix(base,u.haze,mix(f,floor(f),.327).mul(.193));
    })();
    m.mrtNode = mrt({ normal: vec4(0.5, 0.5, 1, 0) });
    m.maskShadowNode=al.greaterThanEqual(.36);
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.castShadow = true; stage.scene.add(this.mesh);
    this.map = new Map(); this.n = 0;this.free=[];
  }
  clear() { this.boughs.clear();this.map.clear(); this.n = 0;this.free.length=0; this.geo.instanceCount = 0; }
  set(list) { this.clear(); this.append(list); }
  append(list) {
    const A = this.A.array, B = this.B.array;
    for (const l of list) {
      if(typeof l.kind==='string'){this.boughs.add(l);continue}
      if (this.n >= this.max && !this.free.length || !l.piece || l.piece.dead) continue; const i = this.free.pop()??this.n++, p = l.piece;
      const c = [l.local[0], l.local[1], l.local[2]]; A.set([p.slot, ...c], i * 4); const up = l.up ? new THREE.Vector3(...l.up) : new THREE.Vector3(0, 1, 0).applyQuaternion(p.quat.clone().invert()); this.U.array.set([up.x, up.y, up.z, p.mat.id===7?1:0], i * 4); B.set([l.size, l.kind, l.rot, l.tint], i * 4);
      let m = this.map.get(p); if (!m) this.map.set(p, (m = [])); m.push(i);
    }
    this.geo.instanceCount = this.n; this.A.needsUpdate = this.B.needsUpdate = this.U.needsUpdate = true;
  }
  // called when a piece breaks into parts
  split(p, kids, lost) {
    this.boughs.split(p,kids);
    const l = this.map.get(p); if (!l) return; this.map.delete(p); const A = this.A.array;
    for (const i of l) {
      let best = null, bd = 1e9; for (const k of kids) { const d = Math.hypot(A[i * 4 + 1] - k.lc.x, A[i * 4 + 2] - k.lc.y, A[i * 4 + 3] - k.lc.z) - k.r * 0.7; if (d < bd) { bd = d; best = k; } }
      if (!best || bd > 2.2) { lost?.(p, i); A[i * 4] = 0;this.free.push(i);continue; }
      A[i * 4] = best.slot; A[i * 4 + 1] -= best.lc.x; A[i * 4 + 2] -= best.lc.y; A[i * 4 + 3] -= best.lc.z; let m = this.map.get(best); if (!m) this.map.set(best, (m = [])); m.push(i);
    }
    this.A.needsUpdate = true;
  }
}

// Terrain with painted cracks, plus its collider
export function makeGround(stage, world, def) {
  const { ink } = stage, { tex, u } = ink, S = 340, N = def.id==='obsidian'?292:150, g = new THREE.PlaneGeometry(S, S, N, N); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, def.height(p.getX(i), p.getZ(i))); g.computeVertexNormals();
  const G = def.ground, m = ink.meshMaterial({ mid: G.mid, lit: G.lit, tex: G.tex, scale: G.scale, line: G.line, triplanar: true, gloss: 0, wet: (c, N) => Fn(() => {
    const P = positionWorld, o = c.toVar(), n = texture(tex.inkB, P.xz.mul(0.018)).g, b = texture(tex.inkB, P.xz.mul(0.11)).b;
    if(G.crack){
      const grain=P.xz.mul(.127).add(vec2(b,n).mul(.0161));
      const fault=texture(tex.fault,grain).rgb,drift=texture(tex.fault,P.zx.mul(.042)).rgb;
      const vein=fault.r.sub(fault.g).add(drift.r.sub(drift.g).mul(.33));
      const pulse=sin(u.time.mul(1.19).add(n.mul(7.87))).mul(.213).add(.89);
      const heated=smoothstep(22,1,length(P.xz.sub(u.magma.xz))).mul(u.magma.w);
      const tune=mix(.76,1.19,b).add(heated.mul(.362));
      const fissure=smoothstep(.057,.251,vein.mul(pulse.add(heated.mul(1.7))));
      const stone=o.mul(.644).add(fault.gbb.mul(vec3(.761,.716,.884))).mul(tune);
      const scar=mix(vec3(.973,.022,.001),vec3(2.273,.584,.116),heated);
      o.assign(mix(stone,scar,fissure.mul(smoothstep(94,13,length(P.sub(cameraPosition))))));
    }
    if (G.patch) { const pc = uniform(new THREE.Color(G.patch)); o.assign(mix(o, pc, smoothstep(0.6, 0.62, n.add(b.sub(0.5).mul(0.2))).mul(float(G.patchAmt ?? 0.8)))); }
    if (G.rake) { const rake=length(P.xz.sub(vec2(G.rake[0],G.rake[1]))).mul(13.77).add(n.mul(4.7)).add(b.mul(.28));const w=sin(rake); o.assign(mix(o, u.shade, smoothstep(0.67, 0.963, w).mul(.39).mul(smoothstep(70, 25, length(cameraPosition.sub(P)))))); }
    return o;
  })() });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true;mesh.renderOrder=-2; mesh.name = 'ground'; stage.scene.add(mesh);
  const idx = g.index.array, verts = new Float32Array(p.array), body = world.phys.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  world.phys.createCollider(RAPIER.ColliderDesc.trimesh(verts, new Uint32Array(idx)).setFriction(0.9).setCollisionGroups(F_GROUND), body);
  world.phys.createCollider(RAPIER.ColliderDesc.cuboid(200, 2, 200).setTranslation(0, -8, 0).setCollisionGroups(F_GROUND), body);
  // Solid beds under raised paving. A lost slab leaves a shallow tray, not a pit.
  for(const [x0,z0,x1,z1,top] of def.beds||[]){
    const w=x1-x0,d=z1-z0,h=top+1.4,b=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);
    b.position.set((x0+x1)/2,top-h/2,(z0+z1)/2);mesh.add(b);
    world.phys.createCollider(RAPIER.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(b.position.x,b.position.y,b.position.z).setFriction(.9).setCollisionGroups(F_GROUND),body);
  }
  return mesh;
}
export const groundAt=def=>def.beds?(x,z)=>{let y=def.height(x,z);for(const [a,b,c,d,t] of def.beds)if(x>a&&x<c&&z>b&&z<d)y=Math.max(y,t);return y}:def.height;

// Low drifting air. Sheets of mist lie between the viewer and the distance and
// part around anything solid, so depth reads before outlines do.
export function makeVeils(stage,{n=40,near=12,far=46,at=[0,0],y=[.3,5],size=[24,3.1],tint=null,tint2=null,alpha=.24,speed=1,seed=3148}={}) {
  const {ink}=stage,{tex,u}=ink;let s0=seed;const rng=()=>((s0=Math.imul(s0,1664525)+1013904223>>>0)/4294967296);
  const m=new THREE.MeshBasicNodeMaterial({side:THREE.DoubleSide,transparent:true,depthTest:false,depthWrite:false});
  const g=quad(),seeds=[];
  for(let i=0;i<n;i++){const a=i*2.3999,r=near+rng()*(far-near);seeds.push(at[0]+Math.cos(a)*r,rng()**2*(y[1]-y[0])+y[0],at[1]+Math.sin(a)*r,rng()*.7+.46)}
  g.instanceCount=n;
  const s=instancedBufferAttribute(new THREE.InstancedBufferAttribute(new Float32Array(seeds),4));
  const x=vec3(cameraViewMatrix[0].x,0,cameraViewMatrix[2].x),A=tint?uniform(new THREE.Color(tint)):u.haze,B=tint2?uniform(new THREE.Color(tint2)):u.bone;
  m.positionNode=s.xyz.add(x.mul(positionGeometry.x.mul(s.w).mul(size[0]))).add(vec3(sin(u.time.mul(.151*speed).add(s.z)).mul(5.287),positionGeometry.y.mul(size[1]).mul(s.w),0));
  const al=varying(s.w),z=perspectiveDepthToViewZ(stage.scenePass.getTextureNode('depth').sample(screenUV).r,stage.uNear,stage.uFar).negate();
  m.colorNode=Fn(()=>{
    const p=uv(),xz=positionWorld.xz,t=u.time.mul(speed),v=positionView.z.negate();
    const feather=texture(tex.inkB,xz.mul(.029).add(vec2(t.mul(-.009),p.y.mul(.381)))).r;
    const N=texture(tex.inkB,p.mul(vec2(1.55,.374)).sub(t.mul(.005))).g;
    const fall=smoothstep(.51,.12,abs(p.x.sub(.5))).mul(smoothstep(.496,.014,abs(p.y.sub(.5))));
    const fade=smoothstep(.09,2.4,z.sub(v)).mul(smoothstep(4.05,17,v)).mul(smoothstep(far*2.1,far*1.05,v));
    const cloud=smoothstep(.16,.374,feather.mul(.51).add(N.mul(.25)));
    return vec4(mix(A,B,N.mul(.615)),cloud.mul(fade).mul(fall).mul(alpha).mul(al));
  })();
  m.forceSinglePass=true;
  const o=new THREE.Mesh(g,m);o.frustumCulled=false;o.renderOrder=-4;stage.atmosphere.add(o);return o;
}

// Woods on the hills beyond the walls: painted crowns in three depths of haze.
export function makeWoods(stage,def,{n=700,inner=52,outer=132,size=[5,11],dark='#1d0f22',warm='#6d2434',cell=[0,0],seed=77,skip=null}={}) {
  const {ink}=stage,{tex,u}=ink;let s0=seed;const rng=()=>((s0=Math.imul(s0,1664525)+1013904223>>>0)/4294967296);
  const A=[],B=[];
  for(let i=0;i<n*4&&A.length<n*12;i++){
    const a=rng()*6.283,r=inner+Math.pow(rng(),.8)*(outer-inner),x=Math.cos(a)*r,z=Math.sin(a)*r;
    if(Math.sin(x*.052+1.3)+Math.cos(z*.061-.7)+rng()*.9<-.15||skip?.(x,z))continue;
    const h=(size[0]+rng()*(size[1]-size[0]))*(.72+.5*(r-inner)/(outer-inner)),y=def.height(x,z),t=rng();
    // Three overlapping crowns, wide low and narrow high.
    for(let k=0;k<3;k++){A.push(x+(rng()-.5)*h*.12,y+h*(.3+k*.25),z+(rng()-.5)*h*.12,h*(.86-k*.2));B.push(rng(),t,k/2,rng())}
  }
  const g=quad();g.instanceCount=A.length/4;
  const a=instancedBufferAttribute(new THREE.InstancedBufferAttribute(new Float32Array(A),4)),b=instancedBufferAttribute(new THREE.InstancedBufferAttribute(new Float32Array(B),4));
  const m=new THREE.MeshBasicNodeMaterial({side:THREE.DoubleSide});
  const V=normalize(vec3(cameraPosition.x.sub(a.x),0,cameraPosition.z.sub(a.z))),X=vec3(V.z,0,V.x.negate()),flip=select(b.x.greaterThan(.5),float(-1),float(1));
  const sway=sin(u.time.mul(.8).add(a.x.mul(.1)).add(b.z.mul(2))).mul(.012);
  m.positionNode=a.xyz.add(X.mul(positionGeometry.x.mul(flip).mul(a.w).add(sway.mul(a.w)))).add(vec3(0,positionGeometry.y.mul(a.w).mul(.86),0));
  const al=texture(tex.foliage,uv().mul(.94).add(.03).add(vec2(cell[0],cell[1])).mul(.5)).r,tone=varying(b.y),high=varying(b.z),D=uniform(new THREE.Color(dark)),W=uniform(new THREE.Color(warm));
  m.colorNode=Fn(()=>{
    Discard(al.lessThan(.3));
    const d=length(cameraPosition.sub(positionWorld)),br=texture(tex.inkB,uv().mul(.8).add(tone)).r;
    const c=mix(D,W,smoothstep(.55,.75,br.mul(.45).add(uv().y.mul(.36)).add(high.mul(.24)).add(tone.mul(.16)).sub(.12)));
    const f=smoothstep(.0,1,d.sub(31).div(123)),tier=floor(f.mul(4)).div(4);
    return mix(c,u.haze,mix(tier,f,.54).mul(.946).add(.031));
  })();
  m.mrtNode=mrt({normal:vec4(.5,.5,1,0)});
  const o=new THREE.Mesh(g,m);o.frustumCulled=false;stage.scene.add(o);return o;
}

// brushed grass tufts
export function makeGrass(stage, def, rand, blocked) {
  const { ink } = stage, { tex, u } = ink, G = def.grass; if (!G) return null;
  const A = new Float32Array(G.n * 4), B = new Float32Array(G.n * 2); let n = 0;
  for (let t = 0; n < G.n && t < G.n * 12; t++) {
    const a = rand() * 6.28, r = G.inner + Math.pow(rand(), 0.75) * 62, x = Math.cos(a) * r, z = Math.sin(a) * r; const dens = Math.sin(x * 0.21 + 1.3) * Math.cos(z * 0.17) + Math.sin(x * 0.07 - z * 0.09);
    if (dens < -0.1 + rand() * 0.7 || blocked(x, z)) continue; const s = G.size[0] + rand() * (G.size[1] - G.size[0]); A.set([x, def.height(x, z) - 0.05, z, s], n * 4); B.set([rand(), rand()], n * 2); n++;
  }
  const g = quad(); g.instanceCount = n; const a = instancedBufferAttribute(new THREE.InstancedBufferAttribute(A, 4)), b = instancedBufferAttribute(new THREE.InstancedBufferAttribute(B, 2));
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); const push = uniform(new THREE.Vector4(0, 0, 0, 0)); m.userData.push = push;
  const V = normalize(vec3(cameraPosition.x.sub(a.x), 0, cameraPosition.z.sub(a.z))), X = vec3(V.z, 0, V.x.negate()), y = positionGeometry.y.add(0.5), w = sin(u.time.mul(1.7).add(a.x.mul(0.35)).add(a.z.mul(0.2))).mul(0.12).mul(y.mul(y));
  const d = a.xyz.sub(push.xyz), L = max(length(d), 0.05), pk = smoothstep(push.w, 0, L).mul(0.8).mul(y);
  const flip = select(b.x.greaterThan(0.5), float(-1), float(1)), nr = smoothstep(1.4, 4.2, length(cameraPosition.sub(a.xyz)));
  m.positionNode = a.xyz.add(X.mul(positionGeometry.x.mul(flip).mul(a.w).mul(nr).add(w.mul(a.w)))).add(vec3(0, 1, 0).mul(y.mul(a.w).mul(nr).mul(float(1).sub(pk.mul(0.6))))).add(d.div(L).mul(pk).mul(a.w));
  const al = texture(tex.foliage, uv().mul(0.94).add(0.03).add(vec2(1, 0)).mul(0.5)).r, tn = varying(b.y), T = G.tint.map((c) => uniform(new THREE.Color(c)));
  m.colorNode = Fn(() => { Discard(al.lessThan(0.34)); const P = positionWorld, dd = length(cameraPosition.sub(P)), br = texture(tex.inkB, uv().add(tn)).r; const c = mix(T[0], mix(T[1], T[2], step(0.8, uv().y)), step(1.02, uv().y.add(br.mul(0.35)).add(tn.mul(0.25)))); return mix(c, u.haze, floor(smoothstep(u.hazeA, u.hazeB, dd).mul(5)).div(5)); })();
  m.mrtNode = mrt({ normal: vec4(0.5, 0.5, 1, 0) });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; stage.scene.add(mesh); return mesh;
}

// paper flecks hanging in the air, everywhere the camera goes
export function makeFlecks(stage, count = 900) {
  const { ink } = stage, { u } = ink, S = new Float32Array(count * 4); for (let i = 0; i < count * 4; i++) S[i] = Math.random();
  const g = quad(); g.instanceCount = count; const a = instancedBufferAttribute(new THREE.InstancedBufferAttribute(S, 4)), m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  const box = vec3(46, 22, 46), t = uniform(0), C = uniform(new THREE.Color('#f3e6d0')), C2 = uniform(new THREE.Color('#ff6b2c')), ember=uniform(0), wind = uniform(new THREE.Vector3(0.9, -0.55, 0.3));
  const base = a.xyz.mul(box).add(wind.mul(t).mul(a.w.mul(0.8).add(0.5))).add(vec3(sin(t.mul(0.9).add(a.w.mul(40))), sin(t.mul(1.3).add(a.x.mul(30))).mul(0.4), cos(t.mul(0.8).add(a.y.mul(50)))).mul(0.5));
  const rel = base.sub(cameraPosition).add(box.mul(0.5)), pos = rel.sub(floor(rel.div(box)).mul(box)).sub(box.mul(0.5)).add(cameraPosition);
  const an = t.mul(a.w.mul(3).add(1)).add(a.x.mul(20)), X = vec3(cos(an), sin(an.mul(0.7)).mul(0.5), sin(an)), Y = normalize(cross(X, vec3(0.3, 0.8, 0.5))), s = a.w.mul(0.062).add(0.026);
  const nr = smoothstep(0.8, 5, length(pos.sub(cameraPosition))); m.positionNode = pos.add(X.mul(positionGeometry.x).mul(s).mul(nr).mul(1.7)).add(Y.mul(positionGeometry.y).mul(s).mul(nr));
  // Leaves, scraps or ash, never a bare square.
  const share=varying(a.y),kind=varying(a.w);
  m.colorNode = Fn(()=>{const q=uv().sub(.5).mul(2),rib=q.x.abs().sub(q.y.mul(q.y).oneMinus().mul(.62).mul(q.y.mul(.35).add(1)));Discard(rib.greaterThan(0));return mix(C, C2.mul(ember.mul(1.6).add(1)), step(0.8, share)).mul(mix(.72,1.05,step(0,q.x)));})(); m.mrtNode = mrt({ normal: vec4(0.5, 0.5, 1, 0) });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.userData = { t, C, C2, wind, ember }; stage.scene.add(mesh); return mesh;
}
