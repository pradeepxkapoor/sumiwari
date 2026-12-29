// The first reflections are close beneath a roof, wide in the streets,
// short in the bamboo and very distant along the canyon walls.
const profile={
  temple:[.049,.101,.158,.177,.329,4170],
  city:[.098,.164,.237,.163,.427,3140],
  bamboo:[.039,.083,.165,.079,.199,3440],
  obsidian:[.187,.324,.464,.106,.527,1850]
};
export class Acoustics {
  constructor(ctx,bus){
    this.c=ctx;this.room=ctx.createGain();this.room.gain.value=0;
    this.wall=ctx.createBiquadFilter();this.wall.type='lowpass';
    this.bass=ctx.createBiquadFilter();this.bass.type='highpass';this.bass.frequency.value=162;
    this.room.connect(this.bass).connect(this.wall);this.pipes=[];
    for(let i=0;i<3;i++){
      const delay=ctx.createDelay(1),volume=ctx.createGain(),feedback=ctx.createGain(),pan=ctx.createStereoPanner();
      this.wall.connect(delay).connect(volume).connect(pan).connect(bus);
      delay.connect(feedback).connect(delay);
      volume.gain.value=[.853,.714,.442][i];pan.pan.value=[-.53,.69,-.164][i];
      this.pipes.push({delay,feedback});
    }
  }
  configure(id){
    const a=profile[id]||profile.temple;
    this.level=a[3];this.indoor=false;this.id=id;
    const now=this.c.currentTime;
    this.room.gain.setTargetAtTime(this.level,now,.086);
    this.wall.frequency.setTargetAtTime(a[5],now,.082);
    for(let j=0;j<3;j++){
      const {delay,feedback}=this.pipes[j];delay.delayTime.setTargetAtTime(a[j],now,.044);
      feedback.gain.setTargetAtTime(a[4]*(1-.115*j),now,.071);
    }
  }
  update(g){
    const now=this.c.currentTime;
    if(now<this.next)return;
    this.next=now+.197;
    const ceiling=g.world.ray(g.hero.chest(),{x:0,y:1,z:0},12,c=>!g.world.byCol.get(c.handle)?.body);
    const interior=!!ceiling&&ceiling.piece?.mat.id!==7;
    if(interior===this.indoor)return;
    this.indoor=interior;
    this.room.gain.setTargetAtTime(interior?.263:this.level,now,.246);
    this.wall.frequency.setTargetAtTime(interior?4720:profile[this.id][5],now,.21);
  }
}

