import * as C from '../engine/convex.js';
import {finish} from './gate.js';
const iron=s=>finish(s,2),brass=s=>finish(s,8),reed=s=>finish(s,11);
// All furniture belongs to its host object. No bright caps or balusters
// remain in the water when the span has fallen.
export function railPost(k,x,y,z,end){
  const w=end?.231:.172;
  k.put([C.box(w,1.21,w,0,.795,0),iron(C.box(w*1.41,.082,w*1.41,0,.41,0)),
    iron(C.box(w*1.2,.064,w*1.2,0,1.388,0)),brass(C.cyl(w*.559,w*.678,.05,9,1.44)),
    iron(C.cyl(w*.6,w*.27,.114,9,1.519))],'lacquer',x,y,z,0,0,0,{grain:1});
}
export function lanternCap(k,x,y,z){
  const m=k.put([C.cyl(.071,.123,.146,10,.09),C.cyl(.123,.027,.185,10,.255),
    reed(C.cyl(.09,.075,.034,9,.031))],'metal',x,y+1.547,z);
  if(m)m.tag={finial:true};
}
export function gallery(k,W,D,y){
  const step=W*2/6;
  for(const s of [-1,1]){
    // The bargeboard rises towards each corner. The inner edge is a
    // continuous black band at a distance, split at the six rafters.
    for(let i=-4;i<4;i++){
      const h=j=>y+.122+.431*Math.pow(j/4,4),x=i*step;
      const A=[x,h(i),s*(D+1.24)],B=[x+step,h(i+1),s*(D+1.24)];
      k.beam(A,B,.226,.316,'tile',{ext:.022,tag:{apron:true}});
      k.beam([A[0],A[1]-.09,A[2]+s*.117],[B[0],B[1]-.09,B[2]+s*.117],.021,.034,'straw',{ext:.007});
      for(let j=0;j<4;j++){
        const f=i+(j+.5)/4;
        k.beam([f*step,y+.07,s*(D-.12)],[f*step,h(f)-.149,s*(D+1.36)],.117,.107,'wood');
      }
    }
    // Open the centre as a view to the bank. Painted transoms create
    // a finer layer of detail when seen from inside the room.
    for(const cx of [-1,0,1]){
      const p=[C.box(3.52,.09,.097,0,.09),C.box(3.52,.089,.107,0,-.371)];
      for(let j=-7;j<=7;j++)p.push(C.box(.035,.456,.072,j*.226,-.14));
      k.put(p,'wood',cx*3.577,y-.187,s*(D+.079));
    }
    for(const end of [-1,1]){
      const x=end*W,z=s*D;
      for(const h of [1.175,3.651])k.put([C.box(.329,.165,.331),
        reed(C.box(.335,.027,.336,0,-.027))],'tile',x,h,z);
      k.beam([x,y-.744,z],[x+end*1.12,y+.08,z+s*.762],.146,.173,'wood');
      k.beam([x,y+.132,z],[x+end*1.824,y+.586,z+s*1.238],.212,.221,'tile');
    }
    const length=2.784;
    const endCap=(r0,r1,H,N,Y)=>C.transform(C.cyl(r0,r1,H,N,Y),{elements:[1,0,0,0,0,1,0,0,0,0,1,0,s*(length*.5-.181),0,0,1]});
    k.put([C.box(length,.211,.354),iron(C.box(length,.089,.526,0,-.088)),
      reed(C.box(length,.039,.395,0,.068)),iron(endCap(.218,.181,.332,10,.139)),
      brass(endCap(.123,.071,.199,10,.394))],
       'tile',s*length*.5,y+2.972,0);
  }
  // Bell and red striker on the far side of the open centre.
  const h=y-.63,z=-D-.121;
  k.put([C.cyl(.017,.017,.427,7,.289),C.cyl(.043,.043,.054,9,.076)],'straw',0,h,z);
  k.put([C.cyl(.221,.221,.069,13,-.249),C.cyl(.209,.114,.333,13,-.053),
    brass(C.cyl(.1,.092,.052,8,.128))],'metal',0,h,z,0,0,0,{tag:{bell:true}});
  k.put([C.cyl(.013,.013,.395,6,.126),C.box(.11,.38,.012,0,-.21)],'lacquer',0,h-.557,z);
}
