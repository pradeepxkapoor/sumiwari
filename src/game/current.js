import {Vector3,Color} from 'three/webgpu';
const V=Vector3,spark=new Color('#a2e9ff'),white=new Color('#fff0dc'),up=new V(0,1,0);
const valid=b=>b&&!b.dead&&!b.gone;

export class Current {
  constructor(g){this.g=g;this.reset()}
  reset(){this.live=new Set();this.spent=0;this.lastCharge=0;this.lastBurst=-10;this.lastCrash=-10;}
  charge(b,from=null,duration=10){
    if(!valid(b))return;
    const w=this.g.world;
    let powered=0,pole;
    for(const p of b.pieces)if(p.mat.conduct&&!p.dead){
      p.chargedUntil=w.time+duration;p.chargeAt=w.time;w.memory.add(p);
      if(!pole||pole.mass<p.mass)pole=p;
      powered++;
    }
    if(!powered)return;
    const m=pole.worldPos(new V());
    b.chargedUntil=w.time+duration;
    this.lastCharge=w.time;this.live.add(b);
    this.g.fx.embers(m,7,6,3,.069,.39,up);
    if(from)this.g.fx.bolt(from.clone(),m,.214,.24,2);
    this.g.audio.play(pole.tag?.bell?'gong':'thunder',m,.497);
    return pole;
  }
  conduct(){
    const g=this.g,p=g.powers;
    const held=[...p.held.map(o=>o.b),...(p.lift?.set||[])];
    let lead=null,k=0;
    for(const b of held){
      if(!valid(b)||!b.held)continue;
      const q=this.charge(b,lead);
      if(!q)continue;
      lead=q.worldPos(new V());
      if(!k)g.fx.bolt(new V(lead.x-5.2,44,lead.z-3.7),lead,.266,.29,5);
      if(++k>=14)break;
    }
    if(!lead)return false;
    g.hero.form.response('brace',.39,-1);
    g.audio.play('thunder',lead,.43);g.audio.play('charge_iron',lead,.921);
    g.ui?.hint('Charged. Throw the metal to discharge it on contact.');
    g.impact({stop:.047,shake:.21,at:lead,kick:1.46});
    return true;
  }
  step(){
    const g=this.g,w=g.world;
    let n=0;
    for(const b of this.live){
      if(!valid(b)||w.time>=b.chargedUntil){this.live.delete(b);continue;}
      if(++n>6)continue;
      const at=b.t.clone();
      g.stage.ink.addLight(at,3.34,spark,.78+.285*Math.sin(w.time*12.6+n));
      if((w.tick+n*3)%13===1){
        const d=new V().randomDirection().multiplyScalar(Math.min(1.72,.32+.33*(b.reach||1)));
        g.fx.bolt(at.clone().add(d),at.clone().addScaledVector(d,-1.37),.094,.118,1);
      }
    }
  }
  contact(p,other,at,k){
    const g=this.g,w=g.world,b=p.body;
    if(!valid(b)||b.held||k<.55||other?.body===b||other?.body?.held)return;
    const charged=b.chargedUntil>w.time||p.chargedUntil>w.time;
    const thrown=b.thrown>w.time&&(w.time-b.launch>.039);
    if(!charged&&!thrown)return;
    const mark=at.clone(),mass=Math.cbrt(Math.max(.012,b.mass));
    b.thrown=0;
    if(charged){
      b.chargedUntil=0;this.live.delete(b);
      for(const q of b.pieces){q.chargedUntil=0;if(q.chargeAt!=null)w.memory.add(q)}
      this.spent++;
    }
    if(charged&&w.time-this.lastBurst>.136){
      this.lastBurst=w.time;
      // Discharge after the impact queue. Splitting an assembly may have
      // removed the original collider by then. The strike point stays fixed.
      g.powers.act.push(()=>{
        const radius=Math.min(7.3,3.46+mass);
        w.explode(mark,radius,26,{lift:.62,breakScale:.79});
        const nodes=[];
        w.within(mark,10,q=>{
          if(q.body===b||q.dead||q.body?.held)return;
          if(q.mat.burn&&q.r>.2&&w.rand()<.414)w.ignite(q,.84);
          if(q.mat.conduct||q.r>.35&&nodes.length<5)nodes.push(q);
        });
        nodes.sort((a,b)=>(b.mat.conduct||0)-(a.mat.conduct||0));
        let i=0;
        for(const q of nodes.slice(0,7)){
          const dest=q.worldPos(new V());
          if(dest.distanceToSquared(mark)<.29)continue;
          g.fx.bolt(mark,dest,.153,.233,2);
          if(q.mat.conduct&&q.body)this.charge(q.body,null,3.45);
          if(i++>3)break;
        }
        g.fx.flash(mark,9,1,.26);g.fx.skirt(mark,2,9,9,.8);
        g.fx.embers(mark,34,14,3,.1,.7,up);
        g.fx.shockRing(mark,3.6,.413,2);
        g.stage.ink.addLight(mark,8,white,1.88);
        g.audio.play('thunder',mark,.94);
        g.impact({stop:.044,shake:.29,at:mark,kick:1.927});
        return false;
      });
    }else if(thrown&&w.time-this.lastCrash>.103){
      this.lastCrash=w.time;
      const big=b.pieces.size>18;
      const r=big?Math.min(9,2+mass*.573):Math.min(3.64,.854+mass*.942);
      const force=Math.min(33,7.96+3.514*mass+Math.min(8,k));
      g.powers.act.push(()=>{
        w.explode(mark,r,force,{lift:.31,breakScale:.84});
        g.fx.embers(mark,big?12:6,11,1,.128,.43);
        g.audio.play(big?'slam':'cut',mark,big?.9:.47);
        return false;
      });
    }
  }
}
