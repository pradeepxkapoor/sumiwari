import * as THREE from 'three/webgpu';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {attribute,vec3,dot,normalWorld,positionWorld,cameraPosition,mix,smoothstep,length,texture} from 'three/tsl';
import {mulberry} from '../engine/convex.js';

// Far side of the valley. A continuous silhouette outside the playable
// district, with parallax as you climb above the roofs.
export function meshSkyline(stage){
  const rng=mulberry(193),{ink}=stage,{u,tex}=ink;
  const parts=[];
  const basis=new THREE.BoxGeometry(1,1,1);
  function stone(x,y,z,w,h,d,t) {
    const g=basis.clone();g.scale(w,h,d);g.translate(x,y,z);
    const vals=new Float32Array(g.attributes.position.count);
    vals.fill(t);
    g.setAttribute('value0',new THREE.BufferAttribute(vals,1));
    parts.push(g);
  }
  for(let i=0;i<126;i++){
    const a=i*2.39996323,r=100+rng()*138,x=Math.sin(a)*r,z=Math.cos(a)*r;
    const w=6.8+rng()*14,d=w*(.51+rng()*.664);
    const h=7+rng()**2*49,t=rng()*.45+.32;
    stone(x,h*.48-1.1,z,w,h+2,d,t);
    const j=2+Math.floor(rng()*5);
    for(let k=0;k<j;k++){
      const h0=h*(.75+.51*rng());
      stone(x+w*((k+.5)/j-.5),h0*.47,z+d*.082,w*.739/j,h0,d*(1.09+rng()*.16),t*.574);
    }
    if(i%4===0)stone(x+.11*w,h*1.2,z,.242,h*.56,.2,.38);
    if(i%5===0)stone(x,w*.931,z,3.63,2.44,51,.311);
  }
  const g=mergeGeometries(parts);for(const a of parts)a.dispose();basis.dispose();
  const m=new THREE.MeshBasicNodeMaterial(),C=attribute('value0','float');
  const marks=texture(tex.inkB,positionWorld.xy.add(positionWorld.zy).mul(.031)).r;
  const l=smoothstep(.11,.48,dot(normalWorld,u.sun)).mul(.51).add(.27).mul(C).add(marks.mul(.071));
  const fade=smoothstep(69,227,length(positionWorld.sub(cameraPosition))).mul(.605).add(.26);
  ink.finish(m,mix(mix(u.ink,u.haze,l),u.haze,fade),normalWorld,.37);
  const city=new THREE.Mesh(g,m);city.name='Districts beyond the terraces';stage.scene.add(city);
  return city;
}

