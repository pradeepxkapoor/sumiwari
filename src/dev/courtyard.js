// A guided game, with the standard controls, camera and physics.
// Every yield requests one new input tick. No mesh positions are recorded.
export function* courtyard(g,mark){
  const u=g.ui,input=u.input,h=g.hero,c=g.cam,p=g.powers;
  const press=k=>input.press(k),up=k=>input.release(k);
  function tap(k){press(k);up(k)}
  function* wait(n){for(let i=0;i<n;i++)yield}
  function* walk(z,limit=485,key='KeyW'){
    const dir=key==='KeyW'?1:-1;
    press(key);
    for(let i=0;i<limit&&(h.pos.z-z)*dir>0;i++)yield;
    up(key);
  }
  function* turn(x,y,z,n=16,smooth=false){
    const v=c.pos.clone().set(x,y,z).sub(c.pos).normalize();
    const a=c.yaw,b=c.pitch;
    let yaw=Math.atan2(v.x,v.z)-a;
    while(yaw>Math.PI)yaw-=2*Math.PI;
    while(yaw<-Math.PI)yaw+=2*Math.PI;
    const pitch=Math.asin(v.y)-b;
    for(let i=0;i<n;i++){
      const r=(i+1)/n,t=smooth?r*r*(3-2*r):r;
      c.yaw=a+yaw*t;c.pitch=b+pitch*t;yield;
    }
  }
  mark('Through the gate','Walk towards the two centre posts.');
  tap('Digit1');yield* wait(22);yield* walk(12,300);
  yield* walk(-7);yield* wait(19);
  mark('Cut the posts','Right-click for a wave.');
  yield* turn(-1.93,2.13,-20,13);yield* wait(9);tap('Mouse2');yield* wait(47);
  mark('Catch the eave','Q slows time. Press 5 and click an edge.');
  tap('KeyQ');tap('Digit5');yield* wait(75);
  const slab=[...g.world.bodies].filter(b=>b.slab&&!b.dead)
    .sort((a,b)=>Math.abs(a.t.x)-Math.abs(b.t.x))[0];
  if(!slab)return 'cut';
  const at=slab.t.clone();at.x+=.54;at.y-=.18;at.z+=1;
  yield* turn(...at.toArray(),33);yield* wait(5);tap('Mouse0');
  // In slow motion the casting arm takes almost a second to reach the grip.
  yield* wait(74);
  if(!p.held.length)return 'grip';
  const roof=p.held[0].b;
  mark('Lift the roof','The knot marks your grip.');
  yield* wait(14);tap('KeyQ');yield* wait(91);
  mark('Rest it on the steps','Press V to line it up, then X to set it down.');
  tap('KeyV');yield* turn(.1,.85,-15.9,32);yield* wait(98);
  tap('KeyX');yield* wait(55);
  mark('A bridge of tiles','Walk up the fallen roof.');
  press('KeyW');c.yaw=Math.PI+.04;yield* wait(102);up('KeyW');
  mark('Back into the court','Jump twice. Shift to dash.');
  press('KeyS');yield* wait(4);tap('Space');yield* wait(23);
  tap('Space');yield* wait(13);tap('ShiftLeft');yield* wait(73);up('KeyS');
  yield* walk(-4.1,106,'KeyS');yield* wait(24);
  mark('Restore the hall','Aim at the roof and press U.');
  yield* turn(...roof.t.toArray(),25);yield* wait(24);
  yield* turn(...roof.t.toArray(),8);yield* wait(4);
  g.lab.inspect();tap('KeyU');yield* wait(101);
  for(const [slot,name,label,target,alt,n] of [
    [2,'Greatsword','Press 2 and click to swing.',[-4,1,-20],false,25],
    [3,'Bell hammer','Press 3 and click to strike the paving.',[.3,.23,-16],false,46],
    [4,'Wall of flame','Press 4 and right-click towards the steps.',[2.3,2.5,-22],true,41],
    [7,'Lightning','Press 7 and click the weakened hall.',[.4,4,-22],false,33],
    [8,'Eruption','Press 8 and click under the roof.',[6.5,1.2,-18],false,57],
    [6,'Black hole','Press 6 and click to draw in the wreckage.',[1.4,2.16,-23],false,137]
  ]){
    mark(name,label);
    tap('Digit'+slot);yield* turn(...target,26);yield* wait(20);
    tap(alt?'Mouse2':'Mouse0');yield* wait(n+(slot===6?228:111));
  }
  mark('After the fall','Look through the opening where the roof stood.');
  tap('Digit1');yield* turn(-1,2.66,-22,44);
  yield* wait(100);
  yield* turn(-10,4.3,-22,162,true);
  mark('Your turn','Take control and try a different cut. Press U to repair.');
  yield* turn(9,3.2,-23,288,true);
  yield* turn(-1,2.66,-22,172,true);
  while(true)yield;
}
