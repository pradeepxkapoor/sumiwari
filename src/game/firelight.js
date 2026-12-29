import {Vector3,Quaternion,Color,MathUtils} from 'three/webgpu';

const v=new Vector3(),a=new Vector3(),b=new Vector3(),c=new Vector3(),q=new Quaternion();
const FLAME=new Color('#ff7025'),clamp=MathUtils.clamp;


// Area-weighted sampling of the exposed triangles of a real burning member.
// Store the result in its local frame so a falling beam carries its own fire.
function ignitionSites(p) {
  const Q=p.worldQuat(q),triangles=[];
  let total=0;
  for(const s of p.shells) for(const f of s.f) {
    const n=new Vector3().fromArray(f.n);
    const flatness=clamp(n.clone().applyQuaternion(Q).y+.7,.038,1.1);
    const A=new Vector3().fromArray(f.p);
    for(let j=3;j<f.p.length-3;j+=3){
      b.fromArray(f.p,j).sub(A);c.fromArray(f.p,j+3).sub(A);
      total+=a.crossVectors(b,c).length()*.5*flatness;
      triangles.push({A,u:b.clone(),v:c.clone(),n,total});
    }
  }
  const k=clamp(Math.ceil(Math.sqrt(total)*1.94),2,8),sites=[];
  for(let i=0;i<k&&triangles.length;i++) {
    const r=(i+Math.random())/k*total,t=triangles.find(o=>o.total>=r)||triangles[0];
    const u=Math.sqrt(Math.random()),v=Math.random();
    sites.push(t.A.clone().addScaledVector(t.u,u*(1-v)).addScaledVector(t.v,u*v).addScaledVector(t.n,.046));
  }
  return sites;
}
export function firelight(game) {
  const w=game.world;
  if(!w.burning.size){game.fireL=[];return;}
  const near=game.stage.camera.position,fx=game.fx,chance=Math.min(1,65/w.burning.size);
  const cells=new Map(),collect=w.tick%5===0;
  let added=0;
  for(const p of w.burning){
    if(p.dead||p.heat<.04||p.body?.gone) continue;
    const center=p.worldPos(a),dist2=center.distanceToSquared(near);
    if(dist2>9800)continue;
    if(collect) {
      const key=Math.round(center.x/5)+'_'+Math.round(center.y/5)+'_'+Math.round(center.z/5);
      let cell=cells.get(key);
      if(!cell)cells.set(key,cell={at:new Vector3(),weight:0,score:0});
      const energy=p.heat*(.32+Math.min(2.66,p.r));
      cell.at.addScaledVector(center,energy);cell.weight+=energy;cell.score+=energy/(2+Math.sqrt(dist2));
    }
    if(added>19||Math.random()>chance*clamp((.069+.055*p.r)*p.heat,.027,.31))continue;
    const sites=p.fireSites??=ignitionSites(p);
    const local=sites[Math.floor(Math.random()*sites.length)];
    if(!local)continue;
    const root=local.clone().applyQuaternion(p.worldQuat(q)).add(center);
    const s=clamp(.53+Math.cbrt(p.vol)*1.16,p.mat.id===9?.43:.39,2.16)*(.47+.95*p.heat);
    const h=s*(.75+.71*Math.random()),age=.45+Math.random()*.44;
    const up=[.09+Math.sin(w.time*3.3+root.z)*.19,1,.07],asp=.51+Math.random()*.37;
    game.traces.kindle(p,local,h);
    fx.flames.add({x:root.x,y:root.y+h*.29,z:root.z,size:h*.82,asp:asp*.91,life:age,up,vr:-.05,
      dead:()=>p.dead||p.body?.gone,
      fol:flame=>{
        v.copy(local).applyQuaternion(p.worldQuat(q)).add(p.worldPos(b));
        flame.x=v.x+.088*flame.t;flame.z=v.z;flame.y=v.y+flame.size*(.31+.098*flame.t);
        flame.rot=.14*Math.sin(4*flame.t+flame.seed*17);
      }});
    if(Math.random()<.137)fx.dust(root.clone().setY(root.y+h*.64),1,1.03+s*.84,.84,1,.11,1.8);
    if(Math.random()<.51)fx.shards.add({x:root.x,y:root.y+h*.5,z:root.z,vx:Math.random()*.94,vy:2+Math.random()*1.81,vz:Math.random()-.5,size:.03+Math.random()*.06,asp:.45,life:.5+Math.random(),g:-.41});
    added++;
  }
  if(collect)game.fireL=[...cells.values()].sort((a,b)=>b.score-a.score).slice(0,6).map(e=>({p:e.at.multiplyScalar(1/e.weight),w:e.weight}));
}

export function fireBounce(game) {
  // Refresh even on a render tick without a new physics substep (slow motion).
  for(const {p,w} of game.fireL||[]) {
    const intensity=clamp(.215+w*.094,.169,.687)*(.94+.085*Math.sin(p.x+game.time*12)+.049*Math.cos(p.z+game.time*24));
    game.stage.ink.addLight(p,3.43+Math.min(5.53,w*.38),FLAME,intensity);
  }
}
