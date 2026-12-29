// The main shrine gate. Each curved rail is a separate timber. Its ferrules
// and thin gold leaf belong to the same solid and follow both sides of a cut.
import * as C from '../engine/convex.js';
import {carve} from '../engine/carving.js';
import {rope} from './fittings.js';

export function finish(shell, id) {
  for (const f of shell.f) f.m = id;
  return shell;
}
const gilt=s=>finish(s,8), black=s=>finish(s,2);
const band=(r,y,h=.028)=>gilt(C.cyl(r,r,h,16,y));
function crown(k) {
  // Upturned tips, the underside stepped back from the upper cap.
  // Taper the ends of the upper and lower rails independently.
  const sweep=x=>.018*x*x+.29*Math.max(0,Math.abs(x)-3.91)**2;
  const strip=(xa,xb,ha,hb,w0,w1,z=0)=>C.hexa([
    [xa,ha+sweep(xa),z+w0],[xb,ha+sweep(xb),z+w0],
    [xb,ha+sweep(xb),z-w0],[xa,ha+sweep(xa),z-w0],
    [xa,hb+sweep(xa),z+w1],[xb,hb+sweep(xb),z+w1],
    [xb,hb+sweep(xb),z-w1],[xa,hb+sweep(xa),z-w1]
  ]);
  for (const side of [-1,1]) {
    const bays=[0,1.76,3.41,4.18,4.81];
    for (let i=1;i<bays.length;i++) {
      const a=bays[i-1],b=bays[i],A=side<0?-b:a,B=side<0?-a:b;
      const ribs=[],upper=[];
      if(i<4) {
        ribs.push(strip(A,B,0,.366,.247,.293),black(strip(A,B,-.104,0,.234,.236)));
        ribs.push(gilt(strip(A,B,.366,.404,.306,.318)));
        for(const s of [-1,1]) {
          const end=i===3;
          const x0=end?(side<0?A:B-.13):B-.062;
          ribs.push(black(strip(x0,x0+(end?.13:.058),-.048,.36,.031,.035,s*.291)));
          if(!end)continue;
          const dx=side<0?A+.148:B-.18;
          ribs.push(gilt(strip(dx,dx+.03,.008,.354,.017,.02,s*.291)));
        }
        k.put(ribs,'lacquer',0,6.664,0,0,0,0,{grain:0,tag:{head:true}});
      }
      upper.push(strip(A,B,.4,.573,.31,.378),strip(A,B,.573,.704,.41,.436));
      upper.push(gilt(strip(A,B,.551,.572,.39,.406)));
      if(i===4) {
        const s=side<0?A:B-.128;
        upper.push(strip(s,s+.128,.685,.825,.453,.448));
        upper.push(gilt(strip(s,s+.128,.813,.86,.462,.456)));
      }
      k.put(upper,'tile',0,6.664,0,0,0,0,{grain:0,tag:{head:true}});
    }
  }
}

export function processionGate(k) {
  return k.object('Shrine gate',()=>{
    k.push(0,0,21.43,0,0,-.004);
    for(const d of [-1,1]) {
      const X=y=>d*(3.226-y*.039);
      const foot=[C.cyl(.654,.584,.156,12,.062),C.cyl(.566,.463,.452,12,.353),C.cyl(.508,.519,.085,12,.614)];
      k.put(foot,'stone',X(.25),0,0,0,0,0,{ground:true});
      // The flared foot, pole, lacquered upper and collar can all separate.
      k.put([C.cyl(.444,.408,2.41,16),black(C.cyl(.479,.458,.564,16,-.934)),band(.473,-.661,.038),band(.463,-.541,.018)],
        'lacquer',X(1.84),1.84,0,0,0,d*.039,{grain:1,tag:{gate:true}});
      k.put([C.cyl(.41,.368,3.116,16),band(.427,1.439,.052),band(.419,1.347,.024)],
        'lacquer',X(4.591),4.591,0,0,0,d*.039,{grain:1,tag:{gate:true}});
      for(const [y,r] of [[1.193,1.372],[4.471,1.257],[6.054,1.178]]){
        k.put(C.cyl(.315*r,.309*r,.324*r,14),'metal',X(y),y,.002,0,0,d*.039,{vis:carve('collar',r)});
      }
      k.put([C.cyl(.438,.568,.321,16),band(.565,.163,.035)],'lacquer',X(6.27),6.276,0);
      k.put(C.box(1.23,.472,.759,0,0,0,1.12),'wood',X(6.512),6.5,0,0,0,d*.053,{vis:carve('scroll',1.31)});
      // The central rail is dovetailed into each post. The black endcaps
      // are on the same timber, so there are no floating ornaments.
      const bar=[C.box(3.98,.405,.262,1.99*d,0,0),black(C.box(.211,.448,.292,3.98*d,0,0)),
        gilt(C.box(.038,.419,.282,3.823*d,0,0)),gilt(C.box(3.76,.025,.28,1.88*d,-.191,0))];
      k.put(bar,'lacquer',0,5.048,0,0,0,0,{grain:0});
    }
    k.put([C.box(.447,1.47,.285),black(C.box(.749,1.189,.178,0,-.018,.213))],
      'lacquer',0,5.921,.015,0,0,0,{grain:1});
    k.put(C.box(.583,1.261,.114),'wood',0,5.897,.383,0,0,0,{vis:carve('tablet',1.214)});
    rope(k,0,4.907,.368,1.405);
    crown(k);
    k.pop();
  });
}
