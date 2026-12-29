import {sprig} from '../engine/boughs.js';
import * as C from '../engine/convex.js';
import { carve } from '../engine/carving.js';

// Each gallery roof sits on a ring of beams above the bracketed posts.
export function pagoda(k,...params){return k.object('Pagoda',()=>paged(k,...params))}
function paged(k,x,y,z,s=1,angle=0,floors=3) {
  k.push(x,y,z,angle);
  const b=s*2.97,t=.485*s;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    k.box(b*.666,t,b*.666,'stone',i*b*.666,t*.44,j*b*.666,0,{ground:true});
  }
  let base=t*.94;
  for(let i=0;i<floors;i++){
    const f=s*(1-i*.105),hw=2.26*f,h=f*(i?2.86:3.12),roof=f*4.24;
    for(let j=0;j<4;j++) {
      k.push(0,base,0,j*Math.PI*.5);
      k.col(.158*f,.143*f,h,'lacquer',hw,0,hw,8);
      for(const y of [.12,h*.93])k.box(2*hw+.325*f,.217*f,.162*f,'wood',0,y,hw);
      k.box(2*hw+.064*f,.304*f,.476*f,'lacquer',0,h+.092*f,hw);
      if(!i&&j!==0&&j!==2||i){
        for(const d of [-1,1]){
          const W=hw-.144*f,Y=h-.355*f;
          k.put(C.box(W,Y,.139*f),'wood',d*.5*hw,h*.49,hw,0,0,0,{vis:carve('lattice',[W,Y,1.18*f])});
        }
      }
      const r=roof;
      const p=slope=>[[-r,(slope-.071)*r,r],[r,(slope-.071)*r,r],[r*.296,(slope+.383)*r,r*.296],[-r*.296,(slope+.383)*r,r*.296]];
      const deck=C.hexa([...p(-.041),...p(.036)]);
      k.put(deck,'tile',0,h-.448*f,0,0,0,0,{vis:carve('eave',r),tag:{eave:true}});
      k.pop();
    }
    const Y=base+h+.517*f;
    if(i<floors-1){
      const wd=hw*2+.166;
      for(let j=-1;j<=1;j++)k.box(wd,.28*f,wd*.333,'wood',0,Y,j*wd*.333);
      base=Y+.142*f;
    }else{
      k.put(C.cyl(.397*f,.081*f,3.779*f,8,1.64*f),'metal',0,Y+.485*f,0,0,0,0,{vis:carve('finial',2.69*f)});
      k.box(2.51*f,.29*f,2.51*f,'tile',0,Y+.637*f,0);
    }
  }
  for(const d of [-1,1])votive(k,d*.934*s,.446*s,-.522*s,.843*s,0);
  k.pop();
}

// Small fittings use an artist-built shell and simple physical hulls. Components
// with different functions, such as the lamp, cap and post, can detach separately.
export function toro(k,x,z,s,ry=0,tilt=0) {
  const q=2.38*s;
  k.push(x,0,z,ry,tilt,tilt*.54);
  const radii=[[.286,.181,0,.151],[.112,.095,.151,.572],[.136,.232,.572,.676],[.157,.163,.676,.851],[.317,.091,.851,1.017],[.081,.034,1.017,1.161]];
  for(let i=0;i<6;i++){
    const [a,b,y,Y]=radii[i],lamp=i===3;
    const part=k.put(C.cyl(q*a,q*b,(Y-y)*q,8,(Y+y)*q*.5),lamp?'bright':'stone',0,0,0,0,0,0,{vis:carve('toro',q,i),ground:i===0,tag:{lamp}});
    if(lamp&&part){const light=k.worldPoint(0,q*.754,0);light.owner=part;k.lamps.push(light)}
  }
  k.pop();
}
export function rope(k,x,y,z,s=1,ry=0){
  k.push(x,y,z,ry);
  for(let side of [-1,1]){
    const halves=[];
    for(let i=0;i<4;i++){
      const u=(i+.5)*.25;halves.push(C.box(.517*s,(.133+.23*u)*s,.126*s,side*2.02*u*s,(u*u-1)*.54*s,0));
    }
    k.put(halves,'straw',0,0,0,0,0,0,{vis:carve(side<0?'braidL':'braidR',s),tag:{rope:true}});
    for(let j=0;j<4;j++){
      const u=(j+.82)*.25,r=s*(.84+k.r()*.28);
      k.put(C.box(.117*r,.621*r,.019*r,0,-.27*r,.102*r),'paper',side*2.02*u*s,(u*u-1)*.54*s,0,k.rnd(-.42,.37),k.rnd(-.17,.15),k.rnd(-.16,.16),{vis:carve(j%2?'paperR':'paperL',r)});
    }
  }
  k.pop();
}
export function votive(k,x,y,z,s=1,ry=0){
  const shells=[C.box(1.21*s,.105*s,.665*s,0,.42*s,0),C.cyl(.22*s,.149*s,.29*s,8,.61*s)];
  for(const d of [-1,1])shells.push(C.box(.12*s,.4*s,.56*s,d*.466*s,.2*s,0),C.box(.163*s,.299*s,.16*s,d*.41*s,.62*s,.048*s,.65,.65));
  return k.put(shells,'wood',x,y,z,ry,0,0,{vis:carve('offering',s),ground:y<=.03,tag:{offering:true}});
}
export function banner(k,x,y,z,s=1,ry=0,white=false){
  return k.put(C.box(s*.89,s*2.145,s*.045,0,-1.067*s,-.041*s),'paper',x,y,z,ry,0,0,{vis:carve(white?'flag':'banner',s),tag:{banner:true}});
}
export function pineTree(k,...params){return k.object('Pine',()=>pineForm(k,...params))}
function pineForm(k,x,z,s=1,dir=1,rot=0,bare=false){
  // The trunk follows the bends in the model. Each fork carries its own foliage.
  const length=s*9.54;
  k.push(x,-.146,z,rot+(dir>0?Math.PI:0));
  const chain=[
    [.158,-.46,.175,-.314,.116], [.175,-.316,.167,-.174,.059],
    [.169,-.174,-.008,-.073,.048],[-.009,-.079,-.009,.178,.045],
    [-.021,.019,.327,.049,.055],[.279,.058,.46,-.022,.051],
    [-.158,.314,-.433,.285,.055],[-.004,.139,-.122,.394,.089],
    [-.054,.273,.181,.264,.058]
  ];
  const top=[];
  for(let i=0;i<chain.length;i++){
    const [x0,y0,x1,y1,r]=chain[i],X=((x0+x1)*.5-.158)*length,Y=((y0+y1)*.5+.468)*length;
    const dx=x1-x0,dy=y1-y0;
    const hull=C.cyl(length*r,length*r*(i?.86:.55),(Math.hypot(dx,dy)+.021)*length,7);
    const an=-Math.atan2(dx,dy),c=Math.cos(an),si=Math.sin(an);
    for(const f of hull.f){
      for(let j=0;j<f.p.length;j+=3){const a=f.p[j],b=f.p[j+1]; f.p[j]=a*c-b*si+X; f.p[j+1]=a*si+b*c+Y;}
      f.n=C.faceNormal(f.p);
    }
    const vis=carve('blackPine',length,i,true,[-length*.158,length*.468,0]);
    const p=k.put(hull,'wood',0,0,0,0,0,0,{ground:i===0,vis,tag:{pine:true},grain:Math.abs(dx)>Math.abs(dy)?0:1});
    top.push(p);
    if(i<4||!p||bare)continue;
    // Sparse twig fans just beyond the last carved knot. The distinct
    // sprays break up blunt cuts when viewed against pale sky.
    const near=Math.abs(x)<14&&z>4&&z<32;
    if(near){
      const dot=C.mulberry((x*17971+z*10733+i*7841)|0);
      const color=i===6||i===7||(i===5&&x>0);
      const root=k.worldPoint((x1-.158)*length,(y1+.465)*length,0);
      for(let j=0;j<9;j++){
        const phi=rot+(dir>0?Math.PI:0)+(dx<0?Math.PI:0)+(dot()-.5)*2.59;
        const size=(.555+dot()*.901)*s;
        sprig(k,p,root,color&&j%4?'spray':'cedar',size,phi,dot(),(dot()-.43)*.79);
      }
      if(i===6&&z>20){
        for(let j=0;j<24;j++){
          const az=rot+(dir>0?0:Math.PI)+(dot()-.32)*2.93;
          const origin=k.worldPoint((x1-.158+dot()*.119)*length,(y1+.413+dot()*.073)*length,dot()*.57);
          sprig(k,p,origin,j%3===0?'cedar':'spray',s*(.692+dot()*.94),az,dot(),-.11-dot()*.48);
        }
      }
    }
    for(let j=0;j<14;j++){
      const a=k.r(),mx=x0+a*dx,my=y0+a*dy;
      const offset=[(mx-.158)*length-X+k.rnd(-.53,.53)*s,(my+.48)*length-Y+k.rnd(-.22,.64)*s,k.rnd(-.79,.79)*s];
      k.leaf(p,offset,k.rnd(1.52,2.92)*s*(near?.797:1),2,k.rnd(-.21,.21),k.r());
    }
  }
  for(let i=0;i<3;i++){
    const angle=i*2.0944+.43;
    const j=1.17*s;
    const foot=[C.box(j*.68,j*.314,j*.783,j*.482,j*.143,0,.74,.53),C.box(j*.524,j*.17,j*.531,j*.927,j*.09,0,.88,.63)];
    k.put(foot,'wood',0,.066*s,0,angle,0,0,{ground:true,grain:0,vis:carve('root',j),tag:{root:true}});
  }
  k.pop();return top;
}

// Each eave tile group has its own structural slab, hips and a row of separable rolls.
// Fit a local sloping plane to the painted tile surface once when the hall is built.
export function ridgeRoof(k,W,D,H,y) {
  const cols=13,rows=9,dx=2*W/cols,dz=2*D/rows;
  const cells=[];
  for(let i=0;i<cols*rows;i++){
    const vis=carve('hipRoof',[W*2,H/.396,D/.426],i,true,[0,H*.443,0]);
    const P=vis.pos,x=(i%cols-6)*dx,z=(Math.floor(i/cols)-4)*dz;
    let c=0,ix=0,iz=0,iy=0,xx=0,xz=0,zz=0,xy=0,yz=0;
    for(let j=0;j<P.length;j+=3){
      const X=P[j]-x,Z=P[j+2]-z,Y=P[j+1];
      c++;ix+=X;iz+=Z;iy+=Y;xx+=X*X;xz+=X*Z;zz+=Z*Z;xy+=X*Y;yz+=Y*Z;
    }
    xx-=ix*ix/c;zz-=iz*iz/c;xy-=ix*iy/c;yz-=iz*iy/c;xz-=ix*iz/c;
    const det=Math.max(.001,xx*zz-xz*xz);
    const clamp=v=>Math.max(-.95,Math.min(.95,v));
    const ax=clamp((xy*zz-yz*xz)/det),az=clamp((yz*xx-xy*xz)/det),base=(iy-ix*ax-iz*az)/c;
    const panel=(X,Z)=>base+ax*(X-x)+az*(Z-z);
    function tile(cx,r,top,bottom) {
      const v=[];
      for(let d of [bottom,top])for(let [sx,sz] of [[-1,1],[1,1],[1,-1],[-1,-1]]){
        const X=cx+sx*r,Z=z+sz*dz*.5;
        v.push([X,panel(X,Z)+d,Z]);
      }
      return C.hexa(v);
    }
    const shells=[tile(x,dx*.5,.022,-.192)];
    for(let j=0;j<4;j++)shells.push(tile(x+(j-1.5)*dx/4,dx*.098,.112,.022));
    const p=k.put(shells,'tile',0,y,0,0,0,0,{vis,tag:{roof:true},grain:2});
    if(p){
      for(let neighbour of [i%cols?cells[i-1]:null,cells[i-cols]]){
        if(neighbour&&Math.abs(neighbour.pos.y-p.pos.y)<2.4)
          k.w.bond(p,neighbour,p.pos.clone().lerp(neighbour.pos,.5));
      }
    }
    cells.push(p);
  }
  return cells;
}

