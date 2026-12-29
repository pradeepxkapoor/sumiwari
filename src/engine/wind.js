import {sin,cos,smoothstep,vec3,positionGeometry} from 'three/tsl';

// One travelling pressure front. Pine tips, loose paper, grass and
// the fallen leaves catch it in succession from left to right.
export function breeze(u,p) {
  const w=u.time.mul(.812).sub(p.x.mul(.245)).add(p.z.mul(.107)).add(1.42);
  const ripple=sin(p.y.mul(1.16).add(w.mul(4.84))).mul(.186);
  return smoothstep(.52,1.18,sin(w).add(ripple)).mul(.73).add(sin(w.mul(2.51)).mul(.075));
}
