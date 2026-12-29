import {Vector2} from 'three/webgpu';
import {store} from '../game/modes.js';
import {SLOTS} from '../game/powers.js';
import {focus,navigate} from './paper.js';

const bindings=[
  ['up','Forward','KeyW'],['back','Back','KeyS'],['left','Strafe left','KeyA'],['right','Strafe right','KeyD'],
  ['jump','Double jump','Space',0],['dash','Dash or hold to sprint','ShiftLeft',1],['roll','Roll','KeyC',2],
  ['main','Primary attack','Mouse0',7],['alt','Secondary attack','Mouse2',6],
  ['wheel','Hold for the wheel','KeyE',4],['throw','Launch held pieces','KeyF',3],
  ['brace','Line up a held piece','KeyV'],['rotate','Turn a lined-up piece','KeyZ'],['drop','Release held pieces','KeyX',5],['slow','Slow time','KeyQ',12],['gravity','Change gravity','KeyG',14],
  ['lab','Destruction lab','KeyL',13],['place','Place an object','KeyB',15],['mend','Restore one object','KeyU',11],
  ['restore','Restore world or retry','KeyR'],['photo','Photo mode','KeyP',8],['hud','Show interface','KeyH'],
  ['menu','Menu','Tab',9],['sit','Sit or stand','KeyM'],
  ...SLOTS.map(({name},i)=>['slot'+i,name,'Digit'+(i+1)])
];
const stock=()=>Object.fromEntries(bindings.map(([id,,kb,pad])=>[id,{kb,pad:pad===undefined?null:'Pad'+pad}]));
const names={Mouse0:'LMB',Mouse2:'RMB',Mouse1:'MMB',Mouse3:'M4',Mouse4:'M5',
  ControlLeft:'Ctrl',ControlRight:'R Ctrl',ShiftLeft:'Shift',ShiftRight:'R Shift',
  AltLeft:'Alt',AltRight:'R Alt',ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',
  Backquote:'`',Equal:'=',Minus:'−',Period:'.',Comma:',',BracketLeft:'[',BracketRight:']',Slash:'/',Backslash:'\\',Semicolon:';',Quote:"'"};
const padNames=['A','B','X','Y','LB','RB','LT','RT','View','Menu','LS','RS','↑','↓','←','→'];
const directions={up:'KeyW',back:'KeyS',left:'KeyA',right:'KeyD',dash:'ShiftLeft'};
const arrows={ArrowUp:'up',ArrowDown:'back',ArrowLeft:'left',ArrowRight:'right',ShiftRight:'dash',ControlLeft:'roll'};
const navKeys={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'};
const navPad=['up','down','left','right'];
const axes=(x,y,zone=.166)=>{
  const r=Math.hypot(x,y);if(r<zone)return [0,0];
  const k=Math.min(1,(r-zone)/(1-zone))/r;return [x*k,y*k];
};
function readMap(){
  const keys=stock();
  try{
    const saved=JSON.parse(store.get('sumiwari.keys.3'));
    if(saved)for(const id of Object.keys(keys))for(const type of ['kb','pad']){
      const code=saved[id]?.[type];
      if(code===null&&type==='pad'||typeof code==='string'&&/^[A-Za-z][A-Za-z0-9]{0,21}$/.test(code))keys[id][type]=code;
    }
  }catch{/* A malformed preference never blocks the game. */}
  return keys;
}
function title(code){
  if(!code)return '—';
  return names[code]||(/^Pad/.test(code)?padNames[Number(code.slice(3))]:code.replace(/^(Key|Digit)/,''));
}
export class Controls{
  constructor(ui){
    this.ui=ui;this.g=ui.g;this.canvas=this.g.canvas;
    this.map=readMap();this.bindings=bindings;this.active=new Map();
    this.g.pad=new Vector2();this.prev=[];this.usingPad=false;this.connected=false;
    this.capture=null;this.now=0;this.hadLock=false;this.wheelVec=new Vector2();
    this.install();
  }
  label(id,type=this.usingPad?'pad':'kb'){
    return title(type==='pad'?this.inHand(id):this.map[id]?.kb);
  }
  // The stick buttons have alternate uses while carrying a piece. An
  // explicit controller rebind always takes priority over these defaults.
  inHand(id){
    const key=this.map[id];
    if(!key?.pad&&id==='brace'&&!this.find('Pad10'))return 'Pad10';
    if(!key?.pad&&id==='rotate'&&(this.map.mend.pad==='Pad11'||!this.find('Pad11')))return 'Pad11';
    return key?.pad;
  }
  actionLabel(id){
    const code=this.usingPad&&this.inHand(id);
    return code?title(code):this.label(id,'kb');
  }
  find(code){
    const scheme=code.startsWith('Pad')?'pad':'kb';
    return Object.keys(this.map).find(id=>this.map[id][scheme]===code)||arrows[code];
  }
  reset(){this.map=stock();this.persist()}
  persist(){store.set('sumiwari.keys.3',JSON.stringify(this.map));this.ui.refreshHints()}
  listen(id,type,node){
    this.endCapture();
    this.capture={id,type,node};node.classList.add('listen');node.textContent=type==='kb'?'Press a key':'Press button';
    this.ui.menu.querySelector('.bind-note').textContent=type==='pad'?'Press a controller button. Esc cancels.':'Press a key or mouse button. Esc cancels.';
  }
  endCapture(code){
    const info=this.capture;if(!info)return;
    const {id,type,node}=info;
    if(code&&((type==='pad')!==code.startsWith('Pad')||/^Meta|^F\d+$/.test(code)))return;
    if(code){
      const other=Object.keys(this.map).find(k=>this.map[k][type]===code);
      if(other)this.map[other][type]=this.map[id][type];
      this.map[id][type]=code;this.persist();this.g.audio.play('leaf');
    }
    this.capture=null;
    for(const b of this.ui.menu.querySelectorAll('[data-bind]')){
      b.classList.remove('listen');
      b.textContent=this.label(b.dataset.bind,b.dataset.scheme);
    }
    const note=this.ui.menu.querySelector('.bind-note');
    if(note)note.textContent=code?'Saved on this device.':'Choose an input to change it.';
    focus(node);
  }
  usePad(enabled){
    if(this.usingPad===enabled)return;
    this.usingPad=enabled;this.ui.root.classList.toggle('pad',enabled);this.ui.refreshHints();
  }
  lock(){
    const c=this.canvas;if(this.usingPad||document.pointerLockElement===c||this.pending)return;
    const fallback=()=>{this.pending=false;this.loose=true};
    if(!c.requestPointerLock){fallback();return}
    this.pending=true;
    try{Promise.resolve(c.requestPointerLock()).then(()=>{this.pending=false},fallback)}
    catch{fallback()}
  }
  clear(){
    this.active.clear();this.g.keys.clear();this.g.pad.set(0,0);this.g.sprint=false;this.ui.photo.drag=false;
    const p=this.g.powers;
    if(p){p.mainDown=p.altDown=false;p.buffer=null;if(p.lift)p.lift.sticky=true}
  }
  install(){
    const u=this.ui,c=this.canvas;
    addEventListener('keydown',e=>{
      if(u.mode==='load'||e.metaKey||e.key==='F5'||e.key==='F11'||e.key==='F12')return;
      if(e.altKey&&e.code==='F4')return;
      if(this.capture){e.preventDefault();if(!e.repeat&&e.key!=="Unidentified")this.endCapture(e.code==='Escape'?null:e.code);return}
      const k=e.code;
      this.ui.root.classList.remove('using-mouse');this.usePad(false);
      if(u.mode==='menu'||u.mode==='title'){
        if(k==='Escape'||k==='Tab'&&u.mode==='menu'&&!u.fromTitle){
          e.preventDefault();if(!e.repeat&&u.mode==='menu')u.close();return;
        }
        if(navKeys[k]){e.preventDefault();navigate(u.mode==='menu'?u.menu:u.title,navKeys[k]);return}
        if(k==='Enter'&&document.activeElement?.tagName!=='BUTTON'){e.preventDefault();if(!e.repeat)(u.mode==='title'?u.enter():u.close());return}
        return;
      }
      if(u.mode==='photo'&&(k==='Tab'||k==='Space'&&document.activeElement?.tagName==='BUTTON'))return;
      if(e.ctrlKey&&['KeyR','KeyL','KeyT','KeyW'].includes(k)&&!this.active.has('ControlLeft'))return;
      e.preventDefault();if(e.repeat)return;
      this.press(k);
    });
    addEventListener('keyup',e=>this.release(e.code));
    addEventListener('blur',()=>{
      if(u.mode==='wheel')u.wheel.close(false);
      this.clear();if(u.mode==='play'&&!u.switching)u.open('pause');
    });
    addEventListener('contextmenu',e=>e.preventDefault());
    addEventListener('mousedown',e=>{
      if(this.capture){
        e.stopPropagation();e.preventDefault();
        if(this.capture.type==='kb'){this.suppressClick=true;this.endCapture('Mouse'+e.button)}
        return;
      }
      if(e.target!==c&&document.pointerLockElement!==c)return;
      this.usePad(false);
      if(u.mode==='photo'){u.photo.drag=true;document.activeElement?.blur();e.preventDefault();return}
      if(u.mode!=='play')return;
      e.preventDefault();
      if(document.pointerLockElement!==c)this.lock();
      this.press('Mouse'+e.button);
    },true);
    addEventListener('click',e=>{
      if(this.suppressClick){e.preventDefault();e.stopImmediatePropagation();this.suppressClick=false}
    },true);
    addEventListener('mouseup',e=>{this.release('Mouse'+e.button);u.photo.drag=false;setTimeout(()=>this.suppressClick=false,0)});
    addEventListener('mousemove',e=>{
      const dx=e.movementX,dy=e.movementY;if(!(dx||dy))return;
      if(this.capture||u.switching)return;
      if(u.mode==='wheel'){
        this.wheelVec.x+=dx;this.wheelVec.y+=dy;
        this.wheelVec.clampLength(0,104);
        u.wheel.aim(this.wheelVec.x,this.wheelVec.y,21);
      }else if(u.mode==='play'&&(document.pointerLockElement===c||this.loose||u.freeMouse)){
        if(Math.hypot(dx,dy)>1)this.usePad(false);
        this.g.cam.look(dx,this.g.opt.invert?-dy:dy,performance.now());
      }else if(u.mode==='photo'&&u.photo.drag)this.g.cam.look(dx,dy,performance.now());
    });
    addEventListener('wheel',e=>{
      if(u.mode==='photo'&&e.target===c){u.photo.zoom(Math.sign(e.deltaY));return}
      if(u.mode!=='play'&&u.mode!=='wheel'||!e.deltaY)return;
      e.preventDefault();
      if(performance.now()-(this.lastScroll||0)<70)return;
      this.lastScroll=performance.now();this.usePad(false);
      if(u.mode==='play'&&this.g.powers.tether.rotate(Math.sign(e.deltaY)))return;
      const i=u.mode==='wheel'?u.wheel.index:SLOTS.findIndex(s=>s.id===this.g.powers.cur);
      const next=(i+(e.deltaY>0?1:7))%8;
      if(u.mode==='wheel')u.wheel.select(next);else u.pick(next);
    },{passive:false});
    document.addEventListener('pointerlockchange',()=>{
      const locked=document.pointerLockElement===c,was=this.hadLock;
      this.hadLock=locked;
      if(locked){this.loose=false;if(u.mode!=='play'&&u.mode!=='wheel')document.exitPointerLock()}
      else if(was&&u.mode==='play'&&!u.switching)u.open('pause');
    });
    document.addEventListener('pointerlockerror',()=>{this.pending=false;this.loose=true});
  }
  press(code){
    const {g,ui:u}=this;
    if(u.mode==='load'||u.switching)return;
    let act=this.find(code);
    if(u.mode==='play'&&code.startsWith('Pad')&&g.powers.held.length){
      if(code===this.inHand('brace'))act='brace';
      else if(g.powers.tether.placing&&code===this.inHand('rotate'))act='rotate';
    }
    if(u.mode==='photo'){
      if(code==='Escape'||act==='photo')return u.photo.leave();
      if(!code.startsWith('Pad')){g.keys.add(code);u.photo.key(code)}
      return;
    }
    if(u.mode==='wheel'){
      if(code==='Escape')u.wheel.close(false);
      else if(act?.startsWith('slot'))u.wheel.select(+act.slice(-1));
      return;
    }
    if(u.mode!=='play')return;
    if(code==='Escape')return u.open('pause');
    if(code==='Enter'&&g.challenge.state==='done')return u.restore();
    if(!act||this.active.has(code))return;
    this.active.set(code,{act,start:performance.now()});
    if(directions[act])g.keys.add(directions[act]);
    if(g.seated&&(directions[act]||['jump','roll','main','alt','throw'].includes(act)))u.stand();
    if(act.startsWith('slot'))return u.pick(+act.slice(-1));
    switch(act){
      case 'main':case 'alt':g.powers.press(act==='alt');break;
      case 'jump':g.hero.jump();break;
      case 'roll':g.hero.roll(g.wish(g.hero.dir()));break;
      case 'wheel':this.wheelVec.set(0,0);u.wheel.open();break;
      case 'slow':g.toggleSlow();break;
      case 'throw':if(g.powers.tether.ready)g.powers.tether.throw();else u.hint('Use Gravity grip to hold something first.');break;
      case 'brace':g.powers.tether.brace();break;
      case 'rotate':g.powers.tether.rotate(1);break;
      case 'drop':g.powers.release();break;
      case 'menu':u.open('pause');break;
      case 'lab':u.open('lab');break;
      case 'mend':u.book.repair();break;
      case 'place':u.book.place();break;
      case 'gravity':u.book.gravity();break;
      case 'restore':u.restore();break;
      case 'photo':u.photo.enter();break;
      case 'sit':u.rest();break;
      case 'hud':u.root.classList.toggle('no-hud');break;
    }
  }
  release(code){
    const {g,ui:u}=this;if(u.mode==='photo')g.keys.delete(code);
    const held=this.active.get(code);if(!held)return;
    this.active.delete(code);const {act,start}=held;
    if([...this.active.values()].some(d=>d.act===act))return;
    if(directions[act])g.keys.delete(directions[act]);
    if(act==='wheel'&&u.mode==='wheel'){u.wheel.close(true);return}
    if(u.mode!=='play'&&u.mode!=='wheel')return;
    if(act==='dash'&&u.mode==='play'&&performance.now()-start<213)g.hero.dash(g.wish(g.hero.dir()));
    if(act==='main'||act==='alt')g.powers.up(act==='alt');
  }
  frame(dt){
    const {g,ui:u}=this;
    const pads=navigator.getGamepads?.(),pad=pads&&Array.from(pads).find(p=>p?.connected);
    if(!pad){
      u.photo.lift=0;
      if(this.connected){
        this.connected=false;this.prev=[];this.clear();this.usePad(false);
        if(u.mode==='wheel')u.wheel.close(false);
        if(u.mode==='play')u.open('pause');
      }
      return;
    }
    this.connected=true;if(!document.hasFocus()&&!u.allowTestPad)return;
    const [x,y]=axes(pad.axes[0]||0,pad.axes[1]||0);
    const [rx,ry]=axes(pad.axes[2]||0,pad.axes[3]||0,.142);
    const buttons=pad.buttons.slice(0,16).map(b=>b.pressed||b.value>.46),old=this.prev;this.prev=buttons;
    const action=buttons.some((b,i)=>b&&!old[i]);
    if(action||x||y||rx||ry)this.usePad(true);
    if(action&&!g.audio.ctx)g.audio.start();
    const mode=u.mode;
    if(this.capture){
      const i=buttons.findIndex((on,k)=>on&&!old[k]);
      if(i!==-1)this.endCapture(this.capture.type==='kb'&&i===1?null:'Pad'+i);
      return;
    }
    const browsing=mode==='menu'||mode==='title',camera=mode==='photo';
    if(browsing||camera){
      const root=camera?u.photo.node:mode==='menu'?u.menu:u.title;
      const hit=i=>buttons[i]&&!old[i];
      const ix=buttons.slice(12).findIndex(Boolean);
      const nav=ix>=0?navPad[ix]:camera?null:Math.abs(x)>Math.abs(y)&&Math.abs(x)>.51?x>0?'right':'left':Math.abs(y)>.51?y>0?'down':'up':null;
      if(nav&&(nav!==this.nav||performance.now()>this.again)){
        navigate(root,nav);this.again=performance.now()+(this.nav===nav?117:355);
      }
      this.nav=nav;
      if(mode==='menu'&&(hit(4)||hit(5))){
        const links=[...root.querySelectorAll('.chapter')];
        const current=links.findIndex(n=>n.hasAttribute('aria-current'));
        const delta=hit(5)?1:-1;
        links[((current<0&&delta<0?0:current)+delta+links.length)%links.length]?.click();return;
      }
      if(hit(1)||hit(9)&&mode!=='title'||camera&&hit(8)){
        if(mode==='menu')u.close();else if(camera)u.photo.leave();
      }else if(hit(0)||mode==='title'&&hit(9)){
        const target=root.contains(document.activeElement)?document.activeElement:root.querySelector('[data-start]');
        target?.click();
      }
      if(camera){
        g.pad.set(x,-y);u.photo.lift=Number(buttons[5])-Number(buttons[4]);
        if(hit(7))u.photo.save();if(hit(6))u.photo.fold();
        if(rx||ry)g.cam.look(rx*dt*1260,ry*dt*939,performance.now());
      }
      return;
    }
    for(let i=0;i<buttons.length;i++){
      if(buttons[i]&&!old[i])this.press('Pad'+i);
      if(!buttons[i]&&old[i])this.release('Pad'+i);
    }
    if(mode==='wheel'&&u.mode==='wheel')u.wheel.aim(rx,ry,.4);
    if(mode==='play'&&u.mode==='play'){
      if(g.seated&&(x||y))u.stand();
      g.pad.set(x,-y);g.sprint=buttons[10]&&this.find('Pad10')==null&&this.active.get('Pad10')?.act!=='brace';
      if(rx||ry){
        const k=dt*(g.opt.stick??1)/g.cam.sens;
        g.cam.look(rx*Math.abs(rx)*k*1550,ry*Math.abs(ry)*k*(g.opt.invert?-985:985),performance.now());
      }
    }
  }
}
