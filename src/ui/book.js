import {WORLDS} from '../worlds/index.js';
import {CHALLENGES} from '../game/modes.js';
import {SLOTS} from '../game/powers.js';
import {Laboratory} from './laboratory.js';
import {imprint} from './imprint.js';
import {el,box,label,key,icon,mark,button,range,choose,onOff,focus,pct,numerals,paragraph} from './paper.js';

const chapters=[
  ['worlds','Worlds'],['challenges','Challenges'],['lab','Destruction lab'],
  ['guide','Field guide'],['controls','Controls'],['settings','Settings']
];
const tactics={
  katana:'Cut a nearby target with the blade. Flick as you use the energy slash to change the angle of a distant cut.',
  greatsword:'Step into a group of pillars and sweep through them. Finish with a turn to catch the pieces falling behind you.',
  hammer:'Stand beside a pillar and slam the paving. Use Falling bell to send a larger wave under the next row of supports.',
  fire:'Hold a fireball in the air, switch to a blade and split it. A wall of flame can also weaken an entire timber floor.',
  grip:'Grip an edge to swing a piece. Line it up, turn it and set it down. You can change powers while holding it.',
  hole:'Open a well near loose rubble. Trigger it again to crush the pieces before they drift out of reach.',
  bolt:'Catch a metal object with Gravity grip. Switch to lightning, charge the metal and launch it into a wall.',
  erupt:'Aim beneath a damaged floor to lift it with a row of spikes. Use the ring when debris falls all around you.'
};
const cards=[
  ['temple','Hollow Temple','The last bell'],
  ['bamboo','Quiet Grove','Still water'],
  ['city','Emptied City','Eleventh hour'],
  ['obsidian','Obsidian Waste','The watcher']
];
const studies=[
  ['The long cut','first-seam','Katana','Walk beneath the gate and face the hall. Flick diagonally as you use your secondary attack. The wave cuts higher as it travels.'],
  ['Split the sun','split-the-fire','Fire and katana','Hold the primary attack until the fireball hangs in front of you. Change to the katana. A close cut splits it into three.'],
  ['Steal a roof','rip-the-pagoda','Fire and gravity grip','Place a pagoda. Turn a wall of flame on its legs, then grab an upper beam. As the timber weakens, the top comes away in one piece.'],
  ['A thunder bell','charge-the-bell','Gravity grip and lightning','Cut a bell loose and catch it with the grip. Switch to lightning. Strike once to charge the suspended metal, then launch it into a wall.'],
  ['A bridge of tiles','hold-the-hall','Katana and gravity grip','Stand before the steps of the great hall. Slash the front posts, slow time and grab the falling roof edge. Line it up with the steps and set it down. Run up the tiles.'],
  ['From below','teeth-of-the-below','Hammer and eruption','Leap at a column with the hammer. As the building lists, raise a row of spikes under its low side.'],
  ['Falling up','caldera-reverse','Gravity and time','Bring down a tower. Reverse gravity before the dust clears, then slow time and walk through the rising rubble.'],
  ['The last eye','vortex-eye','Black hole','Open a well over a pile of debris. Watch the outer stones wind into a ring. Use the secondary attack to collapse it early.']
];
const sliderSettings=[
  ['Mouse speed','sens',.2,2.5,.05],['Stick speed','stick',.25,2.5,.05],['Camera shake','shake',0,1.4,.05],
  ['Effects','sfx',0,1.2,.05],['Environment','ambient',0,1.2,.05],['Music','music',0,1.2,.05]
];
export class Book{
  constructor(u){
    this.g=u.g;this.u=u;this.lab=new Laboratory(this);
    this.tab='pause';this.study=0;this.page=0;this.setting=0;
  }
  change(tab){this.g.audio.play('leaf');this.draw(tab)}
  draw(tab=this.tab){
    const {g,u}=this;
    if(tab==='pause'&&u.fromTitle)tab='worlds';
    this.tab=tab;u.tab=tab;
    const m=u.menu;
    const hero=button([icon('title'),label(u.fromTitle?'Back to title':'Resume','return')],()=>u.close(),'return-button');
    const aside=el('aside',{},hero,el('nav',{'aria-label':'Book chapters'},chapters.map(([id,text],i)=>
      button([label(numerals[i]),label(text)],()=>this.change(id),'chapter',{'aria-current':id===tab?'page':null}))),
      box('tails',!u.fromTitle&&button('Photo mode',()=>u.photo.enter(),'text-button'),
        !u.fromTitle&&button(g.seated?'Stand up':'Sit down',()=>{u.close();u.rest()},'text-button'),
        !u.fromTitle&&button('Title screen',()=>u.home(),'text-button'),
        button([key(u.input.usingPad?'B':'Esc'),u.fromTitle?'Back':'Resume'],()=>u.close(),'text-button footer')));
    const index=chapters.findIndex(([id])=>id===tab);
    const main=el('main',{'data-page':tab}),h=el('header',{},box('book-head',
      label(index<0?'In the field':'Chapter '+numerals[index],'rubric'),
      el('h2',{},tab==='pause'?g.def.name:chapters[index][1])),
      tab==='pause'?mark('II'):mark(numerals[index]));
    m.replaceChildren(aside,box('leaf',h,main));
    this[tab==='lab'?'laboratory':tab](main);
    const first=m.querySelector('[data-start]')||main.querySelector('button,input')||hero;
    if(first)focus(first);
  }
  pause(m){
    const {u,g}=this,trial=g.challenge.cur,selector=id=>u.input.label(id);
    const slot=SLOTS.find(s=>s.id===g.powers.cur);
    const prompt=(id,name)=>label([key(selector(id),{'data-action':id}),name]);
    m.append(box('pause-content',
      box('pause-text',label(trial?'Challenge':'Free play','rubric'),
        el('h3',{},trial?.name||slot.name),
        paragraph(trial?.text||tactics[slot.id]),
        box('pause-keys',prompt('main',slot.id==='katana'?'Cut':slot.a),prompt('alt',slot.b),prompt('wheel','Wheel'),prompt('slow','Slow time')),
        box('buttons',button('Resume',()=>u.close(),'ink-button',{'data-start':''}),
          button(trial?'Retry':'Restore world',()=>u.restore(),'text-button'),
          trial&&button('End challenge',()=>{g.challenge.end();u.close()},'text-button'))),
      icon('folio-'+g.def.id,'pause-print')));
  }
  laboratory(m){this.lab.draw(m)}
  place(){this.lab.place()}
  gravity(){this.lab.gravity()}
  repair(){this.lab.repair()}
  worlds(m){
    const {u,g}=this;
    m.append(box('world-cards',cards.map(([id,name,sub],i)=>button([
      icon('folio-'+id),label(numerals[i],'number'),
      box('place-name',label(sub,'rubric'),el('strong',{},name))
    ],()=>u.travel(id),'world-card',{'data-world':id,'data-start':g.def.id===id?'':null}))),
      paragraph('Enter a fresh world. Your lab settings travel with you.','caption'));
  }
  challenges(m){
    const {u,g}=this;
    m.append(paragraph('The clock starts on your first attack. A new attempt resets the world.','intro'),
      box('trials',CHALLENGES.map((c,i)=>{
        const best=g.challenge.best(c.id),rank=!best?0:best<=c.medals[0]?3:best<=c.medals[1]?2:1;
        return button([
          label(numerals[i],'trial-n'),
          box('trial-name',el('b',{},c.name),label(WORLDS[c.world].name,'location')),
          label(c.text,'brief'),
          label(c.time+' s','limit'),
          box('record',label(best?best.toFixed(2)+' s':'Best','record-time'),box('medals',[1,2,3].map(k=>el('i',{class:k<=rank?'won':''}))))
        ],()=>u.retry(c.id),'challenge-row',{'data-trial':c.id,'data-start':!i?'':null});
      })));
  }
  guide(m){
    const {u}=this,[title,image,tools,text]=studies[this.study];
    m.append(box('lesson',box('lesson-list',studies.map(([name],i)=>button([label(numerals[i]),name],()=>{
      this.study=i;this.change('guide')},'lesson-pick',{'aria-pressed':this.study===i,'data-start':this.study===i?'':null}))),
      box('lesson-art',icon(image),label(tools,'rubric'),el('h3',{},title),paragraph(text),
        this.study===4?box('pause-keys',...['brace','rotate','drop'].map((action,i)=>label([key(u.input.actionLabel(action),{'data-action':action}),['Line up','Turn','Set down'][i]]))):box('pause-keys',label([key(u.input.label('wheel'),{'data-action':'wheel'}),'Wheel']),label([key(u.input.label('throw'),{'data-action':'throw'}),'Launch']),label([key(u.input.label('drop'),{'data-action':'drop'}),'Release'])))));
  }
  controls(m){
    const {u}=this,c=u.input;
    const tabs=[['Movement',0,7],['Actions',7,16],['Tools',16,24],['Quick select',24,c.bindings.length]];
    const [title,a,b]=tabs[this.page];
    m.append(box('choices chapter-tabs',tabs.map(([text],i)=>button(text,()=>{this.page=i;this.change('controls')},'choice',
      {'aria-pressed':i===this.page,'data-start':i===this.page?'':null}))),
      box('bindings',box('bind-line bind-title',label('Action'),label('Keyboard or mouse'),label('Controller')),
      this.page===0&&box('bind-line fixed',label('Move and look'),label('Keys and mouse'),label('Left and right sticks')),
      c.bindings.slice(a,b).map(([id,name])=>box('bind-line',label(name),['kb','pad'].map(s=>button(c.label(id,s),e=>{
        c.listen(id,s,e.currentTarget);
      },'binding',{'data-bind':id,'data-scheme':s,'aria-label':name+(s==='kb'?' key':' gamepad button')}))))),
      box('bind-foot',paragraph(this.page===1?'While holding one piece, line it up to turn and set it down.':'Choose an input to change it.','bind-note'),button('Reset bindings',()=>{c.reset();this.draw()},'text-button')));
    if(this.page===2)m.append(paragraph('Esc always opens the menu. In a photo, drag to look and use the wheel to zoom. Press F for time, V for ink, X for the warrior, R to focus, Q or T to tilt.','intro'));
  }
  settings(m){
    const {u,g}=this,o=g.opt;
    const save=k=>v=>{o[k]=v;u.apply();if(k==='quality')g.resize()};
    const control=([name,k,min,max,delta])=>range(name,o[k],min,max,delta,pct,save(k));
    const names=['Picture','Camera','Audio','Credits'];
    const tabs=box('choices chapter-tabs',names.map((name,i)=>button(name,()=>{this.setting=i;this.change('settings')},'choice',{'aria-pressed':this.setting===i,'data-start':this.setting===i?'':null})));
    const body=box('properties');
    if(this.setting===0)body.append(
      choose('Picture',[['Sharp',1],['Balanced',.75],['Fast',.55]],o.quality,save('quality')),
      choose('Rubble',[['Clears fast',0],['Tidy',1],['Keep all',2]],o.rubble,save('rubble')),
      choose('Impact flashes',onOff,o.flash,save('flash')),
      choose('Interface',[['Contextual','auto'],['Always','always'],['Minimal','quiet']],o.hud,save('hud')),
      choose('Large text',onOff,o.large,save('large')),
      choose('Reduced motion',onOff,o.reduce,save('reduce')),
      choose('Frame rate',onOff,o.performance,save('performance')));
    if(this.setting===1)body.append(...sliderSettings.slice(0,3).map(control),
      choose('Invert look',onOff,o.invert,save('invert')),
      choose('Shoulder',[['Right',1],['Left',-1]],o.side,save('side')),
      range('Follow distance',o.distance,2.4,5,.05,v=>v.toFixed(2)+' m',save('distance')));
    if(this.setting===2)body.append(...sliderSettings.slice(3).map(control),
      paragraph('Effects include footsteps, strikes and debris. Environment controls wind, water and the sound of each space.','intro'));
    if(this.setting===3)body.append(imprint());
    m.append(tabs,body);
  }
}
