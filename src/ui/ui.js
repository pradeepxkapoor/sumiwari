import {SLOTS} from '../game/powers.js';
import {SPAWN,store} from '../game/modes.js';
import {el,box,button,label,icon,paragraph,focus} from './paper.js';
import {Book} from './book.js';
import {Controls} from './controls.js';
import {Photo} from './photo.js';
import {Hud,Wheel} from './hud.js';
import './style.css';

const options={
  sens:1,stick:1,shake:1,flash:true,quality:1,ambient:.74,sfx:.9,music:.6,
  distance:3.28,side:1,rubble:1,hud:'auto',large:false,performance:false,invert:false,
  reduce:matchMedia('(prefers-reduced-motion: reduce)').matches
};
export class UI{
  constructor(g){
    this.g=g;g.ui=this;
    this.root=document.getElementById('ui');
    this.mode='load';this.fromTitle=false;this.spawnId='dummy';this.tab='pause';
    this.menu=el('section',{id:'menu','aria-label':'Manuscript'});
    this.input=new Controls(this);this.book=new Book(this);this.photo=new Photo(this);
    this.hud=new Hud(this);this.wheel=new Wheel(this);
    this.title=el('section',{id:'title','aria-label':'Sumiwari'},
      box('wash'),box('dry-wash'),box('embers',Array.from({length:27},(_,i)=>el('i',{style:'--seed:'+((i*37)%29)+';--t:'+((i*17)%9)+';--d:'+((i*67)%13)}))),
      box('cover',el('h1',{},el('img',{alt:'Sumiwari',src:'./ui/title.webp',draggable:false})),
        el('nav',{'aria-label':'Main menu'},
          button('Enter the temple',()=>this.enter(),'begin',{'data-start':''}),
          [['Worlds','worlds'],['Challenges','challenges'],['Field guide','guide'],['Settings','settings']].map(([s,id])=>button(s,()=>this.open(id))))),
      paragraph('Impact flashes can be turned off in Settings.','flash-note'));
    this.progressBar=el('i');
    this.loadE=el('section',{id:'load',role:'status'},box('loader',icon('title'),box('stroke'),box('load-path',this.progressBar),label('Opening the gate','rubric')));
    this.wipeE=el('div',{id:'wipe'},Array.from({length:7},(_,i)=>el('i',{style:'--i:'+i})));
    this.root.replaceChildren(this.hud.node,this.wheel.node,this.title,this.menu,this.photo.node,this.wipeE,this.loadE);
    this.root.dataset.mode='load';
    Object.assign(g.opt,options);
    try{Object.assign(g.opt,JSON.parse(store.get('sumiwari.opt')||'{}'))}catch{/* first session */}
    if(SPAWN.some(s=>s.id===g.opt.object))this.spawnId=g.opt.object;
    this.root.addEventListener('pointerdown',()=>{
      if(this.mode==='load')return;
      if(!g.audio?.ctx)g.audio?.start();
      this.input.usePad(false);
    });
    this.root.addEventListener('pointerover',e=>{
      if(e.pointerType==='mouse'&&e.target.closest('button')&&!this.input.capture)this.root.classList.add('using-mouse');
    });
    addEventListener('keydown',()=>this.root.classList.remove('using-mouse'));
  }
  apply(){
    const {g,root}=this,o=g.opt;
    root.classList.toggle('large',o.large);root.classList.toggle('reduce',o.reduce);
    if(g.cam){g.cam.sens=o.sens;g.cam.shakeAmt=o.reduce?0:o.shake;g.cam.want=o.distance;g.cam.side=.62*o.side}
    if(g.world)g.world.rubble=o.rubble;
    if(g.audio){g.audio.vol={music:o.music,sfx:o.sfx,ambient:o.ambient};g.audio.setVol()}
    if(!this.loaded&&g.lab){if(o.materials)g.lab.configure(o.materials);this.loaded=true}
    this.persist();
  }
  persist(){store.set('sumiwari.opt',JSON.stringify(this.g.opt))}
  progress(v){this.progressBar.style.width=Math.round(100*v)+'%'}
  fail(msg){this.loadE.replaceChildren(box('loader error',icon('title'),paragraph(msg)))}
  set(mode){
    this.mode=mode;this.root.dataset.mode=mode;
    this.root.classList.remove('using-mouse');
    this.g.paused=mode==='menu'||mode==='wheel';
    document.activeElement?.blur();
    if(mode==='title')focus(this.title.querySelector('[data-start]'));
  }
  toTitle(){
    const g=this.g,h=g.hero;
    this.input.clear();g.seated=false;g.lock=true;g.slow=g.slowTo=1;
    h.spawn([-1.58,.532,8.6],Math.PI-2.848);h.setWeapon('katana');h.draw=0;
    this.fromTitle=true;g.cam.mode='script';let t=0;
    g.cam.script=(c,dt,real)=>{
      const small=c.aspect<1.32,z=small?4.14:3.918;
      if(!g.opt.reduce)t+=real;
      const p=h.render,v=Math.sin(t*.12);
      g.cam.setFov(small?54:42+v*.41);
      c.position.set(p.x+.002+.156*v,p.y-.537+Math.sin(t*.165)*.037,p.z+z+v*.081);
      const horizontal=small?-.822:-1.434*Math.min(1.18,c.aspect/(16/9));
      c.lookAt(p.x+horizontal+.051*v,p.y+.241,p.z+.013);
    };
    this.set('title');document.exitPointerLock?.();
  }
  equip(draw=true){
    const {g}=this,s=SLOTS.find(x=>x.id===g.powers.cur);
    g.hero.setWeapon(s.weapon);
    if(draw&&s.id==='katana')g.hero.readyBlade(.875);
    this.hud.slot(s.id);
  }
  enter(){
    const {g}=this,d=g.def;
    this.begin(()=>{
      g.hero.spawn(d.spawn,d.look);g.cam.yaw=Math.PI-(d.look||0);g.cam.pitch=d.pitch??-.056;
      g.cam.snap();this.equip();
    });
  }
  begin(run,home=false){
    if(this.switching)return;
    const {g}=this;
    this.input.clear();
    g.audio.start();g.audio.play('brush',null,.82);this.switching=true;
    if(home)document.exitPointerLock?.();
    else{this.set('play');this.lock();this.fromTitle=false}
    g.paused=true;
    const w=this.wipeE;w.classList.remove('go');void w.offsetWidth;w.classList.add('go');
    this.root.classList.add('switching');
    setTimeout(()=>{
      g.seated=false;g.lock=false;g.cam.mode='play';g.cam.script=null;g.cam.force=null;g.cam.flick=[];
      g.stopT=g.flashT=0;g.stage.fx.speed.value=g.stage.fx.split.value=0;
      g.cam.fovK=g.cam.tr=0;g.paused=false;
      try{run()}finally{this.switching=false;this.root.classList.remove('switching')}
    },g.opt.reduce?35:244);
  }
  travel(id){this.begin(()=>{const {g}=this;g.challenge.end();g.setWorld(id);this.equip()})}
  home(){this.begin(()=>{const {g}=this;g.challenge.end();g.powers.cur='katana';g.load('temple');this.toTitle()},true)}
  retry(id){this.begin(()=>{const {g}=this;g.slow=g.slowTo=1;g.challenge.begin(id);g.cam.snap();this.equip(false)})}
  restore(){
    const {g}=this;
    if(g.challenge.cur)return this.retry(g.challenge.cur.id);
    this.begin(()=>{g.restore();this.equip(false)});
  }
  stand(){
    const g=this.g;if(!g.seated)return;
    g.seated=false;g.hero.feet.reset();g.hero.halo.vs+=4.2;
    g.audio.play('silk',g.hero.pos,.7);
  }
  rest(){
    const g=this.g,h=g.hero;
    if(g.seated)return this.stand();
    if(!h.grounded||h.busy||h.dashT>0||h.rollT>0||h.speed>1.6){
      this.hint('Stand still to sit down.');return;
    }
    this.input.clear();h.move=null;h.draw=h.unsheathe=undefined;
    h.halo.target=1;g.seated=true;g.audio.play('silk',h.pos,.86);
  }
  lock(){this.input.lock()}
  open(tab='pause'){
    if(this.switching)return;
    this.g.audio.start();this.g.audio.play('leaf');this.input.clear();
    this.set('menu');document.exitPointerLock?.();
    if(tab==='spawn'||tab==='forces')this.book.lab.index=tab==='spawn'?1:3;
    this.book.draw(tab==='spawn'||tab==='forces'?'lab':tab);
  }
  close(){
    if(this.input.capture){this.input.endCapture();return}
    if(this.fromTitle){this.set('title');return}
    this.g.audio.play('leaf');this.set('play');this.lock();
  }
  refreshHints(){
    if(!this.hud)return;
    this.hud.hints();
    if(this.g.powers&&this.mode==='play'&&this.hud.infoTime>this.g.real)this.hud.slot(this.g.powers.cur);
    this.photo.hints();
    if(this.input.usingPad)this.root.classList.remove('using-mouse');
    for(const k of this.menu.querySelectorAll('kbd[data-action]'))k.textContent=this.input.actionLabel(k.dataset.action);
    const back=this.menu.querySelector('.footer kbd');
    if(back)back.textContent=this.input.usingPad?'B':'Esc';
  }
  slot(id){this.hud.slot(id)}
  hint(text,time,hold){this.hud.hint(text,time,hold)}
  cutAngle(r){this.hud.cut(r)}
  challenge(c,state){this.hud.challenge(c,state)}
  photoOn(){this.photo.enter()}
  photoOff(){this.photo.leave()}
  photoMove(dt){this.photo.update(dt)}
  snap(){this.photo.save()}
  scene(d){
    this.root.dataset.scene=d.id;
    this.hud.hintTime=0;this.hud.broken=0;this.hud.countTime=0;this.hud.count.firstChild.textContent='0';
    this.root.style.setProperty('--hot',d.palette.glow);
  }
  tick(){if(this.mode==='play')this.hud.tick()}
  pick(i){
    const {g}=this,s=SLOTS[i];
    if(!s)return;
    if(!g.challenge.allowed(s.id)){this.hint('Locked for this challenge.');return}
    if(s.id===g.powers.cur)this.slot(s.id);else g.powers.select(s.id);
  }
}

