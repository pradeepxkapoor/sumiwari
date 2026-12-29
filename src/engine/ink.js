import * as THREE from 'three/webgpu';
import {
  Fn, dFdx, dFdy, attribute, storage, uniform, uniformArray, texture, float, vec2, vec3, vec4, int, uint, mix, step, smoothstep, dot, normalize, cross, clamp, max, min, abs, pow, fract, floor, sin, cos, varying,
  positionWorld, normalWorld, cameraPosition, cameraViewMatrix, shadow, mrt, output, normalView, If, Loop, select, positionGeometry, normalGeometry, length, uv, fwidth, faceDirection, time, sign, atan, asin, mod, exp, screenUV, normalLocal, positionLocal, modelWorldMatrix, cameraProjectionMatrix, instanceIndex, transformNormalToView, Discard,
} from 'three/tsl';
import {radiance} from '../worlds/river.js';
import {breeze} from './wind.js';
import { MAX_SLOTS } from './world.js';

const NL = 10;
const col = (h) => new THREE.Color(h);

export class Ink {
  constructor(light) {
    this.light = light;
    this.u = {
      guard:uniform(new THREE.Vector4()),eclipse:uniform(0),drum:uniform(new THREE.Vector4()),magma:uniform(new THREE.Vector4()),sunStrength:uniform(1),world:uniform(0),force:uniform(new THREE.Vector4()),gale:uniform(new THREE.Vector4()), alpha: uniform(1), time: uniform(0), ink: uniform(col('#0d0a1a')), shade: uniform(col('#2a1630')), haze: uniform(col('#e02b5a')), rim: uniform(col('#ff6b2c')), glow: uniform(col('#ff6b2c')), bone: uniform(col('#f3e6d0')),
      hazeA: uniform(35), hazeB: uniform(190), sun: uniform(new THREE.Vector3(0.4, 0.6, 0.5)), lightN: uniform(0), flash: uniform(0), lines: uniform(1), foot0: uniform(new THREE.Vector4()), foot1: uniform(new THREE.Vector4()), footD0: uniform(new THREE.Vector2(0, 1)), footD1: uniform(new THREE.Vector2(0, 1)), pool: uniform(new THREE.Vector4()), poolR: uniform(0.4),
    };
    this.mid = uniformArray(Array.from({ length: 16 }, () => col('#ff00ff')), 'color');
    this.lit = uniformArray(Array.from({ length: 16 }, () => col('#ff00ff')), 'color');
    this.cut = uniformArray(Array.from({ length: 16 }, () => col('#ff00ff')), 'color');
    this.par = uniformArray(Array.from({ length: 16 }, () => new THREE.Vector4(0, 1, 0.5, 0)), 'vec4'); // texture channel, uv scale, line strength, gloss
    this.lp = uniformArray(Array.from({ length: NL }, () => new THREE.Vector4(0, -999, 0, 1)), 'vec4');
    this.lc = uniformArray(Array.from({ length: NL }, () => new THREE.Vector4(1, 0.5, 0.2, 0)), 'vec4');
    this.lights = []; this.simLights=[]; this.inStep=false; this.tex = {};
    this.shadowNode = shadow(light);
  }
  async load(base = './tex/') {
    const L = new THREE.TextureLoader(); const get = async (n, srgb, rep = true) => { const t = await L.loadAsync(base + n + '.webp'); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.generateMipmaps = true; return t; };
    const [puffs, flames, inkA, inkB, splat, foliage, cracks, clouds, eyes, hole, woven, relief, peaks, fittings, fault, cutstone] = await Promise.all([get('ash',false,false),get('wicks',false,false), get('etched'), get('inkB'), get('splat', false, false), get('foliage', false, false), get('cracks', false, false), get('clouds'), get('vapor', true), get('hole', true, false), get('linen'), get('travellerAO', false, false), get('peaks'), get('joinery', true, false),get('fault', true),get('cutstone')]);
    fittings.flipY=false;fittings.needsUpdate=true;relief.flipY = false; relief.needsUpdate = true; peaks.wrapS = clouds.wrapS = eyes.wrapS = THREE.MirroredRepeatWrapping; peaks.wrapT = clouds.wrapT = eyes.wrapT = THREE.ClampToEdgeWrapping;
    this.tex = { puffs, flames, inkA, inkB, splat, foliage, cracks, clouds, eyes, hole, woven, relief, peaks, fittings, fault, cutstone };
  }
  palette(P) {
    this.u.world.value=P.realm||0;this.u.drum.value.setScalar(0);this.u.magma.value.setScalar(0);this.u.force.value.setScalar(0);this.u.gale.value.setScalar(0);
    for (const k of ['ink', 'shade', 'haze', 'rim', 'glow', 'bone']) if (P[k]) this.u[k].value.set(P[k]);
    this.u.hazeA.value = P.hazeNear; this.u.hazeB.value = P.hazeFar;
    P.mats.forEach((m, i) => { if (!m) return; this.mid.array[i].set(m[0]); this.lit.array[i].set(m[1]); this.cut.array[i].set(m[2]); this.par.array[i].set(m[3] ?? 0, m[4] ?? 0.5, m[5] ?? 0.6, m[6] ?? 0); });
  }
  // Physics lights belong to the last complete simulation step. A slow-motion
  // draw may have no new step, and a long frame may have more than one.
  // Keep the last set once, and collect the camera-dependent lights per draw.
  resetLights(){this.inStep=false;this.lights.length=this.simLights.length=0;}
  beginLightStep(){this.inStep=true;this.simLights.length=0;}
  endLightStep(){this.inStep=false;}
  addLight(pos, radius, color, power = 1) {
    if (power<=0 || radius<=0) return;
    // Some callers pass a mutable scratch vector, reused before the next draw.
    const set=this.inStep ? this.simLights : this.lights;
    set.push({pos:pos.clone(),radius,color,power});
  }
  flushLights(cam) {
    const l = this.lights; for(const x of this.simLights) l.push(x); if (l.length > NL) { l.sort((a, b) => b.power * b.radius / (1 + b.pos.distanceTo(cam)) - a.power * a.radius / (1 + a.pos.distanceTo(cam))); l.length = NL; }
    for (let i = 0; i < NL; i++) { const x = l[i]; if (x) { this.lp.array[i].set(x.pos.x, x.pos.y, x.pos.z, x.radius); this.lc.array[i].set(x.color.r, x.color.g, x.color.b, x.power); } else this.lc.array[i].w = 0; }
    this.u.lightN.value = Math.min(NL, l.length); l.length = 0;
  }

  // The whole look lives here: light becomes flat shapes with dry-brush edges.
  // o: { N, uv, line (1 = paper, 0 = ink line), mid, lit, edge, cutCol, cut, burn, heat, lineAmt, gloss, seed }
  shade(o) {
    const { u, tex } = this;
    return Fn(() => {
      const N = o.N.toVar(), P = positionWorld, V = normalize(cameraPosition.sub(P)), dist = length(cameraPosition.sub(P)).toVar();
      const far = smoothstep(18, 90, dist);
      const br = texture(tex.inkB, o.uv.mul(vec2(0.53, 0.41)).add(o.seed)).g.toVar(); // travelling dry brush
      const br2 = texture(tex.inkB, o.uv.yx.mul(0.9).add(o.seed.mul(3.1))).g, br3 = texture(tex.inkB, o.uv.mul(vec2(0.31, 0.32)).add(o.seed.mul(1.7))).b;
      const sh = this.shadowNode.x ?? this.shadowNode;
      const ndl = dot(N, u.sun);
      const lit = min(ndl.mul(1.09), sh.mul(1.33).sub(.28)).toVar();
      const w = mix(.212,.118,far); // brush raggedness
      const k = lit.add(br.sub(0.5).mul(w)).toVar(), aa = max(fwidth(k), 0.02);
      const band1 = smoothstep(aa.negate().sub(.068),aa.add(.035),k.sub(.035)).toVar();
      const band2 = smoothstep(aa.negate().sub(.038),aa.add(.094),k.sub(.412)).toVar();
      // shadow side is not dead black: upward faces keep a second, deeper colour
      const hemi = N.y.mul(0.5).add(0.5).add(br3.sub(0.5).mul(0.3)).add(ndl.mul(0.12));
      const aa3 = max(fwidth(hemi), 0.02);
      const low = mix(o.low ? o.low[0] : u.ink, o.low ? o.low[1] : u.shade, smoothstep(aa3.negate(), aa3, hemi.sub(0.58))).toVar();
      const c = mix(low, o.mid, band1).toVar();
      c.assign(mix(c,o.lit,band2));
      const noon=step(abs(u.world.sub(1)),.025);
      const bounce=clamp(N.y.negate().add(.9).mul(.087).add(.023),0,.2).mul(mix(1,.35,noon));
      const reflected=mix(o.mid,u.rim.mul(.23),.24);
      c.assign(c.mul(mix(.84,1.076,clamp(lit.add(br2.mul(.08)),0,1))).mul(u.sunStrength).add(reflected.mul(bounce).mul(band1.oneMinus())));
      // Diffuse light off the sunlit courtyard catches exposed vertical
      // surfaces, especially lacquer and brass. It never fills a deep recess.
      if(o.back) {
        const spill=o.back.mul(band2.oneMinus()).mul(smoothstep(-.96,.06,N.y));
        c.addAssign(o.mid.mul(spill).mul(mix(.79,1.1,br)));
      }
      // Fresnel catches the sunset direction. Burnished metal carries a small, sharp glint.
      const axis=normalize(V.add(u.sun)),glint=pow(clamp(dot(N,axis),0,1),mix(16,92,o.gloss)).mul(o.gloss).mul(sh);
      c.addAssign(mix(u.rim,u.bone,.58).mul(glint).mul(mix(.43,1.1,o.gloss)));
      c.assign(mix(c, mix(mix(o.cutCol, u.shade, 0.62), o.cutCol, band1), o.cut));
      // pen work: ink lines in the light, scratched-out lines in the dark
      const ln = float(1).sub(o.line).mul(o.lineAmt).mul(mix(1, 0.25, far)).toVar();
      c.assign(mix(c, u.ink, ln.mul(band1).mul(0.92)));
      c.assign(mix(c, o.mid.mul(0.75).add(u.shade.mul(0.25)), ln.mul(float(1).sub(band1)).mul(0.62)));
      // worn edges catch the light like a carved print
      const ew = max(fwidth(o.edge).mul(0.9), 0.016).mul(br2.mul(1.5).add(0.15));
      const e = float(1).sub(smoothstep(ew.mul(0.6), ew, o.edge)).mul(smoothstep(120, 40, dist));
      c.assign(mix(c, mix(mix(low, o.mid, 0.75), o.lit, band1), e.mul(mix(0.55, 1, band1))));
      // rim from the sky behind
      const fr = pow(float(1).sub(max(dot(N, V), 0)), 2.6).add(br.sub(0.5).mul(0.5));
      const rimAmt=smoothstep(.57,.893,fr).mul(o.gloss.mul(.51).add(.19)).mul(smoothstep(-.28,.59,ndl)).mul(mix(.73,1.06,br2));
      c.assign(mix(c, u.rim, rimAmt.mul(step(-0.25, N.y))));
      if(!o.own)c.mulAssign(mix(vec3(1),vec3(.713,.379,.564),u.eclipse));
      // dynamic lights paint in two flat steps
      const g = float(0).toVar(), gc = vec3(0).toVar();
      Loop({ start: int(0), end: int(u.lightN), type: 'int' }, ({ i }) => {
        const p = this.lp.element(i), q = this.lc.element(i), d = p.xyz.sub(P), L = length(d);
        const diffusivity=o.filter?mix(float(1),o.filter,smoothstep(1.21,.35,L)):float(1);
        const a = max(float(1).sub(L.div(p.w)), 0).mul(max(dot(N, d.div(max(L, 0.01))).mul(0.75).add(0.35), 0)).mul(q.w).mul(diffusivity);
        g.addAssign(a); gc.addAssign(q.xyz.mul(a));
      });
      c.addAssign(gc.mul(.129).mul(o.mid.add(.192)));
      const gk = g.add(br2.sub(.5).mul(.147).mul(step(.03,g))), gcol = gc.div(max(g, 0.001));
      c.addAssign(gcol.mul(g.mul(.072)));
      c.assign(mix(c,mix(o.mid.mul(gcol).mul(1.71),gcol,.41),smoothstep(.245,.68,gk).mul(float(1).sub(ln.mul(.55))).mul(.815)));
      c.assign(mix(c, mix(gcol, u.bone, 0.45), smoothstep(1.66, 2.4, gk).mul(float(1).sub(ln))));
      // charring, then embers creeping along the char line
      const n = texture(tex.inkB, o.uv.mul(0.55).add(o.seed.yx)).b.toVar();
      const ch = smoothstep(0.0, 0.06, o.burn.mul(1.15).sub(n));
      c.assign(mix(c, u.ink.mul(mix(1, 1.9, band1.mul(br))), ch));
      const em = smoothstep(0.1, 0.0, abs(o.burn.mul(1.15).sub(n).sub(0.02))).mul(step(0.01, o.burn)).mul(o.heat);
      const vein = smoothstep(0.035, 0.0, abs(texture(tex.inkB, o.uv.mul(0.8)).g.sub(0.5).add(sin(u.time.mul(1.3).add(o.seed.x.mul(20))).mul(0.02)))).mul(ch).mul(o.heat);
      c.assign(mix(c, u.glow.mul(1.25), clamp(em.add(vein), 0, 1)));
      const ct = o.cut.mul(step(o.burn, 0.01)).mul(o.heat).toVar(); c.assign(mix(c, mix(u.glow, u.bone, smoothstep(0.55, 0.75, o.heat.add(br.sub(0.5).mul(0.3)))), smoothstep(0.12, 0.2, ct.sub(n.mul(0.45)))));
      c.assign(mix(c, mix(u.glow, u.bone, 0.5), clamp(o.hot, 0, 1).mul(smoothstep(0.3, 0.5, o.hot.add(n.mul(0.4))))));
      if (!o.own) { // his weight presses ink into whatever he stands on: a tight mark under each sole, a wider shade around them
        // Draw the travelling stress on the receiver itself. The wave
        // climbs steps and columns and disappears where the floor is gone.
        If(u.drum.w.greaterThan(.001),()=>{
          const rel=P.sub(u.drum.xyz),r=length(rel.xz);
          const wake=u.drum.w.sub(r).sub(abs(rel.y).mul(.473)).add(br.sub(.5).mul(.418));
          const base=smoothstep(2.54,.256,abs(rel.y));
          const fracture=smoothstep(.4,.7,n.mul(.423).add(br.mul(.672)));
          const wash=smoothstep(1.28,.08,abs(wake.sub(.445)));
          const rib=max(smoothstep(.157,.045,abs(wake)),smoothstep(.081,.026,abs(wake.sub(.681))).mul(.58));
          const hot=mix(vec3(1.94,.161,.012),vec3(3.4,1.672,.562),rib);
          c.assign(mix(c,u.ink,wash.mul(base).mul(.635)));
          c.addAssign(hot.mul(base).mul(rib.add(wash.mul(fracture).mul(.557))).mul(smoothstep(.085,.519,br)));
        });
        const tn = texture(tex.inkB,P.xz.mul(1.3)).r,up=smoothstep(.17,.62,N.y);
        const wide=float(0).toVar(),tight=float(0).toVar();
        for(const [f,d] of [[u.foot0,u.footD0],[u.foot1,u.footD1]]){
          const q=P.sub(f.xyz),al=q.x.mul(d.x).add(q.z.mul(d.y)),sd=q.z.mul(d.x).sub(q.x.mul(d.y));
          const err=abs(q.y),hh=smoothstep(.166,.018,err).mul(f.w),fray=tn.sub(.54).mul(.172);
          const toe=length(vec2(al.sub(.053).div(.128),sd.div(.076)));
          const heel=length(vec2(al.add(.093).div(.081),sd.div(.062)));
          const sole=min(toe,heel).add(fray);
          const radius=length(vec2(al.div(.29),sd.div(.187))).add(fray);
          const ink=smoothstep(1.16,.63,sole).mul(smoothstep(.082,.018,err)).mul(hh);
          tight.assign(max(tight,ink));
          wide.assign(max(wide,smoothstep(1.34,.24,radius).mul(hh)));
        }
        const pq = P.sub(u.pool.xyz), pr = length(pq.xz).div(u.poolR), ph = smoothstep(0.3, 0.1, abs(pq.y)).mul(u.pool.w); wide.assign(max(wide, smoothstep(0.1, -0.1, pr.sub(ph).add(tn.sub(0.5).mul(0.6))).mul(step(0.05, ph))));
        c.assign(mix(c, mix(low, u.ink, 0.35), wide.mul(up).mul(0.72))); c.assign(mix(c, u.ink, tight.mul(up).mul(0.94)));
      }
      // A warmer aerial wash between the sharper printed steps.
      const f = smoothstep(u.hazeA, u.hazeB, dist.add(P.y.mul(0.25))).mul(5).add(br2.sub(0.5).mul(0.35));
      c.assign(mix(c, u.haze, clamp(floor(f).add(smoothstep(0.35, 0.65, fract(f))).div(5), 0, 0.93)));
      const coolShadow=noon.mul(band1.oneMinus()).mul(smoothstep(0,.83,abs(N.y)).mul(.291).add(.689));
      c.assign(mix(c,c.mul(vec3(.182,.251,.436)).add(vec3(.004,.006,.012)),coolShadow));
      const mist=smoothstep(u.hazeA.mul(.61),u.hazeB.mul(.91),dist).mul(mix(.283,.163,noon)).mul(mix(.9,1.21,br2));
      return mix(c,u.haze,mist);
    })();
  }
  packN(N, mask = 1) { return vec4(N.mul(0.5).add(0.5), mask); }
  finish(mat, colorNode, Nw, mask = 1, alpha = null) {
    mat.fragmentNode = null; mat.colorNode = alpha ? vec4(colorNode, alpha) : colorNode;
    mat.mrtNode = mrt({ normal: vec4(Nw.mul(0.5).add(0.5), mask) });
    mat.fog = false; mat.lights = false; mat.toneMapped = false; return mat;
  }

  // one material draws every breakable piece in the world
  pieceMaterial(xfAttr,fatigue,surfaces) {
    const xf = storage(xfAttr, 'vec4', xfAttr.count).toReadOnly(), info = attribute('info', 'vec4');
    const m = new THREE.MeshBasicNodeMaterial(), { u, tex } = this;
    const b = uint(info.w.add(0.5)).mul(4);
    const q0 = xf.element(b.add(1)), q1r = xf.element(b.add(3)), p0 = xf.element(b), p1 = xf.element(b.add(2));
    const sgn = select(dot(q0, q1r).lessThan(0), float(-1), float(1));
    const qi = normalize(mix(q0, q1r.mul(sgn), u.alpha));
    const rot = (v, q) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2));
    const wp = rot(positionGeometry, qi).add(mix(p0.xyz, p1.xyz, u.alpha));
    const packed=storage(fatigue,'vec4',fatigue.count).toReadOnly().element(uint(info.w.add(.5)));
    const state=vec4(fract(packed.x).mul(1.0204),packed.yzw);
    const melt=floor(packed.x.add(.0001)).div(63),vMelt=varying(melt,'vMelt');
    const marksBuffer=storage(surfaces,'vec4',surfaces.count).toReadOnly();
    const sid=uint(info.w.add(.5)).mul(3);
    const carbon=varying(marksBuffer.element(sid.add(2)),'vCarbon');
    const slit=varying(marksBuffer.element(sid),'vSeam');
    const wound=varying(marksBuffer.element(sid.add(1)),'vScar');
    const stress=varying(state,'vWeak'),kind=mod(info.y,64);
    const light=step(abs(kind.sub(9)),.2),bamboo=step(abs(kind.sub(7)),.2);
    const wobble=sin(wp.x.mul(.49).add(wp.z.mul(.21)).sub(u.time.mul(1.91))).mul(.76).add(sin(wp.z.mul(.72).add(u.time.mul(3.03))).mul(.24));
    const gust=u.gale.w.mul(smoothstep(13,1,length(wp.xz.sub(u.gale.xz))));
    const bend=bamboo.mul(clamp(wp.y,.0,14).mul(.036)).mul(wobble.add(gust));
    const fold=light.mul(smoothstep(.65,-.57,positionGeometry.y)).mul(sin(u.time.mul(3.1).add(wp.y.mul(4)).add(wp.x.mul(.61))).mul(.077).add(gust.mul(.15)).add(breeze(u,wp).mul(.249)));
    const strain=state.x,warp=state.w;
    const flex=positionGeometry.y.mul(positionGeometry.y).mul(.013).mul(strain).add(warp.mul(abs(positionGeometry.y).add(.27)));
    const gouge=sin(positionGeometry.x.mul(2.1).add(info.z.mul(13))).mul(sin(positionGeometry.y.mul(2.91))).mul(state.y).mul(.106);
    const twist=state.y.mul(.43).mul(clamp(positionGeometry.y,-1.3,1.3));
    const tx=positionGeometry.x.mul(cos(twist).sub(1)).add(positionGeometry.z.mul(sin(twist)));
    const tz=positionGeometry.z.mul(cos(twist).sub(1)).sub(positionGeometry.x.mul(sin(twist)));
    const fold3=rot(vec3(tx,0,tz.add(gouge)),qi);
    const center=p1.xyz;
    const field=u.force.xyz.sub(center);
    const falloff=clamp(u.force.w.div(length(field).add(.0001)),0,1);
    const stretchAxis=field.div(length(field).add(.0001));
    const tidal=dot(wp.sub(center),stretchAxis).mul(falloff.mul(falloff)).mul(2.319);
    const pulled=wp.add(stretchAxis.mul(clamp(tidal,-1.18,1.27)));
    const settled=pulled.add(vec3(bend.add(flex).add(fold.mul(.721)),strain.mul(-.018),fold.add(bend.mul(.3)))).add(fold3);
    const wane=smoothstep(.3,1,melt);
    m.positionNode=center.add(settled.sub(center).mul(wane.mul(.72).oneMinus())).sub(vec3(0,wane.mul(.16),0));
    const Nw = normalize(varying(rot(normalGeometry, qi), 'vNw'));
    m.normalNode = transformNormalToView(rot(normalGeometry, qi));
    const vi = varying(info, 'vInfo'), burn = varying(p1.w, 'vBurn'), heat = varying(p0.w, 'vHeat0'), hh = varying(p1.w, 'vHeat');
    const flag = vi.y.add(0.5), cut = step(63.9, flag).toVar(), id = int(mod(flag, 64));
    const par=this.par.element(id),type=mod(vi.y,64);
    const mapped=step(vi.x,-.9),mappedColour=texture(tex.fittings,uv()).rgb.toVar();
    const local=varying(positionGeometry,'vSculpt');
    const domain=mix(uv(),local.xy.add(local.zx.mul(vec2(.38,.28))),mapped).toVar();
    const seed=vec2(vi.z.mul(7.3),vi.z.mul(3.7));
    const species=value=>step(abs(type.sub(value)),.25);
    const wood=species(0).add(species(1)).add(species(7)),met=species(8),rock=species(3).add(species(4)).add(species(10)),crystal=species(6),paver=species(10),tissue=species(9);
    const UV=domain.mul(par.y).mul(mix(vec2(1),vec2(1.62,.52),wood));
    const t=texture(tex.inkA,UV),ch=par.x;
    const drawn=select(ch.lessThan(.5),t.r,select(ch.lessThan(1.5),t.g,select(ch.lessThan(2.5),t.b,float(1))));
    // Glass carries no masonry pattern, near or far.
    const line=mix(drawn,float(.93),crystal.add(species(12)).min(1).mul(.88));
    const marks=texture(tex.inkB,domain.mul(vec2(.259,.261)).add(seed));
    const stain=mix(marks.g,marks.r,wood);
    const fleck=texture(tex.inkB,domain.mul(1.78).add(seed)).b;
    const rub=stain.mul(.51).add(fleck.mul(.32)).add(line.mul(.17)).toVar();
    const worn=smoothstep(.51,.746,rub);
    const tint=vi.z.sub(.5).mul(.245).add(.965).mul(mix(.69,1.18,rub)).toVar();
    const dirt=wood.mul(smoothstep(.69,.79,stain.add(line.oneMinus().mul(.225))));
    const plaster=species(4).mul(smoothstep(.744,.83,stain.add(fleck.mul(.22))));
    const lit0=mix(this.lit.element(id),this.mid.element(id),clamp(dirt.mul(.84).add(plaster),0,1)).mul(tint);
    const mid0=this.mid.element(id).mul(tint);
    const raw=mappedColour.mul(vec3(1.53,1.28,1.17)).mul(fleck.mul(.18).add(.91)).add(vec3(.012,.005,.012));
    const speckle=smoothstep(.485,.72,stain.add(fleck.mul(.28)));
    const weathered=raw.mul(mix(vec3(.68,.395,.292),vec3(1.14,.917,.63),speckle)).add(vec3(.048,.012,.004));
    const noon=step(abs(u.world.sub(1)),.025);
    const spall=smoothstep(.683,.852,stain.add(fleck.mul(.436)).add(smoothstep(5.9,.341,positionWorld.y).mul(.281)));
    const concrete=mix(raw.mul(vec3(1.91,1.969,1.74)),mix(raw.mul(vec3(1.943,.696,.17)),vec3(.667,.131,.022),.314),spall);
    const grove=step(abs(u.world.sub(2)),.025);
    const graphite=vec3(.013,.014,.024).add(vec3(.243,.294,.316).mul(raw.g.mul(raw.g))).add(raw.mul(vec3(.137,.098,.088)));
    const relief=mix(mix(mix(raw,weathered,species(3)),concrete,noon.mul(species(5))),graphite,grove.mul(species(2).add(species(0)).min(1)));
    const paint=mix(mix(lit0,vec3(.46,.135,.035).mul(mix(.7,1.25,fleck)),noon.mul(species(5)).mul(spall).mul(.5)),relief,mapped);
    const mid=mix(mid0,relief.mul(vec3(.68,.55,.5)),mapped);
    const deep=mix(u.ink,mid,mapped.mul(.294).add(.096).mul(mix(1,.192,noon))),low=mix(u.shade,mid,mapped.mul(.43).add(.15).mul(mix(1,.356,noon)));
    const crack=texture(tex.cracks,fract(domain.mul(.29).add(seed))).r;
    // The inside of a broken block. Aggregate in masonry, long fibres in
    // timber, dark conchoidal glass. Never one flat field of bright paint.
    const raw0=this.cut.element(id),masonry=species(3).add(species(4)).add(species(5)).add(species(10)).min(1);
    const inner=texture(tex.inkB,domain.mul(vec2(.71,.64)).add(seed.yx)).g;
    const grit0=smoothstep(.56,.7,fleck.mul(.72).add(marks.r.mul(.28)));
    const body0=mix(raw0,mid0.mul(1.32),mix(.44,.07,wood)).mul(mix(.6,1.04,smoothstep(.2,.78,inner.mul(.6).add(rub.mul(.4)))));
    const cored=body0.mul(mix(1,mix(.55,1,line),wood)).mul(mix(1,mix(.8,1,line),masonry)).add(body0.mul(grit0.sub(.35)).mul(masonry).mul(.42));
    const ripple=sin(length(varying(positionGeometry,'vConch').xy.add(seed.sub(3))).mul(19).add(inner.mul(5))).mul(.5).add(.5);
    const seamHot=smoothstep(.085,.006,abs(vi.x)).mul(smoothstep(.34,.66,inner)).add(smoothstep(.02,.002,abs(vi.x)).mul(.5));
    const glassIn=mix(vec3(.021,.013,.031),vec3(.128,.079,.137),ripple.mul(.42).add(inner.mul(.5))).add(u.glow.mul(seamHot).mul(.86));
    const interior=mix(cored,glassIn,species(6));
    // The domain is in metres in the original board's frame. Both
    // children of a cut sample the parent coordinates. Fibre direction
    // follows the grain axis the joiner gave each beam.
    const enamel=species(1),stone=masonry.mul(species(4).mul(-.84).add(1));
    const timber=wood.mul(mapped.oneMinus()).mul(species(7).mul(-.74).add(1));
    const hiFalloff=smoothstep(30,4,length(cameraPosition.sub(positionWorld))).toVar();
    const map=texture(tex.cutstone,domain.mul(vec2(.42,.409)).add(seed)).toVar();
    const fineMap=texture(tex.cutstone,domain.mul(vec2(1.234,1.148)).add(seed.yx)).toVar();
    const cuts=clamp(map.g.add(fineMap.g.mul(.46)),0,1).toVar();
    const fibres=map.b.mul(.76).add(fineMap.b.mul(.24));
    const lacquer=step(abs(u.world),.025);
    const stainFoot=smoothstep(.004,.13,abs(vi.x)).oneMinus().mul(mapped.oneMinus());
    const roughness=clamp(cuts.mul(.76).add(stainFoot.mul(.31)).add(map.r.oneMinus().mul(.35)),0,1);
    const scuff=clamp(smoothstep(.532,.32,fibres.add(stain.mul(.082)).sub(stainFoot.mul(.108))),0,1);
    const exposure=clamp(enamel.mul(.32).add(met.mul(.18)).add(tissue.mul(.38))
      .add(paver.mul(.029)).add(species(2).mul(.033)).add(wood.mul(.034)),0,.48);
    const ambientYard=smoothstep(5.4,1.4,positionWorld.y).mul(smoothstep(.15,-4.0,positionWorld.z));
    const back=mix(.33,1,lacquer).mul(exposure)
      .mul(mix(1,.64,ambientYard.mul(lacquer))).mul(mix(1,.36,mapped));
    // Fine relief uses a world-space surface gradient. Zero the response
    // at silhouettes, thin details and grazing distances before minification.
    const height=map.r.mul(.014).add(fineMap.r.mul(.003)).sub(cuts.mul(.005)).mul(stone)
      .add(fibres.mul(timber).mul(.0042)).toVar();
    const dxP=dFdx(positionWorld),dyP=dFdy(positionWorld);
    const sideX=cross(dyP,Nw),sideY=cross(Nw,dxP),det=dot(dxP,sideX);
    const gradient=sideX.mul(dFdx(height)).add(sideY.mul(dFdy(height))).mul(sign(det)).div(max(abs(det),.0000009));
    const reliefN=normalize(Nw.sub(clamp(gradient,-.217,.217).mul(hiFalloff).mul(.613)));
    const gloss=clamp(par.w.mul(mix(.49,1.14,rub)).add(crystal.mul(.5)).add(met.mul(.55)),0,1);
    const face=this.shade({N:reliefN,uv:domain,line,mid,lit:paint,low:[deep,low],edge:abs(vi.x),cutCol:interior,cut,burn:heat,heat:hh,hot:float(0),back,filter:mix(1,.28,mapped),lineAmt:par.z.mul(mix(1,.16,mapped)).add(mapped.mul(species(3)).mul(.664)),gloss,seed});
    // Broken lithographic lines, a dark lip and a thin abraded highlight.
    const active=hiFalloff.mul(smoothstep(.64,.07,heat)).mul(cut.oneMinus()).toVar();
    const tooth0=mix(.58,1.36,map.r).mul(mix(.77,1.25,fineMap.r));
    const seam=stainFoot.mul(.26).add(smoothstep(.018,.004,abs(vi.x)).mul(.4));
    const edgePressure=clamp(seam.mul(.89).add(cuts.mul(.98)).add(smoothstep(.37,.23,map.r).mul(.32)),0,.94);
    const shadeRock=mix(face.mul(tooth0),u.ink,edgePressure);
    const wetEdge=pow(max(dot(reliefN,normalize(normalize(cameraPosition.sub(positionWorld)).add(u.sun))),0),43)
      .mul(roughness.oneMinus()).mul(smoothstep(.04,.82,this.shadowNode.x)).mul(.178);
    const baseRock=shadeRock.add(u.bone.mul(wetEdge));
    const carvedStone=mix(face,baseRock,stone.mul(active).mul(.90));
    const dry=face.mul(mix(.68,1.32,fibres));
    const nib=smoothstep(.515,.43,fibres).mul(.72);
    const glaze=mix(dry,u.ink,nib);
    const scratch=smoothstep(.61,.784,stain.mul(.61).add(fleck.mul(.416))).mul(scuff).mul(mix(1,.473,grove));
    const wornWood=mix(glaze,mix(vec3(.315,.106,.032),vec3(.954,.441,.128),stain),scratch);
    const c00=mix(carvedStone,wornWood,timber.mul(active));
    // Lime shows through the breaks on the outer skin of an arcade.
    // The stain is in material coordinates, so it cannot slide as it falls.
    const exposed=smoothstep(.717,.814,stain.mul(.691).add(fleck.mul(.582)));
    const hairline=smoothstep(.47,.83,crack).mul(smoothstep(.361,.617,fleck)).mul(.68);
    const lime=mix(c00.mul(vec3(1.12,.961,.821)),c00.mul(vec3(1.67,1.92,1.93)),exposed.mul(.714)).mul(hairline.oneMinus());
    const rust=smoothstep(.55,.69,stain.mul(.79).add(fleck.mul(.362)));
    const copper=mix(c00,c00.mul(vec3(1.21,.48,.22)),rust);
    const salt=mix(mix(c00,lime,species(5)),copper,met);
    const c0=mix(c00,salt,noon.mul(active));
    const crown=mix(1,1.45,met.mul(lacquer));
    const c=c0.mul(crown);
    const fractured=stress.x.add(stress.y.mul(.53));
    const normalCrack=smoothstep(.56,.74,crack).mul(smoothstep(.18,.81,fractured.add(rub.mul(.35))));
    const spot=local.sub(wound.xyz);
    const range=length(spot).div(abs(wound.w).add(.006)),dx0=spot.x.add(spot.z.mul(.718)),dy0=spot.y.add(spot.z.mul(.37));
    const turn=vi.z.mul(37),dx=dx0.mul(cos(turn)).sub(dy0.mul(sin(turn))),dy=dx0.mul(sin(turn)).add(dy0.mul(cos(turn)));
    const radial=texture(tex.cracks,vec2(dx,dy).mul(.294).div(abs(wound.w).add(.009)).add(.5)).r;
    const hit=clamp(step(.005,wound.w).mul(smoothstep(1.79,.082,range)).mul(radial.mul(2.3).add(smoothstep(.33,.06,range))),0,1);
    const scarred=mix(c,u.ink,max(hit,normalCrack.mul(.85)));
    // A fresh metal fold can catch the sun along a torn edge. A highly
    // stressed panel must never become a white self-illuminated surface.
    const metalRim=smoothstep(.92,.999,abs(dot(Nw,normalize(u.sun.add(normalize(cameraPosition.sub(positionWorld)))))));
    const torn=max(hit.mul(.54),normalCrack.mul(.83));
    const metalSpark=smoothstep(.438,.883,fractured).mul(met).mul(smoothstep(.45,.72,rub))
      .mul(torn.add(.118)).mul(metalRim.mul(.41).add(.124));
    const wire=texture(tex.cracks,fract(local.xy.mul(.343).add(local.zx.mul(vec2(.118,.246))).add(vec2(.55,.54)))).r;
    const voltage=clamp(mod(stress.z.add(.0001),16).sub(.00012).mul(3),0,1);
    const jump=smoothstep(.075,.421,wire.add(crack.mul(.447)));
    const lightning=voltage.mul(jump.mul(1.32).add(smoothstep(.72,.928,fractured.add(stain.mul(.77))).mul(.179)).add(.056));

    const patina=smoothstep(.53,.71,stain.add(fleck.mul(.2))).mul(smoothstep(1.77,-.16,positionWorld.y)).mul(rock).mul(step(abs(u.world),.1)).mul(paver.mul(-.33).add(.38));
    // Small areas of the dry grain interrupt the colour blocks on timber,
    // joinery and paving. Leave the large plaster panels quiet.
    const temple=step(abs(u.world),.02);
    const pressure=smoothstep(.531,.362,stain.mul(.214).add(fleck.mul(.32)).add(line.mul(.466)));
    const hatch=clamp(pressure.mul(mix(.249,.415,wood)).mul(temple),0,.61);
    const cutLight=smoothstep(.683,.78,rub).mul(wood.add(met)).mul(temple).mul(smoothstep(.63,.91,line));
    const carved=mix(scarred,u.ink,hatch).add(u.rim.mul(cutLight).mul(.089));
    const moss=mix(carved,carved.mul(vec3(.46,.66,.3)),patina);
    const reflection=pow(dot(normalize(cameraPosition.sub(positionWorld)),Nw).abs().oneMinus(),4);
    const glass=crystal.mul(max(reflection,smoothstep(.845,.983,abs(dot(Nw,normalize(u.sun.add(vec3(-.32,.764,.89)))))))).mul(mix(.27,.8,stain));
    const colour=moss.add(u.rim.mul(glass)).add(mix(u.rim,u.bone,.49).mul(metalSpark)).add(vec3(.28,1.12,1.77).mul(lightning));
    const lamp=species(13).mul(mix(float(1),smoothstep(.17,.49,mappedColour.r.sub(mappedColour.b)).mul(smoothstep(.31,.62,mappedColour.g)),mapped));
    const dLine=abs(dot(local,slit.xyz).sub(slit.w));
    const split=step(.45,dot(slit.xyz,slit.xyz));
    const filament=split.mul(smoothstep(.17,.81,hh)).mul(smoothstep(.085,.009,dLine.add(fleck.mul(.019))));
    const fibresOut=smoothstep(.026,.008,dLine.add(fibres.mul(.019)).sub(cuts.mul(.009)));
    const nick=split.mul(wood).mul(fibresOut).mul(cut.oneMinus());
    const newWood=mix(vec3(.46,.172,.047),vec3(1.57,.869,.397),smoothstep(.18,.75,fibres.add(fleck.mul(.32))));
    const blackening=length(local.sub(carbon.xyz)).div(carbon.w.add(.007));
    const soot=step(.001,carbon.w).mul(smoothstep(1.47,.055,blackening.add(stain.sub(.56).mul(.63))));
    const bambooInk=grove.mul(species(7)).mul(cut.oneMinus());
    const sliver=smoothstep(.861,.94,abs(dot(Nw,normalize(cameraPosition.sub(positionWorld)))).oneMinus());
    const bleached=mix(colour.mul(vec3(.23,.28,.36)),u.bone,sliver.mul(.73).mul(smoothstep(.139,.52,stain)));
    const washed=mix(colour,bleached,bambooInk);
    const openCut=mix(mix(washed,vec3(.024,.011,.018),soot.mul(.92)),newWood.mul(mix(.72,1.12,map.r)),nick.mul(heat.oneMinus()));
    const glowEdge=mix(vec3(1.96,.114,.014),vec3(3.11,1.61,.484),smoothstep(.124,.025,dLine.add(fleck.mul(.036))));
    const obsidian=step(abs(u.world.sub(3)),.03);
    const plane=local.xz.add(local.yx.mul(vec2(.081,.922))).mul(vec2(.173,.119)).add(seed);
    const grit=texture(tex.fault,plane).rgb;
    const fractureGlow=smoothstep(.107,.426,grit.r.sub(grit.g));
    const proximity=smoothstep(18,.68,length(positionWorld.xz.sub(u.magma.xz))).mul(u.magma.w);
    const crisp=smoothstep(.058,.009,abs(vi.x).add(fleck.sub(.5).mul(.043)));
    const accent=vec3(1.72,.075,.011).mul(fractureGlow).mul(proximity.add(.26));
    const vitreous=colour.mul(mix(.582,1.054,grit.r)).add(grit.mul(.297)).add(accent);
    const glassMask=obsidian.mul(max(crystal,paver));
    const muscovite=mix(vec3(.009,.006,.014),vec3(.103,.052,.129),rub.mul(.74).add(reflection.mul(.38)));
    const temper=mix(openCut,muscovite.add(grit.mul(.438)),obsidian.mul(crystal).mul(cut).mul(.891));
    const baseGlass=mix(temper,vitreous,glassMask.mul(cut.oneMinus()));
    const pigmented=Fn(()=>{
      const colour=baseGlass.toVar();
    // Light from the actual river reaches the undersides of the arches.
    // On a new fracture the brilliant lip falls back to the reflected light.
    If(u.world.greaterThan(2.5),()=>{
      const bed=radiance(positionWorld).toVar();
      const axis=normalize(vec3(bed.x,bed.z.negate(),.032));
      const lamp=clamp(dot(axis,Nw).mul(.71).add(.32),.012,1);
      const hot=smoothstep(13,-.51,bed.y).mul(smoothstep(17,.54,bed.z)).mul(lamp);
      const flick=sin(positionWorld.z.mul(.72).add(u.time.mul(2.81))).mul(.086).add(.939);
      const line=abs(local.y.sub(local.x.mul(.624)).add(local.z.mul(.072)).add(seed.x.mul(16)));
      const throat=smoothstep(.063,.014,line.add(fleck.sub(.5).mul(.03))).mul(crystal);
      const glow=hot.mul(flick).mul(.267).add(crisp.mul(hot).mul(.187));
      const shine=pow(reflection,.57).mul(smoothstep(.77,.34,stain)).mul(.346);
      const hotCut=smoothstep(.06,.98,hh).mul(max(cut.mul(.142),crisp)).mul(crystal);
      const spark=mix(vec3(.916,.082,.004),vec3(2.83,.73,.052),crisp);
      const light=vec3(1.15,.134,.016).mul(glow).add(vec3(1.284,.069,.011).mul(throat))
        .add(vec3(.354,.151,.366).mul(shine)).add(spark.mul(hotCut));
      colour.addAssign(light.mul(glassMask));
    });
    return colour;
    })();
    const point=species(12);
    const sheen=clamp(dot(Nw,u.sun).mul(.63).add(.41).add(rub.sub(.38).mul(.591)),0,1);
    const shard=mix(vec3(.009,.004,.014),vec3(.104,.049,.098),sheen);
    const redFissure=max(cut,fractureGlow.mul(.95)).mul(.57).add(cut.mul(.51));
    const core=smoothstep(1.72,.075,local.y.add(fleck.sub(.4).mul(.61)));
    const opening=smoothstep(.41,.74,stain.add(fleck.mul(.21))).mul(smoothstep(.19,.57,sheen));
    const glassy=shard.mul(.66).add(u.rim.mul(reflection.mul(.324))).add(vec3(2.691,.19,.013).mul(redFissure))
      .add(mix(vec3(.448,.014,.007),vec3(4.16,.81,.027),opening).mul(core));
    const wick=cos(local.y.mul(117)).mul(.5).add(.5);
    const lampLight=mix(vec3(1.383,.318,.058),vec3(2.07,.987,.278),smoothstep(.391,.018,abs(local.y)).mul(.75).add(wick.mul(.217)));
    const surface=mix(mix(mix(pigmented,lampLight,lamp),glowEdge,filament),glassy,point);
    // A violet line runs along the edges the hand has seized. A warm
    // inside stroke takes over during the flight, up to actual impact.
    const loose=step(63.5,stress.z),band=mod(stress.z,64);
    const captive=step(15,band),flung=step(31,band);
    const pressureEdge=abs(vi.x);
    const tornTip=smoothstep(.28,.663,rub);
    const wisp=sin(u.time.mul(4.69).sub(positionWorld.y.mul(2.16)).add(seed.x));
    const margin=mix(.026,.057,flung).mul(tornTip.mul(1.16).add(.551)).mul(wisp.mul(.211).add(.96));
    const gilding=max(smoothstep(margin,.0001,pressureEdge),smoothstep(.41,.86,reflection).mul(.677));
    const gleam=mix(vec3(.339,.167,1.121),vec3(2.457,.803,.113),flung);
    const scallop=mix(gleam,vec3(1.81,1.23,.71),smoothstep(.89,1,gilding).mul(.744));
    const dragMask=smoothstep(.299,.719,stain.add(fleck.mul(.157)).add(wisp.mul(.097)));
    const gold=scallop.mul(gilding.mul(dragMask.mul(.734).add(.34)).add(mix(.019,.049,flung))).mul(captive);
    // Steel and stone stretching into the rift catch a broken gold edge.
    const intake=smoothstep(.28,.96,varying(falloff)).mul(smoothstep(.037,.19,varying(length(p1.xyz.sub(p0.xyz)))));
    const glint=vec3(1.66,.301,.034).mul(intake).mul(gilding.add(.067)).mul(tornTip.add(.59));
    const alive=surface.add(gold).add(glint);
    const nd = length(cameraPosition.sub(positionWorld)); const cc = Fn(() => { const brush=texture(tex.inkB,uv().mul(.6)).r;
      // Dissolving: the surface tears along the dry grain, with a hot lip.
      const tooth=stain.mul(.58).add(fleck.mul(.42)),front=vMelt.mul(1.18).sub(.12);
      Discard(vMelt.greaterThan(.008).and(tooth.lessThan(front)));
      const lip=smoothstep(.13,.02,tooth.sub(front)).mul(step(.008,vMelt));
      const leaving=mix(mix(alive,u.ink,smoothstep(0,.4,vMelt).mul(.82)),u.glow.mul(1.7),lip.mul(.86));
      const thin=max(species(7),tissue);
      // The space between the lens and the warrior is kept open. A brushy
      // cut-away takes over where the shoulder cannot retreat any farther.
      const target=u.guard.xyz.sub(cameraPosition),path=positionWorld.sub(cameraPosition);
      const depth=dot(path,target).div(max(.031,dot(target,target)));
      const diff=path.sub(target.mul(depth));
      const corridor=length(diff.mul(vec3(1,.679,1)));
      // A cone with its point at the camera keeps an unbroken stalk at the
      // side of the picture, even if its base is right next to the lens.
      // Standing floors never use the wide aperture. Keep the foot of a
      // fallen beam too, so its contact with the ground stays readable.
      const wide=loose.mul(smoothstep(-.96,-.64,positionWorld.y.sub(u.guard.y)));
      const clear=mix(.091,.73,clamp(depth,0,1));
      const nearWide=clamp(depth,0,.53).mul(min(length(target),4.38)).mul(1.34)
        .mul(float(1).sub(smoothstep(.48,.87,depth))).mul(float(1).sub(thin));
      const width=max(clear,nearWide.mul(wide));
      const hidden=step(.003,depth).mul(step(depth,.891)).mul(u.guard.w);
      Discard(corridor.lessThan(width.add(brush.mul(.095)).mul(hidden)));
      const retreat=mix(mix(.581,.898,wide),mix(.191,.551,grove),thin).add(brush.mul(mix(.316,.071,thin)));
      Discard(nd.lessThan(retreat.mul(u.guard.w)));return leaving; })();
    return this.finish(m, cc, Nw);
  }

  // regular meshes (ground, player, props) share the same look
  meshMaterial({ mid = '#884466', lit = '#ffaa88', tex: ch = 1, scale = 0.35, line = 0.6, gloss = 0, map = null, skinned = false, triplanar = false, side = THREE.FrontSide, mask = 1, hot = null, wet = null, midN = null, litN = null, low = null, own = false } = {}) {
    const m = new THREE.MeshBasicNodeMaterial({ side }), T = this.tex;
    const Nw = normalize(normalWorld.mul(side === THREE.DoubleSide ? faceDirection : 1));
    let UV = uv();
    if (triplanar) { const a = abs(Nw), P = positionWorld; UV = select(a.y.greaterThan(max(a.x, a.z)), P.xz, select(a.x.greaterThan(a.z), P.zy, P.xy)); }
    const t = texture(T.inkA, UV.mul(scale)), line_ = ch === 0 ? t.r : ch === 1 ? t.g : ch === 2 ? t.b : float(1);
    const uM = uniform(col(mid)), uL = uniform(col(lit)); m.userData.mid = uM; m.userData.lit = uL;
    let cm = uM, cl = uL;
    if (map) { const s = texture(map, uv()); cm = map.userData?.mid ? map.userData.mid(s) : s.rgb; cl = map.userData?.lit ? map.userData.lit(s) : s.rgb.mul(1.5); }
    if (midN) { cm = midN; cl = litN; }
    const c = this.shade({ low, own, N: Nw, uv: UV, line: line_, mid: cm, lit: cl, edge: float(9), cutCol: vec3(0), cut: float(0), burn: float(0), heat: float(0), hot: hot ?? float(0), lineAmt: float(line), gloss: float(gloss), seed: vec2(0.13, 0.71) });
    return this.finish(m, wet ? wet(c, Nw) : c, Nw, mask);
  }
}
