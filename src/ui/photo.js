import {MathUtils,Vector3} from 'three/webgpu';
import {el,box,key,label,button,range,choose,focus,deg,pct,navigate} from './paper.js';
const {clamp,degToRad,radToDeg}=MathUtils;
const props=['exposure','grain','focus','focusD','vig'];
const looks=[['Colour',0],['Negative',1],['Two inks',2],['Cinder',3]];
const headings=['Lens','Light','Print'];
export class Photo{
  constructor(u){
    this.u=u;this.g=u.g;
    this.grid=box('guide');this.panel=box('camera-paper');this.help=box('camera-keys');
    this.note=el('div',{class:'snap-note',role:'status'});
    this.toggle=button('Show controls',()=>this.fold(),'unfold');
    this.node=el('section',{id:'photo','aria-label':'Photo mode'},this.grid,this.panel,this.help,this.toggle,this.note);
    this.drag=false;this.lift=0;this.guides=1;this.page=0;
  }
  enter(){
    const {g,u}=this,st=g.stage,f=g.cam.free;
    this.prev={sun:st.sunDir.clone(),strength:st.ink.u.sunStrength.value,slow:g.slowTo,speed:g.slow,hide:g.hero.hidden,
      fx:Object.fromEntries(props.map(k=>[k,st.fx[k].value]))};
    u.input.clear();u.set('photo');document.exitPointerLock?.();
    g.audio.play('leaf');g.cam.mode='free';g.lock=true;g.slow=g.slowTo=0;g.flashT=0;
    f.p.copy(st.camera.position);f.v.set(0,0,0);
    const d=st.camera.getWorldDirection(new Vector3());
    f.yaw=Math.atan2(d.x,d.z);f.pitch=Math.asin(d.y);f.fov=st.camera.fov;f.roll=0;
    this.start={p:f.p.clone(),yaw:f.yaw,pitch:f.pitch,fov:f.fov};
    this.lift=0;this.folded=false;this.node.classList.remove('folded');this.page=0;
    this.guide(this.guides);
    st.fx.focusD.value=clamp(f.p.distanceTo(g.hero.render),.3,100);
    this.setLightAngles();this.draw();this.hints();
  }
  setLightAngles(){
    const dir=this.prev.sun;
    this.bearing=Math.round(radToDeg(Math.atan2(dir.x,dir.z)));
    this.height=Math.round(radToDeg(Math.asin(dir.y)));
  }
  hints(){
    const pad=this.u.input.usingPad;
    this.help.replaceChildren(...(pad?[
      ['Sticks','Fly and look'],['LB  RB','Down and up'],['D-pad','Browse'],['LT','Controls'],['RT','Save'],['B','Done']
    ]:[['WASD','Fly'],['E  Z','Up and down'],['Drag','Look'],['Wheel','Zoom'],['H','Controls'],['Enter','Save'],['Esc','Done']]).map(([a,b])=>label([key(a),b])));
  }
  leave(){
    const {g,u}=this;
    this.u.input.clear();this.restore();g.audio.play('leaf');
    g.cam.mode='play';g.cam.snap();g.lock=false;g.slowTo=this.prev.slow;g.slow=this.prev.speed;
    this.lift=0;g.stage.fx.impact.value=0;u.set('play');u.lock();
  }
  restore(){
    const {g,prev}=this;
    g.photoInk=0;g.hero.hidden=prev.hide;
    for(const k of props)g.stage.fx[k].value=prev.fx[k];
    g.stage.setSun(prev.sun);g.stage.ink.u.sunStrength.value=prev.strength;
  }
  reset(){
    const f=this.g.cam.free,d=this.start;
    this.restore();this.setLightAngles();
    f.p.copy(d.p);f.v.set(0,0,0);f.yaw=d.yaw;f.pitch=d.pitch;f.roll=0;f.fov=d.fov;
    this.g.stage.fx.focusD.value=clamp(f.p.distanceTo(this.g.hero.render),.3,100);
    this.draw();
  }
  guide(i){this.guides=i;this.grid.dataset.frame=i}
  fold(){
    this.folded=!this.folded;
    this.node.classList.toggle('folded',this.folded);
    if(this.folded)document.activeElement?.blur();else if(this.u.input.usingPad)focus(this.panel.querySelector('[data-start]'));
  }
  sun(){
    const a=degToRad(this.bearing),p=degToRad(this.height);
    this.g.stage.setSun(new Vector3(Math.cos(p)*Math.sin(a),Math.sin(p),Math.cos(p)*Math.cos(a)));
  }
  focus(){
    const g=this.g,c=g.stage.camera,o=c.position,d=c.getWorldDirection(new Vector3());
    const pt=g.world.ray(o,d,100);
    const hero=g.hero.render.clone().sub(o),t=hero.dot(d);
    const onHero=!g.hero.hidden&&t>.1&&hero.addScaledVector(d,-t).length()<.53;
    const z=clamp(Math.min(pt?.t??100,onHero?t:100),.3,100);
    g.stage.fx.focusD.value=z;this.focusRange?.set(z);
    if(g.stage.fx.focus.value===0){g.stage.fx.focus.value=.55;this.blurRange?.set(.55)}
    this.message('Focused at '+z.toFixed(1)+' m');
  }
  draw(){
    const {g}=this,st=g.stage,fx=st.fx,f=g.cam.free;
    this.rollRange=null;this.fovRange=null;this.focusRange=null;this.blurRange=null;
    const set=(name)=>v=>fx[name].value=v;
    const content=box('camera-content');
    if(this.page===0){
      content.append(
        this.fovRange=range('Field of view',f.fov,10,100,1,deg,v=>f.fov=v),
        this.rollRange=range('Tilt',radToDeg(f.roll),-180,180,1,deg,v=>f.roll=degToRad(v)),
        this.blurRange=range('Lens blur',fx.focus.value,0,1,.01,pct,set('focus')),
        this.focusRange=range('Focus',fx.focusD.value,.3,100,.1,v=>v.toFixed(1)+' m',set('focusD')),
        button('Focus on centre',()=>this.focus(),'text-button'),
        choose('Guides',[['Off',0],['Thirds',1],['Centre',2],['Scope',3]],this.guides,i=>this.guide(i)));
    }else if(this.page===1){
      content.append(
        range('Exposure',Math.log2(fx.exposure.value),-2,2,.05,v=>v.toFixed(2)+' EV',v=>fx.exposure.value=2**v),
        range('Key light',st.ink.u.sunStrength.value,.14,2,.02,pct,v=>st.ink.u.sunStrength.value=v),
        range('Direction',this.bearing,-180,180,1,deg,v=>{this.bearing=v;this.sun()}),
        range('Height',this.height,4,88,1,deg,v=>{this.height=v;this.sun()}),
        range('Vignette',fx.vig.value,0,1,.01,pct,set('vig')));
    }else{
      content.append(choose('Ink',looks,g.photoInk||0,i=>g.photoInk=i),
        range('Film grain',fx.grain.value,0,.24,.005,v=>pct(v/.24),set('grain')),
        choose('Warrior',[['Show',false],['Hide',true]],g.hero.hidden||false,v=>g.hero.hidden=v),
        choose('Time',[['Freeze',0],['Slow',.12],['Live',1]],g.slowTo,v=>g.slowTo=g.slow=v));
    }
    const tabs=box('choices',headings.map((text,i)=>button(text,()=>{
      this.page=i;this.g.audio.play('leaf');this.draw()
    },'choice',{'aria-pressed':this.page===i,'data-start':this.page===i?'':null})));
    this.panel.replaceChildren(box('camera-title',el('h2',{},'Photo mode'),button('Hide',()=>this.fold(),'text-button')),
      tabs,content,box('camera-foot',button('Reset',()=>this.reset(),'text-button'),
      button('Save photo',()=>this.save(),'ink-button'),button('Done',()=>this.leave(),'text-button')));
    if(this.u.input.usingPad)focus(tabs.children[this.page]);
  }
  zoom(sign){
    const f=this.g.cam.free;f.fov=clamp(f.fov+sign*Math.max(1,f.fov*.053),10,100);
    this.fovRange?.set(f.fov);
  }
  key(code){
    const g=this.g;
    if(code==='Enter')return this.save();
    if(code==='KeyH')return this.fold();
    if(code==='KeyX')g.hero.hidden=!g.hero.hidden;
    else if(code==='KeyF')g.slow=g.slowTo=g.slowTo===0?.12:g.slowTo<1?1:0;
    else if(code==='KeyV')g.photoInk=((g.photoInk||0)+1)%4;
    else if(code==='KeyG')this.guide((this.guides+1)%4);
    else if(code==='KeyR')return this.focus();
    else if(code.startsWith('Arrow'))return navigate(this.node,code.slice(5).toLowerCase());
    else return;
    this.draw();
  }
  update(dt){
    const g=this.g,f=g.cam.free,k=g.keys,axis=(a,b)=>Number(k.has('Key'+a))-Number(k.has('Key'+b));
    const speed=(k.has('ShiftLeft')?21:6.3)*(f.fov/50),z=axis('W','S')+g.pad.y,x=axis('D','A')+g.pad.x,y=axis('E','Z')+this.lift;
    const a=f.yaw,p=f.pitch,t=new Vector3(Math.sin(a)*Math.cos(p)*z-Math.cos(a)*x,Math.sin(p)*z+y,Math.cos(a)*Math.cos(p)*z+Math.sin(a)*x);
    f.v.lerp(t.clampLength(0,1).multiplyScalar(speed),1-Math.exp(-10*dt));
    f.p.addScaledVector(f.v,dt);f.p.y=Math.max(f.p.y,g.fx.height(f.p.x,f.p.z)+.116);
    if(axis('T','Q')){
      f.roll=clamp(f.roll+axis('T','Q')*dt*.71,-Math.PI,Math.PI);
      this.rollRange?.set(radToDeg(f.roll));
    }
  }
  message(t){
    clearTimeout(this.timer);this.note.textContent=t;
    this.timer=setTimeout(()=>this.note.textContent='',1580);
  }
  save(){
    const g=this.g;g.tick(0,true);g.audio.play('shutter');
    g.canvas.toBlob(blob=>{
      if(!blob){this.message('Could not save this photo.');return}
      const href=URL.createObjectURL(blob);
      const link=el('a',{href,download:'Sumiwari-'+g.def.id+'-'+Date.now()+'.png'});
      link.click();setTimeout(()=>URL.revokeObjectURL(href),9000);
      this.message('Photo saved');
    },'image/png');
  }
}
