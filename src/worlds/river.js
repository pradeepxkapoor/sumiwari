// The same bend controls the collision bed, the banks and the light on a
// shard. The short middle meander turns back under the near arch.
import {MathUtils} from 'three/webgpu';
import {abs,sin,cos,smoothstep,mix,vec2,vec3,vec4,positionWorld,texture,uv,Fn,floor,mrt,length,clamp,cameraPosition} from 'three/tsl';
export const half=z=>3.55+Math.sin(z*.151+.18)*.86;
const S=(a,b,t)=>MathUtils.smoothstep(t,a,b);
export function river(z) {
  const wide=15+11*Math.sin(.085*z+.6)+3.2*Math.sin(.19*z);
  const bend=15.85+6.6*Math.cos(.15*(z+3));
  const reach=11.93-(z-33)*.241;
  return wide+(bend-wide)*S(-29,-17,z)+(reach-bend)*S(21,32,z);
}
export const bankDistance=(x,z)=>Math.abs(x-river(z))-half(z);
export function radiance(P){
  const z=P.z;
  const wide=sin(z.mul(.085).add(.6)).mul(11).add(sin(z.mul(.19)).mul(3.2)).add(15);
  const bend=cos(z.add(3).mul(.15)).mul(6.6).add(15.85);
  const near=z.sub(33).mul(-.241).add(11.93);
  const dx=mix(mix(wide,bend,smoothstep(-29,-17,z)),near,smoothstep(21,32,z)).sub(P.x);
  const shore=abs(dx).sub(sin(z.mul(.151).add(.18)).mul(.86).add(3.55));
  return vec3(dx,shore,P.y.add(.416));
}
// Follow the bed's own coordinates. Shear the crust with the current and
// leave a bright fillet at breaking edges. Never pan a flat image across land.
export function current(m,ink) {
  const {tex,u}=ink;
  m.colorNode=Fn(()=>{
    const P=positionWorld,p=uv(),t=u.time;
    const dist=length(cameraPosition.sub(P));
    const near=smoothstep(51,6,dist);
    const h=sin(P.z.mul(.151).add(.18)).mul(.86).add(3.55);
    const x=p.x.sub(.5).mul(2),rim=abs(x).mul(h.add(3)).div(h);
    const drift=p.y.add(t.mul(.046));
    const n=texture(tex.inkB,vec2(x.mul(.43),drift.mul(.291))).g;
    const skew=n.sub(.5).mul(.134).add(sin(drift.mul(4.33)).mul(.026));
    const log=vec2(x.add(skew),drift.add(rim.mul(.138)));
    const comb=texture(tex.inkB,log.mul(vec2(1.46,.147))).rb;
    const burn=texture(tex.inkB,log.mul(vec2(3.56,.426))).g;
    const stream=sin(x.mul(16.4).add(n.mul(5.1)).add(sin(drift.mul(2.3)).mul(1.36)));
    const ribbon=abs(stream.add(comb.x.sub(.53).mul(.39)));
    const nap=comb.y.mul(.79).add(burn.mul(.21));
    const lava=mix(vec3(.593,.016,.008),vec3(1.486,.099,.012),smoothstep(.22,.32,nap));
    const flame=mix(lava,vec3(1.941,.302,.024),smoothstep(.59,.624,nap));
    const thread=smoothstep(.161,.042,ribbon).mul(smoothstep(.21,.49,n));
    const fine=smoothstep(.762,.821,comb.y).mul(near).mul(.77);
    const seams=clamp(thread.add(fine),0,1);
    const fire=mix(flame,vec3(2.57,1.051,.205),seams);
    const raft=texture(tex.fault,log.mul(vec2(.623,.477))).rgb;
    const edge=rim.mul(.76).add(burn.mul(.314)).add(n.mul(.446)).sub(raft.r.mul(.245));
    const floe=texture(tex.inkB,log.mul(vec2(3.477,1.73))).bg;
    const skin=vec3(.023,.008,.019).add(raft.mul(vec3(.629,.19,.286))).add(vec3(.74,.023,.002).mul(smoothstep(.14,.29,raft.r)));
    const pulse=smoothstep(18,.44,length(P.xz.sub(u.magma.xz))).mul(u.magma.w);
    const split=smoothstep(.589,.713,floe.x.mul(.77).add(floe.y.mul(.24))).mul(near.mul(.718).add(.361));
    const tide=edge.add(nap.mul(.093)).add(split.mul(.385)).add(floe.g.sub(.45).mul(.213)).sub(pulse.mul(.202));
    const flow=mix(fire,skin,smoothstep(.981,1.013,tide));
    const crust=flow.add(vec3(1.152,.184,.013).mul(smoothstep(.032,.006,abs(tide.sub(.972)))).mul(near)).add(vec3(.96,.374,.082).mul(pulse));
    return mix(crust,u.haze,smoothstep(u.hazeA,u.hazeB,dist).mul(.87));
  })();
  m.mrtNode=mrt({normal:vec4(.5,1,.5,1)});
}
