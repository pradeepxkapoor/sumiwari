import {SLOTS} from '../game/powers.js';
import {el,box,label,key,icon,numerals,paragraph,pct} from './paper.js';

const slotNo=id=>SLOTS.findIndex(s=>s.id===id);
const descriptions=[
  'Flick as you cut to steer the edge.',
  'Follow a sweep with a full turn.',
  'Leap into a shockwave that travels underfoot.',
  'Hold a fireball, then cut it with a blade.',
  'Grip an edge, then swing the piece or lay it across a gap.',
  'Open a well, then crush it early.',
  'Charge held metal before you throw it.',
  'Pierce the stone under a falling structure.'
];
function explain(u,s,short=false){
  return box('moves',
    label([key(u.input.label('main')),s.id==='katana'&&short?'Cut':s.a]),
    label([key(u.input.label('alt')),s.b]));
}
export class Wheel{
  constructor(u){
    this.u=u;
    this.reading=box('wheel-caption');
    this.entries=SLOTS.map((s,i)=>{
      const a=i*Math.PI*.25;
      return el('div',{class:'sigil',role:'option','aria-label':s.name,style:'--x:'+Math.sin(a).toFixed(3)+';--y:'+(-Math.cos(a)).toFixed(3)},icon(s.id),key(''));
    });
    this.node=el('section',{id:'wheel',role:'listbox','aria-label':'Weapons and powers'},
      box('ring',box('stroke'),box('centre'),this.entries,this.reading),
      box('wheel-tip','Release to equip'));
  }
  open(){
    const {u}=this,g=u.g;
    u.set('wheel');g.paused=true;
    this.entries.forEach((node,i)=>{
      node.lastChild.textContent=u.input.usingPad?numerals[i]:u.input.label('slot'+i);
      node.setAttribute('aria-disabled',!g.challenge.allowed(SLOTS[i].id));
    });
    this.index=-1;this.select(slotNo(g.powers.cur));g.audio.play('brush',null,.712);
  }
  aim(x,y,threshold){
    if(Math.hypot(x,y)>threshold)this.select((8+Math.round(Math.atan2(x,-y)*4/Math.PI))%8);
  }
  select(i){
    if(i===this.index)return;
    if(this.index>=0)this.u.g.audio.play('leaf',null,.57);
    this.index=i;
    const s=SLOTS[i];
    this.entries.forEach((n,j)=>n.setAttribute('aria-selected',i===j));
    this.reading.replaceChildren(label(i<3?'Weapon':'Power','rubric'),el('h3',{},s.name),
      this.u.g.challenge.allowed(s.id)?explain(this.u,s,true):label('Locked for this challenge'),
      paragraph(descriptions[i]));
  }
  close(equip){
    const {u}=this;
    u.set('play');
    if(equip)u.pick(this.index);
    u.input.active.forEach(({act},code)=>{if(act==='wheel')u.input.active.delete(code)});
  }
}
export class Hud{
  constructor(u){
    this.u=u;this.g=u.g;
    this.summary=box('equipped');
    this.info=el('div',{class:'notice',role:'status'});
    this.count=box('broken',el('b',{},'0'),label('pieces broken','rubric'));
    this.infoTime=0;this.aid=box('field-keys');
    this.aim=box('reticle',el('i'),el('b'));
    this.flags=box('flags');this.held=box('held');
    this.trial=box('trial');
    this.fps=box('readout');
    this.node=el('div',{id:'hud'},this.summary,this.info,this.count,this.aim,this.aid,
      this.flags,this.held,this.trial,this.fps);
    this.broken=0;
  }
  hints(){
    const input=this.u.input;
    const text=(id,name)=>label([key(input.label(id)),name]);
    this.aid.replaceChildren(text('wheel','Hold to equip'),text('lab','Lab'),text('menu','Menu'));
    this.view=null;
  }
  slot(id){
    const i=slotNo(id),s=SLOTS[i];if(!s)return;
    this.summary.replaceChildren(box('power-sign',icon(s.id)),box('power-title',
      label(this.u.input.usingPad?numerals[i]:this.u.input.label('slot'+i),'rubric'),el('h3',{},s.name),explain(this.u,s,true)));
    this.summary.classList.add('show');this.infoTime=this.g.real+3.65;
    this.aidTime=this.g.real+3.65;
    this.hints();
  }
  hint(text,seconds=2.8,hold=null){
    this.holdHint=hold;
    this.info.textContent=text;
    this.info.classList.add('show');this.hintTime=this.g.real+seconds;
  }
  cut(r){
    const line=this.aim.firstChild;
    line.style.transform='rotate('+-r+'rad)';
    line.getAnimations().forEach(a=>a.cancel());
    line.animate([{opacity:1,scale:'.47 1'},{opacity:.8,scale:'1 1',offset:.26},{opacity:0}],{duration:376});
  }
  challenge(c,state){
    const t=this.trial,x=c.cur;
    t.classList.toggle('show',state!=='off');
    if(state==='off')return t.replaceChildren();
    if(state==='tick'){
      this.gauge.style.width=pct(Math.min(1,c.p));
      this.trialTime.textContent=Math.max(0,x.time-c.t).toFixed(1)+' s';
      this.result.textContent=x.count?.()||pct(c.p);
      return;
    }
    this.aidTime=0;
    if(state==='ready'){
      t.replaceChildren(label('First strike starts the clock','rubric'),el('h3',{},x.name),paragraph(x.text));
    }else if(state==='run'){
      this.trialTime=label(x.time+' s');this.gauge=el('i');this.result=label('');
      t.replaceChildren(box('trial-bar',label(x.name),this.trialTime),box('track',this.gauge),this.result);
    }else{
      const won=state==='won';
      const retry=this.u.input.usingPad?'Open the menu to retry.':'Press Enter to retry.';
      t.replaceChildren(label(x.name,'rubric'),el('h3',{},won?['','Complete','Sharp','Flawless'][c.rank]:c.why),
        paragraph((won?c.t.toFixed(2)+' s'+(c.newBest?'   Personal best. ':'   '):'')+retry));
    }
  }
  tick(){
    const g=this.g,p=g.powers,n=g.world.stats.broken;
    if(n!==this.broken){
      this.broken=n;this.count.firstChild.textContent=n.toLocaleString('en-US');
      this.countTime=n?g.real+2.2:0;
    }
    const always=g.opt.hud==='always',minimal=g.opt.hud==='quiet'||g.seated,now=g.real;
    this.aim.hidden=g.seated;
    this.count.classList.toggle('show',!g.challenge?.cur&&!minimal&&(always||this.countTime>now));
    this.summary.classList.toggle('show',always||now<this.infoTime&&!minimal);
    this.aid.classList.toggle('show',!minimal&&!g.challenge?.cur&&(always||now<this.aidTime));
    if(this.holdHint&&p.held[0]!==this.holdHint){
      this.holdHint=null;this.hintTime=0;
    }
    this.info.classList.toggle('show',now<this.hintTime);
    const status=[g.slowTo<.99?'Time '+pct(g.slowTo):'',Math.abs(g.world.gravity-1)>.01?'Gravity '+pct(g.world.gravity):''].filter(Boolean).join('     ');
    if(this.flags.textContent!==status)this.flags.textContent=status;
    const bodies=p.held.length+(p.lift?.set.size||0),live=p.current.live.size,orb=p.orb;
    const state=bodies+'|'+(live>0)+'|'+!!orb+'|'+p.tether.placing+'|'+!!p.held.length;
    if(this.view!==state){
      this.view=state;
      const hints=[];
      if(bodies>0){
          const bind=s=>key(this.u.input.actionLabel(s));
          if(p.tether.placing)hints.push(label('Line up'),bind('rotate'),'Turn',bind('drop'),'Set down',bind('brace'),'Free grip');
          else{
            hints.push(label(live?'Charged':bodies+' held'),bind('throw'),'Launch');
            if(p.held.length)hints.push(bind('brace'),'Line up');
            hints.push(bind('drop'),'Release');
          }
        }
      if(orb)hints.push(label('Fireball ready'));
      this.held.replaceChildren(...hints);
    }
    this.fps.hidden=!g.opt.performance;
    if(g.opt.performance&&now>(this.readAt||0)){
      this.fps.textContent=Math.round(1000/(g.ms||16.7))+' fps    '+g.world.pieces.size.toLocaleString('en-US')+' pieces';
      this.readAt=now+.4;
    }
  }
}
