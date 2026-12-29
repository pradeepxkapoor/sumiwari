import {asset} from '../files.js';
// The manuscript, wheel and camera use the same native buttons and ranges.
// The visual treatment is separate from the focus order and accessible names.
export function el(tag,attrs={},...children){
  const e=document.createElement(tag);
  for(const [name,value] of Object.entries(attrs)){
    if(value===undefined||value===null)continue;
    if(name==='class')e.className=value;
    else if(name==='style')e.style.cssText=value;
    else if(name.startsWith('on'))e.addEventListener(name.slice(2),value);
    else e.setAttribute(name,name==='src'?asset(value):value);
  }
  e.append(...children.flat(Infinity).filter(x=>x!==false&&x!=null));
  return e;
}
export const box=(cls,...nodes)=>el('div',{class:cls},...nodes);
export const label=(text,cls='')=>el('span',{class:cls},text);
export const key=(text,props={})=>el('kbd',props,text);
export const mark=(text,cls='seal')=>el('span',{class:cls},text);
export const paragraph=(text,cls='')=>el('p',{class:cls},text);
export const icon=(id,cls='')=>el('img',{class:cls,src:'./ui/'+id+'.webp',alt:'',draggable:false});
export const button=(title,onclick,cls='',attrs={})=>el('button',{type:'button',class:cls,onclick,...attrs},title);
export const numerals=['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV'];
export const pct=n=>Math.round(100*n)+'%';
export const deg=n=>Math.round(n)+'°';
export const onOff=[['On',true],['Off',false]];
export function range(name,value,min,max,step,format,on,desc=null){
  const output=el('output');
  const control=el('input',{type:'range',min,max,step,value,'aria-label':name});
  const update=()=>{
    const v=+control.value;
    output.textContent=format(v);
    control.setAttribute('aria-valuetext',output.textContent);
    control.style.setProperty('--fraction',(v-min)*100/(max-min)+'%');
  };
  update();
  control.addEventListener('input',()=>{update();on(+control.value)});
  const row=el('label',{class:'range'},label(name),control,output,desc?el('small',{},desc):null);
  row.set=v=>{control.value=v;update()};
  return row;
}
export function choose(name,options,value,on,cls=''){
  const bar=box('choices');
  const press=i=>[...bar.children].forEach((node,j)=>node.setAttribute('aria-pressed',i===j));
  options.forEach(([text,v],i)=>bar.append(button(text,()=>{press(i);on(v)},'choice')));
  press(options.findIndex(x=>x[1]===value));
  const row=el('div',{class:'choose '+cls,role:'group','aria-label':name},label(name),bar);
  row.set=v=>press(options.findIndex(x=>x[1]===v));
  return row;
}
export function focus(node){
  if(!node?.isConnected)return;
  node.focus({preventScroll:true});
  node.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
}
export const candidates=root=>[...root.querySelectorAll('button:not(:disabled),input:not(:disabled),[tabindex="0"]')].filter(n=>n.offsetWidth>0&&n.offsetHeight>0);
export function navigate(root,direction){
  const nodes=candidates(root),cur=document.activeElement;
  if(!nodes.includes(cur))return focus(root.querySelector('[data-start]')||nodes[0]);
  if(cur.type==='range'&&(direction==='left'||direction==='right')){
    if(direction==='left')cur.stepDown();else cur.stepUp();
    cur.dispatchEvent(new Event('input',{bubbles:true}));return;
  }
  const vertical=direction==='up'||direction==='down',sign=direction==='up'||direction==='left'?-1:1;
  const r=cur.getBoundingClientRect(),cx=r.x+r.width*.5,cy=r.y+r.height*.5;
  const pane=cur.closest('aside,main,.camera-paper')||root;
  let best=Infinity,to;
  for(const n of nodes){
    if(n===cur||vertical&&!pane.contains(n))continue;
    const q=n.getBoundingClientRect(),dx=q.x+q.width*.5-cx,dy=q.y+q.height*.5-cy;
    const main=(vertical?dy:dx)*sign;
    if(main<4)continue;
    const off=Math.abs(vertical?dx:dy);
    const gap=Math.max(0,off-.5*(vertical?r.width+q.width:r.height+q.height));
    if(vertical&&main<Math.min(r.height,q.height)*.47)continue;
    // Stay on the next line even when the closest slider starts after a
    // wide label. Left and right move across a line, then between columns.
    const score=vertical?main+Math.min(12,off*.032)+Math.min(6,gap*.055):
      main+(gap>0?600:0)+off*1.77+gap*2.9;
    if(score<best){best=score;to=n}
  }
  if(!to&&vertical&&pane!==root&&pane.tagName==='MAIN')to=root.querySelector('aside .chapter[aria-current]')||root.querySelector('aside .chapter');
  if(to)focus(to);
}
