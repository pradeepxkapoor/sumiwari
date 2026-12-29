import {SPAWN,spawnAt} from '../game/modes.js';
import {SETTINGS} from '../game/lab.js';
import {box,button,choose,el,label,numerals,paragraph,range,deg,pct,focus} from './paper.js';
const fieldNotes={
  density:'Higher density makes each piece heavier.',
  strength:'Stronger joints hold on longer under load.',
  fracture:'Higher values split a strike into more fragments.'
};
const fields=['Material','Place objects','Repair','Time'];
const filters=['Damaged','Placed','All'];
const presets=[
  ['Default',[1,1,1]],['Brittle',[.85,.53,2.1]],['Heavy',[2.3,1.4,.8]],['Splinters',[.38,.54,2.48]]
];
const gravities=[1,.3,0,-1,2];

export class Laboratory{
  constructor(book){
    this.book=book;this.u=book.u;this.g=book.g;
    this.index=0;this.rotation=0;this.filter=0;this.start=0;
  }
  draw(main){
    const {u,g}=this,lab=g.lab;
    if(lab.locked){
      main.append(el('h3',{},'Challenge in progress'),
        paragraph('Leave this challenge to place objects or change the forces. The remaining scenery stays as it is.'),
        button('Return to sandbox',()=>{g.challenge.end();this.drawAgain()},'ink-button',{'data-start':''}));
      return;
    }
    if(g.challenge.cur)g.challenge.end();
    main.append(box('choices chapter-tabs',fields.map((name,i)=>button(name,()=>{this.index=i;this.start=0;this.drawAgain()},'choice',
      {'aria-pressed':i===this.index,'data-start':this.index===i?'':null}))));
    this.message=el('div',{class:'lab-note',role:'status'});
    this[['materials','objects','repairs','time'][this.index]](main);
    main.append(this.message);
  }
  drawAgain(note=null){
    this.book.draw('lab');if(note)this.message.textContent=note;
  }
  materials(m){
    const {g}=this;
    const controls=[],rows=box('properties');
    for(const [id,a] of Object.entries(SETTINGS)){
      const row=range(a.name,g.world[id],a.min,a.max,a.step,v=>v.toFixed(2)+'×',
        v=>{g.lab.configure({[id]:v});this.save();update()},fieldNotes[id]);
      controls.push(row);rows.append(row);
    }
    const stamps=box('presets',presets.map(([name,values])=>button(name,()=>{
      Object.keys(SETTINGS).forEach((id,i)=>{
        controls[i].set(values[i]);g.lab.configure({[id]:values[i]});
      });
      this.save();update();g.audio.play('leaf');
    },'choice')));
    const update=()=>Array.from(stamps.children).forEach((n,i)=>{
      n.setAttribute('aria-pressed',Object.keys(SETTINGS).every((k,j)=>Math.abs(g.world[k]-presets[i][1][j])<.0001));
    });update();
    m.append(paragraph('Changes apply to the whole sandbox, including fallen pieces.','intro'),stamps,rows,
      box('buttons',button('Return to play',()=>this.u.fromTitle?this.u.enter():this.u.close(),'ink-button'),
      button('Reset materials',()=>stamps.firstChild.click(),'text-button')));
  }
  save(){
    this.g.opt.materials={...this.g.lab.preferences};
    this.u.persist();
  }
  objects(m){
    const {g,u}=this;
    const name=this.u.input.label('place');
    const list=box('specimens',SPAWN.map((s,i)=>button([label(numerals[i]),label(s.name)],()=>{
      u.spawnId=s.id;g.opt.object=s.id;u.persist();g.audio.play('leaf');
      for(const b of list.children)b.setAttribute('aria-pressed',b.dataset.type===u.spawnId);
    },'specimen',{'data-type':s.id,'aria-pressed':s.id===u.spawnId})));
    m.append(paragraph('Choose an object, then aim and press '+name+' during play.','intro'),list,
      range('Rotation',this.rotation,-180,180,15,deg,v=>this.rotation=v),
      box('buttons',
        button('Aim in world',()=>{if(u.fromTitle)u.enter();else u.close();u.hint(this.selected.name+' equipped. Press '+name+' to place it.');},'ink-button'),
        !u.fromTitle&&button('Place at sight',()=>{u.close();this.place()},'text-button'),
        !u.fromTitle&&button('Undo last placement',()=>{
          const last=[...g.lab.catalog.values()].reverse().find(x=>x.placed);
          if(last){g.lab.remove(last.id);this.message.textContent=g.lab.message}
          else this.message.textContent='No placed objects in this world.';
        },'text-button')));
  }
  get selected(){return SPAWN.find(s=>s.id===this.u.spawnId)||SPAWN[0]}
  place(){
    const {g,u}=this;
    if(g.lab.locked)return u.hint('Finish the challenge to place objects.');
    if(g.challenge.cur)g.challenge.end();
    const item=spawnAt(g,this.selected.id,{yaw:this.rotation*Math.PI/180});
    if(item)u.hint(g.lab.title(item)+' placed',1.32);
  }
  repair(){
    const {g,u}=this,L=g.lab;
    if(L.locked)return u.hint('Finish the challenge to restore an object.');
    if(g.challenge.cur)g.challenge.end();
    L.inspect();
    const item=L.atCrosshair(),to=item?.damaged?item:L.mostRecent();
    if(!to)return u.hint('Aim at a damaged object to restore it.');
    L.restore(to.id);
  }
  repairs(m){
    const {g,u}=this,lab=g.lab;
    const catalog=lab.inspect(),target=lab.atCrosshair(),recent=lab.mostRecent();
    const items=catalog.filter(x=>this.filter===0?x.damaged:this.filter===1?x.placed:true);
    const pageSize=6;
    if(this.start>=items.length)this.start=Math.max(0,Math.floor((items.length-1)/pageSize)*pageSize);
    const update=(id,discard)=>{
      if(discard)lab.remove(id);else lab.restore(id);
      this.drawAgain(lab.message);
    };
    const table=box('inventory');
    const arrows=box('turn-page',button('Previous',()=>{this.start=Math.max(0,this.start-pageSize);this.drawAgain()},'text-button',{disabled:this.start<=0?'':null}),
      label(items.length?String(this.start+1)+'–'+Math.min(items.length,this.start+pageSize)+' of '+items.length:'0'),
      button('Next',()=>{this.start+=pageSize;this.drawAgain()},'text-button',{disabled:this.start+pageSize>=items.length?'':null}));
    for(const item of items.slice(this.start,this.start+pageSize)){
      const status=item.heat?'Burning':item.loose?'Loose':item.removed===item.rows.length&&!item.live?'Lost':item.damaged?'Damaged':'Intact';
      const name=lab.title(item);
      const tag=item===target?'In sight':item===recent?'Last hit':item.placed?'Placed':'';
      table.append(box('inventory-row',label([el('b',{},name),label(tag,'rubric')]),label(item.metres+' m'),
        label(status),button('Restore',()=>update(item.id,false),'text-button',{'aria-label':'Restore '+name}),
        item.placed&&button('Remove',()=>update(item.id,true),'text-button',{'aria-label':'Remove '+name})));
    }
    if(!items.length)table.append(paragraph(this.filter===0?'No damaged objects. Try cutting through a gate.':'No objects placed yet.','empty'));
    m.append(box('inventory-filters',box('choices',filters.map((name,i)=>button(name,()=>{
      this.filter=i;this.start=0;this.drawAgain();
    },'choice',{'aria-pressed':i===this.filter}))),arrows),table,
    paragraph('During play, press '+u.input.label('mend')+' to repair the object in your sights or the last one damaged.','intro'),
    box('buttons',button('Clear small rubble',()=>{const n=lab.clearLoose();this.drawAgain(n+' loose pieces removed.')},'text-button'),
      !u.fromTitle&&button('Restore world',()=>u.restore(),'text-button')));
  }
  gravity(){
    const {g}=this;
    if(g.lab.locked)return this.u.hint('Gravity is fixed during a challenge.');
    const next=(gravities.findIndex(x=>Math.abs(x-g.world.gravity)<.01)+1)%gravities.length;
    this.setGravity(gravities[next]);g.audio.play('grab',null,.51);
    this.u.hint(gravities[next]<0?'Gravity reversed':gravities[next]===0?'Weightless':'Gravity '+pct(gravities[next]),1.28);
  }
  setGravity(v){this.g.gravity=v;this.g.world.setGravity(v)}
  time(m){
    const {g,u}=this;
    m.append(paragraph('Negative gravity sends loose objects skyward. The warrior stays grounded.','intro'),
      box('properties',range('Gravity',g.world.gravity,-1.5,2.5,.05,pct,v=>this.setGravity(v)),
      range('Slow motion',g.slowAmt??.18,.05,.72,.01,pct,v=>{g.slowAmt=v;if(g.slowTo<1)g.slowTo=v}),
      choose('Time',[['Normal',false],['Slow',true]],g.slowTo<1,v=>{if((g.slowTo<1)!==v)g.toggleSlow()})),
      box('buttons',button('Return to play',()=>u.fromTitle?u.enter():u.close(),'ink-button'),
      button('Reset forces',()=>{this.setGravity(1);g.slowTo=g.slow=1;g.slowAmt=.18;this.drawAgain()},'text-button')));
  }
}
