// Original, seamless, linear data map for the Sumiwari materials.
// R: pooled mineral relief, G: chips and chisel cuts, B: timber fibres.
// Regenerate with node tools/cutstone.mjs from the game directory.
import sharp from 'sharp';
import {fileURLToPath} from 'node:url';
const size=1024, data=Buffer.alloc(size*size*3);
let state=0x4a57c9;
const rng=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
const lut=new Float32Array(1024*1024);
for(let i=0;i<lut.length;i++)lut[i]=rng();
const {floor,sin,abs,min,max,sqrt,pow,cos}=Math;
const unit=v=>min(1,max(0,v)),sat=v=>(unit(v)*255+.5)|0;
const blend=x=>x*x*(3-2*x);
const ss=(a,b,x)=>blend(unit((x-a)/(b-a)));
function sample(ix,iy,w,h,seed) {
  const i=(ix%w+w)%w, j=(iy%h+h)%h;
  return lut[(i*1591+j*17953+seed*13513)&1048575];
}
function noise(x,y,w,h=w,seed=0) {
  x*=w;y*=h;
  const ix=floor(x),iy=floor(y),u=blend(x-ix),v=blend(y-iy);
  const a=sample(ix,iy,w,h,seed)*(1-u)+sample(ix+1,iy,w,h,seed)*u;
  const b=sample(ix,iy+1,w,h,seed)*(1-u)+sample(ix+1,iy+1,w,h,seed)*u;
  return a+v*(b-a);
}
function vein(u,v,n) {
  const x=u*n,y=v*n,ix=floor(x),iy=floor(y);
  let a=9,b=9,k=0;
  for(let j=iy-1;j<=iy+1;j++)for(let i=ix-1;i<=ix+1;i++){
    const dx=i+sample(i,j,n,n,41)-x, dy=j+sample(i,j,n,n,147)-y;
    const d=dx*dx+dy*dy;
    if(d<a){b=a;a=d;k=sample(i,j,n,n,94)}
    else if(d<b)b=d;
  }
  return [sqrt(b)-sqrt(a),k];
}
for(let j=0;j<size;j++)for(let i=0;i<size;i++) {
  const x=i/size, y=j/size, idx=(j*size+i)*3;
  const grit=noise(x,y,336,356,40)-.5,micro=rng()-.5,g=noise(x,y,123,127,9)-.5;
  const r=noise(x,y,59,63,11)-.5,f=noise(x,y,26,31,3)-.5;
  const a=noise(x,y,12,10,24)-.5,b=noise(x,y,5,5,21)-.5,c=noise(x,y,3,3,65)-.5;
  const wobble=a*.021+r*.006+g*.0024+grit*.0014;
  const ox=x+wobble+f*.012,oy=y+noise(x,y,21,24,0)*.025+.009*r+grit*.002;
  const [dv,k]=vein(ox,oy,6),[fiss,q]=vein(oy+.012,ox+.1,16);
  const fine=.19*g+.13*grit+.14*micro;
  const stone=.52+b*.24+c*.26+a*.19+f*.17+r*.16+fine+(q-.5)*.046;
  const ripple=sin(2*Math.PI*(x*2-y*4+b*1.28+a*.51+f*.27+r*.1+fine*.22));
  const mineral=ss(.51,.85,ripple)*ss(.18,.5,b+.42+fine);
  const stroke=noise(x+y*2+r*.004,y,150,25,4);
  const hematite=ss(.08,.34,grit+r*.21+fine+.29*a)*ss(.79,.91,stroke);
  const veinMask=ss(.004,.22,b+.32*f+.26*c+.064*g+.055);
  const crack=ss(.028+grit*.021,.002,dv)*veinMask;
  const spall=ss(.161,.003,dv)*ss(.071,.38,.12*a+fine+f+.72*b);
  const scratch=ss(.062,.022,fiss)*ss(.18,.48,f+.3*b+g*.56)*.58;
  const hole=ss(.43,.73,g*.37+grit*.34+r*.72+micro*.28+f*.35+k*.12);
  data[idx]=sat(stone+mineral*.063+spall*.075-crack*.32);
  data[idx+1]=sat(max(crack,spall*.86,scratch,hole,hematite*.7,ss(.3,.42,grit+g*.68)*.39));
  // Grain curls around knots and splits into long slender fibres.
  const t=x+.052*(noise(x,y,9,3,90)-.5)+.004*(noise(x,y,15,5,12)-.5)+.002*r;
  const knot=noise(t,y,25,6,143)-.5;
  const rings=sin(2*Math.PI*(t*49+knot*1.74+noise(t,y,27,7,4)*.68));
  const strand=noise(t+knot*.0015,y,326,18,71),long=noise(t,y,64,4,9);
  const gr=ss(.74,.997,rings)*(.23+.77*noise(t,y,52,7,0));
  const streak=ss(.64,.89,strand)*.34+ss(.68,.92,long)*.29+gr*.352;
  data[idx+2]=sat(.576+.17*long+.116*strand+fine*.67-streak-.17*ss(.61,.92,noise(t,y,158,14,3)));
}
await sharp(data,{raw:{width:size,height:size,channels:3}}).webp({lossless:true,effort:4}).toFile(fileURLToPath(new URL('../public/tex/cutstone.webp',import.meta.url)));
