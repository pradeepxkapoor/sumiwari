import * as THREE from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {vec2,vec3,vec4,abs,attribute,uniform,texture,dot,normalWorld,positionWorld,positionGeometry,varying,normalize,mrt,cameraPosition,mix,smoothstep,step,sin} from 'three/tsl';
const clean=mrt({normal:vec4(.5,.5,1,0)}),V=THREE.Vector3,clamp=THREE.MathUtils.clamp;
const look=new V(),sv=new V();
export async function prepareOrbits(fx){
  const stage=fx.s,ink=stage.ink;
  const {scene:sculpt}=await new GLTFLoader().loadAsync('./models/orbit.glb');
  const u=fx.holeU,noise=ink.tex.inkB;
  const core=new THREE.MeshBasicNodeMaterial({side:THREE.DoubleSide});
  const f=abs(dot(normalWorld,normalize(cameraPosition.sub(positionWorld))));
  const rim=smoothstep(.196,.032,f);
  const corona=mix(vec3(2,.09,.045),vec3(4.2,2.1,.78),smoothstep(.119,.069,f));
  core.colorNode=mix(vec3(.001,.00021,.0018),corona,rim);core.mrtNode=clean;
  const singularity=new THREE.Mesh(new THREE.SphereGeometry(1,64,46),core);
  singularity.name='Event horizon';fx.holeMesh.add(singularity);fx.knots=[];
  for(const part of [...sculpt.children]){
    const ember=part.name==='Ember',m=new THREE.MeshBasicNodeMaterial({side:THREE.DoubleSide});
    const pigment=attribute('color','vec3'),P=varying(positionGeometry,'vCrest');
    const n=texture(noise,P.xz.mul(vec2(1.28,.872)).add(P.y.mul(.071))).g;
    const corona=mix(pigment.mul(.466),pigment.mul(1.36),smoothstep(.22,.55,n));
    const glow=smoothstep(.652,.99,pigment.r);
    const k=ember?glow.mul(1.86):glow.mul(u.fire.mul(1.31).add(.87)).mul(.83);
    m.colorNode=corona.mul(k.add(1));
    m.mrtNode=clean;
    part.material=m;
    if(ember){fx.fireSeed=part;part.removeFromParent();continue}
    const basis=new THREE.Group();basis.name=part.name+' axis';
    fx.holeMesh.add(basis);basis.add(part);
    const [x,y,z,speed]={
      Mantle:[.98,.22,.28,1.278],Filaments:[.276,-.027,-.187,.755],
      Wake:[.35,.497,-.23,.512],Spindle:[1.272,-.443,.72,.829]
    }[part.name];
    fx.knots.push({part,basis,x,y,z,speed});
  }
}
export function newHorizon(stage){
  const horizon=new THREE.Group();
  horizon.visible=false;horizon.name='The last opening';
  stage.scene.add(horizon);return horizon;
}
// The camera only projects the screen-space effect. All rings rotate on
// their own fixed axes. Flying around the well reveals its true volume.
export function positionHorizon(fx,H,playerView=false){
  const {s:stage,holeMesh:model,holeU:u}=fx;
  const {camera:c,fx:f,ink}=stage;
  const P=H.p;
  const dist=-sv.copy(P).applyMatrix4(c.matrixWorldInverse).z;
  const height=2*Math.tan(c.fov*Math.PI/360)*Math.max(.65,dist);
  // Leave enough sky above a close cast to read the warrior's hand and
  // the material being drawn in. This lens adjustment never changes the
  // volume of the physical pull, or the free camera in photo mode.
  const span=height*.231;
  const radius=H.visualRadius=playerView?H.radius/Math.pow(1+Math.pow(H.radius/span,6),1/6):H.radius;
  model.visible=true;model.position.copy(P);model.scale.setScalar(Math.max(.004,radius));
  for(const {part,basis,x,y,z,speed} of fx.knots){
    const a=u.spin.value*speed;
    basis.rotation.set(x+.093*Math.cos(a*.77),y+Math.sin(a*.46)*.155,z+H.bank,'ZXY');
    part.rotation.y=-a;
  }
  u.fire.value=H.fire;
  const sc=look.copy(P).project(c);
  const visible=sc.z<1&&dist>.431&&Number.isFinite(sc.x+sc.y);
  f.warpC.value.set(visible?sc.x*.5+.5:.5,visible?.5-sc.y*.5:.5);
  f.wellDepth.value=Math.max(.1,dist);
  f.warpR.value=clamp(radius/height,.013,.527);
  f.warp.value=visible?(.213+H.pressure*.247)*H.open:0;
  f.coreR.value=visible?radius*.9/height*H.open:0;
  f.absorb.value=visible?(.663+H.pressure*.27)*H.open:0;
  ink.u.force.value.set(P.x,P.y,P.z,H.radius);
}
export function closeHorizon(fx){
  const f=fx.s.fx;fx.holeMesh.visible=false;fx.field=null;
  f.warp.value=f.absorb.value=f.dark.value=f.coreR.value=0;f.wellDepth.value=1000;fx.s.ink.u.force.value.setScalar(0);
  fx.holeU.fire.value=0;
}
