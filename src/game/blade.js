import * as THREE from 'three/webgpu';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {attribute,uniform,vec3,dot,normalWorld,cameraPosition,positionWorld,positionGeometry,normalize,mix,smoothstep,abs,pow,max,sin,fract,texture,vec2} from 'three/tsl';

// Blade, habaki, braid and tsuba are authored in metres from the right socket.
export async function witness(loader,ink,heat){
  const {scene}=await loader.loadAsync('./models/witness.glb'),parts=[];
  scene.updateMatrixWorld(true);
  scene.traverse(o=>{
    if(!o.isMesh)return;
    const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    for(const k in g.attributes)if(k!=='position'&&k!=='normal')g.deleteAttribute(k);
    const n=g.attributes.position.count,pigment=new Float32Array(n*4);
    const c=o.material.color,nm=o.material.name;
    const metal=/steel|ilver|emper|old|rass/.test(nm),seam=/Coal/.test(nm);
    for(let i=0;i<n;i++)pigment.set([c.r,c.g,c.b,seam?2:metal?1:0],i*4);
    g.setAttribute('pigment',new THREE.BufferAttribute(pigment,4));parts.push(g);
  });
  const geom=mergeGeometries(parts);
  for(const p of parts)p.dispose();
  const reveal=uniform(2),mat=new THREE.MeshBasicNodeMaterial({side:THREE.DoubleSide});
  const A=attribute('pigment','vec4'),P=positionGeometry,N=normalWorld,V=normalize(cameraPosition.sub(positionWorld));
  const gleam=pow(max(0,dot(N,normalize(ink.u.sun.add(V)))),32);
  // A long sky reflection with one hard edge crawls down the sharpened face.
  const angle=dot(V,N),dist=abs(P.y.sub(fract(ink.u.time.mul(.226).add(angle.mul(.071))).mul(2.4).sub(.51)));
  const glints=smoothstep(.141,.009,dist).add(smoothstep(.025,.002,dist).mul(1.74)).mul(smoothstep(.172,.29,P.y));
  const grain=texture(ink.tex.cutstone,P.yx.mul(vec2(.782,14))).b;
  const cloudy=sin(P.y.mul(53).add(grain.mul(3.9))).mul(.041).add(grain.mul(.072));
  const k=smoothstep(.5,1,A.w),c=A.rgb.mul(mix(.47,1.25,smoothstep(-.14,.52,dot(N,ink.u.sun))));
  const edge=mix(c,c.add(ink.u.bone.mul(gleam.mul(.82).add(glints.mul(.671)).add(cloudy))),k);
  const fire=mix(vec3(.78,.036,.009),vec3(4.7,1.86,.36),heat);
  const paint=mix(edge,fire,smoothstep(1.29,1.94,A.w)).add(vec3(.53,.125,.027).mul(k).mul(heat).mul(smoothstep(.16,1.16,P.y)));
  mat.maskNode=P.y.lessThanEqual(reveal);
  ink.finish(mat,paint,N,.53);
  const holder=new THREE.Mesh(geom,mat);
  holder.castShadow=true;
  return {holder,reveal,tip:1.16,baseL:.147,bevel:.0584,len:1.42,guard:.107};
}

