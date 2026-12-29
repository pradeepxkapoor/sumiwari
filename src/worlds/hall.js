// Small assemblies share one body and use the same convex cut as the rest
// of the hall. Ribs and ferrules get separate pigments on the outside.
import * as C from '../engine/convex.js';
import {finish} from './gate.js';
import {carve} from '../engine/carving.js';
const gold=o=>finish(o,8),iron=o=>finish(o,2);
const PI=Math.PI;
const turn=(o,a,x=0,y=0,z=0)=>{
  const c=Math.cos(a),s=Math.sin(a);
  return C.transform(o,{elements:[c,s,0,0,-s,c,0,0,0,0,1,0,x,y,z,1]});
};

export function lamp(k,x,y,z,size=1,ornate=true) {
  const S=size,build=[];
  const shell=(a,b,h,t)=>C.cyl(a*S,b*S,h*S,12,t*S);
  build.push(shell(.206,.287,.184,-.299),shell(.292,.292,.429,.0),shell(.287,.206,.184,.299));
  for(const d of [-1,1]){
    build.push(iron(shell(.234,.234,.089,d*.409)),gold(shell(.244,.244,.021,d*.354)));
    if(ornate)build.push(iron(shell(.302,.302,.027,d*.169)));
  }
  for(let j=0;j<(ornate?8:4);j++){
    const a=j*PI*(ornate?.25:.5),r=.288*S;
    build.push(iron(C.box(.018*S,.45*S,.018*S,Math.cos(a)*r,0,Math.sin(a)*r)));
  }
  if(ornate){
    build.push(gold(shell(.047,.095,.129,-.501)),finish(shell(.065,.024,.241,-.677),1));
  }
  const owner=k.put(build,'bright',x,y,z,0,0,0,{tag:{lamp:true}});
  if(!owner)return;
  const light=owner.pos.clone();light.owner=owner;k.lamps.push(light);
}

export function wallLights(k,yT) {
  for(const x of [-7,-3.5,0,3.5,7]){
    k.beam([x,yT+.19,4.59],[x,yT+.19,6.03],.124,.145,'wood');
    k.col(.029,.042,.827,'straw',x,yT-.642,4.59,6);
    lamp(k,x,yT-1.085,4.59,1.061);
  }
  for(const d of [-1,1]){
    // A matched pair of festival lanterns on the sheltered side of the doors.
    for(const span of [2.474,6.36]){
      const x=d*span,z=6.902;
      k.beam([x,yT+.475,6.266],[x,yT+.475,z],.14,.157,'lacquer');
      k.col(.036,.036,1.445,'straw',x,yT-.927,z,6);
      lamp(k,x,yT-1.315,z,.988);
    }
    for(let j=0;j<2;j++){
      const x=d*(.97+.437*j);
      const h=.928-.239*j;
      k.put([C.cyl(.225,.107,.142,8,.071),C.cyl(.061,.073,h,8,h*.5),
        C.cyl(.121,.204,.084,12,h)],'metal',x,2.757,-3.399);
      lamp(k,x,2.792+h+.168,-3.399,.462,false);
    }
  }
}

export function stairRail(k,P){
  for(const d of [-1,1]){
    const x=d*4.888,front=12.097,back=8.822;
    for(let i=0;i<3;i++){
      const t=i*.5,z=front+(back-front)*t,y=P*t+.289;
      const post=[C.cyl(.138,.124,.934,10,.42),iron(C.cyl(.186,.164,.195,10,.068)),
        gold(C.cyl(.159,.159,.091,10,.819)),iron(C.cyl(.215,.142,.113,10,.926)),
        gold(C.cyl(.146,.083,.146,10,1.039)),gold(C.cyl(.093,.002,.19,10,1.199))];
      k.put(post,'lacquer',x,y,z,0,0,0,{grain:1});
      if(!i)continue;
      for(const at of [.344,.732]){
        k.beam([x,y+at-.75,z+(front-back)*.5],[x,y+at,z],.157,at>.5?.175:.084,'lacquer');
        if(at>.5)k.beam([x,y+at-.644,z+(front-back)*.5],[x,y+at+.106,z],.182,.053,'metal');
      }
    }
    for(let i=0;i<3;i++){
      const x0=d*(5.05+2.03*i),x1=x0+d*2.03;
      k.put([C.cyl(.138,.119,1.1,8,.52),gold(C.cyl(.148,.109,.173,8,1.152))],'lacquer',x1,P,8.499);
      for(const h of [.606,1.008])k.beam([x0,P+h,8.499],[x1,P+h,8.499],.127,.135,'lacquer');
    }
  }
}

// Thick fascia with recessed boards and a rolled bronze rain edge. Only
// the lower row gets these components. They move with the supporting tiles.
export function leadingEdge(shells,L,count) {
  const [a,b]=L,dy=b[1]-a[1],dx=b[0]-a[0];
  const r=Math.atan2(dy,dx),w=Math.hypot(dx,dy),x=(a[0]+b[0])*.5,y=(a[1]+b[1])*.5,z=(a[2]+b[2])*.5;
  const edge=(u,v,t,width,h,d,pigment)=>{
    const S=turn(C.box(width,h,d),r,x+u*Math.cos(r)-v*Math.sin(r),y+u*Math.sin(r)+v*Math.cos(r),z+t);
    shells.push(finish(S,pigment));
  };
  edge(0,.022,-.248,w-.006,.147,.276,1);
  edge(0,-.061,-.145,w-.016,.06,.045,8);
  edge(0,-.038,-.345,w-.027,.043,.037,8);
  for (let i=0;i<count;i++){
    const u=w*((i+.5)/count-.5);
    // Small endgrain discs occupy the face of the roll at the dripline.
    const o=C.cyl(.086,.086,.027,8);
    const x0=x+u*Math.cos(r)+.101*Math.sin(r),y0=y+u*Math.sin(r)-.101*Math.cos(r);
    const center=C.transform(o,{elements:[1,0,0,0,0,1,0,0,0,0,1,0,x0,y0,z+.009,1]});
    shells.push(gold(center));
    edge(u,-.077,-.252,.083,.053,.078,0);
  }
}
export function galleryTile(k,a,z,w) {
  const shells=[C.box(2.808,.189,w-.021)];
  const lo=a*1.346;
  shells.push(finish(C.box(.106,.127,w-.014,lo,-.102,0),1));
  shells.push(gold(C.box(.049,.047,w-.017,a*1.411,-.085,0)));
  for(let i=0;i<8;i++){
    const t=w*((i+.5)/8-.5);
    shells.push(C.box(2.863,.099,.15,0,.132,t,1,.46));
    shells.push(gold(C.box(.051,.057,.079,1.428*a,.111,t)));
  }
  return k.put(shells,'tile',a*1.273,4.39,z,0,0,-a*.273,{grain:0});
}
