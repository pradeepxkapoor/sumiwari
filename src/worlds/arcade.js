import * as C from '../engine/convex.js';
import {finish} from './gate.js';
const pi=Math.PI,iron=shape=>finish(shape,8),ochre=shape=>finish(shape,3);
const clip=(s,a,b,c,r)=>C.clip(s,a,b,c,r,0)??s;

// Oversailing stone courses run into a chipped reveal at the entrance.
// Recesses are deep enough to read even with the ink outlines off.
function block(k,x,y,z,W,H,D,seed,opt={}){
  const rng=C.mulberry(seed+432);
  const h=W*.5,v=H*.5,t=D*.5;
  let piece=C.box(W,H,D);
  const bias=.02+rng()*.064+.066*(seed%3===1);
  for(const s of [-1,1]){
    piece=clip(piece,s,0,1,h+t-bias);
    const q=seed%2?1:-1;
    piece=clip(piece,s,q*.351,1,h+t+v*.351-.073-rng()*.42);
    piece=clip(piece,s,.7,-1,h+.7*v+t-.1-rng()*.24);
  }
  piece=clip(piece,0,1,1,v+t-.065);
  return k.put(piece,'concrete',x,y,z,0,0,0,opt);
}

function jamb(k,X,z,s,level){
  k.push(X,0,z);
  const base=.67,span=(level-base)/3;
  block(k,0,.342,0,2.73,.733,3.194,1,{ground:true,tag:{pier:true}});
  for(let j=0;j<3;j++){
    const y=base+(j+.5)*span;
    block(k,0,y,.113,1.943,span-.005,2.76,13*j+s,{tag:{pier:true}});
    // Clamped rusted rods behind a chipped-away corner. The three
    // vertical bars release together, separate from the masonry.
    const bars=[C.box(.082,span-.091,.088,-.148),C.box(.073,span-.098,.091,.114),
      C.box(.393,.077,.221,0,.17),C.box(.388,.061,.221,0,-span*.365)];
    k.put(bars,'metal',-s*.781,y,1.541,0,0,0,{tag:{stay:true}});
    if(s<0||j!==1)k.put([C.box(.561,span-.012,.291),ochre(C.box(.081,span-.042,.043,s*.151,0,.159))],
      'concrete',-s*.162,y,1.584);
  }
  k.put([C.box(2.213,.191,3.18,0,.068),iron(C.box(2.476,.093,3.25,0,.205)),
    ochre(C.box(2.63,.156,3.369,0,.327))],'concrete',0,level,0);
  k.pop();
}
function archBand(k,z,H,R,n,depth){
  const point=(angle,r)=>[Math.cos(angle)*r,Math.sin(angle)*r*.863];
  const arc=(a,b,r,h,t0,t1)=>C.extrude([point(a,r),point(a,r+h),point(b,r+h),point(b,r)],t0,t1);
  for(let j=0;j<n;j++){
    const a=j*pi/n+.00051,b=(j+1)*pi/n-.00051,keystone=j===(n-1)*.5;
    const face=keystone?.31:.092*Math.sin(j*3.71);
    const shell=[arc(a,b,R,1.66,-depth*.5,depth*.5+face)];
    shell.push(iron(arc(a,b,R+.048,.184,depth*.5+face,depth*.5+face+.13)));
    if(j%4!==2)shell.push(ochre(arc(a,b,R+.478,.075,depth*.5+face,depth*.5+face+.105)));
    if(keystone){
      shell.push(iron(C.box(.716,2.53,.312,0,R*.863+.635,depth*.5+.56)));
      shell.push(ochre(C.box(.053,2.45,.041,0,R*.863+.641,depth*.5+.724)));
    }
    k.put(shell,'concrete',0,H,z,0,0,0,{tag:{spring:true}});
  }
}

// A cool stone threshold in front of the clock, with the upper west side
// missing. The long side aisle sends diagonal bands of light across the walk.
export function loggia(k){
  k.push(.361,0,29.123);
  const R=5.33,H=4.513;
  for(const s of [-1,1]){
    jamb(k,(R+.801)*s,0,s,H-.363);
    for(let j=0;j<4;j++){
      const a=-2.1+j*2.113;
      const m=s<0&&j===1;
      block(k,(R+3.11)*s,.813,a,1.831,1.683,2.09,j*12+s,{ground:true,tag:{pier:true}});
      if(!m)block(k,(R+3.11)*s,2.507,a,1.8,1.705,2.09,113+j*3+s);
    }
    for(let j=0;j<(s<0?1:3);j++){
      const height=[2.41,1.812,1.323,.84][j];
      block(k,s*(7.766-j*.123),H+.472+j*1.441,0,1.62,1.415,2.65,j+85);
      if(s>0)k.put([C.box(.161,height,.913),iron(C.box(.285,.082,1.22,0,height*.431))],
        'concrete',s*(8.672-j*.123),H+.104+j*1.388,0,0,0,0);
    }
  }
  archBand(k,0,H,R,15,2.737);
  k.pop();
  // The rhythm changes with every missing stone and with every collapse.
  k.push(-13.03,0,0);
  for(let j=0;j<6;j++){
    const z=7.211+j*6.61,H=8.09+.559*(j%2);
    for(let i=0;i<4;i++)block(k,0,(i+.5)*H/4,z,1.927,H/4-.002,1.755,271*j+i,{ground:!i,tag:{pier:true}});
    k.put([C.box(2.67,.237,2.567),ochre(C.box(2.9,.224,2.79,0,.218))],'concrete',0,H,z);
    if(j<5&&j!==2){
      k.push(0,H-.331,z+3.305,pi*.5);
      archBand(k,0,0,2.364,9,1.786);
      k.pop();
    }
    if(j===1||j===3){
      const n=j===1?2:3;
      for(let i=0;i<n;i++)block(k,0,H+.981+i*1.39,z,1.032,1.436,1.634,383+j*3+i);
      for(const q of [-1,1])k.beam([q*.366,H+1.33*n,z],[q*.49,H+1.33*n+1.67+q*.294,z+q*.369],.072,.073,'metal');
    }
  }
  k.pop();
}

export function hand(k,R,tag){
  // A broken counterweight, a short hour hand and a long tapered shaft.
  const H=R*.768;
  const shaft=C.extrude([[-.393,-1.21],[.393,-1.21],[.114,H],[-.114,H]],-.116,.116);
  const tip=C.extrude([[-.186,H-.737],[.186,H-.737],[0,H+.021]],-.142,.142);
  const minute=k.put([shaft,ochre(tip),iron(C.box(.053,H-.074,.046,0,H*.45,.121))],
    'metal',0,0,1.433,0,0,-.395,{tag:{...tag,hand:1}});
  const arrow=C.extrude([[-.257,-.661],[.257,-.661],[.323,H*.584],[0,H*.755],[-.323,H*.584]],-.104,.104);
  k.put([arrow,ochre(C.box(.095,H*.49,.063,0,H*.265,.122))],'metal',0,0,1.149,0,0,.939,{tag:{...tag,hand:2}});
  k.put([C.box(.249,5.59,.102,0,-2.625),C.box(.897,1.277,.249,0,-4.74,0,.631)],
    'metal',0,0,.913,0,0,-.395,{tag:{...tag,hand:3}});
  return minute;
}

export function crown(k,id,W,D,Y,t){
  const side=id%2?-1:1;
  const rise=id===1?3:id===2?2:1;
  for(let j=0;j<rise;j++){
    const len=W*(.614-.126*j),h=1.617,z=1.62-j*.122;
    k.put([C.box(len,h,2.236),iron(C.box(len+.086,.116,2.631,0,h*.5)),
      ochre(C.box(.379,h,.063,.286*len*side,0,1.15))],
      'concrete',W*(.136+j*.068)*side,Y+(j+.5)*h,z,0,0,0,{tag:t});
  }
  const n=4+id%3;
  for(let i=0;i<n;i++){
    const x=(i/(n-1)-.5)*W*.741,z=D*.5+.087;
    const y=Y+1.69+.41*Math.sin(i*1.7+id);
    k.beam([x,Y-.141,z],[x-.72+i*.153,y,z+.447],.082,.091,'metal',{tag:t});
  }
}
