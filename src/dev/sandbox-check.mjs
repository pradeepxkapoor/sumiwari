// Repeatable, offline checks of the release page. Usage is the same as
// movement-check.mjs. This uses a fresh browser profile and simulated input.
// Run from the game directory. See README.md for the prerequisites.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';

const file=pathToFileURL(resolve(process.argv[2]||'Play Sumiwari.html'));
file.searchParams.set('manual','1');
const executable=process.argv[3]?{executablePath:resolve(process.argv[3])}:{channel:'chrome'};
const browser=await chromium.launch({...executable,headless:true,args:['--mute-audio']});
try{
  const errors=[];
  const page=await browser.newPage({offline:true,viewport:{width:1280,height:720}});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('Remote asset '+r.url())});
  page.on('console',m=>{if(m.type()==='error'||/GPUValidationError/.test(m.text()))errors.push(m.text())});
  await page.goto(file.href);
  await page.waitForFunction(()=>window.READY||document.body.innerText.includes('could not'),null,{timeout:45000});
  const result=await page.evaluate(async()=>{
    if(!window.READY)throw Error(document.body.innerText.slice(-220));
    const g=window.G,h=g.hero,c=g.cam,w=g.world,u=g.ui,I=u.input;
    const V=h.pos.constructor,draw=g.stage.render;
    const pass=[];
    function check(label,condition){
      if(!condition)throw Error(label);
      pass.push(label);
    }
    function frames(count){
      g.stage.render=()=>{};
      try{for(let i=0;i<count;i++)g.tick(1/60,true)}
      finally{g.stage.render=draw}
    }
    const tap=k=>{I.press(k);I.release(k)};
    function lookAt(at,n){
      const v=at.clone().sub(c.pos).normalize(),a=c.yaw,b=c.pitch;
      let yaw=Math.atan2(v.x,v.z)-a;
      while(yaw>Math.PI)yaw-=Math.PI*2;
      while(yaw< -Math.PI)yaw+=Math.PI*2;
      const pitch=Math.asin(v.y)-b;
      for(let j=1;j<=n;j++){c.yaw=a+yaw*j/n;c.pitch=b+pitch*j/n;frames(1)}
    }
    function walkTo(z){
      I.press('KeyW');
      for(let j=0;j<490&&h.pos.z>z;j++)frames(1);
      I.release('KeyW');
    }
    function start(id){
      let seed=13113;
      Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
      g.audio.silent=true;g.opt.flash=false;g.load(id);
      c.mode='play';c.script=null;c.snap();frames(39);
      g.opt.shake=0;g.opt.reduce=true;c.shakeAmt=0;
    }
    const paint=()=>{u.tick();g.tick(0,true)};
    start('temple');
    // The route starts at the normal gate. The only aim inputs change yaw
    // and pitch. No forced hits, warps, or velocity overrides.
    tap('Digit1');frames(22);walkTo(12);walkTo(-7);frames(19);
    check('Reached the court from spawn',h.pos.z< -6.9&&h.grounded);
    lookAt(new V(-1.93,2.13,-20),13);frames(9);tap('Mouse2');frames(47);
    tap('KeyQ');tap('Digit5');frames(75);
    const bay=[...w.bodies].filter(b=>b.slab).sort((a,b)=>Math.abs(a.t.x)-Math.abs(b.t.x))[0];
    check('The cut released a joined section',bay&&bay.pieces.size>1);
    lookAt(bay.t.clone().add(new V(.54,-.18,1)),33);frames(5);
    tap('Mouse0');frames(88);
    check('The edge grip took that section',g.powers.held[0]?.b===bay);
    tap('KeyQ');frames(91);
    check('Controller labels are available',I.label('brace','pad')==='LS'&&I.label('rotate','pad')==='RS');
    tap('KeyV');lookAt(new V(.1,.85,-15.9),32);frames(98);
    check('Aligned with the landing',g.powers.tether.placing);
    tap('KeyX');frames(55);
    check('The slab is free and set down',bay.placed&&!bay.held&&!g.powers.held.length);
    I.press('KeyW');c.yaw=Math.PI+.04;
    let support=0;
    for(let i=0;i<152;i++){
      frames(1);
      const floor=w.ray(h.pos,new V(0,-1,0),1.45,col=>col.handle!==w.playerCollider);
      if(floor?.piece?.body===bay&&h.grounded)support++;
    }
    I.release('KeyW');
    check('Supported a walking player for multiple steps',support>15);
    g.lab.clearLoose();frames(4);
    check('Cleanup preserved the route underfoot',!bay.dead&&bay.placed);
    const hall=[...g.lab.catalog.values()].find(item=>item.name==='Great hall');
    check('Repaired the hall',hall&&g.lab.restore(hall.id));
    frames(160);g.lab.inspect();
    check('All six load paths restored',!hall.removed&&!hall.loose&&g.bearings.columns.every(s=>s.health>.99));
    paint();
    start('bamboo');tap('Space');frames(11);
    const mark=h.pos.clone(),clock=w.time;
    u.set('menu');frames(120);
    check('A paused jump stays still',!h.grounded&&h.pos.distanceTo(mark)<.0001&&clock===w.time);
    u.set('play');frames(160);
    check('Landed after resume',h.grounded);paint();
    start('city');
    const initial=g.lab.catalog.size;
    u.spawnId='dummy';tap('KeyB');frames(18);g.lab.inspect();
    const item=[...g.lab.catalog.values()].find(p=>p.placed);
    check('Placed an object in the square',g.lab.catalog.size===initial+1&&item?.live>0);
    check('Removed the placed object',g.lab.remove(item.id)&&g.lab.catalog.size===initial);paint();
    start('obsidian');
    const shard=[...w.pieces].find(p=>p.tag?.bank&&p.vol>.205&&!p.body&&p.pos.z>13&&p.pos.z<32);
    check('Found a solid shore',shard?.col);
    const before=shard.worldPos(new V());
    g.powers.select('grip');frames(20);g.powers.tether.catch({piece:shard,point:before.clone()});frames(120);
    check('Lifted a shard from its neighbours',shard.body?.held&&shard.worldPos(new V()).distanceTo(before)>.6);
    g.powers.release();frames(70);
    check('Released the shard',!g.powers.held.length&&![...w.bodies].some(b=>b.held));
    check('Finite body transforms',!w.exhausted&&[...w.bodies].every(b=>Number.isFinite(b.t.lengthSq()+b.v.lengthSq()+b.q.w)));
    paint();await g.stage.renderer.backend.device.queue.onSubmittedWorkDone();
    return {checks:pass,framesOnRoof:support};
  });
  assert.deepEqual(errors,[]);
  for(const s of result.checks)console.log('PASS',s);
  console.log(result.checks.length,'sandbox checks passed. Time supported on roof:',result.framesOnRoof,'ticks at 60 Hz.');
}finally{
  await browser.close();
}
