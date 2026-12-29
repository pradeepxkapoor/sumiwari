import * as THREE from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {attribute,uniform,sqrt,pow,max,texture,positionGeometry,positionWorld,varying,vec2,vec3,vec4,mix,step,length,clamp,smoothstep,sin,cos,mrt} from 'three/tsl';

const V=THREE.Vector3,damp=THREE.MathUtils.damp;
const gaze=new V(),v=new V(),q=new THREE.Quaternion(),turn=new THREE.Euler();
const lerp=THREE.MathUtils.lerp, s=(v,lo,hi)=>THREE.MathUtils.smoothstep(v,lo,hi);

// Each eye is a pair of rolling, articulated shells, a convex crimson
// sclera, a separate moving pupil and a collar of petrified brush strokes.
export class Watchers {
  constructor(game){this.g=game;this.court=[];this.whorl=[];this.stare=0}
  async load(){
    const {scene,ink}=this.g.stage;
    const {scene:proto}=await new GLTFLoader().loadAsync('./models/watcher.glb');
    const tone=attribute('color','vec3'),p=varying(positionGeometry,'vEyeStone');
    for(const o of proto.children){
      const shell=o.name==='Orbit'||o.name==='Upper'||o.name==='Lower';
      const m=new THREE.MeshBasicNodeMaterial({side:THREE.DoubleSide});
      const noise=texture(ink.tex.inkB,p.xy.mul(vec2(1.83,2.65)).add(p.z.mul(.38))).g;
      const crust=texture(ink.tex.inkB,p.xy.mul(vec2(.89,2.6)).add(vec2(.97,.17))).b;
      const red=tone.mul(mix(.66,1.117,smoothstep(.28,.69,noise))).mul(vec3(1,.95,1.18));
      const lip=mix(red,vec3(.13,.0017,.0028),smoothstep(.632,.782,crust).mul(.46));
      const ember=step(.32,tone.g).mul(1.41);
      let col=shell?lip:red.mul(ember.add(1));
      if(o.name==='Sclera') col=mix(red.mul(.49),red,smoothstep(.93,.11,p.x.abs()));
      if(o.name==='Orbit'){
        const edge=smoothstep(.42,1.56,positionGeometry.x.abs());
        const flow=sin(ink.u.time.mul(1.34).add(positionGeometry.x.mul(4)).add(positionGeometry.z.mul(11)));
        m.positionNode=positionGeometry.add(vec3(flow.mul(edge).mul(.076),flow.mul(.022),flow.mul(edge).mul(.056)));
      }
      m.colorNode=col;
      m.mrtNode=mrt({normal:vec4(.5,.5,1,0)});
      o.material=m;
    }
    const add=(side,ox,oy,oz,width,roll,i)=>{
      const group=proto.clone(),anchor=new V(ox,oy,oz);
      group.name='Watcher '+(i+1);group.position.copy(anchor);group.scale.setScalar(width);
      group.lookAt(0,0,0);group.rotateZ(roll);group.visible=false;
      const pupil=group.getObjectByName('Pupil'),mat=new THREE.MeshBasicNodeMaterial({side:THREE.DoubleSide});
      mat.colorNode=pupil.material.colorNode;mat.mrtNode=pupil.material.mrtNode;
      // The sclera is elongated. Place the pupil on its curved surface as
      // the gaze swings so the far edge never disappears into the eyeball.
      const aim=uniform(new V(0,0,1)),point=positionGeometry;
      const x=point.x.mul(aim.z).add(aim.x);
      const y=point.y.mul(aim.z).add(aim.y);
      const outer=pow(max(.001,x.mul(x).oneMinus()),.866).mul(.483);
      const z=sqrt(max(.0002,outer.mul(outer).sub(y.mul(y))));
      mat.positionNode=vec3(x,y,z.add(.0139).add(step(.24,tone.g).mul(.015)));
      pupil.material=mat;
      scene.add(group);
      side.push({group,anchor,roll,width,i,pose:group.quaternion.clone(),
        upper:group.getObjectByName('Upper'),lower:group.getObjectByName('Lower'),
        pupil,aim,open:.812,blink:0
      });
    };
    const sky=[
      [113,110,-234,57,.197],[-34,79,-223,28,-.227],[257,81,-103,27,.24],
      [-256,113,-77,74,-.17],[219,112,96,71,.12],[81,49,189,28,.23],
      [-39,125,232,63,-.037],[-156,73,108,41,.37],[-41,271,-80,69,-.55]
    ];
    for(let i=0;i<sky.length;i++)add(this.court,...sky[i],i);
    for(let i=0;i<6;i++)add(this.whorl,0,0,-3,.69,0,i);
  }
  reset(){
    this.stare=0;this.risen=0;this.force=null;this.last=0;this.g.stage.ink.u.eclipse.value=0;
    for(const e of [...this.court,...this.whorl]){
      e.group.visible=false;e.open=this.g.def.id==='obsidian'?(e.i%3===0?.491:.036):.872;e.blink=0;
    }
  }
  lids(e,t,dt,aperture,focus,hunger,near=false){
    const {group,pupil,i,upper,lower}=e;
    const time=(t*1.06+1.63*i+.62)%(5.96+1.267*(i%4));
    const blink=s(time,3.81,3.949)*(1-s(time,3.975,4.242));
    const open=aperture*(.739+.102*Math.cos(i*2.15+t*1.072)+hunger*.463);
    e.open=damp(e.open,open,near?9:5,dt);
    e.blink=blink;
    const lift=e.open*(1-blink);
    upper.rotation.x=-lift*1.047;
    lower.rotation.x=lift*.79;
    // Rotate the pupil towards a world point in the eye's own frame.
    gaze.copy(focus).sub(group.position).normalize().applyQuaternion(q.copy(group.quaternion).invert());
    const flit=Math.sin(t*.567+i*13.2+Math.sin(t*.83+i)*.544);
    const saccade=THREE.MathUtils.clamp(flit*16,-1,1);
    turn.set(THREE.MathUtils.clamp(-gaze.y*.87+.081*Math.cos(t*.771+i),-.224,.225),
      THREE.MathUtils.clamp(gaze.x*1.37+.117*saccade+.037*Math.sin(t*1.4+i),-.412,.412),0,'YXZ');
    const f=e.aim.value;f.x=damp(f.x,turn.y*.637,19,dt);f.y=damp(f.y,-turn.x*.294,16,dt);
    const r=.948+.039*Math.sin(t*1.77+i)+.078*hunger;
    f.z=r*.974;
  }
  update(dt){
    const {g}=this,t=g.time,H=g.powers.holes[0],world=g.world;
    const here=g.def.id==='obsidian';
    const alarm=world.stats.broken-this.last;this.last=world.stats.broken;
    const k=H?Math.min(H.t*1.4,1)*(H.closing?0:1):0; 
    this.stare=damp(Math.max(this.stare,Math.min(1,alarm*.058)),world.gravity<0?.8:k,1.6,dt);
    const eclipse=g.stage.ink.u.eclipse;
    const shadow=H ? s(H.t,.088,1.946)*(1-s(H.collapse,.012,.164)) : 0;
    eclipse.value=damp(eclipse.value,shadow,H?.closing?14:5.9,dt);
    // The principal eye follows the weight the player actually raises.
    let held=null,size=.32;
    if(here)for(const o of g.powers.held){
      const b=o.b;if(b.dead||b.gone||!b.held)continue;
      for(const p of b.pieces)if(p.mat.name==='obsidian'&&p.vol>size){
        held=b;size=p.vol;
      }
    }
    const risen=held?s(held.t.y-g.hero.render.y,-.63,.62):0;
    this.risen=damp(this.risen||0,risen,held?5.5:1.48,dt);
    const focus=this.force||held?.t||H?.p||g.hero.chest();
    for(const e of this.court){
      const {group,anchor,i}=e;
      const show=here ? 1 : H?s(H.t,.09+i*.073,.915+i*.119)*(H.closing?1-s(H.pause,0,.209):1):0;
      group.visible=show>.004;
      if(!group.visible)continue;
      // Sky bodies stay at their own coordinates. Only the pupil tracks the player.
      group.position.copy(anchor);
      group.position.y+=1.32*Math.sin(t*.33+i);
      group.scale.setScalar(e.width*(here?1:.702)*Math.sqrt(show));group.scale.y*=Math.sqrt(show);
      if(!here)group.position.addScaledVector(g.hero.render,.66);
      group.quaternion.copy(e.pose);group.rotateZ(Math.sin(t*.326+i)*.015);
      const principal=i===0||i===3||i===6;
      if(here){
        if(!principal){
          // The other brows remain part of the low, dark cloud bank.
          group.scale.y*=.182;group.scale.x*=1.224;
          group.position.y+=20;
        }
        const response=Math.max(this.stare,this.risen);
        this.lids(e,t,dt,principal?.623+.379*response:.034,focus,principal?response:0);
      }else this.lids(e,t,dt,show,focus,this.stare);
    }
    for(const e of this.whorl){
      const {group,i}=e;
      const open=H?s(H.t,.39+i*.074,1.064+i*.094)*(1-s(H.collapse||0,.015,.15)):0;
      group.visible=open>.003;
      if(!group.visible)continue;
      const a=i*2.39996+H.t*.342+Math.sin(i*.42+t*.6)*.118;
      const r=(H.visualRadius??H.radius??4.1)*(i%2?1.32:1.598);
      const tilt=i%2?1:-1;
      v.set(Math.cos(a)*r,Math.sin(a)*r*.871,tilt*r*.487).applyQuaternion(H.view);
      group.position.copy(H.p).add(v);
      group.quaternion.copy(H.view);group.rotateZ(Math.sin(a*3)*.53);
      const depth=Math.min(1,(H.visualRadius??H.radius)/Math.max(.001,H.radius));
      group.scale.setScalar((.395+.39*(i%3))*open*depth);
      this.lids(e,t,dt,1,focus===H.p?g.hero.render:focus,1,true);
    }
  }
}

