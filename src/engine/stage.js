import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, int, lightShadowMatrix, pass, mrt, output, normalView, texture, uniform, vec2, vec3, vec4, float, screenUV, screenSize, screenCoordinate, mix, smoothstep, step, abs, max, min, dot, length, atan, sin, cos, fract, floor, clamp, select, positionWorld, cameraPosition, normalize, asin, uv, perspectiveDepthToViewZ, cameraNear, cameraFar, luminance, pow, fwidth, positionLocal, mod, sign, exp, renderOutput, interleavedGradientNoise,
} from 'three/tsl';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { Ink } from './ink.js';

const C = (h) => new THREE.Color(h);
const sunV=new THREE.Vector3(),sunD=new THREE.Vector3();

// Renderer, sun, sky and the final print pass (outlines, impact frames, paper)
export class Stage {
  constructor(canvas) {
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NoToneMapping; this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.atmosphere=new THREE.Scene();
    this.renderer.setClearColor(0,0);
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.12, 900);
    this.sun = new THREE.DirectionalLight('#fff', 1); this.sun.castShadow = true; this.sun.shadow.mapSize.set(4096, 4096);
    const s = this.sun.shadow; s.bias = -0.00005; s.normalBias = 0.04; s.radius = 1.5; this.shadowSize = 52;
    this.scene.add(this.sun, this.sun.target);
    this.ink = new Ink(this.sun); this.sunDir = new THREE.Vector3(0.5, 0.6, 0.4).normalize();
    this.fx = {
      impact: uniform(0), impactC: uniform(new THREE.Vector2(0.5, 0.5)), impactSeed: uniform(0), mode: uniform(0), split: uniform(0), vig: uniform(1), speed: uniform(0), warp: uniform(0), warpC: uniform(new THREE.Vector2(0.5, 0.5)), warpR: uniform(0.2),
      path:uniform(0),inAir:uniform(C('#ffcc7b')),worldCamera:uniform(this.camera.matrixWorld),glow:uniform(.62),rays:uniform(0),raysC:uniform(C('#fff')),sunAt:uniform(new THREE.Vector2(.5,.5)),sky:uniform(0),
      detail:uniform(1),exposure:uniform(1),grain:uniform(.055),tanHalf:uniform(.55),eyeRotation:uniform(new THREE.Matrix3()),sunView:uniform(new THREE.Vector3()),wellDepth:uniform(1000),absorb:uniform(0),coreR:uniform(0),dark: uniform(0), slow: uniform(0), a: uniform(C('#0d0a1a')), b: uniform(C('#e02b5a')), c: uniform(C('#f3e6d0')), lineW: uniform(1.25), time: uniform(0), asp: uniform(16 / 9), fade: uniform(0), focus: uniform(0), focusD: uniform(12), rim: uniform(1.2), soleY: uniform(2), soleS: uniform(0.1), soleW: uniform(0),
    };
  }
  async init() {
    await this.renderer.init();
    if (!this.renderer.backend.isWebGPUBackend) throw new Error('webgpu');
    await this.ink.load(); this._sky(); this._post();
  }
  _sky() {
    const { u, tex } = this.ink;
    this.sky = {
      top: uniform(C('#e02b5a')), low: uniform(C('#e02b5a')), sunC: uniform(C('#f3e6d0')), sunDir: uniform(new THREE.Vector3(0, 0.3, -1).normalize()), sunR: uniform(0.2), cloudA: uniform(C('#ff6b2c')), cloudB: uniform(C('#ff8a4a')), cloudC: uniform(C('#d64a1e')), cloudH: uniform(0.3), cloudY: uniform(-0.03), cloudOn: uniform(1), eyes: uniform(0), ridge: uniform(C('#3a1d3a')), ridge2: uniform(C('#6b2040')), ridgeH: uniform(0.08), stripes: uniform(0), stripeC: uniform(C('#0d0a1a')), peaks:uniform(0),veins: uniform(0),
    };
    Object.assign(this.sky,{soft:uniform(0),shift:uniform(0),halo:uniform(0),haloC:uniform(C('#fff')),deep:uniform(0)});
    const k = this.sky, m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false });
    m.colorNode = Fn(() => {
      const d = normalize(positionWorld.sub(cameraPosition)), az = atan(d.x, d.z.negate()).div(6.28318), el = asin(clamp(d.y, -1, 1));
      const n = texture(tex.inkB, vec2(az.mul(6), el.mul(1.6))).level(0).toVar(), n2 = texture(tex.inkB, vec2(az.mul(23), el.mul(7))).level(0);
      const c = mix(k.low, k.top, smoothstep(float(.47).sub(k.soft), float(.53).add(k.soft), el.mul(1.2).add(k.shift).add(n.g.mul(mix(.35,.16,k.soft.mul(2).min(1)))))).toVar();
      // radiating ink wedges
      const sd = k.sunDir, r = normalize(vec3(sd.z, 0, sd.x.negate())), up = normalize(vec3(sd.y.mul(sd.x).negate(), float(1).sub(sd.y.mul(sd.y)), sd.y.mul(sd.z).negate()));
      const px = dot(d, r), py = dot(d, up), ang = atan(py, px), rad = length(vec2(px, py)), front = step(0, dot(d, sd));
      const wedge = sin(ang.mul(17).add(sin(ang.mul(5)).mul(2.2))).add(n2.g.sub(0.5).mul(0.35));
      c.assign(mix(c, k.stripeC, smoothstep(0.86, 0.9, wedge.sub(smoothstep(0.95, 0.35, rad).mul(0.8))).mul(k.stripes).mul(front)));
      const tremor=sin(az.mul(37).add(u.time.mul(.33))).mul(.0079);
      const eye=texture(tex.eyes,vec2(az.mul(3).add(.08).add(u.time.mul(.0018)).add(tremor),el.mul(.941).add(.056).add(tremor).add(n.g.mul(.009)))).level(0);
      // Thick and dark overhead, burning along the horizon.
      const smoke=mix(vec3(1.12,1.02,.9),vec3(.36,.24,.42),smoothstep(.02,.62,el.add(n.g.sub(.5).mul(.16))));
      c.assign(mix(c, eye.rgb.mul(mix(vec3(1),smoke,k.deep)), k.eyes));
      // the great sun, and the air it lights
      const wide=length(vec2(px,py));
      const corona=pow(max(float(1).sub(wide.sub(k.sunR).max(0).mul(1.55)),0),3.2).mul(front).mul(k.halo).mul(n.g.mul(.3).add(.85));
      c.assign(mix(c,k.haloC,corona.mul(.72).min(1)));
      const sr = length(vec2(px, py)).add(n2.g.sub(0.5).mul(0.0035));
      const disc = smoothstep(k.sunR.add(0.0015), k.sunR.sub(0.0015), sr).mul(front);
      const dryBrush=step(abs(u.world.sub(2)),.031);
      const scratch = smoothstep(0.82, 0.86, texture(tex.inkB, vec2(px.mul(1.7), py.mul(5))).r).mul(mix(.22,.081,dryBrush));
      c.assign(mix(c, mix(k.sunC, k.top, scratch), disc));
      // cloud banks, two depths
      const cl = (rep, h, y0, sp, dim) => {
        const v = el.sub(y0).div(h), t = texture(tex.clouds, vec2(az.mul(rep).add(u.time.mul(sp)), clamp(v, 0.004, 0.996))).level(0).r, on = step(0.13, t).mul(step(v, 1)).mul(k.cloudOn);
        const light=mix(k.cloudA,k.cloudB,smoothstep(.576,.628,t));
        const bank=mix(k.cloudC,light,smoothstep(.313,.461,t));
        const body=mix(bank,bank.mul(mix(.75,1.104,t)).mul(mix(1,.41,smoothstep(.14,.27,t).mul(smoothstep(.39,.308,t)))),k.peaks);
        c.assign(mix(c, mix(body, k.low, dim), on));
      };
      cl(6, k.cloudH.mul(1.3), k.cloudY.add(0.05), 0.0021, mix(.62,.274,k.peaks));
      cl(8, k.cloudH, k.cloudY, 0.004, float(0));
      // far ridges
      const rg = (f, h, cc, s) => { const a = texture(tex.inkB, vec2(az.mul(f).add(s), 0.31)).level(0).g.sub(0.35), b = texture(tex.inkB, vec2(az.mul(f * 5).add(s), 0.77)).level(0).b.sub(0.5); c.assign(mix(c, cc, smoothstep(0.002, -0.002, el.sub(a.mul(h).add(b.mul(h).mul(0.3)))))); };
      rg(1, k.ridgeH.mul(1.6), k.ridge2, 0.2); rg(2, k.ridgeH, k.ridge, 0.6);
      // Preserve the printed pagodas, treetops and negative space at the skyline.
      const ranges=texture(tex.peaks,vec2(az.mul(3).add(.421).add(cameraPosition.x.mul(.00054)),el.mul(1.082).add(.454).add(cameraPosition.y.mul(.00141)))).level(0).r;
      const shade=ranges.add(n2.g.sub(.5).mul(.086));
      const tier=mix(shade,floor(shade.mul(5.6)).div(5.6),.48);
      const mist=mix(k.ridge,mix(k.ridge2,k.cloudA,.473),pow(clamp(tier,.001,1),1.347));
      c.assign(mix(c,mist,k.peaks.mul(smoothstep(.965,.912,ranges))));
      // lightning veins on the paper sky
      const vv = abs(texture(tex.inkB, vec2(az.mul(2.3), el.mul(0.9).add(n.g.mul(0.08)))).level(0).b.sub(0.5));
      c.assign(mix(c, k.sunC, smoothstep(0.004, 0.001, vv).mul(k.veins).mul(smoothstep(0.15, 0.5, el))));
      // The well darkens a real sky in every world. The articulated lids
      // and pupils render in front of the ink, at their own distances.
      const darkness=u.eclipse.mul(smoothstep(.016,.321,el.add(n.g.mul(.132)))).mul(k.eyes.oneMinus());
      const night=mix(c,eye.rgb.mul(vec3(.662,.423,.697)),darkness.mul(.927));
      return night.add(night.mul(vec3(.75,.8,1.25)).add(vec3(.05,.055,.12)).mul(u.flash));
    })();
    m.mrtNode = mrt({ normal: vec4(0.5, 0.5, 1, 0) }); m.fog = false;
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(700, 48, 32), m); this.skyMesh.frustumCulled = false; this.skyMesh.renderOrder = -1; this.scene.add(this.skyMesh);
  }
  _post() {
    const { tex, u } = this.ink, f = this.fx;
    const sp = pass(this.scene, this.camera, { samples: 4 }); this.scenePass = sp;
    sp.setMRT(mrt({ output, normal: vec4(normalView.mul(0.5).add(0.5), 0) }));
    // A normalized eight-bit attachment stores normals, edge pressure and coverage.
    // Keep the colour attachment in floating point for fire, gold and lightning.
    sp.getTexture('normal').type=THREE.UnsignedByteType;
    const air=pass(this.atmosphere,this.camera,{samples:0});air.name='Air and light';
    this.airPass=air;
    const airT=air.getTextureNode('output');
    const cT = sp.getTextureNode('output'), nT = sp.getTextureNode('normal'), dT = sp.getTextureNode('depth');
    // the warrior gets a plate of his own, so nothing on the page can swallow him
    const lay = new THREE.Layers(); lay.set(2); const hp = pass(this.scene, this.camera, { samples: 0 }); hp.setLayers(lay); this.heroPass = hp;
    const hC = hp.getTextureNode('output'), hD = hp.getTextureNode('depth'), hM = (p) => step(hD.sample(p).r, 0.99999);
    const vz = (p) => perspectiveDepthToViewZ(dT.sample(p).r, this.uNear, this.uFar).negate();
    this.uNear = uniform(0.12); this.uFar = uniform(900);
    this.post = new THREE.RenderPipeline(this.renderer);
    // Only what is hotter than paper glows: flame, lava, lightning, an edge.
    const bright=Fn(()=>vec4(cT.rgb.mul(airT.a.oneMinus()).add(airT.rgb),1))();
    const halo=this.halo=bloom(bright,1,.62,1);
    halo.highPassFn=({input})=>Fn(()=>{const c=input.rgb.toVar(),m=max(c.r,max(c.g,c.b));return vec4(c.min(2.9).mul(smoothstep(1.12,2.3,m)),1)})();
    const haloT=halo.getTextureNode(),drawHalo=halo.updateBefore;
    halo.updateBefore=function(frame){if(f.glow.value>.001)return drawHalo.call(this,frame)};
    // The first draw creates the light's depth map. Give the post pass
    // a correctly typed one-texel receiver until that draw finishes.
    const blank = new THREE.DepthTexture(1,1);
    blank.compareFunction=THREE.LessEqualCompare;
    blank.minFilter=blank.magFilter=THREE.LinearFilter;
    const first=new THREE.RenderTarget(1,1,{depthTexture:blank});
    this.renderer.initRenderTarget(first);
    this.sunProbe=texture(blank);this.emptyProbe=first;
    const print = Fn(() => {
      const px = vec2(1).div(screenSize), p0 = screenUV, as = vec2(f.asp, 1);
      // gravity bends the page
      const wd = p0.sub(f.warpC).mul(as), wl = length(wd),rawZ=vz(p0),lensWeight=smoothstep(f.wellDepth.mul(.66),f.wellDepth.mul(1.04),rawZ), wa=f.warp.mul(lensWeight).mul(smoothstep(f.warpR.mul(3.31),f.warpR,wl))
        .mul(smoothstep(f.warpR.mul(.61),f.warpR.mul(1.224),wl)).mul(f.warpR.div(max(wl,.02)));
      const cs=cos(wa.mul(1.334)),sn=sin(wa.mul(1.334)), wr = vec2(wd.x.mul(cs).sub(wd.y.mul(sn)), wd.x.mul(sn).add(wd.y.mul(cs))).mul(float(1).sub(wa.mul(0.35)));
      const p = clamp(f.warpC.add(wr.div(as)), 0.001, 0.999).toVar();
      const base = cT.sample(p).toVar(), nm = nT.sample(p).toVar(), z = vz(p).toVar();
      // plate misregistration on hits
      const dirp = p.sub(f.impactC), off = dirp.mul(f.split);
      const c = vec3(cT.sample(p.add(off)).r, base.g, cT.sample(p.sub(off)).b).toVar();
      // Reconstruct view-space positions from depth and use actual receiver normals.
      // One short ring is for contact, a longer one for ambient occlusion.
      const viewRay=vec2(f.tanHalf.mul(f.asp),f.tanHalf.negate());
      const worldAt=(s,d)=>vec3(s.mul(2).sub(1).mul(viewRay),-1).mul(d);
      const N=normalize(f.eyeRotation.mul(nm.xyz.mul(2).sub(1))).toVar();
      const C0=worldAt(p,z).toVar(),occl=float(0).toVar();
      const height=screenSize.y.div(1080);
      const glow=vec3(0).toVar();
      const focusBlur=smoothstep(.0,1.25,abs(z.sub(f.focusD)).div(max(.91,z)).mul(3.5)).mul(f.focus);
      const tone=vec3(0).toVar(),mixN=float(0).toVar();
      If(f.detail.greaterThan(.29),()=>{
        for(let i=0;i<12;i++){
          const phi=i*2.39996323,dir=vec2(Math.cos(phi),Math.sin(phi)),span=i%2?.095:.43;
          const dPx=clamp(screenSize.y.mul(span*.54).div(z.add(.5)),1.8,67).mul(.41+.57*i/12);
          const tap=p.add(px.mul(dir).mul(dPx));
          const zd=perspectiveDepthToViewZ(dT.sample(tap).level(0).r,this.uNear,this.uFar).negate();
          const delta=worldAt(tap,zd).sub(C0),L=length(delta);
          const toward=max(float(0),dot(N,delta).sub(.0025).div(max(.001,L)).sub(.067));
          occl.addAssign(toward.mul(smoothstep(span*2.83,span*.13,L)));
          const sample=cT.sample(p.add(px.mul(dir).mul((i%3===0?3.2:i%3===1?9.6:18.7)).mul(height))).level(0).rgb;
          const light=max(sample.r,max(sample.g,sample.b));
          const bloom=smoothstep(.82,1.27,light).mul(mix(.39,1,smoothstep(.18,.82,length(sample.sub(luminance(sample))))));
          glow.addAssign(sample.mul(bloom));
        }
        const shadow=float(0).toVar();
        for(let j=1;j<=4;j++){
          const src=C0.add(f.sunView.mul(.046*j));
          const tap=src.xy.div(src.z.negate()).div(viewRay).mul(.5).add(.5);
          const dz=perspectiveDepthToViewZ(dT.sample(tap).level(0).r,this.uNear,this.uFar).sub(src.z);
          shadow.assign(max(shadow,smoothstep(.009,.043,dz).mul(smoothstep(.37,.12,dz))));
        }
        const contact=shadow.mul(.37).mul(smoothstep(.025,.52,dot(N,f.sunView))).mul(smoothstep(18,6,z));
        const amount=clamp(occl.mul(.173).add(contact),0,.77).mul(nm.w).mul(smoothstep(68,28,z));
        c.assign(mix(c,c.mul(vec3(.33,.142,.27)),amount));
        c.addAssign(glow.mul(.0196));
      });
      c.mulAssign(float(1).sub(f.absorb.mul(lensWeight).mul(smoothstep(f.warpR.mul(4.3),f.warpR.mul(.81),wl)).mul(.92)));
      // drawn contour: broken, pressure varying with the hand
      const wob = texture(tex.inkB, p.mul(as).mul(2.3)).g, press = mix(.353,1.34,wob).mul(f.lineW).mul(screenSize.y.div(1080)).mul(mix(1, 0.62, smoothstep(12, 80, z)));
      const o = px.mul(press).toVar();
      const dz = float(0).toVar(), dn = float(0).toVar();
      for (const [x, y] of [[1, 1], [-1, 1]]) {
        const a = p.add(o.mul(vec2(x, y))), b = p.sub(o.mul(vec2(x, y))), za = vz(a), zb = vz(b);
        dz.addAssign(abs(za.add(zb).sub(z.mul(2))).div(z)); const na = nT.sample(a), nb = nT.sample(b);
        dn.addAssign(length(na.xyz.sub(nb.xyz)).mul(min(na.w, nb.w)));
      }
      const fadeN = smoothstep(110, 22, z), edge = max(smoothstep(0.035, 0.07, dz), smoothstep(0.55, 0.85, dn).mul(fadeN)).mul(smoothstep(0.1, 0.24, texture(tex.inkB, p.mul(as).mul(5.1)).b)).mul(smoothstep(230, 90, z));
      c.assign(mix(c, u.ink, edge.mul(max(nm.w, step(0.05, dz))).mul(0.93)));
      const hm = hM(p).toVar(), hcol = hC.sample(p).rgb.toVar(), hz = perspectiveDepthToViewZ(hD.sample(p).r, this.uNear, this.uFar).negate(), r1 = px.mul(f.rim).mul(screenSize.y.div(1080)).mul(mix(.66,1.26,wob)), o1 = float(0).toVar(), o2 = float(0).toVar();
      for (let i = 0; i < 8; i++) { const an = (i / 8) * 6.28318, dv = vec2(Math.cos(an), Math.sin(an)); o1.assign(max(o1, hM(p.add(r1.mul(dv))))); o2.assign(max(o2, hM(p.add(r1.mul(dv).mul(2.1))))); }
      const ring1 = o1.mul(hm.oneMinus()), ring2 = o2.mul(o1.oneMinus()).mul(hm.oneMinus());
      const leg = mix(float(1), smoothstep(0.0, 1.0, f.soleY.sub(p.y).div(f.soleS)), f.soleW), covered = step(0.42, leg.add(texture(tex.inkB, p.mul(as).mul(3)).g.sub(0.5).mul(0.35)));
      const occ = hm.mul(step(z.add(0.22), hz)).mul(covered), soft = step(nm.w, 0.5);
      const line=ring1.mul(mix(.21,.8,leg)).mul(smoothstep(.23,.59,wob));
      const need=smoothstep(.27,.045,luminance(c)),sunStroke=clamp(wob.add(.04),0,1);
      const edgeDye=mix(u.ink,mix(u.rim,u.bone,.41),need.mul(sunStroke).mul(leg));
      c.assign(mix(c,hcol.mul(mix(.65,.97,soft)),occ.mul(mix(.68,.96,soft))));
      c.assign(mix(c,u.ink,ring2.mul(.29).mul(leg)));c.assign(mix(c,edgeDye,line));
      // Smoke receives the scene depth, then lays a translucent ink wash
      // across surfaces. Let the boots disappear first in deep dust.
      const airSample=airT.sample(p).toVar();
      const inHole=smoothstep(f.coreR,f.coreR.mul(.86),wl).mul(step(.0005,f.coreR)).mul(smoothstep(f.wellDepth.mul(.72),f.wellDepth.mul(.9),z)).toVar();
      airSample.assign(airSample.mul(inHole.mul(.94).oneMinus()));
      const wash=float(1).sub(hm.mul(leg).mul(.72));
      c.assign(c.mul(float(1).sub(airSample.a.mul(wash))).add(airSample.rgb.mul(wash)));
      // A shallow focus option in the photo camera. Reject taps that would
      // bleed foreground silhouettes over a distant focal plane.
      If(f.focus.greaterThan(.001),()=>{
        for(let i=0;i<22;i++) {
          const theta=i*2.39996323,dv=vec2(Math.cos(theta),Math.sin(theta)).mul(Math.sqrt((i+.5)/22));
          const tap=p.add(px.mul(dv).mul(focusBlur).mul(height).mul(16));
          const dz=perspectiveDepthToViewZ(dT.sample(tap).level(0).r,this.uNear,this.uFar).negate();
          const ok=smoothstep(z.mul(.67),z.mul(.918),dz).add(.037);
          tone.addAssign(cT.sample(tap).level(0).rgb.mul(ok));mixN.addAssign(ok);
        }
        c.assign(mix(c,tone.div(max(.001,mixN)),smoothstep(.024,.434,focusBlur).mul(.972)));
      });
      // March a short segment in the *same* shadow map as the boards.
      // Orthographic projection means the step in light space is constant.
      // A falling tile cuts the shaft before its shadow reaches the floor.
      If(f.path.mul(f.detail).greaterThan(.0001),()=>{
        const worldCamera=f.worldCamera;
        const origin=worldCamera.mul(vec4(0,0,0,1)).xyz.toVar();
        const axis=worldCamera.mul(vec4(normalize(C0),0)).xyz.toVar();
        const span=min(length(C0),31).toVar(),stride=span.div(16);
        const M=lightShadowMatrix(this.sun);
        const S=M.mul(vec4(origin,1)).xyz.toVar(),D=M.mul(vec4(axis.mul(stride),0)).xyz.toVar();
        const jitter=interleavedGradientNoise(screenCoordinate.xy);
        const scattered=float(0).toVar();
        const air=axis.y.mul(stride).toVar();
        const depth=this.sunProbe;
        Loop({start:int(0),end:int(16),type:'int'},({i})=>{
          const n=float(i).add(jitter);
          const q=S.add(D.mul(n));
          const y=origin.y.add(air.mul(n));
          const open=depth.sample(vec2(q.x,q.y.oneMinus())).compare(q.z.sub(.00007)).r;
          const density=smoothstep(12,1.5,y).mul(smoothstep(.0,1.5,n));
          scattered.addAssign(open.mul(density));
        });
        const amount=scattered.mul(stride).mul(f.path).mul(mix(.37,1.0,pow(max(dot(axis,u.sun),0),2)));
        const mask=clamp(amount,0,.28).mul(smoothstep(.88,.27,luminance(c))).mul(mix(1,.21,hm));
        c.addAssign(f.inAir.mul(mask));
      });
      // shafts from the sun, broken by whatever stands before it
      If(f.rays.mul(f.detail).greaterThan(.004),()=>{
        const to=f.sunAt.sub(p),jit=interleavedGradientNoise(screenCoordinate.xy),sum=float(0).toVar();
        for(let i=0;i<14;i++){
          const s=p.add(to.mul(jit.add(i).div(14).mul(.96)));
          const inside=step(0,s.x).mul(step(s.x,1)).mul(step(0,s.y)).mul(step(s.y,1));
          const open=step(.99999,dT.sample(clamp(s,.001,.999)).level(0).r).mul(inside);
          sum.addAssign(open.mul(exp(length(s.sub(f.sunAt).mul(as)).mul(-3.1))));
        }
        const shaft=sum.div(14),mine=step(.99999,dT.sample(p).level(0).r);
        const band=mix(shaft,smoothstep(.02,.34,shaft).mul(.36),.42);
        c.addAssign(f.raysC.mul(band).mul(f.rays).mul(mix(smoothstep(4.5,34,z),float(.16),mine)).mul(mix(1,.2,hm)).mul(float(1.15).sub(luminance(c)).max(.12)));
      });
      c.addAssign(haloT.sample(p).rgb.mul(f.glow).mul(hm.mul(-.4).add(1)).mul(inHole.mul(.8).oneMinus()));
      // Brought forward by a little more than one radius, the near rim
      // draws the boundary that swallows nearby fragments. Retain actual
      // occlusion by the warrior and by scenery near the camera.
      If(f.coreR.greaterThan(.0005),()=>{
        const rn=wl.div(max(f.coreR,.0001)),ang=atan(wd.y,wd.x);
        const span=f.wellDepth.mul(f.warpR).mul(1.21);
        const shade=smoothstep(f.wellDepth.sub(span.mul(1.96)),f.wellDepth.sub(span.mul(1.36)),rawZ);
        const visibility=shade.mul(o2.oneMinus()).mul(smoothstep(.0005,.023,f.coreR));
        const flux=ang.add(u.time.mul(1.856)).add(rn.mul(2.4));
        const marks=sin(flux.mul(5).add(sin(ang.mul(13).sub(u.time)))).mul(.37).add(sin(flux.mul(29)).mul(.072)).add(.57);
        const pot=max(.008,px.y.div(f.coreR));
        const radius=rn.sub(marks.mul(.018));
        const inside=smoothstep(pot.add(1),pot.oneMinus(),radius);
        const gleam=smoothstep(pot.add(.064),.002,abs(radius.sub(1.01)));
        const gas=smoothstep(1.331,.935,radius).mul(smoothstep(.966,1.107,radius));
        const corona=mix(vec3(1.72,.158,.019),vec3(4.9,3.072,1.56),marks);
        const plasma=corona.mul(gleam).add(vec3(1.132,.178,.032).mul(gas).mul(marks.add(.1)));
        const colour=mix(c,vec3(.00074,.00018,.00126),inside).add(plasma);
        c.assign(mix(c,colour,visibility));
      });
      // speed lines / focus lines
      const q = p.sub(f.impactC).mul(as), a = atan(q.y, q.x), rr = length(q), sN = texture(tex.inkB, vec2(a.mul(1.9).add(f.impactSeed), 0.37)).r, sN2 = texture(tex.inkB, vec2(a.mul(5.3).add(f.impactSeed.mul(1.7)), rr.mul(0.12))).r;
      const ray = smoothstep(0.55, 0.62, sN2.mul(0.55).add(sN.mul(0.45)).add(smoothstep(0.25, 1.0, rr).mul(0.42)).sub(0.32));
      c.assign(mix(c, u.ink, ray.mul(f.speed).mul(smoothstep(0.32, 0.75, rr)).mul(o2.oneMinus())));
      // impact frame: the picture collapses to two or three inks
      const L = luminance(c), th = smoothstep(0.1, 0.14, L), wedge = smoothstep(0.5, 0.54, sN.mul(0.7).add(sN2.mul(0.45)).add(smoothstep(0.0, 0.5, rr).mul(0.12)));
      const isObj = nm.w, bg = mix(f.b, f.a, wedge), neg = mix(f.c, f.a, th), core = smoothstep(0.22, 0.1, rr.add(sN2.mul(0.12)));
      const m0 = mix(bg, mix(f.a, f.c, th), isObj), m1 = mix(mix(f.c, f.a, wedge), neg, isObj), m2 = mix(mix(f.a, f.c, wedge.mul(0.9)), mix(f.a, f.b, th), isObj);
      const imp = select(f.mode.lessThan(0.5), m0, select(f.mode.lessThan(1.5), m1, m2)).toVar(); imp.assign(mix(imp, f.c, core.mul(isObj.oneMinus().max(0.5))));
      imp.assign(mix(imp, f.a, edge.mul(step(0.5, float(1).sub(f.mode.sub(1).abs())).oneMinus())));
      // on an impact frame he is one solid cut-out with his sash still burning
      const cut = mix(f.a, f.b, step(0.22, hcol.r.sub(hcol.b)));
      imp.assign(mix(imp, f.c, o2.mul(hm.oneMinus()))); imp.assign(mix(imp, cut, hm));
      c.assign(mix(c, imp, f.impact));
      // slowed time drains to paper and ink at the borders
      const vg = length(p0.sub(0.5).mul(vec2(1.15, 1))), vn = texture(tex.inkB, p0.mul(as).mul(2.6)).r;
      c.assign(mix(c, u.ink, smoothstep(0.02, 0.05, vg.sub(0.845).add(vn.sub(0.5).mul(0.1))).mul(f.vig)));
      c.assign(mix(c, mix(u.ink, u.haze, smoothstep(0.02, 0.5, luminance(c))), f.slow.mul(smoothstep(0.18, 0.62, vg)).mul(0.75)));
      // paper tooth and ink that never quite covers
      const gr = texture(tex.inkB, screenCoordinate.xy.div(512)).b;
      c.mulAssign(f.exposure);
      const stipple=interleavedGradientNoise(screenCoordinate.xy);
      c.mulAssign(gr.sub(.5).mul(f.grain).add(1).add(stipple.sub(.5).mul(f.grain).mul(1.82)));
      c.mulAssign(float(1).sub(smoothstep(.28,.83,vg).mul(.13).mul(f.vig)));
      c.assign(mix(c, u.ink, f.fade));
      return vec4(c, 1);
    })();
    this.post.outputColorTransform = false;
    this.post.outputNode = fxaa(renderOutput(print.toVar ? print : print));
  }
  setSun(dir) { this.sunDir.copy(dir).normalize(); this.ink.u.sun.value.copy(this.sunDir); }
  palette(P) {
    this.ink.palette(P); this.setSun(new THREE.Vector3(...P.sunDir));
    const k = this.sky, s = P.sky; for (const n of ['top', 'low', 'sunC', 'cloudA', 'cloudB', 'cloudC', 'ridge', 'ridge2', 'stripeC']) if (s[n]) k[n].value.set(s[n]);
    k.sunDir.value.set(...s.disc).normalize(); for (const [n, d] of [['sunR', 0.2], ['cloudH', 0.3], ['cloudY', -0.03], ['cloudOn', 1], ['eyes', 0], ['ridgeH', 0.08], ['stripes', 0], ['veins',0],['peaks',0],['soft',0],['shift',0],['halo',0],['deep',0]]) k[n].value = s[n] ?? d;
    k.haloC.value.set(s.haloC||s.sunC);this.raysK=P.rays??0;this.fx.raysC.value.set(P.raysC||s.sunC);
    this.pathGain=P.air??[.0023,.00275,.00188,.00042][P.realm||0];this.fx.inAir.value.set(P.airTint||s.sunC);
    this.fx.a.value.set(P.ink); this.fx.b.value.set(P.impact || P.haze); this.fx.c.value.set(P.bone);
  }
  resize(w, h, dpr = 1) { this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.fx.asp.value = w / h; }
  render(focus, t) {
    this.camera.updateMatrixWorld();
    this.fx.tanHalf.value=Math.tan(this.camera.fov*Math.PI/360);
    this.fx.eyeRotation.value.getNormalMatrix(this.camera.matrixWorldInverse);
    this.fx.sunView.value.copy(this.sunDir).applyMatrix3(this.fx.eyeRotation.value).normalize();
    const sh = this.sun.shadow, S = this.shadowSize, cam = sh.camera;
    if (cam.right !== S) { cam.left = cam.bottom = -S; cam.right = cam.top = S; cam.near = 1; cam.far = 320; cam.updateProjectionMatrix(); }
    // snap to texels so ink shadows never crawl
    const tx = (2 * S) / 4096, d = this.sunDir, m = new THREE.Matrix4().lookAt(d, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), inv = m.clone().invert(), f = focus.clone().applyMatrix4(inv);
    f.x = Math.round(f.x / tx) * tx; f.y = Math.round(f.y / tx) * tx; f.applyMatrix4(m);
    this.sun.target.position.copy(f); this.sun.position.copy(f).addScaledVector(d, 150); this.sun.target.updateMatrixWorld(); this.sun.updateMatrixWorld();
    this.skyMesh.position.copy(this.camera.position); this.ink.u.time.value = t; this.fx.time.value = t; this.ink.flushLights(this.camera.position);
    this.uNear.value = this.camera.near; this.uFar.value = this.camera.far;
    {
      // The shafts fade out as the disc leaves the frame, rather than snapping.
      const g=this.fx,v=sunV.copy(this.sky.sunDir.value).multiplyScalar(600).add(this.camera.position),front=sunV.clone().sub(this.camera.position).dot(this.camera.getWorldDirection(sunD));
      v.project(this.camera);
      const off=Math.max(Math.abs(v.x),Math.abs(v.y));
      g.sunAt.value.set(v.x*.5+.5,.5-v.y*.5);
      g.rays.value=front>0?this.raysK*(1-THREE.MathUtils.smoothstep(off,.95,1.9))*(1-.85*this.ink.u.eclipse.value):0;
      const here=this.camera.position,temple=this.ink.u.world.value===0;
      const under=temple?1-THREE.MathUtils.smoothstep(Math.max(Math.abs(here.x)-9,Math.abs(here.z+24)-6),.0,14):0;
      g.path.value=sh.map?(this.pathGain+under*.023)*(1-.86*this.ink.u.eclipse.value):0;
      g.glow.value=g.detail.value>.5?this.glowK??.62:0;
    }
    if(sh.map&&this.sunProbe.value!==sh.map.depthTexture)this.sunProbe.value=sh.map.depthTexture;
    this.post.render();
    // A shadow pass uses only some attributes. The rest of the update
    // ranges must survive until the colour and material passes finish.
    this.afterWorld?.();
  }
}
