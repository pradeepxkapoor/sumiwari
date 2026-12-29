import * as THREE from 'three/webgpu';
import * as C from '../engine/convex.js';
import {carve,panel} from '../engine/carving.js';
import {hand,loggia,crown} from './arcade.js';
import {meshSkyline} from './skyline.js';
const PI=Math.PI,tau=PI*2;
const iron='metal',ash='concrete',sand='stone';
const part=(k,name,scale,w,h,d,x,y,z,mat=ash,opt={},ry=0)=>k.box(w,h,d,mat,x,y,z,ry,{vis:carve(name,scale),...opt});
let cell=0;
function portal(k,x,y,z,W,H,yaw,d,tag){
  const skin=++cell;
  k.push(x,y,z,yaw);
  for(let i=0;i<4;i++){
    const a=panel('portal',[W,H,d],i);
    k.box(a.w-.003,a.h-.003,.241*d,ash,a.x,a.y,0,0,{vis:a.vis,tag:{...tag,skin}});
  }
  k.pop();
}
function plaza(k){
  k.paving(-22.2,-17.5,22.01,49.5,2.811,.006,.026,'paving',.24);
  for(const d of [-1,1]){
    for(let j=0;j<19;j++){
      const z=46.17-j*3.476;
      k.box(.166,.079,3.45,iron,d*3.45,.017,z,0,{ground:true,tag:{loose:true}});
      k.box(.58,.081,3.45,sand,d*3.94,.016,z,0,{ground:true,tag:{loose:true}});
      if(j%3===0){
        k.box(1.8,.09,.316,iron,d*4.992,.021,z-.048,0,{ground:true,tag:{loose:true}});
        k.box(.49,.063,.283,'bright',d*3.91,.057,z-.056,0,{ground:true,tag:{loose:true}});
      }
    }
    for(let i=0;i<5;i++){
      // Empty lamp shrines and broken waiting benches.
      const z=32-i*9.9,x=d*(9.156+Math.sin(i*5)*1.267);
      if(!i||i===4||d<0&&i>2)continue;
      k.push(x,0,z,-d*PI*.5);
      k.box(1.78,.535,1.496,ash,0,.185,0,0,{ground:true});
      ribs(k,0,1.611,0,.97,2.351,0,{},false);
      k.box(1.46,.228,1.341,iron,0,2.89,0);
      const lamp=k.box(.77,.85,.766,'bright',0,3.423,0);
      k.box(1.034,.187,.99,iron,0,3.924,0);
      for(const x of [-.45,.45])k.box(.105,1.062,.95,iron,x,3.46,0);
      k.lamps.push(Object.assign(k.worldPoint(0,3.457,0),{owner:lamp}));
      for(const s of [-1,1]){
        k.box(2.625,.26,.88,ash,2.869*s,.52,0);
        for(const a of [-.931,.931])k.box(.287,.466,.701,iron,2.869*s+a,.194,0,0,{ground:true});
      }
      k.pop();
    }
    for(let i=0;i<73;i++){
      const z=k.rnd(-24,46),x=d*k.rnd(12.2,23.38),r=k.rnd(.256,1.287);
      if(i%11===0){
        part(k,'rebar',[2.11,2.42,1.73],1.91,2.28,.173,x,.773,z,iron,{ground:true,rz:.512,rx:.432},i*.64);
      }else k.rock(x,z,r,r*k.rnd(.39,1.1),r*k.rnd(.47,.912),ash,{cuts:7,bite:.595});
    }
  }
  // Stepped approach to the lower clock. The access route remains clear.
  for(let i=0;i<2;i++)for(let a=0;a<4;a++)k.box(3.742,.25+i*.235,.597,ash,-7.2+(a-1.5)*3.77,.071+i*.118,-2.08-.621*i,0,{ground:true});
  k.object('Meridian clock',()=>dial(k,-7.299,13.365,-5.462,8.21,.197));
}
function stacks(k,arch){
  k.object('Tower 1',()=>stack(k,1,7.68,-34.51,15.4,11.8,8,4.16,0));
  k.object('Tower 2',()=>stack(k,2,-35.16,-36.51,11.47,10.44,6,4.21,.061,.099));
  k.object('Tower 3',()=>stack(k,3,35.84,-22.17,11.6,10.92,7,4.24,-.173));
  k.object('Tower 4',()=>stack(k,4,-33.81,-.764,10.28,10.4,9,4.141,.269,.241));
  k.object('Processional steps',()=>stairs(k,7.68,-27.96,9.665,27,.552,6.381));
  k.object('Sky bridge',()=>bridge(k,[-30.118,-36.78],[.207,-34.74],8.853,3.95,-1));
  k.object('Sky bridge',()=>bridge(k,[15.17,-34.51],[30.723,-22.7],16.72,4.6,1));
  k.object('Sky bridge',()=>bridge(k,[-35.31,-31.51],[-35.26,-5.41],13.12,4.311,1));
  // City aqueduct. The lower train has fallen away on the west side.
  for(const d of [-1,1]) {
    for(let j=0;j<8;j++) {
      if(d<0&&j===4)continue;
      const z=31.87-j*7.616,x=d*20.324;
      const fallen=d===-1&&[3,5,7].includes(j);
      arch(k,x,z,PI/2,7.616,8.34,1.93,fallen?.453:.008,j===7||d<0&&j===3?1:2);
      if(fallen)continue;
      if(d>0||j<3)arch(k,x,z,PI/2,7.616,6.03,1.542,.016,j===7||d<0&&j===2?1:2,8.34);
      k.box(5.71,.426,7.598,ash,x+d*2.487,8.127,z,0,{tag:{slab:true}});
      ribs(k,x+d*4.86,3.973,z-2.91,1.33,7.969,-d*PI*.5,{},true);
      if(j%2===1){
        k.box(1.22,1.5,1.031,ash,x,15.04,z+3.7);
        k.box(.18,5.922,.137,iron,x-d*.882,11.379,z+3.71);
        k.box(.27,3.81,1.14,sand,x-d*1.22,12.333,z+3.71);
      }
    }
    // Ceremonial exit behind the player, and two quiet side vaults.
    for(let i=0;i<4;i++) {
      const x=d*(3.967+i*7.934);
      arch(k,x,48.2,0,7.934,8.452,2.215,0,d===1&&i<3||d===-1?2:1);
      if(i<2)arch(k,x,48.2,0,7.934,6.76,1.66,0,i===1&&d===1?1:2,8.452);
      arch(k,(-16+i*7.528)*d+(.1*d),-57.4,0,7.528,12.7,3.2,.041,2);
    }
  }
}
export function district(k,arch){
  cell=0;
  plaza(k);
  stacks(k,arch);
  k.object('West arcade',()=>loggia(k));
}
// The cage is revealed in the stump of a sheared concrete pier. It stays
// attached to that same piece, so a later pull can extract the metal.
function spall(w,p,kids,structure){
  const root=kids.filter(k=>!k.body&&k.struct&&k.vol>.073).sort((a,b)=>a.pos.y-b.pos.y)[0];
  if((!root||root.pos.y>p.pos.y+.224)&&!p.ground||!structure||!p.tag?.tower)return;
  const width=Math.min(.594,p.ext[0]*1.62),ht=Math.min(p.ext[1]*.852,1.472);
  const support=root&&root.pos.y<=p.pos.y+.224?root:null;
  const at=support?support.pos.clone().add(new THREE.Vector3(.011,support.ext[1]+ht*.31,-.016).applyQuaternion(support.quat)):p.pos.clone().add(new THREE.Vector3(.011,-p.ext[1]+ht*.483,-.016).applyQuaternion(p.quat));
  const cage=w.addStatic([C.box(width*.68,ht,.145)],iron,at,p.quat,{ground:!support,vis:carve('rebar',[width,ht,width]),isBox:true,tag:{steel:true,tower:p.tag.tower,service:true,level:p.tag.level}});
  if(!cage)return;
  cage.col.setSolverGroups(0);
  cage.objectId=p.objectId;cage.dent=.288;cage.cap=7;
  cage.struct=structure;structure.pieces.add(cage);if(support)w.bond(support,cage,support.pos);
  w.stress(cage,.22,p.rand-.5);w.dirty.add(structure);
}
export function beyond(stage,g){
  g.world.on.spall=(...a)=>spall(g.world,...a);
  return [meshSkyline(stage)];
}
function ribs(k,x,y,z,sz,ht,yaw,tag,g){
  part(k,'fluting',[sz,ht,sz*1.14],sz-.01,ht,sz*.879,x,y,z,ash,{ground:g,tag:{...tag,pier:true}},yaw);
}
// Concrete outside, steel inside. Every pier, tie, panel and floor carries
// a storey number so a failure can propagate between floors, never up glass.
function stack(k,id,x,z,W,D,floors,H,yaw,lean=0){
  const feature=id===1,w=W/3,d=D/2;
  k.push(x,-Math.abs(lean)*W*.45,z,yaw,0,lean);
  let base=0;
  for(let f=0;f<floors;f++){
    const h=f===0&&feature?6.4:H;
    const slab=.491,bay=h-slab-.006,y=base+bay*.5;
    const t={tower:id,level:f},g=!f,big=f<2;
    const size=big?1.11:.841;
    for(let i=0;i<=3;i++)for(const s of [-1,1]){
      const r=-W*.5+i*w;
      if(!g&&i===1&&f===floors-1&&id===4)continue;
      ribs(k,r,y,s*D*.5,size,bay,s<0?PI:0,t,g);
    }
    for(const s of [-1,1]){
      ribs(k,s*W*.5,y,0,size,bay,s*PI*.5,t,g);
      if(f%3===0||feature)ribs(k,s*w*.5,y,0,size*.742,bay,0,t,g);
    }
    const deck=base+h-slab*.5;
    for(let a=0;a<3;a++)for(let b=0;b<2;b++){
      const width=(W+1.36)/3,dep=(D+1.37)/2;
      const cx=width*(a-1),cz=dep*(b-.5);
      k.box(width-.016,slab,dep-.019,ash,cx,deck,cz,0,{tag:{...t,slab:true}});
      // Ribbed edges, gutters and occasional exposed steel.
      if(f%3===0&&b===1){
        k.box(width-.016,.16,.463,iron,cx,deck+.178,D*.5+.493,0,{tag:t});
        k.box(width-.013,.38,.524,sand,cx,deck-.153,D*.5+.724,0,{tag:t});
      }
    }
    // Two open public storeys at the base, narrow shadowed offices above.
    for(let a=0;a<3;a++)for(const s of [-1,1]){
      const cx=w*(a-1);
      if(f===0||f===1&&a===1||f===3&&s===1&&feature||id===4&&f===floors-2&&a!==0)continue;
      const rz=s*(D*.5-(a===1?1.04:.328));
      // Shifted, recessed window rows break up the grid.
      if(((f*5+a*11+id*3)%13===6||feature&&f>=5&&a===(f===5?0:f===6?1:2))&&f>2){
        const top=bay*.44;
        k.put([C.box(w-size-.045,top,.351),C.box(w-size-.056,.139,.802,0,top*.5)],ash,cx,y-bay*.27,rz,0,0,0,{tag:{...t,skin:++cell}});
        for(const d of [-1,1])k.beam([cx+d*.594,y-.21,rz],[cx+d*.678,y+.633,rz+d*.221],.052,.056,iron,{tag:t});
      }else if(f%4===3&&s<0){
        k.box(w-size-.041,bay-.031,.422,ash,cx,y,rz,0,{tag:{...t,skin:++cell}});
      }else portal(k,cx,y,rz,w-size-.02,bay-.007,s<0?PI:0,a===1?2.24:1.55,t);
    }
    for(const s of [-1,1]){
      for(let j=0;j<2;j++){
        const cz=d*(j-.5);
        if(f===0||f===3||f===4&&j===1&&feature)continue;
        if(f%3===2||j===0)portal(k,s*(W*.5-.271),y,cz,d-size-.035,bay-.016,PI*.5*s,1.721,t);
        else k.box(.46,bay-.013,d-size-.06,ash,s*(W*.5-.52),y,cz,0,{tag:{...t,skin:++cell}});
      }
      if((feature||id===3)&&f<7) {
        const edge=s*(W*.5+.68),len=bay+.455;
        k.box(.342,len,1.168,iron,edge,y+.215,-1.02,0,{tag:{...t,service:true}});
        k.box(.157,len,.742,sand,edge+s*.247,y+.215,-.74,0,{tag:{...t,service:true}});
      }
    }
    if(feature&&f<7){
      // Two fluted gate piers run up the entire processional front.
      // The upper lintel wraps a recessed clock face with a broken hand.
      for(const s of [-1,1]){
        const edge=s*(W*.5-.211),z=D*.5+1.079;
        const service={...t,service:true};
        k.put(C.box(1.759,h-.031,1.101,0,0,0,.894),ash,edge,y+.215,z,0,0,0,{tag:service});
        k.box(.231,h-.043,.313,sand,edge-s*.671,y+.218,z+.591,0,{tag:service});
        if(f===2||f===5){
          k.box(3.11,.48,1.61,iron,edge,base+h-.42,z+.249,0,{tag:service});
          k.put(C.box(2.56,8.14,.092,0,-4.027,-.105),'paper',edge,base+h-.28,z+1.18,0,0,0,{tag:service,vis:carve(s>0?'flag':'banner',[2.87,3.76,2.81])});
        }
      }
      if(f===2){
        k.box(W-.327,1.43,1.44,ash,0,base+h-.115,D*.5+.988,0,{tag:t});
        for(const d of [-1,1]){
          k.box(W-.879,.206,1.71,sand,0,base+h-.115+.616*d,D*.5+.988,0,{tag:t});
          part(k,'rebar',[3.53,1.04,1.23],3.46,1,.331,d*3.81,base+h-.126,D*.5+1.864,iron,{tag:t});
        }
        k.put(C.cyl(.773,.774,.47,12),iron,0,base+h-.115,D*.5+1.91,0,PI/2,0,{tag:t});
      }
    }
    if(feature&&f===1){
      // A deep nave containing a second arcade behind the gateway.
      portal(k,0,y,-1.09,w+.03,bay,0,2.5,t);
      for(const s of [-1,1])k.box(.145,.235,6.4,'bright',s*w*.5,y+1.52,.39,0,{tag:t});
    }
    base+=h;
  }
  // Roof gardens have died back. The top of every stack has a different profile.
  const t={tower:id,level:floors};
  crown(k,id,W,D,base,t);
  for(const d of [-1,1]){
    const fin=feature?(d<0?4.36:7.13):id===2?1.41:id===3?.89:2.26;
    for(let j=0;j<2;j++)ribs(k,d*(W*.5-.35),base+fin*.5,(j-.5)*(D-.4),1.47,fin,d*PI*.5,t,false);
    if(id!==4){
      k.box(1.242,fin,D-1.561,ash,d*(W*.5-.35),base+fin*.5,0,0,{tag:t});
      k.box(1.247,.113,D+.936,sand,d*(W*.5-.35),base+fin+.057,0,0,{tag:t});
    }
    if(feature){
      k.col(.118,.057,6.14,iron,d*(W*.5-.35),base+fin+.11,3.21,6,{tag:t});
      k.col(.164,.099,.641,'bright',d*(W*.5-.35),base+fin+6.25,3.21,6,{tag:t});
    }
  }
  k.pop();
}

function stairs(k,x,z,width,count,depth,H){
  k.push(x,0,z);
  const w=width/3,rise=H/count;
  // Individual treads rest on four sloping beams. A landing and a pair
  // of abutments carry each third, leaving the undercroft open to play.
  for(let i=0;i<count;i++){
    const y=H*(i+1)/count,t=Math.min(.429,y+.109),zz=(count-i-.5)*depth;
    for(let j=0;j<3;j++){
      const xx=(j-1)*w;
      k.box(w-.015,t,depth-.009,i%6===5?sand:ash,xx,y-t*.5,zz,0,{ground:i<2,
        tag:{slab:true,tread:true,depth,index:i,rise,count}});
    }
  }
  for(const dir of [-1,1]){
    for(const t of [1.37,4.11]){
      for(const i of [2,9,18]){
        const last=i===2?9:i+9,x=t*dir;
        const point=j=>[x,j*rise-.448,(count-j)*depth];
        k.beam(point(i),point(last),.569,.481,ash,{ext:.025,ground:i===2,tag:{pier:true,strut:true}});
      }
    }
    for(let i=2;i<count;i+=3){
      const y=rise*(i+1),z=(count-i+.5)*depth;
      const x=(width*.5+.411)*dir;
      const post=i<5||i%9===8,ht=post?y+.531:1.34;
      const link=k.put([C.box(.813,ht,depth*3-.014),
        C.box(.892,.131,depth*3-.014,0,ht*.5+.042)],ash,x,y+.43-ht*.5,z,0,0,0,
        {ground:post,tag:{pier:true,parapet:true}});
      if(post)k.box(.978,.175,1.697,iron,x,y+.593,z);
    }
  }
  for(const i of [9,18,27]){
    const y=i*rise-.662,z=(count-i)*depth+.211;
    for(const d of [-1,1]){
      k.box(4.776,.416,.789,ash,d*2.39,y-.225,z,0,{tag:{slab:true}});
      ribs(k,d*3.53,(y-.514)*.5,z,.997,y-.307,0,{rib:true},true);
      k.beam([d*3.51,.306,z],[d*.42,y-.28,z],.131,.166,iron,{ext:.062,ground:true});
    }
  }
  k.pop();
}

// A pair of long, asymmetric transfer bridges. Their stays meet the towers
// at independent sockets. Cut a stay and the deck is still held by its peers.
function bridge(k,a,b,Y,depth,side=1){
  const X=b[0]-a[0],Z=b[1]-a[1],L=Math.hypot(X,Z),N=Math.max(4,Math.round(L/3.5)),l=L/N;
  k.push(a[0],Y,a[1],-Math.atan2(Z,X));
  for(let i=0;i<N;i++) {
    const x=(i+.5)*l;
    k.put([C.box(l-.012,.429,depth*.834,0,-.47,0),C.box(l-.023,.923,.22,0,.193,.419*depth),C.box(l-.023,.923,.22,0,.193,-.419*depth)],ash,x,.364,0,0,0,0,{tag:{slab:true,span:true,deck:true,bay:i,grade:Y},vis:carve('span',[l,3.76,depth])});
    for(const d of [-1,1]) {
      if(i%2===1)k.box(.135,.64,.156,iron,x,.106,d*.479*depth,0,{tag:{bay:i,deck:true}});
      const h=.56+Math.abs((i+.5)/N-.5)**2*9.2;
      k.box(l-.011,h,.263,ash,x,-.333-h*.5,d*.312*depth,0,{tag:{bay:i,deck:true}});
    }
  }
  for(const d of [-1,1]){
    const z=d*.408*depth;
    for(let i=0;i<=N;i++){
      const x=i*l,high=5.39*side*.5+4.9,fy=u=>1.69+high*Math.pow(u-.417,2)*2.26;
      const y=fy(i/N);
      if(i>0)k.beam([x-l,fy((i-1)/N),z],[x,y,z],.104,.136,iron,{ext:.048});
      k.beam([x,.859,z],[x,y,z],.118,.119,iron,{ext:.055,tag:{hanger:i+1,side:d}});
      if(i!==N&&i%2===0){
        k.beam([x,.991,z],[x+l,fy((i+1)/N),z],.069,.051,iron,{ext:.032,tag:{tie:i}});
      }
    }
  }
  k.pop();
}

function dial(k,x,y,z,R,angle){
  k.push(x,y,z,angle);
  const tag={dial:true};
  const block=C.extrude([[-.113*R,-.123*R],[.113*R,-.123*R],[.146*R,.118*R],[-.146*R,.118*R]],-.118*R,.118*R);
  const stone=carve('voussoir',R);
  for(let i=0;i<24;i++){
    const a=tau*i/24;
    k.put(block,ash,R*Math.sin(a),R*Math.cos(a),0,0,0,-a,{tag,vis:stone});
    if(i%3===0){
      k.put(C.box(.116*R,.311*R,.286*R,0,0,0,.72),iron,R*1.215*Math.sin(a),R*1.215*Math.cos(a),0,0,0,-a,{tag});
      if(i%6===0)k.box(.062*R,.039*R,.306*R,'bright',R*1.316*Math.sin(a),R*1.316*Math.cos(a),0,0,{rz:-a,tag});
    }
  }
  // A gnomon on two pivots crosses the eye of the stone clock.
  k.box(1.361,.687,R*.36,iron,0,0,0,0,{tag});
  k.put(C.cyl(1.228,1.061,3.271,24),iron,0,0,0,0,PI/2,0,{tag});
  k.put(C.cyl(1.102,.855,.47,24),sand,0,0,1.852,0,PI/2,0,{tag});
  k.put(C.cyl(.628,.474,.27,20),'bright',0,0,2.182,0,PI/2,0,{tag});
  for(let i=0;i<24;i++){
    const a=i*tau/24,sz=i%4===0?.944:.531;
    k.box(.132,sz,.42,sand,(R*.867-sz*.46)*Math.sin(a),(R*.867-sz*.46)*Math.cos(a),.482,0,{tag,rz:-a});
  }
  hand(k,R,tag);
  for(const s of [-1,1]){
    k.beam([s*R*.885,.044*R,.21],[s*R*.547,-y+.637,.645],.461,.64,iron,{tag,ext:.2});
    ribs(k,s*R*.574,-y*.697,0,1.389,y*.618,0,{dial:true},true);
  }
  k.put(C.box(R*1.578,1.57,3.41,0,0,0,.91),ash,0,-y+.686,0,0,0,0,{ground:true,tag});
  for(let i=0;i<2;i++)k.box(R*(1.833-.097*i),.241,3.941-.171*i,sand,0,-y+.029+i*.238,0,0,{ground:true,tag});
  k.pop();
}

