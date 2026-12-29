import {Vector3,Quaternion,MathUtils} from 'three/webgpu';
const delta=new Vector3(),here=new Vector3(),turn=new Quaternion();
const score=n=>MathUtils.clamp(n,0,1);
const named=(g,p,label)=>g.lab.catalog.get(p.objectId)?.name===label;

// An original beam can turn into many convex pieces. Each descendant carries
// its own fraction of the beam, even after a second cut. Grabbing the intact
// roof does not count as knocking it down until the structure actually moves.
class Load {
  constructor(){
    this.samples=[];this.total=0;this.remaining=0;this.peak=0;
  }
  add(g,p,gate){
    const row=g.lab.records.get(p.parentId);
    const mass=Math.sqrt(p.vol);
    const sample={at:row.at,rot:row.rot,off:row.options.off,weight:mass/Math.max(p.vol,1e-7),mass,load:this,gate};
    this.samples.push(sample);this.total+=mass;return sample;
  }
  get fallen(){return this.total?score(1-this.remaining/this.total):0}
}
class Survey {
  constructor(g){this.g=g;this.samples=new Map();this.loads=[]}
  zone(){const l=new Load();this.loads.push(l);return l}
  include(load,p,gate){this.samples.set(p.parentId,load.add(this.g,p,gate))}
  read(){
    for(const load of this.loads)load.remaining=0;
    for(const p of this.g.world.pieces){
      const s=this.samples.get(p.parentId);
      if(!s||p.dead||p.body?.gone)continue;
      if(!p.body){s.load.remaining+=s.weight*p.vol;continue}
      // The mesh origin itself moves when a beam splits. Undo the recenter
      // offset before measuring its fall relative to the house.
      delta.fromArray(p.off);delta.x-=s.off[0];delta.y-=s.off[1];delta.z-=s.off[2];
      delta.applyQuaternion(s.rot).add(s.at);
      p.worldPos(here).sub(delta);
      const displacement=Math.max(0,-here.y,Math.hypot(here.x,here.z)*.42);
      const rot=Math.abs(p.worldQuat(turn).dot(s.rot));
      const moved=Math.max(score((displacement/s.gate-.42)/.58),score((.991-rot)/.124));
      s.load.remaining+=(1-moved)*s.weight*p.vol;
    }
    for(const load of this.loads)load.peak=Math.max(load.peak,load.fallen);
  }
}
export const CHALLENGES=[
  {
    id:'onebreath',name:'One breath',world:'temple',text:'Bring down three quarters of the great hall.',time:45,medals:[6,16],
    start(g){
      this.survey=new Survey(g);this.hall=this.survey.zone();
      for(const p of g.world.pieces)if(named(g,p,'Great hall')&&p.pos.y>2)this.survey.include(this.hall,p,1.97);
      this.n=this.hall.samples.length;
    },
    progress(){this.survey.read();return this.hall.peak/.75},
    count(){return Math.floor(this.hall.peak*100)+'% fallen'}
  },
  {
    id:'wildfire',name:'Wildfire',world:'temple',text:'Set 150 timbers alight using fire alone.',time:60,medals:[12,28],only:['fire'],
    start(g){
      this.lit=new Set();this.h=g.world.on.ignite;
      g.world.on.ignite=p=>{this.h?.(p);if(p.mat.snd==='wood')this.lit.add(p.parentId??p.id)};
    },
    stop(g){g.world.on.ignite=this.h},progress(){return this.lit.size/150},
    count(){return Math.min(150,this.lit.size)+' of 150'}
  },
  {
    id:'reaper',name:'Reaper',world:'bamboo',text:'Fell 40 stalks with the katana. Leave the tea house standing.',time:50,medals:[7,20],only:['katana'],
    start(g){
      this.survey=new Survey(g);this.tea=this.survey.zone();
      const stems=new Map();
      for(const p of g.world.pieces){
        const id=p.tag?.stem;
        if(id!=null&&!p.tag?.branch){
          if(!stems.has(id))stems.set(id,this.survey.zone());
          this.survey.include(stems.get(id),p,1.18);
        }else if(named(g,p,'Tea house')&&p.mat.snd==='wood')this.survey.include(this.tea,p,.873);
      }
      this.st=[...stems.values()].filter(o=>o.samples.length>=4);this.tn=this.tea.samples.length;
    },
    progress(){
      this.survey.read();this.c=this.st.filter(l=>l.peak>=.453).length;
      if(this.tea.peak>.2)this.failed='The tea house fell.';
      return this.c/40;
    },
    count(){return Math.min(40,this.c||0)+' of 40'}
  },
  {
    id:'skyline',name:'Skyline',world:'city',text:'Topple three of the four towers.',time:90,medals:[17,44],
    start(g){
      this.survey=new Survey(g);
      this.t=[1,2,3,4].map(i=>{
        const zone=this.survey.zone(),s=new Set();
        for(const p of g.world.pieces)if(p.tag?.tower===i&&p.pos.y>8.5){
          this.survey.include(zone,p,Math.min(4.6,.228*p.pos.y));s.add(p);
        }
        return {zone,s,n:s.size};
      });
    },
    progress(){
      this.survey.read();
      const f=this.t.map(o=>score(o.zone.peak/.70)).sort((a,b)=>b-a);
      this.c=f.filter(v=>v>=1).length;
      return (f[0]+f[1]+f[2])/3;
    },
    count(){return (this.c||0)+' of 3'}
  },
  {
    id:'iconoclast',name:'Iconoclast',world:'obsidian',text:'Break the saint with gravity grip and whatever you can throw.',time:60,medals:[18,34],only:['grip'],
    start(g){
      this.survey=new Survey(g);this.statue=this.survey.zone();this.set=new Set();
      for(const p of g.world.pieces)if(p.tag?.statue==='monk'){
        this.survey.include(this.statue,p,.937);this.set.add(p);
      }
      this.n=this.set.size;
    },
    progress(){this.survey.read();return this.statue.peak/.6},
    count(){return Math.floor(this.statue.peak*100)+'% displaced'}
  }
];
