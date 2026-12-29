import {Game} from '../game/game.js';
import {UI} from '../ui/ui.js';
import {store} from '../game/modes.js';
import {courtyard} from './courtyard.js';
import './temple-run.css';

// A separate entry point. The lesson cannot change preferences or records
// in the main game, even in a browser that shares storage for file URLs.
const local=new Map();
store.get=name=>local.get(name)??null;
store.set=(name,value)=>local.set(name,value);
const game=window.G=new Game(document.querySelector('#view')),ui=new UI(game);
const $=id=>document.getElementById(id);
async function boot(){
  if(!navigator.gpu){ui.fail('This game needs WebGPU. Open it on a computer in Chrome or Edge.');return}
  await game.init(v=>ui.progress(v));
  game.load('temple');ui.progress(1);
  Object.assign(game.opt,{shake:0,reduce:true,flash:false});
  ui.apply();ui.set('play');ui.slot('katana');
  const card=document.createElement('div');
  card.id='lesson';
  card.innerHTML=`
    <div id="welcome">
      <div class="chapter">Hollow Temple</div>
      <h1>A bridge<br>of tiles</h1>
      <p>Watch the warrior turn a falling roof into a ramp. Take control at any point to try your own move.</p>
      <button id="watch">Watch one minute <span aria-hidden="true">▶</span></button>
      <button id="now">Play from the gate</button>
    </div>
    <div id="rail" hidden>
      <div id="action">
        <div class="clock"><span id="clock">0:00</span><span aria-hidden="true"> / </span>1:00</div>
        <div><b id="move"></b><div id="clue"></div></div>
        <div id="elapsed"></div>
      </div>
      <div id="bar">
        <button id="halt" aria-keyshortcuts="Space">Pause</button>
        <button id="take" aria-keyshortcuts="T">Take control <kbd>T</kbd></button>
      </div>
    </div>
    <div id="end" hidden>
      <div class="chapter">Hollow Temple</div>
      <h1 id="finish">Your turn</h1>
      <p id="coda">Try a different cut. Aim at the ruins and press U to bring the hall back.</p>
      <button id="again">Play from here</button><button id="restart">Back to the start</button>
    </div>`;
  ui.root.classList.add('in-lesson');ui.root.append(card);
  const renderer=game.stage.render,none=()=>{},random=Math.random;
  let state=13113;
  function seeded(){return (state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296}
  // Scope the reproducible fracture seed to the demonstration. Browser
  // events, loading sounds and subsequent free play use their normal random stream.
  function simulate(fn){
    const previous=Math.random;
    try{Math.random=seeded;return fn()}finally{Math.random=previous}
  }
  const scene=game.stage;
  function paint(...args){
    const previous=Math.random;
    try{Math.random=random;return renderer.apply(this,args)}finally{Math.random=previous}
  }
  simulate(()=>{
    game.load('temple');game.cam.mode='play';game.cam.script=null;game.cam.snap();
    scene.render=none;
    for(let t=0;t<39;t++)game.tick(1/60,true);
    scene.render=paint;ui.tick();game.tick(0,true);
  });
  const g=game,keys=ui.input;
  let phase='start',ticks=0,clock=0,last=0,dirty=false;
  const update=(heading,caption)=>{$('move').textContent=heading;$('clue').textContent=caption};
  const steps=courtyard(g,update);
  const standalone=new AbortController(),listener={signal:standalone.signal,capture:true};
  function sound(on){
    if(on){if(!g.audio.ctx)g.audio.start();else g.audio.ctx.resume().catch(()=>{})}
    else g.audio.ctx?.suspend().catch(()=>{});
  }
  function start(){
    if(phase!=='start')return;
    sound(true);$('welcome').hidden=true;$('rail').hidden=false;
    phase='running';last=0;$('take').blur();
  }
  function pause(){
    if(phase==='running'){phase='paused';sound(false);$('halt').textContent='Resume'}
    else if(phase==='paused'){phase='running';sound(true);$('halt').textContent='Pause';last=0}
  }
  function stop(reason){
    phase='end';sound(false);$('rail').hidden=true;
    $('end').hidden=false;
    if(reason){
      $('finish').textContent='Try this cut';
      $('coda').textContent=reason==='cut'?'The supports held this time. Aim across the front posts and right-click.':'The roof slipped past. Aim at a loose section and left-click to lift it.';
    }
    $('again').focus({preventScroll:true});
  }
  function free(){
    if(phase==='play')return;
    const here=ticks===0;
    phase='play';last=0;standalone.abort();ui.root.classList.remove('in-lesson');
    card.remove();scene.render=renderer;
    keys.clear();ui.set('play');ui.fromTitle=false;g.paused=false;g.ms=16;
    ui.lock();sound(true);ui.slot(g.powers.cur);
    const holding=g.powers.held.length>0;
    ui.hint(holding?g.powers.tether.placing?'Z to turn. X to set down. F to throw.':'V to line up. F to throw. Q changes time.':
      here?'Walk with W A S D. Right-click to send a wave.':'You have control. U repairs a structure. Tab opens the book.');
  }
  $('watch').onclick=start;$('now').onclick=$('take').onclick=$('again').onclick=free;
  $('halt').onclick=pause;$('restart').onclick=()=>location.reload();
  addEventListener('blur',e=>{
    if(e.target!==window)return;
    e.stopImmediatePropagation();
    if(phase==='running')pause();
  },listener);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&phase==='running')pause()},listener);
  addEventListener('resize',()=>{dirty=true},listener);
  addEventListener('keydown',e=>{
    if(e.metaKey||e.altKey||e.ctrlKey||['F5','F11','F12'].includes(e.key))return;
    e.stopImmediatePropagation();
    if(e.repeat||e.key==='Tab')return;
    if(e.code==='KeyT'){e.preventDefault();free();return}
    if(e.key==='Enter'&&document.activeElement?.tagName==='BUTTON')return;
    if(e.code==='Space'&&phase==='start'&&e.target===$('now'))return;
    if(['Space','Escape','Enter'].includes(e.code)){
      e.preventDefault();
      if(phase==='start')start();else if(phase==='end')free();else pause();
    }
  },listener);
  for(const event of ['keyup','mouseup','mousemove','wheel']){
    addEventListener(event,e=>e.stopImmediatePropagation(),listener);
  }
  const time=()=>Math.floor(ticks/3600)+':'+String(Math.floor(ticks/60)%60).padStart(2,'0');
  // Step the real game at 60 Hz. When a display frame straddles multiple
  // steps, render only the last one and preserve the intervening collisions.
  function advance(n){
    simulate(()=>{
      for(let i=0;i<n&&phase==='running';i++){
        const action=steps.next();
        if(action.done){stop(action.value);break}
        scene.render=i===n-1||ticks===3599?paint:none;
        g.tick(1/60,true);ticks++;
      }
      scene.render=paint;ui.tick();
    });
    $('elapsed').style.transform='scaleX('+(ticks/3600)+')';
    $('clock').textContent=time();
    if(ticks===3600)stop();
  }
  function frame(t){
    const seconds=last?Math.max(0,(t-last)/1000):0;last=t;
    if(phase==='play'){
      const dt=Math.min(.05,seconds);keys.frame(dt);
      if(!document.hidden&&!g.paused){
        if(ui.mode==='photo')ui.photoMove(dt);
        g.tick(dt);ui.tick();g.ms=g.ms*.95+seconds*50;
      }
    }else if(phase==='running'){
      clock+=Math.min(.05,seconds)*60;
      const n=Math.min(3,Math.floor(clock),3600-ticks);
      if(n>0){advance(n);clock-=n;dirty=false}
    }else if(dirty){
      const prev=state;simulate(()=>g.tick(0,true));state=prev;dirty=false;
    }
    requestAnimationFrame(frame);
  }
  window.READY=true;requestAnimationFrame(frame);
}
boot().catch(err=>{console.error(err);ui.fail('The temple could not open. Check that hardware acceleration is on in Chrome or Edge and reload the page.')});
