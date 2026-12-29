import * as THREE from 'three/webgpu';
import { Fn, instancedBufferAttribute, float, vec2, vec3, vec4, mix, normalize, cross, dot, texture, uv, positionGeometry, normalGeometry, cameraPosition, varying, step, smoothstep, floor, fract, sin, cos, abs, mrt, uniform, positionWorld, length, max, min, select, Discard, attribute, clamp, atan, mod, uniformArray, int, cameraViewMatrix, transformNormalToView, pow, time } from 'three/tsl';
import { MATS } from './materials.js';
import {screenUV,positionView,perspectiveDepthToViewZ} from 'three/tsl';

const V3 = THREE.Vector3, C = (h) => new THREE.Color(h);
const quad = () => { const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(1, 1); g.index = p.index; for (const k of ['position', 'uv', 'normal']) g.setAttribute(k, p.attributes[k]); g.boundingSphere = new THREE.Sphere(new V3(), 1e6); return g; };
const noN = mrt({ normal: vec4(0.5, 0.5, 1, 0) });
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const tmp = new V3(), tq = new THREE.Quaternion(), tq2 = new THREE.Quaternion();

import {prepareOrbits,newHorizon} from './orbits.js';

// Light adds to the page and never covers it.
function addLight(m){m.transparent=true;m.depthWrite=false;m.blending=THREE.CustomBlending;m.blendEquation=THREE.AddEquation;m.blendSrc=m.blendDst=THREE.OneFactor;m.blendSrcAlpha=THREE.ZeroFactor;m.blendDstAlpha=THREE.OneFactor;return m}

// Flat drawn cards that always face the page
class Cards {
  constructor(stage, cap, make, depthWrite = true, soft=false, flecks=false, light=false) {
    this.stage=stage;this.soft=soft;this.once=[];
    this.max = cap; this.p = []; const g = quad(); g.instanceCount = 0; this.g = g;
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.B = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.D = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    for (const x of [this.A, this.B, this.D]) x.setUsage(THREE.DynamicDrawUsage);
    const a = instancedBufferAttribute(this.A), b = instancedBufferAttribute(this.B), d = instancedBufferAttribute(this.D);
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, depthWrite });
    // a: pos size, b: rot age seed kind, d: velocity stretch dir xyz, aspect
    const N = normalize(cameraPosition.sub(a.xyz)), sd = d.xyz, sl = length(sd), camUp = vec3(cameraViewMatrix[0].y, cameraViewMatrix[1].y, cameraViewMatrix[2].y);
    const up0 = select(sl.greaterThan(0.001), sd.div(max(sl, 0.001)), camUp), X0 = normalize(cross(up0, N)), Y0 = normalize(cross(N, X0));
    const cs = cos(b.x), sn = sin(b.x), X = X0.mul(cs).add(Y0.mul(sn)), Y = Y0.mul(cs).sub(X0.mul(sn));
    // Ink from a dash and floating sparks can pass the shoulder. Fold
    // small cards away before they reach the lens and fill the picture.
    const near=length(cameraPosition.sub(a.xyz));
    const scale=flecks?min(a.w,near.mul(.261)).mul(smoothstep(.438,1.264,near)):a.w;
    m.positionNode = a.xyz.add(X.mul(positionGeometry.x.mul(scale).mul(d.w))).add(Y.mul(positionGeometry.y.mul(scale)));
    const color=make({ age:varying(b.y),seed:varying(b.z),kind:varying(b.w),uv:uv() });
    if(soft) {
      m.transparent=true;m.forceSinglePass=true;m.depthTest=false;
      if(light)addLight(m);
      const z=perspectiveDepthToViewZ(stage.scenePass.getTextureNode('depth').sample(screenUV).r,stage.uNear,stage.uFar).negate();
      const size=varying(a.w);
      m.colorNode=Fn(()=>{
        const depth=positionView.z.negate(),gap=z.sub(depth);
        const fade=(light?smoothstep(size.mul(-.42),size.mul(.16),gap):smoothstep(-.01,size.mul(.27).add(.016),gap)).mul(smoothstep(.55,2.09,depth));
        const rgba=color.toVar();
        return light?vec4(rgba.rgb.mul(rgba.a).mul(fade),0):vec4(rgba.rgb,rgba.a.mul(fade));
      })();
    }else{m.colorNode=color;m.mrtNode=noN;}
    this.m=m;this.mesh=new THREE.Mesh(g,m);this.mesh.frustumCulled=false;
    (soft?stage.atmosphere:stage.scene).add(this.mesh);
  }
  add(o) { if (this.p.length >= this.max) this.p.splice(0, 1); const p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1, grow: 0, life: 1, t: 0, rot: 0, vr: 0, seed: Math.random(), kind: 0, drag: 1, g: 0, asp: 1, stretch: 0, up: null, fol: null, ...o }; this.p.push(p); return p; }
  update(dt, field) {
    const A = this.A.array, B = this.B.array, D = this.D.array; let n = 0; const keep = [];
    if(this.soft){
      const c=this.stage.camera.position;
      for(const p of this.p)p.r2=(p.x-c.x)**2+(p.y-c.y)**2+(p.z-c.z)**2;
      this.p.sort((a,b)=>b.r2-a.r2);
    }
    for (const p of this.p) {
      p.t += dt; if (p.t >= p.life || (p.dead && p.dead())) continue; keep.push(p);
      if (p.t < 0) continue;
      const k = Math.exp(-p.drag * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt; if (field) field(p, dt);
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt; p.size += p.grow * dt; p.grow *= Math.exp(-2.2 * dt);
      if (p.fol) p.fol(p);
      const i = n * 4; A[i] = p.x; A[i + 1] = p.y; A[i + 2] = p.z; A[i + 3] = p.size * (p.env ? p.env(p.t / p.life) : 1); B[i] = p.rot; B[i + 1] = p.t / p.life; B[i + 2] = p.seed; B[i + 3] = p.kind;
      if (p.up) { D[i] = p.up[0]; D[i + 1] = p.up[1]; D[i + 2] = p.up[2]; } else if (p.stretch) { D[i] = p.vx; D[i + 1] = p.vy; D[i + 2] = p.vz; } else D[i] = D[i + 1] = D[i + 2] = 0; D[i + 3] = p.asp; n++;
    }
    // Steady light sources are redrawn each frame and own no particle.
    for(const o of this.once){if(n>=this.max)break;const i=n++*4;A.set([o.x,o.y,o.z,o.size],i);B.set([0,1-(o.k??1),o.seed??.5,o.kind??0],i);D.set([0,0,0,o.asp??1],i)}
    this.once.length=0;
    this.p = keep; this.g.instanceCount = n; if (n) for (const x of [this.A, this.B, this.D]) { x.addUpdateRange(0, n * 4); x.needsUpdate = true; }
  }
}

export class FX {
  constructor(stage, world) {
    this.s = stage; this.w = world; const { ink } = stage, { tex, u } = ink; this.live = []; this.temp = new Set();
    this.pal = { dustA: uniform(C('#ff8a4a')), dustB: uniform(C('#ffc08a')), dustC: uniform(C('#a8385a')), smokeA: uniform(C('#2b1630')), smokeB: uniform(C('#5a2a52')), smokeC: uniform(C('#0d0a1a')), fA: uniform(C('#e0263c')), fB: uniform(C('#ff7a1f')), fC: uniform(C('#fff0cc')), slash: uniform(C('#ff2e4a')), bolt: uniform(C('#fff6e0')), bolt2: uniform(C('#6b4bb8')) };
    const P = this.pal, haze = (c) => { const d = length(cameraPosition.sub(positionWorld)); return mix(c, u.haze, floor(smoothstep(u.hazeA, u.hazeB, d).mul(5)).div(5).mul(0.9)); };
    const at = (t, cell, n, q) => texture(t, q.mul(0.96).add(0.02).add(vec2(mod(cell, n), float(n - 1).sub(floor(cell.div(n))))).div(n)).r;

    this.puffs = new Cards(stage, 372, ({ age, seed, kind, uv: q }) => Fn(() => {
      const u0=vec2(select(fract(seed.mul(7)).greaterThan(.5),q.x,float(1).sub(q.x)),q.y);
      const er=texture(tex.inkB,u0.mul(.61).add(vec2(seed.mul(5).add(age.mul(.12)),age.mul(-.28)))).g;
      const offset=er.sub(.5).mul(.098).mul(age.add(.34));
      const warped=clamp(u0.add(vec2(offset,offset.mul(-.46))),.014,.986);
      const col=floor(seed.mul(3.99)), row=age.mul(3.44).min(3);
      const a=at(tex.puffs,floor(row).mul(4).add(col),4,warped);
      const b=at(tex.puffs,floor(row.add(1)).min(3).mul(4).add(col),4,warped);
      const t=mix(a,b,smoothstep(.09,1,fract(row))).toVar();
      Discard(t.lessThan(.026).or(er.lessThan(smoothstep(.49,1.08,age).mul(.79))));
      const dk=smoothstep(.179,.382,t),lt=smoothstep(.43,.71,t);
      const dust=mix(P.dustC,mix(P.dustA,P.dustB,lt),dk);
      const smoke=mix(P.smokeC,mix(P.smokeA,P.smokeB,lt),dk);
      const fire=mix(P.fA,mix(P.fB,P.fC,lt),dk);
      const dustTone=mix(dust,u.shade,mix(.08,.27,seed).mul(q.y.oneMinus().add(.1)));
      const k0=select(kind.lessThan(.5),dustTone,select(kind.lessThan(1.5),smoke,mix(fire,smoke,smoothstep(.17,.39,age.add(er.sub(.5).mul(.25))))));
      const opacity=smoothstep(.03,.31,t).mul(smoothstep(1,.42,age)).mul(mix(.5,.84,seed)).mul(smoothstep(-.09,.137,age));
      return vec4(haze(k0),opacity);
    })(),false,true);
    this.flames = new Cards(stage, 488, ({ age, seed, uv: q }) => Fn(() => {
      const clock=u.time.mul(9.4).add(seed.mul(9.19));
      const c=mod(floor(clock),16),sx=select(fract(seed.mul(5)).greaterThan(.5),q.x,float(1).sub(q.x));
      const wind=sin(q.y.mul(7).sub(clock).add(seed.mul(17))).mul(.052).add(.048).mul(q.y);
      const Q=clamp(vec2(sx.add(wind),q.y),.012,.988);
      const cur=at(tex.flames,c,4,Q),next=at(tex.flames,mod(c.add(1),16),4,Q);
      const t=mix(cur,next,smoothstep(.46,1,fract(clock))).toVar();
      const er=texture(tex.inkB,q.mul(vec2(.5,.3)).add(vec2(seed,u.time.mul(-.53)))).g;
      Discard(t.lessThan(.057).or(er.lessThan(smoothstep(.65,1.03,age))));
      const tip=mix(P.fA,P.fB,smoothstep(.27,.41,t));
      const color=mix(tip,P.fC.mul(1.67),smoothstep(.61,.82,t));
      const opacity=smoothstep(.08,.31,t).mul(smoothstep(1,.69,age));
      return vec4(color,opacity);
    })(),false,true);this.flames.mesh.renderOrder=2;
    this.shards = new Cards(stage, 2200, ({ age, seed, kind, uv: q }) => Fn(() => { // embers, sparks, ink drops, paper
      const d = q.sub(0.5).abs(), sh = d.x.add(d.y), cut = fract(seed.mul(13)).mul(0.22);
      const lit=kind.lessThan(.5).or(kind.greaterThan(2.5));
      // A spark swells near its head and thins to a hair behind it.
      const along=q.y,body=along.mul(4.2).min(1).mul(float(1).sub(along).mul(1.9).min(1)).mul(mix(1,.35,age)).mul(.5);
      Discard(select(lit,d.x.greaterThan(body),sh.greaterThan(0.5).or(q.x.add(q.y.mul(cut)).lessThan(cut))));
      const core=smoothstep(.6,.05,d.x.div(max(body,.001)));
      const c1 = mix(P.fC.mul(2.5), mix(P.fB.mul(2.1), P.fA.mul(1.35), smoothstep(.45,.85, age)), smoothstep(.08,.42, age));
      const c3=mix(P.bolt2.mul(1.9),vec3(1.9,1.75,2.5),core.mul(age.oneMinus())),c4=mix(P.slash.mul(1.8),vec3(2.5,1.5,1.1),core.mul(age.oneMinus()).mul(.8));
      return select(kind.lessThan(0.5), c1.mul(core.mul(.5).add(.7)), select(kind.lessThan(1.5), u.ink, select(kind.lessThan(2.5), u.bone, select(kind.lessThan(3.5), c3, c4))));
    })(),false,false,true);this.shards.mesh.renderOrder=3;
    // Every spark is a streak along its own path, whoever throws it.
    const throwIn=this.shards.add.bind(this.shards);
    this.shards.add=o=>{const k=o.kind??0;if((k<.5||k>2.5)&&(o.asp??1)>.13){o.size=(o.size||.1)*1.9;o.asp=.085;o.stretch=1;o.rot=0;o.vr=0}return throwIn(o)};
    this.splats = new Cards(stage, 160, ({ age, seed, kind, uv: q }) => Fn(() => {
      const t = at(tex.splat, floor(seed.mul(15.99)), 4, q).toVar(), er = texture(tex.inkB, q.mul(0.6).add(seed)).r; Discard(t.lessThan(0.4).or(er.lessThan(age.mul(1.3).sub(0.3))));
      return select(kind.lessThan(0.5), u.ink, select(kind.lessThan(1.5), P.slash, u.bone));
    })());
    this.rings = new Cards(stage, 90, ({ age, seed, kind, uv: q }) => Fn(() => {
      const p = q.sub(0.5).mul(2), r = length(p), a = atan(p.y, p.x), n = texture(tex.inkB, vec2(a.mul(0.32).add(seed), r.mul(0.2).add(seed.mul(3)))).r, w = mix(0.045, 0.008, age);
      Discard(abs(r.sub(0.92).add(n.sub(0.5).mul(0.03))).greaterThan(w).or(n.lessThan(age.mul(0.9).add(0.08)))); return select(kind.lessThan(0.5), u.bone, select(kind.lessThan(1.5), u.ink, P.bolt2));
    })());
    // Light in the air. 0 fire, 1 lightning, 2 crimson, 3 violet, 4 lamp.
    this.glows=new Cards(stage,260,({age,seed,kind,uv:q})=>Fn(()=>{
      const p=q.sub(.5).mul(2),r=length(p),a=atan(p.y,p.x);
      const paper=texture(tex.inkB,q.mul(.37).add(seed)).g;
      const soft=pow(max(float(1).sub(r),0),2.6),core=pow(max(float(1).sub(r.mul(2.7)),0),2);
      const spokes=pow(abs(sin(a.mul(5).add(seed.mul(31)))),18).mul(pow(max(float(1).sub(r),0),1.6)).mul(step(abs(kind.sub(1)),.4).add(step(abs(kind.sub(2)),.4)));
      const tint=select(kind.lessThan(.5),vec3(1,.33,.07),select(kind.lessThan(1.5),vec3(.56,.55,1),select(kind.lessThan(2.5),vec3(1,.1,.12),select(kind.lessThan(3.5),vec3(.4,.26,1),vec3(1,.42,.12)))));
      const hot=select(kind.lessThan(.5),vec3(1.9,1.35,.72),select(kind.lessThan(1.5),vec3(2,2,2.5),select(kind.lessThan(2.5),vec3(2,1,.8),select(kind.lessThan(3.5),vec3(1.2,1,2),vec3(1.2,.8,.4)))));
      const k=age.oneMinus();
      return vec4(tint.mul(soft).mul(mix(.62,1.2,paper)).add(hot.mul(core)).add(tint.mul(spokes).mul(.7)),k.mul(k));
    })(),false,true,false,true);this.glows.mesh.renderOrder=3;
    this._chips(); this._decals(); this._rings3(); this._hole(); this._trail();
  }
  palette(p) { if (!this.pal0) { this.pal0 = {}; for (const k in this.pal) this.pal0[k] = this.pal[k].value.clone(); } for (const k in this.pal) this.pal[k].value.set(p?.[k] ?? this.pal0[k]); }
  clear() { this.smokeCells?.clear();this.field=null;for (const m of this.temp) { this.s.scene.remove(m); m.removeFromParent(); m.geometry.dispose(); if(!m.userData.shared)m.material.dispose(); } this.temp.clear(); this.trS.length = 0; for (const c of [this.puffs, this.flames, this.shards, this.splats, this.rings, this.glows]) c.p.length = c.once.length = 0; this.live.length = 0; this.chipN = 0; this.chipHead = 0; this.chipMesh.geometry.instanceCount = 0; this.chipP.length = 0; this.chipRest.length=0;this.chipOwn.fill(null); this.decN = 0;this.decH=0; this.decMesh.geometry.instanceCount = 0; this.g3.forEach((r) => (r.mesh.visible = false)); this.holeMesh.visible = false; }

  // ---------- small solid rubble: light, it lands, lies a moment and is gone ----------
  _chips() {
    const max = (this.chipMax = 2600), { ink } = this.s; const g = new THREE.InstancedBufferGeometry();
    const p = [[-.52,-.1,.14],[-.08,-.34,.46],[.5,-.16,.22],[.3,-.3,-.4],[-.3,-.2,-.46],[-.2,.34,.12],[.26,.3,.2],[.14,.36,-.26]], f = [[0,1,5],[1,6,5],[1,2,6],[2,7,6],[2,3,7],[3,4,7],[4,5,7],[4,0,5],[5,6,7],[0,4,1],[1,4,3],[1,3,2]], pos = [], nor = [];
    for (const t of f) { const [a, b, c] = t.map((i) => new V3(...p[i])), n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); for (const v of [a, b, c]) { pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.boundingSphere = new THREE.Sphere(new V3(), 1e6); g.instanceCount = 0;
    this.cA = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.cB = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.cC = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    for (const x of [this.cA, this.cB, this.cC]) x.setUsage(THREE.DynamicDrawUsage);
    const a = instancedBufferAttribute(this.cA), b = instancedBufferAttribute(this.cB), c = instancedBufferAttribute(this.cC), m = new THREE.MeshBasicNodeMaterial(), { u } = ink;
    const rot = (v) => v.add(cross(b.xyz, cross(b.xyz, v).add(v.mul(b.w))).mul(2));
    m.positionNode = rot(positionGeometry.mul(a.w).mul(smoothstep(.7,2.6,length(cameraPosition.sub(a.xyz)))).mul(vec3(1, c.y, c.z))).add(a.xyz); const N = normalize(varying(rot(normalGeometry))); const id = int(varying(c.x).add(0.5));
    m.colorNode = Fn(() => { const l = dot(N, u.sun), P = positionWorld, d = length(cameraPosition.sub(P)); const col = mix(mix(u.shade.mul(.8), ink.mid.element(id).mul(.62), step(0.1, N.y)), mix(ink.mid.element(id), ink.lit.element(id), smoothstep(.3,.5, l)), step(0.1, l)); return mix(col, u.haze, floor(smoothstep(u.hazeA, u.hazeB, d).mul(5)).div(5)); })();
    m.normalNode = transformNormalToView(rot(normalGeometry)); m.mrtNode = mrt({ normal: vec4(N.mul(0.5).add(0.5), 0.12) });
    this.chipMesh = new THREE.Mesh(g, m); this.chipMesh.frustumCulled = false; this.chipMesh.castShadow = true; this.s.scene.add(this.chipMesh); this.chipN = 0; this.chipHead = 0; this.chipP = [];this.chipRest=[];this.chipOwn=new Array(max).fill(null);
  }
  chip(x, y, z, vx, vy, vz, size, mat) {
    const i = this.chipHead; this.chipHead = (this.chipHead + 1) % this.chipMax; this.chipN = Math.max(this.chipN, i + 1);
    const q = new THREE.Quaternion().random(), ax = new V3().randomDirection(); const o = { i, x, y, z, vx, vy, vz, size, q, ax, w: rnd(4, 16), rest: 0, floor: this.height(x, z) };
    if (this.w) { const r = this.w.ray({ x, y: y + 0.1, z }, { x: 0, y: -1, z: 0 }, 6, (c) => !c.parent()?.isDynamic()); if (r) o.floor = Math.max(o.floor, r.point.y); }
    this.chipOwn[i]=o;this.chipP.push(o);
    const sharp=mat===6, grain=mat===7||mat===0||mat===1,thin=mat===9||mat===2;
    const L=sharp?rnd(1.56,4.67):grain?rnd(1.15,4.71):thin?.23:rnd(.52,1.07);
    this.cC.array.set([mat,L,sharp?.143:grain?.319:rnd(.53,1.36),0],i*4); this.cC.addUpdateRange(i * 4, 4); this.cC.needsUpdate = true; this._chipW(o);
  }
  stir(pt,radius,impulse) {
    for(const p of this.chipOwn){
      if(!p)continue;
      const dx=p.x-pt.x,dy=p.y-pt.y,dz=p.z-pt.z,r=Math.hypot(dx,dy,dz);
      if(r>radius)continue;
      if(p.rest>=3){p.rest=0;p.lying=false;this.chipP.push(p);}
      const k=impulse*(1-r/radius)/(r+.34);
      p.vx+=dx*k;p.vy+=Math.abs(k)*(.47+Math.abs(dy));p.vz+=dz*k;p.w=rnd(4,16);
      p.floor=this.height(p.x,p.z);
    }
  }
  _chipW(o) { this.cA.array.set([o.x, o.y, o.z, o.size], o.i * 4); this.cB.array.set([o.q.x, o.q.y, o.q.z, o.q.w], o.i * 4); }
  height(x, z) { return this.groundFn ? this.groundFn(x, z) : 0; }

  // ---------- marks left on the ground ----------
  _decals() {
    const { ink } = this.s, { tex, u } = ink, max = 140, g = quad(); this.dA = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.dB = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.decMax = max; g.instanceCount = 0;
    const a = instancedBufferAttribute(this.dA), b = instancedBufferAttribute(this.dB), m = new THREE.MeshBasicNodeMaterial({ depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const cs = cos(b.x), sn = sin(b.x), px = positionGeometry.x, py = positionGeometry.y; m.positionNode = a.xyz.add(vec3(px.mul(cs).sub(py.mul(sn)), 0, px.mul(sn).add(py.mul(cs)).negate()).mul(a.w));
    const k = varying(b.y), t0 = varying(b.z), sd = varying(b.w); this.now = uniform(0);
    m.colorNode = Fn(() => {
      const q = uv(), r = length(q.sub(0.5)).mul(2), ag = this.now.sub(t0), sp = texture(tex.splat, q.mul(0.96).add(0.02).add(vec2(mod(floor(sd.mul(15.99)), 4), float(3).sub(floor(floor(sd.mul(15.99)).div(4))))).div(4)).r, cr = texture(tex.cracks, q).r;
      const al = select(k.lessThan(1.5), cr, select(k.lessThan(2.5), sp, smoothstep(.2,.95, float(1).sub(r).add(texture(tex.inkB, q.mul(0.7).add(sd)).r.sub(0.5).mul(0.9)).add(texture(tex.inkA,q.mul(1.7).add(sd)).g.sub(.72).mul(.8))))).toVar();
      const worn=smoothstep(9,17,ag).mul(texture(tex.inkB,q.mul(1.3).add(sd.mul(3))).g.mul(.9).add(.75));
      Discard(al.lessThan(worn.mul(.75).add(.42)).or(r.greaterThan(smoothstep(0, 0.16, ag).mul(1.15)))); const hot = smoothstep(2.6, 0.2, ag).mul(step(0.5, k)).mul(step(k, 1.5));
      return mix(mix(u.ink,u.shade,step(2.5,k).mul(.55)), mix(u.glow.mul(1.9), u.bone.mul(2.1), smoothstep(0.8, 0.95, hot.sub(r.mul(0.6)).add(0.35))), step(0.12, hot.sub(r.mul(0.55))).mul(step(0.5, k)));
    })(); m.mrtNode = noN;
    this.decMesh = new THREE.Mesh(g, m); this.decMesh.frustumCulled = false; this.decMesh.renderOrder = 1; this.s.scene.add(this.decMesh); this.decN = 0; this.decH = 0;
  }
  // kind 0 cold cracks, 1 hot cracks, 2 ink splat, 3 scorch
  decal(x, z, size, kind, y = null) { const i = this.decH; this.decH = (i + 1) % this.decMax; this.decN = Math.max(this.decN, i + 1); this.dA.array.set([x, (y ?? this.height(x, z)) + 0.008 + i * 0.00003, z, size], i * 4); this.dB.array.set([rnd(6.28), kind, this.now.value, Math.random()], i * 4); this.dA.needsUpdate = this.dB.needsUpdate = true; this.decMesh.geometry.instanceCount = this.decN; }

  // ---------- shock rings lying in space ----------
  _rings3() {
    const { ink } = this.s, { tex, u } = ink; this.g3 = [];
    for (let i = 0; i < 10; i++) {
      const g = new THREE.RingGeometry(0.62, 1, 96, 4), m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, depthWrite: false }), age = uniform(0), thick = uniform(1), col = uniform(C('#fff')), seed = uniform(0), col2 = uniform(C('#000'));
      m.colorNode = Fn(() => { const p = positionGeometry.xy, r = length(p), a = atan(p.y, p.x), n = texture(tex.inkB, vec2(a.mul(0.9).add(seed), r.mul(0.5))).r, e = r.sub(float(1).sub(thick.mul(0.38))).div(thick.mul(0.38)); const comb=texture(tex.inkA,vec2(a.mul(2.3).add(seed),r.mul(.4))).g;
      Discard(e.lessThan(0).or(n.mul(.5).add(comb.mul(.22)).add(e.mul(e).mul(.86)).lessThan(age.mul(1.02).add(.47))));
      const edge=smoothstep(.76,.97,e.add(n.sub(.5).mul(.22)));
      return mix(mix(col2,col,smoothstep(.34,.66,e.add(n.sub(.5).mul(.3)))),col.mul(1.7).add(.35),edge); })(); m.mrtNode = noN;
      const mesh = new THREE.Mesh(g, m); mesh.visible = false; mesh.renderOrder = 2; this.s.scene.add(mesh); this.g3.push({ mesh, age, thick, col, col2, seed, t: 9, life: 1 });
    }
  }
  ring(pos, r, life = 0.5, color = null, normal = null, lift = 0.25, color2 = null) { const o = this.g3.reduce((a, b) => (b.t / b.life > a.t / a.life ? b : a)); o.t = 0; o.life = life; o.r = r; o.thick.value = Math.min(1, 4.5 / r); o.seed.value = Math.random(); o.col.value.copy(color || this.s.ink.u.bone.value); o.col2.value.copy(color2 || this.s.ink.u.ink.value); o.mesh.position.set(pos.x, pos.y + lift, pos.z); o.mesh.quaternion.setFromUnitVectors(new V3(0, 0, 1), normal || new V3(0, 1, 0)); o.mesh.visible = true; return o; }

  // ---------- the black hole ----------
  _hole() {
    this.holeU={open:uniform(0),spin:uniform(0),fire:uniform(0)};
    this.holeMesh=newHorizon(this.s);
  }
  load(){return prepareOrbits(this)}

  // ---------- blade trail ----------
  _trail() {
    const N = (this.trN = 64), g = new THREE.BufferGeometry(), { tex, u } = this.s.ink; this.trP = new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage); this.trU = new THREE.BufferAttribute(new Float32Array(N * 2 * 2), 2).setUsage(THREE.DynamicDrawUsage);
    const idx = []; for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(idx); g.setAttribute('position', this.trP); g.setAttribute('uv', this.trU); g.boundingSphere = new THREE.Sphere(new V3(), 1e6);
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, depthWrite: false }), edge = (this.trEdge = uniform(C('#ff2e4a'))), body = (this.trBody = uniform(C('#0d0a1a')));
    const wide=this.great=uniform(0);
    m.colorNode = Fn(()=>{
      const p=uv(),age=p.x,span=p.y;
      const dust=texture(tex.inkB,vec2(age.mul(1.73),span.mul(3.76))).b;
      const tooth=texture(tex.inkA,vec2(span.mul(1.48).add(age.mul(.143)),age.mul(.64))).r;
      // The edge follows the measured tip, with two rows of dry brush
      // marks trailing behind it. The greatsword has a broader ink load.
      const v=smoothstep(.006,.127,age).mul(smoothstep(.996,.43,age));
      const tail=smoothstep(.34,1,age);
      const rag=texture(tex.cutstone,vec2(span.mul(2.23),age.mul(.234))).b;
      const brush=span.add(dust.sub(.48).mul(.025)).sub(tail.mul(.066));
      const notch=sin(brush.mul(224).add(tooth.mul(3.64)).add(dust.mul(.845)));
      const fibres=rag.mul(.61).add(dust.mul(.226)).add(notch.mul(.147)).add(tooth.mul(.25));
      const nip=smoothstep(2.25,.32,length(cameraPosition.sub(positionWorld)));
      const width=mix(.267,.532,wide).mul(v).mul(mix(1,.43,nip));
      const dist=float(1).sub(brush);
      const inside=dist.div(width.add(.001));
      const hair=smoothstep(.034,.005,dist).mul(v);
      const dark=vec3(.014,.006,.027);
      const pigment=mix(vec3(2.24,.048,.019),vec3(1.67,.252,.031),wide);
      const ink=mix(pigment,dark,smoothstep(.125,.821,inside.add(fibres.sub(.55).mul(.3))));
      const bristle=smoothstep(.63,.96,fibres).mul(wide).mul(smoothstep(.17,.51,inside));
      const limit=fibres.mul(.774).add(.543).sub(tail.mul(.291));
      Discard(inside.greaterThan(limit).or(v.lessThan(.021)).or(dist.lessThan(-.004)));
      const gold=vec3(2.59,1.07,.211);
      return mix(mix(ink,gold,bristle.mul(.925)),vec3(3.15,2.63,1.985),hair);
    })();m.mrtNode=noN;
    this.trail = new THREE.Mesh(g, m); this.trail.frustumCulled = false; this.trail.visible = false; this.trail.renderOrder = 3; this.s.scene.add(this.trail); this.trS = [];
  }
  trailPoint(base, tip, on, heavy=false) { if(on)this.great.value=heavy?1:0; if(on&&this.trS[0]?.t.distanceToSquared(tip)<.000001)return;if(on&&this.trS[0]?.a>.05)this.trS.length=0; if (on) { this.trS.unshift({ b: base.clone(), t: tip.clone(), a: 0 }); if (this.trS.length > this.trN) this.trS.length = this.trN; } }
  _trailUpdate(dt) {
    const L = this.trS; for (const s of L) s.a += dt; const cr = (a, b, c, d, t, o) => { const t2 = t * t, t3 = t2 * t; for (const k of ['x', 'y', 'z']) o[k] = 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3); return o; }; while (L.length && L[L.length - 1].a > .24) L.pop(); this.trail.visible = L.length > 2; if (!this.trail.visible) return;
    const P = this.trP.array, U = this.trU.array; const at = (i) => L[Math.max(0, Math.min(L.length - 1, i))], B = new V3(), T = new V3(); for (let i = 0; i < this.trN; i++) { const f = (i / (this.trN - 1)) * (L.length - 1), k = Math.min(L.length - 2, Math.floor(f)), t = f - k; cr(at(k - 1).b, at(k).b, at(k + 1).b, at(k + 2).b, t, B); cr(at(k - 1).t, at(k).t, at(k + 1).t, at(k + 2).t, t, T); const x = Math.min(1, (at(k).a * (1 - t) + at(k + 1).a * t) / .24); P.set([B.x, B.y, B.z, T.x, T.y, T.z], i * 6); U.set([x, 0, x, 1], i * 4); } this.trP.needsUpdate = this.trU.needsUpdate = true;
  }

  // ---------- lightning, crescents and other one-off drawings ----------
  // A stroke of lightning: an ink shadow, a violet sheath, a white core and
  // the light it throws into the air. The channel is struck, dies and is
  // struck again along the same path, the way the eye remembers it.
  _boltInk(){
    if(this.boltM)return this.boltM;
    const {u}=this.s.ink,P=this.pal,flat=(col)=>{const m=new THREE.MeshBasicNodeMaterial({side:THREE.DoubleSide,depthWrite:false});m.colorNode=col;m.mrtNode=noN;return m};
    const air=addLight(new THREE.MeshBasicNodeMaterial({side:THREE.DoubleSide}));air.depthTest=false;air.forceSinglePass=true;
    const z=perspectiveDepthToViewZ(this.s.scenePass.getTextureNode('depth').sample(screenUV).r,this.s.uNear,this.s.uFar).negate();
    const q=uv(),across=float(1).sub(q.y.sub(.5).abs().mul(2)),fall=across.mul(across).mul(across);
    air.colorNode=vec4(mix(vec3(.2,.13,.85),vec3(.8,.82,1.5),fall.mul(fall)).mul(mix(1,.38,step(abs(u.world.sub(2)),.1))).mul(fall).mul(q.x).mul(smoothstep(-1.5,1.5,z.sub(positionView.z.negate()))).mul(.62),0);
    return this.boltM=[flat(u.ink),flat(P.bolt2.mul(2)),flat(vec3(3.3,3.25,4)),air];
  }
  bolt(from, to, width = 0.5, life = 0.32, branches = 5) {
    const [ink,sheath,core,air]=this._boltInk(),len=from.distanceTo(to),cam=this.s.camera.position;
    const layer=(mat,w,ro,off=0,scene=this.s.scene)=>{const m=new THREE.Mesh(new THREE.BufferGeometry(),mat);m.frustumCulled=false;m.renderOrder=ro;m.userData={w,off,shared:true};scene.add(m);this.temp.add(m);return m};
    const L=[layer(ink,this.s.ink.u.world.value===2?2.5:1.6,4),layer(sheath,1,5,.12),layer(core,.46,6),layer(air,this.s.ink.u.world.value===2?3.6:7.5,3,0,this.s.atmosphere)];
    // Midpoint displacement gives large bends that carry smaller ones.
    const crack=(a,b,levels,amp)=>{let P=[a.clone(),b.clone()];
      for(let l=0;l<levels;l++){const Q=[];for(let i=0;i+1<P.length;i++){const m=P[i].clone().lerp(P[i+1],rnd(.4,.6));m.x+=rnd(-amp,amp);m.y+=rnd(-amp,amp)*.5;m.z+=rnd(-amp,amp);Q.push(P[i],m)}Q.push(P.at(-1));P=Q;amp*=.6}return P};
    let paths=[],t=0;
    const strike=()=>{const main=crack(from,to,len>16?6:4,len*.066);paths=[[main,1]];
      for(let i=0;i<branches;i++){const j=2+(Math.random()*((main.length-2)*.86)|0),run=len*rnd(.1,.25),d=to.clone().sub(from).normalize().multiplyScalar(run*.62),e=main[j].clone().add(d).add(tmp.set(rnd(-1,1),rnd(-.45,.25),rnd(-1,1)).multiplyScalar(run*.72));
        const twig=crack(main[j],e,4,run*.09);paths.push([twig,i?.29:.51]);
        if(i%2===0){const k=5+(Math.random()*7|0),f=twig[k].clone().add(tmp.set(rnd(-1,1),rnd(-1,.1),rnd(-1,1)).multiplyScalar(run*.34));paths.push([crack(twig[k],f,3,run*.05),.2])}}};
    const d=new V3(),side=new V3(),eye=new V3();
    // One channel per stroke. Brightness and thickness fall together.
    // Keep the geometry alive through the entire return stroke.
    strike();
    for(const me of L){
      const layers=paths.filter(([,s])=>me!==L[3]||s>=.3),idx=[];
      let count=0;
      for(const [path] of layers){
        for(let i=1;i<path.length;i++){const n=count+2*(i-1);idx.push(n,n+1,n+2,n+2,n+1,n+3)}
        count+=path.length*2;
      }
      const pos=new THREE.BufferAttribute(new Float32Array(count*3),3).setUsage(THREE.DynamicDrawUsage);
      const uv=new THREE.BufferAttribute(new Float32Array(count*2),2).setUsage(THREE.DynamicDrawUsage);
      me.geometry.setAttribute('position',pos);me.geometry.setAttribute('uv',uv);me.geometry.setIndex(idx);
      Object.assign(me.userData,{pos,uv,layers});
    }
    const draw=power=>{
      for(const me of L){
        const {w,off,pos,uv,layers}=me.userData,glow=me===L[3];
        let at=0;
        for(const [p,s] of layers)for(let i=0;i<p.length;i++){
          const x=p[i],f=i/(p.length-1);
          d.subVectors(p[Math.min(p.length-1,i+1)],p[Math.max(0,i-1)]);
          eye.subVectors(cam,x);side.crossVectors(d,eye).normalize();
          const near=THREE.MathUtils.clamp(eye.length()/24,.213,1.47),scale=width*near*s;
          const k=scale*w*(glow?Math.sqrt(power):power)*(s<1?1-f*.95:.44+.556*Math.abs(Math.sin(i*2.3)*Math.sin(i*.71)));
          const size=off*scale,light=power*(s<1?1-f:1);
          pos.setXYZ(at,x.x+side.x*(size+k),x.y+side.y*(size+k),x.z+side.z*(size+k));
          pos.setXYZ(at+1,x.x+side.x*(size-k),x.y+side.y*(size-k),x.z+side.z*(size-k));
          uv.setXY(at,light,0);uv.setXY(at+1,light,1);at+=2;
        }
        pos.needsUpdate=true;uv.needsUpdate=true;
      }
    };
    this.live.push(dt=>{
      t+=dt;if(t>life){for(const m of L){this.temp.delete(m);m.removeFromParent();m.geometry.dispose()}return false}
      const f=t/life,fade=1-THREE.MathUtils.smoothstep(f,.14,1);
      draw(Math.max(.013,fade*(.82+.18*Math.exp(-Math.pow((f-.24)*12,2)))));return true;
    });
  }
  // a brush crescent standing in the plane of the cut. Returns a handle to move it.
  crescent(pos, dir, normal, size, life = 0.35, color = null, fat = 1, tilt = 0.62) {
    const { tex, u } = this.s.ink, g = new THREE.PlaneGeometry(2, 2), m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, depthWrite: false }), age = uniform(0), col = uniform((color || this.pal.slash.value).clone()), F = uniform(fat);
    m.colorNode = Fn(() => {
      const p = uv().sub(0.5).mul(2), r = length(p), a = atan(p.x, p.y).div(1.75), n = texture(tex.inkB, vec2(a.mul(0.32).add(0.2), r.mul(1.1))).r, w = pow(max(float(1).sub(a.mul(a)), 0), 0.8).mul(0.34).mul(F), inn = float(0.96).sub(w), e = r.sub(inn).div(max(w, 0.001));
      Discard(r.greaterThan(0.96).or(r.lessThan(inn)).or(abs(a).greaterThan(1)).or(n.lessThan(age.mul(1.2).sub(0.15).add(float(1).sub(e).mul(0.55)))));
      return mix(u.ink, mix(col, u.bone, step(0.86, e.add(n.sub(0.5).mul(0.12)))), step(0.45, e.add(n.sub(0.5).mul(0.35))));
    })(); m.mrtNode = noN;
    const me = new THREE.Mesh(g, m); me.renderOrder = 4; const y = dir.clone().normalize(), z = normal.clone().normalize(), x = y.clone().cross(z).normalize(); z.crossVectors(x, y); y.applyAxisAngle(x, tilt); z.applyAxisAngle(x, tilt); me.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); me.scale.setScalar(size); me.position.copy(pos).addScaledVector(y, -size * 0.25); me.frustumCulled = false; this.s.scene.add(me); this.temp.add(me);
    const h = { mesh: me, t: 0, life, vel: new V3(), hold: false, done: false }; this.live.push((dt) => { h.t += dt; me.position.addScaledVector(h.vel, dt); age.value = h.hold ? 0 : Math.min(1, h.t / h.life); if ((!h.hold && h.t >= h.life) || h.done) { this.temp.delete(me); this.s.scene.remove(me); g.dispose(); m.dispose(); return false; } return true; }); return h;
  }

  // ---------- recipes ----------
  dust(p,n,size,speed=2,kind=0,spread=.5,up=.8) {
    // One leading plume, then finer wisps. No emitter can fill the
    // camera with repeated silhouettes as a floor breaks across its width.
    const near=this.s.camera.position.distanceTo(p);
    const big=n>4, hot=kind>0;
    const key=(Math.floor(p.x*.8)*73856093)^(Math.floor(p.y*.8)*19349663)^(Math.floor(p.z*.8)*83492791);
    const cells=this.smokeCells??=new Map();
    if((cells.get(key)??-9)>this.w.time-.104&&n<4)return;
    cells.set(key,this.w.time);
    const limit=this.puffs.p.length>190?.37:1;
    n=Math.max(1,Math.round(n*(big?.48:.79)*limit));
    const s=Math.min(size*.9,Math.max(.22,near*.205));
    for(let i=0;i<n;i++){
      const d=tmp.randomDirection(),r=i===0?s:rnd(.27,.73)*s;
      this.puffs.add({x:p.x+d.x*spread,y:p.y+Math.abs(d.y)*spread*.53,z:p.z+d.z*spread,
        vx:d.x*speed*rnd(.47,1.08),vy:Math.abs(d.y)*speed*up*rnd(.38,.92)+.23,vz:d.z*speed*rnd(.48,1.2),
        size:r*rnd(.54,.83),grow:r*rnd(.81,1.58),asp:rnd(.82,1.42),
        life:rnd(.51,1.22)*(hot?1.35:1)*(1+s*.068),rot:rnd(-.44,.44),vr:rnd(-.8,.82),drag:1.77,g:hot?-2.31:-.37,kind});
    }
  }
  // One flash of light in the air. Kinds follow the glow sprites.
  flash(p,size,kind=0,life=.22){this.glows.add({x:p.x,y:p.y,z:p.z,size,grow:size*1.1,life,kind})}
  halo(p,size,kind,k=1,seed=.5){if(this.glows.once.length<90)this.glows.once.push({x:p.x,y:p.y,z:p.z,size,kind,k,seed})}
  // Settled rubble leaves as a breath of ink.
  bleed(p,n,r){
    for(let i=0;i<n;i++){const d=tmp.randomDirection();this.shards.add({x:p.x+d.x*r*.7,y:p.y+Math.abs(d.y)*r*.4,z:p.z+d.z*r*.7,vx:d.x*.5,vy:rnd(.5,1.7),vz:d.z*.5,size:rnd(.03,.085),asp:rnd(.4,.8),rot:rnd(6.28),vr:rnd(-4,4),life:rnd(.5,1.1),g:-.5,drag:1.1,kind:Math.random()<.24?0:1})}
  }
  // Dust that runs out along the floor from a heavy blow.
  skirt(p,r,n=10,speed=9,size=1){
    const y=p.y+.16;if(this.puffs.p.length>250)n=Math.ceil(n*.5);
    for(let i=0;i<n;i++){const a=(i+Math.random()*.7)/n*6.283,c=Math.cos(a),s=Math.sin(a),k=rnd(.75,1.2);
      this.puffs.add({x:p.x+c*r*.3,y:y+size*.14,z:p.z+s*r*.3,vx:c*speed*k,vy:rnd(.15,.7),vz:s*speed*k,size:size*rnd(.55,.95),grow:size*rnd(1.6,2.6),asp:rnd(1.25,1.9),life:rnd(.55,1.05),rot:rnd(-.2,.2),vr:rnd(-.4,.4),drag:3.1,g:-.2,kind:0});}
  }
  embers(p, n, speed = 6, kind = 0, size = 0.09, life = 1.1, dir = null) { for (let i = 0; i < n; i++) { const d = tmp.randomDirection(); if (dir) d.lerp(dir, 0.6); const s = speed * rnd(0.3, 1.2); this.shards.add({ x: p.x, y: p.y, z: p.z, vx: d.x * s, vy: d.y * s + speed * 0.25, vz: d.z * s, size: kind===1||kind===2?size*rnd(.4,1.2):size*rnd(1.6,5.2), asp: kind===1||kind===2?rnd(.25,.7):rnd(.05,.12), life: life * rnd(0.4, 1.2), g: kind === 0 ? 3.4 : 9, drag: kind===0?1.7:0.9, stretch: 1, kind }); } }
  splat(p, size, kind = 0, life = 0.4) { this.splats.add({ x: p.x, y: p.y, z: p.z, size, grow: size * 1.2, life, rot: rnd(6.28), kind }); }
  shockRing(p, size, life = 0.45, kind = 0) { this.rings.add({ x: p.x, y: p.y, z: p.z, size: size * 0.2, grow: size * 3.6, life, kind }); }
  chips(p, n, power, mat, spread = 0.3) { for (let i = 0; i < n; i++) { const d = tmp.randomDirection(); this.chip(p.x + d.x * spread, p.y + d.y * spread, p.z + d.z * spread, d.x * (1.5 + power * 2.2) * rnd(0.4, 1.3), Math.abs(d.y) * (2 + power * 2.4) * rnd(0.4, 1.2), d.z * (1.5 + power * 2.2) * rnd(0.4, 1.3), rnd(0.05, 0.17), mat); } }

  update(dt) {
    this.now.value += dt; const f = this.field ? (p, d) => this.field(p, d) : null;
    if(this.smokeCells?.size>210)this.smokeCells.clear();
    const u=this.s.ink.u;
    this.puffs.update(dt,(p,d)=>{
      const s=u.gale.value,dx=p.x-s.x,dz=p.z-s.z,r=Math.hypot(dx,dz),n=Math.sin(p.z*.43+p.x*.28-this.w.time*1.8);
      const gust=s.w*Math.max(0,1-r/12)*d*5.6/(r+.2);
      p.vx+=d*(1.16+.71*n)+dx*gust;p.vz+=d*(.76*n-.28)+dz*gust;
      p.vy+=d*(p.kind>0?1.04:.27)*p.t;p.vr+=n*d*.78;
      if(f)f(p,d);
    }); this.flames.update(dt, null); this.shards.update(dt, f); this.splats.update(dt); this.rings.update(dt); this.glows.update(dt,null); this._trailUpdate(dt);
    for (const r of this.g3) if (r.mesh.visible) { r.t += dt; const k = r.t / r.life; if (k >= 1) { r.mesh.visible = false; continue; } r.age.value = k * k; r.mesh.scale.setScalar(Math.max(0.01, r.r * (1 - Math.pow(1 - k, 3)))); }
    const run = this.live; this.live = []; const kp = run.filter((fn) => fn(dt) !== false); this.live = kp.concat(this.live);
    let any = false; const lo = [this.chipMax, 0], keep = [];
    for (const o of this.chipP) {
      if(this.chipOwn[o.i]!==o)continue;
      if (f) f(o, dt); o.vy -= 14 * this.w.gravity * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.q.premultiply(tq.setFromAxisAngle(o.ax, o.w * dt));
      if (o.y < o.floor + o.size * 0.25 && o.vy < 0) { o.y = o.floor + o.size * 0.25; if (o.vy < -1.6) { o.vy *= -0.3; o.vx *= 0.62; o.vz *= 0.62; o.w *= 0.6; } else { o.vx = o.vz = o.vy = 0; o.rest += 1; } } else o.rest = 0;
      this._chipW(o); any = true; if (o.i < lo[0]) lo[0] = o.i; if (o.i > lo[1]) lo[1] = o.i; if (o.rest < 3) keep.push(o);
      else{o.lying=true;o.until=this.now.value+(this.w.rubble>=2?1e9:(this.w.rubble<1?.5:1.5)+Math.random()*(this.w.rubble<1?.9:2.8));this.chipRest.push(o)}
    }
    if(this.chipRest.length){
      const t=this.now.value,still=[],sink=Math.exp(-6.5*dt);
      for(const o of this.chipRest){
        if(!o.lying||this.chipOwn[o.i]!==o)continue;
        if(t<o.until){still.push(o);continue}
        o.size=o.size*sink-dt*.02;any=true;
        if(o.size<=.006){o.size=0;this.chipOwn[o.i]=null}else still.push(o);
        this._chipW(o);if(o.i<lo[0])lo[0]=o.i;if(o.i>lo[1])lo[1]=o.i;
      }
      this.chipRest=still;
    }
    this.chipP = keep; if (any) { for (const x of [this.cA, this.cB]) { x.addUpdateRange(lo[0] * 4, (lo[1] - lo[0] + 1) * 4); x.needsUpdate = true; } } this.chipMesh.geometry.instanceCount = this.chipN;
  }
}
